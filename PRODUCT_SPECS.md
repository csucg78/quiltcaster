# Miriam's Quiltcaster — Product Feature Specifications

> **Document Purpose**: Build-ready product specifications for the Top 10 highest-impact new features and scoped upgrades for **Miriam's Quiltcaster** (`/Users/miles/.gemini/antigravity/scratch/quiltcaster`), synthesized from the codebase audit (`#6`) and quilting domain research (`#7`).
>
> **Architecture Guardrails**:
> - **100% client-side static web app** (vanilla HTML/CSS/JS, HTML5 Canvas 2D, `jsPDF` 2.5.1, `IndexedDB`, `localStorage`). Zero backend, zero accounts, zero paid APIs.
> - **Backward-compatible `.quilt` JSON (`miriams-quiltcaster-pattern`)**: All new state fields must be optional with safe defaults so existing v1 `.quilt` files load without migration errors.
> - **Dual-Unit Parity**: Every dimension, cutting formula, diagram, and PDF output must support both `US · in (Letter)` (`42"` WOF / `40"` join WOF / `1/8 yd` rounding) and `Metric · cm (A4)` (`106 cm` WOF / `102 cm` join WOF / `0.1 m` rounding).
> - **Undo/Redo Integrity**: Every design-mutating action must push a snapshot via `recordHistory(label)` and serialize cleanly into IndexedDB auto-save drafts.

---

## Executive Summary & Prioritization Matrix

| # | Feature | Tier | Effort | Impact | Primary Persona(s) | Status vs. Current App |
|---|---------|------|--------|--------|--------------------|------------------------|
| **1** | Live Grayscale Value-Check & Contrast Auditor | Tier 1: Quick Win | Low | Very High | All Quilters | Upgrades existing PDF-only grayscale render (`drawFramedQuiltToContext`) into live canvas + luminance auditor |
| **2** | Canvas Viewport Zoom, Pan & Hover Cell Inspector | Tier 1: Quick Win | Low–Med | High | Pixel & Fine-Grid Quilters (60–240 cols) | New viewport zoom/HUD; extends Hand Pan (`H`/`Space`) |
| **3** | Direct PNG, Vector SVG & "Color Your Own" Line-Art Export | Tier 1: Quick Win | Low–Med | High | Social Sharers, Guilds, Pattern Writers | Extends `#export-bar` (currently PDF-only) |
| **4** | Interactive Sewing-Room & Cutting-Table Companion Mode | Tier 2: Core Workflow | Medium | Very High | Pixel, Modern & Traditional Makers | New in-browser tablet/cutting-mat companion (replaces static-PDF friction) |
| **5** | Smart Pieced-Backing, 108" Wide-Back & Batting Calculator | Tier 2: Core Workflow | Medium | Very High | All Quilters & Longarm Clients | Upgrades basic vertical-only 42" WOF backing note in `calculateBackingAndBinding()` |
| **6** | Symmetry / Mirror Painting & Block Select / Stamp / Rotate | Tier 2: Core Workflow | Medium | High | Blank-Canvas, Medallion & Block Designers | Extends `#paint-toolbar` with live symmetry & block marquee |
| **7** | Strip-Piecing & Chain-Piecing HST Batch Optimizer | Tier 2: Core Workflow | Medium | High | Pixel & HST Quilters | Upgrades 2-at-a-time HST & RLE assembly with 4/8-at-a-time & strip sets |
| **8** | Sashing, Cornerstones & Multi-Ring Borders (Cumulative Math) | Tier 3: Differentiator | Med–High | High | Traditional & Modern Quilters | Upgrades single `#border-toggle` to 1–3 borders (butt/mitered) + ruler-block sashing |
| **9** | Quilting Pantograph Overlay & Scale-Accurate Room/Bed Mockup | Tier 3: Differentiator | Med–High | High | Modern, Traditional, Gift & Commission Makers | New stitch-texture overlay + 2.5D bed/wall preview studio |
| **10** | Reusable Local Fabric Stash Drawer ("My Stash") & Yardage Check | Tier 3: Differentiator | Medium | High | Stash-Heavy & Scrap Quilters | New cross-project IndexedDB stash library integrated into `#swatch-popover` |

---

# Tier 1: High-Impact Quick Wins

---

## Feature 1: Live Grayscale Value-Check & Contrast Auditor

- **Priority Tier**: Tier 1 — High-Impact Quick Win
- **Effort / Impact**: Low Effort / Very High Impact
- **Target Quilter Persona**: All Personas (especially beginners, modern/improv, and photo-pixel quilters)

### Problem & Quilter Value
The #1 design failure in quilting is the **"medium-value trap"**: two fabrics with vivid, contrasting hues (e.g., bright crimson and emerald green) often share nearly identical luminance (`Y`), causing star points, HST diagonals, and pixel-art features to disappear once pieced. Today, quilters take phone photos of their layout, apply a B&W filter, and squint. Quiltcaster already renders a grayscale thumbnail on the PDF Pattern Booklet cover (`drawFramedQuiltToContext(..., { grayscale: true })`), but offers **no live canvas toggle** or palette value analysis while designing.

### User Experience & UI Placement
1. **Preview Toolbar (`#preview-toolbar` → `.preview-toolbar-actions` overlay pill group)**:
   - Add a `Value` toggle button (`#value-overlay-btn`, shortcut `V`, `aria-pressed="false"`) right beside `Seams (S)`, `Ruler (R)`, and `Thirds`.
   - Clicking `Value` switches the live `#quilt-canvas` (including custom fabric prints, borders, and binding) to perceptual grayscale immediately, while keeping all paint/palette/slider tools fully interactive.
2. **Fabric Palette Card (`.controls-panel` → Fabric Palette card, above `.palette-actions`)**:
   - Add a compact, collapsible **"Value Audit"** bar showing:
     - A 3-segment **Light / Medium / Dark** area-distribution bar (based on actual quilt cell coverage, not just swatch count).
     - **Low-Contrast Pair Chips**: Up to 3 clickable warning pills when two palette swatches that share ≥ 1% of adjacent cell edges (or HST diagonals) have a perceptual luminance difference `|ΔY| < 12` (on a 0–100 scale), e.g., `⚠ B & E similar value (ΔY 6)`. Clicking a warning pill highlights those two swatches in the palette grid and briefly pulses their shared boundary on the canvas.

### Quilting Math & Edge Cases
- **Perceptual Luminance (ITU-R BT.709 / sRGB)**:
  For each swatch (or average RGB of a custom fabric print):
  1. Linearize sRGB channels `c ∈ [0, 1]`: `c_lin = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055)^2.4`.
  2. Relative luminance `L = 0.2126 * R_lin + 0.7152 * G_lin + 0.0722 * B_lin`.
  3. Perceptual lightness `Y*` (CIE `L*` approximation): `Y* = L <= 0.008856 ? 903.3 * L : 116 * L^(1/3) - 16` (`0` = pure black, `100` = pure white).
- **Value Bands**:
  - **Dark**: `Y* < 35`
  - **Medium**: `35 <= Y* <= 70`
  - **Light**: `Y* > 70`
- **Adjacency Edge Check**:
  - Scan horizontal neighbor pairs `(c, r) ↔ (c+1, r)`, vertical neighbor pairs `(c, r) ↔ (c, r+1)`, and internal HST diagonal pairs `(triA, triB)`.
  - Ignore pairs whose shared edge count is `< max(4, 0.01 * totalEdges)` so stray 1-cell noise does not trigger false warnings.
  - Flag pairs where `|Y*_u - Y*_v| < 12`.
- **Edge Cases**:
  - Custom fabric prints with high internal contrast (e.g., black-and-white polka dots): compute average luminance from the print's downscaled thumbnail AND note `"Print"` tooltip so the quilter knows texture contrast may still read.
  - Hold-for-Original (`#compare-btn`): temporarily bypasses grayscale while held so users can compare full-color original photo.

