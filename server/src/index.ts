import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { router } from './routes.ts';
import { syncAll } from './services/sync.ts';
import { cleanAllHistories } from './services/clean.ts';
import { dailyBackup } from './services/backup.ts';
import { run } from './db.ts';
import { trustProxy } from './util.ts';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', trustProxy());

// Encabezados de seguridad básicos
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '2mb' }));
app.use('/api', router);
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

// En producción el mismo servidor entrega el frontend ya compilado (client/dist)
const clientDist = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(join(clientDist, 'index.html')));
}

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = typeof err?.status === 'number' ? err.status : 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 && !err?.status ? 'Error interno del servidor' : err.message });
});

// Copia del día de la base y las fotos (data/respaldos), antes de las correcciones automáticas de abajo.
// Si falla, la app arranca igual.
const backup = () => {
  try {
    const dir = dailyBackup();
    if (dir) console.log(`[respaldo] copia guardada en ${dir}`);
  } catch (err) {
    console.error('[respaldo] no se pudo hacer la copia del día:', err);
  }
};
backup();

// Corrige lo que ya estaba guardado (cambios de ratio no informados, dividendos imposibles)
cleanAllHistories();

const PORT = Number(process.env.PORT ?? 3001);
// Solo se aceptan conexiones de esta misma compu: la app es de uso personal. Sin esto, cualquiera en el
// mismo wifi podría abrirla y probar contraseñas. Para usarla desde otro equipo de la red: HOST=0.0.0.0.
const HOST = process.env.HOST ?? '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`API lista en http://${HOST === '127.0.0.1' ? 'localhost' : HOST}:${PORT}`);
  // Actualiza al arrancar y cada 1 hora mientras el servidor esté prendido.
  // Si estuvo apagado, la primera actualización completa los días que falten.
  const tick = () => {
    run('DELETE FROM sessions WHERE expires_at < ?', Date.now());
    backup(); // si la app queda prendida de un día para el otro
    syncAll();
  };
  tick();
  setInterval(tick, 60 * 60_000);
});
