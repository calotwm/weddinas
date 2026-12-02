import Link from "next/link";
import { useId } from "react";
import { shownBlockStatus, type BlockStatus, type BriefBlock, type ShownBlockStatus } from "@/core/couple";
import type { RubroReceipt } from "@/core/budget";
import { AttachmentList } from "@/components/attachments";
import { ReceiptLinks } from "@/components/planner/budget";
import { LINE_STATE_DOT, LineStateChip } from "@/components/planner/line-state";
import { Icon } from "@/components/icons";
import { noteLines, noteSegments, type NoteLine } from "@/core/notes";
import { coupleFields } from "@/core/brief-catalog";

const PREVIEW_LINES = 3;

/** One line of a note: "Fríos" / "Calientes" leads in bold, and web addresses open in a new tab. */
function LineText({ text }: { text: string }) {
  return (
    <>
      {noteSegments(text).map((s, i) =>
        s.href ? (
          <a key={i} href={s.href} target="_blank" rel="noopener noreferrer" className="break-all text-teal underline underline-offset-2">
            {s.text}
          </a>
        ) : s.bold ? (
          <strong key={i} className="font-semibold text-forest">{s.text}</strong>
        ) : (
          s.text
        ),
      )}
    </>
  );
}

function NoteLines({ lines }: { lines: NoteLine[] }) {
  return (
    <ul className="space-y-1">
      {lines.map((line, i) =>
        line.kind === "heading" ? (
          <li key={i} className="pt-2 font-semibold text-forest first:pt-0"><LineText text={line.text} /></li>
        ) : (
          <li key={i} className="flex gap-2">
            <span aria-hidden className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-ink/40" />
            <span><LineText text={line.text} /></span>
          </li>
        ),
      )}
    </ul>
  );
}

/**
 * A planner's note as a list: one item per line, with headings for its groups. Long notes show "Ver más", and
 * "Ver menos" once open. A visually hidden checkbox drives it, so it works without client JavaScript.
 */
export function NoteText({ text, collapse = false }: { text: string; collapse?: boolean }) {
  const id = useId();
  const lines = noteLines(text);
  if (lines.length <= 1) return lines[0] ? <LineText text={lines[0].text} /> : null;
  if (!collapse || lines.length <= PREVIEW_LINES + 1) return <NoteLines lines={lines} />;
  const toggle = "mt-1 inline-block cursor-pointer text-sm font-semibold text-teal peer-focus-visible:underline";
  return (
    <div>
      <input id={id} type="checkbox" className="peer sr-only" aria-label="Ver la nota completa" />
      <NoteLines lines={lines.slice(0, PREVIEW_LINES)} />
      <div className="mt-1 hidden peer-checked:block">
        <NoteLines lines={lines.slice(PREVIEW_LINES)} />
      </div>
      <label htmlFor={id} className={`${toggle} peer-checked:hidden`}>Ver más ({lines.length - PREVIEW_LINES})</label>
      <label htmlFor={id} className={`${toggle} hidden peer-checked:inline-block`}>Ver menos</label>
    </div>
  );
}

/** The statuses the team picks from: Pendiente and Confirmado (anything else stored reads as Pendiente). */
export const BLOCK_STATUS: Record<ShownBlockStatus, { label: string; className: string }> = {
  deciding: { label: "Pendiente", className: "bg-peach text-rust" },
  confirmed: { label: "Confirmado", className: "bg-mint/25 text-forest" },
};

export function StatusChip({ status }: { status: BlockStatus }) {
  const s = BLOCK_STATUS[shownBlockStatus(status)];
  return <span className={`chip ${s.className}`}>{s.label}</span>;
}

/** The block's fields with the "Pago" detail taken from the budget, when the budget has that rubro. */
export function withBudgetPayment(fields: BriefBlock["fields"], payment: string | null | undefined): BriefBlock["fields"] {
  if (!payment) return fields;
  const has = fields.some((f) => f.label === "Pago");
  return has ? fields.map((f) => (f.label === "Pago" ? { ...f, detail: payment } : f)) : [{ label: "Pago", detail: payment, note: "" }, ...fields];
}

