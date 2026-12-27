"""Genera los datos ficticios de Red Talento Andino.

Nada de lo que produce este script proviene de personas o empresas reales.
En lugar de llenar tablas al azar, simula la vida de cada empresa: se afilia, asiste
según su nivel de compromiso, responde encuestas y cada año renueva o se retira.

Uso:  python scripts/generar_datos.py
"""
import csv, datetime as dt, math, re
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
from textos import EVENTOS, MEJORAR, GUSTO, TEMAS_OPCION, TEMAS_TEXTO, SOLO_EN

SEMILLA, ACTIVOS, CORTE = 2027, 600, dt.date(2026, 11, 30)
INICIO_FORMULARIO = dt.date(2026, 9, 1)      # antes: listas de Excel; después: Google Forms
rng = np.random.default_rng(SEMILLA)
SALIDA = Path(__file__).resolve().parent.parent / "datos"
sig = lambda x: 1 / (1 + math.exp(-x))
azar = lambda p: rng.random() < p


def elegir(pesos):
    k = list(pesos); w = np.array([pesos[x] for x in k], float)
    return k[rng.choice(len(k), p=w / w.sum())]


def aniversario(d, anio):
    try: return d.replace(year=anio)
    except ValueError: return dt.date(anio, 2, 28)


CIUDADES = {"Bogotá":44,"Medellín":19,"Cali":9,"Barranquilla":6,"Bucaramanga":3.5,"Cartagena":3,"Pereira":2.6,"Manizales":2.2,"Envigado":2,"Itagüí":1.6,
            "Rionegro":1.4,"Yumbo":1.3,"Ibagué":1.1,"Cúcuta":.9,"Santa Marta":.8,"Villavicencio":.8,"Armenia":.7,"Funza":.6,"Tocancipá":.6,"Neiva":.5,"Montería":.5,"Popayán":.3,"Pasto":.3}
REGION = {"Bogotá":["Bogotá","Funza","Tocancipá"],"Medellín":["Medellín","Envigado","Itagüí","Rionegro"],"Cali":["Cali","Yumbo","Popayán"],"Barranquilla":["Barranquilla","Cartagena","Santa Marta","Montería"]}
SECTORES = {"Servicios empresariales":14,"Manufactura":13,"Comercio":11,"Salud":9.5,"Servicios financieros y seguros":9,"Tecnología e informática":9,"Alimentos y bebidas":6.5,
            "Construcción e infraestructura":6,"Educación":5,"Transporte y logística":5,"Energía y minería":3.5,"Agroindustria":3,"Telecomunicaciones":2.2,"Turismo y hotelería":2,"Entidades sin ánimo de lucro":1.8}
MAS_GRANDES = {"Manufactura","Salud","Servicios financieros y seguros","Alimentos y bebidas","Energía y minería","Telecomunicaciones"}
TAMANOS = ["Micro (1 a 10)","Pequeña (11 a 50)","Mediana (51 a 200)","Grande (más de 200)"]
CARGOS = ["Alta dirección (C-level / VP)","Dirección / Gerencia","Jefatura / Coordinación","Profesional / Analista / Consultor","Estudiante / Practicante","Otro"]
EJECUTIVAS = {"Ejecutiva 1":21,"Ejecutiva 2":19,"Ejecutiva 3":17,"Ejecutiva 4":16,"Ejecutiva 5":14,"Ejecutiva 6":12}


def perfil():
    tipo = elegir({"Empresa":77,"Consultora":15,"Universidad":3.5,"Persona natural":4.5})
    sector = {"Universidad":"Educación","Consultora":"Servicios empresariales"}.get(tipo) or elegir(SECTORES)
    if tipo == "Persona natural": tam = 0; sector = "Servicios empresariales"
    elif tipo == "Consultora": tam = rng.choice(4, p=[.42,.40,.14,.04])
    elif tipo == "Universidad": tam = rng.choice(4, p=[0,.03,.27,.70])
    else: tam = rng.choice(4, p=[.02,.14,.36,.48] if sector in MAS_GRANDES else [.07,.27,.38,.28])
    if tipo == "Persona natural": cat = "Personal"
    else:
        p3 = [.005,.01,.03,.12][tam]; p2 = [.05,.11,.22,.35][tam]
        cat = rng.choice(["Elite","Premium","Estándar"], p=[p3,p2,1-p3-p2])
    return dict(Tipo=tipo, Sector=sector, Ciudad=elegir(CIUDADES), tam=int(tam), Categoria=str(cat))


