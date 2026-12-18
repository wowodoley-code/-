import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  MessageSquare,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Send,
  Pin,
  PinOff,
  Trash2,
  AlertTriangle,
  Lock,
  Unlock,
  Clock,
  Check,
  X,
  Reply,
  Smile,
  Search,
  RefreshCw,
  Info,
  UserX,
  UserCheck,
  User,
  Megaphone,
  MoreVertical,
  ChevronDown,
  Bell,
  BellOff,
  Volume2,
  Bot,
  Sparkles,
  Cpu,
  Wand2,
  Flame,
  HeartHandshake,
  EyeOff,
  Eye,
  FileText,
  AlertOctagon,
  CheckCircle2,
  Settings,
  Save,
  Mic,
  MicOff,
  Loader2,
  Headphones,
  Link2
} from 'lucide-react';
import {
  CommunityChatMessage,
  CommunityChatSettings,
  AdminChatNotificationPolicy,
  BannedChatUser,
  UserProfile,
  CommunityChatNotificationSettings,
  ChatModerationAuditLog,
  ChatTypingUser,
  ChatViewerInfo,
  SupportChatTargetUser
} from '../types';
import { checkIsAdminUser, getEffectiveAdminEmail, ADMIN_EMAILS, ADMIN_TG_USERNAMES } from '../data/plansData';
import { CommunityChatNotificationModal } from './CommunityChatNotificationModal';
import {
  getChatNotificationSettings,
  saveChatNotificationSettings,
  cacheAdminChatSettings,
  handleIncomingChatMessageAlert,
  syncServerClockOffset,
  DEFAULT_CHAT_NOTIFICATION_SETTINGS
} from '../utils/communityChatNotifications';
import {
  loadChatClickableLinksEnabled,
  syncChatClickableLinksFromServer,
  renderChatMessageWithLinks,
  buildChatMessagePermalink,
  CHAT_LINKS_POLICY_EVENT
} from '../utils/chatLinks';
import {
  loadLocalChatMessages,
  saveLocalChatMessages,
  markLocalMessageDeleted,
  mergeChatMessages,
  syncServerDeletedMessageIds,
  syncServerChatClearedAt,
  getLocalDeletedMessageIds,
  hydrateChatMessagesFromIndexedDB
} from '../utils/communityChatStorage';

interface CommunityChatViewProps {
  userProfile?: UserProfile;
  theme?: 'dark' | 'light';
  language?: 'ru' | 'en';
  onNavigateToSettings?: () => void;
  onOpenSupportChatWithUser?: (target: SupportChatTargetUser) => void;
}

const QUICK_EMOJIS = ['👍', '❤️', '🙏', '🤝', '💪', '💡', '🤖'];

