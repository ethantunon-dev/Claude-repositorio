# Escáner Libre + Cronograma

Este repositorio tiene **dos apps web (PWA)** en HTML, CSS y JavaScript puro, sin paso de compilación:

| App | Carpeta | Qué es |
|---|---|---|
| **Escáner Libre** | raíz (`index.html`, `js/`, `css/`, `sw.js`) | Escanea pizarras y documentos a PDF, OCR, herramientas PDF, historial. |
| **Cronograma** | `planificador/` | Planificador de semestrales, talleres, tareas y horario con alarmas (.ics). |

Se publican juntas en GitHub Pages (`.github/workflows/pages.yml`) desde la rama `claude/escaner-libre-pwa-ds97wf`, que es la principal (no hay `main`): Escáner Libre en `/` y Cronograma en `/planificador/`.
No las separes en carpetas distintas: el service worker de la raíz (`sw.js`) está hecho para ignorar las páginas de `/planificador/`.

## Probar en la PC

Hay que servirlas por HTTP (los service workers y los módulos no funcionan abriendo el archivo con doble clic):

```
python -m http.server 8000
```

Luego abrir http://localhost:8000/ (Escáner Libre) y http://localhost:8000/planificador/ (Cronograma).

## Pruebas

```
cd tests && npm install        # solo Playwright; en Windows usa el Edge instalado
node escanear.mjs              # fotos completas, recorte a pedido, nombre, materias, cámara
node herramientas.mjs          # OCR, PDF buscable, unir, dividir, comprimir, firmar, sin conexión
```

Cronograma: `node --test planificador/tests/*.test.mjs` con `TZ=America/Panama`; los `e2e*.mjs` abren la app completa (ver `planificador/README.md`).

## Diseño

Cada app tiene su `MOBILE-DESIGN.md` (raíz y `planificador/`): colores, letras, pantallas y lo que no se debe hacer. Léelo antes de tocar la interfaz.

## No romper

- Las fotos entran completas. Nunca recortar ni abrir el editor sin que se toque un botón.
- Datos guardados en el teléfono: IndexedDB `escaner-libre` y localStorage `cronograma.v1`. No cambiar esos nombres ni borrar claves.
- El Escáner lee las materias de `cronograma.v1` (mismo sitio). Si cambia su forma, ajustar `sincronizarMaterias` en `js/history.js`.
- Al cambiar archivos, subir `VERSION` en el `sw.js` de esa app; si no, el teléfono sigue con la versión vieja.
- Seguridad: no quitar la Content-Security-Policy de los `index.html` ni agregarle `unsafe-eval`, `unsafe-inline` en scripts o `*`. Al cambiar una librería de la CDN, actualizar CSP, `PAQUETES`/`HUELLAS` de los dos `sw.js` y los `integrity` (ver "Seguridad" en `README.md`). Texto de usuarios o de archivos importados siempre con `esc()` o `textContent`.

Cada app tiene su `README.md` con la lista de archivos y qué hace cada uno.
