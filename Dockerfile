FROM node:22-alpine AS builder

WORKDIR /app

# Dépendances de build
COPY jarvis-server/package*.json ./jarvis-server/
RUN cd jarvis-server && npm ci

# Code source
COPY jarvis-server/ ./jarvis-server/
RUN cd jarvis-server && npm run build

# ── Image de production ───────────────────────────────────────────────────────
FROM node:22-alpine AS runner

# edge-tts (Python) pour la synthèse vocale
RUN apk add --no-cache python3 py3-pip && \
    pip3 install --no-cache-dir edge-tts --break-system-packages

WORKDIR /app

# Dépendances de production uniquement
COPY jarvis-server/package*.json ./
RUN npm ci --omit=dev

# Build compilé
COPY --from=builder /app/jarvis-server/dist ./dist

# Interface web (fichiers statiques)
COPY jarvis-server/public/ ./public/

# Dossier data persistant
RUN mkdir -p data

EXPOSE 8080

CMD ["node", "dist/server.js"]
