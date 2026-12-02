/**
 * "Distribución de la ceremonia": the chairs on each side of the aisle, row by row, with the name of
 * whoever sits there. Empty chairs are free seats. Couple and team fill the same grid.
 */

export interface SeatingRow {
  left: string[];
  right: string[];
}

export interface CeremonySeating {
  /** Shown as "Lado izquierdo (…)" and "Lado derecho (…)". */
  leftLabel: string;
  rightLabel: string;
  /** Chairs per side in every row. */
  columns: number;
  rows: SeatingRow[];
}

export const SEATING_MAX_ROWS = 60;
export const SEATING_MAX_COLUMNS = 12;
const NAME_MAX = 80;
const LABEL_MAX = 40;

const emptySeats = (columns: number) => Array.from({ length: columns }, () => "");

/** The agency's template: 10 rows of 4 chairs per side. */
export function defaultCeremonySeating(): CeremonySeating {
  return {
    leftLabel: "Novia",
    rightLabel: "Novio",
    columns: 4,
    rows: Array.from({ length: 10 }, () => ({ left: emptySeats(4), right: emptySeats(4) })),
  };
}

const clean = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
  return Math.min(max, Math.max(min, n));
};

function seats(value: unknown, columns: number): string[] {
  const given = Array.isArray(value) ? value : [];
  return Array.from({ length: columns }, (_, i) => clean(given[i], NAME_MAX));
}

/** Accepts anything (a form's JSON) and returns a valid grid: every row has `columns` chairs per side. */
export function normalizeCeremonySeating(input: unknown): CeremonySeating {
  const base = defaultCeremonySeating();
  if (!input || typeof input !== "object") return base;
  const raw = input as Partial<Record<keyof CeremonySeating, unknown>>;
  const columns = clamp(raw.columns, 1, SEATING_MAX_COLUMNS, base.columns);
  const givenRows = Array.isArray(raw.rows) ? raw.rows.slice(0, SEATING_MAX_ROWS) : [];
  const rows = givenRows.map((row) => {
    const r = row && typeof row === "object" ? (row as Partial<Record<keyof SeatingRow, unknown>>) : {};
    return { left: seats(r.left, columns), right: seats(r.right, columns) };
  });
  return {
    leftLabel: clean(raw.leftLabel, LABEL_MAX),
    rightLabel: clean(raw.rightLabel, LABEL_MAX),
    columns,
    rows: rows.length ? rows : [{ left: emptySeats(columns), right: emptySeats(columns) }],
  };
}

/** "Sillas con nombre" and "Sillas totales". */
export function seatingCounts(seating: CeremonySeating): { named: number; total: number } {
  const all = seating.rows.flatMap((row) => [...row.left, ...row.right]);
  return { named: all.filter((name) => name.trim()).length, total: seating.rows.length * seating.columns * 2 };
}

/** Reads the editor's hidden "seating" field; a broken value keeps nothing rather than guessing. */
export function seatingFromForm(formData: FormData): CeremonySeating | null {
  try {
    return normalizeCeremonySeating(JSON.parse(String(formData.get("seating") ?? "")));
  } catch {
    return null;
  }
}
