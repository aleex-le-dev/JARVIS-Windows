import { turnOn, turnOff, callService } from "../services/homeAssistant.js";

const LIGHTS: Record<string, string> = {
  "salon":             "light.salon",
  "cuisine":           "light.lsc_smart_led_strip_rgbic_cctic_5m",
  "bureau":            "light.bureau",
  "chambre":           "light.chambre_parentale",
  "parents":           "light.chambre_parentale",
  "esteban":           "light.pc_3",
  "toutes":            "light.all",
  "tout":              "light.all",
};

const SWITCHES: Record<string, string> = {
  "salon":   "switch.prise_salon",
  "bureau":  "switch.prise_bureau",
  "cuisine": "switch.prise_cuisine",
};

// Une pièce absente de cette liste utilise le thermostat général
const DEFAULT_THERMOSTAT = "climate.thermostat";
const THERMOSTATS: Record<string, string> = {};

const MIN_TEMPERATURE = 5;
const MAX_TEMPERATURE = 28;

const COLORS: Record<string, [number, number, number]> = {
  rouge:  [255, 0, 0],
  vert:   [0, 255, 0],
  bleu:   [0, 0, 255],
  blanc:  [255, 255, 255],
  jaune:  [255, 200, 0],
  orange: [255, 120, 0],
  violet: [128, 0, 128],
  rose:   [255, 105, 180],
};

export async function handleHACommand(cmd: Record<string, unknown>): Promise<void> {
  const action = cmd.action as string;
  const piece  = (cmd.piece as string | undefined)?.toLowerCase() ?? "";
  const etat   = (cmd.etat as string | undefined)?.toLowerCase() ?? "on";

  switch (action) {
    case "ha_lumiere": {
      const entityId = LIGHTS[piece];
      if (!entityId) return;
      if (etat === "off") {
        await turnOff(entityId);
      } else {
        const extra: Record<string, unknown> = {};
        if (cmd.luminosite) extra.brightness = Number(cmd.luminosite);
        if (cmd.couleur) {
          const rgb = COLORS[(cmd.couleur as string).toLowerCase()];
          if (rgb) extra.rgb_color = rgb;
        }
        await turnOn(entityId, extra);
      }
      break;
    }

    case "ha_prise": {
      const entityId = SWITCHES[piece];
      if (!entityId) return;
      etat === "off" ? await turnOff(entityId) : await turnOn(entityId);
      break;
    }

    case "ha_scene": {
      const nom = (cmd.nom as string | undefined)?.toLowerCase() ?? "";
      await callService("scene", "turn_on", { entity_id: `scene.${nom}` });
      break;
    }

    case "ha_temperature": {
      const temp = parseFloat(String(cmd.valeur).replace(",", "."));
      // La valeur vient de l'IA : une erreur ne doit pas couper ou surchauffer la maison
      if (!(temp >= MIN_TEMPERATURE && temp <= MAX_TEMPERATURE)) {
        throw new Error(`Température refusée : ${cmd.valeur}`);
      }
      await callService("climate", "set_temperature", {
        entity_id: THERMOSTATS[piece] ?? DEFAULT_THERMOSTAT,
        temperature: temp,
      });
      break;
    }
  }
}