def simular_empresas():
    """Crea empresas hasta completar las activas. La renovación depende del compromiso, pero no solo de él."""
    lista, activas = [], 0
    anios = np.arange(2013, 2027); peso = np.linspace(1, 3.1, len(anios)); peso /= peso.sum()
    while activas < ACTIVOS:
        e = perfil()
        a = int(rng.choice(anios, p=peso))
        mes = int(rng.choice(12, p=np.array([9,13,12,8,9,8,8,9,8,7,6,3])/100)) + 1
        alta = dt.date(a, mes, int(rng.integers(1, 29)))
        while alta.weekday() > 4: alta += dt.timedelta(1)
        if alta > CORTE: continue
        z = rng.normal() + {"Elite":.65,"Premium":.3}.get(e["Categoria"], 0) - .25 * (e["tam"] == 0)
        # Una de cada seis empresas se va apagando (cambio de jefe de área, recortes...)
        apaga = alta + dt.timedelta(int(rng.integers(200, 2600))) if azar(.17) else None
        comp = lambda f, z=z, apaga=apaga: z - (1.5 if apaga and f > apaga else 0)
        calendario = azar(.24)                       # contrato por año calendario; el resto, por aniversario
        vence = dt.date(a, 12, 31) if calendario and mes < 10 else dt.date(a + 1, 12, 31) if calendario else aniversario(alta, a + 1)
        cancelada = False
        while vence < CORTE:
            if (CORTE - vence).days <= 35 and azar(.45): break      # sigue en periodo de gracia
            if azar(sig(1.75 + .8 * comp(vence) - .35 * (vence.year - alta.year <= 1))): vence = aniversario(vence, vence.year + 1)
            else: cancelada = True; break
        if cancelada and vence.year < 2024: continue                # el CRM solo conserva retiros recientes
        dias = (vence - CORTE).days
        e.update(alta=alta, vence=vence, comp=comp, activa=not cancelada, z=z,
                 Estado_membresia="Cancelado" if cancelada else "Periodo de Gracia" if dias < 0 else "Pronto a Expirar" if dias <= 15 else "Activo",
                 comunidad=azar(sig(-.35 + .85 * comp(CORTE))), afin={l: rng.normal(0, .55) for l in ("Actualidad","Talleres","Cumbres","Círculos")})
        activas += e["activa"]; lista.append(e)
    rng.shuffle(lista)
    for i, e in enumerate(lista, 1): e["id"] = f"EMP-{i:04d}"
    return lista


empresas = simular_empresas()
prospectos = []
for i in range(520):
    p = perfil(); p.update(id=f"EMP-{len(empresas)+1+i:04d}", z=rng.normal(-.3, .8), afin=defaultdict(float), activa=False, prospecto=True)
    prospectos.append(p)

# ---------- Personas: cada empresa tiene pocos contactos fijos y varios ocasionales ----------
cont_persona = 0
def crear_personas(e):
    global cont_persona
    n = 1 if e["Tipo"] == "Persona natural" else 1 + rng.poisson([.7,1.6,3.2,6.5][e["tam"]])
    e["pers"] = []
    for _ in range(n):
        cont_persona += 1
        c = rng.choice(CARGOS, p=[.30,.24,.10,.33,.01,.02] if e["tam"] <= 1 else [.05,.22,.31,.37,.03,.02])
        e["pers"].append((cont_persona, str(c)))
    w = 1 / np.arange(1, n + 1) ** 1.25; e["pw"] = w / w.sum()
for e in empresas + prospectos: crear_personas(e)
orden = rng.permutation(np.arange(1, cont_persona + 1))
pid = lambda n: f"P-{orden[n-1]:05d}"

