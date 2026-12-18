import React, { useState, useMemo } from 'react';
import { GlucoseReading, FoodLog, InsulinLog, UserProfile, UserSubscription, PlanConfig } from '../types';
import { isFeatureEnabledInUserPlan } from '../data/plansData';
import { useTranslation } from '../i18n/LanguageContext';
import { 
  Download, 
  FileSpreadsheet, 
  FileText, 
  Share2, 
  Lock, 
  Crown,
  Calendar,
  Activity,
  Apple,
  Syringe,
  CheckCircle2,
  Filter,
  Copy,
  ExternalLink,
  Printer,
  X,
  FileCheck
} from 'lucide-react';

interface ExportPanelProps {
  readings: GlucoseReading[];
  foodLogs: FoodLog[];
  insulinLogs?: InsulinLog[];
  profile: UserProfile;
  subscription?: UserSubscription;
  plansConfig?: PlanConfig[];
  onOpenSubscriptionModal?: () => void;
}

const MIN_DATE_CUTOFF = new Date("2026-07-30T00:00:00.000Z").getTime();

export const ExportPanel: React.FC<ExportPanelProps> = ({
  readings,
  foodLogs,
  insulinLogs = [],
  profile,
  subscription,
  plansConfig,
  onOpenSubscriptionModal,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';
  const dateLocale = isRu ? 'ru-RU' : 'en-US';

  const isUnlocked = isFeatureEnabledInUserPlan(subscription, plansConfig, ['отчет', 'экспорт', 'pdf', 'excel']);
  const [selectedDays, setSelectedDays] = useState<number>(0); // 0 = all since cutoff
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

  const targetMin = profile.targetGlucoseMin || 4.0;
  const targetMax = profile.targetGlucoseMax || 10.0;

  // Filter out any outdated data prior to 30.07.2026 and apply period with useMemo
  const { filteredReadings, filteredFoodLogs, filteredInsulinLogs, totalReadings, avgGlucose, tirPercent, totalXE, totalInsulin } = useMemo(() => {
    const validReadings = readings.filter(r => new Date(r.timestamp).getTime() >= MIN_DATE_CUTOFF);
    const validFoodLogs = foodLogs.filter(f => new Date(f.timestamp).getTime() >= MIN_DATE_CUTOFF);
    const validInsulinLogs = insulinLogs.filter(i => new Date(i.timestamp).getTime() >= MIN_DATE_CUTOFF);

    const now = Date.now();
    const cutoff = selectedDays > 0 ? now - selectedDays * 24 * 60 * 60 * 1000 : 0;

    const fReadings = selectedDays > 0
      ? validReadings.filter(item => new Date(item.timestamp).getTime() >= cutoff)
      : validReadings;
    const fFood = selectedDays > 0
      ? validFoodLogs.filter(item => new Date(item.timestamp).getTime() >= cutoff)
      : validFoodLogs;
    const fInsulin = selectedDays > 0
      ? validInsulinLogs.filter(item => new Date(item.timestamp).getTime() >= cutoff)
      : validInsulinLogs;

    const count = fReadings.length;
    const avg = count > 0
      ? parseFloat((fReadings.reduce((sum, r) => sum + r.value, 0) / count).toFixed(1))
      : 0;

    const inRange = fReadings.filter(r => r.value >= targetMin && r.value <= targetMax).length;
    const tir = count > 0 ? Math.round((inRange / count) * 100) : 0;

    const xeTotal = parseFloat(fFood.reduce((sum, f) => sum + (f.totalXE || f.breadUnits || 0), 0).toFixed(1));
    const insTotal = parseFloat(fInsulin.reduce((sum, i) => sum + (i.units || 0), 0).toFixed(1));

    return {
      filteredReadings: fReadings,
      filteredFoodLogs: fFood,
      filteredInsulinLogs: fInsulin,
      totalReadings: count,
      avgGlucose: avg,
      tirPercent: tir,
      totalXE: xeTotal,
      totalInsulin: insTotal,
    };
  }, [readings, foodLogs, insulinLogs, selectedDays, profile.targetGlucoseMin, profile.targetGlucoseMax]);

  const showNotification = (msg: string) => {
    setExportSuccess(msg);
    setTimeout(() => setExportSuccess(null), 4000);
  };

  const [showReportModal, setShowReportModal] = useState<'pdf' | 'csv' | 'json' | null>(null);
  const [modalTextContent, setModalTextContent] = useState<string>('');
  const [modalHtmlContent, setModalHtmlContent] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);

  // Helper to trigger file download cross-platform
  const downloadFile = (content: string, fileName: string, mimeType: string) => {
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.target = "_blank";
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (e) {
      console.warn("Direct link download failed, fallback to window.open", e);
    }
  };

  // 1. Comprehensive CSV / Excel Export
  const handleExportCSV = () => {
    if (!isUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    setIsExporting(true);

    // BOM for Russian/UTF-8 character encoding in Excel
    let csv = "\uFEFF";

    if (isRu) {
      // Patient Header Section
      csv += `МЕДИЦИНСКИЙ ОТЧЕТ ПАЦИЕНТА DIABA AI\n`;
      csv += `Пациент,"${profile.name || 'Пользователь'}"\n`;
      csv += `Тип диабета,"${profile.diabetesType === 'type1' ? 'Тип 1' : 'Тип 2'}"\n`;
      csv += `Целевой диапазон сахара,"${targetMin} - ${targetMax} ммоль/л"\n`;
      csv += `Дата формирования отчета,"${new Date().toLocaleDateString('ru-RU')} ${new Date().toLocaleTimeString('ru-RU')}"\n`;
      csv += `Период данных,"${selectedDays === 0 ? 'Все данные (с 30.07.2026)' : `За последние ${selectedDays} дней`}"\n\n`;

      // Summary Statistics Section
      csv += `СВОДНАЯ СТАТИСТИКА ЗА ПЕРИОД\n`;
      csv += `Всего измерений сахара,${totalReadings}\n`;
      csv += `Средний сахар (ммоль/л),${avgGlucose}\n`;
      csv += `Время в целевом диапазоне (TIR),${tirPercent}%\n`;
      csv += `Всего усвоено Хлебных Единиц (ХЕ),${totalXE}\n`;
      csv += `Всего введено инсулина (ЕД),${totalInsulin}\n\n`;

      // Section 1: Glucose Readings Table
      csv += `1. ИЗМЕРЕНИЯ ГЛЮКОЗЫ КРОВИ\n`;
      csv += `Дата,Время,Сахар (ммоль/л),Статус,Контекст,Заметки\n`;
      filteredReadings.forEach(r => {
        const d = new Date(r.timestamp);
        const dateStr = d.toLocaleDateString('ru-RU');
        const timeStr = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const contextStr = r.mealContext || r.context || 'Обычное';
        let status = 'Норма';
        if (r.value < targetMin) status = 'Гипогликемия (Низкий)';
        else if (r.value > targetMax) status = 'Гипергликемия (Высокий)';
        const notes = (r.notes || r.note || '').replace(/"/g, '""');
        csv += `${dateStr},${timeStr},${r.value},"${status}","${contextStr}","${notes}"\n`;
      });
      csv += `\n`;

      // Section 2: Food & XE Logs Table
      csv += `2. ДНЕВНИК ПИТАНИЯ И РАСЧЕТ ХЕ\n`;
      csv += `Дата,Время,Прием пищи,Наименование / Блюда,Углеводы (г),Хлебные Единицы (ХЕ),Калории (ккал)\n`;
      filteredFoodLogs.forEach(f => {
        const d = new Date(f.timestamp);
        const dateStr = d.toLocaleDateString('ru-RU');
        const timeStr = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const meal = f.mealType || 'Прием пищи';
        const itemsList = (f.items && f.items.length > 0)
          ? f.items.map(i => i.name).join(' + ')
          : (f.foodName || f.name || f.dishComposition || f.notes || 'Прием пищи');
        const carbs = f.totalCarbs || f.carbsGrams || 0;
        const xe = f.totalXE || f.breadUnits || 0;
        const cal = f.totalCalories || f.calories || 0;
        csv += `${dateStr},${timeStr},"${meal}","${itemsList.replace(/"/g, '""')}",${carbs},${xe},${cal}\n`;
      });
      csv += `\n`;

      // Section 3: Insulin Logs Table
      csv += `3. ЖУРНАЛ ИНЪЕКЦИЙ ИНСУЛИНА\n`;
      csv += `Дата,Время,Тип инсулина,Доза (ЕД),Препарат / Заметки\n`;
      filteredInsulinLogs.forEach(i => {
        const d = new Date(i.timestamp);
        const dateStr = d.toLocaleDateString('ru-RU');
        const timeStr = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        const typeStr = i.type === 'bolus' ? 'Болюс (на еду)' : 'Базал (длинный)';
        const drug = i.insulinName || i.brand || 'Инсулин';
        csv += `${dateStr},${timeStr},"${typeStr}",${i.units},"${drug}"\n`;
      });
    } else {
      // English Header Section
      csv += `DIABA AI PATIENT MEDICAL REPORT\n`;
      csv += `Patient,"${profile.name || 'User'}"\n`;
      csv += `Diabetes Type,"${profile.diabetesType === 'type1' ? 'Type 1' : 'Type 2'}"\n`;
      csv += `Target Glucose Range,"${targetMin} - ${targetMax} mmol/L"\n`;
      csv += `Report Generated Date,"${new Date().toLocaleDateString('en-US')} ${new Date().toLocaleTimeString('en-US')}"\n`;
      csv += `Data Period,"${selectedDays === 0 ? 'All data (since Jul 30, 2026)' : `Past ${selectedDays} days`}"\n\n`;

      // English Summary Statistics
      csv += `SUMMARY STATISTICS FOR PERIOD\n`;
      csv += `Total Glucose Readings,${totalReadings}\n`;
      csv += `Average Glucose (mmol/L),${avgGlucose}\n`;
      csv += `Time in Range (TIR),${tirPercent}%\n`;
      csv += `Total Bread Units (BU),${totalXE}\n`;
      csv += `Total Insulin Dosed (u),${totalInsulin}\n\n`;

      // Section 1: Glucose Readings Table
      csv += `1. BLOOD GLUCOSE READINGS\n`;
      csv += `Date,Time,Glucose (mmol/L),Status,Context,Notes\n`;
      filteredReadings.forEach(r => {
        const d = new Date(r.timestamp);
        const dateStr = d.toLocaleDateString('en-US');
        const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        const contextStr = r.mealContext || r.context || 'General';
        let status = 'Normal';
        if (r.value < targetMin) status = 'Hypoglycemia (Low)';
        else if (r.value > targetMax) status = 'Hyperglycemia (High)';
        const notes = (r.notes || r.note || '').replace(/"/g, '""');
        csv += `${dateStr},${timeStr},${r.value},"${status}","${contextStr}","${notes}"\n`;
      });
      csv += `\n`;

      // Section 2: Food & BU Logs Table
      csv += `2. NUTRITION LOG & BU CALCULATIONS\n`;
      csv += `Date,Time,Meal Type,Foods / Dishes,Carbs (g),Bread Units (BU),Calories (kcal)\n`;
      filteredFoodLogs.forEach(f => {
        const d = new Date(f.timestamp);
        const dateStr = d.toLocaleDateString('en-US');
        const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        const meal = f.mealType || 'Meal';
        const itemsList = (f.items && f.items.length > 0)
          ? f.items.map(i => i.name).join(' + ')
          : (f.foodName || f.name || f.dishComposition || f.notes || 'Meal');
        const carbs = f.totalCarbs || f.carbsGrams || 0;
        const xe = f.totalXE || f.breadUnits || 0;
        const cal = f.totalCalories || f.calories || 0;
        csv += `${dateStr},${timeStr},"${meal}","${itemsList.replace(/"/g, '""')}",${carbs},${xe},${cal}\n`;
      });
      csv += `\n`;

      // Section 3: Insulin Logs Table
      csv += `3. INSULIN INJECTIONS LOG\n`;
      csv += `Date,Time,Insulin Type,Dose (u),Medication / Notes\n`;
      filteredInsulinLogs.forEach(i => {
        const d = new Date(i.timestamp);
        const dateStr = d.toLocaleDateString('en-US');
        const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        const typeStr = i.type === 'bolus' ? 'Bolus (mealtime)' : 'Basal (long-acting)';
        const drug = i.insulinName || i.brand || 'Insulin';
        csv += `${dateStr},${timeStr},"${typeStr}",${i.units},"${drug}"\n`;
      });
    }

    const fileName = `DiabaAI_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    downloadFile(csv, fileName, 'text/csv;charset=utf-8;');
    setModalTextContent(csv);
    setShowReportModal('csv');
    setIsExporting(false);
    showNotification(isRu ? 'Таблица CSV сформирована!' : 'CSV spreadsheet generated!');
  };

  // 2. JSON Backup Export
  const handleExportJSON = () => {
    if (!isUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    setIsExporting(true);

    const backupData = {
      exportDate: new Date().toISOString(),
      cutoffDate: "2026-07-30T00:00:00.000Z",
      patientProfile: profile,
      summary: {
        totalReadings,
        avgGlucose,
        tirPercent,
        totalXE,
        totalInsulin,
      },
      readings: filteredReadings,
      foodLogs: filteredFoodLogs,
      insulinLogs: filteredInsulinLogs,
    };

    const jsonStr = JSON.stringify(backupData, null, 2);
    const fileName = `DiabaAI_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    downloadFile(jsonStr, fileName, 'application/json;charset=utf-8;');
    setModalTextContent(jsonStr);
    setShowReportModal('json');
    setIsExporting(false);
    showNotification(isRu ? 'JSON бэкап сформирован!' : 'JSON backup generated!');
  };

  // 3. Print / Save PDF Medical Report
  const handleExportPDFPrint = () => {
    if (!isUnlocked) {
      onOpenSubscriptionModal?.();
      return;
    }
    setIsExporting(true);

    // Generate standalone printable HTML document with auto-print & mobile preview
    const htmlContent = `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${isRu ? 'DiabaAI — Медицинский отчет дневника диабета' : 'DiabaAI — Diabetes Diary Medical Report'}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; line-height: 1.4; margin: 0; padding: 16px; background: #fff; }
    .header { border-bottom: 3px solid #0d9488; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 10px; }
    .header h1 { font-size: 20px; margin: 0; color: #0f766e; font-weight: 800; }
    .header p { margin: 2px 0 0 0; font-size: 12px; color: #64748b; }
    .patient-info { font-size: 11px; color: #334155; line-height: 1.5; text-align: right; }
    .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 8px; margin-bottom: 20px; background: #f0fdf4; padding: 12px; border-radius: 8px; border: 1px solid #bbf7d0; }
    .stat-card { display: flex; flex-direction: column; }
    .stat-label { font-size: 10px; color: #166534; font-weight: 700; text-transform: uppercase; }
    .stat-val { font-size: 16px; font-weight: 800; color: #0f766e; }
    .section-title { font-size: 14px; font-weight: 700; color: #0f766e; border-bottom: 2px solid #cbd5e1; padding-bottom: 4px; margin-top: 20px; margin-bottom: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 15px; }
    th { background: #f1f5f9; color: #334155; font-weight: 700; text-align: left; padding: 6px 8px; border: 1px solid #cbd5e1; }
    td { padding: 6px 8px; border: 1px solid #e2e8f0; color: #334155; }
    tr:nth-child(even) { background: #f8fafc; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; }
    .badge-norm { background: #dcfce7; color: #15803d; }
    .badge-low { background: #fee2e2; color: #b91c1c; }
    .badge-high { background: #fef3c7; color: #b45309; }
    .print-btn-bar { margin-bottom: 16px; padding: 12px; background: #0f766e; border-radius: 8px; text-align: center; color: #fff; }
    .print-btn { background: #ffffff; color: #0f766e; border: none; padding: 10px 20px; font-weight: bold; border-radius: 6px; cursor: pointer; font-size: 14px; }
    .doctor-signature { margin-top: 30px; padding-top: 16px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; }
    @media print { .print-btn-bar { display: none; } }
  </style>
</head>
<body>
  <div class="print-btn-bar">
    <button class="print-btn" onclick="window.print()">${isRu ? '🖨️ Напечатать / Сохранить в PDF' : '🖨️ Print / Save to PDF'}</button>
  </div>
  <div class="header">
    <div>
      <h1>${isRu ? 'DiabaAI — Медицинский отчет дневника диабета' : 'DiabaAI — Diabetes Diary Medical Report'}</h1>
      <p>${isRu ? 'Официальный журнал измерений и питания для врача-эндокринолога' : 'Official glucose and nutrition log for attending endocrinologist'}</p>
    </div>
    <div class="patient-info">
      <div><strong>${isRu ? 'Пациент:' : 'Patient:'}</strong> ${profile.name || (isRu ? 'Пользователь' : 'User')}</div>
      <div><strong>${isRu ? 'Тип диабета:' : 'Diabetes Type:'}</strong> ${profile.diabetesType === 'type1' ? (isRu ? 'Тип 1' : 'Type 1') : (isRu ? 'Тип 2' : 'Type 2')}</div>
      <div><strong>${isRu ? 'Целевой диапазон:' : 'Target Range:'}</strong> ${targetMin} - ${targetMax} ${isRu ? 'ммоль/л' : 'mmol/L'}</div>
      <div><strong>${isRu ? 'Дата формирования:' : 'Date Generated:'}</strong> ${new Date().toLocaleDateString(dateLocale)}</div>
    </div>
  </div>

  <div class="stats-grid">
    <div class="stat-card"><span class="stat-label">${isRu ? 'Всего измерений' : 'Total Readings'}</span><span class="stat-val">${totalReadings}</span></div>
    <div class="stat-card"><span class="stat-label">${isRu ? 'Средний сахар' : 'Avg Glucose'}</span><span class="stat-val">${avgGlucose} ${isRu ? 'ммоль/л' : 'mmol/L'}</span></div>
    <div class="stat-card"><span class="stat-label">${isRu ? 'В целевом (TIR)' : 'In Range (TIR)'}</span><span class="stat-val">${tirPercent}%</span></div>
    <div class="stat-card"><span class="stat-label">${isRu ? 'Усвоено ХЕ' : 'Total BU'}</span><span class="stat-val">${totalXE} ${isRu ? 'ХЕ' : 'BU'}</span></div>
    <div class="stat-card"><span class="stat-label">${isRu ? 'Инсулин' : 'Insulin'}</span><span class="stat-val">${totalInsulin} ${isRu ? 'ЕД' : 'u'}</span></div>
  </div>

  <div class="section-title">${isRu ? '1. Измерения глюкозы крови' : '1. Blood Glucose Readings'}</div>
  <table>
    <thead>
      <tr>
        <th>${isRu ? 'Дата и время' : 'Date & Time'}</th>
        <th>${isRu ? 'Сахар (ммоль/л)' : 'Glucose (mmol/L)'}</th>
        <th>${isRu ? 'Статус' : 'Status'}</th>
        <th>${isRu ? 'Контекст' : 'Context'}</th>
        <th>${isRu ? 'Заметки' : 'Notes'}</th>
      </tr>
    </thead>
    <tbody>
      ${filteredReadings.map(r => {
        const d = new Date(r.timestamp);
        const dateStr = d.toLocaleDateString(dateLocale) + ' ' + d.toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' });
        let badgeClass = 'badge-norm';
        let statusText = isRu ? 'Норма' : 'Normal';
        if (r.value < targetMin) { badgeClass = 'badge-low'; statusText = isRu ? 'Гипогликемия' : 'Hypoglycemia'; }
        else if (r.value > targetMax) { badgeClass = 'badge-high'; statusText = isRu ? 'Гипергликемия' : 'Hyperglycemia'; }
        return `<tr>
          <td>${dateStr}</td>
          <td><strong>${r.value}</strong></td>
          <td><span class="badge ${badgeClass}">${statusText}</span></td>
          <td>${r.mealContext || r.context || (isRu ? 'Обычное' : 'General')}</td>
          <td>${r.notes || r.note || '-'}</td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>

  <div class="section-title">${isRu ? '2. Дневник питания и расчет ХЕ' : '2. Food Diary & BU Calculations'}</div>
  <table>
    <thead>
      <tr>
        <th>${isRu ? 'Дата и время' : 'Date & Time'}</th>
        <th>${isRu ? 'Прием пищи' : 'Meal'}</th>
        <th>${isRu ? 'Блюда / Продукты' : 'Dishes / Foods'}</th>
        <th>${isRu ? 'Углеводы (г)' : 'Carbs (g)'}</th>
        <th>${isRu ? 'Хлебные Единицы (ХЕ)' : 'Bread Units (BU)'}</th>
      </tr>
    </thead>
    <tbody>
      ${filteredFoodLogs.map(f => {
        const d = new Date(f.timestamp);
        const dateStr = d.toLocaleDateString(dateLocale) + ' ' + d.toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' });
        const itemsList = f.items ? f.items.map(i => i.name).join(', ') : (f.foodName || (isRu ? 'Прием пищи' : 'Meal'));
        return `<tr>
          <td>${dateStr}</td>
          <td>${f.mealType || (isRu ? 'Прием пищи' : 'Meal')}</td>
          <td>${itemsList}</td>
          <td>${f.totalCarbs || f.carbsGrams || 0} ${isRu ? 'г' : 'g'}</td>
          <td><strong>${f.totalXE || f.breadUnits || 0} ${isRu ? 'ХЕ' : 'BU'}</strong></td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>

  ${filteredInsulinLogs.length > 0 ? `
  <div class="section-title">${isRu ? '3. Журнал инъекций инсулина' : '3. Insulin Injections Log'}</div>
  <table>
    <thead>
      <tr>
        <th>${isRu ? 'Дата и время' : 'Date & Time'}</th>
        <th>${isRu ? 'Тип инсулина' : 'Insulin Type'}</th>
        <th>${isRu ? 'Доза (ЕД)' : 'Dose (u)'}</th>
        <th>${isRu ? 'Препарат / Заметки' : 'Medication / Notes'}</th>
      </tr>
    </thead>
    <tbody>
      ${filteredInsulinLogs.map(i => {
        const d = new Date(i.timestamp);
        const dateStr = d.toLocaleDateString(dateLocale) + ' ' + d.toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' });
        const typeStr = i.type === 'bolus' ? (isRu ? 'Болюс (на еду)' : 'Bolus (mealtime)') : (isRu ? 'Базал (длинный)' : 'Basal (long-acting)');
        return `<tr>
          <td>${dateStr}</td>
          <td>${typeStr}</td>
          <td><strong>${i.units} ${isRu ? 'ЕД' : 'u'}</strong></td>
          <td>${i.insulinName || i.brand || (isRu ? 'Инсулин' : 'Insulin')}</td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>
  ` : ''}

  <div class="doctor-signature">
    <div>${isRu ? 'Заключение врача-эндокринолога:' : 'Endocrinologist conclusion:'} __________________________________________________</div>
    <div>${isRu ? 'Подпись / Печать:' : 'Signature / Stamp:'} _______________</div>
  </div>
</body>
</html>`;

    // 1. Download HTML file
    const fileName = `DiabaAI_Report_${new Date().toISOString().slice(0, 10)}.html`;
    downloadFile(htmlContent, fileName, 'text/html;charset=utf-8;');

    // 2. Open interactive modal so user can view report, print or open in new window on mobile
    setModalHtmlContent(htmlContent);
    setShowReportModal('pdf');

    // 3. Try calling window.print()
    try {
      window.print();
    } catch (e) {
      console.warn("window.print failed or blocked in mobile environment:", e);
    }

    setIsExporting(false);
    showNotification(isRu ? 'Отчет сгенерирован и готов к скачиванию/печати!' : 'Report generated and ready for download/print!');
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }).catch(err => {
      console.error('Clipboard copy error:', err);
    });
  };

  return (
    <div className="card-3d bg-[#111e28] border border-slate-800 rounded-3xl p-6 shadow-xl space-y-6">
      {/* Printable CSS hidden styling for window.print() */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #medical-print-report, #medical-print-report * {
            visibility: visible;
          }
          #medical-print-report {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            color: #000;
            background: #fff;
            padding: 20px;
          }
        }
      `}</style>

      {/* Hidden Printable Medical Report Container */}
      <div id="medical-print-report" className="hidden print:block">
        <div style={{ fontFamily: 'sans-serif', color: '#111827' }}>
          <div style={{ borderBottom: '2px solid #0d9488', paddingBottom: '12px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between' }}>
            <div>
              <h1 style={{ fontSize: '24px', margin: 0, fontWeight: 'bold', color: '#0f766e' }}>
                {isRu ? 'DiabaAI — Медицинский отчет дневника диабета' : 'DiabaAI — Diabetes Diary Medical Report'}
              </h1>
              <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#4b5563' }}>
                {isRu ? 'Сформировано для врача-эндокринолога' : 'Generated for attending endocrinologist'}
              </p>
            </div>
            <div style={{ textAlign: 'right', fontSize: '12px', color: '#6b7280' }}>
              <div>{isRu ? 'Дата:' : 'Date:'} {new Date().toLocaleDateString(dateLocale)}</div>
              <div>{isRu ? 'Пациент:' : 'Patient:'} {profile.name || (isRu ? 'Пользователь' : 'User')}</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '12px', marginBottom: '20px', background: '#f0fdf4', padding: '12px', borderRadius: '8px' }}>
            <div><strong>{isRu ? 'Измерений:' : 'Readings:'}</strong> {totalReadings}</div>
            <div><strong>{isRu ? 'Средний сахар:' : 'Avg Glucose:'}</strong> {avgGlucose} {isRu ? 'ммоль/л' : 'mmol/L'}</div>
            <div><strong>{isRu ? 'В целевом (TIR):' : 'In Range (TIR):'}</strong> {tirPercent}%</div>
            <div><strong>{isRu ? 'Всего ХЕ:' : 'Total BU:'}</strong> {totalXE} {isRu ? 'ХЕ' : 'BU'}</div>
          </div>

          <h3 style={{ fontSize: '16px', borderBottom: '1px solid #e5e7eb', paddingBottom: '4px', marginTop: '20px' }}>
            {isRu ? 'Журнал измерений глюкозы крови' : 'Blood Glucose Readings Log'}
          </h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', marginTop: '8px' }}>
            <thead>
              <tr style={{ background: '#f3f4f6', textAlign: 'left' }}>
                <th style={{ border: '1px solid #d1d5db', padding: '6px' }}>{isRu ? 'Дата и Время' : 'Date & Time'}</th>
                <th style={{ border: '1px solid #d1d5db', padding: '6px' }}>{isRu ? 'Сахар (ммоль/л)' : 'Glucose (mmol/L)'}</th>
                <th style={{ border: '1px solid #d1d5db', padding: '6px' }}>{isRu ? 'Контекст' : 'Context'}</th>
                <th style={{ border: '1px solid #d1d5db', padding: '6px' }}>{isRu ? 'Заметки' : 'Notes'}</th>
              </tr>
            </thead>
            <tbody>
              {filteredReadings.slice(0, 50).map((r, idx) => (
                <tr key={idx} style={{ background: idx % 2 === 0 ? '#fff' : '#f9fafb' }}>
                  <td style={{ border: '1px solid #d1d5db', padding: '6px' }}>{new Date(r.timestamp).toLocaleString(dateLocale)}</td>
                  <td style={{ border: '1px solid #d1d5db', padding: '6px', fontWeight: 'bold' }}>{r.value}</td>
                  <td style={{ border: '1px solid #d1d5db', padding: '6px' }}>{r.mealContext || (isRu ? 'Обычное' : 'General')}</td>
                  <td style={{ border: '1px solid #d1d5db', padding: '6px' }}>{r.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 style={{ fontSize: '16px', borderBottom: '1px solid #e5e7eb', paddingBottom: '4px', marginTop: '24px' }}>
            {isRu ? 'Дневник питания и Хлебные Единицы' : 'Food Diary & Bread Units'}
          </h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', marginTop: '8px' }}>
            <thead>
              <tr style={{ background: '#f3f4f6', textAlign: 'left' }}>
                <th style={{ border: '1px solid #d1d5db', padding: '6px' }}>{isRu ? 'Дата и Время' : 'Date & Time'}</th>
                <th style={{ border: '1px solid #d1d5db', padding: '6px' }}>{isRu ? 'Прием пищи' : 'Meal'}</th>
                <th style={{ border: '1px solid #d1d5db', padding: '6px' }}>{isRu ? 'Продукты' : 'Foods'}</th>
                <th style={{ border: '1px solid #d1d5db', padding: '6px' }}>{isRu ? 'ХЕ' : 'BU'}</th>
              </tr>
            </thead>
            <tbody>
              {filteredFoodLogs.slice(0, 30).map((f, idx) => (
                <tr key={idx} style={{ background: idx % 2 === 0 ? '#fff' : '#f9fafb' }}>
                  <td style={{ border: '1px solid #d1d5db', padding: '6px' }}>{new Date(f.timestamp).toLocaleString(dateLocale)}</td>
                  <td style={{ border: '1px solid #d1d5db', padding: '6px' }}>{f.mealType || (isRu ? 'Прием пищи' : 'Meal')}</td>
                  <td style={{ border: '1px solid #d1d5db', padding: '6px' }}>{(f.items && f.items.length > 0) ? f.items.map(i => i.name).join(', ') : (f.foodName || f.name || f.dishComposition || f.notes || '-')}</td>
                  <td style={{ border: '1px solid #d1d5db', padding: '6px', fontWeight: 'bold' }}>{f.totalXE || f.breadUnits || 0} {isRu ? 'ХЕ' : 'BU'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Main UI Card Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800/80 pb-5">
        <div>
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Download className="w-5 h-5 text-teal-600 dark:text-teal-400" />
            <span>{isRu ? 'Сбор данных и экспорт отчетов' : 'Data Collection & Report Export'}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isRu
              ? 'Формируйте полные выгрузки сахара, приема пищи и ХЕ для себя и врача-эндокринолога'
              : 'Generate full exports of blood glucose, food, and BU logs for yourself and your endocrinologist'}
          </p>
        </div>

        {!isUnlocked && (
          <button
            onClick={onOpenSubscriptionModal}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950 rounded-xl text-xs font-black hover:brightness-110 shadow-md transition shrink-0 active:scale-95"
          >
            <Crown className="w-4 h-4" />
            <span>{isRu ? 'Открыть доступ PRO / VIP' : 'Unlock PRO / VIP Access'}</span>
          </button>
        )}
      </div>

      {/* Success Banner Notification */}
      {exportSuccess && (
        <div className="bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/40 p-3.5 rounded-2xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2.5 animate-in fade-in duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{exportSuccess}</span>
        </div>
      )}

      {/* Lock Banner if not in plan */}
      {!isUnlocked && (
        <div className="bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-rose-500/15 border border-amber-200 dark:border-amber-500/40 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/20 rounded-xl text-amber-600 dark:text-amber-400 shrink-0 border border-amber-500/40">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-slate-900 dark:text-slate-100">
                {isRu ? 'Функция «Экспорт отчетов в PDF / Excel» заблокирована' : 'Feature "Export Reports to PDF / Excel" is Locked'}
              </p>
              <p className="text-slate-600 dark:text-slate-400 text-[11px] mt-0.5">
                {isRu ? (
                  <>
                    Выгрузка отчетов с расчетом ХЕ и аналитикой доступна в тарифных планах <strong>PRO</strong> и <strong>VIP</strong>.
                  </>
                ) : (
                  <>
                    Exporting reports with BU calculations and analytics is available in <strong>PRO</strong> and <strong>VIP</strong> plans.
                  </>
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onOpenSubscriptionModal}
            className="px-3.5 py-1.5 bg-amber-500 text-slate-950 font-black rounded-xl hover:brightness-110 transition shrink-0"
          >
            {isRu ? 'Подключить' : 'Upgrade'}
          </button>
        </div>
      )}

      {/* Date Filter Bar */}
      <div className="bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800 p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 font-semibold">
          <Filter className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <span>{isRu ? 'Период сбора данных:' : 'Data collection period:'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
          {[
            { label: isRu ? 'Все данные (с 30.07.2026)' : 'All data (since Jul 30, 2026)', days: 0 },
            { label: isRu ? '7 дней' : '7 days', days: 7 },
            { label: isRu ? '14 дней' : '14 days', days: 14 },
            { label: isRu ? '30 дней' : '30 days', days: 30 },
          ].map((item) => (
            <button
              key={item.days}
              onClick={() => setSelectedDays(item.days)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                selectedDays === item.days
                  ? 'bg-teal-600 dark:bg-teal-500 text-white dark:text-slate-950 shadow-md'
                  : 'bg-slate-200 dark:bg-slate-800/80 text-slate-700 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Data Collection Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800/80 p-3.5 rounded-2xl flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Activity className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>{isRu ? 'Измерений' : 'Readings'}</span>
          </div>
          <span className="text-lg font-extrabold text-slate-900 dark:text-white">{totalReadings}</span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {isRu ? `Ср. сахар: ${avgGlucose} ммоль/л` : `Avg. glucose: ${avgGlucose} mmol/L`}
          </span>
        </div>

        <div className="bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800/80 p-3.5 rounded-2xl flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{isRu ? 'В норме (TIR)' : 'In Range (TIR)'}</span>
          </div>
          <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">{tirPercent}%</span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {isRu ? `Цель: ${targetMin}-${targetMax} ммоль/л` : `Target: ${targetMin}-${targetMax} mmol/L`}
          </span>
        </div>

        <div className="bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800/80 p-3.5 rounded-2xl flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Apple className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{isRu ? 'Всего ХЕ' : 'Total BU'}</span>
          </div>
          <span className="text-lg font-extrabold text-amber-700 dark:text-amber-400">
            {totalXE} {isRu ? 'ХЕ' : 'BU'}
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {filteredFoodLogs.length} {isRu ? 'приемов пищи' : 'meals'}
          </span>
        </div>

        <div className="bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800/80 p-3.5 rounded-2xl flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Syringe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>{isRu ? 'Инсулин' : 'Insulin'}</span>
          </div>
          <span className="text-lg font-extrabold text-sky-600 dark:text-sky-400">
            {totalInsulin} {isRu ? 'ЕД' : 'u'}
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">
            {filteredInsulinLogs.length} {isRu ? 'инъекций' : 'injections'}
          </span>
        </div>
      </div>

      {/* Export Options Buttons */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* PDF / Medical Report */}
        <div className="bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800 p-5 rounded-2xl flex flex-col justify-between space-y-3 relative overflow-hidden group hover:border-rose-500/40 transition">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-slate-800 dark:text-slate-100">
                {isRu ? 'PDF Отчет врача' : 'Doctor PDF Report'}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isRu ? 'Оформленный медицинский бланк' : 'Formatted medical report'}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            {isRu
              ? 'Включает таблицу измерений, аналитику TIR, дневник питания с ХЕ и блок подписи эндокринолога.'
              : 'Includes glucose logs, TIR analytics, BU food diary, and endocrinologist signature block.'}
          </p>
          <button
            onClick={handleExportPDFPrint}
            disabled={isExporting}
            className={`w-full py-2.5 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 ${
              isUnlocked
                ? 'bg-rose-500 text-slate-950 hover:brightness-110 shadow-lg shadow-rose-500/20'
                : 'bg-slate-200 dark:bg-slate-800 text-amber-800 dark:text-amber-300 border border-amber-500/30 hover:bg-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {!isUnlocked && <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
            <span>{isUnlocked ? (isRu ? 'Печать / Сохранить PDF' : 'Print / Save PDF') : (isRu ? 'Открыть доступ в PRO' : 'Unlock in PRO')}</span>
          </button>
        </div>

        {/* Excel / CSV Table */}
        <div className="bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800 p-5 rounded-2xl flex flex-col justify-between space-y-3 relative overflow-hidden group hover:border-emerald-500/40 transition">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-slate-800 dark:text-slate-100">
                {isRu ? 'Excel / CSV Таблица' : 'Excel / CSV Spreadsheet'}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isRu ? 'Сводка в Excel формата UTF-8' : 'UTF-8 Excel summary table'}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            {isRu
              ? 'Скачивание всех столбцов: сахар, контекст, записи ХЕ, калории и дозы инсулина в формате .csv.'
              : 'Download all columns: glucose, context, BU entries, calories, and insulin doses in .csv format.'}
          </p>
          <button
            onClick={handleExportCSV}
            disabled={isExporting}
            className={`w-full py-2.5 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 ${
              isUnlocked
                ? 'bg-emerald-500 text-slate-950 hover:brightness-110 shadow-lg shadow-emerald-500/20'
                : 'bg-slate-200 dark:bg-slate-800 text-amber-800 dark:text-amber-300 border border-amber-500/30 hover:bg-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {!isUnlocked && <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
            <span>{isUnlocked ? (isRu ? 'Скачать CSV Таблицу' : 'Download CSV Table') : (isRu ? 'Открыть доступ в PRO' : 'Unlock in PRO')}</span>
          </button>
        </div>

        {/* Full Backup JSON */}
        <div className="bg-slate-50 dark:bg-[#091117] border border-slate-200 dark:border-slate-800 p-5 rounded-2xl flex flex-col justify-between space-y-3 relative overflow-hidden group hover:border-sky-500/40 transition">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/30">
              <Share2 className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-xs text-slate-800 dark:text-slate-100">
                {isRu ? 'Полный Бэкап (JSON)' : 'Full Backup (JSON)'}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isRu ? 'Структурированный массив данных' : 'Structured data array'}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            {isRu
              ? 'Полный архив профиля, всех измерений и дневников для переноса или резервного сохранения.'
              : 'Complete archive of profile, all readings, and diaries for transfer or backup.'}
          </p>
          <button
            onClick={handleExportJSON}
            disabled={isExporting}
            className={`w-full py-2.5 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 ${
              isUnlocked
                ? 'bg-sky-500 text-slate-950 hover:brightness-110 shadow-lg shadow-sky-500/20'
                : 'bg-slate-200 dark:bg-slate-800 text-amber-800 dark:text-amber-300 border border-amber-500/30 hover:bg-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            {!isUnlocked && <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
            <span>{isUnlocked ? (isRu ? 'Экспорт JSON Бэкапа' : 'Export JSON Backup') : (isRu ? 'Открыть доступ в PRO' : 'Unlock in PRO')}</span>
          </button>
        </div>
      </div>

      {/* Cross-Platform Report / Download Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-[#111e28] border border-slate-800 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-3 bg-[#0d161d]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-teal-500/20 text-teal-400 border border-teal-500/30">
                  {showReportModal === 'pdf' ? <FileText className="w-5 h-5" /> : showReportModal === 'csv' ? <FileSpreadsheet className="w-5 h-5" /> : <Share2 className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-bold text-slate-100 text-sm sm:text-base">
                    {showReportModal === 'pdf'
                      ? (isRu ? 'Медицинский PDF Отчет' : 'Medical PDF Report')
                      : showReportModal === 'csv'
                      ? (isRu ? 'Готовый файл CSV' : 'Ready CSV File')
                      : (isRu ? 'JSON Бэкап' : 'JSON Backup')}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {isRu
                      ? 'Отчет сформирован. Просмотрите, сохраните или скопируйте.'
                      : 'Report generated. View, save, or copy.'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowReportModal(null)}
                className="p-2 rounded-xl bg-slate-800/80 text-slate-400 hover:text-white hover:bg-slate-700 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Action Bar */}
            <div className="p-3 sm:p-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {showReportModal === 'pdf' && (
                  <>
                    <button
                      onClick={() => {
                        const win = window.open('', '_blank');
                        if (win) {
                          win.document.write(modalHtmlContent);
                          win.document.close();
                          setTimeout(() => win.print(), 500);
                        } else {
                          window.print();
                        }
                      }}
                      className="px-3.5 py-2 bg-rose-500 text-slate-950 font-bold rounded-xl hover:brightness-110 transition flex items-center gap-1.5 shadow-md"
                    >
                      <Printer className="w-4 h-4" />
                      <span>{isRu ? 'Печать / Сохранить PDF' : 'Print / Save PDF'}</span>
                    </button>

                    <button
                      onClick={() => {
                        const blob = new Blob([modalHtmlContent], { type: 'text/html;charset=utf-8;' });
                        const url = URL.createObjectURL(blob);
                        window.open(url, '_blank');
                      }}
                      className="px-3.5 py-2 bg-slate-800 text-slate-200 border border-slate-700 font-semibold rounded-xl hover:bg-slate-700 transition flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-4 h-4 text-teal-400" />
                      <span>{isRu ? 'Открыть в новом окне' : 'Open in New Window'}</span>
                    </button>
                  </>
                )}

                {showReportModal !== 'pdf' && (
                  <button
                    onClick={() => copyToClipboard(modalTextContent)}
                    className="px-3.5 py-2 bg-teal-500 text-slate-950 font-bold rounded-xl hover:brightness-110 transition flex items-center gap-1.5 shadow-md"
                  >
                    {isCopied ? <FileCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{isCopied ? (isRu ? 'Скопировано!' : 'Copied!') : (isRu ? 'Скопировать текст' : 'Copy Text')}</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    if (showReportModal === 'pdf') {
                      downloadFile(modalHtmlContent, `DiabaAI_Medical_Report_${new Date().toISOString().slice(0, 10)}.html`, 'text/html;charset=utf-8;');
                    } else if (showReportModal === 'csv') {
                      downloadFile(modalTextContent, `DiabaAI_Report_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
                    } else {
                      downloadFile(modalTextContent, `DiabaAI_Backup_${new Date().toISOString().slice(0, 10)}.json`, 'application/json;charset=utf-8;');
                    }
                    showNotification(isRu ? 'Файл повторно скачан' : 'File re-downloaded');
                  }}
                  className="px-3.5 py-2 bg-slate-800 text-slate-200 border border-slate-700 font-semibold rounded-xl hover:bg-slate-700 transition flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4 text-sky-400" />
                  <span>{isRu ? 'Скачать файл' : 'Download File'}</span>
                </button>
              </div>

              <span className="text-[11px] text-teal-400/90 font-medium hidden sm:inline">
                {isRu ? '✓ Совместимо со всеми мобильными устройствами' : '✓ Compatible with all mobile devices'}
              </span>
            </div>

            {/* Content Preview */}
            <div className="p-4 overflow-y-auto flex-1 max-h-[60vh] bg-[#091117]">
              {showReportModal === 'pdf' ? (
                <div 
                  className="bg-white text-slate-900 p-4 rounded-2xl shadow-inner text-xs overflow-x-auto"
                  dangerouslySetInnerHTML={{ __html: modalHtmlContent }}
                />
              ) : (
                <pre className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-slate-300 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap select-all">
                  {modalTextContent}
                </pre>
              )}
            </div>

            {/* Footer */}
            <div className="p-3 sm:p-4 bg-[#0d161d] border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setShowReportModal(null)}
                className="px-5 py-2 bg-slate-800 text-slate-300 font-bold rounded-xl hover:bg-slate-700 transition text-xs"
              >
                {isRu ? 'Закрыть' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
