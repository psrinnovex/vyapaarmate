import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { date, time } from "@shared/sync/format";
import type { Shop } from "@shared/sync/model";
import { Act, Button, color, Muted, Screen, Sheet, Switch, Text, toast } from "@/ui";
import { refresh } from "@/sync";
import { routes } from "@/routes";
import { consentRows } from "@/screens/customer/account-data";
import { Loading, Nudge, PageHead } from "@/screens/customer/account-kit";
import { useMyOrders } from "@/screens/customer/hooks";
import { setProfile, useProfile } from "@/screens/customer/profile";

/** C26 Privacy and consent: per shop, WhatsApp updates and offers on or off, with a history of changes. */
export default function Privacy() {
  const { ready, world, orders } = useMyOrders();
  const { loaded, profile } = useProfile();
  const [history, setHistory] = useState(false);
  const rows = consentRows(world, orders, profile.consent);

  const flip = (shop: Shop, what: "updates" | "offers", on: boolean) => {
    setProfile((p) => ({
      consent: { ...p.consent, [shop.id]: { ...p.consent[shop.id], [what]: on } },
      consentLog: [{ shop: shop.name, what: what === "updates" ? "Updates on WhatsApp" : "Offers", on, at: Date.now() }, ...p.consentLog].slice(0, 50),
    }));
    toast(on ? `${shop.name} may send ${what} from now on` : `${shop.name} stops ${what} from the next message`, { tone: "ok" });
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <PageHead title="Privacy and consent" size={24} clay="shield" />
      <Text size={14} muted style={{ marginTop: 4 }}>
        Each shop asks separately. Turning something off stops it from the next message.
      </Text>
      {!ready || !loaded ? <Loading /> : !rows.length ? <Nudge text="Shops you order from show here, each with its own switches" /> : null}
      {ready &&
        loaded &&
        rows.map((row, i) => (
          <View key={row.shop.id}>
            <Text weight={700} style={{ marginTop: i ? 20 : 16 }}>
              {row.shop.name}
            </Text>
            <ConsentRow title={row.label} sub={row.updates ? row.since : "Off"} on={row.updates} onChange={(on) => flip(row.shop, "updates", on)} label={`${row.label}, ${row.shop.name}`} last={!row.hasOffers} />
            {row.hasOffers && <ConsentRow title="Offers" sub={row.offers ? row.since : "Never agreed"} on={row.offers} onChange={(on) => flip(row.shop, "offers", on)} label={`Offers, ${row.shop.name}`} last />}
          </View>
        ))}
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 16 }}>
        <Text size={15}>
          <Act onPress={() => setHistory(true)}>Consent history</Act>
        </Text>
        <Text size={15}>
          <Act onPress={() => router.push(routes.customer.legalDoc("privacy"))}>Privacy notice</Act>
        </Text>
      </View>
      <Sheet open={history} onClose={() => setHistory(false)} label="Consent history" title="Consent history">
        {!profile.consentLog.length && <Muted style={{ marginTop: 12 }}>No changes yet. The choices you made at checkout still hold.</Muted>}
        <View style={{ marginTop: 8 }}>
          {profile.consentLog.map((e, i) => (
            <View key={`${e.at}-${i}`} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.rule }}>
              <Text size={15}>
                <Text weight={700}>{e.shop}</Text>: {e.what} turned {e.on ? "on" : "off"}
              </Text>
              <Muted size={13}>
                {date(e.at)}, {time(e.at)}
              </Muted>
            </View>
          ))}
        </View>
        <Button tone="out" full onPress={() => setHistory(false)} style={{ marginTop: 16 }}>
          Close
        </Button>
      </Sheet>
    </Screen>
  );
}

function ConsentRow({ title, sub, on, onChange, label, last }: { title: string; sub: string; on: boolean; onChange: (on: boolean) => void; label: string; last?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: color.rule }}>
      <View style={{ flex: 1 }}>
        <Text weight={600} lh={1.35}>
          {title}
        </Text>
        <Text size={14} muted lh={1.35}>
          {sub}
        </Text>
      </View>
      <Switch on={on} onChange={onChange} label={label} />
    </View>
  );
}
