import { describe, expect, it } from "vitest";
import { catalogBlock, newBriefBlock, withCatalogFields } from "./brief-catalog";

describe("Cálculo de vinos under Vinos y champagne (phase 11 S3)", () => {
  it("new catering blocks have it right after Vinos y champagne", () => {
    const labels = newBriefBlock(catalogBlock("catering")!).fields.map((f) => f.label);
    expect(labels[labels.indexOf("Vinos y champagne") + 1]).toBe("Cálculo de vinos");
  });

  it("existing catering blocks get it in that place too, keeping what they had", () => {
    const block = newBriefBlock(catalogBlock("catering")!);
    block.fields = block.fields.filter((f) => f.label !== "Cálculo de vinos");
    block.fields.find((f) => f.label === "Vinos y champagne")!.detail = "Malbec y espumante";
    const labels = withCatalogFields(block).fields.map((f) => f.label);
    expect(labels[labels.indexOf("Vinos y champagne") + 1]).toBe("Cálculo de vinos");
    expect(labels.filter((l) => l === "Cálculo de vinos")).toHaveLength(1);
    expect(block.fields.find((f) => f.label === "Vinos y champagne")!.detail).toBe("Malbec y espumante");
  });
});
