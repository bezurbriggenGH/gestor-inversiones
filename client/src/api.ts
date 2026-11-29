export type Currency = 'ARS' | 'USD';
export type FxKind = 'bolsa' | 'contadoconliqui';
export type AssetType = 'ACCION' | 'CEDEAR';
export type OperationType = 'COMPRA' | 'VENTA' | 'DIVIDENDO';

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Position {
  quantity: number;
  avgCost: number;
  costBasis: number;
  invested: number;
  /** Lo máximo que llegaste a tener puesto de tu bolsillo (base del % de ganancia total) */
  peakCapital: number;
  price: number;
  priceDate: string | null;
  marketValue: number;
  unrealized: number;
  unrealizedPct: number;
  realized: number;
  dividends: number;
  totalGain: number;
  totalGainPct: number;
  dayChange: number;
  dayChangePct: number;
  /** false: falta el precio de la última rueda o el de la anterior, y no se sabe cuánto varió en el día */
  dayKnown: boolean;
}

export interface PortfolioPosition extends Position {
  ticker: string;
  name: string;
  type: AssetType;
  weight: number;
  cedearGap: number | null;
  /** Fecha de la última rueda si este activo todavía no tiene precio de ese día (su variación no se conoce) */
  missingDay: string | null;
  /** null = la app no sabe de qué sector o país es ("Sin clasificar"). */
  sector: string | null;
  country: string | null;
}

/** Un sector o un país: cuánto de la cartera está puesto ahí. */
export interface ExposureGroup {
  name: string;
  value: number;
  weight: number;
  tickers: string[];
}

export interface FxLatest {
  date: string;
  rate: number;
}

export interface Portfolio {
  currency: Currency;
  fxKind: FxKind;
  fx: FxLatest | null;
  summary: {
    marketValue: number;
    costBasis: number;
    invested: number;
    peakCapital: number;
    unrealized: number;
    unrealizedPct: number;
    realized: number;
    dividends: number;
    totalGain: number;
    totalGainPct: number;
    dayChange: number;
    dayChangePct: number;
    /** Lo que vale la cartera en la otra moneda, con el dólar del día de cada precio (null sin cotizaciones) */
    otherValue: number | null;
  };
  realReturn: { gain: number; pct: number | null; irr: number | null } | null;
  positions: PortfolioPosition[];
  exposure: { sectors: ExposureGroup[]; countries: ExposureGroup[] };
  review: Review;
  lastSync: number | null;
  errors: string[];
  /** Los precios se están actualizando todavía: lo que se ve es lo último guardado. */
  updating: boolean;
  /** Activos cargados que la app no puede seguir (sus datos no cumplen los requisitos): no entran en ningún cálculo. */
  excluded: ExcludedAsset[];
}

export interface ExcludedAsset {
  ticker: string;
  name: string;
  type: AssetType;
  reason: string;
  operations: number;
}

/** Lo que conviene revisar de la cartera (Composición) */
export type ReviewItem =
  | { kind: 'activo'; tickers: string[]; weight: number }
  | { kind: 'sector'; name: string; tickers: string[]; weight: number }
  | { kind: 'juntos'; tickers: string[]; weight: number };

export interface Rebalance {
  current: number;
  target: number;
  onTarget: boolean;
  over?: AssetType;
  under?: AssetType;
  move?: number;
  newMoney?: number | null;
}

export interface Review {
  items: ReviewItem[];
  limits: { asset: number; sector: number };
  target: Rebalance | null;
}

