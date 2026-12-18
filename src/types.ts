export type GlucoseUnit = 'mmol' | 'mgdl';

export type DiabetesType = 'type1' | 'type2' | 'prediabetes' | 'other' | 'unknown' | 'gestational' | 'lada' | 'mody';

export type InsulinType = 'bolus' | 'basal';

export type MealContext = 'fasting' | 'before_meal' | 'after_meal' | 'after_1h' | 'after_2h' | 'bedtime' | 'night' | 'random' | 'other';

export interface GlucoseReading {
  id: string;
  timestamp: string; // ISO string
  value: number; // in mmol/L by default
  unit?: GlucoseUnit;
  context?: MealContext;
  mealContext?: MealContext;
  note?: string;
  notes?: string;
  source?: 'manual' | 'ocr' | 'voice' | 'telegram';
}

export interface FoodItem {
  id?: string;
  name: string;
  carbsGrams?: number;
  carbs?: number;
  breadUnits?: number;
  xe?: number;
  calories?: number;
  weightGrams?: number;
  gi?: number;
  gl?: number;
  carbsPer100g?: number;
  caloriesPer100g?: number;
  proteinsPer100g?: number;
  fatsPer100g?: number;
  proteins?: number;
  fats?: number;
  isEstimated?: boolean;
  clinicalNote?: string;
}

export interface FoodLog {
  id: string;
  timestamp: string;
  foodName?: string;
  name?: string;
  notes?: string;
  dishComposition?: string;
  weightGrams?: number;
  carbsGrams?: number;
  breadUnits?: number; // ХЕ (Хлебные Единицы)
  calories?: number;
  totalCalories?: number;
  proteinGrams?: number;
  totalProteins?: number;
  fatGrams?: number;
  totalFats?: number;
  photoUrl?: string;
  calculatedInsulinDose?: number; // Suggested dose
  insulinDose?: number;
  insulinUnits?: number;
  insulinBrand?: string;
  insulinType?: InsulinType;
  basalBackgroundUnits?: number;
  basalBackgroundBrand?: string;
  linkedInsulinLogId?: string;
  mealType?: string;
  items?: FoodItem[];
  totalXE?: number;
  totalCarbs?: number;
  aiAnalysis?: string | Record<string, any>;
}

export interface InsulinLog {
  id: string;
  timestamp: string;
  type: InsulinType;
  insulinName?: string; // e.g., 'Humalog', 'Lantus'
  brand?: string;
  units: number;
  concentration?: string; // e.g. 'U-100', 'U-300'
  volumeMl?: number; // Safe calculated volume in milliliters
  injectionSite?: string; // e.g. 'Живот (околопупочная)', 'Бедро'
  inn?: string; // Международное непатентованное наименование
  note?: string;
  notes?: string;
}

export interface HealthLog {
  id: string;
  timestamp: string;
  type?: string;
  note?: string;
  notes?: string;
  weight?: number;
  systolicBP?: number;
  diastolicBP?: number;
  pulse?: number;
  mood?: string;
  stress?: string | number;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  durationMinutes: number;
  intensity: 'low' | 'medium' | 'high';
  activityName?: string;
  type?: string;
  notes?: string;
}

export interface TargetRanges {
  fastingMin?: number;
  fastingMax?: number;
  postMealMin?: number;
  postMealMax?: number;
  min?: number;
  max?: number;
}

export interface UserProfile {
  id?: string;
  name: string;
  email?: string;
  diabetesType: DiabetesType;
  targetRanges?: TargetRanges;
  targetRange?: TargetRanges;
  icr?: number; // Insulin-to-Carb Ratio (г углеводов на 1 ед инсулина)
  isf?: number; // Insulin Sensitivity Factor (снижение СК от 1 ед инсулина, ммоль/л)
  targetGlucose: number; // Целевой уровень СК (ммоль/л)
  glucoseCorrectionTarget?: number; // Целевой уровень СК для коррекции свежего замера (ммоль/л)
  freshGlucoseMaxAgeMinutes?: number; // Срок свежести замера для расчета ДПС (в минутах, по умолчанию 30)
  carbohydrateRatio?: number;
  sensitivityFactor?: number;
  insulinSensitivity?: number;
  bolusInsulinName?: string;
  basalInsulinName?: string;
  reminderSettings?: Record<string, any>;
  weightKg?: number;
  weight?: number;
  height?: number;
  age?: number;
  gender?: string;
  dailyBasalUnits?: number;
  preferredUnit?: GlucoseUnit;
  hypoThreshold?: number;
  hyperThreshold?: number;
  googleId?: string;
  googleAvatarUrl?: string;
  googleLinkedAt?: string;
  isGoogleLinked?: boolean;
  motionActivityRecognitionEnabled?: boolean;
  walkingBolusDiscountPercent?: number;
  runningBolusDiscountPercent?: number;
  autoApplyActivityCorrection?: boolean;
}

