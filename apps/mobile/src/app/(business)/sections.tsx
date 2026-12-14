import { useRef, useState } from "react";
import { Pressable, View, type TextInput } from "react-native";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { plural } from "@shared/sync/format";
import { inSection } from "@shared/sync/model";
import { Button, color, Field, haptic, Icon, Muted, motion, radius, Screen, Skeleton, Text, toast, useReduceMotion } from "@/ui";
import { useBusinessId, useClient, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { TitleBar } from "@/screens/business/parts";
import { moveId, sectionError, sectionsOf } from "@/screens/business/ops";
import { setOps, useOps } from "@/screens/business/ops-store";

const ROW = 52;
const GAP = 8;
const STEP = ROW + GAP;

/**
 * B25 Categories (the shop's menu sections): drag one (press and hold, then move) to change the order customers see;
 * rename with the pencil; add a new one at the end. Screen readers move sections with the
 * Move up / Move down actions. Saved on the shop, so every device and customer sees them.
 */
export default function Sections() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const ops = useOps(shopId);
  const client = useClient();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const field = useRef<TextInput>(null);
  const sections = shopId ? sectionsOf(world, shopId, ops) : [];
  const ids = sections.map((s) => s.id);
  const counts = (id: string) => Object.values(world.items).filter((i) => inSection(i, id)).length;

  const saveOrder = (next: string[]) => {
    if (!shopId) return false;
    const synced = next.filter((id) => !sections.find((s) => s.id === id)?.local);
    const r = client.mutate("category.order", { shopId, ids: synced });
    if (!r.ok && r.error !== "Nothing changed.") toast(r.error, { tone: "bad" });
    return r.ok;
  };

  const add = () => {
    if (!shopId) return;
    const clean = name.trim();
    const problem = sectionError(
      clean,
      sections.map((s) => s.name),
    );
    setError(problem);
    if (problem) {
      haptic.error();
      field.current?.focus();
      return;
    }
    const r = client.mutate("category.add", { shopId, name: clean });
    if (!r.ok) {
      setError(r.error);
      haptic.error();
      return;
    }
    const id = `k_${r.id}`;
    setName("");
    haptic.success();
    toast(`${clean} added`, { tone: "ok", action: { label: "Undo", onPress: () => client.mutate("category.remove", { categoryId: id }) } });
  };

  const moved = (id: string, to: number) => {
    if (!shopId) return;
    const from = ids;
    const at = ids.indexOf(id);
    if (at === to || at < 0) return;
    const next = moveId(ids, id, to - at);
    if (!saveOrder(next)) return;
    const section = sections[at];
    toast(`${section.name} moved`, { tone: "ok", action: { label: "Undo", onPress: () => saveOrder(from) } });
  };

  return (
    <Screen
      pad={[48, 20, 0]}
      dock={
        <Button size="lg" tone="ink" icon="plus" full onPress={add} testID="add-section">
          Add category
        </Button>
      }
    >
      <TitleBar title="Categories" backTo={routes.business.menu as string} />
      <Muted size={14} style={{ marginTop: 4 }}>
        Every item goes in a category, drag to change the order customers see
      </Muted>
      {!ready || !shopId ? (
        <View>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} h={ROW} r={radius.card} style={{ marginTop: GAP }} />
          ))}
        </View>
      ) : (
        <SortableList
          key={ids.join("|")}
          sections={sections.map((s) => ({ id: s.id, name: s.name, count: counts(s.id) }))}
          onMove={moved}
          onRename={(id, next) => {
            const section = sections.find((s) => s.id === id);
            const old = section?.name ?? "";
            if (next === old) return;
            const rename = (to: string) => {
              if (section?.local) return setOps(shopId, (s) => ({ sectionNames: { ...s.sectionNames, [id]: to } })), true;
              const r = client.mutate("category.update", { categoryId: id, name: to });
              if (!r.ok) toast(r.error, { tone: "bad" });
              return r.ok;
            };
            if (rename(next)) toast(`Renamed to ${next}`, { tone: "ok", action: { label: "Undo", onPress: () => rename(old) } });
          }}
        />
      )}
      <Field
        ref={field}
        label="New category"
        value={name}
        onChangeText={(t) => {
          setName(t);
          if (error) setError("");
        }}
        placeholder="Like Evening specials"
        error={error}
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={add}
        style={{ marginTop: 20 }}
      />
    </Screen>
  );
}

type Entry = { id: string; name: string; count: number };

function SortableList({ sections, onMove, onRename }: { sections: Entry[]; onMove: (id: string, to: number) => void; onRename: (id: string, name: string) => void }) {
  const positions = useSharedValue<Record<string, number>>(Object.fromEntries(sections.map((s, i) => [s.id, i])));
  const [dragging, setDragging] = useState<string | null>(null);
  return (
    <View style={{ height: sections.length * STEP, marginTop: GAP }}>
      {sections.map((s, i) => (
        <SortableRow key={s.id} entry={s} index={i} total={sections.length} positions={positions} dragging={dragging === s.id} setDragging={setDragging} onMove={onMove} onRename={onRename} />
      ))}
    </View>
  );
}

