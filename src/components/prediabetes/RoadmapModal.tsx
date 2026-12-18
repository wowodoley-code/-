import React, { useState } from 'react';
import { 
  X, 
  CheckCircle2, 
  Circle, 
  Sparkles, 
  Calendar, 
  Award, 
  ChevronRight, 
  Footprints, 
  Apple, 
  Moon, 
  FileCheck, 
  Smile
} from 'lucide-react';
import { RoadmapDay, toggleRoadmapDay, getLocalizedRoadmapDay } from '../../data/prediabetesData';
import { useTranslation } from '../../i18n/LanguageContext';

interface RoadmapModalProps {
  isOpen: boolean;
  onClose: () => void;
  roadmap: RoadmapDay[];
  onUpdateRoadmap: (updated: RoadmapDay[]) => void;
}

export const RoadmapModal: React.FC<RoadmapModalProps> = ({
  isOpen,
  onClose,
  roadmap,
  onUpdateRoadmap,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';
  const [selectedWeek, setSelectedWeek] = useState<number>(1);

  if (!isOpen) return null;

  const completedCount = roadmap.filter((d) => d.isCompleted).length;
  const progressPercent = Math.round((completedCount / roadmap.length) * 100);

  const handleToggleDay = (dayNumber: number) => {
    const updated = toggleRoadmapDay(dayNumber);
    onUpdateRoadmap(updated);
  };

  const getWeekDays = (weekNum: number) => {
    const start = (weekNum - 1) * 7 + 1;
    const end = weekNum === 4 ? 30 : weekNum * 7;
    return roadmap.filter((d) => d.dayNumber >= start && d.dayNumber <= end);
  };

  const getCategoryIcon = (cat: RoadmapDay['category']) => {
    switch (cat) {
      case 'nutrition':
        return <Apple className="w-4 h-4 text-emerald-500" />;
      case 'activity':
        return <Footprints className="w-4 h-4 text-sky-500" />;
      case 'sleep':
        return <Moon className="w-4 h-4 text-indigo-400" />;
      case 'checkup':
        return <FileCheck className="w-4 h-4 text-amber-500" />;
      default:
        return <Smile className="w-4 h-4 text-teal-400" />;
    }
  };

  const getCategoryLabel = (cat: RoadmapDay['category']) => {
    if (isRu) {
      switch (cat) {
        case 'nutrition': return 'Питание';
        case 'activity': return 'Активность';
        case 'sleep': return 'Сон';
        case 'checkup': return 'Чек-ап';
        default: return 'Привычки';
      }
    }
    return cat;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn overflow-y-auto">
      <div 
        id="prediabetes-roadmap-modal"
        className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto text-slate-900 dark:text-slate-100"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-teal-500/15 text-teal-500 flex items-center justify-center font-bold">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">
                {isRu ? '30-дневный маршрут профилактики' : '30-Day Prevention Roadmap'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isRu ? 'Микро-привычки, шаг за шагом восстанавливающие метаболизм' : 'Micro-habits transforming metabolic health step by step'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Overall Progress Banner */}
        <div className="px-6 pt-4 pb-2">
          <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-500/15 via-emerald-500/10 to-teal-500/15 border border-teal-500/30 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-teal-500 text-slate-950 flex items-center justify-center font-black text-sm shadow-md shadow-teal-500/20">
                {progressPercent}%
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {isRu
                    ? `Выполнено ${completedCount} из 30 дней маршрута`
                    : `Completed ${completedCount} of 30 days of the roadmap`}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {completedCount === 0 && (isRu ? 'Начните с первой микро-привычки сегодня — сделайте первый шаг!' : 'Start with the first micro-habit today — take your first step!')}
                  {completedCount > 0 && completedCount < 14 && (isRu ? 'Отличный старт! Ваш клеточный метаболизм уже адаптируется.' : 'Great start! Your cellular metabolism is already adapting.')}
                  {completedCount >= 14 && completedCount < 30 && (isRu ? 'Более половины пути пройдено! Чувствительность к инсулину уверенно восстанавливается.' : 'Past the halfway mark! Insulin sensitivity is steadily rebounding.')}
                  {completedCount === 30 && (isRu ? 'Великолепно! Вы успешно завершили полную 30-дневную программу профилактики!' : 'Outstanding! You have completed the full 30-day prevention program!')}
                </div>
              </div>
            </div>

            {/* Progress bar */}
            <div className="w-full sm:w-48 bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
              <div 
                className="bg-gradient-to-r from-teal-500 to-emerald-400 h-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Week Selector Tabs */}
        <div className="px-6 py-2">
          <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700/60 text-xs font-bold">
            {[
              { num: 1, label: isRu ? 'Неделя 1' : 'Week 1', title: isRu ? 'Вода и питание' : 'Water & Nutrition' },
              { num: 2, label: isRu ? 'Неделя 2' : 'Week 2', title: isRu ? 'Движение и тарелка' : 'Movement & Plate' },
              { num: 3, label: isRu ? 'Неделя 3' : 'Week 3', title: isRu ? 'Сон и стресс' : 'Sleep & Stress' },
              { num: 4, label: isRu ? 'Неделя 4' : 'Week 4', title: isRu ? 'Итоги и чек-ап' : 'Final & Checkup' },
            ].map((w) => (
              <button
                key={w.num}
                type="button"
                onClick={() => setSelectedWeek(w.num)}
                className={`py-2 px-1 text-center rounded-xl transition cursor-pointer ${
                  selectedWeek === w.num
                    ? 'bg-white dark:bg-slate-900 text-teal-600 dark:text-teal-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <div>{w.label}</div>
                <div className="text-[10px] opacity-70 font-normal hidden sm:block">{w.title}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Days List for Selected Week */}
        <div className="p-6 overflow-y-auto space-y-3 flex-1 text-sm">
          {getWeekDays(selectedWeek).map((day) => {
            const localizedDay = getLocalizedRoadmapDay(day, language);
            return (
              <div
                key={day.dayNumber}
                onClick={() => handleToggleDay(day.dayNumber)}
                className={`p-4 rounded-2xl border transition cursor-pointer flex items-start gap-3.5 select-none ${
                  day.isCompleted
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 hover:border-teal-500/50'
                }`}
              >
                {/* Checkbox */}
                <button
                  type="button"
                  className="mt-0.5 shrink-0 text-teal-500 focus:outline-none cursor-pointer"
                >
                  {day.isCompleted ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 fill-emerald-500/20" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                  )}
                </button>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-teal-500/15 text-teal-600 dark:text-teal-400">
                      {isRu ? `День ${day.dayNumber}` : `Day ${day.dayNumber}`}
                    </span>
                    <div className="flex items-center gap-1 text-[11px] text-slate-500">
                      {getCategoryIcon(day.category)}
                      <span className="capitalize">{getCategoryLabel(day.category)}</span>
                    </div>
                  </div>

                  <h4 className={`text-sm font-bold ${day.isCompleted ? 'line-through text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                    {localizedDay.title}
                  </h4>

                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {localizedDay.description}
                  </p>

                  {/* Medical Tip */}
                  <div className="mt-2 text-[11px] text-teal-700 dark:text-teal-300/90 bg-teal-500/10 p-2.5 rounded-xl leading-relaxed">
                    💡 <span className="font-semibold">{isRu ? 'Физиология: ' : 'Physiology: '}</span>{localizedDay.tip}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
          <div className="text-xs text-slate-500">
            {isRu ? 'Нажимайте на карточки, чтобы отмечать выполненные дни' : 'Click on cards to mark completed days'}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-black transition cursor-pointer"
          >
            {isRu ? 'Готово' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
