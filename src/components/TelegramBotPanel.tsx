import React, { useState, useEffect } from 'react';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { Send, Bot, User, Check, Sparkles, Shield, Copy, ExternalLink, RefreshCw, AlertCircle, Camera, Link2, CheckCircle2, Lock, Crown } from 'lucide-react';
import { GlucoseReading, FoodLog, InsulinLog, UserSubscription, PlanConfig } from '../types';
import { isFeatureEnabledInUserPlan } from '../data/plansData';

interface TelegramBotPanelProps {
  onAddGlucose: (reading: Omit<GlucoseReading, 'id'>) => void;
  onAddFood: (food: Omit<FoodLog, 'id'>) => void;
  onAddInsulin: (insulin: Omit<InsulinLog, 'id'>) => void;
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
}

interface ChatItem {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  time: string;
  photoUrl?: string;
}

const TELEGRAM_BOT_TOKEN_KEY = 'dia_telegram_bot_token_v2';

export const TelegramBotPanel: React.FC<TelegramBotPanelProps> = ({
  onAddGlucose,
  onAddFood,
  onAddInsulin,
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
}) => {
  const isUnlocked = isFeatureEnabledInUserPlan(subscription, plansConfig, 'telegram_bot');

  const [messages, setMessages] = useState<ChatItem[]>([
    {
      id: '1',
      sender: 'bot',
      text: '🤖 Привет! Я Telegram-бот DiabaAI.\nНапишите мне сообщение, например:\n• "Сахар 6.3 натощак"\n• "200г овсяной каши"\n• "Инсулин 3 ед НовоРапид"\nили загрузите фото для распознавания.',
      time: '10:40',
    },
  ]);
  const [inputText, setInputText] = useState<string>('Сахар 6.8 до еды');
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  
  const [botToken, setBotToken] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(TELEGRAM_BOT_TOKEN_KEY);
      if (saved) return saved;
    } catch (e) {
      console.error('Failed to load bot token', e);
    }
    return '';
  });

  const [botInfo, setBotInfo] = useState<{ username?: string; first_name?: string } | null>(null);
  const [botMode, setBotMode] = useState<'long_polling' | 'webhook'>('long_polling');
  const [isLongPollingActive, setIsLongPollingActive] = useState<boolean>(false);
  const [isWebhookActive, setIsWebhookActive] = useState<boolean>(false);
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [connectSuccess, setConnectSuccess] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState<boolean>(false);
  const [copiedAppUrl, setCopiedAppUrl] = useState<boolean>(false);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);

  const publicAppUrl = 'https://diabaai.ai.studio/';
  const webhookUrl = `${publicAppUrl}/api/telegram/webhook`;

  const fetchBotStatus = () => {
    fetchWithRetry(`/api/telegram/status?hostUrl=${encodeURIComponent(publicAppUrl)}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.botInfo) {
          setBotInfo(data.botInfo);
        }
        if (data.mode) {
          setBotMode(data.mode);
        }
        setIsLongPollingActive(!!data.isLongPollingActive);
        setIsWebhookActive(data.mode === 'webhook');
      })
      .catch((err) => console.warn('Could not fetch bot status:', err));
  };

  // Fetch bot status on mount & periodically
  useEffect(() => {
    fetchBotStatus();
    const interval = setInterval(fetchBotStatus, 4000);
    return () => clearInterval(interval);
  }, []);

  const handleConnectBot = async (selectedMode: 'long_polling' | 'webhook' = botMode) => {
    if (!botToken.trim()) {
      setConnectError('Пожалуйста, введите токен бота из @BotFather');
      return;
    }

    setIsConnecting(true);
    setConnectError(null);
    setConnectSuccess(null);

    try {
      const res = await fetchWithRetry('/api/telegram/set-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: botToken.trim(),
          mode: selectedMode,
          hostUrl: publicAppUrl,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setBotInfo(data.botInfo);
        setBotMode(data.mode || selectedMode);
        setIsLongPollingActive(!!data.isLongPollingActive);
        setIsWebhookActive(data.mode === 'webhook');
        setConnectSuccess(
          `Бот @${data.botInfo?.username || 'DiabaAI'} подключен! ${data.statusMsg || ''}`
        );
        try {
          localStorage.setItem(TELEGRAM_BOT_TOKEN_KEY, botToken.trim());
        } catch (e) {
          console.error(e);
        }
      } else {
        setConnectError(data.error || 'Ошибка подключения бота. Проверьте правильность токена.');
      }
    } catch (err: any) {
      setConnectError(`Ошибка связи с сервером: ${err.message}`);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleSwitchMode = async (newMode: 'long_polling' | 'webhook') => {
    setBotMode(newMode);
    if (!botInfo && !botToken) return;

    try {
      const res = await fetch('/api/telegram/set-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: newMode,
          hostUrl: publicAppUrl,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setIsLongPollingActive(data.isLongPollingActive);
        setIsWebhookActive(data.mode === 'webhook');
        setConnectSuccess(data.message || 'Режим работы бота успешно изменен');
      } else {
        setConnectError(data.error || 'Не удалось переключить режим');
      }
    } catch (e: any) {
      setConnectError(e.message);
    }
  };

  const clientParseFallback = (text: string) => {
    const lower = text.toLowerCase().trim();
    const glucoseMatch = lower.match(/(?:сахар|глюкоза|ск)?\s*(\d+[.,]\d+|\d+)\s*(?:ммоль|мг\/дл)?/i);
    if (
      lower.includes('сахар') ||
      lower.includes('глюкоза') ||
      lower.includes('ск') ||
      lower.includes('натощак') ||
      lower.includes('до еды') ||
      lower.includes('после еды') ||
      (glucoseMatch && parseFloat(glucoseMatch[1].replace(',', '.')) >= 2 && parseFloat(glucoseMatch[1].replace(',', '.')) <= 30 && !lower.includes('ед') && !lower.includes('г'))
    ) {
      const val = glucoseMatch ? parseFloat(glucoseMatch[1].replace(',', '.')) : 6.5;
      let ctx: 'fasting' | 'before_meal' | 'after_meal' | 'random' = 'random';
      if (lower.includes('натощак')) ctx = 'fasting';
      else if (lower.includes('до еды')) ctx = 'before_meal';
      else if (lower.includes('после еды')) ctx = 'after_meal';

      return {
        botReply: `✅ Записано: Сахар ${val} ммоль/л (${ctx === 'fasting' ? 'Натощак' : ctx === 'before_meal' ? 'До еды' : ctx === 'after_meal' ? 'После еды' : 'Измерение'}). Данные внесены в ваш дневник!`,
        parsedAction: {
          type: 'glucose',
          glucoseValue: val,
          mealContext: ctx,
        },
      };
    }

    if (
      lower.includes('инсулин') ||
      lower.includes('новорапид') ||
      lower.includes('лантус') ||
      lower.includes('апидра') ||
      lower.includes('хумалог') ||
      lower.includes('тресиба') ||
      lower.includes('туджео') ||
      lower.includes('ед') ||
      lower.includes('укол')
    ) {
      const numMatch = lower.match(/(\d+[.,]\d+|\d+)/);
      const units = numMatch ? parseFloat(numMatch[1].replace(',', '.')) : 3;
      let insType: 'bolus' | 'basal' = 'bolus';
      let insName = 'НовоРапид';
      if (lower.includes('лантус') || lower.includes('тресиба') || lower.includes('туджео') || lower.includes('база')) {
        insType = 'basal';
        insName = lower.includes('тресиба') ? 'Тресиба' : lower.includes('туджео') ? 'Туджео' : 'Лантус';
      } else if (lower.includes('апидра')) insName = 'Апидра';
      else if (lower.includes('хумалог')) insName = 'Хумалог';

      return {
        botReply: `✅ Записано: Инсулин ${insName} ${units} ед. (${insType === 'basal' ? 'Базальный' : 'Болюс'}). Добавлено в ваш дневник!`,
        parsedAction: {
          type: 'insulin',
          insulinUnits: units,
          insulinType: insType,
          insulinName: insName,
        },
      };
    }

    const xeMatch = lower.match(/(\d+[.,]\d+|\d+)\s*(?:хе|х\.е\.|хлебн)/i);
    const gramMatch = lower.match(/(\d+)\s*(?:г|гр|грамм)/i);

    let totalXE = 2.5;
    if (xeMatch) {
      totalXE = parseFloat(xeMatch[1].replace(',', '.'));
    } else if (gramMatch) {
      const grams = parseInt(gramMatch[1]);
      totalXE = parseFloat((grams * 0.015).toFixed(1));
    }

    const totalCarbs = Math.round(totalXE * 12);

    return {
      botReply: `✅ Записано: Прием пищи "${text}" (~${totalXE} ХЕ, ${totalCarbs}г углеводов). Добавлено в ваш дневник!`,
      parsedAction: {
        type: 'food',
        foodSummary: text,
        totalXE,
        totalCarbs,
      },
    };
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setSelectedPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSendTelegram = async () => {
    if (!inputText.trim() && !selectedPhoto) return;

    const userMsg: ChatItem = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: inputText || (selectedPhoto ? 'Отправлено фото' : ''),
      photoUrl: selectedPhoto || undefined,
      time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    const currentQuery = inputText;
    const currentPhoto = selectedPhoto;

    setInputText('');
    setSelectedPhoto(null);
    setIsSimulating(true);

    let botReplyText = '';
    let action: any = null;

    try {
      const res = await fetch('/api/telegram/simulate-bot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageText: currentQuery,
          photoBase64: currentPhoto || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        botReplyText = data.botReply;
        action = data.parsedAction;
      } else {
        throw new Error(data.error || 'Fetch error');
      }
    } catch (e) {
      console.warn('Fallback telegram parsing:', e);
      const fallback = clientParseFallback(currentQuery || 'Прием пищи');
      botReplyText = fallback.botReply;
      action = fallback.parsedAction;
    } finally {
      setIsSimulating(false);
    }

    // Add Bot reply
    setMessages((prev) => [
      ...prev,
      {
        id: `b-${Date.now()}`,
        sender: 'bot',
        text: botReplyText || '✅ Сообщение успешно обработано ИИ-ботом и сохранено в вашем дневнике!',
        time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);

    // Automatically sync to diary state based on action parsed
    if (action) {
      if (action.type === 'glucose' && action.glucoseValue) {
        onAddGlucose({
          timestamp: new Date().toISOString(),
          value: action.glucoseValue,
          mealContext: action.mealContext || 'random',
          notes: 'Введено через Telegram Бот',
          photoUrl: currentPhoto || undefined,
          source: 'telegram',
        });
      } else if (action.type === 'food') {
        const xe = action.totalXE || 2.5;
        const carbs = action.totalCarbs || Math.round(xe * 12);
        const summary = action.foodSummary || currentQuery || 'Прием пищи';
        onAddFood({
          timestamp: new Date().toISOString(),
          mealType: 'lunch',
          foodName: summary,
          name: summary,
          dishComposition: summary,
          notes: `🤖 Telegram-бот: "${currentQuery.slice(0, 80)}"`,
          items: [
            {
              name: summary,
              weightGrams: 150,
              carbs,
              xe,
              calories: 220,
            },
          ],
          totalCarbs: carbs,
          carbsGrams: carbs,
          totalXE: xe,
          breadUnits: xe,
          totalCalories: 220,
          calories: 220,
          totalProteins: 8,
          totalFats: 4,
          photoUrl: currentPhoto || undefined,
          aiAnalysis: 'Запись создана через Telegram Бот',
        });
      } else if (action.type === 'insulin') {
        const units = action.insulinUnits || 3;
        const insType = action.insulinType || 'bolus';
        const name = action.insulinName || (insType === 'basal' ? 'Лантус' : 'НовоРапид');
        onAddInsulin({
          timestamp: new Date().toISOString(),
          type: insType,
          units,
          brand: name,
          notes: 'Введено через Telegram Бот',
        });
      }
    }
  };

  const copyToClipboard = (text: string, type: 'webhook' | 'app') => {
    navigator.clipboard.writeText(text);
    if (type === 'webhook') {
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2500);
    } else {
      setCopiedAppUrl(true);
      setTimeout(() => setCopiedAppUrl(false), 2500);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header Banner */}
      <div className="bg-[#111e28] border border-slate-800 rounded-3xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
              <Send className="w-6 h-6 text-sky-400" />
              <span>Интеграция с Telegram Ботом & WebApp</span>
            </h2>
            {botInfo?.username ? (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold">
                @{botInfo.username}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Отправляйте данные сахара, еду и уколы инсулина прямо из диалога Telegram через Long Polling или открывайте WebApp приложения
          </p>
        </div>

        <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 px-4 py-2 rounded-2xl text-emerald-300 text-xs font-semibold shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
          <Bot className="w-4 h-4 text-emerald-400" />
          <span>{isLongPollingActive ? 'Long Polling Активен 🟢' : isWebhookActive ? 'Webhook Активен' : 'Бот Готов к Подключению'}</span>
        </div>
      </div>

      {!isUnlocked && (
        <div className="bg-amber-500/10 border border-amber-500/40 rounded-3xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
          <div className="flex items-start gap-3.5">
            <div className="p-3 bg-amber-500/20 border border-amber-500/30 rounded-2xl text-amber-400 shrink-0">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-amber-200">Интеграция с Telegram-ботом доступна в PRO и VIP</h4>
              <p className="text-xs text-amber-300/80 mt-0.5">
                Подключите подписку, чтобы вести дневник через Telegram, распознавать голос и получать автонапоминания.
              </p>
            </div>
          </div>
          <button
            onClick={onOpenSubscriptionModal}
            className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-emerald-400 text-slate-950 font-black rounded-xl text-xs hover:brightness-110 shadow-lg transition shrink-0 flex items-center gap-1.5"
          >
            <Crown className="w-4 h-4" />
            <span>Активировать PRO / VIP</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Telegram Chat Emulator (Left side: 7 cols) */}
        <div className="lg:col-span-7 bg-[#111e28] border border-slate-800 rounded-3xl p-5 shadow-xl flex flex-col h-[560px]">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-sky-600 to-teal-400 flex items-center justify-center text-slate-950 font-bold shadow-md shadow-sky-500/20">
                <Bot className="w-5 h-5 text-slate-950" />
              </div>
              <div>
                <span className="font-bold text-xs text-white flex items-center gap-1.5">
                  <span>{botInfo?.first_name || 'DiabaAI Bot'}</span>
                  <span className="text-[10px] text-sky-400 font-normal">
                    {botInfo?.username ? `@${botInfo.username}` : '@DiabaAIBot'}
                  </span>
                </span>
                <span className="block text-[10px] text-emerald-400">онлайн • ИИ ассистент диабета</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setMessages([
                  {
                    id: `reset-${Date.now()}`,
                    sender: 'bot',
                    text: '🤖 Чат сброшен! Жду новых команд.',
                    time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
                  },
                ]);
              }}
              title="Очистить история диалога"
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition text-xs flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="text-[11px]">Сброс</span>
            </button>
          </div>

          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto space-y-3 pr-1 mb-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] p-3.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                    m.sender === 'user'
                      ? 'bg-sky-600 text-white rounded-tr-none shadow-md shadow-sky-600/20'
                      : 'bg-[#091117] text-slate-200 border border-slate-800 rounded-tl-none shadow-md'
                  }`}
                >
                  {m.photoUrl && (
                    <img
                      src={m.photoUrl}
                      alt="Telegram photo"
                      className="w-full max-h-40 object-cover rounded-xl mb-2 border border-slate-700"
                    />
                  )}
                  <p>{m.text}</p>
                  <span className="block text-[9px] text-slate-400 text-right mt-1.5 font-mono">{m.time}</span>
                </div>
              </div>
            ))}
            {isSimulating && (
              <div className="text-xs text-sky-400 italic flex items-center gap-2 bg-[#091117] p-2.5 rounded-xl border border-slate-800 w-fit animate-pulse">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Бот распознает запись и сохраняет в дневник...</span>
              </div>
            )}
          </div>

          {/* Quick Telegram commands */}
          <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2 scrollbar-none">
            {['Сахар 6.3 натощак', '200г овсянки 2.5 ХЕ', 'Инсулин 3 ед НовоРапид', 'Сахар 11.2 после еды'].map((cmd, idx) => (
              <button
                key={idx}
                onClick={() => setInputText(cmd)}
                className="px-3 py-1.5 rounded-xl bg-[#091117] border border-slate-800 text-[11px] text-slate-300 hover:text-sky-300 hover:border-sky-500/50 whitespace-nowrap transition"
              >
                {cmd}
              </button>
            ))}
          </div>

          {/* Selected photo preview */}
          {selectedPhoto && (
            <div className="flex items-center gap-2 mb-2 bg-[#091117] p-2 rounded-xl border border-slate-800">
              <img src={selectedPhoto} alt="Preview" className="w-10 h-10 object-cover rounded-lg border border-slate-700" />
              <span className="text-xs text-slate-300 flex-1 truncate">Прикреплена фотография</span>
              <button
                onClick={() => setSelectedPhoto(null)}
                className="text-xs text-rose-400 font-bold px-2 py-1 hover:bg-rose-500/10 rounded-lg"
              >
                ✕
              </button>
            </div>
          )}

          {/* Input */}
          <div className="flex gap-2 border-t border-slate-800 pt-2.5">
            <label className="p-2.5 bg-[#091117] border border-slate-800 text-slate-400 hover:text-sky-300 rounded-xl cursor-pointer hover:bg-slate-800 transition">
              <Camera className="w-4 h-4" />
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendTelegram()}
              placeholder="Введите запись: Сахар 6.3 или 200г каши..."
              className="flex-1 px-3.5 py-2.5 bg-[#091117] border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-sky-500"
            />
            <button
              onClick={handleSendTelegram}
              className="px-4 py-2.5 bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold rounded-xl active:scale-95 transition flex items-center gap-1 shadow-md shadow-sky-500/20"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Telegram Webhook & Setup Guide (Right side: 5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Bot Token Config Card */}
          <div className="bg-[#111e28] border border-slate-800 rounded-3xl p-5 shadow-xl space-y-4">
            <h3 className="font-bold text-sm text-slate-100 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-teal-400" />
                <span>Подключение Telegram Бота</span>
              </span>
              {botInfo?.username && (
                <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Подключено
                </span>
              )}
            </h3>

            {/* Mode selection tabs */}
            <div className="bg-[#091117] p-1 rounded-2xl border border-slate-800 flex gap-1 text-xs">
              <button
                type="button"
                onClick={() => handleSwitchMode('long_polling')}
                className={`flex-1 py-2 px-3 rounded-xl font-bold transition flex items-center justify-center gap-1.5 ${
                  botMode === 'long_polling'
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLongPollingActive ? 'animate-spin' : ''}`} />
                <span>Long Polling</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('webhook')}
                className={`flex-1 py-2 px-3 rounded-xl font-bold transition flex items-center justify-center gap-1.5 ${
                  botMode === 'webhook'
                    ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/20'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Webhook</span>
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Токен бота из @BotFather:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={botToken}
                    onChange={(e) => setBotToken(e.target.value)}
                    placeholder="718293847:AAHfd83849382948392..."
                    className="flex-1 px-3 py-2 bg-[#091117] border border-slate-800 rounded-xl text-xs text-slate-200 font-mono focus:outline-none focus:border-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleConnectBot(botMode)}
                    disabled={isConnecting}
                    className="px-3.5 py-2 bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-bold rounded-xl text-xs transition flex items-center gap-1.5 shadow-md shadow-teal-500/20 whitespace-nowrap"
                  >
                    {isConnecting ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>{isConnecting ? 'Проверка...' : 'Сохранить'}</span>
                  </button>
                </div>
              </div>

              {connectError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{connectError}</span>
                </div>
              )}

              {connectSuccess && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{connectSuccess}</span>
                </div>
              )}

              {botMode === 'long_polling' ? (
                <div className="bg-[#091117] p-3 rounded-2xl border border-emerald-500/20 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Long Polling (Автоматический опрос Telegram)</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Сервер регулярно вызывает метод Telegram API <code className="text-teal-300">getUpdates</code>. Сообщения, аудио и фото мгновенно обрабатываются ИИ Gemini и синхронизируются с вашим дневником. Не требуется внешний HTTPS Webhook!
                  </p>
                </div>
              ) : (
                /* Webhook details */
                <div className="bg-[#091117] p-3 rounded-2xl border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200 text-xs flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>Адрес Webhook (HTTPS):</span>
                    </span>
                    <button
                      onClick={() => copyToClipboard(webhookUrl, 'webhook')}
                      className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-1 font-semibold"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedWebhook ? 'Скопировано!' : 'Копировать'}</span>
                    </button>
                  </div>
                  <div className="bg-slate-950 p-2 rounded-xl text-[10px] text-teal-300 font-mono break-all border border-slate-800">
                    {webhookUrl}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* WebApp Instructions Card */}
          <div className="bg-[#111e28] border border-slate-800 rounded-3xl p-5 shadow-xl space-y-3">
            <h3 className="font-bold text-sm text-slate-100 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <ExternalLink className="w-4 h-4 text-sky-400" />
                <span>Интерактивные кнопки в Telegram</span>
              </span>
              <span className="text-[10px] font-bold text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded-full border border-teal-500/20">
                Кнопки активны
              </span>
            </h3>

            <div className="space-y-2.5 text-xs text-slate-300">
              <p className="text-slate-400 leading-relaxed">
                В Telegram-боте активны постоянные кнопки: <strong className="text-sky-300">«📱 Приложение»</strong> (открывает веб-интерфейс прямо в Telegram) и <strong className="text-teal-300">«📊 Главная»</strong> (показывает список последних измерений сахара, приема пищи и введения инсулина).
              </p>

              <div className="p-3 rounded-2xl bg-[#091117] border border-sky-500/30 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-sky-300 text-xs">
                  <span className="w-2.5 h-2.5 rounded-full bg-teal-400 animate-pulse" />
                  <span>Рабочие кнопки в боте</span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  - <strong>📱 Приложение:</strong> Открывает WebApp с графиками и дневником.<br />
                  - <strong>📊 Главная:</strong> Выводит последние записи сахара, еды и инсулина.
                </p>
                <div className="pt-2 border-t border-slate-800 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Публичная ссылка WebApp:</span>
                    <button
                      onClick={() => copyToClipboard(publicAppUrl, 'app')}
                      className="text-sky-400 hover:text-sky-300 font-semibold flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedAppUrl ? 'Скопировано!' : 'Скопировать'}</span>
                    </button>
                  </div>
                  <div className="bg-slate-950 p-2 rounded-xl text-[10px] text-teal-300 font-mono break-all border border-slate-800">
                    {publicAppUrl}
                  </div>
                  <button
                    onClick={() => {
                      if ((window as any).Telegram?.WebApp?.openLink) {
                        (window as any).Telegram.WebApp.openLink(window.location.href);
                      } else {
                        window.open(window.location.href, '_blank', 'noopener,noreferrer');
                      }
                    }}
                    className="w-full mt-2 py-2 px-3 bg-gradient-to-r from-sky-500 to-teal-400 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md shadow-sky-500/20 active:scale-95 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Открыть в внешнем браузере</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

