const { URL } = require('url');

const getHeaderValue = (value) => {
  if (!value || typeof value !== 'string') {
    return '';
  }

  return value
    .split(',')[0]
    .trim();
};

const getRequestBaseUrl = (req) => {
  const protocol = getHeaderValue(req.get('x-forwarded-proto')) || req.protocol || 'http';
  const host = getHeaderValue(req.get('x-forwarded-host')) || req.get('host');

  return `${protocol}://${host}`;
};

const rewriteLocalDownloadUrl = (url, baseUrl) => {
  if (!url || typeof url !== 'string') {
    return url;
  }

  if (url.startsWith('/downloads/')) {
    return `${baseUrl}${url}`;
  }

  try {
    const parsed = new URL(url);

    if (!parsed.pathname.startsWith('/downloads/')) {
      return url;
    }

    return `${baseUrl}${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
};

const buildDownloadStreamUrl = (taskId, baseUrl) => {
  if (!taskId || !baseUrl) {
    return '';
  }

  return `${baseUrl}/api/download/stream/${encodeURIComponent(taskId)}`;
};

const normalizeDownloadTask = (task, baseUrl) => {
  if (!task || typeof task !== 'object') {
    return task;
  }

  const normalized = {
    ...task,
    publicBaseUrl: baseUrl,
  };

  if (normalized.id && (normalized.filename || normalized.savePath || normalized.status === 'completed')) {
    normalized.downloadUrl = buildDownloadStreamUrl(normalized.id, baseUrl);
  } else if (typeof normalized.downloadUrl === 'string') {
    normalized.downloadUrl = rewriteLocalDownloadUrl(normalized.downloadUrl, baseUrl);
  }

  if (typeof normalized.audioUrl === 'string') {
    normalized.audioUrl = rewriteLocalDownloadUrl(normalized.audioUrl, baseUrl);
  }

  return normalized;
};

const normalizeDownloadTasks = (tasks, baseUrl) => {
  if (!Array.isArray(tasks)) {
    return [];
  }

  return tasks.map((task) => normalizeDownloadTask(task, baseUrl));
};

module.exports = {
  getRequestBaseUrl,
  normalizeDownloadTask,
  normalizeDownloadTasks,
};
