import React, { useState, useRef } from 'react';
import {
  X,
  Plus,
  Trash2,
  Sparkles,
  Camera,
  Check,
  Search,
  BookOpen,
  Info,
  Loader2,
  Upload,
  RefreshCw,
  AlertCircle,
  Maximize2,
  Move,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { ZoomableImageViewerModal } from '../../ZoomableImageViewerModal';
import {
  CalorieMealType,
  MealRecord,
  MealFoodItem,
} from '../../../types';
import {
  REFERENCE_FOOD_DATABASE,
  FoodReferenceItem,
} from '../../../data/foodReferenceDatabase';
import { fetchWithRetry } from '../../../utils/fetchWithRetry';
import { useTranslation } from '../../../i18n/LanguageContext';
import {
  schedulePostprandialReminder,
  loadPostprandialSettings,
} from '../../../utils/glucoseTimer';
import { compressImageForAI } from '../../../utils/imageCompressor';

interface AddMealModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveMeal: (meal: MealRecord) => void;
  initialMealType?: CalorieMealType;
}

export const AddMealModal: React.FC<AddMealModalProps> = ({
  isOpen,
  onClose,
  onSaveMeal,
  initialMealType = 'breakfast',
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [mealType, setMealType] = useState<CalorieMealType>(initialMealType);
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState<string>(
    new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  );
  const [items, setItems] = useState<MealFoodItem[]>([]);
  const [aiDescription, setAiDescription] = useState('');
  const [isAiParsing, setIsAiParsing] = useState(false);

  // Photo recognition states
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [aiAnalysisSummary, setAiAnalysisSummary] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isEnlargedPhotoOpen, setIsEnlargedPhotoOpen] = useState(false);

  // Draggable / Pannable Modal state & Zoom scale
  const [modalPos, setModalPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isModalDragging, setIsModalDragging] = useState<boolean>(false);
  const [modalScale, setModalScale] = useState<number>(1);

  const modalPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  modalPosRef.current = modalPos;
  const isModalDraggingRef = useRef<boolean>(false);
  const modalDragRef = useRef<{ startX: number; startY: number; initX: number; initY: number }>({
    startX: 0,
    startY: 0,
    initX: 0,
    initY: 0,
  });

  // Reset modal position and zoom scale whenever modal is opened
  React.useEffect(() => {
    if (isOpen) {
      setModalPos({ x: 0, y: 0 });
      modalPosRef.current = { x: 0, y: 0 };
      setIsModalDragging(false);
      isModalDraggingRef.current = false;
      setModalScale(1);
    }
  }, [isOpen]);

  const handleMoveLeft = (dist = 80) => {
    setModalPos((prev) => {
      const next = { ...prev, x: prev.x - dist };
      modalPosRef.current = next;
      return next;
    });
  };

  const handleMoveRight = (dist = 80) => {
    setModalPos((prev) => {
      const next = { ...prev, x: prev.x + dist };
      modalPosRef.current = next;
      return next;
    });
  };

  const handleResetPosAndZoom = () => {
    setModalPos({ x: 0, y: 0 });
    modalPosRef.current = { x: 0, y: 0 };
    setModalScale(1);
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, input, textarea, a, select')) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    isModalDraggingRef.current = true;
    setIsModalDragging(true);
    modalDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initX: modalPosRef.current.x,
      initY: modalPosRef.current.y,
    };
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isModalDraggingRef.current) return;
    e.preventDefault();
    const dx = e.clientX - modalDragRef.current.startX;
    const dy = e.clientY - modalDragRef.current.startY;
    const next = {
      x: Math.round(modalDragRef.current.initX + dx),
      y: Math.round(modalDragRef.current.initY + dy),
    };
    modalPosRef.current = next;
    setModalPos(next);
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!isModalDraggingRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    isModalDraggingRef.current = false;
    setIsModalDragging(false);
  };

  const handleHeaderPointerCancel = (e: React.PointerEvent<HTMLElement>) => {
    if (!isModalDraggingRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    isModalDraggingRef.current = false;
    setIsModalDragging(false);
  };

  // Manual Quick Add fields
  const [quickName, setQuickName] = useState('');
  const [quickWeight, setQuickWeight] = useState<number>(100);
  const [quickKcal100, setQuickKcal100] = useState<number>(150);
  const [quickCarbs100, setQuickCarbs100] = useState<number>(20);
  const [quickProtein100, setQuickProtein100] = useState<number>(8);
  const [quickFat100, setQuickFat100] = useState<number>(5);

  // Catalog search
  const [catalogSearch, setCatalogSearch] = useState('');
  const [showCatalog, setShowCatalog] = useState(false);

  if (!isOpen) return null;

  const catalogFiltered = REFERENCE_FOOD_DATABASE.filter((f) =>
    f.name.toLowerCase().includes(catalogSearch.toLowerCase().trim())
  ).slice(0, 8);

  const handleSelectFromCatalog = (item: FoodReferenceItem) => {
    setQuickName(item.name);
    setQuickWeight(item.default_portion_g || 100);
    setQuickKcal100(item.kcal_per_100g);
    setQuickCarbs100(item.carbs_per_100g);
    setQuickProtein100(item.protein_per_100g);
    setQuickFat100(item.fat_per_100g);
    setShowCatalog(false);
  };

  const handleAddItem = () => {
    if (!quickName.trim() || quickWeight <= 0) return;

    const carbs = Number(((quickCarbs100 * quickWeight) / 100).toFixed(1));
    const calories = Math.round((quickKcal100 * quickWeight) / 100);
    const protein = Number(((quickProtein100 * quickWeight) / 100).toFixed(1));
    const fat = Number(((quickFat100 * quickWeight) / 100).toFixed(1));

    const newItem: MealFoodItem = {
      id: `item_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      name: quickName.trim(),
      weightGrams: quickWeight,
      calories,
      carbs,
      protein,
      fat,
      isEstimated: false,
    };

    setItems((prev) => [...prev, newItem]);
    setQuickName('');
    setQuickWeight(100);
    setQuickKcal100(150);
    setQuickCarbs100(20);
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  // Trigger file input
  const handleOpenPhotoPicker = () => {
    setPhotoError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  // Process photo selection & send to Gemini AI Food Vision
  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      setPhotoError('Размер фото превышает 20 МБ. Пожалуйста, выберите изображение меньшего размера.');
      return;
    }

    try {
      const compressed = await compressImageForAI(file, 1024, 1024, 0.82);
      setPhotoBase64(compressed.base64);
      analyzePhotoWithAI(compressed.base64, 'image/jpeg');
    } catch {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = reader.result as string;
        setPhotoBase64(base64Data);
        analyzePhotoWithAI(base64Data, file.type || 'image/jpeg');
      };
      reader.onerror = () => {
        setPhotoError('Не удалось прочитать файл фото.');
      };
      reader.readAsDataURL(file);
    }
  };

  // AI photo analyzer call
  const analyzePhotoWithAI = async (base64Img: string, mimeType: string) => {
    setIsAnalyzingPhoto(true);
    setPhotoError(null);
    setAiAnalysisSummary(null);

    try {
      const res = await fetchWithRetry('/api/gemini/calculate-food', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoBase64: base64Img,
          mimeType: mimeType,
          foodInput: aiDescription.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        const result = data.data;

        // Convert AI items to MealFoodItem
        if (Array.isArray(result.items) && result.items.length > 0) {
          const newMealItems: MealFoodItem[] = result.items.map((it: any, idx: number) => {
            const carbs = typeof it.carbs === 'number' ? Number(it.carbs.toFixed(1)) : 0;
            const weightGrams = typeof it.weightGrams === 'number' ? Math.round(it.weightGrams) : 100;
            const calories = typeof it.calories === 'number' ? Math.round(it.calories) : Math.round(carbs * 4);
            const protein = typeof it.protein === 'number' ? Number(it.protein.toFixed(1)) : (typeof it.proteins === 'number' ? Number(it.proteins.toFixed(1)) : 0);
            const fat = typeof it.fat === 'number' ? Number(it.fat.toFixed(1)) : (typeof it.fats === 'number' ? Number(it.fats.toFixed(1)) : 0);

            return {
              id: `photo_item_${Date.now()}_${idx}`,
              name: it.name || 'Блюдо на фото',
              weightGrams,
              calories,
              carbs,
              protein,
              fat,
              isEstimated: true,
            };
          });

          setItems((prev) => [...prev, ...newMealItems]);
        } else {
          setPhotoError(
            result.aiAnalysis ||
              'На фото не удалось распознать отдельные блюда. Попробуйте сделать фото ближе или введите описание ниже.'
          );
        }

        if (result.aiAnalysis) {
          setAiAnalysisSummary(result.aiAnalysis);
        }

        if (result.mealType && ['breakfast', 'lunch', 'dinner', 'snack'].includes(result.mealType)) {
          setMealType(result.mealType as CalorieMealType);
        }
      } else {
        throw new Error(data.error || 'Не удалось распознать блюдо по фото.');
      }
    } catch (err: any) {
      console.warn('AI Food photo recognition error:', err);
      setPhotoError(
        err?.message || 'Не удалось распознать блюдо по фото. Пожалуйста, попробуйте ещё раз.'
      );
    } finally {
      setIsAnalyzingPhoto(false);
    }
  };

  // AI Free-text parser
  const handleParseAiText = async () => {
    if (!aiDescription.trim() || isAiParsing) return;
    setIsAiParsing(true);
    try {
      // Find matches from food database or estimate
      const words = aiDescription.toLowerCase().split(/[,\s+]+/);
      const matchedItems: MealFoodItem[] = [];

      REFERENCE_FOOD_DATABASE.forEach((f) => {
        if (words.some((w) => w.length > 3 && f.name.toLowerCase().includes(w))) {
          const w = f.default_portion_g || 100;
          const carbs = Number(((f.carbs_per_100g * w) / 100).toFixed(1));
          matchedItems.push({
            id: `ai_${Date.now()}_${f.id}`,
            name: f.name,
            weightGrams: w,
            calories: Math.round((f.kcal_per_100g * w) / 100),
            carbs,
            protein: Number(((f.protein_per_100g * w) / 100).toFixed(1)),
            fat: Number(((f.fat_per_100g * w) / 100).toFixed(1)),
            isEstimated: true,
          });
        }
      });

      if (matchedItems.length > 0) {
        setItems((prev) => [...prev, ...matchedItems]);
        setAiDescription('');
      } else {
        // Fallback item
        const fallback: MealFoodItem = {
          id: `ai_${Date.now()}`,
          name: aiDescription.trim(),
          weightGrams: 200,
          calories: 250,
          carbs: 25,
          protein: 15,
          fat: 8,
          isEstimated: true,
        };
        setItems((prev) => [...prev, fallback]);
        setAiDescription('');
      }
    } catch (e) {
      console.warn('AI Parsing error:', e);
    } finally {
      setIsAiParsing(false);
    }
  };

  // Totals
  const totalCalories = items.reduce((s, i) => s + i.calories, 0);
  const totalProtein = Number(items.reduce((s, i) => s + i.protein, 0).toFixed(1));
  const totalFat = Number(items.reduce((s, i) => s + i.fat, 0).toFixed(1));
  const totalCarbs = Number(items.reduce((s, i) => s + i.carbs, 0).toFixed(1));

  const handleSave = () => {
    if (items.length === 0) return;

    const newRecord: MealRecord = {
      id: `meal_${Date.now()}`,
      date,
      mealType,
      items,
      totalCalories,
      totalProtein,
      totalFat,
      totalCarbs,
      totalFiber: 0,
      timestamp: `${date}T${time}:00`,
    };

    onSaveMeal(newRecord);

    // Schedule intelligent postprandial 2-hour reminder if enabled in settings
    try {
      const pSettings = loadPostprandialSettings();
      if (pSettings.enabled && pSettings.autoScheduleOnMealSave) {
        const mealSummary = items.map((it) => it.name).join(', ');
        schedulePostprandialReminder({
          mealName: mealSummary || (isEn ? 'Meal' : 'Прием пищи'),
          totalXE: parseFloat((totalCarbs / 12).toFixed(1)),
          carbsGrams: totalCarbs,
          durationMinutes: pSettings.durationMinutes || 120,
          source: 'calorie_add_meal',
        });
      }
    } catch {}

    onClose();
  };

  return (
    <div 
      onWheel={(e) => {
        if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
          const delta = e.shiftKey ? e.deltaY : e.deltaX;
          handleMoveRight(-Math.round(delta * 0.7));
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto overflow-x-auto overscroll-contain touch-pan-x touch-pan-y"
    >
      {/* Floating Left Edge Lateral Pan Button when zoomed or offset */}
      {(modalScale > 1.0 || modalPos.x !== 0) && (
        <button
          type="button"
          onClick={() => handleMoveRight(90)}
          className="fixed left-2 sm:left-4 top-1/2 -translate-y-1/2 z-[60] p-2.5 sm:p-3 rounded-full bg-slate-900/95 text-teal-300 border border-teal-500/60 shadow-[0_0_25px_rgba(20,184,166,0.4)] hover:bg-teal-500/25 active:scale-90 transition flex items-center justify-center cursor-pointer backdrop-blur-md group"
          title={isEn ? 'Pan right (show left part)' : 'Сдвинуть окно вправо (показать левую часть)'}
          aria-label={isEn ? 'Pan right' : 'Сдвинуть вправо'}
        >
          <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6 text-teal-400 group-hover:-translate-x-0.5 transition-transform" />
        </button>
      )}

      {/* Floating Right Edge Lateral Pan Button when zoomed or offset */}
      {(modalScale > 1.0 || modalPos.x !== 0) && (
        <button
          type="button"
          onClick={() => handleMoveLeft(90)}
          className="fixed right-2 sm:right-4 top-1/2 -translate-y-1/2 z-[60] p-2.5 sm:p-3 rounded-full bg-slate-900/95 text-teal-300 border border-teal-500/60 shadow-[0_0_25px_rgba(20,184,166,0.4)] hover:bg-teal-500/25 active:scale-90 transition flex items-center justify-center cursor-pointer backdrop-blur-md group"
          title={isEn ? 'Pan left (show right part)' : 'Сдвинуть окно влево (показать правую часть)'}
          aria-label={isEn ? 'Pan left' : 'Сдвинуть влево'}
        >
          <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 text-teal-400 group-hover:translate-x-0.5 transition-transform" />
        </button>
      )}

      {/* Hidden File Input for Photo Recognition */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePhotoFileChange}
        className="hidden"
      />

      <div 
        style={{
          transform: `translate3d(${modalPos.x}px, ${modalPos.y}px, 0) scale(${modalScale})`,
          transformOrigin: 'center center',
          transition: isModalDragging ? 'none' : 'transform 0.15s ease-out',
        }}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden my-6 select-text"
      >
        {/* Dedicated Lateral & Vertical Movement Grip Bar */}
        <div
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          onPointerCancel={handleHeaderPointerCancel}
          style={{ touchAction: 'none' }}
          className={`w-full py-1.5 px-3 sm:px-4 bg-gradient-to-r from-teal-950/70 via-slate-900/90 to-teal-950/70 border-b border-teal-500/30 flex items-center justify-between select-none shrink-0 ${
            isModalDragging ? 'cursor-grabbing bg-teal-900/40' : 'cursor-grab'
          }`}
          title={isEn ? 'Drag to move window sideways & vertically' : 'Зажмите и тяните для бокового и вертикального перемещения окна'}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="p-1 rounded bg-teal-500/20 text-teal-400 shrink-0">
              <Move className="w-3.5 h-3.5" />
            </div>
            <span className="text-[11px] font-bold text-teal-300 truncate">
              {isEn ? 'Lateral window pan' : 'Боковое перемещение окна'}
            </span>
            {(modalPos.x !== 0 || modalPos.y !== 0) && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-teal-500/20 text-teal-200 border border-teal-500/30 hidden xs:inline-block">
                X: {modalPos.x > 0 ? `+${modalPos.x}` : modalPos.x}px
              </span>
            )}
          </div>

          {/* Quick Lateral Step Buttons on Grip Bar */}
          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => handleMoveLeft(70)}
              className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-teal-500/30 text-teal-300 border border-teal-500/30 text-[11px] font-bold flex items-center gap-0.5 transition active:scale-95 cursor-pointer shadow-xs"
              title={isEn ? 'Move left (◀ 70px)' : 'Сдвинуть окно влево (◀ 70px)'}
            >
              <ChevronLeft className="w-3.5 h-3.5 text-teal-400" />
              <span>{isEn ? 'Left' : 'Влево'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleMoveRight(70)}
              className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-teal-500/30 text-teal-300 border border-teal-500/30 text-[11px] font-bold flex items-center gap-0.5 transition active:scale-95 cursor-pointer shadow-xs"
              title={isEn ? 'Move right (70px ▶)' : 'Сдвинуть окно вправо (70px ▶)'}
            >
              <span>{isEn ? 'Right' : 'Вправо'}</span>
              <ChevronRight className="w-3.5 h-3.5 text-teal-400" />
            </button>
            {(modalPos.x !== 0 || modalPos.y !== 0 || modalScale !== 1) && (
              <button
                type="button"
                onClick={handleResetPosAndZoom}
                className="px-1.5 py-0.5 rounded-lg bg-slate-800 hover:bg-rose-500/30 text-slate-300 hover:text-rose-200 border border-slate-700 text-[10px] font-bold transition active:scale-95 cursor-pointer"
                title={isEn ? 'Center window' : 'Центрировать окно'}
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Header with Drag / Move Support */}
        <div 
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          onPointerCancel={handleHeaderPointerCancel}
          onDoubleClick={handleResetPosAndZoom}
          style={{ touchAction: 'none' }}
          title={isEn ? 'Drag header to move window sideways & vertically • Double click to reset' : 'Зажмите шапку для перемещения окна влево/вправо и вверх/вниз • Двойной клик для сброса'}
          className={`p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between select-none ${
            isModalDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>{isEn ? 'Log Meal' : 'Запись приема пищи'}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'Calorie & PFC tracking • AI photo recognition' : 'Учет калорий и БЖУ • Фото-распознавание блюда'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2" onClick={(e) => e.stopPropagation()}>
            {/* Modal Lateral Movement Arrow Buttons */}
            <button
              type="button"
              onClick={() => handleMoveLeft(60)}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-500/25 text-teal-600 dark:text-teal-300 border border-slate-200 dark:border-slate-700 transition active:scale-95 cursor-pointer shadow-xs"
              title={isEn ? 'Move left (←)' : 'Сдвинуть влево (←)'}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleMoveRight(60)}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-500/25 text-teal-600 dark:text-teal-300 border border-slate-200 dark:border-slate-700 transition active:scale-95 cursor-pointer shadow-xs"
              title={isEn ? 'Move right (→)' : 'Сдвинуть вправо (→)'}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            {/* Modal Zoom & Position Reset Controls */}
            {(modalScale !== 1 || modalPos.x !== 0 || modalPos.y !== 0) && (
              <button
                type="button"
                onClick={handleResetPosAndZoom}
                className="px-2 py-1 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 border border-teal-500/40 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                title={isEn ? 'Reset position & zoom' : 'Сбросить положение и масштаб (100%)'}
              >
                <RotateCcw className="w-3 h-3" />
                <span>100%</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setModalScale((prev) => Math.min(1.4, Math.round((prev + 0.1) * 100) / 100))}
              disabled={modalScale >= 1.4}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 transition cursor-pointer"
              title={isEn ? 'Zoom window in (+)' : 'Увеличить окно (+)'}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setModalScale((prev) => Math.max(0.9, Math.round((prev - 0.1) * 100) / 100))}
              disabled={modalScale <= 0.9}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 transition cursor-pointer"
              title={isEn ? 'Zoom window out (-)' : 'Уменьшить окно (-)'}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            {/* Quick Photo Recognition Header Action Button */}
            <button
              id="btn-modal-header-photo-recognition"
              type="button"
              onClick={handleOpenPhotoPicker}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-slate-950 font-extrabold text-xs shadow-md shadow-teal-500/20 active:scale-95 transition flex items-center gap-1.5"
              title={isEn ? 'Take photo or upload image for AI recognition' : 'Сфотографировать блюдо или загрузить фото для распознавания'}
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEn ? 'Via photo' : 'По фото'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Meal Type & Date/Time */}
          <div className="space-y-3">
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'breakfast', label: isEn ? 'Breakfast' : 'Завтрак' },
                { id: 'lunch', label: isEn ? 'Lunch' : 'Обед' },
                { id: 'dinner', label: isEn ? 'Dinner' : 'Ужин' },
                { id: 'snack', label: isEn ? 'Snack' : 'Перекус' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMealType(m.id as CalorieMealType)}
                  className={`py-2 px-2 text-xs font-bold rounded-xl transition ${
                    mealType === m.id
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100"
              />
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* AI Photo Recognition & Smart Input Panel */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-950/30 via-indigo-950/20 to-slate-900/40 border border-teal-500/30 dark:border-teal-500/30 space-y-3 shadow-inner">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-teal-300">
                <Sparkles className="w-4 h-4 text-teal-400" />
                <span>{isEn ? 'AI Meal Recognition' : 'Распознавание блюда нейросетью'}</span>
              </div>
              <span className="text-[10px] font-semibold text-teal-400/80 bg-teal-500/10 px-2 py-0.5 rounded-full border border-teal-500/20">
                AI Vision
              </span>
            </div>

            {/* Photo Recognition Main Action Card */}
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <button
                id="btn-add-meal-photo-recognition"
                type="button"
                onClick={handleOpenPhotoPicker}
                disabled={isAnalyzingPhoto}
                className="w-full sm:w-auto flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-black text-xs shadow-lg shadow-teal-500/25 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isAnalyzingPhoto ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                    <span>{isEn ? 'AI analyzing photo...' : 'ИИ анализирует фото...'}</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4 text-slate-950" />
                    <span>{isEn ? 'Recognize by Photo' : 'Распознать по фото'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleOpenPhotoPicker}
                disabled={isAnalyzingPhoto}
                className="w-full sm:w-auto px-3.5 py-3 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
                title={isEn ? 'Select file from gallery' : 'Выбрать файл из галереи или памяти устройства'}
              >
                <Upload className="w-3.5 h-3.5 text-slate-400" />
                <span>{isEn ? 'Upload Photo' : 'Загрузить фото'}</span>
              </button>
            </div>

            {/* Photo Preview & Analysis Status */}
            {photoBase64 && (
              <div className="p-3 rounded-xl bg-slate-900/90 border border-teal-500/40 flex items-center gap-3">
                <div 
                  onClick={() => setIsEnlargedPhotoOpen(true)}
                  className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border border-slate-700 bg-black cursor-pointer group relative shadow-md"
                  title={isEn ? 'Click to enlarge and move image' : 'Нажмите, чтобы увеличить и перемещать изображение'}
                >
                  <img
                    src={photoBase64}
                    alt="Снимок блюда"
                    className="w-full h-full object-cover group-hover:scale-105 transition"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                    <Maximize2 className="w-4 h-4 text-white" />
                  </div>
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1">
                      {isAnalyzingPhoto ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-400" />
                          <span>Распознавание состава и калорий...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Фото распознано</span>
                        </>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoBase64(null);
                        setAiAnalysisSummary(null);
                      }}
                      className="text-[11px] text-slate-400 hover:text-rose-400 transition"
                    >
                      Удалить фото
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 line-clamp-2">
                    {isAnalyzingPhoto
                      ? 'Определение ингредиентов, массы, калорий, белков, жиров, углеводов...'
                      : aiAnalysisSummary || 'Продукты добавлены в список ниже. Проверьте и сохраните.'}
                  </p>
                </div>
              </div>
            )}

            {/* Photo Error notice */}
            {photoError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{photoError}</span>
              </div>
            )}

            {/* Text / Voice input row */}
            <div className="pt-1 border-t border-slate-800/80 flex gap-2">
              <input
                type="text"
                value={aiDescription}
                onChange={(e) => setAiDescription(e.target.value)}
                placeholder="Или введите текстом: гречка 150г, куриная грудка 120г, огурец..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-700 bg-slate-900/90 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-teal-500"
              />
              <button
                type="button"
                onClick={handleParseAiText}
                disabled={!aiDescription.trim() || isAiParsing}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs shadow-sm transition"
              >
                {isAiParsing ? '...' : 'Текст'}
              </button>
            </div>
          </div>

          {/* Add Product Manual or Catalog */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 bg-slate-50/50 dark:bg-slate-800/40">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {isEn ? 'Manual Entry & Food Reference' : 'Ручной ввод и справочник'}
              </span>
              <button
                type="button"
                onClick={() => setShowCatalog(!showCatalog)}
                className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 hover:underline cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{showCatalog ? (isEn ? 'Hide reference' : 'Скрыть справочник') : (isEn ? 'Select from database' : 'Выбрать из справочника')}</span>
              </button>
            </div>

            {showCatalog && (
              <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder={isEn ? 'Search database...' : 'Поиск по справочнику...'}
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-100"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {catalogFiltered.map((catItem) => (
                    <button
                      key={catItem.id}
                      type="button"
                      onClick={() => handleSelectFromCatalog(catItem)}
                      className="w-full text-left py-2 px-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs flex justify-between"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {catItem.name}
                      </span>
                      <span className="text-slate-400">
                        {catItem.kcal_per_100g} {isEn ? 'kcal' : 'ккал'} • {catItem.carbs_per_100g} {isEn ? 'g carbs' : 'г угл'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-2 space-y-1">
                <input
                  type="text"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  placeholder={isEn ? 'Food name (e.g., Oatmeal)' : 'Название продукта (напр. Овсяная каша)'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium"
                />
              </div>
              <div className="space-y-1">
                <input
                  type="number"
                  min="1"
                  value={quickWeight}
                  onChange={(e) => setQuickWeight(Number(e.target.value))}
                  placeholder={isEn ? 'Weight, g' : 'Вес, грамм'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 text-[11px]">
              <div>
                <label className="text-slate-400">{isEn ? 'Kcal/100g' : 'Ккал/100г'}</label>
                <input
                  type="number"
                  value={quickKcal100}
                  onChange={(e) => setQuickKcal100(Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="text-slate-400">{isEn ? 'Carbs/100g' : 'Угл/100г'}</label>
                <input
                  type="number"
                  value={quickCarbs100}
                  onChange={(e) => setQuickCarbs100(Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="text-slate-400">{isEn ? 'Prot/100g' : 'Бел/100г'}</label>
                <input
                  type="number"
                  value={quickProtein100}
                  onChange={(e) => setQuickProtein100(Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="text-slate-400">{isEn ? 'Fat/100g' : 'Жир/100г'}</label>
                <input
                  type="number"
                  value={quickFat100}
                  onChange={(e) => setQuickFat100(Number(e.target.value))}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleAddItem}
              disabled={!quickName.trim()}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 text-white dark:text-slate-900 font-bold text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'Add to meal list' : 'Добавить в список блюд'}</span>
            </button>
          </div>

          {/* List of current items in this meal */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {isEn ? `Products in this meal (${items.length}):` : `Продукты в этом приеме пищи (${items.length}):`}
              </span>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => setItems([])}
                  className="text-[11px] text-rose-500 hover:underline"
                >
                  {isEn ? 'Clear all' : 'Очистить всё'}
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <div className="p-6 text-center text-slate-400 text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
                <p>{isEn ? 'Add products via "Recognize by Photo", text, or reference database above' : 'Добавьте продукты через кнопку «Распознать по фото», текстом или из справочника выше'}</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                {items.map((it) => (
                  <div key={it.id} className="p-3 bg-white dark:bg-slate-900 flex items-center justify-between text-xs">
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <span>{it.name}</span>
                        <span className="font-normal text-slate-400">({it.weightGrams} {isEn ? 'g' : 'г'})</span>
                        {it.isEstimated && (
                          <span className="text-[10px] bg-teal-500/10 text-teal-400 border border-teal-500/20 px-1.5 py-0.2 rounded">
                            AI
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {it.calories} {isEn ? 'kcal' : 'ккал'} • {it.carbs} {isEn ? 'g carbs' : 'г угл'} • {isEn ? `P: ${it.protein}g / F: ${it.fat}g` : `Б: ${it.protein}г / Ж: ${it.fat}г`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(it.id)}
                      className="p-1 text-slate-400 hover:text-rose-500 rounded transition"
                      title={isEn ? 'Remove product' : 'Удалить продукт'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Meal Summary Banner */}
          {items.length > 0 && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                <span>{isEn ? 'Meal Total:' : 'Итого по приему пищи:'}</span>
                <span className="text-emerald-600 dark:text-emerald-400 text-sm font-extrabold">
                  {totalCalories} {isEn ? 'kcal' : 'ккал'}
                </span>
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400 flex justify-between">
                <span>{isEn ? `Carbs: ${totalCarbs} g` : `Углеводы: ${totalCarbs} г`}</span>
                <span>{isEn ? `Protein: ${totalProtein} g` : `Белки: ${totalProtein} г`}</span>
                <span>{isEn ? `Fats: ${totalFat} g` : `Жиры: ${totalFat} г`}</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/50">
          <button
            type="button"
            onClick={handleOpenPhotoPicker}
            disabled={isAnalyzingPhoto}
            className="px-3.5 py-2 rounded-xl border border-teal-500/40 bg-teal-500/10 hover:bg-teal-500/20 text-teal-300 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-teal-400" />
            <span>{isEn ? 'Photo Recognition' : 'Распознавание по фото'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              {isEn ? 'Cancel' : 'Отмена'}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={items.length === 0}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-xs shadow-md transition active:scale-95"
            >
              {isEn ? 'Save Meal' : 'Сохранить прием пищи'}
            </button>
          </div>
        </div>
      </div>

      {/* FULL ZOOMABLE & PANNABLE IMAGE LIGHTBOX */}
      <ZoomableImageViewerModal
        isOpen={isEnlargedPhotoOpen}
        imageUrl={photoBase64}
        title={isEn ? 'Meal Photo' : 'Фотография блюда'}
        onClose={() => setIsEnlargedPhotoOpen(false)}
      />
    </div>
  );
};

