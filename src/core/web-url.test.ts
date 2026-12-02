import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PortalService } from "./portal-service";
import { JsonCoupleRepository } from "@/infra/json-couple-repository";

describe("the web's link next to «Web» in Estética (phase 11 S5)", () => {
  let dir: string;
  let service: PortalService;
  let coupleId: string;
  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "weddinas-weburl-"));
    service = new PortalService(new JsonCoupleRepository(path.join(dir, "db.json")));
    coupleId = (await service.createCouple({ partnerA: "Ana", partnerB: "Juan", weddingDate: "2027-03-20T19:00" })).couple.id;
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const web = async () => (await service.getCouple(coupleId))!.aesthetic.web;

  it("keeps the link, only http(s), and saving the web choices does not lose it", async () => {
    await service.setWebUrl(coupleId, " https://invitaciones.weddinas.com/anayjuan/ ");
    expect((await web())?.url).toBe("https://invitaciones.weddinas.com/anayjuan/");
    await service.saveAestheticWeb(coupleId, { option: 2, choices: {} });
    expect(await web()).toMatchObject({ option: 2, url: "https://invitaciones.weddinas.com/anayjuan/" });
    await service.setWebUrl(coupleId, "javascript:alert(1)");
    expect((await web())?.url).toBeUndefined();
  });

  it("an empty link clears it", async () => {
    await service.setWebUrl(coupleId, "https://x.com");
    await service.setWebUrl(coupleId, "");
    expect((await web())?.url).toBeUndefined();
  });
});
