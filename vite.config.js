import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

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

        const upstream = await fetch(target, {
          method,
          headers,
          body,
        });

        res.statusCode = upstream.status;
        upstream.headers.forEach((v, k) => {
          if (HOP_HEADERS.has(k.toLowerCase())) return;
          res.setHeader(k, v);
        });
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.end(buf);
      } catch (error) {
        res.statusCode = 502;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ error: error?.message || "Proxy request failed." }));
      }
    });
  },
});

export default defineConfig({
  plugins: [react(), devApiProxyPlugin()],
});