export interface Operation {
  id: number;
  ticker: string;
  type: OperationType;
  date: string;
  quantity: number;
  price: number; // en pesos, como se cargó
  fees: number;
  note_title: string | null;
  note_body: string | null;
  note_link: string | null;
  created_at: string;
  fxRate: number | null;
  priceConv: number;
  feesConv: number;
  totalConv: number;
  realized: number | null;
  /** En una venta: el resultado sobre lo que habían costado las acciones vendidas. */
  realizedPct: number | null;
  /** Cuántas fotos tiene (solo viene en el historial de un activo). */
  imageCount?: number;
  /** La primera foto, para la miniatura del gráfico (solo en el historial de un activo). */
  firstImageId?: number | null;
  /** Cómo salió la decisión según el Diario (solo compras y ventas, en el historial de un activo). */
  decision?: OperationDecision | null;
  /** Si hubo un split después: por cuánto se multiplicó la cantidad (1 = sin cambios). */
  splitFactor?: number;
  /** La agregó la app: la fracción de acción que dejó un split, cobrada en efectivo. */
  auto?: 'fraccion';
}

export interface OperationDecision {
  verdict: Verdict | null;
  /** A cuántos días se decidió el veredicto (30 o 90). */
  days: number | null;
  /** Cuánto cambió el precio en dólares en ese plazo. */
  change: number | null;
  /** Cuánto cambió el precio en dólares desde la operación hasta hoy. */
  sinceChange: number | null;
  /** Solo en ventas: plata que dejaste de ganar (+) o te ahorraste de perder (−), a valores de hoy. */
  missed: number | null;
  /** Solo en compras: lo que vendiste de ese activo dentro del plazo del veredicto, y con qué resultado. */
  soldWithin: { quantity: number; realized: number } | null;
  /** Qué hizo el mercado en el mismo plazo, y si la decisión le ganó. */
  market: JournalEntry['market'];
  /** Qué parte se compensa con una operación contraria del mismo día (ver JournalEntry). */
  offset: number;
}

export interface PricePoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
}

export interface PendingDividend {
  date: string;
  amountPerShare: number;
  quantity: number;
  gross: number;
  withholding: number;
  withholdingRate: number;
}

export interface AssetDetail {
  currency: Currency;
  fxKind: FxKind;
  fx: FxLatest | null;
  asset: { ticker: string; name: string; type: AssetType; symbol: string };
  position: Position;
  operations: Operation[];
  series: PricePoint[];
  pendingDividends: PendingDividend[];
  cedear: CedearInfo | null;
  /** Si la app no puede seguir este activo, por qué (no entra en la cartera ni en los cálculos). */
  excluded: string | null;
}

export type CedearInfo =
  | { status: 'SIN_DATOS'; ratio: number; usSymbol: string }
  | {
      status: 'OK' | 'RATIO_DUDOSO';
      ratio: number;
      usSymbol: string;
      observedRatio: number;
      date: string;
      arsPrice: number;
      usPrice: number;
      ccl: number;
      impliedCcl: number;
      gap: number;
      gapAvg: number;
      history: { date: string; impliedCcl: number; ccl: number; gap: number }[];
    };

export interface OperationDetail {
  currency: Currency;
  fxKind: FxKind;
  asset: { ticker: string; name: string; type: AssetType };
  operation: Operation;
  /** Tal como se cargó (en pesos y antes de ajustar por splits): lo que se corrige al editarla. */
  loaded: { date: string; quantity: number; price: number; fees: number };
  images: OperationImage[];
}

export interface OperationImage {
  id: number;
  created_at: string;
}

/** Dirección de una foto (la sirve el backend, solo a su dueño). */
export const imageUrl = (id: number) => `/api/images/${id}`;

export interface NewOperation {
  type: OperationType;
  date: string;
  quantity: number;
  price: number;
  fees: number;
  note_title: string;
  note_body: string;
  note_link: string;
}

export type BenchmarkKey = 'inflacion' | 'dolar' | 'plazofijo' | 'merval' | 'spy';

