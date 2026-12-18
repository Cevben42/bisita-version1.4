import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { GeoJsonFeatureCollection, LguCity, RecommendationItem, ReportType, SpotCategory, SurveyQuestion } from '../types/bisita';

export interface StoredUser {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  role: 'admin' | 'lgu_personnel' | 'tourist';
  full_name: string;
  lgu_office: string;
  assigned_lgu: LguCity | 'All';
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

export interface StoredSpot {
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
  survey_views: number;
  status: 'active' | 'inactive';
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface StoredEstablishment {
  id: string;
  name: string;
  type: string;
  city: LguCity;
  latitude: number;
  longitude: number;
  address: string;
}

export interface StoredQrCode {
  id: string;
  tourist_spot_id: string;
  qr_data: string;
  access_link: string;
  generated_at: string;
}

export interface StoredSurvey {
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

export interface StoredFeedback {
  id: string;
  tourist_id: string | null;
  tourist_spot_id: string;
  survey_id: string;
  qr_code_id: string | null;
  tourist_name: string;
  age: number | null;
  nationality: string;
  detected_location: string;
  rating: number;
  comment: string;
  custom_answers: Record<string, string>;
  action_status: 'pending' | 'acknowledged' | 'resolved';
  submitted_at: string;
}

export interface StoredGisLayer {
  id: string;
  name: string;
  city: LguCity | 'All';
  layer_type: string;
  geometry_data: GeoJsonFeatureCollection;
  color: string;
  visible: boolean;
  managed_by: string;
  updated_at: string;
}

export interface StoredGisMapData {
  id: string;
  layer_id: string;
  features: unknown[];
  data_source: string;
  recorded_at: string;
}

export interface StoredStatistic {
  id: string;
  tourist_spot_id: string;
  visit_count: number;
  avg_rating: number;
  stat_date: string;
}

export interface StoredReport {
  id: string;
  generated_by: string;
  title: string;
  city_filter: LguCity;
  date_range: string;
  report_type: ReportType;
  visualization_type: 'heatmap' | 'dashboard' | 'chart';
  report_data: unknown;
  generated_at: string;
}

export interface BisitaDatabaseState {
  users: StoredUser[];
  spots: StoredSpot[];
  establishments: StoredEstablishment[];
  qrCodes: StoredQrCode[];
  surveys: StoredSurvey[];
  feedbacks: StoredFeedback[];
  gisLayers: StoredGisLayer[];
  gisMapData: StoredGisMapData[];
  statistics: StoredStatistic[];
  reports: StoredReport[];
}

const IS_VERCEL = Boolean(process.env.VERCEL);

function getStoreFilePath(): string {
  return IS_VERCEL ? path.join(os.tmpdir(), 'bisita_data.json') : path.resolve(process.cwd(), 'bisita_data.json');
}

const SEED_STAT_BASELINES: Record<string, { baseDaily: number; baseRating: number }> = {
  'ilg-01': { baseDaily: 190, baseRating: 4.8 },
  'ilg-02': { baseDaily: 228, baseRating: 4.9 },
  'ilg-03': { baseDaily: 112, baseRating: 4.5 },
  'ilg-04': { baseDaily: 165, baseRating: 4.3 },
  'ilg-05': { baseDaily: 42, baseRating: 4.6 },
  'ilg-06': { baseDaily: 240, baseRating: 4.1 },
  'ilg-07': { baseDaily: 68, baseRating: 4.7 },
  'ilg-08': { baseDaily: 24, baseRating: 3.1 },
  'ilg-09': { baseDaily: 18, baseRating: 4.4 },
  'ilg-10': { baseDaily: 22, baseRating: 3.4 },
  'cdo-01': { baseDaily: 198, baseRating: 4.9 },
  'cdo-02': { baseDaily: 154, baseRating: 4.7 },
  'cdo-03': { baseDaily: 128, baseRating: 4.4 },
  'cdo-04': { baseDaily: 92, baseRating: 4.3 },
  'cdo-05': { baseDaily: 215, baseRating: 4.2 },
  'cdo-06': { baseDaily: 310, baseRating: 3.9 },
  'cdo-07': { baseDaily: 36, baseRating: 3.2 },
  'cdo-08': { baseDaily: 245, baseRating: 4.8 },
  'cdo-09': { baseDaily: 285, baseRating: 4.6 },
  'cdo-10': { baseDaily: 19, baseRating: 3.3 },
  'tgb-01': { baseDaily: 225, baseRating: 4.8 },
  'tgb-02': { baseDaily: 156, baseRating: 4.9 },
  'tgb-03': { baseDaily: 430, baseRating: 4.9 },
  'tgb-04': { baseDaily: 118, baseRating: 4.5 },
  'tgb-05': { baseDaily: 174, baseRating: 4.6 },
  'tgb-06': { baseDaily: 142, baseRating: 4.2 },
  'tgb-07': { baseDaily: 88, baseRating: 3.3 },
  'tgb-08': { baseDaily: 21, baseRating: 4.4 },
  'tgb-09': { baseDaily: 135, baseRating: 4.7 },
  'tgb-10': { baseDaily: 38, baseRating: 3.1 },
};

const SPOT_MEDIA_MAP: Record<string, { img: string; fb: string }> = {
  'ilg-01': { img: '/assets/aistudio/maria_cristina_falls_32a9d494.jpg', fb: 'https://www.facebook.com/MariaCristinaFallsIligan' },
  'ilg-02': { img: '/assets/aistudio/tinago_falls_9289ad68.jpg', fb: 'https://www.facebook.com/TinagoFallsIliganCity' },
  'ilg-03': { img: '/assets/aistudio/mimbalot_falls_c29dff8f.jpeg', fb: 'https://www.facebook.com/MimbalutFallsIligan' },
  'ilg-04': { img: '/assets/aistudio/timoga_cold_springs_862224e5.jpeg', fb: 'https://www.facebook.com/TimogaColdSpringsIligan' },
  'ilg-05': { img: '/assets/aistudio/dodiongan_falls_7fa98de1.jpeg', fb: 'https://www.facebook.com/DodionganFallsIligan' },
  'ilg-06': { img: '/assets/aistudio/paseo_de_santiago_1a1ea979.jpeg', fb: 'https://www.facebook.com/PaseoDeSantiagoIligan' },
  'ilg-07': { img: '/assets/aistudio/mount_agad_agad_f5246e9d.jpeg', fb: 'https://www.facebook.com/MountAgadAgadIligan' },
  'ilg-08': { img: '/assets/aistudio/macaraeg_macapagal_ancestral_house_9815d3b9.jpeg', fb: 'https://www.facebook.com/MacaraegMacapagalAncestralHouse' },
  'ilg-09': { img: '/assets/aistudio/sikyop_underground_river_90253376.jpeg', fb: 'https://www.facebook.com/SikyopIligan' },
  'ilg-10': { img: '/assets/aistudio/hindang_cave_and_falls_b0f13504.jpeg', fb: 'https://www.facebook.com/HindangCaveAndFalls' },
  'cdo-01': { img: '/assets/aistudio/cdo_whitewater_rafting_e2bbd14e.jpeg', fb: 'https://www.facebook.com/CDOWhitewaterRafting' },
  'cdo-02': { img: '/assets/aistudio/mapawa_nature_park_aa947a93.jpeg', fb: 'https://www.facebook.com/MapawaNaturePark' },
  'cdo-03': { img: '/assets/aistudio/gardens_of_malasag_7fc9251b.jpg', fb: 'https://www.facebook.com/GardensOfMalasagEcoTourismVillage' },
  'cdo-04': { img: '/assets/aistudio/macahambus_cave_and_gorge_675b7ca9.jpeg', fb: 'https://www.facebook.com/MacahambusAdventurePark' },
  'cdo-05': { img: '/assets/aistudio/gaston_park_8288d9d0.jpeg', fb: 'https://www.facebook.com/GastonParkCDO' },
  'cdo-06': { img: '/assets/aistudio/plaza_divisoria_98479d7c.jpeg', fb: 'https://www.facebook.com/PlazaDivisoriaCDO' },
  'cdo-07': { img: '/assets/aistudio/museum_of_three_cultures_1d58bc11.jpeg', fb: 'https://www.facebook.com/MuseumOfThreeCultures' },
  'cdo-08': { img: '/assets/aistudio/st_augustine_cathedral_d68e08da.jpeg', fb: 'https://www.facebook.com/StAugustineMetropolitanCathedralCDO' },
  'cdo-09': { img: '/assets/aistudio/amaya_view_bc3d993b.jpeg', fb: 'https://www.facebook.com/AmayaViewCDO' },
  'cdo-10': { img: '/assets/aistudio/macarthur_marker_f2a7e780.jpeg', fb: 'https://www.facebook.com/CDOHeritageTourism' },
  'tgb-01': { img: '/assets/aistudio/hoyohoy_stone_chapel_c3cc19a6.jpeg', fb: 'https://www.facebook.com/HoyohoyHighlandStoneChapel' },
  'tgb-02': { img: '/assets/aistudio/belvedere_hoyohoy_viewdeck_ce66d758.jpeg', fb: 'https://www.facebook.com/BelvedereHoyohoyViewDeck' },
  'tgb-03': { img: '/assets/aistudio/tangub_christmas_symbols_festival_8cfba234.jpeg', fb: 'https://www.facebook.com/TangubCityChristmasSymbolsFestival' },
  'tgb-04': { img: '/assets/aistudio/becks_encantadia_flower_farm_54672445.jpeg', fb: 'https://www.facebook.com/BecksEncantadiaFlowerFarm' },
  'tgb-05': { img: '/assets/aistudio/asenso_global_gardens_1e688cf9.jpeg', fb: 'https://www.facebook.com/AsensoGlobalGardensTangub' },
  'tgb-06': { img: '/assets/aistudio/tangub_city_park_7c84e88e.jpeg', fb: 'https://www.facebook.com/TangubCityTourism' },
  'tgb-07': { img: '/assets/aistudio/maloro_beach_cb608566.jpeg', fb: 'https://www.facebook.com/MaloroBeachTangub' },
  'tgb-08': { img: '/assets/aistudio/horseshoe_lake_a1dbc2e9.jpeg', fb: 'https://www.facebook.com/TangubEcoTourism' },
  'tgb-09': { img: '/assets/aistudio/roma_localita_de_montagna_aebdc3a9.jpeg', fb: 'https://www.facebook.com/RomaLocalitaDeMontagna' },
  'tgb-10': { img: '/assets/aistudio/villa_roberta_gardens_resort_50b4ef71.jpeg', fb: 'https://www.facebook.com/VillaRobertaGardensResort' },
};

const ILIGAN_ACTUAL_BORDER: number[][] = [[124.1097,8.327],[124.1386,8.302],[124.1669,8.1891],[124.1653,8.1813],[124.1686,8.1722],[124.1718,8.1674],[124.175,8.1679],[124.1748,8.164],[124.1906,8.1595],[124.1911,8.1567],[124.1954,8.1577],[124.1992,8.1505],[124.2031,8.1556],[124.1997,8.1616],[124.1993,8.1733],[124.1946,8.1751],[124.197,8.1796],[124.2129,8.1787],[124.2129,8.1683],[124.2606,8.1683],[124.2675,8.1751],[124.2743,8.1683],[124.2814,8.1683],[124.3368,8.2183],[124.3439,8.2191],[124.3484,8.2106],[124.3458,8.2085],[124.3485,8.2069],[124.3454,8.196],[124.357,8.1906],[124.3638,8.179],[124.3625,8.1664],[124.3693,8.1582],[124.3673,8.1448],[124.3728,8.1349],[124.3733,8.1269],[124.3682,8.1237],[124.5276,8.0982],[124.5371,8.0903],[124.5393,8.0843],[124.5361,8.0827],[124.5427,8.0727],[124.5737,8.0867],[124.5705,8.0875],[124.5665,8.1046],[124.5601,8.1091],[124.5607,8.1208],[124.5551,8.1259],[124.5571,8.133],[124.5542,8.1388],[124.5568,8.1409],[124.5524,8.1441],[124.5634,8.1506],[124.564,8.1556],[124.567,8.1552],[124.5643,8.1583],[124.5701,8.1634],[124.572,8.174],[124.5794,8.1816],[124.5772,8.1854],[124.5715,8.1865],[124.5734,8.1924],[124.5771,8.1888],[124.5777,8.1924],[124.5706,8.1964],[124.5722,8.2065],[124.5662,8.2033],[124.5664,8.2087],[124.5716,8.2143],[124.5646,8.2204],[124.5654,8.2276],[124.5718,8.2305],[124.5722,8.2378],[124.5813,8.2518],[124.4962,8.3033],[124.4581,8.3092],[124.4484,8.3162],[124.2655,8.3162],[124.2466,8.323],[124.1097,8.327]];
const CDO_ACTUAL_BORDER: number[][] = [[124.4472,8.3213],[124.4484,8.3162],[124.4581,8.3092],[124.4962,8.3033],[124.5826,8.252],[124.5796,8.2608],[124.5854,8.2621],[124.5841,8.2697],[124.5882,8.2762],[124.5827,8.2778],[124.5864,8.2849],[124.5813,8.293],[124.5834,8.2949],[124.5865,8.2894],[124.5939,8.2889],[124.5948,8.3035],[124.598,8.305],[124.6025,8.3018],[124.6071,8.305],[124.6014,8.3116],[124.6061,8.3283],[124.6019,8.3291],[124.6041,8.3346],[124.6008,8.336],[124.6008,8.3407],[124.6099,8.3455],[124.6064,8.3502],[124.6074,8.3616],[124.6145,8.3621],[124.6175,8.3663],[124.6112,8.3699],[124.6135,8.3738],[124.6106,8.3793],[124.6135,8.3984],[124.6163,8.4017],[124.6234,8.4004],[124.6233,8.4047],[124.6191,8.4073],[124.6222,8.4125],[124.6181,8.4217],[124.6281,8.4181],[124.7765,8.422],[124.7919,8.4255],[124.794,8.429],[124.7898,8.4312],[124.792,8.4444],[124.7879,8.4462],[124.789,8.46],[124.7826,8.4721],[124.7967,8.5017],[124.7962,8.5075],[124.7885,8.5134],[124.7762,8.5121],[124.7725,8.5143],[124.7626,8.5086],[124.7561,8.5133],[124.7309,8.5108],[124.7058,8.5166],[124.662,8.6039],[124.6291,8.6294],[124.6125,8.5963],[124.6092,8.5764],[124.6124,8.5162],[124.6045,8.5036],[124.593,8.5045],[124.5903,8.4983],[124.5828,8.5005],[124.5712,8.4863],[124.5741,8.4781],[124.5684,8.4743],[124.5705,8.4705],[124.5663,8.4697],[124.5634,8.4593],[124.5585,8.4568],[124.5589,8.4455],[124.549,8.4308],[124.5571,8.4131],[124.5503,8.4091],[124.5463,8.4142],[124.5435,8.4045],[124.5371,8.4016],[124.5355,8.4089],[124.53,8.4052],[124.5216,8.4083],[124.5223,8.3977],[124.5068,8.3887],[124.5138,8.3804],[124.5078,8.3805],[124.5062,8.3771],[124.5001,8.3813],[124.4943,8.3749],[124.5017,8.3755],[124.5003,8.3687],[124.4934,8.3662],[124.5002,8.3579],[124.4901,8.3603],[124.486,8.3552],[124.4905,8.355],[124.4876,8.3485],[124.4839,8.3532],[124.483,8.3454],[124.4796,8.3475],[124.477,8.3448],[124.477,8.3491],[124.4711,8.3412],[124.4705,8.3453],[124.4646,8.3482],[124.4644,8.3422],[124.4609,8.3429],[124.4615,8.3399],[124.4557,8.3376],[124.4601,8.3339],[124.4568,8.3284],[124.4601,8.3242],[124.4556,8.3247],[124.4549,8.3202],[124.4472,8.3213]];
const TANGUB_ACTUAL_BORDER: number[][] = [[123.6265,8.1587],[123.6352,8.1114],[123.6351,8.1007],[123.6372,8.0957],[123.6372,8.0929],[123.6358,8.0893],[123.6366,8.0822],[123.6355,8.0806],[123.6365,8.0767],[123.6359,8.0758],[123.6374,8.0742],[123.6372,8.0714],[123.6403,8.0724],[123.6404,8.0713],[123.6412,8.071],[123.6395,8.0692],[123.6411,8.0686],[123.6395,8.0677],[123.6401,8.0658],[123.6396,8.0639],[123.6412,8.0635],[123.6399,8.0621],[123.6397,8.0606],[123.6408,8.0558],[123.6426,8.0543],[123.6405,8.0529],[123.642,8.0511],[123.6392,8.0505],[123.6403,8.0493],[123.6394,8.0484],[123.6407,8.047],[123.6403,8.0453],[123.6418,8.0433],[123.6427,8.045],[123.6436,8.0448],[123.6459,8.0428],[123.6458,8.0417],[123.6473,8.0419],[123.6495,8.0401],[123.6505,8.0378],[123.6524,8.0373],[123.6539,8.0352],[123.6569,8.0344],[123.6599,8.0359],[123.6624,8.0356],[123.6664,8.0326],[123.6931,8.0067],[123.6962,8.0097],[123.7029,8.0133],[123.7298,8.0211],[123.7356,8.0233],[123.7419,8.027],[123.7617,8.0416],[123.7748,8.0536],[123.7858,8.0658],[123.7724,8.074],[123.7713,8.0783],[123.768,8.0843],[123.7671,8.0883],[123.7636,8.09],[123.761,8.0958],[123.7545,8.1],[123.747,8.1092],[123.7422,8.1175],[123.7393,8.1195],[123.7372,8.1237],[123.7364,8.1285],[123.7323,8.1336],[123.7276,8.139],[123.7184,8.1431],[123.7104,8.1523],[123.7082,8.1533],[123.707,8.1552],[123.7075,8.1576],[123.7066,8.1626],[123.703,8.1622],[123.7023,8.1638],[123.7004,8.1638],[123.7001,8.1652],[123.6977,8.1658],[123.6972,8.1666],[123.695,8.1652],[123.6923,8.1673],[123.6902,8.1677],[123.6892,8.1691],[123.6868,8.1693],[123.6857,8.1683],[123.6774,8.1689],[123.6745,8.1704],[123.6729,8.1702],[123.6715,8.1718],[123.6697,8.1716],[123.6666,8.173],[123.6613,8.1715],[123.646,8.1714],[123.6462,8.1589],[123.6265,8.1587]];

function daysAgoIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function buildBorderGeoJson(label: string, ring: number[][]): GeoJsonFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: label },
        geometry: { type: 'Polygon', coordinates: [ring] },
      },
    ],
  };
}

