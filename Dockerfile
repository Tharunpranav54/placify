FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN mkdir -p uploads

ENV PORT=5000
ENV DB_BACKEND=sqlite
EXPOSE 5000

# Single unified worker + 128 threads keeps the in-memory SSE real-time hub shared across all users
# and handles dynamic $PORT assigned by cloud hosts (Render/Railway/Fly.io).
CMD ["sh", "-c", "exec gunicorn -w 1 --threads 128 -b 0.0.0.0:${PORT:-5000} --timeout 300 --keep-alive 5 app:app"]
