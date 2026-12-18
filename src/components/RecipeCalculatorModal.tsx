import React, { useState, useMemo } from 'react';
import { 
  REFERENCE_FOOD_DATABASE, 
  loadUserCustomProducts, 
  FoodReferenceItem,
  getCarbsPerXEPreference 
} from '../data/foodReferenceDatabase';
import { FoodItem } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { 
  Utensils, 
  Plus, 
  Trash2, 
  X, 
  Sparkles, 
  Check, 
  Scale, 
  Flame, 
  Save, 
  Layers, 
  Info,
  BookOpen
} from 'lucide-react';

interface RecipeIngredient {
  id: string;
  name: string;
  weightGrams: number;
  carbsPer100g: number;
  kcalPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
}

interface SavedRecipe {
  id: string;
  name: string;
  portions: number;
  ingredients: RecipeIngredient[];
  savedAt: string;
}

const RECIPES_STORAGE_KEY = 'diaba_saved_recipes_v1';

export const loadSavedRecipes = (): SavedRecipe[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECIPES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const saveUserRecipe = (recipe: SavedRecipe) => {
  if (typeof window === 'undefined') return;
  try {
    const existing = loadSavedRecipes();
    const updated = [recipe, ...existing.filter((r) => r.id !== recipe.id)];
    localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn('Failed to save recipe:', err);
  }
};

interface RecipeCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddPortionToMeal?: (item: FoodItem) => void;
  onApplyRecipePortion?: (item: FoodItem) => void;
}

