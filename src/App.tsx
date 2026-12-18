import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { fetchWithRetry } from './utils/fetchWithRetry';
import { syncClientParticipantToCloud } from './firebase';
import { 
  ActiveTab, 
  GlucoseReading, 
  MealContext,
  FoodLog, 
  InsulinLog, 
  UserProfile,
  UserSubscription,
  PlanConfig,
  SbpRequisites,
  SupportChatTargetUser
} from './types';
import { 
  DEFAULT_PLANS_CONFIG,
  loadPlansConfig, 
  savePlansConfig, 
  getPlansLastUpdated,
  setPlansLastUpdated,
  loadSbpRequisites, 
  saveSbpRequisites, 
  loadUserSubscription, 
  saveUserSubscription,
  getWebUserId,
  getAppFirstLaunchDate,
  getAppInstalledDate,
  recordAppInstallationLocally,
  getUserActionsCount,
  incrementUserActionsCount,
  loadPaymentRequests,
  savePaymentRequests,
  checkIsAdminUser,
  syncAuthorizedAdminEmailsFromServer
} from './data/plansData';
import { PaymentRequest } from './types';
import { 
  initialGlucoseReadings, 
  initialFoodLogs, 
  initialInsulinLogs, 
  initialProfile 
} from './data/mockData';

import { Header } from './components/Header';
import { FlyToDiaryOverlay } from './components/FlyToDiaryOverlay';
import { GlucoseCard } from './components/GlucoseCard';
import { WeeklyChartStrip } from './components/WeeklyChartStrip';
import { StatsSummaryGrid } from './components/StatsSummaryGrid';
import { AddEntryModal } from './components/AddEntryModal';
import { FoodXETracker } from './components/FoodXETracker';
import { savePortionToStorage } from './utils/portionStorage';
import { GlucometerOCRModal } from './components/GlucometerOCRModal';
import { BluetoothGlucometerModal } from './components/BluetoothGlucometerModal';
import { AIFoodScannerModal } from './components/AIFoodScannerModal';
import { AIInsightsPanel } from './components/AIInsightsPanel';
import { AIChatPanel } from './components/AIChatPanel';
import { VoiceDiaryModal } from './components/VoiceDiaryModal';
import { LiveVoiceAssistantModal } from './components/LiveVoiceAssistantModal';
import { unlockWebAudio } from './utils/audioPcmUtils';
import { InteractiveCharts } from './components/InteractiveCharts';
import { TelegramBotPanel } from './components/TelegramBotPanel';
import { RecentDiaryStream } from './components/RecentDiaryStream';
import { ExportPanel } from './components/ExportPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { SubscriptionModal } from './components/SubscriptionModal';
import { SupportChatModal } from './components/SupportChatModal';
import { PrivacyPolicyModal } from './components/PrivacyPolicyModal';
import { TwaPublishModal } from './components/TwaPublishModal';
import { initPushNotifications, scheduleServerGlucoseTimer, syncDailyRemindersToServer } from './services/notificationService';
import { loadGlucoseTimerState, saveGlucoseTimerState } from './utils/glucoseTimer';
import { analyzeReadingsTrendForHypo, triggerHypoTrendNotification } from './utils/hypoTrendAlert';
import { loadReminders } from './services/type2StorageService';
import { AdminPanel } from './components/AdminPanel';
import { CommunityChatView } from './components/CommunityChatView';
import { CommunityChatInAppBanner } from './components/CommunityChatInAppBanner';
import { useCommunityChatNotifications } from './hooks/useCommunityChatNotifications';
import { ThemeToggle } from './components/ThemeToggle';
import { SportActivityCalculatorModal } from './components/SportActivityCalculatorModal';
import { PrediabetesPanel } from './components/prediabetes/PrediabetesPanel';
import { CalorieControlView } from './components/calories/CalorieControlView';
import { InsulinHubView } from './modules/insulin/components/InsulinHubView';
import { ActiveInsulinWidget } from './modules/insulin/components/ActiveInsulinWidget';
import { Type2DashboardView } from './components/type2/Type2DashboardView';
import { InitialDiabetesTypeModal } from './components/type2/InitialDiabetesTypeModal';
import { calculateActiveInsulin, extractDosesForIOB, DoseInputForIOB, getStoredBolusAccountingMode } from './modules/insulin/services/iobService';
import { GlucoseTimerAlertModal } from './components/GlucoseTimerAlertModal';
import { FirstVisitTabModal } from './components/navigation/FirstVisitTabModal';
import { DemoTourGuide, DEMO_TOUR_COMPLETED_KEY } from './components/onboarding/DemoTourGuide';
import { DemoModeBanner } from './components/DemoModeBanner';
import { DataPersistenceManager, getEffectiveUserId } from './services/dataStorageManager';
import {
  registerAppServiceWorker,
  subscribeToWebPushNotifications,
  verifyAndHealWebPushSubscription
} from './utils/webPushManager';
import { 
  NavTabId, 
  ALL_NAV_TABS,
  loadPinnedTabIds, 
  savePinnedTabIds, 
  FIRST_VISIT_TABS_KEY 
} from './utils/navTabsConfig';
import {
  loadSavedActiveTab,
  saveActiveTab,
  saveUserProfile,
  savePinnedTabs
} from './utils/appSettingsManager';
import { useTranslation } from './i18n/LanguageContext';
import { useTheme } from './context/ThemeContext';
import { useZoom } from './context/ZoomContext';

import { 
  PlusCircle, 
  Plus,
  Activity, 
  Utensils, 
  Syringe, 
  Clock, 
  Bot, 
  Sparkles,
  ShieldAlert,
  ShieldCheck,
  Globe,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

const LOCAL_STORAGE_KEYS = {
  GLUCOSE: 'dia_glucose_readings_v2',
  FOOD: 'dia_food_logs_v2',
  INSULIN: 'dia_insulin_logs_v2',
  PROFILE: 'dia_user_profile_v2',
};

const DEMO_LOG_IDS = new Set([
  'g-1', 'g-2', 'g-3', 'g-4', 'g-5', 'g-6', 'g-7', 'g-8', 'g-9', 'g-10', 'g-11', 'g-12', 'g-13', 'g-14', 'g-15', 'g-16', 'g-17', 'g-18',
  'f-1', 'f-2', 'i-1', 'i-2', 'i-3', 'i-4', 'a-1', 'a-2', 'h-1'
]);

const CUTOFF_DATE_TIMESTAMP = new Date('2026-07-30T00:00:00.000Z').getTime();

const filterFromCutoff = <T extends { timestamp: string; id?: string }>(items: T[]): T[] => {
  return items.filter((item) => {
    if (!item) return false;
    if (item.id && DEMO_LOG_IDS.has(item.id)) return false;
    if (item.timestamp) {
      const t = new Date(item.timestamp).getTime();
      if (!isNaN(t) && t < CUTOFF_DATE_TIMESTAMP) return false;
    }
    return true;
  });
};

const loadInitialData = <T extends { timestamp: string; id?: string }>(key: string, fallback: T[] = []): T[] => {
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return filterFromCutoff(parsed);
      }
    }
  } catch (e) {
    console.error(`Failed to parse ${key} from localStorage`, e);
  }
  return filterFromCutoff(fallback);
};

const loadInitialProfile = (fallback: UserProfile): UserProfile => {
  try {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEYS.PROFILE);
    let base = fallback;
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        if (parsed.name === "Александр В." || parsed.name === "Александр Смирнов") {
          parsed.name = "";
        }
        base = { ...fallback, ...parsed };
      }
    }
    try {
      const rawIns = localStorage.getItem('diaba_user_insulin_profiles');
      if (rawIns) {
        const parsedIns = JSON.parse(rawIns);
        if (Array.isArray(parsedIns)) {
          const bolus = parsedIns.find((p: any) => p.role === 'bolus' && p.isActive !== false);
          const basal = parsedIns.find((p: any) => p.role === 'basal' && p.isActive !== false);
          if (bolus?.tradeName) base.bolusInsulinName = bolus.tradeName;
          if (basal?.tradeName) base.basalInsulinName = basal.tradeName;
        }
      }
    } catch {}
    if (!base.id) {
      try {
        let storedId = localStorage.getItem('diaba_chat_user_id') || localStorage.getItem('diabaai_user_id');
        if (!storedId) {
          storedId = `user_${Math.random().toString(36).substring(2, 9)}_${Date.now().toString(36)}`;
          localStorage.setItem('diaba_chat_user_id', storedId);
        }
        base.id = storedId;
      } catch {}
    }
    if ( base.email === undefined ) {
      try {
        const storedEmail = (
          localStorage.getItem('diabaai_user_email') ||
          localStorage.getItem('user_email') ||
          ''
        ).trim();
        if (storedEmail) base.email = storedEmail;
      } catch {}
    }
    return base;
  } catch (e) {
    console.error('Failed to load profile from localStorage', e);
  }
  return fallback;
};

