import z from "zod";

export const CliConfiguration = z.object({
  headless: z.boolean().default(true),
  output: z.string().default("lighthouse"),
  configFile: z.string().default("./lighthouse.yaml"),
  chromiumBin: z
    .string()
    .optional()
    .transform((bin) => bin || process.env["CHROME_BIN"] || undefined),
});

export type CliConfiguration = z.infer<typeof CliConfiguration>;
