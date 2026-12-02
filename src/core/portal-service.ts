import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { matchGuest, plain, type RsvpAnswer } from "./rsvp";
import { accessCodeFor, hashAccessCode } from "./access-code";
import type { ComparisonSheet, ComparisonTable } from "./comparison-table";
import { byDayTime } from "./timing";
import { defaultCeremonySeating, normalizeCeremonySeating, type CeremonySeating } from "./ceremony-seating";
import { normalizeWhatsapp } from "./whatsapp";
import { normalizeSongChoice } from "./music";
import { cleanWebSelection, webDressCode } from "./web-options";
import type { AestheticWeb } from "./couple";
import { itemCategories, itemTracksConfirmedGuests, paymentFiles } from "./budget";
import { correctItem, type BudgetCorrection, type CorrectionResult } from "./budget-corrections";
import { parseMentions, TEAM_COMMENT_MAX, TeamCommentError } from "./team-comments";
import { BRIEF_CATALOG, catalogBlock, categoryName, CUSTOM_BLOCK_NAME_MAX, CUSTOM_BLOCK_PREFIX, defaultBrief, defaultMusic, musicMomentKeys, newBriefBlock, newCustomBriefBlock, requiredFields, SONG_MOMENT_KEYS, withCatalogFields } from "./brief-catalog";
import {
  emptyPublicInfo,
  emptyTeamFiles,
  isLineState,
  normalizeBlockStatus,
  isPresented,
  PLAN_SLOTS,
  type Attachment,
  type BlockStatus,
  type BriefBlock,
  type BriefField,
  type BudgetCharge,
  type BudgetItem,
  type TeamComment,
  type ChecklistTask,
  type CommentAuthor,
  type Couple,
  type CoupleSection,
  type CoupleView,
  type FamilyMember,
  type FamilySide,
  type Guest,
  type GuestStatus,
  type Music,
  type PaletteColor,
  type Payment,
  type PaymentKind,
  type PlanSlot,
  type Proposal,
  type ProposalComment,
  type ProposalStatus,
  type PublicInfo,
  type PublicPage,
  type Report,
  type TimingColumn,
  type TimingItem,
  type TimingSettings,
  type VendorTimingItem,
} from "./couple";
import { GUEST_AGES, GUEST_STATUSES, MAX_GUEST_NOTES, MAX_GUESTS, splitFullName } from "./guests";
import type { CoupleRepository } from "./ports";
import { slugify } from "./slug";
import { isFileId } from "./uploads";
import { safeHttpUrl } from "./url";

export interface NewCoupleInput {
  partnerA: string;
  partnerB: string;
  weddingDate: string;
}

/** The spreadsheet-sourced sections of a couple; a missing section is left unchanged by replaceSheetData. */
export type SheetData = Pick<Couple, "weddingDate"> &
  Partial<Pick<CoupleView, "ideas" | "brief" | "budget" | "music" | "family" | "guests" | "timing" | "vendorTiming">> & { venue?: string };

const familyKey = (m: Pick<FamilyMember, "side" | "name">) => `${m.side}|${plain(m.name)}`;

const paymentKey = (item: Pick<BudgetItem, "category" | "vendor">, p: Pick<Payment, "date" | "amount" | "currency">) =>
  [item.category, plain(item.vendor), p.date, p.amount, p.currency].join("|");

export type BudgetItemInput = Omit<BudgetItem, "id" | "payments" | "dueDate" | "charges"> & { dueDate?: string };
export type BudgetChargeInput = Omit<BudgetCharge, "id">;
export type PaymentInput = Omit<Payment, "id">;
export interface BriefBlockUpdate {
  vendor: string;
  contact: string;
  status: BlockStatus;
  owner: string;
  fields: BriefField[];
  /** The block's title for this couple; blank goes back to the catalog name, missing leaves it as it is. */
  name?: string;
}

export interface AestheticInput {
  fonts: string;
  /** Stored on the public info, where the guest page already reads it. */
  dressCode: string;
  palette: PaletteColor[];
}

export interface AestheticGeneralInput {
  titleFont: string;
  bodyFont: string;
  ideas: string;
  palette: PaletteColor[];
}

export type TimingInput = Omit<TimingItem, "id">;
export type VendorTimingInput = Omit<VendorTimingItem, "id">;
export type GuestInput = Omit<Guest, "id">;
export type NewGuestInput = Pick<Guest, "name"> & Partial<Omit<Guest, "id" | "name">>;

export const MAX_AESTHETIC_PHOTOS = 20;
/** Papelería designs the team can upload for one couple. */
export const MAX_STATIONERY = 20;

/** The team's single-file slots: the timing image (image only) and the three Planos (image or PDF). */
export type TeamFileSlot = "timingImage" | PlanSlot;
export const TEAM_FILE_SLOTS: readonly TeamFileSlot[] = ["timingImage", ...PLAN_SLOTS];

const isImageId = (id: string) => isFileId(id) && /\.(jpg|png|webp)$/.test(id);
/** Plans and other team files: any uploaded file (image, PDF, Office, text). */
const isAnyFileId = (id: string) => isFileId(id);
const MAX_PALETTE = 24;
const MAX_TIMING = 100;
const HEX = /^#[0-9a-f]{6}$/i;
const MAX_FONT_TEXT = 1000;
const MAX_IDEAS_TEXT = 4000;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

function cleanTiming(input: TimingInput): TimingInput {
  if (!HHMM.test(input.time)) throw new Error("Time must be HH:MM");
  const title = input.title.trim();
  if (!title) throw new Error("Title is required");
  const clean: TimingInput = { time: input.time, title, note: input.note.trim() };
  if (input.durationMin !== undefined) {
    if (!Number.isInteger(input.durationMin) || input.durationMin < 0 || input.durationMin > 24 * 60) throw new Error("Invalid duration");
    clean.durationMin = input.durationMin;
  }
  if (input.teamOnly) clean.teamOnly = true;
  return clean;
}

/** The team column values whose column exists, trimmed; undefined when none is left. */
function cleanTeamValues(values: Record<string, string> | undefined, columns: TimingColumn[]): Record<string, string> | undefined {
  const kept = Object.fromEntries(
    columns.flatMap((col) => (values?.[col.id]?.trim() ? [[col.id, values[col.id].trim().slice(0, 500)]] : [])),
  );
  return Object.keys(kept).length ? kept : undefined;
}

/**
 * The timing of a couple until the team changes it: Horas/Minutos shown and four team-only columns. Fixed ids, so the
 * defaults filled on every load of a couple stored without settings stay the same until they are saved.
 */
const defaultTimingSettings = (): TimingSettings => ({
  showHoursMinutes: true,
  columns: [1, 2, 3, 4].map((n) => ({ id: `c${n}`, name: `Equipo ${n}` })),
});

const MAX_TIMING_COLUMNS = 12;

function cleanVendorTiming(input: VendorTimingInput): VendorTimingInput {
  if (!HHMM.test(input.time)) throw new Error("Time must be HH:MM");
  const category = input.category.trim();
  if (!category) throw new Error("Rubro is required");
  return { time: input.time, category, company: input.company.trim(), contact: input.contact.trim() };
}

function cleanGuest(input: NewGuestInput): GuestInput {
  const status: GuestStatus = input.status ?? "pending";
  if (!GUEST_STATUSES.includes(status)) throw new Error("Unknown guest status");
  if (input.age !== undefined && !GUEST_AGES.includes(input.age)) throw new Error("Unknown guest age");
  const guest: GuestInput = {
    name: input.name.trim(),
    group: (input.group ?? "").trim(),
    status,
    table: (input.table ?? "").trim(),
    restriction: (input.restriction ?? "").trim(),
  };
  // Optional fields are stored only when set, so older guests and blank answers stay as they were.
  for (const key of ["lastName", "side", "transport", "phone"] as const) {
    const value = (input[key] ?? "").trim();
    if (value) guest[key] = value;
  }
  const notes = (input.notes ?? "").trim().slice(0, MAX_GUEST_NOTES).trim();
  if (notes) guest.notes = notes;
  if (input.age) guest.age = input.age;
  if (typeof input.travels === "boolean") guest.travels = input.travels;
  if (input.list === "B") guest.list = "B";
  return guest;
}

/** Cleans new guests and gives them ids; blank names are skipped. */
function newGuests(inputs: NewGuestInput[]): Guest[] {
  return inputs
    .map(cleanGuest)
    .filter((g) => g.name)
    .map((g) => ({ id: randomUUID(), ...g }));
}


export type AttachmentTarget = { kind: "brief"; key: string } | { kind: "proposal"; id: string } | { kind: "report"; id: string };

