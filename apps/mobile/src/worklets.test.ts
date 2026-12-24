import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const babel = require("@babel/core") as { transformSync: (code: string, options: object) => { code: string } };

/**
 * The React Compiler lifts a small function that uses nothing around it out of the code it is in and names it
 * _temp. Inside an animation that function is then no longer a worklet, and the app crashes on a phone: not in a
 * browser, not in the type check. The fix is a function of its own in the file, starting with "worklet".
 */
const lifted = (code: string, filename: string) => {
  const caller = { name: "metro", bundler: "metro", platform: "android", supportsReactCompiler: true, isDev: false, engine: "hermes" };
  const out = babel.transformSync(code, { filename, babelrc: false, configFile: false, presets: [require.resolve("babel-preset-expo")], caller }).code;
  return [...out.matchAll(/__closure\s*=\s*\{([^}]*)\}/g)].flatMap(([, used]) => used.match(/\b_temp\d*\b/g) ?? []);
};

const animated = readdirSync(__dirname, { recursive: true, encoding: "utf8" })
  .filter((name) => /\.tsx?$/.test(name) && !name.includes(".test."))
  .map((name) => join(__dirname, name))
  .filter((file) => /\buse(AnimatedStyle|AnimatedProps|DerivedValue|FrameCallback|AnimatedReaction|AnimatedScrollHandler)\(/.test(readFileSync(file, "utf8")));

it("finds the mistake it looks for", () => {
  const code = `import { useAnimatedStyle } from "react-native-reanimated";
    export function Piece({ x }) { return useAnimatedStyle(() => { const half = (at) => at / 2; return { opacity: half(x.value) }; }); }`;
  expect(lifted(code, animated[0])).not.toEqual([]);
});

it.each(animated.map((file) => [file.slice(__dirname.length + 1), file]))("%s keeps its functions on the animation thread", (_, file) => {
  expect(lifted(readFileSync(file, "utf8"), file)).toEqual([]);
});
