import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, ExternalLink, LocateFixed, MapPin, Star } from 'lucide-react';
import { api } from '../lib/api';
import type { LguCity, Survey, TouristSpot } from '../types/bisita';

interface SurveyCheckInViewProps {
  token?: string;
  onSubmitted?: () => void;
}

const CITY_ORDER: LguCity[] = ['Iligan City', 'Cagayan De Oro City', 'Tangub City'];

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function findNearestSpot(lat: number, lng: number, spots: TouristSpot[]): { spot: TouristSpot; km: number } | null {
  if (spots.length === 0) return null;
  let bestSpot = spots[0];
  let bestKm = distanceKm(lat, lng, bestSpot.latitude, bestSpot.longitude);
  for (let i = 1; i < spots.length; i += 1) {
    const km = distanceKm(lat, lng, spots[i].latitude, spots[i].longitude);
    if (km < bestKm) {
      bestKm = km;
      bestSpot = spots[i];
    }
  }
  return { spot: bestSpot, km: bestKm };
}

export function SurveyCheckInView({ token = '', onSubmitted }: SurveyCheckInViewProps) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [allSpots, setAllSpots] = useState<TouristSpot[]>([]);
  const [spot, setSpot] = useState<TouristSpot | null>(null);
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [qrId, setQrId] = useState<string | null>(null);

  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState<'detecting' | 'gps' | 'fallback'>('detecting');
  const [touristName, setTouristName] = useState('');
  const [age, setAge] = useState('');
  const [nationality, setNationality] = useState('Filipino');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});

  const manualSpotOverrideRef = useRef(false);

  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<{
    feedback_id: string;
    spot_name: string;
    rating: number;
    new_avg_rating: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    setSubmittedResult(null);
    setCustomAnswers({});
    manualSpotOverrideRef.current = false;

    const cleanToken = token.trim();

    async function initSurvey() {
      try {
        const spotsRes = await api.getSpots({ includeInactive: false });
        if (!active) return;
        const activeSpots = spotsRes.spots || [];
        setAllSpots(activeSpots);

        let initialData: {
          spot: TouristSpot;
          qr: { id: string; qr_data: string; access_link: string } | null;
          survey: Survey;
        } | null = null;

        if (cleanToken) {
          initialData = await api.getSurveyByToken(cleanToken, true);
        } else if (activeSpots.length > 0) {
          initialData = await api.getSurveyByToken(activeSpots[0].id, true);
        }

        if (!active) return;
        if (!initialData) {
          setLoadError('No active tourist destinations available for check-in survey.');
          return;
        }

        const initialSpot = initialData.spot;
        setSpot(initialSpot);
        setSurvey(initialData.survey);
        setQrId(initialData.qr?.id ?? null);

        const initAnswers: Record<string, string> = {};
        for (const q of initialData.survey?.questions || []) {
          if (q.enabled) initAnswers[q.label] = '';
        }
        setCustomAnswers(initAnswers);

        // Automatically run GPS on load to locate the nearest tourist spot
        if ('geolocation' in navigator) {
          setGeoStatus('detecting');
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              if (!active) return;
              const lat = pos.coords.latitude;
              const lng = pos.coords.longitude;
              setUserCoords({ lat, lng });
              setGeoStatus('gps');

              if (!cleanToken && !manualSpotOverrideRef.current && activeSpots.length > 0) {
                const nearest = findNearestSpot(lat, lng, activeSpots);
                if (nearest && nearest.spot.id !== initialSpot.id) {
                  try {
                    const nearestData = await api.getSurveyByToken(nearest.spot.id, false);
                    if (!active || manualSpotOverrideRef.current) return;
                    setSpot(nearestData.spot);
                    setSurvey(nearestData.survey);
                    setQrId(nearestData.qr?.id ?? null);
                    const nextAnswers: Record<string, string> = {};
                    for (const q of nearestData.survey?.questions || []) {
                      if (q.enabled) nextAnswers[q.label] = '';
                    }
                    setCustomAnswers(nextAnswers);
                  } catch {
                    // keep initial survey if switching fails
                  }
                }
              }
            },
            () => {
              if (!active) return;
              setGeoStatus('fallback');
            },
            { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 }
          );
        } else {
          setGeoStatus('fallback');
        }
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load visitor survey.');
      } finally {
        if (active) setLoading(false);
      }
    }

    initSurvey();

    return () => {
      active = false;
    };
  }, [token]);

  async function handleSelectSpot(nextSpotId: string) {
    const picked = allSpots.find((s) => s.id === nextSpotId);
    if (!picked) return;
    manualSpotOverrideRef.current = true;
    setSpot(picked);

    try {
      const nextData = await api.getSurveyByToken(picked.id, false);
      setSurvey(nextData.survey);
      setQrId(nextData.qr?.id ?? null);
      setCustomAnswers((prev) => {
        const merged: Record<string, string> = {};
        for (const q of nextData.survey?.questions || []) {
          if (q.enabled) merged[q.label] = prev[q.label] || '';
        }
        return merged;
      });
    } catch {
      // keep current survey state
    }
  }

  const spotDistances = useMemo(() => {
    const map = new Map<string, number>();
    if (!userCoords) return map;
    for (const s of allSpots) {
      map.set(s.id, distanceKm(userCoords.lat, userCoords.lng, s.latitude, s.longitude));
    }
    return map;
  }, [allSpots, userCoords]);

  const nearestInfo = useMemo(() => {
    if (!userCoords || allSpots.length === 0) return null;
    return findNearestSpot(userCoords.lat, userCoords.lng, allSpots);
  }, [userCoords, allSpots]);

  const groupedSpots = useMemo(() => {
    return CITY_ORDER.map((city) => {
      const list = allSpots.filter((s) => s.city === city);
      if (userCoords) {
        list.sort((a, b) => (spotDistances.get(a.id) ?? 9999) - (spotDistances.get(b.id) ?? 9999));
      }
      return { city, spots: list };
    }).filter((g) => g.spots.length > 0);
  }, [allSpots, userCoords, spotDistances]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!spot) return;

    if (!touristName.trim()) {
      setSubmitError('Please enter your tourist name.');
      return;
    }
    if (survey?.require_age && !age.trim()) {
      setSubmitError('Age is required for this LGU survey.');
      return;
    }
    if (survey?.require_nationality !== false && !nationality.trim()) {
      setSubmitError('Please enter your nationality.');
      return;
    }
    if (rating < 1 || rating > 5) {
      setSubmitError('Please select a 1 to 5 star rating.');
      return;
    }

    const enabledQuestions = (survey?.questions || []).filter((q) => q.enabled);
    for (const q of enabledQuestions) {
      if (q.required && !(customAnswers[q.label] || '').trim()) {
        setSubmitError(`Please answer required survey field: "${q.label}"`);
        return;
      }
    }

    const computedLocation = userCoords
      ? `${spot.name}, ${spot.city} — GPS (${userCoords.lat.toFixed(5)}, ${userCoords.lng.toFixed(5)})`
      : `${spot.name}, ${spot.city} (${spot.latitude.toFixed(4)}, ${spot.longitude.toFixed(4)})`;

    setSubmitError('');
    setSubmitting(true);
    try {
      const result = await api.submitFeedback({
        tourist_spot_id: spot.id,
        survey_id: survey?.id || 'srv-iligan',
        qr_code_id: qrId,
        tourist_name: touristName.trim(),
        age: age.trim() ? Number(age) : undefined,
        nationality: nationality.trim() || 'Not specified',
        detected_location: computedLocation,
        rating,
        comment: comment.trim(),
        custom_answers: customAnswers,
      });
      setSubmittedResult(result);
      if (onSubmitted) onSubmitted();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit survey.');
    } finally {
      setSubmitting(false);
    }
  }

  const enabledQuestions = (survey?.questions || []).filter((q) => q.enabled);

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between gap-4 mb-6">
        <a
          href="/tourist"
          className="inline-flex items-center gap-2 text-sm font-medium text-[#886139] hover:text-[#4C4335]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Tourist Explorer Map</span>
        </a>
        <a href="/" className="text-xs font-semibold text-[#DF7736] hover:underline">
          Main Gateway
        </a>
      </div>

      {loading && (
        <div className="bg-white border border-[#D8CFC4] rounded-xl p-8 text-sm text-[#886139]">
          Loading LGU visitor survey and detecting nearest tourist spot...
        </div>
      )}

      {!loading && loadError && (
        <div className="bg-white border border-red-200 rounded-xl p-8 text-center">
          <AlertCircle className="w-8 h-8 text-red-600 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#4C4335] mb-1">Unable to Open Survey</h2>
          <p className="text-sm text-[#6B5E50] mb-6">{loadError}</p>
          <a
            href="/tourist"
            className="inline-block px-4 py-2 bg-[#4C4335] text-white text-sm font-medium rounded-lg"
          >
            Return to Tourist Map
          </a>
        </div>
      )}

      {!loading && !loadError && spot && submittedResult && (
        <div className="bg-white border border-[#D8CFC4] rounded-xl p-8 text-center">
          <CheckCircle2 className="w-11 h-11 text-emerald-700 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-[#4C4335] mb-2">Tourist Survey & Check-In Recorded</h2>
          <p className="text-sm text-[#6B5E50] max-w-md mx-auto mb-6">
            Thank you for visiting <strong className="text-[#4C4335]">{submittedResult.spot_name}</strong>. Your
            rating and survey answers now update the {spot.city} LGU GIS dashboard and tourism planning reports.
          </p>
          <div className="grid grid-cols-3 gap-4 border-y border-[#E5DDD3] py-4 mb-6 text-left">
            <div>
              <div className="text-xs text-[#886139]">Reference ID</div>
              <div className="text-sm font-mono font-semibold text-[#4C4335]">{submittedResult.feedback_id}</div>
            </div>
            <div>
              <div className="text-xs text-[#886139]">Your Rating</div>
              <div className="text-sm font-mono font-semibold text-[#4C4335]">{submittedResult.rating} / 5</div>
            </div>
            <div>
              <div className="text-xs text-[#886139]">Updated Spot Avg</div>
              <div className="text-sm font-mono font-semibold text-[#DF7736]">
                {submittedResult.new_avg_rating.toFixed(2)} / 5
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {spot.facebook_url && (
              <a
                href={spot.facebook_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1877F2] text-white text-sm font-semibold rounded-lg"
              >
                <span>Visit Facebook Page</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
            <a
              href="/tourist"
              className="px-5 py-2.5 bg-[#DF7736] hover:bg-[#c86426] text-white text-sm font-semibold rounded-lg"
            >
              Return to Tourist Map
            </a>
          </div>
        </div>
      )}

      {!loading && !loadError && spot && !submittedResult && (
        <div className="bg-white border border-[#D8CFC4] rounded-xl overflow-hidden">
          <div className="px-6 py-5 border-b border-[#E5DDD3] bg-[#FAF8F5] flex items-center gap-4">
            {spot.image_url && (
              <img
                src={spot.image_url}
                alt={spot.name}
                className="w-20 h-20 rounded-lg object-cover border border-[#D8CFC4] shrink-0"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#886139] mb-1">
                <span>{spot.city}</span>
                <span aria-hidden="true">·</span>
                <span>{spot.category}</span>
                {nearestInfo && nearestInfo.spot.id === spot.id && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#DF7736]">
                      Nearest spot ({nearestInfo.km.toFixed(1)} km away)
                    </span>
                  </>
                )}
              </div>
              <h1 className="text-xl font-bold text-[#4C4335]">{spot.name}</h1>
              <div className="flex items-center gap-1.5 text-xs text-[#6B5E50] mt-1">
                <MapPin className="w-3.5 h-3.5 text-[#DF7736] shrink-0" />
                <span>{spot.address}</span>
              </div>
            </div>
          </div>

          {/* Dynamic LGU Survey Header */}
          {survey && (
            <div className="px-6 py-3.5 bg-[#FFF5EC] border-b border-[#F2DEC8]">
              <div className="text-xs font-bold text-[#DF7736]">{survey.title}</div>
              {survey.instructions && <p className="text-xs text-[#6B5E50] mt-0.5">{survey.instructions}</p>}
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {submitError && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Automatic GPS Nearest-Spot Destination Selector */}
            <div className="p-4 rounded-lg bg-[#FAF8F5] border border-[#E5DDD3] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="survey-spot-select" className="block text-xs font-bold text-[#4C4335]">
                  Where are you visiting right now? <span className="text-red-600">*</span>
                </label>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#886139]">
                  <LocateFixed className="w-3.5 h-3.5 text-[#DF7736]" />
                  <span>
                    {geoStatus === 'detecting'
                      ? 'Auto-detecting nearest spot via GPS...'
                      : geoStatus === 'gps'
                        ? 'GPS matched nearest spot automatically'
                        : 'Select your current destination'}
                  </span>
                </span>
              </div>

              <select
                id="survey-spot-select"
                value={spot.id}
                onChange={(e) => handleSelectSpot(e.target.value)}
                className="w-full px-3 py-2 text-sm font-medium border border-[#D8CFC4] rounded-lg bg-white text-[#4C4335] focus:outline-none focus:border-[#DF7736]"
              >
                {groupedSpots.map((grp) => (
                  <optgroup key={grp.city} label={grp.city}>
                    {grp.spots.map((s) => {
                      const km = spotDistances.get(s.id);
                      const isNearest = nearestInfo?.spot.id === s.id;
                      const distLabel =
                        km !== undefined
                          ? isNearest
                            ? ` — Nearest (${km.toFixed(1)} km)`
                            : ` (${km.toFixed(1)} km)`
                          : '';
                      return (
                        <option key={s.id} value={s.id}>
                          {s.name}
                          {distLabel}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* Tourist Name, Age, Nationality */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-6">
                <label htmlFor="survey-name" className="block text-xs font-semibold text-[#4C4335] mb-1.5">
                  Tourist Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="survey-name"
                  type="text"
                  value={touristName}
                  onChange={(e) => setTouristName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3 py-2 text-sm border border-[#D8CFC4] rounded-lg text-[#4C4335] focus:outline-none focus:border-[#DF7736]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="survey-age" className="block text-xs font-semibold text-[#4C4335] mb-1.5">
                  Age {survey?.require_age && <span className="text-red-600">*</span>}
                </label>
                <input
                  id="survey-age"
                  type="number"
                  min={5}
                  max={110}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="25"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D8CFC4] rounded-lg text-[#4C4335] focus:outline-none focus:border-[#DF7736]"
                />
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="survey-nationality" className="block text-xs font-semibold text-[#4C4335] mb-1.5">
                  Nationality {survey?.require_nationality !== false && <span className="text-red-600">*</span>}
                </label>
                <input
                  id="survey-nationality"
                  type="text"
                  value={nationality}
                  onChange={(e) => setNationality(e.target.value)}
                  placeholder="Filipino"
                  className="w-full px-3 py-2 text-sm border border-[#D8CFC4] rounded-lg text-[#4C4335] focus:outline-none focus:border-[#DF7736]"
                />
              </div>
            </div>

            {/* 6 Dynamic LGU Survey Questions edited in GIS */}
            {enabledQuestions.length > 0 && (
              <div className="p-4 rounded-lg bg-[#FAF8F5] border border-[#E5DDD3] space-y-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#886139]">
                  {spot.city} Visitor Experience Survey ({enabledQuestions.length} Questions)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {enabledQuestions.map((q) => (
                    <div key={q.id}>
                      <label className="block text-xs font-semibold text-[#4C4335] mb-1.5">
                        {q.label} {q.required && <span className="text-red-600">*</span>}
                      </label>
                      {q.type === 'select' && q.options && q.options.length > 0 ? (
                        <select
                          value={customAnswers[q.label] || ''}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({ ...prev, [q.label]: e.target.value }))
                          }
                          className="w-full px-3 py-2 text-sm border border-[#D8CFC4] rounded-lg bg-white text-[#4C4335] focus:outline-none focus:border-[#DF7736]"
                        >
                          <option value="">Select an option...</option>
                          {q.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={customAnswers[q.label] || ''}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({ ...prev, [q.label]: e.target.value }))
                          }
                          placeholder="Enter your answer..."
                          className="w-full px-3 py-2 text-sm border border-[#D8CFC4] rounded-lg bg-white text-[#4C4335] focus:outline-none focus:border-[#DF7736]"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 1-5 Star Rating */}
            <div>
              <label className="block text-xs font-semibold text-[#4C4335] mb-2">
                Rating on Place (1–5 Stars) <span className="text-red-600">*</span>
              </label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} out of 5 stars`}
                    className={`p-2 rounded-lg border ${
                      rating >= star
                        ? 'bg-[#FFF5E6] border-[#FFB53E] text-[#DF7736]'
                        : 'bg-white border-[#D8CFC4] text-[#D8CFC4] hover:text-[#FFB53E]'
                    }`}
                  >
                    <Star className={`w-5 h-5 ${rating >= star ? 'fill-[#FFB53E]' : ''}`} />
                  </button>
                ))}
                <span className="text-xs font-mono text-[#886139] ml-2">
                  {rating > 0 ? `${rating} / 5` : 'Select rating'}
                </span>
              </div>
            </div>

            {/* Text Review */}
            <div>
              <label htmlFor="survey-comment" className="block text-xs font-semibold text-[#4C4335] mb-1.5">
                Review on Place
              </label>
              <textarea
                id="survey-comment"
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share your review about staff friendliness, cleanliness, safety, or overall experience..."
                className="w-full px-3 py-2 text-sm border border-[#D8CFC4] rounded-lg text-[#4C4335] focus:outline-none focus:border-[#DF7736]"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <a
                href="/tourist"
                className="px-4 py-2 text-sm font-medium text-[#886139] hover:bg-[#FAF8F5] rounded-lg"
              >
                Cancel
              </a>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 bg-[#DF7736] hover:bg-[#c86426] disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
              >
                {submitting ? 'Submitting...' : 'Submit Survey'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
