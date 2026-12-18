import * as XLSX from 'xlsx';
import { UserSubscription, UsersOnlineStats, YooKassaTransaction, YooKassaStats } from '../types';

export interface ExportExcelOptions {
  subscriptions: UserSubscription[];
  stats?: UsersOnlineStats;
  mode?: 'all' | 'filtered' | 'paid_only';
  customTitle?: string;
}

/**
 * Format plan code to human readable name in Russian
 */
export function formatPlanTitle(plan?: string): string {
  switch (plan) {
    case 'vip_lifetime':
      return 'VIP Навсегда (Бессрочный доступ)';
    case 'vip':
      return 'VIP Годовой (1 990 ₽/год)';
    case 'vip_1m':
      return 'PRO 1 ₽ (Промо 30 дней)';
    case 'vip_2w':
      return 'PRO 1 ₽ (Промо 14 дней)';
    case 'pro':
      return 'PRO (290 ₽/мес)';
    case 'free':
    default:
      return 'Базовый (FREE)';
  }
}

/**
 * Format date string to standard display
 */
export function formatExcelDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return String(dateStr);
  
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  
  return `${day}.${month}.${year} ${hours}:${minutes}`;
}

/**
 * Calculate remaining days for subscription
 */
export function calculateDaysLeft(expiresAt?: string, plan?: string): string | number {
  if (plan === 'vip_lifetime') return 'Бессрочно';
  if (!expiresAt) return '—';
  const exp = new Date(expiresAt);
  if (isNaN(exp.getTime())) return '—';
  
  const diffMs = exp.getTime() - Date.now();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / 86400000);
}

/**
 * Convert raw subscription object to friendly row for Excel export
 */
function mapSubToRow(sub: UserSubscription, index: number) {
  const isTg = sub.userId.startsWith('tg-') || sub.platform === 'telegram';
  const isPaid = sub.plan && sub.plan !== 'free';
  const daysLeft = calculateDaysLeft(sub.expiresAt, sub.plan);
  const expDate = new Date(sub.expiresAt);
  const isExpired = !isNaN(expDate.getTime()) && expDate.getTime() < Date.now() && sub.plan !== 'vip_lifetime';
  
  let statusText = 'Активна';
  if (sub.status === 'pending_approval') {
    statusText = 'Ожидает подтверждения';
  } else if (sub.status === 'expired' || (isExpired && isPaid)) {
    statusText = 'Истекла';
  } else if (!isPaid) {
    statusText = 'Базовый аккаунт';
  }

  const isInstalled = Boolean(sub.isInstalled || sub.isStandalone);
  let installDisplay = '💻 Web-браузер';
  if (isTg) {
    installDisplay = '🤖 Telegram Bot';
  } else if (isInstalled) {
    installDisplay = '📱 Установлено (PWA / Standalone)';
  }

  return {
    '№': index + 1,
    'ID пользователя': sub.userId,
    'Имя': sub.firstName || 'Пользователь',
    'Telegram Username': sub.username ? `@${sub.username.replace(/^@/, '')}` : '—',
    'Платформа': isTg ? '📱 Telegram Bot' : isInstalled ? '📱 Установлено PWA' : '💻 Web App',
    'Установка приложения': installDisplay,
    'Дата установки': sub.installedAt ? formatExcelDate(sub.installedAt) : (isInstalled ? formatExcelDate(sub.firstSeenIso || sub.activatedAt) : '—'),
    'Дата первого запуска / старта': formatExcelDate(sub.firstSeenIso || sub.installedAt || sub.activatedAt),
    'Тариф': formatPlanTitle(sub.plan),
    'Статус подписки': statusText,
    'Статус в сети': sub.isOnline ? '🟢 Онлайн (В сети)' : '⚪ Офлайн',
    'Дата активации тарифа': formatExcelDate(sub.activatedAt),
    'Дата окончания': sub.plan === 'vip_lifetime' ? 'Бессрочно' : formatExcelDate(sub.expiresAt),
    'Дней до окончания': daysLeft,
    'Способ оплаты / Источник': sub.paymentMethod || 'Регистрация в приложении',
    'Номер транзакции / Код': sub.transactionId || '—',
    'Промо 1 ₽ использовано': sub.hasUsedVipTrial ? 'Да' : 'Нет',
    'Автопродление': sub.autoRenew ? 'Включено' : 'Выключено',
    'Последний визит': sub.lastSeenIso ? formatExcelDate(sub.lastSeenIso) : '—',
  };
}

/**
 * Compute optimal column widths for worksheet
 */
function calculateColumnWidths(data: any[]): { wch: number }[] {
  if (!data || data.length === 0) return [];
  const keys = Object.keys(data[0]);
  return keys.map((key) => {
    let maxLen = key.length;
    for (const row of data) {
      const val = row[key];
      const strVal = val !== undefined && val !== null ? String(val) : '';
      if (strVal.length > maxLen) {
        maxLen = strVal.length;
      }
    }
    // Add margin for comfort, cap between 8 and 45
    return { wch: Math.min(Math.max(maxLen + 4, 10), 45) };
  });
}

