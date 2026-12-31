import { writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { describe, expect, it } from "vitest";
import tseslint from "typescript-eslint";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Linter } from "eslint";

import {
  perfectionistConfig,
  frontendLayerRules,
  complexityConfig,
  composeRules,
  drizzleRules,
  serverRules,
  reactRules,
  redisRules,
  coreRules,
  webRules,
} from "./index";

function lintCode(args: { rules: Record<string, unknown>; filename?: string; code: string }) {
  const linter = new Linter({ configType: "flat" });

  return linter.verify(
    args.code,
    [
      {
        files: ["**/*.{ts,tsx}"],
        rules: args.rules as Linter.RulesRecord,
        plugins: { "@typescript-eslint": tseslint.plugin as never },
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
      },
    ],
    args.filename ?? "src/test.ts",
  );
}

describe("serverRules", () => {
  it("generates 8 flat config blocks covering 3 layers, cross-reads, domain index, nested _private guard, and max-exported-functions", () => {
    const configs = serverRules({ dbPackage: "@acme/db" }).configs();
    expect(configs).toHaveLength(8);

    const fileGlobs = configs.flatMap((c) => c.files);
    expect(fileGlobs).toEqual([
      "src/routers/**/*.ts",
      "src/use-cases/**/*.ts",
      "src/domains/**/*.ts",
      "src/domains/*/index.ts",
      "src/domains/*/*/**/_private/**/*.ts",
      "src/cross-reads/**/*.ts",
      "src/use-cases/**/*.ts",
      "src/domains/**/*.ts",
      "src/cross-reads/**/*.ts",
    ]);

    const useCaseRules = configs[1].rules["@typescript-eslint/no-restricted-imports"] as [
      string,
      { paths?: { allowTypeImports?: boolean; name: string }[] },
    ];
    expect(useCaseRules[1].paths?.[0]).toMatchObject({ name: "@acme/db", allowTypeImports: true });
  });

  it("merges extraPresets without dropping layer restrictions", () => {
    const extra = { syntax: [{ message: "No debugger.", selector: "DebuggerStatement" }] };
    const configs = serverRules().configs([extra]);
    const useCaseSyntax = configs[1].rules["no-restricted-syntax"] as { message: string }[];
    expect(useCaseSyntax.some((s) => typeof s === "object" && s.message === "No debugger.")).toBe(true);
    expect(configs[1].rules["@typescript-eslint/no-restricted-imports"]).toBeDefined();
  });

  it("enforces 3-layer backend boundaries against real code", () => {
    const server = serverRules({ dbPackage: "@acme/db" });

    // Entry importing domains directly -> error
    const entryViolation = lintCode({
      rules: composeRules(server.entryLayer),
      code: `import { createOrder } from "../domains/orders";`,
    });
    expect(entryViolation).toHaveLength(1);

    // Use-case importing domain internals -> error
    const useCaseViolation = lintCode({
      rules: composeRules(server.useCases),
      code: `import { calc } from "../domains/orders/_private/calc";`,
    });
    expect(useCaseViolation).toHaveLength(1);

    // Use-case importing @acme/db/client -> error
    const useCaseDbClientViolation = lintCode({
      rules: composeRules(server.useCases),
      code: `import { db } from "@acme/db/client";`,
    });
    expect(useCaseDbClientViolation).toHaveLength(1);

    // Use-case importing domain front door + type-only DB -> valid
    const useCaseValid = lintCode({
      rules: composeRules(server.useCases),
      code: `import type { Db } from "@acme/db";\nimport { createOrder } from "../domains/orders";`,
    });
    expect(useCaseValid).toHaveLength(0);

    // Domain importing another domain -> error
    const domainViolation = lintCode({
      rules: composeRules(server.domains),
      code: `import { charge } from "../domains/billing";`,
    });
    expect(domainViolation).toHaveLength(1);

    // Domain index re-exporting _private -> error
    const domainIndexViolation = lintCode({
      code: `export { calc } from "./_private/calc";`,
      rules: composeRules(server.domains, server.domainIndex),
    });
    expect(domainIndexViolation).toHaveLength(1);

    // Entry importing cross-reads directly -> error
    const entryCrossReadsViolation = lintCode({
      rules: composeRules(server.entryLayer),
      code: `import { searchOrders } from "../cross-reads/orders/search-orders";`,
    });
    expect(entryCrossReadsViolation).toHaveLength(1);

    // Domain importing cross-reads -> error
    const domainCrossReadsViolation = lintCode({
      rules: composeRules(server.domains),
      code: `import { searchOrders } from "../cross-reads/orders/search-orders";`,
    });
    expect(domainCrossReadsViolation).toHaveLength(1);

    // Use-case importing cross-reads -> valid
    const useCaseCrossReadsValid = lintCode({
      rules: composeRules(server.useCases),
      code: `import { searchOrders } from "../cross-reads/orders/search-orders";`,
    });
    expect(useCaseCrossReadsValid).toHaveLength(0);

    // Cross-reads reading multiple schemas + non-DB Map.delete/hash.update -> valid
    const crossReadsValid = lintCode({
      rules: composeRules(server.crossReads),
      code: [
        `import { eq, tables } from "@acme/db";`,
        `export async function searchOrders(db: any) {`,
        `  const seen = new Set<number>();`,
        `  seen.delete(1);`,
        `  return db.select().from(tables.orders.order).innerJoin(tables.users.user, eq(tables.orders.order.userId, tables.users.user.id));`,
        `}`,
      ].join("\n"),
    });
    expect(crossReadsValid).toHaveLength(0);

    // Cross-reads mutating via .insert/.update/.delete -> error
    const crossReadsMutationViolation = lintCode({
      rules: composeRules(server.crossReads),
      code: [
        `export async function bad(db: any, tx: any, ctx: any) {`,
        `  await db.insert(tables.orders.order).values({});`,
        `  await tx.update(tables.orders.order).set({});`,
        `  await ctx.db.delete(tables.orders.order);`,
        `}`,
      ].join("\n"),
    });
    expect(crossReadsMutationViolation).toHaveLength(3);

    // Cross-reads importing domains, use-cases, or routers -> error
    const crossReadsImportViolation = lintCode({
      rules: composeRules(server.crossReads),
      code: [
        `import { findOrder } from "../domains/orders";`,
        `import { listOrders } from "../use-cases/orders";`,
        `import { ordersRouter } from "../routers/orders";`,
      ].join("\n"),
    });
    expect(crossReadsImportViolation).toHaveLength(3);
  });

  it("merges per-layer presets in configs({ shared, ... }) without clobbering layer boundaries", () => {
    const server = serverRules({ dbPackage: "@acme/db" });
    const sharedPreset = { syntax: [{ message: "No debugger.", selector: "DebuggerStatement" }] };
    const domainsPreset = {
      syntax: [{ message: "No console.log in domains.", selector: "CallExpression[callee.object.name='console']" }],
    };
    const domainIndexPreset = {
      syntax: [{ selector: "ExportDefaultDeclaration", message: "No default export in index." }],
    };

    const linter = new Linter({ configType: "flat" });
    const config = [
      {
        files: ["**/*.ts"],
        languageOptions: { parser: tseslint.parser },
        plugins: { "@typescript-eslint": tseslint.plugin as never },
      },
      ...server.configs({
        shared: [sharedPreset],
        domains: [domainsPreset],
        domainIndex: [domainIndexPreset],
      }),
    ] as Linter.Config[];

    // Domain file enforces domain isolation + shared + domains extra
    const domainMsgs = linter.verify(
      `import { charge } from "../domains/billing";\ndebugger;\nconsole.log("x");`,
      config,
      "src/domains/orders/create.ts",
    );
    expect(domainMsgs).toHaveLength(3);

    // Domain index enforces domain isolation + domainIndex + shared + domains extra + domainIndex extra
    const indexMsgs = linter.verify(
      `export { calc } from "./_private/calc";\nconsole.log("x");\nexport default 1;`,
      config,
      "src/domains/orders/index.ts",
    );
    expect(indexMsgs).toHaveLength(3);

    // Use-case file gets shared but NOT domains extra
    const useCaseMsgs = linter.verify(`console.log("x");\ndebugger;`, config, "src/use-cases/orders/create.ts");
    expect(useCaseMsgs).toHaveLength(1);
    expect(useCaseMsgs[0]?.message).toBe("No debugger.");

    // Root domain _private/ is allowed, while nested _private/ inside a domain subfolder fails
    expect(linter.verify(`export const x = 1;`, config, "src/domains/orders/_private/calc.ts")).toHaveLength(0);
    const nestedPrivateMsgs = linter.verify(
      `export const x = 1;`,
      config,
      "src/domains/orders/refunds/_private/calc.ts",
    );
    expect(nestedPrivateMsgs).toHaveLength(1);
    expect(nestedPrivateMsgs[0]?.message).toContain("Keep `_private/` only at the domain root");
  });

  it("strips workspace prefixes before src/ in monorepo configs while keeping workspace file globs", () => {
    const server = serverRules({
      domainsDir: "packages/api/src/domains",
      entryDirs: ["packages/api/src/routers"],
      useCasesDir: "packages/api/src/use-cases",
      crossReadsDir: "packages/api/src/cross-reads",
    });

    expect(server.configs().flatMap((c) => c.files)).toEqual([
      "packages/api/src/routers/**/*.ts",
      "packages/api/src/use-cases/**/*.ts",
      "packages/api/src/domains/**/*.ts",
      "packages/api/src/domains/*/index.ts",
      "packages/api/src/domains/*/*/**/_private/**/*.ts",
      "packages/api/src/cross-reads/**/*.ts",
      "packages/api/src/use-cases/**/*.ts",
      "packages/api/src/domains/**/*.ts",
      "packages/api/src/cross-reads/**/*.ts",
    ]);

    expect(
      lintCode({
        rules: composeRules(server.entryLayer),
        filename: "packages/api/src/routers/orders.ts",
        code: `import { a } from "../domains/orders";\nimport { b } from "@/domains/orders";`,
      }),
    ).toHaveLength(2);

    expect(
      lintCode({
        rules: composeRules(server.useCases),
        filename: "packages/api/src/use-cases/orders/create.ts",
        code: `import { calc } from "@/domains/orders/_private/calc";`,
      }),
    ).toHaveLength(1);
  });

  it("enforces bonsai/max-exported-functions in use-cases (max 1) and domains (max 2) and composes with complexityConfig", () => {
    const server = serverRules({ dbPackage: "@acme/db" });
    const linter = new Linter({ configType: "flat" });
    const config = [
      {
        files: ["**/*.ts"],
        languageOptions: { parser: tseslint.parser },
        plugins: { "@typescript-eslint": tseslint.plugin as never },
      },
      ...server.configs(),
      ...complexityConfig({ directoryFiles: false }),
    ] as Linter.Config[];

    // Use-case with 1 exported function + private helpers + exported types/consts -> passes
    const validUseCase = [
      `export type CreateOrderInput = { itemId: string };`,
      `export interface CreateOrderResult { ok: boolean }`,
      `export const ORDER_LIMIT = 10;`,
      `export async function createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {`,
      `  return helper(input);`,
      `}`,
      `function helper(_input: CreateOrderInput) { return { ok: true }; }`,
    ].join("\n");
    expect(linter.verify(validUseCase, config, "src/use-cases/orders/create-order.ts")).toHaveLength(0);

    // Overloaded exported function counts as 1 -> passes in use-cases/
    const overloadedFn = [
      `export function parseOrder(raw: string): string;`,
      `export function parseOrder(raw: number): number;`,
      `export function parseOrder(raw: string | number) { return raw; }`,
    ].join("\n");
    expect(linter.verify(overloadedFn, config, "src/use-cases/orders/parse-order.ts")).toHaveLength(0);

    // Use-case with 2 exported functions -> error
    const twoFnUseCase = [
      `export function listOrders() { return []; }`,
      `export const listOrderItems = async () => [];`,
    ].join("\n");
    const useCaseMsgs = linter.verify(twoFnUseCase, config, "src/use-cases/orders/list-order-items.ts");
    expect(useCaseMsgs).toHaveLength(1);
    expect(useCaseMsgs[0]?.ruleId).toBe("bonsai/max-exported-functions");
    expect(useCaseMsgs[0]?.severity).toBe(2);
    expect(useCaseMsgs[0]?.message).toContain("2 functions");
    expect(useCaseMsgs[0]?.message).toContain("max 1");
    expect(useCaseMsgs[0]?.message).toContain("kebab-case/");
    expect(useCaseMsgs[0]?.message).toContain("bonsai/max-directory-files");

    // Local functions re-exported via `export { a, b }` also count -> error in use-cases/
    const namedExportBundle = [
      `function a() { return 1; }`,
      `const b = () => 2;`,
      `export { a, b };`,
    ].join("\n");
    expect(linter.verify(namedExportBundle, config, "src/use-cases/orders/bundle.ts")).toHaveLength(1);

    // Type-only named exports do not count
    const typeOnlyExport = [
      `function helper() { return 1; }`,
      `type Helper = typeof helper;`,
      `export function createOrder() { return helper(); }`,
      `export type { Helper };`,
    ].join("\n");
    expect(linter.verify(typeOnlyExport, config, "src/use-cases/orders/create-order.ts")).toHaveLength(0);

    // Domain with 2 sequential exported functions -> passes
    const validDomainPair = [
      `export async function findOrderDetail(id: string) { return { id }; }`,
      `export const formatOrderDetail = ((row: { id: string }) => row) satisfies (r: { id: string }) => { id: string };`,
    ].join("\n");
    expect(linter.verify(validDomainPair, config, "src/domains/orders/find-order-detail.ts")).toHaveLength(0);

    // Domain with 3+ exported functions -> error
    const bundledDomain = [
      `export function cancelOrder() { return 1; }`,
      `export const archiveOrder = () => 2;`,
      `export const toggleOrderFeatured = function () { return 3; };`,
    ].join("\n");
    const domainMsgs = linter.verify(bundledDomain, config, "src/domains/orders/manage-order.ts");
    expect(domainMsgs).toHaveLength(1);
    expect(domainMsgs[0]?.ruleId).toBe("bonsai/max-exported-functions");
    expect(domainMsgs[0]?.severity).toBe(2);
    expect(domainMsgs[0]?.message).toContain("3 functions");
    expect(domainMsgs[0]?.message).toContain("max 2");

    // Excluded files (index.ts, nested index.ts, _private/**, *.test.ts) are exempt
    expect(linter.verify(bundledDomain, config, "src/use-cases/orders/index.ts")).toHaveLength(0);
    expect(linter.verify(bundledDomain, config, "src/use-cases/orders/_private/helpers.ts")).toHaveLength(0);
    expect(linter.verify(bundledDomain, config, "src/use-cases/orders/create-order.test.ts")).toHaveLength(0);
    expect(linter.verify(bundledDomain, config, "src/domains/orders/index.ts")).toHaveLength(0);
    expect(linter.verify(bundledDomain, config, "src/domains/orders/refunds/index.ts")).toHaveLength(0);
    expect(linter.verify(bundledDomain, config, "src/domains/orders/_private/helpers.ts")).toHaveLength(0);
    expect(linter.verify(bundledDomain, config, "src/domains/orders/manage-order.test.ts")).toHaveLength(0);

    // Combining server.configs() + complexityConfig() with directoryFiles enabled does not collide on plugin "bonsai"
    const combinedConfig = [
      {
        files: ["**/*.ts"],
        languageOptions: { parser: tseslint.parser },
        plugins: { "@typescript-eslint": tseslint.plugin as never },
      },
      ...server.configs(),
      ...complexityConfig(),
    ] as Linter.Config[];
    const combinedMsgs = linter.verify(bundledDomain, combinedConfig, "src/domains/orders/manage-order.ts");
    expect(combinedMsgs.map((m) => m.ruleId)).toEqual(["bonsai/max-exported-functions"]);
  });
});

