# StarFish AI OS web image (Next.js standalone output).
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# NEXT_PUBLIC_* values are inlined at build time.
ARG NEXT_PUBLIC_SUPABASE_URL=""
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=""
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S starfish && adduser -S starfish -G starfish
COPY --from=build --chown=starfish:starfish /app/.next/standalone ./
COPY --from=build --chown=starfish:starfish /app/.next/static ./.next/static
COPY --from=build --chown=starfish:starfish /app/public ./public
USER starfish
EXPOSE 3000
CMD ["node", "server.js"]
