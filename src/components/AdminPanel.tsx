import React, { useState, useEffect, useRef } from 'react';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import {
  triggerSupportChatMessageAlert,
  markSupportMessageAlertedLocally
} from '../utils/communityChatNotifications';
import { subscribeToWebPushNotifications } from '../utils/webPushManager';
import {
  loadChatClickableLinksEnabled,
  fetchChatClickableLinksPolicy,
  updateChatClickableLinksPolicy,
  renderChatMessageWithLinks,
  CHAT_LINKS_POLICY_EVENT
} from '../utils/chatLinks';
import { 
  ShieldCheck, 
  Lock, 
  Key, 
  Save, 
  RefreshCw, 
  Database,
  Users, 
  CreditCard, 
  QrCode, 
  Trash2, 
  Check, 
  Plus, 
  X,
  Sparkles,
  Zap,
  Crown,
  CheckCircle2,
  AlertTriangle,
  PhoneCall,
  Edit3,
  GripVertical,
  ChevronUp,
  ChevronDown,
  Clock,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  AlertCircle,
  UserCheck,
  FileText,
  Calendar,
  ArrowUpRight,
  LogOut,
  Camera,
  Image as ImageIcon,
  Upload,
  Eye,
  EyeOff,
  MessageSquare,
  Send,
  User,
  Mail,
  Copy,
  UserPlus,
  Gift,
  Tag,
  Activity,
  Radio,
  Globe,
  Smartphone,
  Sliders,
  Download,
  FileSpreadsheet,
  FileDown,
  Mic,
  Coins,
  ExternalLink,
  RotateCcw,
  Megaphone,
  Bell,
  Link2
} from 'lucide-react';
import { exportSubscribersToExcel, exportSubscribersToCsv, exportYooKassaTransactionsToExcel } from '../utils/excelExport';
import { 
  PlanConfig, 
  SbpRequisites, 
  CryptoRequisites,
  CryptoCurrency,
  CryptoWalletConfig,
  UserSubscription, 
  UserProfile, 
  GlucoseReading, 
  FoodLog, 
  InsulinLog,
  PaymentRequest,
  PaymentStatus,
  SubscriptionPlan,
  SupportMessage,
  SupportChatTargetUser,
  PromoCode,
  UsersOnlineStats,
  YooKassaTransaction,
  YooKassaStats
} from '../types';
import { 
  DEFAULT_PLANS_CONFIG, 
  DEFAULT_SBP_REQUISITES,
  DEFAULT_CRYPTO_REQUISITES,
  loadCryptoRequisites,
  saveCryptoRequisites,
  formatCryptoAmount,
  loadSupportMessages, 
  saveSupportMessages,
  fetchSupportMessagesFromServer,
  sendAdminSupportReply,
  sendAdminSupportBroadcast,
  deleteSupportMessageOnServer,
  SupportBroadcastStats,
  SUPPORT_BROADCAST_USER_ID,
  markSupportThreadAsRead,
  isDemoSupportMessage,
  isSupportMessageWithinRetention,
  getSupportMessageRemainingDays,
  markSupportIdsDeletedLocally,
  SUPPORT_MESSAGE_RETENTION_DAYS,
  loadPromoCodes,
  savePromoCodes,
  fetchPromoCodesFromServer,
  generatePromoCodeOnServer,
  deletePromoCodeOnServer,
  togglePromoCodeOnServer,
  clearPromoCodesOnServer,
  getPlansLastUpdated,
  savePlansConfig,
  saveSbpRequisites,
  CAPABILITY_REGISTRY,
  detectCapabilityForFeatureText,
  CapabilityDefinition,
  getAuthorizedAdminEmails,
  setAuthorizedAdminEmails
} from '../data/plansData';
import { useTranslation } from '../i18n/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { TwaPublishView } from './TwaPublishModal';
import { ZoomableImageViewerModal } from './ZoomableImageViewerModal';
import { 
  loadSavedAdminActiveTab, 
  saveAdminActiveTab, 
  AdminActiveTab,
  loadFoodDynamicsAdminOnly,
  saveFoodDynamicsAdminOnly
} from '../utils/appSettingsManager';

interface AdminPanelProps {
  profile: UserProfile;
  subscription: UserSubscription;
  onUpdateSubscription: (sub: UserSubscription) => void;
  glucoseReadings: GlucoseReading[];
  foodLogs: FoodLog[];
  insulinLogs: InsulinLog[];
  onPurgeOldData: () => void;
  broadcastMessage: string | null;
  setBroadcastMessage: (msg: string | null) => void;
  plansConfig: PlanConfig[];
  onUpdatePlansConfig: (plans: PlanConfig[]) => void;
  sbpRequisites: SbpRequisites;
  onUpdateSbpRequisites: (sbp: SbpRequisites) => void;
  paymentRequests?: PaymentRequest[];
  onApprovePayment?: (requestId: string, adminNote?: string) => void;
  onRejectPayment?: (requestId: string, adminNote?: string) => void;
  onDeletePaymentRequest?: (requestId: string) => void;
  onAddPaymentRequest?: (req: PaymentRequest) => void;
  onRefreshPaymentRequests?: () => Promise<any> | void;
  pendingSupportTarget?: SupportChatTargetUser | null;
  onConsumePendingSupportTarget?: () => void;
}

const AUTHORIZED_EMAILS = ['wowodoley@gmail.com', 'uchinserg@gmail.com'];
const MIN_DATE_CUTOFF = new Date("2026-07-30T00:00:00.000Z").getTime();

