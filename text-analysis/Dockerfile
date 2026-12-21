# syntax=docker/dockerfile:1.7

FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential cmake git ffmpeg curl ca-certificates && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /opt/whisper.cpp
RUN git clone --depth 1 https://github.com/ggerganov/whisper.cpp.git . && \
    cmake -B build -DCMAKE_BUILD_TYPE=Release && \
    cmake --build build --config Release -j"$(nproc)" && \
    mkdir -p /models
RUN --mount=type=cache,target=/var/cache/whisper-models,sharing=locked \
    mkdir -p /models /var/cache/whisper-models && \
    if [ ! -s /var/cache/whisper-models/ggml-large-v3-turbo-q5_0.bin ]; then \
      curl -L --fail \
        "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin" \
        -o /var/cache/whisper-models/ggml-large-v3-turbo-q5_0.bin.tmp && \
      mv /var/cache/whisper-models/ggml-large-v3-turbo-q5_0.bin.tmp \
         /var/cache/whisper-models/ggml-large-v3-turbo-q5_0.bin; \
    fi && \
    cp /var/cache/whisper-models/ggml-large-v3-turbo-q5_0.bin \
       /models/ggml-large-v3-turbo-q5_0.bin

WORKDIR /app
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip,sharing=locked \
    pip install --cache-dir=/root/.cache/pip -r requirements.txt
COPY app ./app

EXPOSE 8000
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