export function defaultSurveyQuestions(): SurveyQuestion[] {
  return [
    {
      id: 'q-purpose',
      label: 'Primary Purpose of Visit',
      type: 'select',
      options: ['Leisure & Sightseeing', 'Adventure & Trekking', 'Family Outing', 'Educational / Heritage', 'Pilgrimage'],
      required: true,
      enabled: true,
    },
    {
      id: 'q-staff-friendliness',
      label: 'Staff & Local Guide Friendliness',
      type: 'select',
      options: ['Very Friendly & Helpful', 'Courteous', 'Needs Improvement', 'No Staff Encountered'],
      required: true,
      enabled: true,
    },
    {
      id: 'q-cleanliness',
      label: 'Site Cleanliness & Signage Rating',
      type: 'select',
      options: ['Excellent', 'Good', 'Fair', 'Needs Improvement'],
      required: true,
      enabled: true,
    },
    {
      id: 'q-safety',
      label: 'Safety, Trails & Crowd Management',
      type: 'select',
      options: ['Very Safe & Well-Managed', 'Safe', 'Crowded / Needs Marshals', 'Needs Safety Upgrades'],
      required: false,
      enabled: true,
    },
    {
      id: 'q-accessibility',
      label: 'Transportation & Road Accessibility',
      type: 'select',
      options: ['Easy to Reach', 'Moderate', 'Difficult Access / Poor Signage'],
      required: false,
      enabled: true,
    },
    {
      id: 'q-facilities',
      label: 'Facilities & Amenities Satisfaction',
      type: 'select',
      options: ['Complete & Well-Maintained', 'Adequate', 'Lacking / Needs Repair'],
      required: false,
      enabled: true,
    },
  ];
}

