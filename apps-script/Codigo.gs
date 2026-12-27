/**
 * Red Talento Andino · Tablero integral de afiliados (Google Apps Script)
 *
 *   1. Menú de la hoja de cálculo.
 *   2. Creación de los formularios de asistencia y encuesta.
 *   3. Actualización automática y alertas por correo.
 *   4. App web que muestra el tablero.
 *   5. Cálculo: seudónimos, semáforo de salud, alerta de no renovación y modelo M_*.
 *   6. Datos adicionales del tablero: segmentos, temas y comentarios.
 *
 * Organización y datos ficticios. Instrucciones de instalación en el README.
 */
// Reemplazar por los identificadores propios de Google Drive
const SHEET_ID = 'ID_DE_LA_HOJA_BASE';
const CARPETA_ID = 'ID_DE_LA_CARPETA';
const TABLERO_ID = 'ID_DEL_HTML_DEL_TABLERO';      // archivo que muestra la app web
const PLANTILLA_ID = 'ID_DE_LA_PLANTILLA';         // plantilla/tablero.html
const ZONA = 'America/Bogota';

const CARGOS = ['Alta dirección (C-level / VP)', 'Dirección / Gerencia', 'Jefatura / Coordinación',
  'Profesional / Analista / Consultor', 'Estudiante / Practicante', 'Otro'];
const AUTORIZACION = 'Autorizo a Red Talento Andino a tratar mis datos personales para fines de gestión de la afiliación y medición de la experiencia, conforme a la Ley 1581 de 2012 y su política de tratamiento de datos.';
const AYUDA_NIT = 'Sin dígito de verificación. En la fase de prueba se puede escribir el ID_EMPRESA (por ejemplo, EMP-0002).';

// Títulos exactos de las preguntas de los formularios
const F = {
  EVENTO: 'Evento', NIT: 'NIT de la empresa', CEDULA: 'Número de cédula', CARGO: 'Nivel de cargo',
  AFIL: '¿Tu empresa está afiliada a la Red?', MOD: 'Modalidad', SAT: 'Satisfacción general',
  CONF: 'Calidad de los conferencistas', REL: 'Relevancia de los temas',
  NPS_EV: '¿Qué tan probable es que recomiendes este espacio a un colega?',
  NPS_ACT: '¿Qué tan probable es que recomiendes la Red a un colega?', TS: 'Marca temporal',
  MEJORAR: '¿Qué deberíamos mejorar?'
};

/* ============================ 1. MENÚ ============================ */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Tablero')
    .addItem('Actualizar tablero ahora', 'actualizarTablero')
    .addItem('Actualizar lista de eventos', 'actualizarEventos')
    .addItem('Enviar resumen de alertas ahora', 'resumenSemanalAlertas')
    .addSeparator()
    .addItem('Configurar frase secreta', 'configurarSal')
    .addItem('Activar actualización automática', 'instalarActivadores')
    .addSeparator()
    .addItem('Crear formularios (solo una vez)', 'crearFormularios')
    .addToUi();
}

/* ===================== 2. FORMULARIOS (ya creados) ===================== */
function crearFormularios() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('FORM_ASISTENCIA')) {
    throw new Error('Los formularios ya existen. Usa "Actualizar lista de eventos".');
  }
  const eventos = leerEventos_(ss);
  const fa = FormApp.create('Red Talento Andino · Registro de asistencia');
  fa.setDescription('Registro de asistencia a los espacios de Red Talento Andino. Tus datos se usan de forma seudonimizada para medir la participación de las empresas afiliadas.');
  fa.addListItem().setTitle(F.EVENTO).setChoiceValues(eventos).setRequired(true);
  fa.addTextItem().setTitle(F.NIT).setHelpText(AYUDA_NIT).setRequired(true);
  fa.addTextItem().setTitle(F.CEDULA).setRequired(true);
  fa.addListItem().setTitle(F.CARGO).setChoiceValues(CARGOS).setRequired(true);
  fa.addTextItem().setTitle('Ciudad');
  fa.addCheckboxItem().setTitle('Autorización de tratamiento de datos').setChoiceValues([AUTORIZACION]).setRequired(true);
  fa.setDestination(FormApp.DestinationType.SPREADSHEET, SHEET_ID);

  const fe = FormApp.create('Red Talento Andino · Encuesta de experiencia y NPS');
  fe.setDescription('Cuéntanos cómo te fue en el espacio. Toma menos de 2 minutos.');
  fe.addListItem().setTitle(F.EVENTO).setChoiceValues(eventos).setRequired(true);
  fe.addTextItem().setTitle(F.NIT).setHelpText(AYUDA_NIT).setRequired(true);
  fe.addTextItem().setTitle(F.CEDULA).setRequired(true);
  fe.addMultipleChoiceItem().setTitle(F.AFIL).setChoiceValues(['Sí', 'No', 'No sé']).setRequired(true);
  fe.addMultipleChoiceItem().setTitle(F.MOD).setChoiceValues(['Presencial', 'Virtual']).setRequired(true);
  fe.addScaleItem().setTitle(F.SAT).setBounds(1, 5).setLabels('Muy baja', 'Muy alta').setRequired(true);
  fe.addScaleItem().setTitle(F.CONF).setBounds(1, 5).setLabels('Muy baja', 'Muy alta').setRequired(true);
  fe.addScaleItem().setTitle(F.REL).setBounds(1, 5).setLabels('Muy baja', 'Muy alta').setRequired(true);
  fe.addScaleItem().setTitle(F.NPS_EV).setBounds(0, 10).setLabels('Nada probable', 'Muy probable').setRequired(true);
  fe.addScaleItem().setTitle(F.NPS_ACT).setBounds(0, 10).setLabels('Nada probable', 'Muy probable').setRequired(true);
  fe.addParagraphTextItem().setTitle('¿Qué deberíamos mejorar?');
  fe.addCheckboxItem().setTitle('Autorización de tratamiento de datos').setChoiceValues([AUTORIZACION]).setRequired(true);
  fe.setDestination(FormApp.DestinationType.SPREADSHEET, SHEET_ID);

  props.setProperty('FORM_ASISTENCIA', fa.getId());
  props.setProperty('FORM_ENCUESTA', fe.getId());
  SpreadsheetApp.flush();
  Utilities.sleep(4000);
  // Si la base trae respuestas simuladas con el mismo nombre, se conservan aparte en vez de perderse
  ['Respuestas_Asistencia', 'Respuestas_Encuesta'].forEach(function (n) {
    const viejo = ss.getSheetByName(n);
    if (viejo && !viejo.getFormUrl()) viejo.setName(n + '_simuladas');
  });
  ss.getSheets().forEach(function (sh) {
    const url = sh.getFormUrl() || '';
    if (url.indexOf(fa.getId()) >= 0) sh.setName('Respuestas_Asistencia');
    if (url.indexOf(fe.getId()) >= 0) sh.setName('Respuestas_Encuesta');
  });
  const carpeta = DriveApp.getFolderById(CARPETA_ID);
  DriveApp.getFileById(fa.getId()).moveTo(carpeta);
  DriveApp.getFileById(fe.getId()).moveTo(carpeta);
  const hoja = ss.getSheetByName('Formularios') || ss.insertSheet('Formularios');
  hoja.clear();
  hoja.getRange(1, 1, 3, 3).setValues([
    ['Formulario', 'Enlace para responder', 'Enlace de edición'],
    ['Registro de asistencia', fa.getPublishedUrl(), fa.getEditUrl()],
    ['Encuesta de experiencia y NPS', fe.getPublishedUrl(), fe.getEditUrl()]
  ]);
}

