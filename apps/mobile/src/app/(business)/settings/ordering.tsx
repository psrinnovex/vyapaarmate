import { useState } from "react";
import { Chip, Field, haptic, Screen, Text, toast } from "@/ui";
import { routes } from "@/routes";
import { CHECKS } from "@/screens/business/checks";
import { SelectField, SettingRow, SwitchRow, TitleHead } from "@/screens/business/forms";
import { LeaveGuard, SaveBar, useBoard, useShop } from "@/screens/business/settings/board";

const DEFAULTS = { pickup: true, eatHere: true, ready: "12", acceptOrdersByItself: false, takeOrdersForLater: true, cancel: "Until you accept the order", pause: false };
const CANCEL = ["Until you accept the order", "Within 2 minutes of ordering", "Never: they call the shop"];

/**
 * B42 Ordering rules: saved with the bar, on the shop (shop.update and shop.open), so customers order
 * by them on every phone and on the website.
 */
export default function OrderingRules() {
  const [tried, setTried] = useState(false);
  const shop = useShop();
  const tiffin = !shop || shop.kind === "tiffin";
  const board = useBoard("B42", DEFAULTS, {
    sync: "ordering",
    check: (v) => {
      setTried(true);
      const bad = CHECKS.minutes(String(v.ready));
      // customers need one way to order (the server refuses it too)
      const none = !v.pickup && !(tiffin && v.eatHere);
      if (bad || none) haptic.error();
      if (none) toast("Keep pickup or eat here on, so customers can order", { tone: "bad" });
      return !bad && !none;
    },
  });
  const sw = (name: string) => ({ on: board.get<boolean>(name), onChange: (on: boolean) => board.set(name, on) });
  const ready = board.get<string>("ready");

  return (
    <Screen pad={[48, 18, 0]} dock={board.dirty ? <SaveBar board={board} /> : undefined}>
      <TitleHead title="Ordering rules" back={routes.business.more} />
      <Text weight={600} style={{ marginTop: 8 }}>
        Ways to order
      </Text>
      <SwitchRow title="Pickup" {...sw("pickup")} />
      {tiffin && <SwitchRow title="Eat here" sub="Customer gives a table number" {...sw("eatHere")} />}
      <SettingRow title="Delivery" sub="Not available yet" divider={false} right={<Chip>Later</Chip>} />
      <Text weight={600} style={{ marginTop: 16 }}>
        Timing
      </Text>
      <Field
        label="Usual ready-in time"
        value={ready}
        onChangeText={(t) => board.set("ready", t.replace(/\D/g, "").slice(0, 3))}
        keyboardType="number-pad"
        maxLength={3}
        height={44}
        returnKeyType="done"
        onSubmitEditing={() => board.dirty && board.save()}
        post="minutes"
        hint="Customers see this on your page and in their WhatsApp update"
        error={tried ? CHECKS.minutes(ready) : null}
        style={{ marginTop: 8 }}
      />
      <SwitchRow title="Accept orders by itself" sub="When you're busy, every order still rings" {...sw("acceptOrdersByItself")} />
      <SwitchRow title="Take orders for later today" sub="Up to 3 hours ahead" divider={false} {...sw("takeOrdersForLater")} />
      <Text weight={600} style={{ marginTop: 16 }}>
        Cancelling
      </Text>
      <SelectField label="Customers can cancel" value={board.get<string>("cancel")} options={CANCEL} onChange={(v) => board.set("cancel", v)} style={{ marginTop: 8 }} />
      <SwitchRow title="Pause new orders" sub="Turn on when the kitchen is full" divider={false} {...sw("pause")} />
      <LeaveGuard board={board} />
    </Screen>
  );
}
