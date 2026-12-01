const path = require("node:path");

module.exports = {
  preset: "jest-expo",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  watchman: false,
  testPathIgnorePatterns: ["/node_modules/", "/.expo/"],
  collectCoverageFrom: ["src/**/*.{ts,tsx}", "!src/app/**"],
  // The shared engine sits outside this project (see metro.config.js).
  roots: ["<rootDir>", path.resolve(__dirname, "../../features")],
  testMatch: ["<rootDir>/src/**/*.test.ts?(x)"],
  // Shared files resolve packages (Babel's runtime, React) from this app, as Metro does.
  moduleDirectories: ["node_modules", path.join(__dirname, "node_modules")],
  moduleNameMapper: {
    "^@shared/(.*)$": "<rootDir>/../../features/$1",
    "^@/(.*)$": "<rootDir>/src/$1",
    "^react$": "<rootDir>/node_modules/react",
  },
};
