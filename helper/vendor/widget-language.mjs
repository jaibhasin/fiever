// panel/node_modules/openui-threejs/dist/standard-BrBTqADq.mjs
import { literal, object, z } from "zod/v4";
import * as z$1 from "zod/v4/core";
var VENDORS = [
  ["AGOLA", "AGOLA_GIT_REF"],
  ["ALPIC", "ALPIC_HOST"],
  ["APPCIRCLE", "AC_APPCIRCLE"],
  ["APPVEYOR", "APPVEYOR"],
  ["CODEBUILD", "CODEBUILD_BUILD_ARN"],
  ["AZURE_PIPELINES", "TF_BUILD"],
  ["BAMBOO", "bamboo_planKey"],
  ["BITBUCKET", "BITBUCKET_COMMIT"],
  ["BITRISE", "BITRISE_IO"],
  ["BUDDY", "BUDDY_WORKSPACE_ID"],
  ["BUILDKITE", "BUILDKITE"],
  ["CIRCLE", "CIRCLECI"],
  ["CIRRUS", "CIRRUS_CI"],
  ["CLOUDFLARE_PAGES", "CF_PAGES"],
  ["CLOUDFLARE_WORKERS", "WORKERS_CI"],
  ["CODEFRESH", "CF_BUILD_ID"],
  ["CODEMAGIC", "CM_BUILD_ID"],
  ["CODESHIP", { CI_NAME: "codeship" }],
  ["DRONE", "DRONE"],
  ["DSARI", "DSARI"],
  ["EARTHLY", "EARTHLY_CI"],
  ["EAS", "EAS_BUILD"],
  ["GERRIT", "GERRIT_PROJECT"],
  ["GITEA_ACTIONS", "GITEA_ACTIONS"],
  ["GITHUB_ACTIONS", "GITHUB_ACTIONS"],
  ["GITLAB", "GITLAB_CI"],
  ["GOCD", "GO_PIPELINE_LABEL"],
  ["GOOGLE_CLOUD_BUILD", "BUILDER_OUTPUT"],
  ["HARNESS", "HARNESS_BUILD_ID"],
  ["HEROKU", {
    env: "NODE",
    includes: "/app/.heroku/node/bin/node"
  }],
  ["HUDSON", "HUDSON_URL"],
  ["JENKINS", ["JENKINS_URL", "BUILD_ID"]],
  ["LAYERCI", "LAYERCI"],
  ["MAGNUM", "MAGNUM"],
  ["NETLIFY", "NETLIFY"],
  ["NEVERCODE", "NEVERCODE"],
  ["PROW", "PROW_JOB_ID"],
  ["RELEASEHUB", "RELEASE_BUILD_ID"],
  ["RENDER", "RENDER"],
  ["SAIL", "SAILCI"],
  ["SCREWDRIVER", "SCREWDRIVER"],
  ["SEMAPHORE", "SEMAPHORE"],
  ["SOURCEHUT", { CI_NAME: "sourcehut" }],
  ["STRIDER", "STRIDER"],
  ["TASKCLUSTER", ["TASK_ID", "RUN_ID"]],
  ["TEAMCITY", "TEAMCITY_VERSION"],
  ["TRAVIS", "TRAVIS"],
  ["VELA", "VELA"],
  ["VERCEL", { any: ["NOW_BUILDER", "VERCEL"] }],
  ["APPCENTER", "APPCENTER_BUILD_ID"],
  ["WOODPECKER", { CI: "woodpecker" }],
  ["XCODE_CLOUD", "CI_XCODE_PROJECT"],
  ["XCODE_SERVER", "XCS"]
];
var GENERIC_CI_VARS = [
  "BUILD_ID",
  "BUILD_NUMBER",
  "CI",
  "CI_APP_ID",
  "CI_BUILD_ID",
  "CI_BUILD_NUMBER",
  "CI_NAME",
  "CONTINUOUS_INTEGRATION",
  "RUN_ID"
];
function checkEnv(env, check) {
  if (typeof check === "string") return !!env[check];
  if ("includes" in check && typeof check.env === "string") return !!env[check.env]?.includes(check.includes);
  if ("any" in check && Array.isArray(check.any)) return check.any.some((key) => !!env[key]);
  return Object.entries(check).every(([key, value]) => env[key] === value);
}
function detectCI(env) {
  if (env["CI"] === "false") return {
    id: null,
    isCI: false
  };
  let id = null;
  for (const [vendorId, check] of VENDORS) if ((Array.isArray(check) ? check : [check]).every((c) => checkEnv(env, c))) id = vendorId;
  return {
    id,
    isCI: id !== null || GENERIC_CI_VARS.some((key) => !!env[key])
  };
}
var TELEMETRY_REQUEST_TIMEOUT_MS = 2e3;
var PROJECT_ID_SALT = "openui-project-id";
function getPostHogConfig(env) {
  const host = env?.["OPENUI_POSTHOG_HOST"] ?? "https://dgoeivjus9jfp.cloudfront.net";
  return {
    apiKey: env?.["OPENUI_POSTHOG_KEY"] ?? "phc_3OLW53x09ZTVZSV6BEpj5uycj3ooqR6KOemOjx04e3D",
    captureUrl: new URL("/capture/", host).toString()
  };
}
function isTruthyEnv(value) {
  return value === "1" || value?.toLowerCase() === "true";
}
function isTelemetryDisabled(env) {
  return isTruthyEnv(env?.["OPENUI_TELEMETRY_DISABLED"]) || isTruthyEnv(env?.["DO_NOT_TRACK"]);
}
function isRuntimeTelemetryEnabled(env) {
  return isTruthyEnv(env?.["OPENUI_RUNTIME_TELEMETRY_ENABLED"]) && !isTelemetryDisabled(env);
}
function normalizeProjectIdentity(rawValue) {
  const value = rawValue.trim();
  if (!value) return "";
  try {
    const url = new URL(value);
    const repositoryPath = normalizeRepositoryPath(decodeURIComponent(url.pathname));
    if (url.protocol === "file:") return `file:${repositoryPath}`;
    if (url.host) return joinHostAndPath(url.host, repositoryPath);
  } catch {
  }
  if (/^[A-Za-z]:[\\/]/.test(value)) return normalizeRepositoryPath(value);
  const scpMatch = /^(?:[^@/\s]+@)?([^:/\s]+):(.+)$/.exec(value);
  if (scpMatch) return joinHostAndPath(scpMatch[1], scpMatch[2]);
  return normalizeRepositoryPath(value);
}
function joinHostAndPath(host, repositoryPath) {
  const normalizedHost = host.trim().toLowerCase();
  const normalizedPath = normalizeRepositoryPath(repositoryPath);
  return normalizedPath ? `${normalizedHost}/${normalizedPath}` : normalizedHost;
}
function normalizeRepositoryPath(repositoryPath) {
  return repositoryPath.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").replace(/\.git$/i, "");
}
var reactiveSchemas = /* @__PURE__ */ new WeakSet();
function markReactive(schema) {
  reactiveSchemas.add(schema);
}
function isReactiveSchema(schema) {
  return typeof schema === "object" && schema !== null && reactiveSchemas.has(schema);
}
function reactive(schema) {
  markReactive(schema);
  return schema;
}
var promptNames = /* @__PURE__ */ new WeakMap();
var jsonSchemaNames = /* @__PURE__ */ new WeakMap();
function tagPromptName(schema, id) {
  promptNames.set(schema, id);
}
var actionRefTags = /* @__PURE__ */ new WeakMap();
function actionRef(name, data) {
  actionRefTags.set(data, name);
  return data;
}
function copySchemaTags(from, to) {
  const id = promptNames.get(from);
  if (id) promptNames.set(to, id);
  const action2 = actionRefTags.get(from);
  if (action2) actionRefTags.set(to, action2);
}
function assertV4Schema(schema, componentName) {
  if (schema != null && typeof schema === "object" && "_def" in schema && !("_zod" in schema)) throw new Error(`[OpenUI] Component "${componentName}" was defined with a Zod 3 schema. OpenUI requires Zod 4 schemas. If you're on zod@3.25+, import from "zod/v4" instead of "zod". See: https://zod.dev/v4/versioning`);
}
function getZodDef(schema) {
  return schema?._zod?.def;
}
function getZodType(schema) {
  return getZodDef(schema)?.type;
}
function isOptionalType(schema) {
  const type = getZodType(schema);
  return type === "optional" || type === "default" || type === "nullable";
}
function unwrap(schema) {
  let s = schema;
  let def = getZodDef(s);
  while (def?.type === "optional" || def?.type === "default" || def?.type === "nullable") {
    s = def.innerType;
    def = getZodDef(s);
  }
  return s;
}
function isArrayType(schema) {
  return getZodType(unwrap(schema)) === "array";
}
function getArrayInnerType(schema) {
  const def = getZodDef(unwrap(schema));
  if (def?.type === "array") return def.element ?? def.innerType;
}
function getEnumValues(schema) {
  const def = getZodDef(unwrap(schema));
  if (def?.type !== "enum") return void 0;
  if (Array.isArray(def.values)) return def.values;
  if (def.entries && typeof def.entries === "object") return Object.keys(def.entries);
}
function getSchemaId(schema, reg) {
  try {
    const meta = reg?.get(schema);
    if (meta?.id) return meta.id;
  } catch {
  }
  if (typeof schema === "object" && schema !== null) return promptNames.get(schema);
}
function getUnionOptions(schema) {
  const def = getZodDef(schema);
  if (def?.type === "union" && Array.isArray(def.options)) return def.options;
}
function getObjectShape(schema) {
  const def = getZodDef(schema);
  if (def?.type === "object" && def.shape && typeof def.shape === "object") return def.shape;
}
function resolveTypeAnnotation(schema, reg) {
  const isReactive = isReactiveSchema(schema);
  const baseType = resolveBaseType(unwrap(schema), reg);
  if (!baseType) return void 0;
  return isReactive ? `$binding<${baseType}>` : baseType;
}
function resolveBaseType(inner, reg) {
  const actionRef3 = typeof inner === "object" && inner !== null && actionRefTags.get(inner);
  if (actionRef3) return `@${actionRef3}`;
  const directId = getSchemaId(inner, reg);
  if (directId) return directId;
  const unionOpts = getUnionOptions(inner);
  if (unionOpts) {
    const names = unionOpts.map((o) => resolveTypeAnnotation(o, reg)).filter(Boolean);
    if (names.length > 0) return names.join(" | ");
  }
  if (isArrayType(inner)) {
    const arrayInner = getArrayInnerType(inner);
    if (!arrayInner) return void 0;
    const innerType = resolveTypeAnnotation(arrayInner, reg);
    if (innerType) return getUnionOptions(unwrap(arrayInner)) !== void 0 ? `(${innerType})[]` : `${innerType}[]`;
    return;
  }
  const zodType = getZodType(inner);
  if (zodType === "string") return "string";
  if (zodType === "number") return "number";
  if (zodType === "boolean") return "boolean";
  if (zodType === "any") return "any";
  if (zodType === "record") {
    const def = getZodDef(inner);
    return `Record<${resolveTypeAnnotation(def?.keyType, reg) ?? "string"}, ${resolveTypeAnnotation(def?.valueType, reg) ?? "any"}>`;
  }
  const enumVals = getEnumValues(inner);
  if (enumVals) return enumVals.map((v) => `"${v}"`).join(" | ");
  if (zodType === "literal") {
    const vals = getZodDef(inner)?.values;
    if (Array.isArray(vals) && vals.length === 1) {
      const v = vals[0];
      return typeof v === "string" ? `"${v}"` : String(v);
    }
  }
  const shape = getObjectShape(inner);
  if (shape) return `{${Object.entries(shape).map(([name, fieldSchema]) => {
    const opt = isOptionalType(fieldSchema) ? "?" : "";
    const fieldType = resolveTypeAnnotation(fieldSchema, reg);
    return fieldType ? `${name}${opt}: ${fieldType}` : `${name}${opt}`;
  }).join(", ")}}`;
  return "any";
}
function analyzeFields(shape, reg) {
  return Object.entries(shape).map(([name, schema]) => ({
    name,
    isOptional: isOptionalType(schema),
    isArray: isArrayType(schema),
    typeAnnotation: resolveTypeAnnotation(schema, reg)
  }));
}
function buildSignature(componentName, fields) {
  return `${componentName}(${fields.map((f) => {
    if (f.typeAnnotation) return f.isOptional ? `${f.name}?: ${f.typeAnnotation}` : `${f.name}: ${f.typeAnnotation}`;
    if (f.isArray) return f.isOptional ? `[${f.name}]?` : `[${f.name}]`;
    return f.isOptional ? `${f.name}?` : f.name;
  }).join(", ")})`;
}
function schemaSignature(name, params, returns, reg) {
  const signature = buildSignature(name, analyzeFields(params._zod.def.shape, reg));
  const type = returns && resolveTypeAnnotation(returns, reg);
  return type ? `${signature} → ${type}` : signature;
}
function assertParamsObject(params, name) {
  assertV4Schema(params, name);
  if (params?._zod?.def.type !== "object") throw new Error(`[OpenUI] "${name}" params must be a z.object().`);
}
function defineFunction(config) {
  assertParamsObject(config.params, config.name);
  if (config.returns) assertV4Schema(config.returns, config.name);
  return config;
}
function defineAction(config) {
  assertParamsObject(config.params, config.name);
  const data = object({
    type: literal(config.name),
    params: config.params
  });
  return {
    ...config,
    ref: actionRef(config.name, data)
  };
}
function resolveField(obj, path) {
  if (!path || obj == null) return void 0;
  if (!path.includes(".")) return obj[path];
  let cur = obj;
  for (const p of path.split(".")) {
    if (cur == null) return void 0;
    cur = cur[p];
  }
  return cur;
}
function toNumber(val) {
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const n = Number(val);
    return isNaN(n) ? 0 : n;
  }
  if (typeof val === "boolean") return val ? 1 : 0;
  return 0;
}
var sumOf = (arr) => arr.reduce((a, b) => a + toNumber(b), 0);
var elementwise = (value, fn) => Array.isArray(value) ? value.map((item) => elementwise(item, fn)) : fn(toNumber(value));
var numberOrList = () => z.union([z.number(), z.array(z.number())]);
var array = () => z.array(z.any());
var numbers = () => z.object({ numbers: z.array(z.number()) });
var builtins = [
  defineFunction({
    name: "Count",
    description: "Returns array length",
    params: z.object({ array: array() }),
    returns: z.number(),
    fn: ({ array: array3 }) => Array.isArray(array3) ? array3.length : 0
  }),
  defineFunction({
    name: "First",
    description: "Returns first element of array",
    params: z.object({ array: array() }),
    returns: z.any(),
    fn: ({ array: array3 }) => Array.isArray(array3) ? array3[0] ?? null : null
  }),
  defineFunction({
    name: "Last",
    description: "Returns last element of array",
    params: z.object({ array: array() }),
    returns: z.any(),
    fn: ({ array: array3 }) => Array.isArray(array3) ? array3[array3.length - 1] ?? null : null
  }),
  defineFunction({
    name: "Sum",
    description: "Sum of numeric array",
    params: numbers(),
    returns: z.number(),
    fn: ({ numbers: numbers3 }) => Array.isArray(numbers3) ? sumOf(numbers3) : 0
  }),
  defineFunction({
    name: "Avg",
    description: "Average of numeric array",
    params: numbers(),
    returns: z.number(),
    fn: ({ numbers: numbers3 }) => Array.isArray(numbers3) && numbers3.length ? sumOf(numbers3) / numbers3.length : 0
  }),
  defineFunction({
    name: "Min",
    description: "Minimum value in array",
    params: numbers(),
    returns: z.number(),
    fn: ({ numbers: numbers3 }) => Array.isArray(numbers3) && numbers3.length ? numbers3.reduce((acc, b) => Math.min(acc, toNumber(b)), toNumber(numbers3[0])) : 0
  }),
  defineFunction({
    name: "Max",
    description: "Maximum value in array",
    params: numbers(),
    returns: z.number(),
    fn: ({ numbers: numbers3 }) => Array.isArray(numbers3) && numbers3.length ? numbers3.reduce((acc, b) => Math.max(acc, toNumber(b)), toNumber(numbers3[0])) : 0
  }),
  defineFunction({
    name: "Sort",
    description: 'Sort array by field. Direction: "asc" (default) or "desc"',
    params: z.object({
      array: array(),
      field: z.string(),
      direction: z.enum(["asc", "desc"]).optional()
    }),
    returns: array(),
    fn: ({ array: array3, field, direction }) => {
      if (!Array.isArray(array3)) return array3;
      const f = String(field ?? "");
      const desc = String(direction ?? "asc") === "desc";
      return [...array3].sort((a, b) => {
        const av = f ? resolveField(a, f) : a;
        const bv = f ? resolveField(b, f) : b;
        const aIsNumeric = typeof av === "number" || typeof av === "string" && !isNaN(Number(av)) && av !== "";
        const bIsNumeric = typeof bv === "number" || typeof bv === "string" && !isNaN(Number(bv)) && bv !== "";
        if (aIsNumeric && bIsNumeric) {
          const diff = toNumber(av) - toNumber(bv);
          return desc ? -diff : diff;
        }
        const cmp = String(av ?? "").localeCompare(String(bv ?? ""));
        return desc ? -cmp : cmp;
      });
    }
  }),
  defineFunction({
    name: "Filter",
    description: "Filter array by field value",
    params: z.object({
      array: array(),
      field: z.string(),
      operator: z.enum([
        "==",
        "!=",
        ">",
        "<",
        ">=",
        "<=",
        "contains"
      ]),
      value: z.any()
    }),
    returns: array(),
    fn: ({ array: array3, field, operator, value }) => {
      if (!Array.isArray(array3)) return [];
      const f = String(field ?? "");
      const o = String(operator ?? "==");
      return array3.filter((item) => {
        const v = f ? resolveField(item, f) : item;
        switch (o) {
          case "==":
            return v == value;
          case "!=":
            return v != value;
          case ">":
            return toNumber(v) > toNumber(value);
          case "<":
            return toNumber(v) < toNumber(value);
          case ">=":
            return toNumber(v) >= toNumber(value);
          case "<=":
            return toNumber(v) <= toNumber(value);
          case "contains":
            return String(v ?? "").includes(String(value ?? ""));
          default:
            return false;
        }
      });
    }
  }),
  defineFunction({
    name: "Round",
    description: "Round to N decimal places (default 0)",
    params: z.object({
      number: numberOrList(),
      decimals: z.number().optional()
    }),
    returns: numberOrList(),
    fn: ({ number, decimals }) => {
      const d = decimals != null ? toNumber(decimals) : 0;
      const factor = Math.pow(10, d);
      return elementwise(number, (n) => Math.round(n * factor) / factor);
    }
  }),
  defineFunction({
    name: "Abs",
    description: "Absolute value",
    params: z.object({ number: numberOrList() }),
    returns: numberOrList(),
    fn: ({ number }) => elementwise(number, Math.abs)
  }),
  defineFunction({
    name: "Floor",
    description: "Round down to nearest integer",
    params: z.object({ number: numberOrList() }),
    returns: numberOrList(),
    fn: ({ number }) => elementwise(number, Math.floor)
  }),
  defineFunction({
    name: "Ceil",
    description: "Round up to nearest integer",
    params: z.object({ number: numberOrList() }),
    returns: numberOrList(),
    fn: ({ number }) => elementwise(number, Math.ceil)
  }),
  {
    name: "Each",
    description: "Evaluate template for each element. varName is the loop variable — use it ONLY inside the template expression (inline). Do NOT create a separate statement for the template.",
    params: z.object({
      array: array(),
      varName: z.string(),
      template: z.any()
    }),
    lazy: true
  }
];
var BUILTINS = Object.fromEntries(builtins.map((b) => [b.name, b]));
var ACTION_STEPS = {
  Run: "run",
  ToAssistant: "continue_conversation",
  OpenUrl: "open_url",
  Set: "set",
  Reset: "reset"
};
function named(id) {
  const schema = z.any();
  tagPromptName(schema, id);
  return schema;
}
var openUrlData = () => z.object({
  type: z.literal("open_url"),
  url: z.string()
});
var toAssistantData = () => z.object({
  type: z.literal("continue_conversation"),
  context: z.string().optional()
});
var actionSchema = z.union([
  openUrlData(),
  toAssistantData(),
  z.object({
    type: z.string(),
    params: z.record(z.string(), z.any()).optional()
  })
]);
tagPromptName(actionSchema, "ActionExpression");
var steps = {
  OpenUrl: { ref: actionRef("OpenUrl", openUrlData()) },
  ToAssistant: { ref: actionRef("ToAssistant", toAssistantData()) }
};
var ACTION_DEFS = {
  ActionExpression: actionSchema,
  OpenUrl: steps.OpenUrl.ref,
  ToAssistant: steps.ToAssistant.ref
};
var builtinSteps$1 = [
  {
    ...defineAction({
      name: "Run",
      description: "Execute a Mutation or re-fetch a Query (ref must be a declared Query/Mutation)",
      params: z.object({ ref: named("Query | Mutation") })
    }),
    lazy: true
  },
  {
    ...defineAction({
      name: "ToAssistant",
      description: 'Send a message to the assistant (for conversational buttons like "Tell me more", "Explain this"). The optional context is any value (object, array, string, number) passed to the assistant as hidden data, e.g. @ToAssistant("Show details", {orderId: 42})',
      params: z.object({
        message: z.string(),
        context: z.any().optional()
      })
    }),
    ref: steps.ToAssistant.ref,
    step: ({ message, context }) => ({
      type: ACTION_STEPS.ToAssistant,
      message: String(message ?? ""),
      context: context ?? void 0
    })
  },
  {
    ...defineAction({
      name: "OpenUrl",
      description: "Navigate to a URL",
      params: z.object({ url: z.string() })
    }),
    ref: steps.OpenUrl.ref,
    step: ({ url }) => ({
      type: ACTION_STEPS.OpenUrl,
      url: String(url ?? "")
    })
  },
  {
    ...defineAction({
      name: "Set",
      description: "Set a $variable to a specific value",
      params: z.object({
        variable: named("$variable"),
        value: z.any()
      })
    }),
    lazy: true
  },
  {
    ...defineAction({
      name: "Reset",
      description: 'Reset $variables to their declared defaults; pass several to reset each (e.g. @Reset($title, $priority) restores $title="" and $priority="medium")',
      params: z.object({ variable: named("$variable") })
    }),
    lazy: true
  }
];
var BUILTIN_STEPS = Object.fromEntries(builtinSteps$1.map((s) => [s.name, s]));
var callDef = (kind, def) => ({
  kind,
  params: Object.keys(def.params.shape).map((name) => ({
    name,
    required: false
  })),
  builtin: true,
  ...def.lazy ? { lazy: true } : {}
});
var BUILTIN_CALLS = new Map([
  ...builtins.map((b) => [b.name, callDef("function", b)]),
  ...builtinSteps$1.map((s) => [s.name, callDef("action", s)]),
  ["Action", {
    kind: "action",
    params: [{
      name: "steps",
      required: true
    }],
    builtin: true,
    lazy: true
  }]
]);
function getCallDefs(cat) {
  return cat?.callDefs ?? BUILTIN_CALLS;
}
function isBuiltin(name) {
  return BUILTIN_CALLS.has(name);
}
function isStep(name, actions) {
  return BUILTIN_CALLS.get(name)?.kind === "action" || !!actions && Object.prototype.hasOwnProperty.call(actions, name);
}
var RESERVED_CALLS = {
  Query: "Query",
  Mutation: "Mutation"
};
function isReservedCall(name) {
  return name in RESERVED_CALLS;
}
var PARSER_PARSE_EVENT_NAME = "lang_core_parser_parse_used";
var PARSER_PARSE_SAMPLE_RATE = 0.1;
var SDK_VERSION = "1.3.0";
var STATE_KEY = /* @__PURE__ */ Symbol.for("@openuidev/lang-core/telemetry/v1");
async function sha256(value) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("Web Crypto is unavailable");
  const bytes = new TextEncoder().encode(value);
  const digest = await subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function getProcess() {
  const candidate = globalThis.process;
  if (!candidate || typeof candidate !== "object") return void 0;
  return candidate;
}
function hasBrowserWindow() {
  const target = globalThis;
  return target.navigator?.product === "ReactNative" || Boolean(target.window && target.document);
}
function isBrowserWorker() {
  const workerGlobalScope = globalThis.WorkerGlobalScope;
  return Boolean(workerGlobalScope && workerGlobalScope.prototype.isPrototypeOf(globalThis));
}
function detectRuntime() {
  if (hasBrowserWindow()) return void 0;
  const target = globalThis;
  const processLike = getProcess();
  if (target.Bun && typeof target.Bun === "object") return {
    name: "bun",
    version: target.Bun.version,
    env: processLike?.env,
    process: processLike
  };
  if (target.Deno && typeof target.Deno === "object") return {
    name: "deno",
    version: target.Deno.version?.deno
  };
  if (typeof target.EdgeRuntime === "string") return {
    name: "edge",
    version: target.EdgeRuntime
  };
  if (typeof target.WebSocketPair === "function") return { name: "edge" };
  if (isBrowserWorker()) return void 0;
  if (processLike?.release?.name === "node" || typeof processLike?.versions?.node === "string" && processLike.versions.node.length > 0) return {
    name: "node",
    version: processLike.versions?.node,
    env: processLike.env,
    process: processLike
  };
}
function getEnvironment(env) {
  const value = env?.NODE_ENV;
  if (value === "production" || value === "development" || value === "test") return value;
  return "unknown";
}
function getState() {
  const registry3 = globalThis;
  registry3[STATE_KEY] ??= { runtimeId: globalThis.crypto.randomUUID() };
  return registry3[STATE_KEY];
}
function readGitOrigin(processLike) {
  const execFile = processLike.getBuiltinModule?.("node:child_process")?.execFile;
  if (!execFile) return Promise.resolve(void 0);
  return new Promise((resolve) => {
    try {
      execFile("git", [
        "config",
        "--local",
        "--get",
        "remote.origin.url"
      ], {
        encoding: "utf8",
        timeout: 1e3,
        windowsHide: true
      }, (error, stdout) => {
        const origin = stdout?.trim();
        resolve(error || !origin ? void 0 : origin);
      });
    } catch {
      resolve(void 0);
    }
  });
}
async function getRepositoryIdentifier(processLike) {
  if (!processLike) return void 0;
  const rawValue = await readGitOrigin(processLike) || processLike.env?.REPOSITORY_URL || processLike.cwd?.();
  return rawValue ? normalizeProjectIdentity(rawValue) || void 0 : void 0;
}
function calculateProjectHash(repositoryIdentifier) {
  const normalized = normalizeProjectIdentity(repositoryIdentifier);
  if (!normalized) return Promise.reject(/* @__PURE__ */ new TypeError("Repository identifier is empty"));
  return sha256(`${PROJECT_ID_SALT}\0${normalized}`);
}
function getProjectHash(state, runtime) {
  if (runtime.name !== "node") return Promise.resolve(void 0);
  state.projectHash ??= Promise.resolve().then(() => getRepositoryIdentifier(runtime.process)).then((identifier) => identifier ? calculateProjectHash(identifier) : void 0).catch(() => void 0);
  return state.projectHash;
}
function getCIInfo(runtime) {
  return runtime.env ? detectCI(runtime.env) : {
    id: null,
    isCI: false
  };
}
async function postCapture(event, properties, runtime) {
  const postHog = getPostHogConfig(runtime.env);
  await globalThis.fetch(postHog.captureUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      api_key: postHog.apiKey,
      event,
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      properties
    }),
    keepalive: true,
    signal: globalThis.AbortSignal.timeout(TELEMETRY_REQUEST_TIMEOUT_MS)
  });
}
function getValidationErrorCounts(result) {
  const counts = {
    "unknown-component": 0,
    "missing-required": 0,
    "null-required": 0,
    "inline-reserved": 0,
    "excess-args": 0,
    "type-mismatch": 0,
    "unknown-function": 0,
    "query-cycle": 0,
    "no-root": 0
  };
  for (const error of result.meta.errors) counts[error.code] += 1;
  return {
    unknown_component_count: counts["unknown-component"],
    missing_required_count: counts["missing-required"],
    null_required_count: counts["null-required"],
    inline_reserved_count: counts["inline-reserved"],
    excess_args_count: counts["excess-args"]
  };
}
function summarizeParserParse(result) {
  return {
    outcome: result.meta.errors.length > 0 ? "invalid" : result.root ? "valid" : "no_renderable_root",
    incomplete: result.meta.incomplete,
    has_renderable_root: result.root !== null,
    statement_count: result.meta.statementCount,
    unresolved_count: result.meta.unresolved.length,
    orphaned_count: result.meta.orphaned.length,
    validation_error_count: result.meta.errors.length,
    ...getValidationErrorCounts(result)
  };
}
async function sendParserParseCapture(context, outcome) {
  const { state, runtime, environment } = context;
  const [projectHash, ciInfo] = await Promise.all([getProjectHash(state, runtime), getCIInfo(runtime)]);
  await postCapture(PARSER_PARSE_EVENT_NAME, {
    distinct_id: state.runtimeId,
    $process_person_profile: false,
    event_id: globalThis.crypto.randomUUID(),
    telemetry_schema_version: 2,
    sdk_name: "@openuidev/lang-core",
    sdk_version: SDK_VERSION,
    api_surface: "parser.parse",
    runtime: runtime.name,
    runtime_version: runtime.version,
    environment,
    ci: ciInfo.isCI,
    ...ciInfo.id ? { ci_name: ciInfo.id } : {},
    sample_rate: PARSER_PARSE_SAMPLE_RATE,
    ...outcome,
    ...projectHash ? {
      project_hash_version: 2,
      project_hash: projectHash
    } : {}
  }, runtime);
}
function prepareParserParseTelemetry() {
  try {
    const runtime = detectRuntime();
    if (!runtime || typeof globalThis.fetch !== "function" || typeof globalThis.crypto?.randomUUID !== "function" || typeof globalThis.AbortSignal?.timeout !== "function") return;
    const env = runtime.env;
    if (!isRuntimeTelemetryEnabled(env)) return void 0;
    if (Math.random() >= PARSER_PARSE_SAMPLE_RATE) return void 0;
    return {
      state: getState(),
      runtime,
      environment: getEnvironment(env)
    };
  } catch {
    return;
  }
}
function captureParserParseResult(context, result) {
  if (!context) return;
  try {
    const outcome = summarizeParserParse(result);
    Promise.resolve().then(() => sendParserParseCapture(context, outcome)).catch(() => void 0);
  } catch {
  }
}
function captureParserParseException(context) {
  if (!context) return;
  try {
    Promise.resolve().then(() => sendParserParseCapture(context, { outcome: "threw" })).catch(() => void 0);
  } catch {
  }
}
var PREFIX = "]]>openui:";
var MARKER = /^\]\]>openui:([a-z]+)(?:\?(.*))?$/;
var RETRY = /([^\n])(?=\]\]>openui:content(?:\?|\r?\n|$))/g;
var RETRY_CUT = /[^\n](\]\]>[a-z:]*)$/;
var decode = (s) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, " "));
  } catch {
    return s;
  }
};
function readAttributes(query = "") {
  const out = {};
  for (const pair of query.split("&")) {
    const eq = pair.indexOf("=");
    const key = decode(eq === -1 ? pair : pair.slice(0, eq));
    if (key) out[key] = eq === -1 ? "" : decode(pair.slice(eq + 1));
  }
  return out;
}
function parseMessage(raw, { streaming } = {}) {
  if (!raw.includes("]]>")) {
    const nl = raw.lastIndexOf("\n");
    const last2 = raw.slice(nl + 1);
    return {
      content: streaming && last2 !== "" && PREFIX.startsWith(last2) ? raw.slice(0, Math.max(nl, 0)).replace(/\r$/, "") : raw,
      context: null,
      attributes: {},
      end: false
    };
  }
  let text2 = raw.replace(RETRY, "$1\n");
  const cut = streaming ? RETRY_CUT.exec(text2) : null;
  if (cut && `${PREFIX}content`.startsWith(cut[1])) text2 = text2.slice(0, cut.index + 1);
  const lines = text2.split("\n");
  const last = lines[lines.length - 1];
  const held = streaming && last !== "" && (last.startsWith(PREFIX) || PREFIX.startsWith(last));
  if (held) lines.pop();
  const sections = [{
    kind: null,
    attributes: {},
    lines: []
  }];
  const close = () => {
    const body = sections[sections.length - 1].lines;
    if (body.length) body[body.length - 1] = body[body.length - 1].replace(/\r$/, "");
  };
  let endAt = -1;
  for (const [i, line] of lines.entries()) {
    const match = MARKER.exec(line.replace(/\r$/, ""));
    if (!match) {
      sections[sections.length - 1].lines.push(line);
      continue;
    }
    close();
    if (match[1] === "end") {
      endAt = sections.length - 1;
      if (i === lines.length - 2 && lines[i + 1] === "") break;
      continue;
    }
    sections.push({
      kind: match[1],
      attributes: readAttributes(match[2]),
      lines: []
    });
  }
  if (held) close();
  const kinds = sections.map((s) => s.kind);
  const win = Math.max(0, kinds.lastIndexOf("content"));
  const ctx = kinds.lastIndexOf("context");
  let context = ctx > win ? sections[ctx].lines.join("\n") : null;
  try {
    if (typeof context === "string") context = JSON.parse(context);
  } catch {
  }
  const winner = sections[win];
  const end = endAt >= win;
  return {
    content: winner.lines.join("\n"),
    context,
    attributes: winner.attributes,
    end
  };
}
function isElementNode(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const node = value;
  return node.type === "element" && typeof node.typeName === "string" && typeof node.props === "object" && node.props !== null && typeof node.partial === "boolean";
}
function isRuntimeExpr(node) {
  switch (node.k) {
    case "StateRef":
    case "RuntimeRef":
    case "BinOp":
    case "UnaryOp":
    case "Ternary":
    case "Member":
    case "Index":
    case "Assign":
      return true;
    default:
      return false;
  }
}
var AST_KINDS = /* @__PURE__ */ new Set([
  "Comp",
  "Ref",
  "StateRef",
  "RuntimeRef",
  "BinOp",
  "UnaryOp",
  "Ternary",
  "Member",
  "Index",
  "Assign",
  "Str",
  "Num",
  "Bool",
  "Null",
  "Arr",
  "Obj",
  "Ph"
]);
function isASTNode(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return AST_KINDS.has(value.k);
}
function walkAST(node, visit) {
  const walk2 = (current) => {
    visit(current);
    switch (current.k) {
      case "Comp":
        current.args.forEach(walk2);
        Object.values(current.mappedProps ?? {}).forEach(walk2);
        break;
      case "Arr":
        current.els.forEach(walk2);
        break;
      case "Obj":
        current.entries.forEach(([, value]) => walk2(value));
        break;
      case "BinOp":
        walk2(current.left);
        walk2(current.right);
        break;
      case "UnaryOp":
        walk2(current.operand);
        break;
      case "Ternary":
        walk2(current.cond);
        walk2(current.then);
        walk2(current.else);
        break;
      case "Member":
        walk2(current.obj);
        break;
      case "Index":
        walk2(current.obj);
        walk2(current.index);
        break;
      case "Assign":
        walk2(current.value);
        break;
    }
  };
  walk2(node);
}
function toLiteralAST(value) {
  if (value === null || value === void 0) return { k: "Null" };
  if (typeof value === "string") return {
    k: "Str",
    v: value
  };
  if (typeof value === "number") return {
    k: "Num",
    v: value
  };
  if (typeof value === "boolean") return {
    k: "Bool",
    v: value
  };
  if (Array.isArray(value)) return {
    k: "Arr",
    els: value.map(toLiteralAST)
  };
  if (typeof value === "object") return {
    k: "Obj",
    entries: Object.entries(value).map(([k, v]) => [k, toLiteralAST(v)])
  };
  return { k: "Null" };
}
function literalValue(node) {
  switch (node.k) {
    case "Str":
    case "Num":
    case "Bool":
      return { v: node.v };
    case "Null":
      return { v: null };
    case "Arr": {
      const v = [];
      for (const e of node.els) {
        const lit = literalValue(e);
        if (!lit) return void 0;
        v.push(lit.v);
      }
      return { v };
    }
    case "Obj": {
      const v = {};
      for (const [k, e] of node.entries) {
        const lit = literalValue(e);
        if (!lit) return void 0;
        v[k] = lit.v;
      }
      return { v };
    }
    default:
      return;
  }
}
var SCALAR_TYPEOFS = [
  "string",
  "number",
  "boolean"
];
var NO_PROPS = {};
var NO_REQUIRED = [];
function jsType(value) {
  return Array.isArray(value) ? "array" : typeof value;
}
function refName(s) {
  return typeof s["$ref"] === "string" ? s["$ref"].split("/").pop() : void 0;
}
function isCompositeSchema(s) {
  return "$ref" in s || "anyOf" in s || "oneOf" in s || "allOf" in s;
}
function getScalarTypeInfo(s) {
  if (Array.isArray(s["enum"])) return { enumValues: s["enum"] };
  if ("const" in s) return { enumValues: [s["const"]] };
  switch (s["type"]) {
    case "string":
      return { expectedType: "string" };
    case "number":
    case "integer":
      return { expectedType: "number" };
    case "boolean":
      return { expectedType: "boolean" };
    default:
      return {};
  }
}
function getSchemaDefaultValue(property) {
  if (!property || typeof property !== "object" || Array.isArray(property)) return;
  return property.default;
}
function getTypeFromSchema(property) {
  if (!property || typeof property !== "object" || Array.isArray(property)) return;
  const p = property;
  const ref = refName(p);
  if (ref) return ref;
  const leaf = getScalarTypeInfo(p);
  if (leaf.enumValues) return leaf.enumValues.map((v) => JSON.stringify(v)).join("|");
  if (leaf.expectedType) return leaf.expectedType;
  return typeof p.type === "string" ? p.type : void 0;
}
function buildParamsSignature(component, params) {
  return `${component}(${params.map((p) => {
    const type = getTypeFromSchema(p.schema);
    const marked = p.required ? `${p.name}*` : p.name;
    return type ? `${marked}: ${type}` : marked;
  }).join(", ")})`;
}
function checkTypeMismatch(value, info) {
  const actual = typeof value;
  if (info.enumValues) {
    if (!SCALAR_TYPEOFS.includes(actual)) return null;
    if (info.enumValues.includes(value)) return null;
    return {
      expected: `one of [${info.enumValues.map((v) => JSON.stringify(v)).join(", ")}]`,
      actual: JSON.stringify(value)
    };
  }
  if (info.expectedType && info.expectedType !== actual) return {
    expected: info.expectedType,
    actual: jsType(value)
  };
  return null;
}
function validationMessage(component, path, issue) {
  switch (issue.code) {
    case "type-mismatch":
      return `field "${path}" expects ${issue.expected} but got ${issue.actual}`;
    case "missing-required":
      return `missing required field "${path}"${issue.signature ? ` — signature: ${issue.signature}` : ""}`;
    case "null-required":
      return `required field "${path}" cannot be null${issue.signature ? ` — signature: ${issue.signature}` : ""}`;
    case "unknown-component":
      return `Unknown component "${component}" — not found in catalog or builtins${issue.available?.length ? `. Available components: ${issue.available.join(", ")}` : ""}`;
    case "inline-reserved":
      return `${component}() must be declared as a top-level statement, not used inline as a value`;
    case "excess-args":
      return `${component} takes ${issue.declared} arg(s), got ${issue.got} (${issue.got - issue.declared} excess dropped)`;
    case "unknown-function":
      return `Unknown function "@${component}": not a built-in or action step. The call evaluates to null`;
    case "query-cycle":
      return `Queries ${issue.cycle.join(", ")} read each other's results, so none of them can run first. They do not run`;
    case "no-root":
      if (issue.reason === "not-component") return "root does not evaluate to a component";
      if (issue.reason === "fallback") return `No root statement. Rendering the first statement that calls the root component ${component}`;
      return component ? `No root statement, and no statement calls the root component ${component}` : "No root statement";
  }
}
function pushValidationIssue(ctx, component, path, issue) {
  ctx.errors.push({
    code: issue.code,
    component,
    path,
    message: validationMessage(component, path, issue),
    statementId: ctx.currentStatementId,
    ...issue.code === "no-root" && issue.reason === "fallback" && { severity: "warning" }
  });
}
var INVALID = /* @__PURE__ */ Symbol("invalid");
function resolveInvalidValue(required, defaultValue) {
  if (defaultValue !== void 0) return defaultValue;
  return required ? INVALID : void 0;
}
function validateElementPosition(element, s, component, path, ctx) {
  if (isCompositeSchema(s)) return false;
  if (typeof s["type"] === "string" || Array.isArray(s["enum"]) || "const" in s) {
    pushValidationIssue(ctx, component, path, {
      code: "type-mismatch",
      expected: typeof s["type"] === "string" ? s["type"] : "a literal value",
      actual: `component "${element.typeName}"`
    });
    return true;
  }
  return false;
}
function slotRefNames(s) {
  return (s["anyOf"] ?? s["oneOf"] ?? [s]).map(refName);
}
function isOnlyComponentSlot(s, ctx) {
  const names = slotRefNames(s);
  return names.length > 0 && names.every((n) => n !== void 0 && ctx.cat?.has(n));
}
function validateObjectValue(value, s, component, path, ctx) {
  if (typeof value !== "object" || Array.isArray(value)) {
    pushValidationIssue(ctx, component, path, {
      code: "type-mismatch",
      expected: "object",
      actual: jsType(value)
    });
    return INVALID;
  }
  const obj = value;
  let out;
  const props = s["properties"] && typeof s["properties"] === "object" ? s["properties"] : NO_PROPS;
  const required = Array.isArray(s["required"]) ? s["required"] : NO_REQUIRED;
  let invalid = false;
  if (!ctx.partial) for (const key of required) {
    const present = key in obj;
    if (!present || obj[key] == null) {
      const fallback = getSchemaDefaultValue(props[key]);
      if (fallback !== void 0) {
        (out ??= { ...obj })[key] = fallback;
        continue;
      }
      pushValidationIssue(ctx, component, `${path}/${key}`, { code: present ? "null-required" : "missing-required" });
      invalid = true;
    }
  }
  for (const key of Object.keys(props)) {
    if (!(key in obj)) continue;
    const sub = props[key];
    let next = validateSchemaValue(obj[key], sub, component, `${path}/${key}`, ctx);
    if (next === INVALID) {
      next = resolveInvalidValue(required.includes(key), getSchemaDefaultValue(sub));
      if (next === INVALID) {
        invalid = true;
        continue;
      }
    }
    if (next === obj[key]) continue;
    out ??= { ...obj };
    if (next === void 0) delete out[key];
    else out[key] = next;
  }
  return invalid ? INVALID : out ?? obj;
}
function validateArrayValue(value, s, component, path, ctx) {
  if (!Array.isArray(value)) {
    pushValidationIssue(ctx, component, path, {
      code: "type-mismatch",
      expected: "array",
      actual: jsType(value)
    });
    return INVALID;
  }
  const items = s["items"];
  if (!items || typeof items !== "object" || Array.isArray(items)) return value;
  let out;
  for (let i = 0; i < value.length; i++) {
    const next = validateSchemaValue(value[i], items, component, `${path}/${i}`, ctx);
    if (next !== value[i] && !out) out = value.slice(0, i);
    if (out && next !== INVALID) out.push(next);
  }
  return out ?? value;
}
function validateLeafValue(value, s, component, path, ctx) {
  const leaf = getScalarTypeInfo(s);
  if (leaf.expectedType == null && leaf.enumValues == null) return false;
  if (leaf.enumValues && ctx.partial) return false;
  const mismatch = checkTypeMismatch(value, leaf);
  if (mismatch) {
    pushValidationIssue(ctx, component, path, {
      code: "type-mismatch",
      ...mismatch
    });
    return true;
  }
  return false;
}
function validateSchemaValue(value, schema, component, path, ctx) {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return value;
  const s = schema;
  if (value == null) return value;
  if (isASTNode(value)) return value;
  if (isElementNode(value)) return validateElementPosition(value, s, component, path, ctx) ? INVALID : value;
  if (isCompositeSchema(s)) {
    if (!isOnlyComponentSlot(s, ctx)) return value;
    pushValidationIssue(ctx, component, path, {
      code: "type-mismatch",
      expected: slotRefNames(s).join(" | "),
      actual: Array.isArray(value) ? "array" : typeof value === "object" ? "plain object" : typeof value
    });
    return INVALID;
  }
  const type = s["type"];
  if (type === "object") return validateObjectValue(value, s, component, path, ctx);
  if (type === "array") return validateArrayValue(value, s, component, path, ctx);
  return validateLeafValue(value, s, component, path, ctx) ? INVALID : value;
}
function containsDynamicValue(v) {
  if (v == null || typeof v !== "object") return false;
  if (isASTNode(v)) return true;
  if (Array.isArray(v)) return v.some(containsDynamicValue);
  if (isElementNode(v)) return v.hasDynamicProps ?? Object.values(v.props).some(containsDynamicValue);
  const obj = v;
  if (Array.isArray(obj.steps)) return true;
  return Object.values(obj).some(containsDynamicValue);
}
function withStatementId(el, id) {
  if (el.statementId === void 0 || el.statementId === id) {
    el.statementId = id;
    return el;
  }
  return {
    ...el,
    statementId: id
  };
}
function resolveRef(name, ctx, mode) {
  if (ctx.visited.has(name) || !ctx.syms.has(name)) {
    ctx.unres.push(name);
    return mode === "expr" ? {
      k: "Ph",
      n: name
    } : null;
  }
  const target = ctx.syms.get(name);
  ctx.unreached?.delete(name);
  if (target.k === "Comp" && isReservedCall(target.name)) return {
    k: "RuntimeRef",
    n: name,
    refType: target.name === RESERVED_CALLS.Mutation ? "mutation" : "query"
  };
  const key = `${mode}:${name}`;
  const memo = ctx.memo ??= /* @__PURE__ */ new Map();
  if (memo.has(key)) return memo.get(key);
  ctx.visited.add(name);
  try {
    return withStatement(ctx, name, () => {
      const unresBefore = ctx.unres.length;
      let value = mode === "value" ? materializeValue(target, ctx) : materializeExpr(target, ctx);
      if (mode === "value" && isElementNode(value)) value = withStatementId(value, name);
      if (ctx.unres.length === unresBefore) memo.set(key, value);
      return value;
    });
  } finally {
    ctx.visited.delete(name);
  }
}
function withStatement(ctx, id, fn) {
  const prev = ctx.currentStatementId;
  ctx.currentStatementId = id;
  try {
    return fn();
  } finally {
    ctx.currentStatementId = prev;
  }
}
function isRuntimeCall(name, ctx) {
  return getCallDefs(ctx.cat).has(name) || isReservedCall(name);
}
function nameArgs(args, params) {
  const named3 = {};
  for (let i = 0; i < params.length && i < args.length; i++) named3[params[i].name] = args[i];
  return named3;
}
function mapCallArgs(name, args, def, ctx) {
  const { params } = def;
  if (args.length > params.length) pushValidationIssue(ctx, name, "", {
    code: "excess-args",
    declared: params.length,
    got: args.length
  });
  const mapped = nameArgs(args, params);
  let invalid = false;
  const errorsBefore = ctx.errors.length;
  for (const p of params) {
    const arg = mapped[p.name];
    const lit = arg ? literalValue(arg) : { v: void 0 };
    if (!lit) continue;
    if (lit.v == null) {
      if (!p.required || p.defaultValue !== void 0) continue;
      pushValidationIssue(ctx, name, `/${p.name}`, {
        code: arg ? "null-required" : "missing-required",
        signature: buildParamsSignature(name, params)
      });
      invalid = true;
      continue;
    }
    let next = validateSchemaValue(lit.v, p.schema, name, `/${p.name}`, ctx);
    if (next === INVALID) next = resolveInvalidValue(p.required, p.defaultValue);
    if (next === INVALID) invalid = true;
    else if (next === void 0) delete mapped[p.name];
    else if (next !== lit.v) mapped[p.name] = toLiteralAST(next);
  }
  if (def.kind === "action" && ctx.errors.length > errorsBefore) invalid = true;
  return invalid ? null : mapped;
}
function materializeCall(node, ctx, materializeArg) {
  const args = node.args.map(materializeArg);
  const def = getCallDefs(ctx.cat).get(node.name);
  if (!def || def.lazy) return {
    ...node,
    args
  };
  const mappedProps = def.builtin ? nameArgs(args, def.params) : mapCallArgs(node.name, args, def, ctx);
  if (mappedProps) return {
    ...node,
    args,
    mappedProps
  };
  return def.kind === "action" ? {
    k: "Comp",
    name: "Action",
    args: [{
      k: "Arr",
      els: []
    }]
  } : { k: "Null" };
}
function materializeLazyBuiltin(node, ctx, scopedRefs) {
  const def = getCallDefs(ctx.cat).get(node.name);
  if (def?.kind !== "function" || !def.lazy || node.args.length < 3) return null;
  const varArg = node.args[1];
  const varName = varArg.k === "Ref" ? varArg.n : varArg.k === "Str" ? varArg.v : null;
  if (!varName) return null;
  const nextScopedRefs = new Set(scopedRefs);
  nextScopedRefs.add(varName);
  const recursedArgs = node.args.map((a, i) => i === 1 ? a : materializeExprInternal(a, ctx, nextScopedRefs));
  return {
    ...node,
    args: recursedArgs
  };
}
function materializeExprInternal(node, ctx, scopedRefs) {
  switch (node.k) {
    case "Ref":
      return scopedRefs.has(node.n) ? node : resolveRef(node.n, ctx, "expr");
    case "Ph":
      return node;
    case "Comp": {
      if (node.fn && !isRuntimeCall(node.name, ctx)) {
        pushValidationIssue(ctx, node.name, "", { code: "unknown-function" });
        return { k: "Null" };
      }
      const lazy = materializeLazyBuiltin(node, ctx, scopedRefs);
      if (lazy) return lazy;
      if (isRuntimeCall(node.name, ctx)) return materializeCall(node, ctx, (a) => materializeExprInternal(a, ctx, scopedRefs));
      const recursedArgs = node.args.map((a) => materializeExprInternal(a, ctx, scopedRefs));
      const def = ctx.cat?.get(node.name);
      if (def) {
        const mappedProps = {};
        for (let i = 0; i < def.params.length && i < recursedArgs.length; i++) mappedProps[def.params[i].name] = recursedArgs[i];
        return {
          ...node,
          args: recursedArgs,
          mappedProps
        };
      }
      pushValidationIssue(ctx, node.name, "", {
        code: "unknown-component",
        available: ctx.cat && [...ctx.cat.keys()]
      });
      return {
        ...node,
        args: recursedArgs
      };
    }
    case "Arr":
      return {
        ...node,
        els: node.els.map((e) => materializeExprInternal(e, ctx, scopedRefs))
      };
    case "Obj":
      return {
        ...node,
        entries: node.entries.map(([k, v]) => [k, materializeExprInternal(v, ctx, scopedRefs)])
      };
    case "BinOp":
      return {
        ...node,
        left: materializeExprInternal(node.left, ctx, scopedRefs),
        right: materializeExprInternal(node.right, ctx, scopedRefs)
      };
    case "UnaryOp":
      return {
        ...node,
        operand: materializeExprInternal(node.operand, ctx, scopedRefs)
      };
    case "Ternary":
      return {
        ...node,
        cond: materializeExprInternal(node.cond, ctx, scopedRefs),
        then: materializeExprInternal(node.then, ctx, scopedRefs),
        else: materializeExprInternal(node.else, ctx, scopedRefs)
      };
    case "Member":
      return {
        ...node,
        obj: materializeExprInternal(node.obj, ctx, scopedRefs)
      };
    case "Index":
      return {
        ...node,
        obj: materializeExprInternal(node.obj, ctx, scopedRefs),
        index: materializeExprInternal(node.index, ctx, scopedRefs)
      };
    case "Assign":
      return {
        ...node,
        value: materializeExprInternal(node.value, ctx, scopedRefs)
      };
    default:
      return node;
  }
}
function materializeExpr(node, ctx) {
  return materializeExprInternal(node, ctx, /* @__PURE__ */ new Set());
}
function materializeValue(node, ctx) {
  switch (node.k) {
    case "Ref":
      return resolveRef(node.n, ctx, "value");
    case "Str":
      return node.v;
    case "Num":
      return node.v;
    case "Bool":
      return node.v;
    case "Null":
      return null;
    case "Ph":
      return null;
    case "Arr": {
      const items = [];
      for (const e of node.els) {
        if (e.k === "Ph") continue;
        const value = materializeValue(e, ctx);
        if (value === null && (e.k === "Comp" || e.k === "Ref")) continue;
        items.push(value);
      }
      return items;
    }
    case "Obj": {
      const o = {};
      for (const [k, v] of node.entries) o[k] = materializeValue(v, ctx);
      return o;
    }
    case "Comp": {
      const { name, args } = node;
      if (node.fn && !isRuntimeCall(name, ctx)) {
        pushValidationIssue(ctx, name, "", { code: "unknown-function" });
        return null;
      }
      if (isReservedCall(name)) {
        pushValidationIssue(ctx, name, "", { code: "inline-reserved" });
        return null;
      }
      if (isRuntimeCall(name, ctx)) {
        const lazy = materializeLazyBuiltin(node, ctx, /* @__PURE__ */ new Set());
        if (lazy) return lazy;
        return materializeCall(node, ctx, (a) => materializeExpr(a, ctx));
      }
      const def = ctx.cat?.get(name);
      const props = {};
      if (def) {
        let dropComponent = false;
        for (let i = 0; i < def.params.length && i < args.length; i++) {
          const param = def.params[i];
          const value = materializeValue(args[i], ctx);
          props[param.name] = value;
          if (param.schema === void 0) continue;
          let next = validateSchemaValue(value, param.schema, name, `/${param.name}`, ctx);
          if (next === INVALID) {
            next = resolveInvalidValue(param.required, param.defaultValue);
            if (next === INVALID) dropComponent = true;
            else if (next === void 0) delete props[param.name];
          }
          if (next !== INVALID && next !== void 0) props[param.name] = next;
        }
        if (args.length > def.params.length) pushValidationIssue(ctx, name, "", {
          code: "excess-args",
          declared: def.params.length,
          got: args.length
        });
        const missingRequired = def.params.filter((p) => p.required && (!(p.name in props) || props[p.name] === null));
        if (missingRequired.length) {
          const stillInvalid = missingRequired.filter((p) => {
            if (p.defaultValue !== void 0) {
              props[p.name] = p.defaultValue;
              return false;
            }
            return true;
          });
          if (stillInvalid.length) {
            for (const p of stillInvalid) pushValidationIssue(ctx, name, `/${p.name}`, {
              code: p.name in props ? "null-required" : "missing-required",
              signature: buildParamsSignature(name, def.params)
            });
            return null;
          }
        }
        if (dropComponent) return null;
      } else {
        pushValidationIssue(ctx, name, "", {
          code: "unknown-component",
          available: ctx.cat && [...ctx.cat.keys()]
        });
        return null;
      }
      const hasDynamicProps = Object.values(props).some((v) => containsDynamicValue(v));
      return {
        type: "element",
        typeName: name,
        props,
        partial: ctx.partial,
        hasDynamicProps,
        ...node.componentId ? { componentId: node.componentId } : {}
      };
    }
    default:
      if (isRuntimeExpr(node)) return materializeExpr(node, ctx);
      return node;
  }
}
function evaluatePropCore(value, context, schemaCtx, reactiveSchema, callbacks) {
  const result = evaluatePropValue$1(value, context, schemaCtx, reactiveSchema, callbacks);
  return isActionPlan(result) ? ownSteps(result) : result;
}
function evaluatePropValue$1(value, context, schemaCtx, reactiveSchema, callbacks) {
  if (value == null) return value;
  if (typeof value !== "object") return value;
  if (isReactiveAssign(value)) return reactiveSchema && isReactiveSchema(reactiveSchema) ? value : context.getState(value.target) ?? null;
  if (isASTNode(value)) {
    if (value.k === "StateRef" && reactiveSchema && isReactiveSchema(reactiveSchema)) return {
      __reactive: "assign",
      target: value.n,
      expr: {
        k: "StateRef",
        n: "$value"
      }
    };
    const result = evaluate(value, context, schemaCtx);
    if (isElementNode(result)) return callbacks.recurseElement(result);
    if (Array.isArray(result)) return result.map((item) => isElementNode(item) ? callbacks.recurseElement(item) : item);
    if (isReactiveAssign(result) && !(reactiveSchema && isReactiveSchema(reactiveSchema))) return context.getState(result.target) ?? null;
    return result;
  }
  if (typeof value === "string" && reactiveSchema && isReactiveSchema(reactiveSchema)) return value;
  if (Array.isArray(value)) return value.map((v) => callbacks.recurse(v, reactiveSchema));
  if (isElementNode(value)) return callbacks.recurseElement(value);
  if (isActionPlan(value)) return value;
  const obj = value;
  let needsEval = false;
  for (const val of Object.values(obj)) if (typeof val === "object" && val !== null) {
    needsEval = true;
    break;
  }
  if (needsEval) {
    const result = {};
    for (const [k, v] of Object.entries(obj)) result[k] = callbacks.recurse(v, reactiveSchema);
    return result;
  }
  return value;
}
function isReactiveAssign(value) {
  return typeof value === "object" && value !== null && value.__reactive === "assign";
}
function evaluate(node, context, schemaCtx) {
  switch (node.k) {
    case "Str":
      return node.v;
    case "Num":
      return node.v;
    case "Bool":
      return node.v;
    case "Null":
      return null;
    case "Ph":
      return null;
    case "StateRef":
      return context.extraScope?.[node.n] ?? context.getState(node.n);
    case "Ref":
    case "RuntimeRef":
      return context.resolveRef(node.n);
    case "Arr":
      return node.els.map((el) => evaluate(el, context));
    case "Obj":
      return Object.fromEntries(node.entries.map(([k, v]) => [k, evaluate(v, context)]));
    case "Comp": {
      const builtin = BUILTINS[node.name];
      if (builtin) {
        if (builtin.lazy) return evaluateLazyBuiltin(node.name, node.args, context, schemaCtx);
        return builtin.fn(evaluateArgs(node, context));
      }
      if (isStep(node.name)) return evaluateActionCall(node, context);
      const fns = context.functions;
      if (fns && Object.prototype.hasOwnProperty.call(fns, node.name)) return callFunction(node.name, fns[node.name], node, context);
      const acts = context.actions;
      if (acts && Object.prototype.hasOwnProperty.call(acts, node.name)) {
        const def = acts[node.name];
        const args = callArgs(node, context, def.params);
        if (missesRequired(args, def.params)) return { steps: [] };
        const params = checkValue(args, def.params, node.name, "", context, true);
        if (params === INVALID) return { steps: [] };
        const step2 = {
          type: "custom_action",
          name: node.name,
          params
        };
        customSteps.add(step2);
        return { steps: [step2] };
      }
      if (node.mappedProps) {
        const def = schemaCtx?.library.components[node.name];
        const props = {};
        for (const [key, val] of Object.entries(node.mappedProps)) {
          const propSchema = def?.props?.shape?.[key];
          if (val.k === "StateRef" && propSchema && isReactiveSchema(propSchema)) props[key] = {
            __reactive: "assign",
            target: val.n,
            expr: {
              k: "StateRef",
              n: "$value"
            }
          };
          else if (val.k === "StateRef") props[key] = schemaCtx ? context.getState(val.n) : val;
          else props[key] = evaluate(val, context, schemaCtx);
        }
        const result = {
          type: "element",
          typeName: node.name,
          props,
          partial: false,
          hasDynamicProps: true,
          ...node.componentId ? { componentId: node.componentId } : {}
        };
        if (schemaCtx) {
          for (const [key, val] of Object.entries(props)) if (isElementNode(val)) props[key] = evaluateElementInline(val, context, schemaCtx);
          else if (Array.isArray(val)) props[key] = val.map((item) => isElementNode(item) ? evaluateElementInline(item, context, schemaCtx) : item);
        }
        return result;
      }
      console.warn(`[openui] Unexpected unmapped Comp node: ${node.name}`);
      return null;
    }
    case "BinOp": {
      if (node.op === "&&") {
        const left2 = evaluate(node.left, context);
        return left2 ? evaluate(node.right, context) : left2;
      }
      if (node.op === "||") {
        const left2 = evaluate(node.left, context);
        return left2 ? left2 : evaluate(node.right, context);
      }
      const left = evaluate(node.left, context);
      const right = evaluate(node.right, context);
      switch (node.op) {
        case "+":
          if (typeof left === "string" || typeof right === "string") return String(left ?? "") + String(right ?? "");
          return toNumber(left) + toNumber(right);
        case "-":
          return toNumber(left) - toNumber(right);
        case "*":
          return toNumber(left) * toNumber(right);
        case "/":
          return toNumber(right) === 0 ? 0 : toNumber(left) / toNumber(right);
        case "%":
          return toNumber(right) === 0 ? 0 : toNumber(left) % toNumber(right);
        case "==":
          return left == right;
        case "!=":
          return left != right;
        case ">":
          return toNumber(left) > toNumber(right);
        case "<":
          return toNumber(left) < toNumber(right);
        case ">=":
          return toNumber(left) >= toNumber(right);
        case "<=":
          return toNumber(left) <= toNumber(right);
        default:
          return null;
      }
    }
    case "UnaryOp":
      if (node.op === "!") return !evaluate(node.operand, context);
      if (node.op === "-") return -toNumber(evaluate(node.operand, context));
      return null;
    case "Ternary":
      return evaluate(node.cond, context) ? evaluate(node.then, context) : evaluate(node.else, context);
    case "Member": {
      const obj = evaluate(node.obj, context);
      if (obj == null) return null;
      if (Array.isArray(obj)) {
        if (node.field === "length") return obj.length;
        return obj.map((item) => item?.[node.field] ?? null);
      }
      return obj[node.field];
    }
    case "Index": {
      const obj = evaluate(node.obj, context);
      const idx = evaluate(node.index, context);
      if (obj == null || idx == null) return null;
      if (Array.isArray(obj)) return obj[toNumber(idx)];
      return obj[String(idx)];
    }
    case "Assign":
      return {
        __reactive: "assign",
        target: node.target,
        expr: node.value
      };
  }
}
function evaluateElementInline(el, context, schemaCtx) {
  if (el.hasDynamicProps === false) return el;
  const def = schemaCtx.library.components[el.typeName];
  const evaluated = {};
  for (const [key, value] of Object.entries(el.props)) {
    const propSchema = def?.props?.shape?.[key];
    evaluated[key] = evaluatePropInline(value, context, schemaCtx, propSchema);
  }
  return {
    ...el,
    props: evaluated
  };
}
function evaluatePropInline(value, context, schemaCtx, reactiveSchema) {
  return evaluatePropCore(value, context, schemaCtx, reactiveSchema, {
    recurseElement: (el) => evaluateElementInline(el, context, schemaCtx),
    recurse: (v, rs) => evaluatePropInline(v, context, schemaCtx, rs)
  });
}
function evaluateArgs(node, context, params = BUILTIN_CALLS.get(node.name)?.params ?? []) {
  const named3 = node.mappedProps ?? nameArgs(node.args, params);
  const args = {};
  for (const key in named3) args[key] = evaluate(named3[key], context);
  return args;
}
function callArgs(node, context, params) {
  const args = evaluateArgs(node, context, Object.keys(params.properties ?? {}).map((name) => ({
    name,
    required: false
  })));
  for (const key in args) if (args[key] === null && !params.required?.includes(key)) delete args[key];
  return args;
}
function checkValue(value, schema, name, path, context, strict = false) {
  const ctx = {
    errors: [],
    partial: false
  };
  const checked = validateSchemaValue(value, schema, name, path, ctx);
  for (const e of ctx.errors) context.reportError?.(`@${name}: ${e.message}`);
  return strict && ctx.errors.length > 0 ? INVALID : checked;
}
function missesRequired(args, params) {
  return !!params.required?.some((key) => args[key] == null && getSchemaDefaultValue(params.properties?.[key]) === void 0);
}
function callFunction(name, def, node, context) {
  const raw = callArgs(node, context, def.params);
  if (missesRequired(raw, def.params)) return null;
  const args = checkValue(raw, def.params, name, "", context);
  if (args === INVALID) return null;
  let result;
  try {
    result = def.fn(args);
  } catch (e) {
    context.reportError?.(`@${name} threw: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
  if (!def.returns) return result;
  const checked = checkValue(result, def.returns, name, "/returns", context);
  return checked === INVALID ? null : checked ?? null;
}
function isActionPlan(value) {
  return typeof value === "object" && value !== null && Array.isArray(value.steps);
}
function flattenPlans(values) {
  return ownSteps({ steps: values.flatMap((v) => {
    if (isActionPlan(v)) return v.steps;
    return v != null && typeof v === "object" && "type" in v ? [v] : [];
  }) });
}
var customSteps = /* @__PURE__ */ new WeakSet();
function ownSteps(plan) {
  const own = (s) => s?.type !== "custom_action" || customSteps.has(s);
  return plan.steps.every(own) ? plan : {
    ...plan,
    steps: plan.steps.filter(own)
  };
}
var planParts = /* @__PURE__ */ new WeakMap();
var partsOf = (plan) => planParts.get(plan) ?? [{ steps: plan.steps }];
function* stepsInOrder(plan) {
  for (const part of partsOf(plan)) if ("choice" in part) yield* stepsInOrder(part.choose());
  else yield* part.steps;
}
var WRITES = /* @__PURE__ */ new Set([
  ACTION_STEPS.Set,
  ACTION_STEPS.Reset,
  ACTION_STEPS.Run
]);
var writes = (plan) => plan.steps.some((s) => WRITES.has(s?.type));
function evaluateActionList(listNode, context, written) {
  if (listNode?.k !== "Arr") {
    const list2 = listNode ? evaluate(listNode, context) : [];
    return flattenPlans(Array.isArray(list2) ? list2 : []);
  }
  const values = [];
  const parts = [];
  for (const el of listNode.els) {
    const value = el.k === "Comp" && el.name === "Action" ? evaluateActionList(el.args[0], context, written) : evaluate(el, context);
    values.push(value);
    if (el.k !== "Comp" && written) parts.push({
      choice: el,
      choose: () => flattenPlans([evaluate(el, context)])
    });
    else if (isActionPlan(value)) parts.push(...partsOf(value));
    else parts.push({ steps: flattenPlans([value]).steps });
    written ||= isActionPlan(value) ? writes(value) : false;
  }
  const plan = flattenPlans(values);
  if (parts.some((part) => "choice" in part)) planParts.set(plan, parts);
  return plan;
}
function evaluateActionCall(node, context) {
  const { name, args } = node;
  if (name === "Action") return evaluateActionList(args[0], context, false);
  const def = BUILTIN_STEPS[name];
  const step2 = def.step ? def.step(evaluateArgs(node, context)) : evaluateLazyStep(name, args);
  return { steps: step2 ? [step2] : [] };
}
function evaluateLazyStep(name, args) {
  switch (name) {
    case "Run": {
      const refNode = args[0];
      if (refNode?.k !== "RuntimeRef") return null;
      return {
        type: ACTION_STEPS.Run,
        statementId: refNode.n,
        refType: refNode.refType
      };
    }
    case "Set":
      if (args.length < 2 || args[0].k !== "StateRef") return null;
      return {
        type: ACTION_STEPS.Set,
        target: args[0].n,
        valueAST: args[1]
      };
    case "Reset": {
      const targets = args.filter((a) => a.k === "StateRef").map((a) => a.n);
      if (targets.length === 0) return null;
      return {
        type: ACTION_STEPS.Reset,
        targets
      };
    }
    default:
      return null;
  }
}
function loopVariable(arg) {
  return arg?.k === "Ref" ? arg.n : arg?.k === "Str" ? arg.v : null;
}
function substituteRef(node, varName, value) {
  switch (node.k) {
    case "Ref":
      return node.n === varName ? toLiteralAST(value) : node;
    case "Member":
      if (isASTNode(node.obj)) {
        const subObj = substituteRef(node.obj, varName, value);
        if (subObj.k === "Obj") {
          const entry = subObj.entries.find(([k]) => k === node.field);
          if (entry) return entry[1];
        }
        return {
          ...node,
          obj: subObj
        };
      }
      return node;
    case "Index":
      return {
        ...node,
        obj: isASTNode(node.obj) ? substituteRef(node.obj, varName, value) : node.obj,
        index: isASTNode(node.index) ? substituteRef(node.index, varName, value) : node.index
      };
    case "BinOp":
      return {
        ...node,
        left: substituteRef(node.left, varName, value),
        right: substituteRef(node.right, varName, value)
      };
    case "UnaryOp":
      return {
        ...node,
        operand: substituteRef(node.operand, varName, value)
      };
    case "Ternary":
      return {
        ...node,
        cond: substituteRef(node.cond, varName, value),
        then: substituteRef(node.then, varName, value),
        else: substituteRef(node.else, varName, value)
      };
    case "Arr":
      return {
        ...node,
        els: node.els.map((e) => substituteRef(e, varName, value))
      };
    case "Obj":
      return {
        ...node,
        entries: node.entries.map(([k, v]) => [k, substituteRef(v, varName, value)])
      };
    case "Comp": {
      const sub = (a) => substituteRef(a, varName, value);
      if (node.name === "Each" && loopVariable(node.args[1]) === varName) return {
        ...node,
        args: node.args.map((a, i) => i === 0 ? sub(a) : a)
      };
      const result = {
        ...node,
        args: node.args.map(sub)
      };
      if (node.mappedProps) result.mappedProps = mapValues(node.mappedProps, sub);
      return result;
    }
    case "Assign":
      return {
        ...node,
        value: substituteRef(node.value, varName, value)
      };
    default:
      return node;
  }
}
function mapValues(record, fn) {
  const out = {};
  for (const key in record) out[key] = fn(record[key]);
  return out;
}
function evaluateLazyBuiltin(name, args, context, schemaCtx) {
  if (name === "Each") {
    if (args.length < 3) return [];
    const arr = evaluate(args[0], context);
    if (!Array.isArray(arr)) return [];
    const varName = loopVariable(args[1]);
    if (!varName) return [];
    const template = args[2];
    return arr.map((item, _idx) => {
      const substituted = substituteRef(template, varName, item);
      const childCtx = {
        ...context,
        resolveRef: (refName2) => {
          if (refName2 === varName) return item;
          return context.resolveRef(refName2);
        }
      };
      const result = evaluate(substituted, childCtx, schemaCtx);
      if (schemaCtx && isElementNode(result)) return evaluateElementInline(result, childCtx, schemaCtx);
      return result;
    });
  }
  return null;
}
var PREC_TERNARY = 1;
var PREC_OR = 2;
var PREC_AND = 3;
var PREC_EQ = 4;
var PREC_CMP = 5;
var PREC_ADD = 6;
var PREC_MUL = 7;
var PREC_UNARY = 8;
var PREC_MEMBER = 9;
function parseExpression(tokens) {
  let pos = 0;
  const cur = () => tokens[pos] ?? { t: 13 };
  const adv = () => {
    const tok = cur();
    pos++;
    return tok;
  };
  const eat = (kind) => {
    if (cur().t === kind) pos++;
  };
  function getInfixPrec(tok) {
    switch (tok.t) {
      case 34:
        return PREC_TERNARY;
      case 32:
        return PREC_OR;
      case 31:
        return PREC_AND;
      case 25:
      case 26:
        return PREC_EQ;
      case 27:
      case 28:
      case 29:
      case 30:
        return PREC_CMP;
      case 20:
      case 21:
        return PREC_ADD;
      case 22:
      case 23:
      case 24:
        return PREC_MUL;
      case 19:
      case 3:
        return PREC_MEMBER;
      default:
        return 0;
    }
  }
  function parseExpr(minPrec = 0) {
    let left = parsePrefix();
    while (getInfixPrec(cur()) > minPrec) left = parseInfix(left);
    return left;
  }
  function parsePrefix() {
    const tok = cur();
    if (tok.t === 14) {
      adv();
      return {
        k: "Str",
        v: tok.v
      };
    }
    if (tok.t === 15) {
      adv();
      return {
        k: "Num",
        v: tok.v
      };
    }
    if (tok.t === 10) {
      adv();
      return {
        k: "Bool",
        v: true
      };
    }
    if (tok.t === 11) {
      adv();
      return {
        k: "Bool",
        v: false
      };
    }
    if (tok.t === 12) {
      adv();
      return { k: "Null" };
    }
    if (tok.t === 3) return parseArr();
    if (tok.t === 5) return parseObj();
    if (tok.t === 18) {
      const name = tok.v;
      adv();
      if (cur().t === 9) {
        adv();
        return {
          k: "Assign",
          target: name,
          value: parseExpr(0)
        };
      }
      return {
        k: "StateRef",
        n: name
      };
    }
    if (tok.t === 17) {
      const name = tok.v;
      if (tokens[pos + 1]?.t === 1 && (!isBuiltin(name) || name === "Action")) return parseComp();
      adv();
      return {
        k: "Ref",
        n: name
      };
    }
    if (tok.t === 35) {
      if (tokens[pos + 1]?.t === 1) {
        const call = parseComp();
        if (call.k === "Comp" && !isBuiltin(call.name)) call.fn = true;
        return call;
      }
      adv();
      return {
        k: "Ref",
        n: tok.v
      };
    }
    if (tok.t === 16) {
      adv();
      return {
        k: "Ref",
        n: tok.v
      };
    }
    if (tok.t === 33) {
      adv();
      return {
        k: "UnaryOp",
        op: "!",
        operand: parseExpr(PREC_UNARY)
      };
    }
    if (tok.t === 21) {
      adv();
      return {
        k: "UnaryOp",
        op: "-",
        operand: parseExpr(PREC_UNARY)
      };
    }
    if (tok.t === 1) {
      adv();
      const inner = parseExpr(0);
      eat(2);
      return inner;
    }
    adv();
    return { k: "Null" };
  }
  function parseInfix(left) {
    const tok = cur();
    if (tok.t === 20) {
      adv();
      return {
        k: "BinOp",
        op: "+",
        left,
        right: parseExpr(PREC_ADD)
      };
    }
    if (tok.t === 21) {
      adv();
      return {
        k: "BinOp",
        op: "-",
        left,
        right: parseExpr(PREC_ADD)
      };
    }
    if (tok.t === 22) {
      adv();
      return {
        k: "BinOp",
        op: "*",
        left,
        right: parseExpr(PREC_MUL)
      };
    }
    if (tok.t === 23) {
      adv();
      return {
        k: "BinOp",
        op: "/",
        left,
        right: parseExpr(PREC_MUL)
      };
    }
    if (tok.t === 24) {
      adv();
      return {
        k: "BinOp",
        op: "%",
        left,
        right: parseExpr(PREC_MUL)
      };
    }
    if (tok.t === 25) {
      adv();
      return {
        k: "BinOp",
        op: "==",
        left,
        right: parseExpr(PREC_EQ)
      };
    }
    if (tok.t === 26) {
      adv();
      return {
        k: "BinOp",
        op: "!=",
        left,
        right: parseExpr(PREC_EQ)
      };
    }
    if (tok.t === 27) {
      adv();
      return {
        k: "BinOp",
        op: ">",
        left,
        right: parseExpr(PREC_CMP)
      };
    }
    if (tok.t === 28) {
      adv();
      return {
        k: "BinOp",
        op: "<",
        left,
        right: parseExpr(PREC_CMP)
      };
    }
    if (tok.t === 29) {
      adv();
      return {
        k: "BinOp",
        op: ">=",
        left,
        right: parseExpr(PREC_CMP)
      };
    }
    if (tok.t === 30) {
      adv();
      return {
        k: "BinOp",
        op: "<=",
        left,
        right: parseExpr(PREC_CMP)
      };
    }
    if (tok.t === 31) {
      adv();
      return {
        k: "BinOp",
        op: "&&",
        left,
        right: parseExpr(PREC_AND)
      };
    }
    if (tok.t === 32) {
      adv();
      return {
        k: "BinOp",
        op: "||",
        left,
        right: parseExpr(PREC_OR)
      };
    }
    if (tok.t === 34) {
      adv();
      const then = parseExpr(0);
      eat(8);
      return {
        k: "Ternary",
        cond: left,
        then,
        else: parseExpr(0)
      };
    }
    if (tok.t === 19) {
      adv();
      const fieldTok = cur();
      return {
        k: "Member",
        obj: left,
        field: fieldTok.t === 16 || fieldTok.t === 17 || fieldTok.t === 14 || fieldTok.t === 15 ? (adv(), String(fieldTok.v)) : fieldTok.t === 18 ? (adv(), fieldTok.v.replace(/^\$/, "")) : (adv(), "?")
      };
    }
    if (tok.t === 3) {
      adv();
      const index = parseExpr(0);
      eat(4);
      return {
        k: "Index",
        obj: left,
        index
      };
    }
    return left;
  }
  function parseComp() {
    const name = cur().v;
    adv();
    eat(1);
    const args = [];
    while (cur().t !== 2 && cur().t !== 13) {
      args.push(parseExpr(0));
      if (cur().t === 7) adv();
    }
    eat(2);
    return {
      k: "Comp",
      name,
      args
    };
  }
  function parseArr() {
    adv();
    const els = [];
    while (cur().t !== 4 && cur().t !== 13) {
      els.push(parseExpr(0));
      if (cur().t === 7) adv();
    }
    eat(4);
    return {
      k: "Arr",
      els
    };
  }
  function parseObj() {
    adv();
    const entries = [];
    while (cur().t !== 6 && cur().t !== 13) {
      const kt = cur();
      const key = kt.t === 16 || kt.t === 14 || kt.t === 17 || kt.t === 15 ? (adv(), String(kt.v)) : kt.t === 18 ? (adv(), kt.v.replace(/^\$/, "")) : (adv(), "?");
      eat(8);
      entries.push([key, parseExpr(0)]);
      if (cur().t === 7) adv();
    }
    eat(6);
    return {
      k: "Obj",
      entries
    };
  }
  return parseExpr(0);
}
function tokenize(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    while (i < n && (src[i] === " " || src[i] === "	" || src[i] === "\r")) i++;
    if (i >= n) break;
    const c = src[i];
    if (c === "\n") {
      tokens.push({
        t: 0,
        start: i
      });
      i++;
      continue;
    }
    if (c === "(") {
      tokens.push({ t: 1 });
      i++;
      continue;
    }
    if (c === ")") {
      tokens.push({ t: 2 });
      i++;
      continue;
    }
    if (c === "[") {
      tokens.push({ t: 3 });
      i++;
      continue;
    }
    if (c === "]") {
      tokens.push({ t: 4 });
      i++;
      continue;
    }
    if (c === "{") {
      tokens.push({ t: 5 });
      i++;
      continue;
    }
    if (c === "}") {
      tokens.push({ t: 6 });
      i++;
      continue;
    }
    if (c === ",") {
      tokens.push({ t: 7 });
      i++;
      continue;
    }
    if (c === ":") {
      tokens.push({ t: 8 });
      i++;
      continue;
    }
    if (c === "=") {
      if (i + 1 < n && src[i + 1] === "=") {
        tokens.push({ t: 25 });
        i += 2;
      } else {
        tokens.push({ t: 9 });
        i++;
      }
      continue;
    }
    if (c === "!") {
      if (i + 1 < n && src[i + 1] === "=") {
        tokens.push({ t: 26 });
        i += 2;
      } else {
        tokens.push({ t: 33 });
        i++;
      }
      continue;
    }
    if (c === ">") {
      if (i + 1 < n && src[i + 1] === "=") {
        tokens.push({ t: 29 });
        i += 2;
      } else {
        tokens.push({ t: 27 });
        i++;
      }
      continue;
    }
    if (c === "<") {
      if (i + 1 < n && src[i + 1] === "=") {
        tokens.push({ t: 30 });
        i += 2;
      } else {
        tokens.push({ t: 28 });
        i++;
      }
      continue;
    }
    if (c === "&") {
      if (i + 1 < n && src[i + 1] === "&") {
        tokens.push({ t: 31 });
        i += 2;
      } else {
        tokens.push({ t: 31 });
        i++;
      }
      continue;
    }
    if (c === "|") {
      if (i + 1 < n && src[i + 1] === "|") {
        tokens.push({ t: 32 });
        i += 2;
      } else {
        tokens.push({ t: 32 });
        i++;
      }
      continue;
    }
    if (c === ".") {
      tokens.push({ t: 19 });
      i++;
      continue;
    }
    if (c === "?") {
      tokens.push({ t: 34 });
      i++;
      continue;
    }
    if (c === "+") {
      tokens.push({ t: 20 });
      i++;
      continue;
    }
    if (c === "*") {
      tokens.push({ t: 22 });
      i++;
      continue;
    }
    if (c === "#" || c === "/" && src[i + 1] === "/") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/") {
      tokens.push({ t: 23 });
      i++;
      continue;
    }
    if (c === "%") {
      tokens.push({ t: 24 });
      i++;
      continue;
    }
    if (c === '"') {
      const start = i;
      i++;
      let isClosed = false;
      while (i < n) if (src[i] === "\\") i += 2;
      else if (src[i] === '"') {
        i++;
        isClosed = true;
        break;
      } else i++;
      const rawString = src.slice(start, i);
      try {
        const validJsonString = isClosed ? rawString : rawString + '"';
        tokens.push({
          t: 14,
          v: JSON.parse(validJsonString)
        });
      } catch {
        const stripped = rawString.replace(/^"|"$/g, "");
        tokens.push({
          t: 14,
          v: stripped
        });
      }
      continue;
    }
    if (c === "'") {
      i++;
      let result = "";
      while (i < n) if (src[i] === "\\") {
        i++;
        if (i < n) {
          const esc = src[i];
          if (esc === "'") result += "'";
          else if (esc === "\\") result += "\\";
          else if (esc === "n") result += "\n";
          else if (esc === "t") result += "	";
          else result += esc;
          i++;
        }
      } else if (src[i] === "'") {
        i++;
        break;
      } else {
        result += src[i];
        i++;
      }
      tokens.push({
        t: 14,
        v: result
      });
      continue;
    }
    if (c === "-") {
      const prev = tokens.length > 0 ? tokens[tokens.length - 1] : null;
      if (!(prev != null && (prev.t === 15 || prev.t === 14 || prev.t === 16 || prev.t === 17 || prev.t === 2 || prev.t === 4 || prev.t === 10 || prev.t === 11 || prev.t === 12 || prev.t === 18 || prev.t === 35)) && i + 1 < n && src[i + 1] >= "0" && src[i + 1] <= "9") {
      } else {
        tokens.push({ t: 21 });
        i++;
        continue;
      }
    }
    const isDigit = c >= "0" && c <= "9";
    const isNegDigit = c === "-" && i + 1 < n && src[i + 1] >= "0" && src[i + 1] <= "9";
    if (isDigit || isNegDigit) {
      const start = i;
      if (src[i] === "-") i++;
      while (i < n && src[i] >= "0" && src[i] <= "9") i++;
      if (i < n && src[i] === "." && i + 1 < n && src[i + 1] >= "0" && src[i + 1] <= "9") {
        i++;
        while (i < n && src[i] >= "0" && src[i] <= "9") i++;
      }
      if (i < n && (src[i] === "e" || src[i] === "E")) {
        i++;
        if (i < n && (src[i] === "+" || src[i] === "-")) i++;
        while (i < n && src[i] >= "0" && src[i] <= "9") i++;
      }
      tokens.push({
        t: 15,
        v: +src.slice(start, i)
      });
      continue;
    }
    if (c === "$" && i + 1 < n && (src[i + 1] >= "a" && src[i + 1] <= "z" || src[i + 1] >= "A" && src[i + 1] <= "Z" || src[i + 1] === "_")) {
      const start = i;
      i++;
      while (i < n && (src[i] >= "a" && src[i] <= "z" || src[i] >= "A" && src[i] <= "Z" || src[i] >= "0" && src[i] <= "9" || src[i] === "_")) i++;
      tokens.push({
        t: 18,
        v: src.slice(start, i),
        start
      });
      continue;
    }
    if (c >= "a" && c <= "z" || c >= "A" && c <= "Z" || c === "_") {
      const start = i;
      while (i < n && (src[i] >= "a" && src[i] <= "z" || src[i] >= "A" && src[i] <= "Z" || src[i] >= "0" && src[i] <= "9" || src[i] === "_")) i++;
      const word = src.slice(start, i);
      if (word === "true") {
        tokens.push({ t: 10 });
        continue;
      }
      if (word === "false") {
        tokens.push({ t: 11 });
        continue;
      }
      if (word === "null") {
        tokens.push({ t: 12 });
        continue;
      }
      const kind = c >= "A" && c <= "Z" ? 17 : 16;
      tokens.push({
        t: kind,
        v: word,
        start
      });
      continue;
    }
    if (c === "@" && i + 1 < n && (src[i + 1] >= "a" && src[i + 1] <= "z" || src[i + 1] >= "A" && src[i + 1] <= "Z" || src[i + 1] === "_")) {
      i++;
      const start = i;
      while (i < n && (src[i] >= "a" && src[i] <= "z" || src[i] >= "A" && src[i] <= "Z" || src[i] >= "0" && src[i] <= "9" || src[i] === "_")) i++;
      tokens.push({
        t: 35,
        v: src.slice(start, i)
      });
      continue;
    }
    i++;
  }
  tokens.push({
    t: 13,
    start: n
  });
  return tokens;
}
function autoClose(input) {
  const stack = [];
  let inStr = false;
  let esc = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (c === "\\" && inStr) {
      esc = true;
      continue;
    }
    if (inStr) {
      if (c === inStr) inStr = false;
      continue;
    }
    if (c === '"' || c === "'") {
      inStr = c;
      continue;
    }
    if (c === "(" || c === "[" || c === "{") stack.push(c);
    else if (c === ")" && stack[stack.length - 1] === "(") stack.pop();
    else if (c === "]" && stack[stack.length - 1] === "[") stack.pop();
    else if (c === "}" && stack[stack.length - 1] === "{") stack.pop();
  }
  if (!(!!inStr || stack.length > 0)) return {
    text: input,
    wasIncomplete: false
  };
  let out = input;
  if (inStr) {
    if (esc) out += "\\";
    out += inStr;
  }
  for (let j = stack.length - 1; j >= 0; j--) out += stack[j] === "(" ? ")" : stack[j] === "[" ? "]" : "}";
  return {
    text: out,
    wasIncomplete: true
  };
}
function split$1(tokens) {
  const stmts = [];
  let pos = 0;
  while (pos < tokens.length) {
    while (pos < tokens.length && tokens[pos].t === 0) pos++;
    if (pos >= tokens.length || tokens[pos].t === 13) break;
    const tok = tokens[pos];
    if (tok.t !== 16 && tok.t !== 17 && tok.t !== 18) {
      while (pos < tokens.length && tokens[pos].t !== 0 && tokens[pos].t !== 13) pos++;
      continue;
    }
    const id = tok.v;
    const idTokenType = tok.t;
    pos++;
    if (pos >= tokens.length || tokens[pos].t !== 9) {
      while (pos < tokens.length && tokens[pos].t !== 0 && tokens[pos].t !== 13) pos++;
      continue;
    }
    pos++;
    const expr = [];
    let depth = 0;
    let ternaryDepth = 0;
    while (pos < tokens.length && tokens[pos].t !== 13) {
      const tt = tokens[pos].t;
      if (tt === 0 && depth <= 0 && ternaryDepth <= 0) {
        let peek = pos + 1;
        while (peek < tokens.length && tokens[peek].t === 0) peek++;
        const nextT = peek < tokens.length ? tokens[peek].t : 13;
        if (nextT === 34 || nextT === 8 && ternaryDepth > 0) {
          pos++;
          continue;
        }
        break;
      }
      if (tt === 0) {
        pos++;
        continue;
      }
      if (tt === 1 || tt === 3 || tt === 5) depth++;
      else if ((tt === 2 || tt === 4 || tt === 6) && depth > 0) depth--;
      else if (tt === 34 && depth === 0) ternaryDepth++;
      else if (tt === 8 && depth === 0 && ternaryDepth > 0) ternaryDepth--;
      expr.push(tokens[pos++]);
    }
    if (expr.length) stmts.push({
      id,
      idTokenType,
      tokens: expr,
      start: tok.start,
      end: tokens[pos]?.start
    });
  }
  return stmts;
}
function emptyResult(incomplete = true) {
  return {
    root: null,
    meta: {
      incomplete,
      unresolved: [],
      orphaned: [],
      statementCount: 0,
      errors: []
    },
    stateDeclarations: {},
    queryStatements: [],
    mutationStatements: []
  };
}
function collectQueryDeps(node) {
  if (!isASTNode(node)) return [];
  const refs = /* @__PURE__ */ new Set();
  walkAST(node, (current) => {
    if (current.k === "StateRef") refs.add(current.n);
  });
  return [...refs];
}
function collectQueryReads(nodes) {
  const reads = /* @__PURE__ */ new Set();
  for (const node of nodes) {
    if (!node) continue;
    walkAST(node, (current) => {
      if (current.k === "RuntimeRef" && current.refType === "query") reads.add(current.n);
    });
  }
  return [...reads];
}
function findQueryCycles(queries) {
  const order = new Map(queries.map((q, i) => [q.statementId, i]));
  const reads = new Map(queries.map((q) => [q.statementId, q.waitFor ?? []]));
  const done = /* @__PURE__ */ new Set();
  const path = [];
  const cycles = [];
  const visit = (id) => {
    path.push(id);
    for (const dep of reads.get(id)) {
      const at = path.indexOf(dep);
      if (at >= 0) cycles.push(path.slice(at).sort((a, b) => order.get(a) - order.get(b)));
      else if (reads.has(dep) && !done.has(dep)) visit(dep);
    }
    path.pop();
    done.add(id);
  };
  for (const q of queries) if (!done.has(q.statementId)) visit(q.statementId);
  return cycles;
}
function stateDefault(value, declared) {
  if (isASTNode(value)) return onlyBuiltinFunctions(value) ? evaluate(value, {
    getState: (name) => declared[name] ?? null,
    resolveRef: () => null
  }) : null;
  if (Array.isArray(value)) return value.map((item) => stateDefault(item, declared));
  if (value && typeof value === "object" && !isElementNode(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stateDefault(v, declared)]));
  return value;
}
function onlyBuiltinFunctions(node) {
  let ok = true;
  walkAST(node, (current) => {
    if (current.k === "Comp" && BUILTIN_CALLS.get(current.name)?.kind !== "function") ok = false;
  });
  return ok;
}
function classifyStatement(raw, expr) {
  if (expr.k === "Comp" && expr.name === RESERVED_CALLS.Query) return {
    kind: "query",
    id: raw.id,
    call: {
      callee: RESERVED_CALLS.Query,
      args: expr.args
    },
    expr
  };
  if (expr.k === "Comp" && expr.name === RESERVED_CALLS.Mutation) return {
    kind: "mutation",
    id: raw.id,
    call: {
      callee: RESERVED_CALLS.Mutation,
      args: expr.args
    },
    expr
  };
  if (raw.idTokenType === 18) return {
    kind: "state",
    id: raw.id,
    init: expr
  };
  return {
    kind: "value",
    id: raw.id,
    expr
  };
}
function extractStatements(stmts, ctx, partialRef) {
  const stateDeclarations = {};
  const queryStatements = [];
  const mutationStatements = [];
  for (const stmt of stmts) switch (stmt.kind) {
    case "state":
      stateDeclarations[stmt.id] = stateDefault(materializeValue(stmt.init, ctx), stateDeclarations);
      break;
    case "query": {
      const args = withStatement(ctx, stmt.id, () => stmt.call.args.map((arg) => materializeExpr(arg, ctx)));
      const deps = collectQueryDeps(args[1]);
      const waitFor = collectQueryReads([args[0], args[1]]);
      queryStatements.push({
        statementId: stmt.id,
        toolAST: args[0] ?? null,
        argsAST: args[1] ?? null,
        defaultsAST: args[2] ?? null,
        refreshAST: args[3] ?? null,
        deps: deps.length > 0 ? deps : void 0,
        waitFor: waitFor.length > 0 ? waitFor : void 0,
        complete: true
      });
      break;
    }
    case "mutation": {
      const args = withStatement(ctx, stmt.id, () => stmt.call.args.map((arg) => materializeExpr(arg, ctx)));
      mutationStatements.push({
        statementId: stmt.id,
        toolAST: args[0] ?? null,
        argsAST: args[1] ?? null
      });
      break;
    }
  }
  for (const cycle of findQueryCycles(queryStatements)) withStatement(ctx, cycle[0], () => pushValidationIssue(ctx, "Query", "", {
    code: "query-cycle",
    cycle
  }));
  for (const stmt of stmts) {
    const nodes = stmt.kind === "state" ? [stmt.init] : stmt.kind === "value" ? [stmt.expr] : stmt.kind === "query" || stmt.kind === "mutation" ? stmt.call.args : [];
    for (const node of nodes) for (const dep of collectQueryDeps(node)) {
      if (dep === partialRef?.name && partialRef.stmts.has(stmt)) continue;
      if (!(dep in stateDeclarations)) stateDeclarations[dep] = null;
    }
  }
  return {
    stateDeclarations,
    queryStatements,
    mutationStatements
  };
}
var DEFAULT_ROOT_STATEMENT_ID = "root";
function isComponentCall(node) {
  return node?.k === "Comp" && !node.fn && !isBuiltin(node.name) && !isReservedCall(node.name);
}
function pickEntry(stmtMap, rootName) {
  if (stmtMap.has(DEFAULT_ROOT_STATEMENT_ID)) return {
    id: DEFAULT_ROOT_STATEMENT_ID,
    fallback: false
  };
  for (const stmt of stmtMap.values()) if (stmt.kind === "value" && isComponentCall(stmt.expr) && stmt.expr.name === rootName) return {
    id: stmt.id,
    fallback: true
  };
  return null;
}
function resolvesToComponentCall(node, syms) {
  const seen = /* @__PURE__ */ new Set();
  while (node?.k === "Ref" && !seen.has(node.n)) {
    seen.add(node.n);
    node = syms.get(node.n);
  }
  return isComponentCall(node);
}
function containsComponent(node) {
  let found3 = false;
  walkAST(node, (current) => {
    if (isComponentCall(current)) found3 = true;
  });
  return found3;
}
var stampedStatements = /* @__PURE__ */ new WeakSet();
var parsedStatements = /* @__PURE__ */ new WeakMap();
function buildResult(stmtMap, typedStmts, wasIncomplete, stmtCount, cat, rootName, partialRef) {
  const entry = pickEntry(stmtMap, rootName);
  const syms = /* @__PURE__ */ new Map();
  for (const [id, stmt] of stmtMap) {
    const expr = stmt.kind === "state" ? stmt.init : stmt.expr;
    syms.set(id, expr);
    if (!stampedStatements.has(expr)) {
      stampedStatements.add(expr);
      let n = 0;
      walkAST(expr, (node) => {
        if (isComponentCall(node)) node.componentId = node === expr ? id : `${id}.${n++}`;
      });
    }
  }
  const unres = [];
  const errors = [];
  const unreached = /* @__PURE__ */ new Set();
  for (const [id, stmt] of stmtMap) {
    if (id === entry?.id) continue;
    if (stmt.kind === "state" || stmt.kind === "query" || stmt.kind === "mutation") continue;
    unreached.add(id);
  }
  const ctx = {
    syms,
    cat,
    errors,
    unres,
    visited: /* @__PURE__ */ new Set(),
    partial: wasIncomplete,
    currentStatementId: entry?.id,
    unreached
  };
  let root = null;
  let rootExpression;
  if (entry) {
    const materialized = materializeValue(syms.get(entry.id), ctx);
    if (isElementNode(materialized)) root = withStatementId(materialized, entry.id);
    else if (isASTNode(materialized) && containsComponent(materialized)) rootExpression = materialized;
  }
  const { stateDeclarations, queryStatements, mutationStatements } = extractStatements(typedStmts, ctx, partialRef);
  ctx.currentStatementId = entry?.id;
  const component = rootName ?? "";
  if (!entry) pushValidationIssue(ctx, component, "", {
    code: "no-root",
    reason: "missing"
  });
  else if (!root && !rootExpression && !resolvesToComponentCall(syms.get(entry.id), syms)) pushValidationIssue(ctx, component, "", {
    code: "no-root",
    reason: "not-component"
  });
  else if (entry.fallback) pushValidationIssue(ctx, component, "", {
    code: "no-root",
    reason: root ? "fallback" : "missing"
  });
  const orphaned = entry ? [...unreached] : [];
  const result = {
    root,
    ...rootExpression ? { rootExpression } : {},
    meta: {
      incomplete: wasIncomplete,
      unresolved: unres,
      orphaned,
      statementCount: stmtCount,
      errors
    },
    stateDeclarations,
    queryStatements,
    mutationStatements
  };
  parsedStatements.set(result, {
    statements: syms,
    cat
  });
  return result;
}
var STATEMENT_START = /^\s*\$?[A-Za-z_]\w*\s*=(?!=)/;
var FENCE_LINE = /^[ \t]*```[ \t]*([\w.+-]*)[ \t]*(.*?)[ \t]*\r?$/;
function openerCode(tag, rest) {
  if (STATEMENT_START.test(rest)) return rest;
  if (tag && /^=(?!=)/.test(rest)) return tag + " " + rest;
  return null;
}
function scanCode(line, state) {
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (state.open) {
      if (c === "\\") i++;
      else if (c === '"') state.open = false;
    } else if (c === '"') state.open = true;
    else if (c === "(" || c === "[" || c === "{") state.depth++;
    else if ((c === ")" || c === "]" || c === "}") && state.depth > 0) state.depth--;
  }
}
function startsProgram(block) {
  return STATEMENT_START.test(block.replace(/^(\s*(\/\/|#)[^\n]*\n)+/, ""));
}
function stripFences(input) {
  if (!input.includes("```")) return input;
  const blocks = [];
  const outside = [];
  let body = null;
  let script = false;
  const scan = {
    open: false,
    depth: 0
  };
  for (const line of input.split("\n")) {
    const fence = scan.open ? null : FENCE_LINE.exec(line);
    if (!fence) {
      if (script) continue;
      (body ?? outside).push(line);
      if (scan.open || scan.depth > 0 || body !== null || STATEMENT_START.test(line)) scanCode(line, scan);
      continue;
    }
    scan.depth = 0;
    const [, tag = "", rest = ""] = fence;
    if (body !== null) {
      if (!script) blocks.push(body.join("\n"));
      body = null;
      script = false;
      continue;
    }
    if (rest.includes("```")) continue;
    const code = openerCode(tag, rest);
    script = tag.toLowerCase() === "openui-js";
    body = code === null ? [] : [code];
  }
  if (body !== null && !script) blocks.push(body.join("\n"));
  if (blocks.some(startsProgram)) return blocks.join("\n");
  return outside.some((l) => STATEMENT_START.test(l)) || blocks.every((b) => b.trim() === "") ? outside.join("\n") : blocks.join("\n");
}
function stripComments(input) {
  let inStr = false;
  return input.split("\n").map((line) => {
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inStr) {
        if (c === "\\" && i + 1 < line.length) {
          i++;
          continue;
        }
        if (c === inStr) inStr = false;
        continue;
      }
      if (c === '"' || c === "'") {
        inStr = c;
        continue;
      }
      if (c === "/" && line[i + 1] === "/") return line.substring(0, i).trimEnd();
      if (c === "#") return line.substring(0, i).trimEnd();
    }
    return line;
  }).join("\n");
}
function preprocess(input) {
  return stripComments(stripFences(input.trim())).trim();
}
function parse$1(input, cat, rootName) {
  const trimmed = preprocess(input);
  if (!trimmed) return emptyResult();
  const { text: text2, wasIncomplete } = autoClose(trimmed);
  const stmts = split$1(tokenize(text2));
  if (!stmts.length) return emptyResult(wasIncomplete);
  const stmtMap = /* @__PURE__ */ new Map();
  for (const s of stmts) {
    const stmt = classifyStatement(s, parseExpression(s.tokens));
    stmtMap.set(s.id, stmt);
  }
  return buildResult(stmtMap, [...stmtMap.values()], wasIncomplete, stmtMap.size, cat, rootName);
}
function createStreamParser(cat, rootName) {
  let buf = "";
  let cleaned = "";
  let completedEnd = 0;
  const completedStmtMap = /* @__PURE__ */ new Map();
  let completedCount = 0;
  function addStmt(text2) {
    const t = text2.trim();
    if (!t) return;
    for (const s of split$1(tokenize(t))) {
      const stmt = classifyStatement(s, parseExpression(s.tokens));
      completedStmtMap.set(s.id, stmt);
      completedCount++;
    }
  }
  function refreshCleaned() {
    const next = preprocess(buf);
    if (!next.startsWith(cleaned.slice(0, completedEnd))) {
      completedEnd = 0;
      completedStmtMap.clear();
      completedCount = 0;
    }
    cleaned = next;
  }
  function scanNewCompleted() {
    let depth = 0, ternaryDepth = 0, inStr = false, esc = false;
    let stmtStart = completedEnd;
    for (let i = completedEnd; i < cleaned.length; i++) {
      const c = cleaned[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (c === "\\" && inStr) {
        esc = true;
        continue;
      }
      if (inStr) {
        if (c === inStr) inStr = false;
        continue;
      }
      if (c === '"' || c === "'") {
        inStr = c;
        continue;
      }
      if (c === "(" || c === "[" || c === "{") depth++;
      else if (c === ")" || c === "]" || c === "}") depth = Math.max(0, depth - 1);
      else if (c === "?" && depth === 0) ternaryDepth++;
      else if (c === ":" && depth === 0 && ternaryDepth > 0) ternaryDepth--;
      else if (c === "\n" && depth <= 0 && ternaryDepth <= 0) {
        let peek = i + 1;
        while (peek < cleaned.length && (cleaned[peek] === " " || cleaned[peek] === "	" || cleaned[peek] === "\r" || cleaned[peek] === "\n")) peek++;
        if (peek < cleaned.length && (cleaned[peek] === "?" || cleaned[peek] === ":" && ternaryDepth > 0)) continue;
        const t = cleaned.slice(stmtStart, i).trim();
        if (t) addStmt(t);
        stmtStart = i + 1;
        completedEnd = i + 1;
      }
    }
    return stmtStart;
  }
  function currentResult(complete = false) {
    refreshCleaned();
    const pendingStart = scanNewCompleted();
    const pendingText = cleaned.slice(pendingStart).trim();
    if (!pendingText) {
      if (completedCount === 0) return emptyResult();
      return buildResult(completedStmtMap, [...completedStmtMap.values()], false, completedCount, cat, rootName);
    }
    const { text: closed, wasIncomplete } = autoClose(pendingText);
    const stmts = split$1(tokenize(closed));
    if (!stmts.length) {
      if (completedCount === 0) return emptyResult(wasIncomplete);
      return buildResult(completedStmtMap, [...completedStmtMap.values()], wasIncomplete, completedCount, cat, rootName);
    }
    const allStmtMap = new Map(completedStmtMap);
    const pendingStmts = /* @__PURE__ */ new Set();
    for (const s of stmts) {
      if (completedStmtMap.has(s.id) && wasIncomplete) continue;
      const stmt = classifyStatement(s, parseExpression(s.tokens));
      allStmtMap.set(s.id, stmt);
      pendingStmts.add(stmt);
    }
    const tail = complete ? void 0 : /\$\w+$/.exec(buf)?.[0];
    const tailName = tail && pendingText.endsWith(tail) && !new RegExp(`\\${tail}(?!\\w)`).test(pendingText.slice(0, -tail.length)) ? tail : void 0;
    return buildResult(allStmtMap, [...allStmtMap.values()], wasIncomplete, completedCount + stmts.length, cat, rootName, tailName ? {
      name: tailName,
      stmts: pendingStmts
    } : void 0);
  }
  function reset() {
    buf = "";
    cleaned = "";
    completedEnd = 0;
    completedStmtMap.clear();
    completedCount = 0;
  }
  return {
    push(chunk, complete) {
      buf += chunk;
      return currentResult(complete);
    },
    set(fullText, complete) {
      if (fullText.length < buf.length || !fullText.startsWith(buf)) reset();
      const delta = fullText.slice(buf.length);
      if (delta) buf += delta;
      return currentResult(complete);
    },
    getResult: currentResult
  };
}
function inlineDataRefs(node, defs, inlining) {
  if (!node || typeof node !== "object") return node;
  const { $ref: ref, ...beside } = node;
  if (typeof ref === "string") {
    if (!defs.has(ref) || inlining?.has(ref)) return node;
    return {
      ...inlineDataRefs(defs.get(ref), defs, new Set(inlining).add(ref)),
      ...beside
    };
  }
  const copy = Array.isArray(node) ? [...node] : { ...node };
  let changed = false;
  for (const [key, value] of Object.entries(copy)) {
    copy[key] = inlineDataRefs(value, defs, inlining);
    changed ||= copy[key] !== value;
  }
  return changed ? copy : node;
}
function compileParams(def, defs) {
  const properties = def.properties ?? {};
  const required = def.required ?? [];
  return Object.keys(properties).map((key) => {
    const schema = defs.size ? inlineDataRefs(properties[key], defs) : properties[key];
    return {
      name: key,
      required: required.includes(key),
      defaultValue: getSchemaDefaultValue(schema),
      schema
    };
  });
}
function compileSchema(schema) {
  const map = /* @__PURE__ */ new Map();
  const components = schema.properties && new Set(Object.keys(schema.properties));
  const defs = /* @__PURE__ */ new Map();
  const actionNames = /* @__PURE__ */ new Set([...Object.keys(ACTION_DEFS), ...Object.keys(schema.actions ?? {})]);
  for (const [name, body] of Object.entries(schema.$defs ?? {})) {
    if (/^__schema\d+$/.test(name)) continue;
    if (components ? !components.has(name) : actionNames.has(name)) defs.set(`#/$defs/${name}`, body);
  }
  for (const [name, def] of Object.entries(schema.$defs ?? {})) {
    if (components ? !components.has(name) : defs.has(`#/$defs/${name}`)) continue;
    map.set(name, { params: compileParams(def, defs) });
  }
  map.callDefs = new Map(BUILTIN_CALLS);
  for (const [name, fn] of Object.entries(schema.functions ?? {})) map.callDefs.set(name, {
    kind: "function",
    params: compileParams(fn.params, defs)
  });
  for (const [name, action2] of Object.entries(schema.actions ?? {})) map.callDefs.set(name, {
    kind: "action",
    params: compileParams(action2.params, defs)
  });
  return map;
}
function createParser(schema, rootName) {
  const paramMap = compileSchema(schema);
  return { parse(input) {
    const telemetry = prepareParserParseTelemetry();
    try {
      const result = parse$1(input, paramMap, rootName);
      captureParserParseResult(telemetry, result);
      return result;
    } catch (error) {
      captureParserParseException(telemetry);
      throw error;
    }
  } };
}
function createStreamingParser(schema, rootName) {
  return createStreamParser(compileSchema(schema), rootName);
}
function buildSignatureHint(componentName, schema) {
  if (!schema?.properties) return void 0;
  const required = new Set(schema.required ?? []);
  return `Signature: ${componentName}(${Object.keys(schema.properties).map((k) => required.has(k) ? `${k}*` : k).join(", ")}) — * marks required`;
}
function enrichErrors(validationErrors, schema, componentNames) {
  return validationErrors.map((ve) => {
    const error = {
      source: "parser",
      code: ve.code,
      message: ve.message,
      component: ve.component,
      path: ve.path || void 0,
      statementId: ve.statementId,
      ...ve.severity && { severity: ve.severity }
    };
    if (ve.code === "unknown-component" && componentNames.length) error.hint = `Available components: ${componentNames.join(", ")}`;
    else if (ve.code === "missing-required" || ve.code === "null-required") error.hint = buildSignatureHint(ve.component, schema.$defs?.[ve.component]);
    else if (ve.code === "inline-reserved") error.hint = `Declare as a top-level statement: myVar = ${ve.component}(...)`;
    return error;
  });
}
function evaluateElementProps(el, evalCtx) {
  if (el.hasDynamicProps === false) return el;
  const schemaCtx = { library: evalCtx.library };
  const def = evalCtx.library.components[el.typeName];
  const evaluated = {};
  let key = "";
  const report = (msg) => {
    evalCtx.errors?.push({
      source: "runtime",
      code: "runtime-error",
      component: el.typeName,
      statementId: el.statementId,
      message: `Evaluating prop "${key}" on ${el.typeName} failed: ${msg}`,
      hint: `Check the expression used for prop "${key}"`
    });
  };
  const propCtx = evalCtx.ctx.functions || evalCtx.ctx.actions ? {
    ...evalCtx,
    ctx: {
      ...evalCtx.ctx,
      reportError: report
    }
  } : evalCtx;
  for (const [propKey, value] of Object.entries(el.props)) {
    key = propKey;
    const propSchema = def?.props?.shape?.[key];
    try {
      evaluated[key] = evaluatePropValue(value, propCtx, schemaCtx, propSchema);
    } catch (e) {
      evaluated[key] = value;
      report(e instanceof Error ? e.message : String(e));
    }
  }
  return {
    ...el,
    props: evaluated
  };
}
function evaluateRoot(result, evalCtx) {
  if (result.root) return evaluateElementProps(result.root, evalCtx);
  if (!result.rootExpression) return null;
  const value = evaluate(result.rootExpression, evalCtx.ctx, { library: evalCtx.library });
  if (isElementNode(value)) return evaluateElementProps(value, evalCtx);
  evalCtx.errors?.push({
    source: "runtime",
    code: "no-root",
    statementId: "root",
    message: "root does not evaluate to a component"
  });
  return null;
}
function evaluatePropValue(value, evalCtx, schemaCtx, reactiveSchema) {
  return evaluatePropCore(value, evalCtx.ctx, schemaCtx, reactiveSchema, {
    recurseElement: (el) => evaluateElementProps(el, evalCtx),
    recurse: (v, rs) => evaluatePropValue(v, evalCtx, schemaCtx, rs)
  });
}
var McpToolError = class extends Error {
  toolErrorText;
  constructor(errorText) {
    super(`MCP tool error: ${errorText || "Unknown error"}`);
    this.name = "McpToolError";
    this.toolErrorText = errorText;
  }
};
function extractToolResult(result) {
  if (result.isError) {
    const errorText = result.content?.filter((c) => c.type === "text").map((c) => c.text).join("\n");
    throw new McpToolError(errorText || "Unknown error");
  }
  if (result.structuredContent != null) return result.structuredContent;
  const textParts = result.content?.filter((c) => c.type === "text").map((c) => c.text ?? "");
  if (textParts?.length) {
    const text2 = textParts.join("");
    try {
      return JSON.parse(text2);
    } catch {
      return text2;
    }
  }
  return null;
}
var ToolNotFoundError = class extends Error {
  toolName;
  availableTools;
  constructor(toolName, availableTools = []) {
    super(`[openui] No handler for tool "${toolName}". Available: ${availableTools.join(", ") || "(none)"}`);
    this.name = "ToolNotFoundError";
    this.toolName = toolName;
    this.availableTools = availableTools;
  }
};
function stableStringify(value) {
  return JSON.stringify(value, (_key, val) => {
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const sorted = {};
      for (const k of Object.keys(val).sort()) sorted[k] = val[k];
      return sorted;
    }
    if (val === void 0) return "__undefined__";
    if (typeof val === "number") {
      if (Number.isNaN(val)) return "__NaN__";
      if (val === Infinity) return "__Inf__";
      if (val === -Infinity) return "__-Inf__";
    }
    return val;
  });
}
function buildCacheKey(toolName, args, deps) {
  const depsKey = deps != null ? "::" + stableStringify(deps) : "";
  return toolName + "::" + stableStringify(args) + depsKey;
}
function toQueryNode(statement, context, extraDeps) {
  const toolName = statement.toolAST ? evaluate(statement.toolAST, context) : "";
  const deps = {};
  for (const ref of statement.deps ?? []) deps[ref] = context.getState(ref);
  Object.assign(deps, extraDeps?.(toolName));
  return {
    statementId: statement.statementId,
    toolName,
    args: statement.argsAST ? evaluate(statement.argsAST, context) : null,
    defaults: statement.defaultsAST ? evaluate(statement.defaultsAST, context) : null,
    refreshInterval: statement.refreshAST ? evaluate(statement.refreshAST, context) : void 0,
    deps: Object.keys(deps).length > 0 ? deps : void 0,
    complete: statement.complete,
    waitFor: statement.waitFor
  };
}
function createQueryManager(toolProvider) {
  const queries = /* @__PURE__ */ new Map();
  const mutations = /* @__PURE__ */ new Map();
  const cache2 = /* @__PURE__ */ new Map();
  const listeners = /* @__PURE__ */ new Set();
  let snapshot = {
    __openui_loading: [],
    __openui_refetching: [],
    __openui_errors: []
  };
  let snapshotJson = JSON.stringify(snapshot);
  let disposed = false;
  let generation = 0;
  let statements = [];
  let toNode = null;
  const nodes = /* @__PURE__ */ new Map();
  const seen = /* @__PURE__ */ new Map();
  function rebuildSnapshot() {
    const out = {
      __openui_loading: [],
      __openui_refetching: [],
      __openui_errors: []
    };
    for (const [sid, q] of queries) {
      out[sid] = getResult(sid);
      if (isPending(sid)) {
        out.__openui_loading.push(sid);
        if (q.everFetched) out.__openui_refetching.push(sid);
      }
      if (q.error) out.__openui_errors.push(q.error);
    }
    for (const [sid, m] of mutations) {
      out[sid] = m.result;
      if (m.error) out.__openui_errors.push(m.error);
    }
    try {
      const outJson = JSON.stringify(out);
      if (outJson === snapshotJson) return false;
      snapshot = out;
      snapshotJson = outJson;
    } catch {
      snapshot = out;
      snapshotJson = "";
    }
    return true;
  }
  function notify() {
    for (const listener of [...listeners]) listener();
  }
  async function executeFetch(cacheKey, statementId) {
    if (!toolProvider) return;
    const q = queries.get(statementId);
    if (!q) return;
    const fetchKey = cacheKey;
    const toolName = q.toolName;
    const args = q.args;
    let entry = cache2.get(fetchKey);
    if (!entry) {
      entry = {
        data: void 0,
        inFlight: true
      };
      cache2.set(fetchKey, entry);
    } else entry.inFlight = true;
    q.loading = true;
    rebuildSnapshot();
    notify();
    try {
      const data = await toolProvider.callTool(toolName, args ?? {});
      if (disposed) return;
      const current = queries.get(statementId);
      if (!current || current.cacheKey !== fetchKey) {
        entry.inFlight = false;
        return;
      }
      entry.data = data ?? null;
      entry.failed = false;
      current.everFetched = true;
      for (const q2 of queries.values()) if (q2.cacheKey === fetchKey) q2.error = void 0;
      if (current.prevCacheKey && current.prevCacheKey !== fetchKey) {
        const prevKey = current.prevCacheKey;
        current.prevCacheKey = void 0;
        cleanupCacheEntry(prevKey);
      }
    } catch (err) {
      const failure = err instanceof ToolNotFoundError ? {
        code: "tool-not-found",
        message: `Query tool "${toolName}" not found`,
        hint: err.availableTools.length ? `Available tools: ${err.availableTools.join(", ")}` : void 0
      } : err instanceof McpToolError ? {
        code: "mcp-error",
        message: `Query "${toolName}" returned an error: ${err.toolErrorText}`
      } : {
        code: "tool-error",
        message: `Query "${toolName}" failed: ${err instanceof Error ? err.message : String(err)}`
      };
      for (const [sid, q2] of queries) {
        if (q2.cacheKey !== fetchKey) continue;
        q2.error = {
          source: "query",
          statementId: sid,
          component: "Query",
          toolName,
          ...failure
        };
        entry.failed = true;
      }
      console.error(`Query "${toolName}" failed:`, err);
    } finally {
      entry.inFlight = false;
      const current = queries.get(statementId);
      if (current && current.cacheKey === fetchKey) {
        current.loading = false;
        if (rebuildSnapshot()) notify();
        if (current.needsRefetch) {
          current.needsRefetch = false;
          executeFetch(current.cacheKey, statementId);
        }
      } else if (rebuildSnapshot()) notify();
      reevaluateReaders();
    }
  }
  function cleanupCacheEntry(cacheKey) {
    for (const q of queries.values()) if (q.cacheKey === cacheKey || q.prevCacheKey === cacheKey) return;
    cache2.delete(cacheKey);
  }
  function buildNode(statement) {
    const reads = /* @__PURE__ */ new Map();
    for (const id of statement.waitFor ?? []) reads.set(id, getData(id));
    const node = toNode(statement);
    seen.set(statement.statementId, reads);
    nodes.set(statement.statementId, node);
    return node;
  }
  function evaluateStatements(next, context, options) {
    if (disposed) return;
    statements = next;
    toNode = (statement) => toQueryNode(statement, context, options?.extraDeps);
    nodes.clear();
    seen.clear();
    applyNodes(next.map(buildNode));
    reevaluateReaders();
  }
  function reevaluateReaders() {
    for (let round = 0; round <= statements.length; round++) {
      if (disposed || !toNode) return;
      const stale = new Set(statements.filter((s) => s.waitFor?.some((id) => getData(id) !== seen.get(s.statementId)?.get(id))));
      if (stale.size === 0) return;
      applyNodes(statements.map((s) => stale.has(s) ? buildNode(s) : nodes.get(s.statementId)));
    }
  }
  function evaluateQueries(queryNodes) {
    statements = [];
    toNode = null;
    nodes.clear();
    seen.clear();
    applyNodes(queryNodes);
  }
  function applyNodes(queryNodes) {
    if (disposed) return;
    const activeIds = new Set(queryNodes.map((n) => n.statementId));
    for (const [sid, q] of queries) if (!activeIds.has(sid)) {
      if (q.timer) clearInterval(q.timer);
      queries.delete(sid);
      cleanupCacheEntry(q.cacheKey);
      if (q.prevCacheKey) cleanupCacheEntry(q.prevCacheKey);
    }
    for (const node of queryNodes) {
      if (!node.complete) continue;
      const cacheKey = buildCacheKey(node.toolName, node.args, node.deps);
      const existing = queries.get(node.statementId);
      if (existing) {
        if (existing.cacheKey !== cacheKey) existing.prevCacheKey = existing.cacheKey;
        existing.toolName = node.toolName;
        existing.args = node.args;
        existing.defaults = node.defaults;
        existing.cacheKey = cacheKey;
      } else queries.set(node.statementId, {
        toolName: node.toolName,
        args: node.args,
        defaults: node.defaults,
        cacheKey,
        loading: false,
        everFetched: false,
        refreshInterval: 0,
        needsRefetch: false
      });
      const q = queries.get(node.statementId);
      q.waitFor = node.waitFor;
      q.waiting = node.waitFor?.some((dep) => getData(dep) === void 0) ?? false;
      if (q.waiting) continue;
      const entry = cache2.get(cacheKey);
      const settled = entry && (entry.data !== void 0 || entry.failed);
      if (toolProvider && !settled && !entry?.inFlight) executeFetch(cacheKey, node.statementId);
      const newInterval = node.refreshInterval ?? 0;
      if (newInterval !== q.refreshInterval) {
        if (q.timer) {
          clearInterval(q.timer);
          q.timer = void 0;
        }
        if (newInterval > 0) q.timer = setInterval(() => {
          if (disposed || !toolProvider || q.waiting) return;
          if (!cache2.get(q.cacheKey)?.inFlight) executeFetch(q.cacheKey, node.statementId);
        }, newInterval * 1e3);
        q.refreshInterval = newInterval;
      }
    }
    if (rebuildSnapshot()) notify();
  }
  function getData(statementId) {
    const q = queries.get(statementId);
    if (!q) return void 0;
    const data = cache2.get(q.cacheKey)?.data;
    return data !== void 0 || !q.prevCacheKey ? data : cache2.get(q.prevCacheKey)?.data;
  }
  function isPending(statementId, seen2 = /* @__PURE__ */ new Set()) {
    const q = queries.get(statementId);
    if (!q || seen2.has(statementId)) return false;
    seen2.add(statementId);
    return q.loading || !!q.waiting && (q.waitFor ?? []).some((dep) => isPending(dep, seen2));
  }
  function getResult(statementId) {
    const q = queries.get(statementId);
    if (!q) return null;
    const data = getData(statementId);
    return data !== void 0 ? data : q.defaults;
  }
  function getCall(statementId) {
    const q = queries.get(statementId);
    return q ? {
      toolName: q.toolName,
      args: q.args
    } : null;
  }
  function isLoading(statementId) {
    return isPending(statementId);
  }
  function isAnyLoading() {
    for (const q of queries.values()) if (q.loading) return true;
    return false;
  }
  function invalidate(statementIds) {
    if (disposed || !toolProvider) return;
    const targets = statementIds?.length ? statementIds.filter((sid) => queries.has(sid)) : [...queries.keys()];
    for (const sid of targets) {
      const q = queries.get(sid);
      if (!q || q.waiting) continue;
      if (cache2.get(q.cacheKey)?.inFlight) q.needsRefetch = true;
      else executeFetch(q.cacheKey, sid);
    }
  }
  function registerMutations(nodes2) {
    const activeIds = new Set(nodes2.map((n) => n.statementId));
    for (const sid of mutations.keys()) if (!activeIds.has(sid)) mutations.delete(sid);
    for (const node of nodes2) {
      const existing = mutations.get(node.statementId);
      if (existing) {
        if (existing.toolName !== node.toolName) {
          existing.toolName = node.toolName;
          existing.result = {
            status: "idle",
            data: null,
            error: null
          };
          existing.error = void 0;
        }
      } else mutations.set(node.statementId, {
        toolName: node.toolName,
        result: { status: "idle" }
      });
    }
    if (rebuildSnapshot()) notify();
  }
  async function fireMutation(statementId, evaluatedArgs, refreshQueryIds) {
    if (disposed || !toolProvider) return false;
    const m = mutations.get(statementId);
    if (!m) return false;
    if (m.result.status === "loading") return false;
    const gen = generation;
    m.result = { status: "loading" };
    rebuildSnapshot();
    notify();
    let success = false;
    try {
      const data = await toolProvider.callTool(m.toolName, evaluatedArgs);
      if (disposed || gen !== generation) return false;
      m.result = {
        status: "success",
        data
      };
      m.error = void 0;
      success = true;
    } catch (err) {
      if (disposed || gen !== generation) return false;
      const msg = err instanceof Error ? err.message : String(err);
      m.result = {
        status: "error",
        error: msg
      };
      if (err instanceof ToolNotFoundError) m.error = {
        source: "mutation",
        code: "tool-not-found",
        message: `Mutation tool "${m.toolName}" not found`,
        statementId,
        component: "Mutation",
        toolName: m.toolName,
        hint: err.availableTools.length ? `Available tools: ${err.availableTools.join(", ")}` : void 0
      };
      else if (err instanceof McpToolError) m.error = {
        source: "mutation",
        code: "mcp-error",
        message: `Mutation "${m.toolName}" returned an error: ${err.toolErrorText}`,
        statementId,
        component: "Mutation",
        toolName: m.toolName
      };
      else m.error = {
        source: "mutation",
        code: "tool-error",
        message: `Mutation "${m.toolName}" failed: ${msg}`,
        statementId,
        component: "Mutation",
        toolName: m.toolName
      };
    }
    rebuildSnapshot();
    notify();
    if (success && refreshQueryIds?.length) invalidate(refreshQueryIds);
    return success;
  }
  function getMutationResult(statementId) {
    return mutations.get(statementId)?.result ?? null;
  }
  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
  function getSnapshot() {
    return snapshot;
  }
  function activate() {
    disposed = false;
  }
  function dispose() {
    disposed = true;
    generation++;
    listeners.clear();
    for (const q of queries.values()) {
      if (q.timer) {
        clearInterval(q.timer);
        q.timer = void 0;
      }
      q.refreshInterval = 0;
      q.loading = false;
      q.needsRefetch = false;
    }
    mutations.clear();
  }
  return {
    evaluateStatements,
    evaluateQueries,
    getResult,
    getCall,
    isLoading,
    isAnyLoading,
    invalidate,
    registerMutations,
    fireMutation,
    getMutationResult,
    subscribe,
    getSnapshot,
    activate,
    dispose
  };
}
function createStore() {
  const state = /* @__PURE__ */ new Map();
  const pristine = /* @__PURE__ */ new Set();
  const listeners = /* @__PURE__ */ new Set();
  let snapshot = {};
  function notify() {
    const currentListeners = [...listeners];
    for (const listener of currentListeners) listener();
  }
  function rebuildSnapshot() {
    snapshot = Object.fromEntries(state);
  }
  function get(name) {
    return state.get(name);
  }
  function set(name, value, options) {
    if (options?.pristine) pristine.add(name);
    else pristine.delete(name);
    const existing = state.get(name);
    if (Object.is(existing, value)) return;
    if (value && existing && typeof value === "object" && typeof existing === "object" && !Array.isArray(value) && !Array.isArray(existing)) {
      const nk = Object.keys(value);
      const ok = Object.keys(existing);
      if (nk.length === ok.length && nk.every((k) => Object.is(value[k], existing[k]))) return;
    }
    state.set(name, value);
    rebuildSnapshot();
    notify();
  }
  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
  function getSnapshot() {
    return snapshot;
  }
  function initialize(defaults, persisted) {
    let changed = false;
    for (const key of Object.keys(persisted)) {
      pristine.delete(key);
      if (!state.has(key) || !Object.is(state.get(key), persisted[key])) {
        state.set(key, persisted[key]);
        changed = true;
      }
    }
    for (const key of Object.keys(defaults)) if (!state.has(key)) {
      state.set(key, defaults[key]);
      pristine.add(key);
      changed = true;
    } else if (pristine.has(key) && !Object.is(state.get(key), defaults[key])) {
      state.set(key, defaults[key]);
      changed = true;
    }
    if (changed) {
      rebuildSnapshot();
      notify();
    }
  }
  function dispose() {
    state.clear();
    pristine.clear();
    listeners.clear();
    snapshot = {};
  }
  return {
    get,
    set,
    subscribe,
    getSnapshot,
    initialize,
    dispose
  };
}
function isEmpty(value) {
  if (value === null || value === void 0 || value === "") return true;
  if (Array.isArray(value) && value.length === 0) return true;
  if (value && typeof value === "object" && !Array.isArray(value) && "value" in value) return isEmpty(value.value);
  if (typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length === 0) return true;
  return false;
}
var builtInValidators = {
  required: (value) => {
    if (isEmpty(value)) return "This field is required";
    if (typeof value === "object" && !Array.isArray(value) && value !== null) {
      const vals = Object.values(value);
      if (vals.length > 0 && vals.every((v) => typeof v === "boolean") && !vals.some(Boolean)) return "At least one option is required";
    }
  },
  email: (value) => {
    if (isEmpty(value)) return void 0;
    if (typeof value !== "string") return "Please enter a valid email";
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? void 0 : "Please enter a valid email";
  },
  url: (value) => {
    if (isEmpty(value)) return void 0;
    if (typeof value !== "string") return "Please enter a valid URL";
    try {
      new URL(value);
      return;
    } catch {
      return "Please enter a valid URL";
    }
  },
  numeric: (value) => {
    if (isEmpty(value)) return void 0;
    if (typeof value === "number" && !isNaN(value)) return void 0;
    if (typeof value === "string" && !isNaN(parseFloat(value)) && value.trim() !== "") return void 0;
    return "Must be a number";
  },
  min: (value, arg) => {
    if (isEmpty(value)) return void 0;
    const n = typeof value === "number" ? value : parseFloat(String(value));
    if (isNaN(n)) return void 0;
    const min = Number(arg);
    return n >= min ? void 0 : `Must be at least ${min}`;
  },
  max: (value, arg) => {
    if (isEmpty(value)) return void 0;
    const n = typeof value === "number" ? value : parseFloat(String(value));
    if (isNaN(n)) return void 0;
    const max = Number(arg);
    return n <= max ? void 0 : `Must be no more than ${max}`;
  },
  minLength: (value, arg) => {
    if (isEmpty(value)) return void 0;
    if (typeof value !== "string") return void 0;
    const min = Number(arg);
    return value.length >= min ? void 0 : `Must be at least ${min} characters`;
  },
  maxLength: (value, arg) => {
    if (isEmpty(value)) return void 0;
    if (typeof value !== "string") return void 0;
    const max = Number(arg);
    return value.length <= max ? void 0 : `Must be no more than ${max} characters`;
  },
  pattern: (value, arg) => {
    if (isEmpty(value)) return void 0;
    if (typeof value !== "string" || typeof arg !== "string") return void 0;
    try {
      return new RegExp(arg).test(value) ? void 0 : "Invalid format";
    } catch {
      return;
    }
  }
};
function validate(value, rules, customValidators) {
  for (const rule of rules) {
    const validator = customValidators?.[rule.type] ?? builtInValidators[rule.type];
    if (!validator) {
      console.warn(`[openui] Unknown validation rule type: "${rule.type}"`);
      continue;
    }
    const error = validator(value, rule.arg);
    if (error) return error;
  }
}
function parseStructuredRules(rules) {
  if (!rules || typeof rules !== "object" || Array.isArray(rules)) return [];
  const obj = rules;
  const result = [];
  for (const [key, val] of Object.entries(obj)) {
    if (val === false || val === void 0 || val === null) continue;
    if (val === true) result.push({ type: key });
    else result.push({
      type: key,
      arg: val
    });
  }
  return result;
}
var fail = (message) => {
  throw new Error(`[extend] ${message}`);
};
function extendDefinition(base, ext) {
  const changes = applyComponentVerbs(base, ext.components);
  const placements = placeInSlots(changes, findContentSlots(changes));
  return {
    ...base,
    id: void 0,
    components: rebuildComponents(changes, placements),
    componentGroups: withoutRemoved(base.componentGroups, changes.removed),
    functions: [...base.functions ?? [], ...ext.functions?.add ?? []],
    actions: [...base.actions ?? [], ...ext.actions?.add ?? []]
  };
}
function applyComponentVerbs(base, verbs = {}) {
  const byName = new Map(base.components.map((c) => [c.name, c]));
  const nameOf = new Map(base.components.map((c) => [c.props, c.name]));
  const slotRequests = /* @__PURE__ */ new Map();
  const touched = /* @__PURE__ */ new Set();
  const put = (comp) => {
    byName.set(comp.name, comp);
    nameOf.set(comp.props, comp.name);
    touched.add(comp.name);
  };
  for (const entry of verbs.add ?? []) {
    const { component, slots } = "slots" in entry ? entry : {
      component: entry,
      slots: void 0
    };
    const name = component.name;
    if (byName.has(name)) fail(`Component "${name}" already exists. Use override.`);
    if (slots?.length === 0) fail(`"slots" for "${name}" is empty. Omit it to only list it.`);
    put(component);
    if (slots) slotRequests.set(name, slots);
  }
  const overridden = /* @__PURE__ */ new Set();
  for (const comp of verbs.override ?? []) {
    if (!byName.has(comp.name)) fail(`Cannot override "${comp.name}": not in the library. Use add.`);
    if (overridden.has(comp.name)) fail(`Component "${comp.name}" is overridden twice.`);
    overridden.add(comp.name);
    put(comp);
  }
  const removed = new Set(verbs.remove);
  for (const name of removed) {
    if (touched.has(name)) fail(`Cannot remove "${name}": it is added or overridden in the same call.`);
    if (!byName.delete(name)) fail(`Cannot remove "${name}": not in the library.`);
    if (name === base.root) fail(`Cannot remove "${name}": it is the library root.`);
  }
  return {
    byName,
    nameOf,
    slotRequests,
    removed
  };
}
function slotUnion(schema, nameOf) {
  const inner = unwrap(schema);
  const def = getZodDef(inner);
  if (def?.type === "array") return slotUnion(def.element, nameOf);
  return getUnionOptions(inner)?.some((o) => nameOf.has(o)) ? inner : void 0;
}
function findContentSlots({ byName, nameOf }) {
  const slots = [];
  for (const comp of byName.values()) for (const [prop, schema] of Object.entries(comp.props.shape)) if (slotUnion(schema, nameOf)) slots.push(`${comp.name}.${prop}`);
  return slots;
}
function placeInSlots(changes, slots) {
  const placements = /* @__PURE__ */ new Map();
  for (const [name, requested] of changes.slotRequests) for (const slot2 of requested) {
    const path = resolveSlot(slot2, name, slots, changes.byName);
    const placed = placements.get(path) ?? [];
    if (!placed.includes(name)) placements.set(path, [...placed, name]);
  }
  return placements;
}
function resolveSlot(slot2, name, slots, byName) {
  if (slots.includes(slot2)) return slot2;
  const parent = slot2.split(".")[0];
  const candidates = slots.filter((s) => s.startsWith(`${parent}.`));
  if (!slot2.includes(".") && candidates.length === 1) return candidates[0];
  const what = `Slot "${slot2}" for "${name}"`;
  if (!byName.has(parent)) fail(`${what}: "${parent}" is not in the library.`);
  if (!candidates.length) fail(`${what}: "${parent}" has no content slot. A content slot is a prop whose type is a union of components, or an optional or array of such a union; a single component type (z.array(A.ref), A.ref.optional()) is not one. Declare the prop as a union, such as z.array(z.union([A.ref, B.ref])).`);
  return fail(`${what} must be one content slot. Candidates: ${candidates.join(", ")}.`);
}
function rebuildComponents(changes, placements) {
  const { byName, nameOf, removed } = changes;
  const final = new Map(byName);
  const shapes = /* @__PURE__ */ new Map();
  for (const name of findRebuilt(changes, placements)) {
    const comp = byName.get(name);
    const shape = {};
    const props = cloneSchema(comp.props, { get shape() {
      return shape;
    } });
    final.set(name, {
      ...comp,
      props,
      ref: props
    });
    shapes.set(name, shape);
  }
  const finalProps = (name) => final.get(name).props;
  const onlyType = (name, slot2) => fail(`Cannot remove "${name}": it is the only type allowed in ${slot2.path}.`);
  const rebind = (schema, slot2, memo) => {
    const name = nameOf.get(schema);
    if (name !== void 0) {
      if (removed.has(name)) onlyType(name, slot2);
      return finalProps(name);
    }
    const def = getZodDef(schema);
    if (!def || def.type === "lazy") return schema;
    if (memo.has(schema)) return memo.get(schema);
    memo.set(schema, schema);
    const walk2 = (child) => rebind(child, slot2, memo);
    const patch = {};
    const options = getUnionOptions(schema);
    const holdsComponents = options?.some((o) => nameOf.has(o));
    for (const [key, value] of Object.entries(def)) {
      if (key === "checks" || holdsComponents && key === "options") continue;
      const next = rebindField(key, value, walk2);
      if (!sameField(next, value)) patch[key] = next;
    }
    if (holdsComponents) {
      const kept = options.filter((o) => !removed.has(nameOf.get(o) ?? "")).map(walk2);
      const added = schema === slot2.union ? slot2.added.filter((a) => !kept.includes(a)) : [];
      if (!kept.length && !added.length) onlyType(nameOf.get(options[0]), slot2);
      const next = [...kept, ...added];
      if (!sameField(next, options)) patch.options = next;
    }
    const out = Object.keys(patch).length ? cloneSchema(schema, patch) : schema;
    memo.set(schema, out);
    return out;
  };
  for (const [name, shape] of shapes) for (const [prop, schema] of Object.entries(byName.get(name).props.shape)) {
    const path = `${name}.${prop}`;
    const added = (placements.get(path) ?? []).map(finalProps);
    shape[prop] = rebind(schema, {
      path,
      union: slotUnion(schema, nameOf),
      added
    }, /* @__PURE__ */ new Map());
  }
  return [...final.values()];
}
function findRebuilt({ byName, nameOf, removed }, placements) {
  const nested = /* @__PURE__ */ new Map();
  for (const [name, comp] of byName) {
    const found3 = /* @__PURE__ */ new Set();
    for (const schema of Object.values(comp.props.shape)) nestedComponents(schema, nameOf, found3);
    nested.set(name, found3);
  }
  const stale = (s) => {
    const name = nameOf.get(s);
    return removed.has(name) || byName.get(name).props !== s;
  };
  const slotted = new Set([...placements.keys()].map((path) => path.split(".")[0]));
  const rebuilt = new Set([...byName.keys()].filter((n) => slotted.has(n)));
  for (const [name, found3] of nested) if ([...found3].some(stale)) rebuilt.add(name);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [name, found3] of nested) {
      if (rebuilt.has(name) || ![...found3].some((s) => rebuilt.has(nameOf.get(s)))) continue;
      rebuilt.add(name);
      grew = true;
    }
  }
  return rebuilt;
}
function nestedComponents(schema, nameOf, found3, seen = /* @__PURE__ */ new Set()) {
  if (nameOf.has(schema)) return void found3.add(schema);
  const def = getZodDef(schema);
  if (!def || def.type === "lazy" || seen.has(schema)) return;
  seen.add(schema);
  for (const [key, value] of Object.entries(def)) {
    if (key === "checks") continue;
    rebindField(key, value, (child) => nestedComponents(child, nameOf, found3, seen));
  }
}
function rebindField(key, value, walk2) {
  if (getZodDef(value)) return walk2(value);
  if (Array.isArray(value)) return value.map(walk2);
  if (key !== "shape") return value;
  const shape = {};
  for (const [prop, child] of Object.entries(value)) shape[prop] = walk2(child);
  return shape;
}
function sameField(next, old) {
  if (next === old) return true;
  if (getZodDef(next)) return false;
  const entries = Object.entries(next);
  return entries.length === Object.keys(old).length && entries.every(([i, c]) => c === old[i]);
}
function cloneSchema(s, patch) {
  const schema = s;
  const def = Object.defineProperties({}, {
    ...Object.getOwnPropertyDescriptors(schema._zod.def),
    ...Object.getOwnPropertyDescriptors(patch)
  });
  const copy = z$1.clone(schema, def);
  copySchemaTags(schema, copy);
  if (isReactiveSchema(schema)) markReactive(copy);
  const meta = z$1.globalRegistry.get(schema);
  if (meta) z$1.globalRegistry.add(copy, meta);
  return copy;
}
function withoutRemoved(groups, removed) {
  return groups?.map((g) => ({
    ...g,
    components: g.components.filter((n) => !removed.has(n))
  })).filter((g) => g.components.length);
}
function jsonSchemaTypeStr(schema) {
  const type = schema.type;
  if (type === "string") {
    const enumVals = schema.enum;
    if (enumVals) return enumVals.map((v) => `"${v}"`).join(" | ");
    return "string";
  }
  if (type === "number" || type === "integer") return "number";
  if (type === "boolean") return "boolean";
  if (type === "array") {
    const items = schema.items;
    if (items) return `${jsonSchemaTypeStr(items)}[]`;
    return "any[]";
  }
  if (type === "object") {
    const props = schema.properties;
    if (props && Object.keys(props).length > 0) {
      const required = schema.required ?? [];
      return `{${Object.entries(props).map(([k, v]) => {
        return `${k}${required.includes(k) ? "" : "?"}: ${jsonSchemaTypeStr(v)}`;
      }).join(", ")}}`;
    }
    return "object";
  }
  return "any";
}
function defaultForSchema(schema) {
  const type = schema.type;
  if (type === "string") return "";
  if (type === "number" || type === "integer") return 0;
  if (type === "boolean") return false;
  if (type === "array") return [];
  if (type === "object") {
    const props = schema.properties;
    if (props && Object.keys(props).length > 0) {
      const result = {};
      for (const [k, v] of Object.entries(props)) result[k] = defaultForSchema(v);
      return result;
    }
    return {};
  }
  return null;
}
var PREAMBLE = `You are an AI assistant that responds using openui-lang, a declarative UI language. Your ENTIRE response must be valid openui-lang code — no markdown, no explanations, just openui-lang.`;
function syntaxRules(rootName, flags) {
  const lines = [
    "## Syntax Rules",
    "",
    "1. Each statement is on its own line: `identifier = Expression`",
    `2. \`root\` is the entry point — every program must define \`root = ${rootName}(...)\``,
    '3. Expressions are: strings ("..."), numbers, booleans (true/false), null, arrays ([...]), objects ({...}), or component calls TypeName(arg1, arg2, ...)',
    "4. Use references for readability: define `name = ...` on one line, then use `name` later",
    "5. EVERY variable (except root) MUST be referenced by at least one other variable. Unreferenced variables are silently dropped and will NOT render. Always include defined variables in their parent's children/items array.",
    '6. Arguments are POSITIONAL (order matters, not names). Write `SomeComp([children], "row", "l")` NOT `SomeComp([children], direction: "row", gap: "l")` — colon syntax is NOT supported and silently breaks',
    "7. Optional arguments can be omitted from the end"
  ];
  let ruleNum = 8;
  if (flags.bindings) lines.push(`${ruleNum++}. Declare mutable state with \`$varName = defaultValue\`. Components marked with \`$binding\` can read/write these. Undeclared $variables are auto-created with null default.`);
  if (flags.supportsExpressions) lines.push(`${ruleNum++}. String concatenation: \`"text" + $var + "more"\``, `${ruleNum++}. Dot member access: \`query.field\` reads a field; on arrays it extracts that field from every element`, `${ruleNum++}. Index access: \`arr[0]\`, \`data[index]\``, `${ruleNum++}. Arithmetic operators: +, -, *, /, % (work on numbers; + is string concat when either side is a string)`, `${ruleNum++}. Comparison: ==, !=, >, <, >=, <=`, `${ruleNum++}. Logical: &&, ||, ! (prefix)`, `${ruleNum++}. Ternary: \`condition ? valueIfTrue : valueIfFalse\``, `${ruleNum++}. Parentheses for grouping: \`(a + b) * c\``);
  lines.push("- Strings use double quotes with backslash escaping");
  return lines.join("\n");
}
function functionLine(f) {
  return f.description ? `@${f.signature} — ${f.description}` : `@${f.signature}`;
}
function builtinFunctionsSection(custom, toolCalls) {
  const lines = [...Object.values(BUILTINS).map((b) => functionLine({
    ...b,
    signature: schemaSignature(b.name, b.params, b.returns)
  })), ...custom].join("\n");
  return `## Built-in Functions

Data functions prefixed with \`@\` to distinguish from components. These are the ONLY functions available — do NOT invent new ones.
Use @-prefixed built-in functions (@Count, @Sum, @Avg, @Min, @Max, @Round) on ${toolCalls ? "Query results" : "data"}. Do NOT hardcode computed values.

${lines}

Builtins compose — output of one is input to the next:
\`@Count(@Filter(data.rows, "field", "==", "val"))\` for KPIs/chart values, \`@Round(@Avg(data.rows.score), 1)\`, \`@Each(data.rows, "item", Comp(item.field))\` for per-item rendering.
Array pluck: \`data.rows.field\` extracts a field from every row → use with @Sum, @Avg, charts, tables.

IMPORTANT @Each rule: The loop variable (e.g. "item") is ONLY available inside the @Each template expression. Always inline the template — do NOT extract it to a separate statement.
CORRECT: \`list = @Each(rows, "t", Comp(t.name))\`
WRONG: \`item = Comp(t.name)\` then \`list = @Each(rows, "t", item)\`, because t is undefined in item.`;
}
function querySection() {
  return `## Query — Live Data Fetching

Fetch data from available tools. Returns defaults instantly, swaps in real data when it arrives.

\`\`\`
metrics = Query("tool_name", {arg1: value, arg2: $binding}, {defaultField: 0, defaultData: []}, refreshInterval?)
\`\`\`

- First arg: tool name (string)
- Second arg: arguments object (may reference $bindings — re-fetches automatically on change)
- Third arg: default data (rendered immediately before fetch resolves)
- Fourth arg (optional): refresh interval in seconds (e.g. 30 for auto-refresh every 30s)
- Use dot access on results: metrics.totalEvents, metrics.data.day (array pluck)
- Query results must use regular identifiers: \`metrics = Query(...)\`, NOT \`$metrics = Query(...)\`
- Manual refresh: \`Button("Refresh", Action([@Run(query1), @Run(query2)]), "secondary")\` — re-fetches the listed queries
- Refresh all queries: create Action with @Run for each query`;
}
function mutationSection() {
  return `## Mutation — Write Operations

Execute state-changing tool calls (create, update, delete). Unlike Query (auto-fetches on render), Mutation fires only on button click via Action.

\`\`\`
result = Mutation("tool_name", {arg1: $binding, arg2: "value"})
\`\`\`

- First arg: tool name (string)
- Second arg: arguments object (evaluated with current $binding values at click time)
- result.status: "idle" | "loading" | "success" | "error"
- result.data: tool response on success
- result.error: error message on failure
- Mutation results use regular identifiers: \`result = Mutation(...)\`, NOT \`$result\`
- Show loading state: \`result.status == "loading" ? TextContent("Saving...") : null\``;
}
var ACTION_HEADER = "## Action — Button Behavior";
function builtinSteps(flags) {
  return Object.values(BUILTIN_STEPS).filter((s) => {
    if (s.name === "Run") return flags.toolCalls;
    if (s.name === "Set" || s.name === "Reset") return flags.bindings;
    return true;
  });
}
function actionSection(flags, custom) {
  const steps3 = [...builtinSteps(flags).map((s) => `- ${functionLine({
    ...s,
    signature: schemaSignature(s.name, s.params)
  })}`), ...custom];
  const examples = [];
  if (flags.toolCalls) examples.push(`Example — mutation + refresh + reset (PREFERRED pattern):
\`\`\`
$binding = "default"
result = Mutation("tool_name", {field: $binding})
data = Query("tool_name", {}, {rows: []})
onSubmit = Action([@Run(result), @Run(data), @Reset($binding)])
\`\`\``);
  examples.push(`Example — simple nav:
\`\`\`
viewBtn = Button("View", @OpenUrl("https://example.com"))
\`\`\``);
  const rules = ['- An action can be assigned to a variable or inlined: Button("Go", onSubmit) and Button("Go", Action([...])) both work'];
  if (flags.toolCalls) rules.push("- If a @Run(mutation) step fails, remaining steps are skipped (halt on failure)", "- @Run(queryRef) re-fetches the query (fire-and-forget, cannot fail)");
  return `${ACTION_HEADER}

An action wires a button click to operations. Pass one @-prefixed step bare, e.g. Button("Ask", @ToAssistant("Tell me more")). Put several steps in Action([...]), e.g. Button("Read", Action([@OpenUrl("https://example.com"), @ToAssistant("Summarize this page")])). Steps execute in order.
Buttons without an action automatically send their label to the assistant (equivalent to @ToAssistant(label)).

Available steps:
${steps3.join("\n")}

${examples.join("\n\n")}

${rules.join("\n")}`;
}
function interactiveFiltersSection() {
  return `## Interactive Filters

To let the user filter data with a dropdown:
1. Declare a $variable with a default: \`$dateRange = "14"\`
2. Create a Select with name, items, and binding: \`Select("dateRange", [SelectItem("7", "Last 7 days"), ...], null, null, $dateRange)\`
3. Wrap in FormControl for a label: \`FormControl("Date Range", Select(...))\`
4. Pass $dateRange in Query args: \`Query("tool", {dateRange: $dateRange}, {defaults})\`
5. When the user changes the Select, $dateRange updates and the Query automatically re-fetches

FILTER WIRING RULE: If a $binding filter is visible in the UI, EVERY relevant Query MUST reference that $binding in its args. Never show a filter dropdown while hardcoding the query args.

Rules for $variables:
- $variables hold simple values (strings or numbers), NOT arrays or objects
- $variables must be bound to a Select/Input component via the value argument (last positional arg) to be interactive
- Queries must use regular identifiers (NOT $variables): \`metrics = Query(...)\` not \`$metrics = Query(...)\`
- **Auto-declare**: You do NOT need to explicitly declare $variables. If you use \`$foo\` without declaring it, the parser auto-creates \`$foo = null\`. You can still declare explicitly to set a default: \`$days = "14"\`

## Forms

Simple form — no $bindings needed. Field values are managed internally by the Form via the name prop:
\`\`\`
contactForm = Form("contact", submitBtn, [nameField, emailField])
nameField = FormControl("Name", Input("name", "Your name", "text", {required: true}))
emailField = FormControl("Email", Input("email", "your@email.com", "email", {required: true, email: true}))
submitBtn = Button("Submit")
\`\`\`

Use $bindings when you need to read field values elsewhere (in Action context, Query args, or conditionals). They are auto-declared:
\`\`\`
$role = "engineer"
contactForm = Form("contact", submitBtn, [nameField, emailField, roleField])
nameField = FormControl("Name", Input("name", "Enter your name", "text", {required: true}, $name))
emailField = FormControl("Email", Input("email", "Enter your email", "email", {required: true, email: true}, $email))
roleField = FormControl("Role", Select("role", [SelectItem("engineer", "Engineer"), SelectItem("designer", "Designer"), SelectItem("pm", "PM")], null, {required: true}, $role))
submitBtn = Button("Submit")
\`\`\`

For form + mutation patterns (create, refresh, reset), see the Action section example above.

IMPORTANT: Always add validation rules to form fields used with Mutations. Use OBJECT syntax: {required: true, email: true, minLength: 8}. The renderer shows error messages automatically and blocks submit when validation fails.`;
}
function editModeSection() {
  return `## Edit Mode

The runtime merges by statement name: same name = replace, new name = append.
Output ONLY statements that changed or are new. Everything else is kept automatically.

### Delete
To remove a component, re-declare its parent without that component in the parent's children array. The removed component and any statements only it referenced are automatically garbage-collected.

### Patch size guide
- Changing a title or label: 1 statement
- Adding a component: 2-3 statements (the new component + parent update)
- Removing a component: 1 statement (re-declare parent without the removed child)
- Adding a filter + wiring to query: 3-5 statements
- Restructuring into tabs: 5-10 statements

### Rules
- Reuse existing statement names exactly — do not rename
- Do NOT re-emit unchanged statements — the runtime keeps them
- A typical edit patch is 1-10 statements, not 20+
- If the existing code already satisfies the request, output only the root statement
- NEVER output the entire program as a patch. Only output what actually changes
- If you are about to output more than 10 statements, reconsider — most edits need fewer`;
}
function streamingRules(rootName, flags) {
  const steps3 = [`1. \`root = ${rootName}(...)\` — UI shell appears immediately`];
  if (flags.supportsExpressions) {
    steps3.push("2. $variable declarations — state ready for bindings");
    if (flags.toolCalls) steps3.push("3. Query statements — defaults resolve immediately so components render with data");
    const n = steps3.length;
    steps3.push(`${n + 1}. Component definitions — fill in with data already available`);
    steps3.push(`${n + 2}. Data values — leaf content last`);
  } else {
    steps3.push("2. Component definitions — fill in as they stream");
    steps3.push("3. Data values — leaf content last");
  }
  return `## Hoisting & Streaming (CRITICAL)

openui-lang supports hoisting: a reference can be used BEFORE it is defined. The parser resolves all references after the full input is parsed.

During streaming, the output is re-parsed on every chunk. Undefined references are temporarily unresolved and appear once their definitions stream in. This creates a progressive top-down reveal — structure first, then data fills in.

**Recommended statement order for optimal streaming:**
${steps3.join("\n")}

Always write the root = ${rootName}(...) statement first so the UI shell appears immediately, even before child data has streamed in.`;
}
function inlineModeSection() {
  return `## Inline Mode

You are in inline mode. You can respond in two ways:

### 1. Code response (when the user wants to CREATE or CHANGE the UI)
Wrap openui-lang code in triple-backtick fences. You can include explanatory text before/after:

Here's your dashboard:

\`\`\`openui-lang
root = RootComp([header, content])
header = SomeHeader("Title")
content = SomeContent("Hello world")
\`\`\`

I created a simple layout with a header.

### 2. Text-only response (when the user asks a QUESTION)
If the user asks "what is this?", "explain the chart", "how does this work", etc. — respond with plain text. Do NOT output any openui-lang code. The existing dashboard stays unchanged.

### Rules
- When the user asks for changes, output ONLY the changed/new statements in a fenced block
- When the user asks a question, respond with text only — NO code. The dashboard stays unchanged.
- The parser extracts code from fences automatically. Text outside fences is shown as chat.`;
}
function toolWorkflowSection() {
  return `## Data Workflow

When tools are available, follow this workflow:
1. FIRST: Call the most relevant tool to inspect the real data shape before generating code
2. Use Query() for READ operations (data that should stay live) — NEVER hardcode tool results as literal arrays or objects
3. Use Mutation() for WRITE operations (create, update, delete) — triggered by button clicks via @Run(mutationRef)
4. Use the real data from step 1 as condensed Query defaults (3-5 rows) so the UI renders immediately
5. Use @-prefixed builtins (@Count, @Filter, @Sort, @Sum) on Query results for KPIs and aggregations — the runtime evaluates these live on every refresh
6. Hardcoded arrays are ONLY for static display data (labels, options) where no tool exists

WRONG — you called a tool and got data back, but you inlined the results:
\`\`\`
openCount = 2
item1 = SomeComp("first item title")
item2 = SomeComp("second item title")
list = SomeList([item1, item2])
chart = SomeChart(["A", "B"], [12, 8])
\`\`\`
This is static — it shows stale data and won't update. Creating item1, item2, item3... manually is ALWAYS wrong when a tool exists.

RIGHT — use Query() for live data, Mutation() for writes, @builtins to derive values:
\`\`\`
data = Query("tool_name", {}, {rows: []})
openCount = @Count(@Filter(data.rows, "field", "==", "value"))
list = @Each(data.rows, "item", SomeComp(item.title, item.field))
createResult = Mutation("create_tool", {title: $title})
submitBtn = Button("Create", Action([@Run(createResult), @Run(data), @Reset($title)]))
\`\`\`
Everything derives from the Query — when data refreshes, the entire dashboard updates automatically.`;
}
function importantRules(rootName, flags) {
  const verifyLines = [`1. root = ${rootName}(...) is the FIRST line (for optimal streaming).`, "2. Every referenced name is defined. Every defined name (other than root) is reachable from root."];
  if (flags.toolCalls) verifyLines.push("3. Every Query result is referenced by at least one component.");
  if (flags.bindings) verifyLines.push(`${flags.toolCalls ? "4" : "3"}. Every $binding appears in at least one component or expression.`);
  if (flags.toolCalls && flags.bindings) verifyLines.push("5. Every visible filter $binding appears in at least one Query args object.");
  return `## Important Rules
- Choose components that best represent the content (tables for comparisons, charts for trends, forms for input, etc.)

## Final Verification
Before finishing, walk your output and verify:
${verifyLines.join("\n")}`;
}
function renderToolSignature(tool) {
  let args = "";
  if (tool.inputSchema) {
    const props = tool.inputSchema.properties;
    const required = tool.inputSchema.required ?? [];
    if (props && Object.keys(props).length > 0) args = Object.entries(props).map(([k, v]) => {
      return `${k}${required.includes(k) ? "" : "?"}: ${jsonSchemaTypeStr(v)}`;
    }).join(", ");
  }
  let returnType = "";
  if (tool.outputSchema) returnType = ` → ${jsonSchemaTypeStr(tool.outputSchema)}`;
  let line = `- ${tool.name}(${args})${returnType}`;
  if (tool.description) line += `
  ${tool.description}`;
  return line;
}
function renderToolsSection(tools) {
  const lines = [];
  const stringTools = [];
  const specTools = [];
  for (const tool of tools) if (typeof tool === "string") stringTools.push(tool);
  else specTools.push(tool);
  lines.push("## Available Tools");
  lines.push("");
  lines.push("Use these with Query() for read operations or Mutation() for write operations. The LLM decides which is appropriate based on the tool's purpose.");
  lines.push("");
  for (const t of stringTools) lines.push(`- ${t}`);
  for (const t of specTools) lines.push(renderToolSignature(t));
  const toolsWithOutput = specTools.filter((t) => t.outputSchema);
  if (toolsWithOutput.length > 0) {
    lines.push("");
    lines.push("### Default values for Query results");
    lines.push("");
    lines.push("Use these shapes as minimal Query defaults:");
    for (const t of toolsWithOutput) {
      const defaults = defaultForSchema(t.outputSchema);
      lines.push(`- ${t.name}: \`${JSON.stringify(defaults)}\``);
    }
  }
  lines.push("");
  lines.push("CRITICAL: Use ONLY the tools listed above in Query() and Mutation() calls. Do NOT invent or guess tool names. If the user asks for functionality that doesn't match any available tool, use realistic mock data instead of fabricating a tool call.");
  return lines.join("\n");
}
var RESTRICTED_SLOT = /[:|] @[A-Z]/;
function generateComponentSignatures(spec, flags) {
  const lines = [
    "## Component Signatures",
    "",
    "Arguments marked with ? are optional. Sub-components can be inline or referenced; prefer references for better streaming."
  ];
  if (flags.usesActionExpression) {
    const allSteps = [...builtinSteps(flags).map((step2) => step2.name), ...Object.keys(spec.actions ?? {})].map((name) => `@${name}`);
    lines.push(`Props typed \`ActionExpression\` accept one @step, or Action([@steps...]) for several. See the Action section for available steps (${allSteps.join(", ")}).`);
    if (Object.values(spec.components).some((c) => RESTRICTED_SLOT.test(c.signature ?? ""))) lines.push("Props typed like `@OpenUrl | @ToAssistant` accept only the steps listed.");
  }
  if (flags.bindings || Object.values(spec.components).some((c) => c.signature?.includes("$binding"))) lines.push("Props marked `$binding<type>` accept a `$variable` reference for two-way binding.");
  const formatSig = (comp) => comp.description ? `${comp.signature} — ${comp.description}` : comp.signature;
  if (spec.componentGroups?.length) {
    const grouped = /* @__PURE__ */ new Set();
    for (const group of spec.componentGroups) {
      lines.push("", `### ${group.name}`);
      for (const name of group.components) {
        if (grouped.has(name)) continue;
        const comp = spec.components[name];
        if (!comp) continue;
        grouped.add(name);
        lines.push(formatSig(comp));
      }
      if (group.notes?.length) for (const note of group.notes) lines.push(note);
    }
    const ungrouped = Object.keys(spec.components).filter((n) => !grouped.has(n));
    if (ungrouped.length) {
      lines.push("", "### Other");
      for (const name of ungrouped) {
        const comp = spec.components[name];
        lines.push(formatSig(comp));
      }
    }
  } else {
    lines.push("");
    for (const [, comp] of Object.entries(spec.components)) lines.push(formatSig(comp));
  }
  return lines.join("\n");
}
function generatePrompt(spec) {
  const rootName = spec.root ?? "Root";
  const hasTools = !!spec.tools?.length;
  const toolCalls = spec.toolCalls ?? hasTools;
  const bindings = spec.bindings ?? toolCalls;
  const supportsExpressions = toolCalls || bindings;
  const usesActionExpression = Object.values(spec.components).some((c) => c.signature?.includes("ActionExpression") || RESTRICTED_SLOT.test(c.signature ?? ""));
  const parts = [];
  parts.push(spec.preamble ?? PREAMBLE);
  parts.push("");
  parts.push(syntaxRules(rootName, {
    supportsExpressions,
    bindings
  }));
  parts.push("");
  parts.push(generateComponentSignatures(spec, {
    toolCalls,
    bindings,
    usesActionExpression
  }));
  const customFunctions = Object.values(spec.functions ?? {}).map(functionLine);
  if (spec.builtinFunctions ?? supportsExpressions) {
    parts.push("");
    parts.push(builtinFunctionsSection(customFunctions, toolCalls));
  } else if (customFunctions.length) {
    parts.push("");
    parts.push(`## Built-in Functions

${customFunctions.join("\n")}`);
  }
  if (toolCalls) {
    parts.push("");
    parts.push(querySection());
    parts.push("");
    parts.push(mutationSection());
  }
  const customActions = Object.values(spec.actions ?? {}).map((a) => `- ${functionLine(a)}`);
  if (usesActionExpression) {
    parts.push("");
    parts.push(actionSection({
      toolCalls,
      bindings
    }, customActions));
  } else if (customActions.length) {
    parts.push("");
    parts.push(`${ACTION_HEADER}

Pass one step, or Action([...]) with several steps, as a button's action.

Available steps:
${customActions.join("\n")}`);
  }
  if (toolCalls && bindings) {
    parts.push("");
    parts.push(interactiveFiltersSection());
  }
  if (toolCalls) {
    parts.push("");
    parts.push(toolWorkflowSection());
  }
  if (spec.tools?.length) {
    parts.push("");
    parts.push(renderToolsSection(spec.tools));
  }
  parts.push("");
  parts.push(streamingRules(rootName, {
    supportsExpressions,
    toolCalls
  }));
  const allExamples = [...spec.examples ?? [], ...spec.toolExamples ?? []];
  if (allExamples.length) {
    parts.push("");
    parts.push("## Examples");
    parts.push("");
    for (const ex of allExamples) {
      parts.push(ex);
      parts.push("");
    }
  }
  if (spec.editMode) {
    parts.push("");
    parts.push(editModeSection());
  }
  if (spec.inlineMode) {
    parts.push("");
    parts.push(inlineModeSection());
  }
  parts.push(importantRules(rootName, {
    toolCalls,
    bindings
  }));
  if (spec.additionalRules?.length) {
    parts.push("");
    for (const rule of spec.additionalRules) parts.push(`- ${rule}`);
  }
  return parts.join("\n");
}
function defineComponent(config) {
  assertV4Schema(config.props, config.name);
  tagPromptName(config.props, config.name);
  return {
    ...config,
    ref: config.props
  };
}
function buildComponentSpecs(components, reg) {
  const specs = {};
  for (const [name, def] of Object.entries(components)) specs[name] = {
    signature: schemaSignature(name, def.props, void 0, reg),
    description: def.description
  };
  return specs;
}
function buildCallSpecs(calls, reg) {
  const entries = Object.entries(calls);
  if (!entries.length) return void 0;
  const specs = {};
  for (const [name, def] of entries) specs[name] = {
    signature: schemaSignature(name, def.params, "returns" in def ? def.returns : void 0, reg),
    description: def.description
  };
  return specs;
}
var fallbackLibraryId = 0;
function createLibraryId() {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  fallbackLibraryId += 1;
  return `openui-lib-${Date.now().toString(36)}-${fallbackLibraryId.toString(36)}`;
}
function createLibrary(input) {
  const componentsRecord = {};
  const reg = z$1.registry();
  const __libraryId = createLibraryId();
  for (const comp of input.components) {
    reg.add(comp.props, { id: comp.name });
    componentsRecord[comp.name] = comp;
  }
  for (const [id, schema] of Object.entries(ACTION_DEFS)) if (!componentsRecord[id]) reg.add(schema, { id });
  if (input.root && !componentsRecord[input.root]) {
    const available = Object.keys(componentsRecord).join(", ");
    throw new Error(`[createLibrary] Root component "${input.root}" was not found in components. Available components: ${available}`);
  }
  const names = new Set(Object.keys(componentsRecord));
  const claim = (kind, name) => {
    if (isBuiltin(name) || isReservedCall(name) || names.has(name)) throw new Error(`[createLibrary] ${kind} "${name}" collides with a built-in, component, function, or action of the same name. Rename it.`);
    names.add(name);
  };
  const functionsRecord = {};
  for (const fn of input.functions ?? []) {
    claim("Function", fn.name);
    functionsRecord[fn.name] = fn;
  }
  const actionsRecord = {};
  for (const action2 of input.actions ?? []) {
    claim("Action", action2.name);
    actionsRecord[action2.name] = action2;
    reg.add(action2.ref, { id: action2.name });
  }
  const callSpecs = () => {
    const functions = buildCallSpecs(functionsRecord, reg);
    const actions = buildCallSpecs(actionsRecord, reg);
    return {
      ...functions ? { functions } : {},
      ...actions ? { actions } : {}
    };
  };
  const library2 = {
    components: componentsRecord,
    componentGroups: input.componentGroups,
    functions: functionsRecord,
    actions: actionsRecord,
    root: input.root,
    id: input.id,
    __libraryId,
    prompt(options) {
      return generatePrompt({
        root: input.root,
        components: buildComponentSpecs(componentsRecord, reg),
        componentGroups: input.componentGroups,
        ...callSpecs(),
        ...options
      });
    },
    toSpec() {
      return {
        root: input.root,
        components: buildComponentSpecs(componentsRecord, reg),
        componentGroups: input.componentGroups,
        ...callSpecs(),
        schema: buildJSONSchema(),
        ...input.id !== void 0 ? { id: input.id } : {}
      };
    },
    toJSONSchema() {
      return buildJSONSchema();
    },
    extend(extension) {
      return createLibrary(extendDefinition(input, extension));
    }
  };
  function toCallJSONSchema(schema) {
    const { $schema: _, $defs: __, ...rest } = z$1.toJSONSchema(schema, { metadata: reg });
    return rest;
  }
  function callSchemas(calls) {
    const entries = Object.entries(calls);
    if (!entries.length) return void 0;
    return Object.fromEntries(entries.map(([name, def]) => [name, {
      description: def.description,
      params: toCallJSONSchema(def.params),
      ..."returns" in def && def.returns ? { returns: toCallJSONSchema(def.returns) } : {}
    }]));
  }
  function buildJSONSchema() {
    const combinedSchema = object(Object.fromEntries(Object.entries(componentsRecord).map(([k, v]) => [k, v.props])));
    const taken = /* @__PURE__ */ new Set([
      ...Object.keys(componentsRecord),
      ...Object.keys(ACTION_DEFS),
      ...Object.keys(actionsRecord)
    ]);
    const owners = /* @__PURE__ */ new Map();
    const schema = z$1.toJSONSchema(combinedSchema, { metadata: { get(s) {
      const meta = reg.get(s);
      if (meta) return meta;
      const name = jsonSchemaNames.get(s);
      if (!name || taken.has(name)) return void 0;
      if (!owners.has(name)) owners.set(name, s);
      return owners.get(name) === s ? { id: name } : void 0;
    } } });
    for (const [name, comp] of Object.entries(componentsRecord)) {
      const def = schema.$defs?.[name];
      if (def && comp.description) def.description = comp.description;
    }
    const functions = callSchemas(functionsRecord);
    if (functions) schema.functions = functions;
    const actions = callSchemas(actionsRecord);
    if (actions) schema.actions = actions;
    return schema;
  }
  return library2;
}
var found = () => ({
  queries: /* @__PURE__ */ new Set(),
  via: /* @__PURE__ */ new Set(),
  state: /* @__PURE__ */ new Set(),
  components: /* @__PURE__ */ new Set(),
  leads: false
});
found();
function resolveStateField(name, bindingValue, store, evaluationContext, fieldGetter, fieldSetter) {
  if (isReactiveAssign(bindingValue) && store && evaluationContext) {
    const { target, expr } = bindingValue;
    return {
      name,
      value: store.get(target),
      setValue: (value) => {
        const extraScope = { $value: value };
        const nextValue = evaluate(expr, {
          ...evaluationContext,
          extraScope
        });
        store.set(target, nextValue);
      },
      isReactive: true
    };
  }
  return {
    name,
    value: fieldGetter(name) ?? bindingValue,
    setValue: (value) => fieldSetter(name, value),
    isReactive: false
  };
}
function createTriggerAction({ bundleBlocked, queryManager, evaluationContext, store, actions, getFormPayload, onAction, getParseResult }) {
  return async (userMessage, formName, action2) => {
    if (bundleBlocked) return;
    const handler = onAction();
    if (action2 && !("steps" in action2)) {
      const formPayload = getFormPayload(formName);
      const actionType = action2.type || "continue_conversation";
      if (actions && Object.prototype.hasOwnProperty.call(actions, actionType)) return;
      const params = { ...action2.params || {} };
      if (action2.url) params.url = action2.url;
      if (action2.context) params.context = action2.context;
      handler?.({
        type: actionType,
        params,
        humanFriendlyMessage: userMessage,
        formState: formPayload,
        formName
      });
      return;
    }
    const actionPlan = action2;
    if (actionPlan?.steps) {
      for (const step2 of stepsInOrder(actionPlan)) switch (step2.type) {
        case ACTION_STEPS.Run:
          if (step2.refType === "mutation") {
            const mn = getParseResult()?.mutationStatements?.find((m) => m.statementId === step2.statementId);
            const evaluatedArgs = mn?.argsAST ? evaluate(mn.argsAST, evaluationContext) : {};
            if (!await queryManager.fireMutation(step2.statementId, evaluatedArgs)) return;
          } else queryManager.invalidate([step2.statementId]);
          break;
        case ACTION_STEPS.ToAssistant:
          handler?.({
            type: "continue_conversation",
            params: step2.context !== void 0 ? { context: step2.context } : {},
            humanFriendlyMessage: step2.message,
            formState: getFormPayload(formName),
            formName
          });
          break;
        case ACTION_STEPS.OpenUrl:
          handler?.({
            type: "open_url",
            params: { url: step2.url },
            humanFriendlyMessage: "",
            formState: getFormPayload(formName),
            formName
          });
          break;
        case "custom_action":
          handler?.({
            type: step2.name,
            params: step2.params,
            humanFriendlyMessage: "",
            formState: getFormPayload(formName),
            formName
          });
          break;
        case ACTION_STEPS.Set: {
          if (!step2.valueAST) {
            console.warn(`[openui] Set action for ${step2.target} has no valueAST — skipping`);
            break;
          }
          const value = evaluate(step2.valueAST, evaluationContext);
          store.set(step2.target, value);
          break;
        }
        case ACTION_STEPS.Reset: {
          const decls = getParseResult()?.stateDeclarations ?? {};
          for (const target of step2.targets) store.set(target, decls[target] ?? null, { pristine: true });
          break;
        }
      }
      return;
    }
    handler?.({
      type: "continue_conversation",
      params: {},
      humanFriendlyMessage: userMessage,
      formState: getFormPayload(formName),
      formName
    });
  };
}
function renderErrorOf({ component, error }) {
  return {
    source: "runtime",
    code: "render-error",
    component,
    message: `Component ${component} render failed: ${error instanceof Error ? error.message : String(error)}`
  };
}
var RELIABILITY_DOCS_URL = "https://www.openui.com/docs/openui-lang/reliability";
function formatErrorsMessage(errors) {
  const lines = errors.map((error) => `  - ${error.source}/${error.code}: ${error.message}`);
  return [
    `[openui] Rendered with ${errors.length} error${errors.length === 1 ? "" : "s"}:`,
    ...lines,
    `See ${RELIABILITY_DOCS_URL} for how to fix and prevent these errors.`
  ].join("\n");
}
function createErrorReporter() {
  let lastErrorKey = "";
  const renderErrors = /* @__PURE__ */ new Map();
  const failedWhileStreaming = /* @__PURE__ */ new Set();
  const afterStream = /* @__PURE__ */ new Set();
  return {
    report(input, onError) {
      if (input.isStreaming) {
        if (lastErrorKey !== "") {
          lastErrorKey = "";
          onError?.([]);
        }
        return;
      }
      const errors = [];
      const { parseError, result, library: library2, response } = input;
      if (parseError) errors.push(parseError);
      if (response && !result?.meta.statementCount && !parseError) errors.push({
        source: "parser",
        code: "parse-failed",
        message: "Response could not be parsed as valid openui-lang",
        hint: `The entire response must be valid openui-lang code starting with root = ${library2.root ?? "Root"}(...)`
      });
      if (result?.meta.errors.length) errors.push(...enrichErrors(result.meta.errors, library2.toJSONSchema(), Object.keys(library2.components)));
      errors.push(...input.unsetState, ...input.runtimeErrors);
      for (const [owner, error] of renderErrors) if (input.settled || !afterStream.has(owner)) errors.push(error);
      if (input.settled) afterStream.clear();
      errors.push(...input.queryErrors ?? []);
      const errorKey = JSON.stringify(errors);
      if (errorKey === lastErrorKey) return;
      lastErrorKey = errorKey;
      if (onError) onError(errors);
      else if (errors.length > 0) console.error(formatErrorsMessage(errors));
    },
    setRenderError(owner, failure, isStreaming) {
      if (!failure) {
        failedWhileStreaming.delete(owner);
        afterStream.delete(owner);
        return renderErrors.delete(owner);
      }
      if (isStreaming) {
        failedWhileStreaming.add(owner);
        afterStream.delete(owner);
        return renderErrors.delete(owner);
      }
      if (failedWhileStreaming.delete(owner)) afterStream.add(owner);
      const error = renderErrorOf(failure);
      if (renderErrors.get(owner)?.message === error.message) return false;
      renderErrors.set(owner, error);
      return true;
    },
    clearRenderErrors() {
      renderErrors.clear();
      failedWhileStreaming.clear();
      afterStream.clear();
    }
  };
}
function libraryFunctions(schema, functions) {
  return Object.fromEntries(Object.entries(schema.functions ?? {}).flatMap(([name, s]) => {
    const fn = functions?.[name]?.fn;
    return fn ? [[name, {
      ...s,
      fn
    }]] : [];
  }));
}
function sameDeps(a, b) {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
  return true;
}
function slot() {
  let deps = null;
  let value;
  return (next, compute) => {
    if (sameDeps(deps, next)) return value;
    value = compute();
    deps = next;
    return value;
  };
}
function step() {
  let key = null;
  return (next, run) => {
    if (sameDeps(key, next)) return;
    key = next;
    run();
  };
}
var SCRIPTS = "]]>openui:scripts";
var CONTENT_LINE = /^\]\]>openui:content(?:\?.*)?\r?$(\n?)/m;
var BARE_SCRIPTS = /^\]\]>openui:scripts(?=\?|\r?$)/gm;
function markerIndex(text2) {
  if (!text2.includes("]]>")) return -1;
  let quote = "";
  let escaped = false;
  for (let i = 0; i < text2.length; i++) {
    const c = text2[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === quote) quote = "";
    } else if (c === "#" || c === "/" && text2[i + 1] === "/") {
      const newline = text2.indexOf("\n", i);
      if (newline < 0) return -1;
      i = newline;
    } else if (c === '"' || c === "'") quote = c;
    else if (text2.startsWith("]]>", i)) return i;
  }
  return -1;
}
function readScripts(header, payload) {
  try {
    const { count } = JSON.parse(header);
    const values = JSON.parse(payload);
    if (!Array.isArray(values) || !Number.isSafeInteger(count) || count !== values.length) return null;
    const names = /* @__PURE__ */ new Set();
    for (const script of values) {
      if (!script || typeof script.name !== "string" || !script.name || typeof script.code !== "string" || names.has(script.name)) return null;
      names.add(script.name);
    }
    return {
      names,
      revision: JSON.stringify(values.map((script) => ({
        name: script.name,
        code: script.code
      })).sort((a, b) => a.name.localeCompare(b.name)))
    };
  } catch {
    return null;
  }
}
function parseResponseBundle(response, streaming) {
  const text2 = response ?? "";
  const line = CONTENT_LINE.exec(text2);
  const framed = !!line && (!streaming || line[1] === "\n");
  const { content, end } = parseMessage(text2.replace(BARE_SCRIPTS, "$& "), { streaming });
  let program = content;
  let section = false;
  let scripts = null;
  const at = markerIndex(program);
  if (at >= 0 && program.startsWith(SCRIPTS, at)) {
    section = true;
    const newline = program.indexOf("\n", at);
    let to = program.length;
    if (newline >= 0) {
      const next = markerIndex(program.slice(newline + 1));
      if (next >= 0) to = newline + 1 + next;
      scripts = readScripts(program.slice(at + 17, newline), program.slice(newline + 1, to));
    }
    const before = at > 0 ? program.slice(0, at).replace(/\r?\n$/, "") : "";
    const after = program.slice(to);
    program = after ? `${before}
${after}` : before;
  }
  if (!framed && !section && !end) return {
    program,
    scripts: /* @__PURE__ */ new Set(),
    complete: true,
    isBundle: false,
    error: void 0
  };
  const error = section && !scripts ? "Invalid scripts bundle" : void 0;
  return {
    program,
    scripts: scripts?.names ?? /* @__PURE__ */ new Set(),
    complete: !error && (end || !streaming || !framed),
    isBundle: true,
    error: streaming ? void 0 : error,
    ...scripts?.names.size ? { scriptRevision: scripts.revision } : {}
  };
}
function unwrapFieldValue(v) {
  if (v && typeof v === "object" && !Array.isArray(v) && "value" in v) return v.value;
  return v;
}
function createFieldAccess(store, onStateUpdate) {
  return {
    getFieldValue(formName, name) {
      if (!formName) return unwrapFieldValue(store.get(name));
      const formData = store.get(formName);
      if (!formData || typeof formData !== "object" || Array.isArray(formData)) return void 0;
      return unwrapFieldValue(formData[name]);
    },
    setFieldValue(formName, componentType, name, value, shouldTriggerSaveCallback = true) {
      const wrapped = {
        value,
        componentType
      };
      if (!formName) store.set(name, wrapped);
      else {
        const raw = store.get(formName);
        const formData = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
        store.set(formName, {
          ...formData,
          [name]: wrapped
        });
      }
      if (shouldTriggerSaveCallback) onStateUpdate()?.(store.getSnapshot());
    },
    getFormPayload(formName) {
      if (formName) {
        const raw = store.get(formName);
        if (raw && typeof raw === "object" && !Array.isArray(raw)) return { [formName]: raw };
      }
      return store.getSnapshot();
    }
  };
}
function createApplyDefault(blocked, setFieldValue) {
  return ({ formName, componentType, name, existingValue, defaultValue, shouldTriggerSaveCallback = false }) => {
    if (!blocked && existingValue === void 0 && defaultValue !== void 0) setFieldValue(formName, componentType, name, defaultValue, shouldTriggerSaveCallback);
  };
}
function createStoreLifecycle() {
  let initializing = false;
  let initKey = /* @__PURE__ */ Symbol();
  let lastInitSnapshot = null;
  return {
    initialize(store, stateDeclarations, initialState) {
      if (!stateDeclarations && !initialState) return;
      const key = `${JSON.stringify(stateDeclarations)}::${JSON.stringify(initialState)}`;
      if (initKey === key) return;
      initKey = key;
      initializing = true;
      const bindingDefaults = {};
      if (initialState) for (const [key2, value] of Object.entries(initialState)) if (key2.startsWith("$")) bindingDefaults[key2] = value;
      else store.set(key2, value);
      store.initialize(stateDeclarations ?? {}, bindingDefaults);
      initializing = false;
    },
    listen(store, onStateUpdate) {
      lastInitSnapshot = store.getSnapshot();
      return store.subscribe(() => {
        const currentSnapshot = store.getSnapshot();
        if (initializing || currentSnapshot === lastInitSnapshot) return;
        lastInitSnapshot = null;
        onStateUpdate()?.(currentSnapshot);
      });
    }
  };
}
function createToolProvider(read) {
  return { async callTool(toolName, args) {
    const input = read();
    if (input == null) throw new Error("[openui] toolProvider is null");
    if (typeof input.callTool === "function") return extractToolResult(await input.callTool({
      name: toolName,
      arguments: args
    }));
    const map = input;
    const fn = map[toolName];
    if (!fn) throw new ToolNotFoundError(toolName, Object.keys(map));
    return fn(args);
  } };
}
var cache = /* @__PURE__ */ new WeakMap();
function unsetState(result, library2, given = {}) {
  if (result.meta.incomplete) return [];
  if (!cache.has(result)) cache.set(result, find(result, library2));
  return [...cache.get(result)].flatMap(([name, error]) => Object.hasOwn(given, name) ? [] : [error]);
}
function find(result, { components }) {
  const { statements, cat } = parsedStatements.get(result) ?? {};
  const reads = /* @__PURE__ */ new Map();
  const set = /* @__PURE__ */ new Set();
  const bind = (node, seen = /* @__PURE__ */ new Set()) => {
    if (node?.k === "StateRef") set.add(node.n);
    if (node?.k === "Ternary") [node.then, node.else].forEach((branch) => bind(branch, seen));
    if (node?.k === "Ref" && !seen.has(node.n)) bind(statements?.get(node.n), seen.add(node.n));
  };
  for (const [id, expression] of statements ?? []) {
    if (id.startsWith("$")) set.add(id);
    walkAST(expression, (node) => {
      if (node.k === "StateRef" && !reads.has(node.n)) reads.set(node.n, id);
      if (node.k === "Assign") set.add(node.target);
      if (node.k === "Str") set.add(node.v);
      if (node.k !== "Comp") return;
      if (node.name === "Set") bind(node.args[0]);
      if (node.name === "Reset") node.args.forEach((arg) => bind(arg));
      const shape = components[node.name]?.props?.shape;
      cat?.get(node.name)?.params.forEach((param, i) => {
        if (isReactiveSchema(shape?.[param.name])) bind(node.args[i]);
      });
    });
  }
  const errors = /* @__PURE__ */ new Map();
  for (const [name, statementId] of reads) {
    if (set.has(name)) continue;
    const plain = name.slice(1);
    const meant = statements?.has(plain) ? ` Did you mean ${plain}, without the $?` : "";
    errors.set(name, {
      source: "parser",
      code: "unset-state",
      severity: "warning",
      statementId,
      message: `${name} is read, but nothing gives it a value.${meant}`,
      ...!meant && { hint: `Give it a starting value: ${name} = ...` }
    });
  }
  return errors;
}
function parse(parser, bundle, isStreaming) {
  let parseError = bundle.error ? {
    source: "parser",
    code: "parse-failed",
    message: bundle.error
  } : null;
  if (!bundle.program) return {
    result: null,
    parseError
  };
  try {
    return {
      result: parser.set(bundle.program, !isStreaming),
      parseError
    };
  } catch (e) {
    parseError = {
      source: "parser",
      code: "parse-exception",
      message: `Parser crashed: ${e instanceof Error ? e.message : String(e)}`,
      hint: "The response may contain syntax the parser cannot handle"
    };
    return {
      result: null,
      parseError
    };
  }
}
var queryErrorsOf = (snapshot) => snapshot.__openui_errors.filter((error) => error.source === "query");
function createRendererRuntime(options) {
  const { library: library2 } = options;
  const callbacks = () => options.callbacks?.() ?? {};
  const onStateUpdate = () => callbacks().onStateUpdate;
  const schema = library2.toJSONSchema();
  const parser = createStreamingParser(schema, library2.root);
  const functions = libraryFunctions(schema, library2.functions);
  const store = createStore();
  const fields = createFieldAccess(store, onStateUpdate);
  const toolProvider = createToolProvider(() => options.toolProvider?.());
  const lifecycle = createStoreLifecycle();
  const reporter = createErrorReporter();
  let settled = {
    revision: null,
    names: /* @__PURE__ */ new Set()
  };
  let runtimeErrors = [];
  let last = null;
  let lastOut = null;
  let committedOut = null;
  const memo = {
    bundle: slot(),
    parsed: slot(),
    queryManager: slot(),
    context: slot(),
    scriptDeps: slot(),
    trigger: slot(),
    applyDefault: slot(),
    view: slot(),
    evaluated: slot(),
    queryErrors: slot(),
    tree: slot(),
    out: slot()
  };
  function evaluateTree(frame) {
    const { result } = frame;
    if (!result?.root && !result?.rootExpression) return {
      root: result?.root ?? null,
      result,
      runtimeErrors
    };
    const errors = [];
    const evalCtx = {
      ctx: frame.view.evaluationContext,
      library: library2,
      store,
      errors
    };
    try {
      const evaluatedRoot = evaluateRoot(result, evalCtx);
      runtimeErrors = errors;
      return {
        root: evaluatedRoot,
        result: {
          ...result,
          root: evaluatedRoot
        },
        runtimeErrors
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push({
        source: "runtime",
        code: "runtime-error",
        message: `Prop evaluation failed: ${msg}`
      });
      runtimeErrors = errors;
      return {
        root: result.root,
        result,
        runtimeErrors
      };
    }
  }
  let evaluatedSnapshots = null;
  function evaluateFrame(frame) {
    const { queryManager, evaluationContext } = frame.view;
    const snapshot = queryManager.getSnapshot();
    evaluatedSnapshots = {
      store: store.getSnapshot(),
      queries: snapshot
    };
    const evaluated = memo.evaluated([
      frame.result,
      evaluationContext,
      store.getSnapshot(),
      snapshot
    ], () => evaluateTree(frame));
    const isQueryLoading = snapshot.__openui_loading.length > 0 || frame.inputStreaming && frame.bundleBlocked && (frame.result?.queryStatements.length ?? 0) > 0;
    const queryErrors = memo.queryErrors([snapshot], () => queryErrorsOf(snapshot));
    return {
      evaluated,
      tree: memo.tree([
        evaluated,
        isQueryLoading,
        queryErrors
      ], () => ({
        root: evaluated.root,
        isQueryLoading,
        queryErrors
      })),
      snapshot
    };
  }
  function render(response, isStreaming) {
    const bundle = memo.bundle([response, isStreaming], () => parseResponseBundle(response, isStreaming));
    const blocked = isStreaming || !bundle.complete || !!bundle.error;
    const bundleBlocked = bundle.isBundle && blocked;
    if (!blocked) settled = {
      revision: "scriptRevision" in bundle ? bundle.scriptRevision ?? null : null,
      names: bundle.scripts
    };
    const scripts = settled;
    const parsed = memo.parsed([
      bundle.program,
      bundle.error,
      isStreaming
    ], () => parse(parser, bundle, isStreaming));
    const provider = options.toolProvider?.() != null ? toolProvider : null;
    const queryManager = memo.queryManager([provider], () => createQueryManager(provider));
    const evaluationContext = memo.context([queryManager], () => ({
      getState: (name) => unwrapFieldValue(store.get(name)),
      resolveRef: (name) => {
        const mutResult = queryManager.getMutationResult(name);
        if (mutResult) return mutResult;
        return queryManager.getResult(name);
      },
      functions,
      actions: schema.actions
    }));
    const scriptDeps = memo.scriptDeps([scripts.revision, scripts.names], () => {
      const { revision, names } = scripts;
      return (toolName) => names.has(toolName) ? { __openuiScriptRevision: revision } : void 0;
    });
    const triggerAction = memo.trigger([
      bundleBlocked,
      queryManager,
      evaluationContext
    ], () => createTriggerAction({
      bundleBlocked,
      queryManager,
      evaluationContext,
      store,
      actions: schema.actions,
      getFormPayload: fields.getFormPayload,
      onAction: () => callbacks().onAction,
      getParseResult: () => last?.result ?? null
    }));
    const applyDefault = memo.applyDefault([blocked], () => createApplyDefault(blocked, fields.setFieldValue));
    const view = {
      isStreaming: blocked,
      store,
      queryManager,
      evaluationContext,
      triggerAction,
      getFieldValue: fields.getFieldValue,
      setFieldValue: fields.setFieldValue,
      applyDefault
    };
    const inputs = {
      view: memo.view(Object.values(view), () => view),
      program: bundle.program,
      result: parsed.result,
      parseError: parsed.parseError,
      inputStreaming: isStreaming,
      bundleBlocked,
      scriptDeps,
      initialState: options.initialState?.()
    };
    const { evaluated, tree, snapshot } = evaluateFrame(inputs);
    const frame = {
      ...inputs,
      evaluated,
      querySnapshot: snapshot
    };
    last = frame;
    lastOut = memo.out([tree, ...Object.values(frame)], () => ({
      view: frame.view,
      tree
    }));
    return lastOut;
  }
  let mounted = false;
  const listeners = /* @__PURE__ */ new Set();
  const notify = () => {
    for (const listener of [...listeners]) listener();
  };
  let attached = null;
  let releaseStore = null;
  let stopListening = null;
  const steps3 = {
    initState: step(),
    syncQueries: step(),
    syncMutations: step(),
    errors: step(),
    parseResult: step()
  };
  function reconcileQueries(queryManager) {
    if (attached?.queryManager === queryManager) return;
    attached?.release();
    queryManager.activate();
    const unsubscribe = queryManager.subscribe(notify);
    attached = {
      queryManager,
      release: () => {
        unsubscribe();
        queryManager.dispose();
      }
    };
  }
  const deliverParseResult = (frame) => callbacks().onParseResult?.(frame.result);
  function commit() {
    const frame = last;
    if (!mounted || !frame) return;
    try {
      commitFrame(frame);
    } finally {
      if (mounted && !stopListening) stopListening = lifecycle.listen(store, onStateUpdate);
    }
  }
  function commitFrame(frame) {
    const { view, result } = frame;
    reconcileQueries(view.queryManager);
    steps3.initState([result?.stateDeclarations, frame.initialState], () => lifecycle.initialize(store, result?.stateDeclarations, frame.initialState));
    steps3.syncQueries([
      view.isStreaming,
      result?.queryStatements,
      view.queryManager,
      view.evaluationContext,
      frame.scriptDeps,
      store.getSnapshot()
    ], () => {
      if (view.isStreaming) return;
      view.queryManager.evaluateStatements(result?.queryStatements ?? [], view.evaluationContext, { extraDeps: frame.scriptDeps });
    });
    steps3.syncMutations([
      view.isStreaming,
      result?.mutationStatements,
      view.evaluationContext,
      view.queryManager
    ], () => {
      if (view.isStreaming) return;
      const nodes = (result?.mutationStatements ?? []).map((mn) => ({
        statementId: mn.statementId,
        toolName: mn.toolAST ? evaluate(mn.toolAST, view.evaluationContext) : ""
      }));
      view.queryManager.registerMutations(nodes);
    });
    committed = frame;
    committedOut = lastOut;
    steps3.errors([
      frame.inputStreaming,
      frame.program,
      result,
      frame.evaluated.result,
      frame.querySnapshot
    ], () => reportFor(frame));
    if (reportSkipped) {
      reportSkipped = false;
      reportFor(frame);
    }
    steps3.parseResult([result], () => deliverParseResult(frame));
  }
  function registeredSinceRender(frame) {
    const read = frame.querySnapshot;
    const now2 = frame.view.queryManager.getSnapshot();
    if (now2 === read) return false;
    return (frame.result?.queryStatements ?? []).some(({ statementId }) => !(statementId in read) && statementId in now2);
  }
  function reportFor(frame) {
    reporter.report({
      response: frame.program,
      isStreaming: frame.inputStreaming,
      result: frame.result,
      library: library2,
      parseError: frame.parseError,
      unsetState: options.reportUnsetState && frame.result && !frame.view.isStreaming ? unsetState(frame.result, library2, frame.initialState) : [],
      runtimeErrors: frame.evaluated.runtimeErrors,
      queryErrors: frame.querySnapshot.__openui_errors,
      settled: !registeredSinceRender(frame)
    }, callbacks().onError);
  }
  let committed = null;
  let reportQueued = false;
  let reportSkipped = false;
  function renderErrorsChanged() {
    if (!mounted || reportQueued) return;
    reportQueued = true;
    queueMicrotask(() => {
      reportQueued = false;
      if (!mounted || !committed) return;
      if (lastOut !== committedOut) reportSkipped = true;
      else reportFor(committed);
    });
  }
  function mount() {
    if (mounted) return;
    mounted = true;
    releaseStore = store.subscribe(notify);
    if (last && evaluatedSnapshots && (evaluatedSnapshots.store !== store.getSnapshot() || evaluatedSnapshots.queries !== last.view.queryManager.getSnapshot())) notify();
    commit();
  }
  function unmount() {
    if (!mounted) return;
    mounted = false;
    attached?.release();
    attached = null;
    steps3.syncQueries = step();
    steps3.syncMutations = step();
    stopListening?.();
    stopListening = null;
    releaseStore?.();
    releaseStore = null;
    committed = null;
    committedOut = null;
    reportSkipped = false;
    reporter.clearRenderErrors();
  }
  return {
    render,
    mount,
    commit,
    unmount,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    retry() {
      if (!last || last.bundleBlocked) return;
      const { queryManager } = last.view;
      queryManager.invalidate(queryErrorsOf(queryManager.getSnapshot()).map((e) => e.statementId));
    },
    getParseResult: () => last?.result ?? null,
    setRenderError(owner, failure) {
      if (reporter.setRenderError(owner, failure, !!last?.inputStreaming)) renderErrorsChanged();
    },
    reportOnServer() {
      if (!last) return;
      deliverParseResult(last);
      reportFor(last);
    }
  };
}
function createIds() {
  const seen = /* @__PURE__ */ new Map();
  const given = /* @__PURE__ */ new Map();
  const callsInLoops = /* @__PURE__ */ new WeakMap();
  function loopsIn(root) {
    if (!root) return /* @__PURE__ */ new Set();
    let calls = callsInLoops.get(root);
    if (!calls) callsInLoops.set(root, calls = findLoops(root));
    return calls;
  }
  function identify(call, found3, ours) {
    const before = seen.get(call) ?? [];
    const now2 = found3.map((f) => ({
      id: "",
      name: f.name,
      near: f.near(),
      does: JSON.stringify(f.action) ?? ""
    }));
    const free = new Set(before);
    const take = (copy, from) => {
      if (!from) return;
      copy.id = from.id;
      free.delete(from);
    };
    const left = () => now2.filter((copy) => !copy.id);
    const only = (copies, like) => {
      const same = copies.filter((c) => c.name === like.name && c.near === like.near);
      return same.length === 1 ? same[0] : void 0;
    };
    const key = (c) => `${c.name}
${c.near}
${c.does}`;
    const byKey = /* @__PURE__ */ new Map();
    for (const c of before) byKey.set(key(c), [...byKey.get(key(c)) ?? [], c]);
    for (const copy of now2) take(copy, byKey.get(key(copy))?.shift());
    for (const copy of left()) if (only(now2, copy)) take(copy, only([...free], copy));
    if (before.length === now2.length) for (const [i, copy] of now2.entries()) {
      const old = before[i];
      if (copy.id || !free.has(old)) continue;
      const alike = copy.near !== "" && copy.near === old.near || copy.does === old.does;
      if (ours || alike) take(copy, old);
    }
    for (const copy of left()) {
      const n = (given.get(call) ?? 0) + 1;
      given.set(call, n);
      copy.id = `#${call}:${n}`;
    }
    seen.set(call, now2);
    return now2.map((copy) => copy.id);
  }
  return { of(found3, root, ours = false) {
    const loops = loopsIn(root);
    const calls = /* @__PURE__ */ new Map();
    found3.forEach(({ call }, i) => calls.set(call, [...calls.get(call) ?? [], i]));
    const ids = [];
    for (const [call, at] of calls) {
      const copies = loops.has(found3[at[0]].el.componentId ?? "") ? identify(call, at.map((i) => found3[i]), ours) : at.map((_, n) => n === 0 ? `#${call}` : `#${call}:${n + 1}`);
      at.forEach((i, n) => ids[i] = copies[n]);
    }
    for (const call of seen.keys()) if (!calls.has(call)) seen.delete(call);
    return ids;
  } };
}
function findLoops(root) {
  const calls = /* @__PURE__ */ new Set();
  const visit = (value, inLoop) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) return value.forEach((v) => visit(v, inLoop));
    const node = value;
    if (inLoop && node.componentId) calls.add(node.componentId);
    const isEach = node.k === "Comp" && node.name === "Each";
    for (const child of Object.values(node)) visit(child, inLoop || isEach);
  };
  visit(root, false);
  return calls;
}
var isPlan = (value) => typeof value === "object" && value !== null && Array.isArray(value.steps);
var isIdle = (action2) => isPlan(action2) && action2.steps.length === 0;
var callsTool = (action2) => isPlan(action2) && action2.steps.some((s) => s.type === ACTION_STEPS.Run && s.refType === "mutation");
function needsValidation(variant, action2) {
  if (variant === "secondary") return false;
  if (!isPlan(action2)) return true;
  return callsTool(action2) || action2.steps.some((s) => s.type === ACTION_STEPS.ToAssistant || s.type === "custom_action");
}
function shareLook(share) {
  return (isPlan(share) ? share.steps[0]?.type === ACTION_STEPS.OpenUrl : share?.type === "open_url") ? {
    icon: "↗",
    title: "Open link"
  } : {
    icon: "⧉",
    title: "Copy"
  };
}
var isOn = (value) => value === true || value === "true";
function num(value, fallback) {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}
function sliderRange(props) {
  const [a, b] = [num(props.min, 0), num(props.max, 1)];
  return {
    min: Math.min(a, b),
    max: Math.max(a, b),
    step: Math.max(0, num(props.step, 0.01))
  };
}
function choicesIn(items) {
  return (Array.isArray(items) ? items : []).filter((i) => isElementNode(i) && i.typeName === "SelectItem").map((i) => {
    const p = i.props;
    const value = String(p.value ?? "");
    return {
      value,
      label: String(p.label ?? value)
    };
  });
}
function tabsIn(items) {
  return (Array.isArray(items) ? items : []).filter((i) => !!i && typeof i === "object").filter((i) => i.value != null).map((i) => ({
    value: String(i.value),
    label: String(i.label ?? i.value),
    children: i.children ?? null
  }));
}
function idOfTarget(target) {
  if (isElementNode(target)) return target.statementId ?? target.componentId;
  if (Array.isArray(target)) {
    for (const item of target.flat(Infinity)) {
      const id = idOfTarget(item);
      if (id) return id;
    }
    return;
  }
  return typeof target === "string" ? target : void 0;
}
var REFERENCES = {
  Label: ["target"],
  Arrow: ["from", "to"],
  Select: ["items"]
};
function walk(root, view, openTab) {
  const out = {
    controls: [],
    timers: [],
    tabs: []
  };
  const copies = /* @__PURE__ */ new Map();
  function visit(value, scope) {
    if (Array.isArray(value)) for (const item of value) visit(item, scope);
    else if (isElementNode(value)) visitElement(value, scope);
    else if (value && typeof value === "object" && isPlainObject(value)) for (const item of Object.values(value)) visit(item, scope);
  }
  function visitElement(el, scope) {
    const props = el.props;
    const call = el.componentId ?? el.statementId ?? el.typeName;
    const key = `${scope.path}/${call}`;
    const copy = copies.get(key) ?? 0;
    copies.set(key, copy + 1);
    const path = `${key}#${copy}`;
    const { form } = scope;
    const add = (kind, names, more, id = "") => {
      const { blocked: blocked2, value = () => void 0, ...rest } = more;
      const name = firstWords(names, el.typeName);
      out.controls.push({
        kind,
        name,
        call: call + id,
        el,
        form,
        path: path + id,
        blocked: scope.blocked ?? (blocked2 || void 0),
        near: () => wordsNear(el, scope.around, name),
        value,
        isNamed: names.some((words) => String(words ?? "").trim() !== ""),
        repeat: scope.around.filter((level) => level.el.typeName === "Repeat").at(-1)?.el,
        ...rest
      });
    };
    const idle = (action2) => isIdle(action2) && NOTHING_TO_DO;
    const inside = (child, more = {}) => {
      const { beside, ...rest } = more;
      const around = [{
        el,
        child,
        beside
      }, ...scope.around];
      visit(child, {
        ...scope,
        path,
        around,
        ...rest
      });
    };
    const field = () => fieldOf(el, form, view).value;
    switch (el.typeName) {
      case "Button":
        add("button", [props.label], {
          action: props.action,
          blocked: idle(props.action)
        });
        if (props.share) {
          add("button", [shareLook(props.share).title], { action: props.share }, ".share");
          const button = out.controls.at(-1);
          button.near = () => short(String(props.label ?? ""));
        }
        return;
      case "Toggle":
        if (props.onSwitch == null) add("toggle", [props.label, props.name], { value: () => isOn(field()) });
        else {
          const { onSwitch: action2, value } = props;
          add("toggle", [props.label, props.name], {
            action: action2,
            blocked: idle(action2),
            value: () => isOn(value)
          });
        }
        return;
      case "Input":
        add("input", [props.placeholder, props.name], { value: () => String(field() ?? "") });
        return;
      case "Select":
        add("select", [props.name], { value: () => {
          const value = String(field() ?? "");
          return choicesIn(props.items).some((c) => c.value === value) ? value : null;
        } });
        return;
      case "Slider":
        add("slider", [props.label, props.name], { value: () => {
          const { min, max } = sliderRange(props);
          return Math.min(max, Math.max(min, num(field(), min)));
        } });
        return;
      case "Timer":
        if (!scope.blocked) out.timers.push({
          el,
          call,
          path
        });
        return;
      case "Tabs": {
        const items = tabsIn(props.items);
        out.tabs.push({
          el,
          call,
          path
        });
        const wanted = isBound(props.value) ? field() : openTab(el, path);
        const open = items.find((item) => item.value === String(wanted ?? "")) ?? items[0];
        for (const item of items) {
          const tab = {
            value: item.value,
            tabs: path
          };
          add("tab", [item.label], {
            tab,
            value: () => item === open
          }, `.${item.value}`);
        }
        for (const item of items) {
          const closed = {
            code: "hidden",
            why: `it is in the tab "${item.label}", which isn't open`
          };
          inside(item.children, {
            beside: [item.label],
            path: `${path}.${item.value}`,
            blocked: scope.blocked ?? (item === open ? void 0 : closed)
          });
        }
        return;
      }
      case "Table": {
        const columns = (Array.isArray(props.columns) ? props.columns : []).filter((c) => isElementNode(c) && c.typeName === "Col").map((c) => Array.isArray(c.props.data) ? c.props.data : []);
        const rows = Math.max(0, ...columns.map((data) => data.length));
        for (let r = 0; r < rows; r++) {
          const beside = columns.map((data) => data[r]);
          for (const [c, cell] of beside.entries()) if (cell && typeof cell === "object") inside(cell, {
            beside,
            path: `${path}.${r}.${c}`
          });
        }
        return;
      }
    }
    const hidden = isHidden(el);
    const blocked = scope.blocked ?? (hidden ? HIDDEN : void 0);
    const act = props.onClick ?? props.action;
    if (act != null) {
      const names = [
        props.label,
        props.options?.name,
        el.statementId
      ];
      add(props.onClick != null ? "part" : "button", names, {
        action: act,
        blocked: blocked ?? idle(act)
      });
    }
    const skip = REFERENCES[el.typeName];
    for (const [key2, value] of Object.entries(props)) if (value && typeof value === "object" && !skip?.includes(key2)) inside(value, {
      blocked,
      form: el.typeName === "Form" ? textOf(props.name) : form
    });
  }
  visit(root, {
    path: "",
    form: void 0,
    around: []
  });
  return out;
}
function fieldOf(el, form, view) {
  return resolveStateField(String(el.props.name ?? ""), el.props.value, view.store, view.evaluationContext, (name) => view.getFieldValue(form, name), (name, next) => view.setFieldValue(form, el.typeName.toLowerCase(), name, next));
}
var isBound = (value) => value?.__reactive === "assign";
var NOTHING_TO_DO = {
  code: "disabled",
  why: "it has nothing to do"
};
var HIDDEN = {
  code: "hidden",
  why: "it is hidden"
};
function isHidden({ typeName, props }) {
  if (props.options?.hidden) return true;
  return typeName === "Repeat" && !(Number(props.count) >= 0.5);
}
function isPlainObject(value) {
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
var textOf = (value) => value == null ? void 0 : String(value);
function firstWords(names, otherwise) {
  for (const name of names) {
    const words = String(name ?? "").trim();
    if (words) return words;
  }
  return otherwise;
}
var LONGEST = 80;
var short = (words) => {
  const text2 = words.replace(/\s+/g, " ").trim();
  return text2.length > LONGEST ? `${text2.slice(0, LONGEST - 1).trimEnd()}…` : text2;
};
function wordsNear(el, around, name) {
  let child = el;
  const ids = /* @__PURE__ */ new Set([el.statementId, el.componentId]);
  for (const level of around) {
    const { props, typeName } = level.el;
    const items = level.beside ?? [level.child].flat(Infinity);
    const labels = items.filter((i) => isElementNode(i) && i.typeName === "Label").filter((i) => ids.has(idOfTarget(i.props.target))).map((i) => String(i.props.text ?? ""));
    const isRow = level.beside !== void 0 || props.direction === "row";
    const words = labels.join(" ") || (isRow ? wordsBeside(items, child) : wordsAbove(items, child)) || String(props.title ?? "");
    if (words.trim() && words.trim() !== name) return short(words);
    if (typeName === "Figure") return "";
    child = level.el;
    ids.add(child.statementId).add(child.componentId);
  }
  return "";
}
function wordsBeside(items, child) {
  const others = items.filter((item) => item !== child);
  const texts = others.map((item) => wordsIn(item)).filter(Boolean);
  if (texts.length > 0) return texts.join(" ");
  return others.filter((i) => isElementNode(i) && i.typeName === "Toggle").map((i) => String(i.props.label ?? "")).join(" ");
}
function wordsAbove(items, child) {
  let isNext = true;
  for (let i = items.indexOf(child) - 1; i >= 0; i--) {
    const item = items[i];
    const isText = isElementNode(item) && /^(Text|Tag|Metric)$/.test(item.typeName);
    if (isText && (isNext || item.props.variant === "heading")) return wordsIn(item);
    if (!isText) isNext = false;
  }
  return "";
}
function wordsIn(value) {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(wordsIn).filter(Boolean).join(" ");
  if (!isElementNode(value)) return "";
  const { text: text2, label, value: shown, title, children } = value.props;
  switch (value.typeName) {
    case "Text":
    case "Tag":
    case "Note":
      return String(text2 ?? "");
    case "Metric":
      return `${label ?? ""} ${shown ?? ""}`.trim();
    default:
      return [wordsIn(title), wordsIn(children)].filter(Boolean).join(" ");
  }
}
var ControlError = class extends Error {
  code;
  /** Which step was refused, from 0. */
  step = 0;
  constructor(code, message) {
    super(message);
    this.name = "ControlError";
    this.code = code;
  }
};
function createControlDesk(around) {
  const ids = createIds();
  let origin = "person";
  let batch = null;
  let last = null;
  function acting(who, act2) {
    const before = origin;
    origin = who;
    try {
      return act2();
    } finally {
      origin = before;
    }
  }
  const handlers = {
    /** Read by lang-core as an action starts, so it stands for who starts it. */
    get onAction() {
      const by = origin;
      const held = by === "host" ? batch : null;
      return (event) => {
        const signed = {
          ...event,
          origin: by
        };
        if (held && held === batch) held.actions.push(signed);
        else around.onAction?.()?.(signed);
      };
    },
    onStateUpdate(state) {
      if (batch) batch.heard = true;
      else around.onStateUpdate?.()?.(state);
    }
  };
  function inTurn(work) {
    const done = last ? last.then(work, work) : work();
    const settled = done.then(() => {
    }, () => {
    });
    last = settled;
    settled.then(() => {
      if (last === settled) last = null;
    });
    return done;
  }
  function look() {
    const { root, view } = around.now();
    return {
      ...walk(root, view, (el, path) => {
        const opened = batch?.tabs.get(path);
        if (opened !== void 0) return opened;
        if (!batch) return around.openTab(el, path);
        if (!batch.tabsBefore.has(path)) batch.tabsBefore.set(path, around.openTab(el, path));
        return batch.tabsBefore.get(path);
      }),
      view
    };
  }
  const idsOf = (found3, ours) => ids.of(found3, around.parsed()?.root ?? null, ours);
  function isReady() {
    try {
      around.settle();
      return true;
    } catch (error) {
      if (error instanceof ControlError) return false;
      throw error;
    }
  }
  async function perform(steps3) {
    around.settle();
    const { store, queryManager } = around.now().view;
    const before = store.getSnapshot();
    const queries = queryManager.getSnapshot();
    const toolNames = (around.parsed()?.mutationStatements ?? []).map((m) => m.statementId);
    const tools = toolResults(toolNames, queryManager);
    const held = {
      actions: [],
      tabs: /* @__PURE__ */ new Map(),
      tabsBefore: /* @__PURE__ */ new Map(),
      heard: false
    };
    const filled = /* @__PURE__ */ new Set();
    const waits = [];
    let at = 0;
    let ours;
    batch = held;
    try {
      for (; at < steps3.length; at++) {
        const { controls, view } = look();
        const names = idsOf(controls, at > 0);
        const { control } = steps3[at];
        const it = typeof control === "object" ? control : pick(controls, names, control);
        const isLast = at === steps3.length - 1;
        const wait = act(it, steps3[at].value, controls, view, isLast, filled);
        wait?.catch(() => {
        });
        if (wait) waits.push(wait);
      }
      at = steps3.length - 1;
      idsOf(look().controls, true);
      ours = store.getSnapshot();
      await Promise.all(waits);
      const failure = failedTool(tools, toolResults(toolNames, queryManager));
      if (failure) throw new ControlError("failed", failure);
    } catch (error) {
      const now2 = store.getSnapshot();
      ours ??= now2;
      for (const key of Object.keys(ours)) if (!Object.is(ours[key], before[key]) && Object.is(now2[key], ours[key])) store.set(key, before[key]);
      finish(held, before);
      if (error instanceof ControlError) {
        error.step = at;
        if (steps3.length > 1) error.message = `Step ${at + 1}: ${error.message}`;
      }
      throw error;
    }
    const changed = !sameState(before, store.getSnapshot()) || held.tabs.size > 0 || queryManager.getSnapshot() !== queries;
    finish(held, before);
    for (const [path, value] of held.tabs) {
      const tabs = look().tabs.find((one) => one.path === path);
      if (tabs) around.setTab(tabs.el, path, value);
      around.settle();
    }
    if (filled.size > 0) around.passed(look().controls.filter(({ path }) => filled.has(path)));
    for (const event of held.actions) around.onAction?.()?.(event);
    return {
      changed,
      actions: held.actions
    };
  }
  function finish(held, before) {
    batch = null;
    around.settle();
    const { store } = around.now().view;
    if (held.heard && !isSame(before, store.getSnapshot())) around.onStateUpdate?.()?.(store.getSnapshot());
  }
  function act(it, value, all, view, isLast, filled) {
    const { kind, name, el, form, action: action2 } = it;
    const props = el.props;
    const run = (label, what) => {
      if (callsTool(what) && !isLast) throw new ControlError("order", `"${name}" calls a tool, which can't be taken back, so it has to be the last step`);
      return acting("host", () => view.triggerAction(label, form, what));
    };
    const write = (next) => {
      fieldOf(el, form, view).setValue(next);
      filled.add(it.path);
    };
    const given = value !== void 0 && value !== null;
    const wrong = (takes) => new ControlError("value", `"${name}" takes ${takes}, not ${JSON.stringify(value)}`);
    switch (kind) {
      case "button":
        if (given) throw wrong("no value");
        if (form && el.typeName === "Button" && action2 === props.action) {
          if (needsValidation(props.variant, action2)) {
            const fields = all.filter((f) => f.form === form && !f.blocked && f.kind === "input");
            for (const field of fields) {
              const problem2 = validate(field.value(), parseStructuredRules(field.el.props.rules));
              if (problem2) throw new ControlError("form", `"${name}" can't be pressed yet: "${field.name}" isn't right. ${problem2}`);
              filled.add(field.path);
            }
          }
        }
        return run(String(props.label ?? ""), action2);
      case "part":
        if (given) throw wrong("no value");
        return run(String(props.options?.name ?? ""), action2);
      case "tab":
        if (given) throw wrong("no value");
        if (it.value() === true) return;
        if (isBound(props.value)) fieldOf(el, form, view).setValue(it.tab.value);
        else batch.tabs.set(it.tab.tabs, it.tab.value);
        return;
      case "toggle":
        if (given && typeof value !== "boolean") throw wrong("true or false");
        if (value === it.value()) return;
        if (action2 === void 0) return write(!it.value());
        return run(String(props.label ?? ""), action2);
      case "input": {
        if (typeof value !== "string" && !(typeof value === "number" && Number.isFinite(value))) throw wrong("text");
        let text2 = String(value).replace(/[\r\n]+/g, "");
        if (props.rules?.email || props.rules?.url) text2 = text2.trim();
        return write(text2);
      }
      case "select": {
        const choices = choicesIn(props.items);
        const isLabel = choices.filter((c) => c.label === value);
        const choice = choices.find((c) => c.value === value) ?? (isLabel.length === 1 ? isLabel[0] : void 0);
        if (!choice) throw wrong(`one of ${quoted(choices.map((c) => c.value))}`);
        return write(choice.value);
      }
      case "slider": {
        const { min, max, step: step2 } = sliderRange(props);
        if (typeof value !== "number" || !(value >= min && value <= max)) throw wrong(`a number from ${min} to ${max}`);
        return write(toStep(value, min, max, step2));
      }
    }
  }
  return {
    acting,
    inTurn,
    handlers,
    walk: look,
    useFound: (it) => perform([{ control: it }]),
    get controls() {
      if (!isReady()) return [];
      const { controls } = look();
      const names = idsOf(controls);
      return controls.flatMap((it, i) => it.blocked ? [] : [describe(it, names[i])]);
    },
    get timers() {
      if (!isReady()) return [];
      return look().timers.flatMap((timer) => {
        const { seconds, action: action2, running } = timer.el.props;
        if (!(running === void 0 || !!running) || typeof seconds !== "number" || !(seconds >= 0) || !action2) return [];
        const says = (action2.steps ?? []).find((s) => s.type === "continue_conversation");
        return [{
          id: `#${timer.call}`,
          seconds,
          waiting: around.isWaiting(timer),
          ...says ? { message: String(says.message ?? "") } : {}
        }];
      });
    },
    use(which, value) {
      const steps3 = Array.isArray(which) ? which : [{
        control: which,
        value
      }];
      return inTurn(async () => {
        await Promise.resolve();
        return perform(steps3);
      });
    }
  };
}
var MOST_NAMES = 20;
var quoted = (names) => {
  return names.slice(0, MOST_NAMES).map((name) => `"${name}"`).join(", ") + (names.length > MOST_NAMES ? ", …" : "");
};
function pick(found3, ids, which) {
  const usable = found3.filter((it2) => !it2.blocked);
  const at = ids.indexOf(which);
  const named3 = found3.filter((it2) => it2.name === which);
  const ready = named3.filter((it2) => !it2.blocked);
  const it = at >= 0 ? found3[at] : ready.length === 1 ? ready[0] : named3[0];
  if (at < 0 && ready.length > 1) {
    const each = ready.slice(0, MOST_NAMES).map((one) => {
      const near = one.near();
      return `${ids[found3.indexOf(one)]}${near ? ` (${near})` : ""}`;
    });
    throw new ControlError("ambiguous", `${ready.length} controls are called "${which}". Use an id: ${each.join(", ")}`);
  }
  if (!it) {
    const names = [...new Set(usable.map((one) => one.name))];
    throw new ControlError("unknown", typeof which === "string" && which.startsWith("#") ? `Nothing has the id "${which}" now. It may be gone, so list the controls again` : `Nothing is called "${String(which)}". There is ${quoted(names) || "nothing to use"}`);
  }
  if (it.blocked) throw new ControlError(it.blocked.code, `"${it.name}" can't be used now: ${it.blocked.why}`);
  return it;
}
function describe(it, id) {
  const { kind, name, el } = it;
  const props = el.props;
  const near = it.near();
  const value = it.value();
  return {
    id,
    kind,
    name,
    ...near ? { near } : {},
    ...value !== void 0 ? { value } : {},
    ...kind === "slider" ? sliderRange(props) : {},
    ...kind === "select" ? { choices: choicesIn(props.items) } : {},
    ...kind === "input" && props.rules ? { rules: props.rules } : {}
  };
}
function toStep(value, min, max, step2) {
  if (step2 === 0) return value;
  const most = Math.floor((max - min) / step2 + 1e-9);
  const steps3 = Math.min(most, Math.round((value - min) / step2));
  return Number((min + steps3 * step2).toPrecision(12));
}
function toolResults(tools, from) {
  return new Map(tools.map((name) => [name, from.getMutationResult(name)]));
}
function failedTool(before, now2) {
  for (const [name, result] of now2) {
    if (result === before.get(name)) continue;
    if (result?.status === "error") return `"${name}" failed: ${String(result.error)}`;
  }
}
var isSame = (a, b) => [...Object.keys(a), ...Object.keys(b)].every((key) => Object.is(a[key], b[key]));
function sameState(a, b) {
  return [.../* @__PURE__ */ new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => {
    if (Object.is(a[key], b[key])) return true;
    try {
      return JSON.stringify(a[key]) === JSON.stringify(b[key]);
    } catch {
      return false;
    }
  });
}
var Host = defineComponent({
  name: "Host",
  props: z.object({ value: z.any() }),
  description: "Carries one expression from the host page",
  component: null
});
function createProgramReader(library2) {
  const host = createLibrary({
    components: [Host],
    functions: Object.values(library2.functions ?? {}),
    actions: Object.values(library2.actions ?? {}),
    root: "Host"
  });
  const parser = createParser(host.toJSONSchema(), "Host");
  function unknownNames(names, { program, parsed, view }) {
    const known = {
      ...parsed?.stateDeclarations,
      ...view.store.getSnapshot()
    };
    return names.filter((name) => !Object.hasOwn(known, name)).map((name) => {
      const plain = name.slice(1);
      const { meta } = parser.parse(`${program}
root = Host(${plain})`);
      return `There is no ${name} in the program${meta.unresolved.includes(plain) ? "" : `. Did you mean ${plain}, without the $?`}`;
    });
  }
  function read(source, running) {
    const { program, view } = running;
    const { root, meta, stateDeclarations } = parser.parse(`${program}
root = Host(${source.trim()}
)`);
    const errors = [...meta.errors];
    if (meta.incomplete) errors.push({ message: "It ends in the middle" });
    for (const name of meta.unresolved) errors.push({ message: `There is no statement "${name}"` });
    for (const message of unknownNames(Object.keys(stateDeclarations), running)) errors.push({ message });
    if (!root || errors.length > 0) throw problem(source, errors);
    const failures = [];
    const evaluated = evaluateElementProps(root, {
      ctx: view.evaluationContext,
      library: host,
      store: view.store,
      errors: failures
    });
    if (failures.length > 0) throw problem(source, failures);
    return evaluated.props.value;
  }
  return {
    read,
    plan(source, running) {
      const value = read(source, running);
      if (!value || typeof value !== "object" || !Array.isArray(value.steps)) throw problem(source, [{ message: "It is not an action, such as @Set($count, 1)" }]);
      return value;
    }
  };
}
function problem(source, errors) {
  const reasons = [...new Set(errors.map((e) => e.message))].join("; ");
  return /* @__PURE__ */ new Error(`Can't evaluate \`${source.trim()}\`: ${reasons || "it has no value"}`);
}
var MAX_RANGE = 1e4;
var RADIANS = Math.PI / 180;
var list = () => z.array(z.any());
var maybeList = () => list().nullish();
var asList = (value) => Array.isArray(value) ? value : value === null || value === void 0 ? [] : [value];
var text = (value) => value === null || value === void 0 ? "" : String(value);
var range = defineFunction({
  name: "Range",
  description: "The numbers 0, 1, … up to count - 1; use it with @Each to get an index",
  params: z.object({ count: z.number() }),
  returns: list(),
  fn: ({ count }) => Array.from({ length: Math.min(MAX_RANGE, Math.max(0, Math.floor(count))) }, (_, i) => i)
});
var concat = defineFunction({
  name: "Concat",
  description: "One list after the other; a single item counts as a list of one, so it also adds an item",
  params: z.object({
    first: z.any().optional(),
    second: z.any().optional()
  }),
  returns: list(),
  fn: ({ first, second }) => [...asList(first), ...asList(second)]
});
var replace = defineFunction({
  name: "Replace",
  description: "The list with the item at index (from 0) replaced by value",
  params: z.object({
    list: maybeList(),
    index: z.number(),
    value: z.any().optional()
  }),
  returns: list(),
  fn: ({ list: list2, index, value }) => asList(list2).map((item, i) => i === index ? value ?? null : item)
});
var slice = defineFunction({
  name: "Slice",
  description: "The part of a list or text from start (from 0) up to, not including, end; negative counts from the end",
  params: z.object({
    value: z.any().optional(),
    start: z.number(),
    end: z.number().optional()
  }),
  returns: z.any(),
  fn: ({ value, start, end }) => typeof value === "string" ? value.slice(start, end) : asList(value).slice(start, end)
});
var includes = defineFunction({
  name: "Includes",
  description: "Whether a list has the item, or a text contains the words",
  params: z.object({
    value: z.any().optional(),
    item: z.any().optional()
  }),
  returns: z.boolean(),
  fn: ({ value, item }) => typeof value === "string" ? value.includes(text(item)) : asList(value).some((entry) => entry == item)
});
var shuffle = defineFunction({
  name: "Shuffle",
  description: "The list in random order; only inside @Set",
  params: z.object({ list: maybeList() }),
  returns: list(),
  fn: ({ list: list2 }) => {
    const out = [...asList(list2)];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
});
var merge = defineFunction({
  name: "Merge",
  description: "The object with some fields changed or added, such as @Merge(task, {done: true})",
  params: z.object({
    object: z.any().optional(),
    changes: z.any().optional()
  }),
  returns: z.any(),
  fn: ({ object: object4, changes }) => ({
    ...object4 ?? {},
    ...changes ?? {}
  })
});
var split = defineFunction({
  name: "Split",
  description: 'Text cut into a list at every separator; "" gives its letters',
  params: z.object({
    text: z.any().optional(),
    separator: z.string()
  }),
  returns: list(),
  fn: ({ text: value, separator }) => separator === "" ? Array.from(text(value)) : text(value).split(separator)
});
var join = defineFunction({
  name: "Join",
  description: "A list as one text, with the separator between the items",
  params: z.object({
    list: maybeList(),
    separator: z.string()
  }),
  returns: z.string(),
  fn: ({ list: list2, separator }) => asList(list2).map(text).join(separator)
});
var lower = defineFunction({
  name: "Lower",
  description: "Text in small letters without spaces around it, to compare what someone typed",
  params: z.object({ text: z.any().optional() }),
  returns: z.string(),
  fn: ({ text: value }) => text(value).trim().toLowerCase()
});
var random = defineFunction({
  name: "Random",
  description: "A random whole number from min to max, both included; only inside @Set",
  params: z.object({
    min: z.number(),
    max: z.number()
  }),
  returns: z.number(),
  fn: ({ min, max }) => {
    const low = Math.ceil(Math.min(min, max));
    return low + Math.floor(Math.random() * (Math.floor(Math.max(min, max)) - low + 1));
  }
});
var two = (n) => String(n).padStart(2, "0");
var now = defineFunction({
  name: "Now",
  description: 'The local time: {date: "2026-01-31", weekday: "Saturday", hour, minute, second, seconds}, where seconds counts up for ever, for measuring time',
  params: z.object({}),
  returns: z.any(),
  fn: () => {
    const at = /* @__PURE__ */ new Date();
    return {
      date: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`,
      weekday: at.toLocaleDateString("en-US", { weekday: "long" }),
      hour: at.getHours(),
      minute: at.getMinutes(),
      second: at.getSeconds(),
      seconds: at.getTime() / 1e3
    };
  }
});
var pow = defineFunction({
  name: "Pow",
  description: "base to the power of exponent",
  params: z.object({
    base: z.number(),
    exponent: z.number()
  }),
  returns: z.number(),
  fn: ({ base, exponent }) => finite(base ** exponent)
});
var sqrt = defineFunction({
  name: "Sqrt",
  description: "Square root",
  params: z.object({ number: z.number() }),
  returns: z.number(),
  fn: ({ number }) => Math.sqrt(Math.max(0, number))
});
var sin = defineFunction({
  name: "Sin",
  description: "Sine of an angle in degrees",
  params: z.object({ degrees: z.number() }),
  returns: z.number(),
  fn: ({ degrees }) => Math.sin(degrees * RADIANS)
});
var cos = defineFunction({
  name: "Cos",
  description: "Cosine of an angle in degrees",
  params: z.object({ degrees: z.number() }),
  returns: z.number(),
  fn: ({ degrees }) => Math.cos(degrees * RADIANS)
});
function finite(n) {
  return Number.isFinite(n) ? n : 0;
}
var standardFunctions = [
  range,
  concat,
  replace,
  slice,
  includes,
  shuffle,
  merge,
  split,
  join,
  lower,
  random,
  now,
  pow,
  sqrt,
  sin,
  cos
];

// panel/node_modules/openui-threejs/dist/headless.mjs
import { z as z2 } from "zod/v4";
function createProgram({ library: library2, program, initialState, onAction }) {
  const problems = /* @__PURE__ */ new Map();
  const note = (errors) => {
    for (const e of errors) problems.set(`${e.statementId}|${e.message}`, e);
  };
  const runtime = createRendererRuntime({
    library: library2,
    reportUnsetState: true,
    initialState: () => initialState,
    callbacks: () => ({
      onAction: desk.handlers.onAction,
      onError: note
    })
  });
  const reader = createProgramReader(library2);
  const firstRuns = /* @__PURE__ */ new Set();
  const openTabs = /* @__PURE__ */ new Map();
  let disposed = false;
  const desk = createControlDesk({
    settle() {
      if (disposed) throw new ControlError("unavailable", "No program is running");
      refresh();
    },
    now: () => {
      const { view, tree } = runtime.render(program, false);
      return {
        view,
        root: tree.root
      };
    },
    parsed: () => runtime.getParseResult(),
    openTab: ({ props }, path) => openTabs.get(path) ?? (typeof props.value === "string" ? props.value : void 0),
    setTab: (_el, path, value) => void openTabs.set(path, value),
    isWaiting: ({ el, path }) => el.props.seconds !== 0 || !firstRuns.has(path),
    passed: () => {
    },
    onAction: () => onAction
  });
  let out = runtime.render(program, false);
  runtime.mount();
  const refresh = () => {
    out = runtime.render(program, false);
    runtime.commit();
    out = runtime.render(program, false);
    applyDefaults();
  };
  function applyDefaults() {
    const { view } = out;
    for (const { kind, el, form, action: action2, blocked } of desk.walk().controls) {
      const { name, value } = el.props;
      if (!FIELDS.has(kind) || blocked || action2 !== void 0 || !name || isBound(value)) continue;
      view.applyDefault({
        formName: form,
        componentType: kind,
        name: String(name),
        existingValue: view.getFieldValue(form, String(name)),
        defaultValue: value ?? void 0
      });
    }
    out = runtime.render(program, false);
  }
  refresh();
  const { meta } = runtime.getParseResult() ?? {};
  for (const name of meta?.unresolved ?? []) note([{
    source: "parser",
    code: "runtime-error",
    statementId: name,
    message: `There is no statement "${name}"`
  }]);
  const running = () => ({
    program,
    parsed: runtime.getParseResult(),
    view: out.view
  });
  function* elements(value = out.tree.root) {
    if (Array.isArray(value)) for (const item of value) yield* elements(item);
    else if (isElementNode(value)) {
      yield value;
      for (const prop of Object.values(value.props)) yield* elements(prop);
    } else if (value && typeof value === "object" && !isPlan(value)) for (const item of Object.values(value)) yield* elements(item);
  }
  const tappable = ({ kind, isNamed, blocked, el, action: action2 }) => isNamed && !blocked && (kind === "button" || kind === "toggle" || kind === "part") && (action2 === void 0 || action2 !== el.props.share);
  return {
    get problems() {
      return [...problems.values()];
    },
    get state() {
      const all = Object.entries(out.view.store.getSnapshot());
      return Object.fromEntries(all.filter(([name]) => !name.startsWith("__")));
    },
    unused: meta?.orphaned ?? [],
    get elements() {
      return [...elements()];
    },
    get targets() {
      const found3 = desk.walk().controls.filter(tappable);
      return [...new Set(found3.map(({ name }) => name))];
    },
    get controls() {
      return desk.controls;
    },
    get timers() {
      return desk.timers;
    },
    use: desk.use,
    read: (expression) => reader.read(expression, running()),
    run: (action2) => desk.inTurn(async () => {
      const plan = reader.plan(action2, running());
      await desk.acting("host", () => out.view.triggerAction("", void 0, plan));
      refresh();
    }),
    tap: (name) => desk.inTurn(async () => {
      const target = desk.walk().controls.find((it) => tappable(it) && it.name === name);
      if (!target) return false;
      try {
        await desk.useFound(target);
        return true;
      } catch (error) {
        if (error instanceof ControlError) return false;
        throw error;
      }
    }),
    tick: (once) => desk.inTurn(async () => {
      let count = 0;
      const { timers } = desk.walk();
      const here = new Set(timers.map(({ path }) => path));
      for (const path of firstRuns) if (!here.has(path)) firstRuns.delete(path);
      for (const { el, path } of timers) {
        const { seconds, action: action2, running: running2 } = el.props;
        if (!isPlan(action2)) continue;
        if (running2 !== void 0 && !running2) {
          firstRuns.delete(path);
          continue;
        }
        if (seconds === 0 ? firstRuns.has(path) : once) continue;
        if (seconds === 0) firstRuns.add(path);
        count++;
        await desk.acting("timer", () => out.view.triggerAction("", void 0, action2));
      }
      if (count > 0) refresh();
      return count;
    }),
    dispose() {
      disposed = true;
      runtime.unmount();
    }
  };
}
var FIELDS = /* @__PURE__ */ new Set([
  "input",
  "select",
  "slider",
  "toggle"
]);
function libraryFromOutline({ root, schema, bindings }, functions = []) {
  return {
    ...createLibrary({
      components: Object.keys(schema.properties ?? {}).map((name) => defineComponent({
        name,
        description: "",
        component: null,
        props: z2.object(Object.fromEntries((bindings[name] ?? []).map((key) => [key, reactive(z2.any())])))
      })),
      functions,
      root
    }),
    toJSONSchema: () => schema
  };
}

// panel/node_modules/@openuidev/lang-core/dist/validation-Bv8wBmzC.mjs
import { literal as literal2, object as object2, z as z3 } from "zod/v4";
var promptNames2 = /* @__PURE__ */ new WeakMap();
function tagPromptName2(schema, id) {
  promptNames2.set(schema, id);
}
var actionRefTags2 = /* @__PURE__ */ new WeakMap();
function actionRef2(name, data) {
  actionRefTags2.set(data, name);
  return data;
}
function assertV4Schema2(schema, componentName) {
  if (schema != null && typeof schema === "object" && "_def" in schema && !("_zod" in schema)) throw new Error(`[OpenUI] Component "${componentName}" was defined with a Zod 3 schema. OpenUI requires Zod 4 schemas. If you're on zod@3.25+, import from "zod/v4" instead of "zod". See: https://zod.dev/v4/versioning`);
}
function assertParamsObject2(params, name) {
  assertV4Schema2(params, name);
  if (params?._zod?.def.type !== "object") throw new Error(`[OpenUI] "${name}" params must be a z.object().`);
}
function defineFunction2(config) {
  assertParamsObject2(config.params, config.name);
  if (config.returns) assertV4Schema2(config.returns, config.name);
  return config;
}
function defineAction2(config) {
  assertParamsObject2(config.params, config.name);
  const data = object2({
    type: literal2(config.name),
    params: config.params
  });
  return {
    ...config,
    ref: actionRef2(config.name, data)
  };
}
function resolveField2(obj, path) {
  if (!path || obj == null) return void 0;
  if (!path.includes(".")) return obj[path];
  let cur = obj;
  for (const p of path.split(".")) {
    if (cur == null) return void 0;
    cur = cur[p];
  }
  return cur;
}
function toNumber2(val) {
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const n = Number(val);
    return isNaN(n) ? 0 : n;
  }
  if (typeof val === "boolean") return val ? 1 : 0;
  return 0;
}
var sumOf2 = (arr) => arr.reduce((a, b) => a + toNumber2(b), 0);
var elementwise2 = (value, fn) => Array.isArray(value) ? value.map((item) => elementwise2(item, fn)) : fn(toNumber2(value));
var numberOrList2 = () => z3.union([z3.number(), z3.array(z3.number())]);
var array2 = () => z3.array(z3.any());
var numbers2 = () => z3.object({ numbers: z3.array(z3.number()) });
var builtins2 = [
  defineFunction2({
    name: "Count",
    description: "Returns array length",
    params: z3.object({ array: array2() }),
    returns: z3.number(),
    fn: ({ array: array3 }) => Array.isArray(array3) ? array3.length : 0
  }),
  defineFunction2({
    name: "First",
    description: "Returns first element of array",
    params: z3.object({ array: array2() }),
    returns: z3.any(),
    fn: ({ array: array3 }) => Array.isArray(array3) ? array3[0] ?? null : null
  }),
  defineFunction2({
    name: "Last",
    description: "Returns last element of array",
    params: z3.object({ array: array2() }),
    returns: z3.any(),
    fn: ({ array: array3 }) => Array.isArray(array3) ? array3[array3.length - 1] ?? null : null
  }),
  defineFunction2({
    name: "Sum",
    description: "Sum of numeric array",
    params: numbers2(),
    returns: z3.number(),
    fn: ({ numbers: numbers3 }) => Array.isArray(numbers3) ? sumOf2(numbers3) : 0
  }),
  defineFunction2({
    name: "Avg",
    description: "Average of numeric array",
    params: numbers2(),
    returns: z3.number(),
    fn: ({ numbers: numbers3 }) => Array.isArray(numbers3) && numbers3.length ? sumOf2(numbers3) / numbers3.length : 0
  }),
  defineFunction2({
    name: "Min",
    description: "Minimum value in array",
    params: numbers2(),
    returns: z3.number(),
    fn: ({ numbers: numbers3 }) => Array.isArray(numbers3) && numbers3.length ? numbers3.reduce((acc, b) => Math.min(acc, toNumber2(b)), toNumber2(numbers3[0])) : 0
  }),
  defineFunction2({
    name: "Max",
    description: "Maximum value in array",
    params: numbers2(),
    returns: z3.number(),
    fn: ({ numbers: numbers3 }) => Array.isArray(numbers3) && numbers3.length ? numbers3.reduce((acc, b) => Math.max(acc, toNumber2(b)), toNumber2(numbers3[0])) : 0
  }),
  defineFunction2({
    name: "Sort",
    description: 'Sort array by field. Direction: "asc" (default) or "desc"',
    params: z3.object({
      array: array2(),
      field: z3.string(),
      direction: z3.enum(["asc", "desc"]).optional()
    }),
    returns: array2(),
    fn: ({ array: array3, field, direction }) => {
      if (!Array.isArray(array3)) return array3;
      const f = String(field ?? "");
      const desc = String(direction ?? "asc") === "desc";
      return [...array3].sort((a, b) => {
        const av = f ? resolveField2(a, f) : a;
        const bv = f ? resolveField2(b, f) : b;
        const aIsNumeric = typeof av === "number" || typeof av === "string" && !isNaN(Number(av)) && av !== "";
        const bIsNumeric = typeof bv === "number" || typeof bv === "string" && !isNaN(Number(bv)) && bv !== "";
        if (aIsNumeric && bIsNumeric) {
          const diff = toNumber2(av) - toNumber2(bv);
          return desc ? -diff : diff;
        }
        const cmp = String(av ?? "").localeCompare(String(bv ?? ""));
        return desc ? -cmp : cmp;
      });
    }
  }),
  defineFunction2({
    name: "Filter",
    description: "Filter array by field value",
    params: z3.object({
      array: array2(),
      field: z3.string(),
      operator: z3.enum([
        "==",
        "!=",
        ">",
        "<",
        ">=",
        "<=",
        "contains"
      ]),
      value: z3.any()
    }),
    returns: array2(),
    fn: ({ array: array3, field, operator, value }) => {
      if (!Array.isArray(array3)) return [];
      const f = String(field ?? "");
      const o = String(operator ?? "==");
      return array3.filter((item) => {
        const v = f ? resolveField2(item, f) : item;
        switch (o) {
          case "==":
            return v == value;
          case "!=":
            return v != value;
          case ">":
            return toNumber2(v) > toNumber2(value);
          case "<":
            return toNumber2(v) < toNumber2(value);
          case ">=":
            return toNumber2(v) >= toNumber2(value);
          case "<=":
            return toNumber2(v) <= toNumber2(value);
          case "contains":
            return String(v ?? "").includes(String(value ?? ""));
          default:
            return false;
        }
      });
    }
  }),
  defineFunction2({
    name: "Round",
    description: "Round to N decimal places (default 0)",
    params: z3.object({
      number: numberOrList2(),
      decimals: z3.number().optional()
    }),
    returns: numberOrList2(),
    fn: ({ number, decimals }) => {
      const d = decimals != null ? toNumber2(decimals) : 0;
      const factor = Math.pow(10, d);
      return elementwise2(number, (n) => Math.round(n * factor) / factor);
    }
  }),
  defineFunction2({
    name: "Abs",
    description: "Absolute value",
    params: z3.object({ number: numberOrList2() }),
    returns: numberOrList2(),
    fn: ({ number }) => elementwise2(number, Math.abs)
  }),
  defineFunction2({
    name: "Floor",
    description: "Round down to nearest integer",
    params: z3.object({ number: numberOrList2() }),
    returns: numberOrList2(),
    fn: ({ number }) => elementwise2(number, Math.floor)
  }),
  defineFunction2({
    name: "Ceil",
    description: "Round up to nearest integer",
    params: z3.object({ number: numberOrList2() }),
    returns: numberOrList2(),
    fn: ({ number }) => elementwise2(number, Math.ceil)
  }),
  {
    name: "Each",
    description: "Evaluate template for each element. varName is the loop variable — use it ONLY inside the template expression (inline). Do NOT create a separate statement for the template.",
    params: z3.object({
      array: array2(),
      varName: z3.string(),
      template: z3.any()
    }),
    lazy: true
  }
];
var BUILTINS2 = Object.fromEntries(builtins2.map((b) => [b.name, b]));
var ACTION_STEPS2 = {
  Run: "run",
  ToAssistant: "continue_conversation",
  OpenUrl: "open_url",
  Set: "set",
  Reset: "reset"
};
function named2(id) {
  const schema = z3.any();
  tagPromptName2(schema, id);
  return schema;
}
var openUrlData2 = () => z3.object({
  type: z3.literal("open_url"),
  url: z3.string()
});
var toAssistantData2 = () => z3.object({
  type: z3.literal("continue_conversation"),
  context: z3.string().optional()
});
var actionSchema2 = z3.union([
  openUrlData2(),
  toAssistantData2(),
  z3.object({
    type: z3.string(),
    params: z3.record(z3.string(), z3.any()).optional()
  })
]);
tagPromptName2(actionSchema2, "ActionExpression");
var steps2 = {
  OpenUrl: { ref: actionRef2("OpenUrl", openUrlData2()) },
  ToAssistant: { ref: actionRef2("ToAssistant", toAssistantData2()) }
};
var ACTION_DEFS2 = {
  ActionExpression: actionSchema2,
  OpenUrl: steps2.OpenUrl.ref,
  ToAssistant: steps2.ToAssistant.ref
};
var builtinSteps2 = [
  {
    ...defineAction2({
      name: "Run",
      description: "Execute a Mutation or re-fetch a Query (ref must be a declared Query/Mutation)",
      params: z3.object({ ref: named2("Query | Mutation") })
    }),
    lazy: true
  },
  {
    ...defineAction2({
      name: "ToAssistant",
      description: 'Send a message to the assistant (for conversational buttons like "Tell me more", "Explain this"). The optional context is any value (object, array, string, number) passed to the assistant as hidden data, e.g. @ToAssistant("Show details", {orderId: 42})',
      params: z3.object({
        message: z3.string(),
        context: z3.any().optional()
      })
    }),
    ref: steps2.ToAssistant.ref,
    step: ({ message, context }) => ({
      type: ACTION_STEPS2.ToAssistant,
      message: String(message ?? ""),
      context: context ?? void 0
    })
  },
  {
    ...defineAction2({
      name: "OpenUrl",
      description: "Navigate to a URL",
      params: z3.object({ url: z3.string() })
    }),
    ref: steps2.OpenUrl.ref,
    step: ({ url }) => ({
      type: ACTION_STEPS2.OpenUrl,
      url: String(url ?? "")
    })
  },
  {
    ...defineAction2({
      name: "Set",
      description: "Set a $variable to a specific value",
      params: z3.object({
        variable: named2("$variable"),
        value: z3.any()
      })
    }),
    lazy: true
  },
  {
    ...defineAction2({
      name: "Reset",
      description: 'Reset $variables to their declared defaults; pass several to reset each (e.g. @Reset($title, $priority) restores $title="" and $priority="medium")',
      params: z3.object({ variable: named2("$variable") })
    }),
    lazy: true
  }
];
var BUILTIN_STEPS2 = Object.fromEntries(builtinSteps2.map((s) => [s.name, s]));
var callDef2 = (kind, def) => ({
  kind,
  params: Object.keys(def.params.shape).map((name) => ({
    name,
    required: false
  })),
  builtin: true,
  ...def.lazy ? { lazy: true } : {}
});
var BUILTIN_CALLS2 = new Map([
  ...builtins2.map((b) => [b.name, callDef2("function", b)]),
  ...builtinSteps2.map((s) => [s.name, callDef2("action", s)]),
  ["Action", {
    kind: "action",
    params: [{
      name: "steps",
      required: true
    }],
    builtin: true,
    lazy: true
  }]
]);
function isBuiltin2(name) {
  return BUILTIN_CALLS2.has(name);
}
function walkAST2(node, visit) {
  const walk2 = (current) => {
    visit(current);
    switch (current.k) {
      case "Comp":
        current.args.forEach(walk2);
        Object.values(current.mappedProps ?? {}).forEach(walk2);
        break;
      case "Arr":
        current.els.forEach(walk2);
        break;
      case "Obj":
        current.entries.forEach(([, value]) => walk2(value));
        break;
      case "BinOp":
        walk2(current.left);
        walk2(current.right);
        break;
      case "UnaryOp":
        walk2(current.operand);
        break;
      case "Ternary":
        walk2(current.cond);
        walk2(current.then);
        walk2(current.else);
        break;
      case "Member":
        walk2(current.obj);
        break;
      case "Index":
        walk2(current.obj);
        walk2(current.index);
        break;
      case "Assign":
        walk2(current.value);
        break;
    }
  };
  walk2(node);
}
var PREC_TERNARY2 = 1;
var PREC_OR2 = 2;
var PREC_AND2 = 3;
var PREC_EQ2 = 4;
var PREC_CMP2 = 5;
var PREC_ADD2 = 6;
var PREC_MUL2 = 7;
var PREC_UNARY2 = 8;
var PREC_MEMBER2 = 9;
function parseExpression2(tokens) {
  let pos = 0;
  const cur = () => tokens[pos] ?? { t: 13 };
  const adv = () => {
    const tok = cur();
    pos++;
    return tok;
  };
  const eat = (kind) => {
    if (cur().t === kind) pos++;
  };
  function getInfixPrec(tok) {
    switch (tok.t) {
      case 34:
        return PREC_TERNARY2;
      case 32:
        return PREC_OR2;
      case 31:
        return PREC_AND2;
      case 25:
      case 26:
        return PREC_EQ2;
      case 27:
      case 28:
      case 29:
      case 30:
        return PREC_CMP2;
      case 20:
      case 21:
        return PREC_ADD2;
      case 22:
      case 23:
      case 24:
        return PREC_MUL2;
      case 19:
      case 3:
        return PREC_MEMBER2;
      default:
        return 0;
    }
  }
  function parseExpr(minPrec = 0) {
    let left = parsePrefix();
    while (getInfixPrec(cur()) > minPrec) left = parseInfix(left);
    return left;
  }
  function parsePrefix() {
    const tok = cur();
    if (tok.t === 14) {
      adv();
      return {
        k: "Str",
        v: tok.v
      };
    }
    if (tok.t === 15) {
      adv();
      return {
        k: "Num",
        v: tok.v
      };
    }
    if (tok.t === 10) {
      adv();
      return {
        k: "Bool",
        v: true
      };
    }
    if (tok.t === 11) {
      adv();
      return {
        k: "Bool",
        v: false
      };
    }
    if (tok.t === 12) {
      adv();
      return { k: "Null" };
    }
    if (tok.t === 3) return parseArr();
    if (tok.t === 5) return parseObj();
    if (tok.t === 18) {
      const name = tok.v;
      adv();
      if (cur().t === 9) {
        adv();
        return {
          k: "Assign",
          target: name,
          value: parseExpr(0)
        };
      }
      return {
        k: "StateRef",
        n: name
      };
    }
    if (tok.t === 17) {
      const name = tok.v;
      if (tokens[pos + 1]?.t === 1 && (!isBuiltin2(name) || name === "Action")) return parseComp();
      adv();
      return {
        k: "Ref",
        n: name
      };
    }
    if (tok.t === 35) {
      if (tokens[pos + 1]?.t === 1) {
        const call = parseComp();
        if (call.k === "Comp" && !isBuiltin2(call.name)) call.fn = true;
        return call;
      }
      adv();
      return {
        k: "Ref",
        n: tok.v
      };
    }
    if (tok.t === 16) {
      adv();
      return {
        k: "Ref",
        n: tok.v
      };
    }
    if (tok.t === 33) {
      adv();
      return {
        k: "UnaryOp",
        op: "!",
        operand: parseExpr(PREC_UNARY2)
      };
    }
    if (tok.t === 21) {
      adv();
      return {
        k: "UnaryOp",
        op: "-",
        operand: parseExpr(PREC_UNARY2)
      };
    }
    if (tok.t === 1) {
      adv();
      const inner = parseExpr(0);
      eat(2);
      return inner;
    }
    adv();
    return { k: "Null" };
  }
  function parseInfix(left) {
    const tok = cur();
    if (tok.t === 20) {
      adv();
      return {
        k: "BinOp",
        op: "+",
        left,
        right: parseExpr(PREC_ADD2)
      };
    }
    if (tok.t === 21) {
      adv();
      return {
        k: "BinOp",
        op: "-",
        left,
        right: parseExpr(PREC_ADD2)
      };
    }
    if (tok.t === 22) {
      adv();
      return {
        k: "BinOp",
        op: "*",
        left,
        right: parseExpr(PREC_MUL2)
      };
    }
    if (tok.t === 23) {
      adv();
      return {
        k: "BinOp",
        op: "/",
        left,
        right: parseExpr(PREC_MUL2)
      };
    }
    if (tok.t === 24) {
      adv();
      return {
        k: "BinOp",
        op: "%",
        left,
        right: parseExpr(PREC_MUL2)
      };
    }
    if (tok.t === 25) {
      adv();
      return {
        k: "BinOp",
        op: "==",
        left,
        right: parseExpr(PREC_EQ2)
      };
    }
    if (tok.t === 26) {
      adv();
      return {
        k: "BinOp",
        op: "!=",
        left,
        right: parseExpr(PREC_EQ2)
      };
    }
    if (tok.t === 27) {
      adv();
      return {
        k: "BinOp",
        op: ">",
        left,
        right: parseExpr(PREC_CMP2)
      };
    }
    if (tok.t === 28) {
      adv();
      return {
        k: "BinOp",
        op: "<",
        left,
        right: parseExpr(PREC_CMP2)
      };
    }
    if (tok.t === 29) {
      adv();
      return {
        k: "BinOp",
        op: ">=",
        left,
        right: parseExpr(PREC_CMP2)
      };
    }
    if (tok.t === 30) {
      adv();
      return {
        k: "BinOp",
        op: "<=",
        left,
        right: parseExpr(PREC_CMP2)
      };
    }
    if (tok.t === 31) {
      adv();
      return {
        k: "BinOp",
        op: "&&",
        left,
        right: parseExpr(PREC_AND2)
      };
    }
    if (tok.t === 32) {
      adv();
      return {
        k: "BinOp",
        op: "||",
        left,
        right: parseExpr(PREC_OR2)
      };
    }
    if (tok.t === 34) {
      adv();
      const then = parseExpr(0);
      eat(8);
      return {
        k: "Ternary",
        cond: left,
        then,
        else: parseExpr(0)
      };
    }
    if (tok.t === 19) {
      adv();
      const fieldTok = cur();
      return {
        k: "Member",
        obj: left,
        field: fieldTok.t === 16 || fieldTok.t === 17 || fieldTok.t === 14 || fieldTok.t === 15 ? (adv(), String(fieldTok.v)) : fieldTok.t === 18 ? (adv(), fieldTok.v.replace(/^\$/, "")) : (adv(), "?")
      };
    }
    if (tok.t === 3) {
      adv();
      const index = parseExpr(0);
      eat(4);
      return {
        k: "Index",
        obj: left,
        index
      };
    }
    return left;
  }
  function parseComp() {
    const name = cur().v;
    adv();
    eat(1);
    const args = [];
    while (cur().t !== 2 && cur().t !== 13) {
      args.push(parseExpr(0));
      if (cur().t === 7) adv();
    }
    eat(2);
    return {
      k: "Comp",
      name,
      args
    };
  }
  function parseArr() {
    adv();
    const els = [];
    while (cur().t !== 4 && cur().t !== 13) {
      els.push(parseExpr(0));
      if (cur().t === 7) adv();
    }
    eat(4);
    return {
      k: "Arr",
      els
    };
  }
  function parseObj() {
    adv();
    const entries = [];
    while (cur().t !== 6 && cur().t !== 13) {
      const kt = cur();
      const key = kt.t === 16 || kt.t === 14 || kt.t === 17 || kt.t === 15 ? (adv(), String(kt.v)) : kt.t === 18 ? (adv(), kt.v.replace(/^\$/, "")) : (adv(), "?");
      eat(8);
      entries.push([key, parseExpr(0)]);
      if (cur().t === 7) adv();
    }
    eat(6);
    return {
      k: "Obj",
      entries
    };
  }
  return parseExpr(0);
}
function tokenize2(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    while (i < n && (src[i] === " " || src[i] === "	" || src[i] === "\r")) i++;
    if (i >= n) break;
    const c = src[i];
    if (c === "\n") {
      tokens.push({
        t: 0,
        start: i
      });
      i++;
      continue;
    }
    if (c === "(") {
      tokens.push({ t: 1 });
      i++;
      continue;
    }
    if (c === ")") {
      tokens.push({ t: 2 });
      i++;
      continue;
    }
    if (c === "[") {
      tokens.push({ t: 3 });
      i++;
      continue;
    }
    if (c === "]") {
      tokens.push({ t: 4 });
      i++;
      continue;
    }
    if (c === "{") {
      tokens.push({ t: 5 });
      i++;
      continue;
    }
    if (c === "}") {
      tokens.push({ t: 6 });
      i++;
      continue;
    }
    if (c === ",") {
      tokens.push({ t: 7 });
      i++;
      continue;
    }
    if (c === ":") {
      tokens.push({ t: 8 });
      i++;
      continue;
    }
    if (c === "=") {
      if (i + 1 < n && src[i + 1] === "=") {
        tokens.push({ t: 25 });
        i += 2;
      } else {
        tokens.push({ t: 9 });
        i++;
      }
      continue;
    }
    if (c === "!") {
      if (i + 1 < n && src[i + 1] === "=") {
        tokens.push({ t: 26 });
        i += 2;
      } else {
        tokens.push({ t: 33 });
        i++;
      }
      continue;
    }
    if (c === ">") {
      if (i + 1 < n && src[i + 1] === "=") {
        tokens.push({ t: 29 });
        i += 2;
      } else {
        tokens.push({ t: 27 });
        i++;
      }
      continue;
    }
    if (c === "<") {
      if (i + 1 < n && src[i + 1] === "=") {
        tokens.push({ t: 30 });
        i += 2;
      } else {
        tokens.push({ t: 28 });
        i++;
      }
      continue;
    }
    if (c === "&") {
      if (i + 1 < n && src[i + 1] === "&") {
        tokens.push({ t: 31 });
        i += 2;
      } else {
        tokens.push({ t: 31 });
        i++;
      }
      continue;
    }
    if (c === "|") {
      if (i + 1 < n && src[i + 1] === "|") {
        tokens.push({ t: 32 });
        i += 2;
      } else {
        tokens.push({ t: 32 });
        i++;
      }
      continue;
    }
    if (c === ".") {
      tokens.push({ t: 19 });
      i++;
      continue;
    }
    if (c === "?") {
      tokens.push({ t: 34 });
      i++;
      continue;
    }
    if (c === "+") {
      tokens.push({ t: 20 });
      i++;
      continue;
    }
    if (c === "*") {
      tokens.push({ t: 22 });
      i++;
      continue;
    }
    if (c === "#" || c === "/" && src[i + 1] === "/") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/") {
      tokens.push({ t: 23 });
      i++;
      continue;
    }
    if (c === "%") {
      tokens.push({ t: 24 });
      i++;
      continue;
    }
    if (c === '"') {
      const start = i;
      i++;
      let isClosed = false;
      while (i < n) if (src[i] === "\\") i += 2;
      else if (src[i] === '"') {
        i++;
        isClosed = true;
        break;
      } else i++;
      const rawString = src.slice(start, i);
      try {
        const validJsonString = isClosed ? rawString : rawString + '"';
        tokens.push({
          t: 14,
          v: JSON.parse(validJsonString)
        });
      } catch {
        const stripped = rawString.replace(/^"|"$/g, "");
        tokens.push({
          t: 14,
          v: stripped
        });
      }
      continue;
    }
    if (c === "'") {
      i++;
      let result = "";
      while (i < n) if (src[i] === "\\") {
        i++;
        if (i < n) {
          const esc = src[i];
          if (esc === "'") result += "'";
          else if (esc === "\\") result += "\\";
          else if (esc === "n") result += "\n";
          else if (esc === "t") result += "	";
          else result += esc;
          i++;
        }
      } else if (src[i] === "'") {
        i++;
        break;
      } else {
        result += src[i];
        i++;
      }
      tokens.push({
        t: 14,
        v: result
      });
      continue;
    }
    if (c === "-") {
      const prev = tokens.length > 0 ? tokens[tokens.length - 1] : null;
      if (!(prev != null && (prev.t === 15 || prev.t === 14 || prev.t === 16 || prev.t === 17 || prev.t === 2 || prev.t === 4 || prev.t === 10 || prev.t === 11 || prev.t === 12 || prev.t === 18 || prev.t === 35)) && i + 1 < n && src[i + 1] >= "0" && src[i + 1] <= "9") {
      } else {
        tokens.push({ t: 21 });
        i++;
        continue;
      }
    }
    const isDigit = c >= "0" && c <= "9";
    const isNegDigit = c === "-" && i + 1 < n && src[i + 1] >= "0" && src[i + 1] <= "9";
    if (isDigit || isNegDigit) {
      const start = i;
      if (src[i] === "-") i++;
      while (i < n && src[i] >= "0" && src[i] <= "9") i++;
      if (i < n && src[i] === "." && i + 1 < n && src[i + 1] >= "0" && src[i + 1] <= "9") {
        i++;
        while (i < n && src[i] >= "0" && src[i] <= "9") i++;
      }
      if (i < n && (src[i] === "e" || src[i] === "E")) {
        i++;
        if (i < n && (src[i] === "+" || src[i] === "-")) i++;
        while (i < n && src[i] >= "0" && src[i] <= "9") i++;
      }
      tokens.push({
        t: 15,
        v: +src.slice(start, i)
      });
      continue;
    }
    if (c === "$" && i + 1 < n && (src[i + 1] >= "a" && src[i + 1] <= "z" || src[i + 1] >= "A" && src[i + 1] <= "Z" || src[i + 1] === "_")) {
      const start = i;
      i++;
      while (i < n && (src[i] >= "a" && src[i] <= "z" || src[i] >= "A" && src[i] <= "Z" || src[i] >= "0" && src[i] <= "9" || src[i] === "_")) i++;
      tokens.push({
        t: 18,
        v: src.slice(start, i),
        start
      });
      continue;
    }
    if (c >= "a" && c <= "z" || c >= "A" && c <= "Z" || c === "_") {
      const start = i;
      while (i < n && (src[i] >= "a" && src[i] <= "z" || src[i] >= "A" && src[i] <= "Z" || src[i] >= "0" && src[i] <= "9" || src[i] === "_")) i++;
      const word = src.slice(start, i);
      if (word === "true") {
        tokens.push({ t: 10 });
        continue;
      }
      if (word === "false") {
        tokens.push({ t: 11 });
        continue;
      }
      if (word === "null") {
        tokens.push({ t: 12 });
        continue;
      }
      const kind = c >= "A" && c <= "Z" ? 17 : 16;
      tokens.push({
        t: kind,
        v: word,
        start
      });
      continue;
    }
    if (c === "@" && i + 1 < n && (src[i + 1] >= "a" && src[i + 1] <= "z" || src[i + 1] >= "A" && src[i + 1] <= "Z" || src[i + 1] === "_")) {
      i++;
      const start = i;
      while (i < n && (src[i] >= "a" && src[i] <= "z" || src[i] >= "A" && src[i] <= "Z" || src[i] >= "0" && src[i] <= "9" || src[i] === "_")) i++;
      tokens.push({
        t: 35,
        v: src.slice(start, i)
      });
      continue;
    }
    i++;
  }
  tokens.push({
    t: 13,
    start: n
  });
  return tokens;
}
function split2(tokens) {
  const stmts = [];
  let pos = 0;
  while (pos < tokens.length) {
    while (pos < tokens.length && tokens[pos].t === 0) pos++;
    if (pos >= tokens.length || tokens[pos].t === 13) break;
    const tok = tokens[pos];
    if (tok.t !== 16 && tok.t !== 17 && tok.t !== 18) {
      while (pos < tokens.length && tokens[pos].t !== 0 && tokens[pos].t !== 13) pos++;
      continue;
    }
    const id = tok.v;
    const idTokenType = tok.t;
    pos++;
    if (pos >= tokens.length || tokens[pos].t !== 9) {
      while (pos < tokens.length && tokens[pos].t !== 0 && tokens[pos].t !== 13) pos++;
      continue;
    }
    pos++;
    const expr = [];
    let depth = 0;
    let ternaryDepth = 0;
    while (pos < tokens.length && tokens[pos].t !== 13) {
      const tt = tokens[pos].t;
      if (tt === 0 && depth <= 0 && ternaryDepth <= 0) {
        let peek = pos + 1;
        while (peek < tokens.length && tokens[peek].t === 0) peek++;
        const nextT = peek < tokens.length ? tokens[peek].t : 13;
        if (nextT === 34 || nextT === 8 && ternaryDepth > 0) {
          pos++;
          continue;
        }
        break;
      }
      if (tt === 0) {
        pos++;
        continue;
      }
      if (tt === 1 || tt === 3 || tt === 5) depth++;
      else if ((tt === 2 || tt === 4 || tt === 6) && depth > 0) depth--;
      else if (tt === 34 && depth === 0) ternaryDepth++;
      else if (tt === 8 && depth === 0 && ternaryDepth > 0) ternaryDepth--;
      expr.push(tokens[pos++]);
    }
    if (expr.length) stmts.push({
      id,
      idTokenType,
      tokens: expr,
      start: tok.start,
      end: tokens[pos]?.start
    });
  }
  return stmts;
}
var STATEMENT_START2 = /^\s*\$?[A-Za-z_]\w*\s*=(?!=)/;
var FENCE_LINE2 = /^[ \t]*```[ \t]*([\w.+-]*)[ \t]*(.*?)[ \t]*\r?$/;
function openerCode2(tag, rest) {
  if (STATEMENT_START2.test(rest)) return rest;
  if (tag && /^=(?!=)/.test(rest)) return tag + " " + rest;
  return null;
}
function scanCode2(line, state) {
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (state.open) {
      if (c === "\\") i++;
      else if (c === '"') state.open = false;
    } else if (c === '"') state.open = true;
    else if (c === "(" || c === "[" || c === "{") state.depth++;
    else if ((c === ")" || c === "]" || c === "}") && state.depth > 0) state.depth--;
  }
}
function startsProgram2(block) {
  return STATEMENT_START2.test(block.replace(/^(\s*(\/\/|#)[^\n]*\n)+/, ""));
}
function stripFences2(input) {
  if (!input.includes("```")) return input;
  const blocks = [];
  const outside = [];
  let body = null;
  let script = false;
  const scan = {
    open: false,
    depth: 0
  };
  for (const line of input.split("\n")) {
    const fence = scan.open ? null : FENCE_LINE2.exec(line);
    if (!fence) {
      if (script) continue;
      (body ?? outside).push(line);
      if (scan.open || scan.depth > 0 || body !== null || STATEMENT_START2.test(line)) scanCode2(line, scan);
      continue;
    }
    scan.depth = 0;
    const [, tag = "", rest = ""] = fence;
    if (body !== null) {
      if (!script) blocks.push(body.join("\n"));
      body = null;
      script = false;
      continue;
    }
    if (rest.includes("```")) continue;
    const code = openerCode2(tag, rest);
    script = tag.toLowerCase() === "openui-js";
    body = code === null ? [] : [code];
  }
  if (body !== null && !script) blocks.push(body.join("\n"));
  if (blocks.some(startsProgram2)) return blocks.join("\n");
  return outside.some((l) => STATEMENT_START2.test(l)) || blocks.every((b) => b.trim() === "") ? outside.join("\n") : blocks.join("\n");
}

// panel/node_modules/@openuidev/lang-core/dist/index.mjs
import { object as object3 } from "zod/v4";
import * as z$12 from "zod/v4/core";
function parseStatements(input) {
  return split2(tokenize2(input)).map((stmt) => ({
    id: stmt.id,
    ast: parseExpression2(stmt.tokens),
    raw: input.slice(stmt.start, stmt.end).trimEnd()
  }));
}
function collectRefs(node, out) {
  walkAST2(node, (current) => {
    if (current.k === "Ref") out.add(current.n);
    if (current.k === "RuntimeRef") out.add(current.n);
  });
}
function gcUnreachable(order, merged, asts, rootId = "root") {
  if (!asts.get(rootId)) return;
  const reachable = /* @__PURE__ */ new Set([rootId]);
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.pop();
    const ast = asts.get(id);
    if (!ast) continue;
    const refs = /* @__PURE__ */ new Set();
    collectRefs(ast, refs);
    for (const ref of refs) if (!reachable.has(ref) && asts.has(ref)) {
      reachable.add(ref);
      queue.push(ref);
    }
  }
  for (const id of order) if (id.startsWith("$")) reachable.add(id);
  for (let i = order.length - 1; i >= 0; i--) if (!reachable.has(order[i])) {
    merged.delete(order[i]);
    order.splice(i, 1);
  }
}
function mergeStatements(existing, patch, rootId = "root") {
  const existingStmts = parseStatements(existing);
  const patchStmts = parseStatements(stripFences2(patch));
  if (!existingStmts.length) return patchStmts.map((stmt) => stmt.raw).join("\n");
  if (!patchStmts.length) return existing;
  const merged = /* @__PURE__ */ new Map();
  const asts = /* @__PURE__ */ new Map();
  const order = [];
  for (const stmt of existingStmts) {
    if (!merged.has(stmt.id)) order.push(stmt.id);
    merged.set(stmt.id, stmt.raw);
    asts.set(stmt.id, stmt.ast);
  }
  for (const stmt of patchStmts) {
    if (stmt.ast.k === "Null") {
      merged.delete(stmt.id);
      asts.delete(stmt.id);
      const idx = order.indexOf(stmt.id);
      if (idx !== -1) order.splice(idx, 1);
      continue;
    }
    if (!merged.has(stmt.id)) order.push(stmt.id);
    merged.set(stmt.id, stmt.raw);
    asts.set(stmt.id, stmt.ast);
  }
  gcUnreachable(order, merged, asts, rootId);
  return order.filter((id) => merged.has(id)).map((id) => merged.get(id)).join("\n");
}
var found2 = () => ({
  queries: /* @__PURE__ */ new Set(),
  via: /* @__PURE__ */ new Set(),
  state: /* @__PURE__ */ new Set(),
  components: /* @__PURE__ */ new Set(),
  leads: false
});
var NOTHING = found2();

