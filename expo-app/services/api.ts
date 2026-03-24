// ─── API service for Django Crowd Monitor backend ───

// Change this to your Django server's IP/port.
// For iOS simulator use localhost; for physical device use your machine's LAN IP.
export const API_BASE_URL = 'http://10.36.66.155:8000';

export interface AreaData {
  id: number;
  name: string;
  description: string;
  source_type: 'webcam' | 'video';
  max_capacity: number;
  threshold_high: number;
  latest: SnapshotData | null;
}

export interface SnapshotData {
  area_id: number;
  area_name: string;
  timestamp: string;
  people_count: number;
  occupancy_level: string;
}

export interface HistorySlot {
  minutes_ago: string;
  avg_people: number | null;
  occupancy_level: string | null;
}

export interface DailyStats {
  avg: number;
  max: number;
  min: number;
  total_readings: number;
  busiest_hour: string;
}

export async function fetchAreas(): Promise<AreaData[]> {
  const res = await fetch(`${API_BASE_URL}/api/areas/`);
  return res.json();
}

export async function fetchLatest(areaId: number): Promise<SnapshotData> {
  const res = await fetch(`${API_BASE_URL}/api/latest/${areaId}/`);
  return res.json();
}

export async function fetchHistory(areaId: number): Promise<HistorySlot[]> {
  const res = await fetch(`${API_BASE_URL}/api/history/${areaId}/`);
  return res.json();
}

export async function fetchDailyStats(areaId: number): Promise<DailyStats> {
  const res = await fetch(`${API_BASE_URL}/api/daily-stats/${areaId}/`);
  return res.json();
}

export async function processFrame(areaId: number, base64Frame: string): Promise<SnapshotData> {
  const res = await fetch(`${API_BASE_URL}/api/process-frame/${areaId}/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ frame: base64Frame }),
  });
  return res.json();
}

export function getExportCsvUrl(areaId: number): string {
  return `${API_BASE_URL}/api/export-csv/${areaId}/`;
}
