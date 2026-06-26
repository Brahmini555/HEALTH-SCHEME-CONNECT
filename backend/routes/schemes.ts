
import express from "express";
import { pool } from "../data/pool.js";

const router = express.Router();

// GET /api/schemes - Get all schemes
router.get("/", async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM schemes ORDER BY name");
    res.json(rows);
  } catch (err) {
    console.error("GET /schemes failed:", err);
    res.status(500).json({ message: "Failed to fetch schemes" });
  }
});

// GET /api/schemes/:id/hospitals - Get hospitals empanelled under a scheme
router.get("/:id/hospitals", async (req, res) => {
  const { city } = req.query;

  try {
    const schemeResult = await pool.query("SELECT * FROM schemes WHERE id = $1", [req.params.id]);
    const scheme = schemeResult.rows[0];
    if (!scheme) return res.json([]);

    let sql = `
      SELECT h.* FROM hospitals h
      WHERE EXISTS (
        SELECT 1 FROM unnest(h.schemes_accepted) sc WHERE sc = $1
      )
    `;
    const params: any[] = [scheme.code];

    if (city) {
      params.push((city as string).toLowerCase());
      sql += ` AND LOWER(h.city) = $${params.length}`;
    }

    const { rows } = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    console.error("GET /schemes/:id/hospitals failed:", err);
    res.status(500).json({ message: "Failed to fetch hospitals for scheme" });
  }
});

export default router;
