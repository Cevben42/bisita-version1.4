import dns from 'dns';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { EstablishmentMarker, GeoJsonFeatureCollection, GisLayer, LguCity, SpotCategory, TouristSpot } from '../types/bisita';

dns.setDefaultResultOrder('ipv4first');

const OSM_USER_AGENT = 'BisiTa-Tourist-Explorer/1.0 (https://bisita-explorer.local)';
const CACHE_TTL_MS = 30 * 60 * 1000;
const TMP_CACHE_PATH = path.join(os.tmpdir(), 'bisita_osm_tourist_cache_v1.json');

interface OsmExplorerPayload {
  spots: TouristSpot[];
  establishments: EstablishmentMarker[];
  borders: GisLayer[];
  source: string;
  fetched_at: string;
}

interface CityConfig {
  city: LguCity;
  nominatimQuery: string;
  viewbox: string; // lon1,lat1,lon2,lat2
  fallbackBorder: number[][];
  acceptedOsmCities: string[];
  excludedOsmTowns: string[];
}

const CITY_CONFIGS: CityConfig[] = [
  {
    city: 'Iligan City',
    nominatimQuery: 'Iligan, Northern Mindanao, Philippines',
    viewbox: '124.109,8.327,124.582,8.072',
    acceptedOsmCities: ['iligan', 'iligan city'],
    excludedOsmTowns: ['linamon', 'kauswagan', 'balo-i', 'marawi', 'cagayan de oro', 'lugait'],
    fallbackBorder: [
      [124.1097, 8.327], [124.1386, 8.302], [124.1669, 8.1891], [124.1992, 8.1505],
      [124.2129, 8.1683], [124.2814, 8.1683], [124.3368, 8.2183], [124.3728, 8.1349],
      [124.5427, 8.0727], [124.5737, 8.0867], [124.5646, 8.2204], [124.5813, 8.2518],
      [124.4484, 8.3162], [124.2466, 8.323], [124.1097, 8.327],
    ],
  },
  {
    city: 'Cagayan De Oro City',
    nominatimQuery: 'Cagayan de Oro, Northern Mindanao, Philippines',
    viewbox: '124.447,8.630,124.797,8.252',
    acceptedOsmCities: ['cagayan de oro', 'cagayan de oro city'],
    excludedOsmTowns: ['opol', 'villanueva', 'tagoloan', 'baungon', 'libona', 'talakag', 'el salvador'],
    fallbackBorder: [
      [124.4472, 8.3213], [124.4962, 8.3033], [124.5826, 8.252], [124.6181, 8.4217],
      [124.7919, 8.4255], [124.7962, 8.5075], [124.7058, 8.5166], [124.662, 8.6039],
      [124.6291, 8.6294], [124.6092, 8.5764], [124.5712, 8.4863], [124.5068, 8.3887],
      [124.4472, 8.3213],
    ],
  },
  {
    city: 'Tangub City',
    nominatimQuery: 'Tangub, Northern Mindanao, Philippines',
    viewbox: '123.626,8.174,123.786,8.006',
    acceptedOsmCities: ['tangub', 'tangub city'],
    excludedOsmTowns: ['ozamiz', 'bonifacio', 'clarin', 'sinacaban', 'tubod', 'kolambugan'],
    fallbackBorder: [
      [123.6265, 8.1587], [123.6352, 8.1114], [123.6495, 8.0401], [123.6931, 8.0067],
      [123.7419, 8.027], [123.7858, 8.0658], [123.747, 8.1092], [123.7104, 8.1523],
      [123.6666, 8.173], [123.646, 8.1714], [123.6265, 8.1587],
    ],
  },
];

