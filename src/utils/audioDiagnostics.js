// 轻量的移动端音频诊断记录器。
// 只在需要排查时使用：记录音频元素生命周期事件、playbackRate 修改、可见性变化、
// 以及 play()/pause() 调用时刻，全部保留在内存里，可一键导出为文本。
// 入口：window.__omniTuneDiag

const MAX_ENTRIES = 600;
const entries = [];
let installed = false;
let startedAt = Date.now();
let seq = 0;

const now = () => {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return Math.round(performance.now());
  }
  return Date.now() - startedAt;
};

const describeArg = (arg) => {
  if (arg === null || arg === undefined) {
    return String(arg);
  }
  if (typeof arg === 'string' || typeof arg === 'number' || typeof arg === 'boolean') {
    return String(arg);
  }
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
};

export const diagLog = (tag, data) => {
  const entry = {
    seq: (seq += 1),
    t: now(),
    tag,
    data: data === undefined ? undefined : data,
  };
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) {
    entries.splice(0, entries.length - MAX_ENTRIES);
  }
  return entry;
};

export const diagEntries = () => entries.slice();

const AUDIO_SESSION_DISABLE_STORAGE_KEY = 'omnitune_disable_audio_session';

const isAudioSessionDisabledByConfig = () => {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const paramValue = params.get('audioSession');
    if (paramValue === '0' || paramValue === 'off' || paramValue === 'false') {
      return true;
    }
    if (window.localStorage?.getItem(AUDIO_SESSION_DISABLE_STORAGE_KEY) === '1') {
      return true;
    }
  } catch {
  }
  return false;
};

export const getAudioSessionState = () => {
  const supported =
    typeof navigator !== 'undefined' && 'audioSession' in navigator;
  let type = null;
  if (supported) {
    try {
      type = navigator.audioSession.type;
    } catch {
    }
  }
  return {
    supported,
    type,
    disabledByConfig: isAudioSessionDisabledByConfig(),
  };
};

let audioSessionChecked = false;

// iOS Safari 16.4+ 的 AudioSession API：声明成 playback，系统才不会把网页音频
// 当成普通音效、在锁屏/切后台后很快回收。必须在用户手势内、音频开始前调用。
export const ensurePlaybackAudioSession = (reason = 'play') => {
  const state = getAudioSessionState();
  if (!state.supported) {
    if (!audioSessionChecked) {
      audioSessionChecked = true;
      diagLog('audioSession:unsupported');
    }
    return false;
  }

  if (state.disabledByConfig) {
    if (!audioSessionChecked) {
      audioSessionChecked = true;
      diagLog('audioSession:disabled', {
        currentType: state.type,
        reason,
      });
    }
    return false;
  }

  if (state.type === 'playback') {
    return true;
  }

  try {
    navigator.audioSession.type = 'playback';
    diagLog('audioSession:set', {
      from: state.type,
      to: 'playback',
      reason,
    });
    return true;
  } catch (error) {
    diagLog('audioSession:set-failed', {
      name: error?.name,
      message: error?.message,
      reason,
    });
    return false;
  }
};

export const diagFormat = () => {
  const lines = entries.map((entry) => {
    const time = `+${(entry.t / 1000).toFixed(2)}s`;
    if (entry.data && typeof entry.data === 'object') {
      const pairs = Object.entries(entry.data)
        .map(([key, value]) => `${key}=${describeArg(value)}`)
        .join(' ');
      return `${time} ${entry.tag} ${pairs}`;
    }
    return `${time} ${entry.tag}${entry.data === undefined ? '' : ` ${describeArg(entry.data)}`}`;
  });
  return lines.join('\n');
};

const findLastIndexOfTag = (tags) => {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    if (tags.includes(entries[i].tag)) {
      return i;
    }
  }
  return -1;
};

const findNextOfTag = (fromIndex, tags) => {
  for (let i = fromIndex + 1; i < entries.length; i += 1) {
    if (tags.includes(entries[i].tag)) {
      return entries[i];
    }
  }
  return null;
};

const formatDelta = (from, to) => `+${((to.t - from.t) / 1000).toFixed(2)}s`;

const buildHighlights = () => {
  const lines = [];

  const rateIndex = findLastIndexOfTag(['rate->']);
  if (rateIndex >= 0) {
    const rateEntry = entries[rateIndex];
    const waiting = findNextOfTag(rateIndex, ['audio:waiting', 'audio:stalled']);
    const paused = findNextOfTag(rateIndex, ['audio:pause']);
    const playing = findNextOfTag(rateIndex, ['audio:playing']);
    lines.push(
      `rate-> ${rateEntry.data?.from}->${rateEntry.data?.to} at +${(rateEntry.t / 1000).toFixed(2)}s` +
        (waiting ? `, waiting ${formatDelta(rateEntry, waiting)}` : '') +
        (paused ? `, pause ${formatDelta(rateEntry, paused)}` : '') +
        (playing ? `, playing ${formatDelta(rateEntry, playing)}` : '')
    );
  }

  const playIndex = findLastIndexOfTag(['play()']);
  if (playIndex >= 0) {
    const playEntry = entries[playIndex];
    const settled = findNextOfTag(playIndex, ['play() resolved', 'play() rejected']);
    const playing = findNextOfTag(playIndex, ['audio:playing']);
    lines.push(
      `play() at +${(playEntry.t / 1000).toFixed(2)}s` +
        (settled ? `, ${settled.tag} ${formatDelta(playEntry, settled)}` : '') +
        (playing ? `, playing ${formatDelta(playEntry, playing)}` : '')
    );
  }

  const visibilityIndex = findLastIndexOfTag(['doc:visibility']);
  if (visibilityIndex >= 0) {
    const visibilityEntry = entries[visibilityIndex];
    const nextVisibility = findNextOfTag(visibilityIndex, ['doc:visibility']);
    const nextPause = findNextOfTag(visibilityIndex, ['audio:pause']);
    lines.push(
      `visibility ${visibilityEntry.data?.state} at +${(visibilityEntry.t / 1000).toFixed(2)}s` +
        (nextPause ? `, next pause ${formatDelta(visibilityEntry, nextPause)}` : '') +
        (nextVisibility
          ? `, next visibility ${nextVisibility.data?.state} ${formatDelta(visibilityEntry, nextVisibility)}`
          : '')
    );
  }

  return lines;
};

