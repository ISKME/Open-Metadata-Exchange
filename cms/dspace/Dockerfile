ARG DSPACE_VERSION=dspace-10.1

FROM docker.io/node:22-alpine AS build
ARG DSPACE_VERSION
RUN apk --no-cache add python3 make g++
WORKDIR /app
ADD https://github.com/DSpace/dspace-angular/archive/refs/tags/${DSPACE_VERSION}.tar.gz /tmp/dspace-angular.tar.gz
RUN tar xzf /tmp/dspace-angular.tar.gz --strip-components=1 && rm /tmp/dspace-angular.tar.gz
RUN npm ci
COPY ome-page.component.ts src/app/ome-page/ome-page.component.ts
COPY ome.menu.ts src/app/shared/menu/providers/ome.menu.ts
COPY add-ome.mjs /tmp/add-ome.mjs
RUN node /tmp/add-ome.mjs
ENV NODE_OPTIONS="--max_old_space_size=4096"
RUN npm run build:prod

FROM docker.io/node:22-alpine
COPY --chown=node:node --from=build /app/dist /app/dist
COPY --chown=node:node --from=build /app/config /app/config
COPY --chown=node:node config.prod.yml /app/config/config.prod.yml
WORKDIR /app
USER node
ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "dist/server/main.js"]
