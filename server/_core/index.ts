import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { sdk } from "./sdk";
import { storagePreparePut, storagePut } from "../storage";
import { listContent } from "../db";
import { buildRobotsTxt, buildSitemapXml, getRequestBaseUrl } from "../seo";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Large media bypasses JSON/base64 entirely and is streamed as raw bytes.
  app.post("/api/admin/upload-direct", express.raw({ limit: "500mb", type: "*/*" }), async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (!user || (user.role !== "admin" && user.role !== "editor")) return res.status(403).json({ error: "ليس لديك صلاحية رفع الملفات." });
      const filename = String(req.query.filename || `media-${Date.now()}`).slice(0, 180);
      const mediaKind = String(req.query.mediaKind || "audio");
      const extension = filename.toLowerCase().split(".").pop() || "bin";
      const audioExt = ["mp3", "m4a", "m4b", "aac", "wav", "ogg", "oga", "flac", "opus", "webm"];
      const videoExt = ["mp4", "webm", "ogv", "mov", "m4v"];
      const type = String(req.headers["content-type"] || "application/octet-stream");
      const contentType = type !== "application/octet-stream" ? type : extension === "pdf" ? "application/pdf" : extension === "epub" ? "application/epub+zip" : mediaKind === "audio" || audioExt.includes(extension) ? (extension === "m4a" || extension === "m4b" ? "audio/mp4" : extension === "wav" ? "audio/wav" : extension === "ogg" || extension === "oga" || extension === "opus" ? "audio/ogg" : extension === "flac" ? "audio/flac" : "audio/mpeg") : mediaKind === "video" || videoExt.includes(extension) ? "video/mp4" : "application/octet-stream";
      const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || "");
      if (!raw.length) return res.status(400).json({ error: "الملف فارغ." });
      if (raw.length > 500 * 1024 * 1024) return res.status(413).json({ error: "حجم الملف يتجاوز 500 ميجابايت." });
      const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "-");
      const result = await storagePut(`${user.id}/media/${safeName}`, raw, contentType);
      return res.json(result);
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : "تعذر رفع الملف." });
    }
  });
  // Configure body parser with larger size limit for file uploads
  // Base64-encoded audio is roughly 33% larger than the original file.
  // Keep this above the 60 MB raw-audio limit so larger Telegram downloads
  // do not get converted into an HTML 413 response by Express.
  app.use(express.json({ limit: "140mb" }));
  app.use(express.urlencoded({ limit: "140mb", extended: true }));
  app.post("/api/admin/upload-presign", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (!user || (user.role !== "admin" && user.role !== "editor")) return res.status(403).json({ error: "ليس لديك صلاحية رفع الملفات." });
      const filename = String(req.body?.filename || `media-${Date.now()}`).slice(0, 180);
      const result = await storagePreparePut(`${user.id}/media/${filename.replace(/[^a-zA-Z0-9._-]/g, "-")}`);
      return res.json(result);
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : "تعذر تجهيز الرفع." });
    }
  });
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  app.get("/robots.txt", (req, res) => {
    res.type("text/plain").send(buildRobotsTxt(getRequestBaseUrl(req)));
  });
  app.get("/sitemap.xml", async (req, res) => {
    try {
      const staticEntries = ["/", "/lectures", "/courses", "/series", "/articles", "/about", "/contact", "/privacy", "/terms", "/books", "/reviews", "/study", "/programs"].map(path => ({ path }));
      const contentEntries = (await Promise.all(([
        ["lectures", "/lectures/"],
        ["courses", "/courses/"],
        ["series", "/series/"],
        ["articles", "/articles/"],
      ] as const).map(async ([kind, prefix]) => {
        const rows = await listContent(kind);
        return rows.filter(row => row.slug).map(row => ({ path: `${prefix}${row.slug}` }));
      }))).flat();
      res.type("application/xml").send(buildSitemapXml(getRequestBaseUrl(req), [...staticEntries, ...contentEntries]));
    } catch (error) {
      console.error("[SEO] Failed to build sitemap:", error);
      res.status(500).type("text/plain").send("تعذر إنشاء خريطة الموقع.");
    }
  });
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  app.use((error: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (error?.type === "entity.too large" || error?.status === 413) return res.status(413).json({ error: "حجم الملف كبير جدًا. الحد الأقصى للصوتيات 60 ميجابايت." });
    return next(error);
  });
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
