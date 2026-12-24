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
    /** A kind turns its chip on; words (`q`) search the dishes. */
    search: (kind?: string, q?: string) => href(kind ? `/(customer)/(tabs)/search?kind=${seg(kind)}` : q ? `/(customer)/(tabs)/search?q=${seg(q)}` : "/(customer)/(tabs)/search"),
    scan: href("/(customer)/(tabs)/scan"),
    orders: href("/(customer)/(tabs)/orders"),
    account: href("/(customer)/(tabs)/account"),
    notifications: href("/(customer)/alerts"),
    location: href("/(customer)/location"),
    /** C01 shop (and C03 services) by the shop's link name. */
    shop: (slug: string) => href(`/(customer)/shop/${seg(slug)}`),
    /** C05 cart, optionally starting from a past order. */
    cart: (reorder?: string) => href(reorder ? `/(customer)/cart?reorder=${seg(reorder)}` : "/(customer)/cart"),
    /** C12 track, by the order's public token (or its id when signed in). */
    track: (key: string) => href(`/(customer)/track/${seg(key)}`),
    signIn: href("/(customer)/sign-in"),
    /** C18 with "add your phone" (after an email sign-in), C18b email, the code (C07 for sign-in, sign-up, delete), C19 sign-up. */
    addPhone: href("/(customer)/sign-in?add=phone"),
    signInEmail: href("/(customer)/sign-in/email"),
    signInCode: href("/(customer)/sign-in/code"),
    signUp: href("/(customer)/sign-up"),
    /** C20 ask for a reset link, C20b choose a new password (the email link's path: /reset-password/new?token=...). */
    resetPassword: (email?: string) => href(email ? `/(customer)/reset-password?email=${seg(email)}` : "/(customer)/reset-password"),
    newPassword: (email?: string) => href(email ? `/(customer)/reset-password/new?email=${seg(email)}` : "/(customer)/reset-password/new"),
    /** C22 bookings (Orders tab), C23 saved shops (Account tab). */
    bookings: href("/(customer)/(tabs)/orders/bookings"),
    saved: href("/(customer)/(tabs)/account/saved"),
    /** C26 privacy and consent, C27 my data, C28 delete, C29 settings, C30 help. */
    privacy: href("/(customer)/me/privacy"),
    myData: href("/(customer)/me/data"),
    deleteAccount: href("/(customer)/me/delete"),
    settings: href("/(customer)/me/settings"),
    help: href("/(customer)/me/help"),
    /** Help with one chat with support open (a tapped reply notification). */
    helpTicket: (id: string) => href(`/(customer)/me/help?ticket=${seg(id)}`),
    /** W21 privacy in short, and the legal pages: privacy, terms, refunds, complaints. */
    legal: href("/(customer)/legal"),
    legalDoc: (doc: "privacy" | "terms" | "refunds" | "complaints") => href(`/(customer)/legal/${doc}`),
    /** W26 offline with the last shop page saved on the phone. */
    offlineShop: (slug?: string) => href(slug ? `/(customer)/offline-shop?shop=${seg(slug)}` : "/(customer)/offline-shop"),
    /** CA02 welcome pages (first run), then CA03 language, CA04 location, CA05 updates with `first`. */
    welcome: href("/(customer)/intro"),
    language: (first?: boolean) => href(first ? "/(customer)/language?first=1" : "/(customer)/language"),
    /** CA14 tell me when VyapaarMate opens here. */
    waitingList: href("/(customer)/waiting-list"),
    locationFirst: href("/(customer)/location?first=1"),
    allowUpdates: (first?: boolean) => href(first ? "/(customer)/allow-updates?first=1" : "/(customer)/allow-updates"),
    /** CA10 update needed, CA11 offline. (CA02, CA09 and CA10 have their own names: the business app has /welcome, /notifications and /update.) */
    update: href("/(customer)/app-update"),
    offline: href("/(customer)/offline"),
    /** C02 item (a sheet over the shop). */
    item: (slug: string, item: string) => href(`/(customer)/shop/${seg(slug)}/item/${seg(item)}`),
    /** C04 pick a time (salons, clinics), optionally moving a booking. */
    book: (slug: string, reschedule?: string) => href(reschedule ? `/(customer)/shop/${seg(slug)}/book?reschedule=${seg(reschedule)}` : `/(customer)/shop/${seg(slug)}/book`),
    /** C31 clinic queue, C32 best time to come. */
    queue: (slug: string) => href(`/(customer)/shop/${seg(slug)}/queue`),
    bestTime: (slug: string) => href(`/(customer)/shop/${seg(slug)}/best-time`),
    /** C06 details, C07 code, C08 pay, C09 waiting for the UPI app, C10 payment failed. */
    checkout: href("/(customer)/checkout"),
    verify: href("/(customer)/checkout/verify"),
    pay: (order?: string) => href(order ? `/(customer)/checkout/pay?order=${seg(order)}` : "/(customer)/checkout/pay"),
    waiting: (order?: string, via?: "qr") => href(`/(customer)/checkout/waiting${order || via ? "?" : ""}${[order && `order=${seg(order)}`, via && `via=${via}`].filter(Boolean).join("&")}`),
    failed: href("/(customer)/checkout/failed"),
    /** C11 placed, C14 receipt, C15 cancel, C16 report, C17 rate: by the order's key. */
    placed: (key: string) => href(`/(customer)/track/${seg(key)}/placed`),
    receipt: (key: string) => href(`/(customer)/track/${seg(key)}/receipt`),
    cancel: (key: string) => href(`/(customer)/track/${seg(key)}/cancel`),
    report: (key: string) => href(`/(customer)/track/${seg(key)}/report`),
    rate: (key: string) => href(`/(customer)/track/${seg(key)}/rate`),
    /** C13 booking. */
    booking: (key: string) => href(`/(customer)/booking/${seg(key)}`),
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
    /** BA08 welcome, BA02b email sign-in, BA09 reset, BA03 choose shop, BA04 permissions, BA05 soundbox, BA06 changes waiting, BA07 update. */
    welcome: href("/(business)/welcome"),
    signInEmail: href("/(business)/sign-in?mode=email"),
    resetPassword: (email?: string, token?: string) => href(`/(business)/forgot-password${email || token ? `?${[email && `email=${seg(email)}`, token && `token=${seg(token)}`].filter(Boolean).join("&")}` : ""}`),
    chooseShop: href("/(business)/choose-shop"),
    permissions: href("/(business)/permissions"),
    /** The same BA04 page opened from More: Continue goes back there. */
    phonePermissions: href("/(business)/permissions?from=more"),
    soundbox: href("/(business)/soundbox"),
    changesWaiting: href("/(business)/changes-waiting"),
    update: href("/(business)/update"),
    /** B15 new order alert, B18 cancel and refund (a sheet over B17), B19 past orders. */
    newOrder: (id: string) => href(`/(business)/order/${seg(id)}/new`),
    cancelOrder: (id: string) => href(`/(business)/order/${seg(id)}/cancel`),
    pastOrders: href("/(business)/past-orders"),
    /** B20 bookings, B21 booking, B22 staff hours, B54 my bookings (salon). */
    bookings: href("/(business)/bookings"),
    booking: (id: string) => href(`/(business)/bookings/${seg(id)}`),
    staffHours: (who?: string) => href(`/(business)/staff-hours${who ? `?who=${seg(who)}` : ""}`),
    myBookings: href("/(business)/my-bookings"),
    /** B53 kitchen screen, B56 reception, B57 waiting room, B58 doctors, B59 staff PIN. */
    kitchen: href("/(business)/kitchen"),
    reception: href("/(business)/reception"),
    waitingRoom: href("/(business)/waiting-room"),
    doctors: href("/(business)/doctors"),
    staffPin: href("/(business)/staff-pin"),
    /** B27 payment. */
    payment: (id: string) => href(`/(business)/payment/${seg(id)}`),
    /** B24 item editor: an item id, or "new". */
    item: (id: string) => href(`/(business)/item/${seg(id)}`),
    /** B25 sections. */
    sections: href("/(business)/sections"),
    /** B28 payments to check. */
    paymentsCheck: href("/(business)/payments-check"),
    /** B29 bills and invoices. */
    bills: href("/(business)/bills"),
    /** B30 customers, B31 one customer. */
    customers: href("/(business)/customers"),
    customer: (id: string) => href(`/(business)/customers/${seg(id)}`),
    /** B32 offers, B33 new offer. */
    offers: href("/(business)/offers"),
    offerNew: href("/(business)/offers/new"),
    /** The same forms, filled in for a festival (src/screens/business/festival.tsx). */
    offerFor: (festival: string) => href(`/(business)/offers/new?festival=${seg(festival)}`),
    campaignFor: (festival: string) => href(`/(business)/campaigns/new?festival=${seg(festival)}`),
    /** B34 campaigns, B35 new campaign. */
    campaigns: href("/(business)/campaigns"),
    campaignNew: href("/(business)/campaigns/new"),
    /** B36 reports, B37 close the day, B38 tips, B39 alerts, B40 help. */
    reports: href("/(business)/reports"),
    closeDay: href("/(business)/close-day"),
    tips: href("/(business)/tips"),
    notifications: href("/(business)/notifications"),
    help: href("/(business)/help"),
    /** Help with one chat with support open (a tapped reply notification). */
    helpTicket: (id: string) => href(`/(business)/help?ticket=${seg(id)}`),
    /** Registering a new shop, B01 (register) to B13. */
    join: {
      verify: href("/(business)/register/verify"),
      shop: href("/(business)/register/shop"),
      /** BA11 the waiting list, for a shop where VyapaarMate isn't open yet. */
      waitingList: href("/(business)/register/waiting-list"),
      legal: href("/(business)/register/legal"),
      legalClinic: href("/(business)/register/legal-clinic"),
      bank: href("/(business)/register/bank"),
      documents: href("/(business)/register/documents"),
      plan: href("/(business)/register/plan"),
      /** B08 pay for a plan; from the console's plan pages with `plan` and `from: "plan"`, and a plan coupon's `coupon`. */
      pay: (q?: { plan?: "growth" | "pro"; from?: "plan"; cycle?: "year"; coupon?: string }) =>
        href(`/(business)/register/pay${q ? `?${Object.entries(q).filter(([, v]) => v).map(([k, v]) => `${k}=${seg(String(v))}`).join("&")}` : ""}`),
      paid: href("/(business)/register/paid"),
      failed: href("/(business)/register/failed"),
      agreements: href("/(business)/register/agreements"),
      waiting: href("/(business)/register/waiting"),
      changes: href("/(business)/register/changes"),
      ready: href("/(business)/register/ready"),
      menu: href("/(business)/register/menu"),
    },
    /** Settings B41 to B52, B60, B61. */
    settings: {
      profile: href("/(business)/settings/profile"),
      ordering: href("/(business)/settings/ordering"),
      tax: href("/(business)/settings/tax"),
      bank: href("/(business)/settings/bank"),
      whatsapp: href("/(business)/settings/whatsapp"),
      staff: href("/(business)/settings/staff"),
      qr: href("/(business)/settings/qr"),
      devices: href("/(business)/settings/devices"),
      sound: href("/(business)/settings/sound"),
      plan: href("/(business)/settings/plan"),
      changePlan: href("/(business)/settings/plan-change"),
      cancelPlan: href("/(business)/settings/plan-cancel"),
      privacy: href("/(business)/settings/privacy"),
      /** Delete my account: an owner's businesses close with it (server/deletion.ts). */
      deleteAccount: href("/(business)/settings/delete-account"),
      language: href("/(business)/settings/language"),
    },
    /** Mitra, the shop's assistant, AI1 to AI11. `today` opens AI10 for a clinic and AI11 for a salon. */
    mitra: {
      today: href("/(business)/mitra"),
      ask: href("/(business)/mitra/ask"),
      tip: href("/(business)/mitra/tip"),
      week: href("/(business)/mitra/week"),
      regulars: href("/(business)/mitra/regulars"),
      accuracy: href("/(business)/mitra/accuracy"),
      settings: href("/(business)/mitra/settings"),
      insights: href("/(business)/mitra/insights"),
      tests: href("/(business)/mitra/tests"),
      clinic: href("/(business)/mitra/clinic"),
      salon: href("/(business)/mitra/salon"),
    },
  },
} as const;
