# Crowd Occupancy & Detection System

Real-time crowd occupancy detection using **YOLOv8** with a **Django + Django Channels** backend and **SQLite** database.

## Features
- 🎥 Real-time person detection from video/webcam using YOLOv8
- 📊 Live dashboard with WebSocket updates
- 💾 Occupancy history stored in SQLite
- 🌐 REST API for latest snapshot and history
- 🐳 Docker support

## Quick Start

### 1. Install dependencies
```bash
pip install -r requirements.txt
```

### 2. Run migrations
```bash
python manage.py migrate
```

### 3. Start the server
```bash
python manage.py runserver 0.0.0.0:8000
```

### 4. Open the dashboard
Visit [http://localhost:8000](http://localhost:8000)

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Dashboard (HTML) |
| `/api/latest/` | GET | Latest occupancy snapshot (JSON) |
| `/api/history/?limit=50` | GET | Recent snapshots (JSON) |
| `/ws/occupancy/` | WebSocket | Real-time occupancy updates |

## Docker

```bash
docker-compose up --build
```

## Tech Stack
- **Backend**: Django 4.2 + Django Channels
- **Database**: SQLite
- **Detection**: YOLOv8 (ultralytics) + OpenCV
- **WebSocket**: Django Channels (in-memory layer)
- **Server**: Daphne (ASGI)
