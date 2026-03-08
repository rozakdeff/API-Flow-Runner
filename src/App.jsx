import { useEffect, useMemo, useRef, useState } from "react";
import { openApiToFlow, parseOpenApiDocument } from "./lib/openapi.js";

const STORAGE_KEYS = {
  baseUrl: "api_flow_base_url",
  baseVars: "api_flow_base_vars",
  steps: "api_flow_steps",
  history: "api_flow_history",
  useDevProxy: "api_flow_use_dev_proxy",
  autoAuth: "api_flow_auto_auth",
  environment: "api_flow_environment",
  themeMode: "api_flow_theme_mode",
  runtimeCollapsed: "api_flow_runtime_collapsed",
  historyCollapsed: "api_flow_history_collapsed",
  rightPanelCollapsed: "api_flow_right_panel_collapsed",
  editorSectionsCollapsed: "api_flow_editor_sections_collapsed",
  projects: "api_flow_projects",
  activeProjectId: "api_flow_active_project_id",
};
const PROJECT_DATA_PREFIX = "api_flow_project_data_";
const DEFAULT_EDITOR_SECTIONS = {
  headersBuilder: true,
  assertionBuilder: true,
  bodyBuilder: false,
  saveBuilder: true,
  responsePicker: true,
  responseAssertions: true,
  responseSaved: true,
  responseHeaders: true,
  responseBody: true,
};

const methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
const valueTypes = ["string", "number", "boolean", "null", "json"];
const STANDARD_HEADERS = [
  "Accept",
  "Authorization",
  "Content-Type",
  "X-API-Key",
  "User-Agent",
  "Cache-Control",
  "If-None-Match",
  "X-Request-Id",
];
const AUTO_RUNTIME_FIELDS = [
  {
    varName: "authToken",
    paths: [
      "body.token",
      "body.access_token",
      "body.accessToken",
      "body.data.token",
      "body.data.access_token",
      "body.data.accessToken",
      "body.auth.token",
      "body.result.token",
      "headers.authorization",
    ],
  },
  {
    varName: "refreshToken",
    paths: [
      "body.refresh_token",
      "body.refreshToken",
      "body.data.refresh_token",
      "body.data.refreshToken",
    ],
  },
  {
    varName: "userId",
    paths: [
      "body.user.id",
      "body.user_id",
      "body.data.user.id",
      "body.data.user_id",
      "body.data.id",
      "body.id",
    ],
  },
];

const makeId = () => crypto.randomUUID();

const makeKvRow = (seed = {}) => ({
  id: makeId(),
  key: seed.key || "",
  value: seed.value ?? "",
  type: seed.type || "string",
});

const makeAssertRow = (seed = {}) => ({
  id: makeId(),
  path: seed.path || "status",
  op: seed.op || "eq",
  value: seed.value ?? "",
  valueType: seed.valueType || "number",
});

const makeSaveRow = (seed = {}) => ({
  id: makeId(),
  varName: seed.varName || "",
  sourcePath: seed.sourcePath || "body.token",
});

const createStep = (seed = {}) => ({
  id: makeId(),
  name: seed.name || "New Step",
  method: seed.method || "GET",
  path: seed.path || "/",
  headersRows: seed.headersRows || [makeKvRow({ key: "Accept", value: "application/json" })],
  bodyRows: seed.bodyRows || [],
  assertRows: seed.assertRows || [makeAssertRow({ path: "status", op: "eq", value: "200", valueType: "number" })],
  saveRows: seed.saveRows || [],
  enabled: seed.enabled ?? true,
  collapsed: seed.collapsed ?? false,
  status: seed.status || "idle",
  lastResult: seed.lastResult || null,
});

const templates = {
  login: createStep({
    name: "Login",
    method: "POST",
    path: "/auth/login",
    headersRows: [makeKvRow({ key: "Content-Type", value: "application/json" })],
    bodyRows: [
      makeKvRow({ key: "email", value: "{{email}}", type: "string" }),
      makeKvRow({ key: "password", value: "{{password}}", type: "string" }),
    ],
    assertRows: [makeAssertRow({ path: "status", op: "eq", value: "200", valueType: "number" })],
    saveRows: [makeSaveRow({ varName: "token", sourcePath: "body.token" })],
  }),
  profile: createStep({
    name: "Get Profile",
    method: "GET",
    path: "/auth/me",
    headersRows: [
      makeKvRow({ key: "Authorization", value: "Bearer {{token}}", type: "string" }),
    ],
    assertRows: [
      makeAssertRow({ path: "status", op: "eq", value: "200", valueType: "number" }),
      makeAssertRow({ path: "body.user.id", op: "exists", valueType: "null", value: "" }),
    ],
  }),
  register: createStep({
    name: "Register",
    method: "POST",
    path: "/auth/register",
    headersRows: [makeKvRow({ key: "Content-Type", value: "application/json" })],
    bodyRows: [
      makeKvRow({ key: "name", value: "{{name}}", type: "string" }),
      makeKvRow({ key: "email", value: "{{email}}", type: "string" }),
      makeKvRow({ key: "password", value: "{{password}}", type: "string" }),
    ],
    assertRows: [makeAssertRow({ path: "status", op: "eq", value: "201", valueType: "number" })],
  }),
  refreshToken: createStep({
    name: "Refresh Token",
    method: "POST",
    path: "/auth/refresh",
    headersRows: [makeKvRow({ key: "Content-Type", value: "application/json" })],
    bodyRows: [makeKvRow({ key: "refreshToken", value: "{{refreshToken}}", type: "string" })],
    assertRows: [makeAssertRow({ path: "status", op: "eq", value: "200", valueType: "number" })],
    saveRows: [makeSaveRow({ varName: "token", sourcePath: "body.token" })],
  }),
  logout: createStep({
    name: "Logout",
    method: "POST",
    path: "/auth/logout",
    assertRows: [makeAssertRow({ path: "status", op: "eq", value: "200", valueType: "number" })],
  }),
  healthCheck: createStep({
    name: "Health Check",
    method: "GET",
    path: "/health",
    assertRows: [makeAssertRow({ path: "status", op: "eq", value: "200", valueType: "number" })],
  }),
  listItems: createStep({
    name: "List Items",
    method: "GET",
    path: "/items",
    assertRows: [makeAssertRow({ path: "status", op: "eq", value: "200", valueType: "number" })],
  }),
  getItemById: createStep({
    name: "Get Item By ID",
    method: "GET",
    path: "/items/{{itemId}}",
    assertRows: [makeAssertRow({ path: "status", op: "eq", value: "200", valueType: "number" })],
    saveRows: [makeSaveRow({ varName: "itemId", sourcePath: "body.id" })],
  }),
  createItem: createStep({
    name: "Create Item",
    method: "POST",
    path: "/items",
    headersRows: [makeKvRow({ key: "Content-Type", value: "application/json" })],
    bodyRows: [
      makeKvRow({ key: "name", value: "{{itemName}}", type: "string" }),
      makeKvRow({ key: "description", value: "{{itemDescription}}", type: "string" }),
    ],
    assertRows: [makeAssertRow({ path: "status", op: "eq", value: "201", valueType: "number" })],
    saveRows: [makeSaveRow({ varName: "itemId", sourcePath: "body.id" })],
  }),
  updateItem: createStep({
    name: "Update Item",
    method: "PUT",
    path: "/items/{{itemId}}",
    headersRows: [makeKvRow({ key: "Content-Type", value: "application/json" })],
    bodyRows: [
      makeKvRow({ key: "name", value: "{{itemName}}", type: "string" }),
      makeKvRow({ key: "description", value: "{{itemDescription}}", type: "string" }),
    ],
    assertRows: [makeAssertRow({ path: "status", op: "eq", value: "200", valueType: "number" })],
  }),
  deleteItem: createStep({
    name: "Delete Item",
    method: "DELETE",
    path: "/items/{{itemId}}",
    assertRows: [makeAssertRow({ path: "status", op: "eq", value: "200", valueType: "number" })],
  }),
};

const TEMPLATE_OPTIONS = [
  { key: "login", label: "Auth: Login" },
  { key: "register", label: "Auth: Register" },
  { key: "refreshToken", label: "Auth: Refresh Token" },
  { key: "profile", label: "Auth: Get Profile" },
  { key: "logout", label: "Auth: Logout" },
  { key: "healthCheck", label: "System: Health Check" },
  { key: "listItems", label: "CRUD: List Items" },
  { key: "getItemById", label: "CRUD: Get Item By ID" },
  { key: "createItem", label: "CRUD: Create Item" },
  { key: "updateItem", label: "CRUD: Update Item" },
  { key: "deleteItem", label: "CRUD: Delete Item" },
];

const defaultSteps = [templates.login];

