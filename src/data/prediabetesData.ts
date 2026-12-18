// DiabaAI - Prediabetes & Prevention Data Architecture
// Strictly uses records starting from 2026-07-30

export type RiskLevel = 'not_assessed' | 'low' | 'moderate' | 'high';

export interface FactorItem {
  type: 'negative_high' | 'negative_moderate' | 'positive';
  label: string;
  detail: string;
  labelRu?: string;
  detailRu?: string;
}

export interface RiskAssessmentData {
  age: number;
  gender: 'male' | 'female';
  height: number; // cm
  weight: number; // kg
  waistCircumference: number; // cm
  familyHistory: 'none' | 'second_degree' | 'first_degree';
  physicalActivity: 'none' | '1_2_week' | '3_4_week' | 'regular';
  dailySteps: number;
  sedentaryHours: number;
  diet: {
    sugaryDrinks: 'daily' | 'often' | 'rarely' | 'never';
    sweets: 'daily' | 'often' | 'rarely' | 'never';
    pastries: 'daily' | 'often' | 'rarely' | 'never';
    fastFood: 'often' | 'rarely' | 'never';
    whiteBread: 'daily' | 'sometimes' | 'rarely';
    largePortions: 'often' | 'sometimes' | 'rarely';
    vegetablesDaily: boolean;
    wholeGrains: boolean;
    highFiber: boolean;
  };
  sleep: {
    hours: number;
    quality: 'good' | 'interrupted' | 'poor';
  };
  healthFactors: {
    highBP: boolean;
    highCholesterol: boolean;
    fattyLiver: boolean;
    gestationalDiabetes: boolean;
    pcos: boolean;
    smoking: boolean;
  };
  assessedAt?: string;
  bmi?: number;
  riskScore?: number;
  riskLevel?: RiskLevel;
  factors?: FactorItem[];
}

export interface DailyStepItem {
  id: string;
  title: string;
  description: string;
  category: 'nutrition' | 'activity' | 'lifestyle';
  isCompleted: boolean;
}

export interface RoadmapDay {
  dayNumber: number;
  title: string;
  description: string;
  category: 'nutrition' | 'activity' | 'sleep' | 'checkup' | 'mindset';
  tip: string;
  titleRu?: string;
  descriptionRu?: string;
  tipRu?: string;
  isCompleted: boolean;
  completedAt?: string;
}

export interface LabRecord {
  id: string;
  date: string; // ISO format (strictly >= 2026-07-30)
  fastingGlucose?: number; // mmol/L (< 5.6 normal, 5.6-6.9 prediabetes risk, >= 7.0 consult doctor)
  hba1c?: number; // % (< 5.7 normal, 5.7-6.4 prediabetes risk, >= 6.5 consult doctor)
  postprandialGlucose?: number; // mmol/L (< 7.8 normal)
  totalCholesterol?: number; // mmol/L (< 5.0 normal)
  ldl?: number; // mmol/L (< 3.0 normal)
  hdl?: number; // mmol/L (> 1.2 women, > 1.0 men)
  triglycerides?: number; // mmol/L (< 1.7 normal)
  alt?: number; // U/L (< 35 women, < 50 men)
  ast?: number; // U/L (< 35 women, < 50 men)
  notes?: string;
  source: 'manual' | 'ocr' | 'photo';
}

export interface ProgressHistoryPoint {
  id: string;
  date: string; // YYYY-MM-DD (strictly >= 2026-07-30)
  weight?: number; // kg
  waist?: number; // cm
  fastingGlucose?: number; // mmol/L
  hba1c?: number; // %
  steps?: number; // steps/day
}

export interface PrediabetesGoal {
  id: string;
  title: string;
  category: 'activity' | 'sugar_drinks' | 'sleep' | 'weight';
  targetValue: string;
  currentValue: string;
  stages: {
    week: number;
    target: string;
    isCurrent?: boolean;
    isCompleted?: boolean;
  }[];
  isActive: boolean;
}

export interface PreventionAchievement {
  id: string;
  title: string;
  description: string;
  iconName: string;
  isUnlocked: boolean;
  unlockedAt?: string;
}

export interface WeeklyPreventionReport {
  weekPeriod: string;
  activityChangePct: number;
  avgSteps: number;
  sugarDrinksReductionTimes: number;
  weightChangeKg: number;
  positives: string[];
  watchOuts: string[];
  nextWeekTips: string[];
}

const STORAGE_KEYS = {
  ASSESSMENT: 'diaba_prediabetes_assessment_v1',
  DAILY_STEPS: 'diaba_prediabetes_daily_steps_v1',
  ROADMAP: 'diaba_prediabetes_roadmap_v1',
  LABS: 'diaba_prediabetes_labs_v1',
  PROGRESS: 'diaba_prediabetes_progress_v1',
  GOALS: 'diaba_prediabetes_goals_v1',
  ACHIEVEMENTS: 'diaba_prediabetes_achievements_v1',
  REMINDERS: 'diaba_prediabetes_reminders_v1',
};

// ==========================================
// FINDRISC / ADA RISK CALCULATION ALGORITHM
// ==========================================

