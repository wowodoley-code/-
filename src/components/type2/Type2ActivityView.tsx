import React, { useState, useEffect, useMemo } from 'react';
import { UserProfile, SportActivityLog } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  Dumbbell, 
  Plus, 
  Trash2, 
  Flame, 
  Footprints, 
  Clock, 
  Calendar, 
  Info,
  CheckCircle2,
  Heart
} from 'lucide-react';
import { 
  loadSportActivities, 
  saveSportActivity, 
  deleteSportActivity 
} from '../calories/calorieStorage';

interface Type2ActivityViewProps {
  profile: UserProfile;
  isLight?: boolean;
}

interface ActivityTypeOption {
  key: string;
  nameRu: string;
  nameEn: string;
  met: number;
  iconName: string;
}

const ACTIVITY_TYPES: ActivityTypeOption[] = [
  { key: 'walking_calm', nameRu: 'Спокойная ходьба / Прогулка', nameEn: 'Calm Walking', met: 2.8, iconName: 'Footprints' },
  { key: 'walking_brisk', nameRu: 'Быстрая оздоровительная ходьба', nameEn: 'Brisk Walking', met: 4.3, iconName: 'Footprints' },
  { key: 'home_fitness', nameRu: 'Гимнастика / ЛФК / Растяжка', nameEn: 'Light Gymnastics / PT', met: 3.0, iconName: 'Heart' },
  { key: 'cycling', nameRu: 'Велосипед / Велотренажер', nameEn: 'Cycling / Stationary bike', met: 5.5, iconName: 'Dumbbell' },
  { key: 'swimming', nameRu: 'Плавание', nameEn: 'Swimming', met: 6.0, iconName: 'Heart' },
  { key: 'gardening', nameRu: 'Работа в саду / Домашние дела', nameEn: 'Gardening / Chores', met: 3.5, iconName: 'Footprints' },
  { key: 'other', nameRu: 'Другая физическая активность', nameEn: 'Other Activity', met: 3.5, iconName: 'Dumbbell' },
];

