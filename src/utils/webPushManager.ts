import { UserProfile } from '../types';
import { getWebUserId } from '../data/plansData';
import { getChatNotificationSettings } from './communityChatNotifications';

export function resolveUniquePushUserId(userProfile?: UserProfile): string {
  if (userProfile?.email && userProfile.email.trim()) {
    return `user-${userProfile.email.trim().toLowerCase()}`;
  }
  if (userProfile?.id && userProfile.id.trim() && userProfile.id.trim() !== 'user-1') {
    return userProfile.id.trim();
  }
  if (typeof window !== 'undefined') {
    try {
      const storedEmail = (
        localStorage.getItem('diabaai_user_email') ||
        localStorage.getItem('user_email') ||
        ''
      ).trim().toLowerCase();
      if (storedEmail) return `user-${storedEmail}`;

      const rawProf = localStorage.getItem('dia_user_profile_v2') || localStorage.getItem('diaba_profile');
      if (rawProf) {
        const parsed = JSON.parse(rawProf);
        if (parsed?.email && String(parsed.email).trim()) {
          return `user-${String(parsed.email).trim().toLowerCase()}`;
        }
      }
    } catch {}
    const chatUid = localStorage.getItem('diaba_chat_stable_uid');
    if (chatUid && chatUid !== 'user-1') return chatUid;
  }
  return getWebUserId();
}

/**
 * Converts a VAPID public key string from base64url to Uint8Array for PushManager
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Compares existing PushSubscription's applicationServerKey with current server VAPID public key
 */
function isSameVapidKey(existingKeyBuffer: ArrayBuffer | null | undefined, expectedKey: Uint8Array): boolean {
  if (!existingKeyBuffer) return true;
  const existingBytes = new Uint8Array(existingKeyBuffer);
  if (existingBytes.length !== expectedKey.length) return false;
  for (let i = 0; i < existingBytes.length; i++) {
    if (existingBytes[i] !== expectedKey[i]) return false;
  }
  return true;
}

/**
 * Ensures Service Worker is registered with correct scope
 */
export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    reg.update().catch(() => {});
    await navigator.serviceWorker.ready;
    return reg;
  } catch (err) {
    console.warn('[WebPushManager] SW registration error:', err);
    return null;
  }
}

/**
 * Fetches VAPID public key from backend
 */
export async function fetchVapidPublicKey(): Promise<string | null> {
  try {
    const res = await fetch('/api/push/vapid-public-key');
    if (!res.ok) return null;
    const data = await res.json();
    return data.publicKey || null;
  } catch (err) {
    console.warn('[WebPushManager] Failed to fetch VAPID key:', err);
    return null;
  }
}

/**
 * Checks if current browser / device has an active PushSubscription
 */
export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch (err) {
    console.warn('[WebPushManager] Error getting subscription:', err);
    return null;
  }
}

/**
 * Persists the user's push identity inside the Service Worker cache so
 * `pushsubscriptionchange` events retain userId/email/webUserId while app is closed.
 */
export function syncIdentityToServiceWorker(
  reg: ServiceWorkerRegistration | null | undefined,
  identity: {
    userId?: string;
    webUserId?: string;
    supportUserId?: string;
    userEmail?: string;
    userName?: string;
    isAdmin?: boolean;
    userAgent?: string;
  }
): void {
  try {
    const worker =
      reg?.active ||
      reg?.waiting ||
      reg?.installing ||
      (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? navigator.serviceWorker.controller
        : null);
    if (worker && typeof worker.postMessage === 'function') {
      worker.postMessage({
        type: 'SAVE_PUSH_IDENTITY',
        identity
      });
    }
  } catch {}
}

function resolvePushIdentityMeta(userProfile?: UserProfile) {
  const targetUserId = resolveUniquePushUserId(userProfile);
  const webUserId = getWebUserId();

  let resolvedEmail = userProfile?.email || '';
  let resolvedName = userProfile?.name || '';
  try {
    if (!resolvedEmail) {
      resolvedEmail = localStorage.getItem('diabaai_user_email') || localStorage.getItem('user_email') || '';
    }
    if (!resolvedName || !resolvedEmail) {
      const rawProf = localStorage.getItem('dia_user_profile_v2') || localStorage.getItem('diaba_profile');
      if (rawProf) {
        const parsed = JSON.parse(rawProf);
        if (!resolvedName && parsed?.name) resolvedName = parsed.name;
        if (!resolvedEmail && parsed?.email) resolvedEmail = parsed.email;
      }
    }
  } catch {}

  let supportUserId = '';
  let isAdminClient = false;
  try {
    supportUserId = localStorage.getItem('diaba_support_user_id') || '';
    isAdminClient =
      localStorage.getItem('diabaai_admin_authed') === 'true' ||
      ['wowodoley@gmail.com', 'uchinserg@gmail.com'].includes(resolvedEmail.trim().toLowerCase());
  } catch {}

  return {
    userId: targetUserId,
    webUserId,
    supportUserId: supportUserId || undefined,
    userEmail: resolvedEmail,
    userName: resolvedName,
    isAdmin: isAdminClient,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined
  };
}

