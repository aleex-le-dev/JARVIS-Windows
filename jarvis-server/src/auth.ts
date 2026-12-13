import { createHash, createHmac, scryptSync, timingSafeEqual } from "crypto";
import type { IncomingMessage } from "http";
import type { Express, NextFunction, Request, Response } from "express";
import express from "express";
import { config } from "./config.js";

const COOKIE = "jarvis_session";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export const authEnabled = config.password.length > 0;

// Dérivée du mot de passe : le changer ferme toutes les sessions ouvertes
const sessionKey = authEnabled ? scryptSync(config.password, "jarvis-session", 32) : null;

function safeEqual(a: string, b: string): boolean {
  const hash = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(hash(a), hash(b));
}

function sign(expires: string): string {
  return createHmac("sha256", sessionKey!).update(expires).digest("hex");
}

function hasSession(req: IncomingMessage): boolean {
  const cookies = (req.headers.cookie ?? "").split(";").map(c => c.trim());
  const token = cookies.find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? "";
  const [expires, signature] = token.split(".");
  if (!expires || !signature || !safeEqual(signature, sign(expires))) return false;
  return Number(expires) > Date.now();
}

function isAuthorized(req: IncomingMessage): boolean {
  if (authEnabled) return hasSession(req);
  // Sans mot de passe, refuser les autres noms d'hôte empêche un site web d'atteindre JARVIS par DNS rebinding
  return LOCAL_HOSTS.has((req.headers.host ?? "").replace(/:\d+$/, ""));
}

// Les navigateurs n'appliquent pas la politique de même origine aux WebSockets : il faut vérifier Origin soi-même
export function isWebSocketAllowed(req: IncomingMessage): boolean {
  const { origin, host } = req.headers;
  if (origin) {
    try {
      if (new URL(origin).host !== host) return false;
    } catch {
      return false;
    }
  }
  return isAuthorized(req);
}

// Compteur global et non par adresse IP : il n'y a qu'un utilisateur, et l'IP peut être falsifiée derrière un proxy
let failures: number[] = [];

function loginPage(error = ""): string {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>J.A.R.V.I.S</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #050508; color: #cfe6f7; font-family: "Segoe UI", sans-serif; }
    form { display: grid; gap: 14px; width: min(300px, 84vw); }
    h1 { margin: 0 0 8px; font-size: 20px; font-weight: 400; letter-spacing: 6px; text-align: center; color: #4ca8e8; }
    label { font-size: 14px; }
    input, button { padding: 12px 16px; border-radius: 10px; font: inherit; }
    input { border: 1px solid #2c5f84; background: #0b1119; color: #fff; }
    button { border: 0; background: #4ca8e8; color: #050508; font-weight: 600; cursor: pointer; }
    p { margin: 0; color: #ff9d9d; font-size: 14px; }
  </style>
</head>
<body>
  <form method="post" action="/login">
    <h1>J.A.R.V.I.S</h1>
    <label for="password">Mot de passe</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
    ${error ? `<p role="alert">${error}</p>` : ""}
    <button type="submit">Entrer</button>
  </form>
</body>
</html>`;
}

export function setupAuth(app: Express): void {
  if (authEnabled) {
    app.post("/login", express.urlencoded({ extended: false, limit: "2kb" }), (req: Request, res: Response) => {
      failures = failures.filter(t => t > Date.now() - FAILURE_WINDOW_MS);
      if (failures.length >= MAX_FAILURES) {
        res.status(429).send(loginPage("Trop d'essais. Réessayez dans 15 minutes."));
        return;
      }
      const password: unknown = req.body?.password;
      if (typeof password !== "string" || !safeEqual(password, config.password)) {
        failures.push(Date.now());
        res.status(401).send(loginPage("Mot de passe incorrect."));
        return;
      }
      failures = [];
      const expires = String(Date.now() + SESSION_MS);
      res.cookie(COOKIE, `${expires}.${sign(expires)}`, {
        httpOnly: true,
        sameSite: "strict",
        secure: req.headers["x-forwarded-proto"] === "https",
        maxAge: SESSION_MS,
      });
      res.redirect(303, "/");
    });
  }

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (isAuthorized(req)) return next();
    if (!authEnabled) {
      res.status(403).send("Accès refusé : définissez JARVIS_PASSWORD dans .env.");
    } else if (req.method === "GET" && req.path === "/") {
      res.status(401).send(loginPage());
    } else {
      res.status(401).json({ error: "Connexion requise" });
    }
  });
}
