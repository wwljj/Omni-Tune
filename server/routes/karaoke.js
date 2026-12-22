const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const logger = require('../utils/logger');
const { getRequestBaseUrl } = require('../utils/publicBaseUrl');
const { resolveAuthorizedUserId } = require('../utils/requestUser');

let ffmpegPath = null;
try {
  ffmpegPath = require('ffmpeg-static');
} catch {
  ffmpegPath = null;
}

const router = express.Router();

const DOWNLOAD_DIR = path.join(__dirname, '../downloads');
const KARAOKE_DIR = path.join(DOWNLOAD_DIR, 'karaoke');
const TEMP_DIR = path.join(__dirname, '../temp');
const KARAOKE_WORK_DIR = path.join(TEMP_DIR, 'karaoke-work');
const DOWNLOAD_STATE_FILE = path.join(TEMP_DIR, 'download-state.json');
const KARAOKE_STATE_FILE = path.join(TEMP_DIR, 'karaoke-state.json');
const DEMUCS_SCRIPT_PATH = path.join(__dirname, '../scripts/run_demucs.py');
const DEFAULT_CODEX_PYTHON_PATH = path.join(
  os.homedir(),
  '.cache',
  'codex-runtimes',
  'codex-primary-runtime',
  'dependencies',
  'python',
  process.platform === 'win32' ? 'python.exe' : 'python'
);
const DEFAULT_DEMUCS_LIB_DIR = path.join(
  os.homedir(),
  '.cache',
  'omni-tune-karaoke-python'
);
const DEMUCS_MODEL = process.env.KARAOKE_DEMUCS_MODEL || 'htdemucs';
const MAX_CONCURRENT_GENERATIONS = 1;
const PROVIDER_CACHE_TTL_MS = 30 * 1000;

[KARAOKE_DIR, TEMP_DIR, KARAOKE_WORK_DIR].forEach((directory) => {
  if (!fs.existsSync(directory)) {
    fs.mkdirSync(directory, { recursive: true });
  }
});

const karaokeTasks = new Map();
const pitchTemplateCache = new Map();
let currentGenerations = 0;
let providerStateCache = {
  expiresAt: 0,
  value: null,
};
const DEFAULT_PITCH_CONTOUR = [0, 2, 4, 5, 7, 5, 4, 2, 0, -1, 2, 4];

const isPathInside = (rootPath, targetPath) => {
  const relative = path.relative(rootPath, targetPath);
  return (
    relative === '' ||
    (!relative.startsWith('..') && !path.isAbsolute(relative))
  );
};

const ensureDirectoryInside = (rootPath, targetPath, { create = true } = {}) => {
  const resolvedRoot = path.resolve(rootPath);
  const resolvedTarget = path.resolve(targetPath);

  if (!isPathInside(resolvedRoot, resolvedTarget)) {
    throw new Error('目录路径非法');
  }

  if (create) {
    fs.mkdirSync(resolvedTarget, { recursive: true });
  }

  return resolvedTarget;
};

const ensureSafeTaskDirectory = (downloadTaskId) => {
  return ensureDirectoryInside(KARAOKE_DIR, path.join(KARAOKE_DIR, downloadTaskId));
};

const createGenerationWorkDirectory = (downloadTaskId) => {
  const suffix = `${downloadTaskId}-${Date.now()}`;
  return ensureDirectoryInside(KARAOKE_WORK_DIR, path.join(KARAOKE_WORK_DIR, suffix));
};

const safeRemovePath = (targetPath, rootPath) => {
  if (!targetPath || !fs.existsSync(targetPath)) {
    return;
  }

  const resolvedRoot = path.resolve(rootPath);
  const resolvedTarget = path.resolve(targetPath);
  if (!isPathInside(resolvedRoot, resolvedTarget)) {
    throw new Error('尝试删除非法目录');
  }

  fs.rmSync(resolvedTarget, { recursive: true, force: true });
};

const getOutputPaths = (downloadTaskId, versionTag = '') => {
  const outputDir = ensureSafeTaskDirectory(downloadTaskId);
  const normalizedVersionTag = versionTag ? `-${String(versionTag)}` : '';

  return {
    outputDir,
    instrumentalPath: path.join(
      outputDir,
      `instrumental${normalizedVersionTag}.m4a`
    ),
    vocalsPath: path.join(outputDir, `vocals${normalizedVersionTag}.m4a`),
    guidePath: path.join(outputDir, `guide${normalizedVersionTag}.m4a`),
    instrumentalUrl: `/downloads/karaoke/${encodeURIComponent(downloadTaskId)}/instrumental${normalizedVersionTag}.m4a`,
    vocalsUrl: `/downloads/karaoke/${encodeURIComponent(downloadTaskId)}/vocals${normalizedVersionTag}.m4a`,
    guideUrl: `/downloads/karaoke/${encodeURIComponent(downloadTaskId)}/guide${normalizedVersionTag}.m4a`,
  };
};

