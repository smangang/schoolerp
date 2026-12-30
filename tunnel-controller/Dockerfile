FROM cloudflare/cloudflared:2026.12.2 AS cloudflared

FROM node:22-alpine
COPY --from=cloudflared /usr/local/bin/cloudflared /usr/local/bin/cloudflared
WORKDIR /app
COPY *.mjs ./
USER node
CMD ["node", "server.mjs"]
