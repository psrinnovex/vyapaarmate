import AsyncStorage from "@react-native-async-storage/async-storage";
import { CHECKS, bankFor, cleanMobile, fmtMobile } from "../checks";
import { createKept } from "../kept";
import { csv } from "../files/csv";
import { pdfDocument, pdfText } from "../files/pdf";
import { shown } from "../settings/team";
import { deviceTitle, lastUsed } from "../settings/devices";
import { DEMO_JOIN, REAL_JOIN, anotherBusinessAnswers, asksShopPhone, clearSamples, codesVerified, docProblem, docRows, docsList, fixItems, fssaiApplies, goodItems, legalNameOf, parseMenu, priceFor, readyDone, registerArgs, reviewSnapOf, slugOf } from "./logic";

describe("field checks", () => {
  it("reads Indian mobiles with or without +91", () => {
    expect(cleanMobile("+91 98490 12345")).toBe("9849012345");
    expect(cleanMobile("09849012345")).toBe("9849012345");
    expect(fmtMobile("9849012345")).toBe("+91 98490 12345");
    expect(CHECKS.mobile("5849012345")).toMatch(/start with 6, 7, 8 or 9/);
    expect(CHECKS.mobile("98490 12345")).toBeNull();
  });

  it("checks PAN, GSTIN, IFSC, UPI, FSSAI and pincodes", () => {
    expect(CHECKS.pan("abcde1234f")).toBeNull();
    expect(CHECKS.pan("ABCDE12345")).toMatch(/10 characters/);
    expect(CHECKS.gstin("37ABCDE1234F1ZZ")).toBeNull();
    expect(CHECKS.gstin("99ABCDE1234F1Z5")).toMatch(/state code/);
    expect(CHECKS.gstinOptional("")).toBeNull();
    expect(bankFor("HDFC0001234")).toBe("HDFC Bank");
    expect(bankFor("HDFC1001234")).toBeNull();
    expect(CHECKS.upi("srisaitiffins@okaxis")).toBeNull();
    expect(CHECKS.upi("srisaitiffins")).toMatch(/@/);
    expect(CHECKS.fssai("10019022000123")).toBeNull();
    expect(CHECKS.fssai("1001902200012")).toMatch(/14 digits/);
    expect(CHECKS.pincode("520010")).toBeNull();
    expect(CHECKS.pincode("020010")).toMatch(/doesn't start with 0/);
    expect(CHECKS.addressWithPin("12-3-45, Benz Circle, Vijayawada 520010")).toBeNull();
    expect(CHECKS.addressWithPin("12-3-45, Benz Circle, Vijayawada")).toMatch(/pincode/);
  });

  it("knows an expired licence from a valid one", () => {
    const now = new Date("2026-12-07T10:00:00+05:30");
    expect(CHECKS.validTo("Valid to 03/2028", now)).toBeNull();
    expect(CHECKS.validTo("11/2026", now)).toMatch(/expired/);
    expect(CHECKS.validTo("13/2028", now)).toMatch(/1 to 12/);
    expect(CHECKS.minutes("4")).toMatch(/5 and 180/);
    expect(CHECKS.minutes("12")).toBeNull();
  });
});

describe("registering a shop", () => {
  it("sends the shop.register answers the website sends", () => {
    const args = registerArgs({ ...DEMO_JOIN, phone: "90000 00101" });
    expect(args).toMatchObject({
      name: "Sri Sai Tiffins",
      script: "te",
      kind: "tiffin",
      area: "Benz Circle Road",
      city: "Vijayawada",
      state: "Andhra Pradesh",
      phone: "9000000101",
      legalName: "Sri Sai Tiffins (Proprietor: Venkata Ramana)",
      address: "Shop 4, Benz Circle Road, Vijayawada, 520010",
      gstin: "37ABCDE1234F1ZZ",
      fssai: "10019022000123",
      plan: "PRO",
    });
    expect(registerArgs({ ...DEMO_JOIN, kind: "clinic", plan: "free" })).toMatchObject({ kind: "clinic", gstin: "", fssai: "", plan: "FREE" });
    expect(registerArgs({ ...DEMO_JOIN, shopLocal: "ಶ್ರೀ ಸಾಯಿ", gstin: "29ABCDE1234F1ZW" })).toMatchObject({ script: "kn", state: "Karnataka" });
  });

  it("starts empty with real data and names the legal name from the shop", () => {
    expect(REAL_JOIN.owner).toBe("");
    expect(REAL_JOIN.docs.pan).toBeNull();
    expect(legalNameOf({ legalName: null, shopName: "", owner: "" })).toBe("");
    expect(legalNameOf({ legalName: null, shopName: "Sri Sai Tiffins", owner: "Venkata Ramana" })).toBe("Sri Sai Tiffins (Proprietor: Venkata Ramana)");
    expect(REAL_JOIN.adult || REAL_JOIN.agree || REAL_JOIN.agreeSeller || REAL_JOIN.agreeData).toBe(false);
    expect(slugOf("Sri Sai Tiffins!")).toBe("sri-sai-tiffins");
    expect(slugOf("***")).toBe("your-shop");
  });

  it("clears sample answers an older version saved, once, and keeps the owner's own", () => {
    const old = { ...DEMO_JOIN, owner: "Sri Hari Reddy", phone: "98674 74196", samplesCleared: undefined };
    const cleaned = clearSamples(old);
    expect(cleaned.owner).toBe("Sri Hari Reddy");
    expect(cleaned.phone).toBe("98674 74196");
    expect(cleaned.email).toBe("");
    expect(cleaned.shopName).toBe("");
    expect(cleaned.agreeSeller).toBe(false);
    expect(cleaned.docs.pan).toBeNull();
    expect(clearSamples(cleaned)).toBe(cleaned);
  });

  it("asks for the documents each kind of shop needs", () => {
    const food = docRows({ kind: "tiffin", clinicReg: "", gst: "regular", fssai: "" });
    expect(food.filter((r) => r.needed).map((r) => r.key)).toEqual(["pan", "bank", "fssai", "gst"]);
    const kirana = docRows({ kind: "kirana", clinicReg: "", gst: "none", fssai: "" });
    expect(kirana.filter((r) => r.needed).map((r) => r.key)).toEqual(["pan", "bank"]);
    expect(kirana.find((r) => r.key === "gst")?.skip).toMatch(/not registered/);
    expect(kirana.some((r) => r.key === "fssai")).toBe(false);
    // A kirana that gave an FSSAI number sends its certificate; a salon is never asked for FSSAI.
    expect(docRows({ kind: "kirana", clinicReg: "", gst: "none", fssai: "10019022000123" }).find((r) => r.key === "fssai")?.needed).toBe(true);
    expect(docRows({ kind: "salon", clinicReg: "", gst: "none", fssai: "10019022000123" }).some((r) => r.key === "fssai")).toBe(false);
    expect(fssaiApplies("salon") || fssaiApplies("clinic") || fssaiApplies("other")).toBe(false);
    expect(fssaiApplies("kirana") && fssaiApplies("tiffin")).toBe(true);
    const clinic = docRows({ kind: "clinic", clinicReg: "AP/123", gst: "regular", fssai: "" });
    expect(clinic.filter((r) => r.needed).map((r) => r.key)).toEqual(["pan", "bank", "clinic"]);
    expect(docsList({ kind: "tiffin", gst: "regular", clinicReg: "" })).toBe("PAN, GSTIN and FSSAI licence");
    expect(docProblem({ name: "aadhaar.jpg", type: "image/jpeg" })).toMatch(/Aadhaar/);
    expect(docProblem({ name: "pan.pdf", type: "application/pdf", size: 6 * 1024 * 1024 })).toMatch(/5 MB/);
    expect(docProblem({ name: "pan.pdf", type: "application/pdf", size: 1000 })).toBeNull();
  });

  it("marks each requested change Fixed once its answer changes", () => {
    const asked = { ...DEMO_JOIN, docs: { ...DEMO_JOIN.docs, fssai: { name: "f.jpg", size: 1, type: "image/jpeg", at: 100 } } };
    const withSnap = { ...asked, reviewSnap: reviewSnapOf(asked) };
    expect(fixItems(withSnap).map((i) => [i.key, i.fixed])).toEqual([
      ["doc", false],
      ["legal", false],
    ]);
    const fixed = { ...withSnap, legalName: "Sri Sai Tiffins (Proprietor: Venkata Ramana Kolli)", docs: { ...withSnap.docs, fssai: { name: "new.jpg", size: 1, type: "image/jpeg", at: 200 } } };
    expect(fixItems(fixed).every((i) => i.fixed)).toBe(true);
    expect(fixItems({ ...withSnap, reviewNote: "Add a photo of the shop front" })[0]).toMatchObject({ key: "note", to: "shop" });
  });

  it("reads a pasted menu: the last number is the price", () => {
    const items = parseMenu("Idli 2 pcs 40\nmasala dosa - ₹80\nFilter coffee\nMasala dosa 85\nVada 30/-");
    expect(items.map((i) => [i.name, i.price, i.dup])).toEqual([
      ["Idli, 2 pieces", 4000, false],
      ["Masala dosa", 8000, false],
      ["Filter coffee", null, false],
      ["Masala dosa", 8500, true],
      ["Vada", 3000, false],
    ]);
    expect(goodItems(items).map((i) => i.name)).toEqual(["Idli, 2 pieces", "Masala dosa", "Vada"]);
    expect(readyDone({ ready: {}, menuAdded: 3 }, "menu")).toBe(true);
  });

  it("prices plans with 18% GST and two free months a year", () => {
    expect(priceFor("growth", 0)).toEqual({ base: 19_900, gst: 3_582, total: 23_482 });
    expect(priceFor("pro", 1)).toEqual({ base: 299_000, gst: 53_820, total: 352_820 });
  });
});

describe("files", () => {
  it("writes a one-page PDF with a QR made of squares", () => {
    const pdf = pdfDocument([{ text: "Sri Sai Tiffins ₹40 (veg)", bold: true }], { value: "https://vyapaarmate.com/b/sri-sai-tiffins", size: 300, after: [{ text: "Order ahead", center: true }] });
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf.endsWith("%%EOF")).toBe(true);
    expect(pdf).toContain("(Sri Sai Tiffins Rs.40 \\(veg\\)) Tj");
    expect(pdf).toContain("(Order ahead) Tj");
    expect((pdf.match(/ re f/g) ?? []).length).toBeGreaterThan(100);
    expect(pdfText("శ్రీ Sai")).toBe(" Sai");
  });

  it("quotes CSV cells that need it", () => {
    expect(csv([["Order", "Customer"], [12, 'Rao, "Kavya"']])).toBe('Order,Customer\n12,"Rao, ""Kavya"""');
  });
});