export interface DailySummary {
  date: string; // YYYY-MM-DD
  averageGlucose: number;
  timeInRangePercentage: number;
  totalCarbsGrams: number;
  totalBreadUnits: number;
  totalBolusInsulin: number;
  totalBasalInsulin: number;
  readingsCount: number;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  timestamp: string;
  text: string;
  suggestedActions?: string[];
}

export interface AIChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  timestamp: string;
  text: string;
  suggestedActions?: string[];
}

export interface AIAnalysisResult {
  summary: string;
  recommendations: string[];
  hba1cEstimate?: number;
}

export type ActiveTab = 'dashboard' | 'timeline' | 'food_calculator' | 'calories' | 'prediabetes' | 'sport' | 'insulin' | 'ai_chat' | 'stats' | 'telegram_bot' | 'settings' | 'admin' | 'community_chat';

export interface ChatViewerInfo {
  userId: string;
  userName: string;
  userEmail?: string;
  userRole?: string;
  viewedAt?: string;
}

export interface CommunityChatMessage {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  userRole: 'admin' | 'user' | 'system';
  diabetesType?: string;
  text: string;
  timestamp: string; // ISO string >= 2026-07-30
  isPinned?: boolean;
  isAiBot?: boolean;
  isAiModerator?: boolean;
  replyTo?: {
    id: string;
    userName: string;
    text: string;
  };
  reactions?: Record<string, string[]>; // emoji -> array of user identifiers
  isModeratorNote?: boolean;
  moderationFlag?: {
    category: 'profanity' | 'threat' | 'toxicity' | 'tension' | 'spam';
    severity: 'warning' | 'severe';
    reason: string;
    isMasked?: boolean;
  };
  viewsCount?: number;
  viewers?: string[];
  viewerDetails?: ChatViewerInfo[];
}

export interface SupportChatTargetUser {
  userId: string;
  userName: string;
  userEmail?: string;
  pushUserId?: string;
}

export interface ChatModerationAuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userEmail?: string;
  category: 'profanity' | 'threat' | 'toxicity' | 'tension' | 'spam' | 'medical_misinformation' | 'clean';
  severity: 'clean' | 'tension' | 'warning' | 'severe';
  reason: string;
  actionTaken: 'logged' | 'warning_logged' | 'blocked' | 'de-escalation_intervention';
  originalText?: string;
  interventionText?: string;
}

export type AdminChatNotificationPolicy = 'all_messages' | 'admin_and_mentions' | 'admin_only' | 'muted';

export interface CommunityChatSettings {
  isLocked: boolean;
  slowModeSeconds: number; // 0, 10, 30, 60, 120
  rulesText?: string;
  aiAssistantEnabled?: boolean;
  aiAutoRespond?: boolean;
  aiModeratorEnabled?: boolean;
  autoBlockSevere?: boolean;
  autoDeescalateTension?: boolean;
  moderationSensitivity?: 'strict' | 'medium' | 'relaxed';
  adminNotificationPolicy?: AdminChatNotificationPolicy;
  allowWebPushBroadcast?: boolean;
  adminBroadcastOverride?: boolean;
  clickableLinksEnabled?: boolean;
}

export interface CommunityChatNotificationSettings {
  enabled: boolean; // Master toggle
  sound: boolean; // Sound alerts
  vibration: boolean; // Mobile vibration
  systemPush: boolean; // Native Web / Push notification
  notifyOnlyWhenInactive: boolean; // Only when backgrounded / on other tabs
  lockScreenAlerts?: boolean; // Wake & show notifications on mobile locked screen
  messagePreview?: boolean; // Show author name and message body preview
  loudSoundTone?: boolean; // Use enhanced audio tone for noisy environments
  receiveUserMessages?: boolean; // Receive notifications for messages from regular users
  receiveAdminMessages?: boolean; // Receive notifications for messages/announcements from admins
  onlyMentionsOrReplies?: boolean; // Only notify on user messages if replied to or @mentioned
}

export interface BannedChatUser {
  userId: string;
  userName: string;
  userEmail?: string;
  bannedAt: string;
  expiresAt: string | null; // null = permanent
  reason: string;
  bannedBy: string;
}

