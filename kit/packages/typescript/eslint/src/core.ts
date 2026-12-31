// Core TypeScript conventions preset (Zod schema naming and top-down export ordering).

const notSchemaName = "VariableDeclarator[id.type='Identifier'][id.name!=/^[A-Z][A-Za-z0-9]*Schema$/]";
const nonSchemaZodHelper =
  "/^(parse|safeParse|parseAsync|safeParseAsync|prettifyError|flattenError|treeifyError|formatError|toJSONSchema|fromJSONSchema|config|registry|globalRegistry|clone)$/";
const nonSchemaChainedMethod = "/^(parse|safeParse|parseAsync|safeParseAsync|encode|decode|safeEncode|safeDecode)$/";
const schemaMethods =
  "/^(extend|omit|pick|partial|required|merge|and|or|array|nullable|optional|refine|superRefine|transform)$/";

/** Returns the baseline TypeScript rule preset shared across all stacks in the kit. */
export function coreRules() {
  const zodSchemaMessage = "A variable holding a Zod schema is PascalCase and ends with `Schema` (OrderSchema).";

  return {
    syntax: [
      {
        message: zodSchemaMessage,
        selector: `${notSchemaName}[init.callee.object.name='z'][init.callee.property.name!=${nonSchemaZodHelper}]`,
      },
      {
        message: zodSchemaMessage,
        selector: `${notSchemaName}[init.callee.object.object.name='z'][init.callee.property.name!=${nonSchemaChainedMethod}]`,
      },
      {
        message: zodSchemaMessage,
        selector: `${notSchemaName}[init.callee.object.callee.object.name='z'][init.callee.property.name!=${nonSchemaChainedMethod}]`,
      },
      {
        message: zodSchemaMessage,
        selector: `${notSchemaName}[init.callee.object.name=/Schema$/][init.callee.property.name=${schemaMethods}]`,
      },
      {
        message: "Put exports at the top of the file and private helper functions below.",
        selector:
          "Program > FunctionDeclaration ~ :matches(ExportNamedDeclaration, ExportDefaultDeclaration, ExportAllDeclaration)",
      },
    ],
  };
}