// Optional local photo enrichment for matched landmarks so iconic sites display local photography when Wikimedia lacks an image
const LOCAL_PHOTO_MATCHES: Array<{ match: RegExp; src: string; fb?: string }> = [
  { match: /maria cristina/i, src: '/assets/aistudio/maria_cristina_falls_32a9d494.jpg', fb: 'https://www.facebook.com/MariaCristinaFallsIligan' },
  { match: /tinago falls/i, src: '/assets/aistudio/tinago_falls_9289ad68.jpg', fb: 'https://www.facebook.com/TinagoFallsIliganCity' },
  { match: /mimbalot|mimbalut/i, src: '/assets/aistudio/mimbalot_falls_c29dff8f.jpeg', fb: 'https://www.facebook.com/MimbalutFallsIligan' },
  { match: /timoga/i, src: '/assets/aistudio/timoga_cold_springs_862224e5.jpeg', fb: 'https://www.facebook.com/TimogaColdSpringsIligan' },
  { match: /dodiongan/i, src: '/assets/aistudio/dodiongan_falls_7fa98de1.jpeg', fb: 'https://www.facebook.com/DodionganFallsIligan' },
  { match: /paseo.*santiago/i, src: '/assets/aistudio/paseo_de_santiago_1a1ea979.jpeg', fb: 'https://www.facebook.com/PaseoDeSantiagoIligan' },
  { match: /agad[- ]agad/i, src: '/assets/aistudio/mount_agad_agad_f5246e9d.jpeg', fb: 'https://www.facebook.com/MountAgadAgadIligan' },
  { match: /macaraeg|macapagal ancestral/i, src: '/assets/aistudio/macaraeg_macapagal_ancestral_house_9815d3b9.jpeg', fb: 'https://www.facebook.com/MacaraegMacapagalAncestralHouse' },
  { match: /sikyop/i, src: '/assets/aistudio/sikyop_underground_river_90253376.jpeg', fb: 'https://www.facebook.com/SikyopIligan' },
  { match: /hindang/i, src: '/assets/aistudio/hindang_cave_and_falls_b0f13504.jpeg', fb: 'https://www.facebook.com/HindangCaveAndFalls' },
  { match: /whitewater|rafting/i, src: '/assets/aistudio/cdo_whitewater_rafting_e2bbd14e.jpeg', fb: 'https://www.facebook.com/CDOWhitewaterRafting' },
  { match: /mapawa/i, src: '/assets/aistudio/mapawa_nature_park_aa947a93.jpeg', fb: 'https://www.facebook.com/MapawaNaturePark' },
  { match: /malasag/i, src: '/assets/aistudio/gardens_of_malasag_7fc9251b.jpg', fb: 'https://www.facebook.com/GardensOfMalasagEcoTourismVillage' },
  { match: /macahambus/i, src: '/assets/aistudio/macahambus_cave_and_gorge_675b7ca9.jpeg', fb: 'https://www.facebook.com/MacahambusAdventurePark' },
  { match: /gaston park/i, src: '/assets/aistudio/gaston_park_8288d9d0.jpeg', fb: 'https://www.facebook.com/GastonParkCDO' },
  { match: /divisoria/i, src: '/assets/aistudio/plaza_divisoria_98479d7c.jpeg', fb: 'https://www.facebook.com/PlazaDivisoriaCDO' },
  { match: /three cultures/i, src: '/assets/aistudio/museum_of_three_cultures_1d58bc11.jpeg', fb: 'https://www.facebook.com/MuseumOfThreeCultures' },
  { match: /augustine.*cathedral/i, src: '/assets/aistudio/st_augustine_cathedral_d68e08da.jpeg', fb: 'https://www.facebook.com/StAugustineMetropolitanCathedralCDO' },
  { match: /amaya view/i, src: '/assets/aistudio/amaya_view_bc3d993b.jpeg', fb: 'https://www.facebook.com/AmayaViewCDO' },
  { match: /macarthur/i, src: '/assets/aistudio/macarthur_marker_f2a7e780.jpeg', fb: 'https://www.facebook.com/CDOHeritageTourism' },
  { match: /hoyohoy.*stone chapel|hoyohoy highland/i, src: '/assets/aistudio/hoyohoy_stone_chapel_c3cc19a6.jpeg', fb: 'https://www.facebook.com/HoyohoyHighlandStoneChapel' },
  { match: /belvedere/i, src: '/assets/aistudio/belvedere_hoyohoy_viewdeck_ce66d758.jpeg', fb: 'https://www.facebook.com/BelvedereHoyohoyViewDeck' },
  { match: /christmas symbols/i, src: '/assets/aistudio/tangub_christmas_symbols_festival_8cfba234.jpeg', fb: 'https://www.facebook.com/TangubCityChristmasSymbolsFestival' },
  { match: /encantadia|beck/i, src: '/assets/aistudio/becks_encantadia_flower_farm_54672445.jpeg', fb: 'https://www.facebook.com/BecksEncantadiaFlowerFarm' },
  { match: /asenso global/i, src: '/assets/aistudio/asenso_global_gardens_1e688cf9.jpeg', fb: 'https://www.facebook.com/AsensoGlobalGardensTangub' },
  { match: /tangub city (park|plaza)/i, src: '/assets/aistudio/tangub_city_park_7c84e88e.jpeg', fb: 'https://www.facebook.com/TangubCityTourism' },
  { match: /maloro/i, src: '/assets/aistudio/maloro_beach_cb608566.jpeg', fb: 'https://www.facebook.com/MaloroBeachTangub' },
  { match: /horseshoe lake/i, src: '/assets/aistudio/horseshoe_lake_a1dbc2e9.jpeg', fb: 'https://www.facebook.com/TangubEcoTourism' },
  { match: /roma localita/i, src: '/assets/aistudio/roma_localita_de_montagna_aebdc3a9.jpeg', fb: 'https://www.facebook.com/RomaLocalitaDeMontagna' },
  { match: /villa roberta/i, src: '/assets/aistudio/villa_roberta_gardens_resort_50b4ef71.jpeg', fb: 'https://www.facebook.com/VillaRobertaGardensResort' },
];

