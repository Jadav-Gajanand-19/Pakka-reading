<div align="center">

<img src="frontend/public/favicon.svg" alt="Pakka Reading Logo" width="84" height="84" />

# Pakka Reading

**Real-Time, Pre-Ingestion Clinical Trust & Drift Verification Layer for Frontline Health Devices**

[![Live Demo on Cloud Run](https://img.shields.io/badge/Live_Demo-Google_Cloud_Run-0891B2?style=for-the-badge&logo=googlecloud&logoColor=white)](https://pakka-reading-176620537969.asia-south1.run.app)
[![Gemini 3.5 Flash-Lite](https://img.shields.io/badge/AI-Gemini_3.5_Flash--Lite-059669?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![FastAPI + Python 3.12](https://img.shields.io/badge/Backend-FastAPI_%2B_Bayesian_Engine-0F766E?style=for-the-badge&logo=fastapi&logoColor=white)](#system-architecture)
[![React + Three.js](https://img.shields.io/badge/Frontend-React_%2B_Three.js_3D-0E7490?style=for-the-badge&logo=three.js&logoColor=white)](#interactive-3d-spatial-cockpit)

### 🌐 Live Application: **[https://pakka-reading-176620537969.asia-south1.run.app](https://pakka-reading-176620537969.asia-south1.run.app)**

*Data verification only — never clinical diagnosis. Built around **"Confirm, Never Dismiss"** safety guardrails and **device-first, non-punitive** frontline UX.*

</div>

---

## Why Pakka Reading?

Frontline community health workers (**ASHAs** and **ANMs**) screen millions of patients across primary health centres (PHCs) and sub-centres using affordable, **non-Bluetooth** point-of-care devices. Today, a blood pressure or glucose value taken with an uncalibrated monitor, low battery, cuff over clothing, or screen glare enters national health records (such as **CPHC-NCD**) with the exact same authority as a clean clinic measurement.

| Existing Approach | Limitation | How Pakka Reading Solves It |
| :--- | :--- | :--- |
| **Manual Entry Apps** | Prone to typos, terminal-digit bias, and zero device health awareness. | One-tap camera scan + confirmation; tracks per-device reliability priors. |
| **Camera OCR Loggers** | Read 7-segment digits blindly—log drifted or bad-technique readings with 99% OCR confidence. | Pairs LCD vision extraction (icons, glare, error codes) with a **Bayesian Decision-Risk Engine**. |
| **Bluetooth / IoT Kits** | Expensive hardware lock-in; still blind to posture, rest, or cuff/strip technique. | Works with **any off-the-shelf monitor** using stickered IDs (`MON-01`, `GLU-01`, `OX-01`). |
| **Retrospective EHR Audits** | Flag anomalies days later—after the patient has already walked home. | **Inline, pre-ingestion gate (< 4s)** while the patient is still seated in the room. |

---

## System Architecture

To keep latency low and **eliminate LLM arithmetic hallucinations**, Pakka Reading strictly separates multimodal perception and empathetic coaching (**Gemini 3.5 Flash-Lite**) from deterministic mathematical verification (**pure Python stdlib `math.erf`**):

```mermaid
flowchart LR
    A["📷 Live WebRTC Camera\nor Sample LCD"] --> B["✨ Vision Agent\n(Gemini 3.5 Flash-Lite)"]
    B -->|"SBP/DBP/Value, Units,\nGlare/Blur, Error Codes,\nSHA-256 Image Hash"| C["🧮 Deterministic Python\nVerification Engine"]
    D[("🗄️ Stickered Device Registry\n& Image Hash Store")] <--> C
    E["✅ 3-Tap Guided Checklist\n+ Worker Context"] --> C
    C -->|"Prior → Posterior,\nCutoff-Flip Risk,\nHard Vetoes & Urgent Gate"| F["💬 Context & Coach Agent\n(Gemini 3.5 Flash-Lite)"]
    F -->|"Device-First Guidance\nEN | हिं | తె + Speech"| G["🎯 Single Action:\nAccept | Repeat | Switch | Reject"]
```

---

## Mathematical & Clinical Core

### 1. Bayesian Reliability & Cutoff-Flip Decision Risk
Instead of an arbitrary heuristic score, Pakka Reading calculates whether measurement uncertainty ($\sigma$) could **flip a real clinical threshold decision** (e.g., India MoHFW / CPHC-NCD hypertension cutoffs at **$140/90\text{ mmHg}$** and **$180/110\text{ mmHg}$**):

- **Prior ($P(\text{Reliable})$, $\mu_{\text{bias}}$, $\sigma_0$):** Loaded from the stickered device's registry record (`MON-01`, `MON-07`, etc.), incorporating its last **Buddy Check** offset and **calibration-age decay** ($>30$ days widens $\sigma$).
- **Likelihood Updates:**
  - Unchecked 3-tap preparation steps widen $\sigma$ (`+7.5`, `+6.5`, `+8.5 mmHg` for BP).
  - Hardware & optical flags (`low_battery`, `irregular_heartbeat`, `motion_error`, screen `glare`/`blur`) widen $\sigma$ and reduce posterior reliability.
  - Agreeing repeat readings ($\le \text{tolerance}$) tighten $\sigma$ by **45%** and boost posterior trust.
- **Cutoff-Flip Probability:** Using the bias-corrected Gaussian posterior $\mathcal{N}(\text{obs} - \mu_{\text{bias}}, \sigma^2)$:
  - A noisy **`112/72 mmHg`** sits far from `140/90` $\rightarrow$ **Flip Risk `0.5%` $\rightarrow$ `Accept`** *(avoids unnecessary worker fatigue)*.
  - A noisy **`144/92 mmHg`** sits right on `140/90` $\rightarrow$ **Flip Risk `17.3%` $\rightarrow$ `Repeat`**.
  - A borderline **`144/92 mmHg`** on drifted **`MON-07`** ($\Delta = +14/+9\text{ mmHg}$) $\rightarrow$ **Flip Risk `75.6%` $\rightarrow$ `Switch`**.

### 2. Uncertainty-Aware Bayesian + Fuzzy Buddy Check
Field drift checks compare a **Field Device** against a **Trusted Reference Device** without brittle cliff-edge thresholds:
- Computes combined observation noise $\sigma_{\text{comb}} = \sqrt{\sigma_{\text{field}}^2 + \sigma_{\text{ref}}^2 + \sigma_{\text{physio}}^2}$.
- Performs a conjugate **Normal–Normal Bayesian update** on the device's true bias ($\mu_1 \pm \sigma_1$) and computes continuous compliance probability $P(|\delta_{\text{true}}| \le \text{tolerance})$.
- Evaluates smooth **trapezoidal/triangular Fuzzy Membership sets** (`Calibrated`, `Borderline`, `Drifted`) to output **`calibrated`**, **`inconclusive`** *(take a 2nd pair)*, or **`drifted`** *(quarantine for biomedical check)*.

### 3. Safety & Adoption Principles
- **Confirm, Never Dismiss:** Critical readings (e.g., $\text{BP} \ge 180/110\text{ mmHg}$, $\text{Glucose} \le 54\text{ mg/dL}$, $\text{Hb} \le 7.0\text{ g/dL}$, $\text{SpO}_2 \le 90\%$) are **never** dismissed as noise. First capture triggers a mandatory high-priority **`Repeat`**; confirming on repeat escalates to a **`VERIFIED URGENT`** banner advising immediate clinic referral.
- **Reused-Photo Security Gate:** Indexed O(1) `SHA-256` image hashing blocks duplicate photos from confirming fresh or urgent repeat readings (while exempting rejected `E1`/`E2` error screens from poisoning the hash store).
- **Device-First, Non-Punitive Framing:** Worker explanations blame cuff wrap, battery voltage, ambient glare, or sensor drift—never the worker. Supervisor metrics aggregate at the **Device & Sub-centre** level.

---

## Multi-Device `DeviceSpec` Platform (v2)

Pakka Reading scales across **5 frontline screening modalities** through declarative `DeviceSpec` adapters (`backend/device_specs.py`) sharing one verification engine:

| Code | Modality | Canonical Unit (Auto-Normalized) | 3-Tap Guided Checklist | Buddy Check Tolerance | Key Screening & Critical Cutoffs |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`BP`** | Blood Pressure Monitor | `mmHg` | 5-min rest · Back/arm supported · Bare upper arm | `±5.0 mmHg` (ISO 81060-2) | `140/90` referral · `180/110` urgent |
| **`GLU`** | Glucometer | `mg/dL` *(auto-converts `mmol/L`)* | Meal context · Clean dry hands · Valid strip/lot | `±15.0 mg/dL` | `70 / 126` referral · `≤54 / ≥400` urgent |
| **`HB`** | Haemoglobinometer | `g/dL` | Fresh capillary drop · Read window · Clean cuvette | `±0.8 g/dL` | `11.0` anemia screen · `≤7.0` severe urgent |
| **`SPO2`** | Pulse Oximeter | `%` (+ `bpm`) | Warm finger · Hand still · Bare clean nail | `±2.0 %` | `94%` caution · `≤90%` hypoxia urgent |
| **`SCALE`** | Digital Weighing Scale | `kg` *(auto-converts `lb`)* | Zero/tare confirmed · Flat hard floor · Standing still | `±0.5 kg` | Tare & overload plausibility checks |

---

## Interactive 3D Spatial Cockpit

- **5 Custom Draggable Three.js 3D Medical Models:** Live WebGL models (`Monitor3DScene.tsx` & `Device3DModel.tsx`) for the BP Monitor, Glucometer (with gold-tipped test strip), Haemoglobinometer (with optical cuvette slot), Fingertip Pulse Oximeter (with glowing red LED sensor), and Glass Platform Scale—each rendering live `CanvasTexture` LCD readouts and dynamic status orbital rings.
- **Live BPM-Synced ECG Trace & Gaussian Curve:** Continuously sweeping SVG ECG waveform scaled to heart rate (`LiveEcgLine.tsx`) plus an interactive normal-distribution curve shading exact cutoff-flip probability mass (`BayesianRiskChart.tsx`).
- **Live WebRTC Camera Scanner:** Works across mobile rear cameras and desktop webcams (`LiveCameraModal.tsx`) with reticle alignment brackets.
- **Multilingual Voice & UI (`EN | हिं | తె`):** English, Hindi, and Telugu UI + Web Speech synthesis with async voice resolution.
- **Zero-Loss Versioned State Store:** Schema-validated `localStorage` persistence (`stateStore.ts`) with legacy migration, corrupt-payload backup, and one-click **Export / Import JSON**.

---

## 90-Second Judge Walkthrough

Open **[https://pakka-reading-176620537969.asia-south1.run.app](https://pakka-reading-176620537969.asia-south1.run.app)**:

1. **Smart Noise Tolerance (`Clean Normal`)**: Click `Try sample: Clean Normal` (`112/72` on `MON-01`), uncheck *5-min rest*, and click **Confirm & Verify** $\rightarrow$ **`Accept`** (flip risk `0.5%`—no wasted retake far from `140/90`).
2. **Drifted Monitor Caught Live (`Borderline · Drifted Unit`)**: Click `Borderline · Drifted Unit` (`144/92` on `MON-07`) $\rightarrow$ **`Switch`** (`75.6%` flip risk). Click **Retake on MON-01** and verify $\rightarrow$ **`Accept`** (`95%` posterior trust).
3. **Confirm, Never Dismiss (`Urgent Critical BP`)**: Click `Urgent Critical BP` (`186/114`) $\rightarrow$ mandatory **`Repeat`**. Click **Log Repeat Reading** and confirm $\rightarrow$ escalates to **`VERIFIED URGENT`**.
4. **Multi-Device Adapters (`GLU` / `SPO2` / `SCALE`)**: Switch to **`GLU`** at the top of *Check Reading*, pick `Auto mmol/L` (`7.1 mmol/L` auto-normalized to `127.9 mg/dL`), or inspect the 3D Oximeter & Scale.
5. **Bayesian + Fuzzy Buddy Check**: Open **Buddy Check**, switch across `BP`, `GLU`, `HB`, `SPO2`, and `SCALE`, rename a device, and run a paired check to see live **ISO compliance probability** and **Fuzzy Drift Membership** bars update the fleet registry.

---

## Project Structure

```text
Pakka-reading/
├── backend/
│   ├── main.py                  # FastAPI endpoints, guards & SPA static serving
│   ├── models.py                # Pydantic v2 domain & API schemas
│   ├── bayesian_engine.py       # Deterministic Bayesian risk & Fuzzy Buddy Check math
│   ├── device_specs.py          # Declarative 5-modality DeviceSpec registry & unit normalizer
│   ├── multi_device_engine.py   # Shared v2 multi-device verifier & sample fixtures
│   ├── agents.py                # Gemini 3.5 Flash-Lite Vision OCR & Context/Coach agent
│   ├── store.py                 # Thread-safe SQLite store (12 seeded devices + hash index)
│   ├── samples.py               # XML-escaped 7-segment LCD SVG generator
│   ├── test_smoke.py            # End-to-end clinical, security & regression test suite
│   └── test_audit.py            # Math edge-case, float delta & XSS escaping unit tests
├── frontend/
│   ├── src/
│   │   ├── components/          # 3D WebGL scenes, Gaussian chart, Camera modal, Views
│   │   ├── lib/                 # API client, i18n/TTS, SVG generator, versioned stateStore
│   │   ├── App.tsx              # Floating glass dock navigation & JSON state import/export
│   │   └── types.ts             # Strict TypeScript contracts
│   └── public/favicon.svg       # Custom Pakka Reading emblem
├── Dockerfile                   # Multi-stage Node 22 + Python 3.12 Cloud Run container
└── .env.example                 # Environment variable template
```

---

## Local Setup & Testing

### Prerequisites
- **Python 3.12+**
- **Node.js 20+**
- Optional: `GEMINI_API_KEY` from Google AI Studio *(runs transparently in deterministic fallback mode if omitted)*

### 1. Start the Backend
```bash
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -r backend/requirements.txt
cp .env.example .env   # Add GEMINI_API_KEY=... if desired

python -m uvicorn backend.main:app --reload --port 8000
```

### 2. Start the Frontend
```bash
cd frontend
npm install
npm run dev
```
Open **`http://localhost:5173`** (Vite proxies `/api` to `http://localhost:8000`).

### 3. Run Automated Verification Suites
```bash
# Backend clinical, Bayesian, security & multi-device audit tests
python -m backend.test_audit
python -m backend.test_smoke

# Frontend strict TypeScript & production bundle check
cd frontend && npm run build
```

---

## Deploy to Google Cloud Run

Pakka Reading ships with a single-container multi-stage `Dockerfile` (serving both the compiled Vite SPA and FastAPI `/api/*` routes):

```bash
gcloud run deploy pakka-reading \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --memory 1Gi \
  --set-env-vars="GEMINI_API_KEY=YOUR_KEY,PAKKA_DB_PATH=/tmp/pakka.db"
```

---

## REST API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service status, `gemini_configured`, active store backend |
| `GET` | `/api/monitors` | All 12 stickered devices across `BP`, `GLU`, `HB`, `SPO2`, `SCALE` |
| `GET` | `/api/device-specs` | Declarative `DeviceSpec` configs for all 5 modalities |
| `GET` | `/api/samples` | Curated 7-segment BP scenarios & Buddy Check SVG pair |
| `GET` | `/api/devices/samples` | 4-scenario fixture sets per non-BP modality |
| `POST` | `/api/vision/extract` | Gemini 3.5 Flash-Lite LCD OCR + O(1) `SHA-256` duplicate check |
| `POST` | `/api/readings/verify` | BP Bayesian Decision-Risk Engine + Gemini Coach + persistence |
| `POST` | `/api/devices/verify` | Unified multi-device adapter verification + unit normalization |
| `POST` | `/api/buddy-check` | Modality-scaled Hybrid Bayesian + Fuzzy calibration drift check |
| `GET` | `/api/dashboard` | Device- & sub-centre-aggregated supervisor metrics |
| `POST` | `/api/demo/reset` | Reset SQLite database to clean seeded demo state |

---

<div align="center">
Built with ❤️ at <b>Gemini Sprint Hyderabad</b> · Powered by <b>Google Gemini</b> & <b>Google Cloud Run</b>
</div>
