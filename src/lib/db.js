import crypto from 'node:crypto';
import path from 'node:path';
import Database from 'better-sqlite3';

export const NODE_TYPES = ['HOST', 'VM', 'LXC', 'ROUTER', 'STORAGE', 'SERVICE'];
export const SUPPORTED_LANGUAGES = ['fr', 'en', 'es', 'de', 'it', 'pt'];

const CRYPTO_VERSION = 'v1';
const SCRYPT_SALT = 'homelab-map::aes-256-gcm::v1';
const MIN_MASTER_KEY_LENGTH = 16;

let cachedKeySource = null;
let cachedDerivedKey = null;

export class AppError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.name = 'AppError';
    this.status = status;
  }
}

/**
 * Validates HOMELAB_MASTER_KEY (mandatory, >= 16 chars) and derives a 32-byte AES-256 key via scryptSync.
 */
function getDerivedMasterKey() {
  const masterKey = process.env.HOMELAB_MASTER_KEY;
  if (!masterKey || typeof masterKey !== 'string' || masterKey.trim().length < MIN_MASTER_KEY_LENGTH) {
    throw new AppError(
      `Variable d'environnement HOMELAB_MASTER_KEY manquante ou trop courte (minimum ${MIN_MASTER_KEY_LENGTH} caractères requis).`,
      500
    );
  }

  if (cachedKeySource === masterKey && cachedDerivedKey) {
    return cachedDerivedKey;
  }

  cachedDerivedKey = crypto.scryptSync(masterKey, SCRYPT_SALT, 32);
  cachedKeySource = masterKey;
  return cachedDerivedKey;
}

export function normalizeCredentials(credentials) {
  if (!Array.isArray(credentials)) return [];
  return credentials.map((item) => ({
    id: typeof item?.id === 'string' && item.id.trim() ? item.id.trim() : crypto.randomUUID(),
    username: typeof item?.username === 'string' ? item.username : '',
    secret: typeof item?.secret === 'string' ? item.secret : '',
  }));
}

export function encryptCredentials(credentials) {
  const key = getDerivedMasterKey();
  const normalized = normalizeCredentials(credentials);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(normalized);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    CRYPTO_VERSION,
    iv.toString('base64'),
    authTag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
}

export function decryptCredentials(encryptedPayload) {
  if (!encryptedPayload || typeof encryptedPayload !== 'string') {
    return [];
  }

  const key = getDerivedMasterKey();
  const parts = encryptedPayload.split(':');
  if (parts.length !== 4 || parts[0] !== CRYPTO_VERSION) {
    throw new AppError('Format de données chiffrées invalide dans credentials_enc.', 500);
  }

  try {
    const iv = Buffer.from(parts[1], 'base64');
    const authTag = Buffer.from(parts[2], 'base64');
    const ciphertext = Buffer.from(parts[3], 'base64');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted);
    return normalizeCredentials(parsed);
  } catch {
    throw new AppError(
      'Impossible de déchiffrer les identifiants. Vérifiez que HOMELAB_MASTER_KEY correspond à celle utilisée lors du chiffrement.',
      500
    );
  }
}

function getDbPath() {
  if (process.env.HOMELAB_DB_PATH && process.env.HOMELAB_DB_PATH.trim()) {
    return path.resolve(process.env.HOMELAB_DB_PATH.trim());
  }
  return path.join(process.cwd(), 'homelab.db');
}

