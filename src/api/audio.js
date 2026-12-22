import { defineStore } from 'pinia';
import { bilibiliApi } from '../api';
import {
  getCloudMusicStreamUrl,
  getAudioProxyUrl,
  isMobileDevice,
  isIOSDevice,
  normalizeDownloadUrl,
} from '../config/api';
import userDataApi from '../api/userData';
import downloadApi from '../api/download';
import cloudMusicApi from '../api/cloudMusic';
import localMusicService from '../utils/localMusicService';
import { normalizeLyricsLines } from '../utils/lyrics';
import {
  readScheduledStorageRaw,
  scheduleStorageJSONWrite,
} from '../utils/storageScheduler';
import { hasStoredUserInfo } from '../utils/userInfoStorage';
import { toastSuccess, toastInfo, toastWarning } from '../utils/toast';
import {
  FAVORITES_STORAGE_KEY,
  markCollectionCleared,
  markItemDeleted,
  PLAY_HISTORY_STORAGE_KEY,
  readScopedStorageItem,
  writeScopedStorageItem,
} from '../utils/syncData';

const VOLUME_STORAGE_KEY = 'bili-audio-volume';
const PLAY_MODE_STORAGE_KEY = 'bili-audio-play-mode';
const MAX_AUTO_ADVANCE_ATTEMPTS = 8;

const AUDIO_URL_CACHE = new Map();
const CACHE_DURATION = 5 * 60 * 1000;
const AUDIO_URL_CACHE_MAX_ENTRIES = 48;
const DOWNLOAD_TASK_CACHE_DURATION = 30 * 1000;
const MOBILE_PROGRESS_UPDATE_INTERVAL_MS = 180;
const HIDDEN_PROGRESS_UPDATE_INTERVAL_MS = 500;
const MANAGED_PLAYBACK_PREFETCH_WINDOW = 3;
const MANAGED_PLAYBACK_PREFETCH_COOLDOWN_MS = 30 * 1000;
const MANAGED_PLAYBACK_READY_CACHE_DURATION = 10 * 60 * 1000;
let pendingAutoAdvanceTimer = null;
let managedPlaybackPrefetchTimer = null;
let cachedDownloadTasks = [];
let cachedDownloadTasksAt = 0;
const MANAGED_PLAYBACK_PREPARATION = new Map();
const MANAGED_PLAYBACK_PREFETCH_AT = new Map();
const MANAGED_PLAYBACK_READY = new Map();

const getCachedAudioUrl = (bvid) => {
  const cached = AUDIO_URL_CACHE.get(bvid);
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {

    return cached.url;
  }
  return null;
};

const setCachedAudioUrl = (bvid, url) => {
  if (url) {
    if (AUDIO_URL_CACHE.has(bvid)) {
      AUDIO_URL_CACHE.delete(bvid);
    }

    AUDIO_URL_CACHE.set(bvid, { url, timestamp: Date.now() });

    while (AUDIO_URL_CACHE.size > AUDIO_URL_CACHE_MAX_ENTRIES) {
      const oldestKey = AUDIO_URL_CACHE.keys().next().value;
      if (!oldestKey) {
        break;
      }

      AUDIO_URL_CACHE.delete(oldestKey);
    }
  }
};

const loadFromStorage = (key, defaultValue) => {
  try {
    const pendingValue = readScheduledStorageRaw(key);
    const data =
      pendingValue !== undefined ? pendingValue : localStorage.getItem(key);
    return data ? JSON.parse(data) : defaultValue;
  } catch {
    return defaultValue;
  }
};

const loadScopedFromStorage = (key, defaultValue) => {
  const value = readScopedStorageItem(key, defaultValue);
  return value ?? defaultValue;
};

const clearCachedDownloadTasks = () => {
  cachedDownloadTasks = [];
  cachedDownloadTasksAt = 0;
};

const saveScopedToStorage = (key, value) => {
  writeScopedStorageItem(key, value);
};

const saveToStorage = (key, value) => {
  try {
    scheduleStorageJSONWrite(key, value);
  } catch (e) {

  }
};

const clearPendingAutoAdvanceTimer = () => {
  if (pendingAutoAdvanceTimer) {
    clearTimeout(pendingAutoAdvanceTimer);
    pendingAutoAdvanceTimer = null;
  }
};

const getNormalizedTrackToken = (value) => {
  if (value == null || value === '') {
    return '';
  }

  return String(value);
};

const isManagedPlaybackReadyTrack = (audio = {}) => {
  if (!audio || audio.isLocal) {
    return false;
  }

  if (audio.isDownloaded) {
    return (
      audio.normalizeStatus === 'completed' &&
      !!(audio.downloadUrl || audio.audioUrl)
    );
  }

  if (audio.isCloud) {
    return (
      audio.normalizeStatus === 'completed' &&
      !!(
        audio.audioUrl ||
        audio.streamUrl ||
        audio.cloudTrackId ||
        audio.id
      )
    );
  }

  return false;
};

const pruneManagedPlaybackReadyCache = () => {
  while (MANAGED_PLAYBACK_READY.size > 128) {
    const oldestKey = MANAGED_PLAYBACK_READY.keys().next().value;
    if (!oldestKey) {
      break;
    }

    MANAGED_PLAYBACK_READY.delete(oldestKey);
  }
};

const findMatchingDownloadTask = (audio, tasks = []) => {
  const trackId = getNormalizedTrackToken(audio?.id);
  const downloadTaskId = getNormalizedTrackToken(audio?.downloadTaskId);
  const audioId = getNormalizedTrackToken(audio?.audioId);
  const bvid = getNormalizedTrackToken(audio?.bvid);
  const filename = getNormalizedTrackToken(audio?.filename);

  return tasks.find((task) => {
    const taskId = getNormalizedTrackToken(task?.id);
    const taskAudioId = getNormalizedTrackToken(task?.audioId);
    const taskBvid = getNormalizedTrackToken(task?.bvid);
    const taskFilename = getNormalizedTrackToken(task?.filename);

    return (
      (downloadTaskId && taskId === downloadTaskId) ||
      (audioId && taskAudioId === audioId) ||
      (taskAudioId && trackId === `downloaded_${taskAudioId}`) ||
      (bvid && taskBvid === bvid) ||
      (filename && taskFilename === filename)
    );
  });
};

