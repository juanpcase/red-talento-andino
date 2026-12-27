"""Revisa la coherencia de los datos y recalcula las cifras del tablero por un camino independiente.

Uso:  python scripts/validar.py      (después de generar los datos y construir el tablero)
"""
import json, re
from pathlib import Path
import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
T = {p.stem: pd.read_csv(p) for p in (RAIZ / "datos").glob("*.csv")}
D = json.loads(re.search(r"^const D=(.*);$", (RAIZ / "docs/index.html").read_text(encoding="utf-8"), re.M).group(1))
corte = pd.Timestamp("2026-11-30")
fallas = 0
def revisar(nombre, ok, detalle=""):
    global fallas
    fallas += not ok
    print(("OK    " if ok else "FALLA ") + nombre + (f"  ({detalle})" if detalle != "" else ""))

emp = T["Empresas"].drop_duplicates("ID_EMPRESA").set_index("ID_EMPRESA")
act = emp[emp.Estado == "Activo"].copy()
ev = T["Eventos"].set_index("N_EVENTO"); ev["Fecha"] = pd.to_datetime(ev.Fecha)
form = T["Respuestas_Asistencia"]
asis = pd.concat([T["Asistencia_historica"][["N_EVENTO", "ID_EMPRESA", "ID_PERSONA"]],
    pd.DataFrame({"N_EVENTO": form.Evento.str.extract(r"^(\d+)")[0].astype(int), "ID_EMPRESA": form["NIT de la empresa"], "ID_PERSONA": form["Número de cédula"]})]).drop_duplicates(["N_EVENTO", "ID_PERSONA"])
asis["Fecha"] = asis.N_EVENTO.map(ev.Fecha); asis["Linea"] = asis.N_EVENTO.map(ev.Linea)

print("Coherencia de los datos")
revisar("600 afiliados activos", len(act) == 600)
revisar("Duplicados del CRM son copias exactas", T["Empresas"].drop_duplicates().ID_EMPRESA.is_unique, f"{len(T['Empresas']) - len(emp)} duplicados")
festivos = pd.to_datetime(["2025-04-17","2025-04-18","2025-05-01","2025-06-02","2025-06-23","2025-06-30","2025-08-07","2025-08-18","2025-10-13","2025-11-03","2025-11-17","2025-12-08",
    "2026-01-12","2026-03-23","2026-04-02","2026-04-03","2026-05-01","2026-05-18","2026-06-08","2026-06-15","2026-06-29","2026-07-20","2026-08-07","2026-08-17","2026-10-12","2026-11-02","2026-11-16"])
revisar("Eventos en días hábiles y antes del corte", bool((ev.Fecha.dt.weekday < 5).all() and not ev.Fecha.isin(festivos).any() and ev.Fecha.max() <= corte))
alta = asis.ID_EMPRESA.map(pd.to_datetime(emp.Fecha_afiliacion))
revisar("Ninguna afiliada asiste antes de afiliarse", not (asis.Fecha < alta).any())
revisar("Cada persona pertenece a una sola empresa", asis.dropna().groupby("ID_PERSONA").ID_EMPRESA.nunique().max() == 1)
revisar("Vencimiento posterior a la afiliación", bool((emp.Fecha_expiracion > emp.Fecha_afiliacion).all()))
enc = T["Respuestas_Encuesta"]; ts = pd.to_datetime(enc["Marca temporal"])
fe = enc.Evento.str.extract(r"^(\d+)")[0].astype(int).map(ev.Fecha)
revisar("Encuestas posteriores a su evento y anteriores al cierre", bool((ts >= fe).all() and (ts < corte + pd.Timedelta(days=1)).all()))
pares = set(zip(form.Evento, form["Número de cédula"]))
revisar("Quien responde la encuesta asistió al evento", all(x in pares for x in zip(enc.Evento, enc["Número de cédula"])))
revisar("Notas de 1 a 5 y NPS de 0 a 10", bool(T["Encuestas_historicas"].Satisfaccion.between(1, 5).all() and T["Encuestas_historicas"].NPS_0a10.dropna().between(0, 10).all()))

