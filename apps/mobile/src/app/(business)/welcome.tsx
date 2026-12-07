import { View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Button, Chip, color, Headline, LiveDot, Num, Raised, Screen, Text } from "@/ui";
import { routes } from "@/routes";

const MARK = require("../../../assets/brand/mark-on-dark.png");

/**
 * BA08 Welcome (business, signed out): what the app does at a glance (an order ringing, UPI
 * reaching the bank, a WhatsApp update), then Register your shop or Sign in.
 */
export default function Welcome() {
  return (
    <Screen
      night
      pad={[48, 20, 0]}
      dock={
        <>
          <Button size="lg" full onPress={() => router.push(routes.business.register)} testID="register">
            Register your shop
          </Button>
          <Button size="lg" tone="out" full onPress={() => router.push(routes.business.signIn)} testID="sign-in">
            Sign in
          </Button>
          <Text size={13} muted center>
            Work at a shop? Ask the owner to invite your number, then sign in.
          </Text>
        </>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }}>
        <Image source={MARK} style={{ width: 32, height: 32 }} contentFit="contain" accessible={false} />
        <Headline size={20} color={color.paper}>
          VyapaarMate Business
        </Headline>
      </View>
      <View accessible accessibilityLabel="An order ringing, a UPI payment reaching your bank, and a WhatsApp update to the customer" style={{ marginTop: 24, gap: 8 }}>
          <View style={{ backgroundColor: color.paper, borderRadius: 14, padding: 16, transform: [{ rotate: "-1.5deg" }] }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Num size={24} color={color.ink}>
                #142
              </Num>
              <Chip tone="new">New</Chip>
            </View>
            <Text size={14} color={color.ink} style={{ marginTop: 4 }}>
              Kavya Rao, masala dosa ×2, filter coffee
            </Text>
          </View>
          <Raised style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 16, paddingHorizontal: 16 }}>
            <LiveDot size={12} />
            <Num size={22} color={color.paper} style={{ flex: 1 }}>
              ₹185 received
            </Num>
            <Text size={13} muted>
              UPI, your bank
            </Text>
          </Raised>
          <View style={{ backgroundColor: color.doneBg, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, marginLeft: 44 }}>
            <Text size={13} weight={600} color={color.leaf}>
              Sent on WhatsApp
            </Text>
            <Text size={14} color={color.ink}>
              Order #142 is ready for pickup.
            </Text>
          </View>
      </View>
      <Headline size={40} lh={1.05} color={color.paper} style={{ marginTop: 40 }}>
        Run your counter from this phone
      </Headline>
      <Text size={17} muted style={{ marginTop: 12 }}>
        Orders ring here, UPI goes to your own bank, and customers hear from you on WhatsApp.
      </Text>
    </Screen>
  );
}