export interface History {
  currency: Currency;
  points: { date: string; value: number; netInvested: number; benchmarks: Record<BenchmarkKey, number | null> }[];
  benchmarks: {
    key: BenchmarkKey;
    label: string;
    description: string;
    available: boolean;
    value: number | null;
    diff: number | null;
    diffPct: number | null;
    irr: number | null;
    lastDataDate: string | null;
    /** Cotiza todos los días pero no tiene datos hace más de una semana: no se compara. */
    frozen: boolean;
    /** El índice tiene datos recién desde esta fecha, posterior a tu primera operación: no se compara. */
    startsAfter: string | null;
  }[];
  portfolio: { value: number; netInvested: number; gain: number; irr: number | null } | null;
  realReturn: { gain: number; pct: number | null; irr: number | null } | null;
  /** Rendimiento de cada mes. En pesos, `real` es el mismo descontada la inflación de esos días (en dólares, null). */
  monthly: { month: string; return: number; gain: number; inflation: number | null; real: number | null }[];
}

export type Verdict = 'ACIERTO' | 'ERROR' | 'NEUTRAL';

export interface JournalEntry {
  id: number;
  ticker: string;
  type: 'COMPRA' | 'VENTA';
  date: string;
  quantity: number;
  price: number;
  note_title: string | null;
  note_body: string | null;
  hasNote: boolean;
  horizons: ({ days: number; available: false } | { days: number; available: true; price: number; change: number; verdict: Verdict })[];
  sinceChange: number | null;
  verdict: Verdict | null;
  verdictDays: number | null;
  assetType: AssetType;
  /** Solo en ventas: plata que dejaste de ganar (+) o te ahorraste de perder (−) por haber vendido, a valores de hoy. */
  missed: number | null;
  /** Solo en ventas: lo que ganaste o perdiste con ella, contra tu precio promedio. */
  realized: number | null;
  /** Solo en compras: lo que vendiste de ese activo dentro del plazo del veredicto, y con qué resultado. */
  soldWithin: { quantity: number; realized: number } | null;
  /**
   * Qué hizo el mercado (S&P 500 o Merval, en dólares) en el mismo plazo del veredicto, y si la decisión le ganó.
   * `beat`: le ganó al mercado (true), perdió (false) o empató: menos de 2% de diferencia (null).
   */
  market: { label: string; change: number; relative: number; beat: boolean | null } | null;
  /** Qué parte se compensa con una operación contraria del mismo activo y el mismo día (1 = toda: no cuenta). */
  offset: number;
}

/** Porcentajes del Diario. Cuentan decisiones: una orden que el broker partió en varias es una sola. */
export interface JournalStats {
  total: number;
  judged: number;
  hits: number;
  misses: number;
  neutral: number;
  pending: number;
  hitRate: number | null;
  /** Margen de error del porcentaje, con 95% de confianza (null con menos de 10 decisiones) */
  margin: number | null;
}

export interface Journal {
  currency: Currency;
  entries: JournalEntry[];
  /** En cuántas decisiones ya evaluadas elegiste mejor que quedarte en el mercado. */
  /** Decisiones ya evaluadas a 90 días: cuántas le ganaron al mercado, de cuántas, y cuántas empataron (aparte). */
  vsMarket: { compared: number; beat: number; margin: number | null; even: number; buys: { compared: number; beat: number }; sells: { compared: number; beat: number } };
  stats: Record<'all' | 'buys' | 'sells' | 'withNote' | 'withoutNote' | 'acciones' | 'cedears', JournalStats>;
  /**
   * Ventas con ganancia: en cuántas ganaste plata y cuánto (las del mismo activo y día cuentan como una).
   * Siempre en dólares (en pesos solo si no hay datos del dólar), como el veredicto; `currency` dice en cuál.
   */
  closed: {
    currency: Currency;
    count: number;
    wins: number;
    losses: number;
    gained: number;
    lost: number;
    winRate: number | null;
    /** Lo que todavía tenés, medido igual: cuántos activos van ganando o perdiendo y cuánto */
    open: { count: number; wins: number; losses: number; gained: number; lost: number };
  };
  /** ¿La diferencia de aciertos entre los dos grupos es real (true) o puede ser casualidad (false)? */
  differences: Record<'buysSells' | 'accionesCedears' | 'note', boolean>;
}

