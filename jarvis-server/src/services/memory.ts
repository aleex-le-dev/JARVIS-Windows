import { readFileSync, writeFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import type { HistoryEntry } from "../types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const HISTORY_FILE = join(__dirname, "../../data/historique.json");
const MAX_HISTORY = 20;

export let history: HistoryEntry[] = [];

export function loadHistory(): void {
  try {
    if (existsSync(HISTORY_FILE)) {
      const raw = readFileSync(HISTORY_FILE, "utf-8");
      history = JSON.parse(raw).slice(-MAX_HISTORY * 2);
    }
  } catch {
    history = [];
  }
}

export function saveExchange(userText: string, jarvisText: string): void {
  history.push({ role: "user",  parts: [{ text: userText }] });
  history.push({ role: "model", parts: [{ text: jarvisText }] });
  if (history.length > MAX_HISTORY * 2) {
    history = history.slice(-MAX_HISTORY * 2);
  }
  try {
    writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2), "utf-8");
  } catch {}
}

export function clearHistory(): void {
  history = [];
  try { writeFileSync(HISTORY_FILE, "[]", "utf-8"); } catch {}
}

export function getRecentHistory(n = 10): HistoryEntry[] {
  return history.slice(-n * 2);
}