export function calculateRiskAssessment(data: Omit<RiskAssessmentData, 'bmi' | 'riskScore' | 'riskLevel' | 'factors'>): RiskAssessmentData {
  const heightM = data.height / 100;
  const bmi = Number((data.weight / (heightM * heightM)).toFixed(1));
  let score = 0;
  const factors: FactorItem[] = [];

  // 1. Age
  if (data.age < 45) {
    score += 0;
  } else if (data.age <= 54) {
    score += 2;
  } else if (data.age <= 64) {
    score += 3;
  } else {
    score += 4;
    factors.push({
      type: 'negative_moderate',
      label: 'Age over 45 years',
      detail: 'With age, physiological glucose clearance naturally requires more preventive attention.',
      labelRu: 'Возраст старше 45 лет',
      detailRu: 'С возрастом физиологическая утилизация глюкозы требует большего профилактического внимания.',
    });
  }

  // 2. BMI
  if (bmi >= 30) {
    score += 3;
    factors.push({
      type: 'negative_high',
      label: 'BMI ≥ 30 (Obesity / excess weight)',
      detail: `Your current Body Mass Index is ${bmi} kg/m². A gradual 5–7% weight loss significantly restores cell insulin sensitivity.`,
      labelRu: `ИМТ ≥ 30 (Ожирение / избыточный вес)`,
      detailRu: `Текущий индекс массы тела составляет ${bmi} кг/м². Плавное снижение веса на 5–7% значительно восстанавливает чувствительность клеток к инсулину.`,
    });
  } else if (bmi >= 25) {
    score += 1;
    factors.push({
      type: 'negative_moderate',
      label: 'BMI 25–29.9 (Overweight)',
      detail: `Your BMI is ${bmi} kg/m². Small nutritional and activity adjustments help stabilize metabolism.`,
      labelRu: `ИМТ 25–29.9 (Избыточный вес)`,
      detailRu: `Ваш ИМТ — ${bmi} кг/м². Небольшие корректировки в питании и активности помогают стабилизировать обмен веществ.`,
    });
  } else if (bmi >= 18.5) {
    factors.push({
      type: 'positive',
      label: 'Optimal Body Mass Index (BMI)',
      detail: `Your BMI is ${bmi} kg/m², which is within a healthy physiological range.`,
      labelRu: 'Оптимальный индекс массы тела (ИМТ)',
      detailRu: `Ваш ИМТ — ${bmi} кг/м², что находится в пределах здоровой физиологической нормы.`,
    });
  }

  // 3. Waist circumference
  const isMale = data.gender === 'male';
  if ((isMale && data.waistCircumference > 102) || (!isMale && data.waistCircumference > 88)) {
    score += 4;
    factors.push({
      type: 'negative_high',
      label: 'Waist circumference above high-risk threshold',
      detail: `Waist circumference of ${data.waistCircumference} cm indicates visceral fat accumulation affecting insulin resistance.`,
      labelRu: 'Окружность талии выше порога высокого риска',
      detailRu: `Окружность талии ${data.waistCircumference} см указывает на накопление висцерального жира, усиливающего инсулинорезистентность.`,
    });
  } else if ((isMale && data.waistCircumference >= 94) || (!isMale && data.waistCircumference >= 80)) {
    score += 3;
    factors.push({
      type: 'negative_moderate',
      label: 'Moderate waist circumference increase',
      detail: `Waist circumference is ${data.waistCircumference} cm. Regular walking and a lower glycemic index diet provide quick benefits.`,
      labelRu: 'Умеренное увеличение окружности талии',
      detailRu: `Окружность талии — ${data.waistCircumference} см. Регулярные прогулки и рацион с низким гликемическим индексом быстро дают положительный эффект.`,
    });
  } else {
    factors.push({
      type: 'positive',
      label: 'Waist circumference in healthy range',
      detail: `${data.waistCircumference} cm — visceral adipose load is within optimal limits.`,
      labelRu: 'Окружность талии в пределах нормы',
      detailRu: `${data.waistCircumference} см — нагрузка висцерального жира находится в оптимальных границах.`,
    });
  }

  // 4. Physical Activity
  if (data.physicalActivity === 'none') {
    score += 2;
    factors.push({
      type: 'negative_high',
      label: 'Low physical activity',
      detail: 'Skeletal muscles are the body’s primary glucose consumers. 20–30 minutes of daily walking activates GLUT-4 receptors directly without excess insulin.',
      labelRu: 'Низкая физическая активность',
      detailRu: 'Скелетные мышцы — главный потребитель глюкозы. 20–30 минут ежедневной ходьбы активируют рецепторы GLUT-4 напрямую без избытка инсулина.',
    });
  } else if (data.physicalActivity === '1_2_week') {
    score += 1;
    factors.push({
      type: 'negative_moderate',
      label: 'Irregular physical activity',
      detail: 'Activity 1–2 times a week is a great start. Gradually add short post-meal walks during weekdays.',
      labelRu: 'Нерегулярная физическая активность',
      detailRu: 'Активность 1–2 раза в неделю — отличное начало. Постепенно добавьте короткие прогулки после еды в будние дни.',
    });
  } else {
    factors.push({
      type: 'positive',
      label: 'Regular physical activity',
      detail: 'Regular muscle work directly lowers insulin resistance and protects pancreatic beta-cells.',
      labelRu: 'Регулярная физическая активность',
      detailRu: 'Регулярная мышечная работа напрямую снижает инсулинорезистентность и защищает бета-клетки поджелудочной железы.',
    });
  }

  // 5. Diet: Sugary drinks, sweets & fiber
  if (data.diet.sugaryDrinks === 'daily' || data.diet.sugaryDrinks === 'often') {
    score += 2;
    factors.push({
      type: 'negative_high',
      label: 'Frequent sugary drink consumption',
      detail: 'Liquid sugars absorb instantly, causing sharp insulin and glucose spikes. Replacing them with water is the fastest way to relieve metabolic stress.',
      labelRu: 'Частое употребление сладких напитков',
      detailRu: 'Жидкие сахара мгновенно всасываются, вызывая резкие скачки сахара и инсулина. Замена их на воду — самый быстрый способ разгрузить метаболизм.',
    });
  } else if (data.diet.sugaryDrinks === 'never') {
    factors.push({
      type: 'positive',
      label: 'Zero sugary drinks',
      detail: 'Avoiding liquid sugars protects the liver and vascular system from severe insulin surges.',
      labelRu: 'Отказ от сладких напитков',
      detailRu: 'Отказ от жидких сахаров защищает печень и сосуды от резких инсулиновых выбросов.',
    });
  }

  if (!data.diet.vegetablesDaily) {
    score += 1;
    factors.push({
      type: 'negative_moderate',
      label: 'Insufficient fresh vegetables & dietary fiber',
      detail: 'Soluble fiber slows carbohydrate absorption and nourishes the gut microbiome.',
      labelRu: 'Недостаток свежих овощей и клетчатки',
      detailRu: 'Растворимая клетчатка замедляет всасывание углеводов и питает микробиом кишечника.',
    });
  } else {
    factors.push({
      type: 'positive',
      label: 'Daily vegetables in diet',
      detail: 'Dietary fiber smooths postprandial blood glucose fluctuations.',
      labelRu: 'Ежедневное употребление овощей',
      detailRu: 'Пищевые волокна сглаживают колебания уровня сахара в крови после еды.',
    });
  }

  // 6. Blood pressure
  if (data.healthFactors.highBP) {
    score += 2;
    factors.push({
      type: 'negative_high',
      label: 'Elevated blood pressure',
      detail: 'Hypertension often coexists with metabolic syndrome. Regular monitoring protects the vascular bed.',
      labelRu: 'Повышенное артериальное давление',
      detailRu: 'Гипертензия часто сопутствует метаболическому синдрому. Регулярный контроль защищает сосудистое русло.',
    });
  } else {
    factors.push({
      type: 'positive',
      label: 'Blood pressure is well controlled',
      detail: 'Vascular tone is in a stable physiological state.',
      labelRu: 'Артериальное давление в норме',
      detailRu: 'Тонус сосудов находится в стабильном физиологическом состоянии.',
    });
  }

  // 7. Family history
  if (data.familyHistory === 'first_degree') {
    score += 5;
    factors.push({
      type: 'negative_high',
      label: 'Family history of diabetes (1st-degree relatives)',
      detail: 'Genetic predisposition means healthy lifestyle habits will yield especially high preventive returns for you.',
      labelRu: 'Сахарный диабет у близких родственников (1-я линия)',
      detailRu: 'Генетическая предрасположенность означает, что здоровые привычки дадут вам особенно высокую отдачу в профилактике.',
    });
  } else if (data.familyHistory === 'second_degree') {
    score += 3;
    factors.push({
      type: 'negative_moderate',
      label: 'Diabetes in extended relatives',
      detail: 'Hereditary factors are present, but lifestyle choices play the decisive role.',
      labelRu: 'Сахарный диабет у дальних родственников',
      detailRu: 'Наследственные факторы присутствуют, но решающую роль играет образ жизни.',
    });
  } else {
    factors.push({
      type: 'positive',
      label: 'No first-line hereditary diabetes risk',
      detail: 'Genetic risk profile is unencumbered.',
      labelRu: 'Нет наследственного риска СД по 1-й линии',
      detailRu: 'Генетический профиль не отягощен.',
    });
  }

  // 8. Sleep & smoking
  if (data.sleep.hours < 6 || data.sleep.quality === 'poor') {
    factors.push({
      type: 'negative_moderate',
      label: 'Sleep deprivation or irregular sleep',
      detail: 'Chronic sleep debt elevates cortisol and ghrelin, increasing cravings for refined carbohydrates.',
      labelRu: 'Недосыпание или нерегулярный сон',
      detailRu: 'Хронический дефицит сна повышает кортизол и грелин, усиливая тягу к простым углеводам.',
    });
  } else {
    factors.push({
      type: 'positive',
      label: 'Quality sleep 7–9 hours',
      detail: 'Promotes nocturnal tissue regeneration and normalizes morning insulin sensitivity.',
      labelRu: 'Качественный сон 7–9 часов',
      detailRu: 'Способствует ночной регенерации тканей и нормализует утреннюю чувствительность к инсулину.',
    });
  }

  if (!data.healthFactors.smoking) {
    factors.push({
      type: 'positive',
      label: 'Non-smoker',
      detail: 'Blood vessels are free from toxic spasms; capillary glucose delivery is optimal.',
      labelRu: 'Не курит',
      detailRu: 'Сосуды свободны от токсических спазмов; капиллярная доставка глюкозы оптимальна.',
    });
  }

  // Determine Risk Level
  let riskLevel: RiskLevel = 'low';
  if (score >= 15) {
    riskLevel = 'high';
  } else if (score >= 7) {
    riskLevel = 'moderate';
  } else {
    riskLevel = 'low';
  }

  return {
    ...data,
    bmi,
    riskScore: score,
    riskLevel,
    factors,
    assessedAt: new Date().toISOString(),
  };
}

