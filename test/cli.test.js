import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { getBrowserConfiguration, getOutputFile } from "../dist/core.js";
import { AnalysisConfiguration } from "../dist/types/analysis-configuration/analysis-configuration.js";
import { CliConfiguration } from "../dist/types/cli/cli-configuration.js";
import yaml from "yaml";
import { run } from "./helpers.js";

const root = path.resolve(import.meta.dirname, "..");

test("--version matches package.json", async (t) => {
  const { version } = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf-8")
  );
  const { stdout } = await run(t, { args: ["--version"] });
  assert.equal(stdout.trim(), version);
});

test("-h shows the help", async (t) => {
  const { code, stdout } = await run(t, { args: ["-h"] });
  assert.equal(code, 0);
  assert.match(stdout, /^Usage: lighthouse-plus/);
});

test("the headless flags are accepted", async (t) => {
  for (const args of [["--no-headless"], ["--headless", "false"], ["--headless"]]) {
    // Without a configuration file, it stops right after reading the flags.
    const { stderr } = await run(t, { args });
    assert.match(stderr, /Invalid configuration file '.\/lighthouse.yaml'/);
  }
  const { stderr } = await run(t, { args: ["--headless", "maybe"] });
  assert.match(stderr, /Expected 'true' or 'false'/);
  assert.equal(
    getBrowserConfiguration(CliConfiguration.parse({ headless: false })).headless,
    false
  );
});

for (const [name, config, message] of [
  [
    "a misspelled property",
    "analysis: {a: {at: 'http://x', teardown: []}}",
    /Unrecognized key: "teardown"/,
  ],
  ["an empty analysis list", "analysis: {}", /At least one analysis/],
  [
    "a name leaving the output directory",
    "analysis: {../../a: {at: 'http://x'}}",
    /outside of the output directory/,
  ],
]) {
  test(`${name} is rejected without a stack trace`, async (t) => {
    const { code, stderr } = await run(t, { config });
    assert.equal(code, 1);
    assert.match(stderr, message);
    assert.doesNotMatch(stderr, /^\s+at .*:\d+:\d+/m);
  });
}

test("a name can hold a sub-directory", () => {
  assert.equal(getOutputFile("out", "a/b"), path.join("out", "a", "b.html"));
});

test("the README example is a valid configuration", () => {
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf-8");
  const [, example] = readme.match(/```yaml\n(.*?)```/s);
  AnalysisConfiguration.parse(yaml.parse(example, { schema: "failsafe" }));
});

test("the published package holds the executable", () => {
  const [{ files }] = JSON.parse(
    execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
      cwd: root,
      encoding: "utf-8",
      shell: process.platform === "win32",
    })
  );
  assert.ok(files.some((file) => file.path === "dist/bin/index.js"));
});
