import { PlanConfig, SbpRequisites, CryptoRequisites, CryptoCurrency, UserSubscription, PaymentRequest, UserProfile, SupportMessage, PromoCode } from '../types';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { syncServerClockOffset } from '../utils/communityChatNotifications';
import { syncChatClickableLinksFromServer } from '../utils/chatLinks';
import { 
  CapabilityKey, 
  getCapabilityById, 
  resolvePlanCapabilities, 
  hasFeatureAccess
} from './featureCapabilities';

export * from './featureCapabilities';

const ADMIN_LIST_STORAGE_KEY = 'diabaai_authorized_admin_emails_v1';
const DEFAULT_ADMIN_EMAILS = ['wowodoley@gmail.com', 'uchinserg@gmail.com'];

const loadInitialAdminEmails = (): string[] => {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(ADMIN_LIST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = Array.from(
            new Set(
              parsed
                .map((e: any) => String(e || '').trim().toLowerCase())
                .filter((e: string) => e.includes('@'))
            )
          );
          if (!cleaned.includes('wowodoley@gmail.com')) {
            cleaned.unshift('wowodoley@gmail.com');
          }
          return cleaned;
        }
      }
    } catch {
      // ignore storage read errors
    }
  }
  return [...DEFAULT_ADMIN_EMAILS];
};

export const ADMIN_EMAILS: string[] = loadInitialAdminEmails();
export const ADMIN_TG_USERNAMES = ['wowodoley', 'uchinserg'];

export const getAuthorizedAdminEmails = (): string[] => {
  return ADMIN_EMAILS;
};

export const setAuthorizedAdminEmails = (emails: string[]): string[] => {
  if (!Array.isArray(emails)) return ADMIN_EMAILS;
  const cleaned = Array.from(
    new Set(
      emails
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e.includes('@'))
    )
  );
  if (!cleaned.includes('wowodoley@gmail.com')) {
    cleaned.unshift('wowodoley@gmail.com');
  }
  ADMIN_EMAILS.splice(0, ADMIN_EMAILS.length, ...cleaned);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ADMIN_LIST_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent('diaba:admin-list-updated', { detail: cleaned }));
    } catch {}
  }
  return ADMIN_EMAILS;
};

export const syncAuthorizedAdminEmailsFromServer = async (): Promise<string[]> => {
  try {
    const res = await fetchWithRetry('/api/admin/administrators');
    if (res && res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.adminEmails)) {
        return setAuthorizedAdminEmails(data.adminEmails);
      }
    }
  } catch {
    // silent fallback
  }
  return ADMIN_EMAILS;
};

export const checkIsAdminUser = (profile?: UserProfile | string, _telegramUsername?: string): boolean => {
  try {
    const adminList = getAuthorizedAdminEmails();

    if (typeof profile === 'string') {
      const clean = profile.trim().toLowerCase();
      return Boolean(clean && clean.includes('@') && adminList.includes(clean));
    }

    // If profile object is provided, strictly check the user's profile email against appointed administrators
    if (typeof profile === 'object' && profile !== null) {
      const cleanProfileEmail = (profile.email || '').trim().toLowerCase();
      if (cleanProfileEmail) {
        return adminList.includes(cleanProfileEmail);
      }
      // Allow explicit URL query parameter (?email=... or ?admin_email=...) if profile email is not filled
      if (typeof window !== 'undefined' && window.location?.search) {
        const params = new URLSearchParams(window.location.search);
        const emailParam = (params.get('email') || params.get('admin_email') || '').trim().toLowerCase();
        if (emailParam && adminList.includes(emailParam)) {
          return true;
        }
      }
      return false;
    }

    // Fallback when called without arguments: check URL query param or saved profile email
    if (typeof window !== 'undefined') {
      if (window.location?.search) {
        const params = new URLSearchParams(window.location.search);
        const emailParam = (params.get('email') || params.get('admin_email') || '').trim().toLowerCase();
        if (emailParam && adminList.includes(emailParam)) {
          return true;
        }
      }
      try {
        const rawProfile = localStorage.getItem('dia_user_profile_v2');
        if (rawProfile) {
          const parsed = JSON.parse(rawProfile);
          const savedEmail = (parsed?.email || '').trim().toLowerCase();
          if (savedEmail && adminList.includes(savedEmail)) {
            return true;
          }
        }
      } catch {}
    }
  } catch {
    // ignore
  }
  return false;
};

export const getEffectiveAdminEmail = (profile?: UserProfile | string): string => {
  const adminList = getAuthorizedAdminEmails();
  if (typeof profile === 'string') {
    const clean = profile.trim().toLowerCase();
    return adminList.includes(clean) ? clean : '';
  }
  if (typeof profile === 'object' && profile !== null) {
    const clean = (profile.email || '').trim().toLowerCase();
    if (clean && adminList.includes(clean)) {
      return clean;
    }
  }
  if (typeof window !== 'undefined' && window.location?.search) {
    const params = new URLSearchParams(window.location.search);
    const emailParam = (params.get('email') || params.get('admin_email') || '').trim().toLowerCase();
    if (emailParam && adminList.includes(emailParam)) {
      return emailParam;
    }
  }
  return '';
};

export const DEFAULT_PLANS_CONFIG: PlanConfig[] = [
  {
    id: 'free',
    name: 'Базовый',
    price: 0,
    period: 'бессрочно',
    subtitle: 'Базовый учет дневника',
    badge: 'FREE',
    features: [
      'Ведение дневника сахара и инсулина',
      'Базовый калькулятор Хлебных Единиц (ХЕ)',
      'Калькулятор спорта и падения сахара (шкала MET 1.0)',
      'Просмотр графиков и динамики сахара',
      'Ручной ввод записей приема пищи'
    ],
    isActive: true
  },
  {
    id: 'pro',
    name: 'PRO Премиум',
    price: 290,
    period: '/ мес',
    subtitle: 'Расширенная аналитика и AI',
    badge: 'Хит продаж',
    features: [
      'Всё из тарифа Базовый',
      'Калькулятор спорта и падения сахара (шкала MET 1.0)',
      'Консультации ИИ-ассистента по тренировкам и спорту',
      'Персональный ИИ-диетолог и нутрициолог 24/7',
      'Еженедельный ИИ-отчет по калориям и питанию',
      'AI-сканер блюд и распознавание ХЕ по фото',
      'Живой голос (ИИ-ассистент)',
      'Голосовой дневник (голосовой ввод записей)',
      'Персональный AI-Ассистент по диабету 24/7',
      'Расчет болюса (короткий инсулин) и коррекции сахара (ICR/ISF)',
      'Анализ и прогнозирование HbA1c (гликированного)',
      'Подключение и интеграция с Telegram-ботом',
      'Экспорт отчетов в PDF и Excel для врача'
    ],
    isActive: true
  },
  {
    id: 'vip_1m',
    name: 'PRO за 1 ₽ (1 месяц)',
    price: 1,
    period: '1 ₽ / 1-й месяц',
    subtitle: '1-й месяц за 1 ₽, затем автоподписка на PRO за 290 ₽/мес',
    badge: '1 МЕСЯЦ ЗА 1 ₽',
    rolloverPlan: 'pro',
    rolloverPrice: 290,
    rolloverPeriod: '/ мес',
    rolloverText: '⚡ далее 290 ₽/мес (тариф PRO)',
    features: [
      'Первый месяц полного доступа PRO всего за 1 рубль',
      'Автоматический переход через месяц на тариф PRO (290 ₽/мес)',
      'Все возможности тарифа PRO (расчет болюса, AI-сканер блюд, спорт MET, ИИ-консультант)',
      'Консультации ИИ-ассистента по тренировкам и спорту',
      'Персональный ИИ-диетолог и нутрициолог 24/7',
      'Еженедельный ИИ-отчет по калориям и питанию',
      'Безлимитный AI-консультант по диабету 24/7',
      'Живой голос (ИИ-ассистент)',
      'Голосовой дневник (голосовой ввод записей)',
      'Приоритетное распознавание фото глюкометров и блюд',
      'Экспорт медицинских отчетов для врача (PDF / Excel)',
      'Отмена продления в любой момент в 1 клик'
    ],
    isActive: true
  },
  {
    id: 'vip',
    name: 'VIP Годовой',
    price: 2490,
    period: '/ год',
    subtitle: 'Максимальный безлимит (-30%)',
    badge: 'Выгода -30%',
    features: [
      'Все возможности тарифа PRO (расчет болюса, сканер, спорт MET, ИИ-консультант)',
      'Консультации ИИ-ассистента по тренировкам и спорту',
      'Персональный ИИ-диетолог и нутрициолог 24/7',
      'Еженедельный ИИ-отчет по калориям и питанию',
      'Безлимитный AI-консультант по диабету 24/7',
      'Живой голос (ИИ-ассистент)',
      'Голосовой дневник (голосовой ввод записей)',
      'Приоритетное распознавание фото глюкометров',
      'Персональные рекомендации по дозам от AI',
      'Приоритетная поддержка в Telegram',
      'Сохранение полной истории без ограничений'
    ],
    isActive: true
  },
  {
    id: 'vip_lifetime',
    name: 'VIP Навсегда',
    price: 4990,
    period: 'навсегда',
    subtitle: 'Пожизненный безлимит без продлений',
    badge: 'НАВСЕГДА • БЕЗЛИМИТ',
    features: [
      'Пожизненный доступ ко всем VIP и PRO возможностям',
      'Без абонентской платы и без продлений навсегда',
      'Консультации ИИ-ассистента по тренировкам и спорту навсегда',
      'Персональный ИИ-диетолог и нутрициолог 24/7 навсегда',
      'Еженедельный ИИ-отчет по калориям и питанию навсегда',
      'Безлимитный AI-консультант по диабету 24/7 навсегда',
      'Живой голос (ИИ-ассистент)',
      'Голосовой дневник (голосовой ввод записей)',
      'Приоритетное распознавание фото блюд и глюкометров',
      'Персональные рекомендации по дозам и ДПС от AI',
      'Приоритетная VIP поддержка в Telegram 24/7',
      'Все будущие обновления и новые AI-модели включены',
      'Полная история без ограничений по времени'
    ],
    isActive: true
  }
];

