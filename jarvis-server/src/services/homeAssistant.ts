import { config } from "../config.js";

interface HAState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
}

async function haFetch(path: string, method = "GET", body?: object): Promise<unknown> {
  const res = await fetch(`${config.haUrl}/api${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.haToken}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`HA ${method} ${path} → ${res.status}`);
  return res.json();
}

export async function getState(entityId: string): Promise<HAState> {
  return haFetch(`/states/${entityId}`) as Promise<HAState>;
}

export async function callService(domain: string, service: string, data: object): Promise<void> {
  await haFetch(`/services/${domain}/${service}`, "POST", data);
}

export async function turnOn(entityId: string, extra: object = {}): Promise<void> {
  await callService("homeassistant", "turn_on", { entity_id: entityId, ...extra });
}

export async function turnOff(entityId: string): Promise<void> {
  await callService("homeassistant", "turn_off", { entity_id: entityId });
}

export async function setLightColor(entityId: string, r: number, g: number, b: number, brightness = 255): Promise<void> {
  await callService("light", "turn_on", {
    entity_id: entityId,
    rgb_color: [r, g, b],
    brightness,
  });
}

export async function isAvailable(): Promise<boolean> {
  if (!config.haUrl || !config.haToken) return false;
  try {
    await haFetch("/");
    return true;
  } catch {
    return false;
  }
}
