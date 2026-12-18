import React, { useState, useMemo } from 'react';
import { UserProfile, GlucoseReading, MedicationLog } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import {
  X,
  Calculator,
  Pill,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Activity,
  ShieldCheck,
  Info,
  Calendar,
  Sparkles,
} from 'lucide-react';
import {
  MEDICATIONS_REFERENCE_DATABASE,
  MedicationReferenceItem,
} from '../../data/medicationsReferenceDatabase';
import { addMedicationLog, loadMedications } from '../../services/type2StorageService';

interface MedicationDosingCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  latestReading?: GlucoseReading;
  onLogSaved?: () => void;
}

export const MedicationDosingCalculatorModal: React.FC<MedicationDosingCalculatorModalProps> = ({
  isOpen,
  onClose,
  profile,
  latestReading,
  onLogSaved,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  // State
  const [selectedMedId, setSelectedMedId] = useState<string>(MEDICATIONS_REFERENCE_DATABASE[0]?.id || '');
  const [customDosage, setCustomDosage] = useState<string>('');
  const [mealTiming, setMealTiming] = useState<'before' | 'with' | 'after' | 'independent'>('with');
  const [targetTime, setTargetTime] = useState<string>(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [glucoseLevel, setGlucoseLevel] = useState<string>(() => {
    return latestReading ? String(latestReading.value) : '6.5';
  });
  const [notes, setNotes] = useState<string>('');
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  // User configured medications
  const userMeds = useMemo(() => loadMedications(), []);

  // Selected med info
  const selectedMed = useMemo<MedicationReferenceItem | undefined>(() => {
    return MEDICATIONS_REFERENCE_DATABASE.find((m) => m.id === selectedMedId) || MEDICATIONS_REFERENCE_DATABASE[0];
  }, [selectedMedId]);

  // Active dosage
  const activeDosage = customDosage || selectedMed?.defaultDosage || '1 таб.';

  // Clinical calculation / recommendation
  const clinicalGuidance = useMemo(() => {
    if (!selectedMed) return null;

    const sugar = parseFloat(glucoseLevel.replace(',', '.')) || 0;
    const isHypo = sugar > 0 && sugar < 4.0;
    const isHigh = sugar > 10.0;

    let warning: string | null = null;
    let recommendation = selectedMed.advice || selectedMed.defaultInstruction;
    let timingTip = selectedMed.defaultInstruction;

    if (selectedMed.categoryKey === 'biguanides') {
      timingTip = isRu ? 'Во время или сразу после еды' : 'With or immediately after meal';
      if (mealTiming === 'before') {
        warning = isRu
          ? 'Метформин натощак может вызвать тошноту или дискомфорт в ЖКТ. Рекомендуется принимать во время или после еды.'
          : 'Metformin on an empty stomach can cause gastrointestinal upset. Take with or after food.';
      }
    } else if (selectedMed.categoryKey === 'sulfonylurea') {
      timingTip = isRu ? 'За 15–30 минут до основного приема пищи' : '15-30 min before main meal';
      if (isHypo) {
        warning = isRu
          ? 'Внимание! Сахар ниже 4.0 ммоль/л. Прием стимуляторов секреции может усилить гипогликемию. Сначала купируйте гипогликемию (быстрые углеводы)!'
          : 'Caution! Blood glucose is under 4.0 mmol/L. Taking secretagogues can worsen hypoglycemia!';
      }
    } else if (selectedMed.categoryKey === 'sglt2') {
      timingTip = isRu ? 'Утром, запивая полным стаканом воды' : 'In the morning with a full glass of water';
      recommendation = isRu
        ? 'Глифлозины выводят избыток сахара с мочой. Обязательно соблюдайте питьевой режим (1.5-2 литра чистой воды в день).'
        : 'SGLT-2 inhibitors excrete excess glucose in urine. Ensure adequate hydration (1.5-2L water/day).';
    } else if (selectedMed.categoryKey === 'glp1') {
      timingTip = isRu ? '1 раз в неделю или 1 раз в сутки независимо от еды' : 'Once weekly or once daily independently of meals';
    }

    return {
      warning,
      recommendation,
      timingTip,
      isHypo,
      isHigh,
    };
  }, [selectedMed, glucoseLevel, mealTiming, isRu]);

  if (!isOpen) return null;

  const handleSave = () => {
    if (!selectedMed) return;

    const now = new Date();
    const [hh, mm] = targetTime.split(':');
    if (hh !== undefined && mm !== undefined) {
      now.setHours(parseInt(hh, 10), parseInt(mm, 10), 0, 0);
    }

    const timingMap = {
      before: isRu ? 'До еды' : 'Before meal',
      with: isRu ? 'Во время еды' : 'With meal',
      after: isRu ? 'После еды' : 'After meal',
      independent: isRu ? 'Вне зависимости от еды' : 'Independent of meals',
    };

    const mealNote = timingMap[mealTiming];
    const fullNotes = [
      mealNote,
      glucoseLevel ? `${isRu ? 'СК' : 'BG'}: ${glucoseLevel} ${isRu ? 'ммоль/л' : 'mmol/L'}` : null,
      notes.trim() || null,
    ]
      .filter(Boolean)
      .join(' | ');

    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    addMedicationLog({
      medicationId: selectedMed.id,
      name: selectedMed.name,
      dosage: activeDosage,
      date: dateStr,
      time: timeStr,
      timestamp: now.toISOString(),
      notes: fullNotes,
    });

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      if (onLogSaved) onLogSaved();
      onClose();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-lg bg-[#0d161f] border border-emerald-500/30 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-[#111e28]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-slate-950 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Calculator className="w-5 h-5 font-bold" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                <span>{isRu ? 'Калькулятор дозирования и приема' : 'Medication Dosing & Timing'}</span>
              </h3>
              <p className="text-xs text-slate-400">
                {isRu ? 'Режим приема с учетом еды и текущего сахара крови' : 'Optimal timing with meals and current blood glucose'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1">
          {/* Medication Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Pill className="w-3.5 h-3.5 text-emerald-400" />
              <span>{isRu ? 'Выберите препарат:' : 'Select Medication:'}</span>
            </label>
            <select
              value={selectedMedId}
              onChange={(e) => {
                setSelectedMedId(e.target.value);
                const found = MEDICATIONS_REFERENCE_DATABASE.find((m) => m.id === e.target.value);
                if (found) {
                  setCustomDosage(found.defaultDosage);
                }
              }}
              className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-3 py-2.5 text-sm font-semibold text-white focus:outline-none focus:border-emerald-500"
            >
              {MEDICATIONS_REFERENCE_DATABASE.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.tradeNames.slice(0, 2).join(', ')}) — {m.category}
                </option>
              ))}
            </select>
          </div>

          {/* Dosage & Current Glucose */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                {isRu ? 'Дозировка' : 'Dosage'}
              </label>
              <input
                type="text"
                value={customDosage || selectedMed?.defaultDosage || ''}
                onChange={(e) => setCustomDosage(e.target.value)}
                placeholder={selectedMed?.defaultDosage || '1000 мг'}
                className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-emerald-300 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1 flex items-center justify-between">
                <span>{isRu ? 'Текущий сахар' : 'Current Glucose'}</span>
                <span className="text-[10px] text-slate-400">ммоль/л</span>
              </label>
              <input
                type="number"
                step="0.1"
                value={glucoseLevel}
                onChange={(e) => setGlucoseLevel(e.target.value)}
                className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-3 py-2 text-xs font-extrabold text-amber-300 text-center focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Meal Timing Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-teal-400" />
              <span>{isRu ? 'Отношение к приему пищи:' : 'Timing relative to meal:'}</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
              {[
                { id: 'before', labelRu: 'До еды', labelEn: 'Before' },
                { id: 'with', labelRu: 'Во время еды', labelEn: 'With meal' },
                { id: 'after', labelRu: 'После еды', labelEn: 'After meal' },
                { id: 'independent', labelRu: 'Вне еды', labelEn: 'Anytime' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMealTiming(opt.id as any)}
                  className={`py-2 px-2 rounded-xl text-center font-bold transition text-xs ${
                    mealTiming === opt.id
                      ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                      : 'bg-[#111e28] text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {isRu ? opt.labelRu : opt.labelEn}
                </button>
              ))}
            </div>
          </div>

          {/* Clinical Guidance Card */}
          {clinicalGuidance && (
            <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-400 font-bold">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{isRu ? 'Клинический протокол приема:' : 'Clinical Protocol:'}</span>
              </div>
              <p className="text-slate-300 text-[11px] leading-relaxed">
                {clinicalGuidance.timingTip}
              </p>
              {clinicalGuidance.recommendation && (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-200">
                  {clinicalGuidance.recommendation}
                </div>
              )}
              {clinicalGuidance.warning && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-300 flex items-start gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{clinicalGuidance.warning}</span>
                </div>
              )}
            </div>
          )}

          {/* Time & Notes */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                {isRu ? 'Время' : 'Time'}
              </label>
              <input
                type="time"
                value={targetTime}
                onChange={(e) => setTargetTime(e.target.value)}
                className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white text-center font-bold"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                {isRu ? 'Заметки (самочувствие, еда)' : 'Notes'}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isRu ? 'Например: легкий завтрак' : 'e.g. light breakfast'}
                className="w-full bg-[#111e28] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-800 bg-[#091117] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 transition"
          >
            {isRu ? 'Отмена' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={savedSuccess}
            className="flex-1 py-2.5 px-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:scale-98 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-1.5 disabled:opacity-70"
          >
            {savedSuccess ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-slate-950" />
                <span>{isRu ? 'Прием записан в историю!' : 'Logged to History!'}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{isRu ? 'Записать прием в историю' : 'Log Intake to History'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
