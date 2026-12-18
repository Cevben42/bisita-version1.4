import { lazy, Suspense, useEffect } from 'react';

const GatewayApp = lazy(() => import('./apps/GatewayApp'));
const TouristApp = lazy(() => import('./apps/TouristApp'));
const StaffApp = lazy(() => import('./apps/StaffApp'));
const SurveyApp = lazy(() => import('./apps/SurveyApp'));

type PortalRoute = 'gateway' | 'tourist' | 'staff' | 'survey';

function resolvePortalRoute(): PortalRoute {
  const pathname = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);

  if (params.has('survey')) {
    return 'survey';
  }

  if (
    pathname === '/survey' ||
    pathname === '/survey.html' ||
    pathname.startsWith('/survey/')
  ) {
    return 'survey';
  }

  if (
    pathname === '/tourist' ||
    pathname === '/tourist.html' ||
    pathname === '/explore' ||
    pathname.startsWith('/explore/')
  ) {
    return 'tourist';
  }

  if (
    pathname === '/staff' ||
    pathname === '/staff.html' ||
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/')
  ) {
    return 'staff';
  }

  return 'gateway';
}

const ROUTE_TITLES: Record<PortalRoute, string> = {
  gateway: 'BisiTa — LGU Tourism SDSS Gateway',
  tourist: 'BisiTa — Public Tourist Explorer',
  staff: 'BisiTa — LGU Tourism Staff Portal',
  survey: 'BisiTa — Visitor Feedback Survey',
};

export default function App() {
  const portal = resolvePortalRoute();

  useEffect(() => {
    document.title = ROUTE_TITLES[portal];
  }, [portal]);

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-sm text-[#886139]">
          Loading BisiTa portal...
        </div>
      }
    >
      {portal === 'tourist' && <TouristApp />}
      {portal === 'staff' && <StaffApp />}
      {portal === 'survey' && <SurveyApp />}
      {portal === 'gateway' && <GatewayApp />}
    </Suspense>
  );
}
