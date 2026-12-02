# syntax=docker/dockerfile:1.6

# ============================================================================
# Stage 1 — Builder: install dependencies into a virtual environment
# ============================================================================
FROM python:3.11-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# System build tools (only present in the builder stage — not in final image)
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
        gcc \
        libffi-dev \
        libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Create an isolated virtualenv
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# Install Python dependencies
COPY requirements.txt .
RUN pip install --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# ============================================================================
# Stage 2 — Runtime: minimal image with only what's needed to run the app
# ============================================================================
FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    PORT=8080

# Runtime system libraries
# (Add libmagic1 for python-magic / file-type sniffing, poppler-utils for PDFs)
RUN apt-get update && apt-get install -y --no-install-recommends \
        libmagic1 \
        poppler-utils \
        curl \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

# Non-root user for security (Cloud Run best practice)
RUN groupadd --system app && \
    useradd  --system --gid app --home-dir /app --shell /sbin/nologin app

WORKDIR /app

# Copy the virtualenv from the builder stage
COPY --from=builder /opt/venv /opt/venv

# Copy application code (with correct ownership)
COPY --chown=app:app . .

# Create writable dirs for ephemeral files
RUN mkdir -p /app/uploads /app/outputs && chown -R app:app /app

USER app

# Cloud Run injects $PORT (default 8080); EXPOSE is documentation
EXPOSE 8080

# Healthcheck (optional — Cloud Run uses its own readiness probe)
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -fsS http://127.0.0.1:${PORT}/api/health || exit 1

# Production server: Gunicorn process manager + Uvicorn workers
# - workers: 2 (tune based on CPU; rule of thumb: 2*cores + 1)
# - timeout: 600s for long-running agent calls
# - graceful shutdown: 30s
CMD exec gunicorn main:app \
        --bind 0.0.0.0:${PORT} \
        --workers 2 \
        --worker-class uvicorn.workers.UvicornWorker \
        --timeout 600 \
        --graceful-timeout 30 \
        --keep-alive 5 \
        --access-logfile - \
        --error-logfile - \
        --log-level info