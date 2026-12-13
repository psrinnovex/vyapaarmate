import {
  emptyWorld,
  istDay,
  type Category,
  type Customer,
  type DayStat,
  type Item,
  type Message,
  type Offer,
  type Order,
  type OrderStatus,
  type Payment,
  type Shop,
  type Ticket,
  type World
} from "./model";

/**
 * Sample shops for the demo. Names, numbers, UPI IDs and licence numbers are invented:
 * "@demo" is not a real UPI handle, so nothing here can receive money.
 */

const MIN = 60_000;
const rs = (rupees: number) => Math.round(rupees * 100);

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type ShopSeed = Omit<Shop, "createdAt" | "reviewNote" | "open" | "status"> & { status?: Shop["status"]; open?: boolean };

const shopSeeds: ShopSeed[] = [
  {
    id: "s_sai",
    slug: "sri-sai-tiffins",
    name: "Sri Sai Tiffins",
    local: "శ్రీ సాయి టిఫిన్స్",
    script: "te",
    kind: "tiffin",
    tagline: "Idli, dosa and filter coffee since the morning bus",
    area: "Benz Circle",
    city: "Vijayawada",
    geo: { lat: 16.4995, lng: 80.6564 },
    reachKm: 10,
    state: "Andhra Pradesh",
    phone: "9000000101",
    upi: "srisaitiffins@demo",
    hours: "6:30 am to 10:30 pm",
    plan: "PRO",
    owner: "Venkata Ramana",
    legalName: "Sri Sai Tiffins (Proprietor: Venkata Ramana)",
    address: "Shop 4, Benz Circle Road, Vijayawada, Andhra Pradesh 520010",
    gstin: "37ABCDE1234F1ZZ",
    fssai: "10019022000123",
    gstBps: 500,
    prepMinutes: 12,
    delivery: false,
    deliveryFee: 0
  },
  {
    id: "s_glow",
    slug: "glow-salon",
    name: "Glow Salon",
    local: "ಗ್ಲೋ ಸಲೂನ್",
    script: "kn",
    kind: "salon",
    tagline: "Haircuts, spa and bridal trials by appointment",
    area: "Indiranagar",
    city: "Bengaluru",
    geo: { lat: 12.9719, lng: 77.6412 },
    reachKm: 10,
    state: "Karnataka",
    phone: "9000000102",
    upi: "glowsalon@demo",
    hours: "10:00 am to 8:30 pm",
    plan: "PRO",
    owner: "Kavitha Shetty",
    legalName: "Glow Salon (Proprietor: Kavitha Shetty)",
    address: "12th Main Road, HAL 2nd Stage, Indiranagar, Bengaluru, Karnataka 560038",
    gstin: "",
    fssai: "",
    gstBps: 0,
    prepMinutes: 30,
    delivery: false,
    deliveryFee: 0
  },
  {
    id: "s_anna",
    slug: "annapurna-kirana",
    name: "Annapurna Kirana",
    local: "अन्नपूर्णा किराना",
    script: "hi",
    kind: "kirana",
    tagline: "Daily groceries packed while you finish your tea",
    area: "HSR Layout",
    city: "Bengaluru",
    geo: { lat: 12.9116, lng: 77.6474 },
    reachKm: 10,
    state: "Karnataka",
    phone: "9000000103",
    upi: "annapurnakirana@demo",
    hours: "7:00 am to 10:00 pm",
    plan: "GROWTH",
    owner: "Rakesh Agarwal",
    legalName: "Annapurna Kirana (Proprietor: Rakesh Agarwal)",
    address: "27th Main Road, Sector 2, HSR Layout, Bengaluru, Karnataka 560102",
    gstin: "29ABCDE1234F1ZW",
    fssai: "",
    gstBps: 0,
    prepMinutes: 15,
    delivery: true,
    deliveryFee: rs(20)
  },
  {
    id: "s_bakes",
    slug: "fresh-bakes",
    name: "Fresh Bakes",
    local: "ಫ್ರೆಶ್ ಬೇಕ್ಸ್",
    script: "kn",
    kind: "bakery",
    tagline: "Puffs out of the oven at 11 and 4",
    area: "Jayanagar",
    city: "Bengaluru",
    geo: { lat: 12.9308, lng: 77.5838 },
    reachKm: 10,
    state: "Karnataka",
    phone: "9000000104",
    upi: "freshbakes@demo",
    hours: "8:00 am to 9:30 pm",
    plan: "GROWTH",
    owner: "Joseph D'Souza",
    legalName: "Fresh Bakes (Proprietor: Joseph D'Souza)",
    address: "11th Main Road, 4th Block, Jayanagar, Bengaluru, Karnataka 560011",
    gstin: "",
    fssai: "21222008000456",
    gstBps: 0,
    prepMinutes: 10,
    delivery: false,
    deliveryFee: 0
  },
  {
    id: "s_care",
    slug: "care-clinic",
    name: "Care Clinic",
    local: "కేర్ క్లినిక్",
    script: "te",
    kind: "clinic",
    tagline: "Book a consultation slot instead of waiting in line",
    area: "Brodipet",
    city: "Guntur",
    geo: { lat: 16.3008, lng: 80.4428 },
    reachKm: 10,
    state: "Andhra Pradesh",
    phone: "9000000105",
    upi: "careclinic@demo",
    hours: "9:00 am to 1:00 pm, 5:00 pm to 8:00 pm",
    plan: "GROWTH",
    owner: "Dr. Sameera Shaik",
    legalName: "Care Clinic (Proprietor: Dr. Sameera Shaik)",
    address: "4th Line, Brodipet, Guntur, Andhra Pradesh 522002",
    gstin: "",
    fssai: "",
    gstBps: 0,
    prepMinutes: 15,
    delivery: false,
    deliveryFee: 0
  },
  {
    id: "s_spice",
    slug: "spice-box",
    name: "Spice Box",
    local: "స్పైస్ బాక్స్",
    script: "te",
    kind: "kitchen",
    tagline: "Andhra biryani and curries from a delivery kitchen",
    area: "MVP Colony",
    city: "Visakhapatnam",
    geo: { lat: 17.7425, lng: 83.3389 },
    reachKm: 10,
    state: "Andhra Pradesh",
    phone: "9000000106",
    upi: "spicebox@demo",
    hours: "11:30 am to 11:00 pm",
    plan: "PRO",
    owner: "Mohammed Irfan",
    legalName: "Spice Box Foods (Partner: Mohammed Irfan)",
    address: "Sector 6, MVP Colony, Visakhapatnam, Andhra Pradesh 530017",
    gstin: "37ABCDE1234F2ZY",
    fssai: "10120004000789",
    gstBps: 500,
    prepMinutes: 25,
    delivery: true,
    deliveryFee: rs(30)
  },
  {
    id: "s_lakshmi",
    slug: "lakshmi-tiffins",
    name: "Lakshmi Tiffins",
    local: "ಲಕ್ಷ್ಮಿ ಟಿಫಿನ್ಸ್",
    script: "kn",
    kind: "tiffin",
    tagline: "Thatte idli and benne dosa",
    area: "Malleshwaram",
    city: "Bengaluru",
    geo: { lat: 13.0035, lng: 77.5709 },
    reachKm: 10,
    state: "Karnataka",
    phone: "9000000107",
    upi: "lakshmitiffins@demo",
    hours: "7:00 am to 11:30 am, 4:30 pm to 9:00 pm",
    plan: "GROWTH",
    owner: "Lakshmi Narayan",
    legalName: "Lakshmi Tiffins (Proprietor: Lakshmi Narayan)",
    address: "8th Cross, Malleshwaram, Bengaluru, Karnataka 560003",
    gstin: "",
    fssai: "21223008000999",
    gstBps: 0,
    prepMinutes: 10,
    delivery: false,
    deliveryFee: 0,
    status: "PENDING",
    open: false
  }
];

