import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '..', 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'achievers-store.json');

export interface StoredAchiever {
  id: string;
  displayName: string;
  photoUrl?: string;
  branch: string;
  semester: string;
  examPeriod: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  resultStatus: 'Passed';
  story?: string;
  consentGiven: boolean;
  verificationStatus: 'pending' | 'verified';
  submittedAt: number;
  verifiedAt?: number;
}

interface StoreFileShape {
  achievers: StoredAchiever[];
  claimedAdminHash?: string;
}

function ensureStoreFile(): StoreFileShape {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const empty: StoreFileShape = { achievers: [] };
    fs.writeFileSync(STORE_PATH, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreFileShape>;
    return {
      achievers: Array.isArray(parsed.achievers) ? parsed.achievers : [],
      claimedAdminHash:
        typeof parsed.claimedAdminHash === 'string'
          ? parsed.claimedAdminHash
          : undefined,
    };
  } catch {
    return { achievers: [] };
  }
}

function writeStoreFile(data: StoreFileShape): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

// Scrypt password hashing for admin verification passcode
function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscodeHash(passcode: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(passcode, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

// Ephemeral in-memory admin Bearer tokens (TTL: 4 hours)
const adminTokens = new Map<string, number>();
const TOKEN_TTL_MS = 4 * 60 * 60 * 1000;

export function createAdminToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  adminTokens.set(token, Date.now() + TOKEN_TTL_MS);
  return token;
}

export function isValidAdminToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const expiresAt = adminTokens.get(token);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    adminTokens.delete(token);
    return false;
  }
  return true;
}

export function getAdminConfigStatus(): {
  hasEnvPasscode: boolean;
  isClaimed: boolean;
} {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return { hasEnvPasscode: true, isClaimed: true };
  }
  const store = ensureStoreFile();
  return {
    hasEnvPasscode: false,
    isClaimed: Boolean(store.claimedAdminHash),
  };
}

export function authenticateOrClaimAdmin(passcode: string): {
  ok: boolean;
  token?: string;
  error?: string;
  claimedNow?: boolean;
} {
  const clean = passcode.trim();
  if (clean.length < 4) {
    return { ok: false, error: 'Passcode must be at least 4 characters.' };
  }

  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    const envBuf = Buffer.from(envPass, 'utf8');
    const inBuf = Buffer.from(clean, 'utf8');
    const matches =
      envBuf.length === inBuf.length && crypto.timingSafeEqual(envBuf, inBuf);
    if (!matches) {
      return { ok: false, error: 'Incorrect admin passcode.' };
    }
    return { ok: true, token: createAdminToken() };
  }

  const store = ensureStoreFile();
  if (!store.claimedAdminHash) {
    store.claimedAdminHash = hashPasscode(clean);
    writeStoreFile(store);
    return { ok: true, token: createAdminToken(), claimedNow: true };
  }

  if (!verifyPasscodeHash(clean, store.claimedAdminHash)) {
    return { ok: false, error: 'Incorrect admin passcode.' };
  }
  return { ok: true, token: createAdminToken() };
}

export function getPublicAchievers(): StoredAchiever[] {
  const store = ensureStoreFile();
  return store.achievers.filter(
    (a) => a.verificationStatus === 'verified' && a.consentGiven === true,
  );
}

export function getPendingSubmissionsForIds(ids: string[]): Array<{
  id: string;
  displayName: string;
  branch: string;
  semester: string;
  examPeriod: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  resultStatus: 'Passed';
  verificationStatus: 'pending' | 'verified';
  submittedAt: number;
}> {
  if (ids.length === 0) return [];
  const idSet = new Set(ids);
  const store = ensureStoreFile();
  return store.achievers
    .filter((a) => idSet.has(a.id) && a.verificationStatus === 'pending')
    .map((a) => ({
      id: a.id,
      displayName: a.displayName,
      branch: a.branch,
      semester: a.semester,
      examPeriod: a.examPeriod,
      marksObtained: a.marksObtained,
      maxMarks: a.maxMarks,
      percentage: a.percentage,
      resultStatus: a.resultStatus,
      verificationStatus: a.verificationStatus,
      submittedAt: a.submittedAt,
    }));
}

export function getAllAchieversForAdmin(): StoredAchiever[] {
  const store = ensureStoreFile();
  return [...store.achievers].sort((a, b) => b.submittedAt - a.submittedAt);
}

export function sanitizePhotoUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return undefined;
    }
    return parsed.toString().slice(0, 500);
  } catch {
    return undefined;
  }
}

export function submitAchieverEntry(input: {
  displayName: string;
  photoUrl?: string;
  branch: string;
  semester: string;
  examPeriod: string;
  marksObtained: number;
  maxMarks: number;
  story?: string;
  consentGiven: boolean;
}): StoredAchiever {
  const store = ensureStoreFile();
  const percentage =
    Math.round((input.marksObtained / input.maxMarks) * 10000) / 100;

  const entry: StoredAchiever = {
    id: `ach-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    displayName: input.displayName.trim().slice(0, 80),
    photoUrl: input.photoUrl,
    branch: input.branch.trim().slice(0, 40),
    semester: input.semester.trim().slice(0, 20),
    examPeriod: input.examPeriod.trim().slice(0, 40),
    marksObtained: input.marksObtained,
    maxMarks: input.maxMarks,
    percentage,
    resultStatus: 'Passed',
    story: input.story?.trim() ? input.story.trim().slice(0, 400) : undefined,
    consentGiven: input.consentGiven,
    verificationStatus: 'pending',
    submittedAt: Date.now(),
  };

  store.achievers.unshift(entry);
  writeStoreFile(store);
  return entry;
}

export function verifyAchieverEntry(
  id: string,
  status: 'verified' | 'pending',
): StoredAchiever | null {
  const store = ensureStoreFile();
  const target = store.achievers.find((a) => a.id === id);
  if (!target) return null;
  target.verificationStatus = status;
  target.verifiedAt = status === 'verified' ? Date.now() : undefined;
  writeStoreFile(store);
  return target;
}

export function deleteAchieverEntry(id: string): boolean {
  const store = ensureStoreFile();
  const before = store.achievers.length;
  store.achievers = store.achievers.filter((a) => a.id !== id);
  if (store.achievers.length === before) return false;
  writeStoreFile(store);
  return true;
}
