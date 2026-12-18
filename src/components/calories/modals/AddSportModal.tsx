import React, { useState } from 'react';
import {
  Activity,
  Plus,
  Trash2,
  Clock,
  Flame,
  X,
  Sparkles,
  Info,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import { SportActivityLog } from '../../../types';
import {
  loadSportActivities,
  saveSportActivity,
  deleteSportActivity,
} from '../calorieStorage';
import { useTranslation } from '../../../i18n/LanguageContext';

interface AddSportModalProps {
  isOpen: boolean;
  onClose: () => void;
  userWeightKg?: number;
  onSportUpdated: (activities: SportActivityLog[]) => void;
  onOpenFullSportCalculator?: () => void;
}

interface SportTypeItem {
  id: string;
  name: string;
  category: string;
  met: number;
  icon: string;
}

const SPORT_CATALOG: SportTypeItem[] = [
  { id: 'walking_normal', name: 'Ходьба прогулочная (4 км/ч)', category: 'Ходьба', met: 2.8, icon: '🚶' },
  { id: 'walking_brisk', name: 'Быстрая / скандинавская ходьба', category: 'Ходьба', met: 4.5, icon: '🚶‍♂️' },
  { id: 'running_light', name: 'Бег трусцой (легкий, 8 км/ч)', category: 'Бег', met: 7.0, icon: '🏃' },
  { id: 'running_fast', name: 'Бег умеренный/быстрый (10-12 км/ч)', category: 'Бег', met: 9.8, icon: '🏃‍♂️' },
  { id: 'cycling', name: 'Велосипед / велотренажер', category: 'Кардио', met: 6.0, icon: '🚴' },
  { id: 'swimming', name: 'Плавание (брасс / кроль)', category: 'Кардио', met: 6.0, icon: '🏊' },
  { id: 'gym_strength', name: 'Силовая тренировка / Зал', category: 'Силовые', met: 5.0, icon: '🏋️' },
  { id: 'fitness_aerobics', name: 'Фитнес / Аэробика / Танцы', category: 'Кардио', met: 5.5, icon: '💃' },
  { id: 'yoga_pilates', name: 'Йога / Пилатес / Растяжка', category: 'Гибкость', met: 2.8, icon: '🧘' },
  { id: 'housework_gardening', name: 'Домашняя уборка / Сад', category: 'Быт', met: 3.0, icon: '🧹' },
  { id: 'sports_football', name: 'Футбол / Баскетбол / Волейбол', category: 'Игры', met: 7.5, icon: '⚽' },
  { id: 'table_tennis', name: 'Настольный теннис / Бадминтон', category: 'Игры', met: 4.2, icon: '🏓' },
];

const DURATION_PRESETS = [15, 30, 45, 60, 90];

export const AddSportModal: React.FC<AddSportModalProps> = ({
  isOpen,
  onClose,
  userWeightKg = 78,
  onSportUpdated,
  onOpenFullSportCalculator,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';

  const sportCatalog = isEn ? [
    { id: 'walking_normal', name: 'Walking (casual, 4 km/h)', category: 'Walking', met: 2.8, icon: '🚶' },
    { id: 'walking_brisk', name: 'Brisk / Nordic walking', category: 'Walking', met: 4.5, icon: '🚶‍♂️' },
    { id: 'running_light', name: 'Light jogging (8 km/h)', category: 'Running', met: 7.0, icon: '🏃' },
    { id: 'running_fast', name: 'Moderate/Fast running (10-12 km/h)', category: 'Running', met: 9.8, icon: '🏃‍♂️' },
    { id: 'cycling', name: 'Cycling / Exercise bike', category: 'Cardio', met: 6.0, icon: '🚴' },
    { id: 'swimming', name: 'Swimming (breaststroke/freestyle)', category: 'Cardio', met: 6.0, icon: '🏊' },
    { id: 'gym_strength', name: 'Strength training / Gym', category: 'Strength', met: 5.0, icon: '🏋️' },
    { id: 'fitness_aerobics', name: 'Fitness / Aerobics / Dance', category: 'Cardio', met: 5.5, icon: '💃' },
    { id: 'yoga_pilates', name: 'Yoga / Pilates / Stretching', category: 'Flexibility', met: 2.8, icon: '🧘' },
    { id: 'housework_gardening', name: 'Housework / Gardening', category: 'Household', met: 3.0, icon: '🧹' },
    { id: 'sports_football', name: 'Football / Basketball / Volleyball', category: 'Sports', met: 7.5, icon: '⚽' },
    { id: 'table_tennis', name: 'Table tennis / Badminton', category: 'Sports', met: 4.2, icon: '🏓' },
  ] : SPORT_CATALOG;

  const [selectedSport, setSelectedSport] = useState<SportTypeItem>(sportCatalog[1]);
  const [duration, setDuration] = useState<number>(30);
  const [intensity, setIntensity] = useState<'low' | 'moderate' | 'high'>('moderate');
  const [notes, setNotes] = useState<string>('');
  const [time, setTime] = useState<string>(
    new Date().toLocaleTimeString(isEn ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' })
  );
  const [activities, setActivities] = useState<SportActivityLog[]>(() => loadSportActivities());

  if (!isOpen) return null;

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayActivities = activities.filter(
    (a) => (a.date || a.timestamp?.slice(0, 10)) === todayStr
  );
  const totalBurnedToday = todayActivities.reduce((s, a) => s + (a.caloriesBurned || 0), 0);

  // Intensity multiplier
  const intensityMult = intensity === 'low' ? 0.85 : intensity === 'high' ? 1.2 : 1.0;

  // Real formula: Calories = MET * weightKg * (durationMinutes / 60) * intensity
  const calculatedCalories = Math.round(
    selectedSport.met * userWeightKg * (duration / 60) * intensityMult
  );

  const hourlyBurn = Math.round(selectedSport.met * userWeightKg * intensityMult);

  const handleSave = () => {
    const newActivity: SportActivityLog = {
      id: `act_${Date.now()}`,
      date: todayStr,
      timestamp: `${todayStr}T${time}:00.000Z`,
      activityType: selectedSport.id,
      activityName: `${selectedSport.name} (${duration} мин)`,
      durationMinutes: duration,
      caloriesBurned: calculatedCalories,
      notes: notes.trim()
        ? notes.trim()
        : `Интенсивность: ${intensity === 'high' ? 'высокая' : intensity === 'low' ? 'легкая' : 'умеренная'}`,
    };

    const updated = saveSportActivity(newActivity);
    setActivities(updated);
    onSportUpdated(updated);
    onClose();
  };

  const handleDelete = (id: string) => {
    const updated = deleteSportActivity(id);
    setActivities(updated);
    onSportUpdated(updated);
  };

  return (
    <div
      id="modal-add-sport-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="modal-add-sport-content"
        className="relative w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-orange-500/10 via-amber-500/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/20 text-orange-600 dark:text-orange-400 flex items-center justify-center shadow-inner">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isEn ? 'Log Sport & Activity' : 'Запись активности и спорта'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'Calorie burn estimation & workout parameters' : 'Подсчет сожженных калорий и параметров тренировки'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Real-time Calculation Card */}
          <div className="bg-gradient-to-br from-orange-50/70 via-white to-amber-50/50 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 rounded-2xl p-5 shadow-xs dark:shadow-lg border border-orange-200/80 dark:border-slate-700/80 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-48 h-48 bg-orange-500/10 rounded-full blur-2xl pointer-events-none" />
            <div className="relative z-10 grid grid-cols-2 gap-3 text-center divide-x divide-slate-200 dark:divide-slate-700/60">
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center justify-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-orange-500 dark:text-orange-400" />
                  {isEn ? 'Burned' : 'Сожжено'}
                </span>
                <div className="text-2xl font-extrabold text-orange-600 dark:text-orange-400">
                  {calculatedCalories} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{isEn ? 'kcal' : 'ккал'}</span>
                </div>
              </div>

              <div className="space-y-1 pl-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center justify-center gap-1">
                  <Activity className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  {isEn ? 'Burn rate' : 'Темп расхода'}
                </span>
                <div className="text-2xl font-extrabold text-cyan-700 dark:text-cyan-300">
                  ~{hourlyBurn} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{isEn ? 'kcal/h' : 'ккал/ч'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Activity Selection */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {isEn ? 'Select activity type:' : 'Вид тренировки или активности:'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {sportCatalog.map((sport) => (
                <button
                  key={sport.id}
                  type="button"
                  onClick={() => setSelectedSport(sport)}
                  className={`p-2.5 rounded-xl border text-left transition flex items-center gap-2 ${
                    selectedSport.id === sport.id
                      ? 'bg-orange-50 dark:bg-orange-950/60 border-orange-500 text-orange-700 dark:text-orange-300 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="text-lg">{sport.icon}</span>
                  <div className="overflow-hidden">
                    <div className="text-xs font-bold truncate">{sport.name}</div>
                    <div className="text-[10px] text-slate-400">MET {sport.met}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Duration & Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {isEn ? 'Duration (minutes):' : 'Длительность (минут):'}
              </label>
              <span className="text-xs font-extrabold text-orange-600 dark:text-orange-400">
                {duration} {isEn ? 'min' : 'мин'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {DURATION_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDuration(p)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${
                    duration === p
                      ? 'bg-orange-600 text-white border-orange-600 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {p} {isEn ? 'm' : 'мин'}
                </button>
              ))}
            </div>

            <input
              type="range"
              min="5"
              max="180"
              step="5"
              value={duration}
              onChange={(e) => setDuration(parseInt(e.target.value, 10))}
              className="w-full accent-orange-500 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
            />
          </div>

          {/* Intensity & Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {isEn ? 'Workout intensity:' : 'Интенсивность нагрузки:'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'low', label: isEn ? 'Low' : 'Лёгкая' },
                  { id: 'moderate', label: isEn ? 'Moderate' : 'Средняя' },
                  { id: 'high', label: isEn ? 'High' : 'Высокая' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setIntensity(item.id as any)}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      intensity === item.id
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-transparent shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {isEn ? 'Activity time:' : 'Время активности:'}
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              {isEn ? 'Notes or wellbeing (optional):' : 'Заметки или самочувствие (необязательно)'}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isEn ? 'e.g., HR 125 bpm, great pace' : 'Например: пульс 125 уд/мин, отличный темп'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          {/* Health & Recovery Tip */}
          <div className="p-3 rounded-xl bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-900/50 flex items-start gap-2.5 text-[11px] text-orange-900 dark:text-orange-200">
            <Info className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
            <div>
              <strong>{isEn ? 'Health Tip:' : 'Полезный совет:'}</strong> {isEn ? 'Maintain proper hydration before, during, and after physical workouts. Regular activity improves metabolism and supports target weight goals.' : 'Поддерживайте водный баланс до, во время и после физических нагрузок. Регулярная активность улучшает метаболизм и помогает поддерживать целевой вес.'}
            </div>
          </div>

          {/* Today's Logged Activities */}
          {todayActivities.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>{isEn ? `Activities today (${todayActivities.length}):` : `Активности сегодня (${todayActivities.length}):`}</span>
                <span className="text-orange-600 dark:text-orange-400">
                  {isEn ? `Total burned: ${totalBurnedToday} kcal` : `Итого сожжено: ${totalBurnedToday} ккал`}
                </span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {todayActivities.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Activity className="w-3.5 h-3.5 text-orange-500" />
                        {act.activityName}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {act.caloriesBurned} {isEn ? 'kcal' : 'ккал'} • {act.notes || (isEn ? 'No notes' : 'Без заметок')}
                      </div>
                    </div>
                    <button
                      onClick={() => handleDelete(act.id)}
                      className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
                      title={isEn ? 'Delete record' : 'Удалить запись'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-between gap-3">
          {onOpenFullSportCalculator ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullSportCalculator();
              }}
              className="text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-orange-600 flex items-center gap-1 transition"
            >
              <span>{isEn ? 'Full MET Calculator' : 'Полный калькулятор MET'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-bold transition"
            >
              {isEn ? 'Cancel' : 'Отмена'}
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            className="flex-1 max-w-xs flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-md shadow-orange-600/20 transition active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? `Log (+${calculatedCalories} kcal)` : `Записать (+${calculatedCalories} ккал)`}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
