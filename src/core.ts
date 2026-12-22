import path from "node:path";
import puppeteer, { type LaunchOptions, type Page } from "puppeteer-core";
import { formatError } from "./errors.js";
import {
  executeAnalysisPathway,
  executeLifecyclePathway,
} from "./lighthouse.js";
import { parseConfiguration } from "./parse-configuration.js";
import { AnalysisConfiguration } from "./types/analysis-configuration/analysis-configuration.js";
import { CliConfiguration } from "./types/cli/cli-configuration.js";

export function getBrowserConfiguration(
  cliConfiguration: CliConfiguration
): LaunchOptions {
  const options: LaunchOptions = cliConfiguration.chromiumBin
    ? { executablePath: cliConfiguration.chromiumBin }
    : { channel: "chrome" };
  options.headless = cliConfiguration.headless;
  if (cliConfiguration.headless) {
    options.args = ["--no-sandbox"];
  }
  return options;
}

/**
 * Get the report path of an analysis. A name containing `/` ends up in a
 * sub-directory.
 *
 * @throws {Error} if the report would be written outside of the output directory.
 */
export function getOutputFile(output: string, name: string): string {
  const outputFile = path.join(output, name + ".html");
  const relative = path.relative(output, outputFile);
  if (relative.split(path.sep)[0] === ".." || path.isAbsolute(relative)) {
    throw new Error(
      `Analysis name '${name}' points outside of the output directory.`
    );
  }
  return outputFile;
}

/**
 * Run every analysis of the configuration. A failing analysis is reported and
 * doesn't prevent the next ones from running.
 *
 * @returns whether everything succeeded.
 */
export async function runAnalysis(
  cliConfiguration: CliConfiguration
): Promise<boolean> {
  const configuration = parseConfiguration(cliConfiguration.configFile);
  const analyses = Object.entries(configuration.analysis).map(
    ([name, pathway]) => ({
      name,
      pathway,
      outputFile: getOutputFile(cliConfiguration.output, name),
    })
  );

  const browser = await puppeteer.launch(
    getBrowserConfiguration(cliConfiguration)
  );
  try {
    const page = await browser.newPage();
    let succeeded = true;

    /** Run a step, reporting its failure instead of throwing it. */
    const attempt = async (
      name: string,
      step: () => Promise<void>
    ): Promise<boolean> => {
      try {
        await step();
        return true;
      } catch (error) {
        console.error(`✗ ${name}: ${formatError(error)}`);
        succeeded = false;
        return false;
      }
    };
    const runHook = (
      name: "before_all" | "before_each" | "after_each" | "after_all",
      label: string = name
    ): Promise<boolean> =>
      attempt(label, () => executeHook(page, configuration, name));

    if (await runHook("before_all")) {
      for (const { name, pathway, outputFile } of analyses) {
        if (await runHook("before_each", `${name} (before_each)`)) {
          await attempt(name, async () => {
            const scores = await executeAnalysisPathway(page, {
              outputFile,
              pathway,
              checkFor: configuration.check_for,
            });
            console.log(`✓ ${name}: ${scores} -> ${outputFile}`);
          });
        }
        await runHook("after_each", `${name} (after_each)`);
      }
    }
    await runHook("after_all");

    return succeeded;
  } finally {
    await browser.close();
  }
}

async function executeHook(
  page: Page,
  configuration: AnalysisConfiguration,
  name: "before_all" | "before_each" | "after_each" | "after_all"
): Promise<void> {
  const pathway = configuration[name];
  if (pathway) {
    await executeLifecyclePathway(page, pathway);
  }
}
