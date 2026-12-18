import React, { useState, useRef } from 'react';
import { saveUserCustomProduct, FoodReferenceItem } from '../data/foodReferenceDatabase';
import { FoodItem } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { 
  PlusCircle, 
  X, 
  Save, 
  Camera, 
  Check, 
  Apple, 
  Scale, 
  Flame, 
  Layers 
} from 'lucide-react';

interface AddCustomProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProductSaved?: (product: FoodReferenceItem) => void;
  onAddPortionToMeal?: (item: FoodItem) => void;
}

export const AddCustomProductModal: React.FC<AddCustomProductModalProps> = ({
  isOpen,
  onClose,
  onProductSaved,
  onAddPortionToMeal,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';

  const [productName, setProductName] = useState<string>('');
  const [brand, setBrand] = useState<string>('');
  const [packageWeight, setPackageWeight] = useState<string>('100');
  const [kcalPer100g, setKcalPer100g] = useState<string>('200');
  const [proteinsPer100g, setProteinsPer100g] = useState<string>('5.0');
  const [fatsPer100g, setFatsPer100g] = useState<string>('2.0');
  const [carbsPer100g, setCarbsPer100g] = useState<string>('30.0');
  const [fiberPer100g, setFiberPer100g] = useState<string>('2.0');
  const [defaultPortionG, setDefaultPortionG] = useState<string>('100');
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoBase64(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Section 32 calculation: ХЕ на 100 г = углеводы / 12
  const numCarbs = parseFloat(carbsPer100g) || 0;
  const xePer100g = parseFloat((numCarbs / 12).toFixed(1));
  const gramsPerXe = numCarbs > 0 ? parseFloat(((100 * 12) / numCarbs).toFixed(1)) : 0;

  const handleSave = (addToMeal: boolean) => {
    const name = productName.trim();
    if (!name) return;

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
      category: isEn ? 'My Foods' : 'Мои продукты',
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
      source: 'custom',
      source_type: 'user',
      is_estimated: false,
    };

    saveUserCustomProduct(newProduct);
    if (onProductSaved) onProductSaved(newProduct);

    if (addToMeal && onAddPortionToMeal) {
      const portionCarbs = parseFloat(((carbs * portionG) / 100).toFixed(1));
      const portionXE = parseFloat((portionCarbs / 12).toFixed(1));
      const portionKcal = Math.round((kcal * portionG) / 100);

      onAddPortionToMeal({
        name: `${name} (${portionG}${isEn ? 'g' : 'г'})`,
        weightGrams: portionG,
        carbs: portionCarbs,
        xe: portionXE,
        calories: portionKcal,
        gi: 50,
        gl: parseFloat((portionCarbs * 0.5).toFixed(1)),
      });
    }

    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden max-h-[90vh]"
        id="add-custom-product-modal"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {isEn ? 'Add Custom Product' : 'Добавить продукт вручную'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'Save product to custom database & compute Bread Units (1 BU = 12g)' : 'Сохранение продукта в персональную базу и расчёт ХЕ (1 ХЕ = 12г)'}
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

        {/* Modal Form */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                {isEn ? 'Product Name *' : 'Название продукта *'}
              </label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder={isEn ? 'E.g. Whole grain sourdough bread' : 'Например: Хлеб бездрожжевой цельнозерновой'}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                {isEn ? 'Brand / Manufacturer' : 'Бренд / Производитель'}
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder={isEn ? 'E.g. Fazer' : 'Например: Fazer'}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                {isEn ? 'Package Net Weight (g)' : 'Масса упаковки (г)'}
              </label>
              <input
                type="number"
                value={packageWeight}
                onChange={(e) => setPackageWeight(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 block mb-1">
                {isEn ? 'Carbs per 100g (g) *' : 'Углеводы на 100 г (г) *'}
              </label>
              <input
                type="number"
                step="0.1"
                value={carbsPer100g}
                onChange={(e) => setCarbsPer100g(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-bold text-emerald-600 dark:text-emerald-400 focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                {isEn ? 'Calories per 100g (kcal)' : 'Калорийность на 100 г (ккал)'}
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
                {isEn ? 'Protein per 100g (g)' : 'Белки на 100 г (г)'}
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
                {isEn ? 'Fat per 100g (g)' : 'Жиры на 100 г (г)'}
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
                {isEn ? 'Dietary Fiber per 100g (g)' : 'Клетчатка на 100 г (г)'}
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
                {isEn ? 'Default Portion Size (g)' : 'Размер стандартной порции (г)'}
              </label>
              <input
                type="number"
                value={defaultPortionG}
                onChange={(e) => setDefaultPortionG(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Photo Upload (Optional) */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-500 hover:text-white transition-colors"
              >
                <Camera className="w-4 h-4" />
              </button>
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {photoBase64 
                    ? (isEn ? 'Package photo attached' : 'Фото упаковки прикреплено') 
                    : (isEn ? 'Attach package photo (optional)' : 'Прикрепить фото упаковки (опционально)')}
                </div>
                <div className="text-[10px] text-slate-500">
                  {isEn ? 'For visual clarity in your food database' : 'Для наглядности в вашей базе продуктов'}
                </div>
              </div>
            </div>

            {photoBase64 && (
              <img
                src={photoBase64}
                alt="Package"
                className="w-10 h-10 object-cover rounded-lg border border-slate-200"
              />
            )}
          </div>

          {/* Live Bread Unit calculation banner */}
          <div className="p-3.5 rounded-xl bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                {isEn ? 'Automatic BU Calculation (1 BU = 12g carbs):' : 'Автоматический расчёт ХЕ (1 ХЕ = 12г углеводов):'}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {isEn ? (
                  <>1 BU is contained in <strong>{gramsPerXe} g</strong> of this product</>
                ) : (
                  <>1 ХЕ содержится в <strong>{gramsPerXe} г</strong> этого продукта</>
                )}
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {xePer100g} {isEn ? 'BU' : 'ХЕ'}
              </div>
              <div className="text-[10px] text-slate-500">{isEn ? 'per 100 g' : 'на 100 г'}</div>
            </div>
          </div>

          {/* Buttons */}
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={!productName.trim()}
              className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs text-slate-700 dark:text-slate-200 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {isEn ? 'Save to My Database' : 'Сохранить в мою базу'}
            </button>

            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={!productName.trim()}
              className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-500/20 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              {isEn ? 'Save & Add to Portion' : 'Сохранить и добавить в тарелку'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
