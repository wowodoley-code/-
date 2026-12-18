/**
 * Utility to format food product names with exact mass specification
 * e.g. "Гречка варёная (150г)"
 */
export function formatFoodItemDisplay(
  item: { name: string; weightGrams?: number },
  unitLabel: string = 'г'
): string {
  const rawName = (item.name || '').trim();
  const weight = item.weightGrams;
  if (!rawName) return weight ? `${weight}${unitLabel}` : '';

  // If weight is specified and positive
  if (weight && weight > 0) {
    const roundedWeight = Math.round(weight * 10) / 10;

    // Check if rawName already has weight in parentheses like "(150г)" or "(150 г)" or "(150g)"
    const weightInParenRegex = /\((\d+(?:[.,]\d+)?)\s*(?:г|гр|g)\)/i;
    if (weightInParenRegex.test(rawName)) {
      // Update existing weight in parentheses to exact current weight
      return rawName.replace(weightInParenRegex, `(${roundedWeight}${unitLabel})`);
    }

    // Check if rawName contains standalone weight like "150г" or "150 г"
    const standaloneWeightRegex = /\b(\d+(?:[.,]\d+)?)\s*(?:г|гр|g)\b/i;
    if (standaloneWeightRegex.test(rawName)) {
      return rawName.replace(standaloneWeightRegex, `${roundedWeight}${unitLabel}`);
    }

    // Check if name has tags like [Ориентировочно] or [Мой продукт] or [Этикетка]
    if (rawName.includes('[')) {
      const baseName = rawName.replace(/\s*\[.*?\]/g, '').trim();
      const tags = rawName.match(/\[.*?\]/g)?.join(' ') || '';
      return `${baseName} (${roundedWeight}${unitLabel}) ${tags}`.trim();
    }

    return `${rawName} (${roundedWeight}${unitLabel})`;
  }

  return rawName;
}

/**
 * Utility to format duration or elapsed minutes into clear Russian hours and minutes
 * e.g.:
 *  15 => "15 мин"
 *  60 => "1 ч"
 *  75 => "1 ч 15 мин"
 *  120 => "2 ч"
 *  135 => "2 ч 15 мин"
 *  180 => "3 ч"
 *  195 => "3 ч 15 мин"
 */
export function formatHoursMinutesRu(totalMinutes: number): string {
  if (!totalMinutes || totalMinutes <= 0) return '0 мин';
  const mins = Math.round(totalMinutes);
  const hours = Math.floor(mins / 60);
  const remainingMins = mins % 60;

  if (hours === 0) {
    return `${remainingMins} мин`;
  }
  if (remainingMins === 0) {
    return `${hours} ч`;
  }
  return `${hours} ч ${remainingMins} мин`;
}
