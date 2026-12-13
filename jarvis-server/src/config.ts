import { config as loadDotenv } from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import type { Config } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
loadDotenv({ path: join(__dirname, "../../.env") });

function require_env(key: string, fallback = ""): string {
  return process.env[key] || fallback;
}

export const config: Config = {
  geminiApiKey:   require_env("GEMINI_API_KEY"),
  claudeApiKey:   require_env("ANTHROPIC_API_KEY"),
  grokApiKey:     require_env("XAI_API_KEY"),
  groqApiKey:     require_env("GROQ_API_KEY"),
  youtubeApiKey:  require_env("YOUTUBE_API_KEY"),
  serpapiKey:     require_env("SERPAPI_API_KEY"),
  haUrl:          require_env("HA_URL"),
  haToken:        require_env("HA_TOKEN"),
  spotifyUri:     require_env("SPOTIFY_MUSIQUE_URI"),
  youtubeMusicUrl:require_env("YOUTUBE_MUSIQUE_URL"),
  port:           parseInt(require_env("HTTP_PORT", "8080")),
  wsPort:         parseInt(require_env("WS_PORT", "8765")),
  userName:       require_env("JARVIS_USER_NAME", "Alex"),
  password:       require_env("JARVIS_PASSWORD"),
};

export function hasKey(key: keyof Config): boolean {
  const val = config[key] as string;
  return !!val && !val.includes("VOTRE_");
}
