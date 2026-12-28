import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AlertTriangle, Download, Loader2, Upload } from 'lucide-react';
import type {
  BuddySample,
  DashboardSummary,
  DeviceType,
  HealthResponse,
  Lang,
  MonitorRecord,
  NavTab,
  ReadingRecord,
  SampleScenario,
} from './types';
import { api } from './lib/api';
import {
  exportStateJson,
  importStateJson,
  loadPersistedState,
  savePersistedState,
  type PersistedAppState,
} from './lib/stateStore';
import { Header } from './components/Header';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { CheckReadingView } from './components/CheckReadingView';
import { BuddyCheckView } from './components/BuddyCheckView';
import { MonitorsView } from './components/MonitorsView';
import { SupervisorView } from './components/SupervisorView';

export const App: React.FC = () => {
  const initialLoaded = useRef(loadPersistedState());
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [persisted, setPersisted] = useState<PersistedAppState>(initialLoaded.current.state);
  const persistedRef = useRef<PersistedAppState>(initialLoaded.current.state);
  const saveTimerRef = useRef<number | null>(null);
  const [stateNotice, setStateNotice] = useState<string | null>(initialLoaded.current.warning);

  const activeTab = persisted.activeTab;
  const lang = persisted.lang;

  // Debounced background persistence for child form/device changes — avoids
  // re-rendering the entire <App> tree or blocking the main thread on localStorage!
  const persistQuietly = useCallback((patch: Partial<PersistedAppState>) => {
    persistedRef.current = { ...persistedRef.current, ...patch };
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      savePersistedState(persistedRef.current);
    }, 250);
  }, []);

  const updatePersisted = useCallback((patch: Partial<PersistedAppState>) => {
    setPersisted((prev) => {
      const next = { ...prev, ...patch };
      persistedRef.current = next;
      savePersistedState(next);
      return next;
    });
  }, []);

  const setActiveTab = useCallback((tab: NavTab) => updatePersisted({ activeTab: tab }), [updatePersisted]);
  const setLang = useCallback((l: Lang) => updatePersisted({ lang: l }), [updatePersisted]);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [monitors, setMonitors] = useState<MonitorRecord[]>([]);
  const [scenarios, setScenarios] = useState<SampleScenario[]>([]);
  const [buddyPair, setBuddyPair] = useState<{
    reference: BuddySample;
    field: BuddySample;
  } | null>(null);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [readings, setReadings] = useState<ReadingRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      setLoadError(null);
      const [h, m, s, d, r] = await Promise.all([
        api.getHealth(),
        api.getMonitors(),
        api.getSamples(),
        api.getDashboard(),
        api.getReadings(),
      ]);
      setHealth(h);
      setMonitors(m);
      setScenarios(s.scenarios);
      setBuddyPair(s.buddy_check_pair);
      setDashboard(d);
      setReadings(r);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to reach backend API at /api (expected http://localhost:8000).',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshLiveState = useCallback(async () => {
    try {
      const [m, d, r] = await Promise.all([
        api.getMonitors(),
        api.getDashboard(),
        api.getReadings(),
      ]);
      setMonitors(m);
      setDashboard(d);
      setReadings(r);
    } catch {
      // Keep previous state visible on transient refresh error
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleTabChange = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === 'monitors' || tab === 'supervisor' || tab === 'buddy') {
      refreshLiveState();
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await api.resetDemo();
      await loadAll();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to reset demo state.');
    } finally {
      setResetting(false);
    }
  };

  const handleExportState = () => {
    const json = exportStateJson(persistedRef.current);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pakka-reading-state-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportState = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { state, error } = importStateJson(text);
      if (error) {
        setStateNotice(`Import failed: ${error}`);
      } else {
        setPersisted(state);
        setStateNotice('Workspace state imported successfully.');
      }
    } finally {
      e.target.value = '';
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="bg-app-mesh relative flex min-h-screen flex-col overflow-x-clip text-slate-900">
        <AmbientBackdrop />
        <Header
          activeTab={activeTab}
          onTabChange={handleTabChange}
          lang={lang}
          onLangChange={setLang}
          health={health}
          onResetDemo={handleResetDemo}
          resetting={resetting}
        />

        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-6 sm:px-6">
          {stateNotice && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-200 bg-cyan-50/90 px-4 py-2.5 text-xs font-semibold text-cyan-900 backdrop-blur-sm">
              <span>{stateNotice}</span>
              <button
                type="button"
                onClick={() => setStateNotice(null)}
                className="cursor-pointer font-bold text-cyan-700 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}
          {loading ? (
            <div className="glass-panel flex items-center justify-center gap-3 rounded-3xl p-12 text-sm font-bold text-cyan-900">
              <Loader2 className="h-5 w-5 animate-spin text-cyan-600" />
              Connecting to Pakka Reading service…
            </div>
          ) : loadError ? (
            <div className="rounded-3xl border border-rose-200 bg-rose-50/90 p-6 text-rose-900 backdrop-blur-md">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div className="space-y-2">
                  <h2 className="text-sm font-bold">Could not load backend data</h2>
                  <p className="text-sm text-rose-800">{loadError}</p>
                  <button
                    type="button"
                    onClick={loadAll}
                    className="inline-flex cursor-pointer items-center rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800"
                  >
                    Retry Connection
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ display: 'none' }}
                transition={{
                  duration: 0.18,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                {activeTab === 'check' && (
                  <CheckReadingView
                    monitors={monitors}
                    scenarios={scenarios}
                    lang={lang}
                    initialModality={persistedRef.current.activeModality}
                    initialMonitorId={persistedRef.current.selectedMonitorId}
                    initialChecklist={persistedRef.current.checklist}
                    initialWorkerContext={persistedRef.current.workerContext}
                    onStateChange={persistQuietly}
                    onReadingVerified={refreshLiveState}
                  />
                )}
                {activeTab === 'buddy' && (
                  <BuddyCheckView
                    monitors={monitors}
                    buddyPair={buddyPair}
                    initialModality={persistedRef.current.buddyModality}
                    onModalityChange={(m: DeviceType) => persistQuietly({ buddyModality: m })}
                    onBuddyCheckComplete={refreshLiveState}
                  />
                )}
                {activeTab === 'monitors' && <MonitorsView monitors={monitors} />}
                {activeTab === 'supervisor' && (
                  <SupervisorView dashboard={dashboard} readings={readings} />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>

        <footer className="border-t border-cyan-900/10 bg-white/60 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-600 sm:px-6">
            <span className="font-medium">
              Pakka Reading · 3D Clinical BP Verification & ISO 81060-2 Buddy Check
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={importInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportState}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleExportState}
                className="inline-flex cursor-pointer items-center gap-1 font-semibold text-slate-600 hover:text-cyan-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1 font-semibold text-slate-600 hover:text-cyan-800"
              >
                <Upload className="h-3.5 w-3.5" />
                Import JSON
              </button>
              {health && (
                <span className="rounded-full bg-white/80 px-2.5 py-0.5 font-semibold text-cyan-900 ring-1 ring-inset ring-cyan-200">
                  v{health.version} · {health.gemini_configured ? 'Gemini 3.5 Live' : 'Demo Mode'}
                </span>
              )}
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resetting}
                className="cursor-pointer font-bold text-cyan-700 hover:text-cyan-950 hover:underline disabled:opacity-50"
              >
                Reset Demo
              </button>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
};

export default App;
