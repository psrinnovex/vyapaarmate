// Metro for the phone apps. The shared sync engine lives outside this project (../../features), so:
// - Metro watches that folder and "@shared/*" points into it;
// - every package (React above all) resolves only from this project's node_modules, never the
//   website's, so there is exactly one React;
// - features/sync/react.tsx gets the app's client in place of the website's runtime.ts.
const { createHash } = require("node:crypto");
const os = require("node:os");
const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { FileStore } = require("metro-cache");

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, "../..");
const shared = path.join(repoRoot, "features");
const appModules = path.join(projectRoot, "node_modules");
const sharedReact = path.join(shared, "sync", "react.tsx");
const runtimeShim = path.join(projectRoot, "src", "sync", "shared-runtime.ts");

const config = getDefaultConfig(projectRoot);

// Each app variant gets its own transform cache: the app's config (name, variant) is inlined into
// the bundle, so a cache shared by both would serve one app's config to the other.
const variant = process.env.APP_VARIANT === "business" ? "business" : "customer";
config.cacheStores = [new FileStore({ root: path.join(os.tmpdir(), `metro-cache-vyapaarmate-${variant}`) })];

// EXPO_PUBLIC_* values are inlined too: a store build must not reuse code that holds a local
// build's server address.
const inlined = Object.entries(process.env).filter(([name]) => name.startsWith("EXPO_PUBLIC_")).sort(([a], [b]) => (a < b ? -1 : 1));
config.cacheVersion = createHash("sha256").update(JSON.stringify([config.cacheVersion, inlined])).digest("hex");

config.watchFolders = [...new Set([...(config.watchFolders ?? []), shared])];
config.resolver.nodeModulesPaths = [appModules];
config.resolver.disableHierarchicalLookup = true;

const isPackage = (name) => !name.startsWith(".") && !path.isAbsolute(name);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // The website's runtime (localStorage, window, cookies) never ships in the apps.
  if (moduleName === "./runtime" && context.originModulePath === sharedReact) {
    return { type: "sourceFile", filePath: runtimeShim };
  }
  if (moduleName.startsWith("@shared/")) {
    return context.resolveRequest(context, path.join(shared, moduleName.slice("@shared/".length)), platform);
  }
  // Packages inside node_modules may carry their own nested versions (prop-types' react-is,
  // react-native-web's memoize-one): let those look in their own folders first.
  if (isPackage(moduleName) && context.originModulePath.startsWith(appModules + path.sep)) {
    return context.resolveRequest({ ...context, disableHierarchicalLookup: false }, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
