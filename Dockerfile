FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS browser
WORKDIR /app/server
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/resumr-browsers
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
    && ./node_modules/.bin/playwright install --with-deps --only-shell chromium \
    && chmod -R a+rX /opt/resumr-browsers \
    && rm -rf /var/lib/apt/lists/* /root/.npm

FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS frontend
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY client/ ./
RUN npm run build

FROM browser AS backend
ENV NODE_ENV=production
COPY server/config ./config
COPY server/middleware ./middleware
COPY server/models ./models
COPY server/routes ./routes
COPY server/services ./services
COPY server/app.js server/server.js ./
COPY client/package.json /app/client/
COPY client/src/data/tracker.js /app/client/src/data/
COPY client/src/components/editor/ /app/client/src/components/editor/
COPY client/public/font-licenses/ /app/client/public/font-licenses/

# Explicit test target. Test tools and fixtures never enter the runtime stage.
FROM backend AS pdf-test
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv \
    && python3 -m venv /opt/pdf-test \
    && /opt/pdf-test/bin/pip install --no-cache-dir pypdf==7.4.2 pdfplumber==0.11.11
ENV PYTHON=/opt/pdf-test/bin/python
COPY server/test/pdf.test.js server/test/check_pdf.py ./test/
USER node
CMD ["node", "--test", "test/pdf.test.js"]

FROM backend AS runtime
COPY --from=frontend /app/client/dist /app/client/dist
USER node
EXPOSE 10000
CMD ["node", "server.js"]