export function getFactorText(factor: FactorItem, language: 'ru' | 'en' = 'ru'): { label: string; detail: string } {
  if (language === 'ru') {
    if (factor.labelRu && factor.detailRu) {
      return { label: factor.labelRu, detail: factor.detailRu };
    }
    // Fallback dictionary for legacy factors without labelRu/detailRu
    if (/Age over 45/i.test(factor.label)) {
      return { label: 'Возраст старше 45 лет', detail: 'С возрастом физиологическая утилизация глюкозы требует большего профилактического внимания.' };
    }
    if (/BMI ≥ 30/i.test(factor.label) || /Obesity/i.test(factor.label)) {
      return { label: factor.label.replace('BMI ≥ 30 (Obesity / excess weight)', 'ИМТ ≥ 30 (Ожирение / избыточный вес)'), detail: factor.detail.replace(/Your current Body Mass Index is (.*?) kg\/m²\. A gradual 5–7% weight loss significantly restores cell insulin sensitivity\./, 'Текущий индекс массы тела составляет $1 кг/м². Плавное снижение веса на 5–7% значительно восстанавливает чувствительность клеток к инсулину.') };
    }
    if (/BMI 25–29\.9/i.test(factor.label) || /Overweight/i.test(factor.label)) {
      return { label: factor.label.replace('BMI 25–29.9 (Overweight)', 'ИМТ 25–29.9 (Избыточный вес)'), detail: factor.detail.replace(/Your BMI is (.*?) kg\/m²\. Small nutritional and activity adjustments help stabilize metabolism\./, 'Ваш ИМТ — $1 кг/м². Небольшие корректировки в питании и активности помогают стабилизировать обмен веществ.') };
    }
    if (/Optimal Body Mass/i.test(factor.label)) {
      return { label: 'Оптимальный индекс массы тела (ИМТ)', detail: 'Ваш ИМТ находится в пределах здоровой физиологической нормы.' };
    }
    if (/Waist circumference above high-risk/i.test(factor.label)) {
      return { label: 'Окружность талии выше порога высокого риска', detail: 'Окружность талии указывает на накопление висцерального жира, усиливающего инсулинорезистентность.' };
    }
    if (/Moderate waist circumference/i.test(factor.label)) {
      return { label: 'Умеренное увеличение окружности талии', detail: 'Регулярные прогулки и рацион с низким гликемическим индексом быстро дают положительный эффект.' };
    }
    if (/Waist circumference in healthy/i.test(factor.label)) {
      return { label: 'Окружность талии в пределах нормы', detail: 'Нагрузка висцерального жира находится в оптимальных границах.' };
    }
    if (/Low physical activity/i.test(factor.label)) {
      return { label: 'Низкая физическая активность', detail: 'Скелетные мышцы — главный потребитель глюкозы. 20–30 минут ежедневной ходьбы активируют рецепторы GLUT-4 напрямую без избытка инсулина.' };
    }
    if (/Irregular physical activity/i.test(factor.label)) {
      return { label: 'Нерегулярная физическая активность', detail: 'Активность 1–2 раза в неделю — отличное начало. Постепенно добавьте короткие прогулки после еды в будние дни.' };
    }
    if (/Regular physical activity/i.test(factor.label)) {
      return { label: 'Регулярная физическая активность', detail: 'Регулярная мышечная работа напрямую снижает инсулинорезистентность и защищает бета-клетки поджелудочной железы.' };
    }
    if (/Frequent sugary drink/i.test(factor.label)) {
      return { label: 'Частое употребление сладких напитков', detail: 'Жидкие сахара мгновенно всасываются, вызывая резкие скачки сахара и инсулина. Замена их на воду — самый быстрый способ разгрузить метаболизм.' };
    }
    if (/Zero sugary drinks/i.test(factor.label)) {
      return { label: 'Отказ от сладких напитков', detail: 'Отказ от жидких сахаров защищает печень и сосуды от резких инсулиновых выбросов.' };
    }
    if (/Insufficient fresh vegetables/i.test(factor.label)) {
      return { label: 'Недостаток свежих овощей и клетчатки', detail: 'Растворимая клетчатка замедляет всасывание углеводов и питает микробиом кишечника.' };
    }
    if (/Daily vegetables/i.test(factor.label)) {
      return { label: 'Ежедневное употребление овощей', detail: 'Пищевые волокна сглаживают колебания уровня сахара в крови после еды.' };
    }
    if (/Elevated blood pressure/i.test(factor.label)) {
      return { label: 'Повышенное артериальное давление', detail: 'Гипертензия часто сопутствует метаболическому синдрому. Регулярный контроль защищает сосудистое русло.' };
    }
    if (/Blood pressure is well controlled/i.test(factor.label)) {
      return { label: 'Артериальное давление в норме', detail: 'Тонус сосудов находится в стабильном физиологическом состоянии.' };
    }
    if (/Family history.*1st-degree/i.test(factor.label)) {
      return { label: 'Сахарный диабет у близких родственников (1-я линия)', detail: 'Генетическая предрасположенность означает, что здоровые привычки дадут вам особенно высокую отдачу в профилактике.' };
    }
    if (/Diabetes in extended relatives/i.test(factor.label)) {
      return { label: 'Сахарный диабет у дальних родственников', detail: 'Наследственные факторы присутствуют, но решающую роль играет образ жизни.' };
    }
    if (/No first-line hereditary/i.test(factor.label)) {
      return { label: 'Нет наследственного риска СД по 1-й линии', detail: 'Генетический профиль не отягощен.' };
    }
    if (/Sleep deprivation/i.test(factor.label)) {
      return { label: 'Недосыпание или нерегулярный сон', detail: 'Хронический дефицит сна повышает кортизол и грелин, усиливая тягу к простым углеводам.' };
    }
    if (/Quality sleep/i.test(factor.label)) {
      return { label: 'Качественный сон 7–9 часов', detail: 'Способствует ночной регенерации тканей и нормализует утреннюю чувствительность к инсулину.' };
    }
    if (/Non-smoker/i.test(factor.label)) {
      return { label: 'Не курит', detail: 'Сосуды свободны от токсических спазмов; капиллярная доставка глюкозы оптимальна.' };
    }
  }
  return { label: factor.label, detail: factor.detail };
}

// ==========================================
// 30-DAY PREVENTION ROADMAP DEFINITION
// ==========================================

