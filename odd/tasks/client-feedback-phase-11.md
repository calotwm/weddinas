# Client feedback, phase 11 (carátula de WhatsApp, distribución de la ceremonia)

Objective: send the month topics cover with the WhatsApp message and build the ceremony seating plan inside the app. Branch: `feat/client-feedback-phase-11` · Delivery: ask-on-risk · Test runner: `npx vitest run` · UI copy in Spanish, code/comments in English.

## Specs

- S1. "Caratula que se tiene que poner en whatsapp (caratulawsp.jpg en descargas)" — the image is the "CASAMIENTO / TEMAS DEL MES" cover; it goes with the "Enviar temas por WhatsApp" message.
- S2. "Idea para distribución de ceremonia y que se puedan agregar columnas y filas pero directamente insertado en la web (algo tipo caratula jpg en descarga)" — reference `ideadistribucion.jpg`: title "Distribución de la ceremonia", "Cómo completarlo" text, ALTAR on top, "Lado izquierdo (Novia)" and "Lado derecho (Novio)" separated by PASILLO, rows "Fila 1".."Fila 10", 4 seats per side, totals "Sillas con nombre" and "Sillas totales".

Nuevos cambios (checklist pasted 2026-12-02, L6)
- S3. Brief: "Sumar espacio de calculo de vinos abajo de vinos y champagne asi podemos adjuntar un link"
- S4. Descargas: "Que se pueda descargar el timing de dos formas: Timing sin columnas de equipo y con columnas de equipo"
- S5. Estética: "Minimizar la web y poder cargar al lado de donde dice "Web" la url como campo y se pueda abrir como link"
- S6. General: "Carga de pdf en todos lados" (Bug)
- S7. General: "Datos novios: Whatsapp novios eliminar"
- S8. Lista de invitados: "El resumen de restricciones tiene que figurar cuando descargas NO en el listado inicial" (Bug)
- S9. Lista de invitados: "En mesas: Que figure cuando vas a descargar como pdf al lado del nombre el menú de todas las opciones excepto cuando es sin restricciones"
- S10. Lista de invitados: "Botón "Lista A" "Lista B" al lado de los botones "Todo" "Confirmado" etc"
- S11. Parejas: "Poder achicar las "Alertas""
- S12. Parejas: "Que figure X y X no X & X"
- S13. Presupuesto (Novios): "Que no puedan cargar comprobantes"
- S14. Presupuesto: "Que lo que figure en fletes/viáticos figure automáticamente en brief"
- S15. Presupuesto: "Que se pueda agregar otro vencimiento en nuevo item"
- S16. Presupuesto: "Sacar check de viaticos pagos en nuevo item"
- S17. Presupuesto: "Sacar apartado de abajo "Agregar adicional y flete" y que se pueda realizar todo desde "Resgistrar pago" y que si le pones el check a que va a ser pago más adelante te lo sume" (Bug)
- S18. Presupuesto: "Que "Ceremonia" figure abajo de todo y en orden el resto de los proveedores"
- S19. Propuestas: "No nos llega la notificacion si comentan" (Bug)
- S20. Propuestas: "En vez de que nos llegue el comentario como "los novios" que diga el nombre de la pareja"
- S21. Propuestas: "Que cuando se envie a whatsapp figure así y figure la descripción que les dejamos:

Hola X y X! Cómo están?
Queriamos avisarles que ya están subidas las propuestas de ""Proveedor"" en el portal. La pueden ver acá: https://weddinas-production.up.railway.app/portal/propuestas
Descripción:
* .
Cualquier cosa nos avisan!"
- S22. General: "Que se pueda subir cualquier tipo de archivos. MP3 también"
- S23. Still unticked from before, already built (phase 9 S13/S15, choose→brief, Excel import): Propuestas "Cada rubro con su propio cuadro editable; poder modificar filas y columnas" with the note "TODO LO QUE ES CARGA DE PROPUESTA FUNCIONA A MEDIAS. MANDO IMAGEN POR WHATSAPP DE LO QUE ESTARÍA BUENO COMO FIGURE" — waits for that image.

