import crypto from 'node:crypto';
import { AppError, getDb } from '@/lib/db';

export const SESSION_COOKIE_NAME = 'homelab_session';

const SESSION_SIGNING_SALT = 'homelab-map::session-hmac::v1';
const MIN_MASTER_KEY_LENGTH = 16;
const MIN_PASSWORD_LENGTH = 8;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 5;

let cachedSigningSource = null;
let cachedSigningKey = null;

// In-memory brute-force tracker keyed by client IP
const loginAttempts = globalThis.__homelabLoginAttempts || new Map();
globalThis.__homelabLoginAttempts = loginAttempts;

function getSessionSigningKey() {
  const masterKey = process.env.HOMELAB_MASTER_KEY;
  if (!masterKey || typeof masterKey !== 'string' || masterKey.trim().length < MIN_MASTER_KEY_LENGTH) {
    throw new AppError(
      `Variable d'environnement HOMELAB_MASTER_KEY manquante ou trop courte (minimum ${MIN_MASTER_KEY_LENGTH} caractères requis).`,
      500
    );
  }
  if (cachedSigningSource === masterKey && cachedSigningKey) {
    return cachedSigningKey;
  }
  cachedSigningKey = crypto.scryptSync(masterKey, SESSION_SIGNING_SALT, 32);
  cachedSigningSource = masterKey;
  return cachedSigningKey;
}

function getSessionTtlSeconds() {
  const hours = Number(process.env.HOMELAB_SESSION_HOURS);
  if (Number.isFinite(hours) && hours >= 1 && hours <= 720) {
    return Math.round(hours * 3600);
  }
  return 24 * 3600; // 24 hours by default
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('base64url');
  const derived = crypto.scryptSync(password, salt, 64).toString('base64url');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordHash(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  const salt = parts[1];
  const expected = Buffer.from(parts[2], 'base64url');
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function timingSafeStringEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function getEnvCredentials() {
  const password = process.env.HOMELAB_ADMIN_PASSWORD || process.env.HOMELAB_AUTH_PASSWORD || '';
  if (!password.trim()) return null;
  const username = (process.env.HOMELAB_ADMIN_USER || process.env.HOMELAB_AUTH_USER || 'admin').trim();
  return { username, password };
}

export function isSetupRequired() {
  if (getEnvCredentials()) return false;
  const db = getDb();
  const row = db.prepare('SELECT COUNT(*) AS count FROM auth_users').get();
  return !row || row.count === 0;
}

export function createInitialAdmin(username, password) {
  if (!isSetupRequired()) {
    throw new AppError('Un compte administrateur est déjà configuré.', 409);
  }
  const cleanUser = typeof username === 'string' ? username.trim() : '';
  if (cleanUser.length < 3 || cleanUser.length > 64) {
    throw new AppError("Le nom d'utilisateur doit contenir entre 3 et 64 caractères.", 400);
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new AppError(`Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`, 400);
  }

  const db = getDb();
  const id = `user-${crypto.randomUUID()}`;
  const password_hash = hashPassword(password);
  const created_at = new Date().toISOString();

  db.prepare(
    'INSERT INTO auth_users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)'
  ).run(id, cleanUser, password_hash, created_at);

  return { id, username: cleanUser };
}

export function isEnvPasswordManaged() {
  return !!getEnvCredentials();
}

export function changeUserPassword(username, currentPassword, newPassword) {
  if (isEnvPasswordManaged()) {
    throw new AppError(
      "Le mot de passe est défini via la variable d'environnement HOMELAB_ADMIN_PASSWORD. Modifiez-la dans votre configuration serveur.",
      400
    );
  }

  if (typeof currentPassword !== 'string' || !currentPassword) {
    throw new AppError('Le mot de passe actuel est requis.', 400);
  }
  if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new AppError(
      `Le nouveau mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
      400
    );
  }
  if (currentPassword === newPassword) {
    throw new AppError('Le nouveau mot de passe doit être différent de l’actuel.', 400);
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, username, password_hash FROM auth_users WHERE LOWER(username) = LOWER(?)')
    .get(username);

  if (!row) {
    throw new AppError('Compte utilisateur introuvable.', 404);
  }
  if (!verifyPasswordHash(currentPassword, row.password_hash)) {
    throw new AppError('Mot de passe actuel incorrect.', 401);
  }

  const nextHash = hashPassword(newPassword);
  db.prepare('UPDATE auth_users SET password_hash = ? WHERE id = ?').run(nextHash, row.id);
  return { updated: true, username: row.username };
}

export function authenticateCredentials(username, password) {
  const cleanUser = typeof username === 'string' ? username.trim() : '';
  if (!cleanUser || typeof password !== 'string' || !password) {
    return null;
  }

  // 1. Check ENV-configured admin account if defined
  const envCreds = getEnvCredentials();
  if (envCreds) {
    const userOk = timingSafeStringEqual(cleanUser.toLowerCase(), envCreds.username.toLowerCase());
    const passOk = timingSafeStringEqual(password, envCreds.password);
    if (userOk && passOk) {
      return { username: envCreds.username };
    }
  }

  // 2. Check SQLite auth_users table
  const db = getDb();
  const row = db
    .prepare('SELECT id, username, password_hash FROM auth_users WHERE LOWER(username) = LOWER(?)')
    .get(cleanUser);

  if (!row) return null;
  if (!verifyPasswordHash(password, row.password_hash)) return null;

  return { id: row.id, username: row.username };
}

export function signSessionToken(username) {
  const key = getSessionSigningKey();
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    sub: username,
    iat: now,
    exp: now + getSessionTtlSeconds(),
    nonce: crypto.randomBytes(8).toString('base64url'),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', key)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const key = getSessionSigningKey();
  const expectedSig = crypto
    .createHmac('sha256', key)
    .update(encodedPayload)
    .digest();

  let providedSig;
  try {
    providedSig = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }

  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (!payload?.sub || typeof payload.exp !== 'number' || payload.exp <= now) {
      return null;
    }
    return { username: payload.sub, exp: payload.exp };
  } catch {
    return null;
  }
}

export function getSessionFromRequest(request) {
  const token = request.cookies?.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function requireAuth(request) {
  // Always ensure DB / master key is initialized & valid first
  getSessionSigningKey();

  const session = getSessionFromRequest(request);
  if (!session) {
    throw new AppError('Authentification requise. Veuillez vous connecter.', 401);
  }
  return session;
}

export function buildSessionCookieOptions(request) {
  const forwardedProto = request.headers.get('x-forwarded-proto') || '';
  const isHttps =
    process.env.HOMELAB_COOKIE_SECURE === 'true' ||
    forwardedProto.split(',')[0].trim().toLowerCase() === 'https' ||
    request.url.startsWith('https://');

  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: getSessionTtlSeconds(),
  };
}

export function getClientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip') || 'local';
}

export function checkLoginRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry) return;
  if (now > entry.resetAt) {
    loginAttempts.delete(ip);
    return;
  }
  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    const remainingMin = Math.max(1, Math.ceil((entry.resetAt - now) / 60000));
    throw new AppError(
      `Trop de tentatives de connexion échouées. Réessayez dans ${remainingMin} minute(s).`,
      429
    );
  }
}

export function recordFailedLogin(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearFailedLogins(ip) {
  loginAttempts.delete(ip);
}
