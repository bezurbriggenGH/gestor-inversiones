// Respaldo automático: una copia por día de la base y las fotos, y solo las últimas 7.
import './helpers.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { dataDir, run } from '../src/db.ts';
import { KEEP_BACKUPS, backupDir, dailyBackup } from '../src/services/backup.ts';

describe('Respaldo automático', () => {
  run("INSERT INTO users (id, name, email, password_hash) VALUES (1, 'Prueba', 'prueba@test.com', 'x')");
  run("INSERT INTO assets (ticker, symbol, name, type) VALUES ('AAA', 'AAA.BA', 'Prueba', 'ACCION')");
  run("INSERT INTO operations (user_id, ticker, type, date, quantity, price) VALUES (1, 'AAA', 'COMPRA', '2025-01-02', 10, 100)");
  mkdirSync(join(dataDir, 'fotos', '1'), { recursive: true });
  writeFileSync(join(dataDir, 'fotos', '1', 'ticket.jpg'), 'foto');

  test('la copia tiene las operaciones y las fotos', () => {
    const dir = dailyBackup('2026-11-20')!;
    const copia = new DatabaseSync(join(dir, 'finanzas.db'));
    assert.equal((copia.prepare('SELECT COUNT(*) AS n FROM operations').get() as { n: number }).n, 1);
    copia.close();
    assert.ok(existsSync(join(dir, 'fotos', '1', 'ticket.jpg')));
  });

  test('una sola copia por día: la segunda vez no hace nada', () => {
    assert.equal(dailyBackup('2026-11-20'), null);
  });

  test(`se conservan las últimas ${KEEP_BACKUPS}: con 9 días, se borran las 2 más viejas`, () => {
    for (let d = 21; d <= 28; d++) dailyBackup(`2026-11-${d}`);
    assert.deepEqual(readdirSync(backupDir).sort(), ['2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28']);
  });
});