const normalizeDownloadedTrackSource = (audio = {}, task = null) => {
  const nextFilename = task?.filename || audio?.filename || '';
  const nextDownloadUrl = normalizeDownloadUrl(
    task?.downloadUrl || audio?.downloadUrl || audio?.audioUrl,
    nextFilename
  );

  const normalizedTrack = {
    ...audio,
    ...(task || {}),
    id:
      audio?.id ||
      (task?.audioId ? `downloaded_${task.audioId}` : getNormalizedTrackToken(task?.id)),
    isDownloaded: true,
    downloadTaskId: task?.id ?? audio?.downloadTaskId,
    audioId: task?.audioId ?? audio?.audioId,
    bvid: task?.bvid ?? audio?.bvid,
    cid: task?.cid ?? audio?.cid,
    filename: nextFilename,
    downloadUrl: nextDownloadUrl,
    audioUrl: nextDownloadUrl || task?.audioUrl || audio?.audioUrl,
  };

  rememberManagedPlaybackReady(normalizedTrack);
  return normalizedTrack;
};

const normalizeCloudTrackSource = (audio = {}, track = null) => {
  const nextCloudTrackId =
    track?.cloudTrackId || audio?.cloudTrackId || track?.id || audio?.id || '';
  const nextAudioUrl =
    getCloudMusicStreamUrl(nextCloudTrackId) ||
    track?.streamUrl ||
    track?.audioUrl ||
    audio?.streamUrl ||
    audio?.audioUrl ||
    '';

  const normalizedTrack = {
    ...audio,
    ...(track || {}),
    id: audio?.id || track?.id || nextCloudTrackId,
    isCloud: true,
    cloudTrackId: nextCloudTrackId,
    audioUrl: nextAudioUrl,
    streamUrl: track?.streamUrl || nextAudioUrl,
  };

  rememberManagedPlaybackReady(normalizedTrack);
  return normalizedTrack;
};

const getManagedPlaybackPreparationKey = (audio = {}) => {
  if (audio?.isDownloaded) {
    return `download:${getNormalizedTrackToken(
      audio?.downloadTaskId || audio?.audioId || audio?.id
    )}`;
  }

  if (audio?.isCloud) {
    return `cloud:${getNormalizedTrackToken(audio?.cloudTrackId || audio?.id)}`;
  }

  return '';
};

const rememberManagedPlaybackReady = (audio = {}) => {
  if (!isManagedPlaybackReadyTrack(audio)) {
    return;
  }

  const key = getManagedPlaybackPreparationKey(audio);
  if (!key) {
    return;
  }

  MANAGED_PLAYBACK_READY.set(key, {
    timestamp: Date.now(),
    audio: { ...audio },
  });
  pruneManagedPlaybackReadyCache();
};

const getManagedPlaybackReady = (audio = {}) => {
  const key = getManagedPlaybackPreparationKey(audio);
  if (!key) {
    return null;
  }

  const cachedEntry = MANAGED_PLAYBACK_READY.get(key);
  if (!cachedEntry) {
    return null;
  }

  if (Date.now() - cachedEntry.timestamp > MANAGED_PLAYBACK_READY_CACHE_DURATION) {
    MANAGED_PLAYBACK_READY.delete(key);
    return null;
  }

  return cachedEntry.audio ? { ...cachedEntry.audio } : null;
};

const clearManagedPlaybackReady = (audio = {}) => {
  const key = getManagedPlaybackPreparationKey(audio);
  if (!key) {
    return;
  }

  MANAGED_PLAYBACK_READY.delete(key);
};

const runManagedPlaybackPreparation = (key, runner) => {
  if (!key) {
    return runner();
  }

  if (MANAGED_PLAYBACK_PREPARATION.has(key)) {
    return MANAGED_PLAYBACK_PREPARATION.get(key);
  }

  const pendingPromise = Promise.resolve()
    .then(() => runner())
    .finally(() => {
      if (MANAGED_PLAYBACK_PREPARATION.get(key) === pendingPromise) {
        MANAGED_PLAYBACK_PREPARATION.delete(key);
      }
    });

  MANAGED_PLAYBACK_PREPARATION.set(key, pendingPromise);
  return pendingPromise;
};

const shouldPrefetchManagedPlayback = (key) => {
  if (!key) {
    return false;
  }

  const lastPreparedAt = MANAGED_PLAYBACK_PREFETCH_AT.get(key) || 0;
  return Date.now() - lastPreparedAt >= MANAGED_PLAYBACK_PREFETCH_COOLDOWN_MS;
};

const markManagedPlaybackPrefetched = (key) => {
  if (!key) {
    return;
  }

  MANAGED_PLAYBACK_PREFETCH_AT.set(key, Date.now());

  if (MANAGED_PLAYBACK_PREFETCH_AT.size <= 128) {
    return;
  }

  const oldestKey = MANAGED_PLAYBACK_PREFETCH_AT.keys().next().value;
  if (oldestKey) {
    MANAGED_PLAYBACK_PREFETCH_AT.delete(oldestKey);
  }
};

const loadDownloadTasksSnapshot = async ({ force = false } = {}) => {
  if (
    !force &&
    cachedDownloadTasks.length > 0 &&
    Date.now() - cachedDownloadTasksAt < DOWNLOAD_TASK_CACHE_DURATION
  ) {
    return cachedDownloadTasks;
  }

  const result = await downloadApi.getDownloadList();
  const tasks = Array.isArray(result?.data) ? result.data : [];
  cachedDownloadTasks = tasks;
  cachedDownloadTasksAt = Date.now();
  tasks.forEach((task) => {
    rememberManagedPlaybackReady(normalizeDownloadedTrackSource({}, task));
  });
  return tasks;
};

const resetNativeAudioElement = (audioElement) => {
  if (!audioElement) {
    return;
  }

  audioElement.pause();
  audioElement.removeAttribute('src');
  audioElement.load();
};

