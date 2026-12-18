import React, { useState, useEffect, useRef, useMemo } from 'react';
import { GlucoseReading, FoodLog, InsulinLog, MealContext, UserProfile } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { calculateFoodDeterministic, calculateActiveBolusInsulin, calculateActiveBasalInsulin } from '../utils/deterministicMath';
import { formatHoursMinutesRu } from '../utils/formatFood';
import { animateFlyToDiary } from '../utils/flyToDiaryAnimation';
import { 
  GlucoseTimerState, 
  saveGlucoseTimerState, 
  requestNotificationPermission,
  loadPostprandialSettings,
  schedulePostprandialReminder,
} from '../utils/glucoseTimer';
import { 
  X, 
  Activity, 
  Utensils, 
  Syringe, 
  Sparkles,
  Check,
  Calendar,
  Clock,
  Layers,
  CheckSquare,
  Square,
  ShieldAlert,
  ShieldCheck,
  Hourglass,
  Bell,
  BookOpen,
  Droplets,
  MapPin,
  AlertTriangle,
  Mic,
  Bluetooth,
  Move,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Camera,
  Upload,
  Search,
  Scale,
  Plus,
  Trash2,
  Footprints,
  Sliders,
  Unlock,
  Lock,
  CheckCircle2,
  Settings,
} from 'lucide-react';
import { InsulinDirectoryModal } from '../modules/insulin/components/InsulinDirectoryModal';
import { InsulinProduct } from '../modules/insulin/types/insulin.types';
import { calculateVolumeMl, validateInsulinDose } from '../modules/insulin/validators/insulinValidator';
import { OFFICIAL_INSULIN_DATABASE } from '../modules/insulin/constants/insulinDatabase';
import { InsulinService } from '../modules/insulin/services/insulinService';
import { getAllFoodItems, FoodReferenceItem } from '../data/foodReferenceDatabase';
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
  setManualActivityLock,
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

interface AddEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddGlucose: (reading: Omit<GlucoseReading, 'id'>) => void;
  onAddFood: (food: Omit<FoodLog, 'id'>) => void;
  onAddInsulin: (insulin: Omit<InsulinLog, 'id'>) => void;
  profile: UserProfile;
  insulinLogs?: InsulinLog[];
  initialMealContext?: MealContext;
  initialTab?: 'all' | 'glucose' | 'bolus' | 'basal' | 'food' | 'activity';
  onOpenVoiceDiary?: () => void;
  onOpenBluetooth?: () => void;
  onOpenOCR?: () => void;
  onNavigateToSettings?: () => void;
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

