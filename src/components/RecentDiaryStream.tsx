import React, { useState, useMemo, useCallback } from 'react';
import { GlucoseReading, InsulinLog, FoodLog, FoodItem, UserProfile, MealContext } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { savePortionToStorage } from '../utils/portionStorage';
import { formatFoodItemDisplay } from '../utils/formatFood';
import { 
  Clock, 
  PlusCircle, 
  Activity, 
  Syringe, 
  Utensils, 
  Pencil, 
  Trash2, 
  Check, 
  X, 
  Calendar,
  AlertCircle,
  CheckSquare,
  Square,
  Hourglass,
  ChevronDown
} from 'lucide-react';

interface RecentDiaryStreamProps {
  readings: GlucoseReading[];
  insulinLogs: InsulinLog[];
  foodLogs: FoodLog[];
  profile: UserProfile;
  onOpenAddModal: () => void;
  onUpdateGlucose: (updated: GlucoseReading) => void;
  onDeleteGlucose: (id: string) => void;
  onUpdateInsulin: (updated: InsulinLog) => void;
  onDeleteInsulin: (id: string) => void;
  onUpdateFood?: (updated: FoodLog) => void;
  onDeleteFood?: (id: string) => void;
}

type StreamFilter = 'all' | 'glucose' | 'insulin' | 'food';

type LogItem = 
  | { kind: 'glucose'; id: string; timestamp: string; data: GlucoseReading }
  | { kind: 'insulin'; id: string; timestamp: string; data: InsulinLog }
  | { kind: 'food'; id: string; timestamp: string; data: FoodLog };

