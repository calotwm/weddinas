import Link from "next/link";
import { Icon, type IconName } from "@/components/icons";
import { coupleAlerts, type CoupleAlert } from "@/core/alerts";
import { coupleNames, isPresented } from "@/core/couple";
import { getCountdown } from "@/core/countdown";
import { formatDay, formatMoney, formatMonth, formatShortDate, today, weddingDateToIso } from "@/lib/format";
import { requireAdmin } from "@/server/auth";
import { portal, rates, welcomeTemplate } from "@/server/container";
import { siteOrigin } from "@/server/site-url";
import { WhatsappButton } from "@/components/whatsapp-button";
import { reminderMessage } from "@/core/whatsapp";
import { CreateCoupleForm, ImportCoupleForm } from "../forms";
import { CoupleList, type CoupleRow } from "./couple-list";

export const dynamic = "force-dynamic";

function Stat({ icon, value, label, tone = "text-forest", href }: { icon: IconName; value: number; label: string; tone?: string; href?: string }) {
  const body = (
    <>
      <span className="icon-badge"><Icon name={icon} /></span>
      <div>
        <p className={`font-display text-3xl leading-none ${tone}`}>{value}</p>
        <p className="mt-1 text-xs tracking-wide text-ink/55 uppercase">{label}</p>
      </div>
    </>
  );
  // Counters with a list behind them open it.
  return href ? (
    <Link href={href} className="card flex items-center gap-4 p-5 transition-shadow hover:shadow-md sm:p-5">{body}</Link>
  ) : (
    <div className="card flex items-center gap-4 p-5 sm:p-5">{body}</div>
  );
}

const ALERT_LINK: Record<CoupleAlert["kind"], string> = { payment: "/presupuesto", reminder: "", proposal: "", task: "" };
const ALERT_ICON: Record<CoupleAlert["kind"], IconName> = { payment: "dollar", reminder: "chat", proposal: "sparkle", task: "checklist" };

function alertText(a: CoupleAlert): string {
  switch (a.kind) {
    case "payment":
      return `${a.title}: ${formatMoney(a.amount, a.currency)} · ${a.overdue ? "venció el" : "vence el"} ${formatDay(a.dueDate)}`;
    case "reminder":
      return `Recordarles “${a.title}”`;
    case "proposal":
      return `“${a.title}” sin responder hace ${a.days} días`;
    case "task":
      return `“${a.title}” quedó pendiente de ${formatMonth(a.month)}`;
  }
}

function Alerts({ alerts, origin }: { alerts: CoupleAlert[]; origin: string }) {
  if (alerts.length === 0) return null;
  return (
    <details open aria-labelledby="alerts-title" className="card group">
      <summary id="alerts-title" className="flex cursor-pointer list-none items-center gap-2 font-semibold text-rust">
        <Icon name="bell" className="h-5 w-5" />
        Alertas ({alerts.length})
        <span className="ml-auto text-sm font-normal text-ink/50 group-open:hidden">Ver</span>
        <span className="ml-auto hidden text-sm font-normal text-ink/50 group-open:inline">Achicar</span>
      </summary>
      <ul className="mt-3 divide-y divide-forest/6">
        {alerts.map((a) => (
          <li key={`${a.kind}-${a.coupleId}-${a.id}`} className="flex flex-wrap items-center gap-x-3">
            <Link
              href={`/admin/parejas/${a.coupleId}${ALERT_LINK[a.kind]}`}
              className="flex min-w-0 flex-1 items-start gap-3 rounded-xl py-2.5 text-sm hover:bg-peach-soft/60"
            >
              <Icon name={ALERT_ICON[a.kind]} className={`mt-0.5 h-4 w-4 shrink-0 ${a.kind === "payment" && a.overdue ? "text-rust" : "text-forest/60"}`} />
              <span className="min-w-0">
                <span className="font-semibold text-forest">{a.names}</span>
                <span className="text-ink/75"> · {alertText(a)}</span>
              </span>
            </Link>
            {a.kind === "reminder" && (
              <WhatsappButton text={reminderMessage(a.names, a.title, `${origin}/portal/propuestas`)}>
                Recordar por WhatsApp
              </WhatsappButton>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

export default async function AdminHome() {
  await requireAdmin();
  const [couples, origin, template, ipc] = await Promise.all([
    portal.listCouples(),
    siteOrigin(),
    welcomeTemplate(),
    rates.ipc(),
  ]);
  const alerts = coupleAlerts(couples, today(), new Date(), ipc);

  const rows: CoupleRow[] = couples.map((c) => {
    const { days, isPast } = getCountdown(new Date(weddingDateToIso(c.weddingDate)));
    const done = c.tasks.filter((t) => t.done).length;
    return {
      id: c.id,
      slug: c.slug,
      names: coupleNames(c),
      date: formatShortDate(weddingDateToIso(c.weddingDate)),
      days,
      isPast,
      pending: c.proposals.filter((p) => isPresented(p) && p.status === "pending").length,
      progress: c.tasks.length ? Math.round((done / c.tasks.length) * 100) : 0,
    };
  });

  const active = rows.filter((r) => !r.isPast);
  const soon = active.filter((r) => r.days <= 30).length;
  const pendingTotal = active.reduce((sum, r) => sum + r.pending, 0);
  const answered = couples.flatMap((c) => c.proposals).filter((p) => p.status === "approved" || p.status === "rejected").length;

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow">Panel del equipo</p>
        <h1 className="mt-1 font-display text-4xl text-forest sm:text-5xl">Parejas</h1>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon="users" value={active.length} label="Parejas activas" />
        <Stat icon="calendar" value={soon} label="Se casan en 30 días" tone="text-rust" />
        <Stat icon="sparkle" value={pendingTotal} label="Propuestas sin responder" href="/admin/propuestas" />
        <Stat icon="check" value={answered} label="Propuestas respondidas" tone="text-teal" href="/admin/propuestas?estado=respondidas" />
      </div>

      <Alerts alerts={alerts} origin={origin} />

      <div className="space-y-4">
        <CoupleList rows={rows} />
        <details className="card group">
          <summary className="flex cursor-pointer list-none items-center gap-3 font-semibold text-forest">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-forest text-cream transition-transform group-open:rotate-45">
              <Icon name="plus" className="h-4 w-4" />
            </span>
            Agregar pareja
          </summary>
          <div className="mt-5 grid gap-8 lg:grid-cols-2">
            <div>
              <p className="mb-4 text-sm text-ink/60">
                Se genera su código de acceso.{" "}
                <Link href="/admin/mensaje" className="font-semibold text-forest underline-offset-4 hover:underline">
                  Editar el mensaje de bienvenida
                </Link>
              </p>
              <CreateCoupleForm origin={origin} template={template} />
            </div>
            <div className="lg:border-l lg:border-forest/10 lg:pl-8">
              <h3 className="text-sm font-semibold text-forest">Importar desde las planillas</h3>
              <p className="mt-2 mb-3 text-xs text-ink/60">Crea la pareja con brief, presupuesto, pagos, canciones y familia. Si algo del archivo no es válido, no se guarda nada.</p>
              <ImportCoupleForm origin={origin} template={template} />
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}
