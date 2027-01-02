const episodes = {
  dramaV: ["01.mp3", "02.mp3", "03.mp3", "04.mp3", "05.mp3", "06.mp3", "07.mp3", "08.mp3", "09.mp3", "10.mp3", "11.mp3", "12.mp3", "13.mp3", "14.mp3", "15.mp3", "16.mp3", "17.mp3", "18.mp3"],
  dramaW: ["01.mp3", "02.mp3", "03.mp3", "04.mp3", "05.mp3", "06.mp3", "07.mp3", "08.mp3", "09.mp3", "10.mp3", "11.mp3", "12.mp3", "13.mp3", "14.mp3", "15.mp3", "16.mp3", "17.mp3", "18.mp3", "19.mp3", "20.mp3"],
  dramaX: ["01.mp3", "02.mp3", "03.mp3", "04.mp3", "05.mp3", "06.mp3", "07.mp3", "08.mp3", "09.mp3", "10.mp3", "11.mp3", "12.mp3", "13.mp3", "14.mp3", "15.mp3", "16.mp3", "17.mp3", "18.mp3", "19.mp3", "20.mp3", "21.mp3"],
  dramaY: ["01.mp3", "02.mp3", "03.mp3", "04.mp3", "05.mp3", "06.mp3", "07.mp3", "08.mp3", "09.mp3", "10.mp3", "11.mp3", "12.mp3", "13.mp3", "14.mp3", "15.mp3", "16.mp3", "17.mp3", "18.mp3", "19.mp3", "20.mp3"],
  dramaZ: ["01.mp3", "02.mp3", "03.mp3", "04.mp3", "05.mp3", "06.mp3", "07.mp3", "08.mp3", "09.mp3", "10.mp3", "11.mp3", "12.mp3", "13.mp3", "14.mp3", "15.mp3", "16.mp3", "17.mp3", "18.mp3", "19.mp3"],
  song1: ["01.mp3","02.mp3"],
//
//  dramaXXX: ["01.mp3", "02.mp3", "03.mp3", "04.mp3", "05.mp3", "06.mp3", "07.mp3", "08.mp3", "09.mp3", "10.mp3", "11.mp3", "12.mp3", "13.mp3", "14.mp3", "15.mp3", "16.mp3", "17.mp3", "18.mp3", "19.mp3", "20.mp3", "21.mp3", "22.mp3", "23.mp3", "24.mp3", "25.mp3"],
//
// GenNum:
// https://doveletchan3.github.io/murphychan/GenNum.html
//
// Firebase (doveletchan account)
// https://console.firebase.google.com/u/2/project/radiodrama-1002f/database/radiodrama-1002f-default-rtdb/data?pli=1
//
};

// Define starting episodes for each drama
const startingEpisodes = {
  dramaV: 1,  // Start displaying from episode 1
  dramaW: 1,  // Start displaying from episode 1
  dramaX: 1,  // Start displaying from episode 1
  dramaY: 1,  // Start displaying from episode 1
  dramaZ: 1,  // Start displaying from episode 1
  song1: 1, // Start displaying from episode 1
};

// Define the increment value for each drama
const episodeIncrements = {
  dramaV: 1, // Increment by 1
  dramaW: 1, // Increment by 1
  dramaX: 1, // Increment by 1
  dramaY: 1, // Increment by 1 
  dramaZ: 1, // Increment by 1   
  song1: 1, // Increment by 1
};

const audioPlayer = document.getElementById("audio-player");
const audioStatus = document.getElementById("audio-status");
const playPauseBtn = document.getElementById("play-pause-btn");
const playIcon = document.getElementById("play-icon");
const pauseIcon = document.getElementById("pause-icon");
const stopBtn = document.getElementById("stop-btn");
const fullscreenBtn = document.getElementById("fullscreen-btn");
const refreshBtn = document.getElementById("refresh-btn");
const dimOverlay = document.getElementById("dim-overlay");

let activeDramaButton = null; // To track the active drama button
let activeEpisodeButton = null; // To track the active episode button
let isPlaying = false;

// --- Audio playback (GitHub Pages primary -> exact-commit jsDelivr -> raw GitHub -> Blob fallback) ---
// Replaced automatically by .github/workflows/deploy.yml on each push to main
const APP_VERSION = "2.353";
const GITHUB_REF = "__GITHUB_SHA__".startsWith("__") ? "main" : "__GITHUB_SHA__";
const SOURCE_LOAD_TIMEOUT_MS = 8000;

