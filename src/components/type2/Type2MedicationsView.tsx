import React, { useState, useEffect, useMemo } from 'react';
import { MedicationItem, MedicationLog, UserProfile } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  ShieldCheck, 
  Plus, 
  Trash2, 
  Check, 
  Clock, 
  AlertTriangle, 
  Info,
  Pill,
  CheckCircle2,
  Search,
  BookOpen,
  Calculator,
  X,
  Sparkles,
  ChevronRight,
  HelpCircle,
  Activity,
  HeartPulse
} from 'lucide-react';
import { 
  loadMedications, 
  addMedication, 
  deleteMedication, 
  loadMedicationLogs, 
  addMedicationLog, 
  deleteMedicationLog 
} from '../../services/type2StorageService';
import {
  MEDICATIONS_REFERENCE_DATABASE,
  MEDICATION_CATEGORIES,
  MedicationReferenceItem,
  searchMedications
} from '../../data/medicationsReferenceDatabase';
import { MedicationDosingCalculatorModal } from '../medications/MedicationDosingCalculatorModal';

interface Type2MedicationsViewProps {
  profile: UserProfile;
  isLight?: boolean;
}

export const Type2MedicationsView: React.FC<Type2MedicationsViewProps> = ({
  profile,
  isLight = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [meds, setMeds] = useState<MedicationItem[]>(() => loadMedications());
  const [logs, setLogs] = useState<MedicationLog[]>(() => loadMedicationLogs());
  const [showAddMedForm, setShowAddMedForm] = useState(false);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [showCalculatorModal, setShowCalculatorModal] = useState(false);
  const [catalogSelectedMed, setCatalogSelectedMed] = useState<MedicationReferenceItem | null>(null);

  // Form State for new medication in schedule
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [timeOfDay, setTimeOfDay] = useState('08:00');
  const [instruction, setInstruction] = useState('Во время еды');
  const [notes, setNotes] = useState('');

  // Medication Database Picker State within form
  const [dbSearchQuery, setDbSearchQuery] = useState('');
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<string>('all');
  const [selectedDbItem, setSelectedDbItem] = useState<MedicationReferenceItem | null>(null);

  // Sync listener
  useEffect(() => {
    const handleMedChange = () => setMeds(loadMedications());
    const handleLogChange = () => setLogs(loadMedicationLogs());

    window.addEventListener('diaba:type2-medications-changed', handleMedChange);
    window.addEventListener('diaba:type2-med-logs-changed', handleLogChange);
    return () => {
      window.removeEventListener('diaba:type2-medications-changed', handleMedChange);
      window.removeEventListener('diaba:type2-med-logs-changed', handleLogChange);
    };
  }, []);

  const todayStr = new Date().toISOString().slice(0, 10);

  // Filtered medications for the in-form picker
  const filteredDbMeds = useMemo(() => {
    return searchMedications(dbSearchQuery, selectedCategoryKey);
  }, [dbSearchQuery, selectedCategoryKey]);

  // Check which meds have been taken today
  const todayTakenMedIds = useMemo(() => {
    const taken = new Set<string>();
    logs.forEach((log) => {
      if (log.date === todayStr && log.medicationId) {
        taken.add(log.medicationId);
      }
    });
    return taken;
  }, [logs, todayStr]);

  const handleSelectMedFromDatabase = (item: MedicationReferenceItem, brandName?: string) => {
    setSelectedDbItem(item);
    const chosenName = brandName ? `${brandName} (${item.name})` : item.name;
    setName(chosenName);
    setDosage(item.defaultDosage);
    setTimeOfDay(item.defaultTimeOfDay);
    setInstruction(item.defaultInstruction);
    setNotes(item.advice);
  };

  const handleAddMedToSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    addMedication({
      name: name.trim(),
      dosage: dosage.trim() || undefined,
      timeOfDay,
      instruction: instruction.trim() || undefined,
      notes: notes.trim() || undefined,
      isActive: true,
    });

    setMeds(loadMedications());
    setName('');
    setDosage('');
    setNotes('');
    setSelectedDbItem(null);
    setShowAddMedForm(false);
  };

  const handleLogIntake = (med: MedicationItem) => {
    const currentTime = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
    addMedicationLog({
      medicationId: med.id,
      name: med.name,
      dosage: med.dosage,
      date: todayStr,
      time: currentTime,
      timestamp: new Date().toISOString(),
      notes: med.instruction,
    });
    setLogs(loadMedicationLogs());
  };

  const handleDeleteMed = (id: string) => {
    deleteMedication(id);
    setMeds(loadMedications());
  };

  const handleDeleteLog = (id: string) => {
    deleteMedicationLog(id);
    setLogs(loadMedicationLogs());
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 rounded-3xl bg-gradient-to-r from-sky-500/15 via-blue-500/10 to-transparent border border-sky-500/20">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              {isRu ? 'Лекарства и график приема' : 'Medication Schedule & Intake'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isRu
              ? 'Контроль регулярного приема назначенных врачом сахароснижающих и поддерживающих препаратов.'
              : 'Keep track of daily prescribed medications, dosages, and intake schedule.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowCalculatorModal(true)}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500/20 to-sky-500/20 hover:from-emerald-500/30 hover:to-sky-500/30 text-emerald-950 dark:text-emerald-200 font-bold text-xs transition flex items-center gap-2 cursor-pointer border border-emerald-500/30 shadow-sm"
          >
            <Calculator className="w-4 h-4 text-emerald-500 stroke-[2.5]" />
            <span>{isRu ? 'Калькулятор дозы (ХЕ и сахар)' : 'Dose & Meal Calculator'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCatalogModal(true)}
            className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs transition flex items-center gap-2 cursor-pointer border border-slate-200 dark:border-slate-700"
          >
            <BookOpen className="w-4 h-4 text-sky-500" />
            <span>{isRu ? 'Справочник препаратов' : 'Medication Guide'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAddMedForm(!showAddMedForm);
              if (!showAddMedForm) {
                setDbSearchQuery('');
                setSelectedCategoryKey('all');
              }
            }}
            className="px-5 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs transition flex items-center gap-2 shadow-lg shadow-sky-500/20 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>{isRu ? 'Добавить лекарство' : 'Add Medication'}</span>
          </button>
        </div>
      </div>

      {/* Strict Medical Disclaimer Notice */}
      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-300">
        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <span className="font-bold text-slate-900 dark:text-white block">
            {isRu ? 'Важное медицинское предупреждение' : 'Important Medical Notice'}
          </span>
          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {isRu
              ? 'База препаратов DiabaAI носит исключительно справочный характер. Приложение никогда не назначает, не корректирует и не отменяет препараты. Все назначения и дозировки согласовывайте строго с вашим лечащим врачом.'
              : 'The DiabaAI medication database is for reference only. It never prescribes, alters, or cancels medications. All regimens and dosages must be determined by your physician.'}
          </p>
        </div>
      </div>

      {/* Add Medication Form with Integrated Database Picker */}
      {showAddMedForm && (
        <form
          onSubmit={handleAddMedToSchedule}
          className="p-5 sm:p-6 rounded-3xl border border-sky-500/40 bg-white dark:bg-[#0c141d] shadow-xl space-y-5 animate-fade-in"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-sky-500/20 text-sky-500 flex items-center justify-center">
                <Pill className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isRu ? 'Добавить препарат в расписание' : 'Add Prescribed Medication'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowAddMedForm(false)}
              className="text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {isRu ? 'Скрыть' : 'Close'}
            </button>
          </div>

          {/* Database Quick Selector Component */}
          <div className="p-4 rounded-2xl bg-sky-50/50 dark:bg-sky-950/20 border border-sky-500/20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-sky-900 dark:text-sky-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                <span>{isRu ? 'Быстрый выбор из базы лекарств' : 'Pick from Medication Database'}</span>
              </label>
              <span className="text-[10px] text-sky-600 dark:text-sky-400 font-medium">
                {isRu ? 'Нажмите на препарат для автозаполнения' : 'Click to autofill dosage & timing'}
              </span>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={dbSearchQuery}
                onChange={(e) => setDbSearchQuery(e.target.value)}
                placeholder={
                  isRu
                    ? 'Поиск по названию или бренду (Метформин, Глюкофаж, Форсига, Оземпик, Диабетон...)'
                    : 'Search by brand or generic name (Metformin, Forxiga, Ozempic, Jardiance...)'
                }
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-white dark:bg-[#080d12] border border-sky-500/30 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:border-sky-500"
              />
              {dbSearchQuery && (
                <button
                  type="button"
                  onClick={() => setDbSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Category Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[11px]">
              {MEDICATION_CATEGORIES.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategoryKey(cat.key)}
                  className={`px-3 py-1 rounded-xl whitespace-nowrap font-medium transition cursor-pointer shrink-0 ${
                    selectedCategoryKey === cat.key
                      ? 'bg-sky-500 text-slate-950 font-bold shadow-sm'
                      : 'bg-white/80 dark:bg-slate-900/80 text-slate-600 dark:text-slate-400 border border-slate-200/60 dark:border-slate-800 hover:border-sky-400'
                  }`}
                >
                  {isRu ? cat.labelRu : cat.labelEn}
                </button>
              ))}
            </div>

            {/* Quick Medication Badges Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
              {filteredDbMeds.slice(0, 12).map((item) => {
                const isSelected = selectedDbItem?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => handleSelectMedFromDatabase(item)}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition ${
                      isSelected
                        ? 'bg-sky-500/20 border-sky-500 text-sky-900 dark:text-sky-100 shadow-sm'
                        : 'bg-white dark:bg-[#0c141d] border-slate-200 dark:border-slate-800 hover:border-sky-400/60 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <div className="font-bold text-xs truncate">{item.name}</div>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 shrink-0 font-medium">
                        {item.form === 'injection' ? (isRu ? 'Инъекция' : 'Inj') : (isRu ? 'Таблетки' : 'Tab')}
                      </span>
                    </div>

                    {item.tradeNames.length > 0 && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {isRu ? 'Бренды: ' : 'Brands: '}
                        <span className="text-slate-700 dark:text-slate-300 font-medium">
                          {item.tradeNames.slice(0, 3).join(', ')}
                        </span>
                      </div>
                    )}

                    <div className="text-[10px] text-sky-600 dark:text-sky-400 mt-1 flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" />
                      <span>{item.defaultInstruction}</span>
                    </div>
                  </div>
                );
              })}

              {filteredDbMeds.length === 0 && (
                <div className="col-span-full py-4 text-center text-xs text-slate-500">
                  {isRu
                    ? 'Препарат не найден в быстром списке. Вы можете ввести любое название вручную в форму ниже.'
                    : 'Not found in preset list. You can enter any custom medication name below.'}
                </div>
              )}
            </div>
          </div>

          {/* Form Fields for the Selected or Custom Medication */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Название препарата *' : 'Medication Name *'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isRu ? 'Например: Метформин (Глюкофаж)' : 'e.g. Metformin'}
                required
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Дозировка' : 'Dosage'}
              </label>
              <input
                type="text"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder={isRu ? '1000 мг, 1 таб.' : '1000 mg'}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-bold"
              />
            </div>
          </div>

          {/* Quick Dosage Pill Presets if medication is selected */}
          {selectedDbItem && selectedDbItem.standardDosages.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-slate-500 font-medium">
                {isRu ? 'Стандартные дозировки:' : 'Standard dosages:'}
              </span>
              {selectedDbItem.standardDosages.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDosage(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer border ${
                    dosage === d
                      ? 'bg-sky-500 text-slate-950 border-sky-500'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Время приема' : 'Time'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium"
                />
                {/* Fast time presets */}
                <button
                  type="button"
                  onClick={() => setTimeOfDay('08:00')}
                  className="px-2.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-sky-500/20"
                  title="Утро"
                >
                  08:00
                </button>
                <button
                  type="button"
                  onClick={() => setTimeOfDay('20:00')}
                  className="px-2.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-sky-500/20"
                  title="Вечер"
                >
                  20:00
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {isRu ? 'Правило / Указание к приему' : 'Instruction'}
              </label>
              <input
                type="text"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder={isRu ? 'Во время еды / Натощак' : 'With meal / Fasting'}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {isRu ? 'Комментарий / Совет врача' : 'Doctor note (optional)'}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isRu ? 'Например: запивать полным стаканом воды' : 'e.g. take with a full glass of water'}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs"
            />
          </div>

          {/* Informational Box for selected database medicine */}
          {selectedDbItem && (
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-sky-600 dark:text-sky-400">
                <Info className="w-4 h-4" />
                <span>{selectedDbItem.category} • МНН: {selectedDbItem.activeSubstance}</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {selectedDbItem.description}
              </p>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowAddMedForm(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800/60"
            >
              {isRu ? 'Отмена' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-sky-500 text-slate-950 font-black text-xs hover:brightness-110 transition shadow-md shadow-sky-500/20 cursor-pointer"
            >
              {isRu ? 'Сохранить в расписание' : 'Save Medication'}
            </button>
          </div>
        </form>
      )}

      {/* Today's Medication Checklist */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span>{isRu ? 'Прием лекарств сегодня' : "Today's Medication Checklist"}</span>
          <span className="text-[11px] normal-case text-slate-400">
            {todayTakenMedIds.size} из {meds.length} {isRu ? 'принято' : 'taken'}
          </span>
        </h3>

        {meds.length === 0 ? (
          <div className="p-8 text-center rounded-3xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-400 space-y-2">
            <p>{isRu ? 'Список назначенных препаратов пока пуст.' : 'No medications scheduled yet.'}</p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowAddMedForm(true)}
                className="px-4 py-2 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs hover:brightness-110"
              >
                {isRu ? '+ Добавить из базы' : '+ Add Medication'}
              </button>
              <button
                type="button"
                onClick={() => setShowCatalogModal(true)}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs hover:bg-slate-300 dark:hover:bg-slate-700"
              >
                {isRu ? 'Открыть справочник' : 'Open Directory'}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {meds.map((med) => {
              const isTaken = todayTakenMedIds.has(med.id);
              return (
                <div
                  key={med.id}
                  className={`p-4 rounded-2xl border transition flex items-center justify-between gap-3 ${
                    isTaken
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-white dark:bg-[#0c141d] border-slate-200 dark:border-slate-800 hover:border-sky-500/40'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-slate-900 dark:text-white">
                        {med.name}
                      </span>
                      {med.dosage && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          {med.dosage}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{med.timeOfDay}</span>
                      {med.instruction && <span>• {med.instruction}</span>}
                    </div>
                    {med.notes && (
                      <div className="text-[10px] text-slate-400 italic">
                        {med.notes}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isTaken ? (
                      <div className="px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 font-black text-xs flex items-center gap-1.5">
                        <Check className="w-4 h-4 stroke-[3]" />
                        <span>{isRu ? 'Принято' : 'Taken'}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleLogIntake(med)}
                        className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs transition cursor-pointer shadow-md shadow-sky-500/10"
                      >
                        {isRu ? 'Отметить прием' : 'Take'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteMed(med.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-500 transition rounded-lg hover:bg-rose-500/10 cursor-pointer"
                      title={isRu ? 'Удалить из расписания' : 'Remove from schedule'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* History of Medication Intake */}
      <div className="space-y-3 pt-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isRu ? 'Журнал приемов' : 'Intake History'}
        </h3>

        {logs.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            {isRu ? 'Записей о приеме пока нет' : 'No logs recorded yet'}
          </div>
        ) : (
          <div className="space-y-2">
            {logs.slice(0, 15).map((log) => {
              const d = new Date(log.timestamp);
              const dateText = d.toLocaleDateString(isRu ? 'ru-RU' : 'en-US', {
                day: 'numeric',
                month: 'short',
              });

              return (
                <div
                  key={log.id}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>{log.name}</span>
                        {log.dosage && <span className="text-slate-500 font-normal">({log.dosage})</span>}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {dateText} • {log.time}
                        {log.notes && <span> • {log.notes}</span>}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteLog(log.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-500 transition rounded-lg hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Standalone Medication Reference Catalog Modal */}
      {showCatalogModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in">
          <div className="w-full max-w-4xl max-h-[90vh] bg-white dark:bg-[#0c141d] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {isRu ? 'Справочник препаратов при диабете 2 типа' : 'Type 2 Diabetes Medication Directory'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isRu
                      ? 'Классы препаратов, торговые названия, механизмы действия и правила приема'
                      : 'Drug classes, brand names, mechanisms of action, and intake guidelines'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCatalogModal(false);
                  setCatalogSelectedMed(null);
                }}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
                {MEDICATION_CATEGORIES.map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setSelectedCategoryKey(cat.key)}
                    className={`px-3 py-1.5 rounded-xl whitespace-nowrap font-medium transition cursor-pointer shrink-0 ${
                      selectedCategoryKey === cat.key
                        ? 'bg-sky-500 text-slate-950 font-bold shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {isRu ? cat.labelRu : cat.labelEn}
                  </button>
                ))}
              </div>

              {/* Grid of Medications */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredDbMeds.map((med) => (
                  <div
                    key={med.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#080d12] hover:border-sky-500/50 transition space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-sky-600 dark:text-sky-400">
                          {med.category}
                        </div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                          {med.name}
                        </h4>
                        <div className="text-[11px] text-slate-500 font-medium">
                          МНН: {med.activeSubstance}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 shrink-0">
                        {med.form === 'injection' ? (isRu ? 'Инъекция' : 'Inj') : (isRu ? 'Таблетки' : 'Tab')}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {med.description}
                    </div>

                    {med.tradeNames.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                          {isRu ? 'Торговые названия:' : 'Brand names:'}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {med.tradeNames.map((trade) => (
                            <span
                              key={trade}
                              className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[11px] font-medium"
                            >
                              {trade}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-900 dark:text-amber-200 space-y-0.5">
                      <div className="font-bold flex items-center gap-1">
                        <Info className="w-3 h-3 text-amber-500" />
                        <span>{isRu ? 'Совет по приему:' : 'Guideline:'}</span>
                      </div>
                      <p>{med.advice}</p>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{med.defaultInstruction}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          handleSelectMedFromDatabase(med);
                          setShowCatalogModal(false);
                          setShowAddMedForm(true);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs hover:brightness-110 transition flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3 stroke-[3]" />
                        <span>{isRu ? 'Добавить себе' : 'Add to Schedule'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Medication & Meal Dose Calculator Modal */}
      {showCalculatorModal && (
        <MedicationDosingCalculatorModal
          isOpen={showCalculatorModal}
          onClose={() => setShowCalculatorModal(false)}
          profile={profile}
          onLogSaved={() => setLogs(loadMedicationLogs())}
        />
      )}
    </div>
  );
};

