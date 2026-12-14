import type { Currency } from './api';

const moneyFmt = new Map<string, Intl.NumberFormat>();

/**
 * Formatea plata. Con `compact`, sin centavos en montos de 100 o más: para vistas generales
 * (como las tarjetas), donde los centavos no aportan y solo agregan ruido.
 */
export function money(v: number, currency: Currency, signed = false, compact = false): string {
  const digits = compact && Math.abs(v) >= 100 ? 0 : 2;
  // Montos de menos de 1 (el precio en dólares de una acción de $30): con 2 decimales, US$ 0,0193 se
  // leía "US$ 0,02" y un promedio de US$ 0,0466, "US$ 0,05". Hasta 4 decimales se pueden comparar.
  const maxDigits = v !== 0 && Math.abs(v) < 1 ? 4 : digits;
  const key = `${currency}-${signed}-${digits}-${maxDigits}`;
  let f = moneyFmt.get(key);
  if (!f) {
    f = new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: maxDigits,
      signDisplay: signed ? 'exceptZero' : 'auto',
    });
    moneyFmt.set(key, f);
  }
  return f.format(v);
}

const pctFmt = [0, 1, 2].map(
  (d) => new Intl.NumberFormat('es-AR', { style: 'percent', minimumFractionDigits: d, maximumFractionDigits: d, signDisplay: 'exceptZero' }),
);
/** Porcentaje con signo (2 decimales salvo que se pida otra cosa). */
export const pct = (v: number, decimals: 0 | 1 | 2 = 2) => pctFmt[decimals].format(v);
/** Peso o participación (sin signo, 1 decimal): "24,1%". */
export const share = (v: number) => pctFmt[1].format(v).replace('+', '');

/**
 * Un número escrito como se escribe en Argentina, en cualquier campo de la app: "1.000" es mil, "1.500,50" es
 * mil quinientos con cincuenta, "4932,5" y "4932.5" son lo mismo, y "0.125" es un octavo (nadie escribe miles
 * empezando en 0). Vacío → null; cualquier otra cosa ("1e2", "-5", "0x10", "1,5,0") → NaN.
 * Antes cada formulario leía distinto: en compra y venta, "1.000" de cantidad se registraba como 1 acción.
 */
export function parseNumberAr(text: string): number | null {
  const t = text.trim().replace(/\$/g, '').replace(/\s/g, '');
  if (!t) return null;
  let n = NaN;
  if (/^0[.,]\d+$/.test(t)) n = Number(t.replace(',', '.'));
  else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) n = Number(t.replace(/\./g, '').replace(',', '.'));
  else if (/^\d+([.,]\d+)?$/.test(t)) n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

/** Un número para poner en un campo, con coma decimal y sin puntos de miles: 4932.5 → "4932,5". Así no se confunde al leerlo. */
export const toInputNumber = (n: number) => n.toLocaleString('es-AR', { useGrouping: false, maximumFractionDigits: 10 });

/** Con menos casos que esto, un porcentaje dice muy poco: no se muestra (el mismo mínimo que usa el servidor). */
export const MIN_CASES = 10;
/** "44,7%" de `hits` sobre `n`, o null si son muy pocos casos para un porcentaje. */
export const shareOf = (hits: number, n: number): string | null => (n >= MIN_CASES ? share(hits / n) : null);

const numFmt = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 4 });
export const num = (v: number) => numFmt.format(v);

/** 2026-07-14 → 14/07/2026 */
export const date = (iso: string) => iso.split('-').reverse().join('/');

export const tone = (v: number) => (v > 0 ? 'text-up' : v < 0 ? 'text-down' : 'text-muted');

export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
}

export const FX_LABEL = { bolsa: 'MEP', contadoconliqui: 'CCL' } as const;

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/**
 * A qué día corresponde la "variación del día": "hoy" solo si el último precio es de hoy.
 * Un fin de semana, un feriado o antes de que abra el mercado, es la última rueda: "el viernes 07/11".
 */
export function dayLabel(priceDate: string | null | undefined): string {
  if (!priceDate || priceDate >= todayIso()) return 'hoy';
  const weekday = WEEKDAYS[new Date(`${priceDate}T12:00:00Z`).getUTCDay()];
  return `el ${weekday} ${priceDate.slice(8, 10)}/${priceDate.slice(5, 7)}`;
}

/** Versión corta para espacios chicos: "hoy" o "vie 06/11". */
export function shortDayLabel(priceDate: string | null | undefined): string {
  if (!priceDate || priceDate >= todayIso()) return 'hoy';
  const weekday = WEEKDAYS[new Date(`${priceDate}T12:00:00Z`).getUTCDay()].slice(0, 3);
  return `${weekday} ${priceDate.slice(8, 10)}/${priceDate.slice(5, 7)}`;
}

/** La fecha de precio más reciente de la cartera (para decir a qué día corresponde la variación). */
export function latestPriceDate(positions: { priceDate: string | null; quantity: number }[]): string | null {
  return positions.filter((p) => p.quantity > 0 && p.priceDate).reduce<string | null>((m, p) => (!m || p.priceDate! > m ? p.priceDate : m), null);
}

/** Para un activo del que no se sabe cuánto varió en el día: mejor decirlo que mostrar un 0% inventado. */
export const MISSING_TITLE =
  'No se sabe cuánto varió ese día: Yahoo todavía no publicó el precio, o el activo no operó en la rueda anterior. ' +
  'No se suma al resultado del día. El valor usa el último precio que hay, y la app vuelve a consultar sola.';

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
