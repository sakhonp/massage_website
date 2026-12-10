# Image de production du backend (Railway, Render, Fly.io, VPS… : tout hébergeur
# qui sait lancer un Dockerfile). Construite depuis le dossier backend/.
FROM node:24-slim

# OpenSSL : requis par le moteur Prisma.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dépendances d'abord (couche mise en cache tant que package*.json ne change pas).
# Les devDependencies restent installées : la CLI Prisma (migrations), tsx
# (npm run db:seed, npm run admin) et Nest (build) en ont besoin.
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

COPY . .
RUN npx prisma generate && npm run build

ENV NODE_ENV=production
USER node
EXPOSE 3000

# Applique les migrations en attente puis démarre l'API.
# L'hébergeur fournit PORT ; le backend l'écoute (3000 par défaut).
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
