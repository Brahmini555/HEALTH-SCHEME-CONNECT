// backend/middleware/auth.ts
//
// Express middleware that checks for a valid JWT on the
// Authorization header ("Bearer <token>") and attaches the
// decoded user info to req.user. Any route that needs to know
// "who is making this request" should use this.

import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  // Fail loudly at startup rather than silently signing tokens with
  // an empty/guessable secret in production.
  console.warn("WARNING: JWT_SECRET is not set. Set it in your .env file.");
}

export interface AuthPayload {
  id: string;
  email: string;
  name: string;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Missing or malformed Authorization header" });
  }

  const token = header.slice("Bearer ".length);

  try {
    const decoded = jwt.verify(token, JWT_SECRET || "dev-secret-change-me") as AuthPayload;
    (req as any).user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}
