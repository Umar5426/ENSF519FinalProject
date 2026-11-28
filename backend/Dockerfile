FROM python:3.12-slim
ARG DEPLOY_COMMIT=local
ENV DEPLOY_COMMIT=$DEPLOY_COMMIT
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DATABASE_PATH=/data/northline.sqlite3
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --uid 10001 --create-home northline && mkdir /data && chown northline:northline /data
COPY --chown=northline:northline backend ./backend
USER northline
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health',timeout=4)"
CMD ["python", "-m", "uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
