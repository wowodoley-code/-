import React, { useState, useEffect, useMemo } from 'react';
import { 
  GlucoseReading, 
  FoodLog, 
  InsulinLog,
  UserProfile, 
  DiabetesType,
  MedicationItem,
  MedicationLog,
  WellbeingLog
} from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';
import { 
  Activity, 
  Utensils, 
  Dumbbell, 
  Sparkles, 
  ShieldCheck, 
  Heart, 
  Calendar as CalendarIcon, 
  BarChart3, 
  BookOpen, 
  Bell, 
  Plus, 
  ChevronRight, 
  CheckCircle2, 
  Clock, 
  Flame, 
  Scale,
  Sun,
  Moon,
  Calculator
} from 'lucide-react';
import { Type2GlucoseView } from './Type2GlucoseView';
import { Type2FoodView } from './Type2FoodView';
import { Type2ActivityView } from './Type2ActivityView';
import { Type2WeightView } from './Type2WeightView';
import { Type2MedicationsView } from './Type2MedicationsView';
import { Type2WellbeingView } from './Type2WellbeingView';
import { Type2StatsView } from './Type2StatsView';
import { Type2CalendarView } from './Type2CalendarView';
import { Type2MaterialsView } from './Type2MaterialsView';
import { Type2RemindersView } from './Type2RemindersView';
import { MedicationDosingCalculatorModal } from '../medications/MedicationDosingCalculatorModal';

import { loadWeightRecords, loadSportActivities } from '../calories/calorieStorage';
import { 
  loadMedications, 
  loadMedicationLogs, 
  loadWellbeingLogs,
  addMedicationLog 
} from '../../services/type2StorageService';

interface Type2DashboardViewProps {
  profile: UserProfile;
  glucoseReadings: GlucoseReading[];
  onAddGlucose: (reading: Omit<GlucoseReading, 'id'>) => void;
  onDeleteGlucose?: (id: string) => void;
  foodLogs: FoodLog[];
  onAddFood: (food: Omit<FoodLog, 'id'>) => void;
  onDeleteFood?: (id: string) => void;
  onUpdateProfile?: (profile: UserProfile) => void;
  insulinLogs?: InsulinLog[];
  initialSubTab?: string;
  isLight?: boolean;
}

export type Type2SubTab = 
  | 'my_day' 
  | 'glucose' 
  | 'food' 
  | 'activity' 
  | 'weight' 
  | 'medications' 
  | 'stats' 
  | 'calendar' 
  | 'materials' 
  | 'wellbeing' 
  | 'reminders';

