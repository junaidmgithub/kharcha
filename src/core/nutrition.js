// Local BMR / TDEE / daily targets. Mifflin-St Jeor. Not medical advice.
export const ACTIVITY = { 2: 1.3, 3: 1.375, 4: 1.45, 5: 1.55, 6: 1.65 }; // by training days per week

export function bmi(weightKg, heightCm) {
  const m = heightCm / 100;
  return weightKg / (m * m);
}

export function bmr({ sex, weightKg, heightCm, age }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (sex === 'male') return base + 5;
  if (sex === 'female') return base - 161;
  return base - 78; // "other": midpoint of the two
}

export function modeFor(p) {
  return p.targetKg < p.weightKg - 0.4 ? 'lose' : 'gain';
}

export function validateProfile(p) {
  const errs = {};
  if (!(p.age >= 14 && p.age <= 90)) errs.age = 'Age should be between 14 and 90.';
  if (!['male', 'female', 'other'].includes(p.sex)) errs.sex = 'Pick one.';
  if (!(p.heightCm >= 120 && p.heightCm <= 230)) errs.heightCm = 'Height should be 120 to 230 cm.';
  if (!(p.weightKg >= 30 && p.weightKg <= 250)) errs.weightKg = 'Weight should be 30 to 250 kg.';
  if (!(p.targetKg >= 30 && p.targetKg <= 250)) errs.targetKg = 'Target should be 30 to 250 kg.';
  if (!['bodyweight', 'dumbbell', 'gym'].includes(p.equipment)) errs.equipment = 'Pick your equipment.';
  return errs;
}

export function targets(p) {
  const mode = modeFor(p);
  const b = bmr(p);
  const tdee = b * (ACTIVITY[p.daysPerWeek] || 1.45);
  const floor = Math.max(b, p.sex === 'male' ? 1500 : 1200);
  let kcal;
  if (mode === 'lose') kcal = Math.max(floor, tdee - Math.min(500, tdee * 0.25));
  else kcal = p.targetKg > p.weightKg + 0.4 ? tdee + 300 : tdee;
  const protein = Math.min(220, Math.max(60, (mode === 'lose' ? 2.0 : 1.8) * p.weightKg));
  const diff = Math.abs(p.targetKg - p.weightKg);
  const weekly = mode === 'lose' ? 0.5 : 0.25; // kg per week, conservative
  return {
    mode, bmr: Math.round(b), tdee: Math.round(tdee), kcal: Math.round(kcal / 10) * 10, proteinG: Math.round(protein),
    bmi: Math.round(bmi(p.weightKg, p.heightCm) * 10) / 10, weeksToGoal: Math.ceil(diff / weekly),
    lowBmiWarning: mode === 'lose' && bmi(p.weightKg, p.heightCm) < 18.5
  };
}
