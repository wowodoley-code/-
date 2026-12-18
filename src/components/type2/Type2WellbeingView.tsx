import React, { useState, useEffect } from 'react';
import { WellbeingLog, WellbeingMood, WellbeingSymptom, UserProfile } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  Heart, 
  Plus, 
  Trash2, 
  Check, 
  Info
} from 'lucide-react';
import { 
  loadWellbeingLogs, 
  addWellbeingLog, 
  deleteWellbeingLog 
} from '../../services/type2StorageService';

interface Type2WellbeingViewProps {
  profile: UserProfile;
  isLight?: boolean;
}

interface SymptomOption {
  key: WellbeingSymptom;
  labelRu: string;
  labelEn: string;
}

const SYMPTOM_OPTIONS: SymptomOption[] = [
  { key: 'weakness', labelRu: 'Слабость / Усталость', labelEn: 'Weakness / Fatigue' },
  { key: 'thirst', labelRu: 'Жажда / Сухость во рту', labelEn: 'Thirst / Dry mouth' },
  { key: 'dizziness', labelRu: 'Головокружение', labelEn: 'Dizziness' },
  { key: 'drowsiness', labelRu: 'Сонливость после еды', labelEn: 'Post-meal drowsiness' },
  { key: 'headache', labelRu: 'Головная боль', labelEn: 'Headache' },
  { key: 'nausea', labelRu: 'Тошнота', labelEn: 'Nausea' },
  { key: 'other', labelRu: 'Другие симптомы', labelEn: 'Other symptoms' },
];

