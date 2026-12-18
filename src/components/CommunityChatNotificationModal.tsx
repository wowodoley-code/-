import React, { useState, useEffect } from 'react';
import {
  Bell,
  BellOff,
  Volume2,
  VolumeX,
  Smartphone,
  Check,
  X,
  ShieldCheck,
  AlertCircle,
  Play,
  Vibrate,
  Info,
  Lock,
  Eye,
  Clock,
  Sparkles,
  Zap,
  RotateCcw,
  Users,
  Crown,
  AtSign
} from 'lucide-react';
import { CommunityChatNotificationSettings, CommunityChatSettings, UserProfile } from '../types';
import { useTheme } from '../context/ThemeContext';
import {
  getChatNotificationSettings,
  saveChatNotificationSettings,
  getCachedAdminChatSettings,
  playChatChimeSound,
  triggerMobileChatVibration,
  requestChatNotificationPermission,
  getSystemNotificationPermissionState,
  checkServiceWorkerStatus,
  triggerTestLockscreenNotification,
  DEFAULT_CHAT_NOTIFICATION_SETTINGS
} from '../utils/communityChatNotifications';
import {
  subscribeToWebPushNotifications,
  requestServerDelayedLockscreenPush
} from '../utils/webPushManager';

interface CommunityChatNotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme?: 'dark' | 'light';
  language?: 'ru' | 'en';
  userProfile?: UserProfile;
  adminChatSettings?: CommunityChatSettings;
}

