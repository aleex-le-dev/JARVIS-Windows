import { createOrb } from "./orb.js";

// ── Config ────────────────────────────────────────────────────────────────────
const WS_URL = window.location.protocol === "https:"
  ? `wss://${window.location.host}/ws`
  : `ws://${window.location.hostname}:${window.location.port || 8080}/ws`;

const RECONNECT_MS = 2000;
const LANG = "fr-FR";

// ── DOM ───────────────────────────────────────────────────────────────────────
const canvas       = document.getElementById("orb-canvas");
const statusEl     = document.getElementById("status-text");
const errorEl      = document.getElementById("error-text");
const badgeEl      = document.getElementById("connection-badge");
const badgeLabelEl = document.getElementById("connection-label");
const muteBtn      = document.getElementById("mute-button");
const transcriptEl = document.getElementById("transcript-text");
const textInput    = document.getElementById("text-input");
const textSend     = document.getElementById("text-send");

// ── Orb Three.js ──────────────────────────────────────────────────────────────
const orb = createOrb(canvas);

const STATE_LABELS = { idle: "en attente...", listening: "écoute...", thinking: "réflexion...", speaking: "" };

let currentState = "idle";
function applyState(state) {
  currentState = state;
  orb.setState(state);
  statusEl.textContent = STATE_LABELS[state] ?? state;
  if (state === "idle") {
    transcriptEl.textContent = "";
    // Relancer l'écoute automatiquement après un court délai
    scheduleListening();
  }
}

// ── Erreur toast ───────────────────────────────────────────────────────────────
let errorTimer = null;
function showError(msg) {
  errorEl.textContent = msg;
  errorEl.style.opacity = "1";
  clearTimeout(errorTimer);
  errorTimer = setTimeout(() => { errorEl.style.opacity = "0"; }, 4000);
}

// ── Connexion badge ────────────────────────────────────────────────────────────
function setConnected(ok) {
  badgeEl.className = ok ? "connected" : "disconnected";
  badgeLabelEl.textContent = ok ? "connecté" : "reconnexion";
  muteBtn.disabled = !ok;
}

// ── WebSocket ─────────────────────────────────────────────────────────────────
let ws = null, reconnectTimer = null;

function connect() {
  clearTimeout(reconnectTimer);
  ws = new WebSocket(WS_URL);

  ws.addEventListener("open", () => setConnected(true));

  ws.addEventListener("message", ({ data }) => {
    try {
      const msg = JSON.parse(data);
      if (msg.action === "jarvis_audio" && msg.audio_b64) { playAudio(msg.audio_b64); return; }
      if (msg.action === "demo")                           { orb.triggerDemo(); return; }
      if (msg.action === "set_volume" && typeof msg.volume === "number") { orb.setVolume(msg.volume); return; }
      if (msg.action === "jarvis_response" && msg.text)   { transcriptEl.textContent = cleanText(msg.text); speakFallback(msg.text); }
      if (msg.action === "jarvis_text"     && msg.text)   { transcriptEl.textContent = cleanText(msg.text); }
      if (msg.state) applyState(msg.state);
      if (typeof msg.volume === "number") orb.setVolume(msg.volume);
    } catch {}
  });

  ws.addEventListener("close", () => {
    setConnected(false);
    applyState("idle");
    // Session expirée : recharger affiche la page de connexion
    fetch("/api/status").then(r => { if (r.status === 401) location.reload(); }).catch(() => {});
    reconnectTimer = setTimeout(connect, RECONNECT_MS);
  });
  ws.addEventListener("error", () => setConnected(false));
}

function sendCommand(text) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify({ type: "mobile_command", text }));
  return true;
}

function cleanText(t) { return (t||"").replace(/\{[^}]*\}/gs,"").replace(/\s{2,}/g," ").trim(); }

// ── Audio ─────────────────────────────────────────────────────────────────────
let currentAudio = null;
function playAudio(b64) {
  stopAudio();
  applyState("speaking");
  currentAudio = new Audio(`data:audio/mpeg;base64,${b64}`);
  currentAudio.play().catch(() => {});
  currentAudio.addEventListener("ended", () => { currentAudio = null; applyState("idle"); });
}
function stopAudio() {
  speechSynthesis.cancel();
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
}

