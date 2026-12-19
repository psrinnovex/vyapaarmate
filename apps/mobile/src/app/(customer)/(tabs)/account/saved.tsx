import { router } from "expo-router";
import { distanceKm } from "@shared/geo";
import { Act, color, IconButton, Panel, radius, Screen, Text, toast } from "@/ui";
import { refresh, useClock, useFollow, useHere, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { CardGrid, cardStatus, ShopPhotoCard } from "@/screens/customer/shop-card";
import { Loading, PageHead } from "@/screens/customer/account-kit";
import { setProfile, toggleSaved, useProfile } from "@/screens/customer/profile";

/** C23 Saved shops (Account tab): shops kept with the heart, as Home's cards with their live state; the heart on a card removes it. */
export default function SavedShops() {
  const snap = useSnapshot();
  const { loaded, profile } = useProfile();
  const followed = useFollow(profile.saved.length ? { directory: true, shops: profile.saved.slice(0, 20) } : { directory: true });
  const now = useClock(60_000);
  const here = useHere();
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
        <CardGrid
          items={shops}
          style={{ marginTop: 16 }}
          render={(shop, i) => (
            <ShopPhotoCard
              shop={shop}
              km={here && shop.geo ? distanceKm(shop.geo, here) : null}
              status={cardStatus(snap.world, shop, now)}
              first={i === 0}
              corner={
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
                  style={{ width: 36, height: 36, borderRadius: radius.round, backgroundColor: color.paper }}
                />
              }
            />
          )}
        />
      )}
    </Screen>
  );
}