/** Keeps the last path segment and drops characters that could break markup or headers. */
function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  return base.replace(/[<>:"|?*\u0000-\u001f]/g, "").trim().slice(0, 120) || "archivo";
}

function attachmentsOf(couple: Couple, target: AttachmentTarget): Attachment[] {
  const owner =
    target.kind === "brief"
      ? couple.brief.find((b) => b.key === target.key)
      : target.kind === "proposal"
        ? couple.proposals.find((p) => p.id === target.id)
        : couple.reports.find((r) => r.id === target.id);
  if (!owner) throw new Error(`${target.kind} not found`);
  return (owner.attachments ??= []);
}

/** Files one payment can hold. */
const MAX_PAYMENT_FILES = 10;

const BLOCK_STATUSES: BlockStatus[] = ["searching", "deciding", "confirmed", "na"];
const PAYMENT_KINDS: PaymentKind[] = ["sena", "saldo", "adicional", "iva", "intermedio", "viaticos", "fletes"];
const BRIEF_ORDER = BRIEF_CATALOG.map((b) => b.key);
const COMMENT_AUTHORS: CommentAuthor[] = ["couple", "team"];

/** Adds the catalog block when the couple does not have it yet, keeping catalog order; returns the couple's block. */
function ensureBriefBlock(couple: Couple, key: string): BriefBlock {
  const entry = catalogBlock(key);
  let block = couple.brief.find((b) => b.key === key);
  if (!entry && !block && !key.startsWith(CUSTOM_BLOCK_PREFIX)) throw new Error("Unknown brief block");
  if (!block) {
    // A custom rubro removed after a proposal used it comes back under the name its key reads as.
    block = entry ? newBriefBlock(entry) : { ...newCustomBriefBlock(categoryName(key)), key };
    couple.brief.push(block);
    sortBrief(couple.brief);
  }
  return block;
}

/** Catalog order; custom rubros (outside the catalog) go last, in the order they were added. */
function sortBrief(brief: BriefBlock[]) {
  const rank = (key: string) => (BRIEF_ORDER.includes(key) ? BRIEF_ORDER.indexOf(key) : BRIEF_ORDER.length);
  brief.sort((a, b) => rank(a.key) - rank(b.key));
}

/** Stamps the moment a block becomes confirmed (the couple's vendor notification) and clears it when it leaves that status. */
function setBlockStatus(block: BriefBlock, status: BlockStatus) {
  if (status !== "confirmed") block.confirmedAt = null;
  else if (block.status !== "confirmed" || !block.confirmedAt) block.confirmedAt = new Date().toISOString();
  block.status = status;
}

/** A proposal the couple can answer: presented and not discarded by another one of its rubro. */
function answerableProposal(couple: Couple, proposalId: string): Proposal {
  const proposal = couple.proposals.find((p) => p.id === proposalId);
  if (!proposal || !isPresented(proposal) || proposal.status === "discarded") throw new Error("Proposal not found");
  return proposal;
}

function comparisonVendorNames(table: ComparisonTable): string[] {
  return table.sheets.flatMap((sheet) => sheet.vendors.map((v) => v.name));
}

/**
 * The couple's answer. Approving one with a rubro wins it: the other open ones of that rubro go away and the
 * brief block gets confirmed. `chosenVendor` (from the comparison table) becomes the brief vendor.
 */
function answerProposal(couple: Couple, proposal: Proposal, status: ProposalStatus, comment: string, chosenVendor?: string) {
  if (status !== "approved" && status !== "rejected") throw new Error("Unknown answer");
  proposal.status = status;
  proposal.coupleComment = comment;
  proposal.respondedAt = new Date().toISOString();
  if (chosenVendor) proposal.chosenVendor = chosenVendor;
  else if (status !== "approved") delete proposal.chosenVendor;
  if (status !== "approved" || !proposal.category) return;
  for (const other of couple.proposals) {
    if (other !== proposal && other.category === proposal.category && isPresented(other) && other.status === "pending") {
      other.status = "discarded";
    }
  }
  const block = ensureBriefBlock(couple, proposal.category);
  // The vendor the couple picked wins; otherwise a vendor the team already wrote is more precise than the proposal title.
  if (chosenVendor) block.vendor = chosenVendor;
  else if (!block.vendor) block.vendor = proposal.title;
  setBlockStatus(block, "confirmed");
}

/** An optional vendor rubro of the brief catalog or one of the couple's custom rubros; empty means "Sin rubro". */
function proposalCategory(category: string | undefined, brief: BriefBlock[]): string | undefined {
  const key = category?.trim();
  if (!key) return undefined;
  const kind = catalogBlock(key)?.kind ?? brief.find((b) => b.key === key)?.kind;
  if (kind !== "vendor") throw new Error("Unknown proposal category");
  return key;
}
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

type LoadedCouple = Couple & Required<Pick<Couple, CoupleSection>>;

/** Fills planner fields missing on couples stored before they existed. */
function withPlannerDefaults(couple: Couple): LoadedCouple {
  couple.budget ??= { usdQuote: "blue", guests: null, items: [] };
  couple.brief ??= defaultBrief();
  couple.ideas ??= "";
  couple.music ??= defaultMusic();
  couple.music.customMoments ??= [];
  couple.music.hiddenMoments ??= [];
  couple.music.songs = couple.music.songs.map(normalizeSongChoice);
  couple.family ??= [];
  for (const member of couple.family) member.notes ??= "";
  couple.aesthetic ??= { fonts: "", palette: [], photoIds: [] };
  couple.aesthetic.titleFont ??= "";
  couple.aesthetic.bodyFont ??= "";
  couple.aesthetic.ideas ??= "";
  couple.aesthetic.web ??= { option: null, choices: {} };
  couple.timing ??= [];
  couple.vendorTiming ??= [];
  couple.guests ??= [];
  couple.rsvpInbox ??= [];
  couple.teamFiles ??= emptyTeamFiles();
  couple.teamFiles.plans = { ...emptyTeamFiles().plans, ...couple.teamFiles.plans };
  couple.teamComments ??= [];
  couple.timingSettings ??= defaultTimingSettings();
  couple.ceremonySeating ??= defaultCeremonySeating();
  couple.brief.forEach(withCatalogFields);
  return couple as LoadedCouple;
}

/** A budget rubro is a catalog rubro or one of the couple's custom vendor rubros; an item keeps its own rubro even after that rubro leaves the brief. */
function checkBudgetCategory(category: string, brief: BriefBlock[], current?: string): void {
  if (category === current || catalogBlock(category)) return;
  if (brief.find((b) => b.key === category)?.kind !== "vendor") throw new Error("Unknown category");
}

function cleanBudgetItem(input: BudgetItemInput): BudgetItemInput {
  if (!(input.amount >= 0) || !Number.isFinite(input.amount)) throw new Error("Amount must not be negative");
  if (input.currency !== "ARS" && input.currency !== "USD") throw new Error("Unknown currency");
  if (input.adjustment !== "ipc" && input.adjustment !== "frozen") throw new Error("Unknown adjustment");
  if (!MONTH.test(input.baseMonth)) throw new Error("Base month must be YYYY-MM");
  const dueDate = input.dueDate?.trim() ?? "";
  if (dueDate && !DAY.test(dueDate)) throw new Error("Due date must be YYYY-MM-DD");
  if (input.freight !== undefined && input.freight !== "yes" && input.freight !== "no") throw new Error("Unknown freight value");
  const { confirmedGuests } = input;
  if (confirmedGuests !== undefined) {
    if (!Number.isInteger(confirmedGuests) || confirmedGuests <= 0) throw new Error("Confirmed guests must be a positive whole number");
    if (!itemTracksConfirmedGuests(input)) throw new Error("Confirmed guests only apply to Espacio, Catering, Barra and Ambientación");
  }
  const extraCategories = [...new Set((input.extraCategories ?? []).map((c) => c.trim()).filter((c) => c && c !== input.category))];
  return {
    category: input.category,
    // Undefined (not omitted) so an update clears the old ones.
    extraCategories: extraCategories.length > 0 ? extraCategories : undefined,
    vendor: input.vendor.trim(),
    concept: input.concept.trim(),
    amount: input.amount,
    currency: input.currency,
    adjustment: input.currency === "USD" ? "frozen" : input.adjustment,
    baseMonth: input.baseMonth,
    note: input.note.trim(),
    dueDate,
    freight: input.freight,
    // Only meaningful while viáticos are charged apart.
    freightPaid: input.freight === "no" && input.freightPaid === true ? true : undefined,
    confirmedGuests,
  };
}

/** A receipt must be one of the couple's uploaded images or PDFs (never a spreadsheet or a path). */
function checkReceiptId(receiptId: string | undefined) {
  if (receiptId !== undefined && !isFileId(receiptId)) throw new Error("Invalid receipt file");
}

const MAX_RSVP_INBOX = 1000;

function sameSecret(given: string, stored: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(stored);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** "Sí" confirms, "No" declines, no answer keeps the status; the menu replaces the restriction ("Sin restricciones" clears it). */
function applyRsvp(guest: Guest, answer: Pick<RsvpAnswer, "attending" | "menu">) {
  if (answer.attending !== null) guest.status = answer.attending ? "confirmed" : "declined";
  if (answer.menu) guest.restriction = plain(answer.menu).startsWith("sin restric") ? "" : answer.menu;
}

function toView(couple: Couple): CoupleView {
  const view: Partial<Couple> = { ...withPlannerDefaults(couple) };
  delete view.accessCodeHash;
  delete view.rsvpToken;
  return view as CoupleView;
}

export class PortalService {
  constructor(private readonly repo: CoupleRepository) {}

  async listCouples(): Promise<CoupleView[]> {
    const couples = await this.repo.list();
    return couples.map(toView).sort((a, b) => a.weddingDate.localeCompare(b.weddingDate));
  }

  async getCouple(id: string): Promise<CoupleView | null> {
    const couple = await this.repo.findById(id);
    return couple ? toView(couple) : null;
  }

  async getPublicPage(slug: string): Promise<PublicPage | null> {
    const couple = await this.repo.findBySlug(slug);
    if (!couple) return null;
    const { partnerA, partnerB, weddingDate, publicInfo } = couple;
    return { slug, partnerA, partnerB, weddingDate, publicInfo: { ...emptyPublicInfo(), ...publicInfo } };
  }

  async login(code: string): Promise<CoupleView | null> {
    const couple = await this.repo.findByAccessCodeHash(hashAccessCode(code));
    return couple ? toView(couple) : null;
  }

  /** Returns the plain access code once; only its hash is stored. */
  async createCouple(input: NewCoupleInput): Promise<{ couple: CoupleView; accessCode: string }> {
    return this.serialize(() => this.insertCouple(input));
  }

  private async insertCouple(input: NewCoupleInput): Promise<{ couple: CoupleView; accessCode: string }> {
    const accessCode = await this.uniqueAccessCode(input);
    const couple: Couple = {
      id: randomUUID(),
      slug: await this.uniqueSlug(`${input.partnerA} & ${input.partnerB}`),
      partnerA: input.partnerA.trim(),
      partnerB: input.partnerB.trim(),
      weddingDate: input.weddingDate,
      accessCodeHash: hashAccessCode(accessCode),
      publicInfo: emptyPublicInfo(),
      proposals: [],
      reports: [],
      tasks: [],
      budget: { usdQuote: "blue", guests: null, items: [] },
      brief: defaultBrief(),
      ideas: "",
      music: defaultMusic(),
      family: [],
      aesthetic: { fonts: "", palette: [], photoIds: [] },
      timing: [],
      vendorTiming: [],
      guests: [],
      createdAt: new Date().toISOString(),
    };
    await this.repo.save(couple);
    return { couple: toView(couple), accessCode };
  }

  /** The current code counts as taken, so the new one always differs and the old one stops working. */
  async regenerateCode(coupleId: string): Promise<string> {
    return this.serialize(async () => {
      const couple = await this.repo.findById(coupleId);
      if (!couple) throw new Error("Couple not found");
      const accessCode = await this.uniqueAccessCode(couple);
      couple.accessCodeHash = hashAccessCode(accessCode);
      await this.repo.save(withPlannerDefaults(couple));
      return accessCode;
    });
  }

  /** Removes the couple for good; its uploaded files are the caller's to delete. */
  async deleteCouple(coupleId: string): Promise<void> {
    await this.serialize(async () => {
      if (!(await this.repo.findById(coupleId))) throw new Error("Couple not found");
      await this.repo.delete(coupleId);
    });
  }

  /**
   * Replaces the sections that come from the planners' spreadsheets (see refreshCoupleFromImport); sections left
   * out stay as they are, and so does the team's work (proposals, reports, tasks, files), the access code and links.
   * Family photos and payment receipts carry over to the same member or payment in the new data.
   */
  async replaceSheetData(coupleId: string, sheet: SheetData): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.weddingDate = sheet.weddingDate;
      if (sheet.venue) c.publicInfo.venue = sheet.venue;
      if (sheet.ideas !== undefined) c.ideas = sheet.ideas;
      if (sheet.brief) {
        // A block that was already confirmed keeps its date, so the couple is not notified again.
        const confirmed = new Map(c.brief.filter((b) => b.status === "confirmed" && b.confirmedAt).map((b) => [b.key, b.confirmedAt]));
        c.brief = sheet.brief.map((b) => (b.status === "confirmed" && confirmed.has(b.key) ? { ...b, confirmedAt: confirmed.get(b.key) } : b));
      }
      if (sheet.music) c.music = sheet.music;
      if (sheet.guests) c.guests = sheet.guests;
      if (sheet.timing) c.timing = sheet.timing;
      if (sheet.vendorTiming) c.vendorTiming = sheet.vendorTiming;
      if (sheet.family) {
        const photos = new Map<string, string[]>();
        for (const m of c.family) if (m.photoId) photos.set(familyKey(m), [...(photos.get(familyKey(m)) ?? []), m.photoId]);
        c.family = sheet.family.map((m) => ({ ...m, photoId: m.photoId ?? photos.get(familyKey(m))?.shift() ?? null }));
      }
      if (sheet.budget) {
        const receipts = new Map<string, string[]>();
        const moreFiles = new Map<string, string[][]>();
        for (const item of c.budget.items) {
          for (const p of item.payments) if (p.receiptId) receipts.set(paymentKey(item, p), [...(receipts.get(paymentKey(item, p)) ?? []), p.receiptId]);
          for (const p of item.payments) if (p.receiptIds?.length) moreFiles.set(paymentKey(item, p), [...(moreFiles.get(paymentKey(item, p)) ?? []), p.receiptIds]);
        }
        c.budget = {
          ...sheet.budget,
          items: sheet.budget.items.map((item) => ({
            ...item,
            payments: item.payments.map((p) => {
              const receiptId = p.receiptId ?? receipts.get(paymentKey(item, p))?.shift();
              const receiptIds = p.receiptIds ?? moreFiles.get(paymentKey(item, p))?.shift();
              return { ...p, ...(receiptId ? { receiptId } : {}), ...(receiptIds ? { receiptIds } : {}) };
            }),
          })),
        };
      }
    });
  }

  /** `whatsapp` is normalized ("11 2233-4455" -> "5491122334455"); "" clears it; an invalid number changes nothing. */
  async updateCoupleDetails(coupleId: string, details: Partial<NewCoupleInput> & { whatsapp?: string }): Promise<void> {
    const whatsapp = details.whatsapp === undefined ? undefined : normalizeWhatsapp(details.whatsapp);
    await this.mutate(coupleId, (c) => {
      if (whatsapp !== undefined) {
        if (whatsapp) c.whatsapp = whatsapp;
        else delete c.whatsapp;
      }
      if (details.partnerA) c.partnerA = details.partnerA.trim();
      if (details.partnerB) c.partnerB = details.partnerB.trim();
      if (details.weddingDate) c.weddingDate = details.weddingDate;
    });
  }

  async updatePublicInfo(coupleId: string, info: Partial<PublicInfo>): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.publicInfo = { ...c.publicInfo, ...info };
    });
  }

  async addProposal(
    coupleId: string,
    input: { title: string; description: string; link?: string; amount?: string; category?: string },
    { present = true }: { present?: boolean } = {},
  ): Promise<Proposal> {
    const createdAt = new Date().toISOString();
    const proposal: Proposal = {
      id: randomUUID(),
      title: input.title,
      description: input.description,
      link: input.link ?? "",
      amount: input.amount ?? "",
      status: "pending",
      coupleComment: "",
      createdAt,
      respondedAt: null,
      presentedAt: present ? createdAt : null,
    };
    await this.mutate(coupleId, (c) => {
      const category = proposalCategory(input.category, c.brief);
      if (category) proposal.category = category;
      c.proposals.unshift(proposal);
    });
    return proposal;
  }

  /** The team's edit of a proposal's content, on any status; validated like adding one. */
  async updateProposal(
    coupleId: string,
    proposalId: string,
    input: { title: string; description: string; link: string; amount: string; category: string },
  ): Promise<void> {
    const title = input.title.trim();
    if (!title) throw new Error("Title is required");
    await this.mutate(coupleId, (c) => {
      const proposal = c.proposals.find((p) => p.id === proposalId);
      if (!proposal) throw new Error("Proposal not found");
      // An unchanged rubro stays even if its custom brief block was removed since.
      const category = input.category.trim() === proposal.category ? proposal.category : proposalCategory(input.category, c.brief);
      proposal.title = title;
      proposal.description = input.description.trim();
      proposal.link = input.link.trim();
      proposal.amount = input.amount.trim();
      if (category) proposal.category = category;
      else delete proposal.category;
    });
  }

  async respondToProposal(coupleId: string, proposalId: string, status: ProposalStatus, comment: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      answerProposal(c, answerableProposal(c, proposalId), status, comment);
    });
  }

  /**
   * The couple's "Elegir" on one vendor of the proposal's comparison table: approves the proposal like
   * respondToProposal and names that vendor in the brief. Choosing another vendor later switches it.
   */
  async chooseProposalVendor(coupleId: string, proposalId: string, vendorName: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const proposal = answerableProposal(c, proposalId);
      if (!proposal.comparison) throw new Error("Proposal has no comparison table");
      const vendor = comparisonVendorNames(proposal.comparison).find((name) => name === vendorName.trim());
      if (!vendor) throw new Error("Unknown vendor");
      answerProposal(c, proposal, "approved", proposal.coupleComment, vendor);
    });
  }

  /** The couple's shortlist ("Finalista"): reversible and independent of the answer; drafts and discarded ones refuse it. */
  async setProposalFinalist(coupleId: string, proposalId: string, finalist: boolean): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const proposal = c.proposals.find((p) => p.id === proposalId);
      if (!proposal || !isPresented(proposal) || proposal.status === "discarded") throw new Error("Proposal not found");
      proposal.finalist = finalist;
    });
  }

  async addProposalComment(coupleId: string, proposalId: string, author: CommentAuthor, text: string): Promise<ProposalComment> {
    if (!COMMENT_AUTHORS.includes(author)) throw new Error("Unknown comment author");
    const body = text.trim();
    if (!body) throw new Error("Comment is empty");
    const comment: ProposalComment = { id: randomUUID(), author, text: body, at: new Date().toISOString() };
    await this.mutate(coupleId, (c) => {
      const proposal = c.proposals.find((p) => p.id === proposalId);
      if (!proposal || !isPresented(proposal)) throw new Error("Proposal not found");
      (proposal.comments ??= []).push(comment);
    });
    return comment;
  }

  /** Called when the couple opens Propuestas: stamps every presented proposal they had not seen yet. */
  async markProposalsViewed(coupleId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.mutate(coupleId, (c) => {
      for (const p of c.proposals) if (isPresented(p) && p.status !== "discarded" && !p.viewedAt) p.viewedAt = now;
    });
  }

  async presentProposal(coupleId: string, proposalId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const proposal = c.proposals.find((p) => p.id === proposalId);
      if (!proposal) throw new Error("Proposal not found");
      proposal.presentedAt ??= new Date().toISOString();
    });
  }

  /**
   * Sets or (with null) removes the comparison table shown inside a proposal. `file` is the stored original,
   * attached to the proposal for the team only. Returns the previous original's file id to delete, if still attached.
   */
  async setProposalComparison(
    coupleId: string,
    proposalId: string,
    table: ComparisonTable | null,
    file?: { id: string; name: string; size: number },
  ): Promise<string | null> {
    let removed: string | null = null;
    await this.mutate(coupleId, (c) => {
      const proposal = c.proposals.find((p) => p.id === proposalId);
      if (!proposal) throw new Error("Proposal not found");
      const attachments = (proposal.attachments ??= []);
      const previous = attachments.findIndex((a) => a.id === proposal.comparison?.attachmentId);
      if (previous >= 0) removed = attachments.splice(previous, 1)[0].id;
      // A choice that is no longer in the table would point at nothing.
      if (proposal.chosenVendor && !(table && comparisonVendorNames(table).includes(proposal.chosenVendor))) delete proposal.chosenVendor;
      if (!table) {
        delete proposal.comparison;
        return;
      }
      proposal.comparison = { ...table };
      delete proposal.comparison.attachmentId;
      if (file) {
        // Unlike the files the team attaches for the couple, the spreadsheet stays internal.
        attachments.push({ id: file.id, name: safeFileName(file.name), size: file.size, uploadedAt: new Date().toISOString(), internal: true });
        proposal.comparison.attachmentId = file.id;
      }
    });
    return removed;
  }

  /**
   * Saves the comparison table as edited (or built from scratch) on the web. An uploaded table keeps its file name and
   * original .xlsx; a choice whose vendor is no longer in the table is dropped.
   */
  async editProposalComparison(coupleId: string, proposalId: string, sheets: ComparisonSheet[]): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const proposal = c.proposals.find((p) => p.id === proposalId);
      if (!proposal) throw new Error("Proposal not found");
      const table: ComparisonTable = {
        fileName: proposal.comparison?.fileName ?? "Cuadro armado en la web",
        uploadedAt: proposal.comparison?.uploadedAt ?? new Date().toISOString(),
        sheets,
        ...(proposal.comparison?.attachmentId ? { attachmentId: proposal.comparison.attachmentId } : {}),
      };
      if (proposal.chosenVendor && !comparisonVendorNames(table).includes(proposal.chosenVendor)) delete proposal.chosenVendor;
      proposal.comparison = table;
    });
  }

  async markNotificationsSeen(coupleId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.notificationsSeenAt = new Date().toISOString();
    });
  }

  /** Returns the attached files to delete. */
  async deleteProposal(coupleId: string, proposalId: string): Promise<string[]> {
    let removed: string[] = [];
    await this.mutate(coupleId, (c) => {
      removed = (c.proposals.find((p) => p.id === proposalId)?.attachments ?? []).map((a) => a.id);
      c.proposals = c.proposals.filter((p) => p.id !== proposalId);
    });
    return removed;
  }

  async addReport(coupleId: string, input: { title: string; body: string }): Promise<Report> {
    const report: Report = { id: randomUUID(), ...input, createdAt: new Date().toISOString() };
    await this.mutate(coupleId, (c) => {
      c.reports.unshift(report);
    });
    return report;
  }

  /** Returns the attached files to delete. */
  async deleteReport(coupleId: string, reportId: string): Promise<string[]> {
    let removed: string[] = [];
    await this.mutate(coupleId, (c) => {
      removed = (c.reports.find((r) => r.id === reportId)?.attachments ?? []).map((a) => a.id);
      c.reports = c.reports.filter((r) => r.id !== reportId);
    });
    return removed;
  }

  async addAttachment(coupleId: string, target: AttachmentTarget, input: Omit<Attachment, "uploadedAt">): Promise<Attachment> {
    const attachment: Attachment = {
      id: input.id,
      name: safeFileName(input.name),
      size: input.size,
      uploadedAt: new Date().toISOString(),
      // Proposals and reports are written for the couple; only brief files can stay internal.
      internal: target.kind === "brief" && input.internal,
    };
    await this.mutate(coupleId, (c) => {
      attachmentsOf(c, target).push(attachment);
    });
    return attachment;
  }

  /** Returns the file id to delete, or null when it was not attached there. */
  async removeAttachment(coupleId: string, target: AttachmentTarget, fileId: string): Promise<string | null> {
    let removed: string | null = null;
    await this.mutate(coupleId, (c) => {
      const list = attachmentsOf(c, target);
      const index = list.findIndex((a) => a.id === fileId);
      if (index >= 0) removed = list.splice(index, 1)[0].id;
      if (target.kind === "proposal") {
        const comparison = c.proposals.find((p) => p.id === target.id)?.comparison;
        if (comparison?.attachmentId === fileId) delete comparison.attachmentId;
      }
    });
    return removed;
  }

  /** Returns the previous cover photo id to delete. */
  async setCoverPhoto(coupleId: string, photoId: string | null): Promise<string | null> {
    let previous: string | null = null;
    await this.mutate(coupleId, (c) => {
      previous = c.publicInfo.coverPhotoId ?? null;
      c.publicInfo.coverPhotoId = photoId;
      // A new photo has its faces elsewhere: it starts centered.
      if (photoId !== previous) delete c.publicInfo.coverFocus;
    });
    return previous;
  }

  /** Which part of the cover shows, in percent from the left and the top (0-100). */
  async setCoverFocus(coupleId: string, x: number, y: number): Promise<void> {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("Invalid cover focus");
    const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
    await this.mutate(coupleId, (c) => {
      c.publicInfo.coverFocus = { x: clamp(x), y: clamp(y) };
    });
  }

  /** The only file served without a session: the current cover of a public page. */
  async coverPhoto(slug: string): Promise<{ coupleId: string; photoId: string } | null> {
    const couple = await this.repo.findBySlug(slug);
    const photoId = couple?.publicInfo.coverPhotoId;
    return couple && photoId ? { coupleId: couple.id, photoId } : null;
  }

  /** `month` ("YYYY-MM") places the task in the monthly checklist; without it the task has no month. It starts as a draft, hidden from the couple. */
  async addTask(coupleId: string, title: string, month?: string): Promise<ChecklistTask> {
    if (month && !MONTH.test(month)) throw new Error("Month must be YYYY-MM");
    const task: ChecklistTask = { id: randomUUID(), title, done: false, ...(month ? { month } : {}), draft: true };
    await this.mutate(coupleId, (c) => {
      c.tasks.push(task);
    });
    return task;
  }

  /** Changes a topic's title; month, draft and done stay. */
  async saveCeremonySeating(coupleId: string, seating: CeremonySeating): Promise<void> {
    const clean = normalizeCeremonySeating(seating);
    await this.mutate(coupleId, (c) => {
      c.ceremonySeating = clean;
    });
  }

  async renameTask(coupleId: string, taskId: string, title: string): Promise<void> {
    const clean = title.trim().replace(/\s+/g, " ").slice(0, 200);
    if (!clean) throw new Error("Title is required");
    await this.mutate(coupleId, (c) => {
      const task = c.tasks.find((t) => t.id === taskId);
      if (!task) throw new Error("Task not found");
      task.title = clean;
    });
  }

  async setTaskMonth(coupleId: string, taskId: string, month: string | null): Promise<void> {
    if (month && !MONTH.test(month)) throw new Error("Month must be YYYY-MM");
    await this.mutate(coupleId, (c) => {
      const task = c.tasks.find((t) => t.id === taskId);
      if (!task) throw new Error("Task not found");
      if (month) task.month = month;
      else delete task.month;
    });
  }

  /** Publishes every draft topic so the couple sees it; returns how many were published. */
  async publishTasks(coupleId: string): Promise<number> {
    let published = 0;
    await this.mutate(coupleId, (c) => {
      for (const task of c.tasks) {
        if (!task.draft) continue;
        delete task.draft;
        published++;
      }
    });
    return published;
  }

  async toggleTask(coupleId: string, taskId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const task = c.tasks.find((t) => t.id === taskId);
      if (task) task.done = !task.done;
    });
  }

  async deleteTask(coupleId: string, taskId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.tasks = c.tasks.filter((t) => t.id !== taskId);
    });
  }

  async updateBudgetSettings(coupleId: string, settings: { usdQuote: string; guests: number | null }): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.budget.usdQuote = settings.usdQuote;
      c.budget.guests = settings.guests !== null && settings.guests > 0 ? Math.round(settings.guests) : null;
    });
  }

  async addBudgetItem(coupleId: string, input: BudgetItemInput): Promise<BudgetItem> {
    const item: BudgetItem = { id: randomUUID(), ...cleanBudgetItem(input), payments: [] };
    await this.mutate(coupleId, (c) => {
      checkBudgetCategory(item.category, c.brief);
      for (const extra of item.extraCategories ?? []) checkBudgetCategory(extra, c.brief);
      c.budget.items.push(item);
    });
    return item;
  }

  async updateBudgetItem(coupleId: string, itemId: string, input: BudgetItemInput): Promise<void> {
    const clean = cleanBudgetItem(input);
    await this.mutate(coupleId, (c) => {
      const item = c.budget.items.find((i) => i.id === itemId);
      if (!item) throw new Error("Budget item not found");
      checkBudgetCategory(clean.category, c.brief, item.category);
      // A rubro the item already had (main or extra) stays valid even if it is no longer offered (a removed custom rubro).
      const own = itemCategories(item);
      for (const extra of clean.extraCategories ?? []) checkBudgetCategory(extra, c.brief, own.includes(extra) ? extra : undefined);
      // Payments are recorded against the item's currency; switching it would silently drop them from the totals.
      if (clean.currency !== item.currency && item.payments.length > 0) {
        throw new Error("Cannot change the currency of an item with payments");
      }
      // The "Viáticos pagos" checkbox is gone: an item already marked keeps it while viáticos stay charged apart.
      const wasFreightPaid = item.freightPaid;
      Object.assign(item, clean);
      if (input.freightPaid === undefined && clean.freight === "no" && wasFreightPaid) item.freightPaid = true;
    });
  }

  /** Adds a team comment on a brief rubro; `@Name` mentions among `members` (team emails) notify them. */
  async addTeamComment(coupleId: string, blockKey: string, author: string, text: string, members: string[]): Promise<TeamComment> {
    const clean = text.trim();
    if (!clean) throw new TeamCommentError("Escribí el comentario.");
    if (clean.length > TEAM_COMMENT_MAX) throw new TeamCommentError(`El comentario puede tener hasta ${TEAM_COMMENT_MAX} caracteres.`);
    // A member does not notify themself.
    const mentions = parseMentions(clean, members).filter((email) => email !== author);
    const comment: TeamComment = { id: randomUUID(), blockKey, author, text: clean, mentions, at: new Date().toISOString(), seenBy: [], doneBy: [] };
    await this.mutate(coupleId, (c) => {
      if (!c.brief.some((b) => b.key === blockKey)) throw new TeamCommentError("Ese rubro ya no está en el brief.");
      c.teamComments.push(comment);
    });
    return comment;
  }

  async deleteTeamComment(coupleId: string, commentId: string, member: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const comment = c.teamComments.find((m) => m.id === commentId);
      if (!comment) return;
      if (comment.author !== member) throw new TeamCommentError("Solo quien escribió el comentario puede borrarlo.");
      c.teamComments = c.teamComments.filter((m) => m !== comment);
    });
  }

  /** Marks (or unmarks) a mention as done for the mentioned member. */
  async setMentionDone(coupleId: string, commentId: string, member: string, done: boolean): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const comment = c.teamComments.find((m) => m.id === commentId);
      if (!comment?.mentions.includes(member)) return;
      comment.doneBy = comment.doneBy.filter((m) => m !== member);
      if (done) comment.doneBy.push(member);
      if (!comment.seenBy.includes(member)) comment.seenBy.push(member);
    });
  }

  /** Marks every mention of the member as seen, so the bell stops counting them. */
  /** The couple's proposal comments `member` has not seen yet stop counting in their bell. */
  async markProposalCommentsSeen(member: string): Promise<void> {
    const unseen = (c: Couple) =>
      c.proposals.flatMap((p) => p.comments ?? []).filter((m) => m.author === "couple" && !(m.seenBy ?? []).includes(member));
    for (const couple of await this.repo.list()) {
      if (unseen(couple).length === 0) continue;
      await this.mutate(couple.id, (c) => {
        for (const comment of unseen(c)) (comment.seenBy ??= []).push(member);
      });
    }
  }

  async markMentionsSeen(member: string): Promise<void> {
    for (const couple of await this.repo.list()) {
      if (!(couple.teamComments ?? []).some((m) => m.mentions.includes(member) && !m.seenBy.includes(member))) continue;
      await this.mutate(couple.id, (c) => {
        for (const comment of c.teamComments) if (comment.mentions.includes(member) && !comment.seenBy.includes(member)) comment.seenBy.push(member);
      });
    }
  }

  /** Applies one-off corrections to imported items, skipping items edited since the import (see budget-corrections). */
  async applyBudgetCorrections(corrections: BudgetCorrection[]): Promise<CorrectionResult> {
    const result: CorrectionResult = { applied: 0, changed: 0, missing: 0 };
    const byCouple = new Map<string, BudgetCorrection[]>();
    for (const c of corrections) byCouple.set(c.coupleId, [...(byCouple.get(c.coupleId) ?? []), c]);
    for (const [coupleId, list] of byCouple) {
      if (!(await this.repo.findById(coupleId))) {
        result.missing += list.length;
        continue;
      }
      await this.mutate(coupleId, (c) => {
        for (const correction of list) {
          const item = c.budget.items.find((i) => i.id === correction.itemId);
          if (!item) result.missing++;
          else if (correctItem(item, correction)) result.applied++;
          else result.changed++;
        }
      });
    }
    return result;
  }

  /** Returns the receipt files of the removed payments so the caller can delete them. */
  async deleteBudgetItem(coupleId: string, itemId: string): Promise<string[]> {
    let receipts: string[] = [];
    await this.mutate(coupleId, (c) => {
      const item = c.budget.items.find((i) => i.id === itemId);
      receipts = (item?.payments ?? []).flatMap(paymentFiles);
      c.budget.items = c.budget.items.filter((i) => i.id !== itemId);
    });
    return receipts;
  }

  async addPayment(coupleId: string, itemId: string, input: PaymentInput): Promise<Payment> {
    if (!(input.amount >= 0) || !Number.isFinite(input.amount)) throw new Error("Amount must not be negative");
    if (!DAY.test(input.date)) throw new Error("Date must be YYYY-MM-DD");
    if (!PAYMENT_KINDS.includes(input.kind)) throw new Error("Unknown payment kind");
    checkReceiptId(input.receiptId);
    for (const id of input.receiptIds ?? []) checkReceiptId(id);
    if (paymentFiles(input).length > MAX_PAYMENT_FILES) throw new Error("Too many payment files");
    const payment: Payment = { id: randomUUID(), ...input, note: input.note.trim() };
    if (!payment.receiptIds?.length) delete payment.receiptIds;
    if (payment.planned !== true) delete payment.planned;
    await this.mutate(coupleId, (c) => {
      const item = c.budget.items.find((i) => i.id === itemId);
      if (!item) throw new Error("Budget item not found");
      if (payment.currency !== item.currency && !(payment.arsPerUsd && payment.arsPerUsd > 0)) {
        throw new Error("A payment in another currency needs its exchange rate");
      }
      if (payment.currency === item.currency) payment.arsPerUsd = null;
      item.payments.push(payment);
      item.payments.sort((a, b) => a.date.localeCompare(b.date));
    });
    return payment;
  }

  /** Returns the removed payment's files so the caller can delete them. */
  async deletePayment(coupleId: string, itemId: string, paymentId: string): Promise<string[]> {
    let removed: string[] = [];
    await this.mutate(coupleId, (c) => {
      const item = c.budget.items.find((i) => i.id === itemId);
      if (!item) return;
      const payment = item.payments.find((p) => p.id === paymentId);
      removed = payment ? paymentFiles(payment) : [];
      item.payments = item.payments.filter((p) => p.id !== paymentId);
    });
    return removed;
  }

  /** Adds one more "archivo de pago" (image or PDF) to a payment. */
  async addPaymentFile(coupleId: string, itemId: string, paymentId: string, fileId: string): Promise<void> {
    checkReceiptId(fileId);
    await this.mutate(coupleId, (c) => {
      const payment = c.budget.items.find((i) => i.id === itemId)?.payments.find((p) => p.id === paymentId);
      if (!payment) throw new Error("Payment not found");
      if (paymentFiles(payment).length >= MAX_PAYMENT_FILES) throw new Error("Too many payment files");
      if (!payment.receiptId) payment.receiptId = fileId;
      else payment.receiptIds = [...(payment.receiptIds ?? []), fileId];
    });
  }

  /** Takes a file off a payment; returns it so the caller can delete it, or null when the payment does not have it. */
  async removePaymentFile(coupleId: string, itemId: string, paymentId: string, fileId: string): Promise<string | null> {
    let removed: string | null = null;
    await this.mutate(coupleId, (c) => {
      const payment = c.budget.items.find((i) => i.id === itemId)?.payments.find((p) => p.id === paymentId);
      if (!payment || !paymentFiles(payment).includes(fileId)) return;
      removed = fileId;
      const [first, ...rest] = paymentFiles(payment).filter((id) => id !== fileId);
      if (first) payment.receiptId = first;
      else delete payment.receiptId;
      if (rest.length) payment.receiptIds = rest;
      else delete payment.receiptIds;
    });
    return removed;
  }

  /** A planned payment was made: it stops being planned and takes the day it was paid. */
  async markPaymentPaid(coupleId: string, itemId: string, paymentId: string, date: string): Promise<void> {
    if (!DAY.test(date)) throw new Error("Date must be YYYY-MM-DD");
    await this.mutate(coupleId, (c) => {
      const item = c.budget.items.find((i) => i.id === itemId);
      const payment = item?.payments.find((p) => p.id === paymentId);
      if (!item || !payment) throw new Error("Payment not found");
      delete payment.planned;
      payment.date = date;
      item.payments.sort((a, b) => a.date.localeCompare(b.date));
    });
  }

  /** An additional charge was paid: it becomes an "Adicional" payment of that day, so the total stays and the balance drops. */
  async payBudgetCharge(coupleId: string, itemId: string, chargeId: string, date: string): Promise<void> {
    if (!DAY.test(date)) throw new Error("Date must be YYYY-MM-DD");
    await this.mutate(coupleId, (c) => {
      const item = c.budget.items.find((i) => i.id === itemId);
      const charge = item?.charges?.find((ch) => ch.id === chargeId);
      if (!item || !charge) throw new Error("Charge not found");
      item.charges = item.charges!.filter((ch) => ch.id !== chargeId);
      if (item.charges.length === 0) delete item.charges;
      item.payments.push({ id: randomUUID(), date, amount: charge.amount, currency: item.currency, arsPerUsd: null, kind: charge.kind ?? "adicional", note: charge.concept });
      item.payments.sort((a, b) => a.date.localeCompare(b.date));
    });
  }

  /** Adds an additional charge still to pay ("adicional por pagar") to a budget item, in the item's currency. */
  async addBudgetCharge(coupleId: string, itemId: string, input: BudgetChargeInput): Promise<BudgetCharge> {
    if (!(input.amount > 0) || !Number.isFinite(input.amount)) throw new Error("Amount must be positive");
    const charge: BudgetCharge = { id: randomUUID(), ...(input.kind === "fletes" && { kind: "fletes" as const }), concept: input.concept.trim().slice(0, 200), amount: input.amount };
    await this.mutate(coupleId, (c) => {
      const item = c.budget.items.find((i) => i.id === itemId);
      if (!item) throw new Error("Budget item not found");
      item.charges = [...(item.charges ?? []), charge];
    });
    return charge;
  }

  async deleteBudgetCharge(coupleId: string, itemId: string, chargeId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const item = c.budget.items.find((i) => i.id === itemId);
      if (item) item.charges = (item.charges ?? []).filter((ch) => ch.id !== chargeId);
    });
  }

  async addBriefBlock(coupleId: string, key: string): Promise<void> {
    if (!catalogBlock(key)) throw new Error("Unknown brief block");
    await this.mutate(coupleId, (c) => {
      ensureBriefBlock(c, key);
    });
  }

