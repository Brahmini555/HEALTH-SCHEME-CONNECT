// backend/seed.ts
//
// One-time (or repeatable) script that loads the existing mock data
// (MOCK_SCHEMES, MOCK_HOSPITALS, etc. from backend/data/db.ts) into
// a real Postgres database. This is what turns your "demo data" into
// "real rows in RDS" without having to hand-write hundreds of INSERTs.
//
// Run with:  npm run seed
// Safe to re-run: it clears the tables first (in FK-safe order) then
// reinserts everything fresh.

import { pool } from "./data/pool.js";
import {
  MOCK_SCHEMES,
  MOCK_HOSPITALS,
  MOCK_TREATMENTS,
  MOCK_HOSPITAL_TREATMENTS,
  MOCK_REVIEWS,
  MOCK_BED_STATUS,
} from "./data/db.js";

async function seed() {
  console.log("Seeding database...");

  // Delete in reverse-FK order so we don't hit foreign key violations.
  await pool.query("DELETE FROM reviews");
  await pool.query("DELETE FROM bed_statuses");
  await pool.query("DELETE FROM hospital_treatments");
  await pool.query("DELETE FROM empanelments");
  await pool.query("DELETE FROM hospitals");
  await pool.query("DELETE FROM schemes");
  await pool.query("DELETE FROM treatments");
  console.log("Cleared existing rows.");

  // --- Schemes ---
  for (const s of MOCK_SCHEMES) {
    await pool.query(
      `INSERT INTO schemes (
        id, code, name, short_name, coverage_limit, currency, government_level,
        state, description, eligibility_criteria, eligibility, cashless,
        official_website, helpline_number, pre_existing_conditions_covered, family_floater
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        s.id, s.code, s.name, s.short_name ?? null, s.coverage_limit ?? 0,
        s.currency ?? "INR", s.government_level, s.state ?? null, s.description,
        s.eligibility_criteria ? JSON.stringify(s.eligibility_criteria) : null,
        s.eligibility ?? null, s.cashless ?? true, s.official_website ?? null,
        s.helpline_number ?? null, s.pre_existing_conditions_covered ?? true,
        s.family_floater ?? true,
      ]
    );
  }
  console.log(`Inserted ${MOCK_SCHEMES.length} schemes.`);

  // --- Hospitals ---
  for (const h of MOCK_HOSPITALS) {
    await pool.query(
      `INSERT INTO hospitals (
        id, name, address, city, state, pincode, latitude, longitude,
        contact_number, email, website, image, is_nabh, is_nabl,
        total_beds, icu_beds, specialties, emergency_24x7, ambulance_available,
        rating, review_count, established_year, schemes_accepted, facilities,
        consulting_fee, checkup_fee
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)`,
      [
        h.id, h.name, h.address, h.city, h.state, h.pincode, h.latitude, h.longitude,
        h.contact_number, h.email, h.website ?? null, h.image ?? null,
        h.is_nabh ?? false, h.is_nabl ?? false, h.total_beds ?? 0, h.icu_beds ?? 0,
        h.specialties ?? [], h.emergency_24x7 ?? true, h.ambulance_available ?? true,
        h.rating ?? 0, h.review_count ?? 0, h.established_year ?? null,
        h.schemes_accepted ?? [], h.facilities ?? [],
        h.consulting_fee ?? 0, h.checkup_fee ?? 0,
      ]
    );
  }
  console.log(`Inserted ${MOCK_HOSPITALS.length} hospitals.`);

  // --- Treatments ---
  for (const t of MOCK_TREATMENTS) {
    await pool.query(
      `INSERT INTO treatments (id, code, name) VALUES ($1, $2, $3)`,
      [t.id, t.code, t.name]
    );
  }
  console.log(`Inserted ${MOCK_TREATMENTS.length} treatments.`);

  // --- Hospital <-> Treatment pricing ---
  for (const ht of MOCK_HOSPITAL_TREATMENTS) {
    await pool.query(
      `INSERT INTO hospital_treatments
        (hospital_id, treatment_id, estimated_cost, scheme_covered, scheme_coverage_limit)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (hospital_id, treatment_id) DO NOTHING`,
      [ht.hospital_id, ht.treatment_id, ht.estimated_cost, ht.scheme_covered, ht.scheme_coverage_limit]
    );
  }
  console.log(`Inserted ${MOCK_HOSPITAL_TREATMENTS.length} hospital-treatment links.`);

  // --- Bed statuses ---
  for (const b of MOCK_BED_STATUS) {
    await pool.query(
      `INSERT INTO bed_statuses (hospital_id, available_icu, available_general, available_maternity, last_updated)
       VALUES ($1,$2,$3,$4,$5)`,
      [b.hospital_id, b.available_icu, b.available_general, b.available_maternity, b.last_updated]
    );
  }
  console.log(`Inserted ${MOCK_BED_STATUS.length} bed status rows.`);

  // --- Reviews ---
  for (const r of MOCK_REVIEWS) {
    await pool.query(
      `INSERT INTO reviews (id, hospital_id, user_id, rating, title, body, verified, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [r.id, r.hospital_id, r.user_id, r.rating, r.title, r.body, r.verified, r.created_at]
    );
  }
  console.log(`Inserted ${MOCK_REVIEWS.length} reviews.`);

  console.log("Seed complete.");
  await pool.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
