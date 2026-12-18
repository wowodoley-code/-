import React, { useState, useMemo } from 'react';
import { 
  REFERENCE_INSULIN_DATABASE, 
  INSULIN_CATEGORIES, 
  InsulinReferenceItem, 
  InsulinRole 
} from '../data/insulinReferenceDatabase';
import { useTranslation } from '../i18n/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { 
  Search, 
  X, 
  BookOpen, 
  Syringe, 
  Clock, 
  Activity, 
  ShieldCheck, 
  AlertTriangle, 
  Droplets, 
  Check, 
  Thermometer, 
  Info, 
  CheckCircle2, 
  Sparkles,
  Layers,
  ArrowRight,
  ArrowLeft,
  ChevronRight
} from 'lucide-react';

interface InsulinReferenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectBolusInsulin?: (name: string) => void;
  onSelectBasalInsulin?: (name: string) => void;
  currentBolusName?: string;
  currentBasalName?: string;
}

export const InsulinReferenceModal: React.FC<InsulinReferenceModalProps> = ({
  isOpen,
  onClose,
  onSelectBolusInsulin,
  onSelectBasalInsulin,
  currentBolusName,
  currentBasalName,
}) => {
  const { t, language } = useTranslation();
  const isEn = language === 'en';
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const getRoleBadgeClasses = (item: InsulinReferenceItem) => {
    if (!isLight) return item.colorBadge;
    if (item.colorBadge.includes('amber')) return 'bg-amber-100/90 text-amber-900 border-amber-300';
    if (item.colorBadge.includes('orange')) return 'bg-orange-100/90 text-orange-900 border-orange-300';
    if (item.colorBadge.includes('sky')) return 'bg-sky-100/90 text-sky-900 border-sky-300';
    if (item.colorBadge.includes('blue')) return 'bg-blue-100/90 text-blue-900 border-blue-300';
    if (item.colorBadge.includes('teal')) return 'bg-teal-100/90 text-teal-900 border-teal-300';
    if (item.colorBadge.includes('cyan')) return 'bg-cyan-100/90 text-cyan-900 border-cyan-300';
    if (item.colorBadge.includes('indigo')) return 'bg-indigo-100/90 text-indigo-900 border-indigo-300';
    if (item.colorBadge.includes('yellow')) return 'bg-amber-100/90 text-amber-900 border-amber-300';
    if (item.colorBadge.includes('lime')) return 'bg-lime-100/90 text-lime-900 border-lime-300';
    if (item.colorBadge.includes('purple')) return 'bg-purple-100/90 text-purple-900 border-purple-300';
    if (item.colorBadge.includes('emerald')) return 'bg-emerald-100/90 text-emerald-900 border-emerald-300';
    if (item.colorBadge.includes('rose')) return 'bg-rose-100/90 text-rose-900 border-rose-300';
    if (item.colorBadge.includes('violet')) return 'bg-violet-100/90 text-violet-900 border-violet-300';
    return item.colorBadge;
  };

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedInsulin, setSelectedInsulin] = useState<InsulinReferenceItem | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'details'>('list');
  const [selectedAsBolusSuccess, setSelectedAsBolusSuccess] = useState<boolean>(false);
  const [selectedAsBasalSuccess, setSelectedAsBasalSuccess] = useState<boolean>(false);
  const [lastSelectedName, setLastSelectedName] = useState<string | null>(null);

  // Filtered list
  const filteredInsulins = useMemo(() => {
    return REFERENCE_INSULIN_DATABASE.filter((item) => {
      if (selectedCategory === 'bolus' && item.role !== 'bolus') return false;
      if (selectedCategory === 'basal' && item.role !== 'basal') return false;
      if (selectedCategory !== 'all' && selectedCategory !== 'bolus' && selectedCategory !== 'basal' && item.category !== selectedCategory) {
        return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const inName = item.name.toLowerCase().includes(q);
      const inNameRu = item.nameRu.toLowerCase().includes(q);
      const inNameEn = item.nameEn ? item.nameEn.toLowerCase().includes(q) : false;
      const inInn = item.inn.toLowerCase().includes(q);
      const inInnRu = item.innRu.toLowerCase().includes(q);
      const inInnEn = item.innEn ? item.innEn.toLowerCase().includes(q) : false;
      const inAliases = item.aliases.some((a) => a.toLowerCase().includes(q));
      const inNotes = item.clinicalNotesRu.toLowerCase().includes(q) || (item.clinicalNotesEn ? item.clinicalNotesEn.toLowerCase().includes(q) : false);
      const inMan = item.manufacturer.toLowerCase().includes(q);
      return inName || inNameRu || inNameEn || inInn || inInnRu || inInnEn || inAliases || inNotes || inMan;
    });
  }, [selectedCategory, searchQuery]);

  // Default selection on open
  React.useEffect(() => {
    if (isOpen) {
      if (!selectedInsulin || !filteredInsulins.some(i => i.id === selectedInsulin.id)) {
        if (filteredInsulins.length > 0) {
          setSelectedInsulin(filteredInsulins[0]);
        }
      }
    }
  }, [isOpen, filteredInsulins, selectedInsulin]);

  if (!isOpen) return null;

  const handleSelectAsBolus = (item: InsulinReferenceItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (onSelectBolusInsulin) {
      const name = isEn ? (item.nameEn || item.name) : (item.nameRu || item.name);
      onSelectBolusInsulin(name);
      setLastSelectedName(name);
      setSelectedAsBolusSuccess(true);
      setTimeout(() => setSelectedAsBolusSuccess(false), 2500);
    }
  };

  const handleSelectAsBasal = (item: InsulinReferenceItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (onSelectBasalInsulin) {
      const name = isEn ? (item.nameEn || item.name) : (item.nameRu || item.name);
      onSelectBasalInsulin(name);
      setLastSelectedName(name);
      setSelectedAsBasalSuccess(true);
      setTimeout(() => setSelectedAsBasalSuccess(false), 2500);
    }
  };

  return (
    <div 
      id="insulin-reference-modal-overlay"
      className={`fixed inset-0 z-50 flex items-stretch sm:items-center justify-center p-0 sm:p-4 ${
        isLight ? 'bg-white sm:bg-slate-900/50' : 'bg-[#0b1620] sm:bg-black/80'
      } sm:backdrop-blur-sm overflow-hidden animate-fadeIn`}
      onClick={onClose}
    >
      <div 
        id="insulin-reference-modal-container"
        className={`relative w-full max-w-5xl ${
          isLight ? 'bg-white border-slate-200 text-slate-900 sm:shadow-2xl' : 'bg-[#0b1620] border-slate-800 text-white sm:shadow-2xl sm:shadow-black/70'
        } border-0 sm:border rounded-none sm:rounded-3xl overflow-hidden flex flex-col h-[100dvh] sm:h-[90vh] md:h-[88vh] max-h-[100dvh] sm:max-h-[96vh] transition-colors`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className={`p-4 sm:p-5 border-b ${isLight ? 'border-slate-200 bg-slate-50/90' : 'border-slate-800 bg-[#0d1c29]/95'} flex items-center justify-between shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))]`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-teal-500 to-emerald-400 flex items-center justify-center text-slate-950 shadow-md shadow-teal-500/20 shrink-0">
              <Syringe className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                  <span>{language === 'ru' ? 'Справочник Инсулинов' : 'Insulin Reference Guide'}</span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                    isLight 
                      ? 'bg-teal-50 text-teal-800 border-teal-200' 
                      : 'bg-teal-500/15 text-teal-400 border-teal-500/30'
                  }`}>
                    База DiabaAI
                  </span>
                </h2>
              </div>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-0.5 line-clamp-1`}>
                {language === 'ru' 
                  ? 'Фармакокинетика, пики действия, правила введения и быстрый выбор' 
                  : 'Pharmacokinetics, action peaks, timing & fast selection'}
              </p>
            </div>
          </div>

          <button
            type="button"
            id="btn-close-insulin-reference-modal"
            onClick={onClose}
            className={`p-2 rounded-xl transition cursor-pointer ${
              isLight ? 'hover:bg-slate-200 text-slate-500' : 'hover:bg-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Закрыть"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mobile View Switcher (Tabs) */}
        <div className={`md:hidden flex border-b ${isLight ? 'border-slate-200 bg-slate-100/80' : 'border-slate-800 bg-[#091117]'} shrink-0 p-1.5 gap-1.5`}>
          <button
            type="button"
            onClick={() => setMobileView('list')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              mobileView === 'list'
                ? 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/20'
                : isLight ? 'text-slate-600 hover:bg-slate-200' : 'text-slate-400 hover:bg-slate-800/80'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{language === 'ru' ? `Список (${filteredInsulins.length})` : `List (${filteredInsulins.length})`}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileView('details')}
            disabled={!selectedInsulin}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
              mobileView === 'details'
                ? 'bg-teal-500 text-slate-950 shadow-md shadow-teal-500/20'
                : isLight ? 'text-slate-600 hover:bg-slate-200' : 'text-slate-400 hover:bg-slate-800/80'
            } ${!selectedInsulin ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="truncate">{selectedInsulin ? (isEn && selectedInsulin.nameEn ? selectedInsulin.nameEn : selectedInsulin.nameRu) : (isEn ? 'Details' : 'Карточка')}</span>
          </button>
        </div>

        {/* Search and Categories Bar */}
        <div className={`p-3 sm:p-4 border-b ${isLight ? 'border-slate-200 bg-white' : 'border-slate-800/80 bg-[#091117]'} space-y-2.5 shrink-0`}>
          <div className="relative">
            <Search className={`absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${isLight ? 'text-slate-400' : 'text-slate-500'}`} />
            <input
              type="text"
              id="insulin-reference-search-input"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (mobileView === 'details') setMobileView('list');
              }}
              placeholder={isEn ? 'Search: Fiasp, NovoRapid, Toujeo, Lantus, Tresiba, Glargine...' : 'Поиск: Фиасп, НовоРапид, Туджео, Лантус, Тресиба, Гларгин...'}
              className={`w-full pl-10 pr-4 py-2 text-xs sm:text-sm rounded-xl border ${
                isLight 
                  ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white' 
                  : 'bg-[#111e28] border-slate-700 text-white placeholder:text-slate-500 focus:bg-[#152533]'
              } focus:outline-none focus:border-teal-400 transition`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs px-1 ${
                  isLight ? 'text-slate-400 hover:text-slate-600' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                ✕
              </button>
            )}
          </div>

          {/* Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {INSULIN_CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat.key;
              const catLabel = isEn && cat.labelEn ? cat.labelEn : cat.label;
              return (
                <button
                  type="button"
                  key={cat.key}
                  onClick={() => {
                    setSelectedCategory(cat.key);
                    if (mobileView === 'details') setMobileView('list');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer border ${
                    isSelected
                      ? 'bg-teal-500 text-slate-950 border-teal-400 font-bold shadow-sm'
                      : isLight
                        ? 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200 hover:text-slate-900'
                        : 'bg-[#111e28] text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {catLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Global Success Notification when selected */}
        {(selectedAsBolusSuccess || selectedAsBasalSuccess) && (
          <div className={`border-b px-4 py-2 text-xs font-bold flex items-center justify-between animate-fadeIn shrink-0 ${
            isLight ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
          }`}>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {isEn
                  ? (selectedAsBolusSuccess
                      ? `Medication "${lastSelectedName}" set as your bolus insulin!`
                      : `Medication "${lastSelectedName}" set as your basal insulin!`)
                  : (selectedAsBolusSuccess 
                      ? `Препарат "${lastSelectedName}" успешно выбран как ваш болюсный (короткий) инсулин!` 
                      : `Препарат "${lastSelectedName}" успешно выбран как ваш базальный (длинный) инсулин!`)
                }
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedAsBolusSuccess(false);
                setSelectedAsBasalSuccess(false);
              }}
              className="text-emerald-600 dark:text-emerald-400 hover:opacity-80 font-bold ml-2 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Main Content Area: Responsive Grid / Master-Detail */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 overflow-hidden min-h-0">
          {/* Left Column: List of Insulins (5 cols) */}
          <div className={`md:col-span-5 border-r ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-[#080f14]'} overflow-y-auto p-3 space-y-2 ${
            mobileView === 'details' ? 'hidden md:block' : 'block'
          }`}>
            {filteredInsulins.length === 0 ? (
              <div className="text-center py-12 px-4 space-y-2">
                <BookOpen className="w-8 h-8 text-slate-400 mx-auto opacity-40" />
                <p className={`text-xs font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  {isEn ? 'No insulins found' : 'Препараты не найдены'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {isEn ? 'Try adjusting your search query' : 'Попробуйте изменить поисковый запрос'}
                </p>
              </div>
            ) : (
              filteredInsulins.map((item) => {
                const isSelected = selectedInsulin?.id === item.id;
                const isCurrentBolus = currentBolusName && (
                  item.name.toLowerCase() === currentBolusName.toLowerCase() ||
                  item.nameRu.toLowerCase() === currentBolusName.toLowerCase() ||
                  (item.nameEn && item.nameEn.toLowerCase() === currentBolusName.toLowerCase())
                );
                const isCurrentBasal = currentBasalName && (
                  item.name.toLowerCase() === currentBasalName.toLowerCase() ||
                  item.nameRu.toLowerCase() === currentBasalName.toLowerCase() ||
                  (item.nameEn && item.nameEn.toLowerCase() === currentBasalName.toLowerCase())
                );

                const displayName = isEn && item.nameEn ? item.nameEn : item.nameRu;
                const displayInn = isEn && item.innEn ? item.innEn : item.innRu;
                const displayDuration = isEn && item.durationDescriptionEn ? item.durationDescriptionEn : item.durationDescriptionRu;
                const displayRole = item.role === 'bolus' 
                  ? (isEn ? 'Bolus' : 'Болюс') 
                  : item.role === 'basal' 
                    ? (isEn ? 'Basal' : 'Базал') 
                    : (isEn ? 'Mix' : 'Микс');

                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelectedInsulin(item);
                      setMobileView('details');
                    }}
                    className={`w-full text-left p-3 rounded-2xl border transition cursor-pointer flex flex-col gap-2 ${
                      isSelected
                        ? isLight
                          ? 'bg-white border-teal-500 shadow-md shadow-teal-500/10 ring-1 ring-teal-500'
                          : 'bg-[#122230] border-teal-500/80 shadow-lg shadow-black/40 ring-1 ring-teal-500/80'
                        : isLight
                          ? 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-100/70'
                          : 'bg-[#0e1922] border-slate-800/80 hover:border-slate-700 hover:bg-[#13202b]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`text-xs sm:text-sm font-bold truncate ${isSelected ? (isLight ? 'text-teal-900' : 'text-teal-300') : (isLight ? 'text-slate-900' : 'text-slate-100')}`}>
                          {displayName} <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} font-normal`}>({item.name})</span>
                        </span>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${getRoleBadgeClasses(item)}`}>
                        {displayRole}
                      </span>
                    </div>

                    <div className={`flex items-center justify-between text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                      <span className="truncate max-w-[180px]">{displayInn}</span>
                      <span className="font-mono text-[10px] shrink-0 font-medium">{displayDuration}</span>
                    </div>

                    {/* Active in profile badge indicator */}
                    {(isCurrentBolus || isCurrentBasal) && (
                      <div className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>
                          {isEn
                            ? (isCurrentBolus ? 'Your current bolus' : 'Your current basal')
                            : (isCurrentBolus ? 'Ваш текущий болюсный' : 'Ваш текущий базальный')
                          }
                        </span>
                      </div>
                    )}

                    {/* Quick Select & View Details Buttons */}
                    <div className={`flex items-center gap-2 pt-1 border-t ${isLight ? 'border-slate-100' : 'border-slate-800'} mt-0.5`}>
                      {item.role === 'bolus' && onSelectBolusInsulin && (
                        <button
                          type="button"
                          onClick={(e) => handleSelectAsBolus(item, e)}
                          className={`flex-1 py-1.5 px-2 rounded-xl font-bold text-[11px] border transition flex items-center justify-center gap-1 cursor-pointer ${
                            isLight
                              ? 'bg-teal-50 hover:bg-teal-500 text-teal-800 hover:text-slate-950 border-teal-200 hover:border-teal-500'
                              : 'bg-teal-500/20 hover:bg-teal-500 text-teal-300 hover:text-slate-950 border-teal-500/40'
                          }`}
                        >
                          <Syringe className="w-3 h-3" />
                          <span>{isEn ? 'Select bolus' : 'Выбрать как болюс'}</span>
                        </button>
                      )}

                      {item.role === 'basal' && onSelectBasalInsulin && (
                        <button
                          type="button"
                          onClick={(e) => handleSelectAsBasal(item, e)}
                          className={`flex-1 py-1.5 px-2 rounded-xl font-bold text-[11px] border transition flex items-center justify-center gap-1 cursor-pointer ${
                            isLight
                              ? 'bg-blue-50 hover:bg-blue-600 text-blue-800 hover:text-white border-blue-200 hover:border-blue-600'
                              : 'bg-blue-500/20 hover:bg-blue-500 text-blue-300 hover:text-white border-blue-500/40'
                          }`}
                        >
                          <Droplets className="w-3 h-3" />
                          <span>{isEn ? 'Select basal' : 'Выбрать как базал'}</span>
                        </button>
                      )}

                      {item.role === 'mix' && onSelectBolusInsulin && (
                        <button
                          type="button"
                          onClick={(e) => handleSelectAsBolus(item, e)}
                          className={`flex-1 py-1.5 px-2 rounded-xl font-bold text-[11px] border transition flex items-center justify-center gap-1 cursor-pointer ${
                            isLight
                              ? 'bg-teal-50 hover:bg-teal-500 text-teal-800 hover:text-slate-950 border-teal-200 hover:border-teal-500'
                              : 'bg-teal-500/20 hover:bg-teal-500 text-teal-300 hover:text-slate-950 border-teal-500/40'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          <span>{isEn ? 'Select mix' : 'Выбрать микс'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedInsulin(item);
                          setMobileView('details');
                        }}
                        className={`p-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer ${
                          isLight ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                        }`}
                        title={isEn ? 'Details' : 'Подробнее'}
                      >
                        <span className="hidden sm:inline">{isEn ? 'Info' : 'Инфо'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Column: Detailed Card (7 cols) */}
          <div className={`md:col-span-7 overflow-y-auto p-4 sm:p-6 ${isLight ? 'bg-white' : 'bg-[#0b1620]'} space-y-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] ${
            mobileView === 'list' ? 'hidden md:block' : 'block'
          }`}>
            {selectedInsulin ? (
              <div className="space-y-5 animate-fadeIn">
                {/* Mobile Back Button */}
                <div className={`md:hidden flex items-center justify-between pb-2 border-b ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                  <button
                    type="button"
                    onClick={() => setMobileView('list')}
                    className="flex items-center gap-1.5 text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>{language === 'ru' ? '← Назад к списку препаратов' : '← Back to insulin list'}</span>
                  </button>
                  <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} font-medium`}>
                    {selectedInsulin.categoryLabelRu}
                  </span>
                </div>

                {/* Title and Badge Card */}
                <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900 shadow-xs' : 'bg-[#0e1b26] border-slate-800'} space-y-3`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className={`text-lg sm:text-xl font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                          {isEn && selectedInsulin.nameEn ? selectedInsulin.nameEn : selectedInsulin.nameRu} <span className={`text-sm font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>({selectedInsulin.name})</span>
                        </h3>
                      </div>
                      <p className={`text-xs font-semibold ${isLight ? 'text-teal-700' : 'text-teal-400'} mt-0.5`}>
                        {isEn ? 'INN:' : 'МНН:'} {isEn && selectedInsulin.innEn ? selectedInsulin.innEn : selectedInsulin.innRu}
                      </p>
                      <p className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'} mt-0.5`}>
                        {isEn ? 'Manufacturer:' : 'Производитель:'} {selectedInsulin.manufacturer}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${getRoleBadgeClasses(selectedInsulin)}`}>
                        {isEn && selectedInsulin.categoryLabelEn ? selectedInsulin.categoryLabelEn : selectedInsulin.categoryLabelRu}
                      </span>
                      <span className={`text-[11px] ${isLight ? 'text-slate-500 font-semibold' : 'text-slate-400'} font-mono`}>
                        {selectedInsulin.concentration.join(' • ')}
                      </span>
                    </div>
                  </div>

                  {/* Pharmacokinetics Key Indicators 3-Col Bar */}
                  <div className={`grid grid-cols-3 gap-2 pt-2 border-t ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                    <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#091117] border-slate-800'} text-center`}>
                      <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'} block mb-0.5 flex items-center justify-center gap-1`}>
                        <Clock className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                        <span>{isEn ? 'Onset' : 'Начало'}</span>
                      </span>
                      <span className={`text-xs font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {selectedInsulin.onsetMinutes < 60 
                          ? (isEn ? `${selectedInsulin.onsetMinutes} min` : `${selectedInsulin.onsetMinutes} мин`) 
                          : (isEn ? `${(selectedInsulin.onsetMinutes / 60).toFixed(1)} h` : `${(selectedInsulin.onsetMinutes / 60).toFixed(1)} ч`)}
                      </span>
                    </div>

                    <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#091117] border-slate-800'} text-center`}>
                      <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'} block mb-0.5 flex items-center justify-center gap-1`}>
                        <Activity className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                        <span>{isEn ? 'Action Peak' : 'Пик действия'}</span>
                      </span>
                      <span className={`text-xs font-black ${isLight ? 'text-slate-900' : 'text-white'} truncate block`}>
                        {isEn && selectedInsulin.peakDescriptionEn ? selectedInsulin.peakDescriptionEn : selectedInsulin.peakDescriptionRu}
                      </span>
                    </div>

                    <div className={`p-2.5 rounded-xl border ${isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#091117] border-slate-800'} text-center`}>
                      <span className={`text-[10px] uppercase font-bold ${isLight ? 'text-slate-500' : 'text-slate-400'} block mb-0.5 flex items-center justify-center gap-1`}>
                        <Droplets className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                        <span>{isEn ? 'Duration' : 'Длительность'}</span>
                      </span>
                      <span className={`text-xs font-black ${isLight ? 'text-slate-900' : 'text-white'}`}>
                        {isEn && selectedInsulin.durationDescriptionEn ? selectedInsulin.durationDescriptionEn : selectedInsulin.durationDescriptionRu}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Visual Activity Curve Chart */}
                <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200 text-slate-900 shadow-xs' : 'bg-[#0e1b26] border-slate-800'} space-y-2.5`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
                      <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>{isEn ? 'Insulin activity profile over time:' : 'График активности препарата во времени:'}</span>
                    </span>
                    <span className={`text-[10px] ${isLight ? 'text-slate-500 font-medium' : 'text-slate-400'} font-mono`}>
                      {isEn ? `Action profile 0–${selectedInsulin.durationHours}h` : `Профиль действия 0–${selectedInsulin.durationHours}ч`}
                    </span>
                  </div>

                  {/* SVG Pharmacokinetic Curve */}
                  <div className={`relative h-28 w-full ${isLight ? 'bg-white border-slate-200 shadow-inner' : 'bg-[#091117] border-slate-800'} rounded-xl border p-2 overflow-hidden flex flex-col justify-end`}>
                    <svg className="w-full h-20 overflow-visible" viewBox="0 0 100 50" preserveAspectRatio="none">
                      <defs>
                        <linearGradient id={`grad-${selectedInsulin.id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0d9488" stopOpacity={isLight ? 0.35 : 0.5} />
                          <stop offset="100%" stopColor="#0d9488" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>

                      {/* Area Fill */}
                      <path
                        d={`M 0 50 ${selectedInsulin.activityCurve.map(pt => {
                          const x = (pt.hour / selectedInsulin.durationHours) * 100;
                          const y = 50 - (pt.activity / 100) * 45;
                          return `L ${x.toFixed(1)} ${y.toFixed(1)}`;
                        }).join(' ')} L 100 50 Z`}
                        fill={`url(#grad-${selectedInsulin.id})`}
                      />

                      {/* Stroke Line */}
                      <path
                        d={`M 0 50 ${selectedInsulin.activityCurve.map(pt => {
                          const x = (pt.hour / selectedInsulin.durationHours) * 100;
                          const y = 50 - (pt.activity / 100) * 45;
                          return `L ${x.toFixed(1)} ${y.toFixed(1)}`;
                        }).join(' ')}`}
                        fill="none"
                        stroke={isLight ? '#0f766e' : '#14b8a6'}
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />

                      {/* Points */}
                      {selectedInsulin.activityCurve.map((pt, idx) => {
                        const x = (pt.hour / selectedInsulin.durationHours) * 100;
                        const y = 50 - (pt.activity / 100) * 45;
                        return (
                          <circle
                            key={idx}
                            cx={x}
                            cy={y}
                            r="2"
                            className={isLight ? 'fill-teal-600 stroke-white stroke-1' : 'fill-teal-400 stroke-slate-900 stroke-1'}
                          />
                        );
                      })}
                    </svg>

                    {/* Timeline Axis Markers */}
                    <div className={`flex justify-between items-center text-[9px] font-mono pt-1 border-t ${isLight ? 'text-slate-500 border-slate-200' : 'text-slate-400 border-slate-700/40'}`}>
                      <span>{isEn ? '0h (Inj)' : '0ч (Укол)'}</span>
                      {selectedInsulin.durationHours <= 8 ? (
                        <>
                          <span>{isEn ? '2h' : '2ч'}</span>
                          <span>{isEn ? '4h' : '4ч'}</span>
                          <span>{selectedInsulin.durationHours}{isEn ? 'h' : 'ч'}</span>
                        </>
                      ) : (
                        <>
                          <span>{isEn ? '12h' : '12ч'}</span>
                          <span>{isEn ? '24h' : '24ч'}</span>
                          <span>{selectedInsulin.durationHours}{isEn ? 'h' : 'ч'}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Timing & Injection Instructions */}
                <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#0e1b26] border-slate-800'} space-y-3`}>
                  <h4 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-teal-700' : 'text-teal-400'} flex items-center gap-1.5`}>
                    <Clock className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Injection Timing & Guidelines' : 'Правила и время инъекции'}</span>
                  </h4>

                  <div className={`space-y-2 text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    <div className="flex items-start gap-2">
                      <span className={`font-bold shrink-0 ${isLight ? 'text-slate-900' : 'text-white'}`}>{isEn ? 'Meal timing:' : 'Относительно еды:'}</span>
                      <span>{isEn && selectedInsulin.timingDescriptionEn ? selectedInsulin.timingDescriptionEn : selectedInsulin.timingDescriptionRu}</span>
                    </div>

                    <div className="flex items-start gap-2">
                      <span className={`font-bold shrink-0 ${isLight ? 'text-slate-900' : 'text-white'}`}>{isEn ? 'Appearance:' : 'Внешний вид:'}</span>
                      <span>
                        {selectedInsulin.appearance === 'clear' 
                          ? (isEn ? '💧 Clear colorless solution (does not require mixing)' : '💧 Прозрачный бесцветный раствор (не требует взбалтывания)')
                          : (isEn ? '🥛 Cloudy white suspension' : '🥛 Мутная белая суспензия')}
                      </span>
                    </div>

                    {selectedInsulin.requiresSuspension && (
                      <div className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                        isLight ? 'bg-amber-100/70 border-amber-300 text-amber-950 font-medium' : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      }`}>
                        <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${isLight ? 'text-amber-700' : 'text-amber-500'}`} />
                        <span>
                          <strong>{isEn ? 'Required:' : 'Обязательно:'}</strong> {isEn 
                            ? 'gently roll and invert the pen 10–20 times before every injection until uniform! Do not shake vigorously.'
                            : 'перед каждой инъекцией плавно покачать шприц-ручку вверх-вниз 10–20 раз до однородного состояния суспензии! Не встряхивать резко.'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Storage Rules */}
                <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#0e1b26] border-slate-800'} space-y-2`}>
                  <h4 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-teal-700' : 'text-teal-400'} flex items-center gap-1.5`}>
                    <Thermometer className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Storage Guidelines' : 'Правила хранения'}</span>
                  </h4>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    {isEn && selectedInsulin.storageRulesEn ? selectedInsulin.storageRulesEn : selectedInsulin.storageRulesRu}
                  </p>
                </div>

                {/* Clinical Notes & Features */}
                <div className={`p-4 rounded-2xl border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#0e1b26] border-slate-800'} space-y-2`}>
                  <h4 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-teal-700' : 'text-teal-400'} flex items-center gap-1.5`}>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Clinical Notes & Features' : 'Клинические особенности'}</span>
                  </h4>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                    {isEn && selectedInsulin.clinicalNotesEn ? selectedInsulin.clinicalNotesEn : selectedInsulin.clinicalNotesRu}
                  </p>
                </div>

                {/* Action Buttons to select into profile */}
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  {selectedInsulin.role === 'bolus' && onSelectBolusInsulin && (
                    <button
                      type="button"
                      id="btn-apply-as-bolus"
                      onClick={(e) => handleSelectAsBolus(selectedInsulin, e)}
                      className="flex-1 min-w-[200px] py-3 px-4 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-teal-500/20 transition cursor-pointer active:scale-98"
                    >
                      {selectedAsBolusSuccess ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>{isEn ? 'Selected as bolus!' : 'Выбран как болюсный!'}</span>
                        </>
                      ) : (
                        <>
                          <Syringe className="w-4 h-4" />
                          <span>{isEn ? 'Select as my bolus insulin' : 'Выбрать как мой болюсный инсулин'}</span>
                        </>
                      )}
                    </button>
                  )}

                  {selectedInsulin.role === 'basal' && onSelectBasalInsulin && (
                    <button
                      type="button"
                      id="btn-apply-as-basal"
                      onClick={(e) => handleSelectAsBasal(selectedInsulin, e)}
                      className="flex-1 min-w-[200px] py-3 px-4 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 transition cursor-pointer active:scale-98"
                    >
                      {selectedAsBasalSuccess ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>{isEn ? 'Selected as basal!' : 'Выбран как базальный!'}</span>
                        </>
                      ) : (
                        <>
                          <Droplets className="w-4 h-4" />
                          <span>{isEn ? 'Select as my basal insulin' : 'Выбрать как мой базальный инсулин'}</span>
                        </>
                      )}
                    </button>
                  )}

                  {selectedInsulin.role === 'mix' && (
                    <div className="flex flex-wrap gap-2 w-full">
                      {onSelectBolusInsulin && (
                        <button
                          type="button"
                          onClick={(e) => handleSelectAsBolus(selectedInsulin, e)}
                          className="flex-1 py-3 px-4 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs transition cursor-pointer"
                        >
                          {selectedAsBolusSuccess ? (isEn ? 'Selected!' : 'Выбран!') : (isEn ? 'Select as primary insulin' : 'Выбрать как основной инсулин')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

