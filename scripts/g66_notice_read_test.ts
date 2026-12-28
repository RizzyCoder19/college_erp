import { strictEqual } from "node:assert";
import { confirmNoticeRead } from "../src/lib/utils/optimisticNoticeRead";

async function main() {
  const events: string[] = [];
  let resolve!: (value: { success: boolean; error?: string }) => void;
  const pending = confirmNoticeRead(
    () => new Promise((done) => { resolve = done; }),
    () => events.push("pending"),
    () => events.push("confirmed"),
    (message) => events.push(message)
  );
  strictEqual(events.join(","), "pending");
  resolve({ success: true });
  await pending;
  strictEqual(events.join(","), "pending,confirmed");
  const failure: string[] = [];
  await confirmNoticeRead(async () => ({ success: false, error: "Rejected" }),
    () => failure.push("pending"), () => failure.push("confirmed"), (m) => failure.push(m));
  strictEqual(failure.join(","), "pending,Rejected");
  const thrown: string[] = [];
  await confirmNoticeRead(async () => { throw new Error("offline"); },
    () => thrown.push("pending"), () => thrown.push("confirmed"), (m) => thrown.push(m));
  strictEqual(thrown.join(","), "pending,Could not mark this notice as read.");
  console.log("Notice read: 3 scenarios passed");
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
