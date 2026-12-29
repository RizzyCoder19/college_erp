import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const CHROME_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe",
];

function findBrowser() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("No supported headless browser binary found (Chrome or Brave).");
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function createTempMigratedDb(tag) {
  const root = path.join(os.tmpdir(), `campusos-wf-${tag}-${crypto.randomBytes(6).toString("hex")}`);
  const storageDir = path.join(root, "import-staging");
  fs.mkdirSync(storageDir, { recursive: true });
  const dbPath = path.join(root, "workflow.db");
  const dbUrl = `file:${dbPath.replace(/\\/g, "/")}`;
  const npx = process.platform === "win32" ? "npx.cmd" : "npx";
  execFileSync(npx, ["prisma", "migrate", "deploy"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  return { root, dbPath, dbUrl, storageDir };
}

export async function startProductionBrowserHarness(dbInfo) {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const npx = process.platform === "win32" ? "npx.cmd" : "npx";
  const server = spawn(npx, ["next", "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: dbInfo.dbUrl,
      ALLOW_SQLITE_PRODUCTION: "true",
      CAMPUSOS_IMPORT_STORAGE_DIR: dbInfo.storageDir,
      NODE_ENV: "production",
    },
    stdio: "pipe",
    shell: process.platform === "win32",
  });

  let serverLogs = "";
  server.stdout.on("data", (d) => { serverLogs += d.toString(); });
  server.stderr.on("data", (d) => { serverLogs += d.toString(); });

  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${baseUrl}/login`);
      if (r.status === 200) break;
    } catch {
      // wait
    }
    await sleep(500);
    if (i === 59) {
      server.kill();
      throw new Error(`Next production server did not become ready on ${baseUrl}:\n${serverLogs}`);
    }
  }

  const profileDir = fs.mkdtempSync(path.join(dbInfo.root, "chrome-profile-"));
  const browser = spawn(
    findBrowser(),
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  const activePortFile = path.join(profileDir, "DevToolsActivePort");
  for (let i = 0; i < 60 && !fs.existsSync(activePortFile); i++) {
    await sleep(500);
  }
  if (!fs.existsSync(activePortFile)) {
    browser.kill();
    server.kill();
    throw new Error("Headless browser failed to write DevToolsActivePort.");
  }

  const [cdpPort] = fs.readFileSync(activePortFile, "utf8").split(/\r?\n/);
  const pages = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
  const pageTarget = pages.find((p) => p.type === "page");
  const socket = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });

  let seq = 0;
  const pending = new Map();
  socket.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject, timer } = pending.get(msg.id);
      clearTimeout(timer);
      pending.delete(msg.id);
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
    }
  };

  function send(method, params = {}) {
    const id = ++seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 45000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false });

  async function evaluate(expression) {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) {
      throw new Error(`Browser eval error: ${JSON.stringify(r.exceptionDetails)}`);
    }
    return r.result?.value;
  }

  async function waitFor(fnExpr, label, timeoutSec = 30) {
    for (let i = 0; i < timeoutSec * 2; i++) {
      try {
        if (await evaluate(fnExpr)) return;
      } catch {
        // retry
      }
      await sleep(500);
    }
    const text = await evaluate(`(document.querySelector("main")?.innerText || document.body?.innerText || "").slice(0, 800)`).catch(() => "");
    throw new Error(`Timed out waiting for ${label}. Page text:\n${text}`);
  }

  async function navigate(route) {
    await send("Page.navigate", { url: `${baseUrl}${route}` });
    await waitFor(`document.readyState === "complete" && (document.body?.innerText?.length || 0) > 20`, route);
    await sleep(800);
  }

  async function login(email, password) {
    await send("Network.clearBrowserCookies");
    await navigate("/login");
    await waitFor(`!!document.querySelector('input[type="email"]')`, "login email input");
    await evaluate(`(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      for (const [sel, val] of [['input[type="email"]', ${JSON.stringify(email)}], ['input[type="password"]', ${JSON.stringify(password)}]]) {
        const el = document.querySelector(sel);
        set.call(el, val);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
      document.querySelector("#login-submit-button").click();
    })()`);
    await waitFor(`location.pathname !== "/login" && (document.body?.innerText?.length || 0) > 100`, `login redirect for ${email}`);
    await sleep(1000);
  }

  async function fillBySelector(selector, value) {
    await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error("Missing element: " + ${JSON.stringify(selector)});
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const set = Object.getOwnPropertyDescriptor(proto, "value").set;
      set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
  }

  async function clickButtonByText(textSubstring) {
    const clicked = await evaluate(`(() => {
      const btns = Array.from(document.querySelectorAll("button, a"));
      const target = btns.find((b) => !b.disabled && b.innerText && b.innerText.includes(${JSON.stringify(textSubstring)}));
      if (!target) return false;
      target.scrollIntoView({ block: "center" });
      target.click();
      return true;
    })()`);
    if (!clicked) throw new Error(`Button/link containing "${textSubstring}" not found or disabled.`);
  }

  async function close() {
    try { socket.close(); } catch {}
    try {
      if (process.platform === "win32" && browser.pid) {
        execFileSync("taskkill", ["/PID", String(browser.pid), "/T", "/F"], { stdio: "ignore" });
      } else {
        browser.kill("SIGTERM");
      }
    } catch {}
    try {
      if (process.platform === "win32" && server.pid) {
        execFileSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" });
      } else {
        server.kill("SIGTERM");
      }
    } catch {}
    await sleep(500);
    try {
      fs.rmSync(dbInfo.root, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
    } catch {
      // Ignore Windows Chrome lock file cleanup race
    }
  }

  return { baseUrl, evaluate, waitFor, navigate, login, fillBySelector, clickButtonByText, close };
}