export const DEFAULT_ROADMAP_DAYS: RoadmapDay[] = [
  // Week 1: Hydration and Mindful Eating
  {
    dayNumber: 1,
    title: 'Glass of pure water before meals',
    description: 'Drink a glass of room-temperature water 15–20 minutes before each main meal.',
    category: 'nutrition',
    tip: 'Water gently stimulates digestive juices and eliminates false hunger often confused with thirst.',
    isCompleted: false,
  },
  {
    dayNumber: 2,
    title: '15-minute walk after lunch',
    description: 'After your lunch meal, avoid sitting still — take a calm, gentle 15-minute outdoor or indoor walk.',
    category: 'activity',
    tip: 'Light muscle movement right after eating reduces post-meal glucose peak by 15–25% without requiring excess insulin.',
    isCompleted: false,
  },
  {
    dayNumber: 3,
    title: 'Green accent on your plate',
    description: 'Add a generous handful of leafy greens, cucumbers, or zucchini to your lunch and dinner.',
    category: 'nutrition',
    tip: 'Chlorophyll and insoluble fiber create a natural gel matrix in the gut, slowing sugar uptake.',
    isCompleted: false,
  },
  {
    dayNumber: 4,
    title: 'Tea & coffee without sugar or syrups',
    description: 'Skip sugar, syrups, and honey in hot beverages for at least one full day.',
    category: 'nutrition',
    tip: 'Within 3–4 days taste buds reset, revealing the natural richness of coffee beans and tea leaves.',
    isCompleted: false,
  },
  {
    dayNumber: 5,
    title: 'Take the stairs instead of the elevator',
    description: 'Walk up 2–3 flights of stairs or park your car 300 meters farther from the entrance.',
    category: 'activity',
    tip: 'Climbing stairs activates large quadriceps and glutes — the body’s main glucose disposal depots.',
    isCompleted: false,
  },
  {
    dayNumber: 6,
    title: 'Hidden sugar detective',
    description: 'Inspect the ingredient labels of 3 common items from your fridge (sauces, yogurt, bread) for added sugars.',
    category: 'mindset',
    tip: 'Sugar often hides as dextrose, maltodextrin, concentrated fruit juice, or invert syrup.',
    isCompleted: false,
  },
  {
    dayNumber: 7,
    title: 'First weekly check-in',
    description: 'Assess your energy and digestion. Log your current weight and fasting glucose if you have a glucometer.',
    category: 'checkup',
    tip: 'The first week sets your solid foundation. Small beverage and step upgrades already unburden your pancreas.',
    isCompleted: false,
  },

  // Week 2: Movement & Glycemic Control
  {
    dayNumber: 8,
    title: 'Plate method 1/2 + 1/4 + 1/4',
    description: 'Build your lunch: 1/2 non-starchy veggies, 1/4 lean protein (fish, poultry, eggs, tofu), 1/4 whole grains.',
    category: 'nutrition',
    tip: 'This proportion mechanically guarantees satiety for 4 hours with no post-meal crashes or sleepiness.',
    isCompleted: false,
  },
  {
    dayNumber: 9,
    title: 'Dinner 3 hours before sleep',
    description: 'Finish your evening meal at least 3 hours before bed, keeping it light with protein and fiber.',
    category: 'sleep',
    tip: 'Late carb-heavy dinners block nocturnal growth hormone release and aggravate the morning dawn phenomenon.',
    isCompleted: false,
  },
  {
    dayNumber: 10,
    title: 'Whole-grain alternatives',
    description: 'Swap white polished rice or white pasta for buckwheat, quinoa, pearl barley, or brown rice.',
    category: 'nutrition',
    tip: 'Complex carbohydrates have a low glycemic index (GI < 55) and release steady energy without surges.',
    isCompleted: false,
  },
  {
    dayNumber: 11,
    title: '20 minutes of brisk walking',
    description: 'Walk at a pace where your breathing quickens but you can still hold a conversation (MET 3.5–4.0).',
    category: 'activity',
    tip: 'Moderate aerobic exercise boosts tissue oxygenation and lowers chronic low-grade systemic inflammation.',
    isCompleted: false,
  },
  {
    dayNumber: 12,
    title: 'Savory protein breakfast',
    description: 'Start your day with eggs, Greek yogurt / cottage cheese, or an omelet with veggies instead of sweet cereal.',
    category: 'nutrition',
    tip: 'Morning protein and healthy fats stabilize glucose through lunchtime, preventing late-day cravings.',
    isCompleted: false,
  },
  {
    dayNumber: 13,
    title: 'Micro-break every 45 min of sitting',
    description: 'Set a timer: stand up for 2 minutes every 45 minutes, do 10 gentle air squats or full-body stretches.',
    category: 'activity',
    tip: 'Prolonged sitting shuts down lipoprotein lipase enzymes. Short active breaks restart lipid metabolism.',
    isCompleted: false,
  },
  {
    dayNumber: 14,
    title: 'Waist circumference check',
    description: 'Use a measuring tape around your navel level at resting breath and record the number in your tracker.',
    category: 'checkup',
    tip: 'Waist size is the best early indicator of visceral liver and pancreatic fat reduction before scale changes.',
    isCompleted: false,
  },

  // Week 3: Sleep, Stress Management & Food Quality
  {
    dayNumber: 15,
    title: 'Digital detox 30 min before bed',
    description: 'Put away your smartphone, dim bright blue screens, and ventilate your bedroom to 18–20°C (64–68°F).',
    category: 'sleep',
    tip: 'Blue screen light suppresses melatonin. Deep restorative sleep restores hypothalamic insulin sensitivity.',
    isCompleted: false,
  },
  {
    dayNumber: 16,
    title: 'Delicious legumes: chickpeas or lentils',
    description: 'Include a hearty lentil soup or chickpea / black bean salad in your lunch or dinner.',
    category: 'nutrition',
    tip: 'Legumes feature the remarkable "second-meal effect": their prebiotic starches blunt glycemic spikes even at the next meal!',
    isCompleted: false,
  },
  {
    dayNumber: 17,
    title: 'Smart snack: nuts instead of cookies',
    description: 'If you feel hungry between meals, have a handful of walnuts or almonds (25–30g).',
    category: 'nutrition',
    tip: 'Nuts are rich in magnesium, zinc, and omega-3 fatty acids that protect pancreatic cell membranes.',
    isCompleted: false,
  },
  {
    dayNumber: 18,
    title: '5 minutes of diaphragmatic breathing',
    description: 'Breathe following a 4-second slow inhale and a 6-second slow exhale through pursed lips.',
    category: 'mindset',
    tip: 'Activates the parasympathetic nervous system, lowering cortisol — the stress hormone that prompts the liver to dump glucose.',
    isCompleted: false,
  },
  {
    dayNumber: 19,
    title: 'Omega-rich fish day for vascular health',
    description: 'Enjoy baked or steamed fish (salmon, trout, cod, or mackerel) with fresh seasonal vegetables.',
    category: 'nutrition',
    tip: 'Omega-3 fatty acids enhance cell membrane fluidity and suppress inflammatory cytokine activity.',
    isCompleted: false,
  },
  {
    dayNumber: 20,
    title: 'Goal: 8,000 steps today',
    description: 'Take a step toward the 8,000-step mark by choosing a scenic park walk or walking during your commute.',
    category: 'activity',
    tip: '8,000 steps provide roughly 350–400 kcal of clean metabolic expenditure and glucose disposal.',
    isCompleted: false,
  },
  {
    dayNumber: 21,
    title: '21-day habit transformation check',
    description: 'Review which habits feel natural now. Log your energy, digestion, and wellbeing in DiabaAI.',
    category: 'checkup',
    tip: '21 days is the classic neuroplasticity threshold where new taste and movement circuits solidify in the brain.',
    isCompleted: false,
  },

  // Week 4: Sustainable Long-Term Lifestyle
  {
    dayNumber: 22,
    title: 'Berries instead of bakery sweets',
    description: 'When craving a sweet touch after meals, choose 100–150g of raspberries, blueberries, or strawberries.',
    category: 'nutrition',
    tip: 'Berries are packed with polyphenols and anthocyanins with minimal sugar (only 7–10g carbs per cup).',
    isCompleted: false,
  },
  {
    dayNumber: 23,
    title: 'Watch out for dressings & sodium',
    description: 'Dress salads with extra virgin olive oil and fresh lemon juice instead of store-bought creamy sauces.',
    category: 'nutrition',
    tip: 'Commercial dressings often contain 15–20% added high-fructose corn syrup and excess sodium causing fluid retention.',
    isCompleted: false,
  },
  {
    dayNumber: 24,
    title: 'Bodyweight strength session',
    description: 'Perform a simple set: 15 bodyweight squats, 10 wall or counter push-ups, and a 30-second plank.',
    category: 'activity',
    tip: 'Strength training builds and maintains lean muscle mass — the body’s primary metabolic engine.',
    isCompleted: false,
  },
  {
    dayNumber: 25,
    title: 'Meal planning 2 days ahead',
    description: 'Decide in advance what you will eat tomorrow and the next day to prevent impulse fast-food choices.',
    category: 'mindset',
    tip: 'Shopping on an empty stomach without a plan leads to high-glycemic convenience foods.',
    isCompleted: false,
  },
  {
    dayNumber: 26,
    title: '20-minute evening stroll',
    description: 'Enjoy a relaxing evening stroll in fresh air after dinner before beginning your wind-down routine.',
    category: 'activity',
    tip: 'Lowers overnight glycemic levels and naturally supports circadian melatonin release.',
    isCompleted: false,
  },
  {
    dayNumber: 27,
    title: 'Laboratory check-list preparation',
    description: 'Review and log your latest lab values (fasting glucose, HbA1c, lipid panel) in the Lab Profile section.',
    category: 'checkup',
    tip: 'Objective clinical numbers give tangible confirmation of your daily lifestyle improvements.',
    isCompleted: false,
  },
  {
    dayNumber: 28,
    title: 'Doctor consultation notes',
    description: 'Prepare your diary metrics and lab trends for your periodic checkup with your primary physician or endocrinologist.',
    category: 'checkup',
    tip: 'Your doctor will assess your positive progress and tailor personalized preventive recommendations.',
    isCompleted: false,
  },
  {
    dayNumber: 29,
    title: 'Monthly progress milestone',
    description: 'Compare your current weight, waist size, and daily energy with your starting baseline from 30 days ago.',
    category: 'mindset',
    tip: 'You have proven that diabetes prevention is not restrictive deprivation, but sustainable vitality.',
    isCompleted: false,
  },
  {
    dayNumber: 30,
    title: 'Final Milestone: Retake prevention test',
    description: 'Retake the FINDRISC risk assessment and receive an updated AI analysis of your restored metabolic profile!',
    category: 'checkup',
    tip: 'Congratulations on completing the 30-Day Roadmap! Your body has received powerful metabolic protection and reset.',
    isCompleted: false,
  },
];

