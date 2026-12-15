import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { LayoutAnimationConfig } from "react-native-reanimated";
import { router } from "expo-router";
import { inr } from "@shared/sync/format";
import { isFood, type Item } from "@shared/sync/model";
import { categoryIdeas, menuFilters, menuGroups, stockLine } from "@shared/menu-categories";
import { arrive, Button, ChipFilter, color, Field, FlashOnChange, FoodMark, Headline, Icon, Muted, Num, Photo, Screen, Skeleton, Switch, Text, toast, useReduceMotion } from "@/ui";
import { refresh, SYNC_MODE, useBusinessId, useClient, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { isOut, sectionsOf } from "@/screens/business/ops";
import { useOps } from "@/screens/business/ops-store";

/**
 * B23 Menu and stock: the shop's categories and items with photos, a sold-out switch on each (the
 * customer's shop page changes at once), and stock left. Chips show one category or what is sold
 * out; Categories adds, renames, reorders and removes them. Tap an item to edit it.
 */
export default function MenuTab() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const client = useClient();
  const ops = useOps(shopId);
  const reduce = useReduceMotion();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const items = useMemo(() => Object.values(world.items).filter((i) => i.shopId === shopId), [world.items, shopId]);
  const sections = useMemo(() => (shopId ? sectionsOf(world, shopId, ops) : []), [world, shopId, ops]);
  const q = query.trim().toLowerCase();
  // Chips over the list: every category, and what is sold out; a chip that went away shows everything.
  const filters = menuFilters(items, sections);
  const active = filters.some((f) => f.id === filter) ? filter : "all";
  const { groups, loose } = menuGroups(items, sections, { query, filter: active });
  const shownGroups = groups.filter((g) => g.items.length || !g.section.local);
  const shownCount = shownGroups.reduce((n, g) => n + g.items.length, 0) + loose.length;
  const shop = shopId ? world.shops[shopId] : undefined;
  const [first, second] = shop ? categoryIdeas(shop.kind, []) : [];
  // A food shop's items each carry a veg, egg or non-veg mark; older ones may still need one.
  const foodShop = !!shop && isFood(shop.kind);
  const unmarked = foodShop ? items.filter((i) => !i.food).length : 0;

  const toggle = (item: Item, on: boolean) => {
    if (!client.mutate("item.available", { itemId: item.id, available: on }).ok) return;
    toast(on ? `${item.name} is back on the menu` : `${item.name} marked sold out`, {
      tone: "ok",
      action: { label: "Undo", onPress: () => client.mutate("item.available", { itemId: item.id, available: !on }) },
    });
  };

  const photoOf = (item: Item) => (SYNC_MODE === "demo" ? (ops.items[item.id]?.photo ?? item.photo) : item.photo);

  return (
    <Screen pad={[52, 16, 0]} onRefresh={refresh}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <Headline size={30} style={{ flexShrink: 1 }}>
          Menu and stock
        </Headline>
        <Button size="sm" tone="ink" icon="plus" onPress={() => router.push(routes.business.item("new"))} testID="add-item">
          Add item
        </Button>
      </View>
      <Field
        value={query}
        onChangeText={setQuery}
        placeholder={ready && shop ? `Search ${items.length} items` : "Search items"}
        accessibilityLabel="Search items"
        pre={<Icon name="search" size={20} color={color.smoke} />}
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="while-editing"
        boxStyle={{ backgroundColor: color.counter, borderColor: color.counter }}
        style={{ marginTop: 16 }}
      />
      <Muted size={13} style={{ marginTop: 12 }}>
        Switch an item off when it runs out. Customers see it at once.
      </Muted>
      {unmarked > 0 ? (
        <Text size={14} weight={500} color={color.alert} style={{ marginTop: 8 }}>
          {unmarked === 1 ? "1 item needs" : `${unmarked} items need`} a veg, egg or non-veg mark, open each to choose
        </Text>
      ) : null}

      {!ready || !shop ? (
        <View accessibilityLabel="Getting your menu" accessibilityRole="progressbar">
          <Skeleton w={112} h={24} style={{ marginTop: 16 }} />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} h={48} r={8} style={{ marginTop: 12 }} />
          ))}
        </View>
      ) : (
        <LayoutAnimationConfig skipEntering>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
            <ChipFilter
              items={filters.map((f) => ({ label: f.label, tone: f.tone }))}
              index={filters.findIndex((f) => f.id === active)}
              onChange={(i) => setFilter(filters[i].id)}
              label="Show"
              style={{ flex: 1 }}
            />
            <Button size="sm" tone="out" icon="edit" onPress={() => router.push(routes.business.sections)} testID="edit-categories">
              Categories
            </Button>
          </View>
          {shownGroups.map((group) => (
            <View key={group.id} accessibilityLabel={group.name}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginTop: 16 }}>
                <Pressable onPress={() => router.push(routes.business.sections)} accessibilityRole="link" accessibilityHint="Change categories" style={{ flexShrink: 1 }}>
                  <Headline size={20}>{group.name}</Headline>
                </Pressable>
                <Text size={13} color={group.out ? color.alert : color.smoke}>
                  {stockLine(group)}
                </Text>
              </View>
              {group.items.length ? (
                group.items.map((item, index) => (
                  <Animated.View key={item.id} entering={reduce ? undefined : arrive.fade} exiting={reduce ? undefined : arrive.leave} layout={reduce ? undefined : arrive.layout}>
                    <ItemRow item={item} photo={photoOf(item)} last={index === group.items.length - 1} needsMark={foodShop && !item.food} onToggle={(on) => toggle(item, on)} />
                  </Animated.View>
                ))
              ) : (
                <Button size="sm" tone="out" icon="plus" onPress={() => router.push(routes.business.item("new", group.id))} accessibilityLabel={`Add an item to ${group.name}`} style={{ marginTop: 8, alignSelf: "flex-start" }}>
                  Add an item
                </Button>
              )}
            </View>
          ))}
          {loose.length > 0 && (
            <View accessibilityLabel="Not in a category">
              <Headline size={20} style={{ marginTop: 16 }}>
                Not in a category
              </Headline>
              <Text size={14} weight={500} color={color.alert} style={{ marginTop: 4 }}>
                Open each item to choose its category
              </Text>
              {loose.map((item, index) => (
                <ItemRow key={item.id} item={item} photo={photoOf(item)} last={index === loose.length - 1} needsMark={foodShop && !item.food} onToggle={(on) => toggle(item, on)} />
              ))}
            </View>
          )}
          {!items.length && !sections.some((s) => !s.local) && (
            <View style={{ marginTop: 16, gap: 12, alignItems: "flex-start" }}>
              <Text>
                Start with a category, like {first} or {second}, then add items to it
              </Text>
              <Button size="sm" tone="out" onPress={() => router.push(routes.business.sections)}>
                Add a category
              </Button>
            </View>
          )}
          {!items.length && sections.some((s) => !s.local) && <Muted style={{ marginTop: 16 }}>Your menu is empty, add your first item to a category and customers can order it at once</Muted>}
          {items.length > 0 && !shownCount && <Muted style={{ marginTop: 16 }}>{q ? `No item matches “${query.trim()}”` : active === "out" ? "Nothing is sold out" : "No items here yet"}</Muted>}
        </LayoutAnimationConfig>
      )}
    </Screen>
  );
}

