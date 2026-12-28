"""Sample 7-segment LCD BP monitor SVG generators and curated demo scenarios."""

from __future__ import annotations

import base64
import hashlib
import html
from typing import Any

# 7-segment mapping: segments a, b, c, d, e, f, g
_SEGMENT_MAP: dict[str, str] = {
    "0": "abcdef",
    "1": "bc",
    "2": "abged",
    "3": "abgcd",
    "4": "fgbc",
    "5": "afgcd",
    "6": "afgedc",
    "7": "abc",
    "8": "abcdefg",
    "9": "abfgcd",
    "E": "afged",
    "r": "eg",
    "-": "g",
    " ": "",
}


def _render_digit(
    char: str,
    x: float,
    y: float,
    w: float = 28.0,
    h: float = 50.0,
    t: float = 5.4,
    active_color: str = "#162417",
    inactive_color: str = "#9db097",
) -> str:
    """Render a single realistic beveled 7-segment LCD digit as SVG polygons."""
    active = set(_SEGMENT_MAP.get(char, ""))
    g = 1.6  # bevel gap
    hw = w / 2.0
    hh = h / 2.0
    ht = t / 2.0

    # Polygon points for each segment a..g
    polys: dict[str, str] = {
        "a": f"{x + g},{y} {x + w - g},{y} {x + w - t - g},{y + t} {x + t + g},{y + t}",
        "b": f"{x + w},{y + g} {x + w},{y + hh - g} {x + w - t},{y + hh - ht} {x + w - t},{y + t + g}",
        "c": f"{x + w},{y + hh + g} {x + w},{y + h - g} {x + w - t},{y + h - t - g} {x + w - t},{y + hh + ht}",
        "d": f"{x + t + g},{y + h - t} {x + w - t - g},{y + h - t} {x + w - g},{y + h} {x + g},{y + h}",
        "e": f"{x},{y + hh + g} {x + t},{y + hh + ht} {x + t},{y + h - t - g} {x},{y + h - g}",
        "f": f"{x},{y + g} {x + t},{y + t + g} {x + t},{y + hh - ht} {x},{y + hh - g}",
        "g": f"{x + g},{y + hh} {x + ht + g},{y + hh - ht} {x + w - ht - g},{y + hh - ht} {x + w - g},{y + hh} {x + w - ht - g},{y + hh + ht} {x + ht + g},{y + hh + ht}",
    }

    parts: list[str] = []
    for seg_name, pts in polys.items():
        if seg_name in active:
            parts.append(f'<polygon points="{pts}" fill="{active_color}" />')
        else:
            parts.append(
                f'<polygon points="{pts}" fill="{inactive_color}" opacity="0.22" />'
            )
    return "".join(parts)


def _render_number(
    text: str,
    right_x: float,
    y: float,
    digit_w: float = 28.0,
    digit_h: float = 50.0,
    thickness: float = 5.4,
    spacing: float = 8.0,
    pad_len: int = 3,
) -> str:
    """Render a right-aligned 7-segment string."""
    padded = text.rjust(pad_len)
    total_w = pad_len * digit_w + (pad_len - 1) * spacing
    start_x = right_x - total_w
    parts: list[str] = []
    for idx, ch in enumerate(padded):
        dx = start_x + idx * (digit_w + spacing)
        parts.append(_render_digit(ch, dx, y, digit_w, digit_h, thickness))
    return "".join(parts)


