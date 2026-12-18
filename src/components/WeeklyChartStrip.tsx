import React, { useMemo } from 'react';
import { GlucoseReading, UserProfile } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { Check, ArrowDown, ArrowUp, Calendar } from 'lucide-react';

interface WeeklyChartStripProps {
  readings: GlucoseReading[];
  profile: UserProfile;
}

export const WeeklyChartStrip: React.FC<WeeklyChartStripProps> = ({ readings, profile }) => {
  const { t, language } = useTranslation();

  const dayNamesRu = useMemo(() => ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'], []);
  const dayNamesEn = useMemo(() => ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], []);
  const dayNames = language === 'ru' ? dayNamesRu : dayNamesEn;

  const { days, todayStr, dayReadingsMap } = useMemo(() => {
    const today = new Date();
    const todayStr = today.toDateString();
    const daysArr = Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() - (6 - i));
      return d;
    });

    const dayReadingsMap: Record<string, GlucoseReading[]> = {};
    for (const d of daysArr) {
      dayReadingsMap[d.toDateString()] = [];
    }

    for (const r of readings) {
      if (!r || !r.timestamp) continue;
      const dStr = new Date(r.timestamp).toDateString();
      if (dayReadingsMap[dStr]) {
        dayReadingsMap[dStr].push(r);
      }
    }

    return { days: daysArr, todayStr, dayReadingsMap };
  }, [readings]);

  // Calculate weekly breakdown stats
  const { lowCount, highCount, targetCount } = useMemo(() => {
    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const weekReadings = readings.filter((r) => new Date(r.timestamp).getTime() >= sevenDaysAgo);

    const low = weekReadings.filter((r) => r.value < profile.hypoThreshold).length;
    const high = weekReadings.filter((r) => r.value > profile.hyperThreshold).length;
    const target = weekReadings.filter((r) => r.value >= profile.hypoThreshold && r.value <= profile.hyperThreshold).length;

    return { lowCount: low, highCount: high, targetCount: target };
  }, [readings, profile.hypoThreshold, profile.hyperThreshold]);

  return (
    <div className="card-3d bg-white dark:bg-[#111e28] border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-sm dark:shadow-xl transition-colors">
      {/* Title */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-teal-500/10 dark:bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
            <Calendar className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">{t('weekly_title')}</h3>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">{t('weekly_subtitle')}</span>
      </div>

      {/* Contour-style Timeline SVG Graphic */}
      <div className="relative w-full h-24 bg-gradient-to-b from-slate-50 to-white dark:from-[#091117] dark:to-[#0c161f] rounded-2xl p-2.5 border border-slate-200 dark:border-slate-800/80 shadow-inner overflow-hidden flex flex-col justify-between">
        {/* Days Header */}
        <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-500 dark:text-slate-400 z-10 border-b border-slate-200/80 dark:border-slate-800/50 pb-1">
          {days.map((dateObj, idx) => {
            const isToday = dateObj.toDateString() === todayStr;
            const dayName = dayNames[dateObj.getDay()];
            return (
              <div
                key={idx}
                className={`py-0.5 rounded transition-colors ${
                  isToday
                    ? 'bg-teal-500/15 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300 font-black border border-teal-500/30'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {dayName}
              </div>
            );
          })}
        </div>

        {/* Graph area with target band overlay */}
        <div className="relative flex-1 my-1">
          {/* Target green band overlay */}
          <div 
            className="absolute left-0 right-0 bg-emerald-500/10 dark:bg-teal-500/10 border-y border-emerald-500/25 dark:border-teal-500/30 pointer-events-none"
            style={{ top: '25%', bottom: '25%' }}
          />

          {/* Render points for each day */}
          <div className="grid grid-cols-7 h-full items-center relative z-10">
            {days.map((dateObj, idx) => {
              const dateStr = dateObj.toDateString();
              const dayReadings = dayReadingsMap[dateStr] || [];
              
              if (dayReadings.length === 0) {
                return (
                  <div key={idx} className="flex justify-center items-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700/80 border border-slate-300 dark:border-transparent" />
                  </div>
                );
              }

              const latestOfDay = dayReadings[0];
              const val = latestOfDay.value;
              const isLow = val < profile.hypoThreshold;
              const isHigh = val > profile.hyperThreshold;

              let dotColor = "bg-teal-600 dark:bg-teal-400 shadow-[0_0_8px_rgba(13,148,136,0.45)] ring-2 ring-white dark:ring-slate-900";
              if (isLow) dotColor = "bg-rose-600 dark:bg-rose-500 shadow-[0_0_8px_rgba(225,29,72,0.45)] ring-2 ring-white dark:ring-slate-900";
              else if (isHigh) dotColor = "bg-amber-500 dark:bg-amber-400 shadow-[0_0_8px_rgba(217,119,6,0.45)] ring-2 ring-white dark:ring-slate-900";

              return (
                <div key={idx} className="flex flex-col justify-center items-center group relative cursor-pointer">
                  <div className={`w-3 h-3 rounded-full ${dotColor} transition-transform group-hover:scale-125`} />
                  <span className="text-[9px] font-bold text-slate-800 dark:text-slate-200 mt-0.5">{val.toFixed(1)}</span>
                  
                  {/* Tooltip on hover */}
                  <div className="absolute bottom-full mb-1.5 hidden group-hover:flex flex-col items-center z-30 pointer-events-none">
                    <div className="bg-slate-900 dark:bg-slate-800 text-white text-[10px] px-2.5 py-1 rounded-lg border border-slate-700 whitespace-nowrap shadow-xl font-semibold">
                      {val} {t('mmol_l')} ({latestOfDay.mealContext})
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Weekly Breakdown Bar (Low / Target / High) */}
      <div className="mt-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-semibold">
          {/* Low */}
          <div className="bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-rose-800 dark:text-rose-300 rounded-xl p-2.5 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <ArrowDown className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span className="truncate font-semibold">{t('weekly_below')}</span>
            </div>
            <span className="text-sm font-black bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 px-2.5 py-0.5 rounded-lg border border-rose-300 dark:border-rose-500/30 shrink-0">
              {lowCount}
            </span>
          </div>

          {/* In Target */}
          <div className="bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-300 rounded-xl p-2.5 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 stroke-[2.5]" />
              <span className="truncate font-semibold">{t('weekly_target')}</span>
            </div>
            <span className="text-sm font-black bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 px-2.5 py-0.5 rounded-lg border border-emerald-300 dark:border-emerald-500/30 shrink-0">
              {targetCount}
            </span>
          </div>

          {/* High */}
          <div className="bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 text-amber-900 dark:text-amber-300 rounded-xl p-2.5 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <ArrowUp className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate font-semibold">{t('weekly_above')}</span>
            </div>
            <span className="text-sm font-black bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 px-2.5 py-0.5 rounded-lg border border-amber-300 dark:border-amber-500/30 shrink-0">
              {highCount}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

