// Comparativa y simulador: casos que antes daban números engañosos.
import './helpers.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/db.ts';
import { buildHistory, usdIndexInPesos } from '../src/services/history.ts';
import { simulate } from '../src/services/simulator.ts';
import { buildAssetDetail, buildPortfolio, loadFx } from '../src/services/portfolio.ts';

// Precios y dólar planos, e inflación en cero (IPC de 0% desde diciembre de 2024): las cuentas se sacan a mano
run("INSERT INTO index_values (series, date, value) VALUES ('ipc', '2024-12-31', 0)");
for (const date of ['2025-01-02', '2025-03-03', '2025-06-02', '2025-07-01']) {
  run("INSERT INTO fx_rates (kind, date, sell) VALUES ('bolsa', ?, 1000)", date);
}

describe('Vendiste mucho más de lo que pusiste', () => {
  // Compro 10 a $100 ($1.000). Triplica y vendo 8 a $300 ($2.400). Me quedan 2 que valen $600.
  run("INSERT INTO users (id, name, email, password_hash) VALUES (1, 'Prueba', 'prueba@test.com', 'x')");
  run("INSERT INTO assets (ticker, symbol, name, type) VALUES ('AAA', 'AAA.BA', 'Prueba', 'ACCION')");
  run("INSERT INTO user_assets (user_id, ticker) VALUES (1, 'AAA')");
  for (const [date, px] of [['2025-01-02', 100], ['2025-06-02', 300], ['2025-07-01', 300]] as const) {
    run("INSERT INTO prices (ticker, date, close) VALUES ('AAA', ?, ?)", date, px);
  }
  run("INSERT INTO operations (user_id, ticker, type, date, quantity, price) VALUES (1, 'AAA', 'COMPRA', '2025-01-02', 10, 100)");
  run("INSERT INTO operations (user_id, ticker, type, date, quantity, price) VALUES (1, 'AAA', 'VENTA', '2025-06-02', 8, 300)");
  const h = buildHistory(1, 'ARS', 'bolsa');

  test('la ganancia contra la inflación: $2.000 sobre lo máximo puesto ($1.000) = +200%, igual que sin inflación', () => {
    // Con inflación cero, esa plata "valdría" 1.000 − 2.400 = −1.400. Ganancia real = 600 − (−1.400) = 2.000, lo
    // mismo que la ganancia en pesos. El % va sobre la misma base que la ganancia sin descontar: lo máximo que
    // llegaste a tener puesto ($1.000). Antes era 600 ÷ (−1.400) − 1: sin porcentaje posible.
    assert.equal(h.realReturn!.gain, 2000);
    assert.equal(h.realReturn!.pct, 2);
    assert.equal(buildPortfolio(1, 'ARS', 'bolsa').summary.totalGainPct, 2);
  });

  test('la alternativa queda en −1.400 (no alcanzaba para esa venta) y no se le calcula porcentaje', () => {
    const infl = h.benchmarks.find((b) => b.key === 'inflacion')!;
    assert.equal(infl.value, -1400);
    assert.equal(infl.diff, 2000);
    assert.equal(infl.diffPct, null);
  });

  test('seis meses no se anualizan', () => {
    assert.equal(h.portfolio!.irr, null);
  });
});

describe('Un índice que empieza después de tu primera operación no se compara', () => {
  // La primera compra es del 02/01/2025. El S&P 500 tiene datos recién desde el 03/03/2025 ($100) y el Merval
  // desde el 02/01/2025. Antes, la compra del 02/01 "compraba" S&P al precio del 03/03, que no era el de ese día:
  // con el SPY de 2019 ($194) contra el primer dato guardado, de 2022 ($1.618), eran 8 veces menos unidades.
  test('el S&P 500 queda sin comparar y dice desde cuándo tiene datos; el Merval sí se compara', () => {
    for (const date of ['2025-03-03', '2025-07-01']) run("INSERT INTO index_values (series, date, value) VALUES ('spy', ?, 100)", date);
    for (const date of ['2025-01-02', '2025-07-01']) run("INSERT INTO index_values (series, date, value) VALUES ('merval', ?, 100)", date);
    const b = buildHistory(1, 'ARS', 'bolsa');
    const spy = b.benchmarks.find((x) => x.key === 'spy')!;
    assert.equal(spy.available, false);
    assert.equal(spy.value, null);
    assert.equal(spy.diff, null);
    assert.equal(spy.startsAfter, '2025-03-03');
    assert.ok(b.points.every((p) => p.benchmarks.spy === null)); // tampoco se dibuja
    // Merval plano: 10 unidades a $100, vendo 24 → quedan −14 × $100 = −$1.400, igual que la inflación en cero
    const merval = b.benchmarks.find((x) => x.key === 'merval')!;
    assert.equal(merval.available, true);
    assert.equal(merval.startsAfter, null);
    assert.equal(merval.value, -1400);
  });
});

