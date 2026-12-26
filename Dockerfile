# 開発用の環境。パソコンにNode.jsや部品を入れずに、テストと画面の確認ができる
FROM node:24-bookworm-slim

# Electronに必要な部品、仮の画面（Xvfb）、ブラウザで見るための道具、日本語の文字
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates unzip dumb-init \
    libasound2 libatk-bridge2.0-0 libatk1.0-0 libcups2 libdrm2 libgbm1 libgtk-3-0 \
    libnss3 libxss1 libxtst6 \
    xvfb xauth x11vnc novnc websockify openbox \
    fonts-noto-cjk \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
RUN chown node:node /app
USER node

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci

COPY --chown=node:node . .

ENV WORKDESK_DOCKER=1
ENTRYPOINT ["dumb-init", "--"]
CMD ["sh", "docker/screen.sh"]
