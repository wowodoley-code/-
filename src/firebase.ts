import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  setLogLevel,
  doc,
  setDoc,
  getDoc,
  disableNetwork,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

try {
  setLogLevel('silent');
} catch {
  // ignore
}

const QUOTA_PAUSE_STORAGE_KEY = 'diaba_firestore_quota_pause_until';
const CLIENT_SYNC_HASH_KEY = 'diaba_firestore_last_sync_hash';
const CLIENT_SYNC_TIME_KEY = 'diaba_firestore_last_sync_ts';
const CLIENT_SYNC_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours minimum between identical syncs

let isFirestoreQuotaExhausted = false;

function checkIsQuotaPaused(): boolean {
  if (isFirestoreQuotaExhausted) return true;
  if (typeof window === 'undefined') return false;
  try {
    const pauseUntil = Number(localStorage.getItem(QUOTA_PAUSE_STORAGE_KEY) || '0');
    if (pauseUntil > Date.now()) {
      isFirestoreQuotaExhausted = true;
      return true;
    }
  } catch {}
  return false;
}

function markQuotaExhausted(database?: ReturnType<typeof getFirestore>): void {
  isFirestoreQuotaExhausted = true;
  if (typeof window !== 'undefined') {
    try {
      // Pause client-side Firestore writes for 12 hours when daily quota is exhausted
      localStorage.setItem(QUOTA_PAUSE_STORAGE_KEY, String(Date.now() + 12 * 60 * 60 * 1000));
    } catch {}
  }
  const targetDb = database || db;
  if (targetDb) {
    disableNetwork(targetDb).catch(() => {});
  }
}

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// If quota was already marked exhausted in this browser session, disable network stream immediately
if (checkIsQuotaPaused()) {
  disableNetwork(db).catch(() => {});
}