describe("frontendLayerRules", () => {
  it("generates 6 flat config blocks for layer1, features, feature index, nested _private guards, and layer3", () => {
    const configs = frontendLayerRules().configs();
    expect(configs).toHaveLength(6);

    expect(configs[0].files).toEqual(["src/screens/**/*.{ts,tsx}", "src/app/**/*.{ts,tsx}"]);
    expect(configs[1].files).toEqual(["src/features/**/*.{ts,tsx}"]);
    expect(configs[2].files).toEqual(["src/features/*/index.ts"]);
    expect(configs[3].files).toEqual(["src/features/*/*/**/_private/**/*.{ts,tsx}"]);
    expect(configs[4].files).toEqual([
      "src/components/**/*.{ts,tsx}",
      "src/lib/**/*.{ts,tsx}",
      "src/providers/**/*.{ts,tsx}",
      "src/client/**/*.{ts,tsx}",
    ]);
    expect(configs[5].files).toEqual([
      "src/components/*/**/_private/**/*.{ts,tsx}",
      "src/client/components/*/**/_private/**/*.{ts,tsx}",
    ]);
  });

  it("enforces feature isolation and blocks relative app/ imports against real code", () => {
    const layers = frontendLayerRules();

    // Feature importing another feature -> error
    const crossFeature = lintCode({
      rules: composeRules(layers.features),
      code: `import { UserAvatar } from "@/features/users";`,
    });
    expect(crossFeature).toHaveLength(1);

    // Feature importing relative app/ -> error
    const relativeApp = lintCode({
      rules: composeRules(layers.features),
      code: `import { Route } from "../../app/orders";`,
    });
    expect(relativeApp).toHaveLength(1);

    // Layer 3 importing features -> error
    const layer3Violation = lintCode({
      rules: composeRules(layers.layer3),
      code: `import { OrderCard } from "@/features/orders";`,
    });
    expect(layer3Violation).toHaveLength(1);

    // Layer 1 importing feature front door -> valid
    const layer1Valid = lintCode({
      rules: composeRules(layers.layer1),
      code: `import { OrderList } from "@/features/orders";`,
    });
    expect(layer1Valid).toHaveLength(0);
  });

  it("merges per-layer presets in configs({ shared, features, ... }) without clobbering 3-layer boundaries", () => {
    const layers = frontendLayerRules();
    const web = webRules();
    const core = coreRules();

    const linter = new Linter({ configType: "flat" });
    const config = [
      {
        files: ["**/*.{ts,tsx}"],
        plugins: { "@typescript-eslint": tseslint.plugin as never },
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
      },
      ...layers.configs({
        shared: [core, web],
        features: [web.features, web.rawControls],
      }),
    ] as Linter.Config[];

    // Feature file still enforces cross-feature isolation, web restricted imports, web.features, and web.rawControls
    const featureMsgs = linter.verify(
      [
        `import { UserAvatar } from "@/features/users";`,
        `import { twMerge } from "tailwind-merge";`,
        `export function OrdersPage() { return <input />; }`,
      ].join("\n"),
      config,
      "src/features/orders/OrdersPage.tsx",
    );
    expect(featureMsgs).toHaveLength(4);

    // Feature index still enforces _private restriction + inherited features extras
    const indexMsgs = linter.verify(
      `export { Helper } from "./_private/helper";\nexport function OrdersPage() { return null; }`,
      config,
      "src/features/orders/index.ts",
    );
    expect(indexMsgs).toHaveLength(2);

    // Layer 1 allows *Page exports (features-only preset does not leak to layer1) while enforcing front-door imports
    const layer1Msgs = linter.verify(
      `import { OrderCard } from "@/features/orders/_private/Card";\nexport function OrdersPage() { return <input />; }`,
      config,
      "src/app/orders/index.tsx",
    );
    expect(layer1Msgs).toHaveLength(1);

    // Feature root _private/ is allowed, while nested _private/ inside a component folder fails
    expect(linter.verify(`export const x = 1;`, config, "src/features/orders/_private/Status.tsx")).toHaveLength(0);
    const nestedPrivateMsgs = linter.verify(
      `export const x = 1;`,
      config,
      "src/features/orders/OrderForm/_private/Field.tsx",
    );
    expect(nestedPrivateMsgs).toHaveLength(1);
    expect(nestedPrivateMsgs[0]?.message).toContain("Keep `_private/` only at the feature root");

    // Components root _private/ and flat component files are allowed, while nested _private/ inside a component folder fails
    expect(linter.verify(`export const x = 1;`, config, "src/components/_private/helpers.ts")).toHaveLength(0);
    expect(linter.verify(`export const x = 1;`, config, "src/components/Buttons/Icon.tsx")).toHaveLength(0);
    const compNestedMsgs = linter.verify(
      `import { OrderCard } from "@/features/orders";\nexport const x = 1;`,
      config,
      "src/components/Buttons/_private/Icon.tsx",
    );
    expect(compNestedMsgs).toHaveLength(2);
    expect(compNestedMsgs.some((m) => m.message.includes("never inside a component folder"))).toBe(true);
    expect(compNestedMsgs.some((m) => m.message.includes("Shared base"))).toBe(true);

    const clientCompNestedMsgs = linter.verify(
      `export const x = 1;`,
      config,
      "src/client/components/Inputs/Field/_private/helper.ts",
    );
    expect(clientCompNestedMsgs).toHaveLength(1);
    expect(clientCompNestedMsgs[0]?.message).toContain("never inside a component folder");
  });

  it("blocks relative deep-imports into PascalCase component folders while allowing front doors and kebab-case groups", () => {
    const layers = frontendLayerRules();
    const rules = composeRules(layers.features);

    // Blocked: reaching past a PascalCase/ component folder's index.ts
    for (const code of [
      `import { OrderRow } from "../OrderList/OrderRow";`,
      `import { OrderRow } from "./OrderList/OrderRow";`,
      `import { CompletedFace } from "./_private/OrderSheet/CompletedFace";`,
      `import { SubItem } from "./items/ItemCard/SubItem";`,
      `import { PriceBreakdown } from "../../OrderSheet/SaveOrderFace/PriceBreakdown";`,
      `export { OrderRow } from "./OrderList/OrderRow";`,
    ]) {
      const msgs = lintCode({ code, rules, filename: "src/features/orders/OrderForm/OrderForm.tsx" });
      expect(msgs, code).toHaveLength(1);
      expect(msgs[0]?.message).toContain("Import a `PascalCase/` component folder through its `index.ts` front door");
    }

    // Allowed: front-door imports, flat sibling files, and barrel-free kebab-case/ grouping folders
    for (const code of [
      `import { OrderList } from "../OrderList";`,
      `import { OrderList } from "./OrderList";`,
      `import { OrderRow } from "./OrderRow";`,
      `import { OrderRow } from "../OrderRow";`,
      `import { OrderSheet } from "./_private/OrderSheet";`,
      `import { FilterOptions } from "./_private/filters/FilterOptions";`,
      `import { ItemRow } from "./items/ItemRow";`,
      `import { ItemRow } from "../items/ItemRow";`,
      `import { useUndo } from "../use-undo";`,
      `import { OrderCard } from "../../_private/OrderCard";`,
    ]) {
      expect(lintCode({ code, rules, filename: "src/features/orders/OrderForm/OrderForm.tsx" }), code).toHaveLength(0);
    }
  });

  it("strips workspace prefixes before src/ in monorepo configs while keeping workspace file globs", () => {
    const layers = frontendLayerRules({
      layer1Dirs: ["apps/web/src/app"],
      featuresDir: "apps/web/src/features",
      layer3Dirs: ["apps/web/src/components"],
    });

    expect(layers.configs()[0].files).toEqual(["apps/web/src/app/**/*.{ts,tsx}"]);
    expect(layers.configs()[1].files).toEqual(["apps/web/src/features/**/*.{ts,tsx}"]);

    expect(
      lintCode({
        rules: composeRules(layers.layer1),
        filename: "apps/web/src/app/orders/index.tsx",
        code: `import { A } from "@/features/orders/_private/Status";\nimport { B } from "../../features/orders/Cover";`,
      }),
    ).toHaveLength(2);

    expect(
      lintCode({
        rules: composeRules(layers.features),
        code: `import { User } from "@/features/users";`,
        filename: "apps/web/src/features/orders/Card.tsx",
      }),
    ).toHaveLength(1);
  });
});

