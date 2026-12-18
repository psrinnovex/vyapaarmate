import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Act, Button, Chip, color, Field, haptic, Headline, Muted, Screen, Sheet, Text, toast } from "@/ui";
import { SYNC_MODE, useSnapshot } from "@/sync";
import { routes } from "@/routes";
import { csv } from "@/screens/business/files/csv";
import { saveFile } from "@/screens/business/files/save";
import { Note, SettingRow, TitleHead } from "@/screens/business/forms";
import { useShop } from "@/screens/business/settings/board";
import { istDay, istStamp } from "@shared/sync/model";

const demo = SYNC_MODE === "demo";

/**
 * B51 Data and privacy: exports of the shop's orders (CSV, shared from the phone), customers'
 * requests, and closing the shop. Closing has no server step yet: the demo says nothing was
 * deleted; with real data the owner asks us in Help.
 */
export default function PrivacySettings() {
  const shop = useShop();
  const { world } = useSnapshot();
  const [closing, setClosing] = useState(false);
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const name = shop?.name ?? "Sri Sai Tiffins";
  const slug = shop?.slug ?? "shop";

  const exportRows = async (kind: "all" | "accountant", label: string) => {
    const orders = Object.values(world.orders).filter((o) => o.shopId === shop?.id);
    const rows: (string | number)[][] =
      kind === "all"
        ? [["Order", "Customer", "Phone", "Status", "Paid", "Method", "Total (₹)", "Placed"], ...orders.map((o) => [o.token, o.customer, o.phone, o.status, o.pay, o.method, o.total / 100, istStamp(o.createdAt)])]
        : [
            ["Bill", "Date", "Taxable (₹)", "CGST (₹)", "SGST (₹)", "Total (₹)"],
            ...orders.filter((o) => o.status !== "CANCELLED").map((o) => [o.token, istDay(o.createdAt), (o.subtotal - o.discount) / 100, o.gst / 200, o.gst / 200, o.total / 100]),
          ];
    try {
      await saveFile(kind === "all" ? `${slug}-orders.csv` : `${slug}-gst-summary.csv`, csv(rows), "csv", label);
      toast(`${label}: ${orders.length} ${orders.length === 1 ? "order" : "orders"} exported`, { tone: "ok" });
    } catch (error) {
      toast(error instanceof Error ? error.message : "That didn't work. Try again.", { tone: "bad" });
    }
  };

  const problem = typed.trim().toLowerCase() !== name.toLowerCase() ? `Type ${name} exactly.` : null;
  const close = () => {
    setTried(true);
    if (problem) return haptic.error();
    setClosing(false);
    if (demo) toast("Demo: nothing was deleted. In the real app this starts the 30-day countdown.", { tone: "info", ms: 5000 });
    else {
      toast("Tell us in the chat and we close the shop and start the 30-day countdown", { tone: "info", ms: 5000 });
      router.push(routes.business.help);
    }
  };

  return (
    <Screen pad={[48, 18, 0]}>
      <TitleHead title="Data and privacy" back={routes.business.more} />
      <Text weight={600} style={{ marginTop: 8 }}>
        Your shop&apos;s data
      </Text>
      <View style={{ marginTop: 4 }}>
        <SettingRow title="Export everything" bold={false} sub="Orders, bills, customers, menu, as CSV files" right={<Text><Act onPress={() => void exportRows("all", "Export everything")}>Export</Act></Text>} />
        <SettingRow title="Export for my accountant" bold={false} sub="Bills and GST summary" divider={false} right={<Text><Act onPress={() => void exportRows("accountant", "Export for my accountant")}>Export</Act></Text>} />
      </View>
      <Text weight={600} style={{ marginTop: 16 }}>
        Customer requests
      </Text>
      <View style={{ marginTop: 4 }}>
        {demo ? (
          <>
            <SettingRow title="Kavya Rao asked for her data" bold={false} sub="Due 24 Feb 2027, we prepare it for you" right={<Chip tone="new">In progress</Chip>} />
            <SettingRow title="Customer asked to be deleted" bold={false} sub="Done 12 Nov" divider={false} right={<Chip tone="ok">Done</Chip>} />
          </>
        ) : (
          <Muted style={{ paddingVertical: 12 }}>No requests from customers</Muted>
        )}
      </View>
      <Note style={{ marginTop: 12 }}>You decide why customer data is collected; we only process it for you. We help you answer their requests on time.</Note>
      <Text weight={600} style={{ marginTop: 16 }}>
        Close the shop
      </Text>
      <SettingRow
        title={
          <Text weight={600} color={color.alert}>
            Delete this shop
          </Text>
        }
        sub="Bills stay as long as tax law requires; everything else is deleted after 30 days"
        divider={false}
        onPress={() => {
          setTyped("");
          setTried(false);
          setClosing(true);
        }}
        accessibilityLabel="Delete this shop"
      />
      <Sheet open={closing} onClose={() => setClosing(false)} label="Delete this shop">
        <Headline size={26} color={color.alert}>{`Delete ${name}?`}</Headline>
        <Text size={15} style={{ marginTop: 8 }}>
          Your link and QR stop working at once. Bills stay as long as tax law requires; everything else is deleted after 30 days.
        </Text>
        <Field label="Type the shop name to confirm" value={typed} onChangeText={setTyped} placeholder={name} autoCorrect={false} returnKeyType="done" onSubmitEditing={close} error={tried ? problem : null} style={{ marginTop: 12 }} />
        <View style={{ gap: 8, marginTop: 16 }}>
          <Button tone="danger" size="lg" full onPress={close} haptic="none">
            Delete this shop
          </Button>
          <Button tone="ghost" full onPress={() => setClosing(false)}>
            Keep my shop
          </Button>
        </View>
      </Sheet>
    </Screen>
  );
}