export const Type2DashboardView: React.FC<Type2DashboardViewProps> = ({
  profile,
  glucoseReadings,
  onAddGlucose,
  onDeleteGlucose,
  foodLogs,
  onAddFood,
  onDeleteFood,
  onUpdateProfile,
  insulinLogs = [],
  initialSubTab = 'my_day',
  isLight = false,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  const [activeSubTab, setActiveSubTab] = useState<Type2SubTab>((initialSubTab as Type2SubTab) || 'my_day');
  const [showCalculatorModal, setShowCalculatorModal] = useState(false);

  // Load secondary data
  const [weights, setWeights] = useState(() => loadWeightRecords());
  const [activities, setActivities] = useState(() => loadSportActivities());
  const [meds, setMeds] = useState(() => loadMedications());
  const [medLogs, setMedLogs] = useState(() => loadMedicationLogs());
  const [wellbeingLogs, setWellbeingLogs] = useState(() => loadWellbeingLogs());

  // Listen to cross-module storage updates
  useEffect(() => {
    const handleSync = () => {
      setWeights(loadWeightRecords());
      setActivities(loadSportActivities());
      setMeds(loadMedications());
      setMedLogs(loadMedicationLogs());
      setWellbeingLogs(loadWellbeingLogs());
    };

    window.addEventListener('storage', handleSync);
    window.addEventListener('diaba:weights-changed', handleSync);
    window.addEventListener('diaba:sport-activities-changed', handleSync);
    window.addEventListener('diaba:type2-medications-changed', handleSync);
    window.addEventListener('diaba:type2-med-logs-changed', handleSync);
    window.addEventListener('diaba:type2-wellbeing-changed', handleSync);

    return () => {
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('diaba:weights-changed', handleSync);
      window.removeEventListener('diaba:sport-activities-changed', handleSync);
      window.removeEventListener('diaba:type2-medications-changed', handleSync);
      window.removeEventListener('diaba:type2-med-logs-changed', handleSync);
      window.removeEventListener('diaba:type2-wellbeing-changed', handleSync);
    };
  }, []);

  const todayStr = new Date().toISOString().slice(0, 10);

  // Today's specific metrics
  const todayReadings = useMemo(() => {
    return glucoseReadings
      .filter((r) => r.timestamp.startsWith(todayStr))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [glucoseReadings, todayStr]);

  const latestReading = todayReadings[0] || glucoseReadings[0];

  const todayFoods = useMemo(() => {
    return foodLogs.filter((f) => f.timestamp.startsWith(todayStr));
  }, [foodLogs, todayStr]);

  const todayFoodTotals = useMemo(() => {
    let xe = 0;
    let carbs = 0;
    let kcal = 0;
    todayFoods.forEach((f) => {
      xe += f.totalXE ?? f.breadUnits ?? ((f.carbsGrams || 0) / 12);
      carbs += f.totalCarbs ?? f.carbsGrams ?? 0;
      kcal += f.totalCalories ?? f.calories ?? 0;
    });
    return {
      count: todayFoods.length,
      xe: parseFloat(xe.toFixed(1)),
      carbs: parseFloat(carbs.toFixed(1)),
      kcal,
    };
  }, [todayFoods]);

  const todayActivities = useMemo(() => {
    return activities.filter((a) => (a.date ? a.date === todayStr : a.timestamp?.startsWith(todayStr)));
  }, [activities, todayStr]);

  const todayActivityTotals = useMemo(() => {
    const min = todayActivities.reduce((acc, a) => acc + (a.durationMinutes || 0), 0);
    const kcal = todayActivities.reduce((acc, a) => acc + (a.burnedCalories || 0), 0);
    const steps = todayActivities.reduce((acc, a) => acc + (a.steps || 0), 0);
    return { min, kcal, steps, count: todayActivities.length };
  }, [todayActivities]);

  const todayTakenMedsCount = useMemo(() => {
    const set = new Set<string>();
    medLogs.forEach((l) => {
      if (l.date === todayStr && l.medicationId) {
        set.add(l.medicationId);
      }
    });
    return set.size;
  }, [medLogs, todayStr]);

  const latestWeight = weights[0]?.weightKg ?? profile.weight ?? 74;

  // Personalized Greeting
  const greetingText = useMemo(() => {
    const hour = new Date().getHours();
    const name = profile.name ? `, ${profile.name}` : '';
    if (hour < 6) return isRu ? `Доброй ночи${name}` : `Good night${name}`;
    if (hour < 12) return isRu ? `Доброе утро${name}` : `Good morning${name}`;
    if (hour < 18) return isRu ? `Добрый день${name}` : `Good afternoon${name}`;
    return isRu ? `Добрый вечер${name}` : `Good evening${name}`;
  }, [profile.name, isRu]);

  // Sub-tabs list
  const subTabs = useMemo(() => [
    { id: 'my_day' as const, labelRu: 'Мой день', labelEn: 'My Day', icon: Sparkles },
    { id: 'glucose' as const, labelRu: 'Глюкоза', labelEn: 'Glucose', icon: Activity },
    { id: 'food' as const, labelRu: 'Питание', labelEn: 'Food', icon: Utensils },
    { id: 'activity' as const, labelRu: 'Активность', labelEn: 'Activity', icon: Dumbbell },
    { id: 'weight' as const, labelRu: 'Вес', labelEn: 'Weight', icon: Scale },
    { id: 'medications' as const, labelRu: 'Лекарства', labelEn: 'Meds', icon: ShieldCheck },
    { id: 'wellbeing' as const, labelRu: 'Самочувствие', labelEn: 'Wellbeing', icon: Heart },
    { id: 'stats' as const, labelRu: 'Статистика', labelEn: 'Stats', icon: BarChart3 },
    { id: 'calendar' as const, labelRu: 'Календарь', labelEn: 'Calendar', icon: CalendarIcon },
    { id: 'materials' as const, labelRu: 'Материалы', labelEn: 'Guides', icon: BookOpen },
    { id: 'reminders' as const, labelRu: 'Напоминания', labelEn: 'Reminders', icon: Bell },
  ], []);

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-12">
      {/* Sub-Navigation Tabs Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar border-b border-slate-200 dark:border-slate-800">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-teal-500 text-slate-950 font-black shadow-md shadow-teal-500/20 ring-2 ring-teal-500/30'
                  : 'bg-white dark:bg-[#0c141d] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800 hover:border-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>{isRu ? tab.labelRu : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* Render Sub View */}
      {activeSubTab === 'my_day' && (
        <div className="space-y-6 animate-fade-in">
          {/* Hero Greeting & Status Banner */}
          <div className="p-6 sm:p-7 rounded-3xl bg-gradient-to-r from-teal-500/20 via-emerald-500/15 to-transparent border border-teal-500/30 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-teal-500 text-slate-950">
                    {isRu ? 'Диабет 2 типа' : 'Type 2 Diabetes'}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {new Date().toLocaleDateString(isRu ? 'ru-RU' : 'en-US', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                    })}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  {greetingText}!
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-xl">
                  {isRu
                    ? 'Ваш ежедневный центр контроля: сахар, питание, лекарства, активность и самочувствие.'
                    : 'Your daily health hub: glucose, meals, meds, activity and wellbeing.'}
                </p>
              </div>

              {/* Quick Actions Bar */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCalculatorModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-slate-950 font-black text-xs transition flex items-center gap-1.5 shadow-md shadow-sky-500/20 cursor-pointer"
                >
                  <Calculator className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>{isRu ? 'Калькулятор дозы (ХЕ и сахар)' : 'Dose Calculator'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('glucose')}
                  className="px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-black text-xs transition flex items-center gap-1.5 shadow-md shadow-teal-500/20 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>{isRu ? 'Замер сахара' : 'Glucose'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('food')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition flex items-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>{isRu ? 'Еда (ХЕ)' : 'Meal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('activity')}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition flex items-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>{isRu ? 'Активность' : 'Activity'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Today's 5 Core Dashboard Cards */}
          <div id="type2-dashboard-cards-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* 1. Glucose Card */}
            <div
              id="type2-glucose-card"
              onClick={() => setActiveSubTab('glucose')}
              className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 shadow-md hover:border-teal-500/40 transition cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
                    <Activity className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    {isRu ? 'Глюкоза' : 'Glucose'}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              {latestReading ? (
                <div className="space-y-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-black text-slate-900 dark:text-white">
                      {latestReading.value.toFixed(1)}
                    </span>
                    <span className="text-xs text-slate-500 font-bold">ммоль/л</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {isRu ? 'Последний замер:' : 'Latest check:'}{' '}
                    {new Date(latestReading.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <span className="text-sm font-bold text-slate-400">
                    {isRu ? 'Замеров сегодня нет' : 'No readings today'}
                  </span>
                  <p className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                    {isRu ? '+ Внести утренний замер' : '+ Add morning check'}
                  </p>
                </div>
              )}
            </div>

            {/* 2. Food Card */}
            <div
              onClick={() => setActiveSubTab('food')}
              className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 shadow-md hover:border-emerald-500/40 transition cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                    <Utensils className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    {isRu ? 'Питание' : 'Nutrition'}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              {todayFoodTotals.count > 0 ? (
                <div className="space-y-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-black text-teal-600 dark:text-teal-400">
                      {todayFoodTotals.xe}
                    </span>
                    <span className="text-xs text-slate-500 font-bold">ХЕ ({todayFoodTotals.carbs}г угл)</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {todayFoodTotals.count} {isRu ? 'приемов пищи' : 'meals'} • ~{todayFoodTotals.kcal} ккал
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <span className="text-sm font-bold text-slate-400">
                    {isRu ? 'Приемов пищи нет' : 'No meals logged'}
                  </span>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    {isRu ? '+ Записать завтрак или перекус' : '+ Log breakfast'}
                  </p>
                </div>
              )}
            </div>

            {/* 3. Activity Card */}
            <div
              onClick={() => setActiveSubTab('activity')}
              className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 shadow-md hover:border-amber-500/40 transition cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                    <Dumbbell className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    {isRu ? 'Активность' : 'Activity'}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              {todayActivityTotals.count > 0 ? (
                <div className="space-y-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-black text-amber-600 dark:text-amber-400">
                      {todayActivityTotals.min}
                    </span>
                    <span className="text-xs text-slate-500 font-bold">мин движения</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    ~{todayActivityTotals.kcal} ккал
                    {todayActivityTotals.steps > 0 && ` • ${todayActivityTotals.steps.toLocaleString()} шагов`}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <span className="text-sm font-bold text-slate-400">
                    {isRu ? 'Нет записей активности' : 'No activity logged'}
                  </span>
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                    {isRu ? '+ Записать прогулку (20-30 мин)' : '+ Log daily walk'}
                  </p>
                </div>
              )}
            </div>

            {/* 4. Medications Card */}
            <div
              onClick={() => setActiveSubTab('medications')}
              className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 shadow-md hover:border-sky-500/40 transition cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    {isRu ? 'Лекарства' : 'Medications'}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              <div className="space-y-1">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">
                    {todayTakenMedsCount} / {meds.length}
                  </span>
                  <span className="text-xs text-slate-500 font-bold">{isRu ? 'принято' : 'taken'}</span>
                </div>
                <p className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold">
                  {isRu ? 'Открыть график приема' : 'View medication schedule'}
                </p>
              </div>
            </div>

            {/* 5. Weight Card */}
            <div
              onClick={() => setActiveSubTab('weight')}
              className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 shadow-md hover:border-blue-500/40 transition cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                    <Scale className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    {isRu ? 'Вес и ИМТ' : 'Weight & BMI'}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              <div className="space-y-1">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">
                    {latestWeight.toFixed(1)}
                  </span>
                  <span className="text-xs text-slate-500 font-bold">кг</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {isRu ? 'Рост' : 'Height'}: {profile.height || 178} см
                </p>
              </div>
            </div>

            {/* 6. Wellbeing Card */}
            <div
              onClick={() => setActiveSubTab('wellbeing')}
              className="p-5 rounded-3xl bg-white dark:bg-[#0c141d] border border-slate-200 dark:border-slate-800 shadow-md hover:border-pink-500/40 transition cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-pink-500/15 text-pink-600 dark:text-pink-400 flex items-center justify-center font-bold">
                    <Heart className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    {isRu ? 'Самочувствие' : 'Wellbeing'}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>

              <div className="space-y-1">
                <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  {wellbeingLogs[0] ? `🙂 ${wellbeingLogs[0].mood}` : (isRu ? 'Как настроение?' : 'How do you feel?')}
                </span>
                <p className="text-[11px] text-pink-600 dark:text-pink-400 font-semibold">
                  {isRu ? '+ Зафиксировать ощущения' : '+ Log mood & symptoms'}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Educational Banner */}
          <div
            onClick={() => setActiveSubTab('materials')}
            className="p-5 rounded-3xl bg-gradient-to-r from-teal-500/10 via-indigo-500/10 to-blue-500/10 border border-teal-500/20 flex items-center justify-between gap-4 cursor-pointer hover:border-teal-500/40 transition"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isRu ? 'Школа диабета 2 типа: 10 полезных статей' : 'Type 2 Diabetes Academy: 10 Essential Guides'}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isRu ? 'Узнайте о гликемическом индексе, ХЕ и правиле тарелки' : 'Learn about GI, carbs counting and meal plate method'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </div>
        </div>
      )}

      {activeSubTab === 'glucose' && (
        <Type2GlucoseView
          readings={glucoseReadings}
          onAddReading={onAddGlucose}
          onDeleteReading={onDeleteGlucose}
          profile={profile}
          isLight={isLight}
        />
      )}

      {activeSubTab === 'food' && (
        <Type2FoodView
          foodLogs={foodLogs}
          onAddFood={onAddFood}
          onDeleteFood={onDeleteFood}
          profile={profile}
          isLight={isLight}
        />
      )}

      {activeSubTab === 'activity' && (
        <Type2ActivityView profile={profile} isLight={isLight} />
      )}

      {activeSubTab === 'weight' && (
        <Type2WeightView profile={profile} onUpdateProfile={onUpdateProfile} isLight={isLight} />
      )}

      {activeSubTab === 'medications' && (
        <Type2MedicationsView profile={profile} isLight={isLight} />
      )}

      {activeSubTab === 'wellbeing' && (
        <Type2WellbeingView profile={profile} isLight={isLight} />
      )}

      {activeSubTab === 'stats' && (
        <Type2StatsView
          glucoseReadings={glucoseReadings}
          foodLogs={foodLogs}
          profile={profile}
          isLight={isLight}
        />
      )}

      {activeSubTab === 'calendar' && (
        <Type2CalendarView
          glucoseReadings={glucoseReadings}
          foodLogs={foodLogs}
          profile={profile}
          isLight={isLight}
        />
      )}

      {activeSubTab === 'materials' && (
        <Type2MaterialsView isLight={isLight} />
      )}

      {activeSubTab === 'reminders' && (
        <Type2RemindersView profile={profile} isLight={isLight} />
      )}

      {showCalculatorModal && (
        <MedicationDosingCalculatorModal
          isOpen={showCalculatorModal}
          onClose={() => setShowCalculatorModal(false)}
          profile={profile}
          latestReading={glucoseReadings.length > 0 ? glucoseReadings[0] : undefined}
          onLogSaved={() => {
            setMeds(loadMedications());
            setMedLogs(loadMedicationLogs());
          }}
        />
      )}
    </div>
  );
};
