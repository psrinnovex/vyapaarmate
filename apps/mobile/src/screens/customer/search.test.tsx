import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import Search from "@/app/(customer)/(tabs)/search";
import { FIRST_AREAS, type Served } from "@shared/areas";

/** Search with no shop to show: before an area is chosen it says to choose one, never that nothing matches. */
let mockHere: { lat: number; lng: number; label: string } | null = null;
let mockServed: Served = { ...FIRST_AREAS, everywhere: true };
const mockWorld = {
  shops: { s_sai: { id: "s_sai", slug: "sri-sai-tiffins", name: "Sri Sai Tiffins", local: "", area: "Benz Circle", city: "Vijayawada", kind: "tiffin", status: "APPROVED", open: true, reach: 10, geo: { lat: 16.4995, lng: 80.6564 } } },
  items: {},
};
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({}) }));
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
  return {
    SoonHere: ({ here }: { here: { label: string } }) => <RNText>{`soon ${here.label}`}</RNText>,
    NoShops: ({ here }: { here: { label: string } | null }) => <RNText>{here ? `none near ${here.label}` : "choose an area"}</RNText>,
  };
});
jest.mock("@/screens/customer/shop-card", () => {
  const { Text: RNText } = jest.requireActual("react-native");
  return { cardStatus: () => null, CardGrid: ({ items }: { items: { id: string }[] }) => items.map((i) => <RNText key={i.id}>{`card ${i.id}`}</RNText>) };
});
jest.mock("@/ui", () => {
  const { Text: RNText, TextInput, View } = jest.requireActual("react-native");
  const Pass = ({ children }: { children?: React.ReactNode }) => <View>{children}</View>;
  return {
    Screen: Pass,
    Panel: Pass,
    Text: ({ children }: { children: React.ReactNode }) => <RNText>{children}</RNText>,
    Field: ({ onChangeText }: { onChangeText: (value: string) => void }) => <TextInput testID="query" onChangeText={onChangeText} />,
    Seg: ({ onChange }: { onChange: (index: number) => void }) => <View testID="tabs" {...{ onChange }} />,
    ChipFilter: ({ onChange }: { onChange: (index: number) => void }) => <View testID="kinds" {...{ onChange }} />,
    Icon: () => null,
    IconButton: () => null,
  };
});

const CHOOSE = "choose an area";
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

describe("search before an area is chosen", () => {
  beforeEach(() => {
    mockHere = null;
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
    expect(texts(tree)).toContain("none near New Delhi");
    expect(texts(tree).join()).not.toMatch(/No dishes match/);
  });
});

describe("search where VyapaarMate isn't open yet", () => {
  afterEach(() => {
    mockServed = { ...FIRST_AREAS, everywhere: true };
  });

  it("says we will be here soon, and lists nothing from outside the open areas", async () => {
    mockServed = FIRST_AREAS;
    mockHere = { lat: 16.5, lng: 80.65, label: "Benz Circle, Vijayawada" };
    expect(texts(await open())).toEqual(["soon Benz Circle, Vijayawada"]);
  });

  it("says so too where a shop of an open area could reach", async () => {
    // Patamata is open; Benz Circle, 2 km away and inside the shop's reach, is not.
    mockServed = { everywhere: false, cities: [{ id: "a", name: "Patamata", city: "Vijayawada", also: null, lat: 16.4995, lng: 80.6564, km: 1, pins: ["520010"] }] };
    mockHere = { lat: 16.5175, lng: 80.6564, label: "Benz Circle, Vijayawada" };
    expect(texts(await open())).toEqual(["soon Benz Circle, Vijayawada"]);
    mockHere = { lat: 16.4999, lng: 80.657, label: "Patamata, Vijayawada" };
    expect(texts(await open())).toContain("card s_sai");
  });

  it("searches as always inside an open area", async () => {
    mockServed = FIRST_AREAS;
    mockHere = { lat: 12.9116, lng: 77.6474, label: "HSR Layout, Bengaluru" };
    const tree = await open();
    await type(tree, "idli");
    expect(texts(tree)).toContain("none near HSR Layout, Bengaluru");
  });
});
