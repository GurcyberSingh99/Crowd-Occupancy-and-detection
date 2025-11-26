from datetime import datetime

def classify_occupancy(count: int, thresholds=(5, 12)):
    """
    thresholds is (low_to_moderate, moderate_to_high)
    Adjust thresholds to your campus sizes.
    """
    if count <= thresholds[0]:
        return "Low"
    elif count <= thresholds[1]:
        return "Moderate"
    else:
        return "High"

def now_utc():
    return datetime.utcnow()
