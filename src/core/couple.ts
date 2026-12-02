import type { ComparisonTable } from "./comparison-table";
import type { CeremonySeating } from "./ceremony-seating";
import type { Adjustment, Currency } from "./money";

/** "discarded": another proposal of the same rubro was approved; hidden from the couple, still shown to the team. */
export type ProposalStatus = "pending" | "approved" | "rejected" | "discarded";

export type CommentAuthor = "couple" | "team";

export interface ProposalComment {
  id: string;
  author: CommentAuthor;
  text: string;
  /** ISO time it was written. */
  at: string;
  /** Team members who already saw a couple's comment in their bell. Missing until someone sees it. */
  seenBy?: string[];
}

export interface ScheduleItem {
  time: string;
  title: string;
}

export interface PublicInfo {
  headline: string;
  story: string;
  venue: string;
  venueAddress: string;
  mapUrl: string;
  dressCode: string;
  giftInfo: string;
  /** Bank alias and CBU/CVU for gifts, shown with copy buttons. Missing on pages saved before they existed. */
  giftAlias?: string;
  giftCbu?: string;
  giftHolder?: string;
  coverImageUrl: string;
  /** Uploaded cover (a file id); served publicly at /boda/<slug>/portada and preferred over coverImageUrl. */
  coverPhotoId?: string | null;
  /** Which part of the cover shows (percent from the left and from the top), like choosing a Facebook cover; centered when missing. */
  coverFocus?: { x: number; y: number };
  schedule: ScheduleItem[];
}

/** A file the team attached (image or PDF). `internal` ones are only shown to the team. */
export interface Attachment {
  id: string;
  name: string;
  size: number;
  uploadedAt: string;
  internal: boolean;
}

export interface Proposal {
  id: string;
  title: string;
  description: string;
  link: string;
  amount: string;
  status: ProposalStatus;
  coupleComment: string;
  createdAt: string;
  respondedAt: string | null;
  /** When the team presented it to the couple; null while it is a draft. Missing on proposals published before drafts existed. */
  presentedAt?: string | null;
  attachments?: Attachment[];
  /** Brief vendor catalog key ("foto", "catering"…); approving one discards the other pending ones of that rubro. */
  category?: string;
  /** Question/answer thread between the couple and the team. */
  comments?: ProposalComment[];
  /** First time the couple opened Propuestas while it was presented. */
  viewedAt?: string | null;
  /** Vendor comparison table parsed from the agency's Excel; its original file is kept apart. */
  comparison?: ComparisonTable | null;
  /** The couple shortlisted it ("Finalista"); independent of the status. Missing until first marked. */
  finalist?: boolean;
  /** Vendor the couple chose ("Elegir") from the comparison table; missing until they choose one. */
  chosenVendor?: string;
}

export interface Report {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  attachments?: Attachment[];
}

export interface ChecklistTask {
  id: string;
  title: string;
  done: boolean;
  /** "YYYY-MM": month the task belongs to in the monthly checklist. Missing on tasks without a month. */
  month?: string;
  /** Set on topics the team added and has not published yet; the couple, alerts and WhatsApp skip them. Unset (published) on tasks stored before drafts existed. */
  draft?: true;
}

/** Tasks the couple sees: every task except the team's unpublished drafts. */
export const publishedTasks = (tasks: ChecklistTask[]) => tasks.filter((t) => !t.draft);

export type PaymentKind = "sena" | "saldo" | "adicional" | "iva" | "intermedio" | "viaticos" | "fletes";

export interface Payment {
  id: string;
  /** "YYYY-MM-DD" */
  date: string;
  amount: number;
  currency: Currency;
  /** Exchange rate used when the payment currency differs from the item's. */
  arsPerUsd: number | null;
  kind: PaymentKind;
  note: string;
  /** Uploaded receipt (image or PDF) in the couple's files. Optional. */
  receiptId?: string;
  /** More "archivos de pago" after the first one, oldest first. */
  receiptIds?: string[];
  /** A payment to make on `date`, not made yet: it counts nothing as paid until it is marked paid. */
  planned?: true;
}

