export type Lang = 'en' | 'hi' | 'te';

export type NavTab = 'check' | 'buddy' | 'monitors' | 'supervisor';

export type NextStep = 'Accept' | 'Repeat' | 'Switch' | 'Reject';

export type Urgency = 'normal' | 'caution' | 'high' | 'verified_urgent';

export type DeviceType =
  | 'bp_monitor'
  | 'glucometer'
  | 'hemoglobin_meter'
  | 'pulse_oximeter'
  | 'weighing_scale';

export type MonitorStatus = 'trusted' | 'watch' | 'drifted' | 'overdue';

export interface HealthResponse {
  status: string;
  gemini_configured: boolean;
  store_backend: string;
  version: string;
}

export interface MonitorRecord {
  id: string;
  label: string;
  device_type: DeviceType;
  sub_centre: string;
  status: MonitorStatus;
  prior_reliable: number;
  base_sigma_sbp: number;
  base_sigma_dbp: number;
  last_buddy_delta_sbp: number;
  last_buddy_delta_dbp: number;
  last_buddy_check_days_ago: number;
  total_readings: number;
  drift_events: number;
  is_reference: boolean;
  notes: string;
}

export interface ChecklistState {
  rested_5_min: boolean;
  supported_back_arm: boolean;
  bare_upper_arm: boolean;
}

export interface DeviceFlags {
  low_battery: boolean;
  irregular_heartbeat: boolean;
  cuff_error: string | null;
  glare_score: number;
  blur_score: number;
  motion_error: boolean;
}

export interface SampleScenario {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  default_monitor_id: string;
  sbp: number | null;
  dbp: number | null;
  pulse: number | null;
  flags: DeviceFlags;
  checklist: ChecklistState;
  svg_data_url: string;
  worker_context: string;
}

export interface BuddySample {
  label: string;
  sbp: number;
  dbp: number;
  pulse: number;
  svg_data_url: string;
}

export interface SamplesResponse {
  scenarios: SampleScenario[];
  buddy_check_pair: {
    reference: BuddySample;
    field: BuddySample;
  };
}

export interface VisionExtraction {
  sbp: number | null;
  dbp: number | null;
  pulse: number | null;
  unit: string;
  confidence: number;
  readable: boolean;
  flags: DeviceFlags;
  image_hash: string;
  is_duplicate_photo: boolean;
  duplicate_of_reading_id: string | null;
  source: 'live_gemini' | 'simulated_demo' | 'manual';
  raw_notes: string;
}

export interface VerifyReadingRequest {
  monitor_id: string;
  sbp: number;
  dbp: number;
  pulse: number | null;
  checklist: ChecklistState;
  flags: DeviceFlags;
  worker_context: string;
  image_hash: string;
  is_duplicate_photo: boolean;
  repeat_of_reading_id: string | null;
  prior_sbp: number | null;
  prior_dbp: number | null;
  language: Lang;
}

export interface BayesianTrace {
  prior_reliable: number;
  posterior_reliable: number;
  effective_sigma_sbp: number;
  effective_sigma_dbp: number;
  bias_sbp: number;
  bias_dbp: number;
  flip_risk_140_90: number;
  flip_risk_180_110: number;
  decision_risk: number;
  nearest_cutoff: string;
  likelihood_notes: string[];
  hard_vetoes: string[];
}

export interface VerifyReadingResponse {
  reading_id: string;
  monitor_id: string;
  sbp: number;
  dbp: number;
  pulse: number | null;
  next_step: NextStep;
  urgency: Urgency;
  verified_urgent: boolean;
  headline: string;
  explanation: string;
  recommended_action: string;
  localized_speech: Record<Lang, string>;
  bayesian: BayesianTrace;
  context_summary: string;
  agent_mode: 'live_gemini' | 'deterministic_fallback';
  timestamp: string;
}

export interface ReadingRecord {
  reading_id: string;
  monitor_id: string;
  sbp: number;
  dbp: number;
  pulse: number | null;
  next_step: NextStep;
  urgency: Urgency;
  verified_urgent: boolean;
  decision_risk: number;
  posterior_reliable: number;
  headline: string;
  timestamp: string;
}

export interface BuddyCheckRequest {
  field_monitor_id: string;
  reference_monitor_id: string;
  field_sbp: number;
  field_dbp: number;
  reference_sbp: number;
  reference_dbp: number;
  field_monitor_label?: string;
  reference_monitor_label?: string;
  field_image_hash?: string;
  reference_image_hash?: string;
}

export interface FuzzyMembership {
  calibrated: number;
  borderline: number;
  drifted: number;
}

export interface BuddyCheckResponse {
  check_id: string;
  field_monitor_id: string;
  reference_monitor_id: string;
  delta_sbp: number;
  delta_dbp: number;
  passed: boolean;
  old_prior_reliable: number;
  new_prior_reliable: number;
  new_status: string;
  explanation: string;
  timestamp: string;
  posterior_bias_sbp?: number;
  posterior_bias_dbp?: number;
  posterior_sigma_sbp?: number;
  posterior_sigma_dbp?: number;
  combined_uncertainty_sbp?: number;
  prob_within_iso_sbp?: number;
  prob_within_iso_dbp?: number;
  prob_within_iso_combined?: number;
  fuzzy?: FuzzyMembership;
  decision_state?: 'calibrated' | 'inconclusive' | 'drifted';
}

export interface SubCentreSummary {
  sub_centre: string;
  monitor_count: number;
  avg_reliability: number;
  due_for_check: number;
}

export interface DashboardSummary {
  kpis: {
    fleet_reliability: number;
    readings_verified: number;
    monitors_due_for_check: number;
    urgent_escalations: number;
    total_monitors: number;
  };
  sub_centre_summary: SubCentreSummary[];
  monitors_needing_check: MonitorRecord[];
  fleet_devices: MonitorRecord[];
}

export interface ChecklistSpec {
  key: string;
  label: string;
  sigma_penalty: number;
}

export interface DeviceSpec {
  device_type: DeviceType;
  short_code: string;
  display_name: string;
  primary_label: string;
  secondary_label: string | null;
  unit: string;
  alt_units: string[];
  phys_min: number;
  phys_max: number;
  referral_low: number | null;
  referral_high: number | null;
  critical_low: number | null;
  critical_high: number | null;
  buddy_tolerance: number;
  base_sigma: number;
  checklist_items: ChecklistSpec[];
  ocr_prompt_hints: string;
}

export interface MultiDeviceSample {
  id: string;
  title: string;
  tag: string;
  monitor_id: string;
  primary_value: number;
  secondary_value?: number;
  unit: string;
  checklist_states: Record<string, boolean>;
  flags: Record<string, unknown>;
}

export interface MultiDeviceVerifyResponse {
  reading_id: string;
  device_type: DeviceType;
  monitor_id: string;
  primary_value: number;
  secondary_value: number | null;
  unit: string;
  next_step: NextStep;
  urgency: Urgency;
  verified_urgent: boolean;
  headline: string;
  explanation: string;
  recommended_action: string;
  localized_speech: Record<string, string>;
  prior_reliable: number;
  posterior_reliable: number;
  effective_sigma: number;
  decision_risk: number;
  nearest_cutoff: string;
  likelihood_notes: string[];
  hard_vetoes: string[];
  timestamp: string;
}
