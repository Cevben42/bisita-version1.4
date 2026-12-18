import { useEffect, useState } from 'react';
import { AlertCircle, Compass, KeyRound, Lock, LogOut, MapPin } from 'lucide-react';
import { api, getStoredToken, setStoredToken } from '../lib/api';
import type { LguCity, User } from '../types/bisita';
import { LguWorkspace, type WorkspaceTab } from '../components/LguWorkspace';

const LANDMARKS: Array<{ src: string; name: string; city: LguCity }> = [
  { src: '/assets/aistudio/maria_cristina_falls_32a9d494.jpg', name: 'Maria Cristina Falls', city: 'Iligan City' },
  { src: '/assets/aistudio/tinago_falls_9289ad68.jpg', name: 'Tinago Falls', city: 'Iligan City' },
  { src: '/assets/aistudio/cdo_whitewater_rafting_e2bbd14e.jpeg', name: 'Cagayan de Oro River Whitewater Rafting', city: 'Cagayan De Oro City' },
  { src: '/assets/aistudio/gardens_of_malasag_7fc9251b.jpg', name: 'Gardens of Malasag Eco-Tourism Village', city: 'Cagayan De Oro City' },
  { src: '/assets/aistudio/hoyohoy_stone_chapel_c3cc19a6.jpeg', name: 'Hoyohoy Highland Stone Chapel', city: 'Tangub City' },
  { src: '/assets/aistudio/asenso_global_gardens_1e688cf9.jpeg', name: 'Asenso Global Gardens', city: 'Tangub City' },
];

const REGION_KEY_MAP: Record<string, { city: LguCity; defaultUser: string }> = {
  ILIGAN: { city: 'Iligan City', defaultUser: 'john_iligan' },
  CAGAYAN: { city: 'Cagayan De Oro City', defaultUser: 'john_cdo' },
  TANGUB: { city: 'Tangub City', defaultUser: 'john_tangub' },
};

const PERSONNEL_PRESETS: Array<{ label: string; regionKey: string; username: string; pass: string }> = [
  { label: 'John Personnel (Iligan)', regionKey: 'ILIGAN', username: 'john_iligan', pass: 'bisita123' },
  { label: 'John Personnel (CDO)', regionKey: 'CAGAYAN', username: 'john_cdo', pass: 'bisita123' },
  { label: 'John Personnel (Tangub)', regionKey: 'TANGUB', username: 'john_tangub', pass: 'bisita123' },
  { label: 'System Admin (Iligan)', regionKey: 'ILIGAN', username: 'admin', pass: 'admin123' },
];

