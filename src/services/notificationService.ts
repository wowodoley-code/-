import { getWebUserId } from '../data/plansData';
import { GlucoseTimerState } from '../utils/glucoseTimer';
import {
  resolveUniquePushUserId,
  urlBase64ToUint8Array,
  registerAppServiceWorker,
  syncIdentityToServiceWorker
} from '../utils/webPushManager';
import { getChatNotificationSettings } from '../utils/communityChatNotifications';
import { UserReminder } from '../types';

function isSameVapidKey(existingKeyBuffer: ArrayBuffer | null | undefined, expectedKey: Uint8Array): boolean {
  if (!existingKeyBuffer) return true;
  const existingBytes = new Uint8Array(existingKeyBuffer);
  if (existingBytes.length !== expectedKey.length) return false;
  for (let i = 0; i < existingBytes.length; i++) {
    if (existingBytes[i] !== expectedKey[i]) return false;
  }
  return true;
}

function resolveStoredPushMeta(): {
  userEmail: string;
  profileName: string;
  supportUserId?: string;
  isAdmin: boolean;
} {
  let profileName = 'Пользователь';
  let userEmail = '';
  let supportUserId = '';
  let isAdmin = false;
  try {
    userEmail = localStorage.getItem('diabaai_user_email') || localStorage.getItem('user_email') || '';
    const raw = localStorage.getItem('dia_user_profile_v2') || localStorage.getItem('diaba_profile');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.name) profileName = parsed.name;
      if (!userEmail && parsed?.email) userEmail = parsed.email;
    }
    supportUserId = localStorage.getItem('diaba_support_user_id') || '';
    const cleanEmail = userEmail.trim().toLowerCase();
    isAdmin =
      localStorage.getItem('diabaai_admin_authed') === 'true' ||
      ['wowodoley@gmail.com', 'uchinserg@gmail.com'].includes(cleanEmail);
  } catch {}
  return {
    userEmail,
    profileName,
    supportUserId: supportUserId || undefined,
    isAdmin
  };
}

/**
 * Initializes and registers Web Push subscription with Service Worker
 * Ensures background push notifications work even when app is closed / screen is locked.
 */
export async function initPushNotifications(requestUserPermission: boolean = false): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }

  try {
    // 1. Ensure Service Worker registration is active and up-to-date
    await registerAppServiceWorker();
    const registration = await navigator.serviceWorker.ready;
    if (!registration) return false;

    // 2. Request permission if requested by explicit user action and not granted yet
    if (requestUserPermission && 'Notification' in window && Notification.permission !== 'granted') {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') return false;
      } catch (e) {
        console.warn('[NotificationService] Notification permission error:', e);
      }
    }

    if (!('Notification' in window) || Notification.permission !== 'granted') {
      return false;
    }

    // 3. Fetch server's current VAPID public key
    const res = await fetch('/api/push/vapid-public-key');
    if (!res.ok) return false;
    const data = await res.json();
    const vapidPublicKey = data?.publicKey;
    if (!vapidPublicKey) return false;

    const convertedKey = urlBase64ToUint8Array(vapidPublicKey);

    // 4. Check existing subscription and refresh if VAPID key changed
    let subscription = await registration.pushManager.getSubscription();
    let oldEndpoint: string | undefined;
    if (subscription && !isSameVapidKey(subscription.options?.applicationServerKey, convertedKey)) {
      oldEndpoint = subscription.endpoint;
      try {
        await subscription.unsubscribe();
      } catch {}
      subscription = null;
    }

    if (!subscription) {
      try {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: convertedKey as any
        });
      } catch {
        const staleSub = await registration.pushManager.getSubscription();
        if (staleSub) {
          oldEndpoint = oldEndpoint || staleSub.endpoint;
          await staleSub.unsubscribe();
        }
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: convertedKey as any
        });
      }
    }

    // 5. Send subscription to server with unified user identifiers
    if (subscription) {
      const userId = resolveUniquePushUserId();
      const webUserId = getWebUserId();
      const { userEmail, profileName, supportUserId, isAdmin } = resolveStoredPushMeta();

      syncIdentityToServiceWorker(registration, {
        userId,
        webUserId,
        supportUserId,
        userEmail,
        userName: profileName,
        isAdmin: isAdmin || undefined,
        userAgent: navigator.userAgent
      });

      const subRes = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: subscription.toJSON ? subscription.toJSON() : subscription,
          oldEndpoint,
          userId,
          webUserId,
          supportUserId,
          userEmail,
          userName: profileName,
          isAdmin: isAdmin || undefined,
          userAgent: navigator.userAgent,
          chatSettings: getChatNotificationSettings()
        })
      });
      if (!subRes.ok) return false;
      try {
        const subData = await subRes.json();
        if (subData && subData.success === false) return false;
      } catch {}
      return true;
    }
  } catch (err) {
    console.warn('[NotificationService] Push subscription init skipped:', err);
  }
  return false;
}