// 给用户复制用的完整文本：头部摘要 + 关键耗时 + 时间线。
export const formatDiagSummary = () => {
  const sessionState = getAudioSessionState();
  const headerLines = [
    '=== OmniTune Audio Diag ===',
    `time: ${new Date().toISOString()}`,
    `ua: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A'}`,
    `audioSession: supported=${sessionState.supported} type=${sessionState.type ?? 'N/A'} disabledByConfig=${sessionState.disabledByConfig}`,
    `mediaSession: ${typeof navigator !== 'undefined' && 'mediaSession' in navigator}`,
    `entries: ${entries.length}`,
  ];

  const highlights = buildHighlights();
  const highlightLines = highlights.length > 0
    ? ['--- highlights ---', ...highlights]
    : [];

  return [
    ...headerLines,
    ...highlightLines,
    '--- timeline ---',
    diagFormat(),
  ].join('\n');
};

const AUDIO_EVENTS = [
  'loadstart',
  'loadedmetadata',
  'loadeddata',
  'canplay',
  'canplaythrough',
  'play',
  'playing',
  'pause',
  'waiting',
  'stalled',
  'seeking',
  'seeked',
  'ratechange',
  'ended',
  'error',
  'suspend',
  'abort',
  'emptied',
];

const snapshotAudio = (audioElement) => {
  if (!audioElement) {
    return null;
  }
  return {
    paused: audioElement.paused,
    ended: audioElement.ended,
    currentTime: Number(audioElement.currentTime.toFixed(2)),
    duration: Number.isFinite(audioElement.duration)
      ? Number(audioElement.duration.toFixed(2))
      : 'NaN',
    playbackRate: audioElement.playbackRate,
    readyState: audioElement.readyState,
    networkState: audioElement.networkState,
    src: String(audioElement.currentSrc || audioElement.src || '').slice(0, 120),
  };
};

export const attachAudioDiagnostics = (audioElement) => {
  if (!audioElement || audioElement.__omniTuneDiagAttached) {
    return;
  }
  audioElement.__omniTuneDiagAttached = true;

  AUDIO_EVENTS.forEach((name) => {
    audioElement.addEventListener(name, () => {
      const data = snapshotAudio(audioElement);
      if (name === 'error') {
        data.errorCode = audioElement.error?.code;
        data.errorMessage = audioElement.error?.message;
      }
      diagLog(`audio:${name}`, data);
    });
  });
};

export const installAudioDiagnostics = () => {
  if (installed || typeof window === 'undefined') {
    return;
  }
  installed = true;
  startedAt = Date.now();
  diagLog('app:init', { ua: navigator.userAgent });

  try {
    Object.defineProperty(window, '__omniTuneDiag', {
      configurable: true,
      value: {
        log: diagLog,
        entries: diagEntries,
        format: diagFormat,
        summary: formatDiagSummary,
        ensureAudioSession: ensurePlaybackAudioSession,
        clear: () => {
          entries.length = 0;
          seq = 0;
        },
      },
    });
  } catch {
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      diagLog('doc:visibility', {
        state: document.visibilityState,
        hidden: document.hidden,
      });
    });
  }

  window.addEventListener('pageshow', () => {
    diagLog('win:pageshow', { persisted: false });
  });
  window.addEventListener('pagehide', () => {
    diagLog('win:pagehide');
  });
  window.addEventListener('focus', () => {
    diagLog('win:focus');
  });
  window.addEventListener('blur', () => {
    diagLog('win:blur');
  });
  window.addEventListener('online', () => {
    diagLog('win:online');
  });
  window.addEventListener('offline', () => {
    diagLog('win:offline');
  });

  // 记录 playbackRate / currentTime 赋值与 play()/pause() 调用，便于定位是谁改的。
  try {
    const proto = HTMLMediaElement.prototype;
    const rateDescriptor = Object.getOwnPropertyDescriptor(proto, 'playbackRate');
    if (rateDescriptor && rateDescriptor.set) {
      Object.defineProperty(proto, 'playbackRate', {
        configurable: true,
        get: rateDescriptor.get,
        set(value) {
          diagLog('rate->', {
            from: this.playbackRate,
            to: value,
            paused: this.paused,
            t: Number((this.currentTime || 0).toFixed(2)),
          });
          return rateDescriptor.set.call(this, value);
        },
      });
    }

    const originalPlay = proto.play;
    proto.play = function patchedPlay(...args) {
      diagLog('play()', {
        paused: this.paused,
        t: Number((this.currentTime || 0).toFixed(2)),
      });
      const result = originalPlay.apply(this, args);
      if (result && typeof result.then === 'function') {
        result.then(
          () => diagLog('play() resolved', snapshotAudio(this)),
          (error) => diagLog('play() rejected', {
            name: error?.name,
            message: error?.message,
          })
        );
      }
      return result;
    };

    const originalPause = proto.pause;
    proto.pause = function patchedPause(...args) {
      diagLog('pause()', {
        paused: this.paused,
        t: Number((this.currentTime || 0).toFixed(2)),
      });
      return originalPause.apply(this, args);
    };
  } catch {
  }
};
