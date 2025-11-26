import cv2
import asyncio
import numpy as np
from ultralytics import YOLO
from typing import Callable, Optional
from utils import classify_occupancy, now_utc


print("hii121")
class VideoDetector:
    """
    Runs YOLOv8 on frames from a source and calls a callback with the detection results.
    """

    def __init__(self, source=0, model_weights="yolov8n.pt", imgsz=640, conf=0.35, person_class_idx=0):
        """
        source: 0 for webcam, or path/RTSP string
        model_weights: path to weights (uses yolov8n.pt by default; will auto-download)
        imgsz: inference image size
        conf: confidence threshold
        person_class_idx: class index for 'person' in COCO = 0
        """
        self.source = source
        self.model = YOLO(model_weights)
        self.imgsz = imgsz
        self.conf = conf
        self.person_class_idx = person_class_idx
        self._running = False
        self._cap = None

    async def start(self, callback: Callable[[dict], None], interval_seconds: float = 1.0):
        """
        callback receives dict { 'timestamp': datetime, 'people_count': int, 'occupancy_level': str }
        Runs until stop() is called.
        interval_seconds: how often to send updates (averaged)
        """
        loop = asyncio.get_event_loop()
        self._cap = cv2.VideoCapture(self.source)
        if not self._cap.isOpened():
            raise RuntimeError(f"Cannot open video source: {self.source}")
        self._running = True

        # We'll read frames as fast as possible but emit aggregated counts every interval_seconds
        last_emit = loop.time()
        accumulated_counts = []
        print("hii111")
        while self._running:
            ret, frame = self._cap.read()
            if not ret:
                # if using a file and reached end, optionally loop
                await asyncio.sleep(0.1)
                continue

            # Resize to improve speed (but keep aspect)
            h, w = frame.shape[:2]
            scale = self.imgsz / max(h, w)
            if scale < 1.0:
                frame_resized = cv2.resize(frame, (int(w*scale), int(h*scale)))
            else:
                frame_resized = frame

            # Run inference (ultralytics accepts BGR numpy arrays)
            results = self.model(frame_resized, imgsz=self.imgsz, conf=self.conf, verbose=False)
            # results may be a list-like; get first
            res = results[0]
            person_count = 0
            if hasattr(res, 'boxes') and res.boxes is not None and len(res.boxes) > 0:
                # res.boxes.cls could be a tensor
                try:
                    cls_array = res.boxes.cls.cpu().numpy()
                except Exception:
                    # fallback: treat as list
                    cls_array = np.array([int(x) for x in res.boxes.cls])
                person_count = int((cls_array == self.person_class_idx).sum())
            else:
                person_count = 0

            accumulated_counts.append(person_count)

            now = loop.time()
            if (now - last_emit) >= interval_seconds:
                # compute average count in this interval
                avg_count = int(round(sum(accumulated_counts) / max(1, len(accumulated_counts))))
                occupancy_level = classify_occupancy(avg_count)
                payload = {
                    "timestamp": now_utc(),
                    "people_count": int(avg_count),
                    "occupancy_level": occupancy_level
                }
                # call callback (could be a coroutine or normal function)
                if asyncio.iscoroutinefunction(callback):
                    await callback(payload)
                else:
                    # run in loop to avoid blocking
                    await loop.run_in_executor(None, callback, payload)

                # reset
                accumulated_counts = []
                last_emit = now

            # small sleep so we don't hog CPU too hard
            await asyncio.sleep(0.001)

        # cleanup
        self._cap.release()

    def stop(self):
        self._running = False
        print("hii11")
    print("hi232i")