export const ROADMAP_TRANSLATIONS_RU: Record<number, { title: string; description: string; tip: string }> = {
  1: {
    title: 'Стакан чистой воды перед едой',
    description: 'Выпивайте стакан воды комнатной температуры за 15–20 минут до каждого основного приема пищи.',
    tip: 'Вода мягко стимулирует пищеварительные соки и устраняет ложный голод, который часто путают с жаждой.',
  },
  2: {
    title: '15-минутная прогулка после обеда',
    description: 'После обеда не оставайтесь сидеть — совершите спокойную 15-минутную прогулку на свежем воздухе или в помещении.',
    tip: 'Легкая работа мышц сразу после еды снижает постпрандиальный пик глюкозы на 15–25% без лишней потребности в инсулине.',
  },
  3: {
    title: 'Зеленый акцент на вашей тарелке',
    description: 'Добавьте щедрую горсть листовой зелени, огурцов или кабачков к обеду и ужину (правило 1/2 тарелки).',
    tip: 'Хлорофилл и нерастворимая клетчатка создают естественный гелевый барьер в кишечнике, замедляя усвоение сахаров.',
  },
  4: {
    title: 'Чай и кофе без сахара и сиропов',
    description: 'Откажитесь от сахара, сиропов и меда в горячих напитках хотя бы на один полный день.',
    tip: 'Уже через 3–4 дня вкусовые рецепторы перезагружаются, раскрывая естественный богатый вкус кофе и чая.',
  },
  5: {
    title: 'Лестница вместо лифта',
    description: 'Поднимитесь на 2–3 этажа пешком или припаркуйте машину на 300 метров дальше от входа.',
    tip: 'Подъем по лестнице активирует крупные квадрицепсы и ягодичные мышцы — главные депо утилизации глюкозы в теле.',
  },
  6: {
    title: 'Детектив скрытого сахара',
    description: 'Изучите этикетки 3 привычных продуктов из холодильника (соусы, йогурты, хлеб) на наличие добавленного сахара.',
    tip: 'Сахар часто маскируется под декстрозу, мальтодекстрин, концентрат фруктового сока или инвертный сироп.',
  },
  7: {
    title: 'Первый недельный чек-ин',
    description: 'Оцените уровень энергии и пищеварение. Зафиксируйте текущий вес и утреннюю глюкозу натощак.',
    tip: 'Первая неделя создала прочный фундамент. Коррекция напитков и шагов уже разгружает поджелудочную железу.',
  },
  8: {
    title: 'Метод тарелки 1/2 + 1/4 + 1/4',
    description: 'Соберите обед: 1/2 некрахмалистые овощи, 1/4 нежирный белок (рыба, птица, яйца, тофу), 1/4 цельнозерновые сложные углеводы.',
    tip: 'Такая пропорция механически гарантирует сытость на 4 часа без чувства тяжести и скачков глюкозы.',
  },
  9: {
    title: 'Ужин за 3 часа до сна',
    description: 'Завершите вечерний прием пищи минимум за 3 часа до сна, сделав его легким с акцентом на белок и клетчатку.',
    tip: 'Поздний углеводный ужин блокирует ночной выброс гормона роста и провоцирует феномен «утренней зари».',
  },
  10: {
    title: 'Цельнозерновые альтернативы',
    description: 'Замените белый шлифованный рис или макароны высшего сорта на гречку, киноа, перловку или бурый рис.',
    tip: 'Сложные углеводы имеют низкий гликемический индекс (ГИ < 55) и обеспечивают ровную энергию без всплесков.',
  },
  11: {
    title: '20 минут бодрой ходьбы',
    description: 'Идите в темпе, при котором дыхание учащается, но вы можете спокойно поддерживать разговор (МЕТ 3.5–4.0).',
    tip: 'Умеренная аэробная нагрузка улучшает оксигенацию тканей и снижает уровень хронического низкоинтенсивного воспаления.',
  },
  12: {
    title: 'Сытный белковый завтрак',
    description: 'Начните день с яиц, греческого йогурта, творога или омлета с зеленью вместо сладких хлопьев или выпечки.',
    tip: 'Утренний белок и полезные жиры стабилизируют уровень сахара до самого обеда, предотвращая вечернюю тягу к сладкому.',
  },
  13: {
    title: 'Микро-разминка каждые 45 минут сидения',
    description: 'Поставьте таймер: встаньте на 2 минуты каждые 45 минут, сделайте 10 мягких приседаний или потянитесь всем телом.',
    tip: 'Длительное сидение выключает ферменты липопротеинлипазы. Короткие активные паузы перезапускают обмен жиров.',
  },
  14: {
    title: 'Контрольный замер талии',
    description: 'Измерьте сантиметровой лентой окружность талии на уровне пупка на свободном выдохе и запишите результат.',
    tip: 'Объем талии — лучший ранний индикатор уменьшения висцерального жира в печени еще до заметных изменений на весах.',
  },
  15: {
    title: 'Цифровой детокс за 30 минут до сна',
    description: 'Отложите смартфон, приглушите яркие синие экраны и проветрите спальню до комфортных 18–20°C.',
    tip: 'Синий свет экранов подавляет мелатонин. Глубокий восстанавливающий сон восстанавливает чувствительность гипоталамуса к инсулину.',
  },
  16: {
    title: 'Вкусные бобовые: чечевица или нут',
    description: 'Включите сытный чечевичный суп или салат с нутом/фасолью в свой обед или ужин.',
    tip: 'Бобовые обладают уникальным эффектом «второго приема пищи»: их пребиотическая клетчатка сглаживает скачки сахара даже в следующий прием пищи!',
  },
  17: {
    title: 'Умный перекус: орехи вместо печенья',
    description: 'Если между приемами пищи возник голод, съешьте горсть грецких орехов или миндаля (25–30 г).',
    tip: 'Орехи богаты магнием, цинком и омега-кислотами, защищающими мембраны клеток поджелудочной железы.',
  },
  18: {
    title: '5 минут диафрагмального дыхания',
    description: 'Подышите по схеме: 4 секунды плавный вдох носом, 6 секунд медленный выдох через слегка сжатые губы.',
    tip: 'Активирует парасимпатическую нервную систему, снижая уровень кортизола — гормона стресса, заставляющего печень выбрасывать глюкозу.',
  },
  19: {
    title: 'Рыбный день для здоровья сосудов',
    description: 'Приготовьте запеченную или паровую рыбу (лосось, форель, судак, треска или скумбрия) со свежими овощами.',
    tip: 'Омега-3 жирные кислоты улучшают пластичность клеточных мембран и подавляют активность провоспалительных цитокинов.',
  },
  20: {
    title: 'Цель: 8 000 шагов за день',
    description: 'Сделайте шаг к отметке 8 000 шагов, выбрав живописный маршрут по парку или пройдя часть пути с работы пешком.',
    tip: '8 000 шагов обеспечивают около 350–400 ккал чистого метаболического расхода и эффективной утилизации лишней глюкозы.',
  },
  21: {
    title: 'Итоги 21 дня: трансформация привычек',
    description: 'Оцените, какие привычки уже вошли в естественный ритм. Зафиксируйте энергию, пищеварение и самочувствие в приложении.',
    tip: '21 день — классический рубеж нейропластичности, когда новые пищевые и двигательные паттерны закрепляются в головном мозге.',
  },
  22: {
    title: 'Ягоды вместо выпечки и десертов',
    description: 'Когда после еды хочется сладкого акцента, выберите 100–150 г малины, черники, голубики или клубники.',
    tip: 'Ягоды богаты полифенолами и антоцианами при минимальном содержании сахара (всего 7–10 г углеводов на порцию).',
  },
  23: {
    title: 'Внимание к соусам и соли',
    description: 'Заправляйте салаты нерафинированным оливковым маслом и лимонным соком вместо покупных майонезных соусов.',
    tip: 'Промышленные заправки часто содержат до 15–20% скрытого сахара и избыток натрия, вызывающего скрытую задержку жидкости.',
  },
  24: {
    title: 'Силовая мини-тренировка с весом тела',
    description: 'Выполните простой комплекс: 15 приседаний, 10 отжиманий от стены или стола и планку на 30 секунд.',
    tip: 'Силовые нагрузки укрепляют мышечную массу — основной метаболический двигатель нашего организма.',
  },
  25: {
    title: 'Планирование меню на 2 дня вперед',
    description: 'Продумайте заранее, что будете есть завтра и послезавтра, чтобы избежать спонтанного выбора фастфуда.',
    tip: 'Поход в магазин на голодный желудок без продуманного списка ведет к покупке продуктов с высоким гликемическим индексом.',
  },
  26: {
    title: '20 минут вечерней прогулки на свежем воздухе',
    description: 'Совершите расслабляющую вечернюю прогулку после ужина перед тем, как готовиться ко сну.',
    tip: 'Снижает ночной уровень сахара в крови и естественным путем поддерживает выработку циркадного мелатонина.',
  },
  27: {
    title: 'Подготовка к лабораторному чек-апу',
    description: 'Проверьте и внесите актуальные анализы (глюкоза натощак, HbA1c, липидный профиль) в раздел лабораторного профиля.',
    tip: 'Объективные клинические показатели наглядно подтверждают пользу ваших ежедневных здоровых изменений.',
  },
  28: {
    title: 'Заметки к консультации с врачом',
    description: 'Подготовьте свои показатели и динамику анализов за месяц для планового визита к терапевту или эндокринологу.',
    tip: 'Врач оценит положительную динамику и скорректирует персональные профилактические рекомендации.',
  },
  29: {
    title: 'Месячный рубеж: сравнение результатов',
    description: 'Сравните текущий вес, объем талии и самочувствие с исходными данными начала 30-дневного пути.',
    tip: 'Вы доказали, что профилактика диабета — это не жесткие ограничения, а возвращение естественной энергии и здоровья.',
  },
  30: {
    title: 'Финальный рубеж: повторный тест FINDRISC',
    description: 'Пройдите повторную оценку рисков FINDRISC и получите обновленный ИИ-анализ вашего восстановившегося метаболического профиля!',
    tip: 'Поздравляем с прохождением 30-дневного маршрута! Ваш организм получил мощную защиту и метаболическую перезагрузку.',
  },
};