let memCache: { payload: OsmExplorerPayload; expiresAt: number } | null = null;
let inFlightFetch: Promise<OsmExplorerPayload> | null = null;

function pointInRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInGeoJson(lon: number, lat: number, geojson: GeoJsonFeatureCollection): boolean {
  for (const feature of geojson.features) {
    const g = feature.geometry;
    if (!g) continue;
    if (g.type === 'Polygon') {
      if (g.coordinates[0] && pointInRing(lon, lat, g.coordinates[0])) return true;
    } else if (g.type === 'MultiPolygon') {
      for (const poly of g.coordinates) {
        if (poly[0] && pointInRing(lon, lat, poly[0])) return true;
      }
    }
  }
  return false;
}

function mapOsmToCategory(osmCategory: string, osmType: string, name: string): SpotCategory {
  const n = name.toLowerCase();
  if (osmType === 'waterfall' || n.includes('falls')) return 'Waterfalls & Nature';
  if (osmType === 'cave_entrance' || n.includes('cave') || n.includes('gorge')) return 'Caves & Gorges';
  if (osmType === 'beach' || osmType === 'spring' || n.includes('beach') || n.includes('spring')) return 'Springs & Beaches';
  if (osmType === 'museum' || osmCategory === 'historic' || osmType === 'place_of_worship' || n.includes('church') || n.includes('chapel') || n.includes('cathedral') || n.includes('museum') || n.includes('ancestral') || n.includes('marker')) {
    return 'Heritage & Religious';
  }
  if (osmType === 'viewpoint' || osmType === 'attraction' || osmType === 'theme_park' || n.includes('ridge') || n.includes('view') || n.includes('adventure')) {
    return 'Adventure & Viewpoint';
  }
  if (osmType === 'park' || osmType === 'garden' || osmType === 'recreation_ground' || osmType === 'picnic_site' || n.includes('park') || n.includes('plaza') || n.includes('garden')) {
    return 'Parks & Gardens';
  }
  return 'Adventure & Viewpoint';
}

function isExcludedPoi(name: string, osmCategory: string, osmType: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length < 3) return true;
  if (/\b(subdivision|hoa|residence|basketball|covered court|cemetery|hardware|office|barangay hall|school|college|academy|clinic|hospital|gas station|warehouse|store|pharmacy|dental|salon|laundry|bakeshop|kiosk)\b/i.test(trimmed)) {
    return true;
  }
  if (osmCategory === 'highway' || osmCategory === 'office' || osmCategory === 'landuse' && osmType !== 'recreation_ground') {
    return true;
  }
  if (osmType === 'attraction' && /^mao\b/i.test(trimmed)) return true;
  return false;
}