def generate_bp_lcd_svg(
    sbp: int | None,
    dbp: int | None,
    pulse: int | None,
    *,
    brand: str = "PAKKA-CHECK · M3",
    model_tag: str = "CLINIC VALIDATED",
    low_battery: bool = False,
    irregular_heartbeat: bool = False,
    glare: float = 0.0,
    cuff_error: bool = False,
    error_code: str = "E2",
    timestamp: str = "09:42",
    accent_color: str = "#0f766e",
) -> str:
    """Generate a high-contrast 7-segment LCD BP monitor SVG as a base64 data URL."""
    brand = html.escape(brand, quote=True)
    model_tag = html.escape(model_tag, quote=True)
    timestamp = html.escape(timestamp, quote=True)
    error_code = html.escape(error_code, quote=True)
    accent_color = html.escape(accent_color, quote=True)

    # Glare overlay opacity derived from glare score [0..1]
    glare_opacity = max(0.0, min(0.75, glare))

    # Optional status icons on LCD
    low_bat_svg = ""
    if low_battery:
        low_bat_svg = """
        <g transform="translate(86, 86)">
          <rect x="0" y="2" width="26" height="14" rx="2" fill="none" stroke="#162417" stroke-width="2" />
          <rect x="26" y="6" width="3" height="6" rx="1" fill="#162417" />
          <rect x="3" y="5" width="6" height="8" fill="#b91c1c" />
          <line x1="12" y1="0" x2="18" y2="18" stroke="#b91c1c" stroke-width="1.6" />
          <text x="14" y="27" text-anchor="middle" font-family="sans-serif" font-size="7.5" font-weight="700" fill="#b91c1c">LOW</text>
        </g>
        """

    ihb_svg = ""
    if irregular_heartbeat:
        ihb_svg = """
        <g transform="translate(86, 130)">
          <path d="M8,16 L3,11 C0,8 0,3 4,2 C6,1.5 8,3 8,4.5 C8,3 10,1.5 12,2 C16,3 16,8 13,11 Z" fill="#162417" />
          <path d="M18,5 L21,9 L24,3 L27,13 L30,9" fill="none" stroke="#162417" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          <text x="16" y="25" text-anchor="middle" font-family="sans-serif" font-size="6.8" font-weight="700" fill="#162417">IHB</text>
        </g>
        """

    cuff_ok_svg = ""
    if cuff_error:
        cuff_ok_svg = """
        <g transform="translate(86, 174)">
          <rect x="1" y="2" width="24" height="14" rx="2" fill="none" stroke="#b91c1c" stroke-width="2" />
          <text x="13" y="12" text-anchor="middle" font-family="sans-serif" font-size="7.5" font-weight="800" fill="#b91c1c">CUF</text>
          <path d="M6,2 L20,16 M20,2 L6,16" stroke="#b91c1c" stroke-width="1.8" />
        </g>
        """
    else:
        cuff_ok_svg = """
        <g transform="translate(88, 176)" opacity="0.8">
          <rect x="0" y="0" width="22" height="13" rx="2" fill="none" stroke="#162417" stroke-width="1.4" />
          <text x="11" y="9.5" text-anchor="middle" font-family="sans-serif" font-size="7" font-weight="700" fill="#162417">OK</text>
        </g>
        """

    # Main numeric display
    if cuff_error:
        sys_digits = _render_number(error_code, 260, 88, digit_w=30, digit_h=54, thickness=5.8, pad_len=3)
        dia_digits = _render_number("Err", 260, 158, digit_w=30, digit_h=54, thickness=5.8, pad_len=3)
        pul_digits = _render_number("---", 260, 224, digit_w=20, digit_h=34, thickness=4.0, spacing=6.0, pad_len=3)
        banner_svg = """
        <rect x="86" y="220" width="76" height="24" rx="3" fill="#b91c1c" opacity="0.92" />
        <text x="124" y="236" text-anchor="middle" font-family="sans-serif" font-size="9.5" font-weight="800" fill="#ffffff">CUFF ERR</text>
        """
    else:
        sys_digits = _render_number(str(sbp or 0), 260, 88, digit_w=30, digit_h=54, thickness=5.8, pad_len=3)
        dia_digits = _render_number(str(dbp or 0), 260, 158, digit_w=30, digit_h=54, thickness=5.8, pad_len=3)
        pul_digits = _render_number(str(pulse or 0), 260, 224, digit_w=20, digit_h=34, thickness=4.0, spacing=6.0, pad_len=3)
        banner_svg = ""

    # Glare streak overlay
    glare_svg = ""
    if glare_opacity > 0.05:
        glare_svg = f"""
        <g opacity="{glare_opacity:.2f}">
          <polygon points="105,64 195,64 135,274 62,274" fill="url(#glareGrad)" />
          <polygon points="210,64 245,64 185,274 152,274" fill="url(#glareGrad)" opacity="0.65" />
          <ellipse cx="168" cy="145" rx="58" ry="26" transform="rotate(-24 168 145)" fill="#ffffff" opacity="0.45" />
        </g>
        """

    # WHO indicator bar highlight
    who_y = 200
    if not cuff_error and sbp is not None:
        if sbp >= 180:
            who_y = 88
        elif sbp >= 160:
            who_y = 116
        elif sbp >= 140:
            who_y = 144
        elif sbp >= 130:
            who_y = 172
        else:
            who_y = 200

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360" width="360" height="360">
  <defs>
    <linearGradient id="bodyGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f8fafc" />
      <stop offset="55%" stop-color="#e2e8f0" />
      <stop offset="100%" stop-color="#cbd5e1" />
    </linearGradient>
    <linearGradient id="lcdGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#c3d3b8" />
      <stop offset="50%" stop-color="#b7c9aa" />
      <stop offset="100%" stop-color="#a8bc9a" />
    </linearGradient>
    <linearGradient id="glareGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95" />
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.55" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.1" />
    </linearGradient>
    <filter id="lcdInset" x="-5%" y="-5%" width="110%" height="110%">
      <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#0f172a" flood-opacity="0.25" />
    </filter>
  </defs>

  <!-- Outer Monitor Body -->
  <rect x="20" y="16" width="320" height="328" rx="28" fill="url(#bodyGrad)" stroke="#94a3b8" stroke-width="2.5" />
  <rect x="28" y="24" width="304" height="312" rx="22" fill="none" stroke="#ffffff" stroke-width="1.5" opacity="0.6" />

  <!-- Brand Header -->
  <circle cx="56" cy="44" r="6" fill="{accent_color}" />
  <text x="70" y="48" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="800" fill="#1e293b" letter-spacing="0.8">{brand}</text>
  <text x="308" y="48" text-anchor="end" font-family="system-ui, -apple-system, sans-serif" font-size="8.5" font-weight="700" fill="#64748b" letter-spacing="0.6">{model_tag}</text>

  <!-- LCD Bezel -->
  <rect x="48" y="60" width="264" height="220" rx="12" fill="#334155" filter="url(#lcdInset)" />
  <!-- LCD Screen -->
  <rect x="54" y="66" width="252" height="208" rx="8" fill="url(#lcdGrad)" stroke="#475569" stroke-width="1" />

  <!-- Top LCD Status Line -->
  <text x="86" y="79" font-family="monospace" font-size="8.5" font-weight="700" fill="#2d402c">{timestamp}  M1</text>
  <text x="296" y="79" text-anchor="end" font-family="sans-serif" font-size="7.5" font-weight="700" fill="#2d402c">WHO IND</text>

  <!-- WHO Left Color Scale -->
  <rect x="63" y="88" width="9" height="26" rx="1.5" fill="#dc2626" opacity="0.88" />
  <rect x="63" y="116" width="9" height="26" rx="1.5" fill="#ea580c" opacity="0.88" />
  <rect x="63" y="144" width="9" height="26" rx="1.5" fill="#eab308" opacity="0.88" />
  <rect x="63" y="172" width="9" height="26" rx="1.5" fill="#84cc16" opacity="0.88" />
  <rect x="63" y="200" width="9" height="26" rx="1.5" fill="#16a34a" opacity="0.88" />
  <polygon points="75,{who_y + 13} 82,{who_y + 9} 82,{who_y + 17}" fill="#162417" />

  <!-- Status Icons -->
  {low_bat_svg}
  {ihb_svg}
  {cuff_ok_svg}
  {banner_svg}

  <!-- 7-Segment Numeric Values -->
  {sys_digits}
  {dia_digits}
  {pul_digits}

  <!-- Right Column Labels -->
  <text x="268" y="106" font-family="system-ui, sans-serif" font-size="11.5" font-weight="900" fill="#162417">SYS</text>
  <text x="268" y="119" font-family="system-ui, sans-serif" font-size="8.5" font-weight="700" fill="#2d402c">mmHg</text>

  <text x="268" y="176" font-family="system-ui, sans-serif" font-size="11.5" font-weight="900" fill="#162417">DIA</text>
  <text x="268" y="189" font-family="system-ui, sans-serif" font-size="8.5" font-weight="700" fill="#2d402c">mmHg</text>

  <text x="268" y="240" font-family="system-ui, sans-serif" font-size="10.5" font-weight="900" fill="#162417">PUL</text>
  <text x="268" y="252" font-family="system-ui, sans-serif" font-size="8" font-weight="700" fill="#2d402c">/min</text>

  <!-- Subtle Horizontal Dividers -->
  <line x1="148" y1="150" x2="296" y2="150" stroke="#53684f" stroke-width="0.9" opacity="0.45" />
  <line x1="148" y1="217" x2="296" y2="217" stroke="#53684f" stroke-width="0.9" opacity="0.45" />

  <!-- Optional Glare Overlay -->
  {glare_svg}

  <!-- Bottom Control Buttons -->
  <rect x="64" y="294" width="60" height="32" rx="16" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5" />
  <text x="94" y="314" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#334155">MEM</text>

  <rect x="148" y="292" width="144" height="36" rx="18" fill="{accent_color}" stroke="#0f172a" stroke-width="1.2" opacity="0.95" />
  <text x="220" y="314" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#ffffff" letter-spacing="0.8">START / STOP</text>
