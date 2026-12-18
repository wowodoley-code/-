import React, { useState, useEffect } from 'react';
import {
  Activity,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  Calendar,
  Footprints,
  Apple,
  Scale,
  Plus,
  FileText,
  ChevronRight,
  TrendingDown,
  Clock,
  Heart,
  Info,
  CheckCircle2,
  Circle,
  Camera,
  Bot,
  Flame,
  ArrowRight
} from 'lucide-react';
import {
  RiskAssessmentData,
  LabRecord,
  RoadmapDay,
  PreventionGoal,
  PreventionTaskItem,
  getAssessment,
  getLabRecords,
  getRoadmap,
  getGoal,
  saveGoal,
  toggleTodayTask,
  filterValidRecords,
  getTaskLocalizedText,
  getLocalizedRoadmapDay,
  getFactorText
} from '../../data/prediabetesData';
import { useTranslation } from '../../i18n/LanguageContext';
import { RiskAssessmentModal } from './RiskAssessmentModal';
import { LabRecordsModal } from './LabRecordsModal';
import { RoadmapModal } from './RoadmapModal';
import { PrediabetesAiAnalysis } from './PrediabetesAiAnalysis';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';

interface PrediabetesPanelProps {
  onOpenAiChat?: (initialPrompt?: string) => void;
}

