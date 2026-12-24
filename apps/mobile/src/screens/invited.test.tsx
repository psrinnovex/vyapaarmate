import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Text, TextInput } from "react-native";
import { FIRST_CITIES } from "@shared/cities";
import { NOT_INVITED } from "@shared/launch";

/** Before launch nobody makes an account or registers a shop unless the team invited them, whichever way they came. */
const mockServed = FIRST_CITIES;
let mockOpen = false;
let mockInvited = "";
let mockPath = "/";
const mockAsk = jest.fn();
const mockPush = jest.fn();
const mockSendCode = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (to: unknown) => mockPush(to), canGoBack: () => false }, useLocalSearchParams: () => ({}), usePathname: () => mockPath }));
jest.mock("@/sync", () => ({
  API_URL: "https://example.test",
  SYNC_MODE: "remote",
  VARIANT: "customer",
  askInvited: (who: string) => mockAsk(who),
  codesByEmail: () => false,
  signOut: jest.fn(),
  useAccount: () => ({ account: null }),
  useClosed: () => !mockOpen,
  useCodeRoutes: () => ({ phone: true, email: true }),
  useEntry: () => (mockOpen ? "open" : "shut"),
  useInvited: () => mockInvited,
  useNow: () => 0,
  usePlatform: () => ({ launch: { open: mockOpen, day: null }, served: mockServed, paused: { orders: false, signups: false } }),
}));
jest.mock("@/screens/customer/sign-in-flow", () => ({ checkoutAfterSignIn: () => false, sendCustomerCode: (...args: unknown[]) => mockSendCode(...args) }));
jest.mock("@/screens/splash", () => ({ Splash: () => null }));
jest.mock("@/ui", () => {
  const { Pressable: P, Text: T, TextInput: I, View } = jest.requireActual("react-native");
  const Words = ({ children }: { children: React.ReactNode }) => <T>{children}</T>;
  const Press = ({ children, onPress, testID }: { children: React.ReactNode; onPress?: () => void; testID?: string }) => (
    <P onPress={onPress} testID={testID}>
      <T>{children}</T>
    </P>
  );
  return {
    Screen: ({ children, dock }: { children: React.ReactNode; dock?: React.ReactNode }) => (
      <View>
        {children}
        {dock}
      </View>
    ),
    Panel: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    Text: Words,
    Headline: Words,
    Button: Press,
    Act: Press,
    Field: ({ onChangeText, testID, value }: { onChangeText: (text: string) => void; testID?: string; value: string }) => <I testID={testID} value={value} onChangeText={onChangeText} />,
    FieldPrefix: Words,
    Clay: () => null,
    Rule: () => null,
    haptic: { error: jest.fn(), warning: jest.fn(), success: jest.fn(), select: jest.fn() },
    toast: jest.fn(),
  };
});

const SignIn = require("@/app/(customer)/sign-in/index").default as () => React.ReactElement;
const { InviteCheck } = require("@/screens/invited") as { InviteCheck: () => React.ReactElement };
const { LaunchGate } = require("@/screens/opening") as { LaunchGate: (props: { children: React.ReactNode }) => React.ReactElement };

const words = (tree: ReactTestRenderer) =>
  tree.root
    .findAllByType(Text)
    .map((t) => [t.props.children].flat(9).filter((c) => typeof c === "string").join(""))
    .join("\n");
const show = async (what: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(what);
  });
  return tree;
};
const type = (tree: ReactTestRenderer, id: string, text: string) => act(async () => tree.root.findAllByType(TextInput).find((i) => i.props.testID === id)!.props.onChangeText(text));
const press = (tree: ReactTestRenderer, id: string) => act(async () => tree.root.findAllByProps({ testID: id })[0].props.onPress());

beforeEach(() => {
  mockOpen = false;
  mockInvited = "";
  mockPath = "/";
  mockAsk.mockReset().mockResolvedValue(false);
  mockSendCode.mockReset().mockResolvedValue({});
  mockPush.mockReset();
});

describe("customer sign-in before launch", () => {
  it("offers pre-registration, never an account", async () => {
    const seen = words(await show(<SignIn />));
    expect(seen).not.toMatch(/Create an account/);
    expect(seen).toMatch(/Not invited yet\?/);
  });

  it("sends no code to someone who isn't on the list, and says why", async () => {
    const tree = await show(<SignIn />);
    await type(tree, "phone", "9812399999");
    await press(tree, "send-code");
    expect(mockSendCode).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(words(tree)).toContain(NOT_INVITED);
  });

  it("sends the code to someone who is", async () => {
    mockAsk.mockResolvedValue(true);
    const tree = await show(<SignIn />);
    await type(tree, "phone", "9812300000");
    await press(tree, "send-code");
    expect(mockSendCode).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it("offers an account to everyone after launch, without asking the list", async () => {
    mockOpen = true;
    const tree = await show(<SignIn />);
    expect(words(tree)).toMatch(/Create an account/);
    await type(tree, "phone", "9812399999");
    await press(tree, "send-code");
    expect(mockAsk).not.toHaveBeenCalled();
    expect(mockSendCode).toHaveBeenCalledTimes(1);
  });
});

describe("the opening screen", () => {
  const app = <LaunchGate>{null}</LaunchGate>;
  it("covers the account form before launch, and leaves the sign-in screen open", async () => {
    mockPath = "/sign-up";
    expect(words(await show(app))).toMatch(/Opening soon/);
    mockPath = "/sign-in";
    expect(words(await show(app))).not.toMatch(/Opening soon/);
  });
  it("names only the open cities", async () => {
    const seen = words(await show(app));
    expect(seen).toMatch(/getting ready in Bengaluru\./);
    expect(seen).not.toMatch(/Andhra/);
  });
});

describe("the invitation check", () => {
  it("refuses a number that isn't on the list, and a word that is no number", async () => {
    const tree = await show(<InviteCheck />);
    await type(tree, "invited-who", "hello");
    await press(tree, "invited-continue");
    expect(mockAsk).not.toHaveBeenCalled();
    await type(tree, "invited-who", "9812399999");
    await press(tree, "invited-continue");
    expect(mockAsk).toHaveBeenCalledWith("9812399999");
    expect(words(tree)).toContain(NOT_INVITED);
  });
});
