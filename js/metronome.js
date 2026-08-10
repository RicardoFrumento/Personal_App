// Web Audio metronome using the lookahead scheduler pattern (see Chris
// Wilson's "A Tale of Two Clocks"). setInterval alone is not accurate enough
// for audio timing — its drift becomes audible within seconds — so a
// setInterval poll only *schedules* clicks against AudioContext.currentTime,
// which is sample-accurate. Never call an oscillator's start() with "now".
//
// iOS: AudioContext must be created/resumed inside a user gesture (call
// start() directly from a click handler) or it stays suspended forever.

const LOOKAHEAD_MS = 25; // how often the scheduler polls
const SCHEDULE_AHEAD_S = 0.1; // how far ahead of currentTime to schedule clicks

export function createMetronome({ onBeat } = {}) {
  let audioCtx = null;
  let schedulerTimerId = null;
  let rafId = null;
  let wakeLock = null;

  let bpm = 100;
  let beatsPerBar = 4;
  let running = false;
  let currentBeat = 0;
  let nextNoteTime = 0;
  const scheduledBeats = []; // [{ beat, time }], time in AudioContext coords, for the visual callback

  function ensureAudioContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function scheduleClick(beatNumber, time) {
    const isDownbeat = beatNumber % beatsPerBar === 0;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = isDownbeat ? 1500 : 1000;
    gain.gain.setValueAtTime(isDownbeat ? 0.7 : 0.4, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    osc.start(time);
    osc.stop(time + 0.06);
    scheduledBeats.push({ beat: beatNumber, time });
  }

  function advanceNote() {
    nextNoteTime += 60.0 / bpm;
    currentBeat = (currentBeat + 1) % beatsPerBar;
  }

  function scheduler() {
    while (nextNoteTime < audioCtx.currentTime + SCHEDULE_AHEAD_S) {
      scheduleClick(currentBeat, nextNoteTime);
      advanceNote();
    }
  }

  // Fires onBeat in sync with the *actual* audio output rather than when it
  // was scheduled, by waiting for AudioContext.currentTime to catch up.
  function visualLoop() {
    const now = audioCtx.currentTime;
    while (scheduledBeats.length && scheduledBeats[0].time <= now) {
      const { beat } = scheduledBeats.shift();
      onBeat?.(beat, beat % beatsPerBar === 0);
    }
    if (running) rafId = requestAnimationFrame(visualLoop);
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

  // Call directly from a click handler (user gesture) — see module docblock.
  function start({ bpm: startBpm, beatsPerBar: startBeats } = {}) {
    if (running) return;
    if (startBpm) bpm = startBpm;
    if (startBeats) beatsPerBar = startBeats;

    ensureAudioContext();
    currentBeat = 0;
    nextNoteTime = audioCtx.currentTime + 0.05;
    scheduledBeats.length = 0;
    running = true;
    schedulerTimerId = setInterval(scheduler, LOOKAHEAD_MS);
    rafId = requestAnimationFrame(visualLoop);
    requestWakeLock();
  }

  function stop() {
    running = false;
    if (schedulerTimerId) clearInterval(schedulerTimerId);
    if (rafId) cancelAnimationFrame(rafId);
    schedulerTimerId = null;
    rafId = null;
    scheduledBeats.length = 0;
    releaseWakeLock();
  }

  function setBpm(newBpm) {
    bpm = newBpm;
  }

  function setBeatsPerBar(n) {
    beatsPerBar = n;
  }

  function isRunning() {
    return running;
  }

  function getBpm() {
    return bpm;
  }

  return { start, stop, setBpm, setBeatsPerBar, isRunning, getBpm };
}
