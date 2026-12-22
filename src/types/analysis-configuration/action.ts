import z from "zod";

/**
 * Action validator
 */
export const Action = z.strictObject({
  on: z.string(),
  do: z.literal(["click", "type"]),
  value: z.string().default(""),
});

/**
 * Action that needs to be executed on the page
 */
export type Action = z.infer<typeof Action>;
