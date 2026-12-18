import { processColor } from "react-native-reanimated";
import { washColor } from "./motion";

// Only the worklet runtime is mocked: Reanimated's own mock replaces its colour parsing, which is what this tests
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));

describe("the green wash", () => {
  // The tail of a 900 ms ease-out fade: values this small print as 1.58e-7, which Reanimated cannot read
  const fade = [1, 0.5, 0.01, 0.001, 0.0004, 5.639592796091719e-7, 1e-12, 0];

  it("gives Reanimated a colour it can read at every step of the fade", () => {
    for (const k of fade) expect(() => processColor(washColor(k))).not.toThrow();
  });

  it("starts at the full wash and ends clear", () => {
    expect(processColor(washColor(1))).toBe(processColor("rgba(30,201,38,0.28)"));
    expect(processColor(washColor(0))).toBe(processColor("rgba(30,201,38,0)"));
  });
});
