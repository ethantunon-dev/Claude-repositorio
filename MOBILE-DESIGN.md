---
version: 2
updated: 2026-12-15
stack: web (PWA, HTML + CSS + JS sin compilar)
platforms: { ios: best-effort, android: first-class, web: none }
posture: unified-brand
dials: { expression: 3, motion: 2, density: 4 }
visual_identity:
  territory: pizarra de clase × papel recién fotocopiado
  emotional_target: "listo, ya quedó guardado"
  not: app de oficina azul, cámara con filtros
visual_dna:
  composition: hojas en dos columnas sobre fondo liso; acciones abajo, al alcance del pulgar
  hierarchy: "un solo elemento grande por pantalla; lo demás con posición, peso y color"
  typography: Archivo en todo; números tabulares
  imagery: solo las fotos del documento, completas y sin recortar en la miniatura
  color: verde pizarra para la acción principal y lo seleccionado; amarillo solo en las esquinas de recorte
  surfaces: "fondo liso, listas con líneas finas, sin sombras salvo hojas y avisos"
  shapes: botones tipo píldora de 16 a 24; miniaturas de 14
  iconography: trazo de 2 px, sin cuadritos de color detrás, sin emojis
  motion: hojas y avisos, 150 a 250 ms; respeta "reducir movimiento"
  interaction: todo borrado se puede deshacer; nada se recorta sin pedirlo
composition:
  default_archetype: canvas
  repetition_limits: "un botón relleno por pantalla; nada de tarjetas dentro de tarjetas"
colors: { accent: "#1D5E40", corner: "#D9A520" }
colors-dark: { accent: "#8FD4AE", corner: "#E9B83A" }
type: { ui-family: Archivo, minimum: 14, exceptions: "pestañas, 12" }
touch-target: 48
---

# Escáner Libre: dirección de diseño

**Para quién.** Estudiante que fotografía pizarras y apuntes al salir de clase, con una mano y con prisa.

**Idea.** El verde de la pizarra y la hoja blanca: la app desaparece y quedan las hojas.

**Firma.** Las cuatro esquinas amarillas: en el ícono y en el editor de recorte.

## Pantallas

| Pantalla | Para qué | Foco | Acción principal |
|---|---|---|---|
| Escanear | juntar hojas y hacer el PDF | las hojas | PDF |
| Esquinas | recortar una hoja | la foto con 4 esquinas | Recortar |
| Texto | sacar el texto de una hoja | la imagen elegida | Leer texto |
| PDF | unir, dividir, comprimir, firmar | el archivo | según la herramienta |
| Historial | encontrar y compartir | la lista | Compartir |

Los colores exactos están en las variables al inicio de `css/styles.css`; no se escriben colores sueltos en otras partes.

## Textos

Español directo, sin saludos ni frases motivacionales. Los botones dicen lo que hacen. Los errores dicen cómo seguir.

## No hacer

- Abrir el editor de recorte al subir una foto.
- Más de dos botones por documento en Historial; lo demás va en "…".
- Avisos flotantes encima del nombre del documento.

## Cambios

- 2026-12-15: primera versión de este archivo, junto con el rediseño. Valores elegidos por Claude (inferred).
