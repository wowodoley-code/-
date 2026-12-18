import React from 'react';
import { createPortal } from 'react-dom';
import { DiabetesType } from '../../types';
import { AlertCircle, Check, X, ShieldCheck } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';

interface ChangeDiabetesTypeModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetType: DiabetesType;
  onConfirm: (newType: DiabetesType) => void;
}

const TYPE_NAMES_RU: Record<DiabetesType, string> = {
  type1: 'Диабет 1 типа',
  type2: 'Диабет 2 типа',
  prediabetes: 'Преддиабет',
  gestational: 'Гестационный диабет',
  lada: 'LADA диабет',
  mody: 'MODY диабет',
  other: 'Другой',
  unknown: 'Не указано'
};

const TYPE_NAMES_EN: Record<DiabetesType, string> = {
  type1: 'Type 1 Diabetes',
  type2: 'Type 2 Diabetes',
  prediabetes: 'Prediabetes',
  gestational: 'Gestational Diabetes',
  lada: 'LADA Diabetes',
  mody: 'MODY Diabetes',
  other: 'Other',
  unknown: 'Not specified'
};

export const ChangeDiabetesTypeModal: React.FC<ChangeDiabetesTypeModalProps> = ({
  isOpen,
  onClose,
  targetType,
  onConfirm
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  if (!isOpen) return null;

  const targetName = isRu ? TYPE_NAMES_RU[targetType] || targetType : TYPE_NAMES_EN[targetType] || targetType;

  const handleConfirm = () => {
    onConfirm(targetType);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-md bg-white dark:bg-[#0e1720] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 text-slate-900 dark:text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-500/15 border border-teal-500/30 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isRu ? 'Изменить тип диабета?' : 'Change diabetes type?'}
              </h3>
              <p className="text-xs text-teal-600 dark:text-teal-400 font-semibold">
                {isRu ? `Новый профиль: ${targetName}` : `New profile: ${targetName}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800/80 space-y-2">
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 font-medium">
            {isRu
              ? 'Ваши записи не будут удалены. Изменится только персонализация интерфейса и доступные функции.'
              : 'Your diary entries will not be deleted. Only interface personalization and available features will adapt.'}
          </p>
          <div className="flex items-center gap-2 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium pt-1">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isRu
                ? 'История сахаров, питания, веса и активности сохраняется полностью'
                : 'Glucose, meals, weight and activity logs remain fully preserved'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            {isRu ? 'Отмена' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 text-xs font-black hover:brightness-110 transition shadow-lg shadow-teal-500/20 cursor-pointer"
          >
            {isRu ? 'Изменить' : 'Change'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
