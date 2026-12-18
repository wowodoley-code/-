import React from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  SlidersHorizontal,
  ArrowDown,
  ArrowUp,
  RotateCcw,
  Check,
  Pin,
  Sparkles,
  Activity,
  ShieldAlert,
  Utensils,
  Dumbbell,
  BarChart3,
  Settings,
  Send,
  ShieldCheck,
  HelpCircle,
  Syringe,
  MessageSquare,
  Radio,
  Mic,
  Crown,
  Lock
} from 'lucide-react';
import {
  ALL_NAV_TABS,
  NavTabId,
  NavTabDef,
  DEFAULT_PINNED_TAB_IDS
} from '../../utils/navTabsConfig';
import { ActiveTab } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';

interface TabManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  pinnedIds: NavTabId[];
  onUpdatePinned: (newPinned: NavTabId[]) => void;
  isAdmin: boolean;
  onOpenFirstVisitSelector?: () => void;
  onSelectTab?: (tab: ActiveTab) => void;
  onOpenLiveVoiceAssistant?: () => void;
  onOpenVoiceDiary?: () => void;
  isLiveVoiceUnlocked?: boolean;
  isVoiceDiaryUnlocked?: boolean;
}

export const TabManagerModal: React.FC<TabManagerModalProps> = ({
  isOpen,
  onClose,
  pinnedIds,
  onUpdatePinned,
  isAdmin,
  onOpenFirstVisitSelector,
  onSelectTab,
  onOpenLiveVoiceAssistant,
  onOpenVoiceDiary,
  isLiveVoiceUnlocked = false,
  isVoiceDiaryUnlocked = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  if (!isOpen) return null;

  const availableTabs = ALL_NAV_TABS.filter((tab) => !tab.adminOnly || isAdmin);

  const pinnedTabs = availableTabs.filter((tab) => pinnedIds.includes(tab.id));
  const menuTabs = availableTabs.filter((tab) => !pinnedIds.includes(tab.id));

  const handleMoveToMenu = (tabId: NavTabId) => {
    if (pinnedIds.length <= 1) {
      alert(isRu ? 'На передней панели должна оставаться хотя бы 1 кнопка!' : 'At least one button must stay on the front panel!');
      return;
    }
    const next = pinnedIds.filter((id) => id !== tabId);
    onUpdatePinned(next);
  };

  const handleMoveToPanel = (tabId: NavTabId) => {
    if (!pinnedIds.includes(tabId)) {
      const next = [...pinnedIds, tabId];
      onUpdatePinned(next);
    }
  };

  const handleApplyPreset = (presetIds: NavTabId[]) => {
    const filtered = presetIds.filter((id) =>
      availableTabs.some((t) => t.id === id)
    );
    onUpdatePinned(filtered);
  };

  const getTabIcon = (iconName: string) => {
    switch (iconName) {
      case 'Activity':
        return <Activity className="w-4 h-4" />;
      case 'ShieldAlert':
        return <ShieldAlert className="w-4 h-4" />;
      case 'Utensils':
        return <Utensils className="w-4 h-4" />;
      case 'Dumbbell':
        return <Dumbbell className="w-4 h-4" />;
      case 'Syringe':
        return <Syringe className="w-4 h-4" />;
      case 'Sparkles':
        return <Sparkles className="w-4 h-4" />;
      case 'BarChart3':
        return <BarChart3 className="w-4 h-4" />;
      case 'Settings':
        return <Settings className="w-4 h-4" />;
      case 'Send':
        return <Send className="w-4 h-4" />;
      case 'ShieldCheck':
        return <ShieldCheck className="w-4 h-4" />;
      case 'MessageSquare':
        return <MessageSquare className="w-4 h-4" />;
      default:
        return <Activity className="w-4 h-4" />;
    }
  };

  const modalContent = (
    <div
      id="tab-manager-modal-overlay"
      className="fixed inset-0 z-[99999] overflow-y-auto overscroll-contain p-3 sm:p-5 pt-6 sm:pt-8 pb-6 sm:pb-8 flex items-center justify-center bg-slate-950/80 backdrop-blur-md animate-fadeIn"
    >
      <div
        id="tab-manager-modal-card"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl max-h-[calc(100dvh-3rem)] sm:max-h-[88vh] flex flex-col shadow-2xl overflow-hidden animate-scaleUp my-auto shrink-0"
      >
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/90 dark:bg-slate-800/90 shrink-0 sticky top-0 z-10 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isRu ? 'Настройка кнопок передней панели' : 'Customize Front Panel Buttons'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isRu
                  ? 'Переносите вкладки в меню «три точки» и обратно для быстрого перехода'
                  : 'Move tabs between the front panel and the 3-dots menu for quick focus'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-6 flex-1 text-xs">
          
          {/* Presets Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider">
              <span>{isRu ? 'Быстрые наборы:' : 'Quick Presets:'}</span>
              <button
                onClick={() => handleApplyPreset(DEFAULT_PINNED_TAB_IDS)}
                className="hover:text-teal-500 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isRu ? 'Сброс' : 'Reset'}</span>
              </button>
            </div>
            
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handleApplyPreset(['dashboard', 'food_calculator'])}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition cursor-pointer flex items-center gap-1.5"
              >
                <span>💉 {isRu ? 'История + Расчет ХЕ' : 'History + Food & XE'}</span>
              </button>

              <button
                onClick={() => handleApplyPreset(['calories'])}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition cursor-pointer flex items-center gap-1.5"
              >
                <span>🥗 {isRu ? 'Только Калории' : 'Only Calories'}</span>
              </button>

              <button
                onClick={() => handleApplyPreset(['prediabetes'])}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition cursor-pointer flex items-center gap-1.5"
              >
                <span>🛡️ {isRu ? 'Только Пред-диабет' : 'Only Prediabetes'}</span>
              </button>

              <button
                onClick={() => handleApplyPreset(['sport'])}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition cursor-pointer flex items-center gap-1.5"
              >
                <span>⚡ {isRu ? 'Только Спорт' : 'Only Sport'}</span>
              </button>

              <button
                onClick={() => handleApplyPreset(availableTabs.map((t) => t.id))}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition cursor-pointer flex items-center gap-1.5"
              >
                <span>🌟 {isRu ? 'Все кнопки на панели' : 'Pin all tabs'}</span>
              </button>
            </div>
          </div>

          {/* Live Preview of Front Bar */}
          <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span className="flex items-center gap-1.5">
                <Pin className="w-3.5 h-3.5 text-teal-500" />
                <span>{isRu ? 'Предпросмотр передней панели в реальном времени:' : 'Live front panel preview:'}</span>
              </span>
              <span className="text-teal-600 dark:text-teal-400 font-bold">
                {pinnedTabs.length} {isRu ? 'кнопок на панели' : 'tabs on panel'}
              </span>
            </div>
            
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto">
              {pinnedTabs.map((tab) => (
                <div
                  key={tab.id}
                  className="px-2.5 py-1 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-700 dark:text-teal-300 font-bold flex items-center gap-1.5 shrink-0 select-none text-[11px]"
                >
                  {getTabIcon(tab.iconName)}
                  <span>{isRu ? tab.labelRu : tab.labelEn}</span>
                </div>
              ))}
              <div className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold shrink-0 text-[11px]">
                ⋯ {menuTabs.length > 0 ? `(${menuTabs.length})` : ''}
              </div>
            </div>
          </div>

          {/* SECTION 1: ON FRONT PANEL */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                <span>{isRu ? '1. На передней панели (Быстрый доступ)' : '1. On Front Panel (Quick access)'}</span>
              </h3>
              <span className="text-[11px] text-slate-400">
                {isRu ? 'Кликните «В меню ⋯» для переноса' : 'Click "To Menu ⋯" to move'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {pinnedTabs.map((tab) => (
                <div
                  key={tab.id}
                  className="p-3 rounded-2xl bg-white dark:bg-slate-800/80 border border-teal-500/30 dark:border-teal-500/20 shadow-sm flex items-center justify-between gap-3 hover:border-teal-500 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                      {getTabIcon(tab.iconName)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {isRu ? tab.labelRu : tab.labelEn}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {isRu ? tab.descriptionRu : tab.descriptionEn}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => handleMoveToMenu(tab.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-500/10 dark:bg-slate-700 dark:hover:bg-rose-500/20 text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 font-bold text-[11px] flex items-center gap-1 transition shrink-0 cursor-pointer"
                    title={isRu ? 'Перенести в меню трех точек' : 'Move to 3-dots dropdown menu'}
                  >
                    <span>{isRu ? 'В меню ⋯' : 'To Menu ⋯'}</span>
                    <ArrowDown className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 2: IN 3-DOTS DROPDOWN MENU */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <span>⋯</span>
                <span>{isRu ? '2. В выпадающем меню трех точек' : '2. In 3-Dots Dropdown Menu'}</span>
              </h3>
              <span className="text-[11px] text-slate-400">
                {isRu ? 'Кликните «На панель 📌» для выноса' : 'Click "To Panel 📌" to pin'}
              </span>
            </div>

            {menuTabs.length === 0 ? (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/30 border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-400 text-xs">
                {isRu
                  ? 'Все доступные вкладки уже вынесены на переднюю панель.'
                  : 'All available tabs are currently on the front panel.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {menuTabs.map((tab) => (
                  <div
                    key={tab.id}
                    className="p-3 rounded-2xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 hover:border-slate-400 dark:hover:border-slate-600 transition"
                  >
                    <div
                      onClick={() => {
                        if (tab.activeTab && onSelectTab) {
                          onSelectTab(tab.activeTab);
                        }
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer group"
                    >
                      <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 group-hover:text-teal-400 flex items-center justify-center shrink-0 transition">
                        {getTabIcon(tab.iconName)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-700 dark:text-slate-200 group-hover:text-teal-400 truncate transition">
                          {isRu ? tab.labelRu : tab.labelEn}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {isRu ? tab.descriptionRu : tab.descriptionEn}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleMoveToPanel(tab.id)}
                      className="px-2.5 py-1.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-[11px] flex items-center gap-1 transition shadow-sm cursor-pointer shrink-0"
                      title={isRu ? 'Вернуть на переднюю панель' : 'Pin back to front panel'}
                    >
                      <ArrowUp className="w-3 h-3" />
                      <span>{isRu ? 'На панель' : 'To Panel'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {(onOpenLiveVoiceAssistant || onOpenVoiceDiary) && (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-amber-500 flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5" />
                  <span>{isRu ? 'Голосовые ИИ-инструменты (PRO / VIP)' : 'Voice AI Tools (PRO / VIP)'}</span>
                </h4>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {onOpenLiveVoiceAssistant && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenLiveVoiceAssistant();
                    }}
                    className="p-3 rounded-2xl bg-gradient-to-r from-cyan-500/15 via-blue-500/10 to-indigo-500/15 hover:from-cyan-500/25 hover:to-indigo-500/25 border border-cyan-500/35 flex items-center justify-between gap-2.5 transition cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-cyan-500/20">
                        <Radio className="w-4 h-4 animate-pulse" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-white text-xs truncate">
                          {isRu ? 'Живой голос (ИИ-ассистент)' : 'Live Voice Assistant'}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {isRu ? 'Интерактивный диалог 7 голосами' : 'Realtime interactive voice chat'}
                        </div>
                      </div>
                    </div>
                    {isLiveVoiceUnlocked ? (
                      <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-500 dark:text-cyan-300 border border-cyan-500/30 text-[9px] font-black shrink-0">
                        LIVE • PRO
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/40 text-[9px] font-black flex items-center gap-1 shrink-0">
                        <Lock className="w-2.5 h-2.5" />
                        PRO / VIP
                      </span>
                    )}
                  </button>
                )}

                {onOpenVoiceDiary && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenVoiceDiary();
                    }}
                    className="p-3 rounded-2xl bg-gradient-to-r from-sky-500/15 to-indigo-500/15 hover:from-sky-500/25 hover:to-indigo-500/25 border border-sky-500/35 flex items-center justify-between gap-2.5 transition cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-sky-500/20">
                        <Mic className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-white text-xs truncate">
                          {isRu ? 'Голосовой дневник' : 'Voice Diary'}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {isRu ? 'Голосовой ввод сахара, ХЕ и инсулина' : 'Voice input for glucose, XE & insulin'}
                        </div>
                      </div>
                    </div>
                    {isVoiceDiaryUnlocked ? (
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-600 dark:text-sky-300 border border-sky-500/30 text-[9px] font-black shrink-0">
                        AI • PRO
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-500/40 text-[9px] font-black flex items-center gap-1 shrink-0">
                        <Lock className="w-2.5 h-2.5" />
                        PRO / VIP
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="p-3 rounded-2xl bg-teal-500/10 border border-teal-500/20 text-teal-800 dark:text-teal-200 text-[11px] flex items-start gap-2">
            <HelpCircle className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
            <span>
              {isRu
                ? 'Все изменения сохраняются автоматически. На передней панели останутся только те кнопки, которые нужны вам ежедневно, а остальные будут доступны в 1 клик через три точки (⋯).'
                : 'All changes are saved automatically. Only the buttons you need daily stay on the front panel, while the rest are available 1 click away under the 3-dots (⋯).'}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/90 dark:bg-slate-800/90 shrink-0 sticky bottom-0 z-10 backdrop-blur-sm">
          {onOpenFirstVisitSelector ? (
            <button
              onClick={() => {
                onClose();
                onOpenFirstVisitSelector();
              }}
              className="flex items-center gap-1.5 text-xs font-bold text-teal-600 dark:text-teal-400 hover:text-teal-500 underline underline-offset-4 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isRu ? 'Открыть мастер 4 фокусов' : 'Open 4-focus wizard'}</span>
            </button>
          ) : <div />}

          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-xs transition shadow-md shadow-teal-500/20 cursor-pointer"
          >
            {isRu ? 'Готово' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