/**
 * The block's "Fletes" (or "Viáticos") row with what the budget says first and the manual detail under it; a
 * "Fletes" row is added when the block has neither.
 */
export function withBudgetFreight(fields: BriefBlock["fields"], freight: string | null | undefined): BriefBlock["fields"] {
  if (!freight) return fields;
  const label = fields.some((f) => f.label === "Fletes") ? "Fletes" : fields.some((f) => f.label === "Viáticos") ? "Viáticos" : null;
  if (!label) return [...fields, { label: "Fletes", detail: freight, note: "" }];
  return fields.map((f) => (f.label === label ? { ...f, detail: [freight, f.detail.trim()].filter(Boolean).join("\n") } : f));
}

/**
 * Couple-facing view of one brief block: only filled details; the Aclaraciones column stays internal.
 * `expanded` shows long details whole (printable pages); `download` links to the block's printable page.
 * `payment` is what the budget says about the rubro and replaces the manual "Pago" detail; `receipts` are the
 * receipts of the rubro's budget payments.
 */
export function BriefBlockSummary({
  coupleId,
  block,
  expanded = false,
  download,
  payment,
  freight,
  receipts = [],
}: {
  coupleId: string;
  block: BriefBlock;
  expanded?: boolean;
  download?: string;
  payment?: string | null;
  /** Fletes and viáticos from the budget, for the "Fletes" / "Viáticos" row. */
  freight?: string | null;
  receipts?: RubroReceipt[];
}) {
  // The team-only "Equipo" row never reaches the couple nor the printed vendor sheet.
  const filled = withBudgetFreight(withBudgetPayment(coupleFields(block.fields), payment), freight).filter((f) => f.detail || f.state);
  const shared = (block.attachments ?? []).filter((a) => !a.internal);
  return (
    <article className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-2xl text-forest">{block.name}</h3>
          {block.vendor && <p className="text-sm font-semibold text-teal">{block.vendor}</p>}
        </div>
        <div className="flex items-center gap-2">
          {download && (
            <Link href={download} className="btn-ghost btn-sm">
              <Icon name="file" className="h-3.5 w-3.5" />
              Descargar
            </Link>
          )}
          <StatusChip status={block.status} />
        </div>
      </div>
      {filled.length > 0 || shared.length > 0 || receipts.length > 0 ? (
        <>
          {filled.length > 0 && (
            <dl className="divide-y divide-forest/10 rounded-2xl bg-cream/70 px-4 ring-1 ring-forest/5">
              {filled.map((f, i) => (
                <div key={`${f.label}-${i}`} className="grid gap-1 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
                  <dt className="flex items-start gap-2 text-sm font-semibold text-forest">
                    <span aria-hidden className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${f.state ? LINE_STATE_DOT[f.state] : "bg-rust"}`} />
                    {f.label}
                  </dt>
                  <dd className="space-y-1 text-ink">
                    {f.detail && <NoteText text={f.detail} collapse={!expanded} />}
                    {f.state && <LineStateChip state={f.state} />}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {receipts.length > 0 && (
            <div className="print:hidden">
              <p className="mb-2 text-sm font-semibold text-forest">Comprobantes de pago</p>
              <ReceiptLinks coupleId={coupleId} receipts={receipts} />
            </div>
          )}
          {shared.length > 0 && (
            // Printed vendor sheets leave the attachments out: they are files, not readable on paper.
            <div className="print:hidden">
              <p className="mb-2 text-sm font-semibold text-forest">Documentos</p>
              <AttachmentList coupleId={coupleId} attachments={shared} />
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-ink/50">Todavía no hay detalles cargados.</p>
      )}
    </article>
  );
}