export const Type2ActivityView: React.FC<Type2ActivityViewProps> = ({
  profile,
  isLight = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [activities, setActivities] = useState<SportActivityLog[]>(() => loadSportActivities());
  const [showAddForm, setShowAddForm] = useState(false);

  // Form
  const [selectedTypeKey, setSelectedTypeKey] = useState<string>('walking_calm');
  const [durationMinStr, setDurationMinStr] = useState('30');
  const [stepsStr, setStepsStr] = useState('');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeStr, setTimeStr] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [notes, setNotes] = useState('');

  // Sync listener
  useEffect(() => {
    const handleStorageChange = () => {
      setActivities(loadSportActivities());
    };
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('diaba:sport-activities-changed', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('diaba:sport-activities-changed', handleStorageChange);
    };
  }, []);

  const sortedActivities = useMemo(() => {
    return [...activities].sort((a, b) => new Date(b.date || b.timestamp || 0).getTime() - new Date(a.date || a.timestamp || 0).getTime());
  }, [activities]);

  // Today's summary
  const todaySummary = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayList = activities.filter((a) => (a.date ? a.date === todayStr : a.timestamp?.startsWith(todayStr)));

    const totalMin = todayList.reduce((acc, a) => acc + (a.durationMinutes || 0), 0);
    const totalKcal = todayList.reduce((acc, a) => acc + (a.burnedCalories || 0), 0);
    const totalSteps = todayList.reduce((acc, a) => acc + (a.steps || 0), 0);

    return {
      count: todayList.length,
      totalMin,
      totalKcal,
      totalSteps,
    };
  }, [activities]);

  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    const duration = parseInt(durationMinStr) || 0;
    if (duration <= 0) return;

    const actType = ACTIVITY_TYPES.find((t) => t.key === selectedTypeKey) || ACTIVITY_TYPES[0];
    const weight = profile.weight || 74;
    // Calorie formula: (MET * 3.5 * weightKg / 200) * durationMinutes
    const burnedCalories = Math.round(((actType.met * 3.5 * weight) / 200) * duration);
    const steps = parseInt(stepsStr) || undefined;

    const newRec: SportActivityLog = {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      activityKey: actType.key,
      activityName: isRu ? actType.nameRu : actType.nameEn,
      durationMinutes: duration,
      burnedCalories,
      steps,
      date: dateStr,
      notes: notes.trim() || undefined,
      timestamp: new Date(`${dateStr}T${timeStr}:00`).toISOString(),
    };

    saveSportActivity(newRec);
    setActivities(loadSportActivities());

    setDurationMinStr('30');
    setStepsStr('');
    setNotes('');
    setShowAddForm(false);
  };

  const handleDelete = (id: string) => {
    deleteSportActivity(id);
    setActivities(loadSportActivities());
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-transparent border border-amber-500/20">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <Dumbbell className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {isRu ? 'Физическая активность и ходьба' : 'Physical Activity & Steps'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isRu
              ? 'Работающие мышцы утилизируют глюкозу напрямую. Даже 20-30 минут спокойной ходьбы в день снижают уровень сахара.'
              : 'Active muscles absorb glucose directly from the bloodstream. 20-30 min of walking significantly lowers blood sugar.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="px-5 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition flex items-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>{isRu ? 'Записать активность' : 'Log Activity'}</span>
        </button>
      </div>

      {/* Add Activity Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddActivity}
          className="p-5 sm:p-6 rounded-3xl border border-amber-500/40 bg-white dark:bg-[#0c141d] shadow-xl space-y-4 animate-fade-in"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isRu ? 'Новая активность' : 'New Activity Entry'}
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {isRu ? 'Скрыть' : 'Close'}
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isRu ? 'Вид активности' : 'Activity Type'}
            </label>
            <select
              value={selectedTypeKey}
              onChange={(e) => setSelectedTypeKey(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:border-amber-500 transition cursor-pointer"
            >
              {ACTIVITY_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {isRu ? t.nameRu : t.nameEn} (MET {t.met})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Длительность (минут) *' : 'Duration (minutes) *'}
              </label>
              <input
                type="number"
                value={durationMinStr}
                onChange={(e) => setDurationMinStr(e.target.value)}
                placeholder="30"
                min="1"
                max="600"
                required
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Шаги (если известно)' : 'Steps (optional)'}
              </label>
              <input
                type="number"
                value={stepsStr}
                onChange={(e) => setStepsStr(e.target.value)}
                placeholder="3500"
                className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isRu ? 'Дата' : 'Date'}
                </label>
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full px-2 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {isRu ? 'Время' : 'Time'}
                </label>
                <input
                  type="time"
                  value={timeStr}
                  onChange={(e) => setTimeStr(e.target.value)}
                  className="w-full px-2 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isRu ? 'Заметка / Самочувствие (необязательно)' : 'Note (optional)'}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isRu ? 'Например: прогулка в парке после обеда, легко и комфортно' : 'e.g. park walk after lunch'}
              className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800/60"
            >
              {isRu ? 'Отмена' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-black text-xs hover:brightness-110 transition shadow-md shadow-amber-500/20 cursor-pointer"
            >
              {isRu ? 'Сохранить активность' : 'Save Activity'}
            </button>
          </div>
        </form>
      )}

      {/* Today's KPI Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {isRu ? 'Время движения сегодня' : 'Time Today'}
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-900 dark:text-white">{todaySummary.totalMin}</span>
            <span className="text-xs text-slate-500">мин</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-1">
          <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            {isRu ? 'Сожжено калорий' : 'Burned Calories'}
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-amber-600 dark:text-amber-400">~{todaySummary.totalKcal}</span>
            <span className="text-xs text-amber-700/70 dark:text-amber-400/70">ккал</span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {isRu ? 'Шаги за день' : 'Steps Today'}
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {todaySummary.totalSteps > 0 ? todaySummary.totalSteps.toLocaleString() : '—'}
            </span>
            {todaySummary.totalSteps > 0 && <span className="text-xs text-slate-500">шагов</span>}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {isRu ? 'Сессий активности' : 'Sessions'}
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-black text-slate-900 dark:text-white">{todaySummary.count}</span>
          </div>
        </div>
      </div>

      {/* History List */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isRu ? 'История активности' : 'Activity History'}
        </h3>

        {sortedActivities.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
            {isRu ? 'Записей активности пока нет. Начните с легкой 20-минутной прогулки!' : 'No activity logged yet.'}
          </div>
        ) : (
          <div className="space-y-2">
            {sortedActivities.map((act) => {
              const d = new Date(act.date || act.timestamp || 0);
              const dateText = d.toLocaleDateString(isRu ? 'ru-RU' : 'en-US', {
                day: 'numeric',
                month: 'short',
              });

              return (
                <div
                  key={act.id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 transition hover:border-amber-500/30"
                >
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      {act.activityName || (isRu ? 'Физическая активность' : 'Activity')}
                    </span>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                      <span>{dateText}</span>
                      <span>•</span>
                      <span className="font-bold text-slate-700 dark:text-slate-300">{act.durationMinutes} мин</span>
                      {act.burnedCalories && (
                        <>
                          <span>•</span>
                          <span className="text-amber-600 dark:text-amber-400 font-bold">~{act.burnedCalories} ккал</span>
                        </>
                      )}
                      {act.steps && (
                        <>
                          <span>•</span>
                          <span>{act.steps.toLocaleString()} шагов</span>
                        </>
                      )}
                      {act.notes && (
                        <>
                          <span>•</span>
                          <span className="italic text-slate-600 dark:text-slate-300">«{act.notes}»</span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(act.id)}
                    className="p-2 text-slate-400 hover:text-rose-500 transition rounded-xl hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Safe advice */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {isRu ? 'Важно для безопасности:' : 'Safety tip:'}{' '}
          </span>
          {isRu
            ? 'Прогулка через 30-40 минут после основного приема пищи особенно эффективна для сглаживания сахара. При сахаре выше 14 ммоль/л или выраженной слабости отложите нагрузку.'
            : 'A walk 30-40 minutes after a meal helps flatten glucose spikes. Postpone intense exercise if blood sugar exceeds 14 mmol/L.'}
        </div>
      </div>
    </div>
  );
};
