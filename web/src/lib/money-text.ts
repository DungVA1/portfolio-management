type MoneyPart = { text: string } | { amount: string; space: string; currency: string };

/** Split formatted display text without changing its signs, precision or locale separators. */
export function moneyParts(text: string): MoneyPart[] {
  const parts: MoneyPart[] = [];
  const pattern = /([+\-−]?\d[\d.,\u00a0\u202f]*)([ \u00a0\u202f]+)([A-Z]{3,10}|đ)(?![A-Za-z])/gu;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) parts.push({ text: text.slice(cursor, match.index) });
    parts.push({ amount: match[1]!, space: match[2]!, currency: match[3]! });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) });
  return parts;
}

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char]!,
  );

/** HTML chart tooltips receive escaped text and the same currency classes as React displays. */
export function moneyHtml(text: string): string {
  return moneyParts(text)
    .map((part) =>
      'text' in part
        ? escapeHtml(part.text)
        : `<span class="money-amount">${escapeHtml(part.amount + part.space)}<span class="money-unit">${escapeHtml(part.currency)}</span></span>`,
    )
    .join('');
}

/** Canvas tooltips use ECharts rich text, keeping user-provided labels out of HTML. */
export function moneyRichText(text: string): string {
  return moneyParts(text)
    .map((part) => ('text' in part ? part.text : `${part.amount}${part.space}{moneyUnit|${part.currency}}`))
    .join('');
}

export const MONEY_RICH_STYLE = { moneyUnit: { fontWeight: 'normal', opacity: 1 } };
