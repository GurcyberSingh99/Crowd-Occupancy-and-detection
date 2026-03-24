import cv2
import numpy as np
from ultralytics import YOLO
from typing import Callable


class VideoDetector:
    """Runs YOLOv8 on frames from a video source."""

    def __init__(self, source=0, model_weights="yolov8n.pt", imgsz=640, conf=0.35, person_class_idx=0):
        self.source = source
        self.imgsz = imgsz
        self.conf = conf
        self.person_class_idx = person_class_idx
        self.model = YOLO(model_weights)
        self.running = False

    def run(self, callback: Callable, interval_seconds: float = 1.0, loop: bool = True):
        """
        Run detector.
        loop=True: loops video forever (or webcam runs continuously)
        loop=False: plays video once then stops
        """
        import time
        from datetime import datetime

        self.running = True
        while self.running:
            if isinstance(self.source, int):
                # Try multiple backends — Windows cameras are picky
                cap = None
                for backend in [cv2.CAP_MSMF, cv2.CAP_DSHOW, cv2.CAP_ANY]:
                    test = cv2.VideoCapture(self.source, backend)
                    if test.isOpened():
                        ret, _ = test.read()
                        if ret:
                            cap = test
                            print(f"📷 Camera opened with backend: {backend}")
                            break
                    test.release()
                if cap is None:
                    print(f"❌ Cannot open webcam (tried all backends). Check Windows Settings > Privacy > Camera.")
                    time.sleep(10)
                    continue
            else:
                cap = cv2.VideoCapture(self.source)
            if not cap.isOpened():
                print(f"❌ Cannot open source: {self.source}")
                time.sleep(5)
                continue

            last_time = 0
            while self.running and cap.isOpened():
                ret, frame = cap.read()
                if not ret:
                    if loop and isinstance(self.source, str):
                        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                        continue
                    else:
                        break

                now = time.time()
                if now - last_time < interval_seconds:
                    continue
                last_time = now

                results = self.model.predict(frame, imgsz=self.imgsz, conf=self.conf, verbose=False)
                count = 0
                if results and results[0].boxes is not None:
                    classes = results[0].boxes.cls.cpu().numpy()
                    count = int(np.sum(classes == self.person_class_idx))

                payload = {'people_count': count, 'timestamp': datetime.utcnow()}
                try:
                    callback(payload)
                except Exception as e:
                    print(f"❌ Callback error: {e}")

            cap.release()
            if not loop:
                print(f"🏁 Video finished (play once): {self.source}")
                self.running = False
                break

    def stop(self):
        self.running = False
