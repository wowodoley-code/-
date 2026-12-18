import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  setLogLevel,
  disableNetwork,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  Firestore
} from 'firebase/firestore';

try {
  setLogLevel('silent');
} catch {}

const SYNC_KEY = 'diaba-server-sync-v1';
const STATE_DOC_ID = 'diaba_registry_store_v1';
const VALID_DOC_ID_REGEX = /^[a-zA-Z0-9_\-@.+]+$/;

let firestoreDb: Firestore | null = null;
let firestoreProjectId = '';
let firestoreDatabaseId = '';
let lastCloudSyncAt: string | null = null;
let lastCloudHydratedAt: string | null = null;
let cloudParticipantsCount = 0;
let isCloudConnected = false;
let lastSyncError: string | null = null;
let quotaExhaustedUntil = 0;

// Deduplication caches so routine 25s heartbeats never burn Firestore daily write quota
const lastParticipantSignatureMap = new Map<string, string>();
let lastStateSnapshotSignature = '';

function isFirestoreQuotaExhaustedError(err: any): boolean {
  if (!err) return false;
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    code === 'resource-exhausted' ||
    code === '8' ||
    msg.includes('resource_exhausted') ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded')
  );
}

function handleServerQuotaExhausted(err: any): void {
  quotaExhaustedUntil = Date.now() + 2 * 60 * 60 * 1000; // Pause cloud writes for 2 hours
  lastSyncError = 'Quota limit exceeded (paused, using local db.json)';
  if (firestoreDb) {
    disableNetwork(firestoreDb).catch(() => {});
  }
}

function initServerFirestore(): Firestore | null {
  if (quotaExhaustedUntil > Date.now()) {
    return null;
  }
  if (firestoreDb) return firestoreDb;
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) {
      return null;
    }
    const raw = fs.readFileSync(configPath, 'utf-8');
    const firebaseConfig = JSON.parse(raw);
    if (!firebaseConfig || !firebaseConfig.projectId || !firebaseConfig.apiKey) {
      return null;
    }
    firestoreProjectId = firebaseConfig.projectId;
    firestoreDatabaseId = firebaseConfig.firestoreDatabaseId || '(default)';
    const existingApps = getApps();
    const app = existingApps.length > 0 ? existingApps[0] : initializeApp(firebaseConfig);
    firestoreDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
    return firestoreDb;
  } catch (err: any) {
    lastSyncError = err?.message || String(err);
    return null;
  }
}

function getVapidCipherKey(): Buffer {
  const secretSource =
    process.env.VAPID_ENCRYPTION_SECRET ||
    `${firestoreProjectId || 'diabaai'}:${firestoreDatabaseId || 'default'}:${SYNC_KEY}:vapid-v1`;
  return crypto.createHash('sha256').update(secretSource).digest();
}

function encryptVapidBundle(keys?: { publicKey?: string; privateKey?: string }): string | undefined {
  if (!keys?.publicKey || !keys?.privateKey) return undefined;
  try {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', getVapidCipherKey(), iv);
    const plaintext = JSON.stringify({ publicKey: keys.publicKey, privateKey: keys.privateKey });
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
  } catch {
    return undefined;
  }
}

