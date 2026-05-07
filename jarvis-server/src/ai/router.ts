import { askGemini } from "./gemini.js";
import { askClaude } from "./claude.js";
import { askGrok } from "./grok.js";
import { askGroq } from "./groq.js";
import { QuotaExceededError } from "./quota.js";
import { config } from "../config.js";
import type { AiBrain } from "../types.js";

const GROK_KEYWORDS = ["sur x", "twitter", "grok", "elon", "x.com"];

function detectBrain(text: string): AiBrain {
  const lower = text.toLowerCase();
  if (GROK_KEYWORDS.some(kw => lower.includes(kw))) return "grok";
  return "gemini";
}

export async function askAI(text: string): Promise<{ text: string; brain: AiBrain }> {
  const preferredBrain = detectBrain(text);

  const order: Array<() => Promise<string | null>> = preferredBrain === "grok"
    ? [() => askGrok(text), () => askGemini(text), () => askGroq(text), () => askClaude(text)]
    : [() => askGemini(text), () => askGroq(text), () => askClaude(text), () => askGrok(text)];

  const names: AiBrain[] = preferredBrain === "grok"
    ? ["grok", "gemini", "groq", "claude"]
    : ["gemini", "groq", "claude", "grok"];

  for (let i = 0; i < order.length; i++) {
    try {
      const response = await order[i]();
      if (response) {
        console.log(`[ROUTER] Réponse de ${names[i].toUpperCase()}`);
        return { text: response, brain: names[i] };
      }
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        console.warn(`[ROUTER] ${names[i].toUpperCase()} quota → fallback`);
        continue;
      }
      console.error(`[ROUTER] Erreur ${names[i]}:`, (err as Error).message);
      continue;
    }
  }

  console.error("[ROUTER] Toutes les APIs ont échoué — vérifiez les clés dans .env");
  return {
    text: `Je ne peux pas vous répondre pour le moment, ${config.userName}. Vérifiez que les clés API sont configurées dans le fichier .env.`,
    brain: "gemini",
  };
}
