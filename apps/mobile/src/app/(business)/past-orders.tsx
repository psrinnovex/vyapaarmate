import { useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { count, inr, phone as phoneText, time } from "@shared/sync/format";
import { Button, Card, Chip, color, Field, haptic, Icon, Muted, Num, Panel, Rule, Screen, Sheet, Skeleton, Slip, Text, toast } from "@/ui";
import { refresh, useBusinessId, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { filterPast, PAYS, pastCsv, pastRows, pastTotals, RANGES, TYPES, type PastRow } from "@/screens/business/orders";
import { TitleHead } from "@/screens/business/forms";

const PAGE = 20;
const when = (at: number) => `${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(at)}, ${time(at)}`;

/**
 * B19 Past orders: finished and cancelled orders, with search (token, name, phone, UPI ref),
 * filters, totals, pages and a CSV export (shared from the phone).
 */
export default function PastOrders() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const now = useClock(30_000);
  const [q, setQ] = useState("");
  const [range, setRange] = useState(0);
  const [type, setType] = useState(0);
  const [pay, setPay] = useState(0);
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<PastRow | null>(null);

  const all = useMemo(() => (shopId ? pastRows(world, shopId) : []), [world, shopId]);
  const rows = filterPast(all, { q, range, type, pay }, now);
  const totals = pastTotals(rows);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const at = Math.min(page, pages - 1);
  const shown = rows.slice(at * PAGE, at * PAGE + PAGE);
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(0);
  };

  const exportCsv = async () => {
    if (!rows.length) {
      toast("No orders to export. Clear the search or choose other filters.", { tone: "info" });
      return;
    }
    const text = pastCsv(rows);
    const name = `${(world.shops[shopId ?? ""]?.slug ?? "shop").replace(/[^a-z0-9-]/gi, "")}-orders.csv`;
    try {
      if (Platform.OS === "web") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
        a.download = name;
        a.click();
      } else {
        const file = new File(Paths.cache, name);
        if (file.exists) file.delete();
        file.create();
        file.write(text);
        await Sharing.shareAsync(file.uri, { mimeType: "text/csv", dialogTitle: "Export orders", UTI: "public.comma-separated-values-text" });
      }
      toast(`${count(rows.length)} orders exported`, { tone: "ok" });
    } catch {
      haptic.error();
      toast("The export didn't work. Try again.", { tone: "bad" });
    }
  };

  return (
    <Screen pad={[48, 16, 0]} onRefresh={refresh}>
      <TitleHead
        title="Past orders"
        back={routes.business.orders}
        right={
          <Button size="sm" tone="out" icon="download" onPress={exportCsv}>
            Export CSV
          </Button>
        }
      />
      <Field
        value={q}
        onChangeText={reset(setQ)}
        placeholder="Token, name, phone or UPI ref"
        accessibilityLabel="Search past orders by token, name, phone or UPI reference"
        pre={<Icon name="search" size={18} color={color.smoke} />}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        boxStyle={{ backgroundColor: color.counter, borderColor: color.counter }}
        style={{ marginTop: 12 }}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 12 }} contentContainerStyle={{ gap: 8 }}>
        <Pick label="Days" options={RANGES} value={range} onChange={reset(setRange)} always />
        <Pick label="Order type" options={TYPES} value={type} onChange={reset(setType)} />
        <Pick label="Payment" options={PAYS} value={pay} onChange={reset(setPay)} />
      </ScrollView>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
        <Stat label="Orders" value={count(totals.orders)} />
        <Stat label="Sales" value={inr(totals.sales)} />
        <Stat label="Average order" value={inr(totals.average)} />
        <Stat label="Cancelled" value={count(totals.cancelled)} sub={`${totals.cancelledShare}%`} />
      </View>
      {!ready ? (
        <View style={{ gap: 8, marginTop: 16 }}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} h={64} r={10} />
          ))}
        </View>
      ) : (
        <View style={{ marginTop: 8 }}>
          {shown.map((r, i) => (
            <View key={r.id}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Order ${r.token}, ${r.customer}, ${inr(r.total)}, ${r.cancelled ? "cancelled" : "handed over"}`}
                onPress={() => setDetail(r)}
                style={({ pressed }) => ({ flexDirection: "row", gap: 8, paddingVertical: 12, backgroundColor: pressed ? color.counter : "transparent" })}
              >
                <Num size={17} style={{ width: 48 }}>
                  #{r.token}
                </Num>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                    <Text size={15} weight={600} numberOfLines={1} style={{ flex: 1 }}>
                      {r.customer}
                    </Text>
                    <Num size={16}>{inr(r.total)}</Num>
                  </View>
                  <Muted size={13} numberOfLines={1}>
                    {when(r.at)}, {r.type}, {r.payment}
                  </Muted>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }}>
                    <Text size={13} numberOfLines={1} style={{ flex: 1 }}>
                      {r.items}
                    </Text>
                    <Chip tone={r.cancelled ? "bad" : "ok"} height={24} size={12}>
                      {r.cancelled ? "Cancelled" : "Handed over"}
                    </Chip>
                  </View>
                </View>
              </Pressable>
              {i < shown.length - 1 && <Rule />}
            </View>
          ))}
          {!rows.length && (
            <Muted size={15} style={{ paddingVertical: 16 }}>
              {all.length ? "No orders match. Clear the search or choose other filters." : "Finished orders show here once they are handed over or cancelled"}
            </Muted>
          )}
        </View>
      )}
      <Muted size={14} style={{ marginTop: 12 }}>
        Showing {rows.length ? `${count(at * PAGE + 1)} to ${count(at * PAGE + shown.length)}` : "0"} of {count(rows.length)}. Export includes items, payments and GST.
      </Muted>
      {pages > 1 && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 }}>
          <Button size="sm" tone="out" disabled={at === 0} onPress={() => setPage(at - 1)}>
            Previous
          </Button>
          <Num size={16} style={{ flex: 1, textAlign: "center" }} accessibilityLiveRegion="polite">
            Page {at + 1} of {pages}
          </Num>
          <Button size="sm" tone="out" disabled={at >= pages - 1} onPress={() => setPage(at + 1)}>
            Next
          </Button>
        </View>
      )}
      <Sheet open={Boolean(detail)} onClose={() => setDetail(null)} label={detail ? `Order #${detail.token}` : "Order"} title={detail ? `Order #${detail.token}` : undefined}>
        {detail && (
          <>
            <Muted size={14}>
              {when(detail.at)}, {detail.type}
            </Muted>
            <View style={{ marginTop: 12, gap: 4 }}>
              <Line k="Customer">{`${detail.customer}${detail.phone ? `, ${phoneText(detail.phone)}` : ""}`}</Line>
              <Line k="Items">{detail.items}</Line>
              <Line k="Payment">{`${detail.payment}${detail.ref ? ` (${detail.ref})` : ""}`}</Line>
              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                <Muted size={15}>Total with GST</Muted>
                <Num size={18}>{inr(detail.total)}</Num>
              </View>
            </View>
            <View style={{ gap: 8, marginTop: 16 }}>
              <Button tone="ink" full onPress={() => {
                const id = detail.id;
                setDetail(null);
                router.push(routes.business.order(id));
              }}>
                {`Open order #${detail.token}`}
              </Button>
              <Button tone="out" full onPress={() => setDetail(null)}>
                Close
              </Button>
            </View>
          </>
        )}
      </Sheet>
    </Screen>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Panel style={{ flexBasis: "47%", flexGrow: 1, padding: 16 }}>
      <Muted size={13}>{label}</Muted>
      <Num size={28} lh={1.1}>
        {value}
      </Num>
      {sub ? <Muted size={13}>{sub}</Muted> : null}
    </Panel>
  );
}

function Line({ k, children }: { k: string; children: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <Muted size={15}>{k}</Muted>
      <Text size={15} style={{ flexShrink: 1, textAlign: "right" }}>
        {children}
      </Text>
    </View>
  );
}

/** A filter chip that opens its choices in a sheet; black once it filters (the days chip always). */
function Pick({ label, options, value, onChange, always }: { label: string; options: string[]; value: number; onChange: (i: number) => void; always?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${options[value]}`} onPress={() => setOpen(true)} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }] })}>
        <Chip tone={value || always ? "ink" : "plain"}>{options[value]}</Chip>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} label={label} title={label}>
        <View style={{ gap: 8, marginTop: 8 }}>
          {options.map((o, i) => {
            const on = i === value;
            const Box = on ? Slip : Card;
            return (
              <Box
                key={o}
                role="button"
                accessibilityLabel={o}
                onPress={() => {
                  haptic.select();
                  onChange(i);
                  setOpen(false);
                }}
                style={{ paddingVertical: on ? 12 : 13, paddingHorizontal: on ? 14 : 15, flexDirection: "row", alignItems: "center" }}
              >
                <Text weight={on ? 600 : 400} style={{ flex: 1 }}>
                  {o}
                </Text>
                {on && <Icon name="check" size={20} />}
              </Box>
            );
          })}
        </View>
      </Sheet>
    </>
  );
}