const safeGetItem = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const safeSetItem = (key, value) => {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

const safeRemoveItem = (key) => {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
};

const readStorage = (key, fallback) => safeGetItem(key) ?? fallback;

const readJsonStorage = (key, fallback) => {
  try {
    const value = safeGetItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
};

const getProjectDataKey = (projectId) => `${PROJECT_DATA_PREFIX}${projectId}`;

const getDefaultBaseVarsText = () =>
  JSON.stringify({ email: "user@mail.com", password: "secret123" }, null, 2);

const makeDefaultProjectData = () => ({
  baseUrl: "https://api.example.com",
  baseVarsText: getDefaultBaseVarsText(),
  steps: defaultSteps.map(normalizeStep),
  history: [],
  runtimeVars: parseJson(getDefaultBaseVarsText(), {}) || {},
  useDevProxy: true,
  autoAuth: true,
  environment: "Production",
  runtimeCollapsed: true,
  historyCollapsed: true,
  rightPanelCollapsed: true,
  editorSectionsCollapsed: { ...DEFAULT_EDITOR_SECTIONS },
});

const normalizeProjectData = (raw) => {
  const fallback = makeDefaultProjectData();
  const source = raw && typeof raw === "object" ? raw : {};
  const baseVarsText = typeof source.baseVarsText === "string" ? source.baseVarsText : fallback.baseVarsText;
  const parsed = parseJson(baseVarsText, {});
  const parsedObj = parsed && !Array.isArray(parsed) ? parsed : {};
  const rawEditorSections =
    source.editorSectionsCollapsed &&
    typeof source.editorSectionsCollapsed === "object" &&
    !Array.isArray(source.editorSectionsCollapsed)
      ? source.editorSectionsCollapsed
      : {};
  const editorSectionsCollapsed = { ...DEFAULT_EDITOR_SECTIONS };
  Object.keys(DEFAULT_EDITOR_SECTIONS).forEach((key) => {
    if (Object.hasOwn(rawEditorSections, key)) {
      editorSectionsCollapsed[key] = Boolean(rawEditorSections[key]);
    }
  });
  return {
    baseUrl: typeof source.baseUrl === "string" ? source.baseUrl : fallback.baseUrl,
    baseVarsText,
    steps: Array.isArray(source.steps) && source.steps.length > 0 ? source.steps.map(normalizeStep) : fallback.steps,
    history: Array.isArray(source.history) ? source.history : [],
    runtimeVars:
      source.runtimeVars && typeof source.runtimeVars === "object" && !Array.isArray(source.runtimeVars)
        ? source.runtimeVars
        : parsedObj,
    useDevProxy: Boolean(source.useDevProxy ?? fallback.useDevProxy),
    autoAuth: Boolean(source.autoAuth ?? fallback.autoAuth),
    environment: typeof source.environment === "string" ? source.environment : fallback.environment,
    runtimeCollapsed: Boolean(source.runtimeCollapsed ?? fallback.runtimeCollapsed),
    historyCollapsed: Boolean(source.historyCollapsed ?? fallback.historyCollapsed),
    rightPanelCollapsed: Boolean(source.rightPanelCollapsed ?? fallback.rightPanelCollapsed),
    editorSectionsCollapsed,
  };
};


const parseJson = (value, fallback = null) => {
  if (!value?.trim()) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const replaceVarsInString = (input, vars) =>
  String(input).replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, key) => {
    if (Object.hasOwn(vars, key)) return String(vars[key]);
    return `{{${key}}}`;
  });

const normalizeBaseUrl = (value) => {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  const host = raw.split("/")[0].toLowerCase();
  const isLocalhost = host === "localhost" || host.startsWith("localhost:");
  const isLoopback = host === "127.0.0.1" || host.startsWith("127.0.0.1:");
  const isHerdLike = host.endsWith(".test");
  const protocol = isHerdLike ? "https" : isLocalhost || isLoopback ? "http" : "https";
  return `${protocol}://${raw}`;
};

const deepReplaceVars = (value, vars) => {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return replaceVarsInString(value, vars);
  if (Array.isArray(value)) return value.map((item) => deepReplaceVars(item, vars));
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, val]) => [key, deepReplaceVars(val, vars)])
    );
  }
  return value;
};

const getByPath = (obj, path) => {
  if (!path) return undefined;
  const normalized = path.replace(/\[(\d+)\]/g, ".$1");
  const parts = normalized.split(".").filter(Boolean);
  let cursor = obj;
  for (const part of parts) {
    if (cursor === null || cursor === undefined) return undefined;
    cursor = cursor[part];
  }
  return cursor;
};

const normalizeMaybeBearerToken = (value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return "";
  const bearer = trimmed.match(/^Bearer\s+(.+)$/i);
  return bearer ? bearer[1].trim() : trimmed;
};

const collectAutoRuntime = (scope) => {
  const found = {};
  AUTO_RUNTIME_FIELDS.forEach((field) => {
    for (const path of field.paths) {
      const raw = getByPath(scope, path);
      if (raw === undefined || raw === null || raw === "") continue;
      found[field.varName] = field.varName.toLowerCase().includes("token")
        ? normalizeMaybeBearerToken(raw)
        : raw;
      break;
    }
  });

  if (found.authToken && !found.token) found.token = found.authToken;
  if (found.authToken && !found.accessToken) found.accessToken = found.authToken;
  return found;
};

const toVarName = (path) => {
  const last = String(path).split(".").pop() || "value";
  const cleaned = last.replace(/\[[0-9]+\]/g, "").replace(/[^a-zA-Z0-9_]/g, "_");
  const normalized = cleaned.replace(/^_+|_+$/g, "");
  return normalized || "value";
};

const collectPickablePaths = (value, rootPath, limit = 60) => {
  const out = [];

  const walk = (node, path) => {
    if (out.length >= limit) return;
    if (node === null || node === undefined) {
      out.push({ path, preview: "null" });
      return;
    }
    if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") {
      out.push({ path, preview: String(node).slice(0, 80) });
      return;
    }
    if (Array.isArray(node)) {
      if (node.length === 0) {
        out.push({ path, preview: "[]" });
        return;
      }
      node.slice(0, 5).forEach((item, index) => walk(item, `${path}[${index}]`));
      return;
    }
    if (typeof node === "object") {
      const entries = Object.entries(node);
      if (entries.length === 0) {
        out.push({ path, preview: "{}" });
        return;
      }
      entries.forEach(([key, val]) => walk(val, `${path}.${key}`));
    }
  };

  walk(value, rootPath);
  return out;
};

