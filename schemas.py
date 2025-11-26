from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class OccupancySnapshot(BaseModel):
    area_id: str
    timestamp: datetime
    people_count: int
    occupancy_level: str  # "Low"|"Moderate"|"High"
