import React, { useState, useEffect } from 'react';
import { InsulinLog, UserProfile } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { calculateActiveBasalInsulin } from '../utils/deterministicMath';
import { formatHoursMinutesRu } from '../utils/formatFood';
import { 
  X, 
  Syringe, 
  Clock, 
  Calendar, 
  Check, 
  ShieldCheck, 
  Hourglass,
  BookOpen,
  Droplets,
  MapPin,
  AlertTriangle,
  Plus,
  Minus
} from 'lucide-react';
import { InsulinDirectoryModal } from '../modules/insulin/components/InsulinDirectoryModal';
import { InsulinProduct } from '../modules/insulin/types/insulin.types';
import { calculateVolumeMl, validateInsulinDose } from '../modules/insulin/validators/insulinValidator';
import { OFFICIAL_INSULIN_DATABASE } from '../modules/insulin/constants/insulinDatabase';
import { InsulinService } from '../modules/insulin/services/insulinService';

interface AddBasalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddInsulin?: (insulin: Omit<InsulinLog, 'id'>) => void;
  profile: UserProfile;
  insulinLogs?: InsulinLog[];
  initialUnits?: number;
}

const getTodayDateString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getCurrentTimeString = () => {
  const d = new Date();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
};

export const AddBasalModal: React.FC<AddBasalModalProps> = ({
  isOpen,
  onClose,
  onAddInsulin,
  profile,
  insulinLogs = [],
  initialUnits
}) => {
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  // Active basal status from 23-hour model with 60-min onset lag
  const activeBasalInfo = calculateActiveBasalInsulin(insulinLogs, Date.now(), 23, 60);

  // Helper to determine initial basal brand & concentration from profile or service
  const getActiveBasalInfo = () => {
    try {
      const userProfiles = InsulinService.getUserProfiles();
      const basalProf = userProfiles.find((p) => p.role === 'basal' && p.isActive !== false);
      if (basalProf) {
        const prod = OFFICIAL_INSULIN_DATABASE.find(
          (p) => p.id === basalProf.insulinProductId || p.tradeName.toLowerCase() === basalProf.tradeName.toLowerCase()
        );
        return {
          brand: basalProf.tradeName,
          concentration: basalProf.concentration || 'U-100',
          product: prod || OFFICIAL_INSULIN_DATABASE[3],
        };
      }
    } catch {}
    if (profile.basalInsulinName) {
      const prod = OFFICIAL_INSULIN_DATABASE.find(
        (p) => p.tradeName.toLowerCase() === profile.basalInsulinName?.toLowerCase()
      );
      return {
        brand: profile.basalInsulinName,
        concentration: 'U-100',
        product: prod || OFFICIAL_INSULIN_DATABASE[3],
      };
    }
    return {
      brand: 'Лантус',
      concentration: 'U-100',
      product: OFFICIAL_INSULIN_DATABASE[3],
    };
  };

  const initialBasal = getActiveBasalInfo();

  const defaultDose = initialUnits || profile.dailyBasalUnits || 16;
  const [basalUnits, setBasalUnits] = useState<string>(String(defaultDose));
  const [basalBrand, setBasalBrand] = useState<string>(initialBasal.brand);
  const [basalConcentration, setBasalConcentration] = useState<string>(initialBasal.concentration);
  const [basalInjectionSite, setBasalInjectionSite] = useState<string>('Бедро (переднебоковая)');
  const [selectedBasalProduct, setSelectedBasalProduct] = useState<InsulinProduct | undefined>(initialBasal.product);
  const [notes, setNotes] = useState<string>('Базальный фон (24ч)');

  // Date and time state
  const [useCustomDateTime, setUseCustomDateTime] = useState<boolean>(false);
  const [entryDate, setEntryDate] = useState<string>(getTodayDateString());
  const [entryTime, setEntryTime] = useState<string>(getCurrentTimeString());

  // Directory Modal state
  const [isInsulinDirectoryOpen, setIsInsulinDirectoryOpen] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  // Sync with profile or logs when opened
  useEffect(() => {
    if (isOpen) {
      const basal = getActiveBasalInfo();
      setBasalBrand(basal.brand);
      setBasalConcentration(basal.concentration);
      setSelectedBasalProduct(basal.product);
      setEntryDate(getTodayDateString());
      setEntryTime(getCurrentTimeString());
      setUseCustomDateTime(false);
      setIsSuccess(false);
      if (initialUnits) {
        setBasalUnits(String(initialUnits));
      }
    }
  }, [isOpen, profile.basalInsulinName, profile.dailyBasalUnits, initialUnits]);

  if (!isOpen) return null;

  const numericBasal = parseFloat(basalUnits.replace(',', '.')) || 0;
  const basalVal = validateInsulinDose(numericBasal, 'basal', basalConcentration);
  const basalVol = calculateVolumeMl(numericBasal, basalConcentration);

  const handleStep = (delta: number) => {
    const current = parseFloat(basalUnits.replace(',', '.')) || 0;
    const next = Math.max(1, Math.min(100, Math.round((current + delta) * 2) / 2));
    setBasalUnits(String(next));
  };

  const handleSetTimePreset = (preset: 'now' | 'today_22' | 'yesterday_22') => {
    if (preset === 'now') {
      setUseCustomDateTime(false);
      setEntryDate(getTodayDateString());
      setEntryTime(getCurrentTimeString());
      return;
    }
    setUseCustomDateTime(true);
    if (preset === 'today_22') {
      setEntryDate(getTodayDateString());
      setEntryTime('22:00');
    } else if (preset === 'yesterday_22') {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      setEntryDate(`${year}-${month}-${day}`);
      setEntryTime('22:00');
    }
  };

  const getEntryTimestamp = () => {
    if (!useCustomDateTime) {
      return new Date().toISOString();
    }
    try {
      const [year, month, day] = entryDate.split('-').map(Number);
      const [hours, minutes] = entryTime.split(':').map(Number);
      const date = new Date(year, month - 1, day, hours, minutes, 0);
      return date.toISOString();
    } catch {
      return new Date().toISOString();
    }
  };

  const formatSelectedDateTimePreview = (dateStr: string, timeStr: string) => {
    try {
      const [year, month, day] = dateStr.split('-').map(Number);
      const [hours, minutes] = timeStr.split(':').map(Number);
      const d = new Date(year, month - 1, day, hours, minutes);
      return d.toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US', {
        weekday: 'short',
        day: 'numeric',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return `${dateStr} ${timeStr}`;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (numericBasal <= 0 || !onAddInsulin) return;

    onAddInsulin({
      timestamp: getEntryTimestamp(),
      type: 'basal',
      brand: basalBrand.trim() || 'Лантус (Гларгин)',
      units: numericBasal,
      notes: notes.trim() || (language === 'ru' ? 'Базальный фон (24ч)' : 'Basal background (24h)'),
    });

    setIsSuccess(true);
    setTimeout(() => {
      setIsSuccess(false);
      onClose();
    }, 850);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
      <div 
        className={`w-full max-w-lg ${
          isLight ? 'bg-white border-slate-200 text-slate-900 shadow-2xl' : 'bg-[#0f1922] border-slate-800 text-slate-100 shadow-2xl'
        } border rounded-3xl overflow-hidden flex flex-col max-h-[90vh] transition-all`}
      >
        {/* Header */}
        <div className={`p-4 sm:p-5 border-b ${isLight ? 'border-slate-200 bg-sky-50/60' : 'border-slate-800 bg-[#13222f]'} flex items-center justify-between`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-500/40 text-sky-400 flex items-center justify-center shadow-inner">
              <Syringe className="w-5 h-5 transform rotate-90" />
            </div>
            <div>
              <h3 className={`text-base font-extrabold ${isLight ? 'text-slate-900' : 'text-white'} flex items-center gap-2`}>
                <span>{language === 'ru' ? '3. Длинный инсулин (Базальный)' : '3. Long-acting Insulin (Basal)'}</span>
                <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30">
                  {t('modal_tab_basal')}
                </span>
              </h3>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'} mt-0.5`}>
                {language === 'ru' ? 'Фоновый инсулин (профиль 24 часа)' : 'Background insulin (24h profile)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`w-8 h-8 rounded-xl flex items-center justify-center ${
              isLight ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            } transition cursor-pointer`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 min-h-0 overscroll-contain">
          {/* Success Banner */}
          {isSuccess && (
            <div className="p-3 bg-emerald-500/20 border border-emerald-500/50 rounded-2xl text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
              <div className="w-6 h-6 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                <Check className="w-4 h-4 stroke-[3]" />
              </div>
              <span>{language === 'ru' ? `Базальный инсулин ${numericBasal} ед. успешно сохранен!` : `Basal insulin ${numericBasal} u. saved!`}</span>
            </div>
          )}

          {/* Shared Date & Time Selector (Unified with AddEntryModal) */}
          <div className={`${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#091117] border-slate-800/90'} border rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-md`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className={`w-4 h-4 ${isLight ? 'text-sky-600' : 'text-sky-400'}`} />
                <span className={`text-xs font-bold ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                  {language === 'ru' ? 'Время фиксации инъекции' : 'Injection timestamp'}
                </span>
              </div>
              <div className={`flex items-center ${isLight ? 'bg-slate-200/80 border-slate-300' : 'bg-slate-900 border-slate-800'} rounded-lg p-1 border`}>
                <button
                  type="button"
                  onClick={() => handleSetTimePreset('now')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition flex items-center gap-1.5 ${
                    !useCustomDateTime
                      ? isLight ? 'bg-sky-500 text-white shadow-sm' : 'bg-sky-500 text-slate-950 shadow-sm shadow-sky-500/20 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{language === 'ru' ? 'Сейчас' : 'Now'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUseCustomDateTime(true)}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition flex items-center gap-1.5 ${
                    useCustomDateTime
                      ? isLight ? 'bg-sky-500 text-white shadow-sm' : 'bg-sky-500 text-slate-950 shadow-sm shadow-sky-500/20 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{language === 'ru' ? 'Указать время' : 'Set time'}</span>
                </button>
              </div>
            </div>

            {/* Quick Time Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className={`text-[10px] font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'} mr-1`}>
                {language === 'ru' ? 'Быстро:' : 'Quick:'}
              </span>
              <button
                type="button"
                onClick={() => handleSetTimePreset('today_22')}
                className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition ${
                  useCustomDateTime && entryTime === '22:00' && entryDate === getTodayDateString()
                    ? isLight ? 'bg-sky-100 text-sky-800 border-sky-400 ring-1 ring-sky-400' : 'bg-sky-500/20 text-sky-200 border-sky-500 ring-1 ring-sky-500/40'
                    : isLight ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300' : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
                }`}
              >
                {language === 'ru' ? 'Сегодня 22:00' : 'Today 22:00'}
              </button>
              <button
                type="button"
                onClick={() => handleSetTimePreset('yesterday_22')}
                className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition ${
                  useCustomDateTime && entryTime === '22:00' && entryDate !== getTodayDateString()
                    ? isLight ? 'bg-sky-100 text-sky-800 border-sky-400 ring-1 ring-sky-400' : 'bg-sky-500/20 text-sky-200 border-sky-500 ring-1 ring-sky-500/40'
                    : isLight ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300' : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
                }`}
              >
                {language === 'ru' ? 'Вчера 22:00' : 'Yesterday 22:00'}
              </button>
            </div>

            {useCustomDateTime ? (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'} mb-1`}>
                      {t('date')}
                    </label>
                    <input
                      type="date"
                      value={entryDate}
                      onChange={(e) => setEntryDate(e.target.value)}
                      className={`w-full ${
                        isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#111e28] border-slate-700 text-white'
                      } border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-sky-500 shadow-sm`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-300'} mb-1`}>
                      {t('time')}
                    </label>
                    <input
                      type="time"
                      value={entryTime}
                      onChange={(e) => setEntryTime(e.target.value)}
                      className={`w-full ${
                        isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#111e28] border-slate-700 text-white'
                      } border rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-sky-500 shadow-sm`}
                    />
                  </div>
                </div>

                <div className={`text-xs ${isLight ? 'text-sky-900 bg-sky-100/70 border-sky-300' : 'text-sky-300/90 bg-sky-950/40 border-sky-800/40'} border px-3 py-2 rounded-xl flex items-center justify-between`}>
                  <span className="flex items-center gap-1.5 font-medium">
                    <Clock className={`w-3.5 h-3.5 ${isLight ? 'text-sky-600' : 'text-sky-400'}`} />
                    <span>{language === 'ru' ? 'Указано:' : 'Specified:'}</span>
                  </span>
                  <span className="font-bold">{formatSelectedDateTimePreview(entryDate, entryTime)}</span>
                </div>
              </div>
            ) : (
              <div className={`text-xs ${isLight ? 'text-slate-600 bg-slate-100 border-slate-200' : 'text-slate-400 bg-slate-900/60 border-slate-800/80'} flex items-center justify-between px-3.5 py-2 rounded-xl border`}>
                <span>{language === 'ru' ? 'Время фиксации:' : 'Logged at:'}</span>
                <span className={`font-semibold ${isLight ? 'text-sky-700' : 'text-sky-400'}`}>
                  {new Date().toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}
                </span>
              </div>
            )}
          </div>

          {/* MAIN BASAL SECTION (Exact copy of AddEntryModal's Basal Tab Section) */}
          <div
            className={`border rounded-2xl p-4 transition-all space-y-3.5 ${
              isLight 
                ? 'bg-sky-50/50 border-sky-300 shadow-[0_0_15px_rgba(14,165,233,0.12)]' 
                : 'bg-[#091117] border-sky-500/60 shadow-[0_0_15px_rgba(14,165,233,0.1)]'
            }`}
          >
            {/* Title & Registry Button */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-sky-500/20 text-sky-400">
                  <Syringe className="w-4 h-4 transform rotate-90" />
                </div>
                <div>
                  <span className={`font-bold text-xs ${isLight ? 'text-slate-900' : 'text-slate-200'} block`}>
                    {language === 'ru' ? '3. Длинный инсулин (Базальный)' : '3. Long-acting Insulin (Basal)'}
                  </span>
                  <span className="text-[10px] text-sky-400 font-medium">
                    {language === 'ru' ? 'Фоновый инсулин' : 'Background insulin'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsInsulinDirectoryOpen(true)}
                className="flex items-center gap-1 text-[10px] font-bold text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 px-2.5 py-1 rounded-lg transition"
              >
                <BookOpen className="w-3 h-3 text-sky-400" />
                <span>{language === 'ru' ? 'Справочник' : 'Registry'}</span>
              </button>
            </div>

            {/* Active Basal Status Alert Box */}
            {activeBasalInfo.hasActiveBasal && (
              <div className={`p-2.5 rounded-xl text-xs space-y-1 ${
                isLight ? 'bg-sky-100 border-sky-300 text-sky-950' : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
              } border`}>
                <div className="flex items-center justify-between font-bold">
                  <div className="flex items-center gap-1.5 text-sky-400">
                    {activeBasalInfo.isLagPhase ? (
                      <Hourglass className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                    )}
                    <span>
                      {activeBasalInfo.isLagPhase
                        ? (language === 'ru'
                            ? `Пауза 60 мин (старт через ${activeBasalInfo.lagMinutesRemaining} мин)`
                            : `Pause 60 min (starts in ${activeBasalInfo.lagMinutesRemaining} min)`)
                        : (language === 'ru'
                            ? `Базальный активен (~${Math.floor((activeBasalInfo.latestBasal?.actionMinutesRemaining || 0) / 60)} ч ост.)`
                            : `Basal active (~${Math.floor((activeBasalInfo.latestBasal?.actionMinutesRemaining || 0) / 60)}h left)`)}
                    </span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-md border font-extrabold ${
                    isLight ? 'bg-sky-200 border-sky-400 text-sky-900' : 'bg-sky-500/20 border-sky-500/40 text-sky-300'
                  }`}>
                    {activeBasalInfo.latestBasal?.originalUnits} {language === 'ru' ? 'ед.' : 'u.'}
                  </span>
                </div>
                <p className={`text-[10px] ${isLight ? 'text-sky-800' : 'text-sky-300/80'} leading-tight`}>
                  {activeBasalInfo.isLagPhase
                    ? (language === 'ru'
                        ? `Укол сделан ${formatHoursMinutesRu(activeBasalInfo.latestBasal?.elapsedMinutes || 0)} назад. Включена пауза 60 минут перед началом отсчета 23-часового профиля.`
                        : `Injected ${activeBasalInfo.latestBasal?.elapsedMinutes}m ago. 60-min lag phase is active before 23h countdown starts.`)
                    : (language === 'ru'
                        ? `Предыдущий базальный инсулин работает стабильно (профиль 23 часа с учетом паузы 60 мин).`
                        : `Previous basal is working steadily (23h profile with 60m onset lag).`)}
                </p>
              </div>
            )}

            {/* Selected Basal Product Tag */}
            {selectedBasalProduct && (
              <div className={`px-3 py-1.5 ${isLight ? 'bg-sky-100/70 border-sky-300' : 'bg-sky-950/40 border-sky-500/30'} border rounded-xl flex items-center justify-between`}>
                <div className={`text-xs font-bold ${isLight ? 'text-sky-900' : 'text-sky-200'}`}>
                  {selectedBasalProduct.tradeNameRu || selectedBasalProduct.tradeName}
                </div>
                <span className={`text-[10px] ${isLight ? 'text-sky-700' : 'text-sky-300/80'} font-medium`}>
                  {selectedBasalProduct.tradeName !== selectedBasalProduct.tradeNameRu ? selectedBasalProduct.tradeName : ''}
                </span>
              </div>
            )}

            {/* Dose & Brand Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`block text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-400'} mb-1`}>
                  {language === 'ru' ? 'Доза длинного (ЕД)' : 'Basal dose (Units)'}
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold transition border cursor-pointer active:scale-95 shrink-0 ${
                      isLight 
                        ? 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 shadow-xs' 
                        : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700 shadow-xs'
                    }`}
                    title="-1 ед."
                  >
                    <Minus className="w-4 h-4" />
                  </button>

                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max="100"
                    value={basalUnits}
                    onChange={(e) => setBasalUnits(e.target.value)}
                    className={`w-full ${
                      isLight ? 'bg-white border-sky-400 text-sky-950 shadow-xs' : 'bg-[#111e28] border-sky-500/50 text-sky-300'
                    } border rounded-xl px-2 py-1.5 text-xl font-extrabold text-center focus:outline-none focus:ring-1 focus:ring-sky-400`}
                  />

                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold transition border cursor-pointer active:scale-95 shrink-0 ${
                      isLight 
                        ? 'bg-white hover:bg-slate-100 text-slate-800 border-slate-300 shadow-xs' 
                        : 'bg-slate-800 hover:bg-slate-700 text-white border-slate-700 shadow-xs'
                    }`}
                    title="+1 ед."
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className={`block text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-400'} mb-1`}>
                  {language === 'ru' ? 'Препарат и концентрация' : 'Brand & Concentration'}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={basalBrand}
                    onChange={(e) => setBasalBrand(e.target.value)}
                    placeholder="Лантус / Тресиба"
                    className={`w-full ${
                      isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-[#111e28] border-slate-700 text-slate-100'
                    } border rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-sky-500`}
                  />
                  <select
                    value={basalConcentration}
                    onChange={(e) => setBasalConcentration(e.target.value)}
                    className={`bg-[#111e28] ${
                      isLight ? 'bg-white border-slate-300 text-sky-800' : 'bg-[#111e28] border-slate-700 text-sky-300'
                    } border rounded-xl px-2 py-2 text-[10px] font-bold focus:outline-none focus:border-sky-500`}
                  >
                    <option value="U-100">U-100</option>
                    <option value="U-300">U-300</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Safety Warning */}
            {basalVal.warning && (
              <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-[11px] text-amber-300 flex items-start gap-1.5 animate-fadeIn">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
                <span>{basalVal.warning}</span>
              </div>
            )}

            {/* Calculated Volume Box */}
            <div className={`p-2.5 rounded-xl ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'} border space-y-1`}>
              <div className="flex items-center justify-between text-xs">
                <span className={`flex items-center gap-1 ${isLight ? 'text-slate-800' : 'text-slate-300'} font-semibold`}>
                  <Droplets className="w-3.5 h-3.5 text-sky-400" />
                  {language === 'ru' ? 'Расчетный объем:' : 'Calculated volume:'}
                  <strong className={`${isLight ? 'text-sky-900' : 'text-white'} ml-1`}>{basalVol} мл</strong>
                </span>
                <span className="text-[10px] text-sky-400 font-medium bg-sky-500/10 px-1.5 py-0.5 rounded border border-sky-500/20">
                  {basalConcentration}
                </span>
              </div>
              <p className={`text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'} leading-tight`}>
                {language === 'ru'
                  ? '⚠️ Важно: Вводите дозу строго в ЕДИНИЦАХ (ЕД) по шкале ручки. Не путайте единицы с миллилитрами!'
                  : '⚠️ Caution: Set your pen strictly in UNITS (U). Never inject milliliters!'}
              </p>
            </div>

            {/* Injection Site */}
            <div>
              <label className={`block text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-400'} mb-1 flex items-center gap-1`}>
                <MapPin className="w-3 h-3 text-sky-400" />
                {language === 'ru' ? 'Место инъекции (для базального рекомендуется бедро/ягодицы)' : 'Injection site'}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {['Бедро (переднебоковая)', 'Ягодица (верхненаружная)', 'Плечо (наружная)'].map((site) => (
                  <button
                    key={site}
                    type="button"
                    onClick={() => setBasalInjectionSite(site)}
                    className={`py-1.5 px-2 rounded-xl text-[10px] font-bold transition truncate border ${
                      basalInjectionSite === site
                        ? 'bg-sky-500 text-slate-950 font-black border-sky-400 shadow-xs'
                        : isLight
                        ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                        : 'bg-[#111e28] text-slate-400 hover:text-slate-200 border-slate-800'
                    }`}
                  >
                    {site.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Notes Input */}
            <div className="space-y-1">
              <label className={`block text-[11px] font-semibold ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                {language === 'ru' ? 'Заметка (необязательно):' : 'Note (optional):'}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={language === 'ru' ? 'Например: вечерний укол в бедро, нормальное самочувствие' : 'e.g., bedtime injection in thigh'}
                className={`w-full px-3 py-2 ${
                  isLight ? 'bg-white border-slate-300 text-slate-900 focus:border-sky-500' : 'bg-[#111e28] border-slate-800 text-slate-200 focus:border-sky-500'
                } border rounded-xl text-xs focus:outline-none`}
              />
            </div>

            {/* Medical Clinical Note Box */}
            <div className={`p-3 rounded-2xl border text-xs space-y-1 ${
              isLight ? 'bg-sky-50/70 border-sky-200 text-sky-950' : 'bg-sky-950/40 border-sky-500/30 text-sky-200'
            }`}>
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldCheck className={`w-4 h-4 ${isLight ? 'text-sky-700' : 'text-sky-400'} shrink-0`} />
                <span>{language === 'ru' ? 'Клиническое действие базального фона:' : 'Clinical action of basal background:'}</span>
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">
                {language === 'ru'
                  ? 'Базальный инсулин действует 20–24 часа, подавляет избыточный выброс глюкозы печенью и защищает от кетоацидоза. Введенная база автоматически оптимизирует расчетную дозу болюса для предотвращения гипогликемии.'
                  : 'Basal insulin acts 20-24 hours, suppressing hepatic glucose production and protecting against ketoacidosis. Active basal automatically optimizes bolus calculations to prevent hypoglycemia.'}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
              } cursor-pointer`}
            >
              {language === 'ru' ? 'Отмена' : 'Cancel'}
            </button>

            <button
              type="submit"
              disabled={numericBasal <= 0}
              className="px-6 py-2.5 bg-gradient-to-r from-sky-500 to-teal-400 hover:from-sky-400 hover:to-teal-300 text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-sky-500/25 active:scale-95 transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>
                {language === 'ru' ? `Сохранить длинный (${numericBasal || 0} ед)` : `Save Basal (${numericBasal || 0} u)`}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* Embedded Insulin Directory Modal */}
      {isInsulinDirectoryOpen && (
        <InsulinDirectoryModal
          isOpen={isInsulinDirectoryOpen}
          onClose={() => setIsInsulinDirectoryOpen(false)}
          language={language as 'ru' | 'en'}
          onSelectForProfile={(insulin: InsulinProduct, role: 'bolus' | 'basal') => {
            if (role === 'basal') {
              const name = insulin.tradeNameRu || insulin.tradeName;
              setBasalBrand(name);
              setBasalConcentration(insulin.concentration || 'U-100');
              setSelectedBasalProduct(insulin);
            }
          }}
        />
      )}
    </div>
  );
};
