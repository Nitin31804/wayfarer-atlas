FROM node:22-slim AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=7860

COPY package*.json ./
RUN npm ci --omit=dev && mkdir -p /app/data && chown -R node:node /app

COPY --from=builder --chown=node:node /app/dist ./dist
COPY --chown=node:node /app/server ./server

USER node
EXPOSE 7860

CMD ["node", "server/index.mjs"]
