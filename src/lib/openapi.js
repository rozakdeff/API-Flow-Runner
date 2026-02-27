const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "head", "options"];

const stripQuotes = (value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
};

const parseScalar = (value) => {
  const trimmed = String(value).trim();
  if (trimmed === "") return "";
  if (trimmed === "null" || trimmed === "~") return null;
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      return JSON.parse(trimmed.replace(/'/g, '"'));
    } catch {
      return stripQuotes(trimmed);
    }
  }
  return stripQuotes(trimmed);
};

const splitKeyValue = (line) => {
  const idx = line.indexOf(":");
  if (idx === -1) return null;
  const key = stripQuotes(line.slice(0, idx).trim());
  const raw = line.slice(idx + 1).trim();
  return { key, raw };
};

const preprocessYaml = (text) =>
  text
    .replace(/\t/g, "  ")
    .split(/\r?\n/)
    .map((line) => {
      let inSingle = false;
      let inDouble = false;
      let out = "";
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === "'" && !inDouble) inSingle = !inSingle;
        if (ch === '"' && !inSingle) inDouble = !inDouble;
        if (ch === "#" && !inSingle && !inDouble) break;
        out += ch;
      }
      return out.replace(/\s+$/, "");
    })
    .filter((line) => line.trim() !== "");

const parseYamlDocument = (text) => {
  const lines = preprocessYaml(text);
  if (lines.length === 0) return {};

  const parseBlock = (startIndex, indent) => {
    let index = startIndex;
    const container = [];
    let mode = null;
    let objectOut = {};

    const readNested = (fromIndex, expectedIndent) => parseBlock(fromIndex, expectedIndent);

    while (index < lines.length) {
      const rawLine = lines[index];
      const currentIndent = rawLine.match(/^ */)[0].length;
      if (currentIndent < indent) break;
      if (currentIndent > indent) {
        throw new Error(`Invalid indentation near line ${index + 1}`);
      }

      const trimmed = rawLine.trim();
      if (trimmed.startsWith("- ")) {
        if (mode === "object") throw new Error(`Mixed list/object near line ${index + 1}`);
        mode = "array";
        const rest = trimmed.slice(2).trim();
        if (rest === "") {
          const nested = readNested(index + 1, indent + 2);
          container.push(nested.value);
          index = nested.nextIndex;
          continue;
        }

        const kv = splitKeyValue(rest);
        if (kv) {
          const item = {};
          if (kv.raw === "") {
            const nested = readNested(index + 1, indent + 4);
            item[kv.key] = nested.value;
            index = nested.nextIndex;
          } else {
            item[kv.key] = parseScalar(kv.raw);
            index += 1;
          }

          while (index < lines.length) {
            const look = lines[index];
            const lookIndent = look.match(/^ */)[0].length;
            if (lookIndent < indent + 2) break;
            if (lookIndent !== indent + 2) break;
            const lookTrimmed = look.trim();
            if (lookTrimmed.startsWith("- ")) break;
            const extra = splitKeyValue(lookTrimmed);
            if (!extra) break;
            if (extra.raw === "") {
              const nested = readNested(index + 1, indent + 4);
              item[extra.key] = nested.value;
              index = nested.nextIndex;
            } else {
              item[extra.key] = parseScalar(extra.raw);
              index += 1;
            }
          }
          container.push(item);
          continue;
        }

        container.push(parseScalar(rest));
        index += 1;
        continue;
      }

      if (mode === "array") throw new Error(`Mixed list/object near line ${index + 1}`);
      mode = "object";
      const kv = splitKeyValue(trimmed);
      if (!kv) throw new Error(`Invalid YAML near line ${index + 1}`);
      if (kv.raw === "") {
        const nested = readNested(index + 1, indent + 2);
        objectOut[kv.key] = nested.value;
        index = nested.nextIndex;
      } else {
        objectOut[kv.key] = parseScalar(kv.raw);
        index += 1;
      }
    }

    return { value: mode === "array" ? container : objectOut, nextIndex: index };
  };

  return parseBlock(0, 0).value;
};

export const parseOpenApiDocument = (text) => {
  const raw = String(text || "").trim();
  if (!raw) throw new Error("Empty file.");
  try {
    return JSON.parse(raw);
  } catch {
    return parseYamlDocument(raw);
  }
};

const normalizePathParams = (path) => String(path || "").replace(/\{([^}]+)\}/g, "{{$1}}");

const pickResponseStatus = (responses) => {
  if (!responses || typeof responses !== "object") return "200";
  const keys = Object.keys(responses);
  const twoX = keys.find((key) => /^2\d\d$/.test(key));
  if (twoX) return twoX;
  const numeric = keys.find((key) => /^\d+$/.test(key));
  if (numeric) return numeric;
  return "200";
};

const schemaOrExampleToObject = (mediaObj = {}) => {
  if (!mediaObj || typeof mediaObj !== "object") return {};
  if (mediaObj.example && typeof mediaObj.example === "object" && !Array.isArray(mediaObj.example)) {
    return mediaObj.example;
  }
  const examples =
    mediaObj.examples && typeof mediaObj.examples === "object" ? Object.values(mediaObj.examples) : [];
  const sample = examples.find((item) => item && typeof item.value === "object" && !Array.isArray(item.value));
  if (sample?.value) return sample.value;

  const schema = mediaObj.schema;
  if (!schema || typeof schema !== "object") return {};
  const props = schema.properties && typeof schema.properties === "object" ? schema.properties : {};
  const out = {};
  Object.entries(props).forEach(([key, def]) => {
    const defType = typeof def?.type === "string" ? def.type : "string";
    if (def?.example !== undefined) {
      out[key] = def.example;
      return;
    }
    if (defType === "number" || defType === "integer") out[key] = 0;
    else if (defType === "boolean") out[key] = false;
    else out[key] = `{{${key}}}`;
  });
  return out;
};

export const openApiToFlow = (spec) => {
  if (!spec || typeof spec !== "object") throw new Error("Invalid OpenAPI document.");
  if (!spec.openapi && !spec.swagger) throw new Error("Document is not OpenAPI/Swagger.");

  const paths = spec.paths && typeof spec.paths === "object" ? spec.paths : {};
  const steps = [];

  Object.entries(paths).forEach(([path, pathItem]) => {
    if (!pathItem || typeof pathItem !== "object") return;
    HTTP_METHODS.forEach((method) => {
      const op = pathItem[method];
      if (!op || typeof op !== "object") return;
      const name = op.summary || op.operationId || `${method.toUpperCase()} ${path}`;
      const statusCode = pickResponseStatus(op.responses);
      const headers = { Accept: "application/json" };
      let body = {};

      if (op.requestBody?.content && typeof op.requestBody.content === "object") {
        const entries = Object.entries(op.requestBody.content);
        const preferred = entries.find(([ct]) => ct.includes("json")) || entries[0];
        if (preferred) {
          const [contentType, mediaObj] = preferred;
          headers["Content-Type"] = contentType;
          body = schemaOrExampleToObject(mediaObj);
        }
      }

      steps.push({
        name,
        method: method.toUpperCase(),
        path: normalizePathParams(path),
        headers,
        body,
        assertStatus: statusCode,
      });
    });
  });

  const baseUrl =
    spec.servers?.[0]?.url ||
    (spec.host ? `${(spec.schemes && spec.schemes[0]) || "https"}://${spec.host}${spec.basePath || ""}` : "");

  return {
    projectName: spec.info?.title || "OpenAPI Import",
    baseUrl: baseUrl || "https://api.example.com",
    steps,
  };
};
