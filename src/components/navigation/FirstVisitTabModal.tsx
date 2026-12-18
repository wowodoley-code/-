import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  Activity,
  Flame,
  ShieldAlert,
  Dumbbell,
  Check,
  ChevronRight,
  SlidersHorizontal,
  X,
  Layers,
  ArrowRight,
  Info,
  Utensils,
  BarChart3,
  Settings,
  Send,
  ShieldCheck,
  MoreHorizontal,
  CheckCircle2,
  Sliders,
  Syringe,
  MessageSquare
} from 'lucide-react';
import {
  NavTabId,
  OnboardingTabPresetId,
  ONBOARDING_TAB_PRESETS,
  ALL_NAV_TABS,
  savePinnedTabIds,
  FIRST_VISIT_TABS_KEY,
  DEFAULT_PINNED_TAB_IDS
} from '../../utils/navTabsConfig';
import { ActiveTab } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { useTheme } from '../../context/ThemeContext';

interface FirstVisitTabModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyConfig: (pinnedTabIds: NavTabId[], targetActiveTab: ActiveTab) => void;
  isAdmin?: boolean;
}

export const FirstVisitTabModal: React.FC<FirstVisitTabModalProps> = ({
  isOpen,
  onClose,
  onApplyConfig,
  isAdmin = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const availableTabs = ALL_NAV_TABS.filter((t) => !t.adminOnly || isAdmin);

  // Set of selected tabs to place strictly on the front panel
  const [selectedTabIds, setSelectedTabIds] = useState<Set<NavTabId>>(
    () => new Set<NavTabId>(DEFAULT_PINNED_TAB_IDS)
  );

  // Selected preset card indicator (if matching)
  const [selectedPresetId, setSelectedPresetId] = useState<OnboardingTabPresetId | 'custom'>('diabetes_xe');

  // Primary active tab to switch to upon confirmation
  const [primaryFocus, setPrimaryFocus] = useState<ActiveTab>('dashboard');

  if (!isOpen) return null;

  // Handle clicking a preset card
  const handleSelectPreset = (presetId: OnboardingTabPresetId) => {
    setSelectedPresetId(presetId);
    const preset = ONBOARDING_TAB_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;

    const newTabIds = new Set<NavTabId>(preset.tabIds);
    setSelectedTabIds(newTabIds);
    setPrimaryFocus(preset.initialActiveTab);
  };

  // Toggle individual tab on or off for the front panel
  const handleToggleTab = (tabId: NavTabId) => {
    const next = new Set(selectedTabIds);
    if (next.has(tabId)) {
      if (next.size <= 1) {
        // Keep at least one button on panel
        return;
      }
      next.delete(tabId);
    } else {
      next.add(tabId);
    }
    setSelectedTabIds(next);
    setSelectedPresetId('custom');

    // If unselected primary focus, change primary focus to first available
    const tabDef = ALL_NAV_TABS.find((t) => t.id === tabId);
    if (tabDef && tabDef.activeTab === primaryFocus && !next.has(tabId)) {
      const firstActive = availableTabs.find((t) => next.has(t.id) && t.activeTab)?.activeTab || 'dashboard';
      setPrimaryFocus(firstActive);
    }
  };

  // Select all 4 focus modules
  const handleSelectAllFocusModules = () => {
    const allModuleTabs = new Set<NavTabId>([
      'dashboard',
      'food_calculator',
      'calories',
      'prediabetes',
      'sport',
    ]);
    setSelectedTabIds(allModuleTabs);
    setSelectedPresetId('custom');
  };

  // Select every available button
  const handleSelectAllAvailable = () => {
    const all = new Set<NavTabId>(availableTabs.map((t) => t.id));
    setSelectedTabIds(all);
    setSelectedPresetId('custom');
  };

  // Confirm and persist ONLY user-selected buttons on the front panel
  const handleConfirm = () => {
    try {
      localStorage.setItem(FIRST_VISIT_TABS_KEY, 'true');
    } catch (e) {
      console.warn('Failed to set first visit tabs flag:', e);
    }

    const finalPinned = availableTabs
      .map((t) => t.id)
      .filter((id) => selectedTabIds.has(id));

    const safePinned = finalPinned.length > 0 ? finalPinned : (['dashboard'] as NavTabId[]);

    savePinnedTabIds(safePinned);
    onApplyConfig(safePinned, primaryFocus);
    onClose();
  };

  const getTabIcon = (iconName: string, className: string = 'w-4 h-4') => {
    switch (iconName) {
      case 'Activity':
        return <Activity className={className} />;
      case 'Flame':
        return <Flame className={className} />;
      case 'ShieldAlert':
        return <ShieldAlert className={className} />;
      case 'Dumbbell':
        return <Dumbbell className={className} />;
      case 'Syringe':
        return <Syringe className={className} />;
      case 'Utensils':
        return <Utensils className={className} />;
      case 'BarChart3':
        return <BarChart3 className={className} />;
      case 'Settings':
        return <Settings className={className} />;
      case 'Send':
        return <Send className={className} />;
      case 'ShieldCheck':
        return <ShieldCheck className={className} />;
      case 'Sparkles':
        return <Sparkles className={className} />;
      case 'MessageSquare':
        return <MessageSquare className={className} />;
      default:
        return <Activity className={className} />;
    }
  };

  const finalPinnedList = availableTabs.filter((t) => selectedTabIds.has(t.id));
  const hiddenInMenuTabs = availableTabs.filter((t) => !selectedTabIds.has(t.id));

  const modalContent = (
    <div
      id="first-visit-tab-selector-overlay"
      className="fixed inset-0 z-[99999] overflow-y-auto overscroll-contain p-3 sm:p-5 pt-6 sm:pt-8 pb-6 sm:pb-8 flex items-center justify-center bg-slate-950/80 backdrop-blur-md animate-fadeIn"
    >
      <div
        id="first-visit-tab-selector-modal"
        className={`card-3d border rounded-3xl w-full max-w-3xl max-h-[calc(100dvh-3rem)] sm:max-h-[88vh] flex flex-col shadow-2xl overflow-hidden animate-scaleUp my-auto shrink-0 transition-colors ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900 shadow-slate-400/40'
            : 'bg-slate-900 border-slate-700/80 text-slate-100 shadow-black/80'
        }`}
      >
        {/* Header */}
        <div className={`p-4 sm:p-6 border-b relative shrink-0 sticky top-0 z-10 backdrop-blur-sm ${
          isLight
            ? 'border-slate-200 bg-slate-50/95'
            : 'border-slate-800/80 bg-gradient-to-b from-slate-800/90 to-slate-900/95'
        }`}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 flex items-center justify-center shadow-lg shadow-teal-500/20 shrink-0 font-black">
                <Sliders className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider mb-1 border ${
                  isLight
                    ? 'bg-teal-50 text-teal-800 border-teal-200'
                    : 'bg-teal-500/15 border-teal-500/30 text-teal-300'
                }`}>
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{isRu ? 'Предварительный вход в DiabaAI' : 'First Launch Setup'}</span>
                </div>
                <h2 className={`text-lg sm:text-xl font-black tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  {isRu ? 'Настройка передней панели кнопок' : 'Front Tabs Panel Configuration'}
                </h2>
                <p className={`text-xs sm:text-sm mt-0.5 max-w-xl leading-snug ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {isRu
                    ? 'На передней панели останутся только те кнопки, которые вы выберете. Все остальные будут аккуратно спрятаны в меню «три точки» (⋯):'
                    : 'Only your selected buttons will remain on the front panel. All others will be neatly tucked into the 3-dots menu (⋯):'}
                </p>
              </div>
            </div>

            <button
              onClick={handleConfirm}
              title={isRu ? 'Пропустить и применить' : 'Skip'}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition shrink-0 cursor-pointer ${
                isLight ? 'text-slate-400 hover:text-slate-800 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 scrollbar-thin scrollbar-thumb-teal-500/30 scrollbar-track-transparent">
          
          {/* Quick presets section header */}
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={`font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 ${
              isLight ? 'text-slate-700' : 'text-slate-300'
            }`}>
              <Sparkles className="w-4 h-4 text-teal-500" />
              <span>{isRu ? '1. Выберите готовый фокус панели:' : '1. Choose a ready focus mode:'}</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAllFocusModules}
                className={`text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300 transition cursor-pointer flex items-center gap-1 px-2.5 py-1 rounded-lg border border-teal-500/30 ${
                  isLight ? 'hover:bg-teal-50 bg-white' : 'hover:bg-slate-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{isRu ? 'Все 4 фокуса' : 'All 4 focuses'}</span>
              </button>
            </div>
          </div>

          {/* 4 Cards Grid - 3D Styled */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {ONBOARDING_TAB_PRESETS.map((preset) => {
              const isSelected = selectedPresetId === preset.id;

              return (
                <div
                  key={preset.id}
                  id={`onboarding-card-${preset.id}`}
                  onClick={() => handleSelectPreset(preset.id)}
                  className={`card-3d relative rounded-2xl p-4 cursor-pointer transition-all duration-200 select-none border text-left flex flex-col justify-between ${
                    isSelected
                      ? isLight
                        ? 'bg-teal-50/70 border-teal-500 shadow-lg ring-2 ring-teal-400/30'
                        : 'bg-slate-800/95 border-teal-400/80 shadow-xl ring-2 ring-teal-400/30'
                      : isLight
                      ? 'bg-slate-50/80 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                      : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/70 hover:border-slate-600'
                  }`}
                >
                  {/* Top Header of Card */}
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2.5">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                            isSelected
                              ? isLight
                                ? 'bg-teal-100 border-teal-300 text-teal-700'
                                : 'bg-teal-500/20 border-teal-500/40 text-teal-300'
                              : isLight
                              ? 'bg-slate-100 border-slate-200 text-slate-600'
                              : 'bg-slate-700/50 border-slate-600/50 text-slate-300'
                          }`}
                        >
                          {getTabIcon(preset.iconName, isSelected ? (isLight ? 'w-5 h-5 text-teal-700' : 'w-5 h-5 text-teal-300') : (isLight ? 'w-5 h-5 text-slate-600' : 'w-5 h-5 text-slate-300'))}
                        </div>
                        <div>
                          <span className={`text-[10px] font-bold uppercase tracking-wider block ${
                            isLight ? 'text-teal-700' : 'text-teal-400'
                          }`}>
                            {isRu ? preset.badgeRu : preset.badgeEn}
                          </span>
                          <h3 className={`text-sm font-black leading-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
                            {isRu ? preset.titleRu : preset.titleEn}
                          </h3>
                        </div>
                      </div>

                      {/* Radio/Check badge */}
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center transition shrink-0 ${
                          isSelected
                            ? 'bg-teal-500 text-slate-950 font-black shadow-md shadow-teal-500/40'
                            : isLight
                            ? 'border-2 border-slate-300 bg-white'
                            : 'border-2 border-slate-600 bg-slate-900/40'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>

                    <p className={`text-xs font-medium leading-snug mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      {isRu ? preset.shortDescRu : preset.shortDescEn}
                    </p>
                    <p className={`text-[11px] leading-relaxed ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isRu ? preset.fullDescRu : preset.fullDescEn}
                    </p>
                  </div>

                  {/* Included Tabs Preview Pills */}
                  <div className={`mt-3 pt-2.5 border-t flex items-center justify-between gap-2 ${
                    isLight ? 'border-slate-200' : 'border-slate-700/60'
                  }`}>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`text-[10px] font-bold uppercase ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                        {isRu ? 'На панели:' : 'On panel:'}
                      </span>
                      {preset.tabIds.map((tId) => {
                        const tabDef = ALL_NAV_TABS.find((t) => t.id === tId);
                        if (!tabDef) return null;
                        return (
                          <span
                            key={tId}
                            className={`text-[10px] font-black px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                              isLight
                                ? 'bg-teal-100 text-teal-800 border-teal-200'
                                : 'bg-teal-500/20 text-teal-300 border-teal-500/30'
                            }`}
                          >
                            {getTabIcon(tabDef.iconName, 'w-3 h-3')}
                            <span>{isRu ? tabDef.labelRu : tabDef.labelEn}</span>
                          </span>
                        );
                      })}
                    </div>

                    <span className={`text-[10px] font-semibold italic shrink-0 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                      {isRu ? 'остальное в ⋯' : 'rest in ⋯'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Granular Individual Buttons Selection */}
          <div className={`tile-3d rounded-2xl p-4 border space-y-3 ${
            isLight
              ? 'bg-slate-50 border-slate-200'
              : 'bg-slate-800/90 border-slate-700/80'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className={`text-xs font-black uppercase tracking-wider flex items-center gap-2 ${
                  isLight ? 'text-teal-800' : 'text-teal-300'
                }`}>
                  <SlidersHorizontal className={`w-3.5 h-3.5 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
                  <span>{isRu ? '2. Индивидуальный состав кнопок на передней панели:' : '2. Exact buttons for front panel:'}</span>
                </h3>
                <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  {isRu
                    ? 'Нажмите на кнопку, чтобы включить её на переднюю панель [✓] или спрятать в три точки [⋯]:'
                    : 'Click any tab to toggle between front panel [✓] or 3-dots dropdown [⋯]:'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleSelectAllAvailable}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition cursor-pointer self-start sm:self-auto shrink-0 ${
                  isLight
                    ? 'text-slate-700 bg-slate-200 hover:bg-slate-300'
                    : 'text-slate-300 hover:text-white bg-slate-700/60 hover:bg-slate-700'
                }`}
              >
                {isRu ? 'Выбрать все кнопки' : 'Select all'}
              </button>
            </div>

            {/* Grid of All Available Nav Tabs with Checkboxes */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {availableTabs.map((tab) => {
                const isChecked = selectedTabIds.has(tab.id);

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleToggleTab(tab.id)}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition cursor-pointer select-none active:scale-98 ${
                      isChecked
                        ? isLight
                          ? 'bg-teal-50 border-teal-300 text-teal-950 shadow-sm ring-1 ring-teal-400/20'
                          : 'bg-teal-500/15 border-teal-500/50 text-white shadow-sm ring-1 ring-teal-500/20'
                        : isLight
                        ? 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300'
                        : 'bg-slate-900/60 border-slate-700/50 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={isChecked ? (isLight ? 'text-teal-700' : 'text-teal-300') : (isLight ? 'text-slate-400' : 'text-slate-500')}>
                        {getTabIcon(tab.iconName, 'w-4 h-4')}
                      </span>
                      <span className="text-xs font-bold truncate">
                        {isRu ? tab.labelRu : tab.labelEn}
                      </span>
                    </div>

                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition text-[10px] font-black ${
                        isChecked
                          ? 'bg-teal-500 text-slate-950 shadow-sm'
                          : isLight
                          ? 'bg-slate-100 text-slate-400 border border-slate-300'
                          : 'bg-slate-800 text-slate-500 border border-slate-700'
                      }`}
                    >
                      {isChecked ? <Check className="w-3 h-3 stroke-[3]" /> : '⋯'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Preview of resulting front panel vs 3-dots */}
          <div className={`tile-3d rounded-2xl p-4 border space-y-3 ${
            isLight
              ? 'bg-white border-teal-500/30 shadow-sm'
              : 'bg-slate-950/80 border-teal-500/30'
          }`}>
            <div className="flex items-center justify-between text-xs">
              <div className={`flex items-center gap-2 font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                <span className="w-2.5 h-2.5 rounded-full bg-teal-500 animate-pulse" />
                <span>{isRu ? 'Предпросмотр результата:' : 'Live outcome preview:'}</span>
              </div>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                isLight
                  ? 'bg-teal-50 text-teal-800 border-teal-200'
                  : 'text-teal-300 bg-teal-500/15 border-teal-500/30'
              }`}>
                {finalPinnedList.length} {isRu ? 'кнопок на панели' : 'pinned'} · {hiddenInMenuTabs.length} {isRu ? 'в меню ⋯' : 'in ⋯'}
              </span>
            </div>

            {/* Front Panel Preview */}
            <div className="space-y-1.5">
              <div className={`text-[11px] font-bold flex items-center gap-1.5 ${
                isLight ? 'text-emerald-700' : 'text-emerald-400'
              }`}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isRu ? 'На передней панели (остаются только они):' : 'On front panel (only these):'}</span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto py-1 scrollbar-none">
                {finalPinnedList.map((tab) => {
                  const isPrimary = primaryFocus === tab.activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => tab.activeTab && setPrimaryFocus(tab.activeTab)}
                      title={isRu ? 'Кликните, чтобы сделать стартовой' : 'Click to make default view'}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer shrink-0 shadow-sm ${
                        isPrimary
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black'
                          : isLight
                          ? 'bg-slate-100 text-teal-800 border border-slate-300 hover:bg-slate-200'
                          : 'bg-slate-800 text-teal-200 border border-teal-500/30 hover:bg-slate-700'
                      }`}
                    >
                      {getTabIcon(tab.iconName, 'w-3.5 h-3.5')}
                      <span>{isRu ? tab.labelRu : tab.labelEn}</span>
                      {isPrimary && (
                        <span className="text-[9px] bg-slate-950/30 text-white px-1.5 py-0.2 rounded-full font-black">
                          Старт
                        </span>
                      )}
                    </button>
                  );
                })}
                
                {/* 3-Dots indicator right on the bar */}
                <div className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold border shrink-0 ${
                  isLight
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : 'bg-slate-800 text-amber-300 border-slate-700'
                }`}>
                  <MoreHorizontal className="w-3.5 h-3.5" />
                  <span>+{hiddenInMenuTabs.length}</span>
                </div>
              </div>
            </div>

            {/* Hidden in 3-Dots Preview */}
            {hiddenInMenuTabs.length > 0 && (
              <div className={`pt-2 border-t space-y-1.5 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                <div className={`text-[11px] font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  <MoreHorizontal className={`w-3.5 h-3.5 ${isLight ? 'text-amber-600' : 'text-amber-400'}`} />
                  <span>{isRu ? 'Спрятаны в меню «три точки» (⋯):' : 'Hidden in 3-dots menu (⋯):'}</span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {hiddenInMenuTabs.map((tab) => (
                    <span
                      key={tab.id}
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                        isLight
                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                          : 'bg-slate-800/80 text-slate-300 border-slate-700'
                      }`}
                    >
                      {getTabIcon(tab.iconName, `w-3 h-3 ${isLight ? 'text-slate-500' : 'text-slate-400'}`)}
                      <span>{isRu ? tab.labelRu : tab.labelEn}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <p className={`text-[11px] flex items-center gap-1.5 pt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              <Info className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-teal-600' : 'text-teal-400'}`} />
              <span>
                {isRu
                  ? 'Все спрятанные разделы мгновенно доступны в кнопке «⋯» (три точки). Панель можно в любой момент перенастроить в Меню или Настройках.'
                  : 'All hidden sections are instantly accessible in the 3-dots button (⋯). You can reconfigure this anytime in Menu or Settings.'}
              </span>
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className={`p-4 sm:p-5 border-t flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0 sticky bottom-0 z-10 backdrop-blur-sm ${
          isLight
            ? 'border-slate-200 bg-slate-50/95'
            : 'border-slate-800 bg-slate-900/95'
        }`}>
          <div className={`text-[11px] text-center sm:text-left ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            <span>
              {isRu
                ? `Выбрано для передней панели: ${finalPinnedList.length} из ${availableTabs.length}`
                : `Selected for front panel: ${finalPinnedList.length} of ${availableTabs.length}`}
            </span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              id="first-visit-tab-selector-submit"
              onClick={handleConfirm}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 text-slate-950 font-black text-sm shadow-xl shadow-teal-500/25 hover:shadow-teal-500/40 hover:scale-[1.02] active:scale-98 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{isRu ? 'Оставить только выбранные на панели' : 'Keep only selected on panel'}</span>
              <ArrowRight className="w-4 h-4 stroke-[3]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