### Client-Side Technical Design
- **State**: `state.showValueCheck = false` (ephemeral UI toggle, also persisted in `localStorage` or optional UI preference; does not mutate quilt data, so it does **not** pollute Undo/Redo history).
- **Canvas Hook**: Pass `grayscale: state.showValueCheck` into the existing `drawFramedQuiltToContext(quiltCtx, cols, rows, cellW, cellH, { grayscale: state.showValueCheck, showSeams: state.showSeamLines })` call in `renderQuilt()`. Update `drawQuiltCellsToContext` (which currently skips custom print tiles via `cellTiles = grayscale ? null : ...`) to render luminance-desaturated print tiles (e.g., cached grayscale tile canvases or `ctx.filter = "grayscale(100%)"`) when `grayscale: true` so custom fabric prints preserve their pattern texture in Value mode.
- **Palette Auditor Helper**: `computeValueAudit()` runs in `< 2 ms` on up to `240 × 240` grids using typed arrays (`Uint32Array` pair adjacency matrix of size `K × K` where `K <= 16`).
- **PDF Hook**: Existing PDF cover grayscale thumbnail remains unchanged; no breaking changes to `.quilt` JSON.

### Acceptance Criteria
- [ ] Pressing `V` or clicking `Value` in `#preview-toolbar` toggles `#quilt-canvas` between full color and perceptual grayscale in `< 50 ms`, including custom prints, borders, and binding.
- [ ] Painting, swapping fabrics, or adjusting Palette Mixer sliders updates the grayscale canvas live without exiting Value mode.
- [ ] The Value Audit bar accurately sums Light + Medium + Dark cell coverage to `100%` (accounting for 0.5 cell weight per HST half).
- [ ] Adjacent swatches with `|ΔY*| < 12` and ≥ 1% shared boundaries trigger a clickable warning pill; fixing one swatch's lightness clears the warning immediately.
- [ ] Works identically in `US · in` and `Metric · cm` modes; existing `.quilt` files load cleanly.

---

## Feature 2: Canvas Viewport Zoom, Pan & Hover Cell Inspector

- **Priority Tier**: Tier 1 — High-Impact Quick Win
- **Effort / Impact**: Low–Medium Effort / High Impact
- **Target Quilter Persona**: Pixel Quilters, Photo-to-Quilt Makers, and Fine-Grid HST Designers (60–240 columns)

### Problem & Quilter Value
Quiltcaster supports grids up to `240` columns and independent clicking on each half of a `45°` HST cell, yet `#quilt-canvas` is locked to a fixed fit-to-container size. Above ~60 columns, individual cells shrink to a few pixels wide—making precise HST painting or verifying which fabric (`A–P`) occupies a cell nearly impossible on laptops and tablets. Meanwhile, the existing Hand Pan tool (`H` / `Space`) only repositions cropped photos/maps/generators, not a zoomed viewport.

### User Experience & UI Placement
1. **Floating Zoom Control Pill (bottom-right corner of `#canvas-frame`)**:
   - Compact pill: `[ − ] [ 100% ▾ ] [ + ] [ Fit ]`.
   - Zoom range: `50%` to `800%` (discrete presets `50%, 100%, 150%, 200%, 400%, 800%` + smooth `Ctrl/Cmd + Scroll` or trackpad/touch two-finger pinch).
   - Keyboard shortcuts: `=` / `+` (zoom in), `-` (zoom out), `0` (reset to `100%` Fit).
2. **Viewport Panning**:
   - When `viewportZoom > 1.0`, holding `Space + Drag`, middle-mouse drag, or using Hand Pan (`H`) pans the zoomed viewport smoothly (with clamped bounds so the quilt never disappears off-screen). At `100%` zoom, Hand Pan preserves its existing behavior (repositioning photo/map/generator content).
   - Edge rulers (`#ruler-top-canvas`, `#ruler-side-canvas`) scale and scroll in lockstep with the zoomed canvas so inch/cm ticks remain aligned to the visible quilt slice.
3. **Live Hover Cell Inspector HUD (bottom-left corner of `#canvas-frame`, visible on pointer hover)**:
   - Compact translucent pill showing: `R14 · C28  |  [■] B · Kona Snow  ( / HST: B + G )` plus finished position from top-left (`35" × 70"` or `89 × 178 cm`).
   - Updates live on `pointermove` without triggering a full canvas redraw.

### Quilting Math & Edge Cases
- **Coordinate Inverse Transform**:
  Given pointer `(px, py)` relative to `#quilt-canvas` bounding rect, viewport scale `z`, pan offset `(panX, panY)`, and border/binding pixel insets `(frameInsetX, frameInsetY)`:
  - `quiltX = (px - panX) / z - frameInsetX`
  - `quiltY = (py - panY) / z - frameInsetY`
  - Account for non-square layouts (`staggered`, `brick`, `subway`, `vertical-brick`) by delegating directly to the existing `clientToQuiltCell(clientX, clientY)` (which routes through `lookupLayoutCellIndex`) so row/column and HST upper/lower triangle hit-testing remain 100% consistent at any zoom level. *(Important: when applying CSS `transform: translate(...) scale(...)` on the canvas wrapper, `canvas.getBoundingClientRect()` already reflects the transformed viewport—do not double-apply inverse zoom/pan math.)*
- **Edge Cases**:
  - Zooming with wheel/pinch anchors around the cursor/pinch midpoint `(cx, cy)` so the cell under the pointer stays pinned.
  - Entering Crop mode (`#crop-stage`) temporarily suspends viewport zoom and restores it on Exit/Apply.
  - Touch devices: two-finger pinch zooms/pans without accidentally triggering a paint stroke (`activePointers.size >= 2` cancels single-finger brush).

### Client-Side Technical Design
- **State**: `state.viewportZoom = 1`, `state.viewportPanX = 0`, `state.viewportPanY = 0` (ephemeral view state; excluded from `.quilt` JSON and Undo/Redo history).
- **Rendering**: Apply CSS `transform: translate(panX, panY) scale(z)` on an inner canvas wrapper *or* re-render crisp vector seams/text at `devicePixelRatio * min(z, 2)` onto `#quilt-canvas` (recommended: high-DPI crisp redraw throttled via `requestAnimationFrame` when zoom settles, CSS transform during active pinch/wheel gesture for 60 fps fluidity).
- **Unit Support**: Hover HUD coordinates use `formatMeasure(val, state.unit)` (`in` or `cm`).

### Acceptance Criteria
- [ ] User can zoom `#quilt-canvas` from `50%` to `800%` via zoom pill buttons, `Cmd/Ctrl + Scroll`, two-finger pinch, and `+`/`-`/`0` keyboard shortcuts.
- [ ] Painting solid squares, `/` and `\` HST halves, flood fill, and eyedropper hit the exact cell and half-triangle under the cursor at `100%`, `200%`, `400%`, and `800%` zoom across all 5 grid layouts.
- [ ] Holding `Space + Drag` when zoomed `> 100%` pans the viewport smoothly without mutating the quilt or losing edge-ruler alignment.
- [ ] Hovering any cell displays accurate `(Row, Col)`, fabric letter (`A–P`), swatch/Kona/print name, HST pair (when applicable), and US/Metric position.
- [ ] Two-finger pinch on touchscreens never leaves stray paint strokes.

---

## Feature 3: Direct PNG, Vector SVG & "Color Your Own" Line-Art Export

- **Priority Tier**: Tier 1 — High-Impact Quick Win
- **Effort / Impact**: Low–Medium Effort / High Impact
- **Target Quilter Persona**: Pattern Writers, Quilt Guilds/Workshops, Social Sharers (r/quilting, Instagram), and Cricut/Longarm Users

### Problem & Quilter Value
Currently `#export-bar` only exports two PDFs (`Design Sheet` and `Pattern Booklet`). Quilters frequently want:
1. A crisp **high-resolution PNG** to share mockups on r/quilting, Instagram, or guild Facebook groups (without taking blurry screenshots).
2. A clean **vector SVG** to import into Cricut Design Space, Adobe Illustrator, Inkscape, or longarm quilting software.
3. A **Black-and-White "Color Your Own" Line-Art Coloring Page PDF**—one of the most requested features in indie quilt patterns—so makers can print blank line art and audition colorways with colored pencils or taped fabric swatches.