export const RecentDiaryStream: React.FC<RecentDiaryStreamProps> = ({
  readings,
  insulinLogs,
  foodLogs,
  profile,
  onOpenAddModal,
  onUpdateGlucose,
  onDeleteGlucose,
  onUpdateInsulin,
  onDeleteInsulin,
  onUpdateFood,
  onDeleteFood,
}) => {
  const { t, language, formatRelativeDayTime } = useTranslation();
  const [filter, setFilter] = useState<StreamFilter>('all');

  // Editing state
  const [editingItem, setEditingItem] = useState<LogItem | null>(null);

  // Form states for editing Insulin
  const [editInsulinUnits, setEditInsulinUnits] = useState<string>('');
  const [editInsulinType, setEditInsulinType] = useState<'bolus' | 'basal'>('bolus');
  const [editInsulinBrand, setEditInsulinBrand] = useState<string>('');
  const [editInsulinNotes, setEditInsulinNotes] = useState<string>('');
  const [editInsulinDate, setEditInsulinDate] = useState<string>('');
  const [editInsulinTime, setEditInsulinTime] = useState<string>('');

  // Form states for editing Glucose
  const [editGlucoseVal, setEditGlucoseVal] = useState<string>('');
  const [editMealContext, setEditMealContext] = useState<MealContext>('random');
  const [editGlucoseNotes, setEditGlucoseNotes] = useState<string>('');
  const [editGlucoseDate, setEditGlucoseDate] = useState<string>('');
  const [editGlucoseTime, setEditGlucoseTime] = useState<string>('');

  // Form states for editing Food
  const [editFoodXE, setEditFoodXE] = useState<string>('');
  const [editFoodCarbs, setEditFoodCarbs] = useState<string>('');
  const [editFoodName, setEditFoodName] = useState<string>('');
  const [editFoodWeight, setEditFoodWeight] = useState<string>('150');
  const [editFoodDate, setEditFoodDate] = useState<string>('');
  const [editFoodTime, setEditFoodTime] = useState<string>('');

  // Combine all items sorted chronologically (latest first) with useMemo
  const allItems: LogItem[] = useMemo(() => {
    return [
      ...readings.map((g) => ({ kind: 'glucose' as const, id: g.id, timestamp: g.timestamp, data: g })),
      ...insulinLogs.map((i) => ({ kind: 'insulin' as const, id: i.id, timestamp: i.timestamp, data: i })),
      ...foodLogs.map((f) => ({ kind: 'food' as const, id: f.id, timestamp: f.timestamp, data: f })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [readings, insulinLogs, foodLogs]);

  const filteredItems = useMemo(() => {
    if (filter === 'all') return allItems;
    return allItems.filter((item) => item.kind === filter);
  }, [allItems, filter]);

  // Fast rendering optimization: render initial batch of 35 items so tab switch is instant
  const [displayLimit, setDisplayLimit] = useState<number>(35);

  const visibleItems = useMemo(() => {
    return filteredItems.slice(0, displayLimit);
  }, [filteredItems, displayLimit]);

  const handleStreamScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    if (target.scrollHeight - target.scrollTop - target.clientHeight < 140) {
      setDisplayLimit((prev) => (prev < filteredItems.length ? Math.min(prev + 30, filteredItems.length) : prev));
    }
  }, [filteredItems.length]);

  // Bulk selection state
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  const isAllSelected = filteredItems.length > 0 && filteredItems.every((item) => selectedKeys.has(`${item.kind}:${item.id}`));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedKeys(new Set());
    } else {
      const allFilteredKeys = filteredItems.map((item) => `${item.kind}:${item.id}`);
      setSelectedKeys(new Set(allFilteredKeys));
    }
  };

  const toggleSelectItem = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleBulkDelete = () => {
    if (selectedKeys.size === 0) return;
    selectedKeys.forEach((key) => {
      const [kind, id] = key.split(':');
      if (kind === 'glucose') onDeleteGlucose(id);
      else if (kind === 'insulin') onDeleteInsulin(id);
      else if (kind === 'food' && onDeleteFood) onDeleteFood(id);
    });
    setSelectedKeys(new Set());
  };

  const formatDateToInputValues = (isoStr: string) => {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const h = String(now.getHours()).padStart(2, '0');
      const min = String(now.getMinutes()).padStart(2, '0');
      return { dateStr: `${y}-${m}-${day}`, timeStr: `${h}:${min}` };
    }
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return { dateStr: `${y}-${m}-${day}`, timeStr: `${h}:${min}` };
  };

  const buildIsoTimestamp = (dateStr: string, timeStr: string, fallbackIso: string) => {
    if (!dateStr || !timeStr) return fallbackIso;
    try {
      const [year, month, day] = dateStr.split('-').map(Number);
      const [hours, minutes] = timeStr.split(':').map(Number);
      const d = new Date(year, month - 1, day, hours, minutes);
      if (!isNaN(d.getTime())) {
        return d.toISOString();
      }
    } catch (e) {
      console.error(e);
    }
    return fallbackIso;
  };

  const startEditInsulin = (log: InsulinLog) => {
    const { dateStr, timeStr } = formatDateToInputValues(log.timestamp);
    setEditingItem({ kind: 'insulin', id: log.id, timestamp: log.timestamp, data: log });
    setEditInsulinUnits(log.units.toString());
    setEditInsulinType(log.type);
    setEditInsulinBrand(log.brand);
    setEditInsulinNotes(log.notes || '');
    setEditInsulinDate(dateStr);
    setEditInsulinTime(timeStr);
  };

  const startEditGlucose = (reading: GlucoseReading) => {
    const { dateStr, timeStr } = formatDateToInputValues(reading.timestamp);
    setEditingItem({ kind: 'glucose', id: reading.id, timestamp: reading.timestamp, data: reading });
    setEditGlucoseVal(reading.value.toString());
    setEditMealContext(reading.mealContext);
    setEditGlucoseNotes(reading.notes || '');
    setEditGlucoseDate(dateStr);
    setEditGlucoseTime(timeStr);
  };

  const startEditFood = (food: FoodLog) => {
    const { dateStr, timeStr } = formatDateToInputValues(food.timestamp);
    const mainItemName = food.items && food.items.length > 0 
      ? food.items.map((i) => formatFoodItemDisplay(i, t('grams_short'))).join(', ') 
      : (food.foodName || food.name || food.dishComposition || food.notes || '');
    const initialWeight = food.items && food.items.length > 0
      ? food.items.reduce((s, i) => s + (i.weightGrams || 0), 0)
      : (food.weightGrams || 150);
    setEditingItem({ kind: 'food', id: food.id, timestamp: food.timestamp, data: food });
    setEditFoodXE((food.totalXE ?? food.breadUnits ?? 1.0).toString());
    setEditFoodCarbs((food.totalCarbs ?? food.carbsGrams ?? 12).toString());
    setEditFoodWeight(initialWeight.toString());
    setEditFoodName(mainItemName);
    setEditFoodDate(dateStr);
    setEditFoodTime(timeStr);
  };

  const handleSaveInsulinEdit = () => {
    if (!editingItem || editingItem.kind !== 'insulin') return;
    const units = parseFloat(editInsulinUnits.replace(',', '.'));
    if (isNaN(units) || units < 0) return;

    const timestamp = buildIsoTimestamp(editInsulinDate, editInsulinTime, editingItem.data.timestamp);

    onUpdateInsulin({
      ...editingItem.data,
      units,
      type: editInsulinType,
      brand: editInsulinBrand || (editInsulinType === 'bolus' ? profile.bolusInsulinName : profile.basalInsulinName) || 'Инсулин',
      notes: editInsulinNotes || undefined,
      timestamp,
    });

    setEditingItem(null);
  };

  const handleSaveGlucoseEdit = () => {
    if (!editingItem || editingItem.kind !== 'glucose') return;
    const value = parseFloat(editGlucoseVal.replace(',', '.'));
    if (isNaN(value) || value <= 0) return;

    const timestamp = buildIsoTimestamp(editGlucoseDate, editGlucoseTime, editingItem.data.timestamp);

    onUpdateGlucose({
      ...editingItem.data,
      value,
      mealContext: editMealContext,
      notes: editGlucoseNotes || undefined,
      timestamp,
    });

    setEditingItem(null);
  };

  const handleWeightChangeInModal = (newWeightStr: string) => {
    setEditFoodWeight(newWeightStr);
    const newWeight = parseFloat(newWeightStr.replace(',', '.'));
    if (!isNaN(newWeight) && newWeight > 0 && editingItem?.kind === 'food') {
      const existingItems = editingItem.data.items;
      if (existingItems && existingItems.length > 0) {
        const oldTotalWeight = existingItems.reduce((s, it) => s + (it.weightGrams || 0), 0) || newWeight;
        const totalOldCarbs = existingItems.reduce((s, it) => s + (it.carbs || 0), 0);
        if (oldTotalWeight > 0 && totalOldCarbs > 0) {
          const ratio = newWeight / oldTotalWeight;
          const newCarbs = parseFloat((totalOldCarbs * ratio).toFixed(1));
          setEditFoodCarbs(String(newCarbs));
          setEditFoodXE((newCarbs / 12).toFixed(1));
        }
      }
    }
  };

  const handleSaveFoodEdit = () => {
    if (!editingItem || editingItem.kind !== 'food' || !onUpdateFood) return;
    const weightGrams = Math.max(1, parseFloat(editFoodWeight.replace(',', '.')) || 150);

    const timestamp = buildIsoTimestamp(editFoodDate, editFoodTime, editingItem.data.timestamp);

    const existingItems = editingItem.data.items && editingItem.data.items.length > 0 ? editingItem.data.items : null;
    let updatedItems: FoodItem[] = [];

    if (existingItems && existingItems.length > 0) {
      const oldTotalWeight = existingItems.reduce((s, it) => s + (it.weightGrams || 0), 0) || weightGrams;
      updatedItems = existingItems.map((it) => {
        const curWeight = it.weightGrams || 100;
        const ratio = oldTotalWeight > 0 ? curWeight / oldTotalWeight : 1 / existingItems.length;
        const itWeight = Math.round((weightGrams * ratio) * 10) / 10;

        const carbsPer100g = it.carbsPer100g ?? (curWeight > 0 ? (it.carbs * 100) / curWeight : 0);
        const caloriesPer100g = it.caloriesPer100g ?? (curWeight > 0 ? (it.calories * 100) / curWeight : 0);
        const proteinsPer100g = it.proteinsPer100g ?? (curWeight > 0 && it.proteins !== undefined ? (it.proteins * 100) / curWeight : undefined);
        const fatsPer100g = it.fatsPer100g ?? (curWeight > 0 && it.fats !== undefined ? (it.fats * 100) / curWeight : undefined);

        const itCarbs = parseFloat(((carbsPer100g * itWeight) / 100).toFixed(1));
        const itXE = parseFloat((itCarbs / 12).toFixed(1));
        const itCalories = Math.round((caloriesPer100g * itWeight) / 100);
        const itProteins = proteinsPer100g !== undefined ? parseFloat(((proteinsPer100g * itWeight) / 100).toFixed(1)) : undefined;
        const itFats = fatsPer100g !== undefined ? parseFloat(((fatsPer100g * itWeight) / 100).toFixed(1)) : undefined;
        const itGL = it.gi ? parseFloat(((it.gi * itCarbs) / 100).toFixed(1)) : undefined;

        return {
          ...it,
          name: formatFoodItemDisplay({ name: it.name, weightGrams: itWeight }, t('grams_short')),
          weightGrams: itWeight,
          carbsPer100g,
          caloriesPer100g,
          proteinsPer100g,
          fatsPer100g,
          carbs: itCarbs,
          xe: itXE,
          calories: itCalories,
          proteins: itProteins,
          fats: itFats,
          gl: itGL,
        };
      });
    } else {
      const inputCarbs = parseFloat(editFoodCarbs.replace(',', '.'));
      const inputXE = parseFloat(editFoodXE.replace(',', '.'));
      const carbs = !isNaN(inputCarbs) && inputCarbs > 0 ? inputCarbs : (!isNaN(inputXE) ? Math.round(inputXE * 12) : 24);
      const xe = !isNaN(inputXE) && inputXE > 0 ? inputXE : parseFloat((carbs / 12).toFixed(1));
      const calories = editingItem.data.totalCalories || Math.round(carbs * 4);

      updatedItems = [
        {
          name: formatFoodItemDisplay({ name: editFoodName || (language === 'ru' ? 'Прием пищи' : 'Meal'), weightGrams }, t('grams_short')),
          weightGrams,
          carbs,
          xe,
          calories,
          carbsPer100g: weightGrams > 0 ? (carbs * 100) / weightGrams : 0,
          caloriesPer100g: weightGrams > 0 ? (calories * 100) / weightGrams : 0,
        },
      ];
    }

    const calcTotalCarbs = parseFloat(updatedItems.reduce((sum, it) => sum + (it.carbs || 0), 0).toFixed(1));
    const calcTotalXE = parseFloat(updatedItems.reduce((sum, it) => sum + (it.xe || 0), 0).toFixed(1));
    const calcTotalCalories = Math.round(updatedItems.reduce((sum, it) => sum + (it.calories || 0), 0));
    const calcTotalProteins = parseFloat(updatedItems.reduce((sum, it) => sum + (it.proteins || 0), 0).toFixed(1)) || 25;
    const calcTotalFats = parseFloat(updatedItems.reduce((sum, it) => sum + (it.fats || 0), 0).toFixed(1)) || 12;

    onUpdateFood({
      ...editingItem.data,
      totalXE: calcTotalXE,
      breadUnits: calcTotalXE,
      totalCarbs: calcTotalCarbs,
      carbsGrams: calcTotalCarbs,
      totalCalories: calcTotalCalories,
      calories: calcTotalCalories,
      totalProteins: calcTotalProteins,
      proteinGrams: calcTotalProteins,
      totalFats: calcTotalFats,
      fatGrams: calcTotalFats,
      items: updatedItems,
      timestamp,
    });

    // Also synchronize this with the Calculator portion storage so both stay strictly in sync!
    savePortionToStorage({
      items: updatedItems,
      foodQuery: updatedItems.map((it) => `${it.name} ${it.weightGrams}${t('grams_short')}`).join(', '),
      aiNote: typeof editingItem.data.aiAnalysis === 'string' ? editingItem.data.aiAnalysis : (language === 'ru' ? 'Отредактировано в дневнике' : 'Edited in diary'),
      linkedFoodLogId: editingItem.data.id,
    });

    setEditingItem(null);
  };

  const formatTimestamp = (isoStr: string) => {
    return formatRelativeDayTime(isoStr);
  };

  const mealContextLabels: Record<MealContext, string> = {
    fasting: t('context_fasting'),
    before_meal: t('context_before_meal'),
    after_meal: t('context_after_meal'),
    after_1h: t('context_after_1h'),
    after_2h: t('context_after_2h'),
    bedtime: t('context_bedtime'),
    night: t('context_night'),
    random: t('context_random'),
    other: t('context_random'),
  };

  return (
    <div id="recent-diary-stream-card" className="card-3d bg-[#111e28] border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xl space-y-4 w-full max-w-full min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3 w-full max-w-full min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-bold text-slate-100 text-sm flex items-center gap-2">
            <Clock className="w-4 h-4 text-teal-400 shrink-0" />
            <span>{t('stream_title')}</span>
            <span className="text-[11px] font-semibold text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded-full border border-teal-500/20">
              {filteredItems.length} {t('stats_entries')}
            </span>
          </h3>

          {/* Selection Controls directly in Header */}
          {filteredItems.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="flex items-center gap-1.5 text-slate-300 hover:text-white font-medium bg-[#091117] px-2.5 py-1 rounded-xl border border-slate-800 transition"
              >
                {isAllSelected ? (
                  <CheckSquare className="w-3.5 h-3.5 text-teal-400" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>{isAllSelected ? (language === 'ru' ? 'Снять выделение' : 'Deselect all') : (language === 'ru' ? 'Выбрать все' : 'Select all')}</span>
              </button>

              {selectedKeys.size > 0 && (
                <div className="flex items-center gap-1.5 animate-fade-in">
                  <span className="text-[11px] text-teal-300 bg-teal-500/10 px-2 py-0.5 rounded-full border border-teal-500/20 font-bold">
                    {language === 'ru' ? `Выбрано: ${selectedKeys.size}` : `Selected: ${selectedKeys.size}`}
                  </span>
                  <button
                    type="button"
                    onClick={handleBulkDelete}
                    className="bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white border border-rose-500/30 px-2.5 py-1 rounded-xl font-bold transition flex items-center gap-1 text-xs shadow-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('btn_delete')} ({selectedKeys.size})</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto max-w-full min-w-0 flex-wrap sm:flex-nowrap">
          {/* Category Filter Tabs */}
          <div id="diary-stream-filters-bar" className="flex items-center bg-[#091117] p-1 rounded-xl border border-slate-800 text-xs font-semibold overflow-x-auto max-w-full min-w-0 scrollbar-none shrink touch-manipulation">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all shrink-0 flex items-center gap-1.5 select-none active:scale-95 ${
                filter === 'all'
                  ? 'bg-teal-500 text-slate-950 font-bold shadow-md shadow-teal-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <span>{t('stream_all_filter')}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                filter === 'all' ? 'bg-slate-950/30 text-slate-950 font-black' : 'bg-slate-800 text-slate-400'
              }`}>
                {allItems.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setFilter('glucose')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 shrink-0 select-none active:scale-95 ${
                filter === 'glucose'
                  ? 'bg-teal-500 text-slate-950 font-bold shadow-md shadow-teal-500/20'
                  : 'text-slate-400 hover:text-teal-300 hover:bg-slate-800/60'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{t('stream_glucose_filter')}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                filter === 'glucose' ? 'bg-slate-950/30 text-slate-950 font-black' : 'bg-slate-800 text-teal-400'
              }`}>
                {readings.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setFilter('insulin')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 shrink-0 select-none active:scale-95 ${
                filter === 'insulin'
                  ? 'bg-indigo-500 text-white font-bold shadow-md shadow-indigo-500/20'
                  : 'text-indigo-400 hover:text-indigo-200 hover:bg-slate-800/60'
              }`}
            >
              <Syringe className="w-3.5 h-3.5" />
              <span>{t('stream_insulin_filter')}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                filter === 'insulin' ? 'bg-white/20 text-white font-black' : 'bg-slate-800 text-indigo-400'
              }`}>
                {insulinLogs.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setFilter('food')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 shrink-0 select-none active:scale-95 ${
                filter === 'food'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20'
                  : 'text-slate-400 hover:text-amber-300 hover:bg-slate-800/60'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              <span>{t('stream_food_filter')}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                filter === 'food' ? 'bg-slate-950/30 text-slate-950 font-black' : 'bg-slate-800 text-amber-400'
              }`}>
                {foodLogs.length}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="px-3.5 py-1.5 bg-gradient-to-r from-teal-500 to-emerald-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md shadow-teal-500/20 hover:brightness-110 active:scale-95 transition shrink-0 whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4 text-slate-950" />
            <span>{t('header_new_entry')}</span>
          </button>
        </div>
      </div>

      {/* Stream List - Constrained height for 6 indicators with side scrollbar */}
      <div 
        onScroll={handleStreamScroll}
        className="space-y-2.5 max-h-[415px] overflow-y-auto pr-1.5 scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-[#091117] hover:scrollbar-thumb-teal-500 rounded-xl"
      >
        {filteredItems.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-xs space-y-3 bg-[#091117]/60 rounded-2xl border border-slate-800/80 p-4">
            <AlertCircle className="w-8 h-8 mx-auto text-slate-500" />
            <p>{t('stream_empty')}</p>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-teal-500 to-emerald-400 text-slate-950 font-bold rounded-xl text-xs hover:brightness-110 active:scale-95 transition shadow-md shadow-teal-500/20"
            >
              <PlusCircle className="w-4 h-4 text-slate-950" />
              <span>{t('header_new_entry')}</span>
            </button>
          </div>
        ) : (
          visibleItems.map((item) => {
            if (item.kind === 'insulin') {
              const log = item.data;
              const isBolus = log.type === 'bolus';
              const itemKey = `insulin:${log.id}`;
              const isSelected = selectedKeys.has(itemKey);
              
              // Calculate elapsed time from injection
              const logTime = new Date(log.timestamp).getTime();
              const elapsedMinutes = !isNaN(logTime) ? Math.floor((Date.now() - logTime) / 60000) : 9999;
              
              // Bolus: 15-minute lag phase, 180 min DIA (total 195m)
              const isBolusLag = isBolus && elapsedMinutes >= 0 && elapsedMinutes <= 15;
              const bolusLagRemaining = isBolus ? Math.max(0, 15 - elapsedMinutes) : 0;
              const isBolusActive = isBolus && elapsedMinutes > 15 && elapsedMinutes <= 195;
              
              // Basal: 60-minute lag phase, 1380 min action (23h) (total 1440m / 24h)
              const isBasalLag = !isBolus && elapsedMinutes >= 0 && elapsedMinutes <= 60;
              const basalLagRemaining = !isBolus ? Math.max(0, 60 - elapsedMinutes) : 0;
              const isBasalActive = !isBolus && elapsedMinutes > 60 && elapsedMinutes <= 1440;
              const basalHoursRemaining = !isBolus && elapsedMinutes > 60 ? Math.floor((1440 - elapsedMinutes) / 60) : 0;

              return (
                <div
                  key={log.id}
                  className={`bg-[#091117] border rounded-2xl p-3.5 flex items-start justify-between gap-3 text-xs transition-all shadow-sm w-full min-h-fit overflow-hidden ${
                    isSelected
                      ? 'border-teal-500/60 bg-teal-950/20 shadow-teal-500/10'
                      : 'border-indigo-900/40 hover:border-indigo-500/50'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleSelectItem(itemKey)}
                      className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 shrink-0 mt-0.5"
                      title={isSelected ? (language === 'ru' ? 'Снять выбор' : 'Deselect') : (language === 'ru' ? 'Выбрать' : 'Select')}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4.5 h-4.5 text-teal-400" />
                      ) : (
                        <Square className="w-4.5 h-4.5 text-slate-600 hover:text-slate-400" />
                      )}
                    </button>
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 shadow-inner mt-0.5 ${
                        isBolus
                          ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                          : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      }`}
                    >
                      <Syringe className={`w-4 h-4 ${!isBolus ? 'transform rotate-90' : ''}`} />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-slate-100 text-sm flex items-center gap-1.5">
                          <span>{log.brand || (isBolus ? profile.bolusInsulinName : profile.basalInsulinName) || (language === 'ru' ? 'Инсулин' : 'Insulin')}</span>
                          <span className={isBolus ? 'text-indigo-400 font-black' : 'text-sky-400 font-black'}>
                            {log.units} {t('units_short')}
                          </span>
                        </span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                            isBolus
                              ? 'bg-indigo-950/90 text-indigo-300 border border-indigo-800/80'
                              : 'bg-sky-950/90 text-sky-300 border border-sky-800/80'
                          }`}
                        >
                          {isBolus ? t('stream_bolus_badge') : t('stream_basal_badge')}
                        </span>

                        {isBolusLag && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse flex items-center gap-1">
                            <Hourglass className="w-3 h-3" />
                            {language === 'ru' ? `Пауза 15м (отсчет через ${bolusLagRemaining}м)` : `Pause 15m (starts in ${bolusLagRemaining}m)`}
                          </span>
                        )}

                        {isBolusActive && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                            {language === 'ru' ? `3ч активен (${195 - elapsedMinutes}м ост.)` : `3h active (${195 - elapsedMinutes}m left)`}
                          </span>
                        )}

                        {isBasalLag && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse flex items-center gap-1">
                            <Hourglass className="w-3 h-3" />
                            {language === 'ru' ? `Пауза 60м (отсчет через ${basalLagRemaining}м)` : `Pause 60m (starts in ${basalLagRemaining}m)`}
                          </span>
                        )}

                        {isBasalActive && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-sky-500/10 text-sky-300 border border-sky-500/20">
                            {language === 'ru' ? `23ч активен (~${basalHoursRemaining}ч ост.)` : `23h active (~${basalHoursRemaining}h left)`}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2 mt-0.5 text-[11px] text-slate-400">
                        <span className="shrink-0">{formatTimestamp(log.timestamp)}</span>
                        {log.notes && <span className="text-slate-400 italic break-words whitespace-normal leading-relaxed flex-1">"{log.notes}"</span>}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => startEditInsulin(log)}
                      title={language === 'ru' ? 'Редактировать значение инсулина' : 'Edit insulin entry'}
                      className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-indigo-500/10 rounded-lg transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteInsulin(log.id)}
                      title={language === 'ru' ? 'Удалить запись инсулина' : 'Delete insulin entry'}
                      className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            }

            if (item.kind === 'glucose') {
              const reading = item.data;
              const isLow = reading.value < profile.hypoThreshold;
              const isHigh = reading.value > profile.hyperThreshold;
              const itemKey = `glucose:${reading.id}`;
              const isSelected = selectedKeys.has(itemKey);
              return (
                <div
                  key={reading.id}
                  className={`bg-[#091117] border rounded-2xl p-3.5 flex items-start justify-between gap-3 text-xs transition-all shadow-sm w-full min-h-fit overflow-hidden ${
                    isSelected
                      ? 'border-teal-500/60 bg-teal-950/20 shadow-teal-500/10'
                      : 'border-slate-800/90 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleSelectItem(itemKey)}
                      className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 shrink-0 mt-0.5"
                      title={isSelected ? (language === 'ru' ? 'Снять выбор' : 'Deselect') : (language === 'ru' ? 'Выбрать' : 'Select')}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4.5 h-4.5 text-teal-400" />
                      ) : (
                        <Square className="w-4.5 h-4.5 text-slate-600 hover:text-slate-400" />
                      )}
                    </button>
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 mt-0.5 ${
                        isLow
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          : isHigh
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                      }`}
                    >
                      <Activity className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-100 text-sm">
                          {reading.value.toFixed(1)} {t('mmol_l')}
                        </span>
                        <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded-full text-slate-300">
                          {mealContextLabels[reading.mealContext] || reading.mealContext}
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2 mt-0.5 text-[11px] text-slate-400">
                        <span className="shrink-0">{formatTimestamp(reading.timestamp)}</span>
                        {reading.notes && <span className="text-slate-400 italic break-words whitespace-normal leading-relaxed flex-1">"{reading.notes}"</span>}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => startEditGlucose(reading)}
                      title={language === 'ru' ? 'Редактировать запись глюкозы' : 'Edit glucose entry'}
                      className="p-1.5 text-slate-400 hover:text-teal-400 hover:bg-teal-500/10 rounded-lg transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGlucose(reading.id)}
                      title={language === 'ru' ? 'Удалить запись сахара' : 'Delete glucose entry'}
                      className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            }

            if (item.kind === 'food') {
              const food = item.data;
              const itemKey = `food:${food.id}`;
              const isSelected = selectedKeys.has(itemKey);
              return (
                <div
                  key={food.id}
                  className={`bg-[#091117] border rounded-2xl p-3.5 flex items-start justify-between gap-3 text-xs transition-all shadow-sm w-full min-h-fit overflow-hidden ${
                    isSelected
                      ? 'border-teal-500/60 bg-teal-950/20 shadow-teal-500/10'
                      : 'border-amber-900/30 hover:border-amber-500/40'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleSelectItem(itemKey)}
                      className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 shrink-0 mt-0.5"
                      title={isSelected ? (language === 'ru' ? 'Снять выбор' : 'Deselect') : (language === 'ru' ? 'Выбрать' : 'Select')}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4.5 h-4.5 text-teal-400" />
                      ) : (
                        <Square className="w-4.5 h-4.5 text-slate-600 hover:text-slate-400" />
                      )}
                    </button>
                    <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center justify-center font-bold shrink-0 mt-0.5">
                      <Utensils className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-100 text-sm">
                          {food.totalXE ?? food.breadUnits ?? (food.totalCarbs ? parseFloat((food.totalCarbs / 12).toFixed(1)) : 0)} {t('xe_short')} ({food.totalCarbs ?? food.carbsGrams ?? (food.totalXE ? Math.round(food.totalXE * 12) : 0)}{language === 'ru' ? 'г угл' : 'g carbs'})
                        </span>
                        {food.items && food.items.length > 0 && (
                          <span className="text-[10px] bg-slate-800 text-teal-300 font-semibold px-2 py-0.5 rounded-full border border-slate-700">
                            {food.items.reduce((s, i) => s + (i.weightGrams || 0), 0)}{t('grams_short')}
                          </span>
                        )}
                        <span className="text-[10px] bg-amber-950/80 text-amber-300 border border-amber-800/80 px-2 py-0.5 rounded-full">
                          {language === 'ru' ? 'Прием пищи' : 'Meal'}
                        </span>
                        {(food.insulinUnits || food.calculatedInsulinDose || food.insulinDose) && (
                          <span className="text-[10px] bg-indigo-950/90 text-indigo-300 border border-indigo-700/80 px-2 py-0.5 rounded-full flex items-center gap-1 font-bold shadow-sm">
                            <Syringe className="w-3 h-3 text-indigo-400" />
                            <span>
                              {food.insulinUnits || food.calculatedInsulinDose || food.insulinDose} {t('units_short')}
                              {food.insulinBrand ? ` (${food.insulinBrand})` : ''}
                            </span>
                          </span>
                        )}
                        {food.basalBackgroundUnits && (
                          <span className="text-[10px] bg-sky-950/90 text-sky-300 border border-sky-700/80 px-2 py-0.5 rounded-full flex items-center gap-1 font-semibold">
                            <span>{language === 'ru' ? 'Фон' : 'Basal'}: {food.basalBackgroundUnits} {t('units_short')} {food.basalBackgroundBrand ? `(${food.basalBackgroundBrand})` : ''}</span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2 text-[11px] text-slate-400 mt-1 min-w-0">
                        <span className="shrink-0 font-semibold text-slate-400">{formatTimestamp(food.timestamp)}:</span>
                        {(() => {
                          const composition = (food.items && food.items.length > 0)
                            ? food.items.map((i) => formatFoodItemDisplay(i, t('grams_short'))).join(', ')
                            : (food.foodName || food.dishComposition || food.name || food.notes || '');

                          if (!composition) return null;

                          return (
                            <span className="text-slate-200 font-medium break-words whitespace-normal leading-relaxed flex-1">
                              {composition}
                            </span>
                          );
                        })()}
                      </div>
                      {food.notes && food.foodName && food.notes !== food.foodName && (
                        <div className="text-[10px] text-slate-400 italic">
                          "{food.notes}"
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action edit & delete for food */}
                  <div className="flex items-center gap-1 shrink-0 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => startEditFood(food)}
                      title={language === 'ru' ? 'Редактировать запись еды' : 'Edit food entry'}
                      className="p-1.5 text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 rounded-lg transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {onDeleteFood && (
                      <button
                        type="button"
                        onClick={() => onDeleteFood(food.id)}
                        title={language === 'ru' ? 'Удалить запись питания' : 'Delete food entry'}
                        className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            return null;
          })
        )}

        {filteredItems.length > displayLimit && (
          <div className="pt-2 pb-1 text-center flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setDisplayLimit((prev) => Math.min(prev + 30, filteredItems.length))}
              className="px-3.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-teal-300 text-xs font-bold border border-slate-700 hover:border-teal-500/40 transition flex items-center gap-1.5 active:scale-95 shadow-sm"
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span>
                {language === 'ru'
                  ? `Показать ещё (+30 из ${filteredItems.length - displayLimit})`
                  : `Show more (+30 of ${filteredItems.length - displayLimit})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDisplayLimit(filteredItems.length)}
              className="px-3 py-1.5 rounded-xl bg-slate-800/50 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-xs font-semibold border border-slate-800 transition active:scale-95"
            >
              {language === 'ru' ? 'Показать все' : 'Show all'}
            </button>
          </div>
        )}
      </div>

      {/* EDIT MODAL FOR INSULIN & GLUCOSE */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111e28] border border-slate-700 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4 animate-in fade-in zoom-in duration-150 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="font-bold text-slate-100 text-sm flex items-center gap-2">
                <Pencil className="w-4 h-4 text-teal-400" />
                <span>
                  {editingItem.kind === 'insulin'
                    ? (language === 'ru' ? 'Редактирование записи инсулина' : 'Edit Insulin Entry')
                    : editingItem.kind === 'food'
                    ? (language === 'ru' ? 'Редактирование записи еды' : 'Edit Food Entry')
                    : (language === 'ru' ? 'Редактирование записи глюкозы' : 'Edit Glucose Entry')}
                </span>
              </h4>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editingItem.kind === 'insulin' && (
              <div className="space-y-4">
                {/* Insulin Dosage */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Доза инсулина (ед)' : 'Insulin dose (u)'}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={editInsulinUnits}
                    onChange={(e) => setEditInsulinUnits(e.target.value)}
                    className="w-full bg-[#091117] border border-slate-700 rounded-xl px-3.5 py-2.5 text-base font-bold text-teal-300 focus:outline-none focus:border-teal-500"
                    placeholder="4.0"
                  />
                </div>

                {/* Insulin Type */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Тип инсулина' : 'Insulin type'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditInsulinType('bolus')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                        editInsulinType === 'bolus'
                          ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500'
                          : 'bg-[#091117] text-slate-400 border-slate-800'
                      }`}
                    >
                      {language === 'ru' ? 'Короткий (Болюс)' : 'Short-acting (Bolus)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditInsulinType('basal')}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                        editInsulinType === 'basal'
                          ? 'bg-sky-600/30 text-sky-300 border-sky-500'
                          : 'bg-[#091117] text-slate-400 border-slate-800'
                      }`}
                    >
                      {language === 'ru' ? 'Длинный (Базальный)' : 'Long-acting (Basal)'}
                    </button>
                  </div>
                </div>

                {/* Brand Name */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Название препарата' : 'Medication brand'}
                  </label>
                  <input
                    type="text"
                    value={editInsulinBrand}
                    onChange={(e) => setEditInsulinBrand(e.target.value)}
                    className="w-full bg-[#091117] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-teal-500"
                    placeholder={editInsulinType === 'bolus' ? 'НовоРапид / Humalog' : 'Лантус / Tresiba'}
                  />
                </div>

                {/* Date & Time */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      {language === 'ru' ? 'Дата' : 'Date'}
                    </label>
                    <input
                      type="date"
                      value={editInsulinDate}
                      onChange={(e) => setEditInsulinDate(e.target.value)}
                      className="w-full bg-[#091117] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      {language === 'ru' ? 'Время' : 'Time'}
                    </label>
                    <input
                      type="time"
                      value={editInsulinTime}
                      onChange={(e) => setEditInsulinTime(e.target.value)}
                      className="w-full bg-[#091117] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Заметка' : 'Note'}
                  </label>
                  <input
                    type="text"
                    value={editInsulinNotes}
                    onChange={(e) => setEditInsulinNotes(e.target.value)}
                    className="w-full bg-[#091117] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-teal-500"
                    placeholder={language === 'ru' ? 'Примечания (например, на обед)' : 'Notes (e.g. for lunch)'}
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteInsulin(editingItem.id);
                      setEditingItem(null);
                    }}
                    className="text-xs text-rose-400 hover:text-rose-300 font-semibold flex items-center gap-1 px-3 py-2 rounded-xl hover:bg-rose-500/10 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('btn_delete')}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingItem(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 transition"
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveInsulinEdit}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-950 bg-teal-400 hover:bg-teal-300 transition flex items-center gap-1 shadow-md"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('save')}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {editingItem.kind === 'glucose' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Уровень глюкозы (ммоль/л)' : 'Blood glucose (mmol/L)'}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={editGlucoseVal}
                    onChange={(e) => setEditGlucoseVal(e.target.value)}
                    className="w-full bg-[#091117] border border-slate-700 rounded-xl px-3.5 py-2.5 text-base font-bold text-teal-300 focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Контекст' : 'Context'}
                  </label>
                  <select
                    value={editMealContext}
                    onChange={(e) => setEditMealContext(e.target.value as MealContext)}
                    className="w-full bg-[#091117] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-teal-500"
                  >
                    {Object.entries(mealContextLabels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Date & Time */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      {language === 'ru' ? 'Дата' : 'Date'}
                    </label>
                    <input
                      type="date"
                      value={editGlucoseDate}
                      onChange={(e) => setEditGlucoseDate(e.target.value)}
                      className="w-full bg-[#091117] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      {language === 'ru' ? 'Время' : 'Time'}
                    </label>
                    <input
                      type="time"
                      value={editGlucoseTime}
                      onChange={(e) => setEditGlucoseTime(e.target.value)}
                      className="w-full bg-[#091117] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Заметка' : 'Note'}
                  </label>
                  <input
                    type="text"
                    value={editGlucoseNotes}
                    onChange={(e) => setEditGlucoseNotes(e.target.value)}
                    className="w-full bg-[#091117] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100"
                    placeholder={language === 'ru' ? 'Примечания' : 'Notes'}
                  />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteGlucose(editingItem.id);
                      setEditingItem(null);
                    }}
                    className="text-xs text-rose-400 hover:text-rose-300 font-semibold flex items-center gap-1 px-3 py-2 rounded-xl hover:bg-rose-500/10 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('btn_delete')}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingItem(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 transition"
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveGlucoseEdit}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-950 bg-teal-400 hover:bg-teal-300 transition flex items-center gap-1 shadow-md"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('save')}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {editingItem.kind === 'food' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Количество Хлебных Единиц (ХЕ)' : 'Bread Units (BU)'}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={editFoodXE}
                    onChange={(e) => {
                      const xeVal = e.target.value;
                      setEditFoodXE(xeVal);
                      const xeNum = parseFloat(xeVal.replace(',', '.')) || 0;
                      setEditFoodCarbs(Math.round(xeNum * 12).toString());
                    }}
                    className="w-full bg-[#091117] border border-slate-700 rounded-xl px-3.5 py-2.5 text-base font-bold text-amber-300 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Углеводы (г)' : 'Carbohydrates (g)'}
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={editFoodCarbs}
                    onChange={(e) => {
                      const carbsVal = e.target.value;
                      setEditFoodCarbs(carbsVal);
                      const carbsNum = parseFloat(carbsVal.replace(',', '.')) || 0;
                      setEditFoodXE((carbsNum / 12).toFixed(1));
                    }}
                    className="w-full bg-[#091117] border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Масса порции (г)' : 'Portion weight (g)'}
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const w = Math.max(10, (parseFloat(editFoodWeight) || 100) - 10);
                        handleWeightChangeInModal(String(w));
                      }}
                      className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-white font-bold flex items-center justify-center text-xs border border-slate-700 transition"
                      title="-10г"
                    >
                      -10
                    </button>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={editFoodWeight}
                      onChange={(e) => handleWeightChangeInModal(e.target.value)}
                      className="flex-1 bg-[#091117] border border-slate-700 rounded-xl px-3.5 py-2.5 text-base font-bold text-teal-300 text-center focus:outline-none focus:border-teal-400"
                      placeholder="150"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const w = (parseFloat(editFoodWeight) || 100) + 10;
                        handleWeightChangeInModal(String(w));
                      }}
                      className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-white font-bold flex items-center justify-center text-xs border border-slate-700 transition"
                      title="+10г"
                    >
                      +10
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {language === 'ru' ? 'Изменение массы синхронизируется с калькулятором ХЕ' : 'Weight changes automatically sync with XE calculator'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    {language === 'ru' ? 'Название / Описание еды (точная масса на каждый продукт)' : 'Food name / description (exact weight per product)'}
                  </label>
                  <textarea
                    rows={2}
                    value={editFoodName}
                    onChange={(e) => setEditFoodName(e.target.value)}
                    className="w-full bg-[#091117] border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500 resize-y break-words"
                    placeholder={language === 'ru' ? 'Например: Гречка варёная (150г), куриная грудка (100г)' : 'e.g. Buckwheat (150g), chicken breast (100g)'}
                  />
                </div>

                {/* Date & Time */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      {language === 'ru' ? 'Дата' : 'Date'}
                    </label>
                    <input
                      type="date"
                      value={editFoodDate}
                      onChange={(e) => setEditFoodDate(e.target.value)}
                      className="w-full bg-[#091117] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      {language === 'ru' ? 'Время' : 'Time'}
                    </label>
                    <input
                      type="time"
                      value={editFoodTime}
                      onChange={(e) => setEditFoodTime(e.target.value)}
                      className="w-full bg-[#091117] border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      if (onDeleteFood) onDeleteFood(editingItem.id);
                      setEditingItem(null);
                    }}
                    className="text-xs text-rose-400 hover:text-rose-300 font-semibold flex items-center gap-1 px-3 py-2 rounded-xl hover:bg-rose-500/10 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('btn_delete')}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingItem(null)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 transition"
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveFoodEdit}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 transition flex items-center gap-1 shadow-md"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t('save')}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
