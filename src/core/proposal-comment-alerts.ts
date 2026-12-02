/**
 * The couple's questions on proposals reach the team's bell, like brief mentions: each comment the couple
 * writes is new for every team member until that member opens the mentions page.
 */

import type { CoupleView, ProposalComment } from "./couple";
import { coupleNames } from "./couple";

/** Older comments never count as new, so turning this on does not flood the bell with past questions. */
const NEW_FOR_DAYS = 30;

export interface CoupleComment {
  coupleId: string;
  coupleName: string;
  proposalId: string;
  proposalTitle: string;
  comment: ProposalComment;
  seen: boolean;
}

/** The couple's proposal comments, newest first, with whether `member` already saw each one. */
export function coupleCommentsFor(couples: CoupleView[], member: string, now = new Date()): CoupleComment[] {
  const cutoff = new Date(now.getTime() - NEW_FOR_DAYS * 24 * 60 * 60 * 1000).toISOString();
  return couples
    .flatMap((couple) =>
      couple.proposals.flatMap((proposal) =>
        (proposal.comments ?? [])
          .filter((comment) => comment.author === "couple")
          .map((comment) => ({
            coupleId: couple.id,
            coupleName: coupleNames(couple),
            proposalId: proposal.id,
            proposalTitle: proposal.title,
            comment,
            seen: comment.at < cutoff || (comment.seenBy ?? []).includes(member),
          })),
      ),
    )
    .sort((a, b) => b.comment.at.localeCompare(a.comment.at));
}