export function App() {
  const { t, language } = useTranslation();
  const { zoom, isZoomed } = useZoom();
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => loadSavedActiveTab('dashboard'));
  const [profile, setProfile] = useState<UserProfile>(() => loadInitialProfile(initialProfile));
  const [glucoseReadings, setGlucoseReadings] = useState<GlucoseReading[]>(() =>
    loadInitialData(LOCAL_STORAGE_KEYS.GLUCOSE, [])
  );
  const [foodLogs, setFoodLogs] = useState<FoodLog[]>(() =>
    loadInitialData(LOCAL_STORAGE_KEYS.FOOD, [])
  );
  const [insulinLogs, setInsulinLogs] = useState<InsulinLog[]>(() =>
    loadInitialData(LOCAL_STORAGE_KEYS.INSULIN, [])
  );

  const [subscription, setSubscription] = useState<UserSubscription>(() => loadUserSubscription());
  const [plansConfig, setPlansConfig] = useState<PlanConfig[]>(() => loadPlansConfig());
  const [sbpRequisites, setSbpRequisites] = useState<SbpRequisites>(() => loadSbpRequisites());
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequest[]>(() => loadPaymentRequests());
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState<boolean>(false);
  const [isSupportChatOpen, setIsSupportChatOpen] = useState<boolean>(false);
  const [pendingAdminSupportTarget, setPendingAdminSupportTarget] = useState<SupportChatTargetUser | null>(null);
  const [broadcastMessage, setBroadcastMessage] = useState<string | null>(null);

  const handleOpenSupportChatWithUser = useCallback((target: SupportChatTargetUser) => {
    setPendingAdminSupportTarget(target);
    setActiveTab('admin');
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('diaba:admin-open-support-chat', {
          detail: target
        })
      );
    }, 120);
  }, []);
  const [yooKassaSuccessBanner, setYooKassaSuccessBanner] = useState<{ planName: string; expiresAt?: string } | null>(null);

  const [telegramUser, setTelegramUser] = useState<{ id: number; username?: string; first_name?: string } | null>(null);
  const [isTelegramWebApp, setIsTelegramWebApp] = useState<boolean>(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [addModalInitialMealContext, setAddModalInitialMealContext] = useState<MealContext | undefined>(undefined);
  const [addModalInitialTab, setAddModalInitialTab] = useState<'all' | 'glucose' | 'bolus' | 'basal' | 'food' | undefined>(undefined);
  const [isOCROpen, setIsOCROpen] = useState<boolean>(false);
  const [isBluetoothModalOpen, setIsBluetoothModalOpen] = useState<boolean>(false);
  const [isFoodScannerOpen, setIsFoodScannerOpen] = useState<boolean>(false);
  const [isVoiceDiaryOpen, setIsVoiceDiaryOpen] = useState<boolean>(false);
  const [isLiveVoiceAssistantOpen, setIsLiveVoiceAssistantOpen] = useState<boolean>(false);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState<boolean>(false);
  const [pendingAIPrompt, setPendingAIPrompt] = useState<string | null>(null);
  const [calorieAddMealTrigger, setCalorieAddMealTrigger] = useState<number>(0);

  const [adminListVersion, setAdminListVersion] = useState<number>(0);

  useEffect(() => {
    const handleAdminListUpdate = () => {
      setAdminListVersion((v) => v + 1);
    };
    window.addEventListener('diaba:admin-list-updated', handleAdminListUpdate);
    syncAuthorizedAdminEmailsFromServer();

    const interval = setInterval(() => {
      syncAuthorizedAdminEmailsFromServer();
    }, 15000);

    const handleFocus = () => {
      syncAuthorizedAdminEmailsFromServer();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('diaba:admin-list-updated', handleAdminListUpdate);
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, [profile.email]);

  const initialIsAdmin = useMemo(
    () => checkIsAdminUser(profile),
    [profile, profile.email, adminListVersion]
  );

  // Pinned nav tabs state
  const [pinnedTabIds, setPinnedTabIds] = useState<NavTabId[]>(() => loadPinnedTabIds(initialIsAdmin));
  const [isFirstVisitTabModalOpen, setIsFirstVisitTabModalOpen] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(FIRST_VISIT_TABS_KEY);
    } catch {
      return false;
    }
  });

  // Interactive Demo Tour for first-time users
  const [isDemoTourOpen, setIsDemoTourOpen] = useState<boolean>(() => {
    try {
      const hasSeenTour = localStorage.getItem(DEMO_TOUR_COMPLETED_KEY);
      const hasSeenFirstTabs = localStorage.getItem(FIRST_VISIT_TABS_KEY);
      // Automatically launch tour if user hasn't completed it and first visit tabs modal is not showing
      return !hasSeenTour && !!hasSeenFirstTabs;
    } catch {
      return false;
    }
  });

  // Onboarding Diabetes Type Selection state
  const [isInitialTypeModalOpen, setIsInitialTypeModalOpen] = useState<boolean>(() => {
    try {
      const hasShown = localStorage.getItem('diaba_type_onboarding_shown');
      return !hasShown && (!profile.diabetesType || profile.diabetesType === 'unknown');
    } catch {
      return false;
    }
  });

  const handleNavigateToCommunityChat = useCallback(() => {
    setActiveTab('community_chat');
  }, []);

  // Community Chat mobile notifications & live background polling
  const { unreadCount: chatUnreadCount } = useCommunityChatNotifications(
    profile,
    activeTab === 'community_chat',
    handleNavigateToCommunityChat
  );

  // Global tab navigation event listener & ServiceWorker postMessage listener for lock-screen taps
  useEffect(() => {
    // 1. Check URL query parameters for direct postprandial glucose check or support chat push clicks
    try {
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get('quickGlucose') === 'true' || searchParams.get('postprandial') === 'true') {
        setActiveTab('dashboard');
        setAddModalInitialMealContext('after_2h');
        setAddModalInitialTab('glucose');
        setIsAddModalOpen(true);

        const url = new URL(window.location.href);
        url.searchParams.delete('quickGlucose');
        url.searchParams.delete('postprandial');
        window.history.replaceState({}, document.title, url.pathname + (url.search ? url.search : '') + url.hash);
      } else if (searchParams.get('openSupportChat') === 'true') {
        setIsSupportChatOpen(true);
        const url = new URL(window.location.href);
        url.searchParams.delete('openSupportChat');
        window.history.replaceState({}, document.title, url.pathname + (url.search ? url.search : '') + url.hash);
      } else if (searchParams.get('adminTab') === 'chat') {
        const supportUid = searchParams.get('supportUserId') || undefined;
        setActiveTab('admin');
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('diaba:admin-open-support-chat', {
              detail: { userId: supportUid }
            })
          );
        }, 200);
        const url = new URL(window.location.href);
        url.searchParams.delete('adminTab');
        url.searchParams.delete('supportUserId');
        window.history.replaceState({}, document.title, url.pathname + (url.search ? url.search : '') + url.hash);
      }
    } catch {}

    const handleTabNav = (e: any) => {
      if (e?.detail) {
        setActiveTab(e.detail as ActiveTab);
      }
    };
    const handleOpenSupportChat = () => {
      setIsSupportChatOpen(true);
    };
    window.addEventListener('diaba:navigate-tab', handleTabNav);
    window.addEventListener('diaba:open-support-chat', handleOpenSupportChat);

    const handleSwMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === 'NAVIGATE_TAB') {
        if (e.data.openSupportChat || e.data.url?.includes('openSupportChat=true')) {
          setIsSupportChatOpen(true);
          return;
        }
        if (e.data.adminTab === 'chat' || e.data.url?.includes('adminTab=chat')) {
          setActiveTab('admin');
          setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent('diaba:admin-open-support-chat', {
                detail: { userId: e.data.supportUserId }
              })
            );
          }, 150);
          return;
        }
        if (e.data.tab) {
          setActiveTab(e.data.tab as ActiveTab);
        }
        if (e.data.quickGlucose || e.data.url?.includes('quickGlucose=true')) {
          setActiveTab('dashboard');
          setAddModalInitialMealContext('after_2h');
          setAddModalInitialTab('glucose');
          setIsAddModalOpen(true);
        }
      }
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    // BroadcastChannel support
    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('diaba_chat_navigation');
        bc.onmessage = (ev) => {
          if (ev.data?.openSupportChat || ev.data?.url?.includes('openSupportChat=true')) {
            setIsSupportChatOpen(true);
            return;
          }
          if (ev.data?.adminTab === 'chat' || ev.data?.url?.includes('adminTab=chat')) {
            setActiveTab('admin');
            setTimeout(() => {
              window.dispatchEvent(
                new CustomEvent('diaba:admin-open-support-chat', {
                  detail: { userId: ev.data?.supportUserId }
                })
              );
            }, 150);
            return;
          }
          if (ev.data?.tab) {
            setActiveTab(ev.data.tab as ActiveTab);
          }
          if (ev.data?.url?.includes('quickGlucose=true')) {
            setActiveTab('dashboard');
            setAddModalInitialMealContext('after_2h');
            setAddModalInitialTab('glucose');
            setIsAddModalOpen(true);
          }
        };
      }
    } catch {}

    return () => {
      window.removeEventListener('diaba:navigate-tab', handleTabNav);
      window.removeEventListener('diaba:open-support-chat', handleOpenSupportChat);
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
      if (bc) {
        bc.close();
      }
    };
  }, []);

  // Register Service Worker and sync Web Push subscriptions for lock screen notifications
  useEffect(() => {
    registerAppServiceWorker().then((reg) => {
      if (reg && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        subscribeToWebPushNotifications(profile)
          .then(() => {
            const activeTimer = loadGlucoseTimerState();
            if (activeTimer.isActive && activeTimer.targetTime && activeTimer.targetTime > Date.now()) {
              scheduleServerGlucoseTimer(activeTimer).catch(() => null);
            }
            const storedReminders = loadReminders();
            if (storedReminders && storedReminders.length > 0) {
              syncDailyRemindersToServer(storedReminders).catch(() => null);
            }
          })
          .catch((err) => {
            console.warn('[App] Web Push auto-sync warning:', err);
          });
      }
    });

    // Auto-verify & self-heal push subscription whenever phone wakes up or reconnects to network
    let lastVerifyAt = 0;
    const handleWakeOrOnline = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastVerifyAt < 30000) return;
      lastVerifyAt = now;
      verifyAndHealWebPushSubscription(profile)
        .then((ok) => {
          if (!ok) return;
          const activeTimer = loadGlucoseTimerState();
          if (activeTimer.isActive && activeTimer.targetTime && activeTimer.targetTime > Date.now()) {
            scheduleServerGlucoseTimer(activeTimer).catch(() => null);
          }
        })
        .catch(() => null);
    };

    document.addEventListener('visibilitychange', handleWakeOrOnline);
    window.addEventListener('online', handleWakeOrOnline);
    return () => {
      document.removeEventListener('visibilitychange', handleWakeOrOnline);
      window.removeEventListener('online', handleWakeOrOnline);
    };
  }, [profile]);



  // Sync Payment requests, Plans, and SBP from server API with periodic background polling
  useEffect(() => {
    const fetchPendingPayments = () => {
      fetch('/api/admin/pending-payments')
        .then((res) => res.json())
        .then((data) => {
          if (data.success && Array.isArray(data.paymentRequests)) {
            const cleaned = data.paymentRequests.filter((req: PaymentRequest) => {
              if (!req || !req.id) return false;
              if (['pay-req-101', 'pay-req-102', 'pay-req-103'].includes(req.id)) return false;
              if (['alex_diabet', 'elena_t1d', 'dmitry_v'].includes(req.username)) return false;
              if (req.userId === 'web-user-demo') return false;
              return true;
            });
            setPaymentRequests(cleaned);
            savePaymentRequests(cleaned);
          }
        })
        .catch((e) => console.warn('Backend pending payments fetch skipped:', e));
    };

    // Initial fetch
    fetchPendingPayments();

    // Periodic polling for all admins so requests list updates live
    const pollInterval = setInterval(fetchPendingPayments, 8000);

    fetchWithRetry('/api/subscription/plans')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.plans) && data.plans.length > 0) {
          const localUpdated = getPlansLastUpdated();
          const serverUpdated = data.updatedAt;

          const localTime = localUpdated ? new Date(localUpdated).getTime() : 0;
          const serverTime = serverUpdated ? new Date(serverUpdated).getTime() : 0;

          if (serverTime >= localTime && serverTime > 0) {
            // Server has latest or equal updated plans, adopt them cleanly
            setPlansConfig(data.plans);
            savePlansConfig(data.plans, serverUpdated);
          } else if (localTime > serverTime) {
            // Local admin update is newer than server, push local config to server
            const localPlans = loadPlansConfig();
            fetch('/api/admin/update-plans', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ plans: localPlans, updatedAt: localUpdated }),
            }).catch(() => null);
          } else {
            setPlansConfig(data.plans);
            savePlansConfig(data.plans, serverUpdated || new Date().toISOString());
          }
        }
      })
      .catch((e) => console.warn('Backend plans fetch skipped:', e));

    fetchWithRetry('/api/subscription/sbp')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.sbp) {
          setSbpRequisites(data.sbp);
          saveSbpRequisites(data.sbp);
        }
      })
      .catch((e) => console.warn('Backend SBP fetch skipped:', e));

    return () => clearInterval(pollInterval);
  }, []);

  const handleUpdatePlansConfig = (newPlans: PlanConfig[]) => {
    setPlansConfig(newPlans);
    savePlansConfig(newPlans);
  };

  const handleUpdateSbpRequisites = (newSbp: SbpRequisites) => {
    setSbpRequisites(newSbp);
    saveSbpRequisites(newSbp);
  };

  const handleUpdateSubscription = (newSub: UserSubscription) => {
    setSubscription(newSub);
    saveUserSubscription(newSub);
  };

  const handleAddPaymentRequest = (req: PaymentRequest) => {
    setPaymentRequests((prev) => {
      const updated = [req, ...prev.filter((r) => r.id !== req.id)];
      savePaymentRequests(updated);
      return updated;
    });
  };

  const handleApprovePayment = (requestId: string, adminNote?: string) => {
    setPaymentRequests((prev) => {
      const reqItem = prev.find((r) => r.id === requestId);
      if (reqItem) {
        // If current user is the one whose payment is approved, activate their subscription
        const currentUserId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
        if (reqItem.userId === currentUserId || (currentUserId === 'web-user' && reqItem.userId === 'web-user')) {
          const days = reqItem.plan === 'vip_lifetime' ? 36500 : reqItem.plan === 'vip' ? 365 : (reqItem.plan === 'vip_1m' || reqItem.plan === 'vip_2w') ? 30 : 30;
          const updatedSub: UserSubscription = {
            userId: reqItem.userId,
            username: reqItem.username,
            firstName: reqItem.firstName,
            plan: reqItem.plan,
            status: 'active',
            activatedAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + days * 86400000).toISOString(),
            paymentMethod: reqItem.paymentMethod,
            transactionId: reqItem.transactionId,
          };
          setSubscription(updatedSub);
          saveUserSubscription(updatedSub);
        }
      }

      const updated = prev.map((r) =>
        r.id === requestId
          ? { ...r, status: 'approved' as const, processedAt: new Date().toISOString(), adminNote: adminNote || r.adminNote }
          : r
      );
      savePaymentRequests(updated);
      return updated;
    });
  };

  const handleRejectPayment = (requestId: string, adminNote?: string) => {
    setPaymentRequests((prev) => {
      const reqItem = prev.find((r) => r.id === requestId);
      if (reqItem) {
        const currentUserId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
        const rawCurrent = currentUserId.replace(/^tg-/, '');
        const rawReq = String(reqItem.userId).replace(/^tg-/, '');

        if (reqItem.userId === currentUserId || (currentUserId === 'web-user' && reqItem.userId === 'web-user') || rawReq === rawCurrent) {
          const resetSub: UserSubscription = {
            userId: reqItem.userId,
            username: reqItem.username,
            firstName: reqItem.firstName,
            plan: 'free',
            status: 'expired',
            activatedAt: new Date().toISOString(),
            expiresAt: new Date().toISOString(),
          };
          setSubscription(resetSub);
          saveUserSubscription(resetSub);
        }
      }

      const updated = prev.map((r) =>
        r.id === requestId
          ? { ...r, status: 'rejected' as const, processedAt: new Date().toISOString(), adminNote: adminNote || r.adminNote }
          : r
      );
      savePaymentRequests(updated);
      return updated;
    });
  };

  const handleDeletePaymentRequest = (requestId: string) => {
    setPaymentRequests((prev) => {
      const updated = prev.filter((r) => r.id !== requestId);
      savePaymentRequests(updated);
      return updated;
    });
  };

  const handleRefreshPaymentRequests = async () => {
    try {
      const res = await fetch('/api/admin/pending-payments');
      const data = await res.json();
      if (data.success && Array.isArray(data.paymentRequests)) {
        setPaymentRequests(data.paymentRequests);
        savePaymentRequests(data.paymentRequests);
        return data.paymentRequests;
      }
    } catch (e) {
      console.warn('Backend payment requests refresh skipped:', e);
    }
    const local = loadPaymentRequests();
    setPaymentRequests(local);
    return local;
  };

  const handlePurgeOldData = () => {
    setGlucoseReadings((prev) => filterFromCutoff(prev));
    setFoodLogs((prev) => filterFromCutoff(prev));
    setInsulinLogs((prev) => filterFromCutoff(prev));
  };

  const handleImportFullBackup = (data: {
    profile?: Partial<UserProfile>;
    readings?: GlucoseReading[];
    foodLogs?: FoodLog[];
    insulinLogs?: InsulinLog[];
    mode: 'replace' | 'merge';
  }) => {
    if (data.profile) {
      setProfile((prev) => {
        const updated = {
          ...prev,
          ...data.profile,
          targetRange: {
            ...prev.targetRange,
            ...(data.profile?.targetRange || {}),
          },
        };
        try {
          localStorage.setItem(LOCAL_STORAGE_KEYS.PROFILE, JSON.stringify(updated));
        } catch (e) {
          console.error(e);
        }
        return updated;
      });
    }

    const safeReadings = data.readings ? filterFromCutoff(data.readings) : [];
    const safeFoodLogs = data.foodLogs ? filterFromCutoff(data.foodLogs) : [];
    const safeInsulinLogs = data.insulinLogs ? filterFromCutoff(data.insulinLogs) : [];

    if (data.mode === 'replace') {
      if (data.readings !== undefined) {
        setGlucoseReadings(safeReadings);
        try {
          localStorage.setItem(LOCAL_STORAGE_KEYS.GLUCOSE, JSON.stringify(safeReadings));
        } catch (e) {
          console.error(e);
        }
      }
      if (data.foodLogs !== undefined) {
        setFoodLogs(safeFoodLogs);
        try {
          localStorage.setItem(LOCAL_STORAGE_KEYS.FOOD, JSON.stringify(safeFoodLogs));
        } catch (e) {
          console.error(e);
        }
      }
      if (data.insulinLogs !== undefined) {
        setInsulinLogs(safeInsulinLogs);
        try {
          localStorage.setItem(LOCAL_STORAGE_KEYS.INSULIN, JSON.stringify(safeInsulinLogs));
        } catch (e) {
          console.error(e);
        }
      }
    } else {
      // Merge mode
      if (data.readings !== undefined && safeReadings.length > 0) {
        setGlucoseReadings((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          const existingSignatures = new Set(prev.map((r) => `${r.timestamp}_${r.value}`));
          const toAdd = safeReadings.filter((r) => !existingIds.has(r.id) && !existingSignatures.has(`${r.timestamp}_${r.value}`));
          const merged = [...toAdd, ...prev].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          try {
            localStorage.setItem(LOCAL_STORAGE_KEYS.GLUCOSE, JSON.stringify(merged));
          } catch (e) {
            console.error(e);
          }
          return merged;
        });
      }
      if (data.foodLogs !== undefined && safeFoodLogs.length > 0) {
        setFoodLogs((prev) => {
          const existingIds = new Set(prev.map((f) => f.id));
          const existingSignatures = new Set(prev.map((f) => `${f.timestamp}_${f.totalXE || f.breadUnits}`));
          const toAdd = safeFoodLogs.filter((f) => !existingIds.has(f.id) && !existingSignatures.has(`${f.timestamp}_${f.totalXE || f.breadUnits}`));
          const merged = [...toAdd, ...prev].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          try {
            localStorage.setItem(LOCAL_STORAGE_KEYS.FOOD, JSON.stringify(merged));
          } catch (e) {
            console.error(e);
          }
          return merged;
        });
      }
      if (data.insulinLogs !== undefined && safeInsulinLogs.length > 0) {
        setInsulinLogs((prev) => {
          const existingIds = new Set(prev.map((i) => i.id));
          const existingSignatures = new Set(prev.map((i) => `${i.timestamp}_${i.units}_${i.type}`));
          const toAdd = safeInsulinLogs.filter((i) => !existingIds.has(i.id) && !existingSignatures.has(`${i.timestamp}_${i.units}_${i.type}`));
          const merged = [...toAdd, ...prev].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
          try {
            localStorage.setItem(LOCAL_STORAGE_KEYS.INSULIN, JSON.stringify(merged));
          } catch (e) {
            console.error(e);
          }
          return merged;
        });
      }
    }
  };

  // Initialize robust data persistence & run schema migration on mount
  useEffect(() => {
    DataPersistenceManager.initialize();
  }, []);

  // Parse Telegram User
  useEffect(() => {
    let tgUser = (window as any).Telegram?.WebApp?.initDataUnsafe?.user;

    if (!tgUser) {
      const urlParams = new URLSearchParams(window.location.search);
      const qId = urlParams.get('tg_user_id');
      const qName = urlParams.get('username');
      const qFirstName = urlParams.get('name');
      if (qId) {
        tgUser = { id: Number(qId), username: qName || undefined, first_name: qFirstName || undefined };
      }
    }

    if (tgUser) {
      setTelegramUser(tgUser);
      setIsTelegramWebApp(true);

      const accountName = tgUser.first_name || (tgUser.username ? `@${tgUser.username}` : undefined);
      if (accountName) {
        setProfile((prev) => ({
          ...prev,
          name: accountName,
        }));
      }
    }
  }, []);

  // Sync user subscription status from server backend strictly bound to plan expiration time
  useEffect(() => {
    const uId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
    const uName = telegramUser?.username || subscription.username || profile.name || '';
    const uFirst = telegramUser?.first_name || subscription.firstName || profile.name || '';
    const isStandalone = typeof window !== 'undefined' && (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://') ||
      window.location.search.includes('source=pwa') ||
      window.location.search.includes('installed=true')
    );

    const installDate = isStandalone ? recordAppInstallationLocally() : getAppInstalledDate();
    const firstLaunchDate = getAppFirstLaunchDate();

    const userEmail = profile.email || (typeof localStorage !== 'undefined' ? (localStorage.getItem('user_email') || '') : '') || '';

    const queryParams = new URLSearchParams({
      userId: uId,
      username: uName,
      firstName: uFirst,
      email: userEmail,
      platform: telegramUser?.id ? 'telegram' : 'web',
      isInstalled: isStandalone ? 'true' : 'false',
      isStandalone: isStandalone ? 'true' : 'false',
      installSource: isStandalone ? 'standalone' : 'web',
      installedAt: installDate || '',
      firstSeenIso: firstLaunchDate || '',
      deviceInfo: typeof navigator !== 'undefined' ? navigator.userAgent : ''
    });

    fetchWithRetry(`/api/subscription/status?${queryParams.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.subscription) {
          const serverSub: UserSubscription = data.subscription;
          setSubscription(serverSub);
          saveUserSubscription(serverSub);
        }
      })
      .catch((e) => console.warn('Server subscription sync skipped:', e));
  }, [telegramUser?.id]);

  // Check subscription expiration strictly by exact time
  useEffect(() => {
    if (subscription.plan !== 'free' && subscription.plan !== 'vip_lifetime') {
      if (subscription.expiresAt && new Date(subscription.expiresAt).getTime() <= Date.now()) {
        const expiredSub: UserSubscription = {
          ...subscription,
          plan: 'free',
          status: 'expired',
        };
        setSubscription(expiredSub);
        saveUserSubscription(expiredSub);
      }
    }
  }, [subscription]);

  // Check URL or localStorage for completed YooKassa payments and auto-activate immediately without waiting queue
  useEffect(() => {
    const checkPendingYooKassa = async () => {
      let paymentId: string | null = null;

      try {
        const saved = localStorage.getItem('diabaai_pending_yookassa_payment');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.paymentId && Date.now() - (parsed.timestamp || 0) < 24 * 60 * 60 * 1000) {
            paymentId = parsed.paymentId;
          }
        }
      } catch {}

      if (paymentId) {
        try {
          const res = await fetchWithRetry(`/api/yookassa/check-payment/${paymentId}`);
          const data = await res.json();
          if (data.success && (data.isPaid || data.paid || data.status === 'succeeded')) {
            if (data.subscription) {
              setSubscription(data.subscription);
              saveUserSubscription(data.subscription);
            }
            try {
              localStorage.removeItem('diabaai_pending_yookassa_payment');
            } catch {}

            try {
              const url = new URL(window.location.href);
              url.searchParams.delete('payment');
              url.searchParams.delete('plan');
              window.history.replaceState({}, document.title, url.pathname + url.hash);
            } catch {}

            const planName = data.subscription?.plan === 'vip_lifetime'
              ? (language === 'en' ? 'VIP Lifetime' : 'VIP Навсегда')
              : data.subscription?.plan === 'vip'
                ? (language === 'en' ? 'VIP Annual' : 'VIP Годовой')
                : (data.subscription?.plan === 'vip_1m' || data.subscription?.plan === 'vip_2w')
                  ? (language === 'en' ? 'PRO for 1 ₽' : 'PRO за 1 ₽')
                  : (language === 'en' ? 'PRO Premium' : 'PRO Премиум');

            setYooKassaSuccessBanner({
              planName,
              expiresAt: data.subscription?.expiresAt
            });
          }
        } catch (e) {
          console.warn('YooKassa background status check:', e);
        }
      }
    };

    checkPendingYooKassa();

    // Initialize Web Push and sync background timers with server scheduler
    try {
      initPushNotifications().catch(() => null);
      const activeTimer = loadGlucoseTimerState();
      if (activeTimer.isActive && activeTimer.targetTime && activeTimer.targetTime > Date.now()) {
        scheduleServerGlucoseTimer(activeTimer);
      }
      const activeReminders = loadReminders();
      if (activeReminders && activeReminders.length > 0) {
        syncDailyRemindersToServer(activeReminders);
      }
    } catch (e) {
      console.warn('Initial push/timer sync skipped:', e);
    }
  }, []);

  // Periodic user presence heartbeat for real-time online status in Admin Panel
  useEffect(() => {
    const sendHeartbeat = (isIntervalCall = false) => {
      // Do not count ghost online if tab is minimized / backgrounded
      if (isIntervalCall && typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }

      const uId = telegramUser?.id ? `tg-${telegramUser.id}` : (subscription.userId || getWebUserId());
      const uName = telegramUser?.username || subscription.username || profile.name || '';
      const uFirst = telegramUser?.first_name || subscription.firstName || profile.name || 'Пользователь';
      const isTg = Boolean(telegramUser?.id || (window as any).Telegram?.WebApp?.initData);
      
      const isStandalone = typeof window !== 'undefined' && (
        window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches ||
        (window.navigator as any).standalone === true ||
        document.referrer.includes('android-app://') ||
        window.location.search.includes('source=pwa')
      );

      const installDate = isStandalone ? recordAppInstallationLocally() : getAppInstalledDate();
      const firstLaunchDate = getAppFirstLaunchDate();
      const userEmail = profile.email || (typeof localStorage !== 'undefined' ? (localStorage.getItem('user_email') || '') : '') || '';
      const actionsCount = getUserActionsCount();

      fetch('/api/users/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: uId,
          username: uName,
          firstName: uFirst,
          email: userEmail,
          platform: isTg ? 'telegram' : 'web',
          isInstalled: Boolean(isStandalone),
          isStandalone: Boolean(isStandalone),
          installSource: isStandalone ? 'standalone' : undefined,
          installedAt: installDate,
          firstSeenIso: firstLaunchDate,
          actionsCount,
          deviceInfo: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
        }),
      }).catch(() => null);

      if (!isIntervalCall) {
        void syncClientParticipantToCloud({
          userId: uId,
          username: uName,
          firstName: uFirst,
          email: userEmail,
          platform: isTg ? 'telegram' : 'web',
          isInstalled: Boolean(isStandalone),
          isStandalone: Boolean(isStandalone),
          installSource: isStandalone ? 'standalone' : undefined,
          installedAt: installDate,
          firstSeenIso: firstLaunchDate,
          lastSeenIso: new Date().toISOString(),
          deviceInfo: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
        });
      }
    };

    sendHeartbeat(false);
    const interval = setInterval(() => sendHeartbeat(true), 25000); // every 25s only when visible

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    };

    const handlePwaInstalledEvent = () => {
      sendHeartbeat();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('diaba-pwa-installed', handlePwaInstalledEvent);
    window.addEventListener('appinstalled', handlePwaInstalledEvent);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('diaba-pwa-installed', handlePwaInstalledEvent);
      window.removeEventListener('appinstalled', handlePwaInstalledEvent);
    };
  }, [telegramUser?.id, telegramUser?.username, subscription.userId, subscription.username, profile.name]);


  // Sync state changes with localStorage & debounce sync with server backend
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEYS.GLUCOSE, JSON.stringify(glucoseReadings));
      DataPersistenceManager.saveGlucoseReadings(glucoseReadings);
      DataPersistenceManager.debounceSync(getEffectiveUserId());
    } catch (e) {
      console.error(e);
    }
  }, [glucoseReadings]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEYS.FOOD, JSON.stringify(foodLogs));
      DataPersistenceManager.saveFoodLogs(foodLogs);
      DataPersistenceManager.debounceSync(getEffectiveUserId());
    } catch (e) {
      console.error(e);
    }
  }, [foodLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEYS.INSULIN, JSON.stringify(insulinLogs));
      DataPersistenceManager.saveInsulinLogs(insulinLogs);
      DataPersistenceManager.debounceSync(getEffectiveUserId());
    } catch (e) {
      console.error(e);
    }
  }, [insulinLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEYS.PROFILE, JSON.stringify(profile));
      saveUserProfile(profile);
      DataPersistenceManager.debounceSync(getEffectiveUserId());
    } catch (e) {
      console.error(e);
    }
  }, [profile]);

  // Sync profile when insulin directory changes active bolus/basal
  useEffect(() => {
    const handleInsulinProfileChanged = (e: Event) => {
      const custom = e as CustomEvent;
      if (custom.detail?.profile) {
        const p = custom.detail.profile;
        setProfile((prev) => {
          const updated = {
            ...prev,
            ...(p.role === 'bolus' ? { bolusInsulinName: p.tradeName } : {}),
            ...(p.role === 'basal' ? { basalInsulinName: p.tradeName } : {}),
          };
          try {
            localStorage.setItem(LOCAL_STORAGE_KEYS.PROFILE, JSON.stringify(updated));
          } catch {}
          return updated;
        });
      }
    };
    window.addEventListener('diaba_insulin_profile_changed', handleInsulinProfileChanged);
    return () => {
      window.removeEventListener('diaba_insulin_profile_changed', handleInsulinProfileChanged);
    };
  }, []);

  // Auto-persist active navigation tab across updates & reloads and scroll to top of page cleanly
  useEffect(() => {
    saveActiveTab(activeTab);

    // Fast instant reset to top without multiple forced layout reflows
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [activeTab]);

  // Auto-persist pinned tabs configuration
  useEffect(() => {
    savePinnedTabs(pinnedTabIds);
  }, [pinnedTabIds]);

  // Modals state & refs
  const processedTelegramIds = useRef<Set<string>>(new Set());

  // Poll Telegram recent entries for webhook messages arriving from real bot
  useEffect(() => {
    const syncTelegram = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const res = await fetchWithRetry('/api/telegram/recent-entries');
        if (!res || !res.ok) return;
        const data = await res.json();
        if (data.success && Array.isArray(data.entries)) {
          for (const entry of data.entries) {
            if (!processedTelegramIds.current.has(entry.id)) {
              processedTelegramIds.current.add(entry.id);
              if (entry.type === 'glucose' && entry.data?.glucoseValue) {
                handleAddGlucose({
                  timestamp: entry.timestamp || new Date().toISOString(),
                  value: entry.data.glucoseValue,
                  mealContext: entry.data.mealContext || 'random',
                  notes: `Введено через Telegram Бот: "${entry.userText || ''}"`,
                  source: 'telegram',
                });
              } else if (entry.type === 'food') {
                const xe = entry.data?.totalXE || 2.5;
                const carbs = entry.data?.totalCarbs || Math.round(xe * 12);
                handleAddFood({
                  timestamp: entry.timestamp || new Date().toISOString(),
                  mealType: 'lunch',
                  items: [
                    {
                      name: entry.data?.foodSummary || entry.userText || 'Прием пищи',
                      weightGrams: 150,
                      carbs,
                      xe,
                      calories: 220,
                    },
                  ],
                  totalCarbs: carbs,
                  totalXE: xe,
                  totalCalories: 220,
                  totalProteins: 8,
                  totalFats: 4,
                  aiAnalysis: 'Синхронизировано из Telegram бота',
                });
              } else if (entry.type === 'insulin') {
                handleAddInsulin({
                  timestamp: entry.timestamp || new Date().toISOString(),
                  type: entry.data?.insulinType || 'bolus',
                  units: entry.data?.insulinUnits || 3,
                  brand: entry.data?.insulinName || (entry.data?.insulinType === 'basal' ? 'Лантус' : 'НовоРапид'),
                  notes: `Введено через Telegram Бот: "${entry.userText || ''}"`,
                });
              }
            }
          }
        }
      } catch {
        // silent fallback
      }
    };

    syncTelegram();
    const interval = setInterval(syncTelegram, 10000);
    return () => clearInterval(interval);
  }, []);

  // Sorting readings latest first
  const sortedReadings = [...glucoseReadings].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  const latestReading = sortedReadings[0];
  const previousReading = sortedReadings[1];

  // Active Insulin on Board (IOB) for dashboard and insulin registry hub with real-time ticking
  const [iobTickTime, setIobTickTime] = useState<number>(Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setIobTickTime(Date.now());
    }, 30000); // 30s auto-refresh
    return () => clearInterval(timer);
  }, []);

  // Bolus accounting mode: 'strict_3h' vs 'tail_60m' (synced with XE calculator button)
  const [bolusAccountingMode, setBolusAccountingMode] = useState<'strict_3h' | 'tail_60m'>(() => {
    return getStoredBolusAccountingMode();
  });

  const handleBolusAccountingModeChange = useCallback((mode: 'strict_3h' | 'tail_60m') => {
    setBolusAccountingMode(mode);
    try {
      localStorage.setItem('diaba_bolus_accounting_mode', mode);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const handleModeEvent = (e: any) => {
      const mode = e?.detail;
      if (mode === 'strict_3h' || mode === 'tail_60m') {
        setBolusAccountingMode(mode);
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'diaba_bolus_accounting_mode' && (e.newValue === 'strict_3h' || e.newValue === 'tail_60m')) {
        setBolusAccountingMode(e.newValue);
      }
    };
    window.addEventListener('diaba_bolus_accounting_mode_changed' as any, handleModeEvent);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('diaba_bolus_accounting_mode_changed' as any, handleModeEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const activeIob = useMemo(() => {
    const dosesForIob = extractDosesForIOB(insulinLogs);
    return calculateActiveInsulin(dosesForIob, iobTickTime, bolusAccountingMode, profile.bolusInsulinName);
  }, [insulinLogs, iobTickTime, bolusAccountingMode, profile.bolusInsulinName]);

  // Handler functions
  const handleAddGlucose = (newReading: Omit<GlucoseReading, 'id'>) => {
    incrementUserActionsCount('log_glucose');
    const created: GlucoseReading = {
      ...newReading,
      id: `gl-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    };
    setGlucoseReadings((prev) => {
      const nextReadings = [created, ...prev.filter((p) => p.id !== created.id)];
      setTimeout(() => {
        const analysis = analyzeReadingsTrendForHypo(nextReadings, profile);
        if (analysis.hasEnoughData && (analysis.riskLevel === 'imminent_hypo' || analysis.riskLevel === 'current_hypo')) {
          triggerHypoTrendNotification(analysis, { source: 'new_glucose_reading' });
        }
      }, 150);
      return nextReadings;
    });
  };

  const handleAddFood = (newFood: Omit<FoodLog, 'id'> & { id?: string }): FoodLog => {
    incrementUserActionsCount('log_food');
    const rawFoodName = (newFood.foodName || newFood.name || newFood.dishComposition || '').trim();
    const rawXE = newFood.totalXE ?? newFood.breadUnits ?? (newFood.totalCarbs ? parseFloat((newFood.totalCarbs / 12).toFixed(1)) : (newFood.carbsGrams ? parseFloat((newFood.carbsGrams / 12).toFixed(1)) : 0));
    const rawCarbs = newFood.totalCarbs ?? newFood.carbsGrams ?? (rawXE ? Number((rawXE * 12).toFixed(1)) : 0);
    const rawCalories = newFood.totalCalories ?? newFood.calories ?? (rawCarbs ? Math.round(rawCarbs * 4) : 0);

    let finalItems = newFood.items && newFood.items.length > 0 ? newFood.items : undefined;
    if (!finalItems && rawFoodName) {
      finalItems = [
        {
          name: rawFoodName,
          weightGrams: newFood.weightGrams || 150,
          carbs: rawCarbs,
          xe: rawXE,
          calories: rawCalories,
        },
      ];
    }

    const synthesizedName = rawFoodName || (finalItems && finalItems.length > 0 ? finalItems.map((i) => i.name).join(', ') : 'Прием пищи');

    const created: FoodLog = {
      ...newFood,
      id: newFood.id || `fd-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      foodName: synthesizedName,
      name: synthesizedName,
      dishComposition: synthesizedName,
      totalXE: rawXE,
      breadUnits: rawXE,
      totalCarbs: rawCarbs,
      carbsGrams: rawCarbs,
      totalCalories: rawCalories,
      calories: rawCalories,
      items: finalItems,
    };
    setFoodLogs((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
    return created;
  };

  const handleAddInsulin = (newInsulin: Omit<InsulinLog, 'id'>) => {
    incrementUserActionsCount('log_insulin');
    const created: InsulinLog = {
      ...newInsulin,
      id: `in-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    };
    setInsulinLogs((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
  };

  const handleUpdateGlucose = (updated: GlucoseReading) => {
    setGlucoseReadings((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleDeleteGlucose = (id: string) => {
    setGlucoseReadings((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateInsulin = (updated: InsulinLog) => {
    setInsulinLogs((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleDeleteInsulin = (id: string) => {
    setInsulinLogs((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateFood = (updated: FoodLog) => {
    const rawFoodName = (updated.foodName || updated.name || updated.dishComposition || '').trim();
    const rawXE = updated.totalXE ?? updated.breadUnits ?? (updated.totalCarbs ? parseFloat((updated.totalCarbs / 12).toFixed(1)) : (updated.carbsGrams ? parseFloat((updated.carbsGrams / 12).toFixed(1)) : 0));
    const rawCarbs = updated.totalCarbs ?? updated.carbsGrams ?? (rawXE ? Number((rawXE * 12).toFixed(1)) : 0);
    const rawCalories = updated.totalCalories ?? updated.calories ?? (rawCarbs ? Math.round(rawCarbs * 4) : 0);

    let finalItems = updated.items && updated.items.length > 0 ? updated.items : undefined;
    if (!finalItems && rawFoodName) {
      finalItems = [
        {
          name: rawFoodName,
          weightGrams: updated.weightGrams || 150,
          carbs: rawCarbs,
          xe: rawXE,
          calories: rawCalories,
        },
      ];
    }

    const synthesizedName = rawFoodName || (finalItems && finalItems.length > 0 ? finalItems.map((i) => i.name).join(', ') : 'Прием пищи');

    const normalized: FoodLog = {
      ...updated,
      foodName: synthesizedName,
      name: synthesizedName,
      dishComposition: synthesizedName,
      totalXE: rawXE,
      breadUnits: rawXE,
      totalCarbs: rawCarbs,
      carbsGrams: rawCarbs,
      totalCalories: rawCalories,
      calories: rawCalories,
      items: finalItems,
    };

    setFoodLogs((prev) => prev.map((item) => (item.id === normalized.id ? normalized : item)));
  };

  const handleDeleteFood = (id: string) => {
    setFoodLogs((prev) => prev.filter((item) => item.id !== id));
  };

  const handleReadingExtractedFromOCR = (value: number, notes?: string) => {
    handleAddGlucose({
      timestamp: new Date().toISOString(),
      value,
      mealContext: 'random',
      notes: notes || 'Распознано с камеры глюкометра (OCR)',
      source: 'ocr',
    });
  };

  const { theme } = useTheme();
  const isLight = theme === 'light';
  const isAdmin = initialIsAdmin;

  return (
    <div className={`min-h-screen ${isLight ? 'bg-[#f8fafc] text-slate-900' : 'bg-[#091117] text-slate-100'} font-sans selection:bg-teal-500 selection:text-slate-950 flex flex-col transition-colors duration-200`}>
      {/* Optional Telegram WebApp Header Banner */}
      {isTelegramWebApp && (
        <div
          className="bg-sky-600/90 text-white text-xs py-1.5 px-4 text-center font-medium flex items-center justify-center gap-2 shadow-md safe-top-header"
          style={{
            paddingTop: 'max(6px, calc(env(safe-area-inset-top, 0px) + 4px), calc(var(--tg-safe-area-inset-top, 0px) + 4px))'
          }}
        >
          <Bot className="w-4 h-4" />
          <span>
            {language === 'ru'
              ? 'Вы находитесь в Telegram WebApp режиме (@DiabaAIBot)'
              : 'You are currently in Telegram WebApp mode (@DiabaAIBot)'}
          </span>
        </div>
      )}

      {/* Demo Sandbox Alert Banner if Demo Mode Active */}
      <DemoModeBanner isLight={isLight} />

      {/* Main Sticky Navigation */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenAddModal={() => setIsAddModalOpen(true)}
        profile={profile}
        isTelegramWebApp={isTelegramWebApp}
        setIsTelegramWebApp={setIsTelegramWebApp}
        subscription={subscription}
        onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
        onOpenSupportChat={() => setIsSupportChatOpen(true)}
        onOpenPrivacyPolicy={() => setIsPrivacyModalOpen(true)}
        pendingPaymentsCount={paymentRequests.filter((r) => r.status === 'pending' && r.paymentMethod !== 'yookassa').length}
        onOpenSportCalculator={() => setActiveTab('sport')}
        pinnedTabIds={pinnedTabIds}
        onUpdatePinned={setPinnedTabIds}
        onOpenFirstVisitTabModal={() => setIsFirstVisitTabModalOpen(true)}
        onStartDemoTour={() => setIsDemoTourOpen(true)}
        onOpenVoiceDiary={() => setIsVoiceDiaryOpen(true)}
        onOpenLiveVoiceAssistant={() => {
          void unlockWebAudio();
          setIsLiveVoiceAssistantOpen(true);
        }}
        onOpenBluetooth={() => setIsBluetoothModalOpen(true)}
        plansConfig={plansConfig}
        unreadChatCount={chatUnreadCount}
      />

      {/* Main Content Area */}
      <main
        id="main-app-content"
        className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 space-y-6"
      >
        {/* YooKassa Auto-Activation Celebration Banner */}
        {yooKassaSuccessBanner && (
          <div className="bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-blue-500/20 border border-emerald-500/50 rounded-2xl p-4 shadow-lg text-emerald-200 text-xs flex items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="font-black text-white text-sm">
                  {language === 'en' ? '🎉 Payment via YooKassa succeeded!' : '🎉 Оплата через ЮKassa прошла успешно!'}
                </div>
                <div className="text-emerald-300">
                  {language === 'en' ? (
                    <>Plan <span className="font-bold text-white">{yooKassaSuccessBanner.planName}</span> has been automatically activated without waiting list.</>
                  ) : (
                    <>Тариф <span className="font-bold text-white">{yooKassaSuccessBanner.planName}</span> автоматически активирован без листа ожидания.</>
                  )}
                  {yooKassaSuccessBanner.expiresAt && (
                    <span className="ml-1 text-slate-300">
                      {language === 'en'
                        ? `Valid until: ${new Date(yooKassaSuccessBanner.expiresAt).toLocaleDateString('en-US')}`
                        : `Срок действия: до ${new Date(yooKassaSuccessBanner.expiresAt).toLocaleDateString('ru-RU')}`}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              onClick={() => setYooKassaSuccessBanner(null)}
              className="text-slate-400 hover:text-white px-2 py-1 rounded-lg hover:bg-slate-800 text-xs font-bold shrink-0"
            >
              {language === 'en' ? '✕ Close' : '✕ Закрыть'}
            </button>
          </div>
        )}

        {/* Broadcast System Banner (if sent by Admin) */}
        {broadcastMessage && (
          <div className="bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-teal-500/20 border border-amber-500/50 rounded-2xl p-4 shadow-lg text-amber-200 text-xs flex items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-semibold">{broadcastMessage}</span>
            </div>
            <button
              onClick={() => setBroadcastMessage(null)}
              className="text-slate-400 hover:text-white px-2 py-0.5 rounded-md hover:bg-slate-800"
            >
              ✕
            </button>
          </div>
        )}

        {/* TAB 1: DASHBOARD / DIARY (ADAPTED FOR TYPE 1 / TYPE 2 - KEPT MOUNTED FOR INSTANT 0ms TAB SWITCHING) */}
        <div className={activeTab === 'dashboard' ? 'block' : 'hidden'}>
          {profile.diabetesType === 'type2' ? (
            <Type2DashboardView
              profile={profile}
              glucoseReadings={glucoseReadings}
              onAddGlucose={handleAddGlucose}
              onDeleteGlucose={handleDeleteGlucose}
              foodLogs={foodLogs}
              onAddFood={handleAddFood}
              onDeleteFood={handleDeleteFood}
              onUpdateProfile={setProfile}
              insulinLogs={insulinLogs}
              isLight={isLight}
            />
          ) : (
            <div className="space-y-6">
              {/* Contour Primary Glucose Card */}
              <GlucoseCard
                latestReading={latestReading}
                previousReading={previousReading}
                profile={profile}
                insulinLogs={insulinLogs}
                onOpenAddModal={() => setIsAddModalOpen(true)}
                onOpenOCR={() => setIsOCROpen(true)}
                onOpenFoodScanner={() => setIsFoodScannerOpen(true)}
                onOpenSportCalculator={() => setActiveTab('sport')}
                onOpenBluetooth={() => setIsBluetoothModalOpen(true)}
                bolusAccountingMode={bolusAccountingMode}
              />

              {/* Active Insulin on Board (IOB) Clinical Widget */}
              <ActiveInsulinWidget
                iob={activeIob}
                accountingMode={bolusAccountingMode}
                bolusBrand={profile.bolusInsulinName}
                language={language as 'ru' | 'en'}
                isLight={isLight}
              />

              {/* Combined Recent Diary Log Stream with Insulin, Glucose, Food & Inline Editing */}
              <RecentDiaryStream
                readings={glucoseReadings}
                insulinLogs={insulinLogs}
                foodLogs={foodLogs}
                profile={profile}
                onOpenAddModal={() => setIsAddModalOpen(true)}
                onUpdateGlucose={handleUpdateGlucose}
                onDeleteGlucose={handleDeleteGlucose}
                onUpdateInsulin={handleUpdateInsulin}
                onDeleteInsulin={handleDeleteInsulin}
                onUpdateFood={handleUpdateFood}
                onDeleteFood={handleDeleteFood}
              />

              {/* Contour Weekly Timeline Strip */}
              <WeeklyChartStrip readings={glucoseReadings} profile={profile} />

              {/* AI Daily Insights Banner */}
              <AIInsightsPanel
                readings={glucoseReadings}
                foodLogs={foodLogs}
                profile={profile}
                subscription={subscription}
                plansConfig={plansConfig}
                onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
              />

              {/* Stats Summary Grid (7, 14, 30, 90 days & HbA1c) */}
              <StatsSummaryGrid readings={glucoseReadings} profile={profile} />

              {/* Export Section */}
              <ExportPanel
                readings={glucoseReadings}
                foodLogs={foodLogs}
                insulinLogs={insulinLogs}
                profile={profile}
                subscription={subscription}
                plansConfig={plansConfig}
                onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
              />
            </div>
          )}
        </div>

        {/* TAB: PREDIABETES PREVENTION CENTER */}
        {activeTab === 'prediabetes' && (
          <PrediabetesPanel
            onOpenAiChat={(initialPrompt) => {
              if (initialPrompt) {
                setPendingAIPrompt(initialPrompt);
              }
              setActiveTab('ai_chat');
            }}
          />
        )}

        {/* TAB: CALORIE & WEIGHT CONTROL */}
        {activeTab === 'calories' && (
          <CalorieControlView
            userProfile={profile}
            subscription={subscription}
            plansConfig={plansConfig}
            onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
            onOpenSportCalculator={() => setActiveTab('sport')}
            openAddMealTrigger={calorieAddMealTrigger}
            onAddFoodToDiary={handleAddFood}
          />
        )}

        {/* TAB 2: FOOD CALCULATOR & XE */}
        <div className={activeTab === 'food_calculator' ? 'block' : 'hidden'}>
          <FoodXETracker
            foodLogs={foodLogs}
            onAddFoodLog={handleAddFood}
            onUpdateFoodLog={handleUpdateFood}
            onAddGlucose={handleAddGlucose}
            onAddInsulin={handleAddInsulin}
            profile={profile}
            latestGlucose={latestReading}
            glucoseReadings={glucoseReadings}
            insulinLogs={insulinLogs}
            subscription={subscription}
            plansConfig={plansConfig}
            onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
            onNavigateToSettings={() => setActiveTab('settings')}
            bolusAccountingMode={bolusAccountingMode}
            onBolusAccountingModeChange={handleBolusAccountingModeChange}
            onUpdateProfile={setProfile}
            onOpenAddModal={() => {
              setAddModalInitialMealContext(undefined);
              setAddModalInitialTab(undefined);
              setIsAddModalOpen(true);
            }}
            isAdmin={isAdmin}
          />
        </div>

        {/* TAB: SPORT & GLYCEMIA (MET 1.0) */}
        {activeTab === 'sport' && (
          <SportActivityCalculatorModal
            isInline={true}
            isOpen={true}
            onClose={() => setActiveTab('dashboard')}
            profile={profile}
            subscription={subscription}
            plansConfig={plansConfig}
            glucoseReadings={glucoseReadings}
            onAddGlucoseReading={handleAddGlucose}
            onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
            onAskAI={(prompt) => {
              setPendingAIPrompt(prompt);
              setActiveTab('ai_chat');
            }}
            onLogActivity={(activity, duration, burnedCalories, xe, drop) => {
              const actName = (activity as any).name_en || (activity as any).name_ru || (activity as any).name || 'Sport';
              handleAddFood({
                timestamp: new Date().toISOString(),
                items: [
                  {
                    name: `🏃 ${actName} (${duration} min)`,
                    weightGrams: duration,
                    carbs: 0,
                    breadUnits: -xe,
                    calories: burnedCalories,
                    xe: -xe,
                  }
                ],
                totalXE: -xe,
                totalCarbs: 0,
                breadUnits: -xe,
                aiAnalysis: `Sport: ${actName}, MET ${(activity as any).met || 1.0}. Burned ~${burnedCalories} kcal, equivalent to -${xe} BU. Projected glucose drop: -${drop} mmol/L.`,
              });
            }}
          />
        )}

        {/* TAB: CLINICAL INSULIN REGISTRY & IOB CENTER */}
        {activeTab === 'insulin' && (
          <InsulinHubView
            insulinLogs={insulinLogs}
            profile={profile}
            subscription={subscription}
            plansConfig={plansConfig}
            onOpenAddModal={() => setIsAddModalOpen(true)}
            onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
            language={language as 'ru' | 'en'}
          />
        )}

        {/* TAB 3: AI CHAT */}
        {activeTab === 'ai_chat' && (
          <AIChatPanel
            profile={profile}
            onUpdateProfile={setProfile}
            glucoseReadings={glucoseReadings}
            foodLogs={foodLogs}
            insulinLogs={insulinLogs}
            subscription={subscription}
            plansConfig={plansConfig}
            onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
            onOpenSportCalculator={() => setActiveTab('sport')}
            initialPrompt={pendingAIPrompt}
            onClearInitialPrompt={() => setPendingAIPrompt(null)}
            onOpenVoiceDiary={() => setIsVoiceDiaryOpen(true)}
            onOpenLiveVoiceAssistant={() => {
              void unlockWebAudio();
              setIsLiveVoiceAssistantOpen(true);
            }}
          />
        )}

        {/* TAB 4: STATS & INTERACTIVE CHARTS */}
        {activeTab === 'stats' && (
          <div className="space-y-6">
            <InteractiveCharts readings={glucoseReadings} profile={profile} />
            <StatsSummaryGrid readings={glucoseReadings} profile={profile} />
          </div>
        )}

        {/* TAB 5: TELEGRAM BOT INTEGRATION */}
        {activeTab === 'telegram_bot' && (
          <TelegramBotPanel
            onAddGlucose={handleAddGlucose}
            onAddFood={handleAddFood}
            onAddInsulin={handleAddInsulin}
            subscription={subscription}
            plansConfig={plansConfig}
            onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
          />
        )}

        {/* TAB 6: SETTINGS */}
        {activeTab === 'settings' && (
          <SettingsPanel
            profile={profile}
            onUpdateProfile={setProfile}
            glucoseReadings={glucoseReadings}
            foodLogs={foodLogs}
            insulinLogs={insulinLogs}
            onImportFullBackup={handleImportFullBackup}
            onOpenFirstVisitTabModal={() => setIsFirstVisitTabModalOpen(true)}
            onStartDemoTour={() => setIsDemoTourOpen(true)}
          />
        )}

        {/* TAB 7: ADMIN PANEL (Account: wowodoley@gmail.com / uchinserg@gmail.com) */}
        {activeTab === 'admin' && (
          isAdmin ? (
            <AdminPanel
              profile={profile}
              subscription={subscription}
              onUpdateSubscription={handleUpdateSubscription}
              glucoseReadings={glucoseReadings}
              foodLogs={foodLogs}
              insulinLogs={insulinLogs}
              onPurgeOldData={handlePurgeOldData}
              broadcastMessage={broadcastMessage}
              setBroadcastMessage={setBroadcastMessage}
              plansConfig={plansConfig}
              onUpdatePlansConfig={handleUpdatePlansConfig}
              sbpRequisites={sbpRequisites}
              onUpdateSbpRequisites={handleUpdateSbpRequisites}
              paymentRequests={paymentRequests}
              onApprovePayment={handleApprovePayment}
              onRejectPayment={handleRejectPayment}
              onDeletePaymentRequest={handleDeletePaymentRequest}
              onAddPaymentRequest={handleAddPaymentRequest}
              onRefreshPaymentRequests={handleRefreshPaymentRequests}
              pendingSupportTarget={pendingAdminSupportTarget}
              onConsumePendingSupportTarget={() => setPendingAdminSupportTarget(null)}
            />
          ) : (
            <div className={`p-8 text-center ${isLight ? 'bg-white border-slate-200 shadow-xl' : 'bg-slate-900/60 border-slate-800'} rounded-3xl border space-y-4 max-w-lg mx-auto my-12`}>
              <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h2 className={`text-lg font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                {language === 'ru' ? 'Доступ ограничен' : 'Access Restricted'}
              </h2>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'} leading-relaxed`}>
                {language === 'ru'
                  ? 'Панель управления доступна только для назначенных администраторов.'
                  : 'Control panel is only available to appointed administrators.'}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-bold rounded-xl text-xs hover:brightness-110 transition shadow-md cursor-pointer"
              >
                {language === 'ru' ? 'Вернуться на Главную' : 'Back to Dashboard'}
              </button>
            </div>
          )
        )}

        {/* TAB: COMMUNITY USER-TO-USER CHAT (WITH FULL ADMIN CONTROL) */}
        {activeTab === 'community_chat' && (
          <CommunityChatView
            userProfile={profile}
            theme={theme}
            language={language}
            onNavigateToSettings={() => setActiveTab('settings')}
            onOpenSupportChatWithUser={handleOpenSupportChatWithUser}
          />
        )}
      </main>

      {/* Footer - Hidden in Community Chat to maximize chat view height */}
      {activeTab !== 'community_chat' && (
        <footer className={`border-t ${isLight ? 'border-slate-200 bg-white text-slate-600 shadow-sm' : 'border-slate-800/80 bg-[#0d161d] text-slate-400'} pt-6 pb-24 px-4 text-xs mt-12 transition-colors duration-200`}>
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-500" />
                <span className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>DiabaAI</span>
                <span>
                  {language === 'ru'
                    ? '— ИИ Дневник диабета'
                    : '— AI Diabetes Diary'}
                </span>
              </div>

              <span className={`hidden sm:inline ${isLight ? 'text-slate-300' : 'text-slate-700'}`}>|</span>

              {/* Privacy Policy Link */}
              <button
                type="button"
                onClick={() => setIsPrivacyModalOpen(true)}
                className="text-teal-600 dark:text-teal-400 hover:underline transition flex items-center gap-1 font-medium cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{language === 'ru' ? 'Политика конфиденциальности' : 'Privacy Policy'}</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <ThemeToggle variant="header" />
              <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} flex items-center gap-1`}>
                <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  {language === 'ru'
                    ? 'Рекомендации являются информационными и не заменяют консультацию эндокринолога.'
                    : 'Recommendations are informational and do not replace consultation with an endocrinologist.'}
                </span>
              </p>
            </div>
          </div>
        </footer>
      )}

      {/* Floating Action Button (FAB) for Quick Add Entry - Centered & Fixed (Hidden in Community Chat to free up screen space) */}
      {activeTab !== 'community_chat' && (
        <button
          id="mobile-fab-add-entry"
          type="button"
          onClick={() => {
            try {
              if (typeof navigator !== 'undefined' && navigator.vibrate) {
                navigator.vibrate([20, 30, 20]);
              }
            } catch (e) {}

            if (activeTab === 'calories') {
              setCalorieAddMealTrigger(Date.now());
            } else {
              setAddModalInitialMealContext(undefined);
              setAddModalInitialTab(undefined);
              setIsAddModalOpen(true);
            }
          }}
          aria-label={language === 'ru' ? (activeTab === 'calories' ? 'Записать еду' : 'Добавить новую запись') : (activeTab === 'calories' ? 'Add meal' : 'Add new entry')}
          title={language === 'ru' ? (activeTab === 'calories' ? 'Записать еду' : 'Добавить новую запись') : (activeTab === 'calories' ? 'Add meal' : 'Add new entry')}
          className="group !fixed bottom-5 left-0 right-0 mx-auto !z-50 w-14 h-14 rounded-full bg-gradient-to-tr from-emerald-500 via-teal-500 to-teal-400 text-slate-950 flex items-center justify-center shadow-2xl shadow-teal-500/40 border-2 border-white/40 dark:border-teal-300/40 cursor-pointer focus:outline-none focus:ring-4 focus:ring-teal-400/40 select-none animate-fab-pulse"
        >
          <Plus className="w-7 h-7 stroke-[2.75] transition-transform duration-300 group-hover:rotate-90 group-active:rotate-180" />
        </button>
      )}

      {/* Entry Modal */}
      <AddEntryModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setAddModalInitialMealContext(undefined);
          setAddModalInitialTab(undefined);
        }}
        onAddGlucose={handleAddGlucose}
        onAddFood={handleAddFood}
        onAddInsulin={handleAddInsulin}
        profile={profile}
        insulinLogs={insulinLogs}
        initialMealContext={addModalInitialMealContext}
        initialTab={addModalInitialTab}
        onOpenVoiceDiary={() => setIsVoiceDiaryOpen(true)}
        onOpenBluetooth={() => setIsBluetoothModalOpen(true)}
        onOpenOCR={() => {
          setIsAddModalOpen(false);
          setIsOCROpen(true);
        }}
        onNavigateToSettings={() => {
          setIsAddModalOpen(false);
          setActiveTab('settings');
        }}
      />

      {/* Glucometer OCR Modal */}
      <GlucometerOCRModal
        isOpen={isOCROpen}
        onClose={() => setIsOCROpen(false)}
        onReadingExtracted={handleReadingExtractedFromOCR}
        subscription={subscription}
        plansConfig={plansConfig}
        onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
      />

      {/* Bluetooth Wireless Glucometer Modal (Satellite Online, Contour, Accu-Chek) */}
      <BluetoothGlucometerModal
        isOpen={isBluetoothModalOpen}
        onClose={() => setIsBluetoothModalOpen(false)}
        onSaveReadings={(readings) => {
          readings.forEach((r) => {
            handleAddGlucose({
              value: r.value,
              mealContext: r.mealContext,
              timestamp: r.timestamp,
              notes: r.notes,
            });
          });
        }}
      />

      {/* AI Food Scanner Modal */}
      <AIFoodScannerModal
        isOpen={isFoodScannerOpen}
        onClose={() => setIsFoodScannerOpen(false)}
        onFoodAnalyzed={(log, newItems) => {
          handleAddFood(log);
          const finalItems = newItems && newItems.length > 0 ? newItems : log.items;
          const queryText = finalItems.map((i) => `${i.name} ${i.weightGrams}г`).join(', ');
          savePortionToStorage({
            items: finalItems,
            foodQuery: queryText,
            aiNote: log.aiAnalysis || 'Распознано ИИ по фото',
            source: 'ai_photo',
          });
          setActiveTab('food_calculator');
        }}
        onApplyToCalculator={(analyzedItems, note) => {
          const queryText = analyzedItems.map((i) => `${i.name} ${i.weightGrams}г`).join(', ');
          savePortionToStorage({
            items: analyzedItems,
            foodQuery: queryText,
            aiNote: note || 'Распознано ИИ по фото',
            source: 'ai_photo',
          });
          setActiveTab('food_calculator');
        }}
        profile={profile}
        subscription={subscription}
        plansConfig={plansConfig}
        onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
      />

      {/* Subscription & Payment Modal */}
      <SubscriptionModal
        isOpen={isSubscriptionModalOpen}
        onClose={() => setIsSubscriptionModalOpen(false)}
        subscription={subscription}
        onUpdateSubscription={handleUpdateSubscription}
        telegramUser={telegramUser}
        plansConfig={plansConfig}
        sbpRequisites={sbpRequisites}
        onAddPaymentRequest={handleAddPaymentRequest}
      />

      {/* 24/7 Support & Feedback Chat Modal */}
      <SupportChatModal
        isOpen={isSupportChatOpen}
        onClose={() => setIsSupportChatOpen(false)}
        profile={profile}
        onUpdateProfile={setProfile}
        subscription={subscription}
        onNavigateToAdminChat={() => setActiveTab('admin')}
      />

      {/* Privacy Policy Modal (152-FZ / RuStor) */}
      <PrivacyPolicyModal
        isOpen={isPrivacyModalOpen}
        onClose={() => setIsPrivacyModalOpen(false)}
      />

      {/* Voice Diary Modal (Voice input with smart parsing & XE calculator sync) */}
      <VoiceDiaryModal
        isOpen={isVoiceDiaryOpen}
        onClose={() => setIsVoiceDiaryOpen(false)}
        onAddGlucose={handleAddGlucose}
        onAddFood={handleAddFood}
        onAddInsulin={handleAddInsulin}
        profile={profile}
        onNavigateToCalculator={() => {
          setIsVoiceDiaryOpen(false);
          setActiveTab('food_calculator');
        }}
        subscription={subscription}
        plansConfig={plansConfig}
        onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
      />

      {/* Realtime Interactive Live Voice Assistant Modal (Gemini Live API) */}
      <LiveVoiceAssistantModal
        isOpen={isLiveVoiceAssistantOpen}
        onClose={() => setIsLiveVoiceAssistantOpen(false)}
        profile={profile}
        glucoseReadings={glucoseReadings}
        foodLogs={foodLogs}
        insulinLogs={insulinLogs}
        onAddGlucose={handleAddGlucose}
        onAddFood={handleAddFood}
        onAddInsulin={handleAddInsulin}
        onOpenVoiceDiary={() => setIsVoiceDiaryOpen(true)}
        subscription={subscription}
        plansConfig={plansConfig}
        onOpenSubscriptionModal={() => setIsSubscriptionModalOpen(true)}
      />

      {/* 2-Hour Postprandial Glucose Reminder Global Alert Modal */}
      <GlucoseTimerAlertModal
        onOpenAddGlucoseModal={() => {
          setAddModalInitialMealContext('after_2h');
          setAddModalInitialTab('glucose');
          setIsAddModalOpen(true);
        }}
      />

      {/* First-Visit Tab Setup Onboarding Modal */}
      <FirstVisitTabModal
        isOpen={isFirstVisitTabModalOpen}
        onClose={() => {
          setIsFirstVisitTabModalOpen(false);
          try {
            if (!localStorage.getItem(DEMO_TOUR_COMPLETED_KEY)) {
              setTimeout(() => setIsDemoTourOpen(true), 400);
            }
          } catch {
            // ignore
          }
        }}
        onApplyConfig={(newPinned, targetActiveTab) => {
          setPinnedTabIds(newPinned);
          savePinnedTabIds(newPinned);
          if (targetActiveTab) {
            setActiveTab(targetActiveTab);
          }
          setIsFirstVisitTabModalOpen(false);
          try {
            if (!localStorage.getItem(DEMO_TOUR_COMPLETED_KEY)) {
              setTimeout(() => setIsDemoTourOpen(true), 400);
            }
          } catch {
            // ignore
          }
        }}
        isAdmin={isAdmin}
      />

      {/* Interactive Demo Tour Guide with hints for new users */}
      <DemoTourGuide
        isOpen={isDemoTourOpen}
        onClose={() => setIsDemoTourOpen(false)}
        onSelectTab={(tab) => setActiveTab(tab)}
        currentActiveTab={activeTab}
      />

      {/* Onboarding Diabetes Type Selection Modal */}
      <InitialDiabetesTypeModal
        isOpen={isInitialTypeModalOpen}
        onClose={() => {
          setIsInitialTypeModalOpen(false);
          try {
            localStorage.setItem('diaba_type_onboarding_shown', 'true');
          } catch {}
        }}
        onSelectType={(selectedType) => {
          setProfile((prev) => {
            const updated = { ...prev, diabetesType: selectedType };
            saveUserProfile(updated);
            return updated;
          });
          setIsInitialTypeModalOpen(false);
          try {
            localStorage.setItem('diaba_type_onboarding_shown', 'true');
          } catch {}
        }}
        currentType={profile.diabetesType || 'type1'}
      />

      {/* In-App Floating Notification Banner for Community Chat */}
      <CommunityChatInAppBanner
        isChatTabActive={activeTab === 'community_chat'}
        onOpenChat={() => setActiveTab('community_chat')}
        theme={theme}
        language={language}
      />

      {/* Fly-to-Diary Particle Animation Overlay */}
      <FlyToDiaryOverlay />
    </div>
  );
}


export default App;