describe('Simulador: dividendos netos de la retención', () => {
  // $1.000 en una acción local a $100 → 10 acciones. Paga $10 por acción: $100 brutos, 7% de retención → $93.
  run("INSERT INTO assets (ticker, symbol, name, type) VALUES ('SIM', 'SIM.BA', 'Simulada', 'ACCION')");
  for (const date of ['2025-01-02', '2025-03-03', '2025-07-01']) run("INSERT INTO prices (ticker, date, close) VALUES ('SIM', ?, 100)", date);
  run("INSERT INTO dividend_events (ticker, date, amount) VALUES ('SIM', '2025-03-03', 10)");

  test('cobra $93, no $100, igual que la cartera', () => {
    const sim = simulate('SIM', 1000, '2025-01-02', 'ARS', 'bolsa');
    assert.ok(Math.abs(sim.dividendsCash - 93) < 1e-9);
    const activo = sim.results.find((r) => r.key === 'activo')!;
    assert.ok(activo.available && Math.abs(activo.value - 1093) < 1e-9);
  });
});

describe('Simulador: una fecha anterior a las cotizaciones del dólar', () => {
  // El dólar guardado empieza el 02/01/2025 ($1.000). VIE tiene precios desde el 03/06/2024.
  // Antes, $1.000 del 03/06/2024 se pasaban con el dólar de 2025, que no es el de ese día.
  run("INSERT INTO assets (ticker, symbol, name, type) VALUES ('VIE', 'VIE.BA', 'Vieja', 'ACCION')");
  for (const date of ['2024-06-03', '2025-01-02', '2025-07-01']) run("INSERT INTO prices (ticker, date, close) VALUES ('VIE', ?, 100)", date);

  test('se rechaza y dice desde cuándo hay cotizaciones, en dólares y también en pesos (la alternativa "dólar" usa el mismo dato)', () => {
    assert.throws(() => simulate('VIE', 1000, '2024-06-03', 'USD', 'bolsa'), /dólar MEP desde el 02\/01\/2025/);
    assert.throws(() => simulate('VIE', 1000, '2024-06-03', 'ARS', 'bolsa'), /dólar MEP desde el 02\/01\/2025/);
  });

  test('desde el primer día con cotización sí se simula: $1.000 a $1.000 por dólar = US$ 1', () => {
    const sim = simulate('VIE', 1000, '2025-01-02', 'USD', 'bolsa');
    assert.equal(sim.invested, 1);
  });
});

describe('Gráfico de un activo en dólares: solo desde que hay cotización del dólar', () => {
  // VIE tiene precios desde el 03/06/2024 y el dólar guardado empieza el 02/01/2025
  test('en pesos está todo el historial; en dólares arranca el 02/01/2025 ($100 a $1.000 por dólar = US$ 0,10)', () => {
    run("INSERT INTO user_assets (user_id, ticker) VALUES (1, 'VIE')");
    assert.equal(buildAssetDetail(1, 'VIE', 'ARS', 'bolsa').series[0].date, '2024-06-03');
    const usd = buildAssetDetail(1, 'VIE', 'USD', 'bolsa').series;
    assert.equal(usd[0].date, '2025-01-02');
    assert.equal(usd[0].close, 0.1);
  });
});

