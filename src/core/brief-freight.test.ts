import { describe, expect, it } from "vitest";
import { briefFreightDetail } from "./budget";
import type { BudgetItem, Payment } from "./couple";

const pay = (over: Partial<Payment> = {}): Payment => ({ id: "p", date: "2026-06-10", amount: 1000, currency: "ARS", arsPerUsd: null, kind: "sena", note: "", ...over });
const item = (over: Partial<BudgetItem>): BudgetItem => ({
  id: "i", category: "catering", vendor: "Sabores", concept: "", amount: 1000, currency: "ARS", adjustment: "frozen", baseMonth: "2026-06", note: "", payments: [], ...over,
});
const fmt = (n: number, c: string) => `${c} ${n}`;

describe("fletes and viáticos from the budget show up in the brief (phase 11 S14)", () => {
  it("says whether they are included, and lists fletes and viáticos to pay, planned and paid", () => {
    const items = [
      item({
        freight: "no",
        charges: [{ id: "c", concept: "Traslado de vajilla", amount: 500, kind: "fletes" }],
        payments: [
          pay({ id: "v", kind: "viaticos", amount: 300, note: "Nafta", date: "2026-07-01" }),
          pay({ id: "f", kind: "fletes", amount: 200, note: "", date: "2026-12-20", planned: true }),
          pay({ id: "s", kind: "saldo", amount: 1000 }),
        ],
      }),
      item({ id: "other", category: "dj", freight: "yes", payments: [pay({ kind: "fletes", amount: 9 })] }),
    ];
    expect(briefFreightDetail(items, "catering", fmt)).toBe(
      ["No incluidos en el precio", "Flete por pagar: Traslado de vajilla ARS 500", "Viáticos pagados: Nafta ARS 300 (01/07/2026)", "Fletes a pagar el 20/12/2026: ARS 200"].join("\n"),
    );
  });

  it("included ones read so, and a rubro without budget data keeps the brief as it is", () => {
    expect(briefFreightDetail([item({ freight: "yes" })], "catering", fmt)).toBe("Incluidos en el precio");
    expect(briefFreightDetail([item({})], "catering", fmt)).toBeNull();
    expect(briefFreightDetail([], "catering", fmt)).toBeNull();
  });
});