export const DEFAULT_CRYPTO_REQUISITES: CryptoRequisites = {
  isEnabled: false,
  note: 'Переведите точную сумму в выбранной сети и укажите Hash транзакции (TXID) или прикрепите скриншот перевода.',
  wallets: {
    USDT: {
      currency: 'USDT',
      name: 'Tether USDT',
      network: 'TRC-20 (Tron) / TON',
      address: '',
      memoOrTag: '',
      rateRub: 96,
      isEnabled: false,
    },
    TON: {
      currency: 'TON',
      name: 'Toncoin (TON)',
      network: 'The Open Network (TON Mainnet)',
      address: '',
      memoOrTag: '',
      rateRub: 500,
      isEnabled: false,
    },
    BTC: {
      currency: 'BTC',
      name: 'Bitcoin (BTC)',
      network: 'Bitcoin (BTC SegWit / Native)',
      address: '',
      memoOrTag: '',
      rateRub: 8500000,
      isEnabled: false,
    },
  },
};

export const DEFAULT_SBP_REQUISITES: SbpRequisites = {
  phoneNumber: '+7 922 261-31-89',
  rawPhoneNumber: '+79222613189',
  recipientName: 'Сергей Александрович Ю',
  bankName: 'Сбер (СберБанк)',
  note: 'В назначении платежа укажите ваш ID транзакции',
  isEnabled: true,
  crypto: DEFAULT_CRYPTO_REQUISITES,
};

export const DEFAULT_PAYMENT_REQUESTS: PaymentRequest[] = [];

const PLANS_STORAGE_KEY = 'diaba_subscription_plans_config_v8';
export const PLANS_LAST_UPDATED_KEY = 'diaba_subscription_plans_last_updated';
const SBP_STORAGE_KEY = 'diaba_sbp_requisites_config_v2';
const CRYPTO_STORAGE_KEY = 'diaba_crypto_requisites_config_v1';
const SUB_STORAGE_KEY = 'diaba_user_subscription_v2';
const PAYMENTS_STORAGE_KEY = 'diaba_payment_requests_v1';

export const getPlansLastUpdated = (): string | null => {
  try {
    return localStorage.getItem(PLANS_LAST_UPDATED_KEY) || null;
  } catch {
    return null;
  }
};

export const setPlansLastUpdated = (ts: string): void => {
  try {
    localStorage.setItem(PLANS_LAST_UPDATED_KEY, ts);
  } catch {
    // ignore
  }
};

export const loadPaymentRequests = (): PaymentRequest[] => {
  try {
    const saved = localStorage.getItem(PAYMENTS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter((req: PaymentRequest) => {
          if (!req || !req.id) return false;
          if (['pay-req-101', 'pay-req-102', 'pay-req-103'].includes(req.id)) return false;
          if (['alex_diabet', 'elena_t1d', 'dmitry_v'].includes(req.username)) return false;
          if (req.userId === 'web-user-demo') return false;
          return true;
        });
      }
    }
  } catch (e) {
    console.error('Failed to parse payment requests from localStorage', e);
  }
  return DEFAULT_PAYMENT_REQUESTS;
};

export const savePaymentRequests = (requests: PaymentRequest[]): void => {
  try {
    const filtered = requests.filter((req) => {
      return req && req.id;
    });
    localStorage.setItem(PAYMENTS_STORAGE_KEY, JSON.stringify(filtered));
  } catch (e) {
    console.error('Failed to save payment requests to localStorage', e);
  }
};

export const loadPlansConfig = (): PlanConfig[] => {
  try {
    const saved = localStorage.getItem(PLANS_STORAGE_KEY) || 
      localStorage.getItem('diaba_subscription_plans_config_v6') || 
      localStorage.getItem('diaba_subscription_plans_config_v5') || 
      localStorage.getItem('diaba_subscription_plans_config_v4') || 
      localStorage.getItem('diaba_subscription_plans_config_v3');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Build map of user's saved/edited plans to preserve custom values verbatim
        const savedMap = new Map<string, PlanConfig>();
        parsed.forEach((p: PlanConfig) => {
          if (p && p.id) {
            savedMap.set(p.id, p);
          }
        });

        const hasLiveVoiceAnywhere = parsed.some(
          (p: PlanConfig) => Array.isArray(p?.features) && p.features.some((f: string) => f.toLowerCase().includes('живой голос') || f.toLowerCase().includes('голосовой ии'))
        );
        const hasVoiceDiaryAnywhere = parsed.some(
          (p: PlanConfig) => Array.isArray(p?.features) && p.features.some((f: string) => f.toLowerCase().includes('голосовой дневник'))
        );

        const merged: PlanConfig[] = [];
        
        // Merge known default plans preserving all customized fields from savedMap
        DEFAULT_PLANS_CONFIG.forEach((defPlan) => {
          const custom = savedMap.get(defPlan.id);
          if (custom) {
            let features = Array.isArray(custom.features) && custom.features.length > 0 
              ? custom.features 
              : defPlan.features;

            // Ensure Sport Calculator is present in Free plan
            if (defPlan.id === 'free' && !features.some((f: string) => f.toLowerCase().includes('спорт') || f.toLowerCase().includes('met'))) {
              features = [
                ...features.slice(0, 2),
                'Калькулятор спорта и падения сахара (шкала MET 1.0)',
                ...features.slice(2)
              ];
            }

            // Ensure Sport Calculator is present in PRO plan
            if (defPlan.id === 'pro' && !features.some((f: string) => f.toLowerCase().includes('спорт') || f.toLowerCase().includes('met'))) {
              features = [
                features[0] || 'Всё из тарифа Базовый',
                'Калькулятор спорта и падения сахара (шкала MET 1.0)',
                ...features.slice(1)
              ];
            }

            // Ensure Live Voice Assistant and Voice Diary are in paid plans on initial migration
            if (['pro', 'vip_1m', 'vip', 'vip_lifetime'].includes(defPlan.id)) {
              if (!hasLiveVoiceAnywhere && !features.some((f: string) => f.toLowerCase().includes('живой голос'))) {
                features = [...features, 'Живой голос (ИИ-ассистент)'];
              }
              if (!hasVoiceDiaryAnywhere && !features.some((f: string) => f.toLowerCase().includes('голосовой дневник'))) {
                features = [...features, 'Голосовой дневник (голосовой ввод записей)'];
              }
            }

            let price = typeof custom.price === 'number' ? custom.price : defPlan.price;
            let period = custom.period || defPlan.period;
            let subtitle = custom.subtitle || defPlan.subtitle;
            let badge = custom.badge !== undefined ? custom.badge : defPlan.badge;

            // Enforce vip_1m plan specifications: 1 ruble, 1-month duration with PRO rollover at 290 rubles, strictly one-time per user
            if (defPlan.id === 'vip_1m') {
              price = 1;
              period = custom.period || '1 ₽ / 1-й месяц';
              subtitle = custom.subtitle || '1-й месяц за 1 ₽, затем автоподписка на PRO за 290 ₽/мес';
              badge = custom.badge !== undefined ? custom.badge : '1 МЕСЯЦ ЗА 1 ₽';
            }

            merged.push({
              ...defPlan,
              ...custom,
              name: custom.name || defPlan.name,
              price,
              period,
              subtitle,
              badge,
              features,
              isActive: custom.isActive !== undefined ? custom.isActive : true
            });
            savedMap.delete(defPlan.id);
          } else {
            merged.push({ ...defPlan, isActive: true });
          }
        });

        // Keep any additional custom plans added by the administrator
        savedMap.forEach((extraPlan) => {
          merged.push(extraPlan);
        });

        // Cache updated config in current storage key
        try {
          localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }

        return merged;
      }
    }
  } catch (e) {
    console.error('Failed to parse subscription plans config from localStorage', e);
  }
  return DEFAULT_PLANS_CONFIG;
};

export const savePlansConfig = (plans: PlanConfig[], updatedAt?: string): void => {
  try {
    localStorage.setItem(PLANS_STORAGE_KEY, JSON.stringify(plans));
    const stamp = updatedAt || new Date().toISOString();
    localStorage.setItem(PLANS_LAST_UPDATED_KEY, stamp);
  } catch (e) {
    console.error('Failed to save subscription plans config to localStorage', e);
  }
};

const sanitizeCryptoWalletAddress = (addr?: string): string => {
  if (!addr || typeof addr !== 'string') return '';
  const trimmed = addr.trim();
  if (
    trimmed.startsWith('TXk8rQSA') ||
    trimmed.startsWith('UQCD39VS') ||
    trimmed.startsWith('bc1qxy2k')
  ) {
    return '';
  }
  return trimmed;
};