interface NominatimItem {
  osm_type?: string;
  osm_id?: number;
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
  category?: string;
  type?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string>;
  geojson?: GeoJsonFeatureCollection;
}

async function fetchOverpassElements(): Promise<NominatimItem[]> {
  const query = `
[out:json][timeout:6];
(
  node["tourism"~"attraction|viewpoint|museum|hotel"](8.00,123.62,8.63,124.80);
  way["tourism"~"attraction|viewpoint|museum|hotel"](8.00,123.62,8.63,124.80);
  node["waterway"="waterfall"](8.00,123.62,8.63,124.80);
  node["natural"~"cave_entrance|beach|spring"](8.00,123.62,8.63,124.80);
  way["natural"="beach"](8.00,123.62,8.63,124.80);
  node["leisure"~"park|garden"](8.00,123.62,8.63,124.80);
  way["leisure"~"park|garden"](8.00,123.62,8.63,124.80);
  node["historic"~"monument|memorial"](8.00,123.62,8.63,124.80);
  node["amenity"="place_of_worship"](8.00,123.62,8.18,123.80);
  way["amenity"="place_of_worship"](8.00,123.62,8.18,123.80);
);
out center tags 180;
`;

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'User-Agent': OSM_USER_AGENT,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      elements?: Array<{
        type: 'node' | 'way' | 'relation';
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };
    const out: NominatimItem[] = [];
    for (const el of data.elements || []) {
      const tags = el.tags || {};
      const name = tags.name?.trim();
      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      if (!name || lat === undefined || lon === undefined) continue;

      const category = tags.tourism
        ? 'tourism'
        : tags.waterway
          ? 'waterway'
          : tags.natural
            ? 'natural'
            : tags.leisure
              ? 'leisure'
              : tags.historic
                ? 'historic'
                : tags.amenity
                  ? 'amenity'
                  : 'tourism';
      const type =
        tags.tourism || tags.waterway || tags.natural || tags.leisure || tags.historic || tags.amenity || 'attraction';

      out.push({
        osm_type: el.type,
        osm_id: el.id,
        lat: String(lat),
        lon: String(lon),
        name,
        category,
        type,
        address: {
          road: tags['addr:street'] || '',
          suburb: tags['addr:barangay'] || tags['addr:suburb'] || tags['addr:village'] || '',
          city: tags['addr:city'] || tags['addr:municipality'] || '',
        },
        extratags: {
          description: tags.description || '',
          website: tags.website || tags['contact:website'] || '',
          opening_hours: tags.opening_hours || '',
          phone: tags.phone || tags['contact:phone'] || '',
          wikipedia: tags.wikipedia || '',
        },
      });
    }
    return out;
  } catch {
    return [];
  }
}

interface WikidataSpot {
  name: string;
  lat: number;
  lon: number;
  typeLabel: string;
  image?: string;
  article?: string;
  desc?: string;
}

