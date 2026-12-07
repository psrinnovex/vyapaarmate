import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { plural } from "@shared/sync/format";
import { Button, Chip, Clay, color, haptic, Headline, Screen, Text, toast } from "@/ui";
import { refresh, useClient, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { useMyOrders } from "@/screens/customer/hooks";
import { goBack } from "@/screens/customer/kit";

/**
 * CA11 You're offline: what still works on the phone and what waits for the internet. Changes made
 * meanwhile stay in the queue and send by themselves; when the connection is back this page goes.
 */
export default function Offline() {
  const snap = useSnapshot();
  const client = useClient();
  const { orders } = useMyOrders();
  const [trying, setTrying] = useState(false);
  const left = useRef(false);
  const live = snap.status === "live";
  useEffect(() => {
    if (!live || left.current) return;
    left.current = true;
    haptic.success();
    toast(snap.pending.length ? `Back online. Sending ${plural(snap.pending.length, "change")}.` : "Back online", { tone: "ok" });
    goBack(routes.customer.home);
  }, [live, snap.pending.length]);

  const active = orders.find((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED");
  const works = [active ? `Your token number for order #${active.token}` : "Your token numbers for today's orders", "Receipts you opened before", "Menus you looked at today"];
  const waits = ["Placing a new order or booking", "Paying, and the shop's confirmation", "Live order and queue updates"];

  return (
    <Screen
      dock={
        <Button
          tone="ink"
          size="lg"
          full
          busy={trying}
          onPress={() => {
            setTrying(true);
            void refresh().finally(() => {
              setTrying(false);
              if (client.getSnapshot().status !== "live") toast("Still offline. We'll keep trying.", { tone: "info" });
            });
          }}
        >
          Try again
        </Button>
      }
    >
      <Clay name="satellite_antenna" size={84} style={{ marginTop: 8 }} />
      <Chip tone="wait" icon="wifioff" style={{ marginTop: 16 }}>
        No internet
      </Chip>
      <Headline size={34} style={{ marginTop: 16 }}>
        You&apos;re offline
      </Headline>
      <Text style={{ marginTop: 8 }}>We&apos;ll keep trying. Nothing you&apos;ve done is lost.</Text>
      {snap.pending.length ? (
        <Text size={15} weight={600} style={{ marginTop: 8 }}>
          {plural(snap.pending.length, "change")} saved on this phone, sending when you&apos;re back
        </Text>
      ) : null}
      <List title="Still works" items={works} />
      <List title="Waits for the internet" items={waits} />
    </Screen>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <>
      <Text weight={700} style={{ marginTop: 24 }}>
        {title}
      </Text>
      <View style={{ gap: 4, marginTop: 8 }}>
        {items.map((item) => (
          <View key={item} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color.ink, marginLeft: 4 }} />
            <Text size={15}>{item}</Text>
          </View>
        ))}
      </View>
    </>
  );
}
