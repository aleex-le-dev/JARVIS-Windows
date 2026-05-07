// ── Config ───────────────────────────────────────────────────────────────────
const WS_URL = window.location.protocol === "https:"
  ? `wss://${window.location.host}/ws`
  : `ws://${window.location.hostname}:${window.location.port || 8080}/ws`;

const RECONNECT_MS = 2500;
const LANG = "fr-FR";

// ── DOM ──────────────────────────────────────────────────────────────────────
const badgeEl      = document.getElementById("connection-badge");
const badgeLabelEl = document.getElementById("connection-label");
const statusEl     = document.getElementById("status-text");
const userTextEl   = document.getElementById("user-text");
const jarvisTextEl = document.getElementById("jarvis-text");
const micBtn       = document.getElementById("mic-btn");
const micIcon      = micBtn.querySelector(".mic-icon");
const stopIcon     = micBtn.querySelector(".stop-icon");
const micLabelEl   = document.getElementById("mic-label");
const stopBtn      = document.getElementById("stop-jarvis-btn");
const canvas       = document.getElementById("orb-canvas");

// ── Orb canvas (simple) ──────────────────────────────────────────────────────
const ctx = canvas.getContext("2d");
canvas.width = 220; canvas.height = 220;
const STATE_COLORS = {
  idle:      "#4fc3f7",
  listening: "#69f0ae",
  thinking:  "#ffd740",
  speaking:  "#ff6e40",
};
let orbPhase = 0;
function drawOrb(state) {
  orbPhase += state === "speaking" ? 0.08 : state === "thinking" ? 0.05 : 0.02;
  const cx = 110, cy = 110, r = 80;
  ctx.clearRect(0, 0, 220, 220);
  const color = STATE_COLORS[state] || STATE_COLORS.idle;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  const alpha = 0.55 + 0.25 * Math.sin(orbPhase);
  glow.addColorStop(0, color + "cc");
  glow.addColorStop(0.5, color + "55");
  glow.addColorStop(1, "transparent");
  ctx.beginPath();
  ctx.arc(cx, cy, r * (0.9 + 0.08 * Math.sin(orbPhase)), 0, Math.PI * 2);
  ctx.fillStyle = glow;
  ctx.fill();

  // Inner core
  const core = ctx.createRadialGradient(cx - 20, cy - 20, 0, cx, cy, r * 0.55);
  core.addColorStop(0, "#ffffff44");
  core.addColorStop(1, "transparent");
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = core;
  ctx.fill();
}

let currentState = "idle";
function animateOrb() {
  drawOrb(currentState);
  requestAnimationFrame(animateOrb);
}
animateOrb();

// ── State ────────────────────────────────────────────────────────────────────
const STATE_LABELS = { idle: "en attente", listening: "je vous écoute...", thinking: "en réflexion...", speaking: "jarvis répond..." };

function applyState(state) {
  document.body.className = `state-${state}`;
  currentState = state;
  statusEl.textContent = STATE_LABELS[state] || state;
  stopBtn.style.display = state === "speaking" ? "block" : "none";
  if (state === "listening") {
    micIcon.style.display = "none"; stopIcon.style.display = "block";
    micLabelEl.textContent = "APPUYER POUR ARRÊTER";
  } else {
    micIcon.style.display = "block"; stopIcon.style.display = "none";
    micLabelEl.textContent = "APPUYER POUR PARLER";
  }
}
applyState("idle");

// ── Audio ────────────────────────────────────────────────────────────────────
let currentAudio = null;

function playBase64(b64) {
  if (currentAudio) currentAudio.pause();
  speechSynthesis.cancel();
  applyState("speaking");
  currentAudio = new Audio("data:audio/mp3;base64," + b64);
  currentAudio.play().catch(console.error);
  currentAudio.addEventListener("ended",  () => { applyState("idle"); currentAudio = null; });
  currentAudio.addEventListener("pause",  () => { if (currentState === "speaking") applyState("idle"); });
}

// TTS fallback (SpeechSynthesis)
let synthVoice = null;
speechSynthesis.addEventListener("voiceschanged", () => {
  const vs = speechSynthesis.getVoices();
  synthVoice = vs.find(v => v.lang === LANG && v.name.includes("Google"))
    || vs.find(v => v.lang === LANG) || null;
});

