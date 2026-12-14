# Fast rebuilds: dependencies are only reinstalled when package*.json change (npm cache is kept between builds),
# Next.js keeps its build cache, and nothing large is copied between stages.
FROM node:22-alpine AS build
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
# next build also type-checks; a failure aborts the deploy and the old version keeps running
RUN --mount=type=cache,target=/app/.next/cache npx prisma generate && npx next build

# Explorer worker (scripts/explorer/worker.mjs): the agents users send out from "Agent finds".
# Uses the build stage's full node_modules; `docker compose` starts it next to the website.
FROM build AS explorer
CMD ["node", "scripts/explorer/worker.mjs"]

FROM node:22-alpine AS run
WORKDIR /app
RUN apk add --no-cache openssl
# prisma CLI (own folder) for `migrate deploy` at start – cached, version must match package-lock.json
RUN mkdir /prisma-cli && cd /prisma-cli && npm init -y >/dev/null && npm i prisma@6.19.3 --no-audit --no-fund
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/prisma ./prisma
ARG GIT_COMMIT=unknown
ENV GIT_COMMIT=$GIT_COMMIT
CMD ["sh", "-c", "node /prisma-cli/node_modules/prisma/build/index.js migrate deploy && node server.js"]
