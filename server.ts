
import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { pool } from "./backend/data/pool.js";

// Route modules: each file is one slice of the API.
// They all live in one Express process (a "modular monolith"),
// not separate microservices — see the deployment guide for why
// that's the right call for this project size.
import hospitalRouter from "./backend/routes/hospitals.js";
import schemeRouter from "./backend/routes/schemes.js";
import reviewRouter from "./backend/routes/reviews.js";
import authRouter from "./backend/routes/auth.js";
import aiRouter from "./backend/routes/ai.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(cors());
  app.use(express.json());

  // API Routes
  app.use("/api/hospitals", hospitalRouter);
  app.use("/api/schemes", schemeRouter);
  app.use("/api/reviews", reviewRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/ai", aiRouter);

  // Health check — the ALB target group polls this. It checks the
  // DB connection too, so the ALB stops sending traffic to a task
  // that's up but can't reach Postgres.
  app.get("/api/health", async (req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok", db: "connected" });
    } catch (err) {
      res.status(503).json({ status: "degraded", db: "unreachable" });
    }
  });

  // Vite middleware for development only. Imported dynamically because
  // vite is a devDependency — the production Docker image runs
  // `npm ci --omit=dev`, so a static top-level import would crash the
  // container at startup even though this branch never runs in prod.
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
