import { CommunityChatMessage, CommunityChatNotificationSettings, CommunityChatSettings } from '../types';
import { getLocalDeletedMessageIds } from './communityChatStorage';

const STORAGE_KEY = 'diaba_chat_notifications_config';
const ADMIN_CHAT_SETTINGS_CACHE_KEY = 'diaba_chat_admin_settings_cache';
const LAST_READ_MSG_KEY = 'diaba_chat_last_seen_msg_id';

export const DEFAULT_CHAT_NOTIFICATION_SETTINGS: CommunityChatNotificationSettings = {
  enabled: true,
  sound: true,
  vibration: true,
  systemPush: true,
  notifyOnlyWhenInactive: false,
  lockScreenAlerts: true,
  messagePreview: true,
  loudSoundTone: false,
  receiveUserMessages: true,
  receiveAdminMessages: true,
  onlyMentionsOrReplies: false
};

export const getChatNotificationSettings = (): CommunityChatNotificationSettings => {
  if (typeof window === 'undefined') return DEFAULT_CHAT_NOTIFICATION_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CHAT_NOTIFICATION_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      sound: typeof parsed.sound === 'boolean' ? parsed.sound : true,
      vibration: typeof parsed.vibration === 'boolean' ? parsed.vibration : true,
      systemPush: typeof parsed.systemPush === 'boolean' ? parsed.systemPush : true,
      notifyOnlyWhenInactive: typeof parsed.notifyOnlyWhenInactive === 'boolean' ? parsed.notifyOnlyWhenInactive : false,
      lockScreenAlerts: typeof parsed.lockScreenAlerts === 'boolean' ? parsed.lockScreenAlerts : true,
      messagePreview: typeof parsed.messagePreview === 'boolean' ? parsed.messagePreview : true,
      loudSoundTone: typeof parsed.loudSoundTone === 'boolean' ? parsed.loudSoundTone : false,
      receiveUserMessages: typeof parsed.receiveUserMessages === 'boolean' ? parsed.receiveUserMessages : true,
      receiveAdminMessages: typeof parsed.receiveAdminMessages === 'boolean' ? parsed.receiveAdminMessages : true,
      onlyMentionsOrReplies: typeof parsed.onlyMentionsOrReplies === 'boolean' ? parsed.onlyMentionsOrReplies : false
    };
  } catch (e) {
    console.warn('[ChatNotifications] Failed to load settings:', e);
    return DEFAULT_CHAT_NOTIFICATION_SETTINGS;
  }
};

export const syncChatNotificationSettingsToServer = (
  settings: CommunityChatNotificationSettings,
  userOrId?: string | { id?: string; email?: string; name?: string },
  userEmail?: string,
  userName?: string
): void => {
  if (typeof window === 'undefined') return;
  try {
    const uid = typeof userOrId === 'object' ? userOrId?.id : userOrId;
    const uemail = typeof userOrId === 'object' ? userOrId?.email : userEmail;
    const uname = typeof userOrId === 'object' ? userOrId?.name : userName;

    const resolvedUserId =
      (uid && uid !== 'user-1' ? uid : '') ||
      localStorage.getItem('diaba_chat_stable_uid') ||
      localStorage.getItem('diaba_chat_user_id') ||
      localStorage.getItem('diabaai_user_id') ||
      '';
    const resolvedEmail =
      uemail ||
      localStorage.getItem('diabaai_user_email') ||
      localStorage.getItem('user_email') ||
      '';
    let resolvedName = uname || '';
    if (!resolvedName) {
      try {
        const rawProf = localStorage.getItem('diaba_profile');
        if (rawProf) {
          const parsedProf = JSON.parse(rawProf);
          if (parsedProf?.name) resolvedName = parsedProf.name;
        }
      } catch {}
    }

    fetch('/api/community-chat/user-notification-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: resolvedUserId,
        userEmail: resolvedEmail,
        userName: resolvedName,
        settings
      })
    }).catch(() => {});
  } catch {}
};

export const syncUserChatNotificationSettingsToServer = syncChatNotificationSettingsToServer;

export const saveChatNotificationSettings = (
  settings: CommunityChatNotificationSettings,
  userOrId?: string | { id?: string; email?: string; name?: string },
  userEmail?: string,
  userName?: string
): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('diaba:chat-notification-settings-changed', { detail: settings }));
    syncChatNotificationSettingsToServer(settings, userOrId, userEmail, userName);
  } catch (e) {
    console.warn('[ChatNotifications] Failed to save settings:', e);
  }
};

