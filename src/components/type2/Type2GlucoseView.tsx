import React, { useState, useMemo } from 'react';
import { GlucoseReading, MealContext, UserProfile } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  Activity, 
  Plus, 
  Trash2, 
  Calendar, 
  Clock, 
  Filter, 
  TrendingUp, 
  TrendingDown, 
  CheckCircle2, 
  AlertCircle, 
  Info,
  ChevronDown
} from 'lucide-react';

interface Type2GlucoseViewProps {
  readings: GlucoseReading[];
  onAddReading: (reading: Omit<GlucoseReading, 'id'>) => void;
  onDeleteReading?: (id: string) => void;
  profile: UserProfile;
  isLight?: boolean;
}

const CONTEXT_LABELS_RU: Record<string, string> = {
  fasting: 'Натощак (утром)',
  before_meal: 'Перед едой',
  after_meal: 'После еды (через 2 ч)',
  after_1h: 'Через 1 час после еды',
  after_2h: 'Через 2 часа после еды',
  bedtime: 'Перед сном',
  night: 'Ночью',
  random: 'Случайный замер',
  other: 'Другое'
};

const CONTEXT_LABELS_EN: Record<string, string> = {
  fasting: 'Fasting (morning)',
  before_meal: 'Before meal',
  after_meal: 'After meal (2h)',
  after_1h: '1h after meal',
  after_2h: '2h after meal',
  bedtime: 'Before bedtime',
  night: 'Night',
  random: 'Random check',
  other: 'Other'
};

