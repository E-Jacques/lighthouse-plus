import z from "zod";
import { AnalysisPathway } from "./analysis-pathway.js";
import { AnalysisType } from "./analysis-type.js";
import { LifecyclePathway } from "./lifecycle-pathway.js";

export const AnalysisConfiguration = z.strictObject({
  before_all: LifecyclePathway.optional(),
  before_each: LifecyclePathway.optional(),
  after_each: LifecyclePathway.optional(),
  after_all: LifecyclePathway.optional(),
  analysis: z
    .record(z.string(), AnalysisPathway)
    .refine((analysis) => Object.keys(analysis).length > 0, {
      error: "At least one analysis is required",
    }),
  check_for: z
    .array(AnalysisType)
    .default(["performance", "accessibility", "seo", "best-practices"]),
});

export type AnalysisConfiguration = z.infer<typeof AnalysisConfiguration>;