# ---------- Asistencia ----------
def logit(e, ev):
    f, linea, mod, ciudad = ev["f"], ev["linea"], ev["mod"], ev["ciudad"]
    if e.get("prospecto"):
        x = -1.5 + .7 * e["z"] - (2.2 if linea == "Círculos" else .9 if linea == "Talleres" else 0)
    else:
        if f < e["alta"]: return None
        if not e["activa"] and f > e["vence"]: x = -3.0 + .5 * e["z"]
        else: x = 1.05 * e["comp"](f) + e["afin"][linea] + {"Elite":.45,"Premium":.2}.get(e["Categoria"], 0) * (linea in ("Círculos","Cumbres"))
    if mod == "Presencial":
        cerca = e["Ciudad"] in REGION[ciudad]
        x += .6 if cerca else (-1.5 if ev["sub"] == "Cumbre anual" else -3.4)
    return x + .12 * e["tam"]

eventos, asistencia = [], []
for n, (f, nom, linea, sub, mod, ciudad, meta) in enumerate(EVENTOS, 1):
    ev = dict(n=n, f=dt.date.fromisoformat(f), nom=nom, linea=linea, sub=sub, mod=mod, ciudad=ciudad, efecto=rng.normal(0, .14))
    eventos.append(ev)
    cand = [(e, x) for e in empresas + prospectos if (x := logit(e, ev)) is not None]
    por_emp = {"Cumbres":.55,"Actualidad":.22,"Talleres":.12,"Círculos":.0}[linea]
    lo, hi = -12., 6.
    for _ in range(40):                                # calibra el evento a su aforo esperado
        m = (lo + hi) / 2
        if sum(sig(m + x) * (1 + por_emp) for _, x in cand) > meta: hi = m
        else: lo = m
    for e, x in cand:
        if not azar(sig(m + x)): continue
        k = min(len(e["pers"]), 1 + rng.poisson(por_emp * (.5 + .4 * e["tam"])))
        for j in rng.choice(len(e["pers"]), size=k, replace=False, p=e["pw"]):
            asistencia.append((ev, e, e["pers"][j]))

# ---------- Encuestas ----------
def nps_de(s, ajuste=0):
    base = {5: 9.45, 4: 8.0, 3: 6.1, 2: 3.8, 1: 1.6}[s]
    return int(np.clip(round(rng.normal(base + ajuste, 1.0)), 0, 10))

enc_hist, enc_form, voz, asis_hist, asis_form = [], [], [], [], []
usados = Counter()
tope = {t: int(rng.integers(5, 21)) if len(t) < 22 else 3 for b in (MEJORAR, GUSTO) for l in b.values() for t in l}
def comentario(banco, ev):
    """Elige un comentario coherente con el evento. Los largos se repiten máximo tres veces
    (dos antes del formulario nuevo, para que no se agoten en los eventos viejos)."""
    ficha = f"{ev['linea']} | {ev['sub']} | {ev['nom']} | {ev['ciudad']}"
    ops = [t for t in banco["V" if ev["mod"] == "Virtual" else "P"] * 2 + banco["*"]
           if usados[t] < tope[t] - (len(t) >= 22 and ev["f"] < INICIO_FORMULARIO) and all(re.search(v, ficha) for k, v in SOLO_EN.items() if k in t)]
    if all(len(t) < 22 for t in ops) and (not ops or azar(.8)): return ""
    w = np.array([1 / (1 + usados[t]) for t in ops])
    t = ops[rng.choice(len(ops), p=w / w.sum())]; usados[t] += 1
    u = rng.random()                                   # así escribe la gente en un formulario
    return t.lower() if u < .13 else t + "." if u < .34 else t