function decryptVapidBundle(blob?: string): { publicKey: string; privateKey: string } | null {
  if (!blob || typeof blob !== 'string') return null;
  try {
    const parts = blob.split('.');
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, encB64] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getVapidCipherKey(),
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encB64, 'base64')),
      decipher.final()
    ]).toString('utf8');
    const parsed = JSON.parse(decrypted);
    if (parsed?.publicKey && parsed?.privateKey) {
      return { publicKey: String(parsed.publicKey), privateKey: String(parsed.privateKey) };
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeStr(val: unknown, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

/**
 * Formats a participant + subscription record strictly adhering to firebase-blueprint.json & firestore.rules.
 */
export function buildFirestoreParticipantPayload(
  canonicalId: string,
  reg: Record<string, any> | undefined,
  sub: Record<string, any> | undefined
): Record<string, any> | null {
  const cleanId = String(canonicalId || '').trim().slice(0, 128);
  if (!cleanId || cleanId === 'default-user' || cleanId === 'web-unknown' || !VALID_DOC_ID_REGEX.test(cleanId)) {
    return null;
  }

  const nowIso = new Date().toISOString().slice(0, 64);
  const platform: 'telegram' | 'web' =
    reg?.platform === 'telegram' || cleanId.startsWith('tg-') ? 'telegram' : 'web';

  const dateCandidates = [
    reg?.firstSeenIso,
    reg?.installedAt,
    sub?.firstSeenIso,
    sub?.installedAt,
    sub?.activatedAt
  ].filter((d): d is string => Boolean(d && typeof d === 'string' && !isNaN(new Date(d).getTime())));
  dateCandidates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

  const firstSeenIso = (dateCandidates[0] || nowIso).slice(0, 64);
  const lastSeenIso = String(reg?.lastSeenIso || sub?.lastSeenIso || sub?.activatedAt || firstSeenIso).slice(0, 64);
  const isInstalled = Boolean(reg?.isInstalled || reg?.isStandalone || sub?.isInstalled || sub?.isStandalone);
  const isStandalone = Boolean(reg?.isStandalone || sub?.isStandalone);

  const payload: Record<string, any> = {
    userId: cleanId,
    syncKey: SYNC_KEY,
    platform,
    firstSeenIso,
    lastSeenIso,
    lastSeenTimestamp:
      typeof reg?.lastSeenTimestamp === 'number' && reg.lastSeenTimestamp >= 0
        ? reg.lastSeenTimestamp
        : Date.now(),
    isInstalled,
    isStandalone,
    updatedAt: nowIso
  };

  const username = sanitizeStr(reg?.username || sub?.username, 128);
  if (username) payload.username = username;

  const firstName = sanitizeStr(reg?.firstName || sub?.firstName || 'Пользователь', 128);
  if (firstName) payload.firstName = firstName;

  const email = sanitizeStr(reg?.email || sub?.email, 256);
  if (email) payload.email = email;

  const plan = sanitizeStr(sub?.plan || 'free', 64);
  if (plan) payload.plan = plan;

  const status = sanitizeStr(sub?.status || 'active', 64);
  if (status) payload.status = status;

  const installSource = sanitizeStr(reg?.installSource || sub?.installSource || (isInstalled ? 'pwa' : undefined), 64);
  if (installSource) payload.installSource = installSource;

  const installedAt = sanitizeStr(reg?.installedAt || sub?.installedAt || (isInstalled ? firstSeenIso : undefined), 64);
  if (installedAt) payload.installedAt = installedAt;

  const activatedAt = sanitizeStr(sub?.activatedAt || firstSeenIso, 64);
  if (activatedAt) payload.activatedAt = activatedAt;

  const expiresAt = sanitizeStr(sub?.expiresAt, 64);
  if (expiresAt) payload.expiresAt = expiresAt;

  const paymentMethod = sanitizeStr(sub?.paymentMethod, 128);
  if (paymentMethod) payload.paymentMethod = paymentMethod;

  const transactionId = sanitizeStr(sub?.transactionId, 128);
  if (transactionId) payload.transactionId = transactionId;

  if (typeof sub?.hasUsedVipTrial === 'boolean') {
    payload.hasUsedVipTrial = sub.hasUsedVipTrial;
  }

  const adminNote = sanitizeStr(sub?.adminNote || reg?.adminNote, 1000);
  if (adminNote) payload.adminNote = adminNote;

  const isBlocked = Boolean(sub?.isBlocked || reg?.isBlocked);
  payload.isBlocked = isBlocked;

  const deviceInfo = sanitizeStr(reg?.deviceInfo || sub?.deviceInfo, 512);
  if (deviceInfo) payload.deviceInfo = deviceInfo;

  const actionsCount =
    typeof reg?.actionsCount === 'number' && reg.actionsCount >= 0
      ? reg.actionsCount
      : typeof sub?.actionsCount === 'number' && sub.actionsCount >= 0
      ? sub.actionsCount
      : 0;
  payload.actionsCount = actionsCount;

  const editedByAdminAt = sanitizeStr(sub?.editedByAdminAt || reg?.editedByAdminAt, 64);
  if (editedByAdminAt) payload.editedByAdminAt = editedByAdminAt;

  const editedByAdminEmail = sanitizeStr(sub?.editedByAdminEmail || reg?.editedByAdminEmail, 256);
  if (editedByAdminEmail) payload.editedByAdminEmail = editedByAdminEmail;

  return payload;
}

function getParticipantMeaningfulSignature(payload: Record<string, any>): string {
  return JSON.stringify({
    u: payload.userId,
    p: payload.platform,
    un: payload.username || '',
    fn: payload.firstName || '',
    em: payload.email || '',
    pl: payload.plan || 'free',
    st: payload.status || 'active',
    in: Boolean(payload.isInstalled),
    bl: Boolean(payload.isBlocked),
    tr: Boolean(payload.hasUsedVipTrial),
    ex: payload.expiresAt || '',
    an: payload.adminNote || '',
  });
}

/**
 * Persists a single participant record to Cloud Firestore `/participants/{canonicalId}`
 * only when meaningful fields have changed.
 */
export async function syncParticipantToFirestore(
  canonicalId: string,
  reg: Record<string, any> | undefined,
  sub: Record<string, any> | undefined
): Promise<boolean> {
  if (quotaExhaustedUntil > Date.now()) return false;
  const db = initServerFirestore();
  if (!db) return false;

  const payload = buildFirestoreParticipantPayload(canonicalId, reg, sub);
  if (!payload) return false;

  const sig = getParticipantMeaningfulSignature(payload);
  if (lastParticipantSignatureMap.get(payload.userId) === sig) {
    // Already synced with identical meaningful fields — skip redundant write
    return true;
  }

  try {
    const docRef = doc(db, 'participants', payload.userId);
    await setDoc(docRef, payload);
    lastParticipantSignatureMap.set(payload.userId, sig);
    isCloudConnected = true;
    lastCloudSyncAt = new Date().toISOString();
    lastSyncError = null;
    return true;
  } catch (err: any) {
    if (isFirestoreQuotaExhaustedError(err)) {
      handleServerQuotaExhausted(err);
      return false;
    }
    lastSyncError = err?.message || String(err);
    return false;
  }
}

/**
 * Deletes a participant record from Cloud Firestore `/participants/{canonicalId}` when removed by admin.
 */
export async function deleteParticipantFromFirestore(canonicalId: string): Promise<boolean> {
  if (quotaExhaustedUntil > Date.now()) return false;
  const db = initServerFirestore();
  if (!db) return false;

  const cleanId = String(canonicalId || '').trim().slice(0, 128);
  if (!cleanId || !VALID_DOC_ID_REGEX.test(cleanId)) return false;

  try {
    await deleteDoc(doc(db, 'participants', cleanId));
    lastParticipantSignatureMap.delete(cleanId);
    isCloudConnected = true;
    lastCloudSyncAt = new Date().toISOString();
    return true;
  } catch (err: any) {
    if (isFirestoreQuotaExhaustedError(err)) {
      handleServerQuotaExhausted(err);
      return false;
    }
    lastSyncError = err?.message || String(err);
    return false;
  }
}

let syncTimeout: NodeJS.Timeout | null = null;

export interface FirestoreBackupSnapshot {
  registeredUsersStore: Record<string, any>;
  userSubscriptions: Record<string, any>;
  usedVipTrialsStore: Record<string, string>;
  adminEmails: string[];
  serverPromoCodesStore?: any[];
  persistedPushSubscriptionsStore?: any[];
  persistedDailyRemindersStore?: Record<string, any>;
  persistedActiveGlucoseTimersStore?: Record<string, any>;
  vapidKeyPair?: { publicKey: string; privateKey: string };
  chatLinksEnabled?: boolean;
}

/**
 * Debounced background synchronization of the server registry state to `/server_state/diaba_registry_store_v1`
 * (throttled to avoid exhausting daily free tier write limits).
 */
export function scheduleFirestoreRegistryBackup(
  stateSnapshot: FirestoreBackupSnapshot,
  urgent = false
): void {
  if (quotaExhaustedUntil > Date.now()) return;
  if (syncTimeout) {
    clearTimeout(syncTimeout);
  }
  syncTimeout = setTimeout(() => {
    void flushFirestoreRegistryBackup(stateSnapshot);
  }, urgent ? 4000 : 60000);
}

export async function flushFirestoreRegistryBackup(
  stateSnapshot: FirestoreBackupSnapshot
): Promise<{ success: boolean; syncedCount: number; error?: string }> {
  if (quotaExhaustedUntil > Date.now()) {
    return { success: false, syncedCount: 0, error: 'Quota limit paused' };
  }
  const db = initServerFirestore();
  if (!db) {
    return { success: false, syncedCount: 0, error: 'Firestore not initialized' };
  }

  try {
    const allUserIds = new Set<string>([
      ...Object.keys(stateSnapshot.registeredUsersStore || {}),
      ...Object.keys(stateSnapshot.userSubscriptions || {})
    ]);

    let syncedCount = 0;
    for (const rawId of allUserIds) {
      if (!rawId || rawId === 'default-user' || rawId === 'web-unknown') continue;
      if (rawId.startsWith('tg-') && !/^\d+$/.test(rawId.slice(3))) continue;

      const reg = stateSnapshot.registeredUsersStore[rawId];
      const sub = stateSnapshot.userSubscriptions[rawId];
      const ok = await syncParticipantToFirestore(rawId, reg, sub);
      if (ok) syncedCount++;
      if (quotaExhaustedUntil > Date.now()) break;
    }

    if (quotaExhaustedUntil > Date.now()) {
      return { success: false, syncedCount, error: 'Quota limit paused' };
    }

    const pushSubs = Array.isArray(stateSnapshot.persistedPushSubscriptionsStore)
      ? stateSnapshot.persistedPushSubscriptionsStore
      : [];
    const dailyReminders = stateSnapshot.persistedDailyRemindersStore || {};
    const activeTimers = stateSnapshot.persistedActiveGlucoseTimersStore || {};

    // Build a signature of meaningful state (excluding volatile lastSeen timestamps)
    const stateSignature = JSON.stringify({
      uCount: allUserIds.size,
      subs: Object.entries(stateSnapshot.userSubscriptions || {}).map(([k, v]) => [k, v?.plan, v?.status, v?.expiresAt, v?.isBlocked]),
      trials: stateSnapshot.usedVipTrialsStore,
      admins: stateSnapshot.adminEmails,
      promos: (stateSnapshot.serverPromoCodesStore || []).length,
      pushEndpoints: pushSubs.map((s) => `${s?.endpoint || ''}:${s?.updatedAt || ''}:${s?.userEmail || ''}:${s?.supportUserId || ''}:${Boolean(s?.isAdmin)}`),
      reminders: Object.entries(dailyReminders).map(([k, v]) => [k, v?.reminders?.length || 0, v?.timezoneOffset]),
      timers: Object.entries(activeTimers).map(([k, v]) => [k, v?.targetTime || 0]),
      vapidPub: stateSnapshot.vapidKeyPair?.publicKey || '',
      chatLinksEnabled: stateSnapshot.chatLinksEnabled !== false
    });

    if (stateSignature === lastStateSnapshotSignature) {
      return { success: true, syncedCount };
    }

    const encryptedVapidKeys = encryptVapidBundle(stateSnapshot.vapidKeyPair);

    const serializedObj = {
      registeredUsersStore: stateSnapshot.registeredUsersStore,
      userSubscriptions: stateSnapshot.userSubscriptions,
      usedVipTrialsStore: stateSnapshot.usedVipTrialsStore,
      adminEmails: stateSnapshot.adminEmails,
      serverPromoCodesStore: stateSnapshot.serverPromoCodesStore || [],
      persistedPushSubscriptionsStore: pushSubs,
      persistedDailyRemindersStore: dailyReminders,
      persistedActiveGlucoseTimersStore: activeTimers,
      encryptedVapidKeys,
      chatLinksEnabled: stateSnapshot.chatLinksEnabled !== false
    };

    let payloadJson = JSON.stringify(serializedObj);
    if (payloadJson.length > 890000) {
      // Trim oversized deviceInfo strings if needed to stay safely within 900KB rule limit
      const compactUsers: Record<string, any> = {};
      for (const [k, v] of Object.entries(stateSnapshot.registeredUsersStore || {})) {
        compactUsers[k] = { ...v, deviceInfo: v?.deviceInfo ? String(v.deviceInfo).slice(0, 120) : undefined };
      }
      payloadJson = JSON.stringify({
        ...serializedObj,
        registeredUsersStore: compactUsers
      }).slice(0, 895000);
    }

    const nowIso = new Date().toISOString().slice(0, 64);
    await setDoc(doc(db, 'server_state', STATE_DOC_ID), {
      stateId: STATE_DOC_ID,
      syncKey: SYNC_KEY,
      payloadJson,
      updatedAt: nowIso,
      totalParticipants: syncedCount
    });

    lastStateSnapshotSignature = stateSignature;
    cloudParticipantsCount = syncedCount;
    isCloudConnected = true;
    lastCloudSyncAt = nowIso;
    lastSyncError = null;
    return { success: true, syncedCount };
  } catch (err: any) {
    if (isFirestoreQuotaExhaustedError(err)) {
      handleServerQuotaExhausted(err);
      return { success: false, syncedCount: 0, error: lastSyncError || 'Quota exceeded' };
    }
    lastSyncError = err?.message || String(err);
    return { success: false, syncedCount: 0, error: lastSyncError || 'Unknown error' };
  }
}

/**
 * Hydrates `registeredUsersStore`, `userSubscriptions`, `usedVipTrialsStore`, `adminEmails`,
 * and Web Push state (VAPID keys, push subscriptions, daily reminders, active glucose timers)
 * from Cloud Firestore on server boot so container restarts or new deployments NEVER lose alerts.
 */
export async function hydrateRegistryFromFirestore(targets: {
  registeredUsersStore: Record<string, any>;
  userSubscriptions: Record<string, any>;
  usedVipTrialsStore: Record<string, string>;
  adminEmails: string[];
  normalizeCanonicalUserId: (id: string) => string;
  onHydratedSaveLocal: () => void;
  onHydrateWebPushState?: (pushState: {
    vapidKeyPair?: { publicKey: string; privateKey: string } | null;
    pushSubscriptions?: any[];
    dailyReminders?: Record<string, any>;
    activeGlucoseTimers?: Record<string, any>;
  }) => void;
  onHydrateChatLinksEnabled?: (enabled: boolean) => void;
}): Promise<{ restoredCount: number; totalCount: number }> {
  const db = initServerFirestore();
  if (!db) {
    return { restoredCount: 0, totalCount: Object.keys(targets.registeredUsersStore).length };
  }

  let restoredCount = 0;

  try {
    // 1. Load snapshot from `/server_state/diaba_registry_store_v1`
    const stateRef = doc(db, 'server_state', STATE_DOC_ID);
    const stateSnap = await getDoc(stateRef);
    if (stateSnap.exists()) {
      const stateData = stateSnap.data();
      if (stateData?.payloadJson && typeof stateData.payloadJson === 'string') {
        try {
          const parsed = JSON.parse(stateData.payloadJson);
          if (parsed.registeredUsersStore && typeof parsed.registeredUsersStore === 'object') {
            for (const [rawId, cloudReg] of Object.entries<any>(parsed.registeredUsersStore)) {
              const canonicalId = targets.normalizeCanonicalUserId(rawId);
              if (!canonicalId || canonicalId === 'default-user' || canonicalId === 'web-unknown') continue;
              const existing = targets.registeredUsersStore[canonicalId];
              if (!existing) {
                targets.registeredUsersStore[canonicalId] = { ...cloudReg, userId: canonicalId };
                restoredCount++;
              } else {
                // Merge preserving earliest firstSeenIso and installedAt and latest lastSeenTimestamp
                const earliestFirstSeen =
                  cloudReg.firstSeenIso &&
                  (!existing.firstSeenIso ||
                    new Date(cloudReg.firstSeenIso).getTime() < new Date(existing.firstSeenIso).getTime())
                    ? cloudReg.firstSeenIso
                    : existing.firstSeenIso;
                const latestLastSeenTs = Math.max(
                  existing.lastSeenTimestamp || 0,
                  cloudReg.lastSeenTimestamp || 0
                );
                const latestLastSeenIso =
                  (cloudReg.lastSeenTimestamp || 0) > (existing.lastSeenTimestamp || 0)
                    ? cloudReg.lastSeenIso || existing.lastSeenIso
                    : existing.lastSeenIso || cloudReg.lastSeenIso;
                targets.registeredUsersStore[canonicalId] = {
                  ...cloudReg,
                  ...existing,
                  userId: canonicalId,
                  firstSeenIso: earliestFirstSeen,
                  lastSeenIso: latestLastSeenIso,
                  lastSeenTimestamp: latestLastSeenTs,
                  isInstalled: Boolean(existing.isInstalled || cloudReg.isInstalled),
                  isStandalone: Boolean(existing.isStandalone || cloudReg.isStandalone),
                  installedAt: existing.installedAt || cloudReg.installedAt,
                  actionsCount: Math.max(existing.actionsCount || 0, cloudReg.actionsCount || 0)
                };
              }
            }
          }

          if (parsed.userSubscriptions && typeof parsed.userSubscriptions === 'object') {
            for (const [rawId, cloudSub] of Object.entries<any>(parsed.userSubscriptions)) {
              const canonicalId = targets.normalizeCanonicalUserId(rawId);
              if (!canonicalId || canonicalId === 'default-user' || canonicalId === 'web-unknown') continue;
              const existingSub = targets.userSubscriptions[canonicalId];
              if (!existingSub) {
                targets.userSubscriptions[canonicalId] = { ...cloudSub, userId: canonicalId };
              } else if (cloudSub.plan && cloudSub.plan !== 'free' && existingSub.plan === 'free') {
                targets.userSubscriptions[canonicalId] = { ...existingSub, ...cloudSub, userId: canonicalId };
              }
            }
          }

          if (parsed.usedVipTrialsStore && typeof parsed.usedVipTrialsStore === 'object') {
            Object.assign(targets.usedVipTrialsStore, parsed.usedVipTrialsStore);
          }

          if (Array.isArray(parsed.adminEmails)) {
            for (const email of parsed.adminEmails) {
              const clean = String(email || '').trim().toLowerCase();
              if (clean && !targets.adminEmails.includes(clean)) {
                targets.adminEmails.push(clean);
              }
            }
          }

          if (targets.onHydrateWebPushState) {
            const restoredVapid = decryptVapidBundle(parsed.encryptedVapidKeys);
            targets.onHydrateWebPushState({
              vapidKeyPair: restoredVapid,
              pushSubscriptions: Array.isArray(parsed.persistedPushSubscriptionsStore)
                ? parsed.persistedPushSubscriptionsStore
                : undefined,
              dailyReminders:
                parsed.persistedDailyRemindersStore && typeof parsed.persistedDailyRemindersStore === 'object'
                  ? parsed.persistedDailyRemindersStore
                  : undefined,
              activeGlucoseTimers:
                parsed.persistedActiveGlucoseTimersStore && typeof parsed.persistedActiveGlucoseTimersStore === 'object'
                  ? parsed.persistedActiveGlucoseTimersStore
                  : undefined
            });
          }

          if (targets.onHydrateChatLinksEnabled && typeof parsed.chatLinksEnabled === 'boolean') {
            targets.onHydrateChatLinksEnabled(parsed.chatLinksEnabled);
          }
        } catch (parseErr) {
          console.warn('[Firestore Server] Could not parse state payloadJson:', parseErr);
        }
      }
    }

    // 2. Also load all individual documents from `/participants` collection
    const q = query(collection(db, 'participants'), where('syncKey', '==', SYNC_KEY));
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (!data || !data.userId) return;
      const canonicalId = targets.normalizeCanonicalUserId(data.userId);
      if (!canonicalId || canonicalId === 'default-user' || canonicalId === 'web-unknown') return;

      const existingReg = targets.registeredUsersStore[canonicalId];
      if (!existingReg) {
        targets.registeredUsersStore[canonicalId] = {
          userId: canonicalId,
          username: data.username || '',
          firstName: data.firstName || 'Пользователь',
          email: data.email || undefined,
          platform: data.platform === 'telegram' ? 'telegram' : 'web',
          isInstalled: Boolean(data.isInstalled || data.isStandalone),
          isStandalone: Boolean(data.isStandalone),
          installSource: data.installSource || undefined,
          installedAt: data.installedAt || undefined,
          deviceInfo: data.deviceInfo || undefined,
          firstSeenIso: data.firstSeenIso || new Date().toISOString(),
          lastSeenIso: data.lastSeenIso || data.firstSeenIso || new Date().toISOString(),
          lastSeenTimestamp:
            typeof data.lastSeenTimestamp === 'number'
              ? data.lastSeenTimestamp
              : new Date(data.lastSeenIso || Date.now()).getTime(),
          actionsCount: typeof data.actionsCount === 'number' ? data.actionsCount : 0,
          adminNote: data.adminNote || undefined,
          isBlocked: Boolean(data.isBlocked),
          editedByAdminAt: data.editedByAdminAt || undefined,
          editedByAdminEmail: data.editedByAdminEmail || undefined
        };
        restoredCount++;
      } else {
        if (
          data.firstSeenIso &&
          (!existingReg.firstSeenIso ||
            new Date(data.firstSeenIso).getTime() < new Date(existingReg.firstSeenIso).getTime())
        ) {
          existingReg.firstSeenIso = data.firstSeenIso;
        }
        if ((data.isInstalled || data.isStandalone) && !existingReg.isInstalled) {
          existingReg.isInstalled = true;
        }
        if (data.isStandalone && !existingReg.isStandalone) {
          existingReg.isStandalone = true;
        }
        if (data.installedAt && !existingReg.installedAt) {
          existingReg.installedAt = data.installedAt;
        }
        if (data.email && !existingReg.email) {
          existingReg.email = data.email;
        }
        if (data.username && !existingReg.username) {
          existingReg.username = data.username;
        }
        if (data.firstName && existingReg.firstName === 'Пользователь') {
          existingReg.firstName = data.firstName;
        }
        if ((data.lastSeenTimestamp || 0) > (existingReg.lastSeenTimestamp || 0)) {
          existingReg.lastSeenTimestamp = data.lastSeenTimestamp;
          existingReg.lastSeenIso = data.lastSeenIso || existingReg.lastSeenIso;
        }
        existingReg.actionsCount = Math.max(existingReg.actionsCount || 0, data.actionsCount || 0);
      }

      const existingSub = targets.userSubscriptions[canonicalId];
      if (!existingSub) {
        targets.userSubscriptions[canonicalId] = {
          userId: canonicalId,
          username: data.username || '',
          firstName: data.firstName || 'Пользователь',
          email: data.email || undefined,
          plan: data.plan || 'free',
          status: data.isBlocked ? 'blocked' : data.status || 'active',
          activatedAt: data.activatedAt || data.firstSeenIso || new Date().toISOString(),
          expiresAt:
            data.expiresAt || new Date(Date.now() + 36500 * 86400000).toISOString(),
          paymentMethod: data.paymentMethod || 'Регистрация в приложении',
          transactionId: data.transactionId || undefined,
          hasUsedVipTrial: Boolean(data.hasUsedVipTrial),
          adminNote: data.adminNote || undefined,
          isBlocked: Boolean(data.isBlocked),
          isInstalled: Boolean(data.isInstalled || data.isStandalone),
          isStandalone: Boolean(data.isStandalone),
          installSource: data.installSource || undefined,
          installedAt: data.installedAt || undefined,
          firstSeenIso: data.firstSeenIso || new Date().toISOString(),
          lastSeenIso: data.lastSeenIso || undefined,
          deviceInfo: data.deviceInfo || undefined,
          actionsCount: typeof data.actionsCount === 'number' ? data.actionsCount : 0,
          editedByAdminAt: data.editedByAdminAt || undefined,
          editedByAdminEmail: data.editedByAdminEmail || undefined
        };
      } else if (data.plan && data.plan !== 'free' && existingSub.plan === 'free') {
        existingSub.plan = data.plan;
        existingSub.status = data.status || existingSub.status;
        existingSub.activatedAt = data.activatedAt || existingSub.activatedAt;
        existingSub.expiresAt = data.expiresAt || existingSub.expiresAt;
        existingSub.paymentMethod = data.paymentMethod || existingSub.paymentMethod;
        existingSub.transactionId = data.transactionId || existingSub.transactionId;
      }
      // Record signature of already-stored cloud document so we do not re-write unchanged records on boot
      const existingPayload = buildFirestoreParticipantPayload(
        canonicalId,
        targets.registeredUsersStore[canonicalId],
        targets.userSubscriptions[canonicalId]
      );
      if (existingPayload) {
        lastParticipantSignatureMap.set(canonicalId, getParticipantMeaningfulSignature(existingPayload));
      }
    });

    isCloudConnected = true;
    lastCloudHydratedAt = new Date().toISOString();
    lastSyncError = null;

    // Save merged state to local db.json
    targets.onHydratedSaveLocal();
    cloudParticipantsCount = Object.keys(targets.registeredUsersStore).length;

    console.log(
      `[Firestore Server] Hydrated participant registry (${restoredCount} restored from cloud, ${cloudParticipantsCount} total in store).`
    );
  } catch (err: any) {
    if (isFirestoreQuotaExhaustedError(err)) {
      handleServerQuotaExhausted(err);
    } else {
      lastSyncError = err?.message || String(err);
    }
  }

  return {
    restoredCount,
    totalCount: Object.keys(targets.registeredUsersStore).length
  };
}

export function getFirestoreRegistryStatus() {
  initServerFirestore();
  return {
    enabled: Boolean(firestoreDb),
    connected: isCloudConnected,
    projectId: firestoreProjectId,
    databaseId: firestoreDatabaseId,
    lastCloudSyncAt,
    lastCloudHydratedAt,
    cloudParticipantsCount,
    lastSyncError
  };
}
