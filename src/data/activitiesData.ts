export interface ActivityItem {
  category: string;
  category_en?: string;
  type: string;
  name_ru: string;
  name_en?: string;
  met: number;
  intensity: 'low' | 'medium' | 'high';
  load_type: 'aerobic' | 'anaerobic' | 'mixed';
  diabetes_notes: string;
  diabetes_notes_en?: string;
}

export interface ActivityCalculationRules {
  calories_formula: string;
  xe_formula: string;
  glucose_drop_formula: string;
  carb_energy_equivalent_kcal_per_xe: number;
}

export interface DiabetesActivityDatabase {
  database_name: string;
  version: string;
  description: string;
  calculation_rules: ActivityCalculationRules;
  activities: ActivityItem[];
}

export const DIABETES_ACTIVITIES_BASE: DiabetesActivityDatabase = {
  database_name: "Diabetes Physical Activity MET Base",
  version: "1.0",
  description: "База данных физической активности с MET-коэффициентами и спецификой влияния на гликемию для интеграции в ИИ-ассистента диабетика.",
  calculation_rules: {
    calories_formula: "MET * 3.5 * weight_kg / 200 * duration_minutes",
    xe_formula: "calories / 110",
    glucose_drop_formula: "xe_burned * (user_fchi / user_uk)",
    carb_energy_equivalent_kcal_per_xe: 110
  },
  activities: [
    {
      category: "Велосипед",
      category_en: "Cycling",
      type: "cycling_light",
      name_ru: "Езда на велосипеде (легкая, <15 км/ч)",
      name_en: "Cycling (Light pace, <15 km/h)",
      met: 4.0,
      intensity: "low",
      load_type: "aerobic",
      diabetes_notes: "Плавно снижает сахар. Риск отложенной гипогликемии умеренный.",
      diabetes_notes_en: "Smoothly lowers blood sugar. Moderate risk of delayed hypoglycemia."
    },
    {
      category: "Велосипед",
      category_en: "Cycling",
      type: "cycling_medium",
      name_ru: "Езда на велосипеде (средняя, 15-20 км/ч)",
      name_en: "Cycling (Moderate pace, 15-20 km/h)",
      met: 6.0,
      intensity: "medium",
      load_type: "aerobic",
      diabetes_notes: "Активно снижает сахар в крови. Требуется контроль гликемии каждые 40-60 минут.",
      diabetes_notes_en: "Actively lowers blood glucose. Check glucose every 40-60 minutes."
    },
    {
      category: "Велосипед",
      category_en: "Cycling",
      type: "cycling_heavy",
      name_ru: "Езда на велосипеде (интенсивная, >20 км/ч или в гору)",
      name_en: "Cycling (Vigorous pace, >20 km/h or uphill)",
      met: 8.5,
      intensity: "high",
      load_type: "mixed",
      diabetes_notes: "Высокий расход энергии. Возможен первичный скачок сахара из-за адреналина с последующим резким падением.",
      diabetes_notes_en: "High energy burn. Adrenaline may cause a transient spike followed by a rapid drop."
    },
    {
      category: "Ходьба и Бег",
      category_en: "Walking & Running",
      type: "walking_normal",
      name_ru: "Обычная ходьба (около 4.5-5 км/ч)",
      name_en: "Brisk Walking (approx. 4.5-5 km/h)",
      met: 3.5,
      intensity: "low",
      load_type: "aerobic",
      diabetes_notes: "Безопасный вид активности. Отлично подходит для мягкого снижения сахара после еды.",
      diabetes_notes_en: "Safe activity. Excellent for gently blunting postprandial glucose spikes."
    },
    {
      category: "Ходьба и Бег",
      category_en: "Walking & Running",
      type: "walking_nordic",
      name_ru: "Скандинавская ходьба (с палками)",
      name_en: "Nordic Walking (with poles)",
      met: 4.8,
      intensity: "medium",
      load_type: "aerobic",
      diabetes_notes: "Задействует мышцы рук. Сахар снижается быстрее, чем при обычной ходьбе.",
      diabetes_notes_en: "Engages upper body muscles. Lowers glucose faster than regular walking."
    },
    {
      category: "Ходьба и Бег",
      category_en: "Walking & Running",
      type: "running_slow",
      name_ru: "Бег трусцой (джоггинг)",
      name_en: "Jogging (Slow running)",
      met: 7.0,
      intensity: "medium",
      load_type: "aerobic",
      diabetes_notes: "Выраженный сахароснижающий эффект. Высокий риск гипогликемии во время тренировки.",
      diabetes_notes_en: "Pronounced glucose-lowering effect. Higher risk of acute exercise hypoglycemia."
    },
    {
      category: "Плавание",
      category_en: "Swimming",
      type: "swimming_medium",
      name_ru: "Плавание (умеренный темп)",
      name_en: "Swimming (Moderate pace)",
      met: 5.8,
      intensity: "medium",
      load_type: "aerobic",
      diabetes_notes: "Задействует все группы мышц. Опасность в том, что в воде сложнее почувствовать симптомы гипогликемии.",
      diabetes_notes_en: "Engages all muscle groups. Take precautions as hypo symptoms are harder to feel in water."
    },
    {
      category: "Силовые нагрузки",
      category_en: "Strength & Gym",
      type: "strength_training",
      name_ru: "Тренажерный зал / Силовая тренировка",
      name_en: "Gym / Resistance & Strength Training",
      met: 3.5,
      intensity: "medium",
      load_type: "anaerobic",
      diabetes_notes: "Во время тренировки сахар может временно вырасти из-за контринсулярных гормонов. Падение начнется через 2-4 часа после окончания.",
      diabetes_notes_en: "Glucose may spike temporarily due to counter-regulatory hormones. Drop typically begins 2-4 hours post-workout."
    },
    {
      category: "Домашние дела",
      category_en: "Household & Gardening",
      type: "house_cleaning",
      name_ru: "Уборка дома / работа в саду",
      name_en: "House Cleaning / Gardening",
      met: 3.0,
      intensity: "low",
      load_type: "aerobic",
      diabetes_notes: "Бытовая активность, которую пациенты часто забывают учесть, что может приводить к неожиданному падению сахара.",
      diabetes_notes_en: "Everyday chores often overlooked, which can lead to unexpected glucose drops."
    },
    {
      category: "Йога и Растяжка",
      category_en: "Yoga & Stretching",
      type: "yoga",
      name_ru: "Йога (асаны, дыхание)",
      name_en: "Yoga (Asanas & Pranayama)",
      met: 2.5,
      intensity: "low",
      load_type: "aerobic",
      diabetes_notes: "Мягкая нагрузка, снижает стресс и кортизол, плавно улучшая чувствительность к инсулину.",
      diabetes_notes_en: "Gentle workout that reduces stress and cortisol, smoothly enhancing insulin sensitivity."
    },
    {
      category: "Йога и Растяжка",
      category_en: "Yoga & Stretching",
      type: "stretching",
      name_ru: "Растяжка / Стретчинг",
      name_en: "Stretching / Flexibility",
      met: 2.3,
      intensity: "low",
      load_type: "aerobic",
      diabetes_notes: "Расслабляет мускулатуру и улучшает микроциркуляцию. Риск резкого падения сахара минимален.",
      diabetes_notes_en: "Relaxes muscles and improves microcirculation. Minimal risk of abrupt glucose drops."
    },
    {
      category: "Растяжка / функциональная активность",
      category_en: "Functional Stretch",
      type: "PRAVILO_TRAINER",
      name_ru: "Тренажёр ПравИло",
      name_en: "Pravilo Suspension Trainer",
      met: 2.8,
      intensity: "medium",
      load_type: "mixed",
      diabetes_notes: "Растяжка и упражнения на тренажере под контролем инструктора. Физическая активность может снижать глюкозу во время и после тренировки; требуется контроль сахара, особенно на инсулине.",
      diabetes_notes_en: "Supervised horizontal suspension stretching. Enhances insulin-independent GLUT-4 glucose uptake."
    }
  ]
};