for ev, e, (p, cargo) in asistencia:
    f, nuevo = ev["f"], ev["f"] >= INICIO_FORMULARIO
    hora = dt.datetime.combine(f, dt.time(8 if ev["mod"] == "Presencial" else 9, 0)) + dt.timedelta(minutes=int(rng.integers(0, 75)))
    if nuevo: asis_form.append([hora.strftime("%Y-%m-%d %H:%M"), f"{ev['n']} - {ev['nom']}", e["id"], pid(p), cargo, e["Ciudad"], "Autorizo"])
    else: asis_hist.append([ev["n"], "" if azar(.018) else e["id"], pid(p), "" if azar(.05) else cargo])
    if not azar({"Círculos":.42,"Talleres":.38,"Cumbres":.21,"Actualidad":.17}[ev["linea"]] * (1.25 if nuevo else 1)): continue
    g = 4.42 + ev["efecto"] + .10 * e["z"] + {"Círculos":.14,"Talleres":.08,"Cumbres":.0,"Actualidad":-.05}[ev["linea"]]
    nota = lambda d=0: int(np.clip(round(rng.normal(g + d, .68)), 1, 5))
    s = nota(); fr = f + dt.timedelta(int(min(rng.exponential(1.1), 5)))
    declara = ("Sí" if azar(.80) else "No" if azar(.6) else "No sé") if e["activa"] else ("No" if azar(.86) else "No sé" if azar(.7) else "Sí")
    if nuevo:
        cal = hora + dt.timedelta(days=(fr - f).days, minutes=int(rng.integers(95, 420)))
        red = int(np.clip(round(rng.normal(7.75 + .75 * (s - 4.3) + .55 * e["z"], 1.5)), 0, 10))
        mej = comentario(MEJORAR, ev) if azar(.27 if s >= 4 else .7) else ""
        enc_form.append([cal.strftime("%Y-%m-%d %H:%M"), f"{ev['n']} - {ev['nom']}", e["id"], pid(p), declara, ev["mod"], s,
                         int(np.clip(s + rng.choice([-1,0,0,0,1]), 1, 5)), int(np.clip(s + rng.choice([-1,0,0,1]), 1, 5)), nps_de(s), red, mej, "Autorizo"])
        continue
    eid = "" if azar(.12) else e["id"]
    enc_hist.append([ev["mod"], fr.isoformat(), eid, s, nota(.1), nota(), nps_de(s) if f >= dt.date(2026, 1, 1) else "",
                     {"Sí":"Sí, soy afiliado","No":"No soy afiliado","No sé":"No sabe"}[declara] if f >= dt.date(2026, 1, 1) else ""])
    fuente = f"Encuesta {ev['mod'].lower()}"
    if azar(.13 if s >= 4 else .5) and (x := comentario(MEJORAR, ev)): voz.append([fuente, fr.isoformat(), eid, "Qué mejorar", x])
    if s >= 4 and azar(.13) and (x := comentario(GUSTO, ev)): voz.append([fuente, fr.isoformat(), eid, "Lo que más gustó", x])
    if azar(.45):
        for t in sorted({elegir(dict(TEMAS_OPCION)) for _ in range(rng.integers(1, 4))}): voz.append([fuente, fr.isoformat(), eid, "Tema pedido (opción)", t])
    elif azar(.14): voz.append([fuente, fr.isoformat(), eid, "Tema pedido", str(rng.choice(TEMAS_TEXTO))])

# ---------- Tablas, con los defectos típicos de un CRM (vacíos y duplicados) ----------
filas_emp = [[e["id"], "Activo" if e["activa"] else "Inactivo", e["Estado_membresia"], e["Tipo"], e["Categoria"],
              "Sin asignar" if azar(.015 if e["activa"] else .3) else elegir(EJECUTIVAS), "" if azar(.03) else e["Sector"], "" if azar(.05) else e["Ciudad"],
              e["vence"].isoformat(), "Sí" if e["comunidad"] else "No",
              elegir({"Dirección / Gerencia":46,"Jefatura / Coordinación":25,"Alta dirección (C-level / VP)":17,"Profesional / Analista / Consultor":8,"Sin dato":4}),
              "" if azar(.16) else TAMANOS[e["tam"]], e["alta"].isoformat()] for e in empresas]
