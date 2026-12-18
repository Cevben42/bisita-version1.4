import type {
  EstablishmentMarker,
  FeedbackRecord,
  GisLayer,
  HeatmapPoint,
  LguCity,
  PublicSpotReview,
  RecommendationItem,
  ReportRecord,
  ReportType,
  Survey,
  SurveyQuestion,
  TouristSpot,
  User,
  VisualizationType,
} from '../types/bisita';

const TOKEN_KEY = 'bisita_staff_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth (Staff Entrance)
  login: (username: string, password: string, region_key: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, region_key }),
    }),
  enterLgu: (city: LguCity, password?: string) =>
    request<{ token: string; user: User }>('/api/auth/enter-lgu', {
      method: 'POST',
      body: JSON.stringify({ city, password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<{ user: User }>('/api/auth/me'),

  // Standalone Public OpenStreetMap Tourist Explorer API (No GIS DB)
  getPublicOsmExplorer: (params?: { city?: string; refresh?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.city && params.city !== 'All') qs.set('city', params.city);
    if (params?.refresh) qs.set('refresh', '1');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{
      spots: TouristSpot[];
      establishments: EstablishmentMarker[];
      borders: GisLayer[];
      source: string;
      fetched_at: string;
    }>(`/api/public/osm/explorer${suffix}`);
  },

  // Tourist Spots & Establishments (GIS DB)
  getSpots: (params?: { includeInactive?: boolean; city?: string }) => {
    const qs = new URLSearchParams();
    if (params?.includeInactive) qs.set('includeInactive', 'true');
    if (params?.city && params.city !== 'All') qs.set('city', params.city);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ spots: TouristSpot[] }>(`/api/spots${suffix}`);
  },
  getPublicSpotReviews: (spotId: string) =>
    request<{ reviews: PublicSpotReview[] }>(`/api/spots/${encodeURIComponent(spotId)}/reviews`),
  trackSpotSearch: (id: string) =>
    request<{ ok: boolean }>(`/api/spots/${id}/search-hit`, { method: 'POST' }),
  getEstablishments: (city?: string) => {
    const qs = city && city !== 'All' ? `?city=${encodeURIComponent(city)}` : '';
    return request<{ establishments: EstablishmentMarker[] }>(`/api/establishments${qs}`);
  },
  createSpot: (payload: {
    name: string;
    description: string;
    address: string;
    city: LguCity;
    latitude: number;
    longitude: number;
    category: string;
    carrying_capacity: number;
    image_url?: string;
    facebook_url?: string;
    status: 'active' | 'inactive';
  }) =>
    request<{ spot: TouristSpot }>('/api/spots', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSpot: (
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      address: string;
      city: LguCity;
      latitude: number;
      longitude: number;
      category: string;
      carrying_capacity: number;
      image_url: string;
      facebook_url: string;
      status: 'active' | 'inactive';
    }>
  ) =>
    request<{ spot: TouristSpot }>(`/api/spots/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSpot: (id: string) => request<{ ok: boolean }>(`/api/spots/${id}`, { method: 'DELETE' }),
  setSpotStatus: (id: string, status: 'active' | 'inactive') =>
    request<{ spot: TouristSpot }>(`/api/spots/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  generateQr: (spotId: string, regenerate = false) =>
    request<{ qr: { id: string; tourist_spot_id: string; qr_data: string; access_link: string; generated_at: string } }>(
      `/api/spots/${spotId}/qr`,
      {
        method: 'POST',
        body: JSON.stringify({ regenerate }),
      }
    ),

  // Survey Config (Editable by GIS Staff) & Public Survey Fetch
  getSurveyConfig: (city: LguCity) =>
    request<{ survey: Survey }>(`/api/survey-config?city=${encodeURIComponent(city)}`),
  updateSurveyConfig: (payload: {
    lgu_city: LguCity;
    title: string;
    instructions: string;
    require_age: boolean;
    require_nationality: boolean;
    enable_gps_autofill: boolean;
    questions: SurveyQuestion[];
  }) =>
    request<{ survey: Survey }>('/api/survey-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getSurveyByToken: (token: string, track = true) =>
    request<{
      spot: TouristSpot;
      qr: { id: string; qr_data: string; access_link: string } | null;
      survey: Survey;
    }>(`/api/survey/${encodeURIComponent(token)}${track ? '' : '?track=0'}`),
  submitFeedback: (payload: {
    tourist_spot_id: string;
    survey_id?: string;
    qr_code_id?: string | null;
    tourist_name: string;
    age?: number;
    nationality: string;
    detected_location: string;
    rating: number;
    comment?: string;
    custom_answers?: Record<string, string>;
  }) =>
    request<{
      feedback_id: string;
      spot_name: string;
      rating: number;
      new_avg_rating: number;
    }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getFeedback: (params?: { city?: string; spot_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.city) qs.set('city', params.city);
    if (params?.spot_id && params.spot_id !== 'All') qs.set('spot_id', params.spot_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ feedback: FeedbackRecord[] }>(`/api/feedback${suffix}`);
  },
  updateFeedbackAction: (id: string, action_status: 'pending' | 'acknowledged' | 'resolved') =>
    request<{ ok: boolean }>(`/api/feedback/${id}/action`, {
      method: 'PATCH',
      body: JSON.stringify({ action_status }),
    }),

  // Heatmap, Analytics & Recommendations
  getHeatmap: (range: 'today' | 'weekly' | 'monthly', city: string) => {
    const qs = new URLSearchParams({ range, city });
    return request<{ points: HeatmapPoint[]; max_visits: number; start_date: string }>(`/api/heatmap?${qs.toString()}`);
  },
  getAnalytics: (city: LguCity, range = 'monthly') => {
    const qs = new URLSearchParams({ city, range });
    return request<ReportRecord['report_data'] & { recommendations: RecommendationItem[] }>(
      `/api/analytics?${qs.toString()}`
    );
  },

  // GIS Layers
  getLayers: (city?: string) => {
    const qs = city && city !== 'All' ? `?city=${encodeURIComponent(city)}` : '';
    return request<{ layers: GisLayer[] }>(`/api/gis/layers${qs}`);
  },
  refreshLayerData: (id: string) =>
    request<{ ok: boolean; recorded_at: string }>(`/api/gis/layers/${id}/refresh`, { method: 'POST' }),

  // Reports
  getReports: (city?: string) => {
    const qs = city && city !== 'All' ? `?city=${encodeURIComponent(city)}` : '';
    return request<{ reports: ReportRecord[] }>(`/api/reports${qs}`);
  },
  createReport: (payload: {
    title: string;
    city_filter: LguCity;
    date_range: string;
    report_type: ReportType;
    visualization_type: VisualizationType;
  }) =>
    request<{ report: ReportRecord }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const val = row[h] ?? '';
          const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
          return `"${str.replace(/"/g, '""')}"`;
        })
        .join(',')
    ),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