describe("drizzleRules", () => {
  it("composes default drizzle-orm boundary with opt-in ilike preset", () => {
    const drizzle = drizzleRules({ dbPackage: "@acme/db" });
    const rules = composeRules(drizzle, drizzle.ilike);

    expect(lintCode({ rules, code: `import { eq } from "drizzle-orm";` })).toHaveLength(1);
    expect(lintCode({ rules, code: `import { ilike } from "@acme/db";` })).toHaveLength(1);
    expect(lintCode({ rules, code: `import { eq, unaccentIlike } from "@acme/db";` })).toHaveLength(0);
  });
});

describe("redisRules & reactRules behavior", () => {
  it("blocks both redis.keys() and ctx.redis.keys() while allowing redis.scan()", () => {
    const rules = composeRules(redisRules());

    expect(lintCode({ rules, code: `redis.keys("orders:*");` })).toHaveLength(1);
    expect(lintCode({ rules, code: `ctx.redis.keys("orders:*");` })).toHaveLength(1);
    expect(lintCode({ rules, code: `ctx.redis.scan(0, { count: 200 });` })).toHaveLength(0);
  });

  it("blocks 0-arg form.watch() while allowing useWatch()", () => {
    const rules = composeRules(reactRules());

    expect(lintCode({ rules, code: `const all = form.watch();` })).toHaveLength(1);
    expect(lintCode({ rules, code: `const name = useWatch({ control, name: "title" });` })).toHaveLength(0);
  });
});

