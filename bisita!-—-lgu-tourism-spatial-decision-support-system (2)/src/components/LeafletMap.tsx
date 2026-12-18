import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { HeatLayer } from 'leaflet.heat';
import type { EstablishmentMarker, GisLayer, HeatmapPoint, LguCity, SpotCategory, TouristSpot } from '../types/bisita';

interface LeafletMapProps {
  spots: TouristSpot[];
  establishments?: EstablishmentMarker[];
  showSpots?: boolean;
  showEstablishments?: boolean;
  selectedSpotId?: string | null;
  onSelectSpot?: (spot: TouristSpot) => void;
  focusTarget?: { lat: number; lng: number; zoom?: number; key: number } | null;
  cityCenter?: LguCity | 'All';
  heatmapPoints?: HeatmapPoint[];
  showHeatmap?: boolean;
  heatmapMode?: 'density' | 'rating';
  heatmapRadius?: number;
  layers?: GisLayer[];
  visibleLayerIds?: Record<string, boolean>;
  pickCoordinatesMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoordinates?: (lat: number, lng: number) => void;
  showPublicLinks?: boolean;
  heightClass?: string;
}

const CITY_CENTERS: Record<LguCity | 'All', { center: [number, number]; zoom: number }> = {
  'Iligan City': { center: [8.202, 124.34], zoom: 11 },
  'Cagayan De Oro City': { center: [8.445, 124.63], zoom: 11 },
  'Tangub City': { center: [8.09, 123.706], zoom: 12 },
  All: { center: [8.27, 124.22], zoom: 9 },
};

const CATEGORY_COLORS: Record<SpotCategory, { bg: string; glyph: string }> = {
  'Waterfalls & Nature': { bg: '#0284c7', glyph: 'W' },
  'Caves & Gorges': { bg: '#886139', glyph: 'C' },
  'Springs & Beaches': { bg: '#0d9488', glyph: 'S' },
  'Parks & Gardens': { bg: '#16a34a', glyph: 'P' },
  'Heritage & Religious': { bg: '#DF7736', glyph: 'H' },
  'Adventure & Viewpoint': { bg: '#4C4335', glyph: 'A' },
};

function getCategoryGlyphSvg(category: SpotCategory): string {
  switch (category) {
    case 'Waterfalls & Nature':
      return `<path d="M12 7v8M16 7v10M20 7v8M10 19c2 1 4 1 6 0s4-1 6 0" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'Caves & Gorges':
      return `<path d="M9 19l4-9 3 4 3-5 4 10H9z" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`;
    case 'Springs & Beaches':
      return `<path d="M9 13c2-1.5 4 1.5 6 0s4 1.5 6 0M9 17c2-1.5 4 1.5 6 0s4 1.5 6 0" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'Parks & Gardens':
      return `<circle cx="16" cy="11" r="4" stroke="#ffffff" stroke-width="1.8" fill="none"/><path d="M16 15v5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>`;
    case 'Heritage & Religious':
      return `<path d="M10 19h12M12 19v-6M16 19v-6M20 19v-6M9 13l7-5 7 5H9z" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round" fill="none"/>`;
    case 'Adventure & Viewpoint':
    default:
      return `<path d="M9 19l7-11 7 11H9z" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round" fill="none"/>`;
  }
}

function createSpotPinIcon(spot: TouristSpot, isSelected: boolean) {
  const style = CATEGORY_COLORS[spot.category] || { bg: '#DF7736', glyph: 'T' };
  const fill = spot.status === 'inactive' ? '#94a3b8' : style.bg;
  const size = isSelected ? 36 : 30;
  const ring = isSelected ? `<circle cx="16" cy="14" r="14" stroke="#FFB53E" stroke-width="2.5" fill="none"/>` : '';

  return L.divIcon({
    className: 'bisita-spot-pin',
    iconSize: [size, size],
    iconAnchor: [size / 2, size - 2],
    popupAnchor: [0, -size + 4],
    html: `
      <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        ${ring}
        <circle cx="16" cy="14" r="11" fill="${fill}" stroke="#ffffff" stroke-width="2"/>
        ${getCategoryGlyphSvg(spot.category)}
      </svg>
    `,
  });
}

