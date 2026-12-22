FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY tests/e2e/package.json tests/e2e/package.json
RUN npm install --ignore-scripts
COPY . .
RUN npm run build:web
EXPOSE 3000
CMD ["npm", "run", "start", "--workspace=@brewrise/web"]
