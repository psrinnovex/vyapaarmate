import type { Order, World } from "@/features/sync/model";
import { syncMode } from "@/features/sync/runtime";
import { CLINIC_SHOP, isToday } from "./live";
import { localStore } from "./local-store";

export interface Doctor {
  id: string;
  name: string;
  registered: string;
  qualifications: string;
  council: string;
  reg: string;
  fee: number;
  followUp: number;
  days: string;
  hours: string;
  perPatient: number;
  queue: string;
  leaveUntil: string;
}

const doctors: Doctor[] = [
  { id: "d1", name: "Dr. K. Srinivas", registered: "Dr. Kolli Srinivas", qualifications: "MBBS, MD (General Medicine)", council: "Andhra Pradesh Medical Council", reg: "", fee: 30000, followUp: 15000, days: "Mon to Sat", hours: "10 am to 1 pm", perPatient: 15, queue: "Opens 9:30 am, closes when 30 tokens are given", leaveUntil: "" },
  { id: "d2", name: "Dr. Sameera Shaik", registered: "Dr. Sameera Shaik", qualifications: "MBBS", council: "Andhra Pradesh Medical Council", reg: "", fee: 30000, followUp: 15000, days: "Mon to Fri", hours: "5 to 8 pm", perPatient: 15, queue: "Opens 4:30 pm, closes when 25 tokens are given", leaveUntil: "" },
  { id: "d3", name: "Dr. Farah Siddiqui", registered: "Dr. Farah Siddiqui", qualifications: "MBBS, DCH (Paediatrics)", council: "Andhra Pradesh Medical Council", reg: "", fee: 50000, followUp: 25000, days: "Tue, Thu, Sat", hours: "11 am to 2 pm", perPatient: 20, queue: "Opens 10:30 am, closes when 15 tokens are given", leaveUntil: "1 Dec" }
];

/**
 * The clinic's doctors, which of them is on today's queue, and tokens the desk skipped. The demo
 * starts with Care Clinic's three; a real clinic starts with none and adds its own doctors.
 */
const real = syncMode() === "remote";
export const clinicStore = localStore("vyapaarmate.clinic.v1", { doctors: real ? [] : doctors, onDuty: real ? "" : "d2", skipped: [] as string[] });

export type Clinic = ReturnType<typeof clinicStore.get>;

/** Clinic tokens start at 1 each day (the shop's order tokens start at 101). */
export const clinicToken = (o: Pick<Order, "token">) => Math.max(1, o.token - 100);

/** Today's queue: who is with the doctor, who waits (checked in first, skipped last), who left. */
export function queueOf(world: World, clinic: Clinic, now: number) {
  const today = Object.values(world.orders).filter((o) => o.shopId === CLINIC_SHOP && isToday(o.createdAt, now));
  const seeing = today.filter((o) => o.status === "PREPARING").sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
  const rank = (o: Order) => (clinic.skipped.includes(o.id) ? 1_000 + clinic.skipped.indexOf(o.id) : 0);
  const waiting = today.filter((o) => (o.status === "NEW" || o.status === "ACCEPTED") && o.id !== seeing?.id).sort((a, b) => rank(a) - rank(b) || a.token - b.token);
  const gone = today
    .filter((o) => o.status === "CANCELLED" || o.status === "DELIVERED" || (o.status === "PREPARING" && o.id !== seeing?.id))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return { today, seeing, waiting, gone };
}

/** The doctor on today's queue; none until the clinic adds one. */
export function doctorOnDuty(clinic: Clinic): Doctor | undefined {
  return clinic.doctors.find((d) => d.id === clinic.onDuty && !d.leaveUntil) ?? clinic.doctors.find((d) => !d.leaveUntil) ?? clinic.doctors[0];
}
