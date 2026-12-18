import React, { useState, useMemo } from 'react';
import {
  Scale,
  Plus,
  TrendingDown,
  TrendingUp,
  Minus,
  Sparkles,
  Info,
  Calendar,
  Trash2,
  CheckCircle2,
  Activity,
  ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { CalorieGoal, WeightRecord } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';

interface CalorieWeightViewProps {
  calorieGoal: CalorieGoal;
  weightRecords?: WeightRecord[];
  onOpenAddWeight: () => void;
  onDeleteWeight: (id: string) => void;
}

export const CalorieWeightView: React.FC<CalorieWeightViewProps> = ({
  calorieGoal,
  weightRecords = [],
  onOpenAddWeight,
  onDeleteWeight,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [selectedPeriod, setSelectedPeriod] = useState<'7d' | '30d' | '90d' | '180d' | '1y'>('30d');

  const safeRecords = weightRecords || [];

  // Sorted records ascending for chart
  const sortedRecords = useMemo(() => {
    return [...safeRecords].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [safeRecords]);

  // Filter based on selected period
  const chartData = useMemo(() => {
    const now = new Date();
    let days = 30;
    if (selectedPeriod === '7d') days = 7;
    if (selectedPeriod === '30d') days = 30;
    if (selectedPeriod === '90d') days = 90;
    if (selectedPeriod === '180d') days = 180;
    if (selectedPeriod === '1y') days = 365;

    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    return sortedRecords
      .filter((r) => new Date(r.date) >= cutoff)
      .map((r, idx, arr) => {
        // Compute moving average of last 3 records
        const slice = arr.slice(Math.max(0, idx - 2), idx + 1);
        const movingAvg = Number(
          (slice.reduce((sum, item) => sum + item.weightKg, 0) / slice.length).toFixed(1)
        );

        return {
          date: r.date,
          displayDate: new Date(r.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }),
          weight: r.weightKg,
          movingAvg,
          note: r.note,
        };
      });
  }, [sortedRecords, selectedPeriod]);

  // Stats
  const startWeight = calorieGoal.startWeightKg || (sortedRecords.length > 0 ? sortedRecords[0].weightKg : 80.0);
  const currentWeight = sortedRecords.length > 0 ? sortedRecords[sortedRecords.length - 1].weightKg : calorieGoal.currentWeightKg;
  const targetWeight = calorieGoal.targetWeightKg || 74.0;

  const totalToLose = Math.abs(startWeight - targetWeight);
  const totalLost = startWeight - currentWeight;
  const progressPercent = totalToLose > 0 ? Math.min(100, Math.max(0, Math.round((totalLost / totalToLose) * 100))) : 100;
  const remainingKg = Number((currentWeight - targetWeight).toFixed(1));

  // BMI (Assuming height ~ 178cm if not provided)
  const currentBMI = Number((currentWeight / Math.pow(1.78, 2)).toFixed(1));

  return (
    <div className="space-y-6">
      {/* Weight Goal Progress Card */}
      <div className="bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm dark:shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400 bg-cyan-100 dark:bg-cyan-400/10 px-2.5 py-1 rounded-full border border-cyan-200 dark:border-cyan-400/20">
                {isEn ? 'Body Mass Control' : 'Контроль массы тела'}
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-2 text-slate-900 dark:text-white">
                {isEn ? 'Weight Dynamics & Goal' : 'Динамика и цель веса'}
              </h2>
            </div>

            <button
              onClick={onOpenAddWeight}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-500 dark:hover:bg-cyan-600 text-white dark:text-slate-950 font-bold text-xs shadow-xs dark:shadow-lg transition active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'Log Weight' : 'Записать вес'}</span>
            </button>
          </div>

          {/* 3 Milestones: Start -> Current -> Target */}
          <div className="grid grid-cols-3 gap-3 sm:gap-6 bg-slate-50/90 dark:bg-slate-800/80 backdrop-blur rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-700/80 text-center shadow-xs">
            <div className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{isEn ? 'Starting Weight' : 'Начальный вес'}</span>
              <div className="text-xl sm:text-2xl font-bold text-slate-700 dark:text-slate-300">
                {startWeight} <span className="text-xs text-slate-400">{isEn ? 'kg' : 'кг'}</span>
              </div>
            </div>

            <div className="space-y-1 border-x border-slate-200 dark:border-slate-700/80 px-2">
              <span className="text-xs text-cyan-700 dark:text-cyan-400 font-bold">{isEn ? 'Current Weight' : 'Текущий вес'}</span>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                {currentWeight} <span className="text-sm font-normal text-slate-500 dark:text-slate-300">{isEn ? 'kg' : 'кг'}</span>
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-center gap-0.5">
                <TrendingDown className="w-3.5 h-3.5" />
                <span>{totalLost > 0 ? `-${totalLost.toFixed(1)} ${isEn ? 'kg' : 'кг'}` : `${totalLost.toFixed(1)} ${isEn ? 'kg' : 'кг'}`}</span>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{isEn ? 'Target' : 'Цель'}</span>
              <div className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {targetWeight} <span className="text-xs text-slate-400">{isEn ? 'kg' : 'кг'}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                {remainingKg > 0 ? (isEn ? `Remaining: ${remainingKg} kg` : `Осталось ${remainingKg} кг`) : (isEn ? 'Goal achieved!' : 'Цель достигнута!')}
              </div>
            </div>
          </div>

          {/* Visual Goal Bar */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-slate-600 dark:text-slate-300">{isEn ? 'Goal progress' : 'Прогресс цели'}</span>
              <span className="text-cyan-700 dark:text-cyan-400 font-bold">{progressPercent}%</span>
            </div>
            <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-200 dark:border-slate-700">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 via-teal-500 to-emerald-500 dark:from-cyan-400 dark:via-teal-400 dark:to-emerald-400 rounded-full transition-all duration-700"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Weight Chart Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Scale className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Weight Chart & Smoothed Trend' : 'График веса и скользящий тренд'}
            </h3>
          </div>

          {/* Period buttons */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
            {[
              { id: '7d', label: isEn ? '7 days' : '7 дней' },
              { id: '30d', label: isEn ? '30 days' : '30 дней' },
              { id: '90d', label: isEn ? '90 days' : '90 дней' },
              { id: '180d', label: isEn ? '6 mos' : '6 мес' },
              { id: '1y', label: isEn ? '1 year' : '1 год' },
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

        {/* Recharts Line Component */}
        <div className="h-72 w-full pt-4">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                <XAxis
                  dataKey="displayDate"
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                />
                <YAxis
                  domain={['dataMin - 1', 'dataMax + 1']}
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl text-xs space-y-1 border border-slate-700">
                          <div className="font-bold text-slate-200">{data.date}</div>
                          <div className="text-cyan-400 font-extrabold text-sm">
                            {isEn ? `Weight: ${data.weight} kg` : `Вес: ${data.weight} кг`}
                          </div>
                          <div className="text-slate-400">
                            {isEn ? `Trend: ${data.movingAvg} kg` : `Тренд: ${data.movingAvg} кг`}
                          </div>
                          {data.note && (
                            <div className="text-slate-300 italic pt-1">"{data.note}"</div>
                          )}
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <ReferenceLine
                  y={targetWeight}
                  stroke="#10b981"
                  strokeDasharray="4 4"
                  label={{ value: isEn ? `Goal ${targetWeight} kg` : `Цель ${targetWeight} кг`, fill: '#10b981', fontSize: 10, position: 'insideBottomRight' }}
                />
                <Line
                  type="monotone"
                  dataKey="weight"
                  name={isEn ? 'Weight Log' : 'Замер веса'}
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#06b6d4', strokeWidth: 2, stroke: '#ffffff' }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="movingAvg"
                  name={isEn ? 'Smoothed Trend' : 'Сглаженный тренд'}
                  stroke="#f59e0b"
                  strokeWidth={2}
                  strokeDasharray="3 3"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-slate-400 text-sm">
              {isEn ? 'No entries for selected period' : 'Нет записей за выбранный период'}
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-6 text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-cyan-500" />
            <span>{isEn ? 'Actual measurement' : 'Фактический замер'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-0.5 bg-amber-500" />
            <span>{isEn ? 'Smoothed trend' : 'Сглаженный тренд'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-0.5 border-t border-dashed border-emerald-500" />
            <span>{isEn ? 'Target weight' : 'Целевой вес'}</span>
          </div>
        </div>
      </div>

      {/* AI Trend & Biology Insights Card */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-50/80 to-cyan-50/80 dark:from-indigo-950/30 dark:to-cyan-950/30 border border-indigo-200 dark:border-indigo-900/60 space-y-3">
        <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-300 font-bold text-sm">
          <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>{isEn ? 'Physiology Notes & AI Trend Analysis' : 'Пояснение физиологии и ИИ-анализ динамики'}</span>
        </div>

        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {isEn 
            ? 'Daily weight fluctuations within 0.5–1.5 kg (1–3 lbs) are natural physiological occurrences related to glycogen hydration (1g glycogen holds ~3g of water), dietary sodium, hydration timing, and GI contents.'
            : 'Ежедневные колебания веса в пределах 0,5–1,5 кг — это естественный физиологический процесс. Они связаны с гидратацией гликогена (1 г гликогена удерживает около 3 г воды), количеством натрия в пище, временем последнего приема воды и содержимым ЖКТ.'
          }
        </p>
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          {isEn 
            ? 'Focus on the smoothed weekly trend rather than single daily weigh-ins. A healthy and sustainable weight loss pace is 0.3–0.7 kg per week.'
            : 'Ориентируйтесь на сглаженный недельный тренд, а не на единичный замер. Здоровый и устойчивый темп снижения веса составляет 0,3–0,7 кг в неделю.'
          }
        </p>
      </div>

      {/* Weight History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-500" />
          <span>{isEn ? `Weight History (${weightRecords.length})` : `История записей веса (${weightRecords.length})`}</span>
        </h3>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
          {weightRecords.map((rec) => (
            <div
              key={rec.id}
              className="py-3 flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300"
            >
              <div className="space-y-0.5">
                <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  {rec.weightKg} {isEn ? 'kg' : 'кг'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {new Date(rec.date).toLocaleDateString(isEn ? 'en-US' : 'ru-RU', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                  {rec.note && <span className="text-slate-500 ml-2">• "{rec.note}"</span>}
                </div>
              </div>

              <button
                onClick={() => onDeleteWeight(rec.id)}
                className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg transition"
                title={isEn ? 'Delete record' : 'Удалить запись'}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