const resolveGuideAssetPaths = (assets = {}) => {
  const guidePath =
    assets.guidePath ||
    (assets.instrumentalPath
      ? assets.instrumentalPath.replace(/instrumental/i, 'guide')
      : '');
  const guideUrl =
    assets.guideUrl ||
    (assets.instrumentalUrl
      ? assets.instrumentalUrl.replace(/instrumental/i, 'guide')
      : '');

  return {
    guidePath,
    guideUrl,
  };
};

const completeTaskAssetPaths = (
  downloadTaskId,
  assets = {},
  versionTag = ''
) => {
  const fallbackAssets = getOutputPaths(downloadTaskId, versionTag);
  const mergedAssets = {
    ...fallbackAssets,
    ...(assets || {}),
  };
  const guideAssets = resolveGuideAssetPaths(mergedAssets);

  return {
    outputDir: mergedAssets.outputDir || fallbackAssets.outputDir,
    instrumentalPath:
      mergedAssets.instrumentalPath || fallbackAssets.instrumentalPath,
    vocalsPath: mergedAssets.vocalsPath || fallbackAssets.vocalsPath,
    guidePath: guideAssets.guidePath || fallbackAssets.guidePath,
    instrumentalUrl:
      mergedAssets.instrumentalUrl || fallbackAssets.instrumentalUrl,
    vocalsUrl: mergedAssets.vocalsUrl || fallbackAssets.vocalsUrl,
    guideUrl: guideAssets.guideUrl || fallbackAssets.guideUrl,
  };
};

const persistKaraokeTasks = () => {
  fs.writeFileSync(
    KARAOKE_STATE_FILE,
    JSON.stringify(Array.from(karaokeTasks.values()), null, 2),
    'utf8'
  );
};

const loadPersistedKaraokeTasks = () => {
  if (!fs.existsSync(KARAOKE_STATE_FILE)) {
    return;
  }

  try {
    const raw = fs.readFileSync(KARAOKE_STATE_FILE, 'utf8');
    const tasks = JSON.parse(raw);

    if (!Array.isArray(tasks)) {
      return;
    }

    tasks.forEach((task) => {
      if (!task || typeof task.downloadTaskId !== 'string') {
        return;
      }

      const normalizedTask = { ...task };
      if (normalizedTask.assets) {
        normalizedTask.assets = completeTaskAssetPaths(
          normalizedTask.downloadTaskId,
          normalizedTask.assets
        );
      }
      if (
        normalizedTask.status === 'waiting' ||
        normalizedTask.status === 'processing'
      ) {
        normalizedTask.status = 'failed';
        normalizedTask.error = '服务重启后生成任务已中断，请重新生成';
        normalizedTask.message = '服务重启后生成任务已中断，请重新生成';
      }

      karaokeTasks.set(normalizedTask.downloadTaskId, normalizedTask);
    });
  } catch (error) {
    logger.error('加载伴奏任务状态失败:', error.message);
  }
};