export interface ChatTypingUser {
  userId: string;
  userName: string;
  timestamp?: number;
  isAi?: boolean;
}


export type CryptoCurrency = 'BTC' | 'USDT' | 'TON';

export interface CryptoWalletConfig {
  currency: CryptoCurrency;
  name: string;
  network: string;
  address: string;
  memoOrTag?: string;
  rateRub: number; // 1 coin in RUB
  isEnabled: boolean;
}

export interface CryptoRequisites {
  isEnabled: boolean;
  note?: string;
  wallets: {
    BTC: CryptoWalletConfig;
    USDT: CryptoWalletConfig;
    TON: CryptoWalletConfig;
  };
}

export interface SbpRequisites {
  phoneNumber: string;
  rawPhoneNumber: string;
  recipientName: string;
  bankName: string;
  note?: string;
  isEnabled?: boolean;
  crypto?: CryptoRequisites;
}

export type SubscriptionPlan = 'free' | 'pro' | 'vip_2w' | 'vip_1m' | 'vip' | 'vip_lifetime';

export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export interface PaymentRequest {
  id: string;
  userId: string;
  username?: string;
  firstName?: string;
  plan: SubscriptionPlan;
  planName: string;
  amount: number;
  paymentMethod: 'sbp' | 'card' | 'telegram' | 'yookassa' | 'crypto';
  transactionId: string;
  bank?: string;
  cryptoCurrency?: CryptoCurrency;
  cryptoNetwork?: string;
  cryptoAmount?: string;
  cryptoWalletAddress?: string;
  photoUrl?: string;
  createdAt: string;
  status: PaymentStatus;
  processedAt?: string;
  adminNote?: string;
}

export interface PlanConfig {
  id: SubscriptionPlan;
  name: string;
  price: number;
  period: string;
  subtitle?: string;
  badge?: string;
  features: string[];
  isActive?: boolean;
  rolloverPlan?: SubscriptionPlan;
  rolloverPrice?: number;
  rolloverPeriod?: string;
  rolloverText?: string;
}

export interface UserSubscription {
  userId: string;
  username?: string;
  firstName?: string;
  email?: string;
  plan: SubscriptionPlan;
  status: 'active' | 'expired' | 'pending_approval' | 'blocked';
  activatedAt: string;
  expiresAt: string;
  paymentMethod?: string;
  transactionId?: string;
  pendingPaymentId?: string;
  hasUsedVipTrial?: boolean;
  vipTrialActivatedAt?: string;
  isOnline?: boolean;
  isDau?: boolean;
  isWau?: boolean;
  isMau?: boolean;
  actionsCount?: number;
  lastSeenIso?: string;
  lastSeenAgoSec?: number;
  platform?: 'telegram' | 'web';
  isInstalled?: boolean;
  isStandalone?: boolean;
  installSource?: 'pwa' | 'apk' | 'twa' | 'web';
  installedAt?: string;
  firstSeenIso?: string;
  appStartedAt?: string;
  deviceInfo?: string;
  adminNote?: string;
  isBlocked?: boolean;
  editedByAdminAt?: string;
  editedByAdminEmail?: string;
  // Recurring / Auto-Renewal and Rollover fields
  autoRenew?: boolean;
  savedPaymentMethodId?: string;
  cardLast4?: string;
  cardExpiryMonth?: string;
  cardExpiryYear?: string;
  cardType?: string;
  lastRenewalAttempt?: string;
  renewalFailCount?: number;
  autoRenewDisabledAt?: string;
  rolloverTargetPlan?: SubscriptionPlan;
  rolloverPrice?: number;
}

export interface UsersOnlineStats {
  onlineCount: number;
  totalCount: number;
  installedCount?: number;
  dau?: number;
  wau?: number;
  mau?: number;
  stickyFactor?: number;
  newToday?: number;
  newThisWeek?: number;
  onlineUsers: Array<{
    userId: string;
    username?: string;
    firstName?: string;
    platform: 'telegram' | 'web';
    isInstalled?: boolean;
    lastSeenAgoSec: number;
    plan?: string;
  }>;
  breakdown: {
    pro: number;
    vip: number;
    free: number;
    telegram: number;
    web: number;
    pwa?: number;
    installed?: number;
    dau?: number;
    wau?: number;
    mau?: number;
    stickyFactor?: number;
    newToday?: number;
    newThisWeek?: number;
  };
  updatedAt?: string;
}

