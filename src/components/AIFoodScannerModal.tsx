import React, { useState, useEffect } from 'react';
import { Camera, Upload, X, Sparkles, Check, AlertCircle, Lock, Crown, Apple, Utensils, Calculator, ChevronRight, Info, BookmarkPlus, BookmarkCheck, Maximize2 } from 'lucide-react';
import { ZoomableImageViewerModal } from './ZoomableImageViewerModal';
import { FoodLog, FoodItem, UserProfile, UserSubscription, PlanConfig } from '../types';
import { isFeatureEnabledInUserPlan } from '../data/plansData';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { compressImageForAI } from '../utils/imageCompressor';
import { useTranslation } from '../i18n/LanguageContext';
import { saveUserCustomProduct, getCarbsPerXEPreference } from '../data/foodReferenceDatabase';
import { NutritionDatabaseService } from '../modules/nutrition/services/nutritionDatabaseService';
import { FoodReferenceItem } from '../modules/nutrition/types/nutrition.types';

interface AIFoodScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFoodAnalyzed: (foodLog: Omit<FoodLog, 'id'>, items?: FoodItem[]) => void;
  profile: UserProfile;
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
  onApplyToCalculator?: (items: FoodItem[], aiAnalysis?: string) => void;
  initialImage?: string | null;
}

