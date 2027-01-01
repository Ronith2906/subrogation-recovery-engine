import type { Decision } from "@/lib/types";

export const decisionInk: Record<Decision, string> = {
  release: "text-release",
  hold: "text-hold",
  close: "text-close",
};

export const decisionRail: Record<Decision, string> = {
  release: "bg-release",
  hold: "bg-hold",
  close: "bg-close/60",
};

/** What the decision means for the examiner, in a few words. */
export const decisionMeaning: Record<Decision, string> = {
  release: "Ready to demand",
  hold: "Held for one fact",
  close: "Left closed",
};
