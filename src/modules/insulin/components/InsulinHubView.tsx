import React, { useState, useMemo, useEffect } from 'react';
import { 
  Syringe, 
  BookOpen, 
  Plus, 
  ShieldCheck, 
  AlertTriangle, 
  Thermometer, 
  ChevronRight
} from 'lucide-react';
import { InsulinLog, UserProfile, UserSubscription, PlanConfig } from '../../../types';
import { ActiveInsulinWidget } from './ActiveInsulinWidget';
import { UserInsulinProfileManager } from './UserInsulinProfileManager';
import { InsulinStatsView } from './InsulinStatsView';
import { InsulinDirectoryModal } from './InsulinDirectoryModal';
import { calculateActiveInsulin, extractDosesForIOB, getStoredBolusAccountingMode } from '../services/iobService';
import { MEDICAL_SAFETY_DISCLAIMER_RU } from '../validators/insulinValidator';
import { useTheme } from '../../../context/ThemeContext';

interface InsulinHubViewProps {
  insulinLogs: InsulinLog[];
  profile: UserProfile;
  subscription: UserSubscription;
  plansConfig: PlanConfig;
  onOpenAddModal: () => void;
  onOpenSubscriptionModal: () => void;
  language?: 'ru' | 'en';
}

export const InsulinHubView: React.FC<InsulinHubViewProps> = ({
  insulinLogs,
  profile,
  subscription,
  plansConfig,
  onOpenAddModal,
  onOpenSubscriptionModal,
  language = 'ru',
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const isRu = language === 'ru';
  const [isDirectoryOpen, setIsDirectoryOpen] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'profile' | 'stats' | 'safety'>(() => {
    try {
      const saved = localStorage.getItem('diaba_insulin_hub_active_subtab');
      if (saved === 'overview' || saved === 'profile' || saved === 'stats' || saved === 'safety') {
        return saved;
      }
    } catch {}
    return 'overview';
  });

  const handleSubTabChange = (tab: 'overview' | 'profile' | 'stats' | 'safety') => {
    setActiveSubTab(tab);
    try {
      localStorage.setItem('diaba_insulin_hub_active_subtab', tab);
    } catch {}
  };

  const [accountingMode, setAccountingMode] = useState<'strict_3h' | 'tail_60m'>(() => getStoredBolusAccountingMode());

  useEffect(() => {
    const handleModeEvent = (e: any) => {
      const mode = e?.detail;
      if (mode === 'strict_3h' || mode === 'tail_60m') {
        setAccountingMode(mode);
      }
    };
    window.addEventListener('diaba_bolus_accounting_mode_changed' as any, handleModeEvent);
    return () => {
      window.removeEventListener('diaba_bolus_accounting_mode_changed' as any, handleModeEvent);
    };
  }, []);

  // Compute Active Insulin (IOB)
  const iob = useMemo(() => {
    const bolusDoses = extractDosesForIOB(insulinLogs);
    return calculateActiveInsulin(bolusDoses, Date.now(), accountingMode, profile?.bolusInsulinName);
  }, [insulinLogs, accountingMode, profile?.bolusInsulinName]);

  return (
    <div id="insulin-hub-view" className="space-y-6">
      {/* Top Banner: Title & Primary CTA */}
      <div className={`rounded-3xl p-5 sm:p-6 shadow-xl relative overflow-hidden border ${
        isLight
          ? 'bg-gradient-to-br from-teal-50/80 via-white to-teal-50/50 border-teal-200/80 shadow-slate-200/50'
          : 'bg-gradient-to-br from-slate-900 via-[#0a1726] to-slate-900 border-teal-500/30'
      }`}>
        <div className="absolute top-0 right-0 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
          <div className="flex items-start gap-3.5">
            <div className={`p-3 rounded-2xl border shadow-inner ${
              isLight ? 'bg-teal-100 text-teal-800 border-teal-200' : 'bg-teal-500/20 text-teal-400 border-teal-500/40'
            }`}>
              <Syringe className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className={`text-xl sm:text-2xl font-black tracking-tight ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}>
                  {isRu ? 'База инсулинов DiabaAI' : 'DiabaAI Insulin Center'}
                </h1>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                  isLight ? 'bg-teal-100 text-teal-900 border-teal-200' : 'bg-teal-500/20 text-teal-300 border-teal-500/30'
                }`}>
                  {isRu ? 'Клинический регистр' : 'Clinical Registry'}
                </span>
              </div>
              <p className={`text-xs sm:text-sm mt-1 max-w-xl ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {isRu 
                  ? 'Фармакодинамические профили, учет активного инсулина (IOB), концентрации U-100/U-300 и профилактика липодистрофий' 
                  : 'Pharmacodynamic profiles, Insulin on Board (IOB), concentrations U-100/U-300 and rotation tracking'}
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setIsDirectoryOpen(true)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer border ${
                isLight
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                  : 'bg-slate-800/80 hover:bg-slate-700/80 border-slate-700 text-slate-200'
              }`}
            >
              <BookOpen className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
              <span>{isRu ? 'Справочник препаратов' : 'Insulin Registry'}</span>
            </button>
            <button
              onClick={onOpenAddModal}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-black transition shadow-md shadow-teal-500/20 cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>{isRu ? 'Записать укол' : 'Log Dose'}</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className={`flex items-center gap-1.5 mt-5 pt-4 border-t overflow-x-auto no-scrollbar ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}>
          <button
            onClick={() => handleSubTabChange('overview')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeSubTab === 'overview'
                ? isLight
                  ? 'bg-teal-100/80 text-teal-900 border border-teal-300 shadow-xs'
                  : 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-sm'
                : isLight ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            {isRu ? '⚡ Обзор и IOB' : '⚡ Overview & IOB'}
          </button>
          <button
            onClick={() => handleSubTabChange('profile')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeSubTab === 'profile'
                ? isLight
                  ? 'bg-teal-100/80 text-teal-900 border border-teal-300 shadow-xs'
                  : 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-sm'
                : isLight ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            {isRu ? '👤 Мои инсулины' : '👤 My Insulins'}
          </button>
          <button
            onClick={() => handleSubTabChange('stats')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeSubTab === 'stats'
                ? isLight
                  ? 'bg-teal-100/80 text-teal-900 border border-teal-300 shadow-xs'
                  : 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-sm'
                : isLight ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            {isRu ? '📊 Аналитика и ротация' : '📊 Analytics & Rotation'}
          </button>
          <button
            onClick={() => handleSubTabChange('safety')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
              activeSubTab === 'safety'
                ? isLight
                  ? 'bg-teal-100/80 text-teal-900 border border-teal-300 shadow-xs'
                  : 'bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-sm'
                : isLight ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            {isRu ? '🛡️ Безопасность и хранение' : '🛡️ Safety & Storage'}
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: OVERVIEW & ACTIVE INSULIN (IOB) */}
      {activeSubTab === 'overview' && (
        <div className="space-y-5 animate-fadeIn">
          {/* Active Insulin Widget */}
          <ActiveInsulinWidget
            iob={iob}
            accountingMode={accountingMode}
            bolusBrand={profile?.bolusInsulinName}
            language={isRu ? 'ru' : 'en'}
            isLight={isLight}
          />

          {/* Quick Info Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Registered Bolus / Basal in Profile Card */}
            <div className={`rounded-2xl p-4 space-y-3 border ${
              isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/70 border-slate-800'
            }`}>
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold flex items-center gap-1.5 ${
                  isLight ? 'text-slate-900' : 'text-slate-300'
                }`}>
                  <Syringe className={`w-3.5 h-3.5 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
                  {isRu ? 'Закрепленные препараты' : 'Assigned Insulins'}
                </span>
                <button
                  onClick={() => setActiveSubTab('profile')}
                  className={`text-[11px] hover:underline flex items-center gap-1 cursor-pointer font-medium ${
                    isLight ? 'text-teal-700' : 'text-teal-400'
                  }`}
                >
                  {isRu ? 'Настроить' : 'Configure'}
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>

              <div className="space-y-2">
                <div className={`p-2.5 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/80'
                }`}>
                  <div>
                    <span className={`text-[10px] uppercase font-bold block ${
                      isLight ? 'text-amber-800' : 'text-orange-400'
                    }`}>
                      {isRu ? 'Болюс (пищевой)' : 'Bolus'}
                    </span>
                    <span className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                      {profile.bolusInsulinName || (isRu ? 'Не назначен' : 'Not set')}
                    </span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded border ${
                    isLight ? 'bg-white border-slate-200 text-slate-600' : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}>
                    U-100
                  </span>
                </div>

                <div className={`p-2.5 rounded-xl border flex items-center justify-between ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800/80'
                }`}>
                  <div>
                    <span className={`text-[10px] uppercase font-bold block ${
                      isLight ? 'text-indigo-800' : 'text-purple-400'
                    }`}>
                      {isRu ? 'Базал (фоновый)' : 'Basal'}
                    </span>
                    <span className={`text-sm font-bold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                      {profile.basalInsulinName || (isRu ? 'Не назначен' : 'Not set')}
                    </span>
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded border ${
                    isLight ? 'bg-white border-slate-200 text-slate-600' : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}>
                    U-100 / U-300
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Registry Explorer Highlight */}
            <div className={`rounded-2xl p-4 flex flex-col justify-between space-y-3 border ${
              isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/70 border-slate-800'
            }`}>
              <div>
                <div className={`flex items-center gap-2 text-xs font-bold ${
                  isLight ? 'text-teal-800' : 'text-teal-400'
                }`}>
                  <BookOpen className="w-4 h-4" />
                  <span>{isRu ? 'Официальный справочник РФ и мира' : 'Official Registry'}</span>
                </div>
                <p className={`text-xs mt-2 leading-relaxed ${
                  isLight ? 'text-slate-600' : 'text-slate-400'
                }`}>
                  {isRu 
                    ? 'Встроенная база содержит ультракороткие, короткие, средние, продленные и сверхдлительные препараты (Фиасп, НовоРапид, Хумалог, Туджео, Лантус, Тресиба, РинГлар, РинФаст и др.).' 
                    : 'The built-in registry covers rapid, short, NPH, glargine, degludec and biosimilars with official instructions.'}
                </p>
              </div>

              <button
                onClick={() => setIsDirectoryOpen(true)}
                className={`w-full py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                  isLight
                    ? 'bg-teal-50 hover:bg-teal-100 border-teal-200 text-teal-900'
                    : 'bg-teal-500/10 hover:bg-teal-500/20 border-teal-500/30 text-teal-300'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{isRu ? 'Открыть полный справочник' : 'Open Full Registry'}</span>
              </button>
            </div>
          </div>

          {/* Embedded Stats Preview */}
          <InsulinStatsView
            language={isRu ? 'ru' : 'en'}
            insulinLogs={insulinLogs}
          />
        </div>
      )}

      {/* SUB-TAB 2: USER INSULIN PROFILE */}
      {activeSubTab === 'profile' && (
        <div className="animate-fadeIn">
          <UserInsulinProfileManager
            language={isRu ? 'ru' : 'en'}
          />
        </div>
      )}

      {/* SUB-TAB 3: ANALYTICS & ROTATION */}
      {activeSubTab === 'stats' && (
        <div className="animate-fadeIn">
          <InsulinStatsView
            language={isRu ? 'ru' : 'en'}
            insulinLogs={insulinLogs}
          />
        </div>
      )}

      {/* SUB-TAB 4: CLINICAL SAFETY & STORAGE */}
      {activeSubTab === 'safety' && (
        <div className="space-y-4 animate-fadeIn">
          {/* Strict Safety Notice */}
          <div className={`rounded-2xl p-4 text-xs space-y-2 border ${
            isLight
              ? 'bg-amber-50 border-amber-300 text-amber-950 font-medium'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}>
            <div className={`flex items-center gap-2 font-bold text-sm ${
              isLight ? 'text-amber-900' : 'text-amber-300'
            }`}>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{isRu ? 'Клиническое предупреждение безопасности' : 'Clinical Safety Notice'}</span>
            </div>
            <p className="leading-relaxed">
              {MEDICAL_SAFETY_DISCLAIMER_RU}
            </p>
          </div>

          {/* Storage & Handling Guide */}
          <div className={`rounded-2xl p-5 space-y-4 border ${
            isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/70 border-slate-800'
          }`}>
            <div className={`flex items-center gap-2 font-bold text-sm ${
              isLight ? 'text-slate-900' : 'text-slate-200'
            }`}>
              <Thermometer className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
              <span>{isRu ? 'Правила хранения инсулина' : 'Insulin Storage Rules'}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className={`p-3.5 rounded-xl border space-y-1.5 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
              }`}>
                <span className={`font-bold block ${isLight ? 'text-teal-900' : 'text-teal-300'}`}>
                  ❄️ {isRu ? 'Запасные картриджи и флаконы' : 'Reserve Stock'}
                </span>
                <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {isRu 
                    ? 'Хранить в холодильнике при температуре от +2°C до +8°C. Категорически не допускать замораживания! Замороженный инсулин теряет активность и не подлежит использованию.' 
                    : 'Keep in refrigerator at +2°C to +8°C. Do not freeze.'}
                </p>
              </div>

              <div className={`p-3.5 rounded-xl border space-y-1.5 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-slate-800'
              }`}>
                <span className={`font-bold block ${isLight ? 'text-amber-900' : 'text-amber-300'}`}>
                  🌡️ {isRu ? 'Используемая шприц-ручка' : 'In-Use Pen'}
                </span>
                <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {isRu 
                    ? 'Хранить при комнатной температуре (до +30°C) вдали от прямых солнечных лучей и нагревательных приборов. Срок использования после первого вскрытия: 28–30 дней.' 
                    : 'Store at room temperature (up to +30°C) away from direct sunlight. Discard after 28–30 days.'}
                </p>
              </div>
            </div>
          </div>

          {/* Concentration Safety: U-100 vs U-300 */}
          <div className={`rounded-2xl p-5 space-y-4 border ${
            isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-slate-900/70 border-slate-800'
          }`}>
            <div className={`flex items-center gap-2 font-bold text-sm ${
              isLight ? 'text-slate-900' : 'text-slate-200'
            }`}>
              <ShieldCheck className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
              <span>{isRu ? 'Концентрация: U-100 и U-300 (Единицы vs Миллилитры)' : 'Concentrations: U-100 and U-300'}</span>
            </div>

            <div className={`text-xs space-y-2 leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              <p>
                {isRu 
                  ? 'Стандартная концентрация большинства инсулинов в РФ и мире — **U-100** (в 1 мл раствора содержится 100 ЕД инсулина).' 
                  : 'Standard concentration is U-100 (100 units per ml).'}
              </p>
              <p>
                {isRu 
                  ? 'Некоторые препараты (например, **Туджео СолоСтар**) имеют концентрацию **U-300** (300 ЕД в 1 мл). Шприц-ручка автоматически отмеряет правильные единицы (ЕД), однако категорически запрещено набирать инсулин из картриджа U-300 обычным шприцем U-100!' 
                  : 'High-concentration insulins like Toujeo (U-300) must never be drawn with a standard U-100 syringe.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Full Insulin Directory */}
      <InsulinDirectoryModal
        isOpen={isDirectoryOpen}
        onClose={() => setIsDirectoryOpen(false)}
        language={language}
      />
    </div>
  );
};