// TTS fallback navigateur
let synthVoice = null;
speechSynthesis.addEventListener("voiceschanged", () => {
  const vs = speechSynthesis.getVoices();
  synthVoice = vs.find(v => v.lang===LANG && v.name.includes("Google")) || vs.find(v => v.lang===LANG) || null;
});
function speakFallback(text) {
  const clean = cleanText(text); if (!clean) return;
  stopAudio();
  applyState("speaking");
  const u = new SpeechSynthesisUtterance(clean);
  u.lang=LANG; u.rate=0.95; u.pitch=0.9;
  if (synthVoice) u.voice=synthVoice;
  u.addEventListener("end",  () => applyState("idle"));
  u.addEventListener("error",() => applyState("idle"));
  speechSynthesis.speak(u);
}

// ── Bouton stop ────────────────────────────────────────────────────────────────
muteBtn.addEventListener("click", () => {
  stopAudio();
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "stop_audio" }));
  applyState("idle");
});

// ── STT — écoute permanente ───────────────────────────────────────────────────
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let isListening = false;
let listenTimer = null;

function scheduleListening(delay = 600) {
  clearTimeout(listenTimer);
  // Ne pas relancer si on parle, réfléchit, ou si le focus est sur le champ texte
  if (currentState === "thinking" || currentState === "speaking") return;
  if (document.activeElement === textInput) return;
  listenTimer = setTimeout(startListening, delay);
}

function startListening() {
  if (!recognition || isListening || currentState === "thinking" || currentState === "speaking") return;
  try { recognition.start(); } catch {}
}

if (SpeechRec) {
  recognition = new SpeechRec();
  recognition.lang = LANG;
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.addEventListener("start", () => {
    isListening = true;
    applyStateNoRestart("listening");
  });

  recognition.addEventListener("result", (e) => {
    let interim = "", final = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      e.results[i].isFinal ? (final += t) : (interim += t);
    }
    transcriptEl.textContent = final || interim;
  });

  recognition.addEventListener("end", () => {
    isListening = false;
    const text = (transcriptEl.textContent || "").trim();
    if (text && sendCommand(text)) {
      applyStateNoRestart("thinking");
    } else {
      applyState("idle"); // relance l'écoute
    }
  });

  recognition.addEventListener("error", (e) => {
    isListening = false;
    if (e.error === "not-allowed") {
      showError("⚠ Autorisez le micro dans le navigateur");
      applyStateNoRestart("idle");
    } else if (e.error === "no-speech") {
      applyState("idle"); // relance normalement
    } else {
      showError(`⚠ Erreur micro : ${e.error}`);
      applyState("idle");
    }
  });

} else {
  showError("⚠ Micro non supporté — utilisez Chrome ou Safari");
}

// applyState sans relancer l'écoute (pour thinking/speaking)
function applyStateNoRestart(state) {
  currentState = state;
  orb.setState(state);
  statusEl.textContent = STATE_LABELS[state] ?? state;
  if (state === "idle") transcriptEl.textContent = "";
}

// ── Champ texte ────────────────────────────────────────────────────────────────
function sendText() {
  const text = textInput.value.trim(); if (!text) return;
  textInput.value = "";
  transcriptEl.textContent = text;
  if (sendCommand(text)) applyStateNoRestart("thinking");
  textInput.blur(); // relâche le focus → relance le micro
}
textSend.addEventListener("click", sendText);
textInput.addEventListener("keydown", (e) => { if (e.key === "Enter") sendText(); });

// Pause le micro quand on tape dans le champ texte
textInput.addEventListener("focus", () => {
  clearTimeout(listenTimer);
  if (isListening) try { recognition.stop(); } catch {}
});
textInput.addEventListener("blur", () => {
  if (currentState === "idle") scheduleListening(300);
});

// ── Démarrage ─────────────────────────────────────────────────────────────────
setConnected(false);
applyStateNoRestart("idle");
connect();

// Premier démarrage du micro (nécessite un geste utilisateur sur mobile)
document.addEventListener("click", function startOnFirstClick() {
  scheduleListening(200);
  document.removeEventListener("click", startOnFirstClick);
}, { once: true });

// Sur desktop, démarrage immédiat
scheduleListening(1000);
