FROM node:24-bookworm-slim AS build
WORKDIR /service
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /service
ENV NODE_ENV=production
COPY --from=build --chown=node:node /service/package*.json /service/tsconfig.json ./
COPY --from=build --chown=node:node /service/node_modules ./node_modules
COPY --from=build --chown=node:node /service/server ./server
COPY --from=build --chown=node:node /service/db ./db
COPY --from=build --chown=node:node /service/contracts ./contracts
COPY --from=build --chown=node:node /service/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=8s --start-period=45s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/readyz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","--import","tsx","server/index.ts"]