export interface ActivityCalculationParams {
  met: number;
  weightKg: number;
  durationMinutes: number;
  userUk: number;
  userFchi: number;
}

export interface ActivityCalculationResult {
  calories: number; // ккал
  xeBurned: number; // ХЕ
  glucoseDrop: number; // ммоль/л
  rawCalories: number;
  rawXeBurned: number;
  rawGlucoseDrop: number;
}

/**
 * Calculates calories, burned XE and estimated glucose drop according to exact medical formulas:
 * 1. calories = MET * 3.5 * weight_kg / 200 * duration_minutes
 * 2. xe = calories / 110
 * 3. glucose_drop = xe_burned * (user_fchi / user_uk)
 */
export function calculateActivityDrop(params: ActivityCalculationParams): ActivityCalculationResult {
  const { met, weightKg, durationMinutes, userUk, userFchi } = params;

  const validWeight = Math.max(10, weightKg || 70);
  const validDuration = Math.max(1, durationMinutes || 30);
  const validUk = Math.max(0.1, userUk || 1.2);
  const validFchi = Math.max(0.1, userFchi || 1.8);
  const validMet = Math.max(1.0, met || 3.5);

  // calories_formula: MET * 3.5 * weight_kg / 200 * duration_minutes
  const rawCalories = (validMet * 3.5 * validWeight / 200) * validDuration;

  // xe_formula: calories / 110
  const rawXeBurned = rawCalories / 110;

  // glucose_drop_formula: xe_burned * (user_fchi / user_uk)
  const rawGlucoseDrop = rawXeBurned * (validFchi / validUk);

  return {
    calories: Math.round(rawCalories),
    xeBurned: Math.round(rawXeBurned * 10) / 10,
    glucoseDrop: Math.round(rawGlucoseDrop * 10) / 10,
    rawCalories,
    rawXeBurned,
    rawGlucoseDrop
  };
}