const updateKaraokeTask = (downloadTaskId, updates) => {
  const currentTask = karaokeTasks.get(downloadTaskId);
  if (!currentTask) {
    return null;
  }

  const nextTask = {
    ...currentTask,
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  karaokeTasks.set(downloadTaskId, nextTask);
  persistKaraokeTasks();
  return nextTask;
};

const readDownloadTasks = () => {
  if (!fs.existsSync(DOWNLOAD_STATE_FILE)) {
    return [];
  }

  try {
    const raw = fs.readFileSync(DOWNLOAD_STATE_FILE, 'utf8');
    const tasks = JSON.parse(raw);
    return Array.isArray(tasks) ? tasks : [];
  } catch (error) {
    logger.error('读取下载任务状态失败:', error.message);
    return [];
  }
};

const getDownloadTask = (downloadTaskId) => {
  return readDownloadTasks().find((task) => task?.id === downloadTaskId) || null;
};

const isDownloadTaskVisibleToRequester = (task, req, userId = '') => {
  if (!task) {
    return false;
  }

  if (task.ownerUserId) {
    return task.ownerUserId === userId;
  }

  if (!task.ownerSessionId) {
    return true;
  }

  return task.ownerSessionId === req.omniTuneSessionId;
};

const isStemOutputReady = (task) => {
  if (!task?.assets?.instrumentalPath || !task?.assets?.vocalsPath) {
    return false;
  }

  return (
    fs.existsSync(task.assets.instrumentalPath) &&
    fs.existsSync(task.assets.vocalsPath)
  );
};

const normalizePublicUrl = (assetUrl, baseUrl) => {
  if (!assetUrl) {
    return assetUrl;
  }

  if (!baseUrl) {
    return assetUrl;
  }

  return `${baseUrl}${assetUrl}`;
};

const normalizeKaraokeTask = (task, baseUrl) => {
  if (!task || typeof task !== 'object') {
    return task;
  }

  const resolvedAssets = task.assets
    ? completeTaskAssetPaths(task.downloadTaskId, task.assets)
    : null;

  return {
    ...task,
    assets: resolvedAssets
      ? {
          ...resolvedAssets,
          instrumentalUrl: normalizePublicUrl(
            resolvedAssets.instrumentalUrl,
            baseUrl
          ),
          vocalsUrl: normalizePublicUrl(resolvedAssets.vocalsUrl, baseUrl),
          guideUrl: normalizePublicUrl(resolvedAssets.guideUrl, baseUrl),
        }
      : null,
  };
};

const toPublicProvider = (provider) => {
  if (!provider) {
    return null;
  }

  return {
    key: provider.key,
    label: provider.label,
    quality: provider.quality,
    message: provider.message || '',
    fallback: Boolean(provider.fallback),
    runtime: provider.runtime || '',
  };
};

const buildPythonEnv = () => {
  const env = { ...process.env };
  const pythonPathEntries = [];
  const pathKey =
    Object.keys(env).find((key) => key.toUpperCase() === 'PATH') || 'PATH';
  const pathEntries = [];
  const configuredLibDir =
    process.env.KARAOKE_PYTHON_LIB_DIR || DEFAULT_DEMUCS_LIB_DIR;

  if (configuredLibDir && fs.existsSync(configuredLibDir)) {
    pythonPathEntries.push(configuredLibDir);
  }

  if (ffmpegPath && fs.existsSync(ffmpegPath)) {
    pathEntries.push(path.dirname(ffmpegPath));
  }

  if (env.PYTHONPATH) {
    pythonPathEntries.push(env.PYTHONPATH);
  }

  if (env[pathKey]) {
    pathEntries.push(env[pathKey]);
  }

  if (pythonPathEntries.length > 0) {
    env.PYTHONPATH = pythonPathEntries.join(path.delimiter);
  }

  if (pathEntries.length > 0) {
    env[pathKey] = pathEntries.join(path.delimiter);
  }

  return env;
};

const runProcess = (
  command,
  args,
  { env, cwd, onStdout, onStderr } = {}
) => {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      windowsHide: true,
      env: env || process.env,
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout += text;
      if (onStdout) {
        onStdout(text);
      }
    });

    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderr += text;
      if (onStderr) {
        onStderr(text);
      }
    });

    child.on('error', (error) => {
      reject(error);
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }

      reject(new Error(stderr.trim() || stdout.trim() || `${command} exited with code ${code}`));
    });
  });
};

const getPythonCandidates = () => {
  const candidates = [];
  const seen = new Set();
  const configuredPath = process.env.KARAOKE_PYTHON_PATH;

  [
    configuredPath,
    fs.existsSync(DEFAULT_CODEX_PYTHON_PATH) ? DEFAULT_CODEX_PYTHON_PATH : '',
    'python',
    process.platform === 'win32' ? 'py' : '',
  ]
    .filter(Boolean)
    .forEach((command) => {
      const argsPrefix = command === 'py' ? ['-3'] : [];
      const key = `${command}::${argsPrefix.join(' ')}`;
      if (seen.has(key)) {
        return;
      }

      seen.add(key);
      candidates.push({
        command,
        argsPrefix,
      });
    });

  return candidates;
};

const probeDemucsProvider = async () => {
  if (!fs.existsSync(DEMUCS_SCRIPT_PATH)) {
    return null;
  }

  const env = buildPythonEnv();
  const candidates = getPythonCandidates();

  for (const candidate of candidates) {
    try {
      const result = await runProcess(
        candidate.command,
        [
          ...candidate.argsPrefix,
          '-c',
          'import demucs, sys; print(sys.executable)',
        ],
        { env }
      );

      return {
        key: 'demucs',
        label: 'Demucs 真分离',
        quality: 'model',
        fallback: false,
        command: candidate.command,
        argsPrefix: candidate.argsPrefix,
        runtime: result.stdout.trim() || candidate.command,
        model: DEMUCS_MODEL,
        message:
          '当前服务器已检测到 Demucs 真分离。首次生成会更慢，但人声与伴奏会比实验分离更独立。',
      };
    } catch {
    }
  }

  return null;
};