let state: BisitaDatabaseState | null = null;

function createSeedState(): BisitaDatabaseState {
  const now = new Date().toISOString();
  const adminHash = bcrypt.hashSync('admin123', 10);
  const staffHash = bcrypt.hashSync('bisita123', 10);

  const users: StoredUser[] = [
    {
      id: 'usr-admin-01',
      username: 'admin',
      email: 'admin@bisita.lgu.gov.ph',
      password_hash: adminHash,
      role: 'admin',
      full_name: 'John Personnel (Admin)',
      lgu_office: 'Regional SDSS Administration',
      assigned_lgu: 'All',
      status: 'active',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'usr-john-iligan',
      username: 'john_iligan',
      email: 'john.iligan@bisita.lgu.gov.ph',
      password_hash: staffHash,
      role: 'lgu_personnel',
      full_name: 'John Personnel',
      lgu_office: 'Iligan City Tourism Office',
      assigned_lgu: 'Iligan City',
      status: 'active',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'usr-john-cdo',
      username: 'john_cdo',
      email: 'john.cdo@bisita.lgu.gov.ph',
      password_hash: staffHash,
      role: 'lgu_personnel',
      full_name: 'John Personnel',
      lgu_office: 'Cagayan de Oro City Tourism Office',
      assigned_lgu: 'Cagayan De Oro City',
      status: 'active',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'usr-john-tangub',
      username: 'john_tangub',
      email: 'john.tangub@bisita.lgu.gov.ph',
      password_hash: staffHash,
      role: 'lgu_personnel',
      full_name: 'John Personnel',
      lgu_office: 'Tangub City Tourism Office',
      assigned_lgu: 'Tangub City',
      status: 'active',
      created_at: now,
      updated_at: now,
    },
  ];

  const defaultInstruction =
    'Your device GPS automatically detects the nearest tourist destination. You may change the spot below before submitting.';

  const surveys: StoredSurvey[] = [
    {
      id: 'srv-iligan',
      lgu_city: 'Iligan City',
      title: 'Iligan City Tourist Experience & Spatial Check-In Survey',
      instructions: defaultInstruction,
      require_age: false,
      require_nationality: true,
      enable_gps_autofill: true,
      questions: defaultSurveyQuestions(),
      created_by: 'usr-john-iligan',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'srv-cdo',
      lgu_city: 'Cagayan De Oro City',
      title: 'Cagayan de Oro City Visitor Feedback & Spatial Check-In Survey',
      instructions: defaultInstruction,
      require_age: false,
      require_nationality: true,
      enable_gps_autofill: true,
      questions: defaultSurveyQuestions(),
      created_by: 'usr-john-cdo',
      created_at: now,
      updated_at: now,
    },
    {
      id: 'srv-tangub',
      lgu_city: 'Tangub City',
      title: 'Tangub City Destination Survey & Spatial Check-In',
      instructions: defaultInstruction,
      require_age: false,
      require_nationality: true,
      enable_gps_autofill: true,
      questions: defaultSurveyQuestions(),
      created_by: 'usr-john-tangub',
      created_at: now,
      updated_at: now,
    },
  ];

  const rawSpots: Array<{
    id: string;
    name: string;
    city: LguCity;
    latitude: number;
    longitude: number;
    category: SpotCategory;
    address: string;
    description: string;
    capacity: number;
    searchCount: number;
    surveyViews: number;
  }> = [
    { id: 'ilg-01', name: 'Maria Cristina Falls', city: 'Iligan City', latitude: 8.1873, longitude: 124.1942, category: 'Waterfalls & Nature', address: 'Agus VI Hydroelectric Complex, Brgy. Ditucalan, Iligan City', description: 'Twin 98-meter cascade along the Agus River powering Mindanao hydroelectric turbines.', capacity: 300, searchCount: 412, surveyViews: 260 },
    { id: 'ilg-02', name: 'Tinago Falls', city: 'Iligan City', latitude: 8.1602, longitude: 124.1869, category: 'Waterfalls & Nature', address: 'Brgy. Ditucalan, Iligan City', description: 'Hidden canyon waterfall reached via 500 stone steps into a deep turquoise lagoon.', capacity: 240, searchCount: 530, surveyViews: 310 },
    { id: 'ilg-03', name: 'Mimbalut Falls', city: 'Iligan City', latitude: 8.1768, longitude: 124.1725, category: 'Waterfalls & Nature', address: 'Brgy. Buru-un, Iligan City', description: 'Multi-tiered waterfall inside Iligan Paradise Resort with family-friendly viewing decks.', capacity: 220, searchCount: 198, surveyViews: 140 },
    { id: 'ilg-04', name: 'Timoga Cold Springs', city: 'Iligan City', latitude: 8.1947, longitude: 124.1652, category: 'Springs & Beaches', address: 'National Highway, Brgy. Buru-un, Iligan City', description: 'Continuous-flow highland spring pools situated along the western coastal corridor.', capacity: 380, searchCount: 245, surveyViews: 175 },
    { id: 'ilg-05', name: 'Dodiongan Falls', city: 'Iligan City', latitude: 8.2738, longitude: 124.3005, category: 'Waterfalls & Nature', address: 'Brgy. Bonbonon, Iligan City', description: '20-meter wing-shaped waterfall tucked in northern rural barangay woodlands.', capacity: 150, searchCount: 84, surveyViews: 60 },
    { id: 'ilg-06', name: 'Paseo de Santiago', city: 'Iligan City', latitude: 8.2412, longitude: 124.2485, category: 'Parks & Gardens', address: 'Brgy. Santiago, Iligan City', description: 'Waterfront baywalk promenade overlooking Iligan Bay with evening food stalls.', capacity: 450, searchCount: 310, surveyViews: 210 },
    { id: 'ilg-07', name: 'Mount Agad-Agad', city: 'Iligan City', latitude: 8.2106, longitude: 124.2734, category: 'Adventure & Viewpoint', address: 'Brgy. Pugaan, Iligan City', description: 'Accessible highland ridge offering panoramic sunset views over Iligan Bay.', capacity: 140, searchCount: 152, surveyViews: 90 },
    { id: 'ilg-08', name: 'Macaraeg-Macapagal Ancestral House', city: 'Iligan City', latitude: 8.1987, longitude: 124.2129, category: 'Heritage & Religious', address: 'Brgy. Timoga, Iligan City', description: 'Preserved presidential heritage residence highlighting Mindanao civic history.', capacity: 120, searchCount: 44, surveyViews: 42 },
    { id: 'ilg-09', name: 'Sikyop Underground River', city: 'Iligan City', latitude: 8.2345, longitude: 124.3422, category: 'Caves & Gorges', address: 'Brgy. Rogongon, Iligan City', description: 'Subterranean river cave system surrounded by rugged limestone karst valleys.', capacity: 110, searchCount: 38, surveyViews: 28 },
    { id: 'ilg-10', name: 'Hindang Cave and Falls', city: 'Iligan City', latitude: 8.2422, longitude: 124.3168, category: 'Caves & Gorges', address: 'Brgy. Hindang, Iligan City', description: 'Limestone cave chambers paired with cascading forest waterfalls.', capacity: 120, searchCount: 41, surveyViews: 30 },
    { id: 'cdo-01', name: 'Cagayan de Oro River Whitewater Rafting', city: 'Cagayan De Oro City', latitude: 8.4472, longitude: 124.6425, category: 'Adventure & Viewpoint', address: 'Mambuaya – Macahambus River Corridor, Cagayan de Oro', description: 'Premier Grade II-IV whitewater rafting stretch along the Cagayan de Oro River.', capacity: 220, searchCount: 490, surveyViews: 280 },
    { id: 'cdo-02', name: 'Mapawa Nature Park', city: 'Cagayan De Oro City', latitude: 8.4046, longitude: 124.6968, category: 'Waterfalls & Nature', address: 'Brgy. Cugman, Cagayan de Oro City', description: '2,500-hectare forested eco-park featuring canyoneering waterfalls and horseback trails.', capacity: 260, searchCount: 280, surveyViews: 170 },
    { id: 'cdo-03', name: 'Gardens of Malasag Eco-Tourism Village', city: 'Cagayan De Oro City', latitude: 8.4368, longitude: 124.6825, category: 'Parks & Gardens', address: 'Malasag Hill, Brgy. Cugman, Cagayan de Oro City', description: 'Hilltop botanical village showcasing indigenous Mindanao architecture and Macajalar Bay views.', capacity: 300, searchCount: 210, surveyViews: 135 },
    { id: 'cdo-04', name: 'Macahambus Cave and Gorge', city: 'Cagayan De Oro City', latitude: 8.3964, longitude: 124.6305, category: 'Caves & Gorges', address: 'Brgy. Bayanga, Cagayan de Oro City', description: 'Historic limestone cave and dramatic canyon overlooking the Cagayan River.', capacity: 180, searchCount: 164, surveyViews: 96 },
    { id: 'cdo-05', name: 'Gaston Park', city: 'Cagayan De Oro City', latitude: 8.4773, longitude: 124.6425, category: 'Parks & Gardens', address: 'Poblacion, Cagayan de Oro City', description: 'Historic circular civic park beside St. Augustine Cathedral featuring musical fountains.', capacity: 400, searchCount: 230, surveyViews: 145 },
    { id: 'cdo-06', name: 'Plaza Divisoria (Golden Friendship Park)', city: 'Cagayan De Oro City', latitude: 8.4765, longitude: 124.6458, category: 'Parks & Gardens', address: 'Divisoria, Cagayan de Oro City', description: 'Central heritage promenade lined with monuments and weekend night markets.', capacity: 500, searchCount: 270, surveyViews: 190 },
    { id: 'cdo-07', name: 'Museum of Three Cultures', city: 'Cagayan De Oro City', latitude: 8.4795, longitude: 124.6512, category: 'Heritage & Religious', address: 'Capitol University Campus, Corrales Ext., Cagayan de Oro', description: 'Ethnographic museum preserving lowland Christian, Maranao/Maguindanao, and Lumad heritage.', capacity: 140, searchCount: 52, surveyViews: 44 },
    { id: 'cdo-08', name: 'St. Augustine Metropolitan Cathedral', city: 'Cagayan De Oro City', latitude: 8.4768, longitude: 124.6416, category: 'Heritage & Religious', address: 'Fernandez St., Cagayan de Oro City', description: 'Iconic Gothic-inspired cathedral anchoring the city historic core since 1946.', capacity: 450, searchCount: 295, surveyViews: 175 },
    { id: 'cdo-09', name: 'Amaya View', city: 'Cagayan De Oro City', latitude: 8.4265, longitude: 124.6238, category: 'Adventure & Viewpoint', address: 'Indahag Hills, Cagayan de Oro City', description: 'Highland adventure deck featuring paragliding launches, Noahs Ark replica, and infinity views.', capacity: 320, searchCount: 410, surveyViews: 240 },
    { id: 'cdo-10', name: 'MacArthur Marker', city: 'Cagayan De Oro City', latitude: 8.5042, longitude: 124.6578, category: 'Heritage & Religious', address: 'Macabalan Wharf, Cagayan de Oro City', description: 'WWII coastal monument commemorating Gen. Douglas MacArthur departure pier in 1942.', capacity: 150, searchCount: 34, surveyViews: 25 },
    { id: 'tgb-01', name: 'Hoyohoy Highland Stone Chapel Adventure Park', city: 'Tangub City', latitude: 8.1338, longitude: 123.7024, category: 'Adventure & Viewpoint', address: 'Brgy. Hoyohoy, Tangub City, Misamis Occidental', description: 'Mountain ridge stone chapel and zipline park nestled on the slopes of Mt. Malindang.', capacity: 260, searchCount: 390, surveyViews: 230 },
    { id: 'tgb-02', name: 'Belvedere (Hoyohoy View Deck)', city: 'Tangub City', latitude: 8.1382, longitude: 123.6986, category: 'Adventure & Viewpoint', address: 'Mt. Malindang Ridge, Brgy. Hoyohoy, Tangub City', description: 'Panoramic highland observatory looking out across Panguil Bay and Lanao coastal plains.', capacity: 180, searchCount: 285, surveyViews: 170 },
    { id: 'tgb-03', name: 'Tangub City Christmas Symbols Festival', city: 'Tangub City', latitude: 8.0616, longitude: 123.7492, category: 'Parks & Gardens', address: 'City Hall Plaza, Tangub City', description: 'Signature illuminated architectural landmark complex celebrated as the Christmas Symbols Capital.', capacity: 500, searchCount: 540, surveyViews: 315 },
    { id: 'tgb-04', name: "Beck's Encantadia Flower Farm", city: 'Tangub City', latitude: 8.1175, longitude: 123.7195, category: 'Parks & Gardens', address: 'Brgy. Kimat, Tangub City', description: 'Terraced highland ornamental flower gardens with cool mountain climate and photo walkways.', capacity: 200, searchCount: 185, surveyViews: 120 },
    { id: 'tgb-05', name: 'Asenso Global Gardens', city: 'Tangub City', latitude: 8.1288, longitude: 123.7094, category: 'Parks & Gardens', address: 'Brgy. Hoyohoy, Tangub City', description: 'Themed botanical terraces featuring replica world landmarks amid Mt. Malindang pine slopes.', capacity: 280, searchCount: 255, surveyViews: 165 },
    { id: 'tgb-06', name: 'Tangub City Park', city: 'Tangub City', latitude: 8.0622, longitude: 123.7478, category: 'Parks & Gardens', address: 'Poblacion, Tangub City', description: 'Central urban green square hosting civic festivals and family evening recreation.', capacity: 350, searchCount: 140, surveyViews: 95 },
    { id: 'tgb-07', name: 'Maloro Beach', city: 'Tangub City', latitude: 8.0558, longitude: 123.7634, category: 'Springs & Beaches', address: 'Brgy. Maloro, Tangub City', description: 'Calm Panguil Bay shoreline with mangrove boardwalks and coastal cottages.', capacity: 220, searchCount: 112, surveyViews: 84 },
    { id: 'tgb-08', name: 'Horseshoe Lake', city: 'Tangub City', latitude: 8.1125, longitude: 123.7335, category: 'Waterfalls & Nature', address: 'Brgy. Silanga, Tangub City', description: 'Crescent-shaped highland freshwater lake popular for quiet eco-walks and birdwatching.', capacity: 120, searchCount: 46, surveyViews: 32 },
    { id: 'tgb-09', name: 'Roma Localita de Montagna', city: 'Tangub City', latitude: 8.1312, longitude: 123.7068, category: 'Adventure & Viewpoint', address: 'Upper Hoyohoy, Tangub City', description: 'Italian-inspired mountain terrace cafe and panoramic ridge lookout.', capacity: 160, searchCount: 210, surveyViews: 128 },
    { id: 'tgb-10', name: 'Villa Roberta Gardens Resort', city: 'Tangub City', latitude: 8.0842, longitude: 123.7388, category: 'Springs & Beaches', address: 'Brgy. Isidro D. Tan, Tangub City', description: 'Garden resort pool complex and leisure pavilion along the lower Tangub valley.', capacity: 200, searchCount: 48, surveyViews: 36 },
  ];

  const spots: StoredSpot[] = [];
  const qrCodes: StoredQrCode[] = [];
  const statistics: StoredStatistic[] = [];

  for (const s of rawSpots) {
    const owner =
      s.city === 'Iligan City' ? 'usr-john-iligan' : s.city === 'Cagayan De Oro City' ? 'usr-john-cdo' : 'usr-john-tangub';
    const media = SPOT_MEDIA_MAP[s.id] || { img: '/assets/aistudio/maria_cristina_falls_32a9d494.jpg', fb: 'https://www.facebook.com' };
    spots.push({
      id: s.id,
      name: s.name,
      description: s.description,
      address: s.address,
      city: s.city,
      latitude: s.latitude,
      longitude: s.longitude,
      category: s.category,
      carrying_capacity: s.capacity,
      image_url: media.img,
      facebook_url: media.fb,
      search_count: s.searchCount,
      survey_views: s.surveyViews,
      status: 'active',
      created_by: owner,
      created_at: now,
      updated_at: now,
    });

    const token = `bisita-${s.id}`;
    qrCodes.push({
      id: `qr-${s.id}`,
      tourist_spot_id: s.id,
      qr_data: token,
      access_link: `/survey?survey=${token}`,
      generated_at: now,
    });
  }

  const establishments: StoredEstablishment[] = [
    { id: 'est-ilg-1', name: 'Iligan City Tourism Info Desk', type: 'Tourism Desk', city: 'Iligan City', latitude: 8.228, longitude: 124.245, address: 'Buhanginan Hills, City Hall, Iligan' },
    { id: 'est-ilg-2', name: 'Go Hotels Iligan', type: 'Hotel / Lodging', city: 'Iligan City', latitude: 8.234, longitude: 124.249, address: 'Roxas Ave, Iligan City' },
    { id: 'est-ilg-3', name: 'Iligan Southbound Integrated Terminal', type: 'Transport Hub', city: 'Iligan City', latitude: 8.211, longitude: 124.229, address: 'Camague, Iligan City' },
    { id: 'est-cdo-1', name: 'CDO Tourism Operations Center', type: 'Tourism Desk', city: 'Cagayan De Oro City', latitude: 8.477, longitude: 124.643, address: 'City Hall Complex, CDO' },
    { id: 'est-cdo-2', name: 'Limketkai Luxe Hotel', type: 'Hotel / Lodging', city: 'Cagayan De Oro City', latitude: 8.481, longitude: 124.656, address: 'Limketkai Center, CDO' },
    { id: 'est-cdo-3', name: 'Agora Integrated Bus Terminal', type: 'Transport Hub', city: 'Cagayan De Oro City', latitude: 8.487, longitude: 124.659, address: 'Lapasan, CDO' },
    { id: 'est-tgb-1', name: 'Tangub City Tourism & Cultural Hub', type: 'Tourism Desk', city: 'Tangub City', latitude: 8.062, longitude: 123.748, address: 'City Hall Complex, Tangub' },
    { id: 'est-tgb-2', name: 'Asenso Hoyohoy Highland Lodge', type: 'Hotel / Lodging', city: 'Tangub City', latitude: 8.132, longitude: 123.704, address: 'Brgy. Hoyohoy, Tangub' },
    { id: 'est-tgb-3', name: 'Tangub Central Transport Terminal', type: 'Transport Hub', city: 'Tangub City', latitude: 8.065, longitude: 123.744, address: 'Poblacion, Tangub' },
  ];

  const seedFeedback = [
    { spotId: 'ilg-02', name: 'Clarisse Mendoza', age: 24, nat: 'Filipino', loc: 'Iligan City (8.1602, 124.1869)', rating: 5, comment: 'Stunning canyon lagoon! Stairs get crowded at noon; additional rest benches would help.', status: 'pending' as const, daysAgo: 0 },
    { spotId: 'ilg-01', name: 'Daniel Reyes', age: 31, nat: 'Filipino', loc: 'Cagayan de Oro (8.1873, 124.1942)', rating: 5, comment: 'Smooth shuttle access and clear viewing deck signage.', status: 'resolved' as const, daysAgo: 1 },
    { spotId: 'ilg-08', name: 'Hannah Lim', age: 27, nat: 'Filipino', loc: 'Davao City (8.1987, 124.2129)', rating: 2, comment: 'Exterior facade needs repainting and more directional signage along the highway.', status: 'pending' as const, daysAgo: 1 },
    { spotId: 'ilg-10', name: 'Kevin Tan', age: 29, nat: 'Singaporean', loc: 'Brgy. Hindang (8.2422, 124.3168)', rating: 3, comment: 'Trail markers near the cave entrance were faded after rain.', status: 'acknowledged' as const, daysAgo: 2 },
    { spotId: 'cdo-01', name: 'Elena Morales', age: 26, nat: 'Filipino', loc: 'Mambuaya River (8.4472, 124.6425)', rating: 5, comment: 'World-class rapids and attentive safety marshals.', status: 'resolved' as const, daysAgo: 0 },
    { spotId: 'cdo-07', name: 'Liam OConnor', age: 35, nat: 'Australian', loc: 'Corrales Ext. (8.4795, 124.6512)', rating: 3, comment: 'Great artifacts, though gallery lighting and audio guides need maintenance.', status: 'pending' as const, daysAgo: 1 },
    { spotId: 'cdo-09', name: 'Bianca Navarro', age: 22, nat: 'Filipino', loc: 'Indahag Hills (8.4265, 124.6238)', rating: 5, comment: 'Awesome sunset deck! Parking queue slows down around 5 PM.', status: 'acknowledged' as const, daysAgo: 0 },
    { spotId: 'tgb-03', name: 'Patrick Gomez', age: 34, nat: 'Filipino', loc: 'Tangub Plaza (8.0616, 123.7492)', rating: 5, comment: 'Spectacular light installations; pedestrian lanes handled the evening crowd well.', status: 'resolved' as const, daysAgo: 0 },
    { spotId: 'tgb-07', name: 'Mae Villanueva', age: 28, nat: 'Filipino', loc: 'Brgy. Maloro (8.0558, 123.7634)', rating: 3, comment: 'Peaceful bay breeze, but beach cottages and restrooms need repair.', status: 'pending' as const, daysAgo: 1 },
    { spotId: 'tgb-10', name: 'Jerome Bautista', age: 40, nat: 'Filipino', loc: 'Brgy. Isidro D. Tan (8.0842, 123.7388)', rating: 3, comment: 'Poolside tiles and entrance signboard require upkeep.', status: 'pending' as const, daysAgo: 2 },
  ];

  const feedbacks: StoredFeedback[] = seedFeedback.map((f, i) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - f.daysAgo);
    dt.setHours(10 + i, 20, 0, 0);
    const srvId = f.spotId.startsWith('ilg') ? 'srv-iligan' : f.spotId.startsWith('cdo') ? 'srv-cdo' : 'srv-tangub';
    return {
      id: `fb-${i + 1}`,
      tourist_id: null,
      tourist_spot_id: f.spotId,
      survey_id: srvId,
      qr_code_id: `qr-${f.spotId}`,
      tourist_name: f.name,
      age: f.age,
      nationality: f.nat,
      detected_location: f.loc,
      rating: f.rating,
      comment: f.comment,
      custom_answers: {},
      action_status: f.status,
      submitted_at: dt.toISOString(),
    };
  });

  const rawLayers: Array<{
    id: string;
    name: string;
    city: LguCity;
    layer_type: string;
    color: string;
    source: string;
    geo: GeoJsonFeatureCollection;
  }> = [
    {
      id: 'lyr-ilg-border',
      name: 'Iligan City Locality Border',
      city: 'Iligan City',
      layer_type: 'locality_border',
      color: '#4C4335',
      source: 'OpenStreetMap / Iligan City GIS Boundary',
      geo: buildBorderGeoJson('Iligan City Municipal Boundary', ILIGAN_ACTUAL_BORDER),
    },
    {
      id: 'lyr-ilg-route',
      name: 'Iligan Waterfalls Circuit (Route Analysis)',
      city: 'Iligan City',
      layer_type: 'route',
      color: '#DF7736',
      source: 'Iligan LGU Road Network',
      geo: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Timoga - Mimbalut - Maria Cristina - Tinago Route' },
            geometry: { type: 'LineString', coordinates: [[124.1652, 8.1947], [124.1725, 8.1768], [124.1942, 8.1873], [124.1869, 8.1602]] },
          },
        ],
      },
    },
    {
      id: 'lyr-ilg-congestion',
      name: 'Tinago & Maria Cristina Congestion Zone',
      city: 'Iligan City',
      layer_type: 'congestion_zone',
      color: '#dc2626',
      source: 'LGU Carrying Capacity Assessment',
      geo: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Tinago Falls High-Traffic Buffer' },
            geometry: { type: 'Polygon', coordinates: [[[124.181, 8.165], [124.193, 8.165], [124.193, 8.155], [124.181, 8.155], [124.181, 8.165]]] },
          },
        ],
      },
    },
    {
      id: 'lyr-ilg-cluster',
      name: 'Buru-un & Ditucalan Tourism Cluster',
      city: 'Iligan City',
      layer_type: 'tourism_cluster',
      color: '#886139',
      source: 'Spatial Cluster Analysis',
      geo: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Western Eco-Waterfalls Cluster' },
            geometry: { type: 'Polygon', coordinates: [[[124.158, 8.202], [124.205, 8.202], [124.205, 8.152], [124.158, 8.152], [124.158, 8.202]]] },
          },
        ],
      },
    },
    {
      id: 'lyr-cdo-border',
      name: 'Cagayan De Oro Locality Border',
      city: 'Cagayan De Oro City',
      layer_type: 'locality_border',
      color: '#4C4335',
      source: 'OpenStreetMap / CDO City GIS Boundary',
      geo: buildBorderGeoJson('Cagayan de Oro City Municipal Boundary', CDO_ACTUAL_BORDER),
    },
    {
      id: 'lyr-cdo-route',
      name: 'CDO Heritage to Ridge Route Analysis',
      city: 'Cagayan De Oro City',
      layer_type: 'route',
      color: '#DF7736',
      source: 'CDO Tourism Corridor',
      geo: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Gaston Park - Whitewater - Amaya - Macahambus Route' },
            geometry: { type: 'LineString', coordinates: [[124.6425, 8.4773], [124.6425, 8.4472], [124.6238, 8.4265], [124.6305, 8.3964]] },
          },
        ],
      },
    },
    {
      id: 'lyr-cdo-congestion',
      name: 'Divisoria & Amaya Congestion Areas',
      city: 'Cagayan De Oro City',
      layer_type: 'congestion_zone',
      color: '#dc2626',
      source: 'CDO Crowd Telemetry',
      geo: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Divisoria Central Congestion Zone' },
            geometry: { type: 'Polygon', coordinates: [[[124.639, 8.481], [124.651, 8.481], [124.651, 8.473], [124.639, 8.473], [124.639, 8.481]]] },
          },
        ],
      },
    },
    {
      id: 'lyr-cdo-cluster',
      name: 'Poblacion & Indahag Tourism Clusters',
      city: 'Cagayan De Oro City',
      layer_type: 'tourism_cluster',
      color: '#886139',
      source: 'CDO Spatial Cluster Engine',
      geo: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Heritage Poblacion Cluster' },
            geometry: { type: 'Polygon', coordinates: [[[124.638, 8.483], [124.655, 8.483], [124.655, 8.472], [124.638, 8.472], [124.638, 8.483]]] },
          },
        ],
      },
    },
    {
      id: 'lyr-tgb-border',
      name: 'Tangub City Locality Border',
      city: 'Tangub City',
      layer_type: 'locality_border',
      color: '#4C4335',
      source: 'OpenStreetMap / Tangub City GIS Boundary',
      geo: buildBorderGeoJson('Tangub City Municipal Boundary', TANGUB_ACTUAL_BORDER),
    },
    {
      id: 'lyr-tgb-route',
      name: 'Poblacion to Hoyohoy Ridge Route',
      city: 'Tangub City',
      layer_type: 'route',
      color: '#DF7736',
      source: 'Tangub Tourism Roadway',
      geo: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Tangub Plaza - Flower Farm - Hoyohoy Corridor' },
            geometry: { type: 'LineString', coordinates: [[123.7492, 8.0616], [123.7388, 8.0842], [123.7195, 8.1175], [123.7094, 8.1288], [123.7024, 8.1338]] },
          },
        ],
      },
    },
    {
      id: 'lyr-tgb-congestion',
      name: 'Christmas Plaza & Hoyohoy Congestion Zones',
      city: 'Tangub City',
      layer_type: 'congestion_zone',
      color: '#dc2626',
      source: 'Tangub Event Monitoring',
      geo: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'City Hall Plaza Event Zone' },
            geometry: { type: 'Polygon', coordinates: [[[123.744, 8.066], [123.754, 8.066], [123.754, 8.057], [123.744, 8.057], [123.744, 8.066]]] },
          },
        ],
      },
    },
    {
      id: 'lyr-tgb-cluster',
      name: 'Mt. Malindang Highland Tourism Cluster',
      city: 'Tangub City',
      layer_type: 'tourism_cluster',
      color: '#886139',
      source: 'Tangub Spatial Analysis',
      geo: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Hoyohoy Highland Cluster' },
            geometry: { type: 'Polygon', coordinates: [[[123.694, 8.144], [123.724, 8.144], [123.724, 8.113], [123.694, 8.113], [123.694, 8.144]]] },
          },
        ],
      },
    },
  ];

  const gisLayers: StoredGisLayer[] = rawLayers.map((l) => ({
    id: l.id,
    name: l.name,
    city: l.city,
    layer_type: l.layer_type,
    geometry_data: l.geo,
    color: l.color,
    visible: true,
    managed_by: 'usr-admin-01',
    updated_at: now,
  }));

  const gisMapData: StoredGisMapData[] = rawLayers.map((l) => ({
    id: `gmd-${crypto.randomUUID().slice(0, 8)}`,
    layer_id: l.id,
    features: l.geo.features,
    data_source: l.source,
    recorded_at: now,
  }));

  return {
    users,
    spots,
    establishments,
    qrCodes,
    surveys,
    feedbacks,
    gisLayers,
    gisMapData,
    statistics,
    reports: [],
  };
}

