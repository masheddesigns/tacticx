import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Navbar } from './components/layout/Navbar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { Footer } from './components/layout/Footer';
import { ApplicationErrorBoundary } from './components/common/ApplicationErrorBoundary';
import { LoadingSpinner } from './components/common/LoadingSpinner';
import { DashboardPage } from './pages/DashboardPage';
import { SlipBuilderProvider } from './context/SlipBuilderContext';
import { TimeZoneProvider } from './context/TimeZoneContext';
import { ThemeProvider } from './context/ThemeContext';
import { SlipBuilderDrawer } from './components/sports/SlipBuilderDrawer';

const MatchExplorerPage = lazy(() =>
  import('./pages/MatchExplorerPage').then((m) => ({ default: m.MatchExplorerPage }))
);
const MatchIntelligencePage = lazy(() =>
  import('./pages/MatchIntelligencePage').then((m) => ({ default: m.MatchIntelligencePage }))
);
const TeamsPage = lazy(() =>
  import('./pages/TeamsPage').then((m) => ({ default: m.TeamsPage }))
);
const SystemStatusPage = lazy(() =>
  import('./pages/SystemStatusPage').then((m) => ({ default: m.SystemStatusPage }))
);
const MonitoringPage = lazy(() =>
  import('./pages/MonitoringPage').then((m) => ({ default: m.MonitoringPage }))
);
const ResearchPage = lazy(() =>
  import('./pages/ResearchPage').then((m) => ({ default: m.ResearchPage }))
);
const ValidationPage = lazy(() =>
  import('./pages/ValidationPage').then((m) => ({ default: m.ValidationPage }))
);
const EvidencePage = lazy(() =>
  import('./pages/EvidencePage').then((m) => ({ default: m.EvidencePage }))
);
const ShadowPage = lazy(() =>
  import('./pages/ShadowPage').then((m) => ({ default: m.ShadowPage }))
);
const ModelGovernancePage = lazy(() =>
  import('./pages/ModelGovernancePage').then((m) => ({ default: m.ModelGovernancePage }))
);
const OperationsPage = lazy(() =>
  import('./pages/OperationsPage').then((m) => ({ default: m.OperationsPage }))
);
const CricketPage = lazy(() =>
  import('./pages/CricketPage').then((m) => ({ default: m.CricketPage }))
);
const CricketMatchDetailPage = lazy(() =>
  import('./pages/CricketMatchDetailPage').then((m) => ({ default: m.CricketMatchDetailPage }))
);
const BasketballPage = lazy(() =>
  import('./pages/BasketballPage').then((m) => ({ default: m.BasketballPage }))
);
const BasketballMatchDetailPage = lazy(() =>
  import('./pages/BasketballMatchDetailPage').then((m) => ({ default: m.BasketballMatchDetailPage }))
);
const TennisPage = lazy(() =>
  import('./pages/TennisPage').then((m) => ({ default: m.TennisPage }))
);
const TennisMatchDetailPage = lazy(() =>
  import('./pages/TennisMatchDetailPage').then((m) => ({ default: m.TennisMatchDetailPage }))
);
const ReleasesPage = lazy(() =>
  import('./pages/ReleasesPage').then((m) => ({ default: m.ReleasesPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export const App: React.FC = () => {
  return (
    <ApplicationErrorBoundary>
      <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TimeZoneProvider>
        <SlipBuilderProvider>
        <BrowserRouter>
          <div className="flex flex-col min-h-screen bg-surface-base text-slate-900 dark:text-slate-100 font-sans selection:bg-brand-500/20 selection:text-brand-500">
            <Navbar />
            <main className="flex-1 pb-20 md:pb-0">
              <Suspense
                fallback={
                  <div className="max-w-7xl mx-auto px-4 py-16 flex items-center justify-center">
                    <LoadingSpinner label="Preparing TacticX Match Intelligence Workspace..." />
                  </div>
                }
              >
                <Routes>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/matches" element={<MatchExplorerPage />} />
                  <Route path="/matches/:matchId" element={<MatchIntelligencePage />} />
                  <Route path="/teams" element={<TeamsPage />} />
                  <Route path="/teams/:teamId" element={<TeamsPage />} />
                  <Route path="/system" element={<SystemStatusPage />} />
                  <Route path="/monitoring" element={<MonitoringPage />} />
                  <Route path="/research" element={<ResearchPage />} />
                  <Route path="/validation" element={<ValidationPage />} />
                  <Route path="/evidence" element={<EvidencePage />} />
                  <Route path="/shadow" element={<ShadowPage />} />
                  <Route path="/model-governance" element={<ModelGovernancePage />} />
                  <Route path="/operations" element={<OperationsPage />} />
                  <Route path="/cricket" element={<CricketPage />} />
                  <Route path="/cricket/matches/:eventId" element={<CricketMatchDetailPage />} />
                  <Route path="/basketball" element={<BasketballPage />} />
                  <Route path="/basketball/matches/:eventId" element={<BasketballMatchDetailPage />} />
                  <Route path="/tennis" element={<TennisPage />} />
                  <Route path="/tennis/matches/:eventId" element={<TennisMatchDetailPage />} />
                  <Route path="/releases" element={<ReleasesPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </main>
            <Footer />
            <MobileBottomNav />
            <SlipBuilderDrawer />
          </div>
        </BrowserRouter>
        </SlipBuilderProvider>
        </TimeZoneProvider>
      </QueryClientProvider>
      </ThemeProvider>
    </ApplicationErrorBoundary>
  );
};

export default App;