const getExperimentalProvider = () => {
  if (ffmpegPath && fs.existsSync(ffmpegPath)) {
    return {
      key: 'ffmpeg-midside',
      label: '实验分离回退',
      quality: 'experimental',
      fallback: true,
      runtime: 'ffmpeg-static',
      message:
        '当前还没检测到 Demucs，只能回退到实验分离。这会同时影响鼓点、贝斯和部分居中伴奏。',
    };
  }

  return null;
};

const getProviderState = async ({ force = false } = {}) => {
  if (!force && providerStateCache.value && providerStateCache.expiresAt > Date.now()) {
    return providerStateCache.value;
  }

  const demucsProvider = await probeDemucsProvider();
  const experimentalProvider = getExperimentalProvider();
  const availableProviders = [demucsProvider, experimentalProvider].filter(Boolean);
  const preferredProvider = demucsProvider || experimentalProvider || null;
  let message = '当前没有可用的伴奏生成引擎。';

  if (demucsProvider) {
    message = demucsProvider.message;
  } else if (experimentalProvider) {
    message = experimentalProvider.message;
  }

  const value = {
    preferredProvider,
    availableProviders,
    demucsAvailable: Boolean(demucsProvider),
    message,
  };

  providerStateCache = {
    value,
    expiresAt: Date.now() + PROVIDER_CACHE_TTL_MS,
  };

  return value;
};

const getPublicProviderState = async ({ force = false } = {}) => {
  const providerState = await getProviderState({ force });
  return {
    preferredProvider: toPublicProvider(providerState.preferredProvider),
    availableProviders: providerState.availableProviders.map(toPublicProvider),
    demucsAvailable: providerState.demucsAvailable,
    message: providerState.message,
  };
};

const normalizePitchTemplateNote = (note, fallbackIndex = 0) => {
  const start = Math.max(Number(note?.start ?? 0), 0);
  const duration = Math.max(Number(note?.duration ?? 0), 120);
  const targetMidi = Number.isFinite(Number(note?.targetMidi))
    ? Number(note.targetMidi)
    : null;
  const targetPitch = Number.isFinite(Number(note?.targetPitch))
    ? Number(note.targetPitch)
    : targetMidi != null
      ? 440 * 2 ** ((targetMidi - 69) / 12)
      : 0;

  return {
    id: String(note?.id || `note-${fallbackIndex + 1}`),
    start,
    duration,
    targetMidi:
      targetMidi != null
        ? Math.round(targetMidi * 1000) / 1000
        : targetPitch > 0
          ? Math.round((69 + 12 * Math.log2(targetPitch / 440)) * 1000) / 1000
          : 60,
    targetPitch:
      targetPitch > 0 ? Math.round(targetPitch * 1000) / 1000 : 261.626,
    text: String(note?.text || ''),
  };
};

const buildPitchTemplateCacheKey = ({
  trackId = '',
  title = '',
  artist = '',
  durationMs = 0,
  lyrics = [],
}) => {
  const lyricSignature = Array.isArray(lyrics)
    ? lyrics
        .map((line) => `${Number(line?.time ?? 0)}:${String(line?.text || '')}`)
        .join('|')
    : '';

  return JSON.stringify({
    trackId,
    title,
    artist,
    durationMs: Math.round(Number(durationMs) || 0),
    lyricSignature,
  });
};

const splitPitchUnits = (text = '') => {
  return Array.from(String(text))
    .map((item) => item.trim())
    .filter(
      (item) =>
        item &&
        !/^[,.;:!?，。！？、；：~\-—（）()《》<>“”"']$/.test(item)
    );
};

const buildPitchTemplateFromLyrics = ({
  trackId = '',
  title = '',
  artist = '',
  durationMs = 0,
  lyrics = [],
}) => {
  const normalizedLyrics = Array.isArray(lyrics)
    ? lyrics
        .map((line) => ({
          time: Math.max(Number(line?.time ?? 0), 0),
          text: String(line?.text || '').trim(),
        }))
        .filter((line) => line.text)
        .sort((a, b) => a.time - b.time)
    : [];

  const notes = [];

  normalizedLyrics.forEach((line, lineIndex) => {
    const nextLine = normalizedLyrics[lineIndex + 1];
    const fallbackEnd =
      line.time +
      Math.max(
        Math.min((Number(durationMs) || 0) - line.time, 4200),
        1800
      );
    const lineEnd = nextLine ? nextLine.time : fallbackEnd;
    const lineDuration = Math.max(lineEnd - line.time, 1200);
    const units = splitPitchUnits(line.text);
    const unitCount = Math.max(units.length, 1);
    const baseMidi = 55 + ((lineIndex % 5) * 2);

    for (let unitIndex = 0; unitIndex < unitCount; unitIndex += 1) {
      const offsetStart = Math.round((lineDuration / unitCount) * unitIndex);
      const offsetEnd = Math.round((lineDuration / unitCount) * (unitIndex + 1));
      const duration = Math.max(offsetEnd - offsetStart - 40, 160);
      const contour =
        DEFAULT_PITCH_CONTOUR[(lineIndex + unitIndex) % DEFAULT_PITCH_CONTOUR.length];
      const targetMidi = Math.min(
        Math.max(baseMidi + contour, 48),
        76
      );

      notes.push(
        normalizePitchTemplateNote(
          {
            id: `${trackId || title || 'track'}-${lineIndex + 1}-${unitIndex + 1}`,
            start: line.time + offsetStart,
            duration,
            targetMidi,
            text: units[unitIndex] || '',
          },
          notes.length
        )
      );
    }
  });

  return {
    id: String(trackId || title || `pitch-template-${Date.now()}`),
    title: String(title || ''),
    artist: String(artist || ''),
    durationMs: Math.max(Number(durationMs) || 0, 0),
    source: 'lyric-timed-fallback',
    generatedAt: new Date().toISOString(),
    notes,
  };
};

const runFfmpeg = (args) => {
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
    return Promise.reject(new Error('服务器缺少 ffmpeg 依赖'));
  }

  return runProcess(ffmpegPath, args);
};

