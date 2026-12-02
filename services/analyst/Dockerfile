FROM python:3.12-slim AS build
WORKDIR /app
COPY services/analyst/requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

FROM python:3.12-slim
RUN useradd -m app
WORKDIR /app
COPY --from=build /install /usr/local
COPY config/ ./config/
COPY services/analyst/src/ ./services/analyst/src/
USER app
EXPOSE 8000
CMD ["uvicorn", "services.analyst.src.main:app", "--host", "0.0.0.0", "--port", "8000"]