const createAudioElement = (store) => {
  const audioElement = new Audio();
  audioElement.preload = 'auto';
  audioElement.playsInline = true;
  audioElement.volume = store.volume;
  const shouldThrottleProgressUpdates =
    typeof window !== 'undefined' && isMobileDevice();
  let lastProgressUpdateAt = 0;
  const getProgressUpdateInterval = () => {
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'hidden'
    ) {
      return HIDDEN_PROGRESS_UPDATE_INTERVAL_MS;
    }

    return shouldThrottleProgressUpdates
      ? MOBILE_PROGRESS_UPDATE_INTERVAL_MS
      : 0;
  };
  const syncStoreCurrentTime = ({ force = false } = {}) => {
    if (store.audioElement !== audioElement) {
      return;
    }

    const now = Date.now();
    const interval = getProgressUpdateInterval();
    if (
      !force &&
      interval > 0 &&
      now - lastProgressUpdateAt < interval &&
      Math.abs(audioElement.currentTime - store.currentTime) < 0.3
    ) {
      return;
    }

    lastProgressUpdateAt = now;
    store.currentTime = audioElement.currentTime;
  };

  if (isIOSDevice()) {
    audioElement.setAttribute('playsinline', 'true');
    audioElement.setAttribute('webkit-playsinline', 'true');
    audioElement.setAttribute('x5-playsinline', 'true');
    audioElement.setAttribute('x5-video-player-type', 'h5');
  }

  audioElement.addEventListener('timeupdate', () => {
    syncStoreCurrentTime();
  });

  audioElement.addEventListener('loadedmetadata', () => {
    if (store.audioElement !== audioElement) {
      return;
    }

    store.duration = audioElement.duration;
    syncStoreCurrentTime({ force: true });
  });

  audioElement.addEventListener('playing', () => {
    if (store.audioElement !== audioElement) {
      return;
    }

    store.resetPlaybackFailureState();
    syncStoreCurrentTime({ force: true });
  });

  audioElement.addEventListener('pause', () => {
    if (store.audioElement !== audioElement) {
      return;
    }

    store.isPlaying = false;
    syncStoreCurrentTime({ force: true });
  });

  audioElement.addEventListener('seeking', () => {
    syncStoreCurrentTime({ force: true });
  });

  audioElement.addEventListener('seeked', () => {
    syncStoreCurrentTime({ force: true });
  });

  audioElement.addEventListener('ended', () => {
    if (store.audioElement !== audioElement) {
      return;
    }

    store.isPlaying = false;
    store.lastEndedTrackId = store.currentAudio?.id ?? null;
    store.lastEndedTime =
      audioElement.duration || audioElement.currentTime || store.currentTime || 0;
    store.endedEventNonce += 1;
    store.currentTime = 0;

    if (store.suppressEndedAutoAdvance) {
      return;
    }

    store.playNext();
  });

  audioElement.addEventListener('error', (e) => {
    if (store.audioElement !== audioElement) {
      return;
    }

    store.handlePlaybackFailure(
      store.currentAudio ? { ...store.currentAudio } : null,
      {
        errorCode: e.target.error?.code,
        reason: 'audio-error',
        delay: 1200,
      }
    );
  });

  return audioElement;
};

const normalizePlaybackContext = (tracks = []) => {
  if (!Array.isArray(tracks)) {
    return [];
  }

  return tracks
    .filter(Boolean)
    .map((track) => ({
      ...track,
      id: String(track.id ?? track.audioId ?? track.bvid ?? ''),
    }))
    .filter((track) => track.id);
};

