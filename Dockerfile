FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json server.js ./
COPY public ./public

# Run as the unprivileged "node" user that ships with the base image.
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1

CMD ["node", "server.js"]
