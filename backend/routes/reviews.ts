
import express from "express";
import { pool } from "../data/pool.js";
import { randomUUID } from "crypto";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

// GET /api/reviews/:hospitalId - Get reviews for a hospital
router.get("/:hospitalId", async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT * FROM reviews WHERE hospital_id = $1 ORDER BY created_at DESC",
      [req.params.hospitalId]
    );
    res.json(rows);
  } catch (err) {
    console.error("GET /reviews/:hospitalId failed:", err);
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
});

// POST /api/reviews - Add a review (must be logged in)
router.post("/", requireAuth, async (req, res) => {
  const { hospital_id, rating, title, body } = req.body;
  const user_id = (req as any).user.id; // set by requireAuth from the verified JWT

  if (!hospital_id || !rating || !title || !body) {
    return res.status(400).json({ message: "hospital_id, rating, title and body are required" });
  }

  try {
    const id = `rev_${randomUUID()}`;
    const { rows } = await pool.query(
      `INSERT INTO reviews (id, hospital_id, user_id, rating, title, body, verified, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, false, NOW())
       RETURNING *`,
      [id, hospital_id, user_id, rating, title, body]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error("POST /reviews failed:", err);
    res.status(500).json({ message: "Failed to create review" });
  }
});

export default router;