/** ¿Y si no hubieras comprado ni vendido nada desde `since`? */
export interface HoldComparison {
  currency: Currency;
  since: string;
  firstDate: string | null;
  frozenValue: number;
  actualValue: number;
  cash: number;
  result: number;
  diff: number;
  trades: number;
  rows: { ticker: string; heldThen: number; heldNow: number; frozenValue: number; actualValue: number; cash: number; trades: number; diff: number }[];
}

export interface Costs {
  currency: Currency;
  fees: number;
  traded: number;
  operations: number;
  withoutFees: number;
  withheld: number;
  pctOfTraded: number;
  gain: number;
  pctOfGain: number | null;
  /** En pesos: comisiones llevadas a pesos de hoy, contra lo que le ganaste a la inflación (en dólares, null). */
  real: { fees: number; gain: number; pctOfGain: number | null } | null;
  byYear: { year: string; fees: number; traded: number; operations: number; pctOfTraded: number }[];
}

export interface SearchResult {
  ticker: string;
  name: string;
  type: AssetType;
  sector?: string;
  owned: boolean;
}

export interface Alert {
  id: number;
  ticker: string;
  direction: 'ARRIBA' | 'ABAJO';
  price: number;
  created_at: string;
  triggered_at: string | null;
  trigger_price: number | null;
  seen: number;
  current: number | null;
}

export interface ImportResult {
  committed: boolean;
  columns: Record<string, string | null>;
  rows: {
    line: number;
    date: string | null;
    type: OperationType | null;
    ticker: string | null;
    quantity: number | null;
    price: number | null;
    fees: number;
    note: string | null;
    errors: string[];
    ignored: string | null;
    status: 'ok' | 'error' | 'duplicada' | 'ignorada';
  }[];
  summary: { total: number; ok: number; errors: number; duplicates: number; ignored: number };
}

export type SimAlternative = 'activo' | 'dolar' | 'plazofijo' | 'inflacion' | 'colchon';

export interface Simulation {
  ticker: string;
  name: string;
  type: AssetType;
  currency: Currency;
  amount: number;
  invested: number;
  startDate: string;
  startPrice: number;
  units: number;
  /** Unidades enteras compradas ese día (en la escala de ese momento) y lo que sobró sin invertir, en pesos */
  bought: number;
  leftover: number;
  endDate: string;
  years: number;
  dividendsCash: number;
  results: (
    | { key: SimAlternative; label: string; available: false }
    | { key: SimAlternative; label: string; available: true; value: number; gain: number; return: number; annual: number | null }
  )[];
  worst: { date: string; return: number };
  best: { date: string; return: number };
  points: ({ date: string } & Record<SimAlternative, number | null>)[];
}

// ---------- Sueldo y gastos ----------

export type BudgetKind = 'INGRESO' | 'GASTO';
export interface BudgetItem {
  id: number;
  name: string;
  kind: BudgetKind;
}
export interface BudgetComparison {
  from: string;
  to: string;
  change: number;
  inflation: number;
  real: number;
}
type MonthPoint = { month: string; value: number };
export interface Budget {
  items: BudgetItem[];
  amounts: { item_id: number; month: string; amount: number }[];
  analysis: {
    leftover: { month: string; amount: number }[];
    income: { index: MonthPoint[]; comparison: BudgetComparison | null };
    expenses: { id: number; name: string; index: MonthPoint[]; comparison: BudgetComparison | null }[];
    inflation: MonthPoint[];
    lastInflationMonth: string | null;
  };
}

export class AuthError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) throw new AuthError(body.error ?? 'Sin sesión');
  if (!res.ok) throw new Error(body.error ?? `Error ${res.status}`);
  return body as T;
}

const post = <T>(path: string, data?: unknown) =>
  request<T>(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data) });
const del = (path: string) => request<void>(path, { method: 'DELETE' });
const q = (c: Currency, k: FxKind) => `currency=${c}&fx=${k}`;

