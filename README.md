# Escáner Libre

> En la misma carpeta publicada vive también **[Cronograma](planificador/)** (`/planificador/`), el planificador de semestrales, talleres y tareas con alarmas.

PWA para escanear pizarras, cuadernos y documentos a PDF desde el celular.
**Gratis, sin cuenta, sin anuncios, sin marca de agua y sin límites.** Todo se procesa en el dispositivo y funciona sin conexión.

## Qué hace

| Pestaña | Funciones |
|---|---|
| **Escanear** | Cámara para varias fotos seguidas o galería · **las fotos entran completas y se recortan solo si lo pides** (una hoja o todas) · esquinas ajustables con lupa y corrección de perspectiva · volver a la foto completa · filtros · mover, girar y borrar con deshacer · **nombre del documento editable** · PDF tamaño Carta o JPG |
| **Texto (OCR)** | Tesseract.js local, español o inglés · copiar texto · *PDF con texto buscable* (imagen + capa de texto invisible) |
| **PDF** | Unir, dividir por rangos, reordenar y rotar · comprimir en 3 niveles (Alta, Media, WhatsApp/Teams) con tamaño antes → después · firmar: dibujar la firma con el dedo, guardarla y colocarla en cualquier página |
| **Historial** | Últimos 60 documentos · buscar por nombre o materia · compartir, descargar, renombrar, eliminar · editar la lista de materias |

Las materias se toman de Cronograma si está en el mismo teléfono; las que agregues a mano se conservan.

Foto de pizarra → PDF en 4 toques: **Foto → disparar → Listo → PDF**.

## Instalar en el celular

- **Android (Chrome):** abre el enlace → menú ⋮ → **Instalar app** (o el botón ⬇ de la barra superior).
- **iPhone (Safari):** abre el enlace en Safari → botón **Compartir** → **Agregar a pantalla de inicio**.

Ábrela una vez con internet: queda guardada para usarse en modo avión. El OCR descarga ~6 MB la primera vez que se usa cada idioma.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Estructura de las 4 pestañas, pantallas de cámara/bordes/firma e íconos SVG. |
| `css/styles.css` | Estilos mobile-first, botones grandes, modo claro/oscuro. |
| `js/app.js` | Arranque: pestañas, tema, botón instalar, aviso sin conexión, registro del service worker. |
| `js/ui.js` | Utilidades: avisos, hojas inferiores, descargar y compartir archivos. |
| `js/db.js` | IndexedDB: historial, firma, materias y sesión de escaneo. |
| `js/libs.js` | Carga diferida de pdf-lib, pdf.js y Tesseract.js desde la CDN con versión fija. |
| `js/edges.js` | Detección de bordes en JS puro (Canny + Hough + afinado subpíxel y detección de marco). |
| `js/imaging.js` | Homografía, proporción real (Zhang–He), filtros de pizarra/documento y rotación. |
| `js/scan.js` | Pestaña Escanear: cámara, editor de esquinas, páginas y exportación PDF/JPG. |
| `js/ocr.js` | Pestaña Texto: OCR, copiar y PDF buscable. |
| `js/pdftools.js` | Pestaña PDF: organizar/unir/dividir, comprimir y firmar. |
| `js/signature.js` | Pad para dibujar la firma con el dedo (PNG transparente). |
| `js/history.js` | Pestaña Historial: nombres automáticos, materias, compartir. |
| `js/pdfjs-worker.mjs` | Worker de pdf.js en el mismo origen (para que funcione sin conexión). |
| `js/ocr-worker.js` | Worker de Tesseract en el mismo origen (para que funcione sin conexión). |
| `sw.js` | Service worker: guarda la app y las librerías en caché. |
| `manifest.webmanifest` | Nombre, colores e íconos para instalar la app. |
| `icons/` | Íconos de la app (SVG, 192, 512, maskable y Apple). |
| `fonts/` | Tipografía Archivo (licencia OFL), incluida para que funcione sin conexión. |
| `.github/workflows/pages.yml` | Publica la app en GitHub Pages en cada push. |
| `tests/` | Muestras sintéticas y prueba automática de extremo a extremo (no se publica). |

## Librerías (CDN jsDelivr, versión fija)

pdf-lib 1.17.1 · pdfjs-dist 4.10.38 (build legacy, compatible con iPhone antiguos) · tesseract.js 6.0.1 + tesseract.js-core 6.0.0 + datos `@tesseract.js-data/{spa,eng}` 1.0.0.
No se usa OpenCV: la detección de bordes está escrita en JS (≈100 ms), así no hay que descargar 8 MB.

## Pruebas

```bash
cd tests
npm install            # Playwright
node escanear.mjs      # escaneo, recorte, nombre, materias, cámara
node herramientas.mjs  # OCR, unir, dividir, comprimir, firmar, sin conexión
node seguridad.mjs     # CSP y huellas de las librerías (las dos apps, sin internet)
```

Todas las pruebas fallan si la Content-Security-Policy bloquea algo de la app.
Sin internet: `CDN_LOCAL=carpeta` sirve `cdn.jsdelivr.net/npm/...` desde una carpeta con la misma estructura (sacada de los paquetes de npm).

`generar_muestras.py` vuelve a crear las 3 fotos sintéticas.

## Seguridad

- **Content-Security-Policy** (etiqueta `<meta>` en `index.html`): solo corre el código de la app y el de las librerías con versión fija; bloquea código inyectado, `eval` y envíos a otros sitios.
- **Huellas de las librerías**: `integrity` (SRI) en los scripts de la CDN y tabla `HUELLAS` en `sw.js`, que rechaza cualquier archivo de código de la CDN cuyo SHA-384 no sea el del paquete oficial de npm.
- **Al cambiar la versión de una librería** hay que actualizar, en las dos apps: las URLs, la CSP de `index.html`, `PAQUETES` y `HUELLAS` de `sw.js` y los `integrity` (`js/libs.js`, `planificador/js/foto.js`). Si se edita el `<script>` en línea de `index.html`, recalcular su `sha256` en la CSP.
- `node tests/seguridad.mjs` comprueba todo esto sin internet.