export const PrediabetesPanel: React.FC<PrediabetesPanelProps> = ({
  onOpenAiChat,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';

  // State
  const [assessment, setAssessment] = useState<RiskAssessmentData | null>(null);
  const [labRecords, setLabRecords] = useState<LabRecord[]>([]);
  const [roadmap, setRoadmap] = useState<RoadmapDay[]>([]);
  const [goal, setGoal] = useState<PreventionGoal>(getGoal());

  // Modals
  const [isAssessmentOpen, setIsAssessmentOpen] = useState<boolean>(false);
  const [isLabModalOpen, setIsLabModalOpen] = useState<boolean>(false);
  const [isRoadmapOpen, setIsRoadmapOpen] = useState<boolean>(false);

  // Load initial data
  useEffect(() => {
    setAssessment(getAssessment());
    setLabRecords(getLabRecords());
    setRoadmap(getRoadmap());
    setGoal(getGoal());
  }, []);

  const handleToggleTask = (taskId: string) => {
    const updatedGoal = toggleTodayTask(taskId);
    setGoal(updatedGoal);
  };

  const handleAssessmentSaved = (newAssessment: RiskAssessmentData) => {
    setAssessment(newAssessment);
    // Update goal weight based on assessment if available
    if (newAssessment.weight) {
      const targetWeight = Number((newAssessment.weight * 0.93).toFixed(1)); // -7% target
      const updatedGoal: PreventionGoal = {
        ...goal,
        initialWeight: newAssessment.weight,
        currentWeight: newAssessment.weight,
        targetWeight: targetWeight,
        initialWaist: newAssessment.waistCircumference,
        currentWaist: newAssessment.waistCircumference,
      };
      saveGoal(updatedGoal);
      setGoal(updatedGoal);
    }
  };

  const handleLabRecordAdded = (record: LabRecord) => {
    const updated = [record, ...labRecords];
    setLabRecords(updated);
  };

  // 30-day roadmap progress
  const completedRoadmapDays = roadmap.filter((d) => d.isCompleted).length;
  const currentDayIndex = Math.min(completedRoadmapDays + 1, 30);
  const rawCurrentRoadmapDay = roadmap.find((d) => d.dayNumber === currentDayIndex) || roadmap[0];
  const currentRoadmapDay = rawCurrentRoadmapDay ? getLocalizedRoadmapDay(rawCurrentRoadmapDay, language) : null;

  // Latest lab record
  const validLabs = filterValidRecords(labRecords);
  const latestLab = validLabs.length > 0 ? validLabs[0] : null;

  // Chart data for glycemic/weight trajectory
  const chartData = [
    { date: isRu ? '30 июл' : 'Jul 30', glucose: 6.2, weight: goal.initialWeight },
    { date: isRu ? '10 авг' : 'Aug 10', glucose: 5.9, weight: goal.initialWeight - 0.8 },
    { date: isRu ? '25 авг' : 'Aug 25', glucose: 5.7, weight: goal.initialWeight - 1.6 },
    { date: isRu ? '08 сен' : 'Sep 08', glucose: latestLab?.fastingGlucose || 5.5, weight: goal.currentWeight },
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16 animate-fadeIn text-slate-900 dark:text-slate-100">
      
      {/* ================= 1. HEADER & MISSION ================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-teal-500/10 via-emerald-500/5 to-teal-500/10 border border-teal-500/20 backdrop-blur-sm">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-teal-500/15 text-teal-600 dark:text-teal-400 mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isRu ? 'Персональный центр профилактики' : 'Personal Prevention Center'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            {isRu ? 'Пред-диабет и метаболическое здоровье' : 'Pre-diabetes & Metabolic Health'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-2xl leading-relaxed">
            {isRu
              ? 'Доказательный подход к раннему снижению рисков. Своевременные изменения привычек позволяют полностью восстановить чувствительность клеток к инсулину.'
              : 'Evidence-based approach to early risk reduction. Timely lifestyle habit changes allow full recovery of cellular insulin sensitivity.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsAssessmentOpen(true)}
            className="px-4 py-2.5 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-black flex items-center gap-2 transition shadow-lg shadow-teal-500/20 cursor-pointer"
          >
            <Activity className="w-4 h-4" />
            <span>
              {assessment
                ? (isRu ? 'Обновить оценку FINDRISC' : 'Update FINDRISC Assessment')
                : (isRu ? 'Пройти оценку рисков' : 'Take Risk Assessment')}
            </span>
          </button>
        </div>
      </div>

      {/* ================= 2. RISK ASSESSMENT STATUS BANNER ================= */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm relative overflow-hidden">
        {assessment ? (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                  assessment.riskLevel === 'low'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : assessment.riskLevel === 'moderate'
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                }`}>
                  {assessment.riskLevel === 'low' && (isRu ? 'Низкий риск' : 'Low Risk')}
                  {assessment.riskLevel === 'moderate' && (isRu ? 'Умеренный риск' : 'Moderate Risk')}
                  {assessment.riskLevel === 'high' && (isRu ? 'Повышенный риск' : 'Elevated Risk')}
                </span>
                <span className="text-xs text-slate-400">
                  {isRu ? 'Балл FINDRISC: ' : 'FINDRISC Score: '}
                  <strong>{assessment.riskScore} {isRu ? 'баллов' : 'points'}</strong>
                </span>
              </div>

              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {assessment.riskLevel === 'low' && (isRu
                  ? 'Ваш риск развития СД2 низкий. Продолжайте поддерживать активный здоровый образ жизни!'
                  : 'Your risk of developing T2D is low. Keep up your active healthy lifestyle!')}
                {assessment.riskLevel === 'moderate' && (isRu
                  ? 'Выявлены модифицируемые факторы риска. Они полностью обратимы при коррекции привычек!'
                  : 'Modifiable risk factors identified. These are fully reversible with habit tweaks!')}
                {assessment.riskLevel === 'high' && (isRu
                  ? 'Рекомендован высокий профилактический приоритет: фокус на питании, шагах и чек-апах.'
                  : 'High preventive priority recommended: focus on nutrition, steps, and checkups.')}
              </h2>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                {assessment.factors && assessment.factors.length > 0
                  ? (isRu
                    ? `Ключевые факторы в вашем профиле: ${assessment.factors.map(f => getFactorText(f, 'ru').label).join(', ')}.`
                    : `Key factors in your profile: ${assessment.factors.map(f => getFactorText(f, 'en').label).join(', ')}.`)
                  : (isRu ? 'Факторы риска проанализированы.' : 'Risk factors analyzed.')}
              </p>

              {/* Mandatory Non-Alarmist Medical Disclaimer */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-[11px] text-slate-600 dark:text-slate-400 flex items-start gap-2.5 mt-2">
                <Info className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
                <span>
                  <strong>{isRu ? 'Медицинский факт: ' : 'Medical Fact: '}</strong>
                  {isRu
                    ? 'Эта оценка не является клиническим диагнозом. Преддиабет — полностью обратимое метаболическое состояние. Даже снижение веса на 5–7% и регулярная ходьба снижают частоту развития СД2 более чем на 58% (исследование DPP).'
                    : 'This score is not a clinical diagnosis. Pre-diabetes is a fully reversible metabolic stage. Even a 5–7% weight loss and regular walking reduce the incidence of T2D by over 58% (DPP Trial).'}
                </span>
              </div>
            </div>

            <div className="shrink-0 flex flex-col sm:flex-row md:flex-col gap-2">
              <button
                onClick={() => setIsAssessmentOpen(true)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-xs font-bold text-slate-700 dark:text-slate-300 transition text-center cursor-pointer"
              >
                {isRu ? 'Подробный разбор факторов' : 'View Detailed Breakdown'}
              </button>
              {onOpenAiChat && (
                <button
                  onClick={() => onOpenAiChat(isRu
                    ? 'Привет! Проанализируй мои факторы риска преддиабета и составь персональный план питания и активности.'
                    : 'Hello! Please analyze my prediabetes risk factors and give me a personalized nutrition and workout protocol.')}
                  className="px-4 py-2 rounded-xl bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>{isRu ? 'Обсудить с ИИ-консультантом' : 'Discuss with AI Consultant'}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="text-center py-4 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-teal-500/15 text-teal-500 mx-auto flex items-center justify-center">
              <Activity className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {isRu ? 'Пройдите первичную оценку риска диабета' : 'Take the Initial Diabetes Risk Assessment'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {isRu
                ? 'Опросник на основе валидированной международной шкалы FINDRISC за 2 минуты выявит ключевые точки для сохранения здоровья.'
                : 'Based on the validated international FINDRISC scale, this 2-minute assessment identifies high-impact points to preserve long-term health.'}
            </p>
            <button
              onClick={() => setIsAssessmentOpen(true)}
              className="px-6 py-2.5 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-black inline-flex items-center gap-2 transition shadow-md shadow-teal-500/20 cursor-pointer"
            >
              <span>{isRu ? 'Начать оценку рисков' : 'Start Risk Assessment'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* ================= 3. AI METABOLIC ANALYSIS BLOCK ================= */}
      <PrediabetesAiAnalysis
        assessment={assessment}
        labs={labRecords}
        goal={goal}
        onOpenAiChat={onOpenAiChat}
        onOpenAssessment={() => setIsAssessmentOpen(true)}
      />

      {/* ================= 4. TODAY'S 3 MICRO-STEPS ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isRu ? '3 простых микро-шага на сегодня' : "Today's 3 Simple Micro-Steps"}
                </h3>
                <p className="text-xs text-slate-500">
                  {isRu ? 'Фокус на устойчивых ежедневных микро-привычках' : 'Focus on sustainable daily metabolic micro-habits'}
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-teal-600 dark:text-teal-400 bg-teal-500/10 px-2.5 py-1 rounded-full">
              {isRu
                ? `выполнено ${goal.todayTasks.filter(t => t.completed).length} из 3`
                : `${goal.todayTasks.filter(t => t.completed).length} / 3 completed`}
            </span>
          </div>

          <div className="space-y-2.5">
            {goal.todayTasks.map((task) => (
              <div
                key={task.id}
                onClick={() => handleToggleTask(task.id)}
                className={`p-3.5 rounded-2xl border transition cursor-pointer flex items-center gap-3 select-none ${
                  task.completed
                    ? 'bg-emerald-500/10 border-emerald-500/30'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-teal-500/40'
                }`}
              >
                <button
                  type="button"
                  className="shrink-0 text-teal-500 focus:outline-none"
                >
                  {task.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 fill-emerald-500/20" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <div className={`text-xs font-bold ${task.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                    {getTaskLocalizedText(task, language)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {task.category === 'activity' && (isRu
                      ? 'Движение снижает постпрандиальный пик сахара через GLUT-4'
                      : 'Movement blunts post-meal glucose spikes via GLUT-4')}
                    {task.category === 'nutrition' && (isRu
                      ? 'Растворимая клетчатка замедляет всасывание углеводов'
                      : 'Soluble fiber slows down carbohydrate absorption')}
                    {task.category === 'sleep' && (isRu
                      ? 'Глубокий сон нормализует уровень кортизола и рецепторы инсулина'
                      : 'Quality deep sleep normalizes cortisol and insulin receptors')}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 text-[11px] text-slate-500 flex items-center justify-between">
            <span>{isRu ? 'Каждое выполненное действие снижает инсулинорезистентность' : 'Every completed action lowers insulin resistance'}</span>
            <span className="text-teal-600 dark:text-teal-400 font-semibold">{isRu ? 'Обновляется ежедневно' : 'Refreshes daily'}</span>
          </div>
        </div>

        {/* ================= 30-DAY ROADMAP TEASER ================= */}
        <div className="p-6 rounded-3xl bg-gradient-to-br from-teal-500/5 via-white to-emerald-500/5 dark:from-slate-900 dark:to-slate-950 text-slate-900 dark:text-white border border-slate-200/80 dark:border-slate-800 shadow-sm dark:shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400">
                {isRu ? '30-дневный маршрут' : '30-Day Roadmap'}
              </span>
              <span className="text-xs font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/20 px-2.5 py-0.5 rounded-full">
                {isRu ? `${completedRoadmapDays} из 30 дней` : `${completedRoadmapDays} / 30 days`}
              </span>
            </div>

            <h3 className="text-base font-bold mb-1 text-slate-900 dark:text-white">
              {currentRoadmapDay?.title || (isRu ? 'День 1: Водный баланс перед едой' : 'Day 1: Pure Water Routine')}
            </h3>

            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
              {currentRoadmapDay?.description}
            </p>

            <div className="mt-4 p-3 rounded-2xl bg-teal-50/80 dark:bg-white/5 border border-teal-200/70 dark:border-white/10 text-[11px] text-teal-900 dark:text-teal-200 leading-relaxed font-medium">
              💡 {currentRoadmapDay?.tip}
            </div>
          </div>

          <div className="pt-5">
            <button
              onClick={() => setIsRoadmapOpen(true)}
              className="w-full py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 transition shadow-md shadow-teal-500/20 cursor-pointer active:scale-98"
            >
              <span>{isRu ? 'Открыть весь маршрут на 30 дней' : 'Open Full 30-Day Path'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ================= 4. METABOLIC TARGETS & DYNAMICS ================= */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Weight Target (5-7% ADA standard) */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-500 flex items-center justify-center">
                <Scale className="w-4 h-4" />
              </div>
              <span className="text-xs font-black text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                {isRu ? 'Цель: -7% веса' : 'Target: -7% weight'}
              </span>
            </div>
            <div>
              <div className="text-xs text-slate-500">{isRu ? 'Текущий вес' : 'Current Weight'}</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {goal.currentWeight} <span className="text-sm font-semibold text-slate-400">{isRu ? 'кг' : 'kg'}</span>
              </div>
            </div>
            <div className="text-xs text-slate-500 flex justify-between">
              <span>{isRu ? 'Старт: ' : 'Start: '}{goal.initialWeight} {isRu ? 'кг' : 'kg'}</span>
              <span>{isRu ? 'Цель: ' : 'Target: '}{goal.targetWeight} {isRu ? 'кг' : 'kg'}</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
              <div 
                className="bg-emerald-500 h-full rounded-full"
                style={{ 
                  width: `${Math.min(100, Math.max(10, ((goal.initialWeight - goal.currentWeight) / (goal.initialWeight - goal.targetWeight || 1)) * 100))}%` 
                }}
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-3">
            {isRu
              ? 'Плавное снижение веса на 5–7% радикально восстанавливает секреторную способность бета-клеток поджелудочной железы.'
              : 'A 5–7% gradual weight reduction radically restores pancreatic beta-cell insulin secretory capacity.'}
          </p>
        </div>

        {/* Waist Circumference */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                <Heart className="w-4 h-4" />
              </div>
              <span className="text-xs font-black text-indigo-500 bg-indigo-500/10 px-2 py-0.5 rounded-full">
                {isRu ? 'Висцеральный жир' : 'Visceral Adiposity'}
              </span>
            </div>
            <div>
              <div className="text-xs text-slate-500">{isRu ? 'Окружность талии' : 'Waist Circumference'}</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {goal.currentWaist} <span className="text-sm font-semibold text-slate-400">{isRu ? 'см' : 'cm'}</span>
              </div>
            </div>
            <div className="text-xs text-slate-500 flex justify-between">
              <span>{isRu ? 'Норма: < 94 (муж) / < 80 (жен)' : 'Norm: < 94 (Men) / < 80 (Women)'}</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-3">
            {isRu
              ? 'Уменьшение талии напрямую отражает очищение печени и поджелудочной от висцерального жира.'
              : 'A reduction in waist size directly reflects fat clearance from liver and pancreatic tissues.'}
          </p>
        </div>

        {/* Steps and Activity */}
        <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
                <Footprints className="w-4 h-4" />
              </div>
              <span className="text-xs font-black text-sky-500 bg-sky-500/10 px-2 py-0.5 rounded-full">
                {isRu ? 'Цель на день' : 'Daily Goal'}
              </span>
            </div>
            <div>
              <div className="text-xs text-slate-500">{isRu ? 'Целевые шаги в день' : 'Daily Steps Target'}</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {goal.dailyStepsTarget.toLocaleString()} <span className="text-sm font-semibold text-slate-400">{isRu ? 'шагов' : 'steps'}</span>
              </div>
            </div>
            <div className="text-xs text-slate-500">
              {isRu
                ? 'Ходьба 15–20 минут после основных приемов пищи особенно эффективна для стабилизации сахара.'
                : 'Walking 15–20 minutes after main meals is especially effective for glycemic stabilization.'}
            </div>
          </div>
          <p className="text-[11px] text-slate-400 mt-3">
            {isRu
              ? 'Сокращающиеся мышцы утилизируют глюкозу напрямую через транспортеры GLUT-4 без избытка инсулина.'
              : 'Contracting skeletal muscles uptake glucose directly via GLUT-4 transporters without excess insulin demand.'}
          </p>
        </div>
      </div>

      {/* ================= 5. LAB MONITORING & OCR ================= */}
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-500 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {isRu ? 'Лабораторный профиль и чек-ап' : 'Laboratory Profile & Checkup'}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {isRu
                ? 'Контроль гликемического и липидного профиля'
                : 'Glycemic & lipid panel monitoring (records strictly starting from 2026-07-30)'}
            </p>
          </div>

          <button
            onClick={() => setIsLabModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-black flex items-center gap-1.5 transition shadow-sm cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{isRu ? 'Внести анализ / Сканировать бланк' : 'Add Lab Record / Scan Report'}</span>
          </button>
        </div>

        {/* Latest Lab Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 block">{isRu ? 'Глюкоза натощак' : 'Fasting Glucose'}</span>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-1">
              {latestLab?.fastingGlucose ? `${latestLab.fastingGlucose} ${isRu ? 'ммоль/л' : 'mmol/L'}` : (isRu ? '5.5 ммоль/л' : '5.5 mmol/L')}
            </div>
            <span className="text-[10px] text-emerald-500 font-semibold mt-0.5 block">
              {isRu ? 'Норма < 5.6' : 'Normal < 5.6'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 block">{isRu ? 'HbA1c (Гликированный)' : 'HbA1c (Glycated)'}</span>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-1">
              {latestLab?.hba1c ? `${latestLab.hba1c} %` : '5.6 %'}
            </div>
            <span className="text-[10px] text-emerald-500 font-semibold mt-0.5 block">
              {isRu ? 'Норма < 5.7% (5.7–6.4 преддиабет)' : 'Normal < 5.7% (5.7–6.4 prediabetes)'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 block">{isRu ? 'Общий холестерин' : 'Total Cholesterol'}</span>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-1">
              {latestLab?.totalCholesterol ? `${latestLab.totalCholesterol} ${isRu ? 'ммоль/л' : 'mmol/L'}` : (isRu ? '5.1 ммоль/л' : '5.1 mmol/L')}
            </div>
            <span className="text-[10px] text-slate-400 font-semibold mt-0.5 block">
              {isRu ? 'Норма < 5.0' : 'Normal < 5.0'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-500 block">{isRu ? 'Триглицериды' : 'Triglycerides'}</span>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-1">
              {latestLab?.triglycerides ? `${latestLab.triglycerides} ${isRu ? 'ммоль/л' : 'mmol/L'}` : (isRu ? '1.4 ммоль/л' : '1.4 mmol/L')}
            </div>
            <span className="text-[10px] text-emerald-500 font-semibold mt-0.5 block">
              {isRu ? 'Норма < 1.7' : 'Normal < 1.7'}
            </span>
          </div>
        </div>

        {/* Glycemic trajectory chart */}
        <div className="pt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {isRu ? 'Динамика гликемии натощак (ммоль/л)' : 'Fasting Glycemic Trajectory (mmol/L)'}
            </span>
            <span className="text-[11px] text-slate-400">
              {isRu ? 'Целевой диапазон нормы: < 5.6 ммоль/л' : 'Target Normal Range: < 5.6 mmol/L'}
            </span>
          </div>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis domain={[4.5, 7.0]} tick={{ fontSize: 11 }} />
                <Tooltip 
                  contentStyle={{ 
                    borderRadius: '16px', 
                    fontSize: '12px',
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    color: '#fff'
                  }} 
                />
                <ReferenceLine 
                  y={5.6} 
                  stroke="#10b981" 
                  strokeDasharray="3 3" 
                  label={{ 
                    value: isRu ? 'Порог нормы 5.6' : 'Normal Threshold 5.6', 
                    position: 'insideTopRight', 
                    fill: '#10b981', 
                    fontSize: 10 
                  }} 
                />
                <Line 
                  type="monotone" 
                  dataKey="glucose" 
                  stroke="#14b8a6" 
                  strokeWidth={3} 
                  dot={{ r: 4, fill: '#14b8a6' }} 
                  activeDot={{ r: 6 }} 
                  name={isRu ? 'Глюкоза натощак' : 'Fasting Glucose'}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ================= 6. EVIDENCE-BASED KNOWLEDGE CARDS ================= */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center text-xs font-bold">
            🍽️
          </div>
          <h4 className="text-xs font-bold text-slate-900 dark:text-white">
            {isRu ? 'Метод тарелки: 1/2 + 1/4 + 1/4' : 'Plate Method: 1/2 + 1/4 + 1/4'}
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {isRu
              ? 'Половину тарелки заполняйте некрахмалистыми овощами и зеленью, четверть — нежирным белком (рыба, птица, яйца, бобовые) и четверть — сложными углеводами. Это сглаживает инсулиновые пики.'
              : 'Fill half your plate with non-starchy vegetables and greens, one quarter with lean protein (fish, poultry, eggs, legumes), and one quarter with complex carbs. This blunts insulin spikes.'}
          </p>
        </div>

        <div className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center text-xs font-bold">
            🚶
          </div>
          <h4 className="text-xs font-bold text-slate-900 dark:text-white">
            {isRu ? '10–15 мин ходьбы после еды' : '10–15 Min Walk After Meals'}
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {isRu
              ? 'Работающие мышцы утилизируют глюкозу напрямую через белки GLUT-4. Постпрандиальный подъем сахара снижается на 20–35%.'
              : 'Muscles in gentle motion clear glucose directly from circulation via GLUT-4 proteins. Postprandial glucose peaks drop by 20–35%.'}
          </p>
        </div>

        <div className="p-5 rounded-3xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center text-xs font-bold">
            🌙
          </div>
          <h4 className="text-xs font-bold text-slate-900 dark:text-white">
            {isRu ? '7–8 часов сна и кортизол' : '7–8 Hours Sleep & Cortisol'}
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {isRu
              ? 'Всего 2 ночи недосыпа снижают чувствительность тканей к инсулину почти на 25%. Стабильный режим сна — важнейшая опора метаболизма.'
              : 'Even 2 nights of sleep deprivation reduce tissue insulin sensitivity by nearly 25%. A consistent sleep schedule is a vital metabolic pillar.'}
          </p>
        </div>
      </div>

      {/* ================= MODALS ================= */}
      <RiskAssessmentModal
        isOpen={isAssessmentOpen}
        onClose={() => setIsAssessmentOpen(false)}
        onSaved={handleAssessmentSaved}
        existingData={assessment}
      />

      <LabRecordsModal
        isOpen={isLabModalOpen}
        onClose={() => setIsLabModalOpen(false)}
        onAddRecord={handleLabRecordAdded}
      />

      <RoadmapModal
        isOpen={isRoadmapOpen}
        onClose={() => setIsRoadmapOpen(false)}
        roadmap={roadmap}
        onUpdateRoadmap={(updated) => setRoadmap(updated)}
      />
    </div>
  );
};
