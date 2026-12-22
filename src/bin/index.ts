#!/usr/bin/env node

import { InvalidArgumentError, program } from "commander";
import { createRequire } from "node:module";
import { runAnalysis } from "../core.js";
import { formatError } from "../errors.js";
import { CliConfiguration } from "../types/cli/cli-configuration.js";

const { version } = createRequire(import.meta.url)("../../package.json") as {
  version: string;
};

function parseBoolean(value: string): boolean {
  if (value !== "true" && value !== "false") {
    throw new InvalidArgumentError("Expected 'true' or 'false'.");
  }
  return value === "true";
}

program
  .name("lighthouse-plus")
  .description(
    "Make performance and accessibility analysis simple to run, even in environments with access constraints like login pages."
  )
  .version(version)
  .option(
    "--headless [boolean]",
    "Start the browser without a visible window (default: true).",
    parseBoolean
  )
  .option("--no-headless", "Start the browser with a visible window.")
  .option("-o, --output <string>", "The target output directory.")
  .option(
    "-c, --chromium-bin <string>",
    "The chrome executable to use. Defaults to CHROME_BIN, then to the installed Chrome."
  )
  .option("-f, --config-file <string>", "The path to the configuration file.")
  .action(async (options: unknown): Promise<void> => {
    const succeeded = await runAnalysis(CliConfiguration.parse(options));
    if (!succeeded) {
      process.exitCode = 1;
    }
  });

try {
  await program.parseAsync(process.argv);
} catch (error) {
  console.error(`Error: ${formatError(error)}`);
  process.exitCode = 1;
}
