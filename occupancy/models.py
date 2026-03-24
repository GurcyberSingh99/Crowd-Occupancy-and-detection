from django.db import models


class Area(models.Model):
    """A monitored zone/location."""
    SOURCE_CHOICES = [
        ('webcam', 'Webcam (Live Camera)'),
        ('video', 'Uploaded Video'),
    ]
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, default='')
    source_type = models.CharField(max_length=10, choices=SOURCE_CHOICES, default='video')
    video_file = models.CharField(max_length=255, blank=True, default='')
    threshold_low = models.IntegerField(default=5)
    threshold_high = models.IntegerField(default=12)
    max_capacity = models.IntegerField(default=50)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name

    def classify(self, count):
        if count <= self.threshold_low:
            return 'Low'
        elif count <= self.threshold_high:
            return 'Moderate'
        return 'High'


class OccupancySnapshot(models.Model):
    """A single crowd count reading for a specific area."""
    area = models.ForeignKey(Area, on_delete=models.CASCADE, related_name='snapshots', null=True, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)
    people_count = models.IntegerField()
    occupancy_level = models.CharField(max_length=20)

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        area_name = self.area.name if self.area else 'Unknown'
        return f"{area_name} — {self.people_count} @ {self.timestamp:%H:%M:%S}"

    def to_dict(self):
        return {
            'area_id': self.area_id,
            'area_name': self.area.name if self.area else 'Unknown',
            'timestamp': self.timestamp.isoformat(),
            'people_count': self.people_count,
            'occupancy_level': self.occupancy_level,
        }