export const getCachedAdminChatSettings = (): Partial<CommunityChatSettings> => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(ADMIN_CHAT_SETTINGS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const saveCachedAdminChatSettings = (settings: Partial<CommunityChatSettings>): void => {
  if (typeof window === 'undefined' || !settings) return;
  try {
    localStorage.setItem(ADMIN_CHAT_SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {}
};

export const cacheAdminChatSettings = saveCachedAdminChatSettings;

export const getLastSeenMessageId = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(LAST_READ_MSG_KEY);
};

export const setLastSeenMessageId = (id: string): void => {
  if (typeof window === 'undefined' || !id) return;
  localStorage.setItem(LAST_READ_MSG_KEY, id);
};

// Shared server-vs-client clock offset (ms) so messages are never dropped due to device clock skew
let serverClockOffsetMs = 0;
let hasServerClockSync = false;

export const syncServerClockOffset = (serverNowMs?: number): void => {
  if (typeof serverNowMs !== 'number' || !Number.isFinite(serverNowMs) || serverNowMs <= 0) return;
  serverClockOffsetMs = serverNowMs - Date.now();
  hasServerClockSync = true;
};

export const getServerAdjustedNow = (explicitServerNow?: number): number => {
  if (typeof explicitServerNow === 'number' && Number.isFinite(explicitServerNow) && explicitServerNow > 0) {
    syncServerClockOffset(explicitServerNow);
    return explicitServerNow;
  }
  return hasServerClockSync ? Date.now() + serverClockOffsetMs : Date.now();
};

// Reusable shared AudioContext unlocked on first user gesture (prevents autoplay block & AudioContext leaks)
let audioUnlockInstalled = false;
let cachedNormalChimeWavUrl: string | null = null;
let cachedLoudChimeWavUrl: string | null = null;

function getOrCreateSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass) return null;
  let ctx: AudioContext | null = (window as any).__diabaSharedAudioCtx || null;
  if (!ctx || ctx.state === 'closed') {
    ctx = new AudioContextClass();
    (window as any).__diabaSharedAudioCtx = ctx;
  }
  return ctx;
}

function generateChimeWavDataUrl(loud: boolean): string {
  const cached = loud ? cachedLoudChimeWavUrl : cachedNormalChimeWavUrl;
  if (cached) return cached;

  const sampleRate = 22050;
  const totalSec = loud ? 0.62 : 0.42;
  const numSamples = Math.floor(sampleRate * totalSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const baseVol = loud ? 0.55 : 0.35;
  const tones = loud
    ? [
        { freq: 587.33, start: 0.0, dur: 0.14, vol: baseVol * 0.85 },
        { freq: 880.0, start: 0.11, dur: 0.26, vol: baseVol },
        { freq: 1174.66, start: 0.23, dur: 0.36, vol: baseVol * 0.9 }
      ]
    : [
        { freq: 587.33, start: 0.0, dur: 0.13, vol: baseVol * 0.85 },
        { freq: 880.0, start: 0.11, dur: 0.28, vol: baseVol }
      ];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    for (const tone of tones) {
      if (t >= tone.start && t <= tone.start + tone.dur) {
        const localT = t - tone.start;
        const attack = Math.min(1, localT / 0.012);
        const decay = Math.exp(-5.5 * (localT / tone.dur));
        sample += Math.sin(2 * Math.PI * tone.freq * localT) * tone.vol * attack * decay;
      }
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const url = `data:audio/wav;base64,${window.btoa(binary)}`;
  if (loud) cachedLoudChimeWavUrl = url;
  else cachedNormalChimeWavUrl = url;
  return url;
}

function playFallbackHtmlChime(loud: boolean): void {
  try {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    const audio = new Audio(generateChimeWavDataUrl(loud));
    audio.volume = loud ? 0.9 : 0.7;
    audio.play().catch(() => {});
  } catch {}
}

/**
 * Installs lightweight passive gesture listeners so Web Audio unlocks on the user's very first tap/click.
 * Guarantees incoming chat/support/timer chimes play reliably from background polls and SW messages on mobile & desktop.
 */
export const installGlobalChatAudioUnlock = (): void => {
  if (typeof window === 'undefined' || audioUnlockInstalled) return;
  audioUnlockInstalled = true;

  const unlockHandler = () => {
    try {
      const ctx = getOrCreateSharedAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (ctx.state === 'running') {
        try {
          const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
          const src = ctx.createBufferSource();
          src.buffer = silent;
          src.connect(ctx.destination);
          src.start(0);
        } catch {}
      }
    } catch {}
  };

  window.addEventListener('pointerdown', unlockHandler, { passive: true, capture: true });
  window.addEventListener('touchstart', unlockHandler, { passive: true, capture: true });
  window.addEventListener('click', unlockHandler, { passive: true, capture: true });
  window.addEventListener('keydown', unlockHandler, { passive: true, capture: true });
};

/**
 * Play pleasant mobile chat chime using the shared unlocked AudioContext (with WAV <audio> fallback)
 */
export const playChatChimeSound = (loud: boolean = false): void => {
  const playAsync = async () => {
    try {
      const ctx = getOrCreateSharedAudioContext();
      if (!ctx) {
        playFallbackHtmlChime(loud);
        return;
      }

      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {}
      }

      if (ctx.state !== 'running') {
        playFallbackHtmlChime(loud);
        return;
      }

      const baseVol = loud ? 0.35 : 0.22;
      const now = ctx.currentTime + 0.015;

      // Melodic sequence for incoming message: D5 (587.33Hz) -> A5 (880Hz) -> optional sparkle
      const tones = loud
        ? [
            { freq: 587.33, start: 0.0, dur: 0.14, volume: baseVol * 0.85 },
            { freq: 880.0, start: 0.11, dur: 0.26, volume: baseVol },
            { freq: 1174.66, start: 0.23, dur: 0.36, volume: baseVol * 0.9 }
          ]
        : [
            { freq: 587.33, start: 0.0, dur: 0.13, volume: baseVol * 0.85 },
            { freq: 880.0, start: 0.11, dur: 0.28, volume: baseVol }
          ];

      tones.forEach(({ freq, start, dur, volume }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + start);

        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.linearRampToValueAtTime(volume, now + start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      });
    } catch (e) {
      playFallbackHtmlChime(loud);
      console.warn('[ChatNotifications] Audio playback fallback triggered:', e);
    }
  };

  void playAsync();
};

/**
 * Haptic vibration feedback for smartphones and tablets
 */
export const triggerMobileChatVibration = (pattern: number[] = [200, 100, 200, 100, 200]): void => {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch (e) {
      console.warn('[ChatNotifications] Vibration error:', e);
    }
  }
};

