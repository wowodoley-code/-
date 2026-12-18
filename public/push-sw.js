// DiabaAI Dedicated Web Push & Lockscreen Notification Worker Module
// Imported by both Workbox production SW (dist/sw.js) and development SW (public/sw.js)

// Strict deduplication cache to guarantee only ONE notification is presented per event
const recentAlerts = new Map();
const DEDUP_WINDOW_MS = 6000; // 6-second window prevents double/triple firing

function shouldSuppressDuplicate(key) {
  const now = Date.now();
  for (const [k, t] of recentAlerts.entries()) {
    if (now - t > 30000) recentAlerts.delete(k);
  }
  const lastTime = recentAlerts.get(key);
  if (lastTime && (now - lastTime) < DEDUP_WINDOW_MS) {
    return true;
  }
  recentAlerts.set(key, now);
  return false;
}

const PUSH_META_CACHE = 'diaba-push-meta-v1';
const PUSH_IDENTITY_URL = '/__diaba_push_identity__';

async function saveCachedPushIdentity(identity) {
  try {
    if (!identity || typeof caches === 'undefined') return;
    const cache = await caches.open(PUSH_META_CACHE);
    await cache.put(
      PUSH_IDENTITY_URL,
      new Response(JSON.stringify(identity), {
        headers: { 'Content-Type': 'application/json' }
      })
    );
  } catch (_) {}
}

async function loadCachedPushIdentity() {
  try {
    if (typeof caches === 'undefined') return null;
    const cache = await caches.open(PUSH_META_CACHE);
    const resp = await cache.match(PUSH_IDENTITY_URL);
    if (!resp) return null;
    return await resp.json();
  } catch (_) {
    return null;
  }
}

self.addEventListener('push', (event) => {
  let title = '🩸 DiabaAI: Напоминание';
  let body = 'Пора сделать контрольный замер сахара или принять лекарство';
  let data = { url: '/?tab=diary&quickGlucose=true', tab: 'diary' };
  let icon = '/icons/icon-192.png';
  let badge = '/icons/icon-192.png';
  let tag = 'diaba_reminder';
  let silent = false;
  let requireInteraction = true;
  let renotify = true;
  let vibrate = [300, 150, 300, 150, 300];
  let actions = null;

  if (event.data) {
    try {
      const payload = event.data.json();
      if (payload.title) title = payload.title;
      if (payload.body) body = payload.body;
      if (payload.icon) icon = payload.icon;
      if (payload.badge) badge = payload.badge;
      if (payload.tag) tag = payload.tag;
      if (typeof payload.silent === 'boolean') silent = payload.silent;
      if (typeof payload.requireInteraction === 'boolean') requireInteraction = payload.requireInteraction;
      if (typeof payload.renotify === 'boolean') renotify = payload.renotify;
      if (Array.isArray(payload.vibrate)) vibrate = payload.vibrate;
      if (Array.isArray(payload.actions)) actions = payload.actions;
      if (payload.data) data = Object.assign({}, data, payload.data);
    } catch (e) {
      try {
        body = event.data.text() || body;
      } catch (_) {}
    }
  }

  const isGlucose = String(tag).includes('glucose') || String(tag).includes('postprandial') || String(tag).includes('hypo');
  const isChat = String(tag).includes('chat') || String(tag).includes('support');

  // For glucose & postprandial reminders, always force renotify & requireInteraction so locked/sleeping phone screen wakes and plays alert sound
  if (isGlucose) {
    renotify = true;
    requireInteraction = true;
    if (!silent && (!Array.isArray(vibrate) || vibrate.length === 0)) {
      vibrate = [400, 150, 400, 150, 500, 150, 400];
    }
  }

  // Always show a visible notification on every push event (required by userVisibleOnly: true
  // on Android Chrome & iOS Safari — skipping showNotification causes the OS to revoke push!).
  // Deduplicate gracefully via tag & renotify instead of silently dropping the push.
  const dedupKey = `${tag}|${title}|${body}`;
  const isDuplicateWithinWindow = shouldSuppressDuplicate(dedupKey);

  const notificationOptions = {
    body: body,
    icon: icon,
    badge: badge,
    tag: tag,
    timestamp: Date.now(),
    renotify: isDuplicateWithinWindow ? false : renotify,
    requireInteraction: requireInteraction,
    silent: isDuplicateWithinWindow ? true : silent,
    data: data
  };

  if (!notificationOptions.silent && Array.isArray(vibrate) && vibrate.length > 0) {
    notificationOptions.vibrate = vibrate;
  }

  const resolvedActions = Array.isArray(actions) && actions.length > 0
    ? actions
    : [
        {
          action: 'open_app',
          title: isGlucose ? '🩸 Внести замер сахара' : (isChat ? '💬 Открыть чат' : '📱 Открыть DiabaAI')
        }
      ];
  notificationOptions.actions = resolvedActions;

  // Inform foreground / background clients so local polling doesn't spawn a second duplicate notification
  // and so any background PWA window can also play the Web Audio chime
  const swAlertMessage = {
    type: 'PUSH_MESSAGE_ALERTED',
    messageId: data && data.messageId,
    tag: tag,
    title: title,
    body: body,
    isGlucoseAlert: isGlucose,
    isChatAlert: isChat,
    supportChat: Boolean(data && data.supportChat),
    openSupportChat: Boolean(data && data.openSupportChat),
    supportUserId: data && data.supportUserId,
    tab: data && data.tab,
    isBroadcast: Boolean(data && data.isBroadcast),
    soundEnabled: !silent,
    mealContext: data && data.mealContext
  };

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel('diaba_chat_navigation');
      bc.postMessage(swAlertMessage);
      bc.close();
    } catch (_) {}
  }

  const showWithFallback = () =>
    self.registration.showNotification(title, notificationOptions).catch(() => {
      // Fallback for mobile browsers (e.g. iOS Safari / older WebViews) that reject actions/vibrate/renotify
      return self.registration.showNotification(title, {
        body: body,
        icon: '/icons/icon-192.png',
        tag: tag,
        data: data
      });
    });

  const notifyClients = () =>
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        clientList.forEach((c) => {
          if (c && 'postMessage' in c) {
            try {
              c.postMessage(swAlertMessage);
            } catch (_) {}
          }
        });
      })
      .catch(() => {});

  event.waitUntil(Promise.all([showWithFallback(), notifyClients()]));
});

