import { dayStart, plannedFrom, READY_FESTIVALS, type Festival, type ReadyArt } from "@shared/festivals";
import { PLATFORM_DEFAULTS } from "@shared/platform";
import { homeIconStep, type HomeIcon } from "./home-icon";

const planned = (art: ReadyArt): Festival => ({ id: `f_${art}`, ...plannedFrom(READY_FESTIVALS.find((r) => r.art === art)!) });
const facts = (...festivals: Festival[]) => ({ ...PLATFORM_DEFAULTS, festivals });
const phone = (patch: Partial<HomeIcon> = {}): HomeIcon => ({ icons: ["holi", "dhanteras", "deepavali"], current: "", taken: "", refused: "", ...patch });
const noon = (date: string) => dayStart(date) + 12 * 3_600_000;

describe("the festival icon on the home screen", () => {
  const holi = planned("holi");

  it("is offered while the festival is on, and never put there without a yes", () => {
    expect(homeIconStep(phone(), facts(holi), noon("2027-03-10"))).toEqual({ want: "", offer: null, goBack: false });
    expect(homeIconStep(phone(), facts(holi), noon("2027-03-21"))).toEqual({ want: "", offer: holi, goBack: false });
  });

  it("stays while they took it and goes back after the festival", () => {
    const taken = phone({ taken: "f_holi", current: "holi" });
    expect(homeIconStep(taken, facts(holi), noon("2027-03-23"))).toEqual({ want: "holi", offer: null, goBack: false });
    expect(homeIconStep(taken, facts(holi), noon("2027-03-24"))).toEqual({ want: "", offer: null, goBack: true });
    // The team removed the festival.
    expect(homeIconStep(taken, facts(), noon("2027-03-23"))).toEqual({ want: "", offer: null, goBack: true });
  });

  it("asks once: no is no for that festival, and the next one asks again", () => {
    const refused = phone({ refused: "f_dhanteras" });
    const both = facts(planned("dhanteras"), planned("deepavali"));
    expect(homeIconStep(refused, both, noon("2027-10-27")).offer).toBeNull();
    expect(homeIconStep(refused, both, noon("2027-10-28")).offer?.id).toBe("f_deepavali");
  });

  it("offers only an icon this app was built with", () => {
    const uploaded = { ...holi, icons: { customer: "m_b1d54bbf098d41c3.1024x1024.0b5cad", business: null } };
    expect(homeIconStep(phone(), facts(uploaded), noon("2027-03-21")).offer).toBeNull();
    expect(homeIconStep(phone({ icons: ["deepavali"] }), facts(holi), noon("2027-03-21")).offer).toBeNull();
    expect(homeIconStep(phone({ icons: [] }), facts(holi), noon("2027-03-21")).offer).toBeNull();
  });
});
