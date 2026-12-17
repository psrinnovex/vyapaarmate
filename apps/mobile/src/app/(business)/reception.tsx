import { useRef, useState } from "react";
import { Pressable, View, type TextInput } from "react-native";
import { router } from "expo-router";
import Animated from "react-native-reanimated";
import { inr, time } from "@shared/sync/format";
import { cleanPhone, phonePattern, type Order } from "@shared/sync/model";
import { arrive, Button, Card, Chip, ChipFilter, color, CountUp, Field, FieldPrefix, FlashOnChange, Headline, haptic, Muted, Night, Num, Panel, Rule, Screen, Sheet, Skeleton, Text, toast, useReduceMotion } from "@/ui";
import { refresh, useClient, useClock } from "@/sync";
import { routes } from "@/routes";
import { isToday, mins, moneyToday } from "@/screens/business/live";
import { stepAt } from "@/screens/business/orders";
import { clinicToken, doctorOnDuty, queueOf, serviceName } from "@/screens/business/service-rules";
import { NotForThisShop, useShop } from "@/screens/business/service-shop";
import { formatPhoneInput } from "@/screens/business/sign-in-flow";
import { clinicStore, useLocal } from "@/screens/business/stores";

/**
 * B56 Reception (clinic): today's queue, live. Call the next token (the waiting-room screen shows
 * it), check patients in, skip one to the end, add a walk-in; fees today and the last WhatsApp
 * message on the side.
 */