export interface YooKassaTransaction {
  id: string;
  paymentId: string;
  userId: string;
  username?: string;
  firstName?: string;
  plan: SubscriptionPlan;
  planName: string;
  amount: number;
  currency: string;
  status: 'succeeded' | 'pending' | 'waiting_for_capture' | 'canceled' | 'failed';
  paymentMethodTitle?: string;
  cardLast4?: string;
  cardType?: string;
  isRecurring?: boolean;
  isTrialRollover?: boolean;
  autoRenewEnabled?: boolean;
  isTest?: boolean;
  description?: string;
  errorReason?: string;
  createdAt: string;
  paidAt?: string;
}

export interface YooKassaStats {
  totalCount: number;
  succeededCount: number;
  pendingCount: number;
  canceledCount: number;
  recurringCount: number;
  trialRolloverCount: number;
  activeAutoRenewUsers: number;
  totalRevenueRub: number;
  todayRevenueRub: number;
  todaySucceededCount: number;
  monthRevenueRub: number;
  byPlan: {
    vip_1m: number;
    pro: number;
    vip: number;
    vip_lifetime: number;
  };
  updatedAt: string;
}

export interface SupportMessage {
  id: string;
  userId: string;
  webUserId?: string;
  pushUserId?: string;
  username?: string;
  userEmail?: string;
  sender: 'user' | 'admin';
  text: string;
  timestamp: string;
  isRead?: boolean;
  expiresAt?: string;
  serverSavedAt?: number;
  clientSavedAt?: number;
  isBroadcast?: boolean;
  broadcastTitle?: string;
}

export interface PromoCode {
  id: string;
  code: string;
  plan: SubscriptionPlan;
  planName: string;
  durationDays: number;
  createdAt: string;
  expiresAt?: string;
  maxUses: number;
  usedCount: number;
  usedBy?: Array<{
    userId: string;
    username?: string;
    firstName?: string;
    activatedAt: string;
  }>;
  isActive: boolean;
  note?: string;
}

export type PraviloMood = 'excellent' | 'good' | 'normal' | 'not_good' | 'bad';
export type PraviloIntensity = 'low' | 'medium' | 'high';
export type PraviloFormat = 'individual' | 'group' | 'with_instructor' | 'solo';

export interface PraviloSymptoms {
  dizziness: boolean;
  weakness: boolean;
  pain: boolean;
  dyspnea: boolean;
  palpitations: boolean;
}

export interface PraviloWorkout {
  id: string;
  activityType: 'PRAVILO_TRAINER';
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  duration: number; // minutes
  intensity: PraviloIntensity;
  format: PraviloFormat;
  instructorPresent: boolean;
  glucoseBefore?: number;
  glucoseDuring?: number;
  glucoseAfter?: number;
  glucoseLater?: number;
  glucoseBeforeTime?: string;
  glucoseAfterTime?: string;
  heartRate?: number;
  weight?: number;
  mood: PraviloMood;
  symptoms: PraviloSymptoms;
  caloriesEstimated?: number;
  notes?: string;
  aiAnalysis?: string;
  timestamp: string;
}

// Calorie & Nutrition Control Domain Types
export type CalorieMealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'other';
export type WeightGoalType = 'lose' | 'maintain' | 'gain';
export type PhysicalActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';

export interface CalorieGoal {
  targetCalories: number;
  targetProteinGrams: number;
  targetFatGrams: number;
  targetCarbsGrams: number;
  targetFiberGrams: number;
  targetXE?: number;
  targetWaterMl: number;
  goalType: WeightGoalType;
  activityLevel: PhysicalActivityLevel;
  bmr: number;
  tdee: number;
  startWeightKg: number;
  currentWeightKg: number;
  targetWeightKg: number;
  customTarget?: boolean;
  updatedAt: string;
}

export interface WeightRecord {
  id: string;
  timestamp: string; // ISO string
  date: string; // YYYY-MM-DD
  weightKg: number;
  bmi?: number;
  bodyFatPercent?: number;
  note?: string;
  notes?: string;
  source?: 'manual' | 'ai' | 'telegram';
}

export interface WaterRecord {
  id: string;
  timestamp: string; // ISO string
  date: string; // YYYY-MM-DD
  amountMl: number;
}

export interface MealItemRecord {
  id: string;
  name: string;
  category?: string;
  weightGrams: number;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  fiber?: number;
  sugar?: number;
  xe?: number;
  gi?: number;
  brand?: string;
  isEstimated?: boolean;
}

export type MealFoodItem = MealItemRecord;

