#!/bin/bash
# Script de déploiement JARVIS sur VPS Ubuntu 22.04
# Usage: bash deploy.sh

set -e

DOMAIN="${1:-VOTRE_DOMAINE.com}"

echo "=== Installation Docker ==="
apt-get update -q
apt-get install -y docker.io docker-compose-v2 certbot

echo "=== Certificat SSL (Let's Encrypt) ==="
systemctl stop nginx 2>/dev/null || true
certbot certonly --standalone -d "$DOMAIN" --non-interactive --agree-tos -m admin@"$DOMAIN"

echo "=== Configuration nginx ==="
sed -i "s/VOTRE_DOMAINE.com/$DOMAIN/g" nginx.conf

echo "=== Démarrage JARVIS ==="
docker compose up -d --build

echo ""
echo "✅ JARVIS déployé !"
echo "   URL : https://$DOMAIN"
echo "   WS  : wss://$DOMAIN/ws"
echo ""
echo "Logs : docker compose logs -f jarvis"
