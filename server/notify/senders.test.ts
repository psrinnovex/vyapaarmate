import { test } from "node:test";
import assert from "node:assert/strict";
import { codeEmail } from "./email";
import { hidden, sendCode, sendEmail, sendWhatsApp } from "./senders";

/** What the log drivers print, with NODE_ENV set as given. */
async function printed(nodeEnv: string, send: () => Promise<unknown>) {
  const env = process.env as Record<string, string | undefined>;
  const before = { node: env.NODE_ENV, otp: env.VM_OTP_DRIVER, mail: env.VM_EMAIL_DRIVER, msg: env.VM_MSG_DRIVER };
  const log = console.log;
  const lines: string[] = [];
  env.NODE_ENV = nodeEnv;
  env.VM_OTP_DRIVER = env.VM_EMAIL_DRIVER = env.VM_MSG_DRIVER = "log";
  console.log = (...args: unknown[]) => void lines.push(args.join(" "));
  try {
    await send();
  } finally {
    console.log = log;
    env.NODE_ENV = before.node;
    env.VM_OTP_DRIVER = before.otp;
    env.VM_EMAIL_DRIVER = before.mail;
    env.VM_MSG_DRIVER = before.msg;
  }
  return lines.join("\n");
}

test("a live site never prints codes, messages or full numbers in its logs", async () => {
  const live = await printed("production", async () => {
    await sendCode("9876543210", "482913");
    await sendEmail("sri.owner@example.com", codeEmail("482913", 10));
    await sendWhatsApp("9876543210", "Your order #12 is ready");
  });
  assert.ok(!live.includes("482913"), live);
  assert.ok(!live.includes("9876543210") && !live.includes("sri.owner@"), live);
  assert.ok(!live.includes("order #12"), live);
  assert.match(live, /••••••3210/);
  assert.equal(hidden("sri.owner@example.com"), "s•••@example.com");
  // In development the code is printed, so testing needs no phone.
  assert.match(await printed("development", () => sendCode("9876543210", "482913")), /482913/);
});

test("an update only logged on a live site is not counted as sent, so the shop can send it from its phone", async () => {
  let result: { sent: boolean } | null = null;
  await printed("production", async () => void (result = await sendWhatsApp("9876543210", "Your order #12 is ready")));
  assert.equal(result!.sent, false);
  // In development the log stands in for WhatsApp, so the screens behave as they will live.
  await printed("development", async () => void (result = await sendWhatsApp("9876543210", "Your order #12 is ready")));
  assert.equal(result!.sent, true);
});
