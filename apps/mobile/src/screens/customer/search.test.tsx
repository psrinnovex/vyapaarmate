import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import Search from "@/app/(customer)/(tabs)/search";
import { routes } from "@/routes";
import { FIRST_CITIES, type Served } from "@shared/cities";

/** Search with no shop to show: before an area is chosen it says to choose one, never that nothing matches. */
let mockHere: { lat: number; lng: number; label: string } | null = null;
let mockServed: Served = { ...FIRST_CITIES, everywhere: true };
const mockPush = jest.fn();
const mockWorld = {
  shops: { s_sai: { id: "s_sai", slug: "sri-sai-tiffins", name: "Sri Sai Tiffins", local: "", area: "Benz Circle", city: "Vijayawada", kind: "tiffin", status: "APPROVED", open: true, reach: 10, geo: { lat: 16.4995, lng: 80.6564 } } },
  items: {},
};
jest.mock("expo-router", () => ({ router: { push: (to: unknown) => mockPush(to) }, useLocalSearchParams: () => ({}) }));
jest.mock("@/sync", () => ({
  SYNC_MODE: "remote",
  prefs: { get: () => new Promise(() => undefined) },
  refresh: jest.fn(),
  useClock: () => 0,
  useFollow: () => true,
  useHere: () => mockHere,
  usePlatform: () => ({ served: mockServed }),
  useSnapshot: () => ({ ready: true, world: mockWorld }),
}));
jest.mock("@/screens/customer/kit", () => ({ NeedTiles: () => null }));
jest.mock("@/screens/customer/soon", () => {
  const { Text: RNText } = jest.requireActual("react-native");
  return { SoonHere: ({ here }: { here: { label: string } }) => <RNText>{`soon ${here.label}`}</RNText> };
});
jest.mock("@/screens/customer/shop-card", () => {
  const { Text: RNText } = jest.requireActual("react-native");
  return { cardStatus: () => null, CardGrid: ({ items }: { items: { id: string }[] }) => items.map((i) => <RNText key={i.id}>{`card ${i.id}`}</RNText>) };
});
jest.mock("@/ui", () => {
  const { Pressable, Text: RNText, TextInput, View } = jest.requireActual("react-native");
  const Pass = ({ children }: { children?: React.ReactNode }) => <View>{children}</View>;
  return {
    Screen: Pass,
    Panel: ({ children, onPress }: { children: React.ReactNode; onPress?: () => void }) => (
      <Pressable onPress={onPress} testID="note">
        {children}
      </Pressable>
    ),
    Text: ({ children }: { children: React.ReactNode }) => <RNText>{children}</RNText>,
    Field: ({ onChangeText }: { onChangeText: (value: string) => void }) => <TextInput testID="query" onChangeText={onChangeText} />,
    Seg: ({ onChange }: { onChange: (index: number) => void }) => <View testID="tabs" {...{ onChange }} />,
    ChipFilter: ({ onChange }: { onChange: (index: number) => void }) => <View testID="kinds" {...{ onChange }} />,
    Icon: () => null,
    IconButton: () => null,
  };
});

const CHOOSE = "Choose your area first to see the shops near you";
const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((t) => [t.props.children].flat().join(""));
const open = async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<Search />);
  });
  return tree;
};
const type = (tree: ReactTestRenderer, words: string) => act(async () => tree.root.findAllByProps({ testID: "query" })[0].props.onChangeText(words));
const pick = (tree: ReactTestRenderer, what: "tabs" | "kinds", index: number) => act(async () => tree.root.findAllByProps({ testID: what })[0].props.onChange(index));
const note = (tree: ReactTestRenderer) => tree.root.findAllByProps({ testID: "note" })[0];

describe("search before an area is chosen", () => {
  beforeEach(() => {
    mockHere = null;
    mockPush.mockClear();
  });

  it("says to choose an area for dishes, for shops, for a kind of shop and with nothing typed", async () => {
    const tree = await open();
    expect(texts(tree)).toContain(CHOOSE);
    await type(tree, "idli");
    expect(texts(tree)).toContain(CHOOSE);
    expect(texts(tree).join()).not.toMatch(/match/);
    await pick(tree, "tabs", 1);
    expect(texts(tree)).toContain(CHOOSE);
    await type(tree, "");
    await pick(tree, "kinds", 1);
    expect(texts(tree)).toContain(CHOOSE);
  });

  it("opens the area screen when tapped", async () => {
    const tree = await open();
    await type(tree, "idli");
    await act(async () => note(tree).props.onPress());
    expect(mockPush).toHaveBeenCalledWith(routes.customer.location);
  });
});

describe("search in a chosen area", () => {
  it("shows the shops there, and says so when nothing matches", async () => {
    mockHere = { lat: 16.4999, lng: 80.657, label: "Benz Circle, Vijayawada" };
    const tree = await open();
    expect(texts(tree)).toContain("card s_sai");
    expect(texts(tree)).not.toContain(CHOOSE);
    await type(tree, "zzz");
    expect(texts(tree).join()).toMatch(/No dishes match “zzz”/);
    await pick(tree, "tabs", 1);
    expect(texts(tree)).toContain("No shops match. Try another name.");
  });

  it("offers another area where no shop reaches", async () => {
    mockHere = { lat: 28.6139, lng: 77.209, label: "New Delhi" };
    const tree = await open();
    await type(tree, "idli");
    expect(texts(tree).join()).toMatch(/No shops on VyapaarMate reach New Delhi yet/);
    expect(texts(tree).join()).not.toMatch(/No dishes match/);
  });
});

describe("search where VyapaarMate isn't open yet", () => {
  afterEach(() => {
    mockServed = { ...FIRST_CITIES, everywhere: true };
  });

  it("says we will be here soon, and lists nothing from outside the open cities", async () => {
    mockServed = FIRST_CITIES;
    mockHere = { lat: 16.5, lng: 80.65, label: "Benz Circle, Vijayawada" };
    expect(texts(await open())).toEqual(["soon Benz Circle, Vijayawada"]);
  });

  it("searches as always inside an open city", async () => {
    mockServed = FIRST_CITIES;
    mockHere = { lat: 12.9116, lng: 77.6474, label: "HSR Layout, Bengaluru" };
    const tree = await open();
    await type(tree, "idli");
    expect(texts(tree)).toContain("No shops on VyapaarMate reach HSR Layout, Bengaluru yet. Tap to change area.");
  });
});
