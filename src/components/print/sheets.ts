/** The printable sheets the team downloads per couple, each at /admin/parejas/<id>/descargas/<slug>. */
export const DOWNLOAD_SHEETS: Array<{ slug: string; title: string; description: string }> = [
  { slug: "proveedores", title: "Proveedores", description: "El brief de todos los proveedores confirmados, con su pago según el presupuesto. Abajo, cada uno por separado." },
  { slug: "invitados", title: "Invitados", description: "La lista numerada con mesa, menú y estado, y una columna para tomar lista el día del evento." },
  { slug: "mesas", title: "Mesas", description: "Cada mesa con sus invitados y su menú, de la principal en adelante." },
  { slug: "presupuesto", title: "Presupuesto", description: "Cada ítem con su total, lo pagado y lo que falta, más los totales." },
  { slug: "timing", title: "Timing con columnas de equipo", description: "El cronograma del día con las columnas y los momentos solo del equipo, y el timing de proveedores." },
  { slug: "timing-sin-equipo", title: "Timing sin columnas de equipo", description: "El cronograma como lo ven los novios, y el timing de proveedores." },
  { slug: "familia", title: "Fotos familiares", description: "Los familiares de cada lado, con sus fotos." },
  { slug: "musica", title: "Elección de canciones", description: "La canción de cada momento." },
];

export const downloadsPath = (coupleId: string) => `/admin/parejas/${coupleId}/descargas`;
