import { GoogleGenerativeAI } from "@google/generative-ai";
import { config } from "../config.js";
import { buildSystemPrompt } from "./systemPrompt.js";
import { getRecentHistory, saveExchange } from "../services/memory.js";
import { quotaMgr, QuotaExceededError } from "./quota.js";

let _client: GoogleGenerativeAI | null = null;

function getClient(): GoogleGenerativeAI {
  if (!_client) {
    if (!config.geminiApiKey) throw new Error("GEMINI_API_KEY manquante");
    _client = new GoogleGenerativeAI(config.geminiApiKey);
  }
  return _client;
}

export async function askGemini(text: string): Promise<string | null> {
  if (!quotaMgr.isAvailable("gemini")) {
    console.log(`[GEMINI] Cooldown actif (${quotaMgr.remainingCooldown("gemini")}s)`);
    return null;
  }

  try {
    const client = getClient();
    const model = client.getGenerativeModel({
      model: "gemini-2.0-flash",
      systemInstruction: buildSystemPrompt(),
    });

    const history = getRecentHistory(15);
    const chatHistory = history.map(h => ({
      role: h.role === "model" ? "model" : "user",
      parts: h.parts,
    }));

    const chat = model.startChat({ history: chatHistory });
    const result = await chat.sendMessage(text);
    const response = result.response.text();

    saveExchange(text, response);
    return response;
  } catch (err) {
    const error = err as Error;
    if (quotaMgr.isQuotaError(error)) {
      quotaMgr.markQuotaExceeded("gemini");
      throw new QuotaExceededError(`Gemini quota: ${error.message}`);
    }
    console.error("[ERREUR GEMINI]", error.message);
    console.error("[ERREUR GEMINI] Stack:", error.stack?.split("\n")[1]);
    return null;
  }
}