/**
 * Schedules a background glucose reminder on the server
 * When targetTime is reached, server sends Web Push & Telegram alerts to wake the locked device.
 */
export async function scheduleServerGlucoseTimer(timerState: GlucoseTimerState): Promise<void> {
  if (typeof window === 'undefined') return;

  const userId = resolveUniquePushUserId();
  const webUserId = getWebUserId();
  const { userEmail, supportUserId } = resolveStoredPushMeta();

  if (!timerState.isActive || !timerState.targetTime || timerState.targetTime <= Date.now()) {
    // Only cancel the server timer if the user explicitly cancelled it BEFORE it triggered.
    // Never cancel when isTriggered === true, otherwise client clock drift could abort the server's lock-screen Web Push!
    if (!timerState.isTriggered) {
      try {
        fetch('/api/reminders/cancel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, webUserId, userEmail, reminderType: 'glucose' })
        }).catch(() => null);
      } catch {}
    }
    return;
  }

  try {
    // Ensure active PushSubscription is attached so locked/sleeping phone receives Web Push
    let pushSub: any = null;
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      try {
        await registerAppServiceWorker();
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub && 'Notification' in window && Notification.permission === 'granted') {
          await initPushNotifications(false);
          sub = await reg.pushManager.getSubscription();
        }
        if (sub) pushSub = sub.toJSON ? sub.toJSON() : sub;
      } catch {}
    }

    const remainingMs = Math.max(5000, Math.round(timerState.targetTime - Date.now()));
    const payload = {
      userId,
      webUserId,
      supportUserId,
      userEmail,
      userAgent: navigator.userAgent,
      targetTime: timerState.targetTime,
      remainingMs,
      durationMinutes: timerState.durationMinutes,
      label: timerState.label || 'Замер сахара крови',
      soundEnabled: timerState.soundEnabled !== false,
      type: timerState.type || 'postprandial',
      mealContext: timerState.mealContext,
      subscription: pushSub
    };

    await fetch('/api/reminders/glucose-timer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch((e) => console.warn('[NotificationService] Server timer sync warning:', e));
  } catch (e) {
    console.warn('[NotificationService] Error scheduling server timer:', e);
  }
}

/**
 * Synchronizes daily reminders (fasting glucose, medications, meals, bedtime) with the server background scheduler
 */
export async function syncDailyRemindersToServer(reminders: UserReminder[]): Promise<void> {
  if (typeof window === 'undefined') return;
  const userId = resolveUniquePushUserId();
  const webUserId = getWebUserId();
  const { userEmail } = resolveStoredPushMeta();
  const timezoneOffset = new Date().getTimezoneOffset(); // in minutes

  let pushSub: any = null;
  if ('serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) pushSub = sub.toJSON ? sub.toJSON() : sub;
    } catch {}
  }

  try {
    fetch('/api/reminders/daily-schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        webUserId,
        userEmail,
        subscription: pushSub,
        userAgent: navigator.userAgent,
        reminders,
        timezoneOffset
      })
    }).catch(() => null);
  } catch {}
}

/**
 * Test background push notification to verify delivery on sleeping phone
 */
export async function testBackgroundPushAlert(delaySeconds: number = 5): Promise<any> {
  await initPushNotifications(true);
  const userId = resolveUniquePushUserId();
  const webUserId = getWebUserId();
  const { userEmail } = resolveStoredPushMeta();
  let pushSub: any = null;
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) pushSub = sub.toJSON ? sub.toJSON() : sub;
    } catch {}
  }

  const res = await fetch('/api/push/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      webUserId,
      userEmail,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
      subscription: pushSub,
      delaySeconds,
      title: '🔔 DiabaAI: Тестовое оповещение',
      body: '✨ Оповещение успешно доставлено на заблокированный телефон!'
    })
  });
  return res.json();
}
