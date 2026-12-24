// Ejecuta el mismo cálculo de apps-script/Codigo.gs fuera de Google, con los CSV de datos/,
// y escribe el tablero en docs/index.html.   Uso:  node scripts/construir_tablero.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ruta = p => fileURLToPath(new URL('../' + p, import.meta.url));
const TABLAS = ['Empresas', 'Eventos', 'Asistencia_historica', 'Encuestas_historicas', 'Config',
  'Respuestas_Asistencia', 'Respuestas_Encuesta', 'Voz_historica', 'Movimientos_crm'];

function leerCsv(texto) {
  const filas = []; let fila = [], campo = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) { if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') comillas = false; else campo += c; }
    else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = ''; }
    else if (c !== '\r') campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  const cols = filas.shift();
  return filas.map(f => Object.fromEntries(cols.map((c, i) => [c, f[i]])));
}

export function calcular() {
  const tabs = Object.fromEntries(TABLAS.map(n => [n, leerCsv(readFileSync(ruta(`datos/${n}.csv`), 'utf8'))]));
  const corte = tabs.Config.find(r => r.Parametro === 'FECHA_CORTE').Valor;
  // Sustitutos mínimos de los servicios de Google que usa el cálculo
  const Utilities = {
    DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
    computeDigest: (alg, s) => [...createHash(alg).update(s, 'utf8').digest()],
    formatDate: () => corte + ' 06:00',
  };
  const ctx = vm.createContext({ Utilities, Logger: console });
  vm.runInContext(readFileSync(ruta('apps-script/Codigo.gs'), 'utf8'), ctx);
  const res = ctx.procesar_(tabs, 'frase-de-demostracion', corte);
  return { tabs, res, html: ctx.generarHtml_(res.datos, readFileSync(ruta('plantilla/tablero.html'), 'utf8')) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { res, html } = calcular();
  mkdirSync(ruta('docs'), { recursive: true });
  writeFileSync(ruta('docs/index.html'), html);
  const d = res.datos;
  console.log(`Tablero listo: docs/index.html · ${d.empresas.length} afiliados · ${d.empresas.filter(e => e.prio === 'Alta').length} en Prioridad Alta`);
}
