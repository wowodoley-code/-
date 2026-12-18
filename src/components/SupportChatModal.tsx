import React, { useState, useEffect, useRef } from 'react';
import { UserProfile, UserSubscription, SupportMessage } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { 
  loadSupportMessages, 
  fetchSupportMessagesFromServer, 
  sendSupportMessageToServer, 
  sendAdminSupportBroadcast,
  SupportBroadcastStats,
  SUPPORT_BROADCAST_USER_ID,
  checkIsAdminUser,
  getWebUserId,
  isSupportMessageWithinRetention,
  SUPPORT_MESSAGE_RETENTION_MS
} from '../data/plansData';
import {
  resolveUniquePushUserId,
  subscribeToWebPushNotifications
} from '../utils/webPushManager';
import {
  triggerSupportChatMessageAlert,
  markSupportMessageAlertedLocally
} from '../utils/communityChatNotifications';
import {
  loadChatClickableLinksEnabled,
  fetchChatClickableLinksPolicy,
  updateChatClickableLinksPolicy,
  renderChatMessageWithLinks,
  CHAT_LINKS_POLICY_EVENT
} from '../utils/chatLinks';
import { 
  X, 
  Send, 
  Headphones, 
  MessageSquare, 
  ShieldCheck, 
  Sparkles, 
  Clock, 
  User, 
  ExternalLink,
  CheckCheck,
  Edit3,
  Check,
  Megaphone,
  Bell,
  AlertCircle,
  Link2
} from 'lucide-react';

interface SupportChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onUpdateProfile?: (updatedProfile: UserProfile) => void;
  subscription: UserSubscription;
  onNavigateToAdminChat?: () => void;
}

