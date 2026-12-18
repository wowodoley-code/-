import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  BookOpen,
  Plus,
  Check,
  Info,
  Apple,
  Download,
  Upload,
  Utensils,
  Zap,
  Coffee,
  Sun,
  Milk,
  Fish,
  Egg,
  Cake,
  Carrot,
  Croissant,
  Wheat,
  CookingPot,
  RotateCcw,
  CopyX,
  CheckCheck,
} from 'lucide-react';
import { FoodReferenceItem, FoodState, PortionCalculationResult, XeStandard } from '../types/nutrition.types';
import { NutritionDatabaseService } from '../services/nutritionDatabaseService';
import { NutritionCalculationService } from '../services/nutritionCalculationService';
import { OFFICIAL_FOOD_CATEGORIES } from '../constants/foodCategories';
import { useTranslation } from '../../../i18n/LanguageContext';
import {
  getLocalizedFoodName,
  getLocalizedUnitLabel,
  getLocalizedCategoryName,
  getLocalizedStateLabel,
  getLocalizedClinicalNote,
} from '../utils/foodTranslator';

interface MasterFoodDatabaseViewProps {
  onAddFoodItem?: (item: {
    name: string;
    weightGrams: number;
    carbs: number;
    calories: number;
    protein: number;
    fat: number;
    xe: number;
    clinicalNote?: string;
  }) => void;
  onClose?: () => void;
  isEmbedded?: boolean;
}

