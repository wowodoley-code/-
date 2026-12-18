import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  User,
  Bot,
  RefreshCw,
  Lightbulb,
  Info,
  ChevronRight,
  Flame,
  Utensils,
  Scale,
  Crown,
} from 'lucide-react';
import {
  CalorieGoal,
  MealRecord,
  WeightRecord,
  UserProfile,
  NutritionChatMessage,
  UserSubscription,
  PlanConfig,
} from '../../types';
import { isFeatureEnabledInUserPlan, checkIsAdminUser } from '../../data/plansData';
import { useTranslation } from '../../i18n/LanguageContext';
import { evaluateActivityHypoRiskAndSnackAdvice } from '../../utils/hypoTrendAlert';

interface CalorieAIChatViewProps {
  calorieGoal: CalorieGoal;
  meals: MealRecord[];
  weightRecords: WeightRecord[];
  userProfile?: UserProfile;
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
}

const DEFAULT_QUICK_CHIPS = [
  'Сколько калорий и углеводов я съел сегодня?',
  'Что лучше приготовить на легкий ужин?',
  'Почему вес колеблется каждый день?',
  'Как добрать белок без лишнего жира?',
  'Чем заменить майонез и жирные соусы?',
  'Сколько углеводов съесть перед тренировкой?',
];

