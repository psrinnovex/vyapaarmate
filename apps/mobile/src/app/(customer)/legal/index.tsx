import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { color, haptic, Muted, Screen, Text } from "@/ui";
import { routes } from "@/routes";
import { PageHead } from "@/screens/customer/account-kit";
import { COMPLAINTS_TITLE, type LegalDoc } from "@/screens/customer/legal";
import { COMPANY } from "@shared/company";

const SHORT: [string, string][] = [
  ["We keep", "your name, phone, orders, receipts and consent choices."],
  ["We never ask for", "UPI PINs, card numbers or health details."],
  ["Shops see", "your name, phone and orders with them, and nothing about your other shops."],
  ["You can", "download or delete your data, and stop messages for any shop."],
];

const DOCS: { doc: LegalDoc; label: string }[] = [
  { doc: "privacy", label: "Full privacy notice" },
  { doc: "terms", label: "Terms of service" },
  { doc: "refunds", label: "Refunds and cancellations" },
  { doc: "complaints", label: COMPLAINTS_TITLE },
];

/** W21 Privacy, in short, with the legal pages inside the app. */
export default function Legal() {
  return (
    <Screen>
      <PageHead title="Privacy, in short" />
      <View style={{ marginTop: 8, gap: 12 }}>
        {SHORT.map(([lead, rest]) => (
          <Text key={lead} size={15} lh={1.55}>
            <Text weight={700}>{lead}</Text> {rest}
          </Text>
        ))}
      </View>
      <View style={{ marginTop: 8 }}>
        {DOCS.map((d, i) => (
          <Pressable
            key={d.doc}
            accessibilityRole="link"
            onPress={() => {
              haptic.select();
              router.push(routes.customer.legalDoc(d.doc));
            }}
            style={({ pressed }) => ({ paddingVertical: 12, borderBottomWidth: i === DOCS.length - 1 ? 0 : 1, borderBottomColor: color.rule, backgroundColor: pressed ? color.counter : "transparent" })}
          >
            <Text lh={1.35}>{d.label}</Text>
          </Pressable>
        ))}
      </View>
      <Muted size={13} style={{ marginTop: 12 }}>
        Version {COMPANY.legalUpdated}
      </Muted>
    </Screen>
  );
}