/**
 * Searches for matching activity from the database based on search text or category
 */
export function findActivity(query: string): ActivityItem | null {
  if (!query) return null;
  const lower = query.toLowerCase().trim();

  // Direct type match
  const byType = DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === lower);
  if (byType) return byType;

  // Keyword matching
  if (lower.includes('велик') || lower.includes('велосипед') || lower.includes('cycling') || lower.includes('байк') || lower.includes('bike')) {
    if (lower.includes('интенсив') || lower.includes('быстр') || lower.includes('>20') || lower.includes('гору') || lower.includes('тяжел') || lower.includes('vigorous') || lower.includes('fast') || lower.includes('heavy')) {
      return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'cycling_heavy') || null;
    }
    if (lower.includes('легк') || lower.includes('<15') || lower.includes('медлен') || lower.includes('light') || lower.includes('slow')) {
      return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'cycling_light') || null;
    }
    return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'cycling_medium') || null;
  }

  if (lower.includes('скандинав') || lower.includes('палк') || lower.includes('nordic')) {
    return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'walking_nordic') || null;
  }

  if (lower.includes('бег') || lower.includes('джоггинг') || lower.includes('пробежк') || lower.includes('running') || lower.includes('jogging')) {
    return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'running_slow') || null;
  }

  if (lower.includes('ходьб') || lower.includes('шаг') || lower.includes('прогулк') || lower.includes('walking') || lower.includes('walk')) {
    return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'walking_normal') || null;
  }

  if (lower.includes('плава') || lower.includes('бассейн') || lower.includes('swimming') || lower.includes('swim')) {
    return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'swimming_medium') || null;
  }

  if (lower.includes('зал') || lower.includes('силов') || lower.includes('штанга') || lower.includes('гантел') || lower.includes('тренажер') || lower.includes('качалк') || lower.includes('gym') || lower.includes('strength') || lower.includes('weight')) {
    return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'strength_training') || null;
  }

  if (lower.includes('уборк') || lower.includes('сад') || lower.includes('огород') || lower.includes('дом') || lower.includes('пылесос') || lower.includes('cleaning') || lower.includes('housework') || lower.includes('garden')) {
    return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'house_cleaning') || null;
  }

  if (lower.includes('правило') || lower.includes('правiло') || lower.includes('правіло') || lower.includes('pravilo') || lower.includes('лебедк') || lower.includes('тракци')) {
    return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'PRAVILO_TRAINER') || null;
  }

  if (lower.includes('йог') || lower.includes('yoga') || lower.includes('асан')) {
    return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'yoga') || null;
  }

  if (lower.includes('растяжк') || lower.includes('стретч') || lower.includes('stretching') || lower.includes('гибкост') || lower.includes('stretch')) {
    return DIABETES_ACTIVITIES_BASE.activities.find(a => a.type === 'stretching') || null;
  }

  // Fallback by name_ru / name_en match
  const byName = DIABETES_ACTIVITIES_BASE.activities.find(a => 
    a.name_ru.toLowerCase().includes(lower) || 
    lower.includes(a.name_ru.toLowerCase()) ||
    (a.name_en && (a.name_en.toLowerCase().includes(lower) || lower.includes(a.name_en.toLowerCase())))
  );
  if (byName) return byName;

  return null;
}

