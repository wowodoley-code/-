import React, { useState, useMemo } from 'react';
import { FoodLog, FoodItem, UserProfile } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  Utensils, 
  Plus, 
  Trash2, 
  Search, 
  Flame, 
  Check, 
  Calendar, 
  Clock, 
  Info,
  Layers,
  Sparkles
} from 'lucide-react';
import { searchFoodInDatabase, getAllFoodItems } from '../../data/foodReferenceDatabase';

interface Type2FoodViewProps {
  foodLogs: FoodLog[];
  onAddFood: (food: Omit<FoodLog, 'id'>) => void;
  onDeleteFood?: (id: string) => void;
  profile: UserProfile;
  isLight?: boolean;
}

interface SelectedMealProduct {
  name: string;
  weightGrams: number;
  carbsPer100g: number;
  kcalPer100g: number;
  proteinPer100g?: number;
  fatPer100g?: number;
  carbs: number;
  xe: number;
  calories: number;
}

export const Type2FoodView: React.FC<Type2FoodViewProps> = ({
  foodLogs,
  onAddFood,
  onDeleteFood,
  profile,
  isLight = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [mealType, setMealType] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack'>('breakfast');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeStr, setTimeStr] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });

  // Food search & item builder
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProducts, setSelectedProducts] = useState<SelectedMealProduct[]>([]);
  const [customName, setCustomName] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customKcal, setCustomKcal] = useState('');
  const [customWeight, setCustomWeight] = useState('100');
  const [showManualAdd, setShowManualAdd] = useState(false);

  // Search results
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return searchFoodInDatabase(searchQuery.trim()).slice(0, 8);
  }, [searchQuery]);

  // Add item from database
  const handleAddProductFromDb = (item: any) => {
    const weight = 100;
    const carbs100 = item.carbs || item.carbs_per_100g || 0;
    const kcal100 = item.calories || item.kcal_per_100g || 0;

    const carbs = parseFloat(((carbs100 * weight) / 100).toFixed(1));
    const xe = parseFloat((carbs / 12).toFixed(1));
    const calories = Math.round((kcal100 * weight) / 100);

    setSelectedProducts((prev) => [
      ...prev,
      {
        name: item.name,
        weightGrams: weight,
        carbsPer100g: carbs100,
        kcalPer100g: kcal100,
        proteinPer100g: item.proteins || 0,
        fatPer100g: item.fats || 0,
        carbs,
        xe,
        calories,
      }
    ]);
    setSearchQuery('');
  };

  // Add custom manual product
  const handleAddCustomProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    const weight = parseFloat(customWeight.replace(',', '.')) || 100;
    const carbs100 = parseFloat(customCarbs.replace(',', '.')) || 0;
    const kcal100 = parseFloat(customKcal.replace(',', '.')) || 0;

    const carbs = parseFloat(((carbs100 * weight) / 100).toFixed(1));
    const xe = parseFloat((carbs / 12).toFixed(1));
    const calories = Math.round((kcal100 * weight) / 100);

    setSelectedProducts((prev) => [
      ...prev,
      {
        name: customName.trim(),
        weightGrams: weight,
        carbsPer100g: carbs100,
        kcalPer100g: kcal100,
        carbs,
        xe,
        calories,
      }
    ]);

    setCustomName('');
    setCustomCarbs('');
    setCustomKcal('');
    setCustomWeight('100');
    setShowManualAdd(false);
  };

  // Change weight of an existing product in meal
  const handleUpdateWeight = (index: number, newWeight: number) => {
    setSelectedProducts((prev) => {
      const next = [...prev];
      const item = next[index];
      if (!item) return prev;
      const w = Math.max(1, newWeight);
      const carbs = parseFloat(((item.carbsPer100g * w) / 100).toFixed(1));
      const xe = parseFloat((carbs / 12).toFixed(1));
      const calories = Math.round((item.kcalPer100g * w) / 100);

      next[index] = {
        ...item,
        weightGrams: w,
        carbs,
        xe,
        calories,
      };
      return next;
    });
  };

  const handleRemoveProduct = (index: number) => {
    setSelectedProducts((prev) => prev.filter((_, i) => i !== index));
  };

  // Totals for current meal
  const mealTotals = useMemo(() => {
    const totalWeight = selectedProducts.reduce((acc, p) => acc + p.weightGrams, 0);
    const totalCarbs = parseFloat(selectedProducts.reduce((acc, p) => acc + p.carbs, 0).toFixed(1));
    const totalXE = parseFloat((totalCarbs / 12).toFixed(1));
    const totalKcal = selectedProducts.reduce((acc, p) => acc + p.calories, 0);

    return {
      totalWeight,
      totalCarbs,
      totalXE,
      totalKcal,
    };
  }, [selectedProducts]);

  // Save full meal to Diary
  const handleSaveMeal = () => {
    if (selectedProducts.length === 0) return;

    const mealTypeLabelsRu = {
      breakfast: 'Завтрак',
      lunch: 'Обед',
      dinner: 'Ужин',
      snack: 'Перекус',
    };

    const mealName = `${mealTypeLabelsRu[mealType]}: ${selectedProducts.map((p) => p.name).join(', ')}`;
    const timestamp = new Date(`${dateStr}T${timeStr}:00`).toISOString();

    const items: FoodItem[] = selectedProducts.map((p) => ({
      name: p.name,
      weightGrams: p.weightGrams,
      carbs: p.carbs,
      carbsGrams: p.carbs,
      breadUnits: p.xe,
      xe: p.xe,
      calories: p.calories,
      carbsPer100g: p.carbsPer100g,
      caloriesPer100g: p.kcalPer100g,
    }));

    onAddFood({
      timestamp,
      foodName: mealName,
      items,
      carbsGrams: mealTotals.totalCarbs,
      breadUnits: mealTotals.totalXE,
      totalXE: mealTotals.totalXE,
      totalCarbs: mealTotals.totalCarbs,
      calories: mealTotals.totalKcal,
      totalCalories: mealTotals.totalKcal,
      mealType,
      calculatedInsulinDose: 0,
      insulinDose: 0,
    });

    setSelectedProducts([]);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-transparent border border-emerald-500/20 space-y-1">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
            <Utensils className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white">
            {isRu ? 'Питание и Хлебные единицы (ХЕ)' : 'Nutrition & Bread Units (XE)'}
          </h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {isRu
            ? '1 ХЕ = 12 г углеводов. Расчет углеводов и калорийности позволяет мягко контролировать гликемическую нагрузку.'
            : '1 XE = 12g carbohydrates. Calculate carbs and calories to stabilize post-meal glucose.'}
        </p>
      </div>

      {/* Meal Builder Card */}
      <div className="p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0c141d] shadow-xl space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 text-xs font-bold">
            {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((t) => {
              const labels = {
                breakfast: isRu ? 'Завтрак' : 'Breakfast',
                lunch: isRu ? 'Обед' : 'Lunch',
                dinner: isRu ? 'Ужин' : 'Dinner',
                snack: isRu ? 'Перекус' : 'Snack',
              };
              return (
                <button
                  type="button"
                  key={t}
                  onClick={() => setMealType(t)}
                  className={`px-3 py-1.5 rounded-xl transition cursor-pointer ${
                    mealType === t
                      ? 'bg-emerald-500 text-slate-950 font-black shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {labels[t]}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium"
            />
            <input
              type="time"
              value={timeStr}
              onChange={(e) => setTimeStr(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-medium"
            />
          </div>
        </div>

        {/* Product Search Input */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isRu ? 'Поиск продукта (гречка, яблоко, хлеб, творог...)' : 'Search food...'}
              className="w-full pl-11 pr-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:border-emerald-500 transition"
            />
          </div>

          {/* Quick Search Results Dropdown */}
          {searchResults.length > 0 && (
            <div className="p-2 rounded-2xl bg-white dark:bg-[#091118] border border-slate-200 dark:border-slate-800 shadow-2xl space-y-1 max-h-56 overflow-y-auto">
              {searchResults.map((item, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => handleAddProductFromDb(item)}
                  className="w-full p-2.5 rounded-xl hover:bg-emerald-500/10 transition flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      {item.name}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {item.carbs || 0}г угл • {((item.carbs || 0) / 12).toFixed(1)} ХЕ • {item.calories || 0} ккал / 100г
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-black text-[11px]">
                    + Добавить
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between text-xs pt-1">
            <button
              type="button"
              onClick={() => setShowManualAdd(!showManualAdd)}
              className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isRu ? 'Ввести продукт вручную по этикетке' : 'Enter custom food with package info'}</span>
            </button>
          </div>
        </div>

        {/* Manual Custom Food Form */}
        {showManualAdd && (
          <form
            onSubmit={handleAddCustomProduct}
            className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-emerald-500/30 space-y-3 animate-fade-in"
          >
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              {isRu ? 'Данные с упаковки продукта' : 'Product Package Info'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {isRu ? 'Название продукта' : 'Food Name'}
                </label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={isRu ? 'Например: Хлеб цельнозерновой' : 'e.g. Whole grain bread'}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {isRu ? 'Углеводы / 100 г' : 'Carbs / 100g'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={customCarbs}
                  onChange={(e) => setCustomCarbs(e.target.value)}
                  placeholder="48.0"
                  required
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {isRu ? 'Ккал / 100 г' : 'Kcal / 100g'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={customKcal}
                  onChange={(e) => setCustomKcal(e.target.value)}
                  placeholder="240"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white font-semibold"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  {isRu ? 'Вес порции (г):' : 'Portion (g):'}
                </label>
                <input
                  type="number"
                  value={customWeight}
                  onChange={(e) => setCustomWeight(e.target.value)}
                  className="w-20 px-2 py-1 rounded-xl bg-white dark:bg-[#080d12] border border-slate-200 dark:border-slate-800 text-xs font-black text-center text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs hover:brightness-110 transition cursor-pointer"
              >
                {isRu ? '+ Добавить в тарелку' : '+ Add to Plate'}
              </button>
            </div>
          </form>
        )}

        {/* Plate / Current Meal Selected Items */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>{isRu ? 'Состав приема пищи' : 'Plate Items'}</span>
            <span className="text-[11px] normal-case text-slate-400">
              {selectedProducts.length} {isRu ? 'прод.' : 'items'}
            </span>
          </h4>

          {selectedProducts.length === 0 ? (
            <div className="p-6 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
              {isRu
                ? 'Тарелка пуста. Найдите продукт в поиске выше или добавьте вручную.'
                : 'Your plate is empty. Search products above or add manually.'}
            </div>
          ) : (
            <div className="space-y-2">
              {selectedProducts.map((p, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#091118] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      {p.name}
                    </span>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">{p.carbs} г угл</span>
                      <span>•</span>
                      <span className="text-teal-600 dark:text-teal-400 font-black">{p.xe} ХЕ</span>
                      <span>•</span>
                      <span>{p.calories} ккал</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        value={p.weightGrams}
                        onChange={(e) => handleUpdateWeight(idx, parseFloat(e.target.value) || 0)}
                        className="w-16 px-2 py-1 rounded-xl bg-white dark:bg-[#0c141d] border border-slate-300 dark:border-slate-700 text-xs font-black text-center text-slate-900 dark:text-white"
                      />
                      <span className="text-xs text-slate-500 font-bold">г</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveProduct(idx)}
                      className="p-1.5 text-slate-400 hover:text-rose-500 transition rounded-lg hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Meal Summary & Save Button */}
        {selectedProducts.length > 0 && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Углеводы</span>
                <div className="text-lg font-black text-slate-900 dark:text-white">{mealTotals.totalCarbs} г</div>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-teal-600 dark:text-teal-400">Хлебные ед.</span>
                <div className="text-lg font-black text-teal-600 dark:text-teal-400">{mealTotals.totalXE} ХЕ</div>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Калории</span>
                <div className="text-lg font-black text-slate-900 dark:text-white">{mealTotals.totalKcal} ккал</div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveMeal}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs hover:brightness-110 transition shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>{isRu ? 'Сохранить прием пищи' : 'Save Meal to Diary'}</span>
            </button>
          </div>
        )}
      </div>

      {/* History of Food Logs */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {isRu ? 'История питания' : 'Meal History'}
        </h3>

        {foodLogs.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
            {isRu ? 'Записей питания пока нет' : 'No food logs yet'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {foodLogs.map((log) => {
              const d = new Date(log.timestamp);
              const dateText = d.toLocaleDateString(isRu ? 'ru-RU' : 'en-US', {
                day: 'numeric',
                month: 'short',
              });
              const timeText = d.toLocaleTimeString(isRu ? 'ru-RU' : 'en-US', {
                hour: '2-digit',
                minute: '2-digit',
              });
              const xeVal = log.totalXE ?? log.breadUnits ?? ((log.carbsGrams || 0) / 12);
              const carbsVal = log.totalCarbs ?? log.carbsGrams ?? 0;
              const kcalVal = log.totalCalories ?? log.calories ?? 0;

              return (
                <div
                  key={log.id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 transition hover:border-emerald-500/30"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        {log.foodName || (isRu ? 'Прием пищи' : 'Meal')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{dateText}</span>
                      <span>•</span>
                      <span>{timeText}</span>
                      <span>•</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">{carbsVal.toFixed(1)} г угл</span>
                      <span>•</span>
                      <span className="text-teal-600 dark:text-teal-400 font-black">{xeVal.toFixed(1)} ХЕ</span>
                      <span>•</span>
                      <span>{kcalVal} ккал</span>
                    </div>
                  </div>

                  {onDeleteFood && (
                    <button
                      type="button"
                      onClick={() => onDeleteFood(log.id)}
                      className="p-2 text-slate-400 hover:text-rose-500 transition rounded-xl hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Info Reminder */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {isRu ? 'Правило расчета:' : 'Formula:'}{' '}
          </span>
          {isRu
            ? '1 ХЕ = 12 г углеводов. При наличии фабричной упаковки точные данные производителя имеют приоритет над справочными таблицами.'
            : '1 XE = 12g carbohydrates. Package nutrition labels take priority over generic reference tables.'}
        </div>
      </div>
    </div>
  );
};
