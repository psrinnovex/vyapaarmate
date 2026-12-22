// Draws the pre-registration poster (needs Playwright): node docs/poster/render.mjs <folder>
// A4 and A3 PDFs, the same two with 3 mm bleed for a print shop, and pictures for Instagram and WhatsApp.
// Every QR code is read back from the finished file's own picture before it counts as done.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import QRCode from "qrcode";
import jsQR from "jsqr";
import sharp from "sharp";

const { chromium } = createRequire(import.meta.url)("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] ?? "poster");
mkdirSync(out, { recursive: true });

const PAGE = "https://www.vyapaarmate.com/pre-register";
const link = (from) => `${PAGE}?from=${from}`;
const mm = (n) => (n * 96) / 25.4;

const thing = (name, width, left, extra = "") => `<img class="thing" src="../../public/clay/${name}.png" style="width:${width}px;left:${left}px;${extra}" alt="">`;

const sign = `
  <div class="fill sign"></div>
  <div class="sign-in">
    <div class="name d"><img src="../../assets/brand/mark-on-dark.png" alt="">VyapaarMate</div>
    <div class="soon"><b>Opening soon</b><span lang="te">త్వరలో ప్రారంభం</span><br><span lang="kn">ಶೀಘ್ರದಲ್ಲೇ ಪ್ರಾರಂಭ</span></div>
  </div>`;

const shutter = `<div class="fill shutter">${"<i></i>".repeat(10)}</div>`;

const stand = (qr) => `<div class="stand"><p class="d">Scan to pre&#8209;register</p>${qr}</div>`;

function page({ width, height, bleed = 0, vars, body }) {
  const style = Object.entries({ w: `${width}px`, h: `${height}px`, ...vars }).map(([k, v]) => `--${k}:${v}`).join(";");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>VyapaarMate, pre-register</title><link rel="stylesheet" href="poster.css"><body style="--b:${bleed}px"><div class="poster" style="${style}">${body}</div></body></html>`;
}

const paper = (qr, bleed) =>
  page({
    width: mm(210),
    height: mm(297),
    bleed,
    vars: { sign: "116px", shutter: "312px", inside: "372px", counter: "820px", head: "86px", stand: "302px" },
    body: `${sign}
      ${shutter}
      <div class="paint"><h1 class="d">The shops on<br>your street are<br>opening online</h1></div>
      <div class="fill inside"></div><div class="fill rail"></div>
      <div class="pitch" style="left:48px;top:500px;width:360px"><p class="d" style="font-size:30px">Pre&#8209;register free,<br>be ready when we open</p><span>In Bengaluru and Andhra Pradesh</span></div>
      <div class="fill counter"></div>
      ${thing("pot_of_food", 124, 44)}${thing("barber_pole", 116, 168)}${thing("shopping_bags", 124, 280)}
      ${stand(qr)}
      <div class="front">
        <div class="for">
          <div><h2 class="d">For businesses</h2><ul><li>Your own order link and QR code</li><li>UPI straight to your bank</li><li>0% commission*</li></ul></div>
          <div><h2 class="d">For customers</h2><ul><li>Order and book from shops near you</li><li>Pay by UPI or at the counter</li><li>No app needed</li></ul></div>
        </div>
        <p class="address d">vyapaarmate.com/pre&#8209;register</p>
        <p class="small">*Online orders carry a small flat fee, see vyapaarmate.com/pricing. Pre-registering is free, for people 18 or older, and is not an account or a contract. Terms and privacy at vyapaarmate.com/terms. PSHR INNOVEX PRIVATE LIMITED</p>
      </div>`,
  });

const instagram = (qr) =>
  page({
    width: 720,
    height: 900,
    vars: { edge: "44px", sign: "112px", shutter: "300px", inside: "292px", counter: "724px", head: "80px", stand: "232px" },
    body: `${sign}
      ${shutter}
      <div class="paint"><h1 class="d">The shops on<br>your street are<br>opening online</h1></div>
      <div class="fill inside"></div><div class="fill rail"></div>
      <div class="pitch" style="left:44px;top:476px;width:390px"><p class="d" style="font-size:28px">Pre&#8209;register free,<br>be ready when we open</p></div>
      <div class="fill counter"></div>
      ${thing("pot_of_food", 116, 40)}${thing("barber_pole", 108, 160)}${thing("shopping_bags", 116, 268)}
      ${stand(qr)}
      <div class="front">
        <p class="address d" style="margin-top:28px;font-size:42px">vyapaarmate.com/pre&#8209;register</p>
        <p style="font-size:21px;font-weight:500;margin-top:10px">For shops and customers in Bengaluru and Andhra Pradesh</p>
        <p class="small" style="font-size:13px;bottom:24px">18 or older. Terms and privacy at vyapaarmate.com/terms. PSHR INNOVEX PRIVATE LIMITED</p>
      </div>`,
  });

// A phone covers the top and bottom of a status with its own buttons: nothing to read sits there.
const status = (qr) =>
  page({
    width: 540,
    height: 960,
    vars: { edge: "32px", sign: "168px", shutter: "300px", inside: "284px", counter: "772px", head: "60px", stand: "232px" },
    body: `<div class="fill sign"></div>
      <div class="sign-in" style="align-items:flex-end;padding-bottom:18px"><div class="name d" style="font-size:31px;gap:8px"><img src="../../assets/brand/mark-on-dark.png" alt="" style="width:46px;height:46px">VyapaarMate</div><div class="soon" style="font-size:15.5px"><b>Opening soon</b><span lang="te">త్వరలో ప్రారంభం</span><br><span lang="kn">ಶೀಘ್ರದಲ್ಲೇ ಪ್ರಾರಂಭ</span></div></div>
      ${shutter}
      <div class="paint"><h1 class="d">The shops on<br>your street are<br>opening online</h1></div>
      <div class="fill inside"></div><div class="fill rail"></div>
      <div class="pitch" style="left:32px;top:524px;width:220px"><p class="d" style="font-size:25px">Pre&#8209;register<br>free, be ready<br>when we open</p></div>
      <div class="fill counter"></div>
      ${thing("pot_of_food", 112, 24)}${thing("shopping_bags", 112, 142)}
      ${stand(qr)}
      <div class="front">
        <p class="address d" style="margin-top:20px;font-size:31px">vyapaarmate.com/pre&#8209;register</p>
        <p style="font-size:16.5px;font-weight:500;margin-top:6px">For shops and customers in Bengaluru and Andhra Pradesh</p>
        <p class="small" style="font-size:10.5px;bottom:auto;top:92px">18 or older. Terms and privacy at vyapaarmate.com/terms. PSHR INNOVEX PRIVATE LIMITED</p>
      </div>`,
  });

const qrFor = (from) => QRCode.toString(link(from), { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#000000", light: "#ffffff" } });

async function reads(png, from, name) {
  const { data, info } = await sharp(png).resize({ width: 1400 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const found = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
  if (found !== link(from)) throw new Error(`${name}: the QR code reads ${found ?? "nothing"}`);
  console.log(`${name}: QR reads ${found}`);
}

const browser = await chromium.launch();
const draft = resolve(here, ".draft.html");
const open = async (html, viewport, deviceScaleFactor) => {
  writeFileSync(draft, html);
  const tab = await browser.newPage({ viewport, deviceScaleFactor });
  await tab.goto(pathToFileURL(draft).href);
  await tab.evaluate(() => document.fonts.ready);
  return tab;
};
try {
  const qr = await qrFor("poster");
  for (const [name, bleedMm, scale] of [["A4", 0, 1], ["A3", 0, Math.SQRT2], ["A4", 3, 1], ["A3", 3, Math.SQRT2]]) {
    const bleed = mm(bleedMm) / scale;
    const size = { width: Math.ceil(mm(210) + 2 * bleed), height: Math.ceil(mm(297) + 2 * bleed) };
    const tab = await open(paper(qr, bleed), size, 2);
    const file = `VyapaarMate-poster-${name}${bleedMm ? "-print-shop-3mm-bleed" : ""}`;
    await tab.pdf({ path: `${out}/${file}.pdf`, width: `${210 * scale + 2 * bleedMm}mm`, height: `${297 * scale + 2 * bleedMm}mm`, scale, printBackground: true, pageRanges: "1" });
    await reads(await tab.screenshot(name === "A4" && !bleedMm ? { path: `${out}/VyapaarMate-poster-preview.png` } : {}), "poster", file);
    await tab.close();
  }
  for (const [name, from, draw, width, height, factor] of [["Instagram-1080x1350", "instagram", instagram, 720, 900, 1.5], ["WhatsApp-status-1080x1920", "whatsapp", status, 540, 960, 2]]) {
    const tab = await open(draw(await qrFor(from)), { width, height }, factor);
    await reads(await tab.screenshot({ path: `${out}/VyapaarMate-${name}.png` }), from, name);
    await tab.close();
  }
} finally {
  rmSync(draft, { force: true });
  await browser.close();
}
