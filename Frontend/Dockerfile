FROM node:20-alpine AS builder
WORKDIR /app

COPY . .
RUN rm -rf node_modules package-lock.json
RUN npm install

# This makes your frontend call the backend directly
ENV VITE_API_BASE_URL=https://backend-service-127510819679.us-central1.run.app/api
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html

# Remove ALL default nginx configs first
RUN rm -f /etc/nginx/conf.d/default.conf

# Add custom nginx config
RUN echo 'server { \
    listen 8080; \
    server_name _; \
    \
    location / { \
        root /usr/share/nginx/html; \
        index index.html; \
        try_files $uri $uri/ /index.html; \
    } \
}' > /etc/nginx/conf.d/default.conf

# Also ensure nginx.conf doesn't have port 80
RUN sed -i 's/listen  .*/listen 8080;/g' /etc/nginx/conf.d/default.conf

EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
