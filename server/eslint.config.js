// Keep one development toolchain for the two npm projects.
const client = require("node:module").createRequire(require.resolve("../client/package.json"));
const js = client("@eslint/js");
const globals = client("globals");

module.exports = [
  js.configs.recommended,
  { languageOptions: { sourceType: "commonjs", globals: globals.node } },
];
