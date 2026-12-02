import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defaultCeremonySeating, normalizeCeremonySeating, SEATING_MAX_COLUMNS, SEATING_MAX_ROWS, seatingCounts, seatingFromForm } from "./ceremony-seating";
import { PortalService } from "./portal-service";
import { JsonCoupleRepository } from "@/infra/json-couple-repository";

describe("Distribución de la ceremonia (phase 11 S2)", () => {
  it("starts like the agency's template: Novia and Novio, 10 rows of 4 chairs per side, 80 chairs", () => {
    const seating = defaultCeremonySeating();
    expect(seating).toMatchObject({ leftLabel: "Novia", rightLabel: "Novio", columns: 4 });
    expect(seating.rows).toHaveLength(10);
    expect(seatingCounts(seating)).toEqual({ named: 0, total: 80 });
  });

  it("counts chairs with a name and total chairs", () => {
    const seating = normalizeCeremonySeating({
      leftLabel: "Novia",
      rightLabel: "Novio",
      columns: 4,
      rows: [
        { left: ["Nacho y Beni", "Tatiana y Vito", "Sergio", "Gabriela"], right: ["Blanca", "", "  ", "Guadalupe"] },
        { left: [], right: [] },
      ],
    });
    expect(seatingCounts(seating)).toEqual({ named: 6, total: 16 });
  });

  it("adding a column gives every row one more chair per side; removing one drops the last chair", () => {
    const wider = normalizeCeremonySeating({ columns: 5, rows: [{ left: ["A", "B"], right: ["C"] }] });
    expect(wider.rows[0]).toEqual({ left: ["A", "B", "", "", ""], right: ["C", "", "", "", ""] });
    const narrower = normalizeCeremonySeating({ columns: 1, rows: [{ left: ["A", "B"], right: ["C", "D"] }] });
    expect(narrower.rows[0]).toEqual({ left: ["A"], right: ["C"] });
  });

  it("keeps names and side labels tidy and within limits", () => {
    const seating = normalizeCeremonySeating({
      leftLabel: "  Familia   de Ana ",
      rightLabel: 7,
      columns: 99,
      rows: Array.from({ length: 200 }, () => ({ left: ["  María   González ", 3], right: ["x".repeat(500)] })),
    });
    expect(seating.leftLabel).toBe("Familia de Ana");
    expect(seating.rightLabel).toBe("");
    expect(seating.columns).toBe(SEATING_MAX_COLUMNS);
    expect(seating.rows).toHaveLength(SEATING_MAX_ROWS);
    expect(seating.rows[0].left.slice(0, 2)).toEqual(["María González", ""]);
    expect(seating.rows[0].right[0]).toHaveLength(80);
  });

  it("never ends with no rows or no chairs", () => {
    expect(normalizeCeremonySeating({ columns: 0, rows: [] })).toMatchObject({ columns: 1, rows: [{ left: [""], right: [""] }] });
  });

  it("reads the editor's form field, and rejects a broken one", () => {
    const form = new FormData();
    form.set("seating", JSON.stringify({ leftLabel: "Novia", rightLabel: "Novio", columns: 2, rows: [{ left: ["Ana", ""], right: ["", "Juan"] }] }));
    expect(seatingFromForm(form)?.rows).toEqual([{ left: ["Ana", ""], right: ["", "Juan"] }]);
    form.set("seating", "{not json");
    expect(seatingFromForm(form)).toBeNull();
  });

  describe("service", () => {
    let dir: string;
    let service: PortalService;
    let coupleId: string;
    beforeEach(async () => {
      dir = mkdtempSync(path.join(tmpdir(), "weddinas-seating-"));
      service = new PortalService(new JsonCoupleRepository(path.join(dir, "db.json")));
      coupleId = (await service.createCouple({ partnerA: "Ana", partnerB: "Juan", weddingDate: "2027-03-20T19:00" })).couple.id;
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it("a couple without a plan gets the template, and the saved plan comes back as saved", async () => {
      expect((await service.getCouple(coupleId))!.ceremonySeating).toEqual(defaultCeremonySeating());
      const plan = normalizeCeremonySeating({ leftLabel: "Novia", rightLabel: "Novio", columns: 3, rows: [{ left: ["Roxana", "", ""], right: ["", "", "Sol"] }] });
      await service.saveCeremonySeating(coupleId, plan);
      expect((await service.getCouple(coupleId))!.ceremonySeating).toEqual(plan);
    });

    it("normalizes what it stores", async () => {
      await service.saveCeremonySeating(coupleId, { leftLabel: " Novia ", rightLabel: "Novio", columns: 2, rows: [{ left: ["  Ana  "], right: [] }] });
      expect((await service.getCouple(coupleId))!.ceremonySeating.rows).toEqual([{ left: ["Ana", ""], right: ["", ""] }]);
    });
  });
});
