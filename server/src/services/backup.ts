// Respaldo automático: una copia por día de la base y de las fotos, en data/respaldos.
//
// La app guarda todo en un solo archivo (finanzas.db). Si se borra o se pisa por error, sin una copia se
// pierden todas las operaciones. Por eso, al arrancar y después una vez por día, se guarda una copia
// completa y se conservan las últimas 7: alcanza para volver atrás una semana.
//
// Para volver a una copia: apagar la app, reemplazar data/finanzas.db por la copia (renombrándola a
// finanzas.db, y borrando finanzas.db-wal y finanzas.db-shm si están) y copiar las fotos de ese día a
// data/fotos.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir, db } from '../db.ts';
import { arDate } from '../util.ts';

/** Cuántas copias diarias se conservan. */
export const KEEP_BACKUPS = 7;

export const backupDir = join(dataDir, 'respaldos');

/**
 * Hace la copia del día si todavía no está. Devuelve la carpeta de la copia, o null si ya existía.
 * `VACUUM INTO` copia la base entera de forma segura aunque la app la esté usando (incluye lo que todavía
 * está en el archivo -wal, que una copia del archivo a mano se perdería).
 */
export function dailyBackup(today = arDate()): string | null {
  const dir = join(backupDir, today);
  if (existsSync(join(dir, 'finanzas.db'))) return null;
  mkdirSync(dir, { recursive: true });
  db.prepare('VACUUM INTO ?').run(join(dir, 'finanzas.db'));
  const photos = join(dataDir, 'fotos');
  if (existsSync(photos)) cpSync(photos, join(dir, 'fotos'), { recursive: true });
  // Se borran las más viejas: las carpetas se llaman AAAA-MM-DD, así que ordenarlas por nombre es por fecha
  const days = readdirSync(backupDir)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  for (const old of days.slice(0, Math.max(0, days.length - KEEP_BACKUPS))) rmSync(join(backupDir, old), { recursive: true, force: true });
  return dir;
}