export const api = {
  me: () => request<User>('/auth/me'),
  login: (email: string, password: string) => post<User>('/auth/login', { email, password }),
  register: (name: string, email: string, password: string) => post<User>('/auth/register', { name, email, password }),
  logout: () => post<void>('/auth/logout'),

  portfolio: (c: Currency, k: FxKind) => request<Portfolio>(`/portfolio?${q(c, k)}`),
  /** Objetivo: porcentaje entero de la cartera en CEDEARs (null lo quita) */
  setTarget: (cedear: number | null) => request<void>('/target', { method: 'PUT', body: JSON.stringify({ cedear }) }),
  history: (c: Currency, k: FxKind) => request<History>(`/history?${q(c, k)}`),
  journal: (c: Currency, k: FxKind) => request<Journal>(`/journal?${q(c, k)}`),
  hold: (since: string, c: Currency, k: FxKind) => request<HoldComparison>(`/hold?since=${since}&${q(c, k)}`),
  costs: (c: Currency, k: FxKind) => request<Costs>(`/costs?${q(c, k)}`),
  search: (text: string) => request<SearchResult[]>(`/search?q=${encodeURIComponent(text)}`),

  asset: (t: string, c: Currency, k: FxKind) => request<AssetDetail>(`/assets/${t}?${q(c, k)}`),
  addAsset: (ticker: string) => post<{ ticker: string; name: string; type: AssetType }>('/assets', { ticker }),
  deleteAsset: (t: string) => del(`/assets/${t}`),
  priceAt: (t: string, date: string) => request<{ date: string; close: number }>(`/assets/${t}/price?date=${date}`),

  addOperation: (t: string, op: NewOperation) => post<{ id: number }>(`/assets/${t}/operations`, op),
  operation: (id: number, c: Currency, k: FxKind) => request<OperationDetail>(`/operations/${id}?${q(c, k)}`),
  deleteOperation: (id: number) => del(`/operations/${id}`),
  updateOperation: (id: number, op: Pick<NewOperation, 'date' | 'quantity' | 'price' | 'fees'>) =>
    request<void>(`/operations/${id}`, { method: 'PUT', body: JSON.stringify(op) }),
  updateNote: (id: number, note: { note_title: string; note_body: string; note_link: string }) =>
    request<void>(`/operations/${id}/note`, { method: 'PUT', body: JSON.stringify(note) }),
  addImage: (operationId: number, image: Blob) =>
    request<{ id: number }>(`/operations/${operationId}/images`, { method: 'POST', body: image, headers: { 'Content-Type': image.type } }),
  deleteImage: (id: number) => del(`/images/${id}`),

  simulate: (ticker: string, amount: number, date: string, c: Currency, k: FxKind) =>
    request<Simulation>(`/simulate?ticker=${encodeURIComponent(ticker)}&amount=${amount}&date=${date}&${q(c, k)}`),
  alerts: () => request<Alert[]>('/alerts'),
  addAlert: (ticker: string, direction: 'ARRIBA' | 'ABAJO', price: number) => post<{ id: number }>('/alerts', { ticker, direction, price }),
  deleteAlert: (id: number) => del(`/alerts/${id}`),
  markAlertsSeen: () => post<void>('/alerts/seen'),

  importCsv: (csv: string, commit: boolean) => post<ImportResult>('/import', { csv, commit }),

  budget: () => request<Budget>('/budget'),
  addBudgetItem: (name: string, kind: BudgetKind) => post<{ id: number }>('/budget/items', { name, kind }),
  deleteBudgetItem: (id: number) => del(`/budget/items/${id}`),
  /** amount null borra el monto de ese mes */
  setBudgetAmount: (itemId: number, month: string, amount: number | null) =>
    request<void>('/budget/amounts', { method: 'PUT', body: JSON.stringify({ itemId, month, amount }) }),
  copyBudgetMonth: (month: string) => post<{ copied: number }>('/budget/copy', { month }),
};
