import React, { useState } from 'react';
import {
  Droplets,
  Plus,
  Trash2,
  Clock,
  Check,
  X,
  Sparkles,
  Info,
} from 'lucide-react';
import { WaterRecord } from '../../../types';
import { loadWaterRecords, deleteWaterRecord, addWaterMl } from '../calorieStorage';
import { useTranslation } from '../../../i18n/LanguageContext';

interface AddWaterModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetWaterMl: number;
  currentWaterMl: number;
  onWaterUpdated: (newTotal: number) => void;
}

const PRESET_VOLUMES = [
  { amount: 150, label: '150 мл', desc: 'Маленькая чашка' },
  { amount: 200, label: '200 мл', desc: 'Стакан' },
  { amount: 250, label: '250 мл', desc: 'Кружка' },
  { amount: 330, label: '330 мл', desc: 'Бутылочка' },
  { amount: 500, label: '500 мл', desc: 'Спорт-бутылка' },
  { amount: 1000, label: '1000 мл', desc: '1 литр' },
];

export const AddWaterModal: React.FC<AddWaterModalProps> = ({
  isOpen,
  onClose,
  targetWaterMl = 2400,
  currentWaterMl = 0,
  onWaterUpdated,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';

  const presetVolumes = isEn ? [
    { amount: 150, label: '150 ml', desc: 'Small cup' },
    { amount: 200, label: '200 ml', desc: 'Glass' },
    { amount: 250, label: '250 ml', desc: 'Mug' },
    { amount: 330, label: '330 ml', desc: 'Small bottle' },
    { amount: 500, label: '500 ml', desc: 'Sports bottle' },
    { amount: 1000, label: '1000 ml', desc: '1 Liter' },
  ] : PRESET_VOLUMES;
  const [customAmount, setCustomAmount] = useState<string>('250');
  const [selectedPreset, setSelectedPreset] = useState<number>(250);
  const [time, setTime] = useState<string>(
    new Date().toLocaleTimeString(isEn ? 'en-US' : 'ru-RU', { hour: '2-digit', minute: '2-digit' })
  );
  const [records, setRecords] = useState<WaterRecord[]>(() => loadWaterRecords());

  if (!isOpen) return null;

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayRecords = records.filter(
    (r) => (r.date || r.timestamp?.slice(0, 10)) === todayStr
  );
  const totalToday = todayRecords.reduce((sum, r) => sum + (r.amountMl || 0), 0);
  const percentage = Math.min(100, Math.round((totalToday / Math.max(1, targetWaterMl)) * 100));

  const handleAdd = (amountToAdd?: number) => {
    const val = amountToAdd ?? parseInt(customAmount, 10);
    if (!val || isNaN(val) || val <= 0) return;

    const newTotal = addWaterMl(val, time);
    setRecords(loadWaterRecords());
    onWaterUpdated(newTotal);
    onClose();
  };

  const handleQuickAddAndStay = (amount: number) => {
    const newTotal = addWaterMl(amount);
    setRecords(loadWaterRecords());
    onWaterUpdated(newTotal);
  };

  const handleDelete = (id: string) => {
    const updated = deleteWaterRecord(id);
    setRecords(updated);
    const newTotal = updated
      .filter((r) => (r.date || r.timestamp?.slice(0, 10)) === todayStr)
      .reduce((s, r) => s + (r.amountMl || 0), 0);
    onWaterUpdated(newTotal);
  };

  return (
    <div
      id="modal-add-water-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="modal-add-water-content"
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-blue-500/10 via-cyan-500/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-inner">
              <Droplets className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isEn ? 'Log Water Intake' : 'Запись выпитой воды'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'Water balance and hydration tracking' : 'Поддержание водного баланса и чистой гидратации'}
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
          {/* Progress Card */}
          <div className="relative overflow-hidden rounded-2xl p-5 border shadow-sm transition-all duration-300 bg-gradient-to-br from-blue-50/90 via-cyan-50/50 to-white dark:from-blue-900/50 dark:via-cyan-900/40 dark:to-slate-900 border-blue-200/80 dark:border-blue-700/50 text-slate-900 dark:text-white">
            <div className="absolute -right-6 -bottom-6 w-32 h-32 bg-blue-400/15 dark:bg-cyan-500/10 rounded-full blur-2xl pointer-events-none" />
            <div className="relative z-10 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-blue-900 dark:text-blue-200 uppercase tracking-wider text-[11px] font-bold">
                  {isEn ? "Today's progress" : 'Прогресс за сегодня'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-200 border border-blue-200/80 dark:border-blue-700/60 font-bold">
                  {percentage}% {isEn ? 'of goal' : 'цели'}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {(totalToday / 1000).toFixed(2)}
                </span>
                <span className="text-sm font-semibold text-slate-500 dark:text-blue-200">
                  / {(targetWaterMl / 1000).toFixed(1)} {isEn ? 'Liters' : 'литра'}
                </span>
              </div>
              <div className="h-3.5 w-full bg-blue-100/90 dark:bg-slate-800 rounded-full overflow-hidden p-0.5 border border-blue-200/80 dark:border-slate-700">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-cyan-500 dark:from-blue-400 dark:to-cyan-400 rounded-full transition-all duration-500 shadow-sm"
                  style={{ width: `${percentage}%` }}
                />
              </div>
              <p className="text-xs font-medium">
                {totalToday >= targetWaterMl ? (
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    {isEn ? '🎉 Daily water goal successfully achieved!' : '🎉 Дневная норма воды успешно выполнена!'}
                  </span>
                ) : (
                  <span className="text-blue-800 dark:text-blue-200">
                    {isEn ? `Remaining: ${targetWaterMl - totalToday} ml` : `Осталось выпить ${targetWaterMl - totalToday} мл`}
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Quick Presets Grid */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {isEn ? 'Quick volume select:' : 'Быстрый выбор объема:'}
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {presetVolumes.map((preset) => (
                <button
                  key={preset.amount}
                  type="button"
                  onClick={() => {
                    setSelectedPreset(preset.amount);
                    setCustomAmount(preset.amount.toString());
                  }}
                  className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between ${
                    selectedPreset === preset.amount
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-600 dark:text-blue-300 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold">{preset.label}</span>
                    <Droplets className="w-3.5 h-3.5 opacity-60" />
                  </div>
                  <span className="text-[11px] text-slate-400 mt-1">{preset.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Input & Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {isEn ? 'Exact volume (ml)' : 'Точный объем (мл)'}
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="10"
                  max="5000"
                  step="10"
                  value={customAmount}
                  onChange={(e) => {
                    setCustomAmount(e.target.value);
                    setSelectedPreset(parseInt(e.target.value, 10) || 0);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="250"
                />
                <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-semibold">
                  {isEn ? 'ml' : 'мл'}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {isEn ? 'Time' : 'Время приема'}
              </label>
              <div className="relative">
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Today's History */}
          {todayRecords.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {isEn ? `Today's logs (${todayRecords.length}):` : `Записи за сегодня (${todayRecords.length}):`}
              </span>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {todayRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 text-xs"
                  >
                    <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <Droplets className="w-3.5 h-3.5 text-blue-500" />
                      <span className="font-bold">+{rec.amountMl} {isEn ? 'ml' : 'мл'}</span>
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(rec.timestamp || rec.date).toLocaleTimeString(isEn ? 'en-US' : 'ru-RU', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <button
                      onClick={() => handleDelete(rec.id)}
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
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-bold transition"
          >
            {isEn ? 'Close' : 'Закрыть'}
          </button>

          <button
            type="button"
            onClick={() => handleAdd()}
            className="flex-1 max-w-xs flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? `Add ${customAmount} ml` : `Добавить ${customAmount} мл`}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