export function getDb() {
  // Always ensure HOMELAB_MASTER_KEY is valid before opening/using the DB
  getDerivedMasterKey();

  const dbPath = getDbPath();
  if (globalThis.__homelabMapDb && globalThis.__homelabMapDbPath === dbPath) {
    return globalThis.__homelabMapDb;
  }

  if (globalThis.__homelabMapDb) {
    try {
      globalThis.__homelabMapDb.close();
    } catch {
      // ignore close errors when switching DB path
    }
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS nodes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'VM',
      ip TEXT NOT NULL DEFAULT '',
      vlan TEXT NOT NULL DEFAULT '',
      x REAL NOT NULL DEFAULT 100,
      y REAL NOT NULL DEFAULT 100,
      notes TEXT NOT NULL DEFAULT '',
      credentials_enc TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS edges (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      target TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT 'LAN',
      FOREIGN KEY (source) REFERENCES nodes(id) ON DELETE CASCADE,
      FOREIGN KEY (target) REFERENCES nodes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS auth_users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  globalThis.__homelabMapDb = db;
  globalThis.__homelabMapDbPath = dbPath;
  return db;
}

export function getStoredLanguage() {
  const db = getDb();
  const row = db.prepare("SELECT value FROM app_settings WHERE key = 'language'").get();
  if (row && SUPPORTED_LANGUAGES.includes(row.value)) {
    return row.value;
  }
  return null;
}

export function setStoredLanguage(lang) {
  const normalized = typeof lang === 'string' ? lang.trim().toLowerCase() : '';
  if (!SUPPORTED_LANGUAGES.includes(normalized)) {
    throw new AppError(`Langue non supportée : ${lang}`, 400);
  }
  const db = getDb();
  db.prepare(`
    INSERT INTO app_settings (key, value)
    VALUES ('language', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(normalized);
  return normalized;
}

function hydrateNodeRow(row) {
  return {
    id: row.id,
    name: row.name,
    type: NODE_TYPES.includes(row.type) ? row.type : 'VM',
    ip: row.ip ?? '',
    vlan: row.vlan ?? '',
    x: Number(row.x ?? 100),
    y: Number(row.y ?? 100),
    notes: row.notes ?? '',
    credentials: decryptCredentials(row.credentials_enc),
  };
}

function sanitizeNodeType(type) {
  const upper = typeof type === 'string' ? type.trim().toUpperCase() : 'VM';
  return NODE_TYPES.includes(upper) ? upper : 'VM';
}

export function getMapData() {
  const db = getDb();
  const nodeRows = db.prepare('SELECT * FROM nodes ORDER BY rowid ASC').all();
  const edgeRows = db.prepare('SELECT * FROM edges ORDER BY rowid ASC').all();

  return {
    nodes: nodeRows.map(hydrateNodeRow),
    edges: edgeRows.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.label ?? 'LAN',
    })),
  };
}

export function upsertNode(payload) {
  const db = getDb();
  const id = typeof payload?.id === 'string' && payload.id.trim() ? payload.id.trim() : `node-${crypto.randomUUID()}`;
  const name = typeof payload?.name === 'string' && payload.name.trim() ? payload.name.trim() : 'Nouveau nœud';
  const type = sanitizeNodeType(payload?.type);
  const ip = typeof payload?.ip === 'string' ? payload.ip.trim() : '';
  const vlan = typeof payload?.vlan === 'string' ? payload.vlan.trim() : '';
  const x = Number.isFinite(Number(payload?.x)) ? Math.round(Number(payload.x)) : 160;
  const y = Number.isFinite(Number(payload?.y)) ? Math.round(Number(payload.y)) : 160;
  const notes = typeof payload?.notes === 'string' ? payload.notes : '';
  const credentials = normalizeCredentials(payload?.credentials);
  const credentials_enc = encryptCredentials(credentials);

  db.prepare(`
    INSERT INTO nodes (id, name, type, ip, vlan, x, y, notes, credentials_enc)
    VALUES (@id, @name, @type, @ip, @vlan, @x, @y, @notes, @credentials_enc)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      type = excluded.type,
      ip = excluded.ip,
      vlan = excluded.vlan,
      x = excluded.x,
      y = excluded.y,
      notes = excluded.notes,
      credentials_enc = excluded.credentials_enc
  `).run({ id, name, type, ip, vlan, x, y, notes, credentials_enc });

  const saved = db.prepare('SELECT * FROM nodes WHERE id = ?').get(id);
  return hydrateNodeRow(saved);
}

export function updateNodePosition(id, x, y) {
  const db = getDb();
  const nx = Number(x);
  const ny = Number(y);
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
    throw new AppError('Coordonnées x et y invalides.', 400);
  }

  const result = db
    .prepare('UPDATE nodes SET x = ?, y = ? WHERE id = ?')
    .run(Math.round(nx), Math.round(ny), id);

  if (result.changes === 0) {
    throw new AppError('Nœud introuvable.', 404);
  }

  return { id, x: Math.round(nx), y: Math.round(ny) };
}

export function deleteNodeById(id) {
  const db = getDb();
  const tx = db.transaction((nodeId) => {
    const existing = db.prepare('SELECT id FROM nodes WHERE id = ?').get(nodeId);
    if (!existing) {
      throw new AppError('Nœud introuvable.', 404);
    }
    db.prepare('DELETE FROM edges WHERE source = ? OR target = ?').run(nodeId, nodeId);
    db.prepare('DELETE FROM nodes WHERE id = ?').run(nodeId);
  });

  tx(id);
  return { deleted: true, id };
}

export function upsertEdge(payload) {
  const db = getDb();
  const source = typeof payload?.source === 'string' ? payload.source.trim() : '';
  const target = typeof payload?.target === 'string' ? payload.target.trim() : '';
  const label = typeof payload?.label === 'string' && payload.label.trim() ? payload.label.trim() : 'LAN';

  if (!source || !target) {
    throw new AppError('Les champs source et target sont requis.', 400);
  }
  if (source === target) {
    throw new AppError('Un nœud ne peut pas être relié à lui-même.', 400);
  }

  const srcExists = db.prepare('SELECT id FROM nodes WHERE id = ?').get(source);
  const tgtExists = db.prepare('SELECT id FROM nodes WHERE id = ?').get(target);
  if (!srcExists || !tgtExists) {
    throw new AppError('Un des nœuds spécifiés est introuvable.', 404);
  }

  let id = typeof payload?.id === 'string' && payload.id.trim() ? payload.id.trim() : null;

  // If no explicit ID, check if a link already exists between these two nodes (either direction)
  if (!id) {
    const existingPair = db
      .prepare('SELECT id FROM edges WHERE (source = ? AND target = ?) OR (source = ? AND target = ?)')
      .get(source, target, target, source);
    if (existingPair) {
      id = existingPair.id;
    } else {
      id = `edge-${crypto.randomUUID()}`;
    }
  }

  db.prepare(`
    INSERT INTO edges (id, source, target, label)
    VALUES (@id, @source, @target, @label)
    ON CONFLICT(id) DO UPDATE SET
      source = excluded.source,
      target = excluded.target,
      label = excluded.label
  `).run({ id, source, target, label });

  return db.prepare('SELECT * FROM edges WHERE id = ?').get(id);
}

export function deleteEdgeById(id) {
  const db = getDb();
  const result = db.prepare('DELETE FROM edges WHERE id = ?').run(id);
  if (result.changes === 0) {
    throw new AppError('Liaison introuvable.', 404);
  }
  return { deleted: true, id };
}

export function exportMapData() {
  const { nodes, edges } = getMapData();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    nodes,
    edges,
  };
}

export function importMapData(payload) {
  const db = getDb();
  if (!payload || !Array.isArray(payload.nodes) || !Array.isArray(payload.edges)) {
    throw new AppError('Format JSON invalide : tableaux "nodes" et "edges" attendus.', 400);
  }

  const insertNode = db.prepare(`
    INSERT INTO nodes (id, name, type, ip, vlan, x, y, notes, credentials_enc)
    VALUES (@id, @name, @type, @ip, @vlan, @x, @y, @notes, @credentials_enc)
  `);

  const insertEdge = db.prepare(`
    INSERT INTO edges (id, source, target, label)
    VALUES (@id, @source, @target, @label)
  `);

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM edges').run();
    db.prepare('DELETE FROM nodes').run();

    const validNodeIds = new Set();

    for (const rawNode of payload.nodes) {
      const id =
        typeof rawNode?.id === 'string' && rawNode.id.trim()
          ? rawNode.id.trim()
          : `node-${crypto.randomUUID()}`;

      if (validNodeIds.has(id)) continue;
      validNodeIds.add(id);

      const credentials = normalizeCredentials(rawNode?.credentials);
      insertNode.run({
        id,
        name: typeof rawNode?.name === 'string' && rawNode.name.trim() ? rawNode.name.trim() : 'Sans nom',
        type: sanitizeNodeType(rawNode?.type),
        ip: typeof rawNode?.ip === 'string' ? rawNode.ip.trim() : '',
        vlan: typeof rawNode?.vlan === 'string' ? rawNode.vlan.trim() : '',
        x: Number.isFinite(Number(rawNode?.x)) ? Math.round(Number(rawNode.x)) : 120,
        y: Number.isFinite(Number(rawNode?.y)) ? Math.round(Number(rawNode.y)) : 120,
        notes: typeof rawNode?.notes === 'string' ? rawNode.notes : '',
        credentials_enc: encryptCredentials(credentials),
      });
    }

    const seenEdgeIds = new Set();
    for (const rawEdge of payload.edges) {
      const source = typeof rawEdge?.source === 'string' ? rawEdge.source.trim() : '';
      const target = typeof rawEdge?.target === 'string' ? rawEdge.target.trim() : '';
      if (!source || !target || source === target) continue;
      if (!validNodeIds.has(source) || !validNodeIds.has(target)) continue;

      const id =
        typeof rawEdge?.id === 'string' && rawEdge.id.trim() && !seenEdgeIds.has(rawEdge.id.trim())
          ? rawEdge.id.trim()
          : `edge-${crypto.randomUUID()}`;
      seenEdgeIds.add(id);

      insertEdge.run({
        id,
        source,
        target,
        label: typeof rawEdge?.label === 'string' && rawEdge.label.trim() ? rawEdge.label.trim() : 'LAN',
      });
    }
  });

  tx();
  return getMapData();
}