export function ensureRecentSeedStats() {
  const s = getStore();
  const activeSpotIds = new Set(s.spots.map((sp) => sp.id));
  const statKeySet = new Set(s.statistics.map((st) => `${st.tourist_spot_id}:${st.stat_date}`));
  let changed = false;

  for (const [spotId, cfg] of Object.entries(SEED_STAT_BASELINES)) {
    if (!activeSpotIds.has(spotId)) continue;
    for (let d = 29; d >= 0; d--) {
      const dateStr = daysAgoIso(d);
      const key = `${spotId}:${dateStr}`;
      if (statKeySet.has(key)) continue;

      const jitter = 0.78 + ((d * 19 + cfg.baseDaily) % 38) / 100;
      const weekend = [0, 6].includes(new Date(dateStr).getDay()) ? 1.15 : 1.0;
      const visits = d === 0 ? cfg.baseDaily : Math.max(8, Math.round(cfg.baseDaily * jitter * weekend));
      const ratingJitter = ((d % 3) - 1) * 0.05;
      const avgRating = Number(Math.min(5, Math.max(2.6, cfg.baseRating + ratingJitter)).toFixed(2));
      s.statistics.push({
        id: `stat-${spotId}-${dateStr}`,
        tourist_spot_id: spotId,
        visit_count: visits,
        avg_rating: avgRating,
        stat_date: dateStr,
      });
      statKeySet.add(key);
      changed = true;
    }
  }

  if (changed) {
    persistStore();
  }
}