function ItemRow({ item, photo, last, needsMark, onToggle }: { item: Item; photo: string | null | undefined; last: boolean; needsMark: boolean; onToggle: (on: boolean) => void }) {
  const out = isOut(item);
  return (
    <Pressable
      onPress={() => router.push(routes.business.item(item.id))}
      accessibilityRole="link"
      accessibilityLabel={`${item.name}, ${inr(item.price)}${out ? ", sold out" : item.stock !== null ? `, ${item.stock} left` : ""}. Edit`}
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: 12,
        alignItems: "center",
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: color.rule,
        backgroundColor: pressed ? color.counter : "transparent",
      })}
    >
      {item.food ? <FoodMark food={item.food} /> : null}
      {photo ? <Photo value={photo} alt="" ratio={1} radius={10} style={{ width: 44, height: 44, opacity: out ? 0.5 : 1 }} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight={600} color={out ? color.smoke : undefined} numberOfLines={2}>
          {item.name}
        </Text>
        {needsMark ? (
          <Text size={13} weight={500} color={color.alert}>
            Choose veg or non-veg
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4, flexWrap: "wrap" }}>
          <FlashOnChange value={item.price}>
            <Num size={16}>{inr(item.price)}</Num>
          </FlashOnChange>
          {out ? (
            <FlashOnChange value={out}>
              <Text size={14} weight={600} color={color.alert}>
                Sold out
              </Text>
            </FlashOnChange>
          ) : item.stock !== null ? (
            <FlashOnChange value={item.stock}>
              <Muted size={14}>
                {item.stock} left of {item.stock + item.sold}
              </Muted>
            </FlashOnChange>
          ) : null}
        </View>
      </View>
      <Switch on={!out} onChange={onToggle} label={`${item.name} available`} />
    </Pressable>
  );
}