describe('Simulador en dólares: cada dividendo con el dólar del día en que se cobró', () => {
  // $1.000 → 10 acciones a $100. El 02/03/2026 cobra $93 netos con el dólar a $1.000 (US$ 0,093).
  // Después el dólar pasa a $2.000. Antes los $93 se pasaban con el dólar del final: US$ 0,0465.
  run("INSERT INTO assets (ticker, symbol, name, type) VALUES ('SIU', 'SIU.BA', 'Simulada', 'ACCION')");
  for (const [date, usd] of [['2026-01-02', 1000], ['2026-03-02', 1000], ['2026-06-01', 2000]] as const) {
    run("INSERT INTO prices (ticker, date, close) VALUES ('SIU', ?, 100)", date);
    run("INSERT INTO fx_rates (kind, date, sell) VALUES ('bolsa', ?, ?)", date, usd);
  }
  run("INSERT INTO dividend_events (ticker, date, amount) VALUES ('SIU', '2026-03-02', 10)");

  test('US$ 0,093 de dividendos, no US$ 0,0465; el activo termina en US$ 0,50 + 0,093', () => {
    const sim = simulate('SIU', 1000, '2026-01-02', 'USD', 'bolsa');
    assert.ok(Math.abs(sim.dividendsCash - 0.093) < 1e-9);
    const activo = sim.results.find((r) => r.key === 'activo')!;
    assert.ok(activo.available && Math.abs(activo.value - (10 * 100) / 2000 - 0.093) < 1e-9);
  });
});

describe('Oro y Bitcoin: series en dólares pasadas a pesos con el dólar de cada día', () => {
  // Con el dólar CCL (aparte del MEP de los otros casos): $1.000 el 02/01/2025 y $1.500 el 01/07/2025.
  // Bitcoin: US$ 50.000 → US$ 60.000. Compro $1.000 de una acción que no se mueve.
  run("INSERT INTO users (id, name, email, password_hash) VALUES (2, 'Cripto', 'cripto@test.com', 'x')");
  run("INSERT INTO assets (ticker, symbol, name, type) VALUES ('BBB', 'BBB.BA', 'Plana', 'ACCION')");
  run("INSERT INTO user_assets (user_id, ticker) VALUES (2, 'BBB')");
  for (const [date, ccl, btc] of [['2025-01-02', 1000, 50000], ['2025-07-01', 1500, 60000]] as const) {
    run("INSERT INTO prices (ticker, date, close) VALUES ('BBB', ?, 100)", date);
    run("INSERT INTO fx_rates (kind, date, sell) VALUES ('contadoconliqui', ?, ?)", date, ccl);
    run("INSERT INTO index_values (series, date, value) VALUES ('bitcoin', ?, ?)", date, btc);
  }
  // Un dato de Bitcoin anterior al primer dólar guardado: no se sabe a cuántos pesos equivalía
  run("INSERT INTO index_values (series, date, value) VALUES ('bitcoin', '2024-12-30', 40000)");
  // Bitcoin cotiza el sábado 04/01/2025: se usa el dólar del viernes 03 (no hay) → el del jueves 02
  run("INSERT INTO index_values (series, date, value) VALUES ('bitcoin', '2025-01-04', 55000)");
  // El oro tiene datos recién desde el 03/03/2025, después de la primera compra
  for (const date of ['2025-03-03', '2025-07-01']) run("INSERT INTO index_values (series, date, value) VALUES ('oro', ?, 3000)", date);
  run("INSERT INTO operations (user_id, ticker, type, date, quantity, price) VALUES (2, 'BBB', 'COMPRA', '2025-01-02', 10, 100)");

  test('cada día con su dólar; antes del primer dólar no hay dato; el sábado usa el último dólar', () => {
    const s = usdIndexInPesos('bitcoin', loadFx('contadoconliqui'));
    assert.deepEqual(s.dates, ['2025-01-02', '2025-01-04', '2025-07-01']);
    assert.deepEqual(s.values, [50_000_000, 55_000_000, 90_000_000]); // 50.000 × 1.000; 55.000 × 1.000; 60.000 × 1.500
  });

  test('en pesos: $1.000 compran 1/50.000 de Bitcoin, que hoy vale 1/50.000 × $90.000.000 = $1.800', () => {
    const btc = buildHistory(2, 'ARS', 'contadoconliqui').benchmarks.find((b) => b.key === 'bitcoin')!;
    assert.equal(btc.available, true);
    assert.ok(Math.abs(btc.value! - 1800) < 1e-6);
    assert.ok(Math.abs(btc.diff! - (1000 - 1800)) < 1e-6); // la acción plana vale $1.000
  });

  test('en dólares rinde lo mismo que Bitcoin en dólares: US$ 1 → US$ 1,20 (+20%)', () => {
    const btc = buildHistory(2, 'USD', 'contadoconliqui').benchmarks.find((b) => b.key === 'bitcoin')!;
    assert.ok(Math.abs(btc.value! - 1.2) < 1e-9);
  });

  test('feriado en EE.UU. (hay dólar, no hay precio): último precio × el dólar de ESE día, no el del día del precio', () => {
    // Una serie con precio el 02/01/2025 (US$ 100) y sin precio el 01/07/2025, que acá sí tiene dólar ($1.500)
    run("INSERT INTO index_values (series, date, value) VALUES ('feriado', '2025-01-02', 100)");
    const s = usdIndexInPesos('feriado', loadFx('contadoconliqui'));
    assert.equal(s.at('2025-01-02'), 100 * 1000);
    assert.equal(s.at('2025-07-01'), 100 * 1500); // antes: 100 × 1.000 (el dólar del 02/01)
  });

  test('el oro, con datos desde después de la primera compra, no se compara', () => {
    const oro = buildHistory(2, 'ARS', 'contadoconliqui').benchmarks.find((b) => b.key === 'oro')!;
    assert.equal(oro.available, false);
    assert.equal(oro.startsAfter, '2025-03-03');
  });
});