export function getStore(): BisitaDatabaseState {
  if (!state) {
    initDatabase();
  }
  return state!;
}

export function persistStore() {
  if (!state) return;
  try {
    fs.writeFileSync(getStoreFilePath(), JSON.stringify(state), 'utf-8');
  } catch {
    // Non-fatal in case filesystem is temporarily constrained
  }
}

export function initDatabase() {
  if (state) return;

  const filePath = getStoreFilePath();
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as BisitaDatabaseState;
      if (parsed && Array.isArray(parsed.spots) && parsed.spots.length > 0 && Array.isArray(parsed.users)) {
        state = parsed;
      }
    } catch {
      state = null;
    }
  }

  if (!state) {
    state = createSeedState();
    ensureRecentSeedStats();
    const now = new Date().toISOString();
    (['Iligan City', 'Cagayan De Oro City', 'Tangub City'] as LguCity[]).forEach((city, idx) => {
      const payload = buildReportPayload(city, '30d', 'tourist_summary');
      state!.reports.push({
        id: `rep-seed-${idx + 1}`,
        generated_by: city === 'Iligan City' ? 'usr-john-iligan' : city === 'Cagayan De Oro City' ? 'usr-john-cdo' : 'usr-john-tangub',
        title: `${city} Monthly Tourist Summary & Spatial Report`,
        city_filter: city,
        date_range: '30d',
        report_type: 'tourist_summary',
        visualization_type: 'dashboard',
        report_data: payload,
        generated_at: now,
      });
    });
    persistStore();
  } else {
    ensureRecentSeedStats();
  }
}

