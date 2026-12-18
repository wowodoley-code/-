import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  X,
  TrendingDown,
  TrendingUp,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Utensils,
  Syringe,
  ShieldAlert,
  RotateCcw,
  Sparkles,
  Info,
  Calendar,
  Layers,
  Sliders,
  ChevronRight,
  ShieldCheck,
  Zap,
  Radio,
  BookOpen,
  ArrowRight,
  RefreshCw,
  Play,
  Pause,
  Target,
  ChevronLeft,
  Moon,
  Sun,
  MoveHorizontal,
  Eye,
  Bot,
  Check,
  HeartPulse,
  Footprints,
  Dumbbell,
  Flame,
  Trash2,
  Plus,
  Move,
  Bell,
  BellOff,
  Timer,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { GlucoseReading, FoodLog, InsulinLog, UserProfile } from '../types';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import {
  PhysicalActivitySession,
  getGoogleFitState,
  getSavedActivitySessions,
  saveActivitySessions,
  setGoogleFitConnected,
  setIncludeActivityInForecast,
  syncGoogleFitData,
  getLocalDateIso,
  buildSessionTimestampMs,
  resolveSessionStartMs,
} from '../utils/googleFitService';
import {
  getActiveSensorActivityForForecast,
  getMotionActivitySettings,
  getMotionActivityState,
  requestAccelerometerPermission,
  saveMotionActivitySettings,
  setManualActivityLock,
  simulateMotionActivity,
  startMotionDetection,
  stopMotionDetection,
  subscribeToMotionActivity,
  MotionActivitySettings,
  MotionActivityState,
} from '../utils/motionActivityDetector';
import { loadSportActivities } from './calories/calorieStorage';
import { ErrorBoundary } from './ErrorBoundary';
import { AddEntryModal } from './AddEntryModal';
import {
  HypoTrendAlertSettings,
  HypoTrendAnalysisResult,
  loadHypoTrendSettings,
  saveHypoTrendSettings,
  triggerHypoTrendNotification,
  scheduleHypo15MinRecheckTimer,
  evaluateActivityHypoRiskAndSnackAdvice,
} from '../utils/hypoTrendAlert';

export interface PredictedGlucoseDynamicsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentGlucose: number;
  latestGlucoseTime?: string;
  calculatorMealTime?: string;
  targetGlucose: number;
  targetMin?: number;
  targetMax?: number;
  totalXE: number;
  effectiveUK: number;
  baseProfileUK?: number;
  calculatedBasalUK?: number;
  useBasalUK?: boolean;
  isf: number;
  recommendedBolus: number;
  mealBolus: number;
  correctionBolus: number;
  activeIOB: number;
  bolusBrand: string;
  basalBrand: string;
  dailyBasalUnits: number;
  glucoseReadings?: GlucoseReading[];
  foodLogs?: FoodLog[];
  insulinLogs?: InsulinLog[];
  calculatorItems?: any[];
  profile?: UserProfile;
  onUpdateProfile?: (profile: UserProfile) => void;
  onOpenAddModal?: () => void;
  onAddGlucose?: (reading: Omit<GlucoseReading, 'id'>) => void;
  onAddFood?: (log: Omit<FoodLog, 'id'> & { id?: string }) => void;
  onAddInsulin?: (log: Omit<InsulinLog, 'id'>) => void;
}

type CarbSpeed = 'fast' | 'medium' | 'slow';
type ActiveTab = 'chart' | 'table' | 'kinetics' | 'activity';
type DataSourceMode = 'diary_realtime' | 'scenario_modeling';

export const PredictedGlucoseDynamicsModal: React.FC<PredictedGlucoseDynamicsModalProps> = ({
  isOpen,
  onClose,
  currentGlucose: initialGlucoseProp,
  latestGlucoseTime: initialGlucoseTimeProp,
  calculatorMealTime,
  targetGlucose: initialTargetProp,
  targetMin = 4.0,
  targetMax = 7.8,
  totalXE: initialXEProp,
  effectiveUK,
  baseProfileUK: baseProfileUKProp,
  calculatedBasalUK: calculatedBasalUKProp,
  useBasalUK: useBasalUKProp,
  isf,
  recommendedBolus: initialBolusProp,
  mealBolus: _mealBolusProp,
  correctionBolus: _correctionBolusProp,
  activeIOB: initialIOBProp,
  bolusBrand,
  basalBrand,
  dailyBasalUnits,
  glucoseReadings = [],
  foodLogs = [],
  insulinLogs = [],
  calculatorItems = [],
  profile,
  onUpdateProfile,
  onOpenAddModal,
  onAddGlucose,
  onAddFood,
  onAddInsulin,
}) => {
  const [isLocalAddEntryOpen, setIsLocalAddEntryOpen] = useState<boolean>(false);
  const { language } = useTranslation();
  const isEn = language === 'en';
  const { theme } = useTheme();
  const isLight = theme === 'light';

  // Real-time ticking clock (updates every second when modal is open)
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    if (!isOpen) return;
    setNow(new Date());
    const interval = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, [isOpen]);

  // Helper to safely parse any timestamp (Date, number, string)
  const parseTimestamp = (val: any): number => {
    if (!val) return 0;
    if (typeof val === 'number') return val;
    if (val instanceof Date) return val.getTime();
    const parsed = new Date(val).getTime();
    return isNaN(parsed) ? 0 : parsed;
  };

  // Helper to extract Carbohydrate / Bread Units (XE) from a food log
  const getMealXE = (log: any): number => {
    if (!log) return 0;
    if (typeof log.totalXE === 'number' && log.totalXE > 0) return log.totalXE;
    if (typeof log.breadUnits === 'number' && log.breadUnits > 0) return log.breadUnits;
    if (typeof log.xe === 'number' && log.xe > 0) return log.xe;
    const carbsVal = log.totalCarbs ?? log.carbsGrams ?? log.carbs ?? 0;
    if (typeof carbsVal === 'number' && carbsVal > 0) return parseFloat((carbsVal / 12).toFixed(2));
    if (Array.isArray(log.items) && log.items.length > 0) {
      const sumXE = log.items.reduce((acc: number, it: any) => acc + (Number(it.xe) || (Number(it.carbs) ? Number(it.carbs) / 12 : 0) || 0), 0);
      if (sumXE > 0) return parseFloat(sumXE.toFixed(2));
    }
    return 0;
  };

  // Helper to infer meal digestibility (скорость усваиваемости, гликемический индекс и влияние белков/жиров)
  const inferMealDigestibility = (
    mealOrItems: any,
    fallbackSpeed: CarbSpeed = 'medium'
  ): { speed: CarbSpeed; gi: number; fatProteinDelayMin: number; labelRu: string } => {
    let itemsList: any[] = [];
    let textToAnalyze = '';
    let totalFatsG = 0;
    let totalProteinsG = 0;

    if (Array.isArray(mealOrItems)) {
      itemsList = mealOrItems;
    } else if (mealOrItems && typeof mealOrItems === 'object') {
      if (Array.isArray(mealOrItems.items)) itemsList = mealOrItems.items;
      textToAnalyze = `${mealOrItems.foodName || ''} ${mealOrItems.name || ''} ${mealOrItems.dishComposition || ''} ${mealOrItems.notes || ''}`.toLowerCase();
      totalFatsG = Number(mealOrItems.totalFats ?? mealOrItems.fatGrams ?? mealOrItems.fats ?? 0);
      totalProteinsG = Number(mealOrItems.totalProteins ?? mealOrItems.proteinGrams ?? mealOrItems.proteins ?? 0);
    }

    if (itemsList.length > 0) {
      itemsList.forEach((it) => {
        textToAnalyze += ` ${it.name || ''}`.toLowerCase();
        totalFatsG += Number(it.fats ?? (it.fatsPer100g && it.weightGrams ? (it.fatsPer100g * it.weightGrams) / 100 : 0));
        totalProteinsG += Number(it.proteins ?? (it.proteinsPer100g && it.weightGrams ? (it.proteinsPer100g * it.weightGrams) / 100 : 0));
      });
    }

    const fastKeywords = [
      'сок', 'сахар', 'мед', 'мёд', 'глюкоз', 'сироп', 'конфет', 'шоколад молоч', 'банан',
      'виноград', 'арбуз', 'дыня', 'белый хлеб', 'батон', 'булочк', 'выпечк', 'пюре', 'картофель фри',
      'кукуруз', 'рис белый', 'манка', 'газировк', 'кола', 'варень', 'джем', 'печень', 'торт', 'пирожн', 'финик', 'изюм'
    ];
    const slowKeywords = [
      'макарон', 'паста', 'спагетт', 'чечевиц', 'фасоль', 'нут', 'горох', 'боб', 'перловк', 'булгур', 'киноа',
      'овощ', 'салат', 'капуст', 'огурц', 'помидор', 'томат', 'кабачок', 'брокколи', 'гриб',
      'творог', 'сыр', 'кефир', 'йогурт', 'молоко', 'сметан', 'сливк', 'мясо', 'куриц', 'индейк', 'говядин',
      'свинин', 'рыба', 'лосось', 'яйц', 'омлет', 'орех', 'миндаль', 'грецк', 'авокадо', 'яблок', 'груш',
      'ягод', 'черник', 'клубник', 'малин', 'вишн', 'горький шоколад', 'отруб'
    ];

    let explicitGIs: number[] = [];
    itemsList.forEach((it) => {
      const g = Number(it.gi);
      if (!isNaN(g) && g > 0) explicitGIs.push(g);
    });

    let avgGI = 55;
    if (explicitGIs.length > 0) {
      avgGI = Math.round(explicitGIs.reduce((a, b) => a + b, 0) / explicitGIs.length);
    } else {
      let fastMatches = 0;
      let slowMatches = 0;
      fastKeywords.forEach((kw) => { if (textToAnalyze.includes(kw)) fastMatches++; });
      slowKeywords.forEach((kw) => { if (textToAnalyze.includes(kw)) slowMatches++; });

      if (fastMatches > slowMatches && fastMatches > 0) {
        avgGI = 74;
      } else if (slowMatches > fastMatches && slowMatches > 0) {
        avgGI = 38;
      } else {
        avgGI = fallbackSpeed === 'fast' ? 72 : fallbackSpeed === 'slow' ? 38 : 55;
      }
    }

    const fatProteinDelayMin = Math.min(60, Math.round(totalFatsG * 1.5 + totalProteinsG * 0.6));
    let speed: CarbSpeed = 'medium';
    if (avgGI >= 65 && fatProteinDelayMin < 25) {
      speed = 'fast';
    } else if (avgGI < 45 || fatProteinDelayMin >= 30) {
      speed = 'slow';
    } else {
      speed = fallbackSpeed;
    }

    const labelRu = speed === 'fast'
      ? `Быстрое (ГИ ${avgGI})`
      : speed === 'slow'
      ? `Медленное (ГИ ${avgGI}${fatProteinDelayMin > 0 ? `, БЖУ +${fatProteinDelayMin}м` : ''})`
      : `Среднее (ГИ ${avgGI})`;

    return { speed, gi: avgGI, fatProteinDelayMin, labelRu };
  };

  // Helper to format timestamp to HH:MM
  const formatTime = (val: any): string => {
    if (!val) return '';
    const ts = parseTimestamp(val);
    if (!ts) return '';
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  // Helper to convert HH:MM string (or ISO/timestamp) into milliseconds for today
  const parseTimeToMs = (timeStr?: string, fallbackMs: number = Date.now()): number => {
    if (!timeStr) return fallbackMs;
    if (timeStr.includes('T')) {
      const t = new Date(timeStr).getTime();
      if (!isNaN(t) && t > 0) return t;
    }
    const parts = timeStr.trim().split(':');
    if (parts.length >= 2) {
      const hours = parseInt(parts[0], 10);
      const minutes = parseInt(parts[1], 10);
      if (!isNaN(hours) && !isNaN(minutes)) {
        const d = new Date(fallbackMs || Date.now());
        d.setHours(hours, minutes, 0, 0);
        return d.getTime();
      }
    }
    const t = new Date(timeStr).getTime();
    return isNaN(t) || t <= 0 ? fallbackMs : t;
  };

  // Helper to shift HH:MM by delta minutes
  const shiftTimeMinutes = (timeStr: string, deltaMin: number): string => {
    const ms = parseTimeToMs(timeStr);
    const shifted = new Date(ms + deltaMin * 60000);
    return `${String(shifted.getHours()).padStart(2, '0')}:${String(shifted.getMinutes()).padStart(2, '0')}`;
  };

  // 0. ГОРИЗОНТ ГРАФИКА ДИНАМИКИ:
  // • Будущий прогноз: СТРОГО МАКСИМУМ НА 5 ЧАСОВ (+300 минут от текущего времени СЕЙЧАС).
  // • Остальной график (до СЕЙЧАС): уже совершённая история (прошедшие часы суток и предыдущий контекст)
  //   со всеми фактическими замерами сахара, уколами (болюс и база), приёмами пищи (ХЕ), физ. активностью и другими отметками.
  const MAX_FUTURE_HOURS = 5;
  const MAX_FUTURE_MINUTES = MAX_FUTURE_HOURS * 60; // 300 мин (максимум 5 часов вперёд)

  const todayStartMs = useMemo(() => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, [now]);

  const nowAlignedMs = useMemo(() => {
    return Math.floor(now.getTime() / (5 * 60 * 1000)) * (5 * 60 * 1000);
  }, [now]);

  const [activitySessions, setLocalActivitySessions] = useState<PhysicalActivitySession[]>(() => {
    return getSavedActivitySessions().filter(
      (s) => s.id !== 'gf-dual-curve-preview' && s.id !== 'gf-test-curve-session'
    );
  });

  // Будущий график заканчивается через +5 часов от текущего момента,
  // а если на сегодня внесены физические нагрузки Google Fit на более позднее время (например, 12:00, 15:00, 16:00, 18:00),
  // горизонт графика автоматически включает их полностью вместе с фазой восстановления
  const dayEndMs = useMemo(() => {
    let baseEndMs = nowAlignedMs + MAX_FUTURE_MINUTES * 60 * 1000;
    const endOfTodayLimitMs = todayStartMs + 28 * 3600 * 1000;
    activitySessions.forEach((s) => {
      const startMs = resolveSessionStartMs(s, now);
      const endWithRecoveryMs = startMs + (Math.max(15, s.durationMin) + 120) * 60 * 1000;
      if (startMs >= todayStartMs - 24 * 3600 * 1000 && endWithRecoveryMs <= endOfTodayLimitMs) {
        if (endWithRecoveryMs > baseEndMs) {
          baseEndMs = endWithRecoveryMs;
        }
      }
    });
    return Math.ceil(baseEndMs / (5 * 60 * 1000)) * (5 * 60 * 1000);
  }, [nowAlignedMs, MAX_FUTURE_MINUTES, todayStartMs, activitySessions, now]);

  // Начало совершённого (прошлого) графика: включает все текущие сутки от 00:00 и минимум 19 часов прошлой истории до СЕЙЧАС,
  // а при наличии записей или физических нагрузок Google Fit за вчерашние сутки — захватывает их строго по дате и времени
  const dayStartMs = useMemo(() => {
    const minPast19hMs = Math.floor((nowAlignedMs - 19 * 3600 * 1000) / (3600 * 1000)) * (3600 * 1000);
    let baseStartMs = Math.min(todayStartMs, minPast19hMs);
    const lookbackLimitMs = todayStartMs - 24 * 3600 * 1000;

    const allTimestamps: number[] = [];
    glucoseReadings.forEach((r) => {
      if (r?.timestamp) allTimestamps.push(parseTimestamp(r.timestamp));
    });
    foodLogs.forEach((f) => {
      if (f?.timestamp) allTimestamps.push(parseTimestamp(f.timestamp));
    });
    insulinLogs.forEach((i) => {
      if (i?.timestamp) allTimestamps.push(parseTimestamp(i.timestamp));
    });
    activitySessions.forEach((s) => {
      const sMs = resolveSessionStartMs(s, now);
      if (sMs > 0) allTimestamps.push(sMs);
    });

    const earlierLogs = allTimestamps.filter((ts) => ts >= lookbackLimitMs && ts < baseStartMs);
    if (earlierLogs.length > 0) {
      const earliestLogMs = Math.min(...earlierLogs);
      const alignedEarliest = Math.floor((earliestLogMs - 60 * 60 * 1000) / (3600 * 1000)) * (3600 * 1000);
      baseStartMs = Math.max(lookbackLimitMs, Math.min(baseStartMs, alignedEarliest));
    }

    return Math.floor(baseStartMs / (5 * 60 * 1000)) * (5 * 60 * 1000);
  }, [todayStartMs, nowAlignedMs, glucoseReadings, foodLogs, insulinLogs, activitySessions, now]);

  const totalDayMinutes = useMemo(() => {
    return Math.max(360, Math.round((dayEndMs - dayStartMs) / 60000));
  }, [dayEndMs, dayStartMs]);

  // Все замеры сахара за совершённый период и окно графика, отсортированные хронологически
  const dayGlucoseReadings = useMemo(() => {
    const validFromDiary = glucoseReadings
      .filter((r) => r && typeof r.value === 'number' && r.value > 0 && r.timestamp)
      .sort((a, b) => parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp));
    const latestFromDiary = validFromDiary[validFromDiary.length - 1] || null;
    const list = [...validFromDiary];

    // Только если передан явный замер с известным фактическим временем замера
    if (
      initialGlucoseProp > 0 &&
      initialGlucoseTimeProp &&
      (!latestFromDiary || Math.abs(parseTimestamp(initialGlucoseTimeProp) - parseTimestamp(latestFromDiary.timestamp)) > 60000)
    ) {
      list.push({
        id: 'prop-latest-reading',
        timestamp: initialGlucoseTimeProp,
        value: initialGlucoseProp,
      } as any);
    }

    const filtered = list.filter((r) => {
      if (!r || typeof r.value !== 'number' || r.value <= 0 || !r.timestamp) return false;
      const ms = parseTimestamp(r.timestamp);
      return ms >= dayStartMs - 60 * 60 * 1000 && ms <= dayEndMs;
    });
    return filtered.sort((a, b) => parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp));
  }, [glucoseReadings, initialGlucoseProp, initialGlucoseTimeProp, dayStartMs, dayEndMs]);

  // Последний замер сахара строго ДО начала окна графика (для неизменной стартовой базы до первого замера суток)
  const priorReadingBeforeWindow = useMemo(() => {
    const earlier = glucoseReadings
      .filter(
        (r) =>
          r &&
          typeof r.value === 'number' &&
          r.value > 0 &&
          r.timestamp &&
          parseTimestamp(r.timestamp) < dayStartMs
      )
      .sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp));
    return earlier[0] || null;
  }, [glucoseReadings, dayStartMs]);

  // Замеры за период с уникальными минутными смещениями (чтобы близкие по времени замеры никогда не перезаписывали друг друга)
  const dayReadingsWithOffsets = useMemo(() => {
    let lastAssignedMin = -999999;
    return dayGlucoseReadings.map((r) => {
      const rMs = parseTimestamp(r.timestamp);
      const rawMin = Math.max(0, Math.min(totalDayMinutes, Math.round((rMs - dayStartMs) / 60000)));
      const assignedMinOffset =
        rawMin <= lastAssignedMin ? Math.min(totalDayMinutes, lastAssignedMin + 1) : rawMin;
      lastAssignedMin = assignedMinOffset;
      return {
        ...r,
        rawMinOffset: rawMin,
        assignedMinOffset,
        effectiveMs: dayStartMs + assignedMinOffset * 60000,
      };
    });
  }, [dayGlucoseReadings, dayStartMs, totalDayMinutes]);

  // Все приёмы пищи за совершённый период (ХЕ > 0)
  const dayFoodLogs = useMemo(() => {
    const filtered = foodLogs.filter((log) => {
      if (!log || !log.timestamp) return false;
      const ms = parseTimestamp(log.timestamp);
      const xeVal = getMealXE(log);
      return xeVal > 0 && ms >= dayStartMs - 4 * 3600 * 1000 && ms <= dayEndMs;
    });
    return filtered.sort((a, b) => parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp));
  }, [foodLogs, dayStartMs, dayEndMs]);

  // Проверка, является ли запись инсулина базальным (продлённым / НПХ) инсулином
  const isBasalInsulinLog = (log: any): boolean => {
    if (!log) return false;
    if (log.type === 'basal') return true;
    if (log.type === 'bolus') return false;
    const brand = (log.brand || log.insulinName || '').toLowerCase();
    return (
      brand.includes('лантус') ||
      brand.includes('lantus') ||
      brand.includes('туджео') ||
      brand.includes('toujeo') ||
      brand.includes('тресиба') ||
      brand.includes('tresiba') ||
      brand.includes('левемир') ||
      brand.includes('levemir') ||
      brand.includes('ринлизбаза') ||
      brand.includes('протафан') ||
      brand.includes('protaphane') ||
      brand.includes('нпх') ||
      brand.includes('nph') ||
      brand.includes('базал') ||
      brand.includes('basal') ||
      brand.includes('гларгин') ||
      brand.includes('glargine') ||
      brand.includes('ринглар') ||
      brand.includes('айглар') ||
      brand.includes('деглудек') ||
      brand.includes('детемир')
    );
  };

  // Все уколы болюсного инсулина за совершённый период
  const dayBolusLogs = useMemo(() => {
    const filtered = insulinLogs.filter((log) => {
      if (!log || !log.timestamp || log.units <= 0) return false;
      const ms = parseTimestamp(log.timestamp);
      if (ms < dayStartMs - 5 * 3600 * 1000 || ms > dayEndMs) return false;
      return !isBasalInsulinLog(log);
    });
    return filtered.sort((a, b) => parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp));
  }, [insulinLogs, dayStartMs, dayEndMs]);

  // Все уколы базального инсулина за совершённый период (захватываем до 24ч до старта окна для учёта суточного фона и пика НПХ)
  const dayBasalLogs = useMemo(() => {
    const filtered = insulinLogs.filter((log) => {
      if (!log || !log.timestamp || log.units <= 0) return false;
      const ms = parseTimestamp(log.timestamp);
      if (ms < dayStartMs - 24 * 3600 * 1000 || ms > dayEndMs) return false;
      return isBasalInsulinLog(log);
    });
    return filtered.sort((a, b) => parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp));
  }, [insulinLogs, dayStartMs, dayEndMs]);

  // 1. ЗАМЕР САХАРА: самый свежий из дневника, тот, который был сделан последним
  const sortedDiaryReadings = useMemo(() => {
    const validFromDiary = glucoseReadings
      .filter((r) => r && typeof r.value === 'number' && r.value > 0 && r.timestamp)
      .sort((a, b) => parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp));
    const latestFromDiary = validFromDiary[validFromDiary.length - 1] || null;
    const list = [...validFromDiary];

    if (
      initialGlucoseProp > 0 &&
      initialGlucoseTimeProp &&
      (!latestFromDiary || Math.abs(parseTimestamp(initialGlucoseTimeProp) - parseTimestamp(latestFromDiary.timestamp)) > 60000)
    ) {
      list.push({
        id: 'prop-latest-reading',
        timestamp: initialGlucoseTimeProp,
        value: initialGlucoseProp,
      } as any);
    }
    return list
      .filter((r) => r && typeof r.value === 'number' && r.value > 0 && r.timestamp)
      .sort((a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp));
  }, [glucoseReadings, initialGlucoseProp, initialGlucoseTimeProp]);

  // Самый свежий замер сахара (сделанный последним)
  const latestDiaryReading = sortedDiaryReadings[0] || (initialGlucoseProp > 0 && initialGlucoseTimeProp ? {
    id: 'prop-fallback',
    timestamp: initialGlucoseTimeProp,
    value: initialGlucoseProp,
  } : null);

  // 2. ПРИЕМ ПИЩИ: берем от крайних записей (последние 1 или 2 записи из дневника)
  const recentDiaryFoodLogs = useMemo(() => {
    const nowMs = now.getTime();
    // Активное окно усвоения углеводов (до 4.5-5 часов)
    const horizonMs = 5 * 60 * 60 * 1000;

    const validMeals = foodLogs.filter((log) => {
      if (!log || !log.timestamp) return false;
      const xeVal = getMealXE(log);
      return xeVal > 0;
    });

    // Сортировка по убыванию времени (самые свежие первыми)
    const sortedDescending = [...validMeals].sort(
      (a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp)
    );

    // Фильтруем те, что входят в активное окно
    const activeMealsInWindow = sortedDescending.filter((log) => {
      const diffMs = nowMs - parseTimestamp(log.timestamp);
      return diffMs >= -15 * 60 * 1000 && diffMs <= horizonMs;
    });

    // Берем крайние 1 или 2 записи за активное окно (до 5 часов)
    const extremeMeals = activeMealsInWindow.slice(0, 2);

    // Сортируем хронологически для построения графика во времени
    return extremeMeals.sort(
      (a, b) => parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp)
    );
  }, [foodLogs, now]);

  // Режим учета болюса: 3 часа с остаточным действием 60 мин (240 мин) или строго 3 часа (180 мин)
  const [bolusAccountingMode, setBolusAccountingMode] = useState<'tail_60m' | 'strict_3h'>('tail_60m');

  // 3. ИНЪЕКЦИЯ БОЛЮСА: запись одна или две за последние 3 часа или 3 часа с остаточным действием 60 мин
  const recentDiaryBolusLogs = useMemo(() => {
    const nowMs = now.getTime();
    // 3 часа = 180 мин. С остаточным действием 60 мин = 240 мин (4 часа)
    const bolusWindowMinutes = bolusAccountingMode === 'tail_60m' ? 240 : 180;
    const bolusWindowMs = bolusWindowMinutes * 60 * 1000;

    const bolusCandidates = insulinLogs.filter((log) => {
      if (!log || !log.timestamp || log.units <= 0) return false;
      const isBolus = !isBasalInsulinLog(log);
      if (!isBolus) return false;

      const logMs = parseTimestamp(log.timestamp);
      const diffMs = nowMs - logMs;
      // За последние 3 часа или 3 часа с остаточным действием 60 мин
      return diffMs >= -15 * 60 * 1000 && diffMs <= bolusWindowMs;
    });

    // Сортируем по убыванию времени (самые свежие первыми)
    const sortedDescending = [...bolusCandidates].sort(
      (a, b) => parseTimestamp(b.timestamp) - parseTimestamp(a.timestamp)
    );

    // Берем запись одну или две ("запись одна или две")
    const extremeBoluses = sortedDescending.slice(0, 2);

    // Сортируем хронологически для построения кривой во времени
    return extremeBoluses.sort(
      (a, b) => parseTimestamp(a.timestamp) - parseTimestamp(b.timestamp)
    );
  }, [insulinLogs, now, bolusAccountingMode]);

  // Check if real diary data is present
  const hasDiaryData = Boolean(latestDiaryReading && latestDiaryReading.value > 0);

  // Active data source mode: default to 'diary_realtime' if diary data exists, else 'scenario_modeling'
  const [sourceMode, setSourceMode] = useState<DataSourceMode>(() =>
    hasDiaryData ? 'diary_realtime' : 'scenario_modeling'
  );

  const prevReadingsLenRef = useRef<number>(glucoseReadings.length);
  const prevFoodLenRef = useRef<number>(foodLogs.length);
  const prevInsulinLenRef = useRef<number>(insulinLogs.length);

  useEffect(() => {
    const addedReading = glucoseReadings.length > prevReadingsLenRef.current;
    const addedFood = foodLogs.length > prevFoodLenRef.current;
    const addedInsulin = insulinLogs.length > prevInsulinLenRef.current;
    prevReadingsLenRef.current = glucoseReadings.length;
    prevFoodLenRef.current = foodLogs.length;
    prevInsulinLenRef.current = insulinLogs.length;

    if ((addedReading || addedFood || addedInsulin) && hasDiaryData) {
      setSourceMode('diary_realtime');
    }
  }, [glucoseReadings.length, foodLogs.length, insulinLogs.length, hasDiaryData]);

  // Toggle to also include the current in-progress calculator meal/bolus in the real-time simulation
  const [includeCurrentCalculatorMeal, setIncludeCurrentCalculatorMeal] = useState<boolean>(
    () => (initialXEProp || 0) > 0
  );
  const [includeCurrentCalculatorBolus, setIncludeCurrentCalculatorBolus] = useState<boolean>(false);
  const userToggledCalcMealRef = useRef<boolean>(false);
  const userToggledCalcBolusRef = useRef<boolean>(false);

  // Auto-sync includeCurrentCalculatorMeal when food is added in calculator
  useEffect(() => {
    if (!userToggledCalcMealRef.current && (initialXEProp || 0) > 0) {
      setIncludeCurrentCalculatorMeal(true);
    }
  }, [initialXEProp]);

  // Interactive Scenario State (What-If modeling)
  const [startGlucose, setStartGlucose] = useState<number>(() => {
    if (latestDiaryReading && latestDiaryReading.value > 0) return latestDiaryReading.value;
    return Math.max(2.0, initialGlucoseProp || 6.5);
  });
  const [xe, setXe] = useState<number>(() => Math.max(0, initialXEProp || 0));
  const [bolusDose, setBolusDose] = useState<number>(() => Math.max(0, initialBolusProp || 0));

  // Determine initial carb speed from calculatorItems or default
  const initialDigestibility = useMemo(() => {
    return inferMealDigestibility(calculatorItems);
  }, [calculatorItems]);

  const [carbSpeed, setCarbSpeed] = useState<CarbSpeed>(() => initialDigestibility.speed);
  const userChangedCarbSpeedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!userChangedCarbSpeedRef.current && calculatorItems && calculatorItems.length > 0) {
      const d = inferMealDigestibility(calculatorItems);
      setCarbSpeed(d.speed);
    }
  }, [calculatorItems]);
  const [includeBasal, setIncludeBasal] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('chart');
  const [selectedMinuteOffset, setSelectedMinuteOffset] = useState<number | null>(null);

  // 3 Strictly bound event times for Scenario Modeling («Что если?»):
  // 1. Blood sugar measurement time
  // 2. Meal intake time
  // 3. Insulin injection time
  const defaultReadingTime = useMemo(() => {
    if (latestDiaryReading?.timestamp) {
      const ms = parseTimestamp(latestDiaryReading.timestamp);
      if (ms > 0) return formatTime(ms);
    }
    const d = new Date(Date.now() - 30 * 60000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, [latestDiaryReading?.timestamp]);

  const defaultMealTime = useMemo(() => {
    if (calculatorMealTime) {
      const ms = parseTimestamp(calculatorMealTime);
      if (ms > 0) return formatTime(ms);
    }
    if (recentDiaryFoodLogs.length > 0) {
      const ms = parseTimestamp(recentDiaryFoodLogs[0].timestamp);
      if (ms > 0) return formatTime(ms);
    }
    const d = new Date(Date.now() - 15 * 60000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, [calculatorMealTime, recentDiaryFoodLogs]);

  const defaultBolusTime = useMemo(() => {
    if (recentDiaryBolusLogs.length > 0) {
      const ms = parseTimestamp(recentDiaryBolusLogs[0].timestamp);
      if (ms > 0) return formatTime(ms);
    }
    const d = new Date(Date.now() - 10 * 60000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, [recentDiaryBolusLogs]);

  const [scenarioReadingTime, setScenarioReadingTime] = useState<string>(defaultReadingTime);
  const [scenarioMealTime, setScenarioMealTime] = useState<string>(defaultMealTime);
  const [scenarioBolusTime, setScenarioBolusTime] = useState<string>(defaultBolusTime);

  // Sync defaults when modal opens or diary readings change
  useEffect(() => {
    setScenarioReadingTime(defaultReadingTime);
  }, [defaultReadingTime]);

  useEffect(() => {
    setScenarioMealTime(defaultMealTime);
  }, [defaultMealTime]);

  useEffect(() => {
    setScenarioBolusTime(defaultBolusTime);
  }, [defaultBolusTime]);

  // Autoplay control point movement along curve
  const [isPlayingControlPoint, setIsPlayingControlPoint] = useState<boolean>(false);

  // Sync state if initial props or latest reading changes
  useEffect(() => {
    if (latestDiaryReading && latestDiaryReading.value > 0) {
      setStartGlucose(latestDiaryReading.value);
    } else if (initialGlucoseProp > 0) {
      setStartGlucose(initialGlucoseProp);
    }
  }, [latestDiaryReading?.value, initialGlucoseProp]);

  useEffect(() => {
    setXe(Math.max(0, initialXEProp || 0));
    setBolusDose(Math.max(0, initialBolusProp || 0));
  }, [initialXEProp, initialBolusProp]);

  // Detect bolus drug kinetics profile
  const bolusType = useMemo(() => {
    const brandLower = bolusBrand.toLowerCase();
    if (
      brandLower.includes('fiasp') ||
      brandLower.includes('lyumjev') ||
      brandLower.includes('фиасп') ||
      brandLower.includes('люмджев')
    ) {
      return {
        type: 'ultra_rapid',
        labelRu: 'Сверхбыстрый (Фиасп / Люмджев)',
        labelEn: 'Ultra-rapid (Fiasp / Lyumjev)',
        onsetMin: 5,
        peakMin: 45,
        durationMin: 180,
      };
    }
    if (
      brandLower.includes('актрапид') ||
      brandLower.includes('actrapid') ||
      brandLower.includes('хумулин р') ||
      brandLower.includes('humulin r') ||
      brandLower.includes('регуляр') ||
      brandLower.includes('regular')
    ) {
      return {
        type: 'regular',
        labelRu: 'Короткий человеческий (Актрапид / Регуляр)',
        labelEn: 'Regular Human (Actrapid / Regular)',
        onsetMin: 30,
        peakMin: 105,
        durationMin: 300,
      };
    }
    // Default rapid analog (NovoRapid, Humalog, Apidra, РинФаст, РинЛиз)
    return {
      type: 'rapid_analog',
      labelRu: 'Ультракороткий аналог (НовоРапид / Хумалог / Апидра)',
      labelEn: 'Rapid Analog (NovoRapid / Humalog / Apidra)',
      onsetMin: 15,
      peakMin: 65,
      durationMin: 240,
    };
  }, [bolusBrand]);

  // AI Calibration & Model Tuning States
  const [isAICalibrationModalOpen, setIsAICalibrationModalOpen] = useState<boolean>(false);
  const [isAnalyzingCalibration, setIsAnalyzingCalibration] = useState<boolean>(false);
  const [calibrationResult, setCalibrationResult] = useState<{
    analysisSummary: string;
    fitQuality: 'optimal' | 'needs_calibration' | 'insufficient_data';
    discrepancies: string[];
    recommendations: {
      suggestedUK?: number;
      suggestedUKWithBasal?: number;
      rawUKWithoutBasal?: number;
      basalImpactDelta?: number;
      basalDetails?: {
        dailyUnits: number;
        brand: string;
        hourlyRate: number;
        mealAbsorptionWindowHours: number;
        basalUnitsDuringMeal: number;
        basalGlycemicImpactMmol: number;
        explanationRu: string;
        explanationEn: string;
      };
      suggestedISF?: number;
      suggestedTargetGlucose?: number;
      suggestedCarbSpeed?: 'fast' | 'medium' | 'slow';
      ukReason?: string;
      isfReason?: string;
      speedReason?: string;
      confidence: number;
    };
    clinicalDisclaimer: string;
  } | null>(null);
  const [applyUKWithBasal, setApplyUKWithBasal] = useState<boolean>(() => useBasalUKProp ?? true);
  const [calibrationError, setCalibrationError] = useState<string | null>(null);

  const resolvedBaseUK = (typeof baseProfileUKProp === 'number' && baseProfileUKProp > 0)
    ? baseProfileUKProp
    : (profile?.carbohydrateRatio || profile?.icr || 1.95);
  const resolvedBasalUK = (typeof calculatedBasalUKProp === 'number' && calculatedBasalUKProp > 0)
    ? calculatedBasalUKProp
    : parseFloat((resolvedBaseUK * (1 - 0.35)).toFixed(2));

  const [selectedCalibrationFields, setSelectedCalibrationFields] = useState<{
    uk: boolean;
    isf: boolean;
    target: boolean;
    carbSpeed: boolean;
  }>({ uk: true, isf: true, target: false, carbSpeed: false });

  // Calibrated active overrides
  const [calibratedUK, setCalibratedUK] = useState<number | null>(null);
  const [calibratedISF, setCalibratedISF] = useState<number | null>(null);
  const [calibratedTarget, setCalibratedTarget] = useState<number | null>(null);
  const [appliedCalibrationBadge, setAppliedCalibrationBadge] = useState<string | null>(null);

  const activeUK = calibratedUK !== null ? calibratedUK : effectiveUK;
  const activeISF = calibratedISF !== null ? calibratedISF : isf;
  const activeTarget = calibratedTarget !== null ? calibratedTarget : initialTargetProp;

  // Google Fit & Physical Activity States (DIABAAI Consent & Persistence)
  const [motionSensorSettings, setMotionSensorSettings] = useState<MotionActivitySettings>(() =>
    getMotionActivitySettings()
  );
  const [motionSensorState, setMotionSensorState] = useState<MotionActivityState>(() =>
    getMotionActivityState()
  );

  const [googleFitConnected, setLocalGoogleFitConnected] = useState<boolean>(() => {
    return getGoogleFitState().isConnected;
  });
  const [googleFitLastSync, setLocalGoogleFitLastSync] = useState<string | null>(() => {
    return getGoogleFitState().lastSyncTime;
  });
  const [includeActivityInForecast, setLocalIncludeActivityInForecast] = useState<boolean>(() => {
    return getGoogleFitState().includeInForecast;
  });
  const [isGoogleFitModalOpen, setIsGoogleFitModalOpen] = useState<boolean>(false);
  const [isAddActivityModalOpen, setIsAddActivityModalOpen] = useState<boolean>(false);
  const [isSyncingGoogleFit, setIsSyncingGoogleFit] = useState<boolean>(false);

  // Даты Сегодня и Вчера в локальном ISO формате (YYYY-MM-DD) для строгой привязки к дате и времени
  const todayDateIso = useMemo(() => getLocalDateIso(now), [now]);
  const yesterdayDateIso = useMemo(() => {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return getLocalDateIso(d);
  }, [now]);

  // Параметры быстрого добавления активности Google Fit (Ходьба / Велосипед / Бег) строго по дате и времени
  const [quickFitDateIso, setQuickFitDateIso] = useState<string>(() => getLocalDateIso(new Date()));
  const [quickFitTime, setQuickFitTime] = useState<string>(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [quickFitDuration, setQuickFitDuration] = useState<number>(30);
  const [quickFitAddedNotice, setQuickFitAddedNotice] = useState<string | null>(null);

  // Subscribe to hardware / auto-sensor state changes and Google Fit updates
  useEffect(() => {
    const unsubscribe = subscribeToMotionActivity((state) => {
      setMotionSensorState({ ...state });
      const latestSettings = getMotionActivitySettings();
      setMotionSensorSettings(latestSettings);
      const gfState = getGoogleFitState();
      setLocalGoogleFitConnected(gfState.isConnected);
      setLocalGoogleFitLastSync(gfState.lastSyncTime);
      setLocalIncludeActivityInForecast(gfState.includeInForecast);
    });

    const handleSyncEvents = () => {
      const latestSettings = getMotionActivitySettings();
      setMotionSensorSettings(latestSettings);
      setMotionSensorState(getMotionActivityState());
      const gfState = getGoogleFitState();
      setLocalGoogleFitConnected(gfState.isConnected);
      setLocalGoogleFitLastSync(gfState.lastSyncTime);
      setLocalIncludeActivityInForecast(gfState.includeInForecast);
      setLocalActivitySessions(
        getSavedActivitySessions().filter(
          (s) => s.id !== 'gf-dual-curve-preview' && s.id !== 'gf-test-curve-session'
        )
      );
    };

    window.addEventListener('diaba-motion-activity-changed', handleSyncEvents);
    window.addEventListener('diaba-google-fit-updated', handleSyncEvents);
    return () => {
      unsubscribe();
      window.removeEventListener('diaba-motion-activity-changed', handleSyncEvents);
      window.removeEventListener('diaba-google-fit-updated', handleSyncEvents);
    };
  }, []);

  // Minute of day (0..1440 from todayStartMs) of the latest blood glucose reading
  const latestReadingMinuteOfDay = useMemo<number | undefined>(() => {
    if (!latestDiaryReading?.timestamp) return undefined;
    const ms = parseTimestamp(latestDiaryReading.timestamp);
    if (ms >= todayStartMs && ms <= todayStartMs + 86400000) {
      return Math.max(0, Math.min(1435, Math.round((ms - todayStartMs) / 60000)));
    }
    return undefined;
  }, [latestDiaryReading?.timestamp, todayStartMs]);

  // Активная сессия от включённых пользователем Авто-датчиков (Акселерометр / Гироскоп / Шагомер)
  const liveSensorActivitySession = useMemo<PhysicalActivitySession | null>(() => {
    if (!motionSensorSettings.enabled) return null;
    return getActiveSensorActivityForForecast(now, latestReadingMinuteOfDay);
  }, [
    motionSensorSettings.enabled,
    motionSensorState.currentActivity,
    motionSensorState.lockedActivity,
    motionSensorState.isManualLocked,
    motionSensorState.cadence,
    motionSensorState.sessionDurationSeconds,
    motionSensorState.steps,
    motionSensorState.lastDetectedTime,
    now,
    latestReadingMinuteOfDay,
  ]);

  // Полный список реальных активностей (Google Fit + Авто-датчики + ручные записи), отсортированный по точной дате и времени
  const displayActivitySessions = useMemo<PhysicalActivitySession[]>(() => {
    const baseSessions = activitySessions.filter((s) => {
      if (s.id === 'gf-dual-curve-preview' || s.id === 'gf-test-curve-session') return false;
      if (liveSensorActivitySession && (s.id === 'gf-sensor-saved' || s.id === 'sensor-live-activity')) {
        return false;
      }
      return true;
    });

    if (
      liveSensorActivitySession &&
      !baseSessions.some(
        (s) =>
          s.id === liveSensorActivitySession.id ||
          s.id === 'gf-sensor-synced' ||
          s.isLiveSensor
      )
    ) {
      baseSessions.push(liveSensorActivitySession);
    }
    return baseSessions.sort(
      (a, b) => resolveSessionStartMs(a, now) - resolveSessionStartMs(b, now)
    );
  }, [activitySessions, liveSensorActivitySession, now]);

  // Сводные метрики за сегодня (Шаги, Активность, Калории) из Google Fit + сохранённых сессий за сегодня + датчиков
  const todayMetrics = useMemo(() => {
    const gfState = getGoogleFitState(now);
    const todayOnlySessions = displayActivitySessions.filter((s) => {
      const sMs = resolveSessionStartMs(s, now);
      return sMs >= todayStartMs && sMs < todayStartMs + 86400000;
    });
    const sessionsSteps = todayOnlySessions.reduce((acc, s) => acc + (s.steps || 0), 0);
    const sessionsDuration = todayOnlySessions.reduce((acc, s) => acc + s.durationMin, 0);
    const sessionsCalories = todayOnlySessions.reduce((acc, s) => acc + (s.calories || 0), 0);

    return {
      steps: Math.max(gfState.todaySteps, sessionsSteps),
      durationMin: Math.max(gfState.todayActiveMinutes, sessionsDuration),
      calories: Math.max(gfState.todayCalories, sessionsCalories),
    };
  }, [displayActivitySessions, googleFitConnected, googleFitLastSync, now, todayStartMs]);

  // Google Fit Settings & Custom Activity Modal State
  const [syncDateIsoInput, setSyncDateIsoInput] = useState<string>(() => getLocalDateIso(new Date()));
  const [syncStepsInput, setSyncStepsInput] = useState<number>(4500);
  const [syncMinutesInput, setSyncMinutesInput] = useState<number>(45);
  const [syncCaloriesInput, setSyncCaloriesInput] = useState<number>(260);
  const [syncTimeInput, setSyncTimeInput] = useState<string>('15:00');
  const [syncActivityType, setSyncActivityType] = useState<PhysicalActivitySession['type']>('walking');
  const [syncCustomActivityName, setSyncCustomActivityName] = useState<string>('');
  const [syncIntensity, setSyncIntensity] = useState<PhysicalActivitySession['intensity']>('moderate');
  const [syncImportSports, setSyncImportSports] = useState<boolean>(true);

  // Все отметки физической активности на временной шкале (строго привязанные к своей дате и времени: Вчера или Сегодня)
  const timelineActivitySessions = useMemo<PhysicalActivitySession[]>(() => {
    return displayActivitySessions
      .map((s) => {
        const sessionStartMs = resolveSessionStartMs(s, now);
        const exactMinuteOffsetFromDayStart = Math.round((sessionStartMs - dayStartMs) / 60000);
        const d = new Date(sessionStartMs);
        const resolvedDateIso = s.dateIso || getLocalDateIso(d);
        const resolvedTimeStr =
          s.timeStr ||
          `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        return {
          ...s,
          dateIso: resolvedDateIso,
          timeStr: resolvedTimeStr,
          startTimestampMs: sessionStartMs,
          startMinuteOffset: exactMinuteOffsetFromDayStart,
        };
      })
      .filter(
        (s) => s.startMinuteOffset + s.durationMin >= 0 && s.startMinuteOffset <= totalDayMinutes
      )
      .sort((a, b) => a.startMinuteOffset - b.startMinuteOffset);
  }, [displayActivitySessions, dayStartMs, totalDayMinutes, now]);

  // Форматирование даты и времени сессии для подписей («Сегодня, 15:00» / «Вчера, 18:00»)
  const formatSessionDateTimeLabel = (session: PhysicalActivitySession): string => {
    const sMs = session.startTimestampMs ?? resolveSessionStartMs(session, now);
    const d = new Date(sMs);
    const sDateIso = session.dateIso || getLocalDateIso(d);
    const hhmm =
      session.timeStr ||
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (sDateIso === todayDateIso) {
      return `${isEn ? 'Today' : 'Сегодня'} ${hhmm}`;
    }
    if (sDateIso === yesterdayDateIso) {
      return `${isEn ? 'Yesterday' : 'Вчера'} ${hhmm}`;
    }
    const shortDate = d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
    return `${shortDate} ${hhmm}`;
  };

  // Сохранение текущей активности от датчиков в постоянный список перед отключением датчиков,
  // чтобы действие физической активности НЕ пропадало с графика после отключения датчиков Google Fit
  const handleDisableMotionSensorsPreservingCurve = () => {
    const activeToSave = liveSensorActivitySession || getActiveSensorActivityForForecast(now, latestReadingMinuteOfDay);
    if (activeToSave) {
      const startMs = resolveSessionStartMs(activeToSave, now);
      const d = new Date(startMs);
      const persistedSession: PhysicalActivitySession = {
        ...activeToSave,
        id: `gf-sensor-saved-${Date.now()}`,
        name: activeToSave.name.replace(' • Live', ''),
        dateIso: getLocalDateIso(d),
        timeStr: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
        startTimestampMs: startMs,
        isLiveSensor: false,
        isRealActivity: true,
      };
      const filtered = activitySessions.filter(
        (s) => s.id !== 'gf-sensor-saved' && s.id !== 'sensor-live-activity'
      );
      const updated = [...filtered, persistedSession];
      setLocalActivitySessions(updated);
      saveActivitySessions(updated);
    }
    saveMotionActivitySettings({ enabled: false });
    stopMotionDetection();
    setMotionSensorSettings(getMotionActivitySettings());
    setMotionSensorState(getMotionActivityState());
  };

  // Быстрое добавление активности Google Fit (Ходьба / Велосипед / Бег) с жёсткой привязкой к выбранной дате и времени
  const handleQuickAddGoogleFitActivity = (type: 'walking' | 'cycling' | 'running') => {
    const targetDateIso = quickFitDateIso || todayDateIso;
    const targetTimeStr = quickFitTime || formatTime(now);
    const dur = Math.max(5, Math.min(360, quickFitDuration || 30));

    const parts = targetTimeStr.split(':');
    const h = Math.max(0, Math.min(23, parseInt(parts[0] || '12', 10)));
    const m = Math.max(0, Math.min(59, parseInt(parts[1] || '0', 10)));
    const minuteOfDay = h * 60 + m;
    const normalizedTimeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const exactStartMs = buildSessionTimestampMs(targetDateIso, normalizedTimeStr).startTimestampMs;

    const stepsEst =
      type === 'running'
        ? Math.round(dur * 145)
        : type === 'cycling'
        ? Math.round(dur * 75)
        : Math.round(dur * 95);
    const calsEst =
      type === 'running'
        ? Math.round(dur * 10.5)
        : type === 'cycling'
        ? Math.round(dur * 8.2)
        : Math.round(dur * 4.2);
    const intensity: PhysicalActivitySession['intensity'] =
      type === 'running' ? 'vigorous' : type === 'cycling' ? 'moderate' : 'light';
    const labelRu =
      type === 'running'
        ? 'Бег (Google Fit)'
        : type === 'cycling'
        ? 'Велосипед (Google Fit)'
        : 'Ходьба (Google Fit)';

    const newSession: PhysicalActivitySession = {
      id: `gf-quick-${type}-${Date.now()}`,
      name: labelRu,
      type,
      dateIso: targetDateIso,
      timeStr: normalizedTimeStr,
      startTimestampMs: exactStartMs,
      startMinuteOffset: minuteOfDay,
      durationMin: dur,
      intensity,
      steps: stepsEst,
      calories: calsEst,
      source: 'google_fit',
      isRealActivity: true,
      isLiveSensor: false,
    };

    const cleaned = activitySessions.filter(
      (s) => s.id !== 'gf-dual-curve-preview' && s.id !== 'gf-test-curve-session'
    );
    const updated = [...cleaned, newSession].sort(
      (a, b) => resolveSessionStartMs(a, now) - resolveSessionStartMs(b, now)
    );

    setLocalActivitySessions(updated);
    saveActivitySessions(updated);
    setGoogleFitConnected(true);
    setLocalGoogleFitConnected(true);
    setIncludeActivityInForecast(true);
    setLocalIncludeActivityInForecast(true);

    const dayLabel =
      targetDateIso === todayDateIso
        ? 'Сегодня'
        : targetDateIso === yesterdayDateIso
        ? 'Вчера'
        : targetDateIso;
    setQuickFitAddedNotice(`Добавлено на график: ${labelRu} • ${dayLabel} в ${normalizedTimeStr} (${dur} мин)`);
    setTimeout(() => {
      setQuickFitAddedNotice((prev) =>
        prev && prev.includes(normalizedTimeStr) ? null : prev
      );
    }, 5000);
  };

  // New manual activity form state
  const [newActivityName, setNewActivityName] = useState<string>('Прогулка пешком');
  const [newActivityType, setNewActivityType] = useState<PhysicalActivitySession['type']>('walking');
  const [newActivityDateIso, setNewActivityDateIso] = useState<string>(() => getLocalDateIso(new Date()));
  const [newActivityTime, setNewActivityTime] = useState<string>('14:30');
  const [newActivityDuration, setNewActivityDuration] = useState<number>(30);
  const [newActivityIntensity, setNewActivityIntensity] = useState<PhysicalActivitySession['intensity']>('light');
  const [newActivitySteps, setNewActivitySteps] = useState<number>(3000);
  const [newActivityCalories, setNewActivityCalories] = useState<number>(120);

  const handleToggleIncludeActivity = (enabled: boolean) => {
    setLocalIncludeActivityInForecast(enabled);
    setIncludeActivityInForecast(enabled);
  };

  // При открытии окна обновляем список сохранённых тренировок и запускаем слушатель датчиков, если они включены
  useEffect(() => {
    if (!isOpen) return;
    const latestMotionSettings = getMotionActivitySettings();
    setMotionSensorSettings(latestMotionSettings);
    if (latestMotionSettings.enabled) {
      startMotionDetection();
    }
    setMotionSensorState(getMotionActivityState());
    const gfState = getGoogleFitState();
    setLocalGoogleFitConnected(gfState.isConnected);
    setLocalGoogleFitLastSync(gfState.lastSyncTime);
    setLocalIncludeActivityInForecast(gfState.includeInForecast);
    setLocalActivitySessions(
      getSavedActivitySessions().filter(
        (s) => s.id !== 'gf-dual-curve-preview' && s.id !== 'gf-test-curve-session'
      )
    );
  }, [isOpen]);

  const handleOpenSyncModal = () => {
    const gf = getGoogleFitState(now);
    setSyncDateIsoInput(quickFitDateIso || todayDateIso);
    setSyncStepsInput(gf.todaySteps > 0 ? gf.todaySteps : 4500);
    setSyncMinutesInput(quickFitDuration || (gf.todayActiveMinutes > 0 ? gf.todayActiveMinutes : 45));
    setSyncCaloriesInput(gf.todayCalories > 0 ? gf.todayCalories : 260);
    setSyncTimeInput(
      quickFitTime ||
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    );
    setIsGoogleFitModalOpen(true);
  };

  const handleConnectGoogleFit = () => {
    handleOpenSyncModal();
  };

  const handleDisconnectGoogleFit = () => {
    if (liveSensorActivitySession) {
      const startMs = resolveSessionStartMs(liveSensorActivitySession, now);
      const d = new Date(startMs);
      const persistedSession: PhysicalActivitySession = {
        ...liveSensorActivitySession,
        id: `gf-sensor-saved-${Date.now()}`,
        name: liveSensorActivitySession.name.replace(' • Live', ''),
        dateIso: getLocalDateIso(d),
        timeStr: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
        startTimestampMs: startMs,
        isLiveSensor: false,
        isRealActivity: true,
      };
      const filtered = activitySessions.filter(
        (s) => s.id !== 'gf-sensor-saved' && s.id !== 'sensor-live-activity'
      );
      const updated = [...filtered, persistedSession];
      setLocalActivitySessions(updated);
      saveActivitySessions(updated);
    }
    setGoogleFitConnected(false);
    setLocalGoogleFitConnected(motionSensorSettings.enabled);
    setLocalGoogleFitLastSync(null);
  };

  const handleManualSyncGoogleFit = () => {
    handleOpenSyncModal();
  };

  const handleExecuteGoogleFitSync = async () => {
    setIsSyncingGoogleFit(true);
    try {
      setGoogleFitConnected(true);
      setLocalGoogleFitConnected(true);
      setIncludeActivityInForecast(true);
      setLocalIncludeActivityInForecast(true);

      const targetDateIso = syncDateIsoInput || todayDateIso;
      const parts = syncTimeInput.split(':');
      const h = Math.max(0, Math.min(23, parseInt(parts[0] || '12', 10)));
      const m = Math.max(0, Math.min(59, parseInt(parts[1] || '00', 10)));
      const startMin = h * 60 + m;
      const normalizedTimeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      const exactStartMs = buildSessionTimestampMs(targetDateIso, normalizedTimeStr).startTimestampMs;

      const defaultTypeLabel =
        syncActivityType === 'running'
          ? 'Бег (Google Fit)'
          : syncActivityType === 'cycling'
          ? 'Велосипед (Google Fit)'
          : syncActivityType === 'swimming'
          ? 'Плавание (Google Fit)'
          : syncActivityType === 'strength'
          ? 'Силовая тренировка (Google Fit)'
          : syncActivityType === 'other'
          ? 'Физическая нагрузка (Google Fit)'
          : 'Ходьба (Google Fit)';

      const finalName = syncCustomActivityName.trim()
        ? `${syncCustomActivityName.trim()} (Google Fit)`
        : defaultTypeLabel;

      const { sessions, lastSync } = await syncGoogleFitData(now, latestReadingMinuteOfDay, {
        todaySteps: syncStepsInput,
        todayCalories: syncCaloriesInput,
        todayActiveMinutes: syncMinutesInput,
        session: {
          name: finalName,
          type: syncActivityType,
          dateIso: targetDateIso,
          timeStr: normalizedTimeStr,
          startTimestampMs: exactStartMs,
          startMinuteOffset: startMin,
          durationMin: Math.max(5, syncMinutesInput),
          intensity: syncIntensity,
          steps: syncStepsInput > 0 ? syncStepsInput : undefined,
          calories: syncCaloriesInput > 0 ? syncCaloriesInput : undefined,
        },
        importAppSportActivities: syncImportSports,
      });

      setLocalActivitySessions(sessions);
      setLocalGoogleFitLastSync(lastSync);
      setIsGoogleFitModalOpen(false);
    } catch (err) {
      console.error('Error syncing Google Fit:', err);
    } finally {
      setIsSyncingGoogleFit(false);
    }
  };

  const handleSaveManualActivity = () => {
    const targetDateIso = newActivityDateIso || todayDateIso;
    const parts = newActivityTime.split(':');
    const h = Math.max(0, Math.min(23, parseInt(parts[0] || '12', 10)));
    const m = Math.max(0, Math.min(59, parseInt(parts[1] || '00', 10)));
    const minuteOffset = h * 60 + m;
    const normalizedTimeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const exactStartMs = buildSessionTimestampMs(targetDateIso, normalizedTimeStr).startTimestampMs;

    const newSession: PhysicalActivitySession = {
      id: `manual-${Date.now()}`,
      name: newActivityName.trim() || 'Активность',
      type: newActivityType,
      dateIso: targetDateIso,
      timeStr: normalizedTimeStr,
      startTimestampMs: exactStartMs,
      startMinuteOffset: minuteOffset,
      durationMin: Math.max(5, Math.min(360, newActivityDuration)),
      intensity: newActivityIntensity,
      steps: newActivitySteps > 0 ? newActivitySteps : undefined,
      calories: newActivityCalories > 0 ? newActivityCalories : undefined,
      source: 'manual',
      isRealActivity: true,
    };

    const updated = [...activitySessions, newSession].sort(
      (a, b) => resolveSessionStartMs(a, now) - resolveSessionStartMs(b, now)
    );
    setLocalActivitySessions(updated);
    saveActivitySessions(updated);
    setLocalIncludeActivityInForecast(true);
    setIncludeActivityInForecast(true);
    setIsAddActivityModalOpen(false);
  };

  const handleDeleteActivity = (id: string) => {
    if (id === 'sensor-live-activity') {
      saveMotionActivitySettings({ enabled: false });
      setMotionSensorSettings(getMotionActivitySettings());
      return;
    }
    const updated = activitySessions.filter((s) => s.id !== id);
    setLocalActivitySessions(updated);
    saveActivitySessions(updated);
  };

  // Run AI Calibration
  const runAICalibrationAnalysis = async () => {
    setIsAnalyzingCalibration(true);
    setCalibrationError(null);
    try {
      const resolvedDailyBasal = dailyBasalUnits > 0
        ? dailyBasalUnits
        : dayBasalLogs.reduce((sum, l) => sum + (Number(l.units) || 0), 0);
      const resolvedHourlyBasal = resolvedDailyBasal > 0 ? Number((resolvedDailyBasal / 24).toFixed(2)) : 0;

      const payload = {
        currentSettings: {
          effectiveUK: activeUK,
          baseProfileUK: resolvedBaseUK,
          calculatedBasalUK: resolvedBasalUK,
          useBasalUK: applyUKWithBasal,
          isf: activeISF,
          targetGlucose: activeTarget,
          carbSpeed,
          bolusBrand,
          basalBrand,
          dailyBasalUnits: resolvedDailyBasal,
          hourlyBasalUnits: resolvedHourlyBasal,
          includeBasal,
        },
        readings: dayGlucoseReadings,
        meals: dayFoodLogs,
        boluses: dayBolusLogs,
        basals: dayBasalLogs,
        userProfile: {
          ...profile,
          carbohydrateRatio: resolvedBaseUK,
          icr: resolvedBaseUK,
          insulinSensitivity: activeISF,
          isf: activeISF,
          targetGlucose: activeTarget,
        },
      };

      const res = await fetchWithRetry('/api/gemini/forecast-calibration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      if (data && data.success) {
        setCalibrationResult(data);
      } else {
        throw new Error(data?.error || 'Не удалось получить калибровку');
      }
    } catch (err: any) {
      console.error('Error running AI calibration:', err);
      setCalibrationError(err.message || 'Ошибка калибровки');
    } finally {
      setIsAnalyzingCalibration(false);
    }
  };

  const handleOpenAICalibration = () => {
    setIsAICalibrationModalOpen(true);
    if (!calibrationResult && !isAnalyzingCalibration) {
      runAICalibrationAnalysis();
    }
  };

  const handleApplyCalibration = () => {
    if (!calibrationResult?.recommendations) return;
    const rec = calibrationResult.recommendations;

    let newUK = activeUK;
    let newISF = activeISF;
    let newTarget = activeTarget;

    const chosenUK = applyUKWithBasal
      ? (typeof rec.suggestedUKWithBasal === 'number' ? rec.suggestedUKWithBasal : rec.suggestedUK)
      : (typeof rec.rawUKWithoutBasal === 'number' ? rec.rawUKWithoutBasal : rec.suggestedUK);

    if (selectedCalibrationFields.uk && typeof chosenUK === 'number') {
      newUK = chosenUK;
      setCalibratedUK(newUK);
    }
    if (selectedCalibrationFields.isf && typeof rec.suggestedISF === 'number') {
      newISF = rec.suggestedISF;
      setCalibratedISF(newISF);
    }
    if (selectedCalibrationFields.target && typeof rec.suggestedTargetGlucose === 'number') {
      newTarget = rec.suggestedTargetGlucose;
      setCalibratedTarget(newTarget);
    }
    if (selectedCalibrationFields.carbSpeed && rec.suggestedCarbSpeed) {
      setCarbSpeed(rec.suggestedCarbSpeed);
    }

    if (onUpdateProfile && profile) {
      // In UserProfile, carbohydrateRatio and icr represent the base fixed carbohydrate ratio (rawUKWithoutBasal).
      // When saving profile from calibration, save rec.rawUKWithoutBasal (e.g. 1.95) so the base profile
      // is never overwritten by the basal-discounted value (1.25)!
      const profileBaseUKToSave = typeof rec.rawUKWithoutBasal === 'number'
        ? rec.rawUKWithoutBasal
        : (applyUKWithBasal && typeof rec.suggestedUKWithBasal === 'number'
            ? resolvedBaseUK
            : (typeof chosenUK === 'number' ? chosenUK : resolvedBaseUK));

      const updatedProfile: UserProfile = {
        ...profile,
        ...(selectedCalibrationFields.uk ? { icr: profileBaseUKToSave, carbohydrateRatio: profileBaseUKToSave } : {}),
        ...(selectedCalibrationFields.isf && rec.suggestedISF ? { isf: newISF, insulinSensitivity: newISF, sensitivityFactor: newISF } : {}),
        ...(selectedCalibrationFields.target && rec.suggestedTargetGlucose ? { targetGlucose: newTarget } : {}),
      };
      onUpdateProfile(updatedProfile);
    }

    setAppliedCalibrationBadge(
      isEn
        ? `AI Tuned: ICR=${newUK.toFixed(1)} ${applyUKWithBasal ? '(with basal)' : '(raw)'}, ISF=${newISF.toFixed(1)}`
        : `ИИ-калибровка: УК=${newUK.toFixed(1)} ${applyUKWithBasal ? '(с учётом базы)' : '(без базы)'}, ФЧИ=${newISF.toFixed(1)}`
    );
    setIsAICalibrationModalOpen(false);
  };

  const handleResetCalibration = () => {
    setCalibratedUK(null);
    setCalibratedISF(null);
    setCalibratedTarget(null);
    setAppliedCalibrationBadge(null);
  };

  // Reset to current calculator/diary values
  const handleResetToCurrent = () => {
    if (latestDiaryReading && latestDiaryReading.value > 0) {
      setStartGlucose(latestDiaryReading.value);
    } else {
      setStartGlucose(Math.max(2.0, initialGlucoseProp || 6.5));
    }
    setXe(Math.max(0, initialXEProp || 0));
    setBolusDose(Math.max(0, initialBolusProp || 0));
    setCarbSpeed('medium');
    setScenarioReadingTime(defaultReadingTime);
    setScenarioMealTime(defaultMealTime);
    setScenarioBolusTime(defaultBolusTime);
    setSelectedMinuteOffset(null);
    setIsPlayingControlPoint(false);
  };

  // Helper for Carb Absorption Fraction F_food(elapsedMinutes) based on digestibility (Hovorka / Bergman GI appearance kinetics)
  // Координируется с кинетикой подкожного инсулина так, чтобы всасывание углеводов из ЖКТ опережало
  // действие болюса в постпрандиальном окне (10-120 мин), формируя физиологичный подъём сахара после еды
  // (пик на 50-90 мин) с последующим плавным возвратом к целевому уровню без ложного провала в гипогликемию:
  // • Быстрые углеводы (ГИ >= 65): активный рост с 5 мин, пик скорости ~30-45 мин, полное усвоение ~150-165 мин
  // • Средние углеводы (ГИ 45-64): плавный подъём, пик скорости ~45-60 мин, полное усвоение ~175-190 мин
  // • Медленные углеводы (ГИ < 45 / БЖУ): пролонгированный подъём, пик скорости ~60-80 мин, усвоение ~200-220 мин
  const getFoodFraction = (
    elapsedMin: number,
    speed: CarbSpeed = 'medium',
    gi?: number,
    fatProteinDelayMin: number = 0
  ): number => {
    if (elapsedMin <= 0) return 0;
    const effectiveGI =
      typeof gi === 'number' && gi > 0
        ? gi
        : speed === 'fast'
        ? 74
        : speed === 'slow'
        ? 38
        : 55;

    // Согласованный горизонт всасывания углеводов (не превышает длительность действия активного болюса,
    // чтобы после окончания болюса не возникал искусственный вторичный скачок сахара вверх)
    const maxFoodHorizon = bolusAccountingMode === 'strict_3h' ? 180 : 225;
    const baseDuration = 245 - Math.max(25, Math.min(85, effectiveGI)) * 1.25;
    const durationMin = Math.max(
      135,
      Math.min(maxFoodHorizon, baseDuration + Math.min(25, fatProteinDelayMin * 0.45))
    );
    if (elapsedMin >= durationMin) return 1.0;

    const u = Math.max(0, Math.min(1, elapsedMin / durationMin));
    // Плавная аналитическая кривая кумулятивного всасывания C^1: f(u) = 1 - (1 - u^pOnset)^pTail
    const pOnset = speed === 'fast' ? 1.04 : speed === 'slow' ? 1.16 : 1.10;
    const pTail = speed === 'fast' ? 2.40 : speed === 'slow' ? 2.15 : 2.25;
    return Math.max(0, Math.min(1.0, 1 - Math.pow(1 - Math.pow(u, pOnset), pTail)));
  };

  // Helper for Bolus Action Fraction F_bolus(elapsedMinutes) (Walsh / Mudaliar subcutaneous insulin kinetics)
  // Учитывает фармакологический лаг всасывания из ПЖК (onsetMin: 5-30 мин), пик активности (45-105 мин)
  // и выбранный режим учёта длительности болюса ('strict_3h' = 180 мин или 'tail_60m' = 240 мин с 60-минутным хвостом)
  const getBolusFraction = (elapsedMin: number): number => {
    if (elapsedMin <= 0) return 0;
    const t = elapsedMin;
    const onsetMin = bolusType.onsetMin || 12;
    const durMin =
      bolusAccountingMode === 'strict_3h'
        ? bolusType.type === 'regular'
          ? 240
          : 180
        : Math.max(240, bolusType.durationMin || 240);
    if (t <= onsetMin) return 0;
    if (t >= durMin) return 1.0;

    const u = Math.max(0, Math.min(1, (t - onsetMin) / (durMin - onsetMin)));
    const pOnset =
      bolusType.type === 'ultra_rapid' ? 1.50 : bolusType.type === 'regular' ? 1.75 : 1.60;
    const pTail =
      bolusType.type === 'ultra_rapid' ? 2.25 : bolusType.type === 'regular' ? 1.85 : 2.10;
    return Math.max(0, Math.min(1.0, 1 - Math.pow(1 - Math.pow(u, pOnset), pTail)));
  };

  // Basal background active compensation:
  // Если базальный инсулин не задан ни в профиле, ни в дневнике — дрейф равен 0 (без автоматических допущений).
  // Учитывает плоский профиль аналогов (Лантус/Туджео/Тресиба/Левемир) и выраженный пик НПХ-инсулинов (Протафан/Хумулин НПХ на 4-8 ч).
  const loggedBasalUnitsTotal = useMemo(() => {
    if (dayBasalLogs.length === 0) return 0;
    const recent24h = dayBasalLogs.filter(
      (l) => now.getTime() - parseTimestamp(l.timestamp) <= 24 * 3600 * 1000
    );
    return (recent24h.length > 0 ? recent24h : dayBasalLogs.slice(-2)).reduce(
      (sum, l) => sum + (Number(l.units) || 0),
      0
    );
  }, [dayBasalLogs, now]);

  const effectiveDailyBasalUnits = dailyBasalUnits > 0 ? dailyBasalUnits : loggedBasalUnitsTotal;
  const hourlyBasalUnits = effectiveDailyBasalUnits > 0 ? effectiveDailyBasalUnits / 24 : 0;
  const basalHourlyDrift =
    includeBasal && effectiveDailyBasalUnits > 0
      ? -Math.min(0.25, Math.max(0.06, parseFloat((hourlyBasalUnits * 0.12).toFixed(2))))
      : 0;

  // Функция расчёта вклада базального инсулина между опорным временем tStartMs и точкой tEndMs
  const getBasalNetBetween = (tStartMs: number, tEndMs: number): number => {
    if (!includeBasal || tEndMs <= tStartMs || effectiveDailyBasalUnits <= 0) return 0;
    const elapsedHours = Math.max(0, (tEndMs - tStartMs) / 3600000);
    const dampedHours = Math.min(5, elapsedHours);

    // Проверяем, является ли базальный инсулин пиковым НПХ (Протафан, Хумулин НПХ, Инсуман Базал, Биосулин Н, Ринсулин НПХ)
    const brandLower = (
      basalBrand ||
      dayBasalLogs[dayBasalLogs.length - 1]?.brand ||
      ''
    ).toLowerCase();
    const isNPH =
      brandLower.includes('протафан') ||
      brandLower.includes('protaphane') ||
      brandLower.includes('нпх') ||
      brandLower.includes('nph') ||
      brandLower.includes('инсуман базал') ||
      brandLower.includes('биосулин н');

    let peakMultiplier = 1.0;
    if (isNPH && dayBasalLogs.length > 0) {
      const midMs = (tStartMs + tEndMs) / 2;
      const latestBasalBeforeMid = [...dayBasalLogs]
        .reverse()
        .find((l) => parseTimestamp(l.timestamp) <= midMs);
      if (latestBasalBeforeMid) {
        const hoursSinceInj = (midMs - parseTimestamp(latestBasalBeforeMid.timestamp)) / 3600000;
        // У НПХ разгон через 1-1.5 ч, выраженный пик на 4-8 часах, спад к 14-16 часам
        if (hoursSinceInj < 1.0) {
          peakMultiplier = 0.4;
        } else if (hoursSinceInj >= 3.5 && hoursSinceInj <= 8.5) {
          peakMultiplier = 1.45;
        } else if (hoursSinceInj > 14) {
          peakMultiplier = 0.5;
        }
      }
    }

    return parseFloat((dampedHours * basalHourlyDrift * peakMultiplier).toFixed(2));
  };

  // Real-time Dynamic Timeline and Simulation Computation
  const simulation = useMemo(() => {
    const isRealTimeDiary = sourceMode === 'diary_realtime' && hasDiaryData && latestDiaryReading;
    const nowMs = now.getTime();

    // 1. Active meals from real diary (1-2 latest logs for milestone cards & scenario mode)
    const activeMeals: Array<{
      xe: number;
      startMs: number;
      speed: CarbSpeed;
      label: string;
      timeLabel: string;
    }> = [];

    // 2. Active boluses from real diary (1-2 latest logs within 3h / tail for milestone cards & scenario mode)
    const activeBoluses: Array<{
      units: number;
      startMs: number;
      label: string;
      timeLabel: string;
    }> = [];

    if (isRealTimeDiary) {
      recentDiaryFoodLogs.forEach((log) => {
        const mealXE = getMealXE(log);
        const ms = parseTimestamp(log.timestamp);
        if (mealXE > 0 && ms > 0) {
          const d = inferMealDigestibility(log);
          activeMeals.push({
            xe: mealXE,
            startMs: ms,
            speed: d.speed,
            label: log.foodName || log.name || 'Приём пищи',
            timeLabel: formatTime(ms),
          });
        }
      });

      recentDiaryBolusLogs.forEach((log) => {
        const ms = parseTimestamp(log.timestamp);
        if (log.units > 0 && ms > 0) {
          activeBoluses.push({
            units: log.units,
            startMs: ms,
            label: log.brand || log.insulinName || bolusBrand,
            timeLabel: formatTime(ms),
          });
        }
      });

      if (includeCurrentCalculatorMeal) {
        const calcMealMs = parseTimestamp(calculatorMealTime) || nowMs;
        // Проверяем, не был ли этот прием пищи уже записан в дневник только что (дедупликация)
        const isAlreadyInDiary = dayFoodLogs.some(
          (l) => Math.abs(parseTimestamp(l.timestamp) - calcMealMs) <= 5 * 60000 && Math.abs(getMealXE(l) - xe) < 0.2
        );
        if (xe > 0 && !isAlreadyInDiary) {
          activeMeals.push({
            xe,
            startMs: calcMealMs,
            speed: carbSpeed,
            label: isEn ? 'Current Meal (Calc)' : 'Текущий приём (Калькулятор)',
            timeLabel: formatTime(calcMealMs),
          });
        }
        if (includeCurrentCalculatorBolus && bolusDose > 0) {
          activeBoluses.push({
            units: bolusDose,
            startMs: calcMealMs,
            label: isEn ? 'Current Bolus (Calc)' : 'Текущий болюс (Калькулятор)',
            timeLabel: formatTime(calcMealMs),
          });
        }
      }
    } else {
      // Scenario Modeling Mode («Что если?»)
      // Строго привязываем ко времени замера сахара, приёма пищи и укола инсулина
      const scenMealMs = parseTimeToMs(scenarioMealTime, nowMs - 15 * 60000);
      const scenBolusMs = parseTimeToMs(scenarioBolusTime, nowMs - 10 * 60000);

      if (xe > 0) {
        activeMeals.push({
          xe,
          startMs: scenMealMs,
          speed: carbSpeed,
          label: isEn ? 'Meal' : 'Прием пищи',
          timeLabel: formatTime(scenMealMs),
        });
      }
      if (bolusDose > 0) {
        activeBoluses.push({
          units: bolusDose,
          startMs: scenBolusMs,
          label: isEn ? 'Bolus' : 'Укол инсулина',
          timeLabel: formatTime(scenBolusMs),
        });
      }
    }

    // Ground truth readings & timestamps:
    const readingMs = isRealTimeDiary && latestDiaryReading
      ? parseTimestamp(latestDiaryReading.timestamp)
      : parseTimeToMs(scenarioReadingTime, nowMs - 30 * 60000);
    const anchorGlucose = isRealTimeDiary && latestDiaryReading
      ? latestDiaryReading.value
      : startGlucose;
    const readingTimeLabel = formatTime(readingMs);
    const elapsedSinceReadingMin = Math.round((nowMs - readingMs) / 60000);

    const primaryMeal = activeMeals.length > 0 ? activeMeals[0] : null;
    const primaryBolus = activeBoluses.length > 0 ? activeBoluses[0] : null;

    // Суточный график: старт от начала окна dayStartMs
    const timelineStartMs = dayStartMs;
    const totalDurationMin = totalDayMinutes;
    const stepMin = 5;

    // Reference event time for 2-hour & 4-hour controls (postprandial/bolus)
    const eventRefMs = primaryMeal ? primaryMeal.startMs : primaryBolus ? primaryBolus.startMs : readingMs;

    // Неизменная стартовая база до первого замера суток (никогда не зависит от новых замеров за сегодня)
    const initialDayBaselineGlucose = priorReadingBeforeWindow
      ? priorReadingBeforeWindow.value
      : (profile?.targetGlucose || initialTargetProp || 6.0);

    // Полный хронологический список приёмов пищи и болюсов для каузального расчёта вперёд
    const causalDiaryMeals: Array<{
      xe: number;
      startMs: number;
      speed: CarbSpeed;
      gi?: number;
      fatProteinDelayMin?: number;
    }> = dayFoodLogs.map((log) => {
      const d = inferMealDigestibility(log);
      return {
        xe: getMealXE(log),
        startMs: parseTimestamp(log.timestamp),
        speed: d.speed,
        gi: d.gi,
        fatProteinDelayMin: d.fatProteinDelayMin,
      };
    });

    if (isRealTimeDiary && includeCurrentCalculatorMeal && xe > 0) {
      const calcMealMs = parseTimestamp(calculatorMealTime) || nowMs;
      const isAlreadyInDiary = dayFoodLogs.some(
        (l) => Math.abs(parseTimestamp(l.timestamp) - calcMealMs) <= 5 * 60000 && Math.abs(getMealXE(l) - xe) < 0.2
      );
      if (!isAlreadyInDiary) {
        const calcDigest = inferMealDigestibility(calculatorItems, carbSpeed);
        causalDiaryMeals.push({
          xe,
          startMs: calcMealMs,
          speed: carbSpeed,
          gi: calcDigest.gi,
          fatProteinDelayMin: calcDigest.fatProteinDelayMin,
        });
      }
    }

    const causalDiaryBoluses: Array<{
      units: number;
      startMs: number;
    }> = dayBolusLogs.map((log) => ({
      units: log.units,
      startMs: parseTimestamp(log.timestamp),
    }));
    if (isRealTimeDiary && includeCurrentCalculatorMeal && includeCurrentCalculatorBolus && bolusDose > 0) {
      const calcMealMs = parseTimestamp(calculatorMealTime) || nowMs;
      causalDiaryBoluses.push({
        units: bolusDose,
        startMs: calcMealMs,
      });
    }

    // Функция накопленного снижения от физ. активности, Авто-датчиков и Google Fit к минуте minOffset.
    // Накопленная утилизация глюкозы мышцами монотонно возрастает во время активности и в течение 180 мин
    // пост-тренировочного окна (GLUT4-транслокация и восполнение гликогена +35%), после чего фиксируется
    // на достигнутом уровне без искусственного обратного подъёма сахара.
    const getSessionDropAtMinute = (sess: PhysicalActivitySession, minOffset: number): number => {
      const sStart = sess.startMinuteOffset;
      const sEnd = sStart + sess.durationMin;
      const baseRate = sess.intensity === 'vigorous' ? 0.075 : sess.intensity === 'moderate' ? 0.052 : 0.032;
      const stepBonusRate =
        sess.steps && sess.durationMin > 0
          ? Math.min(0.018, ((sess.steps / 1000) * 0.14) / sess.durationMin)
          : 0;
      const rate = baseRate + stepBonusRate;

      if (minOffset <= sStart) return 0;
      if (minOffset <= sEnd) {
        return (minOffset - sStart) * rate;
      }
      const baseDrop = sess.durationMin * rate;
      const postMin = minOffset - sEnd;
      // В течение 3 часов (180 мин) после завершения тренировки мышечный захват глюкозы (GLUT4)
      // плавно добавляет ещё до +35% к накопленному снижению сахара
      if (postMin <= 180) {
        const postAccumFrac = Math.min(1, postMin / 180);
        return baseDrop + baseDrop * 0.35 * postAccumFrac;
      }
      return baseDrop * 1.35;
    };

    const getActivityDropAtMinute = (minOffset: number): number => {
      if (timelineActivitySessions.length === 0) return 0;
      let drop = 0;
      timelineActivitySessions.forEach((sess) => {
        drop += getSessionDropAtMinute(sess, minOffset);
      });
      return drop;
    };

    // Расчёт чистого снижения от физической активности (Google Fit / Авто-датчики / спорт) для точки m относительно опорного замера anchorMin.
    // Каждая сессия действует строго в своё окно даты и времени: от startMinuteOffset до завершения пост-тренировочной фазы (startMinuteOffset + durationMin + 180 мин).
    const getNetActivityDropFromAnchor = (m: number, anchorMin: number): number => {
      if (timelineActivitySessions.length === 0) return 0;
      let netDrop = 0;
      timelineActivitySessions.forEach((sess) => {
        const sStart = sess.startMinuteOffset;
        const sEnd = sStart + sess.durationMin;
        const sRecoveryEnd = sEnd + 180;
        if (m <= sStart) return;
        // Если опорный замер сахара был сделан уже ПОСЛЕ полного завершения тренировки и её 3-часового окна восстановления
        // (например, тренировка была вчера, а замер — сегодня), эта прошлая тренировка уже учтена в новом замере
        if (anchorMin > sRecoveryEnd) return;

        if (anchorMin < 0 || anchorMin <= sStart) {
          netDrop += getSessionDropAtMinute(sess, m);
        } else if (m > anchorMin) {
          const dAtM = getSessionDropAtMinute(sess, m);
          const dAtAnchor = getSessionDropAtMinute(sess, anchorMin);
          const postAnchorDelta = Math.max(0, dAtM - dAtAnchor);
          if (postAnchorDelta > 0.02) {
            netDrop += postAnchorDelta;
          } else if (anchorMin >= sStart && anchorMin <= sEnd) {
            const baseRate = sess.intensity === 'vigorous' ? 0.075 : sess.intensity === 'moderate' ? 0.052 : 0.032;
            const stepBonusRate =
              sess.steps && sess.durationMin > 0
                ? Math.min(0.018, ((sess.steps / 1000) * 0.14) / sess.durationMin)
                : 0;
            const rate = baseRate + stepBonusRate;
            const elapsedAfterAnchor = Math.max(0, m - anchorMin);
            if (elapsedAfterAnchor <= sess.durationMin) {
              netDrop += elapsedAfterAnchor * rate;
            } else {
              const directDrop = sess.durationMin * rate;
              const postMin = elapsedAfterAnchor - sess.durationMin;
              const postFrac = Math.min(1, postMin / 180);
              netDrop += directDrop + directDrop * 0.35 * postFrac;
            }
          }
        }
      });
      return netDrop;
    };

    // Карта точных замеров по их уникальным минутным смещениям
    const readingByMinOffset = new Map<number, (typeof dayReadingsWithOffsets)[0]>();
    dayReadingsWithOffsets.forEach((r) => {
      readingByMinOffset.set(r.assignedMinOffset, r);
    });

    const rawNowMinOffset = Math.max(
      0,
      Math.min(totalDurationMin, Math.round((nowMs - timelineStartMs) / 60000))
    );
    const latestReadingAssignedMin =
      dayReadingsWithOffsets.length > 0
        ? dayReadingsWithOffsets[dayReadingsWithOffsets.length - 1].assignedMinOffset
        : -1;
    const nowMinOffset = Math.min(
      totalDurationMin,
      Math.max(rawNowMinOffset, latestReadingAssignedMin)
    );
    const scenReadingMin = Math.max(
      0,
      Math.min(totalDurationMin, Math.round((readingMs - timelineStartMs) / 60000))
    );

    // Собираем сетку 5-минутных шагов + точные минуты всех замеров + старт/финиш тренировок Google Fit + минуту СЕЙЧАС
    const offsetSet = new Set<number>();
    for (let m = 0; m <= totalDurationMin; m += stepMin) {
      offsetSet.add(m);
    }
    dayReadingsWithOffsets.forEach((r) => {
      if (r.assignedMinOffset >= 0 && r.assignedMinOffset <= totalDurationMin) {
        offsetSet.add(r.assignedMinOffset);
      }
    });
    timelineActivitySessions.forEach((sess) => {
      if (sess.startMinuteOffset >= 0 && sess.startMinuteOffset <= totalDurationMin) {
        offsetSet.add(sess.startMinuteOffset);
      }
      const endMin = sess.startMinuteOffset + sess.durationMin;
      if (endMin >= 0 && endMin <= totalDurationMin) {
        offsetSet.add(endMin);
      }
    });
    offsetSet.add(nowMinOffset);
    if (!isRealTimeDiary) {
      offsetSet.add(scenReadingMin);
    }
    const allMinuteOffsets = Array.from(offsetSet).sort((a, b) => a - b);

    const points: Array<{
      minuteOffset: number; // minutes from dayStartMs (0 = 00:00)
      minuteFromNow: number; // minutes from current clock NOW (0 = now)
      timestamp: Date;
      timeLabel: string;
      glucose: number;
      glucoseWithActivity: number; // Направление 1: Google Fit (с физ. активностью)
      glucoseWithoutActivity: number; // Направление 2: Без физической активности
      rawActivityDrop: number;
      foodRise: number;
      bolusDrop: number;
      iobDrop: number;
      basalNet: number;
      activityDrop: number;
      isPast: boolean;
      isNow: boolean;
      isTarget: boolean;
      isHypo: boolean;
      exactReading: (typeof dayReadingsWithOffsets)[0] | null;
    }> = [];

    let minGlucose = 999;
    let maxGlucose = -999;
    let peakPoint: any = null;

    // СТРОГО КАУЗАЛЬНОЕ ПОСТРОЕНИЕ ГРАФИКА ВПЕРЁД ВО ВРЕМЕНИ (ДВА НАПРАВЛЕНИЯ КРИВОЙ):
    // 1) Направление Google Fit (glucoseWithActivity) — с учётом захвата глюкозы мышцами (GLUT4)
    // 2) Направление Без физической активности (glucoseWithoutActivity) — траектория без нагрузки
    for (const m of allMinuteOffsets) {
      const pointTime = new Date(timelineStartMs + m * 60 * 1000);
      const pointMs = pointTime.getTime();
      const minFromNow = m - nowMinOffset;
      const isPast = m < nowMinOffset;
      const isNow = m === nowMinOffset;

      let baseGlucoseWithoutActivity = initialDayBaselineGlucose;
      let totalFoodRise = 0;
      let totalBolusDrop = 0;
      let iobDrop = 0;
      let basalNet = 0;
      let totalActivityDrop = 0;

      const exactReading = readingByMinOffset.get(m) || null;
      const isScenarioActiveAtM = !isRealTimeDiary && m >= scenReadingMin;

      if (!isScenarioActiveAtM) {
        const prevReadings = dayReadingsWithOffsets.filter((r) => r.assignedMinOffset <= m);
        const prevR = prevReadings[prevReadings.length - 1] || null;

        if (exactReading) {
          // Фактический замер сахара: точка старта, в которой оба направления кривой сходятся в фактическом замере
          causalDiaryMeals.forEach((meal) => {
            if (pointMs >= meal.startMs) {
              const elapsed = Math.round((pointMs - meal.startMs) / 60000);
              const cxeFactor = activeUK > 0 ? activeUK * activeISF : Math.max(2.0, (activeISF || 2.0) * 1.5);
              totalFoodRise += meal.xe * cxeFactor * getFoodFraction(elapsed, meal.speed, meal.gi, meal.fatProteinDelayMin);
            }
          });
          causalDiaryBoluses.forEach((bolus) => {
            if (pointMs >= bolus.startMs) {
              const elapsed = Math.round((pointMs - bolus.startMs) / 60000);
              totalBolusDrop += bolus.units * activeISF * getBolusFraction(elapsed);
            }
          });
          totalActivityDrop = 0;
          baseGlucoseWithoutActivity = exactReading.value;
        } else if (prevR) {
          // Строго каузальное развитие вперёд от последнего совершённого замера prevR
          const t1 = prevR.effectiveMs;
          const t1Min = prevR.assignedMinOffset;

          causalDiaryMeals.forEach((meal) => {
            const fMs = meal.startMs;
            if (pointMs >= fMs && t1 - fMs <= 300 * 60000) {
              const elapsedPoint = Math.max(0, Math.round((pointMs - fMs) / 60000));
              const elapsedReading = Math.max(0, Math.round((t1 - fMs) / 60000));
              const fracPoint = pointMs >= fMs ? getFoodFraction(elapsedPoint, meal.speed, meal.gi, meal.fatProteinDelayMin) : 0;
              const fracReading = t1 >= fMs ? getFoodFraction(elapsedReading, meal.speed, meal.gi, meal.fatProteinDelayMin) : 0;
              const cxeFactor = activeUK > 0 ? activeUK * activeISF : Math.max(2.0, (activeISF || 2.0) * 1.5);
              const potRise = meal.xe * cxeFactor;
              totalFoodRise += potRise * Math.max(0, fracPoint - fracReading);
            }
          });

          causalDiaryBoluses.forEach((bolus) => {
            const bMs = bolus.startMs;
            if (pointMs >= bMs && t1 - bMs <= 300 * 60000) {
              const elapsedPoint = Math.max(0, Math.round((pointMs - bMs) / 60000));
              const elapsedReading = Math.max(0, Math.round((t1 - bMs) / 60000));
              const fracPoint = pointMs >= bMs ? getBolusFraction(elapsedPoint) : 0;
              const fracReading = t1 >= bMs ? getBolusFraction(elapsedReading) : 0;
              const potDrop = bolus.units * activeISF;
              totalBolusDrop += potDrop * Math.max(0, fracPoint - fracReading);
            }
          });

          totalActivityDrop = getNetActivityDropFromAnchor(m, t1Min);
          basalNet = getBasalNetBetween(t1, pointMs);
          baseGlucoseWithoutActivity = prevR.value + totalFoodRise - totalBolusDrop + basalNet;
        } else {
          // До самого первого замера за сутки
          causalDiaryMeals.forEach((meal) => {
            const fMs = meal.startMs;
            if (pointMs >= fMs) {
              const elapsed = Math.max(0, Math.round((pointMs - fMs) / 60000));
              const cxeFactor = activeUK > 0 ? activeUK * activeISF : Math.max(2.0, (activeISF || 2.0) * 1.5);
              totalFoodRise += meal.xe * cxeFactor * getFoodFraction(elapsed, meal.speed, meal.gi, meal.fatProteinDelayMin);
            }
          });

          causalDiaryBoluses.forEach((bolus) => {
            const bMs = bolus.startMs;
            if (pointMs >= bMs) {
              const elapsed = Math.max(0, Math.round((pointMs - bMs) / 60000));
              totalBolusDrop += bolus.units * activeISF * getBolusFraction(elapsed);
            }
          });

          totalActivityDrop = getNetActivityDropFromAnchor(m, -1);
          basalNet = getBasalNetBetween(timelineStartMs, pointMs);
          baseGlucoseWithoutActivity = initialDayBaselineGlucose + totalFoodRise - totalBolusDrop + basalNet;
        }
      } else {
        // Сценарное моделирование («Что если?») начиная с момента времени сценарного замера scenReadingMin
        if (m === scenReadingMin) {
          baseGlucoseWithoutActivity = startGlucose;
          totalActivityDrop = 0;
        } else {
          activeMeals.forEach((meal) => {
            const elapsedPoint = Math.max(0, Math.round((pointMs - meal.startMs) / 60000));
            const elapsedReading = Math.max(0, Math.round((readingMs - meal.startMs) / 60000));
            const fracPoint = pointMs >= meal.startMs ? getFoodFraction(elapsedPoint, meal.speed) : 0;
            const fracReading = readingMs >= meal.startMs ? getFoodFraction(elapsedReading, meal.speed) : 0;
            const cxeFactor = activeUK > 0 ? activeUK * activeISF : Math.max(2.0, (activeISF || 2.0) * 1.5);
            const potRise = meal.xe * cxeFactor;
            const netFrac = Math.max(0, fracPoint - fracReading);
            totalFoodRise += potRise * netFrac;
          });

          activeBoluses.forEach((bolus) => {
            const elapsedPoint = Math.max(0, Math.round((pointMs - bolus.startMs) / 60000));
            const elapsedReading = Math.max(0, Math.round((readingMs - bolus.startMs) / 60000));
            const fracPoint = pointMs >= bolus.startMs ? getBolusFraction(elapsedPoint) : 0;
            const fracReading = readingMs >= bolus.startMs ? getBolusFraction(elapsedReading) : 0;
            const potDrop = bolus.units * activeISF;
            const netFrac = Math.max(0, fracPoint - fracReading);
            totalBolusDrop += potDrop * netFrac;
          });

          const scenBolusMatchesDiary =
            activeBoluses.length > 0 &&
            recentDiaryBolusLogs.some(
              (b) => Math.abs(parseTimestamp(b.timestamp) - activeBoluses[0].startMs) <= 5 * 60000
            );
          if (initialIOBProp > 0 && !scenBolusMatchesDiary) {
            const iobHorizon = 150;
            const elapsedFromReading = Math.max(0, m - scenReadingMin);
            const frac = elapsedFromReading <= iobHorizon ? 1 - Math.pow(1 - elapsedFromReading / iobHorizon, 1.5) : 1.0;
            iobDrop = initialIOBProp * activeISF * frac;
          }

          totalActivityDrop = getNetActivityDropFromAnchor(m, scenReadingMin);
          basalNet = getBasalNetBetween(readingMs, pointMs);

          baseGlucoseWithoutActivity =
            startGlucose + totalFoodRise - totalBolusDrop - iobDrop + basalNet;
        }
      }

      const glucoseWithoutActivity = parseFloat(
        Math.max(1.8, Math.min(28.0, baseGlucoseWithoutActivity)).toFixed(1)
      );
      const glucoseWithActivity = parseFloat(
        Math.max(1.8, Math.min(28.0, baseGlucoseWithoutActivity - totalActivityDrop)).toFixed(1)
      );
      const effectiveActivityDrop = parseFloat(
        Math.max(0, glucoseWithoutActivity - glucoseWithActivity).toFixed(1)
      );
      const calculatedGlucose = includeActivityInForecast
        ? glucoseWithActivity
        : glucoseWithoutActivity;

      const hhmm = `${String(pointTime.getHours()).padStart(2, '0')}:${String(pointTime.getMinutes()).padStart(2, '0')}`;
      const isYesterday = pointMs < todayStartMs;
      const isTomorrow = pointMs >= todayStartMs + 24 * 3600 * 1000;
      const formattedPointLabel = isYesterday
        ? `${isEn ? 'Yest' : 'Вчера'} ${hhmm}`
        : isTomorrow
        ? `${isEn ? 'Tmrw' : 'Завтра'} ${hhmm}`
        : hhmm;

      const lowestAtM = Math.min(glucoseWithActivity, glucoseWithoutActivity);
      const highestAtM = Math.max(glucoseWithActivity, glucoseWithoutActivity);
      if (lowestAtM < minGlucose) minGlucose = lowestAtM;
      if (highestAtM > maxGlucose) {
        maxGlucose = highestAtM;
        peakPoint = {
          minuteOffset: m,
          minFromNow,
          glucose: calculatedGlucose,
          time: pointTime,
          timeLabel: formattedPointLabel,
        };
      }

      const ptObj = {
        minuteOffset: m,
        minuteFromNow: minFromNow,
        timestamp: pointTime,
        timeLabel: formattedPointLabel,
        glucose: calculatedGlucose,
        glucoseWithActivity,
        glucoseWithoutActivity,
        rawActivityDrop: effectiveActivityDrop,
        foodRise: parseFloat(totalFoodRise.toFixed(1)),
        bolusDrop: parseFloat(totalBolusDrop.toFixed(1)),
        iobDrop: parseFloat(iobDrop.toFixed(1)),
        basalNet,
        activityDrop: effectiveActivityDrop,
        isPast,
        isNow,
        isTarget: calculatedGlucose >= targetMin && calculatedGlucose <= targetMax,
        isHypo: calculatedGlucose < 3.9,
        exactReading,
      };

      points.push(ptObj);
    }

    // Milestone points:
    // 1. Point at reading
    const latestOffsetReading =
      isRealTimeDiary && dayReadingsWithOffsets.length > 0
        ? dayReadingsWithOffsets[dayReadingsWithOffsets.length - 1]
        : null;
    const pointAtReading = latestOffsetReading
      ? points.find((p) => p.minuteOffset === latestOffsetReading.assignedMinOffset) || points[0]
      : points.reduce((best, cur) => {
          return Math.abs(cur.timestamp.getTime() - readingMs) < Math.abs(best.timestamp.getTime() - readingMs) ? cur : best;
        }, points[0]);

    // 2. Point at meal
    const pointAtMeal = primaryMeal ? points.reduce((best, cur) => {
      return Math.abs(cur.timestamp.getTime() - primaryMeal.startMs) < Math.abs(best.timestamp.getTime() - primaryMeal.startMs) ? cur : best;
    }, points[0]) : null;

    // 3. Point at bolus
    const pointAtBolus = primaryBolus ? points.reduce((best, cur) => {
      return Math.abs(cur.timestamp.getTime() - primaryBolus.startMs) < Math.abs(best.timestamp.getTime() - primaryBolus.startMs) ? cur : best;
    }, points[0]) : null;

    // 4. Point at now
    const pointAtNow =
      points.find((p) => p.isNow) ||
      points.reduce((best, cur) => {
        return Math.abs(cur.minuteFromNow) < Math.abs(best.minuteFromNow) ? cur : best;
      }, points[0]);

    // 5. Point at 2h control from event (120 min)
    const target2hMs = eventRefMs + 120 * 60 * 1000;
    const pointAt2h = points.reduce((best, cur) => {
      return Math.abs(cur.timestamp.getTime() - target2hMs) < Math.abs(best.timestamp.getTime() - target2hMs) ? cur : best;
    }, points[0]);

    // 6. Point at 4h stabilization from event (240 min)
    const target4hMs = eventRefMs + 240 * 60 * 1000;
    const pointAt4h = points.reduce((best, cur) => {
      return Math.abs(cur.timestamp.getTime() - target4hMs) < Math.abs(best.timestamp.getTime() - target4hMs) ? cur : best;
    }, points[0]);

    // Trend calculation right now
    const nowIdx = points.findIndex((p) => p.minuteOffset === pointAtNow.minuteOffset);
    let delta5m = 0;
    if (nowIdx >= 0 && nowIdx < points.length - 1) {
      const nextPt = points[nowIdx + 1];
      const dtMin = Math.max(1, nextPt.minuteOffset - points[nowIdx].minuteOffset);
      delta5m = parseFloat((((nextPt.glucose - points[nowIdx].glucose) / dtMin) * 5).toFixed(2));
    }
    const hourlyRate = parseFloat((delta5m * 12).toFixed(1));
    const maxActivityDrop = points.reduce((m, p) => Math.max(m, p.activityDrop), 0);

    return {
      points,
      minGlucose,
      maxGlucose,
      maxActivityDrop,
      peakPoint: peakPoint || { minFromNow: 45, minuteOffset: 45, glucose: maxGlucose, time: now, timeLabel: formatTime(now) },
      pointAtNow,
      pointAtReading,
      pointAtMeal,
      pointAtBolus,
      pointAt2h,
      pointAt4h,
      delta5m,
      hourlyRate,
      anchorTime: new Date(readingMs),
      anchorGlucose,
      readingMs,
      readingTimeLabel,
      primaryMeal,
      primaryBolus,
      mealTimeMs: primaryMeal?.startMs || null,
      mealTimeLabel: primaryMeal ? formatTime(primaryMeal.startMs) : null,
      mealXE: primaryMeal?.xe || 0,
      bolusTimeMs: primaryBolus?.startMs || null,
      bolusTimeLabel: primaryBolus ? formatTime(primaryBolus.startMs) : null,
      bolusUnits: primaryBolus?.units || 0,
      timelineStartMs,
      timelineStartTimeLabel: formatTime(timelineStartMs),
      eventRefMs,
      eventRefTimeLabel: formatTime(eventRefMs),
      elapsedSinceReadingMin,
      totalDurationMin,
      activeMealsCount: activeMeals.length,
      activeBolusesCount: activeBoluses.length,
    };
  }, [
    sourceMode,
    hasDiaryData,
    latestDiaryReading,
    startGlucose,
    now,
    xe,
    bolusDose,
    activeUK,
    activeISF,
    activeTarget,
    initialIOBProp,
    carbSpeed,
    includeBasal,
    dailyBasalUnits,
    bolusType,
    targetMin,
    targetMax,
    dayStartMs,
    dayEndMs,
    totalDayMinutes,
    dayGlucoseReadings,
    dayReadingsWithOffsets,
    priorReadingBeforeWindow,
    profile?.targetGlucose,
    initialTargetProp,
    dayFoodLogs,
    dayBolusLogs,
    dayBasalLogs,
    recentDiaryFoodLogs,
    recentDiaryBolusLogs,
    includeCurrentCalculatorMeal,
    includeCurrentCalculatorBolus,
    bolusAccountingMode,
    calculatorItems,
    calculatorMealTime,
    scenarioReadingTime,
    scenarioMealTime,
    scenarioBolusTime,
    isEn,
    bolusBrand,
    basalBrand,
    effectiveDailyBasalUnits,
    includeActivityInForecast,
    timelineActivitySessions,
    todayStartMs,
  ]);

  // Playback timer: when isPlayingControlPoint is active, advance control point along the curve step by step
  useEffect(() => {
    if (!isPlayingControlPoint) return;
    const interval = setInterval(() => {
      setSelectedMinuteOffset((prev) => {
        const current = prev !== null ? prev : (simulation.pointAtNow?.minuteOffset ?? 0);
        const maxOffset = simulation.points[simulation.points.length - 1]?.minuteOffset ?? 240;
        const next = current + 5;
        if (next > maxOffset) {
          return 0; // loop back to timeline start
        }
        return next;
      });
    }, 350);
    return () => clearInterval(interval);
  }, [isPlayingControlPoint, simulation.points, simulation.pointAtNow]);

  // Selected or hovered point data for inspection
  const selectedPoint =
    selectedMinuteOffset !== null
      ? simulation.points.find((p) => p.minuteOffset === selectedMinuteOffset) || simulation.pointAtNow
      : simulation.pointAtNow;

  // Real-time hovered point under mouse cursor on the SVG chart
  const [hoveredPointOffset, setHoveredPointOffset] = useState<number | null>(null);

  const activePoint = useMemo(() => {
    if (hoveredPointOffset !== null) {
      const pt = simulation.points.find((p) => p.minuteOffset === hoveredPointOffset);
      if (pt) return pt;
    }
    return selectedPoint;
  }, [hoveredPointOffset, selectedPoint, simulation.points]);

  const getPointChipDetails = (pt: typeof simulation.pointAtNow | null | undefined) => {
    if (!pt) return { chipTitle: '', chipIcon: '' };
    const ptMs = pt.timestamp.getTime();
    const isReading =
      Boolean(pt.exactReading) ||
      pt.minuteOffset === simulation.pointAtReading?.minuteOffset;
    const isMeal =
      pt.minuteOffset === simulation.pointAtMeal?.minuteOffset ||
      dayFoodLogs.some((m) => Math.abs(parseTimestamp(m.timestamp) - ptMs) <= 2.5 * 60000);
    const isBolus =
      pt.minuteOffset === simulation.pointAtBolus?.minuteOffset ||
      dayBolusLogs.some((b) => Math.abs(parseTimestamp(b.timestamp) - ptMs) <= 2.5 * 60000);
    const isBasal = dayBasalLogs.some(
      (b) => Math.abs(parseTimestamp(b.timestamp) - ptMs) <= 2.5 * 60000
    );
    const isActivity = timelineActivitySessions.some(
      (act) => Math.abs(act.startMinuteOffset - pt.minuteOffset) <= 2.5
    );
    const isPeak = pt.minuteOffset === simulation.peakPoint?.minuteOffset;
    const is2h = pt.minuteOffset === simulation.pointAt2h?.minuteOffset;
    const is4h = pt.minuteOffset === simulation.pointAt4h?.minuteOffset;
    const isEnd5h =
      pt.minuteOffset === simulation.points[simulation.points.length - 1]?.minuteOffset;

    let chipTitle = isEn ? `Now (${pt.timeLabel})` : `Сейчас (${pt.timeLabel})`;
    let chipIcon = '📍 ';
    if (pt.isNow) { chipTitle = isEn ? `NOW (${pt.timeLabel})` : `СЕЙЧАС (${pt.timeLabel})`; chipIcon = '📍 '; }
    else if (isEnd5h) { chipTitle = isEn ? `+5h Max (${pt.timeLabel})` : `Сейчас • +5ч (${pt.timeLabel})`; chipIcon = '🏁 '; }
    else if (isReading) { chipTitle = isEn ? `Reading (${pt.timeLabel})` : `Сейчас • Замер (${pt.timeLabel})`; chipIcon = '🩸 '; }
    else if (isMeal) { chipTitle = isEn ? `Meal (${pt.timeLabel})` : `Сейчас • Еда (${pt.timeLabel})`; chipIcon = '🍽️ '; }
    else if (isBolus) { chipTitle = isEn ? `Bolus (${pt.timeLabel})` : `Сейчас • Укол (${pt.timeLabel})`; chipIcon = '💉 '; }
    else if (isBasal) { chipTitle = isEn ? `Basal (${pt.timeLabel})` : `Сейчас • База (${pt.timeLabel})`; chipIcon = '🌙 '; }
    else if (isActivity) { chipTitle = isEn ? `Activity (${pt.timeLabel})` : `Сейчас • Спорт (${pt.timeLabel})`; chipIcon = '🏃 '; }
    else if (isPeak) { chipTitle = isEn ? `Peak (${pt.timeLabel})` : `Сейчас • Пик (${pt.timeLabel})`; chipIcon = '🏔️ '; }
    else if (is2h) { chipTitle = isEn ? `2h Check (${pt.timeLabel})` : `Сейчас • 2ч (${pt.timeLabel})`; chipIcon = '🎯 '; }
    else if (is4h) { chipTitle = isEn ? `4h Final (${pt.timeLabel})` : `Сейчас • 4ч (${pt.timeLabel})`; chipIcon = '🏁 '; }

    return { chipTitle, chipIcon };
  };

  const activePointDetails = getPointChipDetails(activePoint);

  // User-consented predictive hypoglycemia trendline settings & simulation curve analysis
  const [hypoSettings, setHypoSettings] = useState<HypoTrendAlertSettings>(() =>
    loadHypoTrendSettings(profile?.hypoThreshold || 3.9)
  );
  const [hypoModalFeedback, setHypoModalFeedback] = useState<string | null>(null);

  useEffect(() => {
    const onSettingsSync = (e: Event) => {
      const custom = e as CustomEvent<HypoTrendAlertSettings>;
      if (custom.detail) {
        setHypoSettings(custom.detail);
      } else {
        setHypoSettings(loadHypoTrendSettings(profile?.hypoThreshold || 3.9));
      }
    };
    window.addEventListener('diaba_hypo_trend_settings_updated', onSettingsSync);
    return () => window.removeEventListener('diaba_hypo_trend_settings_updated', onSettingsSync);
  }, [profile?.hypoThreshold]);

  const handleUpdateHypoSettings = (patch: Partial<HypoTrendAlertSettings>) => {
    setHypoSettings((prev) => {
      const updated = { ...prev, ...patch };
      saveHypoTrendSettings(updated);
      return updated;
    });
  };

  // Analyze forward 24h simulation curve from "now" for impending hypoglycemia + planned/recent activity snack advice
  const simulationHypoAnalysis = useMemo<HypoTrendAnalysisResult>(() => {
    const threshold = hypoSettings.hypoThresholdMmol || profile?.hypoThreshold || 3.9;
    const horizon = hypoSettings.horizonMinutes || 60;
    const nowOffset = simulation.pointAtNow?.minuteOffset ?? 0;
    const currentGluc = simulation.pointAtNow?.glucose ?? simulation.anchorGlucose;
    const slope = simulation.hourlyRate;

    const activitySnackAdvice = evaluateActivityHypoRiskAndSnackAdvice({
      currentGlucose: currentGluc,
      baseHourlySlopeMmol: slope,
      hypoThresholdMmol: threshold,
      earlyWarningMmol: hypoSettings.earlyWarningMmol,
      horizonMinutes: horizon,
      sessions: timelineActivitySessions,
      referenceNow: now,
    });

    // Look ahead along the simulated trajectory (up to 180 minutes ahead from now)
    const futurePoints = simulation.points.filter(
      (p) => p.minuteOffset >= nowOffset && p.minuteOffset <= nowOffset + Math.max(horizon, 180)
    );
    const firstHypoPoint = futurePoints.find((p) => p.glucose < threshold);
    const pointAtHorizon =
      futurePoints.find((p) => p.minuteOffset >= nowOffset + horizon) ||
      futurePoints[futurePoints.length - 1] ||
      simulation.pointAtNow;
    const projectedAtHorizon = pointAtHorizon ? pointAtHorizon.glucose : currentGluc;

    if (currentGluc < threshold) {
      return {
        hasEnoughData: true,
        riskLevel: 'current_hypo',
        currentGlucose: currentGluc,
        currentTimestamp: now.toISOString(),
        hourlySlopeMmol: slope,
        projectedGlucoseAtHorizon: projectedAtHorizon,
        minutesToHypo: 0,
        predictedHypoTimeLabel: simulation.pointAtNow?.timeLabel || null,
        hypoThreshold: threshold,
        horizonMinutes: horizon,
        recommendedFastCarbsGrams: Math.max(15, activitySnackAdvice.fastCarbsGrams),
        recommendedFastCarbsXE: 1.5,
        recommendedSlowCarbsGrams: activitySnackAdvice.slowCarbsGrams,
        recommendedTotalSnackCarbsGrams: Math.max(15, activitySnackAdvice.totalSnackCarbsGrams),
        recommendedTotalSnackXE: activitySnackAdvice.totalSnackXE || 1.5,
        activitySnackAdvice,
        summaryRu: `Гипогликемия сейчас по кривой: ${currentGluc.toFixed(1)} ммоль/л (тренд ${slope > 0 ? '+' : ''}${slope} ммоль/л/ч)`,
        summaryEn: `Active hypoglycemia on curve: ${currentGluc.toFixed(1)} mmol/L (trend ${slope > 0 ? '+' : ''}${slope} mmol/L/h)`,
        actionRu: activitySnackAdvice.hasActivityFactor
          ? activitySnackAdvice.snackAdviceRu
          : 'Примите 15 г быстрых углеводов (1.5 ХЕ) и проверьте сахар через 15 минут (Правило 15–15).',
        actionEn: activitySnackAdvice.hasActivityFactor
          ? activitySnackAdvice.snackAdviceEn
          : 'Take 15g fast carbs and recheck blood glucose in 15 minutes (15-15 Rule).',
        projectedPoints: [],
      };
    }

    if (firstHypoPoint || activitySnackAdvice.adjustedRiskLevel === 'imminent_hypo') {
      const minsToHypo = firstHypoPoint
        ? Math.max(1, firstHypoPoint.minuteOffset - nowOffset)
        : activitySnackAdvice.minutesUntilStart || 30;
      const minFutureGluc = Math.min(...futurePoints.map((p) => p.glucose));
      const fastCarbs = Math.max(
        minFutureGluc < 3.2 || slope <= -2.0 ? 20 : 15,
        activitySnackAdvice.fastCarbsGrams
      );
      return {
        hasEnoughData: true,
        riskLevel: 'imminent_hypo',
        currentGlucose: currentGluc,
        currentTimestamp: now.toISOString(),
        hourlySlopeMmol: slope,
        projectedGlucoseAtHorizon: projectedAtHorizon,
        minutesToHypo: minsToHypo,
        predictedHypoTimeLabel: firstHypoPoint?.timeLabel || null,
        hypoThreshold: threshold,
        horizonMinutes: horizon,
        recommendedFastCarbsGrams: fastCarbs,
        recommendedFastCarbsXE: parseFloat((fastCarbs / 10).toFixed(1)),
        recommendedSlowCarbsGrams: activitySnackAdvice.slowCarbsGrams,
        recommendedTotalSnackCarbsGrams: fastCarbs + activitySnackAdvice.slowCarbsGrams,
        recommendedTotalSnackXE: parseFloat(((fastCarbs + activitySnackAdvice.slowCarbsGrams) / 12).toFixed(1)),
        activitySnackAdvice,
        summaryRu: `Кривая прогнозирует снижение ниже ${threshold.toFixed(1)} ммоль/л через ~${minsToHypo} мин (${firstHypoPoint ? `к ${firstHypoPoint.timeLabel}, ` : ''}минимум ${minFutureGluc.toFixed(1)} ммоль/л)`,
        summaryEn: `Curve predicts dropping below ${threshold.toFixed(1)} mmol/L in ~${minsToHypo} min (min ${minFutureGluc.toFixed(1)} mmol/L)`,
        actionRu: activitySnackAdvice.hasActivityFactor
          ? activitySnackAdvice.snackAdviceRu
          : `Рекомендуется упреждающий прием ${fastCarbs} г быстрых углеводов (${(fastCarbs / 10).toFixed(1)} ХЕ) для предотвращения гипогликемии.`,
        actionEn: activitySnackAdvice.hasActivityFactor
          ? activitySnackAdvice.snackAdviceEn
          : `Preemptively take ${fastCarbs}g fast carbs to prevent predicted hypoglycemia.`,
        projectedPoints: [],
      };
    }

    if (
      slope <= -1.2 ||
      projectedAtHorizon <= hypoSettings.earlyWarningMmol ||
      activitySnackAdvice.adjustedRiskLevel === 'watch'
    ) {
      return {
        hasEnoughData: true,
        riskLevel: 'watch',
        currentGlucose: currentGluc,
        currentTimestamp: now.toISOString(),
        hourlySlopeMmol: slope,
        projectedGlucoseAtHorizon: projectedAtHorizon,
        minutesToHypo: null,
        predictedHypoTimeLabel: null,
        hypoThreshold: threshold,
        horizonMinutes: horizon,
        recommendedFastCarbsGrams: activitySnackAdvice.fastCarbsGrams || 10,
        recommendedFastCarbsXE: 1.0,
        recommendedSlowCarbsGrams: activitySnackAdvice.slowCarbsGrams,
        recommendedTotalSnackCarbsGrams: activitySnackAdvice.totalSnackCarbsGrams || 10,
        recommendedTotalSnackXE: activitySnackAdvice.totalSnackXE || 1.0,
        activitySnackAdvice,
        summaryRu: `Нисходящий тренд (${slope} ммоль/л/ч): расчётный СК через ${horizon} мин — ${projectedAtHorizon.toFixed(1)} ммоль/л`,
        summaryEn: `Downward trend (${slope} mmol/L/h): projected glucose in ${horizon} min is ${projectedAtHorizon.toFixed(1)} mmol/L`,
        actionRu: activitySnackAdvice.hasActivityFactor
          ? activitySnackAdvice.snackAdviceRu
          : 'Контролируйте самочувствие и держите под рукой быстрые углеводы.',
        actionEn: activitySnackAdvice.hasActivityFactor
          ? activitySnackAdvice.snackAdviceEn
          : 'Monitor symptoms and keep fast-acting carbs nearby.',
        projectedPoints: [],
      };
    }

    return {
      hasEnoughData: true,
      riskLevel: 'none',
      currentGlucose: currentGluc,
      currentTimestamp: now.toISOString(),
      hourlySlopeMmol: slope,
      projectedGlucoseAtHorizon: projectedAtHorizon,
      minutesToHypo: null,
      predictedHypoTimeLabel: null,
      hypoThreshold: threshold,
      horizonMinutes: horizon,
      recommendedFastCarbsGrams: activitySnackAdvice.fastCarbsGrams,
      recommendedFastCarbsXE: 0,
      recommendedSlowCarbsGrams: activitySnackAdvice.slowCarbsGrams,
      recommendedTotalSnackCarbsGrams: activitySnackAdvice.totalSnackCarbsGrams,
      recommendedTotalSnackXE: activitySnackAdvice.totalSnackXE,
      activitySnackAdvice,
      summaryRu: `По линии тренда на ближайшие ${horizon} мин риск гипогликемии не прогнозируется (прогноз: ${projectedAtHorizon.toFixed(1)} ммоль/л)`,
      summaryEn: `No hypoglycemia predicted along the trendline for the next ${horizon} min (proj: ${projectedAtHorizon.toFixed(1)} mmol/L)`,
      actionRu: activitySnackAdvice.hasActivityFactor
        ? activitySnackAdvice.snackAdviceRu
        : 'Показатели в безопасном коридоре.',
      actionEn: activitySnackAdvice.hasActivityFactor
        ? activitySnackAdvice.snackAdviceEn
        : 'Trajectory remains above hypoglycemia threshold.',
      projectedPoints: [],
    };
  }, [simulation, hypoSettings, profile?.hypoThreshold, timelineActivitySessions, now]);

  // Auto-trigger notification if modal is open, user enabled auto-alerts, and simulation curve predicts imminent hypo
  useEffect(() => {
    if (!isOpen || !hypoSettings.enabled) return;
    if (
      simulationHypoAnalysis.riskLevel === 'imminent_hypo' ||
      simulationHypoAnalysis.riskLevel === 'current_hypo'
    ) {
      triggerHypoTrendNotification(simulationHypoAnalysis, { source: 'dynamics_simulation_curve' });
    }
  }, [isOpen, hypoSettings.enabled, simulationHypoAnalysis.riskLevel, simulationHypoAnalysis.predictedHypoTimeLabel]);

  // Scroll container and interactive dragging ("протягивание")
  const chartScrollRef = React.useRef<HTMLDivElement>(null);
  const chartCanvasWrapperRef = React.useRef<HTMLDivElement>(null);
  const chartSvgRef = React.useRef<SVGSVGElement>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const isDraggingRef = React.useRef<boolean>(false);
  const dragStartXRef = React.useRef<number>(0);
  const dragStartYRef = React.useRef<number>(0);
  const scrollStartXRef = React.useRef<number>(0);
  const scrollStartYRef = React.useRef<number>(0);
  const hasMovedRef = React.useRef<boolean>(false);

  // Zoom & Pan state for 2-finger pinch, buttons, and all-direction drag (X and Y)
  const [zoom, setZoom] = useState<number>(1.0); // 1.0 (100%) to 3.5 (350%)
  const zoomRef = React.useRef<number>(1.0);

  // Full-size enlarged window state (defaults to true for maximum full-window comfort)
  const [isFullscreenWindow, setIsFullscreenWindow] = useState<boolean>(true);

  // Pinch-to-zoom multi-touch tracking refs
  const initialPinchDistRef = React.useRef<number>(0);
  const initialPinchZoomRef = React.useRef<number>(1.0);
  const initialPinchCenterRef = React.useRef<{
    x: number;
    y: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });
  const touchStartPosRef = React.useRef<{
    x: number;
    y: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });
  const lastTapTimeRef = React.useRef<number>(0);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  // Chart Dimension Helpers: Past Completed History + Max 5-Hour Future Forecast (~90px per hour)
  // Compact vertical layout so top diary badges, plot area, the moving "Сейчас" bubble directly under the plot,
  // and the Date & Time labels at the bottom all fit inside the viewport without vertical scrolling
  const chartWidth = Math.max(2160, Math.round((totalDayMinutes / 60) * 90));
  const paddingTop = 86;
  const paddingBottom = 60;
  const plotHeight = 194;
  const chartHeight = paddingTop + plotHeight + paddingBottom; // 340
  const paddingX = 54;
  const paddingY = paddingTop;
  const plotWidth = chartWidth - paddingX * 2;
  const plotBottom = paddingTop + plotHeight; // 280

  const getCanvasMetrics = React.useCallback((z: number) => {
    const svgW = Math.round(chartWidth * z);
    const svgH = Math.round(chartHeight * z);
    const padTop = z > 1.01 ? Math.round(16 * z) : 4;
    const padBottom = z > 1.01 ? Math.round(16 * z) : 4;
    const padX = z > 1.01 ? Math.round(40 * z) : 12;
    const timelineH = 0;
    return {
      svgW,
      svgH,
      padTop,
      padBottom,
      padX,
      totalW: svgW + padX * 2,
      totalH: svgH + padTop + padBottom + timelineH,
    };
  }, [chartWidth, chartHeight]);

  const currentCanvasMetrics = getCanvasMetrics(zoom);

  const yMin = Math.max(
    0.5,
    Math.floor(Math.min(simulation.minGlucose, targetMin - 1.0)) - 1.2
  );
  const yMax = Math.min(25.0, Math.ceil(Math.max(simulation.maxGlucose + 1.5, targetMax + 2.0)));
  const yRange = Math.max(4.0, yMax - yMin);

  const totalMinSpan =
    simulation.points[simulation.points.length - 1].minuteOffset - simulation.points[0].minuteOffset;
  const minStart = simulation.points[0].minuteOffset;

  const getX = (minOffset: number) =>
    paddingX + ((minOffset - minStart) / Math.max(1, totalMinSpan)) * plotWidth;
  const getY = (val: number) => paddingY + plotHeight - ((val - yMin) / yRange) * plotHeight;

  // Split points into past (completed history up to NOW) and future (forecast ahead from NOW, including all scheduled today's Google Fit sessions)
  const pastPoints = simulation.points.filter((p) => p.isPast || p.isNow);
  const futurePoints = simulation.points.filter((p) => !p.isPast);

  // Path generator for SVG line
  const linePoints = simulation.points
    .map((p) => `${getX(p.minuteOffset).toFixed(1)},${getY(p.glucose).toFixed(1)}`)
    .join(' ');
  const areaPoints = `${getX(minStart).toFixed(1)},${getY(yMin).toFixed(1)} ${linePoints} ${getX(
    simulation.points[simulation.points.length - 1].minuteOffset
  ).toFixed(1)},${getY(yMin).toFixed(1)}`;

  const pastLinePoints = pastPoints
    .map((p) => `${getX(p.minuteOffset).toFixed(1)},${getY(p.glucose).toFixed(1)}`)
    .join(' ');

  const futureLinePoints = futurePoints
    .map((p) => `${getX(p.minuteOffset).toFixed(1)},${getY(p.glucose).toFixed(1)}`)
    .join(' ');

  // Activity Drop Visual Analysis (Google Fit & Physical Activity lowering zones)
  const hasActivityDrop =
    timelineActivitySessions.length > 0 &&
    simulation.points.some((p) => p.activityDrop > 0.05);

  const maxActivityDropVal = hasActivityDrop
    ? Math.max(...simulation.points.map((p) => p.activityDrop))
    : 0;

  // Compute Dual-Curve Branches (Направление 1: Google Fit vs Направление 2: Без физической активности)
  // strictly bound to each session's exact date and time window on the chart
  const activityDropRegions = useMemo(() => {
    if (timelineActivitySessions.length === 0) return [];

    return timelineActivitySessions
      .map((session) => {
        const sStart = session.startMinuteOffset;
        const sEnd = sStart + session.durationMin;
        const recoveryEnd = Math.min(totalMinSpan, sEnd + 180);
        const sessionHorizonEnd = Math.min(
          simulation.points[simulation.points.length - 1]?.minuteOffset ?? totalMinSpan,
          sEnd + 240
        );
        const baseRate =
          session.intensity === 'vigorous' ? 0.075 : session.intensity === 'moderate' ? 0.052 : 0.032;
        const stepBonusRate =
          session.steps && session.durationMin > 0
            ? Math.min(0.018, ((session.steps / 1000) * 0.14) / session.durationMin)
            : 0;
        const rate = baseRate + stepBonusRate;

        const getTheoreticalSessionDrop = (minOff: number): number => {
          if (minOff <= sStart) return 0;
          if (minOff <= sEnd) return parseFloat(((minOff - sStart) * rate).toFixed(1));
          const direct = session.durationMin * rate;
          const post = minOff - sEnd;
          if (post <= 180) {
            return parseFloat((direct + direct * 0.35 * Math.min(1, post / 180)).toFixed(1));
          }
          return parseFloat((direct * 1.35).toFixed(1));
        };

        // Find all simulation points strictly for this session's date & time window
        const rawPts = simulation.points.filter(
          (p) =>
            p.minuteOffset >= Math.max(0, sStart - 5) &&
            p.minuteOffset <= sessionHorizonEnd
        );

        if (rawPts.length < 2) return null;

        const ptsWithEffectiveDrop = rawPts.map((p) => {
          const effDrop =
            p.rawActivityDrop > 0.05 ? p.rawActivityDrop : getTheoreticalSessionDrop(p.minuteOffset);
          const gWithout =
            p.rawActivityDrop > 0.05
              ? p.glucoseWithoutActivity
              : parseFloat(Math.min(28.0, p.glucose + effDrop).toFixed(1));
          const gWith =
            p.rawActivityDrop > 0.05
              ? p.glucoseWithActivity
              : parseFloat(Math.max(1.8, gWithout - effDrop).toFixed(1));
          return {
            ...p,
            effectiveDrop: effDrop,
            dirWithoutActivity: gWithout,
            dirWithGoogleFit: gWith,
          };
        });

        const activePts = ptsWithEffectiveDrop.filter((p) => p.effectiveDrop > 0.02 || p.minuteOffset === sStart);
        if (activePts.length < 2) return null;

        // Peak drop point for this session (prefer end of workout or highest drop inside workout+recovery)
        const workoutAndRecoveryPts = activePts.filter((p) => p.minuteOffset <= recoveryEnd + 15);
        const candidatePts = workoutAndRecoveryPts.length >= 2 ? workoutAndRecoveryPts : activePts;
        const peakPoint = candidatePts.reduce(
          (max, cur) => (cur.effectiveDrop > max.effectiveDrop ? cur : max),
          candidatePts[0]
        );

        // Direction 2: Trajectory WITHOUT physical activity (Направление 2: Без физ. активности)
        const upper = activePts
          .map((p) => `${getX(p.minuteOffset).toFixed(1)},${getY(p.dirWithoutActivity).toFixed(1)}`)
          .join(' ');

        // Direction 1: Trajectory WITH Google Fit physical activity (Направление 1: Google Fit)
        const lowerForward = activePts
          .map((p) => `${getX(p.minuteOffset).toFixed(1)},${getY(p.dirWithGoogleFit).toFixed(1)}`)
          .join(' ');

        const lowerReversed = [...activePts]
          .reverse()
          .map((p) => `${getX(p.minuteOffset).toFixed(1)},${getY(p.dirWithGoogleFit).toFixed(1)}`)
          .join(' ');

        // Active workout segment only (from sStart to sEnd) for bold emerald drop line on the curve
        const workoutPts = activePts.filter(
          (p) => p.minuteOffset >= sStart - 5 && p.minuteOffset <= sEnd + 15
        );
        const workoutDropCurvePoints = (workoutPts.length >= 2 ? workoutPts : activePts)
          .map((p) => `${getX(p.minuteOffset).toFixed(1)},${getY(p.dirWithGoogleFit).toFixed(1)}`)
          .join(' ');

        const startPoint = activePts[0];
        const endHorizonPoint = activePts[activePts.length - 1];

        return {
          session,
          polygonPoints: `${upper} ${lowerReversed}`,
          baselinePoints: upper,
          loweredCurvePoints: lowerForward,
          workoutDropCurvePoints,
          startPoint,
          peakPoint,
          endHorizonPoint,
          peakDrop: peakPoint.effectiveDrop ?? 0,
          dirWithoutActivity: peakPoint.dirWithoutActivity ?? peakPoint.glucose ?? 6.0,
          dirWithGoogleFit: peakPoint.dirWithGoogleFit ?? peakPoint.glucose ?? 6.0,
          startMin: sStart,
          endMin: sEnd,
          recoveryEndMin: recoveryEnd,
          ptsCount: activePts.length,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
  }, [timelineActivitySessions, simulation.points, totalMinSpan]);

  // Target green corridor coordinates
  const targetTopY = getY(targetMax);
  const targetBottomY = getY(targetMin);
  const targetCorridorHeight = Math.max(4, targetBottomY - targetTopY);

  // Hypo line Y
  const hypoY = getY(3.9);

  // X position of NOW marker
  const nowPoint = simulation.pointAtNow;
  const nowX = nowPoint ? getX(nowPoint.minuteOffset) : paddingX;

  // Synchronously updates DOM canvas dimensions before adjusting scrollLeft/scrollTop
  // so browser never clamps scroll offsets to stale unzoomed dimensions
  const applyZoomChange = React.useCallback(
    (
      rawNextZoom: number,
      focal?: {
        currentX: number;
        currentY: number;
        startX: number;
        startY: number;
        startScrollLeft: number;
        startScrollTop: number;
        startZoom: number;
      }
    ) => {
      const nextZoom = Math.min(3.5, Math.max(1.0, parseFloat(rawNextZoom.toFixed(2))));
      const baseZoom = focal ? focal.startZoom : zoomRef.current;
      const el = chartScrollRef.current;
      const wrapperEl = chartCanvasWrapperRef.current;
      const svgEl = chartSvgRef.current;

      const prevM = getCanvasMetrics(baseZoom);
      const nextM = getCanvasMetrics(nextZoom);

      if (wrapperEl) {
        wrapperEl.style.width = `${nextM.totalW}px`;
        wrapperEl.style.height = `${nextM.totalH}px`;
        wrapperEl.style.paddingTop = `${nextM.padTop}px`;
        wrapperEl.style.paddingBottom = `${nextM.padBottom}px`;
        wrapperEl.style.paddingLeft = `${nextM.padX}px`;
        wrapperEl.style.paddingRight = `${nextM.padX}px`;
      }
      if (svgEl) {
        svgEl.setAttribute('width', String(nextM.svgW));
        svgEl.setAttribute('height', String(nextM.svgH));
        svgEl.style.width = `${nextM.svgW}px`;
        svgEl.style.height = `${nextM.svgH}px`;
        svgEl.style.minWidth = `${nextM.svgW}px`;
        svgEl.style.minHeight = `${nextM.svgH}px`;
      }

      if (el) {
        const currentCX = focal ? focal.currentX : el.clientWidth / 2;
        const currentCY = focal ? focal.currentY : el.clientHeight / 2;
        const startCX = focal ? focal.startX : currentCX;
        const startCY = focal ? focal.startY : currentCY;
        const baseSL = focal ? focal.startScrollLeft : el.scrollLeft;
        const baseST = focal ? focal.startScrollTop : el.scrollTop;

        const relX = Math.max(0, Math.min(1, (baseSL + startCX - prevM.padX) / Math.max(1, prevM.svgW)));
        const relY =
          baseZoom <= 1.01 && !focal
            ? 0.5
            : Math.max(0, Math.min(1, (baseST + startCY - prevM.padTop) / Math.max(1, prevM.svgH)));

        const targetSL = relX * nextM.svgW + nextM.padX - currentCX;
        const targetST =
          nextZoom <= 1.01
            ? 0
            : relY * nextM.svgH + nextM.padTop - currentCY;

        el.scrollLeft = Math.max(0, targetSL);
        el.scrollTop = Math.max(0, targetST);
      }

      zoomRef.current = nextZoom;
      setZoom(nextZoom);
    },
    [getCanvasMetrics]
  );

  // Auto-scroll to center on NOW ONLY ONCE on modal open (prevents snapping back while dragging)
  const hasInitialCenteredRef = React.useRef<boolean>(false);

  useEffect(() => {
    if (!isOpen) {
      hasInitialCenteredRef.current = false;
      return;
    }
    if (isOpen && !hasInitialCenteredRef.current && chartScrollRef.current && simulation.pointAtNow) {
      hasInitialCenteredRef.current = true;
      const timer = setTimeout(() => {
        const el = chartScrollRef.current;
        if (!el || !simulation.pointAtNow) return;
        const z = zoomRef.current;
        const m = getCanvasMetrics(z);
        const currentNowX = m.padX + getX(simulation.pointAtNow.minuteOffset) * z;
        const containerWidth = el.clientWidth;
        el.scrollTo({
          left: Math.max(0, currentNowX - containerWidth / 2),
          top: 0,
          behavior: 'smooth',
        });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isOpen, getCanvasMetrics]);

  // Helper to scroll chart to a specific minute offset smoothly
  const scrollToMinute = (minuteOffset: number) => {
    const el = chartScrollRef.current;
    if (!el) return;
    const z = zoomRef.current;
    const m = getCanvasMetrics(z);
    const targetX = m.padX + getX(minuteOffset) * z;
    const containerWidth = el.clientWidth;
    el.scrollTo({
      left: Math.max(0, targetX - containerWidth / 2),
      behavior: 'smooth',
    });
  };

  // Helper to pan chart by delta X / delta Y
  const handlePanBy = (dx: number, dy: number) => {
    const el = chartScrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: dx,
      top: dy,
      behavior: 'smooth',
    });
  };

  // Zoom Control Handlers
  const handleZoomIn = () => {
    applyZoomChange(zoomRef.current + 0.25);
  };

  const handleZoomOut = () => {
    applyZoomChange(zoomRef.current - 0.25);
  };

  const handleResetZoom = () => {
    applyZoomChange(1.0);
  };

  const handleSetPresetZoom = (val: number) => {
    applyZoomChange(val);
  };

  // Mouse drag-to-pan handlers ("протягивание" во все стороны: вверх, вниз, влево, вправо)
  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, input, a, select')) return;
    isDraggingRef.current = true;
    setIsDragging(true);
    hasMovedRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartYRef.current = e.clientY;
    if (chartScrollRef.current) {
      scrollStartXRef.current = chartScrollRef.current.scrollLeft;
      scrollStartYRef.current = chartScrollRef.current.scrollTop;
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current || !chartScrollRef.current) return;
    e.preventDefault();
    const dx = e.clientX - dragStartXRef.current;
    const dy = e.clientY - dragStartYRef.current;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      hasMovedRef.current = true;
    }
    chartScrollRef.current.scrollLeft = scrollStartXRef.current - dx;
    chartScrollRef.current.scrollTop = scrollStartYRef.current - dy;
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
    setIsDragging(false);
  };

  // Global mousemove/mouseup so fast dragging outside the chart box continues smoothly
  useEffect(() => {
    if (!isDragging) return;
    const onWinMouseMove = (e: MouseEvent) => {
      if (!isDraggingRef.current || !chartScrollRef.current) return;
      const dx = e.clientX - dragStartXRef.current;
      const dy = e.clientY - dragStartYRef.current;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        hasMovedRef.current = true;
      }
      chartScrollRef.current.scrollLeft = scrollStartXRef.current - dx;
      chartScrollRef.current.scrollTop = scrollStartYRef.current - dy;
    };
    const onWinMouseUp = () => {
      isDraggingRef.current = false;
      setIsDragging(false);
    };
    window.addEventListener('mousemove', onWinMouseMove);
    window.addEventListener('mouseup', onWinMouseUp);
    return () => {
      window.removeEventListener('mousemove', onWinMouseMove);
      window.removeEventListener('mouseup', onWinMouseUp);
    };
  }, [isDragging]);

  // Mobile Touch Gestures: Pinch-to-Zoom (двумя пальцами) & Multi-directional 2D Pan (вверх, вниз, влево, вправо, вбок)
  // Depends on [isOpen, activeTab, sourceMode, applyZoomChange] so listeners attach whenever modal opens!
  useEffect(() => {
    if (!isOpen || activeTab !== 'chart') return;
    const el = chartScrollRef.current;
    if (!el) return;

    const initPinchState = (t1: Touch, t2: Touch) => {
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      initialPinchDistRef.current = Math.max(10, dist);
      initialPinchZoomRef.current = zoomRef.current;

      const rect = el.getBoundingClientRect();
      const centerX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const centerY = (t1.clientY + t2.clientY) / 2 - rect.top;
      initialPinchCenterRef.current = {
        x: centerX,
        y: centerY,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
      };
      hasMovedRef.current = true;
    };

    const onTouchStart = (e: TouchEvent) => {
      if ((e.target as HTMLElement)?.closest('button, a, input, select')) return;

      if (e.touches.length >= 2) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        initPinchState(e.touches[0], e.touches[1]);
      } else if (e.touches.length === 1) {
        initialPinchDistRef.current = 0;
        const t = e.touches[0];
        touchStartPosRef.current = {
          x: t.clientX,
          y: t.clientY,
          scrollLeft: el.scrollLeft,
          scrollTop: el.scrollTop,
        };
        hasMovedRef.current = false;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if ((e.target as HTMLElement)?.closest('button, a, input, select')) return;

      if (e.touches.length >= 2) {
        // Two-finger Pinch-to-Zoom + simultaneous two-finger focal pan
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        if (initialPinchDistRef.current <= 0) {
          initPinchState(t1, t2);
          return;
        }
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const scale = dist / initialPinchDistRef.current;
        const rect = el.getBoundingClientRect();
        const currentCenterX = (t1.clientX + t2.clientX) / 2 - rect.left;
        const currentCenterY = (t1.clientY + t2.clientY) / 2 - rect.top;
        const center = initialPinchCenterRef.current;

        applyZoomChange(initialPinchZoomRef.current * scale, {
          currentX: currentCenterX,
          currentY: currentCenterY,
          startX: center.x,
          startY: center.y,
          startScrollLeft: center.scrollLeft,
          startScrollTop: center.scrollTop,
          startZoom: initialPinchZoomRef.current,
        });
      } else if (e.touches.length === 1) {
        // Single-finger 2D pan in all directions (up, down, left, right, diagonal)
        const t = e.touches[0];
        const dx = t.clientX - touchStartPosRef.current.x;
        const dy = t.clientY - touchStartPosRef.current.y;

        if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) {
          hasMovedRef.current = true;
          if (e.cancelable) e.preventDefault();
          e.stopPropagation();
          el.scrollLeft = touchStartPosRef.current.scrollLeft - dx;
          el.scrollTop = touchStartPosRef.current.scrollTop - dy;
        }
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        // Smooth transition from 2-finger pinch to 1-finger pan without jumping
        initialPinchDistRef.current = 0;
        const remaining = e.touches[0];
        touchStartPosRef.current = {
          x: remaining.clientX,
          y: remaining.clientY,
          scrollLeft: el.scrollLeft,
          scrollTop: el.scrollTop,
        };
      } else if (e.touches.length === 0) {
        initialPinchDistRef.current = 0;
        // Double-tap recognition to quickly toggle 2x zoom / 1x reset
        const nowTs = Date.now();
        if (!hasMovedRef.current && nowTs - lastTapTimeRef.current < 320) {
          const changed = e.changedTouches?.[0];
          const rect = el.getBoundingClientRect();
          const tapX = changed ? changed.clientX - rect.left : el.clientWidth / 2;
          const tapY = changed ? changed.clientY - rect.top : el.clientHeight / 2;
          if (zoomRef.current > 1.2) {
            applyZoomChange(1.0);
          } else {
            applyZoomChange(2.0, {
              currentX: tapX,
              currentY: tapY,
              startX: tapX,
              startY: tapY,
              startScrollLeft: el.scrollLeft,
              startScrollTop: el.scrollTop,
              startZoom: zoomRef.current,
            });
          }
          lastTapTimeRef.current = 0;
        } else {
          lastTapTimeRef.current = nowTs;
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        // Trackpad 2-finger pinch or Ctrl+Wheel zoom
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        const rect = el.getBoundingClientRect();
        const cursorX = e.clientX - rect.left;
        const cursorY = e.clientY - rect.top;
        const zoomFactor = Math.exp(-e.deltaY * 0.008);
        applyZoomChange(zoomRef.current * zoomFactor, {
          currentX: cursorX,
          currentY: cursorY,
          startX: cursorX,
          startY: cursorY,
          startScrollLeft: el.scrollLeft,
          startScrollTop: el.scrollTop,
          startZoom: zoomRef.current,
        });
      } else if (zoomRef.current > 1.01) {
        // Two-finger trackpad pan in zoomed state
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        el.scrollLeft += e.deltaX;
        el.scrollTop += e.deltaY;
      }
    };

    // Safari / WebKit native gesture events fallback for two-finger pinch
    let gestureStartZoom = 1.0;
    let gestureStartSL = 0;
    let gestureStartST = 0;
    const onGestureStart = (e: Event) => {
      if (e.cancelable) e.preventDefault();
      gestureStartZoom = zoomRef.current;
      gestureStartSL = el.scrollLeft;
      gestureStartST = el.scrollTop;
    };
    const onGestureChange = (e: Event) => {
      const ge = e as unknown as { scale?: number; clientX?: number; clientY?: number; cancelable?: boolean; preventDefault: () => void };
      if (ge.cancelable) ge.preventDefault();
      if (typeof ge.scale === 'number' && ge.scale > 0) {
        const rect = el.getBoundingClientRect();
        const cx = typeof ge.clientX === 'number' ? ge.clientX - rect.left : el.clientWidth / 2;
        const cy = typeof ge.clientY === 'number' ? ge.clientY - rect.top : el.clientHeight / 2;
        applyZoomChange(gestureStartZoom * ge.scale, {
          currentX: cx,
          currentY: cy,
          startX: cx,
          startY: cy,
          startScrollLeft: gestureStartSL,
          startScrollTop: gestureStartST,
          startZoom: gestureStartZoom,
        });
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart, { passive: false });
    el.addEventListener('gesturechange', onGestureChange, { passive: false });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
    };
  }, [isOpen, activeTab, sourceMode, applyZoomChange]);

  // Click on SVG curve to jump control point (only if not dragging/panning)
  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (hasMovedRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const svgX = (clientX / rect.width) * chartWidth;
    const clampedX = Math.max(paddingX, Math.min(chartWidth - paddingX, svgX));
    const frac = (clampedX - paddingX) / plotWidth;
    const minStart = simulation.points[0]?.minuteOffset || 0;
    const totalMinSpan = Math.max(1, simulation.points[simulation.points.length - 1]?.minuteOffset - minStart);
    const targetOffset = Math.round((minStart + frac * totalMinSpan) / 5) * 5;
    setIsPlayingControlPoint(false);
    setSelectedMinuteOffset(targetOffset);
    setHoveredPointOffset(null);
  };

  // Hover on SVG curve to track the point under cursor in real-time
  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isDraggingRef.current || hasMovedRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clientX = e.clientX - rect.left;
    const svgX = (clientX / rect.width) * chartWidth;
    const clampedX = Math.max(paddingX, Math.min(chartWidth - paddingX, svgX));
    const frac = (clampedX - paddingX) / plotWidth;
    const minStart = simulation.points[0]?.minuteOffset || 0;
    const totalMinSpan = Math.max(1, simulation.points[simulation.points.length - 1]?.minuteOffset - minStart);
    const targetOffset = minStart + frac * totalMinSpan;

    // Find closest point in simulation.points
    let closestPt = simulation.points[0];
    let minDiff = Math.abs(closestPt.minuteOffset - targetOffset);
    for (let i = 1; i < simulation.points.length; i++) {
      const diff = Math.abs(simulation.points[i].minuteOffset - targetOffset);
      if (diff < minDiff) {
        minDiff = diff;
        closestPt = simulation.points[i];
      }
    }
    setHoveredPointOffset(closestPt.minuteOffset);
  };

  const handleSvgMouseLeave = () => {
    setHoveredPointOffset(null);
  };

  // Real-time Trend description
  const getTrendBadge = (hourly: number) => {
    if (hourly <= -1.2) {
      return {
        icon: TrendingDown,
        labelRu: 'Стремительно снижается (активный болюс)',
        labelEn: 'Rapidly falling (active bolus)',
        color: 'text-amber-500 bg-amber-500/20 border-amber-500/30',
        arrow: '↓↓',
      };
    }
    if (hourly <= -0.4) {
      return {
        icon: TrendingDown,
        labelRu: 'Плавно снижается',
        labelEn: 'Falling smoothly',
        color: 'text-teal-400 bg-teal-500/20 border-teal-500/30',
        arrow: '↘',
      };
    }
    if (hourly >= 1.2) {
      return {
        icon: TrendingUp,
        labelRu: 'Быстро повышается (пик усвоения ХЕ)',
        labelEn: 'Rapidly rising (carb absorption peak)',
        color: 'text-amber-400 bg-amber-500/20 border-amber-500/30',
        arrow: '↑↑',
      };
    }
    if (hourly >= 0.4) {
      return {
        icon: TrendingUp,
        labelRu: 'Плавно повышается',
        labelEn: 'Rising smoothly',
        color: 'text-sky-400 bg-sky-500/20 border-sky-500/30',
        arrow: '↗',
      };
    }
    return {
      icon: Activity,
      labelRu: 'Стабилен (баланс)',
      labelEn: 'Stable (balanced)',
      color: 'text-emerald-400 bg-emerald-500/20 border-emerald-500/30',
      arrow: '→',
    };
  };

  const trendInfo = getTrendBadge(simulation.hourlyRate);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="glucose-dynamics-modal-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-1 sm:p-2 md:p-3 bg-black/85 backdrop-blur-md overflow-hidden"
    >
      <div
        className={`w-full ${
          isFullscreenWindow
            ? 'max-w-[99vw] sm:max-w-[98vw] 2xl:max-w-[1920px] h-[98vh] max-h-[98vh]'
            : 'max-w-5xl h-[92vh] max-h-[94vh]'
        } rounded-3xl border shadow-2xl overflow-hidden transition-all my-auto flex flex-col ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900 shadow-slate-900/20'
            : 'bg-[#0a121c] border-slate-700/80 text-slate-100 shadow-black/80'
        }`}
      >
        {/* Modal Header */}
        <div
          className={`px-2 sm:px-4 py-1.5 sm:py-2 border-b flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 ${
            isLight
              ? 'bg-gradient-to-r from-teal-50 via-sky-50 to-emerald-50 border-slate-200'
              : 'bg-gradient-to-r from-teal-950/50 via-slate-900 to-emerald-950/40 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
            <div className="hidden sm:flex w-8 h-8 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-500 text-slate-950 items-center justify-center shrink-0 shadow-sm">
              <Activity className="w-4 h-4 stroke-[2.3]" />
            </div>
            <div className="min-w-0 flex-1 flex flex-col justify-center">
              {/* Row 1: Title only so it never collides with badges or buttons */}
              <h3
                id="glucose-dynamics-modal-title"
                title={isEn ? 'Blood Glucose Dynamics & Forecast' : 'Прогноз динамики сахара во времени'}
                className="text-[11px] sm:text-xs md:text-sm font-black truncate leading-tight"
              >
                <span className="sm:hidden">{isEn ? 'Glucose Dynamics' : 'Прогноз динамики сахара'}</span>
                <span className="hidden sm:inline">{isEn ? 'Blood Glucose Dynamics & Forecast' : 'Прогноз динамики сахара во времени'}</span>
              </h3>

              {/* Row 2: Modeling badge + Live badge + optional desktop subtitle (keeps header height fixed & compact) */}
              <div className="flex items-center gap-1 sm:gap-1.5 mt-0.5 leading-none flex-nowrap min-w-0 overflow-hidden">
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[8px] sm:text-[9px] font-black bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-500/30 uppercase tracking-tight whitespace-nowrap shrink-0">
                  <Sparkles className="w-2.5 h-2.5 text-teal-500 shrink-0" />
                  <span>{isEn ? 'Modeling' : 'Моделирование'}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[8px] sm:text-[9px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap shrink-0">
                  <span className="relative flex h-1.5 w-1.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                  </span>
                  <span className="hidden sm:inline">{isEn ? 'Live Real-Time' : 'В реальном времени'}</span>
                  <span className="sm:hidden">Live</span>
                  <span className="font-mono text-[7.5px] sm:text-[8.5px] opacity-85">
                    {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </span>
                <span className={`hidden lg:inline text-[10px] truncate leading-none ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {isEn
                    ? '• 2h food peak & active insulin compensation'
                    : '• пик пищи через 2 ч и компенсация инсулином'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenAICalibration}
              title={isEn ? 'AI Forecast Calibration' : 'ИИ-Калибровка параметров модели прогноза'}
              className={`px-1.5 py-1 sm:px-2 sm:py-1 rounded-lg border text-[9.5px] sm:text-[10.5px] font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                appliedCalibrationBadge
                  ? 'bg-emerald-500/25 text-emerald-300 border-emerald-500/60 ring-1 ring-emerald-400'
                  : isLight
                  ? 'bg-gradient-to-r from-teal-50 to-emerald-50 hover:from-teal-100 hover:to-emerald-100 border-teal-300 text-teal-800'
                  : 'bg-gradient-to-r from-teal-950/80 to-emerald-950/80 hover:from-teal-900 hover:to-emerald-900 border-teal-600 text-teal-200'
              }`}
            >
              <Sparkles className="w-3 h-3 text-teal-400 animate-pulse shrink-0" />
              <span className="sm:hidden">{appliedCalibrationBadge ? (isEn ? 'AI✓' : 'ИИ✓') : (isEn ? 'AI' : 'ИИ')}</span>
              <span className="hidden sm:inline">
                {appliedCalibrationBadge ? (isEn ? 'AI: Tuned' : 'ИИ: Откалибр.') : (isEn ? 'AI Calibration' : 'ИИ-Калибровка')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('activity')}
              title={isEn ? 'Google Fit & Physical Activity' : 'Google Fit и физическая активность'}
              className={`px-1.5 py-1 sm:px-2 sm:py-1 rounded-lg border text-[9.5px] sm:text-[10.5px] font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                includeActivityInForecast
                  ? 'bg-emerald-500/25 text-emerald-300 border-emerald-500/60 ring-1 ring-emerald-400'
                  : googleFitConnected
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                  : isLight
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
              }`}
            >
              <HeartPulse className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="hidden md:inline">Google Fit</span>
              <span className="md:hidden">Fit</span>
              {includeActivityInForecast && (
                <span className="text-[8px] px-1 py-0.2 rounded bg-emerald-500 text-slate-950 font-black">
                  ВКЛ
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (simulation.pointAtNow) {
                  scrollToMinute(simulation.pointAtNow.minuteOffset);
                }
              }}
              title={isEn ? 'Center chart on current time' : 'Центрировать график на текущее время (NOW)'}
              className={`px-1.5 py-1 sm:px-2 sm:py-1 rounded-lg border text-[9.5px] sm:text-[10.5px] font-bold flex items-center gap-1 transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                isLight
                  ? 'bg-sky-50 hover:bg-sky-100 border-sky-300 text-sky-800'
                  : 'bg-sky-950/80 hover:bg-sky-900 border-sky-700 text-sky-200'
              }`}
            >
              <Target className="w-3 h-3 text-sky-500 shrink-0" />
              <span className="sm:hidden">{isEn ? 'Now' : 'Сейчас'}</span>
              <span className="hidden sm:inline">{isEn ? 'NOW' : 'К СЕЙЧАС'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetToCurrent}
              title={isEn ? 'Reset to current values' : 'Сбросить к значениям'}
              className={`p-1 sm:px-2 sm:py-1 rounded-lg border text-[9.5px] sm:text-[10.5px] font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
                isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                  : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-300'
              }`}
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span className="hidden md:inline">{isEn ? 'Reset' : 'Сброс'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreenWindow((prev) => !prev)}
              title={
                isFullscreenWindow
                  ? isEn
                    ? 'Exit full size'
                    : 'Свернуть из полноэкранного режима'
                  : isEn
                  ? 'Full size'
                  : 'Во весь размер (на весь экран)'
              }
              className={`p-1 sm:px-2 sm:py-1 rounded-lg border text-[9.5px] sm:text-[10.5px] font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
                isLight
                  ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                  : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-300'
              }`}
            >
              {isFullscreenWindow ? (
                <Minimize2 className="w-3 h-3 shrink-0" />
              ) : (
                <Maximize2 className="w-3 h-3 shrink-0" />
              )}
              <span className="hidden md:inline">
                {isFullscreenWindow
                  ? isEn
                    ? 'Compact'
                    : 'Компактно'
                  : isEn
                  ? 'Full Size'
                  : 'Во весь экран'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close' : 'Закрыть'}
              title={isEn ? 'Close' : 'Закрыть окно'}
              className={`p-1 sm:p-1.5 rounded-lg transition cursor-pointer active:scale-95 flex items-center justify-center shrink-0 ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-950 border border-slate-200'
                  : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80'
              }`}
            >
              <X className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </button>
          </div>
        </div>

        {/* Source Mode Toggle: Live Diary vs Scenario Modeling */}
        <div
          className={`px-2.5 sm:px-6 py-1 sm:py-2 border-b flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 text-[10.5px] sm:text-xs ${
            isLight ? 'bg-slate-100/80 border-slate-200' : 'bg-slate-900/80 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-1 sm:gap-1.5">
            <span className={`hidden sm:inline text-[11px] font-bold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {isEn ? 'Source Mode:' : 'Режим источника:'}
            </span>
            <div className="inline-flex rounded-lg sm:rounded-xl border p-0.5 border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => setSourceMode('diary_realtime')}
                className={`px-2 py-0.5 sm:px-3 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-bold transition flex items-center gap-1 sm:gap-1.5 cursor-pointer ${
                  sourceMode === 'diary_realtime'
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Radio className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>{isEn ? 'Real Diary' : 'Реальный дневник'}</span>
                {hasDiaryData && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('scenario_modeling')}
                className={`px-2 py-0.5 sm:px-3 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-bold transition flex items-center gap-1 sm:gap-1.5 cursor-pointer ${
                  sourceMode === 'scenario_modeling'
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Sliders className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>{isEn ? 'What-If' : 'Что если?'}</span>
              </button>
            </div>
          </div>

          {sourceMode === 'diary_realtime' && (
            <div className="flex items-center gap-2.5 sm:gap-4 flex-wrap">
              {(initialXEProp || 0) > 0 && (
                <label className="flex items-center gap-1.5 cursor-pointer text-[9.5px] sm:text-[11px] font-semibold text-slate-700 dark:text-slate-300 select-none">
                  <input
                    type="checkbox"
                    checked={includeCurrentCalculatorMeal}
                    onChange={(e) => {
                      userToggledCalcMealRef.current = true;
                      setIncludeCurrentCalculatorMeal(e.target.checked);
                    }}
                    className="rounded accent-teal-500 w-3 h-3 sm:w-3.5 sm:h-3.5 cursor-pointer"
                  />
                  <span className="hidden sm:inline">
                    {isEn
                      ? `Include meal from calculator (+${initialXEProp} BU • ${initialDigestibility.speed} absorption)`
                      : `Учесть еду из калькулятора (+${initialXEProp} ХЕ • ${initialDigestibility.labelRu})`}
                  </span>
                  <span className="sm:hidden">
                    +{initialXEProp} ХЕ ({initialDigestibility.speed === 'fast' ? 'быстр' : initialDigestibility.speed === 'slow' ? 'медл' : 'средн'})
                  </span>
                </label>
              )}

              {(initialBolusProp || 0) > 0 && includeCurrentCalculatorMeal && (
                <label className="flex items-center gap-1.5 cursor-pointer text-[9.5px] sm:text-[11px] font-semibold text-teal-700 dark:text-teal-300 select-none">
                  <input
                    type="checkbox"
                    checked={includeCurrentCalculatorBolus}
                    onChange={(e) => {
                      userToggledCalcBolusRef.current = true;
                      setIncludeCurrentCalculatorBolus(e.target.checked);
                    }}
                    className="rounded accent-teal-500 w-3 h-3 sm:w-3.5 sm:h-3.5 cursor-pointer"
                  />
                  <span className="hidden sm:inline">
                    {isEn
                      ? `+ Compensate with calculator bolus (+${initialBolusProp} U)`
                      : `+ Учесть расчётный болюс (+${initialBolusProp} ед.)`}
                  </span>
                  <span className="sm:hidden">
                    +{initialBolusProp} ед. болюса
                  </span>
                </label>
              )}
            </div>
          )}
        </div>

        {/* Real Diary Binding Banner */}
        {sourceMode === 'diary_realtime' && (
          <div
            className={`px-2.5 sm:px-6 py-1 sm:py-2 border-b text-[9.5px] sm:text-xs flex flex-col md:flex-row md:items-center justify-between gap-1 sm:gap-2 ${
              isLight
                ? 'bg-gradient-to-r from-teal-50 via-sky-50 to-emerald-50 border-teal-200 text-teal-950'
                : 'bg-gradient-to-r from-teal-950/40 via-slate-900 to-emerald-950/30 border-teal-500/30 text-teal-200'
            }`}
          >
            <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
              <div className="flex items-center gap-1 font-black text-teal-700 dark:text-teal-300 text-[9.5px] sm:text-xs shrink-0">
                <CheckCircle2 className="w-3 h-3 sm:w-4 sm:h-4 text-emerald-500 shrink-0" />
                <span className="hidden sm:inline">{isEn ? 'Strict Event Time Binding:' : 'Строгая привязка ко времени:'}</span>
                <span className="sm:hidden">{isEn ? 'Привязка:' : 'Привязка:'}</span>
              </div>
              <div className="flex items-center gap-0.5 sm:gap-1.5 text-[8.5px] sm:text-[11px] flex-wrap">
                {/* 1. Glucose reading rule */}
                <span className="inline-flex items-center gap-0.5 px-1 sm:px-2 py-0.2 sm:py-0.5 rounded border bg-white/80 dark:bg-slate-900/80 border-rose-300 dark:border-rose-700 font-medium shadow-2xs truncate">
                  <Activity className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-rose-500 shrink-0" />
                  <strong className="hidden sm:inline">{isEn ? 'Sugar reading: ' : 'Замер сахара: '}</strong>
                  <span className="text-rose-600 dark:text-rose-400 font-bold truncate">
                    {latestDiaryReading ? `${latestDiaryReading.value} ммоль (${simulation.readingTimeLabel})` : isEn ? 'None' : 'Нет'}
                  </span>
                </span>

                {/* 2. Meal rule */}
                <span className="inline-flex items-center gap-0.5 px-1 sm:px-2 py-0.2 sm:py-0.5 rounded border bg-white/80 dark:bg-slate-900/80 border-amber-300 dark:border-amber-700 font-medium shadow-2xs truncate">
                  <Utensils className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-amber-500 shrink-0" />
                  <strong className="hidden sm:inline">{isEn ? 'Meal: ' : 'Прием пищи: '}</strong>
                  <span className="text-amber-700 dark:text-amber-300 font-bold truncate">
                    {simulation.primaryMeal ? `${simulation.primaryMeal.xe} ХЕ (${simulation.mealTimeLabel})` : isEn ? 'None' : 'Нет'}
                  </span>
                </span>

                {/* 3. Bolus injection rule */}
                <span className="inline-flex items-center gap-0.5 px-1 sm:px-2 py-0.2 sm:py-0.5 rounded border bg-white/80 dark:bg-slate-900/80 border-teal-300 dark:border-teal-700 font-medium shadow-2xs truncate">
                  <Syringe className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-teal-500 shrink-0" />
                  <strong className="hidden sm:inline">{isEn ? 'Bolus: ' : 'Инъекция болюса: '}</strong>
                  <span className="text-teal-700 dark:text-teal-300 font-bold truncate">
                    {simulation.primaryBolus
                      ? `${simulation.primaryBolus.units} ед. (${simulation.bolusTimeLabel})`
                      : isEn
                      ? 'None'
                      : 'Нет'}
                  </span>
                </span>

                {/* 4. Modeling origin */}
                <span className="inline-flex items-center gap-0.5 px-1 sm:px-2 py-0.2 sm:py-0.5 rounded border bg-teal-500/15 border-teal-500/40 font-bold shadow-2xs text-teal-800 dark:text-teal-200 truncate">
                  <Play className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-teal-600 dark:text-teal-400 fill-teal-600 dark:fill-teal-400 shrink-0" />
                  <span className="hidden sm:inline">{isEn ? 'Model starts: ' : 'Моделирование: '}</span>
                  <span className="sm:hidden">{isEn ? 'Start: ' : 'Старт: '}</span>
                  <span className="underline underline-offset-2 font-mono">от {simulation.timelineStartTimeLabel}</span>
                </span>
              </div>
            </div>

            {/* Bolus Accounting Window Toggle */}
            <div className="flex items-center justify-between md:justify-end gap-1 shrink-0 text-[8.5px] sm:text-[11px] pt-0.5 md:pt-0 border-t md:border-t-0 border-teal-200/50 dark:border-teal-800/40">
              <span className="text-slate-500 dark:text-slate-400 font-semibold">{isEn ? 'Bolus window:' : 'Окно болюса:'}</span>
              <div className="inline-flex rounded border p-0.5 border-teal-300 dark:border-teal-700 bg-white/90 dark:bg-slate-900/90 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setBolusAccountingMode('tail_60m')}
                  title="3 часа основного действия плюс 60 мин остаточного хвоста (всего 240 мин)"
                  className={`px-1.5 sm:px-2 py-0.2 sm:py-0.5 rounded text-[8.5px] sm:text-[10px] font-bold transition cursor-pointer ${
                    bolusAccountingMode === 'tail_60m'
                      ? 'bg-teal-500 text-slate-950 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="hidden sm:inline">3 ч + 60 мин хвост</span>
                  <span className="sm:hidden">3ч + 60м хвост</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBolusAccountingMode('strict_3h')}
                  title="Строго за последние 3 часа (180 мин)"
                  className={`px-1.5 sm:px-2 py-0.5 rounded text-[9.5px] sm:text-[10px] font-bold transition cursor-pointer ${
                    bolusAccountingMode === 'strict_3h'
                      ? 'bg-teal-500 text-slate-950 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="hidden sm:inline">Строго 3 ч</span>
                  <span className="sm:hidden">Строго 3ч</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-2.5 sm:p-4 pb-20 space-y-3 overscroll-contain">
          {/* Real-time Dynamic Status Bar (Right Now) */}
          <div
            className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
              isLight
                ? 'bg-gradient-to-r from-teal-50/90 via-sky-50/70 to-emerald-50/90 border-teal-200 shadow-sm'
                : 'bg-gradient-to-r from-teal-950/40 via-slate-900/90 to-emerald-950/30 border-teal-500/40 shadow-lg'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-teal-500/20 text-teal-600 dark:text-teal-400 border border-teal-500/30 flex flex-col items-center justify-center shrink-0">
                  <span className="text-[9px] uppercase font-bold tracking-wider">{isEn ? 'NOW' : 'СЕЙЧАС'}</span>
                  <span className="text-sm font-black font-mono">
                    {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {isEn ? 'Estimated Blood Glucose Right Now:' : 'Расчётный сахар в крови прямо сейчас:'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-lg text-xs font-black border font-mono ${trendInfo.color}`}>
                      {trendInfo.arrow} {simulation.hourlyRate > 0 ? `+${simulation.hourlyRate}` : simulation.hourlyRate} {isEn ? 'mmol/L/h' : 'ммоль/л/ч'}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-2xl sm:text-3xl font-black font-mono text-teal-600 dark:text-teal-300">
                      {simulation.pointAtNow?.glucose.toFixed(1)}
                    </span>
                    <span className="text-xs font-bold text-slate-500">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      ({trendInfo.labelRu})
                    </span>
                  </div>
                </div>
              </div>

              {/* Status Pills */}
              <div className="flex flex-wrap items-center gap-2 sm:justify-end text-xs">
                {latestDiaryReading ? (
                  <div className={`px-2.5 py-1.5 rounded-xl border text-[11px] ${
                    isLight ? 'bg-white/80 border-slate-300' : 'bg-slate-950/60 border-slate-700'
                  }`}>
                    <span className="text-slate-500">{isEn ? 'Diary reading: ' : 'Замер из дневника: '}</span>
                    <strong className="font-bold text-teal-600 dark:text-teal-400">{latestDiaryReading.value} ммоль/л</strong>
                    <span className="text-slate-400 ml-1">
                      ({simulation.elapsedSinceReadingMin <= 0 ? 'сейчас' : `${simulation.elapsedSinceReadingMin} мин назад`})
                    </span>
                  </div>
                ) : (
                  <div className={`px-2.5 py-1.5 rounded-xl border text-[11px] ${
                    isLight ? 'bg-amber-50 text-amber-900 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}>
                    {isEn ? 'No diary reading within 5h' : 'Нет замера в дневнике за 5 ч (использован базовый расчёт)'}
                  </div>
                )}
                  <div className={`px-2.5 py-1.5 rounded-xl border text-[11px] ${
                  isLight ? 'bg-white/80 border-slate-300' : 'bg-slate-950/60 border-slate-700'
                }`}>
                  <span className="text-slate-500">{isEn ? 'Target: ' : 'Цель: '}</span>
                  <strong className="font-bold text-slate-900 dark:text-white">{initialTargetProp.toFixed(1)} ммоль/л</strong>
                </div>
              </div>
            </div>

            {/* Predictive Hypoglycemia Trendline Alert Sub-Bar inside Status Card */}
            <div
              className={`mt-3 pt-2.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                simulationHypoAnalysis.riskLevel === 'imminent_hypo' ||
                simulationHypoAnalysis.riskLevel === 'current_hypo'
                  ? isLight
                    ? 'border-rose-300 text-rose-900'
                    : 'border-rose-500/40 text-rose-200'
                  : isLight
                  ? 'border-teal-200/80 text-slate-700'
                  : 'border-slate-800 text-slate-300'
              }`}
            >
              <div className="flex items-start sm:items-center gap-2">
                <ShieldAlert
                  className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
                    simulationHypoAnalysis.riskLevel === 'imminent_hypo' ||
                    simulationHypoAnalysis.riskLevel === 'current_hypo'
                      ? 'text-rose-500 animate-bounce'
                      : simulationHypoAnalysis.riskLevel === 'watch'
                      ? 'text-amber-500'
                      : 'text-teal-500'
                  }`}
                />
                <div className="text-[11px] leading-snug space-y-1">
                  <div>
                    <span className="font-bold">
                      {isEn ? 'Trendline Hypo Alert: ' : 'Контроль гипо по тренду: '}
                    </span>
                    <span>
                      {isEn ? simulationHypoAnalysis.summaryEn : simulationHypoAnalysis.summaryRu}
                    </span>
                    {hypoModalFeedback && (
                      <span className="ml-2 font-bold text-teal-500 dark:text-teal-300">
                        • {hypoModalFeedback}
                      </span>
                    )}
                  </div>
                  {simulationHypoAnalysis.activitySnackAdvice?.hasActivityFactor && (
                    <div className="text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2 py-1">
                      <span className="font-extrabold">
                        🍎 {isEn ? 'AI Snack Advice (Activity-Adjusted): ' : 'Совет ИИ по перекусу (с учётом нагрузки): '}
                      </span>
                      <span>
                        {isEn
                          ? simulationHypoAnalysis.activitySnackAdvice.snackAdviceEn
                          : simulationHypoAnalysis.activitySnackAdvice.snackAdviceRu}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => handleUpdateHypoSettings({ enabled: !hypoSettings.enabled })}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1 transition cursor-pointer ${
                    hypoSettings.enabled
                      ? 'bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/40'
                      : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {hypoSettings.enabled ? (
                    <>
                      <Bell className="w-3 h-3 text-teal-500" />
                      <span>{isEn ? 'Auto-Alert: ON' : 'Авто-Push: Вкл'}</span>
                    </>
                  ) : (
                    <>
                      <BellOff className="w-3 h-3" />
                      <span>{isEn ? 'Auto-Alert: OFF' : 'Авто-Push: Выкл'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await triggerHypoTrendNotification(simulationHypoAnalysis, {
                      force: true,
                      source: 'dynamics_modal_manual',
                    });
                    setHypoModalFeedback(res.message);
                    setTimeout(() => setHypoModalFeedback(null), 4000);
                  }}
                  className="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-700 dark:text-rose-300 border border-rose-500/40 flex items-center gap-1 transition cursor-pointer active:scale-95"
                >
                  <Bell className="w-3 h-3" />
                  <span>{isEn ? 'Send Alert' : 'Уведомить'}</span>
                </button>

                {(simulationHypoAnalysis.riskLevel === 'imminent_hypo' ||
                  simulationHypoAnalysis.riskLevel === 'current_hypo') && (
                  <button
                    type="button"
                    onClick={() => {
                      scheduleHypo15MinRecheckTimer(simulationHypoAnalysis.currentGlucose);
                      setHypoModalFeedback(
                        isEn ? '15m recheck timer started' : 'Таймер 15 мин запущен'
                      );
                      setTimeout(() => setHypoModalFeedback(null), 4000);
                    }}
                    className="px-2 py-1 rounded-lg text-[10px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-300 border border-amber-500/40 flex items-center gap-1 transition cursor-pointer active:scale-95"
                  >
                    <Timer className="w-3 h-3" />
                    <span>{isEn ? '15m Timer' : 'Таймер 15м'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Key Metric Milestone Cards: Strictly bound events & clinical trajectory */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {/* Card 1: Sugar Reading Anchor */}
            <div
              className={`p-2.5 rounded-2xl border transition-all ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                <span>{isEn ? '1. Sugar Reading' : '1. Замер сахара'}</span>
                <Activity className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg sm:text-xl font-black font-mono text-rose-600 dark:text-rose-400">
                  {simulation.anchorGlucose.toFixed(1)}
                </span>
                <span className="text-[10px] font-medium text-slate-500">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
              </div>
              <div className="text-[10px] text-slate-400 truncate mt-0.5 font-medium">
                {simulation.readingTimeLabel ? `Время: ${simulation.readingTimeLabel}` : 'Исходный'}
              </div>
            </div>

            {/* Card 2: Meal Intake */}
            <div
              className={`p-2.5 rounded-2xl border transition-all ${
                isLight ? 'bg-amber-50/70 border-amber-200 text-amber-950' : 'bg-amber-950/20 border-amber-500/30 text-amber-200'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold opacity-80">
                <span>{isEn ? '2. Meal Intake' : '2. Прием пищи'}</span>
                <Utensils className="w-3.5 h-3.5 text-amber-500" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg sm:text-xl font-black font-mono text-amber-700 dark:text-amber-400">
                  {simulation.mealXE > 0 ? simulation.mealXE : 0}
                </span>
                <span className="text-[10px] font-medium opacity-80">{isEn ? 'BU' : 'ХЕ'}</span>
              </div>
              <div className="text-[10px] opacity-80 truncate mt-0.5 font-medium">
                {simulation.mealTimeLabel ? `Время: ${simulation.mealTimeLabel}` : (isEn ? 'No meal' : 'Нет приема пищи')}
              </div>
            </div>

            {/* Card 3: Bolus Injection */}
            <div
              className={`p-2.5 rounded-2xl border transition-all ${
                isLight ? 'bg-teal-50/70 border-teal-200 text-teal-950' : 'bg-teal-950/20 border-teal-500/30 text-teal-200'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold opacity-80">
                <span>{isEn ? '3. Bolus Dose' : '3. Укол болюса'}</span>
                <Syringe className="w-3.5 h-3.5 text-teal-500" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg sm:text-xl font-black font-mono text-teal-700 dark:text-teal-400">
                  {simulation.bolusUnits > 0 ? simulation.bolusUnits : 0}
                </span>
                <span className="text-[10px] font-medium opacity-80">{isEn ? 'U' : 'ед.'}</span>
              </div>
              <div className="text-[10px] opacity-80 truncate mt-0.5 font-medium">
                {simulation.bolusTimeLabel ? `Время: ${simulation.bolusTimeLabel}` : (isEn ? 'No bolus' : 'Нет болюса')}
              </div>
            </div>

            {/* Card 4: Peak after meal */}
            <div
              className={`p-2.5 rounded-2xl border transition-all ${
                simulation.maxGlucose > 9.5
                  ? isLight
                    ? 'bg-amber-50/80 border-amber-300 text-amber-950'
                    : 'bg-amber-950/20 border-amber-500/40 text-amber-200'
                  : isLight
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-emerald-950/20 border-emerald-500/30 text-emerald-200'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold opacity-80">
                <span>{isEn ? '4. Peak Glucose' : '4. Пик сахара'}</span>
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg sm:text-xl font-black font-mono">{simulation.maxGlucose.toFixed(1)}</span>
                <span className="text-[10px] font-medium opacity-80">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
              </div>
              <div className="text-[10px] opacity-80 truncate mt-0.5 font-medium">
                {simulation.peakPoint.timeLabel
                  ? `Время: ${simulation.peakPoint.timeLabel}`
                  : `+${simulation.peakPoint.minFromNow} мин`}
              </div>
            </div>

            {/* Card 5: 2 Hours Check */}
            <div
              className={`p-2.5 rounded-2xl border transition-all ${
                simulation.pointAt2h?.glucose >= targetMin && simulation.pointAt2h?.glucose <= targetMax
                  ? isLight
                    ? 'bg-teal-50 border-teal-200 text-teal-950'
                    : 'bg-teal-950/25 border-teal-500/40 text-teal-200'
                  : isLight
                  ? 'bg-sky-50 border-sky-200 text-sky-950'
                  : 'bg-sky-950/25 border-sky-500/40 text-sky-200'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold opacity-80">
                <span>{isEn ? '5. 2h Postprandial Peak' : '5. Пик через 2 ч'}</span>
                <Calendar className="w-3.5 h-3.5 text-teal-500" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg sm:text-xl font-black font-mono">
                  {simulation.pointAt2h?.glucose.toFixed(1)}
                </span>
                <span className="text-[10px] font-medium opacity-80">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
              </div>
              <div className="text-[10px] opacity-80 truncate mt-0.5 font-medium">
                {simulation.pointAt2h?.timeLabel} • {isEn ? '2h peak (food & insulin)' : 'Максимальный пик (еда + инсулин)'}
              </div>
            </div>

            {/* Card 6: 4 Hours Final Stabilization */}
            <div
              className={`p-2.5 rounded-2xl border transition-all ${
                simulation.pointAt4h?.glucose < 3.9
                  ? isLight
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-rose-950/30 border-rose-500/50 text-rose-200'
                  : isLight
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-bold'
                  : 'bg-emerald-950/30 border-emerald-500/50 text-emerald-200 font-bold'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold opacity-80">
                <span>{isEn ? '6. End Result (4h)' : '6. Итог 4 ч'}</span>
                <TrendingDown className="w-3.5 h-3.5 text-emerald-500" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg sm:text-xl font-black font-mono">
                  {simulation.pointAt4h?.glucose.toFixed(1)}
                </span>
                <span className="text-[10px] font-medium opacity-80">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
              </div>
              <div className="text-[10px] opacity-80 truncate mt-0.5 font-medium">
                {simulation.pointAt4h?.timeLabel} • финал болюса
              </div>
            </div>
          </div>

          {/* Interactive What-If Scenarios Panel (Visible in Modeling Mode or collapsible) */}
          {sourceMode === 'scenario_modeling' && (
            <div
              className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
                isLight ? 'bg-slate-50/90 border-slate-200' : 'bg-slate-900/40 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-300">
                  <Sliders className="w-4 h-4 text-teal-500" />
                  <span>
                    {isEn ? 'Interactive Model Parameters (What-If?)' : 'Параметры моделирования («Что если?»)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleResetToCurrent}
                  className={`text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer`}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{isEn ? 'Pre-fill from diary' : 'Заполнить из дневника'}</span>
                </button>
              </div>

              {/* Timeline Sequence & Modeling Origin Banner */}
              <div className="mb-3 p-2.5 rounded-xl border bg-teal-500/10 border-teal-500/30 text-teal-300 font-mono text-[11px] flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    {isEn ? 'Strict Event Time Sequence:' : 'Строгая привязка ко времени:'}{' '}
                    <span className="text-rose-400">Замер {simulation.readingTimeLabel}</span> →{' '}
                    <span className="text-amber-400">Еда {simulation.mealTimeLabel || '--:--'}</span> →{' '}
                    <span className="text-teal-300">Укол {simulation.bolusTimeLabel || '--:--'}</span>
                  </span>
                </div>
                <div className="px-2 py-0.5 rounded-md font-bold bg-slate-900 border border-teal-500/40 text-white">
                  {isEn ? `Modeling starts from: ${simulation.timelineStartTimeLabel}` : `Старт моделирования: от ${simulation.timelineStartTimeLabel}`}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Parameter 1: Starting Glucose & Reading Time */}
                <div
                  className={`p-2.5 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1.5">
                    <span className="flex items-center gap-1">
                      <Activity className="w-3.5 h-3.5 text-rose-500" />
                      {isEn ? '1. Blood Sugar Reading' : '1. Замер сахара в крови'}
                    </span>
                    <span className="font-mono text-xs font-extrabold text-rose-600 dark:text-rose-400">
                      {startGlucose.toFixed(1)} {isEn ? 'mmol/L' : 'ммоль/л'}
                    </span>
                  </div>

                  {/* Time Input & Quick Buttons for Reading */}
                  <div className="flex items-center justify-between gap-1 mb-2 bg-slate-900/60 p-1.5 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-400 font-medium">
                      {isEn ? 'Time:' : 'Время:'}
                    </span>
                    <input
                      type="time"
                      value={scenarioReadingTime}
                      onChange={(e) => setScenarioReadingTime(e.target.value)}
                      className="px-1.5 py-0.5 rounded font-mono font-bold text-xs bg-slate-800 text-white border border-rose-500/40 focus:outline-none"
                    />
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setScenarioReadingTime((t) => shiftTimeMinutes(t, -15))}
                        className="px-1.5 py-0.5 text-[9px] rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold"
                        title="-15 мин"
                      >
                        -15м
                      </button>
                      <button
                        type="button"
                        onClick={() => setScenarioReadingTime(formatTime(Date.now()))}
                        className="px-1.5 py-0.5 text-[9px] rounded bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 font-bold"
                        title="Текущее время"
                      >
                        Сейчас
                      </button>
                      <button
                        type="button"
                        onClick={() => setScenarioReadingTime((t) => shiftTimeMinutes(t, 15))}
                        className="px-1.5 py-0.5 text-[9px] rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold"
                        title="+15 мин"
                      >
                        +15м
                      </button>
                    </div>
                  </div>

                  {/* Glucose Value Range Controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setStartGlucose((v) => Math.max(2.0, parseFloat((v - 0.5).toFixed(1))))}
                      className="flex-1 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-bold text-xs cursor-pointer transition active:scale-95"
                    >
                      -0.5
                    </button>
                    <input
                      type="range"
                      min="3.0"
                      max="18.0"
                      step="0.1"
                      value={startGlucose}
                      onChange={(e) => setStartGlucose(parseFloat(e.target.value))}
                      className="w-24 accent-rose-500 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setStartGlucose((v) => Math.min(25.0, parseFloat((v + 0.5).toFixed(1))))}
                      className="flex-1 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-bold text-xs cursor-pointer transition active:scale-95"
                    >
                      +0.5
                    </button>
                  </div>
                </div>

                {/* Parameter 2: Bread Units (XE) & Meal Time */}
                <div
                  className={`p-2.5 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1.5">
                    <span className="flex items-center gap-1">
                      <Utensils className="w-3.5 h-3.5 text-amber-500" />
                      {isEn ? '2. Meal Intake' : '2. Прием пищи (ХЕ)'}
                    </span>
                    <span className="font-mono text-xs font-extrabold text-amber-600 dark:text-amber-400">
                      {xe.toFixed(1)} {isEn ? 'BU' : 'ХЕ'} (~{Math.round(xe * 12)}г)
                    </span>
                  </div>

                  {/* Time Input & Quick Buttons for Meal */}
                  <div className="flex items-center justify-between gap-1 mb-2 bg-slate-900/60 p-1.5 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-400 font-medium">
                      {isEn ? 'Time:' : 'Время:'}
                    </span>
                    <input
                      type="time"
                      value={scenarioMealTime}
                      onChange={(e) => setScenarioMealTime(e.target.value)}
                      className="px-1.5 py-0.5 rounded font-mono font-bold text-xs bg-slate-800 text-white border border-amber-500/40 focus:outline-none"
                    />
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setScenarioMealTime((t) => shiftTimeMinutes(t, -15))}
                        className="px-1.5 py-0.5 text-[9px] rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold"
                        title="-15 мин"
                      >
                        -15м
                      </button>
                      <button
                        type="button"
                        onClick={() => setScenarioMealTime(formatTime(Date.now()))}
                        className="px-1.5 py-0.5 text-[9px] rounded bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 font-bold"
                        title="Текущее время"
                      >
                        Сейчас
                      </button>
                      <button
                        type="button"
                        onClick={() => setScenarioMealTime((t) => shiftTimeMinutes(t, 15))}
                        className="px-1.5 py-0.5 text-[9px] rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold"
                        title="+15 мин"
                      >
                        +15м
                      </button>
                    </div>
                  </div>

                  {/* XE Value Range Controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setXe((v) => Math.max(0, parseFloat((v - 0.5).toFixed(1))))}
                      className="flex-1 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-bold text-xs cursor-pointer transition active:scale-95"
                    >
                      -0.5
                    </button>
                    <input
                      type="range"
                      min="0"
                      max="15"
                      step="0.1"
                      value={xe}
                      onChange={(e) => setXe(parseFloat(e.target.value))}
                      className="w-24 accent-amber-500 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setXe((v) => Math.min(25, parseFloat((v + 0.5).toFixed(1))))}
                      className="flex-1 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-bold text-xs cursor-pointer transition active:scale-95"
                    >
                      +0.5
                    </button>
                  </div>
                </div>

                {/* Parameter 3: Bolus Dose & Injection Time */}
                <div
                  className={`p-2.5 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1.5">
                    <span className="flex items-center gap-1">
                      <Syringe className="w-3.5 h-3.5 text-teal-500" />
                      {isEn ? '3. Bolus Injection' : '3. Укол инсулина (болюс)'}
                    </span>
                    <span className="font-mono text-xs font-extrabold text-teal-600 dark:text-teal-400">
                      {bolusDose.toFixed(1)} {isEn ? 'U' : 'ед.'}
                    </span>
                  </div>

                  {/* Time Input & Quick Buttons for Bolus */}
                  <div className="flex items-center justify-between gap-1 mb-2 bg-slate-900/60 p-1.5 rounded-lg border border-slate-800">
                    <span className="text-[10px] text-slate-400 font-medium">
                      {isEn ? 'Time:' : 'Время:'}
                    </span>
                    <input
                      type="time"
                      value={scenarioBolusTime}
                      onChange={(e) => setScenarioBolusTime(e.target.value)}
                      className="px-1.5 py-0.5 rounded font-mono font-bold text-xs bg-slate-800 text-white border border-teal-500/40 focus:outline-none"
                    />
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setScenarioBolusTime((t) => shiftTimeMinutes(t, -15))}
                        className="px-1.5 py-0.5 text-[9px] rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold"
                        title="-15 мин"
                      >
                        -15м
                      </button>
                      <button
                        type="button"
                        onClick={() => setScenarioBolusTime(formatTime(Date.now()))}
                        className="px-1.5 py-0.5 text-[9px] rounded bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 font-bold"
                        title="Текущее время"
                      >
                        Сейчас
                      </button>
                      <button
                        type="button"
                        onClick={() => setScenarioBolusTime((t) => shiftTimeMinutes(t, 15))}
                        className="px-1.5 py-0.5 text-[9px] rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold"
                        title="+15 мин"
                      >
                        +15м
                      </button>
                    </div>
                  </div>

                  {/* Bolus Value Range Controls */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBolusDose((v) => Math.max(0, parseFloat((v - 0.5).toFixed(1))))}
                      className="flex-1 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-bold text-xs cursor-pointer transition active:scale-95"
                    >
                      -0.5
                    </button>
                    <input
                      type="range"
                      min="0"
                      max="30"
                      step="0.1"
                      value={bolusDose}
                      onChange={(e) => setBolusDose(parseFloat(e.target.value))}
                      className="w-24 accent-teal-500 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => setBolusDose((v) => Math.min(40, parseFloat((v + 0.5).toFixed(1))))}
                      className="flex-1 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-bold text-xs cursor-pointer transition active:scale-95"
                    >
                      +0.5
                    </button>
                  </div>
                </div>
              </div>

              {/* Sub-row: Carb absorption speed + Basal toggle & drug info */}
              <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {isEn ? 'Carbs GI Speed:' : 'Скорость усвоения еды (ГИ):'}
                  </span>
                  <div className="inline-flex rounded-lg border p-0.5 border-slate-300 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setCarbSpeed('fast')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                        carbSpeed === 'fast'
                          ? 'bg-amber-500 text-slate-950 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {isEn ? 'Fast (45m)' : 'Быстрые (45 мин)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCarbSpeed('medium')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                        carbSpeed === 'medium'
                          ? 'bg-teal-500 text-slate-950 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {isEn ? 'Standard (60m)' : 'Обычные (60 мин)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCarbSpeed('slow')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                        carbSpeed === 'slow'
                          ? 'bg-indigo-500 text-white shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {isEn ? 'Slow (90m+)' : 'Медленные (90+ мин)'}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-600 dark:text-slate-300 select-none">
                    <input
                      type="checkbox"
                      checked={includeBasal}
                      onChange={(e) => setIncludeBasal(e.target.checked)}
                      className="rounded accent-teal-500 w-3.5 h-3.5 cursor-pointer"
                    />
                    <span>
                      {isEn
                        ? `Basal background (${basalBrand || 'Basal'})`
                        : `Базальный фон (${basalBrand.split(' ')[0] || 'Базал'})`}
                    </span>
                  </label>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {bolusType.labelRu.split('(')[0].trim()} • {isEn ? 'ISF:' : 'ФЧИ:'} {isf} •{' '}
                    {isEn ? 'CR:' : 'УК:'} {effectiveUK}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* View Selection Tabs (Clearly marked prominent buttons, responsive grid so Google Fit never overflows) */}
          <div className="space-y-1.5 pb-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                <Sliders className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                <span>{isEn ? 'Forecast Views & Integrations:' : 'Кнопки переключения разделов:'}</span>
              </div>

              {/* Selected / Active Point Badge */}
              {activePoint && (
                <div
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-mono font-bold ${
                    activePoint.isHypo
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      : activePoint.isTarget
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}
                >
                  <span>
                    {activePoint.isNow
                      ? isEn ? 'NOW' : 'СЕЙЧАС'
                      : activePoint.minuteFromNow > 0
                      ? `+${activePoint.minuteFromNow} мин`
                      : `${Math.abs(activePoint.minuteFromNow)} мин назад`}{' '}
                    ({activePoint.timeLabel}):
                  </span>
                  <span className="text-xs font-black">{activePoint.glucose.toFixed(1)} ммоль/л</span>
                </div>
              )}
            </div>

            {/* 4 Large Tactile Buttons in 2x2 grid on mobile, 4-col on sm+ */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-inner">
              {/* Button 1: Dynamic Graph */}
              <button
                type="button"
                onClick={() => setActiveTab('chart')}
                className={`py-2 px-2.5 sm:px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer border shadow-xs active:scale-[0.98] ${
                  activeTab === 'chart'
                    ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 border-teal-300 ring-2 ring-teal-400/50 shadow-md font-black'
                    : isLight
                    ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300/80 hover:border-teal-400/60'
                    : 'bg-slate-800 hover:bg-slate-750 text-slate-200 border-slate-700 hover:border-teal-500/60'
                }`}
              >
                <Activity className={`w-4 h-4 shrink-0 ${activeTab === 'chart' ? 'text-slate-950' : 'text-teal-500'}`} />
                <span className="truncate">{isEn ? 'Dynamic Graph' : 'График динамики'}</span>
              </button>

              {/* Button 2: Timeline Table */}
              <button
                type="button"
                onClick={() => setActiveTab('table')}
                className={`py-2 px-2.5 sm:px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer border shadow-xs active:scale-[0.98] ${
                  activeTab === 'table'
                    ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 border-teal-300 ring-2 ring-teal-400/50 shadow-md font-black'
                    : isLight
                    ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300/80 hover:border-teal-400/60'
                    : 'bg-slate-800 hover:bg-slate-750 text-slate-200 border-slate-700 hover:border-teal-500/60'
                }`}
              >
                <Layers className={`w-4 h-4 shrink-0 ${activeTab === 'table' ? 'text-slate-950' : 'text-sky-500'}`} />
                <span className="truncate">{isEn ? 'Timeline Table' : 'Почасовая таблица'}</span>
              </button>

              {/* Button 3: Insulin Curves */}
              <button
                type="button"
                onClick={() => setActiveTab('kinetics')}
                className={`py-2 px-2.5 sm:px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer border shadow-xs active:scale-[0.98] ${
                  activeTab === 'kinetics'
                    ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 border-teal-300 ring-2 ring-teal-400/50 shadow-md font-black'
                    : isLight
                    ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300/80 hover:border-teal-400/60'
                    : 'bg-slate-800 hover:bg-slate-750 text-slate-200 border-slate-700 hover:border-teal-500/60'
                }`}
              >
                <Zap className={`w-4 h-4 shrink-0 ${activeTab === 'kinetics' ? 'text-slate-950' : 'text-amber-500'}`} />
                <span className="truncate">{isEn ? 'Insulin Curves' : 'Кривые фармакокинетики'}</span>
              </button>

              {/* Button 4: Google Fit */}
              <button
                type="button"
                onClick={() => setActiveTab('activity')}
                className={`py-2 px-2.5 sm:px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border shadow-xs active:scale-[0.98] ${
                  activeTab === 'activity'
                    ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 border-teal-300 ring-2 ring-teal-400/50 shadow-md font-black'
                    : isLight
                    ? 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300/80 hover:border-teal-400/60'
                    : 'bg-slate-800 hover:bg-slate-750 text-slate-200 border-slate-700 hover:border-teal-500/60'
                }`}
              >
                <HeartPulse className={`w-4 h-4 shrink-0 ${activeTab === 'activity' ? 'text-slate-950' : 'text-rose-500'}`} />
                <span className="truncate">Google Fit</span>
                {includeActivityInForecast && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black shrink-0 ${
                    activeTab === 'activity'
                      ? 'bg-slate-950 text-emerald-300'
                      : 'bg-emerald-500 text-slate-950 shadow-xs'
                  }`}>
                    {isEn ? 'ON' : 'ВКЛ'}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* TAB 1: INTERACTIVE SVG CHART */}
          {activeTab === 'chart' && (
            <div className="space-y-3">
              {/* Dedicated Control Point Motion along Curve Panel */}
              <div
                className={`p-3 rounded-2xl border transition-all ${
                  isLight
                    ? 'bg-gradient-to-r from-sky-50 via-teal-50 to-emerald-50 border-sky-200 text-slate-900 shadow-xs'
                    : 'bg-gradient-to-r from-sky-950/40 via-slate-900 to-teal-950/40 border-sky-500/40 text-white shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30 shrink-0">
                      <Target className="w-4 h-4 animate-pulse" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-xs">
                          {isEn ? 'Control Point along Curve:' : 'Точка контроля на кривой графика:'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md font-mono font-black text-xs bg-sky-500 text-slate-950 shadow-xs">
                          {activePoint?.timeLabel}
                        </span>
                        <span className="px-2 py-0.5 rounded-md font-mono font-black text-xs bg-white text-slate-950 shadow-xs">
                          {activePoint?.glucose.toFixed(1)} {isEn ? 'mmol/L' : 'ммоль/л'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mt-0.5">
                        {activePoint && activePoint.glucose < simulation.anchorGlucose ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-0.5">
                            <TrendingDown className="w-3.5 h-3.5" />
                            {isEn ? 'Drop phase:' : 'Фаза снижения:'} -{(simulation.anchorGlucose - activePoint.glucose).toFixed(1)} ммоль/л от замера
                          </span>
                        ) : activePoint && activePoint.glucose > simulation.anchorGlucose ? (
                          <span className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-0.5">
                            <TrendingUp className="w-3.5 h-3.5" />
                            {isEn ? 'Carb rise phase:' : 'Фаза подъёма:'} +{(activePoint.glucose - simulation.anchorGlucose).toFixed(1)} ммоль/л
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400 font-bold">
                            {isEn ? 'Baseline reading level' : 'Исходный уровень замера'}
                          </span>
                        )}
                        <span className="text-slate-400 font-mono text-[10px]">
                          ({activePoint?.isNow
                            ? isEn ? 'Right NOW' : 'СЕЙЧАС'
                            : (activePoint?.minuteFromNow ?? 0) > 0
                            ? `через +${activePoint?.minuteFromNow} мин`
                            : `${Math.abs(activePoint?.minuteFromNow ?? 0)} мин назад`})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Autoplay / Pause Action Button */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPlayingControlPoint(!isPlayingControlPoint)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 ${
                        isPlayingControlPoint
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-amber-500/20'
                          : 'bg-sky-500 text-slate-950 hover:bg-sky-400 shadow-sky-500/20'
                      }`}
                      title={isPlayingControlPoint ? "Приостановить движение" : "Запустить автоматическое движение точки по кривой"}
                    >
                      {isPlayingControlPoint ? (
                        <>
                          <Pause className="w-3.5 h-3.5 fill-current" />
                          <span>{isEn ? 'Pause motion' : 'Пауза'}</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{isEn ? 'Advance point' : 'Движение по кривой'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Range Slider for Scrubbing Point along Full 24-Hour Curve */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={simulation.points[simulation.points.length - 1]?.minuteOffset || totalDayMinutes}
                      step={5}
                      value={selectedPoint.minuteOffset}
                      onChange={(e) => {
                        setIsPlayingControlPoint(false);
                        const v = parseInt(e.target.value, 10);
                        setSelectedMinuteOffset(v);
                        scrollToMinute(v);
                      }}
                      className="w-full accent-sky-400 cursor-pointer h-2 bg-slate-800 rounded-lg"
                    />
                  </div>

                  {/* Quick Milestone Jump Buttons (Completed History + Max 5-Hour Forecast) */}
                  <div className="flex items-center justify-between gap-1 overflow-x-auto text-[10px] pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingControlPoint(false);
                        setSelectedMinuteOffset(0);
                        scrollToMinute(0);
                      }}
                      className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30 border border-indigo-500/40 shrink-0 font-bold"
                    >
                      ⏮️ {isEn ? 'History Start' : 'Начало истории'} ({simulation.points[0]?.timeLabel})
                    </button>
                    {todayStartMs > dayStartMs && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlayingControlPoint(false);
                          const todayOff = Math.round((todayStartMs - dayStartMs) / 60000);
                          setSelectedMinuteOffset(todayOff);
                          scrollToMinute(todayOff);
                        }}
                        className="px-2 py-0.5 rounded-md bg-slate-700/60 text-slate-200 hover:bg-slate-700 border border-slate-600 shrink-0 font-bold"
                      >
                        🌅 {isEn ? 'Today 00:00' : 'Сегодня 00:00'}
                      </button>
                    )}
                    {dayGlucoseReadings.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlayingControlPoint(false);
                          const lastR = dayGlucoseReadings[dayGlucoseReadings.length - 1];
                          const offset = Math.round((parseTimestamp(lastR.timestamp) - dayStartMs) / 60000);
                          setSelectedMinuteOffset(offset);
                          scrollToMinute(offset);
                        }}
                        className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/40 shrink-0 font-bold"
                      >
                        🩸 Все замеры ({dayGlucoseReadings.length})
                      </button>
                    )}
                    {dayFoodLogs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlayingControlPoint(false);
                          const lastM = dayFoodLogs[dayFoodLogs.length - 1];
                          const offset = Math.round((parseTimestamp(lastM.timestamp) - dayStartMs) / 60000);
                          setSelectedMinuteOffset(offset);
                          scrollToMinute(offset);
                        }}
                        className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 shrink-0 font-bold"
                      >
                        🍽️ Вся еда ({dayFoodLogs.length})
                      </button>
                    )}
                    {(dayBolusLogs.length > 0 || dayBasalLogs.length > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlayingControlPoint(false);
                          const lastB = dayBolusLogs[dayBolusLogs.length - 1] || dayBasalLogs[dayBasalLogs.length - 1];
                          const offset = Math.round((parseTimestamp(lastB.timestamp) - dayStartMs) / 60000);
                          setSelectedMinuteOffset(offset);
                          scrollToMinute(offset);
                        }}
                        className="px-2 py-0.5 rounded-md bg-teal-500/20 text-teal-300 hover:bg-teal-500/30 border border-teal-500/40 shrink-0 font-bold"
                      >
                        💉 Все уколы ({dayBolusLogs.length + dayBasalLogs.length})
                      </button>
                    )}
                    {timelineActivitySessions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlayingControlPoint(false);
                          const lastAct = timelineActivitySessions[timelineActivitySessions.length - 1];
                          setSelectedMinuteOffset(lastAct.startMinuteOffset);
                          scrollToMinute(lastAct.startMinuteOffset);
                        }}
                        className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/40 shrink-0 font-bold"
                      >
                        🏃 Активность ({timelineActivitySessions.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingControlPoint(false);
                        setSelectedMinuteOffset(simulation.pointAtNow?.minuteOffset ?? 0);
                        scrollToMinute(simulation.pointAtNow?.minuteOffset ?? 0);
                      }}
                      className="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 border border-sky-500/40 shrink-0 font-bold"
                    >
                      📍 СЕЙЧАС ({simulation.pointAtNow?.timeLabel})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingControlPoint(false);
                        const peakOff = simulation.peakPoint?.minuteOffset ?? 120;
                        setSelectedMinuteOffset(peakOff);
                        scrollToMinute(peakOff);
                      }}
                      className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/40 shrink-0 font-bold"
                    >
                      🏔️ Пик ({simulation.peakPoint?.timeLabel})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingControlPoint(false);
                        const p2Off = simulation.pointAt2h?.minuteOffset ?? 120;
                        setSelectedMinuteOffset(p2Off);
                        scrollToMinute(p2Off);
                      }}
                      className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/40 border border-emerald-500/40 shrink-0 font-bold"
                    >
                      🎯 2ч контроль ({simulation.pointAt2h?.timeLabel})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingControlPoint(false);
                        const p4Off = simulation.pointAt4h?.minuteOffset ?? 240;
                        setSelectedMinuteOffset(p4Off);
                        scrollToMinute(p4Off);
                      }}
                      className="px-2 py-0.5 rounded-md bg-teal-500/20 text-teal-300 hover:bg-teal-500/30 border border-teal-500/40 shrink-0 font-bold"
                    >
                      🏁 4ч финал ({simulation.pointAt4h?.timeLabel})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingControlPoint(false);
                        const maxOff = simulation.points[simulation.points.length - 1]?.minuteOffset ?? totalDayMinutes;
                        setSelectedMinuteOffset(maxOff);
                        scrollToMinute(maxOff);
                      }}
                      className="px-2 py-0.5 rounded-md bg-fuchsia-500/20 text-fuchsia-300 hover:bg-fuchsia-500/30 border border-fuchsia-500/40 shrink-0 font-bold"
                    >
                      ⏭️ {isEn ? 'Forecast +5h Max' : 'Прогноз +5ч (макс.)'} ({simulation.points[simulation.points.length - 1]?.timeLabel})
                    </button>
                  </div>
                </div>
              </div>

              {/* Панель быстрого добавления физических нагрузок Google Fit (Ходьба / Велосипед / Бег) и настройки других нагрузок с жёсткой привязкой к дате и времени */}
              <div
                className={`flex flex-col gap-2.5 px-3.5 py-2.5 rounded-2xl border text-xs transition ${
                  isLight
                    ? 'bg-emerald-50/70 border-emerald-300 text-slate-800 shadow-xs'
                    : 'bg-slate-900/95 border-emerald-500/40 text-slate-100 shadow-md'
                }`}
              >
                {/* Верхняя строка: Заголовок Google Fit + Быстрые кнопки Ходьба / Велосипед / Бег + Настройки Google Fit */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <Footprints className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span className="font-black text-xs sm:text-[12.5px]">
                      {isEn
                        ? 'Google Fit Quick Activity Add (Strictly by Date & Time):'
                        : 'Google Fit — быстрое добавление нагрузки на график (строго по дате и времени):'}
                    </span>
                  </div>

                  {/* Кнопки быстрого добавления Google Fit: Ходьба, Велосипед, Бег + Настройки Google Fit */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const targetDate = quickFitDateIso || todayDateIso;
                        const targetTime = quickFitTime || formatTime(now);
                        const startMs = buildSessionTimestampMs(targetDate, targetTime).startTimestampMs;
                        handleQuickAddGoogleFitActivity('walking');
                        const targetMinOff = Math.max(0, Math.round((startMs - dayStartMs) / 60000));
                        setTimeout(() => {
                          setSelectedMinuteOffset(targetMinOff);
                          scrollToMinute(targetMinOff);
                        }, 60);
                      }}
                      className="px-2.5 py-1 rounded-lg text-[10.5px] font-black bg-emerald-500 hover:bg-emerald-400 text-slate-950 border border-emerald-400 transition cursor-pointer flex items-center gap-1 shadow-xs active:scale-95"
                      title="Добавить Ходьбу (Google Fit) на график строго на выбранную дату и время"
                    >
                      <span>🚶 Ходьба</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const targetDate = quickFitDateIso || todayDateIso;
                        const targetTime = quickFitTime || formatTime(now);
                        const startMs = buildSessionTimestampMs(targetDate, targetTime).startTimestampMs;
                        handleQuickAddGoogleFitActivity('cycling');
                        const targetMinOff = Math.max(0, Math.round((startMs - dayStartMs) / 60000));
                        setTimeout(() => {
                          setSelectedMinuteOffset(targetMinOff);
                          scrollToMinute(targetMinOff);
                        }, 60);
                      }}
                      className="px-2.5 py-1 rounded-lg text-[10.5px] font-black bg-teal-500 hover:bg-teal-400 text-slate-950 border border-teal-400 transition cursor-pointer flex items-center gap-1 shadow-xs active:scale-95"
                      title="Добавить Велосипед (Google Fit) на график строго на выбранную дату и время"
                    >
                      <span>🚴 Велосипед</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const targetDate = quickFitDateIso || todayDateIso;
                        const targetTime = quickFitTime || formatTime(now);
                        const startMs = buildSessionTimestampMs(targetDate, targetTime).startTimestampMs;
                        handleQuickAddGoogleFitActivity('running');
                        const targetMinOff = Math.max(0, Math.round((startMs - dayStartMs) / 60000));
                        setTimeout(() => {
                          setSelectedMinuteOffset(targetMinOff);
                          scrollToMinute(targetMinOff);
                        }, 60);
                      }}
                      className="px-2.5 py-1 rounded-lg text-[10.5px] font-black bg-sky-500 hover:bg-sky-400 text-slate-950 border border-sky-400 transition cursor-pointer flex items-center gap-1 shadow-xs active:scale-95"
                      title="Добавить Бег (Google Fit) на график строго на выбранную дату и время"
                    >
                      <span>🏃 Бег</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenSyncModal}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40 font-black flex items-center gap-1 cursor-pointer transition text-[10.5px] shadow-xs active:scale-95"
                      title="Настроить и добавить другие физические нагрузки в Google Fit по дате и времени"
                    >
                      <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Настройки Google Fit</span>
                    </button>
                  </div>
                </div>

                {/* Строка выбора точной даты (Сегодня / Вчера / Календарь), точного времени (ЧЧ:ММ + пресеты 12:00, 15:00, 16:00, 18:00) и длительности */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-700/50">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Дата:</span>
                    <button
                      type="button"
                      onClick={() => setQuickFitDateIso(yesterdayDateIso)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                        quickFitDateIso === yesterdayDateIso
                          ? 'bg-indigo-500 text-white border-indigo-400 font-black'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                      }`}
                    >
                      Вчера
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickFitDateIso(todayDateIso)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                        quickFitDateIso === todayDateIso
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                          : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                      }`}
                    >
                      Сегодня
                    </button>
                    <input
                      type="date"
                      value={quickFitDateIso}
                      max={todayDateIso}
                      onChange={(e) => {
                        if (e.target.value) setQuickFitDateIso(e.target.value);
                      }}
                      className="px-1.5 py-0.5 rounded-md border bg-slate-900 border-slate-700 text-white font-mono text-[10px] font-bold focus:outline-none focus:border-emerald-400"
                    />

                    <span className="text-[10px] font-bold text-slate-400 uppercase ml-1">Время:</span>
                    <input
                      type="time"
                      value={quickFitTime}
                      onChange={(e) => setQuickFitTime(e.target.value)}
                      className="px-1.5 py-0.5 rounded-md border bg-slate-900 border-slate-700 text-emerald-300 font-mono text-[10.5px] font-black focus:outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setQuickFitDateIso(todayDateIso);
                        setQuickFitTime(formatTime(now));
                      }}
                      className="px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40 hover:bg-sky-500/30 cursor-pointer"
                    >
                      Сейчас
                    </button>
                    {['12:00', '15:00', '16:00', '18:00'].map((presetTime) => (
                      <button
                        key={presetTime}
                        type="button"
                        onClick={() => setQuickFitTime(presetTime)}
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold border transition cursor-pointer ${
                          quickFitTime === presetTime
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                            : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        {presetTime}
                      </button>
                    ))}
                  </div>

                  {/* Длительность нагрузки */}
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-400 uppercase mr-0.5">Длит.:</span>
                    {[15, 30, 45, 60].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setQuickFitDuration(mins)}
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold border transition cursor-pointer ${
                          quickFitDuration === mins
                            ? 'bg-teal-500 text-slate-950 border-teal-300 font-black'
                            : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        {mins}м
                      </button>
                    ))}
                  </div>
                </div>

                {/* Список внесённых активностей Google Fit на графике и переход к их кривой */}
                {(timelineActivitySessions.length > 0 || quickFitAddedNotice) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-700/50">
                    <div className="flex items-center gap-1.5 flex-wrap font-mono text-[10px]">
                      {quickFitAddedNotice && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-sans font-bold">
                          ✓ {quickFitAddedNotice}
                        </span>
                      )}
                      {timelineActivitySessions.map((sess) => {
                        const dtLabel = formatSessionDateTimeLabel(sess);
                        return (
                          <div
                            key={sess.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 font-bold"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMinuteOffset(sess.startMinuteOffset);
                                scrollToMinute(sess.startMinuteOffset);
                              }}
                              className="hover:underline cursor-pointer flex items-center gap-1"
                              title="Перейти к кривой этой нагрузки на графике"
                            >
                              <span>
                                🏃 {sess.name.replace(' (Google Fit)', '')} • {dtLabel} ({sess.durationMin}м)
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteActivity(sess.id)}
                              className="ml-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                              title="Удалить нагрузку с графика"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {activityDropRegions.length > 0 && (() => {
                      const latestRegion = activityDropRegions[activityDropRegions.length - 1];
                      const valWithGF = latestRegion.peakPoint.dirWithGoogleFit;
                      const valWithout = latestRegion.peakPoint.dirWithoutActivity;
                      const dropDelta = latestRegion.peakDrop;
                      return (
                        <div className="flex items-center gap-1.5 flex-wrap font-mono text-[10px]">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMinuteOffset(latestRegion.peakPoint.minuteOffset);
                              scrollToMinute(latestRegion.peakPoint.minuteOffset);
                            }}
                            className="px-2 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/50 font-black cursor-pointer"
                          >
                            📉 Направление 1 (Google Fit): {valWithGF.toFixed(1)} ммоль/л (-{dropDelta.toFixed(1)})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMinuteOffset(latestRegion.peakPoint.minuteOffset);
                              scrollToMinute(latestRegion.peakPoint.minuteOffset);
                            }}
                            className="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/50 font-black cursor-pointer"
                          >
                            📈 Направление 2 (Без акт.): {valWithout.toFixed(1)} ммоль/л
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Active AI Calibration Banner */}
              {appliedCalibrationBadge && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs shadow-xs animate-in fade-in">
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="font-semibold truncate">{appliedCalibrationBadge}</span>
                    <span className="hidden sm:inline text-[10.5px] text-emerald-400/80 font-mono">
                      (Модель откалибрована ИИ)
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleOpenAICalibration}
                      className="px-2 py-0.5 rounded-lg bg-emerald-800/60 hover:bg-emerald-800 text-emerald-100 text-[10.5px] font-bold border border-emerald-600/60 cursor-pointer transition"
                    >
                      Настроить
                    </button>
                    <button
                      type="button"
                      onClick={handleResetCalibration}
                      className="text-[10.5px] text-emerald-400 hover:text-white underline cursor-pointer font-medium"
                    >
                      Сброс
                    </button>
                  </div>
                </div>
              )}

              {/* Horizontally and Vertically Navigable 24-Hour SVG Canvas Container */}
              <div
                ref={chartScrollRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                className={`p-0 rounded-2xl border relative select-none scrollbar-thin scrollbar-thumb-teal-500/40 scrollbar-track-slate-800 overflow-x-auto h-[358px] sm:h-[368px] ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                } ${
                  isLight ? 'bg-slate-900 text-white border-slate-700' : 'bg-[#080e15] text-white border-slate-800'
                } ${
                  zoom > 1 ? 'overflow-y-auto shadow-2xl ring-1 ring-teal-500/40' : 'overflow-y-hidden'
                }`}
                style={{
                  touchAction: 'none',
                  overscrollBehavior: 'contain',
                  WebkitOverflowScrolling: 'touch',
                }}
              >
                {/* Floating Quick Zoom, 2D Pan Nudge & Reset Badge in Magnified View */}
                {zoom > 1 && (
                  <div className="sticky top-2 left-2 z-30 w-fit flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950/90 backdrop-blur-md border border-teal-500/50 text-[11px] text-teal-300 font-mono shadow-xl">
                    <Move className="w-3.5 h-3.5 text-teal-400 shrink-0 animate-pulse" />
                    <span className="font-bold">{Math.round(zoom * 100)}%</span>
                    <div className="flex items-center gap-0.5 ml-1 border-l border-slate-700 pl-1.5">
                      <button
                        type="button"
                        onClick={() => handlePanBy(-140, 0)}
                        title={isEn ? 'Pan Left' : 'Влево'}
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold cursor-pointer active:scale-95"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePanBy(0, -100)}
                        title={isEn ? 'Pan Up' : 'Вверх'}
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold cursor-pointer active:scale-95"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePanBy(0, 100)}
                        title={isEn ? 'Pan Down' : 'Вниз'}
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold cursor-pointer active:scale-95"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePanBy(140, 0)}
                        title={isEn ? 'Pan Right' : 'Вправо'}
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold cursor-pointer active:scale-95"
                      >
                        →
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetZoom}
                      className="ml-1 px-1.5 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[10px] font-bold cursor-pointer transition active:scale-95"
                    >
                      {isEn ? 'Reset' : 'Сброс 1x'}
                    </button>
                  </div>
                )}

                {/* Inner 2D Navigable Canvas Wrapper with Vertical & Horizontal Pan Padding */}
                <div
                  ref={chartCanvasWrapperRef}
                  className="relative"
                  style={{
                    width: `${currentCanvasMetrics.totalW}px`,
                    height: `${currentCanvasMetrics.totalH}px`,
                    paddingTop: `${currentCanvasMetrics.padTop}px`,
                    paddingBottom: `${currentCanvasMetrics.padBottom}px`,
                    paddingLeft: `${currentCanvasMetrics.padX}px`,
                    paddingRight: `${currentCanvasMetrics.padX}px`,
                  }}
                >
                  {/* SVG Visual Canvas for 24-Hour Daily Timeline with Scaled Dimensions */}
                  <svg
                    ref={chartSvgRef}
                    width={currentCanvasMetrics.svgW}
                    height={currentCanvasMetrics.svgH}
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                    onClick={handleSvgClick}
                    onMouseMove={handleSvgMouseMove}
                    onMouseLeave={handleSvgMouseLeave}
                    className="select-none overflow-visible block shrink-0 cursor-crosshair"
                    style={{
                      width: `${currentCanvasMetrics.svgW}px`,
                      height: `${currentCanvasMetrics.svgH}px`,
                      minWidth: `${currentCanvasMetrics.svgW}px`,
                      minHeight: `${currentCanvasMetrics.svgH}px`,
                    }}
                  >
                  <defs>
                    <linearGradient id="glucoseCurveGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.45" />
                      <stop offset="60%" stopColor="#06b6d4" stopOpacity="0.15" />
                      <stop offset="100%" stopColor="#0f172a" stopOpacity="0.0" />
                    </linearGradient>
                    <linearGradient id="targetCorridorGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0.08" />
                    </linearGradient>

                    {/* Activity Drop Gradient (Visual representation of glucose lowered by Google Fit) */}
                    <linearGradient id="activityDropGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.48" />
                      <stop offset="50%" stopColor="#059669" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#047857" stopOpacity="0.10" />
                    </linearGradient>

                    {/* Activity Session Vertical Band Gradient */}
                    <linearGradient id="activityBandGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#065f46" stopOpacity="0.04" />
                    </linearGradient>

                    {/* Activity Recovery Band Gradient */}
                    <linearGradient id="activityRecoveryGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.12" />
                      <stop offset="100%" stopColor="#0284c7" stopOpacity="0.02" />
                    </linearGradient>

                    {/* Activity Hatch Pattern */}
                    <pattern id="activityHatchPattern" width="10" height="10" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                      <line x1="0" y1="0" x2="0" y2="10" stroke="#10b981" strokeWidth="1.2" opacity="0.30" />
                    </pattern>

                    {/* Arrow down marker for peak drop indicator */}
                    <marker id="arrowDownActivity" viewBox="0 0 10 10" refX="5" refY="8" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 0 L 10 0 L 5 8 z" fill="#10b981" />
                    </marker>
                  </defs>

                  {/* Daytime Phase Background Bands (Yesterday / Today / +5h Forecast) */}
                  {[-1, 0, 1].map((dayRel) => {
                    const dayBaseMs = todayStartMs + dayRel * 24 * 3600 * 1000;
                    const dayOffsetMin = Math.round((dayBaseMs - dayStartMs) / 60000);
                    const dayEndOffsetMin = dayOffsetMin + 1440;
                    if (dayEndOffsetMin <= 0 || dayOffsetMin >= totalMinSpan) return null;

                    const phases = [
                      { start: 0, end: 360, fill: '#312e81', opacity: '0.12', color: '#818cf8', label: isEn ? '🌙 00:00–06:00 Night' : '🌙 00:00–06:00 Ночь' },
                      { start: 360, end: 720, fill: '#78350f', opacity: '0.10', color: '#fbbf24', label: isEn ? '🌅 06:00–12:00 Morning' : '🌅 06:00–12:00 Утро' },
                      { start: 720, end: 1080, fill: '#064e3b', opacity: '0.10', color: '#34d399', label: isEn ? '☀️ 12:00–18:00 Day' : '☀️ 12:00–18:00 День' },
                      { start: 1080, end: 1440, fill: '#431407', opacity: '0.10', color: '#fb923c', label: isEn ? '🌆 18:00–24:00 Evening' : '🌆 18:00–24:00 Вечер' },
                    ];

                    return (
                      <g key={`day-bands-${dayRel}`}>
                        {phases.map((ph, pIdx) => {
                          const pStart = Math.max(0, dayOffsetMin + ph.start);
                          const pEnd = Math.min(totalMinSpan, dayOffsetMin + ph.end);
                          if (pEnd <= pStart) return null;
                          const w = Math.max(4, getX(pEnd) - getX(pStart));
                          return (
                            <g key={`phase-${dayRel}-${pIdx}`}>
                              <rect
                                x={getX(pStart)}
                                y={paddingY}
                                width={w}
                                height={plotHeight}
                                fill={ph.fill}
                                opacity={ph.opacity}
                              />
                              {w > 95 && (
                                <text
                                  x={getX(pStart) + 10}
                                  y={paddingY + 28}
                                  fill={ph.color}
                                  fontSize="8.5"
                                  fontWeight="bold"
                                  opacity="0.8"
                                >
                                  {ph.label}
                                </text>
                              )}
                            </g>
                          );
                        })}

                        {/* Midnight 00:00 Divider if inside the chart */}
                        {dayOffsetMin > 0 && dayOffsetMin < totalMinSpan && (
                          <g>
                            <line
                              x1={getX(dayOffsetMin)}
                              y1={paddingY - 10}
                              x2={getX(dayOffsetMin)}
                              y2={plotBottom + 14}
                              stroke="#6366f1"
                              strokeWidth="1.5"
                              strokeDasharray="4 3"
                              opacity="0.7"
                            />
                            <text
                              x={getX(dayOffsetMin) + 6}
                              y={plotBottom - 6}
                              fill="#a5b4fc"
                              fontSize="8"
                              fontWeight="bold"
                              fontFamily="monospace"
                            >
                              {isEn ? '00:00 Midnight' : '00:00 Начало суток'}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Explicit Visual Zone Headers: COMPLETED PAST HISTORY vs MAX 5-HOUR FUTURE FORECAST */}
                  <g key="past-vs-future-zone-headers">
                    {/* Left Zone Banner: Completed Past Graph */}
                    <rect
                      x={paddingX + 6}
                      y={paddingY + 3}
                      width={Math.min(340, Math.max(120, nowX - paddingX - 14))}
                      height="15"
                      rx="4"
                      fill="#0f766e"
                      opacity="0.9"
                    />
                    <text
                      x={paddingX + 12}
                      y={paddingY + 13.5}
                      fill="#ffffff"
                      fontSize="8.5"
                      fontWeight="black"
                      fontFamily="monospace"
                    >
                      {isEn
                        ? '📜 COMPLETED GRAPH (ACTUAL READINGS, BOLUSES, MEALS & ACTIVITY)'
                        : '📜 СОВЕРШЁННЫЙ ГРАФИК (ФАКТ: ЗАМЕРЫ, УКОЛЫ, ЕДА, АКТИВНОСТЬ)'}
                    </text>

                    {/* Right Zone Shading & Banner: Future Forecast Max 5 Hours */}
                    {nowX < chartWidth - paddingX && (
                      <>
                        <rect
                          x={nowX}
                          y={paddingY}
                          width={Math.max(10, chartWidth - paddingX - nowX)}
                          height={plotHeight}
                          fill="#0284c7"
                          opacity="0.06"
                        />
                        <rect
                          x={nowX + 8}
                          y={paddingY + 3}
                          width={Math.min(265, Math.max(110, chartWidth - paddingX - nowX - 16))}
                          height="15"
                          rx="4"
                          fill="#0369a1"
                          stroke="#38bdf8"
                          strokeWidth="0.75"
                          opacity="0.95"
                        />
                        <text
                          x={nowX + 14}
                          y={paddingY + 13.5}
                          fill="#e0f2fe"
                          fontSize="8.5"
                          fontWeight="black"
                          fontFamily="monospace"
                        >
                          {isEn
                            ? `🔮 FUTURE FORECAST • MAX 5 HOURS (to ${simulation.points[simulation.points.length - 1]?.timeLabel})`
                            : `🔮 БУДУЩИЙ ПРОГНОЗ • МАКС. 5 ЧАСОВ (до ${simulation.points[simulation.points.length - 1]?.timeLabel})`}
                        </text>

                        {/* Right Boundary Marker at +5 Hours Max */}
                        <line
                          x1={chartWidth - paddingX}
                          y1={paddingY - 18}
                          x2={chartWidth - paddingX}
                          y2={plotBottom + 12}
                          stroke="#e879f9"
                          strokeWidth="2"
                          strokeDasharray="4 2"
                          opacity="0.85"
                        />
                        <rect
                          x={chartWidth - paddingX - 96}
                          y={paddingY - 18}
                          width="96"
                          height="16"
                          rx="4"
                          fill="#701a75"
                          stroke="#e879f9"
                          strokeWidth="1"
                        />
                        <text
                          x={chartWidth - paddingX - 48}
                          y={paddingY - 6.5}
                          fill="#fdf4ff"
                          fontSize="7.5"
                          fontWeight="black"
                          textAnchor="middle"
                          fontFamily="monospace"
                        >
                          {isEn ? '🏁 +5H MAX FORECAST' : '🏁 МАКС. +5 ЧАСОВ'}
                        </text>
                      </>
                    )}
                  </g>

                  {/* Horizontal Grid lines */}
                  {[4.0, 7.8, 10.0, 14.0].filter((v) => v >= yMin && v <= yMax).map((val) => (
                    <g key={val}>
                      <line
                        x1={paddingX}
                        y1={getY(val)}
                        x2={chartWidth - paddingX}
                        y2={getY(val)}
                        stroke="#334155"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                        opacity="0.6"
                      />
                      <text
                        x={paddingX - 8}
                        y={getY(val) + 3}
                        fill="#94a3b8"
                        fontSize="9"
                        textAnchor="end"
                        fontFamily="monospace"
                      >
                        {val.toFixed(1)}
                      </text>
                    </g>
                  ))}

                  {/* Target Corridor (Green shaded band between targetMin and targetMax) */}
                  <rect
                    x={paddingX}
                    y={targetTopY}
                    width={plotWidth}
                    height={targetCorridorHeight}
                    fill="url(#targetCorridorGradient)"
                    stroke="#10b981"
                    strokeWidth="0.75"
                    strokeDasharray="4 2"
                    opacity="0.8"
                  />
                  <text
                    x={chartWidth - paddingX - 8}
                    y={targetTopY + 11}
                    fill="#34d399"
                    fontSize="9"
                    fontWeight="bold"
                    textAnchor="end"
                    opacity="0.85"
                  >
                    {isEn ? `Target Range (${targetMin} - ${targetMax})` : `Целевой диапазон (${targetMin} - ${targetMax})`}
                  </text>

                  {/* Hypo Danger Line (<3.9) */}
                  {3.9 >= yMin && (
                    <g>
                      <line
                        x1={paddingX}
                        y1={hypoY}
                        x2={chartWidth - paddingX}
                        y2={hypoY}
                        stroke="#f43f5e"
                        strokeWidth="1.2"
                        strokeDasharray="2 2"
                        opacity="0.7"
                      />
                      <text
                        x={chartWidth - paddingX - 8}
                        y={hypoY - 3}
                        fill="#fb7185"
                        fontSize="9"
                        fontWeight="bold"
                        textAnchor="end"
                        opacity="0.9"
                      >
                        {isEn ? 'Hypo Danger (<3.9)' : 'Гипогликемия (<3.9)'}
                      </text>
                    </g>
                  )}

                  {/* Bottom Date & Time Axis Baseline (Placed BELOW the moving "Сейчас" bubble) */}
                  <line
                    x1={paddingX}
                    y1={plotBottom + 31}
                    x2={chartWidth - paddingX}
                    y2={plotBottom + 31}
                    stroke="#1e293b"
                    strokeWidth="1"
                  />

                  {/* Time & Date X-axis ticks (Every 1 hour minor, every 2 hours major with Time & Date labels BELOW the "Сейчас" bubble) */}
                  {Array.from({ length: Math.floor(totalMinSpan / 60) + 1 }).map((_, i) => {
                    const minute = i * 60;
                    if (minute > totalMinSpan) return null;
                    const xPos = getX(minute);
                    const isMajor = i % 2 === 0;
                    const pointMs = dayStartMs + minute * 60000;
                    const d = new Date(pointMs);
                    const isMidnight = d.getHours() === 0 && d.getMinutes() === 0 && minute > 0;
                    const hh = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                    const dateShort = d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
                    return (
                      <g key={`hour-tick-${minute}`}>
                        <line
                          x1={xPos}
                          y1={paddingY}
                          x2={xPos}
                          y2={plotBottom}
                          stroke={isMidnight ? '#38bdf8' : '#1e293b'}
                          strokeWidth={isMidnight ? 1.8 : isMajor ? 1.2 : 0.6}
                          strokeDasharray={isMajor ? undefined : '2 2'}
                        />
                        {(isMajor || isMidnight) && (
                          <g>
                            <line
                              x1={xPos}
                              y1={plotBottom + 31}
                              x2={xPos}
                              y2={plotBottom + 35}
                              stroke={isMidnight ? '#38bdf8' : '#475569'}
                              strokeWidth="1.2"
                            />
                            <text
                              x={xPos}
                              y={plotBottom + 45}
                              fill={isMidnight ? '#38bdf8' : '#cbd5e1'}
                              fontSize="9.5"
                              fontWeight="bold"
                              textAnchor="middle"
                              fontFamily="monospace"
                            >
                              {hh}
                            </text>
                            <text
                              x={xPos}
                              y={plotBottom + 55}
                              fill={isMidnight ? '#7dd3fc' : '#64748b'}
                              fontSize="8"
                              fontWeight="bold"
                              textAnchor="middle"
                              fontFamily="monospace"
                            >
                              {dateShort}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* Shaded Area under 24-Hour Curve */}
                  <polygon points={areaPoints} fill="url(#glucoseCurveGradient)" />

                  {/* VISUAL DUAL-CURVE DIRECTIONS (1: GOOGLE FIT WITH ACTIVITY vs 2: WITHOUT PHYSICAL ACTIVITY) */}
                  {(includeActivityInForecast || timelineActivitySessions.length > 0) &&
                    activityDropRegions.map((region) => {
                      const dirNoActVal = region.dirWithoutActivity ?? region.peakPoint?.dirWithoutActivity ?? region.peakPoint?.glucose ?? 6.0;
                      const peakX = getX(region.peakPoint.minuteOffset);
                      const yNoAct = getY(dirNoActVal);
                      const endX = getX(region.endHorizonPoint.minuteOffset);
                      const endYNoAct = getY(
                        region.endHorizonPoint.glucoseWithoutActivity ??
                          region.endHorizonPoint.glucose + (region.endHorizonPoint.rawActivityDrop ?? region.endHorizonPoint.activityDrop ?? 0)
                      );
                      const noActLabel = isEn
                        ? `📈 Dir 2 (No Activity): ${dirNoActVal.toFixed(1)}`
                        : `📈 Направление 2 (Без физ. акт.): ${dirNoActVal.toFixed(1)} ммоль/л`;
                      const noActBadgeW = Math.max(216, Math.round(noActLabel.length * 5.8 + 18));
                      const noActBadgeX = Math.max(
                        paddingX + noActBadgeW / 2 + 4,
                        Math.min(chartWidth - paddingX - noActBadgeW / 2 - 4, peakX)
                      );
                      const highestCurveYInTopSpan = simulation.points
                        .filter((pt) => {
                          const px = getX(pt.minuteOffset);
                          return px >= noActBadgeX - noActBadgeW / 2 - 6 && px <= noActBadgeX + noActBadgeW / 2 + 6;
                        })
                        .reduce((minY, pt) => {
                          const yMain = getY(pt.glucose);
                          const yWithout = getY(pt.glucoseWithoutActivity ?? pt.glucose);
                          return Math.min(minY, yMain, yWithout);
                        }, yNoAct);
                      const noActBadgeY = Math.max(paddingY + 4, Math.min(yNoAct - 24, highestCurveYInTopSpan - 22));

                      return (
                        <g key={`activity-delta-zone-${region.session.id}`}>
                          {/* Shaded Area between Direction 2 (without activity) and Direction 1 (Google Fit) */}
                          <polygon
                            points={region.polygonPoints}
                            fill="url(#activityDropGradient)"
                            className="transition-opacity"
                          />
                          <polygon
                            points={region.polygonPoints}
                            fill="url(#activityHatchPattern)"
                          />

                          {/* DIRECTION 2: Curve trajectory WITHOUT physical activity (Amber-Orange Dashed) */}
                          <polyline
                            points={region.baselinePoints}
                            fill="none"
                            stroke="#f59e0b"
                            strokeWidth="3"
                            strokeDasharray="6 4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity="0.95"
                            className="filter drop-shadow-[0_0_6px_rgba(245,158,11,0.55)]"
                          />

                          {/* Terminal Horizon Dot for Direction 2 (Without Activity) */}
                          <circle
                            cx={endX}
                            cy={endYNoAct}
                            r="4.5"
                            fill="#f59e0b"
                            stroke="#0f172a"
                            strokeWidth="1.8"
                          />

                          {/* Direction 2 (Without Activity) On-Curve Badge (Placed strictly ABOVE upper curve) */}
                          {region.ptsCount >= 2 && (
                            <g
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedMinuteOffset(region.peakPoint.minuteOffset);
                                scrollToMinute(region.peakPoint.minuteOffset);
                              }}
                              className="cursor-pointer group"
                            >
                              <line
                                x1={noActBadgeX}
                                y1={noActBadgeY + 17}
                                x2={peakX}
                                y2={yNoAct - 5}
                                stroke="#f59e0b"
                                strokeWidth="1.2"
                                strokeDasharray="2 2"
                                opacity="0.85"
                              />
                              <rect
                                x={noActBadgeX - noActBadgeW / 2}
                                y={noActBadgeY}
                                width={noActBadgeW}
                                height="17"
                                rx="4.5"
                                fill="#451a03"
                                stroke="#f59e0b"
                                strokeWidth="1.3"
                                opacity="0.96"
                                className="group-hover:fill-amber-900 transition"
                              />
                              <text
                                x={noActBadgeX}
                                y={noActBadgeY + 11.5}
                                fill="#fde68a"
                                fontSize="8"
                                fontWeight="black"
                                textAnchor="middle"
                                fontFamily="monospace"
                              >
                                {noActLabel}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })}

                  {/* Historical Past Curve Line (Solid Teal) */}
                  {pastLinePoints && (
                    <polyline
                      points={pastLinePoints}
                      fill="none"
                      stroke="#2dd4bf"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="filter drop-shadow-[0_0_6px_rgba(45,212,191,0.4)]"
                    />
                  )}

                  {/* Future Forecast Curve Line (Glowing Sky-Blue Dashed) */}
                  {futureLinePoints && (
                    <polyline
                      points={futureLinePoints}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="3.5"
                      strokeDasharray="6 3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="filter drop-shadow-[0_0_10px_rgba(56,189,248,0.8)]"
                    />
                  )}

                  {/* DIRECTION 1: EXPLICIT HIGHLIGHTED GOOGLE FIT CURVE (WITH PHYSICAL ACTIVITY) */}
                  {(includeActivityInForecast || timelineActivitySessions.length > 0) &&
                    activityDropRegions.map((region) => {
                      const endX = getX(region.endHorizonPoint.minuteOffset);
                      const endYWithFit = getY(
                        region.endHorizonPoint.glucoseWithActivity ?? region.endHorizonPoint.glucose
                      );
                      return (
                        <g key={`activity-curve-highlight-${region.session.id}`}>
                          <polyline
                            points={region.loweredCurvePoints}
                            fill="none"
                            stroke="#10b981"
                            strokeWidth="3.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            opacity="0.95"
                            className="filter drop-shadow-[0_0_8px_rgba(16,185,129,0.65)]"
                          />
                          <polyline
                            points={region.workoutDropCurvePoints}
                            fill="none"
                            stroke="#34d399"
                            strokeWidth="5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="filter drop-shadow-[0_0_12px_rgba(16,185,129,0.95)]"
                          />
                          {/* Terminal Horizon Dot for Direction 1 (Google Fit) */}
                          <circle
                            cx={endX}
                            cy={endYWithFit}
                            r="4.5"
                            fill="#10b981"
                            stroke="#ffffff"
                            strokeWidth="1.8"
                          />
                        </g>
                      );
                    })}

                  {/* MARKERS 1: ALL GLUCOSE READINGS FROM REAL DIARY FOR THE DAY */}
                  {dayReadingsWithOffsets.map((r, idx) => {
                    const minOffset = r.assignedMinOffset;
                    if (minOffset < 0 || minOffset > totalMinSpan) return null;
                    const xPos = getX(minOffset);
                    const yPos = getY(r.value);
                    const isTarget = r.value >= targetMin && r.value <= targetMax;
                    const isHypo = r.value < 3.9;
                    const badgeColor = isHypo ? '#be123c' : isTarget ? '#065f46' : '#b45309';
                    const strokeColor = isHypo ? '#f43f5e' : isTarget ? '#10b981' : '#f59e0b';
                    const isSelected = activePoint && activePoint.minuteOffset === minOffset;
                    const readingLabel = `🩸 ${r.value.toFixed(1)} (${formatTime(r.timestamp)})`;
                    const readingBadgeW = Math.max(98, Math.round(readingLabel.length * 6.4 + 22));

                    return (
                      <g
                        key={`reading-${r.id || idx}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMinuteOffset(minOffset);
                          scrollToMinute(minOffset);
                        }}
                        className="cursor-pointer group"
                      >
                        <line
                          x1={xPos}
                          y1={paddingY}
                          x2={xPos}
                          y2={plotBottom}
                          stroke={strokeColor}
                          strokeWidth="1.25"
                          strokeDasharray="3 2"
                          opacity="0.8"
                        />
                        <rect
                          x={xPos - readingBadgeW / 2}
                          y={paddingY - 18}
                          width={readingBadgeW}
                          height="16"
                          rx="4"
                          fill={badgeColor}
                          stroke={strokeColor}
                          strokeWidth="1.2"
                          className="drop-shadow-sm group-hover:brightness-110 transition"
                        />
                        <text
                          x={xPos}
                          y={paddingY - 6.5}
                          fill="#ffffff"
                          fontSize="8"
                          fontWeight="black"
                          textAnchor="middle"
                          fontFamily="monospace"
                        >
                          {readingLabel}
                        </text>
                        <circle
                          cx={xPos}
                          cy={yPos}
                          r={isSelected ? 7 : 5.5}
                          fill={strokeColor}
                          stroke="#ffffff"
                          strokeWidth="2"
                        />
                      </g>
                    );
                  })}

                  {/* MARKERS 2: ALL MEALS FROM REAL DIARY FOR THE DAY */}
                  {dayFoodLogs.map((m, idx) => {
                    const mMs = parseTimestamp(m.timestamp);
                    const minOffset = Math.round((mMs - dayStartMs) / 60000);
                    if (minOffset < 0 || minOffset > totalMinSpan) return null;
                    const xPos = getX(minOffset);
                    const mXe = getMealXE(m);
                    const mealLabel = isEn
                      ? `🍽️ ${mXe}BU (${formatTime(m.timestamp)})`
                      : `🍽️ ${mXe}ХЕ (${formatTime(m.timestamp)})`;
                    const mealBadgeW = Math.max(106, Math.round(mealLabel.length * 6.4 + 22));

                    return (
                      <g
                        key={`meal-${m.id || idx}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMinuteOffset(minOffset);
                          scrollToMinute(minOffset);
                        }}
                        className="cursor-pointer group"
                      >
                        <line
                          x1={xPos}
                          y1={paddingY}
                          x2={xPos}
                          y2={plotBottom}
                          stroke="#f59e0b"
                          strokeWidth="1.5"
                          strokeDasharray="3 2"
                          opacity="0.85"
                        />
                        <rect
                          x={xPos - mealBadgeW / 2}
                          y={paddingY - 34}
                          width={mealBadgeW}
                          height="15"
                          rx="4"
                          fill="#b45309"
                          stroke="#f59e0b"
                          strokeWidth="1.2"
                          className="drop-shadow-sm group-hover:fill-amber-700 transition"
                        />
                        <text
                          x={xPos}
                          y={paddingY - 23}
                          fill="#ffffff"
                          fontSize="8"
                          fontWeight="black"
                          textAnchor="middle"
                          fontFamily="monospace"
                        >
                          {mealLabel}
                        </text>
                      </g>
                    );
                  })}

                  {/* MARKERS 3: ALL BOLUS INJECTIONS FROM REAL DIARY FOR THE DAY */}
                  {dayBolusLogs.map((b, idx) => {
                    const bMs = parseTimestamp(b.timestamp);
                    const minOffset = Math.round((bMs - dayStartMs) / 60000);
                    const isPrior = minOffset < 0 && (dayStartMs - bMs) <= 4 * 3600 * 1000;
                    if ((minOffset < 0 && !isPrior) || minOffset > totalMinSpan) return null;
                    const xPos = isPrior ? paddingX + 36 : getX(minOffset);
                    const bolusLabel = isEn
                      ? `💉 ${b.units}u (${formatTime(b.timestamp)})`
                      : `💉 ${b.units}ед (${formatTime(b.timestamp)})`;
                    const bolusBadgeW = Math.max(108, Math.round(bolusLabel.length * 6.4 + 22));

                    return (
                      <g
                        key={`bolus-${b.id || idx}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          const targetMin = isPrior ? 0 : minOffset;
                          setSelectedMinuteOffset(targetMin);
                          scrollToMinute(targetMin);
                        }}
                        className="cursor-pointer group"
                      >
                        <line
                          x1={xPos}
                          y1={paddingY}
                          x2={xPos}
                          y2={plotBottom}
                          stroke="#14b8a6"
                          strokeWidth="1.5"
                          strokeDasharray="3 2"
                          opacity="0.85"
                        />
                        <rect
                          x={xPos - bolusBadgeW / 2}
                          y={paddingY - 50}
                          width={bolusBadgeW}
                          height="15"
                          rx="4"
                          fill="#0f766e"
                          stroke="#2dd4bf"
                          strokeWidth="1.2"
                          className="drop-shadow-sm group-hover:fill-teal-700 transition"
                        />
                        <text
                          x={xPos}
                          y={paddingY - 39}
                          fill="#ffffff"
                          fontSize="8"
                          fontWeight="black"
                          textAnchor="middle"
                          fontFamily="monospace"
                        >
                          {bolusLabel}
                        </text>
                      </g>
                    );
                  })}

                  {/* MARKERS 4: ALL BASAL INJECTIONS FROM REAL DIARY FOR THE DAY */}
                  {dayBasalLogs.map((basal, idx) => {
                    const bMs = parseTimestamp(basal.timestamp);
                    const minOffset = Math.round((bMs - dayStartMs) / 60000);
                    const isPrior = minOffset < 0 && (dayStartMs - bMs) <= 24 * 3600 * 1000;
                    if ((minOffset < 0 && !isPrior) || minOffset > totalMinSpan) return null;
                    const xPos = isPrior ? paddingX + 44 : getX(minOffset);
                    const basalLabel = isEn
                      ? `🌙 Basal ${basal.units}u (${formatTime(basal.timestamp)})`
                      : `🌙 База ${basal.units}ед (${formatTime(basal.timestamp)})`;
                    const basalBadgeW = Math.max(134, Math.round(basalLabel.length * 6.4 + 24));

                    return (
                      <g
                        key={`basal-${basal.id || idx}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          const targetMin = isPrior ? 0 : minOffset;
                          setSelectedMinuteOffset(targetMin);
                          scrollToMinute(targetMin);
                        }}
                        className="cursor-pointer group"
                      >
                        <line
                          x1={xPos}
                          y1={paddingY}
                          x2={xPos}
                          y2={plotBottom}
                          stroke="#6366f1"
                          strokeWidth="1.5"
                          strokeDasharray="3 2"
                          opacity="0.85"
                        />
                        <rect
                          x={xPos - basalBadgeW / 2}
                          y={paddingY - 68}
                          width={basalBadgeW}
                          height="16"
                          rx="4"
                          fill="#3730a3"
                          stroke="#818cf8"
                          strokeWidth="1.2"
                          className="drop-shadow-sm group-hover:fill-indigo-700 transition"
                        />
                        <text
                          x={xPos}
                          y={paddingY - 56.5}
                          fill="#ffffff"
                          fontSize="8"
                          fontWeight="black"
                          textAnchor="middle"
                          fontFamily="monospace"
                        >
                          {basalLabel}
                        </text>
                      </g>
                    );
                  })}

                  {/* MARKERS 5: PHYSICAL ACTIVITY SESSIONS & DUAL-CURVE GOOGLE FIT CALLOUTS */}
                  {(includeActivityInForecast || timelineActivitySessions.length > 0) &&
                    timelineActivitySessions.map((session) => {
                      const x1 = getX(session.startMinuteOffset);
                      const x2 = getX(session.startMinuteOffset + session.durationMin);
                      const bandWidth = Math.max(8, x2 - x1);
                      const recoveryEndMin = Math.min(totalMinSpan, session.startMinuteOffset + session.durationMin + 180);
                      const xRecovery = getX(recoveryEndMin);
                      const recoveryWidth = Math.max(0, xRecovery - x2);
                      const dtShortLabel = formatSessionDateTimeLabel(session);
                      const actLabel = `🏃 ${session.name.replace(' (Google Fit)', '').slice(0, 14)} • ${dtShortLabel} (${session.durationMin}м)`;
                      const actBadgeW = Math.max(156, bandWidth + 8, Math.round(actLabel.length * 6.0 + 22));
                      const actCenterX = x1 + bandWidth / 2;

                      return (
                        <g key={`activity-svg-${session.id}`}>
                          {/* 1. Post-exercise recovery window (3 hours) */}
                          {recoveryWidth > 10 && (
                            <g>
                              <rect
                                x={x2}
                                y={paddingY}
                                width={recoveryWidth}
                                height={plotHeight}
                                fill="url(#activityRecoveryGradient)"
                                opacity="0.6"
                              />
                              <line
                                x1={xRecovery}
                                y1={paddingY}
                                x2={xRecovery}
                                y2={plotBottom}
                                stroke="#06b6d4"
                                strokeWidth="0.8"
                                strokeDasharray="3 3"
                                opacity="0.5"
                              />
                              <text
                                x={x2 + 6}
                                y={plotBottom - 8}
                                fill="#22d3ee"
                                fontSize="7.5"
                                fontWeight="bold"
                                opacity="0.85"
                                fontFamily="monospace"
                              >
                                🔋 {isEn ? '+25% insulin sensitivity (3h)' : 'Восполнение гликогена (+25% к чувствительности)'}
                              </text>
                            </g>
                          )}

                          {/* 2. Main Exercise Workout Band */}
                          <rect
                            x={x1}
                            y={paddingY}
                            width={bandWidth}
                            height={plotHeight}
                            fill="url(#activityBandGradient)"
                            rx="3"
                          />
                          <line
                            x1={x1}
                            y1={paddingY}
                            x2={x1}
                            y2={plotBottom}
                            stroke="#10b981"
                            strokeWidth="1.5"
                            strokeDasharray="3 2"
                            opacity="0.9"
                          />
                          <line
                            x1={x2}
                            y1={paddingY}
                            x2={x2}
                            y2={plotBottom}
                            stroke="#10b981"
                            strokeWidth="1.25"
                            strokeDasharray="3 2"
                            opacity="0.7"
                          />

                          {/* Top Badge for Activity Session */}
                          <g
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedMinuteOffset(session.startMinuteOffset);
                              scrollToMinute(session.startMinuteOffset);
                            }}
                            className="cursor-pointer group"
                          >
                            <rect
                              x={actCenterX - actBadgeW / 2}
                              y={paddingY - 84}
                              width={actBadgeW}
                              height="15"
                              rx="3.5"
                              fill="#064e3b"
                              stroke="#10b981"
                              strokeWidth="0.8"
                              className="group-hover:fill-emerald-800 transition"
                            />
                            <text
                              x={actCenterX}
                              y={paddingY - 73.5}
                              fill="#a7f3d0"
                              fontSize="7.5"
                              fontWeight="bold"
                              textAnchor="middle"
                              fontFamily="monospace"
                            >
                              {actLabel}
                            </text>
                          </g>

                          {/* Top sub-label inside Activity Band */}
                          <text
                            x={x1 + bandWidth / 2}
                            y={paddingY + 11}
                            fill="#34d399"
                            fontSize="7.5"
                            fontWeight="black"
                            textAnchor="middle"
                            fontFamily="monospace"
                            opacity="0.85"
                          >
                            ↓ {isEn ? 'active GLUT4 uptake' : 'спад сахара (GLUT4)'}
                          </text>
                        </g>
                      );
                    })}

                  {/* DUAL-CURVE PEAK DROP CALLOUT BADGES (DIRECTION 1 PLACED STRICTLY UNDER THE CURVE) */}
                  {(includeActivityInForecast || timelineActivitySessions.length > 0) &&
                    activityDropRegions.map((region) => {
                      if (!region || !region.peakPoint || !region.startPoint) return null;
                      const dirNoActVal = region.dirWithoutActivity ?? region.peakPoint.dirWithoutActivity ?? region.peakPoint.glucose ?? 6.0;
                      const dirWithGFVal = region.dirWithGoogleFit ?? region.peakPoint.dirWithGoogleFit ?? region.peakPoint.glucose ?? 6.0;
                      const peakDropVal = region.peakDrop ?? region.peakPoint.effectiveDrop ?? 0;
                      const xStart = getX(region.startPoint.minuteOffset);
                      const yStart = getY(region.startPoint.glucoseWithActivity ?? region.startPoint.glucose);
                      const xDrop = getX(region.peakPoint.minuteOffset);
                      const yTop = getY(dirNoActVal);
                      const yBottom = getY(dirWithGFVal);

                      const badgeW = 228;
                      const badgeH = 28;
                      const badgeCenterX = Math.max(
                        paddingX + badgeW / 2 + 4,
                        Math.min(chartWidth - paddingX - badgeW / 2 - 4, xDrop)
                      );

                      // Find the lowest Y (largest pixel Y value) of all curves across the entire horizontal width of this badge
                      // so the badge is guaranteed to sit strictly BELOW the curve without overlapping it
                      const lowestCurveYInSpan = simulation.points
                        .filter((pt) => {
                          const px = getX(pt.minuteOffset);
                          return px >= badgeCenterX - badgeW / 2 - 8 && px <= badgeCenterX + badgeW / 2 + 8;
                        })
                        .reduce((maxY, pt) => {
                          const yMain = getY(pt.glucose);
                          const yWith = getY(pt.glucoseWithActivity ?? pt.glucose);
                          const yWithout = getY(pt.glucoseWithoutActivity ?? pt.glucose);
                          return Math.max(maxY, yMain, yWith, yWithout);
                        }, yBottom);

                      const badgeY = Math.min(
                        plotBottom - badgeH - 4,
                        Math.max(yBottom + 16, lowestCurveYInSpan + 12)
                      );

                      return (
                        <g key={`drop-callout-${region.session.id}`}>
                          {/* Direct slope line highlighting the downward glucose drop from start of activity to peak drop */}
                          <line
                            x1={xStart}
                            y1={yStart}
                            x2={xDrop}
                            y2={yBottom}
                            stroke="#10b981"
                            strokeWidth="2"
                            strokeDasharray="3 2"
                            opacity="0.9"
                          />
                          <circle
                            cx={xStart}
                            cy={yStart}
                            r="4"
                            fill="#059669"
                            stroke="#ffffff"
                            strokeWidth="1.5"
                          />

                          {/* Vertical Drop Arrow from Direction 2 (Without Activity) down to Direction 1 (Google Fit) */}
                          <line
                            x1={xDrop}
                            y1={yTop}
                            x2={xDrop}
                            y2={yBottom - 3}
                            stroke="#10b981"
                            strokeWidth="2.8"
                            strokeDasharray="none"
                            markerEnd="url(#arrowDownActivity)"
                          />
                          <circle
                            cx={xDrop}
                            cy={yTop}
                            r="4.5"
                            fill="#f59e0b"
                            stroke="#ffffff"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={xDrop}
                            cy={yBottom}
                            r="5.5"
                            fill="#10b981"
                            stroke="#ffffff"
                            strokeWidth="2"
                          />

                          {/* Leader stem & pointer from under-curve badge up to the Direction 1 point on the curve */}
                          <line
                            x1={badgeCenterX}
                            y1={badgeY}
                            x2={xDrop}
                            y2={yBottom + 7}
                            stroke="#10b981"
                            strokeWidth="1.6"
                            strokeDasharray="2.5 2"
                            opacity="0.95"
                          />
                          <polygon
                            points={`${xDrop},${yBottom + 6} ${xDrop - 4.5},${yBottom + 12} ${xDrop + 4.5},${yBottom + 12}`}
                            fill="#10b981"
                          />

                          {/* Direction 1 (Google Fit) Interactive Callout Pill — Strictly UNDER the curve */}
                          <g
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedMinuteOffset(region.peakPoint.minuteOffset);
                              scrollToMinute(region.peakPoint.minuteOffset);
                            }}
                            className="cursor-pointer group"
                          >
                            <rect
                              x={badgeCenterX - badgeW / 2}
                              y={badgeY}
                              width={badgeW}
                              height={badgeH}
                              rx="6"
                              fill="#064e3b"
                              stroke="#10b981"
                              strokeWidth="1.8"
                              className="filter drop-shadow-[0_3px_10px_rgba(16,185,129,0.5)] group-hover:fill-emerald-800 transition"
                            />
                            <text
                              x={badgeCenterX}
                              y={badgeY + 11.5}
                              fill="#ecfdf5"
                              fontSize="8.5"
                              fontWeight="black"
                              textAnchor="middle"
                              fontFamily="monospace"
                            >
                              📉 Направление 1 (Google Fit): {dirWithGFVal.toFixed(1)} ммоль/л
                            </text>
                            <text
                              x={badgeCenterX}
                              y={badgeY + 22}
                              fill="#6ee7b7"
                              fontSize="7.5"
                              fontWeight="bold"
                              textAnchor="middle"
                              opacity="0.95"
                              fontFamily="monospace"
                            >
                              Спад -{peakDropVal.toFixed(1)} ммоль/л (без акт.: {dirNoActVal.toFixed(1)} → с Google Fit: {dirWithGFVal.toFixed(1)})
                            </text>
                          </g>
                        </g>
                      );
                    })}

                  {/* Real-time Vertical Marker for NOW */}
                  {nowPoint && (
                    <g key="marker-now">
                      <line
                        x1={nowX}
                        y1={paddingY}
                        x2={nowX}
                        y2={plotBottom}
                        stroke="#38bdf8"
                        strokeWidth="2.5"
                        strokeDasharray="4 2"
                      />
                      {/* Top Pin Badge for NOW */}
                      <rect
                        x={nowX - 34}
                        y={paddingY - 18}
                        width="68"
                        height="16"
                        rx="4"
                        fill="#0284c7"
                        stroke="#38bdf8"
                        strokeWidth="1"
                      />
                      <text
                        x={nowX}
                        y={paddingY - 6.5}
                        fill="#ffffff"
                        fontSize="8.5"
                        fontWeight="black"
                        textAnchor="middle"
                        fontFamily="monospace"
                      >
                        {isEn ? 'NOW' : 'СЕЙЧАС'}
                      </text>
                      {/* Delicate micro-impulse ring at NOW: отхождение от точки круга на миллиметр-два */}
                      <circle
                        cx={nowX}
                        cy={getY(nowPoint.glucose)}
                        r="6"
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="1.5"
                      >
                        <animate
                          attributeName="r"
                          values="6; 9.5"
                          dur="2s"
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="opacity"
                          values="0.85; 0"
                          dur="2s"
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="stroke-width"
                          values="1.5; 0.5"
                          dur="2s"
                          repeatCount="indefinite"
                        />
                      </circle>
                      <circle
                        cx={nowX}
                        cy={getY(nowPoint.glucose)}
                        r="6"
                        fill="#38bdf8"
                        stroke="#ffffff"
                        strokeWidth="2.5"
                      />
                    </g>
                  )}

                  {/* Peak Marker Dot */}
                  {simulation.peakPoint && (
                    <g key="marker-peak">
                      <circle
                        cx={getX(simulation.peakPoint.minuteOffset)}
                        cy={getY(simulation.maxGlucose)}
                        r="5.5"
                        fill="#f59e0b"
                        stroke="#0f172a"
                        strokeWidth="2"
                      />
                      <rect
                        x={getX(simulation.peakPoint.minuteOffset) - 36}
                        y={getY(simulation.maxGlucose) - 18.5}
                        width="72"
                        height="14"
                        rx="4"
                        fill="#0f172a"
                        stroke="#f59e0b"
                        strokeWidth="0.9"
                        opacity="0.92"
                      />
                      <text
                        x={getX(simulation.peakPoint.minuteOffset)}
                        y={getY(simulation.maxGlucose) - 9}
                        fill="#fbbf24"
                        fontSize="7.5"
                        fontWeight="bold"
                        textAnchor="middle"
                        fontFamily="monospace"
                      >
                        {`🏔️ Пик ${simulation.maxGlucose.toFixed(1)}`}
                      </text>
                    </g>
                  )}

                  {/* 2-hour Check Dot and Line */}
                  {simulation.pointAt2h && (
                    <g key="marker-2h">
                      <line
                        x1={getX(simulation.pointAt2h.minuteOffset)}
                        y1={paddingY}
                        x2={getX(simulation.pointAt2h.minuteOffset)}
                        y2={plotBottom}
                        stroke="#10b981"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                        opacity="0.6"
                      />
                      <circle
                        cx={getX(simulation.pointAt2h.minuteOffset)}
                        cy={getY(simulation.pointAt2h.glucose)}
                        r="4.5"
                        fill="#10b981"
                        stroke="#0f172a"
                        strokeWidth="2"
                      />
                      <rect
                        x={getX(simulation.pointAt2h.minuteOffset) - 29}
                        y={getY(simulation.pointAt2h.glucose) - 17.5}
                        width="58"
                        height="14"
                        rx="4"
                        fill="#0f172a"
                        stroke="#10b981"
                        strokeWidth="0.9"
                        opacity="0.92"
                      />
                      <text
                        x={getX(simulation.pointAt2h.minuteOffset)}
                        y={getY(simulation.pointAt2h.glucose) - 8}
                        fill="#34d399"
                        fontSize="7.5"
                        fontWeight="bold"
                        textAnchor="middle"
                        fontFamily="monospace"
                      >
                        {isEn
                          ? `2h: ${simulation.pointAt2h.glucose.toFixed(1)}`
                          : `2ч: ${simulation.pointAt2h.glucose.toFixed(1)}`}
                      </text>
                    </g>
                  )}

                  {/* Interactive Moving Control Point along Constructed Curve */}
                  {activePoint && (
                    <g key="interactive-control-point">
                      {/* Vertical Scanning Guide Line */}
                      <line
                        x1={getX(activePoint.minuteOffset)}
                        y1={paddingY}
                        x2={getX(activePoint.minuteOffset)}
                        y2={plotBottom}
                        stroke="#38bdf8"
                        strokeWidth="1.75"
                        strokeDasharray="3 3"
                        opacity="0.9"
                      />

                      {/* Horizontal Projection Line to Y-Axis */}
                      <line
                        x1={paddingX}
                        y1={getY(activePoint.glucose)}
                        x2={getX(activePoint.minuteOffset)}
                        y2={getY(activePoint.glucose)}
                        stroke="#38bdf8"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                        opacity="0.6"
                      />

                      {/* Left Axis Glucose Pill */}
                      <rect
                        x={paddingX - 38}
                        y={getY(activePoint.glucose) - 8}
                        width="36"
                        height="16"
                        rx="4"
                        fill="#0284c7"
                        stroke="#38bdf8"
                        strokeWidth="0.75"
                      />
                      <text
                        x={paddingX - 20}
                        y={getY(activePoint.glucose) + 3.5}
                        fill="#ffffff"
                        fontSize="8.5"
                        fontWeight="black"
                        textAnchor="middle"
                        fontFamily="monospace"
                      >
                        {activePoint.glucose.toFixed(1)}
                      </text>

                      {/* Top Pin Badge Tracking the Moving Control Point - trimmed neatly to top edge */}
                      <rect
                        x={getX(activePoint.minuteOffset) - 56}
                        y={paddingY - 18}
                        width="112"
                        height="17"
                        rx="5"
                        fill="#0369a1"
                        stroke="#38bdf8"
                        strokeWidth="1.2"
                      />
                      <text
                        x={getX(activePoint.minuteOffset)}
                        y={paddingY - 6.5}
                        fill="#ffffff"
                        fontSize="8.5"
                        fontWeight="black"
                        textAnchor="middle"
                        fontFamily="monospace"
                      >
                        {`🎯 ${activePoint.timeLabel} (${activePoint.glucose.toFixed(1)})`}
                      </text>

                      {/* Delicate micro-impulse ring at control point */}
                      <circle
                        cx={getX(activePoint.minuteOffset)}
                        cy={getY(activePoint.glucose)}
                        r="8.5"
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="1.5"
                      >
                        <animate
                          attributeName="r"
                          values="8.5; 13"
                          dur="2s"
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="opacity"
                          values="0.85; 0"
                          dur="2s"
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="stroke-width"
                          values="1.5; 0.5"
                          dur="2s"
                          repeatCount="indefinite"
                        />
                      </circle>
                      <circle
                        cx={getX(activePoint.minuteOffset)}
                        cy={getY(activePoint.glucose)}
                        r="8.5"
                        stroke="#38bdf8"
                        strokeWidth="2.5"
                        fill="#0284c7"
                        className="drop-shadow-[0_0_8px_rgba(56,189,248,0.9)]"
                      />
                      <circle
                        cx={getX(activePoint.minuteOffset)}
                        cy={getY(activePoint.glucose)}
                        r="3.5"
                        fill="#ffffff"
                      />

                      {/* Secondary Marker on Direction 2 (Without Activity) when Dual Curves Diverge */}
                      {(activePoint.rawActivityDrop ?? activePoint.activityDrop) > 0 && (
                        <g>
                          <line
                            x1={getX(activePoint.minuteOffset)}
                            y1={getY(activePoint.glucoseWithoutActivity ?? activePoint.glucose + activePoint.activityDrop)}
                            x2={getX(activePoint.minuteOffset)}
                            y2={getY(activePoint.glucoseWithActivity ?? activePoint.glucose)}
                            stroke="#10b981"
                            strokeWidth="2.2"
                            strokeDasharray="2 2"
                          />
                          <circle
                            cx={getX(activePoint.minuteOffset)}
                            cy={getY(activePoint.glucoseWithoutActivity ?? activePoint.glucose + activePoint.activityDrop)}
                            r="5.5"
                            fill="#f59e0b"
                            stroke="#ffffff"
                            strokeWidth="1.8"
                          />
                        </g>
                      )}

                      {/* Dynamic Callout Bubble following the Control Point */}
                      <g
                        transform={`translate(${
                          getX(activePoint.minuteOffset) > chartWidth - 195
                            ? getX(activePoint.minuteOffset) - 182
                            : getX(activePoint.minuteOffset) + 12
                        }, ${
                          getY(activePoint.glucose) < paddingY + 30
                            ? getY(activePoint.glucose) + 12
                            : getY(activePoint.glucose) - 24
                        })`}
                      >
                        <rect
                          x="0"
                          y="0"
                          width={(activePoint.rawActivityDrop ?? activePoint.activityDrop) > 0 ? "174" : "138"}
                          height="20"
                          rx="5"
                          fill="#0f172a"
                          stroke={activePoint.isHypo ? '#f43f5e' : activePoint.isTarget ? '#10b981' : '#38bdf8'}
                          strokeWidth="1"
                          opacity="0.95"
                        />
                        <text
                          x={(activePoint.rawActivityDrop ?? activePoint.activityDrop) > 0 ? "87" : "69"}
                          y="13"
                          fill="#ffffff"
                          fontSize="8"
                          fontWeight="bold"
                          textAnchor="middle"
                          fontFamily="monospace"
                        >
                          {(activePoint.rawActivityDrop ?? activePoint.activityDrop) > 0
                            ? `1(Fit): ${(activePoint.glucoseWithActivity ?? activePoint.glucose).toFixed(1)} | 2(Без): ${(activePoint.glucoseWithoutActivity ?? activePoint.glucose + activePoint.activityDrop).toFixed(1)}`
                            : activePoint.bolusDrop > activePoint.foodRise
                            ? `📉 Спад: -${(activePoint.bolusDrop - activePoint.foodRise).toFixed(1)} ммоль`
                            : activePoint.foodRise > activePoint.bolusDrop
                            ? `📈 Подъём: +${(activePoint.foodRise - activePoint.bolusDrop).toFixed(1)} ммоль`
                            : `📍 СК ${activePoint.glucose.toFixed(1)} ммоль/л`}
                        </text>
                      </g>
                    </g>
                  )}
                  </svg>

                  {/* Moving "Сейчас / Время / СК ммоль/л" Bubble — Placed IMMEDIATELY under the plot (plotBottom) and ABOVE the Date & Time labels */}
                  {activePoint && (
                    <div
                      style={{
                        position: 'absolute',
                        top: `${Math.round(currentCanvasMetrics.padTop + (plotBottom + 3) * zoom)}px`,
                        left: `${Math.round(
                          currentCanvasMetrics.padX +
                            Math.max(82, Math.min(currentCanvasMetrics.svgW - 82, getX(activePoint.minuteOffset) * zoom))
                        )}px`,
                        transform: 'translateX(-50%)',
                      }}
                      className={`px-2.5 py-0.5 rounded-xl text-[10px] font-mono font-bold transition flex items-center gap-1.5 shrink-0 border shadow-lg z-30 pointer-events-auto whitespace-nowrap ${
                        activePoint.isNow
                          ? 'bg-sky-500 text-slate-950 font-black border-white/80 ring-2 ring-sky-400/80'
                          : activePoint.glucose < 3.9
                          ? 'bg-rose-500 text-white font-black border-rose-300'
                          : activePoint.glucose > targetMax
                          ? 'bg-amber-500 text-slate-950 font-black border-amber-300'
                          : 'bg-teal-500 text-slate-950 font-black border-teal-200'
                      }`}
                    >
                      <span className="text-[9.5px] font-extrabold flex items-center gap-1 opacity-95">
                        {activePointDetails.chipIcon}{activePointDetails.chipTitle}
                      </span>
                      <span className="text-[10.5px] font-black leading-tight border-l border-slate-950/25 dark:border-white/25 pl-1.5">
                        {activePoint.glucose.toFixed(1)} <span className="text-[8.5px] font-normal opacity-90">ммоль/л</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Detailed Breakdown Card for Control Point along Curve */}
              {activePoint && (
                <div
                  className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs ${
                    isLight ? 'bg-sky-50/70 border-sky-200' : 'bg-slate-900/90 border-sky-500/30'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-sky-500/20 text-sky-400 flex flex-col items-center justify-center font-black shrink-0 border border-sky-500/30">
                      <Target className="w-4 h-4 mb-0.5 animate-pulse" />
                      <span className="text-[10px] font-mono font-extrabold">{activePoint.timeLabel}</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1">
                          <span>{isEn ? 'Control Point on Curve:' : 'Точка контроля на кривой:'}</span>
                          <span className="font-mono text-sky-600 dark:text-sky-300">
                            {activePoint.timeLabel}
                          </span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-black font-mono shadow-xs ${
                            activePoint.isHypo
                              ? 'bg-rose-500 text-white'
                              : activePoint.isTarget
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-amber-500 text-slate-950'
                          }`}
                        >
                          {activePoint.glucose.toFixed(1)} {isEn ? 'mmol/L' : 'ммоль/л'}
                        </span>
                        {activePoint.glucose < simulation.anchorGlucose && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            📉 Спад -{(simulation.anchorGlucose - activePoint.glucose).toFixed(1)} ммоль/л
                          </span>
                        )}
                        {activePoint.glucose > simulation.anchorGlucose && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            ↗️ Подъём +{(activePoint.glucose - simulation.anchorGlucose).toFixed(1)} ммоль/л
                          </span>
                        )}
                        {(activePoint.rawActivityDrop ?? activePoint.activityDrop) > 0 && (
                          <>
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-black bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 flex items-center gap-1 shadow-xs">
                              <span>📉 Направление 1 (Google Fit): {(activePoint.glucoseWithActivity ?? activePoint.glucose).toFixed(1)} ммоль/л (-{(activePoint.rawActivityDrop ?? activePoint.activityDrop).toFixed(1)})</span>
                            </span>
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-black bg-amber-500/25 text-amber-300 border border-amber-500/40 flex items-center gap-1 shadow-xs">
                              <span>📈 Направление 2 (Без физ. акт.): {(activePoint.glucoseWithoutActivity ?? activePoint.glucose + activePoint.activityDrop).toFixed(1)} ммоль/л</span>
                            </span>
                          </>
                        )}
                      </div>
                      <div className={`text-[11px] font-mono mt-1 ${isLight ? 'text-slate-600' : 'text-slate-300'} flex flex-wrap items-center gap-x-2 gap-y-0.5`}>
                        <span>
                          {isEn ? 'Food carbs rise:' : 'Подъём от еды:'}{' '}
                          <strong className="text-amber-500">+{activePoint.foodRise} ммоль</strong>
                        </span>
                        <span>•</span>
                        <span>
                          {isEn ? 'Bolus lowering:' : 'Снижение от болюса:'}{' '}
                          <strong className="text-teal-400">-{activePoint.bolusDrop} ммоль</strong>
                        </span>
                        {activePoint.iobDrop > 0 && (
                          <>
                            <span>•</span>
                            <span>Остаточный IOB: -{activePoint.iobDrop}</span>
                          </>
                        )}
                        {activePoint.basalNet !== 0 && (
                          <>
                            <span>•</span>
                            <span className="text-indigo-400">
                              {isEn ? 'Basal:' : 'Базальный фон:'}{' '}
                              <strong>{activePoint.basalNet > 0 ? `+${activePoint.basalNet}` : activePoint.basalNet} ммоль</strong>
                            </span>
                          </>
                        )}
                        {activePoint.activityDrop > 0 && (
                          <>
                            <span>•</span>
                            <span className="text-emerald-400 font-bold">
                              🏃 {isEn ? 'Activity drop:' : 'Снижение от активности:'} -{activePoint.activityDrop} ммоль
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right text-xs font-medium shrink-0">
                    {activePoint.isHypo ? (
                      <span className="text-rose-500 font-bold flex items-center gap-1 justify-end">
                        <AlertTriangle className="w-4 h-4" />
                        {isEn ? 'Hypoglycemia Risk!' : 'Опасность гипогликемии!'}
                      </span>
                    ) : activePoint.isTarget ? (
                      <span className="text-emerald-500 font-bold flex items-center gap-1 justify-end">
                        <CheckCircle2 className="w-4 h-4" />
                        {isEn ? 'In Target Range' : 'В целевом диапазоне'}
                      </span>
                    ) : (
                      <span className="text-amber-500 font-bold flex items-center gap-1 justify-end">
                        <Info className="w-4 h-4" />
                        {activePoint.glucose > targetMax
                          ? isEn
                            ? 'Above Target'
                            : 'Выше целевого'
                          : isEn
                          ? 'Slightly low'
                          : 'Ниже целевого'}
                      </span>
                    )}
                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                      {activePoint.minuteFromNow === 0
                        ? (isEn ? 'Anchor NOW' : 'Точка СЕЙЧАС')
                        : activePoint.minuteFromNow > 0
                        ? `через +${activePoint.minuteFromNow} мин`
                        : `${Math.abs(activePoint.minuteFromNow)} мин назад`}
                    </div>
                  </div>
                </div>
              )}

              {/* Active Contributing Diary Records Panel */}
              {sourceMode === 'diary_realtime' && (
                <div
                  className={`p-3.5 rounded-2xl border space-y-2.5 ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/40 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between flex-wrap gap-1.5">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-teal-500" />
                      <span>
                        {isEn
                          ? 'Completed History Marks & +5h Forecast Inputs'
                          : 'Совершённые отметки на графике и данные для прогноза (+5 ч)'}
                      </span>
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {isEn
                        ? 'Past history + max 5h future projection'
                        : 'Синхронизировано из дневника: совершённая история + прогноз макс. на 5 ч'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    {/* 1. Glucose Readings on Timeline */}
                    <div
                      className={`p-3 rounded-xl border flex flex-col justify-between ${
                        isLight ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1">
                          <span className="flex items-center gap-1">
                            <Activity className="w-3.5 h-3.5 text-rose-500" />
                            <span>{isEn ? '1. Sugar Readings' : '1. Замеры сахара'}</span>
                          </span>
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-500/20 text-rose-500 dark:text-rose-400 border border-rose-500/30">
                            {dayGlucoseReadings.length} на графике
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1 mt-1">
                          <span className="font-mono text-xl text-teal-600 dark:text-teal-400 font-black">
                            {latestDiaryReading ? `${latestDiaryReading.value}` : '—'}
                          </span>
                          <span className="text-[11px] text-slate-500 font-medium">{isEn ? 'mmol/L (latest)' : 'ммоль/л (крайний)'}</span>
                        </div>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                        {latestDiaryReading?.timestamp
                          ? `${new Date(latestDiaryReading.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${simulation.elapsedSinceReadingMin <= 0 ? 'сейчас' : `${simulation.elapsedSinceReadingMin} мин назад`}) • Все ${dayGlucoseReadings.length} замеров на кривой`
                          : isEn
                          ? 'No diary reading'
                          : 'Нет замера в дневнике'}
                      </div>
                    </div>

                    {/* 2. Meals from Diary */}
                    <div
                      className={`p-3 rounded-xl border flex flex-col justify-between ${
                        isLight ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1">
                          <span className="flex items-center gap-1">
                            <Utensils className="w-3.5 h-3.5 text-amber-500" />
                            <span>{isEn ? '2. Meals (History)' : '2. Приёмы пищи (Еда)'}</span>
                          </span>
                          <span className="font-mono text-amber-500 font-extrabold">
                            {dayFoodLogs.length} на графике
                          </span>
                        </div>
                        <div className="mt-1 space-y-1">
                          {dayFoodLogs.length > 0 ? (
                            dayFoodLogs.slice(-2).map((f, idx) => {
                              const fXe = getMealXE(f);
                              const fTime = f.timestamp ? new Date(f.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
                              return (
                                <div key={idx} className="flex items-center justify-between text-[11px]">
                                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[115px]">
                                    {f.foodName || f.name || (Array.isArray(f.items) && f.items[0]?.name) || 'Приём пищи'}
                                  </span>
                                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                                    {fXe} ХЕ ({fTime})
                                  </span>
                                </div>
                              );
                            })
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">
                              {isEn ? 'No meals in timeline' : 'Нет записей еды в окне'}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                        {isEn ? 'All past meals marked on chart' : 'Все приёмы пищи отмечены на кривой'}
                      </div>
                    </div>

                    {/* 3. Boluses & Basal from Diary */}
                    <div
                      className={`p-3 rounded-xl border flex flex-col justify-between ${
                        isLight ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1">
                          <span className="flex items-center gap-1">
                            <Syringe className="w-3.5 h-3.5 text-teal-500" />
                            <span>{isEn ? '3. Injections (Bolus/Basal)' : '3. Уколы (Болюс и Базал)'}</span>
                          </span>
                          <span className="font-mono text-teal-400 font-extrabold">
                            {dayBolusLogs.length + dayBasalLogs.length} укол.
                          </span>
                        </div>
                        <div className="mt-1 space-y-1">
                          {dayBolusLogs.length > 0 || dayBasalLogs.length > 0 ? (
                            <>
                              {dayBolusLogs.slice(-2).map((b, idx) => {
                                const bTime = b.timestamp ? new Date(b.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
                                return (
                                  <div key={`b-${idx}`} className="flex items-center justify-between text-[11px]">
                                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[115px]">
                                      💉 {b.units} ед. {b.brand ? b.brand.split(' ')[0] : 'Болюс'}
                                    </span>
                                    <span className="font-mono text-[10px] font-bold text-teal-400">
                                      {bTime}
                                    </span>
                                  </div>
                                );
                              })}
                              {dayBasalLogs.slice(-1).map((bs, idx) => {
                                const bsTime = bs.timestamp ? new Date(bs.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
                                return (
                                  <div key={`bs-${idx}`} className="flex items-center justify-between text-[11px]">
                                    <span className="font-medium text-indigo-400 truncate max-w-[115px]">
                                      🌙 {bs.units} ед. {bs.brand ? bs.brand.split(' ')[0] : 'Базал'}
                                    </span>
                                    <span className="font-mono text-[10px] font-bold text-indigo-400">
                                      {bsTime}
                                    </span>
                                  </div>
                                );
                              })}
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">
                              {isEn ? 'No injections in window' : 'Нет уколов в окне графика'}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                        Болюс: {dayBolusLogs.length} • Базал: {dayBasalLogs.length} на графике
                      </div>
                    </div>

                    {/* 4. Physical Activity & Other Marks */}
                    <div
                      className={`p-3 rounded-xl border flex flex-col justify-between ${
                        isLight ? 'bg-white border-slate-200' : 'bg-slate-950/60 border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1">
                          <span className="flex items-center gap-1">
                            <Footprints className="w-3.5 h-3.5 text-emerald-500" />
                            <span>{isEn ? '4. Physical Activity' : '4. Физ. активность и спорт'}</span>
                          </span>
                          <span className="font-mono text-emerald-400 font-extrabold">
                            {timelineActivitySessions.length} на графике
                          </span>
                        </div>
                        <div className="mt-1 space-y-1">
                          {timelineActivitySessions.length > 0 ? (
                            timelineActivitySessions.slice(-2).map((act, idx) => {
                              const actTime = new Date(
                                dayStartMs + act.startMinuteOffset * 60000
                              ).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              });
                              return (
                                <div key={`act-card-${idx}`} className="flex items-center justify-between text-[11px]">
                                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[115px]">
                                    🏃 {act.name}
                                  </span>
                                  <span className="font-mono text-[10px] font-bold text-emerald-400">
                                    {act.durationMin}м ({actTime})
                                  </span>
                                </div>
                              );
                            })
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">
                              {isEn ? 'No activity marks yet' : 'Нет отметок активности'}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                        {isEn ? 'Google Fit & Diary workouts' : 'Google Fit и тренировки из дневника'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DETAILED TIMELINE BREAKDOWN TABLE */}
          {activeTab === 'table' && (
            <div
              className={`rounded-2xl border overflow-hidden ${
                isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead
                    className={`text-[10.5px] uppercase font-bold border-b ${
                      isLight
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    <tr>
                      <th className="py-2.5 px-3">{isEn ? 'Clock Time' : 'Время (ЧЧ:ММ)'}</th>
                      <th className="py-2.5 px-3">{isEn ? 'Predicted Blood Sugar' : 'Прогноз СК'}</th>
                      <th className="py-2.5 px-3">{isEn ? 'Food Carbs Rise' : 'Подъём от ХЕ'}</th>
                      <th className="py-2.5 px-3">{isEn ? 'Bolus Lowering' : 'Снижение болюсом'}</th>
                      {hasActivityDrop && (
                        <th className="py-2.5 px-3 text-emerald-400">
                          {isEn ? 'Google Fit Drop' : 'Спад Google Fit'}
                        </th>
                      )}
                      <th className="py-2.5 px-3">{isEn ? 'Status' : 'Статус'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                    {simulation.points
                      .filter((p, idx) => idx % 3 === 0 || p.isNow)
                      .map((pt) => {
                        const isSelected = selectedPoint?.minuteOffset === pt.minuteOffset;
                        return (
                          <tr
                            key={pt.minuteOffset}
                            onClick={() => setSelectedMinuteOffset(pt.minuteOffset)}
                            className={`transition cursor-pointer ${
                              pt.isNow
                                ? isLight
                                ? 'bg-sky-50 font-bold'
                                : 'bg-sky-950/40 font-bold'
                                : isSelected
                                ? isLight
                                  ? 'bg-teal-50/90 font-bold'
                                  : 'bg-teal-950/40 font-bold'
                                : isLight
                                ? 'hover:bg-slate-50'
                                : 'hover:bg-slate-800/50'
                            }`}
                          >
                            <td className="py-2.5 px-3 font-semibold flex items-center gap-1.5">
                              {pt.isNow && (
                                <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse"></span>
                              )}
                              <span>
                                {pt.timeLabel} {pt.isNow ? (isEn ? '(NOW)' : '(СЕЙЧАС)') : ''}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded font-black ${
                                  pt.isHypo
                                    ? 'bg-rose-500/20 text-rose-400'
                                    : pt.isTarget
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'bg-amber-500/20 text-amber-400'
                                }`}
                              >
                                {pt.glucose.toFixed(1)} ммоль/л
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-amber-500">+{pt.foodRise} ммоль/л</td>
                            <td className="py-2.5 px-3 text-teal-400">-{pt.bolusDrop} ммоль/л</td>
                            {hasActivityDrop && (
                              <td className="py-2.5 px-3">
                                {pt.activityDrop > 0 ? (
                                  <span className="font-bold text-emerald-400">
                                    -{pt.activityDrop} ммоль/л
                                  </span>
                                ) : (
                                  <span className="text-slate-500">—</span>
                                )}
                              </td>
                            )}
                            <td className="py-2.5 px-3 font-sans text-[11px]">
                              {pt.isHypo ? (
                                <span className="text-rose-500 font-bold">{isEn ? 'Hypo' : 'Гипогликемия'}</span>
                              ) : pt.isTarget ? (
                                <span className="text-emerald-500 font-bold">{isEn ? 'Target' : 'Целевой'}</span>
                              ) : pt.glucose > targetMax ? (
                                <span className="text-amber-500 font-semibold">{isEn ? 'Above' : 'Выше цели'}</span>
                              ) : (
                                <span className="text-sky-400 font-semibold">{isEn ? 'Low' : 'Ниже'}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: INSULIN PHARMACOKINETICS EXPLANATION */}
          {activeTab === 'kinetics' && (
            <div
              className={`p-4 rounded-2xl border space-y-3 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800'
              }`}
            >
              <h4 className="text-xs font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1.5">
                <Zap className="w-4 h-4" />
                <span>{isEn ? 'Clinical Kinetics & Mathematical Formulas' : 'Фармакокинетика и математические формулы расчёта'}</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div
                  className={`p-3 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <div className="font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-1.5">
                    <Utensils className="w-4 h-4 text-amber-500" />
                    <span>{isEn ? '1. Carbohydrate Absorption Rise' : '1. Усвоение углеводов и подъём сахара'}</span>
                  </div>
                  <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    {isEn
                      ? `1 Bread Unit (10-12g carbs) raises blood glucose by ЦХЕ = УК × ФЧИ (${(activeUK * activeISF).toFixed(2)} mmol/L). Cumulative absorption F_food(t) = 1 - (1 - u^pOnset)^pTail leads subcutaneous insulin in the first 60-90m.`
                      : `1 ХЕ повышает сахар на ЦХЕ = УК × ФЧИ (${(activeUK * activeISF).toFixed(2)} ммоль/л). Доля всасывания F_еда(t) = 1 − (1 − u^p₁)^p₂ опережает действие подкожного инсулина в первые 60–90 мин, формируя постпрандиальный пик.`}
                  </p>
                </div>

                <div
                  className={`p-3 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <div className="font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-1.5">
                    <Syringe className="w-4 h-4 text-teal-500" />
                    <span>{isEn ? '2. Bolus Action Dynamics' : '2. Действие болюсного инсулина'}</span>
                  </div>
                  <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    {isEn
                      ? `Drug: ${bolusType.labelEn}. Onset lag ~${bolusType.onsetMin}m, peak at ${bolusType.peakMin}m, total lowering ΔG_bolus = Dose × ФЧИ × F_bolus(t) over ${bolusAccountingMode === 'strict_3h' ? '180m (3h)' : '240m (3h + 60m tail)'}.`
                      : `Препарат: ${bolusType.labelRu}. Лаг всасывания ~${bolusType.onsetMin} мин, пик на ${bolusType.peakMin} мин, снижение ΔG_болюс = Доза × ФЧИ × F_болюс(t) на горизонте ${bolusAccountingMode === 'strict_3h' ? '180 мин (3 ч)' : '240 мин (3 ч + 60 мин хвост)'}.`}
                  </p>
                </div>

                <div
                  className={`p-3 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <div className="font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-indigo-400" />
                    <span>{isEn ? '3. Basal Insulin Stabilization' : '3. Фоновое действие базального инсулина'}</span>
                  </div>
                  <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    {isEn
                      ? `Steady hepatic glucose suppression (${basalHourlyDrift} mmol/L/h for ${effectiveDailyBasalUnits} U/day) with NPH 4-8h peak multiplier when applicable.`
                      : `Поддержка фоновой гликемии (${basalHourlyDrift} ммоль/л/ч при суточной дозе ${effectiveDailyBasalUnits} ЕД) с учётом плоского профиля аналогов или пика НПХ на 4–8 часах после инъекции.`}
                  </p>
                </div>

                <div
                  className={`p-3 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
                  }`}
                >
                  <div className="font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-1.5">
                    <Footprints className="w-4 h-4 text-emerald-500" />
                    <span>{isEn ? '4. Physical Activity & GLUT4 Uptake' : '4. Физическая активность и GLUT4 захват'}</span>
                  </div>
                  <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    {isEn
                      ? `Direct muscle uptake during exercise (0.032-0.075 mmol/L/min + steps bonus) plus +35% post-exercise GLUT4 glycogen replenishment over 180 minutes.`
                      : `Прямой захват глюкозы мышцами во время нагрузки (0.032–0.075 ммоль/л/мин + бонус шагов) и +35% отсроченного снижения за 180 мин после тренировки за счёт рецепторов GLUT4.`}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: GOOGLE FIT & PHYSICAL ACTIVITY INTEGRATION */}
          {activeTab === 'activity' && (
            <div className="space-y-4">
              {/* Google Fit Connection Card */}
              <div
                className={`p-4 sm:p-5 rounded-2xl border ${
                  isLight
                    ? 'bg-gradient-to-br from-emerald-50/90 via-sky-50/70 to-white border-emerald-200'
                    : 'bg-gradient-to-br from-emerald-950/40 via-sky-950/30 to-slate-900 border-emerald-500/30'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-400 to-sky-400 text-slate-950 flex items-center justify-center font-bold shadow-md shrink-0">
                      <HeartPulse className="w-6 h-6 stroke-[2.3]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                          Google Fit & Физическая активность
                        </h4>
                        {googleFitConnected ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                            Подключено
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-slate-500/20 text-slate-400 border border-slate-600">
                            Не подключено
                          </span>
                        )}
                      </div>
                      <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {googleFitConnected && googleFitLastSync
                          ? `Последняя синхронизация: ${googleFitLastSync}`
                          : 'Синхронизация шагов, кардио и тренировок с расчётом влияния на гликемию'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    {googleFitConnected ? (
                      <>
                        <button
                          type="button"
                          onClick={handleManualSyncGoogleFit}
                          disabled={isSyncingGoogleFit}
                          className="px-3 py-1.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm active:scale-95"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGoogleFit ? 'animate-spin' : ''}`} />
                          <span>{isSyncingGoogleFit ? 'Синхронизация...' : 'Синхронизировать'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDisconnectGoogleFit}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                            isLight
                              ? 'border-slate-300 text-slate-600 hover:bg-slate-100'
                              : 'border-slate-700 text-slate-400 hover:bg-slate-800'
                          }`}
                        >
                          Отключить
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsGoogleFitModalOpen(true)}
                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md active:scale-95"
                      >
                        <HeartPulse className="w-4 h-4 stroke-[2.5]" />
                        <span>Подключить Google Fit</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Today's Metrics if connected, sensor enabled, or metrics/sessions exist */}
                {(googleFitConnected || motionSensorSettings.enabled || displayActivitySessions.length > 0 || todayMetrics.steps > 0 || todayMetrics.durationMin > 0) && (
                  <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-emerald-500/20">
                    <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-white/80 border-slate-200' : 'bg-slate-900/60 border-slate-800'}`}>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Footprints className="w-3 h-3 text-emerald-400" />
                        <span>Шаги за день</span>
                      </div>
                      <div className="text-sm font-black font-mono text-emerald-400 mt-0.5">
                        {todayMetrics.steps.toLocaleString()}
                      </div>
                    </div>
                    <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-white/80 border-slate-200' : 'bg-slate-900/60 border-slate-800'}`}>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-sky-400" />
                        <span>Активность</span>
                      </div>
                      <div className="text-sm font-black font-mono text-sky-400 mt-0.5">
                        {todayMetrics.durationMin} мин
                      </div>
                    </div>
                    <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-white/80 border-slate-200' : 'bg-slate-900/60 border-slate-800'}`}>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <Flame className="w-3 h-3 text-amber-500" />
                        <span>Калории</span>
                      </div>
                      <div className="text-sm font-black font-mono text-amber-400 mt-0.5">
                        {todayMetrics.calories} ккал
                      </div>
                    </div>
                  </div>
                )}

                {/* Hardware Motion Sensors Live Bridge Control */}
                <div className={`mt-3 p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  motionSensorSettings.enabled
                    ? isLight
                      ? 'bg-emerald-100/70 border-emerald-300'
                      : 'bg-emerald-950/50 border-emerald-500/40'
                    : isLight
                    ? 'bg-slate-100 border-slate-200'
                    : 'bg-slate-900/60 border-slate-800'
                }`}>
                  <div className="flex items-center gap-2.5">
                    <Radio className={`w-4 h-4 shrink-0 ${motionSensorSettings.enabled && liveSensorActivitySession ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                        <span>Авто-датчики движения (Акселерометр / Шагомер)</span>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                          motionSensorSettings.enabled
                            ? liveSensorActivitySession
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                              : 'bg-sky-500/20 text-sky-400 border border-sky-500/40'
                            : 'bg-slate-500/20 text-slate-400'
                        }`}>
                          {motionSensorSettings.enabled
                            ? liveSensorActivitySession
                              ? 'Активны → Передают движение на график'
                              : 'Включены • В покое (0 шагов)'
                            : 'Выключены'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Учитываются только реальные шаги и движение с физических датчиков устройства (без демо-данных).
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuickAddGoogleFitActivity('walking')}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-black bg-emerald-500 hover:bg-emerald-400 text-slate-950 border border-emerald-400 transition cursor-pointer"
                    >
                      🚶 Ходьба
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAddGoogleFitActivity('cycling')}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-black bg-teal-500 hover:bg-teal-400 text-slate-950 border border-teal-400 transition cursor-pointer"
                    >
                      🚴 Велосипед
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAddGoogleFitActivity('running')}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-black bg-sky-500 hover:bg-sky-400 text-slate-950 border border-sky-400 transition cursor-pointer"
                    >
                      🏃 Бег
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenSyncModal}
                      className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40 transition cursor-pointer flex items-center gap-1"
                    >
                      <Sliders className="w-3 h-3 text-emerald-400" />
                      <span>Настройки Google Fit</span>
                    </button>
                    {motionSensorSettings.enabled ? (
                      <button
                        type="button"
                        onClick={handleDisableMotionSensorsPreservingCurve}
                        className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 transition cursor-pointer"
                      >
                        Выключить датчики
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await requestAccelerometerPermission();
                          saveMotionActivitySettings({ enabled: true });
                          setIncludeActivityInForecast(true);
                          setLocalIncludeActivityInForecast(true);
                          setGoogleFitConnected(true);
                          setLocalGoogleFitConnected(true);
                          startMotionDetection();
                          setMotionSensorSettings(getMotionActivitySettings());
                          setMotionSensorState(getMotionActivityState());
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition cursor-pointer shadow-xs"
                      >
                        Включить датчики
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Master Forecast Influence Toggle (Strict User Control & Persistence) */}
              <div
                className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                  isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/90 border-slate-800'
                }`}
              >
                <div className="space-y-0.5 pr-2">
                  <div className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <span>Учитывать активность в суточном прогнозе сахара</span>
                  </div>
                  <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Мышечные сокращения активируют GLUT4 (безинсулиновый захват глюкозы), снижая уровень сахара во время нагрузки и повышая чувствительность к инсулину до 3 часов после.
                  </p>
                </div>

                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={includeActivityInForecast}
                    onChange={(e) => handleToggleIncludeActivity(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              {/* Visual Graph Drop Projection Hint Banner */}
              <div
                className={`p-3.5 rounded-2xl border flex items-start gap-3 ${
                  isLight ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950' : 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                }`}
              >
                <TrendingDown className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Визуализация спада прямо на графике динамики</span>
                    <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-mono">
                      LIVE
                    </span>
                  </div>
                  <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                    На главном графике прогноза зелёная заштрихованная область отображает точный спад сахара от Google Fit и Авто-датчиков, пунктирная линия показывает базовую траекторию <em>«Без физ. активности»</em>, а стрелка и бейджи <strong>«📉 Спад: -X.X ммоль/л»</strong> указывают максимальный эффект снижения гликемии.
                  </p>
                </div>
              </div>

              {/* Activity Sessions List */}
              <div
                className={`p-4 rounded-2xl border space-y-3 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/50 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Dumbbell className="w-4 h-4 text-emerald-400" />
                    <span>Тренировки и активность за сегодня ({displayActivitySessions.length})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAddActivityModalOpen(true)}
                    className="px-2.5 py-1 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs flex items-center gap-1 transition cursor-pointer shadow-xs active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Добавить вручную</span>
                  </button>
                </div>

                {displayActivitySessions.length === 0 ? (
                  <div
                    className={`p-6 rounded-xl border text-center space-y-2 ${
                      isLight ? 'bg-white border-dashed border-slate-300' : 'bg-slate-950/40 border-dashed border-slate-800'
                    }`}
                  >
                    <Footprints className="w-8 h-8 mx-auto text-slate-500 opacity-60" />
                    <p className="text-xs text-slate-400 font-medium">
                      На сегодня нет зарегистрированной активности
                    </p>
                    <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                      Подключите Google Fit, включите Авто-датчики или добавьте прогулку/тренировку вручную.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {displayActivitySessions.map((session) => {
                      const dateTimeBadge = formatSessionDateTimeLabel(session);
                      const rate =
                        session.intensity === 'vigorous' ? 0.075 : session.intensity === 'moderate' ? 0.052 : 0.032;
                      const totalEstimatedDrop = (session.durationMin * rate * 1.35).toFixed(1);

                      return (
                        <div
                          key={session.id}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                            isLight ? 'bg-white border-slate-200' : 'bg-slate-950 border-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                              {session.type === 'walking' ? (
                                <Footprints className="w-4 h-4" />
                              ) : session.type === 'running' || session.type === 'cycling' ? (
                                <Flame className="w-4 h-4" />
                              ) : (
                                <Dumbbell className="w-4 h-4" />
                              )}
                            </div>
                            <div>
                              <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                                <span>{session.name}</span>
                                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-emerald-300 border border-emerald-500/30">
                                  {dateTimeBadge} ({session.durationMin} мин)
                                </span>
                                <span
                                  className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                                    session.isLiveSensor
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                      : session.source === 'google_fit'
                                      ? 'bg-sky-500/20 text-sky-300'
                                      : 'bg-slate-700 text-slate-300'
                                  }`}
                                >
                                  {session.isLiveSensor
                                    ? 'Авто-датчики LIVE'
                                    : session.source === 'google_fit'
                                    ? 'Google Fit'
                                    : 'Вручную'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                                <span>
                                  Интенсивность:{' '}
                                  <strong className="text-slate-300">
                                    {session.intensity === 'vigorous'
                                      ? 'Высокая'
                                      : session.intensity === 'moderate'
                                      ? 'Средняя'
                                      : 'Низкая (ходьба)'}
                                  </strong>
                                </span>
                                {session.steps ? (
                                  <>
                                    <span>•</span>
                                    <span>{session.steps.toLocaleString()} шагов</span>
                                  </>
                                ) : null}
                                <span>•</span>
                                <span className="text-emerald-400 font-bold">
                                  Ожидаемый спад СК: ~-{totalEstimatedDrop} ммоль/л
                                </span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteActivity(session.id)}
                            title={session.isLiveSensor ? 'Отключить датчики' : 'Удалить запись активности'}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Clinical Exercise Hypo Warning */}
              <div
                className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs leading-relaxed ${
                  isLight
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : 'bg-amber-950/30 text-amber-300 border-amber-500/30'
                }`}
              >
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold mb-0.5">Клиническое правило безопасности при нагрузках</div>
                  <div>
                    Физическая активность может вызывать отсроченную постнагрузочную гипогликемию через 2–6 часов после окончания тренировки. Всегда имейте при себе быстрые углеводы (сок, декстрозу). Если сахар перед активностью ниже 5.0 ммоль/л, примите 1–2 ХЕ до начала нагрузки.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Medical Disclaimer */}
          <div
            className={`p-3 rounded-xl border flex items-start gap-2 text-[11px] leading-relaxed ${
              isLight
                ? 'bg-amber-50/70 text-amber-950 border-amber-200'
                : 'bg-amber-950/20 text-amber-200/90 border-amber-500/30'
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              {isEn
                ? 'Note: This predictive curve is a clinical mathematical simulation based on pharmacokinetics, ISF, and CR. Actual blood glucose may vary with physical activity, stress, and gastroparesis.'
                : 'Внимание: Данный график представляет собой математическую клиническую модель на основе фармакокинетики, ФЧИ и УК. Реальный сахар в крови может варьироваться под влиянием физической активности, стресса и индивидуального темпа усвоения пищи. Обязательно проверяйте фактический уровень глюкометром.'}
            </span>
          </div>
        </div>

        {/* Modal Footer (Hidden on mobile to maximize viewport area; close button X in header is sufficient) */}
        <div
          className={`hidden sm:flex px-4 sm:px-6 py-3 border-t items-center justify-between gap-3 shrink-0 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">{isEn ? 'Current Bolus:' : 'Текущий болюс:'}</span>
            <span className="font-extrabold text-teal-600 dark:text-teal-400">{bolusBrand || 'НовоРапид'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              isLight
                ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
                : 'bg-teal-500 hover:bg-teal-400 text-slate-950 font-black shadow-md'
            }`}
          >
            {isEn ? 'Close' : 'Закрыть'}
          </button>
        </div>

        {/* ========================================================================= */}
        {/* AI FORECAST CALIBRATION MODAL (Strictly adheres to DIABAAI Consent Rules) */}
        {/* ========================================================================= */}
        {isAICalibrationModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in">
            <div
              className={`w-full max-w-lg rounded-3xl border shadow-2xl flex flex-col max-h-[92vh] overflow-hidden ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-800 text-white'
              }`}
            >
              {/* Header */}
              <div
                className={`p-4 sm:p-5 border-b flex items-center justify-between shrink-0 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-teal-500 to-sky-400 text-slate-950 flex items-center justify-center shadow-md font-bold">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm sm:text-base leading-tight">
                      {isEn ? 'AI Forecast Calibration' : 'ИИ-Калибровка модели прогноза'}
                    </h3>
                    <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isEn
                        ? 'Pharmacokinetic & accuracy audit from actual diary data'
                        : 'Анализ фармакокинетики и точности по вашему личному дневнику'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAICalibrationModalOpen(false)}
                  className={`p-1.5 rounded-lg transition cursor-pointer ${
                    isLight ? 'hover:bg-slate-200 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
                  }`}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
                {isAnalyzingCalibration && (
                  <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400 animate-spin">
                      <RefreshCw className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="font-bold text-sm">
                        {isEn ? 'AI is auditing predictive accuracy...' : 'ИИ сопоставляет прогноз с фактами...'}
                      </div>
                      <div className={`text-[11px] mt-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {isEn
                          ? `Processing ${dayGlucoseReadings.length} readings, ${dayFoodLogs.length} meals, and ${dayBolusLogs.length} boluses for today`
                          : `Обработка ${dayGlucoseReadings.length} замеров сахара, ${dayFoodLogs.length} приемов пищи и ${dayBolusLogs.length} уколов за сутки`}
                      </div>
                    </div>
                  </div>
                )}

                {calibrationError && !isAnalyzingCalibration && (
                  <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 space-y-2">
                    <div className="flex items-center gap-2 font-bold">
                      <AlertTriangle className="w-4 h-4 text-rose-400" />
                      <span>{isEn ? 'Analysis Error' : 'Ошибка анализа'}</span>
                    </div>
                    <div className="text-[11px]">{calibrationError}</div>
                    <button
                      type="button"
                      onClick={runAICalibrationAnalysis}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold text-xs cursor-pointer hover:bg-rose-500 transition"
                    >
                      {isEn ? 'Retry Audit' : 'Повторить анализ'}
                    </button>
                  </div>
                )}

                {!isAnalyzingCalibration && calibrationResult && (
                  <>
                    {/* Quality & Summary Card */}
                    <div
                      className={`p-3.5 rounded-2xl border ${
                        calibrationResult.fitQuality === 'optimal'
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : calibrationResult.fitQuality === 'needs_calibration'
                          ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-extrabold uppercase tracking-wide text-[10px] flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5" />
                          {calibrationResult.fitQuality === 'optimal'
                            ? (isEn ? 'High Predictive Accuracy' : 'Высокая точность модели')
                            : calibrationResult.fitQuality === 'needs_calibration'
                            ? (isEn ? 'Tuning Recommended' : 'Рекомендуется калибровка')
                            : (isEn ? 'Limited Diary Data' : 'Мало данных за сутки')}
                        </span>
                        {calibrationResult.recommendations?.confidence && (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-slate-900/60 border border-slate-700 text-slate-300">
                            {isEn ? 'Confidence:' : 'Точность:'} {calibrationResult.recommendations.confidence}%
                          </span>
                        )}
                      </div>
                      <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                        {calibrationResult.analysisSummary}
                      </p>
                    </div>

                    {/* Discrepancies if any */}
                    {calibrationResult.discrepancies && calibrationResult.discrepancies.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                          {isEn ? 'Clinical Observations:' : 'Клинические наблюдения:'}
                        </div>
                        <div className="space-y-1">
                          {calibrationResult.discrepancies.map((disc: string, idx: number) => (
                            <div
                              key={`disc-${idx}`}
                              className={`p-2 rounded-xl text-[11px] flex items-start gap-2 border ${
                                isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-950/50 border-slate-800 text-slate-300'
                              }`}
                            >
                              <Info className="w-3.5 h-3.5 text-teal-400 shrink-0 mt-0.5" />
                              <span>{disc}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* PREVIEW BEFORE APPLY: Checkbox Table */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">
                          {isEn ? 'Proposed Adjustments (select to apply):' : 'Предлагаемые корректировки (выберите нужные):'}
                        </span>
                        <span className="text-[10px] text-teal-400 font-mono font-bold">
                          ПРЕДПРОСМОТР
                        </span>
                      </div>

                      <div className="space-y-3">
                        {/* 1. UK (Carb Ratio) With Basal Accounting */}
                        {typeof calibrationResult.recommendations.suggestedUK === 'number' && (() => {
                          const rec = calibrationResult.recommendations;
                          const ukWithBasal = typeof rec.suggestedUKWithBasal === 'number' ? rec.suggestedUKWithBasal : rec.suggestedUK;
                          const ukRaw = typeof rec.rawUKWithoutBasal === 'number' ? rec.rawUKWithoutBasal : rec.suggestedUK;
                          const delta = typeof rec.basalImpactDelta === 'number'
                            ? rec.basalImpactDelta
                            : (typeof ukWithBasal === 'number' && typeof ukRaw === 'number' ? Number((ukWithBasal - ukRaw).toFixed(1)) : 0);
                          const chosenDisplayUK = applyUKWithBasal ? ukWithBasal : ukRaw;
                          const bBrand = rec.basalDetails?.brand || basalBrand || profile?.basalInsulinName || (isEn ? 'Basal' : 'Базал');
                          const bUnits = rec.basalDetails?.dailyUnits || effectiveDailyBasalUnits || 18;
                          const bHourly = rec.basalDetails?.hourlyRate || Number((bUnits / 24).toFixed(2));
                          const bWinHours = rec.basalDetails?.mealAbsorptionWindowHours || 3.5;
                          const bMealUnits = rec.basalDetails?.basalUnitsDuringMeal || Number((bHourly * bWinHours).toFixed(1));
                          const bImpactMmol = rec.basalDetails?.basalGlycemicImpactMmol || Number((bMealUnits * activeISF * 0.22).toFixed(1));

                          return (
                            <div
                              className={`p-3.5 sm:p-4 rounded-2xl border transition ${
                                selectedCalibrationFields.uk
                                  ? 'bg-teal-500/10 border-teal-500/60 ring-1 ring-teal-500/30'
                                  : isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                              }`}
                            >
                              {/* Header row with checkbox and main values */}
                              <div className="flex items-start gap-3">
                                <input
                                  type="checkbox"
                                  id="calib-uk-toggle"
                                  checked={selectedCalibrationFields.uk}
                                  onChange={(e) =>
                                    setSelectedCalibrationFields((prev) => ({ ...prev, uk: e.target.checked }))
                                  }
                                  className="mt-1 rounded accent-teal-500 w-4 h-4 cursor-pointer"
                                />
                                <div className="flex-1 min-w-0">
                                  <label htmlFor="calib-uk-toggle" className="cursor-pointer block">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex items-center gap-2">
                                        <span className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white">
                                          {isEn
                                            ? 'Carbohydrate Ratio with Basal Accounting (ICR / UK)'
                                            : 'Углеводный коэффициент (УК) с учётом базального инсулина'}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 text-[10px] font-mono font-bold border border-teal-500/40">
                                          {isEn ? 'BASAL-AWARE' : 'БАЗАЛ УЧТЁН'}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5 font-mono text-xs sm:text-sm">
                                        <span className="line-through text-slate-400">
                                          {applyUKWithBasal ? resolvedBasalUK : resolvedBaseUK}
                                        </span>
                                        <ArrowRight className="w-3.5 h-3.5 text-teal-400" />
                                        <span className="font-black text-teal-400 bg-teal-950/60 px-2 py-0.5 rounded-lg border border-teal-500/40">
                                          {chosenDisplayUK} {isEn ? 'U/XE' : 'ед/ХЕ'}
                                        </span>
                                      </div>
                                    </div>
                                    <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                                      {isEn
                                        ? 'Basal insulin continuously utilizes glucose during meal digestion (~3.5h), directly shifting the true meal bolus requirement.'
                                        : 'Базальный инсулин непрерывно утилизирует глюкозу во время усвоения пищи (~3.5 ч), поэтому калибровка согласует цифру УК с базовым профилем и работой базы.'}
                                    </p>
                                  </label>

                                  {/* Sub-Selector: With Basal vs Raw without Basal */}
                                  {selectedCalibrationFields.uk && (
                                    <div className="mt-3 space-y-2.5">
                                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                        {isEn ? 'Select ICR calculation mode:' : 'Выберите режим расчёта УК:'}
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {/* Option A: With Basal (Recommended) */}
                                        <button
                                          type="button"
                                          onClick={() => setApplyUKWithBasal(true)}
                                          className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                                            applyUKWithBasal
                                              ? 'bg-teal-500/20 border-teal-500 text-teal-200 ring-1 ring-teal-400/50'
                                              : isLight
                                              ? 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
                                              : 'bg-slate-900 border-slate-800 hover:bg-slate-800/80 text-slate-300'
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-1 mb-1">
                                            <span className="font-bold text-[11px] flex items-center gap-1.5">
                                              <Syringe className="w-3 h-3 text-teal-400" />
                                              {isEn ? 'With Basal Accounting' : 'С учётом базального инсулина'}
                                            </span>
                                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 font-bold">
                                              {isEn ? 'Recommended' : 'Рекомендуется'}
                                            </span>
                                          </div>
                                          <div className="text-base font-black font-mono text-teal-300">
                                            {ukWithBasal} {isEn ? 'U/XE' : 'ед/ХЕ'}
                                          </div>
                                          <div className="text-[10px] text-teal-400/90 font-mono mt-0.5 font-medium">
                                            {isEn ? `Food tab with basal: ${resolvedBasalUK} U/BU` : `Во вкладке «Еда» по фону: ${resolvedBasalUK} ед/ХЕ`}
                                          </div>
                                          <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                                            {isEn
                                              ? 'Reflects true prandial need assisted by continuous basal background'
                                              : 'Отражает реальную потребность в болюсе за вычетом сопутствующей утилизации базой'}
                                          </div>
                                        </button>

                                        {/* Option B: Raw without Basal */}
                                        <button
                                          type="button"
                                          onClick={() => setApplyUKWithBasal(false)}
                                          className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                                            !applyUKWithBasal
                                              ? 'bg-amber-500/20 border-amber-500 text-amber-200 ring-1 ring-amber-400/50'
                                              : isLight
                                              ? 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
                                              : 'bg-slate-900 border-slate-800 hover:bg-slate-800/80 text-slate-300'
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-1 mb-1">
                                            <span className="font-bold text-[11px] flex items-center gap-1.5">
                                              <Layers className="w-3 h-3 text-amber-400" />
                                              {isEn ? 'Raw (Without Basal)' : 'Без учёта базы (из профиля)'}
                                            </span>
                                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                                              {isEn ? 'From profile' : 'Из профиля'}
                                            </span>
                                          </div>
                                          <div className="text-base font-black font-mono text-amber-300">
                                            {ukRaw} {isEn ? 'U/XE' : 'ед/ХЕ'}
                                          </div>
                                          <div className="text-[10px] text-amber-400/90 font-mono mt-0.5 font-medium">
                                            {isEn ? `Profile settings: ${resolvedBaseUK} U/BU` : `В настройках профиля: ${resolvedBaseUK} ед/ХЕ`}
                                          </div>
                                          <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                                            {isEn
                                              ? 'Calculates ratio solely from meal carbs and bolus, ignoring basal drift'
                                              : 'Базовый чистый УК из настроек профиля пациента без скидки на базал'}
                                          </div>
                                        </button>
                                      </div>

                                      {/* Basal Therapy Influence Metrics */}
                                      <div
                                        className={`p-2.5 rounded-xl border text-[11px] space-y-1.5 ${
                                          isLight ? 'bg-slate-100/70 border-slate-200' : 'bg-slate-900/80 border-slate-800/80'
                                        }`}
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-400 uppercase font-mono">
                                          <span>{isEn ? 'Basal Background Metrics:' : 'Показатели базального фона:'}</span>
                                          <span className="text-teal-400 font-bold">
                                            {isEn ? 'ICR Delta:' : 'Дельта УК:'} {delta > 0 ? `+${delta}` : `${delta}`} {isEn ? 'U/XE' : 'ед/ХЕ'}
                                          </span>
                                        </div>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px]">
                                          <div className="p-1.5 rounded-lg bg-slate-950/40 border border-slate-800">
                                            <div className="text-[9.5px] text-slate-400">{isEn ? 'Basal Brand' : 'Препарат'}</div>
                                            <div className="font-bold text-slate-200 truncate">{bBrand}</div>
                                          </div>
                                          <div className="p-1.5 rounded-lg bg-slate-950/40 border border-slate-800">
                                            <div className="text-[9.5px] text-slate-400">{isEn ? 'Daily Dose' : 'Суточная база'}</div>
                                            <div className="font-bold text-slate-200">{bUnits} {isEn ? 'U' : 'ЕД'} (~{bHourly} {isEn ? 'U/h' : 'ЕД/ч'})</div>
                                          </div>
                                          <div className="p-1.5 rounded-lg bg-slate-950/40 border border-slate-800">
                                            <div className="text-[9.5px] text-slate-400">{isEn ? 'Meal Window' : 'Окно еды (~3.5ч)'}</div>
                                            <div className="font-bold text-teal-300">~{bMealUnits} {isEn ? 'U active' : 'ЕД фона'}</div>
                                          </div>
                                          <div className="p-1.5 rounded-lg bg-slate-950/40 border border-slate-800">
                                            <div className="text-[9.5px] text-slate-400">{isEn ? 'BG Lowering Impact' : 'Вклад в СК'}</div>
                                            <div className="font-bold text-emerald-300">~ -{bImpactMmol} {isEn ? 'mmol/L' : 'ммоль/л'}</div>
                                          </div>
                                        </div>

                                        {/* Clinical Explanation */}
                                        <div className="text-[11px] text-slate-300 pt-1 border-t border-slate-800/60 leading-relaxed">
                                          {isEn
                                            ? (rec.basalDetails?.explanationEn || rec.ukReason || 'Basal background clears glucose alongside the prandial bolus, safely lowering the required ICR.')
                                            : (rec.basalDetails?.explanationRu || rec.ukReason || 'Базальный фон непрерывно утилизирует глюкозу, поэтому реальный требуемый УК скорректирован.')}
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {/* 2. ISF (Sensitivity Factor) */}
                        {typeof calibrationResult.recommendations.suggestedISF === 'number' && (
                          <label
                            className={`p-3 rounded-2xl border flex items-start gap-3 cursor-pointer transition ${
                              selectedCalibrationFields.isf
                                ? 'bg-teal-500/15 border-teal-500/60 ring-1 ring-teal-500/30'
                                : isLight ? 'bg-slate-50 border-slate-200 hover:bg-slate-100' : 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedCalibrationFields.isf}
                              onChange={(e) =>
                                setSelectedCalibrationFields((prev) => ({ ...prev, isf: e.target.checked }))
                              }
                              className="mt-0.5 rounded accent-teal-500 w-4 h-4 cursor-pointer"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-xs text-slate-900 dark:text-white">
                                  {isEn ? 'Insulin Sensitivity Factor (ISF / ФЧИ)' : 'Фактор чувствительности (ФЧИ / ISF)'}
                                </span>
                                <div className="flex items-center gap-1.5 font-mono text-xs">
                                  <span className="line-through text-slate-400">{activeISF}</span>
                                  <ArrowRight className="w-3 h-3 text-teal-400" />
                                  <span className="font-extrabold text-teal-400">
                                    {calibrationResult.recommendations.suggestedISF} {isEn ? 'mmol/L' : 'ммоль/л'}
                                  </span>
                                </div>
                              </div>
                              {calibrationResult.recommendations.isfReason && (
                                <p className="text-[11px] text-slate-400 mt-1">
                                  {calibrationResult.recommendations.isfReason}
                                </p>
                              )}
                            </div>
                          </label>
                        )}

                        {/* 3. Target Glucose */}
                        {typeof calibrationResult.recommendations.suggestedTargetGlucose === 'number' && (
                          <label
                            className={`p-3 rounded-2xl border flex items-start gap-3 cursor-pointer transition ${
                              selectedCalibrationFields.target
                                ? 'bg-teal-500/15 border-teal-500/60 ring-1 ring-teal-500/30'
                                : isLight ? 'bg-slate-50 border-slate-200 hover:bg-slate-100' : 'bg-slate-950/60 border-slate-800 hover:bg-slate-800/40'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedCalibrationFields.target}
                              onChange={(e) =>
                                setSelectedCalibrationFields((prev) => ({ ...prev, target: e.target.checked }))
                              }
                              className="mt-0.5 rounded accent-teal-500 w-4 h-4 cursor-pointer"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-xs text-slate-900 dark:text-white">
                                  {isEn ? 'Target Glucose Level' : 'Целевой уровень сахара'}
                                </span>
                                <div className="flex items-center gap-1.5 font-mono text-xs">
                                  <span className="line-through text-slate-400">{activeTarget}</span>
                                  <ArrowRight className="w-3 h-3 text-teal-400" />
                                  <span className="font-extrabold text-teal-400">
                                    {calibrationResult.recommendations.suggestedTargetGlucose} {isEn ? 'mmol/L' : 'ммоль/л'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </label>
                        )}
                      </div>
                    </div>

                    {/* Disclaimer */}
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] flex items-start gap-2 leading-relaxed">
                      <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>{calibrationResult.clinicalDisclaimer}</span>
                    </div>
                  </>
                )}
              </div>

              {/* Footer Actions */}
              <div
                className={`p-4 border-t flex flex-wrap items-center justify-between gap-2 shrink-0 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setIsAICalibrationModalOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                    isLight
                      ? 'border-slate-300 text-slate-700 hover:bg-slate-200'
                      : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {isEn ? 'Cancel' : 'Отмена'}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={runAICalibrationAnalysis}
                    disabled={isAnalyzingCalibration}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border ${
                      isLight
                        ? 'border-slate-300 hover:bg-slate-100 text-slate-700'
                        : 'border-slate-700 hover:bg-slate-800 text-slate-300'
                    }`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzingCalibration ? 'animate-spin' : ''}`} />
                    <span>{isEn ? 'Re-audit' : 'Пересчитать'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleApplyCalibration}
                    disabled={
                      isAnalyzingCalibration ||
                      !calibrationResult ||
                      (!selectedCalibrationFields.uk &&
                        !selectedCalibrationFields.isf &&
                        !selectedCalibrationFields.target &&
                        !selectedCalibrationFields.carbSpeed)
                    }
                    className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer shadow-md ${
                      isAnalyzingCalibration ||
                      !calibrationResult ||
                      (!selectedCalibrationFields.uk &&
                        !selectedCalibrationFields.isf &&
                        !selectedCalibrationFields.target &&
                        !selectedCalibrationFields.carbSpeed)
                        ? 'opacity-50 cursor-not-allowed bg-slate-700 text-slate-400'
                        : 'bg-teal-500 hover:bg-teal-400 text-slate-950'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>{isEn ? 'Apply Selected' : 'Применить выбранные калибровки'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {/* ========================================================================= */}
        {/* GOOGLE FIT CONNECTION & SYNCHRONIZATION MODAL                             */}
        {/* ========================================================================= */}
        {isGoogleFitModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in overflow-y-auto">
            <div
              className={`w-full max-w-lg rounded-3xl border shadow-2xl flex flex-col overflow-hidden my-auto ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-800 text-white'
              }`}
            >
              {/* Header */}
              <div
                className={`p-4 sm:p-5 border-b flex items-center justify-between shrink-0 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-400 to-sky-400 text-slate-950 flex items-center justify-center shadow-md font-bold shrink-0">
                    <HeartPulse className="w-6 h-6 stroke-[2.3]" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm sm:text-base leading-tight">
                      {googleFitConnected ? 'Синхронизация с Google Fit' : 'Подключение и синхронизация Google Fit'}
                    </h3>
                    <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      Google Fitness API / Данные активности за сегодня
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsGoogleFitModalOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer text-slate-400 hover:text-slate-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 sm:p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
                {/* Google Account Status Badge */}
                <div
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-white p-1 flex items-center justify-center shadow-xs border border-slate-200 shrink-0">
                      <svg viewBox="0 0 24 24" className="w-4 h-4">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 dark:text-slate-200 truncate text-[11px]">
                        {profile?.email || 'Google Fit Аккаунт'}
                      </div>
                      <div className="text-[10px] text-emerald-500 dark:text-emerald-400 font-semibold flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        <span>Синхронизация активна</span>
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                    READY
                  </span>
                </div>

                {/* Quick Presets */}
                <div>
                  <div className="text-[11px] font-bold text-slate-400 mb-1.5 flex items-center justify-between">
                    <span>Быстрые шаблоны из Google Fit:</span>
                    <span className="text-[10px] text-slate-500">нажмите для автозаполнения</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSyncStepsInput(3000);
                        setSyncMinutesInput(30);
                        setSyncCaloriesInput(140);
                      }}
                      className={`p-2 rounded-xl text-left border transition cursor-pointer ${
                        syncStepsInput === 3000
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : isLight ? 'bg-slate-50 border-slate-200 hover:bg-slate-100' : 'bg-slate-800/60 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <div className="font-bold text-[11px]">3 000 шагов</div>
                      <div className="text-[10px] opacity-75 font-mono">30 мин • 140 ккал</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSyncStepsInput(6000);
                        setSyncMinutesInput(45);
                        setSyncCaloriesInput(280);
                      }}
                      className={`p-2 rounded-xl text-left border transition cursor-pointer ${
                        syncStepsInput === 6000
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : isLight ? 'bg-slate-50 border-slate-200 hover:bg-slate-100' : 'bg-slate-800/60 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <div className="font-bold text-[11px]">6 000 шагов</div>
                      <div className="text-[10px] opacity-75 font-mono">45 мин • 280 ккал</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSyncStepsInput(10000);
                        setSyncMinutesInput(80);
                        setSyncCaloriesInput(450);
                      }}
                      className={`p-2 rounded-xl text-left border transition cursor-pointer ${
                        syncStepsInput === 10000
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : isLight ? 'bg-slate-50 border-slate-200 hover:bg-slate-100' : 'bg-slate-800/60 border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <div className="font-bold text-[11px]">10 000 шагов</div>
                      <div className="text-[10px] opacity-75 font-mono">80 мин • 450 ккал</div>
                    </button>
                  </div>
                </div>

                {/* Numeric Metrics Inputs */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'}`}>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 flex items-center gap-1">
                      <Footprints className="w-3 h-3 text-emerald-400" />
                      <span>Шаги за день</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={syncStepsInput}
                      onChange={(e) => setSyncStepsInput(Math.max(0, parseInt(e.target.value || '0', 10)))}
                      className="w-full px-2 py-1.5 rounded-lg border bg-slate-900 border-slate-700 text-emerald-400 font-mono font-bold text-sm focus:outline-none focus:border-emerald-400"
                    />
                  </div>

                  <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'}`}>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-sky-400" />
                      <span>Активность (мин)</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="5"
                      value={syncMinutesInput}
                      onChange={(e) => setSyncMinutesInput(Math.max(0, parseInt(e.target.value || '0', 10)))}
                      className="w-full px-2 py-1.5 rounded-lg border bg-slate-900 border-slate-700 text-sky-400 font-mono font-bold text-sm focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'}`}>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1 flex items-center gap-1">
                      <Flame className="w-3 h-3 text-amber-500" />
                      <span>Калории (ккал)</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="10"
                      value={syncCaloriesInput}
                      onChange={(e) => setSyncCaloriesInput(Math.max(0, parseInt(e.target.value || '0', 10)))}
                      className="w-full px-2 py-1.5 rounded-lg border bg-slate-900 border-slate-700 text-amber-400 font-mono font-bold text-sm focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {/* Activity Placement on Day Timeline (Strictly by Date & Time) */}
                <div className={`p-3 rounded-2xl border space-y-2.5 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'}`}>
                  <div className="font-bold text-[11px] text-slate-300 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-teal-400" />
                    <span>Настройка физической нагрузки и привязка к дате и времени:</span>
                  </div>

                  {/* Выбор даты: Вчера / Сегодня / Календарь + Пресеты времени */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSyncDateIsoInput(yesterdayDateIso)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                        syncDateIsoInput === yesterdayDateIso
                          ? 'bg-indigo-500 text-white border-indigo-400 font-black'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      Вчера ({yesterdayDateIso})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSyncDateIsoInput(todayDateIso)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                        syncDateIsoInput === todayDateIso
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}
                    >
                      Сегодня ({todayDateIso})
                    </button>
                    <input
                      type="date"
                      value={syncDateIsoInput}
                      max={todayDateIso}
                      onChange={(e) => {
                        if (e.target.value) setSyncDateIsoInput(e.target.value);
                      }}
                      className="px-2 py-1 rounded-lg border bg-slate-900 border-slate-700 text-white font-mono text-[10.5px] font-bold"
                    />
                  </div>

                  {/* Быстрые кнопки времени: 12:00, 15:00, 16:00, 18:00 */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-slate-400 font-bold">Быстрое время:</span>
                    {['12:00', '15:00', '16:00', '18:00'].map((tm) => (
                      <button
                        key={tm}
                        type="button"
                        onClick={() => setSyncTimeInput(tm)}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer ${
                          syncTimeInput === tm
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                        }`}
                      >
                        {tm}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Время начала</label>
                      <input
                        type="time"
                        value={syncTimeInput}
                        onChange={(e) => setSyncTimeInput(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border bg-slate-900 border-slate-700 text-white font-mono font-bold text-xs focus:outline-none focus:border-teal-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Вид физической нагрузки</label>
                      <select
                        value={syncActivityType}
                        onChange={(e) => setSyncActivityType(e.target.value as any)}
                        className="w-full px-2 py-1.5 rounded-lg border bg-slate-900 border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-teal-400 cursor-pointer"
                      >
                        <option value="walking">🚶 Ходьба</option>
                        <option value="cycling">🚴 Велосипед</option>
                        <option value="running">🏃 Бег</option>
                        <option value="swimming">🏊 Плавание</option>
                        <option value="strength">🏋️ Силовая тренировка</option>
                        <option value="other">🤸 Другая нагрузка (Йога, Кардио, Игры)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 mb-1">Интенсивность</label>
                      <select
                        value={syncIntensity}
                        onChange={(e) => setSyncIntensity(e.target.value as any)}
                        className="w-full px-2 py-1.5 rounded-lg border bg-slate-900 border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-teal-400 cursor-pointer"
                      >
                        <option value="light">Низкая</option>
                        <option value="moderate">Средняя</option>
                        <option value="vigorous">Высокая</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Уточнение вида нагрузки (необязательно, например: Плавание в бассейне, Теннис, Тренажёрный зал)
                    </label>
                    <input
                      type="text"
                      value={syncCustomActivityName}
                      onChange={(e) => setSyncCustomActivityName(e.target.value)}
                      placeholder="Например: Силовая тренировка, Плавание, Йога, Скандинавская ходьба"
                      className="w-full px-2.5 py-1.5 rounded-lg border bg-slate-900 border-slate-700 text-white text-xs font-semibold focus:outline-none focus:border-teal-400"
                    />
                  </div>

                  {/* Checkbox for Sport Section Bridge */}
                  <label className="flex items-center gap-2 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncImportSports}
                      onChange={(e) => setSyncImportSports(e.target.checked)}
                      className="rounded accent-teal-500 w-3.5 h-3.5 cursor-pointer"
                    />
                    <span className="text-[11px] text-slate-300">
                      Импортировать тренировки из раздела «Спорт / Калории» приложения
                    </span>
                  </label>
                </div>

                {/* Graph Effect Notice */}
                <div
                  className={`p-3 rounded-2xl border flex items-start gap-2 text-[11px] leading-relaxed ${
                    isLight ? 'bg-emerald-50 text-emerald-950 border-emerald-200' : 'bg-emerald-950/30 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  <TrendingDown className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block mb-0.5">Жёсткая привязка к дате и времени на графике:</strong>
                    Внесённая нагрузка Google Fit отображается в виде кривой строго в выбранную дату (Вчера или Сегодня) и выбранное время (например, 12:00, 15:00, 16:00, 18:00).
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div
                className={`p-4 border-t flex items-center justify-between gap-2 shrink-0 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setIsGoogleFitModalOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                    isLight ? 'border-slate-300 text-slate-700 hover:bg-slate-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={handleExecuteGoogleFitSync}
                  disabled={isSyncingGoogleFit}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md active:scale-95"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGoogleFit ? 'animate-spin' : ''}`} />
                  <span>{isSyncingGoogleFit ? 'Сохранение...' : 'Добавить в Google Fit и на график'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MANUAL ADD ACTIVITY MODAL                                                */}
        {/* ========================================================================= */}
        {isAddActivityModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in">
            <div
              className={`w-full max-w-md rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
                isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-800 text-white'
              }`}
            >
              <div
                className={`p-4 border-b flex items-center justify-between shrink-0 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Dumbbell className="w-5 h-5 text-emerald-400" />
                  <h3 className="font-bold text-sm sm:text-base">Добавить активность вручную</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddActivityModalOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-3.5 text-xs">
                {/* Name */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">Название активности</label>
                  <input
                    type="text"
                    value={newActivityName}
                    onChange={(e) => setNewActivityName(e.target.value)}
                    placeholder="Например: Прогулка в парке, Бег, Плавание"
                    className="w-full px-3 py-2 rounded-xl border bg-slate-800/80 border-slate-700 text-white focus:outline-none focus:border-emerald-400 font-semibold"
                  />
                </div>

                {/* Date Selection (Yesterday / Today / Date Input) */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">Дата активности</label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setNewActivityDateIso(yesterdayDateIso)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        newActivityDateIso === yesterdayDateIso
                          ? 'bg-indigo-500 text-white border-indigo-400 font-black'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      Вчера
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewActivityDateIso(todayDateIso)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        newActivityDateIso === todayDateIso
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      Сегодня
                    </button>
                    <input
                      type="date"
                      value={newActivityDateIso}
                      max={todayDateIso}
                      onChange={(e) => {
                        if (e.target.value) setNewActivityDateIso(e.target.value);
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-xl border bg-slate-800/80 border-slate-700 text-white font-mono text-xs font-bold"
                    />
                  </div>
                </div>

                {/* Type & Start Time */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">Тип нагрузки</label>
                    <select
                      value={newActivityType}
                      onChange={(e) => setNewActivityType(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-xl border bg-slate-800/80 border-slate-700 text-white focus:outline-none focus:border-emerald-400 font-semibold cursor-pointer"
                    >
                      <option value="walking">Ходьба</option>
                      <option value="running">Бег</option>
                      <option value="cycling">Велосипед</option>
                      <option value="swimming">Плавание</option>
                      <option value="strength">Силовая</option>
                      <option value="other">Другое</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">Время начала</label>
                    <input
                      type="time"
                      value={newActivityTime}
                      onChange={(e) => setNewActivityTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border bg-slate-800/80 border-slate-700 text-white focus:outline-none focus:border-emerald-400 font-mono font-bold"
                    />
                  </div>
                </div>

                {/* Duration */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-400">Длительность</label>
                    <span className="font-mono font-bold text-emerald-400">{newActivityDuration} минут</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[15, 30, 45, 60, 90].map((dur) => (
                      <button
                        key={`dur-${dur}`}
                        type="button"
                        onClick={() => setNewActivityDuration(dur)}
                        className={`flex-1 py-1.5 rounded-xl font-bold text-xs transition cursor-pointer ${
                          newActivityDuration === dur
                            ? 'bg-emerald-500 text-slate-950 font-black'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                        }`}
                      >
                        {dur}м
                      </button>
                    ))}
                  </div>
                </div>

                {/* Intensity */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1.5">Интенсивность</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { key: 'light', label: 'Легкая', sub: 'ходьба' },
                      { key: 'moderate', label: 'Средняя', sub: 'бег, велик' },
                      { key: 'vigorous', label: 'Высокая', sub: 'кроссфит' },
                    ].map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setNewActivityIntensity(item.key as any)}
                        className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                          newActivityIntensity === item.key
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500 ring-1 ring-emerald-400'
                            : 'bg-slate-800/60 hover:bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        <div className="font-bold text-xs">{item.label}</div>
                        <div className="text-[9.5px] opacity-75">{item.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Impact Preview */}
                <div className={`p-3 rounded-xl border ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950/80 border-slate-800'}`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Ориентировочное снижение СК:</span>
                    <span className="font-mono font-black text-emerald-400">
                      ~-{(newActivityDuration * (newActivityIntensity === 'vigorous' ? 0.065 : newActivityIntensity === 'moderate' ? 0.04 : 0.022) * 1.25).toFixed(1)} ммоль/л
                    </span>
                  </div>
                </div>
              </div>

              <div
                className={`p-4 border-t flex items-center justify-between gap-2 shrink-0 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setIsAddActivityModalOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                    isLight ? 'border-slate-300 text-slate-700 hover:bg-slate-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={handleSaveManualActivity}
                  className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>Сохранить активность</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Floating Action Button (FAB) in the bottom part of the screen for recording Glucose, Bolus, and Food */}
      <button
        id="forecast-fab-add-entry"
        type="button"
        onClick={() => {
          try {
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
              navigator.vibrate([20, 30, 20]);
            }
          } catch {}
          if (onOpenAddModal) {
            onOpenAddModal();
          } else {
            setIsLocalAddEntryOpen(true);
          }
        }}
        aria-label={isEn ? 'Add glucose, bolus, or food entry' : 'Добавить запись сахара, болюса или пищи'}
        title={isEn ? 'Add glucose, bolus, or food entry' : 'Записать сахар, болюс или пищу'}
        className="group !fixed bottom-5 left-0 right-0 mx-auto !z-[10010] w-14 h-14 rounded-full bg-gradient-to-tr from-emerald-500 via-teal-500 to-teal-400 text-slate-950 flex items-center justify-center shadow-2xl shadow-teal-500/40 border-2 border-white/40 dark:border-teal-300/40 cursor-pointer focus:outline-none focus:ring-4 focus:ring-teal-400/40 select-none animate-fab-pulse"
      >
        <Plus className="w-7 h-7 stroke-[2.75] transition-transform duration-300 group-hover:rotate-90 group-active:rotate-180" />
      </button>

      {/* Local AddEntryModal fallback when onOpenAddModal is not provided */}
      {isLocalAddEntryOpen && !onOpenAddModal && profile && (
        <AddEntryModal
          isOpen={isLocalAddEntryOpen}
          onClose={() => setIsLocalAddEntryOpen(false)}
          onAddGlucose={(r) => {
            if (onAddGlucose) onAddGlucose(r);
          }}
          onAddFood={(f) => {
            if (onAddFood) onAddFood(f);
          }}
          onAddInsulin={(i) => {
            if (onAddInsulin) onAddInsulin(i);
          }}
          profile={profile}
          insulinLogs={insulinLogs}
        />
      )}
    </div>
  );
};