/**
 * Subscribe browser to Web Push notifications and sync with backend server
 * This is the crucial step that enables lockscreen push notifications on sleeping phones!
 */
export async function subscribeToWebPushNotifications(userProfile?: UserProfile): Promise<{
  success: boolean;
  subscription?: PushSubscription | null;
  error?: string;
}> {
  if (typeof window === 'undefined') {
    return { success: false, error: 'NO_WINDOW' };
  }
  if (!('serviceWorker' in navigator)) {
    return { success: false, error: 'NO_SERVICE_WORKER' };
  }
  if (!('PushManager' in window)) {
    return { success: false, error: 'NO_PUSH_MANAGER' };
  }
  if (!('Notification' in window)) {
    return { success: false, error: 'NO_NOTIFICATION_API' };
  }

  try {
    // 1. Ensure permission is requested & granted
    let permission = Notification.permission;
    if (permission !== 'granted') {
      permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
      return { success: false, error: 'PERMISSION_DENIED' };
    }

    // 2. Ensure Service Worker is registered and ready
    const reg = await registerAppServiceWorker();
    if (!reg) {
      return { success: false, error: 'SW_REGISTER_FAILED' };
    }

    // 3. Fetch VAPID public key from backend
    const vapidPublicKey = await fetchVapidPublicKey();
    if (!vapidPublicKey) {
      return { success: false, error: 'NO_VAPID_KEY' };
    }

    const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

    // 4. Subscribe with PushManager (and auto-recover if old subscription used a different VAPID key)
    let subscription = await reg.pushManager.getSubscription();
    let oldEndpoint: string | undefined;
    if (subscription && !isSameVapidKey(subscription.options?.applicationServerKey, applicationServerKey)) {
      console.log('[WebPushManager] Detected VAPID key change; refreshing PushSubscription...');
      oldEndpoint = subscription.endpoint;
      try {
        await subscription.unsubscribe();
      } catch {}
      subscription = null;
    }

    if (!subscription) {
      try {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey as any
        });
      } catch (subErr: any) {
        // Handle InvalidStateError if browser had a lingering subscription with different key
        const staleSub = await reg.pushManager.getSubscription();
        if (staleSub) {
          oldEndpoint = oldEndpoint || staleSub.endpoint;
          await staleSub.unsubscribe();
        }
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey as any
        });
      }
    }

    // 5. Send subscription to server and verify acceptance
    if (subscription) {
      const subJson = subscription.toJSON();
      const identity = resolvePushIdentityMeta(userProfile);
      const chatSettings = getChatNotificationSettings();

      // Cache identity in Service Worker so background pushsubscriptionchange preserves ownership
      syncIdentityToServiceWorker(reg, identity);

      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: subJson,
          oldEndpoint,
          userId: identity.userId,
          webUserId: identity.webUserId,
          supportUserId: identity.supportUserId,
          userEmail: identity.userEmail,
          userName: identity.userName,
          isAdmin: identity.isAdmin,
          userAgent: identity.userAgent,
          chatSettings
        })
      });

      if (!res.ok) {
        return { success: false, subscription, error: `SERVER_HTTP_${res.status}` };
      }
      try {
        const resData = await res.json();
        if (resData && resData.success === false) {
          return { success: false, subscription, error: resData.message || 'SERVER_SUBSCRIBE_REJECTED' };
        }
      } catch {}
    }

    return { success: true, subscription };
  } catch (err: any) {
    console.error('[WebPushManager] Subscription failure:', err);
    return { success: false, error: err?.message || 'UNKNOWN_ERROR' };
  }
}

/**
 * Verifies that the current device's PushSubscription is still registered on the backend
 * and matches the server's active VAPID public key. Automatically re-subscribes if missing or stale.
 */
