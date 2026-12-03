import fs from 'fs';
import path from 'path';
import type { PortalDatabase, PortalNotification, User } from '../src/types';
import { createSeedDatabase } from './data';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'govconnect-db.json');

let memoryCache: PortalDatabase | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDatabase(): PortalDatabase {
  if (memoryCache) return memoryCache;

  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as PortalDatabase;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.services)) {
        memoryCache = parsed;
        return memoryCache;
      }
    } catch {
      // Fall back to fresh seed if file was corrupted
    }
  }

  const seeded = createSeedDatabase();
  saveDatabase(seeded);
  return seeded;
}

export function saveDatabase(db: PortalDatabase): void {
  ensureDataDir();
  memoryCache = db;
  const tmpFile = path.resolve(DATA_DIR, 'govconnect-db.tmp.json');
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function sanitizeUser(user: User & { passwordHash?: string }): User {
  const { passwordHash: _removed, ...safeUser } = user;
  return safeUser;
}

export function addNotification(
  db: PortalDatabase,
  payload: Omit<PortalNotification, 'id' | 'createdAt' | 'read'>
): PortalNotification {
  const notification: PortalNotification = {
    id: `not-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    read: false,
    ...payload,
  };
  db.notifications.unshift(notification);
  return notification;
}
