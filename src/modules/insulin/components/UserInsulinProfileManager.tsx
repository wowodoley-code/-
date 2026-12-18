import React, { useState, useEffect } from 'react';
import { Syringe, ChevronRight, BookOpen } from 'lucide-react';
import { UserInsulinProfile, InsulinProduct } from '../types/insulin.types';
import { InsulinService } from '../services/insulinService';
import { InsulinDirectoryModal } from './InsulinDirectoryModal';
import { useTheme } from '../../../context/ThemeContext';

interface UserInsulinProfileManagerProps {
  language?: 'ru' | 'en';
  onProfileUpdated?: () => void;
}

export const UserInsulinProfileManager: React.FC<UserInsulinProfileManagerProps> = ({
  language = 'ru',
  onProfileUpdated,
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [profiles, setProfiles] = useState<UserInsulinProfile[]>([]);
  const [isDirectoryOpen, setIsDirectoryOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<'bolus' | 'basal' | null>(null);

  const loadProfiles = () => {
    const list = InsulinService.getUserProfiles();
    setProfiles(list);
  };

  useEffect(() => {
    loadProfiles();

    const handleUpdate = () => {
      loadProfiles();
    };

    window.addEventListener('diaba_insulin_profile_changed', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener('diaba_insulin_profile_changed', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const bolusProfile = profiles.find((p) => p.role === 'bolus');
  const basalProfile = profiles.find((p) => p.role === 'basal');

  const handleSelectFromDirectory = (insulin: InsulinProduct, role: 'bolus' | 'basal') => {
    const newProfile: UserInsulinProfile = {
      id: `profile-${role}-${Date.now()}`,
      userId: 'current-user',
      role,
      insulinProductId: insulin.id,
      tradeName: insulin.tradeNameRu,
      category: insulin.category,
      concentration: insulin.concentration,
      unitsPerMl: insulin.unitsPerMl,
      penStepUnits: 1.0,
      preferredDevice: insulin.compatibleDevices[0] || 'Шприц-ручка',
      preferredSites: role === 'bolus' ? ['abdomen', 'arm'] : ['thigh', 'buttock'],
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    InsulinService.saveUserProfile(newProfile);
    loadProfiles();
    if (onProfileUpdated) onProfileUpdated();
  };

  const updatePenStep = (role: 'bolus' | 'basal', step: 0.5 | 1.0) => {
    const target = profiles.find((p) => p.role === role);
    if (target) {
      const updated = { ...target, penStepUnits: step };
      InsulinService.saveUserProfile(updated);
      loadProfiles();
      if (onProfileUpdated) onProfileUpdated();
    }
  };

  return (
    <div className="space-y-4">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className={`text-sm font-bold flex items-center gap-2 ${
            isLight ? 'text-slate-900' : 'text-slate-100'
          }`}>
            <Syringe className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
            <span>{language === 'ru' ? 'Мои инсулины и шприц-ручки' : 'My Insulins & Delivery Devices'}</span>
          </h3>
          <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {language === 'ru'
              ? 'Выберите препараты из официальной базы для точных авторасчетов и дневника'
              : 'Select your active brands from the registry for automatic dose checks'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingRole(null);
            setIsDirectoryOpen(true);
          }}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border cursor-pointer ${
            isLight
              ? 'bg-teal-50 hover:bg-teal-100 text-teal-800 border-teal-200 shadow-xs'
              : 'bg-teal-500/10 hover:bg-teal-500/20 text-teal-300 border-teal-500/30 shadow-sm'
          }`}
        >
          <BookOpen className={`w-3.5 h-3.5 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
          <span>{language === 'ru' ? 'Справочник' : 'Directory'}</span>
        </button>
      </div>

      {/* Two Profile Cards: Bolus and Basal */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* 1. Bolus Insulin Card */}
        <div className={`rounded-2xl p-4 space-y-3 transition border ${
          isLight
            ? 'bg-white border-slate-200 hover:border-amber-300 shadow-xs'
            : 'bg-[#0c1520] border-slate-800 hover:border-slate-700'
        }`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-orange-500 ring-2 ring-orange-500/20" />
              <span className={`text-xs font-extrabold uppercase tracking-wider ${
                isLight ? 'text-amber-800' : 'text-orange-400'
              }`}>
                {language === 'ru' ? 'Болюс (Короткий на еду)' : 'Bolus (Rapid-Acting)'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingRole('bolus');
                setIsDirectoryOpen(true);
              }}
              className={`text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer ${
                isLight ? 'text-teal-700 hover:text-teal-800' : 'text-teal-400 hover:text-teal-300'
              }`}
            >
              <span>{language === 'ru' ? 'Сменить' : 'Change'}</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          <div>
            <h4 className={`text-base font-extrabold ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {bolusProfile?.tradeName || (language === 'ru' ? 'Не выбран' : 'Not set')}
            </h4>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold border ${
                isLight ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}>
                {bolusProfile?.concentration || 'U-100'}
              </span>
              <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {bolusProfile?.preferredDevice || 'Шприц-ручка'}
              </span>
            </div>
          </div>

          <div className={`pt-2 border-t flex items-center justify-between text-xs ${
            isLight ? 'border-slate-100' : 'border-slate-800/80'
          }`}>
            <span className={`font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {language === 'ru' ? 'Шаг шприц-ручки:' : 'Pen step size:'}
            </span>
            <div className={`flex items-center gap-1 p-0.5 rounded-xl border ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}>
              <button
                type="button"
                onClick={() => updatePenStep('bolus', 0.5)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  bolusProfile?.penStepUnits === 0.5
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                0.5 {language === 'ru' ? 'ЕД' : 'U'}
              </button>
              <button
                type="button"
                onClick={() => updatePenStep('bolus', 1.0)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  bolusProfile?.penStepUnits === 1.0 || !bolusProfile?.penStepUnits
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                1.0 {language === 'ru' ? 'ЕД' : 'U'}
              </button>
            </div>
          </div>
        </div>

        {/* 2. Basal Insulin Card */}
        <div className={`rounded-2xl p-4 space-y-3 transition border ${
          isLight
            ? 'bg-white border-slate-200 hover:border-indigo-300 shadow-xs'
            : 'bg-[#0c1520] border-slate-800 hover:border-slate-700'
        }`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-500 ring-2 ring-indigo-500/20" />
              <span className={`text-xs font-extrabold uppercase tracking-wider ${
                isLight ? 'text-indigo-800' : 'text-purple-400'
              }`}>
                {language === 'ru' ? 'Базал (Длинный / Фон)' : 'Basal (Long-Acting)'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingRole('basal');
                setIsDirectoryOpen(true);
              }}
              className={`text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer ${
                isLight ? 'text-teal-700 hover:text-teal-800' : 'text-teal-400 hover:text-teal-300'
              }`}
            >
              <span>{language === 'ru' ? 'Сменить' : 'Change'}</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          <div>
            <h4 className={`text-base font-extrabold ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {basalProfile?.tradeName || (language === 'ru' ? 'Не выбран' : 'Not set')}
            </h4>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold border ${
                isLight ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}>
                {basalProfile?.concentration || 'U-100'}
              </span>
              {basalProfile?.concentration === 'U-300' && (
                <span className={`text-[10px] px-1.5 py-0.2 rounded font-extrabold border ${
                  isLight ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                }`}>
                  U-300
                </span>
              )}
              <span className={`text-[11px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {basalProfile?.preferredDevice || 'Шприц-ручка'}
              </span>
            </div>
          </div>

          <div className={`pt-2 border-t flex items-center justify-between text-xs ${
            isLight ? 'border-slate-100' : 'border-slate-800/80'
          }`}>
            <span className={`font-medium ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {language === 'ru' ? 'Шаг шприц-ручки:' : 'Pen step size:'}
            </span>
            <div className={`flex items-center gap-1 p-0.5 rounded-xl border ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900 border-slate-800'
            }`}>
              <button
                type="button"
                onClick={() => updatePenStep('basal', 0.5)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  basalProfile?.penStepUnits === 0.5
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                0.5 {language === 'ru' ? 'ЕД' : 'U'}
              </button>
              <button
                type="button"
                onClick={() => updatePenStep('basal', 1.0)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  basalProfile?.penStepUnits === 1.0 || !basalProfile?.penStepUnits
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : isLight ? 'text-slate-600 hover:text-slate-900' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                1.0 {language === 'ru' ? 'ЕД' : 'U'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Directory Modal */}
      <InsulinDirectoryModal
        isOpen={isDirectoryOpen}
        onClose={() => {
          setIsDirectoryOpen(false);
          setEditingRole(null);
        }}
        language={language}
        initialRole={editingRole}
        initialSelectedId={
          editingRole === 'bolus'
            ? bolusProfile?.insulinProductId
            : editingRole === 'basal'
            ? basalProfile?.insulinProductId
            : undefined
        }
        onSelectForProfile={(insulin, role) => {
          handleSelectFromDirectory(insulin, editingRole || role);
          setIsDirectoryOpen(false);
          setEditingRole(null);
        }}
      />
    </div>
  );
};
