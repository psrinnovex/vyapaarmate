import { useRef, useState } from "react";
import { Platform, Pressable, View, type TextInput } from "react-native";
import { router } from "expo-router";
import { inr } from "@shared/sync/format";
import type { FoodType } from "@shared/sync/model";
import type { SyncClient } from "@shared/sync/client";
import { parseRef } from "@shared/media/ref";
import {
  addPasted,
  inDraft,
  itemCount,
  nameProblem,
  newKey,
  paiseOf,
  priceProblem,
  putItem,
  removeItem,
  saveDraft,
  sectionProblem,
  starterDraft,
  unmarked,
  type DraftItem,
  type MenuDraft,
} from "@shared/menu-draft";
import { Act, Arrive, Button, Card, Chip, color, ErrorText, Field, FoodMark, haptic, Icon, Muted, Num, Panel, Photo, Screen, Sheet, Text, toast, UploadVeil } from "@/ui";
import { becomeOwnerOf, isBusiness, pickPhoto, SYNC_MODE, useAccount, useClient, usePhotoUpload } from "@/sync";
import { routes } from "@/routes";
import { goBack, TitleHead } from "@/screens/business/forms";
import { foodOf, FoodPick } from "@/screens/business/parts";
import { setOps } from "@/screens/business/ops-store";
import { asDemoDevice } from "@/screens/business/join/demo";
import { goodItems, isFoodKind, parseMenu } from "@/screens/business/join/logic";
import { JoinLoading, useJoinLoaded } from "@/screens/business/join/parts";
import { joinStore, useJoin } from "@/screens/business/join/store";

const demo = SYNC_MODE === "demo";
const rupees = (paise: number) => (paise / 100).toFixed(paise % 100 ? 2 : 0);

/** Runs once the client can see the shop (it reloads as the owner after registering); false after 15 s. */
function whenVisible(client: SyncClient, shopId: string) {
  return new Promise<boolean>((resolve) => {
    let done = false;
    let stop = () => {};
    const attempt = () => {
      const snap = client.getSnapshot();
      if (done || !snap.ready || !snap.world.shops[shopId]) return;
      done = true;
      stop();
      resolve(true);
    };
    stop = client.subscribe(attempt);
    attempt();
    setTimeout(() => {
      if (done) return;
      done = true;
      stop();
      resolve(false);
    }, 15_000);
  });
}

/** Makes the draft the shop's menu, as its owner: the demo plays the owner's device, real data uses this phone's. */
async function saveMenu(client: SyncClient, shopId: string, draft: MenuDraft, food: boolean): Promise<{ added: number; error: string | null }> {
  const loading: { added: number; error: string | null } = { added: 0, error: "Your shop is still loading, try again in a moment" };
  const run = (c: SyncClient) =>
    saveDraft({ mutate: (name, args) => c.mutate(name, args), world: () => c.getSnapshot().world }, shopId, draft, {
      food,
      // Real data keeps uploaded photos on the item; the demo keeps them on this phone.
      photoOf: (photo) => (!demo && parseRef(photo) ? (photo as string) : undefined),
      kept: (item, itemId) => {
        if (demo && item.photo) setOps(shopId, (s) => ({ items: { ...s.items, [itemId]: { ...s.items[itemId], photo: item.photo ?? undefined } } }));
      },
    });
  if (demo) {
    let result = loading;
    await asDemoDevice({ role: "owner", shopId, device: `owner-${shopId}` }, shopId, (c) => {
      result = run(c);
      return !result.error;
    });
    return result;
  }
  if (client.actor.shopId !== shopId && !(await becomeOwnerOf(shopId))) return loading;
  if (!(await whenVisible(client, shopId))) return loading;
  return run(client);
}

interface Editing {
  sectionKey: string;
  item: DraftItem | null;
  n: number;
}

/**
 * B13 Add your menu: sections, and in each the items added one by one with a price, a veg, egg or
 * non-veg mark and a photo (item.add). A typed or pasted list is still there for a long menu.
 */