/** An additional charge agreed but not paid yet: it adds to the item's total and stays in its balance. */
/** A charge is an "Adicional" unless it is a flete; paying it records a payment of that kind. */
export interface BudgetCharge {
  id: string;
  kind?: "fletes";
  concept: string;
  /** In the item's currency. */
  amount: number;
}

/** Whether a vendor's price includes freight and travel expenses; missing means unknown. */
export type FreightIncluded = "yes" | "no";

export interface BudgetItem {
  id: string;
  /** Brief category key (see brief-catalog): the item's main rubro. */
  category: string;
  /** Other rubros the same item covers ("Espacio + Catering"). Optional; never repeats `category`. */
  extraCategories?: string[];
  vendor: string;
  concept: string;
  amount: number;
  currency: Currency;
  adjustment: Adjustment;
  /** "YYYY-MM": month the amount was agreed; IPC adjustment starts there. */
  baseMonth: string;
  note: string;
  /** "YYYY-MM-DD": next payment due date, used for the pending payments card and alerts. Optional. */
  dueDate?: string;
  /** Freight/travel expenses included in the amount. Optional: missing means "sin dato". */
  freight?: FreightIncluded;
  /** With viáticos not included ("no"): whether they were already paid. Until then the item is not fully paid. */
  freightPaid?: boolean;
  /** Guests confirmed to the vendor (Espacio, Catering, Barra and Ambientación only). Optional. */
  confirmedGuests?: number;
  /** Additional charges still to pay ("adicional por pagar"). */
  charges?: BudgetCharge[];
  payments: Payment[];
}

export interface Budget {
  /** Dollar quote used for conversions (dolarapi "casa", e.g. "blue", "oficial", "bolsa"). */
  usdQuote: string;
  guests: number | null;
  items: BudgetItem[];
}

/** "searching" ("En búsqueda") is retired: only older data and imports still carry it, and it reads as "deciding". */
export type BlockStatus = "searching" | "deciding" | "confirmed" | "na";

/** The statuses the team can pick for a brief block. */
export type OfferedBlockStatus = Exclude<BlockStatus, "searching">;

export const normalizeBlockStatus = (status: BlockStatus): OfferedBlockStatus => (status === "searching" ? "deciding" : status);

/** The statuses the team sees and picks: "Pendiente" (deciding) and "Confirmado". Stored "na" keeps hiding event blocks from the couple. */
export type ShownBlockStatus = "deciding" | "confirmed";

export const shownBlockStatus = (status: BlockStatus): ShownBlockStatus => (status === "confirmed" ? "confirmed" : "deciding");

/** Who a brief line is waiting on, as the agency colors it: violet, yellow, orange, green. */
export type LineState = "weddinas" | "couple" | "vendor" | "confirmed";

export const LINE_STATES: { value: LineState; label: string }[] = [
  { value: "weddinas", label: "Pendiente Weddinas" },
  { value: "couple", label: "Pendiente novios" },
  { value: "vendor", label: "Pendiente proveedor" },
  { value: "confirmed", label: "Confirmado" },
];

export const isLineState = (value: unknown): value is LineState => LINE_STATES.some((s) => s.value === value);

/** States of a brief line still waiting on someone ("Pendientes" in the team panel). */
export type PendingState = Exclude<LineState, "confirmed">;

export const isPendingState = (value: unknown): value is PendingState => isLineState(value) && value !== "confirmed";

export interface PendingLine {
  blockKey: string;
  blockName: string;
  label: string;
  detail: string;
  state: PendingState;
}

type PendingCouple = Pick<Couple, "id" | "partnerA" | "partnerB" | "weddingDate" | "brief">;

/** Brief lines waiting on Weddinas, the couple or a vendor (`filter` narrows to one), grouped by couple by wedding date; couples with none are left out. */
export function pendingBriefLines<C extends PendingCouple>(couples: C[], filter: PendingState | "all"): Array<{ couple: C; lines: PendingLine[] }> {
  return [...couples]
    .sort((a, b) => a.weddingDate.localeCompare(b.weddingDate))
    .map((couple) => ({
      couple,
      lines: (couple.brief ?? []).flatMap((block) =>
        block.fields
          .filter((f): f is BriefField & { state: PendingState } => isPendingState(f.state) && (filter === "all" || f.state === filter))
          .map((f) => ({ blockKey: block.key, blockName: block.name, label: f.label, detail: f.detail, state: f.state })),
      ),
    }))
    .filter((g) => g.lines.length > 0);
}

