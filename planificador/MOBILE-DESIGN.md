---
version: 2
updated: 2026-12-15
stack: web (PWA, HTML + CSS + JS sin compilar)
platforms: { ios: best-effort, android: first-class, web: none }
posture: unified-brand
dials: { expression: 5, motion: 2, density: 5 }
visual_identity:
  territory: papel milimetrado × plano de obra
  emotional_target: "sé exactamente cuánto falta"
  not: agenda infantil de colores, panel de estadísticas
visual_dna:
  composition: Hoy es un plano con la próxima fecha; Agenda y Materias son listas; Horario es una cuadrícula a escala
  hierarchy: "un solo elemento grande por pantalla; lo demás con posición, peso y color"
  typography: Archivo en todo; números tabulares
  imagery: ninguna; la línea de tiempo a escala es la imagen
  color: azul tinta para la acción y la cuenta regresiva; cada materia tiene su color solo en su marca; ámbar para avisos y feriados
  surfaces: "papel claro y líneas de 1 px; la cuadrícula solo en el panel de Hoy"
  shapes: radio 4 a 8; exámenes como rombo
  iconography: trazo de 2 px, sin cuadritos de color detrás, sin emojis
  motion: hojas y avisos, 150 a 250 ms; respeta "reducir movimiento"
  interaction: tocar una clase, un hito o una fila abre su hoja; borrar pide confirmación
composition:
  default_archetype: editorial en Hoy, list en el resto
  repetition_limits: "un botón relleno por pantalla; nada de tarjetas dentro de tarjetas"
colors: { surface: "#F6F9F5", accent: "#1F3F8F" }
colors-dark: { surface: "#10181A", accent: "#9DB8FF" }
type: { ui-family: Archivo, minimum: 14, exceptions: "pestañas, 12; bloques de la cuadrícula del horario, 12 a 12.5, con la lista del día debajo en tamaño normal" }
touch-target: 48
---

# Cronograma: dirección de diseño

**Para quién.** Estudiante de Ingeniería Civil de la UTP que revisa qué sigue, entre clases o la noche antes.

**Idea.** El semestre se lee como un plano: a escala, con cotas y sin adornos.

**Firma.** La cota, la línea con marcas en los extremos que mide de hoy al próximo examen.

## Pantallas

| Pantalla | Para qué | Foco | Acción principal |
|---|---|---|---|
| Hoy | cuánto falta y para qué | cuenta regresiva | Poner alarma |
| Agenda | todo lo pendiente | fechas por semana | abrir una evaluación |
| Horario | la semana y el día elegido | cuadrícula | Cambiar horario |
| Materias | notas y qué necesito | lista de materias | abrir una materia |

Los colores exactos están en las variables al inicio de `css/styles.css`; no se escriben colores sueltos en otras partes.

## Textos

Español directo, sin saludos ni frases motivacionales. Los botones dicen lo que hacen. Los errores dicen cómo seguir.

## No hacer

- Mostrar "Clases de hoy" después del último día de clases.
- Repetir en un aviso lo que ya está en el panel de Hoy.
- Guardar lo leído de una foto sin pasar por la revisión.

## Cambios

- 2026-12-15: primera versión de este archivo, junto con el rediseño. Valores elegidos por Claude (inferred).
