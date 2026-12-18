import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Utensils,
  Scale,
  Activity,
  Droplets,
  Plus,
  Search,
  Filter,
  Trash2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  TrendingDown,
  TrendingUp,
  CheckCircle2,
  Sparkles,
  Info,
  Layers,
  ArrowRight
} from 'lucide-react';
import {
  CalorieGoal,
  MealRecord,
  WeightRecord,
  WaterRecord,
  SportActivityLog,
  CalorieMealType,
} from '../../types';
import { useTranslation } from '../../i18n/LanguageContext';

interface CalorieDiaryViewProps {
  calorieGoal: CalorieGoal;
  meals: MealRecord[];
  weightRecords: WeightRecord[];
  sportActivities: SportActivityLog[];
  waterRecords?: WaterRecord[];
  onOpenAddMeal: (mealType?: CalorieMealType) => void;
  onOpenAddWeight: () => void;
  onOpenAddSport: () => void;
  onOpenAddWater: () => void;
  onDeleteMeal: (id: string) => void;
  onDeleteWeight: (id: string) => void;
  onDeleteSport: (id: string) => void;
  onDeleteWater?: (id: string) => void;
}

type EventFilter = 'all' | 'meal' | 'weight' | 'sport' | 'water';
type PeriodFilter = 'all' | 'today' | '7days' | '30days';

interface DiaryEventItem {
  id: string;
  kind: 'meal' | 'weight' | 'sport' | 'water';
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  timestamp: string;
  data: any;
}

const MEAL_TYPE_NAMES: Record<CalorieMealType, string> = {
  breakfast: 'Завтрак',
  lunch: 'Обед',
  dinner: 'Ужин',
  snack: 'Перекус',
  other: 'Другое',
};

