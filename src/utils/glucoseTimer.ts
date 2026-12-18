import { scheduleServerGlucoseTimer, initPushNotifications } from '../services/notificationService';
import { getWebUserId } from '../data/plansData';
import { resolveUniquePushUserId } from './webPushManager';

export interface PostprandialMealMetadata {
  mealName?: string;
  totalXE?: number;
  carbsGrams?: number;
  bolusUnits?: number;
  insulinBrand?: string;
  glycemicIndex?: number | 'low' | 'medium' | 'high';
  mealType?: string;
  targetMax?: number;
  source?: string;
}

export interface GlucoseTimerState {
  isActive: boolean;
  targetTime: number | null; // epoch ms
  startTime: number | null;  // epoch ms
  durationMinutes: number;   // default 120 (2 hours)
  label: string;
  isTriggered: boolean;
  soundEnabled: boolean;
  type?: 'postprandial' | 'manual' | 'correction';
  mealContext?: PostprandialMealMetadata;
}

export interface PostprandialSettings {
  enabled: boolean;                 // Master toggle: auto-schedule or offer on meal logging
  autoScheduleOnMealSave: boolean;  // Automatically start timer on saving meal
  durationMinutes: number;          // Default: 120 minutes (2 hours, ADA standard)
  soundEnabled: boolean;            // Audio chime on trigger
  vibrationEnabled: boolean;        // Mobile phone vibration
  includeMealDetailsInPush: boolean;// Include meal name, XE, bolus in push body
  targetMaxMmol: number;            // Default 7.8 mmol/L
  notifyViaWebPush: boolean;        // Lock screen Web Push
  notifyViaInAppModal: boolean;     // Interactive in-app popup
  notifyViaTelegram: boolean;       // Telegram bot notification
}

export const STORAGE_GLUCOSE_TIMER_KEY = 'diaba_glucose_2h_timer_v1';
export const STORAGE_POSTPRANDIAL_SETTINGS_KEY = 'diaba_postprandial_settings_v1';

export const DEFAULT_POSTPRANDIAL_SETTINGS: PostprandialSettings = {
  enabled: true,
  autoScheduleOnMealSave: true,
  durationMinutes: 120,
  soundEnabled: true,
  vibrationEnabled: true,
  includeMealDetailsInPush: true,
  targetMaxMmol: 7.8,
  notifyViaWebPush: true,
  notifyViaInAppModal: true,
  notifyViaTelegram: true,
};

export const DEFAULT_GLUCOSE_TIMER_STATE: GlucoseTimerState = {
  isActive: false,
  targetTime: null,
  startTime: null,
  durationMinutes: 120,
  label: 'Постпрандиальный замер через 2 часа',
  isTriggered: false,
  soundEnabled: true,
  type: 'postprandial',
};

/**
 * Load user postprandial settings from localStorage
 */
export const loadPostprandialSettings = (): PostprandialSettings => {
  try {
    const raw = localStorage.getItem(STORAGE_POSTPRANDIAL_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        return {
          ...DEFAULT_POSTPRANDIAL_SETTINGS,
          ...parsed,
        };
      }
    }
  } catch (err) {
    console.error('Error loading postprandial settings:', err);
  }
  return DEFAULT_POSTPRANDIAL_SETTINGS;
};

/**
 * Persist user postprandial settings to localStorage
 */
export const savePostprandialSettings = (settings: PostprandialSettings): void => {
  try {
    localStorage.setItem(STORAGE_POSTPRANDIAL_SETTINGS_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('diaba_postprandial_settings_updated', { detail: settings }));
  } catch (err) {
    console.error('Error saving postprandial settings:', err);
  }
};

/**
 * Load active glucose timer state from storage
 */
export const loadGlucoseTimerState = (): GlucoseTimerState => {
  try {
    const raw = localStorage.getItem(STORAGE_GLUCOSE_TIMER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        return {
          ...DEFAULT_GLUCOSE_TIMER_STATE,
          ...parsed,
        };
      }
    }
  } catch (err) {
    console.error('Error loading glucose timer state:', err);
  }
  return DEFAULT_GLUCOSE_TIMER_STATE;
};

/**
 * Save active glucose timer state and broadcast updates
 */
export const saveGlucoseTimerState = (state: GlucoseTimerState): void => {
  try {
    localStorage.setItem(STORAGE_GLUCOSE_TIMER_KEY, JSON.stringify(state));
    // Dispatch custom event for multi-tab synchronization
    window.dispatchEvent(new CustomEvent('diaba_glucose_timer_updated', { detail: state }));
    // Synchronize background push timer with server
    scheduleServerGlucoseTimer(state);
  } catch (err) {
    console.error('Error saving glucose timer state:', err);
  }
};

