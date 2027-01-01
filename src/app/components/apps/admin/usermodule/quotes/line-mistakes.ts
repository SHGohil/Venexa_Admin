import { QuoteLineWrite } from 'src/app/shared/services/billing.service';
import { isSacCode } from 'src/app/shared/utils/sac-code';

export type LineBox = 'description' | 'sacCode' | 'quantity' | 'unitPrice' | 'discountPercent';

const MAX_QUANTITY = 1_000_000, MAX_PRICE = 100_000_000;

/** A whole number of thousandths (3) or paise (2), and so on: what is stored keeps no more decimals. */
const decimals = (value: number, most: number) => Number(value.toFixed(most)) === value;

/**
 * What is wrong in each box of a quote line, by the rules of the API (Gst.Check and CheckLines in QuotesController). The API names
 * one mistake at a time and no box, so a save with two wrong lines took two pop-ups to put right (QUO-06, 1 Jan 2027).
 */
export function lineMistakes(line: QuoteLineWrite): Partial<Record<LineBox, string>> {
  const found: Partial<Record<LineBox, string>> = {};
  const quantity = Number(line.quantity), price = Number(line.unitPrice), discount = Number(line.discountPercent ?? 0);
  if (!line.description?.trim()) { found.description = 'Describe the line.'; }
  if (!isSacCode(line.sacCode)) { found.sacCode = '4, 6 or 8 digits.'; }
  if (!(quantity > 0)) { found.quantity = 'Above 0.'; }
  else if (quantity > MAX_QUANTITY) { found.quantity = 'At most 10,00,000.'; }
  else if (!decimals(quantity, 3)) { found.quantity = 'At most 3 decimals.'; }
  if (line.unitPrice == null || !(price >= 0)) { found.unitPrice = '0 or more.'; }
  else if (price > MAX_PRICE) { found.unitPrice = 'At most 10,00,00,000.'; }
  else if (!decimals(price, 2)) { found.unitPrice = 'At most 2 decimals.'; }
  if (!(discount >= 0 && discount <= 100)) { found.discountPercent = '0 to 100.'; }
  else if (!decimals(discount, 2)) { found.discountPercent = 'At most 2 decimals.'; }
  return found;
}
