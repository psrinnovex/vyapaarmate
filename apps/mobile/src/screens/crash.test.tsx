import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";
import { guardScreen } from "./crash";

const reported: unknown[] = [];
jest.mock("@/sync/report", () => ({ reportError: (error: unknown) => void reported.push(error) }));
jest.mock("expo-router", () => ({ router: { replace: jest.fn() } }));
jest.mock("@/ui", () => {
  const { Text: RNText, Pressable } = jest.requireActual("react-native");
  return {
    color: { paper: "#fff" },
    Headline: ({ children }: { children: React.ReactNode }) => <RNText>{children}</RNText>,
    Muted: ({ children }: { children: React.ReactNode }) => <RNText>{children}</RNText>,
    Button: ({ children, onPress, testID }: { children: React.ReactNode; onPress: () => void; testID?: string }) => (
      <Pressable onPress={onPress} testID={testID}>
        <RNText>{children}</RNText>
      </Pressable>
    ),
  };
});

let broken = true;
function Counter() {
  if (broken) throw new TypeError("Cannot read property 'map' of undefined");
  return <Text>Counter</Text>;
}

const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((t) => t.props.children);

describe("a screen that fails while drawing", () => {
  beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => undefined));

  it("shows the recovery screen in its place, reports it, and comes back on Try again", async () => {
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(guardScreen({ children: <Counter /> }));
    });
    expect(texts(tree)).toContain("This screen stopped working");
    expect(reported).toHaveLength(1);
    broken = false;
    await act(async () => {
      tree.root.findByProps({ testID: "crash-retry" }).props.onPress();
    });
    expect(texts(tree)).toEqual(["Counter"]);
  });
});
