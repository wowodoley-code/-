import React, { useState, useRef } from 'react';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { saveUserCustomProduct, FoodReferenceItem } from '../data/foodReferenceDatabase';
import { FoodItem } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { compressImageForAI } from '../utils/imageCompressor';
import { 
  Camera, 
  Upload, 
  X, 
  Sparkles, 
  Check, 
  AlertCircle, 
  Save, 
  RotateCcw, 
  Plus, 
  Tag, 
  Scale, 
  Flame,
  Maximize2
} from 'lucide-react';
import { ZoomableImageViewerModal } from './ZoomableImageViewerModal';

interface FoodLabelScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProductSaved?: (product: FoodReferenceItem) => void;
  onAddPortionToMeal?: (item: FoodItem) => void;
  onApplyPortion?: (item: FoodItem) => void;
}

export const FoodLabelScannerModal: React.FC<FoodLabelScannerModalProps> = ({
  isOpen,
  onClose,
  onProductSaved,
  onAddPortionToMeal,
  onApplyPortion,
}) => {
  const { t, language } = useTranslation();
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanStep, setScanStep] = useState<'upload' | 'verify' | 'saved'>('upload');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isEnlargedPhotoOpen, setIsEnlargedPhotoOpen] = useState<boolean>(false);

  // Extracted and editable fields (Section 32-33)
  const [productName, setProductName] = useState<string>('');
  const [brand, setBrand] = useState<string>('');
  const [packageWeight, setPackageWeight] = useState<string>('100');
  const [kcalPer100g, setKcalPer100g] = useState<string>('250');
  const [proteinsPer100g, setProteinsPer100g] = useState<string>('8.0');
  const [fatsPer100g, setFatsPer100g] = useState<string>('2.0');
  const [carbsPer100g, setCarbsPer100g] = useState<string>('48.0');
  const [fiberPer100g, setFiberPer100g] = useState<string>('3.0');
  const [defaultPortionG, setDefaultPortionG] = useState<string>('50');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setPhotoBase64(null);
    setScanStep('upload');
    setErrorMsg(null);
    setProductName('');
    setBrand('');
    setPackageWeight('100');
    setKcalPer100g('250');
    setProteinsPer100g('8.0');
    setFatsPer100g('2.0');
    setCarbsPer100g('48.0');
    setFiberPer100g('3.0');
    setDefaultPortionG('50');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const compressed = await compressImageForAI(file, 1280, 1280, 0.85);
      setPhotoBase64(compressed.base64);
      setMimeType(compressed.mimeType);
      performLabelScan(compressed.base64, compressed.mimeType);
    } catch (err) {
      console.warn('Label image compression fallback:', err);
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result as string;
        setPhotoBase64(base64);
        setMimeType(file.type || 'image/jpeg');
        performLabelScan(base64, file.type || 'image/jpeg');
      };
      reader.readAsDataURL(file);
    }
  };

  const performLabelScan = async (base64: string, mime: string) => {
    setIsScanning(true);
    setErrorMsg(null);

    try {
      const res = await fetchWithRetry('/api/gemini/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoBase64: base64,
          mimeType: mime,
          type: 'label',
        }),
      });

      const json = await res.json();
      if (json.success && json.data) {
        const d = json.data;
        if (d.notes && d.notes.toLowerCase().includes('продукт')) {
          setProductName(d.notes.replace(/Пищевая ценность/i, '').trim() || (language === 'en' ? 'Package Product' : 'Продукт с упаковки'));
        } else {
          setProductName(d.notes || (language === 'en' ? 'Product from label' : 'Продукт по этикетке'));
        }

        if (d.carbsPer100g !== null && d.carbsPer100g !== undefined) {
          setCarbsPer100g(String(d.carbsPer100g));
        }
        if (d.caloriesPer100g !== null && d.caloriesPer100g !== undefined) {
          setKcalPer100g(String(d.caloriesPer100g));
        }
        if (d.proteinsPer100g !== null && d.proteinsPer100g !== undefined) {
          setProteinsPer100g(String(d.proteinsPer100g));
        }
        if (d.fatsPer100g !== null && d.fatsPer100g !== undefined) {
          setFatsPer100g(String(d.fatsPer100g));
        }
      }
      setScanStep('verify');
    } catch (err: any) {
      console.warn('OCR error, using verification form:', err);
      setErrorMsg(language === 'en' ? 'Could not automatically recognize all fields. Please verify and enter data manually from package.' : 'Не удалось автоматически распознать все поля. Проверьте и заполните данные вручную с упаковки.');
      setScanStep('verify');
    } finally {
      setIsScanning(false);
    }
  };

  // Calculated XE per 100g = carbs / 12 (Section 32)
  const numCarbs = parseFloat(carbsPer100g) || 0;
  const xePer100g = parseFloat((numCarbs / 12).toFixed(1));
  const gramsPerXe = numCarbs > 0 ? parseFloat(((100 * 12) / numCarbs).toFixed(1)) : 0;

  const handleSaveAndAdd = (addToMeal: boolean) => {
    const name = productName.trim() || (language === 'en' ? 'Product from label' : 'Продукт с этикетки');
    const kcal = parseFloat(kcalPer100g) || 0;
    const protein = parseFloat(proteinsPer100g) || 0;
    const fat = parseFloat(fatsPer100g) || 0;
    const carbs = parseFloat(carbsPer100g) || 0;
    const fiber = parseFloat(fiberPer100g) || 0;
    const portionG = parseFloat(defaultPortionG) || 100;

    const newProduct: FoodReferenceItem = {
      id: `custom_${Date.now()}`,
      name,
      normalizedName: name.toLowerCase().trim(),
      brand: brand.trim() || undefined,
      category: 'Мои продукты',
      categoryId: 'custom_user',
      aliases: [name.toLowerCase()],
      unit: 'г',
      state: 'RAW',
      kcal_per_100g: kcal,
      carbs_per_100g: carbs,
      protein_per_100g: protein,
      fat_per_100g: fat,
      fiber_per_100g: fiber,
      xe_per_100g: parseFloat((carbs / 12).toFixed(2)),
      grams_per_xe: carbs > 0 ? parseFloat(((100 * 12) / carbs).toFixed(1)) : 0,
      default_portion_g: portionG,
      source: 'label',
      source_type: 'user',
      is_estimated: false,
    };

    saveUserCustomProduct(newProduct);
    if (onProductSaved) onProductSaved(newProduct);

    const addCallback = onApplyPortion || onAddPortionToMeal;
    if (addToMeal && addCallback) {
      const portionCarbs = parseFloat(((carbs * portionG) / 100).toFixed(1));
      const portionXE = parseFloat((portionCarbs / 12).toFixed(1));
      const portionKcal = Math.round((kcal * portionG) / 100);

      addCallback({
        name: `${name} (${portionG}${language === 'en' ? 'g' : 'г'})`,
        weightGrams: portionG,
        carbs: portionCarbs,
        xe: portionXE,
        calories: portionKcal,
        gi: 50,
        gl: parseFloat((portionCarbs * 0.5).toFixed(1)),
      });
    }

    setScanStep('saved');
    setTimeout(() => {
      onClose();
      resetForm();
    }, 1200);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden max-h-[90vh]"
        id="food-label-scanner-modal"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-blue-500/10 via-indigo-500/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {language === 'en' ? 'Scan Food Label' : 'Сканировать этикетку продукта'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {language === 'en'
                  ? 'Nutrient recognition, calories and exact BU calculation (1 BU = 12g carbs)'
                  : 'Распознавание БЖУ, калорийности и точный расчет ХЕ (1 ХЕ = 12г углеводов)'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {scanStep === 'upload' && (
            <div className="space-y-4 text-center">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 rounded-2xl p-8 cursor-pointer transition-colors flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-800/40"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <div className="w-16 h-16 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
                  <Camera className="w-8 h-8" />
                </div>
                <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200 mb-1">
                  {language === 'en' ? 'Take photo or upload nutrition facts label' : 'Сфотографируйте или загрузите пищевую этикетку'}
                </h4>
                <p className="text-xs text-slate-500 max-w-sm">
                  {language === 'en'
                    ? 'AI will automatically extract protein, fat, carbohydrates per 100g and compute BU.'
                    : 'ИИ автоматически извлечет данные о белках, жирах, углеводах на 100г и рассчитает ХЕ.'}
                </p>
                <button
                  type="button"
                  className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs"
                >
                  {language === 'en' ? 'Choose Label Photo' : 'Выбрать фото этикетки'}
                </button>
              </div>

              <div className="text-left p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-400">
                <strong>{language === 'en' ? 'Accuracy tip:' : 'Совет для точности:'}</strong>{' '}
                {language === 'en'
                  ? 'Ensure the "Nutrition facts per 100g" panel is well-lit and legible. On the package, total carbohydrates have priority over sugars.'
                  : 'Убедитесь, что блок «Пищевая ценность на 100г» хорошо освещен и читаем. На упаковке приоритет имеют общие углеводы, а не сахара (Section 22).'}
              </div>
            </div>
          )}

          {isScanning && (
            <div className="py-12 text-center space-y-3">
              <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {language === 'en' ? 'Analyzing label...' : 'Анализируем этикетку...'}
              </p>
              <p className="text-xs text-slate-500">
                {language === 'en' ? 'Reading carbs, calories and portion size' : 'Считываем углеводы, калории и массу порции'}
              </p>
            </div>
          )}

          {scanStep === 'verify' && !isScanning && (
            <div className="space-y-4">
              {/* Notification matching Section 33 prompt */}
              <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400 mt-0.5" />
                <div>
                  <strong>
                    {language === 'en'
                      ? 'I recognized the following data. Please verify before saving:'
                      : 'Я распознал следующие данные. Проверьте их перед сохранением:'}
                  </strong>
                  <p className="text-[11px] text-blue-700 dark:text-blue-300 mt-0.5">
                    {language === 'en' ? 'You can edit any field manually from the packaging.' : 'Вы можете отредактировать любое поле вручную с упаковки.'}
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {errorMsg}
                </div>
              )}

              {/* Label Photo Preview with Zoom & Pan */}
              {photoBase64 && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                  <div
                    onClick={() => setIsEnlargedPhotoOpen(true)}
                    className="w-14 h-14 rounded-lg overflow-hidden shrink-0 border border-slate-300 dark:border-slate-600 bg-black cursor-pointer group relative shadow-xs"
                    title={language === 'en' ? 'Click to enlarge and move image' : 'Нажмите для увеличения и перемещения этикетки'}
                  >
                    <img src={photoBase64} alt="Label preview" className="w-full h-full object-cover group-hover:scale-105 transition" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                      <Maximize2 className="w-4 h-4 text-white" />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                      {language === 'en' ? 'Label Photo Attached' : 'Фотография этикетки прикреплена'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsEnlargedPhotoOpen(true)}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold flex items-center gap-1 mt-0.5 cursor-pointer"
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span>{language === 'en' ? 'Enlarge & Pan Label' : 'Увеличить и перемещать этикетку'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Form fields for Section 32 & 33 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'en' ? 'Product Name *' : 'Название продукта *'}
                  </label>
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder={language === 'en' ? "e.g.: Whole Grain Bread" : "Например: Хлеб Бородинский"}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'en' ? 'Brand / Manufacturer' : 'Бренд / Производитель'}
                  </label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder={language === 'en' ? "e.g.: Acme Food" : "Например: ВкусВилл"}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'en' ? 'Carbs per 100g (g) *' : 'Углеводы на 100 г (г) *'}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={carbsPer100g}
                    onChange={(e) => setCarbsPer100g(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-blue-600 dark:text-blue-400"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'en' ? 'Calories per 100g (kcal)' : 'Калорийность на 100 г (ккал)'}
                  </label>
                  <input
                    type="number"
                    value={kcalPer100g}
                    onChange={(e) => setKcalPer100g(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'en' ? 'Proteins per 100g (g)' : 'Белки на 100 г (г)'}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={proteinsPer100g}
                    onChange={(e) => setProteinsPer100g(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'en' ? 'Fats per 100g (g)' : 'Жиры на 100 г (г)'}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={fatsPer100g}
                    onChange={(e) => setFatsPer100g(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'en' ? 'Fiber per 100g (g)' : 'Клетчатка на 100 г (г)'}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={fiberPer100g}
                    onChange={(e) => setFiberPer100g(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'en' ? 'Standard portion (g)' : 'Стандартная порция (г)'}
                  </label>
                  <input
                    type="number"
                    value={defaultPortionG}
                    onChange={(e) => setDefaultPortionG(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Automatic Calculated Bread Units Card (Section 32) */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                <div>
                  <div className="text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
                    {language === 'en' ? 'Automatic BU calculation (1 BU = 12g carbs):' : 'Автоматический расчёт ХЕ (1 ХЕ = 12 г углеводов):'}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {language === 'en' ? '1 BU = ' : '1 ХЕ = '}<strong>{gramsPerXe} {language === 'en' ? 'g' : 'г'}</strong> {language === 'en' ? 'of product' : 'продукта'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    {xePer100g} {language === 'en' ? 'BU' : 'ХЕ'}
                  </div>
                  <div className="text-[10px] text-slate-500">{language === 'en' ? 'per 100g' : 'на 100 г'}</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleSaveAndAdd(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs text-slate-700 dark:text-slate-200 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  {language === 'en' ? 'Save to My Database' : 'Сохранить в мою базу'}
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveAndAdd(true)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-500/20 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  {language === 'en' ? 'Save & Add to Meal' : 'Сохранить и добавить в тарелку'}
                </button>
              </div>
            </div>
          )}

          {scanStep === 'saved' && (
            <div className="py-8 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center mx-auto">
                <Check className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                {language === 'en' ? 'Product saved to your database successfully!' : 'Продукт успешно сохранен в вашу базу!'}
              </h4>
              <p className="text-xs text-slate-500">
                {language === 'en' ? 'Now you can use it in the calculator and search.' : 'Теперь вы можете использовать его в калькуляторе и поиске.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* FULL ZOOMABLE & PANNABLE IMAGE LIGHTBOX */}
      <ZoomableImageViewerModal
        isOpen={isEnlargedPhotoOpen}
        imageUrl={photoBase64}
        title={language === 'en' ? 'Nutrition Facts Label' : 'Пищевая этикетка'}
        onClose={() => setIsEnlargedPhotoOpen(false)}
      />
    </div>
  );
};