export function buildRecommendations(city: LguCity): RecommendationItem[] {
  const s = getStore();
  const today = daysAgoIso(0);
  const recs: RecommendationItem[] = [];

  for (const spot of s.spots) {
    if (spot.city !== city || spot.status !== 'active') continue;

    const spotStats = s.statistics.filter((st) => st.tourist_spot_id === spot.id);
    const todayStat = spotStats.find((st) => st.stat_date === today);
    const todayVisits = todayStat?.visit_count ?? 0;
    const totalVisits = spotStats.reduce((sum, st) => sum + st.visit_count, 0);
    const ratedStats = spotStats.filter((st) => st.avg_rating > 0);
    const avgRating =
      ratedStats.length > 0 ? Number((ratedStats.reduce((sum, st) => sum + st.avg_rating, 0) / ratedStats.length).toFixed(2)) : 0;

    const loadPct = spot.carrying_capacity > 0 ? Math.round((todayVisits / spot.carrying_capacity) * 100) : 0;

    if (loadPct >= 85) {
      recs.push({
        spot_id: spot.id,
        spot_name: spot.name,
        city: spot.city,
        condition: 'Congested area',
        recommendation: 'Manage tourist flow',
        metric_label: `${todayVisits}/${spot.carrying_capacity} daily visitors (${loadPct}% capacity)`,
        priority: 'high',
      });
    } else if (todayVisits >= 180) {
      recs.push({
        spot_id: spot.id,
        spot_name: spot.name,
        city: spot.city,
        condition: 'High visits',
        recommendation: 'Add more facilities',
        metric_label: `${totalVisits.toLocaleString()} monthly visits`,
        priority: 'medium',
      });
    }

    if (avgRating > 0 && avgRating < 3.6) {
      recs.push({
        spot_id: spot.id,
        spot_name: spot.name,
        city: spot.city,
        condition: 'Low ratings',
        recommendation: 'Conduct maintenance',
        metric_label: `${avgRating.toFixed(2)} / 5.0 average rating`,
        priority: 'high',
      });
    }

    if (todayVisits < 40) {
      recs.push({
        spot_id: spot.id,
        spot_name: spot.name,
        city: spot.city,
        condition: 'Low engagement',
        recommendation: 'Promote tourist site',
        metric_label: `Only ${todayVisits} visits today`,
        priority: 'medium',
      });
    }
  }

  return recs;
}