function actualizarEventos() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const eventos = leerEventos_(ss);
  const props = PropertiesService.getScriptProperties();
  ['FORM_ASISTENCIA', 'FORM_ENCUESTA'].forEach(function (k) {
    const id = props.getProperty(k);
    if (!id) return;
    const item = FormApp.openById(id).getItems(FormApp.ItemType.LIST)
      .filter(function (it) { return it.getTitle() === F.EVENTO; })[0];
    if (item) item.asListItem().setChoiceValues(eventos);
  });
}

function leerEventos_(ss) {
  const datos = ss.getSheetByName('Eventos').getDataRange().getValues();
  const enc = datos.shift();
  const iN = enc.indexOf('N_EVENTO'), iE = enc.indexOf('Evento');
  return datos.filter(function (r) { return r[iN] !== ''; })
    .sort(function (a, b) { return b[iN] - a[iN]; })
    .map(function (r) { return r[iN] + ' - ' + r[iE]; });
}

/* ================== 3. ACTUALIZACIÓN AUTOMÁTICA ================== */
function configurarSal() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Frase secreta (SAL_SEUDONIMOS)',
    'Escribe una frase larga y guárdala fuera de Google. No la cambies después: cambiarían los IDs seudónimos.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || !r.getResponseText().trim()) return;
  PropertiesService.getScriptProperties().setProperty('SAL_SEUDONIMOS', r.getResponseText().trim());
  ui.alert('Frase guardada en las propiedades del script.');
}

function instalarActivadores() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['alRecibirRespuesta', 'actualizarTablero', 'resumenSemanalAlertas'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  const ss = SpreadsheetApp.openById(SHEET_ID);
  ScriptApp.newTrigger('alRecibirRespuesta').forSpreadsheet(ss).onFormSubmit().create();
  ScriptApp.newTrigger('actualizarTablero').timeBased().everyDays(1).atHour(6).inTimezone(ZONA).create();
  ScriptApp.newTrigger('resumenSemanalAlertas').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).inTimezone(ZONA).create();
  hojaEjecutivas_(ss);
  actualizarTablero();
  try { SpreadsheetApp.getUi().alert('Listo: el tablero se actualiza con cada respuesta y cada día a las 6 a. m. Las ejecutivas reciben un resumen de alertas cada lunes a las 7 a. m. y un aviso cuando un afiliado entra en Prioridad Alta. Registra sus correos en la pestaña Ejecutivas.'); } catch (e) {}
}

/** Activador de formulario: si ya hay un cálculo en curso, deja marcado que hay datos nuevos y ese cálculo vuelve a correr. */
function alRecibirRespuesta() {
  PropertiesService.getScriptProperties().setProperty('PENDIENTE', '1');
  actualizarTablero();
}

function actualizarTablero() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('PENDIENTE', '1');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;          // otra ejecución está calculando y recogerá los datos nuevos
  try {
    let vueltas = 0;
    while (props.getProperty('PENDIENTE') === '1' && vueltas < 5) {
      props.setProperty('PENDIENTE', '0');
      calcularYPublicar_();
      vueltas++;
    }
  } finally {
    lock.releaseLock();
  }
}

function leerYProcesar_() {
  const sal = PropertiesService.getScriptProperties().getProperty('SAL_SEUDONIMOS');
  if (!sal) throw new Error('Falta la frase secreta: menú Tablero > Configurar frase secreta.');
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const tabs = {};
  ['Empresas', 'Eventos', 'Asistencia_historica', 'Encuestas_historicas', 'Config', 'Respuestas_Asistencia', 'Respuestas_Encuesta', 'Voz_historica', 'Movimientos_crm']
    .forEach(function (n) { const sh = ss.getSheetByName(n); if (sh) tabs[n] = leerHoja_(sh); });
  ['Respuestas_Asistencia', 'Respuestas_Encuesta'].forEach(function (n) {   // respuestas simuladas + respuestas reales del formulario
    const sh = ss.getSheetByName(n + '_simuladas');
    if (sh) tabs[n] = leerHoja_(sh).concat(tabs[n] || []);
  });
  return { ss: ss, res: procesar_(tabs, sal, null) };
}

function calcularYPublicar_() {
  const x = leerYProcesar_(), ss = x.ss, res = x.res;
  Object.keys(res.modelo).forEach(function (n) { escribirHoja_(ss, n, res.modelo[n]); });
  const plantilla = DriveApp.getFileById(PLANTILLA_ID).getBlob().getDataAsString('UTF-8');
  DriveApp.getFileById(TABLERO_ID).setContent(generarHtml_(res.datos, plantilla));
  Logger.log('Tablero actualizado: ' + JSON.stringify(res.datos.meta));
  try { avisarNuevasAlertas_(ss, res.datos.empresas); } catch (e) { Logger.log('Aviso de alertas no enviado: ' + e); }
}