export interface SportActivityLog {
  id: string;
  timestamp: string;
  date?: string;
  activityType?: string;
  activityName?: string;
  activityKey?: string;
  durationMinutes?: number;
  caloriesBurned?: number;
  burnedCalories?: number;
  steps?: number;
  met?: number;
  notes?: string;
  note?: string;
}

export interface MealRecord {
  id: string;
  timestamp: string; // ISO string
  date: string; // YYYY-MM-DD
  mealType: CalorieMealType;
  title?: string;
  items: MealItemRecord[];
  totalCalories: number;
  totalProtein: number;
  totalFat: number;
  totalCarbs: number;
  totalFiber: number;
  totalXE?: number;
  photoUrl?: string;
  glucoseBefore?: number;
  glucoseAfter2h?: number;
  insulinDose?: number;
  aiNotes?: string;
  notes?: string;
  source?: 'manual' | 'voice' | 'photo' | 'barcode' | 'telegram';
}

export interface SmartFridgeRecipe {
  id: string;
  title: string;
  description: string;
  ingredientsUsed: string[];
  additionalIngredients?: string[];
  prepTimeMinutes: number;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  xe?: number;
  fiber?: number;
  instructions: string[];
  diabetesTips?: string;
}

export interface AIDietPlanDay {
  dayNumber: number;
  dayName: string;
  totalCalories: number;
  totalProtein: number;
  totalFat: number;
  totalCarbs: number;
  totalXE?: number;
  meals: Array<{
    mealType: CalorieMealType;
    name: string;
    description: string;
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
    xe?: number;
    ingredients: string[];
    prepTimeMinutes?: number;
  }>;
}

export interface AIDietPlan {
  id: string;
  createdAt: string;
  title: string;
  goalType: WeightGoalType;
  calorieTarget: number;
  proteinTarget: number;
  durationDays: number;
  mealsCountPerDay: number;
  preferences: string[];
  allergies: string[];
  hasDiabetes: boolean;
  days: AIDietPlanDay[];
  generalAdvice: string[];
}

export interface WhatToEatRecommendation {
  id: string;
  mealType: CalorieMealType;
  title: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  xe?: number;
  prepTimeMinutes: number;
  ingredients: string[];
  whyRecommended: string;
  glucoseImpactNote?: string;
}

export interface WeeklyNutritionReport {
  id: string;
  weekStart: string;
  weekEnd: string;
  avgCalories: number;
  targetCalories: number;
  avgProtein: number;
  avgFat: number;
  avgCarbs: number;
  avgXE?: number;
  startWeight: number;
  endWeight: number;
  weightChange: number;
  activeDaysCount: number;
  totalBurnedKcal: number;
  positives: string[];
  improvements: string[];
  nextWeekTip: string;
  glucoseNutritionCorrelation?: string;
}

export interface NutritionChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  timestamp: string;
  text: string;
  structuredSuggestion?: WhatToEatRecommendation;
  suggestedQuestions?: string[];
}

// Type 2 Diabetes Management Domain Types
export interface MedicationItem {
  id: string;
  name: string;
  dosage?: string;
  timeOfDay: string; // HH:mm (e.g., '08:00')
  instruction?: string; // e.g. 'После завтрака', 'Перед сном'
  notes?: string;
  isActive?: boolean;
}

export interface MedicationLog {
  id: string;
  medicationId?: string;
  name: string;
  dosage?: string;
  timestamp: string; // ISO string
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  notes?: string;
}

export type WellbeingMood = 'good' | 'normal' | 'poor';
export type WellbeingSymptom = 'weakness' | 'thirst' | 'dizziness' | 'drowsiness' | 'headache' | 'nausea' | 'other';

export interface WellbeingLog {
  id: string;
  timestamp: string; // ISO string
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  mood: WellbeingMood;
  symptoms: WellbeingSymptom[];
  customSymptoms?: string;
  notes?: string;
}

export interface UserReminder {
  id: string;
  type: 'glucose' | 'food' | 'meal' | 'medication' | 'weight' | 'activity' | 'custom';
  title: string;
  time: string; // HH:mm
  isEnabled: boolean;
  daysOfWeek?: number[]; // 0-6
}

export interface Type2EducationalArticle {
  id: string;
  categoryNumber: number;
  category: string;
  title: string;
  titleRu?: string;
  titleEn?: string;
  summary: string;
  summaryRu?: string;
  summaryEn?: string;
  content: string;
  contentRu?: string;
  contentEn?: string;
  importantNote: string;
  iconName?: string;
}