describe("team", () => {
  it("shows people from the team API in the board's words", () => {
    expect(shown({ id: "a1", name: "Venkata", phone: "9849012345", role: "Owner", lastActive: null, you: true })).toEqual({
      id: "a1",
      name: "Venkata (you)",
      contact: "+91 98490 12345",
      role: "Owner",
      uses: "Phone app, console",
      last: "Invited, not joined yet",
    });
    expect(shown({ id: "a2", name: "Lakshmi", phone: null, role: "Cashier", lastActive: Date.parse("2026-12-07T07:11:00Z"), you: false })).toMatchObject({ contact: "", uses: "Counter screen", last: "7 Dec, 12:41 pm" });
    expect(shown({ id: "a3", name: "Meena", phone: null, email: "meena@example.com", role: "Cashier", lastActive: null, you: false }).contact).toBe("meena@example.com");
  });
});

describe("signed-in devices", () => {
  it("names each device and says when it was last used, in India's time", () => {
    const now = Date.parse("2026-12-07T17:30:00Z"); // 11:00 pm IST
    expect(deviceTitle({ current: true, kind: "web" })).toBe("This phone");
    expect(deviceTitle({ current: false, kind: "app" })).toBe("Phone app");
    expect(deviceTitle({ current: false, kind: "web" })).toBe("Website");
    expect(lastUsed({ current: true, lastSeen: 0 }, now)).toBe("In use now");
    expect(lastUsed({ current: false, lastSeen: Date.parse("2026-12-07T03:32:00Z") }, now)).toBe("Last used today 9:02 am");
    expect(lastUsed({ current: false, lastSeen: Date.parse("2026-12-06T10:00:00Z") }, now)).toBe("Last used yesterday 3:30 pm");
    expect(lastUsed({ current: false, lastSeen: Date.parse("2026-11-30T10:00:00Z") }, now)).toBe("Last used 30 Nov, 3:30 pm");
  });
});

