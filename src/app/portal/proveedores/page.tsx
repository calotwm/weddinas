import { Icon } from "@/components/icons";
import { BriefBlockSummary } from "@/components/planner/brief";
import { BriefLinks } from "@/components/planner/brief-links";
import { LineStateLegend } from "@/components/planner/line-state";
import { briefFreightDetail, briefPaymentDetail, rubroReceipts } from "@/core/budget";
import { formatMoney } from "@/lib/format";
import { loadRates } from "@/server/rates";
import { coupleEventBlocks, coupleFields } from "@/core/brief-catalog";
import { getCurrentCouple } from "../data";

export default async function VendorsPage() {
  const couple = await getCurrentCouple();
  // The couple only sees what is confirmed; vendors still being searched or decided stay internal.
  const vendors = couple.brief.filter((b) => b.kind === "vendor" && b.status === "confirmed");
  const { ipc } = await loadRates(couple.budget.usdQuote);
  // Every vendor block's "Pago" comes from the budget ("Sin pagos cargados" when the rubro has no item).
  const payment = (key: string) => briefPaymentDetail(couple.budget.items, key, ipc, formatMoney);
  // Event blocks (Civil, Ceremonia…) show as soon as they have content, whatever their status.
  const event = coupleEventBlocks(couple.brief);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl text-forest">Proveedores</h2>
          <p className="mt-1 text-sm text-ink/70">
            {vendors.length === 1 ? "1 proveedor confirmado" : `${vendors.length} proveedores confirmados`}. El equipo va completando el detalle de cada uno.
          </p>
          {vendors.some((b) => coupleFields(b.fields).some((f) => f.state)) && <div className="mt-3"><LineStateLegend /></div>}
        </div>
      </div>

      {vendors.length === 0 && (
        <div className="card text-center text-ink/60">
          <Icon name="users" className="mx-auto mb-2 h-8 w-8 text-mint" />
          Cuando confirmen proveedores, los van a ver acá con su detalle.
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        {vendors.map((block) => (
          <div key={block.key} className="space-y-3">
            <BriefBlockSummary
              coupleId={couple.id}
              block={block}
              payment={payment(block.key)}
              freight={briefFreightDetail(couple.budget.items, block.key, formatMoney)}
              receipts={rubroReceipts(couple.budget.items, block.key)}
            />
            <BriefLinks
              coupleId={couple.id}
              blockKey={block.key}
              music={couple.music}
              stationeryIds={couple.teamFiles.stationeryIds}
              musicHref="/portal/musica"
              aestheticHref="/portal/estetica"
            />
          </div>
        ))}
      </div>

      {event.length > 0 && (
        <section className="space-y-4">
          <h3 className="font-display text-2xl text-forest">Su casamiento</h3>
          <div className="grid gap-5 lg:grid-cols-2">
            {event.map((block) => (
              <BriefBlockSummary key={block.key} coupleId={couple.id} block={block} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
