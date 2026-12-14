import AsyncStorage from "@react-native-async-storage/async-storage";
import { forgetCustomer, getShopState, setCart, setCheckout, setProfile } from "./store";

jest.mock("@/sync", () => ({ prefs: { get: jest.fn(async () => null), set: jest.fn(), remove: jest.fn() } }));

test("signing out forgets who used this phone and keeps the cart and the last shop", async () => {
  getShopState();
  await new Promise((resolve) => setTimeout(resolve, 0));
  setCart({ shopId: "s1", lines: [{ itemId: "i1", qty: 2 }] as never });
  setCheckout({ name: "Asha", phone: "9876543210", email: "asha@example.com", address: "12 MG Road", held: "o9" });
  setProfile({ mine: ["o1", "o2"], lastShop: "s1" });

  forgetCustomer();

  const state = getShopState();
  expect(state.checkout).toMatchObject({ name: "", phone: "", address: "", held: null });
  expect(state.checkout.email).toBeUndefined();
  expect(state.profile.mine).toEqual([]);
  expect(state.verify).toBeNull();
  expect(state.profile.lastShop).toBe("s1");
  expect(state.cart.shopId).toBe("s1");

  const saved = (await AsyncStorage.getItem("vm.customer.v1")) ?? "";
  for (const gone of ["Asha", "9876543210", "asha@example.com", "MG Road", "o1"]) expect(saved).not.toContain(gone);
});
