import lighthouse, { startFlow, type Result } from "lighthouse";
import fs from "node:fs";
import path from "node:path";
import { TimeoutError, type Page } from "puppeteer-core";
import { formatError } from "./errors.js";
import { Action } from "./types/analysis-configuration/action.js";
import { LifecyclePathway } from "./types/analysis-configuration/lifecycle-pathway.js";
import type { LighthouseAnalysis } from "./types/core/lighthouse-analysis.js";

/** How long the network must be quiet for a click to be considered handled. */
const IDLE_TIME = 500;
/** Upper bound to that wait, for pages that never stop making requests. */
const MAX_SETTLE_TIME = 10_000;

/**
 * Process a pathway.
 *
 * @param pathway the pathway to execute.
 *
 * @throws {Error} if any action fails.
 */
export async function executeLifecyclePathway(
  page: Page,
  pathway: LifecyclePathway
): Promise<void> {
  if (pathway.at) {
    await page.goto(pathway.at);
  }

  for (const action of pathway.act) {
    await processAction(page, action);
  }
}

/**
 * Analyse a page and write its report.
 *
 * @returns a one-line summary of the scores.
 *
 * @throws {Error} if the page can't be loaded, or any action or audit fails.
 */
export async function executeAnalysisPathway(
  page: Page,
  { pathway, checkFor, outputFile }: LighthouseAnalysis
): Promise<string> {
  const response = await page.goto(pathway.at);
  if (response && response.status() >= 400) {
    throw new Error(`${pathway.at} answered with status ${response.status()}`);
  }

  const { results, report } =
    pathway.setup.length > 0
      ? await analyseAfterSetup(page, pathway.at, pathway.setup, checkFor)
      : await analyse(page, pathway.at, checkFor);

  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, report);

  for (const result of results) {
    for (const warning of result.runWarnings) {
      console.warn(`! ${pathway.at}: ${warning}`);
    }
    if (result.runtimeError) {
      throw new Error(result.runtimeError.message);
    }
  }

  for (const action of pathway.tearsdown) {
    await processAction(page, action);
  }

  return summarize(results);
}

interface AnalysisResult {
  results: Result[];
  report: string;
}

async function analyse(
  page: Page,
  url: string,
  checkFor: LighthouseAnalysis["checkFor"]
): Promise<AnalysisResult> {
  const result = await lighthouse(
    url,
    { onlyCategories: checkFor, output: "html" },
    // Must stay undefined: an empty object replaces the default configuration.
    undefined,
    page
  );
  if (!result) {
    throw new Error("Lighthouse didn't return any result.");
  }
  return { results: [result.lhr], report: [result.report].flat().join("\n") };
}

/**
 * A regular Lighthouse run reloads the page, which would undo the setup. So the
 * page is audited in place (snapshot) once the setup is done. As a snapshot can't
 * measure loading, performance also gets a regular run before the setup.
 */
async function analyseAfterSetup(
  page: Page,
  url: string,
  setup: Action[],
  checkFor: LighthouseAnalysis["checkFor"]
): Promise<AnalysisResult> {
  const flow = await startFlow(page);
  if (checkFor.includes("performance")) {
    await flow.navigate(url, {
      name: "Page load",
      onlyCategories: ["performance"],
    });
  }
  for (const action of setup) {
    await processAction(page, action);
  }
  await flow.snapshot({ name: "After setup", onlyCategories: checkFor });

  const { steps } = await flow.createFlowResult();
  return {
    results: steps.map((step) => step.lhr),
    report: await flow.generateReport(),
  };
}

function summarize(results: Result[]): string {
  const scores = new Map<string, string>();
  for (const { categories } of results) {
    for (const { id, score } of Object.values(categories)) {
      // Keep the page load performance over the partial one of a snapshot.
      if (!scores.has(id)) {
        scores.set(id, score === null ? "n/a" : `${Math.round(score * 100)}`);
      }
    }
  }
  return [...scores].map(([id, score]) => `${id} ${score}`).join(", ");
}

/**
 * Process an action on a given page.
 *
 * @param page the page on which to execute the action
 * @param action the action to execute
 *
 * @throws {Error} if the action can't be performed.
 */
export async function processAction(page: Page, action: Action): Promise<void> {
  const target = page.locator(action.on);
  try {
    switch (action.do) {
      case "click":
        await target.click();
        await settle(page);
        break;
      case "type":
        await target.fill(action.value);
        break;
    }
  } catch (error) {
    throw new Error(
      `Unable to ${action.do} on '${action.on}' at ${page.url()}: ${formatError(error)}`,
      { cause: error }
    );
  }
}

/**
 * Wait for the requests and navigation started by a click (e.g. a login form).
 */
async function settle(page: Page): Promise<void> {
  try {
    await page.waitForNetworkIdle({
      idleTime: IDLE_TIME,
      timeout: MAX_SETTLE_TIME,
    });
  } catch (error) {
    if (!(error instanceof TimeoutError)) {
      throw error;
    }
  }
}
