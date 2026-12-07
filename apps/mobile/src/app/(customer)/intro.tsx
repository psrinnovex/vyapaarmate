import { useRef, useState, type ReactNode } from "react";
import { ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Button, Clay, color, Headline, Night, Num, Screen, ShopBoard, Slip, Text, type ClayName } from "@/ui";
import { routes } from "@/routes";

type Piece = { clay: ClayName; size: number; left: number; top: number; turn: number };

const PAGES: { title: string; text: string; pieces: Piece[]; card: ReactNode }[] = [
  {
    title: "Order ahead from the shops near you",
    text: "Your regular tiffin centre, salon, clinic or kirana. Skip the line and pick it up when it's ready.",
    pieces: [
      { clay: "steaming_bowl", size: 96, left: 20, top: 20, turn: -8 },
      { clay: "barber_pole", size: 80, left: 236, top: 28, turn: 10 },
      { clay: "shopping_cart", size: 92, left: 220, top: 196, turn: 6 },
      { clay: "stethoscope", size: 76, left: 28, top: 212, turn: -10 },
    ],
    card: (
      <>
        <ShopBoard local="శ్రీ సాయి టిఫిన్స్" name="Sri Sai Tiffins" script="te" size={18} localSize={20} style={{ position: "absolute", left: 92, top: 116, transform: [{ rotate: "-2deg" }] }} />
        <Slip style={{ position: "absolute", left: 120, top: 204, width: 120, paddingVertical: 8, paddingHorizontal: 12 }}>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.signal }} />
            <Text size={12} weight={600}>
              Ready
            </Text>
          </View>
          <Num size={22}>#142</Num>
        </Slip>
      </>
    ),
  },
  {
    title: "Pay the shop directly by UPI",
    text: "Money goes straight to the shop's own UPI ID from your UPI app. No wallet, no extra charge, and the shop confirms it.",
    pieces: [
      { clay: "mobile_phone", size: 148, left: 32, top: 68, turn: -10 },
      { clay: "money_with_wings", size: 104, left: 196, top: 32, turn: 12 },
      { clay: "shield", size: 68, left: 228, top: 196, turn: 8 },
    ],
    card: (
      <Night style={{ position: "absolute", left: 148, top: 148, width: 172, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 }}>
        <Text size={12} muted>
          Paid by UPI to
        </Text>
        <Text size={14} weight={700}>
          Sri Sai Tiffins
        </Text>
        <Num size={24} color={color.signal}>
          ₹174.30
        </Num>
      </Night>
    ),
  },
  {
    title: "See it the moment it's ready",
    text: "Live steps for orders, your place in a clinic queue, and a WhatsApp message when it's your turn.",
    pieces: [
      { clay: "bellhop_bell", size: 116, left: 28, top: 36, turn: -6 },
      { clay: "party_popper", size: 96, left: 224, top: 20, turn: 12 },
      { clay: "ticket", size: 92, left: 200, top: 204, turn: -12 },
    ],
    card: (
      <View style={{ position: "absolute", left: 32, top: 176, width: 176, backgroundColor: color.paper, borderRadius: 16, padding: 12 }}>
        <Text size={12} weight={600} green>
          Sri Sai Tiffins, now
        </Text>
        <Text size={14} lh={1.3} style={{ marginTop: 4 }}>
          Order #142 is ready. Show token 142 at the counter.
        </Text>
      </View>
    ),
  },
];

/**
 * CA02, CA02b, CA02c Welcome (first launch only): three pages to swipe or step through, then
 * language (CA03), location (CA04) and updates (CA05). Skip goes straight to the language.
 */
export default function Welcome() {
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const pager = useRef<ScrollView>(null);
  const last = page === PAGES.length - 1;
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)));
  const start = () => router.replace(routes.customer.language(true));

  return (
    <Screen
      scroll={false}
      pad={[52, 0, 0]}
      dock={
        <Button size="lg" full onPress={() => (last ? start() : pager.current?.scrollTo({ x: (page + 1) * width, animated: true }))}>
          {last ? "Get started" : "Next"}
        </Button>
      }
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Image source={require("../../../assets/brand/mark-on-light.png")} style={{ width: 32, height: 32 }} accessible={false} />
          <Headline size={20} accessibilityRole="text">
            VyapaarMate
          </Headline>
        </View>
        {!last && (
          <Button tone="ghost" size="sm" onPress={start}>
            Skip
          </Button>
        )}
      </View>
      <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onEnd} onScrollEndDrag={onEnd} scrollEventThrottle={64} style={{ flex: 1 }}>
        {PAGES.map((p, i) => (
          <View key={p.title} style={{ width, paddingHorizontal: 24 }} accessibilityLabel={`Page ${i + 1} of ${PAGES.length}`}>
            <View style={{ height: 328, marginTop: 20, borderRadius: 28, backgroundColor: color.counter, overflow: "hidden" }} accessible={false}>
              {p.pieces.map((piece) => (
                <Clay key={piece.clay} name={piece.clay} size={piece.size} style={{ position: "absolute", left: piece.left, top: piece.top, transform: [{ rotate: `${piece.turn}deg` }] }} />
              ))}
              {p.card}
            </View>
            <Headline size={38} lh={0.98} style={{ marginTop: 24 }}>
              {p.title}
            </Headline>
            <Text size={17} style={{ marginTop: 12 }}>
              {p.text}
            </Text>
          </View>
        ))}
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 24, paddingBottom: 16 }} accessibilityLabel={`Page ${page + 1} of ${PAGES.length}`}>
        {PAGES.map((p, i) => (
          <View key={p.title} style={{ width: i === page ? 24 : 8, height: 8, borderRadius: 4, backgroundColor: i === page ? color.ink : "#C4CBC1" }} />
        ))}
      </View>
    </Screen>
  );
}
