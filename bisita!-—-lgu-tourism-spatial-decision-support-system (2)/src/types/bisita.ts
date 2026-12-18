export type UserRole = 'admin' | 'lgu_personnel' | 'tourist';
export type RecordStatus = 'active' | 'inactive';
export type LguCity = 'Iligan City' | 'Cagayan De Oro City' | 'Tangub City';
export type SpotCategory =
  | 'Waterfalls & Nature'
  | 'Caves & Gorges'
  | 'Springs & Beaches'
  | 'Parks & Gardens'
  | 'Heritage & Religious'
  | 'Adventure & Viewpoint';

export type VisualizationType = 'heatmap' | 'dashboard' | 'chart';
export type ReportType = 'tourist_summary' | 'feedback_summary' | 'spatial_activity';
export type GisLayerType = 'locality_border' | 'route' | 'congestion_zone' | 'tourism_cluster' | 'establishment';

export interface User {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  full_name: string;
  lgu_office: string;
  assigned_lgu: LguCity | 'All';
  status: RecordStatus;
  created_at: string;
  updated_at: string;
}

export interface TouristSpot {
  id: string;
  name: string;
  description: string;
  address: string;
  city: LguCity;
  latitude: number;
  longitude: number;
  category: SpotCategory;
  carrying_capacity: number;
  image_url: string;
  facebook_url: string;
  search_count: number;
  status: RecordStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
  // Computed fields
  today_visits: number;
  total_visits: number;
  avg_rating: number;
  feedback_count: number;
  qr_token: string | null;
  access_link: string | null;
  source?: 'gis' | 'openstreetmap';
  osm_url?: string;
  website?: string;
  opening_hours?: string;
  phone?: string;
  wikipedia_url?: string;
}

export interface EstablishmentMarker {
  id: string;
  name: string;
  type: 'Hotel / Lodging' | 'Tourism Desk' | 'Transport Hub' | 'Dining & Souvenirs';
  city: LguCity;
  latitude: number;
  longitude: number;
  address: string;
}

export interface SurveyQuestion {
  id: string;
  label: string;
  type: 'text' | 'select';
  options?: string[];
  required: boolean;
  enabled: boolean;
}

export interface Survey {
  id: string;
  lgu_city: LguCity;
  title: string;
  instructions: string;
  require_age: boolean;
  require_nationality: boolean;
  enable_gps_autofill: boolean;
  questions: SurveyQuestion[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface FeedbackRecord {
  id: string;
  tourist_id: string | null;
  tourist_spot_id: string;
  spot_name?: string;
  spot_city?: LguCity;
  survey_id: string;
  qr_code_id: string | null;
  tourist_name: string;
  age: number | null;
  nationality: string;
  detected_location: string;
  rating: number;
  comment: string;
  custom_answers?: Record<string, string>;
  action_status: 'pending' | 'acknowledged' | 'resolved';
  suggested_action?: string;
  submitted_at: string;
}

export interface PublicSpotReview {
  id: string;
  tourist_name: string;
  nationality: string;
  rating: number;
  comment: string;
  submitted_at: string;
}

export type GeoJsonGeometry =
  | { type: 'Point'; coordinates: number[] }
  | { type: 'LineString'; coordinates: number[][] }
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] };

export interface GeoJsonFeature {
  type: 'Feature';
  properties: Record<string, unknown> | null;
  geometry: GeoJsonGeometry | null;
}

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
}

export interface GisLayer {
  id: string;
  name: string;
  city: LguCity | 'All';
  layer_type: GisLayerType;
  geometry_data: GeoJsonFeatureCollection;
  color: string;
  visible: boolean;
  managed_by: string;
  updated_at: string;
  last_data_sync?: string | null;
  data_source?: string | null;
  feature_count?: number;
}

export interface TouristStatistic {
  id: string;
  tourist_spot_id: string;
  spot_name?: string;
  city?: LguCity;
  visit_count: number;
  avg_rating: number;
  stat_date: string;
}

export interface HeatmapPoint {
  spot_id: string;
  name: string;
  city: LguCity;
  latitude: number;
  longitude: number;
  visit_count: number;
  avg_rating: number;
  carrying_capacity: number;
  density_intensity: number;
  rating_intensity: number;
}

export interface RecommendationItem {
  spot_id: string;
  spot_name: string;
  city: LguCity;
  condition: 'High visits' | 'Low ratings' | 'Low engagement' | 'Congested area';
  recommendation:
    | 'Add more facilities'
    | 'Conduct maintenance'
    | 'Promote tourist site'
    | 'Manage tourist flow';
  metric_label: string;
  priority: 'high' | 'medium';
}

export interface ReportRecord {
  id: string;
  generated_by: string;
  generated_by_name?: string;
  title: string;
  city_filter: LguCity;
  date_range: string;
  report_type: ReportType;
  visualization_type: VisualizationType;
  report_data: {
    summary: {
      total_visits: number;
      active_spots: number;
      avg_rating: number;
      feedback_volume: number;
      survey_completion_rate: number;
      overcapacity_alerts: number;
      most_visited_spot: string;
      lowest_rated_spot: string;
      peak_day_date?: string;
      peak_day_visits?: number;
      total_capacity?: number;
      avg_utilization_pct?: number;
      total_searches?: number;
      pending_feedback?: number;
      resolved_feedback?: number;
    };
    spots: Array<{
      id: string;
      name: string;
      city: LguCity;
      category: SpotCategory;
      latitude: number;
      longitude: number;
      visits: number;
      today_visits?: number;
      avg_rating: number;
      feedback_count: number;
      search_count: number;
      survey_views: number;
      carrying_capacity: number;
      utilization_pct: number;
    }>;
    daily_series: Array<{
      date: string;
      visits: number;
    }>;
    category_breakdown: Array<{
      category: string;
      visits: number;
      spots: number;
    }>;
    rating_distribution?: Array<{
      rating: string;
      count: number;
    }>;
    feedback_status_breakdown?: Array<{
      status: string;
      count: number;
    }>;
    nationality_breakdown?: Array<{
      nationality: string;
      count: number;
    }>;
    age_groups?: Array<{
      group: string;
      count: number;
    }>;
    weekday_series?: Array<{
      day: string;
      avg_visits: number;
      total_visits: number;
    }>;
    survey_insights?: Array<{
      question: string;
      breakdown: Array<{
        answer: string;
        count: number;
      }>;
    }>;
    feedback_items: FeedbackRecord[];
  };
  generated_at: string;
}
