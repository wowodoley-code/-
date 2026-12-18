import React, { useState, useMemo } from 'react';
import { GlucoseReading, FoodLog, UserProfile } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Activity, 
  Utensils, 
  Dumbbell, 
  Sparkles, 
  ShieldCheck, 
  Heart,
  Clock 
} from 'lucide-react';
import { loadWeightRecords, loadSportActivities } from '../calories/calorieStorage';
import { loadMedicationLogs, loadWellbeingLogs } from '../../services/type2StorageService';

interface Type2CalendarViewProps {
  glucoseReadings: GlucoseReading[];
  foodLogs: FoodLog[];
  profile: UserProfile;
  isLight?: boolean;
}

export const Type2CalendarView: React.FC<Type2CalendarViewProps> = ({
  glucoseReadings,
  foodLogs,
  profile,
  isLight = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [currentMonthDate, setCurrentMonthDate] = useState(() => new Date());
  const [selectedDateStr, setSelectedDateStr] = useState(() => new Date().toISOString().slice(0, 10));

  const allWeights = useMemo(() => loadWeightRecords(), []);
  const allActivities = useMemo(() => loadSportActivities(), []);
  const allMeds = useMemo(() => loadMedicationLogs(), []);
  const allWellbeing = useMemo(() => loadWellbeingLogs(), []);

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();

  const monthName = currentMonthDate.toLocaleDateString(isRu ? 'ru-RU' : 'en-US', {
    month: 'long',
    year: 'numeric',
  });

  const handlePrevMonth = () => {
    setCurrentMonthDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonthDate(new Date(year, month + 1, 1));
  };

  // Calendar days grid
  const daysGrid = useMemo(() => {
    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 = Sun
    // Convert to Monday = 0
    const startOffset = firstDayIndex === 0 ? 6 : firstDayIndex - 1;

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days = [];

    // Empty lead slots
    for (let i = 0; i < startOffset; i++) {
      days.push(null);
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      
      const hasGlucose = glucoseReadings.some((r) => r.timestamp.startsWith(dateStr));
      const hasFood = foodLogs.some((f) => f.timestamp.startsWith(dateStr));
      const hasActivity = allActivities.some((a) => (a.date ? a.date === dateStr : a.timestamp?.startsWith(dateStr)));
      const hasWeight = allWeights.some((w) => (w.date ? w.date === dateStr : w.timestamp?.startsWith(dateStr)));
      const hasMeds = allMeds.some((m) => (m.date ? m.date === dateStr : m.timestamp?.startsWith(dateStr)));
      const hasWellbeing = allWellbeing.some((wb) => (wb.date ? wb.date === dateStr : wb.timestamp?.startsWith(dateStr)));

      days.push({
        dayNum: d,
        dateStr,
        hasGlucose,
        hasFood,
        hasActivity,
        hasWeight,
        hasMeds,
        hasWellbeing,
      });
    }

    return days;
  }, [year, month, glucoseReadings, foodLogs, allActivities, allWeights, allMeds, allWellbeing]);

  // Selected Day Details Dossier
  const selectedDayData = useMemo(() => {
    const readings = glucoseReadings.filter((r) => r.timestamp.startsWith(selectedDateStr));
    const foods = foodLogs.filter((f) => f.timestamp.startsWith(selectedDateStr));
    const activities = allActivities.filter((a) => (a.date ? a.date === selectedDateStr : a.timestamp?.startsWith(selectedDateStr)));
    const weights = allWeights.filter((w) => (w.date ? w.date === selectedDateStr : w.timestamp?.startsWith(selectedDateStr)));
    const meds = allMeds.filter((m) => (m.date ? m.date === selectedDateStr : m.timestamp?.startsWith(selectedDateStr)));
    const wellbeing = allWellbeing.filter((wb) => (wb.date ? wb.date === selectedDateStr : wb.timestamp?.startsWith(selectedDateStr)));

    return {
      readings,
      foods,
      activities,
      weights,
      meds,
      wellbeing,
    };
  }, [selectedDateStr, glucoseReadings, foodLogs, allActivities, allWeights, allMeds, allWellbeing]);

  const weekDayLabels = isRu
    ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Calendar Header Card */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-teal-500" />
            <h2 className="text-base font-black text-slate-900 dark:text-white capitalize">
              {monthName}
            </h2>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCurrentMonthDate(new Date());
                setSelectedDateStr(new Date().toISOString().slice(0, 10));
              }}
              className="px-3 py-1 rounded-xl text-xs font-bold text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 transition cursor-pointer"
            >
              {isRu ? 'Сегодня' : 'Today'}
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-500 inline-block" /> {isRu ? 'Глюкоза' : 'Glucose'}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> {isRu ? 'Питание' : 'Food'}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> {isRu ? 'Активность' : 'Activity'}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block" /> {isRu ? 'Вес' : 'Weight'}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" /> {isRu ? 'Лекарства' : 'Meds'}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-pink-500 inline-block" /> {isRu ? 'Самочувствие' : 'Wellbeing'}
          </span>
        </div>

        {/* Day names */}
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-slate-400">
          {weekDayLabels.map((w, idx) => (
            <div key={idx} className="py-1">
              {w}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1">
          {daysGrid.map((cell, idx) => {
            if (!cell) {
              return <div key={`empty_${idx}`} className="h-16 rounded-xl bg-transparent" />;
            }

            const isSelected = cell.dateStr === selectedDateStr;
            const isToday = cell.dateStr === new Date().toISOString().slice(0, 10);

            return (
              <button
                type="button"
                key={cell.dateStr}
                onClick={() => setSelectedDateStr(cell.dateStr)}
                className={`h-16 rounded-2xl p-1.5 flex flex-col justify-between transition cursor-pointer border ${
                  isSelected
                    ? 'border-teal-500 bg-teal-500/15 ring-2 ring-teal-500/30'
                    : isToday
                    ? 'border-teal-500/40 bg-teal-500/5'
                    : 'border-slate-100 dark:border-slate-800/60 bg-slate-50 dark:bg-[#091118] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span
                  className={`text-xs font-bold ${
                    isSelected ? 'text-teal-700 dark:text-teal-300' : isToday ? 'text-teal-500' : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {cell.dayNum}
                </span>

                {/* Dot Indicators */}
                <div className="flex flex-wrap gap-1 justify-center items-center">
                  {cell.hasGlucose && <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />}
                  {cell.hasFood && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                  {cell.hasActivity && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                  {cell.hasWeight && <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />}
                  {cell.hasMeds && <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />}
                  {cell.hasWellbeing && <span className="w-1.5 h-1.5 rounded-full bg-pink-500" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dossier of the Selected Date */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            {isRu ? 'Сводка за' : 'Summary for'}{' '}
            {new Date(selectedDateStr).toLocaleDateString(isRu ? 'ru-RU' : 'en-US', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </h3>
        </div>

        <div className="space-y-4 text-xs">
          {/* Glucose Readings */}
          {selectedDayData.readings.length > 0 && (
            <div className="space-y-1.5">
              <span className="font-bold text-teal-600 dark:text-teal-400 flex items-center gap-1">
                <Activity className="w-3.5 h-3.5" />
                {isRu ? 'Замеры глюкозы:' : 'Glucose readings:'}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {selectedDayData.readings.map((r) => (
                  <div key={r.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-black text-slate-900 dark:text-white">{r.value.toFixed(1)} ммоль/л</span>
                    <span className="text-slate-500">{new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Meals */}
          {selectedDayData.foods.length > 0 && (
            <div className="space-y-1.5">
              <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Utensils className="w-3.5 h-3.5" />
                {isRu ? 'Приемы пищи:' : 'Meals:'}
              </span>
              <div className="space-y-1.5">
                {selectedDayData.foods.map((f) => (
                  <div key={f.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">{f.foodName}</span>
                    <span className="text-slate-500">
                      {(f.totalXE ?? f.breadUnits ?? ((f.carbsGrams || 0) / 12)).toFixed(1)} ХЕ • {f.totalCalories ?? f.calories ?? 0} ккал
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Activities */}
          {selectedDayData.activities.length > 0 && (
            <div className="space-y-1.5">
              <span className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <Dumbbell className="w-3.5 h-3.5" />
                {isRu ? 'Физическая активность:' : 'Activity:'}
              </span>
              <div className="space-y-1.5">
                {selectedDayData.activities.map((a) => (
                  <div key={a.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">{a.activityName}</span>
                    <span className="text-slate-500">{a.durationMinutes} мин • ~{a.burnedCalories} ккал</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Meds */}
          {selectedDayData.meds.length > 0 && (
            <div className="space-y-1.5">
              <span className="font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                {isRu ? 'Принятые лекарства:' : 'Medications taken:'}
              </span>
              <div className="flex flex-wrap gap-2">
                {selectedDayData.meds.map((m) => (
                  <span key={m.id} className="px-3 py-1 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-700 dark:text-sky-300 font-bold">
                    ✓ {m.name} ({m.time})
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* If no events on this day */}
          {selectedDayData.readings.length === 0 &&
            selectedDayData.foods.length === 0 &&
            selectedDayData.activities.length === 0 &&
            selectedDayData.meds.length === 0 && (
              <div className="p-6 text-center text-slate-400">
                {isRu ? 'В этот день не было записанных событий' : 'No recorded events on this date'}
              </div>
            )}
        </div>
      </div>
    </div>
  );
};
