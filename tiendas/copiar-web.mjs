// Copia la app web (la misma que se sube a cielo.nucleodigital.studio) a tiendas/www,
// que es lo que Capacitor mete dentro de la app de Android y de iPhone.
// Se deja fuera lo que no forma parte de la app: herramientas, Supabase, estadísticas, etc.
import { cpSync, rmSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const destino = join(aqui, 'www');

const FUERA = new Set([
  '.git', '.github', '.gitignore', '.htaccess', 'README.md',
  'tiendas', 'herramientas', 'supabase',
  // Páginas de administración y del servidor: solo en la web.
  'estadisticas.html', 'cupones.html', 'solicitudes.html', 'aviso-solicitud.php',
]);

rmSync(destino, { recursive: true, force: true });
mkdirSync(destino, { recursive: true });
for (const nombre of readdirSync(raiz)) {
  if (FUERA.has(nombre)) continue;
  cpSync(join(raiz, nombre), join(destino, nombre), { recursive: true });
}
console.log('App web copiada a tiendas/www');
