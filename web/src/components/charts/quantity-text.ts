import { formatQuantity } from '@/lib/format';
import { fromChi } from '@/lib/units';

type Key = 'quantityDetail' | 'heldDetail';
type Translate = (key: Key, values: { chi: string; cay: string; gram: string }) => string;

/** "Quantity: 2 chi (0.2 cây · 7.5 g)" (or "Held: ..." with key 'heldDetail') for chart tooltips. */
export function quantityText(
  quantityChi: string | number,
  locale: string,
  t: Translate,
  key: Key = 'quantityDetail',
): string {
  const chi = Number(quantityChi);
  return t(key, {
    chi: formatQuantity(chi, locale),
    cay: formatQuantity(fromChi(chi, 'CAY'), locale),
    gram: formatQuantity(fromChi(chi, 'GRAM'), locale),
  });
}
