import { spawn } from "node:child_process";
import { accessSync, constants, existsSync, globSync } from "node:fs";
import { mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const calls = [
  ["health", "/health", 200],
  ["readiness", "/ready", 200],
  ["movies", "/movies?page=1", 200],
  ["movie-details", "/movies/680", 200],
  ["movies-by-year", "/movies/year/1995?order=desc&page=1", 200],
  ["movies-by-genre", "/movies/genre/Science%20Fiction?page=1", 200],
  ["invalid-page", "/movies?page=0", 400],
  ["missing-movie", "/movies/999999999", 404],
  ["openapi", "/openapi.json", 200],
  ["swagger-ui", "/docs/", 200],
];

const hiddenHeaders = new Set([
  "authorization", "cookie", "set-cookie", "proxy-authorization", "x-api-key",
]);

function escapeHtml(value) {
  return String(value).replace(/[&<>]/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
  })[char]);
}

function browserPath() {
  if (process.env.PDF_BROWSER) return process.env.PDF_BROWSER;
  if (process.platform === "linux") {
    const candidates = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean)
      .flatMap((directory) => ["google-chrome", "chromium", "chromium-browser", "microsoft-edge"]
        .map((name) => path.join(directory, name)));
    const cache = process.env.PLAYWRIGHT_BROWSERS_PATH
      || path.join(process.env.XDG_CACHE_HOME || path.join(homedir(), ".cache"), "ms-playwright");
    const chipset = { x64: "linux64", arm64: "linux-arm64" }[process.arch];
    if (chipset && cache !== "0" && existsSync(cache)) {
      candidates.push(...globSync(`chromium-*/chrome-${chipset}/chrome`, { cwd: cache })
        .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
        .map((file) => path.resolve(cache, file)));
    }
    for (const candidate of candidates) {
      try {
        accessSync(candidate, constants.X_OK);
        return candidate;
      } catch {
        // Try the next browser.
      }
    }
    throw new Error("No Chrome, Chromium, or Edge executable found. Install a browser or set PDF_BROWSER.");
  }
  if (process.platform === "win32") {
    for (const root of [process.env["ProgramFiles(x86)"], process.env.ProgramFiles, process.env.LOCALAPPDATA]) {
      if (!root) continue;
      for (const executable of ["Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"]) {
        const candidate = path.join(root, executable);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  if (process.platform === "darwin") {
    for (const candidate of [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ]) {
      if (existsSync(candidate)) return candidate;
    }
  }
  return "google-chrome";
}

async function collect(url, expected) {
  const start = performance.now();
  const timestamp = new Date().toISOString();
  try {
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20_000) });
    let body = await response.text();
    if (/\bjson\b/i.test(response.headers.get("content-type") ?? "")) {
      try {
        body = JSON.stringify(JSON.parse(body), null, 2);
      } catch {
        // Keep the original body when the server returns malformed JSON.
      }
    }
    const headers = [...response.headers]
      .map(([key, value]) => `${key}: ${hiddenHeaders.has(key) ? "[redacted]" : value}`)
      .join("\n");
    return {
      timestamp, headers, body, elapsed: Math.round(performance.now() - start),
      status: String(response.status), passed: response.status === expected,
    };
  } catch (error) {
    return {
      timestamp, elapsed: Math.round(performance.now() - start),
      status: "No response", passed: false, headers: "",
      body: error.cause ? `${error.message}\n${error.cause.message}` : error.message,
    };
  }
}

