import React from 'react';
import {
  Flame,
  Droplets,
  Plus,
  Utensils,
  Scale,
  Sparkles,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Clock,
  Activity,
  Trash2,
  Edit2,
  Info,
  CheckCircle2,
  Camera,
} from 'lucide-react';
import {
  CalorieGoal,
  MealRecord,
  WeightRecord,
  WaterRecord,
  SportActivityLog,
  CalorieMealType,
} from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';

interface CalorieTodayViewProps {
  calorieGoal: CalorieGoal;
  meals?: MealRecord[];
  todayWater?: number;
  todayWaterMl?: number;
  weightRecords?: WeightRecord[];
  todayActivities?: SportActivityLog[];
  sportActivities?: SportActivityLog[];
  onOpenAddMeal?: (mealType?: CalorieMealType) => void;
  onOpenAddWeight?: () => void;
  onOpenAddWater?: () => void;
  onOpenSport?: () => void;
  onOpenWhatToEat?: () => void;
  onOpenAIDietPlan?: () => void;
  onOpenSmartFridge?: () => void;
  onQuickAddWater?: (amountMl: number) => void;
  onAddWater?: (amountMl: number) => void;
  onDeleteMeal?: (id: string) => void;
  onEditMeal?: (meal: MealRecord) => void;
  todayDateStr?: string;
}

