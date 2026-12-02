// Tramos de precio congelado: el mismo cierre varias ruedas seguidas, sin operaciones (volumen 0).
// Lo usan el control de calidad (quality.ts, qué precios sirven) y la corrección de datos (clean.ts, que solo
// corrige con precios que sirven). Está aparte para que los dos lo compartan sin depender uno del otro.

/** Ruedas seguidas con el mismo precio y sin volumen para decir que el precio está quieto. */
export const STUCK_SESSIONS = 10;

/**
 * Desde qué fecha sirven los precios de un activo: el primer precio guardado o, si después hubo un tramo con
 * el precio quieto (el mismo cierre 10 ruedas o más, sin operaciones), el primer precio posterior a ese tramo.
 * Ejemplo: Disney figuró a $10.416 desde mayo de 2024 hasta el 01/12/2026; sus precios sirven recién desde el
 * día en que volvió a moverse. Muchos CEDEARs tienen tramos así en 2019 y 2020; por eso no se descarta el activo
 * entero, solo ese período. `rows` ordenadas por fecha. Devuelve null si no hay precios.
 */
export function reliableStart(rows: { date: string; close: number; volume?: number | null }[]): string | null {
  if (rows.length === 0) return null;
  let start = rows[0].date;
  let run = 0;
  for (let i = 0; i < rows.length; i++) {
    const same = i > 0 && rows[i].close === rows[i - 1].close && rows[i].volume === 0 && rows[i - 1].volume === 0;
    run = same ? run + 1 : 1;
    // Mientras dura el tramo, los precios sirven recién desde el día siguiente (si lo hay)
    if (run >= STUCK_SESSIONS) start = rows[i + 1]?.date ?? rows[i].date;
  }
  return start;
}
