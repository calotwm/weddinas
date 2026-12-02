/**
 * WhatsApp click-to-chat: the team taps a button and WhatsApp opens with the message already written.
 * No API, no cost; sending stays a human tap.
 */

import { checklistSections, publishedTasks, type ChecklistTask } from "./couple";

/** Buenos Aires has no daylight saving time. */
const BUENOS_AIRES_OFFSET = "-03:00";
const BUENOS_AIRES_OFFSET_MS = 3 * 60 * 60 * 1000;
/** Days after presenting a proposal and local hour of the reminder the agency asked for. */
export const REMINDER_DAYS = 2;
export const REMINDER_HOUR = "19:00";

/**
 * Digits in international format for wa.me. Argentine local numbers ("11 2233 4455", "011…", "+54 11…")
 * get the "549" mobile prefix. Empty input clears the number.
 */
export function normalizeWhatsapp(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = `549${digits}`;
  else if (digits.length === 12 && digits.startsWith("54")) digits = `549${digits.slice(2)}`;
  if (digits.length < 8 || digits.length > 15) throw new Error("Invalid WhatsApp number");
  return digits;
}

/** Without a number WhatsApp asks which chat to send it to. */
export const whatsappLink = (phone: string | undefined, text: string) =>
  `https://wa.me/${phone ?? ""}?text=${encodeURIComponent(text)}`;

/** The agency's text; the proposal's description goes as one bullet per line, and is left out when empty. */
export function proposalMessage(names: string, title: string, description: string, link: string): string {
  const lines = description
    .split("\n")
    .map((line) => line.replace(/^\s*[-*•]\s*/, "").trim())
    .filter(Boolean);
  return [
    `Hola ${names}! Cómo están?`,
    `Queriamos avisarles que ya están subidas las propuestas de "${title}" en el portal. La pueden ver acá: ${link}`,
    ...(lines.length ? ["Descripción:", ...lines.map((line) => `* ${line}`)] : []),
    "Cualquier cosa nos avisan!",
  ].join("\n");
}

export const reminderMessage = (names: string, title: string, link: string) =>
  `¡Hola ${names}! Les recordamos que tienen para ver la propuesta "${title}". Cuando puedan, nos cuentan qué les pareció: ${link}`;

/** The month message's lists from the published tasks only: this month's open topics and past months' open ones. */
export function monthTopics(tasks: ChecklistTask[], month: string): { topics: string[]; overdue: string[] } {
  const sections = checklistSections(publishedTasks(tasks), month);
  return { topics: sections.thisMonth.filter((t) => !t.done).map((t) => t.title), overdue: sections.overdue.map((t) => t.title) };
}

/** `overdue`: open items of past months; `topics`: this month's open ones. An empty list keeps a bare "* " for the team to type in. */
export function monthTopicsMessage(partnerA: string, partnerB: string, topics: string[], overdue: string[], link: string): string {
  const bullets = (items: string[]) => (items.length ? items.map((t) => `* ${t}`) : ["* "]);
  return [
    `Hola ${partnerA} y ${partnerB}! Cómo están?`,
    "Les enviamos los temas de este mes:",
    "*Pendientes:*",
    ...bullets(overdue),
    "*Temas para ver:*",
    ...bullets(topics),
    "",
    `Lo pueden ver en el portal: ${link}`,
    "Cualquier otra cosa nos avisan!",
  ].join("\n");
}

/** True from 19:00 (Buenos Aires) of the second day after the proposal was presented. */
export function reminderDue(presentedAtIso: string, now: Date): boolean {
  const localDay = new Date(Date.parse(presentedAtIso) - BUENOS_AIRES_OFFSET_MS).toISOString().slice(0, 10);
  const reminderDay = new Date(Date.parse(`${localDay}T12:00:00Z`) + REMINDER_DAYS * 86_400_000).toISOString().slice(0, 10);
  return now.getTime() >= Date.parse(`${reminderDay}T${REMINDER_HOUR}:00${BUENOS_AIRES_OFFSET}`);
}