async function fetchWikidataLandmarks(): Promise<WikidataSpot[]> {
  const sparql = `
SELECT DISTINCT ?item ?itemLabel ?desc ?coord ?image ?article ?typeLabel WHERE {
  SERVICE wikibase:box {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerWest "Point(123.62 8.00)"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerEast "Point(124.80 8.63)"^^geo:wktLiteral .
  }
  ?item wdt:P31 ?type .
  FILTER(?type IN (
    wd:Q34038, wd:Q570116, wd:Q22698, wd:Q33506, wd:Q40080, wd:Q35509,
    wd:Q16970, wd:Q2977, wd:Q4989906, wd:Q1107656, wd:Q839954, wd:Q473972
  ))
  OPTIONAL { ?item wdt:P18 ?image . }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} LIMIT 120
`;
  try {
    const res = await fetch(
      `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`,
      {
        headers: {
          'User-Agent': OSM_USER_AGENT,
          Accept: 'application/sparql-results+json',
        },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      results?: {
        bindings?: Array<Record<string, { value?: string }>>;
      };
    };
    const out: WikidataSpot[] = [];
    for (const b of json.results?.bindings || []) {
      const label = b.itemLabel?.value || '';
      const coord = b.coord?.value || '';
      const m = coord.match(/Point\(([-\d.]+)\s+([-\d.]+)\)/);
      if (!label || /^Q\d+$/.test(label) || !m) continue;
      const lon = Number(m[1]);
      const lat = Number(m[2]);
      if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
      out.push({
        name: label,
        lat,
        lon,
        typeLabel: b.typeLabel?.value || 'landmark',
        image: b.image?.value ? b.image.value.replace(/^http:\/\//, 'https://') : undefined,
        article: b.article?.value,
        desc: b.desc?.value,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchWikipediaSummary(wikiTag: string): Promise<{ extract?: string; thumbnail?: string; url?: string }> {
  const cleanTitle = wikiTag.includes(':') ? wikiTag.split(':').slice(1).join(':') : wikiTag;
  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanTitle.replace(/\s+/g, '_'))}`,
      {
        headers: { 'User-Agent': OSM_USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(3000),
      }
    );
    if (!res.ok) return {};
    const data = (await res.json()) as {
      extract?: string;
      thumbnail?: { source?: string };
      content_urls?: { desktop?: { page?: string } };
    };
    return {
      extract: data.extract,
      thumbnail: data.thumbnail?.source,
      url: data.content_urls?.desktop?.page,
    };
  } catch {
    return {};
  }
}

function assignCityForPoint(
  lat: number,
  lon: number,
  address: Record<string, string> | undefined,
  name: string,
  bordersByCity: Map<LguCity, GeoJsonFeatureCollection>
): LguCity | null {
  const addrCity = (address?.city || address?.town || address?.municipality || '').toLowerCase();

  if (/tinago falls/i.test(name)) {
    return 'Iligan City';
  }

  for (const cfg of CITY_CONFIGS) {
    if (cfg.excludedOsmTowns.some((t) => addrCity.includes(t))) {
      continue;
    }
    const geo = bordersByCity.get(cfg.city);
    if (geo && pointInGeoJson(lon, lat, geo)) {
      return cfg.city;
    }
    if (cfg.acceptedOsmCities.some((a) => addrCity === a)) {
      return cfg.city;
    }
  }
  return null;
}

function formatAddress(item: NominatimItem, city: LguCity): string {
  const a = item.address || {};
  const parts = [a.road, a.suburb || a.neighbourhood || a.village || a.quarter, city].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return item.display_name ? item.display_name.split(',').slice(0, 3).join(', ') : city;
}

function buildDescription(item: NominatimItem, city: LguCity, category: SpotCategory, wikiExtract?: string): string {
  if (wikiExtract) return wikiExtract;
  if (item.extratags?.description) return item.extratags.description;
  const placeType = (item.type || item.category || 'landmark').replace(/_/g, ' ');
  const village = item.address?.village || item.address?.suburb || '';
  const areaPart = village ? ` in ${village}, ${city}` : ` in ${city}`;
  return `Public OpenStreetMap ${placeType} (${category})${areaPart}. Mapped for independent tourist exploration.`;
}

async function fetchLiveOsmExplorerData(): Promise<OsmExplorerPayload> {
  const now = new Date().toISOString();
  const bordersByCity = new Map<LguCity, GeoJsonFeatureCollection>();
  const borders: GisLayer[] = [];

  for (const cfg of CITY_CONFIGS) {
    const geojson: GeoJsonFeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: `${cfg.city} Municipal Boundary` },
          geometry: { type: 'Polygon', coordinates: [cfg.fallbackBorder] },
        },
      ],
    };
    bordersByCity.set(cfg.city, geojson);
    borders.push({
      id: `osm-border-${cfg.city.toLowerCase().replace(/\s+/g, '-')}`,
      name: `${cfg.city} Boundary (OSM)`,
      city: cfg.city,
      layer_type: 'locality_border',
      geometry_data: geojson,
      color: '#4C4335',
      visible: true,
      managed_by: 'OpenStreetMap Boundary Polygons',
      updated_at: now,
    });
  }

  // Fetch Overpass OSM POIs + Wikidata landmarks in parallel (single fast round-trip)
  const [overpassItems, wikidataItems] = await Promise.all([fetchOverpassElements(), fetchWikidataLandmarks()]);

  const rawPois = new Map<string, NominatimItem>();
  const rawEstablishments = new Map<string, NominatimItem>();

  for (const r of overpassItems) {
    if (!r.name || !r.osm_id) continue;
    const key = `${r.osm_type || 'node'}:${r.osm_id}`;
    if (r.category === 'tourism' && r.type === 'hotel') {
      rawEstablishments.set(key, r);
    } else {
      rawPois.set(key, r);
    }
  }

  // Map Wikidata landmarks by lowercase name for image & Wikipedia enrichment
  const wikidataByName = new Map<string, WikidataSpot>();
  for (const w of wikidataItems) {
    wikidataByName.set(w.name.toLowerCase(), w);
  }

  // Fetch Wikipedia summaries in parallel for POIs that carry an OSM wikipedia tag
  const wikiPromises = new Map<string, Promise<{ extract?: string; thumbnail?: string; url?: string }>>();
  for (const [key, item] of rawPois.entries()) {
    const wikiTag = item.extratags?.wikipedia;
    if (wikiTag) {
      wikiPromises.set(key, fetchWikipediaSummary(wikiTag));
    }
  }

  const spots: TouristSpot[] = [];
  const seenSpotSignatures = new Set<string>();

  for (const [key, item] of rawPois.entries()) {
    const name = (item.name || '').trim();
    const osmCat = item.category || '';
    const osmType = item.type || '';
    if (isExcludedPoi(name, osmCat, osmType)) continue;

    const lat = Number(item.lat);
    const lon = Number(item.lon);
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;

    const city = assignCityForPoint(lat, lon, item.address, name, bordersByCity);
    if (!city) continue;

    const sig = `${city}:${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    if (seenSpotSignatures.has(sig)) continue;
    seenSpotSignatures.add(sig);

    const category = mapOsmToCategory(osmCat, osmType, name);
    const wikiRes = wikiPromises.has(key) ? await wikiPromises.get(key) : undefined;
    const wdMatch = wikidataByName.get(name.toLowerCase());
    const localMatch = LOCAL_PHOTO_MATCHES.find((m) => m.match.test(name));

    const imageUrl =
      wikiRes?.thumbnail ||
      wdMatch?.image ||
      localMatch?.src ||
      '';

    const osmFacebook = item.extratags?.['contact:facebook'] || item.extratags?.facebook || '';
    const facebookUrl =
      osmFacebook ||
      localMatch?.fb ||
      `https://www.facebook.com/search/top?q=${encodeURIComponent(`${name} ${city}`)}`;

    const osmUrl =
      item.osm_type && item.osm_id
        ? `https://www.openstreetmap.org/${item.osm_type}/${item.osm_id}`
        : `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;

    spots.push({
      id: `osm-${key.replace(':', '-')}`,
      name,
      description: buildDescription(item, city, category, wikiRes?.extract),
      address: formatAddress(item, city),
      city,
      latitude: lat,
      longitude: lon,
      category,
      carrying_capacity: 0,
      image_url: imageUrl,
      facebook_url: facebookUrl,
      search_count: 0,
      status: 'active',
      created_by: 'OpenStreetMap API',
      created_at: now,
      updated_at: now,
      today_visits: 0,
      total_visits: 0,
      avg_rating: 0,
      feedback_count: 0,
      qr_token: null,
      access_link: null,
      source: 'openstreetmap',
      osm_url: osmUrl,
      website: item.extratags?.website || item.extratags?.['contact:website'] || '',
      opening_hours: item.extratags?.opening_hours || '',
      phone: item.extratags?.phone || item.extratags?.['contact:phone'] || '',
      wikipedia_url: wikiRes?.url || wdMatch?.article || '',
    });
  }

  // Merge any Wikidata landmarks inside the 3 cities that weren't already matched by Nominatim
  for (const w of wikidataItems) {
    if (isExcludedPoi(w.name, 'wikidata', w.typeLabel)) continue;
    const city = assignCityForPoint(w.lat, w.lon, undefined, w.name, bordersByCity);
    if (!city) continue;
    const sig = `${city}:${w.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    if (seenSpotSignatures.has(sig)) continue;
    seenSpotSignatures.add(sig);

    const category = mapOsmToCategory('wikidata', w.typeLabel.toLowerCase(), w.name);
    const localMatch = LOCAL_PHOTO_MATCHES.find((m) => m.match.test(w.name));

    spots.push({
      id: `wd-${w.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: w.name,
      description: w.desc ? `${w.desc} (${city}).` : `Mapped cultural/natural landmark in ${city} via Wikidata.`,
      address: city,
      city,
      latitude: w.lat,
      longitude: w.lon,
      category,
      carrying_capacity: 0,
      image_url: w.image || localMatch?.src || '',
      facebook_url: localMatch?.fb || `https://www.facebook.com/search/top?q=${encodeURIComponent(`${w.name} ${city}`)}`,
      search_count: 0,
      status: 'active',
      created_by: 'Wikidata API',
      created_at: now,
      updated_at: now,
      today_visits: 0,
      total_visits: 0,
      avg_rating: 0,
      feedback_count: 0,
      qr_token: null,
      access_link: null,
      source: 'openstreetmap',
      osm_url: `https://www.openstreetmap.org/?mlat=${w.lat}&mlon=${w.lon}#map=16/${w.lat}/${w.lon}`,
      wikipedia_url: w.article || '',
    });
  }

  spots.sort((a, b) => {
    const aHasImg = a.image_url ? 0 : 1;
    const bHasImg = b.image_url ? 0 : 1;
    if (aHasImg !== bHasImg) return aHasImg - bHasImg;
    return a.city.localeCompare(b.city) || a.name.localeCompare(b.name);
  });

  // Map nearby hotels/establishments from OpenStreetMap Nominatim
  const establishments: EstablishmentMarker[] = [];
  for (const [key, item] of rawEstablishments.entries()) {
    const name = (item.name || '').trim();
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    if (!name || Number.isNaN(lat) || Number.isNaN(lon)) continue;
    const city = assignCityForPoint(lat, lon, item.address, name, bordersByCity);
    if (!city) continue;
    establishments.push({
      id: `osm-est-${key.replace(':', '-')}`,
      name,
      type: 'Hotel / Lodging',
      city,
      latitude: lat,
      longitude: lon,
      address: formatAddress(item, city),
    });
  }

  return {
    spots,
    establishments,
    borders,
    source: 'OpenStreetMap Overpass + Wikidata + Wikipedia REST APIs',
    fetched_at: now,
  };
}

function readDiskCache(): OsmExplorerPayload | null {
  try {
    if (!fs.existsSync(TMP_CACHE_PATH)) return null;
    const raw = fs.readFileSync(TMP_CACHE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as { payload: OsmExplorerPayload; expiresAt: number };
    if (parsed?.payload?.spots?.length > 0 && Date.now() < parsed.expiresAt) {
      memCache = parsed;
      return parsed.payload;
    }
  } catch {
    // ignore invalid cache
  }
  return null;
}

function writeDiskCache(payload: OsmExplorerPayload) {
  try {
    const record = { payload, expiresAt: Date.now() + CACHE_TTL_MS };
    memCache = record;
    fs.writeFileSync(TMP_CACHE_PATH, JSON.stringify(record), 'utf-8');
  } catch {
    // ignore disk cache write failure
  }
}

export async function getPublicOsmExplorerData(forceRefresh = false): Promise<OsmExplorerPayload> {
  if (!forceRefresh) {
    if (memCache && Date.now() < memCache.expiresAt && memCache.payload.spots.length > 0) {
      return memCache.payload;
    }
    const disk = readDiskCache();
    if (disk) return disk;
  }

  if (!inFlightFetch) {
    inFlightFetch = fetchLiveOsmExplorerData()
      .then((payload) => {
        if (payload.spots.length > 0) {
          writeDiskCache(payload);
        }
        return payload;
      })
      .finally(() => {
        inFlightFetch = null;
      });
  }

  return inFlightFetch;
}

export function warmPublicOsmCache() {
  getPublicOsmExplorerData(false).catch(() => {
    // non-fatal background warm-up
  });
}