/* ===================== ALERTAS POR CORREO ===================== */
/** Pestaña Ejecutivas (KAM, Correo). Si el correo está vacío, el aviso llega al responsable del proyecto. */
function hojaEjecutivas_(ss) {
  let sh = ss.getSheetByName('Ejecutivas');
  if (sh) return sh;
  sh = ss.insertSheet('Ejecutivas');
  const kams = {};
  leerHoja_(ss.getSheetByName('Empresas')).forEach(function (r) { if (typeof r.KAM === 'string' && r.KAM) kams[r.KAM] = 1; });
  const filas = [['KAM', 'Correo']].concat(Object.keys(kams).sort().map(function (k) { return [k, '']; }));
  sh.getRange(1, 1, filas.length, 2).setValues(filas);
  return sh;
}
function destinatarios_(ss) {
  const m = {};
  const sh = ss.getSheetByName('Ejecutivas');
  if (sh) leerHoja_(sh).forEach(function (r) { if (!vacio_(r.Correo)) m[r.KAM] = String(r.Correo).trim(); });
  const resp = PropertiesService.getScriptProperties().getProperty('CORREO_RESPALDO') || Session.getEffectiveUser().getEmail();
  return function (kam) { return m[kam] || resp; };
}
function urlTablero_() { try { return ScriptApp.getService().getUrl() || ''; } catch (e) { return ''; } }
function enviarAlertas_(ss, lista, asunto, intro) {
  if (!lista.length) return 0;
  const para = destinatarios_(ss), grupos = {};
  lista.forEach(function (e) { const d = para(e.kam); (grupos[d] = grupos[d] || []).push(e); });
  const url = urlTablero_();
  Object.keys(grupos).forEach(function (d) {
    const g = grupos[d].sort(function (a, b) { return a.dias - b.dias; });
    const filas = g.map(function (e) {
      return '<tr><td style="padding:6px;border-bottom:1px solid #eee"><b>' + e.id + '</b><br><span style="color:#667085">' + e.kam + ' · ' + e.nivel + '</span></td>' +
        '<td style="padding:6px;border-bottom:1px solid #eee">' + e.expira + '<br><b style="color:#c62828">' + (e.dias < 0 ? 'Vencida hace ' + (-e.dias) + ' días' : e.dias + ' días') + '</b></td>' +
        '<td style="padding:6px;border-bottom:1px solid #eee">' + e.sem + ' (' + e.score + ')</td>' +
        '<td style="padding:6px;border-bottom:1px solid #eee">' + e.mot.join(' · ') + '<br><b>Acción:</b> ' + e.acc + '</td></tr>';
    }).join('');
    const corte = g.length && g[0].corte ? ' Días contados desde el corte de datos del ' + g[0].corte + '.' : '';
    const html = '<div style="font-family:Arial,sans-serif;font-size:13px"><h2 style="color:#1f4e79;margin:0 0 6px">Red Talento Andino · Alertas de no renovación</h2><p>' + intro + corte + '</p>' +
      '<table style="border-collapse:collapse;width:100%;font-size:12px"><tr style="background:#f2f4f7"><th align="left" style="padding:6px">Afiliado</th><th align="left" style="padding:6px">Vence</th><th align="left" style="padding:6px">Semáforo</th><th align="left" style="padding:6px">Motivo y acción sugerida</th></tr>' + filas + '</table>' +
      (url ? '<p><a href="' + url + '">Abrir Mi cartera en el tablero</a></p>' : '') +
      '<p style="color:#667085;font-size:11px">IDs seudónimos. Para identificar a la empresa, cruce el ID con la base de afiliados.</p></div>';
    MailApp.sendEmail({ to: d, subject: asunto + ' (' + g.length + ')', htmlBody: html });
  });
  return lista.length;
}
/** Tras cada cálculo: avisa solo de los afiliados que ENTRAN en Prioridad Alta (la primera vez solo guarda la línea base). */
function avisarNuevasAlertas_(ss, empresas) {
  const props = PropertiesService.getScriptProperties();
  const alta = empresas.filter(function (e) { return e.prio === 'Alta'; });
  const prev = props.getProperty('ALERTAS_ALTA');
  props.setProperty('ALERTAS_ALTA', JSON.stringify(alta.map(function (e) { return e.id; })));
  if (prev === null) return;
  const antes = {}; JSON.parse(prev).forEach(function (i) { antes[i] = 1; });
  const nuevas = alta.filter(function (e) { return !antes[e.id]; });
  enviarAlertas_(ss, nuevas, 'Red Talento Andino · Nuevos afiliados en Prioridad Alta', 'Estos afiliados acaban de entrar en Prioridad Alta: vencen pronto y su participación los ubica en Riesgo o Crítico.');
}
/** Resumen semanal (lunes 7 a. m.) y opción del menú. */
function resumenSemanalAlertas() {
  const x = leerYProcesar_();
  hojaEjecutivas_(x.ss);
  const alta = x.res.datos.empresas.filter(function (e) { return e.prio === 'Alta'; });
  const n = enviarAlertas_(x.ss, alta, 'Red Talento Andino · Resumen semanal de alertas de no renovación', 'Afiliados de su cartera en Prioridad Alta, del más próximo a vencer al más lejano. Contáctelos esta semana.');
  try { SpreadsheetApp.getUi().alert('Resumen enviado: ' + n + ' alertas.'); } catch (e) {}
}

function leerHoja_(sh) {
  const v = sh.getDataRange().getValues();
  if (v.length < 1) return [];
  const h = v.shift().map(String);
  return v.filter(function (r) { return r.some(function (x) { return x !== '' && x !== null; }); })
    .map(function (r) { const o = {}; h.forEach(function (k, i) { if (k) o[k] = r[i]; }); return o; });
}

function escribirHoja_(ss, nombre, tabla) {
  const sh = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  const filas = [tabla.cols].concat(tabla.filas.map(function (r) {
    return tabla.cols.map(function (c) { return aCelda_(r[c]); });
  }));
  sh.clearContents();
  if (sh.getMaxRows() < filas.length) sh.insertRowsAfter(sh.getMaxRows(), filas.length - sh.getMaxRows());
  if (sh.getMaxColumns() < tabla.cols.length) sh.insertColumnsAfter(sh.getMaxColumns(), tabla.cols.length - sh.getMaxColumns());
  sh.getRange(1, 1, filas.length, tabla.cols.length).setValues(filas);
}

/* ============================ 4. APP WEB ============================ */
function doGet() {
  const html = DriveApp.getFileById(TABLERO_ID).getBlob().getDataAsString('UTF-8');
  return HtmlService.createHtmlOutput(html)
    .setTitle('Red Talento Andino · Tablero integral de afiliados')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ===================== 5. CÁLCULO ===================== */
const DIA_ = 86400000;

function sha256Hex_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ((b + 256) % 256).toString(16).padStart(2, '0'); }).join('');
}
function ahora_() { return Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd HH:mm'); }

function esFecha_(v) { return Object.prototype.toString.call(v) === '[object Date]'; }
function vacio_(v) { return v === null || v === undefined || v === '' || (typeof v === 'number' && isNaN(v)); }

/** Fecha a medianoche UTC (Date de Sheets, serial o texto ISO / dd/mm/aaaa). */
function aFecha_(v) {
  if (vacio_(v)) return null;
  if (esFecha_(v)) return isNaN(v) ? null : new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()));
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * DIA_);
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  return null;
}
function fmt_(d) { return d ? d.toISOString().slice(0, 10) : ''; }
function num_(v) {
  if (vacio_(v)) return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? null : n;
}
function primerNumero_(v) { const m = String(vacio_(v) ? '' : v).match(/\d+/); return m ? +m[0] : null; }
function numEvento_(v) { const m = String(vacio_(v) ? '' : v).match(/^\s*(\d+)/); return m ? +m[1] : null; }
function txt_(v, d) { return (typeof v === 'string' && v !== '') ? v : (d === undefined ? 'Sin dato' : d); }
/** Redondeo al par en empates (igual que Python/numpy). */
function redPar_(x) { const f = Math.floor(x); return x - f === 0.5 ? (f % 2 === 0 ? f : f + 1) : Math.round(x); }
function r_(x, dec) { const p = Math.pow(10, dec); return Math.round(x * p) / p; }
function esSi_(v) { return ['sí', 'si', 'true', '1'].indexOf(String(v).trim().toLowerCase()) >= 0; }
/** Suma compensada (Neumaier), igual a sum() de Python 3.12: evita que 0,35+0,3+0,2+0,15 dé 0,9999999. */
function sumaExacta_(a) {
  let s = 0, comp = 0;
  a.forEach(function (x) { const t = s + x; comp += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s; s = t; });
  return s + comp;
}
/** Baja satisfacción (1 a 3) o NPS de detractor (0 a 6), del espacio o de la Red. */
function esDetractor_(r) {
  return (r.Satisfaccion !== null && r.Satisfaccion <= 3) || (r.NPS_0a10 !== null && r.NPS_0a10 <= 6) || (r.NPS_RED !== null && r.NPS_RED <= 6);
}
function media_(a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; }

