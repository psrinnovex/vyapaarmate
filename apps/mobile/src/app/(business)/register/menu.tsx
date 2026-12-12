import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { inr } from "@shared/sync/format";
import { Arrive, Button, Card, Chip, color, ErrorText, Field, FoodMark, haptic, Icon, Muted, Num, Screen, Text, toast } from "@/ui";
import { becomeOwnerOf, isBusiness, SYNC_MODE, useAccount, useClient, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { goBack, TitleHead } from "@/screens/business/forms";
import { demoAddItems } from "@/screens/business/join/demo";
import { goodItems, parseMenu } from "@/screens/business/join/logic";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { joinStore, useJoin } from "@/screens/business/join/store";

/** B13 Add your menu fast: paste a menu as text; the list underneath shows what will be added (item.add). */
export default function RegisterMenu() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const client = useClient();
  const { world } = useSnapshot();
  const { account } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!loaded) return <JoinLoading />;

  const items = parseMenu(d.menuText);
  const good = goodItems(items);
  const words = `${good.length} ${good.length === 1 ? "item" : "items"}`;

  /** Real data: the app's own device adds them, as the shop's owner. */
  const addReal = async (shopId: string) => {
    if (client.actor.shopId !== shopId && !(await becomeOwnerOf(shopId))) return false;
    const section = Object.values(world.categories).find((c) => c.shopId === shopId);
    if (!section) return false;
    let ok = true;
    for (const it of good) ok = client.mutate("item.add", { shopId, categoryId: section.id, name: it.name, price: it.price as number, food: "VEG" }).ok && ok;
    return ok;
  };

  const add = async () => {
    if (!good.length) {
      haptic.error();
      setError("Type at least one item with its price, like Masala dosa 80.");
      return;
    }
    setError(null);
    setBusy(true);
    const shopId = joinStore.get().shopId;
    let ok = true;
    if (shopId) ok = SYNC_MODE === "demo" ? await demoAddItems(shopId, good.map((i) => ({ name: i.name, price: i.price as number }))) : await addReal(shopId);
    setBusy(false);
    if (!ok) {
      haptic.error();
      setError("Your shop is still loading. Try again in a moment.");
      return;
    }
    joinStore.set((cur) => ({ menuAdded: good.length, ready: { ...cur.ready, menu: true } }));
    haptic.success();
    toast(`${words} added to your menu`, { tone: "ok" });
    if (isBusiness(account) && SYNC_MODE === "remote") router.push(routes.business.menu);
    else goBack(routes.business.join.ready);
  };

  return (
    <Screen
      pad={[48, 18, 0]}
      dock={
        <>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button size="lg" full busy={busy} disabled={!good.length} onPress={() => void add()} haptic="none">
            {`Add ${words}`}
          </Button>
        </>
      }
    >
      <TitleHead title="Add your menu fast" back={routes.business.join.ready} />
      <Field
        label="Type or paste: one item per line, then the price" placeholder={"Idli 2 pcs 40\nMasala dosa 80\nFilter coffee 25"}
        value={d.menuText}
        onChangeText={(menuText) => joinStore.set({ menuText })}
        multiline
        rows={5}
        autoCorrect={false}
        spellCheck={false}
        style={{ marginTop: 12 }}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 }} accessibilityLiveRegion="polite">
        <Text weight={600}>{items.length ? `We found ${words}` : "Nothing yet: one item per line"}</Text>
        {items.length ? <Chip tone="new">Check them</Chip> : null}
      </View>
      {items.map((it, i) => (
        <Arrive key={i} from="fade">
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: color.rule }}>
            <FoodMark food="VEG" />
            <Text size={15} style={{ flex: 1, minWidth: 0 }} numberOfLines={2}>
              {it.name || it.line}
            </Text>
            {it.dup ? (
              <Chip tone="wait">Twice, added once</Chip>
            ) : it.price === null || it.price <= 0 ? (
              <Chip tone="bad" icon="alert">
                No price
              </Chip>
            ) : (
              <Num size={17}>{inr(it.price)}</Num>
            )}
          </View>
        </Arrive>
      ))}
      <Muted size={13} style={{ marginTop: 8 }}>
        Everything starts as veg. Change the mark, photo and GST rate for each item later.
      </Muted>
      <Card style={{ paddingVertical: 12, paddingHorizontal: 14, marginTop: 12, flexDirection: "row", gap: 12, alignItems: "center", opacity: 0.6 }}>
        <Icon name="image" size={20} />
        <Text size={14} style={{ flex: 1 }}>
          Photo of a printed menu
        </Text>
        <Chip>Coming later</Chip>
      </Card>
    </Screen>
  );
}
