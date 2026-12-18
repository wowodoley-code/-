import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  Syringe,
  CheckCircle2,
  Activity,
  ShieldAlert,
  Plus,
  Layers,
  Thermometer,
  BookmarkPlus
} from 'lucide-react';
import { InsulinProduct, InsulinCategory, UserInsulinProfile } from '../types/insulin.types';
import { OFFICIAL_INSULIN_DATABASE, INSULIN_CATEGORIES_METADATA } from '../constants/insulinDatabase';
import { InsulinService } from '../services/insulinService';
import { calculateVolumeMl, MEDICAL_SAFETY_DISCLAIMER_RU } from '../validators/insulinValidator';
import { useTheme } from '../../../context/ThemeContext';

interface InsulinDirectoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: 'ru' | 'en';
  onSelectForProfile?: (insulin: InsulinProduct, role: 'bolus' | 'basal') => void;
  initialSelectedId?: string;
  initialRole?: 'bolus' | 'basal' | null;
}

export const InsulinDirectoryModal: React.FC<InsulinDirectoryModalProps> = ({
  isOpen,
  onClose,
  language = 'ru',
  onSelectForProfile,
  initialSelectedId,
  initialRole,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [insulins, setInsulins] = useState<InsulinProduct[]>(OFFICIAL_INSULIN_DATABASE);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [userProfiles, setUserProfiles] = useState<UserInsulinProfile[]>(() => InsulinService.getUserProfiles());

  const getInitialSelectedInsulin = (productList: InsulinProduct[]): InsulinProduct | null => {
    if (initialSelectedId) {
      const found = productList.find((i) => i.id === initialSelectedId);
      if (found) return found;
    }
    if (initialRole) {
      const targetProf = userProfiles.find((p) => p.role === initialRole);
      if (targetProf) {
        const found = productList.find(
          (i) => i.id === targetProf.insulinProductId || i.tradeNameRu === targetProf.tradeName || i.tradeName === targetProf.tradeName
        );
        if (found) return found;
      }
    }
    try {
      const lastId = localStorage.getItem('diaba_last_selected_insulin_id');
      if (lastId) {
        const found = productList.find((i) => i.id === lastId);
        if (found) return found;
      }
    } catch {}
    const bolus = userProfiles.find((p) => p.role === 'bolus');
    if (bolus) {
      const found = productList.find((i) => i.id === bolus.insulinProductId || i.tradeNameRu === bolus.tradeName);
      if (found) return found;
    }
    const basal = userProfiles.find((p) => p.role === 'basal');
    if (basal) {
      const found = productList.find((i) => i.id === basal.insulinProductId || i.tradeNameRu === basal.tradeName);
      if (found) return found;
    }
    return productList[0] || null;
  };

  const [selectedInsulin, setSelectedInsulin] = useState<InsulinProduct | null>(() =>
    getInitialSelectedInsulin(OFFICIAL_INSULIN_DATABASE)
  );
  const [mobileTab, setMobileTab] = useState<'list' | 'details' | 'saved'>('list');
  const [calculatorUnits, setCalculatorUnits] = useState<string>('10');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [lastAssignedRole, setLastAssignedRole] = useState<'bolus' | 'basal' | null>(null);

  // New Custom Insulin Modal state
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customTradeName, setCustomTradeName] = useState('');
  const [customInn, setCustomInn] = useState('');
  const [customCategory, setCustomCategory] = useState<InsulinCategory>('rapid_acting');
  const [customManufacturer, setCustomManufacturer] = useState('');
  const [customConcentration, setCustomConcentration] = useState('U-100');

  useEffect(() => {
    InsulinService.getAllInsulins().then((data) => {
      if (data && data.length > 0) {
        setInsulins(data);
        setSelectedInsulin((prev) => {
          if (prev) {
            const found = data.find((i) => i.id === prev.id);
            if (found) return found;
          }
          return getInitialSelectedInsulin(data);
        });
      }
    });

    const refreshProfiles = () => {
      setUserProfiles(InsulinService.getUserProfiles());
    };

    window.addEventListener('diaba_insulin_profile_changed', refreshProfiles);
    window.addEventListener('storage', refreshProfiles);

    return () => {
      window.removeEventListener('diaba_insulin_profile_changed', refreshProfiles);
      window.removeEventListener('storage', refreshProfiles);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      const refreshed = InsulinService.getUserProfiles();
      setUserProfiles(refreshed);
      setSelectedInsulin((prev) => {
        if (initialSelectedId) {
          const found = insulins.find((i) => i.id === initialSelectedId);
          if (found) return found;
        }
        if (initialRole) {
          const targetProf = refreshed.find((p) => p.role === initialRole);
          if (targetProf) {
            const found = insulins.find(
              (i) => i.id === targetProf.insulinProductId || i.tradeNameRu === targetProf.tradeName || i.tradeName === targetProf.tradeName
            );
            if (found) return found;
          }
        }
        if (prev) {
          const found = insulins.find((i) => i.id === prev.id);
          if (found) return found;
        }
        return getInitialSelectedInsulin(insulins);
      });
    }
  }, [isOpen, initialSelectedId, initialRole]);

  if (!isOpen) return null;

  const bolusProfile = userProfiles.find((p) => p.role === 'bolus');
  const basalProfile = userProfiles.find((p) => p.role === 'basal');

  const bolusProduct = insulins.find(
    (i) => i.id === bolusProfile?.insulinProductId || i.tradeNameRu === bolusProfile?.tradeName || i.tradeName === bolusProfile?.tradeName
  );
  const basalProduct = insulins.find(
    (i) => i.id === basalProfile?.insulinProductId || i.tradeNameRu === basalProfile?.tradeName || i.tradeName === basalProfile?.tradeName
  );

  const filtered = insulins.filter((item) => {
    if (selectedCategory !== 'all' && item.category !== selectedCategory) {
      return false;
    }
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      item.tradeName.toLowerCase().includes(q) ||
      item.tradeNameRu.toLowerCase().includes(q) ||
      item.inn.toLowerCase().includes(q) ||
      item.innEn.toLowerCase().includes(q) ||
      item.manufacturer.toLowerCase().includes(q) ||
      item.categoryLabelRu.toLowerCase().includes(q)
    );
  });

  const handleSelectRole = (role: 'bolus' | 'basal', overrideInsulin?: InsulinProduct) => {
    const targetInsulin = overrideInsulin || selectedInsulin;
    if (!targetInsulin) return;
    
    // Create new profile
    const profile: UserInsulinProfile = {
      id: `profile-${role}-${Date.now()}`,
      userId: 'current-user',
      role,
      insulinProductId: targetInsulin.id,
      tradeName: targetInsulin.tradeNameRu,
      category: targetInsulin.category,
      concentration: targetInsulin.concentration,
      unitsPerMl: targetInsulin.unitsPerMl,
      penStepUnits: 1.0,
      preferredDevice: targetInsulin.compatibleDevices[0] || 'Шприц-ручка',
      preferredSites: role === 'bolus' ? ['abdomen', 'arm'] : ['thigh', 'buttock'],
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    InsulinService.saveUserProfile(profile);
    setUserProfiles(InsulinService.getUserProfiles());
    setLastAssignedRole(role);
    setSelectedInsulin(targetInsulin);
    try {
      localStorage.setItem('diaba_last_selected_insulin_id', targetInsulin.id);
      if (role === 'bolus') {
        localStorage.setItem('diaba_last_selected_bolus_brand', targetInsulin.tradeNameRu);
      } else {
        localStorage.setItem('diaba_last_selected_basal_brand', targetInsulin.tradeNameRu);
      }
    } catch {}

    if (onSelectForProfile) {
      onSelectForProfile(targetInsulin, role);
    }

    setFeedbackMessage(
      language === 'ru'
        ? `Препарат "${targetInsulin.tradeNameRu}" успешно закреплен в блоке "Мой ${role === 'bolus' ? 'Болюс' : 'Базал'}"!`
        : `"${targetInsulin.tradeNameRu}" successfully saved to My ${role === 'bolus' ? 'Bolus' : 'Basal'} block!`
    );

    setTimeout(() => {
      setFeedbackMessage(null);
    }, 4500);
  };

  const handleRemoveRole = (role: 'bolus' | 'basal') => {
    InsulinService.removeUserProfile(role);
    setUserProfiles(InsulinService.getUserProfiles());
    setFeedbackMessage(
      language === 'ru'
        ? `Препарат удален из блока "Мой ${role === 'bolus' ? 'Болюс' : 'Базал'}"`
        : `Removed from My ${role === 'bolus' ? 'Bolus' : 'Basal'}`
    );
    setTimeout(() => {
      setFeedbackMessage(null);
    }, 3000);
  };

  const handleSaveCustom = async () => {
    if (!customTradeName.trim() || !customInn.trim()) return;

    const newProd: InsulinProduct = {
      id: `custom-${Date.now()}`,
      tradeName: customTradeName.trim(),
      tradeNameRu: customTradeName.trim(),
      inn: customInn.trim(),
      innEn: customInn.trim(),
      category: customCategory,
      categoryLabelRu: INSULIN_CATEGORIES_METADATA.find(c => c.category === customCategory)?.labelRu || 'Пользовательский',
      manufacturer: customManufacturer.trim() || 'Индивидуальный',
      country: 'РФ / СНГ',
      concentration: customConcentration,
      unitsPerMl: customConcentration.includes('300') ? 300 : customConcentration.includes('200') ? 200 : 100,
      releaseForms: [{ form: 'pen', formLabelRu: 'Шприц-ручка 3 мл', volumeMl: 3, totalUnits: 300 }],
      compatibleDevices: ['Шприц-ручка', 'Шприцы'],
      colorCode: '#0ea5e9',
      storageConditionsRu: 'В холодильнике при 2–8°C.',
      officialSources: [{ name: 'Введено пользователем' }],
      pharmacodynamics: {
        onsetMinutesMin: 15,
        onsetMinutesMax: 30,
        onsetDisplay: '15–30 мин',
        peakHoursMin: 1.0,
        peakHoursMax: 3.0,
        peakDisplay: '1–3 ч',
        durationHoursMin: 4.0,
        durationHoursMax: 6.0,
        durationDisplay: '4–6 ч',
        profileCurveType: 'sharp_peak',
        curveDescriptionRu: 'Пользовательский профиль действия.'
      },
      descriptionRu: 'Индивидуально добавленный препарат в справочник DiabaAI.',
      safetyNotesRu: 'Убедитесь в соответствии с назначением вашего лечащего врача.',
      isActive: true,
      isCustom: true,
    };

    await InsulinService.saveCustomInsulin(newProd);
    setInsulins(prev => [newProd, ...prev]);
    setSelectedInsulin(newProd);
    setShowAddCustom(false);
    setCustomTradeName('');
    setCustomInn('');
  };

  const calcUnitsNum = parseFloat(calculatorUnits) || 0;
  const calcVol = selectedInsulin ? calculateVolumeMl(calcUnitsNum, selectedInsulin.concentration) : 0;

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 ${
      isLight ? 'bg-white sm:bg-slate-900/50' : 'bg-[#0d161f] sm:bg-slate-950/85'
    } sm:backdrop-blur-sm overflow-hidden`}>
      <div className={`relative w-full max-w-5xl ${
        isLight ? 'bg-white border-slate-200 text-slate-900 sm:shadow-2xl' : 'bg-[#0d161f] border-slate-800 text-white sm:shadow-2xl'
      } sm:border sm:rounded-3xl overflow-hidden flex flex-col h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:ring-1 sm:ring-teal-500/20 transition-colors`}>
        
        {/* Header */}
        <div className={`flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b ${
          isLight ? 'border-slate-200 bg-slate-50/90' : 'border-slate-800/80 bg-[#091017]'
        } shrink-0`}>
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className={`p-2 sm:p-2.5 rounded-2xl ${
              isLight ? 'bg-teal-50 text-teal-700 ring-1 ring-teal-200 shadow-xs' : 'bg-teal-500/10 text-teal-400 ring-1 ring-teal-500/30'
            }`}>
              <Syringe className="w-4 h-4 sm:w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-sm sm:text-lg font-bold flex items-center gap-1.5 sm:gap-2 ${
                isLight ? 'text-slate-900' : 'text-slate-100'
              }`}>
                <span>{language === 'ru' ? 'База инсулинов' : 'Insulin Registry'}</span>
                <span className={`text-[10px] px-1.5 sm:px-2 py-0.5 rounded-full font-bold border ${
                  isLight ? 'bg-teal-50 text-teal-800 border-teal-200' : 'bg-teal-500/20 text-teal-300 border-teal-500/30'
                }`}>
                  {insulins.length}
                </span>
              </h2>
              <p className={`text-[11px] sm:text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} hidden xs:block`}>
                {language === 'ru'
                  ? 'Фармакодинамика, профили действия, концентрации U-100/300'
                  : 'Pharmacodynamics and concentration profiles'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => setShowAddCustom(true)}
              className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border transition shadow-xs active:scale-95 cursor-pointer ${
                isLight 
                  ? 'bg-slate-100 hover:bg-slate-200 text-teal-800 border-slate-200' 
                  : 'bg-slate-800 hover:bg-slate-700 text-teal-300 border-slate-700'
              }`}
            >
              <Plus className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
              <span>{language === 'ru' ? 'Свой' : 'Custom'}</span>
            </button>
            <button
              onClick={onClose}
              className={`p-1.5 sm:p-2 rounded-xl transition active:scale-95 cursor-pointer ${
                isLight ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-100' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mobile View Switcher (Tabs for small screens) */}
        <div className={`md:hidden flex items-center border-b p-1.5 gap-1.5 shrink-0 ${
          isLight ? 'border-slate-200 bg-slate-100/90' : 'border-slate-800 bg-[#070d13]'
        }`}>
          <button
            type="button"
            onClick={() => setMobileTab('list')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
              mobileTab === 'list' || mobileTab === 'details'
                ? isLight
                  ? 'bg-teal-100/80 text-teal-900 border border-teal-300 shadow-xs'
                  : 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-sm'
                : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{language === 'ru' ? 'Каталог' : 'Catalog'} ({filtered.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('saved')}
            className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer ${
              mobileTab === 'saved'
                ? isLight
                  ? 'bg-amber-100/90 text-amber-950 border border-amber-300 shadow-xs'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>{language === 'ru' ? 'Мои препараты' : 'Saved'} ({(bolusProfile ? 1 : 0) + (basalProfile ? 1 : 0)}/2)</span>
          </button>
        </div>

        {/* Feedback alert if drug set */}
        {feedbackMessage && (
          <div className={`border-b px-4 sm:px-6 py-2.5 flex items-center justify-between text-xs font-semibold animate-in slide-in-from-top-2 shrink-0 ${
            isLight ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-emerald-950/90 border-emerald-800/80 text-emerald-200'
          }`}>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{feedbackMessage}</span>
            </div>
            <button onClick={() => setFeedbackMessage(null)} className="text-emerald-600 dark:text-emerald-400 hover:opacity-80 p-1 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* DEDICATED HIGHLIGHTED BLOCK: MY BASAL & MY BOLUS */}
        <div
          id="my-assigned-insulins-block"
          className={`${
            mobileTab === 'saved' ? 'block' : 'hidden md:block'
          } px-3 sm:px-6 py-2.5 sm:py-3.5 ${
            isLight 
              ? 'bg-gradient-to-r from-teal-50/70 via-slate-50 to-teal-50/70 border-b-2 border-teal-200 shadow-xs' 
              : 'bg-gradient-to-r from-[#0a1622] via-[#0d1d2c] to-[#0a1622] border-b-2 border-teal-500/30 shadow-inner'
          } shrink-0 overflow-y-auto max-h-[35vh] sm:max-h-none`}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-teal-500"></span>
              </span>
              <h3 className={`text-xs sm:text-sm font-black uppercase tracking-wider flex items-center gap-1.5 ${
                isLight ? 'text-teal-900' : 'text-teal-300'
              }`}>
                <BookmarkPlus className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
                <span>{language === 'ru' ? 'Мои сохраненные препараты' : 'My Saved Insulins'}</span>
              </h3>
            </div>
            <span className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'} hidden sm:inline-block`}>
              {language === 'ru'
                ? 'Автоматически используются в расчетах доз и дневнике'
                : 'Auto-applied in bolus calculator & logbook'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
            {/* BOLUS CARD */}
            <div
              className={`relative rounded-2xl p-2.5 sm:p-3.5 transition-all border ${
                bolusProfile
                  ? isLight
                    ? 'bg-amber-50/80 border-amber-300 shadow-xs ring-1 ring-amber-300'
                    : 'bg-amber-950/25 border-amber-500/40 shadow-md shadow-amber-950/30 ring-1 ring-amber-500/20'
                  : isLight
                    ? 'bg-white/80 border-dashed border-slate-300 text-slate-500'
                    : 'bg-slate-900/60 border-dashed border-slate-700/80 text-slate-400'
              } ${lastAssignedRole === 'bolus' ? 'ring-2 ring-amber-400' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-lg font-extrabold text-[10px] uppercase tracking-wide border ${
                    isLight 
                      ? 'bg-amber-100 text-amber-900 border-amber-300' 
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}>
                    ⚡ {language === 'ru' ? 'Мой Болюс (на еду)' : 'My Bolus'}
                  </span>
                  {bolusProfile && (
                    <span className={`text-[10px] font-semibold ${isLight ? 'text-amber-800' : 'text-amber-400'}`}>
                      {bolusProfile.concentration}
                    </span>
                  )}
                </div>

                {bolusProfile && (
                  <div className="flex items-center gap-1">
                    {bolusProduct && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInsulin(bolusProduct);
                          setMobileTab('details');
                        }}
                        className={`text-[10px] px-2 py-0.5 rounded-lg font-medium transition cursor-pointer ${
                          isLight 
                            ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-200' 
                            : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200'
                        }`}
                        title={language === 'ru' ? 'Открыть в справочнике' : 'View in directory'}
                      >
                        {language === 'ru' ? 'Показать' : 'View'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveRole('bolus')}
                      className={`text-[10px] px-1.5 py-0.5 rounded-lg transition cursor-pointer ${
                        isLight 
                          ? 'bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-700 border border-slate-200' 
                          : 'bg-slate-800 hover:bg-red-900/50 text-slate-400 hover:text-red-300'
                      }`}
                      title={language === 'ru' ? 'Снять закрепление' : 'Clear'}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              {bolusProfile ? (
                <div className="mt-1.5 space-y-0.5">
                  <div className={`text-xs sm:text-base font-black flex items-center gap-2 ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}>
                    <span>{bolusProfile.tradeName}</span>
                    {bolusProduct && (
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                        style={{ backgroundColor: bolusProduct.colorCode }}
                      />
                    )}
                  </div>
                  <div className={`text-[10px] sm:text-[11px] font-medium flex items-center gap-2 flex-wrap ${
                    isLight ? 'text-amber-800/90' : 'text-amber-200/80'
                  }`}>
                    <span>{bolusProduct?.categoryLabelRu || bolusProfile.category}</span>
                    {bolusProduct?.pharmacodynamics && (
                      <span>⏱️ {bolusProduct.pharmacodynamics.durationDisplay}</span>
                    )}
                  </div>
                </div>
              ) : (
                <div className={`mt-1.5 text-[11px] leading-snug ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {language === 'ru'
                    ? 'Не назначен. Выберите препарат в каталоге и нажмите «Закрепить как болюс».'
                    : 'Not assigned. Select an insulin in catalog and click "Set as Bolus".'}
                </div>
              )}
            </div>

            {/* BASAL CARD */}
            <div
              className={`relative rounded-2xl p-2.5 sm:p-3.5 transition-all border ${
                basalProfile
                  ? isLight
                    ? 'bg-indigo-50/80 border-indigo-300 shadow-xs ring-1 ring-indigo-300'
                    : 'bg-indigo-950/25 border-indigo-500/40 shadow-md shadow-indigo-950/30 ring-1 ring-indigo-500/20'
                  : isLight
                    ? 'bg-white/80 border-dashed border-slate-300 text-slate-500'
                    : 'bg-slate-900/60 border-dashed border-slate-700/80 text-slate-400'
              } ${lastAssignedRole === 'basal' ? 'ring-2 ring-indigo-400' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-lg font-extrabold text-[10px] uppercase tracking-wide border ${
                    isLight 
                      ? 'bg-indigo-100 text-indigo-900 border-indigo-300' 
                      : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                  }`}>
                    🌙 {language === 'ru' ? 'Мой Базал (фоновый)' : 'My Basal'}
                  </span>
                  {basalProfile && (
                    <span className={`text-[10px] font-semibold ${isLight ? 'text-indigo-800' : 'text-indigo-400'}`}>
                      {basalProfile.concentration}
                    </span>
                  )}
                </div>

                {basalProfile && (
                  <div className="flex items-center gap-1">
                    {basalProduct && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInsulin(basalProduct);
                          setMobileTab('details');
                        }}
                        className={`text-[10px] px-2 py-0.5 rounded-lg font-medium transition cursor-pointer ${
                          isLight 
                            ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-900 border border-indigo-200' 
                            : 'bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200'
                        }`}
                        title={language === 'ru' ? 'Открыть в справочнике' : 'View in directory'}
                      >
                        {language === 'ru' ? 'Показать' : 'View'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveRole('basal')}
                      className={`text-[10px] px-1.5 py-0.5 rounded-lg transition cursor-pointer ${
                        isLight 
                          ? 'bg-slate-100 hover:bg-rose-100 text-slate-500 hover:text-rose-700 border border-slate-200' 
                          : 'bg-slate-800 hover:bg-red-900/50 text-slate-400 hover:text-red-300'
                      }`}
                      title={language === 'ru' ? 'Снять закрепление' : 'Clear'}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              {basalProfile ? (
                <div className="mt-1.5 space-y-0.5">
                  <div className={`text-xs sm:text-base font-black flex items-center gap-2 ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}>
                    <span>{basalProfile.tradeName}</span>
                    {basalProduct && (
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                        style={{ backgroundColor: basalProduct.colorCode }}
                      />
                    )}
                  </div>
                  <div className={`text-[10px] sm:text-[11px] font-medium flex items-center gap-2 flex-wrap ${
                    isLight ? 'text-indigo-800/90' : 'text-indigo-200/80'
                  }`}>
                    <span>{basalProduct?.categoryLabelRu || basalProfile.category}</span>
                    {basalProduct?.pharmacodynamics && (
                      <span>⏱️ {basalProduct.pharmacodynamics.durationDisplay}</span>
                    )}
                  </div>
                </div>
              ) : (
                <div className={`mt-1.5 text-[11px] leading-snug ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {language === 'ru'
                    ? 'Не назначен. Выберите препарат в каталоге и нажмите «Закрепить как базал».'
                    : 'Not assigned. Select an insulin in catalog and click "Set as Basal".'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Search & Category Filter Bar */}
        <div className={`${mobileTab === 'saved' ? 'hidden md:block' : 'block'} p-3 sm:p-4 border-b space-y-2.5 shrink-0 ${
          isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#0b131c]/60'
        }`}>
          <div className="relative">
            <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${isLight ? 'text-slate-400' : 'text-slate-400'}`} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                language === 'ru'
                  ? 'Поиск препарата (НовоРапид, Лантус, Туджео, аспарт, гларгин)...'
                  : 'Search by brand or INN...'
              }
              className={`w-full pl-10 pr-4 py-2 rounded-2xl text-xs sm:text-sm border transition ${
                isLight 
                  ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-500' 
                  : 'bg-slate-900/90 border-slate-700/80 text-slate-100 placeholder:text-slate-500 focus:border-teal-500 shadow-inner'
              }`}
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition border cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-teal-500 text-slate-950 border-teal-400 shadow-xs'
                  : isLight
                    ? 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200 hover:text-slate-900'
                    : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {language === 'ru' ? 'Все' : 'All'} ({insulins.length})
            </button>

            {INSULIN_CATEGORIES_METADATA.map((cat) => {
              const count = insulins.filter((i) => i.category === cat.category).length;
              return (
                <button
                  key={cat.category}
                  onClick={() => setSelectedCategory(cat.category)}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-medium whitespace-nowrap transition border flex items-center gap-1.5 cursor-pointer ${
                    selectedCategory === cat.category
                      ? 'bg-teal-500 text-slate-950 border-teal-400 shadow-xs font-bold'
                      : isLight
                        ? 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200 hover:text-slate-900'
                        : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  <span>{cat.labelRu}</span>
                  <span className="text-[10px] opacity-80">({count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Content Body: Responsive columns / tabs */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-0">
          
          {/* Drug List (5 cols on MD, conditionally hidden on mobile if details or saved view is active) */}
          <div
            className={`${
              mobileTab === 'list' ? 'block' : 'hidden md:block'
            } md:col-span-5 border-r overflow-y-auto p-2.5 sm:p-3 space-y-2 ${
              isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-[#091118]'
            }`}
          >
            {filtered.length === 0 ? (
              <div className={`py-12 text-center text-xs ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>
                {language === 'ru' ? 'Препараты не найдены' : 'No insulins found matching search'}
              </div>
            ) : (
              filtered.map((item) => {
                const isSelected = selectedInsulin?.id === item.id;
                const isItemBolus = bolusProfile?.tradeName === item.tradeNameRu || bolusProfile?.insulinProductId === item.id;
                const isItemBasal = basalProfile?.tradeName === item.tradeNameRu || basalProfile?.insulinProductId === item.id;

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelectedInsulin(item);
                      try {
                        localStorage.setItem('diaba_last_selected_insulin_id', item.id);
                      } catch {}
                      setMobileTab('details');
                    }}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer text-left ${
                      isSelected
                        ? isLight
                          ? 'bg-white border-teal-500 shadow-md ring-1 ring-teal-500'
                          : 'bg-teal-950/40 border-teal-500/60 shadow-md ring-1 ring-teal-500/20'
                        : isItemBolus
                        ? isLight
                          ? 'bg-amber-50/80 border-amber-300 hover:bg-amber-100/90'
                          : 'bg-amber-950/15 border-amber-500/40 hover:bg-amber-950/25'
                        : isItemBasal
                        ? isLight
                          ? 'bg-indigo-50/80 border-indigo-300 hover:bg-indigo-100/90'
                          : 'bg-indigo-950/15 border-indigo-500/40 hover:bg-indigo-950/25'
                        : isLight
                        ? 'bg-white border-slate-200 hover:bg-slate-100/70 hover:border-slate-300 shadow-xs'
                        : 'bg-slate-900/40 border-slate-800 hover:bg-slate-900 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.colorCode || '#14b8a6' }}
                          />
                          <h4 className={`text-xs sm:text-sm font-bold truncate ${
                            isSelected 
                              ? isLight ? 'text-teal-950' : 'text-teal-200' 
                              : isLight ? 'text-slate-900' : 'text-slate-100'
                          }`}>
                            {item.tradeNameRu}
                          </h4>
                          {isItemBolus && (
                            <span className={`text-[9px] px-1.5 py-0.2 rounded font-black border ${
                              isLight ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            }`}>
                              ⚡ БОЛЮС
                            </span>
                          )}
                          {isItemBasal && (
                            <span className={`text-[9px] px-1.5 py-0.2 rounded font-black border ${
                              isLight ? 'bg-indigo-100 text-indigo-900 border-indigo-300' : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                            }`}>
                              🌙 БАЗАЛ
                            </span>
                          )}
                          {item.concentration === 'U-300' && (
                            <span className={`text-[9px] px-1.5 py-0.2 rounded font-extrabold border ${
                              isLight ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                            }`}>
                              U-300
                            </span>
                          )}
                        </div>
                        <p className={`text-[11px] mt-0.5 font-medium truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          {item.inn}
                        </p>
                      </div>

                      <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold shrink-0 border ${
                        isLight ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}>
                        {item.concentration}
                      </span>
                    </div>

                    <div className={`flex items-center justify-between text-[10px] mt-2 pt-2 border-t ${
                      isLight ? 'border-slate-100 text-slate-500' : 'border-slate-800/60 text-slate-500'
                    }`}>
                      <span className={`font-medium truncate max-w-[140px] ${
                        isLight ? 'text-teal-800' : 'text-teal-400/90'
                      }`}>{item.categoryLabelRu}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedInsulin(item);
                            handleSelectRole('bolus');
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition border cursor-pointer ${
                            isLight
                              ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                              : 'bg-amber-500/10 hover:bg-amber-500/30 text-amber-300 border-amber-500/20'
                          }`}
                          title="Закрепить как болюс"
                        >
                          ⚡ Болюс
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedInsulin(item);
                            handleSelectRole('basal');
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition border cursor-pointer ${
                            isLight
                              ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-900 border-indigo-300'
                              : 'bg-indigo-500/10 hover:bg-indigo-500/30 text-indigo-300 border-indigo-500/20'
                          }`}
                          title="Закрепить как базал"
                        >
                          🌙 Базал
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Detailed Pharmacological Card (7 cols on MD, shown on mobile if details view is active) */}
          <div
            className={`${
              mobileTab === 'details' ? 'block' : 'hidden md:block'
            } md:col-span-7 overflow-y-auto p-3.5 sm:p-6 ${
              isLight ? 'bg-white' : 'bg-[#0c1520]'
            } space-y-4`}
          >
            {/* Mobile back button */}
            <div className={`md:hidden flex items-center justify-between pb-2 border-b ${
              isLight ? 'border-slate-200' : 'border-slate-800'
            }`}>
              <button
                type="button"
                onClick={() => setMobileTab('list')}
                className={`flex items-center gap-1 text-xs font-bold py-1 px-2 rounded-lg border cursor-pointer ${
                  isLight ? 'bg-slate-100 text-teal-800 border-slate-200 hover:bg-slate-200' : 'bg-slate-900 text-teal-400 hover:text-teal-300 border-slate-800'
                }`}
              >
                <span>← {language === 'ru' ? 'К списку препаратов' : 'Back to list'}</span>
              </button>
              {selectedInsulin && (
                <span className={`text-xs font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{selectedInsulin.tradeNameRu}</span>
              )}
            </div>

            {selectedInsulin ? (
              <div className="space-y-3.5 sm:space-y-4 animate-in fade-in duration-150">
                {/* Header card */}
                <div className={`rounded-2xl p-3.5 sm:p-5 space-y-3 border ${
                  isLight ? 'bg-slate-50 border-slate-200 text-slate-900 shadow-xs' : 'bg-[#101b27] border-slate-800'
                }`}>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: selectedInsulin.colorCode }}
                        />
                        <h3 className={`text-base sm:text-xl font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                          {selectedInsulin.tradeName}
                        </h3>
                        <span className={`text-xs px-2.5 py-0.5 rounded-lg font-extrabold border ${
                          isLight ? 'bg-teal-100 text-teal-900 border-teal-300' : 'bg-teal-500/20 text-teal-300 border-teal-500/30'
                        }`}>
                          {selectedInsulin.concentration} ({selectedInsulin.unitsPerMl} ЕД/мл)
                        </span>
                      </div>
                      <p className={`text-xs font-medium mt-1 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                        {selectedInsulin.inn} <span className={isLight ? 'text-slate-400' : 'text-slate-500'}>({selectedInsulin.innEn})</span>
                      </p>
                    </div>

                    {/* Quick profile select actions */}
                    <div className="grid grid-cols-2 sm:flex sm:flex-col gap-2 shrink-0 pt-1 sm:pt-0">
                      {(() => {
                        const isThisBolus =
                          bolusProfile?.tradeName === selectedInsulin.tradeNameRu ||
                          bolusProfile?.insulinProductId === selectedInsulin.id;
                        const isThisBasal =
                          basalProfile?.tradeName === selectedInsulin.tradeNameRu ||
                          basalProfile?.insulinProductId === selectedInsulin.id;

                        return (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSelectRole('bolus')}
                              className={`px-3 py-2 text-xs font-bold rounded-xl border transition flex items-center justify-center gap-1.5 shadow-xs active:scale-95 cursor-pointer ${
                                isThisBolus
                                  ? isLight
                                    ? 'bg-amber-500 text-slate-950 border-amber-500 ring-1 ring-amber-400 font-black'
                                    : 'bg-amber-500/30 border-amber-400 text-amber-200 ring-1 ring-amber-400/40'
                                  : isLight
                                  ? 'bg-amber-100 hover:bg-amber-200 text-amber-900 border-amber-300'
                                  : 'bg-amber-600/20 hover:bg-amber-600/40 text-amber-300 border-amber-500/40'
                              }`}
                            >
                              {isThisBolus ? <CheckCircle2 className={`w-4 h-4 ${isLight ? 'text-slate-950' : 'text-amber-300'} shrink-0`} /> : <BookmarkPlus className="w-4 h-4 shrink-0" />}
                              <span className="truncate">
                                {isThisBolus
                                  ? (language === 'ru' ? '✓ Мой Болюс' : '✓ Active Bolus')
                                  : (language === 'ru' ? 'Выбрать Болюсом' : 'Set as Bolus')}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSelectRole('basal')}
                              className={`px-3 py-2 text-xs font-bold rounded-xl border transition flex items-center justify-center gap-1.5 shadow-xs active:scale-95 cursor-pointer ${
                                isThisBasal
                                  ? isLight
                                    ? 'bg-indigo-600 text-white border-indigo-600 ring-1 ring-indigo-400 font-black'
                                    : 'bg-indigo-500/30 border-indigo-400 text-indigo-200 ring-1 ring-indigo-400/40'
                                  : isLight
                                  ? 'bg-indigo-100 hover:bg-indigo-200 text-indigo-900 border-indigo-300'
                                  : 'bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 border-indigo-500/40'
                              }`}
                            >
                              {isThisBasal ? <CheckCircle2 className="w-4 h-4 text-white shrink-0" /> : <BookmarkPlus className="w-4 h-4 shrink-0" />}
                              <span className="truncate">
                                {isThisBasal
                                  ? (language === 'ru' ? '✓ Мой Базал' : '✓ Active Basal')
                                  : (language === 'ru' ? 'Выбрать Базалом' : 'Set as Basal')}
                              </span>
                            </button>
                          </>
                        );
                      })()}
                    </div>
                  </div>

                  <p className={`text-xs leading-relaxed pt-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    {selectedInsulin.descriptionRu}
                  </p>

                  <div className={`grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] pt-2 border-t ${
                    isLight ? 'border-slate-200' : 'border-slate-800'
                  }`}>
                    <div className={`p-2 rounded-xl border ${
                      isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'
                    }`}>
                      <span className={`${isLight ? 'text-slate-500' : 'text-slate-500'} block`}>{language === 'ru' ? 'Производитель:' : 'Manufacturer:'}</span>
                      <span className={`font-bold truncate block ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{selectedInsulin.manufacturer}</span>
                    </div>
                    <div className={`p-2 rounded-xl border ${
                      isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'
                    }`}>
                      <span className={`${isLight ? 'text-slate-500' : 'text-slate-500'} block`}>{language === 'ru' ? 'Страна:' : 'Country:'}</span>
                      <span className={`font-bold truncate block ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{selectedInsulin.country}</span>
                    </div>
                    <div className={`p-2 rounded-xl border col-span-2 sm:col-span-1 ${
                      isLight ? 'bg-white border-slate-200' : 'bg-slate-900/60 border-slate-800'
                    }`}>
                      <span className={`${isLight ? 'text-slate-500' : 'text-slate-500'} block`}>{language === 'ru' ? 'Категория:' : 'Category:'}</span>
                      <span className={`font-bold truncate block ${isLight ? 'text-teal-800' : 'text-teal-300'}`}>{selectedInsulin.categoryLabelRu}</span>
                    </div>
                  </div>
                </div>

                {/* Pharmacodynamics Visual timeline */}
                <div className={`rounded-2xl p-3.5 sm:p-5 space-y-3 border ${
                  isLight ? 'bg-slate-50 border-slate-200 text-slate-900 shadow-xs' : 'bg-[#101b27] border-slate-800'
                }`}>
                  <h4 className={`text-xs font-bold flex items-center gap-2 ${
                    isLight ? 'text-slate-900' : 'text-slate-200'
                  }`}>
                    <Activity className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
                    <span>{language === 'ru' ? 'Фармакодинамика (Профиль действия)' : 'Pharmacodynamics'}</span>
                  </h4>

                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    <div className={`p-2.5 sm:p-3 rounded-2xl border text-center ${
                      isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/70 border-slate-800'
                    }`}>
                      <span className={`text-[10px] block font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {language === 'ru' ? 'Начало' : 'Onset'}
                      </span>
                      <span className={`text-xs sm:text-sm font-extrabold mt-0.5 block truncate ${
                        isLight ? 'text-teal-800' : 'text-teal-300'
                      }`}>
                        {selectedInsulin.pharmacodynamics.onsetDisplay}
                      </span>
                    </div>

                    <div className={`p-2.5 sm:p-3 rounded-2xl border text-center ${
                      isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/70 border-slate-800'
                    }`}>
                      <span className={`text-[10px] block font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {language === 'ru' ? 'Максимум' : 'Peak'}
                      </span>
                      <span className={`text-xs sm:text-sm font-extrabold mt-0.5 block truncate ${
                        isLight ? 'text-amber-800' : 'text-amber-300'
                      }`}>
                        {selectedInsulin.pharmacodynamics.peakDisplay}
                      </span>
                    </div>

                    <div className={`p-2.5 sm:p-3 rounded-2xl border text-center ${
                      isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/70 border-slate-800'
                    }`}>
                      <span className={`text-[10px] block font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {language === 'ru' ? 'Длительность' : 'Duration'}
                      </span>
                      <span className={`text-xs sm:text-sm font-extrabold mt-0.5 block truncate ${
                        isLight ? 'text-indigo-800' : 'text-indigo-300'
                      }`}>
                        {selectedInsulin.pharmacodynamics.durationDisplay}
                      </span>
                    </div>
                  </div>

                  <p className={`text-[11px] p-2.5 rounded-xl border ${
                    isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-950/40 border-slate-800/80 text-slate-400'
                  }`}>
                    ℹ️ {selectedInsulin.pharmacodynamics.curveDescriptionRu}
                  </p>
                </div>

                {/* Units to Volume Converter */}
                <div className={`rounded-2xl p-3.5 sm:p-5 space-y-3 border ${
                  isLight ? 'bg-slate-50 border-slate-200 text-slate-900 shadow-xs' : 'bg-[#101b27] border-slate-800'
                }`}>
                  <div className="flex items-center justify-between">
                    <h4 className={`text-xs font-bold flex items-center gap-2 ${
                      isLight ? 'text-slate-900' : 'text-slate-200'
                    }`}>
                      <Layers className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
                      <span>{language === 'ru' ? 'Калькулятор: Единицы → мл' : 'Units to mL Converter'}</span>
                    </h4>
                    <span className={`text-[10px] font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {selectedInsulin.concentration}
                    </span>
                  </div>

                  <div className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                    isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/70 border-slate-800'
                  }`}>
                    <div className="flex-1">
                      <label className={`block text-[10px] font-semibold mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {language === 'ru' ? 'Доза в ЕД:' : 'Dose (Units):'}
                      </label>
                      <input
                        type="number"
                        step="1"
                        value={calculatorUnits}
                        onChange={(e) => setCalculatorUnits(e.target.value)}
                        className={`w-full rounded-xl px-3 py-1.5 text-sm font-extrabold focus:outline-none border ${
                          isLight 
                            ? 'bg-slate-50 border-slate-300 text-teal-900 focus:bg-white focus:border-teal-500' 
                            : 'bg-slate-950 border-slate-700 text-teal-300'
                        }`}
                      />
                    </div>

                    <div className="text-right">
                      <span className={`block text-[10px] font-semibold mb-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {language === 'ru' ? 'Объем:' : 'Volume:'}
                      </span>
                      <span className={`text-base sm:text-lg font-black tracking-tight ${
                        isLight ? 'text-amber-800' : 'text-amber-300'
                      }`}>
                        {calcVol} <span className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>мл</span>
                      </span>
                    </div>
                  </div>

                  {selectedInsulin.concentration === 'U-300' && (
                    <div className={`p-2.5 rounded-xl flex items-start gap-2 text-[11px] border ${
                      isLight ? 'bg-amber-100/70 border-amber-300 text-amber-950 font-medium' : 'bg-amber-950/30 border-amber-800/50 text-amber-200'
                    }`}>
                      <ShieldAlert className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-amber-700' : 'text-amber-400'}`} />
                      <span>
                        <strong>Внимание для Туджео (U-300):</strong> Препарат содержит 300 ЕД в 1 мл. Шприц-ручка SoloStar уже откалибрована в единицах!
                      </span>
                    </div>
                  )}
                </div>

                {/* Storage & Sources */}
                <div className={`rounded-2xl p-3.5 sm:p-5 space-y-3 text-xs border ${
                  isLight ? 'bg-slate-50 border-slate-200 text-slate-900 shadow-xs' : 'bg-[#101b27] border-slate-800'
                }`}>
                  <div className={`flex items-start gap-2.5 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    <Thermometer className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
                    <div>
                      <span className={`font-bold block ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>{language === 'ru' ? 'Хранение:' : 'Storage:'}</span>
                      <span className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{selectedInsulin.storageConditionsRu}</span>
                    </div>
                  </div>

                  {selectedInsulin.officialSources && selectedInsulin.officialSources.length > 0 && (
                    <div className={`pt-2 border-t text-[11px] flex items-center gap-2 flex-wrap ${
                      isLight ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
                    }`}>
                      <span className={`font-semibold ${isLight ? 'text-slate-700' : 'text-slate-500'}`}>{language === 'ru' ? 'Источники:' : 'Sources:'}</span>
                      {selectedInsulin.officialSources.map((src, i) => (
                        <span key={i} className={`px-2 py-0.5 rounded-md border ${
                          isLight ? 'bg-white border-slate-200 text-slate-700 font-medium' : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}>
                          {src.name} {src.registryCode ? `(${src.registryCode})` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Clinical disclaimer */}
                <div className={`p-3 rounded-2xl text-[10px] leading-relaxed border ${
                  isLight ? 'bg-slate-100 border-slate-200 text-slate-600' : 'bg-slate-950/80 border-slate-800/80 text-slate-400'
                }`}>
                  ⚖️ {MEDICAL_SAFETY_DISCLAIMER_RU}
                </div>
              </div>
            ) : (
              <div className={`h-full flex flex-col items-center justify-center text-xs py-12 ${
                isLight ? 'text-slate-500' : 'text-slate-500'
              }`}>
                <Syringe className="w-8 h-8 opacity-30 mb-2" />
                <span>{language === 'ru' ? 'Выберите препарат из списка для просмотра деталей' : 'Select an insulin from the list'}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Custom Insulin Modal */}
      {showAddCustom && (
        <div className={`fixed inset-0 z-60 flex items-center justify-center p-4 backdrop-blur-md ${
          isLight ? 'bg-slate-900/50' : 'bg-slate-950/90'
        }`}>
          <div className={`w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-4 border ${
            isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0e1722] border-slate-800 text-white'
          }`}>
            <div className="flex items-center justify-between">
              <h3 className={`text-base font-bold flex items-center gap-2 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                <Plus className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
                <span>{language === 'ru' ? 'Добавить свой препарат' : 'Add Custom Insulin'}</span>
              </h3>
              <button onClick={() => setShowAddCustom(false)} className={`cursor-pointer ${isLight ? 'text-slate-400 hover:text-slate-700' : 'text-slate-400 hover:text-white'}`}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                  {language === 'ru' ? 'Торговое название препарата:' : 'Trade Name:'}
                </label>
                <input
                  type="text"
                  placeholder="Например: Росинсулин МВ"
                  value={customTradeName}
                  onChange={(e) => setCustomTradeName(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl font-medium focus:outline-none border ${
                    isLight 
                      ? 'bg-slate-50 border-slate-300 text-slate-900 focus:bg-white focus:border-teal-500' 
                      : 'bg-slate-900 border-slate-700 text-white focus:border-teal-500'
                  }`}
                />
              </div>

              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                  {language === 'ru' ? 'МНН (Действующее вещество):' : 'Generic INN:'}
                </label>
                <input
                  type="text"
                  placeholder="Например: Инсулин лизпро"
                  value={customInn}
                  onChange={(e) => setCustomInn(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl font-medium focus:outline-none border ${
                    isLight 
                      ? 'bg-slate-50 border-slate-300 text-slate-900 focus:bg-white focus:border-teal-500' 
                      : 'bg-slate-900 border-slate-700 text-white focus:border-teal-500'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                    {language === 'ru' ? 'Категория:' : 'Category:'}
                  </label>
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value as InsulinCategory)}
                    className={`w-full px-2.5 py-2 rounded-xl font-medium focus:outline-none border ${
                      isLight 
                        ? 'bg-slate-50 border-slate-300 text-slate-900' 
                        : 'bg-slate-900 border-slate-700 text-white'
                    }`}
                  >
                    {INSULIN_CATEGORIES_METADATA.map((cat) => (
                      <option key={cat.category} value={cat.category}>
                        {cat.labelRu}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                    {language === 'ru' ? 'Концентрация:' : 'Concentration:'}
                  </label>
                  <select
                    value={customConcentration}
                    onChange={(e) => setCustomConcentration(e.target.value)}
                    className={`w-full px-2.5 py-2 rounded-xl font-medium focus:outline-none border ${
                      isLight 
                        ? 'bg-slate-50 border-slate-300 text-slate-900' 
                        : 'bg-slate-900 border-slate-700 text-white'
                    }`}
                  >
                    <option value="U-100">U-100 (100 ЕД/мл)</option>
                    <option value="U-200">U-200 (200 ЕД/мл)</option>
                    <option value="U-300">U-300 (300 ЕД/мл)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className={`block font-semibold mb-1 ${isLight ? 'text-slate-700' : 'text-slate-400'}`}>
                  {language === 'ru' ? 'Производитель (необязательно):' : 'Manufacturer:'}
                </label>
                <input
                  type="text"
                  placeholder="Например: Фармстандарт"
                  value={customManufacturer}
                  onChange={(e) => setCustomManufacturer(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl font-medium focus:outline-none border ${
                    isLight 
                      ? 'bg-slate-50 border-slate-300 text-slate-900' 
                      : 'bg-slate-900 border-slate-700 text-white'
                  }`}
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddCustom(false)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                }`}
              >
                {language === 'ru' ? 'Отмена' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleSaveCustom}
                disabled={!customTradeName.trim() || !customInn.trim()}
                className="px-4 py-2 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold rounded-xl text-xs transition disabled:opacity-50 cursor-pointer"
              >
                {language === 'ru' ? 'Сохранить препарат' : 'Save Insulin'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
