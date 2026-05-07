type ApiName = "gemini" | "claude" | "grok" | "groq" | "ollama";

const COOLDOWNS: Record<ApiName, number> = {
  gemini: 60,
  claude: 60,
  grok:   60,
  groq:   30,
  ollama: 10,
};

const QUOTA_KEYWORDS = [
  "429", "quota", "rate limit", "rate_limit", "ratelimit",
  "too many requests", "resource_exhausted", "resource exhausted",
  "exceeded", "tokens per", "requests per", "ratelimitexceeded",
  "quota_exceeded", "rate_limit_exceeded", "insufficient_quota",
  "context_length_exceeded",
];

class APIQuotaManager {
  private cooldowns = new Map<ApiName, Date>();
  private hitCounts = new Map<ApiName, number>();

  isQuotaError(error: Error): boolean {
    const msg = error.message.toLowerCase();
    return QUOTA_KEYWORDS.some(kw => msg.includes(kw.toLowerCase()));
  }

  isAvailable(api: ApiName): boolean {
    const until = this.cooldowns.get(api);
    if (!until) return true;
    return new Date() >= until;
  }

  markQuotaExceeded(api: ApiName): void {
    const seconds = COOLDOWNS[api] ?? 60;
    const until = new Date(Date.now() + seconds * 1000);
    this.cooldowns.set(api, until);
    const count = (this.hitCounts.get(api) ?? 0) + 1;
    this.hitCounts.set(api, count);
    console.warn(`[QUOTA] ⚠ ${api.toUpperCase()} quota atteint — cooldown ${seconds}s (total: ${count} fois)`);
  }

  remainingCooldown(api: ApiName): number {
    if (this.isAvailable(api)) return 0;
    const until = this.cooldowns.get(api)!;
    return Math.max(0, Math.ceil((until.getTime() - Date.now()) / 1000));
  }

  status(): string {
    return (Object.keys(COOLDOWNS) as ApiName[]).map(api => {
      if (!this.isAvailable(api)) return `  ${api.toUpperCase()}: cooldown ${this.remainingCooldown(api)}s`;
      return `  ${api.toUpperCase()}: disponible`;
    }).join("\n");
  }
}

export class QuotaExceededError extends Error {
  constructor(message: string) { super(message); this.name = "QuotaExceededError"; }
}

export const quotaMgr = new APIQuotaManager();