export const RecipeCalculatorModal: React.FC<RecipeCalculatorModalProps> = ({
  isOpen,
  onClose,
  onAddPortionToMeal,
  onApplyRecipePortion,
}) => {
  const { t, language } = useTranslation();
  const [recipeName, setRecipeName] = useState<string>(language === 'ru' ? 'Плов с курицей' : 'Chicken Pilaf');
  const [portionsCount, setPortionsCount] = useState<number>(6);
  const [portionsToEat, setPortionsToEat] = useState<number>(1);
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([
    { id: '1', name: language === 'ru' ? 'Рис сухой' : 'Raw Rice', weightGrams: 300, carbsPer100g: 77.7, kcalPer100g: 344, proteinPer100g: 7.0, fatPer100g: 1.0 },
    { id: '2', name: language === 'ru' ? 'Куриное филе' : 'Chicken breast', weightGrams: 500, carbsPer100g: 0, kcalPer100g: 115, proteinPer100g: 23.0, fatPer100g: 2.0 },
    { id: '3', name: language === 'ru' ? 'Морковь' : 'Carrot', weightGrams: 200, carbsPer100g: 6.9, kcalPer100g: 35, proteinPer100g: 1.3, fatPer100g: 0.1 },
    { id: '4', name: language === 'ru' ? 'Лук репчатый' : 'Onion', weightGrams: 100, carbsPer100g: 9.3, kcalPer100g: 41, proteinPer100g: 1.4, fatPer100g: 0.2 },
    { id: '5', name: language === 'ru' ? 'Масло растительное' : 'Vegetable oil', weightGrams: 40, carbsPer100g: 0, kcalPer100g: 899, proteinPer100g: 0, fatPer100g: 99.9 },
  ]);

  // Search & add ingredient quick bar
  const [ingredientQuery, setIngredientQuery] = useState<string>('');
  const [ingredientWeightInput, setIngredientWeightInput] = useState<string>('100');
  const [showPresets, setShowPresets] = useState<boolean>(false);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [carbsPerXE, setCarbsPerXE] = useState<number>(() => getCarbsPerXEPreference());

  React.useEffect(() => {
    const handleXEStandardChange = () => {
      setCarbsPerXE(getCarbsPerXEPreference());
    };
    window.addEventListener('diaba_xe_standard_changed', handleXEStandardChange);
    window.addEventListener('storage', handleXEStandardChange);
    return () => {
      window.removeEventListener('diaba_xe_standard_changed', handleXEStandardChange);
      window.removeEventListener('storage', handleXEStandardChange);
    };
  }, []);

  const allReferenceItems = useMemo(() => {
    return [...loadUserCustomProducts(), ...REFERENCE_FOOD_DATABASE];
  }, [isOpen]);

  // Suggested items when searching
  const matchedPresets = useMemo(() => {
    if (!ingredientQuery.trim()) return [];
    const q = ingredientQuery.toLowerCase();
    return allReferenceItems
      .filter((i) => i.name.toLowerCase().includes(q) || i.aliases.some((a) => a.toLowerCase().includes(q)))
      .slice(0, 5);
  }, [allReferenceItems, ingredientQuery]);

  const handleAddIngredient = (item?: FoodReferenceItem) => {
    const weight = Math.max(1, parseFloat(ingredientWeightInput) || 100);
    if (item) {
      const newIng: RecipeIngredient = {
        id: `ing_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        name: item.name,
        weightGrams: weight,
        carbsPer100g: item.carbs_per_100g,
        kcalPer100g: item.kcal_per_100g,
        proteinPer100g: item.protein_per_100g,
        fatPer100g: item.fat_per_100g,
      };
      setIngredients((prev) => [...prev, newIng]);
      setIngredientQuery('');
      setIngredientWeightInput('100');
    } else if (ingredientQuery.trim()) {
      // Manual custom addition
      const newIng: RecipeIngredient = {
        id: `ing_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        name: ingredientQuery.trim(),
        weightGrams: weight,
        carbsPer100g: 20,
        kcalPer100g: 120,
        proteinPer100g: 4,
        fatPer100g: 2,
      };
      setIngredients((prev) => [...prev, newIng]);
      setIngredientQuery('');
      setIngredientWeightInput('100');
    }
  };

  const handleRemoveIngredient = (id: string) => {
    setIngredients((prev) => prev.filter((i) => i.id !== id));
  };

  const handleUpdateIngredient = (id: string, updates: Partial<RecipeIngredient>) => {
    setIngredients((prev) =>
      prev.map((ing) => (ing.id === id ? { ...ing, ...updates } : ing))
    );
  };

  // Recipe Calculations strictly according to Section 16 & 39:
  // TOTAL_CARBS = SUM(CARBS_OF_ALL_INGREDIENTS)
  // TOTAL_XE = TOTAL_CARBS / 12
  // TOTAL_KCAL = SUM(KCAL_OF_ALL_INGREDIENTS)
  // PORTION_XE = TOTAL_XE / NUMBER_OF_PORTIONS
  // PORTION_CARBS = TOTAL_CARBS / NUMBER_OF_PORTIONS
  // PORTION_KCAL = TOTAL_KCAL / NUMBER_OF_PORTIONS
  const totals = useMemo(() => {
    const validPortions = Math.max(1, portionsCount);
    let totalCarbs = 0;
    let totalKcal = 0;
    let totalWeight = 0;
    let totalProtein = 0;
    let totalFat = 0;

    for (const ing of ingredients) {
      const ingCarbs = (ing.carbsPer100g * ing.weightGrams) / 100;
      const ingKcal = (ing.kcalPer100g * ing.weightGrams) / 100;
      const ingProt = (ing.proteinPer100g * ing.weightGrams) / 100;
      const ingFat = (ing.fatPer100g * ing.weightGrams) / 100;

      totalCarbs += ingCarbs;
      totalKcal += ingKcal;
      totalWeight += ing.weightGrams;
      totalProtein += ingProt;
      totalFat += ingFat;
    }

    const totalXE = carbsPerXE > 0 ? totalCarbs / carbsPerXE : totalCarbs / 12;

    const portionCarbs = totalCarbs / validPortions;
    const portionXE = totalXE / validPortions;
    const portionKcal = totalKcal / validPortions;
    const portionWeight = totalWeight / validPortions;
    const portionProtein = totalProtein / validPortions;
    const portionFat = totalFat / validPortions;

    return {
      totalCarbs: parseFloat(totalCarbs.toFixed(1)),
      totalXE: parseFloat(totalXE.toFixed(1)),
      totalKcal: Math.round(totalKcal),
      totalWeight: Math.round(totalWeight),
      totalProtein: parseFloat(totalProtein.toFixed(1)),
      totalFat: parseFloat(totalFat.toFixed(1)),

      portionCarbs: parseFloat(portionCarbs.toFixed(1)),
      portionXE: parseFloat(portionXE.toFixed(1)),
      portionKcal: Math.round(portionKcal),
      portionWeight: Math.round(portionWeight),
      portionProtein: parseFloat(portionProtein.toFixed(1)),
      portionFat: parseFloat(portionFat.toFixed(1)),
    };
  }, [ingredients, portionsCount, carbsPerXE]);

  const handleApplyPreset = (presetName: 'borscht' | 'pilaf' | 'casserole') => {
    if (presetName === 'borscht') {
      setRecipeName(language === 'ru' ? 'Домашний Борщ' : 'Homemade Borscht');
      setPortionsCount(6);
      setIngredients([
        { id: 'b1', name: language === 'ru' ? 'Говядина / Мясо' : 'Beef / Meat', weightGrams: 300, carbsPer100g: 0, kcalPer100g: 187, proteinPer100g: 20, fatPer100g: 9 },
        { id: 'b2', name: language === 'ru' ? 'Картофель' : 'Potatoes', weightGrams: 300, carbsPer100g: 16.3, kcalPer100g: 80, proteinPer100g: 2, fatPer100g: 0.1 },
        { id: 'b3', name: language === 'ru' ? 'Капуста белокочанная' : 'White cabbage', weightGrams: 300, carbsPer100g: 5.4, kcalPer100g: 27, proteinPer100g: 1.8, fatPer100g: 0.1 },
        { id: 'b4', name: language === 'ru' ? 'Свёкла' : 'Beetroot', weightGrams: 150, carbsPer100g: 9.6, kcalPer100g: 43, proteinPer100g: 1.5, fatPer100g: 0.1 },
        { id: 'b5', name: language === 'ru' ? 'Морковь' : 'Carrot', weightGrams: 100, carbsPer100g: 6.9, kcalPer100g: 35, proteinPer100g: 1.3, fatPer100g: 0.1 },
        { id: 'b6', name: language === 'ru' ? 'Лук репчатый' : 'Onion', weightGrams: 100, carbsPer100g: 9.3, kcalPer100g: 41, proteinPer100g: 1.4, fatPer100g: 0.2 },
        { id: 'b7', name: language === 'ru' ? 'Томатная паста' : 'Tomato paste', weightGrams: 50, carbsPer100g: 19.0, kcalPer100g: 82, proteinPer100g: 4.8, fatPer100g: 0.5 },
        { id: 'b8', name: language === 'ru' ? 'Масло растительное' : 'Vegetable oil', weightGrams: 20, carbsPer100g: 0, kcalPer100g: 899, proteinPer100g: 0, fatPer100g: 99.9 },
      ]);
    } else if (presetName === 'pilaf') {
      setRecipeName(language === 'ru' ? 'Плов классический' : 'Classic Pilaf');
      setPortionsCount(6);
      setIngredients([
        { id: 'p1', name: language === 'ru' ? 'Рис сухой' : 'Raw Rice', weightGrams: 300, carbsPer100g: 77.7, kcalPer100g: 344, proteinPer100g: 7.0, fatPer100g: 1.0 },
        { id: 'p2', name: language === 'ru' ? 'Курица / Мясо' : 'Chicken / Meat', weightGrams: 500, carbsPer100g: 0, kcalPer100g: 165, proteinPer100g: 22.0, fatPer100g: 3.0 },
        { id: 'p3', name: language === 'ru' ? 'Морковь' : 'Carrot', weightGrams: 200, carbsPer100g: 6.9, kcalPer100g: 35, proteinPer100g: 1.3, fatPer100g: 0.1 },
        { id: 'p4', name: language === 'ru' ? 'Лук репчатый' : 'Onion', weightGrams: 100, carbsPer100g: 9.3, kcalPer100g: 41, proteinPer100g: 1.4, fatPer100g: 0.2 },
        { id: 'p5', name: language === 'ru' ? 'Масло' : 'Oil', weightGrams: 50, carbsPer100g: 0, kcalPer100g: 899, proteinPer100g: 0, fatPer100g: 99.9 },
      ]);
    } else if (presetName === 'casserole') {
      setRecipeName(language === 'ru' ? 'Творожная запеканка' : 'Cottage Cheese Casserole');
      setPortionsCount(4);
      setIngredients([
        { id: 'c1', name: language === 'ru' ? 'Творог 5%' : 'Cottage cheese 5%', weightGrams: 400, carbsPer100g: 3.0, kcalPer100g: 121, proteinPer100g: 16.0, fatPer100g: 5.0 },
        { id: 'c2', name: language === 'ru' ? 'Манка сухая' : 'Dry semolina', weightGrams: 40, carbsPer100g: 70.6, kcalPer100g: 333, proteinPer100g: 10.3, fatPer100g: 1.0 },
        { id: 'c3', name: language === 'ru' ? 'Яйцо куриное (2 шт)' : 'Chicken egg (2 pcs)', weightGrams: 100, carbsPer100g: 0.7, kcalPer100g: 143, proteinPer100g: 12.7, fatPer100g: 11.5 },
        { id: 'c4', name: language === 'ru' ? 'Изюм' : 'Raisins', weightGrams: 30, carbsPer100g: 79.0, kcalPer100g: 299, proteinPer100g: 2.9, fatPer100g: 0.6 },
        { id: 'c5', name: language === 'ru' ? 'Сметана 15%' : 'Sour cream 15%', weightGrams: 50, carbsPer100g: 3.0, kcalPer100g: 160, proteinPer100g: 2.6, fatPer100g: 15.0 },
      ]);
    }
  };

  const handleSaveRecipe = () => {
    const saved: SavedRecipe = {
      id: `recipe_${Date.now()}`,
      name: recipeName.trim() || (language === 'ru' ? 'Составное блюдо' : 'Composite Dish'),
      portions: portionsCount,
      ingredients,
      savedAt: new Date().toISOString(),
    };
    saveUserRecipe(saved);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleAddPortionToMeal = () => {
    const portionCountToTake = Math.max(0.5, portionsToEat);
    const calculatedCarbs = parseFloat((totals.portionCarbs * portionCountToTake).toFixed(1));
    const calculatedXE = parseFloat((totals.portionXE * portionCountToTake).toFixed(1));
    const calculatedKcal = Math.round(totals.portionKcal * portionCountToTake);
    const calculatedWeight = Math.round(totals.portionWeight * portionCountToTake);

    const foodItem: FoodItem = {
      name: `${recipeName} (${portionCountToTake > 1 ? `${portionCountToTake} ${language === 'ru' ? 'порц' : 'serv'}, ` : ''}≈${calculatedWeight}${language === 'ru' ? 'г' : 'g'})`,
      weightGrams: calculatedWeight,
      carbs: calculatedCarbs,
      xe: calculatedXE,
      calories: calculatedKcal,
      gi: 45,
      gl: parseFloat((calculatedCarbs * 0.45).toFixed(1)),
    };

    const callback = onApplyRecipePortion || onAddPortionToMeal;
    if (callback) {
      callback(foodItem);
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 w-full max-w-4xl h-[90vh] max-h-[850px] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden"
        id="recipe-calculator-modal"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {language === 'ru' ? 'Рецептурный расчёт составных блюд' : 'Composite Dish Recipe Calculator'}
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                  {language === 'ru' ? 'Борщ, плов, супы, рагу' : 'Soups, stews, pilaf'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'ru' ? 'Точный расчёт углеводов и ХЕ на 1 порцию из рецепта (Section 16, 17, 34)' : 'Accurate calculation of carbs and BU per 1 serving from recipe'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Recipe Top Bar: Title & Number of portions */}
        <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="flex-1 w-full flex items-center gap-2">
            <input
              type="text"
              value={recipeName}
              onChange={(e) => setRecipeName(e.target.value)}
              placeholder={language === 'ru' ? 'Название блюда (например: Борщ со свёклой)' : 'Dish name (e.g. Borscht, Stew)'}
              className="flex-1 px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
              {language === 'ru' ? 'Количество порций в блюде:' : 'Total servings in dish:'}
            </span>
            <input
              type="number"
              min="1"
              max="50"
              value={portionsCount}
              onChange={(e) => setPortionsCount(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-16 px-2 py-1.5 text-center text-sm font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Presets Quick Strip */}
        <div className="px-4 py-2 bg-slate-100 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto text-xs">
          <span className="text-slate-500 font-semibold shrink-0">
            {language === 'ru' ? 'Быстрые шаблоны:' : 'Presets:'}
          </span>
          <button
            type="button"
            onClick={() => handleApplyPreset('borscht')}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-amber-50 hover:text-amber-600 transition-colors shrink-0"
          >
            🍲 {language === 'ru' ? 'Борщ (6 порций)' : 'Borscht (6 servings)'}
          </button>
          <button
            type="button"
            onClick={() => handleApplyPreset('pilaf')}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-amber-50 hover:text-amber-600 transition-colors shrink-0"
          >
            🍚 {language === 'ru' ? 'Плов с курицей (6 порций)' : 'Chicken Pilaf (6 servings)'}
          </button>
          <button
            type="button"
            onClick={() => handleApplyPreset('casserole')}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-amber-50 hover:text-amber-600 transition-colors shrink-0"
          >
            🥧 {language === 'ru' ? 'Творожная запеканка (4 порции)' : 'Cottage Cheese Bake (4 servings)'}
          </button>
        </div>

        {/* Modal Body: Ingredients List & Result */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Left Column: Ingredients Table & Add Input */}
          <div className="md:col-span-7 p-3 sm:p-4 overflow-y-auto border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 space-y-3">
            {/* Add ingredient bar */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {language === 'ru' ? 'Добавить ингредиент в рецепт:' : 'Add ingredient to recipe:'}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    placeholder={language === 'ru' ? 'Название (картофель, рис, мясо...)' : 'Name (potato, rice, chicken...)'}
                    value={ingredientQuery}
                    onChange={(e) => setIngredientQuery(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                  {matchedPresets.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 overflow-hidden divide-y divide-slate-100 dark:divide-slate-700">
                      {matchedPresets.map((item) => (
                        <div
                          key={item.id}
                          onClick={() => handleAddIngredient(item)}
                          className="p-2 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer text-xs flex items-center justify-between"
                        >
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {item.name}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {item.carbs_per_100g}{language === 'ru' ? 'г угл / 100г' : 'g carbs / 100g'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <input
                  type="number"
                  placeholder={language === 'ru' ? 'грамм' : 'grams'}
                  value={ingredientWeightInput}
                  onChange={(e) => setIngredientWeightInput(e.target.value)}
                  className="w-20 px-2 py-1.5 text-xs text-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-bold text-slate-900 dark:text-white"
                />

                <button
                  type="button"
                  onClick={() => handleAddIngredient()}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  +
                </button>
              </div>
            </div>

            {/* Ingredients Table */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-500 px-1 flex items-center justify-between">
                <span>{language === 'ru' ? `Ингредиенты (${ingredients.length}):` : `Ingredients (${ingredients.length}):`}</span>
                <span>{language === 'ru' ? 'Масса / Углеводы' : 'Weight / Carbs'}</span>
              </div>

              {ingredients.map((ing) => {
                const ingCarbs = parseFloat(((ing.carbsPer100g * ing.weightGrams) / 100).toFixed(1));
                const ingXE = parseFloat((ingCarbs / 12).toFixed(1));
                return (
                  <div
                    key={ing.id}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                        {ing.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {ing.carbsPer100g}{language === 'ru' ? 'г угл/100г' : 'g carbs/100g'} • {ing.kcalPer100g} {language === 'ru' ? 'ккал' : 'kcal'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={ing.weightGrams === 0 ? '' : ing.weightGrams}
                        placeholder="0"
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                          handleUpdateIngredient(ing.id, {
                            weightGrams: isNaN(val) ? 0 : val,
                          });
                        }}
                        className="w-16 px-1.5 py-1 text-center text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                      />
                      <span className="text-[11px] text-slate-500">{language === 'ru' ? 'г' : 'g'}</span>

                      <div className="w-16 text-right">
                        <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
                          {ingCarbs} {language === 'ru' ? 'г' : 'g'}
                        </div>
                        <div className="text-[10px] text-slate-400">{ingXE} {t('xe_short')}</div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveIngredient(ing.id)}
                        className="p-1 text-slate-300 hover:text-rose-500 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Recipe Summary & Portion Dispenser */}
          <div className="md:col-span-5 p-4 sm:p-5 overflow-y-auto bg-slate-50/50 dark:bg-slate-900/30 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              {/* Recipe Total Dish Box */}
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>{language === 'ru' ? `Всё блюдо целиком (${totals.totalWeight} г):` : `Whole dish total (${totals.totalWeight} g):`}</span>
                  <span className="text-[11px] font-normal text-slate-500">
                    {portionsCount} {language === 'ru' ? 'порций' : 'servings'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-1.5 bg-slate-50 dark:bg-slate-900 rounded-lg">
                    <div className="text-slate-400 text-[10px]">{language === 'ru' ? 'Всего ХЕ' : 'Total BU'}</div>
                    <div className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                      {totals.totalXE} {t('xe_short')}
                    </div>
                  </div>
                  <div className="p-1.5 bg-slate-50 dark:bg-slate-900 rounded-lg">
                    <div className="text-slate-400 text-[10px]">{language === 'ru' ? 'Углеводы' : 'Carbs'}</div>
                    <div className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                      {totals.totalCarbs} {language === 'ru' ? 'г' : 'g'}
                    </div>
                  </div>
                  <div className="p-1.5 bg-slate-50 dark:bg-slate-900 rounded-lg">
                    <div className="text-slate-400 text-[10px]">{language === 'ru' ? 'Калории' : 'Calories'}</div>
                    <div className="font-bold text-amber-600 dark:text-amber-400 text-sm">
                      {totals.totalKcal} {language === 'ru' ? 'ккал' : 'kcal'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Single Portion Display (Section 17 & 34) */}
              <div className="p-4 rounded-xl bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-transparent border border-amber-300 dark:border-amber-700/60 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900 dark:text-amber-300">
                    🍲 {recipeName} — 1 {language === 'ru' ? 'порция' : 'serving'} (≈{totals.portionWeight}{language === 'ru' ? 'г' : 'g'}):
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200 font-semibold">
                    1 {t('xe_short')} = {carbsPerXE}{language === 'ru' ? 'г' : 'g'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-white/90 dark:bg-slate-800/90 shadow-xs">
                    <div className="text-[11px] text-slate-500">{language === 'ru' ? 'ХЕ на порцию' : 'BU per serving'}</div>
                    <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                      {totals.portionXE} {t('xe_short')}
                    </div>
                  </div>

                  <div className="p-2 rounded-xl bg-white/90 dark:bg-slate-800/90 shadow-xs">
                    <div className="text-[11px] text-slate-500">{language === 'ru' ? 'Углеводы' : 'Carbs'}</div>
                    <div className="text-lg font-bold text-slate-900 dark:text-white">
                      {totals.portionCarbs} {language === 'ru' ? 'г' : 'g'}
                    </div>
                  </div>

                  <div className="p-2 rounded-xl bg-white/90 dark:bg-slate-800/90 shadow-xs">
                    <div className="text-[11px] text-slate-500">{language === 'ru' ? 'Калории' : 'Calories'}</div>
                    <div className="text-lg font-bold text-orange-600 dark:text-orange-400">
                      {totals.portionKcal} {language === 'ru' ? 'ккал' : 'kcal'}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-400 flex justify-between px-1">
                  <span>{language === 'ru' ? `Белки: ${totals.portionProtein}г` : `Protein: ${totals.portionProtein}g`}</span>
                  <span>{language === 'ru' ? `Жиры: ${totals.portionFat}г` : `Fat: ${totals.portionFat}g`}</span>
                </div>
              </div>

              {/* Eat portions count picker */}
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {language === 'ru' ? 'Сколько порций вы съедаете сейчас?' : 'How many servings are you having now?'}
                </span>
                <div className="flex items-center gap-1">
                  {[1, 1.5, 2].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPortionsToEat(p)}
                      className={`px-2.5 py-1 text-xs rounded-lg font-bold transition-colors ${
                        portionsToEat === p
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Buttons */}
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={handleAddPortionToMeal}
                className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-md shadow-amber-500/20 transition-all flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                {language === 'ru' 
                  ? `Добавить ${portionsToEat} порц. (${parseFloat((totals.portionXE * portionsToEat).toFixed(1))} ХЕ) в тарелку` 
                  : `Add ${portionsToEat} serv. (${parseFloat((totals.portionXE * portionsToEat).toFixed(1))} BU) to plate`}
              </button>

              <button
                type="button"
                onClick={handleSaveRecipe}
                className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs text-slate-700 dark:text-slate-300 transition-colors flex items-center justify-center gap-1.5"
              >
                {savedSuccess ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Save className="w-3.5 h-3.5" />}
                {savedSuccess 
                  ? (language === 'ru' ? 'Рецепт сохранен в ваш список!' : 'Recipe saved to your list!') 
                  : (language === 'ru' ? 'Сохранить рецепт в мои блюда' : 'Save recipe to My Dishes')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