/**
 * Main function to export subscribers to a rich XLSX Excel workbook
 */
export function exportSubscribersToExcel(options: ExportExcelOptions): { success: boolean; filename: string; count: number } {
  const { subscriptions = [], stats, mode = 'all', customTitle } = options;

  let targetList = [...subscriptions];
  if (mode === 'paid_only') {
    targetList = targetList.filter((s) => s.plan && s.plan !== 'free');
  }

  // 1. Create workbook
  const wb = XLSX.utils.book_new();

  // 2. Prepare main rows
  const mainRows = targetList.map((sub, idx) => mapSubToRow(sub, idx));
  const mainSheet = XLSX.utils.json_to_sheet(mainRows);
  mainSheet['!cols'] = calculateColumnWidths(mainRows);

  const mainSheetName = mode === 'paid_only' 
    ? 'Платные подписчики' 
    : mode === 'filtered' 
    ? 'Отфильтрованные' 
    : 'Все подписчики';

  XLSX.utils.book_append_sheet(wb, mainSheet, mainSheetName);

  // 3. If full export, also add a separate sheet for Paid Only
  if (mode === 'all') {
    const paidSubs = subscriptions.filter((s) => s.plan && s.plan !== 'free');
    const paidRows = paidSubs.map((sub, idx) => mapSubToRow(sub, idx));
    const paidSheet = XLSX.utils.json_to_sheet(paidRows);
    paidSheet['!cols'] = calculateColumnWidths(paidRows);
    XLSX.utils.book_append_sheet(wb, paidSheet, 'Только платные (PRO+VIP)');
  }

  // 4. Add Summary & Statistics Sheet
  const now = new Date();
  const proCount = subscriptions.filter((s) => s.plan === 'pro').length;
  const vipCount = subscriptions.filter((s) => s.plan && s.plan.startsWith('vip')).length;
  const freeCount = subscriptions.filter((s) => !s.plan || s.plan === 'free').length;
  const tgCount = subscriptions.filter((s) => s.userId.startsWith('tg-') || s.platform === 'telegram').length;
  const webCount = subscriptions.filter((s) => !s.userId.startsWith('tg-') && s.platform !== 'telegram').length;
  const onlineCount = subscriptions.filter((s) => s.isOnline).length;

  const installedCount = subscriptions.filter((s) => s.isInstalled || s.isStandalone).length;

  const summaryRows = [
    { 'Параметр': 'Название отчёта', 'Значение': customTitle || 'Выгрузка реестра подписчиков DiabaAI' },
    { 'Параметр': 'Дата и время выгрузки', 'Значение': formatExcelDate(now.toISOString()) },
    { 'Параметр': 'Всего пользователей в выборке', 'Значение': targetList.length },
    { 'Параметр': 'Всего в базе данных', 'Значение': stats?.totalCount || subscriptions.length },
    { 'Параметр': 'Пользователей онлайн сейчас', 'Значение': stats?.onlineCount || onlineCount },
    { 'Параметр': 'Установок приложения (PWA / Standalone)', 'Значение': stats?.breakdown?.installed || installedCount },
    { 'Параметр': 'Всего платных подписчиков (PRO + VIP)', 'Значение': proCount + vipCount },
    { 'Параметр': 'Подписчиков PRO (290 ₽/мес)', 'Значение': proCount },
    { 'Параметр': 'Подписчиков VIP (Годовой, Навсегда, Промо 1 ₽)', 'Значение': vipCount },
    { 'Параметр': 'Пользователей Базового тарифа (FREE)', 'Значение': freeCount },
    { 'Параметр': 'Пользователей Telegram Bot', 'Значение': stats?.breakdown?.telegram || tgCount },
    { 'Параметр': 'Пользователей Web App', 'Значение': stats?.breakdown?.web || webCount },
  ];

  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 40 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Сводка и метрики');

  // 5. Generate filename and trigger download
  const dateSuffix = now.toISOString().slice(0, 10);
  const timeSuffix = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
  const filename = `DiabaAI_Podpischiki_${mode === 'paid_only' ? 'PRO_VIP_' : ''}${dateSuffix}_${timeSuffix}.xlsx`;

  XLSX.writeFile(wb, filename);

  return {
    success: true,
    filename,
    count: targetList.length,
  };
}

/**
 * Export to CSV format with UTF-8 BOM for full compatibility with Excel on Windows and Mac
 */