export const CalorieTodayView: React.FC<CalorieTodayViewProps> = ({
  calorieGoal,
  meals = [],
  todayWater,
  todayWaterMl,
  weightRecords = [],
  todayActivities,
  sportActivities,
  onOpenAddMeal = (_mealType?: CalorieMealType) => {},
  onOpenAddWeight = () => {},
  onOpenAddWater = () => {},
  onOpenSport = () => {},
  onOpenWhatToEat = () => {},
  onOpenAIDietPlan = () => {},
  onOpenSmartFridge = () => {},
  onQuickAddWater,
  onAddWater,
  onDeleteMeal = (_id?: string) => {},
  onEditMeal,
  todayDateStr,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const effectiveDateStr = todayDateStr || new Date().toISOString().slice(0, 10);
  const effectiveMeals = meals || [];
  const effectiveWeights = weightRecords || [];
  const effectiveActivities = (todayActivities || sportActivities || []) as SportActivityLog[];
  const effectiveWater = todayWater ?? todayWaterMl ?? 0;
  const handleWaterAdd = onQuickAddWater || onAddWater || (() => {});

  // Filter meals for today
  const todayMeals = effectiveMeals.filter((m) => m && (m.date === effectiveDateStr || m.timestamp?.startsWith(effectiveDateStr)));

  // Compute total consumed macros today
  const consumedCalories = todayMeals.reduce((sum, m) => sum + (m.totalCalories || 0), 0);
  const consumedProtein = todayMeals.reduce((sum, m) => sum + (m.totalProtein || 0), 0);
  const consumedFat = todayMeals.reduce((sum, m) => sum + (m.totalFat || 0), 0);
  const consumedCarbs = todayMeals.reduce((sum, m) => sum + (m.totalCarbs || 0), 0);
  const consumedFiber = todayMeals.reduce((sum, m) => sum + (m.totalFiber || 0), 0);

  // Activity calories burned today
  const burnedKcal = effectiveActivities.reduce((sum, a) => sum + (a.caloriesBurned || 0), 0);

  // Target values
  const targetKcal = calorieGoal?.targetCalories || 1850;
  const targetProt = calorieGoal?.targetProteinGrams || 90;
  const targetFat = calorieGoal?.targetFatGrams || 60;
  const targetCarbs = calorieGoal?.targetCarbsGrams || 180;
  const targetWater = calorieGoal?.targetWaterMl || 2400;

  // Remaining
  const remainingKcal = targetKcal - consumedCalories;
  const remainingProt = Math.max(0, targetProt - consumedProtein);
  const remainingCarbs = Math.max(0, targetCarbs - consumedCarbs);
  const percentKcal = Math.min(100, Math.round((consumedCalories / Math.max(1, targetKcal)) * 100));

  // Latest weight & 30-day delta
  const latestWeight = effectiveWeights.length > 0 ? effectiveWeights[0].weightKg : (calorieGoal?.currentWeightKg || 75);
  const pastWeight = effectiveWeights.length > 1 ? effectiveWeights[effectiveWeights.length - 1].weightKg : (calorieGoal?.startWeightKg || latestWeight);
  const weightDelta30d = Number((latestWeight - pastWeight).toFixed(1));

  // Meal types order
  const mealSections: { type: CalorieMealType; label: string; icon: string }[] = [
    { type: 'breakfast', label: isEn ? 'Breakfast' : 'Завтрак', icon: '🍳' },
    { type: 'lunch', label: isEn ? 'Lunch' : 'Обед', icon: '🍲' },
    { type: 'dinner', label: isEn ? 'Dinner' : 'Ужин', icon: '🥗' },
    { type: 'snack', label: isEn ? 'Snacks' : 'Перекусы', icon: '🍎' },
    { type: 'other', label: isEn ? 'Other / Drinks' : 'Другое / Напитки', icon: '☕' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Quick Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-950/60 flex items-center justify-center text-orange-600 dark:text-orange-400">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Today' : 'Сегодня'} • {new Date(effectiveDateStr).toLocaleDateString(isEn ? 'en-US' : 'ru-RU', { day: 'numeric', month: 'long' })}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn 
                ? (remainingKcal >= 0 ? `Remaining: ${remainingKcal} kcal` : `Over limit by ${Math.abs(remainingKcal)} kcal`)
                : (remainingKcal >= 0 ? `Баланс: Осталось ${remainingKcal} ккал` : `Превышение на ${Math.abs(remainingKcal)} ккал`)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-calorie-quick-meal"
            onClick={() => onOpenAddMeal()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Food' : 'Еда'}</span>
          </button>
          <button
            id="btn-calorie-quick-weight"
            onClick={onOpenAddWeight}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200/70 dark:border-transparent text-xs font-semibold transition active:scale-95"
          >
            <Scale className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <span>{isEn ? 'Weight' : 'Вес'}</span>
          </button>
          <button
            id="btn-calorie-quick-water"
            onClick={onOpenAddWater}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200/70 dark:border-transparent text-xs font-semibold transition active:scale-95 cursor-pointer shadow-xs hover:border-blue-300"
          >
            <Droplets className="w-4 h-4 text-blue-500" />
            <span>{isEn ? 'Water' : 'Вода'}</span>
          </button>
          <button
            id="btn-calorie-quick-sport"
            onClick={onOpenSport}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200/70 dark:border-transparent text-xs font-semibold transition active:scale-95 cursor-pointer shadow-xs hover:border-orange-300"
          >
            <Activity className="w-4 h-4 text-orange-500" />
            <span>{isEn ? 'Sport' : 'Спорт'}</span>
          </button>
        </div>
      </div>

      {/* Main 3-Second Visual Dashboard Card */}
      <div className="bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800/80 rounded-3xl p-6 sm:p-8 shadow-sm dark:shadow-xl relative overflow-hidden">
        {/* Subtle background decoration */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-orange-500/10 dark:bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-emerald-500/10 dark:bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Main Calorie Gauge / Progress */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 bg-orange-100 dark:bg-orange-400/10 px-2.5 py-1 rounded-full border border-orange-200 dark:border-orange-400/20">
                  {isEn ? 'Daily Balance' : 'Дневной баланс'}
                </span>
                {calorieGoal.goalType === 'lose' && (
                  <span className="text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-400/10 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-500/20">
                    {isEn ? 'Weight Deficit' : 'Дефицит веса'}
                  </span>
                )}
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-500 dark:text-slate-400">{isEn ? 'Target:' : 'Цель:'} {targetKcal} {isEn ? 'kcal' : 'ккал'}</span>
              </div>
            </div>

            <div className="flex items-baseline gap-3">
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {consumedCalories.toLocaleString(isEn ? 'en-US' : 'ru-RU')}
              </h1>
              <span className="text-xl sm:text-2xl font-medium text-slate-500 dark:text-slate-400">
                / {targetKcal} {isEn ? 'kcal' : 'ккал'}
              </span>
            </div>

            {/* Progress Bar with markers */}
            <div className="space-y-1.5">
              <div className="h-4 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-200 dark:border-slate-700">
                <div
                  className={`h-full rounded-full transition-all duration-700 ease-out ${
                    consumedCalories > targetKcal
                      ? 'bg-gradient-to-r from-orange-500 to-rose-500'
                      : 'bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 dark:from-emerald-400 dark:via-teal-400 dark:to-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, (consumedCalories / targetKcal) * 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>0 {isEn ? 'kcal' : 'ккал'}</span>
                <span className="text-slate-800 dark:text-white font-semibold">{percentKcal}% {isEn ? 'completed' : 'выполнено'}</span>
                <span>{targetKcal} {isEn ? 'kcal' : 'ккал'}</span>
              </div>
            </div>

            {/* Remaining budget pill */}
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
                  remainingKcal >= 0
                    ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30'
                    : 'bg-rose-100/80 text-rose-800 border border-rose-300 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30'
                }`}
              >
                {remainingKcal >= 0 ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isEn ? `Remaining: ${remainingKcal} kcal` : `Осталось съесть: ${remainingKcal} ккал`}</span>
                  </>
                ) : (
                  <>
                    <Info className="w-4 h-4" />
                    <span>{isEn ? `Over limit: +${Math.abs(remainingKcal)} kcal` : `Превышение лимита: +${Math.abs(remainingKcal)} ккал`}</span>
                  </>
                )}
              </div>

              {burnedKcal > 0 && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-100/80 text-orange-800 border border-orange-300 dark:bg-orange-500/10 dark:text-orange-300 dark:border-orange-500/20 text-xs font-semibold">
                  <Activity className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                  <span>{isEn ? `Burned: ${burnedKcal} kcal` : `Сожжено: ${burnedKcal} ккал`}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right side: Weight & Quick AI Recommendation Trigger */}
          <div className="lg:col-span-5 bg-slate-50/90 dark:bg-slate-800/80 backdrop-blur border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700/80 pb-3">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">{isEn ? 'Current Weight' : 'Текущий вес'}</span>
                <div className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  {latestWeight} <span className="text-sm font-normal text-slate-500 dark:text-slate-400">{isEn ? 'kg' : 'кг'}</span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-500 dark:text-slate-400">{isEn ? 'Trend (30 days)' : 'Динамика (30 дн)'}</span>
                <div
                  className={`text-sm font-bold flex items-center justify-end gap-1 ${
                    weightDelta30d < 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : weightDelta30d > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {weightDelta30d < 0 ? (
                    <TrendingDown className="w-4 h-4" />
                  ) : (
                    <TrendingUp className="w-4 h-4" />
                  )}
                  <span>{weightDelta30d > 0 ? `+${weightDelta30d}` : weightDelta30d} {isEn ? 'kg' : 'кг'}</span>
                </div>
              </div>
            </div>

            {/* Smart "What to eat now" Button */}
            <button
              onClick={onOpenWhatToEat}
              className="w-full flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-cyan-500/10 hover:from-emerald-500/20 hover:to-cyan-500/20 dark:from-emerald-600/30 dark:via-teal-600/30 dark:to-cyan-600/30 dark:hover:from-emerald-600/40 dark:hover:to-cyan-600/40 border border-emerald-300/80 dark:border-emerald-500/40 text-left transition group active:scale-[0.98]"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <span>{isEn ? 'What should I eat now?' : 'Что мне съесть сейчас?'}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    {isEn 
                      ? `AI will pick a meal for your remaining ${remainingKcal > 0 ? `${remainingKcal} kcal` : 'day'}`
                      : `ИИ подберет блюдо под остаток ${remainingKcal > 0 ? `${remainingKcal} ккал` : 'дня'}`}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400 group-hover:translate-x-0.5 transition" />
            </button>
          </div>
        </div>
      </div>

      {/* 4 Macro Cards Grid (Proteins, Fats, Carbs, Water) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {/* Protein Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">🥩 {isEn ? 'Protein' : 'Белки'}</span>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {Math.round((consumedProtein / targetProt) * 100)}%
            </span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {consumedProtein.toFixed(1)}
            </span>
            <span className="text-xs text-slate-400">/ {targetProt} {isEn ? 'g' : 'г'}</span>
          </div>
          <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 rounded-full transition-all"
              style={{ width: `${Math.min(100, (consumedProtein / targetProt) * 100)}%` }}
            />
          </div>
        </div>

        {/* Fats Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">🥑 {isEn ? 'Fats' : 'Жиры'}</span>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {Math.round((consumedFat / targetFat) * 100)}%
            </span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {consumedFat.toFixed(1)}
            </span>
            <span className="text-xs text-slate-400">/ {targetFat} {isEn ? 'g' : 'г'}</span>
          </div>
          <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500 rounded-full transition-all"
              style={{ width: `${Math.min(100, (consumedFat / targetFat) * 100)}%` }}
            />
          </div>
        </div>

        {/* Carbs Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">🌾 {isEn ? 'Carbs' : 'Углеводы'}</span>
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {Math.round((consumedCarbs / targetCarbs) * 100)}%
            </span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {consumedCarbs.toFixed(1)}
            </span>
            <span className="text-xs text-slate-400">/ {targetCarbs} {isEn ? 'g' : 'г'}</span>
          </div>
          <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all"
              style={{ width: `${Math.min(100, (consumedCarbs / targetCarbs) * 100)}%` }}
            />
          </div>
        </div>

        {/* Water Card with Quick Buttons */}
        <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2 shadow-sm">
          <div className="flex items-center justify-between">
            <button
              onClick={onOpenAddWater}
              className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 flex items-center gap-1 transition"
              title={isEn ? 'Open water log' : 'Открыть журнал воды'}
            >
              <span>💧 {isEn ? 'Water' : 'Вода'}</span>
              <Plus className="w-3 h-3 text-blue-500" />
            </button>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
              {Math.round((effectiveWater / Math.max(1, targetWater)) * 100)}%
            </span>
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {(effectiveWater / 1000).toFixed(1)}
            </span>
            <span className="text-xs text-slate-400">/ {(targetWater / 1000).toFixed(1)} {isEn ? 'L' : 'л'}</span>
          </div>
          <div className="flex items-center gap-1.5 pt-1">
            <button
              id="btn-quick-water-200"
              type="button"
              onClick={() => handleWaterAdd(200)}
              title="Быстро добавить 200 мл воды"
              className="flex-1 py-1.5 text-[11px] font-bold bg-gradient-to-b from-blue-50 to-blue-100/80 hover:from-blue-100 hover:to-blue-200/90 text-blue-700 dark:from-blue-950/50 dark:to-blue-900/60 dark:hover:from-blue-900/60 dark:hover:to-blue-800/70 dark:text-blue-200 rounded-xl border border-blue-200/70 dark:border-blue-700/50 shadow-xs hover:shadow-sm active:scale-95 transition-all cursor-pointer select-none"
            >
              +200
            </button>
            <button
              id="btn-quick-water-300"
              type="button"
              onClick={() => handleWaterAdd(300)}
              title="Быстро добавить 300 мл воды"
              className="flex-1 py-1.5 text-[11px] font-bold bg-gradient-to-b from-blue-50 to-blue-100/80 hover:from-blue-100 hover:to-blue-200/90 text-blue-700 dark:from-blue-950/50 dark:to-blue-900/60 dark:hover:from-blue-900/60 dark:hover:to-blue-800/70 dark:text-blue-200 rounded-xl border border-blue-200/70 dark:border-blue-700/50 shadow-xs hover:shadow-sm active:scale-95 transition-all cursor-pointer select-none"
            >
              +300
            </button>
            <button
              id="btn-quick-water-500"
              type="button"
              onClick={() => handleWaterAdd(500)}
              title="Быстро добавить 500 мл воды"
              className="flex-1 py-1.5 text-[11px] font-bold bg-gradient-to-b from-blue-50 to-blue-100/80 hover:from-blue-100 hover:to-blue-200/90 text-blue-700 dark:from-blue-950/50 dark:to-blue-900/60 dark:hover:from-blue-900/60 dark:hover:to-blue-800/70 dark:text-blue-200 rounded-xl border border-blue-200/70 dark:border-blue-700/50 shadow-xs hover:shadow-sm active:scale-95 transition-all cursor-pointer select-none"
            >
              +500
            </button>
          </div>
        </div>
      </div>

      {/* Daily Meals List Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Utensils className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>{isEn ? "Today's Meals" : 'Приемы пищи сегодня'}</span>
          </h3>
          <div className="flex items-center gap-2">
            <button
              id="btn-today-meals-photo-recognition"
              onClick={() => onOpenAddMeal?.()}
              className="text-xs font-bold px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-500/10 hover:bg-teal-100 dark:hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30 flex items-center gap-1.5 transition active:scale-95 shadow-xs"
              title={isEn ? 'Recognize meal from photo' : 'Распознать блюдо по фото'}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{isEn ? 'Photo Recognition' : 'Распознавание по фото'}</span>
            </button>
            <button
              id="btn-today-add-meal"
              onClick={() => onOpenAddMeal?.()}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEn ? 'Add' : 'Добавить'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {mealSections.map((sec) => {
            const secMeals = todayMeals.filter((m) => m.mealType === sec.type);
            const secKcal = secMeals.reduce((s, m) => s + (m.totalCalories || 0), 0);
            const secCarbs = secMeals.reduce((s, m) => s + (m.totalCarbs || 0), 0);

            return (
              <div
                key={sec.type}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm"
              >
                {/* Header for meal type */}
                <div className="p-4 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-lg">{sec.icon}</span>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {sec.label}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {secMeals.length === 0
                          ? (isEn ? 'No entries' : 'Нет записей')
                          : `${secKcal} ${isEn ? 'kcal' : 'ккал'} • ${secCarbs.toFixed(1)} ${isEn ? 'g carbs' : 'г угл'}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onOpenAddMeal?.(sec.type)}
                      className="p-1.5 px-2.5 rounded-lg bg-teal-50 dark:bg-teal-500/10 hover:bg-teal-100 dark:hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30 text-xs font-semibold flex items-center gap-1 transition active:scale-95 shadow-xs"
                      title={isEn ? `Recognize ${sec.label.toLowerCase()} by photo` : `Распознать ${sec.label.toLowerCase()} по фото`}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{isEn ? 'Photo' : 'По фото'}</span>
                    </button>

                    <button
                      onClick={() => onOpenAddMeal?.(sec.type)}
                      className="p-1.5 px-2.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 transition active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{isEn ? 'Log' : 'Записать'}</span>
                    </button>
                  </div>
                </div>

                {/* Meals items */}
                {secMeals.length > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/60 p-2 sm:p-3">
                    {secMeals.map((meal) => (
                      <div
                        key={meal.id}
                        className="p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {meal.title || `${sec.label}`}
                            </span>
                            <span className="text-[11px] text-slate-400 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {new Date(meal.timestamp || new Date().toISOString()).toLocaleTimeString(isEn ? 'en-US' : 'ru-RU', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>

                          {/* Items breakdown tags */}
                          <div className="flex flex-wrap gap-1.5">
                            {(meal.items || []).map((item) => (
                              <span
                                key={item.id}
                                className="inline-flex items-center text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-md"
                              >
                                {item.name} ({item.weightGrams} {isEn ? 'g' : 'г'})
                              </span>
                            ))}
                          </div>

                          {meal.notes && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                              "{meal.notes}"
                            </p>
                          )}
                        </div>

                        {/* Macros & Actions */}
                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                          <div className="text-right">
                            <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                              {meal.totalCalories} <span className="text-xs font-normal text-slate-400">{isEn ? 'kcal' : 'ккал'}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {isEn ? 'P' : 'Б'}: {meal.totalProtein?.toFixed(0)}{isEn ? 'g' : 'г'} • {isEn ? 'F' : 'Ж'}: {meal.totalFat?.toFixed(0)}{isEn ? 'g' : 'г'} • {isEn ? 'C' : 'У'}: {meal.totalCarbs?.toFixed(0)}{isEn ? 'g' : 'г'}
                            </div>
                          </div>

                          <button
                            onClick={() => onDeleteMeal(meal.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
                            title={isEn ? 'Delete entry' : 'Удалить запись'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Safe Medical Disclaimer */}
      <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-300">
        <Info className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
        <div>
          <strong>{isEn ? 'Important:' : 'Важно:'}</strong> {isEn 
            ? 'Calculations and recommendations by DiabaAI are for informational purposes and do not replace consultation with a licensed physician or dietitian. For maximum precision, refer to food package labels.' 
            : 'Расчеты и рекомендации DiabaAI носят информационный характер и не заменяют консультацию лечащего врача-эндокринолога или диетолога. Для максимально точного подсчета используйте данные этикетки продуктов.'}
        </div>
      </div>
    </div>
  );
};
