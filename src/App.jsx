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
  runtimeCollapsed: "api_flow_runtime_collapsed",
  historyCollapsed: "api_flow_history_collapsed",
  rightPanelCollapsed: "api_flow_right_panel_collapsed",
  projects: "api_flow_projects",
  activeProjectId: "api_flow_active_project_id",
};
const PROJECT_DATA_PREFIX = "api_flow_project_data_";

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
};

const defaultSteps = [templates.login];

const readStorage = (key, fallback) => localStorage.getItem(key) ?? fallback;

const readJsonStorage = (key, fallback) => {
  try {
    const value = localStorage.getItem(key);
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
});

const normalizeProjectData = (raw) => {
  const fallback = makeDefaultProjectData();
  const source = raw && typeof raw === "object" ? raw : {};
  const baseVarsText = typeof source.baseVarsText === "string" ? source.baseVarsText : fallback.baseVarsText;
  const parsed = parseJson(baseVarsText, {});
  const parsedObj = parsed && !Array.isArray(parsed) ? parsed : {};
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
  const [baseVarsText, setBaseVarsText] = useState(initialProjectData.baseVarsText);
  const [steps, setSteps] = useState(initialProjectData.steps);
  const [runtimeVars, setRuntimeVars] = useState(initialProjectData.runtimeVars);
  const [history, setHistory] = useState(initialProjectData.history);
  const [error, setError] = useState("");
  const [runningStepId, setRunningStepId] = useState("");
  const [draggedStepId, setDraggedStepId] = useState("");
  const [activeStepId, setActiveStepId] = useState("");
  const [useDevProxy, setUseDevProxy] = useState(initialProjectData.useDevProxy);
  const [autoAuth, setAutoAuth] = useState(initialProjectData.autoAuth);
  const [environment, setEnvironment] = useState(initialProjectData.environment);
  const [runtimeCollapsed, setRuntimeCollapsed] = useState(initialProjectData.runtimeCollapsed);
  const [historyCollapsed, setHistoryCollapsed] = useState(initialProjectData.historyCollapsed);
  const [rightPanelCollapsed, setRightPanelCollapsed] = useState(initialProjectData.rightPanelCollapsed);
  const importFileRef = useRef(null);
  const openApiFileRef = useRef(null);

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
    localStorage.setItem(STORAGE_KEYS.projects, JSON.stringify(nextIndex));
    localStorage.setItem(STORAGE_KEYS.activeProjectId, nextActiveId);
  };

  const writeProjectData = (projectId, data, projectName = "Project") => {
    localStorage.setItem(getProjectDataKey(projectId), JSON.stringify(normalizeProjectData(data)));
    setProjectIndex((prev) => {
      const nextIndex = prev.map((project) =>
        project.id === projectId
          ? { ...project, name: project.name || projectName, updatedAt: new Date().toISOString() }
          : project
      );
      localStorage.setItem(STORAGE_KEYS.projects, JSON.stringify(nextIndex));
      return nextIndex;
    });
    localStorage.setItem(STORAGE_KEYS.activeProjectId, projectId);
  };

  const loadProject = (projectId) => {
    const stored = readJsonStorage(getProjectDataKey(projectId), null);
    const data = normalizeProjectData(stored);
    setBaseUrl(data.baseUrl);
    setBaseVarsText(data.baseVarsText);
    setSteps(data.steps);
    setHistory(data.history);
    setRuntimeVars(data.runtimeVars);
    setUseDevProxy(data.useDevProxy);
    setAutoAuth(data.autoAuth);
    setEnvironment(data.environment);
    setRuntimeCollapsed(data.runtimeCollapsed);
    setHistoryCollapsed(data.historyCollapsed);
    setRightPanelCollapsed(data.rightPanelCollapsed);
    setError("");
    setRunningStepId("");
    setDraggedStepId("");
    setActiveStepId(data.steps[0]?.id || "");
  };

  useEffect(() => {
    if (!projectIndex.some((project) => project.id === activeProjectId)) {
      const fallbackId = projectIndex[0]?.id || initialProjectId;
      setActiveProjectId(fallbackId);
      localStorage.setItem(STORAGE_KEYS.activeProjectId, fallbackId);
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
    });
  }, []);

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
      },
      activeMeta?.name || "Project"
    );
    // Keep legacy keys in sync for backward compatibility.
    localStorage.setItem(STORAGE_KEYS.baseUrl, baseUrl);
    localStorage.setItem(STORAGE_KEYS.baseVars, baseVarsText);
    localStorage.setItem(STORAGE_KEYS.steps, JSON.stringify(steps));
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    localStorage.setItem(STORAGE_KEYS.useDevProxy, useDevProxy ? "1" : "0");
    localStorage.setItem(STORAGE_KEYS.autoAuth, autoAuth ? "1" : "0");
    localStorage.setItem(STORAGE_KEYS.environment, environment);
    localStorage.setItem(STORAGE_KEYS.runtimeCollapsed, runtimeCollapsed ? "1" : "0");
    localStorage.setItem(STORAGE_KEYS.historyCollapsed, historyCollapsed ? "1" : "0");
    localStorage.setItem(STORAGE_KEYS.rightPanelCollapsed, rightPanelCollapsed ? "1" : "0");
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
  ]);

  const persistSteps = (next) => {
    setSteps(next);
    localStorage.setItem(STORAGE_KEYS.steps, JSON.stringify(next));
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
    const seed = template ? templates[template] : createStep({ name: `Step ${steps.length + 1}` });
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
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify([]));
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
    if (!fromId || !toId || fromId === toId) return;
    const fromIndex = steps.findIndex((step) => step.id === fromId);
    const toIndex = steps.findIndex((step) => step.id === toId);
    if (fromIndex === -1 || toIndex === -1) return;

    const next = [...steps];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    persistSteps(resetFlowState(next));
    setRuntimeVars(baseVarsParsed && !Array.isArray(baseVarsParsed) ? baseVarsParsed : {});
    setError("");
  };

  const runStep = async (index) => {
    const step = steps[index];

    if (index > 0 && steps[index - 1].status !== "pass") {
      setError("Run the previous step first until it passes.");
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
    const resolvedUrl = /^https?:\/\//i.test(resolvedPath)
      ? resolvedPath
      : `${baseUrl.replace(/\/$/, "")}/${resolvedPath.replace(/^\//, "")}`;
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
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(nextHistory));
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

  const canAddNext = steps[steps.length - 1]?.status === "pass";
  const nextStepIndex = steps.findIndex((step) => step.status !== "pass");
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
    return /^https?:\/\//i.test(resolvedPath)
      ? resolvedPath
      : `${baseUrl.replace(/\/$/, "")}/${resolvedPath.replace(/^\//, "")}`;
  })();

  useEffect(() => {
    if (!steps.length) return;
    if (!activeStepId || !steps.some((step) => step.id === activeStepId)) {
      setActiveStepId(steps[0].id);
    }
  }, [steps, activeStepId]);

  const runFlow = async () => {
    if (nextStepIndex === -1) {
      setError("All steps are already passing.");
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
    localStorage.setItem(STORAGE_KEYS.baseVars, serialized);
  };

  const createProject = () => {
    const proposed = window.prompt("Project name", `Project ${projectIndex.length + 1}`);
    if (!proposed) return;
    const name = proposed.trim();
    if (!name) return;
    const id = makeId();
    const nextIndex = [...projectIndex, { id, name, updatedAt: new Date().toISOString() }];
    const data = makeDefaultProjectData();
    localStorage.setItem(getProjectDataKey(id), JSON.stringify(data));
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
    localStorage.removeItem(getProjectDataKey(activeProjectId));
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
      localStorage.setItem(getProjectDataKey(id), JSON.stringify(importedData));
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
      localStorage.setItem(getProjectDataKey(id), JSON.stringify(importedData));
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
          <select
            value={activeProjectId}
            onChange={(event) => {
              setActiveProjectId(event.target.value);
              localStorage.setItem(STORAGE_KEYS.activeProjectId, event.target.value);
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
                      localStorage.setItem(STORAGE_KEYS.baseUrl, event.target.value);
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
                    localStorage.setItem(STORAGE_KEYS.environment, event.target.value);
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
                  localStorage.setItem(STORAGE_KEYS.baseVars, event.target.value);
                }}
              />
            </div>

            <div className="actions">
              <button className="btn-neutral" type="button" onClick={resetSession}><span className="btn-icon"><Icon name="refresh" /></span>Reset Session</button>
              <button className="chip-btn btn-template" type="button" onClick={() => addStepAfter(steps.length - 1, "login")}><span className="btn-icon"><Icon name="plus" /></span>Login Template</button>
              <button className="chip-btn btn-template" type="button" onClick={() => addStepAfter(steps.length - 1, "profile")}><span className="btn-icon"><Icon name="plus" /></span>Profile Template</button>
              <label className="proxy-toggle">
                <input
                  type="checkbox"
                  checked={useDevProxy}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setUseDevProxy(checked);
                    localStorage.setItem(STORAGE_KEYS.useDevProxy, checked ? "1" : "0");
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
                    localStorage.setItem(STORAGE_KEYS.autoAuth, checked ? "1" : "0");
                  }}
                />
                <span>Auto Bearer Auth</span>
              </label>
            </div>
            {previewRequestUrl ? <p className="meta">Active step target URL: {previewRequestUrl}</p> : null}
            {error ? <p className="error">{error}</p> : null}
          </section>

          <section className="step-flow">
            {steps.map((step, index) => {
              const isActive = step.id === activeStep?.id;
              const isRunning = runningStepId === step.id;
              const stepStatus = step.status === "pass" ? "ok" : step.status === "fail" ? "bad" : "neutral";
              return (
                <section
                  key={step.id}
                  className={`panel step-card ${isActive ? "active" : ""} ${draggedStepId === step.id ? "dragging" : ""}`}
                  draggable
                  onDragStart={() => setDraggedStepId(step.id)}
                  onDragEnd={() => setDraggedStepId("")}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    reorderSteps(draggedStepId, step.id);
                    setDraggedStepId("");
                  }}
                >
                  <div
                    className="flow-step-head"
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (!isActive) {
                        setActiveStepId(step.id);
                        if (step.collapsed) toggleCollapse(step.id);
                        return;
                      }
                      toggleCollapse(step.id);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        if (!isActive) {
                          setActiveStepId(step.id);
                          if (step.collapsed) toggleCollapse(step.id);
                          return;
                        }
                        toggleCollapse(step.id);
                      }
                    }}
                  >
                    <div className="flow-step-main">
                      <span className={`step-index ${stepStatus}`}>{index + 1}</span>
                      <span className={`method-tag method-${step.method.toLowerCase()}`}>{step.method}</span>
                      <strong>{step.path}</strong>
                      <span className="meta">- {step.name}</span>
                    </div>
                    <div className="flow-step-state">
                      <span className={`pill ${stepStatus}`}>
                        {step.lastResult ? `${step.lastResult.status} ${step.status === "pass" ? "OK" : ""}`.trim() : step.status.toUpperCase()}
                      </span>
                      <span className="meta">{step.lastResult?.durationMs ? `${step.lastResult.durationMs}ms` : ""}</span>
                      <span className="step-chevron" aria-hidden="true">
                        <Icon name={step.collapsed ? "chevronRight" : "chevronDown"} />
                      </span>
                    </div>
                  </div>

                  {isActive && !step.collapsed ? (
                    <>
                      <div className="actions compact">
                        <button className="ghost btn-neutral" type="button" onClick={() => duplicateStep(index)}><span className="btn-icon"><Icon name="copy" /></span>Duplicate</button>
                        <button className="ghost btn-add" type="button" onClick={() => addStepAfter(index)} disabled={step.status !== "pass"}><span className="btn-icon"><Icon name="plus" /></span>Add After</button>
                        <button className="btn-danger" type="button" onClick={() => removeStep(step.id)} disabled={steps.length === 1}><span className="btn-icon"><Icon name="trash" /></span>Remove</button>
                        <button className="btn-run" type="button" onClick={() => runStep(index)} disabled={isRunning}><span className="btn-icon"><Icon name="play" /></span>{isRunning ? "Running..." : "Run Step"}</button>
                      </div>

                      <div className="request-row">
                        <select value={step.method} onChange={(event) => updateStep(step.id, "method", event.target.value)}>
                          {methods.map((method) => (
                            <option key={method} value={method}>{method}</option>
                          ))}
                        </select>
                        <input value={step.path} onChange={(event) => updateStep(step.id, "path", event.target.value)} placeholder="/auth/me" />
                      </div>

                      <div className="field">
                        <label>Step Name</label>
                        <input value={step.name} onChange={(event) => updateStep(step.id, "name", event.target.value)} />
                      </div>

                      <div className="dual-grid">
                        <div className="builder-section">
                          <div className="builder-header">
                            <h3>Headers Builder</h3>
                            <button className="chip-btn btn-add" type="button" onClick={() => addRow(step.id, "headersRows")}><span className="btn-icon"><Icon name="plus" /></span>Header</button>
                          </div>
                          <div className="row-stack">
                            {step.headersRows.map((row) => (
                              <div key={row.id} className="row-item row-headers">
                                <select
                                  value={STANDARD_HEADERS.includes(row.key) ? row.key : "__custom__"}
                                  onChange={(event) => {
                                    const value = event.target.value;
                                    if (value === "__custom__") {
                                      if (STANDARD_HEADERS.includes(row.key)) {
                                        updateRow(step.id, "headersRows", row.id, "key", "");
                                      }
                                    } else {
                                      updateRow(step.id, "headersRows", row.id, "key", value);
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
                                    onChange={(event) => updateRow(step.id, "headersRows", row.id, "key", event.target.value)}
                                  />
                                )}
                                <input placeholder="Header Value" value={row.value} onChange={(event) => updateRow(step.id, "headersRows", row.id, "value", event.target.value)} />
                                <button className="btn-danger" type="button" onClick={() => removeRow(step.id, "headersRows", row.id)}><Icon name="clear" /></button>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="builder-section">
                          <div className="builder-header">
                            <h3>Assertion Builder</h3>
                            <button className="chip-btn btn-add" type="button" onClick={() => addRow(step.id, "assertRows")}><span className="btn-icon"><Icon name="plus" /></span>Assertion</button>
                          </div>
                          <div className="row-stack">
                            {step.assertRows.map((row) => (
                              <div key={row.id} className="row-item row-assert">
                                <input placeholder="Path (status/body.user.id)" value={row.path} onChange={(event) => updateRow(step.id, "assertRows", row.id, "path", event.target.value)} />
                                <select value={row.op} onChange={(event) => updateRow(step.id, "assertRows", row.id, "op", event.target.value)}>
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
                                <input placeholder="Expected" value={row.value} onChange={(event) => updateRow(step.id, "assertRows", row.id, "value", event.target.value)} />
                                <select value={row.valueType} onChange={(event) => updateRow(step.id, "assertRows", row.id, "valueType", event.target.value)}>
                                  {valueTypes.map((type) => (
                                    <option key={type} value={type}>{type}</option>
                                  ))}
                                </select>
                                <button className="btn-danger" type="button" onClick={() => removeRow(step.id, "assertRows", row.id)}><Icon name="clear" /></button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="dual-grid">
                        <div className="builder-section">
                          <div className="builder-header">
                            <h3>Body Builder</h3>
                            <button className="chip-btn btn-add" type="button" onClick={() => addRow(step.id, "bodyRows")}><span className="btn-icon"><Icon name="plus" /></span>Field</button>
                          </div>
                          <div className="row-stack">
                            {step.bodyRows.map((row) => (
                              <div key={row.id} className="row-item row-body">
                                <input placeholder="Field" value={row.key} onChange={(event) => updateRow(step.id, "bodyRows", row.id, "key", event.target.value)} />
                                <input placeholder="Value" value={row.value} onChange={(event) => updateRow(step.id, "bodyRows", row.id, "value", event.target.value)} />
                                <select value={row.type} onChange={(event) => updateRow(step.id, "bodyRows", row.id, "type", event.target.value)}>
                                  {valueTypes.map((type) => (
                                    <option key={type} value={type}>{type}</option>
                                  ))}
                                </select>
                                <button className="btn-danger" type="button" onClick={() => removeRow(step.id, "bodyRows", row.id)}><Icon name="clear" /></button>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="builder-section">
                          <div className="builder-header">
                            <h3>Save Variables Builder</h3>
                            <button className="chip-btn btn-add" type="button" onClick={() => addRow(step.id, "saveRows")}><span className="btn-icon"><Icon name="plus" /></span>Save Map</button>
                          </div>
                          <div className="row-stack">
                            {step.saveRows.map((row) => (
                              <div key={row.id} className="row-item row-save">
                                <input placeholder="Var Name (token)" value={row.varName} onChange={(event) => updateRow(step.id, "saveRows", row.id, "varName", event.target.value)} />
                                <input placeholder="Source Path (body.token)" value={row.sourcePath} onChange={(event) => updateRow(step.id, "saveRows", row.id, "sourcePath", event.target.value)} />
                                <button className="btn-danger" type="button" onClick={() => removeRow(step.id, "saveRows", row.id)}><Icon name="clear" /></button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      {step.lastResult ? (
                        <>
                          <p className="meta">{step.lastResult.method} {step.lastResult.url} · {step.lastResult.durationMs} ms</p>
                          <p className="meta">
                            Transport: {step.lastResult.proxyEnabled ? "Dev Proxy" : "Direct"} · Request URL: {step.lastResult.requestUrl}
                          </p>
                          <p className="meta">HTTP: {step.lastResult.httpOk ? "OK" : "FAIL"} · Assertions: {step.lastResult.assertionPassed ? "PASS" : "FAIL"}</p>
                          <div className="builder-section response-picker">
                            <div className="builder-header">
                              <h3>Response Field Picker</h3>
                              <p className="hint">Click a field to auto-add it to Save Variables.</p>
                            </div>
                            <div className="picker-grid">
                              {[{ path: "status", preview: String(step.lastResult.status) }]
                                .concat(collectPickablePaths(step.lastResult.responseBody, "body"))
                                .concat(collectPickablePaths(step.lastResult.responseHeaders, "headers"))
                                .slice(0, 70)
                                .map((item) => (
                                  <button
                                    key={item.path}
                                    type="button"
                                    className="picker-btn btn-neutral"
                                    onClick={() => addSaveFromPath(step.id, item.path)}
                                    title={`Save from ${item.path}`}
                                  >
                                    <span>{item.path}</span>
                                    <small>{item.preview}</small>
                                  </button>
                                ))}
                            </div>
                          </div>
                          <h3>Assertions</h3>
                          <pre>{pretty(step.lastResult.assertions)}</pre>
                          <h3>Saved Variables</h3>
                          <pre>{pretty(step.lastResult.saved)}</pre>
                          <h3>Response Body</h3>
                          <pre>{pretty(step.lastResult.responseBody)}</pre>
                        </>
                      ) : null}
                    </>
                  ) : null}
                </section>
              );
            })}

            <button
              className="add-step-tile"
              type="button"
              onClick={() => canAddNext && addStepAfter(steps.length - 1)}
              disabled={!canAddNext}
            >
              <span className="btn-icon"><Icon name="plus" /></span>Add New Step
            </button>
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
                localStorage.setItem(STORAGE_KEYS.rightPanelCollapsed, next ? "1" : "0");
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
                    localStorage.setItem(STORAGE_KEYS.runtimeCollapsed, next ? "1" : "0");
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
                  localStorage.setItem(STORAGE_KEYS.historyCollapsed, next ? "1" : "0");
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
