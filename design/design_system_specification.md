# Design System & UI Specification

## 1. Visual Identity & Aesthetic Direction
* **Core Theme:** Calming Organic Wellness & AI Health Companion
* **Visual Style:** Soft Glassmorphism, Pastel Atmospheric Gradients, Tactile Pill Geometry, and High-Contrast Warm Charcoal Accents.
* **Mood & Tone:** Empathetic, serene, modern, and trustworthy. The interface avoids clinical sterility by pairing warm off-white surfaces and botanical watermarks with gentle, diffused color washes.

---

## 2. Color System

### Surface & Neutral Palette
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F8F7F6` | Main screen background base (Warm Alabaster) |
| `--surface-card` | `#FFFFFF` | Elevated list cards and primary containers |
| `--surface-glass` | `rgba(255, 255, 255, 0.72)` | Frosted floating docks, top icon buttons, and inactive chips |
| `--border-subtle` | `rgba(255, 255, 255, 0.85)` | Inner highlight border for glassmorphic surfaces |

### Typography & Interactive Ink
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--ink-primary` | `#1E1918` | Display headings, primary CTAs, active nav/chip fills |
| `--ink-secondary` | `#5C5654` | Body copy, unselected symptom labels |
| `--ink-muted` | `#8E8886` | Eyebrow subtitles, timestamps, "Show more" links |
| `--ink-inverse` | `#FFFFFF` | Text and icons placed on `--ink-primary` dark surfaces |

### Atmospheric Header Gradients
Each primary view uses a soft top-down radial/linear wash that fades seamlessly into `--bg-canvas` at ~35% viewport height:
* **Check-in / Onboarding (Mint Calm):** `linear-gradient(180deg, #CBE5E2 0%, #E3F1EE 45%, #F8F7F6 100%)`
* **Daily Dashboard (Lavender Mist):** `linear-gradient(180deg, #DFD3E8 0%, #EFE5F2 45%, #F8F7F6 100%)`
* **History & Logs (Warm Apricot):** `linear-gradient(180deg, #F8DEC8 0%, #FBECE0 45%, #F8F7F6 100%)`

### Semantic Category Badges (40px–44px Circles)
Used for symptom, treatment, and test icons with crisp white inner glyphs:
* **Amber / Peach (Digestion, Medication):** `linear-gradient(135deg, #F79D56 0%, #FBC99D 100%)`
* **Sage / Mint (Mental Health, Nutrition, Lab):** `linear-gradient(135deg, #98C6A8 0%, #C7E2D0 100%)`
* **Soft Violet (Energy, Sleep, Bloodwork):** `linear-gradient(135deg, #AEA0DC 0%, #D5CEF0 100%)`
* **Sky Blue (Focus, Physical Injury):** `linear-gradient(135deg, #74BEF0 0%, #B8DFFA 100%)`

---

## 3. Typography

* **Primary Font Family:** Humanist / Geometric Sans-Serif (e.g., `Plus Jakarta Sans`, `DM Sans`, or `SF Pro Display`).
* **Hierarchy & Scale:**
  * **Hero Display Title:** `30px` / `1.2` line-height, Weight `400` (Regular) to `500` (Medium), Letter-spacing `-0.02em`, Centered (e.g., *"Good morning"*, *"Start your first check-in"*).
  * **Section Heading:** `16px` / `1.3` line-height, Weight `600` (SemiBold), Left-aligned (e.g., *"Your Assistant"*, *"Log today"*).
  * **Card Title:** `15px` / `1.35` line-height, Weight `600` (SemiBold) (e.g., *"Start tracking treatments"*, *"Blood test"*).
  * **Card Subtitle / Meta:** `12.5px` / `1.4` line-height, Weight `400` (Regular), `--ink-muted`.
  * **Micro Eyebrow / Action Link:** `12px` / `1.2` line-height, Weight `500` (Medium), `--ink-muted`.

---

## 4. Layout & Spatial Architecture

* **Screen Margins:** `20px` horizontal padding (`padding-inline: 20px`).
* **Vertical Rhythm:**
  * Top Header Area: `36%–40%` of viewport height, featuring a centered decorative botanical/lotus watermark (`opacity: 0.25`, white stroke/fill).
  * Section Spacing: `24px` gap between distinct content groups.
  * Card List Spacing: `12px` vertical gap between stacked list items.
* **Corner Radii:**
  * Primary Action Buttons & Floating Nav Dock: `9999px` (Full Pill)
  * Standard Content Cards: `22px`
  * Compact Quick-Log Pills: `16px`
  * Icon Containers & Avatars: `50%` (Circle)

---

## 5. Core UI Components

### A. Hero Header Block
1. **Top Bar:** `38px` circular glass buttons (`<`, `X`, or Settings gear) and `38px` circular user avatar anchored left/right.
2. **Centerpiece Badge:** `44px` pure white circle (`box-shadow: 0 4px 16px rgba(0,0,0,0.04)`) housing a solid `--ink-primary` icon (heart-pulse, dual-hearts, clock).
3. **Title Stack:** Muted eyebrow caption (`8px` margin-bottom) followed by the large centered Hero Display Title.

### B. Interactive Checklist & Log Cards
* **Structure:** Horizontal flex container (`padding: 12px 16px`, `border-radius: 22px`, `--surface-card`).
* **Left Slot:** `42px` semantic gradient circle with centered white icon.
* **Middle Slot:** Title (`--ink-primary`) and optional 1-line description (`--ink-muted`).
* **Right Slot:** Action indicator (`24px` circle):
  * Unchecked: `1.5px` subtle gray outline circle.
  * Checked: Solid `--ink-primary` circle with white checkmark.
  * Quick Add: Minimal `+` glyph (`18px`).
  * Dismissible Task: Minimal `×` glyph (`16px`), often paired with a subtle stacked-card shadow effect underneath (`translateY(4px) scale(0.96)`).

### C. Quick-Log 2x2 Grid
* **Container:** Soft frosted outer wrapper (`padding: 10px`, `border-radius: 24px`, `background: rgba(255,255,255,0.5)`).
* **Grid:** `2 columns`, `8px` gap.
* **Tiles:** White pill-rounded tiles (`padding: 10px 12px`, `border-radius: 16px`) containing a `24px` pastel icon badge and `13px` medium label.

### D. Filter Chip Bar
* Horizontal scrollable row (`gap: 8px`).
* **Active Chip:** `--ink-primary` fill, `#FFFFFF` text, optional trailing chevron (`v`), `padding: 10px 18px`, `border-radius: 9999px`.
* **Inactive Chip:** `--surface-card` or `--surface-glass` fill, `--ink-primary` text, `padding: 10px 18px`, `border-radius: 9999px`.

### E. Floating Bottom Navigation Dock
* **Position:** Fixed bottom (`bottom: 24px`), centered horizontally (`width: fit-content` or `calc(100% - 64px)`).
* **Surface:** Frosted glass pill (`backdrop-filter: blur(16px)`, `background: rgba(255, 255, 255, 0.85)`, `padding: 6px`, `border-radius: 9999px`, `box-shadow: 0 10px 30px rgba(30, 25, 24, 0.08)`).
* **Items:** 5 evenly spaced `44px` circular touch targets:
  * **Active State:** Solid `--ink-primary` circular fill with `#FFFFFF` icon.
  * **Inactive State:** Transparent background with `--ink-muted` icon.

### F. Primary Pill CTA
* Full-width button (`height: 54px`, `border-radius: 9999px`, `background: #1E1918`, `color: #FFFFFF`, `font-weight: 500`, `font-size: 15px`).