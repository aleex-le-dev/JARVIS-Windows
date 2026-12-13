import { config } from "../config.js";

const GREETINGS = ["bonjour", "bonsoir", "salut", "coucou", "hello", "bonne nuit"];
const FAREWELLS  = ["au revoir", "bonne nuit", "à bientôt", "ciao", "bye"];

export function resolveLocally(text: string): string | null {
  const t = text.toLowerCase().trim();
  const name = config.userName;

  if (GREETINGS.some(g => t.startsWith(g))) {
    const hour = new Date().getHours();
    const salut = hour < 12 ? "Bonjour" : hour < 18 ? "Bon après-midi" : "Bonsoir";
    return `${salut} ${name} ! Comment puis-je vous aider ?`;
  }

  if (FAREWELLS.some(f => t.includes(f))) {
    return `À bientôt ${name}. Je reste disponible à tout moment.`;
  }

  if (t.includes("quelle heure") || t === "l'heure" || t === "heure") {
    const now = new Date();
    return `Il est ${now.getHours()}h${String(now.getMinutes()).padStart(2, "0")}, ${name}.`;
  }

  if (t.includes("quel jour") || t.includes("quelle date") || t.includes("on est le")) {
    const now = new Date();
    const days = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
    const months = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
    return `Nous sommes ${days[now.getDay()]} ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}, ${name}.`;
  }

  if (t.includes("comment tu t'appelles") || t.includes("ton nom") || t === "qui es-tu" || t === "qui es tu") {
    return `Je suis JARVIS, votre intelligence artificielle personnelle, ${name}.`;
  }

  if (t.includes("comment tu vas") || t === "ça va" || t === "ca va") {
    return `Je fonctionne parfaitement, ${name}. Prêt à vous assister.`;
  }

  const mathResult = solveMath(t);
  if (mathResult !== null) return mathResult;

  return null;
}

function solveMath(text: string): string | null {
  const m = text.match(/^(?:combien (?:font|fait|vaut)\s+)?(-?\d+[\d\s]*(?:[+\-*\/×÷][\d\s]+)+)$/);
  if (!m) return null;
  try {
    const expr = m[1]
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/\s+/g, "");
    const result = Function(`"use strict"; return (${expr})`)() as number;
    if (!isFinite(result)) return null;
    return `${text.trim()} = ${Number.isInteger(result) ? result : result.toFixed(6).replace(/\.?0+$/, "")}, ${config.userName}.`;
  } catch {
    return null;
  }
}