export const AIFoodScannerModal: React.FC<AIFoodScannerModalProps> = ({
  isOpen,
  onClose,
  onFoodAnalyzed,
  profile,
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
  onApplyToCalculator,
  initialImage = null,
}) => {
  const { t, language } = useTranslation();
  const isUnlocked = isFeatureEnabledInUserPlan(subscription, plansConfig, 'ai_food_scanner');

  const [selectedImage, setSelectedImage] = useState<string | null>(initialImage);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [additionalText, setAdditionalText] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isEnlargedPhotoOpen, setIsEnlargedPhotoOpen] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<{
    mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
    items: FoodItem[];
    totalCarbs: number;
    totalXE: number;
    totalCalories: number;
    totalProteins: number;
    totalFats: number;
    aiAnalysis: string;
  } | null>(null);

  const [savedToDbKeys, setSavedToDbKeys] = useState<Set<string>>(() => new Set());
  const [saveSuccessToast, setSaveSuccessToast] = useState<string | null>(null);

  const getCleanItemName = (name: string): string => {
    return (name || '').replace(/\s*\(\d+\s*(?:г|g)\)$/i, '').trim();
  };

  const isItemInDb = (item: FoodItem, idx: number): boolean => {
    const cleanName = getCleanItemName(item.name).toLowerCase();
    const key = item.id || `scanner_${cleanName}_${idx}`;
    if (savedToDbKeys.has(key) || savedToDbKeys.has(cleanName)) return true;
    const customFoods = NutritionDatabaseService.getCustomFoods();
    return customFoods.some((cf) => cf.normalizedName === cleanName || cf.name.toLowerCase() === cleanName);
  };

  const handleSaveItemToDatabase = (item: FoodItem, idx: number) => {
    try {
      const cleanName = getCleanItemName(item.name);
      if (!cleanName) return;

      const customFoods = NutritionDatabaseService.getCustomFoods();
      const existingProduct = customFoods.find(
        (cf) => (cf.normalizedName || cf.name || '').toLowerCase().trim() === cleanName.toLowerCase().trim()
      );

      const weight = item.weightGrams && item.weightGrams > 0 ? item.weightGrams : 100;
      const carbs100 = item.carbsPer100g !== undefined 
        ? item.carbsPer100g 
        : (item.carbs !== undefined ? parseFloat(((item.carbs / weight) * 100).toFixed(1)) : 0);
      const kcal100 = item.caloriesPer100g !== undefined 
        ? item.caloriesPer100g 
        : (item.calories !== undefined ? Math.round((item.calories / weight) * 100) : 0);
      const prot100 = item.proteinsPer100g !== undefined 
        ? item.proteinsPer100g 
        : (item.proteins !== undefined ? parseFloat(((item.proteins / weight) * 100).toFixed(1)) : 0);
      const fat100 = item.fatsPer100g !== undefined 
        ? item.fatsPer100g 
        : (item.fats !== undefined ? parseFloat(((item.fats / weight) * 100).toFixed(1)) : 0);

      const xeStandard = getCarbsPerXEPreference ? getCarbsPerXEPreference() : 12;
      const xe100 = parseFloat((carbs100 / xeStandard).toFixed(2));
      const gramsPerXE = carbs100 > 0 ? parseFloat(((100 * xeStandard) / carbs100).toFixed(1)) : 0;

      const newProduct: FoodReferenceItem = {
        id: existingProduct?.id || `custom_photo_${Date.now()}_${idx}`,
        name: cleanName,
        normalizedName: cleanName.toLowerCase(),
        category: 'Мои продукты',
        categoryId: 'custom_user',
        aliases: [cleanName.toLowerCase()],
        unit: 'г',
        state: 'COOKED',
        kcal_per_100g: kcal100,
        carbs_per_100g: carbs100,
        protein_per_100g: prot100,
        fat_per_100g: fat100,
        xe_per_100g: xe100,
        grams_per_xe: gramsPerXE,
        default_portion_g: weight,
        gi: item.gi,
        gl: item.gl,
        clinicalNote: `Распознано ИИ по фото: порция ${weight}г содержит ${item.carbs ?? 0}г угл. (${item.xe ?? 0} ХЕ)`,
        source: 'custom',
        source_type: 'user',
        is_estimated: false,
        status: 'USER_VERIFIED',
      };

      saveUserCustomProduct(newProduct);

      const key = item.id || `scanner_${cleanName.toLowerCase()}_${idx}`;
      setSavedToDbKeys((prev) => new Set(prev).add(key).add(cleanName.toLowerCase()));

      if (existingProduct) {
        setSaveSuccessToast(
          language === 'en'
            ? `«${cleanName}» already in database (updated without duplicates)!`
            : `«${cleanName}» уже есть в справочнике ХЕ (данные обновлены без дублирования)!`
        );
      } else {
        setSaveSuccessToast(
          language === 'en'
            ? `«${cleanName}» saved to BU database (My Foods)!`
            : `«${cleanName}» сохранён в справочник ХЕ (раздел «Мои продукты»)!`
        );
      }
      setTimeout(() => setSaveSuccessToast(null), 3500);
    } catch (e) {
      console.error('Failed to save portion to reference DB:', e);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (initialImage) {
        setSelectedImage(initialImage);
      }
    } else {
      setAnalysisResult(null);
      setErrorMsg(null);
    }
  }, [isOpen, initialImage]);

  if (!isOpen) return null;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg(
        language === 'en'
          ? 'File size exceeds 20 MB. Please choose a smaller image.'
          : 'Размер файла превышает 20 МБ. Пожалуйста, выберите изображение меньшего размера.'
      );
      return;
    }

    try {
      const compressed = await compressImageForAI(file, 1024, 1024, 0.82);
      setMimeType(compressed.mimeType || 'image/jpeg');
      setSelectedImage(compressed.base64);
      setAnalysisResult(null);
    } catch (err) {
      console.warn('Image compression fallback:', err);
      setMimeType(file.type || 'image/jpeg');
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
        setAnalysisResult(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAnalyzePhoto = async () => {
    if (!isUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    if (!selectedImage) return;

    setIsLoading(true);
    setAnalysisResult(null);
    setErrorMsg(null);

    try {
      const res = await fetchWithRetry('/api/gemini/calculate-food', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoBase64: selectedImage,
          mimeType: mimeType || 'image/jpeg',
          foodInput: additionalText.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        setAnalysisResult(data.data);
      } else {
        throw new Error(
          data.error ||
            (language === 'en'
              ? 'Could not recognize food items on photo.'
              : 'Не удалось распознать состав блюда. Попробуйте сфотографировать ближе или укажите уточнение в поле ниже.')
        );
      }
    } catch (e: any) {
      console.error('Food scan error:', e);
      const isNetworkErr =
        !e?.message ||
        e.message === 'Failed to fetch' ||
        e.message.includes('fetch') ||
        e.message.includes('Network');
      setErrorMsg(
        isNetworkErr
          ? language === 'en'
            ? 'Connection issue or AI service busy. Please try again or enter food name in clarification field.'
            : 'Сервер ИИ временно занят или отсутствует соединение. Попробуйте нажать кнопку ещё раз или введите уточнение текстом.'
          : e.message ||
              (language === 'en'
                ? 'AI scan error. Please try again.'
                : 'Ошибка распознавания блюда. Пожалуйста, сделайте фото четче или добавьте текстовое пояснение.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveDirectly = () => {
    if (!analysisResult) return;
    const dishSummary = analysisResult.items?.map((i) => i.name).join(', ') || 'Блюдо по фото';
    onFoodAnalyzed({
      timestamp: new Date().toISOString(),
      foodName: dishSummary,
      name: dishSummary,
      dishComposition: dishSummary,
      notes: typeof analysisResult.aiAnalysis === 'string' ? analysisResult.aiAnalysis : dishSummary,
      mealType: analysisResult.mealType || 'lunch',
      items: analysisResult.items,
      totalCarbs: analysisResult.totalCarbs,
      carbsGrams: analysisResult.totalCarbs,
      totalXE: analysisResult.totalXE,
      breadUnits: analysisResult.totalXE,
      totalCalories: analysisResult.totalCalories,
      calories: analysisResult.totalCalories,
      totalProteins: analysisResult.totalProteins,
      proteinGrams: analysisResult.totalProteins,
      totalFats: analysisResult.totalFats,
      fatGrams: analysisResult.totalFats,
      aiAnalysis: analysisResult.aiAnalysis,
    });
    onClose();
  };

  const handleTransferToCalculator = () => {
    if (!analysisResult) return;
    if (onApplyToCalculator) {
      onApplyToCalculator(analysisResult.items, analysisResult.aiAnalysis);
    } else {
      const dishSummary = analysisResult.items?.map((i) => i.name).join(', ') || 'Блюдо по фото';
      onFoodAnalyzed({
        timestamp: new Date().toISOString(),
        foodName: dishSummary,
        name: dishSummary,
        dishComposition: dishSummary,
        notes: typeof analysisResult.aiAnalysis === 'string' ? analysisResult.aiAnalysis : dishSummary,
        mealType: analysisResult.mealType || 'lunch',
        items: analysisResult.items,
        totalCarbs: analysisResult.totalCarbs,
        carbsGrams: analysisResult.totalCarbs,
        totalXE: analysisResult.totalXE,
        breadUnits: analysisResult.totalXE,
        totalCalories: analysisResult.totalCalories,
        calories: analysisResult.totalCalories,
        totalProteins: analysisResult.totalProteins,
        proteinGrams: analysisResult.totalProteins,
        totalFats: analysisResult.totalFats,
        fatGrams: analysisResult.totalFats,
        aiAnalysis: analysisResult.aiAnalysis,
      });
    }
    onClose();
  };

  const recommendedInsulin = analysisResult ? parseFloat((analysisResult.totalXE * profile.carbohydrateRatio).toFixed(1)) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn">
      <div className="w-full max-w-lg bg-[#111e28] border border-amber-500/30 rounded-3xl shadow-2xl p-6 space-y-5 max-h-[92vh] overflow-y-auto custom-scrollbar">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-amber-500 to-orange-500 rounded-2xl text-slate-950 shadow-md shadow-amber-500/20">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                <span>{language === 'en' ? 'AI Meal & BU Scanner by Photo' : 'AI-Сканер блюд и ХЕ по фото'}</span>
              </h3>
              <p className="text-xs text-slate-400">
                {language === 'en'
                  ? 'Instant recognition of meal composition, macronutrients and Bread Units'
                  : 'Мгновенное распознавание состава еды, БЖУ и Хлебных Единиц'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Locked Banner if Tariff requirement */}
        {!isUnlocked && (
          <div className="bg-amber-500/10 border border-amber-500/40 p-4 rounded-2xl text-xs text-amber-200 flex items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-amber-400 shrink-0" />
              <span>
                {language === 'en'
                  ? 'AI meal BU scanner by photo is available on PRO and VIP plans'
                  : 'AI-сканер ХЕ по фото доступен в тарифах PRO и VIP'}
              </span>
            </div>
            <button
              onClick={onOpenSubscriptionModal}
              className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-xs rounded-xl hover:brightness-110 transition shrink-0 flex items-center gap-1"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'Plans' : 'Тарифы'}</span>
            </button>
          </div>
        )}

        {/* Upload & Photo Preview */}
        {!selectedImage ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="border-2 border-dashed border-slate-700 hover:border-amber-500/70 bg-[#091117] rounded-3xl p-5 flex flex-col items-center justify-center cursor-pointer transition text-center group">
                <div className="p-3 bg-slate-900 group-hover:bg-amber-500/20 rounded-full text-amber-400 transition mb-2 border border-slate-800 group-hover:border-amber-500/40">
                  <Camera className="w-6 h-6" />
                </div>
                <span className="text-xs font-bold text-slate-200 group-hover:text-amber-300 transition">
                  {language === 'en' ? 'Take Photo' : 'Сделать фото'}
                </span>
                <span className="text-[10px] text-slate-400 mt-1">
                  {language === 'en' ? 'Use camera' : 'С камеры'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              <label className="border-2 border-dashed border-slate-700 hover:border-amber-500/70 bg-[#091117] rounded-3xl p-5 flex flex-col items-center justify-center cursor-pointer transition text-center group">
                <div className="p-3 bg-slate-900 group-hover:bg-amber-500/20 rounded-full text-amber-400 transition mb-2 border border-slate-800 group-hover:border-amber-500/40">
                  <Upload className="w-6 h-6" />
                </div>
                <span className="text-xs font-bold text-slate-200 group-hover:text-amber-300 transition">
                  {language === 'en' ? 'From Gallery' : 'Из галереи'}
                </span>
                <span className="text-[10px] text-slate-400 mt-1">
                  {language === 'en' ? 'Choose file' : 'Выбрать файл'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>
            <p className="text-[11px] text-slate-400 text-center">
              {language === 'en' ? 'Supports JPG, PNG, WEBP — auto-optimized for sub-second recognition' : 'JPG, PNG, WEBP — мгновенная оптимизация для быстрого анализа ИИ'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative rounded-2xl overflow-hidden border border-slate-700 max-h-56 bg-slate-950 flex items-center justify-center group">
              <img
                src={selectedImage}
                alt={language === 'en' ? "Meal preview" : "Предпросмотр блюда"}
                onClick={() => setIsEnlargedPhotoOpen(true)}
                className="w-full h-56 object-cover cursor-pointer hover:scale-105 transition"
                title={language === 'en' ? "Click to enlarge and move image" : "Нажмите для увеличения и перемещения фото"}
              />
              <button
                type="button"
                onClick={() => setIsEnlargedPhotoOpen(true)}
                className="absolute bottom-2 left-2 px-2.5 py-1 bg-slate-900/90 text-teal-300 border border-teal-500/40 rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-md hover:bg-slate-800 transition cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{language === 'en' ? 'Enlarge & Pan' : 'Увеличить и перемещать'}</span>
              </button>
              <button
                onClick={() => {
                  setSelectedImage(null);
                  setAnalysisResult(null);
                }}
                className="absolute top-2 right-2 p-1.5 bg-slate-900/80 hover:bg-slate-900 text-white rounded-full backdrop-blur-md transition shadow-md"
                title={language === 'en' ? "Remove photo" : "Удалить фото"}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Optional additional prompt note */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {language === 'en' ? 'Note or clarification (optional):' : 'Уточнение или примечание к фото (опционально):'}
              </label>
              <input
                type="text"
                value={additionalText}
                onChange={(e) => setAdditionalText(e.target.value)}
                placeholder={language === 'en' ? "e.g.: with sweetener, no sauce, 200g" : "например: с сахарозаменителем, без соуса, 200г"}
                className="w-full px-3.5 py-2.5 bg-[#091117] border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Error Alert Banner */}
            {errorMsg && (
              <div className="bg-rose-500/10 border border-rose-500/40 p-3.5 rounded-2xl text-xs text-rose-200 flex items-start gap-2.5 animate-fadeIn">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1">
                  <span className="block leading-relaxed">{errorMsg}</span>
                </div>
              </div>
            )}

            {/* Action Trigger Button */}
            {!analysisResult && (
              <button
                onClick={handleAnalyzePhoto}
                disabled={isLoading}
                className="w-full py-3.5 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-slate-950 font-extrabold text-sm rounded-2xl shadow-lg shadow-amber-500/20 hover:brightness-110 active:scale-98 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <div className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                    <span>{language === 'en' ? 'Gemini AI is analyzing photo and calculating BU...' : 'ИИ Gemini анализирует фото и считает ХЕ...'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    <span>{language === 'en' ? 'Recognize Nutrition & BU by Photo' : 'Распознать БЖУ и ХЕ по фото'}</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* AI Analysis Result Display */}
        {analysisResult && (
          <div className="space-y-4 pt-2 border-t border-slate-800 animate-fadeIn">
            {analysisResult.items.length === 0 ? (
              <div className="bg-amber-500/10 border border-amber-500/40 p-4 rounded-2xl text-xs space-y-2 text-amber-200">
                <div className="flex items-center gap-2 font-bold text-amber-300 text-sm">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span>{language === 'en' ? 'Food was not detected' : 'Блюдо не удалось различить'}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{analysisResult.aiAnalysis}</p>
                <p className="text-[11px] text-amber-300/90 pt-1">
                  {language === 'en'
                    ? '💡 Tip: Add a brief note above (e.g. "baked chicken with rice") and tap Recognize again, or take a clearer photo.'
                    : '💡 Подсказка: добавьте краткое название в поле уточнения выше (например, «запеченная курица с рисом») и нажмите «Распознать БЖУ и ХЕ по фото», либо сделайте фото блюда ближе.'}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAnalysisResult(null);
                      setSelectedImage(null);
                    }}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    {language === 'en' ? 'Take New Photo' : 'Сделать другое фото'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalysisResult(null)}
                    className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    {language === 'en' ? 'Add Clarification' : 'Добавить уточнение'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Top Cards: XE & Carbs & Grams */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-gradient-to-br from-amber-500/20 to-orange-500/10 border border-amber-500/40 p-4 rounded-2xl text-center">
                    <span className="text-xs text-amber-300 font-bold block mb-1">
                      {language === 'en' ? 'Recognized BU' : 'Распознано ХЕ'}
                    </span>
                    <span className="text-3xl font-black text-amber-400">
                      {analysisResult.totalXE} {language === 'en' ? 'BU' : 'ХЕ'}
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-1">
                      {language === 'en' ? '1 BU = 12g carbs' : '1 ХЕ = 12г углеводов'}
                    </span>
                  </div>

                  <div className="bg-gradient-to-br from-teal-500/20 to-emerald-500/10 border border-teal-500/40 p-4 rounded-2xl text-center">
                    <span className="text-xs text-teal-300 font-bold block mb-1">
                      {language === 'en' ? 'Total weight:' : 'Общий вес:'} {(analysisResult.items || []).reduce((s, i) => s + (i.weightGrams || 0), 0)} {language === 'en' ? 'g' : 'г'}
                    </span>
                    <span className="text-3xl font-black text-teal-300">
                      {analysisResult.totalCarbs}{language === 'en' ? 'g carbs' : 'г угл'}
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-1">
                      {analysisResult.totalCalories} {language === 'en' ? 'kcal' : 'ккал'} | {language === 'en' ? 'P' : 'Б'}:{analysisResult.totalProteins}g {language === 'en' ? 'F' : 'Ж'}:{analysisResult.totalFats}g
                    </span>
                  </div>
                </div>

            {/* Recommended Bolus Insulin Note */}
            <div className="bg-slate-900/90 border border-slate-800 p-3.5 rounded-2xl text-xs text-slate-200 flex items-center justify-between">
              <span className="text-slate-400">
                {language === 'en' ? `Calculated bolus (CR ${profile.carbohydrateRatio} u/BU):` : `Расчетный болюс (УК ${profile.carbohydrateRatio} ед/ХЕ):`}
              </span>
              <span className="font-extrabold text-amber-400 text-sm">
                ~{recommendedInsulin} {language === 'en' ? 'units rapid' : 'ед. короткого'}
              </span>
            </div>

            {/* Ingredients Breakdown */}
            <div className="bg-[#091117] border border-slate-800 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Utensils className="w-4 h-4 text-amber-400" />
                  <span>{language === 'en' ? 'Detected ingredients in photo:' : 'Обнаруженные ингредиенты на фото:'}</span>
                </span>
                <span className="text-[10px] text-teal-400 font-medium">
                  {language === 'en' ? 'Click bookmark to save to database' : 'Нажмите закладку для сохранения в базу ХЕ'}
                </span>
              </div>

              {saveSuccessToast && (
                <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2 animate-fadeIn">
                  <BookmarkCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{saveSuccessToast}</span>
                </div>
              )}

              <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar">
                {analysisResult.items.map((item, i) => (
                  <div key={i} className="flex items-center justify-between bg-[#111e28] p-2.5 rounded-xl text-xs border border-slate-800/80 gap-2">
                    <div className="flex-1 min-w-0">
                      <span className="font-semibold text-slate-200 block truncate">{item.name}</span>
                      <span className="text-[10px] text-slate-400">({item.weightGrams}{language === 'en' ? 'g' : 'г'})</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <span className="font-bold text-amber-400 block">{item.xe} {language === 'en' ? 'BU' : 'ХЕ'}</span>
                        <span className="text-[10px] text-slate-400">{item.carbs}{language === 'en' ? 'g carbs' : 'г угл'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveItemToDatabase(item, i)}
                        className={`p-1.5 rounded-lg transition-all duration-150 flex items-center gap-1 cursor-pointer ${
                          isItemInDb(item, i)
                            ? 'text-emerald-300 bg-emerald-950/60 border border-emerald-500/40'
                            : 'text-teal-400 hover:text-teal-200 hover:bg-teal-950/60 border border-teal-500/30'
                        }`}
                        title={
                          isItemInDb(item, i)
                            ? (language === 'en' ? `«${getCleanItemName(item.name)}» already in database` : `«${getCleanItemName(item.name)}» уже сохранено в справочник ХЕ`)
                            : (language === 'en' ? `Save «${getCleanItemName(item.name)}» to BU database` : `Сохранить «${getCleanItemName(item.name)}» в базу в справочник ХЕ`)
                        }
                      >
                        {isItemInDb(item, i) ? (
                          <>
                            <BookmarkCheck className="w-3.5 h-3.5 text-emerald-400 stroke-[2.5]" />
                            <span className="hidden sm:inline text-[10px] font-bold text-emerald-400">В базе</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="w-3.5 h-3.5 text-teal-400" />
                            <span className="hidden sm:inline text-[10px] font-semibold text-teal-400">В базу</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* AI Expert Advice */}
            {analysisResult.aiAnalysis && (
              <div className="bg-amber-500/10 border border-amber-500/30 p-3.5 rounded-2xl text-xs text-amber-200 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{analysisResult.aiAnalysis}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {onApplyToCalculator && (
                <button
                  onClick={handleTransferToCalculator}
                  className="w-full py-3 px-4 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-2xl transition flex items-center justify-center gap-2 border border-slate-700"
                >
                  <Calculator className="w-4 h-4 text-teal-400" />
                  <span>{language === 'en' ? 'To BU Calculator' : 'В калькулятор ХЕ'}</span>
                </button>
              )}
              <button
                onClick={handleSaveDirectly}
                className="w-full py-3 px-4 bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-extrabold text-xs rounded-2xl shadow-lg shadow-emerald-500/20 hover:brightness-110 active:scale-95 transition flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>{language === 'en' ? 'Save to History' : 'Сохранить в историю'}</span>
              </button>
            </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* FULL ZOOMABLE & PANNABLE IMAGE LIGHTBOX */}
      <ZoomableImageViewerModal
        isOpen={isEnlargedPhotoOpen}
        imageUrl={selectedImage}
        title={language === 'en' ? 'Food photo' : 'Фотография блюда'}
        onClose={() => setIsEnlargedPhotoOpen(false)}
      />
    </div>
  );
};