## Tasks

- [x] T1 S1 inline · 8f0cdee
- [x] T2 S2 inline · fbac31d
- [x] T3 (bug from phase 10 S14) renaming a month topic turned every letter s into a space: lost backslash in the regex · 3069e0f
- [x] T4 S7, S8, S9, S10, S11, S12, S13, S21 inline · 1a37abb
- [x] T5 S19, S20 inline · b4452d3
- [x] T6 S15, S16, S17, S18 inline · 25596ab
- [x] T7 S4 inline · 31f8509
- [x] T8 S6, S22 inline · d1b6bbc
- [x] T9 S5 inline · e40a358
- [x] T10 S3 inline · db908cd
- [x] T11 S14 inline · 809d4a9
- [ ] T12 S23 waits for the image Canela said she would send by WhatsApp

Route evidence: no Writer trigger (independent small units sharing the couple model and service; inline in order).

## Log

- L1 (2026-12-02) user: "https://claude.ai/artifact/2V3zeXUwH2uJCo4zCPWLPY#sheet-sht_ff4qm7ty28.0 Caratula que se tiene que poner en whatsapp (caratulawsp.jpg en descargas) y Idea para distribución de ceremonia y que se puedan agregar columnas y filas pero directamente insertado en la web (algo tipo caratula jpg en descarga)"
- L2 The artifact link was not read (it belongs to someone else and needs a consent nobody can give in this session); the two images were used.
- L3 Assumptions: S1 WhatsApp links cannot carry images, so the button shares image + text through the device share sheet (the chat is picked there), copying the text too; without file sharing it opens WhatsApp with the text and offers the cover download. S2 couple and team both edit the plan (the reference tells the couple to fill it); side names are editable (default Novia/Novio); it lives on Planos.
- L4 (2026-12-02) user: "vos lee lo que dice ahi en el artifact" — the read is still refused: the Artifact tool asks for a consent this session cannot show. Asked the user to paste its text.
- L5 Checks: vitest 518 tests, tsc, eslint src, next build OK. Not deployed. No browser check. Topic titles renamed in production since the 2026-11-27 deploy may have lost their "s".
- L6 (2026-12-02) user pasted the full "Checklist de cambios – App Weddinas" (artifact text). Unticked: S1 (Temas del mes "No se pone la caratula en el texto de whatsapp") and S2 (Planos "Lo idal es que pueda ser como un excel insertado donde tengamos filas y columnas para agregar nombres") — both done in T1/T2; the 4 old Propuestas rows (S23); and the new rows S3-S22.
- L7 Assumptions: S7 the field and its use are removed, stored numbers stay untouched and unused (buttons let WhatsApp pick the chat). S9 already worked (menu shown unless "sin restricciones"); now it reads "Menú: X" in bold and shares the "no restriction" list. S13 the couple's upload action is removed; they still see the files. S15 each extra due date is a planned "Intermedio" payment (amount optional). S16 viáticos count as paid once a Viáticos or Fletes payment is made; items marked with the old checkbox stay paid. S17 the "Agregar adicional y flete" form is gone; existing ones still show with their «Pagado» button; "Fletes" rows on a new item stay. S18 inside each stage, brief catalog order, custom rubros after, Ceremonia last. S19 couple comments count in the team bell (per member, last 30 days) and list on Menciones. S6 Elementos gráficos take PDF and any file; photo-only spots (inspiration, cover, family photos) stay images. S22 audio MP3/WAV/OGG/M4A and video MP4/MOV, always downloaded. S14 the budget text goes first on the Fletes (or Viáticos) row, the manual detail under it.
- L8 Checks: vitest 536 tests, tsc, eslint src, next build OK. Not deployed. No browser check. Independent verifier not run.
