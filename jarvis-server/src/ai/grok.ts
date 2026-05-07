import OpenAI from "openai";
import { config } from "../config.js";
import { buildSystemPrompt } from "./systemPrompt.js";
import { getRecentHistory, saveExchange } from "../services/memory.js";
import { quotaMgr, QuotaExceededError } from "./quota.js";

let _client: OpenAI | null = null;

function getClient(): OpenAI | null {
  if (!_client) {
    if (!config.grokApiKey) return null;
    _client = new OpenAI({ apiKey: config.grokApiKey, baseURL: "https://api.x.ai/v1" });
  }
  return _client;
}

export async function askGrok(text: string): Promise<string | null> {
  if (!config.grokApiKey) return null;
  if (!quotaMgr.isAvailable("grok")) {
    console.log(`[GROK] Cooldown actif (${quotaMgr.remainingCooldown("grok")}s)`);
    return null;
  }

  try {
    const client = getClient();
    if (!client) return null;
    const history = getRecentHistory(15);
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: buildSystemPrompt() },
      ...history.map(h => ({
        role: (h.role === "model" ? "assistant" : "user") as "user" | "assistant",
        content: h.parts[0].text,
      })),
      { role: "user", content: text },
    ];

    const completion = await client.chat.completions.create({
      model: "grok-3",
      messages,
      temperature: 0.7,
    });

    const rep = completion.choices[0].message.content ?? "";
    saveExchange(text, rep);
    return rep;
  } catch (err) {
    const error = err as Error;
    if (quotaMgr.isQuotaError(error)) {
      quotaMgr.markQuotaExceeded("grok");
      throw new QuotaExceededError(`Grok quota: ${error.message}`);
    }
    console.error("[ERREUR GROK]", error.message);
    return null;
  }
}
