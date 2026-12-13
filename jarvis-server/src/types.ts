import type WebSocket from "ws";

export type JarvisState = "idle" | "listening" | "thinking" | "speaking";
export type AiBrain = "gemini" | "claude" | "grok" | "groq" | "ollama" | "local";

export interface HistoryEntry {
  role: "user" | "model";
  parts: Array<{ text: string }>;
}

export interface JarvisMessage {
  type: string;
  text?: string;
  state?: JarvisState;
  brain?: AiBrain;
}

export interface WsClient extends WebSocket {
  id: string;
  isAlive: boolean;
}

export interface AIResponse {
  text: string;
  brain: AiBrain;
  isLocal: boolean;
}

export interface Config {
  geminiApiKey: string;
  claudeApiKey: string;
  grokApiKey: string;
  groqApiKey: string;
  youtubeApiKey: string;
  serpapiKey: string;
  haUrl: string;
  haToken: string;
  spotifyUri: string;
  youtubeMusicUrl: string;
  port: number;
  wsPort: number;
  userName: string;
  password: string;
}