export default function Reception() {
  const { world, ready, shopId, fits } = useShop("clinic");
  const client = useClient();
  const clinic = useLocal(clinicStore);
  const now = useClock(15_000);
  const reduce = useReduceMotion();
  const [walkIn, setWalkIn] = useState(false);
  if (!fits) return <NotForThisShop title="Reception is for clinics" text="This shop takes orders. Find them on the Orders tab." />;

  const doctor = doctorOnDuty(clinic);
  const { seeing, waiting, gone, next } = queueOf(world, shopId, clinic, now);
  const payments = Object.values(world.payments).filter((p) => p.shopId === shopId && p.status === "COMPLETED" && isToday(p.at, now));
  const upi = payments.filter((p) => p.method === "UPI").reduce((s, p) => s + p.amount, 0);
  const fees = moneyToday(world, shopId, now);
  const lastMessage = Object.values(world.messages)
    .filter((m) => m.shopId === shopId && isToday(m.at, now))
    .sort((a, b) => b.at - a.at)[0];
  const msgOrder = lastMessage?.orderId ? world.orders[lastMessage.orderId] : null;

  const call = () => {
    if (seeing && !client.mutate("order.status", { orderId: seeing.id, status: "DELIVERED" }).ok) return;
    if (!next) {
      if (seeing) toast(`Token ${clinicToken(seeing)} done. Nobody is waiting.`, { tone: "ok" });
      return;
    }
    if (next.status === "NEW" && !client.mutate("order.status", { orderId: next.id, status: "ACCEPTED" }).ok) return;
    if (!client.mutate("order.status", { orderId: next.id, status: "PREPARING" }).ok) return;
    clinicStore.set((c) => ({ ...c, skipped: c.skipped.filter((id) => id !== next.id) }));
    haptic.success();
    toast(`Token ${clinicToken(next)} called. The waiting-room screen shows it now.`, { tone: "ok" });
  };
  const checkIn = (o: Order) => {
    if (!client.mutate("order.status", { orderId: o.id, status: "ACCEPTED" }).ok) return;
    haptic.success();
    toast(`Token ${clinicToken(o)} is here`, { tone: "ok" });
  };
  const skip = (o: Order) => {
    clinicStore.set((c) => ({ ...c, skipped: [...c.skipped.filter((id) => id !== o.id), o.id] }));
    toast(`Token ${clinicToken(o)} moved to the end of the queue`, { tone: "ok", action: { label: "Undo", onPress: () => clinicStore.set((c) => ({ ...c, skipped: c.skipped.filter((id) => id !== o.id) })) } });
  };
  const cameBy = (o: Order) => (o.customer === "Walk-in" || o.method === "CASH" ? "Reception" : `Booked ${time(o.createdAt)}`);

  return (
    <Screen pad={[48, 16, 0]} back onRefresh={refresh}>
      <Headline size={32}>Today&apos;s queue</Headline>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
        <Pressable accessibilityRole="link" accessibilityLabel={doctor ? `${doctor.name}, ${doctor.hours}. Change who is on today's queue` : "Add the clinic's doctors"} onPress={() => router.push(routes.business.doctors)} style={{ flexShrink: 1 }}>
          <Chip>{doctor ? `${doctor.name}, ${doctor.hours}` : "Add a doctor"}</Chip>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Button size="sm" tone="out" icon="plus" onPress={() => setWalkIn(true)}>
          Add walk-in
        </Button>
      </View>
      <Night style={{ paddingVertical: 16, paddingHorizontal: 20, marginTop: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <View style={{ minWidth: 72 }}>
            <Text size={14} muted>
              Now seeing
            </Text>
            <Animated.View key={seeing?.id ?? "none"} entering={reduce ? undefined : arrive.fade}>
              <Num size={72} lh={1} color={color.signal}>
                {seeing ? clinicToken(seeing) : "–"}
              </Num>
            </Animated.View>
          </View>
          <View style={{ flex: 1 }}>
            {seeing ? (
              <>
                <Text size={17} weight={600} color={color.paper}>
                  {seeing.customer}, {serviceName(seeing).toLowerCase()}
                </Text>
                <Text size={14} muted>
                  With the doctor for {mins(stepAt(seeing, "PREPARING") ?? seeing.updatedAt, now).replace("just now", "under a minute")}
                </Text>
              </>
            ) : (
              <Text size={17} weight={600} color={color.paper}>
                {ready ? "The doctor is free" : "Connecting"}
              </Text>
            )}
          </View>
        </View>
        <Button size="lg" full disabled={!next && !seeing} haptic="none" onPress={call} style={{ marginTop: 16 }} testID="call-next">
          {next ? `Call token ${clinicToken(next)}` : seeing ? `Token ${clinicToken(seeing)} done` : "Nobody waiting"}
        </Button>
      </Night>
      {!ready ? (
        <Skeleton h={200} r={14} style={{ marginTop: 16 }} />
      ) : (
        <View style={{ marginTop: 8 }}>
          {waiting.map((o, i) => {
            const here = o.status === "ACCEPTED";
            return (
              <View key={o.id}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
                  <Num size={20} style={{ width: 32 }}>
                    {clinicToken(o)}
                  </Num>
                  <View style={{ flex: 1 }}>
                    <Text weight={600} numberOfLines={1}>
                      {o.customer}
                    </Text>
                    <Muted size={13} numberOfLines={1}>
                      {serviceName(o)}
                      {clinic.skipped.includes(o.id) ? ", skipped once" : ""}, {cameBy(o)}
                    </Muted>
                  </View>
                  <FlashOnChange value={o.status} style={{ borderRadius: 999 }}>
                    <Chip tone={here ? "ok" : "plain"}>{here ? "Here" : "Not yet"}</Chip>
                  </FlashOnChange>
                  {here ? (
                    <Button size="sm" tone="out" onPress={() => skip(o)} accessibilityLabel={`Skip token ${clinicToken(o)}: move to the end`}>
                      Skip
                    </Button>
                  ) : (
                    <Button size="sm" haptic="none" onPress={() => checkIn(o)} accessibilityLabel={`Check in token ${clinicToken(o)}`}>
                      Check in
                    </Button>
                  )}
                </View>
                {i < waiting.length - 1 || gone.length ? <Rule /> : null}
              </View>
            );
          })}
          {gone.slice(0, 3).map((o, i) => (
            <View key={o.id}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
                <Num size={20} color={color.smoke} style={{ width: 32 }}>
                  {clinicToken(o)}
                </Num>
                <View style={{ flex: 1 }}>
                  <Text weight={600} color={color.smoke} numberOfLines={1}>
                    {o.customer}
                  </Text>
                  <Muted size={13}>{cameBy(o)}</Muted>
                </View>
                {o.status === "CANCELLED" ? <Chip tone="bad">{o.cancelReason === "No-show" ? "No-show" : "Cancelled"}</Chip> : <Chip>Seen</Chip>}
              </View>
              {i < Math.min(gone.length, 3) - 1 && <Rule />}
            </View>
          ))}
          {!waiting.length && (
            <Muted size={15} style={{ paddingVertical: 12 }}>
              Nobody is waiting. Patients who book or join online appear here at once.
            </Muted>
          )}
        </View>
      )}
      <Panel style={{ padding: 16, marginTop: 16 }}>
        <Muted size={13}>Fees today</Muted>
        <CountUp to={fees} format={(n) => inr(Math.round(n / 100) * 100)} size={30} lh={1.1} />
        <Muted size={13}>
          UPI {inr(upi)}, cash {inr(fees - upi)}. No GST on consultations.
        </Muted>
      </Panel>
      <Card style={{ padding: 16, marginTop: 12 }}>
        <Text weight={600}>Waiting-room screen</Text>
        <Muted size={14}>Token numbers only, never names</Muted>
        <Button size="sm" tone="out" style={{ marginTop: 8 }} onPress={() => router.push(routes.business.waitingRoom)}>
          Open screen
        </Button>
      </Card>
      <Card style={{ padding: 16, marginTop: 12 }}>
        <Text weight={600}>Messages</Text>
        {lastMessage ? (
          <FlashOnChange value={lastMessage.id + lastMessage.status}>
            <Muted size={14}>
              {msgOrder ? `Token ${clinicToken(msgOrder)}` : "A patient"} {lastMessage.status === "FAILED" ? "was not sent" : "was told"} &ldquo;{lastMessage.text.replace(/^[^:]+: /, "")}&rdquo; on WhatsApp at {time(lastMessage.at)}
            </Muted>
          </FlashOnChange>
        ) : (
          <Muted size={14}>WhatsApp updates to patients show here</Muted>
        )}
      </Card>
      <ClinicWalkIn open={walkIn} onClose={() => setWalkIn(false)} shopId={shopId} />
    </Screen>
  );
}

function ClinicWalkIn({ open, onClose, shopId }: { open: boolean; onClose: () => void; shopId: string }) {
  const { world } = useShop("clinic");
  const client = useClient();
  const services = Object.values(world.items).filter((i) => i.shopId === shopId && i.available);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [item, setItem] = useState(0);
  const [tried, setTried] = useState(false);
  const phoneRef = useRef<TextInput>(null);
  const nameProblem = name.trim().length < 2 ? "Add the patient's name" : "";
  const phoneProblem = phonePattern.test(cleanPhone(phone)) ? "" : "Enter a 10-digit mobile number so we can tell them when it's their turn";

  const submit = () => {
    setTried(true);
    if (nameProblem || phoneProblem || !services.length) {
      haptic.error();
      return;
    }
    const placed = client.mutate("order.place", {
      shopId,
      customer: { name: name.trim(), phone: cleanPhone(phone), updates: true, offers: false },
      type: "SERVICE_AT_LOCATION",
      lines: [{ itemId: (services[item] ?? services[0]).id, qty: 1 }],
      method: "CASH",
    });
    if (!placed.ok) return;
    const orderId = `o_${placed.id}`;
    client.mutate("order.status", { orderId, status: "ACCEPTED" });
    const token = world.orders[orderId]?.token ?? Object.values(world.orders).filter((o) => o.shopId === shopId).reduce((m, o) => Math.max(m, o.token), 100) + 1;
    haptic.success();
    toast(`${name.trim()} has token ${clinicToken({ token })}`, { tone: "ok" });
    setName("");
    setPhone("");
    setTried(false);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} label="Add walk-in patient" title="Add walk-in">
      <Muted size={14}>They get the next token and are marked as here</Muted>
      <View style={{ gap: 12, marginTop: 12 }}>
        <Field label="Patient's name" value={name} onChangeText={setName} autoComplete="off" autoCapitalize="words" next={phoneRef} error={tried ? nameProblem : ""} />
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
          Consultation
        </Muted>
        <ChipFilter label="Consultation" index={item} onChange={setItem} items={services.map((s) => ({ label: `${s.name}, ${inr(s.price)}` }))} />
        <Button size="lg" full haptic="none" onPress={submit} style={{ marginTop: 4 }}>
          Give a token
        </Button>
      </View>
    </Sheet>
  );
}
