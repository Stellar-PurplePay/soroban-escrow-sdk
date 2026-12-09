module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: ["**/test/**/*.test.ts"],
  // @stellar/stellar-sdk >= 17 depends on ESM-only packages; let ts-jest transpile them.
  transformIgnorePatterns: ["/node_modules/(?!(uint8array-extras|@exodus|@noble|smol-toml)/)"],
  transform: {
    "^.+\.tsx?$": ["ts-jest", { tsconfig: "tsconfig.json" }],
    "^.+\.js$": ["ts-jest", { tsconfig: { allowJs: true, module: "CommonJS", target: "ES2022" } }],
  },
};
