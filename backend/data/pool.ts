// backend/data/pool.ts
//
// Single shared Postgres connection pool for the whole app.
// Every route file should import { pool } from "./pool.js" and run
// real SQL queries against RDS instead of touching in-memory arrays.
//
// Connection info comes entirely from environment variables so the
// exact same code works on your laptop (with a local Postgres or
// Docker container) and in production on AWS (pointing at RDS).

import { Pool } from "pg";

const isProd = process.env.NODE_ENV === "production";

export const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres",
  database: process.env.DB_NAME || "health_scheme_hub",
  // RDS requires SSL in production. Locally we skip it because most
  // local Postgres installs don't have a cert configured.
  ssl: isProd ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
});

pool.on("error", (err) => {
  // A background/idle client emitted an error (e.g. connection dropped).
  // Log it; don't crash the whole server over one bad connection.
  console.error("Unexpected Postgres pool error:", err.message);
});

// Quick helper so routes don't all repeat the same try/catch boilerplate.
export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const result = await pool.query(text, params);
  return result.rows as T[];
}
