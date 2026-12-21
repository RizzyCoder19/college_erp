import path from "path";
import fs from "fs";
import { spawn } from "child_process";

const BASE_URL = "http://localhost:3001";
const EDGE_PORT = 9622;
const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const TEMP_PROFILE = path.resolve(process.cwd(), "temp_edge_verify_modal_ui");

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  console.log("=== VERIFYING COHORT PROGRESSION MODAL UI ON PORT 3001 ===");
  if (fs.existsSync(TEMP_PROFILE)) {
    try { fs.rmSync(TEMP_PROFILE, { recursive: true, force: true }); } catch {}
  }

  const edgeProc = spawn(EDGE_PATH, [
    `--remote-debugging-port=${EDGE_PORT}`,
    "--headless=new",
    `--user-data-dir=${TEMP_PROFILE}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--window-size=1440,900",
  ]);

  let cdpReady = false;
  for (let i = 0; i < 30; i++) {
    await delay(300);
    try {
      const res = await fetch(`http://localhost:${EDGE_PORT}/json/version`);
      if (res.ok) { cdpReady = true; break; }
    } catch {}
  }
  if (!cdpReady) {
    edgeProc.kill();
    throw new Error("Edge CDP failed to start");
  }

  const tab = await (await fetch(`http://localhost:${EDGE_PORT}/json/new`, { method: "PUT" })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));

  let msgId = 1;
  function send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    return new Promise((resolve, reject) => {
      const id = msgId++;
      const timeout = setTimeout(() => reject(new Error(`CDP Timeout: ${method}`)), 30000);
      const h = (event: MessageEvent) => {
        const msg = JSON.parse(event.data as string);
        if (msg.id === id) {
          clearTimeout(timeout);
          ws.removeEventListener("message", h);
          if (msg.error) reject(new Error(msg.error.message));
          else resolve(msg.result);
        }
      };
      ws.addEventListener("message", h);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async function evaluate(expression: string) {
    const res = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return res.result ? res.result.value : null;
  }

  try {
    await send("Page.enable");
    await send("Runtime.enable");

    await send("Page.navigate", { url: `${BASE_URL}/login` });
    await delay(2500);

    await evaluate(`
      (() => {
        const pull = Array.from(document.querySelectorAll('div')).find(d => d.innerText && d.innerText.includes('Pull cord to turn on'));
        if (pull) pull.click();
      })()
    `);
    await delay(1000);

    await evaluate(`
      (() => {
        const btn = document.querySelector('button[type="submit"]') || document.querySelector('.submit-btn');
        if (btn) btn.click();
      })()
    `);
    for (let i = 0; i < 20; i++) {
      await delay(500);
      const href = await evaluate(`window.location.pathname`);
      if (href && href !== "/login") break;
    }

    await send("Page.navigate", { url: `${BASE_URL}/modules/students` });
    for (let i = 0; i < 30; i++) {
      await delay(500);
      const txt = (await evaluate(`document.body.innerText`)) || "";
      if (txt.includes("Cohort Progression")) break;
    }

    // Click Cohort Progression button and wait for modal and programmes to appear (up to 30s)
    for (let i = 0; i < 60; i++) {
      await evaluate(`
        (() => {
          const btns = Array.from(document.querySelectorAll('button'));
          const cpBtn = btns.find(b => b.innerText.includes('Cohort Progression'));
          if (cpBtn && !document.body.innerText.includes('1. Select Source Cohort')) cpBtn.click();
        })()
      `);
      await delay(500);
      const txt = (await evaluate(`document.body.innerText`)) || "";
      const hasPrg = await evaluate(`Array.from(document.querySelectorAll('option')).some(o => o.text.includes('SYN-PRG-A-1795583289853'))`);
      if (txt.includes("1. Select Source Cohort") && txt.includes("SYN-AY26-1795583289853") && hasPrg) {
        break;
      }
    }

    const modalInitialText = (await evaluate(`document.body.innerText`)) || "";
    console.log("1. Modal opened. Has Administrative Configuration Warning:", modalInitialText.includes("Administrative Configuration Warning"));
    console.log("2. Has Academic Year selector:", modalInitialText.includes("Academic Year"));

    // Select SYN-AY26-1795583289853 first
    await evaluate(`
      (() => {
        const selects = Array.from(document.querySelectorAll('select'));
        const aySelect = selects.find(s => Array.from(s.options).some(o => o.text.includes('SYN-AY26-1795583289853')));
        if (!aySelect) return false;
        const ayOpt = Array.from(aySelect.options).find(o => o.text.includes('SYN-AY26-1795583289853'));
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
        setter.call(aySelect, ayOpt.value);
        if (aySelect._valueTracker) aySelect._valueTracker.setValue('');
        aySelect.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()
    `);
    await delay(500);

    // Select SYN-PRG-A-1795583289853 second
    await evaluate(`
      (() => {
        const selects = Array.from(document.querySelectorAll('select'));
        const prgSelect = selects.find(s => Array.from(s.options).some(o => o.text.includes('SYN-PRG-A-1795583289853')));
        if (!prgSelect) return false;
        const prgOpt = Array.from(prgSelect.options).find(o => o.text.includes('SYN-PRG-A-1795583289853'));
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
        setter.call(prgSelect, prgOpt.value);
        if (prgSelect._valueTracker) prgSelect._valueTracker.setValue('');
        prgSelect.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()
    `);

    // Wait for Configured Semesters: 2 to appear (meaning getProgrammeDetailsAction finished)
    for (let i = 0; i < 30; i++) {
      await delay(500);
      const txt = (await evaluate(`document.body.innerText`)) || "";
      if (txt.includes("Configured Semesters: 2")) break;
    }

    // Click Inspect Candidates
    await evaluate(`
      (() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const inspectBtn = btns.find(b => b.innerText.includes('Inspect Candidates'));
        if (inspectBtn) inspectBtn.click();
      })()
    `);

    let previewText = "";
    for (let i = 0; i < 30; i++) {
      await delay(500);
      previewText = (await evaluate(`document.body.innerText`)) || "";
      if (previewText.includes("Destination Progression Path")) break;
    }

    console.log("4. Candidate preview rendered fresh student:", previewText.includes("SYN_TEST_FRESH_ELIGIBLE Student (Manual Test)"));
    console.log("5. Destination Semester 2 shown:", previewText.includes("Progressing from Semester 1 to Semester 2"));
    console.log("6. Configured Semesters count shown:", previewText.includes("Configured Semesters: 2"));
    console.log("7. Pending-result student blocked:", previewText.includes("SYN_TEST_UNPUBLISHED Student") && previewText.includes("Awaiting Results"));

    const { data } = await send("Page.captureScreenshot", { format: "png" });
    const outPath = "C:\\Users\\ADMIN\\.gemini\\antigravity\\brain\\b6bf5141-f61b-4a77-b8ec-29d7bb88a49b\\cohort_progression_modal_verified.png";
    fs.writeFileSync(outPath, Buffer.from(data, "base64"));
    console.log("8. Screenshot saved:", outPath);

    if (!previewText.includes("SYN_TEST_FRESH_ELIGIBLE Student (Manual Test)")) {
      throw new Error("Fresh student not visible in Cohort Progression modal UI!");
    }
  } finally {
    ws.close();
    edgeProc.kill();
    await delay(800);
    if (fs.existsSync(TEMP_PROFILE)) {
      try { fs.rmSync(TEMP_PROFILE, { recursive: true, force: true }); } catch {}
    }
  }
}

main().catch((err) => {
  console.error("UI verification failed:", err);
  process.exit(1);
});
