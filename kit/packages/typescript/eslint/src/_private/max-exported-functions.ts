// Internal ESLint plugin rule capping exported functions per module to enforce 1 operation per file.

type AstNode = {
  declaration?: AstNode | null;
  declarations?: AstNode[];
  source?: AstNode | null;
  specifiers?: AstNode[];
  init?: AstNode | null;
  expression?: AstNode;
  exportKind?: string;
  id?: AstNode | null;
  exported?: AstNode;
  body?: AstNode[];
  local?: AstNode;
  name?: string;
  type: string;
};

type RuleContext = {
  report: (descriptor: { message: string; node: unknown }) => void;
  options: Record<string, unknown>[];
};

type ExportedFunction = {
  node: AstNode;
  name: string;
};

const TYPE_WRAPPER_NODES = new Set([
  "ParenthesizedExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "TSAsExpression",
]);

export const maxExportedFunctionsRule = {
  meta: {
    type: "suggestion" as const,
    schema: [
      {
        type: "object",
        additionalProperties: false,
        properties: {
          max: { minimum: 1, type: "integer" },
        },
      },
    ],
  },
  create(context: RuleContext) {
    const opts = context.options[0] ?? {};
    const max = typeof opts.max === "number" ? opts.max : 1;

    return {
      Program(node: AstNode) {
        const body = node.body ?? [];
        const localFunctions = collectLocalFunctions(body);
        const exported = collectExportedFunctions(body, localFunctions);
        if (exported.length <= max) return;

        const firstExcess = exported[max];
        if (!firstExcess) return;

        const names = exported.map((fn) => `\`${fn.name}\``).join(", ");
        context.report({
          node: firstExcess.node,
          message: `File exports ${exported.length} functions (${names}) (max ${max}). Keep 1 operation per file — split each operation into its own file (and create a \`kebab-case/\` subfolder if the directory would exceed \`bonsai/max-directory-files\`).`,
        });
      },
    };
  },
};

function collectLocalFunctions(body: AstNode[]): Set<string> {
  const names = new Set<string>();

  for (const stmt of body) {
    if (stmt.type === "FunctionDeclaration" && stmt.id?.name) {
      names.add(stmt.id.name);
      continue;
    }

    if (stmt.type !== "VariableDeclaration") continue;
    for (const decl of stmt.declarations ?? []) {
      if (decl.id?.type === "Identifier" && decl.id.name && isFunctionExpression(decl.init)) {
        names.add(decl.id.name);
      }
    }
  }

  return names;
}

function collectExportedFunctions(body: AstNode[], localFunctions: Set<string>): ExportedFunction[] {
  const exported: ExportedFunction[] = [];

  for (const stmt of body) {
    if (stmt.type === "ExportNamedDeclaration") {
      collectNamedExport(stmt, localFunctions, exported);
    } else if (stmt.type === "ExportDefaultDeclaration") {
      collectDefaultExport(stmt, localFunctions, exported);
    }
  }

  return exported;
}

function collectNamedExport(stmt: AstNode, localFunctions: Set<string>, out: ExportedFunction[]) {
  if (stmt.exportKind === "type") return;

  if (stmt.declaration) {
    if (stmt.declaration.type === "FunctionDeclaration") {
      out.push({ node: stmt, name: stmt.declaration.id?.name ?? "anonymous" });
      return;
    }

    if (stmt.declaration.type === "VariableDeclaration") {
      for (const decl of stmt.declaration.declarations ?? []) {
        if (!isFunctionExpression(decl.init)) continue;
        const name = decl.id?.type === "Identifier" && decl.id.name ? decl.id.name : "anonymous";
        out.push({ name, node: decl });
      }
    }
    return;
  }

  if (stmt.source) return;
  for (const spec of stmt.specifiers ?? []) {
    if (spec.type !== "ExportSpecifier" || spec.exportKind === "type") continue;
    if (spec.local?.type !== "Identifier" || !spec.local.name || !localFunctions.has(spec.local.name)) continue;
    const name = spec.exported?.type === "Identifier" && spec.exported.name ? spec.exported.name : spec.local.name;
    out.push({ name, node: spec });
  }
}

function collectDefaultExport(stmt: AstNode, localFunctions: Set<string>, out: ExportedFunction[]) {
  const decl = stmt.declaration;
  if (!decl) return;

  if (decl.type === "FunctionDeclaration" || isFunctionExpression(decl)) {
    out.push({ node: stmt, name: decl.id?.name ?? "default" });
    return;
  }

  if (decl.type === "Identifier" && decl.name && localFunctions.has(decl.name)) {
    out.push({ node: stmt, name: decl.name });
  }
}

function isFunctionExpression(node: undefined | AstNode | null): boolean {
  let current = node ?? null;
  while (current && TYPE_WRAPPER_NODES.has(current.type)) {
    current = current.expression ?? null;
  }
  return current?.type === "ArrowFunctionExpression" || current?.type === "FunctionExpression";
}