export function getLocalizedRoadmapDay(day: RoadmapDay, language: 'ru' | 'en' = 'ru'): RoadmapDay {
  if (language === 'ru') {
    const ru = ROADMAP_TRANSLATIONS_RU[day.dayNumber];
    if (ru) {
      return {
        ...day,
        title: day.titleRu || ru.title,
        description: day.descriptionRu || ru.description,
        tip: day.tipRu || ru.tip,
      };
    }
  }
  return day;
}

// ==========================================
// DAILY 3 STEPS DEFAULT GENERATOR
// ==========================================

export function getTodayThreeSteps(): DailyStepItem[] {
  const todayKey = new Date().toISOString().split('T')[0];
  const saved = localStorage.getItem(`${STORAGE_KEYS.DAILY_STEPS}_${todayKey}`);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      // ignore
    }
  }

  const defaultSteps: DailyStepItem[] = [
    {
      id: 'step_1_water',
      title: 'Drink pure water instead of sugary beverages',
      description: 'Choose sparkling or flat water, or unsweetened tea instead of soda, juice, or sweetened lattes.',
      category: 'nutrition',
      isCompleted: false,
    },
    {
      id: 'step_2_walk',
      title: '20–30 minutes of active walking',
      description: 'Continuous moderate brisk walk outdoors or on a walking pad.',
      category: 'activity',
      isCompleted: false,
    },
    {
      id: 'step_3_veggies',
      title: 'Add fresh veggies to a main meal',
      description: 'Fill half your plate with fresh greens, salad, steamed broccoli, or crunchy vegetables.',
      category: 'nutrition',
      isCompleted: false,
    },
  ];

  return defaultSteps;
}

export function saveTodayThreeSteps(steps: DailyStepItem[]) {
  const todayKey = new Date().toISOString().split('T')[0];
  try {
    localStorage.setItem(`${STORAGE_KEYS.DAILY_STEPS}_${todayKey}`, JSON.stringify(steps));
  } catch (e) {
    console.warn('Could not save daily steps:', e);
  }
}

// ==========================================
// ROADMAP HELPERS
// ==========================================

export function loadRoadmap(): RoadmapDay[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ROADMAP);
    if (saved) {
      const parsed: RoadmapDay[] = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length === 30) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Could not load roadmap:', e);
  }
  return DEFAULT_ROADMAP_DAYS;
}

export function saveRoadmap(days: RoadmapDay[]) {
  try {
    localStorage.setItem(STORAGE_KEYS.ROADMAP, JSON.stringify(days));
  } catch (e) {
    console.warn('Could not save roadmap:', e);
  }
}

export function toggleRoadmapDay(dayNumber: number): RoadmapDay[] {
  const days = loadRoadmap();
  const updated = days.map((d) => {
    if (d.dayNumber === dayNumber) {
      const nextCompleted = !d.isCompleted;
      return {
        ...d,
        isCompleted: nextCompleted,
        completedAt: nextCompleted ? new Date().toISOString() : undefined,
      };
    }
    return d;
  });
  saveRoadmap(updated);
  return updated;
}

// ==========================================
// LAB RECORDS STORAGE & EVALUATION
// ==========================================

const DEMO_PREDIABETES_IDS = new Set([
  'lab_seed_1', 'lab_seed_2',
  'prog_1', 'prog_2', 'prog_3', 'prog_4', 'prog_5', 'prog_6'
]);

export const DEFAULT_LAB_RECORDS: LabRecord[] = [];

export function loadLabRecords(): LabRecord[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.LABS);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter((r: LabRecord) => r.date >= '2026-07-30' && !DEMO_PREDIABETES_IDS.has(r.id));
      }
    }
  } catch (e) {
    console.warn('Could not load lab records:', e);
  }
  return [];
}

export function saveLabRecords(records: LabRecord[]) {
  try {
    const filtered = records.filter((r) => r.date >= '2026-07-30' && !DEMO_PREDIABETES_IDS.has(r.id));
    localStorage.setItem(STORAGE_KEYS.LABS, JSON.stringify(filtered));
  } catch (e) {
    console.warn('Could not save lab records:', e);
  }
}

export interface LabFieldEvaluation {
  status: 'optimal' | 'attention' | 'high';
  badge: string;
  reference: string;
  comment: string;
}

export function evaluateLabField(
  field: keyof LabRecord,
  value: number,
  gender: 'male' | 'female' = 'male',
  language: 'ru' | 'en' = 'ru'
): LabFieldEvaluation {
  const isRu = language === 'ru';
  switch (field) {
    case 'fastingGlucose':
      if (value < 5.6) {
        return {
          status: 'optimal',
          badge: isRu ? 'Оптимально' : 'Optimal',
          reference: '< 5.6 mmol/L',
          comment: isRu
            ? 'Глюкоза натощак находится в пределах здоровой нормы.'
            : 'Fasting glucose is within the healthy optimal range.',
        };
      }
      if (value <= 6.9) {
        return {
          status: 'attention',
          badge: isRu ? 'Погранично' : 'Borderline',
          reference: '5.6–6.9 mmol/L',
          comment: isRu
            ? 'Повышенная глюкоза натощак (зона преддиабета). Рекомендуется обсудить с врачом.'
            : 'Elevated fasting glucose. Recommended to discuss with your doctor.',
        };
      }
      return {
        status: 'high',
        badge: isRu ? 'Повышено' : 'Elevated',
        reference: '≥ 7.0 mmol/L',
        comment: isRu
          ? 'Существенно повышено. Пожалуйста, проконсультируйтесь с лечащим врачом.'
          : 'Significantly elevated. Please consult your physician for evaluation.',
      };

    case 'hba1c':
      if (value < 5.7) {
        return {
          status: 'optimal',
          badge: isRu ? 'Оптимально' : 'Optimal',
          reference: '< 5.7 %',
          comment: isRu
            ? 'Средний уровень глюкозы за 3 месяца в пределах здоровой нормы.'
            : '3-month average blood glucose is in the normal healthy range.',
        };
      }
      if (value <= 6.4) {
        return {
          status: 'attention',
          badge: isRu ? 'Зона преддиабета' : 'Prediabetes Risk',
          reference: '5.7–6.4 %',
          comment: isRu
            ? 'HbA1c отражает преддиабетический диапазон. Полностью обратимо при коррекции привычек.'
            : 'HbA1c reflects prediabetes range. Reversible with targeted lifestyle changes.',
        };
      }
      return {
        status: 'high',
        badge: isRu ? 'Повышено' : 'Elevated',
        reference: '≥ 6.5 %',
        comment: isRu
          ? 'Требует врачебного контроля. Обратитесь к терапевту или эндокринологу.'
          : 'Requires medical review. Consult your physician.',
      };

    case 'postprandialGlucose':
      if (value < 7.8) {
        return {
          status: 'optimal',
          badge: isRu ? 'Оптимально' : 'Optimal',
          reference: '< 7.8 mmol/L',
          comment: isRu
            ? 'Постпрандиальный ответ здоровый и эффективный.'
            : 'Post-meal glycemic response is healthy and efficient.',
        };
      }
      if (value <= 11.0) {
        return {
          status: 'attention',
          badge: isRu ? 'Погранично' : 'Borderline',
          reference: '7.8–11.0 mmol/L',
          comment: isRu
            ? 'Нарушение толерантности к глюкозе. Регулярные прогулки после еды снижают этот пик.'
            : 'Impaired glucose tolerance. Consider post-meal walks and fiber.',
        };
      }
      return {
        status: 'high',
        badge: isRu ? 'Повышено' : 'Elevated',
        reference: '> 11.0 mmol/L',
        comment: isRu
          ? 'Глюкоза после еды превышает целевые рамки. Проконсультируйтесь с врачом.'
          : 'Post-meal glucose exceeds target. Consult your healthcare provider.',
      };

    case 'totalCholesterol':
      if (value < 5.0) {
        return {
          status: 'optimal',
          badge: isRu ? 'Оптимально' : 'Optimal',
          reference: '< 5.0 mmol/L',
          comment: isRu
            ? 'Общий холестерин в пределах целевой нормы.'
            : 'Total cholesterol is within target limits.',
        };
      }
      return {
        status: 'attention',
        badge: isRu ? 'Повышено' : 'Elevated',
        reference: '≥ 5.0 mmol/L',
        comment: isRu
          ? 'Повышенный общий холестерин. Полезно оценить баланс фракций липидов.'
          : 'Elevated total cholesterol. Useful to review lipid balance.',
      };

    case 'ldl':
      if (value < 3.0) {
        return {
          status: 'optimal',
          badge: isRu ? 'Оптимально' : 'Optimal',
          reference: '< 3.0 mmol/L',
          comment: isRu
            ? 'Холестерин ЛПНП («плохой») на оптимальном уровне.'
            : 'LDL ("bad") cholesterol is at optimal levels.',
        };
      }
      return {
        status: 'attention',
        badge: isRu ? 'Повышено' : 'Elevated',
        reference: '≥ 3.0 mmol/L',
        comment: isRu
          ? 'Повышенный ЛПНП. Увеличьте долю растворимой клетчатки и ненасыщенных жиров.'
          : 'Elevated LDL. Consider increasing soluble fiber and unsaturated fats.',
      };

    case 'hdl':
      const minHdl = gender === 'female' ? 1.2 : 1.0;
      if (value >= minHdl) {
        return {
          status: 'optimal',
          badge: isRu ? 'Оптимально' : 'Optimal',
          reference: `> ${minHdl} mmol/L`,
          comment: isRu
            ? 'Холестерин ЛПВП («хороший») эффективно защищает сосудистую стенку.'
            : 'HDL ("good") cholesterol effectively protects vascular endothelium.',
        };
      }
      return {
        status: 'attention',
        badge: isRu ? 'Снижен' : 'Low',
        reference: `< ${minHdl} mmol/L`,
        comment: isRu
          ? 'Субоптимальный уровень ЛПВП. Аэробная активность помогает повысить уровень полезного холестерина.'
          : 'Sub-optimal HDL. Aerobic exercise helps elevate protective HDL.',
      };

    case 'triglycerides':
      if (value < 1.7) {
        return {
          status: 'optimal',
          badge: isRu ? 'Оптимально' : 'Optimal',
          reference: '< 1.7 mmol/L',
          comment: isRu ? 'Уровень триглицеридов оптимален.' : 'Triglyceride levels are optimal.',
        };
      }
      return {
        status: 'attention',
        badge: isRu ? 'Повышено' : 'Elevated',
        reference: '≥ 1.7 mmol/L',
        comment: isRu
          ? 'Повышенные триглицериды часто сигнализируют о печеночной инсулинорезистентности.'
          : 'Elevated triglycerides often signal hepatic insulin resistance.',
      };

    default:
      return {
        status: 'optimal',
        badge: isRu ? 'В норме' : 'Normal',
        reference: '—',
        comment: isRu ? 'В пределах референсных значений.' : 'Within reference range.',
      };
  }
}