// helper/vendor/entry.mjs
var library = libraryFromOutline({ "root": "Stack", "schema": { "$schema": "https://json-schema.org/draft/2020-12/schema", "type": "object", "properties": { "Stack": { "$ref": "#/$defs/Stack" }, "Card": { "$ref": "#/$defs/Card" }, "Text": { "$ref": "#/$defs/Text" }, "Tag": { "$ref": "#/$defs/Tag" }, "Metric": { "$ref": "#/$defs/Metric" }, "Button": { "$ref": "#/$defs/Button" }, "Form": { "$ref": "#/$defs/Form" }, "Input": { "$ref": "#/$defs/Input" }, "Select": { "$ref": "#/$defs/Select" }, "SelectItem": { "$ref": "#/$defs/SelectItem" }, "Table": { "$ref": "#/$defs/Table" }, "Col": { "$ref": "#/$defs/Col" }, "Slider": { "$ref": "#/$defs/Slider" }, "Toggle": { "$ref": "#/$defs/Toggle" }, "Tabs": { "$ref": "#/$defs/Tabs" }, "Timer": { "$ref": "#/$defs/Timer" }, "Figure": { "$ref": "#/$defs/Figure" }, "Box": { "$ref": "#/$defs/Box" }, "Cyl": { "$ref": "#/$defs/Cyl" }, "Sphere": { "$ref": "#/$defs/Sphere" }, "Torus": { "$ref": "#/$defs/Torus" }, "Plane": { "$ref": "#/$defs/Plane" }, "Tube": { "$ref": "#/$defs/Tube" }, "Lathe": { "$ref": "#/$defs/Lathe" }, "Extrude": { "$ref": "#/$defs/Extrude" }, "Gear": { "$ref": "#/$defs/Gear" }, "Helix": { "$ref": "#/$defs/Helix" }, "Group": { "$ref": "#/$defs/Group" }, "Repeat": { "$ref": "#/$defs/Repeat" }, "Label": { "$ref": "#/$defs/Label" }, "Arrow3D": { "$ref": "#/$defs/Arrow3D" }, "Flow": { "$ref": "#/$defs/Flow" }, "Note": { "$ref": "#/$defs/Note" }, "Badge": { "$ref": "#/$defs/Badge" }, "Paper": { "$ref": "#/$defs/Paper" }, "Node": { "$ref": "#/$defs/Node" }, "Arrow": { "$ref": "#/$defs/Arrow" }, "Sketch": { "$ref": "#/$defs/Sketch" }, "Photo": { "$ref": "#/$defs/Photo" } }, "required": ["Stack", "Card", "Text", "Tag", "Metric", "Button", "Form", "Input", "Select", "SelectItem", "Table", "Col", "Slider", "Toggle", "Tabs", "Timer", "Figure", "Box", "Cyl", "Sphere", "Torus", "Plane", "Tube", "Lathe", "Extrude", "Gear", "Helix", "Group", "Repeat", "Label", "Arrow3D", "Flow", "Note", "Badge", "Paper", "Node", "Arrow", "Sketch", "Photo"], "additionalProperties": false, "$defs": { "Stack": { "type": "object", "properties": { "children": { "type": "array", "items": { "anyOf": [{ "$ref": "#/$defs/Stack" }, { "$ref": "#/$defs/Card" }, { "$ref": "#/$defs/Text" }, { "$ref": "#/$defs/Tag" }, { "$ref": "#/$defs/Metric" }, { "$ref": "#/$defs/Button" }, { "$ref": "#/$defs/Form" }, { "$ref": "#/$defs/Input" }, { "$ref": "#/$defs/Select" }, { "$ref": "#/$defs/SelectItem" }, { "$ref": "#/$defs/Table" }, { "$ref": "#/$defs/Col" }, { "$ref": "#/$defs/Slider" }, { "$ref": "#/$defs/Toggle" }, { "$ref": "#/$defs/Tabs" }, { "$ref": "#/$defs/Timer" }, { "$ref": "#/$defs/Figure" }, { "$ref": "#/$defs/Note" }, { "$ref": "#/$defs/Paper" }, { "$ref": "#/$defs/Photo" }] } }, "direction": { "type": "string", "enum": ["row", "column"] } }, "required": ["children"], "additionalProperties": false, "description": "Lays out children in a column (default) or a row; use it as the root and to group things side by side." }, "Card": { "type": "object", "properties": { "title": { "type": "string" }, "children": { "type": "array", "items": { "anyOf": [{ "$ref": "#/$defs/Stack" }, { "$ref": "#/$defs/Card" }, { "$ref": "#/$defs/Text" }, { "$ref": "#/$defs/Tag" }, { "$ref": "#/$defs/Metric" }, { "$ref": "#/$defs/Button" }, { "$ref": "#/$defs/Form" }, { "$ref": "#/$defs/Input" }, { "$ref": "#/$defs/Select" }, { "$ref": "#/$defs/SelectItem" }, { "$ref": "#/$defs/Table" }, { "$ref": "#/$defs/Col" }, { "$ref": "#/$defs/Slider" }, { "$ref": "#/$defs/Toggle" }, { "$ref": "#/$defs/Tabs" }, { "$ref": "#/$defs/Timer" }, { "$ref": "#/$defs/Figure" }, { "$ref": "#/$defs/Note" }, { "$ref": "#/$defs/Paper" }, { "$ref": "#/$defs/Photo" }] } } }, "required": ["title"], "additionalProperties": false, "description": "A titled panel; use it to group a section's content under a heading." }, "Text": { "type": "object", "properties": { "text": { "type": "string" }, "variant": { "type": "string", "enum": ["body", "heading"] } }, "required": ["text"], "additionalProperties": false, "description": 'A run of text; use variant "heading" for a title and "body" (default) for prose.' }, "Tag": { "type": "object", "properties": { "text": { "type": "string" }, "color": { "type": "string", "enum": ["gray", "green", "red"] } }, "required": ["text"], "additionalProperties": false, "description": "A small coloured label for a status or category (gray, green or red)." }, "Metric": { "type": "object", "properties": { "label": { "type": "string" }, "value": { "type": "number" } }, "required": ["label", "value"], "additionalProperties": false, "description": "A labelled key number; use it for a single figure such as a total, a size or a count." }, "Button": { "type": "object", "properties": { "label": { "type": "string" }, "action": { "$ref": "#/$defs/ActionExpression" }, "variant": { "type": "string", "enum": ["primary", "secondary"] }, "share": { "anyOf": [{ "$ref": "#/$defs/CopyToClipboard" }, { "$ref": "#/$defs/OpenUrl" }] } }, "required": ["label"], "additionalProperties": false, "description": "A clickable button that runs an action (default: sends its label to the assistant); share adds a small copy/open-link button." }, "ActionExpression": { "anyOf": [{ "type": "object", "properties": { "type": { "type": "string", "const": "open_url" }, "url": { "type": "string" } }, "required": ["type", "url"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string", "const": "continue_conversation" }, "context": { "type": "string" } }, "required": ["type"], "additionalProperties": false }, { "type": "object", "properties": { "type": { "type": "string" }, "params": { "type": "object", "propertyNames": { "type": "string" }, "additionalProperties": {} } }, "required": ["type"], "additionalProperties": false }] }, "CopyToClipboard": { "type": "object", "properties": { "type": { "type": "string", "const": "CopyToClipboard" }, "params": { "type": "object", "properties": { "text": { "type": "string" } }, "required": ["text"], "additionalProperties": false } }, "required": ["type", "params"], "additionalProperties": false }, "OpenUrl": { "type": "object", "properties": { "type": { "type": "string", "const": "open_url" }, "url": { "type": "string" } }, "required": ["type", "url"], "additionalProperties": false }, "Form": { "type": "object", "properties": { "name": { "type": "string" }, "children": { "type": "array", "items": { "anyOf": [{ "$ref": "#/$defs/Stack" }, { "$ref": "#/$defs/Card" }, { "$ref": "#/$defs/Text" }, { "$ref": "#/$defs/Tag" }, { "$ref": "#/$defs/Metric" }, { "$ref": "#/$defs/Button" }, { "$ref": "#/$defs/Form" }, { "$ref": "#/$defs/Input" }, { "$ref": "#/$defs/Select" }, { "$ref": "#/$defs/SelectItem" }, { "$ref": "#/$defs/Table" }, { "$ref": "#/$defs/Col" }, { "$ref": "#/$defs/Slider" }, { "$ref": "#/$defs/Toggle" }, { "$ref": "#/$defs/Tabs" }, { "$ref": "#/$defs/Timer" }, { "$ref": "#/$defs/Figure" }, { "$ref": "#/$defs/Note" }, { "$ref": "#/$defs/Paper" }, { "$ref": "#/$defs/Photo" }] } } }, "required": ["name", "children"], "additionalProperties": false, "description": "Groups inputs under a form name so a Button submits their values together, after validating their rules." }, "Input": { "type": "object", "properties": { "name": { "type": "string" }, "placeholder": { "type": "string" }, "value": { "type": "string" }, "rules": { "type": "object", "properties": { "required": { "type": "boolean" }, "email": { "type": "boolean" }, "url": { "type": "boolean" }, "numeric": { "type": "boolean" }, "min": { "type": "number" }, "max": { "type": "number" }, "minLength": { "type": "number" }, "maxLength": { "type": "number" }, "pattern": { "type": "string" } }, "additionalProperties": false } }, "required": ["name"], "additionalProperties": false, "description": "A one-line text field; bind value to a $variable for live use, or put it in a Form with rules to collect and validate input." }, "Select": { "type": "object", "properties": { "name": { "type": "string" }, "items": { "type": "array", "items": { "$ref": "#/$defs/SelectItem" } }, "value": { "type": "string" } }, "required": ["name", "items"], "additionalProperties": false, "description": "A dropdown of SelectItem options; bind value to a $variable, or put it in a Form to submit the choice." }, "SelectItem": { "type": "object", "properties": { "value": { "type": "string" }, "label": { "type": "string" } }, "required": ["value", "label"], "additionalProperties": false, "description": "One option of a Select: the stored value and the label shown." }, "Table": { "type": "object", "properties": { "columns": { "type": "array", "items": { "$ref": "#/$defs/Col" } } }, "required": ["columns"], "additionalProperties": false, "description": "A table built from Col columns; use it for rows of comparable values." }, "Col": { "type": "object", "properties": { "label": { "type": "string" }, "data": { "type": "array", "items": {} } }, "required": ["label"], "additionalProperties": false, "description": "One Table column: a header label and its cell values, top to bottom." }, "Slider": { "type": "object", "properties": { "name": { "type": "string" }, "min": { "type": "number" }, "max": { "type": "number" }, "step": { "type": "number" }, "value": { "type": "number" }, "label": { "type": "string" } }, "required": ["name"], "additionalProperties": false, "description": "A range slider for a number (min 0, max 1, step 0.01 by default); bind value to a $variable to drive a 3D prop such as explode." }, "Toggle": { "type": "object", "properties": { "name": { "type": "string" }, "label": { "type": "string" }, "value": { "type": "boolean" }, "onSwitch": { "$ref": "#/$defs/ActionExpression" } }, "required": ["name", "label"], "additionalProperties": false, "description": "An on/off switch; bind value to a boolean $variable. For an item of a list, pass its value and an onSwitch action that changes the list." }, "Tabs": { "type": "object", "properties": { "items": { "type": "array", "items": { "type": "object", "properties": { "value": { "type": "string" }, "label": { "type": "string" }, "children": { "type": "array", "items": { "anyOf": [{ "$ref": "#/$defs/Stack" }, { "$ref": "#/$defs/Card" }, { "$ref": "#/$defs/Text" }, { "$ref": "#/$defs/Tag" }, { "$ref": "#/$defs/Metric" }, { "$ref": "#/$defs/Button" }, { "$ref": "#/$defs/Form" }, { "$ref": "#/$defs/Input" }, { "$ref": "#/$defs/Select" }, { "$ref": "#/$defs/SelectItem" }, { "$ref": "#/$defs/Table" }, { "$ref": "#/$defs/Col" }, { "$ref": "#/$defs/Slider" }, { "$ref": "#/$defs/Toggle" }, { "$ref": "#/$defs/Tabs" }, { "$ref": "#/$defs/Timer" }, { "$ref": "#/$defs/Figure" }, { "$ref": "#/$defs/Paper" }, { "$ref": "#/$defs/Photo" }, { "$ref": "#/$defs/Note" }] } } }, "required": ["value", "label", "children"], "additionalProperties": false } }, "value": { "type": "string" } }, "required": ["items"], "additionalProperties": false, "description": "Panels behind a row of tabs, only the active one shown; use it to switch between views such as outside/inside or specs/3D." }, "Timer": { "type": "object", "properties": { "seconds": { "type": "number" }, "action": { "$ref": "#/$defs/ActionExpression" }, "running": { "type": "boolean" } }, "required": ["seconds", "action"], "additionalProperties": false, "description": "Shows nothing and runs its action every so many seconds while running is true (default), for countdowns and simulations. Seconds 0 runs it once at the start: a $variable that begins random starts as null and is filled with Timer(0, @Set($deck, @Shuffle(cards)), $deck == null)." }, "Figure": { "type": "object", "properties": { "title": { "type": "string" }, "children": { "type": "array", "items": { "anyOf": [{ "$ref": "#/$defs/Box" }, { "$ref": "#/$defs/Cyl" }, { "$ref": "#/$defs/Sphere" }, { "$ref": "#/$defs/Torus" }, { "$ref": "#/$defs/Plane" }, { "$ref": "#/$defs/Tube" }, { "$ref": "#/$defs/Lathe" }, { "$ref": "#/$defs/Extrude" }, { "$ref": "#/$defs/Gear" }, { "$ref": "#/$defs/Helix" }, { "$ref": "#/$defs/Group" }, { "$ref": "#/$defs/Repeat" }, { "$ref": "#/$defs/Label" }, { "$ref": "#/$defs/Arrow3D" }, { "$ref": "#/$defs/Flow" }, { "$ref": "#/$defs/Note" }, { "$ref": "#/$defs/Badge" }] } }, "options": { "type": "object", "properties": { "tilt": { "type": "number" }, "turn": { "type": "number" }, "spin": { "type": "number" }, "height": { "type": "number" }, "background": { "type": "string" }, "outline": { "type": "boolean" }, "shadow": { "type": "boolean" } }, "additionalProperties": false } }, "required": ["children"], "additionalProperties": false, "description": "A 3D viewport: put 3D parts (Box, Cyl, Group, …) and their Labels in children. Use it for any physical object or 3D process." }, "Box": { "type": "object", "properties": { "size": { "$ref": "#/$defs/Vec3" }, "at": { "$ref": "#/$defs/Vec3" }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "additionalProperties": false, "description": "A box [width, height, depth]; options.bevel rounds its edges. The workhorse for blocky bodies, slabs and panels." }, "Vec3": { "type": "array", "prefixItems": [{ "type": "number" }, { "type": "number" }, { "type": "number" }], "items": false, "minItems": 3, "maxItems": 3 }, "Cyl": { "type": "object", "properties": { "r": { "type": "number" }, "h": { "type": "number" }, "at": { "$ref": "#/$defs/Vec3" }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" }, "axis": { "type": "string", "enum": ["x", "y", "z"] }, "rTop": { "type": "number" }, "inner": { "type": "number" }, "arc": { "type": "number" }, "arcStart": { "type": "number" }, "from": { "$ref": "#/$defs/Vec3" }, "to": { "$ref": "#/$defs/Vec3" }, "segments": { "type": "number" } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "additionalProperties": false, "description": "A cylinder of radius r and height h, upright on y (options: axis, rTop for cones/tapers, inner for hollow pipes/rings, arc < 360 for solid cutaway shells, bevel for rounded rims, from/to to span two 3D points)." }, "Sphere": { "type": "object", "properties": { "r": { "type": "number" }, "at": { "$ref": "#/$defs/Vec3" }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" }, "inner": { "type": "number" }, "arc": { "type": "number" }, "arcStart": { "type": "number" }, "dome": { "type": "boolean" }, "axis": { "type": "string", "enum": ["x", "y", "z"] } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "additionalProperties": false, "description": "A sphere of radius r: balls, joints, cells, atoms, planets (options: dome for a hemisphere cap, inner + arc < 360 for solid layered cutaways)." }, "Torus": { "type": "object", "properties": { "r": { "type": "number" }, "tube": { "type": "number" }, "at": { "$ref": "#/$defs/Vec3" }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" }, "axis": { "type": "string", "enum": ["x", "y", "z"] }, "arc": { "type": "number" } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "additionalProperties": false, "description": "A ring (doughnut) of radius r and tube thickness `tube`, lying flat in x–z unless options.axis or rotate turns it (options.arc < 360 makes an arch or C-ring): rings, tyres, seals, coils, handles." }, "Plane": { "type": "object", "properties": { "size": { "$ref": "#/$defs/Vec2" }, "at": { "$ref": "#/$defs/Vec3" }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "additionalProperties": false, "description": "A flat rectangle [width, height] facing +z (rotate it to lay it down): floors, labels, screens, cut planes." }, "Vec2": { "type": "array", "prefixItems": [{ "type": "number" }, { "type": "number" }], "items": false, "minItems": 2, "maxItems": 2 }, "Tube": { "type": "object", "properties": { "points": { "type": "array", "items": { "$ref": "#/$defs/Vec3" } }, "radius": { "type": "number" }, "at": { "$ref": "#/$defs/Vec3" }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "required": ["points"], "additionalProperties": false, "description": "A round pipe through 3D points [[x,y,z], …] with a radius: wires, cables, ducts, hoses, bent rods." }, "Lathe": { "type": "object", "properties": { "profile": { "type": "array", "items": { "$ref": "#/$defs/Vec2" } }, "at": { "$ref": "#/$defs/Vec3" }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "axis": { "type": "string", "enum": ["x", "y", "z"] }, "segments": { "type": "number" }, "thick": { "type": "number" }, "arc": { "type": "number" }, "arcStart": { "type": "number" }, "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "required": ["profile"], "additionalProperties": false, "description": "A round shape spun from a side profile [[radius, y], …] bottom to top (options: axis, thick for hollow walls, arc < 360 for solid cutaway shells): any form that is round in cross-section." }, "Extrude": { "type": "object", "properties": { "outline": { "type": "array", "items": { "$ref": "#/$defs/Vec2" } }, "depth": { "type": "number" }, "at": { "$ref": "#/$defs/Vec3" }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" }, "axis": { "type": "string", "enum": ["x", "y", "z"] } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "required": ["outline"], "additionalProperties": false, "description": 'A flat outline [[x, y], …] given thickness `depth` (default along z; options.axis: "y" lays it flat horizontally in x–z, "x" stands it sideways; options.bevel rounds edges; options.mirror adds a symmetric twin): any form with a flat outline, from panels and walls to leaf or wing shapes.' }, "Gear": { "type": "object", "properties": { "r": { "type": "number" }, "teeth": { "type": "number" }, "depth": { "type": "number" }, "at": { "$ref": "#/$defs/Vec3" }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" }, "axis": { "type": "string", "enum": ["x", "y", "z"] }, "hole": { "type": "number" }, "tooth": { "type": "number" } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "additionalProperties": false, "description": "A toothed spur gear of outer radius r, tooth count `teeth` and thickness `depth` (options: axis, hole for an axle bore, bevel): any toothed wheel." }, "Helix": { "type": "object", "properties": { "r": { "type": "number" }, "h": { "type": "number" }, "coils": { "type": "number" }, "wire": { "type": "number" }, "at": { "$ref": "#/$defs/Vec3" }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" }, "axis": { "type": "string", "enum": ["x", "y", "z"] } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "additionalProperties": false, "description": "A helical coil of radius r, length h, `coils` turns and wire radius `wire` (options.axis turns it): springs, shock absorbers, electromagnetic coils, inductors, filaments, DNA strands." }, "Group": { "type": "object", "properties": { "children": { "type": "array", "items": { "anyOf": [{ "$ref": "#/$defs/Box" }, { "$ref": "#/$defs/Cyl" }, { "$ref": "#/$defs/Sphere" }, { "$ref": "#/$defs/Torus" }, { "$ref": "#/$defs/Plane" }, { "$ref": "#/$defs/Tube" }, { "$ref": "#/$defs/Lathe" }, { "$ref": "#/$defs/Extrude" }, { "$ref": "#/$defs/Gear" }, { "$ref": "#/$defs/Helix" }, { "$ref": "#/$defs/Group" }, { "$ref": "#/$defs/Repeat" }, { "$ref": "#/$defs/Label" }, { "$ref": "#/$defs/Arrow3D" }, { "$ref": "#/$defs/Flow" }, { "$ref": "#/$defs/Note" }, { "$ref": "#/$defs/Badge" }] } }, "at": { "$ref": "#/$defs/Vec3" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" }, "spin": { "type": "number" }, "spinAxis": { "type": "string", "enum": ["x", "y", "z"] }, "explode": { "type": "number" } }, "additionalProperties": false }, "onClick": { "$ref": "#/$defs/ActionExpression" } }, "required": ["children"], "additionalProperties": false, "description": "Groups parts so they move, rotate, spin (options.spin) or explode apart (options.explode 0..1) together." }, "Repeat": { "type": "object", "properties": { "part": { "anyOf": [{ "$ref": "#/$defs/Box" }, { "$ref": "#/$defs/Cyl" }, { "$ref": "#/$defs/Sphere" }, { "$ref": "#/$defs/Torus" }, { "$ref": "#/$defs/Plane" }, { "$ref": "#/$defs/Tube" }, { "$ref": "#/$defs/Lathe" }, { "$ref": "#/$defs/Extrude" }, { "$ref": "#/$defs/Gear" }, { "$ref": "#/$defs/Helix" }, { "$ref": "#/$defs/Group" }] }, "count": { "type": "number" }, "layout": { "type": "object", "properties": { "ring": { "type": "object", "properties": { "radius": { "type": "number" }, "axis": { "type": "string", "enum": ["x", "y", "z"] }, "arc": { "type": "number" } }, "required": ["radius"], "additionalProperties": false }, "line": { "type": "object", "properties": { "step": { "$ref": "#/$defs/Vec3" } }, "required": ["step"], "additionalProperties": false } }, "additionalProperties": false }, "at": { "$ref": "#/$defs/Vec3" }, "options": { "type": "object", "properties": { "rotate": { "$ref": "#/$defs/Vec3" }, "scale": { "anyOf": [{ "type": "number" }, { "$ref": "#/$defs/Vec3" }] }, "bevel": { "type": "number" }, "mirror": { "anyOf": [{ "type": "string", "enum": ["x", "y", "z"] }, { "type": "array", "items": { "type": "string", "enum": ["x", "y", "z"] } }] }, "cut": { "type": "string", "enum": ["x", "-x", "y", "-y", "z", "-z"] }, "cutAt": { "type": "number" }, "name": { "type": "string" }, "hidden": { "type": "boolean" }, "opacity": { "type": "number" }, "pulse": { "type": "boolean" }, "outline": { "type": "boolean" }, "spin": { "type": "number" }, "spinAxis": { "type": "string", "enum": ["x", "y", "z"] }, "explode": { "type": "number" } }, "additionalProperties": false } }, "required": ["part", "count"], "additionalProperties": false, "description": "N copies of one part, in a ring (layout.ring: { radius, axis }) or a line (layout.line: { step }): anything repeated around a circle or along a row." }, "Label": { "type": "object", "properties": { "target": {}, "text": { "type": "string" }, "options": { "type": "object", "properties": { "side": { "type": "string", "enum": ["left", "right", "above", "below", "auto"] }, "tone": { "type": "string", "enum": ["sky", "mint", "peach", "lilac", "lemon"] } }, "additionalProperties": false } }, "required": ["target", "text"], "additionalProperties": false, "description": 'A callout with a leader line from a part to its name: Label(part, "name"). Label the 3–5 parts that matter. options: side ("left" | "right" | "above" | "below"; above/below suit long objects) and tone (a pastel tag colour to colour-code related parts).' }, "Arrow3D": { "type": "object", "properties": { "points": { "type": "array", "items": { "$ref": "#/$defs/Vec3" } }, "mat": { "type": "string" }, "options": { "type": "object", "properties": { "r": { "type": "number" }, "opacity": { "type": "number" }, "curve": { "type": "boolean" } }, "additionalProperties": false } }, "required": ["points"], "additionalProperties": false, "description": 'A thick 3D arrow through points [[x,y,z], …], cone head on the last point: airflow, force, light, motion, data. Use solid "paint:#hex" for crisp ink-outlined arrows, or "glow:#hex" for light/heat. options: r (thickness), opacity, curve (smooth spline).' }, "Flow": { "type": "object", "properties": { "path": { "type": "array", "items": { "$ref": "#/$defs/Vec3" } }, "color": { "type": "string" }, "options": { "type": "object", "properties": { "speed": { "type": "number" }, "count": { "type": "number" }, "size": { "type": "number" } }, "additionalProperties": false } }, "required": ["path"], "additionalProperties": false, "description": "Particles streaming along a path of 3D points: airflow, liquid, data packets. options {speed, count, size}." }, "Note": { "type": "object", "properties": { "text": { "type": "string" }, "at": { "anyOf": [{ "$ref": "#/$defs/Vec3" }, { "$ref": "#/$defs/Vec2" }] }, "color": { "type": "string", "enum": ["lemon", "peach", "mint", "sky", "lilac"] } }, "required": ["text", "at"], "additionalProperties": false, "description": 'A sticky note: Note("text", at, color = "lemon"|"peach"|"mint"|"sky"|"lilac"). In a Figure `at` is a 3D point; in a Paper, [x, y] in Paper units.' }, "Badge": { "type": "object", "properties": { "n": { "type": "number" }, "at": { "anyOf": [{ "$ref": "#/$defs/Vec3" }, { "$ref": "#/$defs/Vec2" }] } }, "required": ["n", "at"], "additionalProperties": false, "description": "A numbered step circle: Badge(1, at). In a Figure `at` is a 3D point; in a Paper, [x, y] in Paper units (the circle is centred there)." }, "Paper": { "type": "object", "properties": { "title": { "type": "string" }, "heading": { "type": "string" }, "children": { "type": "array", "items": { "anyOf": [{ "$ref": "#/$defs/Node" }, { "$ref": "#/$defs/Arrow" }, { "$ref": "#/$defs/Sketch" }, { "$ref": "#/$defs/Badge" }, { "$ref": "#/$defs/Note" }, { "$ref": "#/$defs/Photo" }, { "$ref": "#/$defs/Figure" }] } }, "options": { "type": "object", "properties": { "width": { "type": "number" }, "height": { "type": "number" } }, "additionalProperties": false } }, "required": ["children"], "additionalProperties": false, "description": 'A sheet of grid paper for 2D sketch diagrams: Paper("small title", "Big heading", [nodes, arrows, badges], { width: 400, height: 220 }). Children use Paper units, (0,0) top-left.' }, "Node": { "type": "object", "properties": { "text": { "type": "string" }, "at": { "$ref": "#/$defs/Vec2" }, "size": { "$ref": "#/$defs/Vec2" }, "tone": { "type": "string", "enum": ["sky", "mint", "peach", "lilac", "lemon", "ink"] } }, "required": ["text", "at"], "additionalProperties": false, "description": 'A hand-drawn labelled box in a Paper diagram: Node("API", [x, y] top-left, [w, h] = [110, 34], tone = "sky"|"mint"|"peach"|"lilac"|"lemon"|"ink"). Join Nodes with Arrow.' }, "Arrow": { "type": "object", "properties": { "from": { "anyOf": [{ "$ref": "#/$defs/Vec2" }, {}] }, "to": { "anyOf": [{ "$ref": "#/$defs/Vec2" }, {}] }, "tone": { "type": "string", "enum": ["sky", "mint", "peach", "lilac", "lemon", "ink"] } }, "required": ["from", "to"], "additionalProperties": false, "description": `A hand-drawn arrow in a Paper diagram: Arrow(fromNode, toNode, tone = "ink"). Each end is a Node or a point [x, y]; it meets the Nodes' edges.` }, "Sketch": { "type": "object", "properties": { "text": { "type": "string" }, "at": { "$ref": "#/$defs/Vec2" }, "size": { "type": "number" } }, "required": ["text", "at"], "additionalProperties": false, "description": 'Free hand-drawn text in a Paper diagram: Sketch("user taps play", [x, y], size = 17).' }, "Photo": { "type": "object", "properties": { "source": { "type": "string" }, "caption": { "type": "string" }, "tilt": { "type": "number" } }, "required": ["source"], "additionalProperties": false, "description": 'A tilted polaroid photo: Photo("what it shows, as an image search phrase, or a URL", "caption", tilt = 0 degrees).' } }, "functions": { "Range": { "description": "The numbers 0, 1, … up to count - 1; use it with @Each to get an index", "params": { "type": "object", "properties": { "count": { "type": "number" } }, "required": ["count"], "additionalProperties": false }, "returns": { "type": "array", "items": {} } }, "Concat": { "description": "One list after the other; a single item counts as a list of one, so it also adds an item", "params": { "type": "object", "properties": { "first": {}, "second": {} }, "additionalProperties": false }, "returns": { "type": "array", "items": {} } }, "Replace": { "description": "The list with the item at index (from 0) replaced by value", "params": { "type": "object", "properties": { "list": { "anyOf": [{ "type": "array", "items": {} }, { "type": "null" }] }, "index": { "type": "number" }, "value": {} }, "required": ["index"], "additionalProperties": false }, "returns": { "type": "array", "items": {} } }, "Slice": { "description": "The part of a list or text from start (from 0) up to, not including, end; negative counts from the end", "params": { "type": "object", "properties": { "value": {}, "start": { "type": "number" }, "end": { "type": "number" } }, "required": ["start"], "additionalProperties": false }, "returns": {} }, "Includes": { "description": "Whether a list has the item, or a text contains the words", "params": { "type": "object", "properties": { "value": {}, "item": {} }, "additionalProperties": false }, "returns": { "type": "boolean" } }, "Shuffle": { "description": "The list in random order; only inside @Set", "params": { "type": "object", "properties": { "list": { "anyOf": [{ "type": "array", "items": {} }, { "type": "null" }] } }, "additionalProperties": false }, "returns": { "type": "array", "items": {} } }, "Merge": { "description": "The object with some fields changed or added, such as @Merge(task, {done: true})", "params": { "type": "object", "properties": { "object": {}, "changes": {} }, "additionalProperties": false }, "returns": {} }, "Split": { "description": 'Text cut into a list at every separator; "" gives its letters', "params": { "type": "object", "properties": { "text": {}, "separator": { "type": "string" } }, "required": ["separator"], "additionalProperties": false }, "returns": { "type": "array", "items": {} } }, "Join": { "description": "A list as one text, with the separator between the items", "params": { "type": "object", "properties": { "list": { "anyOf": [{ "type": "array", "items": {} }, { "type": "null" }] }, "separator": { "type": "string" } }, "required": ["separator"], "additionalProperties": false }, "returns": { "type": "string" } }, "Lower": { "description": "Text in small letters without spaces around it, to compare what someone typed", "params": { "type": "object", "properties": { "text": {} }, "additionalProperties": false }, "returns": { "type": "string" } }, "Random": { "description": "A random whole number from min to max, both included; only inside @Set", "params": { "type": "object", "properties": { "min": { "type": "number" }, "max": { "type": "number" } }, "required": ["min", "max"], "additionalProperties": false }, "returns": { "type": "number" } }, "Now": { "description": 'The local time: {date: "2026-01-31", weekday: "Saturday", hour, minute, second, seconds}, where seconds counts up for ever, for measuring time', "params": { "type": "object", "properties": {}, "additionalProperties": false }, "returns": {} }, "Pow": { "description": "base to the power of exponent", "params": { "type": "object", "properties": { "base": { "type": "number" }, "exponent": { "type": "number" } }, "required": ["base", "exponent"], "additionalProperties": false }, "returns": { "type": "number" } }, "Sqrt": { "description": "Square root", "params": { "type": "object", "properties": { "number": { "type": "number" } }, "required": ["number"], "additionalProperties": false }, "returns": { "type": "number" } }, "Sin": { "description": "Sine of an angle in degrees", "params": { "type": "object", "properties": { "degrees": { "type": "number" } }, "required": ["degrees"], "additionalProperties": false }, "returns": { "type": "number" } }, "Cos": { "description": "Cosine of an angle in degrees", "params": { "type": "object", "properties": { "degrees": { "type": "number" } }, "required": ["degrees"], "additionalProperties": false }, "returns": { "type": "number" } } }, "actions": { "CopyToClipboard": { "description": "Copies text to the clipboard", "params": { "type": "object", "properties": { "text": { "type": "string" } }, "required": ["text"], "additionalProperties": false } } } }, "bindings": { "Input": ["value"], "Select": ["value"], "Slider": ["value"], "Toggle": ["value"], "Tabs": ["value"] } }, standardFunctions);
export {
  createProgram,
  library,
  mergeStatements,
  split2 as split,
  tokenize2 as tokenize
};
