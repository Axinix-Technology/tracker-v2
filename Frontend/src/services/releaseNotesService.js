/**
 * releaseNotesService.js
 * Release notes manager with backend database persistence (Populate API)
 * and per-user local storage view capture.
 */

import axiosInstance from '../api/axiosInstance';

const STORAGE_KEY_PREFIX = 'tracker_seen_release_';
const SESSION_CACHE_KEY = 'tracker_release_notes_cache_v1';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

let cachedReleases = null;
let inflightPromise = null;

/**
 * Fetch all published release notes dynamically from the database via the Populate API.
 * Cached in memory + sessionStorage for 30 minutes so page reloads don't re-fetch.
 * @param {{ force?: boolean }} [options]
 * @returns {Promise<Array>}
 */
export async function fetchReleaseNotes({ force = false } = {}) {
  if (!force) {
    if (Array.isArray(cachedReleases)) {
      return cachedReleases;
    }
    try {
      const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.data) && Date.now() - (parsed.ts || 0) < CACHE_TTL_MS) {
          cachedReleases = parsed.data;
          return cachedReleases;
        }
      }
    } catch (_) {
      // Ignore malformed cache
    }
  }

  if (inflightPromise && !force) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const res = await axiosInstance.post('/populate/read/release_notes', {
        filter: { is_published: true, meta_status: { $ne: 'deleted' } },
        sort: { release_date: -1, created_at: -1 },
        limit: 50,
      });

      const dbList = res?.data?.data;
      const normalized = Array.isArray(dbList)
        ? dbList.map((item) => ({
            _id: item._id,
            version: item.version,
            releaseDate: item.releaseDate ? item.releaseDate.split('T')[0] : '',
            title: item.title,
            tagline: item.tagline || '',
            type: item.type || 'Platform Update',
            isLatest: Boolean(item.isLatest),
            categories: {
              features: item.categories?.features || [],
              improvements: item.categories?.improvements || [],
              security: item.categories?.security || [],
              fixes: item.categories?.fixes || [],
            },
          }))
        : [];

      cachedReleases = normalized;
      try {
        sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: normalized }));
      } catch (_) {}
      return normalized;
    } catch (err) {
      console.debug('[releaseNotesService] Error fetching release notes from Populate API:', err.message);
      return cachedReleases || [];
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}

export function getCachedReleases() {
  return cachedReleases || [];
}

export function getLatestRelease() {
  const list = getCachedReleases();
  return list.length > 0 ? list[0] : null;
}

/**
 * Checks if the user has already viewed the given release version.
 * @param {string} userId - Current user ID or unique identifier
 * @param {string} version - Semantic version string (e.g., '3.1.4')
 * @returns {boolean}
 */
export function hasUserSeenRelease(userId, version) {
  if (!version) return true;
  try {
    const cleanVer = String(version).replace(/^v/, '');
    const key = `${STORAGE_KEY_PREFIX}${userId || 'global'}_v${cleanVer}`;
    return localStorage.getItem(key) === 'true';
  } catch (e) {
    return false;
  }
}

/**
 * Marks the release version as viewed for the user in localStorage and optionally records view in DB.
 * @param {string} userId - Current user ID or unique identifier
 * @param {string} version - Semantic version string (e.g., '3.1.4')
 * @param {string} [releaseId] - MongoDB document ID if available
 */
export async function markReleaseAsSeen(userId, version, releaseId = null) {
  if (!version) return;
  const cleanVer = String(version).replace(/^v/, '');
  try {
    const key = `${STORAGE_KEY_PREFIX}${userId || 'global'}_v${cleanVer}`;
    localStorage.setItem(key, 'true');
    localStorage.setItem(`tracker_last_seen_release_ver_${userId || 'global'}`, cleanVer);
  } catch (e) {
    console.warn('Failed to save release note view state to localStorage:', e);
  }

  // Optionally record in database if user is authenticated
  if (userId && releaseId) {
    try {
      await axiosInstance.post(`/populate/update/release_notes/${releaseId}`, {
        $addToSet: {
          seenBy: { employeeId: userId, viewedAt: new Date() },
        },
      });
    } catch (_) {
      // Non-blocking
    }
  }
}

/**
 * Trigger opening the Release Notes modal from anywhere in the application.
 * @param {string} [targetVersion] - Optional specific version to focus on
 */
export function triggerReleaseNotesModal(targetVersion = null) {
  window.dispatchEvent(
    new CustomEvent('tracker:open-release-notes', {
      detail: { version: targetVersion },
    })
  );
}
