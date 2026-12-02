# syntax=docker/dockerfile:1.6

# Build with TARGET=node (no Cloudflare plugin) and serve via srvx.
FROM node:22-slim AS build
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund && npm install --no-save --no-audit --no-fund srvx@1.0.8

# Vite envs are baked in at build time; Cloud Build passes this via --build-arg
ARG VITE_API_BASE="https://rfp-backend-127510819679.us-central1.run.app"
ENV VITE_API_BASE=$VITE_API_BASE TARGET=node

COPY . .
RUN npm run build

FROM node:22-slim AS runtime
WORKDIR /app

# The server bundle imports packages at runtime, so node_modules is required
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/dist ./dist

ARG VITE_API_BASE="https://rfp-backend-127510819679.us-central1.run.app"
ENV NODE_ENV=production PORT=8080 BACKEND_URL=$VITE_API_BASE
EXPOSE 8080
USER node

# --static is resolved relative to the server entry's directory
CMD ["/bin/sh", "-c", "exec node_modules/.bin/srvx --prod --static ../client --port ${PORT} dist/server/server.js"]