let currentTrack = null;
let audioSourceIndex = 0;
let audioRetryTimer = null;
let audioLoadTimeout = null;
let playRequestId = 0;
let currentBlobUrl = null;

function revokeCurrentBlobUrl() {
  if (currentBlobUrl) {
    URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = null;
  }
}

function getTrackSources(drama, episode) {
  const path = `audio/${drama}/${episode}`;
  return [
    {
      label: "Pages",
      type: "url",
      url: path
    },
    {
      label: "CDN",
      type: "url",
      url: `https://cdn.jsdelivr.net/gh/doveletchan3/murphychan@${GITHUB_REF}/${path}`
    },
    {
      label: "GitHub",
      type: "url",
      url: `https://raw.githubusercontent.com/doveletchan3/murphychan/${GITHUB_REF}/${path}`
    },
    {
      label: "GitHub-Blob",
      type: "blob",
      url: `https://raw.githubusercontent.com/doveletchan3/murphychan/${GITHUB_REF}/${path}`
    }
  ];
}

function clearAudioRetryTimer() {
  if (audioRetryTimer) {
    clearTimeout(audioRetryTimer);
    audioRetryTimer = null;
  }
  if (audioLoadTimeout) {
    clearTimeout(audioLoadTimeout);
    audioLoadTimeout = null;
  }
}

function setAudioStatus(message, isError = false) {
  if (!audioStatus) return;
  audioStatus.textContent = message;
  audioStatus.classList.toggle("is-error", isError);
}

// Show version briefly on load so we can confirm iPad Home Screen app updated
setAudioStatus(`v${APP_VERSION}`);

function getMediaErrorLabel(err) {
  if (!err) return "UNKNOWN";
  switch (err.code) {
    case 1: return "ABORTED";
    case 2: return "NETWORK";
    case 3: return "DECODE";
    case 4: return "SRC_NOT_SUPPORTED";
    default: return `CODE_${err.code}`;
  }
}

async function tryNextSource(requestId, reasonLabel) {
  if (requestId !== playRequestId || !currentTrack) return;

  const failedSource = currentTrack.sources[audioSourceIndex];
  if (audioSourceIndex + 1 < currentTrack.sources.length) {
    audioSourceIndex += 1;
    const nextSource = currentTrack.sources[audioSourceIndex];
    setAudioStatus(`切換來源 (${nextSource.label})...`);

    clearAudioRetryTimer();
    if (nextSource.type === "blob") {
      try {
        await loadAndPlayAsBlob(nextSource.url, requestId);
      } catch (e) {
        if (requestId !== playRequestId) return;
        setAudioStatus(`播放失敗 (${reasonLabel} / ${e.message}) [v${APP_VERSION}]`, true);
      }
    } else {
      loadAndPlayUrl(nextSource.url, requestId, false, nextSource.label);
    }
  } else {
    let httpInfo = "";
    try {
      const resp = await fetch(failedSource.url, { method: "HEAD" });
      httpInfo = ` / HTTP ${resp.status}`;
    } catch (e) {
      httpInfo = " / 無法連線";
    }
    if (requestId !== playRequestId) return;
    setAudioStatus(`播放失敗 (${reasonLabel}${httpInfo}) [v${APP_VERSION}]，請再按一次或按「重新整理」`, true);
  }
}

function loadAndPlayUrl(url, requestId, isBlob = false, sourceLabel = "CDN") {
  clearAudioRetryTimer();
  if (!isBlob) revokeCurrentBlobUrl();
  setAudioStatus(`載入中 (${sourceLabel})...`);
  audioPlayer.pause();
  audioPlayer.src = url;
  audioPlayer.load();

  // If a CDN hangs without firing an error event, auto-fallback after timeout
  if (!isBlob) {
    audioLoadTimeout = setTimeout(() => {
      if (requestId !== playRequestId) return;
      if (audioPlayer.readyState < 2) {
        console.warn(`Audio load timeout (${sourceLabel})`);
        tryNextSource(requestId, "TIMEOUT");
      }
    }, SOURCE_LOAD_TIMEOUT_MS);
  }

  const playPromise = audioPlayer.play();
  if (playPromise && typeof playPromise.catch === "function") {
    playPromise.catch((err) => {
      // Ignore AbortError when user switches episodes rapidly
      if (err && err.name === "AbortError") return;
      if (requestId !== playRequestId) return;
      console.warn("Audio play() rejected:", err);
      if (err && err.name === "NotAllowedError") {
        setAudioStatus("已載入，請按 ▶ 播放");
      } else {
        setAudioStatus(`無法播放 (${err ? err.name : "ERROR"}) [v${APP_VERSION}]`, true);
      }
    });
  }
}

