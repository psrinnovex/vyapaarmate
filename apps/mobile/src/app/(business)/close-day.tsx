import { useMemo, useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { router } from "expo-router";
import { inr, time } from "@shared/sync/format";
import { istDay } from "@shared/sync/model";
import { Act, Button, Card, Chip, color, CountUp, ErrorText, Field, FlashOnChange, haptic, Muted, Screen, Slip, Text, toast } from "@/ui";
import { refresh, useBusinessId, useClock, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { Stat, TitleBar } from "@/screens/business/parts";
import { cashWords, closeDaySummary, h12, toPaise } from "@/screens/business/ops";
import { setOps, useOps } from "@/screens/business/ops-store";
import { shareFile } from "@/screens/business/share-file";

const longDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short" });

/**
 * B37 Close the day: check today's UPI against the bank, count the cash, see what happened, then
 * close and share the day's report. The close is kept on this phone, as the website keeps it in
 * the browser.
 */
export default function CloseDay() {
  const shopId = useBusinessId();
  const { world, ready } = useSnapshot();
  const ops = useOps(shopId);
  const now = useClock(30_000);
  const [upi, setUpi] = useState<"yes" | "no" | null>(null);
  const [cash, setCash] = useState("");
  const [tried, setTried] = useState(false);
  const cashRef = useRef<TextInput>(null);
  const shop = shopId ? world.shops[shopId] : undefined;
  const s = useMemo(() => closeDaySummary(world, shopId ?? "", now), [world, shopId, now]);

  const counted = toPaise(cash);
  const cashErr = cash.trim() === "" ? "Count the cash and type the amount" : counted === null ? "Type the amount in rupees, like 3550" : "";
  const upiErr = upi === null ? "Check your bank app and answer this first" : "";
  const today = istDay(now);
  const closedToday = ops.closed?.day === today ? ops.closed : null;
  const words = cashWords(counted, s.cash);

  const close = async () => {
    setTried(true);
    if (upiErr || cashErr) {
      haptic.error();
      if (!upiErr) cashRef.current?.focus();
      return;
    }
    if (!shopId || !shop) return;
    setOps(shopId, () => ({ closed: { day: today, at: Date.now() } }));
    haptic.success();
    toast("Day closed. Your report is ready to share.", { tone: "ok" });
    const report = [
      `${shop.name}, ${longDay.format(now).replace(",", "")}`,
      `Money in ${inr(s.total)} from ${s.orders} ${s.orders === 1 ? "order" : "orders"}`,
      `UPI ${inr(s.upiTotal)}${upi === "yes" ? ", matches the bank" : ""}`,
      `Cash ${inr(counted ?? 0)} counted, ${inr(s.cash)} expected`,
      s.top ? `Top seller ${s.top[0]}, ${s.top[1]}` : "",
      s.soldOut.length ? `Sold out: ${s.soldOut.join(", ")}` : "Nothing sold out",
    ]
      .filter(Boolean)
      .join("\n");
    await shareFile(`day-${today}.txt`, report, "text/plain", "Day report").catch(() => undefined);
    router.push(routes.business.reports);
  };

  return (
    <Screen
      pad={[48, 16, 0]}
      onRefresh={refresh}
      dock={
        <Button size="lg" tone="ink" full disabled={!ready} haptic="none" onPress={() => void close()}>
          Close the day and share report
        </Button>
      }
    >
      <TitleBar title="Close the day" backTo={routes.business.money as string} />
      <Muted size={14}>
        {`${longDay.format(now).replace(",", "")}, ${time(now)}`}
        {closedToday ? `. Closed once at ${time(closedToday.at)}; closing again updates the report.` : ""}
      </Muted>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Stat label="Money in">
          <CountUp to={ready ? s.total : 0} from={0} ms={900} format={(n) => inr(Math.round(n))} size={28} lh={1.1} />
        </Stat>
        <Stat label="Orders">
          <CountUp to={ready ? s.orders : 0} from={0} ms={900} size={28} lh={1.1} />
        </Stat>
      </View>

      <Text weight={700} style={{ marginTop: 16 }}>
        1. Check UPI against your bank
      </Text>
      <Card style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 8, flexDirection: "row", gap: 12, alignItems: "center" }}>
        <Text size={14} style={{ flex: 1 }}>
          Does your bank app show{" "}
          <Text size={17} variant="num">
            {inr(s.upiTotal)}
          </Text>{" "}
          by UPI today?
        </Text>
        {upi === "yes" ? (
          <FlashOnChange value={upi} style={{ borderRadius: 999 }}>
            <Chip tone="ok" icon="check">
              Matched
            </Chip>
          </FlashOnChange>
        ) : (
          <>
            <Button size="sm" tone="out" onPress={() => setUpi("no")} accessibilityLabel="No, it doesn't match">
              No
            </Button>
            <Button size="sm" haptic="success" onPress={() => setUpi("yes")} accessibilityLabel="Yes, it matches">
              Yes
            </Button>
          </>
        )}
      </Card>
      {upi === "no" && (
        <Text size={14} style={{ marginTop: 8 }}>
          Find what&apos;s missing in{" "}
          <Act weight={600} onPress={() => router.push(routes.business.paymentsCheck)}>
            Payments to check
          </Act>
          , then come back. Or tap Yes once it matches.
        </Text>
      )}
      {tried && upiErr ? <ErrorText style={{ marginTop: 8 }}>{upiErr}</ErrorText> : null}

      <Text weight={700} style={{ marginTop: 16 }}>
        2. Count the cash
      </Text>
      <Field
        ref={cashRef}
        label="Cash in the drawer"
        value={cash}
        onChangeText={setCash}
        onBlur={() => cash && setTried(true)}
        keyboardType="decimal-pad"
        placeholder={`₹${(s.cash / 100).toLocaleString("en-IN")} expected`}
        pre={<Text weight={600}>₹</Text>}
        error={tried && cashErr ? cashErr : undefined}
        returnKeyType="done"
        onSubmitEditing={() => void close()}
        style={{ marginTop: 8 }}
      />
      {!(tried && cashErr) && (
        <Text size={14} weight={words.tone === "hint" ? 400 : 600} color={words.tone === "ok" ? color.leaf : words.tone === "bad" ? color.alert : color.smoke} style={{ marginTop: 4 }}>
          {words.text}
        </Text>
      )}

      <Text weight={700} style={{ marginTop: 16 }}>
        3. What happened today
      </Text>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Orders by hour${s.busyFrom !== null ? `, busiest ${h12(s.busyFrom).replace(/ (am|pm)/, "")} to ${h12(s.busyTo as number)}` : ""}`}
        style={{ flexDirection: "row", height: 64, alignItems: "flex-end", gap: 4, marginTop: 8 }}
      >
        {s.hours.map((n, i) => (
          <View
            key={i}
            style={{ flex: 1, height: `${s.max ? Math.max(6, (n / s.max) * 100) : 6}%`, backgroundColor: s.busy.includes(i) ? color.ink : "#C4CBC1", borderTopLeftRadius: 4, borderTopRightRadius: 4 }}
          />
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
        <Muted size={12}>6 am</Muted>
        <Muted size={12}>{s.busyFrom !== null ? `Busiest ${h12(s.busyFrom).replace(/ (am|pm)/, "")} to ${h12(s.busyTo as number)}` : "No orders yet"}</Muted>
        <Muted size={12}>10 pm</Muted>
      </View>
      <Text size={14} style={{ marginTop: 8 }}>
        {s.top ? (
          <>
            Top seller{" "}
            <Text size={14} weight={700}>
              {s.top[0]}
            </Text>
            , {s.top[1]}.{" "}
          </>
        ) : null}
        {s.soldOut.length ? (
          <>
            Sold out:{" "}
            <Text size={14} weight={700}>
              {s.soldOut.join(", ")}
            </Text>
            .
          </>
        ) : (
          "Nothing sold out."
        )}
      </Text>
      <Slip style={{ paddingVertical: 12, paddingHorizontal: 16, marginTop: 12, marginBottom: 12 }}>
        <Text size={13} weight={700} color={color.leaf}>
          Tip for tomorrow
        </Text>
        <Text size={14} style={{ marginTop: 4 }}>
          {s.soldOutDays && s.tipItem
            ? `${s.tipItem} sold out before noon on ${s.soldOutDays} of the last ${s.days} days. Plan about 20 more.`
            : "Sales were steady this week. Plan the same stock as today."}
        </Text>
      </Slip>
    </Screen>
  );
}
