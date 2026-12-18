import React, { useState, useEffect } from 'react';
import {
  X,
  Utensils,
  Sparkles,
  RefreshCw,
  Plus,
  Flame,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  CalorieGoal,
  WhatToEatRecommendation,
  MealFoodItem,
} from '../../../types';
import { evaluateActivityHypoRiskAndSnackAdvice } from '../../../utils/hypoTrendAlert';

interface WhatToEatModalProps {
  isOpen: boolean;
  onClose: () => void;
  calorieGoal: CalorieGoal;
  remainingCalories: number;
  remainingCarbs: number;
  remainingProtein: number;
  remainingFat: number;
  onAddRecommendationToDiary: (rec: WhatToEatRecommendation) => void;
}

export const WhatToEatModal: React.FC<WhatToEatModalProps> = ({
  isOpen,
  onClose,
  calorieGoal,
  remainingCalories,
  remainingCarbs,
  remainingProtein,
  remainingFat,
  onAddRecommendationToDiary,
}) => {
  const [loading, setLoading] = useState(false);
  const [recommendations, setRecommendations] = useState<WhatToEatRecommendation[]>([]);

  useEffect(() => {
    if (isOpen) {
      loadRecommendations();
    }
  }, [isOpen]);

  const loadRecommendations = async () => {
    setLoading(true);
    try {
      const activityHypoSnackAdvice = evaluateActivityHypoRiskAndSnackAdvice();
      const res = await fetch('/api/gemini/what-to-eat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          remainingCalories: Math.max(100, remainingCalories),
          remainingCarbs: Math.max(5, remainingCarbs),
          remainingProtein: Math.max(10, remainingProtein),
          remainingFat: Math.max(5, remainingFat),
          timeOfDay: new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening',
          calorieGoal,
          activityHypoSnackAdvice,
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setRecommendations(json.data);
      }
    } catch (e) {
      console.warn('What to eat error:', e);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-md">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Что съесть прямо сейчас?
              </h3>
              <p className="text-xs text-slate-500">
                Остаток на сегодня: {remainingCalories} ккал ({remainingCarbs} г угл)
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
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Remaining Banner */}
          <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-2xl flex items-center justify-between text-xs">
            <span className="font-semibold text-amber-900 dark:text-amber-300">
              Лимит до конца дня:
            </span>
            <span className="font-bold text-amber-950 dark:text-amber-200">
              {remainingCalories} ккал • Б: {remainingProtein}г • Ж: {remainingFat}г • У: {remainingCarbs}г
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center space-y-3">
              <RefreshCw className="w-8 h-8 text-amber-500 animate-spin mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                ИИ подбирает идеальные варианты под ваш остаток макросов...
              </p>
            </div>
          ) : recommendations.length > 0 ? (
            <div className="space-y-3">
              {recommendations.map((rec, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3 hover:border-amber-400 transition"
                >
                  <div className="flex items-center justify-between">
                    <h5 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {rec.name}
                    </h5>
                    <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
                      {rec.calories} ккал • {rec.carbs || 0} г угл
                    </span>
                  </div>

                  {rec.reason && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                      💡 {rec.reason}
                    </p>
                  )}

                  {rec.items && (
                    <ul className="text-xs text-slate-700 dark:text-slate-300 divide-y divide-slate-100 dark:divide-slate-800">
                      {rec.items.map((it, iIdx) => (
                        <li key={iIdx} className="py-1 flex justify-between">
                          <span>{it.name}</span>
                          <span className="font-semibold text-slate-600 dark:text-slate-400">
                            {it.weightGrams} г ({it.carbs || 0} г угл)
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <button
                    type="button"
                    onClick={() => onAddRecommendationToDiary(rec)}
                    className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs shadow-sm transition flex items-center justify-center gap-1.5 active:scale-98"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Выбрать и добавить в дневник</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-slate-400 text-xs">
              Нажмите «Обновить», чтобы получить свежие рекомендации
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
          <button
            onClick={loadRecommendations}
            disabled={loading}
            className="text-xs text-amber-600 font-semibold flex items-center gap-1 hover:underline"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Обновить варианты</span>
          </button>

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
