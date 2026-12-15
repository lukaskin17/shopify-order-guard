FROM node:22-alpine
RUN apk add --no-cache openssl

WORKDIR /app

# Copy manifests first for layer caching (include extension workspace packages)
COPY package.json package-lock.json* .npmrc ./
COPY extensions/order-guard-validation/package.json ./extensions/order-guard-validation/package.json
COPY extensions/order-guard-delivery/package.json ./extensions/order-guard-delivery/package.json

RUN npm install --no-audit --no-fund && npm cache clean --force

COPY . .

# Use PostgreSQL schema in production container (Neon / Render Postgres)
RUN cp prisma/schema.postgres.prisma prisma/schema.prisma \
  && npx prisma generate \
  && npm run build

ENV NODE_ENV=production
EXPOSE 3000

CMD ["sh", "-c", "npx prisma db push --skip-generate && npm run start"]
