import { act, create } from "react-test-renderer";
import { Text } from "react-native";
import { NoShops } from "@/screens/customer/soon";
import { routes } from "@/routes";

/** With no shop to show, Home and Search always offer the area screen and the QR scanner. */
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (to: unknown) => mockPush(to) } }));
jest.mock("@/sync", () => ({ api: jest.fn(), useAccount: () => ({ account: null }) }));
jest.mock("@/screens/waiting-list", () => ({ keepForWaitingList: jest.fn() }));
jest.mock("@/screens/soon-street", () => {
  const { Text: T, View } = jest.requireActual("react-native");
  return {
    QuietStreet: ({ why, place, children }: { why: string; place: string; children: React.ReactNode }) => (
      <View>
        <T>{`${why} ${place}`.trim()}</T>
        {children}
      </View>
    ),
  };
});
jest.mock("@/ui", () => {
  const { Pressable, Text: T } = jest.requireActual("react-native");
  return {
    Muted: T,
    Button: ({ children, onPress, testID }: { children: React.ReactNode; onPress: () => void; testID: string }) => (
      <Pressable onPress={onPress} testID={testID}>
        <T>{children}</T>
      </Pressable>
    ),
  };
});

const show = async (here: Parameters<typeof NoShops>[0]["here"]) => {
  let tree!: ReturnType<typeof create>;
  await act(async () => {
    tree = create(<NoShops here={here} />);
  });
  return tree;
};
const words = (tree: ReturnType<typeof create>) => tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join(""));

it("asks for the area first, and opens the area screen", async () => {
  const tree = await show(null);
  expect(words(tree)).toEqual(["where", "Choose your area", "Scan a shop's QR"]);
  await act(async () => tree.root.findAllByProps({ testID: "choose-area" })[0].props.onPress());
  expect(mockPush).toHaveBeenLastCalledWith(routes.customer.location);
  await act(async () => tree.root.findAllByProps({ testID: "scan-shop" })[0].props.onPress());
  expect(mockPush).toHaveBeenLastCalledWith(routes.customer.scan);
});

it("names the area no shop reaches, and offers another", async () => {
  expect(words(await show({ lat: 28.6, lng: 77.2, label: "New Delhi", at: 0, how: "area" }))).toEqual(["none New Delhi", "Choose another area", "Scan a shop's QR"]);
});
