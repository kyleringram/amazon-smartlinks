FROM node:22-alpine

WORKDIR /app

COPY package.json package.json
COPY server.js server.js
COPY public public
COPY src src

ENV HOST=0.0.0.0
ENV PORT=4173

EXPOSE 4173

CMD ["npm", "start"]
