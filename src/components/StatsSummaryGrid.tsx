import React, { useState, useMemo, useCallback } from 'react';
import { GlucoseReading, UserProfile } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { TrendingUp, Target, BarChart2, Award, Info, Sparkles } from 'lucide-react';

interface StatsSummaryGridProps {
  readings: GlucoseReading[];
  profile: UserProfile;
}

export const StatsSummaryGrid: React.FC<StatsSummaryGridProps> = ({ readings, profile }) => {
  const { t, language } = useTranslation();
  const [selectedPeriod, setSelectedPeriod] = useState<number>(7);

  const periods = useMemo(() => [
    { label: t('stats_7days'), days: 7 },
    { label: t('stats_14days'), days: 14 },
    { label: t('stats_30days'), days: 30 },
    { label: t('stats_90days'), days: 90 },
  ], [t]);

  // Compute metrics for a given days period with useCallback
  const getPeriodStats = useCallback((daysCount: number) => {
    const cutoffMs = Date.now() - daysCount * 24 * 60 * 60 * 1000;
    const filtered = readings.filter(r => new Date(r.timestamp).getTime() >= cutoffMs);

    if (filtered.length === 0) {
      return { count: 0, avg: 0, min: 0, max: 0, tir: 0, estHbA1c: 0, estHbA1cMmol: 0 };
    }

    const count = filtered.length;
    const values = filtered.map(r => r.value);
    const sum = values.reduce((a, b) => a + b, 0);
    const avg = sum / count;
    const min = Math.min(...values);
    const max = Math.max(...values);

    const minTarget = profile?.targetRange?.min ?? 4.0;
    const maxTarget = profile?.targetRange?.max ?? 7.8;
    const inRange = filtered.filter(r => r.value >= minTarget && r.value <= maxTarget).length;
    const tir = Math.round((inRange / count) * 100);

    const avgMgDl = avg * 18;
    const estHbA1c = Math.max(4.0, parseFloat(((avgMgDl + 46.7) / 28.7).toFixed(1)));
    const estHbA1cMmol = Math.round((estHbA1c - 2.15) * 10.929); // IFCC mmol/mol

    return { count, avg: parseFloat(avg.toFixed(1)), min, max, tir, estHbA1c, estHbA1cMmol };
  }, [readings, profile?.targetRange?.min, profile?.targetRange?.max]);

  const currentStats = useMemo(() => getPeriodStats(selectedPeriod), [getPeriodStats, selectedPeriod]);

  return (
    <div id="stats-summary-grid-card" className="card-3d bg-white dark:bg-[#111e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-md dark:shadow-xl transition-colors">
      {/* Header & Period Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <span>{t('stats_title')}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('stats_subtitle')}</p>
        </div>

        {/* Period Pills */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {periods.map(p => (
            <button
              key={p.days}
              onClick={() => setSelectedPeriod(p.days)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                selectedPeriod === p.days
                  ? 'bg-teal-600 dark:bg-teal-500 text-white dark:text-slate-950 shadow-md shadow-teal-500/20'
                  : 'bg-slate-100 dark:bg-slate-900/80 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-slate-200 dark:border-slate-800'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary 4 Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {/* Card 1: Avg Glucose */}
        <div className="tile-3d bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-xs font-medium">{t('stats_avg_glucose')}</span>
            <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{currentStats.avg || '—'}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{t('mmol_l')}</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {t('min')}: {currentStats.min} / {t('max')}: {currentStats.max}
          </p>
        </div>

        {/* Card 2: Time in Range (TIR) */}
        <div className="tile-3d bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-xs font-medium">{t('stats_tir')}</span>
            <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">{currentStats.tir}%</span>
          </div>
          {/* Progress bar */}
          <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-emerald-500 dark:bg-emerald-400 h-full rounded-full transition-all duration-500" style={{ width: `${currentStats.tir}%` }} />
          </div>
        </div>

        {/* Card 3: Total Readings */}
        <div className="tile-3d bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-xs font-medium">{t('stats_readings_count')}</span>
            <BarChart2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-extrabold text-slate-900 dark:text-white">{currentStats.count}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{t('stats_entries')}</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            ~{(currentStats.count / selectedPeriod).toFixed(1)} {t('stats_per_day')}
          </p>
        </div>

        {/* Card 4: Estimated HbA1c */}
        <div className="tile-3d bg-slate-50 dark:bg-[#091117] border border-teal-500/40 dark:border-teal-500/30 rounded-2xl p-4 relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-xs font-medium flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              {t('stats_est_hba1c')}
            </span>
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-extrabold text-amber-700 dark:text-amber-300">{currentStats.estHbA1c}%</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">({currentStats.estHbA1cMmol} mmol/mol)</span>
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1">
            <Info className="w-3 h-3 text-slate-400" /> {t('stats_calc_value')}
          </p>
        </div>
      </div>

      {/* Grid of All Periods Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold">
              <th className="pb-3 pl-2">{t('stats_date_range')}</th>
              <th className="pb-3 text-center">{t('stats_readings_count')}</th>
              <th className="pb-3 text-center">{t('stats_avg_glucose')}</th>
              <th className="pb-3 text-center">{t('stats_tir')}</th>
              <th className="pb-3 text-center pr-2">{t('stats_est_hba1c')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
            {periods.map(p => {
              const stats = getPeriodStats(p.days);
              const isSelected = selectedPeriod === p.days;
              return (
                <tr 
                  key={p.days} 
                  onClick={() => setSelectedPeriod(p.days)}
                  className={`cursor-pointer transition ${isSelected ? 'bg-teal-50 dark:bg-teal-500/10 font-medium' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'}`}
                >
                  <td className="py-3 pl-2 font-semibold text-slate-900 dark:text-slate-200">
                    {language === 'ru' ? `Последние ${p.days} дней` : `Last ${p.days} days`}
                  </td>
                  <td className="py-3 text-center text-slate-600 dark:text-slate-400">{stats.count}</td>
                  <td className="py-3 text-center font-bold text-slate-900 dark:text-white">{stats.avg} {t('mmol_l')}</td>
                  <td className="py-3 text-center">
                    <span className={`px-2 py-0.5 rounded-full font-bold ${
                      stats.tir >= 70 ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300' : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                    }`}>
                      {stats.tir}%
                    </span>
                  </td>
                  <td className="py-3 text-center pr-2 text-amber-800 dark:text-amber-300 font-semibold">{stats.estHbA1c}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

