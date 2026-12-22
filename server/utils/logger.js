const LOG_LEVELS = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
};

const normalizeLevel = (level) => {
  if (!level) {
    return null;
  }

  const normalized = String(level).toLowerCase();
  return Object.hasOwn(LOG_LEVELS, normalized) ? normalized : null;
};

const isDebugEnabled = ['1', 'true', 'yes', 'on'].includes(
  String(process.env.DEBUG || '').toLowerCase()
);

const currentLevel =
  normalizeLevel(process.env.LOG_LEVEL) || (isDebugEnabled ? 'debug' : 'info');

const shouldLog = (level) => LOG_LEVELS[level] <= LOG_LEVELS[currentLevel];

const write = (level, args) => {
  if (!shouldLog(level)) {
    return;
  }

  const method = level === 'debug' ? 'log' : level;
  console[method](...args);
};

module.exports = {
  debug: (...args) => write('debug', args),
  info: (...args) => write('info', args),
  warn: (...args) => write('warn', args),
  error: (...args) => write('error', args),
};
