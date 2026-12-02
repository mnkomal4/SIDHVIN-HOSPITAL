import { NextFunction, Request, Response } from 'express';
import { eq, sql } from 'drizzle-orm';
import { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { admins } from '../db/schema.ts';

export interface AdminRecord {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  admin?: AdminRecord;
}

export async function requireFirebaseUser(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty authentication token.' });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    next();
  } catch (error) {
    console.error('Firebase token verification error:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session.' });
  }
}

export async function findAdminForToken(decoded: DecodedIdToken): Promise<AdminRecord | null> {
  const uidMatches = await db
    .select()
    .from(admins)
    .where(eq(admins.uid, decoded.uid))
    .limit(1);

  if (uidMatches.length > 0) {
    return uidMatches[0];
  }

  const email = (decoded.email ?? '').trim().toLowerCase();
  if (!email) return null;

  const emailMatches = await db
    .select()
    .from(admins)
    .where(sql`lower(${admins.email}) = ${email}`)
    .limit(1);

  if (emailMatches.length === 0) return null;

  const matched = emailMatches[0];
  // Link Firebase UID on first login for pre-invited admin email
  if (matched.uid.startsWith('pending:') && matched.isActive) {
    const updated = await db
      .update(admins)
      .set({
        uid: decoded.uid,
        name: decoded.name || matched.name,
        updatedAt: new Date(),
      })
      .where(eq(admins.id, matched.id))
      .returning();
    return updated[0] ?? matched;
  }

  return matched;
}

export async function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;

    const adminRecord = await findAdminForToken(decoded);
    if (!adminRecord || !adminRecord.isActive) {
      return res.status(403).json({
        error: 'Forbidden: Your account is not authorized as a hospital administrator.',
      });
    }

    req.admin = adminRecord;
    next();
  } catch (error) {
    console.error('Admin auth verification error:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session.' });
  }
}

export function requireSuperAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.admin || req.admin.role !== 'super_admin') {
    return res.status(403).json({
      error: 'Forbidden: Super Administrator privileges are required for this action.',
    });
  }
  next();
}
