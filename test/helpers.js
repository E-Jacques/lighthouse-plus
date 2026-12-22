import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const CLI = path.resolve(import.meta.dirname, "../dist/bin/index.js");

/** Run the real CLI in a temporary directory holding the given configuration. */
export async function run(t, { config, args = [], env = {} }) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "lighthouse-plus-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  if (config !== undefined) {
    fs.writeFileSync(path.join(cwd, "lighthouse.yaml"), config);
  }
  const result = await new Promise((resolve) => {
    execFile(
      process.execPath,
      [CLI, ...args],
      { cwd, env: { ...process.env, ...env }, timeout: 120_000 },
      (error, stdout, stderr) =>
        resolve({ code: error ? error.code : 0, stdout, stderr })
    );
  });
  return { ...result, cwd, output: result.stdout + result.stderr };
}

/** Read the Lighthouse results embedded in a report, one per step. */
export function readReport(file) {
  const html = fs.readFileSync(file, "utf-8");
  const [, kind, json] = html.match(
    /__LIGHTHOUSE_(FLOW_)?JSON__ = (.*?);\s*<\/script>/s
  );
  const parsed = JSON.parse(json);
  return kind ? parsed.steps.map((step) => step.lhr) : [parsed];
}

/** Start a small site with a login; `requests` lists what it received. */
export async function startSite(t) {
  const requests = [];
  const server = http.createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const loggedIn = (request.headers.cookie ?? "").includes("sid=ok");
    requests.push(
      `${request.method} ${request.url}${loggedIn ? " (logged in)" : ""}`
    );

    const send = (status, content, headers = {}) => {
      response.writeHead(status, { "content-type": "text/html", ...headers });
      response.end(
        `<!doctype html><html lang="en"><head><title>Test</title><meta name="viewport" content="width=device-width"></head><body><h1>Test</h1>${content}</body></html>`
      );
    };
    switch (`${request.method} ${request.url}`) {
      case "GET /login":
        return send(
          200,
          `<form method="post" action="/login"><input id="username" name="u"><input id="password" name="p"><button id="submit">Go</button></form>`
        );
      case "POST /login":
        // Slower than the idle time, as a real login could be.
        await new Promise((resolve) => setTimeout(resolve, 800));
        return body === "u=user123&p=0123"
          ? send(302, "", { location: "/dashboard", "set-cookie": "sid=ok; Path=/" })
          : send(401, "Wrong credentials");
      case "GET /dashboard":
        // The button reveals an image without alt, an accessibility issue that
        // only exists once the setup is done.
        return loggedIn
          ? send(
              200,
              `<button id="active-all" onclick="document.getElementById('list').innerHTML='<img src=/image.png width=50 height=50>'">Show</button><div id="list"></div>`
            )
          : send(302, "", { location: "/login" });
      case "GET /ok":
        return send(
          200,
          `<input id="field" aria-label="Field" value="initial"><button id="send" onclick="fetch('/sent?'+document.getElementById('field').value)">Send</button><button id="done" onclick="fetch('/done')">Done</button>`
        );
      default:
        return request.url.startsWith("/sent") || request.url === "/done"
          ? send(200, "")
          : send(404, "Not found");
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { url: `http://127.0.0.1:${server.address().port}`, requests };
}