const convertStemAsset = async (sourcePath, targetPath) => {
  await runFfmpeg([
    '-y',
    '-i',
    sourcePath,
    '-vn',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    targetPath,
  ]);
};

const createGuideMixAsset = async (
  instrumentalSourcePath,
  vocalsSourcePath,
  targetPath
) => {
  await runFfmpeg([
    '-y',
    '-i',
    instrumentalSourcePath,
    '-i',
    vocalsSourcePath,
    '-filter_complex',
    "[1:a]volume=0.22,highpass=f=165,lowpass=f=9000,acompressor=threshold=-22dB:ratio=3:attack=8:release=140:makeup=1.6[v];[0:a][v]amix=inputs=2:weights='1 1':normalize=0,alimiter=limit=0.98[a]",
    '-map',
    '[a]',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    targetPath,
  ]);
};

const findStemFile = (rootDir, stemName) => {
  const pendingDirs = [rootDir];
  const lowerStemName = `${stemName.toLowerCase()}.`;

  while (pendingDirs.length > 0) {
    const currentDir = pendingDirs.pop();
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });

    for (const entry of entries) {
      const entryPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        pendingDirs.push(entryPath);
        continue;
      }

      if (entry.isFile() && entry.name.toLowerCase().startsWith(lowerStemName)) {
        return entryPath;
      }
    }
  }

  return '';
};

const generateWithFfmpeg = async (downloadTaskId, sourcePath, outputPaths) => {
  const workDir = createGenerationWorkDirectory(downloadTaskId);
  const stagedInstrumentalPath = path.join(workDir, 'instrumental.m4a');
  const stagedVocalsPath = path.join(workDir, 'vocals.m4a');
  const stagedGuidePath = path.join(workDir, 'guide.m4a');

  try {
    updateKaraokeTask(downloadTaskId, {
      progress: 20,
      message: '当前未检测到 Demucs，已回退到实验分离伴奏轨...',
    });

    await runFfmpeg([
      '-y',
      '-i',
      sourcePath,
      '-vn',
      '-af',
      'pan=stereo|c0=FL-FR|c1=FR-FL,volume=1.8,alimiter=limit=0.95',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      stagedInstrumentalPath,
    ]);

    updateKaraokeTask(downloadTaskId, {
      progress: 72,
      message: '正在整理实验人声参考轨...',
    });

    await runFfmpeg([
      '-y',
      '-i',
      sourcePath,
      '-vn',
      '-af',
      'pan=stereo|c0=0.5*FL+0.5*FR|c1=0.5*FL+0.5*FR,volume=1.25,highpass=f=120,lowpass=f=8000',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      stagedVocalsPath,
    ]);

    updateKaraokeTask(downloadTaskId, {
      progress: 88,
      message: '正在整理轻和声导唱伴奏...',
    });

    await createGuideMixAsset(
      stagedInstrumentalPath,
      stagedVocalsPath,
      stagedGuidePath
    );

    fs.copyFileSync(stagedInstrumentalPath, outputPaths.instrumentalPath);
    fs.copyFileSync(stagedVocalsPath, outputPaths.vocalsPath);
    fs.copyFileSync(stagedGuidePath, outputPaths.guidePath);
    return outputPaths;
  } finally {
    safeRemovePath(workDir, KARAOKE_WORK_DIR);
  }
};

