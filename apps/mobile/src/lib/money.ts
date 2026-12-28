export const currencies = ['USD', 'VES', 'COP'] as const;
export type Currency = typeof currencies[number];
export type Tariff = {
  id: string; day: string; today: string; ves: string; cop: string;
  annual: string | null; grua: string | null; traslado: string | null; mecanico: string | null; commission: string | null;
};

export function money(value: string) {
  const [whole, fraction = ''] = value.split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${fraction.padEnd(2, '0').slice(0, 2)}`;
}

function scaled(value: string, digits: number) {
  const [whole, fraction = ''] = value.split(/[.,]/);
  return BigInt(whole + fraction.padEnd(digits, '0'));
}

export function convert(amount: string, from: Currency, to: Currency, tariff: Tariff | null) {
  if (!/^\d{1,14}([.,]\d{0,2})?$/.test(amount)) return null;
  const cents = scaled(amount, 2);
  if (from === to) return cents;
  if (!tariff || tariff.day !== tariff.today) return null;
  const rates = { USD: BigInt(1000000), VES: scaled(tariff.ves, 6), COP: scaled(tariff.cop, 6) };
  return (cents * rates[to] + rates[from] / BigInt(2)) / rates[from];
}

export function quote(amount: string, from: Currency, to: Currency, tariff: Tariff | null) {
  const cents = convert(amount, from, to, tariff);
  if (cents === null) return '—';
  const digits = cents.toString().padStart(3, '0');
  return money(`${digits.slice(0, -2)}.${digits.slice(-2)}`);
}