### User Experience & UI Placement
- **Export Bar (`#export-bar` → `.export-actions`)**:
  - Add a compact secondary split/popover button **`More Exports ▾`** (`#export-more-btn`) beside `Design Sheet` and `Pattern Booklet`, opening a clean upward popover (`#export-more-popover`) with 3 actions:
    1. **Export High-Res PNG** (checkboxes: `Include seam lines`, `Include edge rulers & dimensions`, resolution `2400 px` long edge).
    2. **Export Vector SVG** (grouped `<g id="fabric-A">`, `<g id="borders">`, `<g id="binding">` layers with exact inch/cm `viewBox` dimensions for laser/Cricut/Illustrator).
    3. **Coloring Page PDF (B&W Line Art)** — generates a crisp 1-page Letter (US) or A4 (Metric) PDF featuring the quilt's pure black-and-white geometric outline (squares, HST diagonals, borders, binding) + a bottom strip of blank numbered swatch boxes (`A`, `B`, `C`…) for colored pencils or taped fabric snips, plus optional faint fabric letters inside cells (`Include fabric letter key` toggle, off by default for blank coloring).

### Quilting Math & Edge Cases
- **SVG Physical Scaling**:
  - Set `<svg width="60in" height="45in" viewBox="0 0 60 45">` (or `cm` in Metric mode) so CAD/Cricut/Illustrator imports the quilt at true physical scale.
  - Export each cell as a `<rect>` (solid) or two `<polygon>` triangles (`/` or `\`) with zero stroke gap (`shape-rendering="crispEdges"` or `0.02` overlap bleed optional).
  - Custom fabric prints in SVG: fall back cleanly to the swatch's average solid hex fill (with `<title>` metadata naming the print) so the SVG remains lightweight and 100% vector.
- **Coloring Page Line-Art Density**:
  - For very fine grids (`cols > 80`), automatically thin stroke width (`0.25 pt` vs. `0.6 pt`) so lines do not visually merge into solid gray when printed.
  - Always respects active layout (`Square Grid`, `Staggered`, `Brick`, `Subway`, `Vertical Brick`) and borders/binding.

### Client-Side Technical Design
- **PNG Export**: Offscreen `<canvas>` rendered at `2400 px` on the longest axis using `drawFramedQuiltToContext(...)`, exported via `canvas.toBlob(..., "image/png")` and downloaded as `<slug>-quilt.png`.
- **SVG Export**: Pure string builder generating valid XML SVG Blob (`image/svg+xml;charset=utf-8`), downloaded as `<slug>-quilt.svg`. No external dependencies.
- **Coloring Page PDF**: Uses existing `jsPDF` instance with Letter (`8.5 × 11 in`) or A4 (`210 × 297 mm`) orientation auto-matched to quilt aspect ratio.
- **Persistence**: Export options (e.g., `includeSeams`, `includeLetters`) stored in `localStorage` only; no `.quilt` schema change needed.

### Acceptance Criteria
- [ ] `Export High-Res PNG` downloads a crisp `2400 px` PNG matching the live quilt (including custom prints, borders, binding, and optional seams/rulers).
- [ ] `Export Vector SVG` downloads a valid SVG file that opens cleanly in Chrome, Inkscape, Illustrator, and Cricut Design Space with true inch/cm `viewBox` units and fabric-grouped `<g>` layers.
- [ ] `Coloring Page PDF` downloads a clean B&W line-art Letter (US) or A4 (Metric) PDF with blank swatch boxes for every active fabric (`A–P`) and optional cell letters.
- [ ] Works across all 5 grid layouts and with HSTs enabled or disabled.

---

# Tier 2: Core Quilter Workflow Upgrades

---

## Feature 4: Interactive Sewing-Room & Cutting-Table Companion Mode (Tablet Progress Tracker)

- **Priority Tier**: Tier 2 — Core Quilter Workflow Upgrade
- **Effort / Impact**: Medium Effort / Very High Impact
- **Target Quilter Persona**: Pixel, Modern & Traditional Makers (especially iPad/tablet users at the cutting mat and sewing machine)

### Problem & Quilter Value
Across r/quilting, the single most common post-design workflow complaint is the lack of a **"Pattern Keeper / KnitCompanion for quilting."** Today, quilters export Quiltcaster's static PDF Pattern Booklet and manually import it into GoodNotes, Xodo, or KnitCompanion just to highlight the current row, zoom into a sub-block, and cross off completed WOF strips or pieced rows. A native, touch-friendly **Sew Mode** inside Quiltcaster eliminates third-party PDF annotators and turns any iPad, tablet, or laptop into a live sewing-room companion.

### User Experience & UI Placement
1. **Entry Point**: Add a **`Sew Mode`** button (`#sew-mode-btn`, icon: needle/checklist) in `#export-bar` (left of `Design Sheet`) and a subtle header chip when active. Entering Sew Mode opens a clean, distraction-free full-workspace overlay (without leaving or resetting the active quilt).
2. **Two Touch-Friendly Tabs (44×44 px minimum hit targets)**:
   - **Tab 1 — Cutting Table**:
     - Interactive checklist grouped by Fabric (`A–P`, plus Border & Binding), showing exact WOF strip counts, cut square sizes, HST starter square pairs, and Fat Quarter notes (using Quiltcaster's exact `calculateColorFabric()` and `calculateBackingAndBinding()` math).
     - Tapping a fabric card or individual strip step checks it off (strikethrough + progress bar `"14 / 22 cuts complete"`).
   - **Tab 2 — Piecing & Assembly**:
     - Mirrors `#assembly-mode-select`: **Row-by-Row** or **Ruler Sub-Blocks** (e.g., `3×3 Blocks`).
     - **Split View (Landscape) / Stacked View (Portrait)**:
       - **Left/Top**: Interactive quilt map showing completed rows/blocks dimmed (`opacity: 0.35`) with subtle checkmarks, and the **Active Row / Sub-Block** brightly highlighted with a crisp bounding frame and pressing-arrow direction (`←` / `→`).
       - **Right/Bottom**: Large, high-contrast **Active Step Card** displaying the exact RLE fabric sequence chips (e.g., `3×A` `1×B` `◿ B/C` `2×A`), HST orientation icons, pressing direction, and large `[ ← Prev ]` `[ ✓ Mark Complete & Next → ]` buttons.
     - **Keep Screen Awake toggle**: Uses the browser's `navigator.wakeLock.request("screen")` API (with graceful fallback if unsupported) so an iPad doesn't sleep mid-seam.

### Quilting Math & Edge Cases
- **Progress Invalidation Guard**:
  - Store a lightweight structural hash (`gridSignature = "${cols}x${rows}:${gridLayout}:${assemblyMode}:${rulerSize}"`) alongside progress state.
  - If the user exits Sew Mode, resizes the grid or changes assembly mode, and returns, show a non-destructive banner: *"Grid or assembly layout changed since your last session — Reset progress or Keep completed items?"*
- **Non-Square Layouts**:
  - In `staggered`, `brick`, `subway`, and `vertical-brick` layouts, Row-by-Row mode accurately reflects half-unit end-caps and pressing alternation (`odd rows →`, `even rows ←`).
- **Dual-Unit Parity**: All cut dimensions, WOF strip lengths, and ruler block sizes automatically reflect `US · in` or `Metric · cm`.

### Client-Side Technical Design
- **State**:
  ```js
  state.sewProgress = {
    gridSignature: "",
    cutsDone: {},        // { "fabric-A-solid": true, "fabric-A-hst": true, "border-0": true, "binding": true }
    stepsDone: [],       // boolean[] or Set of completed row indices / block IDs ("B-1-2")
    activeStepIndex: 0,
    wakeLockEnabled: false
  };
  ```
- **`.quilt` Persistence & IndexedDB**: Serialize `sewProgress` as an optional top-level key in `.quilt` JSON v1 (ignored safely if absent in older files) and auto-save to IndexedDB on every checkbox tap so refreshing the tablet never loses sewing progress.
- **Undo/Redo**: Progress checkmarks are tracked independently from design Undo/Redo so checking off Row 12 doesn't wipe out design history, while a dedicated `"Reset Progress"` confirmation button lives in Sew Mode.

### Acceptance Criteria
- [ ] Clicking `Sew Mode` opens a touch-friendly overlay with `Cutting Table` and `Piecing & Assembly` tabs without losing unsaved design state.
- [ ] Checking off cuts or rows/sub-blocks updates overall progress percentage, dims completed regions on the interactive quilt map, and advances the active step highlight.
- [ ] Progress persists across page reloads (IndexedDB) and across devices when exported/imported via `.quilt` JSON.
- [ ] Resizing the grid or changing assembly mode triggers a graceful progress-mismatch prompt instead of silently corrupting checkmarks.
- [ ] Screen Wake Lock activates cleanly when toggled on supported browsers and releases automatically when exiting Sew Mode.

---

## Feature 5: Smart Pieced-Backing, 108" Wide-Back & Batting Calculator (with Seam Diagram)

- **Priority Tier**: Tier 2 — Core Quilter Workflow Upgrade
- **Effort / Impact**: Medium Effort / Very High Impact
- **Target Quilter Persona**: All Quilters & Longarm Clients

### Problem & Quilter Value
Currently, Quiltcaster's `calculateBackingAndBinding()` only computes a single naive backing estimate—**vertical 42" WOF panels with a fixed +8" (+20 cm) margin**—and only displays it inside PDF Section 01. Real quilters regularly waste 1–2 yards of fabric (or face longarm shop rejections) because:
- Rotating the backing seam from **vertical to horizontal** frequently saves 1–2 full yards on Throw/Twin/Queen quilts.
- **108" (274 cm) Wide-Back** fabric eliminates pieced seams altogether and is often cheaper than standard 42" cotton.
- Domestic machine quilting needs only `+4"` (`+10 cm`) total overhang (`+2"` per side), whereas longarm quilting requires `+8"` (`+20 cm`, `+4"` per side).
- Quilters also need standard **batting package sizes** matched to their finished top + overhang.

### User Experience & UI Placement
1. **Left Inspector (`.quilt-dimensions-card` → `.frame-options-group`, below `Binding`)**:
   - Add a collapsible **`Backing & Batting`** disclosure (`<details class="cutting-details" id="backing-details">`) matching the exact styling of `Cutting units`, with an inline summary pill (e.g., `4 1/2 yd (Horiz · 42") · Queen Batting`).
   - Inside the disclosure:
     - **Quilting Margin**: Segmented toggle `Domestic (+4" / +10 cm)` vs. `Longarm (+8" / +20 cm)` (default `Longarm +8"` to preserve current behavior).
     - **Fabric Width & Seam Layout** (interactive 3-card comparison table, auto-highlighting the lowest-yardage option with a `Best Value` badge):
       1. **42" WOF · Vertical Seam(s)** (`106 cm`)
       2. **42" WOF · Horizontal Seam(s)** (`106 cm`)
       3. **108" Wide-Back** (`274 cm`)
     - **Directional Print** checkbox (`Keep print upright` — locks seam orientation to match grain if enabled, or warns when horizontal seams rotate a directional print 90°).
     - **Mini Live SVG/Canvas Seam Diagram**: Draws the quilt top outline (dashed) inside the backing rectangle, showing exact cut panel dimensions, seam line(s) (`1/2"` backing seam), and selvedge orientation.
     - **Recommended Batting Size**: Displays the smallest standard packaged batting size that covers `backW × backH` (with dimensions in `in` or `cm`).
2. **PDF Pattern Booklet (Section 01 — Cutting & Yardage & Section 02 — Shopping List)**:
   - Replace the static vertical-only backing card with the user's selected backing option, exact panel cut dimensions, the visual backing seam diagram, and the recommended batting package size.

### Quilting Math & Edge Cases
Let `Q_W` and `Q_H` be the total finished quilt top width and height (including all borders/sashing).
Let overhang margin `M` be `4"` (`10 cm`) for Domestic or `8"` (`20 cm`) for Longarm (`M/2` per side).
Required backing dimensions:
- `B_W = Q_W + M`
- `B_H = Q_H + M`
Let standard backing piecing seam allowance be `s_b = 0.5"` (`1.25 cm`, industry standard for strong flat-pressed backing seams, consuming `1.0"` / `2.5 cm` total width per seam join—i.e., `2 * s_b` per seam).
Let usable fabric width be `WOF_42 = 42"` (`106 cm`) and `WOF_108 = 108"` (`274 cm`).

1. **42" Vertical Seam(s)** (panels run top-to-bottom along `B_H`):
   - `n_v = 1` if `B_W <= WOF_42`, else smallest integer `n_v` such that `n_v * WOF_42 - (n_v - 1) * (2 * s_b) >= B_W`:
     `n_v = Math.ceil((B_W - 2 * s_b) / (WOF_42 - 2 * s_b))` (minimum `1`).
   - Total fabric length required: `L_v = n_v * B_H` (+ `4"` / `10 cm` squaring allowance if `n_v > 1`? Keep formula transparent: `L_v = n_v * B_H`, rounded up via `formatFabricAmount` to `1/8 yd` / `0.1 m`).
2. **42" Horizontal Seam(s)** (panels run left-to-right along `B_W`):
   - `n_h = 1` if `B_H <= WOF_42`, else `Math.ceil((B_H - 2 * s_b) / (WOF_42 - 2 * s_b))`.
   - Total fabric length required: `L_h = n_h * B_W`.
   - *Note*: If `n_h == 1` and `B_H <= WOF_42`, it is a single unpieced panel!
3. **108" Wide-Back** (`274 cm`):
   - Check both orientations (`B_W <= WOF_108` → `L_wb1 = B_H`; `B_H <= WOF_108` → `L_wb2 = B_W`).
   - If both fit without seams, pick `min(B_H, B_W)` (unless `Directional Print` is checked, in which case prefer `B_H` if `B_W <= WOF_108`).
   - If *neither* fits (`B_W > 108"` and `B_H > 108"`, e.g., oversized King): compute 2-panel pieced wide-back using the same `(WOF_108 - 2 * s_b)` formula and display `"2 pieced wide-back panels"`.
4. **Standard Batting Package Lookup** (smallest package covering `B_W × B_H`, checking rotated fit too):
   - **Crib**: `45" × 60"` (`114 × 152 cm`)
   - **Throw**: `60" × 60"` (`152 × 152 cm`)
   - **Twin**: `72" × 90"` (`183 × 229 cm`)
   - **Double / Full**: `81" × 96"` (`206 × 244 cm`)
   - **Queen**: `90" × 108"` (`229 × 274 cm`)
   - **King**: `120" × 120"` (`305 × 305 cm`)
   - If larger than King: display `"Oversized — piece batting or buy 120\" roll by the yard"`.

### Client-Side Technical Design
- **State**:
  ```js
  state.backingMarginMode = "longarm"; // "domestic" | "longarm"
  state.backingLayout = "auto";        // "auto" | "vertical" | "horizontal" | "wideback"
  state.backingDirectional = false;
  ```
- **`.quilt` Persistence & Undo/Redo**: Saved in `.quilt` JSON (defaulting to `"longarm"`, `"auto"`, `false` for older files); changing backing layout calls `recordHistory("Updated backing layout")`.
- **Calculation Hook**: Refactor `calculateBackingAndBinding()` to return `{ vertical, horizontal, wideback, recommended, selected, batting }` and consume `selected` in both the inspector UI and PDF Sec 01 / Sec 02 budget estimator.

### Acceptance Criteria
- [ ] For a `50" × 65"` Throw quilt with `+8"` Longarm margin (`58" × 73"` backing), Vertical 42" shows 2 panels = `146"` (`4 1/8 yd`), Horizontal 42" shows 2 panels = `116"` (`3 1/4 yd`, saving `7/8 yd`), and 108" Wide-Back shows 1 unpieced panel = `58"` (`1 5/8 yd` rotated) or `73"` (`2 1/8 yd` directional).
- [ ] Switching between `Domestic (+4")` and `Longarm (+8")` updates all three options, the seam diagram, and the batting recommendation live.
- [ ] Checking `Directional Print` prevents 90° rotation on Wide-Back and displays a clear grain-direction notice on Horizontal seams.
- [ ] PDF Section 01 renders the visual backing seam diagram and exact panel cut dimensions in both US (`in`/`yd`) and Metric (`cm`/`m`) modes.

---

## Feature 6: Symmetry / Mirror Painting & Block Select / Stamp / Rotate

- **Priority Tier**: Tier 2 — Core Quilter Workflow Upgrade
- **Effort / Impact**: Medium Effort / High Impact
- **Target Quilter Persona**: Blank-Canvas Designers, Traditional Block Draftsmen, and Medallion Quilters

### Problem & Quilter Value
Quiltcaster's Blank Canvas and Paint Toolbar (`#paint-toolbar`) let users paint solid squares and `45°` HSTs cell-by-cell, but designing a symmetrical quilt block (e.g., Sawtooth Star, Ohio Star, Churn Dash, or a central Medallion) manually across 4 quadrants is tedious and error-prone—especially remembering how `/` and `\` HSTs flip across vertical and horizontal mirror axes. Furthermore, once a user paints a `4×4` or `6×6` block, there is no way to select, rotate, flip, and stamp it across the quilt.

### User Experience & UI Placement
1. **Symmetry Mode Control (inside `#paint-toolbar`, new `.paint-toolbar-group` beside `Size`)**:
   - Label `Mirror`: Segmented toggle with 5 states:
     - `Off` (default)
     - `↔ H` (Horizontal left-right mirror)
     - `↕ V` (Vertical top-bottom mirror)
     - `✛ 4-Way` (4-quadrant mirror)
     - `✳ 8-Way` (8-way kaleidoscope radial symmetry — auto-enabled on square grids; gracefully disables with tooltip on non-square grids)
   - When active, faint dashed mirror-axis guide lines render on `#quilt-canvas` so the quilter always sees the symmetry center.
   - Works with **Fabric (`B`)**, **`/` HST**, **`\` HST**, **Fill (`G`)**, and **Smooth (`M`)**.
2. **Block Marquee Select & Stamp Tool (inside `#paint-toolbar` → `Tool` segmented group)**:
   - Add **`⬚ Select`** (`data-paint-brush="select"`, shortcut `L` or `X`):
     - Drag across any rectangular region of cells `(c0, r0) → (c1, r1)` to create a marching-ants selection.
     - Contextual floating mini-bar appears right above the selection:
       `[ Copy / Stamp ]` `[ ↻ Rotate 90° ]` `[ ↔ Flip H ]` `[ ↕ Flip V ]` `[ Tile All ]` `[ Cancel ]`.
     - **Stamp mode**: Moving the cursor shows a live translucent ghost preview of the copied block; clicking stamps it onto the quilt (each stamp pushes one Undo step).
     - **Tile All**: Repeats the selected block across the entire quilt (with optional `Alternate Rotation / Pinwheel` toggle for instant traditional secondary patterns!).

### Quilting Math & Edge Cases
**Exact 45° HST Reflection & Rotation Rules** (critical for quilting accuracy!):
In `app.js` (`drawQuiltCellsToContext`), each HST cell encodes its diagonal type (`type === 1` for `/`, `type === 2` for `\`) and two triangle halves (`gridAssignments` = `pA`, `gridAssignmentsB` = `pB`) mapped to the 4 cell corners (`TL, TR, BR, BL`):
- `type === 1` (`/` diagonal) separates `pA = NW (TL-TR-BL)` from `pB = SE (TR-BR-BL)`.
- `type === 2` (`\` diagonal) separates `pA = SW (TL-BR-BL)` from `pB = NE (TL-TR-BR)`.
Using these exact half assignments `(NW, SE)` for `/` and `(SW, NE)` for `\`:
1. **Horizontal Mirror** `(c, r) → (cols - 1 - c, r)`:
   - `/` `(pA=NW, pB=SE)` becomes `\` with `pB=NE ← NW`, `pA=SW ← SE`.
   - `\` `(pA=SW, pB=NE)` becomes `/` with `pA=NW ← NE`, `pB=SE ← SW`.
2. **Vertical Mirror** `(c, r) → (c, rows - 1 - r)`:
   - `/` `(pA=NW, pB=SE)` becomes `\` with `pA=SW ← NW`, `pB=NE ← SE`.
   - `\` `(pA=SW, pB=NE)` becomes `/` with `pB=SE ← NE`, `pA=NW ← SW`.
3. **90° Clockwise Rotation** of a `W × H` block `(x, y) → (H - 1 - y, x)`:
   - `/` `(pA=NW, pB=SE)` becomes `\` with `pB=NE ← NW`, `pA=SW ← SE`.
   - `\` `(pA=SW, pB=NE)` becomes `/` with `pB=SE ← NE`, `pA=NW ← SW`.
4. **8-Way Kaleidoscope Mirror** (requires `cols === rows`):
   - Combines Horizontal, Vertical, and Main-Diagonal transpose `(c, r) → (r, c)` where `/` `(pA=NW, pB=SE)` stays `/` `(pA=NW, pB=SE)` and `\` `(pA=SW, pB=NE)` swaps halves to `\` `(pA=NE, pB=SW)`.
- **Edge Cases**:
  - When `gridLayout !== "grid"` (e.g., Brick/Subway), HSTs are already disabled; horizontal/vertical mirror still maps cells cleanly by `(cols - 1 - c, r)` and `(c, rows - 1 - r)`.
  - Odd vs. even `cols`/`rows`: center column/row mirrors onto itself cleanly without double-applying strokes.

### Client-Side Technical Design
- **State**: `state.paintSymmetry = "off"` (`"off" | "h" | "v" | "quad" | "oct"`), `state.blockClipboard = null` (ephemeral `{ w, h, cells }` object; not persisted in `.quilt`).
- **Undo/Redo**: Each mirrored stroke or block stamp/tile commits as a single atomic `recordHistory("Painted with 4-way symmetry" / "Stamped 4×4 block" / "Tiled 4×4 block")`.
- **Canvas Overlay**: Render dashed mirror axes and marching-ants selection/ghost stamp inside `renderQuilt()` post-pass so they never leak into PNG/SVG/PDF exports.

### Acceptance Criteria
- [ ] Painting a `/` HST in the top-left quadrant with `4-Way` symmetry produces geometrically mirrored `\` and `/` HSTs in all 4 quadrants with the exact fabric colors on the mirrored halves.
- [ ] Selecting a `4×4` HST star block, rotating 90° clockwise, and stamping it preserves all diagonal orientations and fabric colors accurately.
- [ ] `Tile All` fills the entire canvas cleanly (clipping gracefully at right/bottom edges if the quilt dimensions are not exact multiples of the block size).
- [ ] `Cmd/Ctrl + Z` undoes an entire mirrored stroke, stamp, or `Tile All` operation in one step.

---

## Feature 7: Strip-Piecing & Chain-Piecing HST Batch Optimizer

- **Priority Tier**: Tier 2 — Core Quilter Workflow Upgrade
- **Effort / Impact**: Medium Effort / High Impact
- **Target Quilter Persona**: Pixel Quilters, HST Quilters, and Efficiency-Minded Makers

### Problem & Quilter Value
Quiltcaster currently calculates WOF yardage and 2-at-a-time HST starter squares (`Finished + 7/8"`), and prints row-by-row RLE chips (`4×A`) in PDF Section 04. However, real quilters rarely cut and sew hundreds of identical HSTs 2-at-a-time or cut individual squares for repeating multi-row color blocks when **Magic 8-at-a-time HSTs** and **Strip-Set Piecing** can cut sewing time by 50–70%. Today, makers export their charts to spreadsheets to tally color pairs (`A+B`) and find repeating strip sets manually.

### User Experience & UI Placement
1. **Cutting Units Disclosure (`#cutting-details` in `.quilt-dimensions-card`)**:
   - When HSTs are active, add an **`HST Method`** segmented selector:
     - `2-at-a-time` (default, current behavior — best for low counts & grain stability)
     - `4-at-a-time` (efficient for multiples of 4; displays bias-edge starching tip)
     - `Magic 8-at-a-time` (best for ≥ 8 identical HSTs of the same color pair — straight-of-grain edges!)
     - `Smart Batch` (auto-assigns Magic-8 for pairs with `≥ 8` HSTs, 2-at-a-time for remainders)
2. **PDF Pattern Booklet (Section 01 — Cutting & Yardage & Section 04 — Assembly) + Sew Mode**:
   - **HST Color-Pair Batch Table**: Lists every unique unordered fabric pair `(u, v)` present in the quilt, sorted by count descending, e.g.:
     `A + B  |  18 HSTs  →  2× Magic-8 pairs @ 6 3/4" + 1× 2-at-a-time pair @ 3 3/8"  (Trim all to 3")`
   - **Speed Strip-Piecing Callout** (shown automatically when repeating multi-row sequences are detected):
     Identifies identical contiguous horizontal runs of `≥ 2` distinct fabrics repeating across `≥ 3` rows (e.g., `Rows 4–9, Cols 1–5: [A · B · B · C]` × 6 repeats → *"Sew 1 strip set of A, B, B, C @ 3" wide, then subcut 6 units @ 3""*).

### Quilting Math & Edge Cases
Let `F = state.finishedSquareSize` and `s = state.seamAllowance` (default `0.25"` US / `0.6 cm` Metric).
Unfinished trimmed HST size: `U = F + 2*s` (e.g., `2.5" + 0.5" = 3.0"`).

1. **2-at-a-Time HST Starter Square** (exact standard, straight grain on outside edges):
   - `Cut_2 = F + 3.5 * s` (at `s = 0.25"`, `F + 7/8"`).
   - Yields `2` HSTs per pair of starter squares. Pairs needed for count `N`: `ceil(N / 2)`.
2. **Magic 8-at-a-Time HST Starter Square** (straight grain on outside edges):
   - Exact formula: `Cut_8 = 2 * (F + 3.5 * s) = 2 * F + 7 * s` (at `s = 0.25"`, `2*F + 1 3/4"` — e.g., for `2.5"` finished HSTs, `5" + 1.75" = 6 3/4"` starter squares; optional `+ 1/4"` oversize trim buffer toggle for quilters who prefer trimming down).
   - Yields `8` HSTs per pair of starter squares.
   - **Smart Batch Decomposition** for pair count `N`:
     - `sets8 = Math.floor(N / 8)`
     - `rem = N - sets8 * 8`
     - `sets2 = Math.ceil(rem / 2)` (note: if `rem >= 7`, optionally upgrade to `sets8 + 1` with 1 spare HST if it saves cutting a separate strip width!).
3. **4-at-a-Time HST Starter Square** (note: outer edges are on the **bias** — always display a clear `"Bias edges — starch before cutting"` badge):
   - Exact geometric formula (accounting for outer perimeter seam allowance `s` before cutting diagonally): `Cut_4 = ceil_to_eighth((F + 2 * s) * Math.SQRT2 + 2 * s)` (matches the standard quilting `U / 0.64` rule; at `F = 2.5"`, `s = 0.25"`: `3.0 × 1.4142 + 0.5 = 4.743"` → **`4 3/4"`**, which yields `(4.75 / 2 - 0.25) × √2 = 3.005"` unfinished and trims cleanly to `3"`). Round up to the nearest `1/8"` (US) or `0.25 cm` (Metric).
   - Yields `4` HSTs per pair.
   - **WOF Guard**: If `Cut_8 > getUsableWof(unit)` (e.g., huge `22"` finished blocks), automatically fall back to `2-at-a-time` for that pair and note why.
4. **Strip-Set Detection Algorithm**:
   - Only runs on `Square Grid` layout for solid cells (non-HST) to guarantee straight-seam subcutting.
   - Scan each row `r` into runs; identify vertical bands `(colStart..colEnd)` of width `w ∈ [2, 8]` with identical color sequence across `k >= 3` rows (contiguous or non-contiguous).
   - Exclude single-color runs (e.g., `A-A-A`, which are just plain strips, not multi-fabric strip sets) and ensure each cell is assigned to at most one strip set so cutting counts are **never double-counted** against individual square counts.

### Client-Side Technical Design
- **State**: `state.hstMethod = "two"` (`"two" | "four" | "eight" | "smart"`), `state.stripPiecingHints = true`.
- **`.quilt` Persistence & Undo/Redo**: Saved in `.quilt` JSON (default `"two"` for backward compatibility); changing `hstMethod` updates yardage live and calls `recordHistory("Changed HST method")`.
- **Yardage Integration**: Update `calculateColorFabric()` so WOF strip calculations sum strips needed for each starter-square size (`Cut_2`, `Cut_4`, `Cut_8`) per fabric color, preserving `+10%` `FABRIC_BUFFER`.

### Acceptance Criteria
- [ ] For `F = 2.5"`, `s = 0.25"`, `2-at-a-time` outputs `3 3/8"`, `Magic 8-at-a-time` outputs `6 3/4"`, and `4-at-a-time` outputs `4 3/4"` (with bias-edge starching warning).
- [ ] HST Color-Pair Batch Table accurately sums all unordered fabric pairs `(u, v)` so `totalYieldedHSTs >= actualHSTCellsOnQuilt` with zero missing pairs.
- [ ] Selecting `Magic 8` or `Smart Batch` updates both the Inspector yardage badges and PDF Section 01 cutting strips accurately in US and Metric modes.
- [ ] Strip-Set Detector never double-counts cells already accounted for in individual square counts and gracefully skips non-Square-Grid layouts.

---

# Tier 3: Signature Differentiators

---

## Feature 8: Sashing, Cornerstones & Multi-Ring Borders (with Cumulative Math)

- **Priority Tier**: Tier 3 — Signature Differentiator
- **Effort / Impact**: Medium–High Effort / High Impact
- **Target Quilter Persona**: Traditional & Modern Quilters

### Problem & Quilter Value
Quiltcaster currently supports only a **single outer border** (`#border-toggle`) and no sashing between ruler sub-blocks. In real quilting, traditional and modern quilts overwhelmingly use **sashing with optional cornerstones** between blocks and **2–3 stacked borders** (e.g., a narrow `1.5"` dark inner stop-border + a wide `4.5"` outer print border). Calculating "cumulative growth"—where adding sashing changes the center size, which changes Border 1 length, which changes Border 2 length, which changes backing and binding—is the #1 source of costly cutting algebra errors.

### User Experience & UI Placement
1. **Left Inspector (`.quilt-dimensions-card` → `.frame-options-group`)**:
   - **Sashing & Cornerstones** (new switch row above `Borders`, enabled whenever a Quilting Ruler is active so blocks are clearly defined):
     - Sashing width input (default `2"` / `5 cm`), material picker (palette swatch or custom color/print), checkbox `Include outer sashing` (wraps perimeter of block grid), and `Cornerstones` toggle + material picker.
   - **Multi-Ring Borders** (upgrades existing `Border` toggle into `Borders (0–3)`):
     - Displays a compact stack of up to 3 borders (`Inner`, `Middle`, `Outer`) with `[ + Add Border ]` (max 3), per-border width, material picker, corner style (`Butt-Joint` vs. `Mitered`), and delete `×` button.
     - Live cumulative finished size badge updates immediately (e.g., `Center 48"×60" → Finished 60"×72"`).
2. **Canvas & PDF**:
   - `drawFramedQuiltToContext()` renders sashing strips and cornerstones cleanly between ruler sub-blocks, followed by concentric border rings (rendering 45° diagonal miter seams when `Mitered` is selected), then binding.
   - PDF Section 01 lists exact cut strips for Sashing, Cornerstones, and each Border ring in assembly order (innermost → outermost) with exact cut lengths.

### Quilting Math & Edge Cases
Let the pieced grid have `cols × rows` cells of finished size `(uW, uH)`, grouped into `B_c × B_r` ruler sub-blocks (`B_c = ceil(cols / blockCols)`, `B_r = ceil(rows / blockRows)`).
Let seam allowance be `s` (`0.25"` / `0.6 cm`).

1. **Sashing & Cornerstones** (finished sashing width `W_s`):
   - **Interior-Only Sashing**:
     - Vertical sashing strips: `(B_c - 1) * B_r` strips cut at `(W_s + 2*s) × (blockH + 2*s)`.
     - Horizontal sashing strips (if Cornerstones ON): `B_c * (B_r - 1)` strips cut at `(W_s + 2*s) × (blockW + 2*s)`, plus `(B_c - 1) * (B_r - 1)` cornerstone squares cut at `(W_s + 2*s) × (W_s + 2*s)`.
     - Horizontal sashing strips (if Cornerstones OFF): `(B_r - 1)` full-width strips of length `centerW_with_sash + 2*s`.
     - Growth: `ΔW_sash = (B_c - 1) * W_s`, `ΔH_sash = (B_r - 1) * W_s`.
   - **With Outer Sashing** (adds sashing around all 4 outer edges):
     - Vertical sashing strips: `(B_c + 1) * B_r`; Horizontal (with cornerstones): `B_c * (B_r + 1)`; Cornerstones: `(B_c + 1) * (B_r + 1)`.
     - Growth: `ΔW_sash = (B_c + 1) * W_s`, `ΔH_sash = (B_r + 1) * W_s`.
   - New sashed center: `W_0 = centerW + ΔW_sash`, `H_0 = centerH + ΔH_sash`.

2. **Cumulative Multi-Ring Borders** (`i = 1..k`, where `k <= 3`, finished width `b_i`):
   - Track running finished dimensions `(W_{i-1}, H_{i-1})`:
   - **Butt-Joint Border `i`** (sides first, then top & bottom):
     - Side strips (2×): cut `(b_i + 2*s) × (H_{i-1} + 2*s)`
     - Top/Bottom strips (2×): cut `(b_i + 2*s) × (W_{i-1} + 2*b_i + 2*s)`
     - Linear length: `L_i = 2 * H_{i-1} + 2 * (W_{i-1} + 2 * b_i) + joinExtra`
   - **Mitered Border `i`** (all 4 strips must extend past corners by `b_i` on each end + extra diagonal seam safety `2"` / `5 cm` per strip):
     - Side strips (2×): cut `(b_i + 2*s) × (H_{i-1} + 2 * b_i + miterExtra)` (where `miterExtra = 2"` / `5 cm`)
     - Top/Bottom strips (2×): cut `(b_i + 2*s) × (W_{i-1} + 2 * b_i + miterExtra)`
     - Linear length: `L_i = 2 * (H_{i-1} + 2 * b_i + miterExtra) + 2 * (W_{i-1} + 2 * b_i + miterExtra)`
   - WOF strips needed: `ceil(L_i / joinWof)` (`joinWof = 40"` / `102 cm`), yardage `strips * (b_i + 2*s) * (1 + FABRIC_BUFFER)`.
   - Update running dimensions: `W_i = W_{i-1} + 2 * b_i`, `H_i = H_{i-1} + 2 * b_i`.
   - Feed final `(W_k, H_k)` directly into `calculateBackingAndBinding()` so backing, batting, and binding always reflect true cumulative size!

- **Edge Cases**:
  - Partial edge blocks (when `cols % blockCols !== 0`): sashing strips adjacent to partial edge blocks use that edge block's actual finished width/height rather than assuming uniform full blocks.
  - Turning Quilting Ruler to `None` while Sashing is enabled: automatically disables Sashing with an inline note `"Select a Quilting Ruler to place sashing between blocks"`.

### Client-Side Technical Design
- **State**:
  ```js
  state.sashing = { enabled: false, width: 2, outer: false, source: "custom", color: "#f4efe6", cornerstones: false, cornerSource: "custom", cornerColor: "#b84d2c" };
  state.borders = []; // Array of up to 3: { width, source, color, mitered: false }
  ```
- **Backward Compatibility**: When loading an older `.quilt` file with legacy `borderEnabled: true, borderWidth, borderSource, borderCustomHex`, automatically hydrate `state.borders = [{ width: borderWidth, source: borderSource, color: borderCustomHex, mitered: false }]`.
- **Undo/Redo**: All sashing/border additions, edits, and deletions call `recordHistory(...)`.

### Acceptance Criteria
- [ ] Loading a legacy v1 `.quilt` file with `borderEnabled: true` cleanly populates Border 1 with identical width, color, and yardage.
- [ ] Adding Sashing (`2"`) + Cornerstones on a `3×4` sub-block quilt calculates exact interior cornerstone count `(3-1)×(4-1) = 6` (or `(3+1)×(4+1) = 20` with outer sashing).
- [ ] Stacking a `1.5"` inner border and a `4"` outer border increases total quilt dimensions by `+11"` on both axes and dynamically updates Backing, Batting, and Binding yardage.
- [ ] Toggling a border to `Mitered` renders 45° corner seams on the canvas and increases strip cut lengths by `2 × borderWidth + 2"` (`5 cm`).

---

## Feature 9: Quilting Pantograph Overlay & Scale-Accurate Room/Bed Mockup

- **Priority Tier**: Tier 3 — Signature Differentiator
- **Effort / Impact**: Medium–High Effort / High Impact
- **Target Quilter Persona**: Modern, Traditional, Longarmers, Gift & Commission Makers

### Problem & Quilter Value
Once a quilt top is designed, two major visual decisions remain:
1. **How should it be quilted?** Quilters currently export screenshots into Procreate or paid longarm software (Pro-Stitcher) to audition straight-line vs. baptist fan vs. stipple quilting density and thread color.
2. **How will it actually look in a room?** Flat 2D grids make it hard to judge whether a `50" × 65"` Throw or `90" × 100"` Queen gives the right mattress overhang drop or wall proportion.

### User Experience & UI Placement
1. **Live Pantograph Stitch Overlay (`#preview-toolbar` → `.preview-toolbar-actions`)**:
   - Add a **`Quilting ▾`** button (`#pantograph-btn`) beside `Value (V)` that toggles a non-destructive stitch-line overlay on `#quilt-canvas` and opens a compact popover with:
     - **7 Procedural Motifs**: `Straight-Line / Matchstick`, `Diagonal Grid`, `Crosshatch`, `Stipple / Meander`, `Baptist Fan`, `Orange Peel`, `Clamshell`.
     - **Scale / Spacing slider**: `0.5"` to `8"` (`1.25 cm` to `20 cm`) — tied to true physical quilt inches/cm!
     - **Thread Color**: 6 quick thread chips (Cream, White, Warm Gray, Charcoal, Gold, Match Dominant) + color picker.
     - **Opacity / Stitch Weight**: `20%–90%` slider.
2. **Scale-Accurate Room & Bed Mockup Modal (`#preview-toolbar` → `Room View` button, `#room-mockup-btn`)**:
   - Opens a clean modal (reusing `.changelog-modal` styling) displaying the live quilt (including borders, binding, and optional pantograph overlay) rendered onto a realistic 2.5D Canvas room scene:
     - **Scene Selector**: `Crib (28×52")`, `Twin (38×75")`, `Full (54×75")`, `Queen (60×80")`, `King (76×80")`, `Sofa Throw`, `Living Room Wall`.
     - **True Physical Drape**: Uses the quilt's exact finished `W × H` to compute and display live overhang badges (`Left/Right Drop: 15"`, `Foot Drop: 20"` — or warns in amber if the quilt is narrower than the selected mattress!).
     - **Wall / Room Tone**: 4 minimal architectural palettes (Warm Linen, Sage Plaster, Coastal White, Charcoal Gallery).
     - **`Download Mockup PNG`** button for instant sharing with clients, gift recipients, or r/quilting.

### Quilting Math & Edge Cases
- **True Physical Motif Scale**:
  - Convert motif spacing `d` (inches/cm) to canvas pixels via `pxPerUnit = quiltPixelW / totalQuiltW`.
  - Render procedural Canvas 2D vector tiles into an offscreen repeating `CanvasPattern` (with dashed micro-stitch option `[3, 2]` when zoomed in) so even a `240`-column quilt renders at 60 fps.
- **Bed Overhang Drop Math**:
  - Given mattress `(M_W, M_L)` and height `M_H = 14"` (`36 cm`), with the quilt `(Q_W, Q_H)` aligned to the head of the mattress (default; optional `"Below Pillows (−12\")"` toggle shifts the top edge down `12"` / `30 cm` to add `+12"` foot drop):
    - `sideDrop = (Q_W - M_W) / 2`
    - `footDrop = Q_H - M_L` (head-aligned: e.g., `90" × 100"` Queen quilt on `60" × 80"` Queen mattress → `15"` side drop, `20"` foot drop; or `Q_H - (M_L - 12")` when `"Below Pillows"` is toggled on)
  - Clip and shade the left/right/foot draped folds with soft perspective skew (`ctx.transform`) and ambient drop shadow so the overhang visually reflects `sideDrop` and `footDrop` accurately.
- **Edge Cases**:
  - If `Q_W < M_W` (e.g., placing a Crib quilt on a King bed), render the quilt flat centered on top of the mattress with zero side drape and show `"Does not cover mattress edges (−20\" per side)"`.
  - Pantograph overlay is purely visual and never alters cutting/yardage math; optional checkbox lets users include it in `Export High-Res PNG` and `Room Mockup PNG`.

### Client-Side Technical Design
- **State**:
  ```js
  state.pantograph = { enabled: false, motif: "baptist-fan", scale: 3, color: "#f8f4ec", opacity: 0.55 };
  ```
- **`.quilt` Persistence**: Optional `pantograph` key in `.quilt` JSON (default `enabled: false`); toggling pantograph is non-destructive and excluded from Undo/Redo history (or grouped cleanly).
- **Zero External Assets**: All 7 motifs and all 7 room/bed scenes are rendered via pure HTML5 Canvas 2D vector geometry + gradients (zero stock-photo licensing or network dependencies).

### Acceptance Criteria
- [ ] All 7 quilting motifs render crisply across the full quilt (including borders) at accurate physical inch/cm scale and update live as spacing, thread color, and opacity sliders move.
- [ ] Room Mockup accurately computes and displays left/right and foot mattress overhang drop in `in` (US) or `cm` (Metric) for all 5 bed sizes.
- [ ] Placing a `36" × 52"` Crib quilt on a Queen bed visually sits flat on the mattress and displays a clear under-sized warning; placing a `90" × 100"` Queen quilt on a Queen bed shows `15"` side drops visually draped over the mattress edges.
- [ ] `Download Mockup PNG` exports a clean `1800 × 1200 px` shareable image with zero network calls.

---

## Feature 10: Reusable Local Fabric Stash Drawer ("My Stash") & Live Yardage Sufficiency

- **Priority Tier**: Tier 3 — Signature Differentiator
- **Effort / Impact**: Medium Effort / High Impact
- **Target Quilter Persona**: Stash-Heavy Quilters, Scrap Quilters, and Print Collectors

### Problem & Quilter Value
Today, uploading a custom fabric photo inside `#swatch-popover` saves it *only* inside the current `.quilt` file—if the maker starts a second quilt tomorrow, they must re-upload and re-scale the same stash fabrics all over again. Meanwhile, dedicated stash apps fail because manual cataloging is tedious, yet quilters constantly ask: *"Do I have enough of this fabric in my stash, or do I need to buy more?"*

### User Experience & UI Placement
1. **Fabric Library Tab inside `#swatch-popover` (`.swatch-library-tabs`)**:
   - Add a 5th tab **`My Stash`** beside `Kona`, `Kaffe`, `Brandon`, and `Philip` (and add `My Stash` as an option in Palette Mixer's `#harmony-library-select` so users can auto-map any generated quilt directly to fabrics they already own!).
2. **One-Click Save to Stash**:
   - When a user uploads a fabric image (or picks a Kona/designer swatch) in `#swatch-popover`, show a **`+ Save to My Stash`** button with quick fields:
     - Fabric Name (pre-filled)
     - Owned Amount: numeric input + unit (`yd` / `FQ` / `m`, e.g., `1.5 yd` or `2 FQs`)
     - Optional Tag (e.g., `Low-Volume`, `Linen`, `Scraps`)
3. **Live Sufficiency Indicator (on Palette Swatches & PDF Section 02 Shopping List)**:
   - Any active palette swatch linked to a `My Stash` item displays a compact sufficiency badge:
     - **Green (`✓ Have 1.5 yd`)**: `owned >= needed`
     - **Amber (`~ Close: Have 1.0 / Need 1.13 yd`)**: `owned >= 0.85 * needed` (might fit without the 10% buffer!)
     - **Red (`Need +0.75 yd`)**: `owned < 0.85 * needed`
   - **PDF Section 02 (Shopping List)** automatically separates **"From Your Stash (Owned)"** from **"To Buy (Shortfall)"**, reducing estimated shopping cost accordingly!
4. **Stash Backup**: Export/Import `my-stash.json` button inside the `My Stash` tab so users can back up or transfer their stash between desktop and iPad without a cloud account.

### Quilting Math & Edge Cases
- **Fat Quarter Conversion**:
  - `1 FQ = 18" × 21"` (`45 × 53 cm`), usable area `~0.25 yd` of WOF equivalent for squares/HSTs (`calculateFatQuarterFit()` already computes exact FQ fit!).
  - When a stash entry is tracked in **FQs**, check sufficiency using exact `calculateFatQuarterFit(solidCount, hstStarterCount)` (i.e., `neededFQs <= ownedFQs`) rather than naive area division, because a `22"` border strip cannot be cut from a `21"` FQ!
- **Yardage Conversion Across US/Metric**:
  - Store `ownedInches` (canonical WOF length in inches, `1 yd = 36"`, `1 m = 39.3701"`) and `ownedFqs` (`integer`).
  - Compare `neededLengthIn` (from `calculateColorFabric()`, including `FABRIC_BUFFER`) against `ownedInches` so switching between `US · in` and `Metric · cm` keeps sufficiency badges 100% consistent.
- **Storage Quota Safety**:
  - Downscale uploaded stash thumbnails to max `384 × 384 px` JPEG (`quality: 0.82`, ~25–40 KB per fabric) before storing in IndexedDB so a 200-fabric stash uses `< 8 MB` of local storage.

### Client-Side Technical Design
- **IndexedDB Store**: Add a dedicated object store `fabricStash` (keyPath: `id`) to Quiltcaster's existing IndexedDB database (incrementing DB version cleanly in `onupgradeneeded` without touching existing draft records):
  ```js
  { id, name, avgHex, dataUrl, printScale, cutMode, ownedType: "yardage"|"fq", ownedInches, ownedFqs, tag, createdAt }
  ```
- **`.quilt` Persistence**: Each palette swatch already stores its embedded print data; add optional `stashId` reference so opening a `.quilt` file on the same browser automatically re-links live stash sufficiency, while opening it on another computer still renders the embedded fabric print seamlessly.
- **Palette Mixer Integration**: Adding `My Stash` to `#harmony-library-select` reuses the existing CIE-Lab / perceptual closest-color matching pipeline against `fabricStash` entries' `avgHex`.

### Acceptance Criteria
- [ ] Uploading a fabric image and clicking `+ Save to My Stash` persists it in IndexedDB; starting `+ New Quilt` or refreshing the browser shows it under the `My Stash` tab in `#swatch-popover`.
- [ ] Linking a stash fabric displays live Green/Amber/Red sufficiency badges that update immediately as grid size, quilt dimensions, or painted cells change.
- [ ] Selecting `My Stash` in Palette Mixer (`#harmony-library-select`) maps the active quilt to the closest fabrics owned by the user.
- [ ] PDF Section 02 clearly separates owned stash fabrics from remaining yardage to purchase.
- [ ] `Export Stash JSON` / `Import Stash JSON` round-trips all stash fabrics, thumbnails, and owned quantities cleanly with zero backend.

---

## Honorable Mentions (Future Backlog Beyond Top 10)

The following researched opportunities (`#7`) are valuable but intentionally deferred below the Top 10 to keep the roadmap focused:
1. **Printable Heirloom Quilt Label Generator**: Auto-populated maker/recipient/date/thumbnail label page appended to PDF or exported as PNG for inkjet fabric sheets. *(Easy future add-on to Feature 3's Export Popover.)*
2. **Project Cost, Longarm & Time Estimator**: Interactive budget calculator (`$/yd`, batting, longarm edge-to-edge `$0.015–$0.03/sq.in.` vs. custom `$0.035–$0.06/sq.in.` + shop minimums) extending PDF Section 02's existing rough budget line.
3. **On-Point (45° Diamond) Setting Layout**: Rotating the block grid 45° with auto-calculated straight-of-grain setting triangles (`block × √2 + 1.25"`) and corner triangles (`block ÷ √2 + 0.875"`). *(High geometric complexity across painting, rulers, and tiled PDFs; best tackled as a dedicated Phase 2 layout engine.)*