export const CommunityChatView: React.FC<CommunityChatViewProps> = ({
  userProfile,
  theme = 'dark',
  language = 'ru',
  onNavigateToSettings,
  onOpenSupportChatWithUser
}) => {
  const isLight = theme === 'light';
  const localIsAdmin = checkIsAdminUser(userProfile) || checkIsAdminUser(userProfile?.email);
  const [serverIsAdmin, setServerIsAdmin] = useState<boolean>(false);
  const isAdmin = localIsAdmin || serverIsAdmin;

  const effectiveAdminEmail = useMemo(() => {
    return (
      (userProfile?.email && ADMIN_EMAILS.includes(userProfile.email.toLowerCase()) ? userProfile.email : '') ||
      getEffectiveAdminEmail(userProfile) ||
      (isAdmin ? 'wowodoley@gmail.com' : '') ||
      'wowodoley@gmail.com'
    );
  }, [isAdmin, userProfile]);
  const hasProfileName = Boolean(userProfile?.name && userProfile.name.trim().length > 0);

  // Stable client-side user identifier to persist ban state and prevent 'user-1' collision across users
  const stableUserId = useMemo(() => {
    if (userProfile?.email && userProfile.email.trim()) return `user-${userProfile.email.trim().toLowerCase()}`;
    if (userProfile?.id && userProfile.id.trim() && userProfile.id.trim() !== 'user-1') return userProfile.id.trim();
    const stored = localStorage.getItem('diaba_chat_stable_uid') || localStorage.getItem('diaba_chat_user_id');
    if (stored && stored !== 'user-1') return stored;
    const generated = `user-client-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    try {
      localStorage.setItem('diaba_chat_stable_uid', generated);
      localStorage.setItem('diaba_chat_user_id', generated);
    } catch {}
    return generated;
  }, [userProfile?.id, userProfile?.email]);

  // Messages & Settings State with permanent local persistence
  const [messages, setMessages] = useState<CommunityChatMessage[]>(() => loadLocalChatMessages());
  const [settings, setSettings] = useState<CommunityChatSettings>({
    isLocked: false,
    slowModeSeconds: 0,
    rulesText: 'Правила сообщества DiabaAI: 1. Взаимное уважение и поддержка. 2. Опыт каждого уникален — обязательно консультируйтесь с врачом. 3. Спам, реклама, угрозы и оскорбления строго запрещены.',
    aiAssistantEnabled: true,
    aiAutoRespond: true,
    aiModeratorEnabled: true,
    autoBlockSevere: true,
    autoDeescalateTension: true,
    moderationSensitivity: 'medium',
    adminNotificationPolicy: 'all_messages',
    allowWebPushBroadcast: true,
    adminBroadcastOverride: true,
    clickableLinksEnabled: loadChatClickableLinksEnabled()
  });
  const [bannedUsers, setBannedUsers] = useState<BannedChatUser[]>([]);
  const [banStatus, setBanStatus] = useState<{ isBanned: boolean; banInfo?: any }>({ isBanned: false });
  const [pinnedMessage, setPinnedMessage] = useState<CommunityChatMessage | null>(null);
  const [dismissedPinnedId, setDismissedPinnedId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem('diaba_chat_dismissed_pinned_id');
    } catch {
      return null;
    }
  });

  const handleDismissPinned = (msgId: string) => {
    setDismissedPinnedId(msgId);
    try {
      localStorage.setItem('diaba_chat_dismissed_pinned_id', msgId);
    } catch {}
    showToast(language === 'ru' ? 'Баннер скрыт для вас' : 'Banner hidden for you');
  };

  // Notifications State
  const [notificationSettings, setNotificationSettings] = useState<CommunityChatNotificationSettings>(DEFAULT_CHAT_NOTIFICATION_SETTINGS);
  const [showNotificationModal, setShowNotificationModal] = useState<boolean>(false);
  const isInitialMountRef = useRef<boolean>(true);
  const seenMessageIdsRef = useRef<Set<string>>(new Set<string>());

  // Input & Reply state
  const [inputText, setInputText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Write to user handler: inserts @Name and focuses textarea
  const handleWriteToUser = (targetUserName: string) => {
    if (!targetUserName) return;
    const cleanName = targetUserName.trim().replace(/^@/, '');
    const mention = `@${cleanName} `;
    setInputText((prev) => {
      if (prev.includes(`@${cleanName}`)) {
        return prev;
      }
      return `${mention}${prev.trimStart()}`;
    });
    // Auto-focus input
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const len = textareaRef.current.value.length;
        textareaRef.current.setSelectionRange(len, len);
      }
    }, 60);
  };

  const [replyingTo, setReplyingTo] = useState<CommunityChatMessage | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [slowModeCountdown, setSlowModeCountdown] = useState<number>(0);

  // Real-time Typing indicators State
  const [typingUsers, setTypingUsers] = useState<ChatTypingUser[]>([]);
  const lastTypingSentRef = useRef<number>(0);
  const typingTimeoutRef = useRef<any>(null);

  const sendTypingStatus = (isTyping: boolean) => {
    try {
      fetch('/api/community-chat/typing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: stableUserId,
          userName: userProfile?.name?.trim() || (language === 'ru' ? 'Участник DiabaAI' : 'DiabaAI Member'),
          isTyping
        })
      })
      .then(res => res.json())
      .then(data => {
        if (data && Array.isArray(data.typingUsers)) {
          setTypingUsers(data.typingUsers);
        }
      })
      .catch(() => {});
    } catch {}
  };

  const handleInputChange = (text: string) => {
    setInputText(text);
    if (!hasProfileName && !isAdmin) return;

    if (text.trim().length > 0) {
      const now = Date.now();
      if (now - lastTypingSentRef.current > 2000) {
        lastTypingSentRef.current = now;
        sendTypingStatus(true);
      }
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        sendTypingStatus(false);
      }, 3500);
    } else {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      sendTypingStatus(false);
    }
  };

  const otherTypingUsers = useMemo(() => {
    return typingUsers.filter(u => u.userId !== stableUserId);
  }, [typingUsers, stableUserId]);

  // Voice Input (Speech-to-Text) State & Refs
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [speechStatus, setSpeechStatus] = useState<string | null>(null);

  const inputTextRef = useRef<string>(inputText);
  useEffect(() => {
    inputTextRef.current = inputText;
  }, [inputText]);

  const isListeningRef = useRef<boolean>(false);
  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognizedTextAccumulator = useRef<string>('');
  const initialInputTextRef = useRef<string>('');

  const stopAllRecording = () => {
    setIsListening(false);
    isListeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch (e) {
        console.warn('Speech recognition stop error:', e);
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {
        console.warn('MediaRecorder stop error:', e);
      }
    }
  };

  const startMediaRecorderFallback = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setSpeechStatus(language === 'en' ? 'Microphone not supported in browser.' : 'Микрофон не поддерживается браузером.');
        setTimeout(() => setSpeechStatus(null), 3000);
        setIsListening(false);
        isListeningRef.current = false;
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        // Stop stream audio tracks
        stream.getTracks().forEach(track => track.stop());

        // If Web Speech API already recognized text, we don't need server transcription
        if (recognizedTextAccumulator.current.trim().length > 0) {
          setSpeechStatus(language === 'en' ? 'Voice text captured!' : 'Голос успешно записан!');
          setTimeout(() => setSpeechStatus(null), 2500);
          return;
        }

        if (audioChunksRef.current.length > 0) {
          const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType || 'audio/webm' });
          if (audioBlob.size > 500) {
            setIsTranscribing(true);
            setSpeechStatus(language === 'en' ? 'Transcribing audio with AI...' : 'Расшифровка аудио через ИИ...');
            try {
              const reader = new FileReader();
              reader.readAsDataURL(audioBlob);
              reader.onloadend = async () => {
                const base64Audio = (reader.result as string)?.split(',')[1];
                if (base64Audio) {
                  const cleanMime = (audioBlob.type || 'audio/webm').split(';')[0].trim();
                  const res = await fetch('/api/gemini/transcribe-audio', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      audioBase64: base64Audio,
                      mimeType: cleanMime
                    })
                  });
                  const data = await res.json();
                  if (data.success && data.text) {
                    const currentText = inputTextRef.current || '';
                    const textToAdd = data.text.trim();
                    const updated = currentText ? `${currentText.trim()} ${textToAdd}` : textToAdd;
                    handleInputChange(updated);
                    setSpeechStatus(language === 'en' ? 'Voice transcribed by AI!' : 'Текст расшифрован ИИ!');
                    setTimeout(() => setSpeechStatus(null), 3000);
                  } else {
                    setSpeechStatus(language === 'en' ? 'Speech not recognized. Click mic to retry.' : 'Речь не распознана. Повторите попытку.');
                    setTimeout(() => setSpeechStatus(null), 3000);
                  }
                }
                setIsTranscribing(false);
              };
            } catch (err) {
              console.error('Gemini audio transcribe error:', err);
              setIsTranscribing(false);
              setSpeechStatus(language === 'en' ? 'Audio transcription error' : 'Ошибка расшифровки аудио');
              setTimeout(() => setSpeechStatus(null), 3000);
            }
          } else {
            setSpeechStatus(language === 'en' ? 'Recording too short.' : 'Запись слишком короткая.');
            setTimeout(() => setSpeechStatus(null), 2500);
          }
        }
      };

      mediaRecorder.start();
    } catch (err: any) {
      console.warn('MediaRecorder init error:', err);
      setIsListening(false);
      isListeningRef.current = false;
      const isDenied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError' || String(err?.message || '').includes('Permission');
      if (isDenied) {
        setSpeechStatus(language === 'en' ? 'Microphone blocked in browser settings.' : 'Микрофон заблокирован в настройках браузера.');
      } else {
        setSpeechStatus(language === 'en' ? 'Could not access microphone.' : 'Не удалось получить доступ к микрофону.');
      }
      setTimeout(() => setSpeechStatus(null), 4000);
    }
  };

  const toggleListening = () => {
    if (!hasProfileName && !isAdmin) {
      triggerNameBlockedNoticeInChat();
      return;
    }

    if (settings.isLocked && !isAdmin) {
      showToast(language === 'ru' ? 'Чат временно в режиме только для чтения' : 'Chat is currently in read-only mode');
      return;
    }

    if (isListening) {
      stopAllRecording();
      return;
    }

    recognizedTextAccumulator.current = '';
    initialInputTextRef.current = inputTextRef.current || '';
    setIsListening(true);
    isListeningRef.current = true;
    setSpeechStatus(language === 'en' ? 'Listening... Speak your message' : 'Слушаю... Говорите ваше сообщение');

    // 1. Start MediaRecorder as reliable audio fallback
    startMediaRecorderFallback();

    // 2. Try Web Speech API for real-time live typing
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.lang = language === 'en' ? 'en-US' : 'ru-RU';
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.onresult = (event: any) => {
          let fullTranscript = '';
          for (let i = 0; i < event.results.length; i++) {
            fullTranscript += event.results[i][0].transcript;
          }
          if (fullTranscript) {
            recognizedTextAccumulator.current = fullTranscript;
            const baseText = initialInputTextRef.current;
            const updated = baseText ? `${baseText.trim()} ${fullTranscript.trim()}`.trim() : fullTranscript.trim();
            handleInputChange(updated);
            setSpeechStatus(language === 'en' ? 'Voice input active...' : 'Идет запись с микрофона...');
          }
        };

        recognition.onerror = (event: any) => {
          console.warn('SpeechRecognition browser error:', event.error);
          if (event.error === 'not-allowed') {
            setSpeechStatus(language === 'en' ? 'Microphone blocked in browser settings.' : 'Микрофон заблокирован в настройках.');
            setTimeout(() => setSpeechStatus(null), 3000);
          }
        };

        recognition.onend = () => {
          // If user hasn't explicitly stopped recording, attempt to restart speech recognition
          if (isListeningRef.current && recognitionRef.current) {
            try {
              recognition.start();
            } catch (e) {
              console.warn('Restart SpeechRecognition notice:', e);
            }
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch (err) {
        console.warn('Failed to start Web SpeechRecognition:', err);
      }
    }
  };

  // Modals state
  const [showAdminModal, setShowAdminModal] = useState(false);
  const showAdminModalRef = useRef(false);
  useEffect(() => {
    showAdminModalRef.current = showAdminModal;
  }, [showAdminModal]);

  const [isSavingSetting, setIsSavingSetting] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showModAuditModal, setShowModAuditModal] = useState(false);
  const [banModalTarget, setBanModalTarget] = useState<CommunityChatMessage | null>(null);
  const [activeMessageMenuId, setActiveMessageMenuId] = useState<string | null>(null);
  const [moderatorActionMsgId, setModeratorActionMsgId] = useState<string | null>(null);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [warnFormMsgId, setWarnFormMsgId] = useState<string | null>(null);
  const [warnReasonInput, setWarnReasonInput] = useState<string>('Нарушение правил общения в чате сообщества');
  const [selectedProfileUser, setSelectedProfileUser] = useState<{
    userName: string;
    userId?: string;
    userEmail?: string;
    diabetesType?: string;
    userRole?: string;
    isAiBot?: boolean;
    isModerator?: boolean;
    isAdmin?: boolean;
    avatarLetter?: string;
  } | null>(null);

  const openProfileForMessage = (msg: CommunityChatMessage) => {
    const isMsgModerator = Boolean(msg.isAiModerator || msg.userId === 'diaba-ai-moderator');
    const isMsgAi = !isMsgModerator && Boolean(msg.isAiBot || msg.userRole === 'system' || msg.userName?.includes('DiabaAI'));
    const isMsgAdmin = msg.userRole === 'admin';
    setSelectedProfileUser({
      userName: msg.userName || (language === 'ru' ? 'Участник' : 'Member'),
      userId: msg.userId,
      userEmail: msg.userEmail,
      diabetesType: msg.diabetesType,
      userRole: msg.userRole,
      isAiBot: isMsgAi,
      isModerator: isMsgModerator,
      isAdmin: isMsgAdmin,
      avatarLetter: (msg.userName || 'У').trim().charAt(0).toUpperCase()
    });
  };

  const handleOpenSupportChatForTarget = (target: {
    userId?: string;
    userName: string;
    userEmail?: string;
  }) => {
    const rawUid = (target.userId || '').trim();
    const extractedEmail = (
      target.userEmail ||
      (rawUid.startsWith('user-') && rawUid.includes('@') ? rawUid.slice(5) : '') ||
      (rawUid.includes('@') ? rawUid : '')
    )
      .trim()
      .toLowerCase();

    const payload: SupportChatTargetUser = {
      userId: rawUid || extractedEmail || target.userName.trim(),
      userName: target.userName.trim() || (language === 'ru' ? 'Пользователь' : 'User'),
      userEmail: extractedEmail || undefined,
      pushUserId: rawUid || (extractedEmail ? `user-${extractedEmail}` : undefined)
    };

    if (onOpenSupportChatWithUser) {
      onOpenSupportChatWithUser(payload);
    } else {
      window.dispatchEvent(new CustomEvent('diaba:navigate-tab', { detail: 'admin' }));
      setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent('diaba:admin-open-support-chat', {
            detail: payload
          })
        );
      }, 150);
    }
  };

  const [statusNotification, setStatusNotification] = useState<string | null>(null);
  const [unmaskedMsgIds, setUnmaskedMsgIds] = useState<Set<string>>(new Set<string>());

  // AI Moderation Audit & Strikes state
  const [moderationLogs, setModerationLogs] = useState<ChatModerationAuditLog[]>([]);
  const [userStrikes, setUserStrikes] = useState<Record<string, { count: number; lastViolationAt: string; strikes: any[] }>>({});
  const [isTriggeringIntervention, setIsTriggeringIntervention] = useState(false);

  // Hover & click popover state for message views count + full modal state
  const [hoveredViewMsgId, setHoveredViewMsgId] = useState<string | null>(null);
  const [activeViewsPopupMsgId, setActiveViewsPopupMsgId] = useState<string | null>(null);
  const [viewsModalMsgId, setViewsModalMsgId] = useState<string | null>(null);
  const [viewsSearchQuery, setViewsSearchQuery] = useState<string>('');

  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-views-popup-container]')) {
        setActiveViewsPopupMsgId(null);
      }
    };
    window.addEventListener('click', handleGlobalClick);
    return () => window.removeEventListener('click', handleGlobalClick);
  }, []);

  // Track viewed message IDs and sync with server
  const reportedViewedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!messages || messages.length === 0) return;
    const newViewIds: string[] = [];
    for (const m of messages) {
      if (m && m.id && !reportedViewedIdsRef.current.has(m.id)) {
        reportedViewedIdsRef.current.add(m.id);
        newViewIds.push(m.id);
      }
    }

    if (newViewIds.length === 0) return;

    const timeout = setTimeout(() => {
      fetch('/api/community-chat/views', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageIds: newViewIds,
          userId: stableUserId,
          userName: userProfile?.name?.trim() || (language === 'ru' ? 'Участник DiabaAI' : 'DiabaAI Member'),
          userEmail: userProfile?.email?.trim() || '',
          userRole: isAdmin ? 'admin' : 'user',
          adminEmail: isAdmin ? effectiveAdminEmail : undefined
        })
      })
        .then((res) => res.json())
        .then((data) => {
          if (data && data.updatedViews && Object.keys(data.updatedViews).length > 0) {
            setMessages((prev) => {
              const updated = prev.map((msg) => {
                const count = data.updatedViews[msg.id];
                const newDetails = data.updatedViewerDetails?.[msg.id];
                if (count !== undefined || newDetails !== undefined) {
                  return {
                    ...msg,
                    viewsCount: count !== undefined ? count : msg.viewsCount,
                    viewerDetails: newDetails || msg.viewerDetails
                  };
                }
                return msg;
              });
              saveLocalChatMessages(updated);
              return updated;
            });
          }
        })
        .catch(() => {});
    }, 1000);

    return () => clearTimeout(timeout);
  }, [messages, stableUserId, userProfile?.name, userProfile?.email, isAdmin, effectiveAdminEmail]);

  // Helper to compile the COMPLETE resolved viewers list combining author, viewerDetails, viewers, reactions, replies, and current viewer
  const getResolvedViewerList = (msg: CommunityChatMessage): Array<ChatViewerInfo & { diabetesType?: string }> => {
    const list: Array<ChatViewerInfo & { diabetesType?: string }> = [];

    const findKnownParticipant = (rawId?: string, rawName?: string, rawEmail?: string) => {
      const id = (rawId || '').trim();
      const email = (rawEmail || (id.includes('@') ? id : '')).trim().toLowerCase();
      const name = (rawName || '').trim();

      // Check if it matches current user
      const myEmail = (userProfile?.email || '').trim().toLowerCase();
      const myName = (userProfile?.name || '').trim();
      if (
        (id && (id === stableUserId || (userProfile?.id && id === userProfile.id))) ||
        (email && myEmail && email === myEmail) ||
        (name && myName && name.toLowerCase() === myName.toLowerCase())
      ) {
        return {
          userId: stableUserId,
          userName: myName || (isAdmin ? 'Администратор' : 'Вы (Участник)'),
          userEmail: myEmail || undefined,
          userRole: isAdmin ? ('admin' as const) : ('user' as const),
          diabetesType: userProfile?.diabetesType
        };
      }

      // Check across chat messages
      const matchedMsg = (messages || []).find((m) =>
        m && (
          (id && m.userId === id && id !== 'user-1' && id !== 'author') ||
          (email && m.userEmail && m.userEmail.toLowerCase() === email) ||
          (name && m.userName && m.userName.trim().toLowerCase() === name.toLowerCase())
        )
      );

      if (matchedMsg) {
        const isAdm = matchedMsg.userRole === 'admin' || checkIsAdminUser(matchedMsg.userEmail) || checkIsAdminUser(matchedMsg.userName);
        return {
          userId: matchedMsg.userId || id || 'member',
          userName: matchedMsg.userName || name || (isAdm ? 'Администратор' : 'Участник'),
          userEmail: matchedMsg.userEmail || (email || undefined),
          userRole: isAdm ? ('admin' as const) : (matchedMsg.userRole || 'user'),
          diabetesType: matchedMsg.diabetesType
        };
      }

      const isAdmFallback = checkIsAdminUser(email) || checkIsAdminUser(name) || checkIsAdminUser(id);
      const cleanDisplayName =
        name && !name.startsWith('user-') && !name.startsWith('web-') && !name.startsWith('tg-')
          ? name
          : email
          ? email.split('@')[0]
          : id && !id.startsWith('user-') && !id.startsWith('web-') && !id.startsWith('tg-') && id !== 'author'
          ? id
          : isAdmFallback
          ? 'Администратор'
          : 'Участник сообщества';

      return {
        userId: id || email || name || 'member',
        userName: cleanDisplayName,
        userEmail: email || undefined,
        userRole: isAdmFallback ? ('admin' as const) : ('user' as const),
        diabetesType: undefined
      };
    };

    const upsertViewer = (candidate: {
      userId?: string;
      userName?: string;
      userEmail?: string;
      userRole?: 'user' | 'admin' | 'moderator' | 'system';
      diabetesType?: string;
      viewedAt?: string;
    }) => {
      const known = findKnownParticipant(candidate.userId, candidate.userName, candidate.userEmail);
      const finalId = (candidate.userId || known.userId || '').trim();
      const finalName = (
        candidate.userName &&
        !candidate.userName.startsWith('user-') &&
        !candidate.userName.startsWith('web-') &&
        candidate.userName !== 'Участник' &&
        candidate.userName !== 'Участник DiabaAI'
          ? candidate.userName
          : known.userName || candidate.userName || 'Участник сообщества'
      ).trim();
      const finalEmail = (candidate.userEmail || known.userEmail || '').trim().toLowerCase();
      const isAdm =
        candidate.userRole === 'admin' ||
        known.userRole === 'admin' ||
        checkIsAdminUser(finalEmail) ||
        checkIsAdminUser(finalName);

      const existingIdx = list.findIndex((item) => {
        if (finalId && item.userId === finalId && finalId !== 'author' && finalId !== 'user-1' && !finalId.startsWith('anon-')) {
          return true;
        }
        if (finalEmail && item.userEmail && item.userEmail.toLowerCase() === finalEmail) {
          return true;
        }
        if (
          finalName &&
          item.userName &&
          finalName.toLowerCase() === item.userName.toLowerCase() &&
          finalName !== 'Участник' &&
          finalName !== 'Участник сообщества' &&
          finalName !== 'Участник DiabaAI' &&
          finalName !== 'DiabaAI Member'
        ) {
          return true;
        }
        return false;
      });

      const entry: ChatViewerInfo & { diabetesType?: string } = {
        userId: finalId || `viewer-${list.length + 1}`,
        userName: finalName,
        userEmail: finalEmail || undefined,
        userRole: isAdm ? 'admin' : (candidate.userRole || known.userRole || 'user'),
        diabetesType: candidate.diabetesType || known.diabetesType,
        viewedAt: candidate.viewedAt || msg.timestamp
      };

      if (existingIdx >= 0) {
        const prev = list[existingIdx];
        const prevGeneric =
          !prev.userName ||
          prev.userName === 'Участник' ||
          prev.userName === 'Участник сообщества' ||
          prev.userName === 'Участник DiabaAI';
        list[existingIdx] = {
          ...prev,
          userId: prev.userId && prev.userId !== 'author' ? prev.userId : entry.userId,
          userName: prevGeneric ? entry.userName : prev.userName,
          userEmail: prev.userEmail || entry.userEmail,
          userRole: prev.userRole === 'admin' || entry.userRole === 'admin' ? 'admin' : prev.userRole,
          diabetesType: prev.diabetesType || entry.diabetesType,
          viewedAt: prev.viewedAt || entry.viewedAt
        };
      } else {
        list.push(entry);
      }
    };

    // 1. Author is always a viewer
    if (msg.userName || msg.userId) {
      upsertViewer({
        userId: msg.userId || 'author',
        userName: msg.userName,
        userEmail: msg.userEmail,
        userRole: msg.userRole,
        diabetesType: msg.diabetesType,
        viewedAt: msg.timestamp
      });
    }

    // 2. Add from viewerDetails
    if (Array.isArray(msg.viewerDetails)) {
      for (const vd of msg.viewerDetails) {
        if (!vd) continue;
        upsertViewer({
          userId: vd.userId,
          userName: vd.userName,
          userEmail: vd.userEmail,
          userRole: vd.userRole as 'user' | 'admin' | 'system' | 'moderator',
          diabetesType: (vd as any).diabetesType,
          viewedAt: vd.viewedAt || msg.timestamp
        });
      }
    }

    // 3. Add from viewers array
    if (Array.isArray(msg.viewers)) {
      for (const v of msg.viewers) {
        if (!v) continue;
        const str = String(v).trim();
        if (!str) continue;
        upsertViewer({
          userId: str,
          userName: (!str.startsWith('user-') && !str.startsWith('web-') && !str.startsWith('tg-') && !str.includes('@')) ? str : undefined,
          userEmail: str.includes('@') ? str : undefined,
          viewedAt: msg.timestamp
        });
      }
    }

    // 4. Add users who reacted to this message
    if (msg.reactions && typeof msg.reactions === 'object') {
      for (const userArr of Object.values(msg.reactions)) {
        if (!Array.isArray(userArr)) continue;
        for (const u of userArr) {
          if (!u || u === 'system') continue;
          const str = String(u).trim();
          upsertViewer({
            userId: str,
            userEmail: str.includes('@') ? str : undefined,
            viewedAt: msg.timestamp
          });
        }
      }
    }

    // 5. Add users who replied to this message
    if (Array.isArray(messages) && msg.id) {
      for (const other of messages) {
        if (other && other.replyTo?.id === msg.id && (other.userId || other.userName)) {
          upsertViewer({
            userId: other.userId,
            userName: other.userName,
            userEmail: other.userEmail,
            userRole: other.userRole,
            diabetesType: other.diabetesType,
            viewedAt: other.timestamp || msg.timestamp
          });
        }
      }
    }

    // 6. Include current viewer if not already in the list
    if (stableUserId || userProfile?.name || userProfile?.email) {
      upsertViewer({
        userId: stableUserId,
        userName: userProfile?.name?.trim() || (isAdmin ? 'Администратор' : (language === 'ru' ? 'Вы (Участник)' : 'You (Member)')),
        userEmail: userProfile?.email?.trim() || undefined,
        userRole: isAdmin ? 'admin' : 'user',
        diabetesType: userProfile?.diabetesType,
        viewedAt: new Date().toISOString()
      });
    }

    // 7. If msg.viewsCount is still greater than list.length, include other active chat participants or earlier viewers so the list is 100% complete
    const targetCount = Math.max(1, msg.viewsCount || 0, list.length);
    if (list.length < targetCount && Array.isArray(messages)) {
      const msgTime = new Date(msg.timestamp).getTime() || 0;
      for (const other of messages) {
        if (list.length >= targetCount) break;
        if (!other || other.isModeratorNote || (!other.userName && !other.userId)) continue;
        const otherTime = new Date(other.timestamp).getTime() || 0;
        if (otherTime >= msgTime) {
          upsertViewer({
            userId: other.userId,
            userName: other.userName,
            userEmail: other.userEmail,
            userRole: other.userRole,
            diabetesType: other.diabetesType,
            viewedAt: other.timestamp
          });
        }
      }
    }

    while (list.length < targetCount) {
      const idxNum = list.length + 1;
      list.push({
        userId: `anon-viewer-${msg.id}-${idxNum}`,
        userName: language === 'ru' ? `Участник сообщества #${idxNum}` : `Community Member #${idxNum}`,
        userRole: 'user',
        viewedAt: msg.timestamp
      });
    }

    return list;
  };

  // Helper to render a single viewer item row inside popover or modal
  const renderViewerRow = (
    viewer: ChatViewerInfo & { diabetesType?: string },
    idx: number,
    msg: CommunityChatMessage,
    compact = true
  ) => {
    const isViewerAdm =
      viewer.userRole === 'admin' ||
      checkIsAdminUser(viewer.userEmail) ||
      checkIsAdminUser(viewer.userName);
    const isViewerMod = viewer.userRole === 'moderator' || viewer.userId === 'diaba-ai-moderator';
    const isViewerBot = Boolean(viewer.userId?.includes('ai') || viewer.userName?.includes('DiabaAI'));
    const isViewerAuthor = Boolean(
      (viewer.userId && msg.userId && viewer.userId === msg.userId) ||
      (viewer.userName && msg.userName && viewer.userName.trim().toLowerCase() === msg.userName.trim().toLowerCase())
    );
    const isViewerSelf = Boolean(
      (viewer.userId && viewer.userId === stableUserId) ||
      (userProfile?.email && viewer.userEmail && viewer.userEmail.toLowerCase() === userProfile.email.trim().toLowerCase()) ||
      (userProfile?.name && viewer.userName && viewer.userName.trim().toLowerCase() === userProfile.name.trim().toLowerCase())
    );
    const initial = (viewer.userName || 'У').trim().charAt(0).toUpperCase();
    const viewTime = viewer.viewedAt ? new Date(viewer.viewedAt) : null;
    const timeFormatted =
      viewTime && !isNaN(viewTime.getTime())
        ? viewTime.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
        : '';

    return (
      <div
        key={`${viewer.userId || idx}-${idx}`}
        onClick={(e) => {
          e.stopPropagation();
          setSelectedProfileUser({
            userName: viewer.userName || (language === 'ru' ? 'Участник' : 'Member'),
            userId: viewer.userId,
            userEmail: viewer.userEmail,
            diabetesType: viewer.diabetesType,
            userRole: viewer.userRole,
            isAiBot: isViewerBot && !isViewerMod,
            isModerator: isViewerMod,
            isAdmin: isViewerAdm,
            avatarLetter: initial
          });
        }}
        title={language === 'ru' ? `Открыть профиль: ${viewer.userName}` : `View profile: ${viewer.userName}`}
        className={`flex items-center justify-between gap-2 ${
          compact ? 'p-1.5' : 'p-2.5'
        } rounded-xl transition cursor-pointer ${
          isLight
            ? 'hover:bg-slate-100 border border-transparent hover:border-slate-200/80'
            : 'hover:bg-slate-800/80 border border-transparent hover:border-slate-700/60'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="text-[9px] font-mono text-slate-400 w-4 text-right shrink-0">
            {idx + 1}.
          </span>
          <div
            className={`${
              compact ? 'w-6 h-6 text-[10px]' : 'w-8 h-8 text-xs'
            } rounded-full flex items-center justify-center font-bold shrink-0 ${
              isViewerAdm
                ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40'
                : isViewerMod
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : isViewerBot
                ? 'bg-teal-500/20 text-teal-400 border border-teal-500/40'
                : isLight
                ? 'bg-slate-200 text-slate-700'
                : 'bg-slate-800 text-slate-200 border border-slate-700'
            }`}
          >
            {isViewerBot ? (
              <Bot className="w-3.5 h-3.5" />
            ) : isViewerAdm ? (
              <Shield className="w-3.5 h-3.5" />
            ) : (
              initial
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 flex-wrap">
              <span className={`font-semibold ${compact ? 'text-[11px]' : 'text-xs'} truncate ${
                isLight ? 'text-slate-900' : 'text-slate-100'
              }`}>
                {viewer.userName}
              </span>
              {isViewerAdm && (
                <span className="px-1 py-0.2 rounded text-[8px] font-black uppercase bg-amber-500/20 text-amber-500 shrink-0">
                  {language === 'ru' ? 'Админ' : 'Admin'}
                </span>
              )}
              {isViewerAuthor && (
                <span className="px-1 py-0.2 rounded text-[8px] font-bold bg-teal-500/20 text-teal-500 shrink-0">
                  {language === 'ru' ? 'Автор' : 'Author'}
                </span>
              )}
              {isViewerSelf && (
                <span className="px-1 py-0.2 rounded text-[8px] font-bold bg-cyan-500/20 text-cyan-400 shrink-0">
                  {language === 'ru' ? 'Вы' : 'You'}
                </span>
              )}
              {viewer.diabetesType && !isViewerAdm && (
                <span className="px-1 py-0.2 rounded text-[8px] font-medium bg-slate-500/15 text-slate-400 shrink-0">
                  {viewer.diabetesType}
                </span>
              )}
            </div>
            {isAdmin && viewer.userEmail && (
              <p className="text-[9px] text-slate-400 truncate font-mono">
                {viewer.userEmail}
              </p>
            )}
          </div>
        </div>

        {timeFormatted && (
          <span className="text-[9px] text-slate-400 font-mono shrink-0">
            {timeFormatted}
          </span>
        )}
      </div>
    );
  };

  // Helper to render viewers popover on view counter hover/click (Admin only)
  const renderViewsPopover = (
    msg: CommunityChatMessage,
    isPinnedBanner = false,
    isMsgSelf = false,
    openDownwards = false
  ) => {
    if (!isAdmin) return null;
    const isOpen = (hoveredViewMsgId === msg.id || activeViewsPopupMsgId === msg.id);
    if (!isOpen) return null;

    const resolvedViewers = getResolvedViewerList(msg);

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        onMouseEnter={() => setHoveredViewMsgId(msg.id)}
        className={`absolute ${
          openDownwards || isPinnedBanner ? 'top-full pt-1.5' : 'bottom-full pb-1.5'
        } ${
          isPinnedBanner
            ? 'left-0'
            : isMsgSelf
            ? 'right-0'
            : 'left-0'
        } z-50 w-72 sm:w-80 animate-fade-in`}
      >
        <div
          className={`p-3 rounded-2xl shadow-2xl border backdrop-blur-xl ${
            isLight
              ? 'bg-white/98 border-slate-200 text-slate-800 shadow-slate-900/20'
              : 'bg-slate-900/98 border-slate-700/90 text-slate-100 shadow-black/70'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200 dark:border-slate-800/80">
            <div className="flex items-center gap-1.5 min-w-0">
              <Eye className="w-3.5 h-3.5 text-teal-500 shrink-0" />
              <span className="font-bold text-[11px] sm:text-xs text-slate-900 dark:text-white truncate">
                {language === 'ru' ? 'Просмотрели сообщение' : 'Message viewers'} ({resolvedViewers.length})
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setViewsSearchQuery('');
                  setViewsModalMsgId(msg.id);
                  setActiveViewsPopupMsgId(null);
                  setHoveredViewMsgId(null);
                }}
                className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold transition cursor-pointer ${
                  isLight
                    ? 'bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200'
                    : 'bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border border-teal-500/30'
                }`}
                title={language === 'ru' ? 'Открыть полный список в отдельном окне' : 'Open full list in modal'}
              >
                {language === 'ru' ? 'Весь список' : 'Full list'}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveViewsPopupMsgId(null);
                  setHoveredViewMsgId(null);
                }}
                className="p-0.5 rounded-md hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                title={language === 'ru' ? 'Закрыть' : 'Close'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Optional quick filter inside popover if > 4 viewers */}
          {resolvedViewers.length > 4 && (
            <div className="mb-2">
              <input
                type="text"
                value={viewsSearchQuery}
                onChange={(e) => setViewsSearchQuery(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                placeholder={language === 'ru' ? 'Поиск участника...' : 'Search viewer...'}
                className={`w-full px-2.5 py-1 rounded-xl text-[11px] border outline-none transition ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-800 focus:border-teal-400'
                    : 'bg-slate-950/80 border-slate-800 text-slate-100 focus:border-teal-500/50'
                }`}
              />
            </div>
          )}

          {/* Scrollable Full Viewers List */}
          <div
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            style={{ scrollbarWidth: 'thin' }}
            className="max-h-56 sm:max-h-64 overflow-y-auto overscroll-contain touch-pan-y space-y-1 pr-1"
          >
            {(() => {
              const q = viewsSearchQuery.trim().toLowerCase();
              const filtered = q
                ? resolvedViewers.filter(
                    (v) =>
                      (v.userName || '').toLowerCase().includes(q) ||
                      (isAdmin && (v.userEmail || '').toLowerCase().includes(q)) ||
                      (v.diabetesType || '').toLowerCase().includes(q)
                  )
                : resolvedViewers;

              if (filtered.length === 0) {
                return (
                  <p className="text-[11px] text-slate-400 py-3 text-center">
                    {language === 'ru' ? 'Никого не найдено' : 'No viewers found'}
                  </p>
                );
              }
              return filtered.map((viewer, idx) => renderViewerRow(viewer, idx, msg, true));
            })()}
          </div>

          {/* Footer */}
          <div className="mt-2 pt-1.5 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-[9px] text-slate-400">
            <span>
              {language === 'ru'
                ? `Всего просмотрели: ${resolvedViewers.length} чел.`
                : `Total viewers: ${resolvedViewers.length}`}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setViewsSearchQuery('');
                setViewsModalMsgId(msg.id);
                setActiveViewsPopupMsgId(null);
                setHoveredViewMsgId(null);
              }}
              className="hover:underline text-teal-500 font-semibold cursor-pointer"
            >
              {language === 'ru' ? 'Развернуть окно →' : 'Expand →'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Moderator modal draft states
  const [modIsLocked, setModIsLocked] = useState(false);
  const [modSlowMode, setModSlowMode] = useState(0);
  const [modRules, setModRules] = useState('');
  const [modAnnouncementText, setModAnnouncementText] = useState('');
  const [modAiEnabled, setModAiEnabled] = useState(true);
  const [modAiAutoRespond, setModAiAutoRespond] = useState(true);
  const [modAiModeratorEnabled, setModAiModeratorEnabled] = useState(true);
  const [modAutoBlockSevere, setModAutoBlockSevere] = useState(true);
  const [modAutoDeescalateTension, setModAutoDeescalateTension] = useState(true);
  const [modSensitivity, setModSensitivity] = useState<'strict' | 'medium' | 'relaxed'>('medium');
  const [modNotificationPolicy, setModNotificationPolicy] = useState<AdminChatNotificationPolicy>('all_messages');
  const [modAllowWebPush, setModAllowWebPush] = useState<boolean>(true);
  const [modBroadcastOverride, setModBroadcastOverride] = useState<boolean>(true);
  const [modClickableLinksEnabled, setModClickableLinksEnabled] = useState<boolean>(() =>
    loadChatClickableLinksEnabled()
  );
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const didInitialUrlJumpRef = useRef<boolean>(false);

  const jumpToMessageById = (targetId: string) => {
    const cleanId = String(targetId || '').trim();
    if (!cleanId) return;
    const el = document.getElementById(`chat-msg-${cleanId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(cleanId);
      setTimeout(() => {
        setHighlightedMsgId((prev) => (prev === cleanId ? null : prev));
      }, 2600);
    } else {
      showToast(language === 'ru' ? 'Сообщение не найдено в текущей ленте' : 'Message not found in current feed');
    }
  };

  const handleOpenAdminModal = () => {
    setModIsLocked(Boolean(settings.isLocked));
    setModSlowMode(Number(settings.slowModeSeconds) || 0);
    setModRules(settings.rulesText || '');
    setModAiEnabled(settings.aiAssistantEnabled !== false);
    setModAiAutoRespond(settings.aiAutoRespond !== false);
    setModAiModeratorEnabled(settings.aiModeratorEnabled !== false);
    setModAutoBlockSevere(settings.autoBlockSevere !== false);
    setModAutoDeescalateTension(settings.autoDeescalateTension !== false);
    setModSensitivity(settings.moderationSensitivity || 'medium');
    setModNotificationPolicy(settings.adminNotificationPolicy || 'all_messages');
    setModAllowWebPush(settings.allowWebPushBroadcast !== false);
    setModBroadcastOverride(settings.adminBroadcastOverride !== false);
    setModClickableLinksEnabled(settings.clickableLinksEnabled !== false);
    setShowAdminModal(true);
  };

  // Ban modal draft states
  const [banDurationMinutes, setBanDurationMinutes] = useState<number>(60);
  const [banReason, setBanReason] = useState('Нарушение правил общения в чате');
  const [banDeleteMessages, setBanDeleteMessages] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatScrollContainerRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setStatusNotification(msg);
    setTimeout(() => setStatusNotification(null), 4000);
  };

  const toggleUnmaskMessage = (msgId: string) => {
    setUnmaskedMsgIds(prev => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  };

  // Notifications config sync & IndexedDB permanent archive hydration
  useEffect(() => {
    setNotificationSettings(getChatNotificationSettings());
    hydrateChatMessagesFromIndexedDB()
      .then((restored) => {
        if (restored && restored.length > 0) {
          setMessages((prev) => mergeChatMessages(prev, restored));
        }
      })
      .catch(() => {});

    const handleSettingsUpdate = (e: any) => {
      if (e.detail) setNotificationSettings(e.detail);
    };
    const handleSyncedMessages = (e: any) => {
      if (e.detail && Array.isArray(e.detail.messages)) {
        setMessages((prev) => mergeChatMessages(prev, e.detail.messages));
      }
    };
    const handleLinksPolicyChange = (e: Event) => {
      const customEv = e as CustomEvent<{ enabled?: boolean }>;
      if (typeof customEv.detail?.enabled === 'boolean') {
        const enabledVal = customEv.detail.enabled;
        setSettings((prev) => ({ ...prev, clickableLinksEnabled: enabledVal }));
        setModClickableLinksEnabled(enabledVal);
      }
    };
    window.addEventListener('diaba:chat-notification-settings-changed', handleSettingsUpdate);
    window.addEventListener('diaba:community-chat-messages-synced', handleSyncedMessages);
    window.addEventListener(CHAT_LINKS_POLICY_EVENT, handleLinksPolicyChange);
    return () => {
      window.removeEventListener('diaba:chat-notification-settings-changed', handleSettingsUpdate);
      window.removeEventListener('diaba:community-chat-messages-synced', handleSyncedMessages);
      window.removeEventListener(CHAT_LINKS_POLICY_EVENT, handleLinksPolicyChange);
    };
  }, []);

  // Auto-jump to specific message if opened via message link (?msg=<id> or #chat-msg-<id>)
  useEffect(() => {
    if (didInitialUrlJumpRef.current || messages.length === 0 || typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const queryMsg = params.get('msg') || params.get('chatMsg');
      const hashMatch = window.location.hash.match(/^#chat-msg-([a-zA-Z0-9_-]+)$/);
      const targetId = (queryMsg || (hashMatch && hashMatch[1]) || '').trim();
      if (targetId && messages.some((m) => m.id === targetId)) {
        didInitialUrlJumpRef.current = true;
        setTimeout(() => jumpToMessageById(targetId), 220);
      }
    } catch {}
  }, [messages]);

  // 1. Fetch messages & settings
  const fetchChatData = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const queryParams = new URLSearchParams();
      queryParams.set('userId', stableUserId);
      const outgoingEmail = userProfile?.email?.trim() || (localIsAdmin ? 'wowodoley@gmail.com' : '');
      if (outgoingEmail) queryParams.set('userEmail', outgoingEmail);
      if (userProfile?.name) queryParams.set('username', userProfile.name);
      if (outgoingEmail) queryParams.set('adminEmail', outgoingEmail);

      const res = await fetch(`/api/community-chat/messages?${queryParams.toString()}`);
      if (!res.ok) throw new Error('Ошибка сети');
      const data = await res.json();

      if (data.success) {
        if (data.isAdmin) {
          setServerIsAdmin(true);
        }
        // 1. Sync server-deleted message IDs and explicit admin clear timestamp
        if (Array.isArray(data.deletedIds) && data.deletedIds.length > 0) {
          syncServerDeletedMessageIds(data.deletedIds);
        }
        if (data.settings?.lastClearedAt) {
          syncServerChatClearedAt(data.settings.lastClearedAt);
        }

        const deletedSet = getLocalDeletedMessageIds();
        const incoming: CommunityChatMessage[] = (data.messages || []).filter(
          (m: CommunityChatMessage) => m && m.id && !deletedSet.has(m.id)
        );
        const localCached = loadLocalChatMessages().filter(m => m && m.id && !deletedSet.has(m.id));
        const merged = mergeChatMessages(localCached, incoming).filter(m => m && m.id && !deletedSet.has(m.id));
        setMessages(merged);
        saveLocalChatMessages(merged);

        // Restore any preserved local chat messages that are missing on the server
        // (e.g. after an app update / server container restart) so the entire conversation is preserved
        const serverIds = new Set(incoming.map((m: any) => m.id));
        const missingOnServer = merged.filter((m: any) => {
          if (!m || !m.id || serverIds.has(m.id) || deletedSet.has(m.id)) return false;
          return true;
        });

        if (missingOnServer.length > 0) {
          fetch('/api/community-chat/sync-archive', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clientMessages: missingOnServer })
          })
            .then((syncRes) => syncRes.json())
            .then((syncData) => {
              if (syncData?.success && Array.isArray(syncData.messages)) {
                const syncedMerged = mergeChatMessages(loadLocalChatMessages(), syncData.messages);
                setMessages(syncedMerged);
                saveLocalChatMessages(syncedMerged);
              }
            })
            .catch(() => {});
        }

        if (typeof data.serverNow === 'number') {
          syncServerClockOffset(data.serverNow);
        }

        // Alert on new incoming messages
        if (isInitialMountRef.current) {
          isInitialMountRef.current = false;
          merged.forEach((m) => seenMessageIdsRef.current.add(m.id));
        } else {
          for (const m of incoming) {
            if (!seenMessageIdsRef.current.has(m.id)) {
              seenMessageIdsRef.current.add(m.id);
              handleIncomingChatMessageAlert(
                m,
                stableUserId,
                userProfile?.email,
                true,
                undefined,
                userProfile?.name,
                data.settings,
                { serverNow: data.serverNow, isLiveNewMessage: true }
              );
            }
          }
        }

        if (data.settings) {
          setSettings(data.settings);
          cacheAdminChatSettings(data.settings);
          if (typeof data.settings.clickableLinksEnabled === 'boolean') {
            syncChatClickableLinksFromServer(data.settings.clickableLinksEnabled);
          }
          if (!showAdminModalRef.current) {
            setModIsLocked(Boolean(data.settings.isLocked));
            setModSlowMode(Number(data.settings.slowModeSeconds) || 0);
            setModRules(data.settings.rulesText || '');
            setModAiEnabled(data.settings.aiAssistantEnabled !== false);
            setModAiAutoRespond(data.settings.aiAutoRespond !== false);
            setModAiModeratorEnabled(data.settings.aiModeratorEnabled !== false);
            setModAutoBlockSevere(data.settings.autoBlockSevere !== false);
            setModAutoDeescalateTension(data.settings.autoDeescalateTension !== false);
            setModSensitivity(data.settings.moderationSensitivity || 'medium');
            setModNotificationPolicy(data.settings.adminNotificationPolicy || 'all_messages');
            setModAllowWebPush(data.settings.allowWebPushBroadcast !== false);
            setModBroadcastOverride(data.settings.adminBroadcastOverride !== false);
            setModClickableLinksEnabled(data.settings.clickableLinksEnabled !== false);
          }
        }
        if (data.moderationLogs) setModerationLogs(data.moderationLogs);
        if (data.userStrikes) setUserStrikes(data.userStrikes);
        if (data.banStatus) setBanStatus(data.banStatus);
        setPinnedMessage(data.pinnedMessage || null);
        if (data.bannedUsers) setBannedUsers(data.bannedUsers);
        if (Array.isArray(data.typingUsers)) setTypingUsers(data.typingUsers);
      }
    } catch (e) {
      console.warn('[CommunityChat] Failed to load messages:', e);
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchChatData();
    // Poll every 3 seconds for active real-time chat & typing feeling
    const interval = setInterval(() => {
      fetchChatData(true);
    }, 3000);
    return () => clearInterval(interval);
  }, [userProfile?.id, userProfile?.email, isAdmin]);

  // Clean up typing status and voice recording on unmount
  useEffect(() => {
    return () => {
      stopAllRecording();
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      sendTypingStatus(false);
    };
  }, []);

  // Slow mode countdown timer
  useEffect(() => {
    if (slowModeCountdown > 0) {
      const timer = setTimeout(() => {
        setSlowModeCountdown(prev => Math.max(0, prev - 1));
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [slowModeCountdown]);

  // Scroll to bottom on initial load and when sending
  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    if (!isLoading && messages.length > 0) {
      scrollToBottom('auto');
    }
  }, [isLoading]);

  // Notice in chat for blocked users without a name
  const [localSystemNotices, setLocalSystemNotices] = useState<CommunityChatMessage[]>([]);

  const triggerNameBlockedNoticeInChat = () => {
    const now = Date.now();
    setLocalSystemNotices((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.id.startsWith('name-required-notice-') && (now - new Date(last.timestamp).getTime() < 3000)) {
        return prev;
      }
      const newNotice: CommunityChatMessage = {
        id: `name-required-notice-${now}`,
        userId: 'diaba-ai-system',
        userName: language === 'ru' ? 'Система DiabaAI' : 'DiabaAI System',
        userRole: 'system',
        text: language === 'ru'
          ? 'Отправка сообщений заблокирована: у вас не указано имя в Настройках профиля.'
          : 'Posting restricted: your name is not set in Profile Settings.',
        timestamp: new Date().toISOString()
      };
      return [...prev, newNotice];
    });

    showToast(
      language === 'ru'
        ? '⚠️ Чтобы писать в чате, укажите имя в Настройках'
        : '⚠️ Please set your name in Profile Settings'
    );

    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  // Send message handler
  const handleSendMessage = async (e?: React.FormEvent, askAIOverride?: boolean) => {
    if (e) e.preventDefault();
    stopAllRecording();
    const trimmed = inputText.trim();
    if (!trimmed || isSending) return;

    if (!hasProfileName && !isAdmin) {
      triggerNameBlockedNoticeInChat();
      return;
    }

    if (settings.isLocked && !isAdmin) {
      showToast(language === 'ru' ? 'Чат временно в режиме только для чтения' : 'Chat is currently in read-only mode');
      return;
    }

    if (slowModeCountdown > 0 && !isAdmin) {
      showToast(language === 'ru' ? `Подождите ${slowModeCountdown} сек.` : `Wait ${slowModeCountdown}s`);
      return;
    }

    const triggersAi = askAIOverride ||
      trimmed.toLowerCase().includes('@diaba') ||
      trimmed.toLowerCase().includes('@ai') ||
      trimmed.toLowerCase().includes('@ии') ||
      trimmed.toLowerCase().includes('/ai') ||
      (replyingTo?.isAiBot || replyingTo?.userName?.includes('DiabaAI'));

    setIsSending(true);
    if (triggersAi) {
      setIsAiThinking(true);
    }

    try {
      const bodyPayload = {
        text: trimmed,
        askAI: Boolean(askAIOverride),
        replyTo: replyingTo ? {
          id: replyingTo.id,
          userName: replyingTo.userName,
          text: replyingTo.text,
          isAiBot: replyingTo.isAiBot
        } : undefined,
        user: {
          userId: stableUserId,
          userName: userProfile?.name?.trim() || (language === 'ru' ? 'Участник DiabaAI' : 'DiabaAI Member'),
          hasConfiguredName: hasProfileName,
          userEmail: userProfile?.email || '',
          diabetesType: userProfile?.diabetesType === 'type1' ? (language === 'ru' ? '1 тип' : 'Type 1') :
                        userProfile?.diabetesType === 'type2' ? (language === 'ru' ? '2 тип' : 'Type 2') :
                        userProfile?.diabetesType === 'gestational' ? (language === 'ru' ? 'Гестационный' : 'Gestational') :
                        userProfile?.diabetesType === 'lada' ? 'LADA' :
                        userProfile?.diabetesType === 'mody' ? 'MODY' :
                        language === 'ru' ? 'Участник' : 'Member'
        },
        adminEmail: isAdmin ? (effectiveAdminEmail || userProfile?.email) : undefined
      };

      const res = await fetch('/api/community-chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.isBanned || (res.status === 403 && data.banInfo)) {
          setBanStatus({ isBanned: true, banInfo: data.banInfo });
          showToast(data.message || (language === 'ru' ? 'Вы заблокированы в чате' : 'You are banned from chat'));
          return;
        }
        if (res.status === 403 && (data.message?.includes('имя') || !hasProfileName)) {
          triggerNameBlockedNoticeInChat();
          return;
        }
        showToast(data.message || (language === 'ru' ? 'Ошибка отправки' : 'Failed to send'));
        if (res.status === 429 && settings.slowModeSeconds > 0) {
          setSlowModeCountdown(settings.slowModeSeconds);
        }
      } else {
        setInputText('');
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        sendTypingStatus(false);
        setReplyingTo(null);
        if (Array.isArray(data.typingUsers)) {
          setTypingUsers(data.typingUsers);
        }
        if (data.messages) {
          const merged = mergeChatMessages(loadLocalChatMessages(), data.messages);
          setMessages(merged);
          saveLocalChatMessages(merged);
        }
        if (settings.slowModeSeconds > 0 && !isAdmin) {
          setSlowModeCountdown(settings.slowModeSeconds);
        }
        setTimeout(() => scrollToBottom('smooth'), 100);
      }
    } catch (err: any) {
      showToast(language === 'ru' ? 'Ошибка сети при отправке' : 'Network error');
    } finally {
      setIsSending(false);
      setIsAiThinking(false);
    }
  };

  // Direct AI Ask Helper (e.g. quick chips or AI prompt button)
  const handleAskAiDirect = async (customPrompt?: string) => {
    const textToAsk = customPrompt || inputText;
    if (!textToAsk.trim() || isSending) return;

    if (!hasProfileName && !isAdmin) {
      triggerNameBlockedNoticeInChat();
      return;
    }

    setIsSending(true);
    setIsAiThinking(true);
    try {
      const res = await fetch('/api/community-chat/ask-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToAsk.trim(),
          replyToMessageId: replyingTo?.id,
          user: {
            userId: stableUserId,
            userName: userProfile?.name?.trim() || (language === 'ru' ? 'Участник DiabaAI' : 'DiabaAI Member'),
            hasConfiguredName: hasProfileName,
            userEmail: userProfile?.email || '',
            diabetesType: userProfile?.diabetesType === 'type1' ? '1 тип' : 'Участник'
          }
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (data.isBanned || (res.status === 403 && data.banInfo)) {
          setBanStatus({ isBanned: true, banInfo: data.banInfo });
          showToast(data.message || (language === 'ru' ? 'Вы заблокированы в чате' : 'You are banned from chat'));
          return;
        }
        if (res.status === 403 && (data.message?.includes('имя') || !hasProfileName)) {
          triggerNameBlockedNoticeInChat();
          return;
        }
        showToast(data.message || 'Ошибка генерации ответа');
      } else if (data.messages) {
        const merged = mergeChatMessages(loadLocalChatMessages(), data.messages);
        setMessages(merged);
        saveLocalChatMessages(merged);
        setInputText('');
        setReplyingTo(null);
        setTimeout(() => scrollToBottom('smooth'), 100);
      }
    } catch {
      showToast('Ошибка сети при связи с ИИ');
    } finally {
      setIsSending(false);
      setIsAiThinking(false);
    }
  };

  // Toggle reaction handler
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    try {
      const res = await fetch('/api/community-chat/reactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageId,
          emoji,
          userId: userProfile?.id || userProfile?.email || 'anon-user',
          userName: userProfile?.name || 'Участник'
        })
      });
      const data = await res.json();
      if (data.success && data.messages) {
        const merged = mergeChatMessages(loadLocalChatMessages(), data.messages);
        setMessages(merged);
        saveLocalChatMessages(merged);
      }
    } catch {}
  };

  // Delete message handler
  const handleDeleteMessage = async (messageId: string, skipConfirm = false) => {
    if (!skipConfirm && !window.confirm(language === 'ru' ? 'Удалить это сообщение для всех пользователей?' : 'Delete this message for all users?')) return;
    try {
      markLocalMessageDeleted(messageId);
      const res = await fetch(`/api/community-chat/messages/${messageId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: userProfile?.id,
          userEmail: effectiveAdminEmail,
          username: userProfile?.name,
          adminEmail: effectiveAdminEmail
        })
      });
      const data = await res.json();
      if (data.success) {
        if (Array.isArray(data.deletedIds) && data.deletedIds.length > 0) {
          syncServerDeletedMessageIds(data.deletedIds);
        }
        const incoming = data.messages || [];
        const localClean = loadLocalChatMessages().filter(m => m.id !== messageId);
        const mergedClean = mergeChatMessages(localClean, incoming).filter(m => m.id !== messageId);
        saveLocalChatMessages(mergedClean, true);
        setMessages(mergedClean);

        // If the deleted message was pinned, clear pinnedMessage immediately
        if (pinnedMessage?.id === messageId || !incoming.some((m: any) => m.id === pinnedMessage?.id && m.isPinned)) {
          const nextPinned = incoming.find((m: any) => m.isPinned) || data.pinnedMessage || null;
          setPinnedMessage(nextPinned);
        }

        showToast(language === 'ru' ? 'Сообщение успешно удалено' : 'Message deleted successfully');
      } else {
        showToast(data.message || (language === 'ru' ? 'Ошибка удаления сообщения' : 'Error deleting message'));
      }
    } catch {
      showToast(language === 'ru' ? 'Ошибка удаления' : 'Error deleting');
    }
  };

  // Pin / Unpin message handler (Admin only)
  const handleTogglePin = async (messageId: string) => {
    try {
      const res = await fetch(`/api/community-chat/pin/${messageId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: effectiveAdminEmail,
          username: userProfile?.name,
          adminEmail: effectiveAdminEmail
        })
      });
      const data = await res.json();
      if (data.success) {
        const incoming = data.messages || [];
        const merged = mergeChatMessages(loadLocalChatMessages(), incoming);
        setMessages(merged);
        saveLocalChatMessages(merged);
        const pinned = incoming.find((m: CommunityChatMessage) => m.isPinned) || data.pinnedMessage || null;
        setPinnedMessage(pinned);
        // If unpinned, also reset local dismissed state so future pins are visible
        if (!data.isPinned) {
          setDismissedPinnedId(null);
        }
        showToast(
          data.isPinned
            ? (language === 'ru' ? 'Сообщение закреплено' : 'Message pinned')
            : (language === 'ru' ? 'Сообщение откреплено' : 'Message unpinned')
        );
      } else {
        showToast(data.message || (language === 'ru' ? 'Не удалось изменить закрепление' : 'Failed to update pin'));
      }
    } catch (err) {
      console.warn('[CommunityChat] Pin error:', err);
      showToast(language === 'ru' ? 'Ошибка связи с сервером' : 'Server connection error');
    }
  };

  // Direct unpin all handler
  const handleUnpinAll = async () => {
    try {
      const res = await fetch('/api/community-chat/unpin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: effectiveAdminEmail,
          username: userProfile?.name,
          adminEmail: effectiveAdminEmail
        })
      });
      const data = await res.json();
      if (data.success) {
        const incoming = data.messages || [];
        const merged = mergeChatMessages(loadLocalChatMessages(), incoming);
        setMessages(merged);
        saveLocalChatMessages(merged);
        setPinnedMessage(null);
        setDismissedPinnedId(null);
        showToast(language === 'ru' ? 'Сообщение откреплено' : 'Message unpinned');
      } else {
        showToast(data.message || (language === 'ru' ? 'Не удалось открепить' : 'Failed to unpin'));
      }
    } catch {
      showToast(language === 'ru' ? 'Ошибка связи с сервером' : 'Server connection error');
    }
  };

  // Warn user handler (Admin only)
  const handleWarnUser = async (targetMsg: CommunityChatMessage, customReason?: string) => {
    const reason = customReason !== undefined
      ? customReason.trim()
      : window.prompt(
          language === 'ru' ? `Укажите причину предупреждения для ${targetMsg.userName}:` : `Reason for warning ${targetMsg.userName}:`,
          language === 'ru' ? 'Нарушение правил общения в чате сообщества' : 'Community rules violation'
        );
    if (!reason) return;

    try {
      const res = await fetch('/api/community-chat/moderate-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'warn',
          targetUserId: targetMsg.userId,
          targetUserName: targetMsg.userName,
          targetUserEmail: targetMsg.userEmail,
          reason,
          adminEmail: effectiveAdminEmail,
          username: userProfile?.name
        })
      });
      const data = await res.json();
      if (data.success) {
        const merged = mergeChatMessages(loadLocalChatMessages(), data.messages || []);
        setMessages(merged);
        saveLocalChatMessages(merged);
        showToast(language === 'ru' ? 'Предупреждение опубликовано в чате' : 'Warning issued');
      }
    } catch {}
  };

  // Ban user confirmation
  const handleExecuteBan = async () => {
    if (!banModalTarget) return;
    try {
      const res = await fetch('/api/community-chat/moderate-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ban',
          targetUserId: banModalTarget.userId,
          targetUserName: banModalTarget.userName,
          targetUserEmail: banModalTarget.userEmail,
          durationMinutes: banDurationMinutes,
          reason: banReason,
          deleteUserMessages: banDeleteMessages,
          adminEmail: effectiveAdminEmail,
          username: userProfile?.name
        })
      });
      const data = await res.json();
      if (data.success) {
        const incoming = data.messages || [];
        saveLocalChatMessages(incoming);
        setMessages(incoming);
        if (data.bannedUsers) setBannedUsers(data.bannedUsers);
        
        // If current user is the target, update banStatus immediately
        const isSelf = 
          banModalTarget.userId === stableUserId ||
          (userProfile?.email && banModalTarget.userEmail && banModalTarget.userEmail.toLowerCase() === userProfile.email.toLowerCase()) ||
          (userProfile?.name && banModalTarget.userName.trim().toLowerCase() === userProfile.name.trim().toLowerCase());

        if (isSelf) {
          setBanStatus({
            isBanned: true,
            banInfo: {
              reason: banReason,
              expiresAt: banDurationMinutes ? new Date(Date.now() + banDurationMinutes * 60000).toISOString() : null
            }
          });
        }

        showToast(language === 'ru' ? `Пользователь ${banModalTarget.userName} заблокирован` : 'User banned');
        setBanModalTarget(null);
      } else {
        showToast(data.message || 'Ошибка');
      }
    } catch {
      showToast(language === 'ru' ? 'Ошибка блокировки' : 'Ban failed');
    }
  };

  // Unban user
  const handleUnbanUser = async (user: BannedChatUser) => {
    try {
      const res = await fetch('/api/community-chat/moderate-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'unban',
          targetUserId: user.userId,
          targetUserName: user.userName,
          targetUserEmail: user.userEmail,
          adminEmail: effectiveAdminEmail,
          username: userProfile?.name
        })
      });
      const data = await res.json();
      if (data.success) {
        const merged = mergeChatMessages(loadLocalChatMessages(), data.messages || []);
        setMessages(merged);
        saveLocalChatMessages(merged);
        if (data.bannedUsers) setBannedUsers(data.bannedUsers);

        // If current user was unbanned, clear ban status
        const isSelf =
          user.userId === stableUserId ||
          (userProfile?.email && user.userEmail && user.userEmail.toLowerCase() === userProfile.email.toLowerCase()) ||
          (userProfile?.name && user.userName && user.userName.trim().toLowerCase() === userProfile.name.trim().toLowerCase());

        if (isSelf) {
          setBanStatus({ isBanned: false });
        }

        showToast(language === 'ru' ? `Пользователь ${user.userName} разблокирован` : 'User unbanned');
      }
    } catch {}
  };

  // Immediate setting update on toggle (auto-save buttons)
  const updateSettingsDirectly = async (partial: Partial<{
    isLocked: boolean;
    slowModeSeconds: number;
    rulesText: string;
    aiAssistantEnabled: boolean;
    aiAutoRespond: boolean;
    aiModeratorEnabled: boolean;
    autoBlockSevere: boolean;
    autoDeescalateTension: boolean;
    moderationSensitivity: 'relaxed' | 'medium' | 'strict';
    adminNotificationPolicy: string;
    allowWebPushBroadcast: boolean;
    adminBroadcastOverride: boolean;
    clickableLinksEnabled: boolean;
  }>) => {
    // 1. Optimistic update
    setSettings(prev => ({
      ...prev,
      ...partial
    }));

    if (partial.isLocked !== undefined) setModIsLocked(partial.isLocked);
    if (partial.slowModeSeconds !== undefined) setModSlowMode(partial.slowModeSeconds);
    if (partial.rulesText !== undefined) setModRules(partial.rulesText);
    if (partial.aiAssistantEnabled !== undefined) setModAiEnabled(partial.aiAssistantEnabled);
    if (partial.aiAutoRespond !== undefined) setModAiAutoRespond(partial.aiAutoRespond);
    if (partial.aiModeratorEnabled !== undefined) setModAiModeratorEnabled(partial.aiModeratorEnabled);
    if (partial.autoBlockSevere !== undefined) setModAutoBlockSevere(partial.autoBlockSevere);
    if (partial.autoDeescalateTension !== undefined) setModAutoDeescalateTension(partial.autoDeescalateTension);
    if (partial.moderationSensitivity !== undefined) setModSensitivity(partial.moderationSensitivity);
    if (partial.clickableLinksEnabled !== undefined) setModClickableLinksEnabled(partial.clickableLinksEnabled);

    const updated = {
      isLocked: partial.isLocked !== undefined ? partial.isLocked : (settings.isLocked ?? modIsLocked),
      slowModeSeconds: partial.slowModeSeconds !== undefined ? partial.slowModeSeconds : (settings.slowModeSeconds ?? modSlowMode),
      rulesText: partial.rulesText !== undefined ? partial.rulesText : (settings.rulesText ?? modRules),
      aiAssistantEnabled: partial.aiAssistantEnabled !== undefined ? partial.aiAssistantEnabled : (settings.aiAssistantEnabled ?? modAiEnabled),
      aiAutoRespond: partial.aiAutoRespond !== undefined ? partial.aiAutoRespond : (settings.aiAutoRespond ?? modAiAutoRespond),
      aiModeratorEnabled: partial.aiModeratorEnabled !== undefined ? partial.aiModeratorEnabled : (settings.aiModeratorEnabled ?? modAiModeratorEnabled),
      autoBlockSevere: partial.autoBlockSevere !== undefined ? partial.autoBlockSevere : (settings.autoBlockSevere ?? modAutoBlockSevere),
      autoDeescalateTension: partial.autoDeescalateTension !== undefined ? partial.autoDeescalateTension : (settings.autoDeescalateTension ?? modAutoDeescalateTension),
      moderationSensitivity: partial.moderationSensitivity !== undefined ? partial.moderationSensitivity : (settings.moderationSensitivity ?? modSensitivity),
      adminNotificationPolicy: partial.adminNotificationPolicy !== undefined ? partial.adminNotificationPolicy : (settings.adminNotificationPolicy ?? modNotificationPolicy),
      allowWebPushBroadcast: partial.allowWebPushBroadcast !== undefined ? partial.allowWebPushBroadcast : (settings.allowWebPushBroadcast ?? modAllowWebPush),
      adminBroadcastOverride: partial.adminBroadcastOverride !== undefined ? partial.adminBroadcastOverride : (settings.adminBroadcastOverride ?? modBroadcastOverride),
      clickableLinksEnabled: partial.clickableLinksEnabled !== undefined ? partial.clickableLinksEnabled : (settings.clickableLinksEnabled ?? modClickableLinksEnabled),
      adminEmail: effectiveAdminEmail,
      userEmail: effectiveAdminEmail,
      username: userProfile?.name || 'Администратор'
    };

    setIsSavingSetting(true);
    try {
      const res = await fetch('/api/community-chat/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      });
      const data = await res.json();
      if (data.success && data.settings) {
        setSettings(data.settings);
        cacheAdminChatSettings(data.settings);
        setModIsLocked(Boolean(data.settings.isLocked));
        setModSlowMode(Number(data.settings.slowModeSeconds) || 0);
        setModRules(data.settings.rulesText || '');
        setModAiEnabled(data.settings.aiAssistantEnabled !== false);
        setModAiAutoRespond(data.settings.aiAutoRespond !== false);
        setModAiModeratorEnabled(data.settings.aiModeratorEnabled !== false);
        setModAutoBlockSevere(data.settings.autoBlockSevere !== false);
        setModAutoDeescalateTension(data.settings.autoDeescalateTension !== false);
        setModSensitivity(data.settings.moderationSensitivity || 'medium');
        setModNotificationPolicy(data.settings.adminNotificationPolicy || 'all_messages');
        setModAllowWebPush(data.settings.allowWebPushBroadcast !== false);
        setModBroadcastOverride(data.settings.adminBroadcastOverride !== false);
        setModClickableLinksEnabled(data.settings.clickableLinksEnabled !== false);
        syncChatClickableLinksFromServer(data.settings.clickableLinksEnabled !== false);
        showToast(language === 'ru' ? '✓ Настройки обновлены' : '✓ Settings updated');
      }
    } catch (err) {
      console.warn('[CommunityChat] Failed to auto-save setting:', err);
    } finally {
      setIsSavingSetting(false);
    }
  };

  // Save chat settings from Moderator modal
  const handleSaveSettings = async () => {
    setIsSavingSetting(true);
    try {
      const res = await fetch('/api/community-chat/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isLocked: modIsLocked,
          slowModeSeconds: modSlowMode,
          rulesText: modRules,
          aiAssistantEnabled: modAiEnabled,
          aiAutoRespond: modAiAutoRespond,
          aiModeratorEnabled: modAiModeratorEnabled,
          autoBlockSevere: modAutoBlockSevere,
          autoDeescalateTension: modAutoDeescalateTension,
          moderationSensitivity: modSensitivity,
          adminNotificationPolicy: modNotificationPolicy,
          allowWebPushBroadcast: modAllowWebPush,
          adminBroadcastOverride: modBroadcastOverride,
          clickableLinksEnabled: modClickableLinksEnabled,
          adminEmail: effectiveAdminEmail,
          userEmail: effectiveAdminEmail,
          username: userProfile?.name || 'Администратор'
        })
      });
      const data = await res.json();
      if (data.success && data.settings) {
        setSettings(data.settings);
        cacheAdminChatSettings(data.settings);
        syncChatClickableLinksFromServer(data.settings.clickableLinksEnabled !== false);
        showToast(language === 'ru' ? '✓ Все настройки чата успешно сохранены' : '✓ All chat settings saved');
      } else {
        showToast(language === 'ru' ? 'Ошибка сохранения' : 'Failed to save');
      }
    } catch {
      showToast(language === 'ru' ? 'Ошибка сохранения' : 'Failed to save');
    } finally {
      setIsSavingSetting(false);
    }
  };

  // Fetch moderation logs & strikes
  const fetchModerationLogs = async () => {
    if (!isAdmin) return;
    try {
      const query = new URLSearchParams({
        adminEmail: effectiveAdminEmail,
        username: userProfile?.name || ''
      });
      const res = await fetch(`/api/community-chat/moderation-logs?${query.toString()}`);
      const data = await res.json();
      if (data.success) {
        setModerationLogs(data.logs || []);
        if (data.strikes) setUserStrikes(data.strikes);
      }
    } catch (e) {
      console.warn('Failed to fetch moderation logs:', e);
    }
  };

  // Clear moderation audit logs
  const handleClearModerationLogs = async () => {
    if (!window.confirm(language === 'ru' ? 'Очистить журнал аудита модерации и сбросить накопленные страйки?' : 'Clear moderation audit logs and reset strikes?')) return;
    try {
      const res = await fetch('/api/community-chat/clear-moderation-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: effectiveAdminEmail,
          username: userProfile?.name
        })
      });
      const data = await res.json();
      if (data.success) {
        setModerationLogs([]);
        setUserStrikes({});
        showToast(language === 'ru' ? 'Журнал аудита модерации очищен' : 'Moderation logs cleared');
      }
    } catch {
      showToast(language === 'ru' ? 'Ошибка очистки журнала' : 'Failed to clear logs');
    }
  };

  // Trigger manual moderator intervention
  const handleTriggerIntervention = async (actionType: 'calm_down' | 'remind_rules', customMessage?: string) => {
    setIsTriggeringIntervention(true);
    try {
      const res = await fetch('/api/community-chat/moderator-intervention', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actionType,
          customMessage,
          adminEmail: effectiveAdminEmail,
          username: userProfile?.name
        })
      });
      const data = await res.json();
      if (data.success) {
        const merged = mergeChatMessages(loadLocalChatMessages(), data.messages || []);
        setMessages(merged);
        saveLocalChatMessages(merged);
        showToast(language === 'ru' ? 'ИИ-Модератор вмешался в диалог' : 'AI Moderator intervened in chat');
        setTimeout(() => scrollToBottom('smooth'), 100);
      } else {
        showToast(data.message || 'Ошибка');
      }
    } catch {
      showToast(language === 'ru' ? 'Ошибка вызова модератора' : 'Error triggering moderator');
    } finally {
      setIsTriggeringIntervention(false);
    }
  };

  // Send admin announcement
  const handlePostAnnouncement = async () => {
    if (!modAnnouncementText.trim()) return;
    try {
      const res = await fetch('/api/community-chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `📢 **ОФИЦИАЛЬНОЕ ОБЪЯВЛЕНИЕ АДМИНИСТРАЦИИ**\n\n${modAnnouncementText.trim()}`,
          user: {
            userId: 'admin-official',
            userName: 'Администрация DiabaAI',
            userEmail: effectiveAdminEmail,
            diabetesType: 'Команда DiabaAI'
          },
          adminEmail: effectiveAdminEmail
        })
      });
      const data = await res.json();
      if (data.success) {
        const merged = mergeChatMessages(loadLocalChatMessages(), data.messages || []);
        setMessages(merged);
        saveLocalChatMessages(merged);
        // Automatically pin the announcement
        if (data.message?.id) {
          handleTogglePin(data.message.id);
        }
        setModAnnouncementText('');
        showToast(language === 'ru' ? 'Объявление опубликовано и закреплено' : 'Announcement posted and pinned');
      }
    } catch {}
  };

  // Clear chat (Admin only)
  const handleClearChat = async (keepPinned: boolean) => {
    const confirmText = keepPinned
      ? (language === 'ru' ? 'Очистить все сообщения в чате, кроме закрепленного?' : 'Clear all messages except pinned?')
      : (language === 'ru' ? 'ВНИМАНИЕ! Полностью удалить ВСЕ сообщения в чате?' : 'WARNING! Clear ALL messages?');
    if (!window.confirm(confirmText)) return;

    try {
      const res = await fetch('/api/community-chat/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: effectiveAdminEmail,
          username: userProfile?.name,
          keepPinned
        })
      });
      const data = await res.json();
      if (data.success) {
        if (Array.isArray(data.deletedIds) && data.deletedIds.length > 0) {
          syncServerDeletedMessageIds(data.deletedIds);
        }
        if (data.lastClearedAt) {
          syncServerChatClearedAt(data.lastClearedAt);
        }
        const incoming = data.messages || [];
        saveLocalChatMessages(incoming, true);
        setMessages(incoming);
        showToast(language === 'ru' ? 'Чат успешно очищен' : 'Chat cleared');
      }
    } catch {}
  };

  // Combine regular messages with local system notices (e.g. name required notice)
  const combinedMessages = useMemo(() => {
    if (localSystemNotices.length === 0) return messages;
    return [...messages, ...localSystemNotices];
  }, [messages, localSystemNotices]);

  // Filter messages by search query
  const filteredMessages = searchQuery.trim()
    ? combinedMessages.filter(m =>
        m.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.userName.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : combinedMessages;

  const currentUserId = stableUserId;
  const currentUserEmail = userProfile?.email?.toLowerCase();

  return (
    <div id="community-chat-main-container" className="w-full max-w-5xl mx-auto flex flex-col h-[calc(100vh-140px)] min-h-[580px]">
      {/* Toast Notification */}
      {statusNotification && (
        <div className="fixed top-16 right-4 z-50 animate-fadeIn bg-slate-900/95 text-emerald-400 border border-emerald-500/40 px-4 py-2.5 rounded-2xl shadow-xl backdrop-blur-md text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusNotification}</span>
        </div>
      )}

      {/* TOP BAR / HEADER */}
      <header
        id="community-chat-header"
        className={`px-4 py-3 rounded-2xl border mb-3 flex items-center justify-between gap-3 shrink-0 shadow-sm backdrop-blur-md ${
          isLight
            ? 'bg-white/90 border-slate-200 text-slate-800'
            : 'bg-slate-900/80 border-slate-800 text-slate-100'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-teal-500 to-emerald-400 text-slate-950 flex items-center justify-center font-bold shrink-0 shadow-md">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black tracking-tight truncate">
                {language === 'ru' ? 'Чат сообщества DiabaAI' : 'DiabaAI Community Chat'}
              </h1>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              {isAdmin && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/40">
                  <Shield className="w-3 h-3" />
                  {language === 'ru' ? 'Администратор' : 'Admin'}
                </span>
              )}
            </div>
            <p className={`text-[11px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {language === 'ru'
                ? 'Общение пользователей, взаимная поддержка и опыт диабета'
                : 'Peer-to-peer user chat, mutual support & diabetes experience'}
            </p>
          </div>
        </div>

        {/* DEDICATED LIVE TYPING & STATUS WINDOW */}
        <div
          id="chat-header-typing-status-window"
          className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border transition-all duration-300 shrink-0 ${
            otherTypingUsers.length > 0 || isAiThinking
              ? isLight
                ? 'bg-teal-50 border-teal-300 text-teal-900 shadow-sm shadow-teal-500/10'
                : 'bg-teal-950/60 border-teal-500/50 text-teal-200 shadow-md shadow-teal-500/20 ring-1 ring-teal-400/30 animate-pulse'
              : isLight
              ? 'bg-slate-100/90 border-slate-200 text-slate-600'
              : 'bg-slate-800/60 border-slate-700/60 text-slate-300'
          }`}
        >
          {isAiThinking ? (
            <div className="flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-teal-400 animate-spin shrink-0" />
              <span className="text-xs font-bold text-teal-400">
                {language === 'ru' ? 'DiabaAI пишет ответ' : 'DiabaAI is typing'}
              </span>
              <span className="flex items-center gap-0.5 ml-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: '300ms' }} />
              </span>
            </div>
          ) : otherTypingUsers.length > 0 ? (
            <div className="flex items-center gap-1.5 max-w-[170px] sm:max-w-[280px]">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-teal-500"></span>
              </span>
              <span className="text-xs font-bold truncate text-teal-300">
                {otherTypingUsers.length === 1
                  ? `${otherTypingUsers[0].userName} ${language === 'ru' ? 'пишет...' : 'is typing...'}`
                  : `${otherTypingUsers.map(u => u.userName).join(', ')} ${language === 'ru' ? 'пишут...' : 'are typing...'}`}
              </span>
              <span className="flex items-center gap-0.5 ml-0.5 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: '300ms' }} />
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] font-medium opacity-80">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="hidden sm:inline">{language === 'ru' ? 'Чат активен' : 'Chat active'}</span>
              <span className="sm:hidden">{language === 'ru' ? 'В сети' : 'Online'}</span>
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Search Toggle */}
          <button
            type="button"
            onClick={() => setIsSearchOpen(!isSearchOpen)}
            title={language === 'ru' ? 'Поиск по сообщениям' : 'Search messages'}
            className={`p-2 rounded-xl border transition ${
              isSearchOpen
                ? 'bg-teal-500/20 border-teal-500/40 text-teal-400'
                : isLight
                ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Rules Popover Button */}
          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            title={language === 'ru' ? 'Правила чата' : 'Chat Rules'}
            className={`p-2 rounded-xl border transition ${
              isLight
                ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Info className="w-4 h-4" />
          </button>

          {/* Notification Settings Toggle */}
          <button
            type="button"
            onClick={() => setShowNotificationModal(true)}
            title={
              language === 'ru'
                ? `Оповещения чата: ${notificationSettings.enabled ? 'Включены' : 'Выключены'}`
                : `Chat Notifications: ${notificationSettings.enabled ? 'ON' : 'OFF'}`
            }
            className={`p-2 rounded-xl border relative transition ${
              notificationSettings.enabled
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/25'
                : isLight
                ? 'bg-slate-100 border-slate-200 text-slate-400 hover:bg-slate-200'
                : 'bg-slate-800 border-slate-700 text-slate-500 hover:bg-slate-700'
            }`}
          >
            {notificationSettings.enabled ? (
              <Bell className="w-4 h-4 text-emerald-400" />
            ) : (
              <BellOff className="w-4 h-4" />
            )}
            {notificationSettings.enabled && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900 animate-pulse" />
            )}
          </button>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={() => fetchChatData()}
            title={language === 'ru' ? 'Обновить чат' : 'Refresh chat'}
            className={`p-2 rounded-xl border transition ${
              isLight
                ? 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-teal-400' : ''}`} />
          </button>

          {/* ADMIN MODERATOR PANEL BUTTON */}
          {isAdmin && (
            <button
              type="button"
              id="admin-moderator-panel-btn"
              onClick={handleOpenAdminModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 shadow-md cursor-pointer transition active:scale-95"
            >
              <ShieldAlert className="w-4 h-4" />
              <span className="hidden md:inline">{language === 'ru' ? 'Модерация' : 'Moderation'}</span>
            </button>
          )}
        </div>
      </header>

      {/* SEARCH BAR (if open) */}
      {isSearchOpen && (
        <div className={`p-2 rounded-2xl border mb-3 flex items-center gap-2 ${
          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800'
        }`}>
          <Search className="w-4 h-4 text-slate-400 ml-2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={language === 'ru' ? 'Поиск сообщений или авторов...' : 'Search messages or authors...'}
            className="w-full bg-transparent text-xs py-1.5 outline-none placeholder:text-slate-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="p-1 text-slate-400 hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* ALERT: NAME REQUIRED IN PROFILE SETTINGS */}
      {!hasProfileName && !isAdmin && (
        <div
          id="chat-profile-name-required-top-banner"
          className={`p-3 rounded-2xl border mb-3 flex items-center justify-between gap-3 text-xs shadow-sm animate-fade-in ${
            isLight
              ? 'bg-amber-50/90 border-amber-300 text-amber-950'
              : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`p-1.5 rounded-lg shrink-0 ${isLight ? 'bg-amber-200/80 text-amber-900' : 'bg-amber-500/20 text-amber-400'}`}>
              <UserX className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="font-bold">
                {language === 'ru' ? 'Режим только для чтения:' : 'Read-only mode:'}
              </span>{' '}
              <span className={`opacity-90 ${isLight ? 'text-amber-900' : 'text-amber-200'}`}>
                {language === 'ru'
                  ? 'Чтобы писать в чате, укажите имя в Настройках профиля.'
                  : 'Specify your name in Settings to post in chat.'}
              </span>
            </div>
          </div>
          {onNavigateToSettings && (
            <button
              type="button"
              onClick={onNavigateToSettings}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 transition flex items-center gap-1 shadow-sm active:scale-95 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{language === 'ru' ? 'В Настройки' : 'Settings'}</span>
            </button>
          )}
        </div>
      )}

      {/* PINNED ANNOUNCEMENT CARD */}
      {pinnedMessage && dismissedPinnedId !== pinnedMessage.id && (
        <div
          id="pinned-announcement-card"
          className={`p-3 rounded-2xl border mb-3 flex items-start justify-between gap-3 shadow-sm ${
            isLight
              ? 'bg-amber-50/80 border-amber-200/80 text-amber-950'
              : 'bg-amber-950/20 border-amber-500/30 text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-500 shrink-0 mt-0.5">
              <Pin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-amber-500">
                  {language === 'ru' ? 'Закреплено' : 'Pinned'}
                </span>
                <button
                  type="button"
                  onClick={() => openProfileForMessage(pinnedMessage)}
                  className="text-[11px] font-bold opacity-80 hover:opacity-100 hover:underline cursor-pointer flex items-center gap-1"
                  title={language === 'ru' ? 'Посмотреть профиль' : 'View profile'}
                >
                  <span>{pinnedMessage.userName}</span>
                </button>
                <div
                  data-views-popup-container="true"
                  className="relative inline-block"
                  onMouseEnter={() => {
                    if (isAdmin) setHoveredViewMsgId(pinnedMessage.id);
                  }}
                  onMouseLeave={() => setHoveredViewMsgId(prev => prev === pinnedMessage.id ? null : prev)}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      if (!isAdmin) return;
                      e.stopPropagation();
                      setActiveViewsPopupMsgId(prev => prev === pinnedMessage.id ? null : pinnedMessage.id);
                    }}
                    className={`text-[10px] font-mono text-amber-500/80 flex items-center gap-1 ml-1 px-1.5 py-0.5 rounded transition ${
                      isAdmin
                        ? 'cursor-pointer hover:bg-amber-500/10'
                        : 'cursor-default'
                    } ${
                      isAdmin && (activeViewsPopupMsgId === pinnedMessage.id || hoveredViewMsgId === pinnedMessage.id)
                        ? 'bg-amber-500/20 text-amber-400 ring-1 ring-amber-400/40'
                        : ''
                    }`}
                    title={
                      isAdmin
                        ? language === 'ru'
                          ? `Просмотров: ${Math.max(1, pinnedMessage.viewsCount || 0, getResolvedViewerList(pinnedMessage).length)}. Наведите или нажмите для просмотра полного списка участников`
                          : `Views: ${Math.max(1, pinnedMessage.viewsCount || 0, getResolvedViewerList(pinnedMessage).length)}. Hover or click to view full participants list`
                        : undefined
                    }
                  >
                    <Eye className="w-3 h-3" />
                    <span>{Math.max(1, pinnedMessage.viewsCount || 0, getResolvedViewerList(pinnedMessage).length)}</span>
                  </button>
                  {isAdmin && renderViewsPopover(pinnedMessage, true)}
                </div>
              </div>
              <p className="text-xs mt-0.5 whitespace-pre-wrap break-words leading-relaxed">
                {renderChatMessageWithLinks(pinnedMessage.text, {
                  enabled: settings.clickableLinksEnabled !== false,
                  isLight,
                  isOnAccentBg: false,
                  onJumpToMessage: jumpToMessageById
                })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {/* Open Message Tools Popup */}
            <button
              type="button"
              onClick={() => {
                setConfirmDeleteMsgId(null);
                setActiveMessageMenuId(pinnedMessage.id);
              }}
              title={language === 'ru' ? 'Инструменты сообщения' : 'Message tools'}
              className="px-2 py-1 rounded-lg hover:bg-amber-500/20 text-amber-500 border border-amber-500/30 transition flex items-center gap-1 cursor-pointer text-[11px] font-bold"
            >
              <MoreVertical className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{language === 'ru' ? 'Действия' : 'Actions'}</span>
            </button>

            {/* Open Moderator Actions Popup (Admin) */}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteMsgId(null);
                  setWarnFormMsgId(null);
                  setModeratorActionMsgId(pinnedMessage.id);
                }}
                title={language === 'ru' ? 'Действия модератора' : 'Moderator actions'}
                className="p-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border border-amber-500/30 transition cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Any user: Dismiss banner locally */}
            <button
              type="button"
              onClick={() => handleDismissPinned(pinnedMessage.id)}
              title={language === 'ru' ? 'Скрыть баннер для себя' : 'Hide banner for yourself'}
              className="p-1.5 rounded-lg hover:bg-amber-500/20 text-amber-400/70 hover:text-amber-300 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* RESTORE PINNED BANNER BUTTON (IF LOCALLY HIDDEN) */}
      {pinnedMessage && dismissedPinnedId === pinnedMessage.id && (
        <div className="mb-2 flex justify-end">
          <button
            type="button"
            onClick={() => setDismissedPinnedId(null)}
            className="text-[11px] font-medium text-amber-500/90 hover:text-amber-400 flex items-center gap-1.5 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1 rounded-lg border border-amber-500/20 transition cursor-pointer"
          >
            <Pin className="w-3 h-3 text-amber-400" />
            <span>{language === 'ru' ? 'Показать закрепленное сообщение' : 'Show pinned message'}</span>
          </button>
        </div>
      )}

      {/* LOCKED CHAT WARNING */}
      {settings.isLocked && (
        <div className="p-2.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {language === 'ru'
                ? 'Режим только для чтения: новые сообщения временно могут отправлять только администраторы.'
                : 'Read-only mode: only administrators can currently write messages.'}
            </span>
          </div>
        </div>
      )}

      {/* CHAT MESSAGES SCROLL CONTAINER */}
      <div
        id="community-chat-messages-container"
        ref={chatScrollContainerRef}
        className={`flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 rounded-2xl border space-y-3.5 shadow-inner ${
          isLight
            ? 'bg-slate-50/70 border-slate-200'
            : 'bg-slate-950/50 border-slate-800/80'
        }`}
      >
        {/* Persistent History Protection Badge */}
        <div
          className={`flex items-center justify-center gap-2 py-1.5 px-3 rounded-xl border text-[11px] mx-auto max-w-xl select-none ${
            isLight
              ? 'bg-emerald-50/90 border-emerald-200/80 text-emerald-800'
              : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300/90'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span className="truncate font-medium">
            {language === 'ru'
              ? `Переписка пользователей защищена и сохраняется при обновлении приложения (${messages.length})`
              : `User chat history is protected and preserved across app updates (${messages.length})`}
          </span>
        </div>

        {filteredMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
            <MessageSquare className="w-10 h-10 text-slate-600 mb-2" />
            <p className="text-sm font-semibold">
              {searchQuery
                ? (language === 'ru' ? 'По вашему запросу ничего не найдено' : 'No messages found')
                : (language === 'ru' ? 'Пока нет сообщений в чате' : 'No messages in chat yet')}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm">
              {language === 'ru'
                ? 'Станьте первым, кто начнет диалог и поделится опытом с другими участниками!'
                : 'Be the first to say hello and share your experience!'}
            </p>
          </div>
        ) : (
          filteredMessages.map((msg, msgIndex) => {
            const authorEmail = (msg.userEmail || '').trim().toLowerCase();
            const authorName = (msg.userName || '').trim().toLowerCase();
            const isAuthorizedAdminMessage = Boolean(
              msg.userId === 'admin-system' ||
              msg.userId === 'admin-official' ||
              (authorEmail && (ADMIN_EMAILS.includes(authorEmail) || checkIsAdminUser(authorEmail) || authorEmail === 'admin@diaba.ai')) ||
              (authorName && ADMIN_TG_USERNAMES.includes(authorName.replace(/^@/, '')))
            );
            const isMsgAdmin = msg.userRole === 'admin' && isAuthorizedAdminMessage;
            const isMsgModerator = Boolean(msg.isAiModerator || msg.userId === 'diaba-ai-moderator');
            const isMsgAi = !isMsgModerator && Boolean(msg.isAiBot || msg.userRole === 'system' || msg.userName?.includes('DiabaAI'));
            const isSelf = !isMsgAi && !isMsgModerator && (
              (currentUserId && currentUserId !== 'user-1' && msg.userId === currentUserId) ||
              (currentUserEmail && msg.userEmail?.toLowerCase() === currentUserEmail) ||
              (msg.userId === 'user-1' && userProfile?.name && msg.userName?.trim().toLowerCase() === userProfile.name.trim().toLowerCase())
            );
            const msgDate = new Date(msg.timestamp);
            const timeStr = !isNaN(msgDate.getTime())
              ? msgDate.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
              : '';
            const dateStr = !isNaN(msgDate.getTime())
              ? msgDate.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
              : '';

            // Moderator system notes
            if (msg.isModeratorNote) {
              return (
                <div
                  key={msg.id}
                  className={`py-2 px-4 rounded-2xl border text-center text-xs mx-auto max-w-xl flex items-center justify-center gap-2 shadow-sm ${
                    isLight
                      ? 'bg-amber-50/95 border-amber-300 text-amber-950 font-semibold'
                      : 'bg-amber-500/10 border-amber-500/20 text-amber-300'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>
                    {renderChatMessageWithLinks(msg.text, {
                      enabled: settings.clickableLinksEnabled !== false,
                      isLight,
                      isOnAccentBg: false,
                      onJumpToMessage: jumpToMessageById
                    })}
                  </span>
                  <span className={`text-[10px] ml-2 ${isLight ? 'text-amber-800/80 font-normal' : 'text-amber-500/70'}`}>{timeStr}</span>
                </div>
              );
            }

            // System Notice: Name required in profile
            if (msg.id.startsWith('name-required-notice-')) {
              return (
                <div
                  key={msg.id}
                  id={`chat-msg-${msg.id}`}
                  className="my-3 mx-auto w-full max-w-xl animate-fade-in"
                >
                  <div
                    className={`p-4 rounded-2xl border shadow-lg ${
                      isLight
                        ? 'bg-amber-50/95 border-amber-300 text-amber-950 shadow-amber-500/5'
                        : 'bg-gradient-to-br from-amber-950/60 via-slate-900 to-amber-950/40 border-amber-500/50 text-amber-100 shadow-black/40'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                          isLight
                            ? 'bg-amber-200/90 text-amber-900'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                        }`}
                      >
                        <UserX className="w-5 h-5" />
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black tracking-wide uppercase text-amber-500">
                              {language === 'ru' ? 'Внимание' : 'Notice'}
                            </span>
                            <span className="text-[11px] font-semibold opacity-70">
                              {language === 'ru' ? 'Система DiabaAI' : 'DiabaAI System'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setLocalSystemNotices(prev => prev.filter(n => n.id !== msg.id));
                            }}
                            className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 opacity-60 hover:opacity-100 transition cursor-pointer"
                            title={language === 'ru' ? 'Закрыть уведомление' : 'Dismiss'}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="space-y-1">
                          <h4 className="font-bold text-sm text-amber-500">
                            {language === 'ru'
                              ? 'Отправка сообщений заблокирована'
                              : 'Message Sending is Restricted'}
                          </h4>
                          <p className={`text-xs leading-relaxed ${isLight ? 'text-amber-950' : 'text-amber-200/90'}`}>
                            <strong className="text-amber-500 font-semibold">
                              {language === 'ru' ? 'Почему нельзя писать в чат: ' : 'Why you cannot post: '}
                            </strong>
                            {language === 'ru'
                              ? 'В вашем профиле не указано имя. Для поддержания безопасной, доверительной атмосферы и защиты участников от анонимного спама и оскорблений, в чате сообщества DiabaAI могут писать только пользователи с заполненным именем.'
                              : 'Your profile does not have a name configured. To maintain a safe and supportive environment, all community members must specify their name.'}
                          </p>
                          <p className={`text-[11px] leading-relaxed opacity-80 pt-0.5 ${isLight ? 'text-amber-900' : 'text-amber-300/80'}`}>
                            {language === 'ru'
                              ? 'Укажите ваше настоящее имя или комфортный псевдоним в настройках — после сохранения вы сразу сможете общаться и задавать вопросы.'
                              : 'Specify your name in Profile Settings — once saved, posting will be unlocked immediately.'}
                          </p>
                        </div>

                        {onNavigateToSettings && (
                          <div className="pt-1.5 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              id="btn-chat-notice-go-to-settings"
                              onClick={onNavigateToSettings}
                              className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold text-xs shadow-md transition-all flex items-center gap-2 active:scale-95 cursor-pointer"
                            >
                              <Settings className="w-4 h-4" />
                              <span>
                                {language === 'ru'
                                  ? 'Перейти в Настройки и указать имя'
                                  : 'Go to Settings and set name'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            const isMasked = Boolean(msg.moderationFlag?.isMasked);
            const isUnmasked = unmaskedMsgIds.has(msg.id);

            return (
              <div
                key={msg.id}
                id={`chat-msg-${msg.id}`}
                className={`group flex flex-col ${isSelf ? 'items-end' : 'items-start'} transition-all ${
                  highlightedMsgId === msg.id ? 'ring-2 ring-teal-400/90 rounded-2xl p-1.5 bg-teal-500/10' : ''
                }`}
              >
                {/* Author Info Bar */}
                <div className={`flex items-center gap-1.5 mb-1 px-1 text-[11px] ${
                  isLight ? 'text-slate-600' : 'text-slate-400'
                }`}>
                  <button
                    type="button"
                    onClick={() => openProfileForMessage(msg)}
                    className={`font-bold flex items-center gap-1 hover:underline cursor-pointer transition text-left ${
                      isLight ? 'text-slate-900 hover:text-teal-700' : 'text-slate-100 hover:text-teal-300'
                    }`}
                    title={language === 'ru' ? `Профиль пользователя ${msg.userName}` : `Profile of ${msg.userName}`}
                  >
                    {isMsgModerator ? (
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : isMsgAi ? (
                      <Bot className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                    ) : isMsgAdmin ? (
                      <Shield className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    ) : null}
                    <span>{msg.userName}</span>
                  </button>


                  {/* Badges */}
                  {isMsgModerator ? (
                    <span className="px-1.5 py-0.5 rounded-md bg-gradient-to-r from-emerald-500/25 via-teal-500/25 to-cyan-500/25 text-emerald-300 border border-emerald-500/50 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
                      <HeartHandshake className="w-2.5 h-2.5 text-emerald-400" />
                      {language === 'ru' ? 'ИИ-Модератор' : 'AI Moderator'}
                    </span>
                  ) : isMsgAi ? (
                    <span className="px-1.5 py-0.5 rounded-md bg-gradient-to-r from-teal-500/20 via-cyan-500/20 to-emerald-500/20 text-teal-300 border border-teal-500/40 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm">
                      <Sparkles className="w-2.5 h-2.5 text-cyan-400" />
                      {language === 'ru' ? 'ИИ Ассистент' : 'AI Assistant'}
                    </span>
                  ) : isMsgAdmin ? (
                    <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm ${
                      isLight
                        ? 'bg-amber-100/90 text-amber-950 border border-amber-300 font-black'
                        : 'bg-gradient-to-r from-amber-500/20 to-amber-600/30 text-amber-400 border border-amber-500/30'
                    }`}>
                      <Shield className="w-2.5 h-2.5 text-amber-500" />
                      {language === 'ru' ? 'Админ' : 'Admin'}
                    </span>
                  ) : msg.diabetesType ? (
                    <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-semibold ${
                      isLight
                        ? 'bg-slate-100 text-teal-700 border border-slate-200'
                        : 'bg-teal-500/15 text-teal-400 border border-teal-500/30'
                    }`}>
                      {msg.diabetesType}
                    </span>
                  ) : null}

                  {msg.moderationFlag && !isMasked && msg.moderationFlag.severity === 'warning' && isAdmin && (
                    <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold border border-amber-500/30" title={msg.moderationFlag.reason}>
                      ⚠️ {msg.moderationFlag.category}
                    </span>
                  )}

                  <span className="text-[10px] opacity-70">
                    {dateStr} {timeStr}
                  </span>

                  {msg.isPinned && (
                    <Pin className="w-3 h-3 text-amber-400 shrink-0 inline ml-1" />
                  )}
                </div>

                {/* Message Bubble */}
                <div
                  className={`relative max-w-[92%] sm:max-w-[82%] rounded-2xl p-3 sm:p-3.5 shadow-md text-xs sm:text-[13px] leading-relaxed break-words ${
                    isMsgModerator
                      ? isLight
                        ? 'bg-gradient-to-br from-emerald-50 via-teal-50 to-white border-2 border-emerald-500/80 text-slate-900 shadow-emerald-500/10'
                        : 'bg-gradient-to-br from-slate-900 via-emerald-950/40 to-slate-900 border-2 border-emerald-500/60 text-slate-100 shadow-emerald-500/20'
                      : isMsgAi
                      ? isLight
                        ? 'bg-gradient-to-br from-teal-50 via-cyan-50/50 to-white border-2 border-teal-400 text-slate-900 shadow-teal-500/10'
                        : 'bg-gradient-to-br from-slate-900 via-teal-950/40 to-slate-900 border-2 border-teal-500/60 text-slate-100 shadow-teal-500/10'
                      : isMsgAdmin
                      ? isLight
                        ? 'bg-gradient-to-br from-amber-50 via-amber-50/70 to-orange-50/40 border-2 border-amber-400/90 text-slate-950 shadow-md shadow-amber-500/10 font-normal'
                        : 'bg-gradient-to-br from-amber-950/40 via-slate-900 to-amber-950/30 border border-amber-500/40 text-amber-100'
                      : isSelf
                      ? isLight
                        ? 'bg-teal-600 text-white rounded-br-sm shadow-md'
                        : 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white rounded-br-sm shadow-md'
                      : isLight
                      ? 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm shadow-sm'
                      : 'bg-slate-900/90 border border-slate-800 text-slate-100 rounded-bl-sm'
                  }`}
                >
                  {/* Quoted Reply */}
                  {msg.replyTo && (
                    <div
                      className={`mb-2 p-2 rounded-xl text-[11px] border-l-2 ${
                        isSelf
                          ? 'bg-black/20 border-teal-300 text-teal-100'
                          : isMsgAdmin && isLight
                          ? 'bg-amber-100/70 border-amber-500 text-amber-950'
                          : isLight
                          ? 'bg-slate-100 border-teal-500 text-slate-600'
                          : 'bg-slate-800/80 border-teal-400 text-slate-300'
                      }`}
                    >
                      <div className={`font-bold text-[10px] mb-0.5 ${
                        isSelf ? 'text-teal-200' : isMsgAdmin && isLight ? 'text-amber-800' : 'text-teal-500'
                      }`}>
                        {msg.replyTo.userName}
                      </div>
                      <p className="line-clamp-2 italic opacity-90">{msg.replyTo.text}</p>
                    </div>
                  )}

                  {/* Masked Violation Banner */}
                  {isMasked && !isUnmasked ? (
                    <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-rose-400">
                        <AlertOctagon className="w-4 h-4 shrink-0 text-rose-400" />
                        <span>{language === 'ru' ? 'Сообщение скрыто модератором' : 'Message hidden by moderator'}</span>
                      </div>
                      <p className="text-[11px] text-rose-300/80">
                        {msg.moderationFlag?.reason || (language === 'ru' ? 'Нарушение правил общения' : 'Community rules violation')}
                      </p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => toggleUnmaskMessage(msg.id)}
                          className="mt-1 self-start px-2 py-0.5 rounded bg-rose-900/60 hover:bg-rose-900 text-[10px] font-bold text-rose-200 border border-rose-700/50 flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" />
                          <span>{language === 'ru' ? 'Показать оригинал (Админ)' : 'Show original text (Admin)'}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {isMasked && isUnmasked && (
                        <div className="mb-2 p-2 rounded-xl bg-rose-950/60 border border-rose-500/60 text-[11px] text-rose-300 flex items-center justify-between">
                          <span className="font-bold">⚠️ {language === 'ru' ? 'Оригинал скрытого сообщения:' : 'Original masked text:'}</span>
                          <button
                            type="button"
                            onClick={() => toggleUnmaskMessage(msg.id)}
                            className="text-[10px] underline hover:text-white"
                          >
                            {language === 'ru' ? 'Скрыть обратно' : 'Hide'}
                          </button>
                        </div>
                      )}
                      {/* Main Message Text */}
                      <div className={`whitespace-pre-wrap break-words ${
                        isMsgAdmin && isLight ? 'text-slate-950 font-normal leading-relaxed' : ''
                      }`}>
                        {renderChatMessageWithLinks(msg.text, {
                          enabled: settings.clickableLinksEnabled !== false,
                          isLight,
                          isOnAccentBg: isSelf && !isMsgAdmin && !isMsgAi && !isMsgModerator,
                          onJumpToMessage: jumpToMessageById
                        })}
                      </div>
                    </>
                  )}

                  {/* Reactions Display */}
                  {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                    <div className={`flex flex-wrap gap-1 mt-2 pt-1 border-t ${
                      isMsgAdmin && isLight ? 'border-amber-200/80' : isLight ? 'border-slate-200/80' : 'border-white/10'
                    }`}>
                      {Object.entries(msg.reactions).map(([emoji, userList]) => {
                        const count = Array.isArray(userList) ? userList.length : 0;
                        if (count === 0) return null;
                        const userHasReacted = Array.isArray(userList) &&
                          (userList.includes(currentUserId || '') || userList.includes(currentUserEmail || ''));

                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, emoji)}
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 border transition ${
                              userHasReacted
                                ? isLight
                                  ? 'bg-teal-100 border-teal-400 text-teal-900 shadow-sm'
                                  : 'bg-teal-500/25 border-teal-400 text-teal-300 shadow-sm'
                                : isLight
                                ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                                : 'bg-black/20 hover:bg-black/40 border-white/10 text-slate-300'
                            }`}
                          >
                            <span>{emoji}</span>
                            <span className="text-[10px]">{count}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Action Toolbar on message */}
                  <div
                    className={`mt-2 flex items-center justify-between gap-1 text-[10px] pt-1 border-t ${
                      isSelf
                        ? 'border-white/15 text-white/80'
                        : isMsgAdmin && isLight
                        ? 'border-amber-200/80 text-amber-900'
                        : isLight
                        ? 'border-slate-100 text-slate-600'
                        : 'border-slate-800 text-slate-400'
                    }`}
                  >
                    {/* View counter with participant list popover for admins (Счётчик просмотров сообщения) */}
                    <div
                      data-views-popup-container="true"
                      className="relative inline-flex items-center"
                      onMouseEnter={() => {
                        if (isAdmin) setHoveredViewMsgId(msg.id);
                      }}
                      onMouseLeave={() => setHoveredViewMsgId(prev => prev === msg.id ? null : prev)}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          if (!isAdmin) return;
                          e.stopPropagation();
                          setActiveViewsPopupMsgId(prev => prev === msg.id ? null : msg.id);
                        }}
                        className={`flex items-center gap-1 text-[10px] select-none py-0.5 px-1.5 rounded-md transition ${
                          isAdmin ? 'cursor-pointer' : 'cursor-default'
                        } ${
                          isSelf
                            ? isAdmin
                              ? 'text-white/90 bg-white/10 hover:bg-white/20'
                              : 'text-white/90 bg-white/10'
                            : isMsgAdmin && isLight
                            ? isAdmin
                              ? 'text-amber-950/90 bg-amber-100/80 hover:bg-amber-100 font-bold'
                              : 'text-amber-950/90 bg-amber-100/80 font-bold'
                            : isLight
                            ? isAdmin
                              ? 'text-slate-600 bg-slate-100/90 hover:bg-slate-200/80 font-medium'
                              : 'text-slate-600 bg-slate-100/90 font-medium'
                            : isAdmin
                            ? 'text-slate-400 bg-slate-800/60 hover:bg-slate-700/60 font-medium'
                            : 'text-slate-400 bg-slate-800/60 font-medium'
                        } ${
                          isAdmin && (activeViewsPopupMsgId === msg.id || hoveredViewMsgId === msg.id)
                            ? isLight
                              ? 'ring-1 ring-amber-400/80 bg-amber-50 text-amber-900 shadow-sm'
                              : 'ring-1 ring-amber-400/60 bg-amber-500/20 text-amber-300'
                            : ''
                        }`}
                        title={
                          isAdmin
                            ? language === 'ru'
                              ? `Просмотров: ${Math.max(1, msg.viewsCount || 0, getResolvedViewerList(msg).length)}. Наведите или нажмите, чтобы прокрутить полный список просмотревших`
                              : `Views: ${Math.max(1, msg.viewsCount || 0, getResolvedViewerList(msg).length)}. Hover or tap to scroll full viewers list`
                            : undefined
                        }
                      >
                        <Eye className="w-3 h-3 opacity-75 shrink-0" />
                        <span className="font-mono text-[10px] font-semibold">
                          {Math.max(1, msg.viewsCount || 0, getResolvedViewerList(msg).length)}
                        </span>
                      </button>
                      {isAdmin && renderViewsPopover(msg, false, isSelf, msgIndex <= 1)}
                    </div>

                    <div className="flex items-center gap-1.5 ml-auto">
                      {/* Open Message Tools Popup Modal (Написать, Ответить, Лайки, Удалить) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteMsgId(null);
                          setActiveMessageMenuId(msg.id);
                        }}
                        className={`px-2 py-0.5 rounded-md flex items-center gap-1 text-[10px] font-semibold transition cursor-pointer ${
                          isSelf
                            ? 'bg-white/15 hover:bg-white/25 text-white'
                            : isMsgAdmin && isLight
                            ? 'bg-amber-200/60 hover:bg-amber-200 text-amber-950 font-bold'
                            : isLight
                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
                        }`}
                        title={language === 'ru' ? 'Открыть инструменты сообщения (Написать, Ответить, Лайки, Удалить)' : 'Open message tools (Write, Reply, Likes, Delete)'}
                      >
                        <MoreVertical className="w-3 h-3 shrink-0" />
                        <span>{language === 'ru' ? 'Действия' : 'Actions'}</span>
                      </button>

                      {/* Open Separate Moderator Actions Popup Modal (Admin only) */}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteMsgId(null);
                            setWarnFormMsgId(null);
                            setWarnReasonInput(language === 'ru' ? 'Нарушение правил общения в чате сообщества' : 'Community rules violation');
                            setModeratorActionMsgId(msg.id);
                          }}
                          className={`px-1.5 py-0.5 rounded-md flex items-center gap-1 text-[10px] font-bold transition cursor-pointer ${
                            isLight
                              ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 border border-amber-500/40'
                              : 'bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-500/30'
                          }`}
                          title={language === 'ru' ? 'Действия модератора (всплывающее окно)' : 'Moderator actions (popup)'}
                        >
                          <Shield className="w-3 h-3 shrink-0" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
        {/* AI Typing Indicator */}
        {isAiThinking && (
          <div className="flex items-center gap-2 py-1.5 px-3 rounded-2xl bg-teal-500/10 border border-teal-500/30 text-teal-300 text-xs w-fit animate-pulse">
            <Bot className="w-4 h-4 text-teal-400 animate-spin" />
            <span className="font-medium">
              {language === 'ru' ? 'DiabaAI формирует ответ...' : 'DiabaAI is generating a response...'}
            </span>
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          </div>
        )}

        {/* User Typing Indicator in chat */}
        {otherTypingUsers.length > 0 && (
          <div
            id="chat-users-typing-container"
            className={`flex items-center gap-2 py-1.5 px-3.5 rounded-2xl border text-xs w-fit animate-fade-in ${
              isLight
                ? 'bg-teal-50 border-teal-200 text-teal-900 shadow-sm'
                : 'bg-slate-900 border-teal-500/40 text-teal-300 shadow-sm'
            }`}
          >
            <div className="w-5 h-5 rounded-full bg-teal-500/20 text-teal-400 flex items-center justify-center font-bold text-[10px] shrink-0">
              ✍️
            </div>
            <span className="font-bold">
              {otherTypingUsers.length === 1
                ? `${otherTypingUsers[0].userName} ${language === 'ru' ? 'пишет сообщение...' : 'is typing a message...'}`
                : `${otherTypingUsers.map(u => u.userName).join(', ')} ${language === 'ru' ? 'пишут сообщения...' : 'are typing messages...'}`}
            </span>
            <div className="flex items-center gap-0.5 ml-1">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* INPUT FORM & CONTROLS */}
      <footer id="community-chat-input-bar" className="mt-3 shrink-0">
        {banStatus.isBanned ? (
          <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-3">
            <UserX className="w-5 h-5 text-rose-400 shrink-0" />
            <div>
              <p className="font-bold">
                {language === 'ru' ? 'Вы заблокированы в чате' : 'You are banned from chat'}
              </p>
              <p className="text-[11px] opacity-90 mt-0.5">
                {banStatus.banInfo?.reason || (language === 'ru' ? 'Нарушение правил' : 'Rules violation')}
                {banStatus.banInfo?.expiresAt && ` • до ${new Date(banStatus.banInfo.expiresAt).toLocaleString('ru-RU')}`}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Informational hint above input for users without a name */}
            {!hasProfileName && !isAdmin && (
              <div
                id="chat-input-name-required-hint"
                className={`px-3.5 py-2 rounded-2xl border flex items-center justify-between text-xs gap-3 ${
                  isLight
                    ? 'bg-amber-100/90 border-amber-300 text-amber-950'
                    : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <UserX className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">
                    {language === 'ru'
                      ? 'Для отправки сообщений требуется указать ваше имя в профиле'
                      : 'To post messages, specify your name in profile'}
                  </span>
                </div>
                {onNavigateToSettings && (
                  <button
                    type="button"
                    onClick={onNavigateToSettings}
                    className="font-bold shrink-0 text-amber-500 hover:text-amber-400 flex items-center gap-1 cursor-pointer hover:underline"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>{language === 'ru' ? 'В Настройки' : 'Settings'}</span>
                  </button>
                )}
              </div>
            )}

            {/* Quick AI Suggestions & Helper Chips */}
            {settings.aiAssistantEnabled !== false && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] no-scrollbar">
                <span className="text-[10px] font-bold text-teal-400/80 flex items-center gap-1 shrink-0">
                  <Bot className="w-3 h-3 text-teal-400" />
                  {language === 'ru' ? 'ИИ Ассистент:' : 'AI:'}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    if (!hasProfileName && !isAdmin) {
                      triggerNameBlockedNoticeInChat();
                      return;
                    }
                    setInputText('@DiabaAI ');
                  }}
                  className="px-2.5 py-1 rounded-full bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 text-teal-300 font-semibold shrink-0 transition flex items-center gap-1 active:scale-95"
                >
                  <Sparkles className="w-3 h-3 text-cyan-400" />
                  <span>@DiabaAI</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!hasProfileName && !isAdmin) {
                      triggerNameBlockedNoticeInChat();
                      return;
                    }
                    handleAskAiDirect(
                      language === 'ru'
                        ? 'Посчитай ХЕ (хлебные единицы) для порции: гречка 150г, котлета куриная 100г, огурец 80г. Распиши расчет.'
                        : 'Calculate bread units (XE) for: 150g buckwheat, 100g chicken patty, 80g cucumber.'
                    );
                  }}
                  className="px-2.5 py-1 rounded-full bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-slate-300 font-medium shrink-0 transition flex items-center gap-1 active:scale-95"
                >
                  <span>🥣</span>
                  <span>{language === 'ru' ? 'Пример расчета ХЕ' : 'XE Calculation'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!hasProfileName && !isAdmin) {
                      triggerNameBlockedNoticeInChat();
                      return;
                    }
                    handleAskAiDirect(
                      language === 'ru'
                        ? 'Какие перекусы имеют минимальное влияние на уровень сахара в крови при диабете?'
                        : 'What snacks have minimal impact on blood sugar in diabetes?'
                    );
                  }}
                  className="px-2.5 py-1 rounded-full bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-slate-300 font-medium shrink-0 transition flex items-center gap-1 active:scale-95"
                >
                  <span>🥑</span>
                  <span>{language === 'ru' ? 'Безопасные перекусы' : 'Low GI Snacks'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!hasProfileName && !isAdmin) {
                      triggerNameBlockedNoticeInChat();
                      return;
                    }
                    handleAskAiDirect(
                      language === 'ru'
                        ? 'Дай краткий совет по предотвращению гипогликемии после вечерней тренировки или прогулки.'
                        : 'Tips for preventing hypoglycemia after evening exercise.'
                    );
                  }}
                  className="px-2.5 py-1 rounded-full bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-slate-300 font-medium shrink-0 transition flex items-center gap-1 active:scale-95"
                >
                  <span>🏃‍♂️</span>
                  <span>{language === 'ru' ? 'Спорт и сахар' : 'Exercise tips'}</span>
                </button>
              </div>
            )}

            {/* Replying To snippet */}
            {replyingTo && (
              <div className={`p-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                isLight ? 'bg-slate-100 border-slate-300 text-slate-700' : 'bg-slate-800/80 border-slate-700 text-slate-200'
              }`}>
                <div className="flex items-center gap-2 min-w-0">
                  <Reply className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  <span className="font-bold text-teal-400">{replyingTo.userName}:</span>
                  <span className="truncate opacity-80">{replyingTo.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="p-1 hover:text-rose-400"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Active Voice Input Status Bar */}
            {(isListening || isTranscribing || speechStatus) && (
              <div
                id="chat-voice-input-status-bar"
                className={`px-3.5 py-2 rounded-2xl border flex items-center justify-between text-xs gap-3 shadow-sm animate-fade-in ${
                  isListening
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : isTranscribing
                    ? 'bg-teal-500/15 border-teal-500/40 text-teal-300'
                    : isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-700'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isListening ? (
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
                    </span>
                  ) : isTranscribing ? (
                    <RefreshCw className="w-3.5 h-3.5 text-teal-400 animate-spin shrink-0" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                  <span className="font-semibold truncate">
                    {speechStatus || (isListening ? (language === 'ru' ? 'Идет запись... Говорите в микрофон' : 'Listening... Speak now') : '')}
                  </span>
                </div>
                {isListening && (
                  <button
                    type="button"
                    onClick={stopAllRecording}
                    className="px-2.5 py-1 rounded-xl bg-rose-500/30 hover:bg-rose-500/50 text-rose-200 font-bold text-xs shrink-0 transition cursor-pointer"
                  >
                    {language === 'ru' ? 'Готово' : 'Done'}
                  </button>
                )}
              </div>
            )}

            {/* Input & Send Form */}
            <form
              onSubmit={(e) => handleSendMessage(e)}
              className={`p-2 sm:p-2.5 rounded-2xl border flex items-end gap-2 shadow-sm ${
                isLight ? 'bg-white border-slate-300' : 'bg-slate-900 border-slate-800'
              }`}
            >
              {/* Emoji quick inserts */}
              <div className="hidden sm:flex items-center gap-1 pb-1 text-base">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => {
                      if (!hasProfileName && !isAdmin) {
                        triggerNameBlockedNoticeInChat();
                        return;
                      }
                      if (em === '🤖') {
                        setInputText(prev => prev.includes('@DiabaAI') ? prev : `@DiabaAI ${prev}`.trim());
                      } else {
                        setInputText(prev => prev + em);
                      }
                    }}
                    className="hover:scale-125 transition px-1 cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>

              {/* Textarea */}
              <textarea
                ref={textareaRef}
                value={inputText}
                onChange={(e) => {
                  handleInputChange(e.target.value);
                  if (!hasProfileName && !isAdmin && localSystemNotices.length === 0) {
                    triggerNameBlockedNoticeInChat();
                  }
                }}
                onFocus={() => {
                  if (!hasProfileName && !isAdmin) {
                    triggerNameBlockedNoticeInChat();
                  }
                }}
                onClick={() => {
                  if (!hasProfileName && !isAdmin) {
                    triggerNameBlockedNoticeInChat();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                disabled={isSending || (settings.isLocked && !isAdmin)}
                placeholder={
                  isListening
                    ? (language === 'ru' ? '🎙️ Слушаю... говорите текст сообщения' : '🎙️ Listening... speak your message')
                    : settings.isLocked && !isAdmin
                    ? (language === 'ru' ? 'Чат временно закрыт администратором...' : 'Chat is currently locked...')
                    : !hasProfileName && !isAdmin
                    ? (language === 'ru' ? 'Напишите сообщение... (для отправки требуется указать имя в Настройках)' : 'Type a message... (name required in Settings to send)')
                    : slowModeCountdown > 0 && !isAdmin
                    ? (language === 'ru' ? `Медленный режим: подождите ${slowModeCountdown} сек...` : `Slow mode: wait ${slowModeCountdown}s...`)
                    : (language === 'ru' ? 'Сообщение в чат или спросите @DiabaAI... (Enter — отправить)' : 'Message or ask @DiabaAI... (Enter to send)')
                }
                rows={1}
                className="flex-1 bg-transparent resize-none py-1.5 px-2 text-xs sm:text-sm outline-none max-h-32 min-h-[38px] placeholder:text-slate-500"
              />

              {/* Slow mode countdown badge */}
              {slowModeCountdown > 0 && !isAdmin && (
                <div className="flex items-center gap-1 text-[11px] font-bold text-amber-400 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30">
                  <Clock className="w-3 h-3" />
                  <span>{slowModeCountdown}s</span>
                </div>
              )}

              {/* Voice Input Microphone Button */}
              <button
                type="button"
                id="btn-community-chat-voice-input"
                onClick={toggleListening}
                disabled={isSending || (settings.isLocked && !isAdmin)}
                title={
                  isListening
                    ? (language === 'ru' ? 'Остановить запись голоса' : 'Stop voice recording')
                    : isTranscribing
                    ? (language === 'ru' ? 'Расшифровка аудио...' : 'Transcribing audio...')
                    : (language === 'ru' ? 'Голосовой ввод (нажмите и говорите)' : 'Voice input (click to speak)')
                }
                className={`p-2.5 rounded-xl border transition flex items-center justify-center cursor-pointer shrink-0 shadow-sm ${
                  isListening
                    ? 'bg-rose-500 text-white border-rose-400 animate-pulse shadow-lg shadow-rose-500/30 ring-2 ring-rose-400/50 active:scale-95'
                    : isTranscribing
                    ? 'bg-teal-500/20 text-teal-300 border-teal-500/40 animate-pulse'
                    : isLight
                    ? 'bg-slate-100 hover:bg-teal-50 hover:text-teal-600 text-slate-600 border-slate-200 hover:border-teal-300 active:scale-95'
                    : 'bg-slate-800 hover:bg-teal-500/20 hover:text-teal-300 text-slate-400 border-slate-700/60 hover:border-teal-500/40 active:scale-95'
                }`}
              >
                {isTranscribing ? (
                  <RefreshCw className="w-4 h-4 text-teal-400 animate-spin" />
                ) : isListening ? (
                  <Mic className="w-4 h-4 text-white animate-bounce" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>

              {/* Ask AI button if text is entered */}
              {inputText.trim() && settings.aiAssistantEnabled !== false && (
                <button
                  type="button"
                  onClick={() => handleSendMessage(undefined, true)}
                  disabled={isSending}
                  title={language === 'ru' ? 'Спросить ИИ-Ассистента' : 'Ask AI Assistant'}
                  className="p-2.5 rounded-xl bg-gradient-to-r from-teal-500/20 to-cyan-500/20 hover:from-teal-500/30 hover:to-cyan-500/30 text-teal-300 border border-teal-500/40 transition flex items-center justify-center cursor-pointer shrink-0 shadow-sm"
                >
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                </button>
              )}

              {/* Send Button */}
              <button
                type="submit"
                id="btn-community-chat-send"
                disabled={isSending || !inputText.trim() || (settings.isLocked && !isAdmin) || (slowModeCountdown > 0 && !isAdmin)}
                className={`p-2.5 rounded-xl font-bold transition flex items-center justify-center cursor-pointer shrink-0 ${
                  inputText.trim() && (!settings.isLocked || isAdmin) && (slowModeCountdown === 0 || isAdmin)
                    ? !hasProfileName && !isAdmin
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md active:scale-95'
                      : 'bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 shadow-md active:scale-95'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
                title={language === 'ru' ? 'Отправить (Enter)' : 'Send (Enter)'}
              >
                {isSending ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          </div>
        )}
      </footer>

      {/* ==================================================== */}
      {/* MODAL 1: RULES MODAL */}
      {/* ==================================================== */}
      {showRulesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
          <div className={`w-full max-w-md rounded-3xl border p-5 shadow-2xl ${
            isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-slate-900 border-slate-700 text-slate-100'
          }`}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-700/50 mb-3">
              <div className="flex items-center gap-2">
                <Info className="w-5 h-5 text-teal-400" />
                <h3 className="font-bold text-sm sm:text-base">
                  {language === 'ru' ? 'Правила чата DiabaAI' : 'DiabaAI Chat Rules'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed max-h-96 overflow-y-auto pr-1">
              <div className="p-3 rounded-2xl bg-teal-500/10 border border-teal-500/20 text-teal-300">
                <p className="font-bold mb-1">
                  {language === 'ru' ? 'Медицинское предупреждение:' : 'Medical Disclaimer:'}
                </p>
                <p>
                  {language === 'ru'
                    ? 'Советы участников чата не являются медицинской консультацией. Всегда согласовывайте изменения терапии и дозировок инсулина с лечащим врачом.'
                    : 'User tips are not medical advice. Always consult your endocrinologist regarding medication and insulin adjustments.'}
                </p>
              </div>

              <div className="whitespace-pre-wrap font-medium">
                {settings.rulesText}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-700/50 flex justify-end">
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="px-4 py-2 rounded-xl bg-teal-500 text-slate-950 font-bold text-xs"
              >
                {language === 'ru' ? 'Понятно' : 'Understood'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 2: ADMIN MODERATOR CONTROL PANEL */}
      {/* ==================================================== */}
      {showAdminModal && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-2xl rounded-3xl border border-amber-500/30 bg-slate-900 text-slate-100 p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-amber-300">
                    {language === 'ru' ? 'Панель управления чатом (Администратор)' : 'Chat Moderation Panel (Admin)'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {language === 'ru' ? 'Полный контроль над сообщениями, пользователями и правилами' : 'Full control over messages, users and rules'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5 text-xs">
              {/* 1. Chat Lock & Slow Mode */}
              <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-3">
                <h4 className="font-bold text-sm text-slate-200 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-teal-400" />
                  {language === 'ru' ? 'Режимы доступа и защита от спама' : 'Access Modes & Anti-Spam'}
                </h4>

                {/* Read-Only toggle */}
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div>
                    <p className="font-bold text-slate-200">
                      {language === 'ru' ? 'Режим «Только чтение»' : 'Read-Only Mode'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {language === 'ru' ? 'Запретить обычным пользователям отправлять сообщения' : 'Disable sending messages for non-admin users'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextVal = !modIsLocked;
                      setModIsLocked(nextVal);
                      updateSettingsDirectly({ isLocked: nextVal });
                    }}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition ${
                      modIsLocked
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {modIsLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    <span>{modIsLocked ? (language === 'ru' ? 'Включен' : 'Active') : (language === 'ru' ? 'Выключен' : 'Disabled')}</span>
                  </button>
                </div>

                {/* Slow Mode selection */}
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div className="flex items-center justify-between mb-2">
                    <p className="font-bold text-slate-200">
                      {language === 'ru' ? 'Медленный режим (задержка между сообщениями)' : 'Slow Mode (delay between messages)'}
                    </p>
                    <span className="font-mono text-teal-400 font-bold">{modSlowMode}s</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[0, 10, 30, 60, 120].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => {
                          setModSlowMode(sec);
                          updateSettingsDirectly({ slowModeSeconds: sec });
                        }}
                        className={`py-1.5 px-2 rounded-lg font-bold text-[11px] transition ${
                          modSlowMode === sec
                            ? 'bg-teal-500 text-slate-950 font-black'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {sec === 0 ? (language === 'ru' ? 'Выкл' : 'Off') : `${sec}с`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Clickable Hyperlinks Permission (Admin Only: Community Chat & Support Chat) */}
                <div className="p-3 rounded-xl bg-slate-900/90 border border-emerald-500/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-100 flex items-center gap-1.5">
                        <Link2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>
                          {language === 'ru'
                            ? 'Кликабельные гиперссылки в чатах'
                            : 'Clickable Hyperlinks in Chats'}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {language === 'ru'
                          ? 'Разрешает делать ссылки активными в общем чате и в чате техподдержки (управляет только администратор)'
                          : 'Allows clickable links in Community Chat and Support Chat (administrator only)'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isSavingSetting}
                      onClick={() => {
                        const nextVal = !modClickableLinksEnabled;
                        setModClickableLinksEnabled(nextVal);
                        updateSettingsDirectly({ clickableLinksEnabled: nextVal });
                      }}
                      className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition shrink-0 cursor-pointer disabled:opacity-60 ${
                        modClickableLinksEnabled
                          ? 'bg-emerald-500 text-slate-950 font-black'
                          : 'bg-slate-800 text-slate-400 border border-slate-700'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>
                        {modClickableLinksEnabled
                          ? (language === 'ru' ? 'Разрешены' : 'Enabled')
                          : (language === 'ru' ? 'Отключены' : 'Disabled')}
                      </span>
                    </button>
                  </div>
                </div>

                {/* AI Assistant in Chat Settings */}
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-slate-200 flex items-center gap-1.5">
                        <Bot className="w-4 h-4 text-teal-400" />
                        {language === 'ru' ? 'ИИ-Ассистент DiabaAI в чате' : 'DiabaAI Assistant in Chat'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {language === 'ru' ? 'Разрешить участникам задавать вопросы ИИ прямо в общем чате' : 'Allow members to ask AI in community chat'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const nextVal = !modAiEnabled;
                        setModAiEnabled(nextVal);
                        updateSettingsDirectly({ aiAssistantEnabled: nextVal });
                      }}
                      className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition ${
                        modAiEnabled
                          ? 'bg-teal-500 text-slate-950 font-black'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>{modAiEnabled ? (language === 'ru' ? 'Включен' : 'Enabled') : (language === 'ru' ? 'Выключен' : 'Disabled')}</span>
                    </button>
                  </div>

                  {modAiEnabled && (
                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                      <div>
                        <p className="font-bold text-slate-200">
                          {language === 'ru' ? 'Автоответчик при упоминании (@DiabaAI)' : 'Auto-respond on @mentions'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {language === 'ru' ? 'ИИ сразу генерирует ответ на вопросы по диабету, питанию и ХЕ' : 'Generates responses on diabetes, food and XE'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !modAiAutoRespond;
                          setModAiAutoRespond(nextVal);
                          updateSettingsDirectly({ aiAutoRespond: nextVal });
                        }}
                        className={`px-2.5 py-1 rounded-lg font-bold text-xs transition ${
                          modAiAutoRespond
                            ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {modAiAutoRespond ? (language === 'ru' ? 'Активно' : 'Active') : (language === 'ru' ? 'Откл' : 'Off')}
                      </button>
                    </div>
                  )}
                </div>

                {/* Rules Editor */}
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
                  <p className="font-bold text-slate-200 mb-1">
                    {language === 'ru' ? 'Текст правил сообщества' : 'Community Rules Text'}
                  </p>
                  <textarea
                    value={modRules}
                    onChange={(e) => setModRules(e.target.value)}
                    rows={3}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs outline-none text-slate-200 resize-none"
                  />
                </div>

                {/* Admin Message & Notification Delivery Policy */}
                <div className="p-3.5 rounded-xl bg-slate-900/90 border border-teal-500/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-teal-300 flex items-center gap-1.5">
                        <Bell className="w-4 h-4 text-teal-400" />
                        {language === 'ru'
                          ? 'Доставка сообщений и уведомлений пользователям'
                          : 'Message & Notification Delivery Policy'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {language === 'ru'
                          ? 'Управляет тем, как новые сообщения приходят всем пользователям (с учётом их личных настроек)'
                          : 'Controls how messages and push alerts are delivered to all users'}
                      </p>
                    </div>
                  </div>

                  {/* Policy Selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {([
                      {
                        id: 'all_messages',
                        labelRu: '💬 Все сообщения (Пользователи + Админы)',
                        labelEn: '💬 All Messages (Users + Admins)'
                      },
                      {
                        id: 'admin_and_mentions',
                        labelRu: '🎯 Админы и @ответы пользователям',
                        labelEn: '🎯 Admins & @Replies Only'
                      },
                      {
                        id: 'admin_only',
                        labelRu: '👑 Только сообщения администраторов',
                        labelEn: '👑 Administrator Messages Only'
                      },
                      {
                        id: 'muted',
                        labelRu: '🔕 Беззвучный режим (без оповещений)',
                        labelEn: '🔕 Muted (No Push/Sound Alerts)'
                      }
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setModNotificationPolicy(opt.id);
                          updateSettingsDirectly({ adminNotificationPolicy: opt.id });
                        }}
                        className={`p-2 rounded-lg text-left font-bold text-[11px] border transition cursor-pointer ${
                          modNotificationPolicy === opt.id
                            ? 'bg-teal-500/20 border-teal-400 text-teal-200 shadow-sm'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {language === 'ru' ? opt.labelRu : opt.labelEn}
                      </button>
                    ))}
                  </div>

                  {/* Web Push Broadcast & Official Announcement Priority Toggles */}
                  <div className="space-y-2 pt-1 border-t border-slate-800">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-bold text-slate-200 text-xs">
                          {language === 'ru' ? 'Web Push уведомления всем участникам чата' : 'Web Push Broadcast to All Members'}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {language === 'ru'
                            ? 'Отправлять Push на заблокированный экран подписчикам при новых сообщениях'
                            : 'Send lock-screen Web Push on new chat messages'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !modAllowWebPush;
                          setModAllowWebPush(nextVal);
                          updateSettingsDirectly({ allowWebPushBroadcast: nextVal });
                        }}
                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition cursor-pointer ${
                          modAllowWebPush
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {modAllowWebPush ? (language === 'ru' ? 'Включено' : 'Enabled') : (language === 'ru' ? 'Откл' : 'Off')}
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-bold text-slate-200 text-xs">
                          {language === 'ru' ? 'Приоритет официальных объявлений админов' : 'Priority Admin Announcements'}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {language === 'ru'
                            ? 'Закреплённые объявления админов приходят всем пользователям'
                            : 'Official pinned admin broadcasts always notify users'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !modBroadcastOverride;
                          setModBroadcastOverride(nextVal);
                          updateSettingsDirectly({ adminBroadcastOverride: nextVal });
                        }}
                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition cursor-pointer ${
                          modBroadcastOverride
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {modBroadcastOverride ? (language === 'ru' ? 'Активно' : 'Active') : (language === 'ru' ? 'Откл' : 'Off')}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 font-black text-xs shadow-md"
                  >
                    {language === 'ru' ? 'Сохранить настройки' : 'Save Settings'}
                  </button>
                </div>
              </div>

              {/* 2. AI Chat Moderator Section */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-950/40 via-slate-800/80 to-teal-950/40 border border-emerald-500/40 space-y-3.5 shadow-lg">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-emerald-300">
                        {language === 'ru' ? 'ИИ-Модератор чата DiabaAI' : 'DiabaAI Chat Moderator'}
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        {language === 'ru' ? 'Контроль мата, угроз, агрессии, пресечение и разряжение споров' : 'Auto-moderation of profanity, threats, tension de-escalation'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextVal = !modAiModeratorEnabled;
                      setModAiModeratorEnabled(nextVal);
                      updateSettingsDirectly({ aiModeratorEnabled: nextVal });
                    }}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition ${
                      modAiModeratorEnabled
                        ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{modAiModeratorEnabled ? (language === 'ru' ? 'Включен' : 'Enabled') : (language === 'ru' ? 'Выключен' : 'Disabled')}</span>
                  </button>
                </div>

                {modAiModeratorEnabled && (
                  <div className="space-y-2.5 pt-1">
                    {/* Auto-block profanity and severe threats */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                      <div>
                        <p className="font-bold text-slate-200">
                          {language === 'ru' ? 'Авто-скрытие ненормативной лексики и угроз' : 'Auto-block profanity and threats'}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {language === 'ru' ? 'Скрывает сообщение, выдает страйк (3 страйка = авто-бан на 1 час)' : 'Masks message & issues a strike (3 strikes = 1h ban)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !modAutoBlockSevere;
                          setModAutoBlockSevere(nextVal);
                          updateSettingsDirectly({ autoBlockSevere: nextVal });
                        }}
                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition ${
                          modAutoBlockSevere
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {modAutoBlockSevere ? (language === 'ru' ? 'Активно' : 'Active') : (language === 'ru' ? 'Откл' : 'Off')}
                      </button>
                    </div>

                    {/* Auto de-escalate tension and disputes */}
                    <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                      <div>
                        <p className="font-bold text-slate-200">
                          {language === 'ru' ? 'Пресечение и разряжение накалённых споров' : 'De-escalate tension and arguments'}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {language === 'ru' ? 'ИИ вмешивается вежливо и разряжает эмоциональный накал' : 'AI intervenes politely to calm participants'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !modAutoDeescalateTension;
                          setModAutoDeescalateTension(nextVal);
                          updateSettingsDirectly({ autoDeescalateTension: nextVal });
                        }}
                        className={`px-2.5 py-1 rounded-lg font-bold text-[11px] transition ${
                          modAutoDeescalateTension
                            ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {modAutoDeescalateTension ? (language === 'ru' ? 'Активно' : 'Active') : (language === 'ru' ? 'Откл' : 'Off')}
                      </button>
                    </div>

                    {/* Moderation Sensitivity */}
                    <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                      <div className="flex items-center justify-between mb-1.5">
                        <p className="font-bold text-slate-200">
                          {language === 'ru' ? 'Уровень строгости фильтрации' : 'Moderation Sensitivity'}
                        </p>
                        <span className="font-mono text-emerald-400 font-bold text-[11px]">
                          {modSensitivity === 'strict' ? (language === 'ru' ? 'Строгий' : 'Strict') :
                           modSensitivity === 'medium' ? (language === 'ru' ? 'Средний' : 'Medium') :
                           (language === 'ru' ? 'Мягкий' : 'Relaxed')}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['relaxed', 'medium', 'strict'] as const).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => {
                              setModSensitivity(lvl);
                              updateSettingsDirectly({ moderationSensitivity: lvl });
                            }}
                            className={`py-1 px-2 rounded-lg font-bold text-[11px] transition ${
                              modSensitivity === lvl
                                ? 'bg-emerald-500 text-slate-950 font-black'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {lvl === 'relaxed' ? (language === 'ru' ? 'Мягкий' : 'Relaxed') :
                             lvl === 'medium' ? (language === 'ru' ? 'Средний' : 'Medium') :
                             (language === 'ru' ? 'Строгий' : 'Strict')}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Quick Manual Interventions */}
                    <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                      <p className="font-bold text-slate-200 mb-1.5">
                        {language === 'ru' ? 'Быстрое вмешательство ИИ-Модератора в чат:' : 'Quick AI Moderator Intervention:'}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isTriggeringIntervention}
                          onClick={() => handleTriggerIntervention('calm_down')}
                          className="px-3 py-2 rounded-xl bg-gradient-to-r from-teal-500/20 to-emerald-500/20 hover:from-teal-500/30 hover:to-emerald-500/30 text-emerald-300 border border-emerald-500/30 font-bold text-[11px] flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <HeartHandshake className="w-3.5 h-3.5" />
                          <span>{language === 'ru' ? '🕊️ Разрядить обстановку' : 'Calm Conversation'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isTriggeringIntervention}
                          onClick={() => handleTriggerIntervention('remind_rules')}
                          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-bold text-[11px] flex items-center justify-center gap-1.5 disabled:opacity-50"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>{language === 'ru' ? '🛡️ Напомнить правила' : 'Remind Rules'}</span>
                        </button>
                      </div>
                    </div>

                    {/* View Audit Logs and Strikes */}
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          fetchModerationLogs();
                          setShowModAuditModal(true);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 font-bold text-[11px] flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{language === 'ru' ? 'Журнал аудита нарушений и страйки' : 'View Audit Logs & Strikes'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveSettings}
                        className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-xs shadow-md"
                      >
                        {language === 'ru' ? 'Сохранить' : 'Save'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Official Announcement Creator */}
              <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-3">
                <h4 className="font-bold text-sm text-slate-200 flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-amber-400" />
                  {language === 'ru' ? 'Опубликовать официальное объявление' : 'Post Official Announcement'}
                </h4>
                <p className="text-[11px] text-slate-400">
                  {language === 'ru' ? 'Сообщение будет отправлено от имени Администрации и автоматически закреплено вверху чата.' : 'Will be sent as Admin and automatically pinned to the top.'}
                </p>
                <textarea
                  value={modAnnouncementText}
                  onChange={(e) => setModAnnouncementText(e.target.value)}
                  placeholder={language === 'ru' ? 'Введите текст объявления...' : 'Enter announcement text...'}
                  rows={3}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs outline-none text-slate-200 resize-none"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handlePostAnnouncement}
                    disabled={!modAnnouncementText.trim()}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs disabled:opacity-50"
                  >
                    {language === 'ru' ? 'Опубликовать и закрепить' : 'Post & Pin'}
                  </button>
                </div>
              </div>

              {/* 3. Blacklist / Banned Users */}
              <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-3">
                <h4 className="font-bold text-sm text-slate-200 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <UserX className="w-4 h-4 text-rose-400" />
                    {language === 'ru' ? 'Черный список / Заблокированные пользователи' : 'Banned Users'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-900 font-mono text-[10px] text-slate-400">
                    {bannedUsers.length}
                  </span>
                </h4>

                {bannedUsers.length === 0 ? (
                  <p className="text-[11px] text-slate-500 italic py-2 text-center">
                    {language === 'ru' ? 'Нет заблокированных пользователей' : 'No banned users'}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {bannedUsers.map((bUser) => (
                      <div
                        key={bUser.userId || bUser.userEmail}
                        className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-200 truncate">
                            {bUser.userName} {bUser.userEmail && `(${bUser.userEmail})`}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {bUser.reason} • {bUser.expiresAt ? `до ${new Date(bUser.expiresAt).toLocaleDateString('ru-RU')}` : 'бессрочно'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUnbanUser(bUser)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold shrink-0"
                        >
                          {language === 'ru' ? 'Разблокировать' : 'Unban'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Clear Chat Actions */}
              <div className="p-4 rounded-2xl bg-rose-950/20 border border-rose-500/30 space-y-3">
                <h4 className="font-bold text-sm text-rose-300 flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-rose-400" />
                  {language === 'ru' ? 'Очистка истории сообщений' : 'Clear Message History'}
                </h4>
                <p className="text-[11px] text-rose-300/80">
                  {language === 'ru'
                    ? 'Удаляет старые сообщения из базы данных. Используйте при необходимости полной очистки.'
                    : 'Removes old messages from DB. Use when needed.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleClearChat(true)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
                  >
                    {language === 'ru' ? 'Очистить (сохранив закреп)' : 'Clear (keep pinned)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleClearChat(false)}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs"
                  >
                    {language === 'ru' ? 'Удалить ВСЕ сообщения' : 'Delete ALL messages'}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {isSavingSetting && (
                  <span className="text-teal-400 text-xs flex items-center gap-1.5 animate-pulse font-medium">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    {language === 'ru' ? 'Синхронизация...' : 'Syncing...'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  disabled={isSavingSetting}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-black text-xs shadow-md flex items-center gap-1.5 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{language === 'ru' ? 'Сохранить все настройки' : 'Save All Settings'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdminModal(false)}
                  className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition cursor-pointer"
                >
                  {language === 'ru' ? 'Закрыть панель' : 'Close Panel'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 3: BAN USER MODAL */}
      {/* ==================================================== */}
      {banModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-md rounded-3xl border border-rose-500/40 bg-slate-900 text-slate-100 p-5 shadow-2xl">
            <div className="flex items-center gap-2.5 mb-3 text-rose-400">
              <UserX className="w-5 h-5 shrink-0" />
              <h3 className="font-bold text-base">
                {language === 'ru' ? 'Блокировка пользователя' : 'Ban User'}
              </h3>
            </div>

            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 mb-4 text-xs">
              <p className="font-bold text-slate-200">{banModalTarget.userName}</p>
              {banModalTarget.userEmail && (
                <p className="text-[11px] text-slate-400">{banModalTarget.userEmail}</p>
              )}
            </div>

            <div className="space-y-3 text-xs mb-4">
              {/* Duration */}
              <div>
                <label className="block font-bold text-slate-300 mb-1.5">
                  {language === 'ru' ? 'Срок блокировки:' : 'Ban duration:'}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { label: '1 час', val: 60 },
                    { label: '24 часа', val: 1440 },
                    { label: '7 дней', val: 10080 },
                    { label: '30 дней', val: 43200 },
                    { label: 'Навсегда', val: 0 }
                  ].map((dur) => (
                    <button
                      key={dur.val}
                      type="button"
                      onClick={() => setBanDurationMinutes(dur.val)}
                      className={`py-1.5 px-2 rounded-lg font-bold text-[11px] transition ${
                        banDurationMinutes === dur.val
                          ? 'bg-rose-500 text-white font-black'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {dur.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reason */}
              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  {language === 'ru' ? 'Причина блокировки:' : 'Reason:'}
                </label>
                <input
                  type="text"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-slate-100 outline-none"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {['Спам / реклама', 'Оскорбления', 'Флуд', 'Ложные медсоветы'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setBanReason(chip)}
                      className="px-2 py-0.5 rounded-md bg-slate-800 text-[10px] text-slate-400 hover:text-white"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Delete messages checkbox */}
              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={banDeleteMessages}
                  onChange={(e) => setBanDeleteMessages(e.target.checked)}
                  className="rounded text-rose-500"
                />
                <span className="text-[11px] text-slate-300">
                  {language === 'ru' ? 'Удалить все сообщения этого пользователя' : 'Delete all messages by this user'}
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setBanModalTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs"
              >
                {language === 'ru' ? 'Отмена' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleExecuteBan}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs shadow-md"
              >
                {language === 'ru' ? 'Заблокировать' : 'Confirm Ban'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 4: MODERATION AUDIT LOG & USER STRIKES MODAL */}
      {/* ==================================================== */}
      {showModAuditModal && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-2xl rounded-3xl border border-cyan-500/40 bg-slate-900 text-slate-100 p-5 shadow-2xl max-h-[85vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-cyan-300">
                    {language === 'ru' ? 'Журнал аудита ИИ-Модератора и страйки' : 'AI Moderation Audit & User Strikes'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {language === 'ru' ? 'История автоматических проверок, предупреждений и скрытий' : 'History of automated scans, warnings, and masked content'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModAuditModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content Scrollable Area */}
            <div className="space-y-4 overflow-y-auto pr-1 text-xs grow">
              {/* User Strikes Summary */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                <h4 className="font-bold text-xs text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span>{language === 'ru' ? 'Активные страйки пользователей' : 'Active User Strikes'}</span>
                </h4>
                {Object.keys(userStrikes).length === 0 ? (
                  <p className="text-[11px] text-slate-500 italic">
                    {language === 'ru' ? 'Нет пользователей со страйками (все соблюдают правила)' : 'No users currently have strikes'}
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(userStrikes).map(([uKey, val]) => {
                      const strikeCount = Number(val) || 0;
                      return (
                        <div
                          key={uKey}
                          className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between"
                        >
                          <div>
                            <p className="font-bold text-slate-200 text-xs truncate max-w-[160px]">{uKey}</p>
                            <p className="text-[10px] text-rose-400 font-medium">
                              {strikeCount} / 3 {language === 'ru' ? 'страйков' : 'strikes'}
                              {strikeCount >= 3 && ` (${language === 'ru' ? 'Авто-бан' : 'Auto-banned'})`}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 text-[10px] font-bold border border-rose-500/30">
                            {strikeCount >= 3 ? '⛔ Заблокирован' : `⚠️ ${strikeCount} наряд(а)`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Moderation Audit Logs */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-xs text-slate-200 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-cyan-400" />
                    <span>{language === 'ru' ? 'События модерации' : 'Moderation Event Log'} ({moderationLogs.length})</span>
                  </h4>
                  {moderationLogs.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearModerationLogs}
                      className="text-[10px] text-rose-400 hover:text-rose-300 underline"
                    >
                      {language === 'ru' ? 'Очистить журнал' : 'Clear Logs'}
                    </button>
                  )}
                </div>

                {moderationLogs.length === 0 ? (
                  <div className="p-8 text-center rounded-2xl bg-slate-950 border border-slate-800 text-slate-500">
                    <ShieldCheck className="w-8 h-8 text-emerald-400/40 mx-auto mb-2" />
                    <p className="font-medium text-xs">
                      {language === 'ru' ? 'Нарушений не зафиксировано' : 'No violations recorded'}
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {language === 'ru' ? 'ИИ-Модератор следит за чистотой общения в фоновом режиме' : 'AI Moderator monitors in real-time'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {moderationLogs.slice().reverse().map((log) => {
                      const logDate = new Date(log.timestamp);
                      const timeString = !isNaN(logDate.getTime())
                        ? logDate.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                        : '';
                      const dateString = !isNaN(logDate.getTime())
                        ? logDate.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
                        : '';

                      const isCritical = log.severity === 'critical' || log.actionTaken === 'masked_and_striked';
                      const isWarn = log.severity === 'warning';

                      return (
                        <div
                          key={log.id}
                          className={`p-3 rounded-2xl border ${
                            isCritical
                              ? 'bg-rose-950/20 border-rose-500/40'
                              : isWarn
                              ? 'bg-amber-950/20 border-amber-500/30'
                              : 'bg-slate-950 border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-1.5">
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                isCritical
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                  : isWarn
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                  : 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                              }`}>
                                {log.actionTaken}
                              </span>
                              <span className="font-bold text-slate-200 text-xs">{log.userName}</span>
                            </div>
                            <span className="text-[10px] text-slate-500">{dateString} {timeString}</span>
                          </div>

                          <p className="text-[11px] text-slate-300 font-medium">
                            <span className="text-slate-400 font-normal">{language === 'ru' ? 'Причина: ' : 'Reason: '}</span>
                            {log.reason}
                          </p>

                          <div className="mt-1.5 p-2 rounded-xl bg-slate-900/90 border border-slate-800/80 text-[11px] text-slate-300 font-mono italic">
                            «{log.messageText}»
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="mt-4 pt-3 border-t border-slate-800 flex justify-between items-center shrink-0">
              <button
                type="button"
                onClick={fetchModerationLogs}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{language === 'ru' ? 'Обновить' : 'Refresh'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowModAuditModal(false)}
                className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
              >
                {language === 'ru' ? 'Закрыть' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATION SETTINGS MODAL */}
      <CommunityChatNotificationModal
        isOpen={showNotificationModal}
        onClose={() => setShowNotificationModal(false)}
        theme={theme}
        language={language}
        userProfile={userProfile}
        adminChatSettings={settings}
      />

      {/* USER PROFILE MODAL */}
      {selectedProfileUser && (
        <div
          id="chat-user-profile-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setSelectedProfileUser(null)}
        >
          <div
            className={`w-full max-w-sm rounded-3xl p-5 shadow-2xl border transition-all ${
              isLight
                ? 'bg-white border-slate-200 text-slate-900 shadow-slate-300/50'
                : 'bg-[#101b22] border-slate-800 text-slate-100 shadow-black/60'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800/80 mb-4">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/30">
                  <User className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold">
                  {language === 'ru' ? 'Профиль участника' : 'Member Profile'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfileUser(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* User Info Card */}
            <div className="flex flex-col items-center text-center space-y-3 py-2">
              {/* Big Avatar */}
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-teal-500 to-emerald-400 text-slate-950 flex items-center justify-center font-black text-2xl shadow-lg shadow-teal-500/25">
                  {selectedProfileUser.isAiBot ? '🤖' : selectedProfileUser.isModerator ? '🛡️' : (selectedProfileUser.avatarLetter || '👤')}
                </div>
                {selectedProfileUser.isAdmin && (
                  <span className="absolute -bottom-1 -right-1 p-1 rounded-full bg-amber-500 text-slate-950 shadow-sm" title="Администратор">
                    <Shield className="w-3 h-3" />
                  </span>
                )}
              </div>

              {/* Name & Role */}
              <div className="space-y-1">
                <h4 className="text-base font-black tracking-tight">
                  {selectedProfileUser.userName}
                </h4>
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                  {selectedProfileUser.isModerator ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/30">
                      {language === 'ru' ? 'ИИ-Модератор' : 'AI Moderator'}
                    </span>
                  ) : selectedProfileUser.isAiBot ? (
                    <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 font-bold border border-cyan-500/30">
                      {language === 'ru' ? 'ИИ Ассистент' : 'AI Assistant'}
                    </span>
                  ) : selectedProfileUser.isAdmin ? (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-400 font-black border border-amber-500/30">
                      {language === 'ru' ? 'Администратор' : 'Administrator'}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium border border-slate-200 dark:border-slate-700">
                      {language === 'ru' ? 'Участник сообщества' : 'Community Member'}
                    </span>
                  )}

                  {selectedProfileUser.diabetesType && (
                    <span className="px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 font-bold border border-teal-500/30">
                      {selectedProfileUser.diabetesType}
                    </span>
                  )}
                </div>
              </div>

              {/* Status Note */}
              <p className={`text-xs max-w-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {selectedProfileUser.isAiBot
                  ? (language === 'ru' ? 'Официальный клинический ИИ-помощник DiabaAI' : 'Official clinical AI assistant of DiabaAI')
                  : (language === 'ru' ? 'Пользователь участвует в диалогах и делится опытом в чате сообщества.' : 'Member actively participating in community discussions.')}
              </p>
            </div>

            {/* Action Buttons */}
            <div className="mt-5 pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
              <button
                type="button"
                id="btn-profile-write-to-user"
                onClick={() => {
                  handleWriteToUser(selectedProfileUser.userName);
                  setSelectedProfileUser(null);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 font-black text-xs shadow-md shadow-teal-500/20 transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{language === 'ru' ? 'Написать в общем чате' : 'Mention in community chat'}</span>
              </button>

              {(() => {
                const isSelectedSelf = Boolean(
                  (selectedProfileUser.userId && selectedProfileUser.userId === stableUserId) ||
                  (userProfile?.email &&
                    selectedProfileUser.userEmail &&
                    selectedProfileUser.userEmail.toLowerCase() === userProfile.email.trim().toLowerCase())
                );
                const canOpenAdminSupport =
                  isAdmin &&
                  !selectedProfileUser.isAiBot &&
                  !selectedProfileUser.isModerator &&
                  !isSelectedSelf;

                if (canOpenAdminSupport) {
                  return (
                    <button
                      type="button"
                      id="btn-profile-open-support-chat"
                      onClick={() => {
                        const target = {
                          userId: selectedProfileUser.userId,
                          userName: selectedProfileUser.userName,
                          userEmail: selectedProfileUser.userEmail
                        };
                        setSelectedProfileUser(null);
                        handleOpenSupportChatForTarget(target);
                      }}
                      className={`w-full py-2.5 px-4 rounded-xl border font-bold text-xs shadow-sm transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer ${
                        isLight
                          ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-800'
                          : 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/40 text-indigo-200'
                      }`}
                    >
                      <Headphones className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {language === 'ru'
                          ? 'Чат с техподдержкой (написать лично)'
                          : 'Support Chat (message privately)'}
                      </span>
                    </button>
                  );
                }

                if (!isAdmin && selectedProfileUser.isAdmin) {
                  return (
                    <button
                      type="button"
                      id="btn-profile-open-support-modal"
                      onClick={() => {
                        setSelectedProfileUser(null);
                        window.dispatchEvent(new CustomEvent('diaba:open-support-chat'));
                      }}
                      className={`w-full py-2.5 px-4 rounded-xl border font-bold text-xs shadow-sm transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer ${
                        isLight
                          ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-800'
                          : 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/40 text-indigo-200'
                      }`}
                    >
                      <Headphones className="w-3.5 h-3.5 shrink-0" />
                      <span>{language === 'ru' ? 'Чат с техподдержкой' : 'Support Chat'}</span>
                    </button>
                  );
                }

                return null;
              })()}

              <button
                type="button"
                onClick={() => setSelectedProfileUser(null)}
                className={`w-full py-2 px-4 rounded-xl text-xs font-semibold transition cursor-pointer text-center ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    : 'bg-slate-800/80 hover:bg-slate-800 text-slate-300'
                }`}
              >
                {language === 'ru' ? 'Закрыть' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL 5: MESSAGE TOOLS POPUP WINDOW                  */}
      {/* (Написать, Ответить, Лайки, Удалить, Модерация)      */}
      {/* ==================================================== */}
      {activeMessageMenuId && (() => {
        const targetMsg =
          combinedMessages.find((m) => m.id === activeMessageMenuId) ||
          (pinnedMessage?.id === activeMessageMenuId ? pinnedMessage : null);
        if (!targetMsg) return null;

        const isMsgModerator = Boolean(targetMsg.isAiModerator || targetMsg.userId === 'diaba-ai-moderator');
        const isMsgAi = !isMsgModerator && Boolean(targetMsg.isAiBot || targetMsg.userRole === 'system' || targetMsg.userName?.includes('DiabaAI'));
        const isSelf = !isMsgAi && !isMsgModerator && (
          (currentUserId && currentUserId !== 'user-1' && targetMsg.userId === currentUserId) ||
          (currentUserEmail && targetMsg.userEmail?.toLowerCase() === currentUserEmail) ||
          (targetMsg.userId === 'user-1' && userProfile?.name && targetMsg.userName?.trim().toLowerCase() === userProfile.name.trim().toLowerCase())
        );
        const msgTime = new Date(targetMsg.timestamp);
        const formattedTime = !isNaN(msgTime.getTime())
          ? `${msgTime.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })} ${msgTime.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`
          : '';

        return (
          <div
            id="chat-message-tools-modal"
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn"
            onClick={() => {
              setActiveMessageMenuId(null);
              setConfirmDeleteMsgId(null);
            }}
          >
            <div
              className={`w-full max-w-sm rounded-3xl border p-5 shadow-2xl transition-all ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-900 shadow-slate-900/15'
                  : 'bg-slate-900 border-slate-700/90 text-slate-100 shadow-black/70'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-3.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-2 rounded-xl bg-teal-500/15 text-teal-500 border border-teal-500/30 shrink-0">
                    <MessageSquare className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm truncate">
                      {language === 'ru' ? 'Инструменты сообщения' : 'Message Tools'}
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                      {targetMsg.userName} {formattedTime ? `• ${formattedTime}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMessageMenuId(null);
                    setConfirmDeleteMsgId(null);
                  }}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Message Preview Snippet */}
              <div
                className={`p-3 rounded-2xl border mb-4 text-xs line-clamp-3 leading-relaxed ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-700'
                    : 'bg-slate-950/80 border-slate-800 text-slate-300'
                }`}
              >
                {targetMsg.text}
              </div>

              {/* 1. Likes / Quick Reactions */}
              <div className="mb-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                  <Smile className="w-3.5 h-3.5 text-teal-400" />
                  <span>{language === 'ru' ? 'Лайки и реакции' : 'Likes & Reactions'}</span>
                </p>
                <div className="grid grid-cols-7 gap-1.5">
                  {QUICK_EMOJIS.map((em) => {
                    const list = targetMsg.reactions?.[em] || [];
                    const count = Array.isArray(list) ? list.length : 0;
                    const userReacted = Array.isArray(list) &&
                      (list.includes(currentUserId || '') || list.includes(currentUserEmail || '') || (userProfile?.id ? list.includes(userProfile.id) : false));

                    return (
                      <button
                        key={em}
                        type="button"
                        onClick={() => handleToggleReaction(targetMsg.id, em)}
                        className={`py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition active:scale-95 cursor-pointer ${
                          userReacted
                            ? 'bg-teal-500/20 border-teal-400 text-teal-300 shadow-sm'
                            : isLight
                            ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-slate-800/70 hover:bg-slate-800 border-slate-700/70 text-slate-200'
                        }`}
                      >
                        <span className="text-base leading-none">{em}</span>
                        {count > 0 && (
                          <span className="text-[9px] font-bold opacity-90">{count}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Main Message Tools (Написать, Ответить, Профиль, Удалить) */}
              <div className="space-y-2 text-xs">
                {/* Write to user (@Username) */}
                {!isSelf && !isMsgAi && !isMsgModerator && (
                  <button
                    type="button"
                    onClick={() => {
                      handleWriteToUser(targetMsg.userName);
                      setActiveMessageMenuId(null);
                    }}
                    className={`w-full p-2.5 rounded-xl border font-bold flex items-center gap-2.5 transition cursor-pointer ${
                      isLight
                        ? 'bg-teal-50 hover:bg-teal-100 border-teal-200 text-teal-900'
                        : 'bg-teal-500/15 hover:bg-teal-500/25 border-teal-500/30 text-teal-300'
                    }`}
                  >
                    <Send className="w-4 h-4 text-teal-400 shrink-0" />
                    <span>{language === 'ru' ? `Написать пользователю (${targetMsg.userName})` : `Message ${targetMsg.userName}`}</span>
                  </button>
                )}

                {/* Open Support Chat with this user (Admin) or open Support Chat (User clicking Admin) */}
                {isAdmin && !isSelf && !isMsgAi && !isMsgModerator && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMessageMenuId(null);
                      handleOpenSupportChatForTarget({
                        userId: targetMsg.userId,
                        userName: targetMsg.userName,
                        userEmail: targetMsg.userEmail
                      });
                    }}
                    className={`w-full p-2.5 rounded-xl border font-bold flex items-center gap-2.5 transition cursor-pointer ${
                      isLight
                        ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-900'
                        : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-400/35 text-indigo-200'
                    }`}
                  >
                    <Headphones className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span>
                      {language === 'ru'
                        ? `Чат с техподдержкой (${targetMsg.userName})`
                        : `Support Chat (${targetMsg.userName})`}
                    </span>
                  </button>
                )}
                {!isAdmin && targetMsg.userRole === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMessageMenuId(null);
                      window.dispatchEvent(new CustomEvent('diaba:open-support-chat'));
                    }}
                    className={`w-full p-2.5 rounded-xl border font-bold flex items-center gap-2.5 transition cursor-pointer ${
                      isLight
                        ? 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-900'
                        : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-400/35 text-indigo-200'
                    }`}
                  >
                    <Headphones className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span>{language === 'ru' ? 'Чат с техподдержкой' : 'Support Chat'}</span>
                  </button>
                )}

                {/* Copy direct link to this message */}
                <button
                  type="button"
                  onClick={() => {
                    const permalink = buildChatMessagePermalink(targetMsg.id);
                    if (navigator.clipboard?.writeText) {
                      navigator.clipboard.writeText(permalink).catch(() => {});
                    }
                    setActiveMessageMenuId(null);
                    showToast(
                      language === 'ru'
                        ? 'Ссылка на сообщение скопирована'
                        : 'Message link copied'
                    );
                  }}
                  className={`w-full p-2.5 rounded-xl border font-bold flex items-center gap-2.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-900'
                      : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/30 text-sky-200'
                  }`}
                >
                  <Link2 className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>{language === 'ru' ? 'Скопировать ссылку на сообщение' : 'Copy link to message'}</span>
                </button>

                {/* Reply to message */}
                <button
                  type="button"
                  onClick={() => {
                    if (!hasProfileName && !isAdmin) {
                      setActiveMessageMenuId(null);
                      triggerNameBlockedNoticeInChat();
                      return;
                    }
                    setReplyingTo(targetMsg);
                    setActiveMessageMenuId(null);
                    setTimeout(() => {
                      textareaRef.current?.focus();
                    }, 60);
                  }}
                  className={`w-full p-2.5 rounded-xl border font-bold flex items-center gap-2.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                      : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <Reply className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>{language === 'ru' ? 'Ответить на сообщение' : 'Reply to message'}</span>
                </button>

                {/* View Author Profile */}
                <button
                  type="button"
                  onClick={() => {
                    setActiveMessageMenuId(null);
                    openProfileForMessage(targetMsg);
                  }}
                  className={`w-full p-2.5 rounded-xl border font-semibold flex items-center gap-2.5 transition cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-800/50 hover:bg-slate-800 border-slate-700/70 text-slate-300'
                  }`}
                >
                  <User className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>{language === 'ru' ? 'Профиль автора' : 'Author profile'}</span>
                </button>

                {/* Full List of Message Viewers ("Кто просмотрел сообщение") - Admin only */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = targetMsg.id;
                      setActiveMessageMenuId(null);
                      setViewsSearchQuery('');
                      setViewsModalMsgId(id);
                    }}
                    className={`w-full p-2.5 rounded-xl border font-semibold flex items-center justify-between gap-2.5 transition cursor-pointer ${
                      isLight
                        ? 'bg-slate-50 hover:bg-teal-50 border-slate-200 text-slate-700'
                        : 'bg-slate-800/50 hover:bg-slate-800 border-slate-700/70 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Eye className="w-4 h-4 text-teal-400 shrink-0" />
                      <span>{language === 'ru' ? 'Просмотрели сообщение (список)' : 'Message viewers (full list)'}</span>
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-400 border border-teal-500/30">
                      {getResolvedViewerList(targetMsg).length}
                    </span>
                  </button>
                )}

                {/* Delete Message (Self or Admin) with explicit confirmation */}
                {(isSelf || isAdmin) && (
                  confirmDeleteMsgId === targetMsg.id ? (
                    <div className="p-3 rounded-2xl bg-rose-950/30 border border-rose-500/40 space-y-2">
                      <p className="text-[11px] font-bold text-rose-300">
                        {language === 'ru'
                          ? 'Вы действительно хотите удалить это сообщение?'
                          : 'Are you sure you want to delete this message?'}
                      </p>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMsgId(null)}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] cursor-pointer"
                        >
                          {language === 'ru' ? 'Отмена' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleDeleteMessage(targetMsg.id, true);
                            setConfirmDeleteMsgId(null);
                            setActiveMessageMenuId(null);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] cursor-pointer"
                        >
                          {language === 'ru' ? 'Подтвердить' : 'Confirm'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMsgId(targetMsg.id)}
                      className="w-full p-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold flex items-center gap-2.5 transition cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{language === 'ru' ? 'Удалить сообщение' : 'Delete message'}</span>
                    </button>
                  )
                )}

                {/* Open Separate Moderator Actions Popup Window (Admin only) */}
                {isAdmin && (
                  <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMessageMenuId(null);
                        setConfirmDeleteMsgId(null);
                        setWarnFormMsgId(null);
                        setWarnReasonInput(language === 'ru' ? 'Нарушение правил общения в чате сообщества' : 'Community rules violation');
                        setModeratorActionMsgId(targetMsg.id);
                      }}
                      className="w-full p-2.5 rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 text-amber-400 font-black flex items-center justify-between gap-2 transition cursor-pointer shadow-sm"
                    >
                      <span className="flex items-center gap-2">
                        <Shield className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>{language === 'ru' ? 'Действия модератора' : 'Moderator actions'}</span>
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/30">
                        {language === 'ru' ? 'Открыть окно' : 'Open popup'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================================================== */}
      {/* MODAL 6: SEPARATE MODERATOR ACTIONS POPUP WINDOW     */}
      {/* (Отдельное всплывающее окно действий модератора)     */}
      {/* ==================================================== */}
      {moderatorActionMsgId && isAdmin && (() => {
        const modTargetMsg =
          combinedMessages.find((m) => m.id === moderatorActionMsgId) ||
          (pinnedMessage?.id === moderatorActionMsgId ? pinnedMessage : null);
        if (!modTargetMsg) return null;

        const isMasked = Boolean(modTargetMsg.moderationFlag?.isMasked);
        const isUnmasked = unmaskedMsgIds.has(modTargetMsg.id);

        return (
          <div
            id="chat-moderator-actions-modal"
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn"
            onClick={() => {
              setModeratorActionMsgId(null);
              setConfirmDeleteMsgId(null);
              setWarnFormMsgId(null);
            }}
          >
            <div
              className={`w-full max-w-md rounded-3xl border p-5 shadow-2xl transition-all ${
                isLight
                  ? 'bg-white border-amber-300 text-slate-900 shadow-slate-900/20'
                  : 'bg-slate-900 border-amber-500/40 text-slate-100 shadow-black/80'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-black text-sm sm:text-base text-amber-500 dark:text-amber-300 truncate">
                      {language === 'ru' ? 'Действия модератора' : 'Moderator Actions'}
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                      {language === 'ru' ? 'Участник:' : 'Member:'} <strong className="text-slate-700 dark:text-slate-200">{modTargetMsg.userName}</strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModeratorActionMsgId(null);
                    setConfirmDeleteMsgId(null);
                    setWarnFormMsgId(null);
                  }}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Target Message Snippet */}
              <div
                className={`p-3 rounded-2xl border mb-4 text-xs line-clamp-3 leading-relaxed ${
                  isLight
                    ? 'bg-amber-50/60 border-amber-200 text-slate-800'
                    : 'bg-slate-950/90 border-slate-800 text-slate-300'
                }`}
              >
                {modTargetMsg.text}
              </div>

              {/* Moderator Tools List */}
              <div className="space-y-2.5 text-xs">
                {/* 1. Pin / Unpin Message */}
                <button
                  type="button"
                  onClick={() => {
                    handleTogglePin(modTargetMsg.id);
                    setModeratorActionMsgId(null);
                  }}
                  className={`w-full p-3 rounded-xl border font-bold flex items-center justify-between gap-2 transition cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-amber-50 border-slate-200 text-slate-800'
                      : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {modTargetMsg.isPinned ? (
                      <PinOff className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : (
                      <Pin className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <span>
                      {modTargetMsg.isPinned
                        ? (language === 'ru' ? 'Открепить сообщение в чате' : 'Unpin message in chat')
                        : (language === 'ru' ? 'Закрепить сообщение вверху чата' : 'Pin message to top of chat')}
                    </span>
                  </span>
                </button>

                {/* 2. Warn User (Inline Form without window.prompt) */}
                {warnFormMsgId === modTargetMsg.id ? (
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
                    <p className="font-bold text-amber-400 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{language === 'ru' ? `Предупреждение для ${modTargetMsg.userName}:` : `Warning for ${modTargetMsg.userName}:`}</span>
                    </p>
                    <input
                      type="text"
                      value={warnReasonInput}
                      onChange={(e) => setWarnReasonInput(e.target.value)}
                      placeholder={language === 'ru' ? 'Причина предупреждения...' : 'Warning reason...'}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-slate-100 outline-none"
                    />
                    <div className="flex flex-wrap gap-1">
                      {[
                        'Нарушение правил общения',
                        'Спам / реклама',
                        'Некорректный тон',
                        'Опасные медсоветы'
                      ].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setWarnReasonInput(chip)}
                          className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 cursor-pointer"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setWarnFormMsgId(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] cursor-pointer"
                      >
                        {language === 'ru' ? 'Отмена' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!warnReasonInput.trim()) return;
                          handleWarnUser(modTargetMsg, warnReasonInput.trim());
                          setWarnFormMsgId(null);
                          setModeratorActionMsgId(null);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] cursor-pointer"
                      >
                        {language === 'ru' ? 'Отправить предупреждение' : 'Send Warning'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setWarnFormMsgId(modTargetMsg.id)}
                    className={`w-full p-3 rounded-xl border font-bold flex items-center gap-2.5 transition cursor-pointer ${
                      isLight
                        ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
                        : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/30 text-amber-300'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{language === 'ru' ? 'Вынести предупреждение автору' : 'Issue warning to author'}</span>
                  </button>
                )}

                {/* 3. Toggle Unmask Original Text (if masked by AI moderator) */}
                {isMasked && (
                  <button
                    type="button"
                    onClick={() => toggleUnmaskMessage(modTargetMsg.id)}
                    className="w-full p-3 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-slate-200 font-bold flex items-center gap-2.5 transition cursor-pointer"
                  >
                    {isUnmasked ? <EyeOff className="w-4 h-4 text-cyan-400 shrink-0" /> : <Eye className="w-4 h-4 text-cyan-400 shrink-0" />}
                    <span>
                      {isUnmasked
                        ? (language === 'ru' ? 'Скрыть оригинальный текст обратно' : 'Hide original text')
                        : (language === 'ru' ? 'Показать скрытый оригинал сообщения' : 'Show masked original text')}
                    </span>
                  </button>
                )}

                {/* 4. Ban User */}
                <button
                  type="button"
                  onClick={() => {
                    setBanModalTarget(modTargetMsg);
                    setModeratorActionMsgId(null);
                  }}
                  className="w-full p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold flex items-center gap-2.5 transition cursor-pointer"
                >
                  <UserX className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{language === 'ru' ? 'Заблокировать пользователя (Бан)' : 'Ban User'}</span>
                </button>

                {/* 5. Delete Message for All with explicit confirmation */}
                {confirmDeleteMsgId === modTargetMsg.id ? (
                  <div className="p-3 rounded-2xl bg-rose-950/30 border border-rose-500/40 space-y-2">
                    <p className="text-[11px] font-bold text-rose-300">
                      {language === 'ru'
                        ? 'Удалить это сообщение для всех участников чата?'
                        : 'Delete this message for all chat participants?'}
                    </p>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMsgId(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] cursor-pointer"
                      >
                        {language === 'ru' ? 'Отмена' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleDeleteMessage(modTargetMsg.id, true);
                          setConfirmDeleteMsgId(null);
                          setModeratorActionMsgId(null);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] cursor-pointer"
                      >
                        {language === 'ru' ? 'Удалить для всех' : 'Delete for all'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMsgId(modTargetMsg.id)}
                    className="w-full p-3 rounded-xl border border-rose-500/30 bg-rose-950/30 hover:bg-rose-950/50 text-rose-400 font-bold flex items-center gap-2.5 transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{language === 'ru' ? 'Удалить сообщение для всех' : 'Delete message for all'}</span>
                  </button>
                )}
              </div>

              {/* Footer */}
              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const id = modTargetMsg.id;
                    setModeratorActionMsgId(null);
                    setConfirmDeleteMsgId(null);
                    setWarnFormMsgId(null);
                    setActiveMessageMenuId(id);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-xs transition cursor-pointer"
                >
                  {language === 'ru' ? '← К инструментам сообщения' : '← Message tools'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModeratorActionMsgId(null);
                    setConfirmDeleteMsgId(null);
                    setWarnFormMsgId(null);
                  }}
                  className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition cursor-pointer"
                >
                  {language === 'ru' ? 'Закрыть' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================================================== */}
      {/* MODAL 7: FULL SCROLLABLE MESSAGE VIEWERS LIST MODAL  */}
      {/* (Полный прокручиваемый список просмотревших - Админ) */}
      {/* ==================================================== */}
      {isAdmin && viewsModalMsgId && (() => {
        const viewTargetMsg =
          combinedMessages.find((m) => m.id === viewsModalMsgId) ||
          (pinnedMessage?.id === viewsModalMsgId ? pinnedMessage : null);
        if (!viewTargetMsg) return null;

        const allViewers = getResolvedViewerList(viewTargetMsg);
        const q = viewsSearchQuery.trim().toLowerCase();
        const filteredViewers = q
          ? allViewers.filter(
              (v) =>
                (v.userName || '').toLowerCase().includes(q) ||
                (isAdmin && (v.userEmail || '').toLowerCase().includes(q)) ||
                (v.diabetesType || '').toLowerCase().includes(q)
            )
          : allViewers;

        return (
          <div
            id="chat-message-viewers-modal"
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn"
            onClick={() => {
              setViewsModalMsgId(null);
              setViewsSearchQuery('');
            }}
          >
            <div
              className={`w-full max-w-md rounded-3xl border p-5 shadow-2xl transition-all flex flex-col max-h-[82vh] ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-900 shadow-slate-900/20'
                  : 'bg-slate-900 border-slate-700/80 text-slate-100 shadow-black/80'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-teal-500/15 text-teal-400 border border-teal-500/30 shrink-0">
                    <Eye className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-black text-sm sm:text-base text-slate-900 dark:text-white truncate">
                      {language === 'ru' ? 'Просмотрели сообщение' : 'Message Viewers'} ({allViewers.length})
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                      {language === 'ru' ? 'Автор:' : 'Author:'}{' '}
                      <strong className="text-slate-700 dark:text-slate-200">{viewTargetMsg.userName}</strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setViewsModalMsgId(null);
                    setViewsSearchQuery('');
                  }}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Message Preview */}
              <div
                className={`p-2.5 rounded-2xl border mb-3 text-xs line-clamp-2 shrink-0 ${
                  isLight
                    ? 'bg-slate-50 border-slate-200 text-slate-700'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300'
                }`}
              >
                {viewTargetMsg.text}
              </div>

              {/* Search Input */}
              <div className="mb-3 shrink-0">
                <input
                  type="text"
                  value={viewsSearchQuery}
                  onChange={(e) => setViewsSearchQuery(e.target.value)}
                  placeholder={language === 'ru' ? 'Поиск по имени или типу диабета...' : 'Search by name or diabetes type...'}
                  className={`w-full px-3 py-2 rounded-xl text-xs border outline-none transition ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-teal-400'
                      : 'bg-slate-950 border-slate-800 text-slate-100 focus:border-teal-500/60'
                  }`}
                />
              </div>

              {/* Scrollable List */}
              <div
                onWheel={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                style={{ scrollbarWidth: 'thin' }}
                className="flex-1 min-h-0 max-h-[46vh] overflow-y-auto overscroll-contain touch-pan-y space-y-1.5 pr-1"
              >
                {filteredViewers.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    {language === 'ru' ? 'Никого не найдено' : 'No viewers found'}
                  </p>
                ) : (
                  filteredViewers.map((viewer, idx) => renderViewerRow(viewer, idx, viewTargetMsg, false))
                )}
              </div>

              {/* Footer */}
              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] text-slate-400">
                  {language === 'ru'
                    ? `Показано: ${filteredViewers.length} из ${allViewers.length}`
                    : `Showing ${filteredViewers.length} of ${allViewers.length}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setViewsModalMsgId(null);
                    setViewsSearchQuery('');
                  }}
                  className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition cursor-pointer"
                >
                  {language === 'ru' ? 'Закрыть' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