const MEAL_TYPE_BADGES: Record<CalorieMealType, { bg: string; text: string; border: string }> = {
  breakfast: { bg: 'bg-amber-50 dark:bg-amber-950/40', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-800' },
  lunch: { bg: 'bg-orange-50 dark:bg-orange-950/40', text: 'text-orange-700 dark:text-orange-300', border: 'border-orange-200 dark:border-orange-800' },
  dinner: { bg: 'bg-indigo-50 dark:bg-indigo-950/40', text: 'text-indigo-700 dark:text-indigo-300', border: 'border-indigo-200 dark:border-indigo-800' },
  snack: { bg: 'bg-emerald-50 dark:bg-emerald-950/40', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-800' },
  other: { bg: 'bg-purple-50 dark:bg-purple-950/40', text: 'text-purple-700 dark:text-purple-300', border: 'border-purple-200 dark:border-purple-800' },
};

export const CalorieDiaryView: React.FC<CalorieDiaryViewProps> = ({
  calorieGoal,
  meals,
  weightRecords,
  sportActivities,
  waterRecords = [],
  onOpenAddMeal,
  onOpenAddWeight,
  onOpenAddSport,
  onOpenAddWater,
  onDeleteMeal,
  onDeleteWeight,
  onDeleteSport,
  onDeleteWater,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [filter, setFilter] = useState<EventFilter>('all');
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedMeals, setExpandedMeals] = useState<Set<string>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const toggleMealExpanded = (id: string) => {
    setExpandedMeals((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Format Helper
  const extractDateAndTime = (tsOrDate: string, defaultTime: string = '12:00') => {
    if (!tsOrDate) return { date: new Date().toISOString().slice(0, 10), time: defaultTime };
    if (tsOrDate.includes('T')) {
      const parts = tsOrDate.split('T');
      const timePart = parts[1] ? parts[1].slice(0, 5) : defaultTime;
      return { date: parts[0], time: timePart };
    }
    return { date: tsOrDate.slice(0, 10), time: defaultTime };
  };

  // Build unified items
  const allEvents = useMemo(() => {
    const list: DiaryEventItem[] = [];

    // 1. Meals
    meals.forEach((m) => {
      const { date, time } = extractDateAndTime(m.timestamp || m.date, '13:00');
      list.push({
        id: m.id,
        kind: 'meal',
        date,
        time,
        timestamp: m.timestamp || `${date}T${time}:00Z`,
        data: m,
      });
    });

    // 2. Weight
    weightRecords.forEach((w) => {
      const { date, time } = extractDateAndTime(w.timestamp || w.date, '08:00');
      list.push({
        id: w.id,
        kind: 'weight',
        date,
        time,
        timestamp: w.timestamp || `${date}T${time}:00Z`,
        data: w,
      });
    });

    // 3. Sport
    sportActivities.forEach((s) => {
      const { date, time } = extractDateAndTime(s.timestamp || s.date, '18:00');
      list.push({
        id: s.id,
        kind: 'sport',
        date,
        time,
        timestamp: s.timestamp || `${date}T${time}:00Z`,
        data: s,
      });
    });

    // 4. Water
    waterRecords.forEach((wat) => {
      const { date, time } = extractDateAndTime(wat.timestamp || wat.date, '11:00');
      list.push({
        id: wat.id,
        kind: 'water',
        date,
        time,
        timestamp: wat.timestamp || `${date}T${time}:00Z`,
        data: wat,
      });
    });

    // Sort newest first
    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [meals, weightRecords, sportActivities, waterRecords]);

  // Apply filters
  const todayStr = new Date().toISOString().slice(0, 10);
  const sevenDaysAgoStr = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const thirtyDaysAgoStr = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

  const filteredEvents = useMemo(() => {
    return allEvents.filter((item) => {
      // Kind Filter
      if (filter !== 'all' && item.kind !== filter) return false;

      // Period Filter
      if (period === 'today' && item.date !== todayStr) return false;
      if (period === '7days' && item.date < sevenDaysAgoStr) return false;
      if (period === '30days' && item.date < thirtyDaysAgoStr) return false;

      // Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        if (item.kind === 'meal') {
          const m = item.data as MealRecord;
          const matchTitle = m.title?.toLowerCase().includes(query);
          const matchItems = m.items?.some((it) => it.name.toLowerCase().includes(query));
          const matchNotes = m.notes?.toLowerCase().includes(query);
          const matchType = MEAL_TYPE_NAMES[m.mealType]?.toLowerCase().includes(query);
          if (!matchTitle && !matchItems && !matchNotes && !matchType) return false;
        } else if (item.kind === 'weight') {
          const w = item.data as WeightRecord;
          const matchNote = w.note?.toLowerCase().includes(query);
          const matchWeight = `${w.weightKg}`.includes(query);
          if (!matchNote && !matchWeight) return false;
        } else if (item.kind === 'sport') {
          const s = item.data as SportActivityLog;
          const matchName = s.activityName?.toLowerCase().includes(query);
          const matchNote = s.notes?.toLowerCase().includes(query);
          if (!matchName && !matchNote) return false;
        }
      }

      return true;
    });
  }, [allEvents, filter, period, searchQuery, todayStr, sevenDaysAgoStr, thirtyDaysAgoStr]);

  // Group by day
  const groupedByDay = useMemo(() => {
    const groups: { [date: string]: DiaryEventItem[] } = {};
    filteredEvents.forEach((event) => {
      if (!groups[event.date]) groups[event.date] = [];
      groups[event.date].push(event);
    });
    return Object.keys(groups)
      .sort((a, b) => b.localeCompare(a))
      .map((date) => ({
        date,
        events: groups[date],
      }));
  }, [filteredEvents]);

  // Aggregate day statistics helper
  const getDayStats = (date: string) => {
    const dayMeals = meals.filter((m) => (m.date === date || m.timestamp?.startsWith(date)));
    const totalCal = dayMeals.reduce((s, m) => s + (m.totalCalories || 0), 0);
    const totalProt = dayMeals.reduce((s, m) => s + (m.totalProtein || 0), 0);
    const totalFat = dayMeals.reduce((s, m) => s + (m.totalFat || 0), 0);
    const totalCarbs = dayMeals.reduce((s, m) => s + (m.totalCarbs || 0), 0);

    const dayWeights = weightRecords.filter((w) => (w.date === date || w.timestamp?.startsWith(date)));
    const latestWeight = dayWeights.length > 0 ? dayWeights[0].weightKg : null;

    const daySports = sportActivities.filter((s) => (s.date === date || s.timestamp?.startsWith(date)));
    const totalBurned = daySports.reduce((s, a) => s + (a.caloriesBurned || 0), 0);

    const dayWater = waterRecords
      .filter((w) => (w.date === date || w.timestamp?.startsWith(date)))
      .reduce((s, w) => s + (w.amountMl || 0), 0);

    return {
      totalCal,
      totalProt,
      totalFat,
      totalCarbs,
      latestWeight,
      totalBurned,
      dayWater,
      hasRecords: dayMeals.length > 0 || dayWeights.length > 0 || daySports.length > 0 || dayWater > 0,
    };
  };

  const getMealTypeName = (type: CalorieMealType) => {
    const mapRu: Record<CalorieMealType, string> = {
      breakfast: 'Завтрак',
      lunch: 'Обед',
      dinner: 'Ужин',
      snack: 'Перекус',
      other: 'Другое',
    };
    const mapEn: Record<CalorieMealType, string> = {
      breakfast: 'Breakfast',
      lunch: 'Lunch',
      dinner: 'Dinner',
      snack: 'Snack',
      other: 'Other',
    };
    return isEn ? mapEn[type] : mapRu[type];
  };

  const formatDateTitle = (dateStr: string) => {
    if (dateStr === todayStr) return isEn ? 'Today, ' + formatDateEn(dateStr) : 'Сегодня, ' + formatDateRu(dateStr);
    const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (dateStr === yesterdayStr) return isEn ? 'Yesterday, ' + formatDateEn(dateStr) : 'Вчера, ' + formatDateRu(dateStr);
    return isEn ? formatDateEn(dateStr, true) : formatDateRu(dateStr, true);
  };

  const formatDateEn = (dateStr: string, withWeekday: boolean = false) => {
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      if (withWeekday) {
        return `${weekdays[dateObj.getDay()]}, ${months[m - 1]} ${d}`;
      }
      return `${months[m - 1]} ${d}`;
    } catch {
      return dateStr;
    }
  };

  const formatDateRu = (dateStr: string, withWeekday: boolean = false) => {
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      const months = [
        'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
        'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
      ];
      const weekdays = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
      const monthName = months[m - 1] || '';
      if (withWeekday) {
        return `${weekdays[dateObj.getDay()]}, ${d} ${monthName}`;
      }
      return `${d} ${monthName}`;
    } catch {
      return dateStr;
    }
  };

  // Counts for Badges
  const counts = useMemo(() => {
    return {
      all: allEvents.length,
      meal: allEvents.filter((e) => e.kind === 'meal').length,
      weight: allEvents.filter((e) => e.kind === 'weight').length,
      sport: allEvents.filter((e) => e.kind === 'sport').length,
      water: allEvents.filter((e) => e.kind === 'water').length,
    };
  }, [allEvents]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Event Actions */}
      <div className="bg-gradient-to-r from-white via-orange-50/40 to-amber-50/20 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 rounded-3xl p-5 sm:p-6 shadow-sm dark:shadow-xl border border-slate-200/80 dark:border-slate-700/80 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-64 h-64 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-xl bg-orange-100 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-500/30 shadow-xs">
                <Calendar className="w-4 h-4" />
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                {isEn ? 'Food & Activity History' : 'История событий питания и контроля'}
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl">
              {isEn 
                ? 'Chronological timeline of all events: meals, weight logs, physical activity, water balance & health metrics.' 
                : 'Хронологическая лента всех событий: приемы пищи, замеры веса, физическая активность, баланс воды и показатели здоровья.'}
            </p>
          </div>

          {/* Action Buttons to Add Events Directly */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onOpenAddMeal('lunch')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-95 text-white font-bold text-xs shadow-sm transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEn ? 'Food' : 'Еда'}</span>
            </button>

            <button
              onClick={onOpenAddWeight}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-cyan-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-cyan-300 dark:hover:border-cyan-700 active:scale-95 font-bold text-xs shadow-xs transition"
            >
              <Scale className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>{isEn ? 'Weight' : 'Вес'}</span>
            </button>

            <button
              onClick={onOpenAddSport}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-700 active:scale-95 font-bold text-xs shadow-xs transition"
            >
              <Activity className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span>{isEn ? 'Activity' : 'Активность'}</span>
            </button>

            <button
              onClick={onOpenAddWater}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-sky-300 dark:hover:border-sky-700 active:scale-95 font-bold text-xs shadow-xs transition"
            >
              <Droplets className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>{isEn ? 'Water' : 'Вода'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Control Bar: Filters, Period Selector & Search */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-3">
        {/* Search and Period Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={isEn ? 'Search meals, notes, activities...' : 'Поиск по блюдам, заметкам, спорту...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {isEn ? 'Clear' : 'Очистить'}
              </button>
            )}
          </div>

          {/* Period selector */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold self-start sm:self-auto">
            {[
              { id: 'all', label: isEn ? 'All time' : 'Все время' },
              { id: 'today', label: isEn ? 'Today' : 'Сегодня' },
              { id: '7days', label: isEn ? '7 days' : '7 дней' },
              { id: '30days', label: isEn ? '30 days' : '30 дней' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id as PeriodFilter)}
                className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap ${
                  period === p.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Category / Kind Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs font-bold pt-1">
          {[
            { id: 'all', label: isEn ? 'All Events' : 'Все события', count: counts.all, icon: Layers },
            { id: 'meal', label: isEn ? 'Meals' : 'Приемы пищи', count: counts.meal, icon: Utensils, activeBg: 'bg-orange-600 text-white' },
            { id: 'weight', label: isEn ? 'Weight' : 'Вес', count: counts.weight, icon: Scale, activeBg: 'bg-cyan-600 text-white' },
            { id: 'sport', label: isEn ? 'Activity' : 'Активность', count: counts.sport, icon: Activity, activeBg: 'bg-rose-600 text-white' },
            { id: 'water', label: isEn ? 'Water' : 'Вода', count: counts.water, icon: Droplets, activeBg: 'bg-sky-600 text-white' },
          ].map((c) => {
            const Icon = c.icon;
            const isActive = filter === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setFilter(c.id as EventFilter)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl whitespace-nowrap transition border ${
                  isActive
                    ? `${c.activeBg || 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'} border-transparent shadow-xs`
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{c.label}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                }`}>
                  {c.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Events Timeline */}
      {groupedByDay.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 rounded-3xl p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-orange-50 dark:bg-orange-950/30 text-orange-500 mx-auto flex items-center justify-center">
            <Calendar className="w-8 h-8" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isEn ? 'No events found' : 'События не найдены'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {searchQuery
                ? (isEn ? 'No results matched your search. Try different keywords.' : 'По вашему поисковому запросу ничего не найдено. Попробуйте изменить параметры поиска.')
                : (isEn ? 'No recorded events in this period yet. Log your first meal, weight measurement, or activity.' : 'В выбранном периоде еще нет записанных событий. Внесите первый прием пищи, замер веса или активность.')}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              onClick={() => onOpenAddMeal('breakfast')}
              className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold shadow hover:bg-orange-700 transition"
            >
              {isEn ? 'Log Food' : 'Записать еду'}
            </button>
            <button
              onClick={onOpenAddWeight}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-200 transition"
            >
              {isEn ? 'Log Weight' : 'Записать вес'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByDay.map(({ date, events }) => {
            const dayStats = getDayStats(date);

            return (
              <div key={date} className="space-y-3">
                {/* Day Header & Aggregates */}
                <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 font-bold text-xs shadow-xs">
                      {date.slice(8, 10)}
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        {formatDateTitle(date)}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {events.length} {isEn ? (events.length === 1 ? 'event' : 'events') : (events.length === 1 ? 'событие' : events.length < 5 ? 'события' : 'событий')} {isEn ? 'in timeline' : 'в ленте'}
                      </p>
                    </div>
                  </div>

                  {/* Day Summary Badges */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {dayStats.totalCal > 0 && (
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-200 shadow-xs">
                        <Flame className="w-3.5 h-3.5 text-orange-500" />
                        <span>{dayStats.totalCal}</span>
                        <span className="text-[10px] text-slate-400 font-normal">{isEn ? 'kcal' : 'ккал'}</span>
                        <span className="text-[10px] text-slate-400 font-normal border-l border-slate-200 dark:border-slate-700 pl-1.5">
                          {isEn ? 'P:' : 'Б:'} {dayStats.totalProt}{isEn ? 'g' : 'г'} • {isEn ? 'F:' : 'Ж:'} {dayStats.totalFat}{isEn ? 'g' : 'г'} • {isEn ? 'C:' : 'У:'} {dayStats.totalCarbs}{isEn ? 'g' : 'г'}
                        </span>
                      </div>
                    )}

                    {dayStats.latestWeight !== null && (
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-cyan-700 dark:text-cyan-300 shadow-xs">
                        <Scale className="w-3.5 h-3.5 text-cyan-500" />
                        <span>{dayStats.latestWeight} {isEn ? 'kg' : 'кг'}</span>
                      </div>
                    )}

                    {dayStats.totalBurned > 0 && (
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-rose-700 dark:text-rose-300 shadow-xs">
                        <Activity className="w-3.5 h-3.5 text-rose-500" />
                        <span>-{dayStats.totalBurned} {isEn ? 'kcal' : 'ккал'}</span>
                      </div>
                    )}

                    {dayStats.dayWater > 0 && (
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-sky-700 dark:text-sky-300 shadow-xs">
                        <Droplets className="w-3.5 h-3.5 text-sky-500" />
                        <span>{dayStats.dayWater} {isEn ? 'ml' : 'мл'}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Event Cards inside this Day */}
                <div className="space-y-2.5">
                  {events.map((event) => {
                    if (event.kind === 'meal') {
                      const m = event.data as MealRecord;
                      const badge = MEAL_TYPE_BADGES[m.mealType] || MEAL_TYPE_BADGES.lunch;
                      const isExpanded = expandedMeals.has(m.id);

                      return (
                        <div
                          key={m.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl p-4 shadow-sm transition space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <div className="w-10 h-10 rounded-xl bg-orange-100 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0 mt-0.5">
                                <Utensils className="w-5 h-5" />
                              </div>
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${badge.bg} ${badge.text} ${badge.border}`}>
                                    {getMealTypeName(m.mealType)}
                                  </span>
                                  {m.title && (
                                    <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                                      {m.title}
                                    </span>
                                  )}
                                  <span className="text-xs text-slate-400 flex items-center gap-1 font-medium">
                                    <Clock className="w-3 h-3" />
                                    {event.time}
                                  </span>
                                </div>

                                {/* Macros Summary Line */}
                                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300 pt-0.5">
                                  <span className="font-extrabold text-orange-600 dark:text-orange-400">
                                    {m.totalCalories} {isEn ? 'kcal' : 'ккал'}
                                  </span>
                                  <span className="text-slate-400">•</span>
                                  <span>{isEn ? 'P:' : 'Б:'} <strong className="text-slate-800 dark:text-slate-200">{m.totalProtein} {isEn ? 'g' : 'г'}</strong></span>
                                  <span className="text-slate-400">•</span>
                                  <span>{isEn ? 'F:' : 'Ж:'} <strong className="text-slate-800 dark:text-slate-200">{m.totalFat} {isEn ? 'g' : 'г'}</strong></span>
                                  <span className="text-slate-400">•</span>
                                  <span>{isEn ? 'C:' : 'У:'} <strong className="text-slate-800 dark:text-slate-200">{m.totalCarbs} {isEn ? 'g' : 'г'}</strong></span>
                                </div>
                              </div>
                            </div>

                            {/* Actions: Expand dishes / Delete */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              {m.items && m.items.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => toggleMealExpanded(m.id)}
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                >
                                  <span>{m.items.length} {isEn ? (m.items.length === 1 ? 'item' : 'items') : (m.items.length === 1 ? 'продукт' : 'продукта')}</span>
                                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                </button>
                              )}

                              {confirmDeleteId === m.id ? (
                                <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/40 p-1 rounded-xl border border-rose-200 dark:border-rose-900">
                                  <button
                                    onClick={() => {
                                      onDeleteMeal(m.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                                  >
                                    {isEn ? 'Delete' : 'Удалить'}
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded-lg text-slate-500 text-xs hover:bg-slate-200 dark:hover:bg-slate-800"
                                  >
                                    {isEn ? 'Cancel' : 'Отмена'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteId(m.id)}
                                  title={isEn ? 'Delete meal entry' : 'Удалить прием пищи'}
                                  className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Notes if present */}
                          {m.notes && (
                            <div className="text-xs text-slate-500 dark:text-slate-400 italic bg-slate-50 dark:bg-slate-800/40 p-2 rounded-xl">
                              «{m.notes}»
                            </div>
                          )}

                          {/* Expanded Items List */}
                          {isExpanded && m.items && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                              {m.items.map((item, idx) => (
                                <div
                                  key={item.id || idx}
                                  className="flex items-center justify-between text-xs py-1 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40"
                                >
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {item.name}
                                    <span className="text-slate-400 font-normal ml-2">
                                      ({item.weightGrams} {isEn ? 'g' : 'г'})
                                    </span>
                                  </span>
                                  <span className="text-slate-600 dark:text-slate-400 font-medium">
                                    {item.calories} {isEn ? 'kcal' : 'ккал'} • {isEn ? 'P' : 'Б'} {item.protein}{isEn ? 'g' : 'г'} / {isEn ? 'F' : 'Ж'} {item.fat}{isEn ? 'g' : 'г'} / {isEn ? 'C' : 'У'} {item.carbs}{isEn ? 'g' : 'г'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    }

                    if (event.kind === 'weight') {
                      const w = event.data as WeightRecord;
                      const startWeight = calorieGoal.startWeightKg || 80;
                      const diff = Number((w.weightKg - startWeight).toFixed(1));

                      return (
                        <div
                          key={w.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl p-4 shadow-sm transition flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-cyan-100 dark:bg-cyan-950/50 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                              <Scale className="w-5 h-5" />
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-slate-900 dark:text-slate-100 text-sm">
                                  {isEn ? `Weight Log: ${w.weightKg} kg` : `Замер веса: ${w.weightKg} кг`}
                                </span>
                                <span className="text-xs text-slate-400 flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {event.time}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-xs">
                                <span className="text-slate-500">
                                  {isEn ? `From start (${startWeight} kg):` : `От старта (${startWeight} кг):`}
                                </span>
                                <span className={`font-bold flex items-center gap-0.5 ${
                                  diff < 0 ? 'text-emerald-600 dark:text-emerald-400' : diff > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500'
                                }`}>
                                  {diff < 0 ? <TrendingDown className="w-3.5 h-3.5" /> : diff > 0 ? <TrendingUp className="w-3.5 h-3.5" /> : null}
                                  {diff > 0 ? `+${diff}` : diff} {isEn ? 'kg' : 'кг'}
                                </span>
                                {w.note && (
                                  <span className="text-slate-400 italic">
                                    • {w.note}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Delete action */}
                          <div>
                            {confirmDeleteId === w.id ? (
                              <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/40 p-1 rounded-xl border border-rose-200 dark:border-rose-900">
                                <button
                                  onClick={() => {
                                    onDeleteWeight(w.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                                >
                                  {isEn ? 'Delete' : 'Удалить'}
                                </button>
                                <button
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-lg text-slate-500 text-xs hover:bg-slate-200 dark:hover:bg-slate-800"
                                >
                                  {isEn ? 'Cancel' : 'Отмена'}
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmDeleteId(w.id)}
                                title={isEn ? 'Delete weight log' : 'Удалить замер веса'}
                                className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (event.kind === 'sport') {
                      const s = event.data as SportActivityLog;

                      return (
                        <div
                          key={s.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl p-4 shadow-sm transition flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                              <Activity className="w-5 h-5" />
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-slate-900 dark:text-slate-100 text-sm">
                                  {s.activityName}
                                </span>
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60">
                                  {s.durationMinutes} {isEn ? 'min' : 'мин'}
                                </span>
                                <span className="text-xs text-slate-400 flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {event.time}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                                <span className="font-extrabold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                                  <Flame className="w-3.5 h-3.5 text-rose-500" />
                                  {isEn ? `Burned: ${s.caloriesBurned} kcal` : `Сожжено: ${s.caloriesBurned} ккал`}
                                </span>
                                {s.activityType && (
                                  <span className="text-slate-400">
                                    {s.activityType}
                                  </span>
                                )}
                                {s.notes && (
                                  <span className="text-slate-400 italic">
                                    • {s.notes}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Delete Action */}
                          <div>
                            {confirmDeleteId === s.id ? (
                              <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/40 p-1 rounded-xl border border-rose-200 dark:border-rose-900">
                                <button
                                  onClick={() => {
                                    onDeleteSport(s.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                                >
                                  {isEn ? 'Delete' : 'Удалить'}
                                </button>
                                <button
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-lg text-slate-500 text-xs hover:bg-slate-200 dark:hover:bg-slate-800"
                                >
                                  {isEn ? 'Cancel' : 'Отмена'}
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmDeleteId(s.id)}
                                title={isEn ? 'Delete activity' : 'Удалить активность'}
                                className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    if (event.kind === 'water') {
                      const wat = event.data as WaterRecord;

                      return (
                        <div
                          key={wat.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl p-4 shadow-sm transition flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                              <Droplets className="w-5 h-5" />
                            </div>
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-slate-900 dark:text-slate-100 text-sm">
                                  {isEn ? `Water Intake: +${wat.amountMl} ml` : `Прием воды: +${wat.amountMl} мл`}
                                </span>
                                <span className="text-xs text-slate-400 flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {event.time}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {isEn ? 'Hydration & metabolism support' : 'Поддержание водного баланса и метаболизма'}
                              </p>
                            </div>
                          </div>

                          {onDeleteWater && (
                            <div>
                              {confirmDeleteId === wat.id ? (
                                <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/40 p-1 rounded-xl border border-rose-200 dark:border-rose-900">
                                  <button
                                    onClick={() => {
                                      onDeleteWater(wat.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="px-2 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700"
                                  >
                                    {isEn ? 'Delete' : 'Удалить'}
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded-lg text-slate-500 text-xs hover:bg-slate-200 dark:hover:bg-slate-800"
                                  >
                                    {isEn ? 'Cancel' : 'Отмена'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteId(wat.id)}
                                  title={isEn ? 'Delete water log' : 'Удалить запись воды'}
                                  className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    }

                    return null;
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