</svg>"""

    encoded = base64.b64encode(svg.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{encoded}"


def get_sample_image_hash(sample_id: str) -> str:
    """Return a deterministic SHA-256 hex digest for a built-in sample scenario."""
    return hashlib.sha256(f"pakka-reading-sample:{sample_id}".encode("utf-8")).hexdigest()


def get_sample_scenarios() -> list[dict[str, Any]]:
    """Return the 6 curated one-tap demo scenarios for Pakka Reading."""
    scenarios: list[dict[str, Any]] = [
        {
            "id": "clean_normal",
            "title": "Clean Normal",
            "subtitle": "112/72 · Trusted MON-01",
            "tag": "Accept",
            "default_monitor_id": "MON-01",
            "sbp": 112,
            "dbp": 72,
            "pulse": 68,
            "svg_data_url": generate_bp_lcd_svg(112, 72, 68, timestamp="09:15", accent_color="#059669"),
            "image_hash": get_sample_image_hash("clean_normal"),
            "flags": {
                "low_battery": False,
                "irregular_heartbeat": False,
                "cuff_error": None,
                "glare_score": 0.05,
                "blur_score": 0.04,
                "motion_error": False,
            },
            "checklist": {
                "rested_5_min": True,
                "supported_back_arm": True,
                "bare_upper_arm": True,
            },
            "worker_context": "Calm morning home visit. Patient rested comfortably for 6 minutes before measurement.",
            "description": "Low-risk clean capture on a healthy calibrated monitor. Demonstrates a fast Accept.",
        },
        {
            "id": "borderline_drifted",
            "title": "Borderline · Drifted Unit",
            "subtitle": "144/92 · MON-07 (Drifted)",
            "tag": "Switch",
            "default_monitor_id": "MON-07",
            "sbp": 144,
            "dbp": 92,
            "pulse": 76,
            "svg_data_url": generate_bp_lcd_svg(144, 92, 76, brand="CLINIC-CARE · M7", model_tag="MON-07", timestamp="10:04", accent_color="#d97706"),
            "image_hash": get_sample_image_hash("borderline_drifted"),
            "flags": {
                "low_battery": False,
                "irregular_heartbeat": False,
                "cuff_error": None,
                "glare_score": 0.08,
                "blur_score": 0.05,
                "motion_error": False,
            },
            "checklist": {
                "rested_5_min": True,
                "supported_back_arm": True,
                "bare_upper_arm": True,
            },
            "worker_context": "Borderline reading on field monitor MON-07 during PHC screening camp.",
            "description": "Same 144/92 reading on drifted MON-07. Demonstrates Switch due to monitor bias.",
        },
        {
            "id": "borderline_trusted",
            "title": "Borderline · Trusted Unit",
            "subtitle": "144/92 · MON-01 (Trusted)",
            "tag": "Accept",
            "default_monitor_id": "MON-01",
            "sbp": 144,
            "dbp": 92,
            "pulse": 76,
            "svg_data_url": generate_bp_lcd_svg(144, 92, 76, brand="PAKKA-CHECK · M3", model_tag="MON-01", timestamp="10:12", accent_color="#0f766e"),
            "image_hash": get_sample_image_hash("borderline_trusted"),
            "flags": {
                "low_battery": False,
                "irregular_heartbeat": False,
                "cuff_error": None,
                "glare_score": 0.06,
                "blur_score": 0.04,
                "motion_error": False,
            },
            "checklist": {
                "rested_5_min": True,
                "supported_back_arm": True,
                "bare_upper_arm": True,
            },
            "worker_context": "Re-check on trusted clinic monitor MON-01 with full protocol compliance.",
            "description": "Exact same 144/92 reading on trusted MON-01. Demonstrates Accept!",
        },
        {
            "id": "low_battery_glare",
            "title": "Low Battery + Glare",
            "subtitle": "144/92 · Noisy capture",
            "tag": "Repeat",
            "default_monitor_id": "MON-01",
            "sbp": 144,
            "dbp": 92,
            "pulse": 80,
            "svg_data_url": generate_bp_lcd_svg(
                144,
                92,
                80,
                low_battery=True,
                glare=0.48,
                timestamp="11:20",
                accent_color="#0284c7",
            ),
            "image_hash": get_sample_image_hash("low_battery_glare"),
            "flags": {
                "low_battery": True,
                "irregular_heartbeat": False,
                "cuff_error": None,
                "glare_score": 0.48,
                "blur_score": 0.22,
                "motion_error": False,
            },
            "checklist": {
                "rested_5_min": False,
                "supported_back_arm": True,
                "bare_upper_arm": True,
            },
            "worker_context": "Taken outdoors in bright sunlight right after patient walked in. Battery icon blinking.",
            "description": "Low battery, screen glare, and missed 5-min rest elevate decision risk -> Repeat.",
        },
        {
            "id": "urgent_critical",
            "title": "Urgent Critical BP",
            "subtitle": "186/114 · High-priority repeat",
            "tag": "Urgent",
            "default_monitor_id": "MON-01",
            "sbp": 186,
            "dbp": 114,
            "pulse": 96,
            "svg_data_url": generate_bp_lcd_svg(
                186,
                114,
                96,
                irregular_heartbeat=True,
                timestamp="12:05",
                accent_color="#b91c1c",
            ),
            "image_hash": get_sample_image_hash("urgent_critical"),
            "flags": {
                "low_battery": False,
                "irregular_heartbeat": True,
                "cuff_error": None,
                "glare_score": 0.05,
                "blur_score": 0.05,
                "motion_error": False,
            },
            "checklist": {
                "rested_5_min": True,
                "supported_back_arm": True,
                "bare_upper_arm": True,
            },
            "worker_context": "Patient reports mild headache. First capture shows 186/114 with irregular heartbeat icon.",
            "description": "First tap -> high-priority Repeat. Confirming repeat escalates to Verified Urgent.",
        },
        {
            "id": "cuff_error_e2",
            "title": "Cuff Error (E2)",
            "subtitle": "Unreadable LCD · Hard veto",
            "tag": "Reject",
            "default_monitor_id": "MON-01",
            "sbp": None,
            "dbp": None,
            "pulse": None,
            "svg_data_url": generate_bp_lcd_svg(
                None,
                None,
                None,
                cuff_error=True,
                error_code="E2",
                timestamp="14:30",
                accent_color="#64748b",
            ),
            "image_hash": get_sample_image_hash("cuff_error_e2"),
            "flags": {
                "low_battery": False,
                "irregular_heartbeat": False,
                "cuff_error": "E2",
                "glare_score": 0.12,
                "blur_score": 0.10,
                "motion_error": False,
            },
            "checklist": {
                "rested_5_min": True,
                "supported_back_arm": False,
                "bare_upper_arm": False,
            },
            "worker_context": "Monitor beeped and displayed E2 while inflating over a thick sleeve.",
            "description": "Cuff error E2 triggers a hard deterministic veto -> Reject immediately.",
        },
    ]
    return scenarios


def get_sample_by_id(sample_id: str) -> dict[str, Any] | None:
    """Look up a curated sample scenario by its id."""
    for s in get_sample_scenarios():
        if s["id"] == sample_id:
            return s
    return None


def get_buddy_check_sample_pair() -> dict[str, Any]:
    """Return sample SVG data URLs and values for the Reference vs Field buddy check."""
    return {
        "reference": {
            "label": "Trusted Reference Monitor (MON-01)",
            "sbp": 122,
            "dbp": 78,
            "pulse": 72,
            "svg_data_url": generate_bp_lcd_svg(
                122,
                78,
                72,
                brand="GOLD-REF · CLINIC",
                model_tag="MON-01",
                timestamp="15:00",
                accent_color="#059669",
            ),
        },
        "field": {
            "label": "Field Monitor Under Check (MON-07)",
            "sbp": 138,
            "dbp": 88,
            "pulse": 74,
            "svg_data_url": generate_bp_lcd_svg(
                138,
                88,
                74,
                brand="CLINIC-CARE · M7",
                model_tag="MON-07",
                timestamp="15:02",
                accent_color="#d97706",
            ),
        },
    }
