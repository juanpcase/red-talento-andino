# Red Talento Andino: tablero de afiliados y alerta de no renovación

Sistema que une la afiliación, la asistencia a eventos y las encuestas de una asociación gremial en un solo tablero, y avisa a tiempo **qué empresa podría no renovar, por qué y qué hacer**.

> **Organización y datos ficticios.** El proyecto nació de un reto real de una asociación gremial. En esta versión, el nombre, las empresas, las personas, los eventos y las cifras son inventados.

**[Abrir el tablero en vivo](https://juanpcase.github.io/red-talento-andino/)**

[![Vista de Dirección](docs/capturas/direccion.png)](https://juanpcase.github.io/red-talento-andino/)

## El problema

Una asociación vive de que sus empresas renueven cada año. La información para anticiparse suele existir, pero repartida: los vencimientos en el CRM, la asistencia en listas de Excel y la satisfacción en encuestas aparte. Cuando alguien nota que una empresa dejó de participar, ya venció.

## La solución

```mermaid
flowchart LR
  A[Google Forms<br>asistencia y encuesta] --> B[Google Sheets<br>base maestra]
  B --> C[Apps Script<br>seudonimiza, une y calcula]
  C --> D[Tablero web]
  C --> E[Alertas por correo]
```

- **Semáforo de salud (0 a 100)** según el uso de la membresía: recencia (35 %), frecuencia (30 %), variedad de líneas (20 %) y comunidades (15 %).
- **Alerta de no renovación:** vence en 90 días o menos y está en Riesgo o Crítico. Cada alerta trae el motivo y una acción sugerida.
- **Actualización automática** con cada respuesta de formulario y cada mañana. Cada ejecutiva recibe un correo los lunes.
- **Siete vistas** con filtros por periodo, ejecutiva, nivel, tipo, sector, ciudad y tamaño. Funciona en el celular.
- **Privacidad:** el NIT y la cédula se convierten en códigos con SHA-256 y una frase secreta antes de calcular. El tablero no muestra personas.

| Mi cartera: a quién llamar y por qué | Ficha del afiliado |
|---|---|
| ![Mi cartera](docs/capturas/cartera.png) | ![Ficha](docs/capturas/ficha.png) |

## Resultado

- Un tablero web con siete vistas y alertas por correo que dice, para cada empresa, si podría no renovar, por qué y qué hacer. Con los datos de demostración marca **70 empresas en Prioridad Alta** de las 255 que vencen en los próximos 90 días.
- Un recálculo independiente en Python da el **mismo puntaje en las 600 empresas** (0 diferencias), además de pasar las revisiones de coherencia de los datos.
- El tablero se abre en línea, sin instalar nada.

## Mi aporte

Proyecto individual. Diseñé el puntaje de salud y la regla de alerta, simulé los datos en Python, escribí el Apps Script que seudonimiza, une, calcula y envía los correos, construí el tablero en HTML, CSS y JavaScript sin librerías, y validé los resultados.

## Los datos de demostración

600 empresas afiliadas, 48 eventos y más de 5.000 asistencias entre 2025 y 2026. No son tablas llenadas al azar: [`generar_datos.py`](scripts/generar_datos.py) simula a cada empresa en el tiempo. Se afilia, asiste según su compromiso, responde encuestas y cada año renueva o se retira. También incluye defectos comunes de un CRM: duplicados, campos vacíos y asistentes sin empresa.

[`validar.py`](scripts/validar.py) revisa la coherencia (nadie asiste antes de afiliarse, quien opina asistió al evento) y recalcula el puntaje de las 600 empresas por un camino distinto al del tablero.

## Cómo ejecutarlo

El tablero se puede ver [en línea](https://juanpcase.github.io/red-talento-andino/) o abriendo `docs/index.html`. Para reconstruirlo (Python 3.10+ y Node 18+):

```bash
pip install -r requirements.txt
python scripts/generar_datos.py
node scripts/construir_tablero.mjs
python scripts/validar.py
```

`construir_tablero.mjs` ejecuta el mismo código de Apps Script fuera de Google.

<details>
<summary><b>Instalarlo en Google</b></summary>

1. Sube `datos/base_maestra.xlsx` a Drive y ábrelo como hoja de cálculo de Google.
2. En una carpeta de Drive, sube `plantilla/tablero.html` y una copia de `docs/index.html`, que será el tablero publicado.
3. En la hoja: Extensiones → Apps Script. Pega `apps-script/Codigo.gs` y completa los cuatro identificadores del inicio.
4. Recarga la hoja y usa el menú **Tablero**: configurar frase secreta, crear formularios y activar actualización automática. Envía una respuesta de prueba: si a los pocos minutos no aparece, usa **Actualizar tablero ahora** y repite el envío.
5. Escribe los correos en la pestaña Ejecutivas.
6. Implementar → Aplicación web, con acceso restringido a cuentas autorizadas.

</details>

## Estructura

| Carpeta | Contenido |
|---|---|
| `apps-script/` | Formularios, cálculo, alertas y app web |
| `plantilla/` | Diseño del tablero (HTML, CSS y JavaScript, sin librerías) |
| `scripts/` | Simulación de datos, construcción y validación |
| `datos/` | Tablas ficticias en CSV y Excel |
| `docs/` | Tablero construido y capturas |

## Límites

- Los pesos del semáforo son un criterio inicial. Con datos simulados no se puede demostrar que prediga retiros; habría que compararlo con renovaciones reales.
- La satisfacción se muestra, pero no entra en el puntaje: casi todas las notas son 4 o 5 y distinguen poco.
- Siguiente paso: registrar si cada alerta terminó en renovación, para medir si el sistema sirve.

## Herramientas

Google Apps Script · JavaScript · HTML y CSS · Google Sheets y Forms · Python (pandas, NumPy) · Node.js

## Autor

**Juan Pablo Cañas Sepúlveda** · [@juanpcase](https://github.com/juanpcase) · Diciembre de 2026