const pretty = (value) => {
  if (value === null || value === undefined || value === "") return "";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

const isEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const toTypedValue = (value, type) => {
  if (type === "number") {
    const num = Number(value);
    return Number.isNaN(num) ? value : num;
  }
  if (type === "boolean") return String(value).toLowerCase() === "true";
  if (type === "null") return null;
  if (type === "json") {
    const parsed = parseJson(String(value), null);
    return parsed === null ? value : parsed;
  }
  return value;
};

const rowsToObject = (rows, vars) => {
  const out = {};
  rows.forEach((row) => {
    if (!row.key?.trim()) return;
    const replaced = replaceVarsInString(row.value ?? "", vars);
    out[row.key.trim()] = toTypedValue(replaced, row.type || "string");
  });
  return out;
};

const rowsToAssert = (rows, vars) =>
  rows
    .filter((row) => row.path?.trim())
    .map((row) => {
      const replaced = replaceVarsInString(row.value ?? "", vars);
      return {
        path: row.path.trim(),
        op: row.op || "eq",
        value: toTypedValue(replaced, row.valueType || "string"),
      };
    });

const rowsToSaveMap = (rows) => {
  const out = {};
  rows.forEach((row) => {
    if (!row.varName?.trim() || !row.sourcePath?.trim()) return;
    out[row.varName.trim()] = row.sourcePath.trim();
  });
  return out;
};

const objectToRows = (obj) => {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [];
  return Object.entries(obj).map(([key, value]) =>
    makeKvRow({
      key,
      value: typeof value === "string" ? value : JSON.stringify(value),
      type: typeof value === "number" ? "number" : typeof value === "boolean" ? "boolean" : value === null ? "null" : "string",
    })
  );
};

const assertsToRows = (arr) => {
  if (!Array.isArray(arr)) return [];
  return arr.map((item) =>
    makeAssertRow({
      path: item.path || "status",
      op: item.op || "eq",
      value: item.value === undefined || item.value === null ? "" : String(item.value),
      valueType:
        typeof item.value === "number"
          ? "number"
          : typeof item.value === "boolean"
            ? "boolean"
            : item.value === null
              ? "null"
              : "string",
    })
  );
};

const saveMapToRows = (obj) => {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [];
  return Object.entries(obj).map(([varName, sourcePath]) =>
    makeSaveRow({ varName, sourcePath: String(sourcePath) })
  );
};

const evaluateAssertions = (rules, context) => {
  if (!Array.isArray(rules) || rules.length === 0) return { passed: true, items: [] };

  const items = rules.map((rule) => {
    const path = rule?.path;
    const op = (rule?.op || "eq").toLowerCase();
    const expected = rule?.value;
    const actual = getByPath(context, path);
    let pass = false;

    if (op === "exists") pass = actual !== undefined && actual !== null;
    if (op === "not_exists") pass = actual === undefined || actual === null;
    if (op === "eq") pass = isEqual(actual, expected);
    if (op === "neq") pass = !isEqual(actual, expected);
    if (op === "contains") {
      if (typeof actual === "string") pass = actual.includes(String(expected ?? ""));
      if (Array.isArray(actual)) pass = actual.some((item) => isEqual(item, expected));
    }
    if (["gt", "gte", "lt", "lte"].includes(op)) {
      const a = Number(actual);
      const b = Number(expected);
      if (!Number.isNaN(a) && !Number.isNaN(b)) {
        if (op === "gt") pass = a > b;
        if (op === "gte") pass = a >= b;
        if (op === "lt") pass = a < b;
        if (op === "lte") pass = a <= b;
      }
    }
    if (op === "match" && typeof actual === "string" && typeof expected === "string") {
      try {
        pass = new RegExp(expected).test(actual);
      } catch {
        pass = false;
      }
    }

    return { path, op, expected, actual, pass };
  });

  return { passed: items.every((item) => item.pass), items };
};

const normalizeStep = (step) => {
  if (step.headersRows) {
    return createStep({
      ...step,
      headersRows: step.headersRows,
      bodyRows: step.bodyRows,
      assertRows: step.assertRows,
      saveRows: step.saveRows,
      enabled: step.enabled ?? true,
      id: step.id || makeId(),
      collapsed: Boolean(step.collapsed),
      status: step.status || "idle",
      lastResult: step.lastResult || null,
    });
  }

  const legacyHeaders = parseJson(step.headersText || "{}", {});
  const legacyBody = parseJson(step.bodyText || "", {});
  const legacyAssert = parseJson(step.assertText || "[]", []);
  const legacySave = parseJson(step.saveText || "{}", {});

  return createStep({
    id: step.id || makeId(),
    name: step.name,
    method: step.method,
    path: step.path,
    headersRows: objectToRows(legacyHeaders),
    bodyRows: objectToRows(legacyBody),
    assertRows: assertsToRows(legacyAssert),
    saveRows: saveMapToRows(legacySave),
    enabled: step.enabled ?? true,
    collapsed: step.collapsed,
    status: step.status,
    lastResult: step.lastResult,
  });
};

function Icon({ name }) {
  const common = { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" };
  if (name === "play") return <svg {...common}><polygon points="5 3 19 12 5 21 5 3" /></svg>;
  if (name === "plus") return <svg {...common}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>;
  if (name === "trash") return <svg {...common}><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14H6L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4h6v2" /></svg>;
  if (name === "copy") return <svg {...common}><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>;
  if (name === "refresh") return <svg {...common}><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15" /></svg>;
  if (name === "chevronDown") return <svg {...common}><polyline points="6 9 12 15 18 9" /></svg>;
  if (name === "chevronRight") return <svg {...common}><polyline points="9 6 15 12 9 18" /></svg>;
  if (name === "chevronLeft") return <svg {...common}><polyline points="15 6 9 12 15 18" /></svg>;
  if (name === "clear") return <svg {...common}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>;
  if (name === "settings") return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1z" /></svg>;
  if (name === "bell") return <svg {...common}><path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 7h18s-3 0-3-7" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>;
  if (name === "terminal") return <svg {...common}><polyline points="4 17 10 11 4 5" /><line x1="12" y1="19" x2="20" y2="19" /></svg>;
  if (name === "link") return <svg {...common}><path d="M10 13a5 5 0 0 1 0-7l2-2a5 5 0 0 1 7 7l-1 1" /><path d="M14 11a5 5 0 0 1 0 7l-2 2a5 5 0 0 1-7-7l1-1" /></svg>;
  return <svg {...common}><circle cx="12" cy="12" r="9" /></svg>;
}

export default function App() {
  const preferredTheme =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  const legacyBaseVarsText = readStorage(STORAGE_KEYS.baseVars, getDefaultBaseVarsText());
  const legacyBaseVars = parseJson(legacyBaseVarsText, {}) || {};
  const legacySteps = (() => {
    const stored = readJsonStorage(STORAGE_KEYS.steps, defaultSteps);
    if (!Array.isArray(stored) || stored.length === 0) return defaultSteps.map(normalizeStep);
    return stored.map(normalizeStep);
  })();
  const legacyHistory = readJsonStorage(STORAGE_KEYS.history, []);
  const initialProjectData = normalizeProjectData({
    baseUrl: readStorage(STORAGE_KEYS.baseUrl, "https://api.example.com"),
    baseVarsText: legacyBaseVarsText,
    steps: legacySteps,
    history: legacyHistory,
    runtimeVars: legacyBaseVars,
    useDevProxy: readStorage(STORAGE_KEYS.useDevProxy, "1") === "1",
    autoAuth: readStorage(STORAGE_KEYS.autoAuth, "1") === "1",
    environment: readStorage(STORAGE_KEYS.environment, "Production"),
    runtimeCollapsed: readStorage(STORAGE_KEYS.runtimeCollapsed, "1") === "1",
    historyCollapsed: readStorage(STORAGE_KEYS.historyCollapsed, "1") === "1",
    rightPanelCollapsed: readStorage(STORAGE_KEYS.rightPanelCollapsed, "1") === "1",
    editorSectionsCollapsed: readJsonStorage(
      STORAGE_KEYS.editorSectionsCollapsed,
      DEFAULT_EDITOR_SECTIONS
    ),
  });
  const initialProjectId = "default";

  const [projectIndex, setProjectIndex] = useState(() => {
    const stored = readJsonStorage(STORAGE_KEYS.projects, null);
    if (Array.isArray(stored) && stored.length > 0) return stored;
    return [{ id: initialProjectId, name: "Default Project", updatedAt: new Date().toISOString() }];
  });
  const [activeProjectId, setActiveProjectId] = useState(
    () => readStorage(STORAGE_KEYS.activeProjectId, initialProjectId)
  );
  const [baseUrl, setBaseUrl] = useState(initialProjectData.baseUrl);
  const [themeMode, setThemeMode] = useState(
    () => readStorage(STORAGE_KEYS.themeMode, preferredTheme) || "dark"
  );
  const [baseVarsText, setBaseVarsText] = useState(initialProjectData.baseVarsText);
  const [steps, setSteps] = useState(initialProjectData.steps);
  const [runtimeVars, setRuntimeVars] = useState(initialProjectData.runtimeVars);
  const [history, setHistory] = useState(initialProjectData.history);
  const [error, setError] = useState("");
  const [runningStepId, setRunningStepId] = useState("");
  const [draggedStepIds, setDraggedStepIds] = useState([]);
  const [selectedStepIds, setSelectedStepIds] = useState([]);
  const [selectionAnchorId, setSelectionAnchorId] = useState("");
  const [activeStepId, setActiveStepId] = useState("");
  const [useDevProxy, setUseDevProxy] = useState(initialProjectData.useDevProxy);
  const [autoAuth, setAutoAuth] = useState(initialProjectData.autoAuth);
  const [environment, setEnvironment] = useState(initialProjectData.environment);
  const [runtimeCollapsed, setRuntimeCollapsed] = useState(initialProjectData.runtimeCollapsed);
  const [historyCollapsed, setHistoryCollapsed] = useState(initialProjectData.historyCollapsed);
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState(initialProjectData.rightPanelCollapsed);
  const [editorSectionsCollapsed, setEditorSectionsCollapsed] = useState(
    initialProjectData.editorSectionsCollapsed
  );
  const [selectedTemplateKey, setSelectedTemplateKey] = useState("login");
  const dragPointerYRef = useRef(0);
  const importFileRef = useRef(null);
  const openApiFileRef = useRef(null);

  const copyToClipboard = async (value, label = "content") => {
    try {
      if (!navigator?.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(pretty(value));
      setError(`Copied ${label} to clipboard.`);
    } catch {
      setError(`Failed to copy ${label}. Clipboard access was blocked.`);
    }
  };

  const isSectionCollapsed = (key) => Boolean(editorSectionsCollapsed[key]);
  const toggleEditorSection = (key) => {
    setEditorSectionsCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const baseVarsParsed = useMemo(() => parseJson(baseVarsText, {}), [baseVarsText]);
  const baseVarObject =
    baseVarsParsed && !Array.isArray(baseVarsParsed) && typeof baseVarsParsed === "object"
      ? baseVarsParsed
      : {};
  const globalVarKeys = Object.keys(baseVarObject);
  const localVarKeys = Object.keys(runtimeVars || {}).filter(
    (key) => !Object.hasOwn(baseVarObject, key) || !isEqual(baseVarObject[key], runtimeVars[key])
  );
  const persistProjectIndex = (nextIndex, nextActiveId = activeProjectId) => {
    setProjectIndex(nextIndex);
    safeSetItem(STORAGE_KEYS.projects, JSON.stringify(nextIndex));
    safeSetItem(STORAGE_KEYS.activeProjectId, nextActiveId);
  };

  const writeProjectData = (projectId, data, projectName = "Project") => {
    safeSetItem(getProjectDataKey(projectId), JSON.stringify(normalizeProjectData(data)));
    setProjectIndex((prev) => {
      const nextIndex = prev.map((project) =>
        project.id === projectId
          ? { ...project, name: project.name || projectName, updatedAt: new Date().toISOString() }
          : project
      );
      safeSetItem(STORAGE_KEYS.projects, JSON.stringify(nextIndex));
      return nextIndex;
    });
    safeSetItem(STORAGE_KEYS.activeProjectId, projectId);
  };

  const loadProject = (projectId) => {
    const stored = readJsonStorage(getProjectDataKey(projectId), null);
    const data = normalizeProjectData(stored);
    const safeSteps =
      Array.isArray(data.steps) && data.steps.length > 0
        ? data.steps.map(normalizeStep)
        : makeDefaultProjectData().steps;
    const safeSections = {
      ...DEFAULT_EDITOR_SECTIONS,
      ...(data.editorSectionsCollapsed || {}),
    };
    setBaseUrl(data.baseUrl);
    setBaseVarsText(data.baseVarsText);
    setSteps(safeSteps);
    setHistory(data.history);
    setRuntimeVars(data.runtimeVars);
    setUseDevProxy(data.useDevProxy);
    setAutoAuth(data.autoAuth);
    setEnvironment(data.environment);
    setRuntimeCollapsed(data.runtimeCollapsed);
    setHistoryCollapsed(data.historyCollapsed);
    setRightPanelCollapsed(data.rightPanelCollapsed);
    setEditorSectionsCollapsed(safeSections);
    setError("");
    setRunningStepId("");
    setDraggedStepIds([]);
    setSelectedStepIds([]);
    setSelectionAnchorId("");
    setActiveStepId(safeSteps[0]?.id || "");
  };

  useEffect(() => {
    if (!projectIndex.some((project) => project.id === activeProjectId)) {
      const fallbackId = projectIndex[0]?.id || initialProjectId;
      setActiveProjectId(fallbackId);
      safeSetItem(STORAGE_KEYS.activeProjectId, fallbackId);
      return;
    }
    loadProject(activeProjectId);
  }, [activeProjectId]);

  useEffect(() => {
    const hasActiveData = Boolean(readJsonStorage(getProjectDataKey(activeProjectId), null));
    if (hasActiveData) return;
    writeProjectData(activeProjectId, {
      baseUrl,
      baseVarsText,
      steps,
      history,
      runtimeVars,
      useDevProxy,
      autoAuth,
      environment,
      runtimeCollapsed,
      historyCollapsed,
      rightPanelCollapsed,
      editorSectionsCollapsed,
    });
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const nextTheme = themeMode === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", nextTheme);
    safeSetItem(STORAGE_KEYS.themeMode, nextTheme);
  }, [themeMode]);

  useEffect(() => {
    if (!activeProjectId) return;
    const activeMeta = projectIndex.find((project) => project.id === activeProjectId);
    writeProjectData(
      activeProjectId,
      {
        baseUrl,
        baseVarsText,
        steps,
        history,
        runtimeVars,
        useDevProxy,
        autoAuth,
        environment,
        runtimeCollapsed,
        historyCollapsed,
        rightPanelCollapsed,
        editorSectionsCollapsed,
      },
      activeMeta?.name || "Project"
    );
    // Keep legacy keys in sync for backward compatibility.
    safeSetItem(STORAGE_KEYS.baseUrl, baseUrl);
    safeSetItem(STORAGE_KEYS.baseVars, baseVarsText);
    safeSetItem(STORAGE_KEYS.steps, JSON.stringify(steps));
    safeSetItem(STORAGE_KEYS.history, JSON.stringify(history));
    safeSetItem(STORAGE_KEYS.useDevProxy, useDevProxy ? "1" : "0");
    safeSetItem(STORAGE_KEYS.autoAuth, autoAuth ? "1" : "0");
    safeSetItem(STORAGE_KEYS.environment, environment);
    safeSetItem(STORAGE_KEYS.runtimeCollapsed, runtimeCollapsed ? "1" : "0");
    safeSetItem(STORAGE_KEYS.historyCollapsed, historyCollapsed ? "1" : "0");
    safeSetItem(STORAGE_KEYS.rightPanelCollapsed, rightPanelCollapsed ? "1" : "0");
    safeSetItem(
      STORAGE_KEYS.editorSectionsCollapsed,
      JSON.stringify(editorSectionsCollapsed)
    );
  }, [
    activeProjectId,
    baseUrl,
    baseVarsText,
    steps,
    history,
    runtimeVars,
    useDevProxy,
    autoAuth,
    environment,
    runtimeCollapsed,
    historyCollapsed,
    rightPanelCollapsed,
    editorSectionsCollapsed,
  ]);

  const persistSteps = (next) => {
    setSteps(next);
    safeSetItem(STORAGE_KEYS.steps, JSON.stringify(next));
  };

  const resetFlowState = (inputSteps = steps) =>
    inputSteps.map((step) => ({ ...step, status: "idle", lastResult: null }));

  const updateStep = (id, field, value) => {
    persistSteps(steps.map((step) => (step.id === id ? { ...step, [field]: value } : step)));
  };

  const updateRow = (stepId, rowField, rowId, field, value) => {
    const next = steps.map((step) => {
      if (step.id !== stepId) return step;
      return {
        ...step,
        [rowField]: step[rowField].map((row) => (row.id === rowId ? { ...row, [field]: value } : row)),
      };
    });
    persistSteps(next);
  };

  const addSaveFromPath = (stepId, sourcePath) => {
    const targetStep = steps.find((step) => step.id === stepId);
    if (!targetStep) return;

    const existingNames = new Set(targetStep.saveRows.map((row) => row.varName).filter(Boolean));
    let baseName = toVarName(sourcePath);
    let candidate = baseName;
    let suffix = 2;
    while (existingNames.has(candidate)) {
      candidate = `${baseName}_${suffix}`;
      suffix += 1;
    }

    const next = steps.map((step) =>
      step.id === stepId
        ? {
            ...step,
            saveRows: [...step.saveRows, makeSaveRow({ varName: candidate, sourcePath })],
          }
        : step
    );
    persistSteps(next);
  };

  const addRow = (stepId, rowField) => {
    const factory =
      rowField === "assertRows"
        ? makeAssertRow
        : rowField === "saveRows"
          ? makeSaveRow
          : makeKvRow;

    const next = steps.map((step) =>
      step.id === stepId ? { ...step, [rowField]: [...step[rowField], factory()] } : step
    );
    persistSteps(next);
  };

  const removeRow = (stepId, rowField, rowId) => {
    const next = steps.map((step) =>
      step.id === stepId
        ? { ...step, [rowField]: step[rowField].filter((row) => row.id !== rowId) }
        : step
    );
    persistSteps(next);
  };

  const addStepAfter = (index, template = null) => {
    const next = [...steps];
    const seed =
      template && templates[template]
        ? templates[template]
        : createStep({ name: `Step ${steps.length + 1}` });
    next.splice(index + 1, 0, normalizeStep(seed));
    persistSteps(next);
  };

  const duplicateStep = (index) => {
    const source = steps[index];
    const copy = normalizeStep({
      ...source,
      id: makeId(),
      name: `${source.name} Copy`,
      status: "idle",
      lastResult: null,
      headersRows: source.headersRows.map((row) => ({ ...row, id: makeId() })),
      bodyRows: source.bodyRows.map((row) => ({ ...row, id: makeId() })),
      assertRows: source.assertRows.map((row) => ({ ...row, id: makeId() })),
      saveRows: source.saveRows.map((row) => ({ ...row, id: makeId() })),
    });
    const next = [...steps];
    next.splice(index + 1, 0, copy);
    persistSteps(resetFlowState(next));
    setRuntimeVars(baseVarsParsed && !Array.isArray(baseVarsParsed) ? baseVarsParsed : {});
  };

  const removeStep = (id) => {
    if (steps.length === 1) return;
    const next = steps.filter((step) => step.id !== id);
    persistSteps(resetFlowState(next));
    setRuntimeVars(baseVarsParsed && !Array.isArray(baseVarsParsed) ? baseVarsParsed : {});
  };

  const toggleCollapse = (id) => {
    persistSteps(
      steps.map((step) => (step.id === id ? { ...step, collapsed: !step.collapsed } : step))
    );
  };

  const clearHistory = () => {
    setHistory([]);
    safeSetItem(STORAGE_KEYS.history, JSON.stringify([]));
  };

  const resetSession = () => {
    if (!baseVarsParsed || Array.isArray(baseVarsParsed)) {
      setError("Base variables must be a valid JSON object.");
      return;
    }
    setRuntimeVars(baseVarsParsed);
    persistSteps(resetFlowState());
    setError("");
  };

  const reorderSteps = (fromId, toId) => {
    const movingIds = Array.isArray(fromId) ? fromId : [fromId];
    const cleanMovingIds = movingIds.filter(Boolean);
    if (cleanMovingIds.length === 0 || !toId) return;
    if (cleanMovingIds.includes(toId)) return;

    const movingSet = new Set(cleanMovingIds);
    const movingSteps = steps.filter((step) => movingSet.has(step.id));
    const remaining = steps.filter((step) => !movingSet.has(step.id));
    const toIndex = remaining.findIndex((step) => step.id === toId);
    if (toIndex === -1 || movingSteps.length === 0) return;

    const next = [...remaining];
    next.splice(toIndex, 0, ...movingSteps);

    persistSteps(next);
    setSelectedStepIds(movingSteps.map((step) => step.id));
    setSelectionAnchorId(movingSteps[0]?.id || "");
    setError("");
  };

  const runStep = async (index) => {
    const step = steps[index];
    if (!step.enabled) {
      setError("Step is inactive. Enable it before running.");
      return;
    }

    const previousActive = [...steps.slice(0, index)]
      .reverse()
      .find((item) => item.enabled && item.status !== "pass");
    if (previousActive) {
      setError("Run all previous active steps until they pass.");
      return;
    }

    if (!baseVarsParsed || Array.isArray(baseVarsParsed)) {
      setError("Base variables must be a valid JSON object.");
      return;
    }

    const mergedVars = { ...baseVarsParsed, ...runtimeVars };

    const headersRaw = rowsToObject(step.headersRows, mergedVars);
    const bodyRaw = rowsToObject(step.bodyRows, mergedVars);
    const assertRaw = rowsToAssert(step.assertRows, mergedVars);
    const saveRaw = rowsToSaveMap(step.saveRows);

    const resolvedPath = replaceVarsInString(step.path, mergedVars);
    const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
    const resolvedUrl = /^https?:\/\//i.test(resolvedPath)
      ? resolvedPath
      : `${normalizedBaseUrl.replace(/\/$/, "")}/${resolvedPath.replace(/^\//, "")}`;
    const requestUrl =
      useDevProxy && import.meta.env.DEV
        ? `/__api_proxy?url=${encodeURIComponent(resolvedUrl)}`
        : resolvedUrl;

    const resolvedHeaders = deepReplaceVars(headersRaw, mergedVars);
    const resolvedBody = deepReplaceVars(bodyRaw, mergedVars);
    const autoToken =
      mergedVars.authToken || mergedVars.token || mergedVars.accessToken || null;
    const hasAuthHeader = Object.keys(resolvedHeaders).some(
      (key) => key.toLowerCase() === "authorization"
    );
    if (autoAuth && autoToken && !hasAuthHeader) {
      resolvedHeaders.Authorization = `Bearer ${autoToken}`;
    }

    setRunningStepId(step.id);
    setError("");

    try {
      const started = performance.now();
      const responseRaw = await fetch(requestUrl, {
        method: step.method,
        headers: resolvedHeaders,
        body:
          Object.keys(resolvedBody).length > 0 && !["GET", "HEAD"].includes(step.method)
            ? JSON.stringify(resolvedBody)
            : undefined,
      });
      const durationMs = Math.round(performance.now() - started);
      const text = await responseRaw.text();
      const contentType = responseRaw.headers.get("content-type") || "";
      const body = contentType.includes("application/json") ? parseJson(text, text) : text;
      const headers = Object.fromEntries(responseRaw.headers.entries());
      const looksLikeViteHtml =
        typeof body === "string" &&
        body.includes("/@vite/client") &&
        body.includes("id=\"root\"");
      if (looksLikeViteHtml) {
        setError(
          "Request is hitting the Vite frontend server, not your API. Check Base URL/Path (use your API host+port, not the frontend dev host)."
        );
      }

      const responseScope = {
        status: responseRaw.status,
        ok: responseRaw.ok,
        headers,
        body,
      };
      const assertionResult = evaluateAssertions(assertRaw, responseScope);

      const saved = {};
      const nextRuntime = { ...runtimeVars };
      for (const [varName, sourcePath] of Object.entries(saveRaw)) {
        const value = getByPath(responseScope, sourcePath);
        if (value !== undefined) {
          nextRuntime[varName] = value;
          saved[varName] = value;
        }
      }
      const autoCaptured = collectAutoRuntime(responseScope);
      Object.entries(autoCaptured).forEach(([varName, value]) => {
        if (value === undefined || value === null || value === "") return;
        if (!Object.hasOwn(nextRuntime, varName) || String(nextRuntime[varName]).trim() === "") {
          nextRuntime[varName] = value;
        }
        if (!Object.hasOwn(saved, varName)) {
          saved[varName] = value;
        }
      });

      const pass = responseRaw.ok && assertionResult.passed && !looksLikeViteHtml;
      const resultPayload = {
        method: step.method,
        url: resolvedUrl,
        requestUrl,
        proxyEnabled: useDevProxy && import.meta.env.DEV,
        status: responseRaw.status,
        httpOk: responseRaw.ok,
        assertionPassed: assertionResult.passed,
        assertions: assertionResult.items,
        durationMs,
        responseHeaders: headers,
        responseBody: body,
        saved,
        ranAt: new Date().toISOString(),
      };

      const nextSteps = steps.map((item, idx) =>
        idx === index
          ? {
              ...item,
              status: pass ? "pass" : "fail",
              lastResult: resultPayload,
            }
          : item
      );

      persistSteps(nextSteps);
      setRuntimeVars(nextRuntime);

      const logEntry = {
        id: makeId(),
        stepName: step.name,
        status: pass ? "PASS" : "FAIL",
        code: responseRaw.status,
        durationMs,
        ranAt: resultPayload.ranAt,
      };
      const nextHistory = [logEntry, ...history].slice(0, 80);
      setHistory(nextHistory);
      safeSetItem(STORAGE_KEYS.history, JSON.stringify(nextHistory));
    } catch (runError) {
      const msg = runError?.message || "Request failed.";
      if (String(msg).toLowerCase().includes("failed to fetch")) {
        setError(
          "Failed to fetch. This is usually CORS, HTTPS, DNS, or network policy. Try enabling 'Use Dev Proxy' while running `npm run dev`."
        );
      } else {
        setError(msg);
      }
    } finally {
      setRunningStepId("");
    }
  };

  const nextStepIndex = steps.findIndex((step) => step.enabled && step.status !== "pass");
  const activeStepIndex =
    steps.findIndex((step) => step.id === activeStepId) >= 0
      ? steps.findIndex((step) => step.id === activeStepId)
      : 0;
  const activeStep = steps[activeStepIndex];
  const previewRequestUrl = (() => {
    if (!activeStep) return "";
    if (!baseVarsParsed || Array.isArray(baseVarsParsed)) return "";
    const mergedVars = { ...baseVarsParsed, ...runtimeVars };
    const resolvedPath = replaceVarsInString(activeStep.path, mergedVars);
    const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
    return /^https?:\/\//i.test(resolvedPath)
      ? resolvedPath
      : `${normalizedBaseUrl.replace(/\/$/, "")}/${resolvedPath.replace(/^\//, "")}`;
  })();

  useEffect(() => {
    if (!steps.length) return;
    if (!activeStepId || !steps.some((step) => step.id === activeStepId)) {
      setActiveStepId(steps[0].id);
    }
  }, [steps, activeStepId]);

  useEffect(() => {
    const validIds = new Set(steps.map((step) => step.id));
    setSelectedStepIds((prev) => prev.filter((id) => validIds.has(id)));
    setDraggedStepIds((prev) => prev.filter((id) => validIds.has(id)));
    setSelectionAnchorId((prev) => (prev && validIds.has(prev) ? prev : ""));
  }, [steps]);

  useEffect(() => {
    if (draggedStepIds.length === 0) return;
    const onDragOverWindow = (event) => {
      dragPointerYRef.current = event.clientY || 0;
    };

    window.addEventListener("dragover", onDragOverWindow);
    const timer = window.setInterval(() => {
      const y = dragPointerYRef.current;
      if (!y) return;
      const edgeZone = 120;
      const speed = 18;
      const viewportHeight = window.innerHeight || 0;
      if (y < edgeZone) {
        window.scrollBy({ top: -speed, behavior: "auto" });
        return;
      }
      if (y > viewportHeight - edgeZone) {
        window.scrollBy({ top: speed, behavior: "auto" });
      }
    }, 16);

    return () => {
      window.removeEventListener("dragover", onDragOverWindow);
      window.clearInterval(timer);
      dragPointerYRef.current = 0;
    };
  }, [draggedStepIds]);

  const runFlow = async () => {
    const hasActiveStep = steps.some((step) => step.enabled);
    if (!hasActiveStep) {
      setError("No active step. Enable at least one step.");
      return;
    }
    if (nextStepIndex === -1) {
      setError("All active steps are already passing.");
      return;
    }
    await runStep(nextStepIndex);
  };

  const addBaseVariable = () => {
    if (!baseVarsParsed || Array.isArray(baseVarsParsed)) {
      setError("Base variables must be a valid JSON object.");
      return;
    }
    const next = { ...baseVarsParsed };
    let key = "newVar";
    let index = 1;
    while (Object.hasOwn(next, key)) {
      key = `newVar${index}`;
      index += 1;
    }
    next[key] = "";
    const serialized = JSON.stringify(next, null, 2);
    setBaseVarsText(serialized);
    safeSetItem(STORAGE_KEYS.baseVars, serialized);
  };

  const createProject = () => {
    const proposed = window.prompt("Project name", `Project ${projectIndex.length + 1}`);
    if (!proposed) return;
    const name = proposed.trim();
    if (!name) return;
    const id = makeId();
    const nextIndex = [...projectIndex, { id, name, updatedAt: new Date().toISOString() }];
    const data = normalizeProjectData(makeDefaultProjectData());
    safeSetItem(getProjectDataKey(id), JSON.stringify(data));
    persistProjectIndex(nextIndex, id);
    setActiveProjectId(id);
  };

  const renameProject = () => {
    const current = projectIndex.find((project) => project.id === activeProjectId);
    if (!current) return;
    const proposed = window.prompt("Rename project", current.name);
    if (!proposed) return;
    const name = proposed.trim();
    if (!name) return;
    const nextIndex = projectIndex.map((project) =>
      project.id === activeProjectId ? { ...project, name, updatedAt: new Date().toISOString() } : project
    );
    persistProjectIndex(nextIndex, activeProjectId);
  };

  const deleteProject = () => {
    if (projectIndex.length <= 1) {
      setError("At least one project is required.");
      return;
    }
    const current = projectIndex.find((project) => project.id === activeProjectId);
    if (!current) return;
    const ok = window.confirm(`Delete project "${current.name}"?`);
    if (!ok) return;
    const nextIndex = projectIndex.filter((project) => project.id !== activeProjectId);
    safeRemoveItem(getProjectDataKey(activeProjectId));
    const nextActiveId = nextIndex[0].id;
    persistProjectIndex(nextIndex, nextActiveId);
    setActiveProjectId(nextActiveId);
  };

  const exportProject = () => {
    const current = projectIndex.find((project) => project.id === activeProjectId);
    if (!current) return;
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      project: {
        name: current.name,
        data: normalizeProjectData({
          baseUrl,
          baseVarsText,
          steps,
          history,
          runtimeVars,
          useDevProxy,
          autoAuth,
          environment,
          runtimeCollapsed,
          historyCollapsed,
          rightPanelCollapsed,
        }),
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${current.name.replace(/[^a-z0-9_-]+/gi, "_").toLowerCase() || "project"}.api-flow.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importProject = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const importedData = normalizeProjectData(parsed?.project?.data || parsed?.data || parsed);
      const importedName =
        parsed?.project?.name || parsed?.name || file.name.replace(/\.[^.]+$/, "") || "Imported Project";
      const id = makeId();
      const nextIndex = [
        ...projectIndex,
        { id, name: String(importedName), updatedAt: new Date().toISOString() },
      ];
      safeSetItem(getProjectDataKey(id), JSON.stringify(importedData));
      persistProjectIndex(nextIndex, id);
      setActiveProjectId(id);
      setError("");
    } catch {
      setError("Import failed. Invalid JSON spec file.");
    } finally {
      if (importFileRef.current) importFileRef.current.value = "";
    }
  };

  const importOpenApi = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseOpenApiDocument(text);
      const flow = openApiToFlow(parsed);

      const id = makeId();
      const nameBase = flow.projectName || file.name.replace(/\.[^.]+$/, "") || "OpenAPI Import";
      const stepsFromSpec = flow.steps.map((seed) => {
        const headersRows = Object.entries(seed.headers || {}).map(([key, value]) =>
          makeKvRow({ key, value: String(value) })
        );
        const bodyRows = Object.entries(seed.body || {}).map(([key, value]) => {
          let type = "string";
          if (typeof value === "number") type = "number";
          if (typeof value === "boolean") type = "boolean";
          if (value === null) type = "null";
          if (typeof value === "object" && value !== null) type = "json";
          return makeKvRow({ key, value: typeof value === "object" ? JSON.stringify(value) : String(value ?? ""), type });
        });

        return createStep({
          name: seed.name,
          method: seed.method,
          path: seed.path,
          headersRows,
          bodyRows,
          assertRows: [makeAssertRow({ path: "status", op: "eq", value: String(seed.assertStatus || "200"), valueType: "number" })],
          saveRows: [],
        });
      });

      const importedData = normalizeProjectData({
        ...makeDefaultProjectData(),
        baseUrl: flow.baseUrl,
        steps: stepsFromSpec,
        history: [],
        runtimeVars: parseJson(baseVarsText, {}) || {},
      });

      const nextIndex = [
        ...projectIndex,
        { id, name: String(nameBase), updatedAt: new Date().toISOString() },
      ];
      safeSetItem(getProjectDataKey(id), JSON.stringify(importedData));
      persistProjectIndex(nextIndex, id);
      setActiveProjectId(id);
      setError("");
    } catch (errorImport) {
      setError(errorImport?.message || "Failed to import OpenAPI spec.");
    } finally {
      if (openApiFileRef.current) openApiFileRef.current.value = "";
    }
  };

  const runProjectAction = (action) => {
    if (!action) return;
    if (action === "rename") renameProject();
    if (action === "delete") deleteProject();
    if (action === "export") exportProject();
    if (action === "import") importFileRef.current?.click();
    if (action === "import_openapi") openApiFileRef.current?.click();
  };

  return (
    <div className="app-shell">
      <header className="topbar panel">
        <div className="brand">
          <span className="brand-icon"><Icon name="terminal" /></span>
          <h1>API Flow Runner</h1>
        </div>
        <div className="top-actions">
          <button
            type="button"
            className="chip-btn theme-switch"
            onClick={() => setThemeMode((prev) => (prev === "dark" ? "light" : "dark"))}
            aria-label={themeMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={themeMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {themeMode === "dark" ? "Light Mode" : "Dark Mode"}
          </button>
          <select
            value={activeProjectId}
            onChange={(event) => {
              setActiveProjectId(event.target.value);
              safeSetItem(STORAGE_KEYS.activeProjectId, event.target.value);
            }}
            aria-label="Select project"
            className="project-select"
          >
            {projectIndex.map((project) => (
              <option key={project.id} value={project.id}>{project.name}</option>
            ))}
          </select>
          <button type="button" className="chip-btn" onClick={createProject}>New</button>
          <select
            defaultValue=""
            aria-label="Project actions"
            className="project-actions"
            onChange={(event) => {
              runProjectAction(event.target.value);
              event.target.value = "";
            }}
          >
            <option value="" disabled>Actions</option>
            <option value="rename">Rename Project</option>
            <option value="export">Export JSON</option>
            <option value="import">Import JSON</option>
            <option value="import_openapi">Import OpenAPI</option>
            <option value="delete">Delete Project</option>
          </select>
        </div>
        <input
          ref={importFileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: "none" }}
          onChange={importProject}
        />
        <input
          ref={openApiFileRef}
          type="file"
          accept="application/json,.json,.yaml,.yml"
          style={{ display: "none" }}
          onChange={importOpenApi}
        />
      </header>

      <div className={`layout ${rightPanelCollapsed ? "right-collapsed" : ""}`}>
        <main className="main-pane">
          <section className="panel command-panel">
            <div className="command-grid">
              <div className="field">
                <label>Base URL</label>
                <div className="input-with-icon">
                  <span className="input-icon"><Icon name="link" /></span>
                  <input
                    value={baseUrl}
                    onChange={(event) => {
                      setBaseUrl(event.target.value);
                      safeSetItem(STORAGE_KEYS.baseUrl, event.target.value);
                    }}
                    placeholder="https://api.example.com"
                  />
                </div>
              </div>
              <div className="field field-env">
                <label>Environment</label>
                <select
                  value={environment}
                  onChange={(event) => {
                    setEnvironment(event.target.value);
                    safeSetItem(STORAGE_KEYS.environment, event.target.value);
                  }}
                >
                  <option value="Production">Production</option>
                  <option value="Staging">Staging</option>
                  <option value="Development">Development</option>
                </select>
              </div>
              <button className="btn-add btn-top" type="button" onClick={addBaseVariable}>
                <span className="btn-icon"><Icon name="plus" /></span>Add Variable
              </button>
              <button className="btn-run btn-top" type="button" onClick={runFlow}>
                <span className="btn-icon"><Icon name="play" /></span>Run Flow
              </button>
            </div>

            <div className="field">
              <label>Base Variables (JSON)</label>
              <textarea
                rows={4}
                value={baseVarsText}
                onChange={(event) => {
                  setBaseVarsText(event.target.value);
                  safeSetItem(STORAGE_KEYS.baseVars, event.target.value);
                }}
              />
            </div>

            <div className="actions">
              <button className="btn-neutral" type="button" onClick={resetSession}><span className="btn-icon"><Icon name="refresh" /></span>Reset Session</button>
              <select
                value={selectedTemplateKey}
                onChange={(event) => setSelectedTemplateKey(event.target.value)}
                aria-label="Template endpoint"
              >
                {TEMPLATE_OPTIONS.map((item) => (
                  <option key={item.key} value={item.key}>{item.label}</option>
                ))}
              </select>
              <button
                className="chip-btn btn-template"
                type="button"
                onClick={() => addStepAfter(steps.length - 1, selectedTemplateKey)}
              >
                <span className="btn-icon"><Icon name="plus" /></span>Add Template Endpoint
              </button>
              <label className="proxy-toggle">
                <input
                  type="checkbox"
                  checked={useDevProxy}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setUseDevProxy(checked);
                    safeSetItem(STORAGE_KEYS.useDevProxy, checked ? "1" : "0");
                  }}
                />
                <span>Use Dev Proxy</span>
              </label>
              <label className="proxy-toggle">
                <input
                  type="checkbox"
                  checked={autoAuth}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setAutoAuth(checked);
                    safeSetItem(STORAGE_KEYS.autoAuth, checked ? "1" : "0");
                  }}
                />
                <span>Auto Bearer Auth</span>
              </label>
            </div>
            {previewRequestUrl ? <p className="meta">Active step target URL: {previewRequestUrl}</p> : null}
            {error ? <p className="error">{error}</p> : null}
          </section>

          <section className="step-workspace">
            <aside className="panel endpoint-nav">
              <div className="panel-header">
                <h2>Endpoints</h2>
                <span className="pill neutral">{steps.length}</span>
              </div>
              <div className="endpoint-nav-list">
                {steps.map((step, index) => {
                  const isActiveNav = step.id === activeStep?.id;
                  const isSelected = selectedStepIds.includes(step.id);
                  const isDragging = draggedStepIds.includes(step.id);
                  const stepStatus = !step.enabled
                    ? "neutral"
                    : step.status === "pass"
                      ? "ok"
                      : step.status === "fail"
                        ? "bad"
                        : "neutral";
                  return (
                    <button
                      key={step.id}
                      type="button"
                      className={`endpoint-nav-item ${isActiveNav ? "active" : ""} ${isSelected ? "selected" : ""} ${!step.enabled ? "inactive" : ""} ${isDragging ? "dragging" : ""}`}
                      draggable
                      onDragStart={() => {
                        const ids = isSelected ? selectedStepIds : [step.id];
                        setDraggedStepIds(ids);
                        if (!isSelected) {
                          setSelectedStepIds([step.id]);
                          setSelectionAnchorId(step.id);
                        }
                      }}
                      onDragEnd={() => setDraggedStepIds([])}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => {
                        reorderSteps(draggedStepIds, step.id);
                        setDraggedStepIds([]);
                      }}
                      onClick={(event) => {
                        if (event.shiftKey) {
                          const anchorId = selectionAnchorId || activeStepId || steps[0]?.id || step.id;
                          const anchorIndex = steps.findIndex((item) => item.id === anchorId);
                          const targetIndex = steps.findIndex((item) => item.id === step.id);
                          if (anchorIndex !== -1 && targetIndex !== -1) {
                            const [start, end] =
                              anchorIndex <= targetIndex
                                ? [anchorIndex, targetIndex]
                                : [targetIndex, anchorIndex];
                            const rangeIds = steps.slice(start, end + 1).map((item) => item.id);
                            setSelectedStepIds(rangeIds);
                          } else {
                            setSelectedStepIds([step.id]);
                          }
                          setActiveStepId(step.id);
                          return;
                        }
                        setSelectedStepIds([step.id]);
                        setSelectionAnchorId(step.id);
                        setActiveStepId(step.id);
                      }}
                    >
                      <span className={`step-index ${stepStatus}`}>{index + 1}</span>
                      <span className={`method-tag method-${step.method.toLowerCase()}`}>{step.method}</span>
                      <span className="endpoint-nav-path">{step.path}</span>
                      <span className={`pill ${stepStatus}`}>
                        {step.enabled
                          ? step.lastResult
                            ? `${step.lastResult.status}`
                            : step.status.toUpperCase()
                          : "OFF"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                className="add-step-tile"
                type="button"
                onClick={() => addStepAfter(steps.length - 1)}
              >
                <span className="btn-icon"><Icon name="plus" /></span>Add New Step
              </button>
            </aside>

            {activeStep ? (
              <section className="panel endpoint-editor">
                <div className="flow-step-head editor-head">
                  <div className="flow-step-main">
                    <span className={`method-tag method-${activeStep.method.toLowerCase()}`}>{activeStep.method}</span>
                    <strong>{activeStep.path}</strong>
                    <span className="meta">- {activeStep.name}</span>
                  </div>
                  <div className="flow-step-state">
                    <button
                      type="button"
                      className={`step-activity-toggle ${activeStep.enabled ? "on" : "off"}`}
                      onClick={() => updateStep(activeStep.id, "enabled", !activeStep.enabled)}
                      aria-label={activeStep.enabled ? "Set step inactive" : "Set step active"}
                      title={activeStep.enabled ? "Set step inactive" : "Set step active"}
                    >
                      {activeStep.enabled ? "ACTIVE" : "INACTIVE"}
                    </button>
                    <span className={`pill ${!activeStep.enabled ? "neutral" : activeStep.status === "pass" ? "ok" : activeStep.status === "fail" ? "bad" : "neutral"}`}>
                      {activeStep.enabled
                        ? activeStep.lastResult
                          ? `${activeStep.lastResult.status} ${activeStep.status === "pass" ? "OK" : ""}`.trim()
                          : activeStep.status.toUpperCase()
                        : "SKIPPED"}
                    </span>
                  </div>
                </div>

                <div className="actions compact">
                  <button className="ghost btn-neutral" type="button" onClick={() => duplicateStep(activeStepIndex)}><span className="btn-icon"><Icon name="copy" /></span>Duplicate</button>
                  <button className="ghost btn-add" type="button" onClick={() => addStepAfter(activeStepIndex)}><span className="btn-icon"><Icon name="plus" /></span>Add After</button>
                  <button className="btn-danger" type="button" onClick={() => removeStep(activeStep.id)} disabled={steps.length === 1}><span className="btn-icon"><Icon name="trash" /></span>Remove</button>
                  <button className="btn-run" type="button" onClick={() => runStep(activeStepIndex)} disabled={runningStepId === activeStep.id || !activeStep.enabled}><span className="btn-icon"><Icon name="play" /></span>{runningStepId === activeStep.id ? "Running..." : "Run Step"}</button>
                </div>
                <p className="hint">Tip: use the chevron icon in each section to collapse or expand. This applies to all endpoints.</p>

                <div className="request-row">
                  <select value={activeStep.method} onChange={(event) => updateStep(activeStep.id, "method", event.target.value)}>
                    {methods.map((method) => (
                      <option key={method} value={method}>{method}</option>
                    ))}
                  </select>
                  <input value={activeStep.path} onChange={(event) => updateStep(activeStep.id, "path", event.target.value)} placeholder="/auth/me" />
                </div>

                <div className="field">
                  <label>Step Name</label>
                  <input value={activeStep.name} onChange={(event) => updateStep(activeStep.id, "name", event.target.value)} />
                </div>

                <div className="dual-grid">
                  <div className="builder-section">
                    <div className="builder-header">
                      <h3>Headers Builder</h3>
                      <div className="builder-head-actions">
                        {!isSectionCollapsed("headersBuilder") ? (
                          <button className="chip-btn btn-add" type="button" onClick={() => addRow(activeStep.id, "headersRows")}><span className="btn-icon"><Icon name="plus" /></span>Header</button>
                        ) : null}
                        <button
                          type="button"
                          className="icon-btn runtime-toggle"
                          onClick={() => toggleEditorSection("headersBuilder")}
                          aria-label={isSectionCollapsed("headersBuilder") ? "Expand headers builder" : "Collapse headers builder"}
                          title={isSectionCollapsed("headersBuilder") ? "Expand headers builder" : "Collapse headers builder"}
                        >
                          <Icon name={isSectionCollapsed("headersBuilder") ? "chevronRight" : "chevronDown"} />
                        </button>
                      </div>
                    </div>
                    {!isSectionCollapsed("headersBuilder") ? (
                    <div className="row-stack">
                      {activeStep.headersRows.map((row) => (
                        <div key={row.id} className="row-item row-headers">
                          <select
                            value={STANDARD_HEADERS.includes(row.key) ? row.key : "__custom__"}
                            onChange={(event) => {
                              const value = event.target.value;
                              if (value === "__custom__") {
                                if (STANDARD_HEADERS.includes(row.key)) {
                                  updateRow(activeStep.id, "headersRows", row.id, "key", "");
                                }
                              } else {
                                updateRow(activeStep.id, "headersRows", row.id, "key", value);
                              }
                            }}
                          >
                            {STANDARD_HEADERS.map((header) => (
                              <option key={header} value={header}>{header}</option>
                            ))}
                            <option value="__custom__">Custom Header...</option>
                          </select>
                          {STANDARD_HEADERS.includes(row.key) ? null : (
                            <input
                              placeholder="Custom Header Key"
                              value={row.key}
                              onChange={(event) => updateRow(activeStep.id, "headersRows", row.id, "key", event.target.value)}
                            />
                          )}
                          <input placeholder="Header Value" value={row.value} onChange={(event) => updateRow(activeStep.id, "headersRows", row.id, "value", event.target.value)} />
                          <button className="btn-danger" type="button" onClick={() => removeRow(activeStep.id, "headersRows", row.id)}><Icon name="clear" /></button>
                        </div>
                      ))}
                    </div>
                    ) : <p className="hint">Headers Builder collapsed.</p>}
                  </div>

                  <div className="builder-section">
                    <div className="builder-header">
                      <h3>Assertion Builder</h3>
                      <div className="builder-head-actions">
                        {!isSectionCollapsed("assertionBuilder") ? (
                          <button className="chip-btn btn-add" type="button" onClick={() => addRow(activeStep.id, "assertRows")}><span className="btn-icon"><Icon name="plus" /></span>Assertion</button>
                        ) : null}
                        <button
                          type="button"
                          className="icon-btn runtime-toggle"
                          onClick={() => toggleEditorSection("assertionBuilder")}
                          aria-label={isSectionCollapsed("assertionBuilder") ? "Expand assertion builder" : "Collapse assertion builder"}
                          title={isSectionCollapsed("assertionBuilder") ? "Expand assertion builder" : "Collapse assertion builder"}
                        >
                          <Icon name={isSectionCollapsed("assertionBuilder") ? "chevronRight" : "chevronDown"} />
                        </button>
                      </div>
                    </div>
                    {!isSectionCollapsed("assertionBuilder") ? (
                    <div className="row-stack">
                      {activeStep.assertRows.map((row) => (
                        <div key={row.id} className="row-item row-assert">
                          <input placeholder="Path (status/body.user.id)" value={row.path} onChange={(event) => updateRow(activeStep.id, "assertRows", row.id, "path", event.target.value)} />
                          <select value={row.op} onChange={(event) => updateRow(activeStep.id, "assertRows", row.id, "op", event.target.value)}>
                            <option value="eq">eq</option>
                            <option value="neq">neq</option>
                            <option value="exists">exists</option>
                            <option value="not_exists">not_exists</option>
                            <option value="contains">contains</option>
                            <option value="gt">gt</option>
                            <option value="gte">gte</option>
                            <option value="lt">lt</option>
                            <option value="lte">lte</option>
                            <option value="match">match</option>
                          </select>
                          <input placeholder="Expected" value={row.value} onChange={(event) => updateRow(activeStep.id, "assertRows", row.id, "value", event.target.value)} />
                          <select value={row.valueType} onChange={(event) => updateRow(activeStep.id, "assertRows", row.id, "valueType", event.target.value)}>
                            {valueTypes.map((type) => (
                              <option key={type} value={type}>{type}</option>
                            ))}
                          </select>
                          <button className="btn-danger" type="button" onClick={() => removeRow(activeStep.id, "assertRows", row.id)}><Icon name="clear" /></button>
                        </div>
                      ))}
                    </div>
                    ) : <p className="hint">Assertion Builder collapsed.</p>}
                  </div>
                </div>

                <div className="dual-grid">
                  <div className="builder-section">
                    <div className="builder-header">
                      <h3>Body Builder</h3>
                      <div className="builder-head-actions">
                        {!isSectionCollapsed("bodyBuilder") ? (
                          <button className="chip-btn btn-add" type="button" onClick={() => addRow(activeStep.id, "bodyRows")}><span className="btn-icon"><Icon name="plus" /></span>Field</button>
                        ) : null}
                        <button
                          type="button"
                          className="icon-btn runtime-toggle"
                          onClick={() => toggleEditorSection("bodyBuilder")}
                          aria-label={isSectionCollapsed("bodyBuilder") ? "Expand body builder" : "Collapse body builder"}
                          title={isSectionCollapsed("bodyBuilder") ? "Expand body builder" : "Collapse body builder"}
                        >
                          <Icon name={isSectionCollapsed("bodyBuilder") ? "chevronRight" : "chevronDown"} />
                        </button>
                      </div>
                    </div>
                    {!isSectionCollapsed("bodyBuilder") ? (
                    <div className="row-stack">
                      {activeStep.bodyRows.map((row) => (
                        <div key={row.id} className="row-item row-body">
                          <input placeholder="Field" value={row.key} onChange={(event) => updateRow(activeStep.id, "bodyRows", row.id, "key", event.target.value)} />
                          <input placeholder="Value" value={row.value} onChange={(event) => updateRow(activeStep.id, "bodyRows", row.id, "value", event.target.value)} />
                          <select value={row.type} onChange={(event) => updateRow(activeStep.id, "bodyRows", row.id, "type", event.target.value)}>
                            {valueTypes.map((type) => (
                              <option key={type} value={type}>{type}</option>
                            ))}
                          </select>
                          <button className="btn-danger" type="button" onClick={() => removeRow(activeStep.id, "bodyRows", row.id)}><Icon name="clear" /></button>
                        </div>
                      ))}
                    </div>
                    ) : <p className="hint">Body Builder collapsed.</p>}
                  </div>

                  <div className="builder-section">
                    <div className="builder-header">
                      <h3>Save Variables Builder</h3>
                      <div className="builder-head-actions">
                        {!isSectionCollapsed("saveBuilder") ? (
                          <button className="chip-btn btn-add" type="button" onClick={() => addRow(activeStep.id, "saveRows")}><span className="btn-icon"><Icon name="plus" /></span>Save Map</button>
                        ) : null}
                        <button
                          type="button"
                          className="icon-btn runtime-toggle"
                          onClick={() => toggleEditorSection("saveBuilder")}
                          aria-label={isSectionCollapsed("saveBuilder") ? "Expand save variables builder" : "Collapse save variables builder"}
                          title={isSectionCollapsed("saveBuilder") ? "Expand save variables builder" : "Collapse save variables builder"}
                        >
                          <Icon name={isSectionCollapsed("saveBuilder") ? "chevronRight" : "chevronDown"} />
                        </button>
                      </div>
                    </div>
                    {!isSectionCollapsed("saveBuilder") ? (
                    <div className="row-stack">
                      {activeStep.saveRows.map((row) => (
                        <div key={row.id} className="row-item row-save">
                          <input placeholder="Var Name (token)" value={row.varName} onChange={(event) => updateRow(activeStep.id, "saveRows", row.id, "varName", event.target.value)} />
                          <input placeholder="Source Path (body.token)" value={row.sourcePath} onChange={(event) => updateRow(activeStep.id, "saveRows", row.id, "sourcePath", event.target.value)} />
                          <button className="btn-danger" type="button" onClick={() => removeRow(activeStep.id, "saveRows", row.id)}><Icon name="clear" /></button>
                        </div>
                      ))}
                    </div>
                    ) : <p className="hint">Save Variables Builder collapsed.</p>}
                  </div>
                </div>

                {activeStep.lastResult ? (
                  <>
                    <p className="meta">{activeStep.lastResult.method} {activeStep.lastResult.url} · {activeStep.lastResult.durationMs} ms</p>
                    <p className="meta">
                      Transport: {activeStep.lastResult.proxyEnabled ? "Dev Proxy" : "Direct"} · Request URL: {activeStep.lastResult.requestUrl}
                    </p>
                    <p className="meta">HTTP: {activeStep.lastResult.httpOk ? "OK" : "FAIL"} · Assertions: {activeStep.lastResult.assertionPassed ? "PASS" : "FAIL"}</p>
                    <div className="builder-section response-picker">
                      <div className="panel-header response-section-head">
                        <h3>Response Field Picker</h3>
                        <button
                          type="button"
                          className="icon-btn runtime-toggle"
                          onClick={() => toggleEditorSection("responsePicker")}
                          aria-label={isSectionCollapsed("responsePicker") ? "Expand response field picker" : "Collapse response field picker"}
                          title={isSectionCollapsed("responsePicker") ? "Expand response field picker" : "Collapse response field picker"}
                        >
                          <Icon name={isSectionCollapsed("responsePicker") ? "chevronRight" : "chevronDown"} />
                        </button>
                      </div>
                      {!isSectionCollapsed("responsePicker") ? (
                        <>
                          <p className="hint">Click a field to auto-add it to Save Variables.</p>
                          <div className="picker-grid">
                            {[{ path: "status", preview: String(activeStep.lastResult.status) }]
                              .concat(collectPickablePaths(activeStep.lastResult.responseBody, "body"))
                              .concat(collectPickablePaths(activeStep.lastResult.responseHeaders, "headers"))
                              .slice(0, 70)
                              .map((item) => (
                                <button
                                  key={item.path}
                                  type="button"
                                  className="picker-btn btn-neutral"
                                  onClick={() => addSaveFromPath(activeStep.id, item.path)}
                                  title={`Save from ${item.path}`}
                                >
                                  <span>{item.path}</span>
                                  <small>{item.preview}</small>
                                </button>
                              ))}
                          </div>
                        </>
                      ) : null}
                    </div>
                    <div className="response-section">
                      <div className="panel-header response-section-head">
                        <h3>Assertions</h3>
                        <button
                          type="button"
                          className="icon-btn runtime-toggle"
                          onClick={() => toggleEditorSection("responseAssertions")}
                          aria-label={isSectionCollapsed("responseAssertions") ? "Expand assertions" : "Collapse assertions"}
                          title={isSectionCollapsed("responseAssertions") ? "Expand assertions" : "Collapse assertions"}
                        >
                          <Icon name={isSectionCollapsed("responseAssertions") ? "chevronRight" : "chevronDown"} />
                        </button>
                      </div>
                      {!isSectionCollapsed("responseAssertions") ? (
                        <>
                          <div className="actions compact">
                            <button className="btn-neutral" type="button" onClick={() => copyToClipboard(activeStep.lastResult.assertions, "assertions")}>
                              <span className="btn-icon"><Icon name="copy" /></span>Copy Assertions
                            </button>
                          </div>
                          <pre>{pretty(activeStep.lastResult.assertions)}</pre>
                        </>
                      ) : null}
                    </div>
                    <div className="response-section">
                      <div className="panel-header response-section-head">
                        <h3>Saved Variables</h3>
                        <button
                          type="button"
                          className="icon-btn runtime-toggle"
                          onClick={() => toggleEditorSection("responseSaved")}
                          aria-label={isSectionCollapsed("responseSaved") ? "Expand saved variables" : "Collapse saved variables"}
                          title={isSectionCollapsed("responseSaved") ? "Expand saved variables" : "Collapse saved variables"}
                        >
                          <Icon name={isSectionCollapsed("responseSaved") ? "chevronRight" : "chevronDown"} />
                        </button>
                      </div>
                      {!isSectionCollapsed("responseSaved") ? (
                        <>
                          <div className="actions compact">
                            <button className="btn-neutral" type="button" onClick={() => copyToClipboard(activeStep.lastResult.saved, "saved variables")}>
                              <span className="btn-icon"><Icon name="copy" /></span>Copy Saved Variables
                            </button>
                          </div>
                          <pre>{pretty(activeStep.lastResult.saved)}</pre>
                        </>
                      ) : null}
                    </div>
                    <div className="response-section">
                      <div className="panel-header response-section-head">
                        <h3>Response Headers</h3>
                        <button
                          type="button"
                          className="icon-btn runtime-toggle"
                          onClick={() => toggleEditorSection("responseHeaders")}
                          aria-label={isSectionCollapsed("responseHeaders") ? "Expand response headers" : "Collapse response headers"}
                          title={isSectionCollapsed("responseHeaders") ? "Expand response headers" : "Collapse response headers"}
                        >
                          <Icon name={isSectionCollapsed("responseHeaders") ? "chevronRight" : "chevronDown"} />
                        </button>
                      </div>
                      {!isSectionCollapsed("responseHeaders") ? (
                        <>
                          <div className="actions compact">
                            <button className="btn-neutral" type="button" onClick={() => copyToClipboard(activeStep.lastResult.responseHeaders, "response headers")}>
                              <span className="btn-icon"><Icon name="copy" /></span>Copy Response Headers
                            </button>
                          </div>
                          <pre>{pretty(activeStep.lastResult.responseHeaders)}</pre>
                        </>
                      ) : null}
                    </div>
                    <div className="response-section">
                      <div className="panel-header response-section-head">
                        <h3>Response Body</h3>
                        <button
                          type="button"
                          className="icon-btn runtime-toggle"
                          onClick={() => toggleEditorSection("responseBody")}
                          aria-label={isSectionCollapsed("responseBody") ? "Expand response body" : "Collapse response body"}
                          title={isSectionCollapsed("responseBody") ? "Expand response body" : "Collapse response body"}
                        >
                          <Icon name={isSectionCollapsed("responseBody") ? "chevronRight" : "chevronDown"} />
                        </button>
                      </div>
                      {!isSectionCollapsed("responseBody") ? (
                        <>
                          <div className="actions compact">
                            <button className="btn-neutral" type="button" onClick={() => copyToClipboard(activeStep.lastResult.responseBody, "response body")}>
                              <span className="btn-icon"><Icon name="copy" /></span>Copy Response Body
                            </button>
                          </div>
                          <pre>{pretty(activeStep.lastResult.responseBody)}</pre>
                        </>
                      ) : null}
                    </div>
                  </>
                ) : null}
              </section>
            ) : null}
          </section>
        </main>

        <aside className={`panel right-sidebar ${rightPanelCollapsed ? "collapsed" : ""}`}>
          <div className="panel-header right-sidebar-head">
            {!rightPanelCollapsed ? <h2>Context & History</h2> : null}
            <button
              type="button"
              className="icon-btn runtime-toggle"
              onClick={() => {
                const next = !rightPanelCollapsed;
                setRightPanelCollapsed(next);
                safeSetItem(STORAGE_KEYS.rightPanelCollapsed, next ? "1" : "0");
              }}
              aria-label={rightPanelCollapsed ? "Expand context and history panel" : "Collapse context and history panel"}
              title={rightPanelCollapsed ? "Expand context and history panel" : "Collapse context and history panel"}
            >
              <Icon name={rightPanelCollapsed ? "chevronLeft" : "chevronRight"} />
            </button>
          </div>

          {!rightPanelCollapsed ? (
            <>
          <section className={`runtime-block ${runtimeCollapsed ? "collapsed" : ""}`}>
            <div className="panel-header">
              <h2>Runtime Context</h2>
              <div className="runtime-head-actions">
                <span className="pill neutral">{Object.keys(runtimeVars || {}).length} vars</span>
                <button
                  type="button"
                  className="icon-btn runtime-toggle"
                  onClick={() => {
                    const next = !runtimeCollapsed;
                    setRuntimeCollapsed(next);
                    safeSetItem(STORAGE_KEYS.runtimeCollapsed, next ? "1" : "0");
                  }}
                  aria-label={runtimeCollapsed ? "Expand runtime context" : "Collapse runtime context"}
                  title={runtimeCollapsed ? "Expand runtime context" : "Collapse runtime context"}
                >
                  <Icon name={runtimeCollapsed ? "chevronRight" : "chevronDown"} />
                </button>
              </div>
            </div>

            {!runtimeCollapsed ? (
              <>
                <div className="runtime-group">
                  <h3>Global Variables</h3>
                  <div className="chip-row">
                    {globalVarKeys.length === 0 ? <span className="hint">No global variables.</span> : null}
                    {globalVarKeys.map((key) => (
                      <span key={key} className="chip">{key}</span>
                    ))}
                  </div>
                </div>
                <div className="runtime-group">
                  <h3>Flow Variables</h3>
                  <div className="chip-row">
                    {localVarKeys.length === 0 ? <span className="hint">No flow variables yet.</span> : null}
                    {localVarKeys.map((key) => (
                      <span key={key} className="chip">{key}</span>
                    ))}
                  </div>
                </div>
                <pre>{pretty(runtimeVars)}</pre>
              </>
            ) : (
              <div className="runtime-collapsed-hint">
                <p className="hint">Runtime context is collapsed.</p>
              </div>
            )}
          </section>

          <section className={`history-block ${historyCollapsed ? "collapsed" : ""}`}>
            <div className="panel-header">
              <h2>Execution History</h2>
              <button
                type="button"
                className="icon-btn runtime-toggle"
                onClick={() => {
                  const next = !historyCollapsed;
                  setHistoryCollapsed(next);
                  safeSetItem(STORAGE_KEYS.historyCollapsed, next ? "1" : "0");
                }}
                aria-label={historyCollapsed ? "Expand history" : "Collapse history"}
                title={historyCollapsed ? "Expand history" : "Collapse history"}
              >
                <Icon name={historyCollapsed ? "chevronRight" : "chevronDown"} />
              </button>
            </div>
            {!historyCollapsed ? (
              <div className="list">
                {history.length === 0 ? <p className="hint">No execution history yet.</p> : null}
                {history.map((item) => (
                  <div className="list-item" key={item.id}>
                    <div className="panel-header">
                      <strong>{item.stepName}</strong>
                      <span className={`pill ${item.status === "PASS" ? "ok" : "bad"}`}>{item.status}</span>
                    </div>
                    <p className="meta">{item.code} · {item.durationMs} ms</p>
                    <p className="meta">{new Date(item.ranAt).toLocaleString()}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="runtime-collapsed-hint">
                <p className="hint">Execution history is collapsed.</p>
              </div>
            )}
          </section>

          <button className="btn-neutral clear-history" type="button" onClick={clearHistory}>
            <span className="btn-icon"><Icon name="clear" /></span>Clear History
          </button>
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
