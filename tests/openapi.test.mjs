import test from "node:test";
import assert from "node:assert/strict";
import { openApiToFlow, parseOpenApiDocument } from "../src/lib/openapi.js";

test("parseOpenApiDocument parses JSON OpenAPI", () => {
  const doc = parseOpenApiDocument(
    JSON.stringify({
      openapi: "3.0.0",
      info: { title: "Demo API" },
      paths: { "/users": { get: { responses: { 200: { description: "ok" } } } } },
    })
  );
  assert.equal(doc.openapi, "3.0.0");
  assert.equal(doc.info.title, "Demo API");
});

test("parseOpenApiDocument parses basic YAML OpenAPI", () => {
  const yaml = `
openapi: "3.0.0"
info:
  title: Demo API
paths:
  /auth/login:
    post:
      summary: Login
      responses:
        "200":
          description: OK
`;
  const doc = parseOpenApiDocument(yaml);
  assert.equal(doc.openapi, "3.0.0");
  assert.equal(doc.info.title, "Demo API");
  assert.ok(doc.paths["/auth/login"].post);
});

test("openApiToFlow converts paths to step seeds", () => {
  const spec = {
    openapi: "3.0.0",
    info: { title: "Users Service" },
    servers: [{ url: "https://api.example.com/v1" }],
    paths: {
      "/users/{id}": {
        get: {
          summary: "Get User",
          responses: { 200: { description: "ok" } },
        },
      },
      "/auth/login": {
        post: {
          summary: "Login",
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    email: { type: "string" },
                    password: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { 201: { description: "created" } },
        },
      },
    },
  };

  const flow = openApiToFlow(spec);
  assert.equal(flow.projectName, "Users Service");
  assert.equal(flow.baseUrl, "https://api.example.com/v1");
  assert.equal(flow.steps.length, 2);

  const getStep = flow.steps.find((step) => step.method === "GET");
  assert.equal(getStep.path, "/users/{{id}}");
  assert.equal(getStep.assertStatus, "200");

  const postStep = flow.steps.find((step) => step.method === "POST");
  assert.equal(postStep.headers["Content-Type"], "application/json");
  assert.equal(postStep.body.email, "{{email}}");
  assert.equal(postStep.assertStatus, "201");
});
