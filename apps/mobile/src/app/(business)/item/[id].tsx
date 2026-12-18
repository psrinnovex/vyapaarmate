import { useRef, useState } from "react";
import { Platform, Pressable, View, type TextInput } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { inr } from "@shared/sync/format";
import { gstRateOf, isFood, type FoodType, type Item, type Shop } from "@shared/sync/model";
import { categoryIdeas } from "@shared/menu-categories";
import { fixedByHand, transliterate } from "@shared/i18n/translit";
import { Act, Button, Card, ChipFilter, color, ErrorText, Field, font, haptic, Icon, Muted, Panel, Photo, Rule, Screen, Sheet, Skeleton, Text, toast, UploadVeil } from "@/ui";
import { pickPhoto, SYNC_MODE, useBusinessId, useClient, usePhotoUpload, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { foodOf, FoodPick, Missing, TitleBar } from "@/screens/business/parts";
import { itemErrors, rupeesText, scriptLanguage, sectionsOf, stockValue, toPaise, type ItemField, type ItemForm } from "@/screens/business/ops";
import { readOps, setOps, useOps, type ItemExtra } from "@/screens/business/ops-store";

/** Starting values the design shows for the demo shop's signature item (demo only). */
const DESIGN_DEFAULTS: Record<string, ItemExtra> = {
  "Masala dosa": {
    local: "మసాలా దోసె",
    options: [
      { name: "Extra chutney", price: 1000 },
      { name: "Make it ghee roast", price: 2000 },
    ],
  },
};

const demo = SYNC_MODE === "demo";
const back = () => (router.canGoBack() ? router.back() : router.replace(routes.business.menu));

/**
 * B24 Item editor: name and local name, veg / egg / non-veg, price, today's stock, GST and HSN,
 * options, and a photo (take one or pick one; shrunk on the phone and uploaded with progress and
 * retry). Saved with item.add / item.update / item.price / item.stock; removed with item.remove.
 */
export default function ItemEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const ops = useOps(shopId);
  const shop = shopId ? world.shops[shopId] : undefined;
  const isNew = id === "new";
  const item = !isNew && id ? world.items[id] : undefined;

  if (!ready || !shop) {
    return (
      <Screen pad={[48, 20, 0]}>
        <TitleBar title="Item" backTo={routes.business.menu as string} />
        <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
          <Skeleton w={92} h={92} r={14} />
          <View style={{ flex: 1, gap: 12 }}>
            <Skeleton h={40} />
            <Skeleton h={40} />
          </View>
        </View>
        <Skeleton h={44} r={10} style={{ marginTop: 16 }} />
        <Skeleton h={44} style={{ marginTop: 16 }} />
      </Screen>
    );
  }
  if (!isNew && (!item || item.shopId !== shop.id)) {
    return (
      <Screen pad={[48, 20, 0]}>
        <TitleBar title="Item not found" backTo={routes.business.menu as string} />
        <Missing text="This item is not on your menu any more." back="Back to menu" onBack={back} />
      </Screen>
    );
  }
  const extra: ItemExtra = { ...(demo && item ? DESIGN_DEFAULTS[item.name] : null), ...(item ? ops.items[item.id] : null) };
  return <Editor key={item?.id ?? "new"} item={item ?? null} extra={extra} shop={shop} />;
}