/**
 * Schedule intelligent postprandial reminder (2 hours after meal)
 */
export const schedulePostprandialReminder = (options: {
  mealName?: string;
  totalXE?: number;
  carbsGrams?: number;
  bolusUnits?: number;
  insulinBrand?: string;
  targetMax?: number;
  durationMinutes?: number;
  source?: string;
}): GlucoseTimerState => {
  const settings = loadPostprandialSettings();
  const duration = options.durationMinutes || settings.durationMinutes || 120;
  const now = Date.now();
  const targetTime = now + duration * 60 * 1000;

  // Build clean label with context
  let label = `Постпрандиальный контроль (${Math.round(duration / 60)} ч)`;
  if (options.mealName) {
    label += `: ${options.mealName.slice(0, 32)}`;
  }

  const mealMetadata: PostprandialMealMetadata = {
    mealName: options.mealName,
    totalXE: options.totalXE !== undefined ? parseFloat(Number(options.totalXE).toFixed(1)) : undefined,
    carbsGrams: options.carbsGrams !== undefined ? Math.round(Number(options.carbsGrams)) : undefined,
    bolusUnits: options.bolusUnits !== undefined ? parseFloat(Number(options.bolusUnits).toFixed(1)) : undefined,
    insulinBrand: options.insulinBrand,
    targetMax: options.targetMax || settings.targetMaxMmol || 7.8,
    source: options.source || 'meal_log',
  };

  const newState: GlucoseTimerState = {
    isActive: true,
    startTime: now,
    targetTime,
    durationMinutes: duration,
    label,
    isTriggered: false,
    soundEnabled: settings.soundEnabled,
    type: 'postprandial',
    mealContext: mealMetadata,
  };

  saveGlucoseTimerState(newState);

  // Request notification permission & ensure Web Push subscription is registered on server for locked-screen wake
  requestNotificationPermission()
    .then((granted) => {
      if (granted) {
        scheduleServerGlucoseTimer(newState).catch(() => null);
      }
    })
    .catch(() => null);

  // Broadcast specific postprandial scheduled event for toasts or UI feedback
  window.dispatchEvent(
    new CustomEvent('diaba_postprandial_scheduled', {
      detail: {
        timer: newState,
        formattedTargetTime: new Date(targetTime).toLocaleTimeString('ru-RU', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
    })
  );

  return newState;
};

/**
 * Cancel active postprandial reminder
 */
export const cancelPostprandialReminder = (): void => {
  const current = loadGlucoseTimerState();
  const resetState: GlucoseTimerState = {
    ...current,
    isActive: false,
    targetTime: null,
    isTriggered: false,
  };
  saveGlucoseTimerState(resetState);
};

/**
 * Synthesize melodic audio chime for timer trigger via Web Audio API
 */
export const playTimerAlertSound = () => {
  const playAsync = async () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      let ctx: AudioContext | null = (window as any).__diabaSharedAudioCtx || null;
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        (window as any).__diabaSharedAudioCtx = ctx;
      }
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {}
      }
      if (ctx.state !== 'running') return;

      const now = ctx.currentTime + 0.02;
      // Play a melodic 2-cycle chime: 587Hz (D5), 880Hz (A5), 1174Hz (D6)
      const tones = [
        { freq: 587.33, start: 0.0, dur: 0.15 },
        { freq: 880.0, start: 0.16, dur: 0.18 },
        { freq: 1174.66, start: 0.36, dur: 0.45 },
        { freq: 587.33, start: 0.9, dur: 0.15 },
        { freq: 880.0, start: 1.06, dur: 0.18 },
        { freq: 1174.66, start: 1.26, dur: 0.6 },
      ];

      tones.forEach(({ freq, start, dur }) => {
        const osc = ctx!.createOscillator();
        const gain = ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + start);

        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.linearRampToValueAtTime(0.28, now + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

        osc.connect(gain);
        gain.connect(ctx!.destination);

        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      });
    } catch (e) {
      console.warn('Audio chime playback error:', e);
    }
  };
  void playAsync();
};

/**
 * Request notification permissions from user and register Web Push subscription
 */
export const requestNotificationPermission = async (): Promise<boolean> => {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission === 'granted') {
    await initPushNotifications(false).catch(() => null);
    const active = loadGlucoseTimerState();
    if (active.isActive && active.targetTime && active.targetTime > Date.now()) {
      scheduleServerGlucoseTimer(active).catch(() => null);
    }
    return true;
  }
  if (Notification.permission !== 'denied') {
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        await initPushNotifications(true).catch(() => null);
        const active = loadGlucoseTimerState();
        if (active.isActive && active.targetTime && active.targetTime > Date.now()) {
          scheduleServerGlucoseTimer(active).catch(() => null);
        }
        return true;
      }
      return false;
    } catch (e) {
      console.warn('Notification permission request error:', e);
    }
  }
  return false;
};

