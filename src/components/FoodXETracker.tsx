import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { FoodLog, FoodItem, UserProfile, GlucoseReading, InsulinLog, UserSubscription, PlanConfig } from '../types';
import { isFeatureEnabledInUserPlan, isSubscriptionActive, checkIsAdminUser } from '../data/plansData';
import { loadFoodDynamicsAdminOnly, saveFoodDynamicsAdminOnly } from '../utils/appSettingsManager';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { calculateFoodDeterministic, calculateActiveBolusInsulin, ActiveBolusItem } from '../utils/deterministicMath';
import { 
  PORTION_STORAGE_KEY, 
  LAST_USER_PORTION_KEY,
  DEFAULT_PORTION_ITEMS, 
  SavedPortionState, 
  loadSavedPortion, 
  savePortionToStorage,
  getLastUserPortion,
  saveLastUserPortion 
} from '../utils/portionStorage';
import { ZoomableImageViewerModal } from './ZoomableImageViewerModal';
import { AIFoodScannerModal } from './AIFoodScannerModal';
import { FoodReferenceModal } from './FoodReferenceModal';
import { FoodLabelScannerModal } from './FoodLabelScannerModal';
import { RecipeCalculatorModal } from './RecipeCalculatorModal';
import { AddCustomProductModal } from './AddCustomProductModal';
import { AddBasalModal } from './AddBasalModal';
import { InsulinReferenceModal } from './InsulinReferenceModal';
import { PredictedGlucoseDynamicsModal } from './PredictedGlucoseDynamicsModal';
import { ErrorBoundary } from './ErrorBoundary';
import { findInsulinReference, REFERENCE_INSULIN_DATABASE, getBolusKineticsKpis } from '../data/insulinReferenceDatabase';
import { InsulinDirectoryModal } from '../modules/insulin/components/InsulinDirectoryModal';
import { InsulinProduct } from '../modules/insulin/types/insulin.types';
import { InsulinService } from '../modules/insulin/services/insulinService';
import { getCarbsPerXEPreference, saveUserCustomProduct } from '../data/foodReferenceDatabase';
import { NutritionDatabaseService } from '../modules/nutrition/services/nutritionDatabaseService';
import { FoodReferenceItem } from '../modules/nutrition/types/nutrition.types';
import { formatFoodItemDisplay, formatHoursMinutesRu } from '../utils/formatFood';
import { compressImageForAI } from '../utils/imageCompressor';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { animateFlyToDiary } from '../utils/flyToDiaryAnimation';
import { analyzeReadingsTrendForHypo, evaluateActivityHypoRiskAndSnackAdvice } from '../utils/hypoTrendAlert';
import { 
  Calculator, 
  Sparkles, 
  Plus, 
  Trash2, 
  Apple, 
  Camera, 
  Maximize2,
  Check, 
  CheckCircle2,
  BookmarkPlus,
  BookmarkCheck,
  Info, 
  Bot, 
  Send, 
  AlertCircle,
  Calendar,
  Clock,
  Syringe,
  Lock,
  Crown,
  Upload,
  X,
  Image as ImageIcon,
  RotateCcw,
  Save,
  ShieldCheck,
  ShieldAlert,
  Activity,
  BookOpen,
  Tag,
  Utensils,
  PlusCircle,
  Minus,
  Edit2,
  History,
  ChevronRight,
  Loader2,
  Sliders,
  Footprints,
  Unlock,
  Globe,
} from 'lucide-react';
import {
  getMotionActivitySettings,
  saveMotionActivitySettings,
  getMotionDetectionState,
  calculateActivityDoseAdjustment,
  MotionActivityType,
  MotionActivitySettings,
  MotionDetectionState,
  MotionSensitivityLevel,
  startMotionDetection,
  stopMotionDetection,
  requestAccelerometerPermission,
  simulateMotionActivity,
  setManualActivityLock,
  getActiveSensorActivityForForecast,
} from '../utils/motionActivityDetector';
import {
  getGoogleFitState,
  getSavedActivitySessions,
  saveActivitySessions,
  saveGoogleFitDailyMetrics,
  getLocalDateIso,
  buildSessionTimestampMs,
  PhysicalActivitySession,
} from '../utils/googleFitService';
import {
  schedulePostprandialReminder,
  loadPostprandialSettings,
} from '../utils/glucoseTimer';

interface FoodXETrackerProps {
  foodLogs?: FoodLog[];
  onAddFoodLog: (log: Omit<FoodLog, 'id'> & { id?: string }) => FoodLog | void;
  onUpdateFoodLog?: (log: FoodLog) => void;
  onAddGlucose?: (reading: Omit<GlucoseReading, 'id'>) => void;
  onAddInsulin?: (log: Omit<InsulinLog, 'id'>) => void;
  profile: UserProfile;
  latestGlucose?: GlucoseReading;
  glucoseReadings?: GlucoseReading[];
  insulinLogs?: InsulinLog[];
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
  onNavigateToSettings?: () => void;
  bolusAccountingMode?: 'strict_3h' | 'tail_60m';
  onBolusAccountingModeChange?: (mode: 'strict_3h' | 'tail_60m') => void;
  onUpdateProfile?: (profile: UserProfile) => void;
  onOpenAddModal?: () => void;
  isAdmin?: boolean;
}

const getTodayDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getCurrentTimeString = () => {
  const d = new Date();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
};

interface ItemWeightInputProps {
  value: number;
  onChange: (newWeight: number) => void;
  isLight?: boolean;
}