export const loadCryptoRequisites = (): CryptoRequisites => {
  try {
    const saved = localStorage.getItem(CRYPTO_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && parsed.wallets) {
        return {
          ...DEFAULT_CRYPTO_REQUISITES,
          ...parsed,
          isEnabled: typeof parsed.isEnabled === 'boolean' ? parsed.isEnabled : DEFAULT_CRYPTO_REQUISITES.isEnabled,
          wallets: {
            BTC: {
              ...DEFAULT_CRYPTO_REQUISITES.wallets.BTC,
              ...(parsed.wallets.BTC || {}),
              address: sanitizeCryptoWalletAddress(parsed.wallets.BTC?.address),
              isEnabled: typeof parsed.wallets.BTC?.isEnabled === 'boolean' ? parsed.wallets.BTC.isEnabled : DEFAULT_CRYPTO_REQUISITES.wallets.BTC.isEnabled,
            },
            USDT: {
              ...DEFAULT_CRYPTO_REQUISITES.wallets.USDT,
              ...(parsed.wallets.USDT || {}),
              address: sanitizeCryptoWalletAddress(parsed.wallets.USDT?.address),
              isEnabled: typeof parsed.wallets.USDT?.isEnabled === 'boolean' ? parsed.wallets.USDT.isEnabled : DEFAULT_CRYPTO_REQUISITES.wallets.USDT.isEnabled,
            },
            TON: {
              ...DEFAULT_CRYPTO_REQUISITES.wallets.TON,
              ...(parsed.wallets.TON || {}),
              address: sanitizeCryptoWalletAddress(parsed.wallets.TON?.address),
              isEnabled: typeof parsed.wallets.TON?.isEnabled === 'boolean' ? parsed.wallets.TON.isEnabled : DEFAULT_CRYPTO_REQUISITES.wallets.TON.isEnabled,
            },
          },
        };
      }
    }
  } catch (e) {
    console.error('Failed to parse Crypto requisites from localStorage', e);
  }
  return DEFAULT_CRYPTO_REQUISITES;
};

export const saveCryptoRequisites = (crypto: CryptoRequisites): void => {
  try {
    const cleanCrypto: CryptoRequisites = {
      ...crypto,
      wallets: {
        BTC: {
          ...DEFAULT_CRYPTO_REQUISITES.wallets.BTC,
          ...(crypto.wallets?.BTC || {}),
          address: sanitizeCryptoWalletAddress(crypto.wallets?.BTC?.address),
        },
        USDT: {
          ...DEFAULT_CRYPTO_REQUISITES.wallets.USDT,
          ...(crypto.wallets?.USDT || {}),
          address: sanitizeCryptoWalletAddress(crypto.wallets?.USDT?.address),
        },
        TON: {
          ...DEFAULT_CRYPTO_REQUISITES.wallets.TON,
          ...(crypto.wallets?.TON || {}),
          address: sanitizeCryptoWalletAddress(crypto.wallets?.TON?.address),
        },
      },
    };
    localStorage.setItem(CRYPTO_STORAGE_KEY, JSON.stringify(cleanCrypto));
    const savedSbp = localStorage.getItem(SBP_STORAGE_KEY);
    if (savedSbp) {
      const parsedSbp = JSON.parse(savedSbp);
      if (parsedSbp && typeof parsedSbp === 'object') {
        localStorage.setItem(SBP_STORAGE_KEY, JSON.stringify({ ...parsedSbp, crypto: cleanCrypto }));
      }
    }
  } catch (e) {
    console.error('Failed to save Crypto requisites to localStorage', e);
  }
};

export const formatCryptoAmount = (priceRub: number, currency: CryptoCurrency, rateRub: number): string => {
  if (!priceRub || priceRub <= 0) return '0';
  const safeRate = rateRub && rateRub > 0 ? rateRub : (currency === 'BTC' ? 8500000 : currency === 'TON' ? 500 : 96);
  const raw = priceRub / safeRate;
  if (currency === 'BTC') {
    return raw.toFixed(6);
  }
  if (currency === 'TON') {
    return raw.toFixed(2);
  }
  return raw.toFixed(2);
};

export const loadSbpRequisites = (): SbpRequisites => {
  const crypto = loadCryptoRequisites();
  try {
    const saved = localStorage.getItem(SBP_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && parsed.phoneNumber) {
        return {
          ...DEFAULT_SBP_REQUISITES,
          ...parsed,
          isEnabled: typeof parsed.isEnabled === 'boolean' ? parsed.isEnabled : DEFAULT_SBP_REQUISITES.isEnabled,
          crypto: {
            ...(parsed.crypto || {}),
            ...crypto,
            isEnabled: typeof crypto.isEnabled === 'boolean'
              ? crypto.isEnabled
              : (typeof parsed.crypto?.isEnabled === 'boolean' ? parsed.crypto.isEnabled : DEFAULT_CRYPTO_REQUISITES.isEnabled),
            wallets: {
              BTC: {
                ...(parsed.crypto?.wallets?.BTC || {}),
                ...crypto.wallets.BTC,
                address: sanitizeCryptoWalletAddress(crypto.wallets.BTC?.address || parsed.crypto?.wallets?.BTC?.address),
              },
              USDT: {
                ...(parsed.crypto?.wallets?.USDT || {}),
                ...crypto.wallets.USDT,
                address: sanitizeCryptoWalletAddress(crypto.wallets.USDT?.address || parsed.crypto?.wallets?.USDT?.address),
              },
              TON: {
                ...(parsed.crypto?.wallets?.TON || {}),
                ...crypto.wallets.TON,
                address: sanitizeCryptoWalletAddress(crypto.wallets.TON?.address || parsed.crypto?.wallets?.TON?.address),
              },
            }
          },
        };
      }
    }
  } catch (e) {
    console.error('Failed to parse SBP requisites from localStorage', e);
  }
  return { ...DEFAULT_SBP_REQUISITES, crypto };
};

export const saveSbpRequisites = (sbp: SbpRequisites): void => {
  try {
    localStorage.setItem(SBP_STORAGE_KEY, JSON.stringify(sbp));
    if (sbp.crypto) {
      saveCryptoRequisites(sbp.crypto);
    }
  } catch (e) {
    console.error('Failed to save SBP requisites to localStorage', e);
  }
};

export const calculatePlanExpiry = (
  plan: UserSubscription['plan'],
  activatedAtStr?: string
): { activatedAt: string; expiresAt: string; isLifetime: boolean; durationDays: number } => {
  const activationDate = activatedAtStr ? new Date(activatedAtStr) : new Date();
  const validActivationDate = isNaN(activationDate.getTime()) ? new Date() : activationDate;
  const activatedAt = validActivationDate.toISOString();

  if (plan === 'vip_lifetime') {
    // VIP Навсегда: работает всегда, бессрочно
    const farFuture = new Date(validActivationDate);
    farFuture.setFullYear(farFuture.getFullYear() + 100);
    return {
      activatedAt,
      expiresAt: farFuture.toISOString(),
      isLifetime: true,
      durationDays: 36500,
    };
  }

  if (plan === 'vip') {
    // VIP Годовой: ровно 1 год (365 дней) с момента активации
    const expiry = new Date(validActivationDate.getTime() + 365 * 86400000);
    return {
      activatedAt,
      expiresAt: expiry.toISOString(),
      isLifetime: false,
      durationDays: 365,
    };
  }

  if (plan === 'pro') {
    // PRO Премиум: ровно 1 месяц (30 дней) с момента активации
    const expiry = new Date(validActivationDate.getTime() + 30 * 86400000);
    return {
      activatedAt,
      expiresAt: expiry.toISOString(),
      isLifetime: false,
      durationDays: 30,
    };
  }

  if (plan === 'vip_1m' || plan === 'vip_2w') {
    // VIP Тест-драйв: 1 месяц (30 дней) с момента активации
    const expiry = new Date(validActivationDate.getTime() + 30 * 86400000);
    return {
      activatedAt,
      expiresAt: expiry.toISOString(),
      isLifetime: false,
      durationDays: 30,
    };
  }

  // Тариф Free
  return {
    activatedAt,
    expiresAt: validActivationDate.toISOString(),
    isLifetime: false,
    durationDays: 0,
  };
};

