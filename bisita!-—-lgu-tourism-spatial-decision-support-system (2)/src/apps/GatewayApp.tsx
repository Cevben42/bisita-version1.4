import { useEffect, useState } from 'react';
import { ArrowRight, Compass, Lock, MapPin, ShieldCheck } from 'lucide-react';
import type { LguCity } from '../types/bisita';

const LANDMARKS: Array<{
  src: string;
  name: string;
  city: LguCity;
}> = [
  {
    src: '/assets/aistudio/maria_cristina_falls_32a9d494.jpg',
    name: 'Maria Cristina Falls',
    city: 'Iligan City',
  },
  {
    src: '/assets/aistudio/tinago_falls_9289ad68.jpg',
    name: 'Tinago Falls',
    city: 'Iligan City',
  },
  {
    src: '/assets/aistudio/cdo_whitewater_rafting_e2bbd14e.jpeg',
    name: 'Cagayan de Oro River Whitewater Rafting',
    city: 'Cagayan De Oro City',
  },
  {
    src: '/assets/aistudio/gardens_of_malasag_7fc9251b.jpg',
    name: 'Gardens of Malasag Eco-Tourism Village',
    city: 'Cagayan De Oro City',
  },
  {
    src: '/assets/aistudio/amaya_view_bc3d993b.jpeg',
    name: 'Amaya View',
    city: 'Cagayan De Oro City',
  },
  {
    src: '/assets/aistudio/hoyohoy_stone_chapel_c3cc19a6.jpeg',
    name: 'Hoyohoy Highland Stone Chapel Adventure Park',
    city: 'Tangub City',
  },
  {
    src: '/assets/aistudio/belvedere_hoyohoy_viewdeck_ce66d758.jpeg',
    name: 'Belvedere (Hoyohoy View Deck)',
    city: 'Tangub City',
  },
  {
    src: '/assets/aistudio/asenso_global_gardens_1e688cf9.jpeg',
    name: 'Asenso Global Gardens',
    city: 'Tangub City',
  },
  {
    src: '/assets/aistudio/tangub_christmas_symbols_festival_8cfba234.jpeg',
    name: 'Tangub City Christmas Symbols Festival',
    city: 'Tangub City',
  },
];

const LGU_CITIES: LguCity[] = ['Iligan City', 'Cagayan De Oro City', 'Tangub City'];

export default function GatewayApp() {
  const [landmarkIdx, setLandmarkIdx] = useState(0);
  const [selectedCity, setSelectedCity] = useState<LguCity>('Iligan City');

  // Rotate landmark photo every 60 seconds (1 minute)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLandmarkIdx((prev) => (prev + 1) % LANDMARKS.length);
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const currentLandmark = LANDMARKS[landmarkIdx];
  const staffHref = `/staff?city=${encodeURIComponent(selectedCity)}`;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#4C4335] flex flex-col">
      <header className="border-b border-[#E5DDD3] bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-[#DF7736]" />
            <span className="font-display font-bold tracking-tight text-lg text-[#4C4335]">
              BisiTa
            </span>
            <span className="text-xs text-[#886139] hidden sm:inline">LGU Tourism SDSS</span>
          </div>

          <div className="flex items-center gap-3 text-xs font-semibold">
            <a
              href="/tourist"
              className="px-3.5 py-2 rounded-lg border border-[#D8CFC4] text-[#4C4335] hover:border-[#DF7736] hover:text-[#DF7736]"
            >
              Tourist Entrance
            </a>
            <a
              href="/staff"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4C4335] text-white hover:bg-[#383126]"
            >
              <Lock className="w-3.5 h-3.5 text-[#FFB53E]" />
              <span>Tourism Staff Entrance</span>
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#886139]">
                Spatial Decision Information System
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#4C4335]">
                Where are we going?
              </h1>
              <p className="text-sm text-[#6B5E50] leading-relaxed">
                Public visitors and LGU staff enter through separated portals. Pick a municipality for LGU GIS access or open the public tourist map.
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="gateway-lgu" className="block text-xs font-semibold text-[#4C4335]">
                LGU Tourism Staff Portal
              </label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <select
                  id="gateway-lgu"
                  aria-label="Select LGU destination"
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value as LguCity)}
                  className="flex-1 px-3.5 py-3 text-sm font-medium bg-white border border-[#D8CFC4] rounded-lg text-[#4C4335] focus:outline-none focus:border-[#DF7736]"
                >
                  {LGU_CITIES.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>

                <a
                  href={staffHref}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#DF7736] hover:bg-[#c86426] text-white text-sm font-semibold rounded-lg whitespace-nowrap shrink-0"
                >
                  <span>Enter Staff View</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E5DDD3] flex flex-wrap items-center gap-3">
              <a
                href="/tourist"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#D8CFC4] hover:border-[#DF7736] text-xs font-semibold text-[#4C4335] rounded-lg"
              >
                <Compass className="w-4 h-4 text-[#DF7736]" />
                <span>Open Tourist Explorer Map</span>
              </a>
              <a
                href="/survey"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#D8CFC4] hover:border-[#DF7736] text-xs font-semibold text-[#4C4335] rounded-lg"
              >
                <span>Open Visitor Survey</span>
              </a>
            </div>

            <div className="flex items-start gap-2 text-[11px] text-[#886139]">
              <ShieldCheck className="w-4 h-4 text-[#DF7736] shrink-0 mt-0.5" />
              <span>
                Isolated portal routes: Tourist Explorer, Tourism Staff GIS, and QR Survey operate independently with no cross-portal switching.
              </span>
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