const ItemWeightInput: React.FC<ItemWeightInputProps> = ({ value, onChange, isLight }) => {
  const [localText, setLocalText] = useState<string>(String(value ?? 100));
  const [isFocused, setIsFocused] = useState<boolean>(false);

  useEffect(() => {
    if (!isFocused) {
      setLocalText(String(value ?? 0));
    }
  }, [value, isFocused]);

  const commitValue = (raw: string) => {
    const cleanStr = raw.trim().replace(',', '.');
    const parsed = parseFloat(cleanStr);
    if (!isNaN(parsed) && parsed > 0) {
      const rounded = Math.round(parsed * 10) / 10;
      setLocalText(String(rounded));
      onChange(rounded);
    } else {
      const fallback = value > 0 ? value : 100;
      setLocalText(String(fallback));
      onChange(fallback);
    }
  };

  const handleStep = (delta: number) => {
    const current = parseFloat(localText.replace(',', '.')) || value || 100;
    const next = Math.max(1, Math.round((current + delta) * 10) / 10);
    setLocalText(String(next));
    onChange(next);
  };

  return (
    <div className={`inline-flex items-center gap-1.5 ${isLight ? 'bg-slate-100/90 border-slate-300 shadow-sm' : 'bg-[#060c12] border-teal-500/40 shadow-inner'} px-2 py-0.5 rounded-xl border focus-within:border-teal-400 focus-within:ring-1 focus-within:ring-teal-400/30 transition`}>
      <span className={`text-[11px] font-bold ${isLight ? 'text-teal-900' : 'text-teal-400'} select-none tracking-tight`}>Вес:</span>
      
      <button
        type="button"
        onClick={() => handleStep(-10)}
        className={`w-5 h-5 ${isLight ? 'text-slate-700 hover:bg-slate-200 border-slate-300' : 'text-slate-300 hover:text-white hover:bg-slate-800 border-slate-700/80'} active:scale-90 rounded-md flex items-center justify-center font-bold text-xs transition border cursor-pointer`}
        title="Уменьшить на 10г"
      >
        -
      </button>

      <div className="relative inline-flex items-center">
        <div className="relative inline-flex items-center">
          <input
            type="number"
            min={1}
            max={5000}
            step="any"
            inputMode="numeric"
            value={localText}
            onFocus={(e) => {
              setIsFocused(true);
              e.currentTarget.select();
            }}
            onBlur={() => {
              setIsFocused(false);
              commitValue(localText);
            }}
            onChange={(e) => {
              const raw = e.target.value;
              setLocalText(raw);
              const parsed = parseFloat(raw.replace(',', '.'));
              if (!isNaN(parsed) && parsed > 0) {
                onChange(Math.round(parsed * 10) / 10);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            className={`w-14 text-center font-extrabold text-xs ${isLight ? 'text-teal-950 bg-white border-slate-300 focus:border-teal-500' : 'text-teal-300 bg-[#04080d] border-teal-500/50 focus:border-teal-400'} border rounded-md px-1 py-0.5 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none transition-all shadow-sm`}
            title="Ввод точного веса в граммах"
            placeholder="100"
          />
          <span className={`text-[10px] font-bold ${isLight ? 'text-teal-900' : 'text-teal-400'} ml-1 select-none`}>г</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => handleStep(10)}
        className={`w-5 h-5 ${isLight ? 'text-slate-700 hover:bg-slate-200 border-slate-300' : 'text-slate-300 hover:text-white hover:bg-slate-800 border-slate-700/80'} active:scale-90 rounded-md flex items-center justify-center font-bold text-xs transition border cursor-pointer`}
        title="Увеличить на 10г"
      >
        +
      </button>
    </div>
  );
};

export const FoodXETracker: React.FC<FoodXETrackerProps> = ({
  foodLogs = [],
  onAddFoodLog,
  onUpdateFoodLog,
  onAddGlucose,
  onAddInsulin,
  profile,
  latestGlucose,
  glucoseReadings = [],
  insulinLogs = [],
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
  onNavigateToSettings,
  bolusAccountingMode: propBolusAccountingMode,
  onBolusAccountingModeChange,
  onUpdateProfile,
  onOpenAddModal,
  isAdmin,
}) => {
  const { theme } = useTheme();
  const { language } = useTranslation();
  const isEn = language === 'en';
  const isLight = theme === 'light';

  // Admin status check (explicit prop or calculated via profile/email)
  const isUserAdmin = Boolean(isAdmin ?? checkIsAdminUser(profile));

  // Dynamic sugar forecast visibility setting (Admin-only toggle)
  const [isDynamicsAdminOnly, setIsDynamicsAdminOnly] = useState<boolean>(() => loadFoodDynamicsAdminOnly());
  const [isUpdatingDynamicsVisibility, setIsUpdatingDynamicsVisibility] = useState<boolean>(false);

  useEffect(() => {
    // Initial sync from server
    fetchWithRetry('/api/admin/food-dynamics-visibility')
      .then(res => res.json())
      .then(data => {
        if (data && data.success && typeof data.adminOnly === 'boolean') {
          setIsDynamicsAdminOnly(data.adminOnly);
          try {
            localStorage.setItem('diaba_food_dynamics_admin_only_v1', String(data.adminOnly));
          } catch {}
        }
      })
      .catch(() => {});

    const handleDynamicsVisibilityEvent = (e: any) => {
      if (e?.detail && typeof e.detail.adminOnly === 'boolean') {
        setIsDynamicsAdminOnly(e.detail.adminOnly);
      }
    };
    window.addEventListener('diaba:food-dynamics-admin-only-changed', handleDynamicsVisibilityEvent);
    return () => {
      window.removeEventListener('diaba:food-dynamics-admin-only-changed', handleDynamicsVisibilityEvent);
    };
  }, []);

  const handleToggleDynamicsAdminOnly = (newVal: boolean) => {
    setIsUpdatingDynamicsVisibility(true);
    setIsDynamicsAdminOnly(newVal);
    saveFoodDynamicsAdminOnly(newVal);
    setTimeout(() => setIsUpdatingDynamicsVisibility(false), 300);
  };

  // Quick navigation to Target Glucose settings
  const handleGoToTargetGlucoseSettings = () => {
    if (onNavigateToSettings) {
      onNavigateToSettings();
    } else {
      window.dispatchEvent(new CustomEvent('diaba:navigate-tab', { detail: 'settings' }));
    }
    setTimeout(() => {
      const el = document.getElementById('settings-target-glucose-card') || document.getElementById('settings-insulin-ratios-block');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
  };

  // Check if current user is on Free plan
  const isFreePlan = !subscription || subscription.plan === 'free' || !isSubscriptionActive(subscription);
  // Check if XE calculation feature is present in the current user's tariff plan
  const isXeUnlocked = isFeatureEnabledInUserPlan(subscription, plansConfig, ['хе', 'хлебн', 'калькулятор']);
  // Check if Bolus calculation feature is unlocked (strictly in PRO and VIP plans)
  const isBolusUnlocked = !isFreePlan && isFeatureEnabledInUserPlan(subscription, plansConfig, 'bolus_calculator');
  // Check if AI Photo Scanner and Photo attachment features are unlocked (strictly in PRO and VIP plans)
  const isPhotoScannerUnlocked = !isFreePlan && isFeatureEnabledInUserPlan(subscription, plansConfig, 'ai_food_scanner');

  // Load saved portion composition result from localStorage
  const savedState = loadSavedPortion();
  const [foodQuery, setFoodQuery] = useState<string>(savedState.foodQuery || '');
  const foodQueryTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Auto-expand textarea to fit all text AND wrapped placeholder without overflow or bottom-border clipping
  const adjustFoodQueryTextareaHeight = () => {
    const el = foodQueryTextareaRef.current;
    if (!el) return;

    const style = window.getComputedStyle(el);
    const borderY =
      (parseFloat(style.borderTopWidth) || 0) +
      (parseFloat(style.borderBottomWidth) || 0);

    let requiredHeight = 48;

    if (!el.value && el.placeholder && el.offsetWidth > 0) {
      const mirror = document.createElement('div');
      mirror.style.position = 'fixed';
      mirror.style.visibility = 'hidden';
      mirror.style.pointerEvents = 'none';
      mirror.style.left = '-9999px';
      mirror.style.top = '0';
      mirror.style.width = `${el.offsetWidth}px`;
      mirror.style.boxSizing = style.boxSizing;
      mirror.style.paddingTop = style.paddingTop;
      mirror.style.paddingRight = style.paddingRight;
      mirror.style.paddingBottom = style.paddingBottom;
      mirror.style.paddingLeft = style.paddingLeft;
      mirror.style.borderTopWidth = style.borderTopWidth;
      mirror.style.borderRightWidth = style.borderRightWidth;
      mirror.style.borderBottomWidth = style.borderBottomWidth;
      mirror.style.borderLeftWidth = style.borderLeftWidth;
      mirror.style.borderStyle = 'solid';
      mirror.style.fontFamily = style.fontFamily;
      mirror.style.fontSize = style.fontSize;
      mirror.style.fontWeight = style.fontWeight;
      mirror.style.lineHeight = style.lineHeight;
      mirror.style.letterSpacing = style.letterSpacing;
      mirror.style.textAlign = 'center';
      mirror.style.whiteSpace = 'pre-wrap';
      mirror.style.wordBreak = 'break-word';
      mirror.style.overflowWrap = 'break-word';
      mirror.textContent = el.placeholder;
      document.body.appendChild(mirror);
      const placeholderHeight = Math.ceil(mirror.getBoundingClientRect().height);
      document.body.removeChild(mirror);
      requiredHeight = Math.max(48, placeholderHeight);
    } else {
      el.style.height = 'auto';
      requiredHeight = Math.max(48, Math.ceil(el.scrollHeight + borderY));
    }

    const nextHeight = `${requiredHeight}px`;
    if (el.style.height !== nextHeight) {
      el.style.height = nextHeight;
    }
  };

  useEffect(() => {
    adjustFoodQueryTextareaHeight();
    const rafId = window.requestAnimationFrame(adjustFoodQueryTextareaHeight);
    window.addEventListener('resize', adjustFoodQueryTextareaHeight);

    const el = foodQueryTextareaRef.current;
    let resizeObserver: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      let lastWidth = el.offsetWidth;
      resizeObserver = new ResizeObserver(() => {
        if (!foodQueryTextareaRef.current) return;
        const currentWidth = foodQueryTextareaRef.current.offsetWidth;
        if (currentWidth !== lastWidth) {
          lastWidth = currentWidth;
          adjustFoodQueryTextareaHeight();
        }
      });
      resizeObserver.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', adjustFoodQueryTextareaHeight);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [foodQuery, language]);
  const [items, setItems] = useState<FoodItem[]>(savedState.items);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [aiNote, setAiNote] = useState<string>(savedState.aiNote || 'Сбалансированный прием пищи с умеренным ГИ.');
  const [lastSavedTime, setLastSavedTime] = useState<string>(savedState.savedAt);
  const [attachedPhoto, setAttachedPhoto] = useState<string | null>(null);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState<boolean>(false);
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const [isReferenceModalOpen, setIsReferenceModalOpen] = useState<boolean>(false);
  const [isLabelScannerModalOpen, setIsLabelScannerModalOpen] = useState<boolean>(false);
  const [isRecipeModalOpen, setIsRecipeModalOpen] = useState<boolean>(false);
  const [isAddCustomProductModalOpen, setIsAddCustomProductModalOpen] = useState<boolean>(false);
  const [isAddBasalModalOpen, setIsAddBasalModalOpen] = useState<boolean>(false);
  const [isInsulinReferenceModalOpen, setIsInsulinReferenceModalOpen] = useState<boolean>(false);
  const [isEnlargedPhotoOpen, setIsEnlargedPhotoOpen] = useState<boolean>(false);
  const [isGlucoseDynamicsModalOpen, setIsGlucoseDynamicsModalOpen] = useState<boolean>(false);

  // Quick Basal Entry State
  const [quickBasalUnits, setQuickBasalUnits] = useState<string>(() => String(profile.dailyBasalUnits || 16));
  const [quickBasalBrand, setQuickBasalBrand] = useState<string>(profile.basalInsulinName || 'Лантус (Гларгин)');
  const [quickBasalTime, setQuickBasalTime] = useState<'now' | 'custom' | 'today_22' | 'yesterday_22' | 'today_08'>('now');
  const [quickBasalCustomDateTime, setQuickBasalCustomDateTime] = useState<string>(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [quickBasalMsg, setQuickBasalMsg] = useState<string | null>(null);

  // Manual Add Item Form State
  const [isAddingCustomItem, setIsAddingCustomItem] = useState<boolean>(false);
  const [customItemName, setCustomItemName] = useState<string>(savedState.customItemName || '');
  const [customItemWeight, setCustomItemWeight] = useState<string>(savedState.customItemWeight || '100');
  const [customItemCarbs, setCustomItemCarbs] = useState<string>(savedState.customItemCarbs || '12');
  const [customItemCalories, setCustomItemCalories] = useState<string>(savedState.customItemCalories || '80');
  const [customItemGI, setCustomItemGI] = useState<string>(savedState.customItemGI || '45');

  // Bolus save state & interactive custom adjustment (null by default so bolus calculation dynamically reflects portion XE)
  const [customBolusDose, setCustomBolusDose] = useState<number | null>(null);
  const [isEditingDoseDirectly, setIsEditingDoseDirectly] = useState<boolean>(false);
  const [directDoseInput, setDirectDoseInput] = useState<string>('');
  const [bolusSavedMsg, setBolusSavedMsg] = useState<string | null>(null);
  const [isSavingBolus, setIsSavingBolus] = useState<boolean>(false);

  // Accelerometer Motion Activity Recognition state for XE & Bolus adjustment
  const [motionSettings, setMotionSettings] = useState<MotionActivitySettings>(() => getMotionActivitySettings());
  const [motionState, setMotionState] = useState<MotionDetectionState>(() => getMotionDetectionState());
  const [isActivityAdjustmentApplied, setIsActivityAdjustmentApplied] = useState<boolean>(false);
  const [isActivityAdjustmentDismissed, setIsActivityAdjustmentDismissed] = useState<boolean>(false);

  // Результаты физической активности после выключения датчика в Google Fit / Расчёте болюса
  const [completedSensorActivity, setCompletedSensorActivity] = useState<{
    activityType: 'walking' | 'cycling' | 'running';
    durationMinutes: number;
    steps: number;
    calories: number;
    xeBurned: number;
    glucoseDropMmol: number;
    discountPercent: number;
    discountUnits: number;
    completedAtIso: string;
    savedToDiary?: boolean;
  } | null>(() => {
    try {
      const raw = localStorage.getItem('diaba_pending_sensor_activity_diary_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.activityType) return parsed;
      }
    } catch {
      // ignore
    }
    return null;
  });
  const [activityDiarySavedMsg, setActivityDiarySavedMsg] = useState<string | null>(null);
  const lastRecordedSensorSessionRef = useRef<{
    activityType: 'walking' | 'cycling' | 'running';
    steps: number;
    durationSeconds: number;
  }>({
    activityType: 'walking',
    steps: 0,
    durationSeconds: 0,
  });

  // Intelligent Postprandial 2-Hour Reminder state
  const [postprandialReminderEnabled, setPostprandialReminderEnabled] = useState<boolean>(() => {
    const s = loadPostprandialSettings();
    return s.enabled && s.autoScheduleOnMealSave;
  });

  // Date and Time state for independent selection
  const [useCustomDateTime, setUseCustomDateTime] = useState<boolean>(savedState.useCustomDateTime ?? false);
  const [entryDate, setEntryDate] = useState<string>(savedState.entryDate || getTodayDateString());
  const [entryTime, setEntryTime] = useState<string>(savedState.entryTime || getCurrentTimeString());

  // Toast notifications for actions
  const [diarySyncToast, setDiarySyncToast] = useState<string | null>(null);

  // Last entered or AI photo recognized portion state
  const [savedLastPortion, setSavedLastPortion] = useState<SavedPortionState | null>(() => getLastUserPortion());
  const [lastPortionToastMsg, setLastPortionToastMsg] = useState<string | null>(null);

  // XE Calculation Standard (10g or 12g)
  const [carbsPerXE, setCarbsPerXE] = useState<number>(() => getCarbsPerXEPreference());

  // Food XE reference autocomplete suggestions
  const [foodSuggestions, setFoodSuggestions] = useState<FoodReferenceItem[]>([]);
  const [showFoodSuggestions, setShowFoodSuggestions] = useState<boolean>(false);
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState<number>(-1);
  const [detectedPortionWeight, setDetectedPortionWeight] = useState<number | null>(null);
  const suggestionsContainerRef = useRef<HTMLDivElement | null>(null);

  // Mobile elevated input dock: raises product input to the very top of screen when soft keyboard opens
  // so the product selection dropdown has maximum visible vertical space.
  const [isMobileInputElevated, setIsMobileInputElevated] = useState<boolean>(false);
  const queryWrapperRef = useRef<HTMLDivElement | null>(null);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInteractingWithDockRef = useRef<boolean>(false);

  const isMobileViewport = useCallback((): boolean => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 1024 || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  }, []);

  const syncMobileViewportMetrics = useCallback(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    const rawZoom = parseFloat(
      window.getComputedStyle(document.documentElement).getPropertyValue('--app-user-zoom') || '1'
    );
    const appZoom = Number.isFinite(rawZoom) && rawZoom > 0 ? rawZoom : 1;

    const offsetTop = vv ? Math.max(0, vv.offsetTop) : 0;
    const visibleHeight = vv ? vv.height : window.innerHeight;
    // Reserve only a 6px breathing edge right above the soft keyboard
    const maxDockHeight = Math.max(180, Math.floor((visibleHeight - 6) / appZoom));
    const dockTop = Math.floor(offsetTop / appZoom);

    document.documentElement.style.setProperty('--food-dock-top', `${dockTop}px`);
    document.documentElement.style.setProperty('--food-dock-max-h', `${maxDockHeight}px`);
  }, []);

  const dismissMobileInputElevation = useCallback((shouldBlur: boolean = true) => {
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current);
      blurTimeoutRef.current = null;
    }
    isInteractingWithDockRef.current = false;
    setIsMobileInputElevated(false);
    setShowFoodSuggestions(false);
    if (shouldBlur && foodQueryTextareaRef.current && document.activeElement === foodQueryTextareaRef.current) {
      foodQueryTextareaRef.current.blur();
    }
  }, []);

  useEffect(() => {
    if (!isMobileInputElevated) {
      window.requestAnimationFrame(adjustFoodQueryTextareaHeight);
      return;
    }

    syncMobileViewportMetrics();
    window.requestAnimationFrame(() => {
      syncMobileViewportMetrics();
      adjustFoodQueryTextareaHeight();
    });

    // Re-sync while iOS / Android soft keyboard animates into place
    const t1 = setTimeout(syncMobileViewportMetrics, 60);
    const t2 = setTimeout(syncMobileViewportMetrics, 180);
    const t3 = setTimeout(syncMobileViewportMetrics, 360);

    const handleViewportChange = () => {
      if (!isMobileViewport()) {
        setIsMobileInputElevated(false);
        return;
      }
      syncMobileViewportMetrics();
    };

    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleViewportChange);
    vv?.addEventListener('scroll', handleViewportChange);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, { passive: true });

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      vv?.removeEventListener('resize', handleViewportChange);
      vv?.removeEventListener('scroll', handleViewportChange);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange);
    };
  }, [isMobileInputElevated, isMobileViewport, syncMobileViewportMetrics]);

  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) {
        clearTimeout(blurTimeoutRef.current);
      }
    };
  }, []);

  // Helper to extract search term and any optional weight typed by user (e.g. "хлеб 60г" -> keyword "хлеб", weight 60)
  const parseFoodQueryInput = (raw: string): { searchKeyword: string; detectedWeight: number | null } => {
    const trimmed = raw.trim();
    if (!trimmed) return { searchKeyword: '', detectedWeight: null };

    // Match weight patterns like "60г", "60 г", "60 гр", "60 грамм", "150", "2 куска", etc.
    const weightMatch = trimmed.match(/(\d+(?:[.,]\d+)?)\s*(?:г|гр|грамм|г\.|мл)?(?:\s|$)/i);
    let detectedWeight: number | null = null;
    if (weightMatch) {
      const parsed = parseFloat(weightMatch[1].replace(',', '.'));
      if (!isNaN(parsed) && parsed > 0 && parsed <= 5000) {
        detectedWeight = parsed;
      }
    }

    // Clean out numbers and units to get the food name
    const cleanKeyword = trimmed
      .replace(/(\d+(?:[.,]\d+)?)\s*(?:г|гр|грамм|г\.|штук|шт|мл)/gi, '')
      .replace(/\b\d+\b/g, '')
      .trim();

    return {
      searchKeyword: cleanKeyword || trimmed,
      detectedWeight,
    };
  };

  // Update suggestions on query input
  const handleFoodQueryChange = (val: string) => {
    setFoodQuery(val);
    adjustFoodQueryTextareaHeight();

    const { searchKeyword, detectedWeight } = parseFoodQueryInput(val);
    setDetectedPortionWeight(detectedWeight);

    if (searchKeyword.length >= 1) {
      const q = searchKeyword.toLowerCase();
      const allFoods = NutritionDatabaseService.getAllFoods();

      const matched = allFoods.filter((item) => {
        const nameLower = item.name.toLowerCase();
        if (nameLower.includes(q)) return true;
        if (item.aliases && item.aliases.some((a) => a.toLowerCase().includes(q))) return true;
        if (item.brand && item.brand.toLowerCase().includes(q)) return true;
        return false;
      });

      // Relevance sort
      matched.sort((a, b) => {
        const aName = a.name.toLowerCase();
        const bName = b.name.toLowerCase();
        if (aName === q) return -1;
        if (bName === q) return 1;

        const aStarts = aName.startsWith(q);
        const bStarts = bName.startsWith(q);
        if (aStarts && !bStarts) return -1;
        if (!aStarts && bStarts) return 1;

        const aAliasStarts = a.aliases && a.aliases.some((al) => al.toLowerCase().startsWith(q));
        const bAliasStarts = b.aliases && b.aliases.some((al) => al.toLowerCase().startsWith(q));
        if (aAliasStarts && !bAliasStarts) return -1;
        if (!aAliasStarts && bAliasStarts) return 1;

        return aName.localeCompare(bName, 'ru');
      });

      setFoodSuggestions(matched.slice(0, 15));
      setShowFoodSuggestions(matched.length > 0);
      setSelectedSuggestionIdx(-1);
    } else {
      setFoodSuggestions([]);
      setShowFoodSuggestions(false);
      setSelectedSuggestionIdx(-1);
    }
  };

  // Add card to items when user selects a food product from dropdown
  const handleSelectSuggestion = (food: FoodReferenceItem) => {
    const weight = detectedPortionWeight || food.default_portion_g || 100;
    const carbs = parseFloat(((food.carbs_per_100g * weight) / 100).toFixed(1));
    const xe = parseFloat((carbs / carbsPerXE).toFixed(1));
    const calories = Math.round((food.kcal_per_100g * weight) / 100);
    const proteins = food.protein_per_100g !== undefined
      ? parseFloat(((food.protein_per_100g * weight) / 100).toFixed(1))
      : undefined;
    const fats = food.fat_per_100g !== undefined
      ? parseFloat(((food.fat_per_100g * weight) / 100).toFixed(1))
      : undefined;
    const gl = food.gi ? parseFloat(((food.gi * carbs) / 100).toFixed(1)) : undefined;

    const newItem: FoodItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      name: formatFoodItemDisplay({ name: food.name, weightGrams: weight }, 'г'),
      weightGrams: weight,
      carbs,
      carbsGrams: carbs,
      xe,
      breadUnits: xe,
      calories,
      proteins,
      fats,
      gi: food.gi,
      gl,
      carbsPer100g: food.carbs_per_100g,
      caloriesPer100g: food.kcal_per_100g,
      proteinsPer100g: food.protein_per_100g,
      fatsPer100g: food.fat_per_100g,
      clinicalNote: food.clinicalNote,
    };

    setCustomBolusDose(null);
    setIsEditingDoseDirectly(false);
    setItems((prev) => [...prev, newItem]);

    // Clear query, close dropdown, and return mobile elevated dock back inline
    setFoodQuery('');
    setShowFoodSuggestions(false);
    setFoodSuggestions([]);
    setSelectedSuggestionIdx(-1);
    setDetectedPortionWeight(null);
    if (isMobileInputElevated) {
      dismissMobileInputElevation(true);
    }

    // Toast confirmation
    setDiarySyncToast(`Карточка сохранена: ${food.name} (${weight}г → ${xe} ХЕ)`);
    setTimeout(() => setDiarySyncToast(null), 3500);

    // Recalculate textarea height for placeholder
    window.requestAnimationFrame(adjustFoodQueryTextareaHeight);
  };

  // Close dropdown (and mobile elevated dock) on outside click / touch
  useEffect(() => {
    const handleClickOutside = (ev: MouseEvent | TouchEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      const isInsideWrapper = queryWrapperRef.current?.contains(target);
      const isInsideSuggestions = suggestionsContainerRef.current?.contains(target);
      const isInsideTextarea = foodQueryTextareaRef.current?.contains(target);
      if (!isInsideWrapper && !isInsideSuggestions && !isInsideTextarea) {
        setShowFoodSuggestions(false);
        if (isMobileInputElevated) {
          dismissMobileInputElevation(true);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isMobileInputElevated, dismissMobileInputElevation]);

  useEffect(() => {
    const handleXEStandardChange = () => {
      setCarbsPerXE(getCarbsPerXEPreference());
    };
    window.addEventListener('diaba_xe_standard_changed', handleXEStandardChange);
    window.addEventListener('storage', handleXEStandardChange);
    return () => {
      window.removeEventListener('diaba_xe_standard_changed', handleXEStandardChange);
      window.removeEventListener('storage', handleXEStandardChange);
    };
  }, []);

  // Sync portion state whenever another module, voice diary or scanner saves a portion
  useEffect(() => {
    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<SavedPortionState>;
      if (customEvent.detail) {
        if (Array.isArray(customEvent.detail.items)) {
          setItems(customEvent.detail.items);
        }
        if (typeof customEvent.detail.foodQuery === 'string') {
          setFoodQuery(customEvent.detail.foodQuery);
        }
        if (typeof customEvent.detail.aiNote === 'string') {
          setAiNote(customEvent.detail.aiNote);
        }
        if (customEvent.detail.customItemName !== undefined) setCustomItemName(customEvent.detail.customItemName);
        if (customEvent.detail.customItemWeight !== undefined) setCustomItemWeight(customEvent.detail.customItemWeight);
        if (customEvent.detail.customItemCarbs !== undefined) setCustomItemCarbs(customEvent.detail.customItemCarbs);
        if (customEvent.detail.customItemCalories !== undefined) setCustomItemCalories(customEvent.detail.customItemCalories);
        if (customEvent.detail.customItemGI !== undefined) setCustomItemGI(customEvent.detail.customItemGI);
        if (customEvent.detail.useCustomDateTime !== undefined) setUseCustomDateTime(customEvent.detail.useCustomDateTime);
        if (customEvent.detail.entryDate !== undefined) setEntryDate(customEvent.detail.entryDate);
        if (customEvent.detail.entryTime !== undefined) setEntryTime(customEvent.detail.entryTime);
        if (customEvent.detail.customBolusDose !== undefined) setCustomBolusDose(customEvent.detail.customBolusDose);
        setLastSavedTime(customEvent.detail.savedAt || new Date().toISOString());
        setSavedLastPortion(getLastUserPortion());
      }
    };

    const handleStorageSync = (e: StorageEvent) => {
      // Sync only if another browser tab explicitly updated the active portion storage
      if (e.key === PORTION_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed) {
            setItems(Array.isArray(parsed.items) ? parsed.items : []);
            setFoodQuery(parsed.foodQuery || '');
            setAiNote(parsed.aiNote || '');
            if (parsed.customItemName !== undefined) setCustomItemName(parsed.customItemName);
            if (parsed.customItemWeight !== undefined) setCustomItemWeight(parsed.customItemWeight);
            if (parsed.customItemCarbs !== undefined) setCustomItemCarbs(parsed.customItemCarbs);
            if (parsed.customItemCalories !== undefined) setCustomItemCalories(parsed.customItemCalories);
            if (parsed.customItemGI !== undefined) setCustomItemGI(parsed.customItemGI);
            if (parsed.useCustomDateTime !== undefined) setUseCustomDateTime(parsed.useCustomDateTime);
            if (parsed.entryDate !== undefined) setEntryDate(parsed.entryDate);
            if (parsed.entryTime !== undefined) setEntryTime(parsed.entryTime);
            if (parsed.customBolusDose !== undefined) setCustomBolusDose(parsed.customBolusDose);
            setLastSavedTime(parsed.savedAt || new Date().toISOString());
            setSavedLastPortion(getLastUserPortion());
          }
        } catch {
          // ignore parsing error
        }
      } else if (e.key === LAST_USER_PORTION_KEY) {
        setSavedLastPortion(getLastUserPortion());
      }
    };

    window.addEventListener('diaba_portion_updated', handleUpdate);
    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('diaba_portion_updated', handleUpdate);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, []);

  const hasSavedLastPortion = Boolean(
    savedLastPortion && 
    Array.isArray(savedLastPortion.items) && 
    savedLastPortion.items.length > 0
  );

  const lastPortionSummary = hasSavedLastPortion
    ? savedLastPortion!.items.map((i) => i.name).slice(0, 2).join(', ') + (savedLastPortion!.items.length > 2 ? '...' : '')
    : '';

  // Automatically save portion composition on every modification
  useEffect(() => {
    savePortionToStorage({
      items,
      foodQuery,
      aiNote,
      customItemName,
      customItemWeight,
      customItemCarbs,
      customItemCalories,
      customItemGI,
      useCustomDateTime,
      entryDate,
      entryTime,
      customBolusDose,
      skipNotify: true,
    });
    setLastSavedTime(new Date().toISOString());
  }, [
    items,
    foodQuery,
    aiNote,
    customItemName,
    customItemWeight,
    customItemCarbs,
    customItemCalories,
    customItemGI,
    useCustomDateTime,
    entryDate,
    entryTime,
    customBolusDose,
  ]);

  // Individual item editing modal / inline state
  const [editingItemIdx, setEditingItemIdx] = useState<number | null>(null);
  const [editItemName, setEditItemName] = useState<string>('');
  const [editItemWeight, setEditItemWeight] = useState<string>('100');
  const [editItemCarbs, setEditItemCarbs] = useState<string>('12');
  const [editItemCalories, setEditItemCalories] = useState<string>('80');
  const [editItemXE, setEditItemXE] = useState<string>('1.0');
  const [editItemGI, setEditItemGI] = useState<string>('');

  const handleStartEditItem = (idx: number) => {
    const it = items[idx];
    if (!it) return;
    setEditingItemIdx(idx);
    setEditItemName(it.name);
    setEditItemWeight(String(it.weightGrams ?? 100));
    setEditItemCarbs(String(it.carbs));
    setEditItemCalories(String(it.calories));
    setEditItemXE(String(it.xe));
    setEditItemGI(it.gi !== undefined ? String(it.gi) : '');
  };

  const handleSaveEditItem = () => {
    if (editingItemIdx === null) return;
    setCustomBolusDose(null);
    setIsEditingDoseDirectly(false);
    const name = editItemName.trim() || 'Продукт';
    const weight = parseFloat(editItemWeight.replace(',', '.')) || 100;
    const carbs = parseFloat(editItemCarbs.replace(',', '.')) || 0;
    const xe = parseFloat(editItemXE.replace(',', '.')) || parseFloat((carbs / carbsPerXE).toFixed(1));
    const calories = Math.round(parseFloat(editItemCalories.replace(',', '.')) || (carbs * 4));
    const gi = editItemGI ? parseInt(editItemGI, 10) : undefined;

    const copy = [...items];
    if (copy[editingItemIdx]) {
      const formattedName = formatFoodItemDisplay({ name, weightGrams: weight }, 'г');
      copy[editingItemIdx] = {
        ...copy[editingItemIdx],
        name: formattedName,
        weightGrams: weight,
        carbs,
        xe,
        calories,
        gi,
        gl: gi ? parseFloat(((gi * carbs) / 100).toFixed(1)) : undefined,
        carbsPer100g: weight > 0 ? (carbs * 100) / weight : copy[editingItemIdx].carbsPer100g,
        caloriesPer100g: weight > 0 ? (calories * 100) / weight : copy[editingItemIdx].caloriesPer100g,
      };
      setItems(copy);
    }
    setEditingItemIdx(null);
  };

  // Saved to reference database status tracker
  const [savedToReferenceKeys, setSavedToReferenceKeys] = useState<Set<string>>(() => new Set());

  const getFoodItemCleanName = (name: string): string => {
    return (name || '').replace(/\s*\(\d+\s*(?:г|g)\)$/i, '').trim();
  };

  const isItemSavedToReference = (item: FoodItem, idx: number): boolean => {
    const cleanName = getFoodItemCleanName(item.name).toLowerCase();
    const itemKey = item.id || `portion_${cleanName}_${idx}`;
    if (savedToReferenceKeys.has(itemKey) || savedToReferenceKeys.has(cleanName)) {
      return true;
    }
    const customFoods = NutritionDatabaseService.getCustomFoods();
    return customFoods.some((cf) => cf.normalizedName === cleanName || cf.name.toLowerCase() === cleanName);
  };

  const handleSaveItemToReference = (item: FoodItem, idx: number) => {
    try {
      const cleanName = getFoodItemCleanName(item.name);
      if (!cleanName) return;

      const customFoods = NutritionDatabaseService.getCustomFoods();
      const existingProduct = customFoods.find(
        (cf) => (cf.normalizedName || cf.name || '').toLowerCase().trim() === cleanName.toLowerCase().trim()
      );

      const weight = item.weightGrams && item.weightGrams > 0 ? item.weightGrams : 100;
      const carbs100 = item.carbsPer100g !== undefined 
        ? item.carbsPer100g 
        : (item.carbs !== undefined ? parseFloat(((item.carbs / weight) * 100).toFixed(1)) : 0);
      const kcal100 = item.caloriesPer100g !== undefined 
        ? item.caloriesPer100g 
        : (item.calories !== undefined ? Math.round((item.calories / weight) * 100) : 0);
      const prot100 = item.proteinsPer100g !== undefined 
        ? item.proteinsPer100g 
        : (item.proteins !== undefined ? parseFloat(((item.proteins / weight) * 100).toFixed(1)) : 0);
      const fat100 = item.fatsPer100g !== undefined 
        ? item.fatsPer100g 
        : (item.fats !== undefined ? parseFloat(((item.fats / weight) * 100).toFixed(1)) : 0);

      const xeStandard = getCarbsPerXEPreference ? getCarbsPerXEPreference() : 12;
      const xe100 = parseFloat((carbs100 / xeStandard).toFixed(2));
      const gramsPerXE = carbs100 > 0 ? parseFloat(((100 * xeStandard) / carbs100).toFixed(1)) : 0;

      const newProduct: FoodReferenceItem = {
        id: existingProduct?.id || `custom_photo_${Date.now()}_${idx}`,
        name: cleanName,
        normalizedName: cleanName.toLowerCase(),
        category: 'Мои продукты',
        categoryId: 'custom_user',
        aliases: [cleanName.toLowerCase()],
        unit: 'г',
        state: 'COOKED',
        kcal_per_100g: kcal100,
        carbs_per_100g: carbs100,
        protein_per_100g: prot100,
        fat_per_100g: fat100,
        xe_per_100g: xe100,
        grams_per_xe: gramsPerXE,
        default_portion_g: weight,
        gi: item.gi,
        gl: item.gl,
        clinicalNote: `Распознано ИИ по фото: порция ${weight}г содержит ${item.carbs ?? 0}г угл. (${item.xe ?? 0} ХЕ)`,
        source: 'custom',
        source_type: 'user',
        is_estimated: false,
        status: 'USER_VERIFIED',
      };

      saveUserCustomProduct(newProduct);

      const itemKey = item.id || `portion_${cleanName.toLowerCase()}_${idx}`;
      setSavedToReferenceKeys((prev) => new Set(prev).add(itemKey).add(cleanName.toLowerCase()));

      if (existingProduct) {
        setDiarySyncToast(`«${cleanName}» уже есть в справочнике ХЕ (данные обновлены, дубликат исключён)!`);
      } else {
        setDiarySyncToast(`«${cleanName}» успешно сохранён в справочник ХЕ (раздел «Мои продукты»)!`);
      }
      setTimeout(() => setDiarySyncToast(null), 4000);
    } catch (e) {
      console.error('Failed to save portion to reference DB:', e);
      setDiarySyncToast('Ошибка при сохранении в справочник ХЕ');
      setTimeout(() => setDiarySyncToast(null), 3000);
    }
  };

  // Quick Glucose entry inline state
  const [quickGlucoseInput, setQuickGlucoseInput] = useState<string>('');
  const [quickGlucoseMsg, setQuickGlucoseMsg] = useState<string | null>(null);

  // AI Meal Advisor chat state
  const [advisorInput, setAdvisorInput] = useState<string>('');
  const [advisorResponse, setAdvisorResponse] = useState<string | null>(
    '⚠️ Рекомендации являются информационными и не заменяют консультацию эндокринолога.\n\nСейчас уровень сахара (8.5 ммоль/л) слегка выше вашей целевой нормы (7.8). Пельмени содержат быстроусвояемое тесто и имеют высокий гликемический индекс.\n\nЕсли планируете съесть пельмени:\n1. Ограничьте порцию до 150г (около 2.5 ХЕ).\n2. Добавьте свежие овощи или зелень для замедления всасывания углеводов.\n3. Рассчитайте болюсный инсулин с учетом вашего УК (1.2 ед/ХЕ).'
  );
  const [isAdvisorLoading, setIsAdvisorLoading] = useState<boolean>(false);

  const getEntryTimestamp = () => {
    if (!useCustomDateTime) return new Date().toISOString();
    try {
      const [year, month, day] = entryDate.split('-').map(Number);
      const [hours, minutes] = entryTime.split(':').map(Number);
      return new Date(year, month - 1, day, hours, minutes, 0).toISOString();
    } catch {
      return new Date().toISOString();
    }
  };

  // Compute totals in grams and ХЕ with complete NaN guards
  const totalWeight = Math.round(items.reduce((sum, item) => sum + (typeof item.weightGrams === 'number' && !isNaN(item.weightGrams) ? item.weightGrams : 0), 0));
  const totalCarbs = parseFloat(items.reduce((sum, item) => {
    const val = typeof item.carbs === 'number' && !isNaN(item.carbs) ? item.carbs : 0;
    return sum + val;
  }, 0).toFixed(1));
  const totalXE = parseFloat(items.reduce((sum, item) => {
    let xeVal = 0;
    if (typeof item.xe === 'number' && !isNaN(item.xe) && item.xe >= 0) {
      xeVal = item.xe;
    } else if (typeof item.carbs === 'number' && !isNaN(item.carbs)) {
      xeVal = item.carbs / carbsPerXE;
    }
    return sum + xeVal;
  }, 0).toFixed(1));
  const totalCalories = items.reduce((sum, item) => sum + (typeof item.calories === 'number' && !isNaN(item.calories) ? item.calories : 0), 0);
  const totalProteins = parseFloat(items.reduce((sum, item) => sum + (typeof item.proteins === 'number' && !isNaN(item.proteins) ? item.proteins : ((item.calories || 0) * 0.15) / 4), 0).toFixed(1));
  const totalFats = parseFloat(items.reduce((sum, item) => sum + (typeof item.fats === 'number' && !isNaN(item.fats) ? item.fats : ((item.calories || 0) * 0.25) / 9), 0).toFixed(1));

  // User selected or profile default insulins participating in calculation & diary binding
  const getInitialBolusBrand = () => {
    try {
      const activeProfiles = InsulinService.getUserProfiles();
      const bolusProfile = activeProfiles.find(p => p.role === 'bolus' && p.isActive !== false);
      if (bolusProfile) return bolusProfile.tradeName;
    } catch {}
    return profile.bolusInsulinName || 'НовоРапид (Аспарт)';
  };

  const getInitialBasalBrand = () => {
    try {
      const activeProfiles = InsulinService.getUserProfiles();
      const basalProfile = activeProfiles.find(p => p.role === 'basal' && p.isActive !== false);
      if (basalProfile) return basalProfile.tradeName;
    } catch {}
    if (profile.basalInsulinName) return profile.basalInsulinName;
    const lastBasal = insulinLogs.find((l) => l.type === 'basal');
    return lastBasal?.brand || lastBasal?.insulinName || 'Лантус (Гларгин 100)';
  };

  const [selectedBolusBrand, setSelectedBolusBrand] = useState<string>(getInitialBolusBrand);

  // Calculate 24-hour basal (long-acting) insulin coverage
  const NOW_MS = Date.now();
  const basalLogs24h = insulinLogs.filter((log) => {
    if (log.type !== 'basal') return false;
    const logTime = new Date(log.timestamp).getTime();
    return (NOW_MS - logTime) <= 24 * 60 * 60 * 1000;
  });
  const totalBasal24h = basalLogs24h.reduce((sum, item) => sum + item.units, 0);
  const hasBasalIn24h = basalLogs24h.length > 0;
  const latestBasalLog = hasBasalIn24h ? basalLogs24h[0] : null;

  const [selectedBasalBrand, setSelectedBasalBrand] = useState<string>(getInitialBasalBrand);

  const [autoLinkBolusWithFood, setAutoLinkBolusWithFood] = useState<boolean>(false);
  const [isInsulinDirectoryOpen, setIsInsulinDirectoryOpen] = useState<boolean>(false);
  const [insulinBindToast, setInsulinBindToast] = useState<string | null>(null);

  // Synchronize when global insulin profile or profile props change
  useEffect(() => {
    const handleProfileChange = (e: Event) => {
      const custom = e as CustomEvent;
      if (custom.detail?.profile) {
        const p = custom.detail.profile;
        if (p.role === 'bolus') {
          setSelectedBolusBrand(p.tradeName);
        } else if (p.role === 'basal') {
          setSelectedBasalBrand(p.tradeName);
        }
      }
    };

    window.addEventListener('diaba_insulin_profile_changed', handleProfileChange);
    return () => {
      window.removeEventListener('diaba_insulin_profile_changed', handleProfileChange);
    };
  }, []);

  useEffect(() => {
    if (profile.bolusInsulinName) {
      setSelectedBolusBrand(profile.bolusInsulinName);
    }
    if (profile.basalInsulinName) {
      setSelectedBasalBrand(profile.basalInsulinName);
    }
  }, [profile.bolusInsulinName, profile.basalInsulinName]);

  // Pharmacodynamic analysis using full reference database:
  const refBolusItem = findInsulinReference(selectedBolusBrand) || findInsulinReference(profile.bolusInsulinName || '');
  const refBasalItem = findInsulinReference(selectedBasalBrand) || findInsulinReference(profile.basalInsulinName || '');

  const basalLower = selectedBasalBrand.toLowerCase();
  const isBasalUltraLong = refBasalItem?.category === 'ultra_long' || basalLower.includes('тресиба') || basalLower.includes('деглюдек') || basalLower.includes('туджео') || basalLower.includes('300') || basalLower.includes('degludec');
  const isBasalDetemir = refBasalItem?.id === 'levemir' || basalLower.includes('левемир') || basalLower.includes('детемир') || basalLower.includes('detemir');
  const isBasalNPH = refBasalItem?.category === 'intermediate_nph' || basalLower.includes('протафан') || basalLower.includes('нпх') || basalLower.includes('хумулин нпх') || basalLower.includes('isophane');

  const bolusLower = selectedBolusBrand.toLowerCase();
  const isBolusUltraRapid = refBolusItem?.category === 'ultra_fast' || bolusLower.includes('фиасп') || bolusLower.includes('люмджев') || bolusLower.includes('fiasp') || bolusLower.includes('lyumjev');
  const isBolusRegular = refBolusItem?.category === 'regular_human' || bolusLower.includes('актрапид') || bolusLower.includes('регуляр') || bolusLower.includes('ринсулин р') || bolusLower.includes('regular');

  // Dynamic IOB duration based on bolus formulation pulled directly from official database:
  const bolusKpis = getBolusKineticsKpis(refBolusItem || selectedBolusBrand);
  const bolusActivePhaseHours = bolusKpis.activePhaseHours;
  const bolusActivePhaseMinutes = bolusKpis.activePhaseMinutes;
  const bolusActivePhaseDisplay = bolusKpis.activePhaseDisplayRu;
  const bolusResidualMinutes = bolusKpis.residualActionMinutes;
  const bolusResidualDisplay = bolusKpis.residualActionDisplayRu;

  const bolusNominalDiaHours = refBolusItem?.durationHours || (isBolusUltraRapid ? 3.0 : isBolusRegular ? 5.0 : 4.0);
  const bolusDiaHours = bolusActivePhaseHours;
  const bolusOnsetMinutes = refBolusItem?.onsetMinutes || (isBolusUltraRapid ? 5 : isBolusRegular ? 30 : 15);
  const bolusTailMinutes = bolusResidualMinutes;

  // Check for NPH peak activity: intermediate NPH has a peak between 4 and 8 hours after injection
  let isNphPeakActive = false;
  if (isBasalNPH && latestBasalLog) {
    const elapsedHrs = (NOW_MS - new Date(latestBasalLog.timestamp).getTime()) / (3600 * 1000);
    if (elapsedHrs >= 4 && elapsedHrs <= 8) {
      isNphPeakActive = true;
    }
  }

  // Basal stability factor based on pharmacological formulation
  const basalStabilityFactor = isBasalUltraLong ? 1.08 : isBasalDetemir ? 0.95 : 1.0;
  
  // Effective basal units available for background clearing (from 24h log or profile daily units)
  const effectiveBasalUnits = totalBasal24h > 0 ? totalBasal24h : (profile.dailyBasalUnits || 16);

  // Safe base carbohydrate ratio (УК) from user profile with robust fallback
  const userCarbohydrateRatio = (typeof profile?.carbohydrateRatio === 'number' && !isNaN(profile.carbohydrateRatio) && profile.carbohydrateRatio > 0)
    ? profile.carbohydrateRatio
    : (typeof profile?.icr === 'number' && !isNaN(profile.icr) && profile.icr > 0 ? profile.icr : 1.2);

  // Computed dynamic Carbohydrate Ratio (УК) based on basal insulin dose and pharmacokinetics
  const rawBasalDiscount = Math.min(
    0.35,
    Math.max(0.10, ((effectiveBasalUnits / (effectiveBasalUnits + 48)) * basalStabilityFactor) + (isNphPeakActive ? 0.08 : 0))
  );
  const discountPercent = Math.round(rawBasalDiscount * 100);
  const calculatedBasalUK = parseFloat((userCarbohydrateRatio * (1 - rawBasalDiscount)).toFixed(2));
  const calculatedGlargineUK = calculatedBasalUK;

  const [useBasalUK, setUseBasalUKState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('diaba_uk_source_mode');
      if (saved === 'basal') return true;
      if (saved === 'profile') return false;
    } catch {
      // ignore
    }
    return false;
  });

  const setUseBasalUK = (val: boolean) => {
    setUseBasalUKState(val);
    try {
      localStorage.setItem('diaba_uk_source_mode', val ? 'basal' : 'profile');
    } catch {
      // ignore
    }
  };
  const useGlargineUK = useBasalUK;
  const setUseGlargineUK = setUseBasalUK;

  // Active УК to use for calculation (guaranteed finite positive number)
  const effectiveUK = useBasalUK ? (calculatedBasalUK || userCarbohydrateRatio) : userCarbohydrateRatio;

  // Configurable Fresh Glucose Recency & Target Glucose Correction Logic
  const maxAgeMinutes = profile.freshGlucoseMaxAgeMinutes ?? 30;
  const GLUCOSE_MAX_AGE_MS = maxAgeMinutes * 60 * 1000;
  const latestGlucoseTimeMs = latestGlucose ? new Date(latestGlucose.timestamp).getTime() : 0;
  const glucoseAgeMinutes = latestGlucoseTimeMs > 0 ? Math.floor((NOW_MS - latestGlucoseTimeMs) / 60000) : null;
  const isGlucoseFresh = latestGlucoseTimeMs > 0 && (NOW_MS - latestGlucoseTimeMs) <= GLUCOSE_MAX_AGE_MS;

  const targetGlucoseVal = profile.glucoseCorrectionTarget ?? profile.targetGlucose ?? 5.5; // Configurable target correction
  const isf = (typeof profile.insulinSensitivity === 'number' && profile.insulinSensitivity > 0) ? profile.insulinSensitivity : 2.5; // Sensitivity factor (ФЧИ: ммоль/л на 1 ед)

  const isPortionEmpty = items.length === 0 || totalXE <= 0;
  const mealInsulin = isPortionEmpty ? 0 : Math.max(0, parseFloat((totalXE * effectiveUK).toFixed(1)));

  // Glucose correction is required ONLY when fresh measurement is present and strictly above target
  const isCorrectionRequired = Boolean(
    isGlucoseFresh &&
    latestGlucose &&
    latestGlucose.value > targetGlucoseVal &&
    (latestGlucose.value - targetGlucoseVal) >= 0.2
  );

  const isGlucoseBelowTarget = Boolean(
    isGlucoseFresh &&
    latestGlucose &&
    latestGlucose.value < targetGlucoseVal &&
    (targetGlucoseVal - latestGlucose.value) >= 0.1
  );

  const deficitGlucose = (isGlucoseBelowTarget && latestGlucose)
    ? parseFloat((targetGlucoseVal - latestGlucose.value).toFixed(1))
    : 0;

  // Price of 1 XE in glucose (ЦХЕ = ФЧИ × УК, ммоль/л на 1 ХЕ, например: 2.5 × 1.2 = 3.0 ммоль/л на 1 ХЕ)
  const cxeFactor = Math.max(1.0, parseFloat((isf * effectiveUK).toFixed(2)));
  const neededHypoXE = deficitGlucose > 0
    ? parseFloat((deficitGlucose / cxeFactor).toFixed(1))
    : 0;
  const neededHypoCarbsGrams = Math.round(neededHypoXE * carbsPerXE);

  let glucoseCorrectionUnits = 0;
  if (isCorrectionRequired && latestGlucose) {
    const excessGlucose = latestGlucose.value - targetGlucoseVal;
    glucoseCorrectionUnits = parseFloat((excessGlucose / isf).toFixed(1));
  } else if (isGlucoseBelowTarget && !isPortionEmpty) {
    // Low glucose hypo-prevention deduction applies when eating carbohydrates
    glucoseCorrectionUnits = -parseFloat((deficitGlucose / isf).toFixed(1));
  }

  // Active Insulin on Board (IOB) with dynamic drug formulation timing (max 3h active + остаточное действие 60 мин)
  const [deductActiveInsulin, setDeductActiveInsulin] = useState<boolean>(true);
  
  // Bolus active phase accounting mode:
  // 'strict_3h'  = strictly 3 hours total (no residual tail after 3 hours)
  // 'tail_60m'   = 3 hours active glucose lowering + 60 min soft residual tail (остаточное действие 60 мин)
  const [internalBolusAccountingMode, setInternalBolusAccountingMode] = useState<'strict_3h' | 'tail_60m'>(() => {
    try {
      const saved = localStorage.getItem('diaba_bolus_accounting_mode');
      if (saved === 'strict_3h' || saved === 'strict_3_5h') return 'strict_3h';
      if (saved === 'tail_60m' || saved === 'tail_30m') return 'tail_60m';
    } catch {
      // ignore
    }
    return propBolusAccountingMode || 'tail_60m';
  });

  const bolusAccountingMode = propBolusAccountingMode || internalBolusAccountingMode;

  useEffect(() => {
    if (propBolusAccountingMode && propBolusAccountingMode !== internalBolusAccountingMode) {
      setInternalBolusAccountingMode(propBolusAccountingMode);
    }
  }, [propBolusAccountingMode, internalBolusAccountingMode]);

  const handleSetBolusAccountingMode = (mode: 'strict_3h' | 'tail_60m') => {
    setInternalBolusAccountingMode(mode);
    try {
      localStorage.setItem('diaba_bolus_accounting_mode', mode);
      window.dispatchEvent(new CustomEvent('diaba_bolus_accounting_mode_changed', { detail: mode }));
    } catch {
      // ignore
    }
    onBolusAccountingModeChange?.(mode);
  };

  const activeBolusResult = calculateActiveBolusInsulin(
    insulinLogs,
    NOW_MS,
    bolusDiaHours,
    bolusOnsetMinutes,
    bolusAccountingMode,
    bolusTailMinutes
  );
  const activeBolusIOB = activeBolusResult.totalActiveUnits;
  const activeBoluses = activeBolusResult.activeBoluses;
  const hasActiveBolus = activeBolusResult.hasActiveBolus;

  // Pharmacodynamic display labels & interactive pharmacokinetics
  const bolusKineticsInfo = {
    nameRu: refBolusItem?.nameRu || selectedBolusBrand.split(' ')[0].replace(/[^а-яА-Яa-zA-Z0-9-]/g, '') || 'NovoRapid',
    fullName: refBolusItem 
      ? `${refBolusItem.nameRu} (${refBolusItem.innRu})` 
      : selectedBolusBrand,
    innRu: isEn
      ? (isBolusUltraRapid ? 'Insulin aspart (+ nicotinamide)' : isBolusRegular ? 'Human regular insulin' : 'Insulin aspart / lispro')
      : (refBolusItem?.innRu || (isBolusUltraRapid ? 'Инсулин аспарт (+ никотинамид)' : isBolusRegular ? 'Инсулин растворимый человеческий' : 'Инсулин аспарт / лизпро')),
    categoryLabel: isEn
      ? (isBolusUltraRapid ? 'Ultra-fast analog' : isBolusRegular ? 'Short human (Regular)' : 'Rapid-acting analog')
      : (refBolusItem?.categoryLabelRu || (isBolusUltraRapid ? 'Сверхбыстрый аналог' : isBolusRegular ? 'Короткий человеческий (Регуляр)' : 'Быстродействующий аналог')),
    categoryShortLabel: isEn
      ? (refBolusItem?.category === 'ultra_fast' ? 'Ultra-fast' : refBolusItem?.category === 'regular_human' ? 'Regular' : 'Rapid-acting')
      : (refBolusItem?.category === 'ultra_fast' ? 'Сверхбыстрый' : refBolusItem?.category === 'regular_human' ? 'Регуляр (Короткий)' : 'Ультракороткий'),
    onsetDisplay: refBolusItem 
      ? (refBolusItem.onsetMinutes <= 5 ? (isEn ? '3–5 min' : '3–5 мин') : refBolusItem.onsetMinutes <= 15 ? (isEn ? '10–15 min' : '10–15 мин') : `${refBolusItem.onsetMinutes} ${isEn ? 'min' : 'мин'}`)
      : (isBolusUltraRapid ? (isEn ? '3–5 min' : '3–5 мин') : isBolusRegular ? (isEn ? '25–30 min' : '25–30 мин') : (isEn ? '10–15 min' : '10–15 мин')),
    peakDisplay: isEn
      ? (isBolusUltraRapid ? '30–60 min' : isBolusRegular ? '1.5–3.5 h' : '1–2.5 h')
      : (refBolusItem?.peakDescriptionRu || (isBolusUltraRapid ? '30–60 мин' : isBolusRegular ? '1.5–3.5 ч' : '1–2.5 ч')),
    durationDisplay: isEn
      ? (isBolusUltraRapid ? '3–4 hours' : isBolusRegular ? '6–8 hours' : '3.5–4.5 hours')
      : (refBolusItem?.durationDescriptionRu || (isBolusUltraRapid ? '3–4 часа' : isBolusRegular ? '6–8 часов' : '3.5–4.5 часа')),
    recommendationRu: isEn
      ? (isBolusUltraRapid ? 'Inject immediately before meal (0–2 min) or right after starting meal' : isBolusRegular ? 'Requires mandatory 25–30 min pre-meal pause' : 'Optimal pre-meal pause 10–15 minutes')
      : (refBolusItem?.timingDescriptionRu || (isBolusUltraRapid ? 'Вводится непосредственно перед едой (за 0–2 мин) или сразу после начала еды' : isBolusRegular ? 'Требует обязательную паузу 25–30 минут перед приемом пищи' : 'Оптимальная пауза 10–15 минут до приема пищи')),
    manufacturer: refBolusItem?.manufacturer || '',
    clinicalNotes: isEn ? (refBolusItem?.clinicalNotesRu || '') : (refBolusItem?.clinicalNotesRu || ''),
    activePhaseDisplay: bolusActivePhaseDisplay,
    residualActionDisplay: bolusResidualDisplay,
    activePhaseHours: bolusActivePhaseHours,
    activePhaseMinutes: bolusActivePhaseMinutes,
    residualMinutes: bolusResidualMinutes,
  };

  const basalKineticsInfo = {
    nameRu: refBasalItem?.nameRu || selectedBasalBrand.split(' ')[0].replace(/[^а-яА-Яa-zA-Z0-9-]/g, '') || 'Lantus',
    fullName: refBasalItem 
      ? `${refBasalItem.nameRu} (${refBasalItem.innRu})` 
      : selectedBasalBrand,
    innRu: isEn ? 'Insulin glargine' : (refBasalItem?.innRu || 'Инсулин гларгин'),
    profileType: refBasalItem 
      ? `${refBasalItem.categoryLabelRu} (${refBasalItem.durationDescriptionRu})`
      : (isEn
          ? (isBasalUltraLong ? 'Ultra-long (36–42h)' : isBasalDetemir ? 'Long (16–20h)' : isBasalNPH ? (isNphPeakActive ? 'NPH: Peak active (4–8h)!' : 'Intermediate (12–16h)') : 'Long (24h)')
          : (isBasalUltraLong ? 'Сверхдлинный (36–42ч)' : isBasalDetemir ? 'Длинный (16–20ч)' : isBasalNPH ? (isNphPeakActive ? 'НПХ: Активен пик (4–8ч)!' : 'Средней длительности (12–16ч)') : 'Длинный (24ч)')),
    curveRu: isEn
      ? (isBasalUltraLong ? 'Flat peakless ultra-stable background' : isBasalDetemir ? 'Smooth background with albumin binding' : isBasalNPH ? (isNphPeakActive ? 'Pronounced NPH peak active — bolus requirement reduced by 8%' : 'Has pronounced peak 4–8 hours post-injection') : 'Peakless daily basal profile (Glargine 100)')
      : (refBasalItem?.clinicalNotesRu || refBasalItem?.peakDescriptionRu || (isBasalUltraLong ? 'Абсолютно беспиковый, сверхстабильный фон' : isBasalDetemir ? 'Равномерный фон со связыванием с альбумином' : isBasalNPH ? (isNphPeakActive ? 'Идет выраженный пик действия НПХ — потребность в болюсе снижена на 8%' : 'Имеет выраженный пик через 4–8 часов после инъекции') : 'Беспиковый суточный базальный профиль (Гларгин 100)')),
    timingDescription: isEn ? (refBasalItem?.timingDescriptionRu || '') : (refBasalItem?.timingDescriptionRu || ''),
    storage: isEn ? (refBasalItem?.storageRulesRu || '') : (refBasalItem?.storageRulesRu || ''),
  };

  const basalShortName = basalKineticsInfo.nameRu;

  const grossInsulin = (!isPortionEmpty || isCorrectionRequired)
    ? parseFloat((mealInsulin + (isGlucoseFresh ? glucoseCorrectionUnits : 0)).toFixed(1))
    : 0;

  // Listen to motion activity detector updates & settings events (only active when user enabled motionSettings.enabled)
  useEffect(() => {
    let unsubscribe = () => {};
    if (motionSettings.enabled) {
      unsubscribe = startMotionDetection((newState) => {
        setMotionState(newState);
      });
    } else {
      stopMotionDetection();
    }

    const handleSettingsChange = (e: any) => {
      const nextSettings = e.detail || getMotionActivitySettings();
      if (motionSettings.enabled && !nextSettings.enabled) {
        const activeType: 'walking' | 'cycling' | 'running' =
          lastRecordedSensorSessionRef.current.activityType || 'walking';
        const recordedSec = lastRecordedSensorSessionRef.current.durationSeconds || 0;
        const durationMin = recordedSec >= 60 ? Math.round(recordedSec / 60) : 30;
        const recordedSteps = lastRecordedSensorSessionRef.current.steps || 0;
        const summary = buildCompletedActivitySummary(activeType, durationMin, recordedSteps);
        setCompletedSensorActivity(summary);
        setActivityDiarySavedMsg(null);
        try {
          localStorage.setItem('diaba_pending_sensor_activity_diary_v1', JSON.stringify(summary));
        } catch {
          // ignore
        }
      }
      setMotionSettings(nextSettings);
    };

    const handleStateUpdated = (e: any) => {
      if (e.detail) setMotionState(e.detail);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('diaba_motion_settings_changed', handleSettingsChange);
      window.addEventListener('diaba_motion_state_updated', handleStateUpdated);
    }

    return () => {
      unsubscribe();
      if (typeof window !== 'undefined') {
        window.removeEventListener('diaba_motion_settings_changed', handleSettingsChange);
        window.removeEventListener('diaba_motion_state_updated', handleStateUpdated);
      }
    };
  }, [motionSettings.enabled]);

  // Reset dismissed flag whenever detected activity changes so new activity can apply discount
  const prevActivityRef = useRef<MotionActivityType>(motionState.currentActivity);
  useEffect(() => {
    if (prevActivityRef.current !== motionState.currentActivity) {
      prevActivityRef.current = motionState.currentActivity;
      setIsActivityAdjustmentDismissed(false);
      if (motionSettings.autoApplyInCalculator || motionState.isManualLocked) {
        setCustomBolusDose(null);
      }
    }
  }, [motionState.currentActivity, motionState.isManualLocked, motionSettings.autoApplyInCalculator]);

  // Motion Activity Adjustment (Walking / Cycling / Running via Accelerometer)
  const isMotionActive =
    motionState.currentActivity === 'walking' ||
    motionState.currentActivity === 'cycling' ||
    motionState.currentActivity === 'running';
  const motionAdjustment = useMemo(() => {
    return calculateActivityDoseAdjustment({
      baseDose: grossInsulin,
      totalXE,
      activity: motionState.currentActivity,
      settings: motionSettings,
    });
  }, [grossInsulin, totalXE, motionState.currentActivity, motionSettings]);

  const shouldApplyActivityDiscount = Boolean(
    motionSettings.enabled &&
    isMotionActive &&
    !isActivityAdjustmentDismissed &&
    (motionSettings.autoApplyInCalculator || isActivityAdjustmentApplied || motionState.isManualLocked)
  );

  const effectiveActivityDiscountUnits = shouldApplyActivityDiscount ? motionAdjustment.discountUnits : 0;

  // Net recommended bolus subtracting active insulin (< 3 hours) and accelerometer activity discount
  const effectiveIOBDeduction = deductActiveInsulin ? activeBolusIOB : 0;
  const totalRecommendedInsulin = (!isPortionEmpty || isCorrectionRequired)
    ? Math.max(0, parseFloat((grossInsulin - effectiveIOBDeduction - effectiveActivityDiscountUnits).toFixed(1)))
    : 0;

  const handleApplyActivityDiscount = () => {
    setIsActivityAdjustmentApplied(true);
    setIsActivityAdjustmentDismissed(false);
    setCustomBolusDose(null);
  };

  const handleDismissActivityDiscount = () => {
    setIsActivityAdjustmentApplied(false);
    setIsActivityAdjustmentDismissed(true);
    setCustomBolusDose(null);
  };

  const handleSelectMotionActivityMode = async (mode: MotionActivityType | null) => {
    if (mode && mode !== 'still' && !motionState.permissionGranted) {
      await requestAccelerometerPermission();
    }
    setManualActivityLock(mode);
    if (mode && mode !== 'still') {
      setIsActivityAdjustmentApplied(true);
      setIsActivityAdjustmentDismissed(false);
    } else {
      setIsActivityAdjustmentApplied(false);
      setIsActivityAdjustmentDismissed(false);
    }
    setCustomBolusDose(null);
  };

  // Track active sensor activity while sensors are enabled so we can summarize it when turned off
  useEffect(() => {
    if (!motionSettings.enabled) return;
    const activeType =
      motionState.currentActivity === 'walking' ||
      motionState.currentActivity === 'cycling' ||
      motionState.currentActivity === 'running'
        ? motionState.currentActivity
        : motionState.lockedActivity === 'walking' ||
          motionState.lockedActivity === 'cycling' ||
          motionState.lockedActivity === 'running'
        ? motionState.lockedActivity
        : null;

    if (activeType) {
      lastRecordedSensorSessionRef.current.activityType = activeType;
    }
    if ((motionState.steps || 0) > lastRecordedSensorSessionRef.current.steps) {
      lastRecordedSensorSessionRef.current.steps = motionState.steps || 0;
    }
    if ((motionState.sessionDurationSeconds || 0) > lastRecordedSensorSessionRef.current.durationSeconds) {
      lastRecordedSensorSessionRef.current.durationSeconds = motionState.sessionDurationSeconds || 0;
    }
  }, [
    motionSettings.enabled,
    motionState.currentActivity,
    motionState.lockedActivity,
    motionState.steps,
    motionState.sessionDurationSeconds,
  ]);

  const buildCompletedActivitySummary = (
    type: 'walking' | 'cycling' | 'running',
    durationMinutes: number,
    rawSteps?: number
  ) => {
    const durMin = Math.max(5, Math.min(360, Math.round(durationMinutes)));
    const weightKg = Math.max(30, Number(profile.weight || profile.weightKg || 70));
    const met = type === 'running' ? 8.0 : type === 'cycling' ? 6.0 : 3.8;
    const calories = Math.max(15, Math.round(((met * 3.5 * weightKg) / 200) * durMin));
    const xeBurned = parseFloat(Math.max(0.2, calories / 110).toFixed(1));
    const safeUk = Math.max(0.1, effectiveUK || 1.2);
    const safeIsf = Math.max(0.1, isf || 2.0);
    const glucoseDropMmol = parseFloat(Math.max(0.4, xeBurned * (safeIsf / safeUk)).toFixed(1));
    const steps =
      rawSteps && rawSteps > 0
        ? rawSteps
        : durMin * (type === 'running' ? 145 : type === 'cycling' ? 75 : 95);
    const adj = calculateActivityDoseAdjustment({
      baseDose: grossInsulin,
      totalXE,
      activity: type,
      settings: motionSettings,
    });

    return {
      activityType: type,
      durationMinutes: durMin,
      steps,
      calories,
      xeBurned,
      glucoseDropMmol,
      discountPercent: adj.discountPercent,
      discountUnits: adj.discountUnits,
      completedAtIso: new Date().toISOString(),
      savedToDiary: false,
    };
  };

  const handleEnableAccelerometerDirect = async () => {
    await requestAccelerometerPermission();
    setActivityDiarySavedMsg(null);
    lastRecordedSensorSessionRef.current = {
      activityType: completedSensorActivity?.activityType || 'walking',
      steps: 0,
      durationSeconds: 0,
    };
    const updated = saveMotionActivitySettings({ enabled: true });
    setMotionSettings(updated);
    startMotionDetection((st) => setMotionState(st));
  };

  const handleDisableAccelerometerDirect = () => {
    const activeType: 'walking' | 'cycling' | 'running' =
      motionState.currentActivity === 'walking' ||
      motionState.currentActivity === 'cycling' ||
      motionState.currentActivity === 'running'
        ? motionState.currentActivity
        : motionState.lockedActivity === 'walking' ||
          motionState.lockedActivity === 'cycling' ||
          motionState.lockedActivity === 'running'
        ? motionState.lockedActivity
        : lastRecordedSensorSessionRef.current.activityType || 'walking';

    const recordedSec = Math.max(
      motionState.sessionDurationSeconds || 0,
      lastRecordedSensorSessionRef.current.durationSeconds || 0
    );
    const durationMin = recordedSec >= 60 ? Math.round(recordedSec / 60) : 30;
    const recordedSteps = Math.max(
      motionState.steps || 0,
      lastRecordedSensorSessionRef.current.steps || 0
    );

    const summary = buildCompletedActivitySummary(activeType, durationMin, recordedSteps);
    setCompletedSensorActivity(summary);
    setActivityDiarySavedMsg(null);
    try {
      localStorage.setItem('diaba_pending_sensor_activity_diary_v1', JSON.stringify(summary));
    } catch {
      // ignore
    }

    setManualActivityLock(null);
    stopMotionDetection();
    const updated = saveMotionActivitySettings({ enabled: false, manualLockActivity: null });
    setMotionSettings(updated);
    setMotionState(getMotionDetectionState());
    setIsActivityAdjustmentApplied(false);
    setIsActivityAdjustmentDismissed(false);
    setCustomBolusDose(null);
  };

  const handleUpdateCompletedActivityParams = (
    newType: 'walking' | 'cycling' | 'running',
    newDurationMin?: number
  ) => {
    const dur = newDurationMin ?? (completedSensorActivity?.durationMinutes || 30);
    const summary = buildCompletedActivitySummary(newType, dur);
    setCompletedSensorActivity(summary);
    setActivityDiarySavedMsg(null);
    try {
      localStorage.setItem('diaba_pending_sensor_activity_diary_v1', JSON.stringify(summary));
    } catch {
      // ignore
    }
  };

  const handleSaveSensorActivityToDiary = (e?: React.MouseEvent) => {
    const activityToSave =
      completedSensorActivity || buildCompletedActivitySummary('walking', 30);

    const actNameRu =
      activityToSave.activityType === 'running'
        ? 'Бег'
        : activityToSave.activityType === 'cycling'
        ? 'Велосипед'
        : 'Ходьба';
    const actNameEn =
      activityToSave.activityType === 'running'
        ? 'Running'
        : activityToSave.activityType === 'cycling'
        ? 'Cycling'
        : 'Walking';
    const actTitle = isEn ? actNameEn : actNameRu;

    const nowDate = new Date();
    const nowMinOfDay = nowDate.getHours() * 60 + nowDate.getMinutes();
    const startMin = Math.max(0, Math.min(1420, nowMinOfDay - activityToSave.durationMinutes));
    const resolvedTime = buildSessionTimestampMs(getLocalDateIso(nowDate), startMin);

    // 1. Save into Google Fit activity sessions for forecast chart
    const existingSessions = getSavedActivitySessions().filter(
      (s) => s.id !== 'gf-sensor-saved' && s.id !== 'sensor-live-activity'
    );
    const newGfSession: PhysicalActivitySession = {
      id: `gf-diary-${Date.now()}`,
      name: `${actNameRu} (Google Fit)`,
      type: activityToSave.activityType,
      startMinuteOffset: resolvedTime.startMinuteOffset,
      dateIso: resolvedTime.dateIso,
      timeStr: resolvedTime.timeStr,
      startTimestampMs: resolvedTime.startTimestampMs,
      durationMin: activityToSave.durationMinutes,
      intensity:
        activityToSave.activityType === 'running'
          ? 'vigorous'
          : activityToSave.activityType === 'cycling'
          ? 'moderate'
          : 'light',
      steps: activityToSave.steps,
      calories: activityToSave.calories,
      source: 'google_fit',
      syncedAt: nowDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isRealActivity: true,
      isLiveSensor: false,
    };
    saveActivitySessions([...existingSessions, newGfSession]);
    const gfState = getGoogleFitState(nowDate);
    saveGoogleFitDailyMetrics({
      steps: Math.max(gfState.todaySteps, activityToSave.steps),
      calories: Math.max(gfState.todayCalories, activityToSave.calories),
      activeMinutes: Math.max(gfState.todayActiveMinutes, activityToSave.durationMinutes),
    });

    // 2. Add entry to main Diary stream (via onAddFoodLog, same format as SportActivityCalculatorModal)
    onAddFoodLog({
      timestamp: getEntryTimestamp(),
      foodName: `🏃 ${actTitle} • Google Fit (${activityToSave.durationMinutes} ${isEn ? 'min' : 'мин'})`,
      name: `🏃 ${actTitle} • Google Fit (${activityToSave.durationMinutes} ${isEn ? 'min' : 'мин'})`,
      dishComposition: `🏃 ${actTitle} (${activityToSave.durationMinutes} ${isEn ? 'min' : 'мин'}, ${activityToSave.steps} ${isEn ? 'steps' : 'шагов'}, -${activityToSave.calories} ${isEn ? 'kcal' : 'ккал'}, ${isEn ? 'glucose drop' : 'спад СК'} ~-${activityToSave.glucoseDropMmol} ${isEn ? 'mmol/L' : 'ммоль/л'})`,
      notes: isEn
        ? `Google Fit / Motion sensors: ${actNameEn} (${activityToSave.durationMinutes} min, ${activityToSave.steps} steps). Burned ~${activityToSave.calories} kcal (-${activityToSave.xeBurned} BU), estimated glucose drop: -${activityToSave.glucoseDropMmol} mmol/L.`
        : `Google Fit / Датчики движения: ${actNameRu} (${activityToSave.durationMinutes} мин, ${activityToSave.steps} шагов). Сожжено ~${activityToSave.calories} ккал (эквивалент -${activityToSave.xeBurned} ХЕ), расчётный спад сахара: -${activityToSave.glucoseDropMmol} ммоль/л.`,
      mealType: 'snack',
      items: [
        {
          id: `sport-gf-${Date.now()}`,
          name: `🏃 ${actTitle} — Google Fit (${activityToSave.durationMinutes} ${isEn ? 'min' : 'мин'}, ${activityToSave.steps} ${isEn ? 'steps' : 'шаг.'})`,
          weightGrams: activityToSave.durationMinutes,
          carbs: 0,
          breadUnits: -activityToSave.xeBurned,
          calories: activityToSave.calories,
          xe: -activityToSave.xeBurned,
        },
      ],
      totalCarbs: 0,
      carbsGrams: 0,
      totalXE: -activityToSave.xeBurned,
      breadUnits: -activityToSave.xeBurned,
      totalCalories: activityToSave.calories,
      calories: activityToSave.calories,
      aiAnalysis: isEn
        ? `Physical activity results (Google Fit): ${actNameEn}, ${activityToSave.durationMinutes} min, ${activityToSave.steps} steps, burned ~${activityToSave.calories} kcal (-${activityToSave.xeBurned} BU), projected glucose drop: -${activityToSave.glucoseDropMmol} mmol/L.`
        : `Результаты физической активности (Google Fit): ${actNameRu}, ${activityToSave.durationMinutes} мин, ${activityToSave.steps} шагов, расход ~${activityToSave.calories} ккал (-${activityToSave.xeBurned} ХЕ), расчётное снижение сахара: -${activityToSave.glucoseDropMmol} ммоль/л.`,
    });

    if (e?.currentTarget) {
      animateFlyToDiary(
        e.currentTarget as HTMLElement,
        `🏃 ${actTitle} (${activityToSave.durationMinutes} мин • -${activityToSave.glucoseDropMmol} ммоль/л)`
      );
    } else {
      animateFlyToDiary(
        null,
        `🏃 ${actTitle} (${activityToSave.durationMinutes} мин • -${activityToSave.glucoseDropMmol} ммоль/л)`
      );
    }

    const updatedSaved = { ...activityToSave, savedToDiary: true };
    setCompletedSensorActivity(updatedSaved);
    try {
      localStorage.setItem('diaba_pending_sensor_activity_diary_v1', JSON.stringify(updatedSaved));
    } catch {
      // ignore
    }

    const msg = isEn
      ? `Physical activity results (${actNameEn}, ${activityToSave.durationMinutes} min, -${activityToSave.calories} kcal, -${activityToSave.glucoseDropMmol} mmol/L) added to diary!`
      : `Результаты физической активности (${actNameRu}, ${activityToSave.durationMinutes} мин, ${activityToSave.steps} шагов, -${activityToSave.calories} ккал, спад СК ~-${activityToSave.glucoseDropMmol} ммоль/л) добавлены в дневник!`;
    setActivityDiarySavedMsg(msg);
    setDiarySyncToast(msg);
    setTimeout(() => {
      setDiarySyncToast(null);
    }, 4500);
  };

  const handleCycleMotionSensitivity = () => {
    const current = motionSettings.sensitivity || 'normal';
    const next: MotionSensitivityLevel = current === 'normal' ? 'low' : current === 'low' ? 'high' : 'normal';
    const updated = saveMotionActivitySettings({ sensitivity: next });
    setMotionSettings(updated);
  };

  const handleAddActivityHypoCarbs = (extraXE: number) => {
    const extraCarbs = Math.round(extraXE * carbsPerXE);
    const activityName =
      motionState.currentActivity === 'running'
        ? isEn
          ? 'Extra carbs for running (hypo protection)'
          : 'Углеводы под бег (защита от гипогликемии)'
        : motionState.currentActivity === 'cycling'
        ? isEn
          ? 'Extra carbs for cycling (hypo protection)'
          : 'Углеводы под велосипед (защита от гипогликемии)'
        : isEn
        ? 'Extra carbs for walking (hypo protection)'
        : 'Углеводы под ходьбу (защита от гипогликемии)';
    const newItem: FoodItem = {
      id: `motion-carbs-${Date.now()}`,
      name: activityName,
      weightGrams: extraCarbs,
      carbs: extraCarbs,
      xe: extraXE,
      calories: extraCarbs * 4,
    };
    setItems((prev) => [...prev, newItem]);
    setCustomBolusDose(null);
  };

  // Interactive dose step and direct input handlers
  const handleStepBolus = (delta: number) => {
    const current = customBolusDose !== null ? customBolusDose : totalRecommendedInsulin;
    const next = Math.max(0, Math.min(50, parseFloat((current + delta).toFixed(1))));
    setCustomBolusDose(next);
  };

  const handleDirectDoseInputChange = (valStr: string) => {
    setDirectDoseInput(valStr);
    const parsed = parseFloat(valStr.replace(',', '.'));
    if (!isNaN(parsed) && parsed >= 0 && parsed <= 50) {
      setCustomBolusDose(parseFloat(parsed.toFixed(1)));
    }
  };

  // Portion composition signature to trigger automatic live bolus recalculation
  const portionSignature = items
    .map((it) => `${it.name}:${it.weightGrams || 0}:${it.carbs || 0}:${it.xe || 0}`)
    .join('|');
  const prevPortionSigRef = useRef<string>(portionSignature);
  const [bolusSyncFlash, setBolusSyncFlash] = useState<boolean>(false);

  // Synchronize bolus calculation automatically whenever portion composition changes
  useEffect(() => {
    if (prevPortionSigRef.current !== portionSignature) {
      prevPortionSigRef.current = portionSignature;
      // Portion composition changed! Automatically reset custom dose and synchronize live bolus
      setCustomBolusDose(null);
      setIsEditingDoseDirectly(false);
      setBolusSyncFlash(true);
      const timer = setTimeout(() => setBolusSyncFlash(false), 1600);
      return () => clearTimeout(timer);
    }
  }, [portionSignature]);

  // If portion is empty and no glucose correction is needed, automatically clear stale custom boluses
  useEffect(() => {
    if (isPortionEmpty && !isCorrectionRequired && customBolusDose !== null && customBolusDose !== 0) {
      setCustomBolusDose(null);
    }
  }, [isPortionEmpty, isCorrectionRequired]);

  const handleQuickAddGlucose = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(quickGlucoseInput.replace(',', '.'));
    if (!val || isNaN(val) || val <= 0 || val > 35) return;
    if (onAddGlucose) {
      onAddGlucose({
        timestamp: new Date().toISOString(),
        value: val,
        mealContext: 'before_meal',
        notes: 'Свежий замер в калькуляторе ХЕ',
      });
      setQuickGlucoseInput('');
      setQuickGlucoseMsg(`Замер ${val} ммоль/л сохранен! Выполнена коррекция до ${targetGlucoseVal} ммоль/л.`);
      setTimeout(() => setQuickGlucoseMsg(null), 4000);
    }
  };

  const handleQuickAddBasal = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const val = parseFloat(quickBasalUnits.replace(',', '.'));
    if (!val || isNaN(val) || val <= 0 || val > 100) return;
    if (!onAddInsulin) return;

    let timestamp = new Date().toISOString();
    if (quickBasalTime === 'today_22') {
      const d = new Date();
      d.setHours(22, 0, 0, 0);
      timestamp = d.toISOString();
    } else if (quickBasalTime === 'yesterday_22') {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      d.setHours(22, 0, 0, 0);
      timestamp = d.toISOString();
    } else if (quickBasalTime === 'today_08') {
      const d = new Date();
      d.setHours(8, 0, 0, 0);
      timestamp = d.toISOString();
    } else if (quickBasalTime === 'custom') {
      try {
        const parsed = new Date(quickBasalCustomDateTime);
        if (!isNaN(parsed.getTime())) {
          timestamp = parsed.toISOString();
        }
      } catch {}
    } else {
      // 'now'
      timestamp = new Date().toISOString();
    }

    onAddInsulin({
      timestamp,
      type: 'basal',
      brand: quickBasalBrand || profile.basalInsulinName || 'Лантус (Гларгин)',
      units: val,
      notes: 'Базальный фон (введено в калькуляторе ХЕ)',
    });

    const dateStr = new Date(timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    setQuickBasalMsg(`Базальный инсулин ${val} ед. (${quickBasalBrand || 'Гларгин'}) зафиксирован на ${dateStr}! УК обновлен.`);
    setTimeout(() => setQuickBasalMsg(null), 4500);
  };

  const processPhotoFile = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      setDiarySyncToast(isEn ? 'Photo size must not exceed 25 MB' : 'Размер фото не должен превышать 25 МБ');
      setTimeout(() => setDiarySyncToast(null), 4000);
      return;
    }

    if (!isPhotoScannerUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }

    let photoBase64: string | null = null;
    try {
      const compressed = await compressImageForAI(file, 1280, 1280, 0.85);
      photoBase64 = compressed.base64;
    } catch (err) {
      console.warn('Photo compression fallback:', err);
      try {
        photoBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      } catch (readErr) {
        console.error('Failed to read image file:', readErr);
        setDiarySyncToast('Не удалось загрузить выбранное фото');
        setTimeout(() => setDiarySyncToast(null), 3000);
        return;
      }
    }

    if (photoBase64) {
      setAttachedPhoto(photoBase64);
      setDiarySyncToast('Фото подтверждено! Выполняется автоматический расчёт ХЕ...');
      // Automatically calculate XE immediately without needing to press Calculate button!
      await handleCalculateAI(photoBase64, foodQuery);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await processPhotoFile(file);
    }
    // Reset file input so re-selecting the same file fires change event
    e.target.value = '';
  };

  const handlePasteImage = async (e: React.ClipboardEvent) => {
    const clipItems = e.clipboardData?.items;
    if (!clipItems) return;
    for (let i = 0; i < clipItems.length; i++) {
      const item = clipItems[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await processPhotoFile(file);
          return;
        }
      }
    }
  };

  const handleCalculateAI = async (photoBase64Override?: string | null | unknown, textQueryOverride?: string) => {
    if (!isXeUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }

    const currentPhoto = typeof photoBase64Override === 'string'
      ? photoBase64Override
      : (photoBase64Override === null ? null : attachedPhoto);
    const currentQuery = typeof textQueryOverride === 'string' ? textQueryOverride : foodQuery;

    if (!currentQuery.trim() && !currentPhoto) return;

    if (isMobileInputElevated) {
      dismissMobileInputElevation(true);
    }

    // Instant local calculation if text without photo AND portion is currently empty
    if (!currentPhoto && currentQuery.trim() && items.length === 0) {
      const localDet = calculateFoodDeterministic(currentQuery.trim());
      if (localDet.items && localDet.items.length > 0) {
        setItems(localDet.items);
        setAiNote(localDet.aiAnalysis || '');
      }
    }

    setIsLoading(true);
    try {
      const isPhoto = Boolean(currentPhoto);
      let detectedMime = 'image/jpeg';
      if (typeof currentPhoto === 'string') {
        const mimeMatch = currentPhoto.match(/^data:([^;,]+);base64,/i);
        if (mimeMatch && mimeMatch[1]) {
          detectedMime = mimeMatch[1].trim();
        }
      }

      const res = await fetchWithRetry('/api/gemini/calculate-food', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          foodInput: currentQuery.trim() || undefined,
          photoBase64: currentPhoto || undefined,
          mimeType: isPhoto ? detectedMime : undefined,
        }),
      });
      const data = await res.json();
      if (!data.success || !data.data) {
        throw new Error(
          data.error ||
            (isEn
              ? 'Could not recognize meal composition from photo.'
              : 'Не удалось распознать блюдо по фото. Попробуйте сделать фото ближе или добавьте название текстом.')
        );
      }

      if (data.data.items && data.data.items.length > 0) {
        const incomingItems: FoodItem[] = data.data.items.map((i: FoodItem, idx: number) => ({
          ...i,
          id: i.id || `photo_food_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
          isEstimated: i.isEstimated ?? true,
        }));

        let finalItems: FoodItem[];
        if (isPhoto && items.length > 0) {
          // APPEND dishes from photo to already written dishes in portion; do NOT replace
          finalItems = [...items, ...incomingItems];
        } else {
          finalItems = incomingItems;
        }

        setItems(finalItems);

        if (!isPhoto) {
          const qText = finalItems.map((i: FoodItem) => `${i.name} ${i.weightGrams}г`).join(', ');
          setFoodQuery(qText);
          savePortionToStorage({
            items: finalItems,
            foodQuery: qText,
            aiNote: data.data.aiAnalysis || '',
            source: 'manual',
            skipNotify: true,
          });
        } else {
          // Для распознанного блюда по фото текст не сохраняем в блоке введения описания еды
          setFoodQuery('');
          window.requestAnimationFrame(adjustFoodQueryTextareaHeight);
          savePortionToStorage({
            items: finalItems,
            foodQuery: '',
            aiNote: data.data.aiAnalysis || '',
            source: 'ai_photo',
            skipNotify: true,
          });
        }
        setSavedLastPortion(getLastUserPortion());

        if (isPhoto) {
          const addedNames = incomingItems.map((i) => i.name).join(', ');
          setDiarySyncToast(
            items.length > 0
              ? `Блюдо по фото (${addedNames}) рассчитано и добавлено к порции!`
              : `Блюдо по фото (${addedNames}) успешно рассчитано!`
          );
          setTimeout(() => setDiarySyncToast(null), 4000);
          setAttachedPhoto(null);
        }
      } else if (isPhoto) {
        const msg =
          data.data.aiAnalysis ||
          (isEn
            ? 'Food was not detected in the photo. Add a clarification above and press Recognize.'
            : 'На фото не удалось различить еду. Введите уточнение в поле выше и нажмите «Распознать».');
        setAiNote(msg);
        setDiarySyncToast(msg);
        setTimeout(() => setDiarySyncToast(null), 5000);
      }
      if (data.data.aiAnalysis) {
        setAiNote(data.data.aiAnalysis);
      }
    } catch (err: any) {
      console.warn("Backend food calc error, using deterministic calculation result:", err);
      if (currentPhoto) {
        const errText =
          err?.message && !String(err.message).toLowerCase().includes('fetch')
            ? err.message
            : 'Не удалось распознать блюдо по фото. Проверьте соединение или нажмите «Распознать» повторно.';
        setDiarySyncToast(errText);
        setTimeout(() => setDiarySyncToast(null), 4500);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleAskAdvisor = async () => {
    if (!isXeUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    if (!advisorInput.trim()) return;
    setIsAdvisorLoading(true);
    try {
      const hypoTrend = analyzeReadingsTrendForHypo(glucoseReadings, profile);
      const activityHypoSnackAdvice =
        hypoTrend.activitySnackAdvice ||
        evaluateActivityHypoRiskAndSnackAdvice({
          currentGlucose: latestGlucose?.value || 7.2,
          hypoThresholdMmol: profile?.hypoThreshold || 3.9,
        });

      const res = await fetchWithRetry('/api/gemini/advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentGlucose: latestGlucose?.value || 7.2,
          plannedMeal: advisorInput,
          userProfile: profile,
          basalInsulin24h: totalBasal24h,
          hasBasalIn24h,
          effectiveUK,
          useGlargineUK,
          activityHypoSnackAdvice,
          hypoTrend,
        }),
      });
      const data = await res.json();
      if (data.success && data.text) {
        setAdvisorResponse(data.text);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsAdvisorLoading(false);
    }
  };

  const handleRemoveItem = (index: number) => {
    setCustomBolusDose(null);
    setIsEditingDoseDirectly(false);
    const updated = items.filter((_, i) => i !== index);
    setItems(updated);
  };

  const handleUpdateItemWeight = (index: number, newWeight: number) => {
    if (newWeight <= 0) return;
    setCustomBolusDose(null);
    setIsEditingDoseDirectly(false);
    const target = items[index];
    if (!target) return;
    const currentWeight = target.weightGrams || 100;

    // Keep or derive baseline nutrition per 100g to avoid compounding rounding errors
    const carbsPer100g = target.carbsPer100g ?? (currentWeight > 0 ? (target.carbs * 100) / currentWeight : 0);
    const caloriesPer100g = target.caloriesPer100g ?? (currentWeight > 0 ? (target.calories * 100) / currentWeight : 0);
    const proteinsPer100g = target.proteinsPer100g ?? (currentWeight > 0 && target.proteins !== undefined ? (target.proteins * 100) / currentWeight : undefined);
    const fatsPer100g = target.fatsPer100g ?? (currentWeight > 0 && target.fats !== undefined ? (target.fats * 100) / currentWeight : undefined);

    const calculatedCarbs = parseFloat(((carbsPer100g * newWeight) / 100).toFixed(1));
    const calculatedXE = parseFloat((calculatedCarbs / carbsPerXE).toFixed(1));
    const calculatedCalories = Math.round((caloriesPer100g * newWeight) / 100);
    const calculatedProteins = proteinsPer100g !== undefined ? parseFloat(((proteinsPer100g * newWeight) / 100).toFixed(1)) : undefined;
    const calculatedFats = fatsPer100g !== undefined ? parseFloat(((fatsPer100g * newWeight) / 100).toFixed(1)) : undefined;
    const calculatedGL = target.gi ? parseFloat(((target.gi * calculatedCarbs) / 100).toFixed(1)) : undefined;

    const updatedWeight = Math.round(newWeight * 10) / 10;
    const updatedItem: FoodItem = {
      ...target,
      name: formatFoodItemDisplay({ name: target.name, weightGrams: updatedWeight }, 'г'),
      weightGrams: updatedWeight,
      carbsPer100g,
      caloriesPer100g,
      proteinsPer100g,
      fatsPer100g,
      carbs: calculatedCarbs,
      xe: calculatedXE,
      calories: calculatedCalories,
      proteins: calculatedProteins,
      fats: calculatedFats,
      gl: calculatedGL,
    };
    const copy = [...items];
    copy[index] = updatedItem;
    setItems(copy);
  };

  const handleAddCustomProduct = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomBolusDose(null);
    setIsEditingDoseDirectly(false);
    const name = customItemName.trim();
    if (!name) return;
    const weight = parseFloat(customItemWeight) || 100;
    const carbs = parseFloat(customItemCarbs) || 0;
    const xe = parseFloat((carbs / carbsPerXE).toFixed(1));
    const calories = parseFloat(customItemCalories) || Math.round(carbs * 4);
    const gi = customItemGI ? parseInt(customItemGI, 10) : undefined;

    const newItem: FoodItem = {
      name: formatFoodItemDisplay({ name, weightGrams: weight }, 'г'),
      weightGrams: weight,
      carbs,
      xe,
      calories,
      gi,
      gl: gi ? parseFloat(((gi * carbs) / 100).toFixed(1)) : undefined,
      carbsPer100g: weight > 0 ? (carbs * 100) / weight : 0,
      caloriesPer100g: weight > 0 ? (calories * 100) / weight : 0,
    };

    const copy = [...items, newItem];
    setItems(copy);
    setCustomItemName('');
    setCustomItemWeight('100');
    setCustomItemCarbs('12');
    setCustomItemCalories('80');
    setCustomItemGI('45');
    setIsAddingCustomItem(false);
  };

  const handleClearAllItems = () => {
    if (items.length === 0 && !foodQuery) return;
    setItems([]);
    setAiNote('');
    setFoodQuery('');
    setCustomBolusDose(null);
    savePortionToStorage({
      items: [],
      foodQuery: '',
      aiNote: '',
      customBolusDose: null,
      isExplicitlyEmpty: true,
      skipNotify: false,
    });
  };

  const handleRestoreLastPortion = () => {
    const last = getLastUserPortion();
    if (!last || !last.items || last.items.length === 0) {
      setLastPortionToastMsg('Предыдущий состав порции пока не сохранен. Введите продукты или сфотографируйте блюдо!');
      setTimeout(() => setLastPortionToastMsg(null), 3500);
      return;
    }

    setCustomBolusDose(null);
    setIsEditingDoseDirectly(false);
    setItems(last.items);
    const qText = last.foodQuery || last.items.map((i) => `${i.name} ${i.weightGrams}г`).join(', ');
    setFoodQuery(qText);
    const note = last.aiNote || (last.source === 'ai_photo' ? 'Распознано ИИ по фото' : 'Состав порции из истории');
    setAiNote(note);

    savePortionToStorage({
      items: last.items,
      foodQuery: qText,
      aiNote: note,
      source: last.source,
      skipNotify: true,
    });

    const isPhoto = last.source === 'ai_photo';
    const sourceLabel = isPhoto ? 'AI-фото' : 'последний ввод';
    const safeLastItems = last.items || [];
    const totalGrams = safeLastItems.reduce((acc, it) => acc + (it.weightGrams || 0), 0);
    const totalCarbsVal = safeLastItems.reduce((acc, it) => acc + (it.carbs || 0), 0);
    const totalXeVal = (totalCarbsVal / carbsPerXE).toFixed(1);

    setLastPortionToastMsg(
      `Загружен последний состав порции (${sourceLabel}): ${safeLastItems.map((i) => i.name).join(', ')} (${totalGrams} г, ${totalXeVal} ХЕ)`
    );
    setTimeout(() => setLastPortionToastMsg(null), 5000);
  };

  const effectiveBolusUnits = customBolusDose !== null ? customBolusDose : totalRecommendedInsulin;

  // Dynamics timeline binding: strictly bound to exact times of:
  // 1. Blood glucose measurement (latest diary reading)
  // 2. Meal intake (latest diary meal or current calculator meal)
  // 3. Bolus injection (active bolus within 3h / tail)
  // and from this earliest time leads the modeling.
  const timelineDynamicsBinding = useMemo(() => {
    // 1. Reading (Latest)
    const reading = latestGlucose || (glucoseReadings && glucoseReadings.length > 0
      ? [...glucoseReadings].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0]
      : null);
    const readingMs = reading?.timestamp ? new Date(reading.timestamp).getTime() : null;
    const readingTimeStr = readingMs ? new Date(readingMs).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : null;
    const readingVal = reading ? reading.value : null;

    // 2. Meal (Latest diary meal or currently calculated portion)
    const currentCalculatorMealMs = useCustomDateTime && entryDate && entryTime
      ? new Date(`${entryDate}T${entryTime}`).getTime()
      : NOW_MS;

    const getLogXE = (l: any): number => {
      if (!l) return 0;
      if (typeof l.totalXE === 'number' && l.totalXE > 0) return l.totalXE;
      if (typeof l.breadUnits === 'number' && l.breadUnits > 0) return l.breadUnits;
      if (typeof l.xe === 'number' && l.xe > 0) return l.xe;
      const c = l.totalCarbs ?? l.carbsGrams ?? l.carbs ?? 0;
      if (typeof c === 'number' && c > 0) return parseFloat((c / carbsPerXE).toFixed(1));
      if (Array.isArray(l.items) && l.items.length > 0) {
        const s = l.items.reduce((acc: number, it: any) => acc + (Number(it.xe) || (Number(it.carbs) ? Number(it.carbs) / carbsPerXE : 0)), 0);
        if (s > 0) return parseFloat(s.toFixed(1));
      }
      return 0;
    };

    const validMeals = foodLogs && foodLogs.length > 0
      ? [...foodLogs].filter((l) => {
          const mXE = getLogXE(l);
          const diffMs = NOW_MS - new Date(l.timestamp).getTime();
          return mXE > 0 && diffMs >= -15 * 60 * 1000 && diffMs <= 5 * 3600 * 1000;
        }).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      : [];
    const latestDiaryMeal = validMeals[0] || null;
    const latestDiaryMealMs = latestDiaryMeal ? new Date(latestDiaryMeal.timestamp).getTime() : null;
    const latestDiaryMealXE = latestDiaryMeal ? getLogXE(latestDiaryMeal) : 0;
    const latestDiaryMealTimeStr = latestDiaryMealMs
      ? new Date(latestDiaryMealMs).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
      : null;

    // Active meal presentation: if calculator has active XE, use calculator's meal time and XE, else latest diary meal
    const activeMealXE = totalXE > 0 ? totalXE : latestDiaryMealXE;
    const activeMealMs = totalXE > 0 ? currentCalculatorMealMs : latestDiaryMealMs;
    const activeMealTimeStr = totalXE > 0
      ? new Date(currentCalculatorMealMs).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
      : latestDiaryMealTimeStr;
    const activeMealLabel = totalXE > 0
      ? (isEn ? 'Current portion' : 'Текущая порция')
      : (latestDiaryMeal ? (latestDiaryMeal.foodName || (latestDiaryMeal as any).name || (isEn ? 'Meal' : 'Приём пищи')) : null);

    // 3. Bolus (Active boluses within 3h / tail or calculated bolus)
    const sortedBoluses = insulinLogs && insulinLogs.length > 0
      ? [...insulinLogs].filter((l) => l.units > 0 && (l.type === 'bolus' || !l.type))
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      : [];
    const primaryActiveBolus = activeBoluses && activeBoluses.length > 0 ? activeBoluses[0] : null;
    const latestBolusEntry = primaryActiveBolus
      ? {
          units: primaryActiveBolus.originalUnits,
          timestamp: primaryActiveBolus.timestamp,
          brand: primaryActiveBolus.brand || selectedBolusBrand,
        }
      : sortedBoluses[0] || null;

    const bolusMs = latestBolusEntry
      ? new Date(latestBolusEntry.timestamp).getTime()
      : (effectiveBolusUnits > 0 ? currentCalculatorMealMs : null);
    const bolusTimeStr = bolusMs ? new Date(bolusMs).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : null;
    const bolusUnits = latestBolusEntry ? latestBolusEntry.units : (effectiveBolusUnits > 0 ? effectiveBolusUnits : 0);
    const bolusBrandName = latestBolusEntry?.brand || selectedBolusBrand;

    // Timeline start: earliest timestamp of the events
    const timestamps = [readingMs, activeMealMs, bolusMs].filter((t): t is number => typeof t === 'number' && !isNaN(t) && t > 0);
    const timelineStartMs = timestamps.length > 0 ? Math.min(...timestamps) : NOW_MS;
    const timelineStartTimeStr = new Date(timelineStartMs).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

    const gfState = getGoogleFitState();
    const liveSensor = motionSettings.enabled ? getActiveSensorActivityForForecast() : null;
    const savedSessions = gfState.includeInForecast ? getSavedActivitySessions() : [];
    const realSessions = [...savedSessions];
    if (liveSensor && !realSessions.some((s) => s.id === liveSensor.id || s.isLiveSensor)) {
      realSessions.push(liveSensor);
    }
    const expectedActivityDropMmol =
      gfState.includeInForecast && realSessions.length > 0
        ? parseFloat(
            realSessions
              .reduce((sum, s) => {
                const rate = s.intensity === 'vigorous' ? 0.075 : s.intensity === 'moderate' ? 0.052 : 0.032;
                return sum + s.durationMin * rate * 1.35;
              }, 0)
              .toFixed(1)
          )
        : 0;

    // Live modeled glucose right now from the anchored baseline (синхронизировано с PredictedGlucoseDynamicsModal)
    let modeledGlucoseNow: number | null = null;
    if (readingVal && readingMs) {
      let foodRise = 0;
      if (activeMealMs && activeMealXE > 0) {
        const elNow = Math.max(0, (NOW_MS - activeMealMs) / 60000);
        const elRead = Math.max(0, (readingMs - activeMealMs) / 60000);
        const maxFoodHorizon = bolusAccountingMode === 'strict_3h' ? 180 : 225;
        const foodDur = Math.min(maxFoodHorizon, 176);
        const getFoodFrac = (em: number) => {
          if (em <= 0) return 0;
          if (em >= foodDur) return 1.0;
          const u = Math.max(0, Math.min(1, em / foodDur));
          return Math.max(0, Math.min(1.0, 1 - Math.pow(1 - Math.pow(u, 1.10), 2.25)));
        };
        const cxeFactor = effectiveUK > 0 ? effectiveUK * isf : Math.max(2.0, (isf || 2.0) * 1.5);
        const potRise = activeMealXE * cxeFactor;
        const netFrac = Math.max(0, getFoodFrac(elNow) - getFoodFrac(elRead));
        foodRise = potRise * netFrac;
      }
      let bolusDrop = 0;
      if (bolusMs && bolusUnits > 0) {
        const elNow = Math.max(0, (NOW_MS - bolusMs) / 60000);
        const elRead = Math.max(0, (readingMs - bolusMs) / 60000);
        const brandLower = (bolusBrandName || '').toLowerCase();
        const isUltra =
          brandLower.includes('fiasp') ||
          brandLower.includes('lyumjev') ||
          brandLower.includes('фиасп') ||
          brandLower.includes('люмджев');
        const isRegular =
          brandLower.includes('актрапид') ||
          brandLower.includes('actrapid') ||
          brandLower.includes('хумулин р') ||
          brandLower.includes('humulin r') ||
          brandLower.includes('регуляр') ||
          brandLower.includes('regular');
        const onset = bolusOnsetMinutes || (isUltra ? 5 : isRegular ? 30 : 15);
        const dur =
          bolusAccountingMode === 'strict_3h'
            ? isRegular
              ? 240
              : 180
            : isRegular
            ? 300
            : 240;
        const pOnset = isUltra ? 1.50 : isRegular ? 1.75 : 1.60;
        const pTail = isUltra ? 2.25 : isRegular ? 1.85 : 2.10;
        const getFrac = (em: number) => {
          if (em <= onset) return 0;
          if (em >= dur) return 1.0;
          const u = Math.max(0, Math.min(1, (em - onset) / (dur - onset)));
          return Math.max(0, Math.min(1.0, 1 - Math.pow(1 - Math.pow(u, pOnset), pTail)));
        };
        const potDrop = bolusUnits * isf;
        const netFrac = Math.max(0, getFrac(elNow) - getFrac(elRead));
        bolusDrop = potDrop * netFrac;
      }
      const basalHours = Math.min(5, Math.max(0, (NOW_MS - readingMs) / 3600000));
      const hourlyBasal = effectiveBasalUnits > 0 ? effectiveBasalUnits / 24 : 0;
      const basalRate =
        effectiveBasalUnits > 0
          ? Math.min(0.25, Math.max(0.06, parseFloat((hourlyBasal * 0.12).toFixed(2))))
          : 0;
      const basalDrop = parseFloat((basalHours * basalRate).toFixed(2));

      modeledGlucoseNow = parseFloat(
        Math.max(1.8, Math.min(28.0, readingVal + foodRise - bolusDrop - basalDrop)).toFixed(1)
      );
    }

    return {
      readingMs,
      readingTimeStr,
      readingVal,
      activeMealMs,
      activeMealTimeStr,
      activeMealXE,
      activeMealLabel,
      bolusMs,
      bolusTimeStr,
      bolusUnits,
      bolusBrandName,
      timelineStartMs,
      timelineStartTimeStr,
      modeledGlucoseNow,
      expectedActivityDropMmol,
      hasReading: Boolean(readingVal),
      hasMeal: Boolean(activeMealXE > 0),
      hasBolus: Boolean(bolusUnits > 0),
    };
  }, [
    latestGlucose,
    glucoseReadings,
    foodLogs,
    insulinLogs,
    activeBoluses,
    totalXE,
    effectiveBolusUnits,
    effectiveBasalUnits,
    useCustomDateTime,
    entryDate,
    entryTime,
    NOW_MS,
    carbsPerXE,
    isf,
    effectiveUK,
    bolusOnsetMinutes,
    bolusAccountingMode,
    selectedBolusBrand,
    isEn,
    motionSettings.enabled,
    motionState.currentActivity,
  ]);

  const handleSaveBolusToDiary = (e?: React.MouseEvent) => {
    if (!isBolusUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    if (effectiveBolusUnits <= 0) {
      alert('Рассчитанная доза болюса равна 0 ед. Добавьте блюда (ХЕ) или укажите повышенный уровень сахара для расчета коррекции.');
      return;
    }
    if (!onAddInsulin) return;

    setIsSavingBolus(true);
    const noteParts: string[] = [];
    if (totalXE > 0) noteParts.push(`${totalXE} ХЕ (УК ${effectiveUK} ${useBasalUK ? `по фону ${selectedBasalBrand}` : 'из профиля'})`);
    if (isGlucoseFresh && latestGlucose) {
      noteParts.push(`СК ${latestGlucose.value} → цель ${targetGlucoseVal.toFixed(1)} ммоль/л`);
    }
    if (effectiveIOBDeduction > 0) {
      noteParts.push(`IOB -${effectiveIOBDeduction} ед.`);
    }
    if (useBasalUK) {
      noteParts.push(`фон ${effectiveBasalUnits} ед. (${selectedBasalBrand})`);
    }

    onAddInsulin({
      timestamp: getEntryTimestamp(),
      type: 'bolus',
      brand: selectedBolusBrand,
      units: effectiveBolusUnits,
      notes: `Расчет болюса: ${noteParts.join(', ')}`,
    });

    if (e?.currentTarget) {
      animateFlyToDiary(e.currentTarget as HTMLElement, `${effectiveBolusUnits} ед. ${selectedBolusBrand}`);
    } else {
      animateFlyToDiary(null, `${effectiveBolusUnits} ед. ${selectedBolusBrand}`);
    }

    if (postprandialReminderEnabled && effectiveBolusUnits > 0) {
      const pSettings = loadPostprandialSettings();
      schedulePostprandialReminder({
        mealName: isEn ? 'Bolus Injection' : 'Введение болюса',
        totalXE: totalXE > 0 ? totalXE : undefined,
        carbsGrams: totalCarbs > 0 ? totalCarbs : undefined,
        bolusUnits: effectiveBolusUnits,
        insulinBrand: selectedBolusBrand,
        targetMax: profile.targetRange?.max || 7.8,
        durationMinutes: pSettings.durationMinutes || 120,
        source: 'food_xe_tracker_bolus',
      });
    }

    setBolusSavedMsg(`Болюс ${effectiveBolusUnits} ед. (${selectedBolusBrand}) успешно привязан и добавлен в историю! ⏱ Напоминание о замере сахара через 2ч установлено.`);
    setTimeout(() => {
      setBolusSavedMsg(null);
      setIsSavingBolus(false);
    }, 4500);
  };

  const handleSaveToDiary = (e?: React.MouseEvent) => {
    if (!isBolusUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }

    if (items.length === 0) {
      alert('Состав порции пуст. Добавьте продукты или блюда для сохранения в историю питания.');
      return;
    }

    const itemsFormatted = items.map((it) => ({
      ...it,
      name: formatFoodItemDisplay(it, 'г'),
    }));

    const dishSummary = itemsFormatted.map((it) => it.name).join(', ');

    onAddFoodLog({
      timestamp: getEntryTimestamp(),
      foodName: dishSummary || 'Прием пищи',
      name: dishSummary || 'Прием пищи',
      dishComposition: dishSummary || undefined,
      notes: aiNote || dishSummary || undefined,
      mealType: 'lunch',
      items: itemsFormatted,
      totalCarbs,
      carbsGrams: totalCarbs,
      totalXE,
      breadUnits: totalXE,
      totalCalories,
      calories: totalCalories,
      totalProteins,
      proteinGrams: totalProteins,
      totalFats,
      fatGrams: totalFats,
      calculatedInsulinDose: effectiveBolusUnits,
      insulinDose: effectiveBolusUnits,
      insulinUnits: effectiveBolusUnits,
      insulinBrand: selectedBolusBrand,
      insulinType: 'bolus',
      basalBackgroundUnits: effectiveBasalUnits,
      basalBackgroundBrand: selectedBasalBrand,
      aiAnalysis: aiNote || undefined,
    });

    // If auto-link is enabled and bolus dose > 0, also record the linked bolus in the diary
    if (autoLinkBolusWithFood && effectiveBolusUnits > 0 && onAddInsulin) {
      const insulinNote = `Болюс к приему пищи (${totalXE} ХЕ, УК ${effectiveUK} ${useBasalUK ? `по фону ${selectedBasalBrand}` : 'из профиля'}${isGlucoseFresh && latestGlucose ? `, СК ${latestGlucose.value}` : ''})`;
      onAddInsulin({
        timestamp: getEntryTimestamp(),
        type: 'bolus',
        brand: selectedBolusBrand,
        units: effectiveBolusUnits,
        notes: insulinNote,
      });
    }

    // Schedule intelligent postprandial 2-hour reminder if enabled
    if (postprandialReminderEnabled) {
      const pSettings = loadPostprandialSettings();
      schedulePostprandialReminder({
        mealName: dishSummary || (isEn ? 'Meal' : 'Прием пищи'),
        totalXE: totalXE,
        carbsGrams: totalCarbs,
        bolusUnits: effectiveBolusUnits > 0 ? effectiveBolusUnits : undefined,
        insulinBrand: selectedBolusBrand,
        targetMax: profile.targetRange?.max || 7.8,
        durationMinutes: pSettings.durationMinutes || 120,
        source: 'food_xe_tracker',
      });
    }

    if (e?.currentTarget) {
      animateFlyToDiary(e.currentTarget as HTMLElement, `${totalXE} ХЕ ${effectiveBolusUnits > 0 ? `+ ${effectiveBolusUnits} ед.` : ''}`);
    } else {
      animateFlyToDiary(null, `${totalXE} ХЕ ${effectiveBolusUnits > 0 ? `+ ${effectiveBolusUnits} ед.` : ''}`);
    }

    window.dispatchEvent(
      new CustomEvent('diaba_fly_to_diary', {
        detail: {
          title: `Еда: ${totalXE} ХЕ ${effectiveBolusUnits > 0 ? `+ ${effectiveBolusUnits} ед. (${selectedBolusBrand})` : ''}`,
          type: 'food',
        },
      })
    );

    const reminderSuffix = postprandialReminderEnabled ? ' ⏱ Напоминание о замере через 2ч установлено.' : '';
    const toastText = autoLinkBolusWithFood && effectiveBolusUnits > 0
      ? `Прием пищи (${totalXE} ХЕ) и болюс ${effectiveBolusUnits} ед. (${selectedBolusBrand}) успешно привязаны и сохранены в историю!${reminderSuffix}`
      : `Прием пищи успешно сохранен в историю! (${totalWeight} г, ${totalXE} ХЕ)${reminderSuffix}`;

    setDiarySyncToast(toastText);
    setTimeout(() => setDiarySyncToast(null), 4500);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto relative">
      {/* Tariff Feature Warning Banner if XE Calculation is not in plan */}
      {!isXeUnlocked && (
        <div className="bg-gradient-to-r from-amber-500/20 via-rose-500/20 to-orange-500/20 border border-amber-500/50 p-4 rounded-3xl text-xs text-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xl animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 rounded-2xl text-amber-400 shrink-0 border border-amber-500/40">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-white flex items-center gap-1.5">
                <span>{isEn ? 'BU calculation is not included in your current plan' : 'Расчет ХЕ не включен в ваш текущий тарифный план'}</span>
              </h4>
              <p className="text-slate-300 text-[11px] mt-0.5">
                {isEn ? 'In your subscription settings, Carbohydrate/Bread Unit calculation is disabled or unavailable. Upgrade plan to access.' : 'В настройках вашего тарифного плана функция «Расчет Хлебных Единиц (ХЕ)» отключена или отсутствует. Обновите тариф для доступа.'}
              </p>
            </div>
          </div>
          <button
            onClick={onOpenSubscriptionModal}
            className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 hover:brightness-110 transition shrink-0 active:scale-95 flex items-center gap-1.5"
          >
            <Crown className="w-4 h-4" />
            <span>{isEn ? 'Upgrade Plan' : 'Обновить тариф'}</span>
          </button>
        </div>
      )}

      {/* Page Title & AI Scanner Button */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#111e28] p-6 rounded-3xl border border-slate-800">
        <div>
          <h2 className="text-base sm:text-lg md:text-xl font-extrabold text-white flex items-center gap-2">
            <Calculator className="w-5 h-5 sm:w-6 sm:h-6 text-teal-400 shrink-0" />
            <span>
              <span className="hidden md:inline">{isEn ? 'Bread Unit (BU) Calculator & Short Insulin (Bolus) Dose' : 'Калькулятор хлебных единиц (ХЕ) & Расчет короткого инсулина (болюс)'}</span>
              <span className="hidden sm:inline md:hidden">{isEn ? 'BU Calculator & Bolus Dose' : 'Калькулятор ХЕ & Расчет короткого инсулина (болюс)'}</span>
              <span className="sm:hidden">{isEn ? 'BU & Bolus Calc' : 'Калькулятор ХЕ & Расчет болюса'}</span>
            </span>
          </h2>
          <p className="text-xs text-slate-300 font-medium mt-1">
            {isEn ? 'Calculations based on reference database formulas (1 BU = 12g carbs). Priority to package labels & recipes.' : 'Расчёт по формулам справочника (1 ХЕ = 12г углеводов). Приоритет данным с этикетки и рецептуры.'}
          </p>
        </div>

        <div id="food-quick-references-grid" className="grid grid-cols-2 gap-2 shrink-0 sm:min-w-[320px] max-w-full">
          <button
            id="btn-food-reference-modal"
            onClick={() => setIsReferenceModalOpen(true)}
            className="px-2.5 py-1.5 bg-emerald-600/90 hover:bg-emerald-600 text-white font-semibold text-xs rounded-xl shadow-xs active:scale-95 transition flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer truncate"
            title={isEn ? 'Open complete food database & BU reference' : 'Открыть полный справочник продуктов и ХЕ'}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isEn ? 'BU Reference' : 'Справочник ХЕ'}</span>
          </button>

          <button
            id="btn-insulin-reference-tracker-modal"
            onClick={() => setIsInsulinReferenceModalOpen(true)}
            className="px-2.5 py-1.5 bg-teal-600/90 hover:bg-teal-600 text-white font-semibold text-xs rounded-xl shadow-xs active:scale-95 transition flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer truncate"
            title={isEn ? 'Open insulin database with pharmacokinetics and action curves' : 'Открыть справочник инсулинов с фармакокинетикой и графиками действия'}
          >
            <Syringe className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isEn ? 'Insulin Reference' : 'Справочник инсулина'}</span>
          </button>

          <button
            id="btn-food-label-scanner-modal"
            onClick={() => setIsLabelScannerModalOpen(true)}
            className="px-2.5 py-1.5 bg-blue-600/90 hover:bg-blue-600 text-white font-semibold text-xs rounded-xl shadow-xs active:scale-95 transition flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer truncate"
            title={isEn ? 'Scan package label' : 'Сканировать этикетку с упаковки продукта'}
          >
            <Tag className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isEn ? 'Scan Label' : 'Сканировать этикетку'}</span>
          </button>

          <button
            id="btn-recipe-modal"
            onClick={() => setIsRecipeModalOpen(true)}
            className="px-2.5 py-1.5 bg-amber-500/90 hover:bg-amber-500 text-slate-950 font-semibold text-xs rounded-xl shadow-xs active:scale-95 transition flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer truncate"
            title={isEn ? 'Calculate composite dish recipe' : 'Расчёт борща, плова и составных блюд по рецепту'}
          >
            <Utensils className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isEn ? 'Dish Recipes' : 'Рецепты блюд'}</span>
          </button>
        </div>
      </div>

      {/* Synchronized weight confirmation notification */}
      {diarySyncToast && (
        <div className="bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-cyan-500/20 border border-emerald-500/50 p-3.5 rounded-2xl text-xs text-emerald-200 font-semibold flex items-center justify-between gap-2 shadow-lg animate-fade-in">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-emerald-500/20 rounded-xl text-emerald-400 border border-emerald-500/40">
              <Check className="w-4 h-4 stroke-[2.5]" />
            </div>
            <span>{diarySyncToast}</span>
          </div>
          <span className="text-[10px] text-emerald-400/80 bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-500/30">{isEn ? 'Synced with diary' : 'Синхронизировано с дневником'}</span>
        </div>
      )}

      {/* Primary Calculator Input Block */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Query Input & Food List */}
        <div className="lg:col-span-2 space-y-4">
          <div id="food-calculator-portion-block" className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800 shadow-xl'} border rounded-3xl p-4 sm:p-5 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <label className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-100'} flex items-center gap-1.5`}>
                <Apple className="w-4 h-4 text-teal-500" />
                <span>{isEn ? 'Describe food (text) or attach photo:' : 'Введите описание еды (текстом) или прикрепите фото:'}</span>
              </label>

              {/* Action Buttons in Portion Block Header */}
              <div className="flex items-center gap-2">
                {/* Photo AI Determination Button */}
                <button
                  id="btn-food-ai-photo-scanner"
                  type="button"
                  onClick={() => {
                    if (!isPhotoScannerUnlocked) {
                      onOpenSubscriptionModal?.();
                    } else {
                      setIsScannerModalOpen(true);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer ${
                    !isPhotoScannerUnlocked
                      ? isLight
                        ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-amber-950/40 hover:bg-amber-900/50 text-amber-200 border border-amber-500/40'
                      : 'bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/20 hover:from-amber-500/30 hover:to-orange-500/30 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                  }`}
                  title={
                    !isPhotoScannerUnlocked
                      ? (isEn ? 'Portion recognition by photo is available in PRO & VIP plans' : 'Определение порции по фото доступно в тарифах PRO и VIP')
                      : (isEn ? 'Determine portion & composition from photo via AI' : 'Определить порцию и состав по фото через ИИ')
                  }
                >
                  {!isPhotoScannerUnlocked ? (
                    <Crown className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                  ) : (
                    <Camera className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  )}
                  <span>{isEn ? 'Analyze Photo' : 'Определить по фото'}</span>
                  <span className={`text-[9px] px-1 py-0.2 rounded font-black uppercase tracking-wider ${
                    !isPhotoScannerUnlocked
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                  }`}>
                    {!isPhotoScannerUnlocked ? 'PRO' : 'AI'}
                  </span>
                </button>

                {/* Direct File Upload button */}
                <input
                  id="input-attach-photo-file"
                  ref={photoFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoSelect}
                  className="hidden"
                />
                <label
                  id="label-attach-photo-file"
                  htmlFor={isPhotoScannerUnlocked ? 'input-attach-photo-file' : undefined}
                  onClick={(e) => {
                    if (!isPhotoScannerUnlocked) {
                      e.preventDefault();
                      onOpenSubscriptionModal?.();
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 active:scale-95 ${
                    !isPhotoScannerUnlocked
                      ? isLight
                        ? 'bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-900 border border-amber-300/70'
                        : 'bg-slate-800/80 hover:bg-amber-950/40 text-slate-300 hover:text-amber-200 border border-amber-500/30'
                      : 'text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
                  }`}
                  title={
                    !isPhotoScannerUnlocked
                      ? (isEn ? 'Attaching meal photo is available in PRO & VIP plans' : 'Прикрепление фото блюда доступно в тарифах PRO и VIP')
                      : (isEn ? 'Attach meal photo from gallery or files' : 'Прикрепить снимок блюда из галереи или файлов')
                  }
                >
                  {!isPhotoScannerUnlocked ? (
                    <Lock className="w-3.5 h-3.5 text-amber-500" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">{isEn ? 'File' : 'Файл'}</span>
                  {!isPhotoScannerUnlocked && (
                    <span className="text-[9px] px-1 py-0.2 rounded font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-xs">
                      PRO
                    </span>
                  )}
                </label>
              </div>
            </div>

            <div className="space-y-3">
              {/* Stable wrapper node (never unmounted on focus so iOS/Android soft keyboard stays open) */}
              <div
                ref={queryWrapperRef}
                onMouseDown={() => {
                  isInteractingWithDockRef.current = true;
                }}
                onMouseUp={() => {
                  setTimeout(() => {
                    isInteractingWithDockRef.current = false;
                  }, 50);
                }}
                onTouchStart={() => {
                  isInteractingWithDockRef.current = true;
                }}
                onTouchEnd={() => {
                  setTimeout(() => {
                    isInteractingWithDockRef.current = false;
                  }, 120);
                }}
                className={
                  isMobileInputElevated
                    ? `fixed left-0 right-0 z-[80] mobile-food-input-dock flex flex-col px-2.5 pb-2 border-b shadow-2xl backdrop-blur-xl transition-colors ${
                        isLight
                          ? 'bg-white/98 border-slate-300 shadow-slate-900/20'
                          : 'bg-[#0b151e]/98 border-slate-700/80 shadow-black/70'
                      }`
                    : 'relative'
                }
              >
                <div className={isMobileInputElevated ? 'flex items-center gap-1.5 shrink-0' : 'w-full'}>
                  <textarea
                    id="food-calculator-query-input"
                    ref={foodQueryTextareaRef}
                    rows={1}
                    value={foodQuery}
                    onInput={adjustFoodQueryTextareaHeight}
                    onPaste={handlePasteImage}
                    onFocus={() => {
                      if (blurTimeoutRef.current) {
                        clearTimeout(blurTimeoutRef.current);
                        blurTimeoutRef.current = null;
                      }
                      if (isMobileViewport()) {
                        syncMobileViewportMetrics();
                        setIsMobileInputElevated(true);
                      }
                      if (foodSuggestions.length > 0) {
                        setShowFoodSuggestions(true);
                      } else if (foodQuery.trim().length >= 1) {
                        handleFoodQueryChange(foodQuery);
                      }
                    }}
                    onBlur={() => {
                      if (!isMobileInputElevated) return;
                      if (blurTimeoutRef.current) {
                        clearTimeout(blurTimeoutRef.current);
                      }
                      blurTimeoutRef.current = setTimeout(() => {
                        if (isInteractingWithDockRef.current) return;
                        const activeEl = document.activeElement;
                        if (activeEl && queryWrapperRef.current?.contains(activeEl)) return;
                        dismissMobileInputElevation(false);
                      }, 220);
                    }}
                    onChange={(e) => handleFoodQueryChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (showFoodSuggestions && foodSuggestions.length > 0) {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setSelectedSuggestionIdx((prev) => (prev < foodSuggestions.length - 1 ? prev + 1 : 0));
                          return;
                        }
                        if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setSelectedSuggestionIdx((prev) => (prev > 0 ? prev - 1 : foodSuggestions.length - 1));
                          return;
                        }
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          const idx = selectedSuggestionIdx >= 0 ? selectedSuggestionIdx : 0;
                          handleSelectSuggestion(foodSuggestions[idx]);
                          return;
                        }
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          if (isMobileInputElevated) {
                            dismissMobileInputElevation(true);
                          } else {
                            setShowFoodSuggestions(false);
                          }
                          return;
                        }
                      }
                      if (e.key === 'Escape' && isMobileInputElevated) {
                        e.preventDefault();
                        dismissMobileInputElevation(true);
                        return;
                      }
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleCalculateAI();
                      }
                    }}
                    placeholder={isEn ? 'Start typing food description (e.g., 2 boiled eggs, whole grain toast 40g, coffee with milk)...' : 'Начните вводить название блюда (например: хлеб, гречка, рис, яблоко)...'}
                    className={`w-full rounded-2xl text-base sm:text-[15.5px] placeholder-slate-400 focus:outline-none focus:border-teal-500 transition-all resize-none leading-relaxed whitespace-pre-wrap break-words box-border block ${
                      isMobileInputElevated
                        ? 'flex-1 min-w-0 px-3.5 py-2.5 min-h-[44px] max-h-24 overflow-y-auto text-left placeholder:text-left border-teal-500/80 ring-2 ring-teal-500/20'
                        : `px-4 py-3.5 min-h-[52px] overflow-hidden placeholder:text-center ${!foodQuery ? 'text-center' : 'text-left'}`
                    } ${
                      isLight ? 'bg-slate-50 border border-slate-300 text-slate-900 focus:bg-white' : 'bg-[#091117] border border-slate-800 text-slate-100'
                    }`}
                  />

                  {isMobileInputElevated && (
                    <div className="flex items-center gap-1 shrink-0">
                      {foodQuery.trim().length > 0 && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleCalculateAI()}
                          className="h-11 px-3 rounded-xl bg-teal-500 hover:bg-teal-400 active:scale-95 text-slate-950 font-bold text-xs flex items-center gap-1 shadow-sm transition cursor-pointer"
                          title={isEn ? 'Calculate meal' : 'Рассчитать'}
                        >
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>{isEn ? 'Calc' : 'Расчёт'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dismissMobileInputElevation(true)}
                        className={`h-11 w-10 rounded-xl flex items-center justify-center border active:scale-95 transition cursor-pointer ${
                          isLight
                            ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                            : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                        aria-label={isEn ? 'Close input' : 'Свернуть ввод'}
                        title={isEn ? 'Done' : 'Готово'}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Floating Autocomplete Dropdown Menu from XE Reference */}
                {showFoodSuggestions && foodSuggestions.length > 0 && (
                  <div
                    ref={suggestionsContainerRef}
                    id="food-suggestions-dropdown"
                    className={`${
                      isMobileInputElevated
                        ? 'mt-1.5 flex-1 min-h-0 flex flex-col rounded-2xl border shadow-xl overflow-hidden'
                        : 'absolute z-50 left-0 right-0 top-[calc(100%+6px)] rounded-2xl border shadow-2xl overflow-hidden backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150'
                    } ${
                      isLight
                        ? 'bg-white/95 border-slate-300 shadow-slate-300/60 text-slate-900'
                        : 'bg-[#0d161f]/95 border-slate-700/80 shadow-slate-950/90 text-slate-100'
                    }`}
                  >
                    {/* Header */}
                    <div className={`${isMobileInputElevated ? 'px-3 py-1.5 shrink-0' : 'px-3.5 py-2'} border-b flex items-center justify-between text-[11px] font-bold ${
                      isLight ? 'bg-slate-100/90 border-slate-200 text-slate-700' : 'bg-[#13202d] border-slate-800 text-slate-300'
                    }`}>
                      <div className="flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                        <span>{isEn ? `BU Reference: select product (${foodSuggestions.length})` : `Справочник ХЕ: выберите продукт (${foodSuggestions.length})`}</span>
                      </div>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setShowFoodSuggestions(false)}
                        className="text-slate-400 hover:text-slate-200 p-0.5 rounded-md cursor-pointer"
                        title={isEn ? 'Close list' : 'Закрыть список'}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Suggestions List */}
                    <div className={`${isMobileInputElevated ? 'flex-1 min-h-0' : 'max-h-72'} overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 overscroll-contain`}>
                      {foodSuggestions.map((food, idx) => {
                        const isHighlighted = selectedSuggestionIdx === idx;
                        const weightPreview = detectedPortionWeight || food.default_portion_g || 100;
                        const carbsPreview = parseFloat(((food.carbs_per_100g * weightPreview) / 100).toFixed(1));
                        const xePreview = parseFloat((carbsPreview / carbsPerXE).toFixed(1));
                        const kcalPreview = Math.round((food.kcal_per_100g * weightPreview) / 100);

                        return (
                          <div
                            key={food.id || idx}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSelectSuggestion(food)}
                            onMouseEnter={() => setSelectedSuggestionIdx(idx)}
                            className={`${isMobileInputElevated ? 'px-3 py-2.5' : 'p-3'} transition-colors cursor-pointer flex items-center justify-between gap-3 text-left ${
                              isHighlighted
                                ? isLight
                                  ? 'bg-teal-50 text-teal-950'
                                  : 'bg-teal-500/15 text-white'
                                : isLight
                                  ? 'hover:bg-slate-50 active:bg-teal-50'
                                  : 'hover:bg-slate-800/50 active:bg-teal-500/15'
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`text-xs font-bold ${isHighlighted ? (isLight ? 'text-teal-900' : 'text-teal-300') : (isLight ? 'text-slate-900' : 'text-slate-100')}`}>
                                  {food.name}
                                </span>
                                {food.category && (
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium ${
                                    isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-800 text-slate-400'
                                  }`}>
                                    {food.category}
                                  </span>
                                )}
                              </div>
                              <div className={`text-[11px] flex flex-wrap items-center gap-x-3 gap-y-0.5 ${
                                isLight ? 'text-slate-600' : 'text-slate-400'
                              }`}>
                                <span>{food.carbs_per_100g}{isEn ? 'g carbs / 100g' : 'г угл / 100г'}</span>
                                <span>1 {isEn ? 'BU' : 'ХЕ'} = {food.grams_per_xe || (carbsPerXE * 100 / (food.carbs_per_100g || 1)).toFixed(1)}{isEn ? 'g' : 'г'}</span>
                                {food.clinicalNote && (
                                  <span className="text-[10px] italic opacity-85 truncate max-w-[220px]">
                                    {food.clinicalNote}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <div className="text-right">
                                <span className={`text-xs font-extrabold ${isLight ? 'text-teal-700' : 'text-teal-400'}`}>
                                  {xePreview} {isEn ? 'BU' : 'ХЕ'}
                                </span>
                                <span className={`block text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                                  {weightPreview}{isEn ? 'g' : 'г'} • {kcalPreview} {isEn ? 'kcal' : 'ккал'}
                                </span>
                              </div>
                              <button
                                type="button"
                                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition flex items-center gap-1 shadow-xs cursor-pointer ${
                                  isHighlighted
                                    ? 'bg-teal-500 text-slate-950'
                                    : isLight
                                      ? 'bg-teal-100/80 text-teal-800 hover:bg-teal-500 hover:text-slate-950'
                                      : 'bg-teal-500/20 text-teal-300 hover:bg-teal-500 hover:text-slate-950'
                                }`}
                              >
                                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                <span className="hidden sm:inline">{isEn ? 'Add' : 'Добавить'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Footer with keyboard navigation tips (hidden in mobile elevated mode to maximize visible product list) */}
                    {!isMobileInputElevated && (
                      <div className={`px-3 py-1.5 border-t text-[10px] flex items-center justify-between ${
                        isLight ? 'bg-slate-50 border-slate-200 text-slate-500' : 'bg-[#0a1118] border-slate-800 text-slate-400'
                      }`}>
                        <span>{isEn ? '↑ ↓ — navigate, Enter — save food card' : '↑ ↓ — навигация, Enter — сохранить карточку блюда'}</span>
                        <span>{isEn ? 'Esc — close' : 'Esc — закрыть'}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Layout stability spacer while input is elevated to fixed top dock */}
              {isMobileInputElevated && (
                <>
                  <div className="h-[52px]" aria-hidden="true" />
                  <div
                    onClick={() => dismissMobileInputElevation(true)}
                    className="fixed inset-0 z-[75] bg-black/55 backdrop-blur-[2px]"
                    aria-hidden="true"
                  />
                </>
              )}
            </div>

            {/* Attached Photo Thumbnail Preview */}
            {attachedPhoto && (
              <div className={`flex items-center gap-3 p-2.5 border rounded-2xl transition-all ${
                isLight ? 'bg-amber-50/70 border-amber-300 text-slate-800' : 'bg-[#091117] border-amber-500/40 text-slate-100'
              }`}>
                <div
                  onClick={() => setIsEnlargedPhotoOpen(true)}
                  className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-amber-500/50 cursor-pointer group relative shadow-sm"
                  title={isEn ? 'Click to enlarge and move image' : 'Нажмите, чтобы увеличить и перемещать изображение'}
                >
                  <img src={attachedPhoto} alt="Food" className="w-full h-full object-cover group-hover:scale-105 transition" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                    <Maximize2 className="w-3.5 h-3.5 text-white" />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <span className="text-xs font-bold text-amber-400 block truncate flex items-center gap-1.5">
                    {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 shrink-0" /> : null}
                    {isLoading ? (isEn ? 'Performing automatic BU calculation...' : 'Выполняется автоматический расчет ХЕ...') : (isEn ? 'Food photo uploaded' : 'Фотография блюда загружена')}
                  </span>
                  <span className={`text-[10px] block ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    {isLoading ? (isEn ? 'AI analyzing food composition, weight, and BU...' : 'ИИ определяет состав блюда, массу и количество ХЕ...') : (isEn ? 'Food item added to current meal portion' : 'Блюдо добавляется к текущему составу порции')}
                  </span>
                </div>
                {!isLoading && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCalculateAI(attachedPhoto, foodQuery)}
                      className="px-2.5 py-1.5 text-[11px] font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl transition cursor-pointer flex items-center gap-1 shadow-xs"
                      title={isEn ? 'Recognize attached photo again' : 'Повторно распознать прикрепленное фото'}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Recognize' : 'Распознать'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAttachedPhoto(null)}
                      className="p-1.5 text-rose-400 hover:text-rose-300 bg-rose-500/10 rounded-xl cursor-pointer"
                      title={isEn ? 'Remove photo' : 'Удалить фото'}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* AI Note Summary */}
            {aiNote && (
              <div className="bg-teal-500/10 border border-teal-500/30 p-3 rounded-2xl text-xs text-teal-200 flex items-start gap-2">
                <Info className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                <span>{aiNote}</span>
              </div>
            )}
          </div>

          {/* Food Items Breakdown Table */}
          <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800 shadow-xl'} border rounded-3xl p-5 space-y-4`}>
            <div className={`flex flex-wrap items-center justify-between gap-2 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'} pb-3`}>
              <div className="flex items-center gap-2">
                <Apple className={`w-4 h-4 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
                <h3 className={`font-bold text-sm ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                  {isEn ? 'Meal Portion Items' : 'Состав порции'} {items.length > 0 && <span className={`font-extrabold ${isLight ? 'text-teal-700' : 'text-teal-300'}`}>({totalWeight} {isEn ? 'g' : 'г'})</span>}:
                </h3>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setIsAddCustomProductModalOpen(true)}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-teal-300 border border-teal-500/40 hover:bg-teal-500/10 transition flex items-center gap-1 shrink-0"
                  title={isEn ? 'Add new product from package to database' : 'Добавить новый продукт с упаковки в базу'}
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Add to DB' : 'В базу'}</span>
                </button>

                {/* BUTTON: Восстановление последней порции (ввод или AI-фото) */}
                <button
                  type="button"
                  id="btn-restore-last-portion"
                  onClick={handleRestoreLastPortion}
                  disabled={!hasSavedLastPortion}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border active:scale-95 shadow-sm ${
                    hasSavedLastPortion
                      ? isLight
                        ? 'bg-teal-50 text-teal-800 border-teal-300 hover:bg-teal-100 hover:border-teal-400 shadow-teal-500/10 cursor-pointer'
                        : 'bg-teal-950/60 text-teal-300 border-teal-500/40 hover:bg-teal-900/60 hover:border-teal-400 cursor-pointer'
                      : isLight
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                        : 'bg-slate-900/40 text-slate-600 border-slate-800 cursor-not-allowed opacity-50'
                  }`}
                  title={
                    hasSavedLastPortion
                      ? savedLastPortion?.source === 'ai_photo'
                        ? (isEn ? `Load last portion (AI photo recognized: ${lastPortionSummary})` : `Загрузить последний состав (распознано через AI-фото: ${lastPortionSummary})`)
                        : (isEn ? `Load last meal portion (${lastPortionSummary || 'from input history'})` : `Загрузить последний состав порции (${lastPortionSummary || 'из истории ввода'})`)
                      : (isEn ? 'Previous portion not saved yet' : 'Предыдущий состав порции пока не сохранен')
                  }
                >
                  {savedLastPortion?.source === 'ai_photo' ? (
                    <Camera className={`w-3.5 h-3.5 ${hasSavedLastPortion ? (isLight ? 'text-teal-700' : 'text-teal-400') : ''}`} />
                  ) : (
                    <History className={`w-3.5 h-3.5 ${hasSavedLastPortion ? (isLight ? 'text-teal-700' : 'text-teal-400') : ''}`} />
                  )}
                  <span>{isEn ? 'Last Portion' : 'Последняя порция'}</span>
                  {savedLastPortion?.source === 'ai_photo' && (
                    <span className={`text-[9px] px-1 py-0.2 rounded font-black uppercase tracking-wider ${isLight ? 'bg-teal-200 text-teal-900' : 'bg-teal-500/20 text-teal-300'}`}>
                      AI
                    </span>
                  )}
                </button>

                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllItems}
                    className="px-2 py-1.5 rounded-xl text-xs font-medium text-slate-400 hover:text-rose-400 hover:bg-slate-900 border border-transparent hover:border-rose-500/30 transition flex items-center gap-1 active:scale-95"
                    title={isEn ? 'Clear meal portion items' : 'Очистить состав порции'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{isEn ? 'Clear' : 'Очистить'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Notification banner when restoring last portion */}
            {lastPortionToastMsg && (
              <div className="bg-emerald-500/15 border border-emerald-500/40 px-3.5 py-2.5 rounded-2xl text-xs text-emerald-200 flex items-center justify-between gap-2 animate-fadeIn shadow-sm">
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-medium">{lastPortionToastMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLastPortionToastMsg(null)}
                  className="text-emerald-400 hover:text-emerald-100 text-xs px-1 font-bold"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Custom Product Inline Add Form */}
            {isAddingCustomItem && (
              <form onSubmit={handleAddCustomProduct} className="bg-[#091117] p-4 rounded-2xl border border-teal-500/40 space-y-3 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-teal-300 flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Add Item to Portion' : 'Добавление продукта в порцию'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAddingCustomItem(false)}
                    className="text-slate-400 hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Food / Product Name *' : 'Название блюда / продукта *'}</label>
                    <input
                      type="text"
                      required
                      placeholder={isEn ? 'E.g. Whole wheat bread' : 'Например: Хлеб цельнозерновой'}
                      value={customItemName}
                      onChange={(e) => setCustomItemName(e.target.value)}
                      className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Weight (g)' : 'Вес (г)'}</label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={customItemWeight}
                        onChange={(e) => setCustomItemWeight(e.target.value)}
                        className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Carbs (g)' : 'Углеводы (г)'}</label>
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={customItemCarbs}
                        onChange={(e) => setCustomItemCarbs(e.target.value)}
                        className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">{isEn ? 'Kcal' : 'Ккал'}</label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={customItemCalories}
                        onChange={(e) => setCustomItemCalories(e.target.value)}
                        className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-teal-300 font-semibold">
                    {isEn ? `BU: ${((parseFloat(customItemCarbs) || 0) / carbsPerXE).toFixed(1)} (${carbsPerXE}g carbs = 1 BU)` : `ХЕ: ${((parseFloat(customItemCarbs) || 0) / carbsPerXE).toFixed(1)} ед. (${carbsPerXE}г углев. = 1 ХЕ)`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsAddingCustomItem(false)}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-xl font-medium transition"
                    >
                      {isEn ? 'Cancel' : 'Отмена'}
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs rounded-xl font-bold transition shadow-sm"
                    >
                      {isEn ? 'Add to Portion' : 'Добавить в состав'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Empty State */}
            {items.length === 0 ? (
              <div className="bg-[#091117] border border-dashed border-slate-800 rounded-2xl p-6 text-center space-y-3">
                <Apple className="w-8 h-8 text-slate-600 mx-auto" />
                <div>
                  <p className="text-xs font-semibold text-slate-300">{isEn ? 'Meal portion is empty' : 'Состав порции пуст'}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{isEn ? 'Type a query above, attach a food photo, or add items manually.' : 'Введите запрос выше, прикрепите фото блюда или добавьте продукт вручную.'}</p>
                </div>
                {hasSavedLastPortion ? (
                  <button
                    type="button"
                    onClick={handleRestoreLastPortion}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 mx-auto border active:scale-95 shadow-md ${
                      isLight
                        ? 'bg-teal-600 hover:bg-teal-700 text-white border-teal-700 shadow-teal-600/20'
                        : 'bg-teal-500 hover:bg-teal-400 text-slate-950 border-teal-400 shadow-teal-500/20'
                    }`}
                  >
                    {savedLastPortion?.source === 'ai_photo' ? (
                      <Camera className="w-4 h-4" />
                    ) : (
                      <History className="w-4 h-4" />
                    )}
                    <span>{isEn ? `Restore last portion (${lastPortionSummary || 'from history'})` : `Восстановить последний состав (${lastPortionSummary || 'из истории'})`}</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      id="btn-food-ai-photo-scanner-empty"
                      type="button"
                      onClick={() => {
                        if (!isPhotoScannerUnlocked) {
                          onOpenSubscriptionModal?.();
                        } else {
                          setIsScannerModalOpen(true);
                        }
                      }}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer ${
                        !isPhotoScannerUnlocked
                          ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40'
                          : 'bg-teal-500 hover:bg-teal-400 text-slate-950'
                      }`}
                    >
                      {!isPhotoScannerUnlocked ? (
                        <Crown className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      <span>{isEn ? 'Take meal photo with AI' : 'Сфотографировать блюдо через ИИ'}</span>
                      {!isPhotoScannerUnlocked && (
                        <span className="text-[9px] px-1 py-0.2 rounded font-black uppercase tracking-wider bg-amber-500 text-slate-950 shadow-xs">
                          PRO
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsReferenceModalOpen(true)}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl transition flex items-center gap-1.5 active:scale-95"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Select from Reference' : 'Выбрать из справочника'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Items List */
              <div className="space-y-2">
                {items.map((item, idx) => {
                  const isEditing = editingItemIdx === idx;
                  if (isEditing) {
                    return (
                      <div
                        key={idx}
                        className="bg-slate-900 border-2 border-teal-500/80 rounded-2xl p-3.5 space-y-3 shadow-lg shadow-teal-950/40 text-xs animate-fadeIn"
                      >
                        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                          <span className="font-bold text-teal-400 flex items-center gap-1.5">
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Edit Food Item' : 'Редактирование продукта'}</span>
                          </span>
                          <span className="text-[10px] text-slate-400">{isEn ? '1 BU = 12g carbs' : '1 ХЕ = 12г углеводов'}</span>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">{isEn ? 'Food / Product Name' : 'Название блюда / продукта'}</label>
                          <input
                            type="text"
                            value={editItemName}
                            onChange={(e) => setEditItemName(e.target.value)}
                            className="w-full px-3 py-1.5 bg-[#091117] border border-slate-700 rounded-xl text-xs font-semibold text-white focus:outline-none focus:border-teal-400"
                            placeholder={isEn ? 'Name' : 'Название'}
                          />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">{isEn ? 'Weight (g)' : 'Вес (г)'}</label>
                            <input
                              type="number"
                              step="any"
                              value={editItemWeight}
                              onChange={(e) => {
                                setEditItemWeight(e.target.value);
                                const newW = parseFloat(e.target.value.replace(',', '.'));
                                if (!isNaN(newW) && newW > 0 && item.carbsPer100g) {
                                  const c = parseFloat(((item.carbsPer100g * newW) / 100).toFixed(1));
                                  setEditItemCarbs(String(c));
                                  setEditItemXE(String(parseFloat((c / carbsPerXE).toFixed(1))));
                                  if (item.caloriesPer100g) {
                                    setEditItemCalories(String(Math.round((item.caloriesPer100g * newW) / 100)));
                                  }
                                }
                              }}
                              className="w-full px-2 py-1 bg-[#091117] border border-slate-700 rounded-lg text-xs font-bold text-teal-300 focus:outline-none focus:border-teal-400 text-center"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">{isEn ? 'Carbs (g)' : 'Углеводы (г)'}</label>
                            <input
                              type="number"
                              step="0.1"
                              value={editItemCarbs}
                              onChange={(e) => {
                                setEditItemCarbs(e.target.value);
                                const c = parseFloat(e.target.value.replace(',', '.'));
                                if (!isNaN(c)) {
                                  setEditItemXE(String(parseFloat((c / carbsPerXE).toFixed(1))));
                                }
                              }}
                              className="w-full px-2 py-1 bg-[#091117] border border-slate-700 rounded-lg text-xs font-bold text-white focus:outline-none focus:border-teal-400 text-center"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">{isEn ? 'BU (Bread Units)' : 'ХЕ (хлебные ед.)'}</label>
                            <input
                              type="number"
                              step="0.1"
                              value={editItemXE}
                              onChange={(e) => {
                                setEditItemXE(e.target.value);
                                const x = parseFloat(e.target.value.replace(',', '.'));
                                if (!isNaN(x)) {
                                  setEditItemCarbs(String(parseFloat((x * 12).toFixed(1))));
                                }
                              }}
                              className="w-full px-2 py-1 bg-[#091117] border border-teal-500/50 rounded-lg text-xs font-black text-teal-400 focus:outline-none focus:border-teal-400 text-center"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-400 mb-0.5">{isEn ? 'Calories (kcal)' : 'Калории (ккал)'}</label>
                            <input
                              type="number"
                              value={editItemCalories}
                              onChange={(e) => setEditItemCalories(e.target.value)}
                              className="w-full px-2 py-1 bg-[#091117] border border-slate-700 rounded-lg text-xs font-semibold text-white focus:outline-none focus:border-teal-400 text-center"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingItemIdx(null)}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                          >
                            {isEn ? 'Cancel' : 'Отмена'}
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveEditItem}
                            className="px-4 py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                            <span>{isEn ? 'Save' : 'Сохранить'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={idx}
                      className={`${isLight ? 'bg-slate-50 border-slate-200 hover:border-slate-300 shadow-sm' : 'bg-[#091117] border-slate-800/90 hover:border-slate-700/90'} border rounded-2xl p-3 flex items-start sm:items-center justify-between gap-3 text-xs transition group w-full min-h-fit overflow-hidden`}
                    >
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'} block text-xs break-words whitespace-normal leading-snug`}>
                            {formatFoodItemDisplay(item)}
                          </span>
                          {(item.isEstimated || item.id?.startsWith('scanner_') || savedState.source === 'ai_photo') && (
                            <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                              isLight ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            }`}>
                              <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                              <span>{isEn ? 'AI Photo' : 'ИИ фото'}</span>
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'} flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 font-medium`}>
                          <ItemWeightInput
                            value={item.weightGrams ?? 100}
                            onChange={(newWeight) => handleUpdateItemWeight(idx, newWeight)}
                            isLight={isLight}
                          />
                          <span>{isEn ? 'Carbs:' : 'Углеводы:'} <strong className={isLight ? 'text-slate-900 font-bold' : 'text-slate-200 font-bold'}>{item.carbs}{isEn ? 'g' : 'г'}</strong></span>
                          {item.gi !== undefined && <span>{isEn ? 'GI:' : 'ГИ:'} <strong className={isLight ? 'text-slate-900 font-bold' : 'text-slate-200 font-bold'}>{item.gi}</strong></span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 self-start sm:self-center">
                        <div className="text-right">
                          <span className={`text-base font-black ${isLight ? 'text-teal-700' : 'text-teal-400'}`}>{item.xe} {isEn ? 'BU' : 'ХЕ'}</span>
                          <p className={`text-[10px] font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{item.calories} {isEn ? 'kcal' : 'ккал'}</p>
                        </div>

                        {/* Save to XE reference database button */}
                        <button
                          type="button"
                          onClick={() => handleSaveItemToReference(item, idx)}
                          className={`p-1.5 rounded-lg transition-all duration-150 flex items-center gap-1 cursor-pointer ${
                            isItemSavedToReference(item, idx)
                              ? isLight
                                ? 'text-emerald-700 bg-emerald-100 border border-emerald-300 shadow-xs'
                                : 'text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 shadow-xs'
                              : isLight
                              ? 'text-teal-700 hover:text-teal-900 hover:bg-teal-100/70 border border-teal-200'
                              : 'text-teal-400 hover:text-teal-200 hover:bg-teal-950/50 border border-teal-500/30'
                          }`}
                          title={
                            isItemSavedToReference(item, idx)
                              ? (isEn ? `«${getFoodItemCleanName(item.name)}» is already saved to BU reference` : `«${getFoodItemCleanName(item.name)}» уже сохранено в справочник ХЕ`)
                              : (isEn ? `Save «${getFoodItemCleanName(item.name)}» to BU reference database` : `Сохранить «${getFoodItemCleanName(item.name)}» в базу в справочник ХЕ`)
                          }
                        >
                          {isItemSavedToReference(item, idx) ? (
                            <>
                              <BookmarkCheck className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 stroke-[2.5]" />
                              <span className="hidden xl:inline text-[10px] font-bold text-emerald-600 dark:text-emerald-400">{isEn ? 'In DB' : 'В базе'}</span>
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                              <span className="hidden xl:inline text-[10px] font-semibold text-teal-600 dark:text-teal-400">{isEn ? 'To Reference' : 'В справочник'}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleStartEditItem(idx)}
                          className={`p-1.5 rounded-lg ${isLight ? 'text-slate-500 hover:text-teal-700 hover:bg-slate-200' : 'text-slate-400 hover:text-teal-400 hover:bg-slate-800'} transition cursor-pointer`}
                          title={isEn ? 'Edit product' : 'Редактировать продукт'}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className={`p-1.5 rounded-lg ${isLight ? 'text-slate-400 hover:text-rose-600 hover:bg-slate-200' : 'text-slate-500 hover:text-rose-400 hover:bg-slate-800'} transition cursor-pointer`}
                          title={isEn ? 'Remove product' : 'Удалить продукт'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Date & Time Selector for Food Log */}
            <div className={`border-t ${isLight ? 'border-slate-200' : 'border-slate-800'} pt-4 space-y-3`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className={`w-4 h-4 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
                  <span className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>{isEn ? 'Meal Date & Time' : 'Дата и время приема пищи'}</span>
                </div>
                <div className={`flex items-center ${isLight ? 'bg-slate-100 border-slate-300' : 'bg-slate-900 border-slate-800'} rounded-lg p-0.5 border`}>
                  <button
                    type="button"
                    onClick={() => setUseCustomDateTime(false)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition flex items-center gap-1 ${
                      !useCustomDateTime
                        ? 'bg-teal-500 text-slate-950 font-bold'
                        : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    <span>{isEn ? 'Now' : 'Сейчас'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseCustomDateTime(true)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition flex items-center gap-1 ${
                      useCustomDateTime
                        ? 'bg-teal-500 text-slate-950 font-bold'
                        : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Calendar className="w-3 h-3" />
                    <span>{isEn ? 'Custom Time' : 'Указать время'}</span>
                  </button>
                </div>
              </div>

              {useCustomDateTime && (
                <div className={`grid grid-cols-2 gap-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800'} p-2.5 rounded-xl border`}>
                  <div>
                    <label className={`block text-[10px] font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'} mb-1`}>{isEn ? 'Date' : 'Дата'}</label>
                    <input
                      type="date"
                      value={entryDate}
                      onChange={(e) => setEntryDate(e.target.value)}
                      className={`w-full ${isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#111e28] border-slate-700 text-white'} border rounded-lg px-2.5 py-1.5 text-xs font-semibold`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[10px] font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'} mb-1`}>{isEn ? 'Time' : 'Время'}</label>
                    <input
                      type="time"
                      value={entryTime}
                      onChange={(e) => setEntryTime(e.target.value)}
                      className={`w-full ${isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#111e28] border-slate-700 text-white'} border rounded-lg px-2.5 py-1.5 text-xs font-semibold`}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Total Row & Save */}
            <div className={`border-t ${isLight ? 'border-slate-200' : 'border-slate-800'} pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
              <div>
                <span className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{isEn ? `Total for meal (${totalWeight} g):` : `Итого за прием пищи (${totalWeight} г):`}</span>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2 mt-1">
                  <span className={`text-2xl font-black ${isLight ? 'text-teal-700' : 'text-teal-400'}`}>{totalXE} {isEn ? 'BU' : 'ХЕ'}</span>
                  <span className={`text-sm font-extrabold ${isLight ? 'text-slate-900' : 'text-white'}`}>{totalCarbs}{isEn ? 'g carbs' : 'г углеводов'}</span>
                  <span className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>{totalCalories} {isEn ? 'kcal' : 'ккал'}</span>
                  <span className={`text-xs font-bold px-3 py-1 rounded-lg border shadow-sm tracking-wide ${
                    isLight
                      ? 'bg-teal-50 text-teal-950 border-teal-300'
                      : 'bg-teal-950/80 text-teal-100 border-teal-500/40'
                  }`}>
                    {isEn ? `Weight: ${totalWeight}g \u2022 P: ${totalProteins}g \u2022 F: ${totalFats}g \u2022 C: ${totalCarbs}g` : `Вес: ${totalWeight}г \u2022 Б: ${totalProteins}г \u2022 Ж: ${totalFats}г \u2022 У: ${totalCarbs}г`}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-2 shrink-0">
                {/* ⏱ Postprandial 2h Reminder Quick Toggle */}
                <div
                  onClick={() => setPostprandialReminderEnabled(!postprandialReminderEnabled)}
                  className="flex items-center gap-2 cursor-pointer select-none text-[11px] text-slate-400 hover:text-slate-200 transition py-0.5"
                  title={isEn ? 'Automatic reminder to test blood glucose 2 hours after meal' : 'Автоматическое push-напоминание измерить сахар крови через 2 часа'}
                >
                  <div className={`w-3.5 h-3.5 rounded flex items-center justify-center border transition ${
                    postprandialReminderEnabled ? 'bg-amber-500 border-amber-500 text-slate-950 font-bold' : 'border-slate-600 bg-slate-800'
                  }`}>
                    {postprandialReminderEnabled && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </div>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-400 shrink-0" />
                    <span>{isEn ? '2h postprandial reminder' : 'Замер через 2 часа (пуш-напоминание)'}</span>
                  </span>
                </div>

                <button
                  type="button"
                  id="btn-food-save-to-diary"
                  onClick={(e) => handleSaveToDiary(e)}
                  disabled={isBolusUnlocked && items.length === 0}
                  className={`w-full sm:w-auto px-6 py-3 ${
                    !isBolusUnlocked
                      ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black shadow-lg shadow-amber-500/25 active:scale-95 cursor-pointer'
                      : items.length > 0
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-lg shadow-emerald-500/20 active:scale-95 cursor-pointer'
                      : isLight
                      ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed font-semibold'
                      : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed font-semibold'
                  } text-xs rounded-2xl transition flex items-center justify-center gap-2`}
                  title={!isBolusUnlocked ? (isEn ? 'Adding meal to history is available in PRO & VIP plans' : 'Добавление приема пищи в историю доступно в тарифах PRO и VIP') : undefined}
                >
                  {!isBolusUnlocked ? (
                    <>
                      <Lock className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                      <span>{isEn ? 'Add to History \u2022 PRO / VIP' : 'Добавить в историю \u2022 PRO / VIP'}</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      <span>{isEn ? 'Add to History' : 'Добавить в историю'}</span>
                    </>
                  )}
                </button>

                {/* Auto-link Bolus Checkbox */}
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoLinkBolusWithFood}
                    onChange={(e) => setAutoLinkBolusWithFood(e.target.checked)}
                    className="rounded text-sky-500 focus:ring-sky-400 w-4 h-4 cursor-pointer"
                  />
                  <span className={`text-[11px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    {isEn ? `Automatically link & save bolus (${bolusKineticsInfo.nameRu}) to history` : `Автоматически привязывать и сохранять болюс (${bolusKineticsInfo.nameRu}) в историю`}
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Right Col: Recommended Bolus Calculation & AI Meal Advisor */}
        <div className="space-y-4">
          {/* Recommended Insulin Box */}
          <div id="food-recommended-bolus-box" className={`${isLight ? 'bg-white border-teal-300/80 shadow-slate-200/70' : 'bg-[#111e28] border-teal-500/40 shadow-xl'} border rounded-3xl p-5 shadow-xl relative overflow-hidden space-y-3`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className={`text-xs font-bold ${isLight ? 'text-teal-700' : 'text-teal-400'} uppercase tracking-wider flex items-center gap-1.5`}>
                <Syringe className={`w-3.5 h-3.5 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
                <span>{isEn ? 'Bolus Calculation (Short Insulin)' : 'Расчет болюса (короткий инсулин)'}</span>
                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/40'} border tracking-normal normal-case`}>
                  PRO / VIP
                </span>
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div id="bolus-calculated-dose-stepper" className="flex items-center gap-2.5">
                    {/* Stepper Minus */}
                    <button
                      type="button"
                      onClick={() => handleStepBolus(-0.5)}
                      disabled={effectiveBolusUnits <= 0}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-black transition cursor-pointer border ${
                        effectiveBolusUnits <= 0
                          ? isLight
                            ? 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed'
                            : 'bg-slate-800/40 text-slate-600 border-slate-800 cursor-not-allowed'
                          : isLight
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300 active:scale-95 shadow-sm'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700 active:scale-95 shadow-sm'
                      }`}
                      title={isEn ? "Decrease dose by 0.5 U" : "Уменьшить дозу на 0.5 ед."}
                    >
                      <Minus className="w-4 h-4" />
                    </button>

                    {/* Big Unit Display (matches span:nth-of-type(1)) */}
                    {isEditingDoseDirectly ? (
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="50"
                        autoFocus
                        value={directDoseInput}
                        onChange={(e) => handleDirectDoseInputChange(e.target.value)}
                        onBlur={() => setIsEditingDoseDirectly(false)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') setIsEditingDoseDirectly(false);
                        }}
                        className={`w-28 text-4xl font-extrabold text-center rounded-xl border-2 border-teal-500 bg-transparent ${isLight ? 'text-slate-900' : 'text-white'} font-mono outline-none px-1`}
                      />
                    ) : (
                      <span
                        id="bolus-calculated-dose-display"
                        onClick={() => {
                          setDirectDoseInput(String(effectiveBolusUnits));
                          setIsEditingDoseDirectly(true);
                        }}
                        className={`text-4xl font-extrabold font-mono tracking-tight cursor-pointer select-all transition-all duration-300 underline decoration-dotted decoration-teal-500/40 underline-offset-4 ${
                          bolusSyncFlash
                            ? 'text-teal-400 scale-110 drop-shadow-[0_0_14px_rgba(20,184,166,0.6)]'
                            : isLight
                            ? 'text-slate-900 hover:text-teal-700'
                            : 'text-white hover:text-teal-300'
                        }`}
                        title={isEn ? "Interactive dose: calculation auto-updates when portion content changes" : "Интерактивная доза: расчет автоматически меняется при изменении состава порции"}
                      >
                        {effectiveBolusUnits}
                      </span>
                    )}

                    {/* Stepper Plus */}
                    <button
                      type="button"
                      onClick={() => handleStepBolus(0.5)}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-black transition cursor-pointer border ${
                        isLight
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300 active:scale-95 shadow-sm'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700 active:scale-95 shadow-sm'
                      }`}
                      title={isEn ? "Increase dose by 0.5 U" : "Увеличить дозу на 0.5 ед."}
                    >
                      <Plus className="w-4 h-4" />
                    </button>

                    <span className={`text-sm font-bold flex items-center gap-1.5 ${isLight ? 'text-teal-700' : 'text-teal-300'}`}>
                      <span>{isEn ? 'U' : 'ед.'} {bolusKineticsInfo.nameRu}</span>
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                        isLight ? 'bg-teal-100/80 text-teal-800 border border-teal-200' : 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                      }`}>
                        {bolusKineticsInfo.categoryShortLabel}
                      </span>
                    </span>
                  </div>

                  {effectiveIOBDeduction > 0 && (
                    <p className={`text-[11px] ${isLight ? 'text-amber-800' : 'text-amber-300/90'} font-medium flex items-center gap-1 mt-1`}>
                      <ShieldCheck className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-600' : 'text-emerald-400'} shrink-0`} />
                      <span>{isEn ? <>Dose reduced by <strong>{effectiveIOBDeduction} U</strong> (active bolus &le; 3 h)</> : <>Доза снижена на <strong>{effectiveIOBDeduction} ед.</strong> (активный болюс &le; 3 ч)</>}</span>
                    </p>
                  )}
                </div>

                {/* Status Badges & Quick Reset */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {customBolusDose !== null ? (
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] ${isLight ? 'text-amber-800 font-bold bg-amber-100 border-amber-300' : 'text-amber-400 font-bold bg-amber-500/10 border-amber-500/30'} px-2 py-1 rounded-lg border flex items-center gap-1`}>
                        <Edit2 className="w-3 h-3" />
                        <span>
                          {customBolusDose === Math.round(totalRecommendedInsulin)
                            ? (isEn ? `Rounded (${customBolusDose} U)` : `Округлено (${customBolusDose} ед.)`)
                            : (isEn ? `Manual: ${customBolusDose} U` : `Вручную: ${customBolusDose} ед.`)}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setCustomBolusDose(null)}
                        className={`px-2 py-1 ${isLight ? 'bg-slate-200 hover:bg-slate-300 text-slate-700 border-slate-300' : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'} border active:scale-95 text-[10px] font-semibold rounded-lg transition flex items-center gap-1 cursor-pointer`}
                        title={isEn ? `Reset to calculated formula (${totalRecommendedInsulin} U)` : `Сбросить к расчетной формуле (${totalRecommendedInsulin} ед.)`}
                      >
                        <RotateCcw className="w-3 h-3 text-teal-500" />
                        <span>{isEn ? `Reset (${totalRecommendedInsulin} U)` : `Сброс (${totalRecommendedInsulin} ед.)`}</span>
                      </button>
                    </div>
                  ) : (
                    <span className={`text-[10px] px-2 py-1 rounded-lg border flex items-center gap-1 transition-all duration-300 ${
                      bolusSyncFlash
                        ? 'text-teal-300 font-bold bg-teal-500/20 border-teal-500/50 shadow-sm shadow-teal-500/25 scale-105'
                        : isLight
                        ? 'text-teal-800 font-semibold bg-teal-50 border-teal-200'
                        : 'text-teal-300/90 font-semibold bg-teal-500/10 border-teal-500/20'
                    }`}>
                      <Check className={`w-3 h-3 ${bolusSyncFlash ? 'text-teal-300 animate-pulse' : 'text-teal-500'}`} />
                      <span>{isPortionEmpty && !isCorrectionRequired ? (isEn ? '0 U (no food & no correction)' : '0 ед. (нет еды и коррекции)') : (isEn ? `Auto-calc: ${totalRecommendedInsulin} U (${totalXE} BU) • ${bolusKineticsInfo.nameRu}` : `Авто-расчет: ${totalRecommendedInsulin} ед. (${totalXE} ХЕ) • ${bolusKineticsInfo.nameRu}`)}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Big Round Dose Button (replacing quick correction) */}
              <div className={`pt-2 border-t ${isLight ? 'border-slate-100' : 'border-slate-800/60'}`}>
                <button
                  type="button"
                  id="round-bolus-dose-button"
                  onClick={() => {
                    const targetRounded = Math.round(totalRecommendedInsulin);
                    if (customBolusDose === targetRounded) {
                      setCustomBolusDose(null);
                    } else {
                      setCustomBolusDose(targetRounded);
                    }
                  }}
                  className={`w-full py-2.5 px-4 rounded-xl font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.99] border ${
                    customBolusDose === Math.round(totalRecommendedInsulin)
                      ? isLight
                        ? 'bg-teal-100 hover:bg-teal-200 text-teal-900 border-teal-300 ring-2 ring-teal-400/30'
                        : 'bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 border-teal-500/50 ring-2 ring-teal-500/20'
                      : isLight
                        ? 'bg-slate-100 hover:bg-teal-50 text-slate-800 hover:text-teal-900 border-slate-300 hover:border-teal-300'
                        : 'bg-slate-800/80 hover:bg-slate-700 text-slate-200 hover:text-teal-300 border-slate-700 hover:border-teal-500/40'
                  }`}
                  title={
                    customBolusDose === Math.round(totalRecommendedInsulin)
                      ? (isEn ? `Dose rounded to ${Math.round(totalRecommendedInsulin)} U. Click to return to calculation (${totalRecommendedInsulin} U)` : `Доза округлена до ${Math.round(totalRecommendedInsulin)} ед. Нажмите для возврата к расчету (${totalRecommendedInsulin} ед.)`)
                      : (isEn ? `Round calculated dose ${totalRecommendedInsulin} U to whole number (${Math.round(totalRecommendedInsulin)} U)` : `Округлить расчетную дозу ${totalRecommendedInsulin} ед. до целых (${Math.round(totalRecommendedInsulin)} ед.)`)
                  }
                >
                  {customBolusDose === Math.round(totalRecommendedInsulin) ? (
                    <>
                      <RotateCcw className="w-4 h-4 text-teal-500 shrink-0" />
                      <span className="text-sm font-bold">{isEn ? `Rounded (${customBolusDose} U)` : `Округлено (${customBolusDose} ед.)`}</span>
                      <span className="text-xs font-normal opacity-75 hidden sm:inline">{isEn ? `• Click to reset (${totalRecommendedInsulin} U)` : `• Нажмите для сброса (${totalRecommendedInsulin} ед.)`}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-teal-500 shrink-0" />
                      <span className="text-sm font-bold">{isEn ? 'Round' : 'Округлить'}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-md font-semibold ${isLight ? 'bg-white/80 text-teal-800 border border-teal-200' : 'bg-slate-900/60 text-teal-300 border border-teal-500/30'}`}>
                        {Math.round(totalRecommendedInsulin)} {isEn ? 'U' : 'ед.'}
                      </span>
                      {totalRecommendedInsulin % 1 !== 0 && (
                        <span className="text-[11px] opacity-70 hidden sm:inline">
                          {isEn ? `(was ${totalRecommendedInsulin} U)` : `(было ${totalRecommendedInsulin} ед.)`}
                        </span>
                      )}
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Direct Add to Diary Action Button in Bolus Section */}
            <div className="pt-1 pb-1 space-y-2">
              {bolusSavedMsg ? (
                <div className={`p-3 ${isLight ? 'bg-emerald-100 border-emerald-300 text-emerald-800' : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'} border rounded-2xl text-xs font-bold flex items-center justify-between gap-2 animate-fadeIn shadow-lg shadow-emerald-500/10`}>
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center font-black text-xs shrink-0">
                      ✓
                    </div>
                    <span>{bolusSavedMsg}</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {/* ⏱ Postprandial 2h Reminder Quick Toggle */}
                  <div
                    onClick={() => setPostprandialReminderEnabled(!postprandialReminderEnabled)}
                    className="flex items-center justify-between cursor-pointer select-none text-[11px] text-slate-400 hover:text-slate-200 transition px-1 py-0.5"
                    title={isEn ? 'Automatic reminder to test blood glucose 2 hours after bolus injection' : 'Автоматическое push-напоминание измерить сахар крови через 2 часа'}
                  >
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>{isEn ? '2h postprandial check reminder' : 'Контроль через 2 часа (пуш-напоминание)'}</span>
                    </span>
                    <div className={`w-3.5 h-3.5 rounded flex items-center justify-center border transition ${
                      postprandialReminderEnabled ? 'bg-amber-500 border-amber-500 text-slate-950 font-bold' : 'border-slate-600 bg-slate-800'
                    }`}>
                      {postprandialReminderEnabled && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handleSaveBolusToDiary(e)}
                    disabled={isSavingBolus || (isBolusUnlocked && effectiveBolusUnits <= 0)}
                    className={`w-full py-3 px-4 ${
                      !isBolusUnlocked
                        ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black shadow-lg shadow-amber-500/25 active:scale-[0.98] cursor-pointer'
                        : effectiveBolusUnits > 0
                        ? 'bg-gradient-to-r from-teal-500 via-emerald-400 to-teal-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 font-black shadow-lg shadow-teal-500/25 active:scale-[0.98] cursor-pointer'
                        : isLight
                        ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed font-bold'
                        : 'bg-slate-800/80 text-slate-500 border border-slate-700/50 cursor-not-allowed font-bold'
                    } text-xs rounded-2xl transition flex items-center justify-center gap-2`}
                    title={!isBolusUnlocked ? (isEn ? 'Adding bolus calculation is available in PRO and VIP plans' : 'Добавление расчета болюса доступно в тарифах PRO и VIP') : undefined}
                  >
                    {!isBolusUnlocked ? (
                      <>
                        <Lock className="w-4 h-4 text-slate-950 stroke-[2.5]" />
                        <span>
                          {isEn ? `Add to History ${effectiveBolusUnits > 0 ? `(${effectiveBolusUnits} U)` : ''} • PRO / VIP` : `Добавить в историю ${effectiveBolusUnits > 0 ? `(${effectiveBolusUnits} ед.)` : ''} • PRO / VIP`}
                        </span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4 stroke-[3]" />
                        <span>
                          {effectiveBolusUnits > 0
                            ? (isEn ? `Add to history (${effectiveBolusUnits} U)` : `Добавить в историю (${effectiveBolusUnits} ед.)`)
                            : (isEn ? 'Dose 0 U (add food or specify glucose)' : 'Доза 0 ед. (добавьте блюда или укажите сахар)')}
                        </span>
                      </>
                    )}
                  </button>

                  <div className={`flex items-center justify-center text-xs ${isLight ? 'text-slate-700 bg-slate-50/90 border-slate-200' : 'text-slate-300 bg-[#091117] border-slate-800'} py-2 px-3 rounded-xl border gap-2.5 flex-wrap`}>
                    <span className={`text-xs font-bold px-3 py-1 rounded-lg border flex items-center gap-1 shadow-xs ${
                      isLight ? 'bg-teal-50 text-teal-950 border-teal-300' : 'bg-teal-500/15 text-teal-200 border-teal-500/30'
                    }`}>
                      <span className="text-[11px] uppercase tracking-wide opacity-80">{isEn ? 'CR:' : 'УК:'}</span>
                      <span className="font-mono font-extrabold">{effectiveUK}</span>
                      <span className="text-[10px] font-normal opacity-75">{isEn ? 'U/BU' : 'ед/ХЕ'}</span>
                    </span>
                    <span className={`text-xs font-bold px-3 py-1 rounded-lg border flex items-center gap-1 shadow-xs ${
                      isLight ? 'bg-teal-50 text-teal-950 border-teal-300' : 'bg-teal-500/15 text-teal-200 border-teal-500/30'
                    }`}>
                      <span className="text-[11px] uppercase tracking-wide opacity-80">{isEn ? 'ISF:' : 'ФЧИ:'}</span>
                      <span className="font-mono font-extrabold">{isf}</span>
                      <span className="text-[10px] font-normal opacity-75">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Medical warning */}
            <div className={`px-3 py-2 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
              isLight
                ? 'bg-amber-50/90 text-amber-950 border-amber-300'
                : 'bg-amber-950/25 text-amber-200 border-amber-500/40'
            }`}>
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>{isEn ? 'CR and ISF parameters must be determined with your attending endocrinologist.' : 'УК и ФЧИ заполнять с лечащим врачом-эндокринологом.'}</span>
            </div>

            {/* Formula Step-by-Step Breakdown */}
            <div className={`rounded-2xl border overflow-hidden shadow-xs ${
              isLight ? 'bg-white border-slate-300' : 'bg-[#091117] border-slate-700/80'
            }`}>
              {/* Mini Table Header */}
              <div className={`grid grid-cols-12 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider border-b ${
                isLight 
                  ? 'bg-slate-100 text-slate-600 border-slate-300' 
                  : 'bg-slate-900/90 text-slate-400 border-slate-700/80'
              }`}>
                <div className="col-span-8 sm:col-span-9 flex items-center gap-1">
                  <span>{isEn ? 'Calculation Item' : 'Статья расчёта'}</span>
                </div>
                <div className="col-span-4 sm:col-span-3 text-right">
                  <span>{isEn ? 'Dose' : 'Доза'}</span>
                </div>
              </div>

              {/* Table Rows */}
              <div className={`divide-y text-xs ${isLight ? 'divide-slate-200 text-slate-800' : 'divide-slate-800 text-slate-200'}`}>
                {/* Row 1: Food Bolus */}
                <div className={`grid grid-cols-12 px-3 py-2 items-center transition-colors ${
                  isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-900/40'
                }`}>
                  <div className="col-span-8 sm:col-span-9 pr-2">
                    <div className="font-semibold flex items-center gap-1">
                      <span className="text-teal-600 dark:text-teal-400 font-bold">1.</span>
                      <span>{isEn ? 'Meal Bolus' : 'Болюс на еду'}</span>
                    </div>
                    <div className={`text-[10px] sm:text-[11px] font-mono mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {totalXE} {isEn ? 'BU' : 'ХЕ'} × {effectiveUK} {isEn ? 'U/BU' : 'ед/ХЕ'} • {bolusKineticsInfo.nameRu}
                    </div>
                  </div>
                  <div className="col-span-4 sm:col-span-3 text-right font-mono font-bold">
                    <span className={`inline-block px-2 py-0.5 rounded-md text-xs sm:text-sm ${
                      isPortionEmpty
                        ? isLight ? 'bg-slate-100 text-slate-500' : 'bg-slate-800/80 text-slate-400'
                        : isLight ? 'bg-teal-50 text-teal-800 font-extrabold border border-teal-200' : 'bg-teal-500/15 text-teal-300 font-extrabold border border-teal-500/30'
                    }`}>
                      {isPortionEmpty ? (isEn ? '0.0 U' : '0.0 ед.') : `+${mealInsulin} ${isEn ? 'U' : 'ед.'}`}
                    </span>
                  </div>
                </div>

                {/* Row 2: Glucose Correction */}
                <div className={`grid grid-cols-12 px-3 py-2 items-center transition-colors ${
                  isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-900/40'
                }`}>
                  <div className="col-span-8 sm:col-span-9 pr-2">
                    <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                      <span className="text-amber-600 dark:text-amber-400 font-bold">2.</span>
                      <span>{isEn ? 'Glucose Correction' : 'Коррекция сахара'}</span>
                      {isGlucoseBelowTarget && (
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          isLight ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}>
                          {isEn ? 'Deficit:' : 'Дефицит:'} -{deficitGlucose} {isEn ? 'mmol/L' : 'ммоль/л'}
                        </span>
                      )}
                    </div>
                    <div className={`text-[10px] sm:text-[11px] font-mono mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isGlucoseFresh && latestGlucose ? (
                        isGlucoseBelowTarget ? (
                          <div className="space-y-0.5">
                            <div>{isEn ? 'Glucose:' : 'Сахар:'} <strong className="text-rose-600 dark:text-rose-400 font-bold">{latestGlucose.value}</strong> → {isEn ? 'Target:' : 'Цель:'} <strong className={isLight ? 'text-slate-900' : 'text-white'}>{targetGlucoseVal.toFixed(1)} {isEn ? 'mmol/L' : 'ммоль/л'}</strong></div>
                            <div className={`font-semibold ${isLight ? 'text-amber-950' : 'text-amber-300'}`}>
                              {isEn ? 'Need to add:' : 'Нужно добавить:'} <strong className="underline decoration-2 font-black text-xs">+{neededHypoXE} {isEn ? 'BU' : 'ХЕ'}</strong> (~{neededHypoCarbsGrams}{isEn ? 'g carbs' : 'г угл.'}) {isEn ? `to reach target ${targetGlucoseVal.toFixed(1)} mmol/L` : `для достижения цели ${targetGlucoseVal.toFixed(1)} ммоль/л`}
                            </div>
                          </div>
                        ) : (
                          <>{isEn ? 'Glucose:' : 'Сахар:'} {latestGlucose.value} → {isEn ? 'Target:' : 'Цель:'} {targetGlucoseVal.toFixed(1)} {isEn ? 'mmol/L' : 'ммоль/л'}</>
                        )
                      ) : (
                        <>{isEn ? 'No fresh reading (\u22643 h)' : 'Нет свежего замера (\u22643 ч)'}</>
                      )}
                    </div>
                  </div>
                  <div className="col-span-4 sm:col-span-3 text-right font-mono font-bold">
                    <span className={`inline-block px-2 py-0.5 rounded-md text-xs sm:text-sm ${
                      isGlucoseFresh && latestGlucose && isCorrectionRequired
                        ? isLight ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : isGlucoseBelowTarget
                        ? isLight ? 'bg-amber-100 text-amber-950 border border-amber-300 font-extrabold shadow-xs' : 'bg-amber-500/20 text-amber-200 border border-amber-500/40 font-extrabold shadow-xs'
                        : isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-800/80 text-slate-400'
                    }`}>
                      {isGlucoseFresh && latestGlucose ? (
                        isCorrectionRequired
                          ? `+${glucoseCorrectionUnits} ${isEn ? 'U' : 'ед.'}`
                          : isGlucoseBelowTarget
                          ? `+${neededHypoXE} ${isEn ? 'BU' : 'ХЕ'}`
                          : `0.0 ${isEn ? 'U' : 'ед.'}`
                      ) : (
                        `0.0 ${isEn ? 'U' : 'ед.'}`
                      )}
                    </span>
                    {isGlucoseBelowTarget && (
                      <span className="block text-[9px] font-medium text-amber-600 dark:text-amber-400 mt-0.5">
                        {isPortionEmpty ? (isEn ? 'add BU' : 'добавить ХЕ') : (isEn ? `bolus ${glucoseCorrectionUnits} U` : `болюс ${glucoseCorrectionUnits} ед.`)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Row 3: Active Insulin (IOB) */}
                <div className={`grid grid-cols-12 px-3 py-2 items-center transition-colors ${
                  isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-900/40'
                }`}>
                  <div className="col-span-8 sm:col-span-9 pr-2">
                    <div className="font-semibold flex items-center gap-1">
                      <ShieldCheck className={`w-3.5 h-3.5 ${isLight ? 'text-emerald-600' : 'text-emerald-400'} shrink-0`} />
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">3.</span>
                      <span>{isEn ? 'Active Bolus (IOB)' : 'Активный болюс (IOB)'}</span>
                    </div>
                    <div className={`text-[10px] sm:text-[11px] font-mono mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Main phase \u2264 3 h' : 'Основная фаза \u2264 3 ч'}{bolusAccountingMode === 'tail_60m' ? (isEn ? ' + residual action 60 min' : ' + остаточное действие 60 мин') : ''}
                    </div>
                  </div>
                  <div className="col-span-4 sm:col-span-3 text-right font-mono font-bold">
                    <span className={`inline-block px-2 py-0.5 rounded-md text-xs sm:text-sm ${
                      activeBolusIOB > 0 && deductActiveInsulin
                        ? isLight ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-800/80 text-slate-400'
                    }`}>
                      {activeBolusIOB > 0 ? (
                        deductActiveInsulin ? `-${activeBolusIOB} ${isEn ? 'U' : 'ед.'}` : `0.0 ${isEn ? 'U' : 'ед.'}`
                      ) : (
                        `0.0 ${isEn ? 'U' : 'ед.'}`
                      )}
                    </span>
                  </div>
                </div>

                {/* Row 4: Accelerometer Activity Adjustment */}
                {motionSettings.enabled && (
                  <div className={`grid grid-cols-12 px-3 py-2 items-center transition-colors ${
                    isLight ? 'hover:bg-slate-50' : 'hover:bg-slate-900/40'
                  }`}>
                    <div className="col-span-8 sm:col-span-9 pr-2">
                      <div className="font-semibold flex items-center gap-1.5 flex-wrap">
                        <Footprints className={`w-3.5 h-3.5 ${isMotionActive ? 'text-emerald-500' : 'text-slate-400'} shrink-0`} />
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">4.</span>
                        <span>{isEn ? 'Motion Activity (Accelerometer)' : 'Активность (акселерометр)'}</span>
                        {isMotionActive && (
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            motionState.currentActivity === 'running'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : motionState.currentActivity === 'cycling'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          }`}>
                            {motionState.currentActivity === 'running'
                              ? (isEn ? '🏃 Running' : '🏃 Бег')
                              : motionState.currentActivity === 'cycling'
                              ? (isEn ? '🚴 Cycling' : '🚴 Велосипед')
                              : (isEn ? '🚶 Walking' : '🚶 Ходьба')} (-{motionAdjustment.discountPercent}%)
                          </span>
                        )}
                      </div>
                      <div className={`text-[10px] sm:text-[11px] font-mono mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {isMotionActive
                          ? shouldApplyActivityDiscount
                            ? (isEn ? `Applied -${motionAdjustment.discountPercent}% discount to prevent hypoglycemia` : `Применена скидка -${motionAdjustment.discountPercent}% для защиты от гипогликемии`)
                            : (isEn ? 'Activity detected but discount not applied (see card above)' : 'Активность обнаружена, скидка не применена')
                          : (isEn ? 'Still (rest) — no bolus discount' : 'В покое — без скидки на активность')}
                      </div>
                    </div>
                    <div className="col-span-4 sm:col-span-3 text-right font-mono font-bold">
                      <span className={`inline-block px-2 py-0.5 rounded-md text-xs sm:text-sm ${
                        shouldApplyActivityDiscount && effectiveActivityDiscountUnits > 0
                          ? isLight ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 font-extrabold' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-extrabold'
                          : isLight ? 'bg-slate-100 text-slate-600' : 'bg-slate-800/80 text-slate-400'
                      }`}>
                        {shouldApplyActivityDiscount && effectiveActivityDiscountUnits > 0
                          ? `-${effectiveActivityDiscountUnits} ${isEn ? 'U' : 'ед.'}`
                          : `0.0 ${isEn ? 'U' : 'ед.'}`}
                      </span>
                    </div>
                  </div>
                )}

                {/* Total Row */}
                <div className={`grid grid-cols-12 px-3 py-2.5 items-center font-bold ${
                  isLight 
                    ? 'bg-teal-50/90 text-teal-950 border-t-2 border-teal-300' 
                    : 'bg-teal-950/40 text-white border-t-2 border-teal-500/40'
                }`}>
                  <div className="col-span-7 sm:col-span-8">
                    <span className="text-xs sm:text-sm uppercase tracking-wider font-extrabold">{isEn ? 'Total to Inject' : 'Итого к введению'}</span>
                    {customBolusDose !== null && (
                      <span className="block text-[10px] font-normal text-amber-600 dark:text-amber-300">
                        {isEn ? '(manually set)' : '(задано вручную)'}
                      </span>
                    )}
                  </div>
                  <div className="col-span-5 sm:col-span-4 text-right font-mono">
                    <span className={`inline-block px-2.5 py-1 rounded-lg text-sm sm:text-base font-black ${
                      isLight 
                        ? 'bg-teal-700 text-white shadow-xs' 
                        : 'bg-teal-500 text-slate-950 shadow-xs'
                    }`}>
                      {effectiveBolusUnits} {isEn ? 'U' : 'ед.'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION: PREDICTED GLUCOSE DYNAMICS & REAL-TIME MODELING (Admin gated when isDynamicsAdminOnly is true) */}
            {(!isDynamicsAdminOnly || isUserAdmin) && (
            <div className={`${
              isLight
                ? 'bg-gradient-to-r from-teal-50/80 via-sky-50/60 to-emerald-50/80 border-teal-200 text-teal-950'
                : 'bg-gradient-to-r from-teal-950/30 via-slate-900 to-emerald-950/25 border-teal-500/30 text-teal-200'
            } border rounded-xl sm:rounded-2xl p-2 sm:p-3.5 space-y-1.5 sm:space-y-2.5 shadow-xs sm:shadow-sm`}>
              <div className="flex items-center justify-between gap-1.5 sm:gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <div className={`p-1 sm:p-1.5 rounded-lg sm:rounded-xl ${
                    isLight ? 'bg-teal-100 text-teal-700 border-teal-300' : 'bg-teal-500/20 text-teal-400 border-teal-500/30'
                  } border shrink-0`}>
                    <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                      <h4 className="text-[11px] sm:text-xs font-black truncate">
                        {isEn ? 'Glucose Dynamics & Forecast' : 'Прогноз динамики сахара во времени'}
                      </h4>
                      <span className="hidden md:inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-500/30 uppercase tracking-wide">
                        {isEn ? 'Modeling' : 'Моделирование'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1 sm:px-1.5 py-0.2 sm:py-0.5 rounded text-[8.5px] sm:text-[10px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        <span className="w-1 sm:w-1.5 h-1 sm:h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span className="hidden xs:inline">{isEn ? 'Live Real-Time' : 'В реальном времени'}</span>
                        <span className="xs:hidden">Live</span>
                      </span>
                      {isUserAdmin && (
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                          isDynamicsAdminOnly
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        }`}>
                          {isDynamicsAdminOnly ? <Lock className="w-2.5 h-2.5 text-amber-400" /> : <Globe className="w-2.5 h-2.5 text-emerald-400" />}
                          <span>{isDynamicsAdminOnly ? 'Админ-режим (скрыто от обычных)' : 'Видно всем'}</span>
                        </span>
                      )}
                    </div>
                    <p className={`hidden sm:block text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'} mt-0.5 truncate`}>
                      {isEn
                        ? 'Simulates blood glucose trajectory: food rise with 2h postprandial peak, compensated by short and basal insulin'
                        : 'Динамика сахара: учитывает подъём от съеденной пищи с пиком через 2 часа и компенсирование сахара коротким и базовым инсулином'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isUserAdmin && (
                    <button
                      type="button"
                      onClick={() => handleToggleDynamicsAdminOnly(!isDynamicsAdminOnly)}
                      disabled={isUpdatingDynamicsVisibility}
                      className={`px-2 py-1 rounded-lg text-[9.5px] sm:text-[10.5px] font-bold border transition flex items-center gap-1 cursor-pointer active:scale-95 ${
                        isDynamicsAdminOnly
                          ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                      }`}
                      title="Переключить: показывать ли блок только администраторам или всем пользователям"
                    >
                      {isDynamicsAdminOnly ? <Lock className="w-3 h-3 text-amber-400" /> : <Globe className="w-3 h-3 text-emerald-400" />}
                      <span className="hidden sm:inline">
                        {isDynamicsAdminOnly ? 'Только админ (Вкл)' : 'Видно всем (Выкл)'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsGlucoseDynamicsModalOpen(true)}
                    className={`px-2 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl text-[10.5px] sm:text-xs font-bold transition flex items-center gap-1 border shadow-xs cursor-pointer active:scale-95 shrink-0 ${
                      isLight
                        ? 'bg-teal-600 hover:bg-teal-700 text-white border-teal-700 shadow-teal-500/20'
                        : 'bg-teal-500 hover:bg-teal-400 text-slate-950 font-black border-teal-400 shadow-teal-950/40'
                    }`}
                  >
                    <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    <span className="hidden sm:inline">{isEn ? 'Open Dynamics & Modeling' : 'Открыть моделирование динамики'}</span>
                    <span className="sm:hidden">{isEn ? 'Modeling' : 'График'}</span>
                    <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  </button>
                </div>
              </div>

              {/* Strict Time-Bound Events Timeline Binding Strip */}
              <div className={`p-1.5 sm:p-2.5 rounded-lg sm:rounded-2xl text-[9.5px] sm:text-[11px] space-y-1 sm:space-y-2 border ${
                isLight ? 'bg-white/90 border-teal-200' : 'bg-slate-950/70 border-slate-800'
              }`}>
                {/* Header note about strict time binding */}
                <div className="flex items-center justify-between gap-1 sm:gap-2 flex-wrap pb-0.5 sm:pb-1.5 border-b border-slate-200/60 dark:border-slate-800/60">
                  <div className="flex items-center gap-1 sm:gap-1.5 font-bold text-teal-700 dark:text-teal-300">
                    <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-500 shrink-0" />
                    <span className="hidden sm:inline">{isEn ? 'Strict Event Time Binding & Modeling Origin:' : 'Строгая привязка ко времени событий и старт моделирования:'}</span>
                    <span className="sm:hidden text-[9.5px] font-black">{isEn ? 'Time Binding:' : 'Привязка ко времени:'}</span>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-1.5 font-mono text-[8.5px] sm:text-[10px]">
                    <span className="px-1 sm:px-2 py-0.2 sm:py-0.5 rounded font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                      <span className="hidden sm:inline">{isEn ? 'Model starts: ' : 'Старт моделирования: '}</span>
                      <span>от {timelineDynamicsBinding.timelineStartTimeStr}</span>
                    </span>
                    {timelineDynamicsBinding.modeledGlucoseNow !== null && (
                      <span className="px-1 sm:px-2 py-0.2 sm:py-0.5 rounded font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        {isEn ? `Now: ~${timelineDynamicsBinding.modeledGlucoseNow}` : `Сейчас: ~${timelineDynamicsBinding.modeledGlucoseNow}`}
                      </span>
                    )}
                    {timelineDynamicsBinding.expectedActivityDropMmol > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsGlucoseDynamicsModalOpen(true)}
                        className="px-1.5 sm:px-2 py-0.2 sm:py-0.5 rounded font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 flex items-center gap-1 cursor-pointer hover:bg-emerald-500/30 transition"
                        title="Открыть график со спадом сахара от Авто-датчиков и Google Fit"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                        <span>📉 Активность: -{timelineDynamicsBinding.expectedActivityDropMmol.toFixed(1)} ммоль/л</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* The 3 Strictly Bound Events: 1. Sugar Reading, 2. Meal Intake, 3. Bolus Injection */}
                <div className="grid grid-cols-3 gap-1 sm:gap-2">
                  {/* Event 1: Sugar Reading */}
                  <div className={`p-1 sm:p-2 rounded-md sm:rounded-xl border flex flex-col justify-between gap-0.5 ${
                    timelineDynamicsBinding.hasReading
                      ? isLight ? 'bg-rose-50/70 border-rose-200' : 'bg-rose-950/20 border-rose-500/30'
                      : isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/40 border-slate-800'
                  }`}>
                    <div className="flex items-center justify-between gap-0.5">
                      <div className="flex items-center gap-0.5 min-w-0">
                        <div className="p-0.5 rounded bg-rose-500/20 text-rose-500 shrink-0">
                          <Activity className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" />
                        </div>
                        <span className="text-[8.5px] sm:text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                          <span className="hidden sm:inline">{isEn ? '1. Blood Sugar Reading' : '1. Замер сахара в крови'}</span>
                          <span className="sm:hidden">{isEn ? '1. Reading' : '1. Замер'}</span>
                        </span>
                      </div>
                      <span className="px-0.5 sm:px-1 py-0.2 sm:py-0.5 rounded font-mono font-bold text-[8.5px] sm:text-[10px] bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-700 shrink-0">
                        {timelineDynamicsBinding.readingTimeStr || '--:--'}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="font-extrabold text-[10px] sm:text-xs text-rose-600 dark:text-rose-400 font-mono truncate">
                        {timelineDynamicsBinding.readingVal !== null ? `${timelineDynamicsBinding.readingVal} ммоль` : (isEn ? 'No reading' : 'Нет')}
                      </span>
                    </div>
                  </div>

                  {/* Event 2: Meal Intake */}
                  <div className={`p-1 sm:p-2 rounded-md sm:rounded-xl border flex flex-col justify-between gap-0.5 ${
                    timelineDynamicsBinding.hasMeal
                      ? isLight ? 'bg-amber-50/70 border-amber-200' : 'bg-amber-950/20 border-amber-500/30'
                      : isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/40 border-slate-800'
                  }`}>
                    <div className="flex items-center justify-between gap-0.5">
                      <div className="flex items-center gap-0.5 min-w-0">
                        <div className="p-0.5 rounded bg-amber-500/20 text-amber-500 shrink-0">
                          <Utensils className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" />
                        </div>
                        <span className="text-[8.5px] sm:text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                          <span className="hidden sm:inline">{isEn ? '2. Meal Intake' : '2. Прием пищи'}</span>
                          <span className="sm:hidden">{isEn ? '2. Meal' : '2. Еда'}</span>
                        </span>
                      </div>
                      <span className="px-0.5 sm:px-1 py-0.2 sm:py-0.5 rounded font-mono font-bold text-[8.5px] sm:text-[10px] bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-700 shrink-0">
                        {timelineDynamicsBinding.activeMealTimeStr || '--:--'}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1 truncate">
                      <span className="font-extrabold text-[10px] sm:text-xs text-amber-700 dark:text-amber-400 font-mono truncate">
                        {timelineDynamicsBinding.activeMealXE > 0 ? `+${timelineDynamicsBinding.activeMealXE} ХЕ` : (isEn ? 'No meal' : 'Нет')}
                      </span>
                    </div>
                  </div>

                  {/* Event 3: Bolus Injection */}
                  <div className={`p-1 sm:p-2 rounded-md sm:rounded-xl border flex flex-col justify-between gap-0.5 ${
                    timelineDynamicsBinding.hasBolus
                      ? isLight ? 'bg-teal-50/70 border-teal-200' : 'bg-teal-950/20 border-teal-500/30'
                      : isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/40 border-slate-800'
                  }`}>
                    <div className="flex items-center justify-between gap-0.5">
                      <div className="flex items-center gap-0.5 min-w-0">
                        <div className="p-0.5 rounded bg-teal-500/20 text-teal-500 shrink-0">
                          <Syringe className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" />
                        </div>
                        <span className="text-[8.5px] sm:text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                          <span className="hidden sm:inline">{isEn ? '3. Bolus Injection' : '3. Укол инсулина'}</span>
                          <span className="sm:hidden">{isEn ? '3. Bolus' : '3. Болюс'}</span>
                        </span>
                      </div>
                      <span className="px-0.5 sm:px-1 py-0.2 sm:py-0.5 rounded font-mono font-bold text-[8.5px] sm:text-[10px] bg-white/80 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-700 shrink-0">
                        {timelineDynamicsBinding.bolusTimeStr || '--:--'}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1 truncate">
                      <span className="font-extrabold text-[10px] sm:text-xs text-teal-700 dark:text-teal-400 font-mono truncate">
                        {timelineDynamicsBinding.bolusUnits > 0 ? `-${timelineDynamicsBinding.bolusUnits} ед.` : (isEn ? 'No bolus' : 'Нет')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Sub-bar with target and calculated impact */}
                <div className="flex items-center justify-between text-[8.5px] sm:text-[10px] pt-0.5 sm:pt-1 border-t border-slate-200/40 dark:border-slate-800/40 flex-wrap gap-1 sm:gap-2">
                  <div className="flex items-center gap-1 sm:gap-2 font-mono flex-wrap">
                    <span className="text-slate-500 dark:text-slate-400">
                      {isEn ? 'Target:' : 'Цель:'} <strong className="text-slate-800 dark:text-slate-200">{targetGlucoseVal.toFixed(1)} ммоль</strong>
                    </span>
                    {totalXE > 0 && (
                      <span className="text-amber-600 dark:text-amber-400 font-bold">
                        +{totalXE} ХЕ (подъём)
                      </span>
                    )}
                    {effectiveBolusUnits > 0 && (
                      <span className="text-teal-600 dark:text-teal-400 font-bold">
                        -{effectiveBolusUnits} ед. (снижение)
                      </span>
                    )}
                  </div>
                  <span className="hidden sm:inline text-slate-500 dark:text-slate-400 font-medium italic">
                    {isEn ? 'Simulation leads continuously from event times into future' : 'Моделирование непрерывно ведется во времени от момента событий'}
                  </span>
                </div>
              </div>
            </div>
            )}

            {/* DEDICATED ACTIVE INSULIN (IOB <= 3 HOURS + RESIDUAL TAIL 60 MIN) OVERDOSE PROTECTION CARD */}
            {hasActiveBolus && activeBoluses.length > 0 ? (
              <div className={`${isLight ? 'bg-amber-50/80 border-amber-300 shadow-slate-200/50' : 'bg-gradient-to-br from-[#121f2d] to-[#091117] border-amber-500/40 shadow-amber-950/20'} border rounded-2xl p-3.5 space-y-2.5 shadow-lg`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <div className={`p-1.5 rounded-xl ${isLight ? 'bg-amber-100 text-amber-700 border-amber-300' : 'bg-amber-500/20 text-amber-400 border-amber-500/30'} border`}>
                      <ShieldAlert className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className={`text-xs font-extrabold ${isLight ? 'text-amber-900' : 'text-amber-300'} flex items-center gap-1.5`}>
                        <span>{isEn ? 'Overdose Protection: Active Bolus (IOB)' : 'Защита от передозировки: Активный болюс (IOB)'}</span>
                      </h4>
                      <p className={`text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isEn ? `Pause ${bolusOnsetMinutes} min + active phase up to ${bolusActivePhaseDisplay} (${bolusActivePhaseMinutes} min)` : `Пауза ${bolusOnsetMinutes} мин + активная фаза до ${bolusActivePhaseDisplay} (${bolusActivePhaseMinutes} мин)`}{bolusAccountingMode === 'tail_60m' ? (isEn ? ` + residual action ${bolusResidualDisplay}` : ` + остаточное действие ${bolusResidualDisplay}`) : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDeductActiveInsulin(!deductActiveInsulin)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition border cursor-pointer ${
                        deductActiveInsulin
                          ? (isLight ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200' : 'bg-amber-500/20 text-amber-300 border-amber-500/50 hover:bg-amber-500/30')
                          : (isLight ? 'bg-slate-100 text-slate-600 border-slate-300 hover:text-slate-900' : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200')
                      }`}
                      title={isEn ? "Enable or disable subtracting active insulin from calculation" : "Включить или отключить вычитание активного инсулина из расчета"}
                    >
                      {deductActiveInsulin ? (isEn ? 'Deduction: ON' : 'Вычитание: ВКЛ') : (isEn ? 'Deduction: OFF' : 'Вычитание: ВЫКЛ')}
                    </button>
                  </div>
                </div>

                {/* Bolus Accounting Mode Switcher: Strict Active Phase vs Active Phase + Residual Tail */}
                <div className={`flex items-center justify-between gap-2 p-2 rounded-xl text-xs border ${
                  isLight ? 'bg-white/80 border-amber-200 text-amber-950 shadow-xs' : 'bg-[#091117]/90 border-amber-500/30 text-amber-200 shadow-xs'
                }`}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="text-[11px] font-bold truncate">{isEn ? 'Duration tracking:' : 'Учет времени действия:'}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSetBolusAccountingMode('strict_3h')}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold transition border cursor-pointer ${
                        bolusAccountingMode === 'strict_3h'
                          ? (isLight ? 'bg-teal-600 text-white border-teal-700 shadow-xs' : 'bg-teal-500 text-slate-950 border-teal-400 shadow-xs')
                          : (isLight ? 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200' : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700')
                      }`}
                      title={isEn ? `Strictly ${bolusActivePhaseDisplay}: end tracking ${bolusActivePhaseDisplay} after injection (${bolusKineticsInfo.nameRu})` : `Строго ${bolusActivePhaseDisplay}: завершать учет через ${bolusActivePhaseDisplay} после укола (${bolusKineticsInfo.nameRu})`}
                    >
                      {isEn ? `Strict ${bolusActivePhaseDisplay}` : `Строго ${bolusActivePhaseDisplay}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetBolusAccountingMode('tail_60m')}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold transition border cursor-pointer ${
                        bolusAccountingMode === 'tail_60m'
                          ? (isLight ? 'bg-teal-600 text-white border-teal-700 shadow-xs' : 'bg-teal-500 text-slate-950 border-teal-400 shadow-xs')
                          : (isLight ? 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200' : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700')
                      }`}
                      title={isEn ? `${bolusKineticsInfo.nameRu}: ${bolusActivePhaseDisplay} active phase + residual action ${bolusResidualDisplay}` : `${bolusKineticsInfo.nameRu}: ${bolusActivePhaseDisplay} активная фаза + остаточное действие ${bolusResidualDisplay} без пика`}
                    >
                      {bolusActivePhaseDisplay} + {isEn ? `residual ${bolusResidualDisplay}` : `остаточное действие ${bolusResidualDisplay}`}
                    </button>
                  </div>
                </div>

                <p className={`text-[11px] ${isLight ? 'text-amber-900 bg-white/90 border-amber-200' : 'text-amber-200/90 bg-[#091117]/80 border-slate-800'} leading-relaxed p-2.5 rounded-xl border`}>
                  {activeBolusIOB > 0 ? (
                    <>
                      {isEn ? <>🛡️ Recent short insulin injection detected ({bolusKineticsInfo.nameRu}, <strong className={isLight ? 'text-amber-800 font-bold' : 'text-amber-300 font-bold'}>{activeBolusIOB} U</strong> still active). Main blood-sugar-lowering effect is limited to <strong>{bolusActivePhaseDisplay}</strong>{bolusAccountingMode === 'tail_60m' ? `, followed by ${bolusResidualDisplay} residual action` : ''}. Calculated dose adjusted to prevent hypoglycemia.</> : <>🛡️ Зафиксирован недавний укол короткого инсулина ({bolusKineticsInfo.nameRu}, в активной фазе работает еще <strong className={isLight ? 'text-amber-800 font-bold' : 'text-amber-300 font-bold'}>{activeBolusIOB} ед.</strong>). Основное сахароснижающее действие ограничено <strong>{bolusActivePhaseDisplay}</strong>{bolusAccountingMode === 'tail_60m' ? `, а последующие ${bolusResidualDisplay} переходят в остаточное действие без пика` : ''}. Расчетная доза скорректирована для защиты от гипогликемии.</>}
                    </>
                  ) : (
                    <>
                      {isEn ? <>ℹ️ Main action of previous bolus ({bolusKineticsInfo.nameRu}, {bolusActivePhaseDisplay}) completed. Dose calculation is clear.</> : <>ℹ️ Основное сахароснижающее действие предыдущего болюса ({bolusKineticsInfo.nameRu}, {bolusActivePhaseDisplay}) завершено. Препарат находится в фазе остаточного действия ({bolusResidualDisplay}) и выведения, поэтому расчет дозы на еду не блокируется и не занижается.</>}
                    </>
                  )}
                </p>

                {/* List of active bolus injections with calibrated decay meter */}
                <div className="space-y-2">
                  <div className={`text-[10px] font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'} uppercase tracking-wider`}>
                    {isEn ? 'Active Bolus Injections:' : 'Активные уколы болюса:'}
                  </div>
                  {activeBoluses.map((b, idx) => {
                    const timeStr = new Date(b.timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
                    const isTail = Boolean(b.isTailPhase);
                    const isLag = Boolean(b.isLagPhase);
                    const bTailRemaining = b.tailMinutesRemaining || 0;
                    const bMainRemaining = b.mainPhaseRemainingMinutes || 0;
                    const bTotalActiveMinutes = b.mainActiveDurationMinutes || 180;

                    return (
                      <div key={b.id || idx} className={`${isLight ? 'bg-white border-amber-200/90 shadow-xs' : 'bg-[#091117] border-amber-500/30'} p-3 rounded-2xl border space-y-2.5`}>
                        {/* Header: Insulin Name, Phase Badge and Injected Units */}
                        <div className={`flex items-center justify-between gap-2 pb-2 border-b ${isLight ? 'border-slate-100' : 'border-slate-800/80'}`}>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Syringe className={`w-4 h-4 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                            <span className={`text-xs font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                              {b.brand ? b.brand : 'Болюсный инсулин'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isLag ? (
                              <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${isLight ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}`}>
                                Разгон ({b.lagMinutesRemaining} мин)
                              </span>
                            ) : isTail ? (
                              <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${isLight ? 'bg-indigo-100 text-indigo-800 border border-indigo-300' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'}`}>
                                Остаточное действие 60 мин ({bTailRemaining} мин)
                              </span>
                            ) : (
                              <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${isLight ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'}`}>
                                Активная фаза (до 3 ч)
                              </span>
                            )}
                            <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black shrink-0 ${isLight ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}`}>
                              {b.originalUnits} ед.
                            </span>
                          </div>
                        </div>

                        {/* Structured Data Rows */}
                        <div className="space-y-1.5 text-xs">
                          {/* Row 1: Injection Time */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              Время укола:
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold ${isLight ? 'bg-slate-100 text-slate-800 border border-slate-200' : 'bg-slate-800 text-slate-200 border border-slate-700'}`}>
                                {timeStr}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${isLight ? 'bg-slate-100 text-slate-700 border border-slate-200' : 'bg-slate-800/60 text-slate-300 border border-slate-700/60'}`}>
                                {formatHoursMinutesRu(b.elapsedMinutes)} назад
                              </span>
                            </div>
                          </div>

                          {/* Row 2: Active IOB Remaining */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              Активно сейчас (IOB):
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                              isTail
                                ? isLight ? 'bg-indigo-50 text-indigo-900 border border-indigo-200' : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                                : isLight ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            }`}>
                              {isTail ? (
                                '0.0 ед. (основная фаза 3 ч завершена)'
                              ) : (
                                `${b.remainingUnits} ед. (${b.activePercent}%)`
                              )}
                            </span>
                          </div>

                          {/* Row 3: Remaining Action Duration */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                              Оставшееся время действия:
                            </span>
                            <div>
                              {isLag ? (
                                <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${isLight ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'} animate-pulse`}>
                                  Пауза разгона: еще {b.lagMinutesRemaining} мин (100% активно)
                                </span>
                                ) : isTail ? (
                                <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${isLight ? 'bg-indigo-100 text-indigo-900 border border-indigo-300' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'}`}>
                                  Остаточное действие {bolusResidualDisplay}: еще {bTailRemaining} мин (выведение без пика)
                                </span>
                              ) : (
                                <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${isLight ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'}`}>
                                  {formatHoursMinutesRu(bMainRemaining)} (до {bolusActivePhaseDisplay}){bolusAccountingMode === 'tail_60m' ? ` • затем остаточное действие ${bolusResidualDisplay}` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Visual Decay Bar with Active Milestone and optional Residual Tail */}
                        <div className="pt-1 space-y-1.5">
                          {bolusAccountingMode === 'tail_60m' ? (
                            /* Segmented view: Active Phase + Residual Tail */
                            <div className="space-y-1">
                              <div className={`w-full h-2.5 ${isLight ? 'bg-slate-200' : 'bg-slate-800'} rounded-full overflow-hidden flex gap-0.5 p-0.5 border ${isLight ? 'border-slate-300/80' : 'border-slate-700/60'}`}>
                                {/* Active Phase Segment */}
                                <div className="h-full rounded-l-full overflow-hidden flex-1 relative bg-slate-300/30 dark:bg-slate-900/40">
                                  <div
                                    className={`h-full rounded-l-full transition-all duration-300 ${
                                      isLag
                                        ? 'bg-amber-400'
                                        : 'bg-gradient-to-r from-amber-500 via-emerald-400 to-teal-400'
                                    }`}
                                    style={{
                                      width: `${isTail ? 0 : isLag ? 100 : Math.max(0, Math.min(100, (bMainRemaining / bTotalActiveMinutes) * 100))}%`
                                    }}
                                  />
                                </div>
                                {/* Residual Tail Segment */}
                                <div className="h-full rounded-r-full overflow-hidden w-[25%] relative bg-slate-300/30 dark:bg-slate-900/40" title={`Остаточное действие ${bolusResidualDisplay}`}>
                                  <div
                                    className="h-full rounded-r-full transition-all duration-300 bg-indigo-400"
                                    style={{
                                      width: `${isTail ? Math.max(0, Math.min(100, (bTailRemaining / Math.max(1, bolusResidualMinutes)) * 100)) : 0}%`
                                    }}
                                  />
                                </div>
                              </div>
                              {/* Scale Boundaries: 0 min on left, Active Cap, +остаточное действие */}
                              <div className="flex items-center justify-between text-[10px]">
                                <span className={`px-1.5 py-0.5 rounded-md font-mono font-medium ${isLight ? 'bg-slate-100 text-slate-700 border border-slate-200' : 'bg-slate-800 text-slate-300 border border-slate-700'}`}>
                                  0 мин (укол)
                                </span>
                                <span className={`px-1.5 py-0.5 rounded-md font-mono font-bold ${isLight ? 'bg-emerald-50 text-emerald-800 border border-emerald-300' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'}`}>
                                  {bolusActivePhaseDisplay} (активная фаза)
                                </span>
                                <span className={`px-1.5 py-0.5 rounded-md font-mono font-medium ${isLight ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'}`}>
                                  + остаточное действие {bolusResidualDisplay}
                                </span>
                              </div>
                            </div>
                          ) : (
                            /* Strict 3h meter (single continuous bar ending at 3h) */
                            <div className="space-y-1">
                              <div className={`w-full h-2.5 ${isLight ? 'bg-slate-200' : 'bg-slate-800'} rounded-full overflow-hidden flex p-0.5 border ${isLight ? 'border-slate-300/80' : 'border-slate-700/60'}`}>
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    isLag
                                      ? 'bg-amber-400'
                                      : 'bg-gradient-to-r from-amber-500 via-emerald-400 to-teal-400'
                                  }`}
                                  style={{
                                    width: `${isLag ? 100 : Math.max(0, Math.min(100, (bMainRemaining / bTotalActiveMinutes) * 100))}%`
                                  }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[10px]">
                                <span className={`px-1.5 py-0.5 rounded-md font-mono font-medium ${isLight ? 'bg-slate-100 text-slate-700 border border-slate-200' : 'bg-slate-800 text-slate-300 border border-slate-700'}`}>
                                  0 мин (укол)
                                </span>
                                <span className={`px-1.5 py-0.5 rounded-md font-mono font-bold ${isLight ? 'bg-emerald-50 text-emerald-800 border border-emerald-300' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'}`}>
                                  3 ч (полное завершение)
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Progress Status Detail */}
                          <div className="flex justify-center text-[10px]">
                            <span className={`w-full text-center px-2 py-1 rounded-lg font-semibold ${
                              isTail
                                ? isLight ? 'bg-indigo-50 text-indigo-900 border border-indigo-200' : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                                : isLight ? 'bg-amber-50 text-amber-900 border border-amber-200' : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            }`}>
                              {isLag
                                ? `Пауза на разгон (100% активно, еще ${b.lagMinutesRemaining} мин)`
                                : isTail
                                ? `Основное действие 3 ч завершено • Остаточное действие 60 мин (хвост еще ${bTailRemaining} мин, IOB 0.0 ед.)`
                                : `Прошло ${formatHoursMinutesRu(b.elapsedMinutes)} из 3 ч активного действия • Осталось ${formatHoursMinutesRu(bMainRemaining)}`}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className={`${isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-[#091117] border-slate-800/80 text-slate-300'} p-2.5 rounded-xl border flex items-center justify-between text-xs`}>
                <div className="flex items-center gap-2">
                  <ShieldCheck className={`w-4 h-4 ${isLight ? 'text-emerald-600' : 'text-emerald-400'} shrink-0`} />
                  <div>
                    <span className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>Защита от передозировки:</span>
                    <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'} ml-1`}>
                      Активный болюс (&le; 3 ч) = 0.0 ед.
                    </span>
                  </div>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'} border`}>
                  Чистый фон
                </span>
              </div>
            )}

            {/* Glucose Recency Card & Target mmol/L Correction status */}
            {isGlucoseFresh && latestGlucose ? (
              <div className={`${isLight ? 'bg-white border-emerald-300 shadow-xs' : 'bg-[#091117] border-emerald-500/40'} border p-3 rounded-2xl text-xs space-y-2.5`}>
                {/* Header: Title and Current Glucose Level */}
                <div className={`flex items-center justify-between gap-2 pb-2 border-b ${isLight ? 'border-slate-100' : 'border-slate-800/80'}`}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Clock className={`w-4 h-4 shrink-0 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                    <span className={`text-xs font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                      {isEn ? 'Fresh Glucose Reading' : 'Свежий замер сахара'}
                    </span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black shrink-0 ${isLight ? 'bg-emerald-100 text-emerald-950 border border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'}`}>
                    {latestGlucose.value} {isEn ? 'mmol/L' : 'ммоль/л'}
                  </span>
                </div>

                {/* Structured Data Rows */}
                <div className="space-y-1.5 text-xs">
                  {/* Row 1: Measurement Time & Recency */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {isEn ? 'Measurement time:' : 'Время замера:'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold ${isLight ? 'bg-slate-100 text-slate-800 border border-slate-200' : 'bg-slate-800 text-slate-200 border border-slate-700'}`}>
                        {new Date(latestGlucose.timestamp).toLocaleTimeString(isEn ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${isLight ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'}`}>
                        {glucoseAgeMinutes === null || glucoseAgeMinutes < 1 ? (isEn ? 'just now' : 'только что') : `${formatHoursMinutesRu(glucoseAgeMinutes)} ${isEn ? 'ago' : 'назад'}`}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${isLight ? 'bg-slate-100 text-slate-500 border border-slate-200' : 'bg-slate-800/60 text-slate-400 border border-slate-700/60'}`}>
                        ({isEn ? 'valid \u2264' : 'норма \u2264'} {formatHoursMinutesRu(maxAgeMinutes)})
                      </span>
                    </div>
                  </div>

                  {/* Row 2: Target & Gap */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {isEn ? 'Target glucose level:' : 'Целевой уровень сахара:'}
                    </span>
                    <button
                      type="button"
                      id="btn-goto-target-glucose-settings"
                      onClick={handleGoToTargetGlucoseSettings}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border shadow-xs active:scale-95 group ${
                        isLight
                          ? 'bg-teal-50 hover:bg-teal-100/90 text-teal-950 border-teal-300 hover:border-teal-400'
                          : 'bg-teal-500/15 hover:bg-teal-500/25 text-teal-200 border-teal-500/30 hover:border-teal-400/60'
                      }`}
                      title={isEn ? "Click to quickly change target glucose level in Profile Settings" : "Нажмите, чтобы быстро изменить целевой уровень сахара в Настройках профиля"}
                    >
                      <Sliders className="w-3 h-3 text-teal-500 group-hover:rotate-45 transition-transform shrink-0" />
                      <span>{targetGlucoseVal.toFixed(1)} {isEn ? 'mmol/L' : 'ммоль/л'}</span>
                      <ChevronRight className="w-3 h-3 opacity-60 group-hover:translate-x-0.5 transition-transform text-teal-500 shrink-0" />
                    </button>
                  </div>

                  {/* Row 3: Correction Action */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {isEn ? `Correction (ISF ${isf}, CR ${effectiveUK}):` : `Коррекция (ФЧИ ${isf}, УК ${effectiveUK}):`}
                    </span>
                    <div>
                      {isCorrectionRequired ? (
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${isLight ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}`}>
                          +{glucoseCorrectionUnits} {isEn ? 'U (high)' : 'ед. (завышен)'}
                        </span>
                      ) : isGlucoseBelowTarget ? (
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${isLight ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}`}>
                          +{neededHypoXE} {isEn ? 'BU' : 'ХЕ'} {isPortionEmpty ? (isEn ? '(need to add)' : '(нужно добавить)') : (isEn ? `(bolus ${glucoseCorrectionUnits} U)` : `(болюс ${glucoseCorrectionUnits} ед.)`)}
                        </span>
                      ) : (
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${isLight ? 'bg-emerald-100 text-emerald-950 border border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'}`}>
                          0 {isEn ? 'U (in target range)' : 'ед. (в целевой норме)'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom detailed explanation */}
                <div className={`p-2 rounded-xl text-[11px] leading-relaxed border ${isLight ? 'bg-emerald-50/70 border-emerald-200/80 text-emerald-900' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-200'}`}>
                  {isCorrectionRequired ? (
                    <>
                      {isEn ? <>High glucose ({latestGlucose.value} mmol/L) corrected to <strong className={isLight ? 'text-slate-900' : 'text-white'}>{targetGlucoseVal.toFixed(1)} mmol/L</strong>: ({latestGlucose.value} - {targetGlucoseVal.toFixed(1)}) / {isf} ISF = <strong className={isLight ? 'text-amber-800' : 'text-amber-300'}>+{glucoseCorrectionUnits} U short insulin</strong>.</> : <>Завышенный сахар ({latestGlucose.value} ммоль/л) скорректирован до <strong className={isLight ? 'text-slate-900' : 'text-white'}>{targetGlucoseVal.toFixed(1)} ммоль/л</strong>: ({latestGlucose.value} - {targetGlucoseVal.toFixed(1)}) / {isf} ФЧИ = <strong className={isLight ? 'text-amber-800' : 'text-amber-300'}>+{glucoseCorrectionUnits} ед. короткого инсулина</strong>.</>}
                    </>
                  ) : isGlucoseBelowTarget ? (
                    isPortionEmpty ? (
                      <>
                        {isEn ? <>Glucose below target ({latestGlucose.value} mmol/L &lt; {targetGlucoseVal.toFixed(1)} mmol/L, deficit <strong className="text-rose-600 dark:text-rose-400 font-bold">{deficitGlucose} mmol/L</strong>). Add <strong className={isLight ? 'text-amber-950 font-black' : 'text-amber-300 font-black'}>+{neededHypoXE} BU</strong> (~{neededHypoCarbsGrams}g fast carbs). No insulin needed (bolus <strong className={isLight ? 'text-emerald-900' : 'text-emerald-200'}>0 U</strong>).</> : <>Сахар ниже целевого ({latestGlucose.value} ммоль/л &lt; {targetGlucoseVal.toFixed(1)} ммоль/л, дефицит <strong className="text-rose-600 dark:text-rose-400 font-bold">{deficitGlucose} ммоль/л</strong>). Для достижения целевого показателя необходимо добавить <strong className={isLight ? 'text-amber-950 font-black' : 'text-amber-300 font-black'}>+{neededHypoXE} ХЕ</strong> (~{neededHypoCarbsGrams}г быстрых углеводов). Инсулин вводить не требуется (болюс <strong className={isLight ? 'text-emerald-900' : 'text-emerald-200'}>0 ед.</strong>).</>}
                      </>
                    ) : (
                      <>
                        {isEn ? <>Glucose below target ({latestGlucose.value} mmol/L &lt; {targetGlucoseVal.toFixed(1)} mmol/L, deficit <strong className="text-rose-600 dark:text-rose-400 font-bold">{deficitGlucose} mmol/L</strong>). Add <strong className={isLight ? 'text-amber-950 font-black' : 'text-amber-300 font-black'}>+{neededHypoXE} BU</strong> (~{neededHypoCarbsGrams}g carbs). Bolus dose reduced by <strong className={isLight ? 'text-emerald-900' : 'text-emerald-200'}>{Math.abs(glucoseCorrectionUnits)} U</strong>.</> : <>Сахар ниже целевого ({latestGlucose.value} ммоль/л &lt; {targetGlucoseVal.toFixed(1)} ммоль/л, дефицит <strong className="text-rose-600 dark:text-rose-400 font-bold">{deficitGlucose} ммоль/л</strong>). Чтобы компенсировать дефицит и выйти на цель {targetGlucoseVal.toFixed(1)} ммоль/л, требуется добавить <strong className={isLight ? 'text-amber-950 font-black' : 'text-amber-300 font-black'}>+{neededHypoXE} ХЕ</strong> (~{neededHypoCarbsGrams}г угл.), а доза болюса на еду снижена на <strong className={isLight ? 'text-emerald-900' : 'text-emerald-200'}>{Math.abs(glucoseCorrectionUnits)} ед.</strong> для защиты от гипогликемии.</>}
                      </>
                    )
                  ) : (
                    <>
                      {isEn ? <>Glucose in target range ({latestGlucose.value} mmol/L) — correction not required{isPortionEmpty ? ', bolus 0 U.' : ''}.</> : <>Сахар в целевом диапазоне ({latestGlucose.value} ммоль/л) — коррекция сахара не требуется{isPortionEmpty ? ', болюс 0 ед.' : ''}.</>}
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className={`${isLight ? 'bg-white border-amber-300 shadow-xs' : 'bg-[#091117] border-amber-500/40'} border p-3 rounded-2xl text-xs space-y-2.5`}>
                <div className={`flex items-center justify-between gap-2 pb-2 border-b ${isLight ? 'border-slate-100' : 'border-slate-800/80'}`}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Clock className={`w-4 h-4 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                    <span className={`text-xs font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                      {latestGlucose ? (isEn ? 'Glucose Reading Outdated' : 'Замер сахара устарел') : (isEn ? 'No Glucose Reading' : 'Замер сахара отсутствует')}
                    </span>
                  </div>
                  {latestGlucose && (
                    <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold shrink-0 ${isLight ? 'bg-amber-100 text-amber-950 border border-amber-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}`}>
                      {latestGlucose.value} {isEn ? 'mmol/L' : 'ммоль/л'}
                    </span>
                  )}
                </div>

                {/* Structured row for outdated state */}
                {latestGlucose && (
                  <div className="space-y-1.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {isEn ? 'Last reading:' : 'Последний замер:'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-bold ${isLight ? 'bg-slate-100 text-slate-800 border border-slate-200' : 'bg-slate-800 text-slate-200 border border-slate-700'}`}>
                          {new Date(latestGlucose.timestamp).toLocaleTimeString(isEn ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${isLight ? 'bg-amber-50 text-amber-900 border border-amber-200' : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'}`}>
                          {formatHoursMinutesRu(glucoseAgeMinutes || 0)} {isEn ? 'ago' : 'назад'}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${isLight ? 'bg-slate-100 text-slate-500 border border-slate-200' : 'bg-slate-800/60 text-slate-400 border border-slate-700/60'}`}>
                          ({isEn ? 'valid \u2264' : 'норма \u2264'} {formatHoursMinutesRu(maxAgeMinutes)})
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <p className={`text-[11px] ${isLight ? 'text-amber-900' : 'text-amber-200'} font-medium leading-relaxed`}>
                  {isEn ? `Correction to ${targetGlucoseVal.toFixed(1)} mmol/L applies only with a fresh reading (\u2264${formatHoursMinutesRu(maxAgeMinutes)}). Measure glucose and enter below:` : `Коррекция до ${targetGlucoseVal.toFixed(1)} ммоль/л применяется только при свежем замере (\u2264${formatHoursMinutesRu(maxAgeMinutes)}). Измерьте сахар глюкометром и введите ниже:`}
                </p>

                {/* Inline Quick Glucose Entry Form */}
                <form onSubmit={handleQuickAddGlucose} className="flex gap-1.5 pt-0.5">
                  <input
                    type="text"
                    value={quickGlucoseInput}
                    onChange={(e) => setQuickGlucoseInput(e.target.value)}
                    placeholder={isEn ? "Glucose, mmol/L (e.g. 8.5)" : "Сахар, ммоль/л (напр. 8.5)"}
                    className={`flex-1 px-2.5 py-1.5 ${isLight ? 'bg-white border-amber-300 text-slate-900 placeholder-slate-400 focus:border-amber-500' : 'bg-[#091117] border-amber-500/40 text-white placeholder-slate-400 focus:border-amber-400'} border rounded-xl text-xs font-medium focus:outline-none`}
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition shrink-0 active:scale-95 cursor-pointer"
                  >
                    {isEn ? 'Enter' : 'Ввести'}
                  </button>
                </form>
                {quickGlucoseMsg && (
                  <p className={`text-[11px] ${isLight ? 'text-emerald-700' : 'text-emerald-300'} font-bold`}>{quickGlucoseMsg}</p>
                )}
              </div>
            )}

            {/* Mode Switcher for Carbohydrate Ratio (УК) with Basal Background Integration */}
            <div className={`${isLight ? 'bg-slate-50/90 border-slate-200 shadow-sm' : 'bg-[#091117] border-slate-800 shadow-sm'} p-3.5 rounded-2xl border space-y-3`}>
              {/* Header with Title, Status, and Prominent Green Action Button */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-1 border-b border-slate-200/70 dark:border-slate-800/80">
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`p-1.5 rounded-xl ${isLight ? 'bg-sky-100 text-sky-700 border-sky-200' : 'bg-sky-500/20 text-sky-300 border-sky-500/30'} border shrink-0`}>
                    <Syringe className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className={`text-xs font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                      {isEn ? 'CR Calculation with Basal Background' : 'Расчет УК с учетом фона'}
                    </h4>
                    <p className={`text-[10px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn ? 'Insulin:' : 'Инсулин:'} {basalShortName}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <span className={`text-[11px] px-2 py-1 rounded-xl font-bold border flex items-center gap-1 ${
                    hasBasalIn24h
                      ? (isLight ? 'bg-sky-50 text-sky-800 border-sky-200' : 'bg-sky-500/15 text-sky-300 border-sky-500/30')
                      : (isLight ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-amber-500/15 text-amber-300 border-amber-500/30')
                  }`}>
                    {hasBasalIn24h ? (isEn ? `24h: ${totalBasal24h} U` : `24ч: ${totalBasal24h} ед.`) : (isEn ? `Basal: ${effectiveBasalUnits} U` : `База: ${effectiveBasalUnits} ед.`)}
                  </span>

                  <button
                    type="button"
                    onClick={() => setIsAddBasalModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/80 shadow-md shadow-emerald-600/30 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer ring-2 ring-emerald-500/20"
                    title={isEn ? "Record long-acting (basal) insulin injection" : "Зафиксировать укол продленного (базального) инсулина"}
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[3] text-white" />
                    <span>{isEn ? 'Add Basal' : 'Добавить базу'}</span>
                  </button>
                </div>
              </div>

              {/* Two Mode Switcher Buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUseBasalUK(true);
                    setInsulinBindToast(isEn ? `Bound Basal CR: ${calculatedBasalUK} U/BU (${selectedBasalBrand}, ${effectiveBasalUnits} U).` : `Привязан УК по фону: ${calculatedBasalUK} ед/ХЕ (${selectedBasalBrand}, ${effectiveBasalUnits} ед.). Выбор сохранен.`);
                    setTimeout(() => setInsulinBindToast(null), 4000);
                  }}
                  className={`px-2.5 py-2 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1.5 border cursor-pointer ${
                    useBasalUK
                      ? (isLight ? 'bg-sky-100 text-sky-950 border-sky-400 shadow-sm ring-1 ring-sky-300' : 'bg-sky-500/25 text-sky-100 border-sky-400 shadow-sm ring-1 ring-sky-500/40')
                      : (isLight ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100' : 'bg-slate-900/70 text-slate-300 border-slate-800 hover:text-white')
                  }`}
                  title={isEn ? `Switch to dynamic CR based on basal insulin ${selectedBasalBrand} (${effectiveBasalUnits} U)` : `Переключить на динамический УК с учетом фонового инсулина ${selectedBasalBrand} (${effectiveBasalUnits} ед.).`}
                >
                  <Syringe className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-sky-700' : 'text-sky-400'}`} />
                  <span className="truncate">{isEn ? 'By Basal:' : 'По фону:'} {calculatedBasalUK}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUseBasalUK(false);
                    setInsulinBindToast(isEn ? `Bound fixed CR: ${profile.carbohydrateRatio} U/BU (from profile settings).` : `Привязан фиксированный УК: ${profile.carbohydrateRatio} ед/ХЕ (из настроек профиля). Выбор сохранен.`);
                    setTimeout(() => setInsulinBindToast(null), 4000);
                  }}
                  className={`px-2.5 py-2 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1.5 border cursor-pointer ${
                    !useBasalUK
                      ? (isLight ? 'bg-emerald-100 text-emerald-950 border-emerald-400 shadow-sm ring-1 ring-emerald-300' : 'bg-emerald-500/25 text-emerald-100 border-emerald-400 shadow-sm ring-1 ring-emerald-500/40')
                      : (isLight ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100' : 'bg-slate-900/70 text-slate-300 border-slate-800 hover:text-white')
                  }`}
                  title={isEn ? `Switch to fixed carbohydrate ratio from profile (${profile.carbohydrateRatio} U/BU)` : `Переключить на стандартный фиксированный углеводный коэффициент из профиля (${profile.carbohydrateRatio} ед/ХЕ).`}
                >
                  <span className="truncate">{isEn ? 'From Profile' : 'Из профиля'} ({profile.carbohydrateRatio})</span>
                </button>
              </div>

              {/* Dynamic Basal Pharmacodynamics Explanation */}
              <div className={`text-[11px] ${isLight ? 'text-sky-900 border-slate-200 bg-sky-50/60' : 'text-sky-200 border-slate-800/80 bg-sky-950/20'} p-2 rounded-xl border leading-relaxed space-y-1`}>
                <div className="flex items-start gap-1.5">
                  <span className="shrink-0 text-sm">💡</span>
                  <div>
                    <span className="font-semibold">{isEn ? `Correction of ${bolusKineticsInfo.nameRu} by basal ${basalKineticsInfo.nameRu} (${effectiveBasalUnits} U): ` : `Коррекция ${bolusKineticsInfo.nameRu} по фону ${basalKineticsInfo.nameRu} (${effectiveBasalUnits} ед.): `}</span>
                    <span>
                      {useBasalUK 
                        ? (isEn ? `Active basal background continuously utilizes glucose, reducing required bolus dose by -${discountPercent}%: from ${profile.carbohydrateRatio} to ${calculatedBasalUK} U/BU.` : `Активный базальный фон непрерывно утилизирует глюкозу, снижая требуемую дозу болюса на -${discountPercent}%: с ${profile.carbohydrateRatio} до ${calculatedBasalUK} ед/ХЕ.`)
                        : (isEn ? `Fixed CR ${profile.carbohydrateRatio} U/BU selected without basal adjustment.` : `Выбран фиксированный коэффициент ${profile.carbohydrateRatio} ед/ХЕ без учета базального фона.`)
                      }
                    </span>
                  </div>
                </div>

                {isNphPeakActive && (
                  <div className={`mt-1.5 p-1.5 rounded-lg ${isLight ? 'bg-amber-100/90 text-amber-900 border border-amber-300' : 'bg-amber-950/50 text-amber-200 border border-amber-500/40'} flex items-center gap-1.5 font-bold`}>
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                    <span>{isEn ? '⚠️ Active NPH peak (4–8h post-injection): bolus dose further reduced by 8%!' : '⚠️ Активен пик действия НПХ (4–8ч после инъекции): доза болюса дополнительно снижена на 8%!'}</span>
                  </div>
                )}
              </div>

              {/* Insulin Binding Status Toast */}
              {insulinBindToast && (
                <div className="p-2 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-[11px] font-bold flex items-center gap-1.5 animate-fadeIn">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                  <span>{insulinBindToast}</span>
                </div>
              )}
            </div>

            {/* If no basal recorded in 24h, show quick-entry drawer */}
            {!hasBasalIn24h && (
              <div className={`${isLight ? 'bg-amber-50/90 border-amber-300 text-amber-950' : 'bg-amber-950/30 border-amber-500/40 text-amber-100'} border p-3 rounded-2xl text-xs space-y-2.5 shadow-sm`}>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 font-extrabold text-amber-600 dark:text-amber-400">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
                    <span>{isEn ? 'No long-acting insulin recorded in last 24h' : 'Длинный инсулин не фиксировался за 24ч'}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddBasalModalOpen(true)}
                    className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 border border-amber-500/30 transition flex items-center gap-1 cursor-pointer shrink-0"
                    title={isEn ? "Open detailed basal entry modal" : "Открыть подробное окно ввода базы"}
                  >
                    <span>{isEn ? 'Entry Modal' : 'Окно ввода'}</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>

                <p className={`text-[11px] ${isLight ? 'text-amber-900' : 'text-amber-200/90'} font-medium leading-relaxed`}>
                  {isEn ? `Profile daily basal (${effectiveBasalUnits} U) is used for CR calculation. Record a basal injection for accurate dynamic calculation:` : `Для расчета УК используется суточная база из профиля (${effectiveBasalUnits} ед.). Зафиксируйте укол базы для точного динамического расчета:`}
                </p>

                {/* Inline Quick Basal Entry Form */}
                <form onSubmit={handleQuickAddBasal} className="space-y-2.5 pt-1.5 border-t border-amber-500/20">
                  {/* Mode Switcher: "Сейчас" vs "На дату" */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1 p-0.5 rounded-xl border bg-slate-900/40 border-amber-500/30">
                      <button
                        type="button"
                        onClick={() => setQuickBasalTime('now')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer ${
                          quickBasalTime === 'now'
                            ? isLight
                              ? 'bg-amber-500 text-slate-950 shadow-xs'
                              : 'bg-amber-400 text-slate-950 shadow-xs'
                            : isLight
                              ? 'text-slate-700 hover:text-slate-900'
                              : 'text-slate-300 hover:text-white'
                        }`}
                        title={isEn ? "Record injection right now" : "Зафиксировать укол прямо сейчас"}
                      >
                        <span>⚡ {isEn ? 'Now' : 'Сейчас'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setQuickBasalTime('custom')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer ${
                          quickBasalTime === 'custom' || quickBasalTime === 'today_22' || quickBasalTime === 'yesterday_22' || quickBasalTime === 'today_08'
                            ? isLight
                              ? 'bg-amber-500 text-slate-950 shadow-xs'
                              : 'bg-amber-400 text-slate-950 shadow-xs'
                            : isLight
                              ? 'text-slate-700 hover:text-slate-900'
                              : 'text-slate-300 hover:text-white'
                        }`}
                        title={isEn ? "Select specific injection date and time" : "Выбрать конкретную дату и время укола"}
                      >
                        <Clock className="w-3 h-3" />
                        <span>📅 {isEn ? 'By Date' : 'На дату'}</span>
                      </button>
                    </div>

                    <span className={`text-[10px] font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      {quickBasalTime === 'now' ? (isEn ? 'Time: current' : 'Время: текущее') : (isEn ? 'Time: custom' : 'Время: выбор даты')}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <div className="relative flex-1 min-w-[70px]">
                        <input
                          type="number"
                          step="0.5"
                          min="1"
                          max="100"
                          value={quickBasalUnits}
                          onChange={(e) => setQuickBasalUnits(e.target.value)}
                          placeholder={isEn ? `Dose (${profile.dailyBasalUnits || 16})` : `Доза (${profile.dailyBasalUnits || 16})`}
                          className={`w-full pl-2.5 pr-7 py-1.5 ${
                            isLight 
                              ? 'bg-white border-amber-300 text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:ring-1 focus:ring-sky-500' 
                              : 'bg-[#091117] border-amber-500/50 text-white placeholder-slate-400 focus:border-sky-400 focus:ring-1 focus:ring-sky-400'
                          } border rounded-xl text-xs font-bold focus:outline-none`}
                        />
                        <span className="absolute right-2 top-1.5 text-[10px] font-semibold text-slate-400 pointer-events-none">{isEn ? 'U' : 'ЕД'}</span>
                      </div>

                      <select
                        value={quickBasalTime}
                        onChange={(e) => setQuickBasalTime(e.target.value as any)}
                        className={`px-2 py-1.5 shrink-0 max-w-[145px] ${
                          isLight ? 'bg-white border-amber-300 text-slate-800' : 'bg-[#091117] border-amber-500/50 text-slate-200'
                        } border rounded-xl text-[11px] font-semibold focus:outline-none truncate`}
                        title={isEn ? "Select record time" : "Выбор времени фиксации"}
                      >
                        <option value="now">⚡ {isEn ? 'Now' : 'Сейчас'}</option>
                        <option value="custom">📅 {isEn ? 'Choose date/time...' : 'Выбрать дату/время...'}</option>
                        <option value="today_22">🌙 {isEn ? 'Today 22:00' : 'Сегодня 22:00'}</option>
                        <option value="yesterday_22">⏮️ {isEn ? 'Yesterday 22:00' : 'Вчера 22:00'}</option>
                        <option value="today_08">☀️ {isEn ? 'Today 08:00' : 'Сегодня 08:00'}</option>
                      </select>
                    </div>

                    <button
                      type="submit"
                      className="px-3.5 py-1.5 bg-gradient-to-r from-sky-500 to-teal-500 hover:from-sky-400 hover:to-teal-400 text-slate-950 font-black text-xs rounded-xl shadow-md shadow-sky-500/20 active:scale-95 transition shrink-0 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Syringe className="w-3.5 h-3.5 transform rotate-90 shrink-0" />
                      <span>{isEn ? 'Enter Basal' : 'Ввести базу'}</span>
                    </button>
                  </div>

                  {/* Date & Time Picker when "На дату" / custom mode is active */}
                  {(quickBasalTime === 'custom' || quickBasalTime === 'today_22' || quickBasalTime === 'yesterday_22' || quickBasalTime === 'today_08') && (
                    <div className={`p-2 rounded-xl border space-y-2 animate-fadeIn ${
                      isLight ? 'bg-white border-amber-300' : 'bg-[#091117]/90 border-amber-500/40'
                    }`}>
                      <div className="flex items-center justify-between gap-1 flex-wrap">
                        <span className={`text-[10px] font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'} flex items-center gap-1`}>
                          <Clock className="w-3 h-3 text-amber-500" />
                          <span>{isEn ? 'Exact injection date and time:' : 'Точная дата и время инъекции:'}</span>
                        </span>
                        <input
                          type="datetime-local"
                          value={
                            quickBasalTime === 'today_22'
                              ? (() => {
                                  const d = new Date();
                                  const pad = (n: number) => String(n).padStart(2, '0');
                                  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T22:00`;
                                })()
                              : quickBasalTime === 'yesterday_22'
                              ? (() => {
                                  const d = new Date();
                                  d.setDate(d.getDate() - 1);
                                  const pad = (n: number) => String(n).padStart(2, '0');
                                  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T22:00`;
                                })()
                              : quickBasalTime === 'today_08'
                              ? (() => {
                                  const d = new Date();
                                  const pad = (n: number) => String(n).padStart(2, '0');
                                  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T08:00`;
                                })()
                              : quickBasalCustomDateTime
                          }
                          onChange={(e) => {
                            setQuickBasalCustomDateTime(e.target.value);
                            setQuickBasalTime('custom');
                          }}
                          className={`px-2 py-1 text-[11px] font-bold rounded-lg border ${
                            isLight
                              ? 'bg-slate-50 border-amber-300 text-slate-900 focus:border-amber-500'
                              : 'bg-[#111e28] border-amber-500/40 text-white focus:border-amber-400'
                          } outline-none`}
                        />
                      </div>

                      {/* Quick Presets Chips */}
                      <div className="flex items-center gap-1 flex-wrap pt-0.5">
                        <span className={`text-[9px] font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          {isEn ? 'Quick select:' : 'Быстрый выбор:'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const d = new Date();
                            d.setDate(d.getDate() - 1);
                            const pad = (n: number) => String(n).padStart(2, '0');
                            setQuickBasalCustomDateTime(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T22:00`);
                            setQuickBasalTime('yesterday_22');
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition cursor-pointer ${
                            quickBasalTime === 'yesterday_22'
                              ? (isLight ? 'bg-amber-100 text-amber-900 border-amber-400 font-bold' : 'bg-amber-500/30 text-amber-200 border-amber-500/60 font-bold')
                              : (isLight ? 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200' : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700')
                          }`}
                        >
                          {isEn ? 'Yesterday 22:00' : 'Вчера 22:00'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const d = new Date();
                            const pad = (n: number) => String(n).padStart(2, '0');
                            setQuickBasalCustomDateTime(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T22:00`);
                            setQuickBasalTime('today_22');
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition cursor-pointer ${
                            quickBasalTime === 'today_22'
                              ? (isLight ? 'bg-amber-100 text-amber-900 border-amber-400 font-bold' : 'bg-amber-500/30 text-amber-200 border-amber-500/60 font-bold')
                              : (isLight ? 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200' : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700')
                          }`}
                        >
                          {isEn ? 'Today 22:00' : 'Сегодня 22:00'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const d = new Date();
                            const pad = (n: number) => String(n).padStart(2, '0');
                            setQuickBasalCustomDateTime(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T08:00`);
                            setQuickBasalTime('today_08');
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition cursor-pointer ${
                            quickBasalTime === 'today_08'
                              ? (isLight ? 'bg-amber-100 text-amber-900 border-amber-400 font-bold' : 'bg-amber-500/30 text-amber-200 border-amber-500/60 font-bold')
                              : (isLight ? 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200' : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700')
                          }`}
                        >
                          {isEn ? 'Today 08:00' : 'Сегодня 08:00'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const d = new Date();
                            const pad = (n: number) => String(n).padStart(2, '0');
                            setQuickBasalCustomDateTime(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
                            setQuickBasalTime('now');
                          }}
                          className="px-1.5 py-0.5 rounded text-[10px] font-medium border border-teal-500/30 bg-teal-500/10 text-teal-400 hover:bg-teal-500/20 transition cursor-pointer"
                        >
                          {isEn ? 'Reset to now' : 'Сбросить на сейчас'}
                        </button>
                      </div>
                    </div>
                  )}

                  {quickBasalMsg && (
                    <div className="p-2 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-emerald-300 text-[11px] font-bold flex items-center gap-1.5 animate-fadeIn">
                      <Check className="w-3.5 h-3.5 shrink-0 stroke-[3]" />
                      <span>{quickBasalMsg}</span>
                    </div>
                  )}
                </form>
              </div>
            )}


            <p className={`text-[11px] ${isLight ? 'text-amber-800' : 'text-amber-300'} font-medium flex items-center gap-1 pt-1`}>
              <AlertCircle className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} /> {isEn ? 'Reference value only. Always consult your endocrinologist!' : 'Справочное значение. Расчет актуален только при согласовании с лечащим врачом!'}
            </p>
          </div>

          {/* AI Meal Assistant Chat */}
          <div className={`${isLight ? 'bg-white border-slate-200 shadow-slate-200/50' : 'bg-[#111e28] border-slate-800 shadow-xl'} border rounded-3xl p-5 space-y-3 relative overflow-hidden`}>
            {isFreePlan && (
              <div className={`absolute inset-0 ${isLight ? 'bg-white/95 text-slate-900 border-amber-300 shadow-xl' : 'bg-[#091117]/90 text-white border-amber-500/30'} backdrop-blur-sm z-10 flex flex-col items-center justify-center p-4 text-center space-y-2 border rounded-3xl`}>
                <div className={`p-3 ${isLight ? 'bg-amber-100 border-amber-300 text-amber-700' : 'bg-amber-500/20 border-amber-500/40 text-amber-400'} rounded-2xl border`}>
                  <Lock className="w-6 h-6" />
                </div>
                <div>
                  <h4 className={`font-extrabold text-sm ${isLight ? 'text-slate-900' : 'text-white'} flex items-center justify-center gap-1.5`}>
                    <span>{isEn ? 'AI Nutrition Assistant' : 'ИИ Помощник Питания'}</span>
                    <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/40'} border`}>
                      PRO / VIP
                    </span>
                  </h4>
                  <p className={`text-xs ${isLight ? 'text-slate-700 font-medium' : 'text-amber-200/90'} mt-1 max-w-xs leading-snug`}>
                    {isEn ? 'Personal AI nutrition advisor on portion composition and food reaction is available in PRO and VIP plans.' : 'Персональный ИИ-консультант по вопросам питания, составу порций и реакции на продукты доступен в тарифах PRO и VIP.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenSubscriptionModal}
                  className="mt-1 px-4 py-2 bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950 font-black rounded-xl text-xs hover:brightness-110 shadow-lg shadow-amber-500/20 active:scale-95 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>{isEn ? 'Unlock in PRO / VIP' : 'Разблокировать в PRO / VIP'}</span>
                </button>
              </div>
            )}

            <h3 className={`font-bold text-sm ${isLight ? 'text-slate-900' : 'text-slate-100'} flex items-center gap-2`}>
              <Bot className="w-4 h-4 text-teal-500" />
              <span>{isEn ? 'AI Nutrition Assistant' : 'ИИ Помощник Питания'}</span>
            </h3>
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {isEn ? 'Ask AI: "Can I eat a banana?", "Having dumplings for dinner", or "My glucose is 11 mmol/L".' : 'Спросите ИИ: "Можно ли мне банан?", "Хочу съесть пельмени" или "У меня сахар 11".'}
            </p>

            <div className="flex gap-2">
              <input
                type="text"
                value={advisorInput}
                onChange={(e) => setAdvisorInput(e.target.value)}
                disabled={isFreePlan}
                placeholder={isEn ? "Example: Can I eat pasta if my glucose is 8.5 mmol/L?" : "Например: Можно ли съесть пельмени, если у меня сахар 8.5?"}
                className={`flex-1 px-3 py-2 ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-teal-500' : 'bg-[#091117] border-slate-800 text-slate-200 focus:border-teal-500'} border rounded-xl text-xs focus:outline-none disabled:opacity-50`}
              />
              <button
                onClick={isFreePlan ? onOpenSubscriptionModal : handleAskAdvisor}
                disabled={isAdvisorLoading}
                className="p-2 bg-teal-500 text-slate-950 rounded-xl font-bold transition hover:brightness-110 active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {isFreePlan ? <Lock className="w-4 h-4 text-slate-950" /> : <Send className="w-4 h-4" />}
              </button>
            </div>

            {advisorResponse && (
              <div className={`${isLight ? 'bg-slate-50 border-slate-200 text-slate-800' : 'bg-[#091117] border-slate-800 text-slate-300'} border p-3 rounded-2xl text-xs whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto`}>
                {advisorResponse}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* AI Food Scanner Modal */}
      <AIFoodScannerModal
        isOpen={isScannerModalOpen}
        onClose={() => setIsScannerModalOpen(false)}
        onFoodAnalyzed={(log, newItems) => {
          onAddFoodLog(log);
          const finalItems = newItems && newItems.length > 0 ? newItems : log.items;
          if (finalItems && finalItems.length > 0) {
            setItems((prevItems) => {
              const uniqueNew = finalItems.map((item, idx) => ({
                ...item,
                id: item.id && !prevItems.some((p) => p.id === item.id)
                  ? item.id
                  : `scanner_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
                isEstimated: item.isEstimated ?? true,
              }));
              const combined = prevItems.length > 0 ? [...prevItems, ...uniqueNew] : uniqueNew;
              setFoodQuery('');
              window.requestAnimationFrame(adjustFoodQueryTextareaHeight);
              savePortionToStorage({
                items: combined,
                foodQuery: '',
                aiNote: log.aiAnalysis || 'Распознано ИИ по фото',
                source: 'ai_photo',
                skipNotify: true,
              });
              setDiarySyncToast(
                prevItems.length > 0
                  ? `Блюдо по фото (${uniqueNew.map((i) => i.name).join(', ')}) добавлено к порции! Всего: ${combined.length} поз.`
                  : `Блюдо по фото (${uniqueNew.map((i) => i.name).join(', ')}) успешно распознано!`
              );
              setTimeout(() => setDiarySyncToast(null), 4000);
              return combined;
            });
          }
          if (log.aiAnalysis) {
            setAiNote(log.aiAnalysis);
          }
        }}
        onApplyToCalculator={(analyzedItems, note) => {
          if (analyzedItems && analyzedItems.length > 0) {
            setItems((prevItems) => {
              const uniqueNew = analyzedItems.map((item, idx) => ({
                ...item,
                id: item.id && !prevItems.some((p) => p.id === item.id)
                  ? item.id
                  : `scanner_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
                isEstimated: item.isEstimated ?? true,
              }));
              const combined = prevItems.length > 0 ? [...prevItems, ...uniqueNew] : uniqueNew;
              setFoodQuery('');
              window.requestAnimationFrame(adjustFoodQueryTextareaHeight);
              savePortionToStorage({
                items: combined,
                foodQuery: '',
                aiNote: note || 'Распознано ИИ по фото',
                source: 'ai_photo',
                skipNotify: true,
              });
              setDiarySyncToast(
                prevItems.length > 0
                  ? `Блюдо по фото (${uniqueNew.map((i) => i.name).join(', ')}) добавлено к порции! Всего: ${combined.length} поз.`
                  : `Блюдо по фото (${uniqueNew.map((i) => i.name).join(', ')}) добавлено в калькулятор!`
              );
              setTimeout(() => setDiarySyncToast(null), 4000);
              return combined;
            });
          }
          if (note) {
            setAiNote(note);
          }
        }}
        profile={profile}
        subscription={subscription}
        plansConfig={plansConfig}
        onOpenSubscriptionModal={onOpenSubscriptionModal}
      />

      {/* Food Reference Database Modal (Sections 1-15, 25-27) */}
      <FoodReferenceModal
        isOpen={isReferenceModalOpen}
        onClose={() => setIsReferenceModalOpen(false)}
        onSelectProduct={(item) => {
          setCustomBolusDose(null);
          setIsEditingDoseDirectly(false);
          setItems((prev) => [...prev, item]);
        }}
      />

      {/* Food Label Scanner Modal (Sections 2, 18, 33) */}
      <FoodLabelScannerModal
        isOpen={isLabelScannerModalOpen}
        onClose={() => setIsLabelScannerModalOpen(false)}
        onApplyPortion={(item) => {
          setCustomBolusDose(null);
          setIsEditingDoseDirectly(false);
          setItems((prev) => [...prev, item]);
        }}
      />

      {/* Recipe and Composite Dish Calculator Modal (Sections 16, 17, 34) */}
      <RecipeCalculatorModal
        isOpen={isRecipeModalOpen}
        onClose={() => setIsRecipeModalOpen(false)}
        onApplyRecipePortion={(item) => {
          setCustomBolusDose(null);
          setIsEditingDoseDirectly(false);
          setItems((prev) => [...prev, item]);
        }}
      />

      {/* Add Custom Product Modal (Section 32) */}
      <AddCustomProductModal
        isOpen={isAddCustomProductModalOpen}
        onClose={() => setIsAddCustomProductModalOpen(false)}
        onAddPortionToMeal={(item) => {
          setCustomBolusDose(null);
          setIsEditingDoseDirectly(false);
          setItems((prev) => [...prev, item]);
        }}
      />

      {/* Add Basal Insulin Modal */}
      <AddBasalModal
        isOpen={isAddBasalModalOpen}
        onClose={() => setIsAddBasalModalOpen(false)}
        onAddInsulin={(log) => {
          if (log.brand) {
            setSelectedBasalBrand(log.brand);
            setInsulinBindToast(`Базальный фон привязан: ${log.brand} (${log.units} ед.)`);
            setTimeout(() => setInsulinBindToast(null), 4500);
          }
          onAddInsulin?.(log);
        }}
        profile={profile}
        initialUnits={profile.dailyBasalUnits || 16}
      />

      {/* Insulin Directory Modal (GRLS / WHO Database) */}
      <InsulinDirectoryModal
        isOpen={isInsulinDirectoryOpen}
        onClose={() => setIsInsulinDirectoryOpen(false)}
        language={language as 'ru' | 'en'}
        onSelectForProfile={(insulin: InsulinProduct, role: 'bolus' | 'basal') => {
          const name = insulin.tradeNameRu || insulin.tradeName;
          const substance = insulin.inn || insulin.innEn || '';
          const brandWithSubstance = substance ? `${name} (${substance})` : name;
          if (role === 'bolus') {
            setSelectedBolusBrand(brandWithSubstance);
            setInsulinBindToast(`Выбран болюс: ${brandWithSubstance}`);
          } else {
            setSelectedBasalBrand(brandWithSubstance);
            setInsulinBindToast(`Выбран базальный инсулин: ${brandWithSubstance}`);
          }
          setTimeout(() => setInsulinBindToast(null), 4500);
          setIsInsulinDirectoryOpen(false);
        }}
      />

      {/* Comprehensive Insulin Reference Guide & Pharmacokinetics Modal */}
      <InsulinReferenceModal
        isOpen={isInsulinReferenceModalOpen}
        onClose={() => setIsInsulinReferenceModalOpen(false)}
        onSelectBolusInsulin={(name) => {
          setSelectedBolusBrand(name);
          setInsulinBindToast(`Выбран болюсный инсулин: ${name}`);
          setTimeout(() => setInsulinBindToast(null), 4500);
        }}
        onSelectBasalInsulin={(name) => {
          setSelectedBasalBrand(name);
          setQuickBasalBrand(name);
          setInsulinBindToast(`Выбран базальный инсулин: ${name}`);
          setTimeout(() => setInsulinBindToast(null), 4500);
        }}
        currentBolusName={selectedBolusBrand || profile.bolusInsulinName}
        currentBasalName={selectedBasalBrand || profile.basalInsulinName}
      />

      {/* Full Zoomable and Movable Image Viewer Lightbox */}
      <ZoomableImageViewerModal
        isOpen={isEnlargedPhotoOpen}
        imageUrl={attachedPhoto}
        title={isEn ? 'Food Photo' : 'Фотография блюда'}
        onClose={() => setIsEnlargedPhotoOpen(false)}
      />

      {/* Interactive Predicted Blood Glucose Dynamics Modal */}
      <ErrorBoundary
        fallbackTitle="Не удалось открыть моделирование динамики"
        onReset={() => setIsGlucoseDynamicsModalOpen(false)}
      >
        <PredictedGlucoseDynamicsModal
          isOpen={isGlucoseDynamicsModalOpen}
          onClose={() => setIsGlucoseDynamicsModalOpen(false)}
          currentGlucose={latestGlucose?.value || 6.5}
          latestGlucoseTime={latestGlucose?.timestamp}
          calculatorMealTime={useCustomDateTime && entryDate && entryTime ? `${entryDate}T${entryTime}` : undefined}
          targetGlucose={targetGlucoseVal}
          targetMin={profile.targetGlucoseMin || 4.0}
          targetMax={profile.targetGlucoseMax || 7.8}
          totalXE={totalXE}
          effectiveUK={effectiveUK}
          baseProfileUK={userCarbohydrateRatio}
          calculatedBasalUK={calculatedBasalUK}
          useBasalUK={useBasalUK}
          isf={isf}
          recommendedBolus={totalRecommendedInsulin}
          mealBolus={mealInsulin}
          correctionBolus={glucoseCorrectionUnits}
          activeIOB={activeBolusIOB}
          bolusBrand={selectedBolusBrand}
          basalBrand={selectedBasalBrand}
          dailyBasalUnits={effectiveBasalUnits}
          glucoseReadings={glucoseReadings}
          foodLogs={foodLogs}
          insulinLogs={insulinLogs}
          calculatorItems={items}
          profile={profile}
          onUpdateProfile={onUpdateProfile}
          onOpenAddModal={onOpenAddModal}
          onAddGlucose={onAddGlucose}
          onAddFood={onAddFoodLog}
          onAddInsulin={onAddInsulin}
        />
      </ErrorBoundary>
    </div>
  );
};
