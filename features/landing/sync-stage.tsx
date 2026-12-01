"use client";

import { AnimatePresence, motion } from "framer-motion";
import { clsx } from "clsx";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Laptop, Smartphone, Store } from "lucide-react";
import { Button } from "@/ui/button";
import { LaptopFrame, PhoneFrame } from "@/ui/device";
import { Chip, FoodMark, LiveDot, Switch, syncWords, type LiveState } from "@/ui/kit";
import { Signboard } from "@/ui/brand";
import { Flash, SyncProvider, useClient, useSnapshot, useSyncEvents } from "@/features/sync/react";
import { resetDemo } from "@/features/sync/runtime";
import { inr } from "@/features/sync/format";
import { DEMO_OWNER_SHOP } from "@/features/sync/seed";
import type { Item, SyncEvent } from "@/features/sync/model";

const SHOWN = ["Masala dosa", "Idli (2)", "Medu vada (2)", "Poori (3)", "Filter coffee"];

export const deviceNames: Record<string, string> = {
  "owner-phone": "owner's phone",
  "counter-computer": "counter computer",
  "customer-phone": "a customer",
  "customer-web": "a customer",
  "owner-web": "owner's computer",
  "admin-web": "VyapaarMate team",
  vyapaarmate: "VyapaarMate",
  whatsapp: "WhatsApp"
};

function useShownItems() {
  const world = useSnapshot().world;
  return useMemo(() => {
    const all = Object.values(world.items).filter((i) => i.shopId === DEMO_OWNER_SHOP);
    return SHOWN.map((name) => all.find((i) => i.name === name)).filter(Boolean) as Item[];
  }, [world.items]);
}

/** Slower than real life on purpose, so the change can be watched travelling. */
function Latency({ ms }: { ms: [number, number] }) {
  const client = useClient();
  useEffect(() => client.setLatency(() => ms[0] + Math.random() * (ms[1] - ms[0])), [client, ms]);
  return null;
}

const phoneLatency: [number, number] = [160, 300];
const counterLatency: [number, number] = [120, 260];
const customerLatency: [number, number] = [220, 420];

export function SyncStage() {
  return (
    <section id="sync" aria-labelledby="sync-title" className="night relative overflow-hidden">
      <div className="mx-auto max-w-[1240px] px-4 py-20 sm:px-6 md:py-28">
        <h2 id="sync-title" className="max-w-4xl font-display text-[clamp(2.5rem,7vw,5rem)] font-[780] leading-[0.98] text-paper [font-stretch:96%] md:[font-stretch:106%]">
          Change it once. Every screen knows.
        </h2>
        <p className="mt-6 max-w-2xl text-[18px] leading-[1.6] text-night-muted">
          Mark something sold out on the owner&apos;s phone. The counter computer and every customer&apos;s menu change within a second, with no refresh. If the internet drops, the phone keeps the change and sends it when it is back. Try it: these three screens are live.
        </p>

        <div className="mt-12 grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:gap-10">
          <SyncProvider device="lab-phone">
            <Latency ms={phoneLatency} />
            <OwnerPhone />
          </SyncProvider>
          <div className="grid content-start gap-8 md:grid-cols-[minmax(0,1fr)_240px] lg:gap-8">
            <SyncProvider device="lab-counter">
              <Latency ms={counterLatency} />
              <CounterLaptop />
            </SyncProvider>
            <SyncProvider device="lab-customer">
              <Latency ms={customerLatency} />
              <CustomerPhone />
            </SyncProvider>
          </div>
        </div>

        <SyncProvider device="lab-counter">
          <EventTape />
        </SyncProvider>
      </div>
    </section>
  );
}

function DeviceLabel({ icon, name, state, pending }: { icon: ReactNode; name: string; state: LiveState; pending: number }) {
  return (
    <div className="mb-3 flex items-center gap-2.5 text-paper">
      <span className="text-night-muted">{icon}</span>
      <span className="font-display text-[17px] font-semibold [font-stretch:104%]">{name}</span>
      <span className="ml-auto flex items-center gap-2 text-[13px] text-night-muted">
        <LiveDot state={state} tone="night" />
        <span className="max-w-[180px] truncate">{syncWords(state, pending)}</span>
      </span>
    </div>
  );
}

function OwnerPhone() {
  const snap = useSnapshot();
  const client = useClient();
  const items = useShownItems();
  return (
    <div>
      <DeviceLabel icon={<Smartphone className="size-5" />} name="Owner's phone" state={snap.ready ? snap.status : "connecting"} pending={snap.pending.length} />
      <PhoneFrame tone="night" className="h-[560px] w-full max-w-[320px]" label="Owner's phone: menu and stock" time="1:05">
        <div className="absolute inset-0 flex flex-col px-4">
          <p className="pt-2 font-display text-[22px] font-bold [font-stretch:104%]">Menu and stock</p>
          <p className="text-[13px] text-smoke">Switch an item off when it runs out.</p>
          <ul className="mt-3 divide-y divide-rule">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-2 py-2.5">
                <FoodMark food={item.food} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{item.name}</span>
                  <span className="num text-[15px] text-smoke">{inr(item.price)}</span>
                </span>
                <Switch checked={item.available} onChange={(on) => client.mutate("item.available", { itemId: item.id, available: on })} label={`${item.name} available`} hideLabel />
              </li>
            ))}
          </ul>
          <div className="mt-auto pb-4">
            <AnimatePresence>
              {snap.pending.length > 0 && (
                <motion.p initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mb-2 rounded-[10px] bg-pending-wash px-3 py-2 text-[13px] font-semibold text-pending">
                  {snap.status === "offline" ? `${snap.pending.length} ${snap.pending.length === 1 ? "change" : "changes"} saved on this phone` : "Sending"}
                </motion.p>
              )}
            </AnimatePresence>
            <Switch checked={snap.status !== "offline"} onChange={(on) => client.setOnline(on)} label="Phone has internet" />
          </div>
        </div>
      </PhoneFrame>
      <p className="mt-3 max-w-[320px] text-[14px] text-night-muted">
        {snap.lastRoundTrip ? `Last change confirmed in ${snap.lastRoundTrip} ms on a simulated network.` : "Switch an item off, or turn the phone's internet off first."}
      </p>
    </div>
  );
}

