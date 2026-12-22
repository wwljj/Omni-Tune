import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import { normalizeTrack } from '../utils/track';
import {
  removeAccountStorage,
  writeAccountTextStorage,
} from '../utils/accountStorage';

const BILIBILI_COOKIE_DRAFT_STORAGE_KEY = 'bilibiliCookie';
const SEARCH_CACHE_DURATION_MS = 60 * 1000;
const SEARCH_CACHE_MAX_ENTRIES = 24;
const AUDIO_URL_CACHE_DURATION_MS = 10 * 60 * 1000;
const SEARCH_RESULT_CACHE = new Map();
const SEARCH_REQUEST_CACHE = new Map();
const AUDIO_URL_CACHE = new Map();
const AUDIO_URL_REQUEST_CACHE = new Map();

const getSearchCacheKey = (keyword, page, limit) =>
  `${String(keyword || '').trim().toLowerCase()}::${page}::${limit}`;

const getCachedSearchResult = (cacheKey) => {
  const cached = SEARCH_RESULT_CACHE.get(cacheKey);
  if (
    cached &&
    Date.now() - cached.timestamp < SEARCH_CACHE_DURATION_MS
  ) {
    return cached.data;
  }

  if (cached) {
    SEARCH_RESULT_CACHE.delete(cacheKey);
  }

  return null;
};

const setCachedSearchResult = (cacheKey, data) => {
  if (SEARCH_RESULT_CACHE.has(cacheKey)) {
    SEARCH_RESULT_CACHE.delete(cacheKey);
  }

  SEARCH_RESULT_CACHE.set(cacheKey, {
    data,
    timestamp: Date.now(),
  });

  while (SEARCH_RESULT_CACHE.size > SEARCH_CACHE_MAX_ENTRIES) {
    const oldestKey = SEARCH_RESULT_CACHE.keys().next().value;
    if (!oldestKey) {
      break;
    }

    SEARCH_RESULT_CACHE.delete(oldestKey);
  }
};

const getAudioUrlCacheKey = (bvid) => String(bvid || '').trim();

const getCachedAudioUrl = (cacheKey) => {
  const cached = AUDIO_URL_CACHE.get(cacheKey)
  if (
    cached &&
    Date.now() - cached.timestamp < AUDIO_URL_CACHE_DURATION_MS
  ) {
    return cached.url
  }

  if (cached) {
    AUDIO_URL_CACHE.delete(cacheKey)
  }

  return null
}

const setCachedAudioUrl = (cacheKey, url) => {
  if (!cacheKey || !url) {
    return
  }

  if (AUDIO_URL_CACHE.has(cacheKey)) {
    AUDIO_URL_CACHE.delete(cacheKey)
  }

  AUDIO_URL_CACHE.set(cacheKey, {
    url,
    timestamp: Date.now(),
  })

  while (AUDIO_URL_CACHE.size > SEARCH_CACHE_MAX_ENTRIES) {
    const oldestKey = AUDIO_URL_CACHE.keys().next().value
    if (!oldestKey) {
      break
    }

    AUDIO_URL_CACHE.delete(oldestKey)
  }
}

const bilibiliApi = {
  BASE_URL: API_BASE_URL,

  async setCookie(cookie) {
    try {
      await axios.post(
        `${this.BASE_URL}/cookie/set`,
        { cookie },
        { withCredentials: true }
      );
      writeAccountTextStorage(BILIBILI_COOKIE_DRAFT_STORAGE_KEY, cookie);
      return true;
    } catch (error) {

      return false;
    }
  },

  async getCookieStatus() {
    try {
      const response = await axios.get(`${this.BASE_URL}/cookie/get`, {
        withCredentials: true,
      });
      return response.data.data.hasCookie;
    } catch (error) {

      return false;
    }
  },

  async clearCookie() {
    try {
      await axios.delete(`${this.BASE_URL}/cookie/clear`, {
        withCredentials: true,
      });
      removeAccountStorage(BILIBILI_COOKIE_DRAFT_STORAGE_KEY);
      return true;
    } catch (error) {

      return false;
    }
  },

  async searchAudio(keyword, page = 1, limit = 20) {
    const cacheKey = getSearchCacheKey(keyword, page, limit);
    const cachedResult = getCachedSearchResult(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    if (SEARCH_REQUEST_CACHE.has(cacheKey)) {
      return SEARCH_REQUEST_CACHE.get(cacheKey);
    }

    const requestPromise = (async () => {
      try {
        const response = await axios.get(`${this.BASE_URL}/search`, {
          params: { keyword, page, limit },
          withCredentials: true,
        });

        if (!response.data || !response.data.data) {

          setCachedSearchResult(cacheKey, []);
          return [];
        }

        const normalizedResults = response.data.data.map((item) =>
          normalizeTrack(
            {
              ...item,
              bvid: item.bvid || item.id,
            }
          )
        );
        setCachedSearchResult(cacheKey, normalizedResults);
        return normalizedResults;
      } catch (error) {

        return [];
      } finally {
        SEARCH_REQUEST_CACHE.delete(cacheKey);
      }
    })();

    SEARCH_REQUEST_CACHE.set(cacheKey, requestPromise);

    return requestPromise;
  },

  async getAudioUrl(bvid) {
    const cacheKey = getAudioUrlCacheKey(bvid)
    if (!cacheKey) {
      return null
    }

    const cachedUrl = getCachedAudioUrl(cacheKey)
    if (cachedUrl) {
      return cachedUrl
    }

    if (AUDIO_URL_REQUEST_CACHE.has(cacheKey)) {
      return AUDIO_URL_REQUEST_CACHE.get(cacheKey)
    }

    const requestPromise = (async () => {
      try {
        const response = await axios.get(`${this.BASE_URL}/audio/url`, {
          params: { bvid },
          withCredentials: true,
        })

        if (!response.data || !response.data.success) {
          return null
        }

        const audioUrl = response.data.data.url
        if (audioUrl) {
          setCachedAudioUrl(cacheKey, audioUrl)
        }

        return audioUrl || null
      } catch (error) {
        return null
      } finally {
        AUDIO_URL_REQUEST_CACHE.delete(cacheKey)
      }
    })()

    AUDIO_URL_REQUEST_CACHE.set(cacheKey, requestPromise)

    return requestPromise
  }
};

export default bilibiliApi;