function speakFallback(text) {
  const clean = text.replace(/\{[^}]*\}/g, "").trim();
  if (!clean) return;
  speechSynthesis.cancel();
  applyState("speaking");
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = LANG; u.rate = 0.95; u.pitch = 0.9;
  if (synthVoice) u.voice = synthVoice;
  u.addEventListener("end",   () => applyState("idle"));
  u.addEventListener("error", () => applyState("idle"));
  speechSynthesis.speak(u);
}

// ── WebSocket ────────────────────────────────────────────────────────────────
let ws = null, reconnectTimer = null, isListening = false;

function setConnected(ok) {
  badgeEl.className = "badge " + (ok ? "connected" : "disconnected");
  badgeLabelEl.textContent = ok ? "connecté" : "reconnexion...";
}

function connectWS() {
  clearTimeout(reconnectTimer);
  ws = new WebSocket(WS_URL);

  ws.addEventListener("open", () => { console.log("[WS] connecté"); setConnected(true); });

  ws.addEventListener("message", ({ data }) => {
    try {
      const msg = JSON.parse(data);

      if (msg.action === "set_state") {
        if ((msg.state === "listening" || msg.state === "active") && !isListening) return;
        if (msg.state === "idle" && isListening) return;
        if (msg.state !== "speaking") applyState(msg.state);
      }
      else if (msg.action === "jarvis_audio" && msg.audio_b64) {
        jarvisTextEl.textContent = cleanText(msg.text);
        playBase64(msg.audio_b64);
      }
      else if (msg.action === "jarvis_response" && msg.text) {
        jarvisTextEl.textContent = cleanText(msg.text);
        speakFallback(msg.text);
      }
      else if (msg.action === "jarvis_text" && msg.text) {
        jarvisTextEl.textContent = cleanText(msg.text);
      }
    } catch {}
  });

  ws.addEventListener("close", () => { setConnected(false); applyState("idle"); reconnectTimer = setTimeout(connectWS, RECONNECT_MS); });
  ws.addEventListener("error", () => setConnected(false));
}

function sendCommand(text) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify({ type: "mobile_command", text }));
  return true;
}

function cleanText(t) {
  return (t || "").replace(/\{[^}]*\}/gs, "").replace(/\s{2,}/g, " ").trim();
}

// ── STT ──────────────────────────────────────────────────────────────────────
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;

if (SpeechRec) {
  recognition = new SpeechRec();
  recognition.lang = LANG;
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.addEventListener("start", () => {
    isListening = true; applyState("listening");
    userTextEl.textContent = ""; jarvisTextEl.textContent = "";
  });

  recognition.addEventListener("result", (e) => {
    let interim = "", final = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      e.results[i].isFinal ? (final += t) : (interim += t);
    }
    userTextEl.textContent = `"${final || interim}"`;
  });

  recognition.addEventListener("end", () => {
    isListening = false;
    const text = userTextEl.textContent.replace(/^"|"$/g, "").trim();
    if (text) {
      applyState("thinking");
      if (!sendCommand(text)) applyState("idle");
    } else {
      applyState("idle");
    }
  });

  recognition.addEventListener("error", (e) => {
    isListening = false; applyState("idle");
    if (e.error === "not-allowed") userTextEl.textContent = "⚠ Autorisez le micro dans le navigateur";
    else if (e.error !== "no-speech") userTextEl.textContent = `⚠ Erreur micro : ${e.error}`;
  });
} else {
  micBtn.disabled = true;
  statusEl.textContent = "Micro non supporté sur ce navigateur";
}

// ── Bouton micro ─────────────────────────────────────────────────────────────
micBtn.addEventListener("click", () => {
  if (!recognition) return;
  if (currentState === "thinking" || currentState === "speaking") return;
  if (isListening) {
    recognition.stop();
  } else {
    speechSynthesis.cancel();
    try { recognition.start(); } catch {}
  }
});

// ── Bouton stop ───────────────────────────────────────────────────────────────
stopBtn.addEventListener("click", () => {
  speechSynthesis.cancel();
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "stop_audio" }));
  applyState("idle");
});

// ── Démarrage ─────────────────────────────────────────────────────────────────
connectWS();