export const getSubscriptionRemainingText = (subscription?: UserSubscription, lang: string = 'ru'): {
  isActive: boolean;
  isLifetime: boolean;
  remainingText: string;
  badgeText: string;
  daysRemaining: number;
  hoursRemaining: number;
  minutesRemaining: number;
  isExpired: boolean;
  ruleText: string;
} => {
  const isEn = lang === 'en';
  if (!subscription || subscription.plan === 'free' || subscription.status === 'expired') {
    return {
      isActive: false,
      isLifetime: false,
      remainingText: isEn ? 'Basic Plan (Free)' : 'Тариф Базовый (Free)',
      badgeText: 'FREE',
      daysRemaining: 0,
      hoursRemaining: 0,
      minutesRemaining: 0,
      isExpired: true,
      ruleText: isEn ? 'Free plan with core logging features' : 'Бесплатный тариф с базовыми функциями',
    };
  }

  if (subscription.plan === 'vip_lifetime') {
    return {
      isActive: true,
      isLifetime: true,
      remainingText: isEn ? 'Perpetual • Always Active' : 'Бессрочно • Работает всегда',
      badgeText: isEn ? 'LIFETIME' : 'НАВСЕГДА',
      daysRemaining: 99999,
      hoursRemaining: 99999,
      minutesRemaining: 99999,
      isExpired: false,
      ruleText: isEn 
        ? 'VIP Lifetime: perpetual unlimited access without renewals, never reverts to Free' 
        : 'VIP Навсегда: пожизненный безлимит без продлений, никогда не переключается на Free',
    };
  }

  const expTime = new Date(subscription.expiresAt).getTime();
  const now = Date.now();
  const diffMs = expTime - now;

  if (isNaN(expTime) || diffMs <= 0) {
    return {
      isActive: false,
      isLifetime: false,
      remainingText: isEn ? 'Subscription expired (reverted to Free)' : 'Срок действия истек (переключен на Free)',
      badgeText: isEn ? 'EXPIRED' : 'ИСТЕК',
      daysRemaining: 0,
      hoursRemaining: 0,
      minutesRemaining: 0,
      isExpired: true,
      ruleText: isEn ? 'Subscription expired, access reverted to Basic (Free)' : 'Срок действия тарифа завершен, доступ переведен на Базовый (Free)',
    };
  }

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  let remainingText = '';
  if (days > 0) {
    remainingText = isEn ? `${days} d. ${hours} h.` : `${days} дн. ${hours} ч.`;
  } else if (hours > 0) {
    remainingText = isEn ? `${hours} h. ${minutes} min.` : `${hours} ч. ${minutes} мин.`;
  } else {
    remainingText = isEn ? `${Math.max(1, minutes)} min.` : `${Math.max(1, minutes)} мин.`;
  }

  const isVipYear = subscription.plan === 'vip';
  const isPro = subscription.plan === 'pro';

  const ruleText = isEn
    ? (isVipYear
        ? 'VIP Annual is active for exactly 1 year from activation. Reverts to Free afterwards.'
        : isPro
        ? 'PRO is active for exactly 1 month from activation. Reverts to Free afterwards.'
        : 'PRO 1 Month for 1 ₽ is active for 30 days from payment. Reverts to Free afterwards.')
    : (isVipYear
        ? 'VIP Годовой действует ровно 1 год со времени активации. После истечения года автоматически переключается на Free.'
        : isPro
        ? 'PRO действует ровно 1 месяц со времени активации. После истечения месяца автоматически переключается на Free.'
        : 'PRO 1 месяц за 1 ₽ действует ровно 1 месяц (30 дней) со времени оплаты (доступен только 1 раз для каждого пользователя). После завершения автоматически переключается на Free, повторная активация невозможна.');

  return {
    isActive: true,
    isLifetime: false,
    remainingText: isEn ? `Remaining: ${remainingText}` : `Осталось: ${remainingText}`,
    badgeText: days > 0 ? (isEn ? `${days} DAYS` : `${days} ДН.`) : (isEn ? `${hours} HRS` : `${hours} Ч.`),
    daysRemaining: days,
    hoursRemaining: hours,
    minutesRemaining: minutes,
    isExpired: false,
    ruleText,
  };
};

export const getSubscriptionStatusDetails = getSubscriptionRemainingText;

export const VIP_TRIAL_HISTORY_KEY = 'diaba_vip_trial_used_flag_v1';

export const isVipTrialAlreadyUsed = (subscription?: UserSubscription): boolean => {
  if (subscription?.hasUsedVipTrial) return true;
  if (subscription?.plan === 'vip_1m' || subscription?.plan === 'vip_2w') return true;
  try {
    const flag = localStorage.getItem(VIP_TRIAL_HISTORY_KEY);
    if (flag === 'true' || flag === '1') return true;
  } catch (e) {
    // ignore
  }
  return false;
};

export const markVipTrialAsUsed = (subscription?: UserSubscription): void => {
  try {
    localStorage.setItem(VIP_TRIAL_HISTORY_KEY, 'true');
  } catch (e) {
    // ignore
  }
  if (subscription) {
    subscription.hasUsedVipTrial = true;
    if (!subscription.vipTrialActivatedAt) {
      subscription.vipTrialActivatedAt = new Date().toISOString();
    }
  }
};

export const isSubscriptionActive = (subscription?: UserSubscription): boolean => {
  if (!subscription) return false;
  if (subscription.plan === 'vip_lifetime') return true;
  if (subscription.status !== 'active') return false;
  if (subscription.plan === 'free') return false;

  if (subscription.expiresAt) {
    const expTime = new Date(subscription.expiresAt).getTime();
    if (!isNaN(expTime) && expTime <= Date.now()) {
      return false;
    }
  }
  return true;
};

export const USER_ACTIONS_COUNT_KEY = 'diaba_user_actions_count';

export const getUserActionsCount = (): number => {
  try {
    const raw = localStorage.getItem(USER_ACTIONS_COUNT_KEY);
    return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
  } catch {
    return 0;
  }
};

export const incrementUserActionsCount = (actionName?: string): number => {
  try {
    const current = getUserActionsCount() + 1;
    localStorage.setItem(USER_ACTIONS_COUNT_KEY, String(current));
    if (typeof fetch !== 'undefined') {
      const uId = getWebUserId();
      fetch('/api/users/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: uId, actionType: actionName || 'user_action' }),
      }).catch(() => null);
    }
    return current;
  } catch {
    return 1;
  }
};

export const getWebUserId = (): string => {
  try {
    // 1. Check primary stable key
    let id = localStorage.getItem('diaba_web_user_id');
    // 2. Check secondary key if primary is missing
    if (!id || id === 'web-user' || id === 'default-user' || id === 'web-unknown') {
      id = localStorage.getItem('diaba_device_uid');
    }
    // 3. Check chat user id if stored
    if (!id || id === 'web-user' || id === 'default-user' || id === 'web-unknown') {
      id = localStorage.getItem('diaba_chat_stable_uid');
    }
    // 4. Generate clean persistent UUID if none exists
    if (!id || id === 'web-user' || id === 'default-user' || id === 'web-unknown') {
      id = `web-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`;
      localStorage.setItem('diaba_web_user_id', id);
      localStorage.setItem('diaba_device_uid', id);
    } else {
      // Ensure sync across storage keys
      localStorage.setItem('diaba_web_user_id', id);
      localStorage.setItem('diaba_device_uid', id);
    }
    return id;
  } catch {
    if (typeof window !== 'undefined' && (window as any).__diabaFallbackWebUserId) {
      return (window as any).__diabaFallbackWebUserId;
    }
    const fallbackId = `web-prv-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 8)}`;
    if (typeof window !== 'undefined') {
      (window as any).__diabaFallbackWebUserId = fallbackId;
    }
    return fallbackId;
  }
};

export const APP_FIRST_LAUNCH_KEY = 'diaba_app_first_launch_at';
export const APP_INSTALLED_AT_KEY = 'diaba_app_installed_at';

export const getAppFirstLaunchDate = (): string => {
  try {
    const candidates: string[] = [];
    const val = localStorage.getItem(APP_FIRST_LAUNCH_KEY);
    if (val && !isNaN(new Date(val).getTime())) candidates.push(val);

    const instVal = localStorage.getItem(APP_INSTALLED_AT_KEY);
    if (instVal && !isNaN(new Date(instVal).getTime())) candidates.push(instVal);

    // Check existing subscription in localStorage
    const savedSub = localStorage.getItem(SUB_STORAGE_KEY);
    if (savedSub) {
      try {
        const parsed = JSON.parse(savedSub);
        if (parsed.installedAt && !isNaN(new Date(parsed.installedAt).getTime())) candidates.push(parsed.installedAt);
        if (parsed.firstSeenIso && !isNaN(new Date(parsed.firstSeenIso).getTime())) candidates.push(parsed.firstSeenIso);
        if (parsed.activatedAt && !isNaN(new Date(parsed.activatedAt).getTime())) candidates.push(parsed.activatedAt);
      } catch {}
    }

    // Check earliest entry in local diary stores
    const diaryKeys = ['dia_glucose_readings_v2', 'dia_food_logs_v2', 'dia_insulin_logs_v2'];
    for (const key of diaryKeys) {
      const raw = localStorage.getItem(key);
      if (raw) {
        try {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) {
            for (const item of list) {
              const ts = item?.timestamp || item?.createdAt || item?.date;
              if (ts && !isNaN(new Date(ts).getTime())) {
                candidates.push(new Date(ts).toISOString());
              }
            }
          }
        } catch {}
      }
    }

    // Check settings timestamp
    const settingsTs = localStorage.getItem('diaba_settings_last_saved_timestamp');
    if (settingsTs && !isNaN(Number(settingsTs))) {
      candidates.push(new Date(Number(settingsTs)).toISOString());
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
      const earliest = candidates[0];
      if (!val || new Date(earliest).getTime() < new Date(val).getTime()) {
        localStorage.setItem(APP_FIRST_LAUNCH_KEY, earliest);
      }
      return earliest;
    }

    const fresh = new Date().toISOString();
    localStorage.setItem(APP_FIRST_LAUNCH_KEY, fresh);
    return fresh;
  } catch {
    return new Date().toISOString();
  }
};