function createEstablishmentIcon() {
  return L.divIcon({
    className: 'bisita-est-pin',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="3" y="3" width="18" height="18" rx="4" fill="#FFB53E" stroke="#4C4335" stroke-width="2"/>
        <path d="M8 16V9h8v7M10 12h4" stroke="#4C4335" stroke-width="1.8" stroke-linecap="round"/>
      </svg>
    `,
  });
}

export function LeafletMap({
  spots,
  establishments = [],
  showSpots = true,
  showEstablishments = false,
  selectedSpotId,
  onSelectSpot,
  focusTarget,
  cityCenter = 'All',
  heatmapPoints = [],
  showHeatmap = false,
  heatmapMode = 'density',
  heatmapRadius = 20,
  layers = [],
  visibleLayerIds,
  pickCoordinatesMode = false,
  pickedCoords = null,
  onPickCoordinates,
  showPublicLinks = false,
  heightClass = 'h-[520px]',
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const establishmentsLayerRef = useRef<L.LayerGroup | null>(null);
  const geoLayersRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<L.Layer | null>(null);
  const pickerMarkerRef = useRef<L.CircleMarker | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  const [basemap, setBasemap] = useState<'osm' | 'topo'>('osm');

  // Initialize Leaflet map (no animations)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initial = CITY_CENTERS[cityCenter] || CITY_CENTERS.All;
    const map = L.map(containerRef.current, {
      center: initial.center,
      zoom: initial.zoom,
      zoomControl: true,
      fadeAnimation: false,
      zoomAnimation: false,
      markerZoomAnimation: false,
    });

    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    tileLayerRef.current = osm;
    geoLayersRef.current = L.layerGroup().addTo(map);
    establishmentsLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
      if (heatLayerRef.current && 'redraw' in heatLayerRef.current) {
        (heatLayerRef.current as unknown as { redraw: () => void }).redraw();
      }
    }, 120);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [cityCenter]);

  // Basemap switch
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) map.removeLayer(tileLayerRef.current);

    const url =
      basemap === 'topo'
        ? 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      basemap === 'topo' ? '&copy; OpenTopoMap (CC-BY-SA)' : '&copy; OpenStreetMap contributors';

    tileLayerRef.current = L.tileLayer(url, { attribution, maxZoom: 19 }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [basemap]);

  // Re-center immediately (no animation) when cityCenter changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const cfg = CITY_CENTERS[cityCenter] || CITY_CENTERS.All;
    map.setView(cfg.center, cfg.zoom, { animate: false });
  }, [cityCenter]);

  // Focus target (no animation)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    map.setView([focusTarget.lat, focusTarget.lng], focusTarget.zoom ?? 14, { animate: false });
  }, [focusTarget]);

  // Coordinate picker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handler = (e: L.LeafletMouseEvent) => {
      if (pickCoordinatesMode && onPickCoordinates) {
        onPickCoordinates(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    };
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [pickCoordinatesMode, onPickCoordinates]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (pickerMarkerRef.current) {
      map.removeLayer(pickerMarkerRef.current);
      pickerMarkerRef.current = null;
    }
    if (pickCoordinatesMode && pickedCoords) {
      pickerMarkerRef.current = L.circleMarker([pickedCoords.lat, pickedCoords.lng], {
        radius: 9,
        color: '#4C4335',
        weight: 2,
        fillColor: '#DF7736',
        fillOpacity: 0.9,
      }).addTo(map);
    }
  }, [pickCoordinatesMode, pickedCoords]);

  // Render GIS GeoJSON Layers (including Locality Border!)
  useEffect(() => {
    const group = geoLayersRef.current;
    if (!group) return;
    group.clearLayers();

    for (const layer of layers) {
      const isVisible = visibleLayerIds ? visibleLayerIds[layer.id] ?? layer.visible : layer.visible;
      if (!isVisible || !layer.geometry_data) continue;

      const geoJsonLayer = L.geoJSON(layer.geometry_data as GeoJSON.GeoJsonObject, {
        style: () => {
          if (layer.layer_type === 'locality_border') {
            return {
              color: '#4C4335',
              weight: 3,
              opacity: 0.95,
              fillOpacity: 0.03,
              fillColor: '#FFA770',
              dashArray: '8 4',
            };
          }
          if (layer.layer_type === 'route') {
            return {
              color: '#DF7736',
              weight: 3.5,
              opacity: 0.9,
            };
          }
          if (layer.layer_type === 'congestion_zone') {
            return {
              color: '#dc2626',
              weight: 2,
              fillColor: '#dc2626',
              fillOpacity: 0.16,
            };
          }
          return {
            color: layer.color || '#886139',
            weight: 2,
            fillColor: layer.color || '#886139',
            fillOpacity: 0.1,
            dashArray: '4 4',
          };
        },
        onEachFeature: (feature, lyr) => {
          const propName = feature.properties?.name || layer.name;
          lyr.bindTooltip(`${propName}`, { sticky: true });
        },
      });
      group.addLayer(geoJsonLayer);
    }
  }, [layers, visibleLayerIds]);

  // Render Establishment Markers
  useEffect(() => {
    const group = establishmentsLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showEstablishments) return;

    for (const est of establishments) {
      const m = L.marker([est.latitude, est.longitude], { icon: createEstablishmentIcon() });
      m.bindPopup(
        `<div style="font-family:'DM Sans',sans-serif;min-width:170px;">
          <div style="font-size:11px;color:#886139;font-weight:600;">${est.type}</div>
          <div style="font-size:13px;font-weight:700;color:#4C4335;">${est.name}</div>
          <div style="font-size:11px;color:#6b5e50;margin-top:2px;">${est.address}</div>
        </div>`
      );
      group.addLayer(m);
    }
  }, [establishments, showEstablishments]);

  // Render Category-Specific Tourist Spot Markers
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showSpots) return;

    for (const spot of spots) {
      const isSelected = spot.id === selectedSpotId;
      const marker = L.marker([spot.latitude, spot.longitude], {
        icon: createSpotPinIcon(spot, isSelected),
      });

      const pct = spot.carrying_capacity > 0 ? Math.round((spot.today_visits / spot.carrying_capacity) * 100) : 0;
      const esc = (v: string) =>
        v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const imgTag = spot.image_url
        ? `<img src="${esc(spot.image_url)}" alt="${esc(spot.name)}" style="width:100%;height:96px;object-fit:cover;border-radius:6px;margin-bottom:8px;border:1px solid #E5DDD3;" />`
        : '';
      const isOsm = spot.source === 'openstreetmap';
      const surveyHref = isOsm
        ? '/survey'
        : `/survey?survey=${encodeURIComponent(spot.qr_token || spot.id)}`;
      const fbBtn = spot.facebook_url
        ? `<a href="${esc(spot.facebook_url)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;padding:5px 8px;border-radius:6px;background:#1877F2;color:#ffffff;font-size:11px;font-weight:600;text-decoration:none;">Facebook</a>`
        : '';
      const dirBtn = `<a href="https://www.openstreetmap.org/directions?to=${spot.latitude},${spot.longitude}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;padding:5px 8px;border-radius:6px;background:#4C4335;color:#ffffff;font-size:11px;font-weight:600;text-decoration:none;">Directions</a>`;
      const publicLinksRow = showPublicLinks
        ? `<div style="display:flex;gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid #E5DDD3;">
             ${fbBtn}
             ${isOsm ? dirBtn : ''}
             <a href="${surveyHref}" style="display:inline-flex;align-items:center;justify-content:center;flex:1;padding:5px 8px;border-radius:6px;background:#DF7736;color:#ffffff;font-size:11px;font-weight:600;text-decoration:none;">Survey</a>
           </div>`
        : '';
      const statsRow = isOsm
        ? `<div style="display:flex;justify-content:space-between;font-size:11px;color:#886139;border-top:1px solid #E5DDD3;padding-top:6px;">
             <span>${esc(spot.city)}</span>
             <span>${spot.latitude.toFixed(4)}, ${spot.longitude.toFixed(4)}</span>
           </div>`
        : `<div style="display:flex;justify-content:space-between;font-size:12px;border-top:1px solid #E5DDD3;padding-top:6px;">
             <span>Rating: <strong>${spot.avg_rating > 0 ? spot.avg_rating.toFixed(1) : 'N/A'}</strong>/5</span>
             <span>Today: <strong>${spot.today_visits}</strong> (${pct}%)</span>
           </div>`;
      const popupHtml = `
        <div style="min-width:220px;max-width:255px;font-family:'DM Sans',sans-serif;">
          ${imgTag}
          <div style="font-size:11px;color:#886139;font-weight:600;">${esc(spot.category)}</div>
          <div style="font-size:14px;font-weight:700;color:#4C4335;margin:2px 0 4px;">${esc(spot.name)}</div>
          <div style="font-size:12px;color:#6b5e50;margin-bottom:6px;">${esc(spot.address)}</div>
          ${statsRow}
          ${publicLinksRow}
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        if (onSelectSpot) onSelectSpot(spot);
      });
      group.addLayer(marker);
    }
  }, [spots, showSpots, selectedSpotId, onSelectSpot, showPublicLinks]);

  // Render Small-Radius Green-to-Red Heatmap
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (heatLayerRef.current) {
      map.removeLayer(heatLayerRef.current);
      heatLayerRef.current = null;
    }

    if (showHeatmap && heatmapPoints.length > 0) {
      const heatData: Array<[number, number, number]> = heatmapPoints.map((pt) => [
        pt.latitude,
        pt.longitude,
        heatmapMode === 'rating' ? pt.rating_intensity : pt.density_intensity,
      ]);

      const layer = new HeatLayer(heatData, {
        radius: heatmapRadius,
        blur: Math.max(10, Math.round(heatmapRadius * 0.6)),
        maxZoom: 11,
        minOpacity: 0.45,
        max: 0.85,
        gradient: {
          0.15: '#16a34a',
          0.45: '#eab308',
          0.72: '#f97316',
          1.0: '#dc2626',
        },
      });

      const leafletLayer = layer as unknown as L.Layer;
      leafletLayer.addTo(map);
      heatLayerRef.current = leafletLayer;
    }
  }, [showHeatmap, heatmapPoints, heatmapMode, heatmapRadius]);

  return (
    <div className={`relative w-full ${heightClass} rounded-lg border border-[#D8CFC4] overflow-hidden bg-[#F3EFE9]`}>
      <div ref={containerRef} className={`w-full h-full ${pickCoordinatesMode ? 'cursor-crosshair' : ''}`} />

      <div className="absolute top-3 right-3 z-[400] flex items-center gap-1 bg-white border border-[#D8CFC4] rounded-md p-1">
        <button
          type="button"
          onClick={() => setBasemap('osm')}
          className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
            basemap === 'osm' ? 'bg-[#4C4335] text-white' : 'text-[#4C4335] hover:bg-[#FAF8F5]'
          }`}
        >
          OpenStreetMap
        </button>
        <button
          type="button"
          onClick={() => setBasemap('topo')}
          className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
            basemap === 'topo' ? 'bg-[#4C4335] text-white' : 'text-[#4C4335] hover:bg-[#FAF8F5]'
          }`}
        >
          Terrain
        </button>
      </div>
    </div>
  );
}
