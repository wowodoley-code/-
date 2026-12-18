import React, { useState } from 'react';
import {
  X,
  ChefHat,
  Sparkles,
  Plus,
  RefreshCw,
  Flame,
  Check,
  Clock,
  BookOpen,
} from 'lucide-react';
import { CalorieGoal, SmartFridgeRecipe, MealFoodItem } from '../../../types';

interface SmartFridgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  calorieGoal: CalorieGoal;
  remainingCalories: number;
  remainingCarbs?: number;
  onCookRecipe: (recipe: SmartFridgeRecipe) => void;
}

const COMMON_FRIDGE_ITEMS = [
  'Яйца куриные',
  'Куриное филе',
  'Творог 5%',
  'Гречка',
  'Огурцы',
  'Помидоры',
  'Брокколи',
  'Сыр твердый',
  'Овсянка',
  'Сметана 15%',
  'Кабачок',
  'Рыба (минтай/треска)',
  'Яблоки',
];

export const SmartFridgeModal: React.FC<SmartFridgeModalProps> = ({
  isOpen,
  onClose,
  calorieGoal,
  remainingCalories,
  remainingCarbs = 50,
  onCookRecipe,
}) => {
  const [selectedIngredients, setSelectedIngredients] = useState<string[]>([
    'Куриное филе',
    'Брокколи',
    'Яйца куриные',
  ]);
  const [customInput, setCustomInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [recipes, setRecipes] = useState<SmartFridgeRecipe[]>([]);

  if (!isOpen) return null;

  const handleToggleIngredient = (item: string) => {
    if (selectedIngredients.includes(item)) {
      setSelectedIngredients((prev) => prev.filter((i) => i !== item));
    } else {
      setSelectedIngredients((prev) => [...prev, item]);
    }
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customInput.trim()) return;
    if (!selectedIngredients.includes(customInput.trim())) {
      setSelectedIngredients((prev) => [...prev, customInput.trim()]);
    }
    setCustomInput('');
  };

  const handleGenerateRecipes = async () => {
    if (selectedIngredients.length === 0) return;
    setLoading(true);
    try {
      const res = await fetch('/api/gemini/smart-fridge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ingredients: selectedIngredients,
          remainingCalories: Math.max(200, remainingCalories),
          remainingCarbs: Math.max(10, remainingCarbs),
          calorieGoal,
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setRecipes(json.data);
      }
    } catch (e) {
      console.warn('Smart Fridge error:', e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden my-6 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md">
              <ChefHat className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Умный холодильник
              </h3>
              <p className="text-xs text-slate-500">
                Генератор блюд из имеющихся продуктов с расчетом калорий и БЖУ
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Ingredient Selector */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Отметьте продукты, которые есть дома:
            </label>

            <div className="flex flex-wrap gap-1.5">
              {COMMON_FRIDGE_ITEMS.map((item) => {
                const isSel = selectedIngredients.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handleToggleIngredient(item)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      isSel
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {isSel && <Check className="w-3 h-3 inline mr-1" />}
                    {item}
                  </button>
                );
              })}
            </div>

            {/* Custom input */}
            <form onSubmit={handleAddCustom} className="flex gap-2">
              <input
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Добавить свой продукт (напр. цветная капуста)..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs"
              >
                + Добавить
              </button>
            </form>
          </div>

          {/* Action button */}
          <button
            type="button"
            onClick={handleGenerateRecipes}
            disabled={selectedIngredients.length === 0 || loading}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Шеф-ИИ подбирает диабетические рецепты...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Приготовить из выбранных продуктов ({selectedIngredients.length})</span>
              </>
            )}
          </button>

          {/* Generated Recipes List */}
          {recipes.length > 0 && (
            <div className="space-y-4 pt-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Предложенные рецепты:
              </h4>

              <div className="space-y-3">
                {recipes.map((r, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h5 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {r.title}
                      </h5>
                      <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                        {r.totalCalories} ккал
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-[11px] bg-slate-50 dark:bg-slate-800/60 p-2 rounded-xl">
                      <div>
                        <span className="text-slate-400">Белки:</span> <strong>{r.totalProtein} г</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Жиры:</span> <strong>{r.totalFat} г</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Углеводы:</span> <strong>{r.totalCarbs} г</strong>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Ингредиенты на 1 порцию:
                      </span>
                      <ul className="text-xs text-slate-700 dark:text-slate-300 divide-y divide-slate-100 dark:divide-slate-800">
                        {r.ingredients?.map((ing, iIdx) => (
                          <li key={iIdx} className="py-1 flex justify-between">
                            <span>{ing.name}</span>
                            <span className="font-semibold text-slate-600 dark:text-slate-400">{ing.weightGrams} г ({ing.carbs || 0} г угл)</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {r.instructions && (
                      <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Приготовление:</span>
                        <ol className="list-decimal list-inside space-y-0.5 pt-0.5">
                          {r.instructions.map((step, sIdx) => (
                            <li key={sIdx}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onCookRecipe(r)}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Приготовить и записать в дневник</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