async function loadAndPlayAsBlob(url, requestId) {
  clearAudioRetryTimer();
  setAudioStatus("下載音訊中 (相容模式)...");
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  const buf = await resp.arrayBuffer();
  if (requestId !== playRequestId) return;
  revokeCurrentBlobUrl();
  const blob = new Blob([buf], { type: "audio/mpeg" });
  currentBlobUrl = URL.createObjectURL(blob);
  loadAndPlayUrl(currentBlobUrl, requestId, true, "相容模式");
}

// --- Screen Wake Lock (keeps screen awake while audio is playing) ---
let wakeLock = null;
let isRequestingWakeLock = false;

async function requestWakeLock() {
  if (!('wakeLock' in navigator)) return;
  if (wakeLock && !wakeLock.released) return;
  if (isRequestingWakeLock) return; // Prevent duplicate concurrent requests

  isRequestingWakeLock = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    wakeLock = lock;
    wakeLock.addEventListener('release', () => {
      if (wakeLock === lock) {
        wakeLock = null;
      }
    });
  } catch (err) {
    console.warn(`Wake Lock request failed: ${err.name}, ${err.message}`);
  } finally {
    isRequestingWakeLock = false;
  }
}

async function releaseWakeLock() {
  if (wakeLock) {
    try {
      await wakeLock.release();
    } catch (err) {
      console.warn(`Wake Lock release failed: ${err.name}, ${err.message}`);
    } finally {
      wakeLock = null;
    }
  }
}

// --- Auto-Dim during playback (Software Dimming to save battery & eyes) ---
const DIM_IDLE_DELAY = 3 * 60 * 1000; // 3 minutes of inactivity before dimming
let dimTimer = null;

function dimScreen() {
  if (isPlaying && !audioPlayer.paused && dimOverlay) {
    dimOverlay.classList.add("active");
  }
}

function wakeFromDim(e) {
  if (e) {
    e.stopPropagation();
    e.preventDefault();
  }
  if (dimOverlay) {
    dimOverlay.classList.remove("active");
  }
  resetDimTimer();
}

function cancelDimTimer() {
  if (dimTimer) {
    clearTimeout(dimTimer);
    dimTimer = null;
  }
}

function resetDimTimer() {
  cancelDimTimer();
  // Only schedule dimming if audio is actively playing
  if (isPlaying && !audioPlayer.paused) {
    dimTimer = setTimeout(dimScreen, DIM_IDLE_DELAY);
  }
}

function clearDim() {
  cancelDimTimer();
  if (dimOverlay) {
    dimOverlay.classList.remove("active");
  }
}

if (dimOverlay) {
  // Tap/click overlay to wake screen up without triggering underlying buttons
  dimOverlay.addEventListener("click", wakeFromDim);
  dimOverlay.addEventListener("touchend", wakeFromDim);
}

// Reset idle dim timer on any user activity (tap, click, key, scroll) when not dimmed
["pointerdown", "keydown", "scroll", "touchstart"].forEach((evt) => {
  window.addEventListener(evt, () => {
    if (dimOverlay && !dimOverlay.classList.contains("active")) {
      resetDimTimer();
    }
  }, { passive: true });
});

// Re-acquire wake lock when returning to the tab if audio is still playing
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible') {
    if (!audioPlayer.paused && isPlaying) {
      await requestWakeLock();
      resetDimTimer();
    }
  } else {
    cancelDimTimer();
  }
});

// Keep UI state and Wake Lock in sync with audio player events
audioPlayer.addEventListener("play", () => {
  isPlaying = true;
  playIcon.style.display = "none";
  pauseIcon.style.display = "inline";
  requestWakeLock();
  resetDimTimer();
});

audioPlayer.addEventListener("pause", () => {
  isPlaying = false;
  playIcon.style.display = "inline";
  pauseIcon.style.display = "none";
  releaseWakeLock();
  cancelDimTimer();
});

audioPlayer.addEventListener("playing", () => {
  clearAudioRetryTimer();
  setAudioStatus("");
});

audioPlayer.addEventListener("error", async () => {
  if (!currentTrack || !audioPlayer.getAttribute("src")) return;

  const requestId = playRequestId;
  const errLabel = getMediaErrorLabel(audioPlayer.error);
  const failedSource = currentTrack.sources[audioSourceIndex];
  console.warn(`Audio error (${errLabel}) via ${failedSource?.label} on ${currentTrack.drama}/${currentTrack.episode}`);

  await tryNextSource(requestId, errLabel);
});

