import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { DiabetesType } from '../../types';
import { Sparkles, Check, ChevronRight, Activity, ShieldCheck, Heart } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';

interface InitialDiabetesTypeModalProps {
  isOpen: boolean;
  onSelectType: (type: DiabetesType) => void;
}

interface TypeOption {
  type: DiabetesType;
  titleRu: string;
  titleEn: string;
  descRu: string;
  descEn: string;
  badge?: string;
  isPopular?: boolean;
}

const TYPE_OPTIONS: TypeOption[] = [
  {
    type: 'type2',
    titleRu: 'Диабет 2 типа',
    titleEn: 'Type 2 Diabetes',
    descRu: 'Удобный контроль сахара, питания, лекарств, веса, активности и полезные статьи',
    descEn: 'Convenient control of glucose, meals, meds, weight, physical activity & knowledge base',
    isPopular: true,
  },
  {
    type: 'type1',
    titleRu: 'Диабет 1 типа',
    titleEn: 'Type 1 Diabetes',
    descRu: 'Расчет ХЕ, инсулиновые коэффициенты (УК, ФЧИ), активный инсулин IOB и болюсы',
    descEn: 'Carb ratio, ISF, Bread Units (XE), Active Insulin IOB and precise bolus calculations',
  },
  {
    type: 'prediabetes',
    titleRu: 'Преддиабет',
    titleEn: 'Prediabetes',
    descRu: 'Профилактика, снижение инсулинорезистентности, контроль питания и анализов',
    descEn: 'Prevention, reducing insulin resistance, food tracking and lab tests control',
  },
  {
    type: 'other',
    titleRu: 'Другой (LADA, MODY, Гестационный)',
    titleEn: 'Other (LADA, MODY, Gestational)',
    descRu: 'Специализированный учет показателей под наблюдением врача',
    descEn: 'Specialized glycemic tracking with healthcare professional guidance',
  },
  {
    type: 'unknown',
    titleRu: 'Пока не хочу указывать',
    titleEn: 'Skip for now',
    descRu: 'Вы сможете настроить тип в любое время в профиле',
    descEn: 'You can select or change your diabetes type at any time in settings',
  },
];

export const InitialDiabetesTypeModal: React.FC<InitialDiabetesTypeModalProps> = ({
  isOpen,
  onSelectType
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';
  const [selectedType, setSelectedType] = useState<DiabetesType>('type2');

  if (!isOpen) return null;

  const handleContinue = () => {
    onSelectType(selectedType);
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-lg my-8 bg-white dark:bg-[#0c141c] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 text-slate-900 dark:text-white">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-3xl bg-gradient-to-tr from-teal-500 to-emerald-400 text-slate-950 flex items-center justify-center shadow-lg shadow-teal-500/20">
            <Sparkles className="w-7 h-7" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
            {isRu ? 'Настроим DiabaAI под вас' : 'Personalize DiabaAI for you'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
            {isRu
              ? 'Какой у вас тип диабета? Приложение автоматически настроит главный экран, подсказки и инструменты.'
              : 'What type of diabetes do you manage? The app will customize dashboards, tools and guidance.'}
          </p>
        </div>

        <div className="space-y-2.5">
          {TYPE_OPTIONS.map((opt) => {
            const isSelected = selectedType === opt.type;
            return (
              <button
                type="button"
                key={opt.type}
                onClick={() => setSelectedType(opt.type)}
                className={`w-full p-4 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? 'border-teal-500 bg-teal-500/10 dark:bg-teal-500/15 ring-2 ring-teal-500/30 shadow-md'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-sm font-bold ${isSelected ? 'text-teal-700 dark:text-teal-300' : 'text-slate-800 dark:text-slate-200'}`}>
                      {isRu ? opt.titleRu : opt.titleEn}
                    </span>
                    {opt.isPopular && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-teal-500 text-slate-950">
                        {isRu ? 'Рекомендуем' : 'Popular'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {isRu ? opt.descRu : opt.descEn}
                  </p>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition ${
                    isSelected
                      ? 'border-teal-500 bg-teal-500 text-slate-950 font-bold'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={handleContinue}
            className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-teal-500 via-emerald-400 to-teal-400 text-slate-950 font-black text-sm hover:brightness-110 active:scale-[0.99] transition shadow-lg shadow-teal-500/25 flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{isRu ? 'Продолжить' : 'Continue'}</span>
            <ChevronRight className="w-4 h-4 stroke-[3]" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
