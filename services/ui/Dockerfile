FROM python:3.12-slim AS build
WORKDIR /app
COPY services/ui/requirements.txt .
RUN pip install --no-cache-dir --prefix=/install -r requirements.txt

FROM python:3.12-slim
RUN useradd -m app
WORKDIR /app
COPY --from=build /install /usr/local
COPY services/ui/src/ ./services/ui/src/
USER app
EXPOSE 8000
CMD ["uvicorn", "services.ui.src.main:app", "--host", "0.0.0.0", "--port", "8000"]
