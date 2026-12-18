import React, { useState } from 'react';
import {
  Target,
  Sliders,
  Check,
  AlertTriangle,
  Info,
  Flame,
  Activity,
  Droplets,
  Scale,
  Sparkles,
  HelpCircle,
} from 'lucide-react';
import {
  CalorieGoal,
  WeightGoalType,
  PhysicalActivityLevel,
} from '../../types';
import {
  calculateBMR,
  calculateTDEE,
  calculateMacroGoals,
  ACTIVITY_MULTIPLIERS,
} from './calorieStorage';
import { useTranslation } from '../../i18n/LanguageContext';

interface CalorieGoalsViewProps {
  calorieGoal: CalorieGoal;
  onSaveGoal: (updatedGoal: CalorieGoal) => void;
}

export const CalorieGoalsView: React.FC<CalorieGoalsViewProps> = ({
  calorieGoal,
  onSaveGoal,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [age, setAge] = useState<number>(36);
  const [height, setHeight] = useState<number>(178);
  const [currentWeight, setCurrentWeight] = useState<number>(calorieGoal.currentWeightKg || 78.4);
  const [startWeight, setStartWeight] = useState<number>(calorieGoal.startWeightKg || 80.0);
  const [targetWeight, setTargetWeight] = useState<number>(calorieGoal.targetWeightKg || 74.0);
  const [goalType, setGoalType] = useState<WeightGoalType>(calorieGoal.goalType || 'lose');
  const [activityLevel, setActivityLevel] = useState<PhysicalActivityLevel>(calorieGoal.activityLevel || 'light');

  // Custom targets toggle & inputs
  const [customMode, setCustomMode] = useState<boolean>(calorieGoal.customTarget || false);
  const [customCalories, setCustomCalories] = useState<number>(calorieGoal.targetCalories || 1850);
  const [customProtein, setCustomProtein] = useState<number>(calorieGoal.targetProteinGrams || 90);
  const [customFat, setCustomFat] = useState<number>(calorieGoal.targetFatGrams || 60);
  const [customCarbs, setCustomCarbs] = useState<number>(calorieGoal.targetCarbsGrams || 180);
  const [customWater, setCustomWater] = useState<number>(calorieGoal.targetWaterMl || 2500);

  const [savedSuccess, setSavedSuccess] = useState(false);

  // Derived live formulas
  const calculatedBmr = calculateBMR(currentWeight, height, age, gender === 'male');
  const calculatedTdee = calculateTDEE(calculatedBmr, activityLevel);
  const calculatedMacros = calculateMacroGoals(calculatedTdee, goalType, currentWeight);

  // Effective values depending on custom mode
  const effectiveCalories = customMode ? customCalories : calculatedMacros.targetCalories;
  const effectiveProtein = customMode ? customProtein : calculatedMacros.targetProteinGrams;
  const effectiveFat = customMode ? customFat : calculatedMacros.targetFatGrams;
  const effectiveCarbs = customMode ? customCarbs : calculatedMacros.targetCarbsGrams;
  const effectiveWater = customMode ? customWater : calculatedMacros.targetWaterMl;

  // Health Safety Warning (minimum threshold)
  const isTooLowCalories = gender === 'female' ? effectiveCalories < 1200 : effectiveCalories < 1500;

  const handleSave = () => {
    const updated: CalorieGoal = {
      targetCalories: effectiveCalories,
      targetProteinGrams: effectiveProtein,
      targetFatGrams: effectiveFat,
      targetCarbsGrams: effectiveCarbs,
      targetFiberGrams: Math.round((effectiveCalories / 1000) * 14),
      targetWaterMl: effectiveWater,
      goalType,
      activityLevel,
      bmr: calculatedBmr,
      tdee: calculatedTdee,
      startWeightKg: startWeight,
      currentWeightKg: currentWeight,
      targetWeightKg: targetWeight,
      customTarget: customMode,
      updatedAt: new Date().toISOString(),
    };

    onSaveGoal(updated);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-1">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Target className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          <span>{isEn ? 'Metabolism Calculator & Personal Goals' : 'Калькулятор метаболизма и персональные цели'}</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {isEn
            ? 'Scientific BMR (Mifflin-St Jeor) and Total Daily Energy Expenditure (TDEE) calculation'
            : 'Научный расчет базового обмена веществ (BMR) по формуле Миффлина-Сан Жеора и суточных энергозатрат (TDEE)'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 cols: Parameters Form */}
        <div className="lg:col-span-7 space-y-5">
          {/* Section 1: Basic Biometrics */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEn ? '1. Physical Parameters' : '1. Физические параметры'}
            </h3>

            {/* Gender Toggle */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">{isEn ? 'Gender:' : 'Пол:'}</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGender('male')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition ${
                    gender === 'male'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  {isEn ? 'Male' : 'Мужской'}
                </button>
                <button
                  type="button"
                  onClick={() => setGender('female')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition ${
                    gender === 'female'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  {isEn ? 'Female' : 'Женский'}
                </button>
              </div>
            </div>

            {/* Age & Height */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isEn ? 'Age (years):' : 'Возраст (лет):'}
                </label>
                <input
                  type="number"
                  min="14"
                  max="100"
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isEn ? 'Height (cm):' : 'Рост (см):'}
                </label>
                <input
                  type="number"
                  min="100"
                  max="230"
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Weights */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isEn ? 'Starting (kg):' : 'Стартовый (кг):'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={startWeight}
                  onChange={(e) => setStartWeight(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                  {isEn ? 'Current (kg):' : 'Текущий (кг):'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={currentWeight}
                  onChange={(e) => setCurrentWeight(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-cyan-400 dark:border-cyan-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {isEn ? 'Target (kg):' : 'Целевой (кг):'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={targetWeight}
                  onChange={(e) => setTargetWeight(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-400 dark:border-emerald-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Activity Level & Goal */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isEn ? '2. Physical Activity & Primary Goal' : '2. Физическая активность и главная цель'}
            </h3>

            {/* Goal selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">{isEn ? 'Goal:' : 'Цель:'}</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'lose', label: isEn ? 'Weight Loss (-18%)' : 'Снизить вес (-18%)', desc: isEn ? 'Healthy deficit' : 'Здоровый дефицит' },
                  { id: 'maintain', label: isEn ? 'Maintenance' : 'Поддержание', desc: isEn ? 'Energy balance' : 'Баланс энергии' },
                  { id: 'gain', label: isEn ? 'Muscle Gain (+12%)' : 'Набор массы (+12%)', desc: isEn ? 'Surplus' : 'Профицит' },
                ].map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGoalType(g.id as WeightGoalType)}
                    className={`p-2.5 rounded-xl text-left transition ${
                      goalType === g.id
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    <div className="text-xs font-bold">{g.label}</div>
                    <div className={`text-[10px] ${goalType === g.id ? 'text-emerald-100' : 'text-slate-400'}`}>
                      {g.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Activity Level Radios */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isEn ? 'Physical Activity Level:' : 'Уровень физической активности:'}
              </label>
              <div className="space-y-1.5">
                {(Object.keys(ACTIVITY_MULTIPLIERS) as PhysicalActivityLevel[]).map((level) => {
                  const item = ACTIVITY_MULTIPLIERS[level];
                  const isSel = activityLevel === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setActivityLevel(level)}
                      className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between ${
                        isSel
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-slate-900 dark:text-white'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold">{isEn ? (level === 'sedentary' ? 'Sedentary' : level === 'light' ? 'Light activity (1-3 workouts/week)' : level === 'moderate' ? 'Moderate activity (3-5 workouts/week)' : level === 'active' ? 'High activity (6-7 workouts/week)' : 'Extreme / athlete') : item.label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isEn ? (level === 'sedentary' ? 'Office work, little exercise' : level === 'light' ? 'Light daily training' : level === 'moderate' ? 'Active lifestyle' : level === 'active' ? 'Intense daily workouts' : 'Heavy physical labor / 2x daily workouts') : item.desc} (×{item.multiplier})
                        </div>
                      </div>
                      {isSel && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right 5 cols: Calculation Results & Overrides */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-gradient-to-br dark:from-slate-900 dark:to-slate-950 text-slate-900 dark:text-white rounded-2xl p-5 shadow-sm dark:shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">{isEn ? 'Basal Metabolic Rate (BMR)' : 'Базовый обмен (BMR)'}</span>
              <span className="text-base font-bold text-slate-800 dark:text-slate-200">{calculatedBmr} {isEn ? 'kcal' : 'ккал'}</span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">{isEn ? 'Daily Expenditure (TDEE)' : 'Суточные траты (TDEE)'}</span>
              <span className="text-base font-bold text-slate-800 dark:text-slate-200">{calculatedTdee} {isEn ? 'kcal' : 'ккал'}</span>
            </div>

            {/* Main Result Calories Target */}
            <div className="pt-2 text-center space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                {isEn ? 'Recommended Calorie Intake' : 'Рекомендуемая норма калорий'}
              </span>
              <div className="text-4xl font-extrabold text-slate-900 dark:text-white">
                {effectiveCalories} <span className="text-base font-normal text-slate-500 dark:text-slate-400">{isEn ? 'kcal/day' : 'ккал/день'}</span>
              </div>
            </div>

            {/* Macro Breakdown */}
            <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl space-y-1 border border-slate-200 dark:border-slate-700 shadow-xs">
                <span className="text-slate-500 dark:text-slate-400">🥩 {isEn ? 'Protein:' : 'Белки:'}</span>
                <div className="text-base font-bold text-blue-600 dark:text-blue-400">
                  {effectiveProtein} {isEn ? 'g' : 'г'} <span className="text-[11px] text-slate-500 dark:text-slate-400">({(effectiveProtein / currentWeight).toFixed(1)} {isEn ? 'g/kg' : 'г/кг'})</span>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl space-y-1 border border-slate-200 dark:border-slate-700 shadow-xs">
                <span className="text-slate-500 dark:text-slate-400">🥑 {isEn ? 'Fats:' : 'Жиры:'}</span>
                <div className="text-base font-bold text-amber-600 dark:text-amber-400">
                  {effectiveFat} {isEn ? 'g' : 'г'} <span className="text-[11px] text-slate-500 dark:text-slate-400">(28%)</span>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl space-y-1 border border-slate-200 dark:border-slate-700 shadow-xs">
                <span className="text-slate-500 dark:text-slate-400">🌾 {isEn ? 'Carbs:' : 'Углеводы:'}</span>
                <div className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                  {effectiveCarbs} {isEn ? 'g' : 'г'}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-200/60 dark:border-transparent">
              <span className="flex items-center gap-1.5">
                <Droplets className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                <span>{isEn ? 'Water Goal:' : 'Норма воды:'}</span>
              </span>
              <strong className="text-blue-600 dark:text-blue-300">{(effectiveWater / 1000).toFixed(1)} {isEn ? 'L/day' : 'л/день'}</strong>
            </div>

            {/* Warning if too low */}
            {isTooLowCalories && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>
                  {isEn
                    ? `Warning: calorie intake below ${gender === 'female' ? 1200 : 1500} kcal is not recommended without direct medical supervision.`
                    : `Внимание: калорийность ниже ${gender === 'female' ? 1200 : 1500} ккал не рекомендуется без прямого медицинского наблюдения.`}
                </span>
              </div>
            )}

            {/* Save Button */}
            <button
              type="button"
              onClick={handleSave}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-extrabold text-sm shadow-lg transition flex items-center justify-center gap-2"
            >
              {savedSuccess ? (
                <>
                  <Check className="w-5 h-5 text-white" />
                  <span>{isEn ? 'Goals saved successfully!' : 'Цели успешно сохранены!'}</span>
                </>
              ) : (
                <>
                  <Target className="w-5 h-5" />
                  <span>{isEn ? 'Save New Goals' : 'Сохранить новые цели'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