export interface BriefField {
  label: string;
  detail: string;
  note: string;
  /** Unset while nobody marked the line. */
  state?: LineState;
}

/** One section of the planner brief: event data (civil, ceremony…) or one vendor category. */
export interface BriefBlock {
  key: string;
  name: string;
  kind: "event" | "vendor";
  vendor: string;
  contact: string;
  status: BlockStatus;
  /** Team member in charge ("Equipo" in the Excel brief). */
  owner: string;
  fields: BriefField[];
  /** Catalog (or "Equipo") rows the team removed, so loading does not bring them back. Missing until one is removed. */
  removedFields?: string[];
  /** Catalog template version this block was last reshaped to (brief-catalog TEMPLATE_VERSION). Missing on older data. */
  templateVersion?: number;
  attachments?: Attachment[];
  /** When the block last became "confirmed"; drives the couple's vendor notification. Unset while not confirmed. */
  confirmedAt?: string | null;
}

/** Stored "na" ("No aplica", retired) reads as "pending". */
export type SongStatus = "chosen" | "pending";

export interface SongChoice {
  moment: string;
  /** May span several lines. */
  song: string;
  /** Retired: older artists are folded into `song` on load and on save, so this is always "". */
  artist: string;
  status: SongStatus;
  note: string;
}

/** A song moment added by the couple or the team, in a default group or a new one. */
export interface CustomMoment {
  key: string;
  label: string;
  group: string;
}

export interface Music {
  songs: SongChoice[];
  playlistUrl: string;
  mustPlay: string;
  banned: string;
  /** Party sets ("Tandas"), one per line. No longer edited or shown; kept as stored. */
  tandas?: string;
  /** Moment keys in the order they were dragged to; moments missing here keep their default place after them. */
  order?: string[];
  /** Missing on music saved before moments were editable. */
  customMoments?: CustomMoment[];
  /** Keys of default moments the couple or the team removed. */
  hiddenMoments?: string[];
}

export type FamilySide = "a" | "b";

export interface FamilyMember {
  id: string;
  side: FamilySide;
  name: string;
  relation: string;
  /** Uploaded reference photo so the photographer can recognize them. */
  photoId: string | null;
  /** "Aclaraciones" for the photographer (dress color, a distinctive trait). Missing on members saved before it existed. */
  notes?: string;
}

export interface PaletteColor {
  name: string;
  /** "#rrggbb", lowercase. */
  hex: string;
}

/** "Estética": what the couple likes, for the team and vendors (replaces the guest web page in the portal). */
export interface Aesthetic {
  fonts: string;
  palette: PaletteColor[];
  /** Uploaded photos of the couple, served by /archivos to the couple and the team only. */
  photoIds: string[];
  /** Estética General. Missing on couples saved before it existed; `fonts` is the older free text, moved to titleFont on save. */
  titleFont?: string;
  bodyFont?: string;
  ideas?: string;
  /** Estética Web: the sample web and one choice per item of the catalog in web-options.ts. */
  web?: AestheticWeb;
}

/** One answer of Estética Web: a choice id of the item, plus the couple's text for "write your own" choices. */
export interface WebItemChoice {
  choice: string;
  custom: string;
}

export interface AestheticWeb {
  /** Picked sample web (1-4), or null. */
  option: number | null;
  /** By item id. */
  choices: Record<string, WebItemChoice>;
  /** The couple's web once it is up, loaded by the team next to «Web». */
  url?: string;
}