const generateWithDemucs = async (downloadTaskId, sourcePath, provider, outputPaths) => {
  const workDir = createGenerationWorkDirectory(downloadTaskId);

  try {
    updateKaraokeTask(downloadTaskId, {
      progress: 12,
      message: '正在启动 Demucs 真分离模型，首次运行可能需要下载权重。计算阶段长时间停在前段进度属于正常现象。',
    });

    let latestDemucsProgress = 0;
    const handleDemucsProgress = (textChunk) => {
      const matches = [...textChunk.matchAll(/(\d{1,3})%\|/g)];
      if (matches.length === 0) {
        return;
      }

      const progressPercent = Number(matches[matches.length - 1][1]);
      if (!Number.isFinite(progressPercent) || progressPercent <= latestDemucsProgress) {
        return;
      }

      latestDemucsProgress = progressPercent;
      updateKaraokeTask(downloadTaskId, {
        progress: Math.min(74, 12 + Math.round(progressPercent * 0.6)),
        message: `Demucs 真分离计算中 ${progressPercent}% ，当前歌曲会继续沿用旧音源直到新伴奏生成完成。`,
      });
    };

    const result = await runProcess(
      provider.command,
      [
        ...provider.argsPrefix,
        DEMUCS_SCRIPT_PATH,
        '--input',
        sourcePath,
        '--output',
        workDir,
        '--model',
        provider.model,
      ],
      {
        env: buildPythonEnv(),
        onStdout: handleDemucsProgress,
        onStderr: handleDemucsProgress,
      }
    );

    const lines = result.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const metadataLine = lines[lines.length - 1] || '{}';
    let metadata = null;

    try {
      metadata = JSON.parse(metadataLine);
    } catch {
      metadata = null;
    }

    const instrumentalSourcePath =
      metadata?.instrumentalPath || findStemFile(workDir, 'no_vocals');
    const vocalsSourcePath = metadata?.vocalsPath || findStemFile(workDir, 'vocals');

    if (!instrumentalSourcePath || !fs.existsSync(instrumentalSourcePath)) {
      throw new Error('Demucs 已运行，但没有找到 no_vocals 输出文件');
    }

    if (!vocalsSourcePath || !fs.existsSync(vocalsSourcePath)) {
      throw new Error('Demucs 已运行，但没有找到 vocals 输出文件');
    }

    updateKaraokeTask(downloadTaskId, {
      progress: 76,
      message: 'Demucs 已完成分离，正在整理伴奏缓存...',
    });

    const stagedInstrumentalPath = path.join(workDir, 'instrumental.m4a');
    const stagedVocalsPath = path.join(workDir, 'vocals.m4a');
    const stagedGuidePath = path.join(workDir, 'guide.m4a');

    await convertStemAsset(instrumentalSourcePath, stagedInstrumentalPath);

    updateKaraokeTask(downloadTaskId, {
      progress: 90,
      message: '正在整理人声参考轨...',
    });

    await convertStemAsset(vocalsSourcePath, stagedVocalsPath);

    updateKaraokeTask(downloadTaskId, {
      progress: 96,
      message: '正在生成轻和声导唱伴奏...',
    });

    await createGuideMixAsset(
      stagedInstrumentalPath,
      stagedVocalsPath,
      stagedGuidePath
    );
    fs.copyFileSync(stagedInstrumentalPath, outputPaths.instrumentalPath);
    fs.copyFileSync(stagedVocalsPath, outputPaths.vocalsPath);
    fs.copyFileSync(stagedGuidePath, outputPaths.guidePath);

    return outputPaths;
  } finally {
    safeRemovePath(workDir, KARAOKE_WORK_DIR);
  }
};

const ensureGuideAssetForTask = async (task, baseUrl) => {
  if (
    !task ||
    task.status !== 'completed' ||
    !task.assets?.instrumentalPath ||
    !task.assets?.vocalsPath ||
    !fs.existsSync(task.assets.instrumentalPath) ||
    !fs.existsSync(task.assets.vocalsPath)
  ) {
    return normalizeKaraokeTask(task, baseUrl);
  }

  const guideAssets = resolveGuideAssetPaths(task.assets);
  if (!guideAssets.guidePath || !guideAssets.guideUrl) {
    return normalizeKaraokeTask(task, baseUrl);
  }

  if (!fs.existsSync(guideAssets.guidePath)) {
    try {
      await createGuideMixAsset(
        task.assets.instrumentalPath,
        task.assets.vocalsPath,
        guideAssets.guidePath
      );
    } catch (error) {
      logger.error('补全轻和声导唱伴奏失败:', error.message);
      return normalizeKaraokeTask(task, baseUrl);
    }
  }

  const nextTask =
    updateKaraokeTask(task.downloadTaskId, {
      assets: {
        ...task.assets,
        guidePath: guideAssets.guidePath,
        guideUrl: guideAssets.guideUrl,
      },
    }) || {
      ...task,
      assets: {
        ...task.assets,
        guidePath: guideAssets.guidePath,
        guideUrl: guideAssets.guideUrl,
      },
    };

  return normalizeKaraokeTask(nextTask, baseUrl);
};

