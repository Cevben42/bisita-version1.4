import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  Check,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Lock,
  LogOut,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, downloadCsv } from '../lib/api';
import { downloadFeedbackPdf, downloadReportPdf } from '../lib/pdfExport';
import type {
  EstablishmentMarker,
  FeedbackRecord,
  GisLayer,
  HeatmapPoint,
  LguCity,
  RecommendationItem,
  ReportRecord,
  ReportType,
  SpotCategory,
  TouristSpot,
  User,
  VisualizationType,
} from '../types/bisita';
import { LeafletMap } from './LeafletMap';
import { SurveyEditorPanel } from './SurveyEditorPanel';

export type WorkspaceTab =
  | 'overview'
  | 'spots'
  | 'gis'
  | 'survey'
  | 'heatmap'
  | 'analytics'
  | 'reports'
  | 'feedback'
  | 'recommendations';

interface LguWorkspaceProps {
  user: User;
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  onLogout: () => void;
  onExit: () => void;
  onDataMutated: () => void;
}

const SPOT_CATEGORIES: SpotCategory[] = [
  'Waterfalls & Nature',
  'Caves & Gorges',
  'Springs & Beaches',
  'Parks & Gardens',
  'Heritage & Religious',
  'Adventure & Viewpoint',
];

const LANDMARK_PLACEHOLDERS = [
  { label: 'Maria Cristina Falls', url: '/assets/aistudio/maria_cristina_falls_32a9d494.jpg' },
  { label: 'Tinago Falls', url: '/assets/aistudio/tinago_falls_9289ad68.jpg' },
  { label: 'CDO Whitewater Rafting', url: '/assets/aistudio/cdo_whitewater_rafting_e2bbd14e.jpeg' },
  { label: 'Gardens of Malasag', url: '/assets/aistudio/gardens_of_malasag_7fc9251b.jpg' },
  { label: 'Amaya View', url: '/assets/aistudio/amaya_view_bc3d993b.jpeg' },
  { label: 'Hoyohoy Stone Chapel', url: '/assets/aistudio/hoyohoy_stone_chapel_c3cc19a6.jpeg' },
  { label: 'Belvedere View Deck', url: '/assets/aistudio/belvedere_hoyohoy_viewdeck_ce66d758.jpeg' },
  { label: 'Asenso Global Gardens', url: '/assets/aistudio/asenso_global_gardens_1e688cf9.jpeg' },
];

const CITY_DEFAULT_COORDS: Record<LguCity, { lat: string; lng: string }> = {
  'Iligan City': { lat: '8.2280', lng: '124.2452' },
  'Cagayan De Oro City': { lat: '8.4542', lng: '124.6319' },
  'Tangub City': { lat: '8.0620', lng: '123.7485' },
};

const PIE_COLORS = ['#DF7736', '#FFB53E', '#886139', '#4C4335', '#FFA770', '#16a34a'];

const CATEGORY_PIN_LEGEND: Array<{ category: SpotCategory; color: string }> = [
  { category: 'Waterfalls & Nature', color: '#0284c7' },
  { category: 'Caves & Gorges', color: '#886139' },
  { category: 'Springs & Beaches', color: '#0d9488' },
  { category: 'Parks & Gardens', color: '#16a34a' },
  { category: 'Heritage & Religious', color: '#DF7736' },
  { category: 'Adventure & Viewpoint', color: '#4C4335' },
];