export const MasterFoodDatabaseView: React.FC<MasterFoodDatabaseViewProps> = ({
  onAddFoodItem,
  onClose,
  isEmbedded = false,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';

  // Navigation & filtering state
  const [mobileTab, setMobileTab] = useState<'catalog' | 'calculator'>('catalog');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [stateFilter, setStateFilter] = useState<'ALL' | FoodState>('ALL');
  const [xeStandard, setXeStandard] = useState<XeStandard>(() => NutritionDatabaseService.getXeStandard());

  // Selected item & portion calculation state
  const [selectedItem, setSelectedItem] = useState<FoodReferenceItem | null>(null);
  const [portionWeight, setPortionWeight] = useState<number>(100);
  const [portionCount, setPortionCount] = useState<number>(1);
  const [useCountMode, setUseCountMode] = useState<boolean>(false);
  const [addedSuccess, setAddedSuccess] = useState<boolean>(false);

  // Custom foods & recipes local reload counter
  const [reloadTrigger, setReloadTrigger] = useState<number>(0);
  const [dedupToast, setDedupToast] = useState<string | null>(null);

  const duplicateCount = useMemo(() => {
    return NutritionDatabaseService.countDuplicates();
  }, [reloadTrigger]);

  const handleRemoveDuplicates = () => {
    const { removedCount } = NutritionDatabaseService.removeDuplicates();
    setReloadTrigger((prev) => prev + 1);
    if (removedCount > 0) {
      setDedupToast(isEn ? `Successfully removed ${removedCount} duplicates` : `Успешно удалено дубликатов: ${removedCount}`);
    } else {
      setDedupToast(isEn ? 'No duplicates found in database' : 'Дубликатов в базе не обнаружено');
    }
    setTimeout(() => setDedupToast(null), 3500);
  };

  useEffect(() => {
    const handleUpdate = () => setReloadTrigger((prev) => prev + 1);
    window.addEventListener('diaba_custom_foods_updated', handleUpdate);
    return () => window.removeEventListener('diaba_custom_foods_updated', handleUpdate);
  }, []);

  // Sync XE standard
  const handleToggleXEStandard = (val: XeStandard) => {
    setXeStandard(val);
    NutritionDatabaseService.setXeStandard(val);
  };

  // Categories list
  const categories = useMemo(() => OFFICIAL_FOOD_CATEGORIES, []);

  // Filtered foods
  const filteredProducts = useMemo(() => {
    return NutritionDatabaseService.searchFoods({
      query: searchQuery,
      categoryId: selectedCategory === 'all' ? undefined : selectedCategory,
      state: stateFilter === 'ALL' ? undefined : stateFilter,
    });
  }, [searchQuery, selectedCategory, stateFilter, reloadTrigger]);

  // Set initial selected item if null
  useEffect(() => {
    if (!selectedItem && filteredProducts.length > 0) {
      setSelectedItem(filteredProducts[0]);
      setPortionWeight(filteredProducts[0].default_portion_g);
      setUseCountMode(!!filteredProducts[0].isCountable);
      setPortionCount(1);
    }
  }, [filteredProducts, selectedItem]);

  const handleSelectItem = (item: FoodReferenceItem) => {
    setSelectedItem(item);
    setPortionWeight(item.default_portion_g);
    setUseCountMode(!!item.isCountable);
    setPortionCount(1);
    setAddedSuccess(false);
    setMobileTab('calculator');
  };

  // Calculated nutrition for currently selected item
  const currentCalculation = useMemo<PortionCalculationResult | null>(() => {
    if (!selectedItem) return null;
    const effectiveWeight = useCountMode && selectedItem.isCountable
      ? selectedItem.default_portion_g * portionCount
      : portionWeight;
    return NutritionCalculationService.calculatePortion(selectedItem, effectiveWeight, xeStandard, portionCount);
  }, [selectedItem, portionWeight, portionCount, useCountMode, xeStandard]);

  // Add to Diary / Meal handler
  const handleAddToMeal = () => {
    if (!selectedItem || !currentCalculation || !onAddFoodItem) return;

    const effectiveWeight = useCountMode && selectedItem.isCountable
      ? selectedItem.default_portion_g * portionCount
      : portionWeight;

    const localizedName = getLocalizedFoodName(selectedItem, isEn);
    const localizedUnit = getLocalizedUnitLabel(selectedItem.unitLabel, isEn);

    const label = useCountMode && selectedItem.isCountable
      ? `${localizedName} (${portionCount} ${localizedUnit}, ${effectiveWeight}${isEn ? 'g' : 'г'})`
      : `${localizedName} (${effectiveWeight}${isEn ? 'g' : 'г'})`;

    onAddFoodItem({
      name: label,
      weightGrams: effectiveWeight,
      carbs: currentCalculation.carbs,
      calories: currentCalculation.calories,
      protein: currentCalculation.protein,
      fat: currentCalculation.fat,
      xe: currentCalculation.xe,
      clinicalNote: selectedItem.clinicalNote ? getLocalizedClinicalNote(selectedItem.clinicalNote, isEn) : undefined,
    });

    setAddedSuccess(true);
    setTimeout(() => {
      setAddedSuccess(false);
    }, 2000);
  };

  // Category Icon Resolver
  const getCategoryIcon = (iconName: string) => {
    switch (iconName) {
      case 'Croissant':
        return <Croissant className="w-4 h-4" />;
      case 'Wheat':
        return <Wheat className="w-4 h-4" />;
      case 'Utensils':
        return <Utensils className="w-4 h-4" />;
      case 'Carrot':
        return <Carrot className="w-4 h-4" />;
      case 'Apple':
        return <Apple className="w-4 h-4" />;
      case 'Sun':
        return <Sun className="w-4 h-4" />;
      case 'Milk':
        return <Milk className="w-4 h-4" />;
      case 'Fish':
        return <Fish className="w-4 h-4" />;
      case 'Egg':
        return <Egg className="w-4 h-4" />;
      case 'Cake':
        return <Cake className="w-4 h-4" />;
      case 'Coffee':
        return <Coffee className="w-4 h-4" />;
      case 'CookingPot':
        return <CookingPot className="w-4 h-4" />;
      case 'Zap':
        return <Zap className="w-4 h-4 text-amber-500" />;
      default:
        return <BookOpen className="w-4 h-4" />;
    }
  };

  // Export JSON backup
  const handleExportData = () => {
    const jsonStr = NutritionDatabaseService.exportDatabaseJSON();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diabaai_food_database_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Import JSON backup
  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const result = NutritionDatabaseService.importDatabaseJSON(content);
        alert(isEn ? `Successfully imported: ${result.importedFoods} products, ${result.importedRecipes} recipes!` : `Успешно импортировано: ${result.importedFoods} продуктов, ${result.importedRecipes} рецептов!`);
        setReloadTrigger((prev) => prev + 1);
      } catch (err: any) {
        alert((isEn ? 'Import error: ' : 'Ошибка импорта: ') + (err.message || (isEn ? 'Invalid file' : 'Неверный файл')));
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-2xl overflow-hidden">
      {/* Header bar */}
      <div className="p-4 sm:p-6 bg-white dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-teal-500/10 dark:bg-teal-400/10 flex items-center justify-center text-teal-600 dark:text-teal-400 font-bold">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                {isEn ? 'Bread Unit (BU) & Food Database' : 'Справочник ХЕ и База Продуктов'}
                <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">
                  {filteredProducts.length} {isEn ? 'products' : 'продуктов'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Accurate calculation of carbs, Bread Units (BU), and calories based on clinical diabetology standards'
                  : 'Точный расчёт углеводов, ХЕ и калорийности по стандарту РАЭ / НМИЦ эндокринологии'}
              </p>
            </div>
          </div>
        </div>

        {/* XE Standard Toggle & Controls */}
        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center bg-slate-100 dark:bg-slate-700/60 p-1 rounded-xl border border-slate-200 dark:border-slate-600">
            <span className="text-xs text-slate-500 dark:text-slate-400 px-2 font-medium">
              {isEn ? '1 BU Standard:' : 'Стандарт 1 ХЕ:'}
            </span>
            <button
              type="button"
              onClick={() => handleToggleXEStandard(12)}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                xeStandard === 12
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isEn ? '12g carbs (RU/EU)' : '12 г угл. (РФ)'}
            </button>
            <button
              type="button"
              onClick={() => handleToggleXEStandard(10)}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                xeStandard === 10
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isEn ? '10g carbs (Intl)' : '10 г угл. (Intl)'}
            </button>
          </div>

          {/* Remove duplicates button */}
          <button
            type="button"
            onClick={handleRemoveDuplicates}
            title={duplicateCount > 0 ? (isEn ? `Duplicates found: ${duplicateCount}. Click to remove` : `Обнаружено дубликатов: ${duplicateCount}. Нажмите для удаления`) : (isEn ? 'Check and remove duplicate products' : 'Проверить и удалить дубликаты продуктов')}
            className={`px-2.5 py-1.5 rounded-xl transition-all border flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
              duplicateCount > 0
                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700'
            }`}
          >
            <CopyX className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="hidden sm:inline">{isEn ? 'Remove Duplicates' : 'Удалить дубли'}</span>
            {duplicateCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-500 text-slate-950">
                {duplicateCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportData}
            title={isEn ? 'Export food database (JSON)' : 'Экспорт базы продуктов'}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-all border border-slate-200 dark:border-slate-700"
          >
            <Download className="w-4 h-4" />
          </button>

          <label
            title={isEn ? 'Import food database (JSON)' : 'Импорт базы продуктов'}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-all border border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
          </label>
        </div>
      </div>

      {dedupToast && (
        <div className="fixed sm:absolute top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 border border-emerald-500/50 text-white font-bold text-xs shadow-2xl flex items-center gap-2 animate-fadeIn">
          <CheckCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{dedupToast}</span>
        </div>
      )}

      {/* Mobile View Switcher (Tabs for small screens) */}
      <div className="lg:hidden flex items-center border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1.5 gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab('catalog')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${
            mobileTab === 'catalog'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>{isEn ? 'Catalog' : 'Каталог'} ({filteredProducts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('calculator')}
          className={`flex-1 py-2 text-xs font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${
            mobileTab === 'calculator'
              ? 'bg-teal-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Utensils className="w-3.5 h-3.5" />
          <span className="truncate max-w-[140px]">
            {selectedItem ? getLocalizedFoodName(selectedItem, isEn) : (isEn ? 'Portion & BU' : 'Порция и ХЕ')}
          </span>
        </button>
      </div>

      {/* Main Content Layout: Catalog vs Details */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">
        {/* Left Column: Search, Categories & Products List */}
        <div className={`${mobileTab === 'catalog' ? 'flex' : 'hidden lg:flex'} flex-1 flex-col border-r border-slate-200 dark:border-slate-700/60 overflow-hidden bg-white dark:bg-slate-800/40`}>
          {/* Search bar & quick filters */}
          <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-slate-700/60 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isEn ? 'Search food (apple, bread, pasta, barcode)...' : 'Поиск продукта (гречка, яблоко, хлеб, борщ, штрихкод)...'}
                className="w-full pl-9 pr-8 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500 text-slate-900 dark:text-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* State filter: All / Raw / Cooked */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              <span className="text-slate-400 shrink-0 font-medium">{isEn ? 'State:' : 'Состояние:'}</span>
              <button
                type="button"
                onClick={() => setStateFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                  stateFilter === 'ALL'
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {isEn ? 'All' : 'Все'}
              </button>
              <button
                type="button"
                onClick={() => setStateFilter('RAW')}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                  stateFilter === 'RAW'
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {isEn ? 'Raw / Dry' : 'Сухой / Сырой'}
              </button>
              <button
                type="button"
                onClick={() => setStateFilter('COOKED')}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                  stateFilter === 'COOKED'
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {isEn ? 'Cooked / Ready' : 'Варёный / Готовый'}
              </button>
            </div>

            {/* Category pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all flex items-center gap-1.5 ${
                  selectedCategory === 'all'
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                {isEn ? 'All categories' : 'Все категории'}
              </button>

              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all flex items-center gap-1.5 ${
                    selectedCategory === cat.id
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                  }`}
                >
                  {getCategoryIcon(cat.iconName)}
                  {isEn ? cat.nameEn : cat.nameRu}
                </button>
              ))}
            </div>
          </div>

          {/* Product Items List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {duplicateCount > 0 && (
              <div className="m-3 p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-500 shrink-0">
                    <CopyX className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold">{isEn ? `Duplicates found: ${duplicateCount}` : `Обнаружено дубликатов: ${duplicateCount}`}</div>
                    <div className="text-[11px] opacity-80">{isEn ? 'Duplicate entries in reference database' : 'Повторяющиеся записи в справочнике'}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveDuplicates}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition cursor-pointer shadow-xs active:scale-95 shrink-0"
                >
                  {isEn ? 'Remove duplicates' : 'Удалить дубли'}
                </button>
              </div>
            )}

            {filteredProducts.length === 0 ? (
              <div className="p-8 text-center text-slate-400">
                <Utensils className="w-10 h-10 mx-auto mb-2 opacity-30" />
                <p className="text-sm font-medium">{isEn ? 'No products found' : 'Продукты не найдены'}</p>
                <p className="text-xs mt-1">{isEn ? 'Try changing your search query or category filter' : 'Попробуйте изменить поисковый запрос или категорию'}</p>
              </div>
            ) : (
              filteredProducts.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                const xe100g = xeStandard === 10 ? (item.xe_per_100g_10g_std || parseFloat((item.carbs_per_100g / 10).toFixed(2))) : item.xe_per_100g;
                const gramsPer1Xe = xeStandard === 10 ? (item.grams_per_xe_10g_std || (item.carbs_per_100g > 0 ? parseFloat(((10 * 100) / item.carbs_per_100g).toFixed(1)) : 0)) : item.grams_per_xe;
                const itemName = getLocalizedFoodName(item, isEn);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectItem(item)}
                    className={`w-full text-left p-3 sm:p-3.5 transition-all flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-teal-50 dark:bg-teal-950/40 border-l-4 border-teal-500'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {itemName}
                        </span>
                        {item.brand && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium">
                            {item.brand}
                          </span>
                        )}
                        {item.state === 'RAW' && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 font-medium">
                            {getLocalizedStateLabel('RAW', isEn)}
                          </span>
                        )}
                        {item.state === 'COOKED' && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 font-medium">
                            {getLocalizedStateLabel('COOKED', isEn)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1">
                        <span>{isEn ? 'Carbs:' : 'Углев:'} <strong className="text-slate-700 dark:text-slate-200">{item.carbs_per_100g} {isEn ? 'g' : 'г'}</strong> /{isEn ? '100g' : '100г'}</span>
                        <span>•</span>
                        <span>{isEn ? 'Kcal:' : 'Ккал:'} <strong className="text-slate-700 dark:text-slate-200">{item.kcal_per_100g}</strong></span>
                        {item.gi && (
                          <>
                            <span>•</span>
                            <span className={`${item.gi > 60 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                              {isEn ? 'GI' : 'ГИ'} {item.gi}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-teal-600 dark:text-teal-400">
                        {xe100g} {isEn ? 'BU' : 'ХЕ'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        1 {isEn ? 'BU' : 'ХЕ'} ≈ {gramsPer1Xe}{isEn ? 'g' : 'г'}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Active Item Portion Calculator & Insights */}
        <div className={`${mobileTab === 'calculator' ? 'flex' : 'hidden lg:flex'} w-full lg:w-96 flex-col bg-slate-50 dark:bg-slate-900 p-3.5 sm:p-5 overflow-y-auto space-y-4`}>
          {/* Mobile Back to Catalog Button */}
          <div className="lg:hidden pb-1 border-b border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMobileTab('catalog')}
              className="flex items-center gap-1.5 text-xs font-bold text-teal-600 dark:text-teal-400 py-1.5 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs"
            >
              <span>← {isEn ? 'Back to product list' : 'К списку продуктов'}</span>
            </button>
          </div>

          {selectedItem && currentCalculation ? (
            <>
              {/* Card: Selected product header */}
              <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-wider">
                      {getLocalizedCategoryName(selectedItem.categoryId, selectedItem.category, isEn)}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                      {getLocalizedFoodName(selectedItem, isEn)}
                    </h3>
                    {selectedItem.brand && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{isEn ? 'Brand:' : 'Бренд:'} {selectedItem.brand}</p>
                    )}
                  </div>

                  <div className="px-2.5 py-1 rounded-xl bg-teal-100 dark:bg-teal-900/40 text-teal-800 dark:text-teal-300 font-bold text-xs">
                    {selectedItem.gi ? `${isEn ? 'GI' : 'ГИ'}: ${selectedItem.gi}` : `${isEn ? 'GI' : 'ГИ'}: ~50`}
                  </div>
                </div>

                {/* Per 100g benchmark strip */}
                <div className="grid grid-cols-4 gap-1.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 text-center">
                  <div>
                    <div className="text-[10px] text-slate-400">{isEn ? 'Carbs' : 'Углеводы'}</div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">{selectedItem.carbs_per_100g} {isEn ? 'g' : 'г'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{isEn ? 'Calories' : 'Калории'}</div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">{selectedItem.kcal_per_100g}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{isEn ? 'Protein' : 'Белки'}</div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">{selectedItem.protein_per_100g} {isEn ? 'g' : 'г'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{isEn ? 'Fat' : 'Жиры'}</div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">{selectedItem.fat_per_100g} {isEn ? 'g' : 'г'}</div>
                  </div>
                </div>

                {/* 1 BU reference info */}
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 bg-teal-50/70 dark:bg-teal-950/30 p-2.5 rounded-xl border border-teal-100 dark:border-teal-900/40">
                  <span className="font-medium">1 {isEn ? 'BU' : 'ХЕ'} ({xeStandard}{isEn ? 'g carbs' : 'г угл'}) =</span>
                  <span className="font-bold text-teal-700 dark:text-teal-300">
                    {xeStandard === 10 ? selectedItem.grams_per_xe_10g_std || parseFloat(((10 * 100) / (selectedItem.carbs_per_100g || 1)).toFixed(1)) : selectedItem.grams_per_xe} {isEn ? 'g of product' : 'г продукта'}
                  </span>
                </div>
              </div>

              {/* Card: Interactive Portion Slider & Unit Switcher */}
              <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {isEn ? 'Portion Size' : 'Размер порции'}
                  </label>
                  {selectedItem.isCountable && (
                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-700 p-0.5 rounded-lg text-xs">
                      <button
                        type="button"
                        onClick={() => setUseCountMode(false)}
                        className={`px-2 py-0.5 rounded-md font-medium ${!useCountMode ? 'bg-white dark:bg-slate-800 text-teal-600 font-bold shadow-xs' : 'text-slate-500'}`}
                      >
                        {isEn ? 'Grams' : 'Граммы'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setUseCountMode(true)}
                        className={`px-2 py-0.5 rounded-md font-medium ${useCountMode ? 'bg-white dark:bg-slate-800 text-teal-600 font-bold shadow-xs' : 'text-slate-500'}`}
                      >
                        {getLocalizedUnitLabel(selectedItem.unitLabel, isEn)}
                      </button>
                    </div>
                  )}
                </div>

                {useCountMode && selectedItem.isCountable ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPortionCount(Math.max(1, portionCount - 1))}
                        className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                      >
                        -
                      </button>
                      <span className="text-lg font-bold text-slate-900 dark:text-white px-2">
                        {portionCount} {getLocalizedUnitLabel(selectedItem.unitLabel, isEn)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPortionCount(portionCount + 1)}
                        className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200"
                      >
                        +
                      </button>
                    </div>
                    <span className="text-xs text-slate-400">
                      ≈ {selectedItem.default_portion_g * portionCount} {isEn ? 'g' : 'г'}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <input
                        type="number"
                        min="1"
                        max="2000"
                        value={portionWeight}
                        onChange={(e) => setPortionWeight(Math.max(1, parseInt(e.target.value, 10) || 0))}
                        className="w-24 px-3 py-1.5 text-base font-bold rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-center focus:ring-2 focus:ring-teal-500 focus:outline-none"
                      />
                      <span className="text-sm font-semibold text-slate-500">{isEn ? 'grams' : 'грамм'}</span>
                    </div>

                    <input
                      type="range"
                      min="10"
                      max="500"
                      step="5"
                      value={portionWeight}
                      onChange={(e) => setPortionWeight(parseInt(e.target.value, 10))}
                      className="w-full accent-teal-600 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                    />

                    <div className="flex justify-between text-[11px] text-slate-400">
                      <button type="button" onClick={() => setPortionWeight(50)} className="hover:text-teal-600">50{isEn ? 'g' : 'г'}</button>
                      <button type="button" onClick={() => setPortionWeight(100)} className="hover:text-teal-600">100{isEn ? 'g' : 'г'}</button>
                      <button type="button" onClick={() => setPortionWeight(150)} className="hover:text-teal-600">150{isEn ? 'g' : 'г'}</button>
                      <button type="button" onClick={() => setPortionWeight(200)} className="hover:text-teal-600">200{isEn ? 'g' : 'г'}</button>
                      <button type="button" onClick={() => setPortionWeight(250)} className="hover:text-teal-600">250{isEn ? 'g' : 'г'}</button>
                    </div>
                  </div>
                )}

                {/* Calculation Results Highlight Card */}
                <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{isEn ? 'Bread Units:' : 'Хлебные единицы:'}</span>
                    <span className="text-xl font-extrabold text-teal-600 dark:text-teal-400">
                      {currentCalculation.xe.toFixed(1)} {isEn ? 'BU' : 'ХЕ'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>{isEn ? 'Carbs in portion:' : 'Углеводы в порции:'}</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {currentCalculation.carbs.toFixed(1)} {isEn ? 'g' : 'г'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span>{isEn ? 'Calories:' : 'Калорийность:'}</span>
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      {currentCalculation.calories} {isEn ? 'kcal' : 'ккал'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-teal-200/60 dark:border-teal-800/60">
                    <span>{isEn ? 'Protein / Fat / Fiber:' : 'Б / Ж / Клетчатка:'}</span>
                    <span>
                      {currentCalculation.protein.toFixed(1)}{isEn ? 'g' : 'г'} / {currentCalculation.fat.toFixed(1)}{isEn ? 'g' : 'г'} / {(currentCalculation.fiber || 0).toFixed(1)}{isEn ? 'g' : 'г'}
                    </span>
                  </div>
                </div>

                {/* Clinical note */}
                {selectedItem.clinicalNote && (
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <span>{getLocalizedClinicalNote(selectedItem.clinicalNote, isEn)}</span>
                  </div>
                )}

                {/* Add to meal button */}
                {onAddFoodItem && (
                  <button
                    type="button"
                    onClick={handleAddToMeal}
                    className={`w-full py-2.5 rounded-xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 ${
                      addedSuccess
                        ? 'bg-emerald-600 text-white'
                        : 'bg-teal-600 hover:bg-teal-700 text-white'
                    }`}
                  >
                    {addedSuccess ? (
                      <>
                        <Check className="w-4 h-4" /> {isEn ? 'Added to diary!' : 'Добавлено в дневник!'}
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" /> {isEn ? 'Add to meal' : 'Добавить в прием пищи'}
                      </>
                    )}
                  </button>
                )}

                {/* Section 38 Clinical / Reference Disclaimer */}
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{isEn ? 'Important:' : 'Важно:'}</span>{' '}
                  {isEn
                    ? 'BU and calorie values in the database are clinical estimates. Exact product composition may vary. For maximum accuracy, refer to the nutrition label on the product packaging or your saved manufacturer data.'
                    : 'значения ХЕ и калорийности в справочнике являются ориентировочными. Состав конкретного продукта может отличаться. Для максимально точного расчёта используйте данные с упаковки продукта или сохранённые данные конкретного производителя.'}
                </div>
              </div>
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
              <BookOpen className="w-12 h-12 mb-3 opacity-20" />
              <p className="text-sm font-medium">{isEn ? 'Select a product from the list on the left' : 'Выберите продукт из списка слева'}</p>
              <p className="text-xs mt-1">{isEn ? 'Interactive BU calculator and clinical guidelines will appear here' : 'Здесь отобразится точный калькулятор ХЕ и рекомендации'}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
