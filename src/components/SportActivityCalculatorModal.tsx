import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, 
  Flame, 
  Activity, 
  TrendingDown, 
  AlertTriangle, 
  Sparkles, 
  Clock, 
  Scale, 
  Check, 
  Copy, 
  ChevronRight,
  Bike,
  Footprints,
  Waves,
  Dumbbell,
  Home,
  Info,
  Lock,
  Crown,
  Sparkle,
  Compass
} from 'lucide-react';
import { UserProfile, UserSubscription, PlanConfig, GlucoseReading } from '../types';
import { 
  DIABETES_ACTIVITIES_BASE, 
  ActivityItem, 
  calculateActivityDrop, 
  formatActivityResponse 
} from '../data/activitiesData';
import { useTranslation } from '../i18n/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { isFeatureEnabledInUserPlan, checkIsAdminUser } from '../data/plansData';
import { PraviloWorkoutView } from './PraviloWorkoutView';
import { SportTourGuide, SPORT_TOUR_COMPLETED_KEY } from './onboarding/SportTourGuide';

interface SportActivityCalculatorModalProps {
  isOpen?: boolean;
  isInline?: boolean;
  onClose?: () => void;
  profile: UserProfile;
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  glucoseReadings?: GlucoseReading[];
  onAddGlucoseReading?: (reading: Omit<GlucoseReading, 'id'>) => void;
  onOpenSubscriptionModal?: () => void;
  onAskAI?: (prompt: string) => void;
  onLogActivity?: ((
    activity: ActivityItem,
    duration: number,
    burnedCalories: number,
    xe: number,
    drop: number
  ) => void) | ((activityData: {
    type: string;
    durationMinutes: number;
    calories: number;
    notes: string;
  }) => void);
}