export function LguWorkspace({
  user,
  activeTab,
  onTabChange,
  onLogout,
  onExit,
  onDataMutated,
}: LguWorkspaceProps) {
  // Strictly lock to assigned LGU — no switching allowed until logout
  const lockedCity: LguCity =
    user.assigned_lgu === 'All' ? 'Iligan City' : (user.assigned_lgu as LguCity);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [loading, setLoading] = useState(true);

  const [spots, setSpots] = useState<TouristSpot[]>([]);
  const [establishments, setEstablishments] = useState<EstablishmentMarker[]>([]);
  const [layers, setLayers] = useState<GisLayer[]>([]);
  const [heatmapPoints, setHeatmapPoints] = useState<HeatmapPoint[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [analytics, setAnalytics] = useState<
    (ReportRecord['report_data'] & { recommendations: RecommendationItem[] }) | null
  >(null);

  // GIS Viewer toggles
  const [showTouristMarkers, setShowTouristMarkers] = useState(true);
  const [showEstablishments, setShowEstablishments] = useState(true);
  const [showGisHeatmap, setShowGisHeatmap] = useState(true);
  const [showRouteLayer, setShowRouteLayer] = useState(true);
  const [showCongestionLayer, setShowCongestionLayer] = useState(true);
  const [showClusterLayer, setShowClusterLayer] = useState(true);
  const [showLocalityBorder, setShowLocalityBorder] = useState(true);
  const [selectedGisSpot, setSelectedGisSpot] = useState<TouristSpot | null>(null);
  const [showGisSurveyEditor, setShowGisSurveyEditor] = useState(false);
  const [gisToast, setGisToast] = useState('');

  // Heatmap Module state
  const [heatRange, setHeatRange] = useState<'today' | 'weekly' | 'monthly'>('today');
  const [heatMode, setHeatMode] = useState<'density' | 'rating'>('density');
  const [heatRadius, setHeatRadius] = useState<number>(20);

  // Analytics & Feedback Filter state
  const [analyticsRange, setAnalyticsRange] = useState<'today' | 'weekly' | 'monthly'>('monthly');
  const [feedbackSpotFilter, setFeedbackSpotFilter] = useState<string>('All');
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<'all' | 'pending' | 'acknowledged' | 'resolved'>('all');

  // Tourist Spot CRUD Modal state
  const [spotStatusFilter, setSpotStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [spotModalOpen, setSpotModalOpen] = useState(false);
  const [editingSpot, setEditingSpot] = useState<TouristSpot | null>(null);
  const [spotForm, setSpotForm] = useState({
    name: '',
    description: '',
    address: '',
    latitude: CITY_DEFAULT_COORDS[lockedCity].lat,
    longitude: CITY_DEFAULT_COORDS[lockedCity].lng,
    category: 'Waterfalls & Nature' as SpotCategory,
    carrying_capacity: '250',
    image_url: '/assets/aistudio/maria_cristina_falls_32a9d494.jpg',
    facebook_url: 'https://www.facebook.com',
    status: 'active' as 'active' | 'inactive',
  });
  const [spotFormError, setSpotFormError] = useState('');
  const [savingSpot, setSavingSpot] = useState(false);

  // QR Modal state
  const [qrModalSpot, setQrModalSpot] = useState<TouristSpot | null>(null);
  const [qrInfo, setQrInfo] = useState<{ qr_data: string; access_link: string; generated_at: string } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Reports Builder state
  const [reportTitle, setReportTitle] = useState('');
  const [reportType, setReportType] = useState<ReportType>('tourist_summary');
  const [reportViz, setReportViz] = useState<VisualizationType>('dashboard');
  const [reportRange, setReportRange] = useState<'today' | 'weekly' | 'monthly'>('monthly');
  const [generatingReport, setGeneratingReport] = useState(false);
  const [activeReport, setActiveReport] = useState<ReportRecord | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [spotsRes, estRes, layersRes, heatRes, analyticsRes, fbRes, repRes] = await Promise.all([
        api.getSpots({ includeInactive: true, city: lockedCity }),
        api.getEstablishments(lockedCity),
        api.getLayers(lockedCity),
        api.getHeatmap(heatRange, lockedCity),
        api.getAnalytics(lockedCity, analyticsRange),
        api.getFeedback({ city: lockedCity }),
        api.getReports(lockedCity),
      ]);
      setSpots(spotsRes.spots.filter((s) => s.city === lockedCity));
      setEstablishments(estRes.establishments.filter((e) => e.city === lockedCity));
      setLayers(layersRes.layers.filter((l) => l.city === lockedCity));
      setHeatmapPoints(heatRes.points.filter((h) => h.city === lockedCity));
      setAnalytics(analyticsRes);
      setFeedbackList(fbRes.feedback);
      setReports(repRes.reports);
      setActiveReport((prev) => prev || repRes.reports[0] || null);
    } finally {
      setLoading(false);
    }
  }, [lockedCity, heatRange, analyticsRange]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    api.getHeatmap(heatRange, lockedCity).then((res) => {
      setHeatmapPoints(res.points.filter((h) => h.city === lockedCity));
    });
  }, [heatRange, lockedCity]);

  const gisVisibleLayerIds = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const l of layers) {
      if (l.layer_type === 'locality_border') map[l.id] = showLocalityBorder;
      else if (l.layer_type === 'route') map[l.id] = showRouteLayer;
      else if (l.layer_type === 'congestion_zone') map[l.id] = showCongestionLayer;
      else if (l.layer_type === 'tourism_cluster') map[l.id] = showClusterLayer;
      else map[l.id] = true;
    }
    return map;
  }, [layers, showLocalityBorder, showRouteLayer, showCongestionLayer, showClusterLayer]);

  const borderOnlyLayerIds = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const l of layers) {
      map[l.id] = l.layer_type === 'locality_border';
    }
    return map;
  }, [layers]);

  const filteredSpots = useMemo(() => {
    if (spotStatusFilter === 'all') return spots;
    return spots.filter((s) => s.status === spotStatusFilter);
  }, [spots, spotStatusFilter]);

  const mostSearchedSpots = useMemo(() => {
    return [...spots].sort((a, b) => b.search_count - a.search_count).slice(0, 6);
  }, [spots]);

  const filteredFeedback = useMemo(() => {
    return feedbackList.filter((fb) => {
      if (feedbackSpotFilter !== 'All' && fb.tourist_spot_id !== feedbackSpotFilter) return false;
      if (feedbackStatusFilter !== 'all' && fb.action_status !== feedbackStatusFilter) return false;
      return true;
    });
  }, [feedbackList, feedbackSpotFilter, feedbackStatusFilter]);

  const topAttentionRec = useMemo(() => {
    const recs = analytics?.recommendations || [];
    return recs.find((r) => r.priority === 'high') || recs[0] || null;
  }, [analytics]);

  function openCreateSpotModal() {
    setEditingSpot(null);
    const defs = CITY_DEFAULT_COORDS[lockedCity];
    setSpotForm({
      name: '',
      description: '',
      address: '',
      latitude: defs.lat,
      longitude: defs.lng,
      category: 'Waterfalls & Nature',
      carrying_capacity: '250',
      image_url: '/assets/aistudio/maria_cristina_falls_32a9d494.jpg',
      facebook_url: 'https://www.facebook.com',
      status: 'active',
    });
    setSpotFormError('');
    setSpotModalOpen(true);
  }

  function openEditSpotModal(spot: TouristSpot) {
    setEditingSpot(spot);
    setSpotForm({
      name: spot.name,
      description: spot.description,
      address: spot.address,
      latitude: String(spot.latitude),
      longitude: String(spot.longitude),
      category: spot.category,
      carrying_capacity: String(spot.carrying_capacity),
      image_url: spot.image_url || '/assets/aistudio/maria_cristina_falls_32a9d494.jpg',
      facebook_url: spot.facebook_url || 'https://www.facebook.com',
      status: spot.status,
    });
    setSpotFormError('');
    setSpotModalOpen(true);
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSpotForm((prev) => ({ ...prev, image_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveSpot(e: React.FormEvent) {
    e.preventDefault();
    setSpotFormError('');
    const lat = Number(spotForm.latitude);
    const lng = Number(spotForm.longitude);
    if (!spotForm.name.trim() || !spotForm.address.trim() || Number.isNaN(lat) || Number.isNaN(lng)) {
      setSpotFormError('Spot name, address, and valid numeric coordinates are required.');
      return;
    }

    setSavingSpot(true);
    try {
      const payload = {
        name: spotForm.name.trim(),
        description: spotForm.description.trim(),
        address: spotForm.address.trim(),
        city: lockedCity,
        latitude: lat,
        longitude: lng,
        category: spotForm.category,
        carrying_capacity: Math.max(20, Number(spotForm.carrying_capacity) || 250),
        image_url: spotForm.image_url.trim() || '/assets/aistudio/maria_cristina_falls_32a9d494.jpg',
        facebook_url: spotForm.facebook_url.trim(),
        status: spotForm.status,
      };
      if (editingSpot) {
        await api.updateSpot(editingSpot.id, payload);
      } else {
        await api.createSpot(payload);
      }
      setSpotModalOpen(false);
      await loadAll();
      onDataMutated();
    } catch (err) {
      setSpotFormError(err instanceof Error ? err.message : 'Unable to save spot.');
    } finally {
      setSavingSpot(false);
    }
  }

  async function handleDeleteSpot(spot: TouristSpot) {
    await api.deleteSpot(spot.id);
    await loadAll();
    onDataMutated();
  }

  async function handleToggleStatus(spot: TouristSpot) {
    await api.setSpotStatus(spot.id, spot.status === 'active' ? 'inactive' : 'active');
    await loadAll();
    onDataMutated();
  }

  async function handleOpenQrModal(spot: TouristSpot, regenerate = false) {
    setQrModalSpot(spot);
    setCopiedLink(false);
    const res = await api.generateQr(spot.id, regenerate);
    setQrInfo(res.qr);
    const fullUrl = `${window.location.origin}${res.qr.access_link}`;
    const dataUrl = await QRCode.toDataURL(fullUrl, {
      width: 260,
      margin: 2,
      color: { dark: '#4C4335', light: '#ffffff' },
    });
    setQrDataUrl(dataUrl);
    await loadAll();
  }

  async function handleSyncGisLayers() {
    setGisToast('');
    if (layers.length === 0) return;
    await Promise.all(layers.map((l) => api.refreshLayerData(l.id)));
    await loadAll();
    setGisToast(`GIS database synchronized for ${lockedCity} at ${new Date().toLocaleTimeString()}.`);
  }

  async function handleUpdateFeedbackStatus(id: string, status: 'pending' | 'acknowledged' | 'resolved') {
    await api.updateFeedbackAction(id, status);
    const res = await api.getFeedback({ city: lockedCity });
    setFeedbackList(res.feedback);
  }

  async function handleGenerateReport(e: React.FormEvent) {
    e.preventDefault();
    setGeneratingReport(true);
    try {
      const res = await api.createReport({
        title: reportTitle.trim(),
        city_filter: lockedCity,
        date_range: reportRange,
        report_type: reportType,
        visualization_type: reportViz,
      });
      setReports((prev) => [res.report, ...prev]);
      setActiveReport(res.report);
      setReportTitle('');
    } finally {
      setGeneratingReport(false);
    }
  }

  const navItems: Array<{ id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
    { id: 'spots', label: 'Tourist Spots', icon: MapPin },
    { id: 'gis', label: 'GIS Interactive Map', icon: MapIcon },
    { id: 'survey', label: 'Survey Editor', icon: ClipboardList },
    { id: 'heatmap', label: 'Heatmap', icon: Flame },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'reports', label: 'Reports', icon: FileText },
    { id: 'feedback', label: 'Feedback and Reviews', icon: MessageSquare },
    { id: 'recommendations', label: 'Recommendations', icon: Lightbulb },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label || 'Dashboard Overview';

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#4C4335] flex">
      {/* Collapsible Sidebar */}
      <aside
        className={`no-print shrink-0 bg-white border-r border-[#D8CFC4] flex flex-col justify-between ${
          sidebarCollapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div>
          {/* Top Brand + Collapse Button */}
          <div className="h-16 px-3.5 border-b border-[#E5DDD3] flex items-center justify-between gap-2">
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="font-display font-bold text-base text-[#4C4335] truncate">BisiTa SDSS</div>
                <div className="text-[11px] font-medium text-[#DF7736] truncate flex items-center gap-1">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>{lockedCity}</span>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-2 rounded-md text-[#886139] hover:text-[#4C4335] hover:bg-[#FAF8F5] mx-auto"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          {/* Module Links */}
          <nav className="p-2.5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => onTabChange(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                    isActive
                      ? 'bg-[#DF7736] text-white'
                      : 'text-[#4C4335] hover:bg-[#FAF8F5] hover:text-[#DF7736]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Personnel Badge, Logout (Switch LGU) & Exit */}
        <div className="p-3 border-t border-[#E5DDD3] space-y-2">
          {!sidebarCollapsed && (
            <div className="px-2 py-1.5 rounded-md bg-[#FAF8F5] border border-[#E5DDD3]">
              <div className="text-xs font-bold text-[#4C4335] truncate">{user.full_name}</div>
              <div className="text-[11px] text-[#886139] truncate">{lockedCity} LGU</div>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            title="Logout & Switch LGU"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#4C4335] bg-white border border-[#D8CFC4] hover:border-[#DF7736] rounded-lg"
          >
            <LogOut className="w-4 h-4 shrink-0 text-[#DF7736]" />
            {!sidebarCollapsed && <span>Logout / Switch LGU</span>}
          </button>
          <button
            type="button"
            onClick={onExit}
            title="Exit Staff Portal"
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#4C4335] hover:bg-[#383126] rounded-lg"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Exit</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (No LGU Switcher!) */}
        <header className="no-print h-16 bg-white border-b border-[#E5DDD3] px-6 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#886139]">
              {lockedCity} · Locked Jurisdiction
            </div>
            <h1 className="font-display text-lg font-bold text-[#4C4335] truncate">{activeNavLabel}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#4C4335] bg-[#FAF8F5] border border-[#D8CFC4] hover:border-[#DF7736] rounded-lg"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#DF7736]" />
              <span>Refresh</span>
            </button>
            {activeTab === 'spots' && (
              <button
                type="button"
                onClick={openCreateSpotModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#DF7736] hover:bg-[#c86426] rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Tourist Spot</span>
              </button>
            )}
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#4C4335] hover:bg-[#383126] rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 space-y-6 overflow-x-hidden">
          {loading && !analytics && (
            <div className="bg-white border border-[#D8CFC4] rounded-lg p-6 text-sm text-[#886139]">
              Loading {lockedCity} spatial data...
            </div>
          )}

          {/* ==================== B. DASHBOARD OVERVIEW ==================== */}
          {activeTab === 'overview' && analytics && (
            <div className="space-y-6">
              {/* 5 Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-white border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs font-medium text-[#886139]">Total Visitors</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#4C4335] mt-1">
                    {analytics.summary.total_visits.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[#886139] mt-1">30-day logged count</div>
                </div>

                <div className="bg-white border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs font-medium text-[#886139]">Most Visited Spot</div>
                  <div className="text-sm font-bold text-[#4C4335] mt-1.5 line-clamp-2">
                    {analytics.summary.most_visited_spot}
                  </div>
                  <div className="text-[11px] font-mono text-[#DF7736] mt-1">
                    {analytics.spots[0]?.visits.toLocaleString() || 0} visits
                  </div>
                </div>

                <div className="bg-white border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs font-medium text-[#886139]">Lowest Rated Spot</div>
                  <div className="text-sm font-bold text-[#4C4335] mt-1.5 line-clamp-2">
                    {analytics.summary.lowest_rated_spot}
                  </div>
                  <div className="text-[11px] font-mono text-red-700 mt-1">Requires quality check</div>
                </div>

                <div className="bg-white border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs font-medium text-[#886139]">Active Surveys</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#4C4335] mt-1">
                    {analytics.summary.feedback_volume}
                  </div>
                  <div className="text-[11px] text-[#886139] mt-1">
                    {analytics.summary.survey_completion_rate}% completion rate
                  </div>
                </div>

                <div className="bg-[#FFF5EC] border border-[#FFA770] rounded-lg p-4">
                  <div className="text-xs font-semibold text-[#DF7736]">Needs Attention</div>
                  {topAttentionRec ? (
                    <>
                      <div className="text-sm font-bold text-[#4C4335] mt-1.5 line-clamp-1">
                        {topAttentionRec.spot_name}
                      </div>
                      <div className="text-[11px] text-[#886139] mt-1">
                        {topAttentionRec.condition}: {topAttentionRec.recommendation}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-[#4C4335] mt-2">All sites stable</div>
                  )}
                </div>
              </div>

              {/* Trend Chart & Spot Load Table */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#D8CFC4] rounded-lg p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-sm font-bold text-[#4C4335]">Visitor Arrival Trend — {lockedCity}</h2>
                      <p className="text-xs text-[#886139]">Daily counts across active spots</p>
                    </div>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analytics.daily_series}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD3" />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 11, fill: '#886139' }}
                          tickFormatter={(v) => String(v).slice(5)}
                        />
                        <YAxis tick={{ fontSize: 11, fill: '#886139' }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="visits"
                          name="Visitors"
                          stroke="#DF7736"
                          fill="#FFA770"
                          fillOpacity={0.28}
                          strokeWidth={2}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-[#D8CFC4] rounded-lg p-5">
                  <h2 className="text-sm font-bold text-[#4C4335] mb-1">Top Tourist Spots ({lockedCity})</h2>
                  <p className="text-xs text-[#886139] mb-3">Visits vs. daily carrying capacity</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#E5DDD3] text-[#886139]">
                          <th className="text-left py-2">Spot</th>
                          <th className="text-right py-2">Visits</th>
                          <th className="text-right py-2">Rating</th>
                          <th className="text-right py-2">Load</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0EAE1]">
                        {analytics.spots.slice(0, 7).map((s) => (
                          <tr key={s.id} className="h-9">
                            <td className="py-1.5 pr-2 font-medium text-[#4C4335] truncate max-w-[170px]">{s.name}</td>
                            <td className="py-1.5 text-right font-mono tabular-nums">{s.visits.toLocaleString()}</td>
                            <td className="py-1.5 text-right font-mono tabular-nums">
                              {s.avg_rating > 0 ? s.avg_rating.toFixed(1) : '—'}
                            </td>
                            <td
                              className={`py-1.5 text-right font-mono tabular-nums font-semibold ${
                                s.utilization_pct >= 85
                                  ? 'text-red-700'
                                  : s.utilization_pct >= 60
                                    ? 'text-[#DF7736]'
                                    : 'text-emerald-700'
                              }`}
                            >
                              {s.utilization_pct}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== C. TOURIST SPOT MANAGEMENT ==================== */}
          {activeTab === 'spots' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-white rounded-lg border border-[#D8CFC4]">
                  {(['all', 'active', 'inactive'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSpotStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize ${
                        spotStatusFilter === st ? 'bg-[#4C4335] text-white' : 'text-[#886139] hover:text-[#4C4335]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono text-[#886139]">
                    {filteredSpots.length} spots in {lockedCity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        `${lockedCity.toLowerCase().replace(/\s+/g, '_')}_spots.csv`,
                        filteredSpots.map((s) => ({
                          id: s.id,
                          name: s.name,
                          category: s.category,
                          address: s.address,
                          latitude: s.latitude,
                          longitude: s.longitude,
                          carrying_capacity: s.carrying_capacity,
                          today_visits: s.today_visits,
                          total_visits: s.total_visits,
                          avg_rating: s.avg_rating,
                          facebook_url: s.facebook_url,
                          status: s.status,
                        }))
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#D8CFC4] bg-white hover:border-[#DF7736] rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5 text-[#DF7736]" />
                    <span>Export Spots CSV</span>
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#D8CFC4] rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#FAF8F5] border-b border-[#E5DDD3] text-[#886139]">
                      <tr>
                        <th className="text-left font-semibold px-4 py-3">Spot</th>
                        <th className="text-left font-semibold px-4 py-3">Category</th>
                        <th className="text-left font-semibold px-4 py-3">Status</th>
                        <th className="text-left font-semibold px-4 py-3">Coordinates</th>
                        <th className="text-right font-semibold px-4 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EAE1]">
                      {filteredSpots.map((spot) => (
                        <tr key={spot.id} className="hover:bg-[#FAF8F5]">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={spot.image_url || '/assets/aistudio/maria_cristina_falls_32a9d494.jpg'}
                                alt={spot.name}
                                className="w-10 h-10 rounded-md object-cover border border-[#E5DDD3] shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-[#4C4335] flex items-center gap-1.5">
                                  <span>{spot.name}</span>
                                  {spot.facebook_url && (
                                    <a
                                      href={spot.facebook_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="Open Facebook page"
                                      className="text-[#1877F2] hover:underline inline-flex items-center"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                                <div className="text-[#886139] truncate max-w-xs">{spot.address}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#4C4335] whitespace-nowrap">{spot.category}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(spot)}
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                spot.status === 'active' ? 'text-emerald-700' : 'text-[#886139]'
                              }`}
                            >
                              {spot.status === 'active' ? (
                                <Eye className="w-3.5 h-3.5" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5" />
                              )}
                              <span>{spot.status === 'active' ? 'Visible' : 'Hidden'}</span>
                            </button>
                          </td>
                          <td className="px-4 py-3 font-mono text-[#6B5E50] whitespace-nowrap">
                            {spot.latitude.toFixed(4)}, {spot.longitude.toFixed(4)}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenQrModal(spot)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#FFF5EC] text-[#DF7736] border border-[#FFA770] rounded-md hover:bg-[#FFEAD8]"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>QR</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditSpotModal(spot)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#4C4335] border border-[#D8CFC4] hover:bg-[#FAF8F5] rounded-md"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSpot(spot)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==================== D. GIS VIEWER ==================== */}
          {activeTab === 'gis' && (
            <div className="space-y-4">
              {gisToast && (
                <div className="flex items-center justify-between px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                  <span>{gisToast}</span>
                  <button type="button" onClick={() => setGisToast('')} className="underline">
                    Dismiss
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-9 space-y-3">
                  <LeafletMap
                    spots={spots.filter((s) => s.status === 'active')}
                    establishments={establishments}
                    showSpots={showTouristMarkers}
                    showEstablishments={showEstablishments}
                    selectedSpotId={selectedGisSpot?.id}
                    onSelectSpot={(s) => setSelectedGisSpot(s)}
                    cityCenter={lockedCity}
                    heatmapPoints={heatmapPoints}
                    showHeatmap={showGisHeatmap}
                    heatmapRadius={20}
                    layers={layers}
                    visibleLayerIds={gisVisibleLayerIds}
                    heightClass="h-[540px]"
                  />

                  {/* Category Marker Legend */}
                  <div className="bg-white border border-[#D8CFC4] rounded-lg px-4 py-3 flex flex-wrap items-center gap-4 text-xs">
                    <span className="font-semibold text-[#4C4335]">Spot Type Markers:</span>
                    {CATEGORY_PIN_LEGEND.map((item) => (
                      <span key={item.category} className="inline-flex items-center gap-1.5 text-[#6B5E50]">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.category}
                      </span>
                    ))}
                  </div>
                </div>

                {/* GIS Layer Toggles Panel */}
                <div className="lg:col-span-3 space-y-4">
                  <div className="bg-white border border-[#D8CFC4] rounded-lg p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-[#DF7736]" />
                        <h2 className="text-sm font-bold text-[#4C4335]">Layer Toggles</h2>
                      </div>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showTouristMarkers}
                          onChange={(e) => setShowTouristMarkers(e.target.checked)}
                          className="accent-[#DF7736]"
                        />
                        <span className="font-medium text-[#4C4335]">Tourist markers</span>
                      </label>

                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showEstablishments}
                          onChange={(e) => setShowEstablishments(e.target.checked)}
                          className="accent-[#DF7736]"
                        />
                        <span className="font-medium text-[#4C4335]">Establishment markers</span>
                      </label>

                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showGisHeatmap}
                          onChange={(e) => setShowGisHeatmap(e.target.checked)}
                          className="accent-[#DF7736]"
                        />
                        <span className="font-medium text-[#4C4335]">Heatmap toggle</span>
                      </label>

                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showRouteLayer}
                          onChange={(e) => setShowRouteLayer(e.target.checked)}
                          className="accent-[#DF7736]"
                        />
                        <span className="font-medium text-[#4C4335]">Route analysis</span>
                      </label>

                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showCongestionLayer}
                          onChange={(e) => setShowCongestionLayer(e.target.checked)}
                          className="accent-[#DF7736]"
                        />
                        <span className="font-medium text-[#4C4335]">Congestion areas</span>
                      </label>

                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showClusterLayer}
                          onChange={(e) => setShowClusterLayer(e.target.checked)}
                          className="accent-[#DF7736]"
                        />
                        <span className="font-medium text-[#4C4335]">Tourism clusters</span>
                      </label>

                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showLocalityBorder}
                          onChange={(e) => setShowLocalityBorder(e.target.checked)}
                          className="accent-[#DF7736]"
                        />
                        <span className="font-medium text-[#4C4335]">Locality border</span>
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={handleSyncGisLayers}
                      className="w-full py-2 px-3 bg-[#4C4335] hover:bg-[#383126] text-white text-xs font-semibold rounded-lg"
                    >
                      Sync GIS Layer Data
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowGisSurveyEditor((prev) => !prev)}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-[#DF7736] hover:bg-[#c86426] text-white text-xs font-semibold rounded-lg"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>{showGisSurveyEditor ? 'Hide Survey Editor' : 'Edit GIS Survey'}</span>
                    </button>
                  </div>

                  {selectedGisSpot && (
                    <div className="bg-white border border-[#D8CFC4] rounded-lg p-4 space-y-2">
                      <div className="text-[11px] font-semibold text-[#DF7736]">{selectedGisSpot.category}</div>
                      <h3 className="text-sm font-bold text-[#4C4335]">{selectedGisSpot.name}</h3>
                      <p className="text-xs text-[#6B5E50]">{selectedGisSpot.address}</p>
                      <div className="text-xs font-mono pt-2 border-t border-[#EAE3D9] space-y-1">
                        <div>
                          Visits today: {selectedGisSpot.today_visits} / {selectedGisSpot.carrying_capacity}
                        </div>
                        <div>Rating: {selectedGisSpot.avg_rating.toFixed(2)} / 5</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {showGisSurveyEditor && (
                <SurveyEditorPanel city={lockedCity} onSaved={() => loadAll()} />
              )}
            </div>
          )}

          {/* ==================== D2. DEDICATED SURVEY EDITOR ==================== */}
          {activeTab === 'survey' && (
            <div className="max-w-4xl">
              <SurveyEditorPanel city={lockedCity} onSaved={() => loadAll()} />
            </div>
          )}

          {/* ==================== E. HEATMAP MODULE ==================== */}
          {activeTab === 'heatmap' && (
            <div className="space-y-4">
              {/* Controls Toolbar */}
              <div className="bg-white border border-[#D8CFC4] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 p-1 bg-[#FAF8F5] border border-[#D8CFC4] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setHeatMode('density')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                        heatMode === 'density' ? 'bg-[#DF7736] text-white' : 'text-[#4C4335]'
                      }`}
                    >
                      Tourist Density
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeatMode('rating')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                        heatMode === 'rating' ? 'bg-[#DF7736] text-white' : 'text-[#4C4335]'
                      }`}
                    >
                      Rating Density
                    </button>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-[#FAF8F5] border border-[#D8CFC4] rounded-lg">
                    {(['today', 'weekly', 'monthly'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setHeatRange(r)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize ${
                          heatRange === r ? 'bg-[#4C4335] text-white' : 'text-[#4C4335]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs text-[#4C4335]">
                  <span className="font-medium">Small Heat Radius:</span>
                  <input
                    type="range"
                    min={12}
                    max={30}
                    value={heatRadius}
                    onChange={(e) => setHeatRadius(Number(e.target.value))}
                    className="w-28 accent-[#DF7736]"
                  />
                  <span className="font-mono font-semibold">{heatRadius}px</span>
                </div>
              </div>

              <LeafletMap
                spots={spots.filter((s) => s.status === 'active')}
                cityCenter={lockedCity}
                heatmapPoints={heatmapPoints}
                showHeatmap={true}
                heatmapMode={heatMode}
                heatmapRadius={heatRadius}
                layers={layers}
                visibleLayerIds={borderOnlyLayerIds}
                heightClass="h-[480px]"
              />

              {/* Green-to-Red Density Legend */}
              <div className="bg-white border border-[#D8CFC4] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-[#4C4335]">
                    {heatMode === 'density' ? 'Tourist Density Scale:' : 'Rating Intensity Scale:'}
                  </span>
                  <span className="text-emerald-700 font-medium">Low (Green)</span>
                  <div
                    className="w-44 h-3 rounded-sm border border-[#D8CFC4]"
                    style={{
                      background: 'linear-gradient(90deg, #16a34a 0%, #eab308 38%, #f97316 72%, #dc2626 100%)',
                    }}
                  />
                  <span className="text-red-700 font-medium">High (Red)</span>
                </div>
                <span className="font-mono text-[#886139]">
                  Filter: {heatRange.toUpperCase()} · {heatmapPoints.length} active nodes
                </span>
              </div>
            </div>
          )}

          {/* ==================== F. ANALYTICS DASHBOARD ==================== */}
          {activeTab === 'analytics' && analytics && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#886139]">
                  Showing <strong className="text-[#4C4335] uppercase">{analyticsRange}</strong> statistics, visitor
                  demographics, and spatial load for <strong className="text-[#4C4335]">{lockedCity}</strong>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-white border border-[#D8CFC4] rounded-lg">
                    {(['today', 'weekly', 'monthly'] as const).map((rng) => (
                      <button
                        key={rng}
                        type="button"
                        onClick={() => setAnalyticsRange(rng)}
                        className={`px-3 py-1 text-xs font-semibold rounded-md capitalize ${
                          analyticsRange === rng ? 'bg-[#4C4335] text-white' : 'text-[#886139] hover:text-[#4C4335]'
                        }`}
                      >
                        {rng}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        `${lockedCity.toLowerCase().replace(/\s+/g, '_')}_analytics_${analyticsRange}.csv`,
                        analytics.spots
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-[#D8CFC4] hover:border-[#DF7736] rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5 text-[#DF7736]" />
                    <span>Export Analytics CSV</span>
                  </button>
                </div>
              </div>

              {/* Primary Metric Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs text-[#886139]">Total Visit Count</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#4C4335] mt-1">
                    {analytics.summary.total_visits.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[#886139] mt-1">
                    Across {analytics.summary.active_spots} active spots
                  </div>
                </div>
                <div className="bg-white border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs text-[#886139]">Mean Rating</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#DF7736] mt-1">
                    {analytics.summary.avg_rating.toFixed(2)} / 5.0
                  </div>
                  <div className="text-[11px] text-[#886139] mt-1">
                    {analytics.summary.feedback_volume} submitted reviews
                  </div>
                </div>
                <div className="bg-white border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs text-[#886139]">Most Searched Spot</div>
                  <div className="text-sm font-bold text-[#4C4335] mt-1.5 truncate">
                    {mostSearchedSpots[0]?.name || '—'}
                  </div>
                  <div className="text-[11px] font-mono text-[#886139] mt-1">
                    {(analytics.summary.total_searches ?? 0).toLocaleString()} total city searches
                  </div>
                </div>
                <div className="bg-white border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs text-[#886139]">Survey Completion Rate</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    {analytics.summary.survey_completion_rate}%
                  </div>
                  <div className="text-[11px] text-[#886139] mt-1">
                    {analytics.summary.pending_feedback ?? 0} pending review actions
                  </div>
                </div>
              </div>

              {/* Extended Capacity & Operations Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#FAF8F5] border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs text-[#886139]">Peak Day Attendance</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#4C4335] mt-1">
                    {(analytics.summary.peak_day_visits ?? 0).toLocaleString()}
                  </div>
                  <div className="text-[11px] font-mono text-[#886139] mt-1">
                    {analytics.summary.peak_day_date || '—'}
                  </div>
                </div>
                <div className="bg-[#FAF8F5] border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs text-[#886139]">City Carrying Capacity Load</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#DF7736] mt-1">
                    {analytics.summary.avg_utilization_pct ?? 0}%
                  </div>
                  <div className="text-[11px] text-[#886139] mt-1">
                    {(analytics.summary.total_capacity ?? 0).toLocaleString()} daily cap
                  </div>
                </div>
                <div className="bg-[#FAF8F5] border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs text-[#886139]">Congestion Alerts (&ge;85%)</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-red-700 mt-1">
                    {analytics.summary.overcapacity_alerts}
                  </div>
                  <div className="text-[11px] text-[#886139] mt-1">Active threshold breaches</div>
                </div>
                <div className="bg-[#FAF8F5] border border-[#D8CFC4] rounded-lg p-4">
                  <div className="text-xs text-[#886139]">Feedback Resolution</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#4C4335] mt-1">
                    {analytics.summary.resolved_feedback ?? 0} / {analytics.summary.feedback_volume}
                  </div>
                  <div className="text-[11px] text-[#886139] mt-1">Issues closed by LGU</div>
                </div>
              </div>

              {/* Bar Chart + Pie Chart */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#D8CFC4] rounded-lg p-5">
                  <h2 className="text-sm font-bold text-[#4C4335] mb-1">Visit Count by Tourist Spot (Bar Chart)</h2>
                  <p className="text-xs text-[#886139] mb-4">Cumulative visits in {lockedCity}</p>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.spots} margin={{ bottom: 24 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD3" />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 10, fill: '#4C4335' }}
                          tickFormatter={(v) => (String(v).length > 12 ? `${String(v).slice(0, 12)}…` : v)}
                        />
                        <YAxis tick={{ fontSize: 11, fill: '#886139' }} />
                        <Tooltip />
                        <Bar dataKey="visits" name="Visits" fill="#DF7736" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-[#D8CFC4] rounded-lg p-5">
                  <h2 className="text-sm font-bold text-[#4C4335] mb-1">Visits by Category (Pie Chart)</h2>
                  <p className="text-xs text-[#886139] mb-4">Share across spot classifications</p>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={analytics.category_breakdown}
                          dataKey="visits"
                          nameKey="category"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          isAnimationActive={false}
                        >
                          {analytics.category_breakdown.map((entry, idx) => (
                            <Cell key={entry.category} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] mt-2">
                    {analytics.category_breakdown.map((c, idx) => (
                      <div key={c.category} className="flex items-center gap-1.5 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        <span className="truncate text-[#4C4335]">{c.category}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Trend Chart + Most Searched Locations */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#D8CFC4] rounded-lg p-5">
                  <h2 className="text-sm font-bold text-[#4C4335] mb-1">Attendance Curve (Trend Chart)</h2>
                  <p className="text-xs text-[#886139] mb-2">Daily total check-ins across {lockedCity}</p>
                  <div className="h-60 mt-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={analytics.daily_series}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD3" />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 10, fill: '#886139' }}
                          tickFormatter={(v) => String(v).slice(5)}
                        />
                        <YAxis tick={{ fontSize: 11, fill: '#886139' }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="visits"
                          name="Visits"
                          stroke="#886139"
                          fill="#FFB53E"
                          fillOpacity={0.25}
                          strokeWidth={2}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-[#D8CFC4] rounded-lg p-5">
                  <h2 className="text-sm font-bold text-[#4C4335] mb-3">Most Searched Locations</h2>
                  <div className="divide-y divide-[#F0EAE1]">
                    {mostSearchedSpots.map((s, i) => (
                      <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-[#FAF8F5] border border-[#D8CFC4] font-mono text-[11px] flex items-center justify-center shrink-0">
                            {i + 1}
                          </span>
                          <span className="font-medium text-[#4C4335] truncate">{s.name}</span>
                        </div>
                        <span className="font-mono font-semibold text-[#DF7736] shrink-0">
                          {s.search_count} searches
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Weekday Pattern + Carrying Capacity Load */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 bg-white border border-[#D8CFC4] rounded-lg p-5">
                  <h2 className="text-sm font-bold text-[#4C4335] mb-1">Weekday Attendance Pattern</h2>
                  <p className="text-xs text-[#886139] mb-3">Average daily visitors by day of week</p>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.weekday_series || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD3" />
                        <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#4C4335' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#886139' }} />
                        <Tooltip />
                        <Bar
                          dataKey="avg_visits"
                          name="Avg Visits"
                          fill="#FFB53E"
                          radius={[4, 4, 0, 0]}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-6 bg-white border border-[#D8CFC4] rounded-lg p-5">
                  <h2 className="text-sm font-bold text-[#4C4335] mb-1">Carrying Capacity Utilization</h2>
                  <p className="text-xs text-[#886139] mb-3">Today&apos;s visitor load vs. daily limit per destination</p>
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {analytics.spots.map((sp) => {
                      const pct = Math.min(100, sp.utilization_pct);
                      const barColor =
                        sp.utilization_pct >= 85
                          ? 'bg-red-600'
                          : sp.utilization_pct >= 60
                            ? 'bg-[#DF7736]'
                            : 'bg-emerald-600';
                      return (
                        <div key={sp.id} className="space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[#4C4335] truncate">{sp.name}</span>
                            <span className="font-mono text-[11px] text-[#886139] shrink-0">
                              {sp.today_visits ?? 0}/{sp.carrying_capacity} ({sp.utilization_pct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 bg-[#F0EAE1] rounded-full overflow-hidden">
                            <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Rating Distribution + Visitor Demographics */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-white border border-[#D8CFC4] rounded-lg p-5">
                  <h2 className="text-sm font-bold text-[#4C4335] mb-1">Feedback Star Rating Distribution</h2>
                  <p className="text-xs text-[#886139] mb-3">Breakdown across submitted QR surveys</p>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.rating_distribution || []} layout="vertical" margin={{ left: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD3" />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#886139' }} />
                        <YAxis type="category" dataKey="rating" width={36} tick={{ fontSize: 11, fill: '#4C4335' }} />
                        <Tooltip />
                        <Bar dataKey="count" name="Reviews" fill="#886139" radius={[0, 4, 4, 0]} isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-3 mt-3 border-t border-[#E5DDD3] text-center">
                    {(analytics.feedback_status_breakdown || []).map((st) => (
                      <div key={st.status} className="bg-[#FAF8F5] border border-[#E5DDD3] rounded-md py-1.5 px-2">
                        <div className="text-[10px] uppercase text-[#886139] font-semibold">{st.status}</div>
                        <div className="text-sm font-bold font-mono text-[#4C4335]">{st.count}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-7 bg-white border border-[#D8CFC4] rounded-lg p-5 space-y-5">
                  <div>
                    <h2 className="text-sm font-bold text-[#4C4335] mb-1">Visitor Demographics &amp; Survey Insights</h2>
                    <p className="text-xs text-[#886139]">Nationality, age groups, and custom survey responses</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-[#FAF8F5] border border-[#E5DDD3] rounded-lg p-3">
                      <div className="text-xs font-bold text-[#4C4335] mb-2">Top Visitor Nationalities</div>
                      <div className="space-y-1.5 text-xs">
                        {(analytics.nationality_breakdown || []).map((n) => (
                          <div key={n.nationality} className="flex justify-between">
                            <span className="text-[#4C4335]">{n.nationality}</span>
                            <span className="font-mono font-semibold text-[#DF7736]">{n.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-[#FAF8F5] border border-[#E5DDD3] rounded-lg p-3">
                      <div className="text-xs font-bold text-[#4C4335] mb-2">Age Distribution</div>
                      <div className="space-y-1.5 text-xs">
                        {(analytics.age_groups || []).map((a) => (
                          <div key={a.group} className="flex justify-between">
                            <span className="text-[#4C4335]">{a.group}</span>
                            <span className="font-mono font-semibold text-[#4C4335]">{a.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {(analytics.survey_insights || []).length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E5DDD3]">
                      {(analytics.survey_insights || []).slice(0, 2).map((q) => (
                        <div key={q.question} className="border border-[#E5DDD3] rounded-lg p-3">
                          <div className="text-xs font-bold text-[#4C4335] mb-2">{q.question}</div>
                          <div className="space-y-1 text-xs">
                            {q.breakdown.slice(0, 4).map((b) => (
                              <div key={b.answer} className="flex justify-between gap-2">
                                <span className="text-[#6B5E50] truncate">{b.answer}</span>
                                <span className="font-mono font-semibold text-[#DF7736] shrink-0">{b.count}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Complete Spot Performance Matrix */}
              <div className="bg-white border border-[#D8CFC4] rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#E5DDD3] bg-[#FAF8F5]">
                  <h2 className="text-sm font-bold text-[#4C4335]">
                    Spot Performance &amp; Engagement Matrix ({lockedCity})
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="border-b border-[#E5DDD3] text-[#886139]">
                      <tr>
                        <th className="text-left px-4 py-2.5">Tourist Spot</th>
                        <th className="text-left px-4 py-2.5">Category</th>
                        <th className="text-right px-4 py-2.5">Visits</th>
                        <th className="text-right px-4 py-2.5">Searches</th>
                        <th className="text-right px-4 py-2.5">Survey Views</th>
                        <th className="text-right px-4 py-2.5">Reviews</th>
                        <th className="text-right px-4 py-2.5">Mean Rating</th>
                        <th className="text-right px-4 py-2.5">Load %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EAE1]">
                      {analytics.spots.map((sp) => (
                        <tr key={sp.id} className="hover:bg-[#FAF8F5]">
                          <td className="px-4 py-2.5 font-semibold text-[#4C4335]">{sp.name}</td>
                          <td className="px-4 py-2.5 text-[#6B5E50]">{sp.category}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{sp.visits.toLocaleString()}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{sp.search_count}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{sp.survey_views}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{sp.feedback_count}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {sp.avg_rating > 0 ? sp.avg_rating.toFixed(2) : '—'}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                              sp.utilization_pct >= 85
                                ? 'text-red-700'
                                : sp.utilization_pct >= 60
                                  ? 'text-[#DF7736]'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {sp.utilization_pct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==================== G. REPORTS MODULE ==================== */}
          {activeTab === 'reports' && (
            <div className="space-y-6">
              {/* Report Builder Form */}
              <form
                onSubmit={handleGenerateReport}
                className="no-print bg-white border border-[#D8CFC4] rounded-lg p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
              >
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1.5">Report Title</label>
                  <input
                    type="text"
                    value={reportTitle}
                    onChange={(e) => setReportTitle(e.target.value)}
                    placeholder={`${lockedCity} Monthly SDSS Report`}
                    className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg focus:outline-none focus:border-[#DF7736]"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1.5">Report Type</label>
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value as ReportType)}
                    className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg bg-white"
                  >
                    <option value="tourist_summary">Tourist Summary</option>
                    <option value="feedback_summary">Feedback Summary</option>
                    <option value="spatial_activity">Spatial Activity Report</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1.5">Visualization</label>
                  <select
                    value={reportViz}
                    onChange={(e) => setReportViz(e.target.value as VisualizationType)}
                    className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg bg-white"
                  >
                    <option value="dashboard">Dashboard</option>
                    <option value="heatmap">Heatmap</option>
                    <option value="chart">Charts</option>
                  </select>
                </div>

                <div className="md:col-span-1">
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1.5">Range</label>
                  <select
                    value={reportRange}
                    onChange={(e) => setReportRange(e.target.value as 'today' | 'weekly' | 'monthly')}
                    className="w-full px-2 py-2 text-xs border border-[#D8CFC4] rounded-lg bg-white"
                  >
                    <option value="today">Today</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={generatingReport}
                    className="w-full py-2 px-4 bg-[#DF7736] hover:bg-[#c86426] text-white text-xs font-semibold rounded-lg"
                  >
                    {generatingReport ? 'Building...' : 'Generate Report'}
                  </button>
                </div>
              </form>

              {/* Bordered Locality Printable Report Output */}
              {activeReport && (
                <div className="bg-white border-2 border-[#4C4335] rounded-xl p-6 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E5DDD3]">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#DF7736]">
                        Official Locality Report · {activeReport.city_filter}
                      </div>
                      <h2 className="font-display text-xl font-bold text-[#4C4335] mt-0.5">{activeReport.title}</h2>
                      <div className="text-xs text-[#886139] mt-1">
                        Type: {activeReport.report_type.replace('_', ' ')} · Visualization:{' '}
                        {activeReport.visualization_type} · Generated{' '}
                        {new Date(activeReport.generated_at).toLocaleString()}
                      </div>
                    </div>

                    <div className="no-print flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadCsv(
                            `${lockedCity.toLowerCase().replace(/\s+/g, '_')}_report.csv`,
                            activeReport.report_data.spots
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#D8CFC4] rounded-lg hover:bg-[#FAF8F5]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadReportPdf(activeReport)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#DF7736] text-white rounded-lg hover:bg-[#c86426]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#4C4335] text-white rounded-lg hover:bg-[#383126]"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print</span>
                      </button>
                    </div>
                  </div>

                  {/* Report Summary Numbers */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E5DDD3]">
                      <div className="text-[11px] text-[#886139]">Total Visits</div>
                      <div className="text-lg font-bold font-mono text-[#4C4335]">
                        {activeReport.report_data.summary.total_visits.toLocaleString()}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E5DDD3]">
                      <div className="text-[11px] text-[#886139]">Mean Rating</div>
                      <div className="text-lg font-bold font-mono text-[#DF7736]">
                        {activeReport.report_data.summary.avg_rating.toFixed(2)} / 5
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E5DDD3]">
                      <div className="text-[11px] text-[#886139]">Feedback Volume</div>
                      <div className="text-lg font-bold font-mono text-[#4C4335]">
                        {activeReport.report_data.summary.feedback_volume}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E5DDD3]">
                      <div className="text-[11px] text-[#886139]">Completion Rate</div>
                      <div className="text-lg font-bold font-mono text-emerald-700">
                        {activeReport.report_data.summary.survey_completion_rate}%
                      </div>
                    </div>
                  </div>

                  {/* Selectable Visualization */}
                  {activeReport.visualization_type === 'heatmap' && (
                    <div className="border-2 border-[#4C4335] rounded-lg p-2 bg-[#FAF8F5]">
                      <div className="text-xs font-semibold text-[#4C4335] mb-2 px-1">
                        Spatial Heatmap with Locality Boundary — {lockedCity}
                      </div>
                      <LeafletMap
                        spots={spots.filter((s) => s.status === 'active')}
                        cityCenter={lockedCity}
                        heatmapPoints={heatmapPoints}
                        showHeatmap={true}
                        heatmapRadius={20}
                        layers={layers}
                        visibleLayerIds={borderOnlyLayerIds}
                        heightClass="h-[360px]"
                      />
                    </div>
                  )}

                  {activeReport.visualization_type === 'chart' && (
                    <div className="h-64 border border-[#E5DDD3] rounded-lg p-3">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={activeReport.report_data.spots}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD3" />
                          <XAxis
                            dataKey="name"
                            tick={{ fontSize: 10, fill: '#4C4335' }}
                            tickFormatter={(v) => String(v).slice(0, 10)}
                          />
                          <YAxis tick={{ fontSize: 11, fill: '#886139' }} />
                          <Tooltip />
                          <Bar dataKey="visits" fill="#DF7736" isAnimationActive={false} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {activeReport.visualization_type === 'dashboard' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="border-2 border-[#4C4335] rounded-lg p-2">
                        <div className="text-xs font-semibold text-[#4C4335] mb-1.5 px-1">
                          Locality Spatial Boundary ({lockedCity})
                        </div>
                        <LeafletMap
                          spots={spots.filter((s) => s.status === 'active')}
                          cityCenter={lockedCity}
                          layers={layers}
                          visibleLayerIds={borderOnlyLayerIds}
                          heightClass="h-[260px]"
                        />
                      </div>
                      <div className="border border-[#E5DDD3] rounded-lg p-3">
                        <div className="text-xs font-semibold text-[#4C4335] mb-2">Daily Attendance Curve</div>
                        <div className="h-[230px]">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={activeReport.report_data.daily_series}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD3" />
                              <XAxis
                                dataKey="date"
                                tick={{ fontSize: 10, fill: '#886139' }}
                                tickFormatter={(v) => String(v).slice(5)}
                              />
                              <YAxis tick={{ fontSize: 10, fill: '#886139' }} />
                              <Tooltip />
                              <Area
                                type="monotone"
                                dataKey="visits"
                                stroke="#DF7736"
                                fill="#FFA770"
                                fillOpacity={0.28}
                                isAnimationActive={false}
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Spot Figures Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-t border-[#E5DDD3]">
                      <thead className="bg-[#FAF8F5] text-[#886139]">
                        <tr>
                          <th className="text-left px-3 py-2">Spot</th>
                          <th className="text-left px-3 py-2">Category</th>
                          <th className="text-right px-3 py-2">Visits</th>
                          <th className="text-right px-3 py-2">Rating</th>
                          <th className="text-right px-3 py-2">Reviews</th>
                          <th className="text-right px-3 py-2">Capacity Load</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0EAE1]">
                        {activeReport.report_data.spots.map((sp) => (
                          <tr key={sp.id}>
                            <td className="px-3 py-2 font-semibold text-[#4C4335]">{sp.name}</td>
                            <td className="px-3 py-2 text-[#6B5E50]">{sp.category}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{sp.visits.toLocaleString()}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {sp.avg_rating > 0 ? sp.avg_rating.toFixed(2) : '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{sp.feedback_count}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{sp.utilization_pct}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Saved Report Archive */}
              {reports.length > 1 && (
                <div className="no-print bg-white border border-[#D8CFC4] rounded-lg p-4">
                  <h3 className="text-xs font-bold text-[#4C4335] mb-2">Previous Reports ({lockedCity})</h3>
                  <div className="flex flex-wrap gap-2">
                    {reports.slice(0, 6).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setActiveReport(r)}
                        className={`px-3 py-1.5 text-xs rounded-md border ${
                          activeReport?.id === r.id
                            ? 'bg-[#4C4335] text-white border-[#4C4335]'
                            : 'bg-[#FAF8F5] text-[#4C4335] border-[#D8CFC4]'
                        }`}
                      >
                        {r.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== H. FEEDBACK AND REVIEWS ==================== */}
          {activeTab === 'feedback' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#D8CFC4] rounded-lg overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E5DDD3] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-[#4C4335]">Tourist Reviews & Recommended LGU Actions</h2>
                    <p className="text-xs text-[#886139]">
                      Submitted via QR check-in surveys in {lockedCity}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={feedbackSpotFilter}
                      onChange={(e) => setFeedbackSpotFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-[#D8CFC4] rounded-lg bg-white text-[#4C4335]"
                    >
                      <option value="All">All Spots</option>
                      {spots.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={feedbackStatusFilter}
                      onChange={(e) =>
                        setFeedbackStatusFilter(e.target.value as 'all' | 'pending' | 'acknowledged' | 'resolved')
                      }
                      className="px-2.5 py-1.5 text-xs border border-[#D8CFC4] rounded-lg bg-white text-[#4C4335]"
                    >
                      <option value="all">All Statuses</option>
                      <option value="pending">Pending</option>
                      <option value="acknowledged">Acknowledged</option>
                      <option value="resolved">Resolved</option>
                    </select>
                    <span className="text-xs font-mono text-[#886139]">{filteredFeedback.length} reviews</span>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          `${lockedCity.toLowerCase().replace(/\s+/g, '_')}_feedback.csv`,
                          filteredFeedback.map((f) => ({
                            id: f.id,
                            spot_name: f.spot_name,
                            tourist_name: f.tourist_name,
                            age: f.age ?? '',
                            nationality: f.nationality,
                            rating: f.rating,
                            comment: f.comment,
                            custom_answers: f.custom_answers || {},
                            detected_location: f.detected_location,
                            action_status: f.action_status,
                            suggested_action: f.suggested_action || '',
                            submitted_at: f.submitted_at,
                          }))
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#D8CFC4] bg-[#FAF8F5] hover:border-[#DF7736] rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5 text-[#DF7736]" />
                      <span>Export CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const spotLabel =
                          feedbackSpotFilter === 'All'
                            ? 'All Spots'
                            : spots.find((s) => s.id === feedbackSpotFilter)?.name || 'Selected Spot';
                        const statusLabel = feedbackStatusFilter === 'all' ? 'All Statuses' : feedbackStatusFilter;
                        downloadFeedbackPdf({
                          city: lockedCity,
                          feedback: filteredFeedback,
                          filterLabel: `${spotLabel} (${statusLabel})`,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#DF7736] hover:bg-[#c86426] text-white rounded-lg"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-[#F0EAE1]">
                  {filteredFeedback.length === 0 ? (
                    <div className="p-6 text-xs text-[#886139]">No reviews match the selected filter in {lockedCity}.</div>
                  ) : (
                    filteredFeedback.map((fb) => {
                      const customEntries = Object.entries(fb.custom_answers || {}).filter(
                        ([, val]) => String(val || '').trim() !== ''
                      );
                      return (
                        <div key={fb.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-bold text-[#4C4335]">{fb.tourist_name}</span>
                              {fb.age && <span className="text-[#886139]">Age {fb.age}</span>}
                              <span className="text-[#886139]">· {fb.nationality}</span>
                              <span className="text-[#886139]">·</span>
                              <span className="font-semibold text-[#DF7736]">{fb.spot_name}</span>
                              <span className="inline-flex items-center gap-1 font-mono font-bold text-[#4C4335]">
                                <Star className="w-3.5 h-3.5 text-[#FFB53E] fill-[#FFB53E]" />
                                {fb.rating}/5
                              </span>
                            </div>
                            <p className="text-sm text-[#4C4335]">
                              {fb.comment || <span className="italic text-[#886139]">No written comment.</span>}
                            </p>
                            {customEntries.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {customEntries.map(([qLabel, ans]) => (
                                  <span
                                    key={qLabel}
                                    className="px-2 py-1 text-[11px] rounded bg-[#FAF8F5] border border-[#E5DDD3] text-[#4C4335]"
                                  >
                                    <span className="text-[#886139]">{qLabel}:</span> <strong>{ans}</strong>
                                  </span>
                                ))}
                              </div>
                            )}
                            <div className="text-[11px] text-[#886139]">
                              Detected Location: <span className="font-mono">{fb.detected_location}</span> ·{' '}
                              {new Date(fb.submitted_at).toLocaleString()}
                            </div>
                          </div>

                          <div className="lg:w-80 shrink-0 bg-[#FAF8F5] border border-[#E5DDD3] rounded-lg p-3 space-y-2">
                            <div className="text-[11px] font-semibold text-[#886139]">Possible Action:</div>
                            <div className="text-xs font-semibold text-[#4C4335]">{fb.suggested_action}</div>
                            <div className="flex items-center gap-1.5 pt-1">
                              {(['pending', 'acknowledged', 'resolved'] as const).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => handleUpdateFeedbackStatus(fb.id, st)}
                                  className={`px-2.5 py-1 text-[11px] font-semibold rounded capitalize ${
                                    fb.action_status === st
                                      ? 'bg-[#4C4335] text-white'
                                      : 'bg-white border border-[#D8CFC4] text-[#4C4335]'
                                  }`}
                                >
                                  {st}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ==================== I. RECOMMENDATIONS MODULE ==================== */}
          {activeTab === 'recommendations' && analytics && (
            <div className="space-y-4">
              <div className="bg-white border border-[#D8CFC4] rounded-lg p-4 text-xs text-[#6B5E50]">
                Automated spatial & feedback decision rules for <strong className="text-[#4C4335]">{lockedCity}</strong>:
                High visits &rarr; Add more facilities · Low ratings &rarr; Conduct maintenance · Low engagement &rarr;
                Promote tourist site · Congested area &rarr; Manage tourist flow.
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {analytics.recommendations.map((rec, idx) => (
                  <div
                    key={`${rec.spot_id}-${idx}`}
                    className={`bg-white border rounded-lg p-5 space-y-2.5 ${
                      rec.priority === 'high' ? 'border-[#DF7736]' : 'border-[#D8CFC4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#DF7736] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Condition: {rec.condition}</span>
                      </span>
                      <span className="text-[11px] font-mono text-[#886139]">{rec.metric_label}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#4C4335]">{rec.spot_name}</h3>
                    <div className="p-3 rounded-md bg-[#FFF5EC] border border-[#FFA770] text-xs font-semibold text-[#4C4335]">
                      Recommendation: {rec.recommendation}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ==================== ADD / EDIT TOURIST SPOT MODAL ==================== */}
      {spotModalOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#4C4335]/50 p-4">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-[#D8CFC4] max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5DDD3] bg-[#FAF8F5]">
              <h2 className="text-base font-bold text-[#4C4335]">
                {editingSpot ? `Edit Spot — ${editingSpot.name}` : `Add Tourist Spot (${lockedCity})`}
              </h2>
              <button type="button" onClick={() => setSpotModalOpen(false)} className="p-1 text-[#886139]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSpot} className="p-6 space-y-4">
              {spotFormError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {spotFormError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1">Spot Name *</label>
                  <input
                    type="text"
                    value={spotForm.name}
                    onChange={(e) => setSpotForm({ ...spotForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1">Category *</label>
                  <select
                    value={spotForm.category}
                    onChange={(e) => setSpotForm({ ...spotForm, category: e.target.value as SpotCategory })}
                    className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg bg-white"
                  >
                    {SPOT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1">Address / Barangay *</label>
                  <input
                    type="text"
                    value={spotForm.address}
                    onChange={(e) => setSpotForm({ ...spotForm, address: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1">Visibility</label>
                  <select
                    value={spotForm.status}
                    onChange={(e) => setSpotForm({ ...spotForm, status: e.target.value as 'active' | 'inactive' })}
                    className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg bg-white"
                  >
                    <option value="active">Active (Visible)</option>
                    <option value="inactive">Inactive (Hidden)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4C4335] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={spotForm.description}
                  onChange={(e) => setSpotForm({ ...spotForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4C4335] mb-1">
                  Official Facebook Page URL
                </label>
                <input
                  type="url"
                  value={spotForm.facebook_url}
                  onChange={(e) => setSpotForm({ ...spotForm, facebook_url: e.target.value })}
                  placeholder="https://www.facebook.com/..."
                  className="w-full px-3 py-2 text-xs border border-[#D8CFC4] rounded-lg"
                />
              </div>

              {/* Image Upload / Preset Selector */}
              <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E5DDD3] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#4C4335]">Spot Image Placeholder</label>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#D8CFC4] rounded text-[11px] font-medium cursor-pointer hover:border-[#DF7736]">
                    <Upload className="w-3 h-3 text-[#DF7736]" />
                    <span>Upload Image File</span>
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={
                      LANDMARK_PLACEHOLDERS.some((p) => p.url === spotForm.image_url) ? spotForm.image_url : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) setSpotForm({ ...spotForm, image_url: e.target.value });
                    }}
                    className="px-2.5 py-1.5 text-xs border border-[#D8CFC4] rounded bg-white"
                  >
                    <option value="">Choose web asset photo...</option>
                    {LANDMARK_PLACEHOLDERS.map((p) => (
                      <option key={p.url} value={p.url}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={spotForm.image_url}
                    onChange={(e) => setSpotForm({ ...spotForm, image_url: e.target.value })}
                    placeholder="/assets/landmarks/..."
                    className="px-2.5 py-1.5 text-xs font-mono border border-[#D8CFC4] rounded bg-white"
                  />
                </div>
              </div>

              {/* Coordinates + Click-on-Map Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1">Latitude *</label>
                  <input
                    type="text"
                    value={spotForm.latitude}
                    onChange={(e) => setSpotForm({ ...spotForm, latitude: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D8CFC4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1">Longitude *</label>
                  <input
                    type="text"
                    value={spotForm.longitude}
                    onChange={(e) => setSpotForm({ ...spotForm, longitude: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D8CFC4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4C4335] mb-1">Daily Carrying Capacity</label>
                  <input
                    type="number"
                    min={20}
                    value={spotForm.carrying_capacity}
                    onChange={(e) => setSpotForm({ ...spotForm, carrying_capacity: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D8CFC4] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <p className="text-[11px] text-[#886139] mb-1.5">
                  Click anywhere on the map to update Latitude & Longitude:
                </p>
                <LeafletMap
                  spots={spots}
                  cityCenter={lockedCity}
                  pickCoordinatesMode={true}
                  pickedCoords={{
                    lat: Number(spotForm.latitude) || Number(CITY_DEFAULT_COORDS[lockedCity].lat),
                    lng: Number(spotForm.longitude) || Number(CITY_DEFAULT_COORDS[lockedCity].lng),
                  }}
                  onPickCoordinates={(lat, lng) =>
                    setSpotForm((prev) => ({ ...prev, latitude: String(lat), longitude: String(lng) }))
                  }
                  heightClass="h-[220px]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSpotModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-[#886139]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSpot}
                  className="px-5 py-2 bg-[#DF7736] hover:bg-[#c86426] text-white text-xs font-semibold rounded-lg"
                >
                  {savingSpot ? 'Saving...' : 'Save Tourist Spot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== QR CODE MODAL ==================== */}
      {qrModalSpot && qrInfo && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#4C4335]/50 p-4">
          <div className="w-full max-w-sm bg-white rounded-xl border border-[#D8CFC4] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5DDD3] bg-[#FAF8F5]">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#DF7736]" />
                <h2 className="text-sm font-bold text-[#4C4335] truncate">{qrModalSpot.name}</h2>
              </div>
              <button type="button" onClick={() => setQrModalSpot(null)} className="p-1 text-[#886139]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 text-center space-y-4">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt={`QR Code for ${qrModalSpot.name}`}
                  className="mx-auto w-52 h-52 border border-[#E5DDD3] rounded-lg"
                />
              )}
              <div className="text-xs font-mono text-[#886139] break-all">{qrInfo.access_link}</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}${qrInfo.access_link}`);
                    setCopiedLink(true);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold border border-[#D8CFC4] rounded-lg"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                </button>
                <a
                  href={qrInfo.access_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold bg-[#DF7736] text-white rounded-lg"
                >
                  <span>Open Survey</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
