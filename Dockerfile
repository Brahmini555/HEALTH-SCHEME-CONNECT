# Multi-stage Dockerfile.
# Stage 1 builds the React frontend AND compiles TypeScript.
# Stage 2 is a small final image that only has what's needed to run it.

# ---- Stage 1: build ----
FROM node:20-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- Stage 2: run ----
FROM node:20-alpine AS run
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev && npm install tsx dotenv

# Copy built frontend (dist/) and the server/backend source.
COPY --from=build /app/dist ./dist
COPY --from=build /app/backend ./backend
COPY --from=build /app/server.ts ./server.ts
COPY --from=build /app/types.ts ./types.ts
COPY --from=build /app/tsconfig.json ./tsconfig.json

EXPOSE 3000

# tsx runs the TypeScript server directly — no separate compile step
# needed for the backend (only the frontend goes through `vite build`).
CMD ["npx", "tsx", "server.ts"]
