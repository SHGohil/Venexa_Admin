import { SheetCount } from '../services/function-sheets.service';

export interface MealTotal { meal: string; guests: number; rows: number; }

/**
 * The guests of each meal on a function sheet. The same people eat lunch and dinner, so the meals are never added together: 100 at each
 * read as 200 guests, with a warning that was always there (FS-05, 1 Jan 2027). Rows with no meal named count as one meal; a row with
 * nothing in it yet is left out.
 */
export function mealTotals(counts: readonly Partial<SheetCount>[]): MealTotal[] {
  const totals = new Map<string, MealTotal>();
  for (const c of counts) {
    const meal = c.meal?.trim().replace(/\s+/g, ' ') ?? '', guests = Number(c.guests) || 0;
    if (!meal && !guests && !c.foodType?.trim()) { continue; }
    const key = meal.toLowerCase();
    const total = totals.get(key) ?? { meal, guests: 0, rows: 0 };
    total.guests += guests;
    total.rows++;
    totals.set(key, total);
  }
  return [...totals.values()];
}