/** The rubro with this name (catalog or the couple's own), created as a custom rubro when there is none; returns its key. */
  async ensureRubro(coupleId: string, name: string): Promise<string> {
    const slug = slugify(name.trim());
    if (!slug) throw new Error("Brief block name is required");
    const catalog = BRIEF_CATALOG.find((b) => b.key === slug || slugify(b.name) === slug);
    if (catalog) {
      await this.mutate(coupleId, (c) => {
        ensureBriefBlock(c, catalog.key);
      });
      return catalog.key;
    }
    const own = (await this.getCouple(coupleId))?.brief.find((b) => b.key === slug || slugify(b.name) === slug);
    return own ? own.key : this.addCustomBriefBlock(coupleId, name);
  }

  /** Adds a vendor rubro outside the catalog by its name; returns its key. */
  async addCustomBriefBlock(coupleId: string, name: string): Promise<string> {
    const clean = name.trim().replace(/\s+/g, " ");
    const slug = slugify(clean);
    if (!slug) throw new Error("Brief block name is required");
    if (clean.length > CUSTOM_BLOCK_NAME_MAX) throw new Error("Brief block name is too long");
    if (BRIEF_CATALOG.some((b) => b.key === slug || slugify(b.name) === slug)) throw new Error("Brief block is in the catalog");
    const block = newCustomBriefBlock(clean);
    await this.mutate(coupleId, (c) => {
      if (c.brief.some((b) => b.key === block.key || slugify(b.name) === slug)) throw new Error("Brief block already exists");
      c.brief.push(block);
      sortBrief(c.brief);
    });
    return block.key;
  }

  async updateBriefBlock(coupleId: string, key: string, update: BriefBlockUpdate): Promise<void> {
    if (!BLOCK_STATUSES.includes(update.status)) throw new Error("Unknown status");
    const name = update.name?.trim().replace(/\s+/g, " ");
    if (name && name.length > CUSTOM_BLOCK_NAME_MAX) throw new Error("Brief block name is too long");
    await this.mutate(coupleId, (c) => {
      const block = c.brief.find((b) => b.key === key);
      if (!block) throw new Error("Brief block not found");
      // A blank title goes back to the catalog name; custom rubros, with no catalog name, keep theirs.
      if (name !== undefined) block.name = name || catalogBlock(key)?.name || block.name;
      block.vendor = update.vendor.trim();
      block.contact = update.contact.trim();
      setBlockStatus(block, normalizeBlockStatus(update.status));
      block.owner = update.owner.trim();
      const fields = update.fields
        .map((f) => ({ label: f.label.trim(), detail: f.detail.trim(), note: f.note.trim(), ...(isLineState(f.state) && { state: f.state }) }))
        .filter((f) => f.label);
      // Required rows the team took out are remembered, so loading does not add them back; adding one by name undoes it.
      const kept = new Set(fields.map((f) => f.label));
      const removed = new Set(block.removedFields ?? []);
      for (const label of requiredFields(block)) {
        if (kept.has(label)) removed.delete(label);
        else if (block.fields.some((f) => f.label === label)) removed.add(label);
      }
      block.removedFields = removed.size > 0 ? [...removed] : undefined;
      block.fields = fields;
    });
  }

  /** Returns the attached files to delete. */
  async removeBriefBlock(coupleId: string, key: string): Promise<string[]> {
    let removed: string[] = [];
    await this.mutate(coupleId, (c) => {
      removed = (c.brief.find((b) => b.key === key)?.attachments ?? []).map((a) => a.id);
      c.brief = c.brief.filter((b) => b.key !== key);
    });
    return removed;
  }

  async updateIdeas(coupleId: string, ideas: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.ideas = ideas.trim();
    });
  }

  /**
   * Keeps only songs of the current moments, so a save racing a removal cannot bring a removed moment back.
   * `order` and `tandas` are kept as stored when not given (the form no longer edits the party sets).
   */
  async saveMusic(coupleId: string, music: Music): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const current = new Set(musicMomentKeys(c.music));
      const next: Music = {
        ...c.music,
        playlistUrl: music.playlistUrl.trim(),
        mustPlay: music.mustPlay.trim(),
        banned: music.banned.trim(),
      };
      if (music.order) next.order = [...new Set(music.order)].filter((key) => current.has(key));
      if (music.tandas !== undefined) next.tandas = music.tandas.trim();
      next.songs = musicMomentKeys(next).map((moment) => {
        const given = music.songs.find((s) => s.moment === moment);
        return normalizeSongChoice({ moment, song: given?.song ?? "", artist: given?.artist ?? "", status: given?.status ?? "pending", note: given?.note ?? "" });
      });
      c.music = next;
    });
  }

  /** Returns the new moment's key. */
  async addMusicMoment(coupleId: string, input: { label: string; group: string }): Promise<string> {
    const label = input.label.trim();
    const group = input.group.trim();
    if (!label || !group) throw new Error("Moment label and group are required");
    const key = `custom-${randomUUID().slice(0, 8)}`;
    await this.mutate(coupleId, (c) => {
      c.music.customMoments!.push({ key, label, group });
    });
    return key;
  }

  /** Default moments are hidden, custom ones deleted; the moment's song goes with it. */
  async removeMusicMoment(coupleId: string, key: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const music = c.music;
      if (SONG_MOMENT_KEYS.includes(key)) {
        if (!music.hiddenMoments!.includes(key)) music.hiddenMoments!.push(key);
      } else {
        music.customMoments = music.customMoments!.filter((m) => m.key !== key);
      }
      music.songs = music.songs.filter((s) => s.moment !== key);
    });
  }

  async addFamilyMember(coupleId: string, input: { side: FamilySide; name: string; relation: string; notes?: string }): Promise<FamilyMember> {
    if (input.side !== "a" && input.side !== "b") throw new Error("Unknown side");
    if (!input.name.trim()) throw new Error("Name is required");
    const member: FamilyMember = {
      id: randomUUID(),
      side: input.side,
      name: input.name.trim(),
      relation: input.relation.trim(),
      photoId: null,
      notes: (input.notes ?? "").trim(),
    };
    await this.mutate(coupleId, (c) => {
      c.family.push(member);
    });
    return member;
  }

  /** Edits a member's name, relation and "Aclaraciones"; the side and the photo stay. */
  async updateFamilyMember(coupleId: string, memberId: string, input: { name: string; relation: string; notes: string }): Promise<void> {
    const name = input.name.trim();
    if (!name) throw new Error("Name is required");
    await this.mutate(coupleId, (c) => {
      const member = c.family.find((m) => m.id === memberId);
      if (!member) throw new Error("Family member not found");
      member.name = name;
      member.relation = input.relation.trim();
      member.notes = input.notes.trim();
    });
  }

  /** Returns the member's previous photo id so the caller can delete that file. */
  async setFamilyPhoto(coupleId: string, memberId: string, photoId: string | null): Promise<string | null> {
    let previous: string | null = null;
    await this.mutate(coupleId, (c) => {
      const member = c.family.find((m) => m.id === memberId);
      if (!member) throw new Error("Family member not found");
      previous = member.photoId;
      member.photoId = photoId;
    });
    return previous;
  }

  /** Returns the removed member's photo id so the caller can delete that file. */
  async removeFamilyMember(coupleId: string, memberId: string): Promise<string | null> {
    let photoId: string | null = null;
    await this.mutate(coupleId, (c) => {
      photoId = c.family.find((m) => m.id === memberId)?.photoId ?? null;
      c.family = c.family.filter((m) => m.id !== memberId);
    });
    return photoId;
  }

  async saveAesthetic(coupleId: string, input: AestheticInput): Promise<void> {
    const palette = input.palette.slice(0, MAX_PALETTE).map((color) => {
      if (!HEX.test(color.hex)) throw new Error("Each color must be #rrggbb");
      return { name: color.name.trim(), hex: color.hex.toLowerCase() };
    });
    await this.mutate(coupleId, (c) => {
      c.aesthetic.fonts = input.fonts.trim();
      c.aesthetic.palette = palette;
      c.publicInfo.dressCode = input.dressCode.trim();
    });
  }

  /** Estética General; clears the legacy `fonts` text, which the form shows as the title font until saved. */
  async saveAestheticGeneral(coupleId: string, input: AestheticGeneralInput): Promise<void> {
    const palette = input.palette.slice(0, MAX_PALETTE).map((color) => {
      if (!HEX.test(color.hex)) throw new Error("Each color must be #rrggbb");
      return { name: color.name.trim().slice(0, 60), hex: color.hex.toLowerCase() };
    });
    await this.mutate(coupleId, (c) => {
      c.aesthetic.fonts = "";
      c.aesthetic.titleFont = input.titleFont.trim().slice(0, MAX_FONT_TEXT);
      c.aesthetic.bodyFont = input.bodyFont.trim().slice(0, MAX_FONT_TEXT);
      c.aesthetic.ideas = input.ideas.trim().slice(0, MAX_IDEAS_TEXT);
      c.aesthetic.palette = palette;
    });
  }

  /** Estética Web; the dress code choice also becomes the guest page's dress code. */
  async saveAestheticWeb(coupleId: string, input: AestheticWeb): Promise<void> {
    const web = cleanWebSelection(input);
    const dressCode = webDressCode(web);
    await this.mutate(coupleId, (c) => {
      // The web's link is saved apart (setWebUrl): choosing options keeps it.
      const url = c.aesthetic.web?.url;
      c.aesthetic.web = url ? { ...web, url } : web;
      if (dressCode !== null) c.publicInfo.dressCode = dressCode;
    });
  }

  /** The web's link next to «Web»; only http(s), anything else or "" clears it. */
  async setWebUrl(coupleId: string, value: string): Promise<void> {
    const url = safeHttpUrl(value.slice(0, 500));
    await this.mutate(coupleId, (c) => {
      const web = c.aesthetic.web ?? { option: null, choices: {} };
      if (url) web.url = url;
      else delete web.url;
      c.aesthetic.web = web;
    });
  }

  async addAestheticPhoto(coupleId: string, photoId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      if (c.aesthetic.photoIds.length >= MAX_AESTHETIC_PHOTOS) throw new Error("Too many photos");
      c.aesthetic.photoIds.push(photoId);
    });
  }

  /** Elementos gráficos: a design the team uploads (image, PDF or any accepted file). */
  async addStationery(coupleId: string, fileId: string): Promise<void> {
    if (!isAnyFileId(fileId)) throw new Error("Invalid stationery file");
    await this.mutate(coupleId, (c) => {
      if (c.teamFiles.stationeryIds.length >= MAX_STATIONERY) throw new Error("Too many stationery designs");
      c.teamFiles.stationeryIds.push(fileId);
    });
  }

  /** Returns the file id to delete, or null when it was not one of the couple's stationery designs. */
  async removeStationery(coupleId: string, fileId: string): Promise<string | null> {
    let removed: string | null = null;
    await this.mutate(coupleId, (c) => {
      if (!c.teamFiles.stationeryIds.includes(fileId)) return;
      removed = fileId;
      c.teamFiles.stationeryIds = c.teamFiles.stationeryIds.filter((id) => id !== fileId);
    });
    return removed;
  }

  /** Sets (or clears with null) one of the team's file slots; returns the previous file id to delete. */
  async setTeamFile(coupleId: string, slot: TeamFileSlot, fileId: string | null): Promise<string | null> {
    if (!TEAM_FILE_SLOTS.includes(slot)) throw new Error("Unknown file slot");
    if (fileId !== null && !(slot === "timingImage" ? isImageId(fileId) : isAnyFileId(fileId))) throw new Error("Invalid file");
    let previous: string | null = null;
    await this.mutate(coupleId, (c) => {
      if (slot === "timingImage") {
        previous = c.teamFiles.timingImageId;
        c.teamFiles.timingImageId = fileId;
      } else {
        previous = c.teamFiles.plans[slot];
        c.teamFiles.plans[slot] = fileId;
      }
    });
    return previous;
  }

  /** The team's timing spreadsheet link; an empty text clears it, anything but http(s) is rejected. */
  async setTimingSheetUrl(coupleId: string, value: string): Promise<void> {
    const url = value.trim() ? safeHttpUrl(value) : "";
    if (value.trim() && !url) throw new Error("Invalid link");
    await this.mutate(coupleId, (c) => {
      c.teamFiles.timingSheetUrl = url;
    });
  }

  /** Returns the file id to delete, or null when it was not one of the couple's photos. */
  async removeAestheticPhoto(coupleId: string, photoId: string): Promise<string | null> {
    let removed: string | null = null;
    await this.mutate(coupleId, (c) => {
      if (!c.aesthetic.photoIds.includes(photoId)) return;
      removed = photoId;
      c.aesthetic.photoIds = c.aesthetic.photoIds.filter((id) => id !== photoId);
    });
    return removed;
  }

  async addTimingItem(coupleId: string, input: TimingInput): Promise<TimingItem> {
    const item: TimingItem = { id: randomUUID(), ...cleanTiming(input) };
    await this.mutate(coupleId, (c) => {
      if (c.timing.length >= MAX_TIMING) throw new Error("Too many timing moments");
      const team = cleanTeamValues(input.team, c.timingSettings.columns);
      if (team) item.team = team;
      c.timing.push(item);
      c.timing.sort(byDayTime);
    });
    return item;
  }

  async updateTimingItem(coupleId: string, itemId: string, input: TimingInput): Promise<void> {
    const clean = cleanTiming(input);
    await this.mutate(coupleId, (c) => {
      const index = c.timing.findIndex((t) => t.id === itemId);
      if (index === -1) throw new Error("Timing moment not found");
      // Replaced, so a cleared duration, team-only tick or team value goes away.
      const team = cleanTeamValues(input.team, c.timingSettings.columns);
      c.timing[index] = { id: itemId, ...clean, ...(team ? { team } : {}) };
      c.timing.sort(byDayTime);
    });
  }

  async addTimingColumn(coupleId: string, name: string): Promise<void> {
    const clean = name.trim().slice(0, 40);
    if (!clean) throw new Error("Column name is required");
    await this.mutate(coupleId, (c) => {
      if (c.timingSettings.columns.length >= MAX_TIMING_COLUMNS) throw new Error("Too many timing columns");
      c.timingSettings.columns.push({ id: randomUUID(), name: clean });
    });
  }

  async renameTimingColumn(coupleId: string, columnId: string, name: string): Promise<void> {
    const clean = name.trim().slice(0, 40);
    if (!clean) throw new Error("Column name is required");
    await this.mutate(coupleId, (c) => {
      const column = c.timingSettings.columns.find((col) => col.id === columnId);
      if (!column) throw new Error("Timing column not found");
      column.name = clean;
    });
  }

  /** Removes a team column and its values from every moment. */
  async deleteTimingColumn(coupleId: string, columnId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.timingSettings.columns = c.timingSettings.columns.filter((col) => col.id !== columnId);
      for (const item of c.timing) {
        if (!item.team) continue;
        delete item.team[columnId];
        if (!Object.keys(item.team).length) delete item.team;
      }
    });
  }

  async setTimingHoursMinutesShown(coupleId: string, shown: boolean): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.timingSettings.showHoursMinutes = shown;
    });
  }

  async deleteTimingItem(coupleId: string, itemId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.timing = c.timing.filter((t) => t.id !== itemId);
    });
  }

  async addVendorTimingItem(coupleId: string, input: VendorTimingInput): Promise<VendorTimingItem> {
    const item: VendorTimingItem = { id: randomUUID(), ...cleanVendorTiming(input) };
    await this.mutate(coupleId, (c) => {
      if (c.vendorTiming.length >= MAX_TIMING) throw new Error("Too many vendor timing lines");
      c.vendorTiming.push(item);
      c.vendorTiming.sort(byDayTime);
    });
    return item;
  }

  async updateVendorTimingItem(coupleId: string, itemId: string, input: VendorTimingInput): Promise<void> {
    const clean = cleanVendorTiming(input);
    await this.mutate(coupleId, (c) => {
      const item = c.vendorTiming.find((t) => t.id === itemId);
      if (!item) throw new Error("Vendor timing line not found");
      Object.assign(item, clean);
      c.vendorTiming.sort(byDayTime);
    });
  }

  async deleteVendorTimingItem(coupleId: string, itemId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.vendorTiming = c.vendorTiming.filter((t) => t.id !== itemId);
    });
  }

  /** Adds one or many guests (pasted lists); blank names are skipped. */
  async addGuests(coupleId: string, inputs: NewGuestInput[]): Promise<Guest[]> {
    const added = newGuests(inputs);
    await this.mutate(coupleId, (c) => {
      if (c.guests.length + added.length > MAX_GUESTS) throw new Error(`A list holds up to ${MAX_GUESTS} guests`);
      c.guests.push(...added);
    });
    return added;
  }

  /** Replaces the whole list (an imported Excel); same cleaning and limit as addGuests. */
  async replaceGuests(coupleId: string, inputs: NewGuestInput[]): Promise<Guest[]> {
    const guests = newGuests(inputs);
    if (guests.length > MAX_GUESTS) throw new Error(`A list holds up to ${MAX_GUESTS} guests`);
    await this.mutate(coupleId, (c) => {
      c.guests = guests;
    });
    return guests;
  }

  async updateGuest(coupleId: string, guestId: string, input: GuestInput): Promise<void> {
    const clean = cleanGuest(input);
    if (!clean.name) throw new Error("Name is required");
    await this.mutate(coupleId, (c) => {
      const index = c.guests.findIndex((g) => g.id === guestId);
      if (index === -1) throw new Error("Guest not found");
      // Replaced rather than merged, so cleared optional fields go away; the fields the row form does not carry
      // (travels without an answer, the team's attendance tick) keep their stored value.
      const { travels, arrived } = c.guests[index];
      c.guests[index] = {
        id: guestId,
        ...clean,
        ...(clean.travels === undefined && travels !== undefined ? { travels } : {}),
        ...(arrived ? { arrived } : {}),
      };
    });
  }

  /** The team's attendance tick on the day; unticking removes the field. */
  async setGuestArrived(coupleId: string, guestId: string, arrived: boolean): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const guest = c.guests.find((g) => g.id === guestId);
      if (!guest) throw new Error("Guest not found");
      if (arrived) guest.arrived = true;
      else delete guest.arrived;
    });
  }

  async deleteGuest(coupleId: string, guestId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.guests = c.guests.filter((g) => g.id !== guestId);
    });
  }

  /** The secret for the invitation form's webhook URL, created on first use. */
  async rsvpToken(coupleId: string): Promise<string> {
    let token = "";
    await this.mutate(coupleId, (c) => {
      c.rsvpToken ??= randomBytes(24).toString("hex");
      token = c.rsvpToken;
    });
    return token;
  }

  /** The current webhook secret, or null before the team created one (read-only). */
  async currentRsvpToken(coupleId: string): Promise<string | null> {
    return (await this.repo.findById(coupleId))?.rsvpToken ?? null;
  }

  /** Whether the webhook URL's secret is this couple's current one (false for unknown couples). */
  async isRsvpToken(coupleId: string, token: string): Promise<boolean> {
    const stored = (await this.repo.findById(coupleId))?.rsvpToken;
    return !!stored && sameSecret(token, stored);
  }

  /** A new secret: the old webhook URL stops working. */
  async rotateRsvpToken(coupleId: string): Promise<string> {
    const token = randomBytes(24).toString("hex");
    await this.mutate(coupleId, (c) => {
      c.rsvpToken = token;
    });
    return token;
  }

  /**
   * Logs an answer from the invitation web and applies it to the guest it names, when exactly one matches.
   * An answer that names nobody on the list adds that person as a new guest ("created"), so a repeated answer then
   * matches them instead of adding them twice. Answers that name several guests, or arrive with the list full,
   * wait in the log for the team or the couple to assign ("unmatched").
   */
  async receiveRsvp(coupleId: string, token: string, answer: RsvpAnswer): Promise<"matched" | "created" | "unmatched"> {
    let result: "matched" | "created" | "unmatched" = "unmatched";
    await this.mutate(coupleId, (c) => {
      if (!c.rsvpToken || !sameSecret(token, c.rsvpToken)) throw new Error("Invalid RSVP token");
      let guest = matchGuest(c.guests, answer.name);
      if (guest) {
        applyRsvp(guest, answer);
        result = "matched";
      }
      else if (!c.guests.some((g) => matchGuest([g], answer.name)) && c.guests.length < MAX_GUESTS) {
        const [created] = newGuests([splitFullName(answer.name)]);
        if (created) {
          applyRsvp(created, answer);
          c.guests.push(created);
          guest = created;
          result = "created";
        }
      }
      c.rsvpInbox.push({ id: randomUUID(), receivedAt: new Date().toISOString(), ...answer, guestId: guest?.id ?? null });
      if (c.rsvpInbox.length > MAX_RSVP_INBOX) c.rsvpInbox.splice(0, c.rsvpInbox.length - MAX_RSVP_INBOX);
    });
    return result;
  }

  /** Applies a logged answer to the guest the team or the couple picked. */
  async assignRsvp(coupleId: string, entryId: string, guestId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      const entry = c.rsvpInbox.find((e) => e.id === entryId);
      if (!entry) throw new Error("Answer not found");
      const guest = c.guests.find((g) => g.id === guestId);
      if (!guest) throw new Error("Guest not found");
      applyRsvp(guest, entry);
      entry.guestId = guest.id;
    });
  }

  async dismissRsvp(coupleId: string, entryId: string): Promise<void> {
    await this.mutate(coupleId, (c) => {
      c.rsvpInbox = c.rsvpInbox.filter((e) => e.id !== entryId);
    });
  }

  /** Changes whenever the access code changes; sessions are bound to it so regenerating a code logs old devices out. */
  async credentialFingerprint(coupleId: string): Promise<string | null> {
    return (await this.repo.findById(coupleId))?.accessCodeHash ?? null;
  }

  /** Serializes writes so concurrent read-modify-write cycles never overwrite each other. */
  private writes: Promise<unknown> = Promise.resolve();

  private serialize<T>(work: () => Promise<T>): Promise<T> {
    const run = this.writes.then(work, work);
    this.writes = run.catch(() => undefined);
    return run;
  }

  private mutate(coupleId: string, change: (couple: LoadedCouple) => void): Promise<void> {
    return this.serialize(async () => {
      const couple = await this.repo.findById(coupleId);
      if (!couple) throw new Error("Couple not found");
      change(withPlannerDefaults(couple));
      await this.repo.save(couple);
    });
  }

  private async uniqueSlug(names: string): Promise<string> {
    const base = slugify(names) || "pareja";
    let slug = base;
    for (let n = 2; await this.repo.findBySlug(slug); n++) slug = `${base}-${n}`;
    return slug;
  }

  /** Easy code for the couple; when taken (by another couple or the current code) appends 2, 3… */
  private async uniqueAccessCode(names: Pick<Couple, "partnerA" | "partnerB" | "weddingDate">): Promise<string> {
    const base = accessCodeFor(names.partnerA, names.partnerB, names.weddingDate);
    let code = base;
    for (let n = 2; await this.repo.findByAccessCodeHash(hashAccessCode(code)); n++) code = `${base}${n}`;
    return code;
  }
}