/** One moment of the wedding day schedule. */
export interface TimingItem {
  id: string;
  /** "HH:MM" (24 h). */
  time: string;
  title: string;
  note: string;
  /** Typed duration ("Horas" + "Minutos"); without it the moment lasts until the next one. */
  durationMin?: number;
  /** Seen only by the team (surprises for the couple). */
  teamOnly?: boolean;
  /** Values of the team-only columns, by column id. */
  team?: Record<string, string>;
}

/** A team-only column of the timing ("Equipo 1"…), renamed, added or removed by the team. */
export interface TimingColumn {
  id: string;
  name: string;
}

export interface TimingSettings {
  /** The "Horas" and "Minutos" columns; the team can hide them. */
  showHoursMinutes: boolean;
  columns: TimingColumn[];
}

/** One line of "Timing proveedores": when each vendor arrives (or sets up / leaves). */
export interface VendorTimingItem {
  id: string;
  /** "HH:MM" (24 h). */
  time: string;
  /** Rubro ("Dj", "Ambientación"…). */
  category: string;
  company: string;
  contact: string;
}

/** "Planos": Plan A, Plan B and the ceremony location, one image or PDF each. */
export const PLAN_SLOTS = ["planA", "planB", "ceremony"] as const;
export type PlanSlot = (typeof PLAN_SLOTS)[number];
export const PLAN_SLOT_LABELS: Record<PlanSlot, string> = { planA: "Plan A", planB: "Plan B", ceremony: "Ubicación ceremonia" };

/** Files the team uploads for the couple to see; only the team writes them. */
export interface TeamFiles {
  /** "Papelería": the chosen stationery designs (images), oldest first. */
  stationeryIds: string[];
  /** Image of the team's timing spreadsheet, shown on the couple's timing page. */
  timingImageId: string | null;
  /** Link to the team's timing spreadsheet (http/https or ""); shown in the team portal only. */
  timingSheetUrl: string;
  plans: Record<PlanSlot, string | null>;
}

/** "pending": invitation not sent yet; "sent": sent, no answer yet. */
export type GuestStatus = "confirmed" | "pending" | "sent" | "declined";

export type GuestAge = "adult" | "teen" | "child" | "baby";

export interface Guest {
  id: string;
  /** First name (or the whole name when there is no last name). */
  name: string;
  /** Shown as "Relación" (Familia, Amigos…). */
  group: string;
  status: GuestStatus;
  table: string;
  /** Menu or dietary restriction, free text (e.g. "Celíaco"); shown as "Menú". */
  restriction: string;
  lastName?: string;
  age?: GuestAge;
  /** Which partner invited them. */
  side?: string;
  /** Shuttle ("combi") answer, free text. */
  transport?: string;
  travels?: boolean;
  phone?: string;
  /** Free text shown as "Notas" in the list. */
  notes?: string;
  /** Ticked by the team on the day to take attendance; the couple never sees or sets it. */
  arrived?: boolean;
  /** "B": the second list, invited only if there is room; absent means list A. */
  list?: "B";
}

export interface Couple {
  id: string;
  slug: string;
  partnerA: string;
  partnerB: string;
  weddingDate: string;
  accessCodeHash: string;
  publicInfo: PublicInfo;
  proposals: Proposal[];
  reports: Report[];
  tasks: ChecklistTask[];
  budget: Budget;
  brief: BriefBlock[];
  /** Brief free text: "Ideas generales". */
  ideas: string;
  music: Music;
  family: FamilyMember[];
  /** Missing on couples stored before Estética, Timing and Invitados existed; the service fills defaults on load. */
  aesthetic?: Aesthetic;
  /** Kept sorted by time. */
  timing?: TimingItem[];
  guests?: Guest[];
  /** Last time the couple opened their notifications; newer ones count as unread. */
  notificationsSeenAt?: string | null;
  createdAt: string;
  /** WhatsApp number in international digits ("5491122334455"); the team's buttons open this chat. */
  whatsapp?: string;
  /** Vendors' schedule for the day, edited by the team. */
  vendorTiming?: VendorTimingItem[];
  /** Secret in the invitation form's webhook URL; created by the team, never shown to the couple. */
  rsvpToken?: string;
  /** Answers received from the invitation web, oldest first. */
  rsvpInbox?: RsvpEntry[];
  /** Papelería, timing image and link, Planos. Missing on couples stored before they existed. */
  teamFiles?: TeamFiles;
  /** The team's comments on brief rubros, oldest first; never shown to the couple. */
  teamComments?: TeamComment[];
  /** Missing on couples stored before phase 9; the service fills the defaults on load. */
  timingSettings?: TimingSettings;
  /** "Distribución de la ceremonia"; missing until someone saves it, then the template fills in on load. */
  ceremonySeating?: CeremonySeating;
}