export const getAppInstalledDate = (): string | undefined => {
  try {
    const val = localStorage.getItem(APP_INSTALLED_AT_KEY);
    if (val && !isNaN(new Date(val).getTime())) return val;
    const isStandalone = typeof window !== 'undefined' && (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://') ||
      window.location.search.includes('source=pwa') ||
      window.location.search.includes('installed=true')
    );
    if (isStandalone) {
      const fallback = getAppFirstLaunchDate();
      localStorage.setItem(APP_INSTALLED_AT_KEY, fallback);
      return fallback;
    }
    return undefined;
  } catch {
    return undefined;
  }
};

export const recordAppInstallationLocally = (isoTimestamp?: string): string => {
  try {
    const current = localStorage.getItem(APP_INSTALLED_AT_KEY);
    if (current && !isNaN(new Date(current).getTime())) return current;
    const val = isoTimestamp || getAppFirstLaunchDate();
    localStorage.setItem(APP_INSTALLED_AT_KEY, val);
    return val;
  } catch {
    return isoTimestamp || new Date().toISOString();
  }
};

export const loadUserSubscription = (): UserSubscription => {
  let hasUsedTrialLocally = false;
  try {
    hasUsedTrialLocally = localStorage.getItem(VIP_TRIAL_HISTORY_KEY) === 'true';
  } catch (e) {
    // ignore
  }

  const currentWebId = getWebUserId();
  const firstLaunch = getAppFirstLaunchDate();
  const installDate = getAppInstalledDate();

  try {
    const saved = localStorage.getItem(SUB_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && parsed.plan) {
        if (!parsed.userId || parsed.userId === 'web-user') {
          parsed.userId = currentWebId;
        }
        if (hasUsedTrialLocally) {
          parsed.hasUsedVipTrial = true;
        }
        if (installDate && !parsed.installedAt) {
          parsed.installedAt = installDate;
        }
        if (firstLaunch && !parsed.firstSeenIso) {
          parsed.firstSeenIso = firstLaunch;
        }
        if (!parsed.activatedAt) {
          parsed.activatedAt = installDate || firstLaunch;
        }
        if (parsed.plan === 'vip_1m' || parsed.plan === 'vip_2w') {
          parsed.hasUsedVipTrial = true;
          markVipTrialAsUsed(parsed);
        }
        if (parsed.plan !== 'free' && parsed.plan !== 'vip_lifetime') {
          if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
            if (parsed.plan === 'vip_1m' || parsed.plan === 'vip_2w') {
              parsed.hasUsedVipTrial = true;
              markVipTrialAsUsed(parsed);
            }
            parsed.plan = 'free';
            parsed.status = 'expired';
          } else if (parsed.status === 'expired' || parsed.status === 'cancelled') {
            parsed.plan = 'free';
          }
        }
        return parsed;
      }
    }
  } catch (e) {
    console.error('Failed to parse user subscription from localStorage', e);
  }
  return {
    userId: currentWebId,
    username: '',
    firstName: 'Пользователь',
    plan: 'free',
    status: 'active',
    activatedAt: installDate || firstLaunch,
    installedAt: installDate,
    firstSeenIso: firstLaunch,
    appStartedAt: firstLaunch,
    expiresAt: new Date().toISOString(),
    paymentMethod: 'free',
    hasUsedVipTrial: hasUsedTrialLocally,
  };
};

export const saveUserSubscription = (sub: UserSubscription): void => {
  try {
    if (sub.plan === 'vip_1m' || sub.plan === 'vip_2w' || sub.hasUsedVipTrial) {
      sub.hasUsedVipTrial = true;
      markVipTrialAsUsed(sub);
    }
    localStorage.setItem(SUB_STORAGE_KEY, JSON.stringify(sub));
  } catch (e) {
    console.error('Failed to save user subscription to localStorage', e);
  }
};

/**
 * Checks if a feature matching any of `keywords` or capability key is included in the user's current tariff plan in `plansConfig`.
 */
export const isFeatureEnabledInUserPlan = (
  subscription: UserSubscription | undefined,
  plansConfigOrCapability: PlanConfig[] | CapabilityKey | string[] | undefined,
  keywordsOrCapabilityOrPlans?: string[] | CapabilityKey | PlanConfig[],
  userEmail?: string
): boolean => {
  // Admin bypass if userEmail or subscription belongs to an authorized admin
  if (userEmail && checkIsAdminUser(userEmail, subscription?.username)) {
    return true;
  }

  // Lifetime VIP bypass
  if (subscription?.plan === 'vip_lifetime') {
    return true;
  }

  // Normalize argument order so both (subscription, plansConfig, capability) and (subscription, capability, plansConfig) work safely
  let plansConfig: PlanConfig[] | undefined;
  let keywordsOrCapability: string[] | CapabilityKey;

  if (typeof plansConfigOrCapability === 'string') {
    keywordsOrCapability = plansConfigOrCapability as CapabilityKey;
    plansConfig = Array.isArray(keywordsOrCapabilityOrPlans)
      ? (keywordsOrCapabilityOrPlans as PlanConfig[])
      : undefined;
  } else if (
    Array.isArray(plansConfigOrCapability) &&
    plansConfigOrCapability.length > 0 &&
    typeof plansConfigOrCapability[0] === 'string'
  ) {
    keywordsOrCapability = plansConfigOrCapability as string[];
    plansConfig = Array.isArray(keywordsOrCapabilityOrPlans)
      ? (keywordsOrCapabilityOrPlans as PlanConfig[])
      : undefined;
  } else {
    plansConfig = Array.isArray(plansConfigOrCapability)
      ? (plansConfigOrCapability as PlanConfig[])
      : undefined;
    keywordsOrCapability = (keywordsOrCapabilityOrPlans as string[] | CapabilityKey) || [];
  }

  const activePlans =
    Array.isArray(plansConfig) && plansConfig.length > 0 ? plansConfig : DEFAULT_PLANS_CONFIG;

  // If single CapabilityKey passed
  if (typeof keywordsOrCapability === 'string' && getCapabilityById(keywordsOrCapability)) {
    return hasFeatureAccess(keywordsOrCapability as CapabilityKey, subscription, activePlans);
  }

  const keywords = Array.isArray(keywordsOrCapability) ? keywordsOrCapability : [keywordsOrCapability];

  // Check if any keyword matches a known CapabilityKey
  for (const kw of keywords) {
    if (typeof kw === 'string' && getCapabilityById(kw)) {
      if (hasFeatureAccess(kw as CapabilityKey, subscription, activePlans)) {
        return true;
      }
    }
  }

  // Determine effective user plan ID
  const isSubActive = isSubscriptionActive(subscription);
  const effectivePlanId = isSubActive && subscription?.plan ? subscription.plan : 'free';

  const userPlan = activePlans.find((p) => p.id === effectivePlanId) || activePlans.find((p) => p.id === 'free');
  if (!userPlan || userPlan.isActive === false) return false;

  // Collect all features for this plan, taking into account inheritance if any
  const { featureStrings } = resolvePlanCapabilities(effectivePlanId, activePlans);

  // Check if any feature string matches any keyword (case-insensitive)
  return featureStrings.some((feature) => {
    const featureLower = feature.toLowerCase();
    return keywords.some((kw) => typeof kw === 'string' && featureLower.includes(kw.toLowerCase()));
  });
};

const SUPPORT_STORAGE_KEY = 'diaba_support_messages_v2';
const SUPPORT_DELETED_IDS_KEY = 'diaba_support_deleted_ids_v1';

// Срок хранения сообщений чата поддержки (от пользователей и от саппорта): 1 месяц (30 дней)
export const SUPPORT_MESSAGE_RETENTION_DAYS = 30;
export const SUPPORT_MESSAGE_RETENTION_MS = SUPPORT_MESSAGE_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export const isDemoSupportMessage = (m: SupportMessage | any): boolean => {
  if (!m) return true;
  if (['sup-demo-1', 'sup-demo-2', 'sup-demo-3'].includes(m.id)) return true;
  if (['tg-892104', 'tg-771209', 'web-user-demo'].includes(m.userId)) return true;
  if (['alex_diabet', 'elena_t1d', 'dmitry_v'].includes(m.username)) return true;
  if (['alex@diabet.ru', 'elena@t1d.org', 'dmitry@mail.ru'].includes(m.userEmail)) return true;
  if (['Алексей М.', 'Елена К.', 'Дмитрий В.'].includes(m.username)) return true;
  return false;
};

const loadLocalDeletedSupportIds = (): Set<string> => {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(SUPPORT_DELETED_IDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((id) => typeof id === 'string' && id));
      }
    }
  } catch {}
  return new Set();
};

const saveLocalDeletedSupportIds = (ids: Set<string>): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SUPPORT_DELETED_IDS_KEY, JSON.stringify(Array.from(ids).slice(-2000)));
  } catch {}
};

export const markSupportIdsDeletedLocally = (ids: string[]): void => {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const set = loadLocalDeletedSupportIds();
  ids.forEach((id) => {
    if (id && typeof id === 'string') set.add(id);
  });
  saveLocalDeletedSupportIds(set);
};

/**
 * Проверяет, что сообщение (от пользователя или от саппорта) не старше 1 месяца (30 дней).
 * Сообщения старше 30 дней автоматически отфильтровываются и удаляются.
 */