function reportHtml(name, url, expected, result) {
  const escape = escapeHtml;
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>${escape(name)}</title>
<style>
  @page { size: Letter; margin: 0.58in 0.65in; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #182336; font: 11pt system-ui, sans-serif; }
  header { border-top: 5px solid #25578c; padding-top: 14px; }
  h1 { font-size: 23pt; margin: 0 0 9px; }
  h2 { margin: 18px 0 5px; font-size: 12pt; break-after: avoid; }
  p { margin: 6px 0; }
  .meta { color: #37475b; }
  .request { overflow-wrap: anywhere; }
  pre { margin: 0; border-left: 2px solid #a8bbcf; padding: 5px 10px;
        font: 9pt/1.45 ui-monospace, Consolas, monospace;
        white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
<header>
  <h1>${escape(name.replaceAll("-", " "))}</h1>
  <p class="request"><strong>GET</strong> ${escape(url)}</p>
  <p><strong>${result.passed ? "PASS" : "FAIL"} · ${escape(result.status)}</strong> · Expected ${expected} · ${result.elapsed} ms</p>
  <p class="meta">${escape(result.timestamp)}</p>
</header>
<h2>Response headers</h2>
<pre>${escape(result.headers || "(none)")}</pre>
<h2>${result.status === "No response" ? "Request error" : "Response body"}</h2>
<pre>${escape(result.body || "(empty)")}</pre>
</html>`;
}

async function printPdf(browser, profile, html, pdf) {
  await new Promise((resolve, reject) => {
    const child = spawn(browser, [
      "--headless", "--disable-gpu", "--disable-background-networking",
      ...(process.env.PDF_BROWSER_NO_SANDBOX === "1" ? ["--no-sandbox"] : []),
      "--no-pdf-header-footer", `--user-data-dir=${profile}`,
      `--print-to-pdf=${pdf}`, pathToFileURL(html).href,
    ], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => { stderr = (stderr + chunk).slice(-4000); });
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("Browser PDF generation timed out."));
    }, 45_000);
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(new Error(`Could not start ${browser}. Set PDF_BROWSER to your Chrome or Edge executable.`, { cause: error }));
    });
    child.once("close", (code) => {
      clearTimeout(timeout);
      if (code === 0) resolve();
      else reject(new Error(`Browser exited with status ${code}.\n${stderr.trim()}`));
    });
  });
  if ((await stat(pdf)).size === 0) throw new Error("The browser produced an empty PDF.");
}

async function main() {
  const [baseArg = "http://localhost:3000", outputArg = "api-pdf-reports"] = process.argv.slice(2);
  if (baseArg === "--help") {
    console.log("Usage: node movie-api-report.mjs [base-url] [output-directory]");
    console.log("Set PDF_BROWSER to override the Chrome or Edge executable.");
    console.log("In isolated containers that block Chromium's sandbox, set PDF_BROWSER_NO_SANDBOX=1.");
    return;
  }
  const base = new URL(baseArg);
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error("Use an HTTP(S) base URL without credentials, query parameters, or a fragment.");
  }
  const browser = browserPath();
  const output = path.resolve(outputArg);
  await mkdir(output, { recursive: true });
  const run = await mkdtemp(path.join(output, "run-"));
  const scratch = await mkdtemp(path.join(tmpdir(), "movie-api-pdf-"));
  let unexpected = 0;
  try {
    for (const [index, [name, route, expected]] of calls.entries()) {
      const url = new URL(base.href.replace(/\/+$/, "") + route).href;
      const result = await collect(url, expected);
      const filename = `${String(index + 1).padStart(2, "0")}-${name}.pdf`;
      const html = path.join(scratch, "report.html");
      // Stage inside the report directory so the final rename stays on the same filesystem.
      const pending = path.join(run, "pending.pdf");
      try {
        await writeFile(html, reportHtml(name, url, expected, result), "utf8");
        await printPdf(browser, path.join(scratch, "browser"), html, pending);
        await rename(pending, path.join(run, filename));
      } finally {
        await rm(pending, { force: true });
      }
      if (!result.passed) unexpected++;
      console.log(`${result.passed ? "PASS" : "FAIL"}  ${result.status}  ${route}  →  ${filename}`);
    }
    console.log(`\n${calls.length} PDFs in ${run}`);
    if (unexpected) process.exitCode = 1;
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
