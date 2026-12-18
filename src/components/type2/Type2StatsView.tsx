import React, { useState, useMemo } from 'react';
import { GlucoseReading, FoodLog, UserProfile, SportActivityLog, WeightRecord } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  BarChart3, 
  Activity, 
  Utensils, 
  Dumbbell, 
  Sparkles, 
  Calendar, 
  TrendingUp, 
  TrendingDown, 
  CheckCircle2, 
  AlertCircle,
  Info 
} from 'lucide-react';
import { loadWeightRecords, loadSportActivities } from '../calories/calorieStorage';
import { loadMedicationLogs } from '../../services/type2StorageService';

interface Type2StatsViewProps {
  glucoseReadings: GlucoseReading[];
  foodLogs: FoodLog[];
  profile: UserProfile;
  isLight?: boolean;
}

export const Type2StatsView: React.FC<Type2StatsViewProps> = ({
  glucoseReadings,
  foodLogs,
  profile,
  isLight = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [periodDays, setPeriodDays] = useState<7 | 30 | 90>(7);

  const targetMin = profile.targetRange?.min ?? 4.0;
  const targetMax = profile.targetRange?.max ?? 7.8;

  // Real statistics computation
  const stats = useMemo(() => {
    const now = Date.now();
    const cutoff = now - periodDays * 24 * 60 * 60 * 1000;

    // Filter readings
    const periodReadings = glucoseReadings.filter((r) => {
      const t = new Date(r.timestamp).getTime();
      return !isNaN(t) && t >= cutoff;
    });

    // Filter foods
    const periodFoods = foodLogs.filter((f) => {
      const t = new Date(f.timestamp).getTime();
      return !isNaN(t) && t >= cutoff;
    });

    // Filter activities
    const allActivities = loadSportActivities();
    const periodActivities = allActivities.filter((a) => {
      const t = new Date(a.date || a.timestamp || 0).getTime();
      return !isNaN(t) && t >= cutoff;
    });

    // Filter weights
    const allWeights = loadWeightRecords();
    const periodWeights = allWeights
      .filter((w) => {
        const t = new Date(w.date || w.timestamp || 0).getTime();
        return !isNaN(t) && t >= cutoff;
      })
      .sort((a, b) => new Date(a.date || a.timestamp || 0).getTime() - new Date(b.date || b.timestamp || 0).getTime());

    // Filter meds
    const allMeds = loadMedicationLogs();
    const periodMeds = allMeds.filter((m) => {
      const t = new Date(m.timestamp || m.date || 0).getTime();
      return !isNaN(t) && t >= cutoff;
    });

    const hasAnyData = periodReadings.length > 0 || periodFoods.length > 0 || periodActivities.length > 0;

    if (!hasAnyData) {
      return null;
    }

    // Glucose stats
    let avgGlucose: string | null = null;
    let inTargetPercent = 0;
    let highPercent = 0;
    let lowPercent = 0;

    if (periodReadings.length > 0) {
      const vals = periodReadings.map((r) => r.value);
      const sum = vals.reduce((a, b) => a + b, 0);
      avgGlucose = (sum / vals.length).toFixed(1);
      const inTarget = vals.filter((v) => v >= targetMin && v <= targetMax).length;
      const high = vals.filter((v) => v > targetMax).length;
      const low = vals.filter((v) => v < targetMin).length;
      inTargetPercent = Math.round((inTarget / vals.length) * 100);
      highPercent = Math.round((high / vals.length) * 100);
      lowPercent = Math.round((low / vals.length) * 100);
    }

    // Food stats
    let totalXE = 0;
    let totalCarbs = 0;
    let totalKcal = 0;
    periodFoods.forEach((f) => {
      totalXE += f.totalXE ?? f.breadUnits ?? ((f.carbsGrams || 0) / 12);
      totalCarbs += f.totalCarbs ?? f.carbsGrams ?? 0;
      totalKcal += f.totalCalories ?? f.calories ?? 0;
    });
    const avgXEPermea = periodFoods.length > 0 ? (totalXE / periodFoods.length).toFixed(1) : '0';

    // Activity stats
    const totalActivityMin = periodActivities.reduce((acc, a) => acc + (a.durationMinutes || 0), 0);
    const totalActivityKcal = periodActivities.reduce((acc, a) => acc + (a.burnedCalories || 0), 0);
    const totalSteps = periodActivities.reduce((acc, a) => acc + (a.steps || 0), 0);

    // Weight difference
    let weightDiff: number | null = null;
    if (periodWeights.length >= 2) {
      const first = periodWeights[0];
      const last = periodWeights[periodWeights.length - 1];
      weightDiff = parseFloat((last.weightKg - first.weightKg).toFixed(1));
    }

    return {
      glucoseCount: periodReadings.length,
      avgGlucose,
      inTargetPercent,
      highPercent,
      lowPercent,
      foodCount: periodFoods.length,
      totalXE: totalXE.toFixed(1),
      avgXE: avgXEPermea,
      totalKcal,
      activityCount: periodActivities.length,
      totalActivityMin,
      totalActivityKcal,
      totalSteps,
      medsCount: periodMeds.length,
      weightDiff,
    };
  }, [glucoseReadings, foodLogs, periodDays, targetMin, targetMax]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-purple-500/15 via-indigo-500/10 to-transparent border border-purple-500/20">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center font-bold">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {isRu ? 'Статистика самоконтроля' : 'Self-Control Statistics'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isRu
              ? 'Анализ только фактических данных вашего дневника без искусственных оценок.'
              : 'Strictly real diary metrics to monitor progress and clinical stability.'}
          </p>
        </div>

        {/* Period Selector */}
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold">
          {([7, 30, 90] as const).map((days) => (
            <button
              type="button"
              key={days}
              onClick={() => setPeriodDays(days)}
              className={`px-4 py-1.5 rounded-xl transition cursor-pointer ${
                periodDays === days
                  ? 'bg-purple-500 text-white font-black shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {days} {isRu ? 'дней' : 'days'}
            </button>
          ))}
        </div>
      </div>

      {stats ? (
        <div className="space-y-6">
          {/* Glucose Overview Block */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800/80">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-500" />
                <span>{isRu ? 'Гликемический профиль' : 'Glycemic Profile'}</span>
              </h3>
              <span className="text-xs text-slate-500">
                {stats.glucoseCount} {isRu ? 'замеров' : 'readings'}
              </span>
            </div>

            {stats.avgGlucose ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#091118] border border-slate-200 dark:border-slate-800/80 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {isRu ? 'Средний сахар' : 'Avg Glucose'}
                  </span>
                  <div className="text-2xl font-black text-slate-900 dark:text-white">
                    {stats.avgGlucose} <span className="text-xs text-slate-500 font-normal">ммоль/л</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-1">
                  <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    {isRu ? 'В целевом диапазоне' : 'In Target'}
                  </span>
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    {stats.inTargetPercent}%
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#091118] border border-slate-200 dark:border-slate-800/80 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {isRu ? 'Выше диапазона' : 'Above Target'}
                  </span>
                  <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                    {stats.highPercent}%
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#091118] border border-slate-200 dark:border-slate-800/80 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {isRu ? 'Ниже диапазона' : 'Below Target'}
                  </span>
                  <div className="text-2xl font-black text-rose-600 dark:text-rose-400">
                    {stats.lowPercent}%
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 text-center text-xs text-slate-400">
                {isRu ? 'Замеров сахара за этот период нет' : 'No glucose readings for this period'}
              </div>
            )}
          </div>

          {/* Nutrition, Activity & Weight Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Nutrition Card */}
            <div className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2">
                <Utensils className="w-4 h-4 text-emerald-500" />
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  {isRu ? 'Питание' : 'Nutrition'}
                </h4>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isRu ? 'Приемов пищи:' : 'Meals logged:'}</span>
                  <span className="font-black text-slate-900 dark:text-white">{stats.foodCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isRu ? 'Всего ХЕ:' : 'Total XE:'}</span>
                  <span className="font-black text-teal-600 dark:text-teal-400">{stats.totalXE} ХЕ</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isRu ? 'Среднее ХЕ / прием:' : 'Avg XE/meal:'}</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{stats.avgXE} ХЕ</span>
                </div>
              </div>
            </div>

            {/* Activity Card */}
            <div className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2">
                <Dumbbell className="w-4 h-4 text-amber-500" />
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  {isRu ? 'Активность' : 'Activity'}
                </h4>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isRu ? 'Сессий движения:' : 'Sessions:'}</span>
                  <span className="font-black text-slate-900 dark:text-white">{stats.activityCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isRu ? 'Общее время:' : 'Total time:'}</span>
                  <span className="font-black text-amber-600 dark:text-amber-400">{stats.totalActivityMin} мин</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isRu ? 'Сожжено:' : 'Burned:'}</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">~{stats.totalActivityKcal} ккал</span>
                </div>
              </div>
            </div>

            {/* Weight & Meds Card */}
            <div className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-500" />
                <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  {isRu ? 'Вес и Лекарства' : 'Weight & Meds'}
                </h4>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isRu ? 'Динамика веса:' : 'Weight shift:'}</span>
                  {stats.weightDiff !== null ? (
                    <span className={`font-black ${stats.weightDiff <= 0 ? 'text-emerald-500' : 'text-amber-500'}`}>
                      {stats.weightDiff > 0 ? `+${stats.weightDiff}` : stats.weightDiff} кг
                    </span>
                  ) : (
                    <span className="text-slate-400">{isRu ? 'Мало данных' : 'No data'}</span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isRu ? 'Приемов лекарств:' : 'Med logs:'}</span>
                  <span className="font-black text-slate-900 dark:text-white">{stats.medsCount}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-10 text-center rounded-3xl bg-slate-50 dark:bg-slate-900/40 border border-dashed border-slate-300 dark:border-slate-800 space-y-2">
          <p className="text-xs text-slate-600 dark:text-slate-400 font-bold">
            {isRu
              ? `Недостаточно данных для расчета за ${periodDays} дней.`
              : `Insufficient data to calculate stats for ${periodDays} days.`}
          </p>
          <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
            {isRu
              ? 'Вносите замеры сахара, приемы пищи и физическую активность, чтобы видеть объективную картину.'
              : 'Log glucose readings, meals and activities to see comprehensive health trends.'}
          </p>
        </div>
      )}

      {/* Info notice */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {isRu ? 'Примечание:' : 'Note:'}{' '}
          </span>
          {isRu
            ? 'Все расчеты основаны на записях вашего личного дневника. Показывайте эту статистику на плановом приеме у врача-эндокринолога.'
            : 'All statistics are computed from your private diary entries. Share this overview during your routine checkups.'}
        </div>
      </div>
    </div>
  );
};