const processGenerationTask = async (downloadTaskId) => {
  const task = karaokeTasks.get(downloadTaskId);
  if (!task) {
    return;
  }

  currentGenerations += 1;

  try {
    const providerState = await getProviderState({ force: true });
    const provider = providerState.preferredProvider;

    if (!provider) {
      throw new Error('当前没有可用的伴奏生成引擎，请先准备 Demucs 或 ffmpeg 依赖');
    }

    const downloadTask = getDownloadTask(downloadTaskId);
    if (!downloadTask) {
      throw new Error('未找到对应的下载任务');
    }

    if (downloadTask.status !== 'completed' || !downloadTask.savePath) {
      throw new Error('当前歌曲尚未下载完成，暂时无法生成伴奏');
    }

    if (!fs.existsSync(downloadTask.savePath)) {
      throw new Error('下载文件不存在，请重新下载后再试');
    }

    updateKaraokeTask(downloadTaskId, {
      status: 'processing',
      progress: 8,
      error: '',
      message:
        provider.key === 'demucs'
          ? '正在准备 Demucs 真分离任务...'
          : '当前未检测到 Demucs，正在准备实验回退任务...',
      provider: provider.key,
      providerLabel: provider.label,
      quality: provider.quality,
      sourcePath: downloadTask.savePath,
      sourceUrl: downloadTask.downloadUrl || '',
      title: downloadTask.title || task.title,
      assets: completeTaskAssetPaths(downloadTaskId, task.assets),
    });

    const processingTask = karaokeTasks.get(downloadTaskId);
    const outputPaths = completeTaskAssetPaths(
      downloadTaskId,
      processingTask?.assets || task.assets
    );

    const outputs =
      provider.key === 'demucs'
        ? await generateWithDemucs(
            downloadTaskId,
            downloadTask.savePath,
            provider,
            outputPaths
          )
        : await generateWithFfmpeg(downloadTaskId, downloadTask.savePath, outputPaths);

    updateKaraokeTask(downloadTaskId, {
      status: 'completed',
      progress: 100,
      message:
        provider.key === 'demucs'
          ? 'Demucs 真分离已完成，可直接开唱'
          : '实验分离伴奏已生成，可先试听效果',
      completedAt: new Date().toISOString(),
      assets: {
        instrumentalPath: outputs.instrumentalPath,
        vocalsPath: outputs.vocalsPath,
        guidePath: outputs.guidePath,
        instrumentalUrl: outputs.instrumentalUrl,
        vocalsUrl: outputs.vocalsUrl,
        guideUrl: outputs.guideUrl,
      },
    });
  } catch (error) {
    logger.error('伴奏生成失败:', error.message);
    updateKaraokeTask(downloadTaskId, {
      status: 'failed',
      progress: 0,
      error: error.message,
      message: '伴奏生成失败，请稍后重试',
    });
  } finally {
    currentGenerations -= 1;
    processQueue();
  }
};

const processQueue = () => {
  if (currentGenerations >= MAX_CONCURRENT_GENERATIONS) {
    return;
  }

  const nextTask = Array.from(karaokeTasks.values()).find(
    (task) => task.status === 'waiting'
  );

  if (nextTask) {
    processGenerationTask(nextTask.downloadTaskId);
  }
};

loadPersistedKaraokeTasks();

router.get('/providers', async (req, res) => {
  res.json({
    success: true,
    providers: await getPublicProviderState({ force: true }),
  });
});

router.post('/pitch-template', async (req, res) => {
  const {
    trackId = '',
    title = '',
    artist = '',
    durationMs = 0,
    lyrics = [],
    notes = [],
  } = req.body || {};

  if (Array.isArray(notes) && notes.length > 0) {
    return res.json({
      success: true,
      data: {
        id: String(trackId || title || `pitch-template-${Date.now()}`),
        title: String(title || ''),
        artist: String(artist || ''),
        durationMs: Math.max(Number(durationMs) || 0, 0),
        source: 'client-template',
        generatedAt: new Date().toISOString(),
        notes: notes.map((note, index) => normalizePitchTemplateNote(note, index)),
      },
    });
  }

  if (!Array.isArray(lyrics) || lyrics.length === 0) {
    return res.json({
      success: false,
      message: '当前歌曲还没有歌词时间轴，暂时无法生成音准模板',
    });
  }

  const cacheKey = buildPitchTemplateCacheKey({
    trackId,
    title,
    artist,
    durationMs,
    lyrics,
  });

  if (pitchTemplateCache.has(cacheKey)) {
    return res.json({
      success: true,
      data: pitchTemplateCache.get(cacheKey),
    });
  }

  const template = buildPitchTemplateFromLyrics({
    trackId,
    title,
    artist,
    durationMs,
    lyrics,
  });

  pitchTemplateCache.set(cacheKey, template);

  res.json({
    success: true,
    data: template,
  });
});