describe("webRules", () => {
  it("restricts stock tailwind-merge/tailwind-variants and exempts local wrapper", () => {
    const web = webRules();
    expect(web.restrictedImportPaths.some((p) => p.name === "tailwind-merge")).toBe(true);
    expect(web.restrictedImportPaths.some((p) => p.name === "@tanstack/react-query")).toBe(false);
    const exceptionFiles = web.exceptions().flatMap((e) => e.files);
    expect(exceptionFiles).toEqual(["src/lib/tailwind.ts"]);

    const linter = new Linter({ configType: "flat" });
    const config = [
      {
        files: ["**/*.{ts,tsx}"],
        languageOptions: { parser: tseslint.parser },
        rules: composeRules(web) as Linter.RulesRecord,
        plugins: { "@typescript-eslint": tseslint.plugin as never },
      },
      ...web.exceptions().map((block) => ({
        ...block,
        rules: block.rules as Linter.RulesRecord,
      })),
    ];
    const code = `import { twMerge } from "tailwind-merge";\nimport { tv } from "tailwind-variants";`;

    expect(linter.verify(code, config, "src/features/orders/Card.tsx")).toHaveLength(2);
    expect(linter.verify(code, config, "src/lib/tailwind.ts")).toHaveLength(0);
  });
});

describe("coreRules", () => {
  it("enforces PascalCase *Schema names on Zod schemas without flagging runtime parse/helper calls or destructuring", () => {
    const rules = composeRules(coreRules());

    expect(lintCode({ rules, code: `const order = z.object({ id: z.string() });` })).toHaveLength(1);
    expect(lintCode({ rules, code: `const OrderSchema = z.object({ id: z.string() });` })).toHaveLength(0);
    expect(
      lintCode({
        rules,
        code: [
          `const id = z.string().parse(raw);`,
          `const { data, success } = z.string().safeParse(raw);`,
          `const parsed = z.parse(OrderSchema, raw);`,
          `const json = z.toJSONSchema(OrderSchema);`,
        ].join("\n"),
      }),
    ).toHaveLength(0);
  });
});