/** IDs ya anonimizados (EMP-0001 / P-00001) se mantienen; NIT o cédula reales se convierten en un ID irreversible. */
function seudonimo_(valor, prefijo, sal) {
  if (vacio_(valor)) return null;
  let s = String(valor).trim().toUpperCase();
  if (s === '') return null;
  if (new RegExp('^' + prefijo + '-\\d+$').test(s)) return s;
  if (prefijo === 'EMP' && s.indexOf('-') >= 0) s = s.split('-')[0];
  const dig = s.replace(/\D/g, '');
  if (!dig) return null;
  return prefijo + '-H' + sha256Hex_(sal + dig).slice(0, 8).toUpperCase();
}

function cfg_(cfg, k, d) {
  const f = cfg.filter(function (r) { return r.Parametro === k; })[0];
  return (!f || vacio_(f.Valor)) ? d : f.Valor;
}

function procesar_(tabs, sal, hoy) {
  const h = hoy ? aFecha_(hoy) : aFecha_(new Date());
  const cfg = tabs.Config || [];
  const corte = aFecha_(cfg_(cfg, 'FECHA_CORTE', '')) || h;
  const ref = aFecha_(cfg_(cfg, 'FECHA_REFERENCIA_PARTICIPACION', '')) || h;
  const dias = Math.trunc(num_(cfg_(cfg, 'DIAS_ALERTA', 90)));
  const W = [['PESO_RECENCIA', .35], ['PESO_FRECUENCIA', .30], ['PESO_DIVERSIDAD', .20], ['PESO_COMUNIDADES', .15]].map(function (p) { return num_(cfg_(cfg, p[0], p[1])); });
  const U = [['SAL_SALUDABLE', 60], ['SAL_PREVENTIVA', 40], ['SAL_RIESGO', 20]].map(function (p) { return num_(cfg_(cfg, p[0], p[1])); });
  const minr = Math.trunc(num_(cfg_(cfg, 'MIN_RESPUESTAS_SATISFACCION', 3)));
  const sumW = sumaExacta_(W);
  // Cédulas de las respuestas de prueba (Config: CEDULAS_PRUEBA, separadas por comas). No entran al cálculo.
  const pruebas = {};
  String(cfg_(cfg, 'CEDULAS_PRUEBA', '')).split(',').forEach(function (c) { c = c.trim().toUpperCase(); if (c) pruebas[c] = 1; });
  const esPrueba = function (r) { return !vacio_(r[F.CEDULA]) && pruebas[String(r[F.CEDULA]).trim().toUpperCase()] === 1; };
  const Q = { filasEmpresas: (tabs.Empresas || []).length, pruebaA: 0, pruebaE: 0, dupA: 0 };
  const nivel = { 'Estándar': 'Esencial', 'Premium': 'Avanzado', 'Elite': 'Estratégico' };

  // Empresas
  const vistos = {};
  const E = [];
  (tabs.Empresas || []).forEach(function (r) {
    const id = seudonimo_(r.ID_EMPRESA, 'EMP', sal);
    if (!id || vistos[id]) return;
    vistos[id] = 1;
    const o = Object.assign({}, r, { ID_EMPRESA: id, Expira: aFecha_(r.Fecha_expiracion) });
    o.Nivel = nivel[r.Categoria] || 'Oferta propia / sin dato';
    o.Tamano = vacio_(r.Tamano) ? null : r.Tamano;
    o.Alta = aFecha_(r.Fecha_afiliacion);
    E.push(o);
  });
  const act = E.filter(function (r) { return String(r.Estado).trim().toLowerCase() === 'activo'; });
  const setAct = {}; act.forEach(function (r) { setAct[r.ID_EMPRESA] = 1; });
  const setE = {}; E.forEach(function (r) { setE[r.ID_EMPRESA] = 1; });

  // Eventos
  const ev = (tabs.Eventos || []).map(function (r) {
    return Object.assign({}, r, { N_EVENTO: num_(r.N_EVENTO), Fecha: aFecha_(r.Fecha) });
  }).filter(function (r) { return r.N_EVENTO !== null; })
    .map(function (r) { r.N_EVENTO = Math.trunc(r.N_EVENTO); return r; });
  const evIdx = {}; ev.forEach(function (r) { if (!(r.N_EVENTO in evIdx)) evIdx[r.N_EVENTO] = r; });

  // Asistencia: histórico + formulario
  let fa0 = (tabs.Asistencia_historica || []).map(function (r) {
    return { N_EVENTO: r.N_EVENTO, ID_EMPRESA: r.ID_EMPRESA, ID_PERSONA: r.ID_PERSONA, Nivel_cargo: r.Nivel_cargo, Origen: 'Histórico' };
  });
  (tabs.Respuestas_Asistencia || []).forEach(function (r) {
    if (esPrueba(r)) { Q.pruebaA++; return; }
    fa0.push({ N_EVENTO: numEvento_(r[F.EVENTO]), ID_EMPRESA: r[F.NIT], ID_PERSONA: r[F.CEDULA],
      Nivel_cargo: vacio_(r[F.CARGO]) ? null : r[F.CARGO], Origen: 'Formulario' });
  });
  const dupA = {};
  const fa = [];
  fa0.forEach(function (r) {
    const o = { N_EVENTO: num_(r.N_EVENTO), ID_EMPRESA: seudonimo_(r.ID_EMPRESA, 'EMP', sal), ID_PERSONA: seudonimo_(r.ID_PERSONA, 'P', sal),
      Nivel_cargo: vacio_(r.Nivel_cargo) ? null : r.Nivel_cargo, Origen: r.Origen };
    if (o.N_EVENTO === null || !o.ID_PERSONA) return;
    o.N_EVENTO = Math.trunc(o.N_EVENTO);
    const k = o.N_EVENTO + '|' + o.ID_PERSONA;
    if (dupA[k]) { Q.dupA++; return; }
    dupA[k] = 1;
    const e = evIdx[o.N_EVENTO];
    o.Fecha = e ? e.Fecha : null;
    o.Linea = e && !vacio_(e.Linea) ? e.Linea : null;
    o.Empresa_activa = !!(o.ID_EMPRESA && setAct[o.ID_EMPRESA]);
    o.Empresa_en_base = !!(o.ID_EMPRESA && setE[o.ID_EMPRESA]);
    fa.push(o);
  });

  // Encuestas: histórico + formulario
  const fe = (tabs.Encuestas_historicas || []).map(function (r) {
    return { ID_RESPUESTA: r.ID_RESPUESTA, Encuesta: vacio_(r.Encuesta) ? null : r.Encuesta, Fecha: aFecha_(r.Fecha), ID_EMPRESA: r.ID_EMPRESA,
      Satisfaccion: num_(r.Satisfaccion), Conferencistas: num_(r.Conferencistas), Relevancia: num_(r.Relevancia), NPS_0a10: num_(r.NPS_0a10),
      Afiliado_declarado: vacio_(r.Afiliado_declarado) ? null : r.Afiliado_declarado, NPS_RED: null, Origen: 'Histórico' };
  });
  (tabs.Respuestas_Encuesta || []).filter(function (r) { if (esPrueba(r)) { Q.pruebaE++; return false; } return true; }).forEach(function (r, i) {
    const ts = (F.TS in r) ? r[F.TS] : (('Timestamp' in r) ? r.Timestamp : r[Object.keys(r)[0]]);
    const a = String(vacio_(r[F.AFIL]) ? '' : r[F.AFIL]);
    fe.push({ ID_RESPUESTA: 'FO-' + String(i + 1).padStart(5, '0'), Encuesta: 'Formulario ' + (vacio_(r[F.MOD]) ? '' : r[F.MOD]),
      Fecha: aFecha_(ts), ID_EMPRESA: r[F.NIT], Satisfaccion: num_(r[F.SAT]), Conferencistas: num_(r[F.CONF]), Relevancia: num_(r[F.REL]),
      NPS_0a10: primerNumero_(r[F.NPS_EV]), NPS_RED: primerNumero_(r[F.NPS_ACT]),
      Afiliado_declarado: a.indexOf('Sí') === 0 ? 'Sí, soy afiliado' : ((a.indexOf('No') === 0 && a.indexOf('sé') < 0) ? 'No soy afiliado' : 'No sabe'),
      Origen: 'Formulario', N_EVENTO: numEvento_(r[F.EVENTO]), Mejorar: vacio_(r[F.MEJORAR]) ? null : String(r[F.MEJORAR]) });
  });
  fe.forEach(function (r) {
    r.ID_EMPRESA = seudonimo_(r.ID_EMPRESA, 'EMP', sal);
    r.Anio = r.Fecha ? r.Fecha.getUTCFullYear() : null;
    r.Empresa_activa = !!(r.ID_EMPRESA && setAct[r.ID_EMPRESA]);
  });

  // Métricas y semáforo
  function metricas(base) {
    const ids = {}; base.forEach(function (r) { ids[r.ID_EMPRESA] = 1; });
    const desde = ref.getTime() - 365 * DIA_, hasta = ref.getTime() + DIA_;
    const g = {};
    fa.forEach(function (r) {
      if (!r.ID_EMPRESA || !ids[r.ID_EMPRESA] || !r.Fecha) return;
      const t = r.Fecha.getTime();
      if (!(t > desde && t <= hasta)) return;
      const x = g[r.ID_EMPRESA] || (g[r.ID_EMPRESA] = { ev: {}, p: {}, l: {}, ult: null });
      x.ev[r.N_EVENTO] = 1; x.p[r.ID_PERSONA] = 1; if (r.Linea) x.l[r.Linea] = 1;
      if (!x.ult || r.Fecha > x.ult) x.ult = r.Fecha;
    });
    return base.map(function (b) {
      const x = g[b.ID_EMPRESA];
      const o = Object.assign({}, b);
      o.Eventos_12m = x ? Object.keys(x.ev).length : 0;
      o.Personas_12m = x ? Object.keys(x.p).length : 0;
      o.Lineas_usadas = x ? Object.keys(x.l).length : 0;
      o.Ultimo_evento = x ? x.ult : null;
      const meses = o.Ultimo_evento ? Math.round((ref - o.Ultimo_evento) / DIA_) / 30.4 : null;
      o.Meses_sin_asistir = meses === null ? null : r_(meses, 1);   // mismo valor que decide la recencia
      const rr = meses === null ? 0 : meses <= 2 ? 1 : meses <= 4 ? .66 : meses <= 7 ? .33 : 0;
      const ff = o.Eventos_12m >= 5 ? 1 : o.Eventos_12m >= 3 ? .66 : o.Eventos_12m >= 1 ? .33 : 0;
      const dd = o.Lineas_usadas >= 3 ? 1 : o.Lineas_usadas === 2 ? .66 : o.Lineas_usadas === 1 ? .33 : 0;
      const cc = esSi_(o.Comunidades) ? 1 : 0;
      o.Score_salud = redPar_(r_(100 * (W[0] * rr + W[1] * ff + W[2] * dd + W[3] * cc) / sumW, 6)); // r_ limpia residuos decimales (51,4999… → 51,5)
      o.Semaforo = o.Score_salud >= U[0] ? 'Saludable' : o.Score_salud >= U[1] ? 'Atención preventiva' : o.Score_salud >= U[2] ? 'Riesgo' : 'Crítico';
      return o;
    });
  }
  const A = metricas(act);
  const s = {};
  const desdeD = ref.getTime() - 365 * DIA_, hastaD = ref.getTime() + DIA_;
  fe.forEach(function (r) {
    if (!r.ID_EMPRESA) return;
    const x = s[r.ID_EMPRESA] || (s[r.ID_EMPRESA] = { n: 0, v: [], det: false });
    x.n++; if (r.Satisfaccion !== null) x.v.push(r.Satisfaccion);
    const t = r.Fecha ? r.Fecha.getTime() : null;
    if (t !== null && t > desdeD && t <= hastaD && esDetractor_(r)) x.det = true;
  });
  A.forEach(function (o) {
    const x = s[o.ID_EMPRESA];
    o.Respuestas_encuesta = x ? x.n : 0;
    o.Satisfaccion_prom = (x && x.n >= minr && x.v.length) ? r_(media_(x.v), 2) : null;
    o.Dias_para_vencer = o.Expira ? Math.round((o.Expira - corte) / DIA_) : null;
    o.Detractor_12m = !!(x && x.det);
    // Incluye a las que ya vencieron y siguen activas (periodo de gracia): son las más urgentes
    o.Vence_alerta = o.Dias_para_vencer !== null && o.Dias_para_vencer <= dias;
    const rc = o.Semaforo === 'Crítico' || o.Semaforo === 'Riesgo';
    // La participación fija el nivel; un detractor reciente (baja satisfacción o NPS) lo sube un nivel
    const nivelP = rc ? 0 : o.Semaforo === 'Atención preventiva' ? 1 : 2;
    o.Prioridad_alerta = !o.Vence_alerta ? '—' : ['Alta', 'Media', 'Baja'][Math.max(0, nivelP - (o.Detractor_12m ? 1 : 0))];
  });

  // Validación contra canceladas
  const anio = corte.getUTCFullYear();
  const canc = function (y) { return E.filter(function (r) { return r.Estado_membresia === 'Cancelado' && r.Expira && r.Expira.getUTCFullYear() === y; }); };
  const grupos = [['Activas', act], ['Canceladas (vence en el año del corte)', canc(anio)], ['Canceladas (vence el año anterior)', canc(anio - 1)]];
  const val = [];
  grupos.forEach(function (g) {
    if (!g[1].length) return;
    const mm = metricas(g[1]);
    const ids = {}; g[1].forEach(function (r) { ids[r.ID_EMPRESA] = 1; });
    const sat = fe.filter(function (r) { return r.ID_EMPRESA && ids[r.ID_EMPRESA] && r.Satisfaccion !== null; }).map(function (r) { return r.Satisfaccion; });
    const o = { Grupo: g[0], Empresas: g[1].length, Score_promedio: r_(media_(mm.map(function (x) { return x.Score_salud; })), 1),
      Satisfaccion: sat.length ? r_(media_(sat), 2) : null, Respuestas: sat.length };
    ['Saludable', 'Atención preventiva', 'Riesgo', 'Crítico'].forEach(function (k) {
      o[k] = r_(100 * mm.filter(function (x) { return x.Semaforo === k; }).length / mm.length, 1);
    });
    val.push(o);
  });

  const colsA = ['ID_EMPRESA', 'KAM', 'Tipo', 'Categoria', 'Nivel', 'Sector', 'Ciudad', 'Cargo_titular', 'Estado_membresia', 'Expira', 'Dias_para_vencer', 'Vence_alerta',
    'Eventos_12m', 'Personas_12m', 'Lineas_usadas', 'Ultimo_evento', 'Meses_sin_asistir', 'Comunidades', 'Respuestas_encuesta', 'Satisfaccion_prom', 'Detractor_12m', 'Score_salud', 'Semaforo', 'Prioridad_alerta'];
  const ordenP = { 'Alta': 0, 'Media': 1, 'Baja': 2 };
  const alerta = A.filter(function (o) { return o.Vence_alerta; })
    .sort(function (a, b) { return (ordenP[a.Prioridad_alerta] - ordenP[b.Prioridad_alerta]) || (a.Dias_para_vencer - b.Dias_para_vencer); });
  const modelo = {
    M_Empresas_Salud: { cols: colsA, filas: A },
    M_Alerta: { cols: colsA, filas: alerta },
    M_Asistencia: { cols: ['N_EVENTO', 'ID_EMPRESA', 'ID_PERSONA', 'Nivel_cargo', 'Origen', 'Fecha', 'Linea', 'Empresa_activa', 'Empresa_en_base'], filas: fa },
    M_Encuestas: { cols: ['ID_RESPUESTA', 'Encuesta', 'Fecha', 'ID_EMPRESA', 'Satisfaccion', 'Conferencistas', 'Relevancia', 'NPS_0a10', 'Afiliado_declarado', 'NPS_RED', 'Origen', 'Anio', 'Empresa_activa'], filas: fe },
    M_Validacion: { cols: ['Grupo', 'Empresas', 'Score_promedio', 'Saludable', 'Atención preventiva', 'Riesgo', 'Crítico', 'Satisfaccion', 'Respuestas'], filas: val }
  };
  const meta = { corte: fmt_(corte), ref: fmt_(ref), dias: dias, generado: ahora_(),
    nuevas_asistencias: fa.filter(function (r) { return r.Origen === 'Formulario'; }).length,
    nuevas_encuestas: fe.filter(function (r) { return r.Origen === 'Formulario'; }).length, W: W, U: U };
  meta.pruebas_excluidas = Q.pruebaA + Q.pruebaE;
  const datos = datosTablero_(A, ev, fa, fe, val, meta);
  ampliar_(datos, A, fa, fe, tabs, ref, E, sal);
  datos.calidad = calidad_(Q, E, A, ev, fa, fe, datos);
  modelo.M_Calidad = { cols: ['Problema', 'Registros', 'Tratamiento'], filas: datos.calidad.map(function (c) { return { Problema: c[0], Registros: c[1], Tratamiento: c[2] }; }) };
  return { modelo: modelo, datos: datos };
}