describe("kept on the phone", () => {
  it("keeps answers between launches, and changes made before loading win", async () => {
    await AsyncStorage.setItem("test.kept", JSON.stringify({ a: 1, b: 1 }));
    const store = createKept("test.kept", { a: 0, b: 0, c: 0 });
    store.set({ b: 2 });
    await store.load();
    expect(store.get()).toEqual({ a: 1, b: 2, c: 0 });
    store.set((cur) => ({ c: cur.a + 1 }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(JSON.parse((await AsyncStorage.getItem("test.kept")) ?? "{}")).toEqual({ a: 1, b: 2, c: 2 });
  });
});

describe("another business for the same owner", () => {
  it("starts from who the owner is, with the open business's number when the account has none", () => {
    // While codes go by email, an owner's account can have no mobile number at all.
    const byEmail = anotherBusinessAnswers({ name: "Shankar Narayan", phone: null, email: "shankar@example.com" }, "9849012345");
    expect(byEmail).toMatchObject({ owner: "Shankar Narayan", phone: "98490 12345", email: "shankar@example.com", another: true, adult: true, agree: true, phoneOk: true, emailOk: true });
    expect(byEmail).toMatchObject({ shopId: null, submittedAt: null, review: "none", shopName: "", fssai: "", fssaiTo: "" });
    expect(anotherBusinessAnswers({ name: "Ravi", phone: "9000000101", email: null }, "9849012345").phone).toBe("90000 00101");
    expect(anotherBusinessAnswers({ name: "Ravi", phone: null, email: "ravi@example.com" }).phone).toBe("");
    expect(registerArgs({ ...DEMO_JOIN, ...byEmail, shopName: "Mr Tiffins" }).phone).toBe("9849012345");
  });

  it("asks for the shop's mobile on step 3 for another business, or when no good number is known", () => {
    expect(asksShopPhone({ ...REAL_JOIN, another: true, phone: "98490 12345" })).toBe(true);
    expect(asksShopPhone({ ...REAL_JOIN, phone: "" })).toBe(true);
    expect(asksShopPhone({ ...REAL_JOIN, phone: "12345" })).toBe(true);
    expect(asksShopPhone({ ...REAL_JOIN, phone: "98490 12345" })).toBe(false);
    // Fixing a business already sent does not send the number again.
    expect(asksShopPhone({ ...REAL_JOIN, another: true, phone: "", shopId: "s_mr" })).toBe(false);
  });
});

describe("step 2 codes", () => {
  it("moves on once the last code needed is verified", () => {
    expect(codesVerified({ phoneOk: false, emailOk: true }, true)).toBe(true);
    expect(codesVerified({ phoneOk: false, emailOk: false }, true)).toBe(false);
    expect(codesVerified({ phoneOk: true, emailOk: false }, false)).toBe(false);
    expect(codesVerified({ phoneOk: false, emailOk: true }, false)).toBe(false);
    expect(codesVerified({ phoneOk: true, emailOk: true }, false)).toBe(true);
  });
});
