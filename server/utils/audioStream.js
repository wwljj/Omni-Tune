const fs = require('fs');
const path = require('path');

const AUDIO_MIME_TYPES = {
  '.mp3': 'audio/mpeg',
  '.aac': 'audio/aac',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.webm': 'audio/webm',
  '.m4s': 'audio/mp4',
};

const normalizeAudioMimeType = (filePath = '', fallbackType = '') => {
  const extension = path.extname(String(filePath || '')).toLowerCase();
  const normalizedFallback = String(fallbackType || '').toLowerCase();

  if (extension && AUDIO_MIME_TYPES[extension]) {
    return AUDIO_MIME_TYPES[extension];
  }

  if (
    normalizedFallback === 'application/octet-stream' ||
    normalizedFallback === 'binary/octet-stream'
  ) {
    return 'audio/mpeg';
  }

  if (normalizedFallback === 'video/mp4') {
    return 'audio/mp4';
  }

  return fallbackType || 'audio/mpeg';
};

const applyCommonAudioResponseHeaders = (req, res, contentType, fileSize, cacheControl) => {
  const requestOrigin = String(req?.headers?.origin || '').trim();

  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', cacheControl || 'private, max-age=3600, no-transform');
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Access-Control-Allow-Origin', requestOrigin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length');
  if (requestOrigin) {
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Vary', 'Origin, Range');

  if (Number.isFinite(fileSize) && fileSize >= 0) {
    res.setHeader('Content-Length', fileSize);
  }
};

const resolveByteRange = (rangeHeader, fileSize) => {
  if (!rangeHeader || !fileSize) {
    return null;
  }

  const match = /^bytes=(\d*)-(\d*)$/i.exec(String(rangeHeader).trim());
  if (!match) {
    return { invalid: true };
  }

  const rawStart = match[1];
  const rawEnd = match[2];

  if (rawStart === '' && rawEnd === '') {
    return { invalid: true };
  }

  let start;
  let end;

  if (rawStart === '') {
    const suffixLength = Number(rawEnd);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return { invalid: true };
    }

    start = Math.max(fileSize - suffixLength, 0);
    end = fileSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === '' ? fileSize - 1 : Number(rawEnd);
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end < 0 ||
    start > end ||
    start >= fileSize
  ) {
    return { invalid: true };
  }

  end = Math.min(end, fileSize - 1);

  return {
    start,
    end,
    length: end - start + 1,
  };
};

const streamAudioFile = (req, res, filePath, options = {}) => {
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const contentType = normalizeAudioMimeType(filePath, options.contentType);
  const cacheControl = options.cacheControl || 'private, max-age=3600, no-transform';
  const byteRange = resolveByteRange(req.headers.range, fileSize);

  if (byteRange?.invalid) {
    res.status(416);
    res.setHeader('Content-Range', `bytes */${fileSize}`);
    res.end();
    return;
  }

  if (!byteRange) {
    applyCommonAudioResponseHeaders(req, res, contentType, fileSize, cacheControl);
    res.status(200);

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    req.on('close', () => {
      if (!res.writableEnded) {
        stream.destroy();
      }
    });
    stream.pipe(res);
    return;
  }

  applyCommonAudioResponseHeaders(req, res, contentType, byteRange.length, cacheControl);
  res.status(206);
  res.setHeader('Content-Range', `bytes ${byteRange.start}-${byteRange.end}/${fileSize}`);

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath, {
    start: byteRange.start,
    end: byteRange.end,
  });

  req.on('close', () => {
    if (!res.writableEnded) {
      stream.destroy();
    }
  });

  stream.pipe(res);
};

module.exports = {
  normalizeAudioMimeType,
  applyCommonAudioResponseHeaders,
  streamAudioFile,
};
