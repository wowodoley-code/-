import React, { useState, useEffect, useRef } from 'react';
import {
  Flame,
  Utensils,
  Scale,
  BarChart3,
  Target,
  Sparkles,
  Bot,
  Plus,
  Droplets,
  Calendar,
  BookOpen,
  ChefHat,
  HeartHandshake,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  CalorieGoal,
  MealRecord,
  WeightRecord,
  WaterRecord,
  SportActivityLog,
  UserProfile,
  CalorieMealType,
  MealFoodItem,
  SmartFridgeRecipe,
  WhatToEatRecommendation,
  UserSubscription,
  PlanConfig,
} from '../../types';
import {
  loadCalorieGoal,
  saveCalorieGoal,
  loadMealRecords,
  saveMealRecord,
  deleteMealRecord,
  loadWeightRecords,
  saveWeightRecord,
  deleteWeightRecord,
  loadTodayWater,
  addWaterMl,
  loadSportActivities,
  deleteSportActivity,
  loadWaterRecords,
  deleteWaterRecord,
} from './calorieStorage';
import { useTranslation } from '../../i18n/LanguageContext';
import { CalorieTodayView } from './CalorieTodayView';
import { CalorieDiaryView } from './CalorieDiaryView';
import { CalorieMealsView } from './CalorieMealsView';
import { CalorieWeightView } from './CalorieWeightView';
import { CalorieStatsView } from './CalorieStatsView';
import { CalorieGoalsView } from './CalorieGoalsView';
import { CalorieAIChatView } from './CalorieAIChatView';
import { AddMealModal } from './modals/AddMealModal';
import { AddWeightModal } from './modals/AddWeightModal';
import { AddWaterModal } from './modals/AddWaterModal';
import { AddSportModal } from './modals/AddSportModal';
import { AIDietPlanModal } from './modals/AIDietPlanModal';
import { SmartFridgeModal } from './modals/SmartFridgeModal';
import { WhatToEatModal } from './modals/WhatToEatModal';
import { FoodReferenceItem } from '../../data/foodReferenceDatabase';

interface CalorieControlViewProps {
  sportActivities?: SportActivityLog[];
  userProfile?: UserProfile;
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
  initialSubTab?: 'today' | 'diary' | 'meals' | 'weight' | 'stats' | 'goals' | 'aichat';
  onOpenSportCalculator?: () => void;
  openAddMealTrigger?: number;
  onAddFoodToDiary?: (food: any) => void;
}

