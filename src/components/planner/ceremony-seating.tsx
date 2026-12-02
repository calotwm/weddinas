"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { SEATING_MAX_COLUMNS, SEATING_MAX_ROWS, seatingCounts, type CeremonySeating, type SeatingRow } from "@/core/ceremony-seating";

type Side = "left" | "right";

const emptyRow = (columns: number): SeatingRow => ({ left: Array(columns).fill(""), right: Array(columns).fill("") });
const hasNames = (names: string[]) => names.some((name) => name.trim());

/**
 * "Distribución de la ceremonia", filled in the web: one box per chair, ALTAR on top, the aisle in
 * the middle. Rows and chairs per side can be added or removed; empty boxes are free chairs.
 */
export function CeremonySeatingEditor({
  seating: initial,
  action,
  fields = {},
}: {
  seating: CeremonySeating;
  action: (formData: FormData) => Promise<void>;
  /** Hidden fields the action needs (the team's coupleId). */
  fields?: Record<string, string>;
}) {
  const [seating, setSeating] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const update = (next: CeremonySeating) => {
    setSeating(next);
    setDirty(true);
  };
  const { named, total } = seatingCounts(seating);
  const lastRow = seating.rows[seating.rows.length - 1];

  const setSeat = (row: number, side: Side, seat: number, name: string) =>
    update({
      ...seating,
      rows: seating.rows.map((r, i) => (i === row ? { ...r, [side]: r[side].map((n, j) => (j === seat ? name : n)) } : r)),
    });
  const addRow = () => update({ ...seating, rows: [...seating.rows, emptyRow(seating.columns)] });
  const removeRow = () => {
    if (seating.rows.length <= 1) return;
    if (hasNames([...lastRow.left, ...lastRow.right]) && !window.confirm(`La fila ${seating.rows.length} tiene nombres. ¿Quitarla igual?`)) return;
    update({ ...seating, rows: seating.rows.slice(0, -1) });
  };
  const addColumn = () =>
    update({ ...seating, columns: seating.columns + 1, rows: seating.rows.map((r) => ({ left: [...r.left, ""], right: [...r.right, ""] })) });
  const removeColumn = () => {
    if (seating.columns <= 1) return;
    // Each side loses its last chair in every row.
    const lost = seating.rows.flatMap((r) => [r.left[r.left.length - 1], r.right[r.right.length - 1]]);
    if (hasNames(lost) && !window.confirm("La última silla de cada lado tiene nombres en alguna fila. ¿Quitarla igual?")) return;
    update({ ...seating, columns: seating.columns - 1, rows: seating.rows.map((r) => ({ left: r.left.slice(0, -1), right: r.right.slice(0, -1) })) });
  };

  const sideBlock = (side: Side, row: SeatingRow, rowIndex: number) =>
    row[side].map((name, seat) => (
      <td key={`${side}-${seat}`} className="border border-peach p-0">
        <input
          value={name}
          maxLength={80}
          onChange={(e) => setSeat(rowIndex, side, seat, e.target.value)}
          aria-label={`Fila ${rowIndex + 1}, lado ${side === "left" ? "izquierdo" : "derecho"}, silla ${seat + 1}`}
          className="w-28 bg-transparent px-2 py-1.5 text-center text-sm outline-none focus:bg-peach-soft"
        />
      </td>
    ));

  return (
    <form action={async (formData) => { await action(formData); setDirty(false); }} className="card space-y-4">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="seating" value={JSON.stringify(seating)} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl text-forest">Distribución de la ceremonia</h3>
          <p className="hint max-w-2xl">
            Escriban en cada casilla el nombre de la persona que quieren en esa silla. Las casillas vacías son sillas libres. No es
            necesario asignar nombres a cada silla, solo ubicar a quienes crean que es necesario para ustedes.
          </p>
        </div>
        <SubmitButton doneText="Guardado">Guardar</SubmitButton>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" onClick={addRow} disabled={seating.rows.length >= SEATING_MAX_ROWS} className="btn-ghost btn-sm">
          <Icon name="plus" className="h-3.5 w-3.5" /> Fila
        </button>
        <button type="button" onClick={removeRow} disabled={seating.rows.length <= 1} className="btn-ghost btn-sm">
          Quitar última fila
        </button>
        <button type="button" onClick={addColumn} disabled={seating.columns >= SEATING_MAX_COLUMNS} className="btn-ghost btn-sm">
          <Icon name="plus" className="h-3.5 w-3.5" /> Silla por lado
        </button>
        <button type="button" onClick={removeColumn} disabled={seating.columns <= 1} className="btn-ghost btn-sm">
          Quitar silla por lado
        </button>
        {dirty && <span className="text-rust">Hay cambios sin guardar</span>}
      </div>

      <div className="overflow-x-auto">
        <table className="mx-auto border-collapse">
          <thead>
            <tr>
              <th />
              <th colSpan={seating.columns * 2 + 1} className="bg-forest py-1.5 text-center font-medium tracking-widest text-peach">
                ALTAR
              </th>
            </tr>
            <tr>
              <th />
              <th colSpan={seating.columns} className="bg-peach/60 p-1 font-normal">
                <label className="flex items-center justify-center gap-1 text-sm text-forest">
                  Lado izquierdo (
                  <input
                    value={seating.leftLabel}
                    maxLength={40}
                    onChange={(e) => update({ ...seating, leftLabel: e.target.value })}
                    aria-label="Nombre del lado izquierdo"
                    className="w-24 rounded bg-transparent text-center outline-none focus:bg-white"
                  />
                  )
                </label>
              </th>
              <th className="w-14" />
              <th colSpan={seating.columns} className="bg-peach/60 p-1 font-normal">
                <label className="flex items-center justify-center gap-1 text-sm text-forest">
                  Lado derecho (
                  <input
                    value={seating.rightLabel}
                    maxLength={40}
                    onChange={(e) => update({ ...seating, rightLabel: e.target.value })}
                    aria-label="Nombre del lado derecho"
                    className="w-24 rounded bg-transparent text-center outline-none focus:bg-white"
                  />
                  )
                </label>
              </th>
            </tr>
          </thead>
          <tbody>
            {seating.rows.map((row, i) => (
              <tr key={i}>
                <th scope="row" className="whitespace-nowrap bg-peach-soft px-3 text-sm font-normal text-forest">Fila {i + 1}</th>
                {sideBlock("left", row, i)}
                {i === 0 && (
                  <td rowSpan={seating.rows.length} className="bg-peach-soft text-center align-middle">
                    <span className="inline-block -rotate-90 text-sm tracking-widest text-forest">PASILLO</span>
                  </td>
                )}
                {sideBlock("right", row, i)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="grid w-fit grid-cols-[auto_auto] gap-x-4 gap-y-1 text-sm">
        <dt className="text-forest">Sillas con nombre</dt>
        <dd className="rounded bg-peach-soft px-3 text-center">{named}</dd>
        <dt className="text-forest">Sillas totales</dt>
        <dd className="rounded bg-peach-soft px-3 text-center">{total}</dd>
      </dl>
    </form>
  );
}