// ==========================================
// PROGRESS HISTORY (DYNAMICS)
// ==========================================

export const DEFAULT_PROGRESS_HISTORY: ProgressHistoryPoint[] = [];

export function loadProgressHistory(): ProgressHistoryPoint[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.PROGRESS);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed.filter((p: ProgressHistoryPoint) => p.date >= '2026-07-30' && !DEMO_PREDIABETES_IDS.has(p.id));
      }
    }
  } catch (e) {
    console.warn('Could not load progress history:', e);
  }
  return [];
}

export function saveProgressHistory(points: ProgressHistoryPoint[]) {
  try {
    const filtered = points.filter((p) => p.date >= '2026-07-30' && !DEMO_PREDIABETES_IDS.has(p.id));
    localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(filtered));
  } catch (e) {
    console.warn('Could not save progress history:', e);
  }
}

// ==========================================
// GOALS & MILESTONES
// ==========================================

export const DEFAULT_PREVENTION_GOALS: PrediabetesGoal[] = [
  {
    id: 'goal_activity',
    title: 'Increase Daily Physical Activity',
    category: 'activity',
    targetValue: '7,500 steps/day',
    currentValue: '5,840 steps/day',
    stages: [
      { week: 1, target: '5,000 steps daily', isCompleted: true },
      { week: 2, target: '6,000 steps daily', isCompleted: true },
      { week: 3, target: '7,000 steps daily', isCurrent: true },
      { week: 4, target: '7,500+ steps daily' },
    ],
    isActive: true,
  },
  {
    id: 'goal_sugar_drinks',
    title: 'Cut Down Sugary Drinks',
    category: 'sugar_drinks',
    targetValue: '0 sugary beverages per week',
    currentValue: '1–2 per week',
    stages: [
      { week: 1, target: 'Max 3 sugary drinks per week', isCompleted: true },
      { week: 2, target: 'Max 1–2 per week', isCurrent: true },
      { week: 3, target: 'Full replacement with water, sparkling water, or herbal tea' },
      { week: 4, target: 'Solidify zero-liquid-sugar habit' },
    ],
    isActive: true,
  },
  {
    id: 'goal_sleep',
    title: 'Optimize Sleep Hygiene',
    category: 'sleep',
    targetValue: '7–8 hours uninterrupted rest',
    currentValue: '6.5 hours',
    stages: [
      { week: 1, target: 'Consistent bedtime within ±30 minutes', isCompleted: true },
      { week: 2, target: 'No screens 30 min before sleep', isCurrent: true },
      { week: 3, target: 'Bedroom temperature 19°C (66°F) and blackout curtains' },
      { week: 4, target: 'Stable 7.5 hours nightly rest' },
    ],
    isActive: true,
  },
  {
    id: 'goal_weight',
    title: 'Gradual Weight Management',
    category: 'weight',
    targetValue: '−5% to −7% body weight gradually',
    currentValue: '−2.7 kg over 4 weeks',
    stages: [
      { week: 1, target: 'Weigh in once weekly in the morning fasting', isCompleted: true },
      { week: 2, target: 'Plate rule 1/2 vegetables at lunch and dinner', isCurrent: true },
      { week: 3, target: 'No late-night snacks after 8:00 PM' },
      { week: 4, target: 'Comfortable caloric balance without extreme diets' },
    ],
    isActive: true,
  },
];

export function loadPreventionGoals(): PrediabetesGoal[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.GOALS);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.warn('Could not load goals:', e);
  }
  return DEFAULT_PREVENTION_GOALS;
}

export function savePreventionGoals(goals: PrediabetesGoal[]) {
  try {
    localStorage.setItem(STORAGE_KEYS.GOALS, JSON.stringify(goals));
  } catch (e) {
    console.warn('Could not save goals:', e);
  }
}

// ==========================================
// ACHIEVEMENTS
// ==========================================

export const DEFAULT_PREVENTION_ACHIEVEMENTS: PreventionAchievement[] = [
  {
    id: 'ach_7_days_act',
    title: '7 Days of Activity',
    description: 'Daily walks of at least 20 minutes for a full week',
    iconName: 'Footprints',
    isUnlocked: true,
    unlockedAt: '2026-08-10',
  },
  {
    id: 'ach_10k_steps',
    title: '10,000 Steps Achieved',
    description: 'Reached 10,000 steps in a single day',
    iconName: 'Flame',
    isUnlocked: true,
    unlockedAt: '2026-08-18',
  },
  {
    id: 'ach_no_sugar_drinks',
    title: '7 Days Free of Liquid Sugars',
    description: 'Full replacement of sodas and juices with pure water and herbal tea',
    iconName: 'Droplet',
    isUnlocked: true,
    unlockedAt: '2026-08-25',
  },
  {
    id: 'ach_30_days_diary',
    title: '30-Day Prevention Streak',
    description: 'Consistent daily tracking of meals, steps, and wellness markers',
    iconName: 'CalendarCheck',
    isUnlocked: false,
  },
  {
    id: 'ach_first_checkup',
    title: 'First Lab Checkup Logged',
    description: 'Entered laboratory fasting glucose and HbA1c metrics',
    iconName: 'FileBadge',
    isUnlocked: true,
    unlockedAt: '2026-08-05',
  },
  {
    id: 'ach_daily_trio',
    title: 'Daily Micro-Trio Master',
    description: 'Completed all 3 daily micro-steps for optimal glycemic response',
    iconName: 'Sparkles',
    isUnlocked: true,
    unlockedAt: '2026-09-01',
  },
];

export function loadPreventionAchievements(): PreventionAchievement[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ACHIEVEMENTS);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.warn('Could not load achievements:', e);
  }
  return DEFAULT_PREVENTION_ACHIEVEMENTS;
}

// ==========================================
// WEEKLY AI PROGRESS REPORT
// ==========================================

