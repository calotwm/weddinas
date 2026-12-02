import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isFullyPaid, orderByStage, owesFreight, summarizeItem } from "./budget";
import type { BudgetItem, Payment } from "./couple";
import { PortalService } from "./portal-service";
import { JsonCoupleRepository } from "@/infra/json-couple-repository";

const pay = (over: Partial<Payment> = {}): Payment => ({ id: "p", date: "2026-06-10", amount: 1000, currency: "ARS", arsPerUsd: null, kind: "sena", note: "", ...over });

const item = (over: Partial<BudgetItem>): BudgetItem => ({
  id: "i",
  category: "catering",
  vendor: "Vendor",
  concept: "",
  amount: 1000,
  currency: "ARS",
  adjustment: "frozen",
  baseMonth: "2026-06",
  note: "",
  payments: [],
  ...over,
});

describe("presupuesto, phase 11", () => {
  it("viáticos charged apart count as paid once a Viáticos or Fletes payment is registered, without a checkbox (S16)", () => {
    const owing = item({ freight: "no", payments: [pay({ amount: 1000, kind: "saldo" })] });
    expect(owesFreight(owing)).toBe(true);
    expect(isFullyPaid(owing, null)).toBe(false);
    for (const kind of ["viaticos", "fletes"] as const) {
      const paid = { ...owing, payments: [...owing.payments, pay({ id: "v", amount: 300, kind })] };
      expect(owesFreight(paid)).toBe(false);
      expect(isFullyPaid(paid, null)).toBe(true);
    }
    // A viáticos payment planned for later does not pay them yet.
    expect(owesFreight({ ...owing, payments: [...owing.payments, pay({ id: "v", amount: 300, kind: "viaticos", planned: true })] })).toBe(true);
    // Items marked paid with the old checkbox stay paid.
    expect(owesFreight({ ...owing, freightPaid: true })).toBe(false);
  });

  it("a payment for later of Adicional, Viáticos or Fletes adds to the total and stays to pay (S17)", () => {
    for (const kind of ["adicional", "viaticos", "fletes"] as const) {
      expect(summarizeItem(item({ payments: [pay({ amount: 400, kind, planned: true, date: "2026-12-20" })] }), null)).toMatchObject({ paid: 0, pending: 1400, total: 1400 });
    }
  });

  it("lists the rubros in the brief's order with Ceremonia at the bottom, inside each stage (S18)", () => {
    const items = [
      item({ id: "cer", category: "ceremonia-proveedor" }),
      item({ id: "dj", category: "dj" }),
      item({ id: "custom", category: "custom-abc" }),
      item({ id: "espacio", category: "espacio" }),
      item({ id: "foto", category: "foto", payments: [pay({ amount: 1000 })] }),
      item({ id: "est", category: "catering", vendor: "" }),
    ];
    expect(orderByStage(items, null).map((i) => i.id)).toEqual(["est", "espacio", "dj", "custom", "cer", "foto"]);
  });

  describe("service", () => {
    let dir: string;
    let service: PortalService;
    let coupleId: string;
    beforeEach(async () => {
      dir = mkdtempSync(path.join(tmpdir(), "weddinas-budget11-"));
      service = new PortalService(new JsonCoupleRepository(path.join(dir, "db.json")));
      coupleId = (await service.createCouple({ partnerA: "Ana", partnerB: "Juan", weddingDate: "2027-03-20T19:00" })).couple.id;
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    it("editing an item without the old checkbox keeps viáticos it already had as paid (S16)", async () => {
      const base = { category: "catering", vendor: "Sabores", concept: "", amount: 1000, currency: "ARS" as const, adjustment: "frozen" as const, baseMonth: "2026-06", note: "", freight: "no" as const };
      const created = await service.addBudgetItem(coupleId, { ...base, freightPaid: true });
      await service.updateBudgetItem(coupleId, created.id, { ...base, amount: 1200 });
      expect((await service.getCouple(coupleId))!.budget.items[0]).toMatchObject({ amount: 1200, freightPaid: true });
    });
  });
});