let lastLocalNotificationTimestamp = 0;

/**
 * Send immediate system/push notification
 */
export const sendSystemNotification = async (
  title: string,
  body: string,
  mealContext?: PostprandialMealMetadata
) => {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (now - lastLocalNotificationTimestamp < 8000) {
    // Suppress rapid repeated local calls
    return;
  }
  lastLocalNotificationTimestamp = now;

  if ('Notification' in window && Notification.permission === 'granted') {
    const settings = loadPostprandialSettings();
    const isSilent = settings.soundEnabled === false;
    const isVibrate = settings.vibrationEnabled !== false;

    const pushData = {
      url: '/?tab=diary&quickGlucose=true',
      tab: 'diary',
      quickGlucose: true,
      soundEnabled: !isSilent,
      mealContext,
    };

    // 1. Try Service Worker showNotification (works on Android / iOS lock screen with sound & vibration)
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, {
            body,
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            tag: 'diaba_glucose_timer',
            renotify: true,
            requireInteraction: true,
            silent: isSilent,
            vibrate: isSilent || !isVibrate ? undefined : [400, 150, 400, 150, 500, 150, 400],
            data: pushData,
            actions: [
              { action: 'open_app', title: '🩸 Внести замер сахара' },
            ],
          } as any);
          return;
        }
      } catch {}
    }

    // 2. Desktop window fallback
    try {
      new Notification(title, {
        body,
        icon: '/icons/icon-192.png',
        tag: 'diaba_glucose_timer',
        requireInteraction: true,
        silent: isSilent,
      } as any);
    } catch (e) {
      console.warn('Could not spawn system notification:', e);
    }
  }
};

/**
 * Send test postprandial push notification (registers Web Push and schedules a 5-second server push so user can lock phone screen)
 */
export const sendTestPostprandialNotification = async (): Promise<{ success: boolean; message: string }> => {
  const permGranted = await requestNotificationPermission();
  const settings = loadPostprandialSettings();

  if (settings.soundEnabled !== false) {
    playTimerAlertSound();
  }

  const userId = resolveUniquePushUserId();
  const webUserId = getWebUserId();
  let userEmail = '';
  try {
    userEmail = localStorage.getItem('diabaai_user_email') || localStorage.getItem('user_email') || '';
    if (!userEmail) {
      const raw = localStorage.getItem('dia_user_profile_v2') || localStorage.getItem('diaba_profile');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.email) userEmail = parsed.email;
      }
    }
  } catch {}

  let pushSub: any = null;
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) pushSub = sub.toJSON ? sub.toJSON() : sub;
    } catch {}
  }

  // 1. Try server endpoint with 5-second delay so user can lock their phone and receive real Web Push on lock screen
  try {
    const res = await fetch('/api/push/test-postprandial', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        webUserId,
        userEmail,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
        subscription: pushSub,
        delaySeconds: 5,
        settings,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.hasSubscription !== false && (data.pushSent || data.scheduled)) {
        return {
          success: true,
          message:
            data.message ||
            'Тестовый Push придет через 5 сек! Заблокируйте телефон прямо сейчас, чтобы проверить уведомление и звук на заблокированном экране.',
        };
      }
      if (data.hasSubscription === false && data.message) {
        return {
          success: false,
          message: data.message,
        };
      }
    }
  } catch (e) {
    console.warn('Server test postprandial push failed, falling back to local notification:', e);
  }

  // 2. Local fallback ONLY IF server push was not sent
  if (permGranted) {
    await sendSystemNotification(
      '🩸 DiabaAI: Постпрандиальный контроль (2 часа)',
      '⏰ Прошло 2 часа после [Обед: Гречка с курицей • 4.2 ХЕ • 4.0 ед. НовоРапид]. Измерьте сахар крови! Цель: < 7.8 ммоль/л.',
      {
        mealName: 'Обед: Гречка с курицей',
        totalXE: 4.2,
        carbsGrams: 50,
        bolusUnits: 4.0,
        insulinBrand: 'НовоРапид',
        targetMax: 7.8,
      }
    );
    return {
      success: true,
      message: 'Тестовое уведомление успешно отправлено на устройство!',
    };
  } else {
    return {
      success: false,
      message: 'Разрешите уведомления в браузере или настройках смартфона, чтобы получать push-сообщения на заблокированном экране.',
    };
  }
};
