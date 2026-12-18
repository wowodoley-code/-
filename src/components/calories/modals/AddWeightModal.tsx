import React, { useState } from 'react';
import { X, Scale, TrendingDown, TrendingUp, Minus, Flag, Sparkles } from 'lucide-react';
import { WeightRecord } from '../../../types';
import { useTranslation } from '../../../i18n/LanguageContext';

interface AddWeightModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveWeight: (weight: number, date: string, note?: string, startWeight?: number) => void;
  lastWeight?: number;
  startWeight?: number;
}

export const AddWeightModal: React.FC<AddWeightModalProps> = ({
  isOpen,
  onClose,
  onSaveWeight,
  lastWeight = 78.4,
  startWeight = 80.0,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [weight, setWeight] = useState<number>(lastWeight);
  const [startWeightVal, setStartWeightVal] = useState<number>(startWeight || 80.0);
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');

  if (!isOpen) return null;

  const diffFromStart = Number((weight - startWeightVal).toFixed(1));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (weight <= 0) return;
    onSaveWeight(weight, date, note.trim() || undefined, startWeightVal > 0 ? startWeightVal : undefined);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-100 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isEn ? 'Log Weight' : 'Запись веса'}
              </h3>
              <p className="text-xs text-slate-500">{isEn ? 'Morning weigh-in on an empty stomach recommended' : 'Рекомендуется взвешиваться утром натощак'}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          {/* Main Weight Input */}
          <div className="space-y-1.5 text-center">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {isEn ? 'Your current weight (kg):' : 'Ваш текущий вес (кг):'}
            </label>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setWeight((prev) => Number((Math.max(30, prev - 0.1)).toFixed(1)))}
                className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              >
                -
              </button>
              <input
                type="number"
                step="0.1"
                min="30"
                max="300"
                value={weight}
                onChange={(e) => setWeight(Number(e.target.value))}
                className="w-32 py-2 text-center text-3xl font-extrabold rounded-xl border border-cyan-400 dark:border-cyan-700 bg-cyan-50/30 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                required
              />
              <button
                type="button"
                onClick={() => setWeight((prev) => Number((prev + 0.1).toFixed(1)))}
                className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              >
                +
              </button>
            </div>
          </div>

          {/* Starting Weight Input & Comparison */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                <Flag className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>{isEn ? 'Starting weight (baseline):' : 'Начальный вес (точка отсчёта):'}</span>
              </div>
              <button
                type="button"
                onClick={() => setStartWeightVal(weight)}
                className="text-[11px] text-cyan-600 dark:text-cyan-400 hover:underline font-medium"
              >
                {isEn ? 'Set equal to current' : 'Установить равным текущему'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.1"
                min="30"
                max="300"
                value={startWeightVal}
                onChange={(e) => setStartWeightVal(Number(e.target.value) || 0)}
                className="w-28 px-3 py-1.5 text-center font-bold text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <span className="text-xs text-slate-500 font-medium">{isEn ? 'kg' : 'кг'}</span>

              {/* Dynamic Delta Badge */}
              <div className="ml-auto flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {diffFromStart < 0 ? (
                  <>
                    <TrendingDown className="w-3.5 h-3.5 text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {diffFromStart} {isEn ? 'kg' : 'кг'}
                    </span>
                  </>
                ) : diffFromStart > 0 ? (
                  <>
                    <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
                    <span className="text-amber-600 dark:text-amber-400">
                      +{diffFromStart} {isEn ? 'kg' : 'кг'}
                    </span>
                  </>
                ) : (
                  <>
                    <Minus className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-slate-500">0.0 {isEn ? 'kg' : 'кг'}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {isEn ? 'Measurement date:' : 'Дата замера:'}
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {isEn ? 'Note (optional):' : 'Заметка (опционально):'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isEn ? 'e.g., after morning run' : 'Например: после утренней пробежки'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {isEn ? 'Cancel' : 'Отмена'}
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs shadow-md transition active:scale-95"
            >
              {isEn ? 'Save Weight' : 'Сохранить вес'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
