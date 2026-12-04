FROM node:24-alpine

WORKDIR /app

COPY package.json ./
COPY api/package.json ./api/package.json
COPY web/package.json ./web/package.json

RUN npm install

COPY api ./api

WORKDIR /app/api

EXPOSE 4000

CMD ["npm", "run", "dev"]