for i in sorted(rng.choice(len(filas_emp), 14, replace=False), reverse=True): filas_emp.insert(int(i + rng.integers(1, 40)), list(filas_emp[i]))
for i in rng.choice(len(asis_hist), 40, replace=False): asis_hist.append(list(asis_hist[i]))
asis_hist.sort(key=lambda r: r[0]); asis_form.sort(); enc_form.sort(); enc_hist.sort(key=lambda r: r[1])
enc_hist = [[f"EH-{i:05d}"] + r for i, r in enumerate(enc_hist, 1)]
mov = []
for e in empresas:
    if not e["activa"]: continue
    if e["alta"] >= dt.date(2026, 10, 1): mov.append(["Nueva afiliación", e["alta"].strftime("%Y-%m")])
    ult = aniversario(e["vence"], e["vence"].year - 1)
    if dt.date(2026, 10, 1) <= ult <= CORTE and ult > e["alta"]: mov.append(["Renovación", ult.strftime("%Y-%m")])

TABLAS = {
 "Empresas": (["ID_EMPRESA","Estado","Estado_membresia","Tipo","Categoria","KAM","Sector","Ciudad","Fecha_expiracion","Comunidades","Cargo_titular","Tamano","Fecha_afiliacion"], filas_emp),
 "Eventos": (["N_EVENTO","Fecha","Evento","Linea","Sublinea","Modalidad","Ciudad"], [[v["n"], v["f"].isoformat(), v["nom"], v["linea"], v["sub"], v["mod"], v["ciudad"] or "En línea"] for v in eventos]),
 "Asistencia_historica": (["N_EVENTO","ID_EMPRESA","ID_PERSONA","Nivel_cargo"], asis_hist),
 "Encuestas_historicas": (["ID_RESPUESTA","Encuesta","Fecha","ID_EMPRESA","Satisfaccion","Conferencistas","Relevancia","NPS_0a10","Afiliado_declarado"], enc_hist),
 "Respuestas_Asistencia": (["Marca temporal","Evento","NIT de la empresa","Número de cédula","Nivel de cargo","Ciudad","Autorización de tratamiento de datos"], asis_form),
 "Respuestas_Encuesta": (["Marca temporal","Evento","NIT de la empresa","Número de cédula","¿Tu empresa está afiliada a la Red?","Modalidad","Satisfacción general","Calidad de los conferencistas","Relevancia de los temas",
    "¿Qué tan probable es que recomiendes este espacio a un colega?","¿Qué tan probable es que recomiendes la Red a un colega?","¿Qué deberíamos mejorar?","Autorización de tratamiento de datos"], enc_form),
 "Voz_historica": (["Fuente","Fecha","ID_EMPRESA","Tipo","Texto"], sorted(voz, key=lambda r: r[1])),
 "Movimientos_crm": (["Tipo","Mes"], sorted(mov, key=lambda r: (r[1], r[0]))),
 "Config": (["Parametro","Valor"], [["FECHA_CORTE", CORTE.isoformat()],["FECHA_REFERENCIA_PARTICIPACION", CORTE.isoformat()],["DIAS_ALERTA",90],["PESO_RECENCIA",.35],["PESO_FRECUENCIA",.30],
    ["PESO_DIVERSIDAD",.20],["PESO_COMUNIDADES",.15],["SAL_SALUDABLE",60],["SAL_PREVENTIVA",40],["SAL_RIESGO",20],["MIN_RESPUESTAS_SATISFACCION",3],["CEDULAS_PRUEBA","12345"]]),
}

if __name__ == "__main__":
    SALIDA.mkdir(exist_ok=True)
    for nombre, (cols, filas) in TABLAS.items():
        with open(SALIDA / f"{nombre}.csv", "w", encoding="utf-8", newline="") as fh:
            w = csv.writer(fh, lineterminator="\n"); w.writerow(cols); w.writerows(filas)
        print(f"{nombre}: {len(filas)} filas")

    # Libro listo para subir a Google Sheets. Las pestañas Respuestas_* las crea Google Forms;
    # las respuestas simuladas de septiembre a noviembre van en *_simuladas para que el cálculo las siga leyendo
    from openpyxl import Workbook
    libro = Workbook(); libro.remove(libro.active)
    for nombre, (cols, filas) in TABLAS.items():
        if nombre.startswith("Respuestas_"): nombre += "_simuladas"
        hoja = libro.create_sheet(nombre); hoja.append(cols); hoja.freeze_panes = "A2"
        for f in filas: hoja.append([None if x == "" else x for x in f])
    libro.save(SALIDA / "base_maestra.xlsx")