export function generateWeeklyReport(history: ProgressHistoryPoint[]): WeeklyPreventionReport {
  return {
    weekPeriod: 'Last 7 Days (Aug 30 — Sep 06, 2026)',
    activityChangePct: 18,
    avgSteps: 5840,
    sugarDrinksReductionTimes: 3,
    weightChangeKg: -0.4,
    positives: [
      'Average daily physical activity increased by +18% compared to previous week.',
      'Successfully replaced sugary drinks and sodas with water 3 times this week.',
      'Fasting blood glucose stabilized in the 5.3–5.5 mmol/L range.',
      'Gradual weight drop of 0.4 kg achieved comfortably without strict restrictions.',
    ],
    watchOuts: [
      'On Wednesday and Friday sleep duration was under 6.5 hours — focus on earlier evening wind-down.',
      'Weekend dinners had lower fiber content — remember to add leafy greens or vegetables.',
    ],
    nextWeekTips: [
      'Try adding a 10-minute brisk walk right after lunch.',
      'Gradually increase your daily step target to 6,500 steps.',
      'Choose whole-grain or sourdough bread with seeds (GI under 50).',
    ],
  };
}

// ==========================================
// ASSESSMENT STORAGE
// ==========================================

export function loadSavedAssessment(): RiskAssessmentData | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ASSESSMENT);
    if (saved) {
      const parsed: RiskAssessmentData = JSON.parse(saved);
      if (parsed && typeof parsed.age === 'number' && typeof parsed.height === 'number') {
        // Safe migration: re-run calculation with existing user inputs to guarantee English factors and labels
        const recalc = calculateRiskAssessment(parsed);
        return {
          ...parsed,
          bmi: recalc.bmi,
          riskScore: recalc.riskScore,
          riskLevel: recalc.riskLevel,
          factors: recalc.factors,
        };
      }
      return parsed;
    }
  } catch (e) {
    console.warn('Could not load assessment:', e);
  }
  return null;
}

export function saveAssessment(data: RiskAssessmentData) {
  try {
    localStorage.setItem(STORAGE_KEYS.ASSESSMENT, JSON.stringify(data));
  } catch (e) {
    console.warn('Could not save assessment:', e);
  }
}

// ==========================================
// UNIFIED GETTERS & PREDIABETES GOAL
// ==========================================

export interface PreventionTaskItem {
  id: string;
  text: string;
  completed: boolean;
  category: 'activity' | 'nutrition' | 'sleep';
}

export interface PreventionGoal {
  initialWeight: number;
  currentWeight: number;
  targetWeight: number;
  initialWaist: number;
  currentWaist: number;
  dailyStepsTarget: number;
  todayTasks: PreventionTaskItem[];
}

export const CANONICAL_TASK_TEMPLATES: Record<string, { text: string; textRu: string; category: 'activity' | 'nutrition' | 'sleep' }> = {
  task_1: {
    text: '10–15 min calm walk after lunch',
    textRu: 'Спокойная прогулка 10–15 минут после обеда',
    category: 'activity',
  },
  task_2: {
    text: 'Add a portion of leafy greens or vegetables to dinner (1/2 plate rule)',
    textRu: 'Добавить порцию зелени или овощей к ужину (правило 1/2 тарелки)',
    category: 'nutrition',
  },
  task_3: {
    text: 'Put smartphone away 30 min before bed and sleep before 11:30 PM',
    textRu: 'Убрать смартфон за 30 мин до сна и лечь до 23:30',
    category: 'sleep',
  },
};

export function getTaskLocalizedText(task: PreventionTaskItem, language: 'ru' | 'en' = 'ru'): string {
  const isRu = language === 'ru';
  const canonical = CANONICAL_TASK_TEMPLATES[task.id];
  if (canonical) {
    return isRu ? canonical.textRu : canonical.text;
  }
  if (task.id === 'task_1') return isRu ? 'Спокойная прогулка 10–15 минут после обеда' : '10–15 min calm walk after lunch';
  if (task.id === 'task_2') return isRu ? 'Добавить порцию зелени или овощей к ужину (правило 1/2 тарелки)' : 'Add a portion of leafy greens or vegetables to dinner (1/2 plate rule)';
  if (task.id === 'task_3') return isRu ? 'Убрать смартфон за 30 мин до сна и лечь до 23:30' : 'Put smartphone away 30 min before bed and sleep before 11:30 PM';

  if (/прогулк/i.test(task.text) || /walk/i.test(task.text)) {
    return isRu ? 'Спокойная прогулка 10–15 минут после обеда' : '10–15 min calm walk after lunch';
  }
  if (/зелен|овощ|тарелк/i.test(task.text) || /vegetable|green/i.test(task.text)) {
    return isRu ? 'Добавить порцию зелени или овощей к ужину (правило 1/2 тарелки)' : 'Add a portion of leafy greens or vegetables to dinner (1/2 plate rule)';
  }
  if (/смартфон|сна|спать/i.test(task.text) || /sleep|phone/i.test(task.text)) {
    return isRu ? 'Убрать смартфон за 30 мин до сна и лечь до 23:30' : 'Put smartphone away 30 min before bed and sleep before 11:30 PM';
  }

  return task.text;
}

export const DEFAULT_PREVENTION_GOAL: PreventionGoal = {
  initialWeight: 84.0,
  currentWeight: 81.8,
  targetWeight: 78.0, // ~7% reduction
  initialWaist: 94,
  currentWaist: 91,
  dailyStepsTarget: 7500,
  todayTasks: [
    {
      id: 'task_1',
      text: '10–15 min calm walk after lunch',
      completed: true,
      category: 'activity',
    },
    {
      id: 'task_2',
      text: 'Add a portion of leafy greens or vegetables to dinner (1/2 plate rule)',
      completed: false,
      category: 'nutrition',
    },
    {
      id: 'task_3',
      text: 'Put smartphone away 30 min before bed and sleep before 11:30 PM',
      completed: false,
      category: 'sleep',
    },
  ],
};

export const getAssessment = loadSavedAssessment;
export const getLabRecords = loadLabRecords;
export const getRoadmap = loadRoadmap;

export function filterValidRecords(records: LabRecord[]): LabRecord[] {
  return records.filter((r) => r.date >= '2026-07-30');
}

export function getGoal(): PreventionGoal {
  try {
    const saved = localStorage.getItem('diaba_prediabetes_single_goal_v1');
    if (saved) {
      const parsed: PreventionGoal = JSON.parse(saved);
      if (parsed && Array.isArray(parsed.todayTasks)) {
        let hasChanges = false;
        const migratedTasks: PreventionTaskItem[] = parsed.todayTasks.map((t) => {
          const canonical = CANONICAL_TASK_TEMPLATES[t.id];
          let nextText = t.text;
          let nextCategory = t.category;

          if (canonical) {
            // Keep text as-is if matches canonical Russian or English, or update category if needed
            if (t.category !== canonical.category) {
              nextCategory = canonical.category;
              hasChanges = true;
            }
          }

          return {
            id: t.id,
            text: nextText,
            completed: Boolean(t.completed), // Preserve user's completion status strictly
            category: nextCategory,
          };
        });

        const safeGoal: PreventionGoal = {
          initialWeight: typeof parsed.initialWeight === 'number' ? parsed.initialWeight : DEFAULT_PREVENTION_GOAL.initialWeight,
          currentWeight: typeof parsed.currentWeight === 'number' ? parsed.currentWeight : DEFAULT_PREVENTION_GOAL.currentWeight,
          targetWeight: typeof parsed.targetWeight === 'number' ? parsed.targetWeight : DEFAULT_PREVENTION_GOAL.targetWeight,
          initialWaist: typeof parsed.initialWaist === 'number' ? parsed.initialWaist : DEFAULT_PREVENTION_GOAL.initialWaist,
          currentWaist: typeof parsed.currentWaist === 'number' ? parsed.currentWaist : DEFAULT_PREVENTION_GOAL.currentWaist,
          dailyStepsTarget: typeof parsed.dailyStepsTarget === 'number' ? parsed.dailyStepsTarget : DEFAULT_PREVENTION_GOAL.dailyStepsTarget,
          todayTasks: migratedTasks.length > 0 ? migratedTasks : DEFAULT_PREVENTION_GOAL.todayTasks,
        };

        if (hasChanges) {
          saveGoal(safeGoal);
        }
        return safeGoal;
      }
    }
  } catch (e) {
    console.warn('Could not load prevention goal:', e);
  }
  return DEFAULT_PREVENTION_GOAL;
}

export function saveGoal(goal: PreventionGoal) {
  try {
    localStorage.setItem('diaba_prediabetes_single_goal_v1', JSON.stringify(goal));
  } catch (e) {
    console.warn('Could not save prevention goal:', e);
  }
}

export function toggleTodayTask(taskId: string): PreventionGoal {
  const currentGoal = getGoal();
  const updatedTasks = currentGoal.todayTasks.map((t) =>
    t.id === taskId ? { ...t, completed: !t.completed } : t
  );
  const updatedGoal = { ...currentGoal, todayTasks: updatedTasks };
  saveGoal(updatedGoal);
  return updatedGoal;
}