export const SupportChatModal: React.FC<SupportChatModalProps> = ({
  isOpen,
  onClose,
  profile,
  onUpdateProfile,
  subscription,
  onNavigateToAdminChat,
}) => {
  const { t, language } = useTranslation();
  const [messages, setMessages] = useState<SupportMessage[]>(loadSupportMessages);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const isInitialPollRef = useRef<boolean>(true);
  const isAdmin =
    checkIsAdminUser(profile, subscription?.username) ||
    (typeof window !== 'undefined' && localStorage.getItem('diabaai_admin_authed') === 'true');

  // Admin mass broadcast state inside Support button modal
  const [isBroadcastPanelOpen, setIsBroadcastPanelOpen] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastSendPush, setBroadcastSendPush] = useState(true);
  const [broadcastSendTelegram, setBroadcastSendTelegram] = useState(true);
  const [isConfirmingBroadcast, setIsConfirmingBroadcast] = useState(false);
  const [isSendingBroadcast, setIsSendingBroadcast] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState<{
    ok: boolean;
    message: string;
    stats?: SupportBroadcastStats;
  } | null>(null);

  // Admin-controlled global clickable hyperlinks policy (shared across General & Support chats)
  const [clickableLinksEnabled, setClickableLinksEnabled] = useState<boolean>(() =>
    loadChatClickableLinksEnabled()
  );
  const [isUpdatingLinksPolicy, setIsUpdatingLinksPolicy] = useState<boolean>(false);

  // Check if first-time introduction is needed (not yet completed or profile name is empty / generic)
  const [isIntroActive, setIsIntroActive] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const introDone = localStorage.getItem('diaba_chat_intro_done');
    if (!introDone) return true;
    return false;
  });

  const [introNameInput, setIntroNameInput] = useState<string>(() => {
    if (profile.name && profile.name !== 'Пользователь' && profile.name !== 'Пациент') {
      return profile.name;
    }
    return '';
  });

  const [isEditingName, setIsEditingName] = useState(false);
  const [tempEditName, setTempEditName] = useState(profile.name || '');

  // Stable local guest user id if no email or subscription
  const [guestId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'web-user';
    let stored = localStorage.getItem('diaba_support_user_id');
    if (!stored) {
      stored = `user-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
      localStorage.setItem('diaba_support_user_id', stored);
    }
    return stored;
  });

  const currentUserId = profile.email || subscription.userId || guestId;
  const currentUsername = profile.name || subscription.username || profile.email || 'Пользователь';
  const webUserId = getWebUserId();
  const pushUserId = resolveUniquePushUserId(profile);

  // Ensure Web Push subscription is synced with supportUserId when user opens support chat (only if already granted)
  useEffect(() => {
    if (!isOpen) return;
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      subscribeToWebPushNotifications(profile).catch(() => {});
    }
  }, [isOpen, profile]);

  // Sync clickable links policy on open & listen to live changes across tabs/components
  useEffect(() => {
    const handlePolicyEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<{ enabled?: boolean }>;
      if (typeof customEv.detail?.enabled === 'boolean') {
        setClickableLinksEnabled(customEv.detail.enabled);
      }
    };
    window.addEventListener(CHAT_LINKS_POLICY_EVENT, handlePolicyEvent);
    if (isOpen) {
      fetchChatClickableLinksPolicy().then(setClickableLinksEnabled);
    }
    return () => {
      window.removeEventListener(CHAT_LINKS_POLICY_EVENT, handlePolicyEvent);
    };
  }, [isOpen]);

  const handleToggleClickableLinks = async () => {
    if (!isAdmin || isUpdatingLinksPolicy) return;
    const nextVal = !clickableLinksEnabled;
    setClickableLinksEnabled(nextVal);
    setIsUpdatingLinksPolicy(true);
    const result = await updateChatClickableLinksPolicy(
      nextVal,
      profile.email || localStorage.getItem('diabaai_admin_email') || 'wowodoley@gmail.com',
      subscription?.username || profile.name || 'Администратор'
    );
    setClickableLinksEnabled(result.clickableLinksEnabled);
    setIsUpdatingLinksPolicy(false);
  };

  // Periodically refresh messages with server sync & alert on new admin replies
  useEffect(() => {
    if (!isOpen) return;

    const processFetchedMessages = (fetched: SupportMessage[]) => {
      setMessages(fetched);
      if (isInitialPollRef.current) {
        isInitialPollRef.current = false;
        fetched.forEach((m) => {
          if (m && m.id) knownIdsRef.current.add(m.id);
        });
        return;
      }

      for (const m of fetched) {
        if (!m || !m.id || knownIdsRef.current.has(m.id)) continue;
        knownIdsRef.current.add(m.id);

        if (m.sender === 'admin' && !m.id.startsWith('sup-intro-')) {
          const isMine =
            Boolean(m.isBroadcast || m.userId === SUPPORT_BROADCAST_USER_ID) ||
            m.userId === currentUserId ||
            (profile.email && m.userEmail && m.userEmail.toLowerCase() === profile.email.toLowerCase()) ||
            (subscription.userId && m.userId === subscription.userId) ||
            (guestId && m.userId === guestId) ||
            (webUserId && (m.webUserId === webUserId || m.userId === webUserId)) ||
            (pushUserId && (m.pushUserId === pushUserId || m.userId === pushUserId));

          if (isMine) {
            triggerSupportChatMessageAlert(m, 'to_user', true, { isLiveNewMessage: true });
          }
        }
      }
    };

    fetchSupportMessagesFromServer().then(processFetchedMessages);
    const interval = setInterval(() => {
      fetchSupportMessagesFromServer().then(processFetchedMessages);
    }, 2000);
    return () => clearInterval(interval);
  }, [isOpen, currentUserId, profile.email, subscription.userId, guestId, webUserId, pushUserId]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (isOpen && !isIntroActive) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isIntroActive]);

  if (!isOpen) return null;

  // Filter messages for current user thread + ALL global Support broadcasts within 1-month (30-day) retention period
  const myMessages = messages.filter((m) => {
    if (!isSupportMessageWithinRetention(m)) return false;
    if (m.isBroadcast || m.userId === SUPPORT_BROADCAST_USER_ID) return true;
    if (m.userId === currentUserId) return true;
    if (profile.email && m.userEmail && m.userEmail.toLowerCase() === profile.email.toLowerCase()) return true;
    if (subscription.userId && m.userId === subscription.userId) return true;
    if (guestId && m.userId === guestId) return true;
    if (webUserId && (m.webUserId === webUserId || m.userId === webUserId)) return true;
    if (pushUserId && (m.pushUserId === pushUserId || m.userId === pushUserId)) return true;
    return false;
  });

  const handleSendMassBroadcast = async () => {
    const cleanText = broadcastText.trim();
    if (!cleanText || isSendingBroadcast) return;

    setIsSendingBroadcast(true);
    setBroadcastResult(null);

    const res = await sendAdminSupportBroadcast({
      title: broadcastTitle.trim() || undefined,
      text: cleanText,
      adminEmail: profile.email || 'wowodoley@gmail.com',
      adminUsername: subscription?.username || profile.name || '',
      isAdminAuthed: true,
      sendPush: broadcastSendPush,
      sendTelegram: broadcastSendTelegram,
    });

    if (res.success) {
      if (res.message?.id) {
        knownIdsRef.current.add(res.message.id);
        markSupportMessageAlertedLocally(res.message.id);
      }
      setMessages(res.messages);
      setBroadcastText('');
      setBroadcastTitle('');
      setIsConfirmingBroadcast(false);
      setBroadcastResult({
        ok: true,
        message: 'Сообщение разослано всем пользователям приложения!',
        stats: res.stats,
      });
    } else {
      setBroadcastResult({
        ok: false,
        message: res.error || 'Не удалось отправить рассылку',
      });
    }

    setIsSendingBroadcast(false);
  };

  const handleSaveIntroName = async (customName?: string) => {
    const rawName = (customName || introNameInput).trim();
    if (!rawName) return;

    // 1. Update Profile (Name -> Patient Name in Settings)
    const updatedProfile: UserProfile = {
      ...profile,
      name: rawName,
    };
    if (onUpdateProfile) {
      onUpdateProfile(updatedProfile);
    }
    try {
      localStorage.setItem('dia_ai_profile_data', JSON.stringify(updatedProfile));
    } catch (e) {
      console.warn('LocalStorage profile save error:', e);
    }

    // 2. Mark intro as completed
    localStorage.setItem('diaba_chat_intro_done', 'true');
    localStorage.setItem('diaba_support_user_name', rawName);
    setIsIntroActive(false);

    // 3. Post a friendly welcome message into the chat from Support
    const nowMs = Date.now();
    const welcomeMsg: SupportMessage = {
      id: 'sup-intro-' + nowMs,
      userId: currentUserId,
      username: language === 'en' ? 'DiabaAI Care Team' : 'Служба заботы DiabaAI',
      userEmail: 'support@diaba.ai',
      webUserId,
      pushUserId,
      sender: 'admin',
      text: language === 'en'
        ? `Hello, ${rawName}! 👋 Nice to meet you. Your name has been saved in profile settings ("Patient Name"). How can we help you today?`
        : `Здравствуйте, ${rawName}! 👋 Рады познакомиться. Ваше имя успешно сохранено в настройках профиля («Имя пациента»). Чем мы можем вам помочь сегодня?`,
      timestamp: new Date(nowMs).toISOString(),
      isRead: true,
      clientSavedAt: nowMs,
      expiresAt: new Date(nowMs + SUPPORT_MESSAGE_RETENTION_MS).toISOString(),
    };

    knownIdsRef.current.add(welcomeMsg.id);
    const updated = await sendSupportMessageToServer(welcomeMsg);
    setMessages(updated);
  };

  const handleSaveEditedName = () => {
    const rawName = tempEditName.trim();
    if (!rawName) return;

    const updatedProfile: UserProfile = {
      ...profile,
      name: rawName,
    };
    if (onUpdateProfile) {
      onUpdateProfile(updatedProfile);
    }
    try {
      localStorage.setItem('dia_ai_profile_data', JSON.stringify(updatedProfile));
      localStorage.setItem('diaba_support_user_name', rawName);
    } catch (e) {
      console.warn('LocalStorage profile save error:', e);
    }
    setIsEditingName(false);
  };

  const handleSendMessage = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    const textToSend = (customText || inputText).trim();
    if (!textToSend || isSending) return;

    // If introduction was active, treat first message as name or introduce and send
    if (isIntroActive) {
      await handleSaveIntroName(textToSend);
      setInputText('');
      return;
    }

    setIsSending(true);
    const nowMs = Date.now();
    const newMsg: SupportMessage = {
      id: 'sup-' + nowMs + '-' + Math.random().toString(36).substring(2, 6),
      userId: currentUserId,
      username: profile.name || currentUsername,
      userEmail: profile.email || '',
      webUserId,
      pushUserId,
      sender: 'user',
      text: textToSend,
      timestamp: new Date(nowMs).toISOString(),
      isRead: false,
      clientSavedAt: nowMs,
      expiresAt: new Date(nowMs + SUPPORT_MESSAGE_RETENTION_MS).toISOString(),
    };

    knownIdsRef.current.add(newMsg.id);
    setInputText('');
    const updated = await sendSupportMessageToServer(newMsg);
    setMessages(updated);
    setIsSending(false);
  };

  const quickQuestions = language === 'en' ? [
    'How to accurately calculate carb units for complex meals?',
    'Question regarding PRO subscription activation and renewal',
    'How to customize my blood glucose target range?',
    'Integration with DiabaAI Telegram bot'
  ] : [
    'Как правильно рассчитать ХЕ для сложного блюда?',
    'Вопрос по активации и продлению PRO подписки',
    'Как настроить целевой диапазон сахара?',
    'Интеграция с Telegram-ботом DiabaAI'
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div 
        id="support-chat-modal"
        className="bg-[#0d161d] border border-slate-800 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-teal-950/50 via-slate-900 to-slate-900">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-teal-500/20 text-teal-400 border border-teal-500/30">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-white">{t('support_title')}</h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 font-bold border border-teal-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
                  {language === 'en' ? 'Online 24/7' : 'Онлайн 24/7'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                <span>{t('support_subtitle')}</span>
                {!isIntroActive && (
                  <>
                    <span>•</span>
                    {isEditingName ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={tempEditName}
                          onChange={(e) => setTempEditName(e.target.value)}
                          placeholder={language === 'en' ? "Patient name" : "Имя пациента"}
                          className="px-2 py-0.5 bg-slate-950 border border-teal-500/50 rounded-lg text-xs text-white focus:outline-none"
                          autoFocus
                          onKeyDown={(e) => e.key === 'Enter' && handleSaveEditedName()}
                        />
                        <button
                          type="button"
                          onClick={handleSaveEditedName}
                          className="p-1 rounded-md bg-teal-500 text-slate-950 hover:bg-teal-400 transition"
                          title={language === 'en' ? "Save name" : "Сохранить имя"}
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setTempEditName(profile.name || '');
                          setIsEditingName(true);
                        }}
                        className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 font-medium transition"
                        title={language === 'en' ? "Click to change patient name in settings" : "Нажмите, чтобы изменить имя пациента в настройках"}
                      >
                        <User className="w-3 h-3 text-teal-400" />
                        <span className="truncate max-w-[120px]">{profile.name || (language === 'en' ? 'Patient' : 'Пациент')}</span>
                        <Edit3 className="w-2.5 h-2.5 opacity-70" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Admin Quick Switch & Mass Broadcast Panel (if admin) */}
        {isAdmin && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 space-y-2.5 text-xs text-amber-300">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-bold">
                  {language === 'en' ? 'Administrator' : 'Администратор'}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleToggleClickableLinks}
                  disabled={isUpdatingLinksPolicy}
                  title={
                    clickableLinksEnabled
                      ? (language === 'en' ? 'Disable clickable links in chats' : 'Выключить кликабельные ссылки в чатах')
                      : (language === 'en' ? 'Enable clickable links in chats' : 'Разрешить кликабельные ссылки в чатах')
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1.5 border transition cursor-pointer disabled:opacity-60 ${
                    clickableLinksEnabled
                      ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border-emerald-400/45'
                      : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-slate-600/60'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>
                    {language === 'en'
                      ? (clickableLinksEnabled ? 'Links: ON' : 'Links: OFF')
                      : (clickableLinksEnabled ? 'Ссылки: ВКЛ' : 'Ссылки: ВЫКЛ')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsBroadcastPanelOpen((prev) => !prev);
                    setIsConfirmingBroadcast(false);
                    setBroadcastResult(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1.5 border transition cursor-pointer ${
                    isBroadcastPanelOpen
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border-amber-500/40'
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Broadcast to All' : 'Рассылка всем'}</span>
                </button>
                {onNavigateToAdminChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateToAdminChat();
                    }}
                    className="text-[11px] font-bold underline hover:text-amber-200 flex items-center gap-1 cursor-pointer"
                  >
                    <span>{language === 'en' ? 'All chats' : 'Все диалоги'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {isBroadcastPanelOpen && (
              <div className="p-3 rounded-2xl bg-[#091117]/95 border border-amber-500/35 space-y-2.5 text-left">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-amber-300 flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>Массовая рассылка всем пользователям</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsBroadcastPanelOpen(false)}
                    className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  type="text"
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  placeholder="Заголовок (необязательно, например: Важное обновление)"
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />

                <textarea
                  rows={3}
                  value={broadcastText}
                  onChange={(e) => {
                    setBroadcastText(e.target.value);
                    if (isConfirmingBroadcast) setIsConfirmingBroadcast(false);
                  }}
                  placeholder="Введите сообщение, которое получат ВСЕ пользователи в чате поддержки..."
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 resize-none"
                />

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={broadcastSendPush}
                      onChange={(e) => setBroadcastSendPush(e.target.checked)}
                      className="rounded accent-amber-500"
                    />
                    <Bell className="w-3 h-3 text-amber-400" />
                    <span>Push-уведомление</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={broadcastSendTelegram}
                      onChange={(e) => setBroadcastSendTelegram(e.target.checked)}
                      className="rounded accent-amber-500"
                    />
                    <span>Telegram-бот</span>
                  </label>
                </div>

                {broadcastResult && (
                  <div
                    className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
                      broadcastResult.ok
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                        : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-bold">{broadcastResult.message}</p>
                      {broadcastResult.stats && (
                        <p className="text-[10px] opacity-90">
                          Чат поддержки: всем ({broadcastResult.stats.totalRegisteredUsers}+) • Push: {broadcastResult.stats.pushSent}/{broadcastResult.stats.totalPushSubscribers} • Telegram: {broadcastResult.stats.telegramSent}/{broadcastResult.stats.telegramTotal}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  {isConfirmingBroadcast ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsConfirmingBroadcast(false)}
                        disabled={isSendingBroadcast}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold hover:bg-slate-700 transition cursor-pointer"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        onClick={handleSendMassBroadcast}
                        disabled={isSendingBroadcast || !broadcastText.trim()}
                        className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-xs hover:brightness-110 disabled:opacity-50 transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                        <span>{isSendingBroadcast ? 'Отправка...' : 'Подтвердить рассылку всем'}</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsConfirmingBroadcast(true)}
                      disabled={!broadcastText.trim() || isSendingBroadcast}
                      className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-teal-400 text-slate-950 font-black text-xs hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Разослать всем пользователям</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Main Body: Introduction Screen OR Messages List */}
        {isIntroActive ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 flex flex-col justify-center items-center bg-[#091117]/80 text-center animate-fadeIn space-y-4">
            {(() => {
              const latestBroadcasts = myMessages.filter(
                (m) => m.isBroadcast || m.userId === SUPPORT_BROADCAST_USER_ID
              );
              const latest = latestBroadcasts[latestBroadcasts.length - 1];
              if (!latest) return null;
              return (
                <div className="max-w-md w-full bg-gradient-to-br from-amber-500/15 via-[#111e28] to-teal-500/10 border border-amber-400/45 rounded-2xl p-4 text-left shadow-lg space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
                      <Megaphone className="w-3.5 h-3.5 text-amber-400" />
                      <span>{language === 'en' ? 'Support Announcement' : 'Сообщение от Техподдержки'}</span>
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(latest.timestamp).toLocaleDateString(language === 'en' ? 'en-US' : 'ru-RU', { day: '2-digit', month: '2-digit' })}
                    </span>
                  </div>
                  {latest.broadcastTitle && (
                    <p className="text-xs font-black text-amber-200">{latest.broadcastTitle}</p>
                  )}
                  <p className="text-xs text-slate-100 leading-relaxed whitespace-pre-line break-words">
                    {renderChatMessageWithLinks(latest.text, {
                      enabled: clickableLinksEnabled,
                      isLight: false,
                      isOnAccentBg: false
                    })}
                  </p>
                </div>
              );
            })()}
            <div className="max-w-md w-full bg-[#111e28] border border-teal-500/30 rounded-3xl p-6 shadow-2xl space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-teal-500/20 to-emerald-500/20 text-teal-400 border border-teal-500/30 flex items-center justify-center mx-auto shadow-lg shadow-teal-500/10">
                <Sparkles className="w-7 h-7" />
              </div>

              <div className="space-y-2">
                <span className="text-[10px] uppercase tracking-wider font-extrabold text-teal-400 bg-teal-500/10 px-2.5 py-1 rounded-full border border-teal-500/20">
                  {language === 'en' ? 'Meet Care Support' : 'Знакомство со службой заботы'}
                </span>
                <h3 className="text-lg font-black text-white">
                  {language === 'en' ? 'Hello! What is your name?' : 'Здравствуйте! Как вас зовут?'}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {language === 'en'
                    ? 'Please introduce yourself. We will save your name in settings ("Patient Name") to personalize our assistance.'
                    : 'Пожалуйста, представьтесь. Мы сохраним ваше имя в настройках профиля («Имя пациента»), чтобы обращаться к вам по имени и персонализировать ответы.'}
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSaveIntroName();
                }}
                className="space-y-3 pt-2 text-left"
              >
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1.5 flex items-center justify-between">
                    <span>{language === 'en' ? 'Your name (Patient Name):' : 'Ваше имя (Имя пациента):'}</span>
                    <span className="text-[10px] text-teal-400 font-normal">
                      {language === 'en' ? 'Saved to settings' : 'Запишется в настройки'}
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      autoFocus
                      value={introNameInput}
                      onChange={(e) => setIntroNameInput(e.target.value)}
                      placeholder={language === 'en' ? 'e.g.: Alexander, Helen, John...' : 'Например: Александр, Елена, Иван...'}
                      className="w-full bg-[#091117] border border-slate-700 focus:border-teal-500 rounded-2xl px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none transition shadow-inner"
                    />
                    <User className="w-4 h-4 text-slate-500 absolute right-3.5 top-3.5 pointer-events-none" />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!introNameInput.trim()}
                  className="w-full py-3 px-4 bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 font-black rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-teal-500/25 transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <CheckCheck className="w-4 h-4 stroke-[2.5]" />
                  <span>{language === 'en' ? 'Save name and enter chat' : 'Сохранить имя и войти в чат'}</span>
                </button>
              </form>

              <p className="text-[10px] text-slate-500">
                {language === 'en'
                  ? '🔒 You can always edit the patient name in the Settings tab.'
                  : '🔒 Вы всегда сможете изменить имя пациента в разделе «Настройки».'}
              </p>
            </div>
          </div>
        ) : (
          /* Message Thread List */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 bg-[#091117]/60">
            {myMessages.length === 0 ? (
              <div className="py-8 text-center space-y-3 max-w-sm mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-teal-500/10 text-teal-400 border border-teal-500/20 flex items-center justify-center mx-auto">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-200">
                  {language === 'en'
                    ? `Hello, ${profile.name || 'user'}!`
                    : `Здравствуйте, ${profile.name || 'пользователь'}!`}
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {language === 'en'
                    ? 'Ask any question regarding dose calculation, carb units (BU) or app features. We will reply in this chat.'
                    : 'Задайте любой вопрос по расчету доз, учету ХЕ или работе сервиса. Мы ответим вам в этом чате.'}
                </p>

                {/* Quick Prompt Suggestions */}
                <div className="pt-3 space-y-1.5 text-left">
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-1">
                    {language === 'en' ? 'Frequently Asked Questions:' : 'Популярные вопросы:'}
                  </p>
                  {quickQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSendMessage(undefined, q)}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-teal-500/40 text-xs text-slate-300 hover:text-teal-200 transition active:scale-[0.98]"
                    >
                      💬 {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              myMessages.map((msg) => {
                const isAdminMsg = msg.sender === 'admin';
                const isBroadcastMsg = Boolean(msg.isBroadcast || msg.userId === SUPPORT_BROADCAST_USER_ID);
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col max-w-[88%] ${
                      isAdminMsg ? 'mr-auto items-start' : 'ml-auto items-end'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1 px-1 flex-wrap">
                      <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                        {isBroadcastMsg ? (
                          <>
                            <Megaphone className="w-3 h-3 text-amber-400" />
                            <span className="text-amber-300">
                              {language === 'en' ? 'Official Support Announcement' : 'Рассылка от Техподдержки'}
                            </span>
                          </>
                        ) : isAdminMsg ? (
                          <>
                            <ShieldCheck className="w-3 h-3 text-teal-400" />
                            <span className="text-teal-300">
                              {language === 'en' ? 'DiabaAI Support' : 'Техподдержка DiabaAI'}
                            </span>
                          </>
                        ) : (
                          <>
                            <User className="w-3 h-3 text-slate-400" />
                            <span>{msg.username || profile.name || (language === 'en' ? 'You' : 'Вы')}</span>
                          </>
                        )}
                      </span>
                      <span className="text-[9px] text-slate-500">
                        {new Date(msg.timestamp).toLocaleDateString(language === 'en' ? 'en-US' : 'ru-RU', { day: '2-digit', month: '2-digit' })}{' '}
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div
                      className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed shadow-md whitespace-pre-line break-words ${
                        isBroadcastMsg
                          ? 'bg-gradient-to-br from-amber-500/15 via-slate-800/95 to-teal-500/10 border border-amber-400/45 text-amber-50 rounded-tl-sm'
                          : isAdminMsg
                          ? 'bg-slate-800/90 border border-teal-500/30 text-teal-100 rounded-tl-sm'
                          : 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white rounded-tr-sm font-medium'
                      }`}
                    >
                      {isBroadcastMsg && msg.broadcastTitle && (
                        <div className="font-black text-amber-300 text-xs sm:text-sm mb-1.5">
                          {msg.broadcastTitle}
                        </div>
                      )}
                      {renderChatMessageWithLinks(msg.text, {
                        enabled: clickableLinksEnabled,
                        isLight: false,
                        isOnAccentBg: !isAdminMsg && !isBroadcastMsg
                      })}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Input Form */}
        <form onSubmit={handleSendMessage} className="p-3 sm:p-4 border-t border-slate-800 bg-[#0d161d] flex items-center gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={isIntroActive ? (language === 'en' ? "Enter your name to introduce..." : "Введите ваше имя для знакомства...") : t('support_input_placeholder')}
            className="flex-1 bg-[#091117] border border-slate-700/80 rounded-2xl px-4 py-3 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500 transition"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || isSending}
            title={t('support_btn_send')}
            className="p-3 bg-gradient-to-r from-teal-500 to-emerald-400 text-slate-950 font-bold rounded-2xl hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition active:scale-95 shadow-md shadow-teal-500/20 shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

