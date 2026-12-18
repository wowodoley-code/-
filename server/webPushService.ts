import webpush from 'web-push';
import fs from 'fs';
import path from 'path';

export interface PushNotificationPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: Record<string, any>;
  vibrate?: number[];
  silent?: boolean;
  renotify?: boolean;
  requireInteraction?: boolean;
  actions?: Array<{ action: string; title: string }>;
}

export interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userId?: string;
  webUserId?: string;
  supportUserId?: string;
  userEmail?: string;
  userName?: string;
  isAdmin?: boolean;
  userAgent?: string;
  chatSettings?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

const VAPID_FILE = path.join(process.cwd(), 'vapid_keys.json');
const PUSH_SUBSCRIPTIONS_FILE = path.join(process.cwd(), 'push_subscriptions.json');

function decodeBase64UrlLength(val: string): { length: number; firstByte: number | null } | null {
  try {
    const clean = val.trim();
    if (!clean || !/^[A-Za-z0-9\-_]+=*$/.test(clean)) return null;
    const padding = '='.repeat((4 - (clean.length % 4)) % 4);
    const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');
    const buf = Buffer.from(base64, 'base64');
    return { length: buf.length, firstByte: buf.length > 0 ? buf[0] : null };
  } catch {
    return null;
  }
}

export function isValidVapidPublicKey(key?: string | null): boolean {
  if (!key || typeof key !== 'string') return false;
  const decoded = decodeBase64UrlLength(key);
  // Uncompressed P-256 public key is 65 bytes starting with 0x04
  return Boolean(decoded && decoded.length === 65 && decoded.firstByte === 0x04);
}

export function isValidVapidPrivateKey(key?: string | null): boolean {
  if (!key || typeof key !== 'string') return false;
  const decoded = decodeBase64UrlLength(key);
  // P-256 private key scalar is 32 bytes
  return Boolean(decoded && decoded.length === 32);
}

export function resolveValidVapidSubject(raw?: string | null): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (
    (clean.startsWith('mailto:') && clean.includes('@') && clean.length >= 10) ||
    (clean.startsWith('https://') && clean.length >= 12)
  ) {
    return clean;
  }
  return 'mailto:admin@diaba.ai';
}

function hasValidEnvVapidKeys(): boolean {
  return (
    isValidVapidPublicKey(process.env.VAPID_PUBLIC_KEY) &&
    isValidVapidPrivateKey(process.env.VAPID_PRIVATE_KEY)
  );
}

let vapidPublicKey = '';
let vapidPrivateKey = '';
let vapidDetailsConfigured = false;

const subscriptionsMap = new Map<string, StoredPushSubscription>();
const activeScheduledTimers = new Map<string, NodeJS.Timeout>();

function applyVapidDetails(pub: string, priv: string): boolean {
  if (!isValidVapidPublicKey(pub) || !isValidVapidPrivateKey(priv)) {
    return false;
  }
  const subject = resolveValidVapidSubject(process.env.VAPID_MAILTO);
  webpush.setVapidDetails(subject, pub.trim(), priv.trim());
  vapidPublicKey = pub.trim();
  vapidPrivateKey = priv.trim();
  vapidDetailsConfigured = true;
  return true;
}

/**
 * Load or create cryptographically valid VAPID keys.
 * Strictly ignores invalid/placeholder env vars (e.g. "1" or empty strings) that would break Web Push on mobile.
 */
