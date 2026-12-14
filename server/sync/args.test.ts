import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EDITABLE_SHOP_FIELDS } from "@/features/sync/model";
import { parseMutation } from "./args";

/** A sample value for each editable shop field, of the type the apps send. */
const SAMPLE: Record<string, unknown> = {
  name: "Sri Lakshmi Tiffins",
  local: "శ్రీ లక్ష్మి",
  tagline: "Idli and dosa since 1998",
  area: "Benz Circle",
  city: "Vijayawada",
  phone: "9876543210",
  upi: "lakshmi@okaxis",
  hours: "6 am to 11 am",
  legalName: "Sri Lakshmi Tiffins",
  address: "12 MG Road, Vijayawada",
  gstin: "37ABCDE1234F1Z5",
  gstBps: 1800,
  fssai: "12345678901234",
  prepMinutes: 15,
  delivery: true,
  deliveryFee: 2000,
  plan: "PRO",
  logo: "img_1",
  cover: null,
  photos: ["img_2"],
  counterPay: "known",
  counterMax: 50000,
  geo: { lat: 16.5, lng: 80.6 },
  reachKm: 5,
  hoursSun: "7 am to 10 am",
  holidays: ["2026-12-25"],
  pickup: true,
  dineIn: false,
  laterToday: true,
  autoAccept: false
};

const change = (name: string, args: unknown) => ({ id: "abcdefghijkl1234", name, args, at: 1 });

describe("what the server accepts from a device", () => {
  it("lets every editable shop field through shop.update", () => {
    for (const key of EDITABLE_SHOP_FIELDS) {
      assert.ok(key in SAMPLE, `add a sample for ${key}`);
      const parsed = parseMutation(change("shop.update", { shopId: "s1", patch: { [key]: SAMPLE[key] } }));
      assert.ok(parsed.ok, `shop.update refused ${key}`);
    }
  });

  it("still refuses fields that are not editable", () => {
    const parsed = parseMutation(change("shop.update", { shopId: "s1", patch: { billSeq: { fy: "26-27", n: 1 } } }));
    assert.equal(parsed.ok, false);
  });
});
