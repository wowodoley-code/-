import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ActiveTab, UserProfile, UserSubscription, PlanConfig } from '../types';
import { checkIsAdminUser, syncAuthorizedAdminEmailsFromServer, isFeatureEnabledInUserPlan } from '../data/plansData';
import { useTranslation } from '../i18n/LanguageContext';
import { LanguageDropdown } from './LanguageDropdown';
import { ThemeToggle } from './ThemeToggle';
import { ZoomControl } from './ZoomControl';
import { PWAInstallButton } from './PWAInstallButton';
import { useTheme } from '../context/ThemeContext';
import { 
  Activity, 
  PlusCircle, 
  Utensils, 
  BarChart3, 
  Send, 
  Settings, 
  Sparkles,
  Crown,
  Zap,
  ShieldCheck,
  CreditCard,
  ExternalLink,
  MoreVertical,
  MoreHorizontal,
  Globe,
  X,
  RefreshCw,
  Headphones,
  MessageSquare,
  Dumbbell,
  ShieldAlert,
  Flame,
  SlidersHorizontal,
  Pin,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Check,
  Compass,
  Syringe,
  Mic,
  Bluetooth,
  Lock
} from 'lucide-react';
import {
  ALL_NAV_TABS,
  NavTabId,
  NavTabDef,
  DEFAULT_PINNED_TAB_IDS,
  loadPinnedTabIds,
  savePinnedTabIds
} from '../utils/navTabsConfig';
import { TabManagerModal } from './navigation/TabManagerModal';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenAddModal: () => void;
  profile: UserProfile;
  isTelegramWebApp: boolean;
  setIsTelegramWebApp: (val: boolean) => void;
  subscription: UserSubscription;
  onOpenSubscriptionModal: () => void;
  onOpenSupportChat: () => void;
  onOpenPrivacyPolicy?: () => void;
  pendingPaymentsCount?: number;
  onOpenSportCalculator?: () => void;
  pinnedTabIds?: NavTabId[];
  onUpdatePinned?: (newPinned: NavTabId[]) => void;
  onOpenFirstVisitTabModal?: () => void;
  onStartDemoTour?: () => void;
  onOpenVoiceDiary?: () => void;
  onOpenLiveVoiceAssistant?: () => void;
  onOpenBluetooth?: () => void;
  plansConfig?: PlanConfig[];
  unreadChatCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onOpenAddModal,
  profile,
  isTelegramWebApp,
  setIsTelegramWebApp,
  subscription,
  onOpenSubscriptionModal,
  onOpenSupportChat,
  onOpenPrivacyPolicy,
  pendingPaymentsCount = 0,
  onOpenSportCalculator,
  pinnedTabIds: propsPinnedTabIds,
  onUpdatePinned: propsOnUpdatePinned,
  onOpenFirstVisitTabModal,
  onStartDemoTour,
  onOpenVoiceDiary,
  onOpenLiveVoiceAssistant,
  onOpenBluetooth,
  plansConfig,
  unreadChatCount = 0,
}) => {
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [adminListTick, setAdminListTick] = useState(0);

  useEffect(() => {
    const onAdminListUpdated = () => setAdminListTick((v) => v + 1);
    window.addEventListener('diaba:admin-list-updated', onAdminListUpdated);
    return () => window.removeEventListener('diaba:admin-list-updated', onAdminListUpdated);
  }, []);

  const isAdmin = useMemo(
    () => checkIsAdminUser(profile),
    [profile, profile.email, adminListTick]
  );

  const isLiveVoiceUnlocked = useMemo(
    () => isAdmin || isFeatureEnabledInUserPlan(subscription, plansConfig, 'live_voice_assistant'),
    [isAdmin, subscription, plansConfig]
  );

  const isVoiceDiaryUnlocked = useMemo(
    () => isAdmin || isFeatureEnabledInUserPlan(subscription, plansConfig, 'voice_diary'),
    [isAdmin, subscription, plansConfig]
  );

  // Lock body scroll and listen for Escape key when side drawer is open
  useEffect(() => {
    if (isMobileMenuOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setIsMobileMenuOpen(false);
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isMobileMenuOpen]);

  const navScrollRef = useRef<HTMLElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isDraggingNav, setIsDraggingNav] = useState(false);
  const dragStartXRef = useRef(0);
  const dragScrollLeftRef = useRef(0);
  const hasDraggedRef = useRef(false);
  const lastXRef = useRef(0);
  const lastTimeRef = useRef(0);
  const velocityRef = useRef(0);
  const momentumAnimRef = useRef<number | null>(null);

  // Pinned nav tabs state (prefer props if provided from App)
  const [internalPinnedTabIds, setInternalPinnedTabIds] = useState<NavTabId[]>(() => loadPinnedTabIds(isAdmin));
  const pinnedTabIds = propsPinnedTabIds ?? internalPinnedTabIds;

  const [isTabManagerOpen, setIsTabManagerOpen] = useState(false);
  const [isQuickTabManagerOpen, setIsQuickTabManagerOpen] = useState(false);
  const [isDesktopTabsOpen, setIsDesktopTabsOpen] = useState(false);
  const desktopTabsDropdownRef = useRef<HTMLDivElement>(null);

  // Close desktop tabs dropdown on outside click or Escape key
  useEffect(() => {
    if (!isDesktopTabsOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        desktopTabsDropdownRef.current &&
        !desktopTabsDropdownRef.current.contains(event.target as Node)
      ) {
        setIsDesktopTabsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDesktopTabsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDesktopTabsOpen]);

  // Sync pinned tabs changes
  const handleUpdatePinned = (newPinned: NavTabId[]) => {
    setInternalPinnedTabIds(newPinned);
    savePinnedTabIds(newPinned);
    propsOnUpdatePinned?.(newPinned);
  };

  const handleApplyPreset = (presetIds: NavTabId[]) => {
    const available = ALL_NAV_TABS.filter((tab) => !tab.adminOnly || isAdmin);
    const filtered = presetIds.filter((id) => available.some((t) => t.id === id));
    handleUpdatePinned(filtered);
  };

  const handleMoveToMenu = (tabId: NavTabId) => {
    if (pinnedTabIds.length <= 1) {
      alert(
        language === 'ru'
          ? 'На передней панели должна оставаться хотя бы 1 кнопка!'
          : 'At least one button must remain on the front panel!'
      );
      return;
    }
    const next = pinnedTabIds.filter((id) => id !== tabId);
    handleUpdatePinned(next);
  };

  const handleMoveToPanel = (tabId: NavTabId) => {
    if (!pinnedTabIds.includes(tabId)) {
      const next = [...pinnedTabIds, tabId];
      handleUpdatePinned(next);
    }
  };

  const availableTabs = useMemo(
    () => ALL_NAV_TABS.filter((tab) => !tab.adminOnly || isAdmin),
    [isAdmin]
  );
  // Pinned tabs list (memoized to keep positions stable without unexpected jumping)
  const pinnedTabs = useMemo(
    () => availableTabs.filter((tab) => pinnedTabIds.includes(tab.id)),
    [availableTabs, pinnedTabIds]
  );
  const menuTabs = useMemo(
    () => availableTabs.filter((tab) => !pinnedTabIds.includes(tab.id) && tab.id !== 'settings'),
    [availableTabs, pinnedTabIds]
  );
  const desktopSecondaryTabs = useMemo(
    () => availableTabs.filter((tab) => !pinnedTabIds.includes(tab.id)),
    [availableTabs, pinnedTabIds]
  );
  const activeNavTab = useMemo(
    () => availableTabs.find((tab) => tab.activeTab === activeTab) || availableTabs[0],
    [availableTabs, activeTab]
  );
  const totalNavAlerts = useMemo(() => {
    let total = 0;
    if (isAdmin && pendingPaymentsCount > 0 && activeTab !== 'admin') {
      total += pendingPaymentsCount;
    }
    if (unreadChatCount > 0 && activeTab !== 'community_chat') {
      total += unreadChatCount;
    }
    return total;
  }, [isAdmin, pendingPaymentsCount, unreadChatCount, activeTab]);

  // Check scroll capability of nav bar
  const checkNavScroll = () => {
    const el = navScrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 6);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 6);
  };

  // Auto-scroll active tab into view in nav bar
  useEffect(() => {
    if (!activeTab || !navScrollRef.current) return;
    const timer = setTimeout(() => {
      const activeBtn = navScrollRef.current?.querySelector(`[data-nav-active="true"]`) as HTMLElement | null;
      if (activeBtn && navScrollRef.current) {
        const container = navScrollRef.current;
        const containerRect = container.getBoundingClientRect();
        const btnRect = activeBtn.getBoundingClientRect();
        const scrollTarget =
          container.scrollLeft + (btnRect.left - containerRect.left) - (container.clientWidth / 2) + (btnRect.width / 2);
        container.scrollTo({ left: Math.max(0, scrollTarget), behavior: 'smooth' });
        checkNavScroll();
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [activeTab]);

  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return;

    checkNavScroll();

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
        // Smooth direct horizontal scroll via vertical mouse wheel
        e.preventDefault();
        el.scrollLeft += e.deltaY;
        checkNavScroll();
      } else if (Math.abs(e.deltaX) > 0) {
        checkNavScroll();
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('scroll', checkNavScroll, { passive: true });
    window.addEventListener('resize', checkNavScroll);

    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('scroll', checkNavScroll);
      window.removeEventListener('resize', checkNavScroll);
    };
  }, [pinnedTabs.length, availableTabs.length]);

  // Clean up momentum animation on unmount
  useEffect(() => {
    return () => {
      if (momentumAnimRef.current) {
        cancelAnimationFrame(momentumAnimRef.current);
      }
    };
  }, []);

  const scrollNav = (direction: 'left' | 'right') => {
    const el = navScrollRef.current;
    if (!el) return;
    const step = 200;
    el.scrollBy({
      left: direction === 'left' ? -step : step,
      behavior: 'smooth',
    });
    setTimeout(checkNavScroll, 300);
  };

  // Mouse drag handlers for free fluid navigation
  const handleNavMouseDown = (e: React.MouseEvent) => {
    const el = navScrollRef.current;
    if (!el) return;
    if (momentumAnimRef.current) {
      cancelAnimationFrame(momentumAnimRef.current);
      momentumAnimRef.current = null;
    }
    setIsDraggingNav(true);
    hasDraggedRef.current = false;
    dragStartXRef.current = e.pageX;
    dragScrollLeftRef.current = el.scrollLeft;
    lastXRef.current = e.pageX;
    lastTimeRef.current = performance.now();
    velocityRef.current = 0;
  };

  // Global mousemove and mouseup listeners while dragging for uninterrupted free scrolling
  useEffect(() => {
    if (!isDraggingNav) return;

    const handleGlobalMouseMove = (e: MouseEvent) => {
      const el = navScrollRef.current;
      if (!el) return;
      const delta = e.pageX - dragStartXRef.current;
      if (Math.abs(delta) > 4) {
        hasDraggedRef.current = true;
      }
      el.scrollLeft = dragScrollLeftRef.current - delta;

      const now = performance.now();
      const dt = now - lastTimeRef.current;
      if (dt > 8) {
        velocityRef.current = (e.pageX - lastXRef.current) / dt;
        lastXRef.current = e.pageX;
        lastTimeRef.current = now;
      }
      checkNavScroll();
    };

    const handleGlobalMouseUp = () => {
      setIsDraggingNav(false);

      // Deceleration momentum glide (free fluid scroll)
      if (hasDraggedRef.current && Math.abs(velocityRef.current) > 0.12) {
        let currentVelocity = velocityRef.current * 16;
        const glide = () => {
          const el = navScrollRef.current;
          if (!el || Math.abs(currentVelocity) < 0.25) {
            checkNavScroll();
            return;
          }
          el.scrollLeft -= currentVelocity;
          currentVelocity *= 0.92;
          checkNavScroll();
          momentumAnimRef.current = requestAnimationFrame(glide);
        };
        momentumAnimRef.current = requestAnimationFrame(glide);
      }

      if (hasDraggedRef.current) {
        setTimeout(() => {
          hasDraggedRef.current = false;
        }, 80);
      }
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [isDraggingNav]);

  const renderNavTabIcon = (iconName: string, active: boolean) => {
    const iconClass = `w-3.5 h-3.5 shrink-0 ${active ? 'text-slate-950 font-bold' : ''}`;
    switch (iconName) {
      case 'Activity':
        return <Activity className={iconClass} />;
      case 'ShieldAlert':
        return <ShieldAlert className={iconClass} />;
      case 'Flame':
        return <Flame className={iconClass} />;
      case 'Utensils':
        return <Utensils className={iconClass} />;
      case 'Dumbbell':
        return <Dumbbell className={iconClass} />;
      case 'Syringe':
        return <Syringe className={iconClass} />;
      case 'Sparkles':
        return <Sparkles className={iconClass} />;
      case 'BarChart3':
        return <BarChart3 className={iconClass} />;
      case 'Settings':
        return <Settings className={iconClass} />;
      case 'Send':
        return <Send className={iconClass} />;
      case 'ShieldCheck':
        return <ShieldCheck className={iconClass} />;
      case 'MessageSquare':
        return <MessageSquare className={iconClass} />;
      default:
        return <Activity className={iconClass} />;
    }
  };

  const isVip = subscription.status === 'active' && (subscription.plan === 'vip' || subscription.plan === 'vip_1m' || subscription.plan === 'vip_2w' || subscription.plan === 'vip_lifetime');
  const isPro = subscription.status === 'active' && subscription.plan === 'pro';

  const handleOpenInBrowser = () => {
    const currentUrl = window.location.href;
    if ((window as any).Telegram?.WebApp?.openLink) {
      (window as any).Telegram.WebApp.openLink(currentUrl);
    } else {
      window.open(currentUrl, '_blank', 'noopener,noreferrer');
    }
  };

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    if (tg?.SettingsButton) {
      try {
        tg.SettingsButton.onClick(() => {
          handleOpenInBrowser();
        });
        tg.SettingsButton.show();
      } catch (e) {
        console.warn('Telegram SettingsButton error:', e);
      }
    }

    // Detect iOS & Android devices, standalone/PWA mode, and Telegram WebApp safe insets
    try {
      if (typeof window !== 'undefined') {
        const ua = navigator.userAgent || '';
        const isIOS = /iPad|iPhone|iPod/.test(ua) ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const isAndroid = /Android/i.test(ua);
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
          (window.navigator as any).standalone === true;
        const isTelegram = Boolean((window as any).Telegram?.WebApp?.initData);

        if (isIOS) {
          document.documentElement.classList.add('ios-device');
        }
        if (isAndroid) {
          document.documentElement.classList.add('android-device');
        }
        if (isStandalone) {
          document.documentElement.classList.add('standalone-mode', 'pwa-mode');
        }
        if (isTelegram) {
          document.documentElement.classList.add('telegram-webapp');
        }

        if (tg?.safeAreaInset?.top) {
          document.documentElement.style.setProperty('--tg-safe-area-inset-top', `${tg.safeAreaInset.top}px`);
        }
        if (tg?.contentSafeAreaInset?.top) {
          document.documentElement.style.setProperty('--tg-content-safe-area-inset-top', `${tg.contentSafeAreaInset.top}px`);
        }

        // Expand Telegram WebApp if applicable
        if (tg?.expand) {
          tg.expand();
        }
      }
    } catch (e) {
      console.warn('Device safe area detection error:', e);
    }
  }, []);

  return (
    <header
      id="main-app-header"
      className={`sticky top-0 z-40 ${isLight ? 'bg-white/95 border-b border-slate-200 text-slate-900 shadow-sm' : 'bg-[#0d161d]/95 border-b border-slate-800 text-slate-100 shadow-lg'} backdrop-blur-md px-4 pb-3 safe-top-header transition-colors duration-200`}
    >
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
        
        {/* Brand & Mobile Actions */}
        <div className="flex items-center justify-between w-full md:w-auto min-w-0 gap-2">
          <div className="flex items-center gap-2 cursor-pointer min-w-0" onClick={() => setActiveTab('dashboard')}>
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-slate-950 font-black shadow-md shadow-emerald-500/20 shrink-0">
              <Activity className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div className="min-w-0 truncate">
              <div className="flex items-center">
                <span className={`font-black text-lg tracking-tight ${isLight ? 'text-slate-900' : 'text-white'} truncate`}>
                  {t('app_name')}
                </span>
              </div>
              <p className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'} -mt-0.5 truncate`}>{t('app_subtitle')}</p>
            </div>
          </div>

          {/* Quick Add & Sub & Dropdown Menu Button Mobile */}
          <div className="flex items-center gap-1.5 md:hidden shrink-0">
            <ThemeToggle variant="header" className="h-9 min-w-9 px-2 flex items-center justify-center touch-manipulation cursor-pointer" />

            <button
              id="header-mobile-tariffs-button"
              onClick={onOpenSubscriptionModal}
              className={`flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-full text-xs font-bold uppercase tracking-wider border transition shrink-0 cursor-pointer touch-manipulation active:scale-95 select-none shadow-sm ${
                isVip
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : isPro
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              {isVip ? (
                <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              ) : isPro ? (
                <Zap className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400" />
              ) : null}
              <span>{isVip ? 'VIP' : isPro ? 'PRO' : 'Free'}</span>
            </button>

            <button
              id="header-mobile-menu-button"
              onClick={() => {
                const nextOpen = !isMobileMenuOpen;
                setIsMobileMenuOpen(nextOpen);
                if (nextOpen) {
                  syncAuthorizedAdminEmailsFromServer();
                }
              }}
              title={language === 'ru' ? 'Меню' : 'Menu'}
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition active:scale-95 shrink-0 cursor-pointer touch-manipulation shadow-sm"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5 text-amber-400" /> : <MoreVertical className="w-5 h-5 text-sky-400" />}
            </button>
          </div>
        </div>

        {/* Sliding Side Drawer Menu (3-dots) via React Portal so it always sits on top of all page layers */}
        {isMobileMenuOpen && typeof document !== 'undefined' && createPortal(
          <div className="fixed inset-0 z-[99999] flex justify-end overflow-hidden pointer-events-auto">
            {/* Dark Backdrop Overlay */}
            <div
              id="header-side-drawer-backdrop"
              className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity animate-fadeIn cursor-pointer z-[99998]"
              onClick={() => setIsMobileMenuOpen(false)}
              aria-label={language === 'ru' ? 'Закрыть меню' : 'Close menu'}
            />

            {/* Sliding Drawer Container */}
            <aside
              id="header-side-drawer-menu"
              role="dialog"
              aria-modal="true"
              aria-label={language === 'ru' ? 'Боковое меню трех точек' : '3-dots side menu'}
              className={`relative z-[99999] w-[88vw] max-w-sm sm:max-w-md h-full flex flex-col shadow-2xl border-l animate-slideInRight ${
                isLight
                  ? 'bg-white text-slate-900 border-slate-200'
                  : 'bg-[#0f172a] text-slate-100 border-slate-800'
              }`}
              style={{
                paddingTop: 'max(8px, env(safe-area-inset-top, 0px))',
                paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))',
              }}
            >
              {/* Drawer Top Header */}
              <div className={`p-4 border-b flex items-center justify-between gap-3 shrink-0 ${
                isLight ? 'border-slate-200 bg-slate-50/80' : 'border-slate-800/80 bg-slate-900/60'
              }`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-teal-500 to-emerald-400 flex items-center justify-center text-slate-950 font-black shadow-md shadow-teal-500/20 shrink-0">
                    <MoreVertical className="w-4 h-4 stroke-[2.5]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm tracking-tight truncate">
                        {language === 'ru' ? 'Меню DiabaAI' : 'DiabaAI Menu'}
                      </span>
                      <span className="text-[10px] text-teal-400 bg-teal-500/10 px-2 py-0.2 rounded-full border border-teal-500/20 font-bold shrink-0">
                        ⋯ {menuTabs.length}
                      </span>
                    </div>
                    <p className={`text-[10px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {language === 'ru' ? 'Разделы и быстрые функции' : 'Sections & quick actions'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  id="header-side-drawer-close-btn"
                  onClick={() => setIsMobileMenuOpen(false)}
                  title={language === 'ru' ? 'Закрыть меню' : 'Close menu'}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center border transition active:scale-95 cursor-pointer shrink-0 ${
                    isLight
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                      : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-300'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5 overscroll-contain pr-2 scrollbar-thin scrollbar-thumb-teal-500/30 scrollbar-track-transparent">
                
                {/* User & Subscription Status Pill Banner */}
                <div
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onOpenSubscriptionModal();
                  }}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition active:scale-98 shadow-sm ${
                    isVip
                      ? 'bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 border-amber-400/40'
                      : isPro
                      ? 'bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-emerald-500/15 border-emerald-400/40'
                      : isLight
                      ? 'bg-slate-100/90 border-slate-200 hover:bg-slate-200/80'
                      : 'bg-slate-800/80 border-slate-700/80 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isVip ? 'bg-amber-400/20 text-amber-300' : isPro ? 'bg-emerald-400/20 text-emerald-300' : 'bg-slate-700 text-slate-300'
                    }`}>
                      {isVip ? <Crown className="w-4 h-4 text-amber-400" /> : isPro ? <Zap className="w-4 h-4 text-emerald-400" /> : <Sparkles className="w-4 h-4 text-slate-400" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold truncate">
                          {isVip
                            ? (subscription.plan === 'vip_lifetime'
                                ? (language === 'en' ? 'VIP Lifetime' : 'VIP Навсегда')
                                : (language === 'en' ? 'VIP Premium' : 'VIP Премиум'))
                            : isPro
                              ? (language === 'en' ? 'PRO Premium' : 'PRO Премиум')
                              : (language === 'en' ? 'Free Plan' : 'Бесплатный тариф')}
                        </span>
                      </div>
                      <p className={`text-[10px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {isVip || isPro ? (language === 'ru' ? 'Активная подписка' : 'Active subscription') : (language === 'ru' ? 'Нажмите для перехода на PRO/VIP' : 'Tap to upgrade to PRO/VIP')}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </div>


                {/* Interactive Demo Tour Launch Banner in Drawer */}
                {onStartDemoTour && (
                  <button
                    type="button"
                    id="header-side-drawer-tour-btn"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onStartDemoTour();
                    }}
                    className="w-full p-3 rounded-2xl border border-teal-500/40 bg-gradient-to-r from-teal-500/15 via-emerald-500/10 to-teal-500/15 hover:from-teal-500/25 hover:to-emerald-500/20 text-teal-700 dark:text-teal-300 flex items-center justify-between gap-3 cursor-pointer transition active:scale-98 shadow-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                        <Compass className="w-4 h-4 stroke-[2.2]" />
                      </div>
                      <div className="text-left min-w-0">
                        <div className="text-xs font-bold truncate text-slate-900 dark:text-slate-100">
                          {language === 'ru' ? 'Обучение с подсказками' : 'Interactive Demo Tour'}
                        </div>
                        <p className={`text-[10px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          {language === 'ru' ? 'Гид по ключевым возможностям' : 'Quick walkthrough for new users'}
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-teal-500/20 border border-teal-500/40 text-teal-600 dark:text-teal-300 shrink-0">
                      {language === 'ru' ? 'Старт' : 'Start'}
                    </span>
                  </button>
                )}

                {/* Section 1: Transferred Tabs in 3-Dots Menu */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <span className="flex items-center gap-1.5 text-teal-400">
                      <MoreHorizontal className="w-4 h-4" />
                      <span>{language === 'ru' ? 'Вкладки в меню трех точек:' : 'Tabs in 3-dots menu:'}</span>
                    </span>
                    <span className={`px-2 py-0.2 rounded-full font-bold text-[10px] ${
                      isLight ? 'bg-slate-200 text-slate-700' : 'bg-slate-800 text-teal-300'
                    }`}>
                      {menuTabs.length}
                    </span>
                  </div>

                  {menuTabs.length === 0 ? (
                    <div className={`text-xs p-3 rounded-2xl border text-center ${
                      isLight ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-900/60 border-slate-800/80 text-slate-400'
                    }`}>
                      <p className="font-semibold">{language === 'ru' ? 'Все кнопки вынесены на переднюю панель' : 'All tabs are on the front panel'}</p>
                      <p className="text-[10px] text-slate-400 mt-1">
                        {language === 'ru'
                          ? 'Используйте блок настройки ниже, чтобы спрятать ненужные кнопки в меню (⋯).'
                          : 'Use the configuration block below to tuck tabs into this 3-dots drawer.'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {menuTabs.map((tab) => {
                        const isActive = tab.activeTab ? activeTab === tab.activeTab : false;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                              setIsMobileMenuOpen(false);
                              window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                              if (tab.isActionModal) {
                                onOpenSportCalculator?.();
                              } else if (tab.activeTab) {
                                setActiveTab(tab.activeTab);
                              }
                            }}
                            className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2 text-xs font-bold transition text-left cursor-pointer active:scale-95 shadow-sm ${
                              isActive
                                ? 'bg-teal-500/20 border-teal-500/50 text-teal-200 shadow-teal-500/10'
                                : isLight
                                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                                : 'bg-slate-800/70 hover:bg-slate-800 border-slate-700/80 text-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="p-1.5 rounded-xl bg-teal-500/15 text-teal-400 shrink-0">
                                {renderNavTabIcon(tab.iconName, isActive)}
                              </span>
                              <span className="truncate">{language === 'ru' ? tab.labelRu : tab.labelEn}</span>
                            </div>
                            {isActive && (
                              <span className="text-[9px] font-bold text-emerald-400 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 shrink-0">
                                {language === 'ru' ? 'Активна' : 'Active'}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Expandable Dedicated Block for Panel Buttons Configuration */}
                <div
                  id="header-nav-customizer-block"
                  className={`rounded-2xl border overflow-hidden shadow-md transition-all duration-300 ${
                    isLight ? 'bg-slate-50/90 border-slate-200' : 'bg-slate-800/90 border-slate-700/90'
                  }`}
                >
                  {/* Expandable Accordion Header */}
                  <button
                    type="button"
                    id="header-nav-customizer-toggle"
                    onClick={() => setIsQuickTabManagerOpen(!isQuickTabManagerOpen)}
                    className="w-full p-3 flex items-center justify-between gap-3 text-left hover:bg-slate-700/30 transition cursor-pointer select-none"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center shrink-0 shadow-inner">
                        <SlidersHorizontal className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold flex items-center gap-1.5 truncate">
                          <span>{language === 'ru' ? 'Настройка кнопок панели' : 'Panel Buttons Setup'}</span>
                          <span className={`text-[10px] font-normal ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            ({pinnedTabs.length} {language === 'ru' ? 'на панели' : 'pinned'})
                          </span>
                        </div>
                        <div className="text-[10px] text-teal-400/90 flex items-center gap-1.5 mt-0.5 truncate">
                          <span className="inline-block w-1.5 h-1.5 rounded-full bg-teal-400 shrink-0" />
                          <span>
                            {language === 'ru'
                              ? 'Перенос между панелью и меню (⋯)'
                              : 'Move between panel & menu (⋯)'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-lg border ${
                        isLight ? 'bg-slate-200 text-slate-700 border-slate-300' : 'bg-slate-700/80 text-slate-300 border-slate-600/60'
                      }`}>
                        {isQuickTabManagerOpen
                          ? (language === 'ru' ? 'Свернуть' : 'Collapse')
                          : (language === 'ru' ? 'Открыть' : 'Open')}
                      </span>
                      <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                        isLight ? 'bg-slate-200 text-slate-700' : 'bg-slate-700/60 text-slate-300'
                      }`}>
                        {isQuickTabManagerOpen ? (
                          <ChevronUp className="w-4 h-4 text-teal-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Opened / Expanded Body Content with Scroll */}
                  {isQuickTabManagerOpen && (
                    <div
                      id="header-nav-customizer-content"
                      className={`p-3 pt-1 border-t space-y-3 animate-fadeIn max-h-[42vh] overflow-y-auto overscroll-contain pr-1.5 scrollbar-thin scrollbar-thumb-teal-500/40 scrollbar-track-transparent ${
                        isLight ? 'border-slate-200 bg-white/70' : 'border-slate-700/70 bg-slate-900/40'
                      }`}
                    >
                      <p className={`text-[10px] leading-tight ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {language === 'ru'
                          ? 'Оставьте на передней панели только нужные кнопки для быстрого перехода, а остальные спрячьте в меню «три точки» (⋯):'
                          : 'Keep only key buttons on the front panel and hide the rest in the 3-dots menu (⋯):'}
                      </p>

                      {/* Live Front Panel Preview */}
                      <div className={`p-2.5 rounded-xl border space-y-1.5 ${
                        isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950/70 border-slate-800'
                      }`}>
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                          <span className="flex items-center gap-1 text-teal-400">
                            <Pin className="w-3 h-3" />
                            <span>{language === 'ru' ? 'Вид передней панели сейчас:' : 'Live front bar preview:'}</span>
                          </span>
                          <span className="text-teal-300 font-bold">{pinnedTabs.length}</span>
                        </div>

                        <div className="flex items-center gap-1 overflow-x-auto py-0.5 scrollbar-none">
                          {pinnedTabs.map((tab) => (
                            <div
                              key={tab.id}
                              className="px-2 py-0.5 rounded-md bg-teal-500/20 border border-teal-500/40 text-teal-300 text-[10px] font-bold shrink-0 flex items-center gap-1"
                            >
                              {renderNavTabIcon(tab.iconName, false)}
                              <span>{language === 'ru' ? tab.labelRu : tab.labelEn}</span>
                            </div>
                          ))}
                          <div className="px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-400 text-[10px] font-bold shrink-0">
                            ⋯ {menuTabs.length}
                          </div>
                        </div>
                      </div>

                      {/* Section 1: Pinned tabs on front panel */}
                      <div className="space-y-1.5">
                        <div className="text-[10px] uppercase font-black tracking-wider text-teal-400/90 flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <Check className="w-3 h-3 text-teal-400" />
                            <span>{language === 'ru' ? '1. На передней панели:' : '1. On front panel:'}</span>
                          </span>
                          <span className="text-[10px] text-slate-400 font-normal">
                            {language === 'ru' ? 'Кликните «В меню ⋯»' : 'Click "To Menu ⋯"'}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {pinnedTabs.map((tab) => (
                            <div
                              key={tab.id}
                              className="px-2 py-1 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-300 text-[11px] font-semibold flex items-center gap-1.5 shadow-sm"
                            >
                              <span className="flex items-center gap-1">
                                {renderNavTabIcon(tab.iconName, false)}
                                <span>{language === 'ru' ? tab.labelRu : tab.labelEn}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleMoveToMenu(tab.id)}
                                title={language === 'ru' ? 'Перенести в три точки (⋯)' : 'Move to 3-dots (⋯)'}
                                className="w-4 h-4 rounded-md bg-teal-500/25 hover:bg-rose-500/30 text-teal-200 hover:text-rose-300 flex items-center justify-center cursor-pointer transition"
                              >
                                <ArrowDown className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Section 2: Tabs in 3-dots menu */}
                      <div className="space-y-1.5 pt-1 border-t border-slate-700/60">
                        <div className="text-[10px] uppercase font-black tracking-wider text-slate-400 flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <span>⋯</span>
                            <span>{language === 'ru' ? '2. В меню трех точек (⋯):' : '2. In 3-dots menu (⋯):'}</span>
                          </span>
                          <span className="px-1.5 py-0.2 rounded-full bg-slate-800 text-teal-300 font-black text-[10px]">
                            {menuTabs.length}
                          </span>
                        </div>

                        {menuTabs.length === 0 ? (
                          <div className={`text-[10px] italic p-2 rounded-xl border text-center ${
                            isLight ? 'bg-slate-100 border-slate-200 text-slate-500' : 'bg-slate-950/40 border-slate-800/60 text-slate-400'
                          }`}>
                            {language === 'ru'
                              ? 'Все доступные кнопки вынесены на переднюю панель'
                              : 'All available buttons are pinned to the front panel'}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-1.5">
                            {menuTabs.map((tab) => (
                              <div
                                key={tab.id}
                                className={`p-2 rounded-xl border flex items-center justify-between gap-2 transition ${
                                  isLight ? 'bg-slate-100/80 border-slate-200' : 'bg-slate-950/70 border-slate-800/80'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsMobileMenuOpen(false);
                                    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                                    if (tab.isActionModal) {
                                      onOpenSportCalculator?.();
                                    } else if (tab.activeTab) {
                                      setActiveTab(tab.activeTab);
                                    }
                                  }}
                                  className={`flex items-center gap-2 text-xs font-bold transition text-left min-w-0 flex-1 cursor-pointer ${
                                    isLight ? 'text-slate-800 hover:text-teal-600' : 'text-slate-200 hover:text-teal-300'
                                  }`}
                                >
                                  <span className="text-teal-400">{renderNavTabIcon(tab.iconName, false)}</span>
                                  <span className="truncate">{language === 'ru' ? tab.labelRu : tab.labelEn}</span>
                                  {activeTab === tab.activeTab && (
                                    <span className="text-[9px] font-bold text-emerald-400 px-1.5 py-0.2 rounded bg-emerald-500/10 border border-emerald-500/20 shrink-0">
                                      {language === 'ru' ? 'Активна' : 'Active'}
                                    </span>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleMoveToPanel(tab.id)}
                                  className="px-2.5 py-1 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-[10px] font-black flex items-center gap-1 cursor-pointer transition shadow-sm shrink-0 active:scale-95"
                                  title={language === 'ru' ? 'Вернуть на панель' : 'Pin to panel'}
                                >
                                  <ArrowUp className="w-3 h-3 stroke-[2.5]" />
                                  <span>{language === 'ru' ? 'На панель' : 'To Panel'}</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Actions Footer */}
                      <div className="pt-2 border-t border-slate-700/60 flex flex-col gap-2">
                        {onOpenFirstVisitTabModal && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsMobileMenuOpen(false);
                              onOpenFirstVisitTabModal();
                            }}
                            className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-teal-500/20 to-emerald-500/20 hover:from-teal-500/30 hover:to-emerald-500/30 border border-teal-500/40 text-teal-300 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm active:scale-98"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                            <span>{language === 'ru' ? 'Мастер 4 фокусов передней панели' : '4-Focus Front Panel Wizard'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsQuickTabManagerOpen(false)}
                          className={`w-full py-1.5 px-3 rounded-xl text-[11px] font-semibold transition cursor-pointer text-center ${
                            isLight ? 'bg-slate-200 hover:bg-slate-300 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          {language === 'ru' ? 'Свернуть настройку кнопок' : 'Collapse button setup'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 3: Quick Utilities & Actions */}
                <div className="space-y-2 pt-1">
                  <div className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {language === 'ru' ? 'Быстрые действия и сервисы' : 'Quick Actions & Services'}
                  </div>

                  {/* Settings Quick Action Button */}
                  <button
                    type="button"
                    id="header-side-drawer-settings-btn"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      setActiveTab('settings');
                      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                    }}
                    className={`w-full py-2.5 px-3.5 border rounded-xl text-xs font-bold flex items-center justify-between shadow-md active:scale-95 transition cursor-pointer ${
                      activeTab === 'settings'
                        ? 'bg-emerald-500 text-slate-950 font-bold border-emerald-400'
                        : isLight
                        ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                        : 'bg-slate-800/90 hover:bg-slate-700/90 border-slate-700 text-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className={`p-1 rounded-lg ${activeTab === 'settings' ? 'bg-slate-950/20 text-slate-950' : 'bg-teal-500/20 text-teal-400'}`}>
                        <Settings className="w-4 h-4" />
                      </div>
                      <span className="font-extrabold">{language === 'ru' ? '⚙️ Настройки' : '⚙️ Settings'}</span>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                      activeTab === 'settings'
                        ? 'bg-slate-950/20 text-slate-950 border-slate-950/30'
                        : 'bg-slate-700/60 text-slate-300 border-slate-600'
                    }`}>
                      {language === 'ru' ? 'Профиль & Сахар' : 'Profile & Goals'}
                    </span>
                  </button>

                  {/* Community User Chat Quick Action Button */}
                  <button
                    type="button"
                    id="header-side-drawer-community-chat-btn"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      setActiveTab('community_chat');
                      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                    }}
                    className={`w-full py-2.5 px-3.5 border rounded-xl text-xs font-bold flex items-center justify-between shadow-md active:scale-95 transition cursor-pointer ${
                      activeTab === 'community_chat'
                        ? 'bg-emerald-500 text-slate-950 font-bold border-emerald-400'
                        : isLight
                        ? 'bg-teal-50 hover:bg-teal-100 border-teal-200 text-teal-900'
                        : 'bg-teal-500/15 hover:bg-teal-500/25 border-teal-500/40 text-teal-200'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className={`p-1 rounded-lg ${activeTab === 'community_chat' ? 'bg-slate-950/20 text-slate-950' : 'bg-teal-500/20 text-teal-400'}`}>
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <span className="font-extrabold">{language === 'ru' ? '💬 Чат пользователей' : '💬 Community Chat'}</span>
                    </div>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 ${
                          activeTab === 'community_chat'
                            ? 'bg-slate-950/20 text-slate-950 border-slate-950/30'
                            : 'bg-teal-500/20 text-teal-300 border-teal-500/30'
                        }`}>
                          {unreadChatCount > 0 && activeTab !== 'community_chat' ? (
                            <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-black text-[10px] animate-pulse">
                              +{unreadChatCount > 99 ? '99+' : unreadChatCount}
                            </span>
                          ) : (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          )}
                          <span>{language === 'ru' ? 'Сообщество' : 'Live Chat'}</span>
                        </span>
                  </button>

                  {/* Realtime Live Voice Assistant Action Button (Paid Plan: PRO / VIP) */}
                  {onOpenLiveVoiceAssistant && (
                    <button
                      type="button"
                      id="header-side-drawer-live-voice-btn"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        onOpenLiveVoiceAssistant();
                      }}
                      className={`w-full py-2.5 px-3.5 border rounded-xl text-xs font-bold flex items-center justify-between shadow-md active:scale-95 transition cursor-pointer ${
                        isLight
                          ? 'bg-gradient-to-r from-cyan-50 via-sky-50 to-blue-50 hover:from-cyan-100 hover:to-blue-100 border-cyan-300 text-slate-900'
                          : 'bg-gradient-to-r from-cyan-500/15 via-blue-500/15 to-indigo-500/15 hover:from-cyan-500/25 hover:to-indigo-500/25 border-cyan-500/40 text-cyan-200'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className="p-1 rounded-lg bg-gradient-to-tr from-cyan-500 to-blue-600 text-white shadow-xs">
                          <Sparkles className="w-4 h-4 text-cyan-100 animate-pulse" />
                        </div>
                        <span className="font-extrabold">{language === 'ru' ? '✨ Живой голос (ИИ-ассистент)' : '✨ Live Voice Assistant'}</span>
                      </div>
                      {isLiveVoiceUnlocked ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 bg-cyan-500/20 text-cyan-300 border-cyan-500/30">
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                          <span>LIVE • PRO</span>
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 bg-amber-500/20 text-amber-300 border-amber-500/40">
                          <Lock className="w-3 h-3 text-amber-400" />
                          <span>PRO / VIP</span>
                        </span>
                      )}
                    </button>
                  )}

                  {/* Voice Diary Action Button (Paid Plan: PRO / VIP) */}
                  {onOpenVoiceDiary && (
                    <button
                      type="button"
                      id="header-side-drawer-voice-diary-btn"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        onOpenVoiceDiary();
                      }}
                      className={`w-full py-2.5 px-3.5 border rounded-xl text-xs font-bold flex items-center justify-between shadow-md active:scale-95 transition cursor-pointer ${
                        isLight
                          ? 'bg-sky-50 hover:bg-sky-100 border-sky-300 text-slate-900'
                          : 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/40 text-sky-200'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className="p-1 rounded-lg bg-sky-500/20 text-sky-400">
                          <Mic className="w-4 h-4" />
                        </div>
                        <span className="font-extrabold">{language === 'ru' ? '🎙️ Голосовой дневник' : '🎙️ Voice Diary'}</span>
                      </div>
                      {isVoiceDiaryUnlocked ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold border bg-sky-500/20 text-sky-300 border-sky-500/30">
                          VOICE • PRO
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold border flex items-center gap-1 bg-amber-500/20 text-amber-300 border-amber-500/40">
                          <Lock className="w-3 h-3 text-amber-400" />
                          <span>PRO / VIP</span>
                        </span>
                      )}
                    </button>
                  )}

                  {/* Bluetooth Glucometer Sync Button in 3-Dots Drawer */}
                  {onOpenBluetooth && (
                    <button
                      type="button"
                      id="header-side-drawer-bluetooth-btn"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        onOpenBluetooth();
                      }}
                      className="w-full py-2.5 px-3.5 bg-gradient-to-r from-sky-500/20 to-teal-500/20 hover:from-sky-500/30 hover:to-teal-500/30 border border-sky-500/40 text-sky-200 font-bold rounded-xl text-xs flex items-center justify-between shadow-md active:scale-95 transition cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <div className="p-1 rounded-lg bg-sky-500/20 text-sky-400">
                          <Bluetooth className="w-4 h-4" />
                        </div>
                        <span className="font-extrabold">{language === 'ru' ? '📲 Bluetooth глюкометр' : '📲 Bluetooth Glucometer'}</span>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 font-bold border border-sky-500/30">
                        {language === 'ru' ? 'Сателлит / Contour' : 'BLE Sync'}
                      </span>
                    </button>
                  )}

                  {/* PWA Install Button */}
                  <div className="w-full">
                    <PWAInstallButton className="w-full justify-center py-2.5" />
                  </div>

                  {/* Primary Action Button: Open in Browser */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      handleOpenInBrowser();
                    }}
                    className="w-full py-2.5 px-3.5 bg-gradient-to-r from-sky-500 to-teal-400 text-slate-950 font-black rounded-xl text-xs flex items-center justify-between shadow-lg shadow-sky-500/20 active:scale-95 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-slate-950" />
                      <span>{t('header_open_external_browser')}</span>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-950" />
                  </button>

                  {/* Support Chat Action Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      onOpenSupportChat();
                    }}
                    className={`w-full py-2.5 px-3.5 border text-teal-300 font-bold rounded-xl text-xs flex items-center justify-between shadow-md active:scale-95 transition cursor-pointer ${
                      isLight
                        ? 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
                        : 'bg-gradient-to-r from-teal-500/20 via-emerald-500/20 to-teal-500/20 hover:from-teal-500/30 hover:to-emerald-500/30 border-teal-500/40 text-teal-200'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className="p-1 rounded-lg bg-teal-500/20 text-teal-400">
                        <Headphones className="w-4 h-4" />
                      </div>
                      <span className="font-extrabold">{t('header_support')}</span>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 font-bold border border-teal-500/30 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>{t('header_support_online')}</span>
                    </span>
                  </button>

                  {/* Grid of Subscriptions & Page Reload */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        onOpenSubscriptionModal();
                      }}
                      className={`py-2 px-3 border rounded-xl text-xs font-bold text-amber-300 flex items-center gap-2 transition cursor-pointer ${
                        isLight ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100' : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700'
                      }`}
                    >
                      <Crown className="w-4 h-4 text-amber-400" />
                      <span className="truncate">{t('header_plans_vip')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        window.location.reload();
                      }}
                      className={`py-2 px-3 border rounded-xl text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                        isLight ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700' : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      <RefreshCw className="w-4 h-4 text-slate-400" />
                      <span className="truncate">{t('header_reload_page')}</span>
                    </button>
                  </div>
                </div>

              </div>

              {/* Drawer Bottom Sticky Footer */}
              <div className={`p-3.5 border-t shrink-0 flex items-center justify-between gap-2 text-[11px] ${
                isLight ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-slate-800 bg-slate-950/80 text-slate-400'
              }`}>
                <div className="flex items-center gap-1.5 truncate">
                  <span className="font-bold text-teal-400">DiabaAI</span>
                  <span>•</span>
                  <span>1 ХЕ = 12 г</span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer active:scale-95 ${
                    isLight ? 'bg-slate-200 hover:bg-slate-300 border-slate-300 text-slate-800' : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  {language === 'ru' ? 'Закрыть' : 'Close'}
                </button>
              </div>
            </aside>
          </div>,
          document.body
        )}

        {/* Desktop Navigation Tabs Dropdown (PC version) */}
        <div
          ref={desktopTabsDropdownRef}
          id="header-desktop-tabs-dropdown-wrapper"
          className="hidden md:block relative shrink-0"
        >
          <button
            type="button"
            id="header-desktop-tabs-trigger"
            aria-haspopup="menu"
            aria-expanded={isDesktopTabsOpen}
            aria-controls="header-desktop-tabs-dropdown"
            onClick={() => {
              const nextOpen = !isDesktopTabsOpen;
              setIsDesktopTabsOpen(nextOpen);
              if (nextOpen) {
                syncAuthorizedAdminEmailsFromServer();
              }
            }}
            title={language === 'ru' ? 'Открыть список вкладок' : 'Open navigation tabs'}
            className={`flex items-center gap-2.5 h-10 px-3.5 rounded-xl border text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              isDesktopTabsOpen
                ? isLight
                  ? 'bg-emerald-50 border-emerald-400 text-slate-900 shadow-sm'
                  : 'bg-slate-800 border-emerald-400/60 text-white shadow-md'
                : isLight
                ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900'
                : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700/90 text-slate-100'
            }`}
          >
            <span className="w-6 h-6 rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
              {renderNavTabIcon(activeNavTab?.iconName || 'Activity', true)}
            </span>
            <span className="max-w-[170px] truncate">
              {activeNavTab
                ? (language === 'ru' ? activeNavTab.labelRu : activeNavTab.labelEn)
                : (language === 'ru' ? 'Разделы' : 'Sections')}
            </span>
            {totalNavAlerts > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-rose-500 text-white font-bold text-[11px] leading-none tabular-nums shrink-0">
                {totalNavAlerts > 99 ? '99+' : totalNavAlerts}
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              } ${isDesktopTabsOpen ? 'rotate-180 text-emerald-500' : ''}`}
            />
          </button>

          {isDesktopTabsOpen && (
            <div
              id="header-desktop-tabs-dropdown"
              role="menu"
              aria-label={language === 'ru' ? 'Вкладки приложения' : 'Application tabs'}
              className={`absolute left-0 top-full mt-2 w-[540px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-5.5rem)] overflow-y-auto rounded-2xl border shadow-2xl p-4 z-50 animate-fadeIn ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-[#0f172a] border-slate-700/90 text-slate-100'
              }`}
            >
              {/* Dropdown Header */}
              <div
                className={`flex items-center justify-between gap-3 pb-3 mb-3 border-b ${
                  isLight ? 'border-slate-200' : 'border-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold tracking-tight truncate">
                    {language === 'ru' ? 'Разделы приложения' : 'App Sections'}
                  </div>
                  <div className={`text-xs truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {language === 'ru'
                      ? 'Выберите нужную вкладку для перехода'
                      : 'Choose a section to navigate'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsDesktopTabsOpen(false);
                    setIsTabManagerOpen(true);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-teal-500" />
                  <span>{language === 'ru' ? 'Настроить' : 'Customize'}</span>
                </button>
              </div>

              {/* Primary / Pinned Tabs Grid */}
              <div className="grid grid-cols-2 gap-2">
                {pinnedTabs.map((tab) => {
                  const isActive = tab.activeTab ? activeTab === tab.activeTab : false;
                  const alertCount =
                    tab.id === 'admin' && pendingPaymentsCount > 0
                      ? pendingPaymentsCount
                      : tab.id === 'community_chat' && unreadChatCount > 0 && !isActive
                      ? unreadChatCount
                      : 0;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="menuitem"
                      data-desktop-tab-id={tab.id}
                      onClick={() => {
                        setIsDesktopTabsOpen(false);
                        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                        if (tab.isActionModal) {
                          onOpenSportCalculator?.();
                        } else if (tab.activeTab) {
                          setActiveTab(tab.activeTab);
                        }
                      }}
                      className={`group flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                        isActive
                          ? isLight
                            ? 'bg-emerald-50 border-emerald-400/70 text-emerald-950'
                            : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                          : isLight
                          ? 'bg-transparent border-transparent hover:bg-slate-50 hover:border-slate-200 text-slate-800'
                          : 'bg-transparent border-transparent hover:bg-slate-800/70 hover:border-slate-700/80 text-slate-200'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isActive
                            ? 'bg-emerald-500 text-slate-950'
                            : isLight
                            ? 'bg-slate-100 text-teal-600 group-hover:bg-teal-50'
                            : 'bg-slate-800 text-teal-400 group-hover:bg-slate-700'
                        }`}
                      >
                        {renderNavTabIcon(tab.iconName, isActive)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold truncate">
                            {language === 'ru' ? tab.labelRu : tab.labelEn}
                          </span>
                          {alertCount > 0 ? (
                            <span className="px-1.5 py-0.5 rounded-md bg-rose-500 text-white font-bold text-[10px] leading-none tabular-nums shrink-0">
                              {alertCount > 99 ? '99+' : alertCount}
                            </span>
                          ) : isActive ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          ) : null}
                        </div>
                        <p
                          className={`text-[11px] leading-snug line-clamp-1 mt-0.5 ${
                            isActive
                              ? isLight
                                ? 'text-emerald-800/80'
                                : 'text-emerald-200/80'
                              : isLight
                              ? 'text-slate-500'
                              : 'text-slate-400'
                          }`}
                        >
                          {language === 'ru' ? tab.descriptionRu : tab.descriptionEn}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Additional / Unpinned Sections */}
              {desktopSecondaryTabs.length > 0 && (
                <div
                  className={`mt-3 pt-3 border-t ${
                    isLight ? 'border-slate-200' : 'border-slate-800'
                  }`}
                >
                  <div
                    className={`text-xs font-medium mb-2 px-1 ${
                      isLight ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {language === 'ru' ? 'Дополнительные разделы' : 'More sections'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {desktopSecondaryTabs.map((tab) => {
                      const isActive = tab.activeTab ? activeTab === tab.activeTab : false;
                      const alertCount =
                        tab.id === 'admin' && pendingPaymentsCount > 0
                          ? pendingPaymentsCount
                          : tab.id === 'community_chat' && unreadChatCount > 0 && !isActive
                          ? unreadChatCount
                          : 0;

                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="menuitem"
                          data-desktop-tab-id={tab.id}
                          onClick={() => {
                            setIsDesktopTabsOpen(false);
                            window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                            if (tab.isActionModal) {
                              onOpenSportCalculator?.();
                            } else if (tab.activeTab) {
                              setActiveTab(tab.activeTab);
                            }
                          }}
                          className={`group flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                            isActive
                              ? isLight
                                ? 'bg-emerald-50 border-emerald-400/70 text-emerald-950'
                                : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-100'
                              : isLight
                              ? 'bg-transparent border-transparent hover:bg-slate-50 hover:border-slate-200 text-slate-800'
                              : 'bg-transparent border-transparent hover:bg-slate-800/70 hover:border-slate-700/80 text-slate-200'
                          }`}
                        >
                          <span
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                              isActive
                                ? 'bg-emerald-500 text-slate-950'
                                : isLight
                                ? 'bg-slate-100 text-slate-600 group-hover:bg-teal-50 group-hover:text-teal-600'
                                : 'bg-slate-800 text-slate-300 group-hover:bg-slate-700 group-hover:text-teal-400'
                            }`}
                          >
                            {renderNavTabIcon(tab.iconName, isActive)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-semibold truncate">
                                {language === 'ru' ? tab.labelRu : tab.labelEn}
                              </span>
                              {alertCount > 0 ? (
                                <span className="px-1.5 py-0.5 rounded-md bg-rose-500 text-white font-bold text-[10px] leading-none tabular-nums shrink-0">
                                  {alertCount > 99 ? '99+' : alertCount}
                                </span>
                              ) : isActive ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              ) : null}
                            </div>
                            <p
                              className={`text-[11px] leading-snug line-clamp-1 mt-0.5 ${
                                isActive
                                  ? isLight
                                    ? 'text-emerald-800/80'
                                    : 'text-emerald-200/80'
                                  : isLight
                                  ? 'text-slate-500'
                                  : 'text-slate-400'
                              }`}
                            >
                              {language === 'ru' ? tab.descriptionRu : tab.descriptionEn}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Navigation Tabs Bar (Mobile Swipe Bar Only) */}
        <div
          id="header-nav-tabs-wrapper"
          className={`flex md:hidden items-center gap-1 ${
            isLight ? 'bg-slate-100/90 border-slate-200/90 shadow-inner' : 'bg-slate-900/90 border-slate-800/90'
          } p-1 rounded-2xl border w-full max-w-full min-w-0 shrink transition-colors relative group select-none overflow-hidden touch-pan-x`}
        >
          {/* Scroll Left Button */}
          {canScrollLeft && (
            <button
              type="button"
              id="header-nav-scroll-left-btn"
              onClick={() => scrollNav('left')}
              title={language === 'ru' ? 'Прокрутить меню влево' : 'Scroll menu left'}
              aria-label="Scroll navigation left"
              className="absolute left-1 z-20 w-6 h-6 rounded-full bg-slate-800/90 dark:bg-slate-800/90 text-teal-300 dark:text-teal-300 border border-teal-500/40 shadow-md flex items-center justify-center hover:scale-110 active:scale-95 transition cursor-pointer backdrop-blur-sm"
            >
              <ChevronLeft className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          )}

          {/* Horizontally scrollable container for navigation tabs */}
          <nav
            ref={navScrollRef}
            aria-label="Application navigation tabs"
            onMouseDown={handleNavMouseDown}
            onClickCapture={(e) => {
              if (hasDraggedRef.current) {
                e.stopPropagation();
                e.preventDefault();
              }
            }}
            className={`flex items-center gap-1 overflow-x-auto overscroll-x-auto max-w-full min-w-0 py-0.5 px-0.5 ${
              isDraggingNav ? 'cursor-grabbing select-none' : 'cursor-grab'
            } no-scrollbar scrollbar-none`}
            style={{
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
              WebkitOverflowScrolling: 'touch',
              touchAction: 'pan-x',
              overscrollBehaviorX: 'auto',
              scrollBehavior: 'auto',
            }}
          >
            {pinnedTabs.map((tab) => {
              const isActive = tab.activeTab ? activeTab === tab.activeTab : false;
              const buttonId =
                tab.id === 'prediabetes'
                  ? 'header-nav-prediabetes-button'
                  : tab.id === 'sport'
                  ? 'header-nav-sport-button'
                  : tab.id === 'admin'
                  ? 'admin-nav-button'
                  : `header-nav-${tab.id}-button`;

              return (
                <button
                  key={tab.id}
                  id={buttonId}
                  data-nav-active={isActive ? 'true' : 'false'}
                  onClick={() => {
                    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                    if (tab.isActionModal) {
                      onOpenSportCalculator?.();
                    } else if (tab.activeTab) {
                      setActiveTab(tab.activeTab);
                    }
                  }}
                  title={language === 'ru' ? tab.descriptionRu : tab.descriptionEn}
                  className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer select-none relative ${
                    isActive
                      ? 'bg-emerald-500 text-slate-950 shadow-md font-bold'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  {renderNavTabIcon(tab.iconName, isActive)}
                  <span>{language === 'ru' ? tab.labelRu : tab.labelEn}</span>
                  {tab.id === 'admin' && pendingPaymentsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white font-black text-[10px] animate-pulse">
                      {pendingPaymentsCount}
                    </span>
                  )}
                  {tab.id === 'community_chat' && unreadChatCount > 0 && !isActive && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white font-black text-[10px] animate-pulse">
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Quick 3-Dots Tab Manager / Full Menu Trigger */}
            <button
              type="button"
              id="header-nav-customize-tabs-btn"
              onClick={() => {
                syncAuthorizedAdminEmailsFromServer();
                setIsTabManagerOpen(true);
              }}
              title={language === 'ru' ? 'Все разделы и меню трех точек (⋯)' : 'All tabs & 3-dots menu (⋯)'}
              aria-label="Manage navigation tabs"
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer select-none ${
                menuTabs.length > 0
                  ? 'bg-teal-500/15 text-teal-400 border border-teal-500/30 hover:bg-teal-500/25'
                  : isLight
                  ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
              {menuTabs.length > 0 && (
                <span className="text-[10px] font-black bg-teal-500 text-slate-950 px-1.5 py-0.2 rounded-full">
                  +{menuTabs.length}
                </span>
              )}
            </button>
          </nav>

          {/* Scroll Right Button */}
          {canScrollRight && (
            <button
              type="button"
              id="header-nav-scroll-right-btn"
              onClick={() => scrollNav('right')}
              title={language === 'ru' ? 'Прокрутить меню вправо' : 'Scroll menu right'}
              aria-label="Scroll navigation right"
              className="absolute right-1 z-20 w-6 h-6 rounded-full bg-slate-800/90 dark:bg-slate-800/90 text-teal-300 dark:text-teal-300 border border-teal-500/40 shadow-md flex items-center justify-center hover:scale-110 active:scale-95 transition cursor-pointer backdrop-blur-sm"
            >
              <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          )}
        </div>

        {/* Right Actions Desktop */}
        <div className="hidden md:flex flex-wrap xl:flex-nowrap items-center justify-end gap-2 min-w-0">
          {/* Voice Diary Quick Action Button Desktop */}
          {onOpenVoiceDiary && (
            <button
              onClick={onOpenVoiceDiary}
              id="header-desktop-voice-diary-btn"
              title={language === 'ru' ? 'Голосовой ввод дневника (сахар, еда, инсулин) — Тарифы PRO / VIP' : 'Voice Diary Input (PRO / VIP)'}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 hover:border-sky-500/60 transition shadow-sm active:scale-95 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-sky-400 animate-pulse" />
              <span>{language === 'ru' ? 'Голосовой дневник' : 'Voice Diary'}</span>
              {!isVoiceDiaryUnlocked && <Lock className="w-3 h-3 text-amber-400" />}
            </button>
          )}

          {/* Realtime Live Voice Assistant Button Desktop */}
          {onOpenLiveVoiceAssistant && (
            <button
              onClick={onOpenLiveVoiceAssistant}
              id="header-desktop-live-voice-btn"
              title={language === 'ru' ? 'Живой голос (ИИ-ассистент) — Тарифы PRO / VIP' : 'Live Voice Assistant (PRO / VIP)'}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-black bg-gradient-to-r from-emerald-500/25 via-teal-500/25 to-cyan-500/25 hover:from-emerald-500/40 hover:to-cyan-500/40 text-emerald-300 dark:text-emerald-200 border border-emerald-400/50 hover:border-emerald-300 transition-all shadow-md shadow-emerald-500/20 active:scale-95 cursor-pointer ring-1 ring-emerald-400/30 hover:ring-emerald-400/60"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-300 animate-pulse" />
              <span>{language === 'ru' ? 'Живой голос' : 'Live Voice'}</span>
              {isLiveVoiceUnlocked ? (
                <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-emerald-500/30 text-emerald-200 font-bold">LIVE</span>
              ) : (
                <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-amber-500/30 text-amber-200 font-bold flex items-center gap-0.5">
                  <Lock className="w-2.5 h-2.5 text-amber-300" />
                  <span>PRO</span>
                </span>
              )}
            </button>
          )}

          {/* Theme Toggle Button */}
          <ThemeToggle variant="header" />

          {/* UI Zoom Controller Desktop */}
          <ZoomControl variant="compact" />

          {/* PWA Install Button */}
          <PWAInstallButton variant="header" />

          {/* Demo Tour Button Desktop */}
          {onStartDemoTour && (
            <button
              onClick={onStartDemoTour}
              id="header-desktop-tour-btn"
              title={language === 'ru' ? 'Обучение с подсказками' : 'Interactive Demo Tour'}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-teal-500/10 hover:bg-teal-500/20 text-teal-300 border border-teal-500/30 hover:border-teal-500/60 transition shadow-sm active:scale-95 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-teal-400" />
              <span>{language === 'ru' ? 'Обучение' : 'Tour'}</span>
            </button>
          )}

          {/* Support / Chat Button */}
          <button
            onClick={onOpenSupportChat}
            title={t('header_support')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-teal-500/10 hover:bg-teal-500/20 text-teal-300 border border-teal-500/30 hover:border-teal-500/60 transition shadow-sm active:scale-95"
          >
            <Headphones className="w-3.5 h-3.5 text-teal-400" />
            <span>{t('header_support')}</span>
          </button>

          {/* Open in Browser Button */}
          <button
            onClick={handleOpenInBrowser}
            title={t('header_open_in_browser')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-sky-300 border border-slate-700 hover:border-sky-500/50 transition shadow-sm"
          >
            <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
            <span>{t('header_in_browser')}</span>
          </button>

          {/* Subscription Badge Button */}
          <button
            onClick={onOpenSubscriptionModal}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border transition shadow-sm ${
              isVip
                ? 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 border-amber-400/50 text-amber-300 hover:brightness-110'
                : isPro
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 hover:brightness-110'
                : 'border-amber-400/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            {isVip ? (
              <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400 animate-pulse" />
            ) : isPro ? (
              <Zap className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400" />
            ) : (
              <Crown className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>
              {isVip
                ? (subscription.plan === 'vip_lifetime' ? t('header_sub_vip_lifetime') : (subscription.plan === 'vip_1m' || subscription.plan === 'vip_2w') ? t('header_sub_vip_1m') : t('header_sub_vip'))
                : isPro ? t('header_sub_pro') : t('header_sub_btn')}
            </span>
          </button>

          <button
            id="header-new-entry-btn"
            onClick={onOpenAddModal}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-semibold text-xs shadow-md shadow-emerald-500/25 hover:brightness-110 active:scale-95 transition"
          >
            <PlusCircle className="w-4 h-4 stroke-[2.5]" />
            <span>{t('header_new_entry')}</span>
          </button>
        </div>
      </div>

      {/* Tab Customization Modal */}
      <TabManagerModal
        isOpen={isTabManagerOpen}
        onClose={() => setIsTabManagerOpen(false)}
        pinnedIds={pinnedTabIds}
        onUpdatePinned={handleUpdatePinned}
        isAdmin={isAdmin}
        onOpenFirstVisitSelector={onOpenFirstVisitTabModal}
        onSelectTab={(tab) => {
          setIsTabManagerOpen(false);
          setActiveTab(tab);
        }}
        onOpenLiveVoiceAssistant={onOpenLiveVoiceAssistant ? () => {
          setIsTabManagerOpen(false);
          onOpenLiveVoiceAssistant();
        } : undefined}
        onOpenVoiceDiary={onOpenVoiceDiary ? () => {
          setIsTabManagerOpen(false);
          onOpenVoiceDiary();
        } : undefined}
        isLiveVoiceUnlocked={isLiveVoiceUnlocked}
        isVoiceDiaryUnlocked={isVoiceDiaryUnlocked}
      />
    </header>
  );
};

