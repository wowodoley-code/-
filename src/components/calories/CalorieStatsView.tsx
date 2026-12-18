import React, { useState, useMemo } from 'react';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Calendar,
  Activity,
  Flame,
  CheckCircle2,
  AlertCircle,
  Lightbulb,
  Download,
  RefreshCw,
  Info,
  Crown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  CalorieGoal,
  MealRecord,
  WeightRecord,
  SportActivityLog,
  WeeklyNutritionReport,
  UserProfile,
  UserSubscription,
  PlanConfig,
} from '../../types';
import { isFeatureEnabledInUserPlan, checkIsAdminUser } from '../../data/plansData';
import { useTranslation } from '../../i18n/LanguageContext';

interface CalorieStatsViewProps {
  calorieGoal: CalorieGoal;
  meals?: MealRecord[];
  weightRecords?: WeightRecord[];
  activities?: SportActivityLog[];
  sportActivities?: SportActivityLog[];
  userProfile?: UserProfile;
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
}

export const CalorieStatsView: React.FC<CalorieStatsViewProps> = ({
  calorieGoal,
  meals = [],
  weightRecords = [],
  activities = [],
  sportActivities = [],
  userProfile,
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const isAdmin = checkIsAdminUser(userProfile);
  const isUnlocked = isAdmin || isFeatureEnabledInUserPlan(subscription, plansConfig, [
    'ai_weekly_nutrition_report',
    'ai_nutritionist',
    'ai_chat',
    'ии-отчет',
    'pro'
  ]);
  const [selectedPeriod, setSelectedPeriod] = useState<'7d' | '14d' | '30d'>('7d');
  const [aiReport, setAiReport] = useState<WeeklyNutritionReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const effectiveMeals = meals || [];
  const effectiveWeights = weightRecords || [];
  const effectiveActivities = activities && activities.length > 0 ? activities : (sportActivities || []);

  // Group meals & weights & activity by day
  const dailyData = useMemo(() => {
    const daysCount = selectedPeriod === '7d' ? 7 : selectedPeriod === '14d' ? 14 : 30;
    const result = [];
    const now = new Date();

    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const year = Math.max(d.getFullYear(), 2026);
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      const displayDate = d.toLocaleDateString(isEn ? 'en-US' : 'ru-RU', { day: 'numeric', month: 'short' });

      // Meals on this date
      const dayMeals = effectiveMeals.filter((m) => m && (m.date === dateStr || m.timestamp?.startsWith(dateStr)));
      const calories = dayMeals.reduce((s, m) => s + (m.totalCalories || 0), 0);
      const protein = dayMeals.reduce((s, m) => s + (m.totalProtein || 0), 0);
      const fat = dayMeals.reduce((s, m) => s + (m.totalFat || 0), 0);
      const carbs = dayMeals.reduce((s, m) => s + (m.totalCarbs || 0), 0);

      // Weight on or before this date
      const wRecord = effectiveWeights.find((w) => w && w.date === dateStr);
      const weight = wRecord ? wRecord.weightKg : undefined;

      // Activity burned
      const dayActs = effectiveActivities.filter((a) => a && (a.date === dateStr || a.timestamp?.startsWith(dateStr)));
      const burnedKcal = dayActs.reduce((s, a) => s + (a.caloriesBurned || 0), 0);

      result.push({
        date: dateStr,
        displayDate,
        calories,
        protein,
        fat,
        carbs,
        weight: weight || null,
        burnedKcal,
        targetCalories: calorieGoal?.targetCalories || 1850,
      });
    }

    return result;
  }, [effectiveMeals, effectiveWeights, effectiveActivities, selectedPeriod, calorieGoal]);

  // Overall period averages based only on logged days
  const loggedDays = dailyData.filter((d) => d.calories > 0);
  const loggedCount = Math.max(1, loggedDays.length);
  const avgKcal = loggedDays.length > 0 ? Math.round(loggedDays.reduce((s, d) => s + (d.calories || 0), 0) / loggedCount) : 0;
  const avgProtein = loggedDays.length > 0 ? Math.round(loggedDays.reduce((s, d) => s + (d.protein || 0), 0) / loggedCount) : 0;
  const avgFat = loggedDays.length > 0 ? Math.round(loggedDays.reduce((s, d) => s + (d.fat || 0), 0) / loggedCount) : 0;
  const avgCarbs = loggedDays.length > 0 ? Math.round(loggedDays.reduce((s, d) => s + (d.carbs || 0), 0) / loggedCount) : 0;
  const totalBurned = dailyData.reduce((s, d) => s + (d.burnedKcal || 0), 0);
  const activeDaysCount = dailyData.filter((d) => (d.burnedKcal || 0) > 0).length;

  const handleGenerateAIReport = async () => {
    if (!isUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    setLoadingReport(true);
    try {
      const res = await fetch('/api/gemini/weekly-nutrition-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meals,
          weights: weightRecords,
          activities,
          calorieGoal,
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setAiReport(json.data);
      }
    } catch (e) {
      console.warn('Failed to generate AI weekly report:', e);
    } finally {
      setLoadingReport(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Period Selector & Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Analytics & Statistics' : 'Аналитика и статистика'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn ? 'Compare calories, macros, weight & activity' : 'Сравнение калорий, БЖУ, веса и активности'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
          {[
            { id: '7d', label: isEn ? '7 days' : '7 дней' },
            { id: '14d', label: isEn ? '14 days' : '14 дней' },
            { id: '30d', label: isEn ? '30 days' : '30 дней' },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => setSelectedPeriod(p.id as any)}
              className={`px-3 py-1.5 rounded-lg transition ${
                selectedPeriod === p.id
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 6 Key Stats Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1 shadow-sm">
          <span className="text-xs text-slate-400">{isEn ? 'Avg Calories' : 'Средняя калорийность'}</span>
          <div className="text-xl font-extrabold text-orange-600 dark:text-orange-400">
            {avgKcal} <span className="text-xs text-slate-400">{isEn ? 'kcal' : 'ккал'}</span>
          </div>
          <div className="text-[11px] text-slate-500">{isEn ? 'Goal:' : 'Цель:'} {calorieGoal.targetCalories} {isEn ? 'kcal' : 'ккал'}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1 shadow-sm">
          <span className="text-xs text-slate-400">{isEn ? 'Avg Protein' : 'Средний белок'}</span>
          <div className="text-xl font-extrabold text-blue-600 dark:text-blue-400">
            {avgProtein} <span className="text-xs text-slate-400">{isEn ? 'g/day' : 'г/день'}</span>
          </div>
          <div className="text-[11px] text-slate-500">{isEn ? 'Goal:' : 'Цель:'} {calorieGoal.targetProteinGrams} {isEn ? 'g' : 'г'}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1 shadow-sm">
          <span className="text-xs text-slate-400">{isEn ? 'Avg Fat' : 'Средние жиры'}</span>
          <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400">
            {avgFat} <span className="text-xs text-slate-400">{isEn ? 'g/day' : 'г/день'}</span>
          </div>
          <div className="text-[11px] text-slate-500">{isEn ? 'Goal:' : 'Цель:'} {calorieGoal.targetFatGrams} {isEn ? 'g' : 'г'}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1 shadow-sm">
          <span className="text-xs text-slate-400">{isEn ? 'Avg Carbs' : 'Средние углеводы'}</span>
          <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {avgCarbs} <span className="text-xs text-slate-400">{isEn ? 'g/day' : 'г/день'}</span>
          </div>
          <div className="text-[11px] text-slate-500">{isEn ? 'Goal:' : 'Цель:'} {calorieGoal.targetCarbs} {isEn ? 'g' : 'г'}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1 shadow-sm">
          <span className="text-xs text-slate-400">{isEn ? 'Burned' : 'Сожжено за период'}</span>
          <div className="text-xl font-extrabold text-rose-600 dark:text-rose-400">
            {totalBurned} <span className="text-xs text-slate-400">{isEn ? 'kcal' : 'ккал'}</span>
          </div>
          <div className="text-[11px] text-slate-500">{isEn ? 'In sport & activity' : 'В спорте / ходьбе'}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-1 shadow-sm">
          <span className="text-xs text-slate-400">{isEn ? 'Active Days' : 'Активных дней'}</span>
          <div className="text-xl font-extrabold text-cyan-600 dark:text-cyan-400">
            {activeDaysCount} <span className="text-xs text-slate-400">{isEn ? `of ${dailyData.length}` : `из ${dailyData.length}`}</span>
          </div>
          <div className="text-[11px] text-slate-500">{isEn ? 'Workout frequency' : 'Регулярность тренировок'}</div>
        </div>
      </div>

      {/* Dual Composed Chart (Calories + Weight) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between">
          <span>{isEn ? 'Calorie Intake & Weight Dynamics' : 'Динамика потребления калорий и веса'}</span>
          <span className="text-xs font-normal text-slate-400">{isEn ? 'Bars = kcal, Line = kg' : 'Столбцы = ккал, Линия = кг'}</span>
        </h3>

        <div className="h-80 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={dailyData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
              <XAxis dataKey="displayDate" stroke="#94a3b8" fontSize={11} tickLine={false} />
              <YAxis yAxisId="left" stroke="#f97316" fontSize={11} tickLine={false} domain={[0, 'dataMax + 400']} />
              <YAxis yAxisId="right" orientation="right" stroke="#06b6d4" fontSize={11} tickLine={false} domain={['dataMin - 1', 'dataMax + 1']} />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const d = payload[0].payload;
                    return (
                      <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl text-xs space-y-1.5 border border-slate-700">
                        <div className="font-bold text-slate-200">{d.date}</div>
                        <div className="text-orange-400 font-bold">{isEn ? `Calories: ${d.calories} kcal (target ${d.targetCalories})` : `Калории: ${d.calories} ккал (цель ${d.targetCalories})`}</div>
                        <div className="text-slate-300">{isEn ? `P: ${d.protein}g • F: ${d.fat}g • C: ${d.carbs}g` : `Б: ${d.protein}г • Ж: ${d.fat}г • У: ${d.carbs}г`}</div>
                        {d.weight && <div className="text-cyan-400 font-bold">{isEn ? `Weight: ${d.weight} kg` : `Вес: ${d.weight} кг`}</div>}
                        {d.burnedKcal > 0 && <div className="text-rose-400">{isEn ? `Burned: ${d.burnedKcal} kcal` : `Сожжено: ${d.burnedKcal} ккал`}</div>}
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Legend />
              <Bar yAxisId="left" dataKey="calories" name={isEn ? 'Calories (kcal)' : 'Калории (ккал)'} fill="#f97316" radius={[6, 6, 0, 0]} />
              <Line yAxisId="left" type="monotone" dataKey="targetCalories" name={isEn ? 'Calorie Goal' : 'Цель калорий'} stroke="#10b981" strokeDasharray="4 4" dot={false} />
              <Line yAxisId="right" type="monotone" dataKey="weight" name={isEn ? 'Weight (kg)' : 'Вес (кг)'} stroke="#06b6d4" strokeWidth={2.5} dot={{ r: 3, fill: '#06b6d4' }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* AI Weekly Report Section */}
      <div className="bg-white dark:bg-gradient-to-br dark:from-indigo-900 dark:via-slate-900 dark:to-indigo-950 text-slate-900 dark:text-white border border-slate-200 dark:border-indigo-900/50 rounded-3xl p-6 sm:p-8 shadow-sm dark:shadow-xl relative overflow-hidden space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 flex items-center justify-center border border-indigo-200 dark:border-indigo-500/30">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/20 px-2.5 py-1 rounded-full border border-indigo-200 dark:border-indigo-400/20">
                {isEn ? 'AI Nutrition Analyst' : 'ИИ-Аналитик питания'}
              </span>
              <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-1 text-slate-900 dark:text-white">
                {isEn ? 'Weekly Report & AI Insights' : 'Еженедельный отчет и рекомендации'}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={isUnlocked ? handleGenerateAIReport : onOpenSubscriptionModal}
            disabled={loadingReport}
            title={isUnlocked ? (isEn ? 'Generate deep clinical AI report' : 'Сформировать глубокий клинический ИИ-отчет') : (isEn ? 'Available in PRO & VIP plans' : 'Доступно в тарифах PRO и VIP')}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50 ${
              isUnlocked
                ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white hover:shadow-indigo-500/25 hover:scale-[1.02]'
                : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-amber-500/20 hover:scale-[1.02]'
            }`}
          >
            {loadingReport ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-white" />
                <span>{isEn ? 'Generating report...' : 'ИИ формирует отчет...'}</span>
              </>
            ) : isUnlocked ? (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>{aiReport ? (isEn ? 'Refresh Report' : 'Обновить отчет') : (isEn ? 'Generate AI Report' : 'Сформировать ИИ-отчет')}</span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-white/20 text-white border border-white/20 shadow-xs flex items-center gap-0.5">
                  <Crown className="w-2.5 h-2.5" />
                  PRO
                </span>
              </>
            ) : (
              <>
                <Crown className="w-4 h-4 text-slate-950" />
                <span className="font-black">{isEn ? 'Generate AI Report' : 'Сформировать ИИ-отчет'}</span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-slate-950/15 text-slate-950 border border-slate-950/20 flex items-center gap-0.5">
                  PRO / VIP
                </span>
              </>
            )}
          </button>
        </div>

        {aiReport ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {/* Positives */}
            <div className="bg-emerald-50/70 dark:bg-slate-800/80 backdrop-blur border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-400 font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{isEn ? 'What went great:' : 'Что получилось отлично:'}</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                {aiReport.positives?.map((pos, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">•</span>
                    <span>{pos}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Focus Areas */}
            <div className="bg-amber-50/70 dark:bg-slate-800/80 backdrop-blur border border-amber-200 dark:border-amber-500/30 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400 font-bold text-sm">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>{isEn ? 'Focus areas & improvements:' : 'Зоны роста и внимание:'}</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                {aiReport.improvements?.map((imp, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-amber-600 dark:text-amber-400 font-bold mt-0.5">•</span>
                    <span>{imp}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Next Week Tip */}
            <div className="md:col-span-2 bg-indigo-50/70 dark:bg-slate-800/80 backdrop-blur border border-indigo-200 dark:border-indigo-500/30 rounded-2xl p-5 space-y-2 shadow-xs">
              <div className="flex items-center gap-2 text-indigo-800 dark:text-indigo-300 font-bold text-sm">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                <span>{isEn ? 'Top key recommendation for next week:' : 'Главный совет на следующую неделю:'}</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed font-medium">
                {aiReport.nextWeekTip}
              </p>
            </div>
          </div>
        ) : (
          <div className="p-6 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700/60 text-center space-y-2 shadow-xs">
            <Sparkles className="w-8 h-8 text-indigo-500 dark:text-indigo-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {isUnlocked
                ? (isEn ? 'Click "Generate AI Report" for in-depth clinical analysis' : 'Нажмите «Сформировать ИИ-отчет» для глубокого анализа')
                : (isEn ? 'Weekly AI Report is available in PRO and VIP plans' : 'Еженедельный ИИ-отчет доступен в тарифах PRO и VIP')}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {isEn
                ? 'AI will correlate calories, PFC balance, weight dynamics, and activity logs'
                : 'ИИ сопоставит калории, распределение белков и углеводов, динамику веса и тренировки'}
            </p>
            {!isUnlocked && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onOpenSubscriptionModal}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition cursor-pointer active:scale-95"
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Unlock in PRO / VIP plans' : 'Разблокировать в тарифах PRO / VIP'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
