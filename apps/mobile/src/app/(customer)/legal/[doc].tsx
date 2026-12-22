import { View } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import { Headline, Muted, Panel, Screen, Text } from "@/ui";
import { usePlatform } from "@/sync";
import { routes } from "@/routes";
import { Bullets, PageHead } from "@/screens/customer/account-kit";
import { isLegalDoc, legalPage } from "@/screens/customer/legal";

/** W21 in-app legal pages: privacy notice (W14), terms (W15), refunds (W17), complaints (W18). */
export default function LegalPage() {
  "use no memo"; // Reads what the team set, which the compiler can't see change.
  usePlatform();
  const { doc } = useLocalSearchParams<{ doc: string }>();
  if (!isLegalDoc(doc)) return <Redirect href={routes.customer.legal} />;
  const page = legalPage(doc);
  return (
    <Screen>
      <PageHead title={page.title} backTo={routes.customer.legal} />
      <Text size={17} lh={1.5} style={{ marginTop: 8 }}>
        {page.lead}
      </Text>
      {page.updated ? (
        <Muted size={14} style={{ marginTop: 8 }}>
          {page.updated}
        </Muted>
      ) : null}
      {page.sections.map((s) => (
        <View key={s.heading} style={{ marginTop: 24 }}>
          <Headline size={22} lh={1.15}>
            {s.heading}
          </Headline>
          {s.body ? (
            <Text lh={1.6} style={{ marginTop: 8 }}>
              {s.body}
            </Text>
          ) : null}
          {s.list ? <Bullets items={s.list} style={{ marginTop: 8 }} /> : null}
          {s.after ? (
            <Text lh={1.6} style={{ marginTop: 8 }}>
              {s.after}
            </Text>
          ) : null}
        </View>
      ))}
      {page.facts && page.facts.rows.length > 0 ? (
        <Panel style={{ padding: 20, marginTop: 24 }}>
          <Headline size={20}>{page.facts.title}</Headline>
          <View style={{ marginTop: 8 }}>
            {page.facts.rows.map(([label, value]) => (
              <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 4 }}>
                <Muted size={15}>{label}</Muted>
                <Text size={15} style={{ textAlign: "right", flexShrink: 1 }}>
                  {value}
                </Text>
              </View>
            ))}
          </View>
        </Panel>
      ) : null}
      {page.note ? (
        <Text size={15} lh={1.5} style={{ marginTop: 16 }}>
          {page.note}
        </Text>
      ) : null}
    </Screen>
  );
}