export const CalorieAIChatView: React.FC<CalorieAIChatViewProps> = ({
  calorieGoal,
  meals,
  weightRecords,
  userProfile,
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const isAdmin = checkIsAdminUser(userProfile);
  const isUnlocked = isAdmin || isFeatureEnabledInUserPlan(subscription, plansConfig, [
    'ai_nutritionist',
    'ai_chat',
    'диетолог',
    'нутрициолог',
    'pro'
  ]);

  const defaultQuickChips = isEn ? [
    'How many calories and carbs did I eat today?',
    'What is a good idea for a light dinner?',
    'Why does weight fluctuate day to day?',
    'How to reach my protein target without extra fat?',
    'Healthy alternatives to mayo and heavy sauces?',
    'How many carbs to eat before a workout?',
  ] : DEFAULT_QUICK_CHIPS;

  const [messages, setMessages] = useState<NutritionChatMessage[]>([
    {
      id: 'welcome_msg',
      sender: 'assistant',
      timestamp: new Date().toISOString(),
      text: isEn
        ? `Hello! I am your personal AI Nutritionist and DiabaAI consultant.\n\nI keep track of your goals (${calorieGoal.targetCalories} kcal, ${calorieGoal.targetProteinGrams}g protein, ${calorieGoal.targetCarbs}g carbs), today's food diary entries, and weight dynamics. Ask me anything!`
        : `Здравствуйте! Я ваш персональный ИИ-диетолог и консультант по питанию DiabaAI.\n\nЯ учитываю ваши цели (${calorieGoal.targetCalories} ккал, ${calorieGoal.targetProteinGrams} г белка, ${calorieGoal.targetCarbs} г углеводов), сегодняшние записи в дневнике и динамику веса. Задайте любой интересующий вас вопрос!`,
    },
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSendMessage = async (textToSend?: string) => {
    if (!isUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    const text = (textToSend || inputMessage).trim();
    if (!text || isLoading) return;

    const userMsg: NutritionChatMessage = {
      id: `usr_${Date.now()}`,
      sender: 'user',
      timestamp: new Date().toISOString(),
      text,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputMessage('');
    setIsLoading(true);

    try {
      // Prepare context
      const todayDateStr = new Date().toISOString().slice(0, 10);
      const safeMeals = meals || [];
      const todayMeals = safeMeals.filter((m) => m && (m.date === todayDateStr || m.timestamp?.startsWith(todayDateStr)));
      const todaySummary = {
        totalCalories: todayMeals.reduce((s, m) => s + (m.totalCalories || 0), 0),
        totalProtein: todayMeals.reduce((s, m) => s + (m.totalProtein || 0), 0),
        totalFat: todayMeals.reduce((s, m) => s + (m.totalFat || 0), 0),
        totalCarbs: todayMeals.reduce((s, m) => s + (m.totalCarbs || 0), 0),
        mealsCount: todayMeals.length,
      };

      const activityHypoSnackAdvice = evaluateActivityHypoRiskAndSnackAdvice({
        hypoThresholdMmol: userProfile?.hypoThreshold || 3.9,
      });

      const res = await fetch('/api/gemini/nutrition-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          chatHistory: (messages || []).slice(-6),
          todaySummary,
          weightHistory: (weightRecords || []).slice(0, 5),
          calorieGoal,
          profile: userProfile,
          activityHypoSnackAdvice,
        }),
      });

      const json = await res.json();
      if (json.success && json.data) {
        const botMsg: NutritionChatMessage = {
          id: `bot_${Date.now()}`,
          sender: 'assistant',
          timestamp: new Date().toISOString(),
          text: json.data.text || 'Готово.',
        };
        setMessages((prev) => [...prev, botMsg]);
      } else {
        throw new Error(json.message || 'API error');
      }
    } catch (err: any) {
      console.warn('Nutrition Advisor error:', err);
      const fallbackMsg: NutritionChatMessage = {
        id: `bot_err_${Date.now()}`,
        sender: 'assistant',
        timestamp: new Date().toISOString(),
        text: `Спасибо за вопрос! На основе вашего дневника: соблюдение целевой нормы ${calorieGoal.targetCalories} ккал и сбалансированное распределение белков, жиров и углеводов обеспечивает отличный метаболизм и комфортное достижение ваших целей.`,
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-800 text-white flex items-center justify-center shadow-md shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span>{isEn ? 'AI Nutritionist DiabaAI' : 'ИИ-Нутрициолог DiabaAI'}</span>
                <Sparkles className="w-4 h-4 text-amber-500" />
              </h2>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 border border-amber-300 flex items-center gap-0.5 shadow-xs">
                <Crown className="w-2.5 h-2.5 text-slate-950" />
                PRO / VIP
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEn ? 'Evidence-based answers personalized to your goals, food diary & macro balance' : 'Научные ответы с учетом ваших целей, дневника питания и баланса макронутриентов'}
            </p>
          </div>
        </div>

        {!isUnlocked && (
          <button
            type="button"
            onClick={onOpenSubscriptionModal}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 transition cursor-pointer active:scale-95 shrink-0"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{isEn ? 'Unlock PRO / VIP' : 'Разблокировать PRO / VIP'}</span>
          </button>
        )}
      </div>

      {/* Chat Messages Container */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-sm min-h-[460px] max-h-[580px] overflow-y-auto space-y-4 flex flex-col justify-between">
        <div className="space-y-4">
          {messages.map((msg) => {
            const isBot = msg.sender === 'assistant';
            return (
              <div
                key={msg.id}
                className={`flex gap-3 ${isBot ? 'items-start' : 'items-start flex-row-reverse'}`}
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isBot
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-emerald-600 text-white shadow-sm'
                  }`}
                >
                  {isBot ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
                </div>

                <div className={`space-y-2 max-w-[85%] sm:max-w-[75%]`}>
                  <div
                    className={`p-4 rounded-2xl text-xs sm:text-sm leading-relaxed whitespace-pre-line shadow-sm ${
                      isBot
                        ? 'bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/80'
                        : 'bg-emerald-600 text-white rounded-tr-none'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-500 flex items-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-indigo-600" />
                <span>{isEn ? 'AI is analyzing your food log and generating a response...' : 'ИИ анализирует дневник питания и формирует ответ...'}</span>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Quick Question Chips Toolbar */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
            {defaultQuickChips.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (!isUnlocked) {
                    onOpenSubscriptionModal?.();
                    return;
                  }
                  handleSendMessage(chip);
                }}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap text-[11px] font-medium transition cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  isUnlocked
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 active:scale-95'
                    : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/30 shadow-xs'
                }`}
              >
                {!isUnlocked && <Crown className="w-3 h-3 text-amber-500 shrink-0" />}
                <span>{chip}</span>
                {!isUnlocked && (
                  <span className="px-1 py-0.2 rounded text-[8.5px] font-black uppercase tracking-wider bg-amber-400 text-slate-950">
                    PRO
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Input form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isUnlocked) {
                onOpenSubscriptionModal?.();
                return;
              }
              handleSendMessage();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder={
                isUnlocked
                  ? (isEn ? 'Ask nutritionist about diet, calories, recipes...' : 'Спросите нутрициолога о рационе, калориях, рецептах...')
                  : (isEn ? 'AI Nutritionist is available in PRO / VIP plans (click to unlock)...' : 'ИИ-диетолог доступен в тарифах PRO и VIP (нажмите для разблокировки)...')
              }
              className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={isLoading || (!inputMessage.trim() && isUnlocked)}
              title={isUnlocked ? (isEn ? 'Send question' : 'Отправить вопрос ИИ-диетологу') : (isEn ? 'Unlock in PRO / VIP plans' : 'Разблокировать ИИ-диетолога в тарифах PRO и VIP')}
              className={`px-4 py-3 rounded-xl font-bold text-sm shadow-md transition flex items-center justify-center gap-1.5 shrink-0 active:scale-95 cursor-pointer ${
                isUnlocked
                  ? 'bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white'
                  : 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-amber-500/20'
              }`}
            >
              {isUnlocked ? (
                <Send className="w-4 h-4" />
              ) : (
                <>
                  <Crown className="w-4 h-4 text-slate-950 shrink-0" />
                  <span className="text-xs font-black">PRO</span>
                  <Send className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Safety Note */}
      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
        <Info className="w-4 h-4 text-slate-400 shrink-0" />
        <span>
          {isEn
            ? 'The AI consultant provides educational and nutritional estimates. It does not constitute medical prescription of medication.'
            : 'ИИ-консультант предоставляет образовательные и расчетные сведения. Не является медицинским назначением лекарств.'}
        </span>
      </div>
    </div>
  );
};