export function exportSubscribersToCsv(subscriptions: UserSubscription[], filenamePrefix = 'DiabaAI_Podpischiki'): void {
  const rows = subscriptions.map((sub, idx) => mapSubToRow(sub, idx));
  if (rows.length === 0) return;

  const headers = Object.keys(rows[0]);
  const escapeCsv = (val: any) => {
    if (val === undefined || val === null) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const csvContent = [
    headers.map(escapeCsv).join(';'),
    ...rows.map((r: any) => headers.map((h) => escapeCsv(r[h])).join(';')),
  ].join('\r\n');

  // Add UTF-8 BOM (\uFEFF) so Excel opens Cyrillic characters properly
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const now = new Date();
  const dateSuffix = now.toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filenamePrefix}_${dateSuffix}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Export YooKassa Online Transactions to Excel (.xlsx)
 */
export function exportYooKassaTransactionsToExcel(
  transactions: YooKassaTransaction[],
  stats?: YooKassaStats
): { success: boolean; filename: string; count: number } {
  const wb = XLSX.utils.book_new();

  const statusLabel = (s: string) => {
    switch (s) {
      case 'succeeded': return '✅ Оплачено (Успешно)';
      case 'pending': return '⏳ Ожидает оплаты';
      case 'waiting_for_capture': return '🔄 Ожидает подтверждения';
      case 'canceled': return '❌ Отменён';
      case 'failed': return '⚠️ Ошибка списания';
      default: return s;
    }
  };

  const rows = transactions.map((tx, idx) => ({
    '№': idx + 1,
    'ID платежа ЮKassa': tx.paymentId,
    'Дата создания': formatExcelDate(tx.createdAt),
    'Дата оплаты': tx.paidAt ? formatExcelDate(tx.paidAt) : '—',
    'ID пользователя': tx.userId,
    'Имя': tx.firstName || 'Пользователь',
    'Telegram Username': tx.username ? `@${tx.username.replace(/^@/, '')}` : '—',
    'Тариф': tx.planName || formatPlanTitle(tx.plan),
    'Сумма (₽)': tx.amount,
    'Валюта': tx.currency || 'RUB',
    'Статус': statusLabel(tx.status),
    'Тип операции': tx.isTrialRollover
      ? '⚡ Переход с 1 ₽ на PRO'
      : tx.isRecurring
      ? '🔄 Автопродление'
      : '💳 Первичная онлайн-оплата',
    'Способ / Карта': tx.paymentMethodTitle || (tx.cardLast4 ? `Карта •••• ${tx.cardLast4}` : 'ЮKassa (Онлайн)'),
    'Режим': tx.isTest ? 'Тестовый (Sandbox)' : 'Боевой (Live)',
    'Описание / Примечание': tx.errorReason || tx.description || '—',
  }));

  const mainSheet = XLSX.utils.json_to_sheet(rows);
  mainSheet['!cols'] = calculateColumnWidths(rows);
  XLSX.utils.book_append_sheet(wb, mainSheet, 'Транзакции ЮKassa');

  if (stats) {
    const summaryRows = [
      { 'Показатель ЮKassa': 'Всего транзакций', 'Значение': stats.totalCount },
      { 'Показатель ЮKassa': 'Успешных оплат (Succeeded)', 'Значение': stats.succeededCount },
      { 'Показатель ЮKassa': 'В ожидании оплаты (Pending)', 'Значение': stats.pendingCount },
      { 'Показатель ЮKassa': 'Отменённых / Ошибок', 'Значение': stats.canceledCount },
      { 'Показатель ЮKassa': 'Автопродлений (Рекуррентных)', 'Значение': stats.recurringCount },
      { 'Показатель ЮKassa': 'Переходов с промо 1 ₽ на PRO', 'Значение': stats.trialRolloverCount },
      { 'Показатель ЮKassa': 'Активных подписок с автопродлением', 'Значение': stats.activeAutoRenewUsers },
      { 'Показатель ЮKassa': 'Общая выручка ЮKassa (₽)', 'Значение': `${stats.totalRevenueRub} ₽` },
      { 'Показатель ЮKassa': 'Выручка за сегодня (₽)', 'Значение': `${stats.todayRevenueRub} ₽ (${stats.todaySucceededCount} опл.)` },
      { 'Показатель ЮKassa': 'Выручка за 30 дней (₽)', 'Значение': `${stats.monthRevenueRub} ₽` },
      { 'Показатель ЮKassa': 'Оплат тарифа PRO 1 ₽', 'Значение': stats.byPlan.vip_1m },
      { 'Показатель ЮKassa': 'Оплат тарифа PRO (290 ₽)', 'Значение': stats.byPlan.pro },
      { 'Показатель ЮKassa': 'Оплат тарифа VIP Годовой', 'Значение': stats.byPlan.vip },
      { 'Показатель ЮKassa': 'Оплат тарифа VIP Навсегда', 'Значение': stats.byPlan.vip_lifetime },
      { 'Показатель ЮKassa': 'Дата формирования отчёта', 'Значение': formatExcelDate(new Date().toISOString()) },
    ];
    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    summarySheet['!cols'] = [{ wch: 42 }, { wch: 30 }];
    XLSX.utils.book_append_sheet(wb, summarySheet, 'Сводка ЮKassa');
  }

  const now = new Date();
  const dateSuffix = now.toISOString().slice(0, 10);
  const timeSuffix = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
  const filename = `DiabaAI_YooKassa_Transactions_${dateSuffix}_${timeSuffix}.xlsx`;

  XLSX.writeFile(wb, filename);

  return {
    success: true,
    filename,
    count: transactions.length,
  };
}