export const useAudioStore = defineStore('audio', {
  state: () => ({
    currentAudio: null,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    audioElement: null,
    volume: loadFromStorage(VOLUME_STORAGE_KEY, 0.8),
    playMode: loadFromStorage(PLAY_MODE_STORAGE_KEY, 'sequence'),
    playHistory: loadScopedFromStorage(PLAY_HISTORY_STORAGE_KEY, []),
    favorites: loadScopedFromStorage(FAVORITES_STORAGE_KEY, []),
    playContext: [],
    playQueue: [],
    searchKeyword: '',
    pendingPlayAudio: null,
    playbackSessionId: 0,
    handledFailureSessionId: 0,
    autoAdvanceAttempts: 0,
    recentFailedTrackIds: [],
    downloadFallbackTrackIds: [],
    activeProxyMode: null,
    suppressEndedAutoAdvance: false,
    endedEventNonce: 0,
    lastEndedTrackId: null,
    lastEndedTime: 0,
  }),
  getters: {
    favoriteIdSet: (state) => new Set(state.favorites.map((item) => item.id)),
  },
  
  actions: {
    getTrackId(audio) {
      return audio?.id != null ? String(audio.id) : null;
    },

    getPlaybackList() {
      return this.playContext.length > 0 ? this.playContext : this.playHistory;
    },

    getResolvedProxyMode(audio, forceProxyMode = null) {
      if (!audio || audio.isDownloaded || audio.isLocal || audio.isCloud) {
        return null;
      }

      return forceProxyMode === 'buffer' ? 'buffer' : 'stream';
    },

    prepareAudioElement({ forceNew = false } = {}) {
      const shouldCreateNew = forceNew || !this.audioElement;

      if (shouldCreateNew) {
        resetNativeAudioElement(this.audioElement);
        this.audioElement = createAudioElement(this);
      } else {
        resetNativeAudioElement(this.audioElement);
        this.audioElement.volume = this.volume;
      }

      return this.audioElement;
    },

    canRetryWithBufferedProxy(audio, { reason = '', errorCode = null } = {}) {
      const trackId = this.getTrackId(audio);

      if (!isIOSDevice() || !trackId || !audio || audio.isDownloaded || audio.isLocal || audio.isCloud) {
        return false;
      }

      if (this.activeProxyMode === 'buffer' || reason === 'missing-source') {
        return false;
      }

      return (
        reason === 'audio-error' ||
        reason === 'playback-init-failed' ||
        reason === 'playback-exception' ||
        errorCode === 2 ||
        errorCode === 3 ||
        errorCode === 4
      );
    },

    async resolveDownloadedTrackSource(audio, { forceLookup = false } = {}) {
      const normalizedTrack = normalizeDownloadedTrackSource(audio);

      if (!forceLookup && normalizedTrack.downloadUrl) {
        return normalizedTrack;
      }

      try {
        const tasks = await loadDownloadTasksSnapshot({ force: forceLookup });
        const matchedTask = findMatchingDownloadTask(normalizedTrack, tasks);

        if (matchedTask) {
          return normalizeDownloadedTrackSource(normalizedTrack, matchedTask);
        }
      } catch {
      }

      return normalizedTrack;
    },

    async prepareManagedTrackPlayback(audio) {
      if (
        !isIOSDevice() ||
        !audio ||
        audio.isLocal ||
        (!audio.isDownloaded && !audio.isCloud)
      ) {
        return audio;
      }

      const preparationKey = getManagedPlaybackPreparationKey(audio);
      const cachedReadyTrack = getManagedPlaybackReady(audio);

      if (cachedReadyTrack) {
        return audio.isDownloaded
          ? normalizeDownloadedTrackSource(audio, cachedReadyTrack)
          : normalizeCloudTrackSource(audio, cachedReadyTrack);
      }

      return runManagedPlaybackPreparation(preparationKey, async () => {
        if (audio.isDownloaded) {
          const immediateTrack = normalizeDownloadedTrackSource(audio);
          if (isManagedPlaybackReadyTrack(immediateTrack)) {
            return immediateTrack;
          }

          const cachedTaskMatch = findMatchingDownloadTask(immediateTrack, cachedDownloadTasks);
          if (cachedTaskMatch) {
            const cachedResolvedTrack = normalizeDownloadedTrackSource(
              immediateTrack,
              cachedTaskMatch
            );
            if (isManagedPlaybackReadyTrack(cachedResolvedTrack)) {
              return cachedResolvedTrack;
            }
          }

          const resolvedTrack = await this.resolveDownloadedTrackSource(audio, {
            forceLookup: false,
          });

          if (isManagedPlaybackReadyTrack(resolvedTrack)) {
            return resolvedTrack;
          }

          const refreshedTrack = await this.resolveDownloadedTrackSource(
            resolvedTrack,
            {
              forceLookup: true,
            }
          );

          if (isManagedPlaybackReadyTrack(refreshedTrack)) {
            return refreshedTrack;
          }

          const taskId = refreshedTrack.downloadTaskId || audio.downloadTaskId;
          if (!taskId) {
            return refreshedTrack;
          }

          clearCachedDownloadTasks();
          const response = await downloadApi.prepareDownload(taskId);
          clearCachedDownloadTasks();

          if (response.success && response.data) {
            return normalizeDownloadedTrackSource(refreshedTrack, response.data);
          }

          return refreshedTrack;
        }

        if (audio.isCloud) {
          const normalizedCloudTrack = normalizeCloudTrackSource(audio);
          if (isManagedPlaybackReadyTrack(normalizedCloudTrack)) {
            return normalizedCloudTrack;
          }

          const cloudTrackId = audio.cloudTrackId || audio.id;
          if (!cloudTrackId) {
            return audio;
          }

          const cachedCloudTrack = cloudMusicApi.getCachedTrack(cloudTrackId);
          if (cachedCloudTrack) {
            const resolvedCachedCloudTrack = normalizeCloudTrackSource(
              audio,
              cachedCloudTrack
            );
            if (isManagedPlaybackReadyTrack(resolvedCachedCloudTrack)) {
              return resolvedCachedCloudTrack;
            }
          }

          const response = await cloudMusicApi.prepare(cloudTrackId);
          if (response.success && response.data) {
            return normalizeCloudTrackSource(audio, response.data);
          }

          return normalizedCloudTrack;
        }

        return audio;
      }).catch(() => audio);
    },

    queueManagedTrackPlaybackPreparation(audio) {
      if (
        !isIOSDevice() ||
        !audio ||
        audio.isLocal ||
        (!audio.isDownloaded && !audio.isCloud)
      ) {
        return;
      }

      const preparationKey = getManagedPlaybackPreparationKey(audio);
      if (!shouldPrefetchManagedPlayback(preparationKey)) {
        return;
      }

      markManagedPlaybackPrefetched(preparationKey);
      void this.prepareManagedTrackPlayback(audio).catch(() => audio);
    },

    prewarmUpcomingManagedTracks(currentAudio = null, limit = MANAGED_PLAYBACK_PREFETCH_WINDOW) {
      if (!isIOSDevice()) {
        return;
      }

      const maxCandidates = Math.max(0, Number(limit) || 0);
      if (maxCandidates <= 0) {
        return;
      }

      const currentTrackId = this.getTrackId(currentAudio || this.currentAudio);
      const playbackList = this.getPlaybackList();
      const playbackQueue = Array.isArray(this.playQueue) ? this.playQueue : [];
      const candidatePool = [];

      if (playbackQueue.length > 0) {
        candidatePool.push(...playbackQueue);
      }

      if (playbackList.length > 0) {
        if (currentTrackId) {
          const currentIndex = playbackList.findIndex(
            (item) => this.getTrackId(item) === currentTrackId
          );

          if (currentIndex >= 0) {
            candidatePool.push(...playbackList.slice(currentIndex + 1));
          } else {
            candidatePool.push(...playbackList);
          }
        } else {
          candidatePool.push(...playbackList);
        }
      }

      const seenKeys = new Set();
      const nextCandidates = [];

      candidatePool.some((candidate) => {
        if (!candidate || candidate.isLocal || (!candidate.isDownloaded && !candidate.isCloud)) {
          return false;
        }

        const preparationKey = getManagedPlaybackPreparationKey(candidate);
        if (!preparationKey || seenKeys.has(preparationKey)) {
          return false;
        }

        seenKeys.add(preparationKey);

        if (currentTrackId && this.getTrackId(candidate) === currentTrackId) {
          return false;
        }

        nextCandidates.push(candidate);
        return nextCandidates.length >= maxCandidates;
      });

      nextCandidates.forEach((candidate) => {
        this.queueManagedTrackPlaybackPreparation(candidate);
      });
    },

    scheduleManagedPlaybackPrefetch(
      currentAudio = null,
      limit = MANAGED_PLAYBACK_PREFETCH_WINDOW
    ) {
      if (!isIOSDevice()) {
        return;
      }

      const sessionId = this.playbackSessionId;

      if (managedPlaybackPrefetchTimer) {
        clearTimeout(managedPlaybackPrefetchTimer);
        managedPlaybackPrefetchTimer = null;
      }

      managedPlaybackPrefetchTimer = setTimeout(() => {
        managedPlaybackPrefetchTimer = null;

        if (sessionId !== this.playbackSessionId) {
          return;
        }

        this.prewarmUpcomingManagedTracks(currentAudio, limit);
      }, 80);
    },

    resetPlaybackFailureState({ keepDownloadFallback = false } = {}) {
      clearPendingAutoAdvanceTimer();
      this.autoAdvanceAttempts = 0;
      this.recentFailedTrackIds = [];
      this.handledFailureSessionId = 0;

      if (!keepDownloadFallback) {
        this.downloadFallbackTrackIds = [];
      }
    },

    markTrackAsFailed(audio) {
      const trackId = this.getTrackId(audio);

      if (trackId && !this.recentFailedTrackIds.includes(trackId)) {
        this.recentFailedTrackIds = [...this.recentFailedTrackIds, trackId];
      }

      this.autoAdvanceAttempts += 1;
      return trackId;
    },

    scheduleAutoAdvance(audio, delay = 1200) {
      this.markTrackAsFailed(audio);

      if (this.autoAdvanceAttempts >= MAX_AUTO_ADVANCE_ATTEMPTS) {
        this.stopAudio();
        toastWarning('连续播放失败，已停止自动切歌');
        return;
      }

      clearPendingAutoAdvanceTimer();
      pendingAutoAdvanceTimer = setTimeout(() => {
        pendingAutoAdvanceTimer = null;
        this.playNext({ fromPlaybackError: true });
      }, delay);
    },

    handlePlaybackFailure(audio, { errorCode = null, reason = '', delay = 1200, force = false } = {}) {
      if (!force && this.handledFailureSessionId === this.playbackSessionId) {
        return;
      }

      this.handledFailureSessionId = this.playbackSessionId;
      this.isPlaying = false;
      clearManagedPlaybackReady(audio);

      const trackId = this.getTrackId(audio);
      const canTryBufferedProxyFallback = this.canRetryWithBufferedProxy(audio, {
        reason,
        errorCode,
      });

      if (canTryBufferedProxyFallback) {
        this.playAudio(audio, { preserveFailures: true, forceProxyMode: 'buffer' });
        return;
      }

      const canTryDownloadedSourceRefresh =
        audio &&
        audio.isDownloaded &&
        !audio.isLocal &&
        !audio._downloadSourceRetried &&
        (reason === 'audio-error' ||
          reason === 'playback-init-failed' ||
          reason === 'playback-exception' ||
          errorCode === 2 ||
          errorCode === 3 ||
          errorCode === 4);

      if (canTryDownloadedSourceRefresh) {
        this.playAudio(
          {
            ...audio,
            _downloadSourceRetried: true,
          },
          {
            preserveFailures: true,
            refreshDownloadedSource: true,
            addToHistory: false,
            startAt: this.currentTime,
          }
        );
        return;
      }

      const canTryDownloadFallback =
        trackId &&
        audio &&
        !audio.isDownloaded &&
        !audio.isLocal &&
        !this.downloadFallbackTrackIds.includes(trackId) &&
        (reason === 'missing-source' || errorCode === 4);

      if (canTryDownloadFallback) {
        this.downloadFallbackTrackIds = [...this.downloadFallbackTrackIds, trackId];
        this.startAutoDownloadAndPlay(audio);
        return;
      }

      this.markTrackAsFailed(audio);
      this.stopAudio();
      toastWarning(`"${audio?.title || '当前歌曲'}" 播放失败，请手动重试或切换歌曲`);
    },

    addToQueue(audio) {
      const exists = this.playQueue.find(item => item.id === audio.id);
      if (!exists) {
        this.playQueue.push(audio);
        this.scheduleManagedPlaybackPrefetch(this.currentAudio, 2);
      }
    },

    addToQueueNext(audio) {
      const existsIndex = this.playQueue.findIndex(item => item.id === audio.id);
      if (existsIndex !== -1) {
        this.playQueue.splice(existsIndex, 1);
      }
      this.playQueue.unshift(audio);
      this.scheduleManagedPlaybackPrefetch(this.currentAudio, 2);
    },

    removeFromQueue(index) {
      if (index >= 0 && index < this.playQueue.length) {
        const removed = this.playQueue.splice(index, 1);

      }
    },

    moveQueueItem(oldIndex, newIndex) {
      if (oldIndex >= 0 && oldIndex < this.playQueue.length && 
          newIndex >= 0 && newIndex < this.playQueue.length) {
        const [item] = this.playQueue.splice(oldIndex, 1);
        this.playQueue.splice(newIndex, 0, item);

      }
    },

    clearQueue() {
      this.playQueue = [];

    },

    async getAudioUrlWithRetry(bvid, maxRetries = 2) {
      const cachedUrl = getCachedAudioUrl(bvid);
      if (cachedUrl) {
        return cachedUrl;
      }
      
      for (let i = 0; i <= maxRetries; i++) {
        if (i > 0) {

          await new Promise(resolve => setTimeout(resolve, 500 * i));
        }
        
        const url = await bilibiliApi.getAudioUrl(bvid);
        if (url) {
          setCachedAudioUrl(bvid, url);
          return url;
        }
      }
      return null;
    },

    async startAutoDownloadAndPlay(audio) {
      try {
        const result = await downloadApi.downloadAudio(audio);
        
        if (result.success && result.taskId) {
          this.pollDownloadStatus(result.taskId, audio);
        } else {
          this.handlePlaybackFailure(audio, { delay: 1500, force: true });
        }
      } catch (error) {

        this.handlePlaybackFailure(audio, { delay: 1500, force: true });
      }
    },

    async pollDownloadStatus(taskId, audio, maxAttempts = 120) {
      let attempts = 0;
      const sessionId = this.playbackSessionId;
      
      const poll = async () => {
        if (sessionId !== this.playbackSessionId) {
          return;
        }

        attempts++;
        
        if (attempts > maxAttempts) {

          this.handlePlaybackFailure(audio, { delay: 1000, force: true });
          return;
        }
        
        try {
          const result = await downloadApi.getDownloadStatus(taskId);

          if (sessionId !== this.playbackSessionId) {
            return;
          }

          const task = result?.data;
          const taskStatus = task?.status;
          
          if (taskStatus === 'completed') {

            
            audio.isDownloaded = true;
            audio.downloadUrl = task?.downloadUrl || audio.downloadUrl || audio.audioUrl;
            audio.downloadTaskId = taskId;
            setTimeout(() => {
              if (sessionId === this.playbackSessionId) {
                this.playAudio(audio, { preserveFailures: true });
              }
            }, 500);
            
            return;
          } else if (taskStatus === 'failed' || taskStatus === 'cancelled') {

            this.handlePlaybackFailure(audio, { delay: 1000, force: true });
            return;
          } else {
            const progress = task?.progress || 0;
            if (attempts % 10 === 0) {

            }
          }
        } catch (error) {

        }
        
        setTimeout(poll, 1000);
      };
      
      poll();
    },
    
    async playAudio(audio, options = {}) {
      const {
        preserveFailures = false,
        forceProxyMode = null,
        sourceUrlOverride = null,
        refreshDownloadedSource = false,
        addToHistory = true,
        startAt = null,
        autoPlay = true,
      } = options;
      const sessionId = this.playbackSessionId + 1;
      this.playbackSessionId = sessionId;
      this.handledFailureSessionId = 0;
      clearPendingAutoAdvanceTimer();
      const preparedAudioElement = this.prepareAudioElement({
        forceNew: isIOSDevice(),
      });
      this.isPlaying = false;
      this.currentTime = 0;
      this.duration = 0;

      if (!preserveFailures) {
        this.resetPlaybackFailureState();
      }

      const nextAudio = { ...audio };
      const { getLyricCache } = await import('../utils/lyricCache')
      if (sessionId !== this.playbackSessionId) {
        return;
      }

      const localCache = getLyricCache(nextAudio)
      if (localCache && localCache.title) {
        nextAudio.title = localCache.title
        nextAudio.lyricsCache = localCache.lyrics
        if (!nextAudio.artist && localCache.artist) {
          nextAudio.artist = localCache.artist;
        }
      }
      
      this.currentAudio = nextAudio;
      this.pendingPlayAudio = null;
      this.activeProxyMode = null;
      
      if (addToHistory) {
        this.addToHistory(nextAudio);
      }

      try {
        let audioUrl = null;
        let needsProxy = false;
        const shouldPrepareManagedPlayback =
          isIOSDevice() &&
          !sourceUrlOverride &&
          !refreshDownloadedSource &&
          (nextAudio.isDownloaded || nextAudio.isCloud) &&
          !nextAudio.isLocal;
        
        const isLocalTrack = nextAudio.isLocal || (nextAudio.id && nextAudio.id.startsWith('local-'))

        if (shouldPrepareManagedPlayback) {
          const preparedManagedTrack =
            await this.prepareManagedTrackPlayback(nextAudio);

          if (sessionId !== this.playbackSessionId) {
            return;
          }

          if (preparedManagedTrack) {
            Object.assign(nextAudio, preparedManagedTrack);
          }

        }
        
        if (sourceUrlOverride) {
          audioUrl = sourceUrlOverride;
        } else if (isLocalTrack) {

          nextAudio.isLocal = true;
          audioUrl = await localMusicService.rebuildLocalAudioUrl(nextAudio);

          if (sessionId !== this.playbackSessionId) {
            return;
          }
          
          if (!audioUrl) {

            toastWarning(`歌曲 "${nextAudio.title}" 文件已丢失，请重新导入本地音乐`);
            this.handlePlaybackFailure(nextAudio, { delay: 500 });
            return;
          }
          
          nextAudio.localFileUrl = audioUrl;

        } else if (nextAudio.isCloud) {
          const cloudTrackId = nextAudio.cloudTrackId || nextAudio.id;
          audioUrl = getCloudMusicStreamUrl(cloudTrackId) || nextAudio.streamUrl || nextAudio.audioUrl || null;
        } else if (nextAudio.isDownloaded) {
          const resolvedDownloadedTrack = await this.resolveDownloadedTrackSource(
            nextAudio,
            {
              forceLookup: refreshDownloadedSource,
            }
          );

          if (sessionId !== this.playbackSessionId) {
            return;
          }

          Object.assign(nextAudio, resolvedDownloadedTrack);
          audioUrl = nextAudio.downloadUrl || nextAudio.audioUrl;
        } else {

          
          audioUrl = await this.getAudioUrlWithRetry(nextAudio.id, 2);

          if (sessionId !== this.playbackSessionId) {
            return;
          }
          
          if (!audioUrl) {

            this.handlePlaybackFailure(nextAudio, { reason: 'missing-source', delay: 1000 });
            return;
          }
          


          needsProxy = true;
        }
        
        if (!audioUrl) {
          this.handlePlaybackFailure(nextAudio, {
            reason: 'missing-source',
            delay: 1000,
          });
          return;
        }

        this.scheduleManagedPlaybackPrefetch(nextAudio);

        if (audioUrl) {
          const proxyMode = this.getResolvedProxyMode(nextAudio, forceProxyMode);
          const proxyRequestMode = proxyMode === 'buffer' ? 'buffer' : 'auto';
          const finalAudioUrl = needsProxy
            ? getAudioProxyUrl(audioUrl, { mode: proxyRequestMode })
            : audioUrl;
          this.activeProxyMode = proxyMode;

          if (sessionId !== this.playbackSessionId) {
            return;
          }

          const audioElement = preparedAudioElement;
          if (nextAudio.isCloud || nextAudio.isDownloaded) {
            audioElement.crossOrigin = 'use-credentials';
          } else {
            audioElement.removeAttribute('crossorigin');
          }
          const hasStartTime =
            Number.isFinite(startAt) && startAt > 0;
          const restoreStartTime = () => {
            if (!hasStartTime || sessionId !== this.playbackSessionId) {
              return;
            }

            try {
              const nextTime =
                audioElement.duration && Number.isFinite(audioElement.duration)
                  ? Math.min(startAt, Math.max(audioElement.duration - 0.25, 0))
                  : startAt;

              audioElement.currentTime = Math.max(nextTime, 0);
              this.currentTime = audioElement.currentTime;
            } catch {
            }
          };

          if (hasStartTime) {
            audioElement.addEventListener('loadedmetadata', restoreStartTime, {
              once: true,
            });
          }
          audioElement.src = finalAudioUrl;
          audioElement.load();

          if (!autoPlay) {
            return;
          }
          

          
          const playPromise = audioElement.play();
          
          if (playPromise !== undefined) {
            playPromise
              .then(() => {
                restoreStartTime();
                this.isPlaying = true;

              })
              .catch(error => {

                
                if (error.name === 'NotAllowedError') {

                  this.isPlaying = false;
                  
                  if (isIOSDevice()) {

                    this.pendingPlayAudio = {
                      ...nextAudio,
                      _proxyMode: proxyMode,
                    };
                  } else {
                    toastInfo('请点击播放按钮开始播放');
                  }
                } else {
                  this.handlePlaybackFailure(nextAudio, {
                    errorCode: audioElement?.error?.code,
                    reason: 'playback-init-failed',
                    delay: 1200,
                  });
                }
              });
          }
        } else {

          this.isPlaying = false;
          this.activeProxyMode = null;
        }
      } catch (error) {

        this.handlePlaybackFailure(nextAudio, {
          reason: 'playback-exception',
          delay: 1000,
        });
      }
    },
    
    pauseAudio() {
      if (this.audioElement) {
        this.audioElement.pause();
        this.isPlaying = false;
      }
    },
    
    resumeAudio() {
      if (isIOSDevice() && this.pendingPlayAudio) {

        const audio = this.pendingPlayAudio;
        this.pendingPlayAudio = null;
        const forceProxyMode = audio?._proxyMode || null;
        const nextAudio = { ...audio };
        delete nextAudio._proxyMode;
        this.playAudio(nextAudio, { forceProxyMode });
        return;
      }
      
      if (this.audioElement) {
        this.audioElement.play()
          .then(() => {
            this.isPlaying = true;

          })
          .catch(error => {

            this.isPlaying = false;
          });
      }
    },
    
    stopAudio() {
      clearPendingAutoAdvanceTimer();
      if (managedPlaybackPrefetchTimer) {
        clearTimeout(managedPlaybackPrefetchTimer);
        managedPlaybackPrefetchTimer = null;
      }
      this.playbackSessionId += 1;
      this.handledFailureSessionId = 0;
      this.activeProxyMode = null;
      this.pendingPlayAudio = null;

      if (this.audioElement) {
        resetNativeAudioElement(this.audioElement);
        this.isPlaying = false;
        this.currentTime = 0;
        this.duration = 0;
      }
    },
    
    updateCurrentTime(time) {
      if (this.audioElement) {
        this.audioElement.currentTime = time;
        this.currentTime = time;
      }
    },
    
    updateDuration(duration) {
      this.duration = duration;
    },
    
    updateVolume(volume) {
      this.volume = volume;
      saveToStorage(VOLUME_STORAGE_KEY, volume);
      if (this.audioElement) {
        this.audioElement.volume = volume;
      }
    },
    
    hydrateScopedData() {
      this.playHistory = loadScopedFromStorage(PLAY_HISTORY_STORAGE_KEY, []);
      this.favorites = loadScopedFromStorage(FAVORITES_STORAGE_KEY, []);
    },
    
    async addToHistory(audio) {
      this.playHistory = this.playHistory.filter(item => item.id !== audio.id);
      this.playHistory.unshift({
        ...audio,
        playTime: new Date().toISOString()
      });
      if (this.playHistory.length > 50) {
        this.playHistory = this.playHistory.slice(0, 50);
      }
      saveScopedToStorage(PLAY_HISTORY_STORAGE_KEY, this.playHistory);
      
      if (!hasStoredUserInfo()) {
        return
      }
      
      userDataApi.addPlayHistory(audio).catch(err => {

      })
    },
    
    async clearPlayHistory() {
      this.playHistory = [];
      saveScopedToStorage(PLAY_HISTORY_STORAGE_KEY, []);
      markCollectionCleared('playHistory');
      
      if (!hasStoredUserInfo()) {
        return
      }
      
      userDataApi.clearPlayHistory().catch(err => {

      })
    },
    
    async removeFromHistory(audioId) {
      this.playHistory = this.playHistory.filter(item => item.id !== audioId);
      saveScopedToStorage(PLAY_HISTORY_STORAGE_KEY, this.playHistory);
      markItemDeleted('playHistory', audioId);
      
      if (!hasStoredUserInfo()) {
        if (this.currentAudio && this.currentAudio.id === audioId) {
          this.stopAudio();
          this.currentAudio = null;
        }
        return
      }
      
      userDataApi.removePlayHistory(audioId).catch(err => {

      })
      
      if (this.currentAudio && this.currentAudio.id === audioId) {
        this.stopAudio();
        this.currentAudio = null;
      }
    },

    saveLyricsCache(audioId, lyricsData) {
      const normalizedLyrics = normalizeLyricsLines(lyricsData);
      const index = this.playHistory.findIndex(item => item.id === audioId);
      if (index !== -1) {
        this.playHistory[index] = {
          ...this.playHistory[index],
          lyricsCache: normalizedLyrics
        };
        saveScopedToStorage(PLAY_HISTORY_STORAGE_KEY, this.playHistory);
      }
      
      if (this.currentAudio && this.currentAudio.id === audioId) {
        this.currentAudio = {
          ...this.currentAudio,
          lyricsCache: normalizedLyrics
        };
      }
    },
    
    getLyricsCache(audioId) {
      const historyItem = this.playHistory.find(item => item.id === audioId);
      return historyItem?.lyricsCache
        ? normalizeLyricsLines(historyItem.lyricsCache)
        : null;
    },
    
    setPlayMode(mode) {
      this.playMode = mode;
      saveToStorage(PLAY_MODE_STORAGE_KEY, this.playMode);
    },
    
    async playNext(options = {}) {
      const { fromPlaybackError = false } = options;
      clearPendingAutoAdvanceTimer();

      if (!this.currentAudio) return;
      
      if (this.playQueue.length > 0) {
        const failedTrackIds = new Set(this.recentFailedTrackIds);
        let nextAudio = null;

        while (this.playQueue.length > 0) {
          const candidate = this.playQueue.shift();
          const candidateId = this.getTrackId(candidate);

          if (!fromPlaybackError || !failedTrackIds.has(candidateId)) {
            nextAudio = candidate;
            break;
          }
        }

        if (nextAudio) {
          await this.playAudio(nextAudio, { preserveFailures: fromPlaybackError });
          return;
        }
      }
      
      const playbackList = this.getPlaybackList();
      if (playbackList.length === 0) {
        if (fromPlaybackError) {
          this.stopAudio();
          toastWarning('没有可播放的下一首，已停止自动切歌');
        }
        return;
      }

      const currentId = this.getTrackId(this.currentAudio);
      const currentIndex = playbackList.findIndex(item => this.getTrackId(item) === currentId);
      const failedTrackIds = new Set(fromPlaybackError ? this.recentFailedTrackIds : []);
      const canPlayCandidate = (track) => {
        const trackId = this.getTrackId(track);
        if (!trackId) {
          return false;
        }

        if (fromPlaybackError && failedTrackIds.has(trackId)) {
          return false;
        }

        return true;
      };
      let nextAudio = null;
      
      switch (this.playMode) {
        case 'single':
          if (!fromPlaybackError) {
            nextAudio = this.currentAudio;
            break;
          }

          if (currentIndex !== -1) {
            nextAudio = [...playbackList.slice(currentIndex + 1), ...playbackList.slice(0, currentIndex)]
              .find(canPlayCandidate);
          } else {
            nextAudio = playbackList.find(canPlayCandidate);
          }
          break;
        case 'random':
          {
            const randomPool = playbackList.filter((track) => {
              const trackId = this.getTrackId(track);
              if (!trackId) {
                return false;
              }

              if (trackId === currentId && playbackList.length > 1) {
                return false;
              }

              return !fromPlaybackError || !failedTrackIds.has(trackId);
            });

            if (randomPool.length > 0) {
              const randomIndex = Math.floor(Math.random() * randomPool.length);
              nextAudio = randomPool[randomIndex];
            }
          }
          break;
        case 'loop':
          if (currentIndex !== -1) {
            nextAudio = [...playbackList.slice(currentIndex + 1), ...playbackList.slice(0, currentIndex)]
              .find(canPlayCandidate);
          } else {
            nextAudio = playbackList.find(canPlayCandidate);
          }
          break;
        case 'sequence':
        default:
          if (currentIndex !== -1) {
            nextAudio = playbackList.slice(currentIndex + 1).find(canPlayCandidate);
          } else {
            nextAudio = playbackList.find(canPlayCandidate);
          }
          break;
      }

      if (!nextAudio) {
        if (fromPlaybackError) {
          this.stopAudio();
          toastWarning('连续播放失败，已停止自动切歌');
        }
        return;
      }

      await this.playAudio(nextAudio, { preserveFailures: fromPlaybackError });
    },
    
    async playPrevious() {
      if (!this.currentAudio) return;
      
      const playbackList = this.getPlaybackList();
      if (playbackList.length === 0) return;
      const currentId = this.getTrackId(this.currentAudio);
      const currentIndex = playbackList.findIndex(item => this.getTrackId(item) === currentId);
      let previousAudio = null;
      
      switch (this.playMode) {
        case 'single':
          previousAudio = this.currentAudio;
          break;
        case 'random':
          previousAudio = playbackList[Math.floor(Math.random() * playbackList.length)];
          break;
        case 'loop':
          if (currentIndex !== -1) {
            const previousTracks = [...playbackList.slice(0, currentIndex)].reverse();
            previousAudio = previousTracks[0] || playbackList[playbackList.length - 1];
          }
          break;
        case 'sequence':
        default:
          if (currentIndex !== -1) {
            if (currentIndex > 0) {
              previousAudio = playbackList[currentIndex - 1];
            }
          }
          break;
      }

      if (previousAudio) {
        await this.playAudio(previousAudio);
      }
    },
    
    async playSpecific(audio) {
      await this.playAudio(audio);
    },
    
    setPlaylist(tracks) {
      this.playContext = normalizePlaybackContext(tracks);
      this.scheduleManagedPlaybackPrefetch(null, 2);
    },
    
    addToFavorites(audio) {


      
      if (!this.favoriteIdSet.has(audio.id)) {
        this.favorites.unshift({
          ...audio,
          favoriteTime: new Date().toISOString()
        });
        saveScopedToStorage(FAVORITES_STORAGE_KEY, this.favorites);

        toastSuccess(`已收藏 ${audio.title}`)
        
        if (!hasStoredUserInfo()) {

          return
        }

        userDataApi.updateFavorites(this.favorites)
          .then((response) => {

            if (response && response.success) {

            } else {

            }
          })
          .catch(err => {



          })
      } else {

      }
    },
    
    removeFromFavorites(audioId) {


      
      const audio = this.favorites.find(item => item.id === audioId);
      const title = audio?.title || '该歌曲';
      
      this.favorites = this.favorites.filter(item => item.id !== audioId);
      saveScopedToStorage(FAVORITES_STORAGE_KEY, this.favorites);
      markItemDeleted('favorites', audioId);

      toastInfo(`已取消收藏: ${title}`)
      
      if (!hasStoredUserInfo()) {

        return
      }
      

      
      userDataApi.removeFavorite(audioId)
        .then((response) => {

          if (response && response.success) {

          } else {

          }
        })
        .catch(err => {



        })
    },
    
    toggleFavorite(audio) {
      if (this.favoriteIdSet.has(audio.id)) {
        this.removeFromFavorites(audio.id);
        return false;
      } else {
        this.addToFavorites(audio);
        return true;
      }
    },
    
    isFavorite(audioId) {
      return this.favoriteIdSet.has(audioId);
    },
    
    clearFavorites() {
      this.favorites = [];
      saveScopedToStorage(FAVORITES_STORAGE_KEY, []);
      markCollectionCleared('favorites');
      
      if (!hasStoredUserInfo()) {
        return
      }
      
      userDataApi.clearFavorites().catch(err => {

      })
    }
  }
});