export const Type2WellbeingView: React.FC<Type2WellbeingViewProps> = ({
  profile,
  isLight = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [logs, setLogs] = useState<WellbeingLog[]>(() => loadWellbeingLogs());
  const [showAddForm, setShowAddForm] = useState(false);

  // Form State
  const [mood, setMood] = useState<WellbeingMood>('good');
  const [selectedSymptoms, setSelectedSymptoms] = useState<WellbeingSymptom[]>([]);
  const [customSymptoms, setCustomSymptoms] = useState('');
  const [notes, setNotes] = useState('');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeStr, setTimeStr] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });

  useEffect(() => {
    const handleStorageChange = () => setLogs(loadWellbeingLogs());
    window.addEventListener('diaba:type2-wellbeing-changed', handleStorageChange);
    return () => window.removeEventListener('diaba:type2-wellbeing-changed', handleStorageChange);
  }, []);

  const toggleSymptom = (key: WellbeingSymptom) => {
    setSelectedSymptoms((prev) =>
      prev.includes(key) ? prev.filter((s) => s !== key) : [...prev, key]
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    addWellbeingLog({
      mood,
      symptoms: selectedSymptoms,
      customSymptoms: customSymptoms.trim() || undefined,
      notes: notes.trim() || undefined,
      date: dateStr,
      time: timeStr,
      timestamp: new Date(`${dateStr}T${timeStr}:00`).toISOString(),
    });

    setLogs(loadWellbeingLogs());
    setSelectedSymptoms([]);
    setCustomSymptoms('');
    setNotes('');
    setShowAddForm(false);
  };

  const handleDelete = (id: string) => {
    deleteWellbeingLog(id);
    setLogs(loadWellbeingLogs());
  };

  const getMoodBadge = (m: WellbeingMood) => {
    if (m === 'good') {
      return {
        label: isRu ? '🙂 Хорошее' : '🙂 Good',
        color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
      };
    }
    if (m === 'normal') {
      return {
        label: isRu ? '😐 Обычное' : '😐 Normal',
        color: 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30',
      };
    }
    return {
      label: isRu ? '🙁 Не очень' : '🙁 Poor',
      color: 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30',
    };
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-pink-500/15 via-rose-500/10 to-transparent border border-pink-500/20">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-pink-500/20 text-pink-600 dark:text-pink-400 flex items-center justify-center font-bold">
              <Heart className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {isRu ? 'Самочувствие и симптомы' : 'Wellbeing & Symptoms'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isRu
              ? 'Фиксация настроения и ощущений помогает выявить связь с уровнем сахара и питанием.'
              : 'Log your mood and physical sensations to discover correlations with glucose and meals.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="px-5 py-2.5 rounded-2xl bg-pink-500 hover:bg-pink-400 text-slate-950 font-black text-xs transition flex items-center gap-2 shadow-lg shadow-pink-500/20 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>{isRu ? 'Записать самочувствие' : 'Log Wellbeing'}</span>
        </button>
      </div>

      {/* Add Wellbeing Form */}
      {showAddForm && (
        <form
          onSubmit={handleSave}
          className="p-5 sm:p-6 rounded-3xl border border-pink-500/40 bg-white dark:bg-[#0c141d] shadow-xl space-y-5 animate-fade-in"
        >
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isRu ? 'Как вы себя чувствуете?' : 'How do you feel?'}
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {isRu ? 'Скрыть' : 'Close'}
            </button>
          </div>

          {/* Mood Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {isRu ? 'Общее настроение / тонус' : 'Overall Mood / Tone'}
            </label>
            <div className="grid grid-cols-3 gap-3">
              {[
                { key: 'good' as const, label: isRu ? '🙂 Хорошее' : '🙂 Good' },
                { key: 'normal' as const, label: isRu ? '😐 Обычное' : '😐 Normal' },
                { key: 'poor' as const, label: isRu ? '🙁 Не очень' : '🙁 Poor' },
              ].map((item) => (
                <button
                  type="button"
                  key={item.key}
                  onClick={() => setMood(item.key)}
                  className={`py-3 px-2 rounded-2xl border text-xs font-black transition text-center cursor-pointer ${
                    mood === item.key
                      ? 'border-pink-500 bg-pink-500/20 text-pink-700 dark:text-pink-300 shadow-md ring-2 ring-pink-500/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080d12] text-slate-600 dark:text-slate-400 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Symptoms Checklist */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {isRu ? 'Ощущаете ли какие-то симптомы?' : 'Any symptoms?'}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SYMPTOM_OPTIONS.map((sym) => {
                const isSelected = selectedSymptoms.includes(sym.key);
                return (
                  <button
                    type="button"
                    key={sym.key}
                    onClick={() => toggleSymptom(sym.key)}
                    className={`p-2.5 rounded-xl border text-left text-xs font-bold transition cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'border-pink-500 bg-pink-500/15 text-pink-700 dark:text-pink-300'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080d12] text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span>{isRu ? sym.labelRu : sym.labelEn}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3] text-pink-500 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Дата' : 'Date'}
              </label>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium"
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
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isRu ? 'Заметка / Комментарий (необязательно)' : 'Comment / Note (optional)'}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isRu ? 'Например: немного кружилась голова после прогулки на солнце' : 'e.g. felt tired in the afternoon'}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs"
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
              className="px-6 py-2.5 rounded-xl bg-pink-500 text-slate-950 font-black text-xs hover:brightness-110 transition shadow-md shadow-pink-500/20 cursor-pointer"
            >
              {isRu ? 'Сохранить запись' : 'Save Entry'}
            </button>
          </div>
        </form>
      )}

      {/* History of Wellbeing Logs */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isRu ? 'История самочувствия' : 'Wellbeing History'}
        </h3>

        {logs.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
            {isRu ? 'Записей самочувствия пока нет' : 'No wellbeing logs yet'}
          </div>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => {
              const d = new Date(log.timestamp);
              const dateText = d.toLocaleDateString(isRu ? 'ru-RU' : 'en-US', {
                day: 'numeric',
                month: 'short',
              });
              const moodInfo = getMoodBadge(log.mood);

              return (
                <div
                  key={log.id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 transition hover:border-pink-500/30"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${moodInfo.color}`}>
                        {moodInfo.label}
                      </span>
                      <span className="text-xs text-slate-500">
                        {dateText} • {log.time}
                      </span>
                    </div>

                    {log.symptoms && log.symptoms.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {log.symptoms.map((s) => {
                          const symDef = SYMPTOM_OPTIONS.find((opt) => opt.key === s);
                          return (
                            <span
                              key={s}
                              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 text-[10px] font-bold text-slate-700 dark:text-slate-300"
                            >
                              {symDef ? (isRu ? symDef.labelRu : symDef.labelEn) : s}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {log.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                        «{log.notes}»
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(log.id)}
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

      {/* Info notice */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-pink-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {isRu ? 'Памятка:' : 'Tip:'}{' '}
          </span>
          {isRu
            ? 'При повторяющихся симптомах головокружения, дрожи или сильной жажды сразу измеряйте сахар крови и фиксируйте показания в дневнике.'
            : 'If you experience recurrent dizziness, shakiness or intense thirst, check your blood glucose immediately.'}
        </div>
      </div>
    </div>
  );
};