export default function RegisterMenu() {
  const loaded = useJoinLoaded();
  const d = useJoin();
  const client = useClient();
  const { account } = useAccount();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!loaded) return <JoinLoading />;

  const service = d.kind === "salon" || d.kind === "clinic";
  const food = isFoodKind(d.kind);
  const draft = d.menuDraft ?? starterDraft(service);
  const count = itemCount(draft);
  const thing = service ? "service" : "item";
  const change = (next: (cur: MenuDraft) => MenuDraft) => joinStore.set((cur) => ({ menuDraft: next(cur.menuDraft ?? starterDraft(service)) }));
  const openItem = (sectionKey: string, item: DraftItem | null) => {
    setEditing((e) => ({ sectionKey, item, n: (e?.n ?? 0) + 1 }));
    setSheetOpen(true);
  };

  const add = async () => {
    setSubmitted(true);
    const named = draft.sections.find((s) => s.items.length && sectionProblem(draft, s.key, s.name));
    if (named || !count) {
      haptic.error();
      setError(named ? sectionProblem(draft, named.key, named.name) : `Add at least one ${thing} with its price`);
      return;
    }
    const toMark = food ? unmarked(draft) : [];
    if (toMark.length) {
      haptic.error();
      setError(toMark.length === 1 ? `Mark ${toMark[0].name} as veg, egg or non-veg` : `Mark ${toMark.length} items as veg, egg or non-veg, tap each to choose`);
      return;
    }
    setError(null);
    setBusy(true);
    const shopId = joinStore.get().shopId;
    let added = count;
    if (shopId) {
      const result = await saveMenu(client, shopId, draft, food);
      if (result.error) {
        setBusy(false);
        haptic.error();
        setError(result.error);
        return;
      }
      added = result.added;
    }
    setBusy(false);
    joinStore.set((cur) => ({ menuAdded: cur.menuAdded + added, menuDraft: null, ready: { ...cur.ready, menu: true } }));
    haptic.success();
    toast(`${added} ${added === 1 ? "item" : "items"} added to your menu`, { tone: "ok" });
    if (isBusiness(account) && !demo) router.push(routes.business.menu);
    else goBack(routes.business.join.ready);
  };

  const editingSection = draft.sections.find((s) => s.key === editing?.sectionKey);
  return (
    <Screen
      pad={[48, 18, 0]}
      dock={
        <>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button size="lg" full busy={busy} disabled={!count} onPress={() => void add()} haptic="none">
            {count ? `Add ${count} ${count === 1 ? "item" : "items"} to your menu` : "Add items to your menu"}
          </Button>
        </>
      }
    >
      <TitleHead title={service ? "Add your services" : "Add your menu"} back={routes.business.join.ready} />
      <Muted size={15} style={{ marginTop: 4 }}>
        {service ? "Make a category first, like Haircuts or Facials, then add each service to it with its price" : "Make a category first, like Breakfast or Meals, then add each item to it with its price and a photo"}
      </Muted>

      {draft.sections.map((section) => {
        const problem = sectionProblem(draft, section.key, section.name);
        const show = problem && (submitted || section.name.trim().length > 1) ? problem : undefined;
        return (
          <Card key={section.key} style={{ marginTop: 16, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
              <Field
                accessibilityLabel="Category name"
                value={section.name}
                placeholder={service ? "Haircuts" : "Breakfast"}
                maxLength={40}
                autoCapitalize="words"
                height={44}
                error={show}
                onChangeText={(name) => change((cur) => ({ sections: cur.sections.map((s) => (s.key === section.key ? { ...s, name } : s)) }))}
                style={{ flex: 1 }}
              />
              {draft.sections.length > 1 && !section.items.length ? (
                <View style={{ height: 44, justifyContent: "center" }}>
                  <Act color={color.leaf} onPress={() => change((cur) => ({ sections: cur.sections.filter((s) => s.key !== section.key) }))}>
                    Remove
                  </Act>
                </View>
              ) : null}
            </View>
            {section.items.map((item) => (
              <Arrive key={item.key} from="fade">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Change ${item.name}, ${inr(item.price)}`}
                  onPress={() => openItem(section.key, item)}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: color.rule, backgroundColor: pressed ? color.counter : "transparent" })}
                >
                  <View style={{ width: 44, height: 44, borderRadius: 8, overflow: "hidden", backgroundColor: color.counter, alignItems: "center", justifyContent: "center" }}>
                    {item.photo ? <Photo value={item.photo} alt="" ratio={1} style={{ width: 44, height: 44 }} /> : <Icon name="image" size={18} color={color.smoke} />}
                  </View>
                  {food && item.food ? <FoodMark food={item.food} /> : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text size={16} weight={500} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {food && !item.food ? (
                      <Text size={13} weight={500} color={color.alert}>
                        Choose veg or non-veg
                      </Text>
                    ) : null}
                  </View>
                  <Num size={17}>{inr(item.price)}</Num>
                </Pressable>
              </Arrive>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => openItem(section.key, null)}
              hitSlop={4}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}
            >
              <Icon name="plus" size={18} color={color.leaf} />
              <Text size={15} weight={600} green>
                {service ? "Add a service" : "Add an item"}
              </Text>
            </Pressable>
          </Card>
        );
      })}

      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 20, marginTop: 16 }}>
        <Button tone="out" size="sm" icon="plus" onPress={() => change((cur) => ({ sections: [...cur.sections, { key: newKey(), name: "", items: [] }] }))}>
          Add a category
        </Button>
        <Act color={color.leaf} onPress={() => setPasting(true)}>
          Paste a list instead
        </Act>
      </View>
      {!count ? (
        <Muted size={14} style={{ marginTop: 12 }}>
          {`Nothing yet: tap ${service ? "Add a service" : "Add an item"} to start`}
        </Muted>
      ) : null}
      <Muted size={13} style={{ marginTop: 12, marginBottom: 24 }}>
        Photos are made small for a quick menu and stay sharp on every screen
      </Muted>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} label={editing?.item ? `Change the ${thing}` : `Add ${service ? "a service" : "an item"}`} title={editing?.item ? `Change the ${thing}` : `Add ${service ? "a service" : "an item"}`}>
        {editing ? (
          <ItemForm
            key={editing.n}
            item={editing.item}
            sectionName={editingSection?.name.trim() || "this category"}
            service={service}
            food={food}
            shopId={d.shopId}
            taken={(name, except) => inDraft(draft, name, except)}
            onSave={(item, another) => {
              change((cur) => putItem(cur, editing.sectionKey, item));
              if (!another) setSheetOpen(false);
            }}
            onRemove={
              editing.item
                ? () => {
                    const key = editing.item?.key as string;
                    change((cur) => removeItem(cur, editing.sectionKey, key));
                    setSheetOpen(false);
                  }
                : undefined
            }
          />
        ) : null}
      </Sheet>

      <Sheet open={pasting} onClose={() => setPasting(false)} label="Paste a list" title="Paste a list">
        {pasting ? (
          <PasteForm
            text={d.menuText}
            sections={draft.sections.map((s, i) => ({ key: s.key, name: s.name.trim() || `Category ${i + 1}` }))}
            onAdd={(sectionKey, lines) => {
              const result = addPasted(draft, sectionKey, lines, food);
              joinStore.set({ menuDraft: result.draft, menuText: "" });
              setPasting(false);
              haptic.success();
              toast(`${result.added} ${result.added === 1 ? "item" : "items"} added, tap one to change its mark or add a photo`, { tone: "ok" });
            }}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}

/** One item: its photo, name, price and (for food) its mark. */
function ItemForm({
  item,
  sectionName,
  service,
  food,
  shopId,
  taken,
  onSave,
  onRemove,
}: {
  item: DraftItem | null;
  sectionName: string;
  service: boolean;
  food: boolean;
  shopId: string | null;
  taken: (name: string, except?: string) => boolean;
  onSave: (item: DraftItem, another: boolean) => void;
  onRemove?: () => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [price, setPrice] = useState(item ? rupees(item.price) : "");
  const [picked, setPicked] = useState<FoodType | null>(item?.food ?? null);
  const [photo, setPhoto] = useState(item?.photo ?? "");
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const upload = usePhotoUpload("item", shopId);
  const nameRef = useRef<TextInput>(null);
  const priceRef = useRef<TextInput>(null);
  const uploading = upload.state.status === "uploading";
  const thing = service ? "service" : "item";

  const paise = paiseOf(price);
  const nameError = nameProblem(name) ?? (taken(name, item?.key) ? `${name.trim()} is already on your menu` : null);
  const priceError = priceProblem(paise);
  const showName = tried || (name.trim().length > 1 && nameError) ? (nameError ?? undefined) : undefined;
  const showPrice = tried ? (priceError ?? undefined) : undefined;

  const choose = async (source: "camera" | "library") => {
    if (demo) {
      // The demo has no server to upload to: the photo stays on this phone, as in the item editor.
      try {
        const file = await pickPhoto(Platform.OS === "web" ? "library" : source);
        if (file) setPhoto(file.uri);
      } catch (error) {
        haptic.error();
        toast(error instanceof Error ? error.message : "That didn't work, try again", { tone: "bad" });
      }
      return;
    }
    if (!shopId || !(await becomeOwnerOf(shopId))) {
      haptic.error();
      toast("Your shop is still being set up, try the photo again in a moment", { tone: "bad" });
      return;
    }
    const ref = await upload.pick(source);
    if (ref) {
      haptic.success();
      setPhoto(ref);
    }
  };

  const save = (another: boolean) => {
    setTried(true);
    if (nameError) {
      haptic.error();
      nameRef.current?.focus();
      return;
    }
    if (priceError || paise === null) {
      haptic.error();
      priceRef.current?.focus();
      return;
    }
    const mark = foodOf(picked, name).food;
    if (food && !mark) {
      haptic.error();
      return;
    }
    if (uploading) return;
    onSave({ key: item?.key ?? newKey(), name: name.trim(), price: paise, ...(food && mark ? { food: mark } : {}), ...(photo ? { photo } : {}) }, another);
    haptic.success();
    if (!another) return;
    setSaved(name.trim());
    setName("");
    setPrice("");
    setPhoto("");
    setPicked(null);
    upload.reset();
    setTried(false);
    nameRef.current?.focus();
  };

  return (
    <View style={{ paddingBottom: 8 }}>
      <Muted size={14}>{`In ${sectionName}`}</Muted>
      <View style={{ flexDirection: "row", gap: 16, marginTop: 16, alignItems: "flex-start" }}>
        <View style={{ width: 96 }}>
          <Panel
            onPress={() => void choose("library")}
            role="button"
            accessibilityLabel={photo ? "Change photo" : "Add a photo"}
            style={{ width: 96, height: 96, padding: 0, overflow: "hidden", alignItems: "center", justifyContent: "center", gap: 4 }}
          >
            {uploading && upload.state.preview ? (
              <Photo value={upload.state.preview} alt="" ratio={1} style={{ width: 96, height: 96 }} />
            ) : photo ? (
              <Photo value={photo} alt={`${name.trim() || "Item"} photo`} ratio={1} style={{ width: 96, height: 96 }} />
            ) : (
              <>
                <Icon name="image" size={24} />
                <Text size={13} weight={600}>
                  Add photo
                </Text>
              </>
            )}
            <UploadVeil
              state={upload.state}
              onRetry={() =>
                void upload.retry().then((ref) => {
                  if (ref) setPhoto(ref);
                })
              }
            />
          </Panel>
          {photo && !uploading ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
              onPress={() => {
                upload.reset();
                setPhoto("");
              }}
              hitSlop={8}
              style={{ position: "absolute", top: 4, right: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.72)", alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="close" size={14} color={color.paper} />
            </Pressable>
          ) : null}
          {Platform.OS !== "web" ? (
            <View style={{ marginTop: 8, alignItems: "center" }}>
              <Act size={14} color={color.leaf} onPress={() => void choose("camera")}>
                Take a photo
              </Act>
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 12 }}>
          <Field
            ref={nameRef}
            label="Name"
            value={name}
            onChangeText={(text) => {
              setName(text);
              setSaved(null);
            }}
            placeholder={service ? "Haircut" : "Masala dosa"}
            autoComplete="off"
            autoCapitalize="sentences"
            maxLength={80}
            autoFocus={!item}
            error={showName}
            height={44}
            next={priceRef}
          />
          <Field
            ref={priceRef}
            label="Price"
            value={price}
            onChangeText={setPrice}
            pre="₹"
            placeholder="80"
            keyboardType="decimal-pad"
            error={showPrice}
            height={44}
            returnKeyType="done"
            onSubmitEditing={() => save(false)}
          />
        </View>
      </View>
      {food ? <FoodPick picked={picked} name={name} onPick={setPicked} error={tried && !foodOf(picked, name).food ? "Choose veg, egg or non-veg" : null} style={{ marginTop: 16 }} /> : null}
      <Muted size={13} style={{ marginTop: 12 }} accessibilityLiveRegion="polite">
        {saved ? `${saved} added, add the next one` : "A square photo in good light looks best"}
      </Muted>
      <View style={{ gap: 8, marginTop: 16 }}>
        <Button tone="ink" size="lg" full busy={uploading} onPress={() => save(false)} haptic="none">
          {item ? "Save" : `Add ${thing}`}
        </Button>
        {!item ? (
          <Button tone="out" size="lg" full disabled={uploading} onPress={() => save(true)} haptic="none">
            Add and start another
          </Button>
        ) : null}
        {onRemove ? (
          <View style={{ alignItems: "flex-start", marginTop: 4 }}>
            <Act color={color.alert} onPress={onRemove}>
              {`Remove ${thing}`}
            </Act>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** A long menu typed or pasted at once: one item per line, the price last. */
function PasteForm({ text, sections, onAdd }: { text: string; sections: { key: string; name: string }[]; onAdd: (sectionKey: string, lines: { name: string; price: number }[]) => void }) {
  const [into, setInto] = useState(sections[sections.length - 1].key);
  const lines = parseMenu(text);
  const good = goodItems(lines).map((l) => ({ name: l.name, price: l.price as number }));
  return (
    <View style={{ paddingBottom: 8 }}>
      <Muted size={14}>One item per line with its price at the end, like Masala dosa 80</Muted>
      {sections.length > 1 ? (
        <View style={{ marginTop: 16, gap: 8 }}>
          <Text size={15} weight={600}>
            Add them to
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityRole="radiogroup">
            {sections.map((s) => {
              const on = s.key === into;
              return (
                <Pressable
                  key={s.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => setInto(s.key)}
                  style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 18, justifyContent: "center", backgroundColor: on ? color.ink : color.counter }}
                >
                  <Text size={14} weight={600} color={on ? color.paper : undefined}>
                    {s.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      <Field
        label="Your list"
        placeholder={"Idli 2 pcs 40\nMasala dosa 80\nFilter coffee 25"}
        value={text}
        onChangeText={(menuText) => joinStore.set({ menuText })}
        multiline
        rows={5}
        autoCorrect={false}
        spellCheck={false}
        style={{ marginTop: 16 }}
      />
      {lines.map((l, i) => (
        <View key={`${l.line}-${i}`} style={{ flexDirection: "row", gap: 12, alignItems: "center", minHeight: 40, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: color.rule }}>
          <Text size={15} style={{ flex: 1, minWidth: 0 }} numberOfLines={2}>
            {l.name || l.line}
          </Text>
          {l.dup ? (
            <Chip tone="wait">Twice, added once</Chip>
          ) : l.price === null || l.price < 100 ? (
            <Chip tone="bad" icon="alert">
              No price
            </Chip>
          ) : (
            <Num size={16}>{inr(l.price)}</Num>
          )}
        </View>
      ))}
      <View style={{ marginTop: 16 }}>
        <Button tone="ink" size="lg" full disabled={!good.length} onPress={() => onAdd(into, good)} haptic="none">
          {good.length ? `Add ${good.length} ${good.length === 1 ? "item" : "items"}` : "Add items"}
        </Button>
      </View>
    </View>
  );
}
