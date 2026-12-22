import { entryFor, type EntryFacts } from "./entry";

const closed: EntryFacts = { known: true, open: false, loaded: true, account: null, answer: null };

describe("who comes in before launch", () => {
  it("waits for the team's settings and for who is signed in", () => {
    expect(entryFor({ ...closed, known: false, open: true })).toBe("asking");
    expect(entryFor({ ...closed, loaded: false })).toBe("asking");
  });
  it("lets everyone in once open", () => {
    expect(entryFor({ ...closed, open: true })).toBe("open");
    expect(entryFor({ ...closed, open: true, account: "a1", answer: { account: "a1", in: false } })).toBe("open");
  });
  it("lets in only who the server says", () => {
    expect(entryFor(closed)).toBe("shut");
    expect(entryFor({ ...closed, account: "a1" })).toBe("asking");
    expect(entryFor({ ...closed, account: "a1", answer: { account: "a1", in: true } })).toBe("open");
    expect(entryFor({ ...closed, account: "a1", answer: { account: "a1", in: false } })).toBe("shut");
  });
  it("asks again for another account", () => {
    expect(entryFor({ ...closed, account: "a2", answer: { account: "a1", in: true } })).toBe("asking");
  });
});
