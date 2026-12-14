import { createElement, Fragment } from "react";
import { pinned, splitPinned } from "./pinned";

function Bar() {
  return null;
}
pinned(Bar);
function Other() {
  return null;
}

describe("a screen's pinned head", () => {
  it("takes the first child when it asked to stay at the top", () => {
    const { head, rest } = splitPinned([createElement(Bar, { key: "b" }), createElement(Other, { key: "o" }), "text"]);
    expect(head && typeof head === "object" && "type" in head ? head.type : null).toBe(Bar);
    expect(rest).toHaveLength(2);
  });
  it("leaves screens without one as they are", () => {
    expect(splitPinned([createElement(Other, { key: "o" }), createElement(Bar, { key: "b" })]).head).toBeNull();
    expect(splitPinned(createElement(Fragment, null, createElement(Bar))).head).toBeNull();
    expect(splitPinned(null)).toEqual({ head: null, rest: [] });
  });
  it("skips empty slots before the head", () => {
    expect(splitPinned([null, false, createElement(Bar, { key: "b" })]).head).not.toBeNull();
  });
});
