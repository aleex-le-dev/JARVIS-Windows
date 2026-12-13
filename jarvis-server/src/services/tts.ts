import { execFile } from "child_process";
import { promisify } from "util";
import { readFileSync, unlinkSync, existsSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { randomUUID } from "crypto";

const execFileAsync = promisify(execFile);

const TTS_VOICE = "fr-FR-HenriNeural";
const TTS_RATE  = "+5%";

// Vérifie au démarrage si edge-tts est disponible
let edgeTtsAvailable: boolean | null = null;

async function checkEdgeTts(): Promise<boolean> {
  if (edgeTtsAvailable !== null) return edgeTtsAvailable;
  try {
    await execFileAsync("edge-tts", ["--list-voices"], { timeout: 3000 });
    edgeTtsAvailable = true;
    console.log("[TTS] edge-tts disponible — audio serveur activé");
  } catch {
    edgeTtsAvailable = false;
    console.log("[TTS] edge-tts non trouvé — le navigateur gérera la synthèse vocale");
  }
  return edgeTtsAvailable;
}

checkEdgeTts();

export async function generateTTS(text: string): Promise<Buffer | null> {
  if (!(await checkEdgeTts())) return null;

  const cleanText = text.replace(/\{[^}]*\}/gs, "").replace(/\s{2,}/g, " ").trim();
  if (!cleanText) return null;

  const outFile = join(tmpdir(), `jarvis_tts_${randomUUID()}.mp3`);

  try {
    await execFileAsync("edge-tts", [
      "--voice", TTS_VOICE,
      "--rate",  TTS_RATE,
      "--text",  cleanText,
      "--write-media", outFile,
    ]);
    if (!existsSync(outFile)) return null;
    const buf = readFileSync(outFile);
    unlinkSync(outFile);
    return buf;
  } catch {
    if (existsSync(outFile)) try { unlinkSync(outFile); } catch {}
    return null;
  }
}

export function audioToBase64(buf: Buffer): string {
  return buf.toString("base64");
}