/**
 * Request permission for native system / browser notifications and register ServiceWorker
 */
export const requestChatNotificationPermission = async (): Promise<boolean> => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  // Pre-wake ServiceWorker registration if present
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    } catch (e) {
      console.warn('[ChatNotifications] SW register pre-check:', e);
    }
  }

  if (Notification.permission === 'granted') {
    return true;
  }
  if (Notification.permission !== 'denied') {
    try {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    } catch (e) {
      console.warn('[ChatNotifications] Permission request error:', e);
    }
  }
  return false;
};

/**
 * Get current system notification permission state
 */
export const getSystemNotificationPermissionState = (): 'granted' | 'denied' | 'default' | 'unsupported' => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
};

/**
 * Check whether Service Worker is active and ready to deliver lock screen notifications
 */
export const checkServiceWorkerStatus = async (): Promise<{
  supported: boolean;
  registered: boolean;
  active: boolean;
}> => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return { supported: false, registered: false, active: false };
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    return {
      supported: true,
      registered: Boolean(reg),
      active: Boolean(reg && (reg.active || reg.installing || reg.waiting))
    };
  } catch (e) {
    return { supported: true, registered: false, active: false };
  }
};

/**
 * Send native OS / browser notification for mobile devices on locked screen and desktop
 * Uses ServiceWorker showNotification first (mandatory for mobile Chrome, Android & iOS PWA on lock screen)
 */
