// ESLint flat config. Architecture invariants from CLAUDE.md are enforced here where a lint rule can do it.
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

const vendorSdks = ["@anthropic-ai/sdk", "stripe", "resend", "apify-client", "@trigger.dev/sdk"];

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/dist/**",
      "**/.trigger/**",
      "packages/schemas/src/db.generated.ts",
      "apps/web/next-env.d.ts",
      "supabase/.temp/**",
      // Agent worktrees are full copies of the repo: linting them breaks tsconfig root detection.
      ".claude/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    // Vendor SDKs only inside their adapter (CLAUDE.md: every vendor call goes through packages/integrations).
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["packages/integrations/**", "trigger/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: vendorSdks.map((name) => ({
            name,
            message: "Vendor SDKs are used only inside packages/integrations (and trigger/ for the Trigger.dev SDK).",
          })),
        },
      ],
    },
  },
  {
    // LLM calls only from packages/agents through packages/integrations/claude.
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["packages/agents/**", "packages/integrations/**", "evals/**", "trigger/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            ...vendorSdks.map((name) => ({ name, message: "Vendor SDKs only inside packages/integrations." })),
          ],
          patterns: [
            {
              group: ["@app/integrations/claude", "@app/integrations/claude/*"],
              message: "Only packages/agents may call the Claude adapter.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["**/test/**/*.ts", "**/tests/**/*.ts", "**/*.test.ts"],
    // Tests may use vendor SDK helpers directly (e.g. Stripe signature generation); production code may not.
    rules: { "@typescript-eslint/no-explicit-any": "off", "no-restricted-imports": "off" },
  },
);