const getYesterdayDateString = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getDayBeforeYesterdayDateString = () => {
  const d = new Date();
  d.setDate(d.getDate() - 2);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const LAST_INPUTS_KEY = 'dia_last_entry_inputs_v2';

export interface SelectedMealProduct {
  id: string;
  foodId?: string;
  name: string;
  category?: string;
  unit: string;
  weight: number;
  carbsPer100g: number;
  kcalPer100g: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  gi?: number;
}

interface SavedInputDefaults {
  glucoseVal?: string;
  mealContext?: MealContext;
  glucoseNotes?: string;
  bolusUnits?: string;
  bolusBrand?: string;
  basalUnits?: string;
  basalBrand?: string;
  foodText?: string;
  foodWeight?: string;
  selectedFoodProducts?: SelectedMealProduct[];
  calculatedXE?: number;
  calculatedCarbs?: number;
  calculatedCalories?: number;
}

const loadSavedInputs = (): SavedInputDefaults => {
  try {
    const saved = localStorage.getItem(LAST_INPUTS_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.error('Failed to load last inputs from localStorage', e);
  }
  return {};
};

export const AddEntryModal: React.FC<AddEntryModalProps> = ({
  isOpen,
  onClose,
  onAddGlucose,
  onAddFood,
  onAddInsulin,
  profile,
  insulinLogs = [],
  initialMealContext,
  initialTab,
  onOpenVoiceDiary,
  onOpenBluetooth,
  onOpenOCR,
  onNavigateToSettings,
}) => {
  const { t, language, formatTime, formatDate } = useTranslation();
  const isEn = language === 'en';
  const savedDefaults = loadSavedInputs();

  // Active Bolus (<= 3 hours + 15m onset) check for overdose safety warning
  const activeBolusInfo = calculateActiveBolusInsulin(insulinLogs, Date.now(), 3.0, 15);
  
  // Active Basal (23 hours + 60m onset) check
  const activeBasalInfo = calculateActiveBasalInsulin(insulinLogs, Date.now(), 23, 60);

  // Active Tab for filter focus: 'all' | 'glucose' | 'bolus' | 'basal' | 'food' | 'activity'
  const [activeTab, setActiveTab] = useState<'all' | 'glucose' | 'bolus' | 'basal' | 'food' | 'activity'>(initialTab || 'all');

  const modalTabsNavRef = useRef<HTMLDivElement>(null);

  const centerActiveTab = (behavior: ScrollBehavior = 'smooth') => {
    const el = modalTabsNavRef.current;
    if (!el) return;
    const activeEl = el.querySelector('[data-tab-active="true"]') as HTMLElement | null;
    if (activeEl) {
      const containerWidth = el.clientWidth;
      const tabLeft = activeEl.offsetLeft;
      const tabWidth = activeEl.offsetWidth;
      const targetLeft = tabLeft - containerWidth / 2 + tabWidth / 2;
      el.scrollTo({
        left: Math.max(0, targetLeft),
        behavior,
      });
    }
  };

  useEffect(() => {
    centerActiveTab('smooth');
    const timer1 = setTimeout(() => centerActiveTab('smooth'), 50);
    const timer2 = setTimeout(() => centerActiveTab('smooth'), 200);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [activeTab]);

  // Included toggles for simultaneous saving
  const [includeGlucose, setIncludeGlucose] = useState<boolean>(true);
  const [includeBolus, setIncludeBolus] = useState<boolean>(true);
  const [includeBasal, setIncludeBasal] = useState<boolean>(false);
  const [includeFood, setIncludeFood] = useState<boolean>(false);

  // Glucose check reminder timer state
  const [autoSetTimer2h, setAutoSetTimer2h] = useState<boolean>(() => {
    const s = loadPostprandialSettings();
    return s.enabled && s.autoScheduleOnMealSave;
  });
  const [timerDurationMinutes, setTimerDurationMinutes] = useState<number>(() => {
    return loadPostprandialSettings().durationMinutes || 120;
  });

  // Date and Time state for independent selection
  const [useCustomDateTime, setUseCustomDateTime] = useState<boolean>(false);
  const [entryDate, setEntryDate] = useState<string>(getTodayDateString());
  const [entryTime, setEntryTime] = useState<string>(getCurrentTimeString());

  // Glucose state
  const [glucoseVal, setGlucoseVal] = useState<string>(savedDefaults.glucoseVal || '6.5');
  const [mealContext, setMealContext] = useState<MealContext>(initialMealContext || savedDefaults.mealContext || 'before_meal');
  const [glucoseNotes, setGlucoseNotes] = useState<string>(savedDefaults.glucoseNotes || '');

  // Reset when initial props change
  useEffect(() => {
    if (initialMealContext) {
      setMealContext(initialMealContext);
    }
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialMealContext, initialTab, isOpen]);

  // Short-acting Insulin (Болюс) state
  const getActiveBolusInfo = () => {
    try {
      const userProfiles = InsulinService.getUserProfiles();
      const bolusProf = userProfiles.find((p) => p.role === 'bolus' && p.isActive !== false);
      if (bolusProf) {
        const prod = OFFICIAL_INSULIN_DATABASE.find(
          (p) => p.id === bolusProf.insulinProductId || p.tradeName.toLowerCase() === bolusProf.tradeName.toLowerCase()
        );
        return {
          brand: bolusProf.tradeName,
          concentration: bolusProf.concentration || 'U-100',
          product: prod || OFFICIAL_INSULIN_DATABASE[0],
        };
      }
    } catch {}
    if (profile.bolusInsulinName) {
      const prod = OFFICIAL_INSULIN_DATABASE.find(
        (p) => p.tradeName.toLowerCase() === profile.bolusInsulinName?.toLowerCase()
      );
      return {
        brand: profile.bolusInsulinName,
        concentration: 'U-100',
        product: prod || OFFICIAL_INSULIN_DATABASE[0],
      };
    }
    return {
      brand: 'НовоРапид',
      concentration: 'U-100',
      product: OFFICIAL_INSULIN_DATABASE[0],
    };
  };

  const getActiveBasalInfo = () => {
    try {
      const userProfiles = InsulinService.getUserProfiles();
      const basalProf = userProfiles.find((p) => p.role === 'basal' && p.isActive !== false);
      if (basalProf) {
        const prod = OFFICIAL_INSULIN_DATABASE.find(
          (p) => p.id === basalProf.insulinProductId || p.tradeName.toLowerCase() === basalProf.tradeName.toLowerCase()
        );
        return {
          brand: basalProf.tradeName,
          concentration: basalProf.concentration || 'U-100',
          product: prod || OFFICIAL_INSULIN_DATABASE[3],
        };
      }
    } catch {}
    if (profile.basalInsulinName) {
      const prod = OFFICIAL_INSULIN_DATABASE.find(
        (p) => p.tradeName.toLowerCase() === profile.basalInsulinName?.toLowerCase()
      );
      return {
        brand: profile.basalInsulinName,
        concentration: 'U-100',
        product: prod || OFFICIAL_INSULIN_DATABASE[3],
      };
    }
    return {
      brand: 'Лантус',
      concentration: 'U-100',
      product: OFFICIAL_INSULIN_DATABASE[3],
    };
  };

  const initialBolus = getActiveBolusInfo();
  const initialBasal = getActiveBasalInfo();

  const [bolusUnits, setBolusUnits] = useState<string>(savedDefaults.bolusUnits || '3.0');
  const [bolusBrand, setBolusBrand] = useState<string>(initialBolus.brand);
  const [bolusConcentration, setBolusConcentration] = useState<string>(initialBolus.concentration);
  const [bolusInjectionSite, setBolusInjectionSite] = useState<string>('Живот (околопупочная зона)');
  const [selectedBolusProduct, setSelectedBolusProduct] = useState<InsulinProduct | undefined>(initialBolus.product);

  // Long-acting Insulin (Базальный) state
  const [basalUnits, setBasalUnits] = useState<string>(savedDefaults.basalUnits || '14.0');
  const [basalBrand, setBasalBrand] = useState<string>(initialBasal.brand);
  const [basalConcentration, setBasalConcentration] = useState<string>(initialBasal.concentration);
  const [basalInjectionSite, setBasalInjectionSite] = useState<string>('Бедро (переднебоковая)');
  const [selectedBasalProduct, setSelectedBasalProduct] = useState<InsulinProduct | undefined>(initialBasal.product);

  // Sync active insulins when modal opens or when profile/events change
  useEffect(() => {
    if (isOpen) {
      const bolus = getActiveBolusInfo();
      setBolusBrand(bolus.brand);
      setBolusConcentration(bolus.concentration);
      setSelectedBolusProduct(bolus.product);

      const basal = getActiveBasalInfo();
      setBasalBrand(basal.brand);
      setBasalConcentration(basal.concentration);
      setSelectedBasalProduct(basal.product);
    }

    const handleProfileChange = (e: Event) => {
      const custom = e as CustomEvent;
      if (custom.detail?.profile) {
        const p = custom.detail.profile;
        if (p.role === 'bolus') {
          setBolusBrand(p.tradeName);
          setBolusConcentration(p.concentration || 'U-100');
          const prod = OFFICIAL_INSULIN_DATABASE.find(
            (item) => item.id === p.insulinProductId || item.tradeName.toLowerCase() === p.tradeName.toLowerCase()
          );
          if (prod) setSelectedBolusProduct(prod);
        } else if (p.role === 'basal') {
          setBasalBrand(p.tradeName);
          setBasalConcentration(p.concentration || 'U-100');
          const prod = OFFICIAL_INSULIN_DATABASE.find(
            (item) => item.id === p.insulinProductId || item.tradeName.toLowerCase() === p.tradeName.toLowerCase()
          );
          if (prod) setSelectedBasalProduct(prod);
        }
      }
    };

    window.addEventListener('diaba_insulin_profile_changed', handleProfileChange);
    return () => {
      window.removeEventListener('diaba_insulin_profile_changed', handleProfileChange);
    };
  }, [isOpen, profile.bolusInsulinName, profile.basalInsulinName]);

  // Directory Modal state
  const [isInsulinDirectoryOpen, setIsInsulinDirectoryOpen] = useState<boolean>(false);
  const [directoryRole, setDirectoryRole] = useState<'bolus' | 'basal'>('bolus');

  // Food state: multi-product meal builder
  const [selectedFoodProducts, setSelectedFoodProducts] = useState<SelectedMealProduct[]>(() => {
    if (savedDefaults.selectedFoodProducts && savedDefaults.selectedFoodProducts.length > 0) {
      return savedDefaults.selectedFoodProducts;
    }
    return [
      {
        id: 'initial-item-1',
        name: language === 'ru' ? 'Гречневая каша (вареная)' : 'Cooked buckwheat',
        category: 'Крупы и каши',
        unit: 'г',
        weight: 150,
        carbsPer100g: 25.5,
        kcalPer100g: 132,
        proteinPer100g: 4.5,
        fatPer100g: 1.3,
      },
    ];
  });
  const [foodSearchInput, setFoodSearchInput] = useState<string>('');
  const [calculatedXE, setCalculatedXE] = useState<number>(savedDefaults.calculatedXE ?? 3.1);
  const [calculatedCarbs, setCalculatedCarbs] = useState<number>(savedDefaults.calculatedCarbs ?? 38);
  const [calculatedCalories, setCalculatedCalories] = useState<number>(savedDefaults.calculatedCalories ?? 320);

  // Food Autocomplete Dropdown State from Database (opens on typing 3+ letters)
  const [isFoodDropdownDismissed, setIsFoodDropdownDismissed] = useState<boolean>(true);
  const [activeDropdownIndex, setActiveDropdownIndex] = useState<number>(-1);
  const foodSearchContainerRef = useRef<HTMLDivElement>(null);

  // Close food dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        foodSearchContainerRef.current &&
        !foodSearchContainerRef.current.contains(e.target as Node)
      ) {
        setIsFoodDropdownDismissed(true);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // When modal opens, start with dropdown dismissed
  useEffect(() => {
    if (isOpen) {
      setIsFoodDropdownDismissed(true);
      setActiveDropdownIndex(-1);
    }
  }, [isOpen]);

  // All foods from reference database and user custom foods
  const allFoodDatabaseItems = useMemo(() => {
    try {
      return getAllFoodItems();
    } catch {
      return [];
    }
  }, []);

  // Filter matching food items when search input has 2 or more letters
  const matchingFoodItems = useMemo(() => {
    const q = foodSearchInput.trim().toLowerCase();
    if (q.length < 2) return [];

    const matches = allFoodDatabaseItems.filter((item) => {
      const nameL = item.name.toLowerCase();
      const aliasMatch = item.aliases?.some((a) => a.toLowerCase().includes(q));
      return nameL.includes(q) || Boolean(aliasMatch);
    });

    matches.sort((a, b) => {
      const aName = a.name.toLowerCase();
      const bName = b.name.toLowerCase();
      const aStarts = aName.startsWith(q);
      const bStarts = bName.startsWith(q);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;
      return aName.localeCompare(bName, 'ru');
    });

    return matches.slice(0, 15);
  }, [allFoodDatabaseItems, foodSearchInput]);

  const showFoodDropdown = !isFoodDropdownDismissed && foodSearchInput.trim().length >= 2;

  // Recalculate totals from all selected products
  const recalculateTotalsFromProducts = (products: SelectedMealProduct[]) => {
    const xeFactor = profile.carbsPerXE || 12;
    let totalCarbs = 0;
    let totalCalories = 0;

    for (const p of products) {
      const w = p.weight > 0 ? p.weight : 0;
      const carbs = (p.carbsPer100g * w) / 100;
      const kcal = (p.kcalPer100g * w) / 100;
      totalCarbs += carbs;
      totalCalories += kcal;
    }

    const roundedCarbs = parseFloat(totalCarbs.toFixed(1));
    const totalXE = parseFloat((roundedCarbs / xeFactor).toFixed(1));
    const roundedCalories = Math.round(totalCalories);

    setCalculatedCarbs(roundedCarbs);
    setCalculatedXE(totalXE);
    setCalculatedCalories(roundedCalories);
  };

  // Handle selecting a product from dropdown
  const handleSelectFoodItem = (item: FoodReferenceItem) => {
    const defaultW = item.default_portion_g && item.default_portion_g > 0 ? item.default_portion_g : 100;
    const newProduct: SelectedMealProduct = {
      id: `${item.id || item.name}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      foodId: item.id,
      name: item.name,
      category: item.category,
      unit: item.unit || 'г',
      weight: defaultW,
      carbsPer100g: item.carbs_per_100g || 0,
      kcalPer100g: item.kcal_per_100g || 0,
      proteinPer100g: item.protein_per_100g || 0,
      fatPer100g: item.fat_per_100g || 0,
      gi: item.gi,
    };

    const updated = [...selectedFoodProducts, newProduct];
    setSelectedFoodProducts(updated);
    setFoodSearchInput('');
    setIsFoodDropdownDismissed(true);
    setActiveDropdownIndex(-1);
    recalculateTotalsFromProducts(updated);
  };

  // Handle adding custom typed product
  const handleAddCustomProductFromInput = () => {
    const q = foodSearchInput.trim();
    if (!q) return;

    const det = calculateFoodDeterministic(q);
    const firstItem = det.items?.[0];
    const carbsPer100g = firstItem && firstItem.weightGrams > 0 
      ? parseFloat(((firstItem.carbs * 100) / firstItem.weightGrams).toFixed(1))
      : 15;
    const kcalPer100g = firstItem && firstItem.weightGrams > 0
      ? Math.round((firstItem.calories * 100) / firstItem.weightGrams)
      : 80;

    const newProduct: SelectedMealProduct = {
      id: `custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: q,
      unit: 'г',
      weight: firstItem?.weightGrams || 100,
      carbsPer100g,
      kcalPer100g,
    };

    const updated = [...selectedFoodProducts, newProduct];
    setSelectedFoodProducts(updated);
    setFoodSearchInput('');
    setIsFoodDropdownDismissed(true);
    setActiveDropdownIndex(-1);
    recalculateTotalsFromProducts(updated);
  };

  // Handle updating individual product weight
  const handleUpdateItemWeight = (id: string, newWeight: number) => {
    const safeWeight = Math.max(0, Math.min(3000, Math.round(newWeight)));
    const updated = selectedFoodProducts.map((p) => {
      if (p.id === id) {
        return { ...p, weight: safeWeight };
      }
      return p;
    });
    setSelectedFoodProducts(updated);
    recalculateTotalsFromProducts(updated);
  };

  // Handle removing individual product
  const handleRemoveProduct = (id: string) => {
    const updated = selectedFoodProducts.filter((p) => p.id !== id);
    setSelectedFoodProducts(updated);
    if (updated.length > 0) {
      recalculateTotalsFromProducts(updated);
    } else {
      setCalculatedXE(0);
      setCalculatedCarbs(0);
      setCalculatedCalories(0);
    }
  };

  // Clear all products
  const handleClearAllProducts = () => {
    setSelectedFoodProducts([]);
    setCalculatedXE(0);
    setCalculatedCarbs(0);
    setCalculatedCalories(0);
  };

  const handleSearchInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showFoodDropdown || matchingFoodItems.length === 0) {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddCustomProductFromInput();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveDropdownIndex((prev) => (prev < matchingFoodItems.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveDropdownIndex((prev) => (prev > 0 ? prev - 1 : matchingFoodItems.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeDropdownIndex >= 0 && activeDropdownIndex < matchingFoodItems.length) {
        handleSelectFoodItem(matchingFoodItems[activeDropdownIndex]);
      } else if (matchingFoodItems.length > 0) {
        handleSelectFoodItem(matchingFoodItems[0]);
      } else {
        handleAddCustomProductFromInput();
      }
    } else if (e.key === 'Escape') {
      setIsFoodDropdownDismissed(true);
    }
  };

  // Draggable / Pannable Modal state & Zoom scale
  const [modalPos, setModalPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isModalDragging, setIsModalDragging] = useState<boolean>(false);
  const [modalScale, setModalScale] = useState<number>(1);
  const modalDragRef = useRef<{ startX: number; startY: number; initX: number; initY: number }>({
    startX: 0,
    startY: 0,
    initX: 0,
    initY: 0,
  });


  // Reset modal position and zoom scale whenever modal is opened
  useEffect(() => {
    if (isOpen) {
      setModalPos({ x: 0, y: 0 });
      setIsModalDragging(false);
      setModalScale(1);
    }
  }, [isOpen]);

  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) return;
    if ((e.target as HTMLElement).closest('button, input, textarea, a, select')) return;
    if (e.button !== 0) return;
    e.preventDefault();
    setIsModalDragging(true);
    modalDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initX: modalPos.x,
      initY: modalPos.y,
    };
  };

  const handleHeaderTouchStart = (e: React.TouchEvent) => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) return;
    if ((e.target as HTMLElement).closest('button, input, textarea, a, select')) return;
    if (e.touches.length !== 1) return;
    setIsModalDragging(true);
    const t = e.touches[0];
    modalDragRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      initX: modalPos.x,
      initY: modalPos.y,
    };
  };

  useEffect(() => {
    if (!isModalDragging) return;
    const handleMove = (e: MouseEvent) => {
      const dx = e.clientX - modalDragRef.current.startX;
      const dy = e.clientY - modalDragRef.current.startY;
      setModalPos({
        x: modalDragRef.current.initX + dx,
        y: modalDragRef.current.initY + dy,
      });
    };
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - modalDragRef.current.startX;
      const dy = t.clientY - modalDragRef.current.startY;
      setModalPos({
        x: modalDragRef.current.initX + dx,
        y: modalDragRef.current.initY + dy,
      });
    };
    const handleEnd = () => setIsModalDragging(false);

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleEnd);
    window.addEventListener('touchcancel', handleEnd);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
      window.removeEventListener('touchcancel', handleEnd);
    };
  }, [isModalDragging]);

  // Google Fit & Accelerometer Motion Activity Recognition state inside AddEntryModal (+)
  const [motionSettings, setMotionSettings] = useState<MotionActivitySettings>(() => getMotionActivitySettings());
  const [motionState, setMotionState] = useState<MotionDetectionState>(() => getMotionDetectionState());
  const [isActivityAdjustmentApplied, setIsActivityAdjustmentApplied] = useState<boolean>(false);
  const [isActivityAdjustmentDismissed, setIsActivityAdjustmentDismissed] = useState<boolean>(false);
  const [baseBolusBeforeDiscount, setBaseBolusBeforeDiscount] = useState<number | null>(null);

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

  const effectiveUK =
    typeof profile?.carbohydrateRatio === 'number' && !isNaN(profile.carbohydrateRatio) && profile.carbohydrateRatio > 0
      ? profile.carbohydrateRatio
      : typeof profile?.icr === 'number' && !isNaN(profile.icr) && profile.icr > 0
      ? profile.icr
      : 1.2;
  const isf =
    typeof profile.insulinSensitivity === 'number' && profile.insulinSensitivity > 0
      ? profile.insulinSensitivity
      : 2.5;
  const currentBolusNum = parseFloat(bolusUnits.replace(',', '.')) || 0;
  const grossInsulinForMotion = baseBolusBeforeDiscount !== null ? baseBolusBeforeDiscount : currentBolusNum;

  const isMotionActive =
    motionState.currentActivity === 'walking' ||
    motionState.currentActivity === 'cycling' ||
    motionState.currentActivity === 'running';

  const motionAdjustment = useMemo(() => {
    return calculateActivityDoseAdjustment({
      baseDose: grossInsulinForMotion > 0 ? grossInsulinForMotion : Math.max(0, parseFloat((calculatedXE * effectiveUK).toFixed(1))),
      totalXE: calculatedXE,
      activity: motionState.currentActivity,
      settings: motionSettings,
    });
  }, [grossInsulinForMotion, calculatedXE, effectiveUK, motionState.currentActivity, motionSettings]);

  const shouldApplyActivityDiscount = Boolean(
    motionSettings.enabled &&
      isMotionActive &&
      !isActivityAdjustmentDismissed &&
      (motionSettings.autoApplyInCalculator || isActivityAdjustmentApplied || motionState.isManualLocked)
  );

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
      baseDose: grossInsulinForMotion,
      totalXE: calculatedXE,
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
    if (baseBolusBeforeDiscount !== null) {
      setBolusUnits(String(baseBolusBeforeDiscount));
      setBaseBolusBeforeDiscount(null);
    }
    setIsActivityAdjustmentApplied(false);
    setIsActivityAdjustmentDismissed(false);
  };

  const handleCycleMotionSensitivity = () => {
    const current = motionSettings.sensitivity || 'normal';
    const next: MotionSensitivityLevel = current === 'normal' ? 'low' : current === 'low' ? 'high' : 'normal';
    const updated = saveMotionActivitySettings({ sensitivity: next });
    setMotionSettings(updated);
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
  };

  const handleApplyActivityDiscount = () => {
    const baseVal = baseBolusBeforeDiscount !== null ? baseBolusBeforeDiscount : currentBolusNum;
    if (baseVal > 0 && motionAdjustment.discountUnits > 0) {
      setBaseBolusBeforeDiscount(baseVal);
      const discounted = Math.max(0, parseFloat((baseVal - motionAdjustment.discountUnits).toFixed(1)));
      setBolusUnits(String(discounted));
    }
    setIsActivityAdjustmentApplied(true);
    setIsActivityAdjustmentDismissed(false);
  };

  const handleDismissActivityDiscount = () => {
    if (baseBolusBeforeDiscount !== null) {
      setBolusUnits(String(baseBolusBeforeDiscount));
      setBaseBolusBeforeDiscount(null);
    }
    setIsActivityAdjustmentApplied(false);
    setIsActivityAdjustmentDismissed(true);
  };

  const handleAddActivityHypoCarbs = (extraXE: number) => {
    if (extraXE <= 0) return;
    const xeFactor = profile.carbsPerXE || 12;
    const carbsGrams = Math.round(extraXE * xeFactor);
    const newProduct: SelectedMealProduct = {
      id: `hypo-shield-${Date.now()}`,
      name: isEn ? `⚡ Fast carbs (activity shield +${extraXE} BU)` : `⚡ Быстрые углеводы (защита на спорт +${extraXE} ХЕ)`,
      category: isEn ? 'Hypo Protection' : 'Защита от гипо',
      unit: 'г',
      weight: carbsGrams,
      carbsPer100g: 100,
      kcalPer100g: 400,
    };
    const updated = [...selectedFoodProducts, newProduct];
    setSelectedFoodProducts(updated);
    setIncludeFood(true);
    recalculateTotalsFromProducts(updated);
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

  const handleOpenMotionSettings = () => {
    onClose();
    if (onNavigateToSettings) {
      onNavigateToSettings();
    } else {
      window.dispatchEvent(new CustomEvent('diaba:navigate-tab', { detail: 'settings' }));
    }
  };

  if (!isOpen) return null;

  const getEntryTimestamp = () => {
    if (!useCustomDateTime) {
      return new Date().toISOString();
    }
    try {
      const [year, month, day] = entryDate.split('-').map(Number);
      const [hours, minutes] = entryTime.split(':').map(Number);
      const date = new Date(year, month - 1, day, hours, minutes, 0);
      return date.toISOString();
    } catch {
      return new Date().toISOString();
    }
  };

  const handleSaveSensorActivityToDiary = (e: React.MouseEvent<HTMLButtonElement>) => {
    const summary = completedSensorActivity || buildCompletedActivitySummary(
      motionSettings.selectedActivityMode === 'cycling' || motionSettings.selectedActivityMode === 'running'
        ? motionSettings.selectedActivityMode
        : 'walking',
      Math.max(15, motionState.activeMinutesLast60m || 30)
    );

    const nowDate = new Date();
    const dateIso = useCustomDateTime && entryDate ? entryDate : getLocalDateIso(nowDate);
    const timeStr = useCustomDateTime && entryTime
      ? entryTime
      : `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;

    const tsInfo = buildSessionTimestampMs(dateIso, timeStr);
    const newSession: PhysicalActivitySession = {
      id: `gfit_sensor_${Date.now()}`,
      name: isEn
        ? `${summary.labelEn} (Google Fit, ${summary.durationMinutes} min)`
        : `${summary.labelRu} (Google Fit, ${summary.durationMinutes} мин)`,
      type: summary.activityType === 'running' ? 'running' : summary.activityType === 'cycling' ? 'cycling' : 'walking',
      durationMin: summary.durationMinutes,
      intensity: summary.intensity === 'high' ? 'vigorous' : summary.intensity === 'moderate' ? 'moderate' : 'light',
      steps: summary.steps,
      calories: summary.caloriesBurned,
      startMinuteOffset: tsInfo.startMinuteOffset,
      startTimestampMs: tsInfo.startTimestampMs,
      dateIso: tsInfo.dateIso,
      timeStr: tsInfo.timeStr,
      source: 'google_fit',
      syncedAt: new Date().toISOString(),
      isRealActivity: true,
    };

    const existingSessions = getSavedActivitySessions();
    saveActivitySessions([newSession, ...existingSessions]);

    const gfState = getGoogleFitState();
    saveGoogleFitDailyMetrics({
      steps: (gfState.todaySteps || 0) + summary.steps,
      activeMinutes: (gfState.todayActiveMinutes || 0) + summary.durationMinutes,
      calories: (gfState.todayCalories || 0) + summary.caloriesBurned,
    });

    onAddFood({
      name: isEn
        ? `🏃 Physical Activity (Google Fit): ${summary.labelEn} (${summary.durationMinutes} min)`
        : `🏃 Физическая активность (Google Fit): ${summary.labelRu} (${summary.durationMinutes} мин)`,
      carbsGrams: 0,
      breadUnits: 0,
      calories: summary.caloriesBurned,
      weightGrams: summary.durationMinutes,
      timestamp: getEntryTimestamp(),
      insulinUnits: 0,
      aiNote: isEn
        ? `Google Fit Sensors: ${summary.labelEn}, ${summary.durationMinutes} min, ~${summary.steps} steps, -${summary.caloriesBurned} kcal, bolus discount -${summary.discountPercent}% (-${summary.discountUnits.toFixed(1)} U)`
        : `Датчики Google Fit: ${summary.labelRu}, ${summary.durationMinutes} мин, ~${summary.steps} шагов, -${summary.caloriesBurned} ккал, скидка болюса -${summary.discountPercent}% (-${summary.discountUnits.toFixed(1)} ЕД)`,
    });

    animateFlyToDiary(
      e.currentTarget,
      isEn ? `🏃 ${summary.labelEn} (${summary.durationMinutes}m)` : `🏃 ${summary.labelRu} (${summary.durationMinutes} мин)`
    );

    setActivityDiarySavedMsg(
      isEn
        ? `✅ Activity results (${summary.labelEn}, ${summary.durationMinutes} min, ${dateIso} ${timeStr}) added to History and Glucose Dynamics chart!`
        : `✅ Результаты активности (${summary.labelRu}, ${summary.durationMinutes} мин, ${dateIso} в ${timeStr}) добавлены в Историю и на график динамики сахара!`
    );
  };

  const formatSelectedDateTimePreview = (dateStr: string, timeStr: string) => {
    try {
      const [year, month, day] = dateStr.split('-').map(Number);
      const [hours, minutes] = timeStr.split(':').map(Number);
      const d = new Date(year, month - 1, day, hours, minutes);
      return d.toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US', {
        weekday: 'short',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return `${dateStr} ${timeStr}`;
    }
  };

  const mealContexts: Array<{ key: MealContext; label: string }> = [
    { key: 'fasting', label: t('context_fasting') },
    { key: 'before_meal', label: t('context_before_meal') },
    { key: 'after_meal', label: t('context_after_meal') },
    { key: 'after_1h', label: t('context_after_1h') },
    { key: 'after_2h', label: t('context_after_2h') },
    { key: 'bedtime', label: t('context_bedtime') },
    { key: 'night', label: t('context_night') },
    { key: 'random', label: t('context_random') },
  ];

  // UNIFIED SIMULTANEOUS SAVE HANDLER ("За одно сохранение")
  const handleSaveSimultaneously = (e?: React.MouseEvent<HTMLButtonElement>) => {
    if (activeTab === 'activity') {
      if (e) {
        handleSaveSensorActivityToDiary(e);
      }
      onClose();
      return;
    }

    const timestamp = getEntryTimestamp();
    let savedCount = 0;

    const isAllMode = activeTab === 'all';
    const shouldSaveGlucose = isAllMode ? includeGlucose : activeTab === 'glucose';
    const shouldSaveBolus = isAllMode ? includeBolus : activeTab === 'bolus';
    const shouldSaveBasal = isAllMode ? includeBasal : activeTab === 'basal';
    const shouldSaveFood = isAllMode ? includeFood : activeTab === 'food';

    // 1. Save Glucose if included
    if (shouldSaveGlucose) {
      const val = parseFloat(glucoseVal.replace(',', '.'));
      if (!isNaN(val) && val > 0) {
        onAddGlucose({
          timestamp,
          value: val,
          mealContext,
          notes: glucoseNotes || undefined,
          source: 'manual',
        });
        savedCount++;
      }
    }

    // 2. Save Short-acting Bolus Insulin if included
    if (shouldSaveBolus) {
      const units = parseFloat(bolusUnits.replace(',', '.'));
      if (!isNaN(units) && units > 0) {
        const vol = calculateVolumeMl(units, bolusConcentration);
        onAddInsulin({
          timestamp,
          type: 'bolus',
          brand: bolusBrand || profile.bolusInsulinName || 'НовоРапид',
          insulinName: bolusBrand || profile.bolusInsulinName || 'НовоРапид',
          units,
          concentration: bolusConcentration,
          volumeMl: vol,
          injectionSite: bolusInjectionSite,
          inn: selectedBolusProduct?.inn,
        });
        savedCount++;
      }
    }

    // 3. Save Long-acting Basal Insulin if included
    if (shouldSaveBasal) {
      const units = parseFloat(basalUnits.replace(',', '.'));
      if (!isNaN(units) && units > 0) {
        const vol = calculateVolumeMl(units, basalConcentration);
        onAddInsulin({
          timestamp,
          type: 'basal',
          brand: basalBrand || profile.basalInsulinName || 'Лантус',
          insulinName: basalBrand || profile.basalInsulinName || 'Лантус',
          units,
          concentration: basalConcentration,
          volumeMl: vol,
          injectionSite: basalInjectionSite,
          inn: selectedBasalProduct?.inn,
        });
        savedCount++;
      }
    }

    // 4. Save Food if included
    if (shouldSaveFood) {
      if (selectedFoodProducts.length > 0 || calculatedXE > 0 || foodSearchInput.trim()) {
        const xeFactor = profile.carbsPerXE || 12;
        let itemsList = [];
        let combinedDish = '';

        if (selectedFoodProducts.length > 0) {
          itemsList = selectedFoodProducts.map((p) => {
            const carbs = parseFloat(((p.carbsPer100g * p.weight) / 100).toFixed(1));
            const xe = parseFloat((carbs / xeFactor).toFixed(1));
            const calories = Math.round((p.kcalPer100g * p.weight) / 100);
            return {
              name: p.name,
              weightGrams: p.weight,
              carbs,
              xe,
              calories,
              proteins: Math.round(((p.proteinPer100g || 0) * p.weight) / 100),
              fats: Math.round(((p.fatPer100g || 0) * p.weight) / 100),
            };
          });
          combinedDish = selectedFoodProducts.map((p) => `${p.name} (${p.weight}г)`).join(', ');
        } else {
          const fallbackText = foodSearchInput.trim() || 'Прием пищи';
          const det = calculateFoodDeterministic(fallbackText);
          itemsList = (det && det.items && det.items.length > 0)
            ? det.items
            : [
                {
                  name: fallbackText,
                  weightGrams: 100,
                  carbs: calculatedCarbs,
                  xe: calculatedXE,
                  calories: calculatedCalories,
                },
              ];
          combinedDish = fallbackText;
        }

        onAddFood({
          timestamp,
          mealType: mealContext === 'fasting' ? 'breakfast' : mealContext === 'before_meal' ? 'lunch' : 'snack',
          foodName: combinedDish,
          name: combinedDish,
          dishComposition: combinedDish,
          notes: combinedDish,
          items: itemsList,
          totalCarbs: calculatedCarbs,
          carbsGrams: calculatedCarbs,
          totalXE: calculatedXE,
          breadUnits: calculatedXE,
          totalCalories: calculatedCalories,
          calories: calculatedCalories,
          totalProteins: itemsList.reduce((acc, i) => acc + (i.proteins || 0), 0) || 20,
          totalFats: itemsList.reduce((acc, i) => acc + (i.fats || 0), 0) || 10,
        });
        savedCount++;
      }
    }

    if (savedCount > 0) {
      // Trigger "Fly Up to Diary Tab" Animation
      const targetBtn = e?.currentTarget || document.getElementById('forecast-fab-add-entry') || document.getElementById('mobile-fab-add-entry');
      const labelText = language === 'ru' 
        ? (savedCount > 1 ? `${savedCount} записи` : 'Запись')
        : (savedCount > 1 ? `${savedCount} entries` : 'Entry');
      animateFlyToDiary(targetBtn, labelText);

      // Auto-start intelligent postprandial glucose check timer if enabled
      if (autoSetTimer2h && (shouldSaveFood || shouldSaveBolus)) {
        try {
          const foodNameVal = selectedFoodProducts.length > 0 
            ? selectedFoodProducts.map(p => p.name).join(', ') 
            : (foodSearchInput.trim() || (shouldSaveFood ? 'Прием пищи' : 'Болюс'));
          const bolusNum = parseFloat(bolusUnits.replace(',', '.'));
          schedulePostprandialReminder({
            mealName: foodNameVal,
            totalXE: shouldSaveFood ? calculatedXE : undefined,
            carbsGrams: shouldSaveFood ? calculatedCarbs : undefined,
            bolusUnits: shouldSaveBolus && !isNaN(bolusNum) && bolusNum > 0 ? bolusNum : undefined,
            insulinBrand: shouldSaveBolus ? bolusBrand : undefined,
            targetMax: profile.targetRange?.max || 7.8,
            durationMinutes: timerDurationMinutes || 120,
            source: 'add_entry_modal',
          });
        } catch (timerErr) {
          console.error('Failed to trigger postprandial timer on save', timerErr);
        }
      }

      try {
        const inputsToSave: SavedInputDefaults = {
          glucoseVal,
          mealContext,
          glucoseNotes,
          bolusUnits,
          bolusBrand,
          basalUnits,
          basalBrand,
          foodText: selectedFoodProducts.map(p => `${p.name} ${p.weight}г`).join(', '),
          foodWeight: String(selectedFoodProducts[0]?.weight || 100),
          selectedFoodProducts,
          calculatedXE,
          calculatedCarbs,
          calculatedCalories,
        };
        localStorage.setItem(LAST_INPUTS_KEY, JSON.stringify(inputsToSave));
      } catch (e) {
        console.error('Failed to save last inputs to localStorage', e);
      }
      onClose();
    }
  };

  // Count active included items for badge and button
  const effectiveActiveCount = activeTab === 'all'
    ? (includeGlucose ? 1 : 0) + (includeBolus ? 1 : 0) + (includeBasal ? 1 : 0) + (includeFood ? 1 : 0)
    : 1;

  const getSaveButtonText = () => {
    if (activeTab === 'activity') {
      return language === 'ru'
        ? 'Добавить в дневник результаты физической активности'
        : 'Add physical activity results to diary';
    }
    if (activeTab === 'glucose') {
      return language === 'ru'
        ? `Сохранить сахар (${glucoseVal || '0'} ммоль/л)`
        : `Save Glucose (${glucoseVal || '0'} mmol/L)`;
    }
    if (activeTab === 'bolus') {
      return language === 'ru'
        ? `Сохранить короткий (${bolusUnits || '0'} ед)`
        : `Save Bolus (${bolusUnits || '0'} u)`;
    }
    if (activeTab === 'basal') {
      return language === 'ru'
        ? `Сохранить длинный (${basalUnits || '0'} ед)`
        : `Save Basal (${basalUnits || '0'} u)`;
    }
    if (activeTab === 'food') {
      return language === 'ru'
        ? `Сохранить еду (${calculatedXE || 0} ХЕ)`
        : `Save Food (${calculatedXE || 0} BU)`;
    }
    if (effectiveActiveCount === 0) return language === 'ru' ? 'Выберите хотя бы 1 параметр' : 'Select at least 1 parameter';
    return language === 'ru'
      ? `Сохранить всё за 1 клик (${effectiveActiveCount} ${effectiveActiveCount === 1 ? 'запись' : 'записи'})`
      : `Save all in 1 click (${effectiveActiveCount} ${effectiveActiveCount === 1 ? 'entry' : 'entries'})`;
  };

  const renderDateTimeSelector = () => (
    <div className="bg-[#091117] border border-slate-800/90 rounded-2xl p-3 sm:p-4 space-y-2.5 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-teal-400 shrink-0" />
          <span className="text-xs font-bold text-slate-200">
            {language === 'ru'
              ? (activeTab === 'all' ? 'Время всех создаваемых записей' : 'Время создаваемой записи')
              : (activeTab === 'all' ? 'Timestamp for all entries' : 'Timestamp for created entry')}
          </span>
        </div>
        <div className="flex items-center bg-slate-900 rounded-lg p-1 border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setUseCustomDateTime(false)}
            className={`px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-semibold transition flex items-center gap-1 cursor-pointer ${
              !useCustomDateTime
                ? 'bg-teal-500 text-slate-950 shadow-sm shadow-teal-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span>{language === 'ru' ? 'Сейчас' : 'Now'}</span>
          </button>
          <button
            type="button"
            onClick={() => setUseCustomDateTime(true)}
            className={`px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-semibold transition flex items-center gap-1 cursor-pointer ${
              useCustomDateTime
                ? 'bg-teal-500 text-slate-950 shadow-sm shadow-teal-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span>{language === 'ru' ? 'Указать время' : 'Set time'}</span>
          </button>
        </div>
      </div>

      {useCustomDateTime ? (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {t('date')}
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-medium focus:outline-none focus:border-teal-500 shadow-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                {t('time')}
              </label>
              <input
                type="time"
                value={entryTime}
                onChange={(e) => setEntryTime(e.target.value)}
                className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-medium focus:outline-none focus:border-teal-500 shadow-sm"
              />
            </div>
          </div>

          <div className="text-xs text-teal-300/90 bg-teal-950/40 border border-teal-800/40 px-3 py-2 rounded-xl flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-medium">
              <Clock className="w-3.5 h-3.5 text-teal-400" />
              <span>{language === 'ru' ? 'Указано:' : 'Specified:'}</span>
            </span>
            <span className="font-bold text-teal-200">{formatSelectedDateTimePreview(entryDate, entryTime)}</span>
          </div>
        </div>
      ) : (
        <div className="text-xs text-slate-400 flex items-center justify-between bg-slate-900/60 px-3.5 py-2 rounded-xl border border-slate-800/80">
          <span>{language === 'ru' ? 'Время фиксации:' : 'Logged at:'}</span>
          <span className="font-semibold text-teal-400">
            {new Date().toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}
          </span>
        </div>
      )}
    </div>
  );

  const hasActiveDesktopTransform = modalPos.x !== 0 || modalPos.y !== 0 || modalScale !== 1;

  return (
    <div className="fixed inset-0 z-[10020] flex items-stretch sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-[#091117] sm:bg-slate-950/80 sm:backdrop-blur-sm overflow-hidden sm:overflow-auto">
      <div
        style={
          hasActiveDesktopTransform
            ? {
                transform: `translate3d(${modalPos.x}px, ${modalPos.y}px, 0) scale(${modalScale})`,
                transformOrigin: 'top center',
                transition: isModalDragging ? 'none' : 'transform 0.15s ease-out',
              }
            : undefined
        }
        className="relative z-10 w-full max-w-xl lg:max-w-2xl bg-[#111e28] border-0 sm:border sm:border-slate-800/80 sm:rounded-3xl rounded-none sm:shadow-2xl overflow-hidden flex flex-col h-[100dvh] sm:h-[90vh] md:h-[88vh] max-h-[100dvh] sm:max-h-[96vh] animate-sheet-axis-unfold sm:ring-1 sm:ring-teal-500/20 my-auto"
      >
        {/* Top Header with Drag / Move Support on Desktop - All top buttons visible on mobile */}
        <div
          onMouseDown={handleHeaderMouseDown}
          onTouchStart={handleHeaderTouchStart}
          onDoubleClick={() => {
            setModalPos({ x: 0, y: 0 });
            setModalScale(1);
          }}
          title={language === 'ru' ? 'Зажмите шапку для перемещения увеличенного окна • Двойной клик для сброса' : 'Drag header to move window • Double click to reset'}
          className={`flex flex-wrap items-center justify-between gap-1.5 px-3 sm:px-5 py-2.5 sm:py-3 border-b border-slate-800 bg-[#091117] pt-[max(0.6rem,env(safe-area-inset-top))] select-none shrink-0 ${
            isModalDragging ? 'sm:cursor-grabbing' : 'cursor-default sm:cursor-grab'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-xs sm:text-base font-bold text-slate-100 flex items-center gap-1.5 truncate">
              <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-teal-400 shrink-0" />
              <span className="truncate">{language === 'ru' ? 'Добавление записи' : 'Add Diary Entry'}</span>
            </h2>
            <div className="hidden sm:flex items-center text-slate-500" title={language === 'ru' ? 'Окно можно свободно перемещать' : 'Window can be freely moved'}>
              <Move className="w-3.5 h-3.5 text-teal-500/70" />
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap justify-end ml-auto">
            {onOpenBluetooth && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBluetooth();
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-xl bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 border border-sky-500/40 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer shrink-0"
                title={language === 'ru' ? 'Синхронизация по Bluetooth (Сателлит, Contour, Accu-Chek)' : 'Bluetooth sync'}
              >
                <Bluetooth className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-400 shrink-0" />
                <span>Bluetooth</span>
              </button>
            )}
            {onOpenVoiceDiary && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenVoiceDiary();
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded-xl bg-teal-500/20 text-teal-300 hover:bg-teal-500/30 border border-teal-500/40 text-[11px] sm:text-xs font-bold transition-colors cursor-pointer shrink-0"
                title={language === 'ru' ? 'Ввести голосом (AI парсер)' : 'Voice input'}
              >
                <Mic className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-teal-400 shrink-0" />
                <span>{language === 'ru' ? 'Голосом' : 'Voice'}</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
              aria-label={language === 'ru' ? 'Закрыть' : 'Close'}
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* View Mode Selector - All 6 buttons (including Физ.активность) visible at once on mobile */}
        <div
          ref={modalTabsNavRef}
          className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 p-2 bg-[#091117] border-b border-slate-800 w-full shrink-0"
        >
          <button
            type="button"
            data-tab-active={activeTab === 'all' ? 'true' : 'false'}
            onClick={() => setActiveTab('all')}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 min-h-[40px] rounded-xl text-center transition-colors duration-150 select-none w-full min-w-0 cursor-pointer ${
              activeTab === 'all'
                ? 'bg-teal-500 text-slate-950 font-bold'
                : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-800 font-semibold'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] sm:text-xs leading-tight whitespace-nowrap">
              {t('modal_tab_all')}
            </span>
          </button>

          <button
            type="button"
            data-tab-active={activeTab === 'glucose' ? 'true' : 'false'}
            onClick={() => {
              setActiveTab('glucose');
              setIncludeGlucose(true);
            }}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 min-h-[40px] rounded-xl text-center transition-colors duration-150 select-none w-full min-w-0 cursor-pointer ${
              activeTab === 'glucose'
                ? 'bg-teal-500 text-slate-950 font-bold'
                : 'bg-slate-900 text-teal-400 hover:text-teal-300 hover:bg-slate-800 border border-slate-800 font-semibold'
            }`}
          >
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] sm:text-xs leading-tight whitespace-nowrap">
              {t('modal_tab_glucose')}
            </span>
          </button>

          <button
            type="button"
            data-tab-active={activeTab === 'bolus' ? 'true' : 'false'}
            onClick={() => {
              setActiveTab('bolus');
              setIncludeBolus(true);
            }}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 min-h-[40px] rounded-xl text-center transition-colors duration-150 select-none w-full min-w-0 cursor-pointer ${
              activeTab === 'bolus'
                ? 'bg-indigo-500 text-white font-bold'
                : 'bg-slate-900 text-indigo-400 hover:text-indigo-300 hover:bg-slate-800 border border-slate-800 font-semibold'
            }`}
          >
            <Syringe className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] sm:text-xs leading-tight whitespace-nowrap">
              {t('modal_tab_bolus')}
            </span>
          </button>

          <button
            type="button"
            data-tab-active={activeTab === 'basal' ? 'true' : 'false'}
            onClick={() => {
              setActiveTab('basal');
              setIncludeBasal(true);
            }}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 min-h-[40px] rounded-xl text-center transition-colors duration-150 select-none w-full min-w-0 cursor-pointer ${
              activeTab === 'basal'
                ? 'bg-sky-500 text-slate-950 font-bold'
                : 'bg-slate-900 text-sky-400 hover:text-sky-300 hover:bg-slate-800 border border-slate-800 font-semibold'
            }`}
          >
            <Syringe className="w-3.5 h-3.5 transform rotate-90 shrink-0" />
            <span className="text-[11px] sm:text-xs leading-tight whitespace-nowrap">
              {t('modal_tab_basal')}
            </span>
          </button>

          <button
            type="button"
            data-tab-active={activeTab === 'food' ? 'true' : 'false'}
            onClick={() => {
              setActiveTab('food');
              setIncludeFood(true);
            }}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 min-h-[40px] rounded-xl text-center transition-colors duration-150 select-none w-full min-w-0 cursor-pointer ${
              activeTab === 'food'
                ? 'bg-amber-500 text-slate-950 font-bold'
                : 'bg-slate-900 text-amber-400 hover:text-amber-300 hover:bg-slate-800 border border-slate-800 font-semibold'
            }`}
          >
            <Utensils className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] sm:text-xs leading-tight whitespace-nowrap">
              {t('modal_tab_food')}
            </span>
          </button>

          <button
            type="button"
            id="modal-tab-physical-activity"
            data-tab-active={activeTab === 'activity' ? 'true' : 'false'}
            onClick={() => setActiveTab('activity')}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 min-h-[40px] rounded-xl text-center transition-colors duration-150 select-none w-full min-w-0 cursor-pointer relative ${
              activeTab === 'activity'
                ? 'bg-emerald-500 text-slate-950 font-bold'
                : 'bg-slate-900 text-emerald-400 hover:text-emerald-300 hover:bg-slate-800 border border-emerald-500/40 font-semibold'
            }`}
          >
            <Footprints className="w-3.5 h-3.5 shrink-0" />
            <span className="text-[11px] sm:text-xs leading-tight whitespace-nowrap">
              {isEn ? 'Activity' : 'Физ.активность'}
            </span>
            {motionSettings.enabled && (
              <span className="w-2 h-2 rounded-full bg-emerald-300 ring-2 ring-slate-950 shrink-0" />
            )}
          </button>
        </div>

        {/* Form Body - Single clean scroll container with opaque backing store */}
        <div className="p-3 sm:p-6 overflow-y-auto overflow-x-hidden space-y-3.5 flex-1 min-h-0 overscroll-y-contain bg-[#111e28]">
          {/* GOOGLE FIT & MOTION SENSORS BLOCK (Displayed at the top when Физ.активность is selected) */}
          {activeTab === 'activity' && (
            <div id="plus-modal-google-fit-sensors-block" className="space-y-2.5 animate-fadeIn">
              {motionSettings.enabled ? (
                <div
                  className={`p-3 rounded-2xl border transition-all space-y-2.5 ${
                    isMotionActive
                      ? motionState.currentActivity === 'running'
                        ? 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                        : motionState.currentActivity === 'cycling'
                        ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                        : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                      : 'bg-[#091117] border-teal-500/40 text-slate-200'
                  }`}
                >
                  {/* Row 1: Sensor Status + Live Telemetry */}
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="relative flex h-2.5 w-2.5 shrink-0">
                        <span
                          className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                            isMotionActive
                              ? motionState.currentActivity === 'running'
                                ? 'bg-rose-400'
                                : motionState.currentActivity === 'cycling'
                                ? 'bg-amber-400'
                                : 'bg-emerald-400'
                              : 'bg-sky-400'
                          }`}
                        ></span>
                        <span
                          className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                            isMotionActive
                              ? motionState.currentActivity === 'running'
                                ? 'bg-rose-500'
                                : motionState.currentActivity === 'cycling'
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                              : 'bg-sky-500'
                          }`}
                        ></span>
                      </span>
                      <Footprints className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                      <span className="text-[11px] sm:text-xs font-bold leading-tight">
                        {isMotionActive
                          ? motionState.isManualLocked
                            ? motionState.currentActivity === 'cycling'
                              ? isEn
                                ? '🚴 Google Fit: Cycling'
                                : '🚴 Google Fit: Велосипед'
                              : motionState.currentActivity === 'running'
                              ? isEn
                                ? '🏃 Google Fit: Running'
                                : '🏃 Google Fit: Бег'
                              : isEn
                              ? '🚶 Google Fit: Walking'
                              : '🚶 Google Fit: Ходьба'
                            : motionState.currentActivity === 'running'
                            ? isEn
                              ? '🏃 Sensors: Running'
                              : '🏃 Датчики: Бег'
                            : motionState.currentActivity === 'cycling'
                            ? isEn
                              ? '🚴 Sensors: Cycling'
                              : '🚴 Датчики: Велосипед'
                            : isEn
                            ? '🚶 Sensors: Walking'
                            : '🚶 Датчики: Ходьба'
                          : isEn
                          ? '📱 Google Fit Sensors: Active'
                          : '📱 Датчики Google Fit: Включены'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md font-bold bg-slate-800/80 text-amber-300 border border-slate-700">
                        🌀 {(motionState.rotationRateMagnitude ?? 0).toFixed(1)}°/{isEn ? 's' : 'с'}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md bg-slate-800/60 text-slate-300 border border-slate-700/70">
                        {(motionState.accelerationMagnitude ?? 0).toFixed(2)} {isEn ? 'm/s²' : 'м/с²'}
                      </span>
                    </div>
                  </div>

                  {/* Row 2: Top Control Buttons in 3-col grid so all 3 are visible on mobile */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {!motionState.isManualLocked ? (
                      <button
                        type="button"
                        onClick={handleCycleMotionSensitivity}
                        className={`px-2 py-1.5 rounded-xl text-[10.5px] font-bold transition cursor-pointer border flex items-center justify-center gap-1 ${
                          motionSettings.sensitivity === 'low'
                            ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                            : motionSettings.sensitivity === 'high'
                            ? 'bg-sky-500/20 text-sky-300 border-sky-500/40 hover:bg-sky-500/30'
                            : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        <Sliders className="w-3 h-3 text-teal-400 shrink-0" />
                        <span className="whitespace-nowrap">
                          {motionSettings.sensitivity === 'low'
                            ? isEn
                              ? 'Sens: Low'
                              : 'Чувств: Низк'
                            : motionSettings.sensitivity === 'high'
                            ? isEn
                              ? 'Sens: High'
                              : 'Чувств: Выс'
                            : isEn
                            ? 'Sens: Std'
                            : 'Чувств: Станд'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelectMotionActivityMode(null)}
                        className="px-2 py-1.5 rounded-xl text-[10.5px] font-bold bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/40 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Unlock className="w-3 h-3 shrink-0" />
                        <span className="whitespace-nowrap">📡 {isEn ? 'Auto' : 'Авто'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleOpenMotionSettings}
                      className="px-2 py-1.5 rounded-xl text-[10.5px] font-bold bg-slate-800 hover:bg-slate-700 text-teal-300 border border-slate-700 transition cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Settings className="w-3 h-3 text-teal-400 shrink-0" />
                      <span className="whitespace-nowrap">{isEn ? 'Settings' : 'Настройки'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDisableAccelerometerDirect}
                      className="px-2 py-1.5 rounded-xl text-[10.5px] font-bold transition cursor-pointer border bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border-rose-500/40 flex items-center justify-center gap-1"
                    >
                      <span className="whitespace-nowrap">{isEn ? 'Turn Off' : 'Выкл. датчики'}</span>
                    </button>
                  </div>

                  {/* Row 3: 4 Activity Mode Buttons in 2x2 mobile / 4-col grid so all 4 are visible on mobile */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectMotionActivityMode(null)}
                      className={`px-2 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer flex items-center justify-center gap-1 ${
                        !motionState.isManualLocked
                          ? 'bg-teal-500 text-slate-950 border-teal-400 font-black shadow-xs'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      }`}
                    >
                      <span>📡 {isEn ? 'Auto Sensors' : 'По датчикам'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (motionState.isManualLocked && motionState.currentActivity === 'walking') {
                          handleSelectMotionActivityMode(null);
                        } else {
                          handleSelectMotionActivityMode('walking');
                        }
                      }}
                      className={`px-2 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer flex items-center justify-center gap-1 ${
                        motionState.isManualLocked && motionState.currentActivity === 'walking'
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      }`}
                    >
                      <span>🚶 {isEn ? 'Walk' : 'Ходьба'} (-{motionSettings.walkingDiscountPercent || 20}%)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (motionState.isManualLocked && motionState.currentActivity === 'cycling') {
                          handleSelectMotionActivityMode(null);
                        } else {
                          handleSelectMotionActivityMode('cycling');
                        }
                      }}
                      className={`px-2 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer flex items-center justify-center gap-1 ${
                        motionState.isManualLocked && motionState.currentActivity === 'cycling'
                          ? 'bg-amber-500 text-slate-950 border-amber-400 font-black'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      }`}
                    >
                      <span>🚴 {isEn ? 'Cycling' : 'Велосипед'} (-{motionSettings.cyclingDiscountPercent || 30}%)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (motionState.isManualLocked && motionState.currentActivity === 'running') {
                          handleSelectMotionActivityMode(null);
                        } else {
                          handleSelectMotionActivityMode('running');
                        }
                      }}
                      className={`px-2 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer flex items-center justify-center gap-1 ${
                        motionState.isManualLocked && motionState.currentActivity === 'running'
                          ? 'bg-rose-500 text-white border-rose-400 font-black'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                      }`}
                    >
                      <span>🏃 {isEn ? 'Run' : 'Бег'} (-{motionSettings.runningDiscountPercent || 40}%)</span>
                    </button>
                  </div>

                  {/* Active Motion Discount & Hypo Shield Actions */}
                  {isMotionActive && (
                    <div className="pt-2 border-t border-slate-700/60 space-y-2">
                      <p className="text-[11px] leading-relaxed text-slate-300">
                        {isEn ? motionAdjustment.clinicalExplanationEn : motionAdjustment.clinicalExplanationRu}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {shouldApplyActivityDiscount ? (
                          <button
                            type="button"
                            onClick={handleDismissActivityDiscount}
                            className="px-2.5 py-2 rounded-xl text-[11px] font-bold transition cursor-pointer flex items-center justify-center gap-1.5 bg-emerald-500 text-slate-950 border border-emerald-400 shadow-sm active:scale-95"
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isEn
                                ? `Discount -${motionAdjustment.discountPercent}% applied`
                                : `Скидка -${motionAdjustment.discountPercent}% учтена`}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleApplyActivityDiscount}
                            className="px-2.5 py-2 rounded-xl text-[11px] font-bold transition cursor-pointer flex items-center justify-center gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 shadow-sm active:scale-95"
                          >
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isEn
                                ? `Apply -${motionAdjustment.discountPercent}% discount`
                                : `Применить скидку -${motionAdjustment.discountPercent}%`}
                            </span>
                          </button>
                        )}

                        {motionSettings.extraCarbsSuggestion && motionAdjustment.extraXESuggestion > 0 && (
                          <button
                            type="button"
                            onClick={() => handleAddActivityHypoCarbs(motionAdjustment.extraXESuggestion)}
                            className="px-2.5 py-2 rounded-xl text-[11px] font-bold transition cursor-pointer flex items-center justify-center gap-1.5 border bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40 active:scale-95"
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              +{motionAdjustment.extraXESuggestion} {isEn ? 'BU (hypo shield)' : 'ХЕ (защита от гипо)'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-2xl border bg-[#091117] border-slate-800 text-slate-300 flex flex-col gap-2 text-xs transition-all">
                  <div className="flex items-center gap-2 min-w-0">
                    <Footprints className="w-4 h-4 text-teal-400 shrink-0" />
                    <span className="text-[11px] sm:text-xs font-bold text-slate-200 leading-tight">
                      {isEn
                        ? 'Google Fit & motion sensors (accelerometer) are off'
                        : 'Датчики Google Fit / акселерометр выключены'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 w-full">
                    <button
                      type="button"
                      onClick={handleEnableAccelerometerDirect}
                      className="px-2.5 py-2 rounded-xl text-[11px] font-bold bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/40 transition cursor-pointer text-center"
                    >
                      {isEn ? 'Turn On Sensors' : 'Включить датчики'}
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenMotionSettings}
                      className="px-2.5 py-2 rounded-xl text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-teal-400 border border-slate-700 transition cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Settings className="w-3.5 h-3.5 shrink-0" />
                      <span>{isEn ? 'Settings' : 'Настройки'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Google Fit Activity Params & Add to Diary Button (Always visible in Физ.активность tab) */}
              {(() => {
                const activeCompletedActivity =
                  completedSensorActivity ||
                  buildCompletedActivitySummary(
                    lastRecordedSensorSessionRef.current.activityType || 'walking',
                    30
                  );
                return (
                  <div className="p-3 rounded-2xl border bg-emerald-950/35 border-emerald-500/40 text-slate-100 space-y-2.5">
                    <div className="flex flex-col gap-2">
                      <span className="text-[11px] sm:text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isEn ? 'Google Fit Physical Activity:' : 'Физическая активность Google Fit:'}
                        </span>
                      </span>

                      {/* Activity Type Buttons (3 cols on mobile so all 3 are visible) */}
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['walking', 'cycling', 'running'] as const).map((tType) => {
                          const isSel = activeCompletedActivity.activityType === tType;
                          const label =
                            tType === 'running'
                              ? isEn
                                ? '🏃 Run'
                                : '🏃 Бег'
                              : tType === 'cycling'
                              ? isEn
                                ? '🚴 Cycling'
                                : '🚴 Велосипед'
                              : isEn
                              ? '🚶 Walk'
                              : '🚶 Ходьба';
                          return (
                            <button
                              key={tType}
                              type="button"
                              onClick={() => handleUpdateCompletedActivityParams(tType)}
                              className={`px-2 py-2 rounded-xl text-[11px] font-bold border transition cursor-pointer text-center whitespace-nowrap ${
                                isSel
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black shadow-sm'
                                  : 'bg-slate-900/90 text-slate-200 border-slate-700 hover:bg-slate-800'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Duration Buttons (4 cols on mobile so all 4 are visible) */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {[15, 30, 45, 60].map((mVal) => (
                          <button
                            key={mVal}
                            type="button"
                            onClick={() =>
                              handleUpdateCompletedActivityParams(
                                activeCompletedActivity.activityType,
                                mVal
                              )
                            }
                            className={`py-1.5 px-1.5 rounded-xl text-[11px] font-mono font-bold border transition cursor-pointer text-center ${
                              activeCompletedActivity.durationMinutes === mVal
                                ? 'bg-teal-500 text-slate-950 border-teal-300 font-black'
                                : 'bg-slate-900/90 text-slate-300 border-slate-700 hover:bg-slate-800'
                            }`}
                          >
                            {mVal} {isEn ? 'min' : 'мин'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1 text-[10px] sm:text-[11px] font-mono text-center">
                      <span className="px-1.5 py-1 rounded-lg border font-bold bg-slate-900/80 border-emerald-500/30 text-emerald-300 truncate">
                        👣 {activeCompletedActivity.steps.toLocaleString()} {isEn ? 'st' : 'шаг'}
                      </span>
                      <span className="px-1.5 py-1 rounded-lg border font-bold bg-slate-900/80 border-amber-500/30 text-amber-300 truncate">
                        🔥 -{activeCompletedActivity.calories} {isEn ? 'kcal' : 'ккал'}
                      </span>
                      <span className="px-1.5 py-1 rounded-lg border font-bold bg-slate-900/80 border-teal-500/30 text-teal-300 truncate">
                        📉 -{activeCompletedActivity.glucoseDropMmol} {isEn ? 'mmol' : 'ммоль'}
                      </span>
                    </div>

                    {activityDiarySavedMsg ? (
                      <div className="p-2 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 bg-emerald-500/20 border-emerald-500/50 text-emerald-200">
                        <div className="flex items-center gap-1.5">
                          <Check className="w-4 h-4 text-emerald-400 shrink-0 stroke-[3]" />
                          <span>{activityDiarySavedMsg}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleSaveSensorActivityToDiary(e)}
                          className="px-2.5 py-1 rounded-lg text-[10.5px] font-black bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition cursor-pointer shrink-0"
                        >
                          {isEn ? 'Add again' : 'Ещё раз'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        id="btn-add-sensor-activity-to-diary"
                        onClick={(e) => handleSaveSensorActivityToDiary(e)}
                        className="w-full py-2.5 px-3 rounded-xl text-xs font-black bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 hover:from-emerald-400 hover:to-teal-300 text-slate-950 shadow-md shadow-emerald-500/20 active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer border border-emerald-300 text-center"
                      >
                        <CheckCircle2 className="w-4 h-4 stroke-[2.5] shrink-0" />
                        <span>
                          {isEn
                            ? 'Add physical activity results to diary'
                            : 'Добавить в дневник результаты физической активности'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Date & Time Selector (at top for all tabs except food) */}
          {activeTab !== 'food' && renderDateTimeSelector()}

          {/* SECTION 1: GLUCOSE ENTRY */}
          {(activeTab === 'all' || activeTab === 'glucose') && (
            <div
              className={`border rounded-2xl p-4 transition-colors duration-150 space-y-3 ${
                includeGlucose
                  ? 'bg-[#091117] border-teal-500/60'
                  : 'bg-[#0b141c] border-slate-800 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between cursor-pointer" onClick={() => setIncludeGlucose(!includeGlucose)}>
                <div className="flex items-center gap-2">
                  <div className={`p-1.5 rounded-lg ${includeGlucose ? 'bg-teal-500/20 text-teal-400' : 'bg-slate-800 text-slate-500'}`}>
                    <Activity className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-xs text-slate-200">
                    {language === 'ru' ? '1. Уровень глюкозы' : '1. Blood Glucose'}
                  </span>
                </div>
                <button type="button" className="flex items-center gap-1 text-xs font-semibold text-teal-400">
                  {includeGlucose ? (
                    <span className="flex items-center gap-1 text-teal-400 font-bold">
                      <CheckSquare className="w-4 h-4 text-teal-400" />
                      <span>{language === 'ru' ? 'Включено' : 'Included'}</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-slate-500">
                      <Square className="w-4 h-4" />
                      <span>{language === 'ru' ? 'Пропустить' : 'Skip'}</span>
                    </span>
                  )}
                </button>
              </div>

              {includeGlucose && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-3">
                    <div className="flex-1 bg-[#111e28] border border-teal-500/50 rounded-xl px-4 py-2 flex items-center justify-between">
                      <input
                        type="text"
                        value={glucoseVal}
                        onChange={(e) => setGlucoseVal(e.target.value)}
                        placeholder="6.5"
                        className="w-full bg-transparent text-2xl font-extrabold text-teal-300 focus:outline-none"
                      />
                      <span className="text-xs text-slate-400 font-bold shrink-0">{t('mmol_l')}</span>
                    </div>

                    <div className="w-1/2">
                      <select
                        value={mealContext}
                        onChange={(e) => setMealContext(e.target.value as MealContext)}
                        className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-3 py-3 text-xs text-slate-200 font-semibold focus:outline-none focus:border-teal-500"
                      >
                        {mealContexts.map((ctx) => (
                          <option key={ctx.key} value={ctx.key}>
                            {ctx.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {onOpenOCR && (
                    <div className="flex items-center justify-between gap-2 bg-slate-900/60 border border-slate-800/80 rounded-xl p-2.5">
                      <div className="flex items-center gap-2">
                        <Camera className="w-4 h-4 text-teal-400 shrink-0" />
                        <span className="text-xs text-slate-300">
                          {language === 'ru' ? 'Распознать показания с фото экрана глюкометра:' : 'Extract reading from meter screen photo:'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenOCR}
                        className="px-2.5 py-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/40 text-xs font-bold transition flex items-center gap-1 shrink-0"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{language === 'ru' ? 'Снимок экрана' : 'Take Photo'}</span>
                      </button>
                    </div>
                  )}

                  <input
                    type="text"
                    value={glucoseNotes}
                    onChange={(e) => setGlucoseNotes(e.target.value)}
                    placeholder={language === 'ru' ? 'Примечание к измерению (необязательно)...' : 'Measurement note (optional)...'}
                    className="w-full px-3 py-2 bg-[#111e28] border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-teal-500"
                  />

                  {/* ⏱️ Glucose Check Reminder Timer Option */}
                  <div className="mt-3 p-3 rounded-xl bg-[#111e28] border border-slate-800 space-y-2.5 shadow-sm">
                    <div 
                      onClick={() => setAutoSetTimer2h(!autoSetTimer2h)}
                      className="flex items-center justify-between cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-lg transition-colors ${autoSetTimer2h ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-500'}`}>
                          <Bell className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                            <span>{language === 'ru' ? 'Таймер замера сахара' : 'Glucose Check Timer'}</span>
                            {autoSetTimer2h && (
                              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                +{timerDurationMinutes === 60 ? '1ч' : timerDurationMinutes === 90 ? '1.5ч' : timerDurationMinutes === 120 ? '2ч' : `${timerDurationMinutes}м`}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {language === 'ru' ? 'Звуковое оповещение и напоминание о контрольном замере' : 'Sound alert & reminder for next check'}
                          </div>
                        </div>
                      </div>

                      <div className={`w-10 h-5 rounded-full transition-colors relative flex items-center px-0.5 ${autoSetTimer2h ? 'bg-amber-500' : 'bg-slate-700'}`}>
                        <div className={`w-4 h-4 rounded-full bg-white transition-transform ${autoSetTimer2h ? 'translate-x-5' : 'translate-x-0'}`} />
                      </div>
                    </div>

                    {autoSetTimer2h && (
                      <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] text-slate-400 font-medium">
                          {language === 'ru' ? 'Интервал напоминания:' : 'Reminder interval:'}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {[
                            { min: 60, label: '1 ч' },
                            { min: 90, label: '1.5 ч' },
                            { min: 120, label: '2 ч (стандарт)' },
                            { min: 180, label: '3 ч' }
                          ].map((item) => (
                            <button
                              key={item.min}
                              type="button"
                              onClick={() => setTimerDurationMinutes(item.min)}
                              className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                                timerDurationMinutes === item.min
                                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                                  : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700'
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: SHORT-ACTING INSULIN (КОРОТКИЙ ИНСУЛИН / БОЛЮС) */}
          {(activeTab === 'all' || activeTab === 'bolus') && (() => {
            const bolusNum = parseFloat(bolusUnits.replace(',', '.')) || 0;
            const bolusVol = calculateVolumeMl(bolusNum, bolusConcentration);
            const bolusVal = validateInsulinDose(bolusNum, 'bolus', bolusConcentration);

            return (
              <div
                className={`border rounded-2xl p-4 transition-colors duration-150 space-y-3 ${
                  includeBolus
                    ? 'bg-[#091117] border-indigo-500/60'
                    : 'bg-[#0b141c] border-slate-800 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 cursor-pointer min-w-0" onClick={() => setIncludeBolus(!includeBolus)}>
                    <div className={`p-1.5 rounded-lg shrink-0 ${includeBolus ? 'bg-indigo-500/20 text-indigo-400' : 'bg-slate-800 text-slate-500'}`}>
                      <Syringe className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-xs text-slate-200 block">
                        {language === 'ru' ? '2. Короткий инсулин (Болюс)' : '2. Rapid-acting Insulin (Bolus)'}
                      </span>
                      <span className="text-[10px] text-indigo-400 font-medium">
                        {language === 'ru' ? 'На еду / коррекцию' : 'For food / correction'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {includeBolus && (
                      <button
                        type="button"
                        onClick={() => {
                          setDirectoryRole('bolus');
                          setIsInsulinDirectoryOpen(true);
                        }}
                        className="flex items-center gap-1.5 text-xs font-extrabold text-white bg-indigo-600 hover:bg-indigo-500 border border-indigo-400/60 px-3 py-1.5 min-h-[36px] rounded-xl transition-colors duration-150 cursor-pointer shrink-0"
                        title={language === 'ru' ? 'Открыть справочник инсулинов' : 'Open insulin directory'}
                      >
                        <BookOpen className="w-3.5 h-3.5 text-indigo-100 shrink-0 stroke-[2.5]" />
                        <span>{language === 'ru' ? 'Справочник' : 'Registry'}</span>
                      </button>
                    )}
                    <button type="button" onClick={() => setIncludeBolus(!includeBolus)} className="flex items-center gap-1 text-xs font-semibold text-indigo-400 min-h-[36px] px-1">
                      {includeBolus ? (
                        <span className="flex items-center gap-1 text-indigo-400 font-bold">
                          <CheckSquare className="w-4 h-4 text-indigo-400" />
                          <span>{language === 'ru' ? 'Включено' : 'Included'}</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-slate-500">
                          <Square className="w-4 h-4" />
                          <span>{language === 'ru' ? 'Пропустить' : 'Skip'}</span>
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {includeBolus && (
                  <div className="space-y-3 pt-1">
                    {activeBolusInfo.hasActiveBolus && (
                      <div className="bg-amber-500/10 border border-amber-500/30 p-2.5 rounded-xl text-xs space-y-1 text-amber-200">
                        <div className="flex items-center justify-between font-bold">
                          <div className="flex items-center gap-1.5 text-amber-300">
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                            <span>{language === 'ru' ? 'Внимание: Активный болюс (< 3 ч)' : 'Warning: Active bolus (< 3 h)'}</span>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 bg-amber-500/20 rounded-md border border-amber-500/40 font-extrabold text-amber-300">
                            {activeBolusInfo.totalActiveUnits} {language === 'ru' ? 'ед. активно' : 'u. active'}
                          </span>
                        </div>
                        <p className="text-[10px] text-amber-300/90 leading-tight">
                          {language === 'ru'
                            ? `Предыдущий болюс был сделан ${formatHoursMinutesRu(activeBolusInfo.activeBoluses[0]?.elapsedMinutes || 0)} назад. Учитывайте остаточное действие во избежание передозировки!`
                            : `Previous bolus was given ${activeBolusInfo.activeBoluses[0]?.elapsedMinutes} min ago. Account for remaining active units to avoid hypoglycemia!`}
                        </p>
                      </div>
                    )}

                    {selectedBolusProduct && (
                      <div className="px-3 py-1.5 bg-indigo-950/40 border border-indigo-500/30 rounded-xl flex items-center justify-between">
                        <div className="text-xs font-bold text-indigo-200">
                          {selectedBolusProduct.tradeNameRu || selectedBolusProduct.tradeName}
                        </div>
                        <span className="text-[10px] text-indigo-300/80 font-medium">
                          {selectedBolusProduct.tradeName !== selectedBolusProduct.tradeNameRu ? selectedBolusProduct.tradeName : ''}
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          {language === 'ru' ? 'Доза короткого (ЕД)' : 'Bolus dose (Units)'}
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          value={bolusUnits}
                          onChange={(e) => setBolusUnits(e.target.value)}
                          className="w-full bg-[#111e28] border border-indigo-500/50 rounded-xl px-3 py-2 text-xl font-extrabold text-indigo-300 text-center focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          {language === 'ru' ? 'Препарат и концентрация' : 'Brand & Concentration'}
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={bolusBrand}
                            onChange={(e) => setBolusBrand(e.target.value)}
                            placeholder="НовоРапид / Хумалог"
                            className="w-full min-h-[40px] bg-[#111e28] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 font-semibold focus:outline-none focus:border-indigo-500"
                          />
                          <select
                            value={bolusConcentration}
                            onChange={(e) => setBolusConcentration(e.target.value)}
                            className="min-h-[40px] bg-[#111e28] border border-slate-700 rounded-xl px-2 py-2 text-[10px] font-bold text-indigo-300 focus:outline-none focus:border-indigo-500"
                          >
                            <option value="U-100">U-100</option>
                            <option value="U-200">U-200</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {bolusVal.warning && (
                      <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-[11px] text-amber-300 flex items-start gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
                        <span>{bolusVal.warning}</span>
                      </div>
                    )}

                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1 text-slate-300 font-semibold">
                          <Droplets className="w-3.5 h-3.5 text-indigo-400" />
                          {language === 'ru' ? 'Расчетный объем:' : 'Calculated volume:'}
                          <strong className="text-white ml-1">{bolusVol} мл</strong>
                        </span>
                        <span className="text-[10px] text-indigo-400 font-medium bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">
                          {bolusConcentration}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        {language === 'ru'
                          ? '⚠️ Важно: Вводите дозу строго в ЕДИНИЦАХ (ЕД) по шкале ручки. Не путайте единицы с миллилитрами!'
                          : '⚠️ Caution: Set your pen strictly in UNITS (U). Never inject milliliters!'}
                      </p>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-indigo-400" />
                        {language === 'ru' ? 'Место инъекции (для болюса рекомендуется живот)' : 'Injection site'}
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {['Живот (околопупочная)', 'Плечо (наружная)', 'Бедро (передняя)'].map((site) => (
                          <button
                            key={site}
                            type="button"
                            onClick={() => setBolusInjectionSite(site)}
                            className={`py-2 px-2 min-h-[36px] rounded-lg text-[10px] font-bold transition-colors truncate ${
                              bolusInjectionSite === site
                                ? 'bg-indigo-500 text-white'
                                : 'bg-[#111e28] text-slate-400 hover:text-slate-200 border border-slate-800'
                            }`}
                          >
                            {site.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* SECTION 3: LONG-ACTING INSULIN (ДЛИННЫЙ ИНСУЛИН / БАЗАЛЬНЫЙ) */}
          {(activeTab === 'all' || activeTab === 'basal') && (() => {
            const basalNum = parseFloat(basalUnits.replace(',', '.')) || 0;
            const basalVol = calculateVolumeMl(basalNum, basalConcentration);
            const basalVal = validateInsulinDose(basalNum, 'basal', basalConcentration);

            return (
              <div
                className={`border rounded-2xl p-4 transition-colors duration-150 space-y-3 ${
                  includeBasal
                    ? 'bg-[#091117] border-sky-500/60'
                    : 'bg-[#0b141c] border-slate-800 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 cursor-pointer min-w-0" onClick={() => setIncludeBasal(!includeBasal)}>
                    <div className={`p-1.5 rounded-lg shrink-0 ${includeBasal ? 'bg-sky-500/20 text-sky-400' : 'bg-slate-800 text-slate-500'}`}>
                      <Syringe className="w-4 h-4 transform rotate-90" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold text-xs text-slate-200 block">
                        {language === 'ru' ? '3. Длинный инсулин (Базальный)' : '3. Long-acting Insulin (Basal)'}
                      </span>
                      <span className="text-[10px] text-sky-400 font-medium">
                        {language === 'ru' ? 'Фоновый инсулин' : 'Background insulin'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {includeBasal && (
                      <button
                        type="button"
                        onClick={() => {
                          setDirectoryRole('basal');
                          setIsInsulinDirectoryOpen(true);
                        }}
                        className="flex items-center gap-1.5 text-xs font-extrabold text-white bg-sky-600 hover:bg-sky-500 border border-sky-400/60 px-3 py-1.5 min-h-[36px] rounded-xl transition-colors duration-150 cursor-pointer shrink-0"
                        title={language === 'ru' ? 'Открыть справочник инсулинов' : 'Open insulin directory'}
                      >
                        <BookOpen className="w-3.5 h-3.5 text-sky-100 shrink-0 stroke-[2.5]" />
                        <span>{language === 'ru' ? 'Справочник' : 'Registry'}</span>
                      </button>
                    )}
                    <button type="button" onClick={() => setIncludeBasal(!includeBasal)} className="flex items-center gap-1 text-xs font-semibold text-sky-400 min-h-[36px] px-1">
                      {includeBasal ? (
                        <span className="flex items-center gap-1 text-sky-400 font-bold">
                          <CheckSquare className="w-4 h-4 text-sky-400" />
                          <span>{language === 'ru' ? 'Включено' : 'Included'}</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-slate-500">
                          <Square className="w-4 h-4" />
                          <span>{language === 'ru' ? 'Пропустить' : 'Skip'}</span>
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {includeBasal && (
                  <div className="space-y-3 pt-1">
                    {activeBasalInfo.hasActiveBasal && (
                      <div className="bg-sky-500/10 border border-sky-500/30 p-2.5 rounded-xl text-xs space-y-1 text-sky-200">
                        <div className="flex items-center justify-between font-bold">
                          <div className="flex items-center gap-1.5 text-sky-300">
                            {activeBasalInfo.isLagPhase ? (
                              <Hourglass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            )}
                            <span>
                              {activeBasalInfo.isLagPhase
                                ? (language === 'ru'
                                    ? `Пауза 60 мин (старт через ${activeBasalInfo.lagMinutesRemaining} мин)`
                                    : `Pause 60 min (starts in ${activeBasalInfo.lagMinutesRemaining} min)`)
                                : (language === 'ru'
                                    ? `Базальный активен (~${Math.floor((activeBasalInfo.latestBasal?.actionMinutesRemaining || 0) / 60)} ч ост.)`
                                    : `Basal active (~${Math.floor((activeBasalInfo.latestBasal?.actionMinutesRemaining || 0) / 60)}h left)`)}
                            </span>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 bg-sky-500/20 rounded-md border border-sky-500/40 font-extrabold text-sky-300">
                            {activeBasalInfo.latestBasal?.originalUnits} {language === 'ru' ? 'ед.' : 'u.'}
                          </span>
                        </div>
                        <p className="text-[10px] text-sky-300/80 leading-tight">
                          {activeBasalInfo.isLagPhase
                            ? (language === 'ru'
                                ? `Укол сделан ${formatHoursMinutesRu(activeBasalInfo.latestBasal?.elapsedMinutes || 0)} назад. Включена пауза 60 минут перед началом отсчета 23-часового профиля.`
                                : `Injected ${activeBasalInfo.latestBasal?.elapsedMinutes}m ago. 60-min lag phase is active before 23h countdown starts.`)
                            : (language === 'ru'
                                ? `Предыдущий базальный инсулин работает стабильно (профиль 23 часа с учетом паузы 60 мин).`
                                : `Previous basal is working steadily (23h profile with 60m onset lag).`)}
                        </p>
                      </div>
                    )}

                    {selectedBasalProduct && (
                      <div className="px-3 py-1.5 bg-sky-950/40 border border-sky-500/30 rounded-xl flex items-center justify-between">
                        <div className="text-xs font-bold text-sky-200">
                          {selectedBasalProduct.tradeNameRu || selectedBasalProduct.tradeName}
                        </div>
                        <span className="text-[10px] text-sky-300/80 font-medium">
                          {selectedBasalProduct.tradeName !== selectedBasalProduct.tradeNameRu ? selectedBasalProduct.tradeName : ''}
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          {language === 'ru' ? 'Доза длинного (ЕД)' : 'Basal dose (Units)'}
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          value={basalUnits}
                          onChange={(e) => setBasalUnits(e.target.value)}
                          className="w-full bg-[#111e28] border border-sky-500/50 rounded-xl px-3 py-2 text-xl font-extrabold text-sky-300 text-center focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                          {language === 'ru' ? 'Препарат и концентрация' : 'Brand & Concentration'}
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={basalBrand}
                            onChange={(e) => setBasalBrand(e.target.value)}
                            placeholder="Лантус / Тресиба"
                            className="w-full min-h-[40px] bg-[#111e28] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 font-semibold focus:outline-none focus:border-sky-500"
                          />
                          <select
                            value={basalConcentration}
                            onChange={(e) => setBasalConcentration(e.target.value)}
                            className="min-h-[40px] bg-[#111e28] border border-slate-700 rounded-xl px-2 py-2 text-[10px] font-bold text-sky-300 focus:outline-none focus:border-sky-500"
                          >
                            <option value="U-100">U-100</option>
                            <option value="U-300">U-300</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {basalVal.warning && (
                      <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-[11px] text-amber-300 flex items-start gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
                        <span>{basalVal.warning}</span>
                      </div>
                    )}

                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1 text-slate-300 font-semibold">
                          <Droplets className="w-3.5 h-3.5 text-sky-400" />
                          {language === 'ru' ? 'Расчетный объем:' : 'Calculated volume:'}
                          <strong className="text-white ml-1">{basalVol} мл</strong>
                        </span>
                        <span className="text-[10px] text-sky-400 font-medium bg-sky-500/10 px-1.5 py-0.5 rounded border border-sky-500/20">
                          {basalConcentration}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        {language === 'ru'
                          ? '⚠️ Важно: Вводите дозу строго в ЕДИНИЦАХ (ЕД) по шкале ручки. Не путайте единицы с миллилитрами!'
                          : '⚠️ Caution: Set your pen strictly in UNITS (U). Never inject milliliters!'}
                      </p>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-sky-400" />
                        {language === 'ru' ? 'Место инъекции (для базального рекомендуется бедро/ягодицы)' : 'Injection site'}
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {['Бедро (переднебоковая)', 'Ягодица (верхненаружная)', 'Плечо (наружная)'].map((site) => (
                          <button
                            key={site}
                            type="button"
                            onClick={() => setBasalInjectionSite(site)}
                            className={`py-2 px-2 min-h-[36px] rounded-lg text-[10px] font-bold transition-colors truncate ${
                              basalInjectionSite === site
                                ? 'bg-sky-500 text-white'
                                : 'bg-[#111e28] text-slate-400 hover:text-slate-200 border border-slate-800'
                            }`}
                          >
                            {site.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* SECTION 4: FOOD ENTRY */}
          {(activeTab === 'all' || activeTab === 'food') && (
            <>
              <div
              className={`border rounded-2xl p-4 transition-colors duration-150 space-y-3 ${
                includeFood
                  ? 'bg-[#091117] border-amber-500/60'
                  : 'bg-[#0b141c] border-slate-800 opacity-75'
              }`}
            >
              <div className="flex items-center justify-between cursor-pointer" onClick={() => setIncludeFood(!includeFood)}>
                <div className="flex items-center gap-2">
                  <div className={`p-1.5 rounded-lg ${includeFood ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-500'}`}>
                    <Utensils className="w-4 h-4" />
                  </div>
                  <span className="font-bold text-xs text-slate-200">
                    {language === 'ru' ? '4. Прием пищи & ХЕ' : '4. Food intake & Bread Units'}
                  </span>
                </div>
                <button type="button" className="flex items-center gap-1 text-xs font-semibold text-amber-400">
                  {includeFood ? (
                    <span className="flex items-center gap-1 text-amber-400 font-bold">
                      <CheckSquare className="w-4 h-4 text-amber-400" />
                      <span>{language === 'ru' ? 'Включено' : 'Included'}</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-slate-500">
                      <Square className="w-4 h-4" />
                      <span>{language === 'ru' ? 'Пропустить' : 'Skip'}</span>
                    </span>
                  )}
                </button>
              </div>

              {includeFood && (
                <div className="space-y-3 pt-1">
                  {/* Food Search & Selection Input Window */}
                  <div className="relative" ref={foodSearchContainerRef}>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                      <span className="flex items-center gap-1.5 font-bold text-amber-300">
                        <Utensils className="w-3.5 h-3.5 text-amber-400" />
                        <span>{language === 'ru' ? 'Поиск и добавление продуктов:' : 'Search and add foods:'}</span>
                      </span>
                      <span className="text-[10px] text-amber-400/90 font-mono flex items-center gap-1">
                        <Search className="w-3 h-3 text-amber-400" />
                        <span>{language === 'ru' ? 'от 2 букв — база' : '2+ chars — DB'}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="text"
                          value={foodSearchInput}
                          onKeyDown={handleSearchInputKeyDown}
                          onFocus={() => {
                            if (foodSearchInput.trim().length >= 2) {
                              setIsFoodDropdownDismissed(false);
                            }
                          }}
                          onChange={(e) => {
                            setFoodSearchInput(e.target.value);
                            setIsFoodDropdownDismissed(false);
                            setActiveDropdownIndex(-1);
                          }}
                          placeholder={language === 'ru' ? 'Начните вводить: гречка, яблоко, курица, хлеб...' : 'Search food: buckwheat, apple, chicken, bread...'}
                          className="w-full pl-9 pr-8 py-2.5 bg-[#111e28] border border-slate-800 focus:border-amber-500 rounded-xl text-xs text-slate-200 focus:outline-none shadow-inner transition"
                        />
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        {foodSearchInput && (
                          <button
                            type="button"
                            onClick={() => {
                              setFoodSearchInput('');
                              setIsFoodDropdownDismissed(true);
                            }}
                            className="p-1 text-slate-400 hover:text-white absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {foodSearchInput.trim() && (
                        <button
                          type="button"
                          onClick={handleAddCustomProductFromInput}
                          className="px-3 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-bold transition flex items-center gap-1 shrink-0 cursor-pointer"
                          title={language === 'ru' ? 'Добавить как свой продукт' : 'Add custom item'}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{language === 'ru' ? 'Добавить' : 'Add'}</span>
                        </button>
                      )}
                    </div>

                    {/* Autocomplete Dropdown Menu from Food Database */}
                    {showFoodDropdown && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-[#0c151e] border border-amber-500/50 rounded-2xl shadow-2xl overflow-hidden ring-1 ring-amber-500/30">
                        <div className="flex items-center justify-between px-3 py-1.5 bg-amber-500/15 border-b border-amber-500/25 text-[11px] font-bold text-amber-300">
                          <span className="flex items-center gap-1.5">
                            <Utensils className="w-3.5 h-3.5 text-amber-400" />
                            <span>
                              {language === 'ru'
                                ? `База продуктов: найдено ${matchingFoodItems.length}`
                                : `Food Database: ${matchingFoodItems.length} found`}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsFoodDropdownDismissed(true)}
                            className="p-1 rounded text-slate-400 hover:text-white transition cursor-pointer"
                            title={language === 'ru' ? 'Закрыть меню' : 'Close'}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="max-h-60 overflow-y-auto divide-y divide-slate-800/70 scrollbar-thin scrollbar-thumb-amber-500/40">
                          {matchingFoodItems.length > 0 ? (
                            matchingFoodItems.map((item, idx) => {
                              const isHighlighted = idx === activeDropdownIndex;
                              const xeVal = item.xe_per_100g || (item.carbs_per_100g ? parseFloat((item.carbs_per_100g / (profile.carbsPerXE || 12)).toFixed(1)) : 0);
                              return (
                                <div
                                  key={item.id || `food-${idx}`}
                                  onMouseDown={(e) => {
                                    e.preventDefault(); // prevent blur before selection
                                    handleSelectFoodItem(item);
                                  }}
                                  onMouseEnter={() => setActiveDropdownIndex(idx)}
                                  className={`p-2.5 cursor-pointer transition flex items-center justify-between gap-2 ${
                                    isHighlighted
                                      ? 'bg-amber-500/25 text-white ring-1 ring-inset ring-amber-400/40'
                                      : 'hover:bg-amber-500/15 text-slate-200'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-xs font-black text-amber-200">
                                        {item.name}
                                      </span>
                                      {item.category && (
                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                                          {item.category}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-x-2.5 gap-y-0.5 text-[10.5px] text-slate-400 mt-1 flex-wrap font-mono">
                                      <span className="text-amber-400 font-bold">
                                        🍞 {item.carbs_per_100g}г угл.
                                      </span>
                                      <span>•</span>
                                      <span className="text-emerald-400 font-bold">
                                        🥖 {xeVal.toFixed(1)} ХЕ
                                      </span>
                                      <span>•</span>
                                      <span>🔥 {item.kcal_per_100g} ккал</span>
                                      {item.gi > 0 && (
                                        <>
                                          <span>•</span>
                                          <span className="text-sky-400 font-semibold">⚡ ГИ {item.gi}</span>
                                        </>
                                      )}
                                      {item.default_portion_g > 0 && (
                                        <span className="text-slate-500 text-[10px]">
                                          (порция {item.default_portion_g}г)
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-500/50 text-[10.5px] font-bold text-amber-300 shadow-xs transition">
                                    <Plus className="w-3 h-3" />
                                    <span>{language === 'ru' ? 'Выбрать' : 'Select'}</span>
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <div className="p-3 text-center text-xs text-slate-400">
                              {language === 'ru'
                                ? 'В базе совпадений не найдено. Нажмите «Добавить», чтобы зафиксировать своё блюдо.'
                                : 'No matching foods found. Click "Add" to add your custom food.'}
                            </div>
                          )}
                        </div>

                        <div className="px-3 py-1 bg-[#060c12] border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500">
                          <span>
                            {language === 'ru'
                              ? 'Нажмите на продукт для добавления в список'
                              : 'Click product to add to meal list'}
                          </span>
                          <span className="hidden sm:inline font-mono text-[9px] text-slate-400">
                            Esc — закрыть
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Selected Products List with Individual Weight Editing */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                      <span className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-amber-400" />
                        <span>
                          {language === 'ru'
                            ? `Выбранные продукты (${selectedFoodProducts.length}):`
                            : `Selected foods (${selectedFoodProducts.length}):`}
                        </span>
                      </span>
                      {selectedFoodProducts.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearAllProducts}
                          className="text-[11px] text-slate-400 hover:text-rose-400 transition cursor-pointer flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{language === 'ru' ? 'Очистить' : 'Clear'}</span>
                        </button>
                      )}
                    </div>

                    {selectedFoodProducts.length > 0 ? (
                      <div className="space-y-2">
                        {selectedFoodProducts.map((p) => {
                          const w = p.weight > 0 ? p.weight : 0;
                          const pCarbs = parseFloat(((p.carbsPer100g * w) / 100).toFixed(1));
                          const pXE = parseFloat((pCarbs / (profile.carbsPerXE || 12)).toFixed(1));
                          const pKcal = Math.round((p.kcalPer100g * w) / 100);

                          return (
                            <div
                              key={p.id}
                              className="p-3 bg-[#111e28] border border-amber-500/30 rounded-xl space-y-2 hover:border-amber-500/50 transition shadow-sm"
                            >
                              {/* Top row: Name, Category, Remove Button */}
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-black text-amber-200">
                                      {p.name}
                                    </span>
                                    {p.category && (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                                        {p.category}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                    {p.carbsPer100g}г угл / 100г • {p.kcalPer100g} ккал
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleRemoveProduct(p.id)}
                                  className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition cursor-pointer"
                                  title={language === 'ru' ? 'Удалить этот продукт' : 'Remove product'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Bottom row: Inline Weight Editing & Nutrition metrics */}
                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80 flex-wrap">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11px] font-bold text-slate-300">
                                    {language === 'ru' ? 'Вес:' : 'Weight:'}
                                  </span>

                                  <button
                                    type="button"
                                    onClick={() => handleUpdateItemWeight(p.id, Math.max(10, p.weight - 10))}
                                    className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center font-bold text-xs cursor-pointer active:scale-95 transition"
                                  >
                                    -
                                  </button>

                                  <div className="relative">
                                    <input
                                      type="number"
                                      min="1"
                                      max="3000"
                                      step="5"
                                      value={p.weight || ''}
                                      onChange={(e) => handleUpdateItemWeight(p.id, parseFloat(e.target.value) || 0)}
                                      className="w-16 px-1 py-1 text-center bg-[#091117] border border-amber-500/40 rounded-lg text-xs font-black text-amber-300 focus:outline-none focus:border-amber-400"
                                    />
                                    <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none">
                                      {language === 'ru' ? 'г' : 'g'}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleUpdateItemWeight(p.id, p.weight + 10)}
                                    className="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center font-bold text-xs cursor-pointer active:scale-95 transition"
                                  >
                                    +
                                  </button>

                                  {/* Quick weight chips */}
                                  <div className="flex items-center gap-1 ml-1">
                                    {[50, 100, 150, 200].map((w) => (
                                      <button
                                        key={w}
                                        type="button"
                                        onClick={() => handleUpdateItemWeight(p.id, w)}
                                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition cursor-pointer ${
                                          p.weight === w
                                            ? 'bg-amber-500/30 text-amber-300 border-amber-500/50 shadow-xs'
                                            : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                                        }`}
                                      >
                                        {w}г
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 text-[11px] font-mono ml-auto">
                                  <span className="text-amber-400 font-extrabold">
                                    🍞 {pCarbs.toFixed(1)} г
                                  </span>
                                  <span>•</span>
                                  <span className="text-emerald-400 font-black">
                                    🥖 {pXE.toFixed(1)} ХЕ
                                  </span>
                                  <span>•</span>
                                  <span className="text-slate-400 text-[10px]">
                                    🔥 {pKcal} ккал
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-3 text-center rounded-xl border border-dashed border-slate-800 text-slate-400 text-xs bg-[#111e28]/40">
                        {language === 'ru'
                          ? '👆 Введите название в окне выше и выберите один или несколько продуктов из базы'
                          : '👆 Type above and select one or more foods from the database'}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            {activeTab === 'food' && renderDateTimeSelector()}
          </>
        )}
        </div>

        {/* UNIFIED SAVE BUTTON ("За одно сохранение") */}
        <div className="p-4 bg-[#091117] border-t border-slate-800 space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={(e) => handleSaveSimultaneously(e)}
            disabled={effectiveActiveCount === 0}
            className={`w-full py-3.5 px-4 font-black rounded-2xl shadow-xl transition flex items-center justify-center gap-2 active:scale-98 ${
              effectiveActiveCount > 0
                ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-indigo-500 text-slate-950 shadow-teal-500/25 hover:brightness-110'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Check className="w-5 h-5 stroke-[3]" />
            <span className="text-sm font-bold">
              {getSaveButtonText()}
            </span>
          </button>
          
          <div className="text-center text-[11px] text-slate-400 font-medium">
            {activeTab === 'all' 
              ? (language === 'ru' 
                  ? '💡 Все отмеченные записи будут зафиксированы одновременно на указанную дату и время' 
                  : '💡 All marked entries will be recorded simultaneously at the specified date and time')
              : (language === 'ru' 
                  ? '💡 Будет сохранена выбранная запись на указанную дату и время' 
                  : '💡 The selected entry will be saved at the specified date and time')}
          </div>
        </div>
      </div>

      {/* INSULIN REGISTRY DIRECTORY MODAL */}
      <InsulinDirectoryModal
        isOpen={isInsulinDirectoryOpen}
        onClose={() => setIsInsulinDirectoryOpen(false)}
        initialCategory={directoryRole === 'bolus' ? 'rapid' : 'long'}
        onSelectProduct={(product) => {
          if (directoryRole === 'bolus') {
            setSelectedBolusProduct(product);
            const brandName = product.tradeNameRu || product.tradeName;
            setBolusBrand(brandName);
            setBolusConcentration(product.concentration || 'U-100');
            InsulinService.saveUserProfile({
              id: 'user-profile-bolus',
              userId: 'current-user',
              role: 'bolus',
              insulinProductId: product.id,
              tradeName: brandName,
              category: product.category,
              concentration: product.concentration || 'U-100',
              unitsPerMl: product.concentration === 'U-200' ? 200 : product.concentration === 'U-300' ? 300 : 100,
              penStepUnits: 1.0,
              preferredDevice: product.deliveryDevices?.[0] || 'FlexPen',
              preferredSites: ['abdomen', 'arm'],
              isActive: true,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          } else {
            setSelectedBasalProduct(product);
            const brandName = product.tradeNameRu || product.tradeName;
            setBasalBrand(brandName);
            setBasalConcentration(product.concentration || 'U-100');
            InsulinService.saveUserProfile({
              id: 'user-profile-basal',
              userId: 'current-user',
              role: 'basal',
              insulinProductId: product.id,
              tradeName: brandName,
              category: product.category,
              concentration: product.concentration || 'U-100',
              unitsPerMl: product.concentration === 'U-200' ? 200 : product.concentration === 'U-300' ? 300 : 100,
              penStepUnits: 1.0,
              preferredDevice: product.deliveryDevices?.[0] || 'SoloStar',
              preferredSites: ['thigh', 'buttock'],
              isActive: true,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            });
          }
        }}
      />

    </div>
  );
};
