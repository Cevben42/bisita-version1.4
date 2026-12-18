import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Compass,
  ExternalLink,
  Globe,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  EstablishmentMarker,
  GisLayer,
  LguCity,
  SpotCategory,
  TouristSpot,
} from '../types/bisita';
import { LeafletMap } from './LeafletMap';

const CITIES: Array<'All' | LguCity> = ['All', 'Iligan City', 'Cagayan De Oro City', 'Tangub City'];

const CATEGORIES: Array<'All Categories' | SpotCategory> = [
  'All Categories',
  'Waterfalls & Nature',
  'Caves & Gorges',
  'Springs & Beaches',
  'Parks & Gardens',
  'Heritage & Religious',
  'Adventure & Viewpoint',
];

type SortKey = 'name_asc' | 'city' | 'with_photos';

export function TouristPortal() {
  const [spots, setSpots] = useState<TouristSpot[]>([]);
  const [establishments, setEstablishments] = useState<EstablishmentMarker[]>([]);
  const [borders, setBorders] = useState<GisLayer[]>([]);
  const [dataSource, setDataSource] = useState('OpenStreetMap Nominatim + Wikidata APIs');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [cityFilter, setCityFilter] = useState<'All' | LguCity>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All Categories' | SpotCategory>('All Categories');
  const [sortBy, setSortBy] = useState<SortKey>('with_photos');
  const [searchInput, setSearchInput] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [selectedSpot, setSelectedSpot] = useState<TouristSpot | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lng: number; zoom?: number; key: number } | null>(null);

  const [showEstablishments, setShowEstablishments] = useState(false);
  const [showLocalityBorder, setShowLocalityBorder] = useState(true);

  const loadOsmData = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setLoadError('');

    try {
      const res = await api.getPublicOsmExplorer({ refresh: forceRefresh });
      setSpots(res.spots);
      setEstablishments(res.establishments);
      setBorders(res.borders);
      if (res.source) setDataSource(res.source);
      setSelectedSpot((prev) => {
        if (!prev) return res.spots[0] ?? null;
        return res.spots.find((s) => s.id === prev.id) ?? res.spots[0] ?? null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load tourist spots from OpenStreetMap API.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOsmData(false);
  }, [loadOsmData]);

  const filteredBorders = useMemo(() => {
    if (cityFilter === 'All') return borders;
    return borders.filter((b) => b.city === cityFilter);
  }, [borders, cityFilter]);

  const filteredEstablishments = useMemo(() => {
    if (cityFilter === 'All') return establishments;
    return establishments.filter((e) => e.city === cityFilter);
  }, [establishments, cityFilter]);

  const visibleLayerIds = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const b of filteredBorders) {
      map[b.id] = showLocalityBorder;
    }
    return map;
  }, [filteredBorders, showLocalityBorder]);

  const filteredSpots = useMemo(() => {
    const list = spots.filter((spot) => {
      if (cityFilter !== 'All' && spot.city !== cityFilter) return false;
      if (categoryFilter !== 'All Categories' && spot.category !== categoryFilter) return false;
      if (submittedSearch.trim()) {
        const q = submittedSearch.trim().toLowerCase();
        const matches =
          spot.name.toLowerCase().includes(q) ||
          spot.address.toLowerCase().includes(q) ||
          spot.city.toLowerCase().includes(q) ||
          spot.category.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'city') {
        return a.city.localeCompare(b.city) || a.name.localeCompare(b.name);
      }
      const aImg = a.image_url ? 0 : 1;
      const bImg = b.image_url ? 0 : 1;
      return aImg - bImg || a.city.localeCompare(b.city) || a.name.localeCompare(b.name);
    });
  }, [spots, cityFilter, categoryFilter, submittedSearch, sortBy]);

  useEffect(() => {
    if (filteredSpots.length === 0) {
      setSelectedSpot(null);
      return;
    }
    setSelectedSpot((prev) => {
      if (prev && filteredSpots.some((s) => s.id === prev.id)) return prev;
      return filteredSpots[0];
    });
  }, [filteredSpots]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchInput.trim();
    setSubmittedSearch(q);

    if (!q) return;
    const lower = q.toLowerCase();
    const matches = spots.filter((spot) => {
      if (cityFilter !== 'All' && spot.city !== cityFilter) return false;
      if (categoryFilter !== 'All Categories' && spot.category !== categoryFilter) return false;
      return (
        spot.name.toLowerCase().includes(lower) ||
        spot.address.toLowerCase().includes(lower) ||
        spot.city.toLowerCase().includes(lower)
      );
    });

    if (matches.length > 0) {
      const first = matches[0];
      setSelectedSpot(first);
      setFocusTarget({ lat: first.latitude, lng: first.longitude, zoom: 14, key: Date.now() });
    }
  }

  function handleSelectSpot(spot: TouristSpot) {
    setSelectedSpot(spot);
    setFocusTarget({ lat: spot.latitude, lng: spot.longitude, zoom: 14, key: Date.now() });
  }

  const cityCounts = useMemo(() => {
    const counts: Record<LguCity, number> = {
      'Iligan City': 0,
      'Cagayan De Oro City': 0,
      'Tangub City': 0,
    };
    for (const s of spots) {
      counts[s.city] = (counts[s.city] || 0) + 1;
    }
    return counts;
  }, [spots]);

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#4C4335]">
      <header className="bg-white border-b border-[#E5DDD3]">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-[#DF7736]" />
            <span className="font-display font-bold text-base text-[#4C4335]">
              BisiTa Tourist Explorer
            </span>
            <span className="hidden md:inline text-xs text-[#886139]">
              · OpenStreetMap Public Directory
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="/survey"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#DF7736] hover:bg-[#c86426] text-white text-xs font-semibold rounded-lg"
            >
              <span>Visitor Survey</span>
            </a>
            <a
              href="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#4C4335] hover:bg-[#383126] text-white text-xs font-semibold rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit</span>
            </a>
          </div>
        </div>
      </header>

      <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-5">
        {/* Search & City Header */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-[#E5DDD3]">
          <div>
            <p className="text-xs font-semibold text-[#886139] mb-1">
              Iligan City ({cityCounts['Iligan City']}) · Cagayan De Oro City ({cityCounts['Cagayan De Oro City']}) · Tangub City ({cityCounts['Tangub City']})
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#4C4335]">
              Explore OpenStreetMap Tourist Spots, Directions & Facebook Pages
            </h1>
            <p className="text-xs text-[#886139] mt-1">
              Populated directly via {dataSource} — separated from internal LGU GIS databases.
            </p>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#886139] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (e.target.value === '') setSubmittedSearch('');
                }}
                placeholder="Search spot name, city, or landmark..."
                className="w-64 sm:w-80 pl-9 pr-3 py-2 text-sm bg-white border border-[#D8CFC4] rounded-lg focus:outline-none focus:border-[#DF7736]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-[#4C4335] hover:bg-[#3a3328] text-white text-sm font-medium rounded-lg whitespace-nowrap"
            >
              Search
            </button>
          </form>
        </section>

        {/* Filter & Map Layer Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-white rounded-lg border border-[#D8CFC4]">
              {CITIES.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => {
                    setCityFilter(city);
                    setFocusTarget(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    cityFilter === city ? 'bg-[#4C4335] text-white' : 'text-[#4C4335] hover:bg-[#FAF8F5]'
                  }`}
                >
                  {city === 'All' ? 'All Cities' : city}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'All Categories' | SpotCategory)}
              className="px-3 py-2 text-xs font-medium bg-white border border-[#D8CFC4] rounded-lg text-[#4C4335] focus:outline-none focus:border-[#DF7736]"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              aria-label="Sort destinations"
              className="px-3 py-2 text-xs font-medium bg-white border border-[#D8CFC4] rounded-lg text-[#4C4335] focus:outline-none focus:border-[#DF7736]"
            >
              <option value="with_photos">Sort: Featured First</option>
              <option value="name_asc">Sort: Name (A–Z)</option>
              <option value="city">Sort: By City</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4C4335] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showEstablishments}
                onChange={(e) => setShowEstablishments(e.target.checked)}
                className="rounded border-[#D8CFC4] accent-[#DF7736]"
              />
              <span>Nearby Lodging ({filteredEstablishments.length})</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4C4335] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showLocalityBorder}
                onChange={(e) => setShowLocalityBorder(e.target.checked)}
                className="rounded border-[#D8CFC4] accent-[#DF7736]"
              />
              <span>City Borders</span>
            </label>
            <button
              type="button"
              onClick={() => loadOsmData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-white border border-[#D8CFC4] hover:border-[#DF7736] text-[#4C4335] rounded-md disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#DF7736]" />
              <span>{refreshing ? 'Refreshing...' : 'Refresh OSM'}</span>
            </button>
            <span className="text-xs font-mono text-[#886139]">
              {filteredSpots.length} {filteredSpots.length === 1 ? 'spot' : 'spots'}
            </span>
          </div>
        </div>

        {loadError && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center justify-between gap-4 text-xs text-red-700">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => loadOsmData(true)}
              className="px-3 py-1.5 bg-white border border-red-200 rounded font-semibold hover:bg-red-100"
            >
              Retry
            </button>
          </div>
        )}

        {/* Split Explorer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Spot List */}
          <div className="lg:col-span-4 space-y-2.5 max-h-[760px] overflow-y-auto pr-1">
            {loading && (
              <div className="bg-white border border-[#D8CFC4] rounded-lg p-6 text-xs text-[#886139]">
                Fetching Tangub, Iligan, and Cagayan de Oro tourist spots from OpenStreetMap API...
              </div>
            )}

            {!loading && filteredSpots.length === 0 && (
              <div className="bg-white border border-[#D8CFC4] rounded-lg p-6 text-center">
                <Compass className="w-7 h-7 text-[#886139] mx-auto mb-2" />
                <p className="text-sm font-semibold text-[#4C4335]">No matching tourist spots</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setSubmittedSearch('');
                    setCityFilter('All');
                    setCategoryFilter('All Categories');
                  }}
                  className="mt-3 px-3 py-1.5 text-xs font-medium text-[#DF7736] border border-[#FFA770] rounded-md"
                >
                  Reset Filters
                </button>
              </div>
            )}

            {!loading &&
              filteredSpots.map((spot) => {
                const isSelected = selectedSpot?.id === spot.id;

                return (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => handleSelectSpot(spot)}
                    className={`w-full text-left p-3.5 rounded-lg border flex gap-3 items-start ${
                      isSelected
                        ? 'bg-[#FFF5EC] border-[#DF7736]'
                        : 'bg-white border-[#D8CFC4] hover:border-[#886139]'
                    }`}
                  >
                    {spot.image_url ? (
                      <img
                        src={spot.image_url}
                        alt={spot.name}
                        className="w-16 h-16 rounded-md object-cover border border-[#E5DDD3] shrink-0 bg-[#EAE3D9]"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-md border border-[#E5DDD3] bg-[#F3EFE9] flex items-center justify-center shrink-0">
                        <MapPin className="w-5 h-5 text-[#DF7736]" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#886139] mb-0.5">
                        <span className="truncate">
                          {spot.city} · {spot.category}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#4C4335] truncate">{spot.name}</h3>
                      <p className="text-xs text-[#6B5E50] truncate mt-1">{spot.address}</p>
                      <div className="mt-2 pt-1.5 border-t border-[#EAE3D9] flex items-center justify-between text-[11px] font-mono text-[#886139]">
                        <span>OSM Landmark</span>
                        <span>
                          {spot.latitude.toFixed(4)}, {spot.longitude.toFixed(4)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
          </div>

          {/* Map + Spot Detail */}
          <div className="lg:col-span-8 space-y-4">
            <LeafletMap
              spots={filteredSpots}
              establishments={filteredEstablishments}
              showEstablishments={showEstablishments}
              selectedSpotId={selectedSpot?.id}
              onSelectSpot={handleSelectSpot}
              focusTarget={focusTarget}
              cityCenter={cityFilter}
              showHeatmap={false}
              layers={filteredBorders}
              visibleLayerIds={visibleLayerIds}
              showPublicLinks={true}
              heightClass="h-[460px]"
            />

            {selectedSpot && (
              <div className="bg-white border border-[#D8CFC4] rounded-xl p-5 space-y-4">
                <div className="flex flex-col md:flex-row gap-5">
                  {selectedSpot.image_url ? (
                    <div className="w-full md:w-60 h-44 rounded-lg overflow-hidden bg-[#EAE3D9] shrink-0 border border-[#E5DDD3]">
                      <img
                        src={selectedSpot.image_url}
                        alt={selectedSpot.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="w-full md:w-60 h-44 rounded-lg bg-[#F3EFE9] shrink-0 border border-[#E5DDD3] flex flex-col items-center justify-center p-4 text-center">
                      <MapPin className="w-8 h-8 text-[#DF7736] mb-2" />
                      <span className="text-xs font-semibold text-[#4C4335]">{selectedSpot.category}</span>
                      <span className="text-[11px] text-[#886139] mt-0.5">{selectedSpot.city}</span>
                    </div>
                  )}

                  <div className="flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-[#886139]">
                          <span>{selectedSpot.city}</span>
                          <span aria-hidden="true">·</span>
                          <span>{selectedSpot.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            {selectedSpot.latitude.toFixed(4)}, {selectedSpot.longitude.toFixed(4)}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded border bg-[#FFF5EC] text-[#DF7736] border-[#FFA770]">
                          OpenStreetMap API
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-[#4C4335] mt-1">{selectedSpot.name}</h2>
                      <p className="text-sm text-[#6B5E50] mt-1.5 leading-relaxed">{selectedSpot.description}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#4C4335] pt-2 border-t border-[#EAE3D9]">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#DF7736]" />
                        {selectedSpot.address}
                      </span>
                      {selectedSpot.opening_hours && (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[#886139]">
                          <Clock className="w-3.5 h-3.5 text-[#DF7736]" />
                          {selectedSpot.opening_hours}
                        </span>
                      )}
                      {selectedSpot.phone && (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[#886139]">
                          <Phone className="w-3.5 h-3.5 text-[#DF7736]" />
                          {selectedSpot.phone}
                        </span>
                      )}
                    </div>

                    {/* Action Links: Facebook Page, OSM Directions, Official Website / Wikipedia, Survey */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {selectedSpot.facebook_url && (
                        <a
                          href={selectedSpot.facebook_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1877F2] hover:bg-[#1465cc] text-white text-xs font-semibold rounded-lg whitespace-nowrap"
                        >
                          <span>Facebook Page</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}

                      <a
                        href={`https://www.openstreetmap.org/directions?to=${selectedSpot.latitude},${selectedSpot.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#D8CFC4] hover:border-[#4C4335] text-[#4C4335] text-xs font-semibold rounded-lg whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5 text-[#DF7736]" />
                        <span>Directions</span>
                      </a>

                      {selectedSpot.osm_url && (
                        <a
                          href={selectedSpot.osm_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#D8CFC4] hover:border-[#4C4335] text-[#4C4335] text-xs font-semibold rounded-lg whitespace-nowrap"
                        >
                          <Globe className="w-3.5 h-3.5 text-[#886139]" />
                          <span>View on OSM</span>
                        </a>
                      )}

                      {selectedSpot.website && (
                        <a
                          href={selectedSpot.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#D8CFC4] hover:border-[#4C4335] text-[#4C4335] text-xs font-semibold rounded-lg whitespace-nowrap"
                        >
                          <span>Website</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}

                      <a
                        href="/survey"
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#DF7736] hover:bg-[#c86426] text-white text-xs font-semibold rounded-lg whitespace-nowrap ml-auto"
                      >
                        <span>Take Visitor Survey</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
