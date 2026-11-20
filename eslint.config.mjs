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
  {
    // Audit D1, P6, W6 (2026-11-20): Supabase returns an error, it does not throw. An awaited database call whose
    // result is thrown away hides a failed write (about 90 such writes were found). Wrap the call:
    // must(await ..., "what") stops on an error; soft(await ..., "what") logs it and goes on (for writes that must
    // never stop the work, such as an analytics event). Both are in @app/integrations/db.
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["**/test/**", "supabase/tests/**", "scripts/**", "evals/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "ExpressionStatement > AwaitExpression > CallExpression[callee.property.name=/^(insert|update|upsert|delete|eq|neq|in|is|not|gt|gte|lt|lte|match|or|filter|select|single|maybeSingle|rpc)$/]",
          message: 'The result of this database call is thrown away, so a failed write would pass silently. Use must(await ..., "what") or soft(await ..., "what") from @app/integrations/db.',
        },
        {
          // W6: a read that keeps `data` (or `count`) and not `error` takes a database error as "no data".
          selector:
            "VariableDeclarator[id.type='ObjectPattern']:not(:has(Property[key.name='error'])) > AwaitExpression > CallExpression[callee.property.name=/^(insert|update|upsert|delete|eq|neq|in|is|not|gt|gte|lt|lte|match|or|filter|select|single|maybeSingle|rpc|order|limit|range)$/]",
          message: 'This database call keeps the data and drops the error, so a failed read looks like "no data". Use must(await ..., "what"), or found(await ..., "what") for a .single() read where no row is a normal answer, or read `error` and check it.',
        },
      ],
    },
  },
);