export const isSupportMessageWithinRetention = (
  m: SupportMessage | any,
  referenceNowMs: number = Date.now()
): boolean => {
  if (!m || !m.id || !m.text || isDemoSupportMessage(m)) return false;
  const t = new Date(m.timestamp).getTime();
  if (isNaN(t) || t <= 0) return false;

  // Если задано clientSavedAt (локальное время сохранения), проверяем 30 дней по нему
  if (typeof m.clientSavedAt === 'number' && m.clientSavedAt > 0 && referenceNowMs >= m.clientSavedAt) {
    if (referenceNowMs - m.clientSavedAt > SUPPORT_MESSAGE_RETENTION_MS) {
      return false;
    }
  }

  // Проверяем возраст сообщения по его timestamp (если часы клиента не отстают от timestamp)
  if (referenceNowMs >= t) {
    if (referenceNowMs - t > SUPPORT_MESSAGE_RETENTION_MS) {
      return false;
    }
  }

  return true;
};

/**
 * Возвращает количество оставшихся дней хранения сообщения (от 1 до 30 дн.)
 */
export const getSupportMessageRemainingDays = (
  m: SupportMessage | any,
  referenceNowMs: number = Date.now()
): number => {
  if (!m) return 0;
  const t = new Date(m.timestamp).getTime();
  const baseTime =
    typeof m.clientSavedAt === 'number' && m.clientSavedAt > 0 && referenceNowMs >= m.clientSavedAt
      ? m.clientSavedAt
      : !isNaN(t) && referenceNowMs >= t
      ? t
      : referenceNowMs;
  const elapsedMs = Math.max(0, referenceNowMs - baseTime);
  const remainingMs = Math.max(0, SUPPORT_MESSAGE_RETENTION_MS - elapsedMs);
  return Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
};

const normalizeSupportMessageRetentionFields = (m: SupportMessage, nowMs: number = Date.now()): SupportMessage => {
  const t = new Date(m.timestamp).getTime();
  const validTimestamp = !isNaN(t) && t > 0 ? m.timestamp : new Date(nowMs).toISOString();
  const baseSavedAt =
    typeof m.clientSavedAt === 'number' && m.clientSavedAt > 0
      ? m.clientSavedAt
      : !isNaN(t) && t > 0 && nowMs >= t
      ? t
      : nowMs;
  const expiresAt = m.expiresAt || new Date(baseSavedAt + SUPPORT_MESSAGE_RETENTION_MS).toISOString();
  return {
    ...m,
    timestamp: validTimestamp,
    clientSavedAt: baseSavedAt,
    expiresAt,
  };
};

const DEFAULT_SUPPORT_MESSAGES: SupportMessage[] = [];

export const loadSupportMessages = (): SupportMessage[] => {
  if (typeof window === 'undefined') return DEFAULT_SUPPORT_MESSAGES;
  const nowMs = Date.now();
  const deletedSet = loadLocalDeletedSupportIds();
  try {
    const saved = localStorage.getItem(SUPPORT_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const valid = parsed
          .filter((m: SupportMessage) => {
            if (!m || !m.id || deletedSet.has(m.id)) return false;
            return isSupportMessageWithinRetention(m, nowMs);
          })
          .map((m: SupportMessage) => normalizeSupportMessageRetentionFields(m, nowMs));
        localStorage.setItem(SUPPORT_STORAGE_KEY, JSON.stringify(valid));
        return valid;
      }
    }
  } catch (err) {
    console.warn('Could not load support messages:', err);
  }
  localStorage.setItem(SUPPORT_STORAGE_KEY, JSON.stringify(DEFAULT_SUPPORT_MESSAGES));
  return DEFAULT_SUPPORT_MESSAGES;
};

export const saveSupportMessages = (messages: SupportMessage[]): void => {
  if (typeof window === 'undefined') return;
  const nowMs = Date.now();
  const deletedSet = loadLocalDeletedSupportIds();
  try {
    const valid = messages
      .filter((m) => {
        if (!m || !m.id || deletedSet.has(m.id)) return false;
        return isSupportMessageWithinRetention(m, nowMs);
      })
      .map((m) => normalizeSupportMessageRetentionFields(m, nowMs));
    localStorage.setItem(SUPPORT_STORAGE_KEY, JSON.stringify(valid));
  } catch (err) {
    console.warn('Could not save support messages:', err);
  }
};

/**
 * Fetch support messages from server, prune expired (> 30 days) messages,
 * and bidirectionally sync any unsaved local messages to the server.
 */
export const fetchSupportMessagesFromServer = async (): Promise<SupportMessage[]> => {
  const nowMs = Date.now();
  try {
    const res = await fetchWithRetry(`/api/support/messages?clientNow=${nowMs}`);
    if (!res || !res.ok) return loadSupportMessages();
    const data = await res.json();
    if (data.success && Array.isArray(data.messages)) {
      if (typeof data.serverNow === 'number') {
        syncServerClockOffset(data.serverNow);
      }
      if (typeof data.clickableLinksEnabled === 'boolean') {
        syncChatClickableLinksFromServer(data.clickableLinksEnabled);
      }
      if (Array.isArray(data.deletedIds) && data.deletedIds.length > 0) {
        markSupportIdsDeletedLocally(data.deletedIds);
      }
      const deletedSet = loadLocalDeletedSupportIds();
      const local = loadSupportMessages();
      const serverIds = new Set<string>();

      // Merge unique messages by id (preserving read status & retention fields)
      const msgMap = new Map<string, SupportMessage>();
      local.forEach((m) => {
        if (m && m.id && !deletedSet.has(m.id) && isSupportMessageWithinRetention(m, nowMs)) {
          msgMap.set(m.id, normalizeSupportMessageRetentionFields(m, nowMs));
        }
      });

      data.messages.forEach((m: SupportMessage) => {
        if (m && m.id && !deletedSet.has(m.id) && isSupportMessageWithinRetention(m, nowMs)) {
          serverIds.add(m.id);
          const existing = msgMap.get(m.id);
          const mergedMsg: SupportMessage = normalizeSupportMessageRetentionFields(
            {
              ...(existing || {}),
              ...m,
              isRead: Boolean(m.isRead || existing?.isRead),
              clientSavedAt: existing?.clientSavedAt || m.clientSavedAt,
            },
            nowMs
          );
          msgMap.set(m.id, mergedMsg);
        }
      });

      const merged = Array.from(msgMap.values())
        .filter((m) => !deletedSet.has(m.id) && isSupportMessageWithinRetention(m, nowMs))
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      saveSupportMessages(merged);

      // If there are valid local messages (from user or support) not yet stored on server, sync them up
      const unsyncedLocal = merged.filter((m) => !serverIds.has(m.id) && !deletedSet.has(m.id));
      if (unsyncedLocal.length > 0) {
        fetchWithRetry('/api/support/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: unsyncedLocal, clientNow: nowMs }),
        }).catch(() => {});
      }

      return merged;
    }
  } catch {
    // quiet fallback to local messages
  }
  return loadSupportMessages();
};

/**
 * Send a user support message to server + save locally (stored for 1 month / 30 days)
 */
export const sendSupportMessageToServer = async (message: SupportMessage): Promise<SupportMessage[]> => {
  const nowMs = Date.now();
  const normalizedMsg = normalizeSupportMessageRetentionFields(message, nowMs);

  // Update locally first
  const current = loadSupportMessages();
  const existingIdx = current.findIndex((m) => m.id === normalizedMsg.id);
  let updated: SupportMessage[];
  if (existingIdx >= 0) {
    updated = [...current];
    updated[existingIdx] = normalizedMsg;
  } else {
    updated = [...current, normalizedMsg];
  }
  saveSupportMessages(updated);

  // Sync with server
  try {
    const res = await fetchWithRetry('/api/support/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: normalizedMsg, clientNow: nowMs }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.messages)) {
        saveSupportMessages(data.messages);
        return loadSupportMessages();
      }
    }
  } catch (err) {
    console.warn('Error sending support message to server:', err);
  }
  return loadSupportMessages();
};

/**
 * Send an admin reply to a user (stored for 1 month / 30 days)
 */
export const sendAdminSupportReply = async (
  userId: string,
  text: string,
  username?: string,
  userEmail?: string,
  webUserId?: string,
  pushUserId?: string
): Promise<SupportMessage[]> => {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + SUPPORT_MESSAGE_RETENTION_MS).toISOString();
  const replyMsg: SupportMessage = {
    id: `sup-${nowMs}-${Math.random().toString(36).substring(2, 7)}`,
    userId,
    username: username || 'Пользователь',
    userEmail: userEmail || '',
    webUserId,
    pushUserId,
    sender: 'admin',
    text: text.trim(),
    timestamp: nowIso,
    isRead: true,
    clientSavedAt: nowMs,
    expiresAt: expiresAtIso,
  };

  const current = loadSupportMessages();
  const updated = [...current, replyMsg].map((m) => {
    if ((m.userId === userId || (userEmail && m.userEmail === userEmail)) && m.sender === 'user') {
      return { ...m, isRead: true };
    }
    return m;
  });
  saveSupportMessages(updated);

  try {
    const res = await fetchWithRetry('/api/support/reply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: replyMsg.id,
        timestamp: replyMsg.timestamp,
        expiresAt: replyMsg.expiresAt,
        clientSavedAt: replyMsg.clientSavedAt,
        clientNow: nowMs,
        userId,
        text: replyMsg.text,
        username,
        userEmail,
        webUserId,
        pushUserId,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.messages)) {
        saveSupportMessages(data.messages);
        return loadSupportMessages();
      }
    }
  } catch (err) {
    console.warn('Error sending admin reply to server:', err);
  }
  return loadSupportMessages();
};

