import { crashIssues, guardErrors } from "./crash-guard";

describe("guardErrors", () => {
  const setup = (started: boolean) => {
    const calls: { error: unknown; fatal?: boolean }[] = [];
    const reported: { error: unknown; fatal: boolean }[] = [];
    let told = 0;
    const handler = guardErrors((error, fatal) => void calls.push({ error, fatal }), {
      started: () => started,
      report: (error, fatal) => void reported.push({ error, fatal }),
      told: () => void (told += 1),
    });
    return { handler, calls, reported, told: () => told };
  };

  it("keeps the app open when a tap or timer fails once it is running", () => {
    const { handler, calls, reported, told } = setup(true);
    const error = new TypeError("undefined is not a function");
    handler(error, true);
    expect(reported).toEqual([{ error, fatal: true }]);
    expect(calls).toEqual([{ error, fatal: false }]);
    expect(told()).toBe(1);
  });

  it("leaves a failure while the app is still starting as it was", () => {
    const { handler, calls, told } = setup(false);
    const error = new Error("bundle broke");
    handler(error, true);
    expect(calls).toEqual([{ error, fatal: true }]);
    expect(told()).toBe(0);
  });

  it("reports errors that were never fatal without a notice", () => {
    const { handler, calls, reported, told } = setup(true);
    handler("soft", false);
    expect(reported).toEqual([{ error: "soft", fatal: false }]);
    expect(calls).toEqual([{ error: "soft", fatal: false }]);
    expect(told()).toBe(0);
  });

  it("still hands the error on when reporting itself fails", () => {
    const calls: unknown[] = [];
    const handler = guardErrors((error) => void calls.push(error), {
      started: () => true,
      report: () => {
        throw new Error("reporter broke");
      },
      told: () => undefined,
    });
    expect(() => handler(new Error("x"), true)).not.toThrow();
    expect(calls).toHaveLength(1);
  });
});

describe("crashIssues", () => {
  it("turns a saved Android crash into one issue with its stack", () => {
    const java = JSON.stringify({ kind: "java", at: 1797588498000, thread: "main", trace: "com.facebook.react.common.JavascriptException: TypeError: Cannot read property 'map' of undefined\n    at Counter (index.android.bundle:1:2)" });
    const issues = crashIssues(java, null);
    expect(issues).toHaveLength(1);
    expect(issues[0].kind).toBe("error");
    expect(issues[0].message).toBe("Android crash: TypeError: Cannot read property 'map' of undefined");
    expect(issues[0].detail).toContain("at Counter");
  });

  it("names freezes, native crashes and low memory in plain words", () => {
    const exits = JSON.stringify([
      { kind: "anr", at: 1, description: "Input dispatching timed out", trace: "\"main\" prio=5" },
      { kind: "native", at: 2, description: "crash", trace: "" },
      { kind: "memory", at: 3, description: "", trace: "" },
    ]);
    const messages = crashIssues(null, exits).map((i) => i.message);
    expect(messages).toEqual([
      "Android closed the app because it stopped answering: Input dispatching timed out",
      "Android native crash: crash",
      "Android closed the app while it was open, the phone ran out of memory",
    ]);
  });

  it("ignores files it can't read", () => {
    expect(crashIssues("not json", "{broken")).toEqual([]);
    expect(crashIssues(null, null)).toEqual([]);
  });
});