/**
 * Formats a clean, professional medical response for activity calculation
 */
export function formatActivityResponse(
  activity: ActivityItem,
  weightKg: number,
  durationMinutes: number,
  userUk: number,
  userFchi: number,
  isEn: boolean = false
): string {
  const result = calculateActivityDrop({
    met: activity.met,
    weightKg,
    durationMinutes,
    userUk,
    userFchi
  });

  const actName = isEn ? (activity.name_en || activity.name_ru) : activity.name_ru;
  const loadTypeName = isEn
    ? (activity.load_type === 'aerobic' ? 'Aerobic' : activity.load_type === 'anaerobic' ? 'Anaerobic' : 'Mixed')
    : (activity.load_type === 'aerobic' ? 'Аэробная' : activity.load_type === 'anaerobic' ? 'Анаэробная' : 'Смешанная');

  const diabetesNote = isEn ? (activity.diabetes_notes_en || activity.diabetes_notes) : activity.diabetes_notes;

  if (isEn) {
    return `🏃 **${actName}** (${durationMinutes} min)

📊 **Calculation Parameters:**
• Weight: **${weightKg} kg** (MET = ${activity.met})
• Personal ICR: **${userUk}**
• ISF (Insulin Sensitivity Factor): **${userFchi} mmol/L**
• Exercise Type: **${loadTypeName}**

🔥 **Energy Expenditure Results:**
• Calories burned: **${result.calories} kcal**
• Bread Unit (BU) equivalent: **${result.xeBurned} BU**
• Expected blood glucose drop: **≈ -${result.glucoseDrop} mmol/L**

⚠️ **Glycemic Impact Notes:**
${diabetesNote}

ℹ️ *Always check blood glucose before and after workouts, and keep fast-acting carbs (juice, dextrose) nearby.*`;
  }

  return `🏃 **${activity.name_ru}** (${durationMinutes} мин)

📊 **Параметры расчета:**
• Вес: **${weightKg} кг** (MET = ${activity.met})
• Индивидуальный УК: **${userUk}**
• ФЧИ (чувствительность): **${userFchi} ммоль/л**
• Тип нагрузки: **${loadTypeName}**

🔥 **Результаты расхода энергии:**
• Сожжено калорий: **${result.calories} ккал**
• Эквивалент в ХЕ: **${result.xeBurned} ХЕ**
• Ожидаемое падение сахара: **≈ -${result.glucoseDrop} ммоль/л**

⚠️ **Особенности влияния на гликемию:**
${activity.diabetes_notes}

ℹ️ *Перед началом и после тренировки обязательно проверьте уровень сахара в крови и имейте при себе быстрые углеводы (сок, декстрозу).*`;
}
