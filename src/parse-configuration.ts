import fs from "node:fs";
import yaml from "yaml";
import { formatError } from "./errors.js";
import { AnalysisConfiguration } from "./types/analysis-configuration/analysis-configuration.js";

/**
 * Read and validate a configuration file.
 *
 * @throws {Error} if the file can't be read or isn't a valid configuration.
 */
export function parseConfiguration(filepath: string): AnalysisConfiguration {
  try {
    const content = fs.readFileSync(filepath, { encoding: "utf-8" });
    // Every scalar of the configuration is a string. The failsafe schema keeps
    // them as written, so that an unquoted `value: 0123` isn't turned into 123.
    return AnalysisConfiguration.parse(
      yaml.parse(content, { schema: "failsafe" })
    );
  } catch (error) {
    throw new Error(
      `Invalid configuration file '${filepath}':\n${formatError(error)}`,
      { cause: error }
    );
  }
}
