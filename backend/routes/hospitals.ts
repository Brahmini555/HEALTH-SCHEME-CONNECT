
import express from "express";
import { pool } from "../data/pool.js";

const router = express.Router();

// GET /api/hospitals - Search hospitals (optionally by city and/or scheme code)
router.get("/", async (req, res) => {
  const { city, schemeCode } = req.query;

  try {
    let sql = "SELECT * FROM hospitals WHERE 1=1";
    const params: any[] = [];

    if (city) {
      params.push((city as string).toLowerCase());
      sql += ` AND LOWER(city) = $${params.length}`;
    }

    if (schemeCode) {
      params.push((schemeCode as string).toLowerCase());
      // schemes_accepted is a TEXT[] column; check membership case-insensitively.
      sql += ` AND EXISTS (
        SELECT 1 FROM unnest(schemes_accepted) sc WHERE LOWER(sc) = $${params.length}
      )`;
    }

    const { rows } = await pool.query(sql, params);
    res.json(rows);
  } catch (err) {
    console.error("GET /hospitals failed:", err);
    res.status(500).json({ message: "Failed to fetch hospitals" });
  }
});

// GET /api/hospitals/:id - Get hospital details
router.get("/:id", async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM hospitals WHERE id = $1", [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ message: "Hospital not found" });
    res.json(rows[0]);
  } catch (err) {
    console.error("GET /hospitals/:id failed:", err);
    res.status(500).json({ message: "Failed to fetch hospital" });
  }
});

// GET /api/hospitals/:id/beds - Get live bed status
router.get("/:id/beds", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM bed_statuses WHERE hospital_id = $1",
      [req.params.id]
    );
    res.json(rows[0] || null);
  } catch (err) {
    console.error("GET /hospitals/:id/beds failed:", err);
    res.status(500).json({ message: "Failed to fetch bed status" });
  }
});

// GET /api/hospitals/:id/treatments - Get treatments + pricing for a hospital
router.get("/:id/treatments", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         t.id, t.code, t.name,
         ht.estimated_cost, ht.scheme_covered, ht.scheme_coverage_limit
       FROM hospital_treatments ht
       JOIN treatments t ON t.id = ht.treatment_id
       WHERE ht.hospital_id = $1`,
      [req.params.id]
    );

    const detailed = rows.map((r: any) => ({
      treatment: { id: r.id, code: r.code, name: r.name },
      details: {
        estimated_cost: r.estimated_cost,
        scheme_covered: r.scheme_covered,
        scheme_coverage_limit: r.scheme_coverage_limit,
      },
    }));

    res.json(detailed);
  } catch (err) {
    console.error("GET /hospitals/:id/treatments failed:", err);
    res.status(500).json({ message: "Failed to fetch treatments" });
  }
});

export default router;