function datosTablero_(A, ev, fa, fe, val, meta) {
  const evs = {};
  fa.forEach(function (r) { if (r.Empresa_activa) (evs[r.ID_EMPRESA] = evs[r.ID_EMPRESA] || {})[r.N_EVENTO] = 1; });
  const emp = A.map(function (r) {
    return { id: r.ID_EMPRESA, kam: txt_(r.KAM), tipo: txt_(r.Tipo), cat: txt_(r.Categoria), nivel: r.Nivel, sector: txt_(r.Sector), ciudad: txt_(r.Ciudad),
      cargo: txt_(r.Cargo_titular), estado: txt_(r.Estado_membresia), expira: fmt_(r.Expira), dias: r.Dias_para_vencer, v90: r.Vence_alerta,
      ev: r.Eventos_12m, pers: r.Personas_12m, lin: r.Lineas_usadas, ult: fmt_(r.Ultimo_evento), com: esSi_(r.Comunidades),
      resp: r.Respuestas_encuesta, sat: r.Satisfaccion_prom, score: r.Score_salud, sem: r.Semaforo, prio: r.Prioridad_alerta,
      corte: meta.corte, eventos: Object.keys(evs[r.ID_EMPRESA] || {}).map(Number).sort(function (a, b) { return a - b; }) };
  });
  const porEv = {};
  fa.forEach(function (r) {
    const x = porEv[r.N_EVENTO] || (porEv[r.N_EVENTO] = { p: {}, e: {}, a: {} });
    x.p[r.ID_PERSONA] = r.Nivel_cargo || 'Sin dato'; if (r.ID_EMPRESA) x.e[r.ID_EMPRESA] = 1; if (r.Empresa_activa) x.a[r.ID_EMPRESA] = 1;
  });
  const n_ = function (o) { return o ? Object.keys(o).length : 0; };
  const E = ev.slice().sort(function (a, b) { return a.N_EVENTO - b.N_EVENTO; }).map(function (r) {
    const x = porEv[r.N_EVENTO];
    return { n: r.N_EVENTO, fecha: fmt_(r.Fecha), nombre: txt_(r.Evento, ''), linea: txt_(r.Linea, ''), sub: txt_(r.Sublinea, ''),
      asis: x ? n_(x.p) : 0, emp: x ? n_(x.e) : 0, afil: x ? n_(x.a) : 0, car: x ? cuenta_(x.p) : {} };
  });
  const gr = {};
  fe.forEach(function (r) {
    if (r.Anio === null || r.Encuesta === null) return;
    const k = r.Encuesta + '\u0000' + r.Anio;
    (gr[k] = gr[k] || []).push(r);
  });
  const sv = [];
  Object.keys(gr).sort(function (a, b) {
    const pa = a.split('\u0000'), pb = b.split('\u0000');
    return pa[0] < pb[0] ? -1 : pa[0] > pb[0] ? 1 : (+pa[1]) - (+pb[1]);
  }).forEach(function (k) {
    const g = gr[k], q = g.map(function (r) { return r.Satisfaccion; }).filter(function (x) { return x !== null; });
    if (!q.length) return;
    const p = k.split('\u0000');
    sv.push({ tipo: p[0], anio: +p[1], n: g.length, sat: r_(media_(q), 2),
      top2: r_(100 * q.filter(function (x) { return x >= 4; }).length / q.length, 1),
      pct_afil: r_(100 * g.filter(function (r) { return r.Empresa_activa; }).length / g.length, 1) });
  });
  function npsd(vals) {
    const n = vals.filter(function (x) { return x !== null; });
    const pro = n.filter(function (x) { return x >= 9; }).length, det = n.filter(function (x) { return x <= 6; }).length;
    return { n: n.length, pro: pro, pas: n.filter(function (x) { return x >= 7 && x <= 8; }).length, det: det,
      nps: n.length ? redPar_(100 * pro / n.length - 100 * det / n.length) : null };
  }
  const p = fe.filter(function (r) { return r.Afiliado_declarado !== null; });
  const lin = {};
  fa.forEach(function (r) { if (r.Empresa_activa && r.Linea) (lin[r.Linea] = lin[r.Linea] || {})[r.ID_EMPRESA] = 1; });
  const lineas = {};
  Object.keys(lin).sort().forEach(function (k) { lineas[k] = n_(lin[k]); });
  const fuera = fa.filter(function (r) { return !r.Empresa_en_base; });
  const empFuera = {}; fuera.forEach(function (r) { if (r.ID_EMPRESA) empFuera[r.ID_EMPRESA] = 1; });
  return { empresas: emp, eventos: E, encuestas: sv,
    nps: npsd(fe.map(function (r) { return r.NPS_0a10; })), nps_red: npsd(fe.map(function (r) { return r.NPS_RED; })),
    conciencia: { no_afil_decl: p.filter(function (r) { return r.Afiliado_declarado === 'No soy afiliado'; }).length,
      no_afil_en_activa: p.filter(function (r) { return r.Afiliado_declarado === 'No soy afiliado' && r.Empresa_activa; }).length },
    lineas: lineas, validacion: val, prospectos: { registros: fuera.length, empresas: n_(empFuera) }, meta: meta };
}