/** A team comment on a brief rubro; `@name` mentions notify those team members in the panel. */
export interface TeamComment {
  id: string;
  blockKey: string;
  /** Team member's email ("" with the shared team code). */
  author: string;
  text: string;
  /** Emails of the mentioned team members. */
  mentions: string[];
  /** ISO time. */
  at: string;
  /** Mentioned members who already saw it (the bell stops counting it). */
  seenBy: string[];
  /** Mentioned members who marked it done. */
  doneBy: string[];
}

/** One RSVP answer from the invitation web; guestId is null until it is matched to a guest. */
export interface RsvpEntry {
  id: string;
  receivedAt: string;
  name: string;
  attending: boolean | null;
  menu: string;
  song: string;
  message: string;
  guestId: string | null;
}

/** Couple data safe to expose outside the server boundary. */
export type CoupleView = Omit<Couple, "accessCodeHash" | "rsvpToken"> & Required<Pick<Couple, CoupleSection>>;

/** Optional in storage, always present once loaded through the service. */
export type CoupleSection = "aesthetic" | "timing" | "guests" | "vendorTiming" | "rsvpInbox" | "teamFiles" | "teamComments" | "timingSettings" | "ceremonySeating";

export const emptyTeamFiles = (): TeamFiles => ({
  stationeryIds: [],
  timingImageId: null,
  timingSheetUrl: "",
  plans: { planA: null, planB: null, ceremony: null },
});

export type PublicPage = Pick<Couple, "slug" | "partnerA" | "partnerB" | "weddingDate" | "publicInfo">;

export const emptyPublicInfo = (): PublicInfo => ({
  headline: "",
  story: "",
  venue: "",
  venueAddress: "",
  mapUrl: "",
  dressCode: "",
  giftInfo: "",
  giftAlias: "",
  giftCbu: "",
  giftHolder: "",
  coverImageUrl: "",
  schedule: [],
});

/** Drafts stay hidden from the couple until the team presents them. */
export const isPresented = (p: Pick<Proposal, "presentedAt">) => p.presentedAt !== null;

export const coupleNames = (c: Pick<Couple, "partnerA" | "partnerB">) => `${c.partnerA} y ${c.partnerB}`;

export interface ChecklistSections {
  /** Open tasks of months already gone ("Pendientes de meses anteriores"). */
  overdue: ChecklistTask[];
  thisMonth: ChecklistTask[];
  upcoming: Array<{ month: string; tasks: ChecklistTask[] }>;
  noMonth: ChecklistTask[];
  /** Finished tasks of past months. */
  pastDone: ChecklistTask[];
}

/** Monthly cover of the checklist relative to `month` ("YYYY-MM"); keeps the stored order inside each month. */
export function checklistSections(tasks: ChecklistTask[], month: string): ChecklistSections {
  const byMonth = (a: ChecklistTask, b: ChecklistTask) => a.month!.localeCompare(b.month!);
  const past = tasks.filter((t) => t.month && t.month < month).sort(byMonth);
  const later = tasks.filter((t) => t.month && t.month > month).sort(byMonth);
  const upcoming: ChecklistSections["upcoming"] = [];
  for (const t of later) {
    if (upcoming.at(-1)?.month !== t.month) upcoming.push({ month: t.month!, tasks: [] });
    upcoming.at(-1)!.tasks.push(t);
  }
  return {
    overdue: past.filter((t) => !t.done),
    thisMonth: tasks.filter((t) => t.month === month),
    upcoming,
    noMonth: tasks.filter((t) => !t.month),
    pastDone: past.filter((t) => t.done),
  };
}
