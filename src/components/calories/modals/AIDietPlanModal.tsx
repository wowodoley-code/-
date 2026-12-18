import React, { useState } from 'react';
import {
  X,
  Sparkles,
  RefreshCw,
  ChefHat,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Flame,
  Clock,
  Plus,
} from 'lucide-react';
import { CalorieGoal, AIDietPlan, MealFoodItem } from '../../../types';

interface AIDietPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  calorieGoal: CalorieGoal;
  onAddPlanMealToDiary: (name: string, items: MealFoodItem[], calories: number, carbs: number, xe: number, protein: number, fat: number) => void;
}

export const AIDietPlanModal: React.FC<AIDietPlanModalProps> = ({
  isOpen,
  onClose,
  calorieGoal,
  onAddPlanMealToDiary,
}) => {
  const [daysCount, setDaysCount] = useState<number>(3);
  const [dietaryPreference, setDietaryPreference] = useState('Сбалансированный диабетический рацион');
  const [allergies, setAllergies] = useState('');
  const [budget, setBudget] = useState<'budget' | 'medium' | 'premium'>('medium');
  const [loading, setLoading] = useState(false);
  const [generatedPlan, setGeneratedPlan] = useState<AIDietPlan | null>(null);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);

  if (!isOpen) return null;

  const handleGeneratePlan = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/gemini/nutrition-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          calorieGoal,
          daysCount,
          dietaryPreference,
          allergies,
          budget,
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setGeneratedPlan(json.data);
        setSelectedDayIdx(0);
      }
    } catch (e) {
      console.warn('Failed to generate diet plan:', e);
    } finally {
      setLoading(false);
    }
  };

  const currentDay = generatedPlan?.days?.[selectedDayIdx];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Генератор персонального рациона с ИИ
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Цель: {calorieGoal.targetCalories} ккал • {calorieGoal.targetCarbs} г угл • низкий ГИ
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Controls if no plan or regenerating */}
          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Дней в плане:
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {[3, 5, 7].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDaysCount(d)}
                      className={`py-1.5 rounded-lg text-xs font-bold transition ${
                        daysCount === d
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {d} дня
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Стиль рациона:
                </label>
                <select
                  value={dietaryPreference}
                  onChange={(e) => setDietaryPreference(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-700 text-xs text-slate-900 dark:text-slate-100 font-medium"
                >
                  <option value="Сбалансированный диабетический рацион">Сбалансированный (низкий ГИ)</option>
                  <option value="Средиземноморская диета (оливки, рыба, овощи)">Средиземноморский</option>
                  <option value="Высокобелковый рацион для сохранения мышц">Высокобелковый</option>
                  <option value="Безглютеновый и безлактозный">Без глютена / лактозы</option>
                  <option value="Вегетарианский с яйцами и творогом">Вегетарианский</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Исключить аллергены:
                </label>
                <input
                  type="text"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="Орехи, морепродукты, мед..."
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-700 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <button
              onClick={handleGeneratePlan}
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>ИИ рассчитывает план питания на {daysCount} дней...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{generatedPlan ? 'Сгенерировать другой вариант' : 'Сгенерировать рацион'}</span>
                </>
              )}
            </button>
          </div>

          {/* Render Generated Plan */}
          {generatedPlan && generatedPlan.days && (
            <div className="space-y-4">
              {/* Plan Title & Days Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {generatedPlan.title || 'Персональный план питания'}
                </h4>

                <div className="flex items-center gap-1.5">
                  {generatedPlan.days.map((day, idx) => (
                    <button
                      key={day.dayNumber || idx}
                      onClick={() => setSelectedDayIdx(idx)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                        selectedDayIdx === idx
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                      }`}
                    >
                      День {day.dayNumber || idx + 1}
                    </button>
                  ))}
                </div>
              </div>

              {/* Day Details */}
              {currentDay && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center bg-indigo-50/70 dark:bg-indigo-950/40 p-3 rounded-2xl border border-indigo-200 dark:border-indigo-900/60 text-xs">
                    <span className="font-bold text-indigo-900 dark:text-indigo-300">
                      Суточные показатели дня {currentDay.dayNumber}:
                    </span>
                    <span className="font-extrabold text-indigo-700 dark:text-indigo-300">
                      {currentDay.totalCalories} ккал • Б: {currentDay.totalProtein}г • Ж: {currentDay.totalFat}г • У: {currentDay.totalCarbs}г
                    </span>
                  </div>

                  {/* Meals List for this Day */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {currentDay.meals?.map((m, mIdx) => (
                      <div
                        key={mIdx}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5 shadow-sm flex flex-col justify-between"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md">
                              {m.mealType === 'breakfast' ? 'Завтрак' : m.mealType === 'lunch' ? 'Обед' : m.mealType === 'dinner' ? 'Ужин' : 'Перекус'}
                            </span>
                            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                              {m.calories} ккал • {m.carbs || 0} г угл
                            </span>
                          </div>

                          <h5 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {m.name}
                          </h5>

                          {/* Ingredients list */}
                          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                            {m.items?.map((it, itIdx) => (
                              <li key={itIdx} className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-0.5">
                                <span>{it.name}</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-300">{it.weightGrams} г ({it.carbs || 0} г угл)</span>
                              </li>
                            ))}
                          </ul>

                          {m.instructions && (
                            <p className="text-[11px] text-slate-500 italic bg-slate-50 dark:bg-slate-800/50 p-2 rounded-xl">
                              💡 {m.instructions}
                            </p>
                          )}
                        </div>

                        <button
                          onClick={() => onAddPlanMealToDiary(m.name, m.items || [], m.calories, m.carbs, m.xe || 0, m.protein, m.fat)}
                          className="w-full mt-2 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-slate-700 dark:text-slate-300 font-bold text-xs transition flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Добавить в сегодняшний дневник</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end bg-slate-50 dark:bg-slate-800/50">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs transition"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
};
