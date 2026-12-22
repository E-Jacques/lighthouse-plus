import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { readReport, run, startSite } from "./helpers.js";

// These tests need Chrome: either installed, or referenced by CHROME_BIN.
describe("analysis", { concurrency: 2 }, () => {
  test("logs in, runs the setup and audits the resulting page", async (t) => {
    const site = await startSite(t);
    const { code, output, cwd } = await run(t, {
      // `0123` is left unquoted on purpose: it must be typed as written.
      config: `
check_for: [performance, accessibility, seo]
before_all:
  at: ${site.url}/login
  act:
    - {on: "#username", do: type, value: user123}
    - {on: "#password", do: type, value: 0123}
    - {on: "#submit", do: click}
analysis:
  dashboard-page:
    at: ${site.url}/dashboard
    setup:
      - {on: "#active-all", do: click}
  without-setup:
    at: ${site.url}/dashboard
`,
    });
    assert.equal(code, 0, output);
    assert.match(output, /✓ dashboard-page: performance \d+, accessibility \d+, seo \d+/);

    const [load, afterSetup] = readReport(
      path.join(cwd, "lighthouse/dashboard-page.html")
    );
    assert.equal(load.finalDisplayedUrl, `${site.url}/dashboard`);
    assert.equal(typeof load.categories.performance.score, "number");
    assert.equal(afterSetup.finalDisplayedUrl, `${site.url}/dashboard`);
    assert.equal(afterSetup.audits["image-alt"].score, 0);

    const [plain] = readReport(path.join(cwd, "lighthouse/without-setup.html"));
    assert.equal(plain.finalDisplayedUrl, `${site.url}/dashboard`);
    assert.equal(plain.audits["image-alt"].score, null);
  });

  test("a failing page fails the run but not the other pages", async (t) => {
    const site = await startSite(t);
    const { code, output, cwd } = await run(t, {
      args: ["-o", "new/reports"],
      config: `
check_for: [seo]
analysis:
  missing: {at: "${site.url}/missing"}
  unreachable: {at: "http://127.0.0.1:1/"}
  nested/ok: {at: "${site.url}/ok"}
`,
    });
    assert.equal(code, 1, output);
    assert.match(output, /✗ missing: .* answered with status 404/);
    assert.match(output, /✗ unreachable: /);
    assert.match(output, /✓ nested\/ok: seo \d+/);
    assert.deepEqual(fs.readdirSync(path.join(cwd, "new/reports")), ["nested"]);
    const [report] = readReport(path.join(cwd, "new/reports/nested/ok.html"));
    assert.deepEqual(Object.keys(report.categories), ["seo"]);
  });

  test("runs the hooks and checks everything by default", async (t) => {
    const site = await startSite(t);
    const hook = (value) =>
      `{at: "${site.url}/ok", act: [{on: "#field", do: type, value: ${value}}, {on: "#send", do: click}]}`;
    const { code, output, cwd } = await run(t, {
      config: `
before_all: ${hook("before_all")}
before_each: ${hook("before_each")}
after_each: ${hook("after_each")}
after_all: ${hook("''")}
analysis:
  one: {at: "${site.url}/ok", tearsdown: [{on: "#done", do: click}]}
  two: {at: "${site.url}/ok"}
`,
    });
    assert.equal(code, 0, output);
    assert.deepEqual(
      site.requests
        .filter((request) => /sent|done/.test(request))
        .map((request) => request.replace(/^GET \/(sent\?)?/, "")),
      ["before_all", "before_each", "done", "after_each", "before_each", "after_each", ""]
    );
    const [report] = readReport(path.join(cwd, "lighthouse/one.html"));
    for (const id of ["performance", "accessibility", "seo", "best-practices"]) {
      assert.ok(report.categories[id], id);
    }
  });

  test("--chromium-bin is used over CHROME_BIN", async (t) => {
    const { code, stderr } = await run(t, {
      args: ["-c", "/does/not/exist"],
      config: `analysis: {a: {at: "http://127.0.0.1:1/"}}`,
    });
    assert.equal(code, 1);
    assert.match(stderr, /\/does\/not\/exist/);
  });
});
