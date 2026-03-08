import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import http from "node:http";
import https from "node:https";

const isLocalDevHost = (hostname = "") => {
  const host = String(hostname).toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host.endsWith(".test");
};

const proxyHttpRequest = ({ target, method, headers, body }) =>
  new Promise((resolve, reject) => {
    const targetUrl = new URL(target);
    const isHttps = targetUrl.protocol === "https:";
    const requester = isHttps ? https : http;

    const req = requester.request(
      {
        protocol: targetUrl.protocol,
        hostname: targetUrl.hostname,
        port: targetUrl.port || (isHttps ? 443 : 80),
        method,
        path: `${targetUrl.pathname}${targetUrl.search}`,
        headers,
        rejectUnauthorized: !(isHttps && isLocalDevHost(targetUrl.hostname)),
      },
      (upstream) => {
        const chunks = [];
        upstream.on("data", (chunk) => chunks.push(chunk));
        upstream.on("end", () => {
          resolve({
            statusCode: upstream.statusCode || 502,
            headers: upstream.headers || {},
            body: Buffer.concat(chunks),
          });
        });
      }
    );

    req.on("error", (error) => reject(error));
    req.setTimeout(30000, () => {
      req.destroy(new Error("Upstream timeout after 30s"));
    });
    if (body && body.length > 0) req.write(body);
    req.end();
  });

const devApiProxyPlugin = () => ({
  name: "dev-api-proxy",
  configureServer(server) {
    const HOP_HEADERS = new Set([
      "connection",
      "keep-alive",
      "proxy-authenticate",
      "proxy-authorization",
      "te",
      "trailer",
      "transfer-encoding",
      "upgrade",
      "content-length",
      "host",
    ]);

    server.middlewares.use("/__api_proxy", async (req, res) => {
      try {
        const urlObj = new URL(req.url || "", "http://localhost");
        const target = urlObj.searchParams.get("url");
        if (!target || !/^https?:\/\//i.test(target)) {
          res.statusCode = 400;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: "Invalid target URL." }));
          return;
        }

        const method = req.method || "GET";
        const headers = {};
        for (const [k, v] of Object.entries(req.headers)) {
          const key = k.toLowerCase();
          if (HOP_HEADERS.has(key) || v == null) continue;
          headers[k] = Array.isArray(v) ? v.join(", ") : v;
        }

        let body;
        if (!["GET", "HEAD"].includes(method)) {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          body = Buffer.concat(chunks);
        }

        const upstream = await proxyHttpRequest({ target, method, headers, body });
        res.statusCode = upstream.statusCode;
        for (const [k, v] of Object.entries(upstream.headers)) {
          if (HOP_HEADERS.has(k.toLowerCase()) || v == null) continue;
          if (Array.isArray(v)) {
            res.setHeader(k, v);
          } else {
            res.setHeader(k, String(v));
          }
        }
        res.end(upstream.body);
      } catch (error) {
        res.statusCode = 502;
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            error: error?.message || "Proxy request failed.",
            code: error?.code || null,
          })
        );
      }
    });
  },
});

export default defineConfig({
  plugins: [react(), devApiProxyPlugin()],
});