/**
 * Mark messages in a thread as read
 */
export const markSupportThreadAsRead = async (userId: string): Promise<void> => {
  const current = loadSupportMessages();
  const updated = current.map((m) => {
    if ((m.userId === userId || m.userEmail === userId) && m.sender === 'user') {
      return { ...m, isRead: true };
    }
    return m;
  });
  saveSupportMessages(updated);

  try {
    await fetchWithRetry('/api/support/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, clientNow: Date.now() }),
    });
  } catch (err) {
    console.warn('Error marking thread as read on server:', err);
  }
};

export const SUPPORT_BROADCAST_USER_ID = '__ALL_USERS__';

export interface SupportBroadcastStats {
  totalRegisteredUsers: number;
  pushSent: number;
  pushFailed: number;
  totalPushSubscribers: number;
  telegramSent: number;
  telegramTotal: number;
}

export interface SupportBroadcastResponse {
  success: boolean;
  message?: SupportMessage;
  messages: SupportMessage[];
  stats?: SupportBroadcastStats;
  error?: string;
}

/**
 * Send a mass broadcast message from Support to ALL users of the app
 * (Delivered to every user's Support Chat, Web Push subscribers, and Telegram bot users)
 */
export const sendAdminSupportBroadcast = async (params: {
  text: string;
  title?: string;
  adminEmail?: string;
  adminUsername?: string;
  isAdminAuthed?: boolean;
  sendPush?: boolean;
  sendTelegram?: boolean;
}): Promise<SupportBroadcastResponse> => {
  const nowMs = Date.now();
  const cleanText = params.text.trim();
  const cleanTitle = (params.title || '').trim();
  const generatedId = `sup-bcast-${nowMs}-${Math.random().toString(36).substring(2, 7)}`;

  if (!cleanText) {
    return {
      success: false,
      messages: loadSupportMessages(),
      error: 'Введите текст сообщения для рассылки',
    };
  }

  try {
    const res = await fetchWithRetry('/api/support/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: generatedId,
        title: cleanTitle || undefined,
        text: cleanText,
        adminEmail: params.adminEmail || '',
        adminUsername: params.adminUsername || '',
        isAdminAuthed: Boolean(params.isAdminAuthed),
        sendPush: params.sendPush !== false,
        sendTelegram: params.sendTelegram !== false,
        clientNow: nowMs,
      }),
    });

    const data = await res.json();
    if (res.ok && data?.success) {
      if (Array.isArray(data.messages)) {
        saveSupportMessages(data.messages);
      }
      return {
        success: true,
        message: data.message,
        messages: loadSupportMessages(),
        stats: data.stats,
      };
    }

    return {
      success: false,
      messages: loadSupportMessages(),
      error: data?.message || 'Не удалось выполнить рассылку',
    };
  } catch (err) {
    console.warn('Error sending admin support broadcast:', err);
    return {
      success: false,
      messages: loadSupportMessages(),
      error: 'Ошибка сети при отправке массовой рассылки',
    };
  }
};

/**
 * Delete a single support message (e.g., an individual broadcast announcement)
 */
export const deleteSupportMessageOnServer = async (messageId: string): Promise<SupportMessage[]> => {
  if (!messageId) return loadSupportMessages();
  markSupportIdsDeletedLocally([messageId]);

  const current = loadSupportMessages().filter((m) => m.id !== messageId);
  saveSupportMessages(current);

  try {
    const res = await fetchWithRetry('/api/support/delete-message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId, clientNow: Date.now() }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && Array.isArray(data.messages)) {
        saveSupportMessages(data.messages);
        return loadSupportMessages();
      }
    }
  } catch (err) {
    console.warn('Error deleting support message on server:', err);
  }
  return loadSupportMessages();
};

// ============================================================================
// PROMO CODES STORAGE & CLIENT / SERVER HELPERS (ГЕНЕРАТОР ПРОМОКОДОВ)
// ============================================================================

// Helper to normalize promo codes (handling Cyrillic homoglyphs, spaces, dashes, quotes)
export const normalizePromoCode = (raw: string): string => {
  if (!raw) return '';
  let str = String(raw)
    .trim()
    .replace(/^["'«»“„`]+|["'«»“„`]+$/g, '')
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '')
    .replace(/[\u2010-\u2015\u2212_]/g, '-')
    .toUpperCase();

  const cyrillicToLatin: Record<string, string> = {
    'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'К': 'K', 'М': 'M',
    'О': 'O', 'Р': 'P', 'Т': 'T', 'Х': 'X', 'У': 'Y', 'П': 'P', 'И': 'I', 'Д': 'D'
  };
  str = str.split('').map(c => cyrillicToLatin[c] || c).join('');
  return str;
};

export const promoCodesMatch = (codeA: string, codeB: string): boolean => {
  if (!codeA || !codeB) return false;
  const nA = normalizePromoCode(codeA);
  const nB = normalizePromoCode(codeB);
  if (nA === nB) return true;
  const sA = nA.replace(/[-\s_]/g, '');
  const sB = nB.replace(/[-\s_]/g, '');
  return (sA.length >= 2 && sA === sB) || nA.includes(nB) || nB.includes(nA);
};

export const DEFAULT_PROMO_CODES: PromoCode[] = [
  {
    id: 'promo-default-pro',
    code: 'PRO-2026',
    plan: 'pro',
    planName: 'PRO Премиум',
    durationDays: 30,
    createdAt: new Date().toISOString(),
    maxUses: 9999,
    usedCount: 0,
    usedBy: [],
    isActive: true,
    note: 'Стандартный промокод PRO'
  },
  {
    id: 'promo-default-vip',
    code: 'VIP-2026',
    plan: 'vip',
    planName: 'VIP Годовой',
    durationDays: 365,
    createdAt: new Date().toISOString(),
    maxUses: 9999,
    usedCount: 0,
    usedBy: [],
    isActive: true,
    note: 'Стандартный промокод VIP'
  },
  {
    id: 'promo-default-forever',
    code: 'VIP-FOREVER',
    plan: 'vip_lifetime',
    planName: 'VIP Навсегда',
    durationDays: 36500,
    createdAt: new Date().toISOString(),
    maxUses: 9999,
    usedCount: 0,
    usedBy: [],
    isActive: true,
    note: 'Пожизненный промокод VIP Навсегда'
  },
  {
    id: 'promo-default-diaba',
    code: 'DIABA',
    plan: 'vip',
    planName: 'VIP Годовой',
    durationDays: 365,
    createdAt: new Date().toISOString(),
    maxUses: 9999,
    usedCount: 0,
    usedBy: [],
    isActive: true,
    note: 'Промокод DIABA'
  }
];

const PROMOCODES_STORAGE_KEY = 'diaba_promocodes_v1';

export const loadPromoCodes = (): PromoCode[] => {
  if (typeof window === 'undefined') return DEFAULT_PROMO_CODES;
  try {
    const saved = localStorage.getItem(PROMOCODES_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not load promo codes from localStorage:', err);
  }
  savePromoCodes(DEFAULT_PROMO_CODES);
  return DEFAULT_PROMO_CODES;
};

export const savePromoCodes = (codes: PromoCode[]): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PROMOCODES_STORAGE_KEY, JSON.stringify(codes));
  } catch (err) {
    console.warn('Could not save promo codes to localStorage:', err);
  }
};

export const fetchPromoCodesFromServer = async (): Promise<PromoCode[]> => {
  const localCodes = loadPromoCodes();
  try {
    // 1. Try sync
    await fetchWithRetry('/api/admin/promocodes/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientCodes: localCodes })
    }).catch(() => null);

    const res = await fetchWithRetry('/api/admin/promocodes');
    if (res && res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.promocodes)) {
        // Merge server and local
        const merged = [...data.promocodes];
        localCodes.forEach(loc => {
          if (!merged.some(m => promoCodesMatch(m.code, loc.code))) {
            merged.push(loc);
          }
        });
        savePromoCodes(merged);
        return merged;
      }
    }
  } catch {
    // quiet fallback to local promo codes
  }
  return localCodes;
};