export function buildReportPayload(cityFilter: LguCity, dateRange: string, _reportType: ReportType) {
  const s = getStore();
  const days = dateRange === 'today' || dateRange === '1d' ? 1 : dateRange === 'weekly' || dateRange === '7d' ? 7 : 30;
  const startDate = daysAgoIso(days - 1);
  const todayStr = daysAgoIso(0);

  const citySpots = s.spots.filter((sp) => sp.city === cityFilter && sp.status === 'active');
  const citySpotMap = new Map(citySpots.map((sp) => [sp.id, sp]));

  let overcapacityAlerts = 0;
  const enrichedSpots = citySpots
    .map((sp) => {
      const rangeStats = s.statistics.filter((st) => st.tourist_spot_id === sp.id && st.stat_date >= startDate);
      const visits = rangeStats.reduce((sum, st) => sum + st.visit_count, 0);
      const ratedStats = rangeStats.filter((st) => st.avg_rating > 0);
      const avgRating =
        ratedStats.length > 0
          ? Number((ratedStats.reduce((sum, st) => sum + st.avg_rating, 0) / ratedStats.length).toFixed(2))
          : 0;
      const todayVisits = s.statistics.find((st) => st.tourist_spot_id === sp.id && st.stat_date === todayStr)?.visit_count ?? 0;
      const feedbackCount = s.feedbacks.filter((fb) => fb.tourist_spot_id === sp.id).length;
      const pct = sp.carrying_capacity > 0 ? Math.round((todayVisits / sp.carrying_capacity) * 100) : 0;
      if (pct >= 85) overcapacityAlerts += 1;

      return {
        id: sp.id,
        name: sp.name,
        city: sp.city,
        category: sp.category,
        latitude: sp.latitude,
        longitude: sp.longitude,
        carrying_capacity: sp.carrying_capacity,
        search_count: sp.search_count,
        survey_views: sp.survey_views,
        visits,
        avg_rating: avgRating,
        feedback_count: feedbackCount,
        today_visits: todayVisits,
        utilization_pct: pct,
      };
    })
    .sort((a, b) => b.visits - a.visits);

  const totalVisits = enrichedSpots.reduce((acc, x) => acc + x.visits, 0);
  const rated = enrichedSpots.filter((x) => x.avg_rating > 0);
  const avgRating =
    rated.length > 0 ? Number((rated.reduce((acc, x) => acc + x.avg_rating, 0) / rated.length).toFixed(2)) : 0;
  const feedbackVolume = enrichedSpots.reduce((acc, x) => acc + x.feedback_count, 0);
  const totalViews = enrichedSpots.reduce((acc, x) => acc + x.survey_views, 0);
  const completionRate = totalViews > 0 ? Math.min(99, Math.round(((feedbackVolume + 120) / (totalViews + 140)) * 100)) : 78;

  const mostVisited = enrichedSpots[0]?.name || 'N/A';
  const lowestRatedObj = [...rated].sort((a, b) => a.avg_rating - b.avg_rating)[0];
  const lowestRated = lowestRatedObj ? lowestRatedObj.name : 'N/A';

  const dateTotals = new Map<string, number>();
  for (const st of s.statistics) {
    if (st.stat_date >= startDate && citySpotMap.has(st.tourist_spot_id)) {
      dateTotals.set(st.stat_date, (dateTotals.get(st.stat_date) ?? 0) + st.visit_count);
    }
  }
  const dailySeries = Array.from(dateTotals.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, visits]) => ({ date, visits }));

  const catMap = new Map<string, { visits: number; spots: number }>();
  for (const sp of enrichedSpots) {
    const cur = catMap.get(sp.category) || { visits: 0, spots: 0 };
    catMap.set(sp.category, { visits: cur.visits + sp.visits, spots: cur.spots + 1 });
  }
  const categoryBreakdown = Array.from(catMap.entries()).map(([category, val]) => ({
    category,
    visits: val.visits,
    spots: val.spots,
  }));

  const allCityFeedback = s.feedbacks
    .filter((fb) => citySpotMap.has(fb.tourist_spot_id))
    .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))
    .map((fb) => {
      const sp = citySpotMap.get(fb.tourist_spot_id)!;
      return {
        ...fb,
        spot_name: sp.name,
        spot_city: sp.city,
      };
    });

  const ratingCounts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const statusCounts: Record<string, number> = { pending: 0, acknowledged: 0, resolved: 0 };
  const natCounts = new Map<string, number>();
  const ageMap: Record<string, number> = { 'Under 21': 0, '21–30': 0, '31–45': 0, '46+': 0, Unspecified: 0 };
  const customMap = new Map<string, Map<string, number>>();

  for (const fb of allCityFeedback) {
    const r = Math.min(5, Math.max(1, Math.round(Number(fb.rating) || 0)));
    ratingCounts[r] = (ratingCounts[r] || 0) + 1;
    statusCounts[fb.action_status] = (statusCounts[fb.action_status] || 0) + 1;

    const nat = (fb.nationality || 'Unspecified').trim() || 'Unspecified';
    natCounts.set(nat, (natCounts.get(nat) || 0) + 1);

    if (fb.age === null || fb.age === undefined || Number.isNaN(Number(fb.age))) {
      ageMap.Unspecified += 1;
    } else if (fb.age < 21) {
      ageMap['Under 21'] += 1;
    } else if (fb.age <= 30) {
      ageMap['21–30'] += 1;
    } else if (fb.age <= 45) {
      ageMap['31–45'] += 1;
    } else {
      ageMap['46+'] += 1;
    }

    for (const [qLabel, ans] of Object.entries(fb.custom_answers || {})) {
      const cleanAns = String(ans || '').trim();
      if (!cleanAns) continue;
      if (!customMap.has(qLabel)) customMap.set(qLabel, new Map());
      const qCounts = customMap.get(qLabel)!;
      qCounts.set(cleanAns, (qCounts.get(cleanAns) || 0) + 1);
    }
  }

  const ratingDistribution = [5, 4, 3, 2, 1].map((star) => ({ rating: `${star}★`, count: ratingCounts[star] || 0 }));
  const feedbackStatusBreakdown = [
    { status: 'Pending', count: statusCounts.pending || 0 },
    { status: 'Acknowledged', count: statusCounts.acknowledged || 0 },
    { status: 'Resolved', count: statusCounts.resolved || 0 },
  ];
  const nationalityBreakdown = Array.from(natCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([nationality, count]) => ({ nationality, count }));
  const ageGroups = Object.entries(ageMap)
    .filter(([, count]) => count > 0)
    .map(([group, count]) => ({ group, count }));
  const surveyInsights = Array.from(customMap.entries()).map(([question, ansMap]) => ({
    question,
    breakdown: Array.from(ansMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([answer, count]) => ({ answer, count })),
  }));

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayBuckets = Array.from({ length: 7 }, () => ({ total: 0, daysCount: 0 }));
  for (const dRow of dailySeries) {
    const dow = new Date(`${dRow.date}T12:00:00Z`).getUTCDay();
    if (!Number.isNaN(dow)) {
      dayBuckets[dow].total += dRow.visits;
      dayBuckets[dow].daysCount += 1;
    }
  }
  const weekdaySeries = [1, 2, 3, 4, 5, 6, 0].map((idx) => ({
    day: dayNames[idx],
    total_visits: dayBuckets[idx].total,
    avg_visits: dayBuckets[idx].daysCount > 0 ? Math.round(dayBuckets[idx].total / dayBuckets[idx].daysCount) : 0,
  }));

  const peakDay = dailySeries.reduce<{ date: string; visits: number }>(
    (best, cur) => (cur.visits > best.visits ? cur : best),
    { date: todayStr, visits: 0 }
  );
  const totalCapacity = enrichedSpots.reduce((acc, x) => acc + x.carrying_capacity, 0);
  const totalTodayVisits = enrichedSpots.reduce((acc, x) => acc + x.today_visits, 0);
  const avgUtilizationPct = totalCapacity > 0 ? Math.round((totalTodayVisits / totalCapacity) * 100) : 0;
  const totalSearches = enrichedSpots.reduce((acc, x) => acc + x.search_count, 0);

  return {
    summary: {
      total_visits: totalVisits,
      active_spots: enrichedSpots.length,
      avg_rating: avgRating,
      feedback_volume: feedbackVolume,
      survey_completion_rate: completionRate,
      overcapacity_alerts: overcapacityAlerts,
      most_visited_spot: mostVisited,
      lowest_rated_spot: lowestRated,
      peak_day_date: peakDay.date,
      peak_day_visits: peakDay.visits,
      total_capacity: totalCapacity,
      avg_utilization_pct: avgUtilizationPct,
      total_searches: totalSearches,
      pending_feedback: statusCounts.pending || 0,
      resolved_feedback: statusCounts.resolved || 0,
    },
    spots: enrichedSpots,
    daily_series: dailySeries,
    category_breakdown: categoryBreakdown,
    rating_distribution: ratingDistribution,
    feedback_status_breakdown: feedbackStatusBreakdown,
    nationality_breakdown: nationalityBreakdown,
    age_groups: ageGroups,
    weekday_series: weekdaySeries,
    survey_insights: surveyInsights,
    feedback_items: allCityFeedback.slice(0, 30),
  };
}
