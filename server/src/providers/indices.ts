// Series de referencia para comparar la cartera (benchmarks).
import { fetchChart } from './yahoo.ts';
import { fetchWithTimeout } from '../util.ts';

export interface IndexPoint {
  date: string;
  value: number;
}

/**
 * Inflación mensual oficial (IPC del INDEC), en porcentaje: 2.2 = 2,2% en el mes. La fecha es el último día
 * del mes. Se publica a mediados del mes siguiente. Fuente: ArgentinaDatos.
 */
export async function fetchIpc(): Promise<IndexPoint[]> {
  const res = await fetchWithTimeout('https://api.argentinadatos.com/v1/finanzas/indices/inflacion', 'ArgentinaDatos');
  if (!res.ok) throw new Error(`ArgentinaDatos (inflación) respondió ${res.status}`);
  const data = (await res.json()) as { fecha: string; valor: number }[];
  return data.filter((d) => typeof d.valor === 'number' && /^\d{4}-\d{2}-\d{2}$/.test(d.fecha)).map((d) => ({ date: d.fecha, value: d.valor }));
}

/** Tasa nominal anual de depósitos a 30 días (como fracción: 0.25 = 25%). */
export async function fetchDepositRate(): Promise<IndexPoint[]> {
  const res = await fetchWithTimeout('https://api.argentinadatos.com/v1/finanzas/tasas/depositos30Dias', 'ArgentinaDatos');
  if (!res.ok) throw new Error(`ArgentinaDatos (tasas) respondió ${res.status}`);
  const data = (await res.json()) as { fecha: string; valor: number }[];
  // La fuente cambió de fracción (0.33) a porcentaje (28.18) en algún momento: normalizamos
  return data.filter((d) => d.valor > 0).map((d) => ({ date: d.fecha, value: d.valor > 1.5 ? d.valor / 100 : d.valor }));
}

/**
 * Series que se guardan en dólares y se pasan a pesos al comparar. Se usan las de EE.UU. porque los
 * CEDEAR de oro (GLD) y de Bitcoin (IBIT) recién cotizan en BYMA desde diciembre de 2024.
 */
export const USD_SERIES = { oro: 'GLD', bitcoin: 'BTC-USD' } as const;

/**
 * Cierres diarios de un símbolo de Yahoo (índice Merval, CEDEAR de SPY, etc.).
 * Con `from` pide solo desde esa fecha; sin `from`, 10 años.
 */
export async function fetchYahooSeries(symbol: string, from?: Date): Promise<IndexPoint[]> {
  let chart = await fetchChart(symbol, from ? { from } : { range: '10y' });
  // Con un split, Yahoo ajusta todo el historial: se vuelve a bajar completo para no mezclar escalas
  if (from && chart.splits.length > 0) chart = await fetchChart(symbol, { range: '10y' });
  return chart.bars.map((b) => ({ date: b.date, value: b.close }));
}