export const generatePromoCodeOnServer = async (params: {
  plan: 'pro' | 'vip' | 'vip_1m' | 'vip_2w' | 'vip_lifetime';
  durationDays?: number;
  maxUses?: number;
  note?: string;
  customCode?: string;
  count?: number;
}): Promise<{ success: boolean; promocodes: PromoCode[]; created?: PromoCode[]; message?: string }> => {
  try {
    const res = await fetchWithRetry('/api/admin/promocodes/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.promocodes)) {
        savePromoCodes(data.promocodes);
        return data;
      }
    }
  } catch (err) {
    console.warn('Server promo generation failed, creating locally:', err);
  }

  // Local fallback
  const current = loadPromoCodes();
  const targetPlan = params.plan || 'pro';
  const defaultDays = targetPlan === 'vip_lifetime' ? 36500 : targetPlan === 'vip' ? 365 : (targetPlan === 'vip_1m' || targetPlan === 'vip_2w') ? 30 : 30;
  const days = params.durationDays || defaultDays;
  const planNames: Record<string, string> = {
    'pro': 'PRO Премиум',
    'vip': 'VIP Годовой',
    'vip_1m': 'PRO за 1 ₽ (1 месяц)',
    'vip_2w': 'PRO за 1 ₽ (1 месяц)',
    'vip_lifetime': 'VIP Навсегда'
  };

  const codeStr = params.customCode?.trim().toUpperCase() || 
    `${targetPlan === 'vip_lifetime' ? 'FOREVER' : targetPlan === 'vip' ? 'VIP' : (targetPlan === 'vip_1m' || targetPlan === 'vip_2w') ? 'PRO1R' : 'PRO'}-${Math.floor(Math.random() * 8999 + 1000)}`;

  const newPromo: PromoCode = {
    id: `promo-${Date.now()}`,
    code: codeStr,
    plan: targetPlan,
    planName: planNames[targetPlan] || 'PRO Премиум',
    durationDays: days,
    createdAt: new Date().toISOString(),
    maxUses: params.maxUses || 1,
    usedCount: 0,
    usedBy: [],
    isActive: true,
    note: params.note || ''
  };

  const updated = [newPromo, ...current];
  savePromoCodes(updated);
  return { success: true, promocodes: updated, created: [newPromo], message: 'Промокод создан локально' };
};

export const deletePromoCodeOnServer = async (id: string, code?: string): Promise<PromoCode[]> => {
  const current = loadPromoCodes();
  const cleanCode = code ? normalizePromoCode(code) : undefined;
  const updated = current.filter(p => p.id !== id && (!cleanCode || !promoCodesMatch(p.code, cleanCode)));
  savePromoCodes(updated);

  try {
    const res = await fetchWithRetry('/api/admin/promocodes/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, code: cleanCode })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.promocodes)) {
        savePromoCodes(data.promocodes);
        return data.promocodes;
      }
    }
  } catch (err) {
    console.warn('Server delete promo failed:', err);
  }
  return updated;
};

export const clearPromoCodesOnServer = async (filter: 'exhausted' | 'inactive' | 'all'): Promise<PromoCode[]> => {
  const current = loadPromoCodes();
  let updated = current;
  if (filter === 'exhausted') {
    updated = current.filter(p => p.usedCount < p.maxUses);
  } else if (filter === 'inactive') {
    updated = current.filter(p => p.isActive);
  } else if (filter === 'all') {
    updated = [];
  }
  savePromoCodes(updated);

  try {
    const res = await fetchWithRetry('/api/admin/promocodes/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filter })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.promocodes)) {
        savePromoCodes(data.promocodes);
        return data.promocodes;
      }
    }
  } catch (err) {
    console.warn('Server clear promocodes failed:', err);
  }
  return updated;
};

export const togglePromoCodeOnServer = async (id: string, code?: string): Promise<PromoCode[]> => {
  const current = loadPromoCodes();
  const updated = current.map(p => {
    if (p.id === id || (code && promoCodesMatch(p.code, code))) {
      return { ...p, isActive: !p.isActive };
    }
    return p;
  });
  savePromoCodes(updated);

  try {
    const res = await fetchWithRetry('/api/admin/promocodes/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, code })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.promocodes)) {
        savePromoCodes(data.promocodes);
        return data.promocodes;
      }
    }
  } catch (err) {
    console.warn('Server toggle promo failed:', err);
  }
  return updated;
};

export const activatePromoCode = async (params: {
  userId: string;
  username?: string;
  firstName?: string;
  code: string;
}): Promise<{ success: boolean; subscription?: UserSubscription; message: string; promocode?: PromoCode }> => {
  const cleanCode = normalizePromoCode(params.code || '');
  if (!cleanCode) {
    return { success: false, message: 'Введите промокод для активации' };
  }

  const localCodes = loadPromoCodes();

  // 1. Try server activation with localCodes payload for automatic server hydration
  try {
    const res = await fetchWithRetry('/api/subscription/activate-promocode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: params.userId,
        username: params.username,
        firstName: params.firstName,
        code: cleanCode,
        clientCodes: localCodes
      })
    });

    const data = await res.json();
    if (res.ok && data.success && data.subscription) {
      if (Array.isArray(data.promocodes)) {
        savePromoCodes(data.promocodes);
      }
      return data;
    } else {
      // Keep track of the error message returned by the server (even if res.ok is false, e.g. status 400 or 404)
      if (data && data.message) {
        // If it's a critical business logic rejection (limit reached, deactivated, already used, expired)
        // we should return it immediately and NOT fall back to local matching
        const isCriticalError = data.message.includes('исчерпан') || 
                                data.message.includes('деактивирован') || 
                                data.message.includes('ранее') || 
                                data.message.includes('истек');
        if (isCriticalError) {
          return { success: false, message: data.message };
        }
      }
    }
  } catch (err) {
    console.warn('Server promo activation failed, trying local fallback:', err);
  }

  // 2. Client-side local fallback matching
  const codes = loadPromoCodes();
  let found = codes.find(c => promoCodesMatch(c.code, cleanCode));

  if (!found) {
    const isForever = cleanCode.includes('FOREVER') || cleanCode.includes('LIFETIME') || cleanCode.includes('НАВСЕГДА') || cleanCode.includes('ПОЖИЗН');
    const isVip = isForever || cleanCode.includes('VIP') || cleanCode.includes('YEAR') || cleanCode.includes('ГОД');
    const isTrial = cleanCode.includes('30') || cleanCode.includes('1M') || cleanCode.includes('14') || cleanCode.includes('2W') || cleanCode.includes('МЕСЯЦ') || cleanCode.includes('TRIAL') || cleanCode.includes('ПРОБН');
    const planType = isForever ? 'vip_lifetime' : (isVip && isTrial) ? 'vip_1m' : isVip ? 'vip' : 'pro';
    const planName = planType === 'vip_lifetime' ? 'VIP Навсегда' : planType === 'vip' ? 'VIP Годовой' : planType === 'vip_1m' ? 'PRO за 1 ₽' : 'PRO Премиум';
    const durationDays = planType === 'vip_lifetime' ? 36500 : planType === 'vip' ? 365 : planType === 'vip_1m' ? 30 : 30;

    found = {
      id: `promo-auto-${Date.now()}`,
      code: cleanCode,
      plan: planType,
      planName,
      durationDays,
      createdAt: new Date().toISOString(),
      maxUses: 9999,
      usedCount: 0,
      usedBy: [],
      isActive: true,
      note: 'Авто-промокод'
    };
    codes.unshift(found);
    savePromoCodes(codes);
  }

  if (!found.isActive) {
    return { success: false, message: `Промокод «${found.code}» деактивирован администратором.` };
  }

  if (found.plan === 'vip_1m' || found.plan === 'vip_2w') {
    const currentSub = loadUserSubscription();
    if (isVipTrialAlreadyUsed(currentSub)) {
      return {
        success: false,
        message: 'Тариф PRO на 1 месяц доступен только один раз для каждого пользователя и уже был использован ранее. Повторная активация невозможна.'
      };
    }
  }

  if (found.usedCount >= found.maxUses) {
    return { success: false, message: `Лимит активаций промокода «${found.code}» (${found.maxUses}) уже исчерпан.` };
  }

  found.usedCount += 1;
  if (!found.usedBy) found.usedBy = [];
  found.usedBy.push({
    userId: params.userId,
    username: params.username,
    firstName: params.firstName,
    activatedAt: new Date().toISOString()
  });
  savePromoCodes(codes);

  const expiryData = calculatePlanExpiry(found.plan);
  const days = found.durationDays || expiryData.durationDays;
  const expiresAt = found.durationDays ? new Date(Date.now() + found.durationDays * 86400000).toISOString() : expiryData.expiresAt;
  const newSub: UserSubscription = {
    userId: params.userId,
    username: params.username,
    firstName: params.firstName,
    plan: found.plan,
    status: 'active',
    activatedAt: new Date().toISOString(),
    expiresAt: expiresAt,
    paymentMethod: 'promocode',
    transactionId: found.code,
    hasUsedVipTrial: (found.plan === 'vip_1m' || found.plan === 'vip_2w') ? true : undefined,
    vipTrialActivatedAt: (found.plan === 'vip_1m' || found.plan === 'vip_2w') ? new Date().toISOString() : undefined,
  };

  if (found.plan === 'vip_1m' || found.plan === 'vip_2w') {
    markVipTrialAsUsed(newSub);
  }

  // Sync to server silently
  fetch('/api/subscription/manual-set', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: params.userId,
      username: params.username,
      firstName: params.firstName,
      plan: found.plan,
      durationDays: days
    })
  }).catch(() => null);

  const displayPlanName = found.planName || (found.plan === 'vip_lifetime' ? 'VIP Навсегда' : found.plan === 'vip' ? 'VIP Годовой' : (found.plan === 'vip_1m' || found.plan === 'vip_2w') ? 'PRO за 1 ₽' : 'PRO Премиум');
  return {
    success: true,
    subscription: newSub,
    promocode: found,
    message: found.plan === 'vip_lifetime'
      ? `🎉 Промокод активирован! Тариф ${displayPlanName} успешно подключен НАВСЕГДА (пожизненный безлимит)!`
      : `🎉 Промокод активирован! Тариф ${displayPlanName} включен на ${days} дн. (до ${new Date(expiresAt).toLocaleDateString('ru-RU')})`
  };
};

