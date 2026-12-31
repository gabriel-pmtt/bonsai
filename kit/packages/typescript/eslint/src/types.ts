// Public preset types shared by all `@bonsai-dev/eslint` rule factories and `composeRules()`.
export type SyntaxSelector = {
  selector: string;
  message: string;
};

export type RestrictedImportPath = {
  allowTypeImports?: boolean;
  importNames?: string[];
  message: string;
  name: string;
};

export type RestrictedImportPattern =
  | {
      allowTypeImports?: boolean;
      caseSensitive?: boolean;
      group: string[];
      message: string;
    }
  | {
      allowTypeImports?: boolean;
      caseSensitive?: boolean;
      message: string;
      regex: string;
    };

export type RulePreset = {
  restrictedImportPatterns?: RestrictedImportPattern[];
  restrictedImportPaths?: RestrictedImportPath[];
  rules?: Record<string, unknown>;
  syntax?: SyntaxSelector[];
};

export type FrontendLayerConfigPresets =
  | {
      featureIndex?: RulePreset[];
      features?: RulePreset[];
      layer1?: RulePreset[];
      layer3?: RulePreset[];
      shared?: RulePreset[];
    }
  | RulePreset[];

export type ServerLayerConfigPresets =
  | {
      domainIndex?: RulePreset[];
      crossReads?: RulePreset[];
      entryLayer?: RulePreset[];
      useCases?: RulePreset[];
      domains?: RulePreset[];
      shared?: RulePreset[];
    }
  | RulePreset[];