export const Type2GlucoseView: React.FC<Type2GlucoseViewProps> = ({
  readings,
  onAddReading,
  onDeleteReading,
  profile,
  isLight = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [period, setPeriod] = useState<'today' | '7d' | '14d' | '30d' | '90d'>('7d');
  const [showAddForm, setShowAddForm] = useState(false);

  // Form state
  const [valueStr, setValueStr] = useState('');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeStr, setTimeStr] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [context, setContext] = useState<MealContext>('fasting');
  const [notes, setNotes] = useState('');

  const targetMin = profile.targetRange?.min ?? 4.0;
  const targetMax = profile.targetRange?.max ?? 7.8;

  // Filtered readings by period
  const filteredReadings = useMemo(() => {
    const now = new Date().getTime();
    let days = 7;
    if (period === 'today') days = 1;
    else if (period === '14d') days = 14;
    else if (period === '30d') days = 30;
    else if (period === '90d') days = 90;

    const cutoff = now - days * 24 * 60 * 60 * 1000;

    return readings
      .filter((r) => {
        const t = new Date(r.timestamp).getTime();
        return !isNaN(t) && (period === 'today' ? new Date(r.timestamp).toDateString() === new Date().toDateString() : t >= cutoff);
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [readings, period]);

  // Calculations
  const stats = useMemo(() => {
    if (filteredReadings.length === 0) return null;
    const values = filteredReadings.map((r) => r.value);
    const sum = values.reduce((acc, v) => acc + v, 0);
    const avg = sum / values.length;
    const inTarget = values.filter((v) => v >= targetMin && v <= targetMax).length;
    const high = values.filter((v) => v > targetMax).length;
    const low = values.filter((v) => v < targetMin).length;

    return {
      count: values.length,
      avg: avg.toFixed(1),
      min: Math.min(...values).toFixed(1),
      max: Math.max(...values).toFixed(1),
      inTargetPercent: Math.round((inTarget / values.length) * 100),
      highPercent: Math.round((high / values.length) * 100),
      lowPercent: Math.round((low / values.length) * 100),
    };
  }, [filteredReadings, targetMin, targetMax]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(valueStr.replace(',', '.'));
    if (isNaN(val) || val <= 0 || val > 35) return;

    const timestamp = new Date(`${dateStr}T${timeStr}:00`).toISOString();

    onAddReading({
      timestamp,
      value: val,
      unit: 'mmol',
      context,
      mealContext: context,
      notes: notes.trim() || undefined,
      source: 'manual',
    });

    setValueStr('');
    setNotes('');
    setShowAddForm(false);
  };

  const getGlucoseBadge = (val: number) => {
    if (val < targetMin) {
      return {
        bg: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30',
        label: isRu ? 'Ниже нормы' : 'Below target',
      };
    }
    if (val > targetMax) {
      return {
        bg: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
        label: isRu ? 'Выше нормы' : 'Above target',
      };
    }
    return {
      bg: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
      label: isRu ? 'В целевом диапазоне' : 'In target',
    };
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Banner with Quick Add */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-teal-500/15 via-emerald-500/10 to-transparent border border-teal-500/20">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
              <Activity className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {isRu ? 'Контроль глюкозы' : 'Blood Glucose Control'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isRu
              ? 'Регулярная фиксация показателей сахара крови помогает отслеживать динамику и комфорт самочувствия.'
              : 'Consistent blood sugar logging helps you track trends and maintain daily wellbeing.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="px-5 py-2.5 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-xs transition flex items-center gap-2 shadow-lg shadow-teal-500/20 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>{isRu ? 'Внести замер' : 'Add Reading'}</span>
        </button>
      </div>

      {/* Add Reading Form Modal/Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleSubmit}
          className="p-5 sm:p-6 rounded-3xl border border-teal-500/40 bg-white dark:bg-[#0c141d] shadow-xl space-y-4 animate-fade-in"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-teal-500" />
              <span>{isRu ? 'Новый замер сахара' : 'New Glucose Reading'}</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {isRu ? 'Скрыть' : 'Close'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Сахар крови (ммоль/л) *' : 'Blood Glucose (mmol/L) *'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={valueStr}
                onChange={(e) => setValueStr(e.target.value)}
                placeholder="5.8"
                autoFocus
                required
                className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-black text-lg focus:outline-none focus:border-teal-500 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Контекст измерения' : 'Context'}
              </label>
              <select
                value={context}
                onChange={(e) => setContext(e.target.value as MealContext)}
                className="w-full px-3 py-3 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:border-teal-500 transition cursor-pointer"
              >
                <option value="fasting">{isRu ? CONTEXT_LABELS_RU.fasting : CONTEXT_LABELS_EN.fasting}</option>
                <option value="before_meal">{isRu ? CONTEXT_LABELS_RU.before_meal : CONTEXT_LABELS_EN.before_meal}</option>
                <option value="after_meal">{isRu ? CONTEXT_LABELS_RU.after_meal : CONTEXT_LABELS_EN.after_meal}</option>
                <option value="bedtime">{isRu ? CONTEXT_LABELS_RU.bedtime : CONTEXT_LABELS_EN.bedtime}</option>
                <option value="night">{isRu ? CONTEXT_LABELS_RU.night : CONTEXT_LABELS_EN.night}</option>
                <option value="other">{isRu ? CONTEXT_LABELS_RU.other : CONTEXT_LABELS_EN.other}</option>
              </select>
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
                  className="w-full px-2 py-3 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-teal-500"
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
                  className="w-full px-2 py-3 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-teal-500"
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
              placeholder={isRu ? 'Например: после легкой прогулки, отличное самочувствие' : 'e.g. after light walk'}
              className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-teal-500 transition"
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
              className="px-6 py-2.5 rounded-xl bg-teal-500 text-slate-950 font-black text-xs hover:brightness-110 transition shadow-md shadow-teal-500/20 cursor-pointer"
            >
              {isRu ? 'Сохранить замер' : 'Save Reading'}
            </button>
          </div>
        </form>
      )}

      {/* Period Tabs & Summary Stats */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-xs font-bold">
            {(['today', '7d', '14d', '30d', '90d'] as const).map((p) => {
              const labels = {
                today: isRu ? 'Сегодня' : 'Today',
                '7d': isRu ? '7 дней' : '7 days',
                '14d': isRu ? '14 дней' : '14 days',
                '30d': isRu ? '30 дней' : '30 days',
                '90d': isRu ? '90 дней' : '90 days',
              };
              return (
                <button
                  type="button"
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-1.5 rounded-xl transition cursor-pointer ${
                    period === p
                      ? 'bg-teal-500 text-slate-950 font-black shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {labels[p]}
                </button>
              );
            })}
          </div>

          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            {isRu
              ? `Записей за период: ${filteredReadings.length}`
              : `Total entries: ${filteredReadings.length}`}
          </span>
        </div>

        {stats ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isRu ? 'Средний сахар' : 'Average Glucose'}
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-slate-900 dark:text-white">{stats.avg}</span>
                <span className="text-xs text-slate-500">ммоль/л</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-1">
              <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                {isRu ? 'В целевом диапазоне' : 'In Target'}
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.inTargetPercent}%</span>
                <span className="text-xs text-emerald-700/70 dark:text-emerald-400/70">
                  ({targetMin}-{targetMax})
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isRu ? 'Минимум / Максимум' : 'Min / Max'}
              </span>
              <div className="flex items-baseline gap-1 text-sm font-black text-slate-800 dark:text-slate-200">
                <span>{stats.min}</span>
                <span className="text-slate-400 font-normal">/</span>
                <span>{stats.max}</span>
                <span className="text-xs text-slate-500 font-normal">ммоль/л</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isRu ? 'Выше нормы' : 'Above Target'}
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-amber-600 dark:text-amber-400">{stats.highPercent}%</span>
                <span className="text-xs text-slate-500 font-normal">
                  {isRu ? 'замеров' : 'readings'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs">
            {isRu ? 'Нет записей за выбранный период. Нажмите «Внести замер», чтобы начать.' : 'No readings in this period. Click "Add Reading" to start.'}
          </div>
        )}
      </div>

      {/* History List */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isRu ? 'История измерений' : 'Readings History'}
        </h3>

        {filteredReadings.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            {isRu ? 'История пока пуста' : 'History is empty'}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredReadings.map((r) => {
              const d = new Date(r.timestamp);
              const dateText = d.toLocaleDateString(isRu ? 'ru-RU' : 'en-US', {
                day: 'numeric',
                month: 'short',
              });
              const timeText = d.toLocaleTimeString(isRu ? 'ru-RU' : 'en-US', {
                hour: '2-digit',
                minute: '2-digit',
              });
              const badge = getGlucoseBadge(r.value);
              const ctxKey = r.context || r.mealContext || 'other';
              const ctxLabel = isRu ? CONTEXT_LABELS_RU[ctxKey] || ctxKey : CONTEXT_LABELS_EN[ctxKey] || ctxKey;

              return (
                <div
                  key={r.id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-4 transition hover:border-teal-500/30"
                >
                  <div className="flex items-center gap-4">
                    <div className="text-center min-w-[50px]">
                      <div className="text-2xl font-black text-slate-900 dark:text-white leading-tight">
                        {r.value.toFixed(1)}
                      </div>
                      <span className="text-[10px] text-slate-500 font-bold uppercase">ммоль/л</span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {ctxLabel}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.bg}`}>
                          {badge.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{dateText}</span>
                        <span>•</span>
                        <span>{timeText}</span>
                        {r.notes && (
                          <>
                            <span>•</span>
                            <span className="italic text-slate-600 dark:text-slate-300">«{r.notes}»</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {onDeleteReading && (
                    <button
                      type="button"
                      onClick={() => onDeleteReading(r.id)}
                      className="p-2 text-slate-400 hover:text-rose-500 transition rounded-xl hover:bg-rose-500/10 cursor-pointer"
                      title={isRu ? 'Удалить запись' : 'Delete entry'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Gentle Clinical Reminder */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {isRu ? 'Памятка:' : 'Note:'}{' '}
          </span>
          {isRu
            ? 'Показатели глюкозы зависят от времени замера, состава пищи и физической активности. Обсуждайте динамику измерений с вашим лечащим врачом.'
            : 'Glucose readings vary depending on measurement timing, meal content and activity. Review trends with your endocrinologist.'}
        </div>
      </div>
    </div>
  );
};