describe('Contra la inflación, con muchas ventas: la misma base que la ganancia sin descontar', () => {
  // Inflación de 10% en enero de 2026 (repartida en sus 31 días). Compro 10 a $100 el 02/01 ($1.000) y el 30/01
  // vendo 9 a $150 ($1.350). Me queda 1 que hoy vale $150. Ganancia sin descontar: 1.350 + 150 − 1.000 = $500,
  // sobre lo máximo puesto ($1.000) = +50%.
  run("INSERT INTO users (id, name, email, password_hash) VALUES (7, 'Base', 'base@test.com', 'x')");
  run("INSERT INTO assets (ticker, symbol, name, type) VALUES ('BAS', 'BAS.BA', 'Prueba', 'ACCION')");
  run("INSERT INTO user_assets (user_id, ticker) VALUES (7, 'BAS')");
  run("INSERT INTO index_values (series, date, value) VALUES ('ipc', '2026-01-31', 10), ('ipc', '2026-02-28', 0)");
  for (const [date, px] of [['2026-01-02', 100], ['2026-01-30', 150], ['2026-02-27', 150]] as const) {
    run("INSERT INTO prices (ticker, date, close) VALUES ('BAS', ?, ?)", date, px);
    run("INSERT OR IGNORE INTO fx_rates (kind, date, sell) VALUES ('bolsa', ?, 1000)", date);
  }
  run("INSERT INTO operations (user_id, ticker, type, date, quantity, price) VALUES (7, 'BAS', 'COMPRA', '2026-01-02', 10, 100)");
  run("INSERT INTO operations (user_id, ticker, type, date, quantity, price) VALUES (7, 'BAS', 'VENTA', '2026-01-30', 9, 150)");

  test('el % real no puede salir mayor que el nominal por usar otra base', () => {
    const real = buildHistory(7, 'ARS', 'bolsa').realReturn!;
    const nominal = buildPortfolio(7, 'ARS', 'bolsa').summary.totalGainPct;
    assert.ok(Math.abs(nominal - 0.5) < 1e-9);
    // Con inflación positiva, la ganancia real es menor que la nominal y se divide por lo máximo puesto en pesos
    // de hoy (un poco más que $1.000): el % real tiene que quedar debajo del 50%
    assert.ok(real.gain < 500);
    assert.ok(real.pct! < nominal);
    assert.ok(real.pct! > 0);
  });
});
