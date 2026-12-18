import express, { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import {
  buildRecommendations,
  buildReportPayload,
  defaultSurveyQuestions,
  getStore,
  persistStore,
} from './store.js';
import { getPublicOsmExplorerData, warmPublicOsmCache } from './publicTouristApi.js';
import type { LguCity, ReportType, SpotCategory } from '../types/bisita';

const JWT_SECRET = process.env.JWT_SECRET || 'bisita-sdss-lgu-secret-2026';

interface AuthUser {
  id: string;
  username: string;
  email: string;
  role: 'admin' | 'lgu_personnel' | 'tourist';
  full_name: string;
  lgu_office: string;
  assigned_lgu: LguCity | 'All';
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

const revokedTokens = new Set<string>();

function extractToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7);
  }
  return null;
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (token && !revokedTokens.has(token)) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as AuthUser;
      const s = getStore();
      const dbUser = s.users.find((u) => u.id === decoded.id && u.status === 'active');
      if (dbUser) {
        req.user = {
          id: dbUser.id,
          username: dbUser.username,
          email: dbUser.email,
          role: dbUser.role,
          full_name: dbUser.full_name,
          lgu_office: dbUser.lgu_office,
          assigned_lgu: dbUser.assigned_lgu,
        };
      }
    } catch {
      // ignore invalid token
    }
  }
  next();
}

function requireAuth(allowedRoles?: Array<'admin' | 'lgu_personnel' | 'tourist'>) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const token = extractToken(req);
    if (!token || revokedTokens.has(token)) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as AuthUser;
      const s = getStore();
      const dbUser = s.users.find((u) => u.id === decoded.id && u.status === 'active');

      if (!dbUser) {
        res.status(401).json({ error: 'Account unavailable or deactivated.' });
        return;
      }
      if (allowedRoles && !allowedRoles.includes(dbUser.role)) {
        res.status(403).json({ error: 'Unauthorized role access.' });
        return;
      }
      req.user = {
        id: dbUser.id,
        username: dbUser.username,
        email: dbUser.email,
        role: dbUser.role,
        full_name: dbUser.full_name,
        lgu_office: dbUser.lgu_office,
        assigned_lgu: dbUser.assigned_lgu,
      };
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired session token.' });
    }
  };
}