export default function StaffApp() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');

  const [landmarkIdx, setLandmarkIdx] = useState(0);
  const [regionKey, setRegionKey] = useState('');
  const [username, setUsername] = useState('john_iligan');
  const [password, setPassword] = useState('bisita123');
  const [loginError, setLoginError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    api
      .me()
      .then((res) => {
        if (res.user && (res.user.role === 'admin' || res.user.role === 'lgu_personnel')) {
          setUser(res.user);
        } else {
          setStoredToken(null);
        }
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  // Rotate landmark every 60 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLandmarkIdx((prev) => (prev + 1) % LANDMARKS.length);
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  function handleRegionKeyChange(value: string) {
    const upper = value.toUpperCase();
    setRegionKey(upper);
    setLoginError('');
    const matched = REGION_KEY_MAP[upper.trim()];
    if (matched && username.startsWith('john_')) {
      setUsername(matched.defaultUser);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    const cleanedKey = regionKey.trim().toUpperCase();
    if (!cleanedKey) {
      setLoginError('Region Key is required (ILIGAN, CAGAYAN, or TANGUB).');
      return;
    }
    if (!username.trim() || !password.trim()) {
      setLoginError('Username and password are required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.login(username.trim(), password, cleanedKey);
      if (res.user.role !== 'admin' && res.user.role !== 'lgu_personnel') {
        setLoginError('Restricted to authorized LGU tourism personnel.');
        return;
      }
      setStoredToken(res.token);
      setUser(res.user);
      setActiveTab('overview');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setActiveTab('overview');
  }

  async function handleExit() {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setStoredToken(null);
    window.location.href = '/';
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-sm text-[#886139]">
        Verifying LGU staff session...
      </div>
    );
  }

  if (user) {
    return (
      <LguWorkspace
        user={user}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onLogout={handleLogout}
        onExit={handleExit}
        onDataMutated={() => {}}
      />
    );
  }

  const currentLandmark = LANDMARKS[landmarkIdx];
  const matchedJurisdiction = REGION_KEY_MAP[regionKey.trim().toUpperCase()]?.city;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#4C4335] flex flex-col">
      <header className="border-b border-[#E5DDD3] bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-[#DF7736]" />
            <span className="font-display font-bold tracking-tight text-lg text-[#4C4335]">
              BisiTa SDSS
            </span>
            <span className="text-xs text-[#886139]">· LGU Tourism Staff Portal</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#886139]">
              <Lock className="w-3.5 h-3.5 text-[#DF7736]" />
              <span>Region-Key Authenticated Access</span>
            </div>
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

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 bg-white border border-[#D8CFC4] rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#DF7736]">
                Tourism Staff Entrance
              </p>
              <h1 className="font-display text-2xl font-bold text-[#4C4335] mt-1">
                Where are we going?
              </h1>
              <p className="text-xs text-[#6B5E50] mt-1">
                Enter your assigned Region Key and credentials to manage GIS layers, edit visitor surveys, and export LGU data.
              </p>
            </div>

            {loginError && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="staff-region-key" className="block text-xs font-semibold text-[#4C4335]">
                    Region Key
                  </label>
                  {matchedJurisdiction && (
                    <span className="text-[11px] font-semibold text-emerald-700">
                      {matchedJurisdiction}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#886139] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="staff-region-key"
                    type="text"
                    value={regionKey}
                    onChange={(e) => handleRegionKeyChange(e.target.value)}
                    placeholder="ILIGAN, CAGAYAN, or TANGUB"
                    autoComplete="off"
                    className="w-full pl-9 pr-3 py-2.5 text-sm font-mono uppercase tracking-wider bg-white border border-[#D8CFC4] rounded-lg focus:outline-none focus:border-[#DF7736]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="staff-username" className="block text-xs font-semibold text-[#4C4335] mb-1">
                  Personnel Username
                </label>
                <input
                  id="staff-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D8CFC4] rounded-lg focus:outline-none focus:border-[#DF7736]"
                />
              </div>

              <div>
                <label htmlFor="staff-password" className="block text-xs font-semibold text-[#4C4335] mb-1">
                  Password
                </label>
                <input
                  id="staff-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D8CFC4] rounded-lg focus:outline-none focus:border-[#DF7736]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-[#DF7736] hover:bg-[#c86426] disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
              >
                {submitting
                  ? 'Signing in...'
                  : matchedJurisdiction
                    ? `Sign In to ${matchedJurisdiction}`
                    : 'Sign In to LGU GIS'}
              </button>
            </form>

            <div className="pt-4 border-t border-[#E5DDD3]">
              <p className="text-[11px] font-semibold text-[#886139] mb-2">
                Personnel Quick Select (Region Keys: ILIGAN · CAGAYAN · TANGUB)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {PERSONNEL_PRESETS.map((acc) => (
                  <button
                    key={`${acc.username}-${acc.regionKey}`}
                    type="button"
                    onClick={() => {
                      setRegionKey(acc.regionKey);
                      setUsername(acc.username);
                      setPassword(acc.pass);
                      setLoginError('');
                    }}
                    className="text-left p-2 rounded-lg border border-[#E5DDD3] hover:border-[#DF7736] hover:bg-[#FAF8F5]"
                  >
                    <div className="text-xs font-semibold text-[#4C4335] truncate">{acc.label}</div>
                    <div className="text-[11px] font-mono text-[#886139] truncate">
                      Key: {acc.regionKey} · {acc.username}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="bg-white border border-[#D8CFC4] rounded-xl overflow-hidden">
              <div className="aspect-[16/10] w-full bg-[#EAE3D9] overflow-hidden">
                <img
                  src={currentLandmark.src}
                  alt={currentLandmark.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="px-4 py-3 border-t border-[#E5DDD3] flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-[#DF7736] shrink-0" />
                  <span className="font-semibold text-[#4C4335] truncate">{currentLandmark.name}</span>
                  <span className="text-[#886139] truncate hidden sm:inline">
                    · {currentLandmark.city}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#886139] shrink-0">
                  {landmarkIdx + 1} / {LANDMARKS.length} · 1m cycle
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