export const CalorieControlView: React.FC<CalorieControlViewProps> = ({
  sportActivities: initialSportActivities = [],
  userProfile,
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
  initialSubTab = 'today',
  onOpenSportCalculator,
  openAddMealTrigger,
  onAddFoodToDiary,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [subTab, setSubTab] = useState<'today' | 'diary' | 'meals' | 'weight' | 'stats' | 'goals' | 'aichat'>(initialSubTab);

  // Core Reactive States
  const [calorieGoal, setCalorieGoal] = useState<CalorieGoal>(loadCalorieGoal());
  const [meals, setMeals] = useState<MealRecord[]>(loadMealRecords());
  const [weightRecords, setWeightRecords] = useState<WeightRecord[]>(loadWeightRecords());
  const [todayWaterMl, setTodayWaterMl] = useState<number>(loadTodayWater());
  const [waterRecords, setWaterRecords] = useState<WaterRecord[]>(loadWaterRecords());
  const [sportActivities, setSportActivities] = useState<SportActivityLog[]>(() => {
    const loaded = loadSportActivities();
    return loaded.length > 0 ? loaded : initialSportActivities;
  });

  // Modals Visibility
  const [isAddMealOpen, setIsAddMealOpen] = useState(false);
  const [activeMealTypeForModal, setActiveMealTypeForModal] = useState<CalorieMealType>('breakfast');
  const [isAddWeightOpen, setIsAddWeightOpen] = useState(false);
  const [isAddWaterOpen, setIsAddWaterOpen] = useState(false);
  const [isAddSportOpen, setIsAddSportOpen] = useState(false);
  const [isAIDietPlanOpen, setIsAIDietPlanOpen] = useState(false);
  const [isSmartFridgeOpen, setIsSmartFridgeOpen] = useState(false);
  const [isWhatToEatOpen, setIsWhatToEatOpen] = useState(false);

  // Sub-tabs scrollable navigation ref and scroll handlers
  const subTabsNavRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isDraggingSubTabs, setIsDraggingSubTabs] = useState(false);
  const dragStartXRef = useRef(0);
  const dragScrollLeftRef = useRef(0);
  const hasDraggedRef = useRef(false);

  const checkSubTabsScroll = () => {
    const el = subTabsNavRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 6);
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 6);
  };

  const scrollSubTabs = (direction: 'left' | 'right') => {
    const el = subTabsNavRef.current;
    if (!el) return;
    const step = Math.max(160, Math.floor(el.clientWidth * 0.65));
    el.scrollBy({
      left: direction === 'left' ? -step : step,
      behavior: 'smooth',
    });
    setTimeout(checkSubTabsScroll, 320);
  };

  useEffect(() => {
    const el = subTabsNavRef.current;
    if (!el) return;

    checkSubTabsScroll();

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
        checkSubTabsScroll();
      } else if (Math.abs(e.deltaX) > 0) {
        checkSubTabsScroll();
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('scroll', checkSubTabsScroll, { passive: true });
    window.addEventListener('resize', checkSubTabsScroll);

    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('scroll', checkSubTabsScroll);
      window.removeEventListener('resize', checkSubTabsScroll);
    };
  }, []);

  const handleSubTabsMouseDown = (e: React.MouseEvent) => {
    const el = subTabsNavRef.current;
    if (!el) return;
    setIsDraggingSubTabs(true);
    hasDraggedRef.current = false;
    dragStartXRef.current = e.pageX;
    dragScrollLeftRef.current = el.scrollLeft;
  };

  useEffect(() => {
    if (!isDraggingSubTabs) return;

    const handleGlobalMouseMove = (e: MouseEvent) => {
      const el = subTabsNavRef.current;
      if (!el) return;
      const delta = e.pageX - dragStartXRef.current;
      if (Math.abs(delta) > 4) {
        hasDraggedRef.current = true;
      }
      el.scrollLeft = dragScrollLeftRef.current - delta;
      checkSubTabsScroll();
    };

    const handleGlobalMouseUp = () => {
      setIsDraggingSubTabs(false);
      if (hasDraggedRef.current) {
        setTimeout(() => {
          hasDraggedRef.current = false;
        }, 80);
      }
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [isDraggingSubTabs]);

  // Open Add Meal Modal when triggered externally (e.g. from FAB plus button)
  useEffect(() => {
    if (openAddMealTrigger && openAddMealTrigger > 0) {
      const hour = new Date().getHours();
      let defaultMealType: CalorieMealType = 'lunch';
      if (hour >= 5 && hour < 12) defaultMealType = 'breakfast';
      else if (hour >= 12 && hour < 17) defaultMealType = 'lunch';
      else if (hour >= 17 && hour < 22) defaultMealType = 'dinner';
      else defaultMealType = 'snack';

      setActiveMealTypeForModal(defaultMealType);
      setIsAddMealOpen(true);
    }
  }, [openAddMealTrigger]);

  // Sync state on load
  useEffect(() => {
    setCalorieGoal(loadCalorieGoal());
    setMeals(loadMealRecords());
    setWeightRecords(loadWeightRecords());
    setTodayWaterMl(loadTodayWater());
    setWaterRecords(loadWaterRecords());
    setSportActivities(loadSportActivities());
  }, []);

  // Today's aggregate calculation
  const todayStr = new Date().toISOString().slice(0, 10);
  const safeMeals = meals || [];
  const todayMeals = safeMeals.filter((m) => m && (m.date === todayStr || m.timestamp?.startsWith(todayStr)));
  const consumedCalories = todayMeals.reduce((s, m) => s + (m.totalCalories || 0), 0);
  const consumedCarbs = todayMeals.reduce((s, m) => s + (m.totalCarbs || 0), 0);
  const consumedProtein = todayMeals.reduce((s, m) => s + (m.totalProtein || 0), 0);
  const consumedFat = todayMeals.reduce((s, m) => s + (m.totalFat || 0), 0);

  const targetCal = calorieGoal?.targetCalories || 1850;
  const targetCarbsVal = calorieGoal?.targetCarbsGrams || 180;
  const targetProteinVal = calorieGoal?.targetProteinGrams || 90;
  const targetFatVal = calorieGoal?.targetFatGrams || 60;

  const remainingCalories = Math.max(0, targetCal - consumedCalories);
  const remainingCarbs = Math.max(0, targetCarbsVal - consumedCarbs);
  const remainingProtein = Math.max(0, targetProteinVal - consumedProtein);
  const remainingFat = Math.max(0, targetFatVal - consumedFat);

  // Handlers
  const handleSaveMeal = (newMeal: MealRecord) => {
    saveMealRecord(newMeal);
    setMeals(loadMealRecords());

    if (onAddFoodToDiary) {
      const summary = newMeal.items.map((i) => `${i.name} (${i.weightGrams}г)`).join(', ');
      onAddFoodToDiary({
        foodName: newMeal.title || summary || 'Прием пищи',
        name: newMeal.title || summary || 'Прием пищи',
        dishComposition: summary || newMeal.title || undefined,
        notes: newMeal.notes || summary || undefined,
        totalCarbs: newMeal.totalCarbs,
        carbsGrams: newMeal.totalCarbs,
        totalXE: newMeal.totalXE,
        breadUnits: newMeal.totalXE,
        totalCalories: newMeal.totalCalories,
        calories: newMeal.totalCalories,
        mealType: newMeal.mealType || 'lunch',
        items: newMeal.items.map((i) => ({
          name: i.name,
          weightGrams: i.weightGrams,
          carbs: i.carbs,
          xe: i.xe,
          calories: i.calories,
        })),
        timestamp: newMeal.timestamp,
      });
    }
  };

  const handleDeleteMeal = (id: string) => {
    deleteMealRecord(id);
    setMeals(loadMealRecords());
  };

  const handleSaveWeight = (weight: number, date: string, note?: string, updatedStartWeight?: number) => {
    const rec: WeightRecord = {
      id: `w_${Date.now()}`,
      weightKg: weight,
      date,
      note,
      timestamp: new Date().toISOString(),
    };
    saveWeightRecord(rec);
    setWeightRecords(loadWeightRecords());

    // Sync goal startWeightKg and currentWeightKg
    const shouldUpdateStart = updatedStartWeight !== undefined && updatedStartWeight > 0 && updatedStartWeight !== calorieGoal.startWeightKg;
    const shouldUpdateCurrent = weight !== calorieGoal.currentWeightKg;

    if (shouldUpdateStart || shouldUpdateCurrent) {
      const updatedGoal: CalorieGoal = {
        ...calorieGoal,
        startWeightKg: shouldUpdateStart ? updatedStartWeight! : calorieGoal.startWeightKg,
        currentWeightKg: weight,
        updatedAt: new Date().toISOString(),
      };
      saveCalorieGoal(updatedGoal);
      setCalorieGoal(updatedGoal);
    }
  };

  const handleDeleteWeight = (id: string) => {
    deleteWeightRecord(id);
    setWeightRecords(loadWeightRecords());
  };

  const handleDeleteSport = (id: string) => {
    const updated = deleteSportActivity(id);
    setSportActivities(updated);
  };

  const handleAddWater = (amountMl: number) => {
    const updated = addWaterMl(amountMl);
    setTodayWaterMl(updated);
    setWaterRecords(loadWaterRecords());
  };

  const handleDeleteWater = (id: string) => {
    const updated = deleteWaterRecord(id);
    setWaterRecords(updated);
    setTodayWaterMl(loadTodayWater());
  };

  const handleSaveGoal = (updatedGoal: CalorieGoal) => {
    saveCalorieGoal(updatedGoal);
    setCalorieGoal(updatedGoal);
  };

  // Add from Catalog directly
  const handleAddFoodFromCatalog = (food: FoodReferenceItem, weightGrams: number, mealType: CalorieMealType) => {
    const carbs = Number(((food.carbs_per_100g * weightGrams) / 100).toFixed(1));
    const calories = Math.round((food.kcal_per_100g * weightGrams) / 100);
    const protein = Number(((food.protein_per_100g * weightGrams) / 100).toFixed(1));
    const fat = Number(((food.fat_per_100g * weightGrams) / 100).toFixed(1));
    const xe = Number((carbs / 12).toFixed(1));

    const item: MealFoodItem = {
      id: `item_${Date.now()}`,
      name: food.name,
      weightGrams,
      calories,
      carbs,
      protein,
      fat,
      xe,
      isEstimated: false,
    };

    const newMeal: MealRecord = {
      id: `meal_${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      mealType,
      items: [item],
      totalCalories: calories,
      totalProtein: protein,
      totalFat: fat,
      totalCarbs: carbs,
      totalFiber: 0,
      totalXE: xe,
      timestamp: new Date().toISOString(),
    };

    saveMealRecord(newMeal);
    setMeals(loadMealRecords());

    if (onAddFoodToDiary) {
      onAddFoodToDiary({
        foodName: `${food.name} (${weightGrams}г)`,
        name: `${food.name} (${weightGrams}г)`,
        dishComposition: `${food.name} (${weightGrams}г)`,
        totalCarbs: carbs,
        carbsGrams: carbs,
        totalXE: xe,
        breadUnits: xe,
        totalCalories: calories,
        calories: calories,
        mealType,
        items: [
          {
            name: `${food.name} (${weightGrams}г)`,
            weightGrams,
            carbs,
            xe,
            calories,
          },
        ],
        timestamp: newMeal.timestamp,
      });
    }
  };

  // Add Recipe from Smart Fridge
  const handleCookSmartFridgeRecipe = (recipe: SmartFridgeRecipe) => {
    const items: MealFoodItem[] = (recipe.ingredientsUsed || []).map((ing, idx) => ({
      id: `fr_ing_${Date.now()}_${idx}`,
      name: ing,
      weightGrams: 100,
      calories: Math.round(recipe.calories / Math.max(1, recipe.ingredientsUsed.length)),
      carbs: Number((recipe.carbs / Math.max(1, recipe.ingredientsUsed.length)).toFixed(1)),
      protein: Number((recipe.protein / Math.max(1, recipe.ingredientsUsed.length)).toFixed(1)),
      fat: Number((recipe.fat / Math.max(1, recipe.ingredientsUsed.length)).toFixed(1)),
      xe: Number((recipe.xe / Math.max(1, recipe.ingredientsUsed.length)).toFixed(1)),
      isEstimated: true,
    }));

    const newMeal: MealRecord = {
      id: `meal_fridge_${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      mealType: 'lunch',
      title: recipe.title,
      items,
      totalCalories: recipe.calories,
      totalProtein: recipe.protein,
      totalFat: recipe.fat,
      totalCarbs: recipe.carbs,
      totalFiber: recipe.fiber || 0,
      totalXE: recipe.xe,
      notes: recipe.diabetesTips || recipe.description,
      timestamp: new Date().toISOString(),
    };
    saveMealRecord(newMeal);
    setMeals(loadMealRecords());

    if (onAddFoodToDiary) {
      const summary = items.map((i) => `${i.name} (100г)`).join(', ');
      onAddFoodToDiary({
        foodName: recipe.title,
        name: recipe.title,
        dishComposition: summary || recipe.title,
        notes: recipe.diabetesTips || recipe.description,
        totalCarbs: recipe.carbs,
        carbsGrams: recipe.carbs,
        totalXE: recipe.xe,
        breadUnits: recipe.xe,
        totalCalories: recipe.calories,
        calories: recipe.calories,
        mealType: 'lunch',
        items: items.map((i) => ({
          name: i.name,
          weightGrams: i.weightGrams,
          carbs: i.carbs,
          xe: i.xe,
          calories: i.calories,
        })),
        timestamp: newMeal.timestamp,
      });
    }

    setIsSmartFridgeOpen(false);
  };

  // Add from AI Diet Plan
  const handleAddPlanMeal = (
    name: string,
    items: MealFoodItem[],
    calories: number,
    carbs: number,
    xe: number,
    protein: number,
    fat: number
  ) => {
    const newMeal: MealRecord = {
      id: `meal_plan_${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      mealType: 'dinner',
      title: name,
      items: items.length > 0 ? items : [{
        id: `it_${Date.now()}`,
        name,
        weightGrams: 250,
        calories,
        carbs,
        protein,
        fat,
        xe,
        isEstimated: true,
      }],
      totalCalories: calories,
      totalProtein: protein,
      totalFat: fat,
      totalCarbs: carbs,
      totalFiber: 0,
      totalXE: xe,
      timestamp: new Date().toISOString(),
    };
    saveMealRecord(newMeal);
    setMeals(loadMealRecords());
  };

  // Add from What to eat recommendation
  const handleAddWhatToEatRecommendation = (rec: WhatToEatRecommendation) => {
    const newMeal: MealRecord = {
      id: `meal_rec_${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      mealType: rec.mealType || 'snack',
      title: rec.title,
      items: (rec.ingredients || []).length > 0
        ? rec.ingredients.map((ing, idx) => ({
            id: `rec_item_${Date.now()}_${idx}`,
            name: ing,
            weightGrams: 100,
            calories: Math.round(rec.calories / Math.max(1, rec.ingredients.length)),
            carbs: Number((rec.carbs / Math.max(1, rec.ingredients.length)).toFixed(1)),
            protein: Number((rec.protein / Math.max(1, rec.ingredients.length)).toFixed(1)),
            fat: Number((rec.fat / Math.max(1, rec.ingredients.length)).toFixed(1)),
            xe: Number((rec.xe / Math.max(1, rec.ingredients.length)).toFixed(1)),
            isEstimated: true,
          }))
        : [{
            id: `rec_${Date.now()}`,
            name: rec.title,
            weightGrams: 200,
            calories: rec.calories,
            carbs: rec.carbs,
            protein: rec.protein,
            fat: rec.fat,
            xe: rec.xe,
            isEstimated: true,
          }],
      totalCalories: rec.calories,
      totalProtein: rec.protein,
      totalFat: rec.fat,
      totalCarbs: rec.carbs,
      totalFiber: 0,
      totalXE: rec.xe,
      notes: rec.whyRecommended,
      timestamp: new Date().toISOString(),
    };
    saveMealRecord(newMeal);
    setMeals(loadMealRecords());
    setIsWhatToEatOpen(false);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-rose-600 text-white flex items-center justify-center shadow-lg shadow-orange-500/20">
            <Flame className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                {isEn ? 'Calorie & Weight Control' : 'Контроль калорий и веса'}
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn 
                ? 'Energy balance, PFC tracking, weight dynamics & physical activity' 
                : 'Баланс энергии, учет БЖУ, динамика веса и связь с активностью'}
            </p>
          </div>
        </div>

        {/* Global Quick Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubTab('diary')}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border font-bold text-xs transition shadow-xs ${
              subTab === 'diary'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-transparent'
                : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            }`}
          >
            <BookOpen className="w-4 h-4 text-orange-500" />
            <span>{isEn ? 'History' : 'История'}</span>
          </button>

          <button
            onClick={() => {
              setActiveMealTypeForModal('lunch');
              setIsAddMealOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-95 text-white font-bold text-xs shadow-md transition"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Log Food' : 'Записать еду'}</span>
          </button>

          <button
            onClick={() => setIsAddWeightOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-bold text-xs transition"
          >
            <Scale className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <span>{isEn ? 'Weight' : 'Вес'}</span>
          </button>
        </div>
      </div>

      {/* Modern Sub-tabs Navigation in a single unified row */}
      <div className="w-full flex items-center gap-1 sm:gap-2 py-1.5 border-b border-slate-200/80 dark:border-slate-800">
        {/* Left Arrow in line with buttons */}
        <button
          type="button"
          id="calorie-subtabs-scroll-left-btn"
          onClick={() => scrollSubTabs('left')}
          disabled={!canScrollLeft}
          title={isEn ? 'Scroll tabs left' : 'Прокрутить вкладки влево'}
          aria-label={isEn ? 'Scroll left' : 'Прокрутить влево'}
          className={`shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-all ${
            canScrollLeft
              ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-teal-600 dark:text-teal-400 border border-slate-200 dark:border-slate-700 shadow-sm active:scale-95 cursor-pointer'
              : 'opacity-25 text-slate-400 dark:text-slate-600 border border-transparent cursor-not-allowed'
          }`}
        >
          <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
        </button>

        {/* Scrollable Sub-tabs */}
        <div
          ref={subTabsNavRef}
          onMouseDown={handleSubTabsMouseDown}
          onClickCapture={(e) => {
            if (hasDraggedRef.current) {
              e.stopPropagation();
              e.preventDefault();
            }
          }}
          className={`flex-1 min-w-0 flex items-center justify-start md:justify-center gap-2 overflow-x-auto py-1 no-scrollbar text-xs font-bold overscroll-x-auto ${
            isDraggingSubTabs ? 'cursor-grabbing select-none' : 'cursor-grab'
          }`}
          style={{
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            WebkitOverflowScrolling: 'touch',
            touchAction: 'pan-x',
            overscrollBehaviorX: 'auto',
          }}
        >
          {[
            { id: 'today', label: isEn ? 'Today' : 'Сегодня', icon: Flame },
            { id: 'diary', label: isEn ? 'History Log' : 'История событий', icon: BookOpen },
            { id: 'meals', label: isEn ? 'Food Database' : 'База продуктов', icon: Utensils },
            { id: 'weight', label: isEn ? 'Weight & Trend' : 'Вес и тренд', icon: Scale },
            { id: 'stats', label: isEn ? 'Analytics' : 'Аналитика', icon: BarChart3 },
            { id: 'goals', label: isEn ? 'Goals & BMR' : 'Цели и BMR', icon: Target },
            { id: 'aichat', label: isEn ? 'AI Dietitian' : 'ИИ-Диетолог', icon: Bot },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = subTab === tab.id;
            return (
              <button
                key={tab.id}
                data-subtab-active={isActive ? 'true' : 'false'}
                onClick={() => setSubTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl whitespace-nowrap transition-all duration-200 cursor-pointer shrink-0 select-none ${
                  isActive
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 shadow-lg shadow-emerald-500/25 ring-2 ring-emerald-400/60 font-black scale-[1.03]'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/90 dark:hover:bg-slate-700/80 hover:text-slate-900 dark:hover:text-white border border-slate-200/70 dark:border-slate-700/60'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-slate-950 stroke-[2.5]' : 'text-slate-500 dark:text-slate-400'}`} />
                <span>{tab.label}</span>
                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse ml-0.5" />
                )}
              </button>
            );
          })}
        </div>

        {/* Right Arrow in line with buttons */}
        <button
          type="button"
          id="calorie-subtabs-scroll-right-btn"
          onClick={() => scrollSubTabs('right')}
          disabled={!canScrollRight}
          title="Прокрутить вкладки вправо"
          aria-label="Прокрутить вправо"
          className={`shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center transition-all ${
            canScrollRight
              ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-teal-600 dark:text-teal-400 border border-slate-200 dark:border-slate-700 shadow-sm active:scale-95 cursor-pointer'
              : 'opacity-25 text-slate-400 dark:text-slate-600 border border-transparent cursor-not-allowed'
          }`}
        >
          <ChevronRight className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>

      {/* Main Tab Content */}
      <div className="pt-2">
        {subTab === 'today' && (
          <CalorieTodayView
            calorieGoal={calorieGoal}
            meals={meals}
            weightRecords={weightRecords}
            sportActivities={sportActivities}
            todayWaterMl={todayWaterMl}
            onOpenAddMeal={(mealType) => {
              setActiveMealTypeForModal(mealType);
              setIsAddMealOpen(true);
            }}
            onOpenAddWeight={() => setIsAddWeightOpen(true)}
            onOpenAddWater={() => setIsAddWaterOpen(true)}
            onOpenSport={() => setIsAddSportOpen(true)}
            onQuickAddWater={handleAddWater}
            onAddWater={handleAddWater}
            onDeleteMeal={handleDeleteMeal}
            onOpenWhatToEat={() => setIsWhatToEatOpen(true)}
            onOpenAIDietPlan={() => setIsAIDietPlanOpen(true)}
            onOpenSmartFridge={() => setIsSmartFridgeOpen(true)}
          />
        )}

        {subTab === 'diary' && (
          <CalorieDiaryView
            calorieGoal={calorieGoal}
            meals={meals}
            weightRecords={weightRecords}
            sportActivities={sportActivities}
            waterRecords={waterRecords}
            onOpenAddMeal={(mealType) => {
              setActiveMealTypeForModal(mealType || 'lunch');
              setIsAddMealOpen(true);
            }}
            onOpenAddWeight={() => setIsAddWeightOpen(true)}
            onOpenAddSport={() => setIsAddSportOpen(true)}
            onOpenAddWater={() => setIsAddWaterOpen(true)}
            onDeleteMeal={handleDeleteMeal}
            onDeleteWeight={handleDeleteWeight}
            onDeleteSport={handleDeleteSport}
            onDeleteWater={handleDeleteWater}
          />
        )}

        {subTab === 'meals' && (
          <CalorieMealsView
            calorieGoal={calorieGoal}
            onSelectFoodToAdd={handleAddFoodFromCatalog}
            onOpenSmartFridge={() => setIsSmartFridgeOpen(true)}
            onOpenAIDietPlan={() => setIsAIDietPlanOpen(true)}
            onOpenWhatToEat={() => setIsWhatToEatOpen(true)}
          />
        )}

        {subTab === 'weight' && (
          <CalorieWeightView
            calorieGoal={calorieGoal}
            weightRecords={weightRecords}
            onOpenAddWeight={() => setIsAddWeightOpen(true)}
            onDeleteWeight={handleDeleteWeight}
          />
        )}

        {subTab === 'stats' && (
          <CalorieStatsView
            calorieGoal={calorieGoal}
            meals={meals}
            weightRecords={weightRecords}
            activities={sportActivities}
            userProfile={userProfile}
            subscription={subscription}
            plansConfig={plansConfig}
            onOpenSubscriptionModal={onOpenSubscriptionModal}
          />
        )}

        {subTab === 'goals' && (
          <CalorieGoalsView
            calorieGoal={calorieGoal}
            onSaveGoal={handleSaveGoal}
          />
        )}

        {subTab === 'aichat' && (
          <CalorieAIChatView
            calorieGoal={calorieGoal}
            meals={meals}
            weightRecords={weightRecords}
            userProfile={userProfile}
            subscription={subscription}
            plansConfig={plansConfig}
            onOpenSubscriptionModal={onOpenSubscriptionModal}
          />
        )}
      </div>

      {/* Required Clinical / Information Safety Disclaimer */}
      <div className="mt-8 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-500 dark:text-slate-400">
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <div>
          <strong className="text-slate-700 dark:text-slate-300">{isEn ? 'Important:' : 'Важно:'}</strong> {isEn
            ? 'Calorie calculations, PFC metrics, and DiabaAI recommendations are for informational purposes and do not replace consultation with a licensed endocrinologist or dietitian.'
            : 'Расчеты калорийности, БЖУ и рекомендации DiabaAI носят информационно-справочный характер и не заменяют консультацию лечащего врача-эндокринолога или диетолога.'
          }
        </div>
      </div>

      {/* Modals */}
      <AddMealModal
        isOpen={isAddMealOpen}
        onClose={() => setIsAddMealOpen(false)}
        onSaveMeal={handleSaveMeal}
        initialMealType={activeMealTypeForModal}
      />

      <AddWeightModal
        isOpen={isAddWeightOpen}
        onClose={() => setIsAddWeightOpen(false)}
        onSaveWeight={handleSaveWeight}
        lastWeight={weightRecords.length > 0 ? weightRecords[0].weightKg : calorieGoal.currentWeightKg}
        startWeight={calorieGoal.startWeightKg || 80.0}
      />

      <AddWaterModal
        isOpen={isAddWaterOpen}
        onClose={() => setIsAddWaterOpen(false)}
        targetWaterMl={calorieGoal.targetWaterMl || 2400}
        currentWaterMl={todayWaterMl}
        onWaterUpdated={(newTotal) => {
          setTodayWaterMl(newTotal);
          setWaterRecords(loadWaterRecords());
        }}
      />

      <AddSportModal
        isOpen={isAddSportOpen}
        onClose={() => setIsAddSportOpen(false)}
        userWeightKg={weightRecords.length > 0 ? weightRecords[0].weightKg : calorieGoal.currentWeightKg}
        onSportUpdated={(updatedList) => setSportActivities(updatedList)}
        onOpenFullSportCalculator={onOpenSportCalculator}
      />

      <AIDietPlanModal
        isOpen={isAIDietPlanOpen}
        onClose={() => setIsAIDietPlanOpen(false)}
        calorieGoal={calorieGoal}
        onAddPlanMealToDiary={handleAddPlanMeal}
      />

      <SmartFridgeModal
        isOpen={isSmartFridgeOpen}
        onClose={() => setIsSmartFridgeOpen(false)}
        calorieGoal={calorieGoal}
        remainingCalories={remainingCalories}
        remainingCarbs={remainingCarbs}
        onCookRecipe={handleCookSmartFridgeRecipe}
      />

      <WhatToEatModal
        isOpen={isWhatToEatOpen}
        onClose={() => setIsWhatToEatOpen(false)}
        calorieGoal={calorieGoal}
        remainingCalories={remainingCalories}
        remainingCarbs={remainingCarbs}
        remainingProtein={remainingProtein}
        remainingFat={remainingFat}
        onAddRecommendationToDiary={handleAddWhatToEatRecommendation}
      />
    </div>
  );
};