if (typeof window !== 'undefined') {
  window.addEventListener(
    'unhandledrejection',
    (event) => {
      if (isBenignFirestoreError(event?.reason)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );

  window.addEventListener(
    'error',
    (event) => {
      if (isBenignFirestoreError(event?.error || event?.message)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function isQuotaError(error: unknown): boolean {
  if (!error) return false;
  const code = String((error as any)?.code || '').toLowerCase();
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  const name = String((error as any)?.name || '').toLowerCase();
  return (
    code === 'resource-exhausted' ||
    code === '8' ||
    name === 'firebaseerror' && (msg.includes('resource-exhausted') || msg.includes('quota')) ||
    msg.includes('resource_exhausted') ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded') ||
    msg.includes('grpcconnection') ||
    msg.includes('free daily write units per project')
  );
}

function isBenignFirestoreError(error: unknown): boolean {
  if (!error) return false;
  if (isQuotaError(error)) {
    markQuotaExhausted(db);
    return true;
  }
  const name = (error as any)?.name || '';
  const code = (error as any)?.code || '';
  const msg = error instanceof Error ? error.message : String(error);
  const low = msg.toLowerCase();
  return (
    name === 'AbortError' ||
    code === 'unavailable' ||
    code === 'cancelled' ||
    low.includes('signal is aborted') ||
    low.includes('request was aborted') ||
    low.includes('the user aborted a request') ||
    low.includes('the client is offline') ||
    low.includes('could not reach cloud firestore backend') ||
    low.includes('failed to get document from server')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  if (isBenignFirestoreError(error)) {
    return;
  }
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-@.+]+$/;
const SYNC_KEY = 'diaba-server-sync-v1';

function sanitizeString(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

/**
 * Directly backs up the active participant record to Cloud Firestore from the client
 * only when meaningful fields change and quota is available.
 */
export async function syncClientParticipantToCloud(params: {
  userId: string;
  username?: string;
  firstName?: string;
  email?: string;
  platform: 'telegram' | 'web';
  isInstalled?: boolean;
  isStandalone?: boolean;
  installSource?: string;
  installedAt?: string;
  firstSeenIso: string;
  lastSeenIso: string;
  deviceInfo?: string;
}): Promise<void> {
  if (checkIsQuotaPaused()) {
    return;
  }

  const cleanId = (params.userId || '').trim().slice(0, 128);
  if (!cleanId || cleanId === 'default-user' || cleanId === 'web-unknown' || !VALID_ID_REGEX.test(cleanId)) {
    return;
  }

  // Deduplicate client writes so we do not consume Firestore write quota on every page reload
  const meaningfulSignature = JSON.stringify({
    u: cleanId,
    un: params.username || '',
    fn: params.firstName || '',
    em: params.email || '',
    pl: params.platform,
    inst: Boolean(params.isInstalled || params.isStandalone),
  });

  if (typeof window !== 'undefined') {
    try {
      const prevSig = localStorage.getItem(CLIENT_SYNC_HASH_KEY);
      const prevTs = Number(localStorage.getItem(CLIENT_SYNC_TIME_KEY) || '0');
      if (prevSig === meaningfulSignature && Date.now() - prevTs < CLIENT_SYNC_MIN_INTERVAL_MS) {
        return;
      }
    } catch {}
  }

  const docPath = `participants/${cleanId}`;
  const docRef = doc(db, 'participants', cleanId);

  try {
    let existingData: Record<string, any> | null = null;
    try {
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        existingData = snap.data();
      }
    } catch (readErr) {
      if (isQuotaError(readErr)) {
        markQuotaExhausted(db);
        return;
      }
      handleFirestoreError(readErr, OperationType.GET, docPath);
      return;
    }

    if (checkIsQuotaPaused()) {
      return;
    }

    const nowIso = new Date().toISOString().slice(0, 64);
    const earliestFirstSeen =
      existingData?.firstSeenIso &&
      new Date(existingData.firstSeenIso).getTime() < new Date(params.firstSeenIso).getTime()
        ? String(existingData.firstSeenIso).slice(0, 64)
        : String(params.firstSeenIso || nowIso).slice(0, 64);

    const isInstalled = Boolean(params.isInstalled || params.isStandalone || existingData?.isInstalled);
    const isStandalone = Boolean(params.isStandalone || existingData?.isStandalone);
    const installedAtCandidate = params.installedAt || existingData?.installedAt || (isInstalled ? earliestFirstSeen : undefined);

    const payload: Record<string, any> = {
      userId: cleanId,
      syncKey: SYNC_KEY,
      platform: params.platform === 'telegram' ? 'telegram' : 'web',
      firstSeenIso: earliestFirstSeen,
      lastSeenIso: String(params.lastSeenIso || nowIso).slice(0, 64),
      lastSeenTimestamp: Date.now(),
      isInstalled,
      isStandalone,
      updatedAt: nowIso,
    };

    const username = sanitizeString(params.username || existingData?.username, 128);
    if (username) payload.username = username;

    const firstName = sanitizeString(params.firstName || existingData?.firstName || 'Пользователь', 128);
    if (firstName) payload.firstName = firstName;

    const email = sanitizeString(params.email || existingData?.email, 256);
    if (email) payload.email = email;

    const installSource = sanitizeString(params.installSource || existingData?.installSource, 64);
    if (installSource) payload.installSource = installSource;

    const installedAt = sanitizeString(installedAtCandidate, 64);
    if (installedAt) payload.installedAt = installedAt;

    const deviceInfo = sanitizeString(params.deviceInfo || existingData?.deviceInfo, 512);
    if (deviceInfo) payload.deviceInfo = deviceInfo;

    // Preserve subscription fields if they already exist in Firestore
    if (existingData) {
      const preserveStrFields: Array<[string, number]> = [
        ['plan', 64],
        ['status', 64],
        ['activatedAt', 64],
        ['expiresAt', 64],
        ['paymentMethod', 128],
        ['transactionId', 128],
        ['adminNote', 1000],
        ['editedByAdminAt', 64],
        ['editedByAdminEmail', 256],
      ];
      for (const [field, maxLen] of preserveStrFields) {
        const val = sanitizeString(existingData[field], maxLen);
        if (val) payload[field] = val;
      }
      if (typeof existingData.hasUsedVipTrial === 'boolean') {
        payload.hasUsedVipTrial = existingData.hasUsedVipTrial;
      }
      if (typeof existingData.isBlocked === 'boolean') {
        payload.isBlocked = existingData.isBlocked;
      }
      if (typeof existingData.actionsCount === 'number' && existingData.actionsCount >= 0) {
        payload.actionsCount = existingData.actionsCount;
      }
    }

    try {
      await setDoc(docRef, payload);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(CLIENT_SYNC_HASH_KEY, meaningfulSignature);
          localStorage.setItem(CLIENT_SYNC_TIME_KEY, String(Date.now()));
        } catch {}
      }
    } catch (writeErr) {
      if (isQuotaError(writeErr)) {
        markQuotaExhausted(db);
        return;
      }
      handleFirestoreError(writeErr, existingData ? OperationType.UPDATE : OperationType.CREATE, docPath);
    }
  } catch (err) {
    if (isQuotaError(err)) {
      markQuotaExhausted(db);
      return;
    }
  }
}