export function initWebPush(): { publicKey: string; initialized: boolean } {
  try {
    // 1. Check explicit environment variables ONLY if cryptographically valid
    if (hasValidEnvVapidKeys()) {
      applyVapidDetails(process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
    } else if (process.env.VAPID_PUBLIC_KEY || process.env.VAPID_PRIVATE_KEY) {
      console.warn(
        '[WebPush] Ignoring invalid/placeholder VAPID env variables (falling back to persistent keys).'
      );
    }

    // 2. Load from local vapid_keys.json if valid
    if (!vapidDetailsConfigured && fs.existsSync(VAPID_FILE)) {
      try {
        const raw = fs.readFileSync(VAPID_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (isValidVapidPublicKey(parsed?.publicKey) && isValidVapidPrivateKey(parsed?.privateKey)) {
          applyVapidDetails(parsed.publicKey, parsed.privateKey);
        }
      } catch (readErr) {
        console.warn('[WebPush] Could not read vapid_keys.json:', readErr);
      }
    }

    // 3. Generate fresh valid VAPID key pair if none found yet
    if (!vapidDetailsConfigured) {
      const generated = webpush.generateVAPIDKeys();
      applyVapidDetails(generated.publicKey, generated.privateKey);
      try {
        fs.writeFileSync(
          VAPID_FILE,
          JSON.stringify(
            {
              publicKey: vapidPublicKey,
              privateKey: vapidPrivateKey,
              createdAt: new Date().toISOString()
            },
            null,
            2
          ),
          'utf-8'
        );
      } catch {}
      console.log('[WebPush] Generated and saved valid VAPID keys');
    }

    loadPushSubscriptions();

    console.log(`[WebPush] Initialized successfully with ${subscriptionsMap.size} stored subscriptions`);
    return { publicKey: vapidPublicKey, initialized: vapidDetailsConfigured };
  } catch (err) {
    console.error('[WebPush] Initialization error:', err);
    return { publicKey: vapidPublicKey, initialized: false };
  }
}

export function getVapidPublicKey(): string {
  if (!vapidDetailsConfigured || !isValidVapidPublicKey(vapidPublicKey)) {
    initWebPush();
  }
  return vapidPublicKey;
}

export function getVapidKeyPair(): { publicKey: string; privateKey: string } {
  if (!vapidDetailsConfigured || !isValidVapidPublicKey(vapidPublicKey) || !isValidVapidPrivateKey(vapidPrivateKey)) {
    initWebPush();
  }
  return { publicKey: vapidPublicKey, privateKey: vapidPrivateKey };
}

/**
 * Restores persisted VAPID keys (e.g. from Cloud Firestore) unless explicit VALID env vars override them.
 * Keeps VAPID keys identical across container restarts/redeploys so sleeping smartphones'
 * PushSubscriptions NEVER break with HTTP 401/403!
 */
export function hydrateVapidKeyPair(keys?: { publicKey?: string; privateKey?: string } | null): boolean {
  if (hasValidEnvVapidKeys()) {
    return false;
  }
  if (!keys || !isValidVapidPublicKey(keys.publicKey) || !isValidVapidPrivateKey(keys.privateKey)) {
    return false;
  }
  try {
    const pub = String(keys.publicKey).trim();
    const priv = String(keys.privateKey).trim();

    const changed = pub !== vapidPublicKey || priv !== vapidPrivateKey || !vapidDetailsConfigured;
    if (!applyVapidDetails(pub, priv)) {
      return false;
    }

    try {
      fs.writeFileSync(
        VAPID_FILE,
        JSON.stringify(
          {
            publicKey: vapidPublicKey,
            privateKey: vapidPrivateKey,
            hydratedAt: new Date().toISOString()
          },
          null,
          2
        ),
        'utf-8'
      );
    } catch {}

    if (changed) {
      console.log('[WebPush] Hydrated persistent valid VAPID keys from cloud state');
    }
    return true;
  } catch (err) {
    console.warn('[WebPush] Failed to hydrate VAPID keys:', err);
    return false;
  }
}

export function hasEndpointSubscription(endpoint?: string): boolean {
  if (!endpoint) return false;
  return subscriptionsMap.has(endpoint);
}

export function getSubscriptionByEndpoint(endpoint?: string): StoredPushSubscription | undefined {
  if (!endpoint) return undefined;
  return subscriptionsMap.get(endpoint);
}

export function hasSubscriptionForUser(userId?: string, extraIdentifiers?: string[]): boolean {
  const allRawIds = [userId, ...(Array.isArray(extraIdentifiers) ? extraIdentifiers : [])]
    .map((id) => String(id || '').trim().toLowerCase())
    .filter(Boolean);
  if (allRawIds.length === 0) return false;

  const targetIds = new Set<string>();
  for (const cleanId of allRawIds) {
    const rawNum = cleanId.replace(/^tg-/, '');
    const rawEmail = cleanId.replace(/^user-/, '');
    targetIds.add(cleanId);
    targetIds.add(`tg-${rawNum}`);
    targetIds.add(rawNum);
    targetIds.add(rawEmail);
    targetIds.add(`user-${rawEmail}`);
  }

  for (const entry of subscriptionsMap.values()) {
    const entryUser = (entry.userId || '').toLowerCase();
    const entryWebUser = (entry.webUserId || '').toLowerCase();
    const entrySupportUser = (entry.supportUserId || '').toLowerCase();
    const entryEmail = (entry.userEmail || '').toLowerCase();
    const entryName = (entry.userName || '').toLowerCase();

    if (
      (entryUser && targetIds.has(entryUser)) ||
      (entryWebUser && targetIds.has(entryWebUser)) ||
      (entrySupportUser && targetIds.has(entrySupportUser)) ||
      (entryName && targetIds.has(entryName)) ||
      (entryEmail && targetIds.has(entryEmail))
    ) {
      return true;
    }
  }
  return false;
}

export function getAllPushSubscriptions(): StoredPushSubscription[] {
  return Array.from(subscriptionsMap.values());
}

export function hydratePushSubscriptions(list: StoredPushSubscription[]): void {
  if (!Array.isArray(list)) return;
  let added = 0;
  for (const sub of list) {
    if (sub && sub.endpoint && sub.keys?.p256dh && sub.keys?.auth && !subscriptionsMap.has(sub.endpoint)) {
      subscriptionsMap.set(sub.endpoint, sub);
      added++;
    }
  }
  if (added > 0) {
    savePushSubscriptions();
  }
}

function loadPushSubscriptions(): void {
  try {
    if (fs.existsSync(PUSH_SUBSCRIPTIONS_FILE)) {
      const raw = fs.readFileSync(PUSH_SUBSCRIPTIONS_FILE, 'utf-8');
      const parsed: StoredPushSubscription[] = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        subscriptionsMap.clear();
        for (const sub of parsed) {
          if (sub && sub.endpoint && sub.keys?.p256dh && sub.keys?.auth) {
            subscriptionsMap.set(sub.endpoint, sub);
          }
        }
      }
    }
  } catch (err) {
    console.error('[WebPush] Error loading subscriptions:', err);
  }
}

function savePushSubscriptions(): void {
  try {
    const list = Array.from(subscriptionsMap.values());
    fs.writeFileSync(PUSH_SUBSCRIPTIONS_FILE, JSON.stringify(list, null, 2), 'utf-8');
  } catch (err) {
    console.error('[WebPush] Error saving subscriptions:', err);
  }
}

export function saveSubscription(data: {
  subscription: {
    endpoint: string;
    keys: {
      p256dh: string;
      auth: string;
    };
  };
  oldEndpoint?: string;
  userId?: string;
  webUserId?: string;
  supportUserId?: string;
  userEmail?: string;
  userName?: string;
  isAdmin?: boolean;
  userAgent?: string;
  chatSettings?: Record<string, any>;
}): boolean {
  try {
    if (!data.subscription || !data.subscription.endpoint || !data.subscription.keys?.p256dh || !data.subscription.keys?.auth) {
      return false;
    }

    const endpoint = data.subscription.endpoint;
    const oldSub = data.oldEndpoint && data.oldEndpoint !== endpoint ? subscriptionsMap.get(data.oldEndpoint) : undefined;
    const existing = subscriptionsMap.get(endpoint) || oldSub;
    const now = new Date().toISOString();

    if (data.oldEndpoint && data.oldEndpoint !== endpoint) {
      subscriptionsMap.delete(data.oldEndpoint);
    }

    const stored: StoredPushSubscription = {
      endpoint,
      keys: {
        p256dh: data.subscription.keys.p256dh,
        auth: data.subscription.keys.auth
      },
      userId: data.userId || existing?.userId,
      webUserId: data.webUserId || existing?.webUserId,
      supportUserId: data.supportUserId || existing?.supportUserId,
      userEmail: data.userEmail || existing?.userEmail,
      userName: data.userName || existing?.userName,
      isAdmin: typeof data.isAdmin === 'boolean' ? data.isAdmin : existing?.isAdmin,
      userAgent: data.userAgent || existing?.userAgent,
      chatSettings: data.chatSettings || existing?.chatSettings,
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };

    // Safe deduplication: ONLY prune an older endpoint if BOTH subscriptions have an explicit,
    // exact-matching User-Agent string AND the same push provider host (same browser/device re-subscribing).
    // NEVER delete subscriptions when userAgent is absent or differs (e.g. desktop + sleeping smartphone!).
    const targetUserId = (stored.userId || '').trim().toLowerCase();
    const targetWebId = (stored.webUserId || '').trim().toLowerCase();
    const targetEmail = (stored.userEmail || '').trim().toLowerCase();
    const targetAgent = (stored.userAgent || '').trim();
    let targetHost = '';
    try {
      targetHost = new URL(endpoint).host;
    } catch {}

    if (targetAgent && (targetUserId || targetWebId || targetEmail)) {
      for (const [ep, sub] of subscriptionsMap.entries()) {
        if (ep === endpoint) continue;
        const subUser = (sub.userId || '').trim().toLowerCase();
        const subWeb = (sub.webUserId || '').trim().toLowerCase();
        const subEmail = (sub.userEmail || '').trim().toLowerCase();
        const sameUser = (targetUserId && (subUser === targetUserId || subWeb === targetUserId)) ||
                         (targetWebId && (subWeb === targetWebId || subUser === targetWebId)) ||
                         (targetEmail && subEmail === targetEmail);
        const subAgent = (sub.userAgent || '').trim();
        let subHost = '';
        try {
          subHost = new URL(ep).host;
        } catch {}
        const sameExactDevice = Boolean(subAgent && targetAgent === subAgent && (!targetHost || !subHost || targetHost === subHost));
        if (sameUser && sameExactDevice) {
          subscriptionsMap.delete(ep);
        }
      }
    }

    subscriptionsMap.set(endpoint, stored);
    savePushSubscriptions();
    console.log(`[WebPush] Subscription saved (Total: ${subscriptionsMap.size}) for user ${stored.userName || stored.userId || stored.userEmail || 'Guest'}`);
    return true;
  } catch (err) {
    console.error('[WebPush] Save subscription error:', err);
    return false;
  }
}

export function updateSubscriberChatSettings(params: {
  userId?: string;
  userEmail?: string;
  userName?: string;
  chatSettings: Record<string, any>;
}): void {
  try {
    const cleanId = (params.userId || '').trim().toLowerCase();
    const cleanEmail = (params.userEmail || '').trim().toLowerCase();
    let updated = false;

    for (const [endpoint, sub] of subscriptionsMap.entries()) {
      const subId = (sub.userId || '').trim().toLowerCase();
      const subWebId = (sub.webUserId || '').trim().toLowerCase();
      const subEmail = (sub.userEmail || '').trim().toLowerCase();
      if ((cleanId && (subId === cleanId || subWebId === cleanId)) || (cleanEmail && subEmail === cleanEmail)) {
        subscriptionsMap.set(endpoint, {
          ...sub,
          userId: params.userId || sub.userId,
          userEmail: params.userEmail || sub.userEmail,
          userName: params.userName || sub.userName,
          chatSettings: params.chatSettings,
          updatedAt: new Date().toISOString()
        });
        updated = true;
      }
    }

    if (updated) {
      savePushSubscriptions();
    }
  } catch (err) {
    console.warn('[WebPush] Error updating subscriber chat settings:', err);
  }
}

export function removeSubscription(endpoint: string): boolean {
  try {
    if (!endpoint) return false;
    const removed = subscriptionsMap.delete(endpoint);
    if (removed) {
      savePushSubscriptions();
      console.log(`[WebPush] Removed subscription (Remaining: ${subscriptionsMap.size})`);
    }
    return removed;
  } catch (err) {
    console.error('[WebPush] Remove subscription error:', err);
    return false;
  }
}

export function getSubscriptionsCount(): number {
  return subscriptionsMap.size;
}

/**
 * Send Web Push notification to a specific push subscription
 */
export async function sendPushNotification(
  sub: webpush.PushSubscription | StoredPushSubscription,
  payload: PushNotificationPayload
): Promise<boolean> {
  try {
    if (!sub || !sub.endpoint || !sub.keys) {
      return false;
    }

    if (!vapidDetailsConfigured || !isValidVapidPublicKey(vapidPublicKey)) {
      initWebPush();
    }

    const isSilent = payload.silent === true;
    const pushPayload = JSON.stringify({
      title: payload.title || '💬 DiabaAI',
      body: payload.body || 'Новое уведомление',
      icon: payload.icon || '/icons/icon-192.png',
      badge: payload.badge || '/icons/icon-192.png',
      tag: payload.tag || 'diaba_notification',
      vibrate: isSilent ? undefined : (Array.isArray(payload.vibrate) ? payload.vibrate : [400, 150, 400, 150, 500]),
      silent: isSilent,
      renotify: typeof payload.renotify === 'boolean' ? payload.renotify : true,
      requireInteraction: typeof payload.requireInteraction === 'boolean' ? payload.requireInteraction : true,
      timestamp: Date.now(),
      data: payload.data || { url: '/?tab=community_chat&openChat=true' },
      actions: payload.actions || [
        { action: 'open_chat', title: '💬 Открыть DiabaAI' }
      ]
    });

    const webPushSub = {
      endpoint: sub.endpoint,
      keys: {
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth
      }
    };

    // Use high urgency and 24h TTL without static Topic collapsing so FCM/APNs
    // reliably wakes sleeping smartphones in Doze/Low Power mode.
    await webpush.sendNotification(webPushSub, pushPayload, {
      TTL: 86400, // 24 hours
      urgency: 'high'
    });

    return true;
  } catch (err: any) {
    const statusCode = err?.statusCode;
    if (statusCode === 404 || statusCode === 410 || statusCode === 401 || statusCode === 403) {
      // Expired, unsubscribed, or VAPID mismatched subscription -> clean up
      console.log(`[WebPush] Subscription expired or invalid (${statusCode}). Removing ${sub.endpoint.slice(0, 48)}...`);
      removeSubscription(sub.endpoint);
    } else {
      console.warn(`[WebPush] Push delivery warning (${statusCode || err?.message || 'unknown'}):`, err?.body || err);
    }
    return false;
  }
}

/**
 * Broadcast push notification to all stored device subscriptions
 */
export async function broadcastPushNotification(
  payload: PushNotificationPayload,
  excludeUserIdOrEndpoint?: string,
  customizer?: (sub: StoredPushSubscription) => PushNotificationPayload | null
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;

  const entries = Array.from(subscriptionsMap.values());
  for (const entry of entries) {
    // Exclude sender's own device if requested
    if (excludeUserIdOrEndpoint) {
      if (
        entry.userId === excludeUserIdOrEndpoint ||
        entry.webUserId === excludeUserIdOrEndpoint ||
        entry.endpoint === excludeUserIdOrEndpoint
      ) {
        continue;
      }
    }

    const effectivePayload = customizer ? customizer(entry) : payload;
    if (!effectivePayload) {
      continue;
    }

    const ok = await sendPushNotification(entry, effectivePayload);
    if (ok) {
      sent++;
    } else {
      failed++;
    }
  }

  return { sent, failed };
}

/**
 * Send Web Push notification to a specific user (by userId, webUserId, email or username)
 */
/**
 * Send Web Push notification to a specific user (by userId, webUserId, email or username)
 * Enforces strict per-device deduplication so a user never receives duplicate/triplicate pushes.
 */
export async function sendPushToUser(
  userId: string,
  payload: PushNotificationPayload,
  extraIdentifiers?: string[]
): Promise<number> {
  let sent = 0;
  const allRawIds = [userId, ...(Array.isArray(extraIdentifiers) ? extraIdentifiers : [])]
    .map((id) => String(id || '').trim().toLowerCase())
    .filter(Boolean);

  if (allRawIds.length === 0) {
    return 0;
  }

  const targetIds = new Set<string>();
  for (const cleanId of allRawIds) {
    const rawNum = cleanId.replace(/^tg-/, '');
    const rawEmail = cleanId.replace(/^user-/, '');
    targetIds.add(cleanId);
    targetIds.add(`tg-${rawNum}`);
    targetIds.add(rawNum);
    targetIds.add(rawEmail);
    targetIds.add(`user-${rawEmail}`);
  }

  // Collect and sort all matching subscriptions, newest first
  const matchingEntries: StoredPushSubscription[] = [];
  for (const entry of subscriptionsMap.values()) {
    const entryUser = (entry.userId || '').toLowerCase();
    const entryWebUser = (entry.webUserId || '').toLowerCase();
    const entrySupportUser = (entry.supportUserId || '').toLowerCase();
    const entryEmail = (entry.userEmail || '').toLowerCase();
    const entryName = (entry.userName || '').toLowerCase();

    if (
      (entryUser && targetIds.has(entryUser)) ||
      (entryWebUser && targetIds.has(entryWebUser)) ||
      (entrySupportUser && targetIds.has(entrySupportUser)) ||
      (entryName && targetIds.has(entryName)) ||
      (entryEmail && targetIds.has(entryEmail))
    ) {
      matchingEntries.push(entry);
    }
  }

  if (matchingEntries.length === 0) {
    console.log(`[WebPush] No subscription found for userId "${userId}".`);
    return 0;
  }

  // Sort latest updated first
  matchingEntries.sort((a, b) => {
    const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return timeB - timeA;
  });

  // Deduplicate strictly by unique endpoint so every active device of the user
  // (e.g., sleeping smartphone + desktop/tablet) reliably receives the alert.
  const contactedEndpoints = new Set<string>();

  for (const entry of matchingEntries) {
    if (contactedEndpoints.has(entry.endpoint)) continue;

    const ok = await sendPushNotification(entry, payload);
    if (ok) {
      sent++;
      contactedEndpoints.add(entry.endpoint);
    }
  }

  return sent;
}

/**
 * Send Web Push notification to all administrator subscriptions
 */
export async function sendPushToAdmins(
  adminEmails: string[],
  adminUsernames: string[],
  payload: PushNotificationPayload,
  excludeUserId?: string
): Promise<number> {
  let sent = 0;
  const emailSet = new Set(
    (adminEmails || []).map((e) => String(e || '').trim().toLowerCase()).filter(Boolean)
  );
  const usernameSet = new Set(
    (adminUsernames || []).map((u) => String(u || '').replace(/^@/, '').trim().toLowerCase()).filter(Boolean)
  );
  const excludeClean = String(excludeUserId || '').trim().toLowerCase();

  const matchingAdminEntries: StoredPushSubscription[] = [];
  for (const entry of subscriptionsMap.values()) {
    const entryUser = (entry.userId || '').trim().toLowerCase();
    const entryWebUser = (entry.webUserId || '').trim().toLowerCase();
    const entrySupportUser = (entry.supportUserId || '').trim().toLowerCase();
    const entryEmail = (entry.userEmail || '').trim().toLowerCase();
    const entryName = (entry.userName || '').replace(/^@/, '').trim().toLowerCase();
    const rawUserEmail = entryUser.replace(/^user-/, '');

    if (
      excludeClean &&
      (entryUser === excludeClean ||
        entryWebUser === excludeClean ||
        entrySupportUser === excludeClean ||
        entryEmail === excludeClean)
    ) {
      continue;
    }

    const isEntryAdmin =
      entry.isAdmin === true ||
      (entryEmail && emailSet.has(entryEmail)) ||
      (rawUserEmail && emailSet.has(rawUserEmail)) ||
      (entryName && usernameSet.has(entryName)) ||
      (entryUser && usernameSet.has(entryUser.replace(/^tg-/, '')));

    if (isEntryAdmin) {
      matchingAdminEntries.push(entry);
    }
  }

  if (matchingAdminEntries.length === 0) {
    return 0;
  }

  matchingAdminEntries.sort((a, b) => {
    const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return timeB - timeA;
  });

  const contactedEndpoints = new Set<string>();
  for (const entry of matchingAdminEntries) {
    if (contactedEndpoints.has(entry.endpoint)) continue;
    const ok = await sendPushNotification(entry, payload);
    if (ok) {
      sent++;
      contactedEndpoints.add(entry.endpoint);
    }
  }

  return sent;
}

/**
 * Schedule a delayed push notification on the server
 * This allows the user to test push notification on their locked/sleeping phone!
 * Guarantees exactly ONE notification delivery to the intended device / user.
 */
export function scheduleDelayedPush(
  sub: webpush.PushSubscription | StoredPushSubscription | null,
  delaySeconds: number,
  payload: PushNotificationPayload,
  timerId?: string,
  onTrigger?: () => Promise<void> | void,
  targetUserId?: string,
  extraIdentifiers?: string[]
): string {
  const id = timerId || `timer_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  // Clear previous timer with same ID if exists
  if (activeScheduledTimers.has(id)) {
    clearTimeout(activeScheduledTimers.get(id)!);
    activeScheduledTimers.delete(id);
  }

  const ms = Math.max(1, delaySeconds) * 1000;

  const timeout = setTimeout(async () => {
    activeScheduledTimers.delete(id);
    console.log(`[WebPush] Firing delayed push notification (timer ${id})...`);

    try {
      let sentCount = 0;
      if (targetUserId) {
        sentCount = await sendPushToUser(targetUserId, payload, extraIdentifiers);
      }
      if (sentCount === 0 && sub && sub.endpoint) {
        const ok = await sendPushNotification(sub, payload);
        if (ok) sentCount = 1;
      }
    } catch (e) {
      console.warn('[WebPush] Error firing delayed push:', e);
    }

    if (onTrigger) {
      try {
        await onTrigger();
      } catch (e) {
        console.warn('[WebPush] onTrigger callback error:', e);
      }
    }
  }, ms);

  activeScheduledTimers.set(id, timeout);
  return id;
}

/**
 * Cancel a scheduled push timer
 */
export function cancelScheduledPush(timerId: string): boolean {
  if (activeScheduledTimers.has(timerId)) {
    clearTimeout(activeScheduledTimers.get(timerId)!);
    activeScheduledTimers.delete(timerId);
    return true;
  }
  return false;
}

