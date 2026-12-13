![Bannière de J.A.R.V.I.S](docs/banniere.png)

# J.A.R.V.I.S — version Windows

Un assistant vocal en français, qui s'utilise depuis le navigateur : on lui parle ou on lui écrit, il répond à voix haute.

## Fonctionnalités

- **Quatre IA** : Gemini, Groq, Claude et Grok. Si l'une ne répond pas ou a atteint son quota, la suivante prend le relais.
- **Voix** : reconnaissance vocale du navigateur et réponse parlée avec `edge-tts`, ou avec la voix du navigateur s'il n'est pas installé.
- **Maison connectée** : lumières et prises avec Home Assistant.
- **Mémoire** : les derniers échanges sont conservés.
- **Interface** : une sphère animée en 3D, qui suit l'état de l'assistant.

## Installation

Prérequis : Node.js 22 et au moins une clé d'API parmi Gemini, Groq, Anthropic et xAI.

```bash
cp .env.example .env
cd jarvis-server
npm install
npm run start:dev
```

Renseigne les clés dans `.env`, à la racine du projet, puis ouvre http://localhost:8080.

Pour la voix `edge-tts` (facultatif) : `pip install edge-tts`.

Les noms des lumières et des prises sont à adapter dans `jarvis-server/src/handlers/ha.ts`.

> Le serveur n'a pas de mot de passe : garde-le sur ton réseau local.

## Technologies

Node.js, TypeScript, Express, WebSocket et Three.js.
