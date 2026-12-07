import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { staffMembers, users } from '../db/schema.ts';
import { eq } from 'drizzle-orm';

export type StaffRole = 'staff' | 'manager' | 'admin';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  staffProfile?: {
    uid: string;
    email: string;
    name: string;
    role: StaffRole;
  };
}

const BOOTSTRAP_ADMINS = new Set([
  'info.gjoseph@gmail.com',
  'firstprince72@gmail.com',
]);

export function normalizeEmailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

async function syncUserRecord(uid: string, email: string, name: string) {
  await db
    .insert(users)
    .values({ uid, email, name })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email, name },
    });
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing token' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    if (!decodedToken.email || decodedToken.email_verified !== true) {
      return res.status(403).json({ error: 'Forbidden: Verified email required' });
    }
    req.user = decodedToken;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};

export const requireStaffRole = (allowedRoles: StaffRole[]) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized: Missing token' });
    }

    const token = authHeader.split('Bearer ')[1];
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      if (!decoded.email || decoded.email_verified !== true) {
        return res.status(403).json({ error: 'Forbidden: Verified email required' });
      }
      req.user = decoded;

      const emailLower = decoded.email.trim().toLowerCase();
      const displayName = decoded.name || emailLower.split('@')[0] || 'Staff';

      try {
        await syncUserRecord(decoded.uid, emailLower, displayName);

        if (BOOTSTRAP_ADMINS.has(emailLower)) {
          req.staffProfile = {
            uid: decoded.uid,
            email: emailLower,
            name: decoded.name || 'Owner',
            role: 'admin',
          };
          return next();
        }

        const key = normalizeEmailKey(emailLower);
        const rows = await db
          .select()
          .from(staffMembers)
          .where(eq(staffMembers.emailKey, key))
          .limit(1);

        const member = rows[0];
        if (!member || !member.active) {
          return res.status(403).json({
            error: 'Access denied. Ask an administrator to add your email to the team directory.',
          });
        }

        const role = member.role as StaffRole;
        if (!allowedRoles.includes(role)) {
          return res.status(403).json({
            error: 'Insufficient permissions for this operation.',
          });
        }

        req.staffProfile = {
          uid: decoded.uid,
          email: member.email,
          name: member.name,
          role,
        };
        return next();
      } catch (dbErr) {
        console.error('Auth database verification error:', dbErr);
        return res.status(500).json({ error: 'Failed to verify staff permissions.' });
      }
    } catch (error) {
      console.error('Error verifying Firebase ID token:', error);
      return res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
  };
};
