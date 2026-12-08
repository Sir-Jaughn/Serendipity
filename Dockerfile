FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY dist ./dist
COPY server.mjs rooms.mjs lifecycle.mjs checkpoints.mjs static-assets.mjs ./
ENV PORT=4173
EXPOSE 4173
USER node
CMD ["node", "server.mjs"]
