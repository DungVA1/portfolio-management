import { formatMoney } from '@/lib/format';
import { moneyParts } from '@/lib/money-text';

/** Shared currency typography for amounts embedded in labels and translated sentences too. */
export function MoneyText({ children, smallUnit = false }: { children: string; smallUnit?: boolean }) {
  return (
    <>
      {moneyParts(children).map((part, index) =>
        'text' in part ? (
          part.text
        ) : (
          <span key={index} className="money-amount">
            <span>{part.amount}</span>
            {part.space}
            <span className={`money-unit${smallUnit ? ' money-unit-small' : ''}`}>{part.currency}</span>
          </span>
        ),
      )}
    </>
  );
}

export const renderMoney = (text: string, options?: { smallUnit?: boolean }) => (
  <MoneyText smallUnit={options?.smallUnit}>{text}</MoneyText>
);

/** Preserve the locale's amount precision; currency is a quieter, unbroken suffix. */
export function MoneyAmount({
  value,
  currency,
  locale,
}: {
  value: string;
  currency: string;
  locale: string;
}) {
  return <MoneyText>{formatMoney(value, currency, locale)}</MoneyText>;
}
