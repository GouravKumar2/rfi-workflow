FROM node:24-alpine

WORKDIR /app

COPY package.json ./
COPY api/package.json ./api/package.json
COPY web/package.json ./web/package.json

RUN npm install

COPY web ./web

WORKDIR /app/web

EXPOSE 5173

CMD ["npm", "run", "dev"]