print("\nRecálculo independiente frente al tablero")
ult = asis[(asis.Fecha > corte - pd.Timedelta(days=365)) & asis.ID_EMPRESA.isin(act.index)].groupby("ID_EMPRESA").agg(n=("N_EVENTO", "nunique"), l=("Linea", "nunique"), f=("Fecha", "max"))
act = act.join(ult); act[["n", "l"]] = act[["n", "l"]].fillna(0)
m = (corte - act.f).dt.days / 30.4
rec = pd.cut(m.fillna(99), [-1, 2, 4, 7, 100], labels=[1, .66, .33, 0]).astype(float)
fre = pd.cut(act.n, [-1, 0, 2, 4, 999], labels=[0, .33, .66, 1]).astype(float)
div = act.l.map(lambda x: [0, .33, .66, 1, 1][int(x)])
act["score"] = (100 * (.35 * rec + .30 * fre + .20 * div + .15 * (act.Comunidades == "Sí"))).round(6).round()
tab = pd.DataFrame(D["empresas"]).set_index("id")
dif = (act.score - tab.score).abs()
revisar("Puntaje de salud igual en las 600 empresas", bool((dif == 0).all()), f"{int((dif > 0).sum())} diferencias")
dias = (pd.to_datetime(act.Fecha_expiracion) - corte).dt.days
# Detractor reciente: satisfacción 1-3 o NPS 0-6 (espacio o Red) en los 12 meses previos al corte
eh = T["Encuestas_historicas"]
r = pd.concat([pd.DataFrame({"e": eh.ID_EMPRESA, "f": pd.to_datetime(eh.Fecha), "s": eh.Satisfaccion, "p": eh.NPS_0a10, "a": None}),
    pd.DataFrame({"e": enc["NIT de la empresa"], "f": pd.to_datetime(enc["Marca temporal"]).dt.normalize(), "s": enc["Satisfacción general"],
                  "p": enc["¿Qué tan probable es que recomiendes este espacio a un colega?"], "a": enc["¿Qué tan probable es que recomiendes la Red a un colega?"]})])
r = r[(r.f > corte - pd.Timedelta(days=365)) & (r.f <= corte)]
det = set(r[(r.s <= 3) | (r.p <= 6) | (r.a.astype(float) <= 6)].e.dropna())
act["det"] = act.index.isin(det)
revisar("Calificación baja reciente", int(act.det.sum()) == int(tab.det.sum()), int(act.det.sum()))
v90 = dias <= 90                      # incluye las vencidas que siguen activas (periodo de gracia)
alta_p = int((v90 & ((act.score < 40) | ((act.score < 60) & act.det))).sum())
revisar("Prioridad Alta", alta_p == (tab.prio == "Alta").sum(), alta_p)
revisar("Vencen en 90 días o ya vencidas en gracia", int(v90.sum()) == int(tab.v90.sum()), f"{int(v90.sum())}, {int((dias < 0).sum())} en gracia")
mov = T["Movimientos_crm"]
for m in sorted(mov.Mes.unique()):
    ren = int(((mov.Mes == m) & (mov.Tipo == "Renovación")).sum())
    mes = emp.Fecha_expiracion.str[:7] == m
    canc = int((mes & (emp.Estado_membresia == "Cancelado")).sum()); grac = int((mes & (emp.Estado_membresia == "Periodo de Gracia")).sum())
    t = next(x for x in D["renov"] if x["mes"] == m)
    revisar(f"Tasa de renovación {m}", (t["ren"], t["canc"], t["grac"]) == (ren, canc, grac), f"{100 * ren / (ren + canc + grac):.0f} %")
revisar("Participación en 12 meses", int((act.n > 0).sum()) == int((tab.ev > 0).sum()), f"{(act.n > 0).mean():.1%}")
q = pd.concat([T["Encuestas_historicas"].NPS_0a10.dropna(), enc["¿Qué tan probable es que recomiendes este espacio a un colega?"]])
nps = round(100 * ((q >= 9).mean() - (q <= 6).mean()))
revisar("NPS de eventos", nps == D["nps"]["nps"], f"{nps}, n={len(q)}")
raise SystemExit(f"\n{fallas} revisiones con falla" if fallas else 0)
