# Client feedback, phase 11 (carátula de WhatsApp, distribución de la ceremonia)

Objective: send the month topics cover with the WhatsApp message and build the ceremony seating plan inside the app. Branch: `feat/client-feedback-phase-11` · Delivery: ask-on-risk · Test runner: `npx vitest run` · UI copy in Spanish, code/comments in English.

## Specs

- S1. "Caratula que se tiene que poner en whatsapp (caratulawsp.jpg en descargas)" — the image is the "CASAMIENTO / TEMAS DEL MES" cover; it goes with the "Enviar temas por WhatsApp" message.
- S2. "Idea para distribución de ceremonia y que se puedan agregar columnas y filas pero directamente insertado en la web (algo tipo caratula jpg en descarga)" — reference `ideadistribucion.jpg`: title "Distribución de la ceremonia", "Cómo completarlo" text, ALTAR on top, "Lado izquierdo (Novia)" and "Lado derecho (Novio)" separated by PASILLO, rows "Fila 1".."Fila 10", 4 seats per side, totals "Sillas con nombre" and "Sillas totales".

## Tasks

- [x] T1 S1 inline · 8f0cdee
- [x] T2 S2 inline · fbac31d
- [x] T3 (bug from phase 10 S14) renaming a month topic turned every letter s into a space: lost backslash in the regex · 3069e0f

Route evidence: no Writer trigger (two small units; T2 shares the couple model and service).

## Log

- L1 (2026-12-02) user: "https://claude.ai/artifact/2V3zeXUwH2uJCo4zCPWLPY#sheet-sht_ff4qm7ty28.0 Caratula que se tiene que poner en whatsapp (caratulawsp.jpg en descargas) y Idea para distribución de ceremonia y que se puedan agregar columnas y filas pero directamente insertado en la web (algo tipo caratula jpg en descarga)"
- L2 The artifact link was not read (it belongs to someone else and needs a consent nobody can give in this session); the two images were used.
- L3 Assumptions: S1 WhatsApp links cannot carry images, so the button shares image + text through the device share sheet (the chat is picked there), copying the text too; without file sharing it opens WhatsApp with the text and offers the cover download. S2 couple and team both edit the plan (the reference tells the couple to fill it); side names are editable (default Novia/Novio); it lives on Planos.
- L4 (2026-12-02) user: "vos lee lo que dice ahi en el artifact" — the read is still refused: the Artifact tool asks for a consent this session cannot show. Asked the user to paste its text.
- L5 Checks: vitest 518 tests, tsc, eslint src, next build OK. Not deployed. No browser check. Topic titles renamed in production since the 2026-11-27 deploy may have lost their "s".
