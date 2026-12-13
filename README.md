![Bannière de J.A.R.V.I.S](docs/banniere.png)

# J.A.R.V.I.S — version Windows

Un assistant vocal en français, qui s'utilise depuis le navigateur : on lui parle ou on lui écrit, il répond à voix haute.

## Fonctionnalités

- **Quatre IA** : Gemini, Groq, Claude et Grok. Si l'une ne répond pas ou a atteint son quota, la suivante prend le relais.
- **Voix** : reconnaissance vocale du navigateur et réponse parlée avec `edge-tts`, ou avec la voix du navigateur s'il n'est pas installé.
- **Maison connectée** : lumières, prises, scènes et chauffage avec Home Assistant.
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

Les noms des lumières, des prises et du thermostat sont à adapter dans `jarvis-server/src/handlers/ha.ts`.

## Accès depuis un autre appareil

Par défaut, JARVIS n'est accessible que depuis le PC où il tourne. Pour l'ouvrir à un téléphone ou à un autre ordinateur, définis un mot de passe long dans `.env` :

```
JARVIS_PASSWORD=
```

Le navigateur demande alors ce mot de passe, puis garde la connexion 30 jours. Le changer ferme toutes les sessions. Le micro ne fonctionne qu'en HTTPS ou sur `localhost`.

## Docker

`docker-compose.yml` lance JARVIS derrière nginx en HTTPS, pour un serveur avec un nom de domaine. Crée d'abord le fichier `.env` : `JARVIS_PASSWORD` y est obligatoire. Ensuite, sur Ubuntu 22.04, `bash deploy.sh mon-domaine.fr` installe Docker, crée le certificat et démarre le tout.

## Technologies

Node.js, TypeScript, Express, WebSocket et Three.js.
