import React, { useState, useEffect } from 'react';
import { 
  X, 
  ChevronRight, 
  ChevronLeft, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldCheck, 
  Activity, 
  Heart, 
  Scale, 
  Apple, 
  Moon, 
  Info, 
  Sparkles,
  Minus,
  Plus
} from 'lucide-react';
import { 
  RiskAssessmentData, 
  calculateRiskAssessment, 
  saveAssessment,
  getFactorText
} from '../../data/prediabetesData';
import { useTranslation } from '../../i18n/LanguageContext';

interface RiskAssessmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (data: RiskAssessmentData) => void;
  existingData?: RiskAssessmentData | null;
}

export const RiskAssessmentModal: React.FC<RiskAssessmentModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  existingData,
}) => {
  const { language } = useTranslation();
  const isRu = language === 'ru';
  const [step, setStep] = useState<number>(1);

  // Form State (supports string while typing to allow clearing without trapping 0)
  const [age, setAge] = useState<number | string>(existingData?.age && existingData.age > 0 ? existingData.age : 45);
  const [gender, setGender] = useState<'male' | 'female'>(existingData?.gender || 'male');
  const [height, setHeight] = useState<number | string>(existingData?.height && existingData.height > 0 ? existingData.height : 176);
  const [weight, setWeight] = useState<number | string>(existingData?.weight && existingData.weight > 0 ? existingData.weight : 84);
  const [waist, setWaist] = useState<number | string>(existingData?.waistCircumference && existingData.waistCircumference > 0 ? existingData.waistCircumference : 94);

  // Heredity & Health
  const [familyHistory, setFamilyHistory] = useState<'none' | 'second_degree' | 'first_degree'>(
    existingData?.familyHistory || 'second_degree'
  );
  const [highBP, setHighBP] = useState<boolean>(existingData?.healthFactors?.highBP ?? true);
  const [highCholesterol, setHighCholesterol] = useState<boolean>(existingData?.healthFactors?.highCholesterol ?? false);
  const [fattyLiver, setFattyLiver] = useState<boolean>(existingData?.healthFactors?.fattyLiver ?? false);
  const [gestationalDiabetes, setGestationalDiabetes] = useState<boolean>(existingData?.healthFactors?.gestationalDiabetes ?? false);
  const [pcos, setPcos] = useState<boolean>(existingData?.healthFactors?.pcos ?? false);
  const [smoking, setSmoking] = useState<boolean>(existingData?.healthFactors?.smoking ?? false);

  // Lifestyle & Sleep
  const [physicalActivity, setPhysicalActivity] = useState<'none' | '1_2_week' | '3_4_week' | 'regular'>(
    existingData?.physicalActivity || '1_2_week'
  );
  const [dailySteps, setDailySteps] = useState<number | string>(
    existingData?.dailySteps && existingData.dailySteps > 0 ? existingData.dailySteps : 5000
  );
  const [sedentaryHours, setSedentaryHours] = useState<number | string>(
    existingData?.sedentaryHours && existingData.sedentaryHours > 0 ? existingData.sedentaryHours : 8
  );
  const [sleepHours, setSleepHours] = useState<number | string>(
    existingData?.sleep?.hours && existingData.sleep.hours > 0 ? existingData.sleep.hours : 7
  );
  const [sleepQuality, setSleepQuality] = useState<'good' | 'interrupted' | 'poor'>(
    existingData?.sleep?.quality || 'interrupted'
  );

  // Nutrition
  const [sugaryDrinks, setSugaryDrinks] = useState<'daily' | 'often' | 'rarely' | 'never'>(
    existingData?.diet?.sugaryDrinks || 'often'
  );
  const [sweets, setSweets] = useState<'daily' | 'often' | 'rarely' | 'never'>(
    existingData?.diet?.sweets || 'often'
  );
  const [pastries, setPastries] = useState<'daily' | 'often' | 'rarely' | 'never'>(
    existingData?.diet?.pastries || 'rarely'
  );
  const [fastFood, setFastFood] = useState<'often' | 'rarely' | 'never'>(
    existingData?.diet?.fastFood || 'rarely'
  );
  const [whiteBread, setWhiteBread] = useState<'daily' | 'sometimes' | 'rarely'>(
    existingData?.diet?.whiteBread || 'daily'
  );
  const [largePortions, setLargePortions] = useState<'often' | 'sometimes' | 'rarely'>(
    existingData?.diet?.largePortions || 'sometimes'
  );
  const [vegetablesDaily, setVegetablesDaily] = useState<boolean>(
    existingData?.diet?.vegetablesDaily ?? false
  );
  const [wholeGrains, setWholeGrains] = useState<boolean>(
    existingData?.diet?.wholeGrains ?? true
  );
  const [highFiber, setHighFiber] = useState<boolean>(
    existingData?.diet?.highFiber ?? false
  );

  // Evaluated result state
  const [calculatedResult, setCalculatedResult] = useState<RiskAssessmentData | null>(null);

  // Synchronize state when modal opens or existingData updates
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setAge(existingData?.age && existingData.age > 0 ? existingData.age : 45);
      setGender(existingData?.gender || 'male');
      setHeight(existingData?.height && existingData.height > 0 ? existingData.height : 176);
      setWeight(existingData?.weight && existingData.weight > 0 ? existingData.weight : 84);
      setWaist(existingData?.waistCircumference && existingData.waistCircumference > 0 ? existingData.waistCircumference : 94);
      setFamilyHistory(existingData?.familyHistory || 'second_degree');
      setHighBP(existingData?.healthFactors?.highBP ?? true);
      setHighCholesterol(existingData?.healthFactors?.highCholesterol ?? false);
      setFattyLiver(existingData?.healthFactors?.fattyLiver ?? false);
      setGestationalDiabetes(existingData?.healthFactors?.gestationalDiabetes ?? false);
      setPcos(existingData?.healthFactors?.pcos ?? false);
      setSmoking(existingData?.healthFactors?.smoking ?? false);
      setPhysicalActivity(existingData?.physicalActivity || '1_2_week');
      setDailySteps(existingData?.dailySteps && existingData.dailySteps > 0 ? existingData.dailySteps : 5000);
      setSedentaryHours(existingData?.sedentaryHours && existingData.sedentaryHours > 0 ? existingData.sedentaryHours : 8);
      setSleepHours(existingData?.sleep?.hours && existingData.sleep.hours > 0 ? existingData.sleep.hours : 7);
      setSleepQuality(existingData?.sleep?.quality || 'interrupted');
      setSugaryDrinks(existingData?.diet?.sugaryDrinks || 'often');
      setSweets(existingData?.diet?.sweets || 'often');
      setPastries(existingData?.diet?.pastries || 'rarely');
      setFastFood(existingData?.diet?.fastFood || 'rarely');
      setWhiteBread(existingData?.diet?.whiteBread || 'daily');
      setLargePortions(existingData?.diet?.largePortions || 'sometimes');
      setVegetablesDaily(existingData?.diet?.vegetablesDaily ?? false);
      setWholeGrains(existingData?.diet?.wholeGrains ?? true);
      setHighFiber(existingData?.diet?.highFiber ?? false);
      setCalculatedResult(null);
    }
  }, [isOpen, existingData]);

  if (!isOpen) return null;

  // Safe numerical parsing
  const numHeight = typeof height === 'number' ? height : (parseFloat(String(height)) || 176);
  const numWeight = typeof weight === 'number' ? weight : (parseFloat(String(weight)) || 84);
  const numAge = typeof age === 'number' ? age : (parseInt(String(age), 10) || 45);
  const numWaist = typeof waist === 'number' ? waist : (parseFloat(String(waist)) || (gender === 'male' ? 94 : 80));
  const numDailySteps = typeof dailySteps === 'number' ? dailySteps : (parseInt(String(dailySteps), 10) || 5000);
  const numSedentaryHours = typeof sedentaryHours === 'number' ? sedentaryHours : (parseFloat(String(sedentaryHours)) || 8);
  const numSleepHours = typeof sleepHours === 'number' ? sleepHours : (parseFloat(String(sleepHours)) || 7);

  // Real-time BMI
  const heightM = numHeight / 100;
  const currentBmi = heightM > 0 ? Number((numWeight / (heightM * heightM)).toFixed(1)) : 0;

  const handleFinishAssessment = () => {
    const rawData = {
      age: numAge,
      gender,
      height: numHeight,
      weight: numWeight,
      waistCircumference: numWaist,
      familyHistory,
      physicalActivity,
      dailySteps: numDailySteps,
      sedentaryHours: numSedentaryHours,
      diet: {
        sugaryDrinks,
        sweets,
        pastries,
        fastFood,
        whiteBread,
        largePortions,
        vegetablesDaily,
        wholeGrains,
        highFiber,
      },
      sleep: {
        hours: numSleepHours,
        quality: sleepQuality,
      },
      healthFactors: {
        highBP,
        highCholesterol,
        fattyLiver,
        gestationalDiabetes,
        pcos,
        smoking,
      },
    };

    const evaluated = calculateRiskAssessment(rawData);
    setCalculatedResult(evaluated);
    setStep(5); // Show Results Screen
  };

  const handleApplyAndClose = () => {
    if (calculatedResult) {
      saveAssessment(calculatedResult);
      onSaved(calculatedResult);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn overflow-y-auto">
      <div 
        id="prediabetes-risk-modal"
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] my-auto text-slate-900 dark:text-slate-100"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-teal-500/15 text-teal-500 flex items-center justify-center font-bold">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">
                {step === 5
                  ? (isRu ? 'Результат оценки риска' : 'Your Risk Assessment Result')
                  : (isRu ? 'Оценка факторов риска (FINDRISC)' : 'Risk Factor Assessment (FINDRISC)')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {step < 5
                  ? (isRu ? `Шаг ${step} из 4: Интерактивный опросник` : `Step ${step} of 4: Interactive Questionnaire`)
                  : (isRu ? 'Разбор персонального метаболического профиля' : 'Personal Metabolic Profile Breakdown')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar (when answering) */}
        {step <= 4 && (
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5">
            <div 
              className="bg-gradient-to-r from-teal-500 to-emerald-400 h-1.5 transition-all duration-300"
              style={{ width: `${(step / 4) * 100}%` }}
            />
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-sm">
          
          {/* ================= STEP 1: Basic Biometrics ================= */}
          {step === 1 && (
            <div className="space-y-5 animate-fadeIn">
              <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 font-semibold text-xs tracking-wider uppercase">
                <Scale className="w-4 h-4" />
                <span>{isRu ? '1. Базовые биометрические данные' : '1. Basic Biometrics'}</span>
              </div>

              {/* Gender & Age */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {isRu ? 'Биологический пол' : 'Biological Sex'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGender('male')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        gender === 'male' 
                          ? 'bg-teal-500 text-slate-950 border-teal-500 shadow-sm' 
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isRu ? 'Мужской' : 'Male'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setGender('female')}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        gender === 'female' 
                          ? 'bg-teal-500 text-slate-950 border-teal-500 shadow-sm' 
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {isRu ? 'Женский' : 'Female'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {isRu ? 'Возраст (лет)' : 'Age (years)'}
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={100}
                    placeholder="45"
                    value={age}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAge(val === '' ? '' : val);
                    }}
                    onBlur={() => {
                      if (age === '' || Number(age) <= 0) {
                        setAge(45);
                      }
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold focus:outline-none focus:border-teal-500 transition"
                  />
                </div>
              </div>

              {/* Height & Weight */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {isRu ? 'Рост (см)' : 'Height (cm)'}
                  </label>
                  <input
                    type="number"
                    min={120}
                    max={230}
                    placeholder="176"
                    value={height}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHeight(val === '' ? '' : val);
                    }}
                    onBlur={() => {
                      if (height === '' || Number(height) <= 0) {
                        setHeight(176);
                      }
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold focus:outline-none focus:border-teal-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {isRu ? 'Вес (кг)' : 'Weight (kg)'}
                  </label>
                  <input
                    type="number"
                    min={35}
                    max={250}
                    step="0.1"
                    placeholder="84"
                    value={weight}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = e.target.value;
                      setWeight(val === '' ? '' : val);
                    }}
                    onBlur={() => {
                      if (weight === '' || Number(weight) <= 0) {
                        setWeight(84);
                      }
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold focus:outline-none focus:border-teal-500 transition"
                  />
                </div>
              </div>

              {/* Live BMI indicator */}
              <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-500 flex items-center justify-center font-bold text-xs">
                    BMI
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {isRu ? 'Индекс массы тела: ' : 'Your Body Mass Index: '}
                      <span className="text-teal-600 dark:text-teal-400 font-extrabold">{currentBmi}</span> {isRu ? 'кг/м²' : 'kg/m²'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {currentBmi < 18.5 && (isRu ? 'Дефицит массы' : 'Underweight')}
                      {currentBmi >= 18.5 && currentBmi < 25 && (isRu ? 'Нормальный вес' : 'Normal weight')}
                      {currentBmi >= 25 && currentBmi < 30 && (isRu ? 'Избыточный вес' : 'Overweight')}
                      {currentBmi >= 30 && (isRu ? 'Ожирение (метаболический фактор риска)' : 'Obesity (metabolic risk factor)')}
                    </div>
                  </div>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  currentBmi < 25 
                    ? 'bg-emerald-500/15 text-emerald-500' 
                    : currentBmi < 30 
                    ? 'bg-amber-500/15 text-amber-500' 
                    : 'bg-rose-500/15 text-rose-500'
                }`}>
                  {currentBmi < 25 
                    ? (isRu ? 'Норма' : 'Normal') 
                    : currentBmi < 30 
                    ? (isRu ? 'Внимание' : 'Attention') 
                    : (isRu ? 'Фактор риска' : 'Risk Factor')}
                </span>
              </div>

              {/* Waist circumference */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {isRu ? 'Окружность талии (см)' : 'Waist Circumference (cm)'}
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {isRu 
                      ? (gender === 'male' ? 'Цель: < 94 см' : 'Цель: < 80 см') 
                      : (gender === 'male' ? 'Target: < 94 cm' : 'Target: < 80 cm')}
                  </span>
                </div>
                <input
                  type="number"
                  min={50}
                  max={180}
                  placeholder={gender === 'male' ? '94' : '80'}
                  value={waist}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const val = e.target.value;
                    setWaist(val === '' ? '' : val);
                  }}
                  onBlur={() => {
                    if (waist === '' || Number(waist) <= 0) {
                      setWaist(gender === 'male' ? 94 : 80);
                    }
                  }}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold focus:outline-none focus:border-teal-500 transition"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {isRu
                    ? 'Измеряется сантиметровой лентой на уровне пупка на свободном выдохе в расслабленной позе.'
                    : 'Measured with a tape at navel level while gently exhaling in a relaxed stance.'}
                </p>
              </div>
            </div>
          )}

          {/* ================= STEP 2: Heredity & Clinical factors ================= */}
          {step === 2 && (
            <div className="space-y-5 animate-fadeIn">
              <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 font-semibold text-xs tracking-wider uppercase">
                <Heart className="w-4 h-4" />
                <span>{isRu ? '2. Наследственность и клинические факторы' : '2. Family History & Clinical Factors'}</span>
              </div>

              {/* Family History */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isRu
                    ? 'Был ли диагностирован сахарный диабет 2 типа у ваших родственников?'
                    : 'Do any of your immediate or extended relatives have Type 2 Diabetes?'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { val: 'none', label: isRu ? 'Нет' : 'No' },
                    { val: 'second_degree', label: isRu ? 'Бабушка, дедушка, тетя или дядя' : 'Grandparent, aunt, or uncle' },
                    { val: 'first_degree', label: isRu ? 'Родители, родной брат или сестра' : 'Parent, brother, or sister' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setFamilyHistory(opt.val as any)}
                      className={`p-3 text-left rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        familyHistory === opt.val
                          ? 'bg-teal-500 text-slate-950 font-bold border-teal-500 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Medical history factors */}
              <div className="space-y-2.5 pt-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {isRu ? 'Сопутствующие клинические состояния (отметьте все подходящие):' : 'Co-existing clinical conditions (check all that apply):'}
                </label>

                {[
                  {
                    state: highBP,
                    set: setHighBP,
                    title: isRu
                      ? 'Повышенное артериальное давление (≥ 140/90 мм рт. ст. или прием гипотензивных препаратов)'
                      : 'Elevated blood pressure (≥ 140/90 mmHg or taking antihypertensive meds)',
                  },
                  {
                    state: highCholesterol,
                    set: setHighCholesterol,
                    title: isRu
                      ? 'Повышенный уровень холестерина или триглицеридов в крови'
                      : 'Elevated blood cholesterol or triglycerides',
                  },
                  {
                    state: fattyLiver,
                    set: setFattyLiver,
                    title: isRu
                      ? 'Жировой гепатоз печени (стеатоз печени / НАЖБП по УЗИ)'
                      : 'Fatty liver disease (hepatic steatosis / NAFLD on ultrasound)',
                  },
                  ...(gender === 'female' ? [
                    {
                      state: gestationalDiabetes,
                      set: setGestationalDiabetes,
                      title: isRu
                        ? 'Гестационный диабет во время беременности в анамнезе'
                        : 'Gestational diabetes during past pregnancy',
                    },
                    {
                      state: pcos,
                      set: setPcos,
                      title: isRu
                        ? 'Синдром поликистозных яичников (СПКЯ)'
                        : 'Polycystic Ovary Syndrome (PCOS)',
                    },
                  ] : []),
                  {
                    state: smoking,
                    set: setSmoking,
                    title: isRu ? 'Курение / употребление табака' : 'Smoking / tobacco use',
                  },
                ].map((item, idx) => (
                  <label 
                    key={idx}
                    className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <input
                      type="checkbox"
                      checked={item.state}
                      onChange={(e) => item.set(e.target.checked)}
                      className="w-4 h-4 rounded text-teal-500 focus:ring-teal-500 cursor-pointer"
                    />
                    <span className="text-xs text-slate-700 dark:text-slate-200">{item.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* ================= STEP 3: Activity & Sleep ================= */}
          {step === 3 && (
            <div className="space-y-5 animate-fadeIn">
              <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 font-semibold text-xs tracking-wider uppercase">
                <Moon className="w-4 h-4" />
                <span>{isRu ? '3. Физическая активность и сон' : '3. Physical Activity & Sleep'}</span>
              </div>

              {/* Physical Activity */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  {isRu
                    ? 'Уровень физической активности (не менее 30 минут умеренной нагрузки):'
                    : 'Physical activity level (at least 30 minutes of moderate activity):'}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { val: 'none', label: isRu ? 'Менее 1 раза в неделю' : 'Less than once a week' },
                    { val: '1_2_week', label: isRu ? '1–2 раза в неделю' : '1–2 times a week' },
                    { val: '3_4_week', label: isRu ? '3–4 раза в неделю' : '3–4 times a week' },
                    { val: 'regular', label: isRu ? 'Ежедневно / почти каждый день' : 'Daily / Almost daily' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setPhysicalActivity(opt.val as any)}
                      className={`p-2.5 text-center rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        physicalActivity === opt.val
                          ? 'bg-teal-500 text-slate-950 font-bold border-teal-500 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Steps & Sedentary */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {isRu ? 'Среднее число шагов в день' : 'Average Daily Steps'}
                  </label>
                  <input
                    type="number"
                    step={500}
                    min={500}
                    max={40000}
                    placeholder="5000"
                    value={dailySteps}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDailySteps(val === '' ? '' : val);
                    }}
                    onBlur={() => {
                      if (dailySteps === '' || Number(dailySteps) < 0) {
                        setDailySteps(5000);
                      }
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold focus:outline-none focus:border-teal-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {isRu ? 'Время сидя (часов в день)' : 'Sedentary Time (hours per day)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={18}
                    placeholder="8"
                    value={sedentaryHours}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSedentaryHours(val === '' ? '' : val);
                    }}
                    onBlur={() => {
                      if (sedentaryHours === '' || Number(sedentaryHours) < 0) {
                        setSedentaryHours(8);
                      }
                    }}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold focus:outline-none focus:border-teal-500 transition"
                  />
                </div>
              </div>

              {/* Sleep Duration & Quality */}
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {isRu ? 'Средняя продолжительность сна' : 'Average Sleep Duration'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step={0.5}
                      min={4}
                      max={12}
                      placeholder="7"
                      value={sleepHours}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSleepHours(val === '' ? '' : val);
                      }}
                      onBlur={() => {
                        if (sleepHours === '' || Number(sleepHours) <= 0) {
                          setSleepHours(7);
                        }
                      }}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold focus:outline-none focus:border-teal-500 transition"
                    />
                    <span className="text-xs text-slate-500">{isRu ? 'часов' : 'hours'}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {isRu ? 'Качество сна' : 'Sleep Quality'}
                  </label>
                  <select
                    value={sleepQuality}
                    onChange={(e) => setSleepQuality(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold focus:outline-none focus:border-teal-500 transition cursor-pointer"
                  >
                    <option value="good">{isRu ? 'Хорошее, чувствую бодрость' : 'Good, feel rested'}</option>
                    <option value="interrupted">{isRu ? 'Прерывистый / неспокойный сон' : 'Interrupted / restless sleep'}</option>
                    <option value="poor">{isRu ? 'Бессонница / утренняя разбитость' : 'Insomnia / morning fatigue'}</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 4: Nutrition Habits ================= */}
          {step === 4 && (
            <div className="space-y-4 animate-fadeIn">
              <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 font-semibold text-xs tracking-wider uppercase">
                <Apple className="w-4 h-4" />
                <span>{isRu ? '4. Питание и пищевые привычки' : '4. Dietary & Nutrition Habits'}</span>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isRu
                      ? 'Сладкие напитки (газировка, пакетированные соки, чай/кофе с сахаром):'
                      : 'Sugary drinks (soda, fruit juices, sweetened tea/coffee):'}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { val: 'daily', label: isRu ? 'Каждый день' : 'Daily' },
                      { val: 'often', label: isRu ? '3–4 р/нед' : '3–4 times/wk' },
                      { val: 'rarely', label: isRu ? 'Редко' : 'Rarely' },
                      { val: 'never', label: isRu ? 'Никогда' : 'Never' },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setSugaryDrinks(opt.val as any)}
                        className={`py-2 px-1 text-center rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                          sugaryDrinks === opt.val
                            ? 'bg-teal-500 text-slate-950 font-bold border-teal-500 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isRu ? 'Сладости, торты, конфеты и выпечка:' : 'Sweets, cakes, and confectionery:'}
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { val: 'daily', label: isRu ? 'Каждый день' : 'Every day' },
                      { val: 'often', label: isRu ? 'Часто' : 'Frequently' },
                      { val: 'rarely', label: isRu ? 'Редко' : 'Rarely' },
                      { val: 'never', label: isRu ? 'Почти никогда' : 'Almost never' },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setSweets(opt.val as any)}
                        className={`py-2 px-1 text-center rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                          sweets === opt.val
                            ? 'bg-teal-500 text-slate-950 font-bold border-teal-500 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {isRu ? 'Фастфуд и ультра-переработанная пища:' : 'Fast food & ultra-processed snacks:'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { val: 'often', label: isRu ? 'Часто (1–2+ р/нед)' : 'Frequent (1–2+ /wk)' },
                      { val: 'rarely', label: isRu ? 'Редко (1 р/мес)' : 'Rare (1 /mo)' },
                      { val: 'never', label: isRu ? 'Почти никогда' : 'Almost never' },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setFastFood(opt.val as any)}
                        className={`py-2 px-2 text-center rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                          fastFood === opt.val
                            ? 'bg-teal-500 text-slate-950 font-bold border-teal-500 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Positive Dietary Habits */}
                <div className="pt-2 space-y-2">
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {isRu ? 'Полезные компоненты рациона:' : 'Beneficial dietary components:'}
                  </span>
                  {[
                    {
                      state: vegetablesDaily,
                      set: setVegetablesDaily,
                      title: isRu
                        ? 'Свежие овощи и листовая зелень ежедневно (не менее 200–300 г)'
                        : 'Eat fresh vegetables and leafy greens daily (at least 200–300g)',
                    },
                    {
                      state: wholeGrains,
                      set: setWholeGrains,
                      title: isRu
                        ? 'Цельнозерновые крупы (гречка, киноа, бурый рис, овсянка)'
                        : 'Choose whole-grain cereals (buckwheat, quinoa, brown rice, oats)',
                    },
                    {
                      state: highFiber,
                      set: setHighFiber,
                      title: isRu
                        ? 'Регулярное употребление бобовых, орехов или семян'
                        : 'Regularly eat legumes, nuts, or seeds',
                    },
                  ].map((item, idx) => (
                    <label 
                      key={idx}
                      className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    >
                      <input
                        type="checkbox"
                        checked={item.state}
                        onChange={(e) => item.set(e.target.checked)}
                        className="w-4 h-4 rounded text-teal-500 focus:ring-teal-500 cursor-pointer"
                      />
                      <span className="text-xs text-slate-700 dark:text-slate-200">{item.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 5: Assessment Result Screen ================= */}
          {step === 5 && calculatedResult && (
            <div className="space-y-6 animate-fadeIn">
              
              {/* Primary Result Banner */}
              <div className={`p-5 rounded-3xl border text-center relative overflow-hidden ${
                calculatedResult.riskLevel === 'low'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-100'
                  : calculatedResult.riskLevel === 'moderate'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-100'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-950 dark:text-rose-100'
              }`}>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-2 bg-white/70 dark:bg-slate-900/70 shadow-sm">
                  {calculatedResult.riskLevel === 'low' && <ShieldCheck className="w-4 h-4 text-emerald-500" />}
                  {calculatedResult.riskLevel === 'moderate' && <AlertTriangle className="w-4 h-4 text-amber-500" />}
                  {calculatedResult.riskLevel === 'high' && <AlertTriangle className="w-4 h-4 text-rose-500" />}
                  <span>
                    {calculatedResult.riskLevel === 'low' && (isRu ? 'Низкий риск' : 'Low Risk')}
                    {calculatedResult.riskLevel === 'moderate' && (isRu ? 'Умеренный риск' : 'Moderate Risk')}
                    {calculatedResult.riskLevel === 'high' && (isRu ? 'Повышенный риск' : 'Elevated Risk')}
                  </span>
                </div>

                <h3 className="text-xl font-black mb-1">
                  {calculatedResult.riskLevel === 'low' && (isRu ? 'Ваш метаболический профиль стабилен' : 'Your metabolic profile is stable')}
                  {calculatedResult.riskLevel === 'moderate' && (isRu ? 'Выявлены модифицируемые факторы риска' : 'Modifiable risk factors identified')}
                  {calculatedResult.riskLevel === 'high' && (isRu ? 'Обнаружены повышенные факторы риска' : 'Elevated metabolic risk factors detected')}
                </h3>

                <p className="text-xs opacity-80 max-w-md mx-auto leading-relaxed">
                  {isRu
                    ? `Балл по шкале FINDRISC: ${calculatedResult.riskScore} из 26.`
                    : `FINDRISC Risk Score: ${calculatedResult.riskScore} out of 26.`}
                </p>

                {/* Mandatory Disclaimer Box */}
                <div className="mt-4 p-3 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/60 dark:border-slate-800 text-left text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  <div className="flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-slate-900 dark:text-white font-semibold">{isRu ? 'Важно: ' : 'Important: '}</strong>
                      {isRu
                        ? 'Выявленные факторы риска не являются медицинским диагнозом. Для комплексной клинической оценки проконсультируйтесь с лечащим врачом и сдайте диагностические анализы.'
                        : 'Identified risk factors are not a medical diagnosis. For comprehensive clinical evaluation, consult with your physician and schedule diagnostic lab tests if advised.'}
                    </div>
                  </div>
                </div>
              </div>

              {/* What Influenced the Result */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
                  {isRu ? 'Что повлияло на ваш результат' : 'What Influenced Your Result'}
                </h4>
                <div className="space-y-2.5">
                  {calculatedResult.factors && calculatedResult.factors.length > 0 ? (
                    calculatedResult.factors.map((factor, idx) => {
                      const text = getFactorText(factor, language);
                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-start gap-3"
                        >
                          <span className="text-base shrink-0 mt-0.5">
                            {factor.type === 'negative_high' && '🔴'}
                            {factor.type === 'negative_moderate' && '🟠'}
                            {factor.type === 'positive' && '🟢'}
                          </span>
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {text.label}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                              {text.detail}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-xs text-slate-500">{isRu ? 'Специфические факторы не выявлены.' : 'No specific factors identified.'}</p>
                  )}
                </div>
              </div>

              {/* Supportive note */}
              <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/20 text-xs text-teal-900 dark:text-teal-200 leading-relaxed flex items-center gap-3">
                <Sparkles className="w-5 h-5 text-teal-500 shrink-0" />
                <span>
                  <strong>{isRu ? 'Отличная новость: ' : 'Great news: '}</strong>
                  {isRu
                    ? 'Большинство выявленных факторов полностью обратимы. Небольшие последовательные шаги в питании и движении фундаментально улучшают долгосрочный прогноз.'
                    : 'Most identified factors are fully reversible. Small, consistent steps in nutrition and daily movement fundamentally improve long-term outcomes.'}
                </span>
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer Controls */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
          {step > 1 && step <= 4 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{isRu ? 'Назад' : 'Back'}</span>
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep(step + 1)}
              className="px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-black flex items-center gap-2 transition shadow-md shadow-teal-500/20 cursor-pointer"
            >
              <span>{isRu ? 'Далее' : 'Next'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : step === 4 ? (
            <button
              type="button"
              onClick={handleFinishAssessment}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 text-xs font-black flex items-center gap-2 transition shadow-md shadow-teal-500/25 cursor-pointer"
            >
              <span>{isRu ? 'Рассчитать результат' : 'Calculate Result'}</span>
              <CheckCircle2 className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleApplyAndClose}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-400 hover:from-teal-400 hover:to-emerald-300 text-slate-950 text-xs font-black flex items-center justify-center gap-2 transition shadow-lg shadow-teal-500/20 cursor-pointer"
            >
              <span>{isRu ? 'Сохранить в профиль и открыть план' : 'Save to Profile & View Prevention Plan'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
