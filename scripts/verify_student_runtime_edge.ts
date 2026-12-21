import path from "path";
import fs from "fs";
import { spawn } from "child_process";

const BASE_URL = "http://localhost:3001";
const EDGE_PORT = 9620;
const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const TEMP_PROFILE = path.resolve(process.cwd(), "temp_edge_verify_fresh_student");

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  console.log("=== RUNTIME VERIFICATION VIA HEADLESS BROWSER (PORT 3001) ===");
  const targetUuid = "4eb133b8-2a4d-4a2d-9c30-bf2d02840cc6";

  // Clean old temp profile if exists
  if (fs.existsSync(TEMP_PROFILE)) {
    try {
      fs.rmSync(TEMP_PROFILE, { recursive: true, force: true });
    } catch {}
  }

  console.log("1. Launching Edge with CDP on port", EDGE_PORT);
  const edgeProc = spawn(EDGE_PATH, [
    `--remote-debugging-port=${EDGE_PORT}`,
    "--headless=new",
    `--user-data-dir=${TEMP_PROFILE}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-features=TranslateUI",
    "--disable-extensions",
    "--window-size=1440,900",
  ]);

  let cdpReady = false;
  for (let i = 0; i < 30; i++) {
    await delay(300);
    try {
      const res = await fetch(`http://localhost:${EDGE_PORT}/json/version`);
      if (res.ok) {
        cdpReady = true;
        break;
      }
    } catch {}
  }

  if (!cdpReady) {
    edgeProc.kill();
    throw new Error("Edge failed to initialize CDP on port " + EDGE_PORT);
  }

  console.log("2. Connecting WebSocket to CDP...");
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

    // Navigate to Login page
    console.log("3. Navigating to", `${BASE_URL}/login`);
    await send("Page.navigate", { url: `${BASE_URL}/login` });
    await delay(3500);

    // Click Sign In
    console.log("4. Submitting Sign In form...");
    await evaluate(`
      (() => {
        const btn = document.querySelector('button[type="submit"]') || document.querySelector('.submit-btn');
        if (btn) btn.click();
      })()
    `);
    await delay(4000);

    // Navigate directly to target student dossier
    console.log(`5. Navigating to ${BASE_URL}/modules/students/${targetUuid}`);
    await send("Page.navigate", { url: `${BASE_URL}/modules/students/${targetUuid}` });
    
    // Wait for student dossier data to load (polling up to 15 seconds)
    console.log("6. Waiting for Student Dossier data to populate...");
    let pageText = "";
    let nameMatches = false;
    for (let i = 0; i < 30; i++) {
      await delay(500);
      pageText = (await evaluate(`document.body.innerText`)) || "";
      if (pageText.includes("SYN_TEST_FRESH_ELIGIBLE Student (Manual Test)")) {
        nameMatches = true;
        break;
      }
    }

    const pageTitle = await evaluate(`document.title`);
    const studentHeading = await evaluate(`
      (() => {
        const h1 = document.querySelector('h1');
        return h1 ? h1.innerText : '';
      })()
    `);

    console.log(`\n=== PAGE EVALUATION RESULTS ===`);
    console.log(`Page Title: ${pageTitle}`);
    console.log(`Student Heading: ${studentHeading}`);
    const rollMatches = pageText.includes("SYN_MANUAL_ROLL_PASS");
    const prnMatches = pageText.includes("SYN_MANUAL_PRN_1795583926928");

    console.log(`Contains Student Name ('SYN_TEST_FRESH_ELIGIBLE Student (Manual Test)'): ${nameMatches}`);
    console.log(`Contains Roll Number ('SYN_MANUAL_ROLL_PASS'): ${rollMatches}`);
    console.log(`Contains PRN ('SYN_MANUAL_PRN_1795583926928'): ${prnMatches}`);

    // Capture screenshot as evidence
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    const screenshotPath = path.resolve("runtime_fresh_student_verified.png");
    fs.writeFileSync(screenshotPath, Buffer.from(data, "base64"));
    console.log(`Evidence Screenshot Saved: ${screenshotPath} (${fs.statSync(screenshotPath).size} bytes)`);

    if (!nameMatches || !rollMatches) {
      console.log("\nPartial snippet of rendered page text:\n", pageText.slice(0, 800));
      throw new Error("Student dossier did not contain expected synthetic student information.");
    }

    console.log("\n>>> RUNTIME READ CONFIRMED: Student is SYN_TEST_FRESH_ELIGIBLE Student (Manual Test) <<<");
  } finally {
    ws.close();
    edgeProc.kill();
    await delay(1000);
    if (fs.existsSync(TEMP_PROFILE)) {
      try {
        fs.rmSync(TEMP_PROFILE, { recursive: true, force: true });
      } catch {}
    }
  }
}

main().catch((err) => {
  console.error("Verification execution error:", err);
  process.exit(1);
});
