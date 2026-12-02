FROM python:3.12-slim AS build
WORKDIR /app
COPY services/validators/requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

FROM python:3.12-slim
RUN useradd -m app
WORKDIR /app
COPY --from=build /install /usr/local
COPY config/ ./config/
COPY services/scorer/src/ ./services/scorer/src/
COPY services/validators/src/ ./services/validators/src/
USER app
EXPOSE 8000
CMD ["uvicorn", "services.validators.src.main:app", "--host", "0.0.0.0", "--port", "8000"]
