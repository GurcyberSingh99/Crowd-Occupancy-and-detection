import csv
import json
from io import StringIO
from django.http import JsonResponse, HttpResponse
from django.shortcuts import render, get_object_or_404
from django.utils import timezone
from django.db.models import Avg, Max, Min, Count
from datetime import timedelta
from .models import Area, OccupancySnapshot


def home(request):
    """Home page showing all areas."""
    areas = Area.objects.filter(is_active=True)
    areas_list = [{'id': a.id, 'max_capacity': a.max_capacity} for a in areas]
    areas_json = f'<script id="areas-data" type="application/json">{json.dumps(areas_list)}</script>'
    return render(request, 'occupancy/index.html', {'areas': areas, 'areas_json': areas_json})


def area_detail(request, area_id):
    """Full detail monitoring view for one area."""
    area = get_object_or_404(Area, id=area_id, is_active=True)
    area_data = json.dumps({
        'id': area.id,
        'name': area.name,
        'description': area.description or 'Live monitoring',
        'source_type': area.source_type,
        'max_capacity': area.max_capacity,
        'threshold_high': area.threshold_high,
    })
    area_json = f'<script id="area-data" type="application/json">{area_data}</script>'
    return render(request, 'occupancy/area_detail.html', {'area_json': area_json})


# ==================== API ====================

def api_areas(request):
    """List all active areas with their latest snapshot."""
    areas = Area.objects.filter(is_active=True)
    result = []
    for area in areas:
        latest = OccupancySnapshot.objects.filter(area=area).first()
        result.append({
            'id': area.id,
            'name': area.name,
            'description': area.description,
            'source_type': area.source_type,
            'max_capacity': area.max_capacity,
            'threshold_high': area.threshold_high,
            'latest': latest.to_dict() if latest else None,
        })
    return JsonResponse(result, safe=False)


def api_latest(request, area_id):
    """Latest snapshot for a specific area."""
    snapshot = OccupancySnapshot.objects.filter(area_id=area_id).first()
    if not snapshot:
        return JsonResponse({})
    return JsonResponse(snapshot.to_dict())


def api_history(request, area_id):
    """10-min avg history for an area (last 1 hour, 6 slots)."""
    area = get_object_or_404(Area, id=area_id)
    now = timezone.now()
    slots = []
    for i in range(6):
        start = now - timedelta(minutes=(i + 1) * 10)
        end = now - timedelta(minutes=i * 10)
        qs = OccupancySnapshot.objects.filter(area=area, timestamp__gte=start, timestamp__lt=end)
        avg_result = qs.aggregate(avg_count=Avg('people_count'))
        avg_count = avg_result['avg_count']
        if avg_count is not None:
            avg_count = round(avg_count)
            level = area.classify(avg_count)
        else:
            avg_count = None
            level = None
        slots.append({
            'minutes_ago': f'{i * 10}-{(i + 1) * 10}',
            'avg_people': avg_count,
            'occupancy_level': level,
        })
    return JsonResponse(slots, safe=False)


def api_daily_stats(request, area_id):
    """Today's stats for an area."""
    area = get_object_or_404(Area, id=area_id)
    now = timezone.now()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    qs = OccupancySnapshot.objects.filter(area=area, timestamp__gte=today_start)
    stats = qs.aggregate(
        avg_count=Avg('people_count'),
        max_count=Max('people_count'),
        min_count=Min('people_count'),
        total=Count('id'),
    )
    busiest_hour = None
    busiest_avg = 0
    for h in range(24):
        h_start = today_start + timedelta(hours=h)
        h_end = h_start + timedelta(hours=1)
        if h_start > now:
            break
        h_avg = qs.filter(timestamp__gte=h_start, timestamp__lt=h_end).aggregate(a=Avg('people_count'))['a']
        if h_avg and h_avg > busiest_avg:
            busiest_avg = round(h_avg)
            busiest_hour = f'{h:02d}:00 - {h + 1:02d}:00'
    return JsonResponse({
        'avg': round(stats['avg_count']) if stats['avg_count'] else 0,
        'max': stats['max_count'] or 0,
        'min': stats['min_count'] or 0,
        'total_readings': stats['total'],
        'busiest_hour': busiest_hour or 'N/A',
    })

from django.views.decorators.csrf import csrf_exempt


@csrf_exempt
def api_process_frame(request, area_id):
    """Receive a webcam frame from the browser, run YOLO, save result."""
    if request.method != 'POST':
        return JsonResponse({'error': 'POST required'}, status=405)

    area = get_object_or_404(Area, id=area_id)

    try:
        import base64
        import numpy as np
        import cv2
        from ultralytics import YOLO
        from django.conf import settings

        # Get base64 image from request
        body = json.loads(request.body)
        img_data = body.get('frame', '')
        if ',' in img_data:
            img_data = img_data.split(',')[1]  # Remove data:image/jpeg;base64, prefix

        # Decode to numpy array
        img_bytes = base64.b64decode(img_data)
        img_array = np.frombuffer(img_bytes, dtype=np.uint8)
        frame = cv2.imdecode(img_array, cv2.IMREAD_COLOR)

        if frame is None:
            return JsonResponse({'error': 'Invalid frame'}, status=400)

        # Load model (cached after first call)
        if not hasattr(api_process_frame, '_model'):
            api_process_frame._model = YOLO(settings.MODEL_WEIGHTS)
        model = api_process_frame._model

        # Run YOLO
        results = model.predict(frame, imgsz=640, conf=0.35, verbose=False)
        count = 0
        if results and results[0].boxes is not None:
            classes = results[0].boxes.cls.cpu().numpy()
            count = int(np.sum(classes == 0))  # person class

        level = area.classify(count)

        # Save to DB
        snapshot = OccupancySnapshot.objects.create(
            area=area,
            people_count=count,
            occupancy_level=level,
        )
        print(f"📷 [{area.name}] Browser frame: {count} people — {level}")

        return JsonResponse(snapshot.to_dict())

    except Exception as e:
        print(f"❌ Frame processing error: {e}")
        return JsonResponse({'error': str(e)}, status=500)


def api_export_csv(request, area_id):
    """Export today's data for an area as CSV."""
    area = get_object_or_404(Area, id=area_id)
    now = timezone.now()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    qs = OccupancySnapshot.objects.filter(area=area, timestamp__gte=today_start)
    output = StringIO()
    writer = csv.writer(output)
    writer.writerow(['Timestamp', 'People Count', 'Occupancy Level'])
    for s in qs:
        writer.writerow([s.timestamp.isoformat(), s.people_count, s.occupancy_level])
    response = HttpResponse(output.getvalue(), content_type='text/csv')
    response['Content-Disposition'] = f'attachment; filename="{area.name}_{now.strftime("%Y%m%d")}.csv"'
    return response