export const SportActivityCalculatorModal: React.FC<SportActivityCalculatorModalProps> = ({
  isOpen = false,
  isInline = false,
  onClose,
  profile,
  subscription,
  plansConfig,
  glucoseReadings = [],
  onAddGlucoseReading,
  onOpenSubscriptionModal,
  onAskAI,
  onLogActivity
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [activeSportMode, setActiveSportMode] = useState<'calculator' | 'pravilo'>('calculator');
  const [isSportTourOpen, setIsSportTourOpen] = useState<boolean>(false);

  const isAdmin = checkIsAdminUser(profile);
  const isUnlocked = isAdmin || isFeatureEnabledInUserPlan(subscription, plansConfig, 'sport_calculator');
  const isAISportUnlocked = isAdmin || isFeatureEnabledInUserPlan(subscription, plansConfig, [
    'ai_sport_consultant',
    'ai_chat',
    'консультации ии-ассистента по тренировкам',
    'спросить ии'
  ]);

  // Categories
  const categories = useMemo(() => {
    const cats = Array.from(new Set(DIABETES_ACTIVITIES_BASE.activities.map(a => isEn ? (a.category_en || a.category) : a.category)));
    return [isEn ? 'All' : 'Все', ...cats];
  }, [isEn]);

  const [selectedCategory, setSelectedCategory] = useState<string>(isEn ? 'All' : 'Все');
  const [selectedActivityType, setSelectedActivityType] = useState<string>('cycling_medium');
  const [weightInput, setWeightInput] = useState<string>(() => {
    const w = profile.weight || profile.weightKg || 74;
    return String(w);
  });
  const [durationInput, setDurationInput] = useState<string>('30');
  const [ukInput, setUkInput] = useState<string>(() => {
    const uk = profile.carbohydrateRatio || profile.icr || 1.2;
    return String(uk);
  });
  const [fchiInput, setFchiInput] = useState<string>(() => {
    const f = profile.sensitivityFactor || profile.isf || profile.insulinSensitivity || 1.8;
    return String(f);
  });
  const [copied, setCopied] = useState<boolean>(false);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  // Sync category when language switches
  useEffect(() => {
    setSelectedCategory(isEn ? 'All' : 'Все');
  }, [isEn]);

  // Auto-launch sport tour on first visit if not shown yet
  useEffect(() => {
    if (isOpen || isInline) {
      try {
        const completed = localStorage.getItem(SPORT_TOUR_COMPLETED_KEY);
        if (!completed) {
          const timer = setTimeout(() => {
            setIsSportTourOpen(true);
          }, 600);
          return () => clearTimeout(timer);
        }
      } catch (e) {
        console.warn('Could not check sport tour status', e);
      }
    }
  }, [isOpen, isInline]);

  if (!isInline && !isOpen) return null;

  // Find active item
  const selectedActivity = DIABETES_ACTIVITIES_BASE.activities.find(
    a => a.type === selectedActivityType
  ) || DIABETES_ACTIVITIES_BASE.activities[1];

  // Filtered activities by category
  const filteredActivities = (selectedCategory === 'Все' || selectedCategory === 'All')
    ? DIABETES_ACTIVITIES_BASE.activities
    : DIABETES_ACTIVITIES_BASE.activities.filter(a => {
        const cat = isEn ? (a.category_en || a.category) : a.category;
        return cat === selectedCategory;
      });

  // Parse numerical inputs
  const weight = Math.max(10, parseFloat(weightInput.replace(',', '.')) || 70);
  const duration = Math.max(1, parseFloat(durationInput.replace(',', '.')) || 30);
  const uk = Math.max(0.1, parseFloat(ukInput.replace(',', '.')) || 1.2);
  const fchi = Math.max(0.1, parseFloat(fchiInput.replace(',', '.')) || 1.8);

  // Exact formula calculation from calculation_rules:
  // 1. calories = MET * 3.5 * weight_kg / 200 * duration_minutes
  // 2. xe_burned = calories / 110
  // 3. glucose_drop = xe_burned * (user_fchi / user_uk)
  const calculation = calculateActivityDrop({
    met: selectedActivity.met,
    weightKg: weight,
    durationMinutes: duration,
    userUk: uk,
    userFchi: fchi
  });

  const getCategoryIcon = (category: string) => {
    const c = category.toLowerCase();
    if (c.includes('велосипед') || c.includes('cycling')) return <Bike className="w-4 h-4 text-emerald-400" />;
    if (c.includes('ходьба') || c.includes('бег') || c.includes('walking') || c.includes('running')) return <Footprints className="w-4 h-4 text-sky-400" />;
    if (c.includes('плавание') || c.includes('swimming')) return <Waves className="w-4 h-4 text-cyan-400" />;
    if (c.includes('силов') || c.includes('strength') || c.includes('gym')) return <Dumbbell className="w-4 h-4 text-amber-400" />;
    if (c.includes('домашн') || c.includes('cleaning') || c.includes('household')) return <Home className="w-4 h-4 text-purple-400" />;
    if (c.includes('йога') || c.includes('yoga')) return <span className="text-sm">🧘</span>;
    if (c.includes('правило') || c.includes('растяжка') || c.includes('stretch')) return <span className="text-sm">🪢</span>;
    return <Activity className="w-4 h-4 text-teal-400" />;
  };

  const handleCopy = () => {
    const text = formatActivityResponse(selectedActivity, weight, duration, uk, fchi, isEn);
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleSendToAI = () => {
    if (!isAISportUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    if (onAskAI) {
      const actName = isEn ? (selectedActivity.name_en || selectedActivity.name_ru) : selectedActivity.name_ru;
      const prompt = isEn
        ? `🏃 Sport & Activity: ${actName}
• Duration: ${duration} min
• Weight: ${weight} kg (MET ${selectedActivity.met})
• Personal ICR (Carb ratio): ${uk}
• ISF (Insulin sensitivity): ${fchi} mmol/L
• MET 1.0 Calculation: Burned ~${calculation.calories} kcal, ${calculation.xeBurned} BU, estimated blood glucose drop ≈ -${calculation.glucoseDrop} mmol/L.

Please analyze this workout:
1. When should I expect the peak glucose-lowering effect?
2. Do I need fast carbs (Bread Units) before, during, or after exercise?
3. How should I adjust my insulin dose?
4. What are the risks of delayed nocturnal hypoglycemia?`
        : `🏃 Спорт и активность: ${selectedActivity.name_ru}
• Длительность: ${duration} мин
• Вес: ${weight} кг (MET ${selectedActivity.met})
• Индивидуальный УК: ${uk}
• ФЧИ (чувствительность): ${fchi} ммоль/л
• Расчет MET 1.0: расход ~${calculation.calories} ккал, сожжено ${calculation.xeBurned} ХЕ, расчетное падение сахара ≈ -${calculation.glucoseDrop} ммоль/л.

Проанализируй эту тренировку:
1. Когда ожидать пик снижения глюкозы?
2. Нужны ли быстрые углеводы (ХЕ) до, во время или после тренировки?
3. Как скорректировать дозу инсулина?
4. Какие риски отсроченной ночной гипогликемии?`;
      onAskAI(prompt);
      if (!isInline && onClose) {
        onClose();
      }
    }
  };

  const handleLogToDiary = () => {
    if (!isUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    if (onLogActivity) {
      (onLogActivity as any)(selectedActivity, duration, calculation.calories, calculation.xeBurned, calculation.glucoseDrop);
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        if (onClose) onClose();
      }, 1200);
    }
  };

  const contentCard = (
    <div className={`border w-full ${isInline ? 'max-w-4xl mx-auto' : 'max-w-2xl my-auto max-h-[94vh]'} rounded-3xl overflow-hidden flex flex-col ${isLight ? 'bg-white border-slate-200 text-slate-900 shadow-2xl' : 'bg-[#0e1720] border-slate-700/80 text-slate-200 shadow-2xl'}`}>
      
      {/* Header */}
      <div className={`p-4 sm:p-5 border-b ${isLight ? 'border-slate-200 bg-slate-50/90' : 'border-slate-800 bg-[#131f2b]'} flex items-center justify-between shrink-0`}>
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-2xl border ${isLight ? 'bg-emerald-100 border-emerald-300 text-emerald-700' : 'bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border-emerald-500/40 text-emerald-400'} shadow-md`}>
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className={`text-lg sm:text-xl font-black tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                {isEn ? 'Sport & Physical Activity' : 'Спорт и физическая активность'}
              </h2>
              <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'}`}>
                MET 1.0
              </span>
              <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border flex items-center gap-1 shadow-xs ${isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'}`}>
                <Check className={`w-3 h-3 ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`} />
                {isEn ? 'FREE (Base)' : 'FREE (Базовый)'}
              </span>
            </div>
            <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              {isEn
                ? 'Calculate burned calories, Bread Units (BU), predicted blood glucose drop, and Pravilo suspension trainer'
                : 'Расчет расхода калорий, сожженных ХЕ, ожидаемого падения сахара крови и модуль ПравИло'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {/* Interactive Sport Tour Guide Button */}
          <button
            type="button"
            id="sport-tour-start-btn"
            onClick={() => {
              setActiveSportMode('calculator');
              setIsSportTourOpen(true);
            }}
            title={isEn ? 'Interactive Sport Guide' : 'Обучение по работе со вкладкой Спорт'}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer active:scale-95 shadow-xs ${
              isLight
                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
            }`}
          >
            <Compass className="w-3.5 h-3.5 text-emerald-500" />
            <span className="hidden sm:inline">{isEn ? 'Sport Guide' : 'Обучение по спорту'}</span>
          </button>

          {onClose && (
            <button
              onClick={onClose}
              title={isEn ? (isInline ? 'Return to Dashboard' : 'Close') : (isInline ? 'Вернуться на главную' : 'Закрыть')}
              className={`p-2 rounded-xl border transition active:scale-95 cursor-pointer ${isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 border-slate-200' : 'bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white border-slate-700'}`}
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Sport Mode Switcher Tabs */}
      <div 
        id="sport-tab-mode-switcher"
        className={`px-4 sm:px-6 pt-3 pb-2 border-b flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 ${
        isLight ? 'bg-slate-100/70 border-slate-200' : 'bg-[#101b26] border-slate-800'
      }`}>
        <button
          id="sport-tab-btn-calc"
          onClick={() => setActiveSportMode('calculator')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs transition cursor-pointer whitespace-nowrap ${
            activeSportMode === 'calculator'
              ? (isLight ? 'bg-white text-emerald-800 shadow-sm border border-slate-200 font-extrabold' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-extrabold')
              : (isLight ? 'text-slate-600 hover:text-slate-900 font-medium' : 'text-slate-400 hover:text-white font-medium')
          }`}
        >
          <Activity className="w-4 h-4 text-emerald-500" />
          <span>{isEn ? 'Activity Calculator (MET 1.0)' : 'Калькулятор активности (MET 1.0)'}</span>
        </button>

        <button
          id="sport-tab-btn-pravilo"
          onClick={() => setActiveSportMode('pravilo')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs transition cursor-pointer whitespace-nowrap ${
            activeSportMode === 'pravilo'
              ? (isLight ? 'bg-white text-teal-800 shadow-sm border border-slate-200 font-extrabold' : 'bg-teal-500/20 text-teal-300 border border-teal-500/40 font-extrabold')
              : (isLight ? 'text-slate-600 hover:text-slate-900 font-medium' : 'text-slate-400 hover:text-white font-medium')
          }`}
        >
          <span className="text-sm">🪢</span>
          <span>{isEn ? 'Pravilo Trainer' : 'Тренажёр ПравИло'}</span>
          <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
            isLight ? 'bg-teal-100 text-teal-800' : 'bg-teal-500/20 text-teal-300'
          }`}>
            ADA 2026
          </span>
        </button>
      </div>

      {activeSportMode === 'pravilo' ? (
        <div className="p-3 sm:p-5 overflow-y-auto">
          <PraviloWorkoutView
            profile={profile}
            glucoseReadings={glucoseReadings}
            onAddGlucoseReading={onAddGlucoseReading}
            onLogActivity={(actData) => {
              if (onLogActivity) {
                if (onLogActivity.length >= 5) {
                  (onLogActivity as any)(
                    {
                      name_ru: actData.name,
                      name_en: 'Pravilo Suspension Trainer',
                      type: 'PRAVILO_TRAINER',
                      met: 2.8,
                      intensity: actData.intensity,
                      load_type: 'mixed',
                      diabetes_notes: 'Растяжка на тренажере ПравИло',
                      diabetes_notes_en: 'Supervised horizontal suspension stretching',
                      category: 'Растяжка / функциональная активность',
                      category_en: 'Functional Stretch'
                    },
                    actData.duration,
                    actData.calories,
                    Math.round((actData.calories / 110) * 10) / 10,
                    0
                  );
                } else {
                  (onLogActivity as any)({
                    type: 'PRAVILO_TRAINER',
                    durationMinutes: actData.duration,
                    calories: actData.calories,
                    notes: `${actData.name} - ${actData.notes}`
                  });
                }
              }
            }}
            onClose={() => {
              if (isInline) {
                setActiveSportMode('calculator');
              } else {
                onClose?.();
              }
            }}
            isLight={isLight}
          />
        </div>
      ) : (
      /* Scrollable Content */
      <div className={`p-4 sm:p-6 ${isInline ? '' : 'overflow-y-auto'} space-y-5 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>

          {/* Locked Tariff Notice for Free Users */}
          {!isUnlocked && (
            <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg ${isLight ? 'bg-gradient-to-r from-amber-50 via-orange-50/50 to-amber-50 border-amber-300 text-amber-950 shadow-sm' : 'bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 border-amber-500/40 text-amber-200'}`}>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 shadow-inner ${isLight ? 'bg-amber-100 border-amber-300 text-amber-700' : 'bg-amber-500/20 border-amber-500/40 text-amber-400'}`}>
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <div className={`text-xs font-black flex items-center gap-1.5 ${isLight ? 'text-amber-900' : 'text-amber-300'}`}>
                    <span>{isEn ? 'Included in PRO & VIP subscription plans' : 'Раздел входит в платные тарифы PRO и VIP'}</span>
                  </div>
                  <p className={`text-[11px] mt-0.5 leading-relaxed ${isLight ? 'text-amber-800 font-medium' : 'text-amber-100/80'}`}>
                    {isEn
                      ? 'Accurate calculation of burned Bread Units, calories, glucose drop by MET 1.0 scale and AI advice are available on PRO and VIP plans.'
                      : 'Точный расчет расхода калорий, сожженных ХЕ, прогноза падения сахара по шкале MET 1.0 и консультации ИИ доступны по подписке PRO или VIP.'}
                  </p>
                </div>
              </div>
              <button
                onClick={onOpenSubscriptionModal}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs rounded-xl shadow-md shadow-amber-500/20 transition active:scale-95 shrink-0 flex items-center gap-1.5 cursor-pointer w-full sm:w-auto justify-center"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>{isEn ? 'Upgrade to PRO / VIP' : 'Перейти на PRO / VIP'}</span>
              </button>
            </div>
          )}

          {/* Category Filter Chips */}
          <div id="sport-category-filters">
            <label className={`block text-xs font-bold uppercase tracking-wider mb-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {isEn ? 'Activity Category' : 'Категория активности'}
            </label>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                    selectedCategory === cat
                      ? (isLight
                          ? 'bg-emerald-600 text-white font-bold shadow-md shadow-emerald-600/20'
                          : 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20')
                      : (isLight
                          ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                          : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 border border-slate-700/60')
                  }`}
                >
                  {cat !== 'Все' && cat !== 'All' && getCategoryIcon(cat)}
                  <span>{cat}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Activity Grid Selector */}
          <div id="sport-activities-grid">
            <label className={`block text-xs font-bold uppercase tracking-wider mb-2 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {isEn ? 'Choose Activity / Sport Type' : 'Выберите вид спорта / нагрузки'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
              {filteredActivities.map(act => {
                const isSelected = act.type === selectedActivityType;
                const actName = isEn ? (act.name_en || act.name_ru) : act.name_ru;
                const loadTypeLabel = isEn
                  ? (act.load_type === 'aerobic' ? 'Aerobic' : act.load_type === 'anaerobic' ? 'Anaerobic' : 'Mixed')
                  : (act.load_type === 'aerobic' ? 'Аэробная' : act.load_type === 'anaerobic' ? 'Анаэробная' : 'Смешанная');
                const intensityLabel = isEn
                  ? (act.intensity === 'high' ? 'High' : act.intensity === 'medium' ? 'Medium' : 'Low')
                  : (act.intensity === 'high' ? 'Высокая' : act.intensity === 'medium' ? 'Средняя' : 'Низкая');

                return (
                  <button
                    key={act.type}
                    id={isSelected ? "sport-selected-activity-item" : undefined}
                    onClick={() => {
                      setSelectedActivityType(act.type);
                      if (act.type === 'PRAVILO_TRAINER') {
                        setActiveSportMode('pravilo');
                      }
                    }}
                    className={`p-3 rounded-2xl text-left border transition flex flex-col justify-between cursor-pointer active:scale-98 ${
                      isSelected
                        ? (isLight
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950 shadow-md ring-1 ring-emerald-400/50'
                            : 'bg-emerald-500/15 border-emerald-500/60 text-white shadow-lg shadow-emerald-900/20')
                        : (isLight
                            ? 'bg-slate-50 hover:bg-slate-100/90 border-slate-200 text-slate-800'
                            : 'bg-slate-800/50 hover:bg-slate-800/80 border-slate-700/60 text-slate-300')
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {getCategoryIcon(act.category)}
                        <span className={`text-xs font-bold leading-snug ${isSelected ? (isLight ? 'text-emerald-950' : 'text-white') : (isLight ? 'text-slate-900' : 'text-slate-200')}`}>
                          {actName}
                        </span>
                      </div>
                      {isSelected && (
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${isLight ? 'bg-emerald-600 text-white' : 'bg-emerald-400 text-slate-950'}`}>
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </div>
                    <div className={`flex items-center gap-2 mt-2 pt-1 border-t text-[11px] ${isLight ? 'border-slate-200 text-slate-500' : 'border-slate-700/40 text-slate-400'}`}>
                      <span className={`font-mono font-bold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>MET {act.met}</span>
                      <span>•</span>
                      <span className="capitalize">{loadTypeLabel}</span>
                      <span>•</span>
                      <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                        act.intensity === 'high' 
                          ? (isLight ? 'bg-rose-100 text-rose-800 border border-rose-200' : 'bg-rose-500/20 text-rose-300')
                          : act.intensity === 'medium'
                          ? (isLight ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-amber-500/20 text-amber-300')
                          : (isLight ? 'bg-teal-100 text-teal-800 border border-teal-200' : 'bg-teal-500/20 text-teal-300')
                      }`}>
                        {intensityLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* User Parameters Grid */}
          <div 
            id="sport-user-params-grid"
            className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3.5 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#131f2b] border-slate-800'}`}
          >
            {/* Weight */}
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                <Scale className={`w-3 h-3 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`} />
                <span>{isEn ? 'Weight (kg)' : 'Вес (кг)'}</span>
              </label>
              <input
                id="sport-input-weight"
                type="number"
                step="0.5"
                min="20"
                max="250"
                value={weightInput}
                onChange={e => setWeightInput(e.target.value)}
                className={`w-full px-2.5 py-1.5 rounded-xl text-sm font-bold border focus:border-emerald-500 focus:outline-none transition ${isLight ? 'bg-white border-slate-300 text-slate-900 shadow-xs' : 'bg-slate-900 border-slate-700 text-white'}`}
              />
            </div>

            {/* Duration */}
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                <Clock className={`w-3 h-3 ${isLight ? 'text-sky-600' : 'text-sky-400'}`} />
                <span>{isEn ? 'Duration (min)' : 'Время (мин)'}</span>
              </label>
              <input
                id="sport-input-duration"
                type="number"
                step="5"
                min="1"
                max="360"
                value={durationInput}
                onChange={e => setDurationInput(e.target.value)}
                className={`w-full px-2.5 py-1.5 rounded-xl text-sm font-bold border focus:border-sky-500 focus:outline-none transition ${isLight ? 'bg-white border-slate-300 text-slate-900 shadow-xs' : 'bg-slate-900 border-slate-700 text-white'}`}
              />
            </div>

            {/* UK (Carb ratio / ICR) */}
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                <span>{isEn ? 'ICR (U/BU)' : 'УК (ед/ХЕ)'}</span>
              </label>
              <input
                id="sport-input-uk"
                type="number"
                step="0.1"
                min="0.1"
                max="10"
                value={ukInput}
                onChange={e => setUkInput(e.target.value)}
                className={`w-full px-2.5 py-1.5 rounded-xl text-sm font-bold border focus:border-amber-500 focus:outline-none transition ${isLight ? 'bg-white border-slate-300 text-slate-900 shadow-xs' : 'bg-slate-900 border-slate-700 text-white'}`}
              />
            </div>

            {/* FCHI (Insulin sensitivity factor / ISF) */}
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 flex items-center gap-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                <span>{isEn ? 'ISF (mmol/L)' : 'ФЧИ (ммоль/л)'}</span>
              </label>
              <input
                id="sport-input-fchi"
                type="number"
                step="0.1"
                min="0.1"
                max="20"
                value={fchiInput}
                onChange={e => setFchiInput(e.target.value)}
                className={`w-full px-2.5 py-1.5 rounded-xl text-sm font-bold border focus:border-purple-500 focus:outline-none transition ${isLight ? 'bg-white border-slate-300 text-slate-900 shadow-xs' : 'bg-slate-900 border-slate-700 text-white'}`}
              />
            </div>

            {/* Clinical Ratio Warning */}
            <div className="col-span-2 sm:col-span-4 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
              <span>{isEn ? 'Consult with your attending endocrinologist to calibrate ICR and ISF.' : 'УК и ФЧИ заполнять с лечащим врачом-эндокринологом.'}</span>
            </div>

            {/* Quick Duration Buttons */}
            <div className="col-span-2 sm:col-span-4 flex items-center gap-1.5 pt-1 overflow-x-auto">
              <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>{isEn ? 'Quick:' : 'Быстро:'}</span>
              {[15, 30, 45, 60, 90].map(m => (
                <button
                  key={m}
                  onClick={() => setDurationInput(String(m))}
                  className={`px-2 py-0.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                    duration === m
                      ? (isLight
                          ? 'bg-sky-100 border border-sky-300 text-sky-800 font-bold'
                          : 'bg-sky-500/30 border border-sky-400 text-sky-300')
                      : (isLight
                          ? 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 shadow-xs'
                          : 'bg-slate-800 text-slate-400 hover:text-white border border-slate-700')
                  }`}
                >
                  {m} {isEn ? 'min' : 'мин'}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Calculation Outcome Cards */}
          <div 
            id="sport-calculation-results"
            className="relative"
          >
            <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3 transition-all duration-300 ${!isUnlocked ? 'filter blur-[3px] select-none opacity-40 pointer-events-none' : ''}`}>
              {/* Calories Burned */}
              <div 
                id="sport-result-calories"
                className={`p-4 border rounded-2xl flex flex-col justify-between ${isLight ? 'bg-gradient-to-br from-amber-50 to-orange-50/50 border-amber-200 shadow-sm' : 'bg-gradient-to-br from-amber-500/15 to-orange-500/10 border-amber-500/40 shadow-md'}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs uppercase font-extrabold tracking-wider ${isLight ? 'text-amber-800' : 'text-amber-300'}`}>
                    {isEn ? 'Energy Burned' : 'Сожжено энергии'}
                  </span>
                  <Flame className={`w-5 h-5 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                </div>
                <div className="mt-2">
                  {isLight ? (
                    <div className="text-2xl sm:text-3xl font-black text-amber-950">
                      {calculation.calories} <span className="text-sm font-bold text-amber-700">{isEn ? 'kcal' : 'ккал'}</span>
                    </div>
                  ) : (
                    <div className="text-2xl sm:text-3xl font-black text-white">
                      {calculation.calories} <span className="text-sm font-normal text-amber-300">{isEn ? 'kcal' : 'ккал'}</span>
                    </div>
                  )}
                  <p className={`text-[11px] mt-1 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    MET {selectedActivity.met} × 3.5 × {weight}{isEn ? 'kg' : 'кг'} / 200 × {duration}{isEn ? 'm' : 'м'}
                  </p>
                </div>
              </div>

              {/* Burned XE Equivalent */}
              <div 
                id="sport-result-xe"
                className={`p-4 border rounded-2xl flex flex-col justify-between ${isLight ? 'bg-gradient-to-br from-emerald-50 to-teal-50/50 border-emerald-200 shadow-sm' : 'bg-gradient-to-br from-emerald-500/15 to-teal-500/10 border-emerald-500/40 shadow-md'}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs uppercase font-extrabold tracking-wider ${isLight ? 'text-emerald-800' : 'text-emerald-300'}`}>
                    {isEn ? 'Bread Unit Equivalent' : 'Эквивалент в ХЕ'}
                  </span>
                  <span className={`text-xs font-mono font-bold px-1.5 py-0.5 rounded ${isLight ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-emerald-500/20 text-emerald-300'}`}>
                    110 {isEn ? 'kcal/BU' : 'ккал/ХЕ'}
                  </span>
                </div>
                <div className="mt-2">
                  {isLight ? (
                    <div className="text-2xl sm:text-3xl font-black text-emerald-950">
                      {calculation.xeBurned} <span className="text-sm font-bold text-emerald-700">{isEn ? 'BU' : 'ХЕ'}</span>
                    </div>
                  ) : (
                    <div className="text-2xl sm:text-3xl font-black text-white">
                      {calculation.xeBurned} <span className="text-sm font-normal text-emerald-300">{isEn ? 'BU' : 'ХЕ'}</span>
                    </div>
                  )}
                  <p className={`text-[11px] mt-1 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {calculation.calories} {isEn ? 'kcal' : 'ккал'} / 110 {isEn ? 'kcal' : 'ккал'}
                  </p>
                </div>
              </div>

              {/* Estimated Glucose Drop */}
              <div 
                id="sport-result-drop"
                className={`p-4 border rounded-2xl flex flex-col justify-between ${isLight ? 'bg-gradient-to-br from-sky-50 to-indigo-50/50 border-sky-200 shadow-sm' : 'bg-gradient-to-br from-sky-500/15 to-indigo-500/10 border-sky-500/40 shadow-md'}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs uppercase font-extrabold tracking-wider ${isLight ? 'text-sky-800' : 'text-sky-300'}`}>
                    {isEn ? 'Glucose Drop' : 'Падение сахара'}
                  </span>
                  <TrendingDown className={`w-5 h-5 ${isLight ? 'text-sky-600' : 'text-sky-400'}`} />
                </div>
                <div className="mt-2">
                  {isLight ? (
                    <div className="text-2xl sm:text-3xl font-black text-sky-900">
                      ≈ -{calculation.glucoseDrop} <span className="text-sm font-bold text-sky-700">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
                    </div>
                  ) : (
                    <div className="text-2xl sm:text-3xl font-black text-sky-300">
                      ≈ -{calculation.glucoseDrop} <span className="text-sm font-normal text-slate-300">{isEn ? 'mmol/L' : 'ммоль/л'}</span>
                    </div>
                  )}
                  <p className={`text-[11px] mt-1 font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    {calculation.xeBurned} {isEn ? 'BU' : 'ХЕ'} × ({fchi} / {uk})
                  </p>
                </div>
              </div>
            </div>

            {/* Lock Overlay for Free Plan */}
            {!isUnlocked && (
              <div className={`absolute inset-0 z-10 flex flex-col items-center justify-center p-4 rounded-2xl border text-center space-y-2.5 ${isLight ? 'bg-white/90 backdrop-blur-[3px] border-amber-300 shadow-xl' : 'bg-slate-950/80 backdrop-blur-[2px] border-amber-500/40 shadow-2xl'}`}>
                <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shadow-lg ${isLight ? 'bg-amber-100 border-amber-300 text-amber-700' : 'bg-gradient-to-br from-amber-500/20 to-orange-500/20 border-amber-500/40 text-amber-400'}`}>
                  <Lock className="w-5 h-5" />
                </div>
                <div className={`text-sm font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {isEn ? 'Calculation results available in PRO & VIP plans' : 'Результаты расчета доступны в тарифах PRO и VIP'}
                </div>
                <p className={`text-xs max-w-sm leading-relaxed ${isLight ? 'text-slate-600 font-medium' : 'text-slate-300'}`}>
                  {isEn
                    ? 'Subscribe to PRO or VIP to view burned Bread Units, glucose drop calculations and log workouts to diary.'
                    : 'Оформите тариф PRO (от 290 ₽/мес) или VIP, чтобы рассчитать сожженные ХЕ, падение сахара по шкале MET 1.0 и сохранить тренировку в дневник.'}
                </p>
                <button
                  onClick={onOpenSubscriptionModal}
                  className="mt-1 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 transition active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>{isEn ? 'View PRO / VIP Plans' : 'Смотреть тарифы PRO / VIP'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Mandatory Diabetes Notes Warning from database */}
          <div 
            id="sport-diabetes-notes-box"
            className={`p-4 border rounded-2xl ${isLight ? 'bg-amber-50 border-amber-200 text-amber-950 shadow-xs' : 'bg-amber-500/10 border-amber-500/40 text-amber-200'}`}
          >
            <div className="flex items-start gap-3">
              <div className={`p-1.5 rounded-xl shrink-0 mt-0.5 ${isLight ? 'bg-amber-100 text-amber-700 border border-amber-200' : 'bg-amber-500/20 text-amber-400'}`}>
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className={`text-xs font-black uppercase tracking-wider ${isLight ? 'text-amber-900' : 'text-amber-300'}`}>
                  {isEn
                    ? `Glycemic Impact Specifics (${selectedActivity.name_en || selectedActivity.name_ru}):`
                    : `Особенности влияния на гликемию (${selectedActivity.name_ru}):`}
                </h4>
                <p className={`text-xs leading-relaxed font-medium ${isLight ? 'text-amber-800' : 'text-amber-100/90'}`}>
                  {isEn ? (selectedActivity.diabetes_notes_en || selectedActivity.diabetes_notes) : selectedActivity.diabetes_notes}
                </p>
              </div>
            </div>
          </div>

          {/* Action Row */}
          <div 
            id="sport-actions-toolbar"
            className={`flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}
          >
            {!isUnlocked ? (
              <button
                onClick={onOpenSubscriptionModal}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 hover:brightness-110 text-slate-950 text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition cursor-pointer active:scale-98"
              >
                <Crown className="w-4 h-4" />
                <span>{isEn ? 'Unlock calculator in PRO & VIP plans' : 'Разблокировать калькулятор в тарифах PRO и VIP'}</span>
              </button>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <button
                    id="sport-btn-copy"
                    onClick={handleCopy}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200 shadow-xs' : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'}`}
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className={`w-3.5 h-3.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`} />}
                    <span>{copied ? (isEn ? 'Copied!' : 'Скопировано!') : (isEn ? 'Copy' : 'Копировать')}</span>
                  </button>

                  {onLogActivity && (
                    <button
                      id="sport-btn-log-diary"
                      onClick={handleLogToDiary}
                      className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                        savedSuccess
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : (isLight
                              ? 'bg-teal-50 hover:bg-teal-100 text-teal-850 border-teal-200 font-bold'
                              : 'bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border-teal-500/40')
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{savedSuccess ? (isEn ? 'Logged to History!' : 'Записано в историю!') : (isEn ? 'Log to History' : 'Записать в историю')}</span>
                    </button>
                  )}
                </div>

                {onAskAI && (
                  <button
                    id="btn-ask-ai-activity"
                    type="button"
                    onClick={handleSendToAI}
                    title={
                      isAISportUnlocked
                        ? (isEn ? 'Ask AI assistant about this workout' : 'Спросить ИИ-ассистента о тренировке')
                        : (isEn ? 'AI Sport consultations available in PRO & VIP plans' : 'Консультации ИИ по спорту доступны в тарифах PRO и VIP')
                    }
                    className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer ml-auto group ${
                      isAISportUnlocked
                        ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 shadow-emerald-500/25 hover:shadow-emerald-500/40 hover:scale-[1.02]'
                        : (isLight
                            ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-amber-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 shadow-amber-500/25 hover:shadow-amber-500/35 hover:scale-[1.02]'
                            : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-amber-500/25 hover:shadow-amber-500/35 hover:scale-[1.02]')
                    }`}
                  >
                    <Sparkles className="w-4 h-4 text-slate-950 shrink-0 group-hover:rotate-12 transition-transform duration-300" />
                    <span className="font-black">{isEn ? 'Ask AI Assistant' : 'Спросить ИИ-ассистента'}</span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-slate-950/15 text-slate-950 border border-slate-950/20 flex items-center gap-0.5 shrink-0 shadow-xs">
                      <Crown className="w-2.5 h-2.5 text-slate-950" />
                      PRO
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-950 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {isInline ? (
        <div className="w-full animate-fadeIn pb-8">
          {contentCard}
        </div>
      ) : (
        <div className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 ${isLight ? 'bg-slate-900/60' : 'bg-black/80'} backdrop-blur-md overflow-y-auto animate-fadeIn`}>
          {contentCard}
        </div>
      )}

      {/* Sport Tab Interactive Tour Guide */}
      <SportTourGuide
        isOpen={isSportTourOpen}
        onClose={() => setIsSportTourOpen(false)}
        onSwitchMode={(mode) => setActiveSportMode(mode)}
      />
    </>
  );
};
