import { describe, expect, it } from "vitest";
import type { Guest } from "./couple";
import { filterGuests, hasRestriction } from "./guests";

const guest = (over: Partial<Guest>): Guest => ({ id: "x", name: "N", group: "", status: "pending", table: "", restriction: "", ...over });

describe("guests, phase 11", () => {
  it("filters by Lista A or Lista B next to the RSVP filters (S10)", () => {
    const guests = [guest({ id: "a" }), guest({ id: "b", list: "B" }), guest({ id: "c", status: "confirmed" })];
    expect(filterGuests(guests, { list: "A" }).map((g) => g.id)).toEqual(["a", "c"]);
    expect(filterGuests(guests, { list: "B" }).map((g) => g.id)).toEqual(["b"]);
    expect(filterGuests(guests, { list: "all" }).map((g) => g.id)).toEqual(["a", "b", "c"]);
    expect(filterGuests(guests, { list: "A", status: "confirmed" }).map((g) => g.id)).toEqual(["c"]);
  });

  it("shows the menu next to the name in the tables download unless it means no restriction (S9)", () => {
    expect(hasRestriction("Celíaco")).toBe(true);
    expect(hasRestriction("Vegano ")).toBe(true);
    for (const none of ["", "  ", "Sin restricciones", "sin restricción", "Ninguna", "no", "-", "Normal"]) expect(hasRestriction(none)).toBe(false);
  });
});