export const AdminPanel: React.FC<AdminPanelProps> = ({
  profile,
  subscription,
  onUpdateSubscription,
  glucoseReadings,
  foodLogs,
  insulinLogs,
  onPurgeOldData,
  broadcastMessage,
  setBroadcastMessage,
  plansConfig,
  onUpdatePlansConfig,
  sbpRequisites,
  onUpdateSbpRequisites,
  paymentRequests = [],
  onApprovePayment,
  onRejectPayment,
  onDeletePaymentRequest,
  onAddPaymentRequest,
  onRefreshPaymentRequests,
  pendingSupportTarget,
  onConsumePendingSupportTarget,
}) => {
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [password, setPassword] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return localStorage.getItem('diabaai_admin_authed') === 'true';
    } catch {
      return false;
    }
  });
  const [authError, setAuthError] = useState('');
  const [activeTab, setActiveTabState] = useState<AdminActiveTab>(() => loadSavedAdminActiveTab('pending'));
  const [isRefreshingData, setIsRefreshingData] = useState(false);

  const setActiveTab = (tab: AdminActiveTab) => {
    setActiveTabState(tab);
    saveAdminActiveTab(tab);
  };

  // Food dynamics forecast visibility control (Admin only switch)
  const [foodDynamicsAdminOnly, setFoodDynamicsAdminOnly] = useState<boolean>(() => loadFoodDynamicsAdminOnly());
  const [isSavingFoodDynamicsSetting, setIsSavingFoodDynamicsSetting] = useState<boolean>(false);

  // Global clickable hyperlinks permission for Community Chat & Support Chat (Admin only)
  const [chatClickableLinksEnabled, setChatClickableLinksEnabled] = useState<boolean>(() =>
    loadChatClickableLinksEnabled()
  );
  const [isSavingChatLinksPolicy, setIsSavingChatLinksPolicy] = useState<boolean>(false);

  useEffect(() => {
    fetchChatClickableLinksPolicy().then(setChatClickableLinksEnabled);
    const handleLinksPolicyChange = (ev: Event) => {
      const customEv = ev as CustomEvent<{ enabled?: boolean }>;
      if (typeof customEv.detail?.enabled === 'boolean') {
        setChatClickableLinksEnabled(customEv.detail.enabled);
      }
    };
    window.addEventListener(CHAT_LINKS_POLICY_EVENT, handleLinksPolicyChange);
    return () => {
      window.removeEventListener(CHAT_LINKS_POLICY_EVENT, handleLinksPolicyChange);
    };
  }, []);

  const handleToggleChatClickableLinks = async () => {
    if (isSavingChatLinksPolicy) return;
    const nextVal = !chatClickableLinksEnabled;
    setChatClickableLinksEnabled(nextVal);
    setIsSavingChatLinksPolicy(true);
    const result = await updateChatClickableLinksPolicy(
      nextVal,
      localStorage.getItem('diabaai_admin_email') || 'wowodoley@gmail.com',
      'Администратор'
    );
    setChatClickableLinksEnabled(result.clickableLinksEnabled);
    setIsSavingChatLinksPolicy(false);
  };

  useEffect(() => {
    // Sync from server on mount
    fetchWithRetry('/api/admin/food-dynamics-visibility')
      .then(res => res.json())
      .then(data => {
        if (data && data.success && typeof data.adminOnly === 'boolean') {
          setFoodDynamicsAdminOnly(data.adminOnly);
          try {
            localStorage.setItem('diaba_food_dynamics_admin_only_v1', String(data.adminOnly));
          } catch {}
        }
      })
      .catch(() => {});

    const handleCustomChange = (e: any) => {
      if (e?.detail && typeof e.detail.adminOnly === 'boolean') {
        setFoodDynamicsAdminOnly(e.detail.adminOnly);
      }
    };
    window.addEventListener('diaba:food-dynamics-admin-only-changed', handleCustomChange);
    return () => {
      window.removeEventListener('diaba:food-dynamics-admin-only-changed', handleCustomChange);
    };
  }, []);

  const handleToggleFoodDynamicsAdminOnly = (newValue: boolean) => {
    setFoodDynamicsAdminOnly(newValue);
    setIsSavingFoodDynamicsSetting(true);
    saveFoodDynamicsAdminOnly(newValue);
    setTimeout(() => {
      setIsSavingFoodDynamicsSetting(false);
    }, 400);
  };

  // YooKassa management state
  interface YooKassaConfigState {
    shopId: string;
    secretKey: string;
    isEnabled: boolean;
    isTestMode: boolean;
    descriptionPrefix: string;
  }
  const [yooKassaConfig, setYooKassaConfig] = useState<YooKassaConfigState>(() => {
    try {
      const cached = localStorage.getItem('diaba_yookassa_config_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') {
          return {
            shopId: parsed.shopId || '',
            secretKey: parsed.secretKey || '',
            isEnabled: Boolean(parsed.isEnabled),
            isTestMode: parsed.isTestMode !== false,
            descriptionPrefix: parsed.descriptionPrefix || 'Оплата подписки DiabaAI'
          };
        }
      }
    } catch {}
    return {
      shopId: '',
      secretKey: '',
      isEnabled: false,
      isTestMode: true,
      descriptionPrefix: 'Оплата подписки DiabaAI'
    };
  });
  const [isLoadingYooKassa, setIsLoadingYooKassa] = useState<boolean>(false);
  const [isSavingYooKassa, setIsSavingYooKassa] = useState<boolean>(false);
  const [isTestingYooKassa, setIsTestingYooKassa] = useState<boolean>(false);
  const [yooKassaTestResult, setYooKassaTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [showSecretKey, setShowSecretKey] = useState<boolean>(false);
  const [copiedWebhook, setCopiedWebhook] = useState<boolean>(false);
  const [isCheckingRecurring, setIsCheckingRecurring] = useState<boolean>(false);
  const [recurringCheckResult, setRecurringCheckResult] = useState<any>(null);

  const fetchYooKassaConfig = async () => {
    setIsLoadingYooKassa(true);
    try {
      const res = await fetchWithRetry('/api/admin/yookassa/config');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.config) {
          const cfg = {
            shopId: data.config.shopId || '',
            secretKey: data.config.secretKey || '',
            isEnabled: Boolean(data.config.isEnabled),
            isTestMode: data.config.isTestMode !== false,
            descriptionPrefix: data.config.descriptionPrefix || 'Оплата подписки DiabaAI'
          };
          setYooKassaConfig(cfg);
          try {
            localStorage.setItem('diaba_yookassa_config_v1', JSON.stringify(cfg));
          } catch {}
        }
      }
    } catch (e) {
      console.warn('Could not fetch YooKassa config:', e);
    } finally {
      setIsLoadingYooKassa(false);
    }
  };

  const handleSaveYooKassa = async () => {
    setIsSavingYooKassa(true);
    try {
      localStorage.setItem('diaba_yookassa_config_v1', JSON.stringify(yooKassaConfig));
      const res = await fetchWithRetry('/api/admin/yookassa/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(yooKassaConfig)
      });
      const data = await res.json();
      if (data.success) {
        showNotice('✅ Настройки ЮKassa успешно сохранены в базе данных!');
      } else {
        showNotice(data.message || 'Ошибка сохранения настроек ЮKassa');
      }
    } catch (err: any) {
      showNotice(`Ошибка при сохранении: ${err?.message || err}`);
    } finally {
      setIsSavingYooKassa(false);
    }
  };

  const handleTestYooKassaConnection = async () => {
    setIsTestingYooKassa(true);
    setYooKassaTestResult(null);
    try {
      const res = await fetchWithRetry('/api/admin/yookassa/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopId: yooKassaConfig.shopId,
          secretKey: yooKassaConfig.secretKey
        })
      });
      const data = await res.json();
      setYooKassaTestResult({
        success: Boolean(data.success),
        message: data.message || (data.success ? 'Соединение успешно!' : 'Ошибка подключения к ЮKassa')
      });
      if (data.success) {
        showNotice('✅ Соединение с ЮKassa успешно проверено!');
      }
    } catch (err: any) {
      setYooKassaTestResult({
        success: false,
        message: `Сетевая ошибка при обращении к ЮKassa: ${err?.message || err}`
      });
    } finally {
      setIsTestingYooKassa(false);
    }
  };

  // Member Profile modal state in Admin Panel
  const [viewingUserProfile, setViewingUserProfile] = useState<{
    userName: string;
    userId: string;
    username?: string;
    isTg: boolean;
    plan: string;
    status: string;
    isOnline: boolean;
    lastSeen?: string;
    installSource?: string;
    installedAt?: string;
    firstSeenIso?: string;
    activatedAt?: string;
  } | null>(null);

  const handleOpenUserProfile = (item: any) => {
    const existingSub = subscriptions.find((s) => s.userId === item.userId || (item.username && s.username === item.username));
    const merged = existingSub ? { ...existingSub, ...item } : item;
    const isTg = (merged.userId && merged.userId.startsWith('tg-')) || merged.platform === 'telegram';
    const name = merged.firstName || merged.username || merged.userId || (language === 'ru' ? 'Пользователь' : 'User');
    setViewingUserProfile({
      userName: name,
      userId: merged.userId,
      username: merged.username,
      isTg,
      plan: merged.plan || 'free',
      status: merged.status || 'active',
      isOnline: Boolean(merged.isOnline),
      lastSeen: merged.lastSeenAgoSec !== undefined ? formatLastSeen(merged.lastSeenAgoSec, merged.lastSeenIso) : undefined,
      installSource: merged.installSource,
      installedAt: merged.installedAt,
      firstSeenIso: merged.firstSeenIso,
      activatedAt: merged.activatedAt
    });
  };

  // Edit User modal state for full administrative control
  const [editingUser, setEditingUser] = useState<UserSubscription | null>(null);
  const [editPlan, setEditPlan] = useState<SubscriptionPlan>('free');
  const [editStatus, setEditStatus] = useState<'active' | 'expired' | 'pending_approval' | 'blocked'>('active');
  const [editExpiresAt, setEditExpiresAt] = useState<string>('');
  const [editFirstName, setEditFirstName] = useState<string>('');
  const [editUsername, setEditUsername] = useState<string>('');
  const [editEmail, setEditEmail] = useState<string>('');
  const [editAdminNote, setEditAdminNote] = useState<string>('');
  const [editIsBlocked, setEditIsBlocked] = useState<boolean>(false);
  const [isSavingUser, setIsSavingUser] = useState<boolean>(false);

  const handleOpenEditUser = (item: UserSubscription) => {
    setEditingUser(item);
    setEditPlan(item.plan || 'free');
    setEditStatus(item.isBlocked ? 'blocked' : (item.status as any) || 'active');
    setEditFirstName(item.firstName || '');
    setEditUsername((item.username || '').replace(/^@/, ''));
    setEditEmail(item.email || '');
    setEditAdminNote(item.adminNote || '');
    setEditIsBlocked(Boolean(item.isBlocked || item.status === 'blocked'));

    if (item.expiresAt && !isNaN(new Date(item.expiresAt).getTime())) {
      const d = new Date(item.expiresAt);
      const pad = (n: number) => String(n).padStart(2, '0');
      const localIso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      setEditExpiresAt(localIso);
    } else {
      setEditExpiresAt('');
    }
  };

  const handleApplyDurationPreset = (days: number) => {
    if (days <= 0) {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      setEditExpiresAt(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`);
      setEditStatus('expired');
      return;
    }
    const target = new Date(Date.now() + days * 86400000);
    const pad = (n: number) => String(n).padStart(2, '0');
    setEditExpiresAt(`${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`);
    if (editStatus === 'expired') {
      setEditStatus('active');
    }
  };

  const handleSaveEditedUser = async () => {
    if (!editingUser) return;
    setIsSavingUser(true);
    try {
      const targetExpiry = editExpiresAt ? new Date(editExpiresAt).toISOString() : undefined;
      const res = await fetch('/api/admin/update-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminEmail: profile?.email || 'wowodoley@gmail.com',
          adminPassword: 'mordovckay28',
          userId: editingUser.userId,
          plan: editPlan,
          status: editIsBlocked ? 'blocked' : editStatus,
          expiresAt: targetExpiry,
          firstName: editFirstName,
          username: editUsername,
          email: editEmail,
          adminNote: editAdminNote,
          isBlocked: editIsBlocked
        })
      });

      const data = await res.json();
      if (data.success) {
        if (data.subscriptions) {
          setSubscriptions(data.subscriptions);
        }
        await fetchSubscriptions();
        showNotice(`✅ Пользователь ${editingUser.userId} успешно обновлен!`);
        if (onUpdateSubscription && data.subscription && isTargetCurrentAdminUser(editingUser.userId)) {
          onUpdateSubscription(data.subscription);
        }
        setEditingUser(null);
      } else {
        showNotice(`❌ Ошибка обновления: ${data.message || 'Запрос отклонен'}`);
      }
    } catch (err: any) {
      showNotice(`❌ Ошибка сети: ${err.message}`);
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleTriggerRecurringCheck = async () => {
    setIsCheckingRecurring(true);
    setRecurringCheckResult(null);
    try {
      const res = await fetchWithRetry('/api/admin/yookassa/trigger-recurring-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      setRecurringCheckResult(data.result || data);
      showNotice(data.message || 'Проверка автопродлений выполнена!');
    } catch (err: any) {
      showNotice(`Ошибка при проверке автопродлений: ${err?.message || err}`);
    } finally {
      setIsCheckingRecurring(false);
    }
  };

  // YooKassa Transactions & Counter State
  const [yooTransactions, setYooTransactions] = useState<YooKassaTransaction[]>([]);
  const [yooStats, setYooStats] = useState<YooKassaStats | null>(null);
  const [isLoadingYooTransactions, setIsLoadingYooTransactions] = useState<boolean>(false);
  const [isSyncingYooTransactions, setIsSyncingYooTransactions] = useState<boolean>(false);
  const [yooTxStatusFilter, setYooTxStatusFilter] = useState<'all' | 'succeeded' | 'pending' | 'canceled'>('all');
  const [yooTxSearchQuery, setYooTxSearchQuery] = useState<string>('');
  const [isExportingYooExcel, setIsExportingYooExcel] = useState<boolean>(false);

  const fetchYooKassaTransactions = async () => {
    setIsLoadingYooTransactions(true);
    try {
      const res = await fetchWithRetry('/api/admin/yookassa/transactions');
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setYooTransactions(Array.isArray(data.transactions) ? data.transactions : []);
          if (data.stats) {
            setYooStats(data.stats);
          }
        }
      }
    } catch (e) {
      console.warn('Could not fetch YooKassa transactions:', e);
    } finally {
      setIsLoadingYooTransactions(false);
    }
  };

  const handleSyncYooKassaTransactions = async () => {
    setIsSyncingYooTransactions(true);
    try {
      const res = await fetchWithRetry('/api/admin/yookassa/sync-transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (data.success) {
        if (Array.isArray(data.transactions)) {
          setYooTransactions(data.transactions);
        }
        if (data.stats) {
          setYooStats(data.stats);
        }
        showNotice(data.message || `Синхронизировано ${data.syncedCount ?? 0} транзакций из ЮKassa!`);
      } else {
        showNotice(`❌ Ошибка синхронизации: ${data.message || 'Не удалось получить платежи'}`);
      }
    } catch (err: any) {
      showNotice(`❌ Ошибка соединения с ЮKassa API: ${err?.message || err}`);
    } finally {
      setIsSyncingYooTransactions(false);
    }
  };

  const handleExportYooKassaExcel = (filteredList?: YooKassaTransaction[]) => {
    setIsExportingYooExcel(true);
    try {
      const listToExport = filteredList || yooTransactions;
      const result = exportYooKassaTransactionsToExcel(listToExport, yooStats || undefined);
      if (result.success) {
        showNotice(`📊 Файл «${result.filename}» с ${result.count} транзакциями успешно скачан!`);
      }
    } catch (err: any) {
      showNotice(`❌ Ошибка экспорта транзакций в Excel: ${err?.message || err}`);
    } finally {
      setIsExportingYooExcel(false);
    }
  };

  // Administrators management state
  const [adminEmailsList, setAdminEmailsList] = useState<string[]>(() => [...getAuthorizedAdminEmails()]);
  const [newAdminEmailInput, setNewAdminEmailInput] = useState<string>('');
  const [isAddingAdmin, setIsAddingAdmin] = useState<boolean>(false);
  const [deletingAdminEmail, setDeletingAdminEmail] = useState<string | null>(null);
  const [confirmingRemoveEmail, setConfirmingRemoveEmail] = useState<string | null>(null);
  const [adminActionNotice, setAdminActionNotice] = useState<string | null>(null);
  const [adminActionError, setAdminActionError] = useState<string | null>(null);

  const fetchAdminList = async () => {
    try {
      const res = await fetchWithRetry('/api/admin/administrators');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.adminEmails)) {
          const updated = setAuthorizedAdminEmails(data.adminEmails);
          setAdminEmailsList([...updated]);
        }
      }
    } catch (e) {
      console.warn('Could not fetch admin list:', e);
    }
  };

  useEffect(() => {
    fetchAdminList();
    fetchYooKassaConfig();
    fetchYooKassaTransactions();
  }, []);

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminActionError(null);
    setAdminActionNotice(null);
    const cleanEmail = newAdminEmailInput.trim().toLowerCase();
    if (!cleanEmail) {
      setAdminActionError('Введите адрес электронной почты');
      return;
    }

    setIsAddingAdmin(true);
    try {
      const res = await fetchWithRetry('/api/admin/add-administrator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json();
      if (data.success) {
        const nextList = data.adminEmails || [...adminEmailsList, cleanEmail];
        const updated = setAuthorizedAdminEmails(nextList);
        setAdminEmailsList([...updated]);
        setAdminActionNotice(data.message || `Администратор ${cleanEmail} успешно назначен!`);
        setNewAdminEmailInput('');
      } else {
        setAdminActionError(data.message || 'Ошибка назначения администратора');
      }
    } catch (err: any) {
      setAdminActionError(err?.message || 'Ошибка связи с сервером');
    } finally {
      setIsAddingAdmin(false);
    }
  };

  const handleRemoveAdmin = async (emailToRemove: string) => {
    setAdminActionError(null);
    setAdminActionNotice(null);
    setConfirmingRemoveEmail(null);
    setDeletingAdminEmail(emailToRemove);
    try {
      const res = await fetchWithRetry('/api/admin/remove-administrator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailToRemove }),
      });
      const data = await res.json();
      if (data.success) {
        const nextList = data.adminEmails || adminEmailsList.filter(e => e.toLowerCase() !== emailToRemove.toLowerCase());
        const updated = setAuthorizedAdminEmails(nextList);
        setAdminEmailsList([...updated]);
        setAdminActionNotice(data.message || `Права администратора для ${emailToRemove} отозваны.`);
      } else {
        setAdminActionError(data.message || 'Ошибка отзыва прав');
      }
    } catch (err: any) {
      setAdminActionError(err?.message || 'Ошибка связи с сервером');
    } finally {
      setDeletingAdminEmail(null);
    }
  };

  // Promo Codes state
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>(loadPromoCodes);
  const [isGeneratingPromo, setIsGeneratingPromo] = useState<boolean>(false);
  const [genPlan, setGenPlan] = useState<'pro' | 'vip' | 'vip_1m' | 'vip_2w'>('pro');
  const [genDurationDays, setGenDurationDays] = useState<number>(30);
  const [genMaxUses, setGenMaxUses] = useState<number>(1);
  const [genCustomCode, setGenCustomCode] = useState<string>('');
  const [genCount, setGenCount] = useState<number>(1);
  const [genNote, setGenNote] = useState<string>('');
  const [copiedPromoId, setCopiedPromoId] = useState<string | null>(null);
  const [promoFilterPlan, setPromoFilterPlan] = useState<string>('all');
  const [promoSearchQuery, setPromoSearchQuery] = useState<string>('');

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchPromoCodesFromServer().then(setPromoCodes).catch(() => {});
    if (activeTab === 'promocodes') {
      const interval = setInterval(() => {
        if (document.visibilityState === 'hidden') return;
        fetchPromoCodesFromServer().then(setPromoCodes).catch(() => {});
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [isAuthenticated, activeTab]);

  // Support Chat state
  const [supportMessages, setSupportMessages] = useState<SupportMessage[]>(loadSupportMessages);
  const [selectedChatUserId, setSelectedChatUserId] = useState<string | null>(null);
  const [externalChatTargets, setExternalChatTargets] = useState<
    Record<string, { userId: string; username: string; userEmail?: string; pushUserId?: string }>
  >({});
  const [adminReplyText, setAdminReplyText] = useState('');
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const replyInputRef = useRef<HTMLInputElement | null>(null);
  const [isSupportBroadcastOpen, setIsSupportBroadcastOpen] = useState(false);
  const [supportBroadcastTitle, setSupportBroadcastTitle] = useState('');
  const [supportBroadcastText, setSupportBroadcastText] = useState('');
  const [supportBroadcastSendPush, setSupportBroadcastSendPush] = useState(true);
  const [supportBroadcastSendTelegram, setSupportBroadcastSendTelegram] = useState(true);
  const [isConfirmingSupportBroadcast, setIsConfirmingSupportBroadcast] = useState(false);
  const [isSendingSupportBroadcast, setIsSendingSupportBroadcast] = useState(false);
  const [supportBroadcastResult, setSupportBroadcastResult] = useState<{
    ok: boolean;
    message: string;
    stats?: SupportBroadcastStats;
  } | null>(null);
  const knownAdminSupportIdsRef = useRef<Set<string>>(new Set());
  const isInitialAdminSupportPollRef = useRef<boolean>(true);
  const activeTabRef = useRef<string>(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const supportMessagesRef = useRef<SupportMessage[]>(supportMessages);
  useEffect(() => {
    supportMessagesRef.current = supportMessages;
  }, [supportMessages]);

  const subscriptionsRef = useRef<any[]>([]);

  const openSupportChatForTarget = (target: Partial<SupportChatTargetUser> & { userId?: string }) => {
    setActiveTab('chat');
    const rawUserId = String(target?.userId || '').trim();
    const rawEmail = String(
      target?.userEmail ||
        (rawUserId.startsWith('user-') && rawUserId.includes('@') ? rawUserId.slice(5) : '') ||
        (rawUserId.includes('@') ? rawUserId : '')
    )
      .trim()
      .toLowerCase();
    const rawPushId = String(target?.pushUserId || rawUserId || (rawEmail ? `user-${rawEmail}` : '')).trim();
    const displayName = String(target?.userName || '').trim();

    if (!rawUserId && !rawEmail) return;

    // 1. Try to match an existing support message thread first so history stays unified
    const msgs = supportMessagesRef.current || [];
    const matchedMsg = msgs.find((m) => {
      if (!m || m.isBroadcast || m.userId === SUPPORT_BROADCAST_USER_ID) return false;
      if (rawUserId && (m.userId === rawUserId || m.pushUserId === rawUserId || m.webUserId === rawUserId)) return true;
      if (rawPushId && (m.pushUserId === rawPushId || m.userId === rawPushId)) return true;
      if (
        rawEmail &&
        ((m.userEmail && m.userEmail.toLowerCase() === rawEmail) ||
          (m.userId && m.userId.toLowerCase() === rawEmail) ||
          (m.pushUserId && m.pushUserId.toLowerCase() === `user-${rawEmail}`))
      ) {
        return true;
      }
      return false;
    });

    // 2. Otherwise try to match a registered subscriber record
    const subs = subscriptionsRef.current || [];
    const matchedSub = !matchedMsg
      ? subs.find((s) => {
          if (!s) return false;
          if (rawUserId && s.userId === rawUserId) return true;
          const sEmail = (s.userEmail || s.email || '').trim().toLowerCase();
          if (rawEmail && (sEmail === rawEmail || s.userId?.toLowerCase() === rawEmail)) return true;
          return false;
        })
      : undefined;

    const resolvedKey =
      (matchedMsg && (matchedMsg.userId || matchedMsg.userEmail)) ||
      (matchedSub && (matchedSub.userId || matchedSub.userEmail || matchedSub.email)) ||
      rawEmail ||
      rawUserId;

    if (!resolvedKey) return;

    setExternalChatTargets((prev) => ({
      ...prev,
      [resolvedKey]: {
        userId: resolvedKey,
        username:
          displayName ||
          matchedMsg?.username ||
          matchedSub?.firstName ||
          matchedSub?.username ||
          prev[resolvedKey]?.username ||
          rawEmail ||
          resolvedKey,
        userEmail:
          rawEmail ||
          matchedMsg?.userEmail ||
          matchedSub?.userEmail ||
          matchedSub?.email ||
          prev[resolvedKey]?.userEmail,
        pushUserId:
          rawPushId ||
          matchedMsg?.pushUserId ||
          prev[resolvedKey]?.pushUserId ||
          (rawEmail ? `user-${rawEmail}` : resolvedKey)
      }
    }));

    setSelectedChatUserId(resolvedKey);
    markSupportThreadAsRead(resolvedKey);

    setTimeout(() => {
      replyInputRef.current?.focus();
    }, 120);
  };

  // Consume pending support chat target passed via props (e.g. jump from Community Chat)
  useEffect(() => {
    if (!pendingSupportTarget) return;
    openSupportChatForTarget(pendingSupportTarget);
    onConsumePendingSupportTarget?.();
  }, [pendingSupportTarget]);

  // Listen for push/banner/community-chat click navigation to open a specific user support thread
  useEffect(() => {
    const handleOpenAdminSupportChat = (e: any) => {
      if (e?.detail && (e.detail.userId || e.detail.userEmail)) {
        openSupportChatForTarget(e.detail);
      } else {
        setActiveTab('chat');
      }
    };
    window.addEventListener('diaba:admin-open-support-chat', handleOpenAdminSupportChat);
    return () => {
      window.removeEventListener('diaba:admin-open-support-chat', handleOpenAdminSupportChat);
    };
  }, []);

  // Ensure admin's Web Push subscription is marked with isAdmin: true when authenticated
  useEffect(() => {
    if (!isAuthenticated) return;
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      subscribeToWebPushNotifications(profile).catch(() => {});
    }
  }, [isAuthenticated, profile]);

  useEffect(() => {
    if (!isAuthenticated) return;

    const processAdminSupportMessages = (msgs: SupportMessage[]) => {
      setSupportMessages(msgs);
      if (isInitialAdminSupportPollRef.current) {
        isInitialAdminSupportPollRef.current = false;
        msgs.forEach((m) => {
          if (m && m.id) knownAdminSupportIdsRef.current.add(m.id);
        });
        return;
      }

      for (const m of msgs) {
        if (!m || !m.id || knownAdminSupportIdsRef.current.has(m.id)) continue;
        knownAdminSupportIdsRef.current.add(m.id);

        if (m.sender === 'user' && !m.id.startsWith('sup-intro-') && !isDemoSupportMessage(m)) {
          triggerSupportChatMessageAlert(m, 'to_admin', activeTabRef.current === 'chat', { isLiveNewMessage: true });
        }
      }
    };

    fetchSupportMessagesFromServer().then(processAdminSupportMessages).catch(() => {});
    const interval = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      fetchSupportMessagesFromServer().then(processAdminSupportMessages).catch(() => {});
    }, 3500);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  // User Subscriptions List State
  const [subscriptions, setSubscriptions] = useState<UserSubscription[]>([]);
  useEffect(() => {
    subscriptionsRef.current = subscriptions;
  }, [subscriptions]);
  const [isLoadingSubscriptions, setIsLoadingSubscriptions] = useState<boolean>(false);
  const [subSearchQuery, setSubSearchQuery] = useState('');
  const [subFilterPlan, setSubFilterPlan] = useState<'all' | 'free' | 'pro' | 'vip_1m' | 'vip_2w' | 'vip' | 'vip_lifetime'>('all');
  const [subFilterStatus, setSubFilterStatus] = useState<'all' | 'active' | 'expired' | 'pending_approval'>('all');
  const [subFilterPlatform, setSubFilterPlatform] = useState<'all' | 'telegram' | 'web'>('all');
  const [subFilterInstall, setSubFilterInstall] = useState<'all' | 'installed' | 'browser'>('all');
  const [subFilterActivity, setSubFilterActivity] = useState<'all' | 'dau' | 'wau' | 'mau'>('all');
  const [onlyOnlineFilter, setOnlyOnlineFilter] = useState<boolean>(false);
  const [cloudRegistryStatus, setCloudRegistryStatus] = useState<{
    enabled?: boolean;
    connected?: boolean;
    projectId?: string;
    databaseId?: string;
    lastCloudSyncAt?: string | null;
    cloudParticipantsCount?: number;
  } | null>(null);
  const [isSyncingCloudRegistry, setIsSyncingCloudRegistry] = useState<boolean>(false);

  // Real-time Users Online & Total Statistics
  const [usersStats, setUsersStats] = useState<UsersOnlineStats>({
    onlineCount: 1,
    totalCount: 1,
    installedCount: 0,
    dau: 1,
    wau: 1,
    mau: 1,
    stickyFactor: 100,
    newToday: 0,
    newThisWeek: 0,
    onlineUsers: [],
    breakdown: {
      pro: 0,
      vip: 0,
      free: 0,
      telegram: 0,
      web: 0,
      installed: 0,
      dau: 1,
      wau: 1,
      mau: 1,
      stickyFactor: 100,
      newToday: 0,
      newThisWeek: 0,
    },
  });

  const fetchUsersStats = async () => {
    try {
      const res = await fetchWithRetry('/api/admin/users-stats');
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setUsersStats({
            onlineCount: data.onlineCount || 1,
            totalCount: data.totalCount || 1,
            installedCount: data.installedCount || data.breakdown?.installed || 0,
            dau: data.dau || data.breakdown?.dau || 0,
            wau: data.wau || data.breakdown?.wau || 0,
            mau: data.mau || data.breakdown?.mau || 0,
            stickyFactor: data.stickyFactor || data.breakdown?.stickyFactor || 0,
            newToday: data.newToday || data.breakdown?.newToday || 0,
            newThisWeek: data.newThisWeek || data.breakdown?.newThisWeek || 0,
            onlineUsers: data.onlineUsers || [],
            breakdown: data.breakdown || { pro: 0, vip: 0, free: 0, telegram: 0, web: 0, installed: data.installedCount || 0 },
            updatedAt: data.updatedAt,
          });
          if (data.cloudRegistryStatus) {
            setCloudRegistryStatus(data.cloudRegistryStatus);
          }
        }
      }
    } catch {
      // quiet fallback
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchUsersStats();
      const interval = setInterval(() => {
        if (document.visibilityState === 'hidden') return;
        fetchUsersStats();
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [isAuthenticated]);

  const fetchSubscriptions = async () => {
    setIsLoadingSubscriptions(true);
    try {
      const [subsRes] = await Promise.all([
        fetchWithRetry('/api/admin/subscriptions'),
        fetchUsersStats()
      ]);
      if (subsRes && subsRes.ok) {
        const data = await subsRes.json();
        if (data.success && Array.isArray(data.subscriptions)) {
          setSubscriptions(data.subscriptions);
          // Keep usersStats strictly synchronized with the canonical subscriptions registry
          const sList = data.subscriptions;
          const proC = sList.filter((s: any) => s.plan === 'pro' && s.status !== 'expired').length;
          const vipC = sList.filter((s: any) => s.plan && s.plan.startsWith('vip') && s.status !== 'expired').length;
          const freeC = sList.filter((s: any) => !s.plan || s.plan === 'free' || s.status === 'expired').length;
          const instC = sList.filter((s: any) => s.isInstalled || s.isStandalone).length;
          const tgC = sList.filter((s: any) => s.platform === 'telegram' || s.userId.startsWith('tg-')).length;
          const webC = sList.filter((s: any) => s.platform !== 'telegram' && !s.userId.startsWith('tg-')).length;
          setUsersStats((prev) => ({
            ...prev,
            totalCount: sList.length,
            installedCount: instC,
            breakdown: {
              pro: proC,
              vip: vipC,
              free: freeC,
              telegram: tgC,
              web: webC,
              installed: instC,
            },
          }));
        }
        if (data.cloudRegistryStatus) {
          setCloudRegistryStatus(data.cloudRegistryStatus);
        }
      }
    } catch {
      // quiet fallback
    } finally {
      setIsLoadingSubscriptions(false);
    }
  };

  const handleSyncCloudRegistry = async () => {
    setIsSyncingCloudRegistry(true);
    try {
      const res = await fetchWithRetry('/api/admin/cloud-registry-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (data.success) {
        if (Array.isArray(data.subscriptions)) {
          setSubscriptions(data.subscriptions);
        }
        if (data.cloudRegistryStatus) {
          setCloudRegistryStatus(data.cloudRegistryStatus);
        }
        showNotice(data.message || 'Синхронизация реестра с облачной базой Firestore выполнена!');
      } else {
        showNotice(`❌ Ошибка облачной синхронизации: ${data.message || 'Не удалось синхронизировать'}`);
      }
    } catch (err: any) {
      showNotice(`❌ Ошибка связи с облачной БД: ${err?.message || err}`);
    } finally {
      setIsSyncingCloudRegistry(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'users' || activeTab === 'chat') {
      fetchSubscriptions();
      const interval = setInterval(fetchSubscriptions, 4000);
      return () => clearInterval(interval);
    }
  }, [activeTab]);

  const handleGeneratePromoCodes = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsGeneratingPromo(true);
    try {
      const res = await generatePromoCodeOnServer({
        plan: genPlan,
        durationDays: genDurationDays,
        maxUses: genMaxUses,
        customCode: genCustomCode.trim(),
        count: genCount,
        note: genNote.trim()
      });
      if (res.success && res.promocodes) {
        setPromoCodes(res.promocodes);
        showNotice(`🎉 Успешно создано промокодов: ${res.created?.length || genCount}!`);
        setGenCustomCode('');
        setGenNote('');
      }
    } catch (err: any) {
      showNotice(err?.message || 'Ошибка генерации промокода');
    } finally {
      setIsGeneratingPromo(false);
    }
  };

  const handleQuickPresetPromo = async (plan: 'pro' | 'vip' | 'vip_1m' | 'vip_2w', days: number, maxUses: number, note: string) => {
    setIsGeneratingPromo(true);
    try {
      const res = await generatePromoCodeOnServer({
        plan,
        durationDays: days,
        maxUses,
        note
      });
      if (res.success && res.promocodes) {
        setPromoCodes(res.promocodes);
        showNotice(`✨ Создан быстрый промокод для ${plan === 'vip' ? 'VIP' : plan === 'vip_1m' ? 'VIP 1m' : plan === 'vip_2w' ? 'VIP 2w' : 'PRO'} на ${days} дн.!`);
      }
    } catch (err: any) {
      showNotice(err?.message || 'Ошибка создания промокода');
    } finally {
      setIsGeneratingPromo(false);
    }
  };

  // Promo code deletion state for two-step confirmation
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const handleDeletePromoCode = async (id: string, code: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    
    // Instant optimistic update in local state
    const cleanCode = code.trim().toUpperCase();
    setPromoCodes((prev) => prev.filter((p) => p.id !== id && p.code.trim().toUpperCase() !== cleanCode));
    setDeleteConfirmId(null);
    showNotice(`Промокод «${code}» успешно удален.`);

    try {
      const updated = await deletePromoCodeOnServer(id, code);
      if (Array.isArray(updated)) {
        setPromoCodes(updated);
      }
    } catch (err: any) {
      console.warn('Delete promo code error:', err);
    }
  };

  const handleClearPromoCodes = async (filter: 'exhausted' | 'inactive' | 'all') => {
    const label = filter === 'exhausted' ? 'исчерпанные' : filter === 'inactive' ? 'неактивные' : 'все';
    // Instant optimistic update
    if (filter === 'exhausted') {
      setPromoCodes((prev) => prev.filter((p) => p.usedCount < p.maxUses));
    } else if (filter === 'inactive') {
      setPromoCodes((prev) => prev.filter((p) => p.isActive));
    } else if (filter === 'all') {
      setPromoCodes([]);
    }
    showNotice(`Удалены ${label} промокоды.`);

    try {
      const updated = await clearPromoCodesOnServer(filter);
      if (Array.isArray(updated)) {
        setPromoCodes(updated);
      }
    } catch (err: any) {
      console.warn('Clear promo codes error:', err);
    }
  };

  const handleTogglePromoCode = async (id: string, code: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const cleanCode = code.trim().toUpperCase();
    setPromoCodes((prev) => prev.map((p) => {
      if (p.id === id || p.code.trim().toUpperCase() === cleanCode) {
        return { ...p, isActive: !p.isActive };
      }
      return p;
    }));

    try {
      const updated = await togglePromoCodeOnServer(id, code);
      if (Array.isArray(updated)) {
        setPromoCodes(updated);
      }
      showNotice(`Статус промокода «${code}» изменен.`);
    } catch (err: any) {
      console.warn('Toggle promo code error:', err);
    }
  };

  const handleCopyPromoCode = (code: string, id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopiedPromoId(id);
    setTimeout(() => setCopiedPromoId(null), 2000);
    showNotice(`Промокод «${code}» скопирован в буфер!`);
  };

  // Filter support messages by 1-month (30 days) retention window and exclude demo messages
  const validSupportMessages = supportMessages.filter((m) => {
    return isSupportMessageWithinRetention(m);
  });

  const unreadSupportCount = validSupportMessages.filter((m) => m.sender === 'user' && !m.isRead).length;

  // Separate broadcast messages from personal 1-on-1 user threads
  const supportBroadcastMessages = validSupportMessages
    .filter((m) => Boolean(m.isBroadcast || m.userId === SUPPORT_BROADCAST_USER_ID))
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const chatThreads = validSupportMessages.reduce<Record<string, { userId: string; username: string; userEmail?: string; messages: SupportMessage[]; lastTimestamp: string; hasUnread: boolean; planName?: string }>>((acc, msg) => {
    if (msg.isBroadcast || msg.userId === SUPPORT_BROADCAST_USER_ID) return acc;
    const key = msg.userId || msg.userEmail || 'unknown';
    if (!acc[key]) {
      acc[key] = {
        userId: key,
        username: msg.username || msg.userEmail || key,
        userEmail: msg.userEmail,
        messages: [],
        lastTimestamp: msg.timestamp,
        hasUnread: false
      };
    }
    acc[key].messages.push(msg);
    if (new Date(msg.timestamp).getTime() > new Date(acc[key].lastTimestamp).getTime()) {
      acc[key].lastTimestamp = msg.timestamp;
      if (msg.username && msg.username !== 'Пользователь') {
        acc[key].username = msg.username;
      }
    }
    if (msg.sender === 'user' && !msg.isRead) {
      acc[key].hasUnread = true;
    }
    return acc;
  }, {});

  // Also include all subscriptions so admin can select any registered user and write to them
  subscriptions.forEach(sub => {
    if (!sub || (!sub.userId && !sub.userEmail)) return;
    if (['tg-892104', 'tg-771209', 'web-user-demo'].includes(sub.userId)) return;
    const key = sub.userId || sub.userEmail || 'unknown';
    if (!chatThreads[key]) {
      chatThreads[key] = {
        userId: key,
        username: sub.firstName || sub.username || key,
        userEmail: sub.userEmail,
        messages: [],
        lastTimestamp: sub.activatedAt || new Date().toISOString(),
        hasUnread: false,
        planName: sub.planName
      };
    } else {
      if (sub.planName && !chatThreads[key].planName) {
        chatThreads[key].planName = sub.planName;
      }
    }
  });

  // Also include users opened directly from Community Chat so their name/email appear immediately
  (Object.values(externalChatTargets) as Array<{
    userId: string;
    username: string;
    userEmail?: string;
    pushUserId?: string;
  }>).forEach((ext) => {
    if (!ext || !ext.userId) return;
    if (!chatThreads[ext.userId]) {
      chatThreads[ext.userId] = {
        userId: ext.userId,
        username: ext.username || ext.userEmail || ext.userId,
        userEmail: ext.userEmail,
        messages: [],
        lastTimestamp: new Date().toISOString(),
        hasUnread: false
      };
    } else {
      if ((!chatThreads[ext.userId].username || chatThreads[ext.userId].username === ext.userId || chatThreads[ext.userId].username === 'Пользователь') && ext.username) {
        chatThreads[ext.userId].username = ext.username;
      }
      if (!chatThreads[ext.userId].userEmail && ext.userEmail) {
        chatThreads[ext.userId].userEmail = ext.userEmail;
      }
    }
  });

  const sortedThreads = (Object.values(chatThreads) as Array<{ userId: string; username: string; userEmail?: string; messages: SupportMessage[]; lastTimestamp: string; hasUnread: boolean; planName?: string }>).sort((a, b) => {
    if (a.userId === selectedChatUserId && b.userId !== selectedChatUserId) return -1;
    if (b.userId === selectedChatUserId && a.userId !== selectedChatUserId) return 1;
    const aHasMsg = a.messages.length > 0 ? 1 : 0;
    const bHasMsg = b.messages.length > 0 ? 1 : 0;
    if (aHasMsg !== bHasMsg) return bHasMsg - aHasMsg;
    return new Date(b.lastTimestamp).getTime() - new Date(a.lastTimestamp).getTime();
  });

  const handleSelectThread = (threadUserId: string) => {
    setSelectedChatUserId(threadUserId);
    markSupportThreadAsRead(threadUserId);
    const updated = supportMessages.map((m) => {
      if ((m.userId === threadUserId || m.userEmail === threadUserId) && m.sender === 'user') {
        return { ...m, isRead: true };
      }
      return m;
    });
    setSupportMessages(updated);
  };

  const handleDeleteThread = async (threadUserId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Удалить диалог с пользователем ${threadUserId}?`)) return;
    const idsToDelete = supportMessages
      .filter((m) => m.userId === threadUserId || m.userEmail === threadUserId)
      .map((m) => m.id)
      .filter(Boolean);
    if (idsToDelete.length > 0) {
      markSupportIdsDeletedLocally(idsToDelete);
    }
    try {
      await fetch('/api/support/delete-thread', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: threadUserId, clientNow: Date.now() })
      });
    } catch (err) {
      console.warn('Delete thread error:', err);
    }
    const updated = supportMessages.filter(m => m.userId !== threadUserId && m.userEmail !== threadUserId);
    setSupportMessages(updated);
    saveSupportMessages(updated);
    if (selectedChatUserId === threadUserId) {
      setSelectedChatUserId(null);
    }
    showNotice('Диалог успешно удален.');
  };

  const handleClearAllChat = async () => {
    if (!window.confirm('Вы действительно хотите полностью очистить историю всех сообщений чата поддержки?')) return;
    const allIds = supportMessages.map((m) => m.id).filter(Boolean);
    if (allIds.length > 0) {
      markSupportIdsDeletedLocally(allIds);
    }
    try {
      await fetch('/api/support/clear-all', { method: 'POST' });
    } catch (err) {
      console.warn('Clear all support messages error:', err);
    }
    setSupportMessages([]);
    saveSupportMessages([]);
    setSelectedChatUserId(null);
    showNotice('История чата полностью очищена.');
  };

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChatUserId || !adminReplyText.trim()) return;

    // If the pinned "All Users Broadcast" channel is selected, route to mass broadcast
    if (selectedChatUserId === SUPPORT_BROADCAST_USER_ID) {
      setSupportBroadcastText(adminReplyText.trim());
      setAdminReplyText('');
      setIsSupportBroadcastOpen(true);
      setIsConfirmingSupportBroadcast(true);
      return;
    }

    const thread = chatThreads[selectedChatUserId];
    const externalMeta = externalChatTargets[selectedChatUserId];
    const lastUserMsg = thread?.messages
      ? [...thread.messages].reverse().find((m) => m.sender === 'user' || m.webUserId || m.pushUserId)
      : undefined;
    const textToSend = adminReplyText.trim();
    setAdminReplyText('');
    const updated = await sendAdminSupportReply(
      selectedChatUserId,
      textToSend,
      thread?.username || externalMeta?.username || 'Пользователь',
      thread?.userEmail || externalMeta?.userEmail || '',
      lastUserMsg?.webUserId,
      lastUserMsg?.pushUserId || externalMeta?.pushUserId
    );
    updated.forEach((m) => {
      if (m && m.id) knownAdminSupportIdsRef.current.add(m.id);
    });
    setSupportMessages(updated);
  };

  const handleSendSupportBroadcast = async () => {
    const cleanText = supportBroadcastText.trim();
    if (!cleanText || isSendingSupportBroadcast) return;

    setIsSendingSupportBroadcast(true);
    setSupportBroadcastResult(null);

    const res = await sendAdminSupportBroadcast({
      title: supportBroadcastTitle.trim() || undefined,
      text: cleanText,
      adminEmail: profile?.email || 'wowodoley@gmail.com',
      adminUsername: subscription?.username || profile?.name || '',
      isAdminAuthed: isAuthenticated,
      sendPush: supportBroadcastSendPush,
      sendTelegram: supportBroadcastSendTelegram,
    });

    if (res.success) {
      if (res.message?.id) {
        knownAdminSupportIdsRef.current.add(res.message.id);
        markSupportMessageAlertedLocally(res.message.id);
      }
      res.messages.forEach((m) => {
        if (m && m.id) knownAdminSupportIdsRef.current.add(m.id);
      });
      setSupportMessages(res.messages);
      setSupportBroadcastText('');
      setSupportBroadcastTitle('');
      setIsConfirmingSupportBroadcast(false);
      setSelectedChatUserId(SUPPORT_BROADCAST_USER_ID);
      setSupportBroadcastResult({
        ok: true,
        message: 'Массовая рассылка успешно отправлена всем пользователям!',
        stats: res.stats,
      });
      showNotice('📢 Массовая рассылка отправлена всем пользователям!');
    } else {
      setSupportBroadcastResult({
        ok: false,
        message: res.error || 'Не удалось отправить массовую рассылку',
      });
    }

    setIsSendingSupportBroadcast(false);
  };

  const handleDeleteSingleSupportMessage = async (messageId: string) => {
    const updated = await deleteSupportMessageOnServer(messageId);
    setSupportMessages(updated);
    showNotice('Сообщение рассылки удалено.');
  };

  const handleRefreshData = async () => {
    setIsRefreshingData(true);
    try {
      if (onRefreshPaymentRequests) {
        await onRefreshPaymentRequests();
      } else {
        const res = await fetch('/api/admin/pending-payments');
        await res.json();
      }
      showNotice('Данные листа ожидания успешно обновлены!');
    } catch (e) {
      showNotice('Ошибка при обновлении данных.');
    } finally {
      setTimeout(() => setIsRefreshingData(false), 500);
    }
  };

  // Filter payment requests and exclude any demo requests
  const validRequests = (paymentRequests || []).filter((req) => {
    if (!req || !req.id) return false;
    if (['pay-req-101', 'pay-req-102', 'pay-req-103'].includes(req.id)) return false;
    if (['alex_diabet', 'elena_t1d', 'dmitry_v'].includes(req.username)) return false;
    if (req.userId === 'web-user-demo') return false;
    return true;
  });

  // Filter & Search states for Payment Queue
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [rejectNoteInput, setRejectNoteInput] = useState<Record<string, string>>({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);

  // Manual payment creation modal
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [manualUserId, setManualUserId] = useState('');
  const [manualUsername, setManualUsername] = useState('');
  const [manualFirstName, setManualFirstName] = useState('');
  const [manualPlan, setManualReqPlan] = useState<SubscriptionPlan>('pro');
  const [manualTransId, setManualTransId] = useState('');
  const [manualBank, setManualBank] = useState('Сбер (СберБанк)');
  const [manualPhotoUrl, setManualPhotoUrl] = useState<string | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);

  // Local editable states
  const [plansLastSaved, setPlansLastSaved] = useState<string | null>(getPlansLastUpdated);
  const [editablePlans, setEditablePlans] = useState<PlanConfig[]>(() => {
    const base = plansConfig && plansConfig.length > 0 ? plansConfig : DEFAULT_PLANS_CONFIG;
    return base.map((p) => {
      if (p.id === 'free' && !p.features.some((f: string) => f.toLowerCase().includes('спорт') || f.toLowerCase().includes('met'))) {
        return {
          ...p,
          features: [
            ...p.features.slice(0, 2),
            'Калькулятор спорта и падения сахара (шкала MET 1.0)',
            ...p.features.slice(2)
          ]
        };
      }
      return p;
    });
  });
  const [editableSbp, setEditableSbp] = useState<SbpRequisites>(() => {
    if (sbpRequisites && sbpRequisites.phoneNumber) {
      return sbpRequisites;
    }
    return DEFAULT_SBP_REQUISITES;
  });

  const [editableCrypto, setEditableCrypto] = useState<CryptoRequisites>(() => {
    return loadCryptoRequisites();
  });
  const lastCryptoActionRef = React.useRef<number>(0);
  const lastSbpActionRef = React.useRef<number>(0);

  const fetchCryptoConfig = async () => {
    const reqStart = Date.now();
    try {
      const res = await fetchWithRetry('/api/subscription/crypto');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.crypto && lastCryptoActionRef.current <= reqStart) {
          saveCryptoRequisites(data.crypto);
          setEditableCrypto(loadCryptoRequisites());
        }
      }
    } catch (e) {
      console.warn('Could not fetch crypto config:', e);
    }
  };

  const syncCryptoConfigToAllStores = async (nextCrypto: CryptoRequisites, noticeText?: string) => {
    lastCryptoActionRef.current = Date.now();
    setEditableCrypto(nextCrypto);
    saveCryptoRequisites(nextCrypto);
    const updatedSbp = { ...editableSbp, crypto: nextCrypto };
    setEditableSbp(updatedSbp);
    onUpdateSbpRequisites(updatedSbp);
    saveSbpRequisites(updatedSbp);

    try {
      const res = await fetchWithRetry('/api/admin/update-crypto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ crypto: nextCrypto }),
      });
      const data = await res.json();
      if (noticeText) {
        showNotice(noticeText);
      } else if (data.success) {
        showNotice('✅ Реквизиты криптовалют (BTC, USDT, TON) сохранены и синхронизированы!');
      } else {
        showNotice('✅ Реквизиты сохранены локально.');
      }
    } catch {
      if (noticeText) {
        showNotice(noticeText);
      } else {
        showNotice('✅ Реквизиты сохранены локально.');
      }
    }
  };

  const handleSaveCrypto = async () => {
    await syncCryptoConfigToAllStores(editableCrypto);
  };

  // Track initial mounts to prevent accidental auto-save on initial load
  const isInitialPlansSync = React.useRef(true);
  const isInitialSbpSync = React.useRef(true);
  const isInitialYooKassaSync = React.useRef(true);

  // Sync external props on load
  useEffect(() => {
    if (plansConfig && plansConfig.length > 0) {
      setEditablePlans(
        plansConfig.map((p) => {
          if (p.id === 'free' && !p.features.some((f: string) => f.toLowerCase().includes('спорт') || f.toLowerCase().includes('met'))) {
            return {
              ...p,
              features: [
                ...p.features.slice(0, 2),
                'Калькулятор спорта и падения сахара (шкала MET 1.0)',
                ...p.features.slice(2)
              ]
            };
          }
          return p;
        })
      );
    }
  }, [plansConfig]);

  useEffect(() => {
    if (sbpRequisites && sbpRequisites.phoneNumber) {
      if (Date.now() - lastSbpActionRef.current < 3000) return;
      setEditableSbp((prev) => ({
        ...sbpRequisites,
        isEnabled: typeof sbpRequisites.isEnabled === 'boolean' ? sbpRequisites.isEnabled : (typeof prev.isEnabled === 'boolean' ? prev.isEnabled : true),
        crypto: loadCryptoRequisites() || prev.crypto || sbpRequisites.crypto,
      }));
    }
  }, [sbpRequisites]);

  // Debounced Auto-Save for Tariff Plans
  useEffect(() => {
    if (isInitialPlansSync.current) {
      isInitialPlansSync.current = false;
      return;
    }
    const timer = setTimeout(() => {
      const nowIso = new Date().toISOString();
      onUpdatePlansConfig(editablePlans);
      savePlansConfig(editablePlans, nowIso);
      setPlansLastSaved(nowIso);

      fetch('/api/admin/update-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plans: editablePlans, updatedAt: nowIso }),
      }).catch((e) => console.warn('Auto-save plans fail:', e));
    }, 600);
    return () => clearTimeout(timer);
  }, [editablePlans]);

  // Debounced Auto-Save for SBP Requisites
  useEffect(() => {
    if (isInitialSbpSync.current) {
      isInitialSbpSync.current = false;
      return;
    }
    const timer = setTimeout(() => {
      const sbpWithFreshCrypto = {
        ...editableSbp,
        crypto: editableCrypto || loadCryptoRequisites(),
      };
      onUpdateSbpRequisites(sbpWithFreshCrypto);
      saveSbpRequisites(sbpWithFreshCrypto);

      fetch('/api/admin/update-sbp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sbp: sbpWithFreshCrypto }),
      }).catch((e) => console.warn('Auto-save SBP fail:', e));
    }, 600);
    return () => clearTimeout(timer);
  }, [editableSbp]);

  // Debounced Auto-Save for YooKassa Config
  useEffect(() => {
    if (isInitialYooKassaSync.current) {
      isInitialYooKassaSync.current = false;
      return;
    }
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('diaba_yookassa_config_v1', JSON.stringify(yooKassaConfig));
      } catch {}

      if (yooKassaConfig.shopId && yooKassaConfig.secretKey) {
        fetch('/api/admin/yookassa/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(yooKassaConfig)
        }).catch((e) => console.warn('Auto-save YooKassa fail:', e));
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [yooKassaConfig]);
  const [targetUserId, setTargetUserId] = useState('web-user');
  const [manualPlanAssign, setManualPlanAssign] = useState<'free' | 'pro' | 'vip_1m' | 'vip_2w' | 'vip' | 'vip_lifetime'>('pro');
  const [newFeatureInput, setNewFeatureInput] = useState<Record<string, string>>({});
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [draggedFeatureInfo, setDraggedFeatureInfo] = useState<{ planId: string; index: number; featureText: string } | null>(null);
  const [dragOverPlanId, setDragOverPlanId] = useState<string | null>(null);
  const [showCatalogForPlanId, setShowCatalogForPlanId] = useState<string | null>(null);
  const [featurePreviewModal, setFeaturePreviewModal] = useState<{
    title: string;
    capability: CapabilityDefinition | null;
  } | null>(null);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === 'mordovckay28') {
      setIsAuthenticated(true);
      try {
        localStorage.setItem('diabaai_admin_authed', 'true');
        if (profile?.email && getAuthorizedAdminEmails().includes(profile.email.trim().toLowerCase())) {
          localStorage.setItem('diabaai_admin_email', profile.email.trim().toLowerCase());
        }
      } catch (err) {
        console.warn('Could not save auth state:', err);
      }
      setAuthError('');
      showNotice('Успешная авторизация в Административной панели!');
    } else {
      setAuthError('Неверный пароль доступа супер-администратора');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setPassword('');
    try {
      localStorage.removeItem('diabaai_admin_authed');
      localStorage.removeItem('diabaai_admin_email');
    } catch (err) {
      console.warn('Could not remove auth state:', err);
    }
    showNotice('Вы вышли из административной панели.');
  };

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 4000);
  };

  // Payment Queue Approve Handler
  const handleApprove = async (req: PaymentRequest) => {
    try {
      const res = await fetch('/api/admin/approve-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: req.id }),
      });
      const data = await res.json();
      if (data.success && data.subscription) {
        if (onApprovePayment) onApprovePayment(req.id);
        showNotice(`✅ Оплата ${req.transactionId} для @${req.username || req.userId} подтверждена! Тариф ${req.plan.toUpperCase()} активирован.`);
      } else {
        if (onApprovePayment) onApprovePayment(req.id);
        showNotice(`✅ Оплата ${req.transactionId} подтверждена.`);
      }
    } catch (e) {
      if (onApprovePayment) onApprovePayment(req.id);
      showNotice(`✅ Оплата ${req.transactionId} подтверждена.`);
    }
  };

  // Payment Queue Reject Handler
  const handleReject = async (req: PaymentRequest) => {
    const note = rejectNoteInput[req.id] || 'Оплата не подтверждена в банк-клиенте СБП';
    try {
      await fetch('/api/admin/reject-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: req.id, adminNote: note }),
      });
      if (onRejectPayment) onRejectPayment(req.id, note);
      showNotice(`❌ Заявка ${req.transactionId} отклонена.`);
      setRejectingId(null);
    } catch (e) {
      if (onRejectPayment) onRejectPayment(req.id, note);
      showNotice(`❌ Заявка ${req.transactionId} отклонена.`);
      setRejectingId(null);
    }
  };

  // Payment Queue Delete Handler
  const handleDeleteRequest = async (requestId: string) => {
    try {
      await fetch('/api/admin/delete-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId }),
      });
      if (onDeletePaymentRequest) onDeletePaymentRequest(requestId);
      showNotice('Заявка удалена из листа ожидания.');
    } catch (e) {
      if (onDeletePaymentRequest) onDeletePaymentRequest(requestId);
      showNotice('Заявка удалена.');
    }
  };

  // Manual Payment Create Handler
  const handleCreateManualPayment = async () => {
    if (!manualUserId && !manualUsername) {
      alert('Укажите ID пользователя или Telegram Username');
      return;
    }
    const cleanUser = manualUserId.trim() || (manualUsername ? `tg-${manualUsername.replace('@', '')}` : 'web-user');
    const amountVal = manualPlan === 'vip_lifetime' ? 4990 : manualPlan === 'vip' ? 2490 : manualPlan === 'vip_2w' ? 0 : 290;
    
    try {
      const res = await fetch('/api/subscription/submit-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: cleanUser,
          username: manualUsername.replace('@', ''),
          firstName: manualFirstName || 'Пользователь',
          plan: manualPlan,
          amount: amountVal,
          paymentMethod: 'sbp',
          transactionRef: manualTransId || `SBP-${Math.floor(Math.random() * 899999 + 100000)}`,
          bank: manualBank,
          photoUrl: manualPhotoUrl || undefined
        })
      });
      const data = await res.json();
      if (data.success && data.paymentRequest) {
        if (onAddPaymentRequest) onAddPaymentRequest(data.paymentRequest);
        showNotice(`✅ Заявка ${data.paymentRequest.transactionId} успешно создана и сохранена!`);
      } else {
        showNotice('Заявка создана локально');
      }
    } catch (e) {
      const newReq: PaymentRequest = {
        id: `pay-req-${Date.now()}`,
        userId: cleanUser,
        username: manualUsername.replace('@', ''),
        firstName: manualFirstName || 'Пользователь',
        plan: manualPlan,
        planName: manualPlan === 'vip_lifetime' ? 'VIP Навсегда' : manualPlan === 'vip' ? 'VIP Годовой' : manualPlan === 'vip_2w' ? 'VIP 2 Недели' : 'PRO Премиум',
        amount: amountVal,
        paymentMethod: 'sbp',
        transactionId: manualTransId || `SBP-${Math.floor(Math.random() * 899999 + 100000)}`,
        bank: manualBank,
        photoUrl: manualPhotoUrl || undefined,
        createdAt: new Date().toISOString(),
        status: 'pending',
      };
      if (onAddPaymentRequest) onAddPaymentRequest(newReq);
      showNotice(`Добавлена заявка ${newReq.transactionId} в лист ожидания!`);
    }

    setShowManualAdd(false);
    setManualUserId('');
    setManualUsername('');
    setManualFirstName('');
    setManualTransId('');
    setManualPhotoUrl(null);
  };

  const pendingCount = validRequests.filter(r => r.status === 'pending' && r.paymentMethod !== 'yookassa').length;
  const approvedCount = validRequests.filter(r => r.status === 'approved').length;
  const rejectedCount = validRequests.filter(r => r.status === 'rejected').length;
  const pendingTotalVolume = validRequests.filter(r => r.status === 'pending' && r.paymentMethod !== 'yookassa').reduce((sum, r) => sum + r.amount, 0);

  // Filtered requests list
  const filteredRequests = validRequests.filter(r => {
    if (statusFilter === 'pending') {
      if (r.status !== 'pending' || r.paymentMethod === 'yookassa') return false;
    } else if (statusFilter !== 'all' && r.status !== statusFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchId = r.transactionId.toLowerCase().includes(q);
      const matchUser = r.userId.toLowerCase().includes(q) || (r.username && r.username.toLowerCase().includes(q)) || (r.firstName && r.firstName.toLowerCase().includes(q));
      const matchBank = r.bank && r.bank.toLowerCase().includes(q);
      const matchCrypto = (r.cryptoCurrency && r.cryptoCurrency.toLowerCase().includes(q)) || 
                          (r.cryptoNetwork && r.cryptoNetwork.toLowerCase().includes(q)) || 
                          (r.cryptoWalletAddress && r.cryptoWalletAddress.toLowerCase().includes(q)) ||
                          (r.paymentMethod === 'crypto' && ('крипта'.includes(q) || 'crypto'.includes(q) || 'криптовалюта'.includes(q)));
      return matchId || matchUser || matchBank || matchCrypto;
    }
    return true;
  });

  const handleSavePlans = () => {
    const nowIso = new Date().toISOString();
    onUpdatePlansConfig(editablePlans);
    savePlansConfig(editablePlans, nowIso);
    setPlansLastSaved(nowIso);

    fetch('/api/admin/update-plans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plans: editablePlans, updatedAt: nowIso }),
    }).catch((e) => console.warn('Server plans save fail:', e));

    showNotice(`✅ Конфигурация тарифов успешно сохранена! (${new Date(nowIso).toLocaleTimeString('ru-RU')})`);
  };

  const handleResetPlansToDefault = () => {
    if (window.confirm('Вы действительно хотите сбросить тарифы к начальным демо-настройкам?')) {
      const nowIso = new Date().toISOString();
      setEditablePlans(DEFAULT_PLANS_CONFIG);
      onUpdatePlansConfig(DEFAULT_PLANS_CONFIG);
      savePlansConfig(DEFAULT_PLANS_CONFIG, nowIso);
      setPlansLastSaved(nowIso);

      fetch('/api/admin/update-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plans: DEFAULT_PLANS_CONFIG, updatedAt: nowIso }),
      }).catch((e) => console.warn('Server plans reset fail:', e));

      showNotice('🔄 Тарифы сброшены к начальным фабричным настройкам.');
    }
  };

  const syncSbpConfigToAllStores = (nextSbp: SbpRequisites, noticeMessage?: string) => {
    lastSbpActionRef.current = Date.now();
    const sbpWithFreshCrypto: SbpRequisites = {
      ...nextSbp,
      crypto: editableCrypto || loadCryptoRequisites(),
    };
    setEditableSbp(sbpWithFreshCrypto);
    onUpdateSbpRequisites(sbpWithFreshCrypto);
    saveSbpRequisites(sbpWithFreshCrypto);

    fetchWithRetry('/api/admin/update-sbp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sbp: sbpWithFreshCrypto }),
    }).catch((e) => console.warn('Server SBP save fail:', e));

    if (noticeMessage) {
      showNotice(noticeMessage);
    }
  };

  const handleSaveSbp = () => {
    syncSbpConfigToAllStores(editableSbp, 'Реквизиты СБП обновлены и сохранены!');
  };

  const handleAddFeature = (planId: string) => {
    const feat = newFeatureInput[planId]?.trim();
    if (!feat) return;
    setEditablePlans((prev) =>
      prev.map((p) => (p.id === planId ? { ...p, features: [...p.features, feat] } : p))
    );
    setNewFeatureInput((prev) => ({ ...prev, [planId]: '' }));
  };

  const handleRemoveFeature = (planId: string, idx: number) => {
    setEditablePlans((prev) =>
      prev.map((p) =>
        p.id === planId ? { ...p, features: p.features.filter((_, i) => i !== idx) } : p
      )
    );
  };

  const handleMoveFeatureBetweenPlans = (
    fromPlanId: string,
    fromIndex: number,
    toPlanId: string,
    toIndex?: number
  ) => {
    if (fromIndex < 0) return;
    setEditablePlans((prev) => {
      const sourcePlan = prev.find((p) => p.id === fromPlanId);
      if (!sourcePlan || fromIndex >= sourcePlan.features.length) return prev;

      const featureToMove = sourcePlan.features[fromIndex];

      return prev.map((p) => {
        if (fromPlanId === toPlanId) {
          if (p.id !== fromPlanId) return p;
          const targetIndex = toIndex !== undefined ? toIndex : p.features.length - 1;
          if (fromIndex === targetIndex || targetIndex < 0) return p;
          const newFeatures = [...p.features];
          const [movedItem] = newFeatures.splice(fromIndex, 1);
          newFeatures.splice(targetIndex, 0, movedItem);
          return { ...p, features: newFeatures };
        } else {
          if (p.id === fromPlanId) {
            return {
              ...p,
              features: p.features.filter((_, i) => i !== fromIndex),
            };
          } else if (p.id === toPlanId) {
            const newFeatures = [...p.features];
            const targetIndex =
              toIndex !== undefined && toIndex >= 0 ? Math.min(toIndex, newFeatures.length) : newFeatures.length;
            newFeatures.splice(targetIndex, 0, featureToMove);
            return { ...p, features: newFeatures };
          }
          return p;
        }
      });
    });
  };

  const handleMoveFeature = (planId: string, fromIndex: number, toIndex: number) => {
    handleMoveFeatureBetweenPlans(planId, fromIndex, planId, toIndex);
  };

  const handleAddPresetCapability = (planId: string, featureTitle: string) => {
    setEditablePlans((prev) =>
      prev.map((p) => {
        if (p.id !== planId) return p;
        if (p.features.some((f) => f.toLowerCase().trim() === featureTitle.toLowerCase().trim())) {
          return p;
        }
        return { ...p, features: [...p.features, featureTitle] };
      })
    );
    showNotice(`Функция "${featureTitle}" добавлена в тариф!`);
  };

  const isTargetCurrentAdminUser = (targetId: string): boolean => {
    const currentId = (profile?.userId || subscription?.userId || '').toLowerCase();
    const currentEmail = (profile?.email || (typeof window !== 'undefined' ? localStorage.getItem('diabaai_user_email') : '') || '').toLowerCase();
    const targetLower = targetId.replace(/^@/, '').toLowerCase();
    return (
      targetLower === currentId ||
      targetLower === 'web-user' ||
      (currentEmail && targetLower === currentEmail) ||
      (['uchinserg@gmail.com', 'wowodoley@gmail.com', 'wowodoley', 'uchinserg'].includes(targetLower) &&
       ['uchinserg@gmail.com', 'wowodoley@gmail.com'].includes(currentEmail))
    );
  };

  const handleManualSubscriptionUpgrade = async () => {
    if (!targetUserId.trim()) {
      showNotice('❌ Укажите ID пользователя!');
      return;
    }
    const cleanUser = targetUserId.trim();
    const isFree = manualPlanAssign === 'free';
    try {
      const days = isFree ? 0 : manualPlanAssign === 'vip_lifetime' ? 36500 : manualPlanAssign === 'vip' ? 365 : (manualPlanAssign === 'vip_1m' || manualPlanAssign === 'vip_2w') ? 30 : 30;
      const res = await fetch('/api/admin/manage-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: cleanUser,
          plan: manualPlanAssign,
          status: isFree ? 'expired' : 'active',
          durationDays: days,
          paymentMethod: isFree ? 'admin_cancelled_to_free' : 'Ручная выдача Администратором',
          transactionId: isFree ? `CANCEL-FREE-${Date.now()}` : `ADMIN-MANUAL-${Date.now()}`
        })
      });
      const data = await res.json();
      if (data.success) {
        if (data.subscriptions) {
          setSubscriptions(data.subscriptions);
        }
        await fetchSubscriptions();
        if (isFree) {
          showNotice(`ℹ️ Подписка пользователя ${cleanUser} отменена. Переведен на бесплатный тариф Базовый.`);
        } else {
          showNotice(`✨ Пользователю ${cleanUser} успешно выдан тариф ${manualPlanAssign.toUpperCase()} на ${days} дн.!`);
        }

        if (onUpdateSubscription && data.subscription && isTargetCurrentAdminUser(cleanUser)) {
          onUpdateSubscription(data.subscription);
        }
      } else {
        showNotice(`❌ Ошибка: ${data.message || 'Не удалось обновить подписку'}`);
      }
    } catch (err: any) {
      showNotice(`❌ Ошибка сети: ${err.message}`);
    }
  };

  const handleQuickAssignPlan = async (userId: string, plan: string) => {
    const isFree = plan === 'free';
    const days = isFree ? 0 : plan === 'vip_lifetime' ? 36500 : plan === 'vip' ? 365 : 30;
    try {
      const res = await fetch('/api/admin/manage-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          plan,
          status: isFree ? 'expired' : 'active',
          durationDays: days,
          paymentMethod: isFree ? 'admin_cancelled_to_free' : 'Ручная выдача Администратором',
          transactionId: isFree ? `CANCEL-FREE-${Date.now()}` : `ADMIN-MANUAL-${Date.now()}`
        })
      });
      const data = await res.json();
      if (data.success) {
        if (data.subscriptions) {
          setSubscriptions(data.subscriptions);
        }
        await fetchSubscriptions();
        showNotice(`✨ Пользователю ${userId} успешно назначен тариф ${plan.toUpperCase()}!`);

        if (onUpdateSubscription && data.subscription && isTargetCurrentAdminUser(userId)) {
          onUpdateSubscription(data.subscription);
        }
      } else {
        showNotice(`❌ Ошибка: ${data.message || 'Не удалось обновить тариф'}`);
      }
    } catch (err: any) {
      showNotice(`❌ Ошибка сети: ${err.message}`);
    }
  };

  const handleProlongSubscription = async (userId: string, currentPlan: string, currentExpiresAt: string) => {
    try {
      const currentExpiry = new Date(currentExpiresAt).getTime();
      const baseStart = isNaN(currentExpiry) || currentExpiry < Date.now() ? Date.now() : currentExpiry;
      const days = 30;
      const newExpiry = new Date(baseStart + days * 86400000).toISOString();

      const res = await fetch('/api/admin/manage-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          plan: currentPlan,
          status: 'active',
          durationDays: Math.ceil((new Date(newExpiry).getTime() - Date.now()) / 86400000),
          paymentMethod: 'admin_prolong',
          transactionId: `PROLONG-${Date.now()}`
        })
      });
      const data = await res.json();
      if (data.success) {
        if (data.subscriptions) {
          setSubscriptions(data.subscriptions);
        }
        await fetchSubscriptions();
        showNotice(`✨ Подписка пользователя ${userId} продлена на 30 дней!`);

        if (onUpdateSubscription && data.subscription && isTargetCurrentAdminUser(userId)) {
          onUpdateSubscription(data.subscription);
        }
      }
    } catch (err: any) {
      showNotice(`❌ Ошибка продления: ${err.message}`);
    }
  };

  const handleRolloverUserToPro = async (userId: string) => {
    if (!window.confirm(`Перевести пользователя ${userId} с тарифа 1 ₽ на тариф PRO (290 ₽/мес)? Срок подписки будет продлен на 30 дней.`)) {
      return;
    }
    try {
      const res = await fetch('/api/admin/rollover-to-pro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId })
      });
      const data = await res.json();
      if (data.success) {
        if (data.subscriptions) {
          setSubscriptions(data.subscriptions);
        }
        await fetchSubscriptions();
        showNotice(`⚡ Пользователь ${userId} успешно переведен на тариф PRO (290 ₽/мес)!`);

        if (onUpdateSubscription && data.subscription && isTargetCurrentAdminUser(userId)) {
          onUpdateSubscription(data.subscription);
        }
      } else {
        showNotice(`❌ Ошибка: ${data.message || 'Не удалось перевести пользователя'}`);
      }
    } catch (err: any) {
      showNotice(`❌ Ошибка сети: ${err.message}`);
    }
  };

  const handleCancelSubscriptionToFree = async (userId: string) => {
    if (!window.confirm(`Вы уверены, что хотите отменить подписку для пользователя ${userId} и перевести его на бесплатный тариф Базовый (FREE)?`)) {
      return;
    }
    try {
      const res = await fetch('/api/admin/cancel-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          reason: 'Отменено администратором через ПК Панель'
        })
      });
      const data = await res.json();
      if (data.success) {
        if (data.subscriptions) {
          setSubscriptions(data.subscriptions);
        }
        await fetchSubscriptions();
        showNotice(`ℹ️ Подписка пользователя ${userId} отменена! Аккаунт переведен на бесплатный тариф (FREE).`);

        if (onUpdateSubscription && data.subscription && isTargetCurrentAdminUser(userId)) {
          onUpdateSubscription(data.subscription);
        }
      } else {
        showNotice(`❌ Ошибка: ${data.message || 'Не удалось отменить подписку'}`);
      }
    } catch (err: any) {
      showNotice(`❌ Ошибка сети: ${err.message}`);
    }
  };

  const handleDeleteSubscription = async (userId: string) => {
    if (!window.confirm(`Вы действительно хотите безвозвратно удалить запись подписки для пользователя ${userId}?`)) {
      return;
    }
    try {
      const res = await fetch('/api/admin/delete-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId })
      });
      const data = await res.json();
      if (data.success) {
        if (data.subscriptions) {
          setSubscriptions(data.subscriptions);
        }
        showNotice(`🗑️ Запись подписки пользователя ${userId} полностью удалена.`);
        if (onUpdateSubscription && userId === profile?.userId) {
          onUpdateSubscription({
            userId,
            plan: 'free',
            status: 'expired',
            activatedAt: '',
            expiresAt: ''
          });
        }
      }
    } catch (err: any) {
      showNotice(`❌ Ошибка при удалении: ${err.message}`);
    }
  };

  // Excel & CSV Export State and Handlers
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);
  const [showExportDropdown, setShowExportDropdown] = useState<boolean>(false);

  const handleExportExcelAction = (mode: 'all' | 'filtered' | 'paid_only', filteredList?: UserSubscription[]) => {
    setIsExportingExcel(true);
    setShowExportDropdown(false);
    try {
      const listToExport = mode === 'filtered' ? (filteredList || subscriptions) : subscriptions;
      const res = exportSubscribersToExcel({
        subscriptions: listToExport,
        stats: usersStats,
        mode,
        customTitle: mode === 'paid_only' 
          ? 'Выгрузка платных подписчиков (PRO / VIP)' 
          : mode === 'filtered' 
          ? 'Выгрузка отфильтрованного списка подписчиков' 
          : 'Полный реестр пользователей и подписчиков DiabaAI'
      });
      if (res.success) {
        showNotice(`📊 Файл Excel успешно скачан (${res.count} записей)!`);
      }
    } catch (e: any) {
      console.error('Export error:', e);
      showNotice(`❌ Ошибка при выгрузке Excel: ${e?.message || 'Неизвестная ошибка'}`);
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportCsvAction = (filteredList?: UserSubscription[]) => {
    setShowExportDropdown(false);
    try {
      const listToExport = filteredList || subscriptions;
      exportSubscribersToCsv(listToExport);
      showNotice(`📄 Файл CSV успешно скачан (${listToExport.length} записей)!`);
    } catch (e: any) {
      console.error('CSV Export error:', e);
      showNotice(`❌ Ошибка при выгрузке CSV: ${e?.message || 'Неизвестная ошибка'}`);
    }
  };

  // Auth Gate
  const formatLastSeen = (agoSec?: number, isoDate?: string): string => {
    if (agoSec !== undefined && agoSec !== null && !isNaN(agoSec)) {
      if (agoSec < 60) return language === 'ru' ? 'только что' : 'just now';
      const min = Math.floor(agoSec / 60);
      if (min < 60) return language === 'ru' ? `${min} мин назад` : `${min}m ago`;
      const hours = Math.floor(min / 60);
      if (hours < 24) return language === 'ru' ? `${hours} ч назад` : `${hours}h ago`;
      const days = Math.floor(hours / 24);
      return language === 'ru' ? `${days} дн назад` : `${days}d ago`;
    }
    if (isoDate) {
      try {
        const d = new Date(isoDate);
        if (!isNaN(d.getTime())) {
          return d.toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
          });
        }
      } catch {
        // ignore
      }
    }
    return language === 'ru' ? 'ранее' : 'earlier';
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto py-12 px-4">
        <div className="bg-[#0d161d] border border-slate-800 rounded-3xl p-6 space-y-6 shadow-2xl text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
            <ShieldCheck className="w-8 h-8" />
          </div>

          <div>
            <h2 className="text-xl font-black text-white">
              {language === 'ru' ? 'Административная панель' : 'Admin Control Panel'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {language === 'ru' ? 'Введите пароль для авторизации' : 'Enter password to sign in'}
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 text-left">
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                {language === 'ru' ? 'Введите пароль администратора:' : 'Enter administrator password:'}
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={language === 'ru' ? 'Пароль доступа...' : 'Access password...'}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500 pr-10"
                />
                <Key className="w-4 h-4 text-slate-500 absolute right-3 top-3" />
              </div>
            </div>

            {authError && (
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 hover:brightness-110 active:scale-95 transition"
            >
              {language === 'ru' ? 'Войти в систему управления' : 'Sign in to Control Panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="bg-[#0d161d] border border-slate-800 rounded-3xl p-4 sm:p-6 flex flex-col gap-5 shadow-xl w-full max-w-full min-w-0 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-4 pb-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black text-white">
                  {language === 'ru' ? 'Панель Управления DiabaAI' : 'DiabaAI Admin Dashboard'}
                </h1>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">
                  SUPER ADMIN
                </span>
                <span 
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-300 border border-teal-500/30 text-[10.5px] font-bold shadow-sm"
                  title="Все настройки тарифов, реквизитов СБП и параметров сохраняются автоматически в реальном времени"
                >
                  <Save className="w-3 h-3 text-teal-400" />
                  <span>{language === 'ru' ? 'Автосохранение активно' : 'Auto-Save Active'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('users')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/25 transition cursor-pointer"
                  title={language === 'ru' ? 'Пользователей онлайн / всего' : 'Users online / total'}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{usersStats.onlineCount} {language === 'ru' ? 'онлайн' : 'online'}</span>
                  <span className="text-slate-500">|</span>
                  <span className="text-slate-300">{usersStats.totalCount} {language === 'ru' ? 'всего' : 'total'}</span>
                </button>
              </div>
              <p className="text-xs text-slate-400">
                {language === 'ru' ? 'Администраторы:' : 'Administrators:'}{' '}
                <span className="text-slate-200 font-mono">{profile?.email || AUTHORIZED_EMAILS.join(', ')}</span>
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="px-3.5 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold text-xs rounded-xl transition flex items-center gap-1.5 shrink-0 active:scale-95 shadow-sm self-end sm:self-auto"
            title={language === 'ru' ? 'Выйти из административной панели' : 'Log out of admin panel'}
          >
            <LogOut className="w-4 h-4 text-rose-400" />
            <span>{language === 'ru' ? 'Выход' : 'Logout'}</span>
          </button>
        </div>

        {/* GLOBAL FEATURE TOGGLE: FOOD DYNAMICS FORECAST VISIBILITY */}
        <div className="bg-[#0b131a] border border-amber-500/30 rounded-2xl p-3.5 sm:p-4 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`p-2.5 rounded-xl border shrink-0 ${
              foodDynamicsAdminOnly 
                ? 'bg-amber-500/15 border-amber-500/30 text-amber-400' 
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
            }`}>
              {foodDynamicsAdminOnly ? <Lock className="w-5 h-5" /> : <Globe className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-extrabold text-white">
                  {language === 'ru' ? 'Калькулятор ХЕ: «Прогноз динамики сахара во времени»' : 'Food XE Tracker: "Predicted Glucose Dynamics" block'}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                  foodDynamicsAdminOnly
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                }`}>
                  {foodDynamicsAdminOnly
                    ? (language === 'ru' ? '🔒 Только для администратора' : '🔒 Admin Only')
                    : (language === 'ru' ? '🌐 Видно всем пользователям' : '🌐 Visible to Everyone')}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {foodDynamicsAdminOnly
                  ? (language === 'ru'
                      ? 'Включатель ВКЛЮЧЕН: блок динамики сахара в расчете ХЕ виден только администраторам. Обычные пользователи его не видят.'
                      : 'Switch is ON: sugar dynamics block in XE calculator is visible strictly to admins. Hidden for regular users.')
                  : (language === 'ru'
                      ? 'Включатель ВЫКЛЮЧЕН: блок динамики сахара открыт и доступен всем пользователям приложения.'
                      : 'Switch is OFF: sugar dynamics block is open and visible to all app users.')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              id="admin-toggle-food-dynamics-visibility"
              onClick={() => handleToggleFoodDynamicsAdminOnly(!foodDynamicsAdminOnly)}
              disabled={isSavingFoodDynamicsSetting}
              className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 transition-colors duration-200 ease-in-out focus:outline-hidden ${
                foodDynamicsAdminOnly ? 'bg-amber-500 border-amber-400' : 'bg-slate-700 border-slate-600'
              }`}
              title={foodDynamicsAdminOnly ? 'Выключить: сделать блок доступным всем' : 'Включить: ограничить просмотр только для администратора'}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out flex items-center justify-center ${
                  foodDynamicsAdminOnly ? 'translate-x-7 text-amber-600' : 'translate-x-0 text-slate-500'
                }`}
              >
                {foodDynamicsAdminOnly ? <Lock className="w-3.5 h-3.5 stroke-[2.5]" /> : <Globe className="w-3.5 h-3.5 stroke-[2.5]" />}
              </span>
            </button>
            <span className="text-xs font-bold text-slate-300 min-w-[76px]">
              {foodDynamicsAdminOnly
                ? (language === 'ru' ? 'Только админ' : 'Admin only')
                : (language === 'ru' ? 'Для всех' : 'For all')}
            </span>
          </div>
        </div>

        {/* Navigation Tabs (List in the form of buttons) */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5 p-2 bg-slate-950/80 rounded-2xl border border-slate-800">
          <button
            id="admin-tab-pending"
            type="button"
            onClick={() => setActiveTab('pending')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'pending'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm shadow-amber-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'pending' ? 'bg-amber-500/30 text-amber-300' : 'bg-slate-800 text-amber-400 group-hover:bg-amber-500/20'
              }`}>
                <Clock className="w-4 h-4" />
              </div>
              <span className="truncate">{language === 'ru' ? 'Лист ожидания' : 'Payment Queue'}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              {pendingCount > 0 && (
                <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-amber-500 text-slate-950 animate-pulse shadow-sm shadow-amber-500/40">
                  {pendingCount}
                </span>
              )}
              {activeTab === 'pending' && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
            </div>
          </button>

          <button
            id="admin-tab-chat"
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'chat'
                ? 'bg-teal-500/20 text-teal-300 border-teal-500/50 shadow-sm shadow-teal-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'chat' ? 'bg-teal-500/30 text-teal-300' : 'bg-slate-800 text-teal-400 group-hover:bg-teal-500/20'
              }`}>
                <MessageSquare className="w-4 h-4" />
              </div>
              <span className="truncate">{language === 'ru' ? 'Чат поддержки' : 'Support Chat'}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              {unreadSupportCount > 0 && (
                <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-teal-400 text-slate-950 animate-pulse shadow-sm shadow-teal-500/40">
                  {unreadSupportCount}
                </span>
              )}
              {activeTab === 'chat' && <Check className="w-3.5 h-3.5 text-teal-400 shrink-0" />}
            </div>
          </button>

          <button
            id="admin-tab-promocodes"
            type="button"
            onClick={() => setActiveTab('promocodes')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'promocodes'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/50 shadow-sm shadow-purple-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'promocodes' ? 'bg-purple-500/30 text-purple-300' : 'bg-slate-800 text-purple-400 group-hover:bg-purple-500/20'
              }`}>
                <Key className="w-4 h-4" />
              </div>
              <span className="truncate">{language === 'ru' ? 'Промокоды' : 'Promo Codes'}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-purple-500/30 text-purple-200 border border-purple-500/40">
                {promoCodes.filter(p => p.isActive).length}
              </span>
              {activeTab === 'promocodes' && <Check className="w-3.5 h-3.5 text-purple-400 shrink-0" />}
            </div>
          </button>

          <button
            id="admin-tab-plans"
            type="button"
            onClick={() => setActiveTab('plans')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'plans'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm shadow-emerald-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'plans' ? 'bg-emerald-500/30 text-emerald-300' : 'bg-slate-800 text-amber-400 group-hover:bg-emerald-500/20'
              }`}>
                <Sliders className="w-4 h-4" />
              </div>
              <span className="truncate">{language === 'ru' ? 'Конструктор тарифов' : 'Plan Constructor'}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              {activeTab === 'plans' && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
            </div>
          </button>

          <button
            id="admin-tab-sbp"
            type="button"
            onClick={() => setActiveTab('sbp')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'sbp'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm shadow-emerald-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'sbp' ? 'bg-emerald-500/30 text-emerald-300' : 'bg-slate-800 text-emerald-400 group-hover:bg-emerald-500/20'
              }`}>
                <QrCode className="w-4 h-4" />
              </div>
              <span className="truncate">{language === 'ru' ? 'Реквизиты СБП' : 'Payment Details'}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              <span className={`px-1.5 py-0.5 text-[10px] font-black rounded-full border ${
                editableSbp.isEnabled !== false
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}>
                {editableSbp.isEnabled !== false ? 'ВКЛ' : 'ВЫКЛ'}
              </span>
              {activeTab === 'sbp' && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
            </div>
          </button>

          <button
            id="admin-tab-crypto"
            type="button"
            onClick={() => {
              setActiveTab('crypto');
              fetchCryptoConfig();
            }}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'crypto'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm shadow-amber-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'crypto' ? 'bg-amber-500/30 text-amber-300' : 'bg-slate-800 text-amber-400 group-hover:bg-amber-500/20'
              }`}>
                <Coins className="w-4 h-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="truncate">{language === 'ru' ? 'Криптовалюта (BTC, USDT, TON)' : 'Crypto (BTC, USDT, TON)'}</span>
                <span className="text-[10px] text-amber-400/90 font-mono">
                  {Object.values(editableCrypto?.wallets || {}).filter((w: any) => Boolean(w?.isEnabled)).length} из 3 активны
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              <span className={`px-1.5 py-0.5 text-[10px] font-black rounded-full border ${
                editableCrypto?.isEnabled
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}>
                {editableCrypto?.isEnabled ? 'ВКЛ' : 'ВЫКЛ'}
              </span>
              {activeTab === 'crypto' && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
            </div>
          </button>

          <button
            id="admin-tab-yookassa"
            type="button"
            onClick={() => {
              setActiveTab('yookassa');
              fetchYooKassaConfig();
              fetchYooKassaTransactions();
            }}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'yookassa'
                ? 'bg-gradient-to-r from-blue-600/30 to-indigo-600/30 text-blue-300 border-blue-500/50 shadow-sm shadow-blue-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'yookassa' ? 'bg-blue-500/30 text-blue-300' : 'bg-slate-800 text-blue-400 group-hover:bg-blue-500/20'
              }`}>
                <CreditCard className="w-4 h-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="truncate">{language === 'ru' ? 'ЮKassa (Онлайн)' : 'YooKassa'}</span>
                {yooStats && yooStats.succeededCount > 0 && (
                  <span className="text-[10px] text-blue-400/90 font-mono">
                    {yooStats.succeededCount} опл. ({yooStats.totalRevenueRub.toLocaleString('ru-RU')} ₽)
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              <span className={`px-1.5 py-0.5 text-[10px] font-black rounded-full border ${
                yooKassaConfig.isEnabled && yooKassaConfig.shopId
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}>
                {yooKassaConfig.isEnabled && yooKassaConfig.shopId ? 'ВКЛ' : 'ВЫКЛ'}
              </span>
              {activeTab === 'yookassa' && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
            </div>
          </button>

          <button
            id="admin-tab-users"
            type="button"
            onClick={() => setActiveTab('users')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'users'
                ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/50 shadow-sm shadow-indigo-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'users' ? 'bg-indigo-500/30 text-indigo-300' : 'bg-slate-800 text-indigo-400 group-hover:bg-indigo-500/20'
              }`}>
                <Users className="w-4 h-4" />
              </div>
              <span className="truncate">{language === 'ru' ? 'Реестр подписчиков и пользователей' : 'Subscribers & User Registry'}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              {(usersStats.breakdown.pro + usersStats.breakdown.vip > 0) && (
                <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-purple-500/30 text-purple-200 border border-purple-500/40 flex items-center gap-0.5" title="Платные подписчики">
                  <Crown className="w-2.5 h-2.5 text-amber-400" />
                  {usersStats.breakdown.pro + usersStats.breakdown.vip}
                </span>
              )}
              <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-indigo-500/30 text-indigo-200 border border-indigo-500/40" title="Всего пользователей в базе">
                {usersStats.totalCount}
              </span>
              {activeTab === 'users' && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
            </div>
          </button>

          <button
            id="admin-tab-admins"
            type="button"
            onClick={() => {
              setActiveTab('admins');
              fetchAdminList();
            }}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'admins'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm shadow-amber-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'admins' ? 'bg-amber-500/30 text-amber-300' : 'bg-slate-800 text-amber-400 group-hover:bg-amber-500/20'
              }`}>
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="truncate">{language === 'ru' ? 'Администраторы' : 'Administrators'}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-amber-500 text-slate-950 font-mono">
                {adminEmailsList.length}
              </span>
              {activeTab === 'admins' && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
            </div>
          </button>

          <button
            id="admin-tab-rustor"
            type="button"
            onClick={() => setActiveTab('rustor')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'rustor'
                ? 'bg-gradient-to-r from-emerald-500/20 to-teal-500/20 text-teal-300 border-teal-500/50 shadow-sm shadow-teal-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'rustor' ? 'bg-teal-500/30 text-teal-300' : 'bg-slate-800 text-teal-400 group-hover:bg-teal-500/20'
              }`}>
                <Smartphone className="w-4 h-4" />
              </div>
              <span className="truncate">RuStor & Google Play</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              <span className="px-1.5 py-0.5 text-[10px] font-black rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/40">
                TWA
              </span>
              {activeTab === 'rustor' && <Check className="w-3.5 h-3.5 text-teal-400 shrink-0" />}
            </div>
          </button>

          <button
            id="admin-tab-telemetry"
            type="button"
            onClick={() => setActiveTab('telemetry')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left group active:scale-[0.98] border ${
              activeTab === 'telemetry'
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-sm shadow-rose-500/15'
                : 'bg-slate-900/60 hover:bg-slate-800/80 text-slate-300 hover:text-white border-slate-800/80 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                activeTab === 'telemetry' ? 'bg-rose-500/30 text-rose-300' : 'bg-slate-800 text-rose-400 group-hover:bg-rose-500/20'
              }`}>
                <Trash2 className="w-4 h-4" />
              </div>
              <span className="truncate">{language === 'ru' ? 'Очистить данные' : 'Purge Data'}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              {activeTab === 'telemetry' && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
            </div>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/40 rounded-2xl text-xs font-bold text-emerald-300 flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* TAB 0: PAYMENT CONFIRMATION WAITING QUEUE (ЛИСТ ОЖИДАНИЯ ПОДТВЕРЖДЕНИЯ) */}
      {activeTab === 'pending' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Top Metrics Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-[#0d161d] border border-amber-500/30 rounded-2xl p-4 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5 animate-spin-slow" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">В ожидании</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-black text-amber-300">{pendingCount}</span>
                  <span className="text-xs font-bold text-amber-400/80">({pendingTotalVolume.toLocaleString('ru-RU')} ₽)</span>
                </div>
              </div>
            </div>

            <div className="bg-[#0d161d] border border-emerald-500/30 rounded-2xl p-4 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Подтверждено</p>
                <span className="text-xl font-black text-emerald-400">{approvedCount}</span>
              </div>
            </div>

            <div className="bg-[#0d161d] border border-rose-500/30 rounded-2xl p-4 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Отклонено</p>
                <span className="text-xl font-black text-rose-400">{rejectedCount}</span>
              </div>
            </div>

            <div className="bg-[#0d161d] border border-indigo-500/30 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Всего в реестре</p>
                <span className="text-xl font-black text-white">{validRequests.length}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleRefreshData}
                  disabled={isRefreshingData}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-bold text-xs transition flex items-center gap-1.5 shadow-md active:scale-95"
                  title="Синхронизировать и обновить данные Листа ожидания"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isRefreshingData ? 'animate-spin' : ''}`} />
                  <span>{isRefreshingData ? '...' : 'Обновить'}</span>
                </button>
                <button
                  onClick={() => setShowManualAdd(!showManualAdd)}
                  className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition flex items-center gap-1.5 shadow-lg shadow-amber-500/20"
                >
                  <Plus className="w-4 h-4" />
                  <span>Создать заявку</span>
                </button>
              </div>
            </div>
          </div>

          {/* Manual Add Form Drawer */}
          {showManualAdd && (
            <div className="bg-slate-900/90 border border-amber-500/40 rounded-3xl p-6 space-y-4 animate-fadeIn">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-amber-400" />
                  Ручное создание платежной заявки
                </h3>
                <button
                  onClick={() => setShowManualAdd(false)}
                  className="text-slate-400 hover:text-white text-xs font-bold"
                >
                  Закрыть
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-400 block mb-1">Telegram Username / Имя</label>
                  <input
                    type="text"
                    value={manualUsername}
                    onChange={(e) => setManualUsername(e.target.value)}
                    placeholder="@username или Имя"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 block mb-1">User ID (опционально)</label>
                  <input
                    type="text"
                    value={manualUserId}
                    onChange={(e) => setManualUserId(e.target.value)}
                    placeholder="tg-123456 или web-user"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 block mb-1">Тарифный план</label>
                  <select
                    value={manualPlan}
                    onChange={(e) => setManualReqPlan(e.target.value as SubscriptionPlan)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="vip_1m">⚡ PRO 1 Месяц за 1 ₽ (30 дней)</option>
                    <option value="pro">PRO Премиум (290 ₽ / мес)</option>
                    <option value="vip">👑 VIP Годовой (2490 ₽ / год)</option>
                    <option value="vip_lifetime">💎 VIP Навсегда (4990 ₽)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 block mb-1">ID Транзакции / Код перевода</label>
                  <input
                    type="text"
                    value={manualTransId}
                    onChange={(e) => setManualTransId(e.target.value)}
                    placeholder="SBP-784129"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 block mb-1">Банк отправителя</label>
                  <input
                    type="text"
                    value={manualBank}
                    onChange={(e) => setManualBank(e.target.value)}
                    placeholder="Т-Банк, Сбер и т.д."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-400 block mb-1 flex items-center gap-1">
                    <Camera className="w-3.5 h-3.5 text-amber-400" />
                    <span>Фото / Скриншот чека</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 bg-slate-950 border border-slate-800 hover:border-amber-500/50 rounded-xl px-3 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer transition flex items-center justify-between">
                      <span className="truncate">{manualPhotoUrl ? 'Фото загружено' : 'Прикрепить файл...'}</span>
                      <Upload className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = () => setManualPhotoUrl(reader.result as string);
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                    {manualPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setManualPhotoUrl(null)}
                        className="p-2 text-rose-400 hover:text-rose-300 bg-rose-500/10 rounded-xl border border-rose-500/20"
                        title="Удалить фото"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-end">
                  <button
                    onClick={handleCreateManualPayment}
                    className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl transition flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Сохранить в Лист Ожидания
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Search and Filters Bar */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-[#0d161d] border border-slate-800 rounded-2xl p-4">
            {/* Filter status tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === 'all'
                    ? 'bg-slate-800 text-white border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Все ({validRequests.length})
              </button>
              <button
                onClick={() => setStatusFilter('pending')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  statusFilter === 'pending'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-slate-400 hover:text-amber-300'
                }`}
              >
                <Clock className="w-3 h-3 text-amber-400" />
                В ожидании ({pendingCount})
              </button>
              <button
                onClick={() => setStatusFilter('approved')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  statusFilter === 'approved'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-emerald-300'
                }`}
              >
                <CheckCircle className="w-3 h-3 text-emerald-400" />
                Подтвержденные ({approvedCount})
              </button>
              <button
                onClick={() => setStatusFilter('rejected')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  statusFilter === 'rejected'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    : 'text-slate-400 hover:text-rose-300'
                }`}
              >
                <XCircle className="w-3 h-3 text-rose-400" />
                Отклоненные ({rejectedCount})
              </button>
            </div>

            {/* Search Input and Refresh Button */}
            <div className="flex items-center gap-2 w-full md:w-auto">
              <button
                onClick={handleRefreshData}
                disabled={isRefreshingData}
                className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-bold text-xs transition flex items-center gap-2 shrink-0 active:scale-95 shadow-sm"
                title="Перезапросить заявки листа ожидания с сервера"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isRefreshingData ? 'animate-spin' : ''}`} />
                <span>{isRefreshingData ? 'Обновление...' : 'Обновить данные'}</span>
              </button>

              <div className="relative w-full md:w-64">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск по ID, username, банку..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2.5 text-slate-500 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Payment Requests Queue List */}
          {filteredRequests.length === 0 ? (
            <div className="bg-[#0d161d] border border-slate-800 rounded-3xl p-12 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-800/50 text-slate-500 flex items-center justify-center">
                <Clock className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white">В этой категории нет платежей</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {statusFilter === 'pending'
                  ? 'Все поступающие переводы СБП обработаны. Ожидайте новых заявок от пользователей.'
                  : 'Заявки, соответствующие вашему фильтру или поисковому запросу, отсутствуют.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRequests.map((req) => {
                const dateObj = new Date(req.createdAt);
                const formattedDate = isNaN(dateObj.getTime())
                  ? req.createdAt
                  : dateObj.toLocaleString('ru-RU', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });

                return (
                  <div
                    key={req.id}
                    className={`bg-[#0d161d] border rounded-3xl p-5 space-y-4 transition-all ${
                      req.status === 'pending'
                        ? 'border-amber-500/40 hover:border-amber-500/70 shadow-lg shadow-amber-500/5'
                        : req.status === 'approved'
                        ? 'border-emerald-500/30 bg-slate-900/40'
                        : 'border-slate-800/80 opacity-75'
                    }`}
                  >
                    {/* Top Row: User details & Plan & Status */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                      <div className="flex items-center gap-3">
                        <div 
                          className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 flex items-center justify-center font-bold text-sm cursor-pointer hover:bg-amber-500/20 hover:scale-105 transition shadow-sm"
                          onClick={() => handleOpenUserProfile(req)}
                          title="Открыть профиль пользователя, чтобы написать ему"
                        >
                          {req.username ? req.username[0].toUpperCase() : 'U'}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenUserProfile(req)}
                              className="text-sm font-black text-white hover:text-teal-300 transition text-left cursor-pointer flex items-center gap-1 group"
                              title="Открыть профиль пользователя, чтобы написать ему"
                            >
                              <span>{req.firstName || 'Пользователь'}</span>
                              <User className="w-3.5 h-3.5 text-teal-400 opacity-80 group-hover:opacity-100 transition" />
                            </button>
                            {req.username && (
                              <button
                                type="button"
                                onClick={() => handleOpenUserProfile(req)}
                                className="text-xs font-mono text-amber-400 font-bold bg-amber-500/10 hover:bg-amber-500/25 px-2 py-0.5 rounded-full border border-amber-500/20 cursor-pointer transition flex items-center gap-1"
                                title="Открыть профиль пользователя, чтобы написать ему"
                              >
                                @{req.username}
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 mt-0.5">
                            <span className="text-[11px] font-mono text-slate-400">ID: {req.userId}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('users');
                                setSubSearchQuery(req.userId || req.username || '');
                                showNotice(`Переход в Реестр подписчиков для пользователя ${req.firstName || req.username || req.userId}`);
                              }}
                              className="text-[10px] text-indigo-400 hover:text-indigo-300 hover:underline flex items-center gap-0.5 transition cursor-pointer font-bold bg-indigo-500/10 px-1.5 py-0.2 rounded border border-indigo-500/20"
                              title="Посмотреть в Реестре подписчиков и пользователей"
                            >
                              <Users className="w-2.5 h-2.5" />
                              <span>Реестр</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Plan Badge */}
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                            req.plan === 'vip'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          }`}
                        >
                          {req.planName} ({req.amount.toLocaleString('ru-RU')} ₽)
                        </span>

                        {/* Status Badge */}
                        {req.status === 'pending' && (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1.5 animate-pulse">
                            <Clock className="w-3.5 h-3.5 text-amber-400" />
                            Ожидает подтверждения
                          </span>
                        )}
                        {req.status === 'approved' && req.paymentMethod === 'yookassa' && (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30 flex items-center gap-1.5">
                            <CheckCircle className="w-3.5 h-3.5 text-blue-400" />
                            ЮKassa • Авто-активирован
                          </span>
                        )}
                        {req.status === 'approved' && req.paymentMethod !== 'yookassa' && (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                            Подтвержден и активирован
                          </span>
                        )}
                        {req.status === 'rejected' && (
                          <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center gap-1.5">
                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                            Отклонен
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Middle Details Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                      {/* Выделенный блок с кнопками Реестра и Профиля пользователя */}
                      <div className="space-y-2 col-span-2 sm:col-span-1">
                        <div>
                          <span className="text-slate-500 block mb-0.5">ID Транзакции / Код</span>
                          <span className="font-mono font-bold text-amber-300 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800 inline-block">
                            {req.transactionId}
                          </span>
                        </div>

                        {/* Кнопки перехода: Реестр подписчиков и пользователей + Профиль пользователя (Написать) */}
                        <div className="flex flex-col gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('users');
                              setSubSearchQuery(req.userId || req.username || '');
                              showNotice(`Переход в Реестр подписчиков для пользователя ${req.firstName || req.username || req.userId}`);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-200 hover:text-white text-[11px] font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-sm shadow-indigo-950/40"
                            title="Открыть Реестр подписчиков и пользователей с фильтром по этому пользователю"
                          >
                            <Users className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                            <span className="truncate">Реестр подписчиков и пользователей</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenUserProfile(req)}
                            className="w-full px-2.5 py-1.5 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/40 text-teal-200 hover:text-white text-[11px] font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-sm shadow-teal-950/40"
                            title="Открыть профиль пользователя, чтобы написать ему сообщение"
                          >
                            <User className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                            <span className="truncate">Профиль пользователя (Написать)</span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <span className="text-slate-500 block mb-0.5">Способ оплаты / Банк</span>
                        <span className="font-bold text-slate-200">
                          {req.paymentMethod === 'yookassa'
                            ? `ЮKassa (Онлайн: ${req.bank || 'Карта / СБП'})`
                            : req.paymentMethod === 'crypto'
                            ? `💎 Криптовалюта (${req.cryptoCurrency || 'USDT'} • ${req.cryptoNetwork || 'Сеть'})`
                            : `СБП (${req.bank || 'Сбер'})`}
                        </span>
                        {req.paymentMethod === 'crypto' && req.cryptoAmount && (
                          <div className="text-[11px] font-mono text-amber-400 font-bold mt-0.5">
                            Сумма: {req.cryptoAmount} {req.cryptoCurrency}
                          </div>
                        )}
                        {req.paymentMethod === 'crypto' && req.cryptoWalletAddress && (
                          <div className="text-[10px] font-mono text-slate-400 truncate max-w-xs mt-0.5" title={req.cryptoWalletAddress}>
                            Кошелек: {req.cryptoWalletAddress}
                          </div>
                        )}
                      </div>

                      <div>
                        <span className="text-slate-500 block mb-0.5">Дата отправки</span>
                        <span className="text-slate-300 flex items-center gap-1 font-medium">
                          <Calendar className="w-3.5 h-3.5 text-slate-500" />
                          {formattedDate}
                        </span>
                      </div>

                      <div>
                        <span className="text-slate-500 block mb-0.5">Сумма к зачислению</span>
                        <span className="font-black text-white text-sm">
                          {req.amount.toLocaleString('ru-RU')} ₽
                        </span>
                      </div>
                    </div>

                    {/* Photo Receipt Display / Attach Button */}
                    {req.photoUrl ? (
                      <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-between gap-3 animate-fadeIn">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={req.photoUrl}
                            alt="Чек"
                            className="w-10 h-10 object-cover rounded-xl border border-amber-500/40 cursor-pointer hover:scale-105 transition shadow-sm"
                            onClick={() => setPreviewPhotoUrl(req.photoUrl!)}
                          />
                          <div>
                            <span className="text-xs font-bold text-amber-300 block">Прикреплено фото / скриншот чека</span>
                            <span className="text-[10px] text-slate-400">Нажмите для просмотпа в полном размере</span>
                          </div>
                        </div>
                        <button
                          onClick={() => setPreviewPhotoUrl(req.photoUrl!)}
                          className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold text-xs transition flex items-center gap-1.5 shadow-sm active:scale-95"
                        >
                          <Eye className="w-3.5 h-3.5 text-amber-400" />
                          <span>Просмотреть</span>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <label className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-amber-500/40 text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer transition flex items-center gap-1.5">
                          <Camera className="w-3.5 h-3.5 text-amber-400" />
                          <span>Прикрепить фото чека</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onload = () => {
                                  req.photoUrl = reader.result as string;
                                  showNotice('Фото чека прикреплено к заявке.');
                                };
                                reader.readAsDataURL(file);
                              }
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}

                    {/* Admin Note display if processed */}
                    {req.adminNote && (
                      <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 text-xs text-slate-300 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                        <span><strong className="text-slate-400">Примечание админа:</strong> {req.adminNote}</span>
                      </div>
                    )}

                    {/* Reject Reason input box if rejecting */}
                    {rejectingId === req.id && (
                      <div className="p-4 bg-rose-950/20 border border-rose-500/40 rounded-2xl space-y-3 animate-fadeIn">
                        <label className="text-xs font-bold text-rose-300 block">
                          Причина отказа (отобразится пользователю в истории):
                        </label>
                        <input
                          type="text"
                          value={rejectNoteInput[req.id] || ''}
                          onChange={(e) =>
                            setRejectNoteInput({ ...rejectNoteInput, [req.id]: e.target.value })
                          }
                          placeholder="Например: Оплата не обнаружена в банк-клиенте СБП"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
                        />
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            onClick={() => setRejectingId(null)}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
                          >
                            Отмена
                          </button>
                          <button
                            onClick={() => handleReject(req)}
                            className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs transition"
                          >
                            Подтвердить отказ
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Bottom Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Quick User Actions */}
                        <button
                          type="button"
                          onClick={() => handleOpenUserProfile(req)}
                          className="px-3 py-1.5 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 text-teal-300 font-bold text-xs transition flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                          title="Открыть карточку профиля пользователя и написать сообщение"
                        >
                          <Send className="w-3.5 h-3.5 text-teal-400" />
                          <span>Написать пользователю</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('users');
                            setSubSearchQuery(req.userId || req.username || '');
                            showNotice(`Переход в Реестр подписчиков для пользователя ${req.firstName || req.username || req.userId}`);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 font-bold text-xs transition flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                          title="Открыть пользователя в Реестре подписчиков и пользователей"
                        >
                          <Users className="w-3.5 h-3.5 text-indigo-400" />
                          <span>В Реестр подписчиков</span>
                        </button>

                        {req.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleApprove(req)}
                              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
                            >
                              <CheckCircle className="w-4 h-4" />
                              Подтвердить и активировать подписку
                            </button>

                            <button
                              onClick={() => {
                                setRejectingId(req.id);
                                if (!rejectNoteInput[req.id]) {
                                  setRejectNoteInput({
                                    ...rejectNoteInput,
                                    [req.id]: 'Оплата не подтверждена в банк-клиенте СБП',
                                  });
                                }
                              }}
                              className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 hover:bg-rose-500/20 font-bold text-xs transition flex items-center gap-1.5"
                            >
                              <XCircle className="w-4 h-4" />
                              Отклонить
                            </button>
                          </>
                        )}

                        {req.status === 'approved' && (
                          <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                            <UserCheck className="w-4 h-4" />
                            Подписка успешно активирована в системе
                          </div>
                        )}

                        {req.status === 'rejected' && (
                          <div className="text-xs font-bold text-rose-400 flex items-center gap-1.5">
                            <AlertCircle className="w-4 h-4" />
                            Заявка отклонена администратором
                          </div>
                        )}
                      </div>

                      <button
                        onClick={() => handleDeleteRequest(req.id)}
                        className="p-2 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                        title="Удалить заявку"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: PROMOCODES GENERATOR (ГЕНЕРАТОР ПРОМОКОДОВ PRO / VIP) */}
      {activeTab === 'promocodes' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Top Metrics Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0d161d] border border-purple-500/30 rounded-2xl p-4 flex items-center gap-4 shadow-lg shadow-purple-500/5">
              <div className="w-11 h-11 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center shrink-0">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Всего промокодов</p>
                <span className="text-xl font-black text-white">{promoCodes.length}</span>
              </div>
            </div>

            <div className="bg-[#0d161d] border border-emerald-500/30 rounded-2xl p-4 flex items-center gap-4 shadow-lg shadow-emerald-500/5">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Активных кодов</p>
                <span className="text-xl font-black text-emerald-400">
                  {promoCodes.filter(p => p.isActive).length}
                </span>
              </div>
            </div>

            <div className="bg-[#0d161d] border border-amber-500/30 rounded-2xl p-4 flex items-center gap-4 shadow-lg shadow-amber-500/5">
              <div className="w-11 h-11 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Всего активаций</p>
                <span className="text-xl font-black text-amber-300">
                  {promoCodes.reduce((acc, p) => acc + (p.usedCount || 0), 0)}
                </span>
              </div>
            </div>

            <div className="bg-[#0d161d] border border-indigo-500/30 rounded-2xl p-4 flex items-center gap-4 shadow-lg shadow-indigo-500/5">
              <div className="w-11 h-11 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">VIP / PRO коды</p>
                <span className="text-xl font-black text-indigo-300">
                  {promoCodes.filter(p => p.plan === 'vip' || p.plan === 'vip_2w').length} VIP / {promoCodes.filter(p => p.plan === 'pro').length} PRO
                </span>
              </div>
            </div>
          </div>

          {/* Quick 1-Click Preset Generation Row */}
          <div className="bg-[#0d161d] border border-slate-800 rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Быстрые пресеты генерации в 1 клик</span>
              </h3>
              <span className="text-[10px] text-slate-500">Мгновенный выпуск промокода</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => handleQuickPresetPromo('pro', 30, 1, 'Персональный PRO на месяц')}
                disabled={isGeneratingPromo}
                className="p-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-left transition flex items-center gap-3 group active:scale-95"
              >
                <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 group-hover:scale-110 transition">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-black text-emerald-300 block">PRO на 30 дней</span>
                  <span className="text-[10px] text-slate-400">1 человек (одноразовый)</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickPresetPromo('vip', 365, 1, 'Персональный VIP Годовой')}
                disabled={isGeneratingPromo}
                className="p-3 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-left transition flex items-center gap-3 group active:scale-95"
              >
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 group-hover:scale-110 transition">
                  <Crown className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-black text-indigo-300 block">VIP Годовой (365 дн)</span>
                  <span className="text-[10px] text-slate-400">1 человек (все функции)</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickPresetPromo('vip_1m', 30, 10, 'Промо PRO на 1 месяц за 1 ₽ (30 дн)')}
                disabled={isGeneratingPromo}
                className="p-3 rounded-2xl bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 text-left transition flex items-center gap-3 group active:scale-95"
              >
                <div className="p-2 rounded-xl bg-purple-500/20 text-purple-400 group-hover:scale-110 transition">
                  <Gift className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-black text-purple-300 block">PRO за 1 ₽ (30 дн)</span>
                  <span className="text-[10px] text-slate-400">Для 10 пользователей</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickPresetPromo('vip', 365, 9999, 'Массовый промокод сообщества')}
                disabled={isGeneratingPromo}
                className="p-3 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-left transition flex items-center gap-3 group active:scale-95"
              >
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 group-hover:scale-110 transition">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-black text-amber-300 block">VIP Безлимитный</span>
                  <span className="text-[10px] text-slate-400">Без лимита активаций</span>
                </div>
              </button>
            </div>
          </div>

          {/* Interactive Promo Code Generator Form */}
          <div className="bg-[#0d161d] border border-purple-500/40 rounded-3xl p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-gradient-to-br from-purple-500/20 to-indigo-500/20 border border-purple-500/30 text-purple-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">Конструктор и генератор промокодов</h3>
                  <p className="text-xs text-slate-400">Настройте тариф, срок доступа и лимит активаций</p>
                </div>
              </div>
            </div>

            <form onSubmit={handleGeneratePromoCodes} className="space-y-5">
              {/* Plan Selection */}
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-2">
                  1. Выберите тариф для промокода:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setGenPlan('pro');
                      if (genDurationDays === 14 || genDurationDays === 365) setGenDurationDays(30);
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition flex items-center justify-between ${
                      genPlan === 'pro'
                        ? 'border-emerald-500 bg-emerald-500/15 text-white ring-2 ring-emerald-500/30 shadow-lg'
                        : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                        <Zap className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-black text-white block">PRO Премиум</span>
                        <span className="text-[10px] text-emerald-400">AI-анализ и отчеты</span>
                      </div>
                    </div>
                    {genPlan === 'pro' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setGenPlan('vip');
                      setGenDurationDays(365);
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition flex items-center justify-between ${
                      genPlan === 'vip'
                        ? 'border-indigo-500 bg-indigo-500/15 text-white ring-2 ring-indigo-500/30 shadow-lg'
                        : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400">
                        <Crown className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-black text-white block">VIP Годовой</span>
                        <span className="text-[10px] text-indigo-300">Полный доступ на год</span>
                      </div>
                    </div>
                    {genPlan === 'vip' && <CheckCircle2 className="w-4 h-4 text-indigo-400" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setGenPlan('vip_1m');
                      setGenDurationDays(30);
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition flex items-center justify-between ${
                      genPlan === 'vip_1m' || genPlan === 'vip_2w'
                        ? 'border-purple-500 bg-purple-500/15 text-white ring-2 ring-purple-500/30 shadow-lg'
                        : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-purple-500/20 text-purple-400">
                        <Gift className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-black text-white block">PRO за 1 ₽ (1 месяц)</span>
                        <span className="text-[10px] text-purple-300">1-й месяц за 1 ₽ → авто PRO 290 ₽</span>
                      </div>
                    </div>
                    {(genPlan === 'vip_1m' || genPlan === 'vip_2w') && <CheckCircle2 className="w-4 h-4 text-purple-400" />}
                  </button>
                </div>
              </div>

              {/* Duration and Max Uses Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Duration Days */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-300">
                      2. Срок действия (дней):
                    </label>
                    <span className="text-xs font-mono font-bold text-amber-300">
                      {genDurationDays} {genDurationDays === 1 ? 'день' : genDurationDays >= 5 && genDurationDays <= 20 ? 'дней' : genDurationDays % 10 === 1 ? 'день' : genDurationDays % 10 >= 2 && genDurationDays % 10 <= 4 ? 'дня' : 'дней'}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {[
                      { label: '14 дн', days: 14 },
                      { label: '30 дн (1 мес)', days: 30 },
                      { label: '90 дн (3 мес)', days: 90 },
                      { label: '180 дн (полгода)', days: 180 },
                      { label: '365 дн (1 год)', days: 365 },
                      { label: 'Бессрочно', days: 3650 }
                    ].map((item) => (
                      <button
                        key={item.days}
                        type="button"
                        onClick={() => setGenDurationDays(item.days)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                          genDurationDays === item.days
                            ? 'bg-amber-500 text-slate-950 shadow-sm'
                            : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-amber-500/40'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="number"
                    min="1"
                    max="9999"
                    value={genDurationDays}
                    onChange={(e) => setGenDurationDays(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:border-purple-500"
                    placeholder="Введите количество дней"
                  />
                </div>

                {/* Max Activations / Uses */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-300">
                      3. Лимит активаций (кол-во пользователей):
                    </label>
                    <span className="text-xs font-mono font-bold text-purple-300">
                      {genMaxUses >= 9999 ? 'Безлимитный' : `${genMaxUses} чел.`}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {[
                      { label: '1 (Персональный)', uses: 1 },
                      { label: '5 чел', uses: 5 },
                      { label: '10 чел', uses: 10 },
                      { label: '50 чел', uses: 50 },
                      { label: '100 чел', uses: 100 },
                      { label: 'Безлимит', uses: 9999 }
                    ].map((item) => (
                      <button
                        key={item.uses}
                        type="button"
                        onClick={() => setGenMaxUses(item.uses)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                          genMaxUses === item.uses
                            ? 'bg-purple-500 text-white shadow-sm'
                            : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-purple-500/40'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="number"
                    min="1"
                    max="9999"
                    value={genMaxUses}
                    onChange={(e) => setGenMaxUses(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-white focus:border-purple-500"
                    placeholder="Лимит пользователей"
                  />
                </div>
              </div>

              {/* Custom Code Name and Note */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-300">
                      4. Свой текст промокода (необязательно):
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const prefix = genPlan === 'vip' ? 'VIP' : (genPlan === 'vip_1m' || genPlan === 'vip_2w') ? 'PRO1R' : 'PRO';
                        const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
                        setGenCustomCode(`${prefix}-${rand}-2026`);
                      }}
                      className="text-[10px] text-purple-400 hover:text-purple-300 underline font-bold"
                    >
                      Случайный красивый
                    </button>
                  </div>
                  <input
                    type="text"
                    value={genCustomCode}
                    onChange={(e) => setGenCustomCode(e.target.value.toUpperCase())}
                    placeholder="Например: VIP-DIABA-SUMMER или PRO-2026"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-amber-300 uppercase placeholder:text-slate-600 focus:border-purple-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Оставьте пустым для автоматической генерации уникального кода
                  </p>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    5. Примечание / Кому выдан (необязательно):
                  </label>
                  <input
                    type="text"
                    value={genNote}
                    onChange={(e) => setGenNote(e.target.value)}
                    placeholder="Например: Для Telegram канала, Пациенту Иванову"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-purple-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    Отобразится в админке для удобного учета
                  </p>
                </div>
              </div>

              {/* Submit Button */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">Сгенерировать штук:</span>
                  <div className="flex items-center gap-1">
                    {[1, 3, 5, 10].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setGenCount(n)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                          genCount === n
                            ? 'bg-purple-500 text-white'
                            : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isGeneratingPromo}
                  className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-purple-500 via-indigo-500 to-amber-500 hover:from-purple-400 hover:to-amber-400 text-white font-black rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-purple-500/25 transition active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isGeneratingPromo ? (
                    <>
                      <Sparkles className="w-4 h-4 animate-spin" />
                      <span>Генерация промокодов...</span>
                    </>
                  ) : (
                    <>
                      <Key className="w-4 h-4" />
                      <span>Сгенерировать и выпустить промокод ({genCount} шт)</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* List & Management of Generated Promo Codes */}
          <div className="bg-[#0d161d] border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Tag className="w-5 h-5 text-purple-400" />
                  <span>Реестр активных промокодов</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold border border-purple-500/30">
                    {promoCodes.length} кодов
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  Управляйте статусом, копируйте коды для клиентов и отслеживайте активации
                </p>
              </div>

              {/* Filters and Search */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                  {[
                    { id: 'all', label: 'Все' },
                    { id: 'pro', label: 'PRO' },
                    { id: 'vip', label: 'VIP' },
                    { id: 'vip_2w', label: 'VIP 2w' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPromoFilterPlan(f.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                        promoFilterPlan === f.id
                          ? 'bg-purple-500/30 text-purple-200 border border-purple-500/40'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={promoSearchQuery}
                    onChange={(e) => setPromoSearchQuery(e.target.value)}
                    placeholder="Поиск кода, заметки..."
                    className="w-full sm:w-48 bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                  />
                  {promoSearchQuery && (
                    <button
                      onClick={() => setPromoSearchQuery('')}
                      className="absolute right-2 top-2 text-slate-500 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Bulk Actions Dropdown / Buttons */}
                {promoCodes.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    {promoCodes.some(p => p.usedCount >= p.maxUses) && (
                      <button
                        type="button"
                        onClick={() => handleClearPromoCodes('exhausted')}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-bold transition"
                        title="Удалить промокоды с исчерпанным лимитом активаций"
                      >
                        Очистить исчерпанные
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Вы действительно хотите удалить ВСЕ промокоды?')) {
                          handleClearPromoCodes('all');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-bold transition flex items-center gap-1"
                      title="Удалить все промокоды"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Удалить все</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Promo Codes Cards Grid */}
            {(() => {
              const filtered = promoCodes.filter((p) => {
                if (promoFilterPlan !== 'all' && p.plan !== promoFilterPlan) return false;
                if (promoSearchQuery.trim()) {
                  const q = promoSearchQuery.toLowerCase();
                  const matchCode = p.code.toLowerCase().includes(q);
                  const matchNote = (p.note || '').toLowerCase().includes(q);
                  const matchPlan = (p.planName || '').toLowerCase().includes(q);
                  return matchCode || matchNote || matchPlan;
                }
                return true;
              });

              if (filtered.length === 0) {
                return (
                  <div className="py-12 text-center space-y-3 bg-slate-900/40 rounded-2xl border border-slate-800">
                    <Key className="w-10 h-10 text-slate-600 mx-auto" />
                    <h4 className="text-sm font-bold text-white">Промокоды не найдены</h4>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                      {promoSearchQuery || promoFilterPlan !== 'all'
                        ? 'Попробуйте сбросить фильтры или изменить поисковый запрос.'
                        : 'Сгенерируйте первый промокод с помощью конструктора выше или нажмите кнопку быстрого пресета.'}
                    </p>
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filtered.map((item) => {
                    const isExhausted = item.usedCount >= item.maxUses;
                    const isCopied = copiedPromoId === item.id;
                    const isVip = item.plan === 'vip' || item.plan === 'vip_2w';

                    return (
                      <div
                        key={item.id}
                        className={`bg-slate-900/80 border rounded-2xl p-4 space-y-3 transition flex flex-col justify-between ${
                          !item.isActive
                            ? 'border-slate-800 opacity-60'
                            : isExhausted
                            ? 'border-slate-800 bg-slate-950/60'
                            : isVip
                            ? 'border-purple-500/30 hover:border-purple-500/60 shadow-lg shadow-purple-500/5'
                            : 'border-emerald-500/30 hover:border-emerald-500/60 shadow-lg shadow-emerald-500/5'
                        }`}
                      >
                        {/* Top Header of Card */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                                  item.plan === 'vip'
                                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                                    : (item.plan === 'vip_1m' || item.plan === 'vip_2w')
                                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                }`}
                              >
                                {item.planName || (item.plan === 'vip' ? 'VIP Годовой' : (item.plan === 'vip_1m' || item.plan === 'vip_2w') ? 'PRO за 1 ₽' : 'PRO Премиум')}
                              </span>

                              <span className="text-[11px] font-bold text-slate-400">
                                {item.durationDays} дн.
                              </span>
                            </div>

                            {item.note && (
                              <p className="text-xs text-amber-300/90 font-medium">
                                💬 {item.note}
                              </p>
                            )}
                          </div>

                          {/* Status Badge */}
                          <div>
                            {!item.isActive ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                                Приостановлен
                              </span>
                            ) : isExhausted ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                                Исчерпан ({item.usedCount}/{item.maxUses})
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                Активен
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Monospace Code Display with 1-Click Copy */}
                        <div
                          onClick={(e) => handleCopyPromoCode(item.code, item.id, e)}
                          className="bg-slate-950 border border-slate-800 hover:border-purple-500/50 rounded-xl p-3 flex items-center justify-between gap-3 cursor-pointer group transition"
                          title="Нажмите, чтобы скопировать промокод"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Key className="w-4 h-4 text-purple-400 shrink-0" />
                            <span className="font-mono text-sm sm:text-base font-black text-white tracking-wider truncate">
                              {item.code}
                            </span>
                          </div>

                          <button
                            type="button"
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 shrink-0 ${
                              isCopied
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-purple-500/20 group-hover:bg-purple-500/30 text-purple-300 border border-purple-500/30'
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Скопировано!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Копировать</span>
                              </>
                            )}
                          </button>
                        </div>

                        {/* Usage Progress Bar */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[11px] text-slate-400">
                            <span>Использовано:</span>
                            <span className="font-bold text-slate-200">
                              {item.usedCount} из {item.maxUses >= 9999 ? '∞ (безлимит)' : item.maxUses}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isExhausted
                                  ? 'bg-rose-500'
                                  : isVip
                                  ? 'bg-gradient-to-r from-purple-500 to-indigo-500'
                                  : 'bg-emerald-500'
                              }`}
                              style={{
                                width: `${Math.min(100, Math.max(5, (item.usedCount / (item.maxUses >= 9999 ? Math.max(item.usedCount, 1) : item.maxUses)) * 100))}%`
                              }}
                            />
                          </div>
                        </div>

                        {/* Redeemed Users List if Any */}
                        {item.usedBy && item.usedBy.length > 0 && (
                          <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
                            <span className="font-bold text-slate-300 block">Активировали ({item.usedBy.length}):</span>
                            <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto">
                              {item.usedBy.map((u, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] text-slate-300 font-mono"
                                >
                                  ID: {u.userId} {u.username ? `(@${u.username})` : ''}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Bottom Actions Row */}
                        <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
                          <span className="text-[10px] text-slate-500">
                            Создан: {new Date(item.createdAt).toLocaleDateString('ru-RU')}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => handleTogglePromoCode(item.id, item.code, e)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                item.isActive
                                  ? 'bg-slate-800 text-amber-300 hover:bg-slate-700'
                                  : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                              }`}
                            >
                              {item.isActive ? 'Приостановить' : 'Включить'}
                            </button>

                            {deleteConfirmId === item.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={(e) => handleDeletePromoCode(item.id, item.code, e)}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-black bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/30 flex items-center gap-1 transition"
                                  title="Подтвердить удаление промокода"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span>Точно удалить?</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setDeleteConfirmId(null);
                                  }}
                                  className="px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
                                >
                                  Отмена
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setDeleteConfirmId(item.id);
                                }}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 border border-rose-500/30 hover:border-rose-500/50 flex items-center gap-1 transition"
                                title="Удалить промокод"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Удалить</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* TAB 1: EDIT TARIFF PLANS */}
      {activeTab === 'plans' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#0d161d] border border-slate-800 rounded-3xl p-5 shadow-xl">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-amber-400" />
                  <span>Конструктор тарифов и автоподписок</span>
                </h2>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 font-bold flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-purple-400" />
                  <span>PRO 1 ₽ → далее 290 ₽/мес</span>
                </span>
                {plansLastSaved && (
                  <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-medium">
                    <CheckCircle className="w-3 h-3 text-emerald-400" />
                    Сохранено: {new Date(plansLastSaved).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Визуальный конструктор: настраивайте стоимость, названия, бейджи, автопереход через месяц и перетаскивайте возможности между тарифами
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResetPlansToDefault}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700/80 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                title="Сбросить все тарифы к фабричным демо-настройкам"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Сброс к демо</span>
              </button>

              <button
                onClick={handleSavePlans}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-amber-500/20 active:scale-95 transition"
              >
                <Save className="w-4 h-4" />
                <span>Сохранить тарифы</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">
            {editablePlans.map((plan, planIdx) => (
              <div
                key={plan.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverPlanId !== plan.id) {
                    setDragOverPlanId(plan.id);
                  }
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  if (dragOverPlanId === plan.id) {
                    setDragOverPlanId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverPlanId(null);
                  if (draggedFeatureInfo && draggedFeatureInfo.planId !== plan.id) {
                    handleMoveFeatureBetweenPlans(draggedFeatureInfo.planId, draggedFeatureInfo.index, plan.id);
                    const sourcePlanName = editablePlans.find((p) => p.id === draggedFeatureInfo.planId)?.name || draggedFeatureInfo.planId;
                    showNotice(`🎉 Функция "${draggedFeatureInfo.featureText}" успешно перенесена из ${sourcePlanName} в ${plan.name}!`);
                    setDraggedFeatureInfo(null);
                  }
                }}
                className={`border rounded-3xl p-5 space-y-4 flex flex-col justify-between transition-all duration-200 ${
                  dragOverPlanId === plan.id
                    ? 'border-amber-400 bg-amber-500/10 shadow-xl shadow-amber-500/10 scale-[1.01]'
                    : plan.id === 'vip_1m'
                    ? 'bg-gradient-to-b from-[#17112c] via-[#0d161d] to-[#0a0f16] border-purple-500/60 shadow-xl shadow-purple-950/40 ring-1 ring-purple-500/30 hover:border-purple-400'
                    : 'bg-[#0d161d] border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="space-y-4">
                  {/* Special promo badge for 1 Ruble Promo Plan */}
                  {plan.id === 'vip_1m' && (
                    <div className="p-3 rounded-2xl bg-gradient-to-br from-purple-900/50 via-purple-950/70 to-indigo-950/60 border border-purple-400/40 shadow-inner space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="p-1 rounded-lg bg-purple-500/30 text-purple-300">
                            <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                          </span>
                          <span className="text-[11px] font-black uppercase tracking-wider text-purple-200">
                            Тариф PRO за 1 ₽
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-purple-500/30 text-purple-200 border border-purple-400/40">
                          1 РАЗ НА АККАУНТ
                        </span>
                      </div>
                      <p className="text-[10.5px] text-purple-200/90 leading-relaxed">
                        Первый месяц полного доступа за <strong>1 ₽</strong> с автоматическим переходом через 30 дней на регулярный тариф <strong>PRO за 290 ₽/мес</strong>.
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full border ${
                      plan.id === 'vip_1m'
                        ? 'bg-purple-500/25 text-purple-200 border-purple-400/50 shadow-sm'
                        : 'bg-slate-800 text-slate-300 border border-slate-700'
                    }`}>
                      ID: {plan.id} {plan.id === 'vip_1m' ? '• 1 ₽ → PRO' : ''}
                    </span>
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                      <span className={plan.isActive !== false ? (isLight ? 'text-emerald-700' : 'text-emerald-400') : (isLight ? 'text-slate-500' : 'text-slate-400')}>
                        {plan.isActive !== false ? 'Активен' : 'Отключен'}
                      </span>
                      <div className="relative inline-flex items-center shrink-0">
                        <input
                          type="checkbox"
                          checked={plan.isActive !== false}
                          onChange={(e) => {
                            const val = e.target.checked;
                            setEditablePlans((prev) =>
                              prev.map((p, i) => (i === planIdx ? { ...p, isActive: val } : p))
                            );
                          }}
                          className="sr-only peer"
                        />
                        <div className={`w-10 h-5 ${isLight ? 'bg-slate-300 border border-slate-400/80 shadow-inner' : 'bg-slate-800 border border-slate-700'} peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:shadow-sm after:transition-all peer-checked:bg-amber-500 peer-checked:border-amber-600`}></div>
                      </div>
                    </label>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-400 block mb-1">
                      Название тарифа:
                    </label>
                    <input
                      type="text"
                      value={plan.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditablePlans((prev) =>
                          prev.map((p, i) => (i === planIdx ? { ...p, name: val } : p))
                        );
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white font-bold"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-400 block mb-1">
                      Подзаголовок:
                    </label>
                    <input
                      type="text"
                      value={plan.subtitle || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditablePlans((prev) =>
                          prev.map((p, i) => (i === planIdx ? { ...p, subtitle: val } : p))
                        );
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-300"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        Цена (₽):
                      </label>
                      <input
                        type="number"
                        value={plan.price}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setEditablePlans((prev) =>
                            prev.map((p, i) => (i === planIdx ? { ...p, price: val } : p))
                          );
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-mono text-amber-300 font-bold"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-400 block mb-1">
                        Период:
                      </label>
                      <input
                        type="text"
                        value={plan.period}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditablePlans((prev) =>
                            prev.map((p, i) => (i === planIdx ? { ...p, period: val } : p))
                          );
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-300"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-400 block mb-1">
                      Бейдж плашка (маркетинг):
                    </label>
                    <input
                      type="text"
                      value={plan.badge || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditablePlans((prev) =>
                          prev.map((p, i) => (i === planIdx ? { ...p, badge: val } : p))
                        );
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-amber-400"
                    />
                  </div>

                  {/* Rollover Settings (Переход через месяц на PRO) */}
                  <div className={`p-3.5 rounded-2xl space-y-2.5 transition-all ${
                    plan.id === 'vip_1m'
                      ? 'bg-purple-950/50 border border-purple-400/50 shadow-lg shadow-purple-950/30 ring-1 ring-purple-400/30'
                      : 'bg-purple-950/20 border border-purple-500/20'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-purple-300 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-purple-400" />
                        <span>Автопереход через месяц:</span>
                      </span>
                      {plan.rolloverPlan ? (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-500/30 text-purple-200 border border-purple-400/60 shadow-sm">
                          → {plan.rolloverPlan.toUpperCase()} ({plan.rolloverPrice || 290} ₽/мес)
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500 font-medium">Без автоперехода</span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-slate-400 block mb-1">
                          Целевой тариф:
                        </label>
                        <select
                          value={plan.rolloverPlan || ''}
                          onChange={(e) => {
                            const val = e.target.value as any;
                            setEditablePlans((prev) =>
                              prev.map((p, i) =>
                                i === planIdx
                                  ? {
                                      ...p,
                                      rolloverPlan: val ? val : undefined,
                                      rolloverPrice: val === 'pro' ? (p.rolloverPrice || 290) : p.rolloverPrice,
                                    }
                                  : p
                              )
                            );
                          }}
                          className="w-full bg-slate-950 border border-slate-700/80 focus:border-purple-400 rounded-xl px-2.5 py-1.5 text-[11px] text-white font-medium outline-none transition"
                        >
                          <option value="">Без автоперехода</option>
                          <option value="pro">PRO (290 ₽/мес)</option>
                          <option value="vip">VIP (2490 ₽/год)</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-slate-400 block mb-1">
                          Сумма продления (₽):
                        </label>
                        <input
                          type="number"
                          value={plan.rolloverPrice || ''}
                          placeholder="290"
                          disabled={!plan.rolloverPlan}
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : undefined;
                            setEditablePlans((prev) =>
                              prev.map((p, i) =>
                                i === planIdx ? { ...p, rolloverPrice: val } : p
                              )
                            );
                          }}
                          className="w-full bg-slate-950 border border-slate-700/80 focus:border-purple-400 rounded-xl px-2.5 py-1.5 text-[11px] font-mono text-purple-300 font-bold disabled:opacity-40 outline-none transition"
                        />
                      </div>
                    </div>

                    {/* Editable text for "далее 290 ₽/мес (тариф PRO)" */}
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">
                        Текст примечания (под ценой в карточке тарифа):
                      </label>
                      <input
                        type="text"
                        value={plan.rolloverText !== undefined ? plan.rolloverText : (plan.id === 'vip_1m' || plan.rolloverPlan === 'pro' ? `⚡ далее ${plan.rolloverPrice || 290} ₽/мес (тариф PRO)` : '')}
                        placeholder="⚡ далее 290 ₽/мес (тариф PRO)"
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditablePlans((prev) =>
                            prev.map((p, i) => (i === planIdx ? { ...p, rolloverText: val } : p))
                          );
                        }}
                        className="w-full bg-slate-950 border border-slate-700/80 focus:border-purple-400 rounded-xl px-2.5 py-1.5 text-[11px] text-purple-200 font-medium outline-none transition placeholder:text-purple-400/40"
                      />
                      <span className="text-[9.5px] text-slate-500 block mt-0.5">
                        Отображается под ценой тарифа (например: <b className="text-purple-300">⚡ далее {plan.rolloverPrice || 290} ₽/мес (тариф PRO)</b>)
                      </span>
                    </div>

                    {plan.id === 'vip_1m' && (
                      <div className="text-[9.5px] text-purple-300/80 font-medium flex items-center gap-1 pt-0.5">
                        <span>⚡ Настроено: через 30 дней тариф пользователя автоматически сменится на PRO ({plan.rolloverPrice || 290} ₽)</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-400 block">
                        Возможности ({plan.features.length}):
                      </label>
                      <span className="text-[10px] text-amber-400/80 font-medium">
                        💡 Перетащите в другой тариф
                      </span>
                    </div>

                    <div className="space-y-2">
                      {plan.features.map((feat, fIdx) => {
                        const cap = detectCapabilityForFeatureText(feat);
                        return (
                          <div
                            key={fIdx}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              e.dataTransfer.setData(
                                'text/plain',
                                JSON.stringify({ planId: plan.id, index: fIdx, featureText: feat })
                              );
                              setDraggedFeatureInfo({ planId: plan.id, index: fIdx, featureText: feat });
                            }}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              e.dataTransfer.dropEffect = 'move';
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setDragOverPlanId(null);
                              if (draggedFeatureInfo) {
                                handleMoveFeatureBetweenPlans(
                                  draggedFeatureInfo.planId,
                                  draggedFeatureInfo.index,
                                  plan.id,
                                  fIdx
                                );
                                if (draggedFeatureInfo.planId !== plan.id) {
                                  const sourcePlanName =
                                    editablePlans.find((p) => p.id === draggedFeatureInfo.planId)?.name ||
                                    draggedFeatureInfo.planId;
                                  showNotice(
                                    `🎉 Функция "${draggedFeatureInfo.featureText}" перенесена из ${sourcePlanName} в ${plan.name}!`
                                  );
                                }
                                setDraggedFeatureInfo(null);
                              }
                            }}
                            onDragEnd={() => {
                              setDraggedFeatureInfo(null);
                              setDragOverPlanId(null);
                            }}
                            className={`p-2 rounded-xl border transition-all space-y-1.5 ${
                              draggedFeatureInfo?.planId === plan.id && draggedFeatureInfo?.index === fIdx
                                ? 'border-amber-500/80 bg-amber-500/20 opacity-40 scale-[0.98]'
                                : 'border-slate-800/80 bg-slate-950/60 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              {/* Drag Handle Icon */}
                              <div
                                className="p-1 text-slate-500 hover:text-amber-400 rounded cursor-grab active:cursor-grabbing shrink-0 transition"
                                title="Зажмите и перетащите в любой другой тариф"
                              >
                                <GripVertical className="w-3.5 h-3.5" />
                              </div>

                              <input
                                type="text"
                                value={feat}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditablePlans((prev) =>
                                    prev.map((p, i) =>
                                      i === planIdx
                                        ? {
                                            ...p,
                                            features: p.features.map((f, fi) => (fi === fIdx ? val : f)),
                                          }
                                        : p
                                    )
                                  );
                                }}
                                className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-amber-500 font-medium"
                              />

                              {/* Quick Reorder Up/Down arrows */}
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  title="Переместить вверх"
                                  disabled={fIdx === 0}
                                  onClick={() => handleMoveFeature(plan.id, fIdx, fIdx - 1)}
                                  className="p-1 text-slate-500 hover:text-amber-400 disabled:opacity-20 disabled:hover:text-slate-500 rounded hover:bg-slate-800 transition"
                                >
                                  <ChevronUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Переместить вниз"
                                  disabled={fIdx === plan.features.length - 1}
                                  onClick={() => handleMoveFeature(plan.id, fIdx, fIdx + 1)}
                                  className="p-1 text-slate-500 hover:text-amber-400 disabled:opacity-20 disabled:hover:text-slate-500 rounded hover:bg-slate-800 transition"
                                >
                                  <ChevronDown className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Cross (Remove) button */}
                              <button
                                type="button"
                                title="Удалить позицию"
                                onClick={() => handleRemoveFeature(plan.id, fIdx)}
                                className="p-1 text-slate-500 hover:text-red-400 rounded-lg hover:bg-slate-800 transition shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Capability indicator & Quick move buttons */}
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] pt-1 border-t border-slate-900/80">
                              {cap ? (
                                <button
                                  type="button"
                                  onClick={() => setFeaturePreviewModal({ title: feat, capability: cap })}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold transition cursor-pointer"
                                  title="Нажмите для открытия интерактивного визуального обзора функции"
                                >
                                  <Eye className="w-3 h-3 text-emerald-400 shrink-0" />
                                  <span>Функция приложения: <b className="text-emerald-200">{cap.shortName || cap.name}</b></span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setFeaturePreviewModal({ title: feat, capability: null })}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-[9.5px] border border-slate-800 transition cursor-pointer"
                                  title="Нажмите для открытия визуального описания"
                                >
                                  <Eye className="w-3 h-3 text-slate-500 shrink-0" />
                                  <span>Визуальный обзор</span>
                                </button>
                              )}

                              {/* Quick Move Buttons */}
                              <div className="flex items-center gap-1 shrink-0 ml-auto">
                                <span className="text-[9px] text-slate-400 font-bold uppercase">В тариф:</span>
                                {editablePlans
                                  .filter((p) => p.id !== plan.id)
                                  .map((otherPlan) => (
                                    <button
                                      key={otherPlan.id}
                                      type="button"
                                      title={`Перенести функцию в тариф "${otherPlan.name}"`}
                                      onClick={() => {
                                        handleMoveFeatureBetweenPlans(plan.id, fIdx, otherPlan.id);
                                        showNotice(`Перенесено в ${otherPlan.name}`);
                                      }}
                                      className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-300 transition border border-slate-700 hover:border-amber-400"
                                    >
                                      {otherPlan.id === 'free'
                                        ? 'FREE'
                                        : otherPlan.id === 'pro'
                                        ? 'PRO'
                                        : otherPlan.id === 'vip_1m'
                                        ? 'PRO 1 ₽'
                                        : otherPlan.id === 'vip_2w'
                                        ? 'VIP 2W'
                                        : otherPlan.id === 'vip_lifetime'
                                        ? 'LIFETIME'
                                        : 'VIP'}
                                    </button>
                                  ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Input to add custom text feature */}
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="text"
                        placeholder="Добавить новую функцию..."
                        value={newFeatureInput[plan.id] || ''}
                        onChange={(e) =>
                          setNewFeatureInput({ ...newFeatureInput, [plan.id]: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddFeature(plan.id);
                          }
                        }}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1 text-[11px] text-slate-300 focus:outline-none focus:border-amber-500 font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddFeature(plan.id)}
                        className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border border-amber-500/30 rounded-lg text-xs font-bold transition flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Добавить</span>
                      </button>
                    </div>

                    {/* Catalog of System Capabilities accordion / button */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setShowCatalogForPlanId(showCatalogForPlanId === plan.id ? null : plan.id)
                        }
                        className="text-[10.5px] font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1 transition"
                      >
                        <Zap className="w-3 h-3 text-amber-400" />
                        <span>
                          {showCatalogForPlanId === plan.id
                            ? 'Скрыть каталог функций'
                            : '+ Из каталога функций приложения'}
                        </span>
                      </button>

                      {showCatalogForPlanId === plan.id && (
                        <div className="mt-2 p-2.5 bg-slate-950/90 border border-amber-500/20 rounded-xl space-y-1.5 animate-fade-in max-h-56 overflow-y-auto custom-scrollbar">
                          <p className="text-[10px] text-slate-400 font-medium mb-1">
                            Выберите системную функцию для добавления в {plan.name}:
                          </p>
                          <div className="grid grid-cols-1 gap-1">
                            {CAPABILITY_REGISTRY.map((cap) => {
                              const isAlreadyAdded = plan.features.some(
                                (f) => detectCapabilityForFeatureText(f)?.id === cap.id
                              );
                              return (
                                <div
                                  key={cap.id}
                                  className={`text-left text-[10.5px] p-1.5 rounded-lg border flex items-center justify-between transition ${
                                    isAlreadyAdded
                                      ? 'border-slate-800 bg-slate-900/40 text-slate-500 opacity-80'
                                      : 'border-slate-800 bg-slate-900 hover:border-amber-500/50 text-slate-200'
                                  }`}
                                >
                                  <div className="flex items-center gap-1.5 truncate mr-1">
                                    <Zap
                                      className={`w-3 h-3 shrink-0 ${
                                        isAlreadyAdded ? 'text-slate-600' : 'text-amber-400'
                                      }`}
                                    />
                                    <span className="font-semibold truncate">{cap.name}</span>
                                  </div>

                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setFeaturePreviewModal({ title: cap.name, capability: cap });
                                      }}
                                      className="px-1.5 py-0.5 text-[9px] font-bold rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 transition flex items-center gap-1"
                                      title="Открыть визуальный обзор функции"
                                    >
                                      <Eye className="w-3 h-3 text-emerald-400" />
                                      <span>Обзор</span>
                                    </button>

                                    {isAlreadyAdded ? (
                                      <span className="text-[9px] text-emerald-400 font-bold px-1">Добавлено</span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleAddPresetCapability(plan.id, cap.name)}
                                        className="text-[9px] text-amber-400 hover:text-amber-300 font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition"
                                      >
                                        + Добавить
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: EDIT SBP REQUISITES */}
      {activeTab === 'sbp' && (
        <div className="space-y-6 max-w-2xl mx-auto">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <QrCode className="w-5 h-5 text-emerald-400" />
              <span>Управление реквизитами СБП</span>
            </h2>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setEditableSbp(DEFAULT_SBP_REQUISITES);
                  showNotice('Установлены официальные реквизиты СБП (Сергей Александрович Ю, СберБанк)');
                }}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition"
                title="Восстановить официальные реквизиты"
              >
                Официальные реквизиты
              </button>
              <button
                onClick={handleSaveSbp}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-emerald-500/20 transition"
              >
                <Save className="w-4 h-4" />
                <span>Сохранить СБП</span>
              </button>
            </div>
          </div>

          {/* Master Switch for SBP Transfer */}
          <div className={`${isLight ? 'bg-white border-emerald-300 shadow-md shadow-emerald-500/10' : 'bg-[#0d161d] border-emerald-500/30 shadow-lg shadow-emerald-500/5'} border rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors`}>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className={`text-sm font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>Статус приёма СБП переводов</span>
                <span
                  className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${
                    editableSbp.isEnabled !== false
                      ? (isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40')
                      : (isLight ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-500/20 text-rose-300 border-rose-500/40')
                  }`}
                >
                  {editableSbp.isEnabled !== false ? '● Приём активен' : '○ Отключен'}
                </span>
              </div>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                При отключении способ оплаты «СБП перевод» будет скрыт из всех тарифов в окне оплаты.
              </p>
            </div>

            <label className="relative inline-flex items-center cursor-pointer shrink-0 select-none gap-2.5">
              <span className={`text-xs font-bold ${editableSbp.isEnabled !== false ? (isLight ? 'text-emerald-700' : 'text-emerald-400') : (isLight ? 'text-slate-500' : 'text-slate-400')}`}>
                {editableSbp.isEnabled !== false ? 'Вкл' : 'Выкл'}
              </span>
              <div className="relative inline-flex items-center">
                <input
                  type="checkbox"
                  checked={editableSbp.isEnabled !== false}
                  onChange={(e) => {
                    const nextEnabled = e.target.checked;
                    const nextSbp: SbpRequisites = {
                      ...editableSbp,
                      isEnabled: nextEnabled,
                    };
                    syncSbpConfigToAllStores(
                      nextSbp,
                      nextEnabled
                        ? '✅ СБП перевод включен и отображается в тарифах'
                        : '✅ СБП перевод отключен и убран из тарифов'
                    );
                  }}
                  className="sr-only peer"
                />
                <div className={`w-12 h-6 ${isLight ? 'bg-slate-300 border border-slate-400/80 shadow-inner' : 'bg-slate-800 border border-slate-700'} peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-6 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:shadow-md after:transition-all peer-checked:bg-emerald-500 peer-checked:border-emerald-600`}></div>
              </div>
            </label>
          </div>

          {/* Current Official Badge */}
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="font-bold text-emerald-300">
                Реквизиты СБП для приёма платежей:
              </div>
              <div className="text-white font-mono">
                📱 {editableSbp.phoneNumber || '+7 922 261-31-89'} • 👤 {editableSbp.recipientName || 'Сергей Александрович Ю'} • 🏦 {editableSbp.bankName || 'Сбер (СберБанк)'}
              </div>
              <div className="text-slate-400 text-[11px]">
                Эти реквизиты отображаются в окне оформления подписки всем пользователям сервиса при оплате по СБП.
              </div>
            </div>
          </div>

          <div className="bg-[#0d161d] border border-slate-800 rounded-3xl p-6 space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                Номер телефона для отображения в СБП:
              </label>
              <input
                type="text"
                value={editableSbp.phoneNumber}
                onChange={(e) => setEditableSbp({ ...editableSbp, phoneNumber: e.target.value })}
                placeholder="+7 922 261-31-89"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white font-mono focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                Чистый номер для быстрого копирования (только цифры и +):
              </label>
              <input
                type="text"
                value={editableSbp.rawPhoneNumber}
                onChange={(e) => setEditableSbp({ ...editableSbp, rawPhoneNumber: e.target.value })}
                placeholder="+79222613189"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-emerald-300 font-mono focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                ФИО / Наименование получателя:
              </label>
              <input
                type="text"
                value={editableSbp.recipientName}
                onChange={(e) => setEditableSbp({ ...editableSbp, recipientName: e.target.value })}
                placeholder="Сергей Александрович Ю"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                Основной Банк получателя:
              </label>
              <input
                type="text"
                value={editableSbp.bankName}
                onChange={(e) => setEditableSbp({ ...editableSbp, bankName: e.target.value })}
                placeholder="Сбер (СберБанк)"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-slate-200 focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                Примечание / Подсказка плательщику:
              </label>
              <textarea
                rows={2}
                value={editableSbp.note || ''}
                onChange={(e) => setEditableSbp({ ...editableSbp, note: e.target.value })}
                placeholder="В назначении платежа укажите ваш ID транзакции"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-xs text-amber-300 focus:border-emerald-500"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB: EDIT CRYPTOCURRENCY REQUISITES (BTC, USDT, TON) */}
      {activeTab === 'crypto' && (() => {
        const wallets = {
          USDT: editableCrypto?.wallets?.USDT || DEFAULT_CRYPTO_REQUISITES.wallets.USDT,
          TON: editableCrypto?.wallets?.TON || DEFAULT_CRYPTO_REQUISITES.wallets.TON,
          BTC: editableCrypto?.wallets?.BTC || DEFAULT_CRYPTO_REQUISITES.wallets.BTC,
        };

        const updateWallet = (currency: CryptoCurrency, patch: Partial<CryptoWalletConfig>) => {
          const nextWallets = {
            ...wallets,
            [currency]: {
              ...wallets[currency],
              ...patch,
            },
          };
          const anyCoinEnabled = Boolean(
            nextWallets.USDT?.isEnabled || nextWallets.TON?.isEnabled || nextWallets.BTC?.isEnabled
          );
          const nextMasterEnabled =
            typeof patch.isEnabled === 'boolean'
              ? (patch.isEnabled ? true : (anyCoinEnabled ? Boolean(editableCrypto?.isEnabled) : false))
              : Boolean(editableCrypto?.isEnabled);

          const nextCrypto: CryptoRequisites = {
            ...editableCrypto,
            isEnabled: nextMasterEnabled,
            wallets: nextWallets,
          };
          setEditableCrypto(nextCrypto);
          if (typeof patch.isEnabled === 'boolean') {
            syncCryptoConfigToAllStores(
              nextCrypto,
              patch.isEnabled
                ? `✅ Монета ${currency} включена в тарифах`
                : `✅ Монета ${currency} отключена в тарифах`
            );
          }
        };

        const coinMeta: Record<CryptoCurrency, { badgeColor: string; borderColor: string; iconBg: string; symbol: string; explorerName: string; explorerUrl: string }> = {
          USDT: {
            badgeColor: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
            borderColor: 'border-emerald-500/40',
            iconBg: 'bg-emerald-500/20 text-emerald-300',
            symbol: '₮',
            explorerName: 'Tronscan (TRC-20)',
            explorerUrl: 'https://tronscan.org/#/address/',
          },
          TON: {
            badgeColor: 'text-sky-400 bg-sky-500/10 border-sky-500/30',
            borderColor: 'border-sky-500/40',
            iconBg: 'bg-sky-500/20 text-sky-300',
            symbol: '💎',
            explorerName: 'Tonviewer (TON Mainnet)',
            explorerUrl: 'https://tonviewer.com/',
          },
          BTC: {
            badgeColor: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
            borderColor: 'border-amber-500/40',
            iconBg: 'bg-amber-500/20 text-amber-300',
            symbol: '₿',
            explorerName: 'Mempool / Blockchain.com',
            explorerUrl: 'https://mempool.space/address/',
          },
        };

        const samplePlans = [
          { name: '1 ₽ (Пробный VIP)', rub: 1 },
          { name: '290 ₽ (PRO 1 мес)', rub: 290 },
          { name: '1 490 ₽ (VIP 1 мес)', rub: 1490 },
          { name: '2 490 ₽ (VIP 1 год)', rub: 2490 },
          { name: '4 990 ₽ (VIP Навсегда)', rub: 4990 },
        ];

        return (
          <div className="space-y-6 max-w-4xl mx-auto animate-fadeIn">
            {/* Header with Save Button */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <Coins className="w-5 h-5 text-amber-400" />
                  <span>Управление оплатой криптовалютой (BTC, USDT, TON)</span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Настройка кошельков, сетей, курсов обмена к рублю и статуса приёма криптовалюты в тарифах сервиса.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveCrypto}
                  className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition active:scale-95"
                >
                  <Save className="w-4 h-4" />
                  <span>Сохранить крипто</span>
                </button>
              </div>
            </div>

            {/* Master Switch & General Note */}
            <div className={`${isLight ? 'bg-white border-amber-300 shadow-md shadow-amber-500/10' : 'bg-[#0d161d] border-amber-500/30 shadow-lg shadow-amber-500/5'} border rounded-3xl p-6 space-y-5 transition-colors`}>
              <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-sm font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>Общий статус приёма криптовалют</span>
                    <span
                      className={`px-2.5 py-0.5 text-xs font-bold rounded-full border ${
                        editableCrypto?.isEnabled
                          ? (isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40')
                          : (isLight ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-500/20 text-rose-300 border-rose-500/40')
                      }`}
                    >
                      {editableCrypto?.isEnabled ? '● Приём активен' : '○ Отключен'}
                    </span>
                  </div>
                  <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    При включении пользователи увидят способ оплаты «💎 Криптовалюта (BTC, USDT, TON)» во всех тарифах.
                  </p>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0 select-none gap-2.5">
                  <span className={`text-xs font-bold ${editableCrypto?.isEnabled ? (isLight ? 'text-amber-700' : 'text-amber-400') : (isLight ? 'text-slate-500' : 'text-slate-400')}`}>
                    {editableCrypto?.isEnabled ? 'Вкл' : 'Выкл'}
                  </span>
                  <div className="relative inline-flex items-center">
                    <input
                      type="checkbox"
                      checked={Boolean(editableCrypto?.isEnabled)}
                      onChange={(e) => {
                        const nextEnabled = e.target.checked;
                        const anyCoinCurrentlyEnabled = Boolean(
                          wallets.USDT?.isEnabled || wallets.TON?.isEnabled || wallets.BTC?.isEnabled
                        );
                        const nextWallets =
                          nextEnabled && !anyCoinCurrentlyEnabled
                            ? {
                                USDT: { ...wallets.USDT, isEnabled: true },
                                TON: { ...wallets.TON, isEnabled: true },
                                BTC: { ...wallets.BTC, isEnabled: true },
                              }
                            : wallets;
                        const nextCrypto: CryptoRequisites = {
                          ...editableCrypto,
                          isEnabled: nextEnabled,
                          wallets: nextWallets,
                        };
                        syncCryptoConfigToAllStores(
                          nextCrypto,
                          nextEnabled
                            ? '✅ Приём криптовалюты включен и отображается в тарифах'
                            : '✅ Приём криптовалюты отключен и убран из тарифов'
                        );
                      }}
                      className="sr-only peer"
                    />
                    <div className={`w-12 h-6 ${isLight ? 'bg-slate-300 border border-slate-400/80 shadow-inner' : 'bg-slate-800 border border-slate-700'} peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-6 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:shadow-md after:transition-all peer-checked:bg-amber-500 peer-checked:border-amber-600`}></div>
                  </div>
                </label>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Инструкция / Подсказка плательщику (отображается при выборе крипто):
                </label>
                <textarea
                  rows={2}
                  value={editableCrypto?.note || ''}
                  onChange={(e) =>
                    setEditableCrypto((prev) => ({
                      ...prev,
                      note: e.target.value,
                      wallets,
                    }))
                  }
                  placeholder="Переведите точную сумму в выбранной сети и укажите Hash транзакции (TXID) или прикрепите скриншот перевода."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-xs text-amber-300 focus:border-amber-500"
                />
              </div>
            </div>

            {/* Cryptocurrency Wallets Configuration */}
            <div className="space-y-6">
              {(['USDT', 'TON', 'BTC'] as CryptoCurrency[]).map((coin) => {
                const w = wallets[coin];
                const meta = coinMeta[coin];

                return (
                  <div
                    key={coin}
                    className={`bg-[#0d161d] border ${w.isEnabled ? meta.borderColor : 'border-slate-800'} rounded-3xl p-6 space-y-5 transition-all shadow-md`}
                  >
                    {/* Coin Top Row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
                      <div className="flex items-center gap-3">
                        <div className={`w-11 h-11 rounded-2xl ${meta.iconBg} flex items-center justify-center font-black text-xl shrink-0 border border-white/10`}>
                          {meta.symbol}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-base font-black text-white">{w.name || coin}</span>
                            <span className={`px-2 py-0.5 text-xs font-bold rounded-full border ${meta.badgeColor}`}>
                              {coin}
                            </span>
                            <span className="text-xs text-slate-400 font-mono">
                              ({w.network})
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Текущий расчётный курс: 1 {coin} = <span className="text-amber-300 font-bold font-mono">{w.rateRub.toLocaleString('ru-RU')} ₽</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold ${w.isEnabled ? (isLight ? 'text-emerald-700' : 'text-emerald-400') : (isLight ? 'text-slate-500' : 'text-slate-400')}`}>
                          {w.isEnabled ? 'Включена' : 'Отключена'}
                        </span>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0 select-none">
                          <input
                            type="checkbox"
                            checked={Boolean(w.isEnabled)}
                            onChange={(e) => updateWallet(coin, { isEnabled: e.target.checked })}
                            className="sr-only peer"
                          />
                          <div className={`w-11 h-6 ${isLight ? 'bg-slate-300 border border-slate-400/80 shadow-inner' : 'bg-slate-800 border border-slate-700'} peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-5 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:shadow-md after:transition-all peer-checked:bg-emerald-500 peer-checked:border-emerald-600`}></div>
                        </label>
                      </div>
                    </div>

                    {/* Form Fields Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-bold text-slate-300 block mb-1">
                          Название валюты / токена:
                        </label>
                        <input
                          type="text"
                          value={w.name}
                          onChange={(e) => updateWallet(coin, { name: e.target.value })}
                          placeholder={`Например, ${coin === 'USDT' ? 'Tether USDT' : coin === 'TON' ? 'Toncoin' : 'Bitcoin'}`}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white focus:border-amber-500 font-medium"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-300 block mb-1">
                          Сеть блокчейна (Network):
                        </label>
                        <input
                          type="text"
                          value={w.network}
                          onChange={(e) => updateWallet(coin, { network: e.target.value })}
                          placeholder={coin === 'USDT' ? 'TRC-20 (Tron) / TON' : coin === 'TON' ? 'The Open Network (TON Mainnet)' : 'Bitcoin SegWit / Native'}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-amber-300 focus:border-amber-500 font-mono"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="text-xs font-bold text-slate-300 block mb-1 flex items-center justify-between">
                          <span>Адрес кошелька для получения платежей ({coin}):</span>
                          {w.address && (
                            <a
                              href={`${meta.explorerUrl}${w.address}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-amber-400 hover:text-amber-300 flex items-center gap-1 font-normal"
                            >
                              <span>Открыть в эксплорере {meta.explorerName}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            value={w.address}
                            onChange={(e) => updateWallet(coin, { address: e.target.value.trim() })}
                            placeholder="Вставьте ваш публичный адрес кошелька..."
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-4 pr-10 py-2.5 text-xs text-emerald-300 focus:border-emerald-500 font-mono"
                          />
                          {w.address && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(w.address);
                                showNotice(`Адрес ${coin} скопирован в буфер!`);
                              }}
                              className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-white"
                              title="Скопировать адрес"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-300 block mb-1">
                          Memo / Tag (если требуется биржей):
                        </label>
                        <input
                          type="text"
                          value={w.memoOrTag || ''}
                          onChange={(e) => updateWallet(coin, { memoOrTag: e.target.value.trim() })}
                          placeholder="Оставьте пустым, если не требуется"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-xs text-white focus:border-amber-500 font-mono"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-300 block mb-1">
                          Курс конвертации (1 {coin} = X ₽):
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="1"
                            step={coin === 'BTC' ? '1000' : '1'}
                            value={w.rateRub}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 1;
                              updateWallet(coin, { rateRub: Math.max(1, val) });
                            }}
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white focus:border-amber-500 font-mono font-bold"
                          />
                          <span className="absolute right-3 top-2.5 text-xs font-bold text-slate-500">
                            ₽ за 1 {coin}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Real-time Tariff Calculator Preview */}
                    <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-2">
                      <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                        <span>Расчётная стоимость тарифов в {coin}:</span>
                        <span className="font-mono text-amber-400">1 {coin} ≈ {w.rateRub.toLocaleString('ru-RU')} ₽</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 pt-1">
                        {samplePlans.map((p) => {
                          const amt = formatCryptoAmount(p.rub, coin, w.rateRub);
                          return (
                            <div key={p.name} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800/80 text-center">
                              <div className="text-[10px] text-slate-400 truncate">{p.name}</div>
                              <div className="text-xs font-black text-amber-300 font-mono mt-0.5">
                                {amt} {coin}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Reminder */}
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-bold text-amber-300">
                  Как работает подтверждение криптовалютных платежей:
                </div>
                <div className="text-slate-300 text-[11px]">
                  Пользователь выбирает криптовалюту (USDT, TON или BTC), переводит указанную сумму на ваш кошелёк и отправляет ID транзакции (TXID) или скриншот. Заявка моментально попадает во вкладку <strong className="text-white">«Лист ожидания»</strong>, где администратор сверяет перевод в блокчейне и нажимает <strong className="text-emerald-400">«Подтвердить»</strong>, после чего VIP активируется автоматически.
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {activeTab === 'yookassa' && (() => {
        const filteredYooTxs = yooTransactions.filter((tx) => {
          if (!tx) return false;
          if (yooTxStatusFilter !== 'all') {
            if (yooTxStatusFilter === 'succeeded' && tx.status !== 'succeeded') return false;
            if (yooTxStatusFilter === 'pending' && tx.status !== 'pending' && tx.status !== 'waiting_for_capture') return false;
            if (yooTxStatusFilter === 'canceled' && tx.status !== 'canceled' && tx.status !== 'failed') return false;
          }
          if (yooTxSearchQuery) {
            const q = yooTxSearchQuery.toLowerCase().trim();
            const pid = String(tx.paymentId || '').toLowerCase();
            const uid = String(tx.userId || '').toLowerCase();
            const uname = String(tx.username || '').toLowerCase();
            const fname = String(tx.firstName || '').toLowerCase();
            const cLast4 = String(tx.cardLast4 || '').toLowerCase();
            const desc = String(tx.description || '').toLowerCase();
            return pid.includes(q) || uid.includes(q) || uname.includes(q) || fname.includes(q) || cLast4.includes(q) || desc.includes(q);
          }
          return true;
        });

        const totalRevenue = yooStats ? yooStats.totalRevenueRub : yooTransactions.filter(t => t.status === 'succeeded').reduce((s, t) => s + (Number(t.amount) || 0), 0);
        const succeededCount = yooStats ? yooStats.succeededCount : yooTransactions.filter(t => t.status === 'succeeded').length;
        const totalCount = yooStats ? yooStats.totalCount : yooTransactions.length;
        const conversionRate = totalCount > 0 ? ((succeededCount / totalCount) * 100).toFixed(1) : '100';

        return (
        <div className="space-y-6 max-w-5xl mx-auto animate-fadeIn">
          {/* Header */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-gradient-to-br from-blue-500/20 to-indigo-500/20 border border-blue-500/30 text-blue-400">
                  <CreditCard className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <span>ЮKassa (Онлайн-платежи)</span>
                  <span className={`px-2 py-0.5 text-xs font-bold rounded-full border ${
                    yooKassaConfig.isEnabled && yooKassaConfig.shopId
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}>
                    {yooKassaConfig.isEnabled && yooKassaConfig.shopId ? '● Онлайн-приём активен' : '○ Отключен'}
                  </span>
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Счётчик транзакций, реестр оплат, приём карт РФ (МИР, Visa, MC), СБП, Mir Pay, SberPay и автопродление подписок.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleSyncYooKassaTransactions}
                disabled={isSyncingYooTransactions || !yooKassaConfig.shopId || !yooKassaConfig.secretKey}
                className="px-3.5 py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/40 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                title="Синхронизировать все транзакции из ЮKassa API (/v3/payments)"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-blue-400 ${isSyncingYooTransactions ? 'animate-spin' : ''}`} />
                <span>{isSyncingYooTransactions ? 'Синхронизация...' : 'Синхронизировать API'}</span>
              </button>

              <button
                type="button"
                onClick={handleTestYooKassaConnection}
                disabled={isTestingYooKassa || !yooKassaConfig.shopId || !yooKassaConfig.secretKey}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition border border-slate-700"
                title="Проверить ключи через API ЮKassa (/v3/me)"
              >
                {isTestingYooKassa ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-400" />
                ) : (
                  <Zap className="w-3.5 h-3.5 text-blue-400" />
                )}
                <span>{isTestingYooKassa ? 'Проверка...' : 'Проверить'}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveYooKassa}
                disabled={isSavingYooKassa}
                className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-blue-500/25 transition disabled:opacity-50"
              >
                {isSavingYooKassa ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{isSavingYooKassa ? 'Сохранение...' : 'Сохранить'}</span>
              </button>
            </div>
          </div>

          {/* Test connection result notice if any */}
          {yooKassaTestResult && (
            <div className={`p-4 rounded-2xl border flex items-start gap-3 animate-fadeIn ${
              yooKassaTestResult.success
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}>
              {yooKassaTestResult.success ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 text-xs space-y-1">
                <div className="font-bold text-sm">
                  {yooKassaTestResult.success ? 'Соединение с ЮKassa успешно подтверждено!' : 'Ошибка подключения к ЮKassa'}
                </div>
                <div className="opacity-90">{yooKassaTestResult.message}</div>
              </div>
              <button
                onClick={() => setYooKassaTestResult(null)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ========================================================================= */}
          {/* СЧЁТЧИК ТРАНЗАКЦИЙ ЮKASSA (ОНЛАЙН-ПЛАТЕЖИ) - 6 KPI METRICS */}
          {/* ========================================================================= */}
          <div className="bg-slate-900/90 border border-blue-500/30 rounded-3xl p-5 sm:p-6 space-y-5 shadow-xl shadow-blue-500/5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <span>Счётчик транзакций ЮKassa (Онлайн-платежи)</span>
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                      Live
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Сводка объёма онлайн-платежей, конверсий и рекуррентных списаний
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    fetchYooKassaTransactions();
                    fetchYooKassaConfig();
                  }}
                  disabled={isLoadingYooTransactions}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border border-slate-700"
                  title="Обновить счётчик транзакций"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-blue-400 ${isLoadingYooTransactions ? 'animate-spin' : ''}`} />
                  <span>Обновить счётчик</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportYooKassaExcel(filteredYooTxs)}
                  disabled={isExportingYooExcel || filteredYooTxs.length === 0}
                  className="px-3.5 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-50"
                  title="Скачать реестр транзакций ЮKassa в Excel (.xlsx)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Excel (.xlsx)</span>
                </button>
              </div>
            </div>

            {/* 6 Key Counter Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {/* Card 1: Total Revenue & Volume */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-1 relative overflow-hidden group hover:border-blue-500/40 transition">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[11px]">Общий оборот ЮKassa</span>
                  <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400">
                    <CreditCard className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-white font-mono">
                  {totalRevenue.toLocaleString('ru-RU')} <span className="text-sm font-normal text-blue-400">₽</span>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-900">
                  <span>Всего транзакций:</span>
                  <span className="font-mono font-bold text-slate-200">{totalCount} шт.</span>
                </div>
              </div>

              {/* Card 2: Succeeded & Conversion */}
              <div className="bg-slate-950/80 border border-emerald-500/30 rounded-2xl p-4 space-y-1 relative overflow-hidden group hover:border-emerald-500/50 transition">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[11px] text-emerald-400">Успешно оплачено</span>
                  <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300">
                    <CheckCircle className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-emerald-400 font-mono">
                  {succeededCount} <span className="text-sm font-normal text-emerald-300">оплат</span>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-900">
                  <span>Конверсия оплат:</span>
                  <span className="font-mono font-bold text-emerald-400">{conversionRate}%</span>
                </div>
              </div>

              {/* Card 3: Today Revenue & Succeeded Today */}
              <div className="bg-slate-950/80 border border-indigo-500/30 rounded-2xl p-4 space-y-1 relative overflow-hidden group hover:border-indigo-500/50 transition">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[11px] text-indigo-400">Оплачено сегодня</span>
                  <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-300">
                    <Calendar className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-indigo-300 font-mono">
                  {(yooStats?.todayRevenueRub ?? 0).toLocaleString('ru-RU')} <span className="text-sm font-normal text-indigo-400">₽</span>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-900">
                  <span>Успешных за 24 ч:</span>
                  <span className="font-mono font-bold text-indigo-300">{yooStats?.todaySucceededCount ?? 0} оплат</span>
                </div>
              </div>

              {/* Card 4: Last 30 Days Volume */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-1 relative overflow-hidden group hover:border-purple-500/40 transition">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[11px] text-purple-400">Выручка за 30 дней</span>
                  <div className="p-1.5 rounded-lg bg-purple-500/20 text-purple-300">
                    <Sparkles className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-purple-300 font-mono">
                  {(yooStats?.monthRevenueRub ?? totalRevenue).toLocaleString('ru-RU')} <span className="text-sm font-normal text-purple-400">₽</span>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-900">
                  <span>Период:</span>
                  <span className="font-mono text-slate-300">Последний месяц</span>
                </div>
              </div>

              {/* Card 5: Recurring Renewals & Auto-Renew Cards */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-1 relative overflow-hidden group hover:border-blue-500/40 transition">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[11px] text-blue-400">Рекуррентные списания</span>
                  <div className="p-1.5 rounded-lg bg-blue-500/20 text-blue-300">
                    <RefreshCw className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-blue-300 font-mono">
                  {yooStats?.recurringCount ?? 0} <span className="text-sm font-normal text-blue-400">продлений</span>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-900">
                  <span>Привязанных карт:</span>
                  <span className="font-mono font-bold text-blue-300">{yooStats?.activeAutoRenewUsers ?? 0} польз.</span>
                </div>
              </div>

              {/* Card 6: PRO 1 RUB & Trial Transitions */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-1 relative overflow-hidden group hover:border-amber-500/40 transition">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span className="font-bold uppercase tracking-wider text-[11px] text-amber-400">Тариф PRO за 1 ₽ (Промо)</span>
                  <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-300">
                    <Tag className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-amber-300 font-mono">
                  {yooStats?.byPlan?.vip_1m ?? 0} <span className="text-sm font-normal text-amber-400">подкл.</span>
                </div>
                <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1 border-t border-slate-900">
                  <span>Переходов на PRO:</span>
                  <span className="font-mono font-bold text-amber-300">{yooStats?.trialRolloverCount ?? 0} шт.</span>
                </div>
              </div>
            </div>

            {/* Plan Breakdown Chips */}
            <div className="p-3.5 bg-slate-950/60 rounded-2xl border border-slate-800/80 space-y-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Платёжный микс тарифов ЮKassa:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
                  <span className="text-amber-300 font-bold">PRO 1 ₽:</span>
                  <span className="font-mono font-black text-white">{yooStats?.byPlan?.vip_1m ?? 0} шт.</span>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
                  <span className="text-blue-300 font-bold">PRO (290 ₽):</span>
                  <span className="font-mono font-black text-white">{yooStats?.byPlan?.pro ?? 0} шт.</span>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
                  <span className="text-purple-300 font-bold">VIP Годовой:</span>
                  <span className="font-mono font-black text-white">{yooStats?.byPlan?.vip ?? 0} шт.</span>
                </div>
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
                  <span className="text-amber-400 font-bold">VIP Навсегда:</span>
                  <span className="font-mono font-black text-white">{yooStats?.byPlan?.vip_lifetime ?? 0} шт.</span>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* РЕЕСТР ТРАНЗАКЦИЙ ЮKASSA (LIVE ТАБЛИЦА) */}
          {/* ========================================================================= */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-400" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  Реестр транзакций ЮKassa
                </h3>
                <span className="px-2 py-0.5 text-xs font-mono font-bold rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  {filteredYooTxs.length} из {yooTransactions.length}
                </span>
              </div>

              {/* Status Tabs */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 self-start sm:self-auto overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setYooTxStatusFilter('all')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                    yooTxStatusFilter === 'all'
                      ? 'bg-blue-600 text-white shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Все ({totalCount})
                </button>
                <button
                  type="button"
                  onClick={() => setYooTxStatusFilter('succeeded')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                    yooTxStatusFilter === 'succeeded'
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-slate-400 hover:text-emerald-400'
                  }`}
                >
                  Оплачено ({succeededCount})
                </button>
                <button
                  type="button"
                  onClick={() => setYooTxStatusFilter('pending')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                    yooTxStatusFilter === 'pending'
                      ? 'bg-amber-600 text-white shadow'
                      : 'text-slate-400 hover:text-amber-400'
                  }`}
                >
                  В обработке ({yooStats?.pendingCount ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setYooTxStatusFilter('canceled')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                    yooTxStatusFilter === 'canceled'
                      ? 'bg-rose-600 text-white shadow'
                      : 'text-slate-400 hover:text-rose-400'
                  }`}
                >
                  Отменено ({yooStats?.canceledCount ?? 0})
                </button>
              </div>
            </div>

            {/* Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={yooTxSearchQuery}
                onChange={(e) => setYooTxSearchQuery(e.target.value)}
                placeholder="Поиск по ID платежа ЮKassa, имени, @username, ID пользователя, карте..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
              {yooTxSearchQuery && (
                <button
                  type="button"
                  onClick={() => setYooTxSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Transaction Rows */}
            {filteredYooTxs.length === 0 ? (
              <div className="p-8 text-center bg-slate-950/60 rounded-2xl border border-slate-800/80 space-y-2">
                <CreditCard className="w-8 h-8 text-slate-600 mx-auto" />
                <div className="text-sm font-bold text-slate-300">
                  {yooTransactions.length === 0 
                    ? 'Транзакций ЮKassa пока нет' 
                    : 'По вашему запросу ничего не найдено'}
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {yooTransactions.length === 0 
                    ? 'Когда пользователи оплатят подписку онлайн картой или СБП через ЮKassa, транзакции автоматически зафиксируются здесь в реальном времени.'
                    : 'Попробуйте изменить параметры поиска или фильтр статуса.'}
                </p>
                {yooKassaConfig.shopId && yooKassaConfig.secretKey && (
                  <button
                    type="button"
                    onClick={handleSyncYooKassaTransactions}
                    disabled={isSyncingYooTransactions}
                    className="mt-2 px-4 py-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/40 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingYooTransactions ? 'animate-spin' : ''}`} />
                    <span>Синхронизировать с ЮKassa API</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredYooTxs.map((tx) => {
                  const isSucceeded = tx.status === 'succeeded';
                  const isPending = tx.status === 'pending' || tx.status === 'waiting_for_capture';
                  const isCanceled = tx.status === 'canceled' || tx.status === 'failed';

                  return (
                    <div
                      key={tx.paymentId || tx.id}
                      className="bg-slate-950/80 border border-slate-800/80 hover:border-slate-700 rounded-2xl p-4 transition space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
                            isSucceeded
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : isPending
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                              : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                          }`}>
                            {isSucceeded && <CheckCircle className="w-3.5 h-3.5" />}
                            {isPending && <Clock className="w-3.5 h-3.5" />}
                            {isCanceled && <XCircle className="w-3.5 h-3.5" />}
                            <span>
                              {isSucceeded ? 'Оплачено' : isPending ? 'Ожидает оплаты' : 'Отменено'}
                            </span>
                          </span>

                          <span className="font-mono text-xs text-slate-400">
                            {new Date(tx.createdAt).toLocaleString('ru-RU')}
                          </span>

                          {tx.isTest && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              Sandbox
                            </span>
                          )}

                          {tx.isRecurring && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 flex items-center gap-1">
                              <RefreshCw className="w-2.5 h-2.5" />
                              <span>Автопродление</span>
                            </span>
                          )}

                          {tx.isTrialRollover && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                              <Zap className="w-2.5 h-2.5" />
                              <span>Переход с 1 ₽</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-auto">
                          <span className={`text-base font-black font-mono ${
                            isSucceeded ? 'text-emerald-400' : 'text-slate-300'
                          }`}>
                            {isSucceeded ? '+' : ''}{tx.amount} ₽
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-2 border-t border-slate-900">
                        <div>
                          <span className="text-slate-500 text-[11px] block">Пользователь:</span>
                          <span className="text-slate-200 font-bold">
                            {tx.firstName || 'Пользователь'}
                            {tx.username && <span className="text-blue-400 font-normal ml-1">@{tx.username.replace(/^@/, '')}</span>}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 block truncate">
                            ID: {tx.userId}
                          </span>
                        </div>

                        <div>
                          <span className="text-slate-500 text-[11px] block">Тариф и способ:</span>
                          <span className="text-slate-200 font-bold block">
                            {tx.planName || tx.plan}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {tx.paymentMethodTitle || (tx.cardLast4 ? `Карта •••• ${tx.cardLast4}` : 'ЮKassa (Онлайн)')}
                          </span>
                        </div>

                        <div>
                          <span className="text-slate-500 text-[11px] block">ID платежа ЮKassa:</span>
                          <div className="flex items-center gap-1.5 font-mono text-[11px] text-blue-300">
                            <span className="truncate">{tx.paymentId}</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(tx.paymentId);
                                showNotice('ID платежа скопирован в буфер!');
                              }}
                              className="text-slate-400 hover:text-white p-0.5"
                              title="Скопировать ID платежа"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                          {tx.errorReason && (
                            <span className="text-[10px] text-rose-400 block truncate">
                              Причина: {tx.errorReason}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ========================================================================= */}
          {/* НАСТРОЙКИ ПОДКЛЮЧЕНИЯ И КЛЮЧИ API ЮKASSA */}
          {/* ========================================================================= */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Статус платежей</span>
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${yooKassaConfig.isEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                <span className="text-sm font-black text-white">
                  {yooKassaConfig.isEnabled ? 'Включены для пользователей' : 'Отключены в приложении'}
                </span>
              </div>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Режим работы</span>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                  yooKassaConfig.isTestMode
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                }`}>
                  {yooKassaConfig.isTestMode ? '🧪 Тестовый (Sandbox)' : '⚡ Боевой (Live)'}
                </span>
              </div>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">Ключи API</span>
              <div className="text-sm font-black text-white flex items-center gap-1.5">
                {yooKassaConfig.shopId && yooKassaConfig.secretKey ? (
                  <>
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                    <span>Настроены ({yooKassaConfig.shopId})</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-amber-400" />
                    <span>Требуется настройка</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Form Card */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-5">
            <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2 pb-3 border-b border-slate-800">
              <ShieldCheck className="w-4 h-4 text-blue-400" />
              <span>Параметры подключения кассы</span>
            </h3>

            {/* Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className={`flex items-center justify-between p-4 rounded-2xl border cursor-pointer transition select-none ${
                isLight
                  ? (yooKassaConfig.isEnabled ? 'bg-blue-50/70 border-blue-300 hover:border-blue-400 shadow-sm' : 'bg-slate-50 border-slate-300 hover:border-slate-400')
                  : (yooKassaConfig.isEnabled ? 'bg-slate-950 border-blue-500/40 hover:border-blue-500/60' : 'bg-slate-950 border-slate-800 hover:border-slate-700')
              }`}>
                <div className="space-y-1 pr-3">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-black block ${isLight ? 'text-slate-900' : 'text-white'}`}>Приём онлайн-платежей</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      yooKassaConfig.isEnabled
                        ? (isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30')
                        : (isLight ? 'bg-slate-200 text-slate-700 border-slate-300' : 'bg-slate-800 text-slate-400 border-slate-700')
                    }`}>
                      {yooKassaConfig.isEnabled ? '● Активен' : '○ Отключен'}
                    </span>
                  </div>
                  <span className={`text-[11px] block leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    {yooKassaConfig.isEnabled 
                      ? 'Включено: пользователям доступна быстрая онлайн-оплата картами через ЮKassa'
                      : 'Отключено: онлайн-оплата картой через ЮKassa скрыта из тарифов'}
                  </span>
                </div>
                <div className="relative inline-flex items-center shrink-0">
                  <input
                    type="checkbox"
                    checked={yooKassaConfig.isEnabled}
                    onChange={(e) => setYooKassaConfig({ ...yooKassaConfig, isEnabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className={`w-12 h-6 ${isLight ? 'bg-slate-300 border border-slate-400/80 shadow-inner' : 'bg-slate-800 border border-slate-700'} peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-6 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:shadow-md after:transition-all peer-checked:bg-blue-600 peer-checked:border-blue-700`}></div>
                </div>
              </label>

              <label className={`flex items-center justify-between p-4 rounded-2xl border cursor-pointer transition select-none ${
                isLight
                  ? (yooKassaConfig.isTestMode ? 'bg-amber-50/70 border-amber-300 hover:border-amber-400 shadow-sm' : 'bg-slate-50 border-slate-300 hover:border-slate-400')
                  : (yooKassaConfig.isTestMode ? 'bg-slate-950 border-amber-500/40 hover:border-amber-500/60' : 'bg-slate-950 border-slate-800 hover:border-slate-700')
              }`}>
                <div className="space-y-1 pr-3">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-black block ${isLight ? 'text-slate-900' : 'text-white'}`}>Тестовый режим (Sandbox)</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      yooKassaConfig.isTestMode
                        ? (isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30')
                        : (isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30')
                    }`}>
                      {yooKassaConfig.isTestMode ? '🧪 Sandbox' : '⚡ Боевой'}
                    </span>
                  </div>
                  <span className={`text-[11px] block leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Для отладки тестовыми картами ЮKassa без списания реальных денег
                  </span>
                </div>
                <div className="relative inline-flex items-center shrink-0">
                  <input
                    type="checkbox"
                    checked={yooKassaConfig.isTestMode}
                    onChange={(e) => setYooKassaConfig({ ...yooKassaConfig, isTestMode: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className={`w-12 h-6 ${isLight ? 'bg-slate-300 border border-slate-400/80 shadow-inner' : 'bg-slate-800 border border-slate-700'} peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-6 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:shadow-md after:transition-all peer-checked:bg-amber-500 peer-checked:border-amber-600`}></div>
                </div>
              </label>
            </div>

            {/* Inputs */}
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Shop ID (Идентификатор магазина в ЮKassa):
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={yooKassaConfig.shopId}
                    onChange={(e) => setYooKassaConfig({ ...yooKassaConfig, shopId: e.target.value.trim() })}
                    placeholder="Например: 123456"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 font-mono focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  💡 Находится в личном кабинете ЮKassa в левом верхнем углу рядом с названием компании.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Секретный ключ API (Secret Key):
                </label>
                <div className="relative">
                  <input
                    type={showSecretKey ? 'text' : 'password'}
                    value={yooKassaConfig.secretKey}
                    onChange={(e) => setYooKassaConfig({ ...yooKassaConfig, secretKey: e.target.value.trim() })}
                    placeholder={yooKassaConfig.isTestMode ? 'test_...' : 'live_...'}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 pr-10 text-sm text-slate-200 font-mono focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecretKey(!showSecretKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1"
                    title={showSecretKey ? 'Скрыть ключ' : 'Показать ключ'}
                  >
                    {showSecretKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  🔒 Создаётся в личном кабинете ЮKassa: <strong className="text-slate-300">Настройки → Ключи API</strong>. Ключ хранится надёжно на сервере и не передаётся в клиентский браузер.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  Префикс назначения платежа:
                </label>
                <input
                  type="text"
                  value={yooKassaConfig.descriptionPrefix}
                  onChange={(e) => setYooKassaConfig({ ...yooKassaConfig, descriptionPrefix: e.target.value })}
                  placeholder="Оплата подписки DiabaAI"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-200 focus:border-blue-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Будет указано в платёжной форме и чеке пользователя (например: «Оплата подписки DiabaAI: Тариф PRO для @username»).
                </p>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleSaveYooKassa}
                disabled={isSavingYooKassa}
                className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-blue-500/20 transition disabled:opacity-50"
              >
                {isSavingYooKassa ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Сохранить настройки ЮKassa</span>
              </button>
            </div>
          </div>

          {/* Webhook & Notification Guide */}
          <div className="bg-slate-900/90 border border-blue-500/30 rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-400" />
              <h3 className="text-sm font-black text-white uppercase tracking-wider">
                Настройка Webhook (Мгновенная авто-активация)
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Чтобы после оплаты в ЮKassa подписка у пользователя активировалась сразу без ожидания, укажите этот URL вебхука в личном кабинете ЮKassa:
            </p>

            <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="space-y-0.5 overflow-hidden">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Webhook URL для ЮKassa:</span>
                <div className="font-mono text-xs text-blue-300 break-all select-all">
                  {typeof window !== 'undefined' ? `${window.location.origin}/api/yookassa/webhook` : '/api/yookassa/webhook'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    navigator.clipboard.writeText(`${window.location.origin}/api/yookassa/webhook`);
                    setCopiedWebhook(true);
                    setTimeout(() => setCopiedWebhook(false), 2000);
                    showNotice('Ссылка Webhook скопирована в буфер обмена!');
                  }
                }}
                className="px-3 py-1.5 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/40 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shrink-0"
              >
                {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedWebhook ? 'Скопировано!' : 'Копировать'}</span>
              </button>
            </div>

            <div className="text-xs text-slate-300 space-y-2 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80">
              <div className="font-bold text-white mb-1">Пошаговая инструкция для подключения:</div>
              <ol className="list-decimal list-inside space-y-1 text-slate-300">
                <li>Перейдите в <a href="https://yookassa.ru/my" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">Личный кабинет ЮKassa</a> → <strong>Интеграция</strong> → <strong>HTTP-уведомления</strong></li>
                <li>Вставьте скопированный выше Webhook URL в поле «URL для уведомлений»</li>
                <li>Выберите события: <strong>payment.succeeded</strong> (успешная оплата) и <strong>payment.canceled</strong> (отмена)</li>
                <li>Нажмите <strong>«Сохранить»</strong> в ЮKassa</li>
              </ol>
            </div>
          </div>

          {/* Recurring Auto-Payments Engine Monitor */}
          <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-indigo-400" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  Ежемесячные рекуррентные автоплатежи
                </h3>
              </div>
              <button
                type="button"
                disabled={isCheckingRecurring}
                onClick={handleTriggerRecurringCheck}
                className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-md shadow-indigo-500/20 disabled:opacity-50 self-start sm:self-auto"
              >
                {isCheckingRecurring ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                <span>Запустить проверку автопродлений сейчас</span>
              </button>
            </div>

            <div className="text-xs text-slate-300 space-y-2 leading-relaxed">
              <p>
                🔄 <strong>Как работает автопродление:</strong> При первой успешной оплате онлайн через ЮKassa, платёжный шлюз сохраняет токен метода оплаты (<code className="bg-slate-950 px-1.5 py-0.5 rounded text-indigo-300 font-mono">payment_method_id</code>). Фоновый процесс сервера проверяет пользователей каждые 30 минут и автоматически продлевает подписку за 12 часов до окончания срока.
              </p>
              <p>
                🔔 Пользователь и администраторы получают моментальное уведомление в Telegram об успешном или неудавшемся автосписании. В случае 3 неудачных попыток автопродление автоматически отключается во избежание блокировок.
              </p>
            </div>

            {recurringCheckResult && (
              <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-1.5 animate-fadeIn">
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400" />
                  <span>Результат последней проверки:</span>
                </div>
                <div className="text-xs text-slate-300 grid grid-cols-3 gap-2 pt-1 font-mono">
                  <div className="bg-slate-900 p-2 rounded-lg text-center">
                    <div className="text-[10px] text-slate-400 uppercase">Кандидатов</div>
                    <div className="text-sm font-bold text-white">{recurringCheckResult.processed ?? 0}</div>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-lg text-center">
                    <div className="text-[10px] text-slate-400 uppercase">Успешно продлено</div>
                    <div className="text-sm font-bold text-emerald-400">{recurringCheckResult.succeeded ?? 0}</div>
                  </div>
                  <div className="bg-slate-900 p-2 rounded-lg text-center">
                    <div className="text-[10px] text-slate-400 uppercase">Ошибок списания</div>
                    <div className="text-sm font-bold text-rose-400">{recurringCheckResult.failed ?? 0}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* TAB 3: USER SUBSCRIPTION MANAGEMENT & ONLINE TRACKER */}
      {activeTab === 'users' && (() => {
        const filtered = subscriptions.filter((sub) => {
          if (!sub || !sub.userId) return false;
          if (onlyOnlineFilter && !sub.isOnline) return false;
          if (subFilterActivity === 'dau' && !sub.isOnline && !sub.isDau) return false;
          if (subFilterActivity === 'wau' && !sub.isOnline && !sub.isWau) return false;
          if (subFilterActivity === 'mau' && !sub.isOnline && !sub.isMau) return false;
          if (subFilterPlatform === 'telegram' && !(sub.userId.startsWith('tg-') || sub.platform === 'telegram')) return false;
          if (subFilterPlatform === 'web' && (sub.userId.startsWith('tg-') || sub.platform === 'telegram')) return false;
          if (subFilterInstall === 'installed' && !sub.isInstalled && !sub.isStandalone) return false;
          if (subFilterInstall === 'browser' && (sub.isInstalled || sub.isStandalone)) return false;
          if (subFilterPlan !== 'all' && sub.plan !== subFilterPlan) return false;
          if (subFilterStatus !== 'all' && sub.status !== subFilterStatus) return false;
          if (subSearchQuery.trim()) {
            const q = subSearchQuery.toLowerCase();
            const matchId = sub.userId.toLowerCase().includes(q);
            const matchUser = (sub.username || '').toLowerCase().includes(q);
            const matchFirst = (sub.firstName || '').toLowerCase().includes(q);
            const matchEmail = (sub.email || '').toLowerCase().includes(q);
            const matchMethod = (sub.paymentMethod || '').toLowerCase().includes(q);
            const matchTrans = (sub.transactionId || '').toLowerCase().includes(q);
            const matchDevice = (sub.deviceInfo || '').toLowerCase().includes(q);
            return matchId || matchUser || matchFirst || matchEmail || matchMethod || matchTrans || matchDevice;
          }
          return true;
        });

        const hasLoadedSubs = subscriptions.length > 0;
        const totalProfilesCount = hasLoadedSubs ? subscriptions.length : usersStats.totalCount;
        const onlineCount = usersStats.onlineCount || 1;
        const dauCount = hasLoadedSubs
          ? subscriptions.filter((s) => s.isOnline || s.isDau).length
          : (usersStats.dau || usersStats.breakdown?.dau || onlineCount);
        const wauCount = hasLoadedSubs
          ? subscriptions.filter((s) => s.isOnline || s.isWau).length
          : (usersStats.wau || usersStats.breakdown?.wau || dauCount);
        const mauCount = hasLoadedSubs
          ? subscriptions.filter((s) => s.isOnline || s.isMau).length
          : (usersStats.mau || usersStats.breakdown?.mau || wauCount);
        const stickyFactor = mauCount > 0 ? Math.round((dauCount / mauCount) * 100) : (dauCount > 0 ? 100 : 0);
        const newToday = usersStats.newToday || usersStats.breakdown?.newToday || 0;
        const newThisWeek = usersStats.newThisWeek || usersStats.breakdown?.newThisWeek || 0;

        const installedTotal = hasLoadedSubs
          ? subscriptions.filter((s) => s.isInstalled || s.isStandalone).length
          : (usersStats.installedCount || usersStats.breakdown?.installed || 0);
        const proCount = hasLoadedSubs
          ? subscriptions.filter((s) => s.plan === 'pro' && s.status !== 'expired').length
          : usersStats.breakdown.pro;
        const vipCount = hasLoadedSubs
          ? subscriptions.filter((s) => s.plan && s.plan.startsWith('vip') && s.status !== 'expired').length
          : usersStats.breakdown.vip;
        const paidTotal = proCount + vipCount;
        const freeCount = hasLoadedSubs
          ? subscriptions.filter((s) => !s.plan || s.plan === 'free' || s.status === 'expired').length
          : usersStats.breakdown.free;
        const tgCount = hasLoadedSubs
          ? subscriptions.filter((s) => s.platform === 'telegram' || s.userId.startsWith('tg-')).length
          : usersStats.breakdown.telegram;
        const webCount = hasLoadedSubs
          ? subscriptions.filter((s) => s.platform !== 'telegram' && !s.userId.startsWith('tg-')).length
          : usersStats.breakdown.web;

        return (
        <div className="space-y-6 max-w-5xl mx-auto">
          {/* Header row */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Users className="w-6 h-6 text-indigo-400" />
                <h2 className="text-xl font-black text-white">
                  {language === 'ru' ? 'Реестр подписчиков и пользователей' : 'Subscribers & User Registry'}
                </h2>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {language === 'ru' 
                  ? 'Счётчик онлайн-сессий в реальном времени, статистика установок PWA/APK, регистрации и выгрузка в Excel'
                  : 'Real-time online presence monitoring, PWA/APK installs, total registered users, and Excel export'}
              </p>
            </div>
            
            <div className="flex flex-wrap items-center gap-2">
              {/* Excel Export Button with Dropdown */}
              <div className="relative">
                <button
                  id="admin-export-subscribers-btn"
                  type="button"
                  onClick={() => setShowExportDropdown(!showExportDropdown)}
                  disabled={isExportingExcel || subscriptions.length === 0}
                  className="px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-black transition flex items-center gap-2 shadow-lg shadow-emerald-950/40 active:scale-95 disabled:opacity-50 border border-emerald-400/30"
                  title={language === 'ru' ? 'Выгрузить список подписчиков в Excel (.xlsx)' : 'Export subscribers to Excel'}
                >
                  <FileSpreadsheet className={`w-4 h-4 text-emerald-100 ${isExportingExcel ? 'animate-bounce' : ''}`} />
                  <span>{language === 'ru' ? 'Выгрузить в Excel' : 'Export to Excel'}</span>
                  <ChevronDown className={`w-3.5 h-3.5 text-emerald-200 transition-transform ${showExportDropdown ? 'rotate-180' : ''}`} />
                </button>

                {showExportDropdown && (
                  <div className="absolute right-0 mt-2 w-80 bg-slate-900 border border-slate-700 rounded-2xl p-2 shadow-2xl z-50 space-y-1 animate-fadeIn">
                    <div className="px-3 py-2 border-b border-slate-800 text-[11px] font-black text-slate-300 uppercase tracking-wider flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                        {language === 'ru' ? 'Формат выгрузки' : 'Export Format'}
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono">.xlsx / .csv</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleExportExcelAction('all')}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-800 transition flex items-start gap-2.5 text-xs text-slate-200 hover:text-white group"
                    >
                      <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 group-hover:bg-emerald-500/30 shrink-0 mt-0.5">
                        <FileSpreadsheet className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <span>{language === 'ru' ? 'Полный реестр (.xlsx)' : 'Full Registry (.xlsx)'}</span>
                          <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                            {subscriptions.length}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {language === 'ru' ? 'Все пользователи + вкладка «Платные» + лист аналитики' : 'All users + paid sheet + summary stats'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExportExcelAction('paid_only')}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-800 transition flex items-start gap-2.5 text-xs text-slate-200 hover:text-white group"
                    >
                      <div className="p-1.5 rounded-lg bg-purple-500/20 text-purple-300 group-hover:bg-purple-500/30 shrink-0 mt-0.5">
                        <Crown className="w-4 h-4 text-amber-400" />
                      </div>
                      <div>
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <span>{language === 'ru' ? 'Только платные подписчики' : 'Paid Subscribers Only'}</span>
                          <span className="px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300 text-[10px] font-bold">
                            {paidTotal}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {language === 'ru' ? 'Только активные тарифы PRO, VIP, VIP 1 ₽' : 'Only active PRO and VIP plans'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExportExcelAction('filtered', filtered)}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-800 transition flex items-start gap-2.5 text-xs text-slate-200 hover:text-white group"
                    >
                      <div className="p-1.5 rounded-lg bg-sky-500/20 text-sky-300 group-hover:bg-sky-500/30 shrink-0 mt-0.5">
                        <Filter className="w-4 h-4 text-sky-400" />
                      </div>
                      <div>
                        <div className="font-bold text-white flex items-center gap-1.5">
                          <span>{language === 'ru' ? 'Текущая выборка с фильтрами' : 'Current Filtered View'}</span>
                          <span className="px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                            {filtered.length}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          {language === 'ru' ? 'Строки, соответствующие поиску и выбранным фильтрам' : 'Matching search & applied filters'}
                        </p>
                      </div>
                    </button>

                    <div className="pt-1 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleExportCsvAction(filtered)}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-800 transition flex items-center justify-between text-xs text-slate-300 hover:text-white"
                      >
                        <span className="flex items-center gap-2">
                          <FileDown className="w-3.5 h-3.5 text-slate-400" />
                          <span>{language === 'ru' ? 'Экспорт в CSV (UTF-8)' : 'Export as CSV (UTF-8)'}</span>
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono">.csv</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleSyncCloudRegistry}
                disabled={isSyncingCloudRegistry}
                className="px-3.5 py-2 bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 hover:text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-50"
                title="Принудительно синхронизировать реестр участников с постоянной облачной базой Google Cloud Firestore"
              >
                <Database className={`w-3.5 h-3.5 text-indigo-400 ${isSyncingCloudRegistry ? 'animate-pulse' : ''}`} />
                <span>
                  {isSyncingCloudRegistry
                    ? (language === 'ru' ? 'Синхронизация...' : 'Syncing...')
                    : (language === 'ru' ? `Облако Firestore (${cloudRegistryStatus?.cloudParticipantsCount || totalProfilesCount})` : 'Cloud Firestore')}
                </span>
              </button>

              <button
                type="button"
                onClick={fetchSubscriptions}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm active:scale-95"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-indigo-400 ${isLoadingSubscriptions ? 'animate-spin' : ''}`} />
                <span>{language === 'ru' ? 'Обновить' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* Cloud Firestore Persistence Status Banner */}
          <div className="bg-slate-900/90 border border-indigo-500/30 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span className="text-slate-200 font-semibold">
                Постоянная облачная база <strong className="text-indigo-300">Google Cloud Firestore</strong> активна:
              </span>
              <span className="text-slate-400">
                участники из RuStore TWA, PWA, Web и Telegram сохраняются в облаке и не сбрасываются при обновлениях сервера.
              </span>
            </div>
            {cloudRegistryStatus?.lastCloudSyncAt && (
              <span className="text-[11px] text-emerald-400 font-mono shrink-0">
                Синхр.: {new Date(cloudRegistryStatus.lastCloudSyncAt).toLocaleTimeString('ru-RU')}
              </span>
            )}
          </div>

          {/* Real-time Users, Online & Installs Counters Bento Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            {/* Card 1: Online Users */}
            <div className="bg-[#0d161d] border border-emerald-500/30 rounded-2xl p-4 relative overflow-hidden shadow-lg shadow-emerald-950/20 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  {language === 'ru' ? 'Онлайн сейчас' : 'Online Now'}
                </span>
                <Radio className="w-4 h-4 text-emerald-400" />
              </div>

              <div className="my-2">
                <div className="text-3xl font-black text-white tracking-tight flex items-baseline gap-1.5">
                  <span>{onlineCount}</span>
                  <span className="text-xs font-normal text-emerald-400">
                    {language === 'ru' ? 'чел.' : 'users'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400">
                  {language === 'ru' ? 'Активны за 2 мин' : 'Active in 2 min'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOnlyOnlineFilter(!onlyOnlineFilter)}
                className={`w-full mt-1 py-1 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition border flex items-center justify-center gap-1 ${
                  onlyOnlineFilter
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black shadow-sm shadow-emerald-500/30'
                    : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                }`}
              >
                <Activity className="w-3 h-3" />
                <span>{onlyOnlineFilter ? (language === 'ru' ? 'Только онлайн' : 'Filtering Online') : (language === 'ru' ? 'Показать онлайн' : 'Filter Online')}</span>
              </button>
            </div>

            {/* Card 2: DAU (Daily Active Users) */}
            <div className="bg-[#0d161d] border border-lime-500/30 rounded-2xl p-4 relative overflow-hidden shadow-lg shadow-lime-950/20 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-lime-400 flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-lime-400" />
                  {language === 'ru' ? 'DAU (Сутки)' : 'DAU (24h)'}
                </span>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-lime-500/20 text-lime-300 border border-lime-500/30">
                  {stickyFactor}% Sticky
                </span>
              </div>

              <div className="my-2">
                <div className="text-3xl font-black text-white tracking-tight flex items-baseline gap-1.5">
                  <span>{dauCount}</span>
                  <span className="text-xs font-normal text-lime-400">
                    {language === 'ru' ? 'чел.' : 'active'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400">
                  {language === 'ru' ? 'Активны за 24 часа' : 'Active last 24h'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSubFilterActivity(subFilterActivity === 'dau' ? 'all' : 'dau')}
                className={`w-full mt-1 py-1 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition border flex items-center justify-center gap-1 ${
                  subFilterActivity === 'dau'
                    ? 'bg-lime-500 text-slate-950 border-lime-400 font-black shadow-sm shadow-lime-500/30'
                    : 'bg-lime-500/10 hover:bg-lime-500/20 text-lime-300 border-lime-500/30'
                }`}
              >
                <span>{subFilterActivity === 'dau' ? (language === 'ru' ? 'Выборка DAU' : 'Filtering DAU') : (language === 'ru' ? 'Фильтр DAU' : 'Filter DAU')}</span>
              </button>
            </div>

            {/* Card 3: WAU & MAU */}
            <div className="bg-[#0d161d] border border-cyan-500/30 rounded-2xl p-4 relative overflow-hidden shadow-lg shadow-cyan-950/20 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-cyan-400">
                  {language === 'ru' ? 'WAU / MAU' : 'WAU / MAU'}
                </span>
                <Calendar className="w-3.5 h-3.5 text-cyan-400" />
              </div>

              <div className="my-2">
                <div className="text-2xl font-black text-white tracking-tight flex items-baseline justify-between">
                  <div>
                    <span className="text-xs text-slate-400 block font-normal">WAU (7д)</span>
                    <span>{wauCount}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-400 block font-normal">MAU (30д)</span>
                    <span className="text-cyan-300">{mauCount}</span>
                  </div>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  {language === 'ru' ? 'Недельная и месячная база' : 'Weekly & monthly active'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSubFilterActivity(subFilterActivity === 'wau' ? 'all' : 'wau')}
                className={`w-full mt-1 py-1 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition border flex items-center justify-center gap-1 ${
                  subFilterActivity === 'wau'
                    ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-black shadow-sm shadow-cyan-500/30'
                    : 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                }`}
              >
                <span>{subFilterActivity === 'wau' ? (language === 'ru' ? 'Выборка WAU' : 'Filtering WAU') : (language === 'ru' ? 'Фильтр WAU' : 'Filter WAU')}</span>
              </button>
            </div>

            {/* Card 4: App Installs / Downloads Counter */}
            <div className="bg-[#0d161d] border border-teal-500/30 rounded-2xl p-4 relative overflow-hidden shadow-lg shadow-teal-950/20 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-teal-400 flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5" />
                  {language === 'ru' ? 'Установки' : 'Installs'}
                </span>
                <Download className="w-4 h-4 text-teal-400" />
              </div>

              <div className="my-2">
                <div className="text-3xl font-black text-white tracking-tight flex items-baseline gap-1.5">
                  <span>{installedTotal}</span>
                  <span className="text-xs font-normal text-teal-400">
                    {language === 'ru' ? 'устройств' : 'devices'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400">
                  {language === 'ru' ? 'PWA / Экран смартфона' : 'PWA / Standalone'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSubFilterInstall(subFilterInstall === 'installed' ? 'all' : 'installed')}
                className={`w-full mt-1 py-1 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition border flex items-center justify-center gap-1 ${
                  subFilterInstall === 'installed'
                    ? 'bg-teal-500 text-slate-950 border-teal-400 font-black shadow-sm shadow-teal-500/30'
                    : 'bg-teal-500/10 hover:bg-teal-500/20 text-teal-300 border-teal-500/30'
                }`}
              >
                <span>{subFilterInstall === 'installed' ? (language === 'ru' ? 'Установленные' : 'Installed') : (language === 'ru' ? 'Показать установки' : 'Show Installs')}</span>
              </button>
            </div>

            {/* Card 5: Total Registered Users & New */}
            <div className="bg-[#0d161d] border border-indigo-500/30 rounded-2xl p-4 relative overflow-hidden shadow-lg shadow-indigo-950/20 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-indigo-400">
                  {language === 'ru' ? 'Всего в базе' : 'Total Users'}
                </span>
                <Users className="w-4 h-4 text-indigo-400" />
              </div>

              <div className="my-2">
                <div className="text-3xl font-black text-white tracking-tight flex items-baseline gap-1.5">
                  <span>{totalProfilesCount}</span>
                  <span className="text-xs font-normal text-indigo-400">
                    {language === 'ru' ? 'аккаунтов' : 'accounts'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400">
                  {newToday > 0 ? (language === 'ru' ? `+${newToday} новых сегодня` : `+${newToday} new today`) : (language === 'ru' ? 'TG + Web + PWA' : 'TG + Web + PWA')}
                </p>
              </div>

              <div className="text-[10px] text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 rounded-lg py-1 px-2 font-mono text-center truncate">
                {newThisWeek > 0 ? `+${newThisWeek} за 7 дней` : 'TG + Web + PWA'}
              </div>
            </div>

            {/* Card 6: Paid Subscriptions & Platforms */}
            <div className="bg-[#0d161d] border border-purple-500/30 rounded-2xl p-4 relative overflow-hidden shadow-lg shadow-purple-950/20 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-purple-400">
                  {language === 'ru' ? 'Тарифы & Каналы' : 'Plans & Channels'}
                </span>
                <Crown className="w-4 h-4 text-purple-400" />
              </div>

              <div className="my-2">
                <div className="text-3xl font-black text-white tracking-tight flex items-baseline gap-1.5">
                  <span>{paidTotal}</span>
                  <span className="text-xs font-normal text-purple-400">
                    {language === 'ru' ? 'PRO/VIP' : 'paid'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400">
                  TG: <span className="text-sky-400 font-bold">{tgCount}</span> · Web: <span className="text-white font-bold">{webCount}</span>
                </p>
              </div>

              <div className="text-[10px] text-purple-300 bg-purple-500/10 border border-purple-500/20 rounded-lg py-1 px-2 text-center truncate">
                Free: <span className="font-bold text-white">{freeCount}</span> · PRO: <span className="font-bold text-emerald-400">{proCount}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Quick manual upgrade form (Left col / Top) */}
            <div className="bg-[#0d161d] border border-slate-800 rounded-3xl p-6 space-y-4 self-start shadow-xl lg:col-span-1">
              <h3 className="text-sm font-black text-white flex items-center gap-1.5 border-b border-slate-800 pb-3">
                <Crown className="w-4 h-4 text-amber-400" />
                <span>{language === 'ru' ? 'Выдать тариф вручную' : 'Manual Plan Assignment'}</span>
              </h3>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  {language === 'ru' ? 'ID пользователя:' : 'User ID:'}
                </label>
                <input
                  type="text"
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                  placeholder="Telegram ID или web-user"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm text-white font-mono focus:border-indigo-500"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  {language === 'ru' ? 'Нажмите на ID в списке справа для быстрого выбора' : 'Click ID in table on right to select'}
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  {language === 'ru' ? 'Выберите тариф:' : 'Select Plan:'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['free', 'pro', 'vip_1m', 'vip', 'vip_lifetime'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setManualPlanAssign(p)}
                      className={`py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider border transition ${
                        manualPlanAssign === p
                          ? 'bg-amber-500/20 border-amber-500 text-amber-300 shadow-md shadow-amber-500/5'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      {p === 'vip_1m' ? '1 ₽ → PRO (1 мес)' : p === 'vip_lifetime' ? 'VIP (Навсегда)' : p.toUpperCase()}
                    </button>
                  ))}
                </div>
                {manualPlanAssign === 'vip_1m' && (
                  <p className="text-[11px] text-purple-300 bg-purple-950/40 border border-purple-500/30 rounded-xl p-2.5 mt-2 leading-relaxed">
                    ⚡ <strong>Промо 1 ₽:</strong> Активирует пробный период на 30 дней со связкой автоперехода на тариф <strong>PRO (290 ₽/мес)</strong> через месяц.
                  </p>
                )}
              </div>

              <button
                onClick={handleManualSubscriptionUpgrade}
                className="w-full py-3 bg-gradient-to-r from-indigo-500 to-purple-500 text-white font-black rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-indigo-500/20 hover:brightness-110 active:scale-95 transition flex items-center justify-center gap-1.5"
              >
                <Zap className="w-4 h-4" />
                <span>{language === 'ru' ? 'Активировать доступ' : 'Activate Access'}</span>
              </button>
            </div>

            {/* List and search block (Right col / Bottom) */}
            <div className={`${isLight ? 'bg-white border-slate-200 text-slate-800 shadow-sm' : 'bg-[#0d161d] border-slate-800'} border rounded-3xl p-6 shadow-xl space-y-4 lg:col-span-2 transition-colors`}>
              {/* Filter controls bar */}
              <div className={`flex flex-col gap-2.5 pb-3 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <Search className={`w-3.5 h-3.5 ${isLight ? 'text-slate-400' : 'text-slate-500'} absolute left-3 top-2.5`} />
                    <input
                      type="text"
                      value={subSearchQuery}
                      onChange={(e) => setSubSearchQuery(e.target.value)}
                      placeholder={language === 'ru' ? 'Поиск по ID, username, имени, коду...' : 'Search by ID, username, name...'}
                      className={`w-full ${
                        isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white'
                          : 'bg-slate-950 border-slate-800 text-white placeholder-slate-500 focus:border-indigo-500'
                      } border rounded-xl pl-8 pr-3 py-1.5 text-xs focus:outline-none transition-colors`}
                    />
                    {subSearchQuery && (
                      <button
                        onClick={() => setSubSearchQuery('')}
                        className={`absolute right-2.5 top-2 ${isLight ? 'text-slate-400 hover:text-slate-700' : 'text-slate-500 hover:text-white'}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setOnlyOnlineFilter(!onlyOnlineFilter)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition flex items-center gap-1.5 shrink-0 border cursor-pointer ${
                      onlyOnlineFilter
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black shadow-sm shadow-emerald-500/30'
                        : isLight
                        ? 'bg-slate-50 text-emerald-700 border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50'
                        : 'bg-slate-950 text-emerald-400 border-slate-800 hover:border-emerald-500/40'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{language === 'ru' ? 'Онлайн' : 'Online'} ({usersStats.onlineCount})</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <select
                    value={subFilterActivity}
                    onChange={(e) => setSubFilterActivity(e.target.value as any)}
                    className={`${
                      isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-slate-950 border-slate-800 text-slate-300'
                    } border rounded-xl px-2.5 py-1.5 text-[11px] font-bold focus:outline-none focus:border-indigo-500 transition-colors`}
                  >
                    <option value="all">{language === 'ru' ? 'Вся активность' : 'All Activity'}</option>
                    <option value="dau">⚡ DAU (За 24ч)</option>
                    <option value="wau">📅 WAU (За 7д)</option>
                    <option value="mau">🗓️ MAU (За 30д)</option>
                  </select>

                  <select
                    value={subFilterPlatform}
                    onChange={(e) => setSubFilterPlatform(e.target.value as any)}
                    className={`${
                      isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-slate-950 border-slate-800 text-slate-300'
                    } border rounded-xl px-2.5 py-1.5 text-[11px] font-bold focus:outline-none focus:border-indigo-500 transition-colors`}
                  >
                    <option value="all">{language === 'ru' ? 'Все платформы' : 'All Platforms'}</option>
                    <option value="telegram">📱 Telegram Bot</option>
                    <option value="web">💻 Web App</option>
                  </select>

                  <select
                    value={subFilterInstall}
                    onChange={(e) => setSubFilterInstall(e.target.value as any)}
                    className={`${
                      isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-slate-950 border-slate-800 text-slate-300'
                    } border rounded-xl px-2.5 py-1.5 text-[11px] font-bold focus:outline-none focus:border-indigo-500 transition-colors`}
                  >
                    <option value="all">{language === 'ru' ? 'Все типы установки' : 'All Install Types'}</option>
                    <option value="installed">{language === 'ru' ? '📱 Установлено (PWA/APK)' : '📱 Installed App'}</option>
                    <option value="browser">{language === 'ru' ? '🌐 В браузере (Web)' : '🌐 Web Browser'}</option>
                  </select>

                  <select
                    value={subFilterPlan}
                    onChange={(e) => setSubFilterPlan(e.target.value as any)}
                    className={`${
                      isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-slate-950 border-slate-800 text-slate-300'
                    } border rounded-xl px-2.5 py-1.5 text-[11px] font-bold focus:outline-none focus:border-indigo-500 transition-colors`}
                  >
                    <option value="all">{language === 'ru' ? 'Все тарифы' : 'All Plans'}</option>
                    <option value="free">FREE</option>
                    <option value="pro">PRO</option>
                    <option value="vip_1m">PRO 1 ₽ (1m)</option>
                    <option value="vip_2w">PRO 1 ₽ (2w)</option>
                    <option value="vip">VIP 1y</option>
                    <option value="vip_lifetime">VIP Lifetime</option>
                  </select>

                  <select
                    value={subFilterStatus}
                    onChange={(e) => setSubFilterStatus(e.target.value as any)}
                    className={`${
                      isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-slate-950 border-slate-800 text-slate-300'
                    } border rounded-xl px-2.5 py-1.5 text-[11px] font-bold focus:outline-none focus:border-indigo-500 transition-colors`}
                  >
                    <option value="all">{language === 'ru' ? 'Все статусы' : 'All Statuses'}</option>
                    <option value="active">{language === 'ru' ? 'Активные' : 'Active'}</option>
                    <option value="expired">{language === 'ru' ? 'Истекшие' : 'Expired'}</option>
                    <option value="pending_approval">{language === 'ru' ? 'Ожидает' : 'Pending'}</option>
                  </select>

                  {(onlyOnlineFilter || subFilterActivity !== 'all' || subFilterPlatform !== 'all' || subFilterInstall !== 'all' || subFilterPlan !== 'all' || subFilterStatus !== 'all' || subSearchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyOnlineFilter(false);
                        setSubFilterActivity('all');
                        setSubFilterPlatform('all');
                        setSubFilterInstall('all');
                        setSubFilterPlan('all');
                        setSubFilterStatus('all');
                        setSubSearchQuery('');
                      }}
                      className={`px-2.5 py-1.5 ${
                        isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200' : 'bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border-slate-800'
                      } rounded-xl text-[11px] font-bold transition flex items-center gap-1 border cursor-pointer`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{language === 'ru' ? 'Сброс' : 'Reset'}</span>
                    </button>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'} font-bold hidden sm:inline`}>
                      {language === 'ru' ? 'Найдено:' : 'Found:'} <strong className={`${isLight ? 'text-slate-900' : 'text-white'} font-mono`}>{filtered.length}</strong> {language === 'ru' ? 'из' : 'of'} <span className={`${isLight ? 'text-slate-500' : 'text-slate-500'} font-mono`}>{subscriptions.length}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => handleExportExcelAction('filtered', filtered)}
                      disabled={filtered.length === 0}
                      className={`px-2.5 py-1.5 ${
                        isLight
                          ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border-emerald-300'
                          : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 hover:text-white border-emerald-500/40'
                      } rounded-xl text-[11px] font-bold transition flex items-center gap-1.5 border disabled:opacity-40 active:scale-95 cursor-pointer`}
                      title={language === 'ru' ? 'Скачать текущую выборку в Excel (.xlsx)' : 'Download current selection in Excel'}
                    >
                      <Download className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                      <span>Excel ({filtered.length})</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Subscriptions content list */}
              {(() => {
                if (isLoadingSubscriptions && subscriptions.length === 0) {
                  return (
                    <div className={`py-12 text-center ${isLight ? 'text-slate-500' : 'text-slate-500'} text-xs`}>
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
                      {language === 'ru' ? 'Загрузка реестра пользователей...' : 'Loading users registry...'}
                    </div>
                  );
                }

                if (filtered.length === 0) {
                  return (
                    <div className={`py-12 text-center ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/40 border-slate-800'} rounded-2xl border space-y-2`}>
                      <Users className={`w-8 h-8 ${isLight ? 'text-slate-400' : 'text-slate-600'} mx-auto`} />
                      <h4 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {language === 'ru' ? 'Пользователи не найдены' : 'No users found'}
                      </h4>
                      <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} max-w-xs mx-auto`}>
                        {language === 'ru' ? 'Попробуйте сбросить фильтр онлайн или изменить параметры поиска.' : 'Try resetting filters or search query.'}
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                    {filtered.map((item) => {
                      const isActive = item.status === 'active';
                      const isVip = item.plan === 'vip' || item.plan === 'vip_2w' || item.plan === 'vip_1m' || item.plan === 'vip_lifetime';
                      const expiresDate = new Date(item.expiresAt);
                      const isExpired = !isNaN(expiresDate.getTime()) && expiresDate.getTime() < Date.now();
                      const daysLeft = Math.ceil((expiresDate.getTime() - Date.now()) / 86400000);
                      const isTg = item.userId.startsWith('tg-');

                      return (
                        <div
                          key={item.userId}
                          className={`p-4 rounded-2xl border transition space-y-3 ${
                            isLight
                              ? 'bg-white hover:bg-slate-50/90 text-slate-800 shadow-sm'
                              : 'bg-slate-900/50 hover:bg-slate-900 text-slate-100'
                          } ${
                            item.isOnline
                              ? isLight
                                ? 'border-emerald-400/80 shadow-md shadow-emerald-500/10'
                                : 'border-emerald-500/40 shadow-sm shadow-emerald-500/5'
                              : isExpired || item.status === 'expired'
                              ? isLight
                                ? 'border-slate-200 opacity-75 bg-slate-50/50'
                                : 'border-slate-800 opacity-75'
                              : isVip
                              ? isLight
                                ? 'border-purple-300 shadow-sm shadow-purple-500/5'
                                : 'border-purple-500/20'
                              : isLight
                              ? 'border-emerald-300'
                              : 'border-emerald-500/20'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                            {/* User details */}
                            <div className="flex items-center gap-2.5">
                              <div className={`w-9 h-9 rounded-2xl border flex flex-col items-center justify-center font-mono text-[10px] font-black shrink-0 ${
                                isTg 
                                  ? isLight
                                    ? 'bg-sky-100 border-sky-300 text-sky-700 shadow-sm'
                                    : 'bg-sky-500/10 border-sky-500/30 text-sky-300' 
                                  : isLight
                                    ? 'bg-indigo-100 border-indigo-300 text-indigo-700 shadow-sm'
                                    : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300'
                              }`}>
                                {isTg ? <Smartphone className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setTargetUserId(item.userId)}
                                    className={`text-xs font-mono font-black ${
                                      isLight ? 'text-slate-900 hover:text-indigo-600' : 'text-white hover:text-indigo-400'
                                    } text-left block focus:outline-none transition-colors cursor-pointer`}
                                    title={language === 'ru' ? 'Кликните для копирования ID в форму' : 'Click to copy ID to form'}
                                  >
                                    {item.userId}
                                  </button>
                                  {/* Online / DAU / WAU status indicator */}
                                  {item.isOnline ? (
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border flex items-center gap-1 ${
                                      isLight
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300 shadow-sm'
                                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                    }`}>
                                      <span className={`w-1.5 h-1.5 rounded-full ${isLight ? 'bg-emerald-600' : 'bg-emerald-400'} animate-ping`} />
                                      <span>{language === 'ru' ? 'В СЕТИ' : 'ONLINE'}</span>
                                    </span>
                                  ) : item.isDau ? (
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                                      isLight
                                        ? 'bg-lime-100 text-lime-800 border-lime-300'
                                        : 'bg-lime-500/20 text-lime-300 border-lime-500/30'
                                    }`}>
                                      <Zap className="w-2.5 h-2.5 text-lime-400" />
                                      <span>DAU • {language === 'ru' ? 'Сегодня' : 'Today'}</span>
                                    </span>
                                  ) : item.isWau ? (
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                                      isLight
                                        ? 'bg-sky-100 text-sky-800 border-sky-300'
                                        : 'bg-sky-500/20 text-sky-300 border-sky-500/30'
                                    }`}>
                                      <span>WAU • {language === 'ru' ? '7 дней' : '7 days'}</span>
                                    </span>
                                  ) : (
                                    <span className={`text-[10px] font-medium ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>
                                      {language === 'ru' ? 'Был(а) в сети:' : 'Last seen:'} {formatLastSeen(item.lastSeenAgoSec, item.lastSeenIso)}
                                    </span>
                                  )}
                                </div>
                                <span className={`text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'} flex flex-wrap items-center gap-1.5 mt-0.5`}>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenUserProfile(item)}
                                    className={`font-bold transition flex items-center gap-1 cursor-pointer hover:underline ${
                                      isLight ? 'text-slate-900 hover:text-indigo-600' : 'text-white hover:text-indigo-400'
                                    }`}
                                    title={language === 'ru' ? 'Открыть профиль пользователя' : 'Open member profile'}
                                  >
                                    <User className={`w-3 h-3 ${isLight ? 'text-indigo-600' : 'text-indigo-400'}`} />
                                    <span>{item.firstName || 'Пользователь'} {item.username ? `(@${item.username})` : ''}</span>
                                  </button>
                                  <span className={isLight ? 'text-slate-700 font-medium' : 'text-slate-300'}>
                                    {isTg ? '• 📱 Telegram Bot' : '• 💻 Web'}
                                  </span>
                                  {item.isInstalled || item.isStandalone ? (
                                    <span
                                      className={`px-1.5 py-0.2 rounded text-[10px] font-bold border flex items-center gap-1 ${
                                        isLight
                                          ? 'bg-teal-100 text-teal-800 border-teal-300'
                                          : 'bg-teal-500/20 text-teal-300 border-teal-500/30'
                                      }`}
                                      title={item.installSource ? `Установка: ${item.installSource}` : 'Установлено на главный экран / APK'}
                                    >
                                      <Smartphone className={`w-2.5 h-2.5 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
                                      <span>{item.installSource === 'apk' || item.installSource === 'twa_zip' ? 'APK' : 'PWA'}</span>
                                    </span>
                                  ) : (
                                    <span className={`text-[10px] ${isLight ? 'text-slate-500 font-medium' : 'text-slate-500'}`}>
                                      • Браузер
                                    </span>
                                  )}
                                  {item.actionsCount !== undefined && item.actionsCount > 0 && (
                                    <span
                                      className={`px-1.5 py-0.2 rounded text-[10px] font-bold border flex items-center gap-1 ${
                                        isLight
                                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                                          : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                      }`}
                                      title={language === 'ru' ? 'Количество выполненных полезных действий (замеры, еда, расчеты)' : 'User action count'}
                                    >
                                      <Zap className={`w-2.5 h-2.5 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
                                      <span>{item.actionsCount} {language === 'ru' ? 'действ.' : 'acts'}</span>
                                    </span>
                                  )}
                                </span>
                              </div>
                            </div>

                            {/* Plan & Status badges */}
                            <div className="flex items-center gap-1.5 self-end sm:self-auto">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                  item.plan === 'vip_lifetime'
                                    ? isLight
                                      ? 'bg-amber-100 text-amber-900 border-amber-300 font-black'
                                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                    : item.plan === 'vip'
                                    ? isLight
                                      ? 'bg-indigo-100 text-indigo-900 border-indigo-300 font-black'
                                      : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                                    : (item.plan === 'vip_1m' || item.plan === 'vip_2w')
                                    ? isLight
                                      ? 'bg-purple-100 text-purple-900 border-purple-300 font-black'
                                      : 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                                    : item.plan === 'pro'
                                    ? isLight
                                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300 font-black'
                                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                    : isLight
                                    ? 'bg-slate-100 text-slate-700 border-slate-300 font-bold'
                                    : 'bg-slate-800 text-slate-400 border-slate-700'
                                }`}
                              >
                                {item.plan === 'vip_1m' ? '1 ₽ (30д)' : item.plan.toUpperCase()}
                              </span>

                              {(item.plan === 'vip_1m' || item.rolloverTargetPlan === 'pro') && (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                                  isLight
                                    ? 'bg-purple-100 text-purple-900 border-purple-300'
                                    : 'bg-purple-950/60 text-purple-300 border-purple-500/40'
                                }`}>
                                  <Zap className={`w-3 h-3 ${isLight ? 'text-purple-700' : 'text-purple-400'}`} />
                                  <span>→ PRO 290 ₽</span>
                                </span>
                              )}

                              {item.isBlocked ? (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border flex items-center gap-1 ${
                                  isLight
                                    ? 'bg-red-100 text-red-900 border-red-300'
                                    : 'bg-red-500/20 text-red-300 border-red-500/40'
                                }`}>
                                  <Lock className="w-3 h-3" />
                                  <span>{language === 'ru' ? 'Заблокирован' : 'Blocked'}</span>
                                </span>
                              ) : isActive && !isExpired ? (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                                  isLight
                                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                                }`}>
                                  <span className={`w-1 h-1 rounded-full animate-pulse ${isLight ? 'bg-emerald-600' : 'bg-emerald-400'}`} />
                                  <span>{language === 'ru' ? `Активна (${daysLeft}д)` : `Active (${daysLeft}d)`}</span>
                                </span>
                              ) : item.status === 'pending_approval' ? (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  isLight
                                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                                    : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                }`}>
                                  {language === 'ru' ? 'Ожидает' : 'Pending'}
                                </span>
                              ) : (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  isLight
                                    ? 'bg-slate-100 text-slate-600 border-slate-300'
                                    : 'bg-slate-800 text-slate-500 border-slate-700'
                                }`}>
                                  {language === 'ru' ? 'Истекла' : 'Expired'}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Date details and payment info */}
                          <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] p-2.5 rounded-xl border font-mono ${
                            isLight
                              ? 'bg-slate-50/90 border-slate-200 text-slate-700'
                              : 'bg-slate-950/40 border-slate-900 text-slate-400'
                          }`}>
                            <div>
                              <span className={isLight ? 'text-slate-500 font-semibold' : 'text-slate-500'}>
                                {item.isInstalled || item.isStandalone || item.installedAt
                                  ? (language === 'ru' ? 'Установка:' : 'Installed:')
                                  : (language === 'ru' ? 'Старт:' : 'Start:')}
                              </span>{' '}
                              <span
                                className={
                                  item.isInstalled || item.installedAt
                                    ? isLight ? 'text-teal-700 font-bold' : 'text-teal-300 font-bold'
                                    : isLight ? 'text-slate-900 font-medium' : 'text-slate-200'
                                }
                                title={(() => {
                                  const candidateDates = [item.installedAt, item.firstSeenIso, item.activatedAt].filter(
                                    (d): d is string => Boolean(d && !isNaN(new Date(d).getTime()))
                                  );
                                  candidateDates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
                                  const effective = candidateDates[0] || item.installedAt || item.firstSeenIso || item.activatedAt;
                                  if (!effective) return '';
                                  return (item.isInstalled || item.installedAt)
                                    ? `Установлено: ${new Date(effective).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US')}`
                                    : `Первый запуск: ${new Date(effective).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US')}`;
                                })()}
                              >
                                {(() => {
                                  const candidateDates = [item.installedAt, item.firstSeenIso, item.activatedAt].filter(
                                    (d): d is string => Boolean(d && !isNaN(new Date(d).getTime()))
                                  );
                                  candidateDates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
                                  const effectiveDate = candidateDates[0] || item.installedAt || item.firstSeenIso || item.activatedAt;
                                  return effectiveDate ? new Date(effectiveDate).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US') : '—';
                                })()}
                              </span>
                            </div>
                            {item.plan !== 'free' && item.activatedAt && (() => {
                              const candidateDates = [item.installedAt, item.firstSeenIso].filter(
                                (d): d is string => Boolean(d && !isNaN(new Date(d).getTime()))
                              );
                              candidateDates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
                              const earliest = candidateDates[0];
                              return Boolean(earliest && new Date(item.activatedAt).toDateString() !== new Date(earliest).toDateString());
                            })() && (
                              <div>
                                <span className={isLight ? 'text-slate-500 font-semibold' : 'text-slate-500'}>
                                  {language === 'ru' ? 'Тариф:' : 'Plan Start:'}
                                </span>{' '}
                                <span className={isLight ? 'text-indigo-800 font-bold' : 'text-indigo-300 font-bold'}>
                                  {new Date(item.activatedAt).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US')}
                                </span>
                              </div>
                            )}
                            <div>
                              <span className={isLight ? 'text-slate-500 font-semibold' : 'text-slate-500'}>{language === 'ru' ? 'Истекает:' : 'Expires:'}</span>{' '}
                              <span className={isLight ? 'text-slate-900 font-medium' : 'text-slate-200'}>
                                {item.expiresAt ? new Date(item.expiresAt).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US') : '—'}
                              </span>
                            </div>
                            {item.paymentMethod && (
                              <div>
                                <span className={isLight ? 'text-slate-500 font-semibold' : 'text-slate-500'}>{language === 'ru' ? 'Инфо:' : 'Method:'}</span>{' '}
                                <span className={isLight ? 'text-slate-800 font-medium' : 'text-slate-300'}>{item.paymentMethod}</span>
                              </div>
                            )}
                            {item.transactionId && (
                              <div className="truncate max-w-[180px]">
                                <span className={isLight ? 'text-slate-500 font-semibold' : 'text-slate-500'}>{language === 'ru' ? 'Транз/Код:' : 'Trans/Code:'}</span>{' '}
                                <span className={isLight ? 'text-amber-800 font-bold' : 'text-amber-400 font-bold'}>{item.transactionId}</span>
                              </div>
                            )}
                            {item.email && (
                              <div className="truncate max-w-[200px]">
                                <span className={isLight ? 'text-slate-500 font-semibold' : 'text-slate-500'}>Email:</span>{' '}
                                <span className={isLight ? 'text-indigo-800 font-bold' : 'text-indigo-300 font-bold'}>{item.email}</span>
                              </div>
                            )}
                            {item.adminNote && (
                              <div className={`w-full text-[10px] mt-1 p-2 rounded-xl border flex items-start gap-1.5 font-sans ${
                                isLight ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-950/40 border-amber-500/30 text-amber-200'
                              }`}>
                                <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                <div className="space-y-0.5">
                                  <span className="font-bold text-[10px] text-amber-400 block uppercase tracking-wider">
                                    {language === 'ru' ? 'Заметка администратора:' : 'Admin Note:'}
                                  </span>
                                  <span className="italic leading-relaxed">{item.adminNote}</span>
                                </div>
                              </div>
                            )}
                            {item.editedByAdminAt && (
                              <div className="w-full text-[9px] text-slate-500 flex items-center gap-1 font-mono pt-0.5">
                                <Edit3 className="w-2.5 h-2.5 text-slate-400" />
                                <span>
                                  {language === 'ru' ? 'Изменён администратором:' : 'Edited by admin:'}{' '}
                                  {new Date(item.editedByAdminAt).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US')}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Row Actions */}
                          <div className="flex items-center justify-between gap-1.5 pt-1">
                            <span className={`text-[10px] ${isLight ? 'text-slate-600 font-semibold' : 'text-slate-500'}`}>
                              {language === 'ru' ? 'Действия суперпользователя:' : 'Admin actions:'}
                            </span>

                            <div className="flex flex-wrap items-center gap-1">
                              {item.plan === 'free' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickAssignPlan(item.userId, 'pro')}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 border cursor-pointer ${
                                      isLight
                                        ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border-emerald-300 shadow-sm'
                                        : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border-emerald-500/40'
                                    }`}
                                    title={language === 'ru' ? 'Выдать тариф PRO на 30 дней' : 'Assign PRO 30 days'}
                                  >
                                    <Zap className={`w-3 h-3 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                                    <span>+ PRO</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleQuickAssignPlan(item.userId, 'vip')}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 border cursor-pointer ${
                                      isLight
                                        ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-800 border-indigo-300 shadow-sm'
                                        : 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border-indigo-500/40'
                                    }`}
                                    title={language === 'ru' ? 'Выдать тариф VIP Годовой' : 'Assign VIP 1 year'}
                                  >
                                    <Crown className={`w-3 h-3 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
                                    <span>+ VIP</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleQuickAssignPlan(item.userId, 'vip_1m')}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 border cursor-pointer ${
                                      isLight
                                        ? 'bg-purple-100 hover:bg-purple-200 text-purple-800 border-purple-300 shadow-sm'
                                        : 'bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border-purple-500/40'
                                    }`}
                                    title={language === 'ru' ? 'Выдать тариф 1 ₽ → PRO на 30 дней' : 'Assign 1 RUB promo'}
                                  >
                                    <span>+ 1 ₽ (30д)</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleQuickAssignPlan(item.userId, 'vip_lifetime')}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 border cursor-pointer ${
                                      isLight
                                        ? 'bg-amber-100 hover:bg-amber-200 text-amber-800 border-amber-300 shadow-sm'
                                        : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40'
                                    }`}
                                    title={language === 'ru' ? 'Выдать VIP Навсегда' : 'Assign Lifetime VIP'}
                                  >
                                    <span>Навсегда</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  {(item.plan === 'vip_1m' || item.rolloverTargetPlan === 'pro') && (
                                    <button
                                      type="button"
                                      onClick={() => handleRolloverUserToPro(item.userId)}
                                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 border cursor-pointer ${
                                        isLight
                                          ? 'bg-purple-100 hover:bg-purple-200 text-purple-800 border-purple-300 shadow-sm'
                                          : 'bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border-purple-500/40'
                                      }`}
                                      title={language === 'ru' ? 'Перевести пользователя на тариф PRO (290 ₽/мес)' : 'Rollover user to PRO plan (290 RUB/mo)'}
                                    >
                                      <Zap className={`w-3 h-3 ${isLight ? 'text-purple-700' : 'text-purple-400'}`} />
                                      <span>{language === 'ru' ? 'В PRO (290 ₽)' : 'To PRO (290 ₽)'}</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleProlongSubscription(item.userId, item.plan, item.expiresAt)}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition flex items-center gap-0.5 border cursor-pointer ${
                                      isLight
                                        ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border-emerald-300 shadow-sm'
                                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
                                    }`}
                                    title={language === 'ru' ? 'Продлить текущую подписку на 30 дней' : 'Prolong subscription by 30 days'}
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>+30 {language === 'ru' ? 'дней' : 'days'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleCancelSubscriptionToFree(item.userId)}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 border cursor-pointer ${
                                      isLight
                                        ? 'bg-amber-100 hover:bg-amber-200 text-amber-800 border-amber-300 shadow-sm'
                                        : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/30'
                                    }`}
                                    title={language === 'ru' ? 'Отменить подписку и перевести пользователя на бесплатный тариф Базовый' : 'Cancel subscription to Free tier'}
                                  >
                                    <XCircle className="w-3 h-3" />
                                    <span>{language === 'ru' ? 'Отменить (FREE)' : 'To FREE'}</span>
                                  </button>
                                </>
                              )}

                              {/* Edit User Button */}
                              <button
                                type="button"
                                onClick={() => handleOpenEditUser(item)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 cursor-pointer border ${
                                  isLight
                                    ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300 shadow-sm'
                                    : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40'
                                }`}
                                title={language === 'ru' ? 'Редактировать профиль, тариф, статус и заметку' : 'Edit user, plan, and note'}
                              >
                                <Edit3 className={`w-3 h-3 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
                                <span>{language === 'ru' ? 'Редактировать' : 'Edit'}</span>
                              </button>

                              {/* Member Profile & Message button */}
                              <button
                                type="button"
                                onClick={() => handleOpenUserProfile(item)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 cursor-pointer border ${
                                  isLight
                                    ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-800 border-indigo-300 shadow-sm'
                                    : 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border-indigo-500/40'
                                }`}
                                title={language === 'ru' ? 'Открыть профиль и написать пользователю' : 'Open profile & message user'}
                              >
                                <Send className={`w-3 h-3 ${isLight ? 'text-indigo-700' : 'text-indigo-400'}`} />
                                <span>{language === 'ru' ? 'Профиль / Написать' : 'Profile / Message'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteSubscription(item.userId)}
                                className={`p-1 transition ml-1 cursor-pointer ${
                                  isLight ? 'text-slate-400 hover:text-red-600' : 'text-slate-500 hover:text-red-400'
                                }`}
                                title={language === 'ru' ? 'Полностью удалить запись из реестра' : 'Delete user record'}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
        );
      })()}

      {/* TAB 4: TELEMETRY & PURGE */}
      {activeTab === 'telemetry' && (
        <div className="space-y-6 max-w-2xl mx-auto">
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-red-400" />
            <span>Очистка устаревших тестовых данных</span>
          </h2>

          <div className="bg-[#0d161d] border border-slate-800 rounded-3xl p-6 space-y-4">
            <p className="text-xs text-slate-400">
              Нажмите кнопку ниже, чтобы принудительно отфильтровать и удалить все логи глюкометра, еды и инсулина, созданные ранее <strong>30.07.2026</strong>.
            </p>

            <button
              onClick={() => {
                onPurgeOldData();
                showNotice('Все тестовые данные до 30.07.2026 удалены!');
              }}
              className="w-full py-3 bg-red-500/20 border border-red-500/40 text-red-400 font-black rounded-xl text-xs uppercase tracking-wider hover:bg-red-500/30 active:scale-95 transition flex items-center justify-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              <span>Очистить тестовый мусор (&lt; 30.07.2026)</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: SUPPORT CHAT (ЧАТ С ПОЛЬЗОВАТЕЛЯМИ) */}
      {activeTab === 'chat' && (
        <div id="admin-support-chat-view" className="bg-[#0d161d] border border-slate-800 rounded-3xl p-6 shadow-xl animate-fadeIn space-y-6">
          {/* Quick Banner to Open Global Community User Chat & Settings */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-500/15 via-emerald-500/10 to-cyan-500/15 border border-teal-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-teal-300 font-black text-sm">
                <MessageSquare className="w-4 h-4 text-teal-400" />
                <span>Общий чат пользователей сообщества (Видят все пользователи и администраторы)</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Все сообщения в общем чате мгновенно отображаются у всех пользователей и администраторов, а звуковые и Push-уведомления доставляются на основании персональных настроек пользователей и глобальных настроек админа.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(new CustomEvent('diaba:navigate-tab', { detail: 'community_chat' }));
              }}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-black text-xs shadow-lg shrink-0 transition active:scale-95 cursor-pointer flex items-center gap-2"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Открыть Чат пользователей и настройки</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-teal-500/20 text-teal-400 border border-teal-500/30">
                <MessageSquare className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-black text-white">Чат обратной связи с пользователями</h2>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                    <Clock className="w-3 h-3" />
                    <span>Хранение: 1 месяц ({SUPPORT_MESSAGE_RETENTION_DAYS} дн.)</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-bold">
                    <span>Сообщений: {validSupportMessages.length}</span>
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Все сообщения от пользователей и от техподдержки автоматически сохраняются на сервере и в приложении в течение 1 месяца (30 дней), после чего автоматически удаляются.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
              <button
                type="button"
                onClick={handleToggleChatClickableLinks}
                disabled={isSavingChatLinksPolicy}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 border shadow-md cursor-pointer disabled:opacity-60 ${
                  chatClickableLinksEnabled
                    ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-300'
                }`}
                title={
                  chatClickableLinksEnabled
                    ? 'Выключить кликабельные гиперссылки в общем чате и в чате поддержки'
                    : 'Разрешить кликабельные гиперссылки в общем чате и в чате поддержки'
                }
              >
                <Link2 className="w-4 h-4" />
                <span>{chatClickableLinksEnabled ? 'Ссылки в чатах: ВКЛ' : 'Ссылки в чатах: ВЫКЛ'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSupportBroadcastOpen((prev) => !prev);
                  setIsConfirmingSupportBroadcast(false);
                  setSupportBroadcastResult(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 shadow-md cursor-pointer ${
                  isSupportBroadcastOpen
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300'
                }`}
              >
                <Megaphone className="w-4 h-4" />
                <span>Массовая рассылка всем</span>
              </button>
              {(sortedThreads.length > 0 || supportBroadcastMessages.length > 0) && (
                <button
                  type="button"
                  onClick={handleClearAllChat}
                  className="px-3.5 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 hover:text-red-300 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer"
                  title="Очистить все диалоги"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Очистить все диалоги</span>
                </button>
              )}
            </div>
          </div>

          {/* Mass Broadcast Composer Panel (All Users) */}
          {isSupportBroadcastOpen && (
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-500/10 via-[#091117] to-teal-500/10 border border-amber-500/35 space-y-3.5 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white flex items-center gap-2 flex-wrap">
                      <span>Массовая рассылка сообщений всем пользователям</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
                        Пользователей в базе: {Math.max(subscriptions.length, sortedThreads.length)}+
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Сообщение появится в чате «Техподдержка» у каждого пользователя приложения, а также отправится через выбранные каналы оповещения.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSupportBroadcastOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  title="Свернуть панель рассылки"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Заголовок сообщения (необязательно)
                  </label>
                  <input
                    type="text"
                    value={supportBroadcastTitle}
                    onChange={(e) => setSupportBroadcastTitle(e.target.value)}
                    placeholder="Например: Обновление DiabaAI, Новая функция или Важное объявление"
                    maxLength={120}
                    className="w-full bg-slate-950/90 border border-slate-800 focus:border-amber-400 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-300">
                      Текст сообщения для всех пользователей
                    </label>
                    <span className="text-[10px] text-slate-500 font-mono">
                      {supportBroadcastText.length} симв.
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={supportBroadcastText}
                    onChange={(e) => {
                      setSupportBroadcastText(e.target.value);
                      if (isConfirmingSupportBroadcast) setIsConfirmingSupportBroadcast(false);
                    }}
                    placeholder="Напишите текст объявления, которое получат все пользователи DiabaAI..."
                    className="w-full bg-slate-950/90 border border-slate-800 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none resize-y"
                  />
                </div>

                {/* Quick Broadcast Templates */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <span className="text-[10px] text-slate-500 font-bold shrink-0">Шаблоны:</span>
                  {[
                    {
                      title: 'Обновление DiabaAI',
                      text: 'Здравствуйте! Вышло обновление DiabaAI. Обновите страницу или перезапустите приложение, чтобы получить новые улучшения.'
                    },
                    {
                      title: 'Важное уведомление',
                      text: 'Уважаемые пользователи! Если у вас есть вопросы по работе дневника или расчёту ХЕ — напишите нам прямо в этот чат поддержки.'
                    },
                    {
                      title: 'Плановые работы',
                      text: 'Информируем о кратковременном обновлении сервера. Ваши локальные данные дневника в безопасности и доступны без интернета.'
                    }
                  ].map((tpl) => (
                    <button
                      key={tpl.title}
                      type="button"
                      onClick={() => {
                        setSupportBroadcastTitle(tpl.title);
                        setSupportBroadcastText(tpl.text);
                        setIsConfirmingSupportBroadcast(false);
                      }}
                      className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-500/50 rounded-lg text-[10px] text-slate-300 whitespace-nowrap transition cursor-pointer"
                    >
                      {tpl.title}
                    </button>
                  ))}
                </div>

                {/* Delivery Channels */}
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-300">
                  <span className="inline-flex items-center gap-1.5 text-emerald-300 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Чат «Техподдержка» (всем пользователям)</span>
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={supportBroadcastSendPush}
                      onChange={(e) => setSupportBroadcastSendPush(e.target.checked)}
                      className="rounded accent-amber-500"
                    />
                    <Bell className="w-3.5 h-3.5 text-amber-400" />
                    <span>Push-уведомления на телефоны</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={supportBroadcastSendTelegram}
                      onChange={(e) => setSupportBroadcastSendTelegram(e.target.checked)}
                      className="rounded accent-amber-500"
                    />
                    <Send className="w-3.5 h-3.5 text-sky-400" />
                    <span>Telegram-бот (привязанные пользователи)</span>
                  </label>
                </div>

                {supportBroadcastResult && (
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                      supportBroadcastResult.ok
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                        : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                    }`}
                  >
                    {supportBroadcastResult.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                    )}
                    <div className="space-y-0.5">
                      <p className="font-bold">{supportBroadcastResult.message}</p>
                      {supportBroadcastResult.stats && (
                        <p className="text-[11px] opacity-90">
                          Охват чата поддержки: все пользователи ({supportBroadcastResult.stats.totalRegisteredUsers}+) • Push доставлено: {supportBroadcastResult.stats.pushSent} из {supportBroadcastResult.stats.totalPushSubscribers} • Telegram доставлено: {supportBroadcastResult.stats.telegramSent} из {supportBroadcastResult.stats.telegramTotal}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800/80 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSelectedChatUserId(SUPPORT_BROADCAST_USER_ID)}
                    className="text-[11px] font-bold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                  >
                    История рассылок ({supportBroadcastMessages.length})
                  </button>

                  <div className="flex items-center gap-2">
                    {isConfirmingSupportBroadcast ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setIsConfirmingSupportBroadcast(false)}
                          disabled={isSendingSupportBroadcast}
                          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                        >
                          Отмена
                        </button>
                        <button
                          type="button"
                          onClick={handleSendSupportBroadcast}
                          disabled={isSendingSupportBroadcast || !supportBroadcastText.trim()}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/20 disabled:opacity-50 transition flex items-center gap-1.5 cursor-pointer"
                        >
                          <Megaphone className="w-3.5 h-3.5" />
                          <span>
                            {isSendingSupportBroadcast
                              ? 'Выполняется рассылка...'
                              : 'Подтвердить отправку всем'}
                          </span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsConfirmingSupportBroadcast(true)}
                        disabled={!supportBroadcastText.trim() || isSendingSupportBroadcast}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-teal-400 hover:brightness-110 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Отправить всем пользователям</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column: Threads list */}
            <div className="bg-[#091117] border border-slate-800 rounded-2xl p-4 h-[500px] overflow-y-auto flex flex-col">
              {/* Search input inside sidebar */}
              <div className="relative mb-3 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={chatSearchQuery}
                  onChange={(e) => setChatSearchQuery(e.target.value)}
                  placeholder="Поиск ID, имени, текста..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-7 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-teal-500 font-bold"
                />
                {chatSearchQuery && (
                  <button
                    onClick={() => setChatSearchQuery('')}
                    className="absolute right-2.5 top-2 text-slate-500 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Thread/Users scrollable list container */}
              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {(() => {
                  const filteredThreads = sortedThreads.filter((thread) => {
                    if (!chatSearchQuery.trim()) return true;
                    const q = chatSearchQuery.toLowerCase();
                    const matchId = thread.userId.toLowerCase().includes(q);
                    const matchUser = thread.username.toLowerCase().includes(q);
                    const matchEmail = (thread.userEmail || '').toLowerCase().includes(q);
                    const matchMsg = thread.messages.some(m => m.text.toLowerCase().includes(q));
                    return matchId || matchUser || matchEmail || matchMsg;
                  });

                  return (
                    <>
                      {/* Pinned Channel: Mass Broadcast to All Users */}
                      <div className="mb-3">
                        <div
                          onClick={() => {
                            setSelectedChatUserId(SUPPORT_BROADCAST_USER_ID);
                            setIsSupportBroadcastOpen(true);
                          }}
                          className={`p-3 rounded-xl border cursor-pointer transition flex items-start justify-between gap-2 ${
                            selectedChatUserId === SUPPORT_BROADCAST_USER_ID
                              ? 'bg-amber-500/20 border-amber-400/60 text-white'
                              : 'bg-amber-500/10 border-amber-500/30 text-amber-100 hover:bg-amber-500/15'
                          }`}
                        >
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-black text-xs truncate flex items-center gap-1.5 text-amber-300">
                                <Megaphone className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span className="truncate">Всем пользователям</span>
                              </span>
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 font-bold border border-amber-500/35 shrink-0">
                                {supportBroadcastMessages.length}
                              </span>
                            </div>
                            <p className="text-[11px] text-amber-100/80 truncate">
                              {supportBroadcastMessages.length > 0
                                ? supportBroadcastMessages[supportBroadcastMessages.length - 1].text
                                : 'Нажмите, чтобы отправить рассылку всем'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Section: All Users and Chats */}
                      <div className="space-y-1.5">
                        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 px-1 flex items-center justify-between">
                          <span>Пользователи и чаты ({filteredThreads.length})</span>
                          <span className="text-[9px] text-teal-400">Выберите для ответа</span>
                        </h3>
                        {filteredThreads.length === 0 ? (
                          <div className="text-center py-6 text-slate-500 text-xs">
                            {chatSearchQuery ? 'Пользователей или диалогов не найдено' : 'Нет доступных пользователей.'}
                          </div>
                        ) : (
                          filteredThreads.map((thread) => {
                            const isSelected = selectedChatUserId === thread.userId;
                            const lastMsg = thread.messages[thread.messages.length - 1];
                            const hasMessages = thread.messages.length > 0;
                            return (
                              <div
                                key={thread.userId}
                                onClick={() => {
                                  handleSelectThread(thread.userId);
                                  setChatSearchQuery('');
                                }}
                                className={`group p-3 rounded-xl border cursor-pointer transition flex items-start justify-between gap-2 relative ${
                                  isSelected
                                    ? 'bg-teal-500/15 border-teal-500/40 text-white'
                                    : 'bg-slate-900/60 border-slate-800/80 text-slate-300 hover:bg-slate-800/50'
                                }`}
                              >
                                <div className="space-y-1 min-w-0 flex-1">
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-xs truncate flex items-center gap-1.5">
                                      <User className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                                      <span className="truncate">{thread.username}</span>
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      {thread.planName && (
                                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-bold border border-amber-500/30">
                                          {thread.planName}
                                        </span>
                                      )}
                                      {thread.hasUnread && (
                                        <span className="w-2 h-2 rounded-full bg-teal-400 animate-pulse shrink-0" />
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                                    <span className="font-mono truncate">{thread.userId}</span>
                                    {thread.userEmail && <span className="truncate ml-1">{thread.userEmail}</span>}
                                  </div>
                                  <p className={`text-[11px] truncate ${hasMessages ? 'text-slate-300 font-medium' : 'text-slate-500 italic'}`}>
                                    {lastMsg ? lastMsg.text : 'Нет сообщений — нажмите, чтобы написать'}
                                  </p>
                                </div>
                                <div className="flex flex-col items-end gap-1.5 shrink-0">
                                  <span className="text-[9px] text-slate-500">
                                    {lastMsg
                                      ? `${new Date(lastMsg.timestamp).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })} ${new Date(lastMsg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                      : ''}
                                  </span>
                                  {lastMsg && (
                                    <span className="text-[9px] text-emerald-400/80 font-semibold" title="Оставшийся срок хранения сообщения (из 30 дней)">
                                      ⏳ {getSupportMessageRemainingDays(lastMsg)} дн.
                                    </span>
                                  )}
                                  {hasMessages && (
                                    <button
                                      type="button"
                                      onClick={(e) => handleDeleteThread(thread.userId, e)}
                                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded transition"
                                      title="Удалить диалог"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Section 3: Start blank chat with arbitrary search query as custom ID */}
                      {chatSearchQuery.trim() && (
                        <div className="pt-3 border-t border-slate-800/80 mt-3">
                          <button
                            type="button"
                            onClick={() => {
                              const cleanId = chatSearchQuery.trim();
                              setSelectedChatUserId(cleanId);
                              setChatSearchQuery('');
                            }}
                            className="w-full p-2.5 bg-slate-950 border border-slate-800 hover:border-teal-500/30 rounded-xl text-[11px] font-black text-slate-300 hover:text-white transition flex items-center justify-center gap-1.5 shadow-lg"
                          >
                            <Plus className="w-3.5 h-3.5 text-teal-400" />
                            <span>Чат с произвольным ID:</span>
                            <span className="text-teal-300 font-mono text-[10px] truncate max-w-[100px]">{chatSearchQuery}</span>
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Right Column: Active Conversation */}
            <div className="lg:col-span-2 bg-[#091117] border border-slate-800 rounded-2xl p-4 flex flex-col h-[500px]">
              {!selectedChatUserId ? (
                <div className="my-auto text-center space-y-2 py-12">
                  <MessageSquare className="w-10 h-10 text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-300">Выберите диалог слева</p>
                  <p className="text-xs text-slate-500">Нажмите на пользователя, чтобы прочитать историю сообщений и ответить.</p>
                </div>
              ) : selectedChatUserId === SUPPORT_BROADCAST_USER_ID ? (
                <>
                  {/* Broadcast Channel Header */}
                  <div className="border-b border-slate-800 pb-3 mb-3 flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-amber-300 flex items-center gap-2">
                        <Megaphone className="w-4 h-4 text-amber-400" />
                        <span>Массовая рассылка (Всем пользователям)</span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Эти сообщения автоматически видны в чате «Техподдержка» у всех пользователей приложения ({supportBroadcastMessages.length} активн.)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsSupportBroadcastOpen(true)}
                      className="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Новая рассылка</span>
                    </button>
                  </div>

                  {/* Broadcast History List */}
                  <div className="flex-1 overflow-y-auto space-y-3 p-2 flex flex-col">
                    {supportBroadcastMessages.length === 0 ? (
                      <div className="my-auto text-center space-y-3 p-6 bg-slate-950/40 rounded-2xl border border-dashed border-amber-500/30 max-w-sm mx-auto">
                        <Megaphone className="w-8 h-8 text-amber-400/70 mx-auto" />
                        <h5 className="text-xs font-black text-white uppercase tracking-wider">Рассылок пока нет</h5>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Нажмите «Массовая рассылка всем» сверху или напишите сообщение ниже, чтобы разослать его всем пользователям приложения.
                        </p>
                      </div>
                    ) : (
                      supportBroadcastMessages.map((m) => (
                        <div
                          key={m.id}
                          className="flex flex-col max-w-[92%] ml-auto items-end"
                        >
                          <div className="flex items-center gap-1.5 mb-1 px-1 flex-wrap">
                            <span className="text-[10px] font-bold text-amber-300 flex items-center gap-1">
                              <Megaphone className="w-3 h-3" />
                              <span>Всем пользователям</span>
                            </span>
                            <span className="text-[9px] text-slate-500">
                              {new Date(m.timestamp).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })}{' '}
                              {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            <span className="text-[9px] text-emerald-400/75">
                              • хранится ещё {getSupportMessageRemainingDays(m)} дн.
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteSingleSupportMessage(m.id)}
                              className="p-1 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded transition cursor-pointer"
                              title="Удалить это сообщение рассылки у всех пользователей"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="p-3.5 rounded-2xl rounded-tr-sm text-xs leading-relaxed bg-gradient-to-br from-amber-500/20 to-teal-500/10 border border-amber-500/40 text-amber-50 whitespace-pre-line break-words">
                            {m.broadcastTitle && (
                              <div className="font-black text-amber-300 mb-1">{m.broadcastTitle}</div>
                            )}
                            {renderChatMessageWithLinks(m.text, {
                              enabled: chatClickableLinksEnabled,
                              isLight: false,
                              isOnAccentBg: false
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Quick Broadcast Bar at Bottom */}
                  <form onSubmit={handleSendAdminReply} className="pt-2 border-t border-slate-800 flex items-center gap-2 mt-auto">
                    <input
                      type="text"
                      value={adminReplyText}
                      onChange={(e) => setAdminReplyText(e.target.value)}
                      placeholder="Быстрый текст для массовой рассылки всем пользователям..."
                      className="flex-1 bg-slate-900 border border-amber-500/40 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={!adminReplyText.trim()}
                      className="px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black rounded-xl text-xs hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5 shadow-md shadow-amber-500/20 shrink-0 cursor-pointer"
                    >
                      <Megaphone className="w-3.5 h-3.5" />
                      <span>Разослать всем</span>
                    </button>
                  </form>
                </>
              ) : (
                <>
                  {/* Thread Header */}
                  <div className="border-b border-slate-800 pb-3 mb-3 flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        <span>{chatThreads[selectedChatUserId]?.username || selectedChatUserId}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 font-bold border border-teal-500/30">
                          ID: {selectedChatUserId}
                        </span>
                      </h4>
                      {chatThreads[selectedChatUserId]?.userEmail && (
                        <p className="text-xs text-slate-400">{chatThreads[selectedChatUserId]?.userEmail}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteThread(selectedChatUserId, e)}
                      className="px-2.5 py-1.5 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 hover:text-red-300 rounded-lg text-xs font-semibold transition flex items-center gap-1.5"
                      title="Удалить диалог"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Удалить диалог</span>
                    </button>
                  </div>

                  {/* Messages Scroll Area */}
                  <div className="flex-1 overflow-y-auto space-y-3 p-2 flex flex-col">
                    {!chatThreads[selectedChatUserId] || chatThreads[selectedChatUserId].messages.length === 0 ? (
                      <div className="my-auto text-center space-y-3 p-6 bg-slate-950/40 rounded-2xl border border-dashed border-slate-800 max-w-sm mx-auto">
                        <MessageSquare className="w-8 h-8 text-teal-500/60 mx-auto animate-pulse" />
                        <h5 className="text-xs font-black text-white uppercase tracking-wider">Новый диалог поддержки</h5>
                        <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
                          История переписки с этим пользователем пока пуста. Напишите ему сообщение ниже, чтобы начать чат!
                        </p>
                      </div>
                    ) : (
                      (chatThreads[selectedChatUserId]?.messages || []).map((m) => {
                        const isAdmin = m.sender === 'admin';
                        return (
                          <div
                            key={m.id}
                            className={`flex flex-col max-w-[80%] ${isAdmin ? 'ml-auto items-end' : 'mr-auto items-start'}`}
                          >
                            <div className="flex items-center gap-1.5 mb-1 px-1 flex-wrap">
                              <span className="text-[10px] font-bold text-slate-400 font-sans">
                                {isAdmin ? '🛡️ Вы (Техподдержка)' : chatThreads[selectedChatUserId]?.username}
                              </span>
                              <span className="text-[9px] text-slate-500">
                                {new Date(m.timestamp).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })}{' '}
                                {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              <span className="text-[9px] text-emerald-400/75" title="Автоудаление через указанное количество дней (хранение 1 месяц)">
                                • хранится ещё {getSupportMessageRemainingDays(m)} дн.
                              </span>
                            </div>
                            <div
                              className={`p-3 rounded-2xl text-xs leading-relaxed whitespace-pre-line break-words ${
                                isAdmin
                                  ? 'bg-amber-500/15 border border-amber-500/30 text-amber-100 rounded-tr-sm'
                                  : 'bg-slate-800 border border-slate-700 text-slate-100 rounded-tl-sm'
                              }`}
                            >
                              {renderChatMessageWithLinks(m.text, {
                                enabled: chatClickableLinksEnabled,
                                isLight: false,
                                isOnAccentBg: false
                              })}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Quick Reply Chips */}
                  <div className="pt-2 flex items-center gap-1.5 overflow-x-auto pb-1">
                    <span className="text-[10px] text-slate-500 font-bold shrink-0">Шаблоны:</span>
                    {[
                      'Здравствуйте! Доступ PRO активирован.',
                      'Ваш платеж проверен и подтвержден.',
                      'Для расчета дозы: (ХЕ * К1) + (СК - Цель) / КЧ.',
                      'Спасибо за отзыв! Приятного пользования DiabaAI.'
                    ].map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() => setAdminReplyText(tpl)}
                        className="px-2.5 py-1 bg-slate-800/80 hover:bg-slate-800 border border-slate-700/70 hover:border-teal-500/50 rounded-lg text-[10px] text-slate-300 whitespace-nowrap transition"
                      >
                        {tpl}
                      </button>
                    ))}
                  </div>

                  {/* Reply Form */}
                  <form onSubmit={handleSendAdminReply} className="pt-2 border-t border-slate-800 flex items-center gap-2 mt-auto">
                    <input
                      ref={replyInputRef}
                      type="text"
                      value={adminReplyText}
                      onChange={(e) => setAdminReplyText(e.target.value)}
                      placeholder="Напишите ответ пользователю..."
                      className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-teal-500"
                    />
                    <button
                      type="submit"
                      disabled={!adminReplyText.trim()}
                      className="px-4 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 font-bold rounded-xl text-xs hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition flex items-center gap-1.5 shadow-md shadow-teal-500/20 shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Ответить</span>
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: ADMINISTRATORS MANAGEMENT */}
      {activeTab === 'admins' && (
        <div className="space-y-6 max-w-4xl mx-auto animate-fadeIn">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#0d161d] border border-slate-800 rounded-3xl p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  <span>Назначение администраторов</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">
                    {adminEmailsList.length} аккаунтов
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Управляйте доступом к административной панели по электронной почте
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={fetchAdminList}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 self-start sm:self-auto"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
              <span>Обновить список</span>
            </button>
          </div>

          {/* Feature Access Switch: Glucose Dynamics & XE Modeling */}
          <div className="bg-[#0d161d] border border-amber-500/40 rounded-3xl p-5 sm:p-6 shadow-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className={`p-3 rounded-2xl border ${
                  foodDynamicsAdminOnly
                    ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                    : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                }`}>
                  {foodDynamicsAdminOnly ? <Lock className="w-6 h-6" /> : <Globe className="w-6 h-6" />}
                </div>
                <div>
                  <h3 className="text-base font-black text-white flex items-center gap-2 flex-wrap">
                    <span>Ограничение видимости: «Прогноз динамики сахара во времени»</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                      foodDynamicsAdminOnly
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    }`}>
                      {foodDynamicsAdminOnly ? '🔒 Только для администратора' : '🌐 Видно всем'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {foodDynamicsAdminOnly
                      ? 'Включатель ВКЛ: данный блок в Калькуляторе ХЕ скрыт от обычных пользователей и доступен только авторизованным администраторам.'
                      : 'Включатель ВЫКЛ: блок моделирования динамики сахара доступен для просмотра всем пользователям приложения.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => handleToggleFoodDynamicsAdminOnly(!foodDynamicsAdminOnly)}
                  disabled={isSavingFoodDynamicsSetting}
                  className={`relative inline-flex h-8 w-16 shrink-0 cursor-pointer rounded-full border-2 transition-colors duration-200 ease-in-out focus:outline-hidden ${
                    foodDynamicsAdminOnly ? 'bg-amber-500 border-amber-400' : 'bg-slate-700 border-slate-600'
                  }`}
                  title={foodDynamicsAdminOnly ? 'Выключить: сделать блок доступным всем' : 'Включить: ограничить просмотр только для администратора'}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out flex items-center justify-center ${
                      foodDynamicsAdminOnly ? 'translate-x-8 text-amber-600' : 'translate-x-0 text-slate-500'
                    }`}
                  >
                    {foodDynamicsAdminOnly ? <Lock className="w-4 h-4 stroke-[2.5]" /> : <Globe className="w-4 h-4 stroke-[2.5]" />}
                  </span>
                </button>
                <span className="text-xs font-bold text-slate-200 min-w-[76px]">
                  {foodDynamicsAdminOnly ? 'ВКЛЮЧЕНО' : 'ВЫКЛЮЧЕНО'}
                </span>
              </div>
            </div>
          </div>

          {/* Action Banners */}
          {adminActionNotice && (
            <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-xs font-bold text-emerald-300 flex items-center justify-between gap-2 shadow-lg animate-fadeIn">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{adminActionNotice}</span>
              </div>
              <button type="button" onClick={() => setAdminActionNotice(null)} className="text-emerald-400 hover:text-emerald-200">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {adminActionError && (
            <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-xs font-bold text-rose-300 flex items-center justify-between gap-2 shadow-lg animate-fadeIn">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{adminActionError}</span>
              </div>
              <button type="button" onClick={() => setAdminActionError(null)} className="text-rose-400 hover:text-rose-200">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Add Admin Form */}
          <div className="bg-[#0d161d] border border-amber-500/30 rounded-3xl p-6 shadow-xl space-y-4">
            <h3 className="text-sm font-black text-white flex items-center gap-2 border-b border-slate-800 pb-3">
              <UserPlus className="w-4 h-4 text-amber-400" />
              <span>Назначить нового администратора по Email</span>
            </h3>

            <form onSubmit={handleAddAdmin} className="space-y-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative flex-1">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    value={newAdminEmailInput}
                    onChange={(e) => setNewAdminEmailInput(e.target.value)}
                    placeholder="Введите email администратора (например: admin@gmail.com)"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isAddingAdmin || !newAdminEmailInput.trim()}
                  className="px-6 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-amber-500/20 hover:brightness-110 active:scale-95 transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 shrink-0"
                >
                  {isAddingAdmin ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Назначение...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Назначить админом</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-[11px] text-slate-400">
                💡 Указанный почтовый адрес сможет входить в систему администрирования с установленным паролем.
              </p>
            </form>
          </div>

          {/* List of Current Admins */}
          <div className="bg-[#0d161d] border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
            <h3 className="text-sm font-black text-white flex items-center gap-2 border-b border-slate-800 pb-3">
              <Users className="w-4 h-4 text-amber-400" />
              <span>Действующие администраторы приложения</span>
            </h3>

            <div className="divide-y divide-slate-800/80">
              {adminEmailsList.map((adminEmail) => {
                const isOwner = adminEmail.toLowerCase() === 'wowodoley@gmail.com';
                return (
                  <div
                    key={adminEmail}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center text-sm font-bold ${
                        isOwner
                          ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                          : 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                      }`}>
                        {adminEmail[0].toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-white font-mono">{adminEmail}</span>
                          {isOwner ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-black border border-amber-500/40 uppercase">
                              ВЛАДЕЛЕЦ (SUPER ADMIN)
                            </span>
                          ) : (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-bold border border-indigo-500/30 uppercase">
                              АДМИНИСТРАТОР
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {isOwner ? 'Главный администратор проекта' : 'Полный доступ к панели управления и подтверждению платежей'}
                        </p>
                      </div>
                    </div>

                    {!isOwner ? (
                      deletingAdminEmail === adminEmail ? (
                        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-950/40 border border-rose-500/40 rounded-xl text-xs font-bold text-rose-300">
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-rose-400" />
                          <span>Отозвание...</span>
                        </div>
                      ) : confirmingRemoveEmail === adminEmail ? (
                        <div className="flex items-center gap-2 animate-fadeIn bg-rose-950/40 border border-rose-500/40 p-2 rounded-xl">
                          <span className="text-[11px] text-rose-300 font-bold whitespace-nowrap">Отозвать права?</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveAdmin(adminEmail)}
                            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-black transition shadow-md whitespace-nowrap"
                          >
                            Да, отозвать
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingRemoveEmail(null)}
                            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-bold transition whitespace-nowrap"
                          >
                            Отмена
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmingRemoveEmail(adminEmail)}
                          className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 border border-rose-500/30 rounded-xl text-xs font-bold transition flex items-center gap-1.5 self-start sm:self-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                          <span>Отозвать права</span>
                        </button>
                      )
                    ) : (
                      <span className="text-[11px] font-bold text-slate-500 italic">
                        Бессрочные права
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB: RUSTOR & TWA APK PUBLISHING */}
      {activeTab === 'rustor' && (
        <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/60' : 'bg-[#0d161d] border-slate-800'} border rounded-3xl p-6 shadow-xl animate-fadeIn space-y-6 transition-colors`}>
          <TwaPublishView isLight={isLight} />
        </div>
      )}

      {/* Full Resolution Photo Receipt Preview Modal with Zoom & Pan */}
      <ZoomableImageViewerModal
        isOpen={!!previewPhotoUrl}
        imageUrl={previewPhotoUrl}
        title="Фото / Чек оплаты СБП"
        onClose={() => setPreviewPhotoUrl(null)}
      />

      {/* Interactive Visual Feature Preview Modal */}
      {featurePreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
          <div className="relative w-full max-w-2xl bg-[#0d161d] border border-amber-500/40 rounded-3xl p-6 shadow-2xl flex flex-col space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400">
                  <Zap className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
                    Визуальный обзор функции
                  </span>
                  <h3 className="text-lg font-black text-white mt-1">
                    {featurePreviewModal.capability ? featurePreviewModal.capability.name : featurePreviewModal.title}
                  </h3>
                </div>
              </div>

              <button
                onClick={() => setFeaturePreviewModal(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Body */}
            <div className="space-y-4">
              {featurePreviewModal.capability && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                    Категория: {featurePreviewModal.capability.categoryLabel}
                  </span>
                  <span className="text-xs px-2.5 py-1 rounded-lg bg-purple-500/20 text-purple-300 font-bold border border-purple-500/30">
                    Метка: {featurePreviewModal.capability.badge}
                  </span>
                </div>
              )}

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed bg-slate-950/60 p-3.5 rounded-2xl border border-slate-800/80">
                {featurePreviewModal.capability
                  ? featurePreviewModal.capability.description
                  : `Возможность "${featurePreviewModal.title}" обеспечивает улучшенный пользовательский опыт в приложении DiabaAI.`}
              </p>

              {/* Live Visual Simulation / Interactive Mockup Preview */}
              <div className="bg-slate-950 border border-amber-500/30 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-amber-400 border-b border-slate-850 pb-2">
                  <div className="flex items-center gap-1.5">
                    <Eye className="w-4 h-4 text-amber-400" />
                    <span>Интерактивный макет функции в интерфейсе DiabaAI</span>
                  </div>
                  <span className="text-[10px] bg-amber-500/20 px-2 py-0.5 rounded text-amber-300">Live Demo</span>
                </div>

                {/* Feature-specific mock rendering */}
                {featurePreviewModal.capability?.id === 'ai_food_scanner' && (
                  <div className="space-y-2.5 text-xs text-slate-200">
                    <div className="p-3 bg-slate-900 rounded-xl border border-emerald-500/30 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 font-bold">
                          📸 AI
                        </div>
                        <div>
                          <p className="font-bold text-white">Фото блюда: "Гречневая каша с курицей"</p>
                          <p className="text-[11px] text-emerald-400">Точность ИИ: 98.4% • Найдено 2 ингредиента</p>
                        </div>
                      </div>
                      <span className="text-amber-300 font-mono font-bold text-sm bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/30">
                        2.5 ХЕ (30г Угл)
                      </span>
                    </div>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'bolus_calculator' && (
                  <div className="p-3 bg-slate-900 rounded-xl border border-indigo-500/30 space-y-2 text-xs">
                    <div className="flex justify-between items-center text-slate-300 font-bold">
                      <span>Глюкоза: <strong className="text-amber-300">8.5 ммоль/л</strong></span>
                      <span>Еда: <strong className="text-amber-300">4.2 ХЕ</strong></span>
                      <span>Коэффициент: <strong className="text-indigo-300">1.5 ЕД/ХЕ</strong></span>
                    </div>
                    <div className="pt-2 border-t border-slate-800 flex justify-between items-center">
                      <span className="text-slate-400">Рекомендуемый болюс:</span>
                      <span className="text-sm font-black text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-lg border border-emerald-500/30">
                        6.3 ЕД (на еду) + 0.5 ЕД (ДПС) = 6.8 ЕД
                      </span>
                    </div>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'hba1c_forecast' && (
                  <div className="p-3 bg-slate-900 rounded-xl border border-purple-500/30 space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-300 font-bold">Прогноз HbA1c на 90 дней:</span>
                      <span className="text-sm font-black text-purple-300 bg-purple-500/20 px-2.5 py-0.5 rounded-lg border border-purple-500/40">
                        6.1 % (Отличная компенсация)
                      </span>
                    </div>
                    <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden flex">
                      <div className="bg-emerald-400 h-full" style={{ width: '84%' }} title="В целевом диапазоне (TIR)" />
                      <div className="bg-amber-400 h-full" style={{ width: '12%' }} title="Выше цели" />
                      <div className="bg-rose-500 h-full" style={{ width: '4%' }} title="Ниже цели" />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>В норме (TIR): 84%</span>
                      <span>Выше цели: 12%</span>
                      <span>Гипогликемии: 4%</span>
                    </div>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'telegram_bot' && (
                  <div className="p-3 bg-slate-900 rounded-xl border border-sky-500/30 space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 bg-sky-500/20 text-sky-300 rounded font-bold">Telegram @DiabaAIBot</span>
                      <span className="text-[10px] text-emerald-400">● Онлайн & Синхронизировано</span>
                    </div>
                    <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 font-mono text-[11px] text-slate-300 space-y-1">
                      <p className="text-sky-400">💬 Вы: "Сахар 6.4, съел гречку 150г, вколол 4 ЕД"</p>
                      <p className="text-emerald-300">🤖 Бот: "✅ Запись сохранена! 2.5 ХЕ • 4 ЕД • СК 6.4 ммоль/л"</p>
                    </div>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'export_reports' && (
                  <div className="p-3 bg-slate-900 rounded-xl border border-amber-500/30 space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-white">📄 PDF-отчет эндокринолога</span>
                      <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded border border-amber-500/30">Готов к печати</span>
                    </div>
                    <p className="text-[11px] text-slate-300">Содержит суточные графики, гистограммы, расчет TIR, усредненные дозы инсулина и список всех дневниковых записей.</p>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'live_voice_assistant' && (
                  <div className="p-3 bg-slate-900 rounded-xl border border-cyan-500/30 space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                        <span>✨ Живой голос (ИИ-ассистент)</span>
                      </span>
                      <span className="text-[10px] bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded border border-cyan-500/30 font-bold">PRO / VIP • LIVE</span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Интерактивный голосовой диалог в реальном времени (доступен из меню трёх точек ⋯ и шапки приложения): консультации голосом, расчет ХЕ и болюса на слух.
                    </p>
                  </div>
                )}

                {featurePreviewModal.capability?.id === 'voice_diary' && (
                  <div className="p-3 bg-slate-900 rounded-xl border border-sky-500/30 space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-sky-300 flex items-center gap-1.5">
                        <Mic className="w-3.5 h-3.5 text-sky-400" />
                        <span>🎙️ Голосовой дневник</span>
                      </span>
                      <span className="text-[10px] bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded border border-sky-500/30 font-bold">PRO / VIP • VOICE</span>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Голосовой ввод показателей сахара, блюд (авторасчет ХЕ, БЖУ и калорий) и инсулина прямо из меню трёх точек (⋯) или окна добавления записи.
                    </p>
                  </div>
                )}

                {!['ai_food_scanner', 'bolus_calculator', 'hba1c_forecast', 'telegram_bot', 'export_reports', 'live_voice_assistant', 'voice_diary'].includes(
                  featurePreviewModal.capability?.id || ''
                ) && (
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-xs text-slate-300 space-y-1.5">
                    <div className="flex items-center gap-2 text-emerald-400 font-bold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Модуль активен и полностью интегрирован в экосистему DiabaAI</span>
                    </div>
                    <p className="text-slate-400 text-[11px]">
                      Эта функция доступна пользователям соответствующих тарифных планов без дополнительных настроек.
                    </p>
                  </div>
                )}
              </div>

              {/* Tariffs availability */}
              {featurePreviewModal.capability && (
                <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
                  <span className="text-xs font-bold text-slate-400 block">
                    Входит по умолчанию в тарифы:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {featurePreviewModal.capability.defaultPlans.map((pId) => (
                      <span
                        key={pId}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/30 text-xs font-bold uppercase"
                      >
                        {pId === 'free'
                          ? 'Базовый (Free)'
                          : pId === 'pro'
                          ? 'PRO Премиум'
                          : pId === 'vip_1m'
                          ? 'PRO за 1 ₽'
                          : pId === 'vip_2w'
                          ? 'PRO за 1 ₽'
                          : pId === 'vip_lifetime'
                          ? 'VIP Навсегда'
                          : 'VIP'}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer / Actions */}
            <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-medium">
                DiabaAI Capability Engine v2.4
              </span>
              <button
                onClick={() => setFeaturePreviewModal(null)}
                className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs uppercase tracking-wider transition shadow-lg shadow-amber-500/20"
              >
                Закрыть обзор
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MEMBER PROFILE & MESSAGE MODAL IN ADMIN PANEL */}
      {viewingUserProfile && (
        <div
          id="admin-user-profile-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fadeIn"
          onClick={() => setViewingUserProfile(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl p-5 shadow-2xl border bg-[#101b22] border-slate-800 text-slate-100 shadow-black/80 transition-all space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                  <User className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-white">
                  {language === 'ru' ? 'Карточка пользователя' : 'Member Profile'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingUserProfile(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* User Overview */}
            <div className="flex flex-col items-center text-center space-y-3 py-2">
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-500 text-white flex items-center justify-center font-black text-2xl shadow-lg shadow-indigo-500/25">
                  {viewingUserProfile.isTg ? '📱' : '👤'}
                </div>
                {viewingUserProfile.isOnline && (
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 ring-2 ring-slate-900 animate-pulse" title="Онлайн" />
                )}
              </div>

              <div className="space-y-1">
                <h4 className="text-base font-black text-white tracking-tight">
                  {viewingUserProfile.userName}
                </h4>
                {viewingUserProfile.username && (
                  <p className="text-xs text-indigo-400 font-mono">
                    @{viewingUserProfile.username.replace(/^@/, '')}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] pt-1">
                  <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono font-bold border border-slate-700">
                    ID: {viewingUserProfile.userId}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full font-black text-[10px] uppercase border ${
                    viewingUserProfile.plan === 'vip_lifetime'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : viewingUserProfile.plan === 'vip'
                      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                      : viewingUserProfile.plan === 'vip_1m'
                      ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                      : viewingUserProfile.plan === 'pro'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}>
                    {viewingUserProfile.plan.toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Status Details */}
              <div className="w-full bg-slate-950/70 p-3 rounded-2xl border border-slate-800/80 text-xs space-y-1.5 text-left font-mono">
                <div className="flex justify-between items-center text-slate-400">
                  <span>Статус:</span>
                  <span className="text-white font-bold">{viewingUserProfile.isOnline ? '🟢 В сети' : viewingUserProfile.lastSeen ? `Был(а) ${viewingUserProfile.lastSeen}` : 'Офлайн'}</span>
                </div>
                <div className="flex justify-between items-center text-slate-400">
                  <span>Платформа:</span>
                  <span className="text-white font-bold">{viewingUserProfile.isTg ? 'Telegram Bot' : 'Web / Browser'}</span>
                </div>
                {viewingUserProfile.installSource && (
                  <div className="flex justify-between items-center text-slate-400">
                    <span>Установка:</span>
                    <span className="text-teal-400 font-bold">{viewingUserProfile.installSource.toUpperCase()}</span>
                  </div>
                )}
                {(() => {
                  const candidateDates = [viewingUserProfile.installedAt, viewingUserProfile.firstSeenIso, viewingUserProfile.activatedAt].filter(
                    (d): d is string => Boolean(d && !isNaN(new Date(d).getTime()))
                  );
                  candidateDates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
                  const effective = candidateDates[0];
                  if (!effective) return null;
                  return (
                    <div className="flex justify-between items-center text-slate-400">
                      <span>{viewingUserProfile.installedAt || viewingUserProfile.installSource ? (language === 'ru' ? 'Дата установки:' : 'Installed:') : (language === 'ru' ? 'Дата первого запуска:' : 'First launch:')}</span>
                      <span className="text-teal-300 font-bold font-mono">
                        {new Date(effective).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US')}
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 border-t border-slate-800 space-y-2">
              {/* 1. Telegram Message link if username available */}
              {viewingUserProfile.username && (
                <a
                  href={`https://t.me/${viewingUserProfile.username.replace(/^@/, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-blue-500 hover:from-sky-400 hover:to-blue-400 text-white font-black text-xs shadow-md shadow-sky-500/20 transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{language === 'ru' ? `Написать в Telegram (@${viewingUserProfile.username.replace(/^@/, '')})` : 'Message in Telegram'}</span>
                </a>
              )}

              {/* 2. Direct Support Chat Thread */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('chat');
                  handleSelectThread(viewingUserProfile.userId);
                  setViewingUserProfile(null);
                  showNotice(`Открыт чат поддержки для пользователя ${viewingUserProfile.userName}`);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 font-black text-xs shadow-md shadow-teal-500/20 transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{language === 'ru' ? 'Написать в чате поддержки' : 'Message in Support Chat'}</span>
              </button>

              {/* 3. Subscribers Registry Navigation */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('users');
                  setSubSearchQuery(viewingUserProfile.userId);
                  setViewingUserProfile(null);
                  showNotice(`Переход в Реестр подписчиков для пользователя ${viewingUserProfile.userName}`);
                }}
                className="w-full py-2 px-4 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 hover:text-white font-bold text-xs border border-indigo-500/40 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-indigo-400" />
                <span>{language === 'ru' ? 'Реестр подписчиков и пользователей' : 'Subscribers & User Registry'}</span>
              </button>

              {/* 4. Copy ID to upgrade form */}
              <button
                type="button"
                onClick={() => {
                  setTargetUserId(viewingUserProfile.userId);
                  setViewingUserProfile(null);
                  showNotice(`✅ ID пользователя ${viewingUserProfile.userId} скопирован в форму назначения тарифа!`);
                }}
                className="w-full py-2 px-4 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 font-semibold text-xs border border-slate-700 transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5 text-amber-400" />
                <span>{language === 'ru' ? 'Выбрать для выдачи тарифа' : 'Select for Plan Upgrade'}</span>
              </button>

              <button
                type="button"
                onClick={() => setViewingUserProfile(null)}
                className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition cursor-pointer text-center"
              >
                {language === 'ru' ? 'Закрыть' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT USER MODAL (ADMIN ONLY) */}
      {editingUser && (
        <div
          id="admin-edit-user-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn"
          onClick={() => setEditingUser(null)}
        >
          <div
            className={`w-full max-w-lg rounded-3xl p-5 sm:p-6 shadow-2xl border ${
              isLight ? 'bg-white border-slate-200 text-slate-900 shadow-slate-900/20' : 'bg-[#101b22] border-slate-800 text-slate-100 shadow-black/80'
            } transition-all space-y-4 max-h-[90vh] overflow-y-auto`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className={`flex items-center justify-between pb-3 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-base font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                    {language === 'ru' ? 'Редактирование пользователя' : 'Edit User Profile & Plan'}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    ID: {editingUser.userId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className={`p-1.5 rounded-xl ${isLight ? 'text-slate-400 hover:text-slate-700 bg-slate-100' : 'text-slate-400 hover:text-white bg-slate-900'} transition cursor-pointer`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Read-Only System Registry Card (Immutable historical baseline) */}
            <div className={`p-3 rounded-2xl border text-xs space-y-2 ${
              isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-950/60 border-slate-800/80 text-slate-300'
            }`}>
              <div className="flex items-center justify-between font-bold text-[11px] text-indigo-400 pb-1 border-b border-slate-800/40">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {language === 'ru' ? 'Неизменяемая системная фиксация (Реестр)' : 'Immutable System Registry'}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                  editingUser.isOnline ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                }`}>
                  {editingUser.isOnline ? '🟢 Онлайн' : '⚪ Офлайн'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-400 block text-[10px]">
                    {language === 'ru' ? 'Первый вход / запуск:' : 'First Entry / Launch:'}
                  </span>
                  <span className="font-semibold text-white font-mono">
                    {editingUser.firstSeenIso ? new Date(editingUser.firstSeenIso).toLocaleString('ru-RU') : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">
                    {language === 'ru' ? 'Установка приложения:' : 'Install Date:'}
                  </span>
                  <span className="font-semibold text-teal-300 font-mono">
                    {editingUser.installedAt ? new Date(editingUser.installedAt).toLocaleString('ru-RU') : (editingUser.isInstalled ? 'Установлено' : 'Браузер')}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">
                    {language === 'ru' ? 'Платформа:' : 'Platform:'}
                  </span>
                  <span className="font-semibold text-white flex items-center gap-1">
                    {editingUser.userId.startsWith('tg-') || editingUser.platform === 'telegram' ? (
                      <>
                        <Smartphone className="w-3 h-3 text-sky-400" />
                        <span>Telegram Bot</span>
                      </>
                    ) : (
                      <>
                        <Globe className="w-3 h-3 text-indigo-400" />
                        <span>Web App</span>
                      </>
                    )}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">
                    {language === 'ru' ? 'Источник установки:' : 'Install Source:'}
                  </span>
                  <span className="font-semibold text-white uppercase font-mono">
                    {editingUser.installSource || (editingUser.isInstalled ? 'PWA' : 'Браузер')}
                  </span>
                </div>
              </div>
              <p className="text-[10px] text-slate-400 italic pt-1">
                {language === 'ru' 
                  ? '🔒 Даты первого запуска и установки формируются сервером без изменений и не могут быть сброшены пользователем.'
                  : '🔒 First launch and install dates are recorded immutably by the server.'}
              </p>
            </div>

            {/* Editable Form Fields */}
            <div className="space-y-3.5">
              {/* Plan Selection */}
              <div>
                <label className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'} block mb-1.5 flex items-center gap-1.5`}>
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  <span>{language === 'ru' ? 'Тарифный план:' : 'Subscription Plan:'}</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {[
                    { id: 'free', label: 'Базовый (FREE)' },
                    { id: 'pro', label: 'PRO (290 ₽)' },
                    { id: 'vip_1m', label: '1 ₽ → PRO (30д)' },
                    { id: 'vip', label: 'VIP Годовой' },
                    { id: 'vip_lifetime', label: 'VIP Навсегда' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setEditPlan(p.id as any);
                        if (p.id === 'free') {
                          setEditStatus('expired');
                        } else if (editStatus === 'expired') {
                          setEditStatus('active');
                        }
                      }}
                      className={`px-2.5 py-2 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                        editPlan === p.id
                          ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/30'
                          : isLight
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                          : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Status and Blocking */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'} block mb-1`}>
                    {language === 'ru' ? 'Статус аккаунта:' : 'Status:'}
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => {
                      const newStat = e.target.value as any;
                      setEditStatus(newStat);
                      if (newStat === 'blocked') setEditIsBlocked(true);
                      else setEditIsBlocked(false);
                    }}
                    className={`w-full ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-800 text-white'
                    } border rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:border-indigo-500`}
                  >
                    <option value="active">{language === 'ru' ? '🟢 Активна (active)' : 'Active'}</option>
                    <option value="expired">{language === 'ru' ? '⚪ Истекла (expired)' : 'Expired'}</option>
                    <option value="pending_approval">{language === 'ru' ? '🟡 Ожидает подтверждения' : 'Pending Approval'}</option>
                    <option value="blocked">{language === 'ru' ? '🔴 Заблокирован (blocked)' : 'Blocked'}</option>
                  </select>
                </div>

                <div>
                  <label className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'} block mb-1`}>
                    {language === 'ru' ? 'Блокировка доступа:' : 'Access Lock:'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !editIsBlocked;
                      setEditIsBlocked(next);
                      setEditStatus(next ? 'blocked' : editPlan === 'free' ? 'expired' : 'active');
                    }}
                    className={`w-full py-2 px-3 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                      editIsBlocked
                        ? 'bg-red-500/20 border-red-500 text-red-300 shadow-md shadow-red-500/10'
                        : isLight
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-400 border-slate-800'
                    }`}
                  >
                    <Lock className={`w-3.5 h-3.5 ${editIsBlocked ? 'text-red-400' : 'text-slate-400'}`} />
                    <span>{editIsBlocked ? (language === 'ru' ? '🔒 Заблокирован' : 'Locked') : (language === 'ru' ? '🔓 Доступ разрешен' : 'Unlocked')}</span>
                  </button>
                </div>
              </div>

              {/* Expiration date with presets */}
              <div>
                <label className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'} block mb-1 flex items-center justify-between`}>
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{language === 'ru' ? 'Срок действия подписки:' : 'Subscription Expiry Date:'}</span>
                  </span>
                  {editExpiresAt && (
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(editExpiresAt).toLocaleDateString('ru-RU')}
                    </span>
                  )}
                </label>

                <div className="flex flex-wrap gap-1 mb-2">
                  <button
                    type="button"
                    onClick={() => handleApplyDurationPreset(30)}
                    className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
                  >
                    +30 {language === 'ru' ? 'дней' : 'days'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyDurationPreset(90)}
                    className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
                  >
                    +90 {language === 'ru' ? 'дней' : 'days'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyDurationPreset(365)}
                    className="px-2 py-1 rounded-lg text-[10px] font-bold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 transition cursor-pointer"
                  >
                    +1 {language === 'ru' ? 'год' : 'year'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyDurationPreset(36500)}
                    className="px-2 py-1 rounded-lg text-[10px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition cursor-pointer"
                  >
                    {language === 'ru' ? 'Бессрочно (100 лет)' : 'Lifetime'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyDurationPreset(0)}
                    className="px-2 py-1 rounded-lg text-[10px] font-bold bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 transition cursor-pointer"
                  >
                    {language === 'ru' ? 'Истекло (FREE)' : 'Expire now'}
                  </button>
                </div>

                <input
                  type="datetime-local"
                  value={editExpiresAt}
                  onChange={(e) => setEditExpiresAt(e.target.value)}
                  className={`w-full ${
                    isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-800 text-white'
                  } border rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500`}
                />
              </div>

              {/* User Identity: Name, Username, Email */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className={`text-[11px] font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} block mb-1`}>
                    {language === 'ru' ? 'Имя пользователя:' : 'Name:'}
                  </label>
                  <input
                    type="text"
                    value={editFirstName}
                    onChange={(e) => setEditFirstName(e.target.value)}
                    placeholder="Имя"
                    className={`w-full ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-800 text-white'
                    } border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500`}
                  />
                </div>

                <div>
                  <label className={`text-[11px] font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} block mb-1`}>
                    Telegram @username:
                  </label>
                  <input
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value.replace(/^@/, ''))}
                    placeholder="username"
                    className={`w-full ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-800 text-white font-mono'
                    } border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500`}
                  />
                </div>

                <div>
                  <label className={`text-[11px] font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} block mb-1`}>
                    Email:
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="user@example.com"
                    className={`w-full ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-900' : 'bg-slate-950 border-slate-800 text-white font-mono'
                    } border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500`}
                  />
                </div>
              </div>

              {/* Admin Note */}
              <div>
                <label className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'} block mb-1 flex items-center gap-1.5`}>
                  <FileText className="w-3.5 h-3.5 text-amber-400" />
                  <span>{language === 'ru' ? 'Заметка администратора (служебный комментарий):' : 'Admin Note:'}</span>
                </label>
                <textarea
                  rows={2}
                  value={editAdminNote}
                  onChange={(e) => setEditAdminNote(e.target.value)}
                  placeholder={language === 'ru' ? 'Например: оплатил переводом, врач, скидка 50%, тест...' : 'Internal administrator note...'}
                  className={`w-full ${
                    isLight ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400' : 'bg-slate-950 border-slate-800 text-white placeholder-slate-500'
                  } border rounded-xl p-2.5 text-xs focus:outline-none focus:border-indigo-500`}
                />
              </div>
            </div>

            {/* Modal Actions */}
            <div className={`flex items-center justify-end gap-2 pt-3 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                disabled={isSavingUser}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300' : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
                }`}
              >
                {language === 'ru' ? 'Отмена' : 'Cancel'}
              </button>

              <button
                type="button"
                onClick={handleSaveEditedUser}
                disabled={isSavingUser}
                className="px-5 py-2 bg-gradient-to-r from-amber-500 to-indigo-600 hover:from-amber-400 hover:to-indigo-500 text-white font-black rounded-xl text-xs uppercase tracking-wider transition shadow-lg shadow-indigo-500/25 active:scale-95 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSavingUser ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>{language === 'ru' ? 'Сохранение...' : 'Saving...'}</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>{language === 'ru' ? 'Сохранить изменения' : 'Save Changes'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