export async function verifyAndHealWebPushSubscription(userProfile?: UserProfile): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }

  try {
    const reg = await registerAppServiceWorker();
    if (!reg) return false;

    const existingSub = await reg.pushManager.getSubscription();
    const identity = resolvePushIdentityMeta(userProfile);

    if (!existingSub) {
      const res = await subscribeToWebPushNotifications(userProfile);
      return res.success;
    }

    // Keep SW identity fresh on every wake
    syncIdentityToServiceWorker(reg, identity);

    const verifyRes = await fetch('/api/push/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: existingSub.endpoint,
        userId: identity.userId,
        webUserId: identity.webUserId,
        supportUserId: identity.supportUserId,
        userEmail: identity.userEmail,
        isAdmin: identity.isAdmin
      })
    });

    if (!verifyRes.ok) {
      const res = await subscribeToWebPushNotifications(userProfile);
      return res.success;
    }

    const data = await verifyRes.json();
    const serverKeyBytes = data?.publicKey ? urlBase64ToUint8Array(data.publicKey) : null;
    const keyMatches = serverKeyBytes
      ? isSameVapidKey(existingSub.options?.applicationServerKey, serverKeyBytes)
      : true;

    if (!data?.registered || !keyMatches || data?.metadataNeedsSync) {
      console.log('[WebPushManager] Subscription missing, metadata outdated, or VAPID changed — auto-healing...');
      const res = await subscribeToWebPushNotifications(userProfile);
      return res.success;
    }

    return true;
  } catch (err) {
    console.warn('[WebPushManager] Verify/heal skipped:', err);
    return false;
  }
}

/**
 * Unsubscribe from Web Push notifications
 */
export async function unsubscribeFromWebPushNotifications(): Promise<boolean> {
  try {
    const existing = await getExistingPushSubscription();
    if (existing) {
      const endpoint = existing.endpoint;
      await existing.unsubscribe();
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint })
      });
    }
    return true;
  } catch (err) {
    console.error('[WebPushManager] Unsubscribe error:', err);
    return false;
  }
}

/**
 * Send a delayed test push notification from the server!
 * The server holds the timer (e.g. 5 seconds), so the user can lock their phone right away
 * and the push is delivered via Google/Apple push servers while the phone is sleeping!
 */
export async function requestServerDelayedLockscreenPush(
  delaySeconds: number = 5,
  userProfile?: UserProfile
): Promise<{ success: boolean; hasSubscription?: boolean; message: string }> {
  try {
    const identity = resolvePushIdentityMeta(userProfile);

    // 1. Try to ensure active Web Push subscription (if browser supports it)
    let subObj: any = null;
    try {
      const subResult = await subscribeToWebPushNotifications(userProfile);
      if (subResult.subscription) {
        subObj = subResult.subscription.toJSON();
      }
    } catch (e) {
      console.warn('[WebPushManager] Could not get PushSubscription directly:', e);
    }

    // 2. Send request to server to schedule delayed push & Telegram alert
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subObj,
        userId: identity.userId,
        webUserId: identity.webUserId,
        userEmail: identity.userEmail,
        userAgent: identity.userAgent,
        delaySeconds,
        title: '🔔 DiabaAI: Push на заблокированный экран',
        body: '✨ Уведомление успешно доставлено через Web Push даже на заблокированный телефон!'
      })
    });

    const data = await res.json();
    const ok = res.ok && data.success !== false && data.hasSubscription !== false;
    return {
      success: ok,
      hasSubscription: data.hasSubscription,
      message: data.message || (ok ? 'Тестовое уведомление запланировано на сервере' : 'Не удалось запланировать Push')
    };
  } catch (err: any) {
    console.error('[WebPushManager] Test push request failed:', err);
    throw err;
  }
}

/**
 * Schedule a 2-hour or custom glucose check reminder on the server
 */
export async function scheduleServerGlucosePushReminder(
  delayMinutes: number,
  label: string,
  userProfile?: UserProfile
): Promise<boolean> {
  try {
    const subResult = await subscribeToWebPushNotifications(userProfile);
    if (!subResult.success || !subResult.subscription) return false;
    const identity = resolvePushIdentityMeta(userProfile);

    const res = await fetch('/api/push/schedule-glucose-reminder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subResult.subscription.toJSON(),
        delayMinutes,
        label,
        userId: identity.userId,
        webUserId: identity.webUserId,
        userEmail: identity.userEmail,
        userAgent: identity.userAgent
      })
    });

    return res.ok;
  } catch {
    return false;
  }
}