describe("perfectionistConfig", () => {
  it("downgrades recommended-line-length rules to warn and disables sort-modules", () => {
    const configs = perfectionistConfig();
    expect(configs).toHaveLength(1);
    const rules = configs[0].rules as Record<string, unknown>;
    expect(rules["perfectionist/sort-modules"]).toBe("off");
    expect(rules["perfectionist/sort-variable-declarations"]).toBe("off");
    expect(rules["perfectionist/sort-objects"]).toEqual(["warn", { order: "asc", type: "line-length" }]);
  });
});

describe("complexityConfig", () => {
  function withTempDir(folderName: string, files: string[], fn: (dir: string, linter: Linter) => void) {
    const root = mkdtempSync(join(tmpdir(), "bonsai-eslint-dir-"));
    const targetDir = join(root, folderName);
    mkdirSync(targetDir, { recursive: true });
    for (const file of files) {
      writeFileSync(join(targetDir, file), "export const x = 1;\n", "utf8");
    }
    try {
      fn(targetDir, new Linter({ cwd: root, configType: "flat" }));
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  }

  it("enforces default .ts, .tsx, and directory-files limits and allows disabling directoryFiles", () => {
    const configs = complexityConfig();
    expect(configs).toHaveLength(3);

    const [tsConfig, tsxConfig, dirConfig] = configs;
    expect(tsConfig.files).toEqual(["**/*.ts"]);
    expect(tsConfig.rules).toEqual({
      complexity: ["error", 18],
      "max-depth": ["error", 4],
      "max-lines": ["error", { max: 220, skipComments: true, skipBlankLines: true }],
      "max-lines-per-function": ["error", { max: 112, IIFEs: true, skipComments: true, skipBlankLines: true }],
    });

    expect(tsxConfig.files).toEqual(["**/*.tsx"]);
    expect(tsxConfig.rules).toEqual({
      complexity: ["error", 20],
      "max-depth": ["error", 4],
      "max-lines": ["error", { max: 220, skipComments: true, skipBlankLines: true }],
      "max-lines-per-function": ["error", { max: 92, IIFEs: true, skipComments: true, skipBlankLines: true }],
    });

    expect(dirConfig.files).toEqual(["**/*.{ts,tsx,mts,cts}"]);
    expect(dirConfig.rules).toEqual({
      "bonsai/max-directory-files": ["error", { max: 7 }],
    });

    expect(complexityConfig({ directoryFiles: false })).toHaveLength(2);
  });

  it("enforces limits against real .ts and .tsx code and respects ignores/overrides", () => {
    const linter = new Linter({ configType: "flat" });
    const config = [
      {
        files: ["**/*.{ts,tsx}"],
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
      },
      ...complexityConfig({ ts: { maxLines: 10 }, tsx: { maxLines: 10 }, ignores: ["**/*.test.ts"] }),
    ] as Linter.Config[];

    const deepCode = `export function f(a: boolean) { if (a) { if (a) { if (a) { if (a) { if (a) { return 1; } } } } } return 0; }`;
    const deepMsgs = linter.verify(deepCode, config, "src/logic.ts");
    expect(deepMsgs.some((m) => m.ruleId === "max-depth")).toBe(true);

    // Ignored test file is skipped
    expect(linter.verify(deepCode, config, "src/logic.test.ts")).toHaveLength(0);

    // 12-line file exceeds overridden maxLines: 10 in both .ts and .tsx
    const longFile = Array.from({ length: 12 }, (_, i) => `export const v${i} = ${i};`).join("\n");
    expect(linter.verify(longFile, config, "src/big.ts").some((m) => m.ruleId === "max-lines")).toBe(true);
    expect(linter.verify(longFile, config, "src/Big.tsx").some((m) => m.ruleId === "max-lines")).toBe(true);

    // 95-line function passes max-lines-per-function in .ts (limit 112) but fails in .tsx (limit 92)
    const fnOnlyConfig = [
      {
        files: ["**/*.{ts,tsx}"],
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
      },
      ...complexityConfig(),
    ] as Linter.Config[];
    const bodyLines = Array.from({ length: 95 }, (_, i) => `  const v${i} = ${i};`).join("\n");
    const longFn = `export function Big() {\n${bodyLines}\n  return null;\n}`;
    expect(linter.verify(longFn, fnOnlyConfig, "src/logic.ts")).toHaveLength(0);
    const tsxMsgs = linter.verify(longFn, fnOnlyConfig, "src/Card.tsx");
    expect(tsxMsgs.some((m) => m.ruleId === "max-lines-per-function")).toBe(true);

    // 221-line file exceeds default maxLines: 220 in both .ts and .tsx
    const oversizedFile = Array.from({ length: 221 }, (_, i) => `export const v${i} = ${i};`).join("\n");
    expect(linter.verify(oversizedFile, fnOnlyConfig, "src/oversized.ts").some((m) => m.ruleId === "max-lines")).toBe(
      true,
    );
    expect(linter.verify(oversizedFile, fnOnlyConfig, "src/Oversized.tsx").some((m) => m.ruleId === "max-lines")).toBe(
      true,
    );
  });

  it("caps direct source files per directory (max 7 by default), anchored once, and keeps directoryFiles.ignores separate from max-lines", () => {
    const baseParser = {
      files: ["**/*.{ts,tsx}"],
      languageOptions: {
        parser: tseslint.parser,
        parserOptions: { ecmaFeatures: { jsx: true } },
      },
    };

    // 7 counted source files (+ index.ts + test file) -> passes
    withTempDir(
      "SmallForm",
      [
        "index.ts",
        "SmallForm.tsx",
        "NameField.tsx",
        "PriceField.tsx",
        "CategoryField.tsx",
        "SubmitBar.tsx",
        "use-submit.ts",
        "form-types.ts",
        "SmallForm.test.tsx",
      ],
      (dir, linter) => {
        const config = [baseParser, ...complexityConfig()] as Linter.Config[];
        expect(linter.verify("export {};\n", config, join(dir, "index.ts"))).toHaveLength(0);
      },
    );

    // 8 counted source files -> 1 error anchored on index.ts, 0 on sibling files
    const eightFiles = [
      "index.ts",
      "OrderForm.tsx",
      "ItemsField.tsx",
      "CategoryField.tsx",
      "DetailsSection.tsx",
      "NotesSection.tsx",
      "TopBar.tsx",
      "use-save.ts",
      "form-types.ts",
    ];
    withTempDir("OrderForm", eightFiles, (dir, linter) => {
      const config = [baseParser, ...complexityConfig()] as Linter.Config[];
      const indexMsgs = linter.verify("export {};\n", config, join(dir, "index.ts"));
      expect(indexMsgs).toHaveLength(1);
      expect(indexMsgs[0]?.ruleId).toBe("bonsai/max-directory-files");
      expect(indexMsgs[0]?.severity).toBe(2);
      expect(indexMsgs[0]?.message).toContain("8 source files (max 7)");
      expect(indexMsgs[0]?.message).toContain("Do not invent arbitrary folders");

      // Non-anchor sibling stays silent
      expect(linter.verify("export {};\n", config, join(dir, "ItemsField.tsx"))).toHaveLength(0);
    });

    // Directory anchored on index.mts is still covered by the default directoryFiles glob
    const mtsAnchorFiles = ["index.mts", "a.ts", "b.ts", "c.ts", "d.ts", "e.ts", "f.ts", "g.ts", "h.ts"];
    withTempDir("scripts-anchor", mtsAnchorFiles, (dir, linter) => {
      const config = [
        { ...baseParser, files: ["**/*.{ts,tsx,mts,cts}"] },
        ...complexityConfig(),
      ] as Linter.Config[];
      expect(linter.verify("export {};\n", config, join(dir, "index.mts"))).toHaveLength(1);
      expect(linter.verify("export {};\n", config, join(dir, "a.ts"))).toHaveLength(0);
    });

    // Folder without index.ts anchors on first alphabetical counted file
    const noIndexFiles = ["a.ts", "b.ts", "c.ts", "d.ts", "e.ts", "f.ts", "g.ts", "h.ts"];
    withTempDir("orders", noIndexFiles, (dir, linter) => {
      const config = [baseParser, ...complexityConfig()] as Linter.Config[];
      expect(linter.verify("export {};\n", config, join(dir, "a.ts"))).toHaveLength(1);
      expect(linter.verify("export {};\n", config, join(dir, "b.ts"))).toHaveLength(0);

      // directoryFiles.ignores skips max-directory-files on `orders/**` WITHOUT disabling max-lines there
      const scopedConfig = [
        baseParser,
        ...complexityConfig({
          ts: { maxLines: 5 },
          directoryFiles: { ignores: ["orders/**"] },
        }),
      ] as Linter.Config[];
      const sixLines = Array.from({ length: 6 }, (_, i) => `export const v${i} = ${i};`).join("\n");
      const msgs = linter.verify(sixLines, scopedConfig, join(dir, "a.ts"));
      expect(msgs.map((m) => m.ruleId)).toEqual(["max-lines"]);
    });
  });
});
