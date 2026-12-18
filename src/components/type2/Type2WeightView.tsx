import React, { useState, useEffect, useMemo } from 'react';
import { UserProfile, WeightRecord } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  Sparkles, 
  Plus, 
  Trash2, 
  TrendingDown, 
  TrendingUp, 
  Minus, 
  Info
} from 'lucide-react';
import { 
  loadWeightRecords, 
  saveWeightRecord, 
  deleteWeightRecord 
} from '../calories/calorieStorage';

interface Type2WeightViewProps {
  profile: UserProfile;
  onUpdateProfile?: (profile: UserProfile) => void;
  isLight?: boolean;
}

export const Type2WeightView: React.FC<Type2WeightViewProps> = ({
  profile,
  onUpdateProfile,
  isLight = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [weights, setWeights] = useState<WeightRecord[]>(() => loadWeightRecords());
  const [showAddForm, setShowAddForm] = useState(false);

  // Form
  const [weightStr, setWeightStr] = useState(profile.weight ? String(profile.weight) : '');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  // Sync listener
  useEffect(() => {
    const handleStorageChange = () => {
      setWeights(loadWeightRecords());
    };
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('diaba:weights-changed', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('diaba:weights-changed', handleStorageChange);
    };
  }, []);

  const sortedWeights = useMemo(() => {
    return [...weights].sort((a, b) => new Date(b.date || b.timestamp || 0).getTime() - new Date(a.date || a.timestamp || 0).getTime());
  }, [weights]);

  const latestWeight = sortedWeights[0]?.weightKg ?? profile.weight ?? 74;

  // BMI Calculation
  const bmi = useMemo(() => {
    const hM = (profile.height || 178) / 100;
    if (hM <= 0 || !latestWeight) return null;
    const val = latestWeight / (hM * hM);
    return parseFloat(val.toFixed(1));
  }, [latestWeight, profile.height]);

  const getBmiCategory = (bmiVal: number) => {
    if (bmiVal < 18.5) return { label: isRu ? 'Дефицит массы' : 'Underweight', color: 'text-amber-500 bg-amber-500/10' };
    if (bmiVal < 25.0) return { label: isRu ? 'Нормальный вес' : 'Normal weight', color: 'text-emerald-500 bg-emerald-500/10' };
    if (bmiVal < 30.0) return { label: isRu ? 'Избыточная масса' : 'Overweight', color: 'text-blue-500 bg-blue-500/10' };
    if (bmiVal < 35.0) return { label: isRu ? 'Ожирение I ст.' : 'Obesity class I', color: 'text-amber-500 bg-amber-500/10' };
    return { label: isRu ? 'Ожирение II-III ст.' : 'Obesity class II+', color: 'text-rose-500 bg-rose-500/10' };
  };

  const handleAddWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(weightStr.replace(',', '.'));
    if (isNaN(val) || val <= 20 || val > 300) return;

    const newRec: WeightRecord = {
      id: `w_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      weightKg: val,
      date: dateStr,
      notes: notes.trim() || undefined,
      timestamp: new Date(`${dateStr}T08:00:00`).toISOString(),
    };

    saveWeightRecord(newRec);
    setWeights(loadWeightRecords());

    if (onUpdateProfile) {
      onUpdateProfile({ ...profile, weight: val });
    }

    setNotes('');
    setShowAddForm(false);
  };

  const handleDelete = (id: string) => {
    deleteWeightRecord(id);
    setWeights(loadWeightRecords());
  };

  // Weight Change Dynamics
  const weightChange30d = useMemo(() => {
    if (sortedWeights.length < 2) return null;
    const now = new Date().getTime();
    const cutoff30 = now - 30 * 24 * 60 * 60 * 1000;
    const recent = sortedWeights[0];
    const older = sortedWeights.find((w) => new Date(w.date || w.timestamp || 0).getTime() <= cutoff30) || sortedWeights[sortedWeights.length - 1];

    if (!older || recent === older) return null;
    const diff = recent.weightKg - older.weightKg;
    return parseFloat(diff.toFixed(1));
  }, [sortedWeights]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-blue-500/15 via-indigo-500/10 to-transparent border border-blue-500/20">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {isRu ? 'Контроль веса и ИМТ' : 'Weight & BMI Tracking'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isRu
              ? 'Снижение массы тела даже на 5-7% значительно повышает чувствительность клеток к инсулину.'
              : 'Reducing body weight by 5-7% significantly enhances insulin sensitivity.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="px-5 py-2.5 rounded-2xl bg-blue-500 hover:bg-blue-400 text-slate-950 font-black text-xs transition flex items-center gap-2 shadow-lg shadow-blue-500/20 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>{isRu ? 'Внести вес' : 'Add Weight'}</span>
        </button>
      </div>

      {/* Add Weight Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddWeight}
          className="p-5 sm:p-6 rounded-3xl border border-blue-500/40 bg-white dark:bg-[#0c141d] shadow-xl space-y-4 animate-fade-in"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isRu ? 'Новая запись веса' : 'New Weight Entry'}
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {isRu ? 'Скрыть' : 'Close'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Вес (кг) *' : 'Weight (kg) *'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={weightStr}
                onChange={(e) => setWeightStr(e.target.value)}
                placeholder="74.5"
                autoFocus
                required
                className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-black text-lg focus:outline-none focus:border-blue-500 transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Дата взвешивания' : 'Date'}
              </label>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full px-3 py-3 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isRu ? 'Заметка (необязательно)' : 'Note (optional)'}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isRu ? 'Например: утро натощак' : 'e.g. morning fasting'}
              className="w-full px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none focus:border-blue-500 transition"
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
              className="px-6 py-2.5 rounded-xl bg-blue-500 text-slate-950 font-black text-xs hover:brightness-110 transition shadow-md shadow-blue-500/20 cursor-pointer"
            >
              {isRu ? 'Сохранить вес' : 'Save Weight'}
            </button>
          </div>
        </form>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Current Weight */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800/80 shadow-md space-y-1">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {isRu ? 'Текущий вес' : 'Current Weight'}
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 dark:text-white">
              {latestWeight.toFixed(1)}
            </span>
            <span className="text-sm font-bold text-slate-500">кг</span>
          </div>
          {weightChange30d !== null && (
            <div className="flex items-center gap-1 text-[11px] font-bold pt-1">
              {weightChange30d < 0 ? (
                <span className="text-emerald-500 flex items-center gap-0.5">
                  <TrendingDown className="w-3.5 h-3.5" />
                  <span>{weightChange30d} кг за месяц</span>
                </span>
              ) : weightChange30d > 0 ? (
                <span className="text-amber-500 flex items-center gap-0.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>+{weightChange30d} кг за месяц</span>
                </span>
              ) : (
                <span className="text-slate-400 flex items-center gap-0.5">
                  <Minus className="w-3.5 h-3.5" />
                  <span>Без изменений</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* BMI */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800/80 shadow-md space-y-1">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {isRu ? 'Индекс массы тела (ИМТ)' : 'Body Mass Index (BMI)'}
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 dark:text-white">
              {bmi || '—'}
            </span>
            <span className="text-sm font-bold text-slate-500">кг/м²</span>
          </div>
          {bmi && (
            <div className="pt-1">
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${getBmiCategory(bmi).color}`}>
                {getBmiCategory(bmi).label}
              </span>
            </div>
          )}
        </div>

        {/* Height & Details */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800/80 shadow-md space-y-1">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {isRu ? 'Рост пациента' : 'Height'}
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 dark:text-white">
              {profile.height || 178}
            </span>
            <span className="text-sm font-bold text-slate-500">см</span>
          </div>
          <p className="text-[11px] text-slate-400 pt-1">
            {isRu ? 'Настраивается в профиле' : 'Editable in settings'}
          </p>
        </div>
      </div>

      {/* History List */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isRu ? 'История взвешиваний' : 'Weight History'}
        </h3>

        {sortedWeights.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
            {isRu ? 'Записей веса пока нет. Добавьте первое взвешивание.' : 'No weight records yet.'}
          </div>
        ) : (
          <div className="space-y-2">
            {sortedWeights.map((w) => {
              const d = new Date(w.date || w.timestamp || 0);
              const dateText = d.toLocaleDateString(isRu ? 'ru-RU' : 'en-US', {
                day: 'numeric',
                month: 'short',
                year: 'numeric'
              });

              return (
                <div
                  key={w.id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 transition hover:border-blue-500/30"
                >
                  <div className="flex items-center gap-4">
                    <div className="text-2xl font-black text-slate-900 dark:text-white">
                      {w.weightKg.toFixed(1)} <span className="text-xs text-slate-400 font-bold">кг</span>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                        {dateText}
                      </span>
                      {w.notes && (
                        <span className="text-[11px] text-slate-500 italic">«{w.notes}»</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(w.id)}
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

      {/* Info Advice */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {isRu ? 'Совет эндокринолога:' : 'Endocrinologist tip:'}{' '}
          </span>
          {isRu
            ? 'Взвешивайтесь 1-2 раза в неделю в одинаковых условиях (утром натощак после туалета). Ежедневные колебания 0.5-1 кг связаны с водным балансом и не отражают потерю жировой ткани.'
            : 'Weigh yourself 1-2 times a week under consistent conditions (morning fasting). Daily fluctuations of 0.5-1kg are mostly water shifts.'}
        </div>
      </div>
    </div>
  );
};