// Automatically re-subscribe if the mobile OS rotates the Web Push endpoint while sleeping
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        let applicationServerKey = event.oldSubscription?.options?.applicationServerKey;
        if (!applicationServerKey) {
          const resp = await fetch('/api/push/vapid-public-key');
          const json = await resp.json();
          if (json && json.publicKey) {
            const padding = '='.repeat((4 - (json.publicKey.length % 4)) % 4);
            const base64 = (json.publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
            const rawData = atob(base64);
            const outputArray = new Uint8Array(rawData.length);
            for (let i = 0; i < rawData.length; ++i) {
              outputArray[i] = rawData.charCodeAt(i);
            }
            applicationServerKey = outputArray;
          }
        }
        if (!applicationServerKey) return;

        const newSubscription = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey
        });

        const savedIdentity = await loadCachedPushIdentity();

        await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscription: newSubscription.toJSON ? newSubscription.toJSON() : newSubscription,
            oldEndpoint: event.oldSubscription?.endpoint || undefined,
            userId: savedIdentity?.userId || undefined,
            webUserId: savedIdentity?.webUserId || undefined,
            supportUserId: savedIdentity?.supportUserId || undefined,
            userEmail: savedIdentity?.userEmail || undefined,
            userName: savedIdentity?.userName || undefined,
            isAdmin: savedIdentity?.isAdmin,
            userAgent: savedIdentity?.userAgent || undefined
          })
        });
      } catch (err) {
        console.warn('[SW] pushsubscriptionchange re-subscribe error:', err);
      }
    })()
  );
});

// Notification Click Event listener: Opens the app and navigates to the relevant tab when user taps lock screen notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notificationData = event.notification.data || {};
  const targetTab = notificationData.tab || 'type2_reminders';
  const targetUrl = notificationData.url || ('/?tab=' + targetTab);
  const messageId = notificationData.messageId;
  const quickGlucose = Boolean(notificationData.quickGlucose);
  const openSupportChat = Boolean(notificationData.openSupportChat);
  const supportChat = Boolean(notificationData.supportChat);
  const adminTab = notificationData.adminTab || undefined;
  const supportUserId = notificationData.supportUserId || undefined;

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('diaba_chat_navigation');
      bc.postMessage({
        type: 'NAVIGATE_TAB',
        tab: targetTab,
        messageId: messageId,
        quickGlucose: quickGlucose,
        openSupportChat: openSupportChat,
        supportChat: supportChat,
        adminTab: adminTab,
        supportUserId: supportUserId,
        url: targetUrl
      });
      bc.close();
    }
  } catch (err) {}

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if ('focus' in client) {
          return client.focus().then((focusedClient) => {
            const target = focusedClient || client;
            if (target && 'postMessage' in target) {
              target.postMessage({
                type: 'NAVIGATE_TAB',
                tab: targetTab,
                messageId: messageId,
                quickGlucose: quickGlucose,
                openSupportChat: openSupportChat,
                supportChat: supportChat,
                adminTab: adminTab,
                supportUserId: supportUserId,
                url: targetUrl
              });
            }
            if (target && 'navigate' in target && target.url && !target.url.includes('tab=' + targetTab)) {
              return target.navigate(targetUrl).catch(() => {});
            }
          });
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl).then((newClient) => {
          if (newClient) {
            setTimeout(() => {
              newClient.postMessage({
                type: 'NAVIGATE_TAB',
                tab: targetTab,
                messageId: messageId,
                quickGlucose: quickGlucose,
                openSupportChat: openSupportChat,
                supportChat: supportChat,
                adminTab: adminTab,
                supportUserId: supportUserId,
                url: targetUrl
              });
            }, 800);
          }
        });
      }
    })
  );
});

// Message listener from foreground/background clients to delegate notifications to Service Worker
self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (event.data.type === 'SAVE_PUSH_IDENTITY' && event.data.identity) {
    event.waitUntil(saveCachedPushIdentity(event.data.identity));
    return;
  }
  if (event.data.type === 'SHOW_NOTIFICATION') {
    const { title, options } = event.data;
    if (title && options) {
      const tag = options.tag || 'diaba_notification';
      const dedupKey = `${tag}|${title}|${options.body || ''}`;
      if (shouldSuppressDuplicate(dedupKey)) {
        console.log('[SW Message] Suppressed duplicate local notification:', dedupKey);
        return;
      }
      event.waitUntil(self.registration.showNotification(title, options));
    }
  }
});
