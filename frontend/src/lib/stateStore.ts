import type { ChecklistState, DeviceType, Lang, NavTab } from '../types';

export const STATE_STORAGE_KEY = 'pakka_reading_state';
export const STATE_SCHEMA_VERSION = 2;

export interface PersistedAppState {
  version: number;
  updatedAt: string;
  activeTab: NavTab;
  lang: Lang;
  activeModality: DeviceType;
  selectedMonitorId: string;
  checklist: ChecklistState;
  workerContext: string;
  quickTags: string[];
  buddyModality: DeviceType;
  notes: string;
}

const VALID_TABS = new Set<NavTab>(['check', 'buddy', 'monitors', 'supervisor']);
const VALID_LANGS = new Set<Lang>(['en', 'hi', 'te']);
const VALID_DEVICES = new Set<DeviceType>([
  'bp_monitor',
  'glucometer',
  'hemoglobin_meter',
  'pulse_oximeter',
  'weighing_scale',
]);

export function createDefaultState(): PersistedAppState {
  return {
    version: STATE_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    activeTab: 'check',
    lang: 'en',
    activeModality: 'bp_monitor',
    selectedMonitorId: 'MON-01',
    checklist: {
      rested_5_min: true,
      supported_back_arm: true,
      bare_upper_arm: true,
    },
    workerContext: '',
    quickTags: [],
    buddyModality: 'bp_monitor',
    notes: '',
  };
}

let inMemoryFallback: PersistedAppState = createDefaultState();

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Schema-validates & migrates any legacy (v1 or partial) state payload safely.
 * Never throws, never silently discards recoverable user context/tags/notes.
 */
export function validateAndMigrateState(raw: unknown): {
  state: PersistedAppState;
  recoveredFromCorrupt: boolean;
  migrated: boolean;
} {
  const defaults = createDefaultState();
  if (!isRecord(raw)) {
    return { state: defaults, recoveredFromCorrupt: true, migrated: false };
  }

  const rawVersion = typeof raw.version === 'number' ? raw.version : 1;
  const migrated = rawVersion < STATE_SCHEMA_VERSION;

  const activeTab = VALID_TABS.has(raw.activeTab as NavTab)
    ? (raw.activeTab as NavTab)
    : defaults.activeTab;

  const lang = VALID_LANGS.has(raw.lang as Lang) ? (raw.lang as Lang) : defaults.lang;

  const activeModality = VALID_DEVICES.has(raw.activeModality as DeviceType)
    ? (raw.activeModality as DeviceType)
    : defaults.activeModality;

  const buddyModality = VALID_DEVICES.has(raw.buddyModality as DeviceType)
    ? (raw.buddyModality as DeviceType)
    : defaults.buddyModality;

  const selectedMonitorId =
    typeof raw.selectedMonitorId === 'string' && raw.selectedMonitorId.trim()
      ? raw.selectedMonitorId.trim().slice(0, 32)
      : defaults.selectedMonitorId;

  const rawCheck = isRecord(raw.checklist) ? raw.checklist : {};
  const checklist: ChecklistState = {
    rested_5_min:
      typeof rawCheck.rested_5_min === 'boolean'
        ? rawCheck.rested_5_min
        : typeof rawCheck.rested_5min === 'boolean' // legacy v1 alias
          ? rawCheck.rested_5min
          : defaults.checklist.rested_5_min,
    supported_back_arm:
      typeof rawCheck.supported_back_arm === 'boolean'
        ? rawCheck.supported_back_arm
        : typeof rawCheck.back_supported === 'boolean'
          ? rawCheck.back_supported
          : defaults.checklist.supported_back_arm,
    bare_upper_arm:
      typeof rawCheck.bare_upper_arm === 'boolean'
        ? rawCheck.bare_upper_arm
        : typeof rawCheck.bare_arm_cuff === 'boolean'
          ? rawCheck.bare_arm_cuff
          : defaults.checklist.bare_upper_arm,
  };

  const workerContext =
    typeof raw.workerContext === 'string'
      ? raw.workerContext.slice(0, 400)
      : typeof raw.worker_context === 'string'
        ? raw.worker_context.slice(0, 400)
        : '';

  const notes = typeof raw.notes === 'string' ? raw.notes.slice(0, 1000) : '';
  const quickTags = Array.isArray(raw.quickTags)
    ? raw.quickTags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 40))
        .slice(0, 12)
    : [];

  return {
    state: {
      version: STATE_SCHEMA_VERSION,
      updatedAt:
        typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
      activeTab,
      lang,
      activeModality,
      selectedMonitorId,
      checklist,
      workerContext,
      quickTags,
      buddyModality,
      notes,
    },
    recoveredFromCorrupt: false,
    migrated,
  };
}

export function loadPersistedState(): {
  state: PersistedAppState;
  warning: string | null;
} {
  if (typeof window === 'undefined') {
    return { state: inMemoryFallback, warning: null };
  }
  try {
    const rawStr = window.localStorage.getItem(STATE_STORAGE_KEY);
    if (!rawStr) {
      return { state: createDefaultState(), warning: null };
    }
    const parsed: unknown = JSON.parse(rawStr);
    const { state, recoveredFromCorrupt, migrated } = validateAndMigrateState(parsed);
    if (recoveredFromCorrupt) {
      // Back up corrupted payload instead of silently wiping it
      try {
        window.localStorage.setItem(`${STATE_STORAGE_KEY}_backup_corrupt`, rawStr);
      } catch {
        // ignore quota errors
      }
      return {
        state,
        warning: 'Saved workspace data looked corrupted; backed up and restored defaults safely.',
      };
    }
    if (migrated) {
      savePersistedState(state);
    }
    inMemoryFallback = state;
    return { state, warning: null };
  } catch {
    return {
      state: inMemoryFallback,
      warning: 'Could not read localStorage; using in-memory session state.',
    };
  }
}

export function savePersistedState(state: PersistedAppState): void {
  const next: PersistedAppState = {
    ...state,
    version: STATE_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
  };
  inMemoryFallback = next;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Graceful degradation to in-memory fallback when storage is full/disabled
  }
}

export function exportStateJson(state: PersistedAppState): string {
  return JSON.stringify(
    {
      ...state,
      exportedAt: new Date().toISOString(),
      app: 'Pakka Reading',
    },
    null,
    2,
  );
}

export function importStateJson(jsonText: string): {
  state: PersistedAppState;
  error: string | null;
} {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    const { state, recoveredFromCorrupt } = validateAndMigrateState(parsed);
    if (recoveredFromCorrupt) {
      return { state, error: 'Invalid JSON structure: expected a Pakka Reading state object.' };
    }
    savePersistedState(state);
    return { state, error: null };
  } catch (err) {
    return {
      state: inMemoryFallback,
      error: err instanceof Error ? err.message : 'Failed to parse JSON file.',
    };
  }
}
