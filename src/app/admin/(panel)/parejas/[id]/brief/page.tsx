import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { StatusChip } from "@/components/planner/brief";
import { LineStateLegend } from "@/components/planner/line-state";
import { SubmitButton } from "@/components/submit-button";
import { BRIEF_CATALOG } from "@/core/brief-catalog";
import { briefSearchText } from "@/core/brief-search";
import { briefFreightDetail, briefPaymentDetail, rubroReceipts } from "@/core/budget";
import { ReceiptLinks } from "@/components/planner/budget";
import { formatMoney } from "@/lib/format";
import { memberName } from "@/core/team-comments";
import { currentTeamUser, requireAdmin, teamMembers } from "@/server/auth";
import { portal } from "@/server/container";
import { loadRates } from "@/server/rates";
import { AdminAttachments } from "@/app/admin/admin-attachments";
import { addBriefBlock, removeBriefBlock } from "@/app/admin/planner-actions";
import { BriefLinks } from "@/components/planner/brief-links";
import { BriefSearch } from "./brief-search";
import { BriefComments } from "./comments";
import { BriefBlockForm, CustomBlockForm, IdeasForm } from "./forms";

export const dynamic = "force-dynamic";

export default async function BriefAdminPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const couple = await portal.getCouple((await params).id);
  if (!couple) notFound();

  const { ipc } = await loadRates(couple.budget.usdQuote);
  const me = await currentTeamUser();
  const members = teamMembers().map((email) => ({ email, name: memberName(email) }));
  const commentsOf = (key: string) => couple.teamComments.filter((c) => c.blockKey === key);
  const present = new Set(couple.brief.map((b) => b.key));
  const missing = BRIEF_CATALOG.filter((b) => !present.has(b.key));
  const hidden = <input type="hidden" name="coupleId" value={couple.id} />;
  const groups = [
    { title: "Datos del evento", kind: "event", blocks: couple.brief.filter((b) => b.kind === "event") },
    { title: "Proveedores", kind: "vendor", blocks: couple.brief.filter((b) => b.kind === "vendor") },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-forest">Brief</h2>
          <p className="hint">El detalle de cada rubro, como en el brief de Excel. La pareja ve el detalle de los rubros confirmados; las aclaraciones quedan internas. Todo se guarda solo mientras escribís.</p>
          <div className="mt-3"><LineStateLegend /></div>
        </div>
      </div>

      <BriefSearch />

      <section className="card space-y-3">
        <h3 className="section-title">Ideas generales</h3>
        <IdeasForm coupleId={couple.id} ideas={couple.ideas} />
      </section>

      {groups.map((group) => (
        <section key={group.title} className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-xs font-semibold tracking-[0.25em] text-rust uppercase">{group.title}</h3>
            {missing.some((b) => b.kind === group.kind) && (
              <form action={addBriefBlock} className="flex items-center gap-2">
                {hidden}
                <label htmlFor={`add-${group.kind}`} className="sr-only">Agregar a {group.title}</label>
                <select id={`add-${group.kind}`} name="key" className="field !w-auto !py-1.5 text-sm">
                  {missing.filter((b) => b.kind === group.kind).map((b) => (
                    <option key={b.key} value={b.key}>{b.name}</option>
                  ))}
                </select>
                <SubmitButton className="btn-icon bg-forest text-cream hover:bg-forest/90" pendingText="…">
                  <Icon name="plus" className="h-4 w-4" />
                  <span className="sr-only">Agregar</span>
                </SubmitButton>
              </form>
            )}
            {group.kind === "vendor" && <CustomBlockForm coupleId={couple.id} />}
          </div>
          {group.blocks.map((block) => (
            <details key={block.key} id={`rubro-${block.key}`} data-brief-search={briefSearchText(block)} className="card group !p-0">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-6 py-5">
                <Icon name="arrowRight" className="h-4 w-4 text-teal transition-transform group-open:rotate-90" />
                <span className="font-display text-2xl text-forest">{block.name}</span>
                {block.vendor && <span className="text-sm text-ink/60">· {block.vendor}</span>}
                {(block.attachments?.length ?? 0) > 0 && <span className="text-xs text-ink/50">· {block.attachments!.length} archivo{block.attachments!.length === 1 ? "" : "s"}</span>}
                {commentsOf(block.key).length > 0 && (
                  <span className="flex items-center gap-1 text-xs text-ink/50">
                    · <Icon name="chat" className="h-3.5 w-3.5" /> {commentsOf(block.key).length}
                  </span>
                )}
                <span className="ml-auto flex items-center gap-2">
                  {block.owner && <span className="chip bg-white text-ink/60 ring-1 ring-forest/10">{block.owner}</span>}
                  <StatusChip status={block.status} />
                </span>
              </summary>
              <div className="space-y-4 border-t border-forest/5 px-6 py-5">
                {/* Vendor rubros always take "Pago" from the budget ("Sin pagos cargados" without an item); event blocks are never budgeted. */}
                <BriefBlockForm
                  coupleId={couple.id}
                  block={block}
                  budgetPayment={block.kind === "vendor" ? briefPaymentDetail(couple.budget.items, block.key, ipc, formatMoney) : null}
                  budgetFreight={block.kind === "vendor" ? briefFreightDetail(couple.budget.items, block.key, formatMoney) : null}
                />
                <BriefLinks
                  coupleId={couple.id}
                  blockKey={block.key}
                  music={couple.music}
                  stationeryIds={couple.teamFiles.stationeryIds}
                  musicHref={`/admin/parejas/${couple.id}/musica`}
                  aestheticHref={`/admin/parejas/${couple.id}/estetica`}
                />
                {rubroReceipts(couple.budget.items, block.key).length > 0 && (
                  <div>
                    <p className="label">Comprobantes de pago</p>
                    <ReceiptLinks coupleId={couple.id} receipts={rubroReceipts(couple.budget.items, block.key)} />
                    <p className="hint mt-1">Salen de los pagos del presupuesto.</p>
                  </div>
                )}
                <AdminAttachments coupleId={couple.id} kind="brief" targetId={block.key} attachments={block.attachments} allowInternal />
                <BriefComments coupleId={couple.id} blockKey={block.key} comments={commentsOf(block.key)} members={members} me={me} />
                <form action={removeBriefBlock} className="text-right">
                  {hidden}
                  <input type="hidden" name="key" value={block.key} />
                  <SubmitButton className="btn-ghost btn-sm" pendingText="…" confirm={`¿Quitar "${block.name}" del brief? Se pierde lo cargado.`}>
                    <Icon name="trash" className="h-3.5 w-3.5" />
                    Quitar rubro
                  </SubmitButton>
                </form>
              </div>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
