import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { LandingPage } from './components/landing/LandingPage';
import { shouldBypassLanding } from './utils/landingRouting';

// Lazy-load the full SQL workstation so the Landing Page never fetches
// CodeMirror, sql.js, or spawns the SQLite Web Worker until entry.
const WorkspaceShell = lazy(() =>
  import('./components/layout/WorkspaceShell').then((m) => ({
    default: m.WorkspaceShell,
  }))
);

type AppView = 'landing' | 'workstation';
type EntryIntent = 'default' | 'daily';

function getInitialView(): AppView {
  if (typeof window === 'undefined') return 'landing';
  return shouldBypassLanding(window.location.hash, window.location.search)
    ? 'workstation'
    : 'landing';
}

function WorkstationLoadingFrame() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-screen w-screen items-center justify-center bg-[#0B0D10] text-[#8B949E]"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="text-sm font-semibold tracking-[0.16em] text-[#E6EDF3]">
          GOING DARK
        </span>
        <span className="font-mono text-xs text-[#656E78]">
          Mounting read-only SQLite workstation…
        </span>
      </div>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState<AppView>(getInitialView);
  const [entryIntent, setEntryIntent] = useState<EntryIntent>('default');

  // If a shared community case hash (#case=... or #/play/...) is pasted/navigated
  // while on the Landing Page, bypass immediately into the workstation.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHashChange = () => {
      if (shouldBypassLanding(window.location.hash, window.location.search)) {
        setEntryIntent('default');
        setView('workstation');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleStartInvestigation = useCallback(() => {
    setEntryIntent('default');
    setView('workstation');
  }, []);

  const handlePlayDailyCase = useCallback(() => {
    setEntryIntent('daily');
    setView('workstation');
  }, []);

  const handleReturnHome = useCallback(() => {
    setEntryIntent('default');
    setView('landing');
  }, []);

  if (view === 'landing') {
    return (
      <LandingPage
        onStartInvestigation={handleStartInvestigation}
        onPlayDailyCase={handlePlayDailyCase}
      />
    );
  }

  return (
    <Suspense fallback={<WorkstationLoadingFrame />}>
      <WorkspaceShell
        initialCaseIntent={entryIntent}
        onReturnHome={handleReturnHome}
      />
    </Suspense>
  );
}
