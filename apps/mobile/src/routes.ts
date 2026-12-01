import type { Href } from "expo-router";

/**
 * Where screens live (expo-router files under src/app). Links use these so a screen can move
 * without hunting for strings. Screens not built yet open the "coming next" page (+not-found).
 * Add a route here when you add its file.
 */
const href = (path: string) => path as Href;
const seg = (value: string) => encodeURIComponent(value);

export const routes = {
  start: href("/"),
  customer: {
    home: href("/(customer)/(tabs)/home"),
    search: (kind?: string) => href(kind ? `/(customer)/(tabs)/search?kind=${seg(kind)}` : "/(customer)/(tabs)/search"),
    scan: href("/(customer)/(tabs)/scan"),
    orders: href("/(customer)/(tabs)/orders"),
    account: href("/(customer)/(tabs)/account"),
    notifications: href("/(customer)/notifications"),
    location: href("/(customer)/location"),
    /** C01 shop (and C03 services) by the shop's link name. */
    shop: (slug: string) => href(`/(customer)/shop/${seg(slug)}`),
    /** C05 cart, optionally starting from a past order. */
    cart: (reorder?: string) => href(reorder ? `/(customer)/cart?reorder=${seg(reorder)}` : "/(customer)/cart"),
    /** C12 track, by the order's public token (or its id when signed in). */
    track: (key: string) => href(`/(customer)/track/${seg(key)}`),
    signIn: href("/(customer)/sign-in"),
  },
  business: {
    signIn: href("/(business)/sign-in"),
    code: href("/(business)/code"),
    register: href("/(business)/register"),
    counter: href("/(business)/(tabs)/counter"),
    orders: href("/(business)/(tabs)/orders"),
    menu: href("/(business)/(tabs)/menu"),
    money: href("/(business)/(tabs)/money"),
    more: href("/(business)/(tabs)/more"),
    /** B17 order. */
    order: (id: string) => href(`/(business)/order/${seg(id)}`),
    /** B27 payment. */
    payment: (id: string) => href(`/(business)/payment/${seg(id)}`),
  },
} as const;
