# syntax=docker/dockerfile:1.7

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    MODELS_DIR=/app/models

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

COPY vector-analysis/requirements.txt ./
RUN --mount=type=cache,target=/root/.cache/pip,sharing=locked \
    pip install --cache-dir=/root/.cache/pip -r requirements.txt

COPY vector-analysis/app ./app
COPY genre-analysis/models/mtg-jamendo/feature-extractor/discogs-effnet-bsdynamic-1.onnx ./models/mtg-jamendo/feature-extractor/discogs-effnet-bsdynamic-1.onnx
COPY genre-analysis/models/mtg-jamendo/NOTICE.md ./models/mtg-jamendo/NOTICE.md
COPY genre-analysis/models/mtg-jamendo/LICENSE ./models/mtg-jamendo/LICENSE

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
