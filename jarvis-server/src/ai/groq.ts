import Groq from "groq-sdk";
import { config } from "../config.js";
import { buildSystemPrompt } from "./systemPrompt.js";
import { getRecentHistory, saveExchange } from "../services/memory.js";
import { quotaMgr, QuotaExceededError } from "./quota.js";

let _client: Groq | null = null;

function getClient(): Groq | null {
  if (!_client) {
    if (!config.groqApiKey) return null;
    _client = new Groq({ apiKey: config.groqApiKey });
  }
  return _client;
}

export async function askGroq(text: string): Promise<string | null> {
  if (!config.groqApiKey) return null;
  if (!quotaMgr.isAvailable("groq")) {
    console.log(`[GROQ] Cooldown actif (${quotaMgr.remainingCooldown("groq")}s)`);
    return null;
  }

  try {
    const client = getClient();
    if (!client) return null;
    const history = getRecentHistory(15);
    const messages: Groq.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: buildSystemPrompt() },
      ...history.map(h => ({
        role: (h.role === "model" ? "assistant" : "user") as "user" | "assistant",
        content: h.parts[0].text,
      })),
      { role: "user", content: text },
    ];

    const completion = await client.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages,
      temperature: 0.7,
    });

    const rep = completion.choices[0].message.content ?? "";
    saveExchange(text, rep);
    return rep;
  } catch (err) {
    const error = err as Error;
    if (quotaMgr.isQuotaError(error)) {
      quotaMgr.markQuotaExceeded("groq");
      throw new QuotaExceededError(`Groq quota: ${error.message}`);
    }
    console.error("[ERREUR GROQ]", error.message);
    return null;
  }
}
