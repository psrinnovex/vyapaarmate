import { useState } from "react";
import { Share, View } from "react-native";
import { Button, Card, color, font, Headline, Muted, Panel, Qr, Screen, Skeleton, Text, toast } from "@/ui";
import { SYNC_MODE } from "@/sync";
import { routes } from "@/routes";
import { TitleHead } from "@/screens/business/forms";
import { pdfDocument } from "@/screens/business/files/pdf";
import { saveFile } from "@/screens/business/files/save";
import { useShop } from "@/screens/business/settings/board";

const SCRIPT_FONT = { te: font.te, kn: font.kn, hi: font.hi } as const;

/**
 * B47 QR and share kit (the board is desktop-only; this is its phone layout): the counter standee
 * with the shop's real link QR, the standee and poster as PDFs, a status message, and the link to
 * share. PDFs are built on the phone (Latin text only, so the local-script name stays on screen).
 */
export default function QrKit() {
  const shop = useShop();
  const [busy, setBusy] = useState<string | null>(null);
  if (!shop) {
    return (
      <Screen pad={[48, 18, 0]}>
        <TitleHead title="QR and share kit" back={routes.business.more} />
        <Skeleton h={360} r={18} style={{ marginTop: 16 }} />
      </Screen>
    );
  }
  const link = `vyapaarmate.com/b/${shop.slug}`;
  const url = `https://${link}`;

  const share = async (message: string) => {
    try {
      await Share.share({ message, url, title: shop.name });
    } catch {
      toast(`Your link: ${link}`, { tone: "info" });
    }
  };

  const pdf = async (what: "standee" | "poster") => {
    setBusy(what);
    try {
      const doc = pdfDocument(
        what === "standee"
          ? [
              { text: "Scan to order from", size: 18, center: true, gap: 40 },
              { text: shop.name, size: 36, bold: true, center: true, gap: 14 },
            ]
          : [
              { text: shop.name, size: 44, bold: true, center: true, gap: 40 },
              { text: "Order ahead. Pay by any UPI app.", size: 20, center: true, gap: 18 },
            ],
        {
          value: url,
          size: what === "standee" ? 300 : 360,
          after: what === "standee" ? [{ text: "Order ahead. Pay by any UPI app.", size: 16, center: true, gap: 16 }, { text: link, size: 14, center: true }] : [{ text: link, size: 18, center: true, gap: 16 }],
        }
      );
      await saveFile(`${shop.slug}-${what}.pdf`, doc, "pdf", what === "standee" ? "Counter standee" : "Wall poster");
    } catch (error) {
      toast(error instanceof Error ? error.message : "That didn't work. Try again.", { tone: "bad" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen pad={[48, 18, 0]}>
      <TitleHead title="QR and share kit" back={routes.business.more} />
      <Muted size={15} style={{ marginTop: 4 }}>
        {`Everything that points customers to ${link}`}
      </Muted>
      <View style={{ alignSelf: "center", width: 248, marginTop: 20, paddingTop: 24, paddingBottom: 20, paddingHorizontal: 16, borderWidth: 3, borderColor: color.ink, borderTopLeftRadius: 64, borderTopRightRadius: 64, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, alignItems: "center" }}>
        <Muted size={15} weight={600}>
          Scan to order from
        </Muted>
        {shop.local ? (
          <Text size={20} color={color.leaf} style={{ fontFamily: SCRIPT_FONT[shop.script], marginTop: 4 }} numberOfLines={1}>
            {shop.local}
          </Text>
        ) : null}
        <Headline size={24} center style={{ marginTop: 4 }} numberOfLines={2}>
          {shop.name}
        </Headline>
        <View style={{ marginTop: 12 }}>
          <Qr value={url} size={176} label={`QR code for ${link}`} />
        </View>
        <Muted size={13} center style={{ marginTop: 8 }}>
          Order ahead. Pay by any UPI app.
        </Muted>
      </View>
      <View style={{ gap: 12, marginTop: 20 }}>
        <KitCard title="Counter standee" sub="A PDF to print and fold, or order a printed acrylic standee at cost">
          <Button tone="ink" size="sm" busy={busy === "standee"} onPress={() => void pdf("standee")}>
            Download PDF
          </Button>
        </KitCard>
        <KitCard title="Wall poster" sub="A4, with your shop name and QR">
          <Button tone="out" size="sm" busy={busy === "poster"} onPress={() => void pdf("poster")}>
            Download PDF
          </Button>
        </KitCard>
        <KitCard title="WhatsApp status" sub="Your link with a line about today, ready to post">
          <Button tone="out" size="sm" onPress={() => void share(`Order ahead from ${shop.name}. Pay by any UPI app: ${url}`)}>
            Share
          </Button>
        </KitCard>
        <Panel style={{ padding: 16 }}>
          <Text weight={600}>Your link</Text>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center", marginTop: 8 }}>
            <View style={{ flex: 1, height: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 6, borderWidth: 1, borderColor: color.rule, backgroundColor: color.paper }}>
              <Text numberOfLines={1} selectable>
                {link}
              </Text>
            </View>
            <Button size="sm" onPress={() => void share(url)}>
              Share
            </Button>
          </View>
          {SYNC_MODE === "demo" ? (
            <Muted size={14} style={{ marginTop: 8 }}>
              Opened 1,204 times this month, mostly from WhatsApp
            </Muted>
          ) : null}
        </Panel>
      </View>
    </Screen>
  );
}

function KitCard({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <Card style={{ paddingVertical: 16, paddingHorizontal: 16, flexDirection: "row", gap: 12, alignItems: "center" }}>
      <View style={{ flex: 1 }}>
        <Text weight={600}>{title}</Text>
        <Muted size={14}>{sub}</Muted>
      </View>
      {children}
    </Card>
  );
}
