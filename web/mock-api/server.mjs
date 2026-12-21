// A stand-in for the Wagtail API while the backend is being built, and the
// fixed data the e2e suite runs against. It serves the JSON files in
// ./fixtures in the shapes agreed with the backend (public-api.md).
// No dependencies: `node mock-api/server.mjs`. Port: MOCK_API_PORT (4010).
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.MOCK_API_PORT ?? 4010);
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

/** API path (under /api/v1) to fixture file. */
const ROUTES = {
  "/site/": "site.json",
  "/home/": "home.json",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const path = url.pathname.replace(/^\/api\/v1/, "");
  const file = ROUTES[path];

  if (req.method !== "GET" || !file) {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ detail: "Not found." }));
    return;
  }
  try {
    const body = await readFile(join(FIXTURES, file), "utf8");
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(body);
  } catch (error) {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ detail: String(error) }));
  }
});

server.listen(PORT, () => {
  console.log(`Mock API on http://localhost:${PORT}/api/v1`);
});
