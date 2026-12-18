import { GlucoseReading, FoodLog, InsulinLog, UserProfile } from '../types';

export const initialProfile: UserProfile = {
  name: "",
  diabetesType: 'type1',
  targetRange: {
    min: 4.0,
    max: 7.8
  },
  hypoThreshold: 3.9,
  hyperThreshold: 10.0,
  height: 178,
  weight: 74,
  age: 32,
  gender: 'male',
  carbohydrateRatio: 1.2, // 1 ХЕ = 1.2 ед инсулина
  insulinSensitivity: 2.5, // 1 ед снижает на 2.5 ммоль/л
  targetGlucose: 6.0,
  glucoseCorrectionTarget: 4.0, // Целевой уровень сахара для коррекции свежего замера (ммоль/л)
  freshGlucoseMaxAgeMinutes: 30, // Срок свежести замера в минутах
  bolusInsulinName: "",
  basalInsulinName: "",
  reminderSettings: {
    checkGlucoseEnabled: true,
    checkGlucoseTimes: ["08:00", "13:00", "19:00", "22:30"],
    waterReminder: true,
    walkReminder: true
  }
};

export const initialGlucoseReadings: GlucoseReading[] = [];

export const initialFoodLogs: FoodLog[] = [];

export const initialInsulinLogs: InsulinLog[] = [];

