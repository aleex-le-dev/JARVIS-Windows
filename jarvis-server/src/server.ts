import express from "express";
import { createServer, type IncomingMessage } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { join } from "path";
import { randomUUID } from "crypto";
import os from "os";
import { config } from "./config.js";
import { authEnabled, isWebSocketAllowed, setupAuth } from "./auth.js";
import { loadHistory } from "./services/memory.js";
import { generateTTS, audioToBase64 } from "./services/tts.js";
import { askAI } from "./ai/router.js";
import { resolveLocally } from "./resolvers/local.js";
import { handleHACommand } from "./handlers/ha.js";
import type { WsClient } from "./types.js";

// ── Initialisation ───────────────────────────────────────────────────────────
loadHistory();

const app  = express();
const server = createServer(app);
const wss  = new WebSocketServer({
  server,
  path: "/ws",
  verifyClient: ({ req }: { req: IncomingMessage }) => isWebSocketAllowed(req),
});

// Avant les fichiers et l'API : rien n'est servi sans connexion
setupAuth(app);

// ── Static files (public/ inside jarvis-server/) ─────────────────────────────
const PUBLIC_DIR = join(process.cwd(), "public");
console.log("[SERVER] Serving from:", PUBLIC_DIR);
app.use(express.static(PUBLIC_DIR));
app.use(express.json());

app.get("/api/status", (_req, res) => {
  res.json({ status: "ok", clients: wss.clients.size, version: "2.0" });
});

// ── Clients connectés ────────────────────────────────────────────────────────
const clients = new Set<WsClient>();

function broadcast(payload: object): void {
  const msg = JSON.stringify(payload);
  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

// ── Extraction des commandes JSON de la réponse IA ───────────────────────────
function extractJsonCommands(text: string): Array<Record<string, unknown>> {
  const cmds: Array<Record<string, unknown>> = [];
  const regex = /\{[^{}]*\}/g;
  let m;
  while ((m = regex.exec(text)) !== null) {
    try {
      const parsed = JSON.parse(m[0]);
      if (parsed.action) cmds.push(parsed);
    } catch {}
  }
  return cmds;
}

// ── Traitement d'un message utilisateur ─────────────────────────────────────
async function processCommand(text: string, client: WsClient): Promise<void> {
  const send = (payload: object) => {
    if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(payload));
  };

  broadcast({ action: "set_state", state: "thinking" });

  try {
    // Tentative de résolution locale
    const localReply = resolveLocally(text);
    if (localReply) {
      await sendJarvisReply(localReply, client);
      return;
    }

    // Appel IA
    const { text: aiText, brain } = await askAI(text);
    console.log(`[SERVER] Réponse IA (${brain}): ${aiText.slice(0, 80)}...`);

    // Exécuter les commandes JSON extraites
    const commands = extractJsonCommands(aiText);
    for (const cmd of commands) {
      try {
        await handleHACommand(cmd);
      } catch (err) {
        console.error("[CMD]", (err as Error).message);
      }
    }

    await sendJarvisReply(aiText, client);
  } catch (err) {
    console.error("[SERVER] Erreur traitement:", (err as Error).message);
    send({ action: "set_state", state: "idle" });
  }
}

async function sendJarvisReply(text: string, _client: WsClient): Promise<void> {
  broadcast({ action: "set_state", state: "speaking" });
  broadcast({ action: "jarvis_text", text });

  try {
    const audioBuf = await generateTTS(text);
    if (audioBuf) {
      broadcast({ action: "jarvis_audio", text, audio_b64: audioToBase64(audioBuf) });
      // Fallback safety : si le client ne revient pas à idle (lecture ratée)
      const safetyDelay = Math.min(Math.max(text.length * 80, 3000), 20000);
      setTimeout(() => broadcast({ action: "set_state", state: "idle" }), safetyDelay);
    } else {
      // Pas de TTS serveur : le navigateur gère la voix (SpeechSynthesis)
      // → il appellera idle lui-même via l'event "end" de l'utterance
      broadcast({ action: "jarvis_response", text });
    }
  } catch {
    broadcast({ action: "jarvis_response", text });
  }
}

// ── WebSocket handler ────────────────────────────────────────────────────────
wss.on("connection", (ws) => {
  const client = ws as WsClient;
  client.id = randomUUID();
  client.isAlive = true;
  clients.add(client);

  console.log(`[WS] Client connecté (${clients.size} total)`);
  client.send(JSON.stringify({ action: "set_state", state: "idle" }));

  client.on("pong", () => { client.isAlive = true; });

  client.on("message", async (data) => {
    try {
      const msg = JSON.parse(data.toString());

      if (msg.type === "mobile_command" && msg.text) {
        console.log(`[WS] Commande: "${msg.text}"`);
        await processCommand(msg.text, client);
      } else if (msg.type === "stop_audio") {
        broadcast({ action: "set_state", state: "idle" });
      }
    } catch (err) {
      console.error("[WS] Erreur message:", (err as Error).message);
    }
  });

  client.on("close", () => {
    clients.delete(client);
    console.log(`[WS] Client déconnecté (${clients.size} restants)`);
  });

  client.on("error", (err) => {
    console.error("[WS] Erreur client:", err.message);
    clients.delete(client);
  });
});

// ── Heartbeat (détecte les clients zombies) ──────────────────────────────────
setInterval(() => {
  for (const client of clients) {
    if (!client.isAlive) {
      client.terminate();
      clients.delete(client);
      continue;
    }
    client.isAlive = false;
    client.ping();
  }
}, 30_000);

// ── Stats système ────────────────────────────────────────────────────────────
setInterval(() => {
  if (clients.size === 0) return;
  const mem = process.memoryUsage();
  const ram = Math.round((mem.heapUsed / mem.heapTotal) * 100);
  const cpuLoad = os.loadavg()[0];
  const cpu = Math.min(Math.round(cpuLoad * 25), 100);
  broadcast({ action: "system_stats", cpu, ram });
}, 5_000);

// ── Démarrage ────────────────────────────────────────────────────────────────
// Sans mot de passe, JARVIS n'est joignable que depuis ce PC
const HOST = authEnabled ? "0.0.0.0" : "127.0.0.1";

server.listen(config.port, HOST, () => {
  console.log(`\n╔══════════════════════════════════════════╗`);
  console.log(`║  JARVIS Server v2.0 — TypeScript/Node.js ║`);
  console.log(`╠══════════════════════════════════════════╣`);
  console.log(`║  HTTP + WebSocket : http://${HOST}:${config.port}  ║`);
  console.log(`╚══════════════════════════════════════════╝\n`);
  if (!authEnabled) {
    console.warn("[AUTH] JARVIS_PASSWORD absent : accès limité à ce PC. Définissez-le dans .env pour un accès depuis le réseau.");
  }
});