function Editor({ item, extra, shop }: { item: Item | null; extra: ItemExtra; shop: Shop }) {
  const client = useClient();
  const { world } = useSnapshot();
  const ops = useOps(shop.id);
  const food = isFood(shop.kind);
  const items = Object.values(world.items).filter((i) => i.shopId === shop.id);
  const sections = sectionsOf(world, shop.id, ops).filter((s) => !s.local);
  const upload = usePhotoUpload("item", shop.id);

  // The name in the shop's script is written from the English name, unless the owner fixed its spelling.
  const [byHand, setByHand] = useState(() => fixedByHand(extra.local ?? "", item?.name ?? "", shop.script));
  const [form, setForm] = useState<ItemForm>({
    name: item?.name ?? "",
    local: byHand ? (extra.local ?? "") : transliterate(item?.name ?? "", shop.script),
    price: item ? rupeesText(item.price) : "",
    stock: item && item.stock !== null ? String(item.stock) : "",
    hsn: extra.hsn ?? (food ? "996331" : ""),
  });
  // The owner's own mark; until they pick one it follows the item's name (see FoodPick).
  const [picked, setPicked] = useState<FoodType | null>(item?.food ?? null);
  // Every item goes in a category: a new one starts in the shop's only category; with more, the owner picks.
  const [categoryId, setCategoryId] = useState<string | null>(item?.categoryId ?? (sections.length === 1 ? sections[0].id : null));
  const [ideaA, ideaB] = categoryIdeas(shop.kind, []);
  const [newCategory, setNewCategory] = useState("");
  const [options, setOptions] = useState(extra.options ?? []);
  const [photo, setPhoto] = useState<string>((demo ? (extra.photo ?? item?.photo) : item?.photo) ?? "");
  const [touched, setTouched] = useState<Partial<Record<ItemField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [adding, setAdding] = useState(false);
  const [chooser, setChooser] = useState(false);
  const [removing, setRemoving] = useState(false);

  const nameRef = useRef<TextInput>(null);
  const localRef = useRef<TextInput>(null);
  const priceRef = useRef<TextInput>(null);
  const stockRef = useRef<TextInput>(null);
  const hsnRef = useRef<TextInput>(null);
  // A name written for the owner is never theirs to shorten, so only one they typed is checked.
  const errors = itemErrors(byHand ? form : { ...form, local: "" }, items, item?.id ?? null);
  const show = (f: ItemField) => (submitted || touched[f] ? errors[f] : undefined);
  const set = (f: ItemField) => (text: string) => setForm((v) => ({ ...v, [f]: text }));
  const blur = (f: ItemField) => () => setTouched((t) => ({ ...t, [f]: true }));
  const cleanName = form.name.trim();
  const mark = foodOf(picked, form.name).food;
  const category = sections.find((s) => s.id === categoryId);
  const categoryError = category ? null : sections.length ? "Choose the category this item goes in" : "Add a category first, then this item goes in it";
  const foodError = food && !mark ? "Choose veg, egg or non-veg" : null;

  const addCategory = () => {
    const result = client.mutate("category.add", { shopId: shop.id, name: newCategory.trim() });
    if (!result.ok) return;
    haptic.success();
    setCategoryId(`k_${result.id}`);
    toast(`${newCategory.trim()} added, this item goes in it`, { tone: "ok" });
    setNewCategory("");
  };

  const choose = async (source: "camera" | "library") => {
    setChooser(false);
    if (demo) {
      // The demo has no server to upload to: the photo stays on this phone, as on the website's demo.
      try {
        const file = await pickPhoto(Platform.OS === "web" ? "library" : source);
        if (file) setPhoto(file.uri);
      } catch (error) {
        haptic.error();
        toast(error instanceof Error ? error.message : "That didn't work. Try again.", { tone: "bad" });
      }
      return;
    }
    const ref = await upload.pick(source);
    if (ref) {
      haptic.success();
      setPhoto(ref);
    }
  };

  const save = () => {
    setSubmitted(true);
    const order: ItemField[] = ["name", "local", "price", "stock", "hsn"];
    const first = order.find((f) => errors[f]);
    if (first) {
      haptic.error();
      ({ name: nameRef, local: localRef, price: priceRef, stock: stockRef, hsn: hsnRef })[first].current?.focus();
      return;
    }
    if (categoryError || foodError) {
      haptic.error();
      toast(categoryError ?? (foodError as string), { tone: "bad" });
      return;
    }
    if (upload.state.status === "uploading") {
      toast("Wait a moment: the photo is still uploading", { tone: "info" });
      return;
    }
    const paise = toPaise(form.price) as number;
    const stock = stockValue(form.stock);
    const nextExtra: ItemExtra = { local: form.local.trim(), hsn: form.hsn.trim(), options, photo: demo ? photo || undefined : undefined };

    if (!item) {
      if (!category) return;
      const added = client.mutate("item.add", { shopId: shop.id, categoryId: category.id, name: cleanName, price: paise, food: food && mark ? mark : undefined, ...(!demo && photo ? { photo } : {}) });
      if (!added.ok) return;
      const newId = `i_${added.id}`;
      if (stock !== null) client.mutate("item.stock", { itemId: newId, stock });
      setOps(shop.id, (s) => ({ items: { ...s.items, [newId]: nextExtra } }));
      haptic.success();
      toast(`${cleanName} added at ${inr(paise)}. Customers see it now.`, { tone: "ok" });
      back();
      return;
    }

    const synced = world.items[item.id];
    const before = { price: synced.price, stock: synced.stock, name: synced.name, food: synced.food, categoryId: synced.categoryId, photo: synced.photo ?? null, extra: readOps(shop.id).items[item.id] };
    if (paise !== synced.price && !client.mutate("item.price", { itemId: item.id, price: paise }).ok) return;
    if (stock !== synced.stock) client.mutate("item.stock", { itemId: item.id, stock });
    const patch: { name?: string; food?: FoodType; categoryId?: string; photo?: string | null } = {};
    if (cleanName !== synced.name) patch.name = cleanName;
    if (food && mark && mark !== synced.food) patch.food = mark;
    if (category && category.id !== synced.categoryId) patch.categoryId = category.id;
    if (!demo && (photo || null) !== (synced.photo ?? null)) patch.photo = photo || null;
    if (Object.keys(patch).length && !client.mutate("item.update", { itemId: item.id, patch }).ok) return;
    setOps(shop.id, (s) => ({ items: { ...s.items, [item.id]: nextExtra } }));
    haptic.success();
    toast(`${cleanName} saved`, {
      tone: "ok",
      action: {
        label: "Undo",
        onPress: () => {
          if (paise !== before.price) client.mutate("item.price", { itemId: item.id, price: before.price });
          if (stock !== before.stock) client.mutate("item.stock", { itemId: item.id, stock: before.stock });
          const undo: { name?: string; food?: FoodType; categoryId?: string; photo?: string | null } = {};
          if (patch.name) undo.name = before.name;
          if (patch.food && before.food) undo.food = before.food;
          if (patch.categoryId) undo.categoryId = before.categoryId;
          if (patch.photo !== undefined) undo.photo = before.photo;
          if (Object.keys(undo).length) client.mutate("item.update", { itemId: item.id, patch: undo });
          setOps(shop.id, (s) => {
            const next = { ...s.items };
            if (before.extra) next[item.id] = before.extra;
            else delete next[item.id];
            return { items: next };
          });
          toast(`${before.name} is back as it was`, { tone: "info" });
        },
      },
    });
    back();
  };

  const remove = () => {
    if (!item) return;
    setRemoving(false);
    if (!client.mutate("item.remove", { itemId: item.id }).ok) return;
    setOps(shop.id, (s) => {
      const next = { ...s.items };
      delete next[item.id];
      return { items: next };
    });
    haptic.success();
    toast(`${item.name} removed from the menu`, { tone: "ok" });
    back();
  };

  const busy = upload.state.status === "uploading" || upload.state.status === "failed";
  return (
    <Screen pad={[48, 20, 0]}>
      <TitleBar title={cleanName || (item ? item.name : "New item")} action={{ label: "Save", onPress: save }} backTo={routes.business.menu as string} />
      <View style={{ flexDirection: "row", gap: 12, marginTop: 8 }}>
        <View style={{ width: 92 }}>
          <Panel
            onPress={() => setChooser(true)}
            role="button"
            accessibilityLabel={photo ? "Change photo" : "Add a photo"}
            style={{ width: 92, height: 92, padding: 0, overflow: "hidden", alignItems: "center", justifyContent: "center", gap: 4 }}
          >
            {busy && upload.state.preview ? (
              <Photo value={upload.state.preview} alt="" ratio={1} style={{ width: 92, height: 92 }} />
            ) : photo ? (
              <Photo value={photo} alt={`${cleanName || "Item"} photo`} ratio={1} style={{ width: 92, height: 92 }} />
            ) : (
              <>
                <Icon name="image" size={24} />
                <Text size={12} weight={600}>
                  Photo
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
          {photo && !busy ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
              onPress={() => {
                upload.reset();
                setPhoto("");
              }}
              hitSlop={8}
              style={{ position: "absolute", top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.7)", alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="close" size={14} color={color.paper} />
            </Pressable>
          ) : null}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <Field
            ref={nameRef}
            label="Name"
            value={form.name}
            onChangeText={(name) => setForm((v) => ({ ...v, name, ...(byHand ? {} : { local: transliterate(name, shop.script) }) }))}
            onBlur={blur("name")}
            error={show("name")}
            autoComplete="off"
            autoCapitalize="sentences"
            height={40}
            next={byHand ? localRef : priceRef}
            testID="item-name"
          />
          <Field
            ref={localRef}
            label={`Name in ${scriptLanguage(shop.script)}`}
            value={form.local}
            editable={byHand}
            onChangeText={set("local")}
            onBlur={blur("local")}
            error={show("local")}
            hint={byHand ? "Type it the way your customers read it" : "Written for you from the name above"}
            autoComplete="off"
            height={40}
            fontFamily={font[shop.script]}
            next={priceRef}
            testID="item-local"
          />
          {!byHand && (
            <Pressable accessibilityRole="button" onPress={() => setByHand(true)} hitSlop={8} style={{ alignSelf: "flex-start" }}>
              <Text size={15} weight={600} style={{ textDecorationLine: "underline" }}>
                Fix the spelling
              </Text>
            </Pressable>
          )}
        </View>
      </View>
      {sections.length > 0 ? (
        <View style={{ marginTop: 16, gap: 8 }}>
          <Text size={15} weight={600}>
            Category
          </Text>
          <ChipFilter items={sections.map((s) => ({ label: s.name }))} index={sections.findIndex((s) => s.id === categoryId)} onChange={(i) => setCategoryId(sections[i].id)} label="Category" />
          {submitted && categoryError ? <ErrorText>{categoryError}</ErrorText> : sections.length === 1 ? <Muted size={13}>Every item goes in a category, add more from Categories</Muted> : null}
        </View>
      ) : (
        <Card style={{ marginTop: 16, gap: 8 }}>
          <Text size={15} weight={600}>
            Add a category first
          </Text>
          <Muted size={13}>
            Like {ideaA} or {ideaB}, then this item goes in it
          </Muted>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
            <Field value={newCategory} onChangeText={setNewCategory} placeholder={ideaA} accessibilityLabel="Category name" maxLength={40} height={44} style={{ flex: 1 }} returnKeyType="done" onSubmitEditing={addCategory} />
            <Button size="md" tone="ink" onPress={addCategory}>
              Add category
            </Button>
          </View>
        </Card>
      )}
      {food && <FoodPick picked={picked} name={form.name} onPick={setPicked} error={submitted ? foodError : null} style={{ marginTop: 16 }} />}
      <View style={{ flexDirection: "row", gap: 12, marginTop: 12, alignItems: "flex-start" }}>
        <Field
          ref={priceRef}
          label="Price"
          value={form.price}
          onChangeText={set("price")}
          onBlur={blur("price")}
          error={show("price")}
          keyboardType="decimal-pad"
          pre={<Text weight={600}>₹</Text>}
          height={44}
          next={stockRef}
          style={{ flex: 1 }}
          testID="item-price"
        />
        <Field
          ref={stockRef}
          label="Stock today"
          value={form.stock}
          onChangeText={set("stock")}
          onBlur={blur("stock")}
          error={show("stock")}
          hint="Sold out at 0"
          placeholder="Not counted"
          keyboardType="number-pad"
          height={44}
          next={hsnRef}
          style={{ flex: 1 }}
        />
      </View>
      <View style={{ flexDirection: "row", gap: 12, marginTop: 8, alignItems: "flex-start" }}>
        <View style={{ flex: 1 }} accessible accessibilityLabel={`GST on bills, ${gstRateOf(shop) ? `${gstRateOf(shop) / 100}%` : "none"}, set for the whole shop in Tax and licences`}>
          <Text size={14} weight={600}>
            GST on bills
          </Text>
          <Text size={15} style={{ minHeight: 44, paddingTop: 12 }}>
            {gstRateOf(shop) ? `${gstRateOf(shop) / 100}%` : "None"}
          </Text>
          <Muted size={13}>Set for the whole shop in Tax and licences</Muted>
        </View>
        <Field
          ref={hsnRef}
          label="HSN or SAC"
          value={form.hsn}
          onChangeText={set("hsn")}
          onBlur={blur("hsn")}
          error={show("hsn")}
          hint="Optional GST code for bills: HSN for goods, SAC for services"
          keyboardType="number-pad"
          height={44}
          returnKeyType="done"
          onSubmitEditing={save}
          style={{ flex: 1 }}
        />
      </View>

      <Text weight={700} style={{ marginTop: 16 }}>
        Options
      </Text>
      <View style={{ marginTop: 8 }}>
        {options.map((o, i) => (
          <View
            key={`${o.name}-${i}`}
            style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: i === options.length - 1 && !adding ? 0 : 1, borderBottomColor: color.rule }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text lh={1.35}>{o.name}</Text>
              <Muted size={14}>{inr(o.price)}</Muted>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${o.name}`}
              onPress={() => setOptions(options.filter((_, n) => n !== i))}
              hitSlop={6}
              style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="close" size={18} color={color.smoke} />
            </Pressable>
            {i === options.length - 1 && !adding && (
              <Text>
                <Act weight={600} onPress={() => setAdding(true)}>
                  Add option
                </Act>
              </Text>
            )}
          </View>
        ))}
        {!options.length && !adding && (
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12 }}>
            <Muted size={15} style={{ flex: 1 }}>
              No options yet, like extra chutney
            </Muted>
            <Text>
              <Act weight={600} onPress={() => setAdding(true)}>
                Add option
              </Act>
            </Text>
          </View>
        )}
        {adding && (
          <NewOption
            taken={options.map((o) => o.name.toLowerCase())}
            onAdd={(o) => {
              setOptions([...options, o]);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        )}
      </View>

      {item && (
        <>
          <Rule style={{ marginTop: 20 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${item.name} from the menu`}
            onPress={() => setRemoving(true)}
            style={({ pressed }) => ({
              minHeight: 48,
              marginTop: 12,
              borderRadius: 8,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 8,
              backgroundColor: pressed ? color.alertBg : "transparent",
            })}
          >
            <Icon name="trash" size={18} color={color.alert} />
            <Text weight={700} color={color.alert}>
              Remove from menu
            </Text>
          </Pressable>
        </>
      )}
      <View style={{ height: 24 }} />

      <Sheet open={chooser} onClose={() => setChooser(false)} label="Item photo" title={photo ? "Change photo" : "Add a photo"}>
        <Muted size={14} style={{ marginTop: 4 }}>
          Customers see it on your shop page. A square photo in good light works best.
        </Muted>
        <View style={{ gap: 8, marginTop: 16 }}>
          {Platform.OS !== "web" && (
            <Button size="lg" full icon="image" onPress={() => void choose("camera")}>
              Take a photo
            </Button>
          )}
          <Button size="lg" full tone="out" onPress={() => void choose("library")}>
            Choose from your photos
          </Button>
        </View>
      </Sheet>

      <Sheet open={removing} onClose={() => setRemoving(false)} label="Remove item" title={item ? `Remove ${item.name}?` : "Remove item?"}>
        <Text style={{ marginTop: 8 }}>Customers can&apos;t order it any more. Past orders and bills keep it.</Text>
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button size="lg" full tone="danger" haptic="warning" onPress={remove}>
            Remove item
          </Button>
          <Button size="md" full tone="ghost" onPress={() => setRemoving(false)}>
            Keep it
          </Button>
        </View>
      </Sheet>
    </Screen>
  );
}

function NewOption({ onAdd, onCancel, taken }: { onAdd: (o: { name: string; price: number }) => void; onCancel: () => void; taken: string[] }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [tried, setTried] = useState(false);
  const priceRef = useRef<TextInput>(null);
  const paise = toPaise(price);
  const nameErr = name.trim().length < 2 ? "Name the option" : taken.includes(name.trim().toLowerCase()) ? "That option is already there" : "";
  const priceErr = price.trim() === "" ? "" : paise === null || paise > 10_000_000 ? "Enter the extra price in rupees, or leave empty" : "";
  const add = () => {
    setTried(true);
    if (nameErr || priceErr) {
      haptic.error();
      return;
    }
    onAdd({ name: name.trim(), price: paise ?? 0 });
  };
  return (
    <Card style={{ padding: 12, marginTop: 8 }}>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Field label="Option" autoFocus value={name} onChangeText={setName} placeholder="Like Extra chutney" height={44} invalid={tried && !!nameErr} next={priceRef} style={{ flex: 1 }} />
        <Field
          ref={priceRef}
          label="Extra price"
          value={price}
          onChangeText={setPrice}
          keyboardType="decimal-pad"
          placeholder="0"
          pre={<Text weight={600}>₹</Text>}
          height={44}
          invalid={tried && !!priceErr}
          returnKeyType="done"
          onSubmitEditing={add}
          style={{ flex: 1 }}
        />
      </View>
      {tried && (nameErr || priceErr) ? <ErrorText style={{ marginTop: 8 }}>{nameErr || priceErr}</ErrorText> : null}
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Button size="sm" tone="ink" onPress={add}>
          Add
        </Button>
        <Button size="sm" tone="ghost" onPress={onCancel}>
          Cancel
        </Button>
      </View>
    </Card>
  );
}
