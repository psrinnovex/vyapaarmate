import { routes } from "@/routes";
import { businessLanding } from "./landing";

test("after signing in, an owner whose shop waits for the team lands on the waiting screen, as when the app opens", () => {
  expect(businessLanding("PENDING", true)).toBe(routes.business.join.waiting);
  expect(businessLanding("REJECTED", false)).toBe(routes.business.join.waiting);
});

test("after signing in, a live shop opens the counter, with the permissions step the first time on this phone", () => {
  expect(businessLanding("APPROVED", true)).toBe(routes.business.counter);
  expect(businessLanding(undefined, true)).toBe(routes.business.counter);
  expect(businessLanding("APPROVED", false)).toBe(routes.business.permissions);
});
