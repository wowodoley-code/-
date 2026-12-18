import React, { useState, useEffect } from 'react';
import { BarChart3, MapPin } from 'lucide-react';
import { InsulinDoseRecord } from '../types/insulin.types';
import { InsulinService } from '../services/insulinService';
import { InsulinLog } from '../../../types';
import { useTheme } from '../../../context/ThemeContext';

interface InsulinStatsViewProps {
  language?: 'ru' | 'en';
  insulinLogs?: InsulinLog[];
}

export const InsulinStatsView: React.FC<InsulinStatsViewProps> = ({ 
  language = 'ru',
  insulinLogs = []
}) => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const [records, setRecords] = useState<InsulinDoseRecord[]>([]);

  useEffect(() => {
    const list = InsulinService.getDoseRecords();
    setRecords(list);
  }, []);

  // Filter last 7 days of doses
  const now = Date.now();
  const sevenDaysAgo = now - 7 * 24 * 3600 * 1000;
  const recentRecords = records.filter(r => new Date(r.timestamp).getTime() >= sevenDaysAgo);

  let totalBolusUnits = 0;
  let totalBasalUnits = 0;
  const siteCounts: Record<string, number> = {
    abdomen: 0,
    arm: 0,
    thigh: 0,
    buttock: 0,
  };

  const mapSiteKey = (siteName?: string): string | null => {
    if (!siteName) return null;
    const lower = siteName.toLowerCase();
    if (lower.includes('живот') || lower.includes('abdomen')) return 'abdomen';
    if (lower.includes('плеч') || lower.includes('рука') || lower.includes('arm')) return 'arm';
    if (lower.includes('бедр') || lower.includes('нога') || lower.includes('thigh')) return 'thigh';
    if (lower.includes('ягодиц') || lower.includes('buttock')) return 'buttock';
    return null;
  };

  // Count from stored dose records
  recentRecords.forEach(r => {
    if (r.role === 'bolus' || r.role === 'correction') {
      totalBolusUnits += r.units;
    } else if (r.role === 'basal') {
      totalBasalUnits += r.units;
    }
    if (r.injectionSite && siteCounts[r.injectionSite] !== undefined) {
      siteCounts[r.injectionSite]++;
    }
  });

  // Also incorporate recent insulinLogs from app state if not already duplicated by ID
  const recentLogs = insulinLogs.filter(l => new Date(l.timestamp).getTime() >= sevenDaysAgo);
  recentLogs.forEach(log => {
    // If ID already in records, don't double count
    if (!recentRecords.some(r => r.id === log.id)) {
      if (log.type === 'bolus') {
        totalBolusUnits += log.units;
      } else if (log.type === 'basal') {
        totalBasalUnits += log.units;
      }
      const mapped = mapSiteKey(log.injectionSite);
      if (mapped && siteCounts[mapped] !== undefined) {
        siteCounts[mapped]++;
      }
    }
  });

  const totalDose = totalBolusUnits + totalBasalUnits;
  const bolusPercent = totalDose > 0 ? Math.round((totalBolusUnits / totalDose) * 100) : 50;
  const basalPercent = totalDose > 0 ? Math.round((totalBasalUnits / totalDose) * 100) : 50;

  const getSiteLabel = (site: string) => {
    switch (site) {
      case 'abdomen':
        return language === 'ru' ? 'Живот' : 'Abdomen';
      case 'arm':
        return language === 'ru' ? 'Плечо' : 'Arm';
      case 'thigh':
        return language === 'ru' ? 'Бедро' : 'Thigh';
      case 'buttock':
        return language === 'ru' ? 'Ягодица' : 'Buttock';
      default:
        return site;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className={`text-sm font-bold flex items-center gap-2 ${
            isLight ? 'text-slate-900' : 'text-slate-100'
          }`}>
            <BarChart3 className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
            <span>{language === 'ru' ? 'Аналитика и баланс инсулина' : 'Insulin Analytics & Ratio'}</span>
          </h3>
          <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {language === 'ru' ? 'Соотношение Базал / Болюс и ротация мест инъекций' : 'Basal / Bolus ratio and injection site rotation'}
          </p>
        </div>
      </div>

      {/* Ratio Card */}
      <div className={`rounded-2xl p-4 space-y-3 border ${
        isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#0c1520] border-slate-800'
      }`}>
        <div className="flex items-center justify-between">
          <span className={`text-xs font-bold ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
            {language === 'ru' ? 'Баланс Базал / Болюс (7 дней):' : 'Basal / Bolus Balance (7 days):'}
          </span>
          <span className={`text-xs font-extrabold ${isLight ? 'text-teal-800' : 'text-teal-300'}`}>
            Всего: {Math.round(totalDose)} {language === 'ru' ? 'ЕД' : 'U'}
          </span>
        </div>

        {/* Dual Progress Bar */}
        <div className={`w-full rounded-full h-3 overflow-hidden flex ring-1 ${
          isLight ? 'bg-slate-100 ring-slate-200' : 'bg-slate-900 ring-slate-800'
        }`}>
          <div
            className="bg-indigo-600 h-full transition-all duration-500 flex items-center justify-center text-[9px] font-black text-white"
            style={{ width: `${basalPercent}%` }}
          >
            {basalPercent > 15 ? `${basalPercent}%` : ''}
          </div>
          <div
            className="bg-amber-500 h-full transition-all duration-500 flex items-center justify-center text-[9px] font-black text-slate-950"
            style={{ width: `${bolusPercent}%` }}
          >
            {bolusPercent > 15 ? `${bolusPercent}%` : ''}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs pt-1">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
            <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
              {language === 'ru' ? 'Базал (Фон):' : 'Basal:'} <strong className={isLight ? 'text-indigo-900' : 'text-purple-300'}>{Math.round(totalBasalUnits)} ЕД ({basalPercent}%)</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>
              {language === 'ru' ? 'Болюс (Еда):' : 'Bolus:'} <strong className={isLight ? 'text-amber-900' : 'text-orange-300'}>{Math.round(totalBolusUnits)} ЕД ({bolusPercent}%)</strong>
            </span>
          </div>
        </div>

        <p className={`text-[11px] p-2.5 rounded-xl border ${
          isLight ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-900/60 border-slate-800 text-slate-400'
        }`}>
          💡 {language === 'ru'
            ? 'Клинический ориентир: при помповой и базис-болюсной терапии базальный инсулин обычно составляет от 40% до 50% суточной потребности (TDD).'
            : 'Clinical benchmark: basal insulin typically accounts for 40%–50% of Total Daily Dose (TDD).'}
        </p>
      </div>

      {/* Injection Site Rotation Card */}
      <div className={`rounded-2xl p-4 space-y-3 border ${
        isLight ? 'bg-white border-slate-200 shadow-xs' : 'bg-[#0c1520] border-slate-800'
      }`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className={`w-4 h-4 ${isLight ? 'text-teal-700' : 'text-teal-400'}`} />
            <h4 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-slate-200'}`}>
              {language === 'ru' ? 'Ротация мест уколов (профилактика липодистрофий)' : 'Injection Site Rotation'}
            </h4>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {(['abdomen', 'arm', 'thigh', 'buttock'] as const).map((site) => {
            const count = siteCounts[site];
            return (
              <div key={site} className={`p-2.5 rounded-xl border text-center ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/60 border-slate-800'
              }`}>
                <span className={`block text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>{getSiteLabel(site)}</span>
                <span className={`text-base font-extrabold mt-0.5 block ${isLight ? 'text-teal-800' : 'text-teal-300'}`}>{count}</span>
                <span className={`text-[10px] ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>{language === 'ru' ? 'уколов' : 'injections'}</span>
              </div>
            );
          })}
        </div>

        <p className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>
          ⚠️ {language === 'ru'
            ? 'Регулярно меняйте зоны и отступайте не менее 1–2 см от предыдущего места инъекции во избежание образования уплотнений (липогипертрофий).'
            : 'Rotate injection zones and keep a distance of at least 1-2 cm from prior sites to prevent lipohypertrophy.'}
        </p>
      </div>
    </div>
  );
};