function CounterLaptop() {
  const snap = useSnapshot();
  const client = useClient();
  const items = useShownItems();
  const waiting = Object.values(snap.world.orders).filter((o) => o.shopId === DEMO_OWNER_SHOP && o.status === "NEW").length;
  return (
    <div>
      <DeviceLabel icon={<Laptop className="size-5" />} name="Counter computer" state={snap.ready ? snap.status : "connecting"} pending={snap.pending.length} />
      <LaptopFrame tone="night" label="Counter computer: the same menu">
        <div className="grid min-h-[300px] grid-cols-[150px_minmax(0,1fr)] text-ink">
          <div className="border-r border-rule bg-counter px-3 py-4 text-[13px]">
            <p className="font-display text-[15px] font-bold [font-stretch:104%]">Sri Sai Tiffins</p>
            <p className="mt-4 rounded-[6px] px-2 py-1.5 text-smoke">Counter</p>
            <p className="rounded-[6px] px-2 py-1.5 text-smoke">Orders</p>
            <p className="rounded-[6px] bg-paper px-2 py-1.5 font-semibold">Menu</p>
            <p className="rounded-[6px] px-2 py-1.5 text-smoke">Money</p>
            <p className="mt-6 text-smoke">Waiting</p>
            <p className="num text-[26px] leading-none">{waiting}</p>
          </div>
          <div className="px-4 py-4">
            <p className="text-[13px] text-smoke">Click a row to change it from the counter instead.</p>
            <table className="mt-2 w-full text-left text-[14px]">
              <thead>
                <tr className="border-b border-rule text-[12px] text-smoke">
                  <th className="py-1.5 font-medium">Item</th>
                  <th className="py-1.5 text-right font-medium">Price</th>
                  <th className="py-1.5 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="cursor-pointer border-b border-rule last:border-0 hover:bg-counter" onClick={() => client.mutate("item.available", { itemId: item.id, available: !item.available })}>
                    <td className="py-2 font-medium">{item.name}</td>
                    <td className="num py-2 text-right text-[15px]">{inr(item.price)}</td>
                    <td className="py-2 text-right">
                      <Flash id={item.id} className="inline-block px-1">
                        {item.available ? <Chip tone="done">Available</Chip> : <Chip tone="alert">Sold out</Chip>}
                      </Flash>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </LaptopFrame>
    </div>
  );
}

function CustomerPhone() {
  const snap = useSnapshot();
  const items = useShownItems();
  return (
    <div>
      <DeviceLabel icon={<Store className="size-5" />} name="A customer's menu" state={snap.ready ? snap.status : "connecting"} pending={0} />
      <PhoneFrame tone="night" className="mx-auto h-[420px] w-full max-w-[240px]" label="A customer's phone showing the shop's menu" time="1:05">
        <div className="absolute inset-0 px-3">
          <Signboard name="Sri Sai Tiffins" local="శ్రీ సాయి టిఫిన్స్" script="te" size="sm" className="mt-1" />
          <ul className="mt-3 grid gap-1.5">
            {items.map((item) => (
              <li key={item.id}>
                <Flash id={item.id} className="flex items-center gap-2 px-1 py-1.5">
                  <FoodMark food={item.food} className="scale-90" />
                  <span className={clsx("min-w-0 flex-1 truncate text-[13px] font-semibold", !item.available && "text-smoke line-through")}>{item.name}</span>
                  {item.available ? <span className="rounded-[6px] border-2 border-ink px-2 text-[12px] font-bold">Add</span> : <span className="text-[12px] font-semibold text-alert">Sold out</span>}
                </Flash>
              </li>
            ))}
          </ul>
        </div>
      </PhoneFrame>
    </div>
  );
}

function EventTape() {
  const [events, setEvents] = useState<(SyncEvent & { seen: number })[]>([]);
  useSyncEvents((event) => setEvents((list) => [{ ...event, seen: Date.now() }, ...list].slice(0, 8)));
  return (
    <div className="mt-14 border-t border-night-rule pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-[20px] font-bold text-paper [font-stretch:104%]">The shop&apos;s log</p>
          <p className="text-[14px] text-night-muted">Every change gets the next number. A device that misses a number asks for it again, so no screen drifts.</p>
        </div>
        <Button tone="night" size="sm" onClick={() => resetDemo()}>
          Start the sample shop over
        </Button>
      </div>
      <ol className="scrollbar-none mt-5 flex gap-3 overflow-x-auto pb-2" aria-live="polite">
        <AnimatePresence initial={false}>
          {events.map((event) => (
            <motion.li
              key={event.id}
              layout
              initial={{ x: -40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              className="w-[230px] shrink-0 rounded-[12px] bg-night-raised px-3.5 py-3"
            >
              <p className="num text-[20px] text-signal">#{event.seq}</p>
              <p className="mt-1 line-clamp-2 text-[14px] leading-snug text-paper">{event.summary}</p>
              <p className="mt-1 text-[12px] text-night-muted">from {deviceNames[event.by] ?? event.by}</p>
            </motion.li>
          ))}
        </AnimatePresence>
        {!events.length && <li className="text-[14px] text-night-muted">Changes will appear here as they happen.</li>}
      </ol>
    </div>
  );
}
