ARG IMAGE_PREFIX=docker.io/library/
FROM ${IMAGE_PREFIX}node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --registry=https://registry.npmmirror.com

COPY . .

ARG VITE_API_BASE_URL=/api/v1/admin
ARG VITE_MEDIA_BASE_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_MEDIA_BASE_URL=${VITE_MEDIA_BASE_URL}

RUN npm run build

FROM ${IMAGE_PREFIX}nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
