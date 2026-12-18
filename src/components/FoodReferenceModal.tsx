import React from 'react';
import { X } from 'lucide-react';
import { MasterFoodDatabaseView } from '../modules/nutrition/components/MasterFoodDatabaseView';
import { FoodItem } from '../types';

interface FoodReferenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddFoodItem?: (item: FoodItem) => void;
  onSelectProduct?: (item: FoodItem) => void;
}

export const FoodReferenceModal: React.FC<FoodReferenceModalProps> = ({
  isOpen,
  onClose,
  onAddFoodItem,
  onSelectProduct,
}) => {
  if (!isOpen) return null;

  const handleAdd = (item: {
    name: string;
    weightGrams: number;
    carbs: number;
    calories: number;
    protein: number;
    fat: number;
    xe: number;
    clinicalNote?: string;
  }) => {
    const foodPayload: FoodItem = {
      name: item.name,
      weightGrams: item.weightGrams,
      carbs: item.carbs,
      carbsGrams: item.carbs,
      calories: item.calories,
      proteins: item.protein,
      fats: item.fat,
      xe: item.xe,
      breadUnits: item.xe,
      clinicalNote: item.clinicalNote,
    };

    if (onAddFoodItem) {
      onAddFoodItem(foodPayload);
    }
    if (onSelectProduct) {
      onSelectProduct(foodPayload);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl h-[100dvh] sm:h-[92vh] sm:max-h-[850px] bg-white dark:bg-slate-900 sm:rounded-2xl shadow-2xl sm:border sm:border-slate-200 sm:dark:border-slate-700 flex flex-col overflow-hidden">
        {/* Floating close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 p-1.5 sm:p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-all shadow-xs border border-slate-200 dark:border-slate-700 active:scale-95"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Master Food Database View */}
        <div className="flex-1 overflow-hidden">
          <MasterFoodDatabaseView onAddFoodItem={handleAdd} onClose={onClose} />
        </div>
      </div>
    </div>
  );
};