function SortableRow({
  entry,
  index,
  total,
  positions,
  dragging,
  setDragging,
  onMove,
  onRename,
}: {
  entry: Entry;
  index: number;
  total: number;
  positions: SharedValue<Record<string, number>>;
  dragging: boolean;
  setDragging: (id: string | null) => void;
  onMove: (id: string, to: number) => void;
  onRename: (id: string, name: string) => void;
}) {
  const reduce = useReduceMotion();
  const top = useSharedValue(index * STEP);
  const active = useSharedValue(0);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(entry.name);
  const id = entry.id;

  const start = () => {
    haptic.select();
    setDragging(id);
  };
  const finish = (to: number) => {
    setDragging(null);
    onMove(id, to);
  };

  const pan = Gesture.Pan()
    .activateAfterLongPress(180)
    .enabled(!editing)
    .onStart(() => {
      top.set((positions.get()[id] ?? index) * STEP);
      active.set(withTiming(1, { duration: motion.t1 }));
      runOnJS(start)();
    })
    .onChange((e) => {
      top.set(Math.max(0, Math.min((total - 1) * STEP, top.get() + e.changeY)));
      const to = Math.round(top.get() / STEP);
      const from = positions.get()[id];
      if (to === from) return;
      const next = { ...positions.get() };
      for (const key of Object.keys(next)) {
        if (key === id) continue;
        if (from < to && next[key] > from && next[key] <= to) next[key] -= 1;
        if (from > to && next[key] < from && next[key] >= to) next[key] += 1;
      }
      next[id] = to;
      positions.set(next);
    })
    .onFinalize(() => {
      const to = positions.get()[id];
      top.set(withSpring(to * STEP, motion.spring));
      active.set(withTiming(0, { duration: motion.t2 }));
      runOnJS(finish)(to);
    });

  const style = useAnimatedStyle(() => {
    const at = positions.value[id] ?? index;
    const y = active.value > 0 ? top.value : reduce ? at * STEP : withSpring(at * STEP, motion.spring);
    return {
      top: y,
      zIndex: active.value > 0 ? 2 : 0,
      transform: [{ rotate: `${-1 * active.value}deg` }],
      shadowOpacity: 0.3 * active.value,
      elevation: 8 * active.value,
    };
  });

  const rename = () => {
    const clean = text.trim();
    if (clean.length < 2) {
      haptic.error();
      toast("A category needs a name of 2 letters or more", { tone: "bad" });
      return;
    }
    setEditing(false);
    onRename(id, clean);
  };

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessible={!editing}
        accessibilityLabel={`${entry.name}, ${plural(entry.count, "item")}, position ${index + 1} of ${total}`}
        accessibilityHint="Press and hold, then drag to move"
        accessibilityActions={[
          { name: "moveUp", label: "Move up" },
          { name: "moveDown", label: "Move down" },
          { name: "activate", label: "Rename" },
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "moveUp" && index > 0) onMove(id, index - 1);
          else if (e.nativeEvent.actionName === "moveDown" && index < total - 1) onMove(id, index + 1);
          else if (e.nativeEvent.actionName === "activate") {
            setText(entry.name);
            setEditing(true);
          }
        }}
        style={[
          {
            position: "absolute",
            left: 0,
            right: 0,
            height: ROW,
            paddingHorizontal: 16,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            borderRadius: radius.card,
            borderWidth: dragging ? 2 : 1,
            borderColor: dragging ? color.ink : color.rule,
            backgroundColor: color.paper,
            shadowColor: "#000",
            shadowRadius: 15,
            shadowOffset: { width: 0, height: 12 },
          },
          style,
        ]}
      >
        <Icon name="menu" size={20} color={dragging ? color.ink : color.smoke} />
        {editing ? (
          <Field
            autoFocus
            value={text}
            onChangeText={setText}
            accessibilityLabel={`New name for ${entry.name}`}
            onSubmitEditing={rename}
            onBlur={rename}
            returnKeyType="done"
            height={36}
            style={{ flex: 1 }}
          />
        ) : (
          <Text weight={700} numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
            {entry.name}
          </Text>
        )}
        <Muted size={14}>{plural(entry.count, "item")}</Muted>
        {!dragging && !editing && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Rename ${entry.name}`}
            hitSlop={8}
            onPress={() => {
              setText(entry.name);
              setEditing(true);
            }}
            style={{ padding: 4, margin: -4 }}
          >
            <Icon name="edit" size={18} />
          </Pressable>
        )}
      </Animated.View>
    </GestureDetector>
  );
}
