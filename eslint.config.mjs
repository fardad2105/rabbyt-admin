import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    // src/domain and tests are the prototype's business rules, ported verbatim and
    // covered by their own test suite; keep them byte-for-byte comparable.
    ignores: [".next/**", "node_modules/**", "next-env.d.ts", "src/domain/**", "tests/**"],
  },
];

export default config;
