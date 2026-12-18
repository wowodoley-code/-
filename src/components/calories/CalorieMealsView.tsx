import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
  Plus,
  Sparkles,
  ChefHat,
  BookOpen,
  Utensils,
  ChevronRight,
  Info,
  Check,
  Flame,
  ArrowRight,
  Clock,
  Heart,
} from 'lucide-react';
import {
  REFERENCE_FOOD_DATABASE,
  FOOD_CATEGORIES,
  FoodReferenceItem,
} from '../../data/foodReferenceDatabase';
import { CalorieGoal, CalorieMealType } from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';

interface CalorieMealsViewProps {
  calorieGoal: CalorieGoal;
  onSelectFoodToAdd: (food: FoodReferenceItem, weightGrams: number, mealType: CalorieMealType) => void;
  onOpenSmartFridge: () => void;
  onOpenAIDietPlan: () => void;
  onOpenWhatToEat: () => void;
}

export const CalorieMealsView: React.FC<CalorieMealsViewProps> = ({
  calorieGoal,
  onSelectFoodToAdd,
  onOpenSmartFridge,
  onOpenAIDietPlan,
  onOpenWhatToEat,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedFood, setSelectedFood] = useState<FoodReferenceItem | null>(null);
  const [portionWeight, setPortionWeight] = useState<number>(100);
  const [targetMealType, setTargetMealType] = useState<CalorieMealType>('lunch');
  const [addedNotice, setAddedNotice] = useState(false);

  // Filtered food items
  const filteredFoods = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return REFERENCE_FOOD_DATABASE.filter((item) => {
      const matchCat = selectedCategory === 'all' || item.category === selectedCategory;
      if (!matchCat) return false;
      if (!q) return true;

      const matchName = item.name.toLowerCase().includes(q);
      const matchAliases = item.aliases?.some((a) => a.toLowerCase().includes(q));
      const matchCategory = item.category.toLowerCase().includes(q);
      return matchName || matchAliases || matchCategory;
    });
  }, [searchQuery, selectedCategory]);

  const handleSelectFood = (item: FoodReferenceItem) => {
    setSelectedFood(item);
    setPortionWeight(item.default_portion_g || 100);
    setAddedNotice(false);
  };

  // Calculated values for the selected item & portion
  const portionCarbs = selectedFood
    ? Number(((selectedFood.carbs_per_100g * portionWeight) / 100).toFixed(1))
    : 0;
  const portionKcal = selectedFood
    ? Math.round((selectedFood.kcal_per_100g * portionWeight) / 100)
    : 0;
  const portionProtein = selectedFood
    ? Number(((selectedFood.protein_per_100g * portionWeight) / 100).toFixed(1))
    : 0;
  const portionFat = selectedFood
    ? Number(((selectedFood.fat_per_100g * portionWeight) / 100).toFixed(1))
    : 0;

  const handleAddCurrentFood = () => {
    if (!selectedFood) return;
    onSelectFoodToAdd(selectedFood, portionWeight, targetMealType);
    setAddedNotice(true);
    setTimeout(() => setAddedNotice(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* AI Super Tools Header Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        {/* Tool 1: AI Diet Plan */}
        <button
          onClick={onOpenAIDietPlan}
          className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-indigo-50/50 dark:from-indigo-900 dark:to-indigo-950 text-slate-900 dark:text-white border border-indigo-200/90 dark:border-indigo-700/50 hover:border-indigo-400 dark:hover:border-indigo-500 shadow-sm hover:shadow-md dark:shadow-md text-left transition-all duration-200 group active:scale-[0.98] flex flex-col justify-between h-36 relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-400/10 dark:bg-indigo-500/10 rounded-full blur-xl pointer-events-none" />
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-bold bg-indigo-100 dark:bg-indigo-500/30 text-indigo-800 dark:text-indigo-200 px-2.5 py-0.5 rounded-full border border-indigo-200 dark:border-transparent">
              {isEn ? 'AI Diet Plan' : 'ИИ-Рацион'}
            </span>
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-200 transition">
              {isEn ? 'Create AI Diet Plan' : 'Создать рацион с ИИ'}
            </h4>
            <p className="text-xs text-slate-600 dark:text-indigo-300/80 line-clamp-1 mt-0.5">
              {isEn ? `3-7 day plan for ${calorieGoal.targetCalories} kcal goal` : `План на 3-7 дней под цель ${calorieGoal.targetCalories} ккал`}
            </p>
          </div>
        </button>

        {/* Tool 2: Smart Fridge */}
        <button
          onClick={onOpenSmartFridge}
          className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-emerald-50/50 dark:from-emerald-900 dark:to-emerald-950 text-slate-900 dark:text-white border border-emerald-200/90 dark:border-emerald-700/50 hover:border-emerald-400 dark:hover:border-emerald-500 shadow-sm hover:shadow-md dark:shadow-md text-left transition-all duration-200 group active:scale-[0.98] flex flex-col justify-between h-36 relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-400/10 dark:bg-emerald-500/10 rounded-full blur-xl pointer-events-none" />
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shadow-xs">
              <ChefHat className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-bold bg-emerald-100 dark:bg-emerald-500/30 text-emerald-800 dark:text-emerald-200 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-transparent">
              {isEn ? 'Chef AI' : 'Шеф-повар'}
            </span>
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-200 transition">
              {isEn ? 'Smart Fridge' : 'Умный холодильник'}
            </h4>
            <p className="text-xs text-slate-600 dark:text-emerald-300/80 line-clamp-1 mt-0.5">
              {isEn ? 'Recipes from ingredients you have at home' : 'Рецепты из продуктов, которые есть дома'}
            </p>
          </div>
        </button>

        {/* Tool 3: What to eat now */}
        <button
          onClick={onOpenWhatToEat}
          className="p-4 rounded-2xl bg-gradient-to-br from-amber-50 via-white to-amber-50/50 dark:from-amber-900 dark:to-amber-950 text-slate-900 dark:text-white border border-amber-200/90 dark:border-amber-700/50 hover:border-amber-400 dark:hover:border-amber-500 shadow-sm hover:shadow-md dark:shadow-md text-left transition-all duration-200 group active:scale-[0.98] flex flex-col justify-between h-36 relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-400/10 dark:bg-amber-500/10 rounded-full blur-xl pointer-events-none" />
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shadow-xs">
              <Utensils className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-bold bg-amber-100 dark:bg-amber-500/30 text-amber-800 dark:text-amber-200 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-transparent">
              {isEn ? 'Express' : 'Экспресс'}
            </span>
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-200 transition">
              {isEn ? 'What should I eat now?' : 'Что съесть сейчас?'}
            </h4>
            <p className="text-xs text-slate-600 dark:text-amber-300/80 line-clamp-1 mt-0.5">
              {isEn ? 'Matched to your remaining macros & time' : 'Подбор под оставшиеся макросы и время'}
            </p>
          </div>
        </button>
      </div>

      {/* Main Food Database & Calculator Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Search & Product Catalog (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>{isEn ? 'Food Directory & Nutritional Values' : 'Справочник продуктов и питательной ценности'}</span>
            </h3>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isEn ? 'Search food (oats, apple, cottage cheese, bread...)' : 'Поиск продукта (гречка, яблоко, творог, хлеб...)'}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900 dark:text-slate-100"
              />
            </div>

            {/* Categories Scrollable Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
              <button
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap font-semibold transition ${
                  selectedCategory === 'all'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                }`}
              >
                {isEn ? `All Categories (${REFERENCE_FOOD_DATABASE.length})` : `Все категории (${REFERENCE_FOOD_DATABASE.length})`}
              </button>
              {FOOD_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl whitespace-nowrap font-medium transition ${
                    selectedCategory === cat
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* List of Products */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 font-semibold flex justify-between">
              <span>{isEn ? `Found products: ${filteredFoods.length}` : `Найдено продуктов: ${filteredFoods.length}`}</span>
              <span>{isEn ? 'Values per 100g' : 'Значения на 100 г продукта'}</span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[480px] overflow-y-auto">
              {filteredFoods.slice(0, 50).map((item) => {
                const isSelected = selectedFood?.id === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelectFood(item)}
                    className={`w-full text-left p-3.5 flex items-center justify-between gap-3 transition ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-l-4 border-emerald-600'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <span>{item.name}</span>
                        {item.gi !== undefined && (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                            item.gi <= 40 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300' :
                            item.gi <= 65 ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300' :
                            'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
                          }`}>
                            {isEn ? 'GI:' : 'ГИ:'} {item.gi}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.category} • {isEn ? 'P:' : 'Б:'} {item.protein_per_100g}{isEn ? 'g' : 'г'} • {isEn ? 'F:' : 'Ж:'} {item.fat_per_100g}{isEn ? 'g' : 'г'} • {isEn ? 'C:' : 'У:'} {item.carbs_per_100g}{isEn ? 'g' : 'г'}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {item.kcal_per_100g} <span className="text-xs font-normal text-slate-400">{isEn ? 'kcal' : 'ккал'}</span>
                      </span>
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                        {item.carbs_per_100g} {isEn ? 'g carbs' : 'г угл'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Side: Portion Calculator & Add to Meal (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4 sticky top-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'Portion Calculator' : 'Калькулятор порции'}
            </h3>

            {selectedFood ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700 shadow-xs">
                  <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {selectedFood.name}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedFood.category} • {isEn ? 'Base data per 100g' : 'Базовые данные на 100 г'}
                  </p>
                </div>

                {/* Grams input & Quick chips */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {isEn ? 'Portion weight:' : 'Вес порции:'}
                    </label>
                    <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-lg border border-emerald-200/80 dark:border-emerald-800/60">
                      {portionWeight} {isEn ? 'grams' : 'грамм'}
                    </span>
                  </div>

                  <input
                    type="number"
                    min="1"
                    max="2000"
                    value={portionWeight}
                    onChange={(e) => setPortionWeight(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800 text-lg font-bold text-slate-900 dark:text-slate-100 text-center focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white dark:focus:bg-slate-800 transition"
                  />

                  {/* Quick portion chips */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[30, 50, 100, 150, 200, 250].map((w) => (
                      <button
                        key={w}
                        onClick={() => setPortionWeight(w)}
                        className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition ${
                          portionWeight === w
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 border border-slate-200/60 dark:border-transparent'
                        }`}
                      >
                        {w} {isEn ? 'g' : 'г'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Instant Calculation Results Card */}
                <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/90 via-teal-50/50 to-emerald-50/80 dark:from-emerald-500/10 dark:via-teal-500/10 dark:to-emerald-500/10 border border-emerald-200/90 dark:border-emerald-500/30 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between border-b border-emerald-200/80 dark:border-emerald-500/20 pb-2.5">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {isEn ? 'Portion Calories:' : 'Калорийность порции:'}
                    </span>
                    <span className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
                      {portionKcal} <span className="text-sm font-semibold">{isEn ? 'kcal' : 'ккал'}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-white dark:bg-slate-800/80 border border-emerald-100 dark:border-transparent p-2.5 rounded-xl shadow-xs">
                      <div className="text-slate-500 dark:text-slate-400 text-[10px] font-semibold">{isEn ? 'Protein' : 'Белки'}</div>
                      <div className="font-bold text-blue-600 dark:text-blue-400 mt-0.5">{portionProtein} {isEn ? 'g' : 'г'}</div>
                    </div>
                    <div className="bg-white dark:bg-slate-800/80 border border-emerald-100 dark:border-transparent p-2.5 rounded-xl shadow-xs">
                      <div className="text-slate-500 dark:text-slate-400 text-[10px] font-semibold">{isEn ? 'Fats' : 'Жиры'}</div>
                      <div className="font-bold text-amber-600 dark:text-amber-400 mt-0.5">{portionFat} {isEn ? 'g' : 'г'}</div>
                    </div>
                    <div className="bg-white dark:bg-slate-800/80 border border-emerald-100 dark:border-transparent p-2.5 rounded-xl shadow-xs">
                      <div className="text-slate-500 dark:text-slate-400 text-[10px] font-semibold">{isEn ? 'Carbs' : 'Углеводы'}</div>
                      <div className="font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{portionCarbs} {isEn ? 'g' : 'г'}</div>
                    </div>
                  </div>
                </div>

                {/* Target Meal Type Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {isEn ? 'Add to meal:' : 'Добавить в прием пищи:'}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5 text-xs font-medium">
                    {[
                      { id: 'breakfast', label: isEn ? 'Breakfast' : 'Завтрак' },
                      { id: 'lunch', label: isEn ? 'Lunch' : 'Обед' },
                      { id: 'dinner', label: isEn ? 'Dinner' : 'Ужин' },
                      { id: 'snack', label: isEn ? 'Snack' : 'Перекус' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setTargetMealType(m.id as CalorieMealType)}
                        className={`py-1.5 px-2 rounded-xl text-center font-semibold transition ${
                          targetMealType === m.id
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-400 hover:bg-slate-200/80 border border-slate-200/60 dark:border-transparent'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Action button */}
                <button
                  onClick={handleAddCurrentFood}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2"
                >
                  {addedNotice ? (
                    <>
                      <Check className="w-5 h-5 text-white" />
                      <span>{isEn ? 'Added to diary!' : 'Успешно добавлено в дневник!'}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-5 h-5" />
                      <span>{isEn ? 'Add to Diary' : 'Добавить в дневник'}</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-transparent rounded-2xl space-y-2">
                <Utensils className="w-8 h-8 mx-auto text-slate-400 dark:text-slate-600" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{isEn ? 'Select a product from the list on the left' : 'Выберите продукт из списка слева'}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isEn ? 'Calculate exact weight, PFC, and calories' : 'Вы сможете рассчитать точный вес, БЖУ и калории'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
