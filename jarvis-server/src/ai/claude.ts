import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.js";
import { buildSystemPrompt } from "./systemPrompt.js";
import { getRecentHistory, saveExchange } from "../services/memory.js";
import { quotaMgr, QuotaExceededError } from "./quota.js";

let _client: Anthropic | null = null;

function getClient(): Anthropic | null {
  if (!_client) {
    if (!config.claudeApiKey) return null;
    _client = new Anthropic({ apiKey: config.claudeApiKey });
  }
  return _client;
}

export async function askClaude(text: string): Promise<string | null> {
  if (!config.claudeApiKey) return null;
  if (!quotaMgr.isAvailable("claude")) {
    console.log(`[CLAUDE] Cooldown actif (${quotaMgr.remainingCooldown("claude")}s)`);
    return null;
  }

  try {
    const client = getClient();
    if (!client) return null;
    const history = getRecentHistory(15);
    const messages = history.map(h => ({
      role: h.role === "model" ? "assistant" as const : "user" as const,
      content: h.parts[0].text,
    }));
    messages.push({ role: "user", content: text });

    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 2048,
      system: buildSystemPrompt(),
      messages,
    });

    const rep = (response.content[0] as { text: string }).text;
    saveExchange(text, rep);
    return rep;
  } catch (err) {
    const error = err as Error;
    if (quotaMgr.isQuotaError(error)) {
      quotaMgr.markQuotaExceeded("claude");
      throw new QuotaExceededError(`Claude quota: ${error.message}`);
    }
    console.error("[ERREUR CLAUDE]", error.message);
    return null;
  }
}