export const sendNativeChatNotification = async (
  message: CommunityChatMessage,
  onOpenChat?: () => void
): Promise<void> => {
  if (typeof window === 'undefined') return;
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  if (!message || !message.id) return;
  if (getLocalDeletedMessageIds().has(message.id)) return;

  const settings = getChatNotificationSettings();

  try {
    const isGenuinelyAdmin = message.userRole === 'admin' && Boolean(
      message.userId === 'admin-system' ||
      message.userId === 'admin-official' ||
      ['wowodoley@gmail.com', 'uchinserg@gmail.com', 'admin@diaba.ai'].includes((message.userEmail || '').toLowerCase())
    );
    const rolePrefix = isGenuinelyAdmin ? '🛡️ [Администратор] ' : '';
    const authorName = message.userName || 'Участник';
    const title = `💬 DiabaAI Чат: ${rolePrefix}${authorName}`;

    let cleanBody = 'Новое сообщение в чате сообщества';
    if (settings.messagePreview !== false) {
      if (message.text) {
        cleanBody = message.text.length > 120 ? message.text.slice(0, 117) + '...' : message.text;
      }
    } else {
      cleanBody = `Новое сообщение от ${authorName}`;
    }

    const notificationOptions: NotificationOptions & {
      vibrate?: number[];
      requireInteraction?: boolean;
      renotify?: boolean;
      actions?: Array<{ action: string; title: string }>;
    } = {
      body: cleanBody,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `diaba_chat_${message.id}`,
      renotify: false,
      requireInteraction: settings.lockScreenAlerts !== false,
      silent: !settings.sound,
      vibrate: settings.vibration ? [200, 100, 200, 100, 200] : undefined,
      data: {
        url: '/',
        tab: 'community_chat',
        messageId: message.id
      },
      actions: [
        { action: 'open_chat', title: '💬 Открыть чат' }
      ]
    };

    // 1. Service Worker showNotification (crucial for mobile phones and lock screen)
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, notificationOptions);
          return;
        }
      } catch (swErr) {
        console.warn('[ChatNotifications] SW showNotification error:', swErr);
      }
    }

    // 2. Window Notification fallback for desktop browsers
    try {
      const notif = new Notification(title, {
        body: cleanBody,
        icon: '/icons/icon-192.png',
        tag: `diaba_chat_${message.id}`,
        // @ts-ignore
        renotify: false,
        silent: !settings.sound,
      });

      notif.onclick = () => {
        window.focus();
        notif.close();
        if (onOpenChat) {
          onOpenChat();
        } else {
          window.dispatchEvent(new CustomEvent('diaba:navigate-tab', { detail: 'community_chat' }));
        }
      };
    } catch (e) {
      console.warn('[ChatNotifications] Window Notification fallback failed:', e);
    }
  } catch (e) {
    console.warn('[ChatNotifications] Failed to trigger native notification:', e);
  }
};

/**
 * Trigger a test lock screen notification with countdown
 * Allows the user to lock their phone and see/hear the alert on lock screen
 */
export const triggerTestLockscreenNotification = async (
  delaySeconds: number = 5,
  onTick?: (remaining: number) => void
): Promise<void> => {
  const granted = await requestChatNotificationPermission();
  if (!granted) {
    throw new Error('PERMISSION_DENIED');
  }

  let remaining = delaySeconds;
  if (onTick) onTick(remaining);

  const timer = setInterval(async () => {
    remaining -= 1;
    if (onTick) onTick(remaining);

    if (remaining <= 0) {
      clearInterval(timer);
      const settings = getChatNotificationSettings();

      if (settings.sound) {
        playChatChimeSound(settings.loudSoundTone);
      }
      if (settings.vibration) {
        triggerMobileChatVibration([200, 100, 200, 100, 200]);
      }

      const testMsg: CommunityChatMessage = {
        id: `test_lockscreen_${Date.now()}`,
        userId: 'system-test',
        userName: 'Оповещение DiabaAI',
        userRole: 'system',
        text: '🔔 Тестовое оповещение на заблокированном экране работает! Звук и push доставлены.',
        timestamp: new Date().toISOString(),
        reactions: {}
      };

      await sendNativeChatNotification(testMsg);
    }
  }, 1000);
};

// Persistent storage key for already alerted message IDs to prevent repeated alerts across sessions/reloads
const ALERTED_STORAGE_KEY = 'diaba_chat_alerted_msg_ids_v2';
// Max age for triggering sound, push, or vibration notification: 10 minutes (tolerates minor client/server clock skew)
const MAX_NOTIFICATION_MESSAGE_AGE_MS = 10 * 60 * 1000;

