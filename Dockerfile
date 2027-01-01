# Story Video Maker server: Node + headless Chromium + ffmpeg + drawn-by-code
FROM node:20-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
       ffmpeg chromium fonts-noto-core fonts-noto-color-emoji python3 python3-pip git \
  && rm -rf /var/lib/apt/lists/*

RUN pip3 install --break-system-packages edge-tts

WORKDIR /app
COPY server ./server

# drawn-by-code engine (MIT) — cloned at build time
RUN git clone --depth 1 https://github.com/illodev/drawn-by-code.git drawn-by-code \
  && cd drawn-by-code && npm install --omit=dev

ENV PORT=8787 \
    DRAWN_BY_CODE_DIR=/app/drawn-by-code \
    CHROME_PATH=/usr/bin/chromium \
    OUTPUT_DIR=/app/output/jobs

EXPOSE 8787
CMD ["node", "server/server.js"]
