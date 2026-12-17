import { useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { inr, time } from "@shared/sync/format";
import { cleanPhone, phonePattern, type Order, type World } from "@shared/sync/model";
import { Button, ChipFilter, Field, FieldPrefix, haptic, Muted, Sheet, toast } from "@/ui";
import { useClient } from "@/sync";
import { formatPhoneInput } from "./sign-in-flow";
import { hoursOn, istMinutes, type Salon } from "./service-rules";
import { salonStore } from "./stores";

/** Confirm, start, done or cancel a booking, with the website's words. */
export function useBookingStep() {
  const client = useClient();
  return (o: Order, to: "ACCEPTED" | "PREPARING" | "DELIVERED" | "CANCELLED", reason?: string) => {
    if (to === "PREPARING" && o.status === "NEW" && !client.mutate("order.status", { orderId: o.id, status: "ACCEPTED" }).ok) return false;
    const r = client.mutate("order.status", { orderId: o.id, status: to, reason });
    if (!r.ok) return false;
    haptic.success();
    toast(to === "ACCEPTED" ? `Booking for ${o.customer} confirmed` : to === "PREPARING" ? `${o.customer} is in the chair` : to === "DELIVERED" ? `${o.customer}: done` : `Booking ${reason === "No-show" ? "marked no-show" : "cancelled"}`, { tone: "ok" });
    return true;
  };
}

/** Add walk-in (salon): name, mobile number, service, who and when. Booked and confirmed at once. */
export function SalonWalkIn({ open, onClose, world, shopId, salon, now }: { open: boolean; onClose: () => void; world: World; shopId: string; salon: Salon; now: number }) {
  const client = useClient();
  const services = Object.values(world.items).filter((i) => i.shopId === shopId && i.available);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState(0);
  const [who, setWho] = useState(0);
  const [slot, setSlot] = useState(0);
  const [tried, setTried] = useState(false);
  const phoneRef = useRef<TextInput>(null);
  const base = Math.ceil(now / (15 * 60_000)) * 15 * 60_000;
  const slots = Array.from({ length: 12 }, (_, i) => base + i * 15 * 60_000);
  const working = salon.people.filter((p) => {
    const h = hoursOn(p, base);
    return h && istMinutes(base) < h.end;
  });
  const people = working.length ? working : salon.people;
  const nameProblem = name.trim().length < 2 ? "Add the customer's name" : "";
  const phoneProblem = phonePattern.test(cleanPhone(phone)) ? "" : "Enter a 10-digit mobile number for the WhatsApp reminder";

  const submit = () => {
    setTried(true);
    if (nameProblem || phoneProblem) {
      haptic.error();
      return;
    }
    const item = services[service] ?? services[0];
    if (!item) return;
    const at = slots[slot];
    const placed = client.mutate("order.place", {
      shopId,
      customer: { name: name.trim(), phone: cleanPhone(phone), updates: true, offers: false },
      type: "SERVICE_AT_LOCATION",
      lines: [{ itemId: item.id, qty: 1 }],
      slot: at,
      method: "CASH",
    });
    if (!placed.ok) return;
    const orderId = `o_${placed.id}`;
    client.mutate("order.status", { orderId, status: "ACCEPTED" });
    const person = people[who] ?? salon.people[0];
    if (person) salonStore.set((s) => ({ ...s, assigned: { ...s.assigned, [orderId]: person.id } }));
    haptic.success();
    toast(`${name.trim()} booked at ${time(at)}${person ? ` with ${person.name}` : ""}`, { tone: "ok" });
    setName("");
    setPhone("");
    setTried(false);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} label="Add walk-in" title="Add walk-in">
      <View style={{ gap: 12, marginTop: 8 }}>
        <Field label="Name" value={name} onChangeText={setName} autoComplete="off" autoCapitalize="words" next={phoneRef} error={tried ? nameProblem : ""} />
        <Field
          ref={phoneRef}
          label="Mobile number"
          value={phone}
          onChangeText={(t) => setPhone(formatPhoneInput(t))}
          pre={<FieldPrefix>+91</FieldPrefix>}
          keyboardType="phone-pad"
          maxLength={11}
          returnKeyType="done"
          onSubmitEditing={submit}
          error={tried ? phoneProblem : ""}
        />
        <Muted size={14} weight={600}>
          Service
        </Muted>
        <ChipFilter label="Service" index={service} onChange={setService} items={services.map((s) => ({ label: `${s.name}, ${s.minutes ?? 30} min, ${inr(s.price)}` }))} />
        <Muted size={14} weight={600}>
          With
        </Muted>
        <ChipFilter label="With" index={who} onChange={setWho} items={people.map((p) => ({ label: p.name }))} />
        <Muted size={14} weight={600}>
          Time
        </Muted>
        <ChipFilter label="Time" index={slot} onChange={setSlot} items={slots.map((s, i) => ({ label: i ? time(s) : `Now, ${time(s)}` }))} />
        <Button size="lg" full haptic="none" onPress={submit} style={{ marginTop: 4 }}>
          Add walk-in
        </Button>
      </View>
    </Sheet>
  );
}
