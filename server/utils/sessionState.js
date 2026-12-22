const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const SESSION_COOKIE_NAME = 'omni_tune_sid';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const TEMP_DIR = path.join(__dirname, '..', 'temp');
const SESSION_STATE_FILE = path.join(TEMP_DIR, 'session-state.json');
const sessionStore = new Map();

if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

const parseCookieHeader = (cookieHeader = '') =>
  cookieHeader.split(';').reduce((record, part) => {
    const [rawKey, ...rawValueParts] = part.split('=');
    const key = rawKey?.trim();

    if (!key) {
      return record;
    }

    record[key] = decodeURIComponent(rawValueParts.join('=').trim());
    return record;
  }, {});

const createSessionId = () => {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return crypto.randomBytes(16).toString('hex');
};

const getCookieHeader = (sessionId) => {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  return [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ].join('; ');
};

const getExpiredCookieHeader = () =>
  [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ].join('; ');

const cleanupExpiredSessions = () => {
  const now = Date.now();
  let changed = false;

  for (const [sessionId, session] of sessionStore.entries()) {
    if (now - (session.updatedAt || session.createdAt || 0) > SESSION_TTL_MS) {
      sessionStore.delete(sessionId);
      changed = true;
    }
  }

  if (changed) {
    persistSessionStore();
  }
};

const touchSession = (session) => {
  session.updatedAt = Date.now();
  return session;
};

const createSessionRecord = () => ({
  bilibiliCookie: '',
  userInfo: null,
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const serializeSessionStore = () =>
  Array.from(sessionStore.entries())
    .filter(([, session]) => session && (session.bilibiliCookie || session.userInfo))
    .map(([sessionId, session]) => [
      sessionId,
      {
        bilibiliCookie: session.bilibiliCookie || '',
        userInfo: session.userInfo || null,
        createdAt: session.createdAt || Date.now(),
        updatedAt: session.updatedAt || Date.now(),
      },
    ]);

const persistSessionStore = () => {
  fs.writeFileSync(
    SESSION_STATE_FILE,
    JSON.stringify(serializeSessionStore(), null, 2),
    'utf8'
  );
};

const loadPersistedSessions = () => {
  if (!fs.existsSync(SESSION_STATE_FILE)) {
    return;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(SESSION_STATE_FILE, 'utf8'));
    if (!Array.isArray(parsed)) {
      return;
    }

    parsed.forEach((entry) => {
      const [sessionId, session] = Array.isArray(entry) ? entry : [];
      if (!sessionId || !session || typeof session !== 'object') {
        return;
      }

      sessionStore.set(sessionId, {
        ...createSessionRecord(),
        ...session,
      });
    });
  } catch {
  }
};

loadPersistedSessions();

const getSessionRecord = (sessionId) => {
  let session = sessionStore.get(sessionId);

  if (!session) {
    session = createSessionRecord();
    sessionStore.set(sessionId, session);
  }

  return touchSession(session);
};

const attachSessionState = (req, res, next) => {
  cleanupExpiredSessions();

  const cookies = parseCookieHeader(req.headers.cookie || '');
  const incomingSessionId = cookies[SESSION_COOKIE_NAME];
  const sessionId = incomingSessionId || createSessionId();
  const session = getSessionRecord(sessionId);

  if (!incomingSessionId) {
    res.setHeader('Set-Cookie', getCookieHeader(sessionId));
  }

  req.omniTuneSessionId = sessionId;
  req.omniTuneSession = session;
  next();
};

const getSessionBilibiliCookie = (req) => req?.omniTuneSession?.bilibiliCookie || '';

const setSessionBilibiliCookie = (req, res, cookie) => {
  const sessionId = req.omniTuneSessionId || createSessionId();
  const session = getSessionRecord(sessionId);
  session.bilibiliCookie = cookie || '';

  req.omniTuneSessionId = sessionId;
  req.omniTuneSession = session;
  res.setHeader('Set-Cookie', getCookieHeader(sessionId));
  persistSessionStore();

  return session;
};

const persistSessionState = (req) => {
  const sessionId = req?.omniTuneSessionId;
  const session = sessionId ? sessionStore.get(sessionId) : null;

  if (!sessionId || !session) {
    return;
  }

  if (!session.bilibiliCookie && !session.userInfo) {
    sessionStore.delete(sessionId);
  }

  persistSessionStore();
};

const clearSessionBilibiliCookie = (req, res) => {
  if (req.omniTuneSessionId) {
    sessionStore.delete(req.omniTuneSessionId);
  }

  req.omniTuneSessionId = null;
  req.omniTuneSession = createSessionRecord();
  res.setHeader('Set-Cookie', getExpiredCookieHeader());
  persistSessionStore();
};

module.exports = {
  SESSION_COOKIE_NAME,
  attachSessionState,
  clearSessionBilibiliCookie,
  getSessionBilibiliCookie,
  persistSessionState,
  setSessionBilibiliCookie,
};
