# import os
# import asyncio
# from fastapi import FastAPI, WebSocket, WebSocketDisconnect, BackgroundTasks
# from fastapi.responses import HTMLResponse
# from fastapi.middleware.cors import CORSMiddleware
# from pymongo import MongoClient
# from typing import List
# from datetime import datetime
# from dotenv import load_dotenv

# from detector import VideoDetector
# from utils import classify_occupancy, now_utc


# load_dotenv()

# MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
# DB_NAME = os.getenv("DB_NAME", "crowd_db")
# COLLECTION_NAME = os.getenv("COLLECTION_NAME", "snapshots")

# # VIDEO_SOURCE = os.getenv("VIDEO_SOURCE", "0")  # 0 or path or rtsp
# VIDEO_SOURCE = "v1.mp4"

# MODEL_WEIGHTS = os.getenv("MODEL_WEIGHTS", "yolov8n.pt")
# INFER_INTERVAL = float(os.getenv("INFER_INTERVAL", "1.0"))  # seconds

# app = FastAPI(title="Crowd Occupancy System")

# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=["*"],
#     allow_methods=["*"],
#     allow_headers=["*"],
#     allow_credentials=True
# )

# # MongoDB client
# client = MongoClient(MONGO_URI)
# db = client[DB_NAME]
# collection = db[COLLECTION_NAME]

# # Manage connected WebSocket clients
# class ConnectionManager:
#     def __init__(self):
#         self.active: List[WebSocket] = []

#     async def connect(self, websocket: WebSocket):
#         await websocket.accept()
#         self.active.append(websocket)

#     def disconnect(self, websocket: WebSocket):
#         if websocket in self.active:
#             self.active.remove(websocket)

#     async def broadcast(self, message: dict):
#         remove = []
#         for ws in self.active:
#             try:
#                 await ws.send_json(message, mode="text")
#             except Exception:
#                 remove.append(ws)
#         for r in remove:
#             self.disconnect(r)

# manager = ConnectionManager()

# # Create detector
# # Decide source: if env VIDEO_SOURCE == "0", pass 0 (webcam)
# def parse_source(s: str):
#     if s == "0":
#         return 0
#     return s

# detector = VideoDetector(source=parse_source(VIDEO_SOURCE), model_weights=MODEL_WEIGHTS)

# # Background task that will be started on startup
# async def detector_callback(payload: dict):
#     # payload: timestamp (datetime), people_count, occupancy_level
#     # store to DB
#     doc = {
#         "timestamp": payload["timestamp"],
#         "people_count": payload["people_count"],
#         "occupancy_level": payload["occupancy_level"],
#     }
#     try:
#         collection.insert_one(doc)
#     except Exception as e:
#         print("Mongo insert error:", e)

#     # broadcast to WebSocket clients
#     try:
#         # convert timestamp to isoformat string
#         payload_to_send = dict(payload)
#         if isinstance(payload_to_send.get("timestamp"), datetime):
#             payload_to_send["timestamp"] = payload_to_send["timestamp"].isoformat()
#         await manager.broadcast(payload_to_send)
#     except Exception as e:
#         print("Broadcast error:", e)

# @app.on_event("startup")
# async def startup_event():
#     # start detector background task
#     loop = asyncio.get_event_loop()
#     print("Starting detector background task...")
#     loop.create_task(detector.start(detector_callback, interval_seconds=INFER_INTERVAL))

# @app.on_event("shutdown")
# async def shutdown_event():
#     detector.stop()

# @app.get("/")
# async def root():
#     return {"message": "Crowd Occupancy Detection API is running."}

# @app.get("/latest")
# async def latest_snapshot():
#     doc = collection.find_one(sort=[("timestamp", -1)])
#     if not doc:
#         return {}
#     doc["_id"] = str(doc["_id"])
#     doc["timestamp"] = doc["timestamp"].isoformat()
#     return doc

# @app.get("/history")
# async def history(limit: int = 50):
#     docs = []
#     for d in collection.find().sort("timestamp", -1).limit(limit):
#         d["_id"] = str(d["_id"])
#         d["timestamp"] = d["timestamp"].isoformat() if isinstance(d["timestamp"], datetime) else d["timestamp"]
#         docs.append(d)
#     return docs

