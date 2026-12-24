import { router } from "expo-router";
import { PRE_KIND_OF, townOf } from "@shared/launch";
import { routes } from "@/routes";
import { Button, IconButton, Screen } from "@/ui";
import { SoonStreet } from "@/screens/soon-street";
import { keepForWaitingList } from "@/screens/waiting-list";
import { cleanMobile } from "@/screens/business/checks";
import { KIND_MAP, type JoinData } from "./logic";

/** Opens the waiting list with what the owner has typed so far. */
export function waitWith(d: JoinData) {
  keepForWaitingList({ name: d.owner, phone: cleanMobile(d.phone), email: d.email.trim(), shopName: d.shopName, shopKind: d.shopName.trim() ? PRE_KIND_OF[d.kind] : "", town: townOf(d.address), pin: d.pincode });
  router.push(routes.business.join.waitingList);
}

/** Instead of the next step, when the shop's pin is outside the open cities. */
export function ShopSoon({ d, onBack }: { d: JoinData; onBack: () => void }) {
  return (
    <Screen pad={[48, 16, 24]}>
      <IconButton name="back" label="Back" onPress={onBack} style={{ marginLeft: -10, marginBottom: 8 }} />
      <SoonStreet who="shop" place={townOf(d.address)} shop={{ name: d.shopName.trim(), kind: KIND_MAP[d.kind] }}>
        <Button size="lg" full onPress={() => waitWith(d)}>
          Put my shop on the list
        </Button>
        <Button size="lg" tone="out" full onPress={onBack}>
          Change the shop pin
        </Button>
      </SoonStreet>
    </Screen>
  );
}