function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createApiApp() {
  const app = express();
  app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, runtime: process.env.VERCEL ? 'vercel' : 'node' });
  });

  // ==================== AUTHENTICATION ====================
  const REGION_KEYS: Record<string, LguCity> = {
    ILIGAN: 'Iligan City',
    CAGAYAN: 'Cagayan De Oro City',
    TANGUB: 'Tangub City',
  };

  app.post('/api/auth/login', (req, res) => {
    const { username, password, region_key } = req.body ?? {};
    const rawKey = typeof region_key === 'string' ? region_key.trim().toUpperCase() : '';
    if (!rawKey) {
      res.status(400).json({ error: 'Region Key is required (ILIGAN, CAGAYAN, or TANGUB).' });
      return;
    }

    const effectiveLgu = REGION_KEYS[rawKey];
    if (!effectiveLgu) {
      res.status(401).json({ error: 'Invalid Region Key. Enter ILIGAN, CAGAYAN, or TANGUB.' });
      return;
    }

    if (!username || !String(username).trim() || !password || !String(password).trim()) {
      res.status(400).json({ error: 'Please provide both username and password.' });
      return;
    }

    const s = getStore();
    const ident = String(username).trim();
    const user = s.users.find((u) => u.username === ident || u.email === ident);

    if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    if (user.status !== 'active') {
      res.status(403).json({ error: 'This account is inactive.' });
      return;
    }

    if (user.assigned_lgu !== 'All' && user.assigned_lgu !== effectiveLgu) {
      res.status(403).json({ error: `Account "${user.username}" is not authorized for Region Key "${rawKey}".` });
      return;
    }

    const payload: AuthUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      full_name: user.full_name,
      lgu_office: `${effectiveLgu} Tourism Office`,
      assigned_lgu: effectiveLgu,
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: payload });
  });

  app.post('/api/auth/enter-lgu', (req, res) => {
    const { city, username, password } = req.body ?? {};
    const validCities: LguCity[] = ['Iligan City', 'Cagayan De Oro City', 'Tangub City'];
    if (!validCities.includes(city)) {
      res.status(400).json({ error: 'Please select Iligan City, Cagayan De Oro City, or Tangub City.' });
      return;
    }

    const targetUsername =
      username ||
      (city === 'Iligan City' ? 'john_iligan' : city === 'Cagayan De Oro City' ? 'john_cdo' : 'john_tangub');

    const s = getStore();
    const user = s.users.find((u) => u.username === targetUsername);

    if (!user) {
      res.status(404).json({ error: 'Personnel account not found.' });
      return;
    }
    if (password !== undefined && !bcrypt.compareSync(String(password), user.password_hash)) {
      res.status(401).json({ error: 'Invalid password for John Personnel.' });
      return;
    }

    const payload: AuthUser = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      full_name: 'John Personnel',
      lgu_office: `${city} Tourism Office`,
      assigned_lgu: city as LguCity,
    };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: payload });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractToken(req);
    if (token) revokedTokens.add(token);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth(), (req: AuthedRequest, res) => {
    const token = extractToken(req);
    const decoded = token ? (jwt.verify(token, JWT_SECRET) as AuthUser) : null;
    res.json({ user: decoded || req.user });
  });

  // ==================== STANDALONE PUBLIC TOURIST OSM API (NO GIS DB) ====================
  if (!process.env.VERCEL) {
    warmPublicOsmCache();
  }

  app.get('/api/public/osm/explorer', async (req, res) => {
    try {
      const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const cityFilter = typeof req.query.city === 'string' ? req.query.city : 'All';
      const data = await getPublicOsmExplorerData(refresh);
      if (cityFilter && cityFilter !== 'All') {
        res.json({
          spots: data.spots.filter((sp) => sp.city === cityFilter),
          establishments: data.establishments.filter((e) => e.city === cityFilter),
          borders: data.borders.filter((b) => b.city === cityFilter),
          source: data.source,
          fetched_at: data.fetched_at,
        });
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to fetch OpenStreetMap tourist data.',
      });
    }
  });

  // ==================== TOURIST SPOTS & ESTABLISHMENTS (GIS STORE) ====================
  app.get('/api/spots', optionalAuth, (req: AuthedRequest, res) => {
    const s = getStore();
    const includeInactive =
      req.query.includeInactive === 'true' &&
      req.user &&
      (req.user.role === 'admin' || req.user.role === 'lgu_personnel');
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const today = todayDateStr();

    const filtered = s.spots.filter((sp) => {
      if (!includeInactive && sp.status !== 'active') return false;
      if (city && city !== 'All' && sp.city !== city) return false;
      return true;
    });

    const spots = filtered
      .map((sp) => {
        const spotStats = s.statistics.filter((st) => st.tourist_spot_id === sp.id);
        const todayVisits = spotStats.find((st) => st.stat_date === today)?.visit_count ?? 0;
        const totalVisits = spotStats.reduce((sum, st) => sum + st.visit_count, 0);
        const ratedStats = spotStats.filter((st) => st.avg_rating > 0);
        const statAvgRating =
          ratedStats.length > 0
            ? Number((ratedStats.reduce((sum, st) => sum + st.avg_rating, 0) / ratedStats.length).toFixed(2))
            : 0;
        const spotFeedbacks = s.feedbacks.filter((fb) => fb.tourist_spot_id === sp.id);
        const fbAvgRating =
          spotFeedbacks.length > 0
            ? Number((spotFeedbacks.reduce((sum, fb) => sum + fb.rating, 0) / spotFeedbacks.length).toFixed(2))
            : null;
        const latestQr = s.qrCodes
          .filter((q) => q.tourist_spot_id === sp.id)
          .sort((a, b) => b.generated_at.localeCompare(a.generated_at))[0];

        return {
          ...sp,
          today_visits: todayVisits,
          total_visits: totalVisits,
          avg_rating: fbAvgRating ?? statAvgRating,
          feedback_count: spotFeedbacks.length,
          qr_token: latestQr?.qr_data ?? null,
          access_link: latestQr?.access_link ?? null,
        };
      })
      .sort((a, b) => b.today_visits - a.today_visits || a.name.localeCompare(b.name));

    res.json({ spots });
  });

  app.post('/api/spots/:id/search-hit', (req, res) => {
    const s = getStore();
    const sp = s.spots.find((x) => x.id === req.params.id);
    if (sp) {
      sp.search_count += 1;
      persistStore();
    }
    res.json({ ok: true });
  });

  app.get('/api/spots/:id/reviews', (req, res) => {
    const s = getStore();
    const reviews = s.feedbacks
      .filter((fb) => fb.tourist_spot_id === req.params.id)
      .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))
      .slice(0, 12)
      .map((fb) => ({
        id: fb.id,
        tourist_name: fb.tourist_name,
        nationality: fb.nationality,
        rating: fb.rating,
        comment: fb.comment,
        submitted_at: fb.submitted_at,
      }));
    res.json({ reviews });
  });

  app.get('/api/establishments', (req, res) => {
    const s = getStore();
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const establishments =
      city && city !== 'All' ? s.establishments.filter((e) => e.city === city) : s.establishments;
    res.json({ establishments });
  });

  app.post('/api/spots', requireAuth(['admin', 'lgu_personnel']), (req: AuthedRequest, res) => {
    const {
      name,
      description,
      address,
      city,
      latitude,
      longitude,
      category,
      carrying_capacity,
      image_url,
      facebook_url,
      status,
    } = req.body ?? {};
    if (!name || !String(name).trim() || !address || latitude === undefined || longitude === undefined) {
      res.status(400).json({ error: 'Spot name, address, and valid coordinates are required.' });
      return;
    }

    const lat = Number(latitude);
    const lng = Number(longitude);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      res.status(400).json({ error: 'Coordinates must be valid numbers.' });
      return;
    }

    const s = getStore();
    const id = `spot-${crypto.randomUUID().slice(0, 6)}`;
    const now = new Date().toISOString();
    const spotStatus = status === 'inactive' ? 'inactive' : 'active';

    const created = {
      id,
      name: String(name).trim(),
      description: String(description || '').trim(),
      address: String(address).trim(),
      city: String(city || 'Iligan City') as LguCity,
      latitude: lat,
      longitude: lng,
      category: String(category || 'Waterfalls & Nature') as SpotCategory,
      carrying_capacity: Math.max(20, Number(carrying_capacity) || 200),
      image_url: String(image_url || '/assets/aistudio/maria_cristina_falls_32a9d494.jpg'),
      facebook_url: String(facebook_url || 'https://www.facebook.com').trim(),
      search_count: 0,
      survey_views: 0,
      status: spotStatus as 'active' | 'inactive',
      created_by: req.user!.id,
      created_at: now,
      updated_at: now,
    };
    s.spots.push(created);

    const token = `bisita-${id}`;
    s.qrCodes.push({
      id: `qr-${id}`,
      tourist_spot_id: id,
      qr_data: token,
      access_link: `/survey?survey=${token}`,
      generated_at: now,
    });

    s.statistics.push({
      id: `stat-${id}-${todayDateStr()}`,
      tourist_spot_id: id,
      visit_count: 0,
      avg_rating: 0,
      stat_date: todayDateStr(),
    });

    persistStore();
    res.status(201).json({ spot: created });
  });

  app.put('/api/spots/:id', requireAuth(['admin', 'lgu_personnel']), (req, res) => {
    const s = getStore();
    const existing = s.spots.find((sp) => sp.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Tourist spot not found.' });
      return;
    }

    const {
      name,
      description,
      address,
      city,
      latitude,
      longitude,
      category,
      carrying_capacity,
      image_url,
      facebook_url,
      status,
    } = req.body ?? {};

    existing.name = String(name ?? existing.name).trim();
    existing.description = String(description ?? existing.description).trim();
    existing.address = String(address ?? existing.address).trim();
    existing.city = String(city ?? existing.city) as LguCity;
    existing.latitude = Number(latitude ?? existing.latitude);
    existing.longitude = Number(longitude ?? existing.longitude);
    existing.category = String(category ?? existing.category) as SpotCategory;
    existing.carrying_capacity = Math.max(20, Number(carrying_capacity ?? existing.carrying_capacity));
    existing.image_url = String(image_url ?? existing.image_url);
    existing.facebook_url = String(facebook_url ?? existing.facebook_url ?? '').trim();
    existing.status = status === 'inactive' ? 'inactive' : 'active';
    existing.updated_at = new Date().toISOString();

    persistStore();
    res.json({ spot: existing });
  });

  app.delete('/api/spots/:id', requireAuth(['admin', 'lgu_personnel']), (req, res) => {
    const s = getStore();
    const idx = s.spots.findIndex((sp) => sp.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Tourist spot not found.' });
      return;
    }
    s.spots.splice(idx, 1);
    s.qrCodes = s.qrCodes.filter((q) => q.tourist_spot_id !== req.params.id);
    s.feedbacks = s.feedbacks.filter((f) => f.tourist_spot_id !== req.params.id);
    s.statistics = s.statistics.filter((st) => st.tourist_spot_id !== req.params.id);
    persistStore();
    res.json({ ok: true });
  });

  app.patch('/api/spots/:id/status', requireAuth(['admin', 'lgu_personnel']), (req, res) => {
    const { status } = req.body ?? {};
    if (status !== 'active' && status !== 'inactive') {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const s = getStore();
    const spot = s.spots.find((sp) => sp.id === req.params.id);
    if (!spot) {
      res.status(404).json({ error: 'Tourist spot not found.' });
      return;
    }
    spot.status = status;
    spot.updated_at = new Date().toISOString();
    persistStore();
    res.json({ spot });
  });

  // ==================== QR & TOURIST SURVEY ====================
  app.post('/api/spots/:id/qr', requireAuth(['admin', 'lgu_personnel']), (req, res) => {
    const s = getStore();
    const spot = s.spots.find((sp) => sp.id === req.params.id);
    if (!spot) {
      res.status(404).json({ error: 'Tourist spot not found.' });
      return;
    }

    const existing = s.qrCodes
      .filter((q) => q.tourist_spot_id === spot.id)
      .sort((a, b) => b.generated_at.localeCompare(a.generated_at))[0];
    if (existing && !req.body?.regenerate) {
      res.json({ qr: existing });
      return;
    }

    const created = {
      id: `qr-${crypto.randomUUID().slice(0, 8)}`,
      tourist_spot_id: spot.id,
      qr_data: `bisita-${spot.id}-${crypto.randomBytes(2).toString('hex')}`,
      access_link: '',
      generated_at: new Date().toISOString(),
    };
    created.access_link = `/survey?survey=${created.qr_data}`;
    s.qrCodes.push(created);
    persistStore();
    res.status(201).json({ qr: created });
  });

  app.get('/api/survey-config', requireAuth(['admin', 'lgu_personnel']), (req: AuthedRequest, res) => {
    const s = getStore();
    const city =
      typeof req.query.city === 'string' && req.query.city
        ? req.query.city
        : req.user?.assigned_lgu && req.user.assigned_lgu !== 'All'
          ? req.user.assigned_lgu
          : 'Iligan City';
    const survey = s.surveys.find((sv) => sv.lgu_city === city) || s.surveys[0] || null;
    res.json({ survey });
  });

  app.put('/api/survey-config', requireAuth(['admin', 'lgu_personnel']), (req: AuthedRequest, res) => {
    const { lgu_city, title, instructions, require_age, require_nationality, enable_gps_autofill, questions } =
      req.body ?? {};
    const city =
      lgu_city && ['Iligan City', 'Cagayan De Oro City', 'Tangub City'].includes(lgu_city)
        ? (lgu_city as LguCity)
        : req.user?.assigned_lgu && req.user.assigned_lgu !== 'All'
          ? (req.user.assigned_lgu as LguCity)
          : 'Iligan City';

    if (!title || !String(title).trim()) {
      res.status(400).json({ error: 'Survey title is required.' });
      return;
    }

    const cleanQuestions = Array.isArray(questions)
      ? questions.map((q: Record<string, unknown>, idx: number) => ({
          id: String(q.id || `q-${idx + 1}`),
          label: String(q.label || '').trim(),
          type: (q.type === 'select' ? 'select' : 'text') as 'select' | 'text',
          options: Array.isArray(q.options) ? q.options.map((o) => String(o).trim()).filter(Boolean) : undefined,
          required: Boolean(q.required),
          enabled: q.enabled === undefined ? true : Boolean(q.enabled),
        }))
      : defaultSurveyQuestions();

    const s = getStore();
    const now = new Date().toISOString();
    let existing = s.surveys.find((sv) => sv.lgu_city === city);

    if (existing) {
      existing.title = String(title).trim();
      existing.instructions = String(instructions || '').trim();
      existing.require_age = Boolean(require_age);
      existing.require_nationality = require_nationality !== false;
      existing.enable_gps_autofill = enable_gps_autofill !== false;
      existing.questions = cleanQuestions;
      existing.updated_at = now;
    } else {
      existing = {
        id: `srv-${crypto.randomUUID().slice(0, 6)}`,
        lgu_city: city,
        title: String(title).trim(),
        instructions: String(instructions || '').trim(),
        require_age: Boolean(require_age),
        require_nationality: require_nationality !== false,
        enable_gps_autofill: enable_gps_autofill !== false,
        questions: cleanQuestions,
        created_by: req.user!.id,
        created_at: now,
        updated_at: now,
      };
      s.surveys.push(existing);
    }

    persistStore();
    res.json({ survey: existing });
  });

  app.get('/api/survey/:token', (req, res) => {
    const s = getStore();
    const token = String(req.params.token).trim();
    let qr = s.qrCodes.find((q) => q.qr_data === token);
    let spotId = qr?.tourist_spot_id;

    if (!spotId) {
      const directSpot = s.spots.find((sp) => sp.id === token);
      if (directSpot) {
        spotId = directSpot.id;
        qr = s.qrCodes
          .filter((q) => q.tourist_spot_id === spotId)
          .sort((a, b) => b.generated_at.localeCompare(a.generated_at))[0];
      }
    }

    if (!spotId) {
      res.status(404).json({ error: 'Survey QR link not found.' });
      return;
    }

    const spot = s.spots.find((sp) => sp.id === spotId);
    if (!spot) {
      res.status(404).json({ error: 'Tourist spot not found.' });
      return;
    }

    if (req.query.track !== '0') {
      spot.survey_views += 1;
      persistStore();
    }

    const survey = s.surveys.find((sv) => sv.lgu_city === spot.city) || s.surveys[0] || null;
    res.json({ spot, qr: qr ?? null, survey });
  });

  // ==================== FEEDBACK & REVIEWS ====================
  app.post('/api/feedback', (req, res) => {
    const {
      tourist_spot_id,
      survey_id,
      qr_code_id,
      tourist_name,
      age,
      nationality,
      detected_location,
      rating,
      comment,
      custom_answers,
    } = req.body ?? {};

    const numRating = Number(rating);
    if (!tourist_spot_id || !tourist_name || !String(tourist_name).trim() || Number.isNaN(numRating) || numRating < 1 || numRating > 5) {
      res.status(400).json({ error: 'Tourist name, destination, and a 1-5 star rating are required.' });
      return;
    }

    const s = getStore();
    const spot = s.spots.find((sp) => sp.id === tourist_spot_id);
    if (!spot) {
      res.status(404).json({ error: 'Tourist spot not found.' });
      return;
    }

    const survey = (survey_id ? s.surveys.find((sv) => sv.id === survey_id) : s.surveys.find((sv) => sv.lgu_city === spot.city)) || s.surveys[0];
    const fbId = `fb-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const today = todayDateStr();
    const cleanCustomAnswers = custom_answers && typeof custom_answers === 'object' ? (custom_answers as Record<string, string>) : {};

    s.feedbacks.push({
      id: fbId,
      tourist_id: null,
      tourist_spot_id: spot.id,
      survey_id: survey?.id || 'srv-iligan',
      qr_code_id: qr_code_id ?? null,
      tourist_name: String(tourist_name).trim(),
      age: age ? Number(age) : null,
      nationality: String(nationality || 'Filipino').trim(),
      detected_location: String(detected_location || spot.name).trim(),
      rating: numRating,
      comment: String(comment || '').trim(),
      custom_answers: cleanCustomAnswers,
      action_status: 'pending',
      submitted_at: now,
    });

    const spotFeedbacks = s.feedbacks.filter((fb) => fb.tourist_spot_id === spot.id);
    const newAvg = Number((spotFeedbacks.reduce((sum, fb) => sum + fb.rating, 0) / spotFeedbacks.length).toFixed(2));

    const existingStat = s.statistics.find((st) => st.tourist_spot_id === spot.id && st.stat_date === today);
    if (existingStat) {
      existingStat.visit_count += 1;
      existingStat.avg_rating = newAvg;
    } else {
      s.statistics.push({
        id: `stat-${spot.id}-${today}`,
        tourist_spot_id: spot.id,
        visit_count: 1,
        avg_rating: newAvg,
        stat_date: today,
      });
    }

    persistStore();
    res.status(201).json({
      feedback_id: fbId,
      spot_name: spot.name,
      rating: numRating,
      new_avg_rating: newAvg,
    });
  });

  app.get('/api/feedback', requireAuth(['admin', 'lgu_personnel']), (req, res) => {
    const s = getStore();
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const spotId = typeof req.query.spot_id === 'string' ? req.query.spot_id : '';
    const spotMap = new Map(s.spots.map((sp) => [sp.id, sp]));

    const feedback = s.feedbacks
      .filter((fb) => {
        const sp = spotMap.get(fb.tourist_spot_id);
        if (!sp) return false;
        if (city && city !== 'All' && sp.city !== city) return false;
        if (spotId && spotId !== 'All' && fb.tourist_spot_id !== spotId) return false;
        return true;
      })
      .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))
      .slice(0, 200)
      .map((fb) => {
        const sp = spotMap.get(fb.tourist_spot_id)!;
        const suggested_action =
          fb.rating <= 3
            ? 'Dispatch maintenance & site inspection team'
            : (fb.comment || '').toLowerCase().includes('crowd') || (fb.comment || '').toLowerCase().includes('queue')
              ? 'Deploy crowd marshals & timed entry signage'
              : 'Archive positive testimonial & monitor facilities';
        return {
          ...fb,
          spot_name: sp.name,
          spot_city: sp.city,
          suggested_action,
        };
      });

    res.json({ feedback });
  });

  app.patch('/api/feedback/:id/action', requireAuth(['admin', 'lgu_personnel']), (req, res) => {
    const { action_status } = req.body ?? {};
    if (!['pending', 'acknowledged', 'resolved'].includes(action_status)) {
      res.status(400).json({ error: 'Invalid action status.' });
      return;
    }
    const s = getStore();
    const fb = s.feedbacks.find((f) => f.id === req.params.id);
    if (fb) {
      fb.action_status = action_status;
      persistStore();
    }
    res.json({ ok: true });
  });

  // ==================== HEATMAP, ANALYTICS & RECOMMENDATIONS ====================
  app.get('/api/heatmap', (req, res) => {
    const s = getStore();
    const range = typeof req.query.range === 'string' ? req.query.range : 'today';
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const days = range === 'monthly' ? 30 : range === 'weekly' ? 7 : 1;

    const d = new Date();
    d.setDate(d.getDate() - (days - 1));
    const startDate = d.toISOString().slice(0, 10);

    const activeSpots = s.spots.filter((sp) => sp.status === 'active' && (!city || city === 'All' || sp.city === city));
    const rows = activeSpots.map((sp) => {
      const stats = s.statistics.filter((st) => st.tourist_spot_id === sp.id && st.stat_date >= startDate);
      const visit_count = stats.reduce((sum, st) => sum + st.visit_count, 0);
      const avg_rating =
        stats.length > 0 ? Number((stats.reduce((sum, st) => sum + st.avg_rating, 0) / stats.length).toFixed(2)) : 0;
      return {
        spot_id: sp.id,
        name: sp.name,
        city: sp.city,
        latitude: sp.latitude,
        longitude: sp.longitude,
        carrying_capacity: sp.carrying_capacity,
        visit_count,
        avg_rating,
      };
    });

    const maxVisits = Math.max(1, ...rows.map((r) => r.visit_count));
    const points = rows.map((r) => ({
      ...r,
      density_intensity: r.visit_count > 0 ? Number(Math.min(1, Math.max(0.18, r.visit_count / maxVisits)).toFixed(3)) : 0.15,
      rating_intensity: r.avg_rating > 0 ? Number(Math.min(1, Math.max(0.15, (r.avg_rating - 2.2) / 2.8)).toFixed(3)) : 0.25,
    }));

    res.json({ points, max_visits: maxVisits, start_date: startDate });
  });

  app.get('/api/analytics', requireAuth(['admin', 'lgu_personnel']), (req, res) => {
    const city = (typeof req.query.city === 'string' ? req.query.city : 'Iligan City') as LguCity;
    const range = typeof req.query.range === 'string' ? req.query.range : 'monthly';
    const payload = buildReportPayload(city, range, 'tourist_summary');
    const recommendations = buildRecommendations(city);
    res.json({ ...payload, recommendations });
  });

  // ==================== GIS LAYERS ====================
  app.get('/api/gis/layers', (req, res) => {
    const s = getStore();
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const layers = s.gisLayers
      .filter((gl) => !city || city === 'All' || gl.city === city || gl.city === 'All')
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((gl) => {
        const latestSync = s.gisMapData
          .filter((gmd) => gmd.layer_id === gl.id)
          .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))[0];
        return {
          ...gl,
          last_data_sync: latestSync?.recorded_at ?? gl.updated_at,
          data_source: latestSync?.data_source ?? 'LGU GIS',
          feature_count: Array.isArray(gl.geometry_data?.features) ? gl.geometry_data.features.length : 0,
        };
      });

    res.json({ layers });
  });

  app.post('/api/gis/layers/:id/refresh', requireAuth(['admin', 'lgu_personnel']), (req, res) => {
    const s = getStore();
    const layer = s.gisLayers.find((gl) => gl.id === req.params.id);
    if (!layer) {
      res.status(404).json({ error: 'Layer not found.' });
      return;
    }
    const now = new Date().toISOString();
    s.gisMapData.push({
      id: `gmd-${crypto.randomUUID().slice(0, 8)}`,
      layer_id: layer.id,
      features: layer.geometry_data.features ?? [],
      data_source: 'LGU GIS Sync',
      recorded_at: now,
    });
    layer.updated_at = now;
    persistStore();
    res.json({ ok: true, recorded_at: now });
  });

  // ==================== REPORTS ====================
  app.get('/api/reports', requireAuth(['admin', 'lgu_personnel']), (req, res) => {
    const s = getStore();
    const city = typeof req.query.city === 'string' ? req.query.city : '';
    const userMap = new Map(s.users.map((u) => [u.id, u.full_name]));

    const reports = s.reports
      .filter((r) => !city || city === 'All' || r.city_filter === city)
      .sort((a, b) => b.generated_at.localeCompare(a.generated_at))
      .map((r) => ({
        ...r,
        generated_by_name: userMap.get(r.generated_by) || 'John Personnel',
      }));

    res.json({ reports });
  });

  app.post('/api/reports', requireAuth(['admin', 'lgu_personnel']), (req: AuthedRequest, res) => {
    const { title, city_filter, date_range, report_type, visualization_type } = req.body ?? {};
    const city = (city_filter || req.user?.assigned_lgu || 'Iligan City') as LguCity;
    const range = String(date_range || '30d');
    const rType = (['tourist_summary', 'feedback_summary', 'spatial_activity'].includes(report_type)
      ? report_type
      : 'tourist_summary') as ReportType;
    const vType = (['heatmap', 'dashboard', 'chart'].includes(visualization_type)
      ? visualization_type
      : 'dashboard') as 'heatmap' | 'dashboard' | 'chart';

    const labelMap: Record<ReportType, string> = {
      tourist_summary: 'Tourist Summary',
      feedback_summary: 'Feedback Summary',
      spatial_activity: 'Spatial Activity Report',
    };

    const reportTitle =
      title && String(title).trim() ? String(title).trim() : `${city} — ${labelMap[rType]} (${range})`;

    const payload = buildReportPayload(city, range, rType);
    const id = `rep-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    const s = getStore();
    const record = {
      id,
      generated_by: req.user!.id,
      title: reportTitle,
      city_filter: city,
      date_range: range,
      report_type: rType,
      visualization_type: vType,
      report_data: payload,
      generated_at: now,
    };
    s.reports.push(record);
    persistStore();

    res.status(201).json({
      report: {
        ...record,
        generated_by_name: req.user!.full_name,
      },
    });
  });

  return app;
}