audioPlayer.addEventListener("ended", () => {
  isPlaying = false;
  playIcon.style.display = "inline";
  pauseIcon.style.display = "none";
  releaseWakeLock(); // Release wake lock so iPad system screen timeout can turn off display
  cancelDimTimer();  // Stop dim timer, but keep black screen so it doesn't suddenly flash the bright menu
});

// --- Played-episode tracking (localStorage + Firebase Realtime Database sync) ---
const firebaseConfig = {
  apiKey: "AIzaSyB1gPFcXBFlEYNS0kdJvermJfYXJGrVJv0",
  authDomain: "radiodrama-1002f.firebaseapp.com",
  databaseURL: "https://radiodrama-1002f-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "radiodrama-1002f",
  storageBucket: "radiodrama-1002f.firebasestorage.app",
  messagingSenderId: "312868359953",
  appId: "1:312868359953:web:a87328832b45cee353c6b0",
  measurementId: "G-TEBSJ8ZVVF"
};

let playedRef = null;
if (typeof firebase !== "undefined") {
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    playedRef = firebase.database().ref("playedEpisodes");
  } catch (err) {
    console.warn("Firebase init failed:", err);
  }
}

const STORAGE_KEY = "playedEpisodes";
let playedEpisodes = loadPlayedEpisodes();

function loadPlayedEpisodes() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? new Set(JSON.parse(stored)) : new Set();
  } catch (e) {
    return new Set();
  }
}

function savePlayedEpisodes() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...playedEpisodes]));
  } catch (e) {}
}

function episodeKey(drama, episode) {
  return `${drama}/${episode}`;
}

