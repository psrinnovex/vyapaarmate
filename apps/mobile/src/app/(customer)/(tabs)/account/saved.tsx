import { View } from "react-native";
import { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { Act, Arrive, Button, Card, color, Flash, IconButton, Panel, Screen, ShopBoard, Text, toast } from "@/ui";
import { refresh, useClock, useFollow, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { kindShort, shopAction, shopLine } from "@/screens/customer/account-data";
import { Loading, PageHead } from "@/screens/customer/account-kit";
import { setProfile, toggleSaved, useProfile } from "@/screens/customer/profile";

/** C23 Saved shops (Account tab): shops kept with the heart, each with its live state and a way in. */
export default function SavedShops() {
  const snap = useSnapshot();
  const { loaded, profile } = useProfile();
  const followed = useFollow(profile.saved.length ? { directory: true, shops: profile.saved.slice(0, 20) } : { directory: true });
  const now = useClock(60_000);
  const ready = snap.ready && loaded && followed;
  const shops = profile.saved.map((id) => snap.world.shops[id]).filter(Boolean);

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <PageHead title="Saved shops" clay="red_heart" />
      <Text size={14} muted style={{ marginTop: 4 }}>
        Tap the heart on any shop page to keep it here
      </Text>
      {!ready ? (
        <Loading />
      ) : !shops.length ? (
        <Panel style={{ marginTop: 16, padding: 16 }}>
          <Text size={15}>
            Nothing saved yet. <Act onPress={() => router.navigate(routes.customer.search())}>Find a shop</Act> and tap the heart.
          </Text>
        </Panel>
      ) : (
        <LayoutAnimationConfig skipEntering>
          {shops.map((shop) => (
            <Arrive key={shop.id}>
              <Card
                style={{
                  padding: 12,
                  marginTop: 12,
                  flexDirection: "row",
                  gap: 12,
                  alignItems: "center",
                }}
              >
                <ShopBoard shop={shop} size={12} localSize={13} style={{ maxWidth: "50%" }} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text size={14} weight={700} lh={1.35}>
                    {kindShort[shop.kind]}
                  </Text>
                  <Flash id={shop.id}>
                    <Text size={14} muted lh={1.35} numberOfLines={2}>
                      {shopLine(snap.world, shop, now)}
                    </Text>
                  </Flash>
                </View>
                <IconButton
                  name="heart"
                  size={20}
                  color={color.alert}
                  label={`Remove ${shop.name} from saved shops`}
                  onPress={() => {
                    toggleSaved(shop.id);
                    toast(`${shop.name} removed`, {
                      tone: "ok",
                      action: {
                        label: "Undo",
                        onPress: () =>
                          setProfile((p) => ({
                            saved: p.saved.includes(shop.id) ? p.saved : [...p.saved, shop.id],
                          })),
                      },
                    });
                  }}
                  style={{ width: 36, marginHorizontal: -4 }}
                />
                <Button tone="out" size="sm" onPress={() => router.push(routes.customer.shop(shop.slug))}>
                  {shopAction(shop)}
                </Button>
              </Card>
            </Arrive>
          ))}
        </LayoutAnimationConfig>
      )}
    </Screen>
  );
}
