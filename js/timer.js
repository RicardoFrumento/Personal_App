// Shared timestamp-based timer used by focus and gym rest timers.
// State (startedAt + durationMs) is persisted to localStorage keyed by `key`
// so it survives a page reload while the app is backgrounded. Remaining time
// is always recomputed from Date.now() — never from counting ticks, since
// iOS suspends JS when the screen locks or the app is backgrounded.

const STORAGE_PREFIX = 'timer:';
const BEEP_DATA_URI = 'data:audio/wav;base64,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';

export function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createTimer(key, { onTick, onComplete, sound = true } = {}) {
  const storageKey = STORAGE_PREFIX + key;
  const audioEl = sound ? new Audio(BEEP_DATA_URI) : null;
  let intervalId = null;
  let wakeLock = null;

  function readState() {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeState(state) {
    if (state) localStorage.setItem(storageKey, JSON.stringify(state));
    else localStorage.removeItem(storageKey);
  }

  function remainingMs() {
    const state = readState();
    if (!state) return 0;
    return Math.max(0, state.startedAt + state.durationMs - Date.now());
  }

  function isRunning() {
    return readState() !== null;
  }

  async function requestWakeLock() {
    try {
      if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
    } catch {
      wakeLock = null;
    }
  }

  function releaseWakeLock() {
    try {
      wakeLock?.release();
    } catch {
      // already released
    }
    wakeLock = null;
  }

  function stopInterval() {
    if (intervalId) clearInterval(intervalId);
    intervalId = null;
  }

  function tick() {
    const remaining = remainingMs();
    onTick?.(remaining);
    if (remaining <= 0 && isRunning()) {
      complete();
    }
  }

  function complete() {
    writeState(null);
    stopInterval();
    releaseWakeLock();
    if (audioEl) {
      audioEl.currentTime = 0;
      audioEl.play().catch(() => {});
    }
    onComplete?.();
  }

  function runLoop() {
    stopInterval();
    intervalId = setInterval(tick, 250);
    tick();
  }

  // Must be called directly from a user-gesture handler (e.g. a click) so
  // the play()/pause() round trip unlocks audio playback on iOS Safari.
  async function start(durationMs) {
    if (audioEl) {
      try {
        audioEl.currentTime = 0;
        await audioEl.play();
        audioEl.pause();
        audioEl.currentTime = 0;
      } catch {
        // unlock best-effort; playback at completion may still fail on iOS
      }
    }
    writeState({ startedAt: Date.now(), durationMs });
    await requestWakeLock();
    runLoop();
  }

  // Call on page load to pick up a timer left running by a previous session.
  function resume() {
    if (!isRunning()) return false;
    requestWakeLock();
    runLoop();
    return true;
  }

  function stop() {
    writeState(null);
    stopInterval();
    releaseWakeLock();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isRunning()) tick();
  });

  return { start, resume, stop, isRunning, remainingMs };
}