type ItemSeed = [name: string, rupees: number, extra?: { food?: Item["food"]; minutes?: number; stock?: number; off?: boolean }];

const catalog: Record<string, Record<string, ItemSeed[]>> = {
  s_sai: {
    Tiffins: [
      ["Idli (2)", 40, { food: "VEG" }],
      ["Masala dosa", 80, { food: "VEG", stock: 18 }],
      ["Plain dosa", 60, { food: "VEG" }],
      ["Pesarattu upma", 90, { food: "VEG" }],
      ["Medu vada (2)", 45, { food: "VEG" }],
      ["Ven pongal", 60, { food: "VEG" }],
      ["Poori (3)", 70, { food: "VEG", off: true }]
    ],
    Drinks: [
      ["Filter coffee", 25, { food: "VEG" }],
      ["Ginger tea", 20, { food: "VEG" }]
    ]
  },
  s_glow: {
    Hair: [
      ["Haircut", 250, { minutes: 30 }],
      ["Beard trim", 120, { minutes: 15 }],
      ["Hair spa", 900, { minutes: 60 }]
    ],
    Skin: [
      ["Facial", 1200, { minutes: 60 }],
      ["Threading", 60, { minutes: 10 }],
      ["Bridal trial", 2500, { minutes: 120 }]
    ]
  },
  s_anna: {
    Staples: [
      ["Sona masoori rice 5 kg", 340],
      ["Toor dal 1 kg", 165],
      ["Whole wheat atta 5 kg", 260],
      ["Sugar 1 kg", 48]
    ],
    "Oil and dairy": [
      ["Sunflower oil 1 L", 155],
      ["Milk 500 ml", 28, { stock: 24 }],
      ["Curd 400 g", 35, { stock: 12 }]
    ]
  },
  s_bakes: {
    "Fresh today": [
      ["Veg puff", 25, { food: "VEG", stock: 30 }],
      ["Egg puff", 30, { food: "EGG", stock: 20 }],
      ["Honey cake", 40, { food: "EGG" }],
      ["Bread 400 g", 45, { food: "VEG" }]
    ],
    Cakes: [
      ["Black forest 500 g", 450, { food: "EGG" }],
      ["Eggless pineapple 500 g", 480, { food: "VEG" }]
    ]
  },
  s_care: {
    Consultations: [
      ["General consultation", 300, { minutes: 15 }],
      ["Follow-up visit", 150, { minutes: 10 }],
      ["Diet consultation", 500, { minutes: 30 }]
    ],
    Checks: [["Blood pressure check", 50, { minutes: 10 }]]
  },
  s_spice: {
    Biryani: [
      ["Chicken dum biryani", 220, { food: "NON_VEG" }],
      ["Veg biryani", 180, { food: "VEG" }],
      ["Egg biryani", 190, { food: "EGG" }]
    ],
    Curries: [
      ["Gongura chicken", 260, { food: "NON_VEG" }],
      ["Paneer butter masala", 210, { food: "VEG" }],
      ["Curd rice", 90, { food: "VEG" }]
    ]
  },
  s_lakshmi: {
    Tiffins: [
      ["Thatte idli", 45, { food: "VEG" }],
      ["Benne dosa", 85, { food: "VEG" }]
    ]
  }
};