function cuenta_(o) { const c = {}; Object.keys(o).forEach(function (k) { c[o[k]] = (c[o[k]] || 0) + 1; }); return c; }

function aCelda_(v) {
  if (v === null || v === undefined || (typeof v === 'number' && isNaN(v))) return '';
  if (esFecha_(v)) return fmt_(v);
  return v;
}

function generarHtml_(datos, plantilla) {
  const json = JSON.stringify(datos).replace(/</g, '\\u003c');
  return plantilla.replace('__DATA__', function () { return json; });
}

/* ============ 6. DATOS ADICIONALES DEL TABLERO (filtros, segmentos, voz del afiliado) ============ */
const TEMAS_ = [
  ['Nómina, compensación y beneficios', /nomina|compensacion|salari|beneficio|remuneracion|prestacion/],
  ['Legislación laboral y reforma laboral', /reforma|legisla|\bley\b|leyes|juridic|normativ|derecho laboral|decreto|jurisprudencia/],
  ['Inteligencia artificial aplicada a talento humano', /inteligencia artificial|\bia\b|tecnolog|digital|automatiz|chatgpt/],
  ['Analítica de personas y datos en TH', /analitica|\bdatos\b|indicador|\bkpi|people analytics|metrica/],
  ['Liderazgo y desarrollo de líderes', /lider/],
  ['Cultura organizacional y gestión del cambio', /cultura|cambio|transformacion|clima/],
  ['Bienestar y salud mental en el trabajo', /bienestar|salud mental|felicidad|estres|emocional|burnout/],
  ['Aprendizaje, formación y desarrollo', /formacion|aprendizaje|capacitacion|habilidad|competencia|desarrollo/],
  ['Gestión del desempeño', /desempeno|evaluacion|productividad/],
  ['Seguridad y salud en el trabajo (SST)', /\bsst\b|seguridad y salud|accidente/],
  ['Relaciones laborales y sindicales', /sindica|negociacion colectiva|relaciones laborales|convencion colectiva/],
  ['Atracción, selección y marca empleadora', /seleccion|reclutamiento|atraccion|marca empleadora|employer/]
];
function sinTildes_(t) { return String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function temasDe_(t) {
  const s = sinTildes_(t);
  const r = TEMAS_.filter(function (x) { return x[1].test(s); }).map(function (x) { return x[0]; });
  return r.length ? r : ['Otros'];
}
function ampliar_(datos, A, fa, fe, tabs, ref, E, sal) {
  A.forEach(function (o, i) {
    datos.empresas[i].tam = txt_(o.Tamano);
    datos.empresas[i].alta = fmt_(o.Alta);
    datos.empresas[i].msa = o.Meses_sin_asistir;
    const ma = motivoAccion_(o);
    datos.empresas[i].mot = ma[0];
    datos.empresas[i].acc = ma[1];
    datos.empresas[i].det = o.Detractor_12m;
  });
  // Personas distintas por nivel de cargo (empresas activas, 12 meses)
  const desde = ref.getTime() - 365 * DIA_, hasta = ref.getTime() + DIA_;
  const per = {};
  fa.forEach(function (r) {
    if (!r.Empresa_activa || !r.Fecha) return;
    const t = r.Fecha.getTime();
    if (t > desde && t <= hasta && !(r.ID_PERSONA in per)) per[r.ID_PERSONA] = r.Nivel_cargo || 'Sin dato';
  });
  datos.cargos = {};
  Object.keys(per).forEach(function (k) { datos.cargos[per[k]] = (datos.cargos[per[k]] || 0) + 1; });
  // Empresas que asisten sin afiliación activa (prospectos y recuperación)
  const pr = {};
  fa.forEach(function (r) {
    if (r.Empresa_activa || !r.ID_EMPRESA) return;
    const x = pr[r.ID_EMPRESA] || (pr[r.ID_EMPRESA] = { p: {}, e: {}, ult: null, base: r.Empresa_en_base });
    x.p[r.ID_PERSONA] = 1; x.e[r.N_EVENTO] = 1;
    if (r.Fecha && (!x.ult || r.Fecha > x.ult)) x.ult = r.Fecha;
  });
  datos.prosp = Object.keys(pr).map(function (k) {
    const x = pr[k];
    return { id: k, est: x.base ? 'Afiliación inactiva o cancelada' : 'No está en la base', pers: Object.keys(x.p).length, ev: Object.keys(x.e).length, ult: fmt_(x.ult) };
  }).sort(function (a, b) { return b.pers - a.pers; });
  // Respuestas de encuesta (sin datos personales) para NPS y satisfacción por evento, formato y periodo
  datos.resp = fe.map(function (r) {
    return { id: r.ID_RESPUESTA, e: r.ID_EMPRESA, f: fmt_(r.Fecha), t: r.Encuesta, n: r.N_EVENTO === undefined ? null : r.N_EVENTO,
      s: r.Satisfaccion, p: r.NPS_0a10, a: r.NPS_RED, act: r.Empresa_activa };
  });
  // Voz del afiliado
  const temas = {}, textos = [], temaEmp = {};
  let vacios = 0;
  const sinContenido = function (t) { return /^(ninguna?|nada|todo|n\/?a|no|ok|-+|\.+)$/.test(sinTildes_(t).trim().replace(/[.!¡]+$/, '')); };
  const pide = function (t, idEmp) {
    temas[t] = (temas[t] || 0) + 1;
    const id = seudonimo_(idEmp, 'EMP', sal);
    if (id) (temaEmp[t] = temaEmp[t] || {})[id] = 1;
  };
  (tabs.Voz_historica || []).forEach(function (r) {
    if (vacio_(r.Texto)) return;
    if (r.Tipo === 'Tema pedido (opción)') pide(r.Texto, r.ID_EMPRESA);
    else if (r.Tipo === 'Tema pedido') temasDe_(r.Texto).forEach(function (t) { pide(t, r.ID_EMPRESA); });
    else if (sinContenido(r.Texto)) vacios++;
    else textos.push({ tipo: r.Tipo, fuente: r.Fuente, f: fmt_(aFecha_(r.Fecha)), x: String(r.Texto) });
  });
  datos.vozVacios = vacios;
  datos.temaEmp = {};
  Object.keys(temaEmp).forEach(function (t) { datos.temaEmp[t] = Object.keys(temaEmp[t]).sort(); });
  fe.forEach(function (r) {
    if (r.Mejorar && sinContenido(r.Mejorar)) { datos.vozVacios++; return; }
    if (r.Mejorar) textos.push({ tipo: 'Qué mejorar', fuente: 'Formulario nuevo', f: fmt_(r.Fecha), x: r.Mejorar.replace(/\S+@\S+/g, '[correo]').slice(0, 400) });
  });
  datos.voz = { temas: Object.keys(temas).map(function (k) { return [k, temas[k]]; }).sort(function (a, b) { return b[1] - a[1]; }),
    textos: textos.sort(function (a, b) { return a.f < b.f ? 1 : -1; }) };
  // Movimientos registrados en el CRM (informes de los últimos 2 meses)
  const mv = {};
  (tabs.Movimientos_crm || []).forEach(function (r) { const k = r.Tipo + '|' + r.Mes; mv[k] = (mv[k] || 0) + 1; });
  datos.mov = Object.keys(mv).map(function (k) { const p = k.split('|'); return { tipo: p[0], mes: p[1], n: mv[k] }; });
  // Tasa de renovación y de retiro de los meses que cubre el informe del CRM:
  // de las afiliaciones que vencían ese mes, cuántas renovaron, cuántas se cancelaron y cuántas siguen en gracia
  const meses = {}; datos.mov.forEach(function (m) { meses[m.mes] = 1; });
  const mesDe = function (r) { return r.Expira ? fmt_(r.Expira).slice(0, 7) : ''; };
  datos.renov = Object.keys(meses).sort().map(function (m) {
    const ren = datos.mov.filter(function (x) { return x.mes === m && x.tipo === 'Renovación'; }).reduce(function (a, x) { return a + x.n; }, 0);
    const canc = E.filter(function (r) { return r.Estado_membresia === 'Cancelado' && mesDe(r) === m; }).length;
    const grac = E.filter(function (r) { return r.Estado_membresia === 'Periodo de Gracia' && mesDe(r) === m; }).length;
    const v = ren + canc + grac;
    return { mes: m, ren: ren, canc: canc, grac: grac, venc: v, tren: v ? r_(100 * ren / v, 1) : null, tret: v ? r_(100 * canc / v, 1) : null };
  });
}

/** Diagnóstico de calidad: qué problema tienen los datos, cuántos registros toca y cómo se trató. */
function calidad_(Q, E, A, ev, fa, fe, datos) {
  const conAsis = {}; fa.forEach(function (r) { conAsis[r.N_EVENTO] = 1; });
  const vacio = function (k) { return A.filter(function (o) { return vacio_(o[k]) || o[k] === 'Sin dato'; }).length; };
  const filas = [
    ['Empresas repetidas en la exportación del CRM', Q.filasEmpresas - E.length, 'Se deja una sola fila por ID_EMPRESA (las copias son idénticas).'],
    ['Asistencias repetidas (misma persona y evento)', Q.dupA, 'Se cuentan una sola vez.'],
    ['Respuestas de prueba de los formularios', Q.pruebaA + Q.pruebaE, 'Se excluyen por cédula (Config: CEDULAS_PRUEBA).'],
    ['Asistencias sin NIT de empresa', fa.filter(function (r) { return !r.ID_EMPRESA; }).length, 'Cuentan en el total del evento, no en ninguna empresa. El formulario nuevo pide NIT obligatorio.'],
    ['Encuestas sin NIT de empresa', fe.filter(function (r) { return !r.ID_EMPRESA; }).length, 'Cuentan en satisfacción y NPS generales, no en la ficha de la empresa.'],
    ['Encuestas históricas que no dicen el evento', fe.filter(function (r) { return r.Origen === 'Histórico'; }).length, 'Se analizan por formato y trimestre; por evento y línea solo desde el formulario nuevo.'],
    ['Afiliados activos sin ciudad', vacio('Ciudad'), 'Se muestran como «Sin dato» en filtros y gráficos.'],
    ['Afiliados activos sin tamaño', vacio('Tamano'), 'Se muestran como «Sin dato» en filtros y gráficos.'],
    ['Afiliados activos sin ejecutiva asignada', A.filter(function (o) { return o.KAM === 'Sin asignar'; }).length, 'Quedan en «Sin asignar»; sus alertas llegan al responsable del proyecto.'],
    ['Afiliados activos con la membresía ya vencida (periodo de gracia)', A.filter(function (o) { return o.Dias_para_vencer !== null && o.Dias_para_vencer < 0; }).length, 'Entran a la alerta como vencidas, con prioridad según su semáforo.'],
    ['Eventos sin ninguna asistencia registrada', ev.filter(function (r) { return !conAsis[r.N_EVENTO]; }).length, 'Se ocultan del listado de eventos; revisar si falta cargar su asistencia.'],
    ['Comentarios sin contenido («Ninguna», «Todo», «N/A»)', datos.vozVacios || 0, 'Se excluyen de la lista de comentarios.']
  ];
  delete datos.vozVacios;
  return filas;
}

/** Motivo del riesgo (qué dimensión del semáforo falla) y acción sugerida para la ejecutiva. */
function motivoAccion_(o) {
  const m = [], ev = o.Eventos_12m, msa = o.Meses_sin_asistir, com = esSi_(o.Comunidades);
  if (ev === 0) m.push('Sin asistencia en 12 meses');
  else if (msa !== null && msa > 4) m.push('Sin asistir hace ' + String(msa).replace('.', ',') + ' meses');
  if (ev > 0 && ev <= 2) m.push(ev === 1 ? 'Solo 1 evento en 12 meses' : 'Solo 2 eventos en 12 meses');
  if (ev > 0 && o.Lineas_usadas <= 1) m.push('Usa 1 sola línea');
  if (!com) m.push('Sin comunidad');
  if (o.Personas_12m === 1) m.push('Participa 1 sola persona');
  if (o.Detractor_12m) m.push('Calificación baja reciente');
  let a = ev === 0 ? 'Llamada de valor: recordar beneficios del nivel e invitar al próximo evento'
    : (msa !== null && msa > 4) ? 'Reactivar: invitar al próximo evento de su línea habitual'
    : o.Lineas_usadas <= 1 ? 'Proponer otra línea (Talleres, Círculos o Cumbres)'
    : 'Mantener el contacto y presentar la oferta de renovación';
  if (!com) a += ' · vincular a una comunidad';
  if (o.Personas_12m === 1) a += ' · sumar otra persona del área';
  if (o.Detractor_12m) a = 'Llamada personal por la calificación baja antes de ofrecer la renovación · ' + a;
  if (o.Dias_para_vencer !== null && o.Dias_para_vencer < 0) a = 'Contactar ya: la membresía venció y sigue en periodo de gracia · ' + a;
  return [m.length ? m : ['Sin señales de riesgo'], a];
}
