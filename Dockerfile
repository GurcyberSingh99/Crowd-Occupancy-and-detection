FROM python:3.10-slim

WORKDIR /app

# Install system deps for opencv
RUN apt-get update && apt-get install -y \
    build-essential \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --upgrade pip
RUN pip install -r requirements.txt

COPY . /app/

# Run migrations and collect static
RUN python manage.py migrate --noinput

ENV PYTHONUNBUFFERED=1

EXPOSE 8000

CMD ["daphne", "-b", "0.0.0.0", "-p", "8000", "crowdproject.asgi:application"]