export const CommunityChatNotificationModal: React.FC<CommunityChatNotificationModalProps> = ({
  isOpen,
  onClose,
  theme,
  language = 'ru',
  userProfile,
  adminChatSettings
}) => {
  const { theme: contextTheme } = useTheme();
  const currentTheme = theme || contextTheme || 'dark';
  const isLight = currentTheme === 'light';
  const isRu = language === 'ru';

  const [settings, setSettings] = useState<CommunityChatNotificationSettings>(DEFAULT_CHAT_NOTIFICATION_SETTINGS);
  const [cachedAdminSettings, setCachedAdminSettings] = useState<CommunityChatSettings | null>(null);
  const [permissionState, setPermissionState] = useState<'granted' | 'denied' | 'default' | 'unsupported'>('default');
  const [swStatus, setSwStatus] = useState<{ supported: boolean; registered: boolean; active: boolean }>({
    supported: false,
    registered: false,
    active: false
  });
  const [testSoundPlaying, setTestSoundPlaying] = useState(false);
  const [testVibrationTriggered, setTestVibrationTriggered] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);

  // Lockscreen test countdown state
  const [lockTestCountdown, setLockTestCountdown] = useState<number | null>(null);
  const [lockTestSuccess, setLockTestSuccess] = useState<boolean>(false);
  const [lockTestError, setLockTestError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSettings(getChatNotificationSettings());
      setCachedAdminSettings(adminChatSettings || getCachedAdminChatSettings());
      setPermissionState(getSystemNotificationPermissionState());
      checkServiceWorkerStatus().then(setSwStatus);
      setLockTestCountdown(null);
      setLockTestSuccess(false);
      setLockTestError(null);
    }
  }, [isOpen, adminChatSettings]);

  if (!isOpen) return null;

  const getUserIdentity = () => {
    const localStableId = localStorage.getItem('diaba_chat_stable_uid') || undefined;
    return {
      id: userProfile?.id && userProfile.id !== 'user-1' ? userProfile.id : (localStableId || userProfile?.id),
      email: userProfile?.email,
      name: userProfile?.name
    };
  };

  const handleToggle = (key: keyof CommunityChatNotificationSettings) => {
    const updated = {
      ...settings,
      [key]: !settings[key]
    };
    setSettings(updated);
    saveChatNotificationSettings(updated, getUserIdentity());
  };

  const handleRequestPermission = async () => {
    const subResult = await subscribeToWebPushNotifications(userProfile);
    const granted = subResult.success || Notification.permission === 'granted';
    setPermissionState(granted ? 'granted' : 'denied');
    const swInfo = await checkServiceWorkerStatus();
    setSwStatus(swInfo);

    if (granted) {
      const updated = { ...settings, systemPush: true, lockScreenAlerts: true, enabled: true };
      setSettings(updated);
      saveChatNotificationSettings(updated, getUserIdentity());
      setSaveSuccessNotice(true);
      setTimeout(() => setSaveSuccessNotice(false), 2500);
    }
  };

  const handleTestSound = () => {
    setTestSoundPlaying(true);
    playChatChimeSound(settings.loudSoundTone);
    setTimeout(() => setTestSoundPlaying(false), 500);
  };

  const handleTestVibration = () => {
    setTestVibrationTriggered(true);
    triggerMobileChatVibration([200, 100, 200, 100, 200]);
    setTimeout(() => setTestVibrationTriggered(false), 700);
  };

  const handleStartLockscreenTest = async () => {
    setLockTestError(null);
    setLockTestSuccess(false);

    try {
      if (permissionState !== 'granted') {
        const subResult = await subscribeToWebPushNotifications(userProfile);
        const granted = subResult.success || Notification.permission === 'granted';
        setPermissionState(granted ? 'granted' : 'denied');
        if (!granted) {
          setLockTestError(isRu ? 'Требуется дать разрешение на показ уведомлений в браузере' : 'Notification permission is required');
          return;
        }
      }

      // 1. Trigger server-side delayed push (crucial for sleeping/locked phone!)
      const result = await requestServerDelayedLockscreenPush(5, userProfile);
      if (!result.success) {
        setLockTestError(result.message || (isRu ? 'Ошибка планирования теста' : 'Failed to schedule test'));
        return;
      }

      // 2. Run local UI countdown
      let remaining = 5;
      setLockTestCountdown(remaining);
      const countdownInterval = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          clearInterval(countdownInterval);
          setLockTestCountdown(null);
          setLockTestSuccess(true);
          setTimeout(() => setLockTestSuccess(false), 6000);
        } else {
          setLockTestCountdown(remaining);
        }
      }, 1000);
    } catch (err: any) {
      setLockTestCountdown(null);
      setLockTestError(err?.message || (isRu ? 'Ошибка отправки тестового уведомления' : 'Error sending test alert'));
    }
  };

  const handleSaveAndClose = () => {
    saveChatNotificationSettings(settings, getUserIdentity());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in overflow-y-auto"
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-lg my-auto rounded-3xl p-5 sm:p-6 shadow-2xl border transition-all max-h-[92vh] overflow-y-auto ${
          isLight
            ? 'bg-white text-slate-800 border-slate-200'
            : 'bg-slate-900 text-slate-100 border-slate-700/80'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-700/40">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-2xl ${
              settings.enabled 
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-sm' 
                : 'bg-slate-800 text-slate-400'
            }`}>
              {settings.enabled ? <Bell className="w-6 h-6" /> : <BellOff className="w-6 h-6" />}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight">
                {isRu ? 'Настройки сообщений и оповещений' : 'Message & Alert Settings'}
              </h3>
              <p className="text-xs text-slate-400">
                {isRu 
                  ? 'Сообщения от пользователей и админов, звук и Push на экран' 
                  : 'User & admin messages, sound & lock-screen push alerts'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Master Toggle Banner */}
        <div className="mt-4">
          <div
            onClick={() => handleToggle('enabled')}
            className={`p-4 rounded-2xl border flex items-center justify-between cursor-pointer transition-all shadow-sm ${
              settings.enabled
                ? isLight
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-emerald-950/40 border-emerald-600/50 text-emerald-200'
                : isLight
                  ? 'bg-slate-100 border-slate-200 text-slate-600'
                  : 'bg-slate-800/60 border-slate-700 text-slate-400'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg ${
                settings.enabled ? 'bg-emerald-500 text-white shadow-md' : 'bg-slate-700 text-slate-300'
              }`}>
                {settings.enabled ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
              </div>
              <div>
                <div className="font-black text-sm">
                  {settings.enabled
                    ? isRu ? 'Все оповещения активны' : 'Notifications are ON'
                    : isRu ? 'Оповещения отключены' : 'Notifications are OFF'}
                </div>
                <div className="text-xs opacity-80">
                  {isRu
                    ? 'Прием сигналов и push при новых сообщениях в чате'
                    : 'Receive chime & push alerts when messages arrive'}
                </div>
              </div>
            </div>

            {/* Custom Switch Pill */}
            <div
              className={`w-12 h-6.5 flex items-center rounded-full p-1 transition-colors ${
                settings.enabled ? 'bg-emerald-500' : 'bg-slate-600'
              }`}
            >
              <div
                className={`bg-white w-4.5 h-4.5 rounded-full shadow-md transform transition-transform ${
                  settings.enabled ? 'translate-x-5.5' : 'translate-x-0'
                }`}
              />
            </div>
          </div>
        </div>

        {/* INTERACTIVE LOCK SCREEN TESTER */}
        <div className={`mt-4 p-4 rounded-2xl border relative overflow-hidden ${
          isLight
            ? 'bg-gradient-to-br from-indigo-50 via-teal-50 to-emerald-50 border-indigo-200'
            : 'bg-gradient-to-br from-indigo-950/40 via-slate-900 to-teal-950/30 border-indigo-500/40'
        }`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 shrink-0 mt-0.5">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <div className={`font-bold text-xs sm:text-sm flex items-center gap-1.5 ${
                  isLight ? 'text-indigo-950 font-black' : 'text-indigo-300'
                }`}>
                  <span>{isRu ? 'Проверка на заблокированном экране' : 'Test on Locked Screen'}</span>
                  <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold uppercase ${
                    isLight ? 'bg-indigo-200 text-indigo-900 border border-indigo-300' : 'bg-indigo-500/30 text-indigo-200'
                  }`}>
                    5 сек
                  </span>
                </div>
                <p className={`text-[11px] mt-1 leading-relaxed ${
                  isLight ? 'text-slate-700' : 'text-slate-300'
                }`}>
                  {isRu 
                    ? 'Нажмите кнопку и сразу заблокируйте экран телефона кнопкой блокировки (Power). Через 5 секунд сработает звуковой сигнал и push-уведомление.'
                    : 'Click button and lock phone screen now. In 5 seconds you will hear the chime and see the lock-screen push.'}
                </p>
              </div>
            </div>
          </div>

          {lockTestCountdown !== null ? (
            <div className="mt-3 p-3 rounded-xl bg-indigo-500/25 border border-indigo-400 text-center animate-pulse">
              <div className="text-xl font-black text-white flex items-center justify-center gap-2">
                <Clock className="w-5 h-5 text-amber-300 animate-spin" />
                <span>{lockTestCountdown} {isRu ? 'сек...' : 'sec...'}</span>
              </div>
              <div className="text-xs font-bold text-amber-200 mt-1">
                {isRu ? '👉 Заблокируйте телефон прямо сейчас!' : '👉 Lock your phone right now!'}
              </div>
            </div>
          ) : lockTestSuccess ? (
            <div className="mt-3 p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center gap-2">
              <Check className="w-4 h-4" />
              <span>{isRu ? 'Тестовый сигнал и push успешно отправлены!' : 'Test alert & push dispatched!'}</span>
            </div>
          ) : lockTestError ? (
            <div className="mt-3 p-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 text-xs flex items-center justify-between gap-2">
              <span>{lockTestError}</span>
              <button
                type="button"
                onClick={handleRequestPermission}
                className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-red-600 text-white"
              >
                {isRu ? 'Разрешить' : 'Grant'}
              </button>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-end">
              <button
                type="button"
                onClick={handleStartLockscreenTest}
                disabled={!settings.enabled}
                className="w-full sm:w-auto px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-500 hover:to-teal-500 text-white shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <Zap className="w-4 h-4" />
                <span>{isRu ? 'Запустить тест на заблокированном экране' : 'Start Lock Screen Test'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Granular Notification Controls */}
        <div className="mt-4 space-y-3">
          {/* 0. Message Source Filter (Users & Admins Settings) */}
          <div className={`p-3.5 rounded-2xl border space-y-2.5 transition-colors ${
            isLight ? 'bg-slate-50/90 border-slate-200' : 'bg-slate-800/60 border-slate-700/70'
          }`}>
            <div className="flex items-center justify-between">
              <div className="text-xs font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>{isRu ? 'Настройки сообщений (Пользователи и Админы)' : 'Message Settings (Users & Admins)'}</span>
              </div>
              {cachedAdminSettings?.adminNotificationPolicy && cachedAdminSettings.adminNotificationPolicy !== 'all_messages' && (
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                  {cachedAdminSettings.adminNotificationPolicy === 'admin_only'
                    ? (isRu ? 'Режим админа: только админы' : 'Admin policy: admins only')
                    : cachedAdminSettings.adminNotificationPolicy === 'admin_and_mentions'
                    ? (isRu ? 'Режим админа: админы и @ответы' : 'Admin policy: admins & @replies')
                    : (isRu ? 'Режим админа: беззвучный' : 'Admin policy: muted')}
                </span>
              )}
            </div>

            {/* Receive messages from all community users */}
            <div
              onClick={() => settings.enabled && handleToggle('receiveUserMessages')}
              className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                settings.receiveUserMessages !== false && settings.enabled
                  ? isLight ? 'bg-white border-teal-200 text-slate-800' : 'bg-slate-900/70 border-teal-500/40 text-slate-100'
                  : isLight ? 'bg-slate-100 border-slate-200 text-slate-400' : 'bg-slate-900/30 border-slate-800 text-slate-500'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                <Users className="w-4 h-4 text-teal-500 shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-xs">{isRu ? 'Сообщения всех пользователей' : 'All community user messages'}</div>
                  <div className="text-[10px] opacity-75">{isRu ? 'Получать уведомления о новых сообщениях участников чата' : 'Receive notifications for messages from community members'}</div>
                </div>
              </div>
              <div className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                settings.receiveUserMessages !== false && settings.enabled ? 'bg-emerald-500' : 'bg-slate-600'
              }`}>
                <div className={`bg-white w-4 h-4 rounded-full transition-transform ${
                  settings.receiveUserMessages !== false && settings.enabled ? 'translate-x-4' : 'translate-x-0'
                }`} />
              </div>
            </div>

            {/* Receive messages and broadcasts from Administrators */}
            <div
              onClick={() => settings.enabled && handleToggle('receiveAdminMessages')}
              className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                settings.receiveAdminMessages !== false && settings.enabled
                  ? isLight ? 'bg-white border-amber-200 text-slate-800' : 'bg-slate-900/70 border-amber-500/40 text-slate-100'
                  : isLight ? 'bg-slate-100 border-slate-200 text-slate-400' : 'bg-slate-900/30 border-slate-800 text-slate-500'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-xs">{isRu ? 'Сообщения и объявления администраторов' : 'Administrator messages & broadcasts'}</div>
                  <div className="text-[10px] opacity-75">{isRu ? 'Официальные объявления и ответы команды DiabaAI' : 'Official announcements & replies from DiabaAI admins'}</div>
                </div>
              </div>
              <div className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                settings.receiveAdminMessages !== false && settings.enabled ? 'bg-amber-500' : 'bg-slate-600'
              }`}>
                <div className={`bg-white w-4 h-4 rounded-full transition-transform ${
                  settings.receiveAdminMessages !== false && settings.enabled ? 'translate-x-4' : 'translate-x-0'
                }`} />
              </div>
            </div>

            {/* Only Mentions / Direct Replies */}
            <div
              onClick={() => settings.enabled && handleToggle('onlyMentionsOrReplies')}
              className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                settings.onlyMentionsOrReplies === true && settings.enabled
                  ? isLight ? 'bg-indigo-50 border-indigo-200 text-indigo-950' : 'bg-indigo-950/40 border-indigo-500/40 text-indigo-200'
                  : isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-900/50 border-slate-800 text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                <AtSign className="w-4 h-4 text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-xs">{isRu ? 'Только ответы мне (@упоминания) и админы' : 'Only replies to me (@mentions) & admins'}</div>
                  <div className="text-[10px] opacity-75">{isRu ? 'Не беспокоить обычными сообщениями, кроме ответов вам' : 'Mute general chatter except direct replies and admin notices'}</div>
                </div>
              </div>
              <div className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                settings.onlyMentionsOrReplies === true && settings.enabled ? 'bg-indigo-500' : 'bg-slate-600'
              }`}>
                <div className={`bg-white w-4 h-4 rounded-full transition-transform ${
                  settings.onlyMentionsOrReplies === true && settings.enabled ? 'translate-x-4' : 'translate-x-0'
                }`} />
              </div>
            </div>
          </div>

          {/* 1. Push Notifications on Locked Screen */}
          <div className={`p-3.5 rounded-2xl border transition-colors ${
            isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-800/50 border-slate-700/60'
          }`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-xl ${settings.systemPush && settings.enabled ? 'text-sky-400 bg-sky-500/10' : 'text-slate-400'}`}>
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-xs sm:text-sm flex items-center gap-2">
                    <span>{isRu ? 'Push на заблокированном экране' : 'Lock-Screen Push Alerts'}</span>
                    {permissionState === 'granted' ? (
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        {isRu ? 'Разрешено' : 'Granted'}
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        {isRu ? 'Нужно разрешение' : 'Need permission'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {isRu 
                      ? 'Всплывающие карточки на экране блокировки Android / iOS' 
                      : 'Lock-screen and status bar banner notifications'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleToggle('systemPush')}
                disabled={!settings.enabled}
                className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors disabled:opacity-40 ${
                  settings.systemPush && settings.enabled ? 'bg-emerald-500' : 'bg-slate-600'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    settings.systemPush && settings.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Permission Request CTA if not granted */}
            {permissionState !== 'granted' && permissionState !== 'unsupported' && (
              <div className="mt-2.5 pt-2.5 border-t border-slate-700/30 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-amber-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="text-[11px]">
                    {isRu 
                      ? 'Дайте браузеру разрешение на показ push-уведомлений' 
                      : 'Grant browser permission to receive push alerts'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRequestPermission}
                  className="px-3 py-1 text-xs font-bold rounded-lg bg-sky-600 hover:bg-sky-500 text-white shadow transition-all shrink-0"
                >
                  {isRu ? 'Разрешить' : 'Grant'}
                </button>
              </div>
            )}
          </div>

          {/* 2. Sound Chime & Tone */}
          <div className={`p-3.5 rounded-2xl border flex items-center justify-between transition-colors ${
            isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-800/50 border-slate-700/60'
          }`}>
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-xl ${settings.sound && settings.enabled ? 'text-amber-400 bg-amber-500/10' : 'text-slate-400'}`}>
                {settings.sound && settings.enabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </div>
              <div>
                <div className="font-bold text-xs sm:text-sm">
                  {isRu ? 'Звуковой сигнал' : 'Sound Chime'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {isRu ? 'Мелодичный сигнал входящего сообщения' : 'Incoming message chime tone'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTestSound}
                disabled={!settings.enabled || !settings.sound}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg border flex items-center gap-1 transition-all ${
                  testSoundPlaying
                    ? 'bg-amber-500 text-slate-900 border-amber-400 scale-95'
                    : 'bg-slate-700/60 hover:bg-slate-700 text-slate-200 border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed'
                }`}
              >
                <Play className="w-3 h-3" />
                <span>{isRu ? 'Тест звука' : 'Test'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggle('sound')}
                disabled={!settings.enabled}
                className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors disabled:opacity-40 ${
                  settings.sound && settings.enabled ? 'bg-emerald-500' : 'bg-slate-600'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    settings.sound && settings.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* 3. Mobile Vibration */}
          <div className={`p-3.5 rounded-2xl border flex items-center justify-between transition-colors ${
            isLight ? 'bg-slate-50/80 border-slate-200' : 'bg-slate-800/50 border-slate-700/60'
          }`}>
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-xl ${settings.vibration && settings.enabled ? 'text-indigo-400 bg-indigo-500/10' : 'text-slate-400'}`}>
                <Vibrate className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-xs sm:text-sm">
                  {isRu ? 'Вибрация телефона' : 'Mobile Vibration'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {isRu ? 'Двойной тактильный отклик смартфона' : 'Double haptic feedback pattern'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTestVibration}
                disabled={!settings.enabled || !settings.vibration}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg border flex items-center gap-1 transition-all ${
                  testVibrationTriggered
                    ? 'bg-indigo-500 text-white border-indigo-400 scale-95'
                    : 'bg-slate-700/60 hover:bg-slate-700 text-slate-200 border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed'
                }`}
              >
                <Smartphone className="w-3 h-3" />
                <span>{isRu ? 'Тест' : 'Test'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggle('vibration')}
                disabled={!settings.enabled}
                className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors disabled:opacity-40 ${
                  settings.vibration && settings.enabled ? 'bg-emerald-500' : 'bg-slate-600'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                    settings.vibration && settings.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* 4. Enhanced lock screen options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {/* Lock screen persistent retention */}
            <div
              onClick={() => handleToggle('lockScreenAlerts')}
              className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                settings.lockScreenAlerts !== false && settings.enabled
                  ? isLight ? 'bg-teal-50 border-teal-200 text-teal-950' : 'bg-teal-950/30 border-teal-700/40 text-teal-200'
                  : isLight ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-slate-800/40 border-slate-700/40 text-slate-400'
              }`}
            >
              <div className="min-w-0 pr-2">
                <div className="font-bold text-xs">{isRu ? 'Удерживать на экране' : 'Hold on lock screen'}</div>
                <div className="text-[10px] opacity-75">{isRu ? 'До разблокировки' : 'Until interacted'}</div>
              </div>
              <div className={`w-8 h-4.5 rounded-full p-0.5 transition-colors ${
                settings.lockScreenAlerts !== false && settings.enabled ? 'bg-teal-500' : 'bg-slate-600'
              }`}>
                <div className={`bg-white w-3.5 h-3.5 rounded-full transition-transform ${
                  settings.lockScreenAlerts !== false && settings.enabled ? 'translate-x-3.5' : 'translate-x-0'
                }`} />
              </div>
            </div>

            {/* Message preview */}
            <div
              onClick={() => handleToggle('messagePreview')}
              className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                settings.messagePreview !== false && settings.enabled
                  ? isLight ? 'bg-teal-50 border-teal-200 text-teal-950' : 'bg-teal-950/30 border-teal-700/40 text-teal-200'
                  : isLight ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-slate-800/40 border-slate-700/40 text-slate-400'
              }`}
            >
              <div className="min-w-0 pr-2">
                <div className="font-bold text-xs">{isRu ? 'Текст сообщения' : 'Message text'}</div>
                <div className="text-[10px] opacity-75">{isRu ? 'Показывать автора' : 'Show author'}</div>
              </div>
              <div className={`w-8 h-4.5 rounded-full p-0.5 transition-colors ${
                settings.messagePreview !== false && settings.enabled ? 'bg-teal-500' : 'bg-slate-600'
              }`}>
                <div className={`bg-white w-3.5 h-3.5 rounded-full transition-transform ${
                  settings.messagePreview !== false && settings.enabled ? 'translate-x-3.5' : 'translate-x-0'
                }`} />
              </div>
            </div>
          </div>
        </div>

        {/* System Settings & Diagnostic Instructions */}
        <div className={`mt-4 p-3.5 rounded-2xl border text-xs space-y-2 ${
          isLight ? 'bg-amber-50/80 border-amber-200 text-amber-950' : 'bg-amber-950/20 border-amber-700/40 text-amber-200'
        }`}>
          <div className="font-bold flex items-center gap-2 text-amber-400">
            <Info className="w-4 h-4 shrink-0" />
            <span>{isRu ? 'Как настроить телефон для 100% доставки на заблокированном экране:' : 'Phone setup for lock screen notifications:'}</span>
          </div>
          <ul className="space-y-1.5 text-[11px] leading-relaxed opacity-95 list-disc pl-4">
            <li>
              <strong>Android (Samsung, Xiaomi, Pixel, Honor):</strong>{' '}
              {isRu 
                ? 'Откройте Настройки телефона → Приложения → Chrome (или DiabaAI) → Уведомления → включите «Разрешить на заблокированном экране» и «Звук и вибрация».'
                : 'Phone Settings → Apps → Chrome/DiabaAI → Notifications → Enable "Show on Lock Screen" and "Sound/Vibration".'}
            </li>
            <li>
              <strong>{isRu ? 'Экономия батареи:' : 'Battery Saver:'}</strong>{' '}
              {isRu
                ? 'В настройках аккумулятора для Chrome/DiabaAI выберите «Без ограничений», чтобы телефон не усыплял фоновые оповещения.'
                : 'Set Battery Usage to "Unrestricted" so the OS does not freeze background alerts.'}
            </li>
            <li>
              <strong>iPhone / iPad (iOS 16.4+):</strong>{' '}
              {isRu
                ? 'Нажмите «Поделиться» в Safari → «На экран Домой» (PWA). Затем в Настройки iOS → Уведомления → DiabaAI разрешите показ на заблокированном экране.'
                : 'Safari Share → "Add to Home Screen". Enable Lock Screen in iOS Settings → Notifications.'}
            </li>
          </ul>
        </div>

        {/* Footer actions */}
        <div className="mt-5 flex items-center justify-between gap-3 pt-3 border-t border-slate-700/40">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span className={`w-2 h-2 rounded-full ${permissionState === 'granted' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            <span>
              {permissionState === 'granted'
                ? isRu ? 'Push-служба готова' : 'Push ready'
                : isRu ? 'Требуется разрешение' : 'Permission needed'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {saveSuccessNotice && (
              <span className="text-xs text-emerald-400 font-bold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                {isRu ? 'Сохранено' : 'Saved'}
              </span>
            )}
            <button
              type="button"
              onClick={handleSaveAndClose}
              className="px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg transition-all"
            >
              {isRu ? 'Сохранить и закрыть' : 'Done & Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
