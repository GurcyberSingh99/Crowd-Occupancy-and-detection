import threading
from django.apps import AppConfig


class OccupancyConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'occupancy'
    verbose_name = 'Crowd Occupancy'

    _started = False
    _detectors = {}

    def ready(self):
        import os, sys

        if OccupancyConfig._started:
            return

        is_runserver_child = os.environ.get('RUN_MAIN') == 'true'
        is_daphne = 'daphne' in (sys.argv[0] if sys.argv else '')
        if not (is_runserver_child or is_daphne):
            return

        OccupancyConfig._started = True
        self._create_default_areas()
        self._start_video_detectors()

    def _create_default_areas(self):
        """Create two default areas on first run."""
        try:
            from .models import Area

            if not Area.objects.exists():
                Area.objects.create(
                    name='Main Entrance',
                    description='Primary entrance monitoring via recorded footage',
                    source_type='video',
                    video_file='v1.mp4',
                    threshold_low=5,
                    threshold_high=12,
                    max_capacity=50,
                    is_active=True,
                )
                print("📍 Created area: Main Entrance (v1.mp4)")

                Area.objects.create(
                    name='Live Camera',
                    description='Real-time monitoring via laptop webcam',
                    source_type='webcam',
                    video_file='',
                    threshold_low=3,
                    threshold_high=8,
                    max_capacity=30,
                    is_active=True,
                )
                print("📷 Created area: Live Camera (webcam — starts on click)")
        except Exception as e:
            print(f"⚠️ Could not create default areas: {e}")

    def _start_video_detectors(self):
        """Start detectors ONLY for video-type areas on server boot.
        Webcam areas are started on-demand when user opens the detail page."""
        try:
            from .models import Area
            areas = Area.objects.filter(is_active=True, source_type='video')
            for area in areas:
                self._start_detector_for_area(area)
            webcam_count = Area.objects.filter(is_active=True, source_type='webcam').count()
            if webcam_count:
                print(f"📷 {webcam_count} webcam area(s) ready — will start when opened")
        except Exception as e:
            print(f"⚠️ Could not start detectors: {e}")

    @classmethod
    def _start_detector_for_area(cls, area):
        if area.id in cls._detectors:
            return

        try:
            from django.conf import settings
            from detector import VideoDetector
            from .models import OccupancySnapshot
        except ImportError as e:
            print(f"⚠️ Detector deps not available ({e}). Skipping: {area.name}")
            return

        if area.source_type == 'webcam':
            source = 0
            loop = True
        elif area.video_file:
            source = area.video_file
            loop = True
        else:
            print(f"⚠️ Area '{area.name}' has no source. Skipping.")
            return

        detector = VideoDetector(source=source, model_weights=settings.MODEL_WEIGHTS)

        def callback(payload):
            count = payload['people_count']
            level = area.classify(count)
            try:
                OccupancySnapshot.objects.create(
                    area=area,
                    timestamp=payload['timestamp'],
                    people_count=count,
                    occupancy_level=level,
                )
                print(f"✅ [{area.name}] {count} people — {level}")
            except Exception as e:
                print(f"❌ [{area.name}] DB error: {e}")

        def run():
            print(f"🚀 Starting detector for '{area.name}' — source: {source}")
            detector.run(callback=callback, interval_seconds=settings.INFER_INTERVAL, loop=loop)

        t = threading.Thread(target=run, daemon=True, name=f"detector-{area.id}")
        t.start()
        cls._detectors[area.id] = t
        print(f"🟢 Detector running: {area.name}")