# @app.websocket("/ws/occupancy")
# async def ws_occupancy(websocket: WebSocket):
#     await manager.connect(websocket)
#     try:
#         while True:
#             # keep connection alive, expect pings from client
#             await websocket.receive_text()
#     except WebSocketDisconnect:
#         manager.disconnect(websocket)
#     except Exception:
#         manager.disconnect(websocket)

import asyncio
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pymongo import MongoClient
from typing import List
from datetime import datetime

from detector import VideoDetector
from utils import classify_occupancy, now_utc

# ------------------ CONFIGURATION ------------------
MONGO_URI = "mongodb://localhost:27017"
DB_NAME = "crowd_db"
COLLECTION_NAME = "snapshots"

VIDEO_SOURCE = "v1.mp4"  # Your video file in same folder
MODEL_WEIGHTS = "yolov8n.pt"
INFER_INTERVAL = 1.0  # seconds

# ------------------ FASTAPI APP ------------------
app = FastAPI(title="Crowd Occupancy System")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=True
)

# ------------------ MONGODB CLIENT ------------------
client = MongoClient(MONGO_URI)
db = client[DB_NAME]
collection = db[COLLECTION_NAME]

print("MongoDB connected to:", MONGO_URI)
print("Database:", DB_NAME, "Collection:", COLLECTION_NAME)

# ------------------ WEBSOCKET MANAGER ------------------
class ConnectionManager:
    def __init__(self):
        self.active: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active:
            self.active.remove(websocket)

    async def broadcast(self, message: dict):
        remove = []
        for ws in self.active:
            try:
                await ws.send_json(message, mode="text")
            except Exception:
                remove.append(ws)
        for r in remove:
            self.disconnect(r)

manager = ConnectionManager()

# ------------------ DETECTOR ------------------
def parse_source(s: str):
    if s == "0":
        return 0
    return s

detector = VideoDetector(source=parse_source(VIDEO_SOURCE), model_weights=MODEL_WEIGHTS)
print("Video source set to:", VIDEO_SOURCE)

# ------------------ CALLBACK ------------------
async def detector_callback(payload: dict):
    print("Detector callback called with payload:", payload)  # DEBUG
    doc = {
        "timestamp": payload["timestamp"],
        "people_count": payload["people_count"],
        "occupancy_level": payload["occupancy_level"],
    }
    try:
        collection.insert_one(doc)
        print("✅ Mongo insert success:", doc)  # DEBUG
    except Exception as e:
        print("❌ Mongo insert error:", e)

    # Broadcast to websocket clients
    try:
        payload_to_send = dict(payload)
        if isinstance(payload_to_send.get("timestamp"), datetime):
            payload_to_send["timestamp"] = payload_to_send["timestamp"].isoformat()
        await manager.broadcast(payload_to_send)
    except Exception as e:
        print("❌ Broadcast error:", e)

# ------------------ FASTAPI EVENTS ------------------
@app.on_event("startup")
async def startup_event():
    loop = asyncio.get_event_loop()
    print("Starting detector background task...")
    loop.create_task(detector.start(detector_callback, interval_seconds=INFER_INTERVAL))

@app.on_event("shutdown")
async def shutdown_event():
    detector.stop()
    print("Detector stopped.")

# ------------------ API ROUTES ------------------
@app.get("/")
async def root():
    return {"message": "Crowd Occupancy Detection API is running."}

@app.get("/latest")
async def latest_snapshot():
    doc = collection.find_one(sort=[("timestamp", -1)])
    if not doc:
        return {}
    doc["_id"] = str(doc["_id"])
    doc["timestamp"] = doc["timestamp"].isoformat()
    return doc

@app.get("/history")
async def history(limit: int = 50):
    docs = []
    for d in collection.find().sort("timestamp", -1).limit(limit):
        d["_id"] = str(d["_id"])
        d["timestamp"] = d["timestamp"].isoformat() if isinstance(d["timestamp"], datetime) else d["timestamp"]
        docs.append(d)
    return docs

@app.websocket("/ws/occupancy")
async def ws_occupancy(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()  # keep connection alive
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)