const people = [
  ["Ramesh Kumar", "9000001001"],
  ["Priya Sharma", "9000001002"],
  ["Anil Reddy", "9000001003"],
  ["Fathima Begum", "9000001004"],
  ["Suresh Naidu", "9000001005"],
  ["Lakshmi Prasanna", "9000001006"],
  ["Arjun Menon", "9000001007"],
  ["Kavya Rao", "9000001008"],
  ["Mohammed Zaid", "9000001009"],
  ["Deepa Nair", "9000001010"],
  ["Venkat Rao", "9000001011"],
  ["Sneha Gowda", "9000001012"],
  ["Rahul Verma", "9000001013"],
  ["Mary Thomas", "9000001014"]
] as const;

export const DEMO_OWNER_SHOP = "s_sai";

export function seedWorld(now: number): World {
  const rand = mulberry32(20261126);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const world = emptyWorld();

  for (const seed of shopSeeds) {
    const { status, open, ...rest } = seed;
    world.shops[seed.id] = {
      ...rest,
      status: status ?? "APPROVED",
      open: open ?? true,
      createdAt: now - (status === "PENDING" ? 26 * MIN : 40 * 24 * 60 * MIN),
      reviewNote: ""
    };
    let sort = 0;
    for (const [categoryName, items] of Object.entries(catalog[seed.id] ?? {})) {
      const category: Category = { id: `k_${seed.id}_${sort}`, shopId: seed.id, name: categoryName, sort: sort++ };
      world.categories[category.id] = category;
      items.forEach(([name, price, extra], index) => {
        const item: Item = {
          id: `i_${seed.id}_${category.sort}_${index}`,
          shopId: seed.id,
          categoryId: category.id,
          name,
          price: rs(price),
          available: !extra?.off,
          stock: extra?.stock ?? null,
          sold: 0
        };
        if (extra?.food) item.food = extra.food;
        if (extra?.minutes) item.minutes = extra.minutes;
        world.items[item.id] = item;
      });
    }
  }

  const offers: Offer[] = [
    { id: "f_sai_1", shopId: "s_sai", code: "TIFFIN10", title: "10% off breakfast for regulars", percent: 10, minOrder: rs(150), active: true, uses: 23 },
    { id: "f_sai_2", shopId: "s_sai", code: "RAINYDAY", title: "15% off on rainy evenings", percent: 15, minOrder: rs(200), active: false, uses: 9 },
    { id: "f_spice_1", shopId: "s_spice", code: "BIRYANI15", title: "15% off family biryani orders", percent: 15, minOrder: rs(400), active: true, uses: 41 },
    { id: "f_glow_1", shopId: "s_glow", code: "FIRSTGLOW", title: "20% off your first visit", percent: 20, minOrder: rs(500), active: true, uses: 12 }
  ];
  for (const offer of offers) world.offers[offer.id] = offer;

  // Customers and today's orders for each open shop. The demo owner's shop is the busiest.
  const plan: Record<string, { count: number; window: number }> = {
    s_sai: { count: 17, window: 300 },
    s_glow: { count: 6, window: 360 },
    s_anna: { count: 8, window: 300 },
    s_bakes: { count: 7, window: 300 },
    s_care: { count: 5, window: 240 },
    s_spice: { count: 9, window: 300 }
  };

  for (const [shopId, { count, window }] of Object.entries(plan)) {
    const shop = world.shops[shopId];
    const shopItems = Object.values(world.items).filter((i) => i.shopId === shopId && i.available);
    const customers: Customer[] = people.slice(0, shopId === "s_sai" ? 14 : 8).map(([name, phone], index) => {
      const visits = 1 + Math.floor(rand() * (shopId === "s_sai" ? 22 : 9));
      const customer: Customer = {
        id: `c_${shopId}_${index}`,
        shopId,
        name,
        phone,
        updates: index % 5 !== 3,
        offers: index % 3 !== 2,
        orders: visits,
        spent: visits * rs(90 + Math.floor(rand() * 160)),
        firstAt: now - (20 + Math.floor(rand() * 200)) * 24 * 60 * MIN,
        lastAt: now - (1 + Math.floor(rand() * 9)) * 24 * 60 * MIN
      };
      world.customers[customer.id] = customer;
      return customer;
    });

    for (let n = 0; n < count; n++) {
      const fromEnd = count - 1 - n;
      // The newest orders sit at the top of the counter: two new, one preparing, one ready.
      const age = fromEnd === 0 ? 1.2 : fromEnd === 1 ? 3.5 : fromEnd === 2 ? 9 : fromEnd === 3 ? 16 : 20 + ((window - 20) * fromEnd) / count;
      const createdAt = now - Math.round(age * MIN);
      const status: OrderStatus =
        shopId !== "s_sai"
          ? fromEnd === 0
            ? "NEW"
            : fromEnd === 1
              ? "ACCEPTED"
              : "DELIVERED"
          : fromEnd <= 1
            ? "NEW"
            : fromEnd === 2
              ? "PREPARING"
              : fromEnd === 3
                ? "READY"
                : fromEnd === 7
                  ? "CANCELLED"
                  : "DELIVERED";
      const customer = customers[(n * 5 + 3) % customers.length];
      const lineCount = 1 + Math.floor(rand() * (shop.kind === "salon" || shop.kind === "clinic" ? 1 : 3));
      const chosen = new Map<string, number>();
      for (let l = 0; l < lineCount; l++) {
        const item = pick(shopItems);
        chosen.set(item.id, (chosen.get(item.id) ?? 0) + (shop.kind === "salon" || shop.kind === "clinic" ? 1 : 1 + Math.floor(rand() * 2)));
      }
      const lines = [...chosen.entries()].map(([itemId, qty]) => {
        const item = world.items[itemId];
        item.sold += qty;
        return { itemId, name: item.name, qty, price: item.price };
      });
      const subtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
      const gst = Math.round((subtotal * shop.gstBps) / 10000);
      const type = shop.kind === "salon" || shop.kind === "clinic" ? "SERVICE_AT_LOCATION" : shop.delivery && n % 3 === 0 ? "DELIVERY" : shop.kind === "tiffin" && n % 4 === 1 ? "DINE_IN" : "PICKUP";
      const deliveryFee = type === "DELIVERY" ? shop.deliveryFee : 0;
      const total = subtotal + gst + deliveryFee;
      const cash = n % 6 === 5;
      const paid = status === "DELIVERED" || ((status === "PREPARING" || status === "READY" || status === "ACCEPTED") && !cash) || (status === "NEW" && fromEnd === 1);
      const steps: Order["steps"] = [{ status: "NEW", at: createdAt }];
      const flow: OrderStatus[] = status === "CANCELLED" ? ["CANCELLED"] : (["ACCEPTED", "PREPARING", "READY", "DELIVERED"] as OrderStatus[]).slice(0, ["NEW", "ACCEPTED", "PREPARING", "READY", "DELIVERED"].indexOf(status));
      flow.forEach((s, i) => steps.push({ status: s, at: Math.min(now - 20_000, createdAt + (i + 1) * 3 * MIN) }));
      const order: Order = {
        id: `o_${shopId}_${n}`,
        shopId,
        token: 101 + n,
        publicToken: `${shopId.slice(2)}${n}x${(createdAt % 100000).toString(36)}`,
        customerId: customer.id,
        customer: customer.name,
        phone: customer.phone,
        type,
        lines,
        subtotal,
        discount: 0,
        gst,
        deliveryFee,
        total,
        offerCode: "",
        status,
        pay: status === "CANCELLED" ? "REFUNDED" : paid ? "COMPLETED" : "PENDING",
        method: cash ? "CASH" : "UPI",
        note: n === 3 && shopId === "s_sai" ? "Less oil, extra chutney" : "",
        slot: type === "SERVICE_AT_LOCATION" ? createdAt + 90 * MIN : null,
        steps,
        cancelReason: status === "CANCELLED" ? "Customer changed plans" : "",
        createdAt,
        updatedAt: steps[steps.length - 1].at
      };
      world.orders[order.id] = order;
      if (order.pay !== "PENDING") {
        const payment: Payment = {
          id: `p_${order.id}`,
          shopId,
          orderId: order.id,
          token: order.token,
          amount: total,
          method: order.method,
          status: order.pay === "REFUNDED" ? "REFUNDED" : "COMPLETED",
          ref: order.method === "UPI" ? `DEMO${String(createdAt).slice(-8)}` : "Cash at counter",
          payer: customer.name,
          at: createdAt + MIN
        };
        world.payments[payment.id] = payment;
      }
      if (customer.updates && status !== "NEW") {
        const message: Message = {
          id: `m_${order.id}`,
          shopId,
          customerId: customer.id,
          orderId: order.id,
          kind: "update",
          text:
            status === "DELIVERED"
              ? `${shop.name}: order #${order.token} is complete. Thank you.`
              : status === "CANCELLED"
                ? `${shop.name}: order #${order.token} was cancelled (Customer changed plans). Any UPI payment will be refunded.`
                : `${shop.name}: we got order #${order.token}. It will be ready in about ${shop.prepMinutes} minutes.`,
          status: "DELIVERED",
          at: steps[steps.length - 1].at
        };
        world.messages[message.id] = message;
      }
    }
  }

  // Seven earlier days per open shop, for reports and tips.
  for (const shop of Object.values(world.shops)) {
    if (shop.status !== "APPROVED") continue;
    const base = plan[shop.id]?.count ?? 5;
    const shopItems = Object.values(world.items).filter((i) => i.shopId === shop.id);
    for (let d = 7; d >= 1; d--) {
      const at = now - d * 24 * 60 * MIN;
      const weekend = [0, 6].includes(new Date(at + 330 * MIN).getUTCDay());
      const orders = Math.round(base * (2.6 + rand() * 1.2) * (weekend ? 1.35 : 1));
      const hours = Array.from({ length: 24 }, (_, h) => {
        const breakfast = shop.kind === "tiffin" ? Math.exp(-((h - 8.5) ** 2) / 3) * 1.6 + Math.exp(-((h - 19.5) ** 2) / 2.5) * 0.8 : 0;
        const meals = shop.kind === "kitchen" ? Math.exp(-((h - 13) ** 2) / 2) + Math.exp(-((h - 20.5) ** 2) / 2) * 1.3 : 0;
        const day = shop.kind === "salon" || shop.kind === "clinic" || shop.kind === "kirana" || shop.kind === "bakery" ? Math.exp(-((h - 11) ** 2) / 8) + Math.exp(-((h - 18) ** 2) / 4) : 0;
        return breakfast + meals + day;
      });
      const totalWeight = hours.reduce((a, b) => a + b, 0) || 1;
      const hourCounts = hours.map((w) => Math.round((w / totalWeight) * orders));
      const avg = shopItems.reduce((s, i) => s + i.price, 0) / Math.max(1, shopItems.length);
      const stat: DayStat = {
        shopId: shop.id,
        day: istDay(at),
        orders,
        sales: Math.round((orders * avg * (1.4 + rand() * 0.5)) / 100) * 100,
        topItem: shop.id === "s_sai" ? (d % 3 === 0 ? "Idli (2)" : "Masala dosa") : pick(shopItems).name,
        soldOutAt: shop.id === "s_sai" && d % 2 === 1 ? ["11:10 am", "11:35 am", "10:50 am", "11:20 am"][d % 4] : null,
        hours: hourCounts
      };
      world.history.push(stat);
    }
  }

  const tickets: Ticket[] = [
    { id: "t_1", shopId: "s_anna", from: "Rakesh Agarwal", subject: "Customer paid twice by UPI for one order", priority: "HIGH", status: "OPEN", at: now - 42 * MIN },
    { id: "t_2", shopId: "s_glow", from: "Kavitha Shetty", subject: "How do I block Sunday slots?", priority: "LOW", status: "WAITING", at: now - 3 * 60 * MIN },
    { id: "t_3", shopId: "s_spice", from: "Mohammed Irfan", subject: "WhatsApp template for delivery delays", priority: "MEDIUM", status: "OPEN", at: now - 90 * MIN }
  ];
  for (const ticket of tickets) world.tickets[ticket.id] = ticket;

  // Keep the counter honest: an item with stock left must be available.
  for (const item of Object.values(world.items)) {
    if (item.stock !== null && item.stock <= 0) {
      item.stock = 0;
      item.available = false;
    }
  }

  return world;
}
