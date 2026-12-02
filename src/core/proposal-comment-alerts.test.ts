import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { coupleCommentsFor } from "./proposal-comment-alerts";
import { PortalService } from "./portal-service";
import { JsonCoupleRepository } from "@/infra/json-couple-repository";

describe("the team hears about the couple's proposal comments (phase 11 S19, S20)", () => {
  let dir: string;
  let service: PortalService;
  let coupleId: string;
  let proposalId: string;
  const canela = "canela@weddinas.com";
  const nati = "natasha@weddinas.com";

  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "weddinas-pcomments-"));
    service = new PortalService(new JsonCoupleRepository(path.join(dir, "db.json")));
    coupleId = (await service.createCouple({ partnerA: "Delfi", partnerB: "Juancho", weddingDate: "2027-03-20T19:00" })).couple.id;
    const proposal = await service.addProposal(coupleId, { title: "DJ", description: "", link: "", amount: "" });
    proposalId = proposal.id;
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("a couple comment is new for every team member, named with the couple's names, until each one sees it", async () => {
    await service.addProposalComment(coupleId, proposalId, "couple", "¿Incluye luces?");
    await service.addProposalComment(coupleId, proposalId, "team", "Sí, incluye.");
    const [comment, ...rest] = coupleCommentsFor(await service.listCouples(), canela);
    expect(rest).toEqual([]);
    expect(comment).toMatchObject({ coupleId, coupleName: "Delfi y Juancho", proposalId, proposalTitle: "DJ", seen: false });
    expect(comment.comment.text).toBe("¿Incluye luces?");

    await service.markProposalCommentsSeen(canela);
    expect(coupleCommentsFor(await service.listCouples(), canela)[0].seen).toBe(true);
    expect(coupleCommentsFor(await service.listCouples(), nati)[0].seen).toBe(false);
  });

  it("comments older than 30 days do not show up as new", async () => {
    await service.addProposalComment(coupleId, proposalId, "couple", "Vieja");
    const later = new Date(Date.now() + 31 * 24 * 60 * 60 * 1000);
    expect(coupleCommentsFor(await service.listCouples(), canela, later)[0].seen).toBe(true);
  });
});
