# Cronograma

Planificador universitario para el celular: semestrales, parciales, talleres, tareas y horario de clases, con alarmas en el calendario del teléfono.
Viene cargado con el II semestre 2026 (grupo 1IC133). Gratis, sin cuenta, sin anuncios y funciona sin conexión. Vive junto a Escáner Libre y se publica en `/planificador/`.

## Qué hace

| Pantalla | Para qué sirve |
|---|---|
| **Hoy** | Cuenta regresiva al próximo examen · línea de tiempo a escala hasta el último examen, con exámenes (◆), entregas y feriados · clases de hoy, mientras dure el periodo de clases · lo que viene en 14 días · avisos que ya tocaron. |
| **Agenda** | Todas las evaluaciones por semana. Filtros: pendientes, hechas, todas y por materia. Las que ya pasaron sin marcar aparecen arriba. |
| **Horario** | Semana de clases con la hora actual marcada; los laboratorios van rayados. Al tocar un día salen sus clases en lista. Botón para mandar el horario al calendario (se repite cada semana hasta el último día de clases y salta los feriados). |
| **Materias** | Profesor, código y fecha del semestral. **Calificación por rubros**: Parciales, Laboratorio, Talleres, Semestral… (o el nombre que quieras), cada uno con su porcentaje; dentro, las notas que quieras con puntaje y máximo (18 de 20) y cuántas habrá en total. Los parciales, talleres, etc. de la agenda entran solos en su rubro (o se elige en la evaluación). Muestra puntos ganados, % evaluado, promedio, letra (escala UTP) y cuánto necesitas en lo que falta. Sin rubros, se puede usar el porcentaje de cada evaluación. |
| **Agregar** | Nueva evaluación en pocos toques: la fecha, la hora y el aula se llenan solas con la próxima clase de esa materia. Avisa si el día es feriado. |
| **Instalar** | Botón arriba a la derecha: instala la app si el navegador lo permite o explica los pasos (vista rápida de Brave/Chrome, iPhone). |
| **Semestre y horario** | Botón *Cambiar horario* (en Horario, Materias y Ajustes). **Subir el horario, en foto, captura o PDF**: arma materias, clases, aulas, laboratorios y grupos, y en un semestre con datos conserva las materias y sus notas. **Fechas de semestrales**: subir una foto de la tabla, pegarla del calendario de la UTP (llena fecha, hora, aula, nombre completo, código y profesor) o ponerlas a mano. Lo leído de una foto se puede corregir antes de guardar. **Empezar semestre nuevo**: guarda el actual en el historial con sus notas; se puede volver a él. |
| **Ajustes** | Avisos de fábrica por tipo, último día de clases, aviso antes de clase, nota mínima, tema y copia de seguridad (.json). |

## Alarmas

Una app web no puede hacer sonar una alarma con el teléfono bloqueado (Notification Triggers nunca salió y iPhone solo permite avisos por servidor). Por eso:

1. **Calendario del teléfono (lo principal).** Cada evaluación se exporta como `.ics` con varios avisos (`VALARM`, p. ej. 7 días, 3 días, 1 día y 2 h antes para un semestral). El calendario los hace sonar sin internet y con la app cerrada. Primero van 1 día y 2 h, porque algunos calendarios guardan solo los dos primeros.
2. **Google Calendar.** Enlace "Abrir en Google Calendar" por evaluación, para Android si el `.ics` no abre.
3. **Dentro de la app.** Avisos del sistema mientras está abierta o se acaba de usar, y la pantalla Hoy muestra lo que se acerca.

Si una evaluación cambia después de mandarla al calendario, su ícono pasa a alerta para volver a agregarla.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Estructura: cabecera, 4 vistas, barra inferior, hoja inferior. |
| `css/styles.css` | Estilos. Ver `MOBILE-DESIGN.md`. |
| `js/logic.js` | Lógica pura: fechas, avisos, `.ics` (RFC 5545), enlace de Google Calendar, notas, feriados de Panamá (con Carnaval y Viernes Santo calculados). |
| `js/importar.js` | Lectura del PDF del horario de la UTP (por posición de cada texto) y del calendario de semestrales pegado; empareja con las materias que ya existen. |
| `js/pdf.js`, `js/pdfjs-worker.mjs` | pdf.js 4.10.38 por CDN (se guarda la primera vez para usarlo sin conexión). |
| `js/foto.js`, `js/ocr-worker.js` | Lectura de fotos con Tesseract.js 6.0.1 dentro del teléfono (baja unos 6 MB la primera vez). |
| `js/seed.js` | Datos iniciales del semestre: materias, horario, parciales y semestrales. |
| `js/app.js` | Interfaz y estado (localStorage). |
| `sw.js` | Service worker: caché para usarla sin conexión y abrir la evaluación al tocar un aviso. |
| `tests/` | Pruebas (no se publican). |

## Pruebas

```bash
TZ=America/Panama node --test planificador/tests/*.test.mjs   # lógica, .ics, feriados, PDF y fotos
node planificador/tests/e2e.mjs [capturas]                    # app completa (Playwright)
node planificador/tests/e2e-notas.mjs [capturas]              # rubros y notas
node planificador/tests/e2e-semestre.mjs horario.pdf          # semestre nuevo, PDF, semestrales, historial
node planificador/tests/e2e-seguridad.mjs                     # copia (.json) maliciosa: sin código ni líneas coladas en el .ics
node tests/seguridad.mjs                                      # CSP y huellas de las librerías (ver README de la raíz)
```

Las muestras `*-ocr.json` salen de imágenes fabricadas a partir del PDF real, no de fotos tomadas con un teléfono.