export const loadAlertedMessageIds = (): Set<string> => {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(ALERTED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
};

export const saveAlertedMessageId = (id: string): void => {
  if (typeof window === 'undefined' || !id) return;
  try {
    const current = loadAlertedMessageIds();
    current.add(id);
    // Keep max 500 IDs to avoid unbounded storage
    const trimmed = Array.from(current).slice(-500);
    localStorage.setItem(ALERTED_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {}
};

/**
 * Checks whether a message is permitted to notify the user according to both
 * the Administrator's global chat settings and the User's personal notification settings.
 */
export const shouldNotifyForMessageBySettings = (
  msg: CommunityChatMessage,
  userSettings: CommunityChatNotificationSettings,
  adminSettings?: Partial<CommunityChatSettings>,
  currentUserName?: string
): boolean => {
  if (!msg) return false;

  const effectiveAdmin = adminSettings || getCachedAdminChatSettings();
  const policy = effectiveAdmin.adminNotificationPolicy || 'all_messages';
  const broadcastOverride = effectiveAdmin.adminBroadcastOverride !== false;

  const isFromAdmin =
    msg.userRole === 'admin' ||
    Boolean(msg.id && msg.id.startsWith('announcement-')) ||
    Boolean(msg.isModeratorNote);
  const isOfficialAnnouncement =
    Boolean(msg.id && msg.id.startsWith('announcement-')) ||
    Boolean(msg.isPinned && isFromAdmin);

  const cleanMyName = (currentUserName || '').trim().toLowerCase();
  const isReplyToMe = Boolean(
    cleanMyName &&
    msg.replyTo?.userName &&
    msg.replyTo.userName.trim().toLowerCase() === cleanMyName
  );
  const isMentionOfMe = Boolean(
    cleanMyName &&
    msg.text &&
    msg.text.toLowerCase().includes(`@${cleanMyName}`)
  );
  const isDirectToMe = isReplyToMe || isMentionOfMe;

  // 1. Evaluate Administrator's global policy
  if (!(isOfficialAnnouncement && broadcastOverride)) {
    if (policy === 'muted') {
      return false;
    }
    if (policy === 'admin_only' && !isFromAdmin) {
      return false;
    }
    if (policy === 'admin_and_mentions' && !isFromAdmin && !isDirectToMe) {
      return false;
    }
  }

  // 2. Evaluate User's personal notification settings
  if (!userSettings.enabled) {
    return false;
  }

  if (isFromAdmin) {
    if (isOfficialAnnouncement && broadcastOverride) {
      return true;
    }
    if (userSettings.receiveAdminMessages === false) {
      return false;
    }
    return true;
  } else {
    // Message from regular user or AI assistant
    if (userSettings.receiveUserMessages === false) {
      return false;
    }
    if (userSettings.onlyMentionsOrReplies === true && !isDirectToMe) {
      return false;
    }
    return true;
  }
};

export const resolveClientChatUserId = (currentUserId?: string, currentUserEmail?: string): string => {
  if (currentUserEmail && currentUserEmail.trim()) {
    return `user-${currentUserEmail.trim().toLowerCase()}`;
  }
  if (currentUserId && currentUserId.trim() && currentUserId.trim() !== 'user-1') {
    return currentUserId.trim();
  }
  if (typeof window !== 'undefined') {
    const stableUid = localStorage.getItem('diaba_chat_stable_uid') || localStorage.getItem('diaba_chat_user_id');
    if (stableUid && stableUid !== 'user-1') return stableUid;
    const generated = `user-client-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    try {
      localStorage.setItem('diaba_chat_stable_uid', generated);
      localStorage.setItem('diaba_chat_user_id', generated);
    } catch {}
    return generated;
  }
  return '';
};

/**
 * Validates whether an incoming message is eligible for user notifications.
 * Strictly blocks:
 * 1. Deleted messages (present in local or server deleted IDs)
 * 2. Old messages (created more than 10 minutes ago or with invalid dates)
 * 3. Messages that were already alerted previously in this or another session
 * 4. Self-authored messages (ignoring generic 'user-1' placeholder collisions)
 * 5. Messages filtered out by user or admin notification settings
 */
export const isMessageEligibleForAlert = (
  msg: CommunityChatMessage,
  arg2?: string | CommunityChatNotificationSettings,
  arg3?: string,
  arg4?: string,
  arg5?: string,
  arg6?: Partial<CommunityChatSettings>
): boolean => {
  if (!msg || !msg.id || !msg.timestamp) return false;

  let settings: CommunityChatNotificationSettings | undefined;
  let currentUserId: string | undefined;
  let currentUserEmail: string | undefined;
  let currentUserName: string | undefined;
  let adminSettings: Partial<CommunityChatSettings> | undefined;

  if (arg2 && typeof arg2 === 'object') {
    settings = arg2;
    currentUserId = arg3;
    currentUserEmail = arg4;
    currentUserName = arg5;
    adminSettings = arg6;
  } else {
    currentUserId = arg2 as string | undefined;
    currentUserEmail = arg3;
    currentUserName = arg4;
  }

  const resolvedUserId = resolveClientChatUserId(currentUserId, currentUserEmail);

  // 1. Avoid self-notifications (never treat shared 'user-1' placeholder as unique ID match across different users)
  if (resolvedUserId && resolvedUserId !== 'user-1' && msg.userId === resolvedUserId) return false;
  if (currentUserId && currentUserId !== 'user-1' && msg.userId === currentUserId) return false;
  if (currentUserEmail && msg.userEmail && msg.userEmail.toLowerCase() === currentUserEmail.toLowerCase()) return false;
  if (
    msg.userId === 'user-1' &&
    currentUserName &&
    msg.userName &&
    msg.userName.trim().toLowerCase() === currentUserName.trim().toLowerCase()
  ) {
    return false;
  }

  // 2. Strictly check if message was deleted (never alert deleted messages!)
  if (getLocalDeletedMessageIds().has(msg.id)) {
    return false;
  }

  // 3. Check user and admin notification settings if provided
  const activeSettings = settings || getChatNotificationSettings();
  if (!shouldNotifyForMessageBySettings(msg, activeSettings, adminSettings, currentUserName)) {
    return false;
  }

  return true;
};

/**
 * Unified trigger for alerting a newly received chat message
 */
export const handleIncomingChatMessageAlert = (
  msg: CommunityChatMessage,
  currentUserId?: string,
  currentUserEmail?: string,
  isChatTabCurrentlyActive: boolean = false,
  onOpenChat?: () => void,
  currentUserName?: string,
  adminSettings?: Partial<CommunityChatSettings>,
  options?: { serverNow?: number; isLiveNewMessage?: boolean }
): boolean => {
  const settings = getChatNotificationSettings();
  if (
    !isMessageEligibleForAlert(
      msg,
      settings,
      currentUserId,
      currentUserEmail,
      currentUserName,
      adminSettings
    )
  ) {
    return false;
  }

  // Clock-skew-safe message age check (compares against server clock when available;
  // for newly discovered live messages, never drop due to phone-vs-server clock drift)
  const msgTime = new Date(msg.timestamp).getTime();
  if (isNaN(msgTime) || msgTime <= 0) return false;
  const referenceNow = getServerAdjustedNow(options?.serverNow);
  const ageMs = referenceNow - msgTime;
  const maxAllowedAgeMs = options?.isLiveNewMessage ? 24 * 60 * 60 * 1000 : MAX_NOTIFICATION_MESSAGE_AGE_MS;
  const minAllowedAgeMs = options?.isLiveNewMessage ? -24 * 60 * 60 * 1000 : -60 * 60 * 1000;
  if (ageMs > maxAllowedAgeMs || ageMs < minAllowedAgeMs) {
    return false;
  }

  // Check if already alerted previously (persistent across sessions & reloads)
  if (loadAlertedMessageIds().has(msg.id)) {
    return false;
  }

  // Persistently mark as alerted so it can never trigger repeated alerts
  saveAlertedMessageId(msg.id);

  // If user only wants notifications when not currently active in the chat tab
  if (settings.notifyOnlyWhenInactive && isChatTabCurrentlyActive) {
    return false;
  }

  // 1. Trigger Audio Chime
  if (settings.sound) {
    playChatChimeSound(settings.loudSoundTone);
  }

  // 2. Trigger Mobile Vibration
  if (settings.vibration) {
    triggerMobileChatVibration([200, 100, 200, 100, 200]);
  }

  // 3. Trigger System / Browser / Lockscreen Notification via Service Worker
  if (settings.systemPush) {
    sendNativeChatNotification(msg, onOpenChat);
  }

  // 4. Dispatch in-app event for floating top toast / banner
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('diaba:chat-inapp-alert', {
        detail: {
          message: msg,
          isChatActive: isChatTabCurrentlyActive
        }
      })
    );
  }

  return true;
};

/**
 * Marks a support message ID as already alerted locally (e.g., when admin sends a broadcast themselves)
 */
export const markSupportMessageAlertedLocally = (messageId: string): void => {
  if (messageId) {
    saveAlertedMessageId(messageId);
  }
};

/**
 * Unified trigger for alerting a newly received Support Chat ("Служба заботы" / "Админка Чат поддержки") message
 * Supports both directions:
 * - 'to_admin': User sent a message to Administrator
 * - 'to_user': Administrator sent a reply or mass broadcast to User
 */
export const triggerSupportChatMessageAlert = (
  msg: {
    id: string;
    userId: string;
    username?: string;
    userEmail?: string;
    sender: 'user' | 'admin';
    text: string;
    timestamp: string;
    serverSavedAt?: number;
    isBroadcast?: boolean;
    broadcastTitle?: string;
  },
  direction: 'to_admin' | 'to_user',
  isSupportViewActive: boolean = false,
  options?: { serverNow?: number; isLiveNewMessage?: boolean }
): boolean => {
  if (!msg || !msg.id || !msg.text || !msg.timestamp) return false;
  if (msg.id.startsWith('sup-intro-')) return false;

  // Clock-skew-safe message age check (uses serverSavedAt/serverNow when available so sender/recipient clock drift never drops alerts)
  const msgTime =
    typeof msg.serverSavedAt === 'number' && msg.serverSavedAt > 0
      ? msg.serverSavedAt
      : new Date(msg.timestamp).getTime();
  if (isNaN(msgTime) || msgTime <= 0) return false;
  const referenceNow = getServerAdjustedNow(options?.serverNow);
  const ageMs = referenceNow - msgTime;
  const maxAllowedAgeMs = options?.isLiveNewMessage ? 24 * 60 * 60 * 1000 : 30 * 60 * 1000;
  const minAllowedAgeMs = options?.isLiveNewMessage ? -24 * 60 * 60 * 1000 : -60 * 60 * 1000;
  if (ageMs > maxAllowedAgeMs || ageMs < minAllowedAgeMs) {
    return false;
  }

  // Deduplicate across polling and Service Worker push
  if (loadAlertedMessageIds().has(msg.id)) {
    return false;
  }
  saveAlertedMessageId(msg.id);

  const settings = getChatNotificationSettings();

  // 1. Play Crystalline Audio Chime (always play sound for support messages unless user explicitly turned sound===false)
  if (settings.sound !== false) {
    playChatChimeSound(true);
  }

  // 2. Trigger Mobile Vibration
  if (settings.vibration !== false) {
    triggerMobileChatVibration([250, 120, 250, 120, 300]);
  }

  const isBroadcast = Boolean(msg.isBroadcast || msg.userId === '__ALL_USERS__');

  const senderLabel =
    direction === 'to_admin'
      ? msg.username && msg.username !== 'Пользователь'
        ? msg.username
        : msg.userEmail || msg.userId || 'Пользователь'
      : isBroadcast
      ? msg.broadcastTitle || 'Рассылка Техподдержки DiabaAI'
      : 'Техподдержка DiabaAI';

  const notifTitle =
    direction === 'to_admin'
      ? `🛎️ Чат поддержки: ${senderLabel}`
      : isBroadcast
      ? `📢 ${msg.broadcastTitle || 'Сообщение от Техподдержки DiabaAI'}`
      : '💬 Ответ техподдержки DiabaAI';

  const notifBody = msg.text.length > 140 ? `${msg.text.slice(0, 140)}...` : msg.text;

  // 3. Trigger System / Browser / Service Worker Push Notification
  if (
    settings.systemPush !== false &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted'
  ) {
    const tag = `diaba_support_${msg.id}`;
    const targetData =
      direction === 'to_admin'
        ? {
            url: `/?tab=admin&adminTab=chat&supportUserId=${encodeURIComponent(msg.userId)}`,
            tab: 'admin',
            adminTab: 'chat',
            supportChat: true,
            supportUserId: msg.userId,
            messageId: msg.id
          }
        : {
            url: '/?openSupportChat=true',
            openSupportChat: true,
            supportChat: true,
            messageId: msg.id
          };

    const swOptions: any = {
      body: notifBody,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag,
      renotify: true,
      silent: false,
      requireInteraction: true,
      vibrate: [250, 120, 250, 120, 300],
      data: targetData,
      actions: [
        {
          action: 'open_app',
          title: direction === 'to_admin' ? '💬 Ответить в Админке' : '💬 Открыть чат поддержки'
        }
      ]
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg && typeof reg.showNotification === 'function') {
            return reg.showNotification(notifTitle, swOptions);
          }
          if (navigator.serviceWorker.controller) {
            navigator.serviceWorker.controller.postMessage({
              type: 'SHOW_NOTIFICATION',
              title: notifTitle,
              options: swOptions
            });
            return;
          }
          throw new Error('SW not ready');
        })
        .catch(() => {
          try {
            const n = new Notification(notifTitle, {
              body: notifBody,
              icon: '/icons/icon-192.png',
              tag,
              silent: false
            });
            n.onclick = () => {
              window.focus();
              if (direction === 'to_admin') {
                window.dispatchEvent(new CustomEvent('diaba:navigate-tab', { detail: 'admin' }));
                window.dispatchEvent(
                  new CustomEvent('diaba:admin-open-support-chat', { detail: { userId: msg.userId } })
                );
              } else {
                window.dispatchEvent(new CustomEvent('diaba:open-support-chat'));
              }
              n.close();
            };
          } catch {}
        });
    } else {
      try {
        const n = new Notification(notifTitle, {
          body: notifBody,
          icon: '/icons/icon-192.png',
          tag,
          silent: false
        });
        n.onclick = () => {
          window.focus();
          if (direction === 'to_admin') {
            window.dispatchEvent(new CustomEvent('diaba:navigate-tab', { detail: 'admin' }));
            window.dispatchEvent(
              new CustomEvent('diaba:admin-open-support-chat', { detail: { userId: msg.userId } })
            );
          } else {
            window.dispatchEvent(new CustomEvent('diaba:open-support-chat'));
          }
          n.close();
        };
      } catch {}
    }
  }

  // 4. Dispatch in-app floating banner alert if user/admin is not actively looking at the support chat
  if (typeof window !== 'undefined' && !isSupportViewActive) {
    const syntheticBannerMsg: CommunityChatMessage = {
      id: msg.id,
      userId: msg.userId,
      userName: senderLabel,
      userEmail: msg.userEmail,
      userRole: direction === 'to_user' ? 'admin' : 'user',
      text: msg.text,
      timestamp: msg.timestamp
    };
    window.dispatchEvent(
      new CustomEvent('diaba:chat-inapp-alert', {
        detail: {
          message: syntheticBannerMsg,
          isChatActive: false,
          supportChat: true,
          supportDirection: direction,
          supportUserId: msg.userId
        }
      })
    );
  }

  return true;
};

/**
 * Handles PUSH_MESSAGE_ALERTED messages sent from the Service Worker (push-sw.js)
 * when a Web Push arrives while the app is open/foreground:
 * - Deduplicates by messageId so polling won't spawn a second OS notification
 * - Plays the Web Audio chime & vibration cleanly if sound is enabled
 * - Dispatches the floating in-app banner if the user is not already viewing that chat
 */
export const handleServiceWorkerPushAlerted = (
  payload: {
    messageId?: string;
    title?: string;
    body?: string;
    soundEnabled?: boolean;
    supportChat?: boolean;
    openSupportChat?: boolean;
    supportUserId?: string;
    tab?: string;
    isGlucoseAlert?: boolean;
  },
  viewState: {
    isChatTabActive: boolean;
    isSupportModalOpen: boolean;
    isAdminSupportViewOpen: boolean;
  }
): void => {
  if (!payload || payload.isGlucoseAlert) return;
  const messageId = payload.messageId;
  if (!messageId) return;

  // Deduplicate so BroadcastChannel + SW client.postMessage + polling never fire twice
  if (loadAlertedMessageIds().has(messageId)) {
    return;
  }
  saveAlertedMessageId(messageId);

  const settings = getChatNotificationSettings();
  const isSupport = Boolean(payload.supportChat || payload.openSupportChat);
  if (!isSupport && settings.enabled === false) {
    return;
  }

  const isVisible = typeof document !== 'undefined' && document.visibilityState === 'visible';
  if (!isVisible) {
    return;
  }

  if (payload.soundEnabled !== false && settings.sound !== false) {
    playChatChimeSound(isSupport ? true : settings.loudSoundTone);
  }

  if (settings.vibration !== false) {
    triggerMobileChatVibration(isSupport ? [250, 120, 250, 120, 300] : [200, 100, 200]);
  }

  if (typeof window !== 'undefined' && payload.body) {
    const direction: 'to_admin' | 'to_user' =
      payload.tab === 'admin' ? 'to_admin' : 'to_user';
    const isAlreadyViewingTarget = isSupport
      ? direction === 'to_admin'
        ? viewState.isAdminSupportViewOpen
        : viewState.isSupportModalOpen
      : viewState.isChatTabActive;

    if (!isAlreadyViewingTarget) {
      const syntheticMsg: CommunityChatMessage = {
        id: messageId,
        userId: payload.supportUserId || 'push-sender',
        userName: (payload.title || (isSupport ? 'Техподдержка DiabaAI' : 'Чат DiabaAI'))
          .replace(/^[^\p{L}\p{N}]+/u, '')
          .slice(0, 60),
        userRole: isSupport && direction === 'to_user' ? 'admin' : 'user',
        text: payload.body,
        timestamp: new Date().toISOString()
      };
      window.dispatchEvent(
        new CustomEvent('diaba:chat-inapp-alert', {
          detail: {
            message: syntheticMsg,
            isChatActive: false,
            supportChat: isSupport,
            supportDirection: isSupport ? direction : undefined,
            supportUserId: payload.supportUserId
          }
        })
      );
    }
  }
};