function toSafeFirebaseKey(value) {
  return value.replace(/[.#$\[\]/]/g, "_");
}

function refreshEpisodePlayedStyles() {
  if (!activeDramaButton) return;
  const drama = activeDramaButton.dataset.drama;
  const episodeDiv = document.getElementById("episode-buttons");
  if (!episodeDiv) return;
  for (const button of episodeDiv.children) {
    const episode = button.dataset.episode;
    if (!episode) continue;
    button.classList.toggle(
      "episode-played",
      playedEpisodes.has(episodeKey(drama, episode))
    );
  }
}

function syncEpisodeToFirebase(drama, episode) {
  if (!playedRef) return;
  playedRef
    .child(drama)
    .child(toSafeFirebaseKey(episode))
    .set(episode)
    .catch((err) => console.warn("Firebase write failed:", err));
}

if (playedRef) {
  playedRef.on(
    "value",
    (snapshot) => {
      const data = snapshot.val();
      const syncedEpisodes = new Set();

      if (data && typeof data === "object") {
        Object.entries(data).forEach(([drama, episodesMap]) => {
          if (episodesMap && typeof episodesMap === "object") {
            Object.values(episodesMap).forEach((episode) => {
              if (typeof episode === "string") {
                syncedEpisodes.add(episodeKey(drama, episode));
              }
            });
          }
        });
      }

      playedEpisodes = syncedEpisodes;
      savePlayedEpisodes();
      refreshEpisodePlayedStyles();
    },
    (err) => {
      console.warn("Firebase sync error:", err);
    }
  );
}
// ---------------------------------------------------------------------

function loadEpisodes(drama) {
  const episodeDiv = document.getElementById("episode-buttons");
  episodeDiv.innerHTML = ""; // Clear episode buttons

  // Highlight the active drama button
  if (activeDramaButton) resetButtonStyle(activeDramaButton); // Reset previous drama button
  const dramaButtons = document.getElementById("drama-buttons").children;
  for (let button of dramaButtons) {
    if (button.dataset.drama === drama) {
      activeDramaButton = button;
      setActiveButtonStyle(button); // Highlight selected drama button
    }
  }

  const startEpisode = startingEpisodes[drama] || 1; // Default to 1 if not specified
  const increment = episodeIncrements[drama] || 1; // Default to increment by 1

  // Add episode buttons for the selected drama
  if (episodes[drama]) {
    episodes[drama].forEach((episode, index) => {
      const displayedEpisodeNumber = startEpisode + index * increment;
      const button = document.createElement("button");
      button.textContent = ` ${displayedEpisodeNumber} `;
      button.dataset.episode = episode; // Store episode info
      button.onclick = () => playEpisode(button, drama, episode);

      // Mark as already-played if it's in our stored history
      if (playedEpisodes.has(episodeKey(drama, episode))) {
        button.classList.add("episode-played");
      }

      episodeDiv.appendChild(button);
    });
  }
}

function playEpisode(button, drama, episode) {
  const sources = getTrackSources(drama, episode);

  playRequestId += 1;
  currentTrack = { drama, episode, sources };
  audioSourceIndex = 0;

  loadAndPlayUrl(sources[0].url, playRequestId, false, sources[0].label);
  requestWakeLock();

  // Record this episode as played (persists locally and syncs to Firebase)
  playedEpisodes.add(episodeKey(drama, episode));
  savePlayedEpisodes();
  syncEpisodeToFirebase(drama, episode);
  button.classList.add("episode-played");

  // Highlight the active episode button
  if (activeEpisodeButton) resetButtonStyle(activeEpisodeButton); // Reset previous episode button
  setActiveButtonStyle(button); // Highlight current episode button
  activeEpisodeButton = button;

  // Google Analytics tracking
  if (typeof gtag === 'function') {
    gtag('event', 'play_episode', {
      drama_name: drama,
      episode_file: episode,
      episode_path: `${drama}/${episode}`
    });
  }
  
}

function setActiveButtonStyle(button) {
  button.classList.add("episode-active");
}

function resetButtonStyle(button) {
  button.classList.remove("episode-active");
}

// Play/Pause Button
playPauseBtn.addEventListener("click", () => {
  if (audioPlayer.paused) {
    audioPlayer.play();
    requestWakeLock();
  } else {
    audioPlayer.pause();
  }
});

// Stop Button
stopBtn.addEventListener("click", () => {
  clearAudioRetryTimer();
  setAudioStatus("");
  audioPlayer.pause();
  audioPlayer.currentTime = 0; // Reset to the beginning
  clearDim();
});

// Fullscreen Toggle (iPad Safari & standard browsers)
function getFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function isFullscreenSupported() {
  const el = document.documentElement;
  return Boolean(
    (document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
    (el.requestFullscreen || el.webkitRequestFullscreen)
  );
}

async function enterFullscreen() {
  if (!isFullscreenSupported() || getFullscreenElement()) return;
  try {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    }
  } catch (err) {
    console.warn(`Fullscreen request failed: ${err.name}, ${err.message}`);
  }
}

async function exitFullscreen() {
  if (!getFullscreenElement()) return;
  try {
    if (document.exitFullscreen) {
      await document.exitFullscreen();
    } else if (document.webkitExitFullscreen) {
      document.webkitExitFullscreen();
    }
  } catch (err) {
    console.warn(`Fullscreen exit failed: ${err.name}, ${err.message}`);
  }
}

function updateFullscreenButton() {
  if (!fullscreenBtn) return;
  fullscreenBtn.textContent = getFullscreenElement() ? "退出全螢幕" : "全螢幕";
}

if (fullscreenBtn) {
  const isStandalone =
    window.navigator.standalone === true ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: standalone)").matches;

  if (isStandalone) {
    fullscreenBtn.style.display = "none";
  } else {
    fullscreenBtn.addEventListener("click", async () => {
      if (!isFullscreenSupported()) {
        alert("請使用 Safari「分享」→「加入主畫面」以全螢幕開啟");
        return;
      }
      if (getFullscreenElement()) {
        await exitFullscreen();
      } else {
        await enterFullscreen();
      }
    });

    document.addEventListener("fullscreenchange", updateFullscreenButton);
    document.addEventListener("webkitfullscreenchange", updateFullscreenButton);
    updateFullscreenButton();

    // Attempt fullscreen on load (works in environments that allow it)
    // and fall back to entering on the first user interaction.
    enterFullscreen();
    document.addEventListener(
      "click",
      (event) => {
        if (fullscreenBtn.contains(event.target)) return;
        enterFullscreen();
      },
      { once: true }
    );
  }
}

// Refresh Page (cache-busted so iPadOS Home Screen Web App fetches latest index.html)
refreshBtn.addEventListener("click", () => {
  const url = new URL(location.href);
  url.searchParams.set("_r", Date.now());
  location.replace(url.toString());
});

// Disable pinch-to-zoom (iPadOS Safari ignores user-scalable=no)
["gesturestart", "gesturechange", "gestureend"].forEach((eventName) => {
  document.addEventListener(
    eventName,
    (event) => {
      event.preventDefault();
    },
    { passive: false }
  );
});

["touchstart", "touchmove"].forEach((eventName) => {
  document.addEventListener(
    eventName,
    (event) => {
      if (event.touches.length > 1) {
        event.preventDefault();
      }
    },
    { passive: false }
  );
});
