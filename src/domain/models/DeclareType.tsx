export const DECLARE_TYPES = ["general", "work", "learning", "evaluation"] as const;

export type DeclareType = (typeof DECLARE_TYPES)[number];

export const DECLARE_TYPE_LABELS: Record<DeclareType, string> = {
  general: "general",
  work: "work",
  learning: "learning",
  evaluation: "evaluation",
};
