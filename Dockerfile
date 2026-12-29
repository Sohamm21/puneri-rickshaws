# The room server only. The page is built and hosted apart from it: see docs/DEPLOY.md.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production

# Before the code, so that a change in the code does not install everything again.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY server ./server
COPY shared ./shared

USER node
# Not through npm, which would not pass on the signal to stop.
CMD ["node", "server/index.js"]