router.get('/download/:downloadTaskId', async (req, res) => {
  const { downloadTaskId } = req.params;
  const requestUserId = resolveAuthorizedUserId(req, res);
  if (requestUserId === null) {
    return;
  }
  const downloadTask = getDownloadTask(downloadTaskId);
  if (!downloadTask || !isDownloadTaskVisibleToRequester(downloadTask, req, requestUserId)) {
    return res.json({
      success: false,
      message: '未找到对应的下载任务',
      data: null,
      providers: await getPublicProviderState(),
    });
  }
  const task = karaokeTasks.get(downloadTaskId);

  if (task && task.status === 'completed' && !isStemOutputReady(task)) {
    updateKaraokeTask(downloadTaskId, {
      status: 'failed',
      progress: 0,
      error: '伴奏文件已丢失，请重新生成',
      message: '伴奏文件已丢失，请重新生成',
    });
  }

  res.json({
    success: true,
    data: await ensureGuideAssetForTask(
      karaokeTasks.get(downloadTaskId) || null,
      getRequestBaseUrl(req)
    ),
    providers: await getPublicProviderState(),
  });
});

router.post('/download/:downloadTaskId/generate', async (req, res) => {
  const { downloadTaskId } = req.params;
  const { force = false } = req.body || {};
  const baseUrl = getRequestBaseUrl(req);
  const requestUserId = resolveAuthorizedUserId(req, res);
  if (requestUserId === null) {
    return;
  }
  const downloadTask = getDownloadTask(downloadTaskId);
  const providerState = await getProviderState({ force: true });

  if (!downloadTask || !isDownloadTaskVisibleToRequester(downloadTask, req, requestUserId)) {
    return res.json({
      success: false,
      message: '未找到对应的下载任务',
      providers: await getPublicProviderState(),
    });
  }

  if (downloadTask.status !== 'completed' || !downloadTask.savePath) {
    return res.json({
      success: false,
      message: '当前歌曲尚未下载完成，暂时无法生成伴奏',
      providers: await getPublicProviderState(),
    });
  }

  if (!fs.existsSync(downloadTask.savePath)) {
    return res.json({
      success: false,
      message: '下载文件不存在，请重新下载后再试',
      providers: await getPublicProviderState(),
    });
  }

  if (!providerState.preferredProvider) {
    return res.json({
      success: false,
      message: providerState.message,
      providers: await getPublicProviderState(),
    });
  }

  let task = karaokeTasks.get(downloadTaskId);
  const outputPaths = completeTaskAssetPaths(downloadTaskId, {}, Date.now());
  const outputReady = task && isStemOutputReady(task);

  if (task && task.status === 'processing' && !force) {
    return res.json({
      success: true,
      data: normalizeKaraokeTask(task, baseUrl),
      providers: await getPublicProviderState(),
    });
  }

  if (task && task.status === 'waiting' && !force) {
    return res.json({
      success: true,
      data: normalizeKaraokeTask(task, baseUrl),
      providers: await getPublicProviderState(),
    });
  }

  if (task && task.status === 'completed' && outputReady && !force) {
    return res.json({
      success: true,
      data: await ensureGuideAssetForTask(task, baseUrl),
      providers: await getPublicProviderState(),
    });
  }

  task = {
    downloadTaskId,
    title: downloadTask.title || '未知标题',
    status: 'waiting',
    progress: 0,
    error: '',
    message:
      providerState.preferredProvider.key === 'demucs'
        ? '已加入 Demucs 真分离队列'
        : '已加入实验分离队列',
    provider: providerState.preferredProvider.key,
    providerLabel: providerState.preferredProvider.label,
    quality: providerState.preferredProvider.quality,
    sourcePath: downloadTask.savePath,
    sourceUrl: downloadTask.downloadUrl || '',
    createdAt: task?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    completedAt: '',
    assets: outputPaths,
  };

  karaokeTasks.set(downloadTaskId, task);
  persistKaraokeTasks();
  processQueue();

  res.json({
    success: true,
    data: normalizeKaraokeTask(task, baseUrl),
    providers: await getPublicProviderState(),
  });
});

module.exports = router;
