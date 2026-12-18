import { useState } from 'react';
import { Compass, LogOut } from 'lucide-react';
import { SurveyCheckInView } from '../components/SurveyCheckInView';

export default function SurveyApp() {
  const [token] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('survey')?.trim();
    if (fromQuery) return fromQuery;
    const match = window.location.pathname.match(/^\/survey\/([^/]+)$/);
    if (match && match[1] && !match[1].endsWith('.html')) {
      return decodeURIComponent(match[1]);
    }
    return '';
  });

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#4C4335]">
      <header className="bg-white border-b border-[#E5DDD3]">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-[#DF7736]" />
            <span className="font-display font-bold text-base text-[#4C4335]">
              BisiTa Visitor Survey
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <a
              href="/tourist"
              className="px-3.5 py-2 rounded-lg border border-[#D8CFC4] hover:border-[#DF7736] text-xs font-semibold text-[#4C4335]"
            >
              Tourist Map
            </a>
            <a
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#4C4335] hover:bg-[#383126] text-xs font-semibold text-white"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Exit</span>
            </a>
          </div>
        </div>
      </header>

      <SurveyCheckInView token={token} />
    </div>
  );
}
