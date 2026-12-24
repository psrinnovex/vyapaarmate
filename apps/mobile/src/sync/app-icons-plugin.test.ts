import { READY_ART } from "@shared/festivals";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { addAliases } = require("../../plugins/with-app-icons") as { addAliases: (manifest: unknown, identity: string) => unknown };

const name = (value: string) => ({ $: { "android:name": value } });
const filter = (action: string, category: string) => ({ action: [name(`android.intent.action.${action}`)], category: [name(`android.intent.category.${category}`)] });
type Alias = { $: Record<string, string>; "intent-filter": unknown[] };
const manifest = () => ({
  manifest: { application: [{ $: { "android:name": ".MainApplication" }, activity: [{ $: { "android:name": ".MainActivity", "android:exported": "true" }, "intent-filter": [filter("MAIN", "LAUNCHER"), filter("VIEW", "BROWSABLE")] }] as Alias[], "activity-alias": undefined as Alias[] | undefined }] },
});

describe("with-app-icons", () => {
  const made = manifest();
  addAliases(made, "com.example.app");
  const [app] = made.manifest.application;
  const aliases = app["activity-alias"]!;

  it("opens the app from exactly one icon, the everyday one", () => {
    expect(app.activity[0]["intent-filter"]).toEqual([filter("VIEW", "BROWSABLE")]);
    expect(aliases.filter((a) => a.$["android:enabled"] === "true").map((a) => a.$["android:name"])).toEqual(["com.example.app.Icon_everyday"]);
    for (const alias of aliases) {
      expect(alias.$["android:targetActivity"]).toBe(".MainActivity");
      expect(alias["intent-filter"]).toEqual([filter("MAIN", "LAUNCHER")]);
    }
  });

  it("has an icon for every festival theme", () => {
    expect(aliases.map((a) => a.$["android:name"]).slice(1)).toEqual(READY_ART.map((key) => `com.example.app.Icon_${key.replaceAll("-", "_")}`));
  });

  it("adds itself once, however many times prebuild runs", () => {
    const once = JSON.stringify(made);
    addAliases(made, "com.example.app");
    expect(JSON.stringify(made)).toBe(once);
  });
});
