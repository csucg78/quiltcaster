/**
 * Miriam's Quiltcaster — Client-side pixel-quilt designer & PDF booklet generator.
 *
 * Data pipeline:
 *   Uploaded Image (or .quilt JSON)
 *     -> Non-destructive normalized crop box (state.crop, 0..1)
 *     -> Cached 400px downsampled pixel buffer (rebuildSampleBuffer)
 *     -> Deterministic k-means++ palette extraction (extractPalette)
 *     -> Exact box-averaged square grid (computeSquareAverages)
 *     -> Real-time <canvas> preview (renderQuilt) + boutique jsPDF booklet (exportPdfPattern)
 *
 * Sections in this file:
 *   1. DOM References & Application State
 *   2. Color Math, Kona/Bella Fabric Catalog & K-Means++ Extraction
 *   3. Square Decomposition, Quilting Dimensions & Yardage Math
 *   4. Live Canvas Rendering & Interactive Palette Swatches
 *   5. Image Ingestion, Non-Destructive Cropping Buffer & .quilt Save/Load
 *   6. UI Event Wiring (Drag/Drop, Sliders, Units, Palette)
 *   7. Boutique PDF Pattern Booklet Generator (jsPDF + Embedded Fonts)
 *   8. Interactive Crop Canvas Controller (Touch + Mouse)
 */
(() => {
  "use strict";

  // DOM elements
  const dropStage = document.getElementById("drop-stage");
  const dropZone = document.getElementById("drop-zone");
  const errorBanner = document.getElementById("error-banner");
  const fileInput = document.getElementById("file-input");
  const workspace = document.getElementById("workspace");
  const topbarActions = document.getElementById("topbar-actions");
  const newImageBtn = document.getElementById("new-image-btn");
  const fileNameLabel = document.getElementById("file-name");
  const undoBtn = document.getElementById("undo-btn");
  const redoBtn = document.getElementById("redo-btn");
  const historyMenuBtn = document.getElementById("history-menu-btn");
  const historyPopover = document.getElementById("history-popover");
  const historyList = document.getElementById("history-list");
  const historyCount = document.getElementById("history-count");

  const squaresSlider = document.getElementById("squares-slider");
  const squaresValue = document.getElementById("squares-value");
  const totalSquaresLabel = document.getElementById("total-squares-label");
  const gridLayoutSelect = document.getElementById("grid-layout-select");
  const mathMenuBtn = document.getElementById("math-menu-btn");
  const mathMenuLabel = document.getElementById("math-menu-label");
  const mathMenuPopover = document.getElementById("math-menu-popover");
  const mathPropsBtn = document.getElementById("math-props-btn");
  const shuffleQuiltBtn = document.getElementById("shuffle-quilt-btn");
  const mathPropsPopover = document.getElementById("math-props-popover");
  const mathPropsTitle = document.getElementById("math-props-title");
  const mathPropsClose = document.getElementById("math-props-close");
  const mathPropsBody = document.getElementById("math-props-body");
  const mathReversePalette = document.getElementById("math-reverse-palette");
  const mathPropsReset = document.getElementById("math-props-reset");
  const mapPopover = document.getElementById("map-popover");
  const mapPopoverClose = document.getElementById("map-popover-close");
  const mapForm = document.getElementById("map-form");
  const mapLocationInput = document.getElementById("map-location-input");
  const mapUseLocationBtn = document.getElementById("map-use-location-btn");
  const mapCurrentLocChip = document.getElementById("map-current-loc-chip");
  const mapStyleSelect = document.getElementById("map-style-select");
  const mapLayerDesc = document.getElementById("map-layer-desc");
  const mapZoomSlider = document.getElementById("map-zoom-slider");
  const mapZoomValue = document.getElementById("map-zoom-value");
  const mapExtractPalette = document.getElementById("map-extract-palette");
  const mapStatus = document.getElementById("map-status");
  const mapLoadBtn = document.getElementById("map-load-btn");
  const mapQuickChips = document.querySelectorAll("[data-map-loc]");
  const seamLinesBtn = document.getElementById("seam-lines-btn");
  const thirdsOverlayBtn = document.getElementById("thirds-overlay-btn");
  const hstSwitchRow = document.getElementById("hst-switch-row");
  const hstLayoutHint = document.getElementById("hst-layout-hint");
  const hstToggle = document.getElementById("hst-toggle");
  const hstControls = document.getElementById("hst-controls");
  const hstModeBtns = document.querySelectorAll("[data-hst-mode]");
  const hstEdgePanel = document.getElementById("hst-edge-panel");
  const hstRatioPanel = document.getElementById("hst-ratio-panel");
  const hstEdgeSlider = document.getElementById("hst-edge-slider");
  const hstEdgeValue = document.getElementById("hst-edge-value");
  const hstRatioSlider = document.getElementById("hst-ratio-slider");
  const hstRatioValue = document.getElementById("hst-ratio-value");
  const paintToggleBtn = document.getElementById("paint-toggle-btn");
  const fillToggleBtn = document.getElementById("fill-toggle-btn");
  const eyedropperToggleBtn = document.getElementById("eyedropper-toggle-btn");
  const smoothToggleBtn = document.getElementById("smooth-toggle-btn");
  const panToggleBtn = document.getElementById("pan-toggle-btn");
  const paintBtnLabel = document.getElementById("paint-btn-label");
  const paintToolbar = document.getElementById("paint-toolbar");
  const paintFabricStrip = document.getElementById("paint-fabric-strip");
  const paintBrushBtns = document.querySelectorAll("[data-paint-brush]");
  const paintSizeBtns = document.querySelectorAll("[data-paint-size]");
  const paintStatusLabel = document.getElementById("paint-status-label");
  const paintClearBtn = document.getElementById("paint-clear-btn");

  const regionBtns = document.querySelectorAll("[data-region]");
  const unitModeBadge = document.getElementById("unit-mode-badge");
  const unitLabels = document.querySelectorAll("[data-unit-label]");
  const finishedSizeInput = document.getElementById("finished-size-input");
  const seamAllowanceInput = document.getElementById("seam-allowance-input");
  const quiltPresetSelect = document.getElementById("quilt-preset-select");
  const orientPortraitBtn = document.getElementById("orient-portrait-btn");
  const orientLandscapeBtn = document.getElementById("orient-landscape-btn");
  const quiltWidthInput = document.getElementById("quilt-width-input");
  const quiltHeightInput = document.getElementById("quilt-height-input");
  const dimensionsSummary = document.getElementById("dimensions-summary");
  const cutSquareLabel = document.getElementById("cut-square-label");
  const cutSquareValue = document.getElementById("cut-square-value");
  const cuttingSummaryInline = document.getElementById("cutting-summary-inline");
  const hstCutStat = document.getElementById("hst-cut-stat");
  const hstCutLabel = document.getElementById("hst-cut-label");
  const hstCutSquareValue = document.getElementById("hst-cut-square-value");
  const wofNote = document.getElementById("wof-note");
  const borderToggle = document.getElementById("border-toggle");
  const borderControls = document.getElementById("border-controls");
  const borderWidthInput = document.getElementById("border-width-input");
  const borderSwatchChip = document.getElementById("border-swatch-chip");
  const borderColorInput = document.getElementById("border-color-input");
  const borderMaterialSelect = document.getElementById("border-material-select");
  const borderYardageNote = document.getElementById("border-yardage-note");
  const bindingToggle = document.getElementById("binding-toggle");
  const bindingControls = document.getElementById("binding-controls");
  const bindingStripBtns = document.querySelectorAll("[data-binding-strip]");
  const bindingSwatchChip = document.getElementById("binding-swatch-chip");
  const bindingColorInput = document.getElementById("binding-color-input");
  const bindingMaterialSelect = document.getElementById("binding-material-select");
  const bindingYardageNote = document.getElementById("binding-yardage-note");
  const rulerOverlayBtn = document.getElementById("ruler-overlay-btn");
  const rulerTopCanvas = document.getElementById("ruler-top-canvas");
  const rulerSideCanvas = document.getElementById("ruler-side-canvas");
  const rulerCustomRow = document.getElementById("ruler-custom-row");
  const rulerSizeInput = document.getElementById("ruler-size-input");
  const exportRulerSelect = document.getElementById("export-ruler-select");
  const assemblyBlocksBtn = document.getElementById("assembly-blocks-btn");
  const previewRulerWidth = document.getElementById("preview-ruler-width");
  const previewRulerHeight = document.getElementById("preview-ruler-height");
  const cropSubtitle = document.getElementById("crop-subtitle");
  const cropQuiltSizeBtn = document.getElementById("crop-quilt-size-btn");

  const paletteSizeSlider = document.getElementById("palette-size-slider");
  const paletteSizeValue = document.getElementById("palette-size-value");
  const paletteGrid = document.getElementById("palette-grid");
  const addColorBtn = document.getElementById("add-color-btn");
  const harmonyPaletteBtn = document.getElementById("harmony-palette-btn");
  const harmonyPopover = document.getElementById("harmony-popover");
  const harmonyPopoverClose = document.getElementById("harmony-popover-close");
  const harmonyTabBtns = document.querySelectorAll("[data-harmony-tab]");
  const harmonyMathPanel = document.getElementById("harmony-math-panel");
  const harmonyCuratedPanel = document.getElementById("harmony-curated-panel");
  const harmonyCuratedList = document.getElementById("harmony-curated-list");
  const harmonyFormulaHint = document.getElementById("harmony-formula-hint");
  const harmonyRuleBtns = document.querySelectorAll("[data-harmony-rule]");
  const harmonyHueSlider = document.getElementById("harmony-hue-slider");
  const harmonyHueDot = document.getElementById("harmony-hue-dot");
  const harmonyHueValue = document.getElementById("harmony-hue-value");
  const harmonySatSlider = document.getElementById("harmony-sat-slider");
  const harmonySatValue = document.getElementById("harmony-sat-value");
  const harmonyContrastSlider = document.getElementById("harmony-contrast-slider");
  const harmonyContrastValue = document.getElementById("harmony-contrast-value");
  const harmonyLibrarySelect = document.getElementById("harmony-library-select");
  const harmonySnapCurrentBtn = document.getElementById("harmony-snap-current-btn");
  const harmonyMapNote = document.getElementById("harmony-map-note");
  const harmonyPreviewStrip = document.getElementById("harmony-preview-strip");
  const harmonyPreserveWrap = document.getElementById("harmony-preserve-wrap");
  const harmonyPreserveSlots = document.getElementById("harmony-preserve-slots");
  const harmonyReverseValues = document.getElementById("harmony-reverse-values");
  const harmonyRestoreBtn = document.getElementById("harmony-restore-btn");
  const harmonyRollBtn = document.getElementById("harmony-roll-btn");
  const snapKonaBtn = document.getElementById("snap-kona-btn");
  const resetPaletteBtn = document.getElementById("reset-palette-btn");

  const compareBtn = document.getElementById("compare-btn");
  const exportMoreBtn = document.getElementById("export-more-btn");
  const exportMorePopover = document.getElementById("export-more-popover");
  const exportMoreClose = document.getElementById("export-more-close");
  const exportPngSeams = document.getElementById("export-png-seams");
  const exportPngRulers = document.getElementById("export-png-rulers");
  const exportPngBtn = document.getElementById("export-png-btn");
  const exportSvgBtn = document.getElementById("export-svg-btn");
  const exportColoringLetters = document.getElementById("export-coloring-letters");
  const exportColoringPdfBtn = document.getElementById("export-coloring-pdf-btn");
  const exportSheetBtn = document.getElementById("export-sheet-btn");
  const exportPdfBtn = document.getElementById("export-pdf-btn");
  const assemblyModeSelect = document.getElementById("assembly-mode-select");
  const assemblyModeBtns = document.querySelectorAll(".segmented-btn[data-assembly]");
  const pageSizeSelect = document.getElementById("page-size-select");
  const savePatternBtn = document.getElementById("save-pattern-btn");
  const browseImageBtn = document.getElementById("browse-image-btn");
  const blankQuiltBtn = document.getElementById("blank-quilt-btn");
  const importImageBtn = document.getElementById("import-image-btn");
  const importImageInput = document.getElementById("import-image-input");
  const openPatternBtn = document.getElementById("open-pattern-btn");
  const openPatternBtnTop = document.getElementById("open-pattern-btn-top");
  const patternInput = document.getElementById("pattern-input");
  const fabricPatternInput = document.getElementById("fabric-pattern-input");

  const swatchPopover = document.getElementById("swatch-popover");
  const swatchPopoverTitle = document.getElementById("swatch-popover-title");
  const swatchPopoverClose = document.getElementById("swatch-popover-close");
  const swatchPopoverColor = document.getElementById("swatch-popover-color");
  const swatchPopoverHex = document.getElementById("swatch-popover-hex");
  const swatchRemovePrintBtn = document.getElementById("swatch-remove-print-btn");
  const swatchPrintPreviewRow = document.getElementById("swatch-print-preview-row");
  const swatchPrintThumb = document.getElementById("swatch-print-thumb");
  const swatchPrintName = document.getElementById("swatch-print-name");
  const swatchMatchAvgBtn = document.getElementById("swatch-match-avg-btn");
  const swatchPrintScaleRow = document.getElementById("swatch-print-scale-row");
  const swatchPrintScale = document.getElementById("swatch-print-scale");
  const swatchPrintScaleValue = document.getElementById("swatch-print-scale-value");
  const swatchCutModeBtns = document.querySelectorAll("[data-cut-mode]");
  const swatchUploadPrintBtn = document.getElementById("swatch-upload-print-btn");
  const swatchUploadPrintLabel = document.getElementById("swatch-upload-print-label");
  const swatchLibraryTabs = document.querySelectorAll("[data-lib-tab]");
  const swatchLibraryCaption = document.getElementById("swatch-library-caption");
  const swatchLibrarySearch = document.getElementById("swatch-library-search");
  const swatchLibraryGrid = document.getElementById("swatch-library-grid");

  const PRESET_LABELS = {
    mini: { in: 'Mini · 12×12 to 20×20"', cm: "Mini · 30×30 to 50×50 cm" },
    wall: { in: 'Wall Hanging · 20×20 to 40×40"', cm: "Wall Hanging · 50×50 to 100×100 cm" },
    crib: { in: 'Crib · 36×52"', cm: "Crib · 91×132 cm" },
    lap: { in: 'Lap · 40×50"', cm: "Lap · 102×127 cm" },
    throw: { in: 'Throw · 50×65"', cm: "Throw · 127×165 cm" },
    twin: { in: 'Twin · 68×86 to 70×90"', cm: "Twin · 173×218 to 178×229 cm" },
    double: { in: 'Double · 80×90 to 85×95"', cm: "Double · 203×229 to 216×241 cm" },
    queen: { in: 'Queen · 90×95 to 90×108"', cm: "Queen · 229×241 to 229×274 cm" },
    king: { in: 'King · 108×95 to 110×108"', cm: "King · 274×241 to 279×274 cm" },
  };

  function updatePresetOptionLabels(unit) {
    if (!quiltPresetSelect) return;
    Array.from(quiltPresetSelect.options).forEach((opt) => {
      const labels = PRESET_LABELS[opt.value];
      if (labels) {
        opt.textContent = unit === "cm" ? labels.cm : labels.in;
      }
    });
  }

  function syncRegionUI(unit) {
    const isMetric = unit === "cm";
    pageSizeSelect.value = isMetric ? "a4" : "letter";
    regionBtns.forEach((btn) => {
      const active = (isMetric && btn.dataset.region === "metric") || (!isMetric && btn.dataset.region === "us");
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
    if (unitModeBadge) {
      unitModeBadge.textContent = isMetric ? "cm · A4" : "in · Letter";
    }
    unitLabels.forEach((el) => {
      el.textContent = unit;
    });
    updatePresetOptionLabels(unit);
  }

  function setPageSize(size) {
    const valid = size === "a4" ? "a4" : "letter";
    pageSizeSelect.value = valid;
  }

  // Switches global regional standard between US (in + Letter) and Metric / Rest of World (cm + A4)
  function setGlobalRegionMode(mode, { convertValues = true, record = true, persist = true } = {}) {
    const nextUnit = mode === "metric" ? "cm" : "in";
    const changed = nextUnit !== state.unit;

    if (changed && convertValues) {
      const factor = nextUnit === "cm" ? 2.54 : 1 / 2.54;
      state.finishedSquareSize = Math.round(state.finishedSquareSize * factor * 100) / 100;
      state.seamAllowance = Math.round(state.seamAllowance * factor * 100) / 100;
      state.borderWidth = Math.round(state.borderWidth * factor * 100) / 100;
      if (QUILTING_RULER_PRESETS[state.rulerPreset]) {
        state.rulerSize = QUILTING_RULER_PRESETS[state.rulerPreset][nextUnit];
      } else {
        state.rulerSize = Math.round(state.rulerSize * factor * 10) / 10;
      }
      if (state.targetQuiltSize) {
        state.targetQuiltSize = {
          ...state.targetQuiltSize,
          w: state.targetQuiltSize.w * factor,
          h: state.targetQuiltSize.h * factor,
        };
      }
    }

    state.unit = nextUnit;
    finishedSizeInput.value = formatNumericInput(state.finishedSquareSize);
    seamAllowanceInput.value = formatNumericInput(state.seamAllowance);
    finishedSizeInput.step = nextUnit === "cm" ? "0.5" : "0.25";
    seamAllowanceInput.step = nextUnit === "cm" ? "0.1" : "0.125";
    if (borderWidthInput) {
      borderWidthInput.value = formatNumericInput(state.borderWidth);
      borderWidthInput.step = nextUnit === "cm" ? "0.5" : "0.25";
    }
    syncBindingStripLabels(nextUnit);
    syncQuiltingRulerUI();

    syncRegionUI(nextUnit);

    if (persist) {
      try {
        localStorage.setItem("quiltcaster-region", mode === "metric" ? "metric" : "us");
      } catch {
        // Ignore storage restrictions in private browsing
      }
    }

    if (state.image) {
      updateQuiltDimensions();
      if (!state.showingOriginal) {
        renderQuilt();
      }
      if (!cropStage.hidden) {
        updateCropLockUI();
        renderCropCanvas();
      }
      if (changed && record) {
        recordHistory(nextUnit === "cm" ? "Mode: Metric (cm · A4)" : "Mode: US (in · Letter)");
      }
    }
  }

  function setAssemblyMode(mode) {
    const valid = mode === "blocks" ? "blocks" : "rows";
    assemblyModeSelect.value = valid;
    assemblyModeBtns.forEach((btn) => {
      const active = btn.dataset.assembly === valid;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
  }

  function getCurrentProjectTitle() {
    const custom = fileNameLabel ? fileNameLabel.value.trim() : "";
    return custom || derivePatternTitle(state.fileName) || "Custom Pixel Quilt";
  }

  function syncProjectTitle(title, sourceEl = null) {
    const val = title || "";
    if (fileNameLabel && sourceEl !== fileNameLabel) {
      fileNameLabel.value = val;
    }
    const clean = val.trim();
    document.title = clean ? `${clean} · Miriam's Quiltcaster` : "Miriam's Quiltcaster";
  }

  if (fileNameLabel) {
    fileNameLabel.addEventListener("input", () => {
      syncProjectTitle(fileNameLabel.value, fileNameLabel);
      const clean = fileNameLabel.value.trim();
      recordHistory(clean ? `Renamed to "${clean}"` : "Cleared title", "title");
    });
  }

  function derivePatternTitle(filename) {
    const base = (filename || "Custom Quilt")
      .replace(/\.[^.]+$/, "")
      .replace(/[-_]+/g, " ")
      .trim();
    if (!base) return "Custom Pixel Quilt";
    return base.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  const previewToolbar = document.getElementById("preview-toolbar");
  const exportBar = document.getElementById("export-bar");
  const cropBtn = document.getElementById("crop-btn");
  const cropBtnLabel = document.getElementById("crop-btn-label");
  const cropStage = document.getElementById("crop-stage");
  const cropCanvas = document.getElementById("crop-canvas");
  const cropCtx = cropCanvas.getContext("2d");
  const cropAspectBtns = document.querySelectorAll(".crop-aspect-btn");
  const cropResetBtn = document.getElementById("crop-reset-btn");
  const cropReextractToggle = document.getElementById("crop-reextract-toggle");
  const cropCancelBtn = document.getElementById("crop-cancel-btn");
  const cropApplyBtn = document.getElementById("crop-apply-btn");

  const canvasFrame = document.getElementById("canvas-frame");
  const quiltViewportClip = document.getElementById("quilt-viewport-clip");
  const dropOverlay = document.getElementById("drop-overlay");
  const quiltCanvas = document.getElementById("quilt-canvas");
  const quiltCtx = quiltCanvas.getContext("2d");
  const hoverCellHud = document.getElementById("hover-cell-hud");
  const hoverHudCoord = document.getElementById("hover-hud-coord");
  const hoverHudSwatches = document.getElementById("hover-hud-swatches");
  const hoverHudName = document.getElementById("hover-hud-name");
  const hoverHudPos = document.getElementById("hover-hud-pos");
  const zoomOutBtn = document.getElementById("zoom-out-btn");
  const zoomPresetSelect = document.getElementById("zoom-preset-select");
  const zoomInBtn = document.getElementById("zoom-in-btn");
  const zoomFitBtn = document.getElementById("zoom-fit-btn");

  // Resolution-independent 240×240 normalized preference mask (matches HARD_MAX_COLS = 240):
  //   0 = Auto (governed by global HST toggle & ratio)
  //   1 = Force Solid Square
  //   2 = Force HST (auto sharpest '/' or '\' diagonal)
  //   3 = Force '/' HST
  //   4 = Force '\' HST
  const PAINT_MASK_RES = 240;

  // Application state
  const state = {
    image: null,
    objectUrl: null,
    fileName: "",
    // Normalized non-destructive crop box (0..1 relative to naturalWidth / naturalHeight)
    crop: { x: 0, y: 0, w: 1, h: 1 },
    // Cached downsampled pixel buffer for fast square averaging & palette extraction
    sampleWidth: 0,
    sampleHeight: 0,
    samplePixels: null,
    // Grid, Block Layout & Half-Square Triangles (HSTs)
    gridLayout: "grid", // "grid" | "staggered" | "brick" | "subway" | "vertical-brick"
    layoutCells: [], // Array of { idx, c, r, x0, y0, x1, y1, isHalf }
    layoutCellW: 0, // Last rendered cell width (px) on preview canvas
    layoutCellH: 0, // Last rendered cell height (px) on preview canvas
    cols: Number(squaresSlider.value),
    rows: 1,
    squareAverages: [], // Array of [r, g, b] for each cell (length = cols * rows)
    hstSlashAverages: [], // Array of [tlR, tlG, tlB, brR, brG, brB] per cell (/ diagonal)
    hstBackslashAverages: [], // Array of [blR, blG, blB, trR, trG, trB] per cell (\ diagonal)
    cellDiagStats: [], // Exact per-cell internal RGB variance & counts for true pixel-level SSE & diagonal dominance
    hstEnabled: hstToggle ? hstToggle.checked : false,
    hstMode: "edges", // "edges" (Edge Refinement) | "ratio" (Overall Ratio)
    hstEdgeSensitivity: hstEdgeSlider ? Number(hstEdgeSlider.value) : 55,
    hstRatio: hstRatioSlider ? Number(hstRatioSlider.value) : 35,
    hstCount: 0,
    smoothableDiag: new Uint8Array(0), // Per-cell: 0 = flat/non-edge, 1 = '/' smooths edge, 2 = '\' smooths edge
    paintMask: new Uint8Array(PAINT_MASK_RES * PAINT_MASK_RES),
    paintMode: false,
    panMode: false,
    paintBrush: "hst", // "color" | "hst-slash" | "hst-back" | "fill" | "hst" | "square" | "auto"
    paintSize: 3, // 1 | 3 | 5
    paintFabricIdx: 0, // Active palette index when painting colors/fabrics
    isBlankQuilt: false, // True when started from Paint Blank Quilt (no source photo)
    activeMathPattern: "", // Currently generated fractal/math pattern id (auto-regenerates on resize/layout change)
    userEditedPattern: false, // True once user paints/fills/smooths over a generated pattern so resizing preserves edits
    mathParams: {}, // Live parameter values for the active math/fractal pattern
    mathTransform: { offsetX: 0, offsetY: 0, scale: 1.0, rotate: 0 }, // Universal pan/zoom/rotate for all generated patterns
    mathReversePalette: false,
    activeMap: null, // { lat, lon, zoom, style, label, extractColors, stitchCanvas, cropX, cropY } when viewing a Map/Satellite quilt
    manualCells: new Map(), // "col,row" -> { t: 0|1|2, a: palIdx, b: palIdx }
    paintedCellsCount: 0,
    hasPaintedMask: false,
    cellTypes: new Uint8Array(0), // 0 = solid square, 1 = '/' HST (TL+BR), 2 = '\' HST (BL+TR)
    gridAssignments: new Int32Array(0), // Primary palette index (solid square, or Half A: TL / BL)
    gridAssignmentsB: new Int32Array(0), // Secondary palette index (Half B: BR / TR for HSTs, -1 for solid)
    solidCounts: new Int32Array(0), // Solid square count per palette color
    hstHalfCounts: new Int32Array(0), // HST triangle half count per palette color
    hstStarterCounts: new Int32Array(0), // 2-at-a-time HST starter squares needed per palette color
    usageCounts: new Int32Array(0), // Total pieces (solid + HST halves) per palette color
    // Palette: array of { id, r, g, b }
    palette: [],
    // Optional luminance-ordered source RGB clusters captured before a harmony palette swap,
    // allowing photos & satellite maps to keep their exact contours and HST diagonals while swapping fabrics
    sourcePalette: null,
    harmonyConfig: {
      tab: "math", // "math" | "curated"
      curatedId: "pnw",
      rule: "triadic",
      baseHue: 210,
      saturation: 62,
      contrast: 74,
      library: "kona",
      preserveSlots: true,
      reverseValues: false,
      lastMathTargets: [],
    },
    nextColorId: 1,
    showSeamLines: true,
    showRulerOverlay: true,
    showThirdsOverlay: false,
    showingOriginal: false,
    // Ephemeral Canvas Viewport Zoom & Pan (50%..800%, excluded from .quilt / Undo)
    viewportZoom: 1,
    viewportPanX: 0,
    viewportPanY: 0,
    viewportBaseW: 0,
    viewportBaseH: 0,
    // Quilting Ruler working unit size (none, standard presets: 5", 6.5", 9.5", 15", or custom)
    rulerPreset: "9.5",
    lastActiveRulerPreset: "9.5",
    rulerSize: 9.5,
    // Optional Finished Quilt Border & Double-Fold Binding Visualization (off by default)
    borderEnabled: false,
    borderWidth: 3.0,
    borderSource: "palette:0",
    borderCustomHex: "#f4efe6",
    borderUserPicked: false,
    bindingEnabled: false,
    bindingStripIn: 2.5, // 2.25 (2 1/4") or 2.5 (2 1/2" standard)
    bindingSource: "palette:0",
    bindingCustomHex: "#221f1a",
    bindingUserPicked: false,
    framePadPx: 0,
    frameBorderPx: 0,
    frameBindingPx: 0,
    // Physical quilt sizing
    unit: "in",
    finishedSquareSize: Number(finishedSizeInput.value) || 2.5,
    seamAllowance: Number(seamAllowanceInput.value) || 0.25,
    // Optional locked target quilt size ({ w, h, label } in current unit) when a preset or W×H is chosen
    targetQuiltSize: null,
    // Persistent Undo/Redo stack (saved inside .quilt pattern files)
    history: [],
    historyIndex: -1,
    isRestoringHistory: false,
    isDirty: false,
  };

  // --- Color Utilities ---

  function rgbToHex(r, g, b) {
    return (
      "#" +
      [r, g, b]
        .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
        .join("")
    );
  }

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }

  // Perceptually weighted squared RGB distance (redmean approximation)
  function colorDistanceSq(r1, g1, b1, r2, g2, b2) {
    const rMean = (r1 + r2) * 0.5;
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    return (
      (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db
    );
  }

  function luminance(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // Curated quilting fabric color catalog with closest Robert Kaufman Kona Cotton Solids
  // SKU & shade name, plus Moda Bella Solids alternative for the PDF Shopping List.
  // Format: [DisplayName, R, G, B, KonaShade, KonaSKU, BellaShade]
  const NAMED_FABRIC_COLORS = [
    ["White", 250, 250, 248, "Kona White", "K001-1387", "Bella White (9900-98)"],
    ["Ivory", 245, 240, 226, "Kona Snow", "K001-1339", "Bella Snow (9900-11)"],
    ["Cream", 240, 232, 212, "Kona Bone", "K001-1037", "Bella Ivory (9900-60)"],
    ["Linen", 228, 217, 197, "Kona Canvas", "K001-1317", "Bella Muslin (9900-97)"],
    ["Sand", 212, 196, 168, "Kona Sand", "K001-1323", "Bella Sand (9900-122)"],
    ["Tan", 194, 168, 134, "Kona Tan", "K001-1386", "Bella Tan (9900-32)"],
    ["Camel", 176, 139, 98, "Kona Suede", "K001-1855", "Bella Camel (9900-69)"],
    ["Warm Brown", 135, 94, 62, "Kona Chestnut", "K001-1073", "Bella Brown (9900-35)"],
    ["Cocoa", 105, 72, 52, "Kona Coffee", "K001-1081", "Bella Earth (9900-34)"],
    ["Espresso", 66, 46, 36, "Kona Espresso", "K001-1136", "Bella Espresso (9900-173)"],
    ["Silver Gray", 210, 212, 214, "Kona Silver", "K001-1333", "Bella Silver (9900-183)"],
    ["Light Gray", 180, 182, 184, "Kona Ash", "K001-1007", "Bella Dove (9900-83)"],
    ["Warm Gray", 150, 145, 138, "Kona Stone", "K001-1347", "Bella Etchings Stone (9900-169)"],
    ["Slate Gray", 112, 120, 128, "Kona Slate", "K001-1854", "Bella Graphite (9900-202)"],
    ["Charcoal", 64, 66, 70, "Kona Charcoal", "K001-1071", "Bella Charcoal (9900-284)"],
    ["Black", 28, 28, 30, "Kona Black", "K001-1019", "Bella Jet Black (9900-99)"],
    ["Pale Yellow", 248, 238, 178, "Kona Buttercup", "K001-1054", "Bella Buttercup (9900-23)"],
    ["Lemon", 244, 218, 92, "Kona Lemon", "K001-23", "Bella Canary (9900-24)"],
    ["Gold", 224, 176, 54, "Kona Gold", "K001-1161", "Bella Goldenrod (9900-112)"],
    ["Mustard", 198, 146, 38, "Kona Mustard", "K001-1240", "Bella Mustard (9900-217)"],
    ["Ochre", 176, 120, 36, "Kona Curry", "K001-1096", "Bella Amber (9900-247)"],
    ["Peach", 244, 194, 164, "Kona Peach", "K001-1269", "Bella Peach (9900-108)"],
    ["Apricot", 236, 162, 114, "Kona Apricot", "K001-1005", "Bella Cantaloupe (9900-141)"],
    ["Coral", 232, 118, 96, "Kona Coral", "K001-1084", "Bella Coral (9900-110)"],
    ["Tangerine", 228, 122, 48, "Kona Tangerine", "K001-1363", "Bella Orange (9900-77)"],
    ["Burnt Orange", 194, 88, 38, "Kona Spice", "K001-1343", "Bella Autumn (9900-248)"],
    ["Terracotta", 184, 88, 56, "Kona Terracotta", "K001-1367", "Bella Terracotta (9900-137)"],
    ["Rust", 154, 64, 38, "Kona Rust", "K001-1315", "Bella Rust (9900-56)"],
    ["Blush Pink", 242, 204, 206, "Kona Bellini", "K001-1144", "Bella Soft Pink (9900-20)"],
    ["Light Pink", 236, 172, 184, "Kona Peony", "K001-443", "Bella Baby Pink (9900-22)"],
    ["Dusty Rose", 196, 128, 138, "Kona Foxglove", "K001-432", "Bella Dusty Rose (9900-133)"],
    ["Rose", 204, 92, 116, "Kona Bubblegum", "K001-1058", "Bella Rose (9900-114)"],
    ["Berry", 168, 56, 92, "Kona Berry", "K001-1355", "Bella Berry (9900-115)"],
    ["Magenta", 186, 44, 114, "Kona Honeysuckle", "K001-1174", "Bella Magenta (9900-251)"],
    ["Bright Red", 208, 46, 46, "Kona Red", "K001-138", "Bella Scarlet (9900-48)"],
    ["Crimson", 168, 34, 42, "Kona Crimson", "K001-1091", "Bella Christmas Red (9900-16)"],
    ["Brick Red", 142, 48, 42, "Kona Brick", "K001-1042", "Bella Barn Red (9900-138)"],
    ["Burgundy", 108, 28, 42, "Kona Burgundy", "K001-1039", "Bella Burgundy (9900-49)"],
    ["Maroon", 82, 24, 32, "Kona Wine", "K001-1391", "Bella Wine (9900-50)"],
    ["Lavender", 204, 192, 226, "Kona Lavender", "K001-1221", "Bella Lavender (9900-28)"],
    ["Lilac", 178, 152, 206, "Kona Lilac", "K001-1215", "Bella Lilac (9900-147)"],
    ["Mauve", 156, 118, 154, "Kona Wisteria", "K001-1392", "Bella Mauve (9900-135)"],
    ["Violet", 126, 86, 168, "Kona Violet", "K001-1381", "Bella Amethyst (9900-149)"],
    ["Plum", 108, 52, 114, "Kona Plum", "K001-1289", "Bella Plum (9900-150)"],
    ["Eggplant", 72, 36, 82, "Kona Eggplant", "K001-1126", "Bella Eggplant (9900-151)"],
    ["Ice Blue", 218, 234, 244, "Kona Ice Frappe", "K001-1179", "Bella Porcelain (9900-180)"],
    ["Light Blue", 168, 204, 228, "Kona Sky", "K001-1342", "Bella Sky (9900-18)"],
    ["Sky Blue", 118, 176, 218, "Kona Bluebell", "K001-1028", "Bella Baby Blue (9900-19)"],
    ["Cornflower", 92, 138, 198, "Kona Cornflower", "K001-27", "Bella Cornflower (9900-128)"],
    ["Cobalt Blue", 46, 98, 178, "Kona Blue Jay", "K001-196", "Bella Sapphire (9900-129)"],
    ["Slate Blue", 88, 120, 148, "Kona Copenhagen", "K001-447", "Bella Slate Blue (9900-127)"],
    ["Denim", 64, 96, 134, "Kona Denim", "K001-1109", "Bella Denim (9900-74)"],
    ["Royal Blue", 38, 68, 142, "Kona Royal", "K001-1313", "Bella Royal (9900-37)"],
    ["Navy", 28, 44, 84, "Kona Navy", "K001-1243", "Bella Navy (9900-40)"],
    ["Midnight", 20, 28, 52, "Kona Nautical", "K001-1246", "Bella Midnight (9900-209)"],
    ["Mint", 188, 228, 208, "Kona Mint", "K001-1235", "Bella Mint (9900-163)"],
    ["Aqua", 116, 196, 196, "Kona Aqua", "K001-1006", "Bella Aqua (9900-72)"],
    ["Turquoise", 64, 168, 176, "Kona Turquoise", "K001-1376", "Bella Turquoise (9900-164)"],
    ["Teal", 38, 118, 128, "Kona Teal Blue", "K001-1365", "Bella Teal (9900-166)"],
    ["Deep Teal", 24, 78, 88, "Kona Peacock", "K001-1270", "Bella Deep Teal (9900-272)"],
    ["Pistachio", 188, 214, 156, "Kona Celery", "K001-1065", "Bella Pistachio (9900-160)"],
    ["Sage", 148, 172, 142, "Kona Sage", "K001-1320", "Bella Sage (9900-64)"],
    ["Seafoam", 142, 194, 168, "Kona Seafoam", "K001-1327", "Bella Seafoam (9900-162)"],
    ["Lime Green", 136, 188, 72, "Kona Lime", "K001-1219", "Bella Lime (9900-119)"],
    ["Kelly Green", 58, 148, 74, "Kona Kelly", "K001-1192", "Bella Kelly (9900-75)"],
    ["Emerald", 38, 124, 82, "Kona Emerald", "K001-1133", "Bella Emerald (9900-264)"],
    ["Moss Green", 106, 126, 72, "Kona Moss", "K001-1239", "Bella Moss (9900-158)"],
    ["Olive", 112, 114, 54, "Kona Olive", "K001-1262", "Bella Olive (9900-66)"],
    ["Forest Green", 42, 86, 54, "Kona Forest", "K001-1150", "Bella Forest (9900-44)"],
    ["Pine Green", 28, 58, 42, "Kona Spruce", "K001-1346", "Bella Pine (9900-45)"],
  ];

  // Curated Kaffe Fassett (FreeSpirit Classics & Collective) fabric catalog
  const KAFFE_FASSETT_FABRICS = [
    { id: "kf-abdot-turq", name: "Aboriginal Dot Turquoise", designer: "Kaffe Fassett", rgb: [42, 162, 174], colors: ["#1f9aa8", "#74dce0", "#f4d458", "#e86488", "#185866"], style: "dots" },
    { id: "kf-abdot-black", name: "Aboriginal Dot Black", designer: "Kaffe Fassett", rgb: [34, 34, 38], colors: ["#1e1e22", "#e85468", "#48b8c4", "#f0c848", "#88c454"], style: "dots" },
    { id: "kf-abdot-red", name: "Aboriginal Dot Red", designer: "Kaffe Fassett", rgb: [188, 42, 48], colors: ["#b82830", "#f4a442", "#f6d868", "#e87898", "#6e1620"], style: "dots" },
    { id: "kf-abdot-lime", name: "Aboriginal Dot Lime", designer: "Kaffe Fassett", rgb: [132, 184, 62], colors: ["#82b83c", "#d8ec68", "#3ea89c", "#f4c842", "#4c7828"], style: "dots" },
    { id: "kf-abdot-plum", name: "Aboriginal Dot Plum", designer: "Kaffe Fassett", rgb: [108, 46, 98], colors: ["#682c60", "#d864a8", "#5498c8", "#f2b858", "#3e183c"], style: "dots" },
    { id: "kf-abdot-ochre", name: "Aboriginal Dot Ochre", designer: "Kaffe Fassett", rgb: [204, 148, 48], colors: ["#c8922e", "#f6d668", "#c85238", "#4a8478", "#7c5218"], style: "dots" },
    { id: "kf-rglass-red", name: "Roman Glass Red", designer: "Kaffe Fassett", rgb: [184, 52, 62], colors: ["#7a1c28", "#c8343e", "#ec7854", "#f4c458", "#94346c"], style: "roman-glass" },
    { id: "kf-rglass-turq", name: "Roman Glass Turquoise", designer: "Kaffe Fassett", rgb: [44, 148, 162], colors: ["#185868", "#2d96a4", "#7ad8d4", "#4e6cb8", "#d8e488"], style: "roman-glass" },
    { id: "kf-rglass-purple", name: "Roman Glass Purple", designer: "Kaffe Fassett", rgb: [112, 58, 146], colors: ["#3e1e5e", "#743c9c", "#b874d8", "#4898c8", "#e87ca8"], style: "roman-glass" },
    { id: "kf-rglass-emerald", name: "Roman Glass Emerald", designer: "Kaffe Fassett", rgb: [46, 134, 86], colors: ["#1c5838", "#328c58", "#88cc68", "#3ca4a8", "#e8d658"], style: "roman-glass" },
    { id: "kf-rglass-pink", name: "Roman Glass Pink", designer: "Kaffe Fassett", rgb: [216, 102, 138], colors: ["#943258", "#dc668c", "#f4a8c0", "#f2b468", "#7c64b4"], style: "roman-glass" },
    { id: "kf-paper-jewel", name: "Paperweight Jewel", designer: "Kaffe Fassett", rgb: [98, 56, 132], colors: ["#281c48", "#c83868", "#3ca4b8", "#f2bc44", "#68b858"], style: "paperweight" },
    { id: "kf-paper-teal", name: "Paperweight Teal", designer: "Kaffe Fassett", rgb: [38, 126, 136], colors: ["#1a4e58", "#2d8c98", "#7ed2cc", "#e89248", "#c84c78"], style: "paperweight" },
    { id: "kf-paper-pumpkin", name: "Paperweight Pumpkin", designer: "Kaffe Fassett", rgb: [212, 104, 46], colors: ["#7c3018", "#d8682c", "#f4b448", "#4c8878", "#c44458"], style: "paperweight" },
    { id: "kf-paper-purple", name: "Paperweight Purple", designer: "Kaffe Fassett", rgb: [122, 68, 152], colors: ["#3c2058", "#7e44a2", "#c484dc", "#4cb4a8", "#f0b858"], style: "paperweight" },
    { id: "kf-stripe-bright", name: "Artisan Stripe Brights", designer: "Kaffe Fassett", rgb: [172, 86, 98], colors: ["#c83848", "#3288a8", "#e8b438", "#5c9e54", "#7a3e8c"], style: "stripe" },
  ];

  // Curated Brandon Mably (Kaffe Fassett Collective / FreeSpirit) graphic & geometric fabric catalog
  const BRANDON_MABLY_FABRICS = [
    { id: "bm-game-magenta", name: "Gameboard Magenta", designer: "Brandon Mably", rgb: [178, 48, 114], colors: ["#b62e72", "#e86aa8", "#3888b8", "#f2c448", "#2c1e38"], style: "gameboard" },
    { id: "bm-game-black", name: "Gameboard Black", designer: "Brandon Mably", rgb: [42, 42, 48], colors: ["#222228", "#e85448", "#48b4a8", "#f2c844", "#f0ece4"], style: "gameboard" },
    { id: "bm-game-purple", name: "Gameboard Purple", designer: "Brandon Mably", rgb: [108, 62, 148], colors: ["#6c3e94", "#a874d4", "#48a898", "#e88454", "#2e1c48"], style: "gameboard" },
    { id: "bm-bubble-aqua", name: "Bubble Stripe Aqua", designer: "Brandon Mably", rgb: [66, 174, 182], colors: ["#3caab4", "#98e2e4", "#f2cc48", "#e86888", "#246474"], style: "bubble-stripe" },
    { id: "bm-bubble-yellow", name: "Bubble Stripe Yellow", designer: "Brandon Mably", rgb: [228, 182, 54], colors: ["#e6b834", "#fae078", "#d85842", "#4898a8", "#946418"], style: "bubble-stripe" },
    { id: "bm-bubble-red", name: "Bubble Stripe Red", designer: "Brandon Mably", rgb: [194, 52, 58], colors: ["#c4343a", "#f07c68", "#f6ce58", "#3e8898", "#741a24"], style: "bubble-stripe" },
    { id: "bm-gingham-coral", name: "Gingham Coral", designer: "Brandon Mably", rgb: [224, 112, 96], colors: ["#e06c5c", "#f4a898", "#fbf2ee", "#c44238", "#f4cc78"], style: "gingham" },
    { id: "bm-gingham-purple", name: "Gingham Purple", designer: "Brandon Mably", rgb: [126, 78, 158], colors: ["#7c4c9e", "#b890d4", "#f2eaf8", "#4c286c", "#68b4b8"], style: "gingham" },
    { id: "bm-gingham-aqua", name: "Gingham Aqua", designer: "Brandon Mably", rgb: [72, 168, 176], colors: ["#46a6b0", "#98d8dc", "#eef8f8", "#226c78", "#e8c458"], style: "gingham" },
    { id: "bm-wobble-blue", name: "Wobble Blue", designer: "Brandon Mably", rgb: [48, 94, 164], colors: ["#1e4484", "#3668b8", "#7eb4e4", "#e8f0f8", "#288898"], style: "wobble" },
    { id: "bm-wobble-red", name: "Wobble Red", designer: "Brandon Mably", rgb: [188, 52, 62], colors: ["#7e1c24", "#c4343e", "#ec7e68", "#f6d078", "#a43868"], style: "wobble" },
    { id: "bm-wobble-green", name: "Wobble Green", designer: "Brandon Mably", rgb: [68, 146, 86], colors: ["#286438", "#469458", "#96cc78", "#e4e482", "#2e8488"], style: "wobble" },
    { id: "bm-comb-teal", name: "Comb Stripe Teal", designer: "Brandon Mably", rgb: [38, 128, 134], colors: ["#1a5c64", "#2c8c94", "#78c8c4", "#e88448", "#f2cc58"], style: "stripe" },
    { id: "bm-comb-rust", name: "Comb Stripe Rust", designer: "Brandon Mably", rgb: [176, 84, 48], colors: ["#7c3018", "#b8542e", "#e49654", "#488488", "#e8d488"], style: "stripe" },
    { id: "bm-fronds-turq", name: "Fronds Turquoise", designer: "Brandon Mably", rgb: [46, 152, 164], colors: ["#1c6874", "#329ca8", "#88dcd8", "#c8e068", "#e87888"], style: "chrysanthemum" },
    { id: "bm-checkmate-blue", name: "Checkmate Blue", designer: "Brandon Mably", rgb: [44, 78, 138], colors: ["#1e3868", "#345ea4", "#84b4e0", "#f0ece4", "#d87448"], style: "gameboard" },
  ];

  // Curated Philip Jacobs / Kaffe Fassett Collective (FreeSpirit) patterned fabric catalog
  // Modeled on My Favorite Quilt Store's Philip Jacobs collection (myfavoritequiltstore.com)
  const PHILIP_JACOBS_FABRICS = [
    { id: "pj-chrys-blue", name: "Japanese Chrysanthemum Blue", rgb: [54, 72, 148], colors: ["#1d2b68", "#3a54a8", "#6d78d4", "#d94f90", "#2f8ca6"], style: "chrysanthemum" },
    { id: "pj-chrys-purple", name: "Japanese Chrysanthemum Purple", rgb: [112, 62, 156], colors: ["#3c1d66", "#783ca8", "#b46be0", "#2fa89c", "#5b7ee0"], style: "chrysanthemum" },
    { id: "pj-chrys-magenta", name: "Japanese Chrysanthemum Magenta", rgb: [184, 48, 114], colors: ["#6e1542", "#c42e78", "#e86aa8", "#f0a058", "#502878"], style: "chrysanthemum" },
    { id: "pj-house-leeks-red", name: "House Leeks Red", rgb: [178, 84, 68], colors: ["#7a2628", "#c84b36", "#df8a44", "#7e9648", "#8d3c68"], style: "rosette" },
    { id: "pj-flora-green", name: "Flora Green", rgb: [116, 152, 92], colors: ["#3e6b46", "#78ad58", "#b2d478", "#8a72c4", "#e0c862"], style: "dahlia" },
    { id: "pj-shaggy-aqua", name: "Shaggy Aqua", rgb: [64, 166, 174], colors: ["#1e6878", "#38a8b2", "#88d6d4", "#e8c454", "#2e4884"], style: "shaggy" },
    { id: "pj-van-gogh-black", name: "Van Gogh Black", rgb: [44, 48, 62], colors: ["#1b1e28", "#344468", "#d6a438", "#c85c42", "#4e8e7c"], style: "swirl" },
    { id: "pj-brocade-peony-hot", name: "Brocade Peony Hot", rgb: [196, 62, 82], colors: ["#781a2c", "#d43652", "#f28444", "#f0c852", "#4c8456"], style: "peony" },
    { id: "pj-brocade-peony-nat", name: "Brocade Peony Natural", rgb: [212, 198, 176], colors: ["#e8dec8", "#c9b596", "#a87458", "#7e9478", "#d49c88"], style: "peony" },
    { id: "pj-guinea-white", name: "White Guinea Flower", rgb: [228, 220, 212], colors: ["#f2ece4", "#d8c8bc", "#e898a8", "#648e66", "#3a4048"], style: "dahlia" },
    { id: "pj-dancing-dahlias", name: "Dancing Dahlias Crimson", rgb: [172, 46, 56], colors: ["#5e1620", "#b82c38", "#e86452", "#f2b84c", "#3a6e4c"], style: "dahlia" },
    { id: "pj-cactus-gold", name: "Cactus Flower Gold", rgb: [212, 162, 54], colors: ["#946218", "#d89c28", "#f4cc58", "#c8543c", "#4e8458"], style: "chrysanthemum" },
    { id: "pj-hokusai-cobalt", name: "Hokusai's Mums Cobalt", rgb: [38, 86, 152], colors: ["#183668", "#2a5ea8", "#6ea4dc", "#e8d6a8", "#2c7c88"], style: "chrysanthemum" },
    { id: "pj-coleus-contrast", name: "Coleus Contrast", rgb: [98, 56, 78], colors: ["#321c2c", "#7e2c52", "#c44c68", "#88b454", "#e4c852"], style: "rosette" },
    { id: "pj-brassica-forest", name: "Brassica Forest", rgb: [52, 96, 68], colors: ["#1f4230", "#3a6e4c", "#6ea474", "#9c82b8", "#c8d688"], style: "rosette" },
    { id: "pj-millefiore-berry", name: "Millefiore Berry", rgb: [148, 54, 108], colors: ["#561c42", "#9e3472", "#d8649c", "#548ec4", "#f0b458"], style: "dahlia" },
    { id: "pj-gradi-teal", name: "Gradi Floral Teal", rgb: [42, 124, 128], colors: ["#1a565c", "#2d848a", "#68b8b4", "#e08468", "#f2d282"], style: "peony" },
    { id: "pj-petunias-rose", name: "Petunias Rose", rgb: [204, 108, 134], colors: ["#8e3654", "#cf6282", "#eda0b4", "#74a46c", "#f4d898"], style: "peony" },
    { id: "pj-pinwheels-indigo", name: "Pinwheels Indigo", rgb: [46, 56, 102], colors: ["#1d2448", "#36447c", "#6c7eb8", "#d88454", "#54a8a4"], style: "swirl" },
    { id: "pj-onion-rings-rust", name: "Onion Rings Rust", rgb: [176, 94, 54], colors: ["#7a341c", "#b8582c", "#e09248", "#c8b878", "#4c5c64"], style: "swirl" },
    { id: "pj-snow-leopard-grey", name: "Snow Leopard Grey", rgb: [144, 142, 138], colors: ["#5c5a56", "#908e88", "#c6c2ba", "#383634", "#d8cfc2"], style: "shaggy" },
    { id: "pj-exotic-coral", name: "Exotic Bloom Coral", rgb: [224, 114, 92], colors: ["#a83e2e", "#e26e56", "#f6a688", "#589e8c", "#f2d068"], style: "peony" },
    { id: "pj-gardenia-sage", name: "Gardenia Sage", rgb: [148, 174, 146], colors: ["#5a785c", "#8ea88c", "#c6d8be", "#f2ece0", "#c88e84"], style: "dahlia" },
    { id: "pj-lotus-plum", name: "Lotus Pond Plum", rgb: [98, 52, 92], colors: ["#3e1c3a", "#6e3468", "#a85c9c", "#4c8878", "#e8a472"], style: "chrysanthemum" },
  ];

  const pjSwatchCache = new Map();

  function getPhilipJacobsDataUrl(fabric) {
    if (!fabric) return null;
    if (pjSwatchCache.has(fabric.id)) return pjSwatchCache.get(fabric.id);
    const size = 192;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const pal = fabric.colors;

    // Seeded deterministic PRNG per fabric
    let seed = 0;
    for (let i = 0; i < fabric.id.length; i++) seed = (seed * 31 + fabric.id.charCodeAt(i)) | 0;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return ((seed >>> 0) % 10000) / 10000;
    };

    // Rich painted background
    ctx.fillStyle = pal[0];
    ctx.fillRect(0, 0, size, size);

    // Kaffe Fassett & Brandon Mably dedicated graphic/dot/glass/weave motif renderers
    if (fabric.style === "dots") {
      // Kaffe Fassett Aboriginal Dot: organic multi-sized colorful dot field
      const step = 16;
      for (let gy = 0; gy < size; gy += step) {
        for (let gx = 0; gx < size; gx += step) {
          const jx = (rand() - 0.5) * 6;
          const jy = (rand() - 0.5) * 6;
          const r = 2.6 + rand() * 3.8;
          ctx.fillStyle = pal[1 + Math.floor(rand() * (pal.length - 1))];
          ctx.beginPath();
          ctx.arc((gx + 8 + jx + size) % size, (gy + 8 + jy + size) % size, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const dataUrl = c.toDataURL("image/jpeg", 0.88);
      pjSwatchCache.set(fabric.id, dataUrl);
      return dataUrl;
    }

    if (fabric.style === "roman-glass") {
      // Kaffe Fassett Roman Glass: concentric mottled blown-glass rings & flecks
      for (let i = 0; i < 24; i++) {
        const cx = rand() * size;
        const cy = rand() * size;
        const r = 10 + rand() * 20;
        for (let ox = -size; ox <= size; ox += size) {
          for (let oy = -size; oy <= size; oy += size) {
            const x = cx + ox;
            const y = cy + oy;
            if (x + r < 0 || x - r > size || y + r < 0 || y - r > size) continue;
            ctx.fillStyle = pal[1 + (i % (pal.length - 1))];
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = pal[(i + 2) % pal.length];
            ctx.beginPath();
            ctx.arc(x, y, r * 0.58, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = pal[(i + 3) % pal.length];
            ctx.beginPath();
            ctx.arc(x, y, r * 0.25, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      const dataUrl = c.toDataURL("image/jpeg", 0.88);
      pjSwatchCache.set(fabric.id, dataUrl);
      return dataUrl;
    }

    if (fabric.style === "paperweight") {
      // Kaffe Fassett Paperweight: bold layered concentric glass medallions
      for (let i = 0; i < 9; i++) {
        const cx = rand() * size;
        const cy = rand() * size;
        const r = 24 + rand() * 22;
        for (let ox = -size; ox <= size; ox += size) {
          for (let oy = -size; oy <= size; oy += size) {
            const x = cx + ox;
            const y = cy + oy;
            if (x + r < 0 || x - r > size || y + r < 0 || y - r > size) continue;
            for (let ring = 4; ring >= 1; ring--) {
              ctx.fillStyle = pal[(i + ring) % pal.length];
              ctx.beginPath();
              ctx.arc(x, y, (r * ring) / 4, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      const dataUrl = c.toDataURL("image/jpeg", 0.88);
      pjSwatchCache.set(fabric.id, dataUrl);
      return dataUrl;
    }

    if (fabric.style === "stripe" || fabric.style === "bubble-stripe") {
      const cols = 8;
      const bw = size / cols;
      for (let i = 0; i < cols; i++) {
        ctx.fillStyle = pal[i % pal.length];
        ctx.fillRect(i * bw, 0, bw + 1, size);
        if (fabric.style === "bubble-stripe") {
          ctx.fillStyle = pal[(i + 2) % pal.length];
          for (let y = 10; y < size; y += 20) {
            ctx.beginPath();
            ctx.arc(i * bw + bw * 0.5, y + (i % 2) * 8, bw * 0.28, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      const dataUrl = c.toDataURL("image/jpeg", 0.88);
      pjSwatchCache.set(fabric.id, dataUrl);
      return dataUrl;
    }

    if (fabric.style === "gameboard" || fabric.style === "gingham") {
      const n = fabric.style === "gingham" ? 6 : 8;
      const sq = size / n;
      for (let r = 0; r < n; r++) {
        for (let col = 0; col < n; col++) {
          if (fabric.style === "gingham") {
            const idx = (r % 2) + (col % 2);
            ctx.fillStyle = pal[idx % pal.length];
          } else {
            ctx.fillStyle = pal[(r * 3 + col * 5 + Math.floor(rand() * 2)) % pal.length];
          }
          ctx.fillRect(col * sq, r * sq, sq + 0.5, sq + 0.5);
        }
      }
      const dataUrl = c.toDataURL("image/jpeg", 0.88);
      pjSwatchCache.set(fabric.id, dataUrl);
      return dataUrl;
    }

    if (fabric.style === "wobble") {
      const bands = 10;
      const bh = size / bands;
      for (let b = 0; b < bands; b++) {
        ctx.strokeStyle = pal[b % pal.length];
        ctx.lineWidth = bh * 0.72;
        ctx.beginPath();
        for (let x = 0; x <= size; x += 6) {
          const y = (b + 0.5) * bh + Math.sin((x / size) * Math.PI * 4 + b * 0.9) * 7;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      const dataUrl = c.toDataURL("image/jpeg", 0.88);
      pjSwatchCache.set(fabric.id, dataUrl);
      return dataUrl;
    }

    // Subtle painterly background wash
    for (let i = 0; i < 18; i++) {
      const gx = rand() * size;
      const gy = rand() * size;
      const gr = 24 + rand() * 44;
      ctx.fillStyle = pal[1 + (i % (pal.length - 1))];
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const drawFloralHead = (cx, cy, radius, style) => {
      // Draw wrapped across edges so the tile repeats organically
      for (let ox = -size; ox <= size; ox += size) {
        for (let oy = -size; oy <= size; oy += size) {
          const x = cx + ox;
          const y = cy + oy;
          if (x + radius < -4 || x - radius > size + 4 || y + radius < -4 || y - radius > size + 4) continue;
          ctx.save();
          ctx.translate(x, y);
          if (style === "chrysanthemum") {
            const petals = 20;
            for (let ring = 0; ring < 3; ring++) {
              const rLen = radius * (1 - ring * 0.26);
              const col = pal[(ring + 1) % pal.length];
              ctx.fillStyle = col;
              for (let p = 0; p < petals; p++) {
                const ang = (p / petals) * Math.PI * 2 + ring * 0.22;
                ctx.save();
                ctx.rotate(ang);
                ctx.beginPath();
                ctx.ellipse(rLen * 0.56, 0, rLen * 0.52, rLen * 0.14, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
              }
            }
            ctx.fillStyle = pal[pal.length - 1];
            ctx.beginPath();
            ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
            ctx.fill();
          } else if (style === "dahlia" || style === "rosette") {
            const rings = style === "rosette" ? 4 : 3;
            for (let ring = 0; ring < rings; ring++) {
              const count = 12 - ring * 2;
              const rDist = radius * (0.72 - ring * 0.2);
              const pRad = radius * (0.32 - ring * 0.05);
              ctx.fillStyle = pal[(ring + 1) % pal.length];
              for (let p = 0; p < count; p++) {
                const ang = (p / count) * Math.PI * 2 + ring * 0.35;
                ctx.beginPath();
                ctx.arc(Math.cos(ang) * rDist, Math.sin(ang) * rDist, pRad, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = pal[0];
                ctx.lineWidth = 1.2;
                ctx.stroke();
              }
            }
            ctx.fillStyle = pal[pal.length - 1];
            ctx.beginPath();
            ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
            ctx.fill();
          } else if (style === "peony") {
            for (let ring = 0; ring < 3; ring++) {
              const count = 7 + ring * 2;
              const rDist = radius * (0.58 - ring * 0.16);
              ctx.fillStyle = pal[(ring + 1) % pal.length];
              for (let p = 0; p < count; p++) {
                const ang = (p / count) * Math.PI * 2 + ring * 0.4;
                ctx.beginPath();
                ctx.ellipse(
                  Math.cos(ang) * rDist,
                  Math.sin(ang) * rDist,
                  radius * (0.42 - ring * 0.08),
                  radius * (0.28 - ring * 0.05),
                  ang,
                  0,
                  Math.PI * 2
                );
                ctx.fill();
              }
            }
            ctx.fillStyle = pal[3 % pal.length];
            ctx.beginPath();
            ctx.arc(0, 0, radius * 0.18, 0, Math.PI * 2);
            ctx.fill();
          } else if (style === "swirl") {
            for (let ring = 4; ring >= 1; ring--) {
              ctx.strokeStyle = pal[ring % pal.length];
              ctx.lineWidth = 5;
              ctx.beginPath();
              ctx.arc(0, 0, (radius * ring) / 4, 0, Math.PI * 1.85);
              ctx.stroke();
            }
          } else {
            // Shaggy painterly strokes
            for (let k = 0; k < 16; k++) {
              const ang = (k / 16) * Math.PI * 2;
              ctx.strokeStyle = pal[1 + (k % (pal.length - 1))];
              ctx.lineWidth = 4.5;
              ctx.lineCap = "round";
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(Math.cos(ang) * radius, Math.sin(ang) * radius);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      }
    };

    const motifCount = fabric.style === "shaggy" ? 11 : 7;
    for (let m = 0; m < motifCount; m++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = 28 + rand() * 26;
      drawFloralHead(cx, cy, rad, fabric.style);
    }

    const dataUrl = c.toDataURL("image/jpeg", 0.88);
    pjSwatchCache.set(fabric.id, dataUrl);
    return dataUrl;
  }

  function getClosestPhilipJacobsMatch(r, g, b) {
    let best = PHILIP_JACOBS_FABRICS[0];
    let bestDist = Infinity;
    for (let i = 0; i < PHILIP_JACOBS_FABRICS.length; i++) {
      const f = PHILIP_JACOBS_FABRICS[i];
      const d = colorDistanceSq(r, g, b, f.rgb[0], f.rgb[1], f.rgb[2]);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    return best;
  }

  function getFabricCatalogMatch(r, g, b) {
    let bestEntry = NAMED_FABRIC_COLORS[0];
    let bestDist = Infinity;
    for (let i = 0; i < NAMED_FABRIC_COLORS.length; i++) {
      const entry = NAMED_FABRIC_COLORS[i];
      const d = colorDistanceSq(r, g, b, entry[1], entry[2], entry[3]);
      if (d < bestDist) {
        bestDist = d;
        bestEntry = entry;
      }
    }
    const shadeClean = bestEntry[4].replace(/^Kona\s+/i, "");
    const query = encodeURIComponent(`Kona Cotton ${shadeClean}`);
    const pj = getClosestPhilipJacobsMatch(r, g, b);
    return {
      name: bestEntry[0],
      konaName: bestEntry[4],
      konaSku: bestEntry[5],
      bellaName: bestEntry[6],
      pjName: `Philip Jacobs ${pj.name}`,
      pjUrl: `https://myfavoritequiltstore.com/search?q=${encodeURIComponent(`Philip Jacobs ${pj.name}`)}`,
      fqsUrl: `https://www.fatquartershop.com/catalogsearch/result/?q=${query}`,
      msqcUrl: `https://www.missouriquiltco.com/search?q=${query}`,
      hancocksUrl: `https://www.hancockspaducah.com/search.php?search_query=${query}`,
    };
  }

  function getColorName(r, g, b) {
    return getFabricCatalogMatch(r, g, b).name;
  }

  // Deterministic k-means++ color quantization on sampled pixels
  function extractPalette(pixels, count) {
    // Subsample pixels to at most ~4000 opaque samples for instant extraction
    const totalPixels = pixels.length / 4;
    const stride = Math.max(1, Math.floor(totalPixels / 4000));
    const samples = [];
    for (let i = 0; i < totalPixels; i += stride) {
      const idx = i * 4;
      if (pixels[idx + 3] < 128) continue;
      samples.push([pixels[idx], pixels[idx + 1], pixels[idx + 2]]);
    }

    if (samples.length === 0) {
      return [{ id: state.nextColorId++, r: 200, g: 90, b: 50 }];
    }

    const k = Math.min(count, samples.length);

    // Deterministic farthest-point (k-means++ style) seeding
    // Pick the first centroid as the pixel closest to the overall mean
    let sumR = 0, sumG = 0, sumB = 0;
    for (const s of samples) {
      sumR += s[0];
      sumG += s[1];
      sumB += s[2];
    }
    const meanR = sumR / samples.length;
    const meanG = sumG / samples.length;
    const meanB = sumB / samples.length;

    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const d = colorDistanceSq(samples[i][0], samples[i][1], samples[i][2], meanR, meanG, meanB);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }

    const centroids = [samples[bestIdx].slice()];
    const minDists = new Float64Array(samples.length).fill(Infinity);

    for (let c = 1; c < k; c++) {
      const last = centroids[c - 1];
      let farthestIdx = 0;
      let farthestDist = -1;
      for (let i = 0; i < samples.length; i++) {
        const d = colorDistanceSq(samples[i][0], samples[i][1], samples[i][2], last[0], last[1], last[2]);
        if (d < minDists[i]) minDists[i] = d;
        if (minDists[i] > farthestDist) {
          farthestDist = minDists[i];
          farthestIdx = i;
        }
      }
      centroids.push(samples[farthestIdx].slice());
    }

    // Run Lloyd's iterations
    const assignments = new Int32Array(samples.length);
    const maxIter = 12;
    for (let iter = 0; iter < maxIter; iter++) {
      let changed = false;
      const accumR = new Float64Array(k);
      const accumG = new Float64Array(k);
      const accumB = new Float64Array(k);
      const counts = new Int32Array(k);

      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        let nearest = 0;
        let nearestDist = Infinity;
        for (let c = 0; c < k; c++) {
          const d = colorDistanceSq(s[0], s[1], s[2], centroids[c][0], centroids[c][1], centroids[c][2]);
          if (d < nearestDist) {
            nearestDist = d;
            nearest = c;
          }
        }
        if (assignments[i] !== nearest) {
          assignments[i] = nearest;
          changed = true;
        }
        accumR[nearest] += s[0];
        accumG[nearest] += s[1];
        accumB[nearest] += s[2];
        counts[nearest]++;
      }

      for (let c = 0; c < k; c++) {
        if (counts[c] > 0) {
          centroids[c][0] = Math.round(accumR[c] / counts[c]);
          centroids[c][1] = Math.round(accumG[c] / counts[c]);
          centroids[c][2] = Math.round(accumB[c] / counts[c]);
        }
      }

      if (!changed) break;
    }

    // Sort palette from darkest to lightest for easy reading
    centroids.sort((a, b) => luminance(a[0], a[1], a[2]) - luminance(b[0], b[1], b[2]));

    return centroids.map(([r, g, b]) => ({
      id: state.nextColorId++,
      r,
      g,
      b,
    }));
  }

  // --- Square Decomposition ---

  // Supported quilt block layouts (Square Grid + Staggered / Brick / Subway / Half-Drop)
  const GRID_LAYOUTS = {
    grid: { id: "grid", label: "Square Grid", aspect: 1.0, stagger: "none", supportsHst: true, unitName: "square" },
    staggered: { id: "staggered", label: "Staggered Squares", aspect: 1.0, stagger: "row", supportsHst: false, unitName: "square" },
    brick: { id: "brick", label: "Brick (Running Bond)", aspect: 1.5, stagger: "row", supportsHst: false, unitName: "brick" },
    subway: { id: "subway", label: "Subway Tile", aspect: 2.0, stagger: "row", supportsHst: false, unitName: "tile" },
    "vertical-brick": { id: "vertical-brick", label: "Vertical Brick", aspect: 2 / 3, stagger: "col", supportsHst: false, unitName: "brick" },
  };

  function getLayoutConfig(layoutId = state.gridLayout) {
    return GRID_LAYOUTS[layoutId] || GRID_LAYOUTS.grid;
  }

  function getUnitFinishedDims(finished = state.finishedSquareSize, layoutId = state.gridLayout) {
    const cfg = getLayoutConfig(layoutId);
    const base = Math.max(0.1, finished);
    if (cfg.aspect >= 1) {
      return { w: base * cfg.aspect, h: base };
    }
    return { w: base, h: base / cfg.aspect };
  }

  function buildLayoutCells(cols, rows, layoutId = state.gridLayout) {
    const cfg = getLayoutConfig(layoutId);
    const cells = [];
    if (cfg.stagger === "row") {
      for (let r = 0; r < rows; r++) {
        if (r % 2 === 0) {
          for (let c = 0; c < cols; c++) {
            cells.push({ idx: cells.length, c, r, x0: c, y0: r, x1: c + 1, y1: r + 1, isHalf: false });
          }
        } else {
          cells.push({ idx: cells.length, c: 0, r, x0: 0, y0: r, x1: 0.5, y1: r + 1, isHalf: true });
          for (let c = 1; c < cols; c++) {
            cells.push({ idx: cells.length, c, r, x0: c - 0.5, y0: r, x1: c + 0.5, y1: r + 1, isHalf: false });
          }
          cells.push({ idx: cells.length, c: cols, r, x0: cols - 0.5, y0: r, x1: cols, y1: r + 1, isHalf: true });
        }
      }
    } else if (cfg.stagger === "col") {
      for (let c = 0; c < cols; c++) {
        if (c % 2 === 0) {
          for (let r = 0; r < rows; r++) {
            cells.push({ idx: cells.length, c, r, x0: c, y0: r, x1: c + 1, y1: r + 1, isHalf: false });
          }
        } else {
          cells.push({ idx: cells.length, c, r: 0, x0: c, y0: 0, x1: c + 1, y1: 0.5, isHalf: true });
          for (let r = 1; r < rows; r++) {
            cells.push({ idx: cells.length, c, r, x0: c, y0: r - 0.5, x1: c + 1, y1: r + 0.5, isHalf: false });
          }
          cells.push({ idx: cells.length, c, r: rows, x0: c, y0: rows - 0.5, x1: c + 1, y1: rows, isHalf: true });
        }
      }
    } else {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          cells.push({ idx: cells.length, c, r, x0: c, y0: r, x1: c + 1, y1: r + 1, isHalf: false });
        }
      }
    }
    return cells;
  }

  function lookupLayoutCellIndex(fx, fy, cols, rows, layoutId = state.gridLayout) {
    const cfg = getLayoutConfig(layoutId);
    if (cfg.stagger === "row") {
      const r = Math.max(0, Math.min(rows - 1, Math.floor(fy)));
      const evenBefore = Math.ceil(r / 2);
      const oddBefore = Math.floor(r / 2);
      const rowStart = evenBefore * cols + oddBefore * (cols + 1);
      if (r % 2 === 0) {
        const c = Math.max(0, Math.min(cols - 1, Math.floor(fx)));
        return rowStart + c;
      }
      if (fx < 0.5) return rowStart;
      if (fx >= cols - 0.5) return rowStart + cols;
      const c = Math.max(1, Math.min(cols - 1, Math.floor(fx + 0.5)));
      return rowStart + c;
    }
    if (cfg.stagger === "col") {
      const c = Math.max(0, Math.min(cols - 1, Math.floor(fx)));
      const evenBefore = Math.ceil(c / 2);
      const oddBefore = Math.floor(c / 2);
      const colStart = evenBefore * rows + oddBefore * (rows + 1);
      if (c % 2 === 0) {
        const r = Math.max(0, Math.min(rows - 1, Math.floor(fy)));
        return colStart + r;
      }
      if (fy < 0.5) return colStart;
      if (fy >= rows - 0.5) return colStart + rows;
      const r = Math.max(1, Math.min(rows - 1, Math.floor(fy + 0.5)));
      return colStart + r;
    }
    const r = Math.max(0, Math.min(rows - 1, Math.floor(fy)));
    const c = Math.max(0, Math.min(cols - 1, Math.floor(fx)));
    return r * cols + c;
  }

  function syncGridLayoutUI() {
    const cfg = getLayoutConfig();
    if (gridLayoutSelect && gridLayoutSelect.value !== cfg.id) {
      gridLayoutSelect.value = cfg.id;
    }
    const hstAllowed = cfg.supportsHst;
    if (hstSwitchRow) {
      hstSwitchRow.hidden = false;
      hstSwitchRow.classList.toggle("is-staggered-hint", !hstAllowed);
    }
    if (hstLayoutHint) hstLayoutHint.hidden = hstAllowed;
    if (hstToggle && !hstAllowed && hstToggle.checked) {
      hstToggle.checked = false;
    }
    if (hstControls) hstControls.hidden = !hstAllowed || !state.hstEnabled;
    // Hide HST-only paint brushes when in staggered rectangular layouts (Smooth still works with intermediate squares!)
    document.querySelectorAll('[data-paint-brush="hst-slash"], [data-paint-brush="hst-back"], [data-paint-brush="hst"]').forEach((el) => {
      if (el.dataset.photoOnly === "true" && state.isBlankQuilt) {
        el.hidden = true;
      } else {
        el.hidden = !hstAllowed;
      }
    });
    if (!hstAllowed && (state.paintBrush === "hst-slash" || state.paintBrush === "hst-back" || state.paintBrush === "hst")) {
      setPaintBrush("color");
    }
  }

  function computeSquareAverages(skipInputEl = null) {
    if (!state.samplePixels) return;

    const w = state.sampleWidth;
    const h = state.sampleHeight;
    const cols = state.cols;
    const cfg = getLayoutConfig();
    // Preserve exact image aspect ratio using the layout's unit aspect (cellW / cellH)
    const rows = Math.max(1, Math.round((cols * cfg.aspect * h) / w));
    state.rows = rows;
    state.layoutCells = buildLayoutCells(cols, rows, cfg.id);

    const cellCount = state.layoutCells.length;
    const sumR = new Float64Array(cellCount);
    const sumG = new Float64Array(cellCount);
    const sumB = new Float64Array(cellCount);
    const sumSq = new Float64Array(cellCount);
    const counts = new Int32Array(cellCount);

    const isSquareGrid = cfg.stagger === "none";
    const data = state.samplePixels;

    if (!isSquareGrid) {
      // Exact pixel-footprint averaging for Staggered Squares, Brick, Subway Tile, and Vertical Brick
      for (let y = 0; y < h; y++) {
        const fy = ((y + 0.5) * rows) / h;
        for (let x = 0; x < w; x++) {
          const fx = ((x + 0.5) * cols) / w;
          const cIdx = lookupLayoutCellIndex(fx, fy, cols, rows, cfg.id);
          const pIdx = (y * w + x) * 4;
          sumR[cIdx] += data[pIdx];
          sumG[cIdx] += data[pIdx + 1];
          sumB[cIdx] += data[pIdx + 2];
          counts[cIdx]++;
        }
      }
      const averages = new Array(cellCount);
      for (let i = 0; i < cellCount; i++) {
        const n = counts[i] || 1;
        averages[i] = [sumR[i] / n, sumG[i] / n, sumB[i] / n];
      }
      state.squareAverages = averages;
      state.hstSlashAverages = [];
      state.hstBackslashAverages = [];
      state.cellDiagStats = [];
      squaresValue.textContent = `${cols} × ${rows}`;
      updateUnitBreakdownLabels();
      updateQuiltDimensions(skipInputEl);
      return;
    }

    // Triangle accumulators for '/' (TL + BR) and '\' (BL + TR) Half-Square Triangles (Square Grid only)
    const tlR = new Float64Array(cellCount);
    const tlG = new Float64Array(cellCount);
    const tlB = new Float64Array(cellCount);
    const tlSq = new Float64Array(cellCount);
    const tlN = new Int32Array(cellCount);
    const brR = new Float64Array(cellCount);
    const brG = new Float64Array(cellCount);
    const brB = new Float64Array(cellCount);
    const brSq = new Float64Array(cellCount);
    const brN = new Int32Array(cellCount);

    const blR = new Float64Array(cellCount);
    const blG = new Float64Array(cellCount);
    const blB = new Float64Array(cellCount);
    const blSq = new Float64Array(cellCount);
    const blN = new Int32Array(cellCount);
    const trR = new Float64Array(cellCount);
    const trG = new Float64Array(cellCount);
    const trB = new Float64Array(cellCount);
    const trSq = new Float64Array(cellCount);
    const trN = new Int32Array(cellCount);

    // Axis-aligned half accumulators (left vs right, top vs bottom) for exact H/V vs diagonal variance comparison
    const leftR = new Float64Array(cellCount);
    const leftG = new Float64Array(cellCount);
    const leftB = new Float64Array(cellCount);
    const leftSq = new Float64Array(cellCount);
    const leftN = new Int32Array(cellCount);
    const topR = new Float64Array(cellCount);
    const topG = new Float64Array(cellCount);
    const topB = new Float64Array(cellCount);
    const topSq = new Float64Array(cellCount);
    const topN = new Int32Array(cellCount);

    for (let y = 0; y < h; y++) {
      const fy = ((y + 0.5) * rows) / h;
      const row = Math.min(rows - 1, Math.floor(fy));
      const v = fy - row;
      const rowOffset = row * cols;
      for (let x = 0; x < w; x++) {
        const fx = ((x + 0.5) * cols) / w;
        const col = Math.min(cols - 1, Math.floor(fx));
        const u = fx - col;
        const pIdx = (y * w + x) * 4;
        const rVal = data[pIdx];
        const gVal = data[pIdx + 1];
        const bVal = data[pIdx + 2];
        const pSq = rVal * rVal + gVal * gVal + bVal * bVal;
        const cIdx = rowOffset + col;

        sumR[cIdx] += rVal;
        sumG[cIdx] += gVal;
        sumB[cIdx] += bVal;
        sumSq[cIdx] += pSq;
        counts[cIdx]++;

        if (u < 0.5) {
          leftR[cIdx] += rVal;
          leftG[cIdx] += gVal;
          leftB[cIdx] += bVal;
          leftSq[cIdx] += pSq;
          leftN[cIdx]++;
        }
        if (v < 0.5) {
          topR[cIdx] += rVal;
          topG[cIdx] += gVal;
          topB[cIdx] += bVal;
          topSq[cIdx] += pSq;
          topN[cIdx]++;
        }

        if (u + v < 1 || (u + v === 1 && u < 0.5)) {
          tlR[cIdx] += rVal;
          tlG[cIdx] += gVal;
          tlB[cIdx] += bVal;
          tlSq[cIdx] += pSq;
          tlN[cIdx]++;
        } else {
          brR[cIdx] += rVal;
          brG[cIdx] += gVal;
          brB[cIdx] += bVal;
          brSq[cIdx] += pSq;
          brN[cIdx]++;
        }

        if (v > u || (v === u && v >= 0.5)) {
          blR[cIdx] += rVal;
          blG[cIdx] += gVal;
          blB[cIdx] += bVal;
          blSq[cIdx] += pSq;
          blN[cIdx]++;
        } else {
          trR[cIdx] += rVal;
          trG[cIdx] += gVal;
          trB[cIdx] += bVal;
          trSq[cIdx] += pSq;
          trN[cIdx]++;
        }
      }
    }

    const regionVar = (sr, sg, sb, sq, n) =>
      n > 0 ? Math.max(0, sq - (sr * sr + sg * sg + sb * sb) / n) : 0;

    const averages = new Array(cellCount);
    const slashAvgs = new Array(cellCount);
    const backslashAvgs = new Array(cellCount);
    const cellDiagStats = new Array(cellCount);
    for (let i = 0; i < cellCount; i++) {
      const n = counts[i] || 1;
      const ar = sumR[i] / n;
      const ag = sumG[i] / n;
      const ab = sumB[i] / n;
      averages[i] = [ar, ag, ab];

      slashAvgs[i] = [
        tlN[i] > 0 ? tlR[i] / tlN[i] : ar,
        tlN[i] > 0 ? tlG[i] / tlN[i] : ag,
        tlN[i] > 0 ? tlB[i] / tlN[i] : ab,
        brN[i] > 0 ? brR[i] / brN[i] : ar,
        brN[i] > 0 ? brG[i] / brN[i] : ag,
        brN[i] > 0 ? brB[i] / brN[i] : ab,
      ];

      backslashAvgs[i] = [
        blN[i] > 0 ? blR[i] / blN[i] : ar,
        blN[i] > 0 ? blG[i] / blN[i] : ag,
        blN[i] > 0 ? blB[i] / blN[i] : ab,
        trN[i] > 0 ? trR[i] / trN[i] : ar,
        trN[i] > 0 ? trG[i] / trN[i] : ag,
        trN[i] > 0 ? trB[i] / trN[i] : ab,
      ];

      const varWhole = regionVar(sumR[i], sumG[i], sumB[i], sumSq[i], n);
      const varSlash =
        regionVar(tlR[i], tlG[i], tlB[i], tlSq[i], tlN[i]) +
        regionVar(brR[i], brG[i], brB[i], brSq[i], brN[i]);
      const varBack =
        regionVar(blR[i], blG[i], blB[i], blSq[i], blN[i]) +
        regionVar(trR[i], trG[i], trB[i], trSq[i], trN[i]);

      const ln = leftN[i];
      const rn = n - ln;
      const varVert =
        regionVar(leftR[i], leftG[i], leftB[i], leftSq[i], ln) +
        regionVar(sumR[i] - leftR[i], sumG[i] - leftG[i], sumB[i] - leftB[i], sumSq[i] - leftSq[i], rn);

      const tn = topN[i];
      const bn = n - tn;
      const varHoriz =
        regionVar(topR[i], topG[i], topB[i], topSq[i], tn) +
        regionVar(sumR[i] - topR[i], sumG[i] - topG[i], sumB[i] - topB[i], sumSq[i] - topSq[i], bn);

      cellDiagStats[i] = {
        n,
        nTL: tlN[i],
        nBR: brN[i],
        nBL: blN[i],
        nTR: trN[i],
        varWhole,
        varSlash,
        varBack,
        minAxisVar: Math.min(varVert, varHoriz),
      };
    }
    state.squareAverages = averages;
    state.hstSlashAverages = slashAvgs;
    state.hstBackslashAverages = backslashAvgs;
    state.cellDiagStats = cellDiagStats;

    squaresValue.textContent = `${cols} × ${rows}`;
    updateUnitBreakdownLabels();
    updateQuiltDimensions(skipInputEl);
  }

  function updateUnitBreakdownLabels() {
    const cfg = getLayoutConfig();
    if (cfg.stagger !== "none" && state.layoutCells.length > 0) {
      let fullCnt = 0;
      let halfCnt = 0;
      for (let i = 0; i < state.layoutCells.length; i++) {
        if (state.layoutCells[i].isHalf) halfCnt++;
        else fullCnt++;
      }
      totalSquaresLabel.textContent = `${fullCnt.toLocaleString()} ${cfg.unitName}s · ${halfCnt} halves`;
    } else {
      const total = state.cols * state.rows;
      const hsts = state.hstEnabled ? state.hstCount : 0;
      const solids = Math.max(0, total - hsts);
      if (state.hstEnabled && hsts > 0) {
        totalSquaresLabel.textContent = `${solids.toLocaleString()} sq · ${hsts.toLocaleString()} HSTs`;
      } else {
        totalSquaresLabel.textContent = `${total.toLocaleString()} squares`;
      }
    }
    if (hstEdgeValue) {
      hstEdgeValue.textContent = `${state.hstEdgeSensitivity}%`;
    }
    if (hstRatioValue) {
      hstRatioValue.textContent = `${state.hstRatio}%`;
    }
  }

  function formatMeasure(value, unit) {
    if (unit === "in") {
      // Quilters measure with fractional rulers: round to nearest 1/8"
      const eighths = Math.round(value * 8);
      const whole = Math.floor(eighths / 8);
      const rem = eighths % 8;
      const fracMap = { 1: "1/8", 2: "1/4", 3: "3/8", 4: "1/2", 5: "5/8", 6: "3/4", 7: "7/8" };
      if (rem === 0) return `${whole}"`;
      if (whole === 0) return `${fracMap[rem]}"`;
      return `${whole} ${fracMap[rem]}"`;
    }
    const rounded = Math.round(value * 10) / 10;
    const formatted = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
    return `${formatted} cm`;
  }

  // Extra fabric allowance for shrinkage, squaring up, and cutting mistakes
  const FABRIC_BUFFER = 0.1;

  function getFabricCode(index) {
    // A..Z, then AA..AZ
    if (index < 26) return String.fromCharCode(65 + index);
    return String.fromCharCode(65 + Math.floor(index / 26) - 1) + String.fromCharCode(65 + (index % 26));
  }

  function getUsableWof(unit) {
    return unit === "in" ? 42 : 106;
  }

  function formatYardsFraction(yards) {
    if (yards <= 0) return "0 yd";
    const eighths = Math.ceil(yards * 8);
    const whole = Math.floor(eighths / 8);
    const rem = eighths % 8;
    const fracMap = { 1: "1/8", 2: "1/4", 3: "3/8", 4: "1/2", 5: "5/8", 6: "3/4", 7: "7/8" };
    if (rem === 0) return `${whole} yd`;
    if (whole === 0) return `${fracMap[rem]} yd`;
    return `${whole} ${fracMap[rem]} yd`;
  }

  function formatFabricAmount(lengthInUnit, unit) {
    if (lengthInUnit <= 0) return unit === "in" ? "0 yd" : "0 m";
    if (unit === "in") {
      return formatYardsFraction(lengthInUnit / 36);
    }
    const meters = Math.ceil((lengthInUnit / 100) * 10) / 10;
    return `${meters.toFixed(1)} m`;
  }

  // Standard 2-at-a-time HST starter square cut size:
  // Finished square + 3.5 * seamAllowance (exact quilting standard: Finished + 7/8" at 1/4" seam).
  function getHstCutSize() {
    return Math.max(0.1, state.finishedSquareSize) + 3.5 * Math.max(0, state.seamAllowance);
  }

  function calculateColorFabric(solidSquareCount, hstStarterSquareCount = 0) {
    const unit = state.unit;
    const cutSize = Math.max(0.1, state.finishedSquareSize) + 2 * Math.max(0, state.seamAllowance);
    const hstCutSize = getHstCutSize();
    const wof = getUsableWof(unit);
    const squaresPerStrip = Math.max(1, Math.floor(wof / cutSize));
    const hstSquaresPerStrip = Math.max(1, Math.floor(wof / hstCutSize));
    if (solidSquareCount <= 0 && hstStarterSquareCount <= 0) {
      return {
        cutSize,
        hstCutSize,
        wof,
        squaresPerStrip,
        hstSquaresPerStrip,
        strips: 0,
        hstStrips: 0,
        length: 0,
        formatted: formatFabricAmount(0, unit),
      };
    }
    const strips = solidSquareCount > 0 ? Math.ceil(solidSquareCount / squaresPerStrip) : 0;
    const hstStrips = hstStarterSquareCount > 0 ? Math.ceil(hstStarterSquareCount / hstSquaresPerStrip) : 0;
    const length = strips * cutSize + hstStrips * hstCutSize;
    return {
      cutSize,
      hstCutSize,
      wof,
      squaresPerStrip,
      hstSquaresPerStrip,
      strips,
      hstStrips,
      length,
      formatted: formatFabricAmount(length * (1 + FABRIC_BUFFER), unit),
    };
  }

  function syncBindingStripLabels(unit = state.unit) {
    bindingStripBtns.forEach((btn) => {
      const val = Number(btn.dataset.bindingStrip);
      const is225 = Math.abs(val - 2.25) < 0.05;
      btn.textContent = unit === "cm" ? (is225 ? "5.7 cm" : "6.4 cm") : is225 ? '2 1/4"' : '2 1/2"';
      const active = Math.abs(state.bindingStripIn - val) < 0.05;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
  }

  // Standard quilting ruler sizes (US inches & Metric cm equivalents)
  const QUILTING_RULER_PRESETS = {
    "5": { in: 5, cm: 12.5, inLabel: '5"', cmLabel: "12.5" },
    "6.5": { in: 6.5, cm: 16.5, inLabel: '6½"', cmLabel: "16.5" },
    "9.5": { in: 9.5, cm: 24, inLabel: '9½"', cmLabel: "24" },
    "15": { in: 15, cm: 38, inLabel: '15"', cmLabel: "38" },
  };

  function computeAxisRulerStep(rulerSize, unitSpan, seam) {
    const safeSpan = Math.max(0.1, unitSpan);
    const safeSeam = Math.max(0, seam);
    // Max whole sewn units whose unfinished span (including 2× seam allowance) fits under the acrylic ruler
    const nUnfin = Math.floor((rulerSize - 2 * safeSeam + 1e-6) / safeSpan);
    if (nUnfin >= 2) {
      return { step: nUnfin, fitsUnfinished: true };
    }
    // If 2 units fit finished seam-to-seam (e.g. 2 × 2.5" = 5" on a 5" ruler), group by finished fit
    const nFin = Math.floor((rulerSize + 1e-6) / safeSpan);
    if (nFin >= 2) {
      return { step: nFin, fitsUnfinished: false };
    }
    return { step: 1, fitsUnfinished: safeSpan + 2 * safeSeam <= rulerSize + 1e-6 };
  }

  function computeQuiltingRulerSpec() {
    const unit = state.unit;
    const isNone = state.rulerPreset === "none";
    if (isNone) {
      return {
        unit,
        isNone: true,
        rulerSize: 0,
        rulerLabel: "None",
        stepCols: 0,
        stepRows: 0,
        blockCols: 8,
        blockRows: 8,
        blockLabel: "8×8",
        finW: 0,
        finH: 0,
        unfinW: 0,
        unfinH: 0,
        isSquareUnit: true,
        fitsUnfinished: false,
        exactFit: false,
      };
    }
    const rulerSize = Math.max(1, Number(state.rulerSize) || (unit === "cm" ? 24 : 9.5));
    const finished = Math.max(0.1, state.finishedSquareSize);
    const seam = Math.max(0, state.seamAllowance);
    const uDims = getUnitFinishedDims(finished, state.gridLayout);
    const xRes = computeAxisRulerStep(rulerSize, uDims.w, seam);
    const yRes = computeAxisRulerStep(rulerSize, uDims.h, seam);
    const stepCols = xRes.step;
    const stepRows = yRes.step;
    const finW = stepCols * uDims.w;
    const finH = stepRows * uDims.h;
    const unfinW = finW + 2 * seam;
    const unfinH = finH + 2 * seam;
    const isSquareUnit = stepCols === stepRows && Math.abs(finW - finH) < 0.01;
    const exactFit =
      xRes.fitsUnfinished &&
      yRes.fitsUnfinished &&
      Math.abs(unfinW - rulerSize) < 0.03 &&
      Math.abs(unfinH - rulerSize) < 0.03;
    return {
      unit,
      isNone: false,
      rulerSize,
      rulerLabel: formatMeasure(rulerSize, unit),
      stepCols,
      stepRows,
      blockCols: Math.max(1, stepCols),
      blockRows: Math.max(1, stepRows),
      blockLabel: `${stepCols}×${stepRows}`,
      finW,
      finH,
      unfinW,
      unfinH,
      isSquareUnit,
      fitsUnfinished: xRes.fitsUnfinished && yRes.fitsUnfinished,
      exactFit,
    };
  }

  function syncQuiltingRulerUI() {
    const unit = state.unit;
    const spec = computeQuiltingRulerSpec();
    const isNone = spec.isNone;
    const isCustom = !isNone && (state.rulerPreset === "custom" || !QUILTING_RULER_PRESETS[state.rulerPreset]);
    const activeVal = isNone ? "none" : isCustom ? "custom" : state.rulerPreset;

    if (rulerCustomRow) {
      rulerCustomRow.hidden = !isCustom;
    }
    if (rulerSizeInput) {
      rulerSizeInput.step = unit === "cm" ? "0.5" : "0.25";
      if (!isNone && document.activeElement !== rulerSizeInput) {
        rulerSizeInput.value = formatNumericInput(spec.rulerSize);
      }
    }

    if (exportRulerSelect) {
      Array.from(exportRulerSelect.options).forEach((opt) => {
        const preset = QUILTING_RULER_PRESETS[opt.value];
        if (opt.value === "none") {
          opt.textContent = "None";
        } else if (preset) {
          opt.textContent = unit === "cm" ? `${preset.cmLabel} cm Ruler` : `${preset.inLabel} Ruler`;
        } else if (opt.value === "custom") {
          opt.textContent = "Custom";
        }
      });
      exportRulerSelect.value = activeVal;

      let rulerTip = "No quilting ruler guides on preview or row charts (Blocks default to 8×8)";
      if (!isNone) {
        const unfinDesc = spec.isSquareUnit
          ? formatMeasure(spec.unfinW, unit)
          : `${formatMeasure(spec.unfinW, unit)} × ${formatMeasure(spec.unfinH, unit)}`;
        const finDesc = spec.isSquareUnit
          ? formatMeasure(spec.finW, unit)
          : `${formatMeasure(spec.finW, unit)} × ${formatMeasure(spec.finH, unit)}`;
        rulerTip = `${spec.rulerLabel} ruler → ${spec.stepCols}×${spec.stepRows} units · ${unfinDesc} unfinished (${finDesc} finished)`;
      }
      if (exportRulerSelect.hasAttribute("title")) exportRulerSelect.setAttribute("title", rulerTip);
      else exportRulerSelect.dataset.uiTip = rulerTip;
    }

    if (assemblyBlocksBtn) {
      assemblyBlocksBtn.textContent = `${spec.blockLabel} Blocks`;
      const blockTip = isNone
        ? "Piece manageable 8×8 square sub-blocks"
        : `Piece ${spec.blockLabel} sub-blocks sized to your ${spec.rulerLabel} quilting ruler`;
      if (assemblyBlocksBtn.hasAttribute("title")) assemblyBlocksBtn.setAttribute("title", blockTip);
      else assemblyBlocksBtn.dataset.uiTip = blockTip;
    }

    if (rulerOverlayBtn) {
      const shown = !isNone && state.showRulerOverlay;
      rulerOverlayBtn.classList.toggle("is-toggled", shown);
      rulerOverlayBtn.setAttribute("aria-pressed", shown ? "true" : "false");
      const ovTip = isNone
        ? "Quilting ruler is set to None — click to re-enable your quilting ruler grid (R)"
        : `Show or hide ${spec.rulerLabel} quilting ruler lines (${spec.blockLabel} units) (R)`;
      if (rulerOverlayBtn.hasAttribute("title")) rulerOverlayBtn.setAttribute("title", ovTip);
      else rulerOverlayBtn.dataset.uiTip = ovTip;
    }
  }

  function setRulerOverlayVisible(visible) {
    state.showRulerOverlay = Boolean(visible);
    if (state.showRulerOverlay && state.rulerPreset === "none") {
      const restorePreset =
        state.lastActiveRulerPreset && state.lastActiveRulerPreset !== "none" ? state.lastActiveRulerPreset : "9.5";
      state.rulerPreset = restorePreset;
      if (QUILTING_RULER_PRESETS[restorePreset]) {
        state.rulerSize = QUILTING_RULER_PRESETS[restorePreset][state.unit];
      }
    }
    syncQuiltingRulerUI();
  }

  function setQuiltingRulerPreset(presetKey, { focusCustom = false, enableOverlay = true, record = true } = {}) {
    const unit = state.unit;
    if (presetKey === "none") {
      if (state.rulerPreset !== "none") {
        state.lastActiveRulerPreset = state.rulerPreset;
      }
      state.rulerPreset = "none";
      state.showRulerOverlay = false;
    } else if (QUILTING_RULER_PRESETS[presetKey]) {
      state.rulerPreset = presetKey;
      state.lastActiveRulerPreset = presetKey;
      state.rulerSize = QUILTING_RULER_PRESETS[presetKey][unit];
      if (enableOverlay) state.showRulerOverlay = true;
    } else {
      state.rulerPreset = "custom";
      state.lastActiveRulerPreset = "custom";
      if (enableOverlay) state.showRulerOverlay = true;
    }
    syncQuiltingRulerUI();
    if (focusCustom && rulerSizeInput) {
      rulerSizeInput.focus();
      rulerSizeInput.select();
    }
    if (state.image) {
      renderQuilt();
      if (record && (presetKey === "none" || QUILTING_RULER_PRESETS[presetKey])) {
        const spec = computeQuiltingRulerSpec();
        recordHistory(
          spec.isNone ? "Quilting ruler: None" : `Quilting ruler: ${spec.rulerLabel} (${spec.blockLabel} units)`
        );
      }
    }
  }

  function getLightestAndDarkestPaletteIdx() {
    if (!state.palette || state.palette.length === 0) return { lightIdx: 0, darkIdx: 0 };
    let lightIdx = 0;
    let darkIdx = 0;
    let maxL = -Infinity;
    let minL = Infinity;
    state.palette.forEach((c, idx) => {
      const lum = luminance(c.r, c.g, c.b);
      if (lum > maxL) {
        maxL = lum;
        lightIdx = idx;
      }
      if (lum < minL) {
        minL = lum;
        darkIdx = idx;
      }
    });
    return { lightIdx, darkIdx };
  }

  function resolveFrameMaterial(sourceStr, customHex) {
    if (typeof sourceStr === "string" && sourceStr.startsWith("palette:")) {
      const idx = parseInt(sourceStr.slice(8), 10);
      if (Number.isFinite(idx) && state.palette[idx]) {
        const c = state.palette[idx];
        return {
          r: c.r,
          g: c.g,
          b: c.b,
          hex: rgbToHex(c.r, c.g, c.b),
          patternImg: c.patternImg || null,
          patternDataUrl: c.patternDataUrl || null,
          patternScale: c.patternScale || 1.0,
          paletteIdx: idx,
          label: `Fabric ${getFabricCode(idx)} (${getFabricDisplayName(c)})`,
        };
      }
    }
    const safeHex = /^#[0-9a-f]{6}$/i.test(customHex) ? customHex : "#f4efe6";
    const [r, g, b] = hexToRgb(safeHex);
    return {
      r,
      g,
      b,
      hex: safeHex,
      patternImg: null,
      patternDataUrl: null,
      patternScale: 1.0,
      paletteIdx: -1,
      label: getColorName(r, g, b),
    };
  }

  function syncFrameMaterialUI() {
    const populateSelect = (sel, sourceStr, customHex, chipEl, colorInp) => {
      if (!sel) return;
      let normalizedSource = sourceStr;
      if (typeof normalizedSource === "string" && normalizedSource.startsWith("palette:")) {
        const idx = parseInt(normalizedSource.slice(8), 10);
        if (!Number.isFinite(idx) || idx < 0 || idx >= state.palette.length) {
          normalizedSource = state.palette.length > 0 ? "palette:0" : "custom";
        }
      } else {
        normalizedSource = "custom";
      }

      sel.replaceChildren();
      state.palette.forEach((c, idx) => {
        const opt = document.createElement("option");
        opt.value = `palette:${idx}`;
        opt.textContent = `Fabric ${getFabricCode(idx)} · ${getFabricDisplayName(c)}`;
        if (normalizedSource === opt.value) opt.selected = true;
        sel.appendChild(opt);
      });
      const customOpt = document.createElement("option");
      customOpt.value = "custom";
      const [cr, cg, cb] = hexToRgb(/^#[0-9a-f]{6}$/i.test(customHex) ? customHex : "#f4efe6");
      customOpt.textContent = `Custom · ${getColorName(cr, cg, cb)}`;
      if (normalizedSource === "custom") customOpt.selected = true;
      sel.appendChild(customOpt);

      const mat = resolveFrameMaterial(normalizedSource, customHex);
      if (chipEl) {
        chipEl.style.backgroundColor = mat.hex;
        chipEl.style.backgroundImage = mat.patternDataUrl ? `url("${mat.patternDataUrl}")` : "";
      }
      if (colorInp) {
        colorInp.value = mat.hex;
      }
      return normalizedSource;
    };

    state.borderSource = populateSelect(
      borderMaterialSelect,
      state.borderSource,
      state.borderCustomHex,
      borderSwatchChip,
      borderColorInput
    ) || state.borderSource;
    state.bindingSource = populateSelect(
      bindingMaterialSelect,
      state.bindingSource,
      state.bindingCustomHex,
      bindingSwatchChip,
      bindingColorInput
    ) || state.bindingSource;

    if (borderToggle) borderToggle.checked = Boolean(state.borderEnabled);
    if (borderControls) borderControls.hidden = !state.borderEnabled;
    if (borderWidthInput && document.activeElement !== borderWidthInput) {
      borderWidthInput.value = formatNumericInput(state.borderWidth);
    }
    if (bindingToggle) bindingToggle.checked = Boolean(state.bindingEnabled);
    if (bindingControls) bindingControls.hidden = !state.bindingEnabled;
    syncBindingStripLabels(state.unit);
  }

  function calculateBackingAndBinding() {
    const unit = state.unit;
    const finished = Math.max(0.1, state.finishedSquareSize);
    const seam = Math.max(0, state.seamAllowance);
    const uDims = getUnitFinishedDims(finished, state.gridLayout);
    const centerW = state.cols * uDims.w;
    const centerH = state.rows * uDims.h;
    const bdrW = state.borderEnabled ? Math.max(0.25, state.borderWidth) : 0;
    const totalQuiltW = centerW + 2 * bdrW;
    const totalQuiltH = centerH + 2 * bdrW;

    // Border: 2 side strips (centerH) + 2 top/bottom strips (centerW + 2*bdrW) + join safety
    const borderJoinExtra = unit === "in" ? 8 : 20;
    const joinWof = unit === "in" ? 40 : 102;
    const borderCutW = Math.max(0.25, state.borderWidth) + 2 * seam;
    const borderLinear = 2 * centerH + 2 * (centerW + 2 * Math.max(0.25, state.borderWidth)) + borderJoinExtra;
    const borderStrips = Math.max(4, Math.ceil(borderLinear / joinWof));
    const borderLength = borderStrips * borderCutW * (1 + FABRIC_BUFFER);

    // Binding: outer perimeter + 12" (30 cm) for mitered corners & diagonal tail join
    const perimeter = 2 * (totalQuiltW + totalQuiltH);
    const bindingExtra = unit === "in" ? 12 : 30;
    const is225 = Math.abs(state.bindingStripIn - 2.25) < 0.05;
    const bindingStripW = unit === "in" ? (is225 ? 2.25 : 2.5) : is225 ? 5.7 : 6.4;
    const bindingStrips = Math.max(4, Math.ceil((perimeter + bindingExtra) / joinWof));
    const bindingLength = bindingStrips * bindingStripW * (1 + FABRIC_BUFFER);

    // Backing: +8" (20 cm) longarm/basting margin on both width and height of finished top
    const margin = unit === "in" ? 8 : 20;
    const wof = getUsableWof(unit);
    const backW = totalQuiltW + margin;
    const backH = totalQuiltH + margin;
    const panels = Math.ceil(backW / wof);
    const backingLength = panels * backH;

    return {
      borderCutW,
      borderStrips,
      borderAmount: formatFabricAmount(borderLength, unit),
      bindingStrips,
      bindingStripW,
      bindingAmount: formatFabricAmount(bindingLength, unit),
      backingPanels: panels,
      backingAmount: formatFabricAmount(backingLength, unit),
    };
  }

  function formatNumericInput(val) {
    const rounded = Math.round(val * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, "");
  }

  function syncOrientationButtons(quiltW, quiltH) {
    if (!orientPortraitBtn || !orientLandscapeBtn) return;
    const presetVal = quiltPresetSelect ? quiltPresetSelect.value : "custom";
    const isSquarePreset = presetVal === "mini" || presetVal === "wall";
    const isPortrait = !isSquarePreset && quiltH > quiltW + 0.05;
    const isLandscape = !isSquarePreset && quiltW > quiltH + 0.05;

    orientPortraitBtn.disabled = isSquarePreset;
    orientLandscapeBtn.disabled = isSquarePreset;

    orientPortraitBtn.classList.toggle("is-active", isPortrait);
    orientPortraitBtn.setAttribute("aria-checked", isPortrait ? "true" : "false");

    orientLandscapeBtn.classList.toggle("is-active", isLandscape);
    orientLandscapeBtn.setAttribute("aria-checked", isLandscape ? "true" : "false");

    const pTip = isSquarePreset
      ? "Square preset — choose a rectangular size or Custom to flip orientation"
      : "Vertical (Portrait) — flip quilt taller than wide";
    const lTip = isSquarePreset
      ? "Square preset — choose a rectangular size or Custom to flip orientation"
      : "Horizontal (Landscape) — flip quilt wider than tall";
    if (orientPortraitBtn.hasAttribute("title")) orientPortraitBtn.setAttribute("title", pTip);
    else orientPortraitBtn.dataset.uiTip = pTip;
    if (orientLandscapeBtn.hasAttribute("title")) orientLandscapeBtn.setAttribute("title", lTip);
    else orientLandscapeBtn.dataset.uiTip = lTip;
  }

  function updateQuiltDimensions(skipInputEl = null) {
    const unit = state.unit;
    const cfg = getLayoutConfig();
    const finished = Math.max(0.1, state.finishedSquareSize);
    const seam = Math.max(0, state.seamAllowance);
    const uDims = getUnitFinishedDims(finished, cfg.id);

    // Cut unit adds seam allowance on both left/right and top/bottom edges
    const cutW = uDims.w + 2 * seam;
    const cutH = uDims.h + 2 * seam;
    const isStaggered = cfg.stagger !== "none";

    if (isStaggered) {
      const halfCutW = cfg.stagger === "row" ? uDims.w * 0.5 + 2 * seam : cutW;
      const halfCutH = cfg.stagger === "col" ? uDims.h * 0.5 + 2 * seam : cutH;
      if (cutSquareLabel) cutSquareLabel.textContent = `Cut ${cfg.unitName}`;
      cutSquareValue.textContent = `${formatMeasure(cutW, unit)} × ${formatMeasure(cutH, unit)}`;
      if (hstCutLabel) hstCutLabel.textContent = "Edge half";
      if (hstCutStat) hstCutStat.hidden = false;
      if (dimensionsSummary) dimensionsSummary.classList.add("has-hst");
      if (hstCutSquareValue) hstCutSquareValue.textContent = `${formatMeasure(halfCutW, unit)} × ${formatMeasure(halfCutH, unit)}`;
      if (cuttingSummaryInline) {
        cuttingSummaryInline.textContent = `Cut ${formatMeasure(cutW, unit)} × ${formatMeasure(cutH, unit)} · ${formatMeasure(seam, unit)} seam`;
      }
    } else {
      const cutSize = finished + 2 * seam;
      if (cutSquareLabel) cutSquareLabel.textContent = "Cut square";
      cutSquareValue.textContent = state.hstEnabled
        ? formatMeasure(cutSize, unit)
        : `${formatMeasure(cutSize, unit)} × ${formatMeasure(cutSize, unit)}`;
      if (cuttingSummaryInline) {
        cuttingSummaryInline.textContent = `Cut ${formatMeasure(cutSize, unit)} sq · ${formatMeasure(seam, unit)} seam`;
      }
      if (hstCutLabel) hstCutLabel.textContent = "HST starter";
      const hstCutSize = getHstCutSize();
      if (hstCutStat) hstCutStat.hidden = !state.hstEnabled;
      if (dimensionsSummary) dimensionsSummary.classList.toggle("has-hst", state.hstEnabled);
      if (hstCutSquareValue) hstCutSquareValue.textContent = formatMeasure(hstCutSize, unit);
    }

    const quiltW = state.cols * uDims.w;
    const quiltH = state.rows * uDims.h;

    if (finishedSizeInput && skipInputEl !== finishedSizeInput) {
      finishedSizeInput.value = formatNumericInput(finished);
    }
    if (quiltWidthInput && skipInputEl !== quiltWidthInput) {
      quiltWidthInput.value = formatNumericInput(quiltW);
    }
    if (quiltHeightInput && skipInputEl !== quiltHeightInput) {
      quiltHeightInput.value = formatNumericInput(quiltH);
    }

    wofNote.textContent =
      unit === "in"
        ? `Yardage assumes 42" WOF + 10% buffer`
        : `Yardage assumes 106 cm WOF + 10% buffer`;

    const bdrExtra = state.borderEnabled ? 2 * Math.max(0.25, state.borderWidth) : 0;
    const totalFinishedW = quiltW + bdrExtra;
    const totalFinishedH = quiltH + bdrExtra;
    if (previewRulerWidth) previewRulerWidth.textContent = formatMeasure(totalFinishedW, unit);
    if (previewRulerHeight) previewRulerHeight.textContent = formatMeasure(totalFinishedH, unit);

    const frameCalc = calculateBackingAndBinding();
    if (borderYardageNote) {
      borderYardageNote.textContent = `Cut ${frameCalc.borderStrips} strips @ ${formatMeasure(
        frameCalc.borderCutW,
        unit
      )} × WOF · ${frameCalc.borderAmount}`;
    }
    if (bindingYardageNote) {
      bindingYardageNote.textContent = `Cut ${frameCalc.bindingStrips} strips @ ${formatMeasure(
        frameCalc.bindingStripW,
        unit
      )} × WOF · ${frameCalc.bindingAmount}`;
    }

    syncOrientationButtons(quiltW, quiltH);
    syncQuiltingRulerUI();
    updateSwatchCounts();
  }

  // --- Rendering ---

  // Fit the preview canvas cleanly inside the preview frame while preserving exact
  // aspect ratio, so the top and right architectural dimension rulers hug it tightly.
  function clampViewportPan() {
    const baseW = state.viewportBaseW || 0;
    const baseH = state.viewportBaseH || 0;
    const z = state.viewportZoom || 1;
    if (!baseW || !baseH) return;
    const scaledW = baseW * z;
    const scaledH = baseH * z;
    if (z <= 1.001) {
      state.viewportPanX = (baseW - scaledW) / 2;
      state.viewportPanY = (baseH - scaledH) / 2;
    } else {
      state.viewportPanX = Math.max(baseW - scaledW, Math.min(0, state.viewportPanX));
      state.viewportPanY = Math.max(baseH - scaledH, Math.min(0, state.viewportPanY));
    }
  }

  function syncZoomControlUI() {
    const z = state.viewportZoom || 1;
    if (zoomFitBtn) {
      zoomFitBtn.disabled = Math.abs(z - 1) < 0.005;
    }
    if (zoomOutBtn) zoomOutBtn.disabled = z <= 0.505;
    if (zoomInBtn) zoomInBtn.disabled = z >= 7.99;
    if (zoomPresetSelect) {
      const pct = Math.round(z * 100);
      const presets = ["0.5", "1", "1.5", "2", "4", "8"];
      const matched = presets.find((p) => Math.abs(Number(p) - z) < 0.015);
      let customOpt = zoomPresetSelect.querySelector('option[data-custom-zoom="true"]');
      if (matched) {
        if (customOpt) customOpt.remove();
        zoomPresetSelect.value = matched;
      } else {
        if (!customOpt) {
          customOpt = document.createElement("option");
          customOpt.dataset.customZoom = "true";
          zoomPresetSelect.appendChild(customOpt);
        }
        customOpt.value = String(z);
        customOpt.textContent = `${pct}%`;
        zoomPresetSelect.value = customOpt.value;
      }
    }
    syncCanvasDragCursor();
  }

  function applyViewportTransform({ redrawRulers = true } = {}) {
    clampViewportPan();
    if (quiltCanvas) {
      const z = state.viewportZoom || 1;
      quiltCanvas.style.transform =
        Math.abs(z - 1) < 0.001 && Math.abs(state.viewportPanX) < 0.5 && Math.abs(state.viewportPanY) < 0.5
          ? ""
          : `translate(${state.viewportPanX.toFixed(2)}px, ${state.viewportPanY.toFixed(2)}px) scale(${z})`;
    }
    syncZoomControlUI();
    if (redrawRulers && state.image && !state.showingOriginal && state.layoutCellW > 0) {
      const fp = computeFramePixels(state.cols, state.rows, state.layoutCellW, state.layoutCellH);
      drawGraduatedEdgeRulers(state.cols, state.rows, state.layoutCellW, state.layoutCellH, fp);
    }
  }

  let zoomRedrawTimer = 0;
  function setViewportZoom(nextZoom, anchorClientX = null, anchorClientY = null) {
    const oldZ = state.viewportZoom || 1;
    const clampedZ = Math.max(0.5, Math.min(8.0, Number(nextZoom) || 1));
    const baseW = state.viewportBaseW || (quiltViewportClip ? quiltViewportClip.clientWidth : 0);
    const baseH = state.viewportBaseH || (quiltViewportClip ? quiltViewportClip.clientHeight : 0);

    let ax = baseW / 2;
    let ay = baseH / 2;
    if (anchorClientX !== null && anchorClientY !== null && quiltViewportClip) {
      const clipRect = quiltViewportClip.getBoundingClientRect();
      if (clipRect.width > 0 && clipRect.height > 0) {
        ax = Math.max(0, Math.min(clipRect.width, anchorClientX - clipRect.left));
        ay = Math.max(0, Math.min(clipRect.height, anchorClientY - clipRect.top));
      }
    }

    if (clampedZ <= 1.001) {
      state.viewportZoom = clampedZ;
      clampViewportPan();
    } else {
      const contentX = (ax - state.viewportPanX) / oldZ;
      const contentY = (ay - state.viewportPanY) / oldZ;
      state.viewportZoom = clampedZ;
      state.viewportPanX = ax - contentX * clampedZ;
      state.viewportPanY = ay - contentY * clampedZ;
      clampViewportPan();
    }

    applyViewportTransform({ redrawRulers: true });
    hideHoverCellHud();

    // Debounced crisp internal buffer upgrade when zoomed above 125% (or back down to 100%)
    if (zoomRedrawTimer) clearTimeout(zoomRedrawTimer);
    zoomRedrawTimer = setTimeout(() => {
      zoomRedrawTimer = 0;
      if (state.image && !state.showingOriginal) renderQuilt();
    }, 140);
  }

  function resetViewportZoom() {
    state.viewportZoom = 1;
    state.viewportPanX = 0;
    state.viewportPanY = 0;
    applyViewportTransform({ redrawRulers: false });
  }

  function hideHoverCellHud() {
    if (hoverCellHud) hoverCellHud.hidden = true;
  }

  function sizePreviewCanvas(canvasW, canvasH) {
    if (!canvasW || !canvasH || !canvasFrame) return;
    const isMobile = window.innerWidth <= 600;
    const padX = isMobile ? 24 : 48;
    const rulerSideW = 38;
    const rulerTopH = 36;
    const availW = Math.max(140, (canvasFrame.clientWidth || 640) - padX - rulerSideW);
    const maxViewportH = Math.round(window.innerHeight * (isMobile ? 0.52 : 0.64));
    const availH = Math.max(180, maxViewportH - rulerTopH);
    const scale = Math.min(availW / canvasW, availH / canvasH);
    const cssW = Math.max(60, Math.round(canvasW * scale));
    const cssH = Math.max(60, Math.round(canvasH * scale));
    state.viewportBaseW = cssW;
    state.viewportBaseH = cssH;
    if (quiltViewportClip) {
      quiltViewportClip.style.width = `${cssW}px`;
      quiltViewportClip.style.height = `${cssH}px`;
    }
    quiltCanvas.style.width = `${cssW}px`;
    quiltCanvas.style.height = `${cssH}px`;
    applyViewportTransform({ redrawRulers: false });
  }

  // Returns the 2 closest palette indices [idx1, dist1, idx2, dist2] for (r, g, b) in O(K) time
  function findTopTwoPalette(r, g, b, palette) {
    let i1 = 0;
    let d1 = Infinity;
    let i2 = 0;
    let d2 = Infinity;
    for (let p = 0; p < palette.length; p++) {
      const pal = palette[p];
      const d = colorDistanceSq(r, g, b, pal.r, pal.g, pal.b);
      if (d < d1) {
        d2 = d1;
        i2 = i1;
        d1 = d;
        i1 = p;
      } else if (d < d2) {
        d2 = d;
        i2 = p;
      }
    }
    return [i1, d1, i2, d2];
  }

  // Evaluates the best distinct-color HST pair (pA !== pB) in O(K) time using top-2 palette candidates,
  // also reporting `naturalDistinct` (true when the two halves naturally map to two DIFFERENT palette fabrics).
  function bestDistinctHstPair(rA, gA, bA, rB, gB, bB, palette) {
    const [a1, da1, a2, da2] = findTopTwoPalette(rA, gA, bA, palette);
    const [b1, db1, b2, db2] = findTopTwoPalette(rB, gB, bB, palette);
    if (a1 !== b1) {
      return { pA: a1, pB: b1, err: 0.5 * (da1 + db1), naturalDistinct: true };
    }
    if (da1 + db2 <= da2 + db1) {
      return { pA: a1, pB: b2, err: 0.5 * (da1 + db2), naturalDistinct: false };
    }
    return { pA: a2, pB: b1, err: 0.5 * (da2 + db1), naturalDistinct: false };
  }

  function rgbDistSq(r1, g1, b1, r2, g2, b2) {
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    return dr * dr + dg * dg + db * db;
  }

  // Samples the normalized 240×240 paint preference mask at cell (col, row).
  // Because PAINT_MASK_RES >= HARD_MAX_COLS, every cell maps to a non-empty, disjoint span.
  function sampleCellPaintPref(col, row, cols, rows) {
    const R = PAINT_MASK_RES;
    const x0 = Math.round((col * R) / cols);
    const x1 = Math.max(x0 + 1, Math.round(((col + 1) * R) / cols));
    const y0 = Math.round((row * R) / rows);
    const y1 = Math.max(y0 + 1, Math.round(((row + 1) * R) / rows));
    const cx = Math.min(R - 1, Math.floor((x0 + x1) / 2));
    const cy = Math.min(R - 1, Math.floor((y0 + y1) / 2));
    return state.paintMask[cy * R + cx];
  }

  function writeCellPaintPref(col, row, cols, rows, prefVal) {
    if (col < 0 || col >= cols || row < 0 || row >= rows) return false;
    const R = PAINT_MASK_RES;
    const x0 = Math.round((col * R) / cols);
    const x1 = Math.max(x0 + 1, Math.round(((col + 1) * R) / cols));
    const y0 = Math.round((row * R) / rows);
    const y1 = Math.max(y0 + 1, Math.round(((row + 1) * R) / rows));
    let changed = false;
    for (let my = y0; my < y1; my++) {
      const rowOff = my * R;
      for (let mx = x0; mx < x1; mx++) {
        if (state.paintMask[rowOff + mx] !== prefVal) {
          state.paintMask[rowOff + mx] = prefVal;
          changed = true;
        }
      }
    }
    return changed;
  }

  function assignGridCells() {
    const cols = state.cols;
    const rows = state.rows;
    const cfg = getLayoutConfig();
    const isStaggered = cfg.stagger !== "none";
    if (!state.layoutCells || state.layoutCells.length === 0) {
      state.layoutCells = buildLayoutCells(cols, rows, cfg.id);
    }
    const totalCells = isStaggered ? state.layoutCells.length : cols * rows;
    const palette = state.palette;
    const K = palette.length;
    const matchPalette =
      state.sourcePalette && state.sourcePalette.length === K ? state.sourcePalette : palette;

    const cellTypes = new Uint8Array(totalCells);
    const assignmentsA = new Int32Array(totalCells);
    const assignmentsB = new Int32Array(totalCells).fill(-1);

    if (isStaggered) {
      if (!state.isBlankQuilt) {
        for (let i = 0; i < totalCells; i++) {
          const avg = state.squareAverages[i] || [244, 239, 230];
          let bestIdx = 0;
          let bestDist = Infinity;
          for (let p = 0; p < K; p++) {
            const pal = matchPalette[p];
            const d = colorDistanceSq(avg[0], avg[1], avg[2], pal.r, pal.g, pal.b);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = p;
            }
          }
          assignmentsA[i] = bestIdx;
        }
      }
      let effectivePaintedCount = 0;
      if (state.manualCells.size > 0) {
        for (let i = 0; i < totalCells; i++) {
          const cell = state.layoutCells[i];
          const manual = state.manualCells.get(`${cell.c},${cell.r}`);
          if (manual) {
            assignmentsA[i] = Math.max(0, Math.min(K - 1, manual.a));
            effectivePaintedCount++;
          }
        }
      }
      const solidCounts = new Int32Array(K);
      const hstHalfCounts = new Int32Array(K);
      const hstStarterCounts = new Int32Array(K);
      for (let i = 0; i < totalCells; i++) {
        solidCounts[assignmentsA[i]]++;
      }
      const usageCounts = new Int32Array(solidCounts);
      state.hasPaintedMask = state.manualCells.size > 0;
      state.smoothableDiag = new Uint8Array(0);
      state.paintedCellsCount = effectivePaintedCount;
      state.hstCount = 0;
      state.cellTypes = cellTypes;
      state.gridAssignments = assignmentsA;
      state.gridAssignmentsB = assignmentsB;
      state.solidCounts = solidCounts;
      state.hstHalfCounts = hstHalfCounts;
      state.hstStarterCounts = hstStarterCounts;
      state.usageCounts = usageCounts;
      return;
    }

    const sqBest = new Int32Array(totalCells);
    const sqErrors = new Float64Array(totalCells);
    const cellPrefs = new Uint8Array(totalCells);
    const smoothableDiag = new Uint8Array(totalCells);

    let rawMaskActiveCount = 0;
    if (!state.isBlankQuilt) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const pref = sampleCellPaintPref(c, r, cols, rows);
          cellPrefs[i] = pref;
          if (pref !== 0) rawMaskActiveCount++;

          const avg = state.squareAverages[i];
          let bestIdx = 0;
          let bestDist = Infinity;
          for (let p = 0; p < K; p++) {
            const pal = matchPalette[p];
            const d = colorDistanceSq(avg[0], avg[1], avg[2], pal.r, pal.g, pal.b);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = p;
            }
          }
          sqBest[i] = bestIdx;
          assignmentsA[i] = bestIdx;
          sqErrors[i] = bestDist;
        }
      }
    }
    state.hasPaintedMask = rawMaskActiveCount > 0 || state.manualCells.size > 0;

    let hstCount = 0;
    let effectivePaintedCount = 0;
    if (!state.isBlankQuilt && (state.hstEnabled || state.paintMode) && K >= 2) {
      const bestDiag = new Uint8Array(totalCells);
      const bestPairA = new Int32Array(totalCells);
      const bestPairB = new Int32Array(totalCells);
      const slashPairA = new Int32Array(totalCells);
      const slashPairB = new Int32Array(totalCells);
      const backPairA = new Int32Array(totalCells);
      const backPairB = new Int32Array(totalCells);
      const edgeScores = new Float64Array(totalCells);
      const rankScores = new Float64Array(totalCells);
      const autoCandidates = [];

      const needHstEval =
        state.paintMode || state.hstMode === "edges" || state.hstRatio > 0 || rawMaskActiveCount > 0;
      if (needHstEval) {
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const i = r * cols + c;
            const s = state.hstSlashAverages[i];
            const b = state.hstBackslashAverages[i];
            const slash = bestDistinctHstPair(s[0], s[1], s[2], s[3], s[4], s[5], matchPalette);
            const back = bestDistinctHstPair(b[0], b[1], b[2], b[3], b[4], b[5], matchPalette);
            slashPairA[i] = slash.pA;
            slashPairB[i] = slash.pB;
            backPairA[i] = back.pA;
            backPairB[i] = back.pB;

            // Exact pixel-level Sum of Squared Errors (SSE) via parallel-axis variance theorem:
            //   SSE(region, pal) = internalVar(region) + N_region * ||mean(region) - pal||^2
            // This compares solid squares vs '/' HST vs '\' HST at the actual pixel level —
            // preventing horizontal ocean horizons, vertical lines, or smooth sky gradients
            // from turning into nonsensical diagonal zigzags.
            const st = state.cellDiagStats[i];
            const avg = state.squareAverages[i];
            const sqPal = matchPalette[sqBest[i]];
            const solidSSE = st.varWhole + st.n * rgbDistSq(avg[0], avg[1], avg[2], sqPal.r, sqPal.g, sqPal.b);

            const sPalA = matchPalette[slash.pA];
            const sPalB = matchPalette[slash.pB];
            const slashSSE =
              st.varSlash +
              st.nTL * rgbDistSq(s[0], s[1], s[2], sPalA.r, sPalA.g, sPalA.b) +
              st.nBR * rgbDistSq(s[3], s[4], s[5], sPalB.r, sPalB.g, sPalB.b);

            const bPalA = matchPalette[back.pA];
            const bPalB = matchPalette[back.pB];
            const backSSE =
              st.varBack +
              st.nBL * rgbDistSq(b[0], b[1], b[2], bPalA.r, bPalA.g, bPalA.b) +
              st.nTR * rgbDistSq(b[3], b[4], b[5], bPalB.r, bPalB.g, bPalB.b);

            // Variance explained in source pixels by '/', '\', and best H/V axis split
            const slashExplained = Math.max(0, st.varWhole - st.varSlash);
            const backExplained = Math.max(0, st.varWhole - st.varBack);
            const axisExplained = Math.max(0, st.varWhole - st.minAxisVar);

            let hstSSE;
            let diagExplained;
            let otherDiagExplained;
            let naturalDistinct;
            let rawDiagContrast;
            if (slashSSE <= backSSE) {
              bestDiag[i] = 1; // '/' (TL + BR)
              bestPairA[i] = slash.pA;
              bestPairB[i] = slash.pB;
              hstSSE = slashSSE;
              diagExplained = slashExplained;
              otherDiagExplained = backExplained;
              naturalDistinct = slash.naturalDistinct;
              rawDiagContrast = Math.sqrt(colorDistanceSq(s[0], s[1], s[2], s[3], s[4], s[5]));
            } else {
              bestDiag[i] = 2; // '\' (BL + TR)
              bestPairA[i] = back.pA;
              bestPairB[i] = back.pB;
              hstSSE = backSSE;
              diagExplained = backExplained;
              otherDiagExplained = slashExplained;
              naturalDistinct = back.naturalDistinct;
              rawDiagContrast = Math.sqrt(colorDistanceSq(b[0], b[1], b[2], b[3], b[4], b[5]));
            }

            const sseGain = solidSSE - hstSSE;
            const reductionRatio = solidSSE > 1 ? sseGain / solidSSE : 0;

            // True diagonal edge criteria:
            //   1. Both triangle halves naturally map to two DIFFERENT palette fabrics (no fake splits on uniform areas)
            //   2. Diagonal split explains at least as much image variance as a horizontal/vertical cut (rejects flat horizons!)
            //   3. Chosen diagonal clearly beats the opposite diagonal (rejects ambiguous noise)
            //   4. HST eliminates at least 14% of true per-pixel SSE with real visible contrast
            const isTrueDiagonal =
              naturalDistinct &&
              diagExplained > 0 &&
              diagExplained >= axisExplained * 0.92 &&
              diagExplained >= otherDiagExplained * 1.2 &&
              reductionRatio >= 0.14 &&
              rawDiagContrast >= 24;

            if (isTrueDiagonal) {
              smoothableDiag[i] = bestDiag[i];
              const rmsGain = Math.sqrt(Math.max(0, sseGain / Math.max(1, st.n)));
              edgeScores[i] = reductionRatio * rmsGain;
            } else {
              smoothableDiag[i] = 0;
              edgeScores[i] = 0;
            }
            // For Mix Ratio mode, always rank genuine true diagonals highest, then by per-pixel SSE gain
            rankScores[i] =
              (isTrueDiagonal ? 1e6 : naturalDistinct ? 0 : -1e6) +
              (sseGain >= 0 ? Math.sqrt(sseGain / Math.max(1, st.n)) : -Math.sqrt(-sseGain / Math.max(1, st.n)));

            if (!state.hstEnabled) continue;

            const pref = cellPrefs[i];
            if (pref === 1) {
              // Force Solid Square
              effectivePaintedCount++;
            } else if (pref >= 2) {
              // Painted with △ Smooth Edges brush: ONLY convert cells where triangles genuinely smooth an edge!
              if (smoothableDiag[i] > 0) {
                effectivePaintedCount++;
                if (pref === 3) {
                  cellTypes[i] = 1;
                  assignmentsA[i] = slashPairA[i];
                  assignmentsB[i] = slashPairB[i];
                } else if (pref === 4) {
                  cellTypes[i] = 2;
                  assignmentsA[i] = backPairA[i];
                  assignmentsB[i] = backPairB[i];
                } else {
                  cellTypes[i] = bestDiag[i];
                  assignmentsA[i] = bestPairA[i];
                  assignmentsB[i] = bestPairB[i];
                }
                hstCount++;
              }
            } else {
              autoCandidates.push(i);
            }
          }
        }

        if (state.hstEnabled) {
          if (state.hstMode === "edges") {
            const t = (100 - state.hstEdgeSensitivity) / 100;
            const minEdgeScore = 3 + 55 * t * t;
            for (let k = 0; k < autoCandidates.length; k++) {
              const idx = autoCandidates[k];
              if (smoothableDiag[idx] > 0 && edgeScores[idx] >= minEdgeScore) {
                cellTypes[idx] = bestDiag[idx];
                assignmentsA[idx] = bestPairA[idx];
                assignmentsB[idx] = bestPairB[idx];
                hstCount++;
              }
            }
          } else if (state.hstRatio > 0 && autoCandidates.length > 0) {
            const targetAutoCount = Math.min(
              autoCandidates.length,
              Math.round(autoCandidates.length * (state.hstRatio / 100))
            );
            if (targetAutoCount > 0) {
              autoCandidates.sort((a, b) => rankScores[b] - rankScores[a]);
              for (let k = 0; k < targetAutoCount; k++) {
                const idx = autoCandidates[k];
                cellTypes[idx] = bestDiag[idx];
                assignmentsA[idx] = bestPairA[idx];
                assignmentsB[idx] = bestPairB[idx];
                hstCount++;
              }
            }
          }
        }
      }
    } else if (rawMaskActiveCount > 0) {
      for (let i = 0; i < totalCells; i++) {
        if (cellPrefs[i] === 1) effectivePaintedCount++;
      }
    }
    // Apply manual fabric/color painted cells on top (works on both Blank Quilts and Photo Quilts)
    if (state.manualCells.size > 0) {
      state.manualCells.forEach((cellData, key) => {
        const comma = key.indexOf(",");
        const mc = Number(key.slice(0, comma));
        const mr = Number(key.slice(comma + 1));
        if (mc < 0 || mc >= cols || mr < 0 || mr >= rows) return;
        const idx = mr * cols + mc;
        const pA = Math.max(0, Math.min(K - 1, cellData.a));
        const wasHst = cellTypes[idx] !== 0;
        if (cellData.t === 1 || cellData.t === 2) {
          const pB = Math.max(0, Math.min(K - 1, cellData.b >= 0 ? cellData.b : pA));
          if (pA === pB) {
            cellTypes[idx] = 0;
            assignmentsA[idx] = pA;
            assignmentsB[idx] = -1;
            if (wasHst) hstCount--;
          } else {
            cellTypes[idx] = cellData.t;
            assignmentsA[idx] = pA;
            assignmentsB[idx] = pB;
            if (!wasHst) hstCount++;
          }
        } else {
          cellTypes[idx] = 0;
          assignmentsA[idx] = pA;
          assignmentsB[idx] = -1;
          if (wasHst) hstCount--;
        }
        effectivePaintedCount++;
      });
    }

    // Automatic single-seam 45° diagonal HST smoothing for generated patterns & painted Blank Canvas quilts:
    // Uses flanking-diagonal validation (preserves crisp 90° box corners) + canonical tie-breaking
    // (self < other) so adjacent sides never double-bevel into saw-tooth zippers!
    if (state.isBlankQuilt && state.hstEnabled && K >= 2) {
      const baseA = new Int32Array(assignmentsA);
      const baseT = new Uint8Array(cellTypes);
      const diagCandidates = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          if (baseT[idx] !== 0) continue; // Keep manually placed or generator-native HSTs intact
          const self = baseA[idx];
          const up = r > 0 ? baseA[idx - cols] : self;
          const down = r + 1 < rows ? baseA[idx + cols] : self;
          const left = c > 0 ? baseA[idx - 1] : self;
          const right = c + 1 < cols ? baseA[idx + 1] : self;
          const upLeft = r > 0 && c > 0 ? baseA[idx - cols - 1] : self;
          const upRight = r > 0 && c + 1 < cols ? baseA[idx - cols + 1] : self;
          const downLeft = r + 1 < rows && c > 0 ? baseA[idx + cols - 1] : self;
          const downRight = r + 1 < rows && c + 1 < cols ? baseA[idx + cols + 1] : self;

          const corners = [];
          // '/' diagonal (TL + BR): requires flanking continuation along '/' (upRight or downLeft === self)
          // and canonical tie-break (self < other) so only one side of the stair-step bevels
          if (up === left && up !== self && self < up && (upRight === self || downLeft === self)) {
            corners.push({ diag: 1, a: up, b: self, other: up });
          }
          if (down === right && down !== self && self < down && (upRight === self || downLeft === self)) {
            corners.push({ diag: 1, a: self, b: down, other: down });
          }
          // '\' diagonal (BL + TR): requires flanking continuation along '\' (upLeft or downRight === self)
          if (down === left && down !== self && self < down && (upLeft === self || downRight === self)) {
            corners.push({ diag: 2, a: down, b: self, other: down });
          }
          if (up === right && up !== self && self < up && (upLeft === self || downRight === self)) {
            corners.push({ diag: 2, a: self, b: up, other: up });
          }

          if (corners.length === 1) {
            const best = corners[0];
            const palSelf = palette[self];
            const palOther = palette[best.other];
            const score = Math.sqrt(colorDistanceSq(palSelf.r, palSelf.g, palSelf.b, palOther.r, palOther.g, palOther.b));
            if (score > 0) {
              smoothableDiag[idx] = best.diag;
              diagCandidates.push({ idx, diag: best.diag, a: best.a, b: best.b, score });
            }
          }
        }
      }

      if (state.hstMode === "edges") {
        // Sensitivity 5% -> only highest-contrast bold edges; 100% -> every staircase diagonal
        const t = (100 - state.hstEdgeSensitivity) / 100;
        const minContrast = Math.pow(t, 1.5) * 320;
        for (let k = 0; k < diagCandidates.length; k++) {
          const d = diagCandidates[k];
          if (d.score >= minContrast) {
            cellTypes[d.idx] = d.diag;
            assignmentsA[d.idx] = d.a;
            assignmentsB[d.idx] = d.b;
            hstCount++;
          }
        }
      } else if (state.hstRatio > 0 && diagCandidates.length > 0) {
        const targetCnt = Math.min(
          diagCandidates.length,
          Math.round(diagCandidates.length * (state.hstRatio / 100))
        );
        if (targetCnt > 0) {
          diagCandidates.sort((a, b) => b.score - a.score);
          for (let k = 0; k < targetCnt; k++) {
            const d = diagCandidates[k];
            cellTypes[d.idx] = d.diag;
            assignmentsA[d.idx] = d.a;
            assignmentsB[d.idx] = d.b;
            hstCount++;
          }
        }
      }
    }

    state.smoothableDiag = smoothableDiag;
    state.paintedCellsCount = effectivePaintedCount;

    const solidCounts = new Int32Array(K);
    const hstHalfCounts = new Int32Array(K);
    const pairCounts = new Int32Array(K * K);

    for (let i = 0; i < totalCells; i++) {
      const t = cellTypes[i];
      const pA = assignmentsA[i];
      if (t === 0) {
        solidCounts[pA]++;
      } else {
        const pB = assignmentsB[i];
        hstHalfCounts[pA]++;
        hstHalfCounts[pB]++;
        const u = Math.min(pA, pB);
        const v = Math.max(pA, pB);
        pairCounts[u * K + v]++;
      }
    }

    // 2-at-a-time HST piecing: 1 starter square of u + 1 starter square of v yields 2 finished u/v HSTs
    const hstStarterCounts = new Int32Array(K);
    for (let u = 0; u < K; u++) {
      for (let v = u; v < K; v++) {
        const cnt = pairCounts[u * K + v];
        if (cnt > 0) {
          const pairsNeeded = Math.ceil(cnt / 2);
          hstStarterCounts[u] += pairsNeeded;
          hstStarterCounts[v] += pairsNeeded;
        }
      }
    }

    const usageCounts = new Int32Array(K);
    for (let p = 0; p < K; p++) {
      usageCounts[p] = solidCounts[p] + hstHalfCounts[p];
    }

    state.hstCount = hstCount;
    state.cellTypes = cellTypes;
    state.gridAssignments = assignmentsA;
    state.gridAssignmentsB = assignmentsB;
    state.solidCounts = solidCounts;
    state.hstHalfCounts = hstHalfCounts;
    state.hstStarterCounts = hstStarterCounts;
    state.usageCounts = usageCounts;
  }

  // Deterministic 0..1 hash per quilt cell so natural fabric cuts stay stable across re-renders
  function cellHash(r, c, salt) {
    let h = (r * 374761393 + c * 668265263 + salt * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function getFabricDisplayName(color) {
    if (color && color.patternDataUrl) {
      return (color.patternName && color.patternName.trim()) || "Custom Print";
    }
    return getColorName(color.r, color.g, color.b);
  }

  function drawQuiltCellsToContext(
    ctx,
    cols,
    rows,
    squarePx,
    { grayscale = false, showSeams = false, cellW = squarePx, cellH = squarePx } = {}
  ) {
    const palette = state.palette;
    const cfg = getLayoutConfig();
    const isStaggered = cfg.stagger !== "none";
    const colorCss = palette.map((pal) => {
      if (grayscale) {
        const lum = Math.round(luminance(pal.r, pal.g, pal.b));
        return `rgb(${lum}, ${lum}, ${lum})`;
      }
      return `rgb(${pal.r}, ${pal.g}, ${pal.b})`;
    });

    // Build seamlessly mirror-tiled offscreen canvases for any swatch with a loaded fabric print.
    // Print size scales proportionally with grid density (24 / gridSpan) so sliding Chunky <-> Fine
    // keeps fabric motifs at a consistent physical size, while default 24 cols @ 1.0x shows the full swatch.
    const gridSpan = Math.max(4, Math.max(cols, rows));
    const cellTiles = grayscale
      ? null
      : palette.map((pal) => {
          const img = pal.patternImg;
          if (!img || !img.complete || img.naturalWidth <= 0) return null;
          const iw = img.naturalWidth;
          const ih = img.naturalHeight;
          const baseSide = Math.min(iw, ih);
          const scale = clampNumber(pal.patternScale, 0.4, 2.5, 1.0);
          const cutMode = pal.patternCutMode === "varied" ? "varied" : "repeat";
          const cropSide = Math.max(12, Math.min(baseSide * 3.0, (baseSide * (24 / gridSpan)) / scale));
          // Use an odd tile count >= 3 so the center tile is always the exact unflipped uploaded swatch
          const minTilesX = Math.max(3, Math.ceil(cropSide / iw) + 1);
          const minTilesY = Math.max(3, Math.ceil(cropSide / ih) + 1);
          const tilesX = minTilesX % 2 === 0 ? minTilesX + 1 : minTilesX;
          const tilesY = minTilesY % 2 === 0 ? minTilesY + 1 : minTilesY;
          const midX = Math.floor(tilesX / 2);
          const midY = Math.floor(tilesY / 2);
          const tile = document.createElement("canvas");
          tile.width = iw * tilesX;
          tile.height = ih * tilesY;
          const tctx = tile.getContext("2d");
          for (let ty = 0; ty < tilesY; ty++) {
            for (let tx = 0; tx < tilesX; tx++) {
              tctx.save();
              const flipX = Math.abs(tx - midX) % 2 === 1;
              const flipY = Math.abs(ty - midY) % 2 === 1;
              tctx.translate(tx * iw + (flipX ? iw : 0), ty * ih + (flipY ? ih : 0));
              tctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
              tctx.drawImage(img, 0, 0, iw, ih);
              tctx.restore();
            }
          }
          const maxSx = Math.max(0, tile.width - cropSide);
          const maxSy = Math.max(0, tile.height - cropSide);
          const centerSx = maxSx / 2;
          const centerSy = maxSy / 2;
          return { tile, maxSx, maxSy, centerSx, centerSy, cropSide, cutMode };
        });

    const drawPatternInBox = (pIdx, x, y, rw, rh, r, c, salt) => {
      const info = cellTiles ? cellTiles[pIdx] : null;
      if (!info) return false;
      const boxAspect = rw / Math.max(1, rh);
      const cropW = Math.min(info.tile.width, boxAspect >= 1 ? info.cropSide * boxAspect : info.cropSide);
      const cropH = Math.min(info.tile.height, boxAspect >= 1 ? info.cropSide : info.cropSide / boxAspect);
      const maxX = Math.max(0, info.tile.width - cropW);
      const maxY = Math.max(0, info.tile.height - cropH);
      const sx = info.cutMode === "varied" ? cellHash(r, c, salt + pIdx * 13) * maxX : maxX / 2;
      const sy = info.cutMode === "varied" ? cellHash(r, c, salt + 7 + pIdx * 29) * maxY : maxY / 2;
      ctx.drawImage(info.tile, sx, sy, cropW, cropH, x, y, rw, rh);
      return true;
    };

    const drawPatternInRect = (pIdx, x, y, r, c, salt) => drawPatternInBox(pIdx, x, y, squarePx, squarePx, r, c, salt);

    if (isStaggered) {
      const cells = state.layoutCells;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const x = Math.round(cell.x0 * cellW);
        const y = Math.round(cell.y0 * cellH);
        const x2 = Math.round(cell.x1 * cellW);
        const y2 = Math.round(cell.y1 * cellH);
        const rw = Math.max(1, x2 - x);
        const rh = Math.max(1, y2 - y);
        const pA = state.gridAssignments[i] ?? 0;
        if (!drawPatternInBox(pA, x, y, rw, rh, cell.r, cell.c, 1)) {
          ctx.fillStyle = colorCss[pA];
          ctx.fillRect(x, y, rw, rh);
        }
      }
      if (showSeams && Math.min(cellW, cellH) >= 6) {
        ctx.save();
        ctx.strokeStyle = grayscale ? "rgba(0, 0, 0, 0.16)" : "rgba(25, 22, 18, 0.18)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < cells.length; i++) {
          const cell = cells[i];
          const x = Math.round(cell.x0 * cellW) + 0.5;
          const y = Math.round(cell.y0 * cellH) + 0.5;
          const x2 = Math.round(cell.x1 * cellW) + 0.5;
          const y2 = Math.round(cell.y1 * cellH) + 0.5;
          ctx.rect(x, y, Math.max(1, x2 - x), Math.max(1, y2 - y));
        }
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    for (let r = 0; r < rows; r++) {
      const y = r * squarePx;
      for (let c = 0; c < cols; c++) {
        const x = c * squarePx;
        const cellIdx = r * cols + c;
        const type = state.cellTypes[cellIdx];
        const pA = state.gridAssignments[cellIdx];
        if (type === 0) {
          if (!drawPatternInRect(pA, x, y, r, c, 1)) {
            ctx.fillStyle = colorCss[pA];
            ctx.fillRect(x, y, squarePx, squarePx);
          }
        } else if (type === 1) {
          // '/' diagonal: fill BR (pB) full rect first to prevent subpixel diagonal gap, then TL (pA) triangle
          const pB = state.gridAssignmentsB[cellIdx];
          if (!drawPatternInRect(pB, x, y, r, c, 2)) {
            ctx.fillStyle = colorCss[pB];
            ctx.fillRect(x, y, squarePx, squarePx);
          }
          if (cellTiles && cellTiles[pA]) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + squarePx, y);
            ctx.lineTo(x, y + squarePx);
            ctx.closePath();
            ctx.clip();
            drawPatternInRect(pA, x, y, r, c, 1);
            ctx.restore();
          } else {
            ctx.fillStyle = colorCss[pA];
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + squarePx, y);
            ctx.lineTo(x, y + squarePx);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          // '\' diagonal: fill TR (pB) full rect first, then BL (pA) triangle
          const pB = state.gridAssignmentsB[cellIdx];
          if (!drawPatternInRect(pB, x, y, r, c, 2)) {
            ctx.fillStyle = colorCss[pB];
            ctx.fillRect(x, y, squarePx, squarePx);
          }
          if (cellTiles && cellTiles[pA]) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + squarePx);
            ctx.lineTo(x + squarePx, y + squarePx);
            ctx.closePath();
            ctx.clip();
            drawPatternInRect(pA, x, y, r, c, 1);
            ctx.restore();
          } else {
            ctx.fillStyle = colorCss[pA];
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + squarePx);
            ctx.lineTo(x + squarePx, y + squarePx);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    if (showSeams && squarePx >= 6) {
      const canvasW = cols * squarePx;
      const canvasH = rows * squarePx;
      ctx.save();
      ctx.strokeStyle = grayscale ? "rgba(0, 0, 0, 0.14)" : "rgba(25, 22, 18, 0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 1; c < cols; c++) {
        const x = c * squarePx + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvasH);
      }
      for (let r = 1; r < rows; r++) {
        const y = r * squarePx + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(canvasW, y);
      }
      if (state.hstCount > 0) {
        for (let r = 0; r < rows; r++) {
          const y = r * squarePx;
          for (let c = 0; c < cols; c++) {
            const type = state.cellTypes[r * cols + c];
            if (type === 1) {
              const x = c * squarePx;
              ctx.moveTo(x, y + squarePx);
              ctx.lineTo(x + squarePx, y);
            } else if (type === 2) {
              const x = c * squarePx;
              ctx.moveTo(x, y);
              ctx.lineTo(x + squarePx, y + squarePx);
            }
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  function getCanvasUnitPixels(cols, rows, maxDim) {
    const cfg = getLayoutConfig();
    if (cfg.aspect >= 1) {
      const cellH = Math.max(5, Math.floor(maxDim / Math.max(cols * cfg.aspect, rows)));
      const cellW = Math.max(5, Math.round(cellH * cfg.aspect));
      return { cellW, cellH };
    }
    const cellW = Math.max(5, Math.floor(maxDim / Math.max(cols, rows / cfg.aspect)));
    const cellH = Math.max(5, Math.round(cellW / cfg.aspect));
    return { cellW, cellH };
  }

  function computeFramePixels(cols, rows, cellW, cellH) {
    const finished = Math.max(0.1, state.finishedSquareSize);
    const uDims = getUnitFinishedDims(finished, state.gridLayout);
    const pxPerUnit = cellW / Math.max(0.1, uDims.w);
    const borderPx = state.borderEnabled ? Math.max(3, Math.round(Math.max(0.25, state.borderWidth) * pxPerUnit)) : 0;
    const is225 = Math.abs(state.bindingStripIn - 2.25) < 0.05;
    // Double-fold binding visible finished front rim: 2 1/4" strip -> 3/8" (0.375"), 2 1/2" strip -> 1/2" (0.5")
    const bindingVisUnits = state.unit === "cm" ? (is225 ? 0.95 : 1.27) : is225 ? 0.375 : 0.5;
    const bindingPx = state.bindingEnabled ? Math.max(3, Math.round(bindingVisUnits * pxPerUnit)) : 0;
    const padPx = borderPx + bindingPx;
    const innerW = cols * cellW;
    const innerH = rows * cellH;
    return {
      borderPx,
      bindingPx,
      padPx,
      innerW,
      innerH,
      totalW: innerW + 2 * padPx,
      totalH: innerH + 2 * padPx,
    };
  }

  function fillFrameMaterialRect(ctx, mat, x, y, w, h, squarePx, grayscale = false) {
    if (w <= 0 || h <= 0) return;
    if (grayscale) {
      const g = Math.round(luminance(mat.r, mat.g, mat.b));
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(x, y, w, h);
      return;
    }
    ctx.fillStyle = mat.hex;
    ctx.fillRect(x, y, w, h);
    if (mat.patternImg && mat.patternImg.complete && mat.patternImg.naturalWidth > 0) {
      const tileSize = Math.max(12, Math.round(squarePx * (mat.patternScale || 1.0) * 1.4));
      const patCanvas = document.createElement("canvas");
      patCanvas.width = tileSize;
      patCanvas.height = tileSize;
      patCanvas.getContext("2d").drawImage(mat.patternImg, 0, 0, tileSize, tileSize);
      const pat = ctx.createPattern(patCanvas, "repeat");
      if (pat) {
        ctx.save();
        ctx.fillStyle = pat;
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      }
    }
  }

  function drawFramedQuiltToContext(ctx, cols, rows, cellW, cellH, { grayscale = false, showSeams = false } = {}) {
    const squarePx = Math.min(cellW, cellH);
    const fp = computeFramePixels(cols, rows, cellW, cellH);
    const { borderPx, bindingPx, padPx, innerW, innerH, totalW, totalH } = fp;

    // 1. Outer Double-Fold Binding with 45° Mitered Corners
    if (bindingPx > 0) {
      const bindMat = resolveFrameMaterial(state.bindingSource, state.bindingCustomHex);
      fillFrameMaterialRect(ctx, bindMat, 0, 0, totalW, bindingPx, squarePx, grayscale);
      fillFrameMaterialRect(ctx, bindMat, 0, totalH - bindingPx, totalW, bindingPx, squarePx, grayscale);
      fillFrameMaterialRect(ctx, bindMat, 0, bindingPx, bindingPx, totalH - 2 * bindingPx, squarePx, grayscale);
      fillFrameMaterialRect(ctx, bindMat, totalW - bindingPx, bindingPx, bindingPx, totalH - 2 * bindingPx, squarePx, grayscale);

      ctx.save();
      const bindLum = luminance(bindMat.r, bindMat.g, bindMat.b);
      ctx.strokeStyle = bindLum < 95 ? "rgba(255, 255, 255, 0.28)" : "rgba(28, 24, 20, 0.28)";
      ctx.lineWidth = 1;
      // 45° mitered binding corner seams
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(bindingPx, bindingPx);
      ctx.moveTo(totalW, 0); ctx.lineTo(totalW - bindingPx, bindingPx);
      ctx.moveTo(0, totalH); ctx.lineTo(bindingPx, totalH - bindingPx);
      ctx.moveTo(totalW, totalH); ctx.lineTo(totalW - bindingPx, totalH - bindingPx);
      ctx.stroke();
      // Inner binding attachment seam
      ctx.strokeRect(bindingPx + 0.5, bindingPx + 0.5, totalW - 2 * bindingPx - 1, totalH - 2 * bindingPx - 1);
      ctx.restore();
    }

    // 2. Quilt Border Frame (around patchwork center)
    if (borderPx > 0) {
      const bdrMat = resolveFrameMaterial(state.borderSource, state.borderCustomHex);
      const bx = bindingPx;
      const by = bindingPx;
      const bw = totalW - 2 * bindingPx;
      const bh = totalH - 2 * bindingPx;
      fillFrameMaterialRect(ctx, bdrMat, bx, by, bw, borderPx, squarePx, grayscale);
      fillFrameMaterialRect(ctx, bdrMat, bx, by + bh - borderPx, bw, borderPx, squarePx, grayscale);
      fillFrameMaterialRect(ctx, bdrMat, bx, by + borderPx, borderPx, innerH, squarePx, grayscale);
      fillFrameMaterialRect(ctx, bdrMat, bx + bw - borderPx, by + borderPx, borderPx, innerH, squarePx, grayscale);

      if (showSeams) {
        ctx.save();
        const bdrLum = luminance(bdrMat.r, bdrMat.g, bdrMat.b);
        ctx.strokeStyle = bdrLum < 95 ? "rgba(255, 255, 255, 0.22)" : "rgba(34, 31, 26, 0.18)";
        ctx.lineWidth = 1;
        // Classic straight-set border seams (side borders sewn first, top & bottom borders across) + inner patchwork seam
        ctx.beginPath();
        ctx.moveTo(bx, padPx + 0.5); ctx.lineTo(bx + bw, padPx + 0.5);
        ctx.moveTo(bx, padPx + innerH - 0.5); ctx.lineTo(bx + bw, padPx + innerH - 0.5);
        ctx.moveTo(padPx + 0.5, padPx); ctx.lineTo(padPx + 0.5, padPx + innerH);
        ctx.moveTo(padPx + innerW - 0.5, padPx); ctx.lineTo(padPx + innerW - 0.5, padPx + innerH);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Interior Patchwork Quilt Top
    ctx.save();
    if (padPx > 0) ctx.translate(padPx, padPx);
    drawQuiltCellsToContext(ctx, cols, rows, squarePx, {
      grayscale,
      showSeams,
      cellW,
      cellH,
    });
    ctx.restore();

    return fp;
  }

  function renderQuilt() {
    if (!state.image || state.palette.length === 0) return;

    const cols = state.cols;
    const rows = state.rows;

    // Pick a crisp display unit size so canvas stays sharp even for dense King-sized grids or deep zoom
    const zoomBoost = state.viewportZoom > 1.25 ? Math.min(2.25, state.viewportZoom) : 1;
    const baseMaxDim = Math.max(cols, rows) > 120 ? 1200 : 960;
    const maxDim = Math.min(2200, Math.round(baseMaxDim * zoomBoost));
    const { cellW, cellH } = getCanvasUnitPixels(cols, rows, maxDim);
    const squarePx = Math.min(cellW, cellH);
    state.layoutCellW = cellW;
    state.layoutCellH = cellH;
    const fp = computeFramePixels(cols, rows, cellW, cellH);
    state.framePadPx = fp.padPx;
    state.frameBorderPx = fp.borderPx;
    state.frameBindingPx = fp.bindingPx;
    const canvasW = fp.totalW;
    const canvasH = fp.totalH;

    if (quiltCanvas.width !== canvasW || quiltCanvas.height !== canvasH) {
      quiltCanvas.width = canvasW;
      quiltCanvas.height = canvasH;
    }
    sizePreviewCanvas(canvasW, canvasH);

    assignGridCells();
    updateUnitBreakdownLabels();
    const activeInput = document.activeElement;
    updateQuiltDimensions(
      activeInput === quiltWidthInput || activeInput === quiltHeightInput || activeInput === finishedSizeInput
        ? activeInput
        : null
    );
    updatePaintToolbarUI();

    if (state.showingOriginal) {
      hideHoverCellHud();
      const { sx, sy, sw, sh } = getCroppedSourceRect();
      quiltCtx.drawImage(state.image, sx, sy, sw, sh, 0, 0, canvasW, canvasH);
      drawRuleOfThirdsOverlay(quiltCtx, canvasW, canvasH);
      return;
    }

    drawFramedQuiltToContext(quiltCtx, cols, rows, cellW, cellH, {
      grayscale: false,
      showSeams: state.showSeamLines,
    });
    drawRulerGridOverlay(quiltCtx, cols, rows, cellW, cellH, fp);
    drawRuleOfThirdsOverlay(quiltCtx, canvasW, canvasH);
    drawPaintCursorOverlay(squarePx);
    drawGraduatedEdgeRulers(cols, rows, cellW, cellH, fp);
  }

  function drawRulerGridOverlay(ctx, cols, rows, cellW, cellH, fp) {
    if (!state.showRulerOverlay || !cols || !rows) return;
    const spec = computeQuiltingRulerSpec();
    if (spec.isNone) return;
    const stepCols = spec.stepCols;
    const stepRows = spec.stepRows;
    if (stepCols < 2 && stepRows < 2) return;

    const padPx = fp ? fp.padPx : state.framePadPx || 0;
    const innerW = cols * cellW;
    const innerH = rows * cellH;
    const scale = Math.max(1, Math.min(quiltCanvas.width, quiltCanvas.height) / 720);

    const traceLines = () => {
      ctx.beginPath();
      if (stepCols >= 2) {
        for (let c = stepCols; c < cols; c += stepCols) {
          const x = Math.round(padPx + c * cellW) + 0.5;
          ctx.moveTo(x, padPx);
          ctx.lineTo(x, padPx + innerH);
        }
      }
      if (stepRows >= 2) {
        for (let r = stepRows; r < rows; r += stepRows) {
          const y = Math.round(padPx + r * cellH) + 0.5;
          ctx.moveTo(padPx, y);
          ctx.lineTo(padPx + innerW, y);
        }
      }
      ctx.stroke();
    };

    ctx.save();
    ctx.lineCap = "butt";
    // Crisp Linen Chalk halo beneath Tailor's Marking Pin quilting-ruler line so it reads cleanly on dark & light fabrics
    ctx.strokeStyle = "rgba(247, 248, 245, 0.68)";
    ctx.lineWidth = 2.6 * scale;
    traceLines();

    ctx.strokeStyle = "rgba(200, 62, 43, 0.82)";
    ctx.lineWidth = 1.25 * scale;
    traceLines();
    ctx.restore();
  }

  function drawGraduatedEdgeRulers(cols, rows, cellW, cellH, fp) {
    if (!rulerTopCanvas || !rulerSideCanvas || !quiltCanvas) return;
    const baseW = state.viewportBaseW || parseFloat(quiltCanvas.style.width) || quiltCanvas.clientWidth || 0;
    const baseH = state.viewportBaseH || parseFloat(quiltCanvas.style.height) || quiltCanvas.clientHeight || 0;
    if (baseW < 20 || baseH < 20 || !fp || !fp.totalW || !fp.totalH) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const spec = computeQuiltingRulerSpec();
    const uDims = getUnitFinishedDims(Math.max(0.1, state.finishedSquareSize), state.gridLayout);
    const z = state.viewportZoom || 1;
    const panX = state.viewportPanX || 0;
    const panY = state.viewportPanY || 0;
    const scaleX = (baseW / fp.totalW) * z;
    const scaleY = (baseH / fp.totalH) * z;
    const padX = fp.padPx * scaleX;
    const padY = fp.padPx * scaleY;
    const pxCellW = cellW * scaleX;
    const pxCellH = cellH * scaleY;

    // 1. Top Horizontal Graduated Quilting Ruler
    const topH = 26;
    const topW = Math.round(baseW);
    if (rulerTopCanvas.width !== Math.round(topW * dpr) || rulerTopCanvas.height !== Math.round(topH * dpr)) {
      rulerTopCanvas.width = Math.round(topW * dpr);
      rulerTopCanvas.height = Math.round(topH * dpr);
    }
    const tCtx = rulerTopCanvas.getContext("2d");
    tCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tCtx.clearRect(0, 0, topW, topH);

    // Baseline & visible viewport end caps
    tCtx.strokeStyle = "rgba(82, 96, 112, 0.58)";
    tCtx.lineWidth = 1;
    tCtx.beginPath();
    tCtx.moveTo(0.5, topH - 0.5);
    tCtx.lineTo(topW - 0.5, topH - 0.5);
    tCtx.moveTo(0.5, topH - 10);
    tCtx.lineTo(0.5, topH);
    tCtx.moveTo(topW - 0.5, topH - 10);
    tCtx.lineTo(topW - 0.5, topH);
    tCtx.stroke();

    // Minor unit ticks along visible patchwork span
    if (pxCellW >= 4.5) {
      tCtx.strokeStyle = "rgba(82, 96, 112, 0.45)";
      tCtx.beginPath();
      for (let c = 0; c <= cols; c++) {
        if (spec.stepCols >= 2 && c > 0 && c < cols && c % spec.stepCols === 0) continue;
        const x = Math.round(panX + padX + c * pxCellW) + 0.5;
        if (x < -1 || x > topW + 1) continue;
        tCtx.moveTo(x, topH - 4);
        tCtx.lineTo(x, topH);
      }
      tCtx.stroke();
    }

    // Major Quilting Ruler working-unit ticks & checkpoint numbers
    const badgeW = previewRulerWidth ? previewRulerWidth.offsetWidth + 16 : 64;
    const centerMinX = topW / 2 - badgeW / 2;
    const centerMaxX = topW / 2 + badgeW / 2;
    if (spec.stepCols >= 2) {
      const majorStepPx = spec.stepCols * pxCellW;
      tCtx.strokeStyle = "rgba(200, 62, 43, 0.88)";
      tCtx.fillStyle = "rgba(16, 27, 41, 0.85)";
      tCtx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
      tCtx.textAlign = "center";
      tCtx.textBaseline = "bottom";
      let lastLabelX = -100;
      tCtx.beginPath();
      for (let c = spec.stepCols; c < cols; c += spec.stepCols) {
        const x = Math.round(panX + padX + c * pxCellW) + 0.5;
        if (x < -1 || x > topW + 1) continue;
        tCtx.moveTo(x, topH - 9);
        tCtx.lineTo(x, topH);
        const lbl = formatMeasure(c * uDims.w, state.unit);
        const halfLblW = tCtx.measureText(lbl).width / 2 + 4;
        if (
          majorStepPx >= 26 &&
          x - lastLabelX >= Math.max(32, halfLblW * 2) &&
          (x + halfLblW < centerMinX - 4 || x - halfLblW > centerMaxX + 4) &&
          x - halfLblW > 6 &&
          x + halfLblW < topW - 6
        ) {
          tCtx.fillText(lbl, x, topH - 11);
          lastLabelX = x;
        }
      }
      tCtx.stroke();
    }

    // 2. Right Vertical Graduated Quilting Ruler
    const sideW = 28;
    const sideH = Math.round(baseH);
    if (rulerSideCanvas.width !== Math.round(sideW * dpr) || rulerSideCanvas.height !== Math.round(sideH * dpr)) {
      rulerSideCanvas.width = Math.round(sideW * dpr);
      rulerSideCanvas.height = Math.round(sideH * dpr);
    }
    const sCtx = rulerSideCanvas.getContext("2d");
    sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sCtx.clearRect(0, 0, sideW, sideH);

    sCtx.strokeStyle = "rgba(82, 96, 112, 0.58)";
    sCtx.lineWidth = 1;
    sCtx.beginPath();
    sCtx.moveTo(0.5, 0.5);
    sCtx.lineTo(0.5, sideH - 0.5);
    sCtx.moveTo(0, 0.5);
    sCtx.lineTo(10, 0.5);
    sCtx.moveTo(0, sideH - 0.5);
    sCtx.lineTo(10, sideH - 0.5);
    sCtx.stroke();

    if (pxCellH >= 4.5) {
      sCtx.strokeStyle = "rgba(82, 96, 112, 0.45)";
      sCtx.beginPath();
      for (let r = 0; r <= rows; r++) {
        if (spec.stepRows >= 2 && r > 0 && r < rows && r % spec.stepRows === 0) continue;
        const y = Math.round(panY + padY + r * pxCellH) + 0.5;
        if (y < -1 || y > sideH + 1) continue;
        sCtx.moveTo(0, y);
        sCtx.lineTo(4, y);
      }
      sCtx.stroke();
    }

    const badgeH = previewRulerHeight ? previewRulerHeight.offsetHeight + 16 : 64;
    const centerMinY = sideH / 2 - badgeH / 2;
    const centerMaxY = sideH / 2 + badgeH / 2;
    if (spec.stepRows >= 2) {
      const majorStepPy = spec.stepRows * pxCellH;
      sCtx.strokeStyle = "rgba(200, 62, 43, 0.88)";
      sCtx.fillStyle = "rgba(16, 27, 41, 0.85)";
      sCtx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
      sCtx.textAlign = "center";
      sCtx.textBaseline = "bottom";
      let lastLabelY = -100;
      sCtx.beginPath();
      for (let r = spec.stepRows; r < rows; r += spec.stepRows) {
        const y = Math.round(panY + padY + r * pxCellH) + 0.5;
        if (y < -1 || y > sideH + 1) continue;
        sCtx.moveTo(0, y);
        sCtx.lineTo(9, y);
        const lbl = formatMeasure(r * uDims.h, state.unit);
        const halfLblW = sCtx.measureText(lbl).width / 2 + 4;
        if (
          majorStepPy >= 26 &&
          y - lastLabelY >= Math.max(32, halfLblW * 2) &&
          (y + halfLblW < centerMinY - 4 || y - halfLblW > centerMaxY + 4) &&
          y - halfLblW > 6 &&
          y + halfLblW < sideH - 6
        ) {
          sCtx.save();
          sCtx.translate(11, y);
          sCtx.rotate(Math.PI / 2);
          sCtx.fillText(lbl, 0, 0);
          sCtx.restore();
          lastLabelY = y;
        }
      }
      sCtx.stroke();
    }
  }

  function drawRuleOfThirdsOverlay(ctx, w, h) {
    if (!state.showThirdsOverlay || !w || !h) return;
    const x1 = w / 3;
    const x2 = (2 * w) / 3;
    const y1 = h / 3;
    const y2 = (2 * h) / 3;
    const scale = Math.max(1, Math.min(w, h) / 600);

    ctx.save();
    // Dual-stroke contrast: dark halo beneath crisp white guide lines so it reads on both light & dark fabrics
    const drawLines = () => {
      ctx.beginPath();
      ctx.moveTo(x1, 0);
      ctx.lineTo(x1, h);
      ctx.moveTo(x2, 0);
      ctx.lineTo(x2, h);
      ctx.moveTo(0, y1);
      ctx.lineTo(w, y1);
      ctx.moveTo(0, y2);
      ctx.lineTo(w, y2);
      ctx.stroke();
    };

    ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(24, 21, 18, 0.45)";
    ctx.lineWidth = 3 * scale;
    drawLines();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
    ctx.lineWidth = 1.25 * scale;
    drawLines();

    // Subtle focal power-point rings at the 4 intersections
    const pts = [
      [x1, y1],
      [x2, y1],
      [x1, y2],
      [x2, y2],
    ];
    const r = 4.5 * scale;
    pts.forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(24, 21, 18, 0.5)";
      ctx.lineWidth = 2.6 * scale;
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      ctx.lineWidth = 1.2 * scale;
      ctx.stroke();
    });
    ctx.restore();
  }

  function updateSwatchCounts() {
    const items = paletteGrid.querySelectorAll(".swatch-item");
    items.forEach((item, idx) => {
      const solidCnt = state.solidCounts[idx] ?? 0;
      const hstHalfCnt = state.hstHalfCounts[idx] ?? 0;
      const hstStarterCnt = state.hstStarterCounts[idx] ?? 0;
      const calc = calculateColorFabric(solidCnt, hstStarterCnt);
      const countEl = item.querySelector(".swatch-count");
      const fabricEl = item.querySelector(".swatch-fabric");
      if (countEl) {
        if (hstHalfCnt > 0 && solidCnt > 0) {
          countEl.textContent = `${solidCnt} sq · ${hstHalfCnt} △`;
        } else if (hstHalfCnt > 0) {
          countEl.textContent = `${hstHalfCnt} △ HST`;
        } else {
          countEl.textContent = `${solidCnt} sq`;
        }
      }
      if (fabricEl) {
        fabricEl.textContent = calc.formatted;
      }
      const isUsed = solidCnt > 0 || hstHalfCnt > 0;
      item.classList.toggle("is-unused", !isUsed);
      if (solidCnt > 0 || hstStarterCnt > 0) {
        const parts = [];
        if (solidCnt > 0) {
          parts.push(
            `${solidCnt} solid sq (${calc.strips} strip${calc.strips === 1 ? "" : "s"} @ ${formatMeasure(calc.cutSize, state.unit)})`
          );
        }
        if (hstStarterCnt > 0) {
          parts.push(
            `${hstHalfCnt} HST halves -> cut ${hstStarterCnt} starter sq (${calc.hstStrips} strip${calc.hstStrips === 1 ? "" : "s"} @ ${formatMeasure(calc.hstCutSize, state.unit)})`
          );
        }
        parts.push(`Est. ${calc.formatted}`);
        item.title = parts.join(" · ");
      } else {
        item.title = "0 pieces used";
      }
    });
  }

  // --- Fabric Print Swatch Helpers & Popover Editor ---
  let activeSwatchId = null;
  let pendingUploadSwatchId = null;

  function getActiveSwatchEntry(preferredId = activeSwatchId) {
    if (preferredId == null) return null;
    const idx = state.palette.findIndex((c) => c.id === preferredId);
    return idx >= 0 ? { color: state.palette[idx], idx } : null;
  }

  function cleanFabricFileName(fileName) {
    const base = String(fileName || "")
      .replace(/\.[^.]+$/, "")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!base) return "Custom Print";
    return base
      .split(" ")
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
      .join(" ")
      .slice(0, 32);
  }

  function attachPatternImage(color, dataUrl, onReady) {
    if (!dataUrl) {
      color.patternImg = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (color.patternDataUrl === dataUrl) {
        color.patternImg = img;
        if (onReady) onReady();
      }
    };
    img.src = dataUrl;
  }

  function rehydratePalettePatterns() {
    let pending = 0;
    state.palette.forEach((color) => {
      if (color.patternDataUrl && (!color.patternImg || color.patternImg.src !== color.patternDataUrl)) {
        pending++;
        attachPatternImage(color, color.patternDataUrl, () => {
          renderQuilt();
        });
      }
    });
    return pending;
  }

  function loadFabricPatternFromFile(file, color, code) {
    if (!file || !color) return;
    const reader = new FileReader();
    reader.onload = () => {
      const srcImg = new Image();
      srcImg.onload = () => {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(srcImg.naturalWidth, srcImg.naturalHeight));
        const rawW = Math.max(1, Math.round(srcImg.naturalWidth * scale));
        const rawH = Math.max(1, Math.round(srcImg.naturalHeight * scale));
        const rawC = document.createElement("canvas");
        rawC.width = rawW;
        rawC.height = rawH;
        const rawCtx = rawC.getContext("2d", { willReadFrequently: true });
        rawCtx.drawImage(srcImg, 0, 0, rawW, rawH);

        // Auto-trim transparent or uniform white studio margins from product swatch photos
        const rawData = rawCtx.getImageData(0, 0, rawW, rawH).data;
        const isBorderPixel = (idx) => {
          const a = rawData[idx + 3];
          if (a < 24) return true;
          return rawData[idx] >= 248 && rawData[idx + 1] >= 248 && rawData[idx + 2] >= 248;
        };
        const rowIsBorder = (y) => {
          let borderCnt = 0;
          for (let x = 0; x < rawW; x++) {
            if (isBorderPixel((y * rawW + x) * 4)) borderCnt++;
          }
          return borderCnt / rawW >= 0.96;
        };
        const colIsBorder = (x, y0, y1) => {
          let borderCnt = 0;
          const hSpan = Math.max(1, y1 - y0);
          for (let y = y0; y < y1; y++) {
            if (isBorderPixel((y * rawW + x) * 4)) borderCnt++;
          }
          return borderCnt / hSpan >= 0.96;
        };

        const maxTrimY = Math.floor(rawH * 0.22);
        const maxTrimX = Math.floor(rawW * 0.22);
        let top = 0;
        let bottom = rawH;
        let left = 0;
        let right = rawW;
        while (top < maxTrimY && rowIsBorder(top)) top++;
        while (bottom > rawH - maxTrimY && bottom - top > 16 && rowIsBorder(bottom - 1)) bottom--;
        while (left < maxTrimX && colIsBorder(left, top, bottom)) left++;
        while (right > rawW - maxTrimX && right - left > 16 && colIsBorder(right - 1, top, bottom)) right--;

        const w = Math.max(1, right - left);
        const h = Math.max(1, bottom - top);
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(rawC, left, top, w, h, 0, 0, w, h);

        // Compute average RGB of the uploaded fabric image for optional re-matching
        const data = ctx.getImageData(0, 0, w, h).data;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        const n = w * h;
        for (let i = 0; i < data.length; i += 4) {
          sr += data[i];
          sg += data[i + 1];
          sb += data[i + 2];
        }
        const avgRgb = [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)];
        const dataUrl = c.toDataURL("image/jpeg", 0.86);

        color.patternDataUrl = dataUrl;
        color.patternName = cleanFabricFileName(file.name);
        color.patternAvgRgb = avgRgb;
        color.patternScale = color.patternScale || 1.0;

        attachPatternImage(color, dataUrl, () => {
          renderPaletteSwatches();
          renderQuilt();
          syncSwatchPopover();
          recordHistory(`Uploaded print for Fabric ${code} (${color.patternName})`);
        });
      };
      srcImg.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function closeSwatchPopover() {
    if (!swatchPopover) return;
    swatchPopover.hidden = true;
    activeSwatchId = null;
    paletteGrid.querySelectorAll(".swatch-item.is-editing").forEach((el) => el.classList.remove("is-editing"));
  }

  function syncSwatchPopover() {
    if (!swatchPopover || swatchPopover.hidden) return;
    const entry = getActiveSwatchEntry();
    if (!entry) {
      closeSwatchPopover();
      return;
    }
    const { color, idx } = entry;
    const code = getFabricCode(idx);
    const hex = rgbToHex(color.r, color.g, color.b);
    const hasPrint = Boolean(color.patternDataUrl);

    swatchPopoverTitle.textContent = `Fabric ${code}`;
    swatchPopoverColor.value = hex;
    swatchPopoverHex.textContent = hex.toUpperCase();

    swatchRemovePrintBtn.hidden = !hasPrint;
    swatchPrintPreviewRow.hidden = !hasPrint;
    swatchPrintScaleRow.hidden = !hasPrint;
    swatchUploadPrintLabel.textContent = hasPrint ? "Replace Fabric Image" : "Upload Fabric Image";

    if (hasPrint) {
      swatchPrintThumb.src = color.patternDataUrl;
      if (document.activeElement !== swatchPrintName) {
        swatchPrintName.value = color.patternName || "Custom Print";
      }
      const scaleVal = clampNumber(color.patternScale, 0.4, 2.5, 1.0);
      swatchPrintScale.value = String(scaleVal);
      swatchPrintScaleValue.textContent = `${scaleVal.toFixed(1)}×`;
      const cutMode = color.patternCutMode === "varied" ? "varied" : "repeat";
      swatchCutModeBtns.forEach((btn) => {
        const active = btn.dataset.cutMode === cutMode;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-checked", active ? "true" : "false");
      });
      swatchMatchAvgBtn.hidden = !Array.isArray(color.patternAvgRgb);
    }

    paletteGrid.querySelectorAll(".swatch-item").forEach((el) => {
      el.classList.toggle("is-editing", Number(el.dataset.id) === color.id);
    });
    renderSwatchLibrary(color);
  }

  function applyPhilipJacobsFabricToSwatch(fabric, color, code) {
    if (!fabric || !color) return;
    const dataUrl = getPhilipJacobsDataUrl(fabric);
    if (!dataUrl) return;
    color.patternDataUrl = dataUrl;
    color.patternName = fabric.name;
    color.patternAvgRgb = [...fabric.rgb];
    color.patternScale = color.patternScale || 1.0;
    color.patternCutMode = color.patternCutMode || "repeat";
    color.libraryId = fabric.id;
    attachPatternImage(color, dataUrl, () => {
      renderPaletteSwatches();
      renderQuilt();
      syncSwatchPopover();
      recordHistory(`Applied ${fabric.name} to Fabric ${code}`);
    });
  }

  let activeSwatchLibraryTab = "kona"; // "kona" | "pj"

  function applyKonaSolidToSwatch(entryRow, color, code) {
    if (!entryRow || !color) return;
    color.r = entryRow[1];
    color.g = entryRow[2];
    color.b = entryRow[3];
    color.patternDataUrl = null;
    color.patternImg = null;
    color.patternName = null;
    color.patternAvgRgb = null;
    color.libraryId = null;
    renderPaletteSwatches();
    renderQuilt();
    syncSwatchPopover();
    recordHistory(`Set Fabric ${code} to ${entryRow[4]}`);
  }

  function renderSwatchLibrary(activeColor) {
    if (!swatchLibraryGrid || !activeColor) return;
    const q = (swatchLibrarySearch ? swatchLibrarySearch.value : "").trim().toLowerCase();
    swatchLibraryGrid.replaceChildren();

    if (activeSwatchLibraryTab === "kona") {
      if (swatchLibraryCaption) swatchLibraryCaption.textContent = "Closest Kona Solids";
      const sortedKona = NAMED_FABRIC_COLORS.filter(
        (row) =>
          !q ||
          row[0].toLowerCase().includes(q) ||
          row[4].toLowerCase().includes(q) ||
          row[5].toLowerCase().includes(q)
      ).sort((a, b) => {
        const da = colorDistanceSq(activeColor.r, activeColor.g, activeColor.b, a[1], a[2], a[3]);
        const db = colorDistanceSq(activeColor.r, activeColor.g, activeColor.b, b[1], b[2], b[3]);
        return da - db;
      });

      sortedKona.forEach((row) => {
        const shadeShort = row[4].replace(/^Kona\s+/i, "");
        const isExact =
          !activeColor.patternDataUrl &&
          activeColor.r === row[1] &&
          activeColor.g === row[2] &&
          activeColor.b === row[3];

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "swatch-library-item";
        if (isExact) btn.classList.add("is-selected");
        btn.title = `${row[4]} (${row[5]}) — click to apply`;
        btn.setAttribute("role", "option");

        const chip = document.createElement("span");
        chip.className = "swatch-library-chip";
        chip.style.backgroundColor = rgbToHex(row[1], row[2], row[3]);

        const lbl = document.createElement("span");
        lbl.className = "swatch-library-label";
        lbl.textContent = shadeShort;

        btn.addEventListener("click", () => {
          const entry = getActiveSwatchEntry();
          if (entry) applyKonaSolidToSwatch(row, entry.color, getFabricCode(entry.idx));
        });

        btn.appendChild(chip);
        btn.appendChild(lbl);
        swatchLibraryGrid.appendChild(btn);
      });
      return;
    }

    const catalogMap = {
      kaffe: { label: "Kaffe Fassett", list: KAFFE_FASSETT_FABRICS },
      brandon: { label: "Brandon Mably", list: BRANDON_MABLY_FABRICS },
      pj: { label: "Philip Jacobs", list: PHILIP_JACOBS_FABRICS },
    };
    const activeCat = catalogMap[activeSwatchLibraryTab] || catalogMap.pj;
    if (swatchLibraryCaption) swatchLibraryCaption.textContent = `Closest ${activeCat.label}`;
    const sorted = activeCat.list.filter((f) => !q || f.name.toLowerCase().includes(q)).sort((a, b) => {
      const da = colorDistanceSq(activeColor.r, activeColor.g, activeColor.b, a.rgb[0], a.rgb[1], a.rgb[2]);
      const db = colorDistanceSq(activeColor.r, activeColor.g, activeColor.b, b.rgb[0], b.rgb[1], b.rgb[2]);
      return da - db;
    });

    sorted.forEach((fabric) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "swatch-library-item";
      if (activeColor.patternName === fabric.name) btn.classList.add("is-selected");
      btn.title = `${activeCat.label}: ${fabric.name} — click to apply`;
      btn.setAttribute("role", "option");

      const img = document.createElement("img");
      img.className = "swatch-library-thumb";
      img.src = getPhilipJacobsDataUrl(fabric);
      img.alt = fabric.name;

      const lbl = document.createElement("span");
      lbl.className = "swatch-library-label";
      lbl.textContent = fabric.name;

      btn.addEventListener("click", () => {
        const entry = getActiveSwatchEntry();
        if (entry) {
          applyPhilipJacobsFabricToSwatch(fabric, entry.color, getFabricCode(entry.idx));
        }
      });

      btn.appendChild(img);
      btn.appendChild(lbl);
      swatchLibraryGrid.appendChild(btn);
    });
  }

  swatchLibraryTabs.forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      const next = tabBtn.dataset.libTab;
      activeSwatchLibraryTab = next === "kaffe" || next === "brandon" || next === "pj" ? next : "kona";
      swatchLibraryTabs.forEach((b) => {
        const active = b.dataset.libTab === activeSwatchLibraryTab;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      const entry = getActiveSwatchEntry();
      if (entry) renderSwatchLibrary(entry.color);
    });
  });

  if (swatchLibrarySearch) {
    swatchLibrarySearch.addEventListener("input", () => {
      const entry = getActiveSwatchEntry();
      if (entry) renderSwatchLibrary(entry.color);
    });
  }

  function openSwatchPopover(color, anchorEl) {
    if (!swatchPopover || !color) return;
    if (activeSwatchId === color.id && !swatchPopover.hidden) {
      closeSwatchPopover();
      return;
    }
    closeHistoryPopover();
    closeHarmonyPopover();
    activeSwatchId = color.id;
    swatchPopover.hidden = false;
    syncSwatchPopover();

    // Position popover cleanly beside the swatch inside viewport bounds
    const rect = anchorEl.getBoundingClientRect();
    const popRect = swatchPopover.getBoundingClientRect();
    const margin = 12;
    let left = rect.right + 10;
    if (left + popRect.width > window.innerWidth - margin) {
      left = Math.max(margin, rect.left - popRect.width - 10);
    }
    if (left + popRect.width > window.innerWidth - margin) {
      left = Math.max(margin, (window.innerWidth - popRect.width) / 2);
    }
    let top = rect.top - 8;
    if (top + popRect.height > window.innerHeight - margin) {
      top = Math.max(margin, window.innerHeight - popRect.height - margin);
    }
    swatchPopover.style.left = `${Math.round(left)}px`;
    swatchPopover.style.top = `${Math.round(top)}px`;
  }

  if (swatchPopoverClose) {
    swatchPopoverClose.addEventListener("click", closeSwatchPopover);
  }
  if (swatchPopoverColor) {
    swatchPopoverColor.addEventListener("input", (e) => {
      const entry = getActiveSwatchEntry();
      if (!entry) return;
      const { color, idx } = entry;
      const code = getFabricCode(idx);
      const [r, g, b] = hexToRgb(e.target.value);
      color.r = r;
      color.g = g;
      color.b = b;
      // Picking a solid color switches a printed swatch back to that solid color immediately on the canvas
      if (color.patternDataUrl) {
        color.patternDataUrl = null;
        color.patternImg = null;
        color.patternName = null;
        color.patternAvgRgb = null;
        color.libraryId = null;
      }
      swatchPopoverHex.textContent = e.target.value.toUpperCase();
      syncSwatchPopover();
      renderPaletteSwatches();
      renderQuilt();
      recordHistory(`Changed Fabric ${code} to ${getFabricDisplayName(color)}`, `swatch-${color.id}`);
    });
  }
  if (swatchUploadPrintBtn && fabricPatternInput) {
    swatchUploadPrintBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      pendingUploadSwatchId = activeSwatchId;
      fabricPatternInput.value = "";
      fabricPatternInput.click();
    });
    fabricPatternInput.addEventListener("click", (e) => {
      e.stopPropagation();
    });
    fabricPatternInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      const targetId = activeSwatchId != null ? activeSwatchId : pendingUploadSwatchId;
      const entry = getActiveSwatchEntry(targetId);
      if (file && entry) {
        loadFabricPatternFromFile(file, entry.color, getFabricCode(entry.idx));
      }
      pendingUploadSwatchId = null;
      fabricPatternInput.value = "";
    });
  }
  if (swatchPrintScale) {
    swatchPrintScale.addEventListener("input", (e) => {
      const entry = getActiveSwatchEntry();
      if (!entry) return;
      const val = clampNumber(e.target.value, 0.4, 2.5, 1.0);
      entry.color.patternScale = val;
      swatchPrintScaleValue.textContent = `${val.toFixed(1)}×`;
      renderQuilt();
      recordHistory(`Print scale ${val.toFixed(1)}× on Fabric ${getFabricCode(entry.idx)}`, `scale-${entry.color.id}`);
    });
  }
  swatchCutModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const entry = getActiveSwatchEntry();
      if (!entry) return;
      const nextMode = btn.dataset.cutMode === "varied" ? "varied" : "repeat";
      if ((entry.color.patternCutMode || "repeat") === nextMode) return;
      entry.color.patternCutMode = nextMode;
      syncSwatchPopover();
      renderQuilt();
      recordHistory(
        `Fabric ${getFabricCode(entry.idx)}: ${nextMode === "varied" ? "Varied cuts" : "Same per square"}`
      );
    });
  });
  if (swatchPrintName) {
    swatchPrintName.addEventListener("input", (e) => {
      const entry = getActiveSwatchEntry();
      if (!entry) return;
      entry.color.patternName = e.target.value.slice(0, 32);
      const itemEl = paletteGrid.querySelector(`.swatch-item[data-id="${entry.color.id}"] .swatch-hex`);
      if (itemEl) itemEl.textContent = getFabricDisplayName(entry.color);
      recordHistory(`Renamed Fabric ${getFabricCode(entry.idx)}`, `rename-swatch-${entry.color.id}`);
    });
  }
  if (swatchMatchAvgBtn) {
    swatchMatchAvgBtn.addEventListener("click", () => {
      const entry = getActiveSwatchEntry();
      if (!entry || !Array.isArray(entry.color.patternAvgRgb)) return;
      const [r, g, b] = entry.color.patternAvgRgb;
      entry.color.r = r;
      entry.color.g = g;
      entry.color.b = b;
      renderPaletteSwatches();
      renderQuilt();
      syncSwatchPopover();
      recordHistory(`Matched Fabric ${getFabricCode(entry.idx)} by print color`);
    });
  }
  if (swatchRemovePrintBtn) {
    swatchRemovePrintBtn.addEventListener("click", () => {
      const entry = getActiveSwatchEntry();
      if (!entry) return;
      const code = getFabricCode(entry.idx);
      entry.color.patternDataUrl = null;
      entry.color.patternImg = null;
      entry.color.patternName = null;
      entry.color.patternAvgRgb = null;
      entry.color.patternScale = 1.0;
      renderPaletteSwatches();
      renderQuilt();
      syncSwatchPopover();
      recordHistory(`Removed print from Fabric ${code}`);
    });
  }
  document.addEventListener("click", (e) => {
    if (!swatchPopover || swatchPopover.hidden) return;
    if (e.target === fabricPatternInput) return;
    if (swatchPopover.contains(e.target)) return;
    if (e.target.closest && e.target.closest(".swatch-item")) return;
    closeSwatchPopover();
  });

  function renderPaletteSwatches() {
    paletteGrid.replaceChildren();
    const canDelete = state.palette.length > 1;
    paletteSizeValue.textContent = `${state.palette.length} ${state.palette.length === 1 ? "color" : "colors"}`;

    state.palette.forEach((color, idx) => {
      const hex = rgbToHex(color.r, color.g, color.b);
      const displayName = getFabricDisplayName(color);
      const code = getFabricCode(idx);
      const hasPrint = Boolean(color.patternDataUrl);

      const item = document.createElement("div");
      item.className = "swatch-item";
      if (activeSwatchId === color.id && swatchPopover && !swatchPopover.hidden) {
        item.classList.add("is-editing");
      }
      item.dataset.id = String(color.id);

      const colorWrap = document.createElement("button");
      colorWrap.type = "button";
      colorWrap.className = hasPrint ? "swatch-color-wrap has-pattern" : "swatch-color-wrap";
      colorWrap.style.backgroundColor = hex;
      if (hasPrint) {
        colorWrap.style.backgroundImage = `url("${color.patternDataUrl}")`;
      }
      colorWrap.title = `Edit Fabric ${code}: ${displayName} (color or fabric print)`;
      colorWrap.setAttribute("aria-label", `Edit Fabric ${code}: ${displayName}`);

      const chipCode = document.createElement("span");
      chipCode.className = "swatch-chip-code";
      chipCode.textContent = code;
      chipCode.style.color = luminance(color.r, color.g, color.b) > 145 ? "#1c1914" : "#ffffff";

      const info = document.createElement("div");
      info.className = "swatch-info";

      const nameSpan = document.createElement("span");
      nameSpan.className = "swatch-hex";
      nameSpan.textContent = displayName;

      const statsRow = document.createElement("div");
      statsRow.className = "swatch-stats-row";

      const countSpan = document.createElement("span");
      countSpan.className = "swatch-count";
      countSpan.textContent = "0 sq";

      const fabricSpan = document.createElement("span");
      fabricSpan.className = "swatch-fabric";
      fabricSpan.textContent = "0 yd";

      statsRow.appendChild(countSpan);
      statsRow.appendChild(fabricSpan);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "swatch-remove";
      removeBtn.innerHTML = "&times;";
      removeBtn.title = canDelete ? `Remove Fabric ${code} (${displayName}) from palette` : "At least 1 color required";
      removeBtn.setAttribute("aria-label", `Remove Fabric ${code} (${displayName})`);
      removeBtn.disabled = !canDelete;

      item.addEventListener("click", (e) => {
        if (e.target.closest && e.target.closest(".swatch-remove")) return;
        openSwatchPopover(color, item);
      });

      removeBtn.addEventListener("click", () => {
        if (state.palette.length <= 1) return;
        if (activeSwatchId === color.id) closeSwatchPopover();
        const removedIdx = state.palette.findIndex((c) => c.id === color.id);
        state.palette = state.palette.filter((c) => c.id !== color.id);
        if (removedIdx >= 0 && state.manualCells.size > 0) {
          const remap = (i) => (i === removedIdx ? 0 : i > removedIdx ? i - 1 : i);
          state.manualCells.forEach((v) => {
            v.a = Math.min(state.palette.length - 1, remap(v.a));
            if (v.b >= 0) v.b = Math.min(state.palette.length - 1, remap(v.b));
          });
        }
        if (state.paintFabricIdx >= state.palette.length) {
          state.paintFabricIdx = Math.max(0, state.palette.length - 1);
        }
        if (state.palette.length >= Number(paletteSizeSlider.min)) {
          paletteSizeSlider.value = String(state.palette.length);
        }
        renderPaletteSwatches();
        renderQuilt();
        recordHistory(`Removed Fabric ${code} (${displayName})`);
      });

      colorWrap.appendChild(chipCode);
      info.appendChild(nameSpan);
      info.appendChild(statsRow);
      item.appendChild(colorWrap);
      item.appendChild(info);
      item.appendChild(removeBtn);
      paletteGrid.appendChild(item);
    });
    renderPaintFabricStrip();
    syncFrameMaterialUI();
  }

  // --- Image Ingestion ---

  function showError(msg) {
    errorBanner.textContent = msg;
    errorBanner.hidden = false;
  }

  function clearError() {
    errorBanner.hidden = true;
    errorBanner.textContent = "";
  }

  function isPatternFile(file) {
    return !!file && /\.(quilt|json)$/i.test(file.name);
  }

  function handleIncomingFile(file) {
    if (!file) return;
    if (isPatternFile(file)) {
      loadPatternFile(file);
    } else {
      loadImageFile(file);
    }
  }

  function loadImageFile(file) {
    clearError();

    if (!file || !file.type.startsWith("image/")) {
      showError("Please drop a valid image file (PNG, JPG, WebP, or GIF) or a saved .quilt pattern.");
      return;
    }

    if (state.objectUrl) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = null;
    }

    const url = URL.createObjectURL(file);
    loadImageFromSrc(url, file.name, {
      objectUrl: url,
      onError: () => {
        URL.revokeObjectURL(url);
        showError("Could not decode that image file. Please try another one.");
      },
    });
  }

  function getCroppedSourceRect() {
    const img = state.image;
    const sx = Math.round(state.crop.x * img.naturalWidth);
    const sy = Math.round(state.crop.y * img.naturalHeight);
    const sw = Math.max(1, Math.round(state.crop.w * img.naturalWidth));
    const sh = Math.max(1, Math.round(state.crop.h * img.naturalHeight));
    return { sx, sy, sw, sh };
  }

  function updateCropButtonBadge() {
    const isCropped =
      state.crop.x > 0.002 ||
      state.crop.y > 0.002 ||
      state.crop.w < 0.996 ||
      state.crop.h < 0.996;
    cropBtn.classList.toggle("is-cropped", isCropped);
    cropBtnLabel.textContent = isCropped ? "Cropped" : "Crop";
  }

  function rebuildSampleBuffer() {
    const img = state.image;
    if (!img) return;
    const { sx, sy, sw, sh } = getCroppedSourceRect();

    // Build cached downsampled buffer of the cropped region (max 400px on longest side)
    const maxSample = 400;
    const scale = Math.min(1, maxSample / Math.max(sw, sh));
    const sampleW = Math.max(1, Math.round(sw * scale));
    const sampleH = Math.max(1, Math.round(sh * scale));

    const offscreen = document.createElement("canvas");
    offscreen.width = sampleW;
    offscreen.height = sampleH;
    const offCtx = offscreen.getContext("2d", { willReadFrequently: true });
    offCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sampleW, sampleH);

    state.sampleWidth = sampleW;
    state.sampleHeight = sampleH;
    state.samplePixels = offCtx.getImageData(0, 0, sampleW, sampleH).data;
    updateCropButtonBadge();
  }

  // Loads an image from a URL/data URL. If `restore` is provided, applies saved
  // settings and palette instead of extracting a fresh palette.
  function loadImageFromSrc(src, name, { objectUrl = null, restore = null, onError } = {}) {
    const img = new Image();

    img.onload = () => {
      state.image = img;
      state.objectUrl = objectUrl;
      state.fileName = name;
      const initialTitle =
        restore && typeof restore.patternTitle === "string" && restore.patternTitle.trim()
          ? restore.patternTitle.trim()
          : derivePatternTitle(name);
      syncProjectTitle(initialTitle);
      state.crop = { x: 0, y: 0, w: 1, h: 1 };
      state.paintMask.fill(0);
      state.manualCells.clear();
      state.activeMathPattern = "";
      state.activeMap = null;
      state.sourcePalette = null;
      syncMathPropsButton();
      state.gridLayout =
        restore && restore.settings && GRID_LAYOUTS[restore.settings.gridLayout] ? restore.settings.gridLayout : "grid";
      state.isBlankQuilt = Boolean(restore && restore.settings && restore.settings.isBlankQuilt);
      setPaintMode(false);
      syncGridLayoutUI();
      state.targetQuiltSize = null;
      if (quiltPresetSelect) quiltPresetSelect.value = "custom";

      if (restore && restore.settings && restore.settings.crop) {
        const rc = restore.settings.crop;
        const cx = clampNumber(rc.x, 0, 0.95, 0);
        const cy = clampNumber(rc.y, 0, 0.95, 0);
        const cw = clampNumber(rc.w, 0.05, 1 - cx, 1 - cx);
        const ch = clampNumber(rc.h, 0.05, 1 - cy, 1 - cy);
        state.crop = { x: cx, y: cy, w: cw, h: ch };
      }

      closeCropStage();
      rebuildSampleBuffer();

      if (restore) {
        applyRestoredSettings(restore);
      } else {
        const targetColors = Number(paletteSizeSlider.value);
        state.sourcePalette = null;
        state.palette = extractPalette(state.samplePixels, targetColors);
      }

      dropStage.hidden = true;
      workspace.hidden = false;
      topbarActions.hidden = false;
      syncBlankQuiltUI();

      computeSquareAverages();
      renderPaletteSwatches();
      resetViewportZoom();
      hideHoverCellHud();
      renderQuilt();

      if (restore) {
        initHistoryFromSaved(restore);
      } else {
        resetHistory("Loaded image");
      }
    };

    img.onerror = () => {
      if (onError) onError();
    };

    img.src = src;
  }

  function syncBlankQuiltUI() {
    const blank = Boolean(state.isBlankQuilt);
    if (importImageBtn) importImageBtn.hidden = !blank;
    if (cropBtn) cropBtn.hidden = blank;
    if (compareBtn) compareBtn.hidden = blank;
    if (resetPaletteBtn) resetPaletteBtn.hidden = blank;
    document.querySelectorAll('[data-photo-only="true"]').forEach((el) => {
      el.hidden = blank;
    });
  }

  function returnToStartScreen() {
    closeHistoryPopover();
    closeSwatchPopover();
    closeMathPropsPopover();
    closeHarmonyPopover();
    closeExportMorePopover();
    closeCropStage();
    resetViewportZoom();
    hideHoverCellHud();
    setPaintMode(false);
    setPanMode(false);
    clearActiveDraft();
    workspace.hidden = true;
    topbarActions.hidden = true;
    dropStage.hidden = false;
    document.title = "Miriam's Quiltcaster";
  }

  function importImageIntoCurrentDesign(file) {
    clearError();
    if (!file || !file.type.startsWith("image/")) {
      showError("Please select a valid image file (PNG, JPG, WebP, or GIF).");
      return;
    }
    if (state.objectUrl) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = null;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      state.image = img;
      state.objectUrl = url;
      state.fileName = file.name;
      state.isBlankQuilt = false;
      state.activeMathPattern = "";
      state.activeMap = null;
      state.sourcePalette = null;
      syncMathPropsButton();
      state.crop = { x: 0, y: 0, w: 1, h: 1 };
      state.paintMask.fill(0);
      if (getCurrentProjectTitle() === "Custom Quilt") {
        syncProjectTitle(derivePatternTitle(file.name));
      }
      closeCropStage();
      rebuildSampleBuffer();
      syncBlankQuiltUI();
      syncGridLayoutUI();
      computeSquareAverages();
      renderPaletteSwatches();
      resetViewportZoom();
      hideHoverCellHud();
      renderQuilt();
      recordHistory(`Imported image (${derivePatternTitle(file.name)})`);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showError("Could not decode that image file. Please try another one.");
    };
    img.src = url;
  }

  function startBlankQuilt() {
    clearError();
    if (state.objectUrl) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = null;
    }
    const c = document.createElement("canvas");
    c.width = 400;
    c.height = 400;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#f4efe6";
    ctx.fillRect(0, 0, 400, 400);
    const blankUrl = c.toDataURL("image/png");

    const img = new Image();
    img.onload = () => {
      state.image = img;
      state.fileName = "custom-quilt.png";
      state.isBlankQuilt = true;
      state.crop = { x: 0, y: 0, w: 1, h: 1 };
      state.paintMask.fill(0);
      state.manualCells.clear();
      state.activeMathPattern = "";
      state.activeMap = null;
      state.sourcePalette = null;
      syncMathPropsButton();
      state.targetQuiltSize = null;
      if (quiltPresetSelect) quiltPresetSelect.value = "custom";
      syncProjectTitle("Custom Quilt");

      state.cols = syncSliderBoundsForCols(16);
      state.gridLayout = "grid";
      state.hstEnabled = false;
      if (hstToggle) hstToggle.checked = false;
      if (hstControls) hstControls.hidden = true;
      syncGridLayoutUI();

      // Curated all-solid starter palette (users can add designer prints from any swatch or Harmony)
      const starterPalette = [
        { id: state.nextColorId++, r: 244, g: 239, b: 230 }, // A: Warm Linen background
        { id: state.nextColorId++, r: 184, g: 77, b: 44 }, // B: Terracotta
        { id: state.nextColorId++, r: 58, g: 107, b: 124 }, // C: Denim Teal
        { id: state.nextColorId++, r: 214, g: 162, b: 64 }, // D: Ochre Gold
        { id: state.nextColorId++, r: 82, g: 112, b: 84 }, // E: Sage Forest
        { id: state.nextColorId++, r: 46, g: 52, b: 78 }, // F: Midnight Navy
        { id: state.nextColorId++, r: 122, g: 62, b: 92 }, // G: Mulberry Plum
        { id: state.nextColorId++, r: 216, g: 148, b: 136 }, // H: Dusty Rose
      ];
      state.palette = starterPalette;
      paletteSizeSlider.value = String(starterPalette.length);
      state.paintFabricIdx = 1; // Select Terracotta (B) so first click paints visibly over Linen (A)
      rehydratePalettePatterns();

      closeCropStage();
      rebuildSampleBuffer();

      dropStage.hidden = true;
      workspace.hidden = false;
      topbarActions.hidden = false;
      syncBlankQuiltUI();

      computeSquareAverages();
      renderPaletteSwatches();
      resetViewportZoom();
      hideHoverCellHud();
      setPaintSize(1);
      setPaintMode(true, "color");
      resetHistory("Started blank quilt");
    };
    img.src = blankUrl;
  }

  // --- Save / Load Patterns ---

  const PATTERN_FORMAT = "miriams-quiltcaster-pattern";
  const PATTERN_VERSION = 1;

  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  const MIN_COLS = 4;
  const DEFAULT_MAX_COLS = 80;
  const HARD_MAX_COLS = 240;

  // Dynamically expand (or restore) the Quilt Squares slider max so large quilts
  // with small finished squares (e.g. King 108" with 1" squares -> 108 cols) are never clipped.
  function syncSliderBoundsForCols(neededCols) {
    const clamped = Math.max(MIN_COLS, Math.min(HARD_MAX_COLS, Math.round(neededCols)));
    const nextMax = Math.max(DEFAULT_MAX_COLS, Math.min(HARD_MAX_COLS, Math.ceil(clamped / 10) * 10));
    squaresSlider.max = String(nextMax);
    squaresSlider.value = String(clamped);
    return clamped;
  }

  function encodePaintMaskRle() {
    const mask = state.paintMask;
    let hasAny = false;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] !== 0) {
        hasAny = true;
        break;
      }
    }
    if (!hasAny) return null;
    const runs = [];
    let cur = mask[0];
    let len = 1;
    for (let i = 1; i < mask.length; i++) {
      if (mask[i] === cur) {
        len++;
      } else {
        runs.push(cur, len);
        cur = mask[i];
        len = 1;
      }
    }
    runs.push(cur, len);
    return runs;
  }

  function decodePaintMaskRle(runs) {
    state.paintMask.fill(0);
    if (!Array.isArray(runs) || runs.length < 2) return;
    let offset = 0;
    for (let i = 0; i + 1 < runs.length && offset < state.paintMask.length; i += 2) {
      const val = Math.max(0, Math.min(4, Number(runs[i]) || 0));
      const len = Math.max(0, Math.floor(Number(runs[i + 1]) || 0));
      const end = Math.min(state.paintMask.length, offset + len);
      state.paintMask.fill(val, offset, end);
      offset = end;
    }
  }

  function serializeManualCells() {
    if (!state.manualCells || state.manualCells.size === 0) return null;
    const out = [];
    state.manualCells.forEach((v, key) => {
      const comma = key.indexOf(",");
      const c = Number(key.slice(0, comma));
      const r = Number(key.slice(comma + 1));
      out.push([c, r, v.t || 0, v.a || 0, v.b != null ? v.b : -1]);
    });
    return out;
  }

  function deserializeManualCells(arr) {
    state.manualCells.clear();
    if (!Array.isArray(arr)) return;
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (!Array.isArray(item) || item.length < 4) continue;
      const c = Math.floor(Number(item[0]));
      const r = Math.floor(Number(item[1]));
      const t = Math.max(0, Math.min(2, Math.floor(Number(item[2]) || 0)));
      const a = Math.max(0, Math.floor(Number(item[3]) || 0));
      const b = item.length >= 5 ? Math.floor(Number(item[4])) : -1;
      if (c >= 0 && r >= 0) {
        state.manualCells.set(`${c},${r}`, { t, a, b });
      }
    }
  }

  function setHstPlacementMode(mode) {
    const valid = mode === "ratio" ? "ratio" : "edges";
    state.hstMode = valid;
    hstModeBtns.forEach((btn) => {
      const active = btn.dataset.hstMode === valid;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
    if (hstEdgePanel) hstEdgePanel.hidden = valid !== "edges";
    if (hstRatioPanel) hstRatioPanel.hidden = valid !== "ratio";
  }

  function setSeamLinesVisible(visible) {
    state.showSeamLines = Boolean(visible);
    if (seamLinesBtn) {
      seamLinesBtn.classList.toggle("is-toggled", state.showSeamLines);
      seamLinesBtn.setAttribute("aria-pressed", state.showSeamLines ? "true" : "false");
    }
  }

  function setThirdsOverlayVisible(visible) {
    state.showThirdsOverlay = Boolean(visible);
    if (thirdsOverlayBtn) {
      thirdsOverlayBtn.classList.toggle("is-toggled", state.showThirdsOverlay);
      thirdsOverlayBtn.setAttribute("aria-pressed", state.showThirdsOverlay ? "true" : "false");
    }
  }

  if (thirdsOverlayBtn) {
    thirdsOverlayBtn.addEventListener("click", () => {
      setThirdsOverlayVisible(!state.showThirdsOverlay);
      renderQuilt();
    });
  }

  function applyRestoredSettings(saved) {
    const s = saved.settings || {};

    // Grid columns
    state.cols = syncSliderBoundsForCols(clampNumber(s.cols, MIN_COLS, HARD_MAX_COLS, state.cols));

    // Seam lines, Quilting Ruler & Half-Square Triangles
    setSeamLinesVisible(s.showSeamLines !== false);
    setRulerOverlayVisible(s.showRulerOverlay !== false);
    state.hstEnabled = Boolean(s.hstEnabled);
    setHstPlacementMode(s.hstMode === "ratio" ? "ratio" : "edges");
    state.hstEdgeSensitivity = Math.round(clampNumber(s.hstEdgeSensitivity, 5, 100, 55));
    state.hstRatio = Math.round(clampNumber(s.hstRatio, 0, 100, 35));
    if (hstToggle) hstToggle.checked = state.hstEnabled;
    if (hstControls) hstControls.hidden = !state.hstEnabled;
    if (hstEdgeSlider) hstEdgeSlider.value = String(state.hstEdgeSensitivity);
    if (hstRatioSlider) hstRatioSlider.value = String(state.hstRatio);
    decodePaintMaskRle(s.paintMaskRle);
    state.gridLayout = GRID_LAYOUTS[s.gridLayout] ? s.gridLayout : "grid";
    state.isBlankQuilt = Boolean(s.isBlankQuilt);
    deserializeManualCells(s.manualCells);
    if (saved.activeMathPattern && MATH_PATTERN_SPECS[saved.activeMathPattern]) {
      state.activeMathPattern = saved.activeMathPattern;
      state.mathParams = saved.mathParams ? { ...saved.mathParams } : getDefaultMathParams(saved.activeMathPattern);
      state.mathTransform = saved.mathTransform
        ? { ...saved.mathTransform }
        : { offsetX: 0, offsetY: 0, scale: 1.0, rotate: 0 };
      state.mathReversePalette = Boolean(saved.mathReversePalette);
      syncMathPropsButton();
    }
    syncGridLayoutUI();

    if (s.pageSize === "a4" || s.pageSize === "letter") {
      setPageSize(s.pageSize);
    }
    if (s.assemblyMode === "blocks" || s.assemblyMode === "rows") {
      setAssemblyMode(s.assemblyMode);
    }

    // Units & global region mode (US: in + Letter, Metric: cm + A4)
    // Backwards compatible with older .quilt files that only stored unit or pageSize
    const resolvedRegion =
      s.regionMode === "metric" || s.regionMode === "us"
        ? s.regionMode
        : s.unit === "cm" || (s.unit !== "in" && s.pageSize === "a4")
          ? "metric"
          : "us";
    const unit = resolvedRegion === "metric" ? "cm" : "in";
    state.unit = unit;
    state.finishedSquareSize = clampNumber(s.finishedSquareSize, 0.1, 100, unit === "in" ? 2.5 : 6.5);
    state.seamAllowance = clampNumber(s.seamAllowance, 0, 10, unit === "in" ? 0.25 : 0.6);
    state.rulerPreset =
      s.rulerPreset === "none" || s.rulerPreset === "custom" || QUILTING_RULER_PRESETS[s.rulerPreset]
        ? s.rulerPreset
        : "9.5";
    state.rulerSize = clampNumber(
      s.rulerSize,
      1,
      150,
      QUILTING_RULER_PRESETS[state.rulerPreset] ? QUILTING_RULER_PRESETS[state.rulerPreset][unit] : unit === "in" ? 9.5 : 24
    );
    state.borderEnabled = Boolean(s.borderEnabled);
    state.borderWidth = clampNumber(s.borderWidth, 0.25, 60, unit === "in" ? 3.0 : 7.5);
    state.borderSource = typeof s.borderSource === "string" ? s.borderSource : "palette:0";
    state.borderCustomHex = typeof s.borderCustomHex === "string" && /^#[0-9a-f]{6}$/i.test(s.borderCustomHex) ? s.borderCustomHex : "#f4efe6";
    state.borderUserPicked = Boolean(s.borderEnabled || s.borderSource);
    state.bindingEnabled = Boolean(s.bindingEnabled);
    state.bindingStripIn = Math.abs(Number(s.bindingStripIn) - 2.25) < 0.05 ? 2.25 : 2.5;
    state.bindingSource = typeof s.bindingSource === "string" ? s.bindingSource : "palette:0";
    state.bindingCustomHex = typeof s.bindingCustomHex === "string" && /^#[0-9a-f]{6}$/i.test(s.bindingCustomHex) ? s.bindingCustomHex : "#221f1a";
    state.bindingUserPicked = Boolean(s.bindingEnabled || s.bindingSource);
    finishedSizeInput.value = formatNumericInput(state.finishedSquareSize);
    seamAllowanceInput.value = formatNumericInput(state.seamAllowance);
    finishedSizeInput.step = unit === "cm" ? "0.5" : "0.25";
    seamAllowanceInput.step = unit === "cm" ? "0.1" : "0.125";
    if (borderWidthInput) {
      borderWidthInput.value = formatNumericInput(state.borderWidth);
      borderWidthInput.step = unit === "cm" ? "0.5" : "0.25";
    }
    syncRegionUI(unit);

    // Palette (exact colors + optional uploaded fabric prints)
    const savedPalette = Array.isArray(saved.palette) ? saved.palette : [];
    const savedPatterns = Array.isArray(saved.palettePatterns) ? saved.palettePatterns : [];
    const restored = savedPalette
      .filter((hex) => typeof hex === "string" && /^#?[0-9a-f]{6}$/i.test(hex))
      .slice(0, 24)
      .map((hex, idx) => {
        const [r, g, b] = hexToRgb(hex.startsWith("#") ? hex : `#${hex}`);
        const entry = { id: state.nextColorId++, r, g, b };
        const pat = savedPatterns[idx];
        if (pat && typeof pat === "object" && typeof pat.dataUrl === "string" && pat.dataUrl.startsWith("data:image/")) {
          entry.patternDataUrl = pat.dataUrl;
          entry.patternName = typeof pat.name === "string" ? pat.name.slice(0, 32) : "Custom Print";
          entry.patternAvgRgb =
            Array.isArray(pat.avgRgb) && pat.avgRgb.length === 3 ? pat.avgRgb.map((n) => Math.round(clampNumber(n, 0, 255, 128))) : null;
          entry.patternScale = clampNumber(pat.scale, 0.4, 2.5, 1.0);
          entry.patternCutMode = pat.cutMode === "varied" ? "varied" : "repeat";
        }
        return entry;
      });

    if (restored.length > 0) {
      state.palette = restored;
      rehydratePalettePatterns();
    } else {
      state.palette = extractPalette(state.samplePixels, Number(paletteSizeSlider.value));
    }

    const savedSourcePalette = Array.isArray(saved.sourcePalette)
      ? saved.sourcePalette
          .filter((hex) => typeof hex === "string" && /^#?[0-9a-f]{6}$/i.test(hex))
          .slice(0, 24)
          .map((hex) => {
            const [r, g, b] = hexToRgb(hex.startsWith("#") ? hex : `#${hex}`);
            return { r, g, b };
          })
      : null;
    state.sourcePalette =
      savedSourcePalette && savedSourcePalette.length === state.palette.length ? savedSourcePalette : null;

    paletteSizeSlider.value = String(
      clampNumber(state.palette.length, Number(paletteSizeSlider.min), Number(paletteSizeSlider.max), 8)
    );
  }

  function getImageDataUrlForSave() {
    // Store a reasonably sized copy of the source image so pattern files stay small
    const img = state.image;
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    // White backing so transparent areas don't turn black in JPEG
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/jpeg", 0.92);
  }

  // --- Persistent Undo / Redo History Stack ---

  const MAX_HISTORY = 60;
  let lastHistoryCoalesce = { key: null, time: 0 };

  function serializePalettePatterns() {
    if (!state.palette.some((c) => c.patternDataUrl)) return null;
    return state.palette.map((c) =>
      c.patternDataUrl
        ? {
            dataUrl: c.patternDataUrl,
            name: c.patternName || null,
            avgRgb: Array.isArray(c.patternAvgRgb) ? [...c.patternAvgRgb] : null,
            scale: clampNumber(c.patternScale, 0.4, 2.5, 1.0),
            cutMode: c.patternCutMode === "varied" ? "varied" : "repeat",
          }
        : null
    );
  }

  function sanitizePalettePatterns(rawPatterns) {
    if (!Array.isArray(rawPatterns)) return null;
    const out = rawPatterns.slice(0, 24).map((pat) => {
      if (!pat || typeof pat !== "object" || typeof pat.dataUrl !== "string" || !pat.dataUrl.startsWith("data:image/")) {
        return null;
      }
      return {
        dataUrl: pat.dataUrl,
        name: typeof pat.name === "string" ? pat.name.slice(0, 32) : "Custom Print",
        avgRgb:
          Array.isArray(pat.avgRgb) && pat.avgRgb.length === 3
            ? pat.avgRgb.map((n) => Math.round(clampNumber(n, 0, 255, 128)))
            : null,
        scale: clampNumber(pat.scale, 0.4, 2.5, 1.0),
        cutMode: pat.cutMode === "varied" ? "varied" : "repeat",
      };
    });
    return out.some(Boolean) ? out : null;
  }

  function captureSnapshot() {
    const palettePatterns = serializePalettePatterns();
    const manualCells = serializeManualCells();
    return {
      title: getCurrentProjectTitle(),
      cols: state.cols,
      gridLayout: state.gridLayout,
      showSeamLines: state.showSeamLines,
      showRulerOverlay: state.showRulerOverlay,
      rulerPreset: state.rulerPreset,
      rulerSize: state.rulerSize,
      hstEnabled: state.hstEnabled,
      hstMode: state.hstMode,
      hstEdgeSensitivity: state.hstEdgeSensitivity,
      hstRatio: state.hstRatio,
      paintMaskRle: encodePaintMaskRle(),
      isBlankQuilt: state.isBlankQuilt,
      ...(manualCells ? { manualCells } : {}),
      unit: state.unit,
      regionMode: state.unit === "cm" ? "metric" : "us",
      finishedSquareSize: state.finishedSquareSize,
      seamAllowance: state.seamAllowance,
      borderEnabled: state.borderEnabled,
      borderWidth: state.borderWidth,
      borderSource: state.borderSource,
      borderCustomHex: state.borderCustomHex,
      bindingEnabled: state.bindingEnabled,
      bindingStripIn: state.bindingStripIn,
      bindingSource: state.bindingSource,
      bindingCustomHex: state.bindingCustomHex,
      preset: quiltPresetSelect ? quiltPresetSelect.value : "custom",
      targetQuiltSize: state.targetQuiltSize ? { ...state.targetQuiltSize } : null,
      crop: { ...state.crop },
      palette: state.palette.map((c) => rgbToHex(c.r, c.g, c.b)),
      ...(state.sourcePalette && state.sourcePalette.length === state.palette.length
        ? { sourcePalette: state.sourcePalette.map((c) => rgbToHex(c.r, c.g, c.b)) }
        : {}),
      ...(palettePatterns ? { palettePatterns } : {}),
      assemblyMode: assemblyModeSelect ? assemblyModeSelect.value : "rows",
      pageSize: pageSizeSelect ? pageSizeSelect.value : "letter",
    };
  }

  function sanitizeSnapshot(raw) {
    if (!raw || typeof raw !== "object") return null;
    const resolvedRegion =
      raw.regionMode === "metric" || raw.regionMode === "us"
        ? raw.regionMode
        : raw.unit === "cm" || (raw.unit !== "in" && raw.pageSize === "a4")
          ? "metric"
          : "us";
    const unit = resolvedRegion === "metric" ? "cm" : "in";
    const rc = raw.crop && typeof raw.crop === "object" ? raw.crop : {};
    const cx = clampNumber(rc.x, 0, 0.95, 0);
    const cy = clampNumber(rc.y, 0, 0.95, 0);
    const cw = clampNumber(rc.w, 0.05, 1 - cx, 1 - cx);
    const ch = clampNumber(rc.h, 0.05, 1 - cy, 1 - cy);
    const palette = Array.isArray(raw.palette)
      ? raw.palette.filter((hex) => typeof hex === "string" && /^#?[0-9a-f]{6}$/i.test(hex)).slice(0, 24)
      : [];
    let targetQuiltSize = null;
    if (
      raw.targetQuiltSize &&
      typeof raw.targetQuiltSize === "object" &&
      Number.isFinite(Number(raw.targetQuiltSize.w)) &&
      Number.isFinite(Number(raw.targetQuiltSize.h))
    ) {
      targetQuiltSize = {
        w: Number(raw.targetQuiltSize.w),
        h: Number(raw.targetQuiltSize.h),
        label: typeof raw.targetQuiltSize.label === "string" ? raw.targetQuiltSize.label : null,
      };
    }
    return {
      title: typeof raw.title === "string" ? raw.title.slice(0, 60) : getCurrentProjectTitle(),
      cols: Math.round(clampNumber(raw.cols, MIN_COLS, HARD_MAX_COLS, state.cols)),
      gridLayout: GRID_LAYOUTS[raw.gridLayout] ? raw.gridLayout : "grid",
      showSeamLines: raw.showSeamLines !== false,
      showRulerOverlay: raw.showRulerOverlay !== false,
      rulerPreset:
        raw.rulerPreset === "none" || raw.rulerPreset === "custom" || QUILTING_RULER_PRESETS[raw.rulerPreset]
          ? raw.rulerPreset
          : "9.5",
      rulerSize: clampNumber(raw.rulerSize, 1, 150, unit === "in" ? 9.5 : 24),
      hstEnabled: Boolean(raw.hstEnabled),
      hstMode: raw.hstMode === "ratio" ? "ratio" : "edges",
      hstEdgeSensitivity: Math.round(clampNumber(raw.hstEdgeSensitivity, 5, 100, 55)),
      hstRatio: Math.round(clampNumber(raw.hstRatio, 0, 100, 35)),
      paintMaskRle: Array.isArray(raw.paintMaskRle) ? raw.paintMaskRle : null,
      isBlankQuilt: Boolean(raw.isBlankQuilt),
      manualCells: Array.isArray(raw.manualCells) ? raw.manualCells : null,
      unit,
      finishedSquareSize: clampNumber(raw.finishedSquareSize, 0.1, 100, unit === "in" ? 2.5 : 6.5),
      seamAllowance: clampNumber(raw.seamAllowance, 0, 10, unit === "in" ? 0.25 : 0.6),
      borderEnabled: Boolean(raw.borderEnabled),
      borderWidth: clampNumber(raw.borderWidth, 0.25, 60, unit === "in" ? 3.0 : 7.5),
      borderSource: typeof raw.borderSource === "string" ? raw.borderSource : "palette:0",
      borderCustomHex: typeof raw.borderCustomHex === "string" && /^#[0-9a-f]{6}$/i.test(raw.borderCustomHex) ? raw.borderCustomHex : "#f4efe6",
      bindingEnabled: Boolean(raw.bindingEnabled),
      bindingStripIn: Math.abs(Number(raw.bindingStripIn) - 2.25) < 0.05 ? 2.25 : 2.5,
      bindingSource: typeof raw.bindingSource === "string" ? raw.bindingSource : "palette:0",
      bindingCustomHex: typeof raw.bindingCustomHex === "string" && /^#[0-9a-f]{6}$/i.test(raw.bindingCustomHex) ? raw.bindingCustomHex : "#221f1a",
      preset: typeof raw.preset === "string" ? raw.preset : "custom",
      targetQuiltSize,
      crop: { x: cx, y: cy, w: cw, h: ch },
      palette,
      sourcePalette: Array.isArray(raw.sourcePalette)
        ? raw.sourcePalette.filter((hex) => typeof hex === "string" && /^#?[0-9a-f]{6}$/i.test(hex)).slice(0, 24)
        : null,
      palettePatterns: sanitizePalettePatterns(raw.palettePatterns),
      assemblyMode: raw.assemblyMode === "blocks" ? "blocks" : "rows",
      pageSize: raw.pageSize === "a4" ? "a4" : "letter",
    };
  }

  function restoreSnapshot(snap) {
    if (!state.image || !snap) return;
    state.isRestoringHistory = true;
    try {
      syncProjectTitle(snap.title);

      const cropChanged =
        Math.abs(state.crop.x - snap.crop.x) > 1e-5 ||
        Math.abs(state.crop.y - snap.crop.y) > 1e-5 ||
        Math.abs(state.crop.w - snap.crop.w) > 1e-5 ||
        Math.abs(state.crop.h - snap.crop.h) > 1e-5;
      state.crop = { ...snap.crop };
      if (cropChanged) {
        closeCropStage();
        rebuildSampleBuffer();
      } else {
        updateCropButtonBadge();
      }

      state.cols = syncSliderBoundsForCols(snap.cols);
      state.gridLayout = GRID_LAYOUTS[snap.gridLayout] ? snap.gridLayout : "grid";
      setSeamLinesVisible(snap.showSeamLines);
      state.rulerPreset = snap.rulerPreset || "9.5";
      state.rulerSize = snap.rulerSize || (snap.unit === "cm" ? 24 : 9.5);
      setRulerOverlayVisible(snap.showRulerOverlay);
      state.hstEnabled = snap.hstEnabled;
      setHstPlacementMode(snap.hstMode);
      state.hstEdgeSensitivity = snap.hstEdgeSensitivity;
      state.hstRatio = snap.hstRatio;
      if (hstToggle) hstToggle.checked = state.hstEnabled;
      if (hstControls) hstControls.hidden = !state.hstEnabled;
      if (hstEdgeSlider) hstEdgeSlider.value = String(state.hstEdgeSensitivity);
      if (hstRatioSlider) hstRatioSlider.value = String(state.hstRatio);
      decodePaintMaskRle(snap.paintMaskRle);
      state.isBlankQuilt = Boolean(snap.isBlankQuilt);
      deserializeManualCells(snap.manualCells);
      syncBlankQuiltUI();
      syncGridLayoutUI();

      state.unit = snap.unit;
      state.finishedSquareSize = snap.finishedSquareSize;
      state.seamAllowance = snap.seamAllowance;
      state.borderEnabled = Boolean(snap.borderEnabled);
      state.borderWidth = snap.borderWidth;
      state.borderSource = snap.borderSource;
      state.borderCustomHex = snap.borderCustomHex;
      state.bindingEnabled = Boolean(snap.bindingEnabled);
      state.bindingStripIn = snap.bindingStripIn;
      state.bindingSource = snap.bindingSource;
      state.bindingCustomHex = snap.bindingCustomHex;
      state.targetQuiltSize = snap.targetQuiltSize ? { ...snap.targetQuiltSize } : null;
      if (quiltPresetSelect) quiltPresetSelect.value = snap.preset || "custom";

      finishedSizeInput.value = formatNumericInput(state.finishedSquareSize);
      seamAllowanceInput.value = formatNumericInput(state.seamAllowance);
      finishedSizeInput.step = state.unit === "cm" ? "0.5" : "0.25";
      seamAllowanceInput.step = state.unit === "cm" ? "0.1" : "0.125";
      if (borderWidthInput) {
        borderWidthInput.value = formatNumericInput(state.borderWidth);
        borderWidthInput.step = state.unit === "cm" ? "0.5" : "0.25";
      }
      syncRegionUI(state.unit);

      setAssemblyMode(snap.assemblyMode);

      if (snap.palette && snap.palette.length > 0) {
        const snapPatterns = Array.isArray(snap.palettePatterns) ? snap.palettePatterns : [];
        state.palette = snap.palette.map((hex, idx) => {
          const [r, g, b] = hexToRgb(hex.startsWith("#") ? hex : `#${hex}`);
          const entry = { id: state.nextColorId++, r, g, b };
          const pat = snapPatterns[idx];
          if (pat && pat.dataUrl) {
            entry.patternDataUrl = pat.dataUrl;
            entry.patternName = pat.name || "Custom Print";
            entry.patternAvgRgb = Array.isArray(pat.avgRgb) ? [...pat.avgRgb] : null;
            entry.patternScale = clampNumber(pat.scale, 0.4, 2.5, 1.0);
          entry.patternCutMode = pat.cutMode === "varied" ? "varied" : "repeat";
          }
          return entry;
        });
        rehydratePalettePatterns();
        paletteSizeSlider.value = String(
          clampNumber(state.palette.length, Number(paletteSizeSlider.min), Number(paletteSizeSlider.max), 8)
        );
      }

      if (Array.isArray(snap.sourcePalette) && snap.sourcePalette.length === state.palette.length) {
        state.sourcePalette = snap.sourcePalette.map((hex) => {
          const [r, g, b] = hexToRgb(hex.startsWith("#") ? hex : `#${hex}`);
          return { r, g, b };
        });
      } else {
        state.sourcePalette = null;
      }

      closeSwatchPopover();
      if (typeof syncHarmonyPopoverUI === "function" && harmonyPopover && !harmonyPopover.hidden) {
        syncHarmonyPopoverUI();
      }
      computeSquareAverages();
      renderPaletteSwatches();
      resetViewportZoom();
      hideHoverCellHud();
      renderQuilt();
    } finally {
      state.isRestoringHistory = false;
    }
  }

  function resetHistory(initialLabel = "Loaded image") {
    lastHistoryCoalesce = { key: null, time: 0 };
    state.history = [{ label: initialLabel, ts: Date.now(), snapshot: captureSnapshot() }];
    state.historyIndex = 0;
    state.isDirty = false;
    renderHistoryUI();
    scheduleDraftSave();
  }

  // Restores saved history from newer .quilt files, and gracefully initializes a 1-step
  // history for older .quilt files saved before undo/redo existed.
  function initHistoryFromSaved(saved) {
    lastHistoryCoalesce = { key: null, time: 0 };
    const rawList = Array.isArray(saved && saved.history) ? saved.history : [];
    const validEntries = [];
    for (const entry of rawList) {
      if (!entry || typeof entry !== "object") continue;
      const snap = sanitizeSnapshot(entry.snapshot);
      if (!snap) continue;
      validEntries.push({
        label: typeof entry.label === "string" && entry.label.trim() ? entry.label.trim().slice(0, 80) : "Edit",
        ts: Number.isFinite(Number(entry.ts)) ? Number(entry.ts) : Date.now(),
        snapshot: snap,
      });
    }
    if (validEntries.length > 0) {
      state.history = validEntries.slice(-MAX_HISTORY);
      const savedIdx = Number(saved.historyIndex);
      state.historyIndex = Number.isInteger(savedIdx)
        ? Math.max(0, Math.min(state.history.length - 1, savedIdx))
        : state.history.length - 1;
      renderHistoryUI();
    } else {
      resetHistory("Opened saved pattern");
    }
  }

  function recordHistory(label, coalesceKey = null) {
    if (!state.image || state.isRestoringHistory) return;
    const snap = captureSnapshot();
    const snapJson = JSON.stringify(snap);

    if (state.historyIndex >= 0 && state.history[state.historyIndex]) {
      if (JSON.stringify(state.history[state.historyIndex].snapshot) === snapJson) {
        return;
      }
    }

    // Discard any undone future steps when a new edit branches off
    if (state.historyIndex < state.history.length - 1) {
      state.history = state.history.slice(0, state.historyIndex + 1);
    }

    const now = Date.now();
    const canCoalesce =
      coalesceKey &&
      lastHistoryCoalesce.key === coalesceKey &&
      now - lastHistoryCoalesce.time < 1200 &&
      state.historyIndex > 0;

    if (canCoalesce) {
      state.history[state.historyIndex] = { label, ts: now, snapshot: snap };
    } else {
      state.history.push({ label, ts: now, snapshot: snap });
      if (state.history.length > MAX_HISTORY) {
        state.history.shift();
      }
      state.historyIndex = state.history.length - 1;
    }

    lastHistoryCoalesce = { key: coalesceKey, time: now };
    state.isDirty = true;
    renderHistoryUI();
    scheduleDraftSave();
  }

  function jumpToHistory(targetIndex) {
    if (targetIndex < 0 || targetIndex >= state.history.length || targetIndex === state.historyIndex) return;
    state.historyIndex = targetIndex;
    lastHistoryCoalesce = { key: null, time: 0 };
    restoreSnapshot(state.history[targetIndex].snapshot);
    renderHistoryUI();
    scheduleDraftSave();
  }

  function undo() {
    if (state.historyIndex > 0) {
      jumpToHistory(state.historyIndex - 1);
    }
  }

  function redo() {
    if (state.historyIndex >= 0 && state.historyIndex < state.history.length - 1) {
      jumpToHistory(state.historyIndex + 1);
    }
  }

  function closeHistoryPopover() {
    if (historyPopover) historyPopover.hidden = true;
    if (historyMenuBtn) historyMenuBtn.setAttribute("aria-expanded", "false");
  }

  function renderHistoryUI() {
    const canUndo = state.historyIndex > 0;
    const canRedo = state.historyIndex >= 0 && state.historyIndex < state.history.length - 1;

    if (undoBtn) {
      undoBtn.disabled = !canUndo;
      undoBtn.title = canUndo
        ? `Undo: ${state.history[state.historyIndex].label} (Cmd/Ctrl + Z)`
        : "Nothing to undo";
    }
    if (redoBtn) {
      redoBtn.disabled = !canRedo;
      redoBtn.title = canRedo
        ? `Redo: ${state.history[state.historyIndex + 1].label} (Cmd/Ctrl + Shift + Z)`
        : "Nothing to redo";
    }
    if (historyCount) {
      const total = state.history.length;
      historyCount.textContent = `${state.historyIndex + 1} / ${total}`;
    }
    if (historyList) {
      historyList.replaceChildren();
      // Show newest actions at top of stack so users see their trail top-down
      for (let i = state.history.length - 1; i >= 0; i--) {
        const entry = state.history[i];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "history-item";
        btn.setAttribute("role", "option");
        if (i === state.historyIndex) {
          btn.classList.add("is-current");
          btn.setAttribute("aria-selected", "true");
        } else if (i > state.historyIndex) {
          btn.classList.add("is-future");
          btn.setAttribute("aria-selected", "false");
        } else {
          btn.setAttribute("aria-selected", "false");
        }

        const dot = document.createElement("span");
        dot.className = "history-dot";
        dot.setAttribute("aria-hidden", "true");

        const labelSpan = document.createElement("span");
        labelSpan.className = "history-item-label";
        labelSpan.textContent = entry.label;

        const idxSpan = document.createElement("span");
        idxSpan.className = "history-item-idx";
        idxSpan.textContent = `#${i + 1}`;

        btn.appendChild(dot);
        btn.appendChild(labelSpan);
        btn.appendChild(idxSpan);
        btn.addEventListener("click", () => {
          jumpToHistory(i);
          closeHistoryPopover();
        });
        historyList.appendChild(btn);
      }
    }
  }

  if (undoBtn) undoBtn.addEventListener("click", undo);
  if (redoBtn) redoBtn.addEventListener("click", redo);
  if (historyMenuBtn && historyPopover) {
    historyMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = historyPopover.hidden;
      historyPopover.hidden = !willOpen;
      historyMenuBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
    document.addEventListener("click", (e) => {
      if (!historyPopover.hidden && !historyPopover.contains(e.target) && e.target !== historyMenuBtn) {
        closeHistoryPopover();
      }
    });
  }

  const saveNameModal = document.getElementById("save-name-modal");
  const saveNameClose = document.getElementById("save-name-close");
  const saveNameCancel = document.getElementById("save-name-cancel");
  const saveNameForm = document.getElementById("save-name-form");
  const saveNameInput = document.getElementById("save-name-input");

  const newQuiltModal = document.getElementById("new-quilt-modal");
  const newQuiltClose = document.getElementById("new-quilt-close");
  const newQuiltCancel = document.getElementById("new-quilt-cancel");
  const newQuiltDiscard = document.getElementById("new-quilt-discard");
  const newQuiltSaveContinue = document.getElementById("new-quilt-save-continue");
  const newQuiltCopy = document.getElementById("new-quilt-copy");
  let pendingNewQuiltAfterSave = false;

  function isDefaultProjectTitle(title) {
    const clean = String(title || "").trim().toLowerCase();
    return !clean || clean === "untitled quilt" || clean === "custom quilt";
  }

  function closeSaveNameModal() {
    if (saveNameModal && saveNameModal.open) saveNameModal.close();
    pendingNewQuiltAfterSave = false;
  }

  function closeNewQuiltModal() {
    if (newQuiltModal && newQuiltModal.open) newQuiltModal.close();
  }

  function requestNewQuilt() {
    if (!state.image) {
      returnToStartScreen();
      return;
    }
    const hasUnsavedWork = state.isDirty || state.history.length > 1 || state.manualCells.size > 0;
    if (!hasUnsavedWork || !newQuiltModal) {
      returnToStartScreen();
      return;
    }
    if (newQuiltCopy) {
      const title = getCurrentProjectTitle();
      newQuiltCopy.innerHTML = `Your current quilt <strong>${title.replace(/[<>&"]/g, "")}</strong> has unsaved changes. Save a <code>.quilt</code> file so you can reopen it anytime.`;
    }
    if (!newQuiltModal.open) newQuiltModal.showModal();
  }

  function openSaveNameModal() {
    if (!saveNameModal || !saveNameInput) {
      savePattern({ skipNamePrompt: true });
      return;
    }
    saveNameInput.value = "";
    if (!saveNameModal.open) saveNameModal.showModal();
  }

  if (saveNameModal) {
    saveNameModal.addEventListener("close", () => {
      pendingNewQuiltAfterSave = false;
    });
  }
  if (saveNameClose) saveNameClose.addEventListener("click", closeSaveNameModal);
  if (saveNameCancel) saveNameCancel.addEventListener("click", closeSaveNameModal);
  if (saveNameForm) {
    saveNameForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const continueToNew = pendingNewQuiltAfterSave;
      const entered = saveNameInput ? saveNameInput.value.trim() : "";
      if (entered) {
        syncProjectTitle(entered);
        recordHistory(`Renamed to "${entered}"`);
      }
      closeSaveNameModal();
      pendingNewQuiltAfterSave = continueToNew;
      savePattern({ skipNamePrompt: true });
    });
  }

  if (newQuiltClose) newQuiltClose.addEventListener("click", closeNewQuiltModal);
  if (newQuiltCancel) newQuiltCancel.addEventListener("click", closeNewQuiltModal);
  if (newQuiltDiscard) {
    newQuiltDiscard.addEventListener("click", () => {
      closeNewQuiltModal();
      state.isDirty = false;
      returnToStartScreen();
    });
  }
  if (newQuiltSaveContinue) {
    newQuiltSaveContinue.addEventListener("click", () => {
      closeNewQuiltModal();
      pendingNewQuiltAfterSave = true;
      savePattern();
    });
  }

  // Fallback light-dismiss for browsers without native <dialog closedby="any"> support (e.g. Safari)
  if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
    const isOutsideDialog = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = isOutsideDialog(e, dialog);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && isOutsideDialog(e, dialog)) dialog.close();
      });
    }
  }

  function savePattern({ skipNamePrompt = false } = {}) {
    if (!state.image) return;

    const currentTitle = getCurrentProjectTitle();
    if (!skipNamePrompt && isDefaultProjectTitle(currentTitle)) {
      openSaveNameModal();
      return;
    }

    const pattern = {
      format: PATTERN_FORMAT,
      version: PATTERN_VERSION,
      savedAt: new Date().toISOString(),
      name: state.fileName || "quilt",
      patternTitle: currentTitle,
      settings: {
        cols: state.cols,
        gridLayout: state.gridLayout,
        showSeamLines: state.showSeamLines,
        showRulerOverlay: state.showRulerOverlay,
        rulerPreset: state.rulerPreset,
        rulerSize: state.rulerSize,
        hstEnabled: state.hstEnabled,
        hstMode: state.hstMode,
        hstEdgeSensitivity: state.hstEdgeSensitivity,
        hstRatio: state.hstRatio,
        paintMaskRle: encodePaintMaskRle(),
        isBlankQuilt: state.isBlankQuilt,
        ...(serializeManualCells() ? { manualCells: serializeManualCells() } : {}),
        regionMode: state.unit === "cm" ? "metric" : "us",
        unit: state.unit,
        finishedSquareSize: state.finishedSquareSize,
        seamAllowance: state.seamAllowance,
        borderEnabled: state.borderEnabled,
        borderWidth: state.borderWidth,
        borderSource: state.borderSource,
        borderCustomHex: state.borderCustomHex,
        bindingEnabled: state.bindingEnabled,
        bindingStripIn: state.bindingStripIn,
        bindingSource: state.bindingSource,
        bindingCustomHex: state.bindingCustomHex,
        pageSize: pageSizeSelect.value,
        assemblyMode: assemblyModeSelect.value,
        crop: state.crop,
      },
      palette: state.palette.map((c) => rgbToHex(c.r, c.g, c.b)),
      ...(state.sourcePalette && state.sourcePalette.length === state.palette.length
        ? { sourcePalette: state.sourcePalette.map((c) => rgbToHex(c.r, c.g, c.b)) }
        : {}),
      ...(serializePalettePatterns() ? { palettePatterns: serializePalettePatterns() } : {}),
      ...(state.activeMathPattern
        ? {
            activeMathPattern: state.activeMathPattern,
            mathParams: state.mathParams ? { ...state.mathParams } : {},
            mathTransform: state.mathTransform ? { ...state.mathTransform } : { offsetX: 0, offsetY: 0, scale: 1.0, rotate: 0 },
            mathReversePalette: Boolean(state.mathReversePalette),
          }
        : {}),
      history: state.history,
      historyIndex: state.historyIndex,
      image: getImageDataUrlForSave(),
    };

    const blob = new Blob([JSON.stringify(pattern)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const safeName = currentTitle.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "quilt";

    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}.quilt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    state.isDirty = false;
    if (pendingNewQuiltAfterSave) {
      pendingNewQuiltAfterSave = false;
      setTimeout(() => returnToStartScreen(), 180);
    }
  }

  function loadPatternFile(file) {
    clearError();
    const reader = new FileReader();

    reader.onload = () => {
      let saved;
      try {
        saved = JSON.parse(String(reader.result));
      } catch {
        showError("That file isn't a valid Quiltcaster pattern.");
        return;
      }

      if (!saved || saved.format !== PATTERN_FORMAT || typeof saved.image !== "string" || !saved.image.startsWith("data:image/")) {
        showError("That file isn't a valid Quiltcaster pattern.");
        return;
      }

      if (state.objectUrl) {
        URL.revokeObjectURL(state.objectUrl);
        state.objectUrl = null;
      }

      loadImageFromSrc(saved.image, saved.name || file.name, {
        restore: saved,
        onError: () => showError("Could not read the image stored in that pattern file."),
      });
    };

    reader.onerror = () => showError("Could not read that pattern file.");
    reader.readAsText(file);
  }

  // --- Event Wiring ---

  // Drop zone click / keyboard
  dropZone.addEventListener("click", (e) => {
    if (e.target && e.target.closest && e.target.closest("a, button")) return;
    fileInput.click();
  });
  dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });
  newImageBtn.addEventListener("click", requestNewQuilt);

  if (importImageBtn && importImageInput) {
    importImageBtn.addEventListener("click", () => {
      importImageInput.value = "";
      importImageInput.click();
    });
    importImageInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) importImageIntoCurrentDesign(file);
      importImageInput.value = "";
    });
  }

  fileInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) handleIncomingFile(file);
    fileInput.value = "";
  });

  // Drag & drop on initial drop zone
  ["dragenter", "dragover"].forEach((evt) => {
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropZone.classList.add("is-dragover");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropZone.classList.remove("is-dragover");
    });
  });

  dropZone.addEventListener("drop", (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) handleIncomingFile(file);
  });

  // Also allow dragging a replacement image directly onto the preview canvas
  let dragDepth = 0;
  canvasFrame.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth++;
    dropOverlay.hidden = false;
  });

  canvasFrame.addEventListener("dragover", (e) => {
    e.preventDefault();
  });

  canvasFrame.addEventListener("dragleave", (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropOverlay.hidden = true;
  });

  canvasFrame.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.hidden = true;
    const file = e.dataTransfer?.files?.[0];
    if (file) handleIncomingFile(file);
  });

  // Prevent browser from opening dropped files outside target areas
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => e.preventDefault());

  // Sliders & toggles
  // Non-destructive base snapshot captured when dragging the Chunky <-> Fine slider so
  // dragging back and forth never compounds resampling loss on painted/filled designs.
  let sliderResizeBase = null;

  // Proportionally resamples painted/filled/smoothed cells when resizing the grid (Chunky <-> Fine)
  // so expanding or shrinking the grid preserves manual edits without blank borders or overwriting.
  function resampleManualCellsForGridResize(prevCols, prevRows, nextCols, nextRows, baseSnap = null) {
    const srcCols = baseSnap ? baseSnap.cols : prevCols;
    const srcRows = baseSnap ? baseSnap.rows : prevRows;
    const oldCells = baseSnap ? baseSnap.cells : new Map(state.manualCells);
    if (oldCells.size === 0) return;
    if (srcCols <= 0 || srcRows <= 0 || nextCols <= 0 || nextRows <= 0) return;
    if (srcCols === nextCols && srcRows === nextRows) {
      if (baseSnap) {
        state.manualCells.clear();
        oldCells.forEach((v, k) => state.manualCells.set(k, { ...v }));
      }
      return;
    }
    state.manualCells.clear();
    for (let nr = 0; nr < nextRows; nr++) {
      const or = Math.min(srcRows - 1, Math.floor((nr / nextRows) * srcRows));
      for (let nc = 0; nc < nextCols; nc++) {
        const oc = Math.min(srcCols - 1, Math.floor((nc / nextCols) * srcCols));
        const src = oldCells.get(`${oc},${or}`);
        if (src) {
          state.manualCells.set(`${nc},${nr}`, { ...src });
        }
      }
    }
  }

  const captureSliderResizeBase = () => {
    if (state.manualCells.size > 0 && (!state.activeMathPattern || state.userEditedPattern)) {
      sliderResizeBase = {
        cols: state.cols,
        rows: state.rows,
        cells: new Map(state.manualCells),
      };
    } else {
      sliderResizeBase = null;
    }
  };
  squaresSlider.addEventListener("pointerdown", captureSliderResizeBase);
  squaresSlider.addEventListener("change", () => {
    sliderResizeBase = null;
  });

  squaresSlider.addEventListener("input", () => {
    const prevCols = state.cols;
    const prevRows = state.rows;
    state.cols = Number(squaresSlider.value);
    state.targetQuiltSize = null;
    if (quiltPresetSelect) quiltPresetSelect.value = "custom";
    computeSquareAverages();
    if (state.activeMathPattern && !state.userEditedPattern) {
      applyMathPattern(state.activeMathPattern, { record: false });
    } else {
      resampleManualCellsForGridResize(prevCols, prevRows, state.cols, state.rows, sliderResizeBase);
      renderQuilt();
    }
    if (!cropStage.hidden) {
      updateCropLockUI();
      renderCropCanvas();
    }
    recordHistory(`Grid: ${state.cols} × ${state.rows}`, "grid");
  });

  function clampOpenPopoversToViewport() {
    const margin = 10;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    [swatchPopover, harmonyPopover, mathMenuPopover, mathPropsPopover, mapPopover].forEach((pop) => {
      if (!pop || pop.hidden) return;
      const r = pop.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      let nextLeft = r.left;
      let nextTop = r.top;
      if (nextLeft + r.width > vw - margin) nextLeft = Math.max(margin, vw - r.width - margin);
      if (nextLeft < margin) nextLeft = margin;
      if (nextTop + r.height > vh - margin) nextTop = Math.max(margin, vh - r.height - margin);
      if (nextTop < margin) nextTop = margin;
      pop.style.left = `${Math.round(nextLeft)}px`;
      pop.style.top = `${Math.round(nextTop)}px`;
    });
  }

  let resizeRafId = 0;
  const scheduleCanvasAndPopoverReflow = () => {
    if (resizeRafId) cancelAnimationFrame(resizeRafId);
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = 0;
      if (state.image && quiltCanvas.width > 0 && quiltCanvas.height > 0) {
        sizePreviewCanvas(quiltCanvas.width, quiltCanvas.height);
        const cellW = state.layoutCellW || Math.round(quiltCanvas.width / Math.max(1, state.cols));
        const cellH = state.layoutCellH || Math.round(quiltCanvas.height / Math.max(1, state.rows));
        drawGraduatedEdgeRulers(state.cols, state.rows, cellW, cellH, computeFramePixels(state.cols, state.rows, cellW, cellH));
      }
      if (cropStage && !cropStage.hidden) {
        renderCropCanvas();
      }
      clampOpenPopoversToViewport();
    });
  };

  window.addEventListener("resize", scheduleCanvasAndPopoverReflow);

  if (typeof ResizeObserver === "function" && canvasFrame) {
    const frameObserver = new ResizeObserver(() => {
      if (state.image && quiltCanvas.width > 0 && quiltCanvas.height > 0) {
        sizePreviewCanvas(quiltCanvas.width, quiltCanvas.height);
        const cellW = state.layoutCellW || Math.round(quiltCanvas.width / Math.max(1, state.cols));
        const cellH = state.layoutCellH || Math.round(quiltCanvas.height / Math.max(1, state.rows));
        drawGraduatedEdgeRulers(state.cols, state.rows, cellW, cellH, computeFramePixels(state.cols, state.rows, cellW, cellH));
      }
    });
    frameObserver.observe(canvasFrame);
  }

  if (seamLinesBtn) {
    seamLinesBtn.addEventListener("click", () => {
      setSeamLinesVisible(!state.showSeamLines);
      renderQuilt();
      recordHistory(state.showSeamLines ? "Show seam lines" : "Hide seam lines");
    });
  }

  if (rulerOverlayBtn) {
    rulerOverlayBtn.addEventListener("click", () => {
      const nextVis = state.rulerPreset === "none" ? true : !state.showRulerOverlay;
      setRulerOverlayVisible(nextVis);
      renderQuilt();
      recordHistory(state.showRulerOverlay ? "Show quilting ruler grid" : "Hide quilting ruler grid");
    });
  }

  if (rulerSizeInput) {
    rulerSizeInput.addEventListener("input", () => {
      const val = parseFloat(rulerSizeInput.value);
      if (!Number.isNaN(val) && val >= 1 && val <= 150) {
        state.rulerPreset = "custom";
        state.lastActiveRulerPreset = "custom";
        state.rulerSize = val;
        if (!state.showRulerOverlay) state.showRulerOverlay = true;
        syncQuiltingRulerUI();
        if (state.image) {
          renderQuilt();
          const spec = computeQuiltingRulerSpec();
          recordHistory(`Quilting ruler: ${spec.rulerLabel} (${spec.blockLabel} units)`, "ruler-size");
        }
      }
    });
  }

  if (exportRulerSelect) {
    exportRulerSelect.addEventListener("change", () => {
      const key = exportRulerSelect.value;
      setQuiltingRulerPreset(key, { focusCustom: key === "custom", enableOverlay: key !== "none", record: true });
    });
  }

  if (hstToggle) {
    hstToggle.addEventListener("change", () => {
      state.hstEnabled = hstToggle.checked;
      if (state.hstEnabled && !getLayoutConfig().supportsHst) {
        state.gridLayout = "grid";
        syncGridLayoutUI();
        computeSquareAverages();
      }
      if (hstControls) hstControls.hidden = !state.hstEnabled;
      updateQuiltDimensions();
      if (state.activeMathPattern) {
        applyMathPattern(state.activeMathPattern, { record: false });
      } else {
        renderQuilt();
      }
      recordHistory(state.hstEnabled ? "Enabled half-square triangles" : "Disabled half-square triangles");
    });
  }

  hstModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setHstPlacementMode(btn.dataset.hstMode);
      renderQuilt();
      recordHistory(
        state.hstMode === "edges" ? "HST mode: Edge Refinement" : "HST mode: Mix Ratio"
      );
    });
  });

  if (hstEdgeSlider) {
    hstEdgeSlider.addEventListener("input", () => {
      state.hstEdgeSensitivity = Number(hstEdgeSlider.value);
      renderQuilt();
      recordHistory(`Edge sensitivity: ${state.hstEdgeSensitivity}%`, "hst-edge");
    });
  }

  if (hstRatioSlider) {
    hstRatioSlider.addEventListener("input", () => {
      state.hstRatio = Number(hstRatioSlider.value);
      renderQuilt();
      recordHistory(`Triangle mix: ${state.hstRatio}%`, "hst-ratio");
    });
  }

  // Physical sizing & seam allowance controls.
  // Finished square size is treated as a fixed value unless it has to be changed.
  // When a target quilt size is active, editing finished square size adjusts Quilt Squares (cols × rows)
  // and expands the slider range automatically to preserve the specified quilt dimensions.
  finishedSizeInput.addEventListener("input", () => {
    const val = parseFloat(finishedSizeInput.value);
    if (!Number.isNaN(val) && val > 0) {
      state.finishedSquareSize = val;
      if (state.targetQuiltSize && state.image) {
        const prevCols = state.cols;
        const prevRows = state.rows;
        const idealCols = Math.round(state.targetQuiltSize.w / val);
        state.cols = syncSliderBoundsForCols(idealCols);
        computeSquareAverages(finishedSizeInput);
        if (state.activeMathPattern && !state.userEditedPattern) {
          applyMathPattern(state.activeMathPattern, { record: false });
        } else {
          resampleManualCellsForGridResize(prevCols, prevRows, state.cols, state.rows);
          renderQuilt();
        }
        if (!cropStage.hidden) {
          updateCropLockUI();
          renderCropCanvas();
        }
      } else {
        if (quiltPresetSelect) quiltPresetSelect.value = "custom";
        updateQuiltDimensions(finishedSizeInput);
        if (!state.showingOriginal) {
          renderQuilt();
        }
      }
      recordHistory(`Finished unit: ${formatMeasure(val, state.unit)}`, "finished-unit");
    }
  });

  // Reshapes the quilt (and live Crop Image frame when in crop mode) to match targetW × targetH.
  // Treats state.finishedSquareSize as fixed unless the required square count exceeds hard bounds,
  // dynamically expanding the Quilt Squares slider so large quilts with small squares fit exactly.
  function applyTargetQuiltSize(targetW, targetH, skipInputEl = null, label = null) {
    if (!state.image || !Number.isFinite(targetW) || !Number.isFinite(targetH)) return;
    if (targetW < 2 || targetH < 2) return;

    state.targetQuiltSize = { w: targetW, h: targetH, label };

    const imgAspect = state.image.naturalWidth / Math.max(1, state.image.naturalHeight);
    const targetAspect = targetW / targetH;
    const normRatio = targetAspect / imgAspect;
    let cropW = 1;
    let cropH = 1;
    if (normRatio <= 1) {
      cropW = Math.max(0.08, normRatio);
    } else {
      cropH = Math.max(0.08, 1 / normRatio);
    }

    const prevCols = state.cols;
    const prevRows = state.rows;
    const finished = Math.max(0.25, state.finishedSquareSize);
    const idealCols = Math.round(targetW / finished);
    const clampedCols = syncSliderBoundsForCols(idealCols);
    state.cols = clampedCols;

    if (idealCols < MIN_COLS || idealCols > HARD_MAX_COLS) {
      state.finishedSquareSize = Math.max(0.25, Math.round((targetW / clampedCols) * 100) / 100);
    }

    // If the user is currently in Crop Image mode, reflect and lock the crop frame live on the photo!
    if (!cropStage.hidden) {
      cropAspect = targetAspect;
      draftCrop = {
        x: (1 - cropW) / 2,
        y: (1 - cropH) / 2,
        w: cropW,
        h: cropH,
      };
      // Inset slightly when full-bleed so users have immediate room to drag/reposition
      fitDraftCropToAspect(targetAspect, 0.86);
      state.crop = { ...draftCrop };
      rebuildSampleBuffer();
      computeSquareAverages(skipInputEl);
      updateCropLockUI("quilt");
      renderCropCanvas();
      return;
    }

    state.crop = {
      x: (1 - cropW) / 2,
      y: (1 - cropH) / 2,
      w: cropW,
      h: cropH,
    };

    rebuildSampleBuffer();
    computeSquareAverages(skipInputEl);
    if (state.activeMathPattern && !state.userEditedPattern) {
      applyMathPattern(state.activeMathPattern, { record: false });
    } else {
      resampleManualCellsForGridResize(prevCols, prevRows, state.cols, state.rows);
      renderQuilt();
    }
  }

  // Standard quilt size presets (Mini through King)
  if (quiltPresetSelect) {
    quiltPresetSelect.addEventListener("change", () => {
      const opt = quiltPresetSelect.selectedOptions[0];
      if (!opt || !state.image) return;
      if (opt.value === "custom") {
        state.targetQuiltSize = null;
        if (!cropStage.hidden) {
          setCropAspectButton("free");
          updateCropLockUI("free");
        }
        recordHistory("Size preset: Custom");
        return;
      }
      const wIn = parseFloat(opt.dataset.w);
      const hIn = parseFloat(opt.dataset.h);
      if (!Number.isFinite(wIn) || !Number.isFinite(hIn)) return;

      const scale = state.unit === "cm" ? 2.54 : 1;
      let targetW = wIn * scale;
      let targetH = hIn * scale;
      if (Math.abs(wIn - hIn) > 0.05 && state.preferredOrientation) {
        const minD = Math.min(targetW, targetH);
        const maxD = Math.max(targetW, targetH);
        targetW = state.preferredOrientation === "portrait" ? minD : maxD;
        targetH = state.preferredOrientation === "portrait" ? maxD : minD;
      }
      const presetName = opt.textContent.split("·")[0].split("(")[0].trim();
      applyTargetQuiltSize(targetW, targetH, null, presetName);
      recordHistory(`Size preset: ${presetName}`);
    });
  }

  function setQuiltOrientation(mode) {
    if (!state.image || (mode !== "portrait" && mode !== "landscape")) return;
    const presetVal = quiltPresetSelect ? quiltPresetSelect.value : "custom";
    if (presetVal === "mini" || presetVal === "wall") return;

    state.preferredOrientation = mode;
    const uDims = getUnitFinishedDims(state.finishedSquareSize, state.gridLayout);
    const curW = state.targetQuiltSize ? state.targetQuiltSize.w : state.cols * uDims.w;
    const curH = state.targetQuiltSize ? state.targetQuiltSize.h : state.rows * uDims.h;

    let nextW = curW;
    let nextH = curH;
    if (Math.abs(curW - curH) < 0.05) {
      // On a square Custom canvas (e.g. 70x70), reshape cleanly to a classic 3:4 / 4:3 quilt ratio
      const side = Math.max(4, curW);
      const shorter = Math.max(4, Math.round((side * 0.75) / uDims.w) * uDims.w);
      nextW = mode === "portrait" ? shorter : side;
      nextH = mode === "portrait" ? side : shorter;
    } else {
      const minD = Math.min(curW, curH);
      const maxD = Math.max(curW, curH);
      nextW = mode === "portrait" ? minD : maxD;
      nextH = mode === "portrait" ? maxD : minD;
    }

    if (Math.abs(nextW - curW) < 0.05 && Math.abs(nextH - curH) < 0.05) {
      syncOrientationButtons(curW, curH);
      return;
    }

    const activeLabel = state.targetQuiltSize?.label || null;
    applyTargetQuiltSize(nextW, nextH, null, activeLabel);
    recordHistory(`Orientation: ${mode === "portrait" ? "Vertical (Portrait)" : "Horizontal (Landscape)"}`);
  }

  if (orientPortraitBtn) {
    orientPortraitBtn.addEventListener("click", () => setQuiltOrientation("portrait"));
  }
  if (orientLandscapeBtn) {
    orientLandscapeBtn.addEventListener("click", () => setQuiltOrientation("landscape"));
  }

  // Optional Quilt Border & Double-Fold Binding Listeners
  if (borderToggle) {
    borderToggle.addEventListener("change", () => {
      state.borderEnabled = borderToggle.checked;
      if (state.borderEnabled && !state.borderUserPicked && state.palette.length > 0) {
        const { lightIdx } = getLightestAndDarkestPaletteIdx();
        state.borderSource = `palette:${lightIdx}`;
        state.borderUserPicked = true;
      }
      syncFrameMaterialUI();
      if (state.image) {
        renderQuilt();
        recordHistory(state.borderEnabled ? `Added ${formatMeasure(state.borderWidth, state.unit)} border` : "Hid border");
      }
    });
  }

  if (borderWidthInput) {
    borderWidthInput.addEventListener("input", () => {
      const val = parseFloat(borderWidthInput.value);
      if (!Number.isNaN(val) && val >= 0.25 && val <= 60) {
        state.borderWidth = val;
        if (state.image) {
          renderQuilt();
          recordHistory(`Border width: ${formatMeasure(val, state.unit)}`, "border-width");
        }
      }
    });
  }

  if (borderMaterialSelect) {
    borderMaterialSelect.addEventListener("change", () => {
      state.borderSource = borderMaterialSelect.value;
      state.borderUserPicked = true;
      syncFrameMaterialUI();
      if (state.image) {
        renderQuilt();
        const mat = resolveFrameMaterial(state.borderSource, state.borderCustomHex);
        recordHistory(`Border fabric: ${mat.label}`);
      }
    });
  }

  if (borderColorInput) {
    borderColorInput.addEventListener("input", () => {
      state.borderCustomHex = borderColorInput.value;
      state.borderSource = "custom";
      state.borderUserPicked = true;
      syncFrameMaterialUI();
      if (state.image) renderQuilt();
    });
    borderColorInput.addEventListener("change", () => {
      const mat = resolveFrameMaterial("custom", state.borderCustomHex);
      recordHistory(`Border color: ${mat.label}`);
    });
  }

  if (bindingToggle) {
    bindingToggle.addEventListener("change", () => {
      state.bindingEnabled = bindingToggle.checked;
      if (state.bindingEnabled && !state.bindingUserPicked && state.palette.length > 0) {
        const { darkIdx } = getLightestAndDarkestPaletteIdx();
        state.bindingSource = `palette:${darkIdx}`;
        state.bindingUserPicked = true;
      }
      syncFrameMaterialUI();
      if (state.image) {
        renderQuilt();
        recordHistory(state.bindingEnabled ? "Added double-fold binding" : "Hid binding");
      }
    });
  }

  bindingStripBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = Math.abs(Number(btn.dataset.bindingStrip) - 2.25) < 0.05 ? 2.25 : 2.5;
      if (Math.abs(state.bindingStripIn - val) < 0.01) return;
      state.bindingStripIn = val;
      syncBindingStripLabels(state.unit);
      if (state.image) {
        renderQuilt();
        recordHistory(`Binding strip: ${val === 2.25 ? '2 1/4"' : '2 1/2"'}`);
      }
    });
  });

  if (bindingMaterialSelect) {
    bindingMaterialSelect.addEventListener("change", () => {
      state.bindingSource = bindingMaterialSelect.value;
      state.bindingUserPicked = true;
      syncFrameMaterialUI();
      if (state.image) {
        renderQuilt();
        const mat = resolveFrameMaterial(state.bindingSource, state.bindingCustomHex);
        recordHistory(`Binding fabric: ${mat.label}`);
      }
    });
  }

  if (bindingColorInput) {
    bindingColorInput.addEventListener("input", () => {
      state.bindingCustomHex = bindingColorInput.value;
      state.bindingSource = "custom";
      state.bindingUserPicked = true;
      syncFrameMaterialUI();
      if (state.image) renderQuilt();
    });
    bindingColorInput.addEventListener("change", () => {
      const mat = resolveFrameMaterial("custom", state.bindingCustomHex);
      recordHistory(`Binding color: ${mat.label}`);
    });
  }

  // Direct finished quilt width/height editing reshapes the preview (or crop frame) and adjusts Quilt Squares
  if (quiltWidthInput) {
    quiltWidthInput.addEventListener("input", () => {
      const targetW = parseFloat(quiltWidthInput.value);
      const targetH = parseFloat(quiltHeightInput ? quiltHeightInput.value : "");
      if (!Number.isNaN(targetW) && targetW >= 2 && !Number.isNaN(targetH) && targetH >= 2) {
        if (quiltPresetSelect) quiltPresetSelect.value = "custom";
        applyTargetQuiltSize(targetW, targetH, quiltWidthInput, null);
        recordHistory(
          `Quilt size: ${formatMeasure(state.cols * state.finishedSquareSize, state.unit)} × ${formatMeasure(state.rows * state.finishedSquareSize, state.unit)}`,
          "quilt-size"
        );
      }
    });
    quiltWidthInput.addEventListener("blur", () => updateQuiltDimensions());
  }

  if (quiltHeightInput) {
    quiltHeightInput.addEventListener("input", () => {
      const targetW = parseFloat(quiltWidthInput ? quiltWidthInput.value : "");
      const targetH = parseFloat(quiltHeightInput.value);
      if (!Number.isNaN(targetW) && targetW >= 2 && !Number.isNaN(targetH) && targetH >= 2) {
        if (quiltPresetSelect) quiltPresetSelect.value = "custom";
        applyTargetQuiltSize(targetW, targetH, quiltHeightInput, null);
        recordHistory(
          `Quilt size: ${formatMeasure(state.cols * state.finishedSquareSize, state.unit)} × ${formatMeasure(state.rows * state.finishedSquareSize, state.unit)}`,
          "quilt-size"
        );
      }
    });
    quiltHeightInput.addEventListener("blur", () => updateQuiltDimensions());
  }

  seamAllowanceInput.addEventListener("input", () => {
    const val = parseFloat(seamAllowanceInput.value);
    if (!Number.isNaN(val) && val >= 0) {
      state.seamAllowance = val;
      updateQuiltDimensions(seamAllowanceInput);
      recordHistory(`Seam allowance: ${formatMeasure(val, state.unit)}`, "seam-allowance");
    }
  });

  regionBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setGlobalRegionMode(btn.dataset.region);
    });
  });

  paletteSizeSlider.addEventListener("input", () => {
    if (!state.samplePixels) return;
    const targetColors = Number(paletteSizeSlider.value);
    if (state.sourcePalette && !state.isBlankQuilt && !state.activeMathPattern) {
      state.sourcePalette = extractPalette(state.samplePixels, targetColors).map((c) => ({ r: c.r, g: c.g, b: c.b }));
      applyHarmonyFromControls({ record: true, coalesceKey: "palette-size", count: targetColors });
      return;
    }
    state.sourcePalette = null;
    state.palette = extractPalette(state.samplePixels, targetColors);
    renderPaletteSwatches();
    renderQuilt();
    if (harmonyPopover && !harmonyPopover.hidden) syncHarmonyPopoverUI();
    recordHistory(`Palette: ${targetColors} colors`, "palette-size");
  });

  resetPaletteBtn.addEventListener("click", () => {
    if (!state.samplePixels) return;
    const targetColors = Number(paletteSizeSlider.value);
    state.sourcePalette = null;
    state.palette = extractPalette(state.samplePixels, targetColors);
    renderPaletteSwatches();
    renderQuilt();
    if (harmonyPopover && !harmonyPopover.hidden) syncHarmonyPopoverUI();
    recordHistory("Re-extracted palette");
  });

  function addNewFabricAndEdit(anchorEl = null) {
    if (state.palette.length >= 24) return;
    const newColor = {
      id: state.nextColorId++,
      r: 245,
      g: 242,
      b: 235,
    };
    state.palette.push(newColor);
    state.paintFabricIdx = state.palette.length - 1;
    if (state.palette.length <= Number(paletteSizeSlider.max)) {
      paletteSizeSlider.value = String(state.palette.length);
    }
    renderPaletteSwatches();
    renderQuilt();
    recordHistory(`Added Fabric ${getFabricCode(state.palette.length - 1)}`);

    const newSwatchEl = paletteGrid.querySelector(`.swatch-item[data-id="${newColor.id}"]`);
    const targetAnchor = anchorEl && document.body.contains(anchorEl) ? anchorEl : newSwatchEl;
    if (targetAnchor) {
      openSwatchPopover(newColor, targetAnchor);
    }
  }

  addColorBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    addNewFabricAndEdit();
  });

  if (snapKonaBtn) {
    snapKonaBtn.addEventListener("click", () => {
      if (!state.palette || state.palette.length === 0) return;
      let changed = 0;
      state.palette.forEach((color) => {
        if (color.patternDataUrl) return; // Keep custom/Philip Jacobs patterned fabrics intact
        let best = NAMED_FABRIC_COLORS[0];
        let bestDist = Infinity;
        for (let i = 0; i < NAMED_FABRIC_COLORS.length; i++) {
          const row = NAMED_FABRIC_COLORS[i];
          const d = colorDistanceSq(color.r, color.g, color.b, row[1], row[2], row[3]);
          if (d < bestDist) {
            bestDist = d;
            best = row;
          }
        }
        if (color.r !== best[1] || color.g !== best[2] || color.b !== best[3]) {
          color.r = best[1];
          color.g = best[2];
          color.b = best[3];
          changed++;
        }
      });
      if (changed > 0) {
        renderPaletteSwatches();
        renderQuilt();
        syncSwatchPopover();
        recordHistory("Snapped palette to Kona Solids");
      }
    });
  }

  // --- Boutique Printable PDF Pattern Booklet Export ---

  const PDF_THEME = {
    bg: [247, 248, 245], // #f7f8f5 Linen Chalk
    surface: [255, 255, 255],
    surfaceSubtle: [241, 243, 238], // #f1f3ee
    surfaceMuted: [230, 233, 226], // #e6e9e2
    ink: [16, 27, 41], // #101b29 Sumi Indigo
    textBody: [42, 54, 68],
    textMuted: [82, 96, 112], // #526070
    border: [207, 214, 204], // #cfd6cc
    borderSubtle: [226, 230, 222],
    borderStrong: [155, 167, 180], // #9ba7b4
    accent: [29, 78, 137], // #1d4e89 Puget Cobalt
    accentSoft: [234, 241, 249], // #eaf1f9
    accentBorder: [182, 204, 229], // #b6cce5
    signal: [200, 62, 43], // #c83e2b Tailor's Marking Pin
  };

  let cachedPdfFonts = null;

  async function loadPdfFonts() {
    if (cachedPdfFonts) return cachedPdfFonts;
    const files = [
      { key: "display", path: "fonts/BricolageGrotesque-ExtraBold.ttf", vfs: "BricolageGrotesque-ExtraBold.ttf", family: "Bricolage", style: "normal" },
      { key: "sansReg", path: "fonts/IBMPlexSans-Regular.ttf", vfs: "IBMPlexSans-Regular.ttf", family: "IBMPlex", style: "normal" },
      { key: "sansBold", path: "fonts/IBMPlexSans-Bold.ttf", vfs: "IBMPlexSans-Bold.ttf", family: "IBMPlex", style: "bold" },
      { key: "mono", path: "fonts/JetBrainsMono-SemiBold.ttf", vfs: "JetBrainsMono-SemiBold.ttf", family: "JetMono", style: "bold" },
    ];
    try {
      const loaded = await Promise.all(
        files.map(async (f) => {
          const resp = await fetch(f.path);
          if (!resp.ok) throw new Error(`Font fetch failed: ${f.path}`);
          const buf = await resp.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let binary = "";
          const chunk = 8192;
          for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
          }
          return { ...f, base64: btoa(binary) };
        })
      );
      cachedPdfFonts = loaded;
      return loaded;
    } catch {
      return null;
    }
  }

  let cachedBrandIconDataUrl = null;

  function loadPdfBrandIcon() {
    if (cachedBrandIconDataUrl) return Promise.resolve(cachedBrandIconDataUrl);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const size = 192;
        const r = 8;
        const c = document.createElement("canvas");
        c.width = size;
        c.height = size;
        const ctx = c.getContext("2d");
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.lineTo(size - r, 0);
        ctx.quadraticCurveTo(size, 0, size, r);
        ctx.lineTo(size, size - r);
        ctx.quadraticCurveTo(size, size, size - r, size);
        ctx.lineTo(r, size);
        ctx.quadraticCurveTo(0, size, 0, size - r);
        ctx.lineTo(0, r);
        ctx.quadraticCurveTo(0, 0, r, 0);
        ctx.closePath();
        ctx.save();
        ctx.clip();
        ctx.drawImage(img, 0, 0, size, size);
        ctx.restore();
        ctx.strokeStyle = "#101b29";
        ctx.lineWidth = 6;
        ctx.stroke();
        cachedBrandIconDataUrl = c.toDataURL("image/png");
        resolve(cachedBrandIconDataUrl);
      };
      img.onerror = () => resolve(null);
      img.src = "icon-192-v3.png";
    });
  }

  function registerPdfFonts(doc, fontList) {
    if (!fontList) {
      return { serif: "helvetica", display: "helvetica", sans: "helvetica", mono: "courier" };
    }
    fontList.forEach((f) => {
      doc.addFileToVFS(f.vfs, f.base64);
      doc.addFont(f.vfs, f.family, f.style);
      if (f.family === "Bricolage") {
        doc.addFont(f.vfs, f.family, "bold");
      }
      if (f.family === "JetMono") {
        doc.addFont(f.vfs, f.family, "normal");
      }
    });
    return { serif: "Bricolage", display: "Bricolage", sans: "IBMPlex", mono: "JetMono" };
  }

  function formatPdfMeasure(value, unit) {
    const raw = formatMeasure(value, unit);
    // Upgrade 1/4, 1/2, 3/4 to true typographic vulgar fractions (supported in Latin-1 & Jakarta)
    return raw
      .replace(/\b1\/4"/g, "\u00bc\"")
      .replace(/\b1\/2"/g, "\u00bd\"")
      .replace(/\b3\/4"/g, "\u00be\"")
      .replace(/ (\u00bc|\u00bd|\u00be)"/g, "$1\"");
  }

  function formatPdfYardage(str) {
    return str
      .replace(/\b1\/4 yd/g, "\u00bc yd")
      .replace(/\b1\/2 yd/g, "\u00bd yd")
      .replace(/\b3\/4 yd/g, "\u00be yd")
      .replace(/ (\u00bc|\u00bd|\u00be) yd/g, "$1 yd");
  }

  function calculateFatQuarterFit(solidSquareCount, hstStarterSquareCount = 0) {
    const unit = state.unit;
    const cutSize = Math.max(0.1, state.finishedSquareSize) + 2 * Math.max(0, state.seamAllowance);
    const hstCutSize = getHstCutSize();
    // Standard Fat Quarter: 18" x 21" (45 cm x 52 cm)
    const fqW = unit === "in" ? 18 : 45;
    const fqH = unit === "in" ? 21 : 52;
    const perFq = Math.floor(fqW / cutSize) * Math.floor(fqH / cutSize);
    const fqSolidPerStrip = Math.max(1, Math.floor(fqH / cutSize));
    const fqHstPerStrip = Math.max(1, Math.floor(fqH / hstCutSize));
    const solidNeed = Math.ceil(solidSquareCount * (1 + FABRIC_BUFFER));
    const hstNeed = Math.ceil(hstStarterSquareCount * (1 + FABRIC_BUFFER));
    const fqSolidStrips = solidNeed > 0 && cutSize <= fqH ? Math.ceil(solidNeed / fqSolidPerStrip) : solidNeed > 0 ? 999 : 0;
    const fqHstStrips = hstNeed > 0 && hstCutSize <= fqH ? Math.ceil(hstNeed / fqHstPerStrip) : hstNeed > 0 ? 999 : 0;
    const neededLen = fqSolidStrips * cutSize + fqHstStrips * hstCutSize;
    const fitsOneFq = solidSquareCount + hstStarterSquareCount > 0 && neededLen <= fqW;
    return { perFq, fitsOneFq, fqLabel: unit === "in" ? '18"\u00d721"' : "45\u00d752 cm" };
  }

  function detectPrecutNote(cutSize, unit) {
    if (unit !== "in") return null;
    const eps = 0.02;
    if (Math.abs(cutSize - 2.5) < eps) {
      return 'Pre-cut friendly! Your 2\u00bd" cut squares match standard 2\u00bd" Jelly Roll strips and Mini Charm Packs.';
    }
    if (Math.abs(cutSize - 5.0) < eps) {
      return 'Pre-cut friendly! Your 5" cut squares match standard 5" Charm Packs with zero sub-cutting.';
    }
    if (Math.abs(cutSize - 10.0) < eps) {
      return 'Pre-cut friendly! Your 10" cut squares match standard 10" Layer Cake squares.';
    }
    if (cutSize <= 5.0) {
      const perTen = Math.floor(10 / cutSize) * Math.floor(10 / cutSize);
      return `Stash tip: Accent colors with few squares can be cut from Fat Quarters (18"\u00d721") or 10" Layer Cake squares (${perTen} sq each).`;
    }
    return null;
  }

  function drawPressArrow(doc, x, y, width, pointRight, color = PDF_THEME.textMuted) {
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.setLineWidth(0.014);
    const x1 = x;
    const x2 = x + width;
    doc.line(x1, y, x2, y);
    const head = 0.042;
    if (pointRight) {
      doc.line(x2, y, x2 - head, y - head * 0.68);
      doc.line(x2, y, x2 - head, y + head * 0.68);
    } else {
      doc.line(x1, y, x1 + head, y - head * 0.68);
      doc.line(x1, y, x1 + head, y + head * 0.68);
    }
  }

  function drawCodeBadge(doc, fonts, x, y, w, h, code, r, g, b, patternDataUrl = null) {
    if (patternDataUrl) {
      doc.addImage(patternDataUrl, "JPEG", x, y, w, h);
      doc.setDrawColor(...PDF_THEME.borderStrong);
      doc.setLineWidth(0.008);
      doc.rect(x, y, w, h, "S");
      // High-contrast centered pill for the fabric letter code over printed fabrics
      const pillW = Math.min(w * 0.62, 0.2);
      const pillH = Math.min(h * 0.66, 0.16);
      doc.setFillColor(...PDF_THEME.ink);
      doc.roundedRect(x + (w - pillW) / 2, y + (h - pillH) / 2, pillW, pillH, 0.02, 0.02, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont(fonts.mono, "bold");
      doc.setFontSize(7.6);
      doc.text(code, x + w / 2, y + h * 0.66, { align: "center" });
      return;
    }
    doc.setFillColor(r, g, b);
    doc.setDrawColor(...PDF_THEME.borderStrong);
    doc.setLineWidth(0.008);
    doc.roundedRect(x, y, w, h, 0.02, 0.02, "FD");
    const isLight = luminance(r, g, b) > 145;
    doc.setTextColor(isLight ? PDF_THEME.ink[0] : 255, isLight ? PDF_THEME.ink[1] : 255, isLight ? PDF_THEME.ink[2] : 255);
    doc.setFont(fonts.mono, "bold");
    doc.setFontSize(8.5);
    doc.text(code, x + w / 2, y + h * 0.68, { align: "center" });
  }

  function fitSingleLine(doc, text, maxW) {
    if (doc.getTextWidth(text) <= maxW) return text;
    let trimmed = text;
    while (trimmed.length > 1 && doc.getTextWidth(trimmed + "\u2026") > maxW) {
      trimmed = trimmed.slice(0, -1);
    }
    return trimmed + "\u2026";
  }

  function drawWofCuttingDiagram(doc, fonts, x, y, w, cutMeasureStr, wofMeasureStr, sqPerStrip) {
    // Open architectural section (crisp Sumi Indigo top rule + airy whitespace)
    doc.setDrawColor(...PDF_THEME.ink);
    doc.setLineWidth(0.016);
    doc.line(x, y, x + w, y);

    doc.setFont(fonts.display, "bold");
    doc.setFontSize(12.5);
    doc.setTextColor(...PDF_THEME.ink);
    doc.text("How to Cut from Yardage", x, y + 0.24);

    // Two clean side-by-side step callouts (never wraps past edge!)
    const colGap = 0.28;
    const colW = (w - colGap) / 2;
    doc.setFont(fonts.sans, "normal");
    doc.setFontSize(8);
    const s1Lines = doc.splitTextToSize(
      `Cut ${cutMeasureStr} strips across the full ${wofMeasureStr} Width of Fabric (selvage to selvage).`,
      colW - 0.26
    );
    const s2Lines = doc.splitTextToSize(
      `Trim selvages, then sub-cut each strip into ${sqPerStrip} precision ${cutMeasureStr} \u00d7 ${cutMeasureStr} squares.`,
      colW - 0.26
    );
    const stepsH = Math.max(s1Lines.length, s2Lines.length) * 0.16;

    // Step 1
    doc.setFont(fonts.mono, "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_THEME.accent);
    doc.text("01", x, y + 0.44);
    doc.setFont(fonts.sans, "normal");
    doc.setFontSize(8);
    doc.setTextColor(...PDF_THEME.textBody);
    doc.text(s1Lines, x + 0.24, y + 0.44);

    // Step 2
    const c2X = x + colW + colGap;
    doc.setFont(fonts.mono, "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_THEME.accent);
    doc.text("02", c2X, y + 0.44);
    doc.setFont(fonts.sans, "normal");
    doc.setFontSize(8);
    doc.setTextColor(...PDF_THEME.textBody);
    doc.text(s2Lines, c2X + 0.24, y + 0.44);

    // Proportional horizontal fabric strip diagram
    const sx = x + 0.04;
    const sy = y + 0.48 + stepsH + 0.06;
    const sw = w - 0.08;
    const sh = 0.44;
    const selvW = 0.24;

    // Left selvage
    doc.setFillColor(...PDF_THEME.surfaceMuted);
    doc.setDrawColor(...PDF_THEME.borderStrong);
    doc.setLineWidth(0.008);
    doc.rect(sx, sy, selvW, sh, "FD");

    // Usable strip divided into sub-cut squares
    const usableW = sw - selvW * 2;
    const numBoxes = Math.min(12, Math.max(6, sqPerStrip));
    const boxW = usableW / numBoxes;
    for (let i = 0; i < numBoxes; i++) {
      const bx = sx + selvW + i * boxW;
      doc.setFillColor(...(i === 0 ? PDF_THEME.accentSoft : PDF_THEME.bg));
      doc.setDrawColor(...PDF_THEME.accent);
      doc.setLineWidth(0.008);
      doc.rect(bx, sy, boxW, sh, "FD");
    }

    // Right selvage
    doc.setFillColor(...PDF_THEME.surfaceMuted);
    doc.setDrawColor(...PDF_THEME.borderStrong);
    doc.rect(sx + sw - selvW, sy, selvW, sh, "FD");

    // Dashed Tailor's Marking Pin rotary cut marks on first square
    doc.setDrawColor(...PDF_THEME.signal);
    doc.setLineWidth(0.012);
    doc.setLineDashPattern([0.04, 0.03], 0);
    doc.line(sx + selvW, sy - 0.06, sx + selvW, sy + sh + 0.06);
    doc.line(sx + selvW + boxW, sy - 0.06, sx + selvW + boxW, sy + sh + 0.06);
    doc.setLineDashPattern([], 0);

    // Crisp dimension label
    doc.setFont(fonts.mono, "bold");
    doc.setFontSize(7.2);
    doc.setTextColor(...PDF_THEME.accent);
    doc.text(cutMeasureStr, sx + selvW + boxW / 2, sy + sh / 2 + 0.035, { align: "center" });

    // Bracket line beneath usable WOF
    const brY = sy + sh + 0.1;
    doc.setDrawColor(...PDF_THEME.borderStrong);
    doc.setLineWidth(0.007);
    doc.line(sx + selvW, brY, sx + sw - selvW, brY);
    doc.line(sx + selvW, brY - 0.03, sx + selvW, brY + 0.03);
    doc.line(sx + sw - selvW, brY - 0.03, sx + sw - selvW, brY + 0.03);

    doc.setFont(fonts.sans, "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(...PDF_THEME.textMuted);
    doc.text("Selvage", sx + selvW / 2, brY + 0.13, { align: "center" });
    doc.text(`Usable Width of Fabric (${wofMeasureStr}) \u2014 ${sqPerStrip} squares per strip`, sx + sw / 2, brY + 0.13, { align: "center" });
    doc.text("Selvage", sx + sw - selvW / 2, brY + 0.13, { align: "center" });

    return brY + 0.24 - y;
  }

  function drawNestingDiagram(doc, fonts, x, y, w, h) {
    doc.setFillColor(...PDF_THEME.bg);
    doc.setDrawColor(...PDF_THEME.ink);
    doc.setLineWidth(0.011);
    doc.roundedRect(x, y, w, h, 0.02, 0.02, "FD");

    doc.setFont(fonts.sans, "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(...PDF_THEME.ink);
    doc.text("Nesting Seams", x + w / 2, y + 0.2, { align: "center" });

    // Top row (Odd -> pressed LEFT in Puget Cobalt)
    const midX = x + w / 2;
    const r1Y = y + 0.42;
    doc.setDrawColor(...PDF_THEME.accent);
    doc.setLineWidth(0.022);
    doc.line(x + 0.22, r1Y, midX - 0.02, r1Y);
    doc.line(midX + 0.02, r1Y, x + w - 0.22, r1Y);
    // Seam allowance folded left
    doc.line(midX, r1Y, midX - 0.2, r1Y + 0.09);
    drawPressArrow(doc, x + 0.24, r1Y - 0.09, 0.26, false, PDF_THEME.accent);
    doc.setFont(fonts.sans, "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(...PDF_THEME.accent);
    doc.text("Odd row (press L)", x + w - 0.22, r1Y - 0.06, { align: "right" });

    // Bottom row (Even -> pressed RIGHT in Marking Pin signal red)
    const r2Y = y + 0.72;
    doc.setDrawColor(...PDF_THEME.signal);
    doc.setLineWidth(0.022);
    doc.line(x + 0.22, r2Y, midX - 0.02, r2Y);
    doc.line(midX + 0.02, r2Y, x + w - 0.22, r2Y);
    // Seam allowance folded right
    doc.line(midX, r2Y, midX + 0.2, r2Y - 0.09);
    drawPressArrow(doc, x + w - 0.5, r2Y + 0.11, 0.26, true, PDF_THEME.signal);
    doc.setTextColor(...PDF_THEME.signal);
    doc.text("Even row (press R)", x + 0.22, r2Y + 0.14);

    doc.setFont(fonts.sans, "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(...PDF_THEME.textMuted);
    doc.text("Opposing folds lock corners flat", midX, y + h - 0.08, { align: "center" });
  }

  function drawKeyMapLocator(doc, fonts, x, y, maxW, maxH, colChunks, rowChunks, activeCc, activeRc, sectionNum) {
    const aspect = (state.cols || 1) / (state.rows || 1);
    let w = maxW;
    let h = w / aspect;
    if (h > maxH) {
      h = maxH;
      w = h * aspect;
    }
    const ox = x + (maxW - w);
    const oy = y + (maxH - h) / 2;
    const cw = w / colChunks;
    const ch = h / rowChunks;

    for (let r = 0; r < rowChunks; r++) {
      for (let c = 0; c < colChunks; c++) {
        const isCurrent = r === activeRc && c === activeCc;
        doc.setFillColor(...(isCurrent ? PDF_THEME.accent : PDF_THEME.surfaceMuted));
        doc.setDrawColor(...PDF_THEME.borderStrong);
        doc.setLineWidth(0.008);
        doc.rect(ox + c * cw, oy + r * ch, cw, ch, "FD");
        if (isCurrent) {
          doc.setFont(fonts.mono, "bold");
          doc.setFontSize(Math.min(7.5, Math.max(5, Math.min(cw, ch) * 32)));
          doc.setTextColor(255, 255, 255);
          doc.text(String(sectionNum), ox + (c + 0.5) * cw, oy + (r + 0.65) * ch, { align: "center" });
        }
      }
    }
    doc.setDrawColor(...PDF_THEME.ink);
    doc.setLineWidth(0.014);
    doc.rect(ox, oy, w, h, "S");
  }

  function buildMockupDataUrl({ grayscale = false } = {}) {
    const cols = state.cols;
    const rows = state.rows;
    const maxDim = grayscale ? 420 : 960;
    const { cellW, cellH } = getCanvasUnitPixels(cols, rows, maxDim);
    const sq = Math.min(cellW, cellH);
    const fp = computeFramePixels(cols, rows, cellW, cellH);
    const off = document.createElement("canvas");
    off.width = fp.totalW;
    off.height = fp.totalH;
    const ctx = off.getContext("2d");

    drawFramedQuiltToContext(ctx, cols, rows, cellW, cellH, {
      grayscale,
      showSeams: sq >= 6,
    });

    return {
      dataUrl: off.toDataURL("image/png"),
      width: off.width,
      height: off.height,
    };
  }

  async function exportPdfPattern() {
    if (!state.image || state.palette.length === 0 || state.gridAssignments.length === 0) return;

    if (!window.jspdf || !window.jspdf.jsPDF) {
      alert("PDF export library is still loading or unavailable offline. Please check your connection and try again.");
      return;
    }

    exportPdfBtn.disabled = true;
    const originalBtnHtml = exportPdfBtn.innerHTML;
    exportPdfBtn.textContent = "Preparing Booklet...";

    try {
      const [fontData, brandIconDataUrl] = await Promise.all([loadPdfFonts(), loadPdfBrandIcon()]);
      const { jsPDF } = window.jspdf;
      const isA4 = pageSizeSelect.value === "a4";
      const layoutCfg = getLayoutConfig();
      const isStaggeredLayout = layoutCfg.stagger !== "none";
      const unitAspect = layoutCfg.aspect || 1.0;
      const assemblyMode = assemblyModeSelect ? assemblyModeSelect.value : "rows";
      const isBlockMode = !isStaggeredLayout && assemblyMode === "blocks";
      const rulerSpec = computeQuiltingRulerSpec();
      const hasRulerGuides = !rulerSpec.isNone;
      const blockCols = Math.max(1, rulerSpec.blockCols || 8);
      const blockRows = Math.max(1, rulerSpec.blockRows || 8);
      const blockDimsLabel = `${blockCols}\u00d7${blockRows}`;
      const rulerUnfinStr = hasRulerGuides
        ? rulerSpec.isSquareUnit
          ? formatPdfMeasure(rulerSpec.unfinW, state.unit)
          : `${formatPdfMeasure(rulerSpec.unfinW, state.unit)} \u00d7 ${formatPdfMeasure(rulerSpec.unfinH, state.unit)}`
        : "";
      const rulerFinStr = hasRulerGuides
        ? rulerSpec.isSquareUnit
          ? formatPdfMeasure(rulerSpec.finW, state.unit)
          : `${formatPdfMeasure(rulerSpec.finW, state.unit)} \u00d7 ${formatPdfMeasure(rulerSpec.finH, state.unit)}`
        : "";

      const doc = new jsPDF({ orientation: "portrait", unit: "in", format: isA4 ? "a4" : "letter" });
      doc.setLineHeightFactor(1.42);
      const fonts = registerPdfFonts(doc, fontData);

      const pageW = isA4 ? 8.27 : 8.5;
      const pageH = isA4 ? 11.69 : 11.0;
      const margin = 0.55;
      const contentW = pageW - margin * 2;

      const unit = state.unit;
      const cols = state.cols;
      const rows = state.rows;
      const finished = Math.max(0.1, state.finishedSquareSize);
      const seam = Math.max(0, state.seamAllowance);
      const uDimsPdf = getUnitFinishedDims(finished, state.gridLayout);
      const cutSize = finished + 2 * seam;
      const hstCutSize = getHstCutSize();
      const hasHsts = !isStaggeredLayout && state.hstEnabled && state.hstCount > 0;
      const totalPiecesPdf = isStaggeredLayout && state.layoutCells ? state.layoutCells.length : cols * rows;
      const solidCellsTotal = Math.max(0, totalPiecesPdf - (hasHsts ? state.hstCount : 0));
      const quiltW = cols * uDimsPdf.w;
      const quiltH = rows * uDimsPdf.h;
      const wof = getUsableWof(unit);

      const title = getCurrentProjectTitle();

      // Build active color list (skipping any palette colors with 0 assigned pieces)
      const activeColors = state.palette
        .map((color, idx) => {
          const count = state.usageCounts[idx] || 0;
          const solidCount = state.solidCounts[idx] || 0;
          const hstHalves = state.hstHalfCounts[idx] || 0;
          const hstStarters = state.hstStarterCounts[idx] || 0;
          const match = color.patternDataUrl
            ? {
                name: getFabricDisplayName(color),
                konaName: `${getFabricDisplayName(color)} (Print)`,
                bellaName: "Custom Fabric Print",
              }
            : getFabricCatalogMatch(color.r, color.g, color.b);
          const fq = calculateFatQuarterFit(solidCount, hstStarters);
          return {
            index: idx,
            code: getFabricCode(idx),
            name: match.name,
            match,
            patternDataUrl: color.patternDataUrl || null,
            fq,
            hex: rgbToHex(color.r, color.g, color.b).toUpperCase(),
            r: color.r,
            g: color.g,
            b: color.b,
            count,
            solidCount,
            hstHalves,
            hstStarters,
            fabric: calculateColorFabric(solidCount, hstStarters),
          };
        })
        .filter((c) => c.count > 0);

      // Map palette index -> stable fabric letter (A, B, C...) matching the UI swatches
      const codeByPaletteIndex = new Map();
      state.palette.forEach((_, idx) => {
        codeByPaletteIndex.set(idx, getFabricCode(idx));
      });

      const drawRunningHeader = (sectionNumStr, sectionLabel) => {
        doc.setFillColor(...PDF_THEME.accentSoft);
        doc.setDrawColor(...PDF_THEME.accentBorder);
        doc.setLineWidth(0.008);
        doc.roundedRect(margin, 0.42, 2.38, 0.24, 0.02, 0.02, "FD");

        doc.setFont(fonts.mono, "bold");
        doc.setFontSize(7.2);
        doc.setTextColor(...PDF_THEME.accent);
        doc.text(`${sectionNumStr} / ${sectionLabel}`, margin + 0.1, 0.58);

        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(7.8);
        doc.setTextColor(...PDF_THEME.textMuted);
        doc.text(fitSingleLine(doc, title, contentW - 2.55), pageW - margin, 0.58, { align: "right" });

        doc.setDrawColor(...PDF_THEME.ink);
        doc.setLineWidth(0.012);
        doc.line(margin, 0.74, pageW - margin, 0.74);
      };

      const sectionPages = {
        cutting: 2,
        shopping: 3,
        map: 4,
        assembly: 5,
        tags: 6,
      };

      // ================= PAGE 1: STUDIO WORKBENCH COVER =================
      doc.setFillColor(...PDF_THEME.bg);
      doc.rect(0, 0, pageW, 1.95, "F");
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.022);
      doc.line(0, 1.95, pageW, 1.95);

      // Patchwork quilt-star brand icon on cover
      const embX = margin;
      const embY = 0.44;
      const embSize = 0.44;
      if (brandIconDataUrl) {
        doc.addImage(brandIconDataUrl, "PNG", embX, embY, embSize, embSize);
      }

      const eyebrowX = brandIconDataUrl ? embX + embSize + 0.14 : embX;
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(8.4);
      doc.setTextColor(...PDF_THEME.accent);
      doc.text("Miriam's Quiltcaster / Custom Pixel Quilt Pattern", eyebrowX, 0.7);

      // Bold Bricolage Grotesque Title
      doc.setFont(fonts.display, "bold");
      doc.setFontSize(25);
      doc.setTextColor(...PDF_THEME.ink);
      const titleLines = doc.splitTextToSize(title, contentW);
      doc.text(titleLines[0], margin, 1.18);

      doc.setFont(fonts.sans, "normal");
      doc.setFontSize(9.8);
      doc.setTextColor(...PDF_THEME.textMuted);
      const unitsSummary = hasHsts
        ? `${solidCellsTotal.toLocaleString()} Squares + ${state.hstCount.toLocaleString()} HSTs`
        : `${(cols * rows).toLocaleString()} Squares`;
      const subSummary = `Finished Quilt: ${formatPdfMeasure(quiltW, unit)} \u00d7 ${formatPdfMeasure(quiltH, unit)}   /   ${unitsSummary}   /   ${activeColors.length} Solid Fabrics`;
      doc.text(fitSingleLine(doc, subSummary, contentW), margin, 1.48);

      // Puget Cobalt registration accent rule
      doc.setDrawColor(...PDF_THEME.accent);
      doc.setLineWidth(0.028);
      doc.line(margin, 1.66, margin + 0.9, 1.66);

      // Clean 6-stat specification ribbon
      const specY = 2.15;
      const specH = 0.96;
      doc.setFillColor(...PDF_THEME.surface);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.012);
      doc.roundedRect(margin, specY, contentW, specH, 0.02, 0.02, "FD");

      const coverStats = [
        ["Finished quilt", `${formatPdfMeasure(quiltW, unit)} \u00d7 ${formatPdfMeasure(quiltH, unit)}`],
        ["Grid dimensions", `${cols} cols \u00d7 ${rows} rows`],
        ["Finished unit", `${formatPdfMeasure(finished, unit)} \u00d7 ${formatPdfMeasure(finished, unit)}`],
        [
          hasHsts ? "Cut sizes (sq / HST)" : "Cut square size",
          hasHsts
            ? `${formatPdfMeasure(cutSize, unit)} sq, ${formatPdfMeasure(hstCutSize, unit)} HST`
            : `${formatPdfMeasure(cutSize, unit)} \u00d7 ${formatPdfMeasure(cutSize, unit)}`,
        ],
        ["Seam allowance", formatPdfMeasure(seam, unit)],
        [
          hasRulerGuides ? "Assembly & ruler" : "Assembly style",
          isBlockMode
            ? hasRulerGuides
              ? `${blockDimsLabel} Blocks (${rulerSpec.rulerLabel} ruler)`
              : `${blockDimsLabel} Sub-Blocks`
            : hasRulerGuides
              ? `Rows (${rulerSpec.rulerLabel} ruler)`
              : "Row-by-Row",
        ],
      ];

      const specColW = contentW / 3;
      coverStats.forEach(([lbl, val], idx) => {
        const c = idx % 3;
        const r = Math.floor(idx / 3);
        const sx = margin + 0.18 + c * specColW;
        const sy = specY + 0.25 + r * 0.44;
        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(7.2);
        doc.setTextColor(...PDF_THEME.textMuted);
        doc.text(lbl, sx, sy);
        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(9.8);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(fitSingleLine(doc, val, specColW - 0.26), sx, sy + 0.17);
      });

      // Spacious Gallery-Framed Hero Mockup
      const mockup = buildMockupDataUrl({ grayscale: false });
      const grayMockup = buildMockupDataUrl({ grayscale: true });
      const bottomStripH = 1.65;
      const heroTop = specY + specH + 0.28;
      const heroAvailH = pageH - heroTop - bottomStripH - 0.72;
      const heroAvailW = contentW - 0.2;
      const imgAspect = mockup.width / mockup.height;
      let drawW = heroAvailW;
      let drawH = drawW / imgAspect;
      if (drawH > heroAvailH) {
        drawH = heroAvailH;
        drawW = drawH * imgAspect;
      }
      const imgX = margin + (contentW - drawW) / 2;
      const imgY = heroTop + (heroAvailH - drawH) / 2;

      // Crisp Sumi Indigo gallery mat frame
      doc.setFillColor(...PDF_THEME.surface);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.016);
      doc.roundedRect(imgX - 0.1, imgY - 0.1, drawW + 0.2, drawH + 0.2, 0.02, 0.02, "FD");
      doc.addImage(mockup.dataUrl, "PNG", imgX, imgY, drawW, drawH);

      // Bottom Cover Strip: Left = Grayscale Value Check | Right = Clickable Table of Contents
      const stripY = pageH - 0.55 - bottomStripH;
      const valCardW = 2.65;
      doc.setFillColor(...PDF_THEME.bg);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.012);
      doc.roundedRect(margin, stripY, valCardW, bottomStripH, 0.02, 0.02, "FD");

      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(7.8);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text("Value & Contrast Check", margin + 0.14, stripY + 0.22);

      // Fit grayscale thumbnail inside value card
      const gMaxW = 1.15;
      const gMaxH = bottomStripH - 0.42;
      let gw = gMaxW;
      let gh = gw / imgAspect;
      if (gh > gMaxH) {
        gh = gMaxH;
        gw = gh * imgAspect;
      }
      doc.setDrawColor(...PDF_THEME.borderStrong);
      doc.setLineWidth(0.008);
      doc.rect(margin + 0.14, stripY + 0.32, gw, gh, "S");
      doc.addImage(grayMockup.dataUrl, "PNG", margin + 0.14, stripY + 0.32, gw, gh);

      doc.setFont(fonts.sans, "normal");
      doc.setFontSize(7.2);
      doc.setTextColor(...PDF_THEME.textMuted);
      const valNotes = doc.splitTextToSize(
        "Viewing your quilt in grayscale confirms light/dark value contrast when swapping fabrics.",
        valCardW - gw - 0.36
      );
      doc.text(valNotes, margin + gw + 0.24, stripY + 0.45);

      // Right card placeholder coords for Interactive TOC (filled once exact page numbers are known)
      const tocX = margin + valCardW + 0.2;
      const tocW = contentW - valCardW - 0.2;
      doc.setFillColor(...PDF_THEME.surface);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.012);
      doc.roundedRect(tocX, stripY, tocW, bottomStripH, 0.02, 0.02, "FD");

      // ================= PAGE 2: 01 / MATERIALS, CUTTING & SCALE CHECK =================
      doc.addPage();
      sectionPages.cutting = doc.getNumberOfPages();
      let curY = 1.05;

      const drawCuttingPageHeader = (isCont) => {
        drawRunningHeader("01", "Materials & Cutting");
        doc.setFont(fonts.display, "bold");
        doc.setFontSize(18);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(
          isCont ? "Materials & WOF Cutting Chart (cont.)" : "Fabric Requirements & Cutting Chart",
          margin,
          curY
        );
        curY += 0.22;

        if (!isCont) {
          doc.setFont(fonts.sans, "normal");
          doc.setFontSize(8.6);
          doc.setTextColor(...PDF_THEME.textMuted);
          const cutIntroLines = doc.splitTextToSize(
            hasHsts
              ? `Cut ${formatPdfMeasure(cutSize, unit)} solid squares and ${formatPdfMeasure(hstCutSize, unit)} HST starter squares (2-at-a-time method: pair 2 starter squares RST, draw diagonal, sew ${formatPdfMeasure(seam, unit)} on both sides, cut on line & square up to ${formatPdfMeasure(cutSize, unit)}). Includes +10% buffer on ${formatPdfMeasure(wof, unit)} WOF.`
              : `Cut ${formatPdfMeasure(cutSize, unit)} \u00d7 ${formatPdfMeasure(cutSize, unit)} squares (includes ${formatPdfMeasure(seam, unit)} seam allowance). Yardage includes +10% safety buffer on ${formatPdfMeasure(wof, unit)} WOF.`,
            contentW
          );
          doc.text(cutIntroLines, margin, curY);
          curY += cutIntroLines.length * 0.15 + 0.06;

          const precutMsg = detectPrecutNote(cutSize, unit);
          if (precutMsg) {
            doc.setFont(fonts.sans, "bold");
            doc.setFontSize(7.8);
            const precutLines = doc.splitTextToSize(precutMsg, contentW - 0.24);
            const bannerH = precutLines.length * 0.145 + 0.13;
            doc.setFillColor(...PDF_THEME.accentSoft);
            doc.setDrawColor(...PDF_THEME.accentBorder);
            doc.setLineWidth(0.008);
            doc.roundedRect(margin, curY, contentW, bannerH, 0.02, 0.02, "FD");
            doc.setTextColor(...PDF_THEME.accent);
            doc.text(precutLines, margin + 0.12, curY + 0.17);
            curY += bannerH + 0.09;
          } else {
            curY += 0.06;
          }
        } else {
          curY += 0.1;
        }

        // Crisp Selvage Mist table header with Sumi Indigo bottom rule
        doc.setFillColor(...PDF_THEME.surfaceMuted);
        doc.rect(margin, curY, contentW, 0.28, "F");
        doc.setDrawColor(...PDF_THEME.ink);
        doc.setLineWidth(0.016);
        doc.line(margin, curY + 0.28, margin + contentW, curY + 0.28);
        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text("Code", margin + 0.08, curY + 0.18);
        doc.text("Swatch", margin + 0.58, curY + 0.18);
        doc.text("Tape fabric", margin + 1.14, curY + 0.18);
        doc.text("Color name", margin + 2.12, curY + 0.18);
        doc.text(hasHsts ? "Cut pieces" : "Squares", margin + 3.75, curY + 0.18, { align: "right" });
        doc.text(hasHsts ? "WOF cutting strips" : `Cutting (${formatPdfMeasure(cutSize, unit)} strips)`, margin + 3.92, curY + 0.18);
        doc.text("Need", margin + contentW - 0.1, curY + 0.18, { align: "right" });
        curY += 0.31;
      };

      drawCuttingPageHeader(false);

      const cutRowH = 0.42;
      activeColors.forEach((c, idx) => {
        if (curY + cutRowH > pageH - 0.7) {
          doc.addPage();
          curY = 1.05;
          drawCuttingPageHeader(true);
        }

        if (idx % 2 === 1) {
          doc.setFillColor(...PDF_THEME.bg);
          doc.rect(margin, curY, contentW, cutRowH, "F");
        }

        drawCodeBadge(doc, fonts, margin + 0.08, curY + 0.09, 0.36, 0.24, c.code, c.r, c.g, c.b, c.patternDataUrl);

        doc.setFillColor(c.r, c.g, c.b);
        doc.setDrawColor(...PDF_THEME.borderStrong);
        doc.setLineWidth(0.008);
        doc.roundedRect(margin + 0.58, curY + 0.08, 0.42, 0.26, 0.02, 0.02, "FD");

        doc.setDrawColor(...PDF_THEME.borderStrong);
        doc.setLineDashPattern([0.04, 0.03], 0);
        doc.roundedRect(margin + 1.14, curY + 0.06, 0.84, 0.3, 0.02, 0.02, "S");
        doc.setLineDashPattern([], 0);

        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(8.8);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(fitSingleLine(doc, c.name, 1.04), margin + 2.12, curY + 0.25);

        doc.setFont(fonts.mono, "bold");
        doc.setFontSize(hasHsts && c.hstStarters > 0 ? 7.6 : 8.6);
        const piecesTxt =
          hasHsts && c.hstStarters > 0 && c.solidCount > 0
            ? `${c.solidCount}sq+${c.hstStarters}H`
            : hasHsts && c.hstStarters > 0
              ? `${c.hstStarters} HST`
              : String(c.solidCount);
        doc.text(piecesTxt, margin + 3.75, curY + 0.25, { align: "right" });

        const cutColMaxW = contentW - 4.72;
        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(8.0);
        doc.setTextColor(...PDF_THEME.textBody);
        let stripTxt;
        if (c.hstStarters > 0 && c.solidCount > 0) {
          stripTxt = `${c.fabric.strips}\u00d7${formatPdfMeasure(cutSize, unit)} + ${c.fabric.hstStrips}\u00d7${formatPdfMeasure(hstCutSize, unit)} WOF`;
        } else if (c.hstStarters > 0) {
          stripTxt = `${c.fabric.hstStrips}\u00d7${formatPdfMeasure(hstCutSize, unit)} HST strip${c.fabric.hstStrips === 1 ? "" : "s"} (${c.fabric.hstSquaresPerStrip}/strip)`;
        } else {
          stripTxt = `${c.fabric.strips} WOF strip${c.fabric.strips === 1 ? "" : "s"} (${c.fabric.squaresPerStrip}/strip)`;
        }
        doc.text(fitSingleLine(doc, stripTxt, cutColMaxW), margin + 3.92, curY + 0.2);
        if (c.fq.fitsOneFq) {
          doc.setFont(fonts.sans, "bold");
          doc.setFontSize(6.9);
          doc.setTextColor(...PDF_THEME.accent);
          doc.text(fitSingleLine(doc, `or 1 Fat Quarter (${c.fq.fqLabel}, yields ${c.fq.perFq})`, cutColMaxW), margin + 3.92, curY + 0.34);
        }

        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(8.8);
        doc.setTextColor(...PDF_THEME.accent);
        doc.text(formatPdfYardage(c.fabric.formatted), margin + contentW - 0.1, curY + 0.25, { align: "right" });

        doc.setDrawColor(...PDF_THEME.border);
        doc.setLineWidth(0.006);
        doc.line(margin, curY + cutRowH, margin + contentW, curY + cutRowH);
        curY += cutRowH;
      });

      // Backing & Binding + Full-Width WOF Strip Diagram + Full-Width 1:1 Cut Template Card
      const extras = calculateBackingAndBinding();
      const sampleSqPerStrip = Math.max(1, Math.floor(wof / cutSize));

      // 1) Editorial 2-column Finishing Fabrics strip
      const finishStripH = 0.62;
      if (curY + finishStripH + 0.16 > pageH - 0.65) {
        doc.addPage();
        drawRunningHeader("01", "Materials & Cutting");
        curY = 1.0;
      } else {
        curY += 0.18;
      }

      doc.setFillColor(...PDF_THEME.surfaceSubtle);
      doc.rect(margin, curY, contentW, finishStripH, "F");
      doc.setDrawColor(...PDF_THEME.borderStrong);
      doc.setLineWidth(0.008);
      doc.line(margin, curY, margin + contentW, curY);
      doc.line(margin, curY + finishStripH, margin + contentW, curY + finishStripH);

      const halfW = contentW / 2;
      doc.line(margin + halfW, curY + 0.1, margin + halfW, curY + finishStripH - 0.1);

      // Left column: Binding
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(7.4);
      doc.setTextColor(...PDF_THEME.textMuted);
      doc.text("Binding fabric", margin + 0.14, curY + 0.2);
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(9.2);
      doc.setTextColor(...PDF_THEME.accent);
      doc.text(formatPdfYardage(extras.bindingAmount), margin + 0.14, curY + 0.41);
      doc.setFont(fonts.sans, "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(...PDF_THEME.textBody);
      doc.text(
        `${extras.bindingStrips} strips at ${formatPdfMeasure(extras.bindingStripW, unit)} wide`,
        margin + 0.92,
        curY + 0.41
      );

      // Right column: Backing
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(7.4);
      doc.setTextColor(...PDF_THEME.textMuted);
      doc.text("Backing fabric", margin + halfW + 0.16, curY + 0.2);
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(9.2);
      doc.setTextColor(...PDF_THEME.accent);
      doc.text(formatPdfYardage(extras.backingAmount), margin + halfW + 0.16, curY + 0.41);
      doc.setFont(fonts.sans, "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(...PDF_THEME.textBody);
      doc.text(
        `${extras.backingPanels} WOF panel${extras.backingPanels === 1 ? "" : "s"} (+${unit === "in" ? '8"' : "20 cm"} margin)`,
        margin + halfW + 0.96,
        curY + 0.41
      );
      curY += finishStripH + 0.24;

      // 2) Open Editorial WOF Strip-Cutting Guide
      const estWofH = 1.5;
      if (curY + estWofH > pageH - 0.65) {
        doc.addPage();
        drawRunningHeader("01", "Materials & Cutting");
        curY = 1.0;
      }
      const actualWofH = drawWofCuttingDiagram(
        doc,
        fonts,
        margin,
        curY,
        contentW,
        formatPdfMeasure(cutSize, unit),
        formatPdfMeasure(wof, unit),
        sampleSqPerStrip
      );
      curY += actualWofH + 0.2;

      // 3) Architectural 1:1 Cut-Square Template & Printer Scale Check (open editorial layout)
      const cutSizeIn = unit === "in" ? cutSize : cutSize / 2.54;
      const finishedIn = unit === "in" ? finished : finished / 2.54;
      const useCutSquare = cutSizeIn <= 3.5;
      const fallbackSize = unit === "in" ? 1 : 2 / 2.54;
      const tsSize = useCutSquare ? cutSizeIn : fallbackSize;
      const tsSectionH = Math.max(1.55, tsSize + 0.45);

      if (curY + tsSectionH > pageH - 0.65) {
        doc.addPage();
        drawRunningHeader("01", "Materials & Cutting");
        curY = 1.0;
      }

      // Clean top divider
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.016);
      doc.line(margin, curY, margin + contentW, curY);

      const sqX = margin + 0.04;
      const sqY = curY + 0.38;

      // Architectural top dimension bracket above the square
      const tsExpected = useCutSquare
        ? `${formatPdfMeasure(cutSize, unit)}`
        : unit === "in" ? '1"' : "2 cm";
      const dimY = sqY - 0.1;
      doc.setDrawColor(...PDF_THEME.borderStrong);
      doc.setLineWidth(0.007);
      doc.line(sqX, dimY, sqX + tsSize, dimY);
      doc.line(sqX, dimY - 0.035, sqX, dimY + 0.035);
      doc.line(sqX + tsSize, dimY - 0.035, sqX + tsSize, dimY + 0.035);
      doc.setFont(fonts.mono, "bold");
      doc.setFontSize(7.2);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text(
        useCutSquare ? `${tsExpected} cut` : `${tsExpected} scale check`,
        sqX + tsSize / 2,
        dimY - 0.05,
        { align: "center" }
      );

      // Outer solid cut square (crisp Sumi Indigo stroke)
      doc.setFillColor(...PDF_THEME.surface);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.016);
      doc.rect(sqX, sqY, tsSize, tsSize, "FD");

      // Inner finished square shaded softly in Linen Chalk with dashed Marking Pin seam line
      if (useCutSquare && seam > 0) {
        const inset = (cutSizeIn - finishedIn) / 2;
        doc.setFillColor(...PDF_THEME.bg);
        doc.setDrawColor(...PDF_THEME.signal);
        doc.setLineWidth(0.01);
        doc.setLineDashPattern([0.05, 0.035], 0);
        doc.rect(sqX + inset, sqY + inset, finishedIn, finishedIn, "FD");
        doc.setLineDashPattern([], 0);
      }

      // Clean centered spec inside the square
      const sqMidX = sqX + tsSize / 2;
      const sqMidY = sqY + tsSize / 2;
      if (useCutSquare && tsSize >= 1.6) {
        doc.setFont(fonts.display, "bold");
        doc.setFontSize(11.5);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(`${formatPdfMeasure(finished, unit)} finished`, sqMidX, sqMidY - 0.02, { align: "center" });
        doc.setFont(fonts.mono, "bold");
        doc.setFontSize(7.2);
        doc.setTextColor(...PDF_THEME.signal);
        doc.text(`${formatPdfMeasure(seam, unit)} seam allowance`, sqMidX, sqMidY + 0.16, { align: "center" });
      } else {
        doc.setFont(fonts.mono, "bold");
        doc.setFontSize(8);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(tsExpected, sqMidX, sqMidY + 0.03, { align: "center" });
      }

      // Right side: Bold Bricolage heading + verification checklist
      const noteX = sqX + tsSize + 0.36;
      const noteW = margin + contentW - noteX;
      let ny = curY + 0.32;

      doc.setFont(fonts.display, "bold");
      doc.setFontSize(13.5);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text(
        useCutSquare ? "1:1 Cut Template & Scale Check" : "Printer Scale Verification",
        noteX,
        ny
      );
      ny += 0.22;

      doc.setFont(fonts.sans, "normal");
      doc.setFontSize(8.4);
      doc.setTextColor(...PDF_THEME.textBody);
      const introCopy = doc.splitTextToSize(
        useCutSquare
          ? `This diagram is drawn at exact 1:1 scale so you can verify your printer settings with a quilting ruler—or trace it as a quick cutting template.`
          : `Verify your printer scale with a ruler before cutting fabric so all pattern proportions remain accurate.`,
        noteW
      );
      doc.text(introCopy, noteX, ny);
      ny += introCopy.length * 0.175 + 0.14;

      const checks = [
        `Print at 100% / "Actual Size" (turn OFF "Fit to Page") on ${isA4 ? "A4" : "US Letter"} paper.`,
        useCutSquare
          ? `Solid outer border must measure exactly ${tsExpected} \u00d7 ${tsExpected}.`
          : `Square must measure exactly ${tsExpected} \u00d7 ${tsExpected}.`,
        useCutSquare
          ? `Dashed red inner box shows the ${formatPdfMeasure(finished, unit)} finished square (${formatPdfMeasure(seam, unit)} seam margin).`
          : `Pre-wash and press fabrics before rotary cutting if you normally do.`,
        ...(hasRulerGuides
          ? [`Active Quilting Ruler (${rulerSpec.rulerLabel}): work in ${blockDimsLabel} unit sections (${rulerUnfinStr} unfinished / ${rulerFinStr} finished).`]
          : []),
      ];

      checks.forEach((item) => {
        const lines = doc.splitTextToSize(item, noteW - 0.24);
        doc.setDrawColor(...PDF_THEME.borderStrong);
        doc.setLineWidth(0.01);
        doc.roundedRect(noteX, ny - 0.09, 0.12, 0.12, 0.015, 0.015, "S");
        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(8.2);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(lines, noteX + 0.2, ny);
        ny += lines.length * 0.17 + 0.09;
      });

      // ================= PAGE 3: 02 / FABRIC SHOPPING LIST & BUDGET =================
      doc.addPage();
      sectionPages.shopping = doc.getNumberOfPages();
      let shopY = 1.05;

      const PRICE_FQS = 7.48;
      const PRICE_HANCOCKS = 7.98;
      const PRICE_MSQC = 8.48;
      const AVG_PRICE_YD = 7.98;
      const PRICE_FQ = 3.5; // Typical solid Fat Quarter price

      const getSmartShoppingOption = (c) => {
        const rawYards =
          unit === "in"
            ? (c.fabric.length * (1 + FABRIC_BUFFER)) / 36
            : (c.fabric.length * (1 + FABRIC_BUFFER)) / 91.44;
        const yds = Math.max(0.25, Math.ceil(rawYards * 8) / 8);
        const ydCostAvg = yds * AVG_PRICE_YD;
        // Recommend 1 Fat Quarter when it fits with +10% buffer and costs less than yardage (or saves leftover waste)
        if (c.fq.fitsOneFq && PRICE_FQ <= ydCostAvg + 0.5) {
          return {
            isFq: true,
            buyLabel: "1 Fat Quarter",
            subLabel: `(or ${formatPdfYardage(c.fabric.formatted)})`,
            unitPriceLabel: `~$${PRICE_FQ.toFixed(2)}/FQ`,
            costLow: 3.25,
            costHigh: 3.98,
            costAvg: PRICE_FQ,
          };
        }
        return {
          isFq: false,
          buyLabel: formatPdfYardage(c.fabric.formatted),
          subLabel:
            c.fabric.hstStrips > 0
              ? `${c.fabric.strips + c.fabric.hstStrips} total WOF strips`
              : `${c.fabric.strips} WOF strip${c.fabric.strips === 1 ? "" : "s"}`,
          unitPriceLabel: `$${PRICE_FQS.toFixed(2)}-$${PRICE_MSQC.toFixed(2)}/yd`,
          costLow: yds * PRICE_FQS,
          costHigh: yds * PRICE_MSQC,
          costAvg: ydCostAvg,
        };
      };

      const drawShoppingHeader = (isContinuation) => {
        drawRunningHeader("02", "Shopping List");
        doc.setFont(fonts.display, "bold");
        doc.setFontSize(18);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(
          isContinuation ? "Fabric Shopping List (cont.)" : "Fabric Shopping List & Where to Buy",
          margin,
          shopY
        );
        shopY += 0.22;

        if (!isContinuation) {
          doc.setFont(fonts.sans, "normal");
          doc.setFontSize(8.5);
          doc.setTextColor(...PDF_THEME.textMuted);
          const shopIntro = doc.splitTextToSize(
            "Matched to Robert Kaufman Kona Cotton Solids & Moda Bella Solids, automatically flagging money-saving Fat Quarters.",
            contentW
          );
          doc.text(shopIntro, margin, shopY);
          shopY += shopIntro.length * 0.15 + 0.06;

          doc.setFillColor(...PDF_THEME.bg);
          doc.setDrawColor(...PDF_THEME.ink);
          doc.setLineWidth(0.011);
          doc.roundedRect(margin, shopY, contentW, 0.74, 0.02, 0.02, "FD");

          doc.setFont(fonts.sans, "bold");
          doc.setFontSize(8.2);
          doc.setTextColor(...PDF_THEME.ink);
          doc.text("Recommended Online Quilt Shops (Click any store or row link to open):", margin + 0.14, shopY + 0.2);

          doc.setFont(fonts.sans, "normal");
          doc.setFontSize(8);
          doc.setTextColor(...PDF_THEME.accent);
          doc.textWithLink(
            `\u2022 Fat Quarter Shop (~$${PRICE_FQS.toFixed(2)}/yd, ~$3.48/FQ)  \u2014  fatquartershop.com/kona-cotton-yardage`,
            margin + 0.14,
            shopY + 0.37,
            { url: "https://www.fatquartershop.com/kona-cotton-yardage" }
          );
          doc.textWithLink(
            `\u2022 Hancock's of Paducah (~$${PRICE_HANCOCKS.toFixed(2)}/yd)  \u2014  hancockspaducah.com`,
            margin + 0.14,
            shopY + 0.52,
            { url: "https://www.hancockspaducah.com/search.php?search_query=Kona+Cotton" }
          );
          doc.textWithLink(
            `\u2022 Missouri Star Quilt Co. (~$${PRICE_MSQC.toFixed(2)}/yd)  \u2014  missouriquiltco.com/collections/kona-cotton-solids`,
            margin + 0.14,
            shopY + 0.67,
            { url: "https://www.missouriquiltco.com/collections/kona-cotton-solids" }
          );
          shopY += 0.88;
        } else {
          shopY += 0.1;
        }

        // Responsive column anchors (fits both US Letter 7.40" and A4 7.17")
        const estColRight = margin + contentW - 1.22;
        const linksColX = margin + contentW - 1.1;

        doc.setFillColor(...PDF_THEME.surfaceMuted);
        doc.rect(margin, shopY, contentW, 0.28, "F");
        doc.setDrawColor(...PDF_THEME.ink);
        doc.setLineWidth(0.016);
        doc.line(margin, shopY + 0.28, margin + contentW, shopY + 0.28);
        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(7.4);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text("Code", margin + 0.08, shopY + 0.18);
        doc.text("Closest solid match (Kona & Bella)", margin + 0.58, shopY + 0.18);
        doc.text("Buy qty", margin + 3.28, shopY + 0.18);
        doc.text("Unit price", margin + 4.46, shopY + 0.18);
        doc.text("Est.", estColRight, shopY + 0.18, { align: "right" });
        doc.text("Shop links", linksColX, shopY + 0.18);
        shopY += 0.31;
      };

      drawShoppingHeader(false);

      let totalTopCostLow = 0;
      let totalTopCostHigh = 0;
      let totalTopCostAvg = 0;
      const shopRowH = 0.46;
      const estColRight = margin + contentW - 1.22;
      const linksColX = margin + contentW - 1.1;

      activeColors.forEach((c, idx) => {
        if (shopY + shopRowH > pageH - 1.35) {
          doc.addPage();
          shopY = 1.05;
          drawShoppingHeader(true);
        }

        if (idx % 2 === 1) {
          doc.setFillColor(...PDF_THEME.bg);
          doc.rect(margin, shopY, contentW, shopRowH, "F");
        }

        const opt = getSmartShoppingOption(c);
        totalTopCostLow += opt.costLow;
        totalTopCostHigh += opt.costHigh;
        totalTopCostAvg += opt.costAvg;

        drawCodeBadge(doc, fonts, margin + 0.08, shopY + 0.11, 0.38, 0.24, c.code, c.r, c.g, c.b, c.patternDataUrl);

        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(8.5);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(fitSingleLine(doc, `${c.match.konaName} (${c.match.konaSku})`, 2.6), margin + 0.58, shopY + 0.19);

        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(7.2);
        doc.setTextColor(...PDF_THEME.textMuted);
        doc.text(fitSingleLine(doc, `Alt: ${c.match.bellaName}`, 2.6), margin + 0.58, shopY + 0.35);

        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(8.3);
        doc.setTextColor(...(opt.isFq ? PDF_THEME.accent : PDF_THEME.ink));
        doc.text(fitSingleLine(doc, opt.buyLabel, 1.12), margin + 3.28, shopY + 0.19);
        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(6.9);
        doc.setTextColor(...PDF_THEME.textMuted);
        doc.text(fitSingleLine(doc, opt.subLabel, 1.12), margin + 3.28, shopY + 0.34);

        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(7.6);
        doc.setTextColor(...PDF_THEME.textBody);
        doc.text(opt.unitPriceLabel, margin + 4.46, shopY + 0.25);

        doc.setFont(fonts.mono, "bold");
        doc.setFontSize(8.3);
        doc.setTextColor(...PDF_THEME.accent);
        doc.text(`~$${opt.costAvg.toFixed(2)}`, estColRight, shopY + 0.25, { align: "right" });

        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(7.3);
        doc.setTextColor(...PDF_THEME.accent);
        doc.textWithLink("FQS", linksColX, shopY + 0.25, { url: c.match.fqsUrl });
        doc.text("/", linksColX + 0.26, shopY + 0.25);
        doc.textWithLink("MSQC", linksColX + 0.34, shopY + 0.25, { url: c.match.msqcUrl });
        doc.text("/", linksColX + 0.70, shopY + 0.25);
        doc.textWithLink("HPC", linksColX + 0.78, shopY + 0.25, { url: c.match.hancocksUrl });

        doc.setDrawColor(...PDF_THEME.border);
        doc.setLineWidth(0.006);
        doc.line(margin, shopY + shopRowH, margin + contentW, shopY + shopRowH);
        shopY += shopRowH;
      });

      if (shopY + 0.95 > pageH - 0.65) {
        doc.addPage();
        drawRunningHeader("02", "Shopping List");
        shopY = 1.05;
      } else {
        shopY += 0.2;
      }

      const bindingLenIn =
        unit === "in"
          ? extras.bindingStrips * extras.bindingStripW
          : (extras.bindingStrips * extras.bindingStripW) / 2.54;
      const backingLenIn =
        unit === "in"
          ? extras.backingPanels * (quiltH + 8)
          : (extras.backingPanels * (quiltH + 20)) / 2.54;
      const bindingYds = Math.max(0.25, Math.ceil((bindingLenIn / 36) * 8) / 8);
      const backingYds = Math.max(0.5, Math.ceil((backingLenIn / 36) * 8) / 8);
      const bindCost = bindingYds * AVG_PRICE_YD;
      const backCost = backingYds * AVG_PRICE_YD;
      const grandTotal = totalTopCostAvg + bindCost + backCost;

      doc.setFont(fonts.sans, "normal");
      doc.setFontSize(8.3);
      const budgetBreakdown = doc.splitTextToSize(
        `Quilt Top (${activeColors.length} fabrics): ~$${totalTopCostAvg.toFixed(2)} ($${totalTopCostLow.toFixed(2)}\u2013$${totalTopCostHigh.toFixed(2)})   /   Binding: ~$${bindCost.toFixed(2)}   /   Backing: ~$${backCost.toFixed(2)}`,
        contentW - 0.32
      );
      const budgetBoxH = 0.58 + budgetBreakdown.length * 0.15;

      doc.setFillColor(...PDF_THEME.bg);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.011);
      doc.roundedRect(margin, shopY, contentW, budgetBoxH, 0.02, 0.02, "FD");

      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(9);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text("Estimated Project Fabric Budget (with Smart Fat Quarter Optimization)", margin + 0.16, shopY + 0.23);
      doc.setFont(fonts.sans, "normal");
      doc.setFontSize(8.3);
      doc.setTextColor(...PDF_THEME.textBody);
      doc.text(budgetBreakdown, margin + 0.16, shopY + 0.43);
      doc.setFont(fonts.sans, "bold");
      doc.setTextColor(...PDF_THEME.accent);
      doc.text(
        `Estimated Grand Total (Top + Binding + Backing): ~$${grandTotal.toFixed(2)} USD`,
        margin + 0.16,
        shopY + 0.43 + budgetBreakdown.length * 0.15 + 0.06
      );

      // ================= PAGE 4+: 03 / ANNOTATED QUILT LAYOUT MAP =================
      const alignChunkToRuler = (target, step) => {
        if (step <= 1 || step > target) return target;
        const mult = Math.floor(target / step) * step;
        return mult >= Math.max(8, step) ? mult : target;
      };
      const maxColsPerPage = hasRulerGuides || isBlockMode ? alignChunkToRuler(isBlockMode ? 24 : 22, blockCols) : 20;
      const maxRowsPerPage = hasRulerGuides || isBlockMode ? alignChunkToRuler(isBlockMode ? 24 : 26, blockRows) : 26;
      const colChunks = Math.ceil(cols / maxColsPerPage);
      const rowChunks = Math.ceil(rows / maxRowsPerPage);
      const totalSections = colChunks * rowChunks;
      let sectionNum = 0;

      for (let rc = 0; rc < rowChunks; rc++) {
        const rStart = rc * maxRowsPerPage;
        const rEnd = Math.min(rows, rStart + maxRowsPerPage);
        const subRows = rEnd - rStart;

        for (let cc = 0; cc < colChunks; cc++) {
          const cStart = cc * maxColsPerPage;
          const cEnd = Math.min(cols, cStart + maxColsPerPage);
          const subCols = cEnd - cStart;
          sectionNum++;

          doc.addPage();
          if (sectionNum === 1) sectionPages.map = doc.getNumberOfPages();
          drawRunningHeader("03", "Quilt Layout Map");

          const mapHeaderMaxW = totalSections > 1 ? contentW - 1.3 : contentW;
          doc.setFont(fonts.display, "bold");
          doc.setFontSize(17);
          doc.setTextColor(...PDF_THEME.ink);
          const sectionTitle =
            totalSections > 1
              ? `Quilt Layout Map \u2014 Section ${sectionNum} of ${totalSections}`
              : "Quilt Layout Grid Map";
          doc.text(fitSingleLine(doc, sectionTitle, mapHeaderMaxW), margin, 1.05);

          doc.setFont(fonts.sans, "normal");
          doc.setFontSize(8.1);
          doc.setTextColor(...PDF_THEME.textMuted);
          const guideDesc = isBlockMode
            ? hasRulerGuides
              ? `Columns ${cStart + 1}\u2013${cEnd}, Rows ${rStart + 1}\u2013${rEnd}  /  Red lines mark ${blockDimsLabel} Sub-Blocks (${rulerSpec.rulerLabel} ruler, ${rulerUnfinStr} unfin)  /  Arrows show pressing`
              : `Columns ${cStart + 1}\u2013${cEnd}, Rows ${rStart + 1}\u2013${rEnd}  /  Red lines mark ${blockDimsLabel} Sub-Blocks  /  Arrows show pressing`
            : hasRulerGuides
              ? `Columns ${cStart + 1}\u2013${cEnd}, Rows ${rStart + 1}\u2013${rEnd}  /  Bold lines mark ${rulerSpec.rulerLabel} quilting ruler (${blockDimsLabel} units, ${rulerFinStr} fin)  /  Arrows show pressing`
              : `Columns ${cStart + 1}\u2013${cEnd}, Rows ${rStart + 1}\u2013${rEnd}  /  Arrows show alternating pressing`;
          const guideLines = doc.splitTextToSize(guideDesc, mapHeaderMaxW);
          doc.text(guideLines, margin, 1.24);

          // Mini Key-Map Locator Thumbnail in top-right (B1)
          if (totalSections > 1) {
            drawKeyMapLocator(doc, fonts, pageW - margin - 1.15, 0.84, 1.15, 0.52, colChunks, rowChunks, cc, rc, sectionNum);
          }

          const labelLeftW = 0.44;
          const arrowRightW = 0.34;
          const labelTopH = 0.26;
          const gridTopY = Math.max(1.46, 1.18 + guideLines.length * 0.14 + 0.08);
          const gridAreaW = contentW - labelLeftW - arrowRightW;
          const gridAreaH = pageH - gridTopY - labelTopH - 0.65;

          const pdfCellH = Math.min(0.44, gridAreaH / subRows, gridAreaW / (subCols * unitAspect));
          const pdfCellW = pdfCellH * unitAspect;
          const cellSize = Math.min(pdfCellW, pdfCellH);
          const gridW = subCols * pdfCellW;
          const gridH = subRows * pdfCellH;
          const gridX = margin + labelLeftW + (gridAreaW - gridW) / 2;
          const gridY = gridTopY + labelTopH;

          // Column numbers
          const headerFont = Math.min(7.8, Math.max(5.5, cellSize * 21));
          doc.setFont(fonts.mono, "bold");
          doc.setFontSize(headerFont);
          doc.setTextColor(...PDF_THEME.textMuted);
          for (let c = 0; c < subCols; c++) {
            const cx = gridX + (c + 0.5) * pdfCellW;
            doc.text(String(cStart + c + 1), cx, gridY - 0.08, { align: "center" });
          }

          const cellFont = Math.min(9.2, Math.max(5.0, cellSize * 25));
          for (let r = 0; r < subRows; r++) {
            const globalRow = rStart + r;
            const ry = gridY + r * pdfCellH;

            doc.setFont(fonts.mono, "bold");
            doc.setFontSize(headerFont);
            doc.setTextColor(...PDF_THEME.textMuted);
            doc.text(`R${globalRow + 1}`, gridX - 0.07, ry + pdfCellH * 0.64, { align: "right" });

            const pointRight = globalRow % 2 === 1;
            drawPressArrow(doc, gridX + gridW + 0.08, ry + pdfCellH * 0.5, 0.18, pointRight);

            if (isStaggeredLayout) continue;

            for (let c = 0; c < subCols; c++) {
              const globalCol = cStart + c;
              const cellIdx = globalRow * cols + globalCol;
              const cellType = state.cellTypes[cellIdx];
              const palIdx = state.gridAssignments[cellIdx];
              const pal = state.palette[palIdx];
              const code = codeByPaletteIndex.get(palIdx) || "?";
              const cx = gridX + c * pdfCellW;

              if (cellType === 0) {
                doc.setFillColor(pal.r, pal.g, pal.b);
                doc.setDrawColor(...PDF_THEME.borderStrong);
                doc.setLineWidth(0.005);
                doc.rect(cx, ry, pdfCellW, pdfCellH, "FD");

                const isLight = luminance(pal.r, pal.g, pal.b) > 142;
                doc.setTextColor(isLight ? PDF_THEME.ink[0] : 255, isLight ? PDF_THEME.ink[1] : 255, isLight ? PDF_THEME.ink[2] : 255);
                doc.setFont(fonts.mono, "bold");
                doc.setFontSize(cellFont);
                doc.text(code, cx + pdfCellW / 2, ry + pdfCellH * 0.65, { align: "center" });
              } else {
                const palIdxB = state.gridAssignmentsB[cellIdx];
                const palB = state.palette[palIdxB] || pal;
                const codeB = codeByPaletteIndex.get(palIdxB) || "?";
                const hstFont = Math.min(6.4, Math.max(4.0, cellSize * 15));

                // Fill base rect with Half B, then overlay Half A triangle + diagonal seam
                doc.setFillColor(palB.r, palB.g, palB.b);
                doc.rect(cx, ry, pdfCellW, pdfCellH, "F");
                doc.setFillColor(pal.r, pal.g, pal.b);
                if (cellType === 1) {
                  // '/' diagonal: Half A = TL, Half B = BR
                  doc.triangle(cx, ry, cx + pdfCellW, ry, cx, ry + pdfCellH, "F");
                  doc.setDrawColor(...PDF_THEME.borderStrong);
                  doc.setLineWidth(0.005);
                  doc.rect(cx, ry, pdfCellW, pdfCellH, "S");
                  doc.line(cx, ry + pdfCellH, cx + pdfCellW, ry);
                } else {
                  // '\' diagonal: Half A = BL, Half B = TR
                  doc.triangle(cx, ry, cx, ry + pdfCellH, cx + pdfCellW, ry + pdfCellH, "F");
                  doc.setDrawColor(...PDF_THEME.borderStrong);
                  doc.setLineWidth(0.005);
                  doc.rect(cx, ry, pdfCellW, pdfCellH, "S");
                  doc.line(cx, ry, cx + pdfCellW, ry + pdfCellH);
                }

                doc.setFont(fonts.mono, "bold");
                doc.setFontSize(hstFont);
                const lightA = luminance(pal.r, pal.g, pal.b) > 142;
                const lightB = luminance(palB.r, palB.g, palB.b) > 142;
                if (cellType === 1) {
                  doc.setTextColor(lightA ? PDF_THEME.ink[0] : 255, lightA ? PDF_THEME.ink[1] : 255, lightA ? PDF_THEME.ink[2] : 255);
                  doc.text(code, cx + pdfCellW * 0.27, ry + pdfCellH * 0.37, { align: "center" });
                  doc.setTextColor(lightB ? PDF_THEME.ink[0] : 255, lightB ? PDF_THEME.ink[1] : 255, lightB ? PDF_THEME.ink[2] : 255);
                  doc.text(codeB, cx + pdfCellW * 0.73, ry + pdfCellH * 0.85, { align: "center" });
                } else {
                  doc.setTextColor(lightA ? PDF_THEME.ink[0] : 255, lightA ? PDF_THEME.ink[1] : 255, lightA ? PDF_THEME.ink[2] : 255);
                  doc.text(code, cx + pdfCellW * 0.27, ry + pdfCellH * 0.85, { align: "center" });
                  doc.setTextColor(lightB ? PDF_THEME.ink[0] : 255, lightB ? PDF_THEME.ink[1] : 255, lightB ? PDF_THEME.ink[2] : 255);
                  doc.text(codeB, cx + pdfCellW * 0.73, ry + pdfCellH * 0.37, { align: "center" });
                }
              }
            }
          }

          // Exact staggered brick / tile / half-drop piece rendering matching state.layoutCells 1:1
          if (isStaggeredLayout && Array.isArray(state.layoutCells)) {
            for (let li = 0; li < state.layoutCells.length; li++) {
              const lc = state.layoutCells[li];
              if (lc.x1 <= cStart || lc.x0 >= cEnd || lc.y1 <= rStart || lc.y0 >= rEnd) continue;
              const x0 = Math.max(cStart, lc.x0);
              const x1 = Math.min(cEnd, lc.x1);
              const y0 = Math.max(rStart, lc.y0);
              const y1 = Math.min(rEnd, lc.y1);
              const rx = gridX + (x0 - cStart) * pdfCellW;
              const ry = gridY + (y0 - rStart) * pdfCellH;
              const rw = (x1 - x0) * pdfCellW;
              const rh = (y1 - y0) * pdfCellH;
              if (rw <= 0.001 || rh <= 0.001) continue;

              const palIdx = state.gridAssignments[lc.idx];
              const pal = state.palette[palIdx] || { r: 230, g: 230, b: 230 };
              const code = codeByPaletteIndex.get(palIdx) || "?";
              const labelTxt = lc.isHalf ? `${code}½` : code;

              doc.setFillColor(pal.r, pal.g, pal.b);
              doc.setDrawColor(...PDF_THEME.borderStrong);
              doc.setLineWidth(0.005);
              doc.rect(rx, ry, rw, rh, "FD");

              const isLight = luminance(pal.r, pal.g, pal.b) > 142;
              doc.setTextColor(isLight ? PDF_THEME.ink[0] : 255, isLight ? PDF_THEME.ink[1] : 255, isLight ? PDF_THEME.ink[2] : 255);
              doc.setFont(fonts.mono, "bold");
              const pieceFont = Math.min(cellFont, Math.max(4.0, Math.min(rw, rh) * (lc.isHalf ? 20 : 25)));
              doc.setFontSize(pieceFont);
              doc.text(labelTxt, rx + rw / 2, ry + rh * 0.65, { align: "center" });
            }
          }

          // Quilting Ruler guide lines (Tailor's Marking Pin red in block mode, Sumi Indigo in row mode)
          if (isBlockMode) {
            doc.setDrawColor(...PDF_THEME.signal);
          } else {
            doc.setDrawColor(...PDF_THEME.ink);
          }
          doc.setLineWidth(0.02);
          doc.rect(gridX, gridY, gridW, gridH, "S");
          doc.setLineWidth(0.016);
          if ((hasRulerGuides && blockCols >= 2) || isBlockMode) {
            for (let c = 1; c < subCols; c++) {
              if ((cStart + c) % blockCols === 0) {
                const x = gridX + c * pdfCellW;
                doc.line(x, gridY, x, gridY + gridH);
              }
            }
          }
          if ((hasRulerGuides && blockRows >= 2) || isBlockMode) {
            for (let r = 1; r < subRows; r++) {
              if ((rStart + r) % blockRows === 0) {
                const y = gridY + r * pdfCellH;
                doc.line(gridX, y, gridX + gridW, y);
              }
            }
          }

          // Tiled page tape-join edge hints when multi-page
          if (totalSections > 1) {
            doc.setFont(fonts.sans, "bold");
            doc.setFontSize(6.5);
            doc.setTextColor(...PDF_THEME.accent);
            if (cc < colChunks - 1) {
              doc.text("Tape / Join Right", gridX + gridW - 0.24, gridY + gridH + 0.16, { align: "right" });
              drawPressArrow(doc, gridX + gridW - 0.2, gridY + gridH + 0.13, 0.18, true, PDF_THEME.accent);
            }
            if (rc < rowChunks - 1) {
              doc.text("Tape / Join Below", gridX + gridW / 2, gridY + gridH + 0.16, { align: "center" });
            }
          }
        }
      }

      // ================= PAGE(S): 04 / STEP-BY-STEP ASSEMBLY & VISUAL CHIP CHECKLIST =================
      doc.addPage();
      sectionPages.assembly = doc.getNumberOfPages();
      let ay = 1.05;

      const drawAssemblyHeader = (isContinuation) => {
        drawRunningHeader("04", "Assembly & Checklist");
        doc.setFont(fonts.display, "bold");
        doc.setFontSize(18);
        doc.setTextColor(...PDF_THEME.ink);
        const heading = isBlockMode
          ? isContinuation
            ? `${blockDimsLabel} Sub-Block Checklist (cont.)`
            : hasRulerGuides
              ? `${blockDimsLabel} Ruler Sub-Block Assembly (${rulerSpec.rulerLabel} Ruler)`
              : `${blockDimsLabel} Sub-Block Assembly & Visual Checklist`
          : isContinuation
            ? "Row-by-Row Visual Checklist (cont.)"
            : "Row-by-Row Assembly & Visual Checklist";
        doc.text(heading, margin, ay);
        ay += 0.22;

        if (!isContinuation) {
          const nestW = 2.25;
          const notesW = contentW - nestW - 0.2;
          const startNotesY = ay;

          doc.setFont(fonts.sans, "normal");
          doc.setFontSize(8.3);
          doc.setTextColor(...PDF_THEME.textBody);
          const steps = isBlockMode
            ? [
                `1. Clip Printable Fabric Tags (Section 05) onto each stack of ${formatPdfMeasure(cutSize, unit)} squares.`,
                hasRulerGuides
                  ? `2. Piece manageable ${blockDimsLabel} Sub-Blocks (${rulerUnfinStr} unfinished / ${rulerFinStr} finished) and check each block with your ${rulerSpec.rulerLabel} quilting ruler.`
                  : `2. Piece manageable ${blockDimsLabel} Sub-Blocks first (or smaller edge blocks on the right/bottom borders).`,
                `3. Inside each block, sew mini-rows left-to-right with a ${formatPdfMeasure(seam, unit)} seam; press odd rows LEFT, even rows RIGHT.`,
                "4. Pin a Block Tag to the top-left corner of each finished block, then join blocks into rows and assemble the quilt top!",
              ]
            : [
                `1. Clip Printable Fabric Tags (Section 05) onto each stack of ${formatPdfMeasure(cutSize, unit)} squares.`,
                "2. Lay out one row left-to-right using the colored chips below; pin its Row Tag to the first square so rows stay oriented.",
                hasRulerGuides
                  ? `3. Chain-piece pairs across the row with a ${formatPdfMeasure(seam, unit)} seam, checking progress every ${blockCols} units (${rulerFinStr} fin) with your ${rulerSpec.rulerLabel} quilting ruler.`
                  : `3. Chain-piece pairs across the row with a ${formatPdfMeasure(seam, unit)} seam. Long runs (like 4\u00d7A) can be strip-pieced.`,
                "4. Press odd rows LEFT and even rows RIGHT so intersecting seams lock flat when joining rows top-to-bottom.",
              ];

          steps.forEach((line) => {
            const wrappedNote = doc.splitTextToSize(line, notesW);
            doc.text(wrappedNote, margin, ay + 0.12);
            ay += 0.155 * wrappedNote.length + 0.045;
          });

          drawNestingDiagram(doc, fonts, margin + notesW + 0.2, startNotesY, nestW, Math.max(1.02, ay - startNotesY));
          ay = Math.max(ay, startNotesY + 1.08) + 0.18;
        } else {
          ay += 0.1;
        }
      };

      drawAssemblyHeader(false);

      // Helper to encode a segment [cStart..cEnd) of row `r` (or staggered strip) into exact run-length items
      const encodeStaggeredStripRuns = (stripCells) => {
        const runs = [];
        let prevKey = null;
        let curRun = null;
        for (let i = 0; i < stripCells.length; i++) {
          const lc = stripCells[i];
          const pIdx = state.gridAssignments[lc.idx];
          const baseCode = codeByPaletteIndex.get(pIdx) || "?";
          const code = lc.isHalf ? `${baseCode}½` : baseCode;
          const pal = state.palette[pIdx];
          const key = `S:${code}`;
          if (key === prevKey && curRun) {
            curRun.count++;
          } else {
            if (curRun) runs.push(curRun);
            prevKey = key;
            curRun = { count: 1, isHst: false, code, pal };
          }
        }
        if (curRun) runs.push(curRun);
        return runs;
      };

      const encodeRowRuns = (r, cStart, cEnd) => {
        if (isStaggeredLayout && Array.isArray(state.layoutCells)) {
          const stripCells = state.layoutCells
            .filter((lc) => lc.r === r)
            .sort((a, b) => a.x0 - b.x0);
          return encodeStaggeredStripRuns(stripCells);
        }
        const runs = [];
        let prevKey = null;
        let curRun = null;
        for (let c = cStart; c < cEnd; c++) {
          const cellIdx = r * cols + c;
          const cellType = state.cellTypes[cellIdx];
          const pIdx = state.gridAssignments[cellIdx];
          const code = codeByPaletteIndex.get(pIdx) || "?";
          const pal = state.palette[pIdx];

          let key;
          let item;
          if (cellType === 0) {
            key = `S:${code}`;
            item = { count: 1, isHst: false, code, pal };
          } else {
            const pIdxB = state.gridAssignmentsB[cellIdx];
            const codeB = codeByPaletteIndex.get(pIdxB) || "?";
            const palB = state.palette[pIdxB] || pal;
            const sep = cellType === 1 ? "/" : "\\";
            const hstCode = `${code}${sep}${codeB}`;
            key = `H:${hstCode}`;
            item = { count: 1, isHst: true, diag: cellType, code: hstCode, pal, palB };
          }

          if (key === prevKey && curRun) {
            curRun.count++;
          } else {
            if (curRun) runs.push(curRun);
            prevKey = key;
            curRun = item;
          }
        }
        if (curRun) runs.push(curRun);
        return runs;
      };

      // Draw a sequence of colored chips with automatic line wrapping
      const renderChipRow = (labelPrefix, pressRight, runs, indentX = margin) => {
        const chipH = 0.2;
        const chipGapX = 0.05;
        const lineStepY = 0.25;
        const labelW = 1.08;
        const startChipsX = indentX + 0.22 + labelW;
        const maxRightX = pageW - margin;

        // Pre-measure how many lines needed so we never split a single row across pages
        doc.setFont(fonts.mono, "bold");
        doc.setFontSize(7.4);
        let simX = startChipsX;
        let linesCount = 1;
        const chipWidths = runs.map((run) => {
          const txt = `${run.count}\u00d7${run.code}`;
          const w = Math.max(0.38, doc.getTextWidth(txt) + 0.14);
          if (simX + w > maxRightX && simX > startChipsX) {
            linesCount++;
            simX = startChipsX;
          }
          simX += w + chipGapX;
          return { txt, w, run };
        });

        const totalH = linesCount * lineStepY + 0.06;
        if (ay + totalH > pageH - 0.65) {
          doc.addPage();
          ay = 1.05;
          drawAssemblyHeader(true);
        }

        // Checkbox
        doc.setDrawColor(...PDF_THEME.borderStrong);
        doc.setLineWidth(0.01);
        doc.roundedRect(indentX, ay + 0.03, 0.14, 0.14, 0.015, 0.015, "S");

        // Row label + pressing vector arrow
        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(8.2);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(labelPrefix, indentX + 0.2, ay + 0.14);
        drawPressArrow(doc, indentX + 0.2 + labelW - 0.3, ay + 0.1, 0.2, pressRight, PDF_THEME.textMuted);

        let cx = startChipsX;
        let cy = ay;
        chipWidths.forEach(({ txt, w, run }) => {
          if (cx + w > maxRightX && cx > startChipsX) {
            cx = startChipsX;
            cy += lineStepY;
          }
          const pal = run.pal || { r: 230, g: 230, b: 230 };
          if (run.isHst && run.palB) {
            // Split-color chip for Half-Square Triangle units (e.g. A/B or A\B)
            const halfW = w / 2;
            doc.setFillColor(pal.r, pal.g, pal.b);
            doc.rect(cx, cy, halfW, chipH, "F");
            doc.setFillColor(run.palB.r, run.palB.g, run.palB.b);
            doc.rect(cx + halfW, cy, halfW, chipH, "F");
            doc.setDrawColor(...PDF_THEME.borderStrong);
            doc.setLineWidth(0.008);
            doc.rect(cx, cy, w, chipH, "S");

            // Crisp pill backing so text is legible across any two-tone split
            doc.setFillColor(...PDF_THEME.surface);
            doc.roundedRect(cx + 0.04, cy + 0.03, w - 0.08, chipH - 0.06, 0.015, 0.015, "F");
            doc.setTextColor(...PDF_THEME.ink);
            doc.setFont(fonts.mono, "bold");
            doc.setFontSize(7.1);
            doc.text(txt, cx + w / 2, cy + 0.136, { align: "center" });
          } else {
            doc.setFillColor(pal.r, pal.g, pal.b);
            doc.setDrawColor(...PDF_THEME.borderStrong);
            doc.setLineWidth(0.006);
            doc.roundedRect(cx, cy, w, chipH, 0.02, 0.02, "FD");

            const isLight = luminance(pal.r, pal.g, pal.b) > 145;
            doc.setTextColor(isLight ? PDF_THEME.ink[0] : 255, isLight ? PDF_THEME.ink[1] : 255, isLight ? PDF_THEME.ink[2] : 255);
            doc.setFont(fonts.mono, "bold");
            doc.setFontSize(7.4);
            doc.text(txt, cx + w / 2, cy + 0.138, { align: "center" });
          }
          cx += w + chipGapX;
        });

        ay += totalH;
      };

      if (isStaggeredLayout && layoutCfg.stagger === "col" && Array.isArray(state.layoutCells)) {
        for (let c = 0; c < cols; c++) {
          const colCells = state.layoutCells
            .filter((lc) => lc.c === c)
            .sort((a, b) => a.y0 - b.y0);
          const runs = encodeStaggeredStripRuns(colCells);
          renderChipRow(`Col ${c + 1}`, c % 2 === 1, runs);
        }
      } else if (!isBlockMode) {
        for (let r = 0; r < rows; r++) {
          const runs = encodeRowRuns(r, 0, cols);
          renderChipRow(`Row ${r + 1}`, r % 2 === 1, runs);
        }
      } else {
        const bCols = Math.ceil(cols / blockCols);
        const bRows = Math.ceil(rows / blockRows);
        for (let br = 0; br < bRows; br++) {
          for (let bc = 0; bc < bCols; bc++) {
            const r0 = br * blockRows;
            const r1 = Math.min(rows, r0 + blockRows);
            const c0 = bc * blockCols;
            const c1 = Math.min(cols, c0 + blockCols);

            if (ay + 0.55 > pageH - 0.65) {
              doc.addPage();
              ay = 1.05;
              drawAssemblyHeader(true);
            }

            doc.setFillColor(...PDF_THEME.accentSoft);
            doc.setDrawColor(...PDF_THEME.accentBorder);
            doc.setLineWidth(0.008);
            doc.roundedRect(margin, ay, contentW, 0.24, 0.02, 0.02, "FD");
            doc.setFont(fonts.sans, "bold");
            doc.setFontSize(8.2);
            doc.setTextColor(...PDF_THEME.accent);
            doc.text(
              `Block R${br + 1}\u00b7C${bc + 1}   (Columns ${c0 + 1}\u2013${c1}, Rows ${r0 + 1}\u2013${r1})`,
              margin + 0.1,
              ay + 0.16
            );
            ay += 0.3;

            for (let r = r0; r < r1; r++) {
              const runs = encodeRowRuns(r, c0, c1);
              renderChipRow(`Row ${r + 1}`, r % 2 === 1, runs, margin + 0.08);
            }
            ay += 0.08;
          }
        }
      }

      // ================= FINAL PAGE(S): 05 / PRINTABLE FABRIC & ROW PIN TAGS =================
      doc.addPage();
      sectionPages.tags = doc.getNumberOfPages();
      let ty = 1.05;

      const drawTagsPageHeader = (isCont) => {
        drawRunningHeader("05", "Printable Pin Tags");
        doc.setFont(fonts.display, "bold");
        doc.setFontSize(18);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(
          isCont ? "Cut-Apart Organization Tags (cont.)" : "Cut-Apart Fabric & Row Pin Tags",
          margin,
          ty
        );
        ty += 0.22;
        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(8.4);
        doc.setTextColor(...PDF_THEME.textMuted);
        const tagIntro = doc.splitTextToSize(
          "Cut along the dashed lines. Clip Fabric Tags onto your cut stacks, and pin Row/Block Tags onto the top-left square of each unit.",
          contentW
        );
        doc.text(tagIntro, margin, ty);
        ty += tagIntro.length * 0.15 + 0.1;
      };

      drawTagsPageHeader(false);

      // 1. Fabric Stack Tags (3 columns)
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(8.6);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text("Fabric stack tags", margin, ty);
      ty += 0.12;

      const fCols = 3;
      const fGap = 0.14;
      const fTagW = (contentW - fGap * (fCols - 1)) / fCols;
      const fTagH = 0.78;

      activeColors.forEach((c, i) => {
        const col = i % fCols;
        if (col === 0 && i > 0) ty += fTagH + 0.12;
        if (ty + fTagH > pageH - 0.65) {
          doc.addPage();
          ty = 1.05;
          drawTagsPageHeader(true);
        }
        const tx = margin + col * (fTagW + fGap);

        // Dashed cut border
        doc.setFillColor(...PDF_THEME.surface);
        doc.setDrawColor(...PDF_THEME.borderStrong);
        doc.setLineWidth(0.01);
        doc.setLineDashPattern([0.05, 0.04], 0);
        doc.roundedRect(tx, ty, fTagW, fTagH, 0.02, 0.02, "FD");
        doc.setLineDashPattern([], 0);

        // Color header band
        doc.setFillColor(c.r, c.g, c.b);
        doc.rect(tx + 0.03, ty + 0.03, fTagW - 0.06, 0.2, "F");

        // Pin/clip hole circle
        doc.setFillColor(...PDF_THEME.surface);
        doc.setDrawColor(...PDF_THEME.borderStrong);
        doc.circle(tx + fTagW - 0.16, ty + 0.42, 0.045, "FD");

        drawCodeBadge(doc, fonts, tx + 0.08, ty + 0.3, 0.34, 0.22, c.code, c.r, c.g, c.b, c.patternDataUrl);

        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(8.4);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(fitSingleLine(doc, c.name, fTagW - 0.72), tx + 0.5, ty + 0.42);

        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(7);
        doc.setTextColor(...PDF_THEME.textMuted);
        const tagCutSummary =
          c.hstStarters > 0 && c.solidCount > 0
            ? `${c.solidCount}\u00d7${formatPdfMeasure(cutSize, unit)} + ${c.hstStarters}\u00d7${formatPdfMeasure(hstCutSize, unit)} HST`
            : c.hstStarters > 0
              ? `${c.hstStarters}\u00d7${formatPdfMeasure(hstCutSize, unit)} HST sq`
              : `${c.solidCount} sq, cut ${formatPdfMeasure(cutSize, unit)}`;
        doc.text(fitSingleLine(doc, tagCutSummary, fTagW - 0.58), tx + 0.5, ty + 0.58);
        doc.text(fitSingleLine(doc, c.match.konaName, fTagW - 0.58), tx + 0.5, ty + 0.7);
      });
      ty += fTagH + 0.3;

      // 2. Row or Block Pin Tags (4 columns)
      const pinItems = [];
      if (!isBlockMode) {
        for (let r = 0; r < rows; r++) {
          pinItems.push({
            title: `ROW ${r + 1}`,
            sub: "Pin top-left",
            arrowRight: r % 2 === 1,
          });
        }
      } else {
        const bCols = Math.ceil(cols / blockCols);
        const bRows = Math.ceil(rows / blockRows);
        for (let br = 0; br < bRows; br++) {
          for (let bc = 0; bc < bCols; bc++) {
            pinItems.push({
              title: `BLOCK R${br + 1}\u00b7C${bc + 1}`,
              sub: "Pin top-left",
              arrowRight: null,
            });
          }
        }
      }

      if (ty + 0.7 > pageH - 0.65) {
        doc.addPage();
        ty = 1.05;
        drawTagsPageHeader(true);
      }

      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(8.6);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text(isBlockMode ? "Sub-block pin tags" : "Row header pin tags", margin, ty);
      ty += 0.12;

      const rCols = 4;
      const rGap = 0.1;
      const rTagW = (contentW - rGap * (rCols - 1)) / rCols;
      const rTagH = 0.44;

      pinItems.forEach((item, i) => {
        const col = i % rCols;
        if (col === 0 && i > 0) ty += rTagH + 0.08;
        if (ty + rTagH > pageH - 0.65) {
          doc.addPage();
          ty = 1.05;
          drawTagsPageHeader(true);
        }
        const rx = margin + col * (rTagW + rGap);

        doc.setFillColor(...PDF_THEME.bg);
        doc.setDrawColor(...PDF_THEME.borderStrong);
        doc.setLineWidth(0.008);
        doc.setLineDashPattern([0.04, 0.03], 0);
        doc.roundedRect(rx, ty, rTagW, rTagH, 0.02, 0.02, "FD");
        doc.setLineDashPattern([], 0);

        doc.setDrawColor(...PDF_THEME.borderStrong);
        doc.circle(rx + 0.12, ty + rTagH / 2, 0.035, "S");

        doc.setFont(fonts.mono, "bold");
        doc.setFontSize(8);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(item.title, rx + 0.22, ty + 0.19);

        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(6.5);
        doc.setTextColor(...PDF_THEME.textMuted);
        doc.text(item.sub, rx + 0.22, ty + 0.34);

        if (item.arrowRight !== null) {
          drawPressArrow(doc, rx + rTagW - 0.34, ty + 0.22, 0.22, item.arrowRight, PDF_THEME.accent);
        }
      });

      // ================= POPULATE INTERACTIVE TABLE OF CONTENTS ON PAGE 1 =================
      doc.setPage(1);
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(7.8);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text("Pattern Contents (Tap to Jump)", tocX + 0.16, stripY + 0.22);

      const tocEntries = [
        ["01", "Materials, WOF Cutting & Scale Check", sectionPages.cutting],
        ["02", "Fabric Shopping List & Budget", sectionPages.shopping],
        ["03", "Annotated Quilt Layout Map", sectionPages.map],
        ["04", isBlockMode ? `${blockDimsLabel} Ruler Block Assembly & Visual Chips` : "Row Assembly & Visual Chips", sectionPages.assembly],
        ["05", "Cut-Apart Fabric & Pin Tags", sectionPages.tags],
      ];

      tocEntries.forEach(([num, label, targetPage], idx) => {
        const ey = stripY + 0.44 + idx * 0.24;
        doc.setFont(fonts.mono, "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(...PDF_THEME.accent);
        doc.text(num, tocX + 0.16, ey);

        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(8);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(label, tocX + 0.42, ey);

        doc.setFont(fonts.mono, "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(...PDF_THEME.textMuted);
        doc.text(`p. ${targetPage}`, tocX + tocW - 0.16, ey, { align: "right" });

        // Make the entire TOC line clickable to jump to targetPage
        doc.link(tocX + 0.12, ey - 0.14, tocW - 0.24, 0.2, { pageNumber: targetPage });
      });

      // ================= PAGE FOOTERS ACROSS ALL PAGES =================
      const totalPages = doc.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setDrawColor(...PDF_THEME.border);
        doc.setLineWidth(0.008);
        doc.line(margin, pageH - 0.44, pageW - margin, pageH - 0.44);

        if (brandIconDataUrl) {
          doc.addImage(brandIconDataUrl, "PNG", margin, pageH - 0.38, 0.15, 0.15);
        }
        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(...PDF_THEME.textMuted);
        doc.text(
          "Miriam's Quiltcaster / Custom Pixel Quilt Pattern",
          brandIconDataUrl ? margin + 0.21 : margin,
          pageH - 0.27
        );
        doc.setFont(fonts.mono, "bold");
        doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 0.27, { align: "right" });
      }

      const safeFile = title.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "quiltcaster";
      doc.save(`${safeFile}-quilt-pattern.pdf`);
    } finally {
      exportPdfBtn.disabled = false;
      exportPdfBtn.innerHTML = originalBtnHtml;
    }
  }

  // Single-page printable Color Design Sheet PDF for early concept sharing & pin-up review
  async function exportDesignSheetPdf() {
    if (!state.image || state.palette.length === 0 || state.gridAssignments.length === 0) return;

    if (!window.jspdf || !window.jspdf.jsPDF) {
      alert("PDF export library is still loading or unavailable offline. Please check your connection and try again.");
      return;
    }

    if (exportSheetBtn) exportSheetBtn.disabled = true;
    const originalBtnHtml = exportSheetBtn ? exportSheetBtn.innerHTML : "";
    if (exportSheetBtn) exportSheetBtn.textContent = "Preparing Sheet...";

    try {
      const [fontData, brandIconDataUrl] = await Promise.all([loadPdfFonts(), loadPdfBrandIcon()]);
      const { jsPDF } = window.jspdf;
      const isA4 = pageSizeSelect.value === "a4";
      const doc = new jsPDF({ orientation: "portrait", unit: "in", format: isA4 ? "a4" : "letter" });
      doc.setLineHeightFactor(1.38);
      const isStaggeredLayout = getLayoutConfig().stagger !== "none";
      const fonts = registerPdfFonts(doc, fontData);

      const pageW = isA4 ? 8.27 : 8.5;
      const pageH = isA4 ? 11.69 : 11.0;
      const margin = 0.55;
      const contentW = pageW - margin * 2;

      const unit = state.unit;
      const cols = state.cols;
      const rows = state.rows;
      const finished = Math.max(0.1, state.finishedSquareSize);
      const seam = Math.max(0, state.seamAllowance);
      const uDimsPdf = getUnitFinishedDims(finished, state.gridLayout);
      const cutSize = finished + 2 * seam;
      const hstCutSize = getHstCutSize();
      const hasHsts = !isStaggeredLayout && state.hstEnabled && state.hstCount > 0;
      const totalPiecesPdf = isStaggeredLayout && state.layoutCells ? state.layoutCells.length : cols * rows;
      const solidCellsTotal = Math.max(0, totalPiecesPdf - (hasHsts ? state.hstCount : 0));
      const quiltW = cols * uDimsPdf.w;
      const quiltH = rows * uDimsPdf.h;

      const title = getCurrentProjectTitle();

      const activeColors = state.palette
        .map((color, idx) => {
          const count = state.usageCounts[idx] || 0;
          const solidCount = state.solidCounts[idx] || 0;
          const hstHalves = state.hstHalfCounts[idx] || 0;
          const hstStarters = state.hstStarterCounts[idx] || 0;
          const match = getFabricCatalogMatch(color.r, color.g, color.b);
          const fabric = calculateColorFabric(solidCount, hstStarters);
          return {
            code: getFabricCode(idx),
            name: color.patternDataUrl ? getFabricDisplayName(color) : match.name,
            konaName: color.patternDataUrl ? getFabricDisplayName(color) : match.konaName,
            patternDataUrl: color.patternDataUrl || null,
            r: color.r,
            g: color.g,
            b: color.b,
            count,
            solidCount,
            hstHalves,
            fabric,
          };
        })
        .filter((c) => c.count > 0);

      const totalTopLen = activeColors.reduce((acc, c) => acc + c.fabric.length * (1 + FABRIC_BUFFER), 0);
      const totalTopFormatted = formatPdfYardage(formatFabricAmount(totalTopLen, unit));

      // 1. Linen Chalk & Sumi Indigo Editorial Header Band
      doc.setFillColor(...PDF_THEME.bg);
      doc.rect(0, 0, pageW, 1.56, "F");
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.022);
      doc.line(0, 1.56, pageW, 1.56);

      if (brandIconDataUrl) {
        doc.addImage(brandIconDataUrl, "PNG", margin, 0.36, 0.38, 0.38);
      }
      const eyeX = brandIconDataUrl ? margin + 0.5 : margin;
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(8.2);
      doc.setTextColor(...PDF_THEME.accent);
      doc.text("Miriam's Quiltcaster / Design Preview Sheet", eyeX, 0.59);

      const dateStr = new Date().toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
      doc.setFont(fonts.sans, "normal");
      doc.setFontSize(7.6);
      doc.setTextColor(...PDF_THEME.textMuted);
      doc.text(dateStr, pageW - margin, 0.59, { align: "right" });

      doc.setFont(fonts.display, "bold");
      doc.setFontSize(22);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text(fitSingleLine(doc, title, contentW), margin, 1.05);

      doc.setFont(fonts.sans, "normal");
      doc.setFontSize(9.2);
      doc.setTextColor(...PDF_THEME.textMuted);
      const pieceSummary = hasHsts
        ? `${solidCellsTotal.toLocaleString()} Squares + ${state.hstCount.toLocaleString()} HSTs`
        : `${(cols * rows).toLocaleString()} Squares`;
      const headerSub = `Finished Dimensions: ${formatPdfMeasure(quiltW, unit)} \u00d7 ${formatPdfMeasure(quiltH, unit)}   /   ${cols} \u00d7 ${rows} Grid (${pieceSummary})   /   ${activeColors.length} Solid Fabrics`;
      doc.text(fitSingleLine(doc, headerSub, contentW), margin, 1.32);

      // 2. Compute Bottom Palette Strip & 4-Stat Spec Bar Coordinates First so Hero Gets Max Space
      const swCols = activeColors.length <= 6 ? 3 : 4;
      const swRows = Math.max(1, Math.ceil(activeColors.length / swCols));
      const swRowH = swRows >= 5 ? 0.29 : 0.34;
      const swGapY = 0.06;
      const swGapX = 0.12;
      const paletteHeaderH = 0.22;
      const paletteBlockH = paletteHeaderH + swRows * swRowH + (swRows - 1) * swGapY;
      const footerTopY = pageH - 0.44;
      const paletteTopY = footerTopY - 0.14 - paletteBlockH;

      const specBarH = 0.62;
      const specBarY = paletteTopY - 0.18 - specBarH;

      // 3. Large Color Quilt Mockup with Architectural Top & Right Dimension Callouts
      const mockup = buildMockupDataUrl({ grayscale: false });
      const heroZoneTop = 1.72;
      const heroZoneBottom = specBarY - 0.16;
      const rulerTopSpace = 0.3;
      const rulerRightSpace = 0.56;
      const matPad = 0.11;

      const maxImgW = Math.max(1.5, contentW - rulerRightSpace - matPad * 2);
      const maxImgH = Math.max(1.5, heroZoneBottom - heroZoneTop - rulerTopSpace - matPad * 2);
      const aspect = mockup.width / Math.max(1, mockup.height);
      let drawW = maxImgW;
      let drawH = drawW / aspect;
      if (drawH > maxImgH) {
        drawH = maxImgH;
        drawW = drawH * aspect;
      }

      const totalVisualW = drawW + rulerRightSpace * 0.65;
      const imgX = margin + (contentW - totalVisualW) / 2;
      const imgY = heroZoneTop + rulerTopSpace + (maxImgH - drawH) / 2;

      // Crisp Sumi Indigo gallery mat frame
      doc.setFillColor(...PDF_THEME.surface);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.015);
      doc.roundedRect(imgX - matPad, imgY - matPad, drawW + matPad * 2, drawH + matPad * 2, 0.02, 0.02, "FD");
      doc.addImage(mockup.dataUrl, "PNG", imgX, imgY, drawW, drawH);

      // Architectural Top Width Dimension Ruler
      const wLabel = formatPdfMeasure(quiltW, unit);
      const topRulerY = imgY - matPad - 0.16;
      doc.setFont(fonts.mono, "bold");
      doc.setFontSize(8.2);
      const wPillW = Math.max(0.56, doc.getTextWidth(wLabel) + 0.22);
      const wPillH = 0.2;
      const wMidX = imgX + drawW / 2;

      doc.setDrawColor(...PDF_THEME.borderStrong);
      doc.setLineWidth(0.009);
      doc.line(imgX, topRulerY - 0.045, imgX, topRulerY + 0.045);
      doc.line(imgX + drawW, topRulerY - 0.045, imgX + drawW, topRulerY + 0.045);
      if (drawW > wPillW + 0.14) {
        doc.line(imgX, topRulerY, wMidX - wPillW / 2 - 0.05, topRulerY);
        doc.line(wMidX + wPillW / 2 + 0.05, topRulerY, imgX + drawW, topRulerY);
      }
      doc.setFillColor(...PDF_THEME.surface);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.011);
      doc.roundedRect(wMidX - wPillW / 2, topRulerY - wPillH / 2, wPillW, wPillH, 0.02, 0.02, "FD");
      doc.setTextColor(...PDF_THEME.ink);
      doc.text(wLabel, wMidX, topRulerY + 0.038, { align: "center" });

      // Architectural Right Height Dimension Ruler
      const hLabel = formatPdfMeasure(quiltH, unit);
      const rightRulerX = imgX + drawW + matPad + 0.24;
      const hPillW = Math.max(0.54, doc.getTextWidth(hLabel) + 0.2);
      const hPillH = 0.2;
      const hMidY = imgY + drawH / 2;

      doc.setDrawColor(...PDF_THEME.borderStrong);
      doc.setLineWidth(0.009);
      doc.line(rightRulerX - 0.045, imgY, rightRulerX + 0.045, imgY);
      doc.line(rightRulerX - 0.045, imgY + drawH, rightRulerX + 0.045, imgY + drawH);
      if (drawH > hPillH + 0.14) {
        doc.line(rightRulerX, imgY, rightRulerX, hMidY - hPillH / 2 - 0.05);
        doc.line(rightRulerX, hMidY + hPillH / 2 + 0.05, rightRulerX, imgY + drawH);
      }
      doc.setFillColor(...PDF_THEME.surface);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.011);
      doc.roundedRect(rightRulerX - hPillW / 2, hMidY - hPillH / 2, hPillW, hPillH, 0.02, 0.02, "FD");
      doc.setTextColor(...PDF_THEME.ink);
      doc.text(hLabel, rightRulerX, hMidY + 0.038, { align: "center" });

      // 4. Key Dimensions & Scope Bar (4 clean columns)
      doc.setFillColor(...PDF_THEME.surface);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.012);
      doc.roundedRect(margin, specBarY, contentW, specBarH, 0.02, 0.02, "FD");

      const specItems = [
        [
          "Finished quilt size",
          `${formatPdfMeasure(quiltW, unit)} \u00d7 ${formatPdfMeasure(quiltH, unit)}`,
          `Width \u00d7 Height`,
          true,
        ],
        [
          "Patchwork grid",
          `${cols} \u00d7 ${rows} units`,
          hasHsts ? `${solidCellsTotal} sq, ${state.hstCount} HST` : `${(cols * rows).toLocaleString()} squares`,
          false,
        ],
        [
          "Finished unit",
          `${formatPdfMeasure(finished, unit)} \u00d7 ${formatPdfMeasure(finished, unit)}`,
          hasHsts
            ? `Cut ${formatPdfMeasure(cutSize, unit)} / ${formatPdfMeasure(hstCutSize, unit)} HST`
            : `Cut ${formatPdfMeasure(cutSize, unit)} (${formatPdfMeasure(seam, unit)} seam)`,
          false,
        ],
        [
          "Est. top fabric",
          `~${totalTopFormatted}`,
          `${activeColors.length} solid fabric${activeColors.length === 1 ? "" : "s"}`,
          false,
        ],
      ];

      const sColW = contentW / 4;
      specItems.forEach(([lbl, mainVal, subVal, accent], idx) => {
        const sx = margin + idx * sColW + 0.14;
        if (idx > 0) {
          doc.setDrawColor(...PDF_THEME.border);
          doc.setLineWidth(0.008);
          doc.line(margin + idx * sColW, specBarY + 0.1, margin + idx * sColW, specBarY + specBarH - 0.1);
        }
        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(7.0);
        doc.setTextColor(...PDF_THEME.textMuted);
        doc.text(lbl, sx, specBarY + 0.19);

        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(9.6);
        doc.setTextColor(...(accent ? PDF_THEME.accent : PDF_THEME.ink));
        doc.text(fitSingleLine(doc, mainVal, sColW - 0.22), sx, specBarY + 0.38);

        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(7.0);
        doc.setTextColor(...PDF_THEME.textMuted);
        doc.text(fitSingleLine(doc, subVal, sColW - 0.22), sx, specBarY + 0.52);
      });

      // 5. Color Story / Fabric Palette Swatch Strip
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(7.8);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text("Color palette & fabric overview", margin, paletteTopY + 0.13);

      const swCellW = (contentW - swGapX * (swCols - 1)) / swCols;
      const swStartY = paletteTopY + paletteHeaderH;

      activeColors.forEach((c, idx) => {
        const col = idx % swCols;
        const row = Math.floor(idx / swCols);
        const cx = margin + col * (swCellW + swGapX);
        const cy = swStartY + row * (swRowH + swGapY);

        doc.setFillColor(...PDF_THEME.bg);
        doc.setDrawColor(...PDF_THEME.border);
        doc.setLineWidth(0.007);
        doc.roundedRect(cx, cy, swCellW, swRowH, 0.02, 0.02, "FD");

        // Color swatch chip with letter badge
        const chipW = 0.34;
        const chipH = swRowH - 0.08;
        drawCodeBadge(doc, fonts, cx + 0.04, cy + 0.04, chipW, chipH, c.code, c.r, c.g, c.b, c.patternDataUrl);

        const textX = cx + chipW + 0.1;
        const maxTxtW = swCellW - chipW - 0.14;
        doc.setFont(fonts.sans, "bold");
        doc.setFontSize(7.6);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(fitSingleLine(doc, c.konaName, maxTxtW), textX, cy + swRowH * 0.43);

        doc.setFont(fonts.sans, "normal");
        doc.setFontSize(6.6);
        doc.setTextColor(...PDF_THEME.textMuted);
        const swMeta =
          c.hstHalves > 0 && c.solidCount > 0
            ? `${c.solidCount} sq, ${c.hstHalves} HST \u2014 ${formatPdfYardage(c.fabric.formatted)}`
            : c.hstHalves > 0
              ? `${c.hstHalves} HST \u2014 ${formatPdfYardage(c.fabric.formatted)}`
              : `${c.solidCount} sq \u2014 ${formatPdfYardage(c.fabric.formatted)}`;
        doc.text(fitSingleLine(doc, swMeta, maxTxtW), textX, cy + swRowH * 0.8);
      });

      // 6. Clean Single-Page Footer
      doc.setDrawColor(...PDF_THEME.border);
      doc.setLineWidth(0.008);
      doc.line(margin, footerTopY, pageW - margin, footerTopY);

      if (brandIconDataUrl) {
        doc.addImage(brandIconDataUrl, "PNG", margin, pageH - 0.38, 0.15, 0.15);
      }
      doc.setFont(fonts.sans, "normal");
      doc.setFontSize(7.4);
      doc.setTextColor(...PDF_THEME.textMuted);
      doc.text(
        "Miriam's Quiltcaster / Concept Design Sheet (export Full Booklet when ready to cut & sew)",
        brandIconDataUrl ? margin + 0.21 : margin,
        pageH - 0.27
      );
      doc.setFont(fonts.mono, "bold");
      doc.text(`${formatPdfMeasure(quiltW, unit)} \u00d7 ${formatPdfMeasure(quiltH, unit)}`, pageW - margin, pageH - 0.27, {
        align: "right",
      });

      const safeFile = title.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "quiltcaster";
      doc.save(`${safeFile}-design-sheet.pdf`);
    } finally {
      if (exportSheetBtn) {
        exportSheetBtn.disabled = false;
        exportSheetBtn.innerHTML = originalBtnHtml;
      }
    }
  }

  if (exportSheetBtn) {
    exportSheetBtn.addEventListener("click", exportDesignSheetPdf);
  }
  exportPdfBtn.addEventListener("click", exportPdfPattern);
  assemblyModeBtns.forEach((btn) => {
    btn.addEventListener("click", () => setAssemblyMode(btn.dataset.assembly));
  });

  // --- Feature 3: More Exports (High-Res 2400px PNG, Vector SVG, "Color Your Own" Line-Art PDF) ---
  const EXPORT_PREFS_KEY = "quiltcaster-export-prefs";
  function loadExportPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(EXPORT_PREFS_KEY) || "null");
      if (raw && typeof raw === "object") {
        if (exportPngSeams && typeof raw.pngSeams === "boolean") exportPngSeams.checked = raw.pngSeams;
        if (exportPngRulers && typeof raw.pngRulers === "boolean") exportPngRulers.checked = raw.pngRulers;
        if (exportColoringLetters && typeof raw.coloringLetters === "boolean") exportColoringLetters.checked = raw.coloringLetters;
      }
    } catch {
      // Ignore storage restrictions
    }
  }
  function saveExportPrefs() {
    try {
      localStorage.setItem(
        EXPORT_PREFS_KEY,
        JSON.stringify({
          pngSeams: exportPngSeams ? exportPngSeams.checked : true,
          pngRulers: exportPngRulers ? exportPngRulers.checked : true,
          coloringLetters: exportColoringLetters ? exportColoringLetters.checked : false,
        })
      );
    } catch {
      // Ignore storage restrictions
    }
  }
  loadExportPrefs();
  [exportPngSeams, exportPngRulers, exportColoringLetters].forEach((cb) => {
    if (cb) cb.addEventListener("change", saveExportPrefs);
  });

  function closeExportMorePopover() {
    if (exportMorePopover) exportMorePopover.hidden = true;
    if (exportMoreBtn) exportMoreBtn.setAttribute("aria-expanded", "false");
  }

  function openExportMorePopover() {
    if (!exportMorePopover) return;
    closeHistoryPopover();
    closeSwatchPopover();
    closeMathPropsPopover();
    closeMathMenuPopover();
    closeMapPopover();
    exportMorePopover.hidden = false;
    if (exportMoreBtn) exportMoreBtn.setAttribute("aria-expanded", "true");
  }

  if (exportMoreBtn) {
    exportMoreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (exportMorePopover && exportMorePopover.hidden) openExportMorePopover();
      else closeExportMorePopover();
    });
  }
  if (exportMoreClose) {
    exportMoreClose.addEventListener("click", closeExportMorePopover);
  }
  document.addEventListener("click", (e) => {
    if (!exportMorePopover || exportMorePopover.hidden) return;
    if (exportMorePopover.contains(e.target)) return;
    if (e.target === exportMoreBtn || (e.target.closest && e.target.closest("#export-more-btn"))) return;
    closeExportMorePopover();
  });

  function getExportFileSlug() {
    return getCurrentProjectTitle().replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "quiltcaster";
  }

  function exportHighResPng() {
    if (!state.image || state.palette.length === 0 || state.gridAssignments.length === 0) return;
    closeExportMorePopover();
    const includeSeams = exportPngSeams ? exportPngSeams.checked : true;
    const includeRulers = exportPngRulers ? exportPngRulers.checked : true;
    const cols = state.cols;
    const rows = state.rows;
    const targetLongEdge = 2400;
    const { cellW, cellH } = getCanvasUnitPixels(cols, rows, targetLongEdge);
    const fp = computeFramePixels(cols, rows, cellW, cellH);

    const quiltOff = document.createElement("canvas");
    quiltOff.width = fp.totalW;
    quiltOff.height = fp.totalH;
    drawFramedQuiltToContext(quiltOff.getContext("2d"), cols, rows, cellW, cellH, {
      grayscale: false,
      showSeams: includeSeams,
    });

    let outCanvas = quiltOff;
    if (includeRulers) {
      const unit = state.unit;
      const uDims = getUnitFinishedDims(Math.max(0.1, state.finishedSquareSize), state.gridLayout);
      const bdrExtra = state.borderEnabled ? 2 * Math.max(0.25, state.borderWidth) : 0;
      const totalWIn = cols * uDims.w + bdrExtra;
      const totalHIn = rows * uDims.h + bdrExtra;
      const wLabel = formatMeasure(totalWIn, unit);
      const hLabel = formatMeasure(totalHIn, unit);

      const sidePad = 76;
      const bottomPad = 92;
      const topPad = 108;
      const rightPad = 128;

      outCanvas = document.createElement("canvas");
      outCanvas.width = fp.totalW + sidePad + rightPad;
      outCanvas.height = fp.totalH + topPad + bottomPad;
      const ctx = outCanvas.getContext("2d");

      ctx.fillStyle = "#f7f8f5";
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

      const qx = sidePad;
      const qy = topPad;
      ctx.save();
      ctx.shadowColor = "rgba(16, 27, 41, 0.16)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 10;
      ctx.drawImage(quiltOff, qx, qy);
      ctx.restore();

      const drawPill = (cx, cy, txt) => {
        ctx.save();
        ctx.font = '700 24px "JetBrains Mono", ui-monospace, monospace';
        const tw = ctx.measureText(txt).width;
        const pw = Math.max(76, tw + 28);
        const ph = 36;
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#101b29";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#101b29";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, cx, cy + 1);
        ctx.restore();
        return { pw, ph };
      };

      // Top width ruler
      const topY = qy - 42;
      const midX = qx + fp.totalW / 2;
      ctx.strokeStyle = "rgba(82, 96, 112, 0.72)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(qx, topY - 12); ctx.lineTo(qx, topY + 12);
      ctx.moveTo(qx + fp.totalW, topY - 12); ctx.lineTo(qx + fp.totalW, topY + 12);
      ctx.moveTo(qx, topY); ctx.lineTo(qx + fp.totalW, topY);
      ctx.stroke();
      drawPill(midX, topY, wLabel);

      // Right height ruler
      const rightX = qx + fp.totalW + 52;
      const midY = qy + fp.totalH / 2;
      ctx.strokeStyle = "rgba(82, 96, 112, 0.72)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rightX - 12, qy); ctx.lineTo(rightX + 12, qy);
      ctx.moveTo(rightX - 12, qy + fp.totalH); ctx.lineTo(rightX + 12, qy + fp.totalH);
      ctx.moveTo(rightX, qy); ctx.lineTo(rightX, qy + fp.totalH);
      ctx.stroke();
      drawPill(rightX, midY, hLabel);

      // Subtle footer title
      ctx.fillStyle = "#526070";
      ctx.font = '600 22px "IBM Plex Sans", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`${getCurrentProjectTitle()} / ${cols}\u00d7${rows} (${wLabel} \u00d7 ${hLabel})`, qx, qy + fp.totalH + 46);
    }

    const fileName = `${getExportFileSlug()}-quilt.png`;
    if (typeof outCanvas.toBlob === "function") {
      outCanvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }, "image/png");
    }
  }

  function exportVectorSvg() {
    if (!state.image || state.palette.length === 0 || state.gridAssignments.length === 0) return;
    closeExportMorePopover();
    const escXml = (str) =>
      String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const fmt = (n) => Number(n.toFixed(4));

    const unit = state.unit;
    const cols = state.cols;
    const rows = state.rows;
    const finished = Math.max(0.1, state.finishedSquareSize);
    const uDims = getUnitFinishedDims(finished, state.gridLayout);
    const centerW = cols * uDims.w;
    const centerH = rows * uDims.h;
    const is225 = Math.abs(state.bindingStripIn - 2.25) < 0.05;
    const bdrW = state.borderEnabled ? Math.max(0.25, state.borderWidth) : 0;
    const bindW = state.bindingEnabled ? (unit === "cm" ? (is225 ? 0.95 : 1.27) : is225 ? 0.375 : 0.5) : 0;
    const pad = bdrW + bindW;
    const totalW = centerW + 2 * pad;
    const totalH = centerH + 2 * pad;

    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(totalW)}${unit}" height="${fmt(totalH)}${unit}" viewBox="0 0 ${fmt(totalW)} ${fmt(totalH)}" shape-rendering="crispEdges">`,
      `  <title>${escXml(getCurrentProjectTitle())} (${cols}x${rows})</title>`,
    ];

    if (bindW > 0) {
      const mat = resolveFrameMaterial(state.bindingSource, state.bindingCustomHex);
      lines.push(`  <g id="binding" fill="${mat.hex}" data-material="${escXml(mat.label)}">`);
      lines.push(`    <polygon points="0,0 ${fmt(totalW)},0 ${fmt(totalW - bindW)},${fmt(bindW)} ${fmt(bindW)},${fmt(bindW)}" />`);
      lines.push(`    <polygon points="0,${fmt(totalH)} ${fmt(bindW)},${fmt(totalH - bindW)} ${fmt(totalW - bindW)},${fmt(totalH - bindW)} ${fmt(totalW)},${fmt(totalH)}" />`);
      lines.push(`    <polygon points="0,0 ${fmt(bindW)},${fmt(bindW)} ${fmt(bindW)},${fmt(totalH - bindW)} 0,${fmt(totalH)}" />`);
      lines.push(`    <polygon points="${fmt(totalW)},0 ${fmt(totalW)},${fmt(totalH)} ${fmt(totalW - bindW)},${fmt(totalH - bindW)} ${fmt(totalW - bindW)},${fmt(bindW)}" />`);
      lines.push("  </g>");
    }

    if (bdrW > 0) {
      const mat = resolveFrameMaterial(state.borderSource, state.borderCustomHex);
      const bx = bindW;
      const by = bindW;
      const bw = totalW - 2 * bindW;
      lines.push(`  <g id="border" fill="${mat.hex}" data-material="${escXml(mat.label)}">`);
      lines.push(`    <rect x="${fmt(bx)}" y="${fmt(by)}" width="${fmt(bw)}" height="${fmt(bdrW)}" />`);
      lines.push(`    <rect x="${fmt(bx)}" y="${fmt(by + bdrW + centerH)}" width="${fmt(bw)}" height="${fmt(bdrW)}" />`);
      lines.push(`    <rect x="${fmt(bx)}" y="${fmt(by + bdrW)}" width="${fmt(bdrW)}" height="${fmt(centerH)}" />`);
      lines.push(`    <rect x="${fmt(bx + bw - bdrW)}" y="${fmt(by + bdrW)}" width="${fmt(bdrW)}" height="${fmt(centerH)}" />`);
      lines.push("  </g>");
    }

    const groups = state.palette.map((c, idx) => ({
      code: getFabricCode(idx),
      name: getFabricDisplayName(c),
      hex: rgbToHex(c.r, c.g, c.b).toUpperCase(),
      isPrint: Boolean(c.patternDataUrl),
      shapes: [],
    }));

    const cfg = getLayoutConfig();
    if (cfg.stagger !== "none" && Array.isArray(state.layoutCells) && state.layoutCells.length > 0) {
      for (let i = 0; i < state.layoutCells.length; i++) {
        const cell = state.layoutCells[i];
        const pA = state.gridAssignments[i] ?? 0;
        const x = pad + cell.x0 * uDims.w;
        const y = pad + cell.y0 * uDims.h;
        const w = (cell.x1 - cell.x0) * uDims.w;
        const h = (cell.y1 - cell.y0) * uDims.h;
        if (groups[pA]) {
          groups[pA].shapes.push(`    <rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" />`);
        }
      }
    } else {
      const uw = uDims.w;
      const uh = uDims.h;
      for (let r = 0; r < rows; r++) {
        const y = pad + r * uh;
        for (let c = 0; c < cols; c++) {
          const x = pad + c * uw;
          const idx = r * cols + c;
          const t = state.cellTypes[idx] || 0;
          const pA = state.gridAssignments[idx] ?? 0;
          if (t === 0) {
            if (groups[pA]) {
              groups[pA].shapes.push(`    <rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(uw)}" height="${fmt(uh)}" />`);
            }
          } else if (t === 1) {
            const pB = state.gridAssignmentsB[idx] ?? pA;
            if (groups[pA]) {
              groups[pA].shapes.push(`    <polygon points="${fmt(x)},${fmt(y)} ${fmt(x + uw)},${fmt(y)} ${fmt(x)},${fmt(y + uh)}" />`);
            }
            if (groups[pB]) {
              groups[pB].shapes.push(`    <polygon points="${fmt(x + uw)},${fmt(y)} ${fmt(x + uw)},${fmt(y + uh)} ${fmt(x)},${fmt(y + uh)}" />`);
            }
          } else {
            const pB = state.gridAssignmentsB[idx] ?? pA;
            if (groups[pA]) {
              groups[pA].shapes.push(`    <polygon points="${fmt(x)},${fmt(y)} ${fmt(x)},${fmt(y + uh)} ${fmt(x + uw)},${fmt(y + uh)}" />`);
            }
            if (groups[pB]) {
              groups[pB].shapes.push(`    <polygon points="${fmt(x)},${fmt(y)} ${fmt(x + uw)},${fmt(y)} ${fmt(x + uw)},${fmt(y + uh)}" />`);
            }
          }
        }
      }
    }

    groups.forEach((g) => {
      if (g.shapes.length === 0) return;
      const printTitle = g.isPrint ? `${g.name} (Custom Print)` : g.name;
      lines.push(`  <g id="fabric-${g.code}" data-name="${escXml(g.name)}" fill="${g.hex}">`);
      lines.push(`    <title>Fabric ${g.code}: ${escXml(printTitle)}</title>`);
      lines.push(...g.shapes);
      lines.push("  </g>");
    });

    lines.push("</svg>");
    const blob = new Blob([lines.join("\n")], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${getExportFileSlug()}-quilt.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function exportColoringPagePdf() {
    if (!state.image || state.palette.length === 0 || state.gridAssignments.length === 0) return;
    if (!window.jspdf || !window.jspdf.jsPDF) {
      showError("PDF export library is still loading. Please try again in a moment.");
      return;
    }
    closeExportMorePopover();
    const btn = exportColoringPdfBtn;
    const origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Generating PDF...";
    }
    try {
      const fontData = await loadPdfFonts();
      const { jsPDF } = window.jspdf;
      const isA4 = pageSizeSelect.value === "a4";
      const unit = state.unit;
      const cols = state.cols;
      const rows = state.rows;
      const finished = Math.max(0.1, state.finishedSquareSize);
      const uDims = getUnitFinishedDims(finished, state.gridLayout);
      const centerW = cols * uDims.w;
      const centerH = rows * uDims.h;
      const is225 = Math.abs(state.bindingStripIn - 2.25) < 0.05;
      const bdrW = state.borderEnabled ? Math.max(0.25, state.borderWidth) : 0;
      const bindW = state.bindingEnabled ? (unit === "cm" ? (is225 ? 0.95 : 1.27) : is225 ? 0.375 : 0.5) : 0;
      const pad = bdrW + bindW;
      const totalW = centerW + 2 * pad;
      const totalH = centerH + 2 * pad;

      const landscape = totalW > totalH * 1.12;
      const doc = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "in", format: isA4 ? "a4" : "letter" });
      const fonts = registerPdfFonts(doc, fontData);
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 0.55;
      const contentW = pageW - margin * 2;
      const includeLetters = exportColoringLetters ? exportColoringLetters.checked : false;

      // Header
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(8.0);
      doc.setTextColor(...PDF_THEME.accent);
      doc.text("Color Your Own Quilt Plan / Miriam's Quiltcaster", margin, 0.48);

      doc.setFont(fonts.display, "bold");
      doc.setFontSize(17);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text(fitSingleLine(doc, getCurrentProjectTitle(), contentW - 2.2), margin, 0.76);

      doc.setFont(fonts.mono, "bold");
      doc.setFontSize(8.2);
      doc.setTextColor(...PDF_THEME.textMuted);
      doc.text(
        `${formatPdfMeasure(totalW, unit)} \u00d7 ${formatPdfMeasure(totalH, unit)} (${cols}\u00d7${rows})`,
        pageW - margin,
        0.74,
        { align: "right" }
      );

      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(0.018);
      doc.line(margin, 0.88, pageW - margin, 0.88);

      // Reserve clean bottom strip for blank swatch boxes
      const activeSwatches = [];
      state.palette.forEach((_, idx) => {
        if ((state.usageCounts[idx] || 0) > 0) activeSwatches.push(getFabricCode(idx));
      });
      if (state.borderEnabled) activeSwatches.push("Bdr");
      if (state.bindingEnabled) activeSwatches.push("Bnd");
      const keyCols = Math.min(8, Math.max(4, activeSwatches.length));
      const keyRows = Math.max(1, Math.ceil(activeSwatches.length / keyCols));
      const keyRowH = 0.34;
      const keyTopY = pageH - margin - 0.16 - keyRows * keyRowH - 0.24;

      const drawTopY = 1.04;
      const maxDrawH = Math.max(1.8, keyTopY - drawTopY - 0.14);
      const scale = Math.min(contentW / totalW, maxDrawH / totalH);
      const drawW = totalW * scale;
      const drawH = totalH * scale;
      const ox = margin + (contentW - drawW) / 2;
      const oy = drawTopY + (maxDrawH - drawH) / 2;
      const pxPad = pad * scale;
      const pxBind = bindW * scale;
      const pxBdr = bdrW * scale;

      // Outer white canvas + crisp Sumi Indigo line art
      doc.setFillColor(...PDF_THEME.surface);
      doc.setDrawColor(...PDF_THEME.ink);
      doc.setLineWidth(cols > 80 ? 0.004 : 0.009);
      doc.rect(ox, oy, drawW, drawH, "FD");

      if (pxBind > 0) {
        doc.line(ox, oy, ox + pxBind, oy + pxBind);
        doc.line(ox + drawW, oy, ox + drawW - pxBind, oy + pxBind);
        doc.line(ox, oy + drawH, ox + pxBind, oy + drawH - pxBind);
        doc.line(ox + drawW, oy + drawH, ox + drawW - pxBind, oy + drawH - pxBind);
        doc.rect(ox + pxBind, oy + pxBind, drawW - 2 * pxBind, drawH - 2 * pxBind, "S");
      }
      if (pxBdr > 0) {
        const bx = ox + pxBind;
        const by = oy + pxBind;
        const bw = drawW - 2 * pxBind;
        const innerX = ox + pxPad;
        const innerY = oy + pxPad;
        const innerW = centerW * scale;
        const innerH = centerH * scale;
        doc.line(bx, innerY, bx + bw, innerY);
        doc.line(bx, innerY + innerH, bx + bw, innerY + innerH);
        doc.line(innerX, innerY, innerX, innerY + innerH);
        doc.line(innerX + innerW, innerY, innerX + innerW, innerY + innerH);
      }

      const gx0 = ox + pxPad;
      const gy0 = oy + pxPad;
      const cellWIn = uDims.w * scale;
      const cellHIn = uDims.h * scale;
      const cellMinIn = Math.min(cellWIn, cellHIn);
      doc.setLineWidth(cols > 80 ? 0.0035 : 0.0075);

      const cfg = getLayoutConfig();
      if (cfg.stagger !== "none" && Array.isArray(state.layoutCells) && state.layoutCells.length > 0) {
        for (let i = 0; i < state.layoutCells.length; i++) {
          const cell = state.layoutCells[i];
          const rx = gx0 + cell.x0 * cellWIn;
          const ry = gy0 + cell.y0 * cellHIn;
          const rw = (cell.x1 - cell.x0) * cellWIn;
          const rh = (cell.y1 - cell.y0) * cellHIn;
          doc.setDrawColor(...PDF_THEME.ink);
          doc.rect(rx, ry, rw, rh, "S");
          if (includeLetters && cellMinIn >= 0.14) {
            const code = getFabricCode(state.gridAssignments[i] ?? 0);
            doc.setFont(fonts.mono, "bold");
            doc.setFontSize(Math.min(7.5, Math.max(4.5, cellMinIn * 24)));
            doc.setTextColor(...PDF_THEME.borderStrong);
            doc.text(cell.isHalf ? `${code}½` : code, rx + rw / 2, ry + rh * 0.64, { align: "center" });
          }
        }
      } else {
        for (let r = 0; r < rows; r++) {
          const ry = gy0 + r * cellHIn;
          for (let c = 0; c < cols; c++) {
            const rx = gx0 + c * cellWIn;
            const idx = r * cols + c;
            const t = state.cellTypes[idx] || 0;
            doc.setDrawColor(...PDF_THEME.ink);
            doc.rect(rx, ry, cellWIn, cellHIn, "S");
            if (t === 1) {
              doc.line(rx, ry + cellHIn, rx + cellWIn, ry);
            } else if (t === 2) {
              doc.line(rx, ry, rx + cellWIn, ry + cellHIn);
            }
            if (includeLetters && cellMinIn >= 0.14) {
              const cA = getFabricCode(state.gridAssignments[idx] ?? 0);
              doc.setFont(fonts.mono, "bold");
              doc.setTextColor(...PDF_THEME.borderStrong);
              if (t === 0) {
                doc.setFontSize(Math.min(7.5, Math.max(4.5, cellMinIn * 24)));
                doc.text(cA, rx + cellWIn / 2, ry + cellHIn * 0.64, { align: "center" });
              } else {
                const cB = getFabricCode(state.gridAssignmentsB[idx] ?? 0);
                doc.setFontSize(Math.min(5.6, Math.max(3.8, cellMinIn * 15)));
                if (t === 1) {
                  doc.text(cA, rx + cellWIn * 0.27, ry + cellHIn * 0.37, { align: "center" });
                  doc.text(cB, rx + cellWIn * 0.73, ry + cellHIn * 0.85, { align: "center" });
                } else {
                  doc.text(cA, rx + cellWIn * 0.27, ry + cellHIn * 0.85, { align: "center" });
                  doc.text(cB, rx + cellWIn * 0.73, ry + cellHIn * 0.37, { align: "center" });
                }
              }
            }
          }
        }
      }

      // Blank Swatch Key Boxes for colored pencils or taped fabric snips
      doc.setFont(fonts.sans, "bold");
      doc.setFontSize(7.8);
      doc.setTextColor(...PDF_THEME.ink);
      doc.text("Fabric Coloring Key (color boxes or tape fabric swatches)", margin, keyTopY + 0.12);

      const boxGap = 0.1;
      const slotW = (contentW - boxGap * (keyCols - 1)) / keyCols;
      const startKeyY = keyTopY + 0.22;
      activeSwatches.forEach((lbl, i) => {
        const kc = i % keyCols;
        const kr = Math.floor(i / keyCols);
        const sx = margin + kc * (slotW + boxGap);
        const sy = startKeyY + kr * keyRowH;
        doc.setFillColor(...PDF_THEME.surface);
        doc.setDrawColor(...PDF_THEME.ink);
        doc.setLineWidth(0.01);
        doc.roundedRect(sx, sy, 0.26, 0.26, 0.02, 0.02, "FD");
        doc.setFont(fonts.mono, "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(...PDF_THEME.ink);
        doc.text(lbl, sx + 0.13, sy + 0.175, { align: "center" });
        doc.setDrawColor(...PDF_THEME.borderStrong);
        doc.setLineWidth(0.007);
        doc.line(sx + 0.32, sy + 0.22, sx + slotW - 0.04, sy + 0.22);
      });

      doc.save(`${getExportFileSlug()}-coloring-page.pdf`);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }

  if (exportPngBtn) exportPngBtn.addEventListener("click", exportHighResPng);
  if (exportSvgBtn) exportSvgBtn.addEventListener("click", exportVectorSvg);
  if (exportColoringPdfBtn) exportColoringPdfBtn.addEventListener("click", exportColoringPagePdf);

  // Auto-detect default region mode from browser signals (IANA timezone + Intl locale + navigator.languages)
  function detectDefaultRegionMode() {
    const US_REGION_RE = /-(US|CA|MX|PH|PR|VI|GU|AS|MP|UM|LR|MM)(?:$|[-_])/i;
    const US_TZ_RE =
      /^(?:US\/|Pacific\/Honolulu$|America\/(?:New_York|Detroit|Kentucky\/|Indiana\/|Chicago|Menominee|North_Dakota\/|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Puerto_Rico|Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Mexico_City|Monterrey|Tijuana|Cancun)$)/;

    let intlLocale = "";
    let timeZone = "";
    try {
      const opts = Intl.DateTimeFormat().resolvedOptions();
      intlLocale = String(opts.locale || "");
      timeZone = String(opts.timeZone || "");
    } catch {
      // Ignore if Intl is unavailable
    }

    // 1. Timezone is the strongest physical-location signal (even if browser UI language is en-US)
    if (timeZone) {
      if (US_TZ_RE.test(timeZone)) return "us";
      if (/^(?:Europe|Asia|Australia|Africa|Antarctica|Indian)\//.test(timeZone)) return "metric";
      if (/^Pacific\//.test(timeZone) && timeZone !== "Pacific/Honolulu") return "metric";
      if (/^America\//.test(timeZone)) return "metric";
    }

    // 2. Fall back to Intl locale and navigator.languages / navigator.language
    const locales = [
      intlLocale,
      ...(Array.isArray(navigator.languages) ? navigator.languages : []),
      navigator.language || "",
    ].filter(Boolean);

    for (const loc of locales) {
      if (US_REGION_RE.test(loc)) return "us";
      if (/-[A-Z]{2}(?:$|[-_])/i.test(loc)) return "metric";
    }

    return "us";
  }

  // Global default: remember explicit user choice in localStorage, otherwise auto-detect from browser
  let initialRegion = null;
  try {
    const savedRegion = localStorage.getItem("quiltcaster-region");
    if (savedRegion === "us" || savedRegion === "metric") initialRegion = savedRegion;
  } catch {
    // Ignore storage restrictions
  }
  if (!initialRegion) {
    initialRegion = detectDefaultRegionMode();
  }
  setGlobalRegionMode(initialRegion, { convertValues: initialRegion === "metric", record: false, persist: false });

  // Save / open patterns
  savePatternBtn.addEventListener("click", savePattern);
  if (browseImageBtn) {
    browseImageBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      fileInput.click();
    });
  }
  if (blankQuiltBtn) {
    blankQuiltBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      startBlankQuilt();
    });
  }
  const openPatternPicker = (e) => {
    if (e) e.stopPropagation();
    patternInput.click();
  };
  openPatternBtn.addEventListener("click", openPatternPicker);
  openPatternBtnTop.addEventListener("click", openPatternPicker);
  patternInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) loadPatternFile(file);
    patternInput.value = "";
  });

  // Keyboard shortcuts:
  //   Cmd/Ctrl + S (Save), Cmd/Ctrl + Z (Undo), Cmd/Ctrl + Shift + Z / Ctrl + Y (Redo)
  //   Drawing tools (when not typing): P (Paint mode), B (Fabric brush), / (/ HST), \ (\ HST),
  //   G or F (Flood fill), E (Reset / Background A), T (Auto Edge on photos),
  //   [ / ] (Brush size 1x1 / 3x3 / 5x5), 1-9 (Pick Fabric A-I), S (Toggle seams), Esc (Close popover / exit paint)
  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement ? document.activeElement.tagName : "";
    const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable;

    if (e.key === "Escape") {
      const hadPopover =
        (historyPopover && !historyPopover.hidden) ||
        (swatchPopover && !swatchPopover.hidden) ||
        (mathPropsPopover && !mathPropsPopover.hidden) ||
        (mathMenuPopover && !mathMenuPopover.hidden) ||
        (mapPopover && !mapPopover.hidden) ||
        (exportMorePopover && !exportMorePopover.hidden);
      closeHistoryPopover();
      closeSwatchPopover();
      closeMathPropsPopover();
      closeMathMenuPopover();
      closeMapPopover();
      closeExportMorePopover();
      if (!hadPopover && !isTyping) {
        if (state.paintMode) setPaintMode(false);
        if (state.panMode) setPanMode(false);
      }
      return;
    }
    if (!state.image) return;

    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mod) {
      if (key === "s") {
        e.preventDefault();
        savePattern();
        return;
      }
      if (isTyping) return;
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        redo();
      }
      return;
    }

    // Single-key drawing shortcuts (ignore when typing or holding Alt, or while crop modal is open)
    if (isTyping || e.altKey || (cropStage && !cropStage.hidden)) return;

    if (key === "p") {
      e.preventDefault();
      setPaintMode(!state.paintMode);
    } else if (key === "h") {
      e.preventDefault();
      setPanMode(!state.panMode);
    } else if (e.code === "Space" && !e.repeat && state.paintMode) {
      e.preventDefault();
      spaceTempPan = true;
      spaceReturnToPaint = true;
      setPanMode(true);
    } else if (e.code === "Space" && !e.repeat && !state.paintMode && (state.viewportZoom || 1) > 1.01) {
      e.preventDefault();
      spaceTempPan = true;
      spaceReturnToPaint = false;
      syncCanvasDragCursor();
    } else if (e.key === "=" || e.key === "+") {
      e.preventDefault();
      setViewportZoom((state.viewportZoom || 1) * 1.25);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      setViewportZoom((state.viewportZoom || 1) / 1.25);
    } else if (e.key === "0") {
      e.preventDefault();
      setViewportZoom(1);
    } else if (key === "b") {
      e.preventDefault();
      setPaintMode(true, "color");
    } else if (e.key === "/") {
      e.preventDefault();
      setPaintMode(true, "hst-slash");
    } else if (e.key === "\\") {
      e.preventDefault();
      setPaintMode(true, "hst-back");
    } else if (key === "g" || key === "f") {
      e.preventDefault();
      setPaintMode(true, "fill");
    } else if (key === "i") {
      e.preventDefault();
      setPaintMode(true, "eyedropper");
    } else if (key === "m") {
      e.preventDefault();
      setPaintMode(true, "smooth");
    } else if (key === "t" && !state.isBlankQuilt) {
      e.preventDefault();
      setPaintMode(true, "hst");
    } else if (key === "e") {
      e.preventDefault();
      if (state.isBlankQuilt) {
        state.paintFabricIdx = 0; // Background Fabric A as eraser on blank quilt
        setPaintMode(true, "color");
        renderPaintFabricStrip();
      } else {
        setPaintMode(true, "auto");
      }
    } else if (e.key === "[") {
      if (!state.paintMode) return;
      e.preventDefault();
      setPaintSize(state.paintSize === 5 ? 3 : 1);
    } else if (e.key === "]") {
      if (!state.paintMode) return;
      e.preventDefault();
      setPaintSize(state.paintSize === 1 ? 3 : 5);
    } else if (key === "s") {
      e.preventDefault();
      setSeamLinesVisible(!state.showSeamLines);
      renderQuilt();
      recordHistory(state.showSeamLines ? "Showed seam lines" : "Hid seam lines");
    } else if (key === "r") {
      e.preventDefault();
      setRulerOverlayVisible(!state.showRulerOverlay);
      renderQuilt();
      recordHistory(state.showRulerOverlay ? "Showed quilting ruler grid" : "Hid quilting ruler grid");
    } else if (/^[1-9]$/.test(e.key) && state.paintMode) {
      const idx = Number(e.key) - 1;
      if (idx < state.palette.length) {
        e.preventDefault();
        state.paintFabricIdx = idx;
        if (state.paintBrush === "hst" || state.paintBrush === "auto" || state.paintBrush === "square") {
          setPaintBrush("color");
        }
        renderPaintFabricStrip();
        updatePaintToolbarUI();
        redrawPreviewWithOverlayOnly();
      }
    }
  });

  // --- Interactive Non-Destructive Image Cropping ---

  // Inner canvas padding (px) around the photo so edge/corner handles are never clipped
  const CROP_PAD = 16;
  let draftCrop = { x: 0, y: 0, w: 1, h: 1 };
  let cropAspect = null; // null for free, or desired (pixelW / pixelH) ratio
  let cropDrag = null;
  let cropHoverMode = null; // Currently hovered handle or 'move'

  function formatTargetSizeBadge() {
    if (!state.targetQuiltSize) return "";
    const dims = `${formatMeasure(state.cols * state.finishedSquareSize, state.unit)} × ${formatMeasure(
      state.rows * state.finishedSquareSize,
      state.unit
    )}`;
    return state.targetQuiltSize.label ? `${state.targetQuiltSize.label} · ${dims}` : dims;
  }

  function updateCropLockUI(activeAspect = null) {
    const hasTarget = !!state.targetQuiltSize;
    if (cropQuiltSizeBtn) {
      cropQuiltSizeBtn.hidden = !hasTarget;
      cropQuiltSizeBtn.textContent =
        hasTarget && state.targetQuiltSize.label ? state.targetQuiltSize.label : "Quilt Size";
    }
    if (activeAspect !== null) {
      cropAspectBtns.forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.aspect === activeAspect);
      });
    }
    if (cropSubtitle) {
      const isQuiltLocked =
        hasTarget &&
        cropAspect !== null &&
        Math.abs(cropAspect - state.targetQuiltSize.w / state.targetQuiltSize.h) < 0.01;
      if (isQuiltLocked) {
        cropSubtitle.textContent = `Locked to ${formatTargetSizeBadge()} · drag to frame`;
      } else {
        cropSubtitle.textContent = "Drag handles or inside box to frame your quilt";
      }
    }
  }

  function setCropAspectButton(aspectStr) {
    if (aspectStr === "quilt" && state.targetQuiltSize && state.image) {
      const ratio = state.targetQuiltSize.w / state.targetQuiltSize.h;
      cropAspect = ratio;
      fitDraftCropToAspect(ratio, 0.86);
      updateCropLockUI("quilt");
      renderCropCanvas();
      return;
    }
    cropAspectBtns.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.aspect === aspectStr);
    });
    if (aspectStr === "free") {
      cropAspect = null;
      updateCropLockUI("free");
      renderCropCanvas();
      return;
    }
    const ratio = parseFloat(aspectStr);
    if (!Number.isFinite(ratio) || !state.image) {
      cropAspect = null;
      updateCropLockUI("free");
      return;
    }
    cropAspect = ratio;
    // Cap preset selection to 78% of image so user can immediately reposition it in any direction
    fitDraftCropToAspect(ratio, 0.78);
    updateCropLockUI(aspectStr);
    renderCropCanvas();
  }

  function fitDraftCropToAspect(pixelRatio, maxBound = 1, driveAxis = "auto") {
    if (!state.image) return;
    const imgAspect = state.image.naturalWidth / state.image.naturalHeight;
    // Normalized w / h ratio so that (w * natW) / (h * natH) === pixelRatio
    const normRatio = pixelRatio / imgAspect;

    const cx = draftCrop.x + draftCrop.w / 2;
    const cy = draftCrop.y + draftCrop.h / 2;

    let w = Math.min(maxBound, draftCrop.w);
    let h = Math.min(maxBound, draftCrop.h);

    if (driveAxis === "h") {
      w = h * normRatio;
    } else if (driveAxis === "w") {
      h = w / normRatio;
    } else {
      // Fit within current bounds and maxBound
      if (w / normRatio <= maxBound) {
        h = w / normRatio;
      } else {
        h = maxBound;
        w = h * normRatio;
      }
    }

    if (h > maxBound) {
      h = maxBound;
      w = h * normRatio;
    }
    if (w > maxBound) {
      w = maxBound;
      h = w / normRatio;
    }

    const minSize = 0.08;
    if (w < minSize) {
      w = minSize;
      h = w / normRatio;
    }
    if (h < minSize) {
      h = minSize;
      w = h * normRatio;
    }

    let x = Math.max(0, Math.min(1 - w, cx - w / 2));
    let y = Math.max(0, Math.min(1 - h, cy - h / 2));
    draftCrop = { x, y, w, h };
  }

  function openCropStage() {
    if (!state.image) return;
    const isFullUnmodified =
      state.crop.x < 0.002 &&
      state.crop.y < 0.002 &&
      state.crop.w > 0.996 &&
      state.crop.h > 0.996;
    // Start at an 80% centered frame on first open so there's immediate room on all 4 sides to reposition
    draftCrop = isFullUnmodified
      ? { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }
      : { ...state.crop };

    if (state.targetQuiltSize) {
      cropAspect = state.targetQuiltSize.w / state.targetQuiltSize.h;
      fitDraftCropToAspect(cropAspect, isFullUnmodified ? 0.84 : 1);
      updateCropLockUI("quilt");
    } else {
      cropAspect = null;
      updateCropLockUI("free");
    }

    const img = state.image;
    const maxDim = 820;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const imgW = Math.max(120, Math.round(img.naturalWidth * scale));
    const imgH = Math.max(120, Math.round(img.naturalHeight * scale));
    // Add padding around the image so corner handles are never clipped at the canvas edge
    cropCanvas.width = imgW + CROP_PAD * 2;
    cropCanvas.height = imgH + CROP_PAD * 2;

    previewToolbar.hidden = true;
    canvasFrame.hidden = true;
    exportBar.hidden = true;
    cropStage.hidden = false;
    closeExportMorePopover();
    hideHoverCellHud();

    renderCropCanvas();
  }

  function closeCropStage() {
    cropStage.hidden = true;
    previewToolbar.hidden = false;
    canvasFrame.hidden = false;
    exportBar.hidden = false;
    cropDrag = null;
  }

  function applyCrop() {
    if (!state.image) return;
    state.crop = { ...draftCrop };
    // If the user unlocked or changed the crop aspect ratio away from the specified quilt size,
    // clear the locked target size (while keeping finished square size fixed).
    if (state.targetQuiltSize) {
      const croppedW = state.crop.w * state.image.naturalWidth;
      const croppedH = Math.max(1, state.crop.h * state.image.naturalHeight);
      const actualAspect = croppedW / croppedH;
      const targetAspect = state.targetQuiltSize.w / state.targetQuiltSize.h;
      if (Math.abs(actualAspect - targetAspect) / targetAspect > 0.04) {
        state.targetQuiltSize = null;
        if (quiltPresetSelect) quiltPresetSelect.value = "custom";
      }
    }
    closeCropStage();
    rebuildSampleBuffer();

    if (cropReextractToggle.checked) {
      const targetColors = Number(paletteSizeSlider.value);
      state.palette = extractPalette(state.samplePixels, targetColors);
    }

    computeSquareAverages();
    renderPaletteSwatches();
    renderQuilt();
    recordHistory("Applied crop");
  }

  function getCropHandles(bx, by, bw, bh) {
    const mx = bx + bw / 2;
    const my = by + bh / 2;
    const rx = bx + bw;
    const by2 = by + bh;
    return [
      { id: "nw", x: bx, y: by },
      { id: "ne", x: rx, y: by },
      { id: "se", x: rx, y: by2 },
      { id: "sw", x: bx, y: by2 },
      { id: "n", x: mx, y: by },
      { id: "e", x: rx, y: my },
      { id: "s", x: mx, y: by2 },
      { id: "w", x: bx, y: my },
    ];
  }

  function renderCropCanvas() {
    if (!state.image || cropStage.hidden) return;
    const cw = cropCanvas.width;
    const ch = cropCanvas.height;
    const iw = cw - CROP_PAD * 2;
    const ih = ch - CROP_PAD * 2;

    cropCtx.clearRect(0, 0, cw, ch);
    cropCtx.fillStyle = "#101b29";
    cropCtx.fillRect(0, 0, cw, ch);
    cropCtx.drawImage(state.image, CROP_PAD, CROP_PAD, iw, ih);

    // Dim outside area
    cropCtx.fillStyle = "rgba(16, 27, 41, 0.62)";
    cropCtx.fillRect(0, 0, cw, ch);

    const bx = CROP_PAD + draftCrop.x * iw;
    const by = CROP_PAD + draftCrop.y * ih;
    const bw = draftCrop.w * iw;
    const bh = draftCrop.h * ih;

    // Bright cropped area
    cropCtx.save();
    cropCtx.beginPath();
    cropCtx.rect(bx, by, bw, bh);
    cropCtx.clip();
    cropCtx.drawImage(state.image, CROP_PAD, CROP_PAD, iw, ih);

    // Rule of thirds lines
    cropCtx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    cropCtx.lineWidth = 1;
    cropCtx.beginPath();
    for (let i = 1; i <= 2; i++) {
      const gx = bx + (bw * i) / 3;
      const gy = by + (bh * i) / 3;
      cropCtx.moveTo(gx, by);
      cropCtx.lineTo(gx, by + bh);
      cropCtx.moveTo(bx, gy);
      cropCtx.lineTo(bx + bw, gy);
    }
    cropCtx.stroke();
    cropCtx.restore();

    // Crisp crop border
    cropCtx.strokeStyle = "#ffffff";
    cropCtx.lineWidth = 2.5;
    cropCtx.strokeRect(bx, by, bw, bh);

    // Live quilt dimension pill on the crop frame so users see exact dimensions while framing
    const cropRows = Math.max(1, Math.round((state.cols * bh) / Math.max(1, bw)));
    const liveW = state.cols * state.finishedSquareSize;
    const liveH = cropRows * state.finishedSquareSize;
    const dimLabel =
      state.targetQuiltSize &&
      cropAspect !== null &&
      Math.abs(cropAspect - state.targetQuiltSize.w / state.targetQuiltSize.h) < 0.01 &&
      state.targetQuiltSize.label
        ? `${state.targetQuiltSize.label} · ${formatMeasure(liveW, state.unit)} × ${formatMeasure(liveH, state.unit)}`
        : `${formatMeasure(liveW, state.unit)} × ${formatMeasure(liveH, state.unit)}`;
    cropCtx.save();
    cropCtx.font = "600 12px 'JetBrains Mono', ui-monospace, monospace";
    const textW = cropCtx.measureText(dimLabel).width;
    const pillW = textW + 18;
    const pillH = 22;
    const pillX = Math.max(CROP_PAD + 4, Math.min(cw - CROP_PAD - pillW - 4, bx + (bw - pillW) / 2));
    const pillY = by + 10 + pillH < by + bh - 24 ? by + 10 : Math.max(4, by - pillH - 6);
    cropCtx.fillStyle = "rgba(16, 27, 41, 0.86)";
    cropCtx.beginPath();
    if (cropCtx.roundRect) {
      cropCtx.roundRect(pillX, pillY, pillW, pillH, 11);
    } else {
      cropCtx.rect(pillX, pillY, pillW, pillH);
    }
    cropCtx.fill();
    cropCtx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    cropCtx.lineWidth = 1;
    cropCtx.stroke();
    cropCtx.fillStyle = "#ffffff";
    cropCtx.textAlign = "center";
    cropCtx.textBaseline = "middle";
    cropCtx.fillText(dimLabel, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
    cropCtx.restore();

    // Center 4-way move handle badge (visual indicator that dragging inside repositions the box)
    const activeMode = cropDrag ? cropDrag.mode : cropHoverMode;
    const isMoveActive = activeMode === "move";
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    cropCtx.save();
    cropCtx.beginPath();
    cropCtx.arc(cx, cy, isMoveActive ? 17 : 15, 0, Math.PI * 2);
    cropCtx.fillStyle = isMoveActive ? "rgba(29, 78, 137, 0.92)" : "rgba(16, 27, 41, 0.74)";
    cropCtx.fill();
    cropCtx.lineWidth = 2;
    cropCtx.strokeStyle = "#ffffff";
    cropCtx.stroke();

    // Draw 4-way move arrows inside center badge
    cropCtx.beginPath();
    const arm = 7.5;
    const head = 3;
    // Horizontal & vertical cross
    cropCtx.moveTo(cx - arm, cy);
    cropCtx.lineTo(cx + arm, cy);
    cropCtx.moveTo(cx, cy - arm);
    cropCtx.lineTo(cx, cy + arm);
    // Arrowheads
    cropCtx.moveTo(cx - arm + head, cy - head);
    cropCtx.lineTo(cx - arm, cy);
    cropCtx.lineTo(cx - arm + head, cy + head);
    cropCtx.moveTo(cx + arm - head, cy - head);
    cropCtx.lineTo(cx + arm, cy);
    cropCtx.lineTo(cx + arm - head, cy + head);
    cropCtx.moveTo(cx - head, cy - arm + head);
    cropCtx.lineTo(cx, cy - arm);
    cropCtx.lineTo(cx + head, cy - arm + head);
    cropCtx.moveTo(cx - head, cy + arm - head);
    cropCtx.lineTo(cx, cy + arm);
    cropCtx.lineTo(cx + head, cy + arm - head);
    cropCtx.stroke();
    cropCtx.restore();

    // Corner and mid-edge handles (sized clearly for touch & desktop, with hover/active highlight)
    const handles = getCropHandles(bx, by, bw, bh);
    handles.forEach((h) => {
      const isHovered = activeMode === h.id;
      const baseR = h.id.length === 2 ? 10 : 7.5;
      const r = isHovered ? baseR + 2.5 : baseR;
      cropCtx.beginPath();
      cropCtx.arc(h.x, h.y, r, 0, Math.PI * 2);
      cropCtx.fillStyle = isHovered ? "#1d4e89" : "#ffffff";
      cropCtx.fill();
      cropCtx.lineWidth = 2.5;
      cropCtx.strokeStyle = isHovered ? "#ffffff" : "#1d4e89";
      cropCtx.stroke();
    });
  }

  function clientToCropNorm(clientX, clientY) {
    const rect = cropCanvas.getBoundingClientRect();
    const scaleX = cropCanvas.width / Math.max(1, rect.width);
    const scaleY = cropCanvas.height / Math.max(1, rect.height);
    const padCssX = CROP_PAD / scaleX;
    const padCssY = CROP_PAD / scaleY;
    const imgCssW = Math.max(1, rect.width - padCssX * 2);
    const imgCssH = Math.max(1, rect.height - padCssY * 2);

    const nx = Math.max(0, Math.min(1, (clientX - rect.left - padCssX) / imgCssW));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top - padCssY) / imgCssH));
    return {
      nx,
      ny,
      px: clientX - rect.left,
      py: clientY - rect.top,
      padCssX,
      padCssY,
      imgCssW,
      imgCssH,
    };
  }

  function hitTestCropTarget(clientX, clientY, isTouch) {
    const { nx, ny, px, py, padCssX, padCssY, imgCssW, imgCssH } = clientToCropNorm(clientX, clientY);
    const bx = padCssX + draftCrop.x * imgCssW;
    const by = padCssY + draftCrop.y * imgCssH;
    const bw = draftCrop.w * imgCssW;
    const bh = draftCrop.h * imgCssH;

    // 1. Center move badge ALWAYS repositions the selection, even when the crop box is small
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    const centerRadius = isTouch ? 26 : 18;
    if ((px - cx) * (px - cx) + (py - cy) * (py - cy) <= centerRadius * centerRadius) {
      return { mode: "move", nx, ny };
    }

    // 2. Check 8 border handles (cap hit radius to 28% of box dimension so interior remains draggable)
    const maxHandleRad = Math.max(12, Math.min(bw, bh) * 0.28);
    const hitRadius = Math.min(maxHandleRad, isTouch ? 30 : 20);
    const handles = getCropHandles(bx, by, bw, bh);
    let hitHandle = null;
    let bestDist = hitRadius * hitRadius;
    for (const h of handles) {
      const dx = px - h.x;
      const dy = py - h.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestDist) {
        bestDist = d2;
        hitHandle = h.id;
      }
    }

    if (hitHandle) {
      return { mode: hitHandle, nx, ny };
    }

    // 3. Inside the crop box -> reposition (move)
    if (
      nx >= draftCrop.x &&
      nx <= draftCrop.x + draftCrop.w &&
      ny >= draftCrop.y &&
      ny <= draftCrop.y + draftCrop.h
    ) {
      return { mode: "move", nx, ny };
    }

    // 4. Outside the crop box -> recenter the crop box onto the pointer and continue dragging to reposition
    return { mode: "recenter-move", nx, ny };
  }

  function startCropInteraction(clientX, clientY, isTouch) {
    if (!state.image) return;
    const hit = hitTestCropTarget(clientX, clientY, isTouch);

    if (hit.mode === "recenter-move") {
      draftCrop.x = Math.max(0, Math.min(1 - draftCrop.w, hit.nx - draftCrop.w / 2));
      draftCrop.y = Math.max(0, Math.min(1 - draftCrop.h, hit.ny - draftCrop.h / 2));
      renderCropCanvas();
      cropDrag = { mode: "move", startNx: hit.nx, startNy: hit.ny, startCrop: { ...draftCrop } };
      return;
    }

    cropDrag = { mode: hit.mode, startNx: hit.nx, startNy: hit.ny, startCrop: { ...draftCrop } };
  }

  function updateCropCursor(clientX, clientY) {
    if (!state.image || cropStage.hidden) return;
    const hit = hitTestCropTarget(clientX, clientY, false);
    const mode = cropDrag ? cropDrag.mode : hit.mode;
    const cursorMap = {
      move: "move",
      "recenter-move": "pointer",
      nw: "nwse-resize",
      se: "nwse-resize",
      ne: "nesw-resize",
      sw: "nesw-resize",
      n: "ns-resize",
      s: "ns-resize",
      e: "ew-resize",
      w: "ew-resize",
    };
    cropCanvas.style.cursor = cursorMap[mode] || "default";
    if (cropHoverMode !== mode) {
      cropHoverMode = mode;
      renderCropCanvas();
    }
  }

  function moveCropInteraction(clientX, clientY) {
    if (!cropDrag || !state.image) return;
    const { nx, ny } = clientToCropNorm(clientX, clientY);
    const dx = nx - cropDrag.startNx;
    const dy = ny - cropDrag.startNy;
    const s = cropDrag.startCrop;
    const minSize = 0.08;

    if (cropDrag.mode === "move") {
      draftCrop.x = Math.max(0, Math.min(1 - s.w, s.x + dx));
      draftCrop.y = Math.max(0, Math.min(1 - s.h, s.y + dy));
      renderCropCanvas();
      return;
    }

    let x1 = s.x;
    let y1 = s.y;
    let x2 = s.x + s.w;
    let y2 = s.y + s.h;

    if (cropDrag.mode.includes("w")) x1 = Math.max(0, Math.min(x2 - minSize, s.x + dx));
    if (cropDrag.mode.includes("e")) x2 = Math.min(1, Math.max(x1 + minSize, s.x + s.w + dx));
    if (cropDrag.mode.includes("n")) y1 = Math.max(0, Math.min(y2 - minSize, s.y + dy));
    if (cropDrag.mode.includes("s")) y2 = Math.min(1, Math.max(y1 + minSize, s.y + s.h + dy));

    draftCrop = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
    if (cropAspect) {
      const driveAxis = cropDrag.mode === "n" || cropDrag.mode === "s" ? "h" : "w";
      fitDraftCropToAspect(cropAspect, 1, driveAxis);
    }
    renderCropCanvas();
  }

  const endCropDrag = (e) => {
    if (!cropDrag) return;
    cropDrag = null;
    if (e && typeof e.clientX === "number") {
      updateCropCursor(e.clientX, e.clientY);
    } else {
      renderCropCanvas();
    }
  };

  // Explicit non-passive touch listeners for iOS Safari / Android mobile web
  cropCanvas.addEventListener(
    "touchstart",
    (e) => {
      if (!state.image || e.touches.length === 0) return;
      e.preventDefault();
      const t = e.touches[0];
      startCropInteraction(t.clientX, t.clientY, true);
    },
    { passive: false }
  );

  cropCanvas.addEventListener(
    "touchmove",
    (e) => {
      if (!cropDrag || e.touches.length === 0) return;
      e.preventDefault();
      const t = e.touches[0];
      moveCropInteraction(t.clientX, t.clientY);
    },
    { passive: false }
  );

  cropCanvas.addEventListener("touchend", endCropDrag);
  cropCanvas.addEventListener("touchcancel", endCropDrag);

  // Desktop mouse listeners
  cropCanvas.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    startCropInteraction(e.clientX, e.clientY, false);
    updateCropCursor(e.clientX, e.clientY);
  });

  cropCanvas.addEventListener("mousemove", (e) => {
    if (!cropDrag) {
      updateCropCursor(e.clientX, e.clientY);
    }
  });

  window.addEventListener("mousemove", (e) => {
    if (!cropDrag) return;
    moveCropInteraction(e.clientX, e.clientY);
    updateCropCursor(e.clientX, e.clientY);
  });

  window.addEventListener("mouseup", endCropDrag);

  // --- Interactive Shape Painting (Brush Triangles / Squares onto Quilt Areas) ---

  let paintHoverCell = null; // { col, row } while hovering in paint mode
  let activePaintStroke = null; // { pointerId, startCol, startRow, lastCol, lastRow, initialPref, initialDiag, movedCell, lockAxis }
  let lastPaintedCell = null; // { col, row } anchor for Shift+Click straight lines
  let shiftHeld = false;

  function snapCellToStraightAxis(startCol, startRow, col, row, lockAxis) {
    const dx = col - startCol;
    const dy = row - startRow;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    let axis = lockAxis;
    if (!axis) {
      if (adx === 0 && ady === 0) return { col, row, axis: null };
      if (adx >= ady * 2) axis = "h";
      else if (ady >= adx * 2) axis = "v";
      else axis = dx * dy >= 0 ? "d1" : "d2";
    }
    let outCol = col;
    let outRow = row;
    if (axis === "h") {
      outRow = startRow;
    } else if (axis === "v") {
      outCol = startCol;
    } else if (axis === "d1") {
      const d = Math.round((dx + dy) / 2);
      outCol = startCol + d;
      outRow = startRow + d;
    } else if (axis === "d2") {
      const d = Math.round((dx - dy) / 2);
      outCol = startCol + d;
      outRow = startRow - d;
    }
    outCol = Math.max(0, Math.min(state.cols - 1, outCol));
    outRow = Math.max(0, Math.min(state.rows - 1, outRow));
    return { col: outCol, row: outRow, axis };
  }

  function renderPaintFabricStrip() {
    if (!paintFabricStrip) return;
    paintFabricStrip.replaceChildren();
    if (state.paintFabricIdx >= state.palette.length) {
      state.paintFabricIdx = Math.max(0, state.palette.length - 1);
    }
    state.palette.forEach((color, idx) => {
      const code = getFabricCode(idx);
      const hex = rgbToHex(color.r, color.g, color.b);
      const displayName = getFabricDisplayName(color);
      const hasPrint = Boolean(color.patternDataUrl);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "paint-fabric-chip";
      if (hasPrint) btn.classList.add("has-pattern");
      if (idx === state.paintFabricIdx) btn.classList.add("is-active");
      btn.style.backgroundColor = hex;
      if (hasPrint) btn.style.backgroundImage = `url("${color.patternDataUrl}")`;
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", idx === state.paintFabricIdx ? "true" : "false");
      btn.title =
        idx === state.paintFabricIdx
          ? `Fabric ${code}: ${displayName} — click again to change color or fabric`
          : `Paint with Fabric ${code}: ${displayName} (click twice to edit)`;
      const span = document.createElement("span");
      span.textContent = code;
      span.style.color = luminance(color.r, color.g, color.b) > 145 ? "#1c1914" : "#ffffff";
      btn.appendChild(span);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const wasActive = state.paintFabricIdx === idx;
        state.paintFabricIdx = idx;
        if (state.paintBrush === "hst" || state.paintBrush === "auto" || state.paintBrush === "square") {
          setPaintBrush("color");
        }
        renderPaintFabricStrip();
        updatePaintToolbarUI();
        redrawPreviewWithOverlayOnly();
        if (wasActive) {
          const freshChip = paintFabricStrip.querySelectorAll(".paint-fabric-chip")[idx] || btn;
          openSwatchPopover(color, freshChip);
        }
      });
      paintFabricStrip.appendChild(btn);
    });

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "paint-fabric-chip paint-fabric-add";
    addBtn.textContent = "+";
    addBtn.title = "Add a new fabric or color to palette";
    addBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      addNewFabricAndEdit(addBtn);
    });
    paintFabricStrip.appendChild(addBtn);

    const activeFab = state.palette[state.paintFabricIdx];
    if (activeFab) {
      const activeHex = rgbToHex(activeFab.r, activeFab.g, activeFab.b);
      const activeCode = getFabricCode(state.paintFabricIdx);
      const pickerWrap = document.createElement("label");
      pickerWrap.className = "paint-fabric-chip paint-color-picker";
      pickerWrap.title = `Pick a custom color for Fabric ${activeCode}`;
      pickerWrap.setAttribute("aria-label", `Pick a custom color for Fabric ${activeCode}`);
      const dot = document.createElement("span");
      dot.className = "paint-color-picker-dot";
      dot.style.backgroundColor = activeHex;
      const colorInput = document.createElement("input");
      colorInput.type = "color";
      colorInput.id = "paint-color-picker-input";
      colorInput.value = activeHex;
      colorInput.setAttribute("aria-label", `Custom color for Fabric ${activeCode}`);
      colorInput.addEventListener("input", () => {
        const rgb = hexToRgb(colorInput.value);
        if (!rgb || Number.isNaN(rgb[0])) return;
        const [r, g, b] = rgb;
        const target = state.palette[state.paintFabricIdx];
        if (!target) return;
        target.r = r;
        target.g = g;
        target.b = b;
        target.patternDataUrl = null;
        target.patternImg = null;
        target.patternName = null;
        target.patternAvgRgb = null;
        target.libraryId = null;
        dot.style.backgroundColor = colorInput.value;
        const activeChip = paintFabricStrip.querySelector(".paint-fabric-chip.is-active");
        if (activeChip) {
          activeChip.style.backgroundColor = colorInput.value;
          activeChip.style.backgroundImage = "";
          activeChip.classList.remove("has-pattern");
          const codeSpan = activeChip.querySelector("span");
          if (codeSpan) codeSpan.style.color = luminance(r, g, b) > 145 ? "#1c1914" : "#ffffff";
        }
        renderPaletteSwatches();
        renderQuilt();
        syncSwatchPopover();
        updatePaintToolbarUI();
      });
      colorInput.addEventListener("change", () => {
        const code = getFabricCode(state.paintFabricIdx);
        recordHistory(`Changed Fabric ${code} color`);
      });
      pickerWrap.appendChild(dot);
      pickerWrap.appendChild(colorInput);
      paintFabricStrip.appendChild(pickerWrap);
    }
  }

  let lastPaintDrawBrush = "color";

  function updatePaintToolbarUI() {
    const isGeneratedPattern = Boolean(state.activeMathPattern);
    const hasPainted = !isGeneratedPattern && state.hasPaintedMask;
    const activeCount = isGeneratedPattern ? 0 : state.paintedCellsCount;
    const isFillActive = state.paintMode && state.paintBrush === "fill";
    const isEyedropperActive = state.paintMode && state.paintBrush === "eyedropper";
    const isSmoothActive = state.paintMode && state.paintBrush === "smooth";
    if (paintToggleBtn) {
      paintToggleBtn.classList.toggle("is-painting", state.paintMode && !isFillActive && !isEyedropperActive && !isSmoothActive);
      paintToggleBtn.classList.toggle("is-cropped", !state.paintMode && hasPainted);
    }
    if (fillToggleBtn) {
      fillToggleBtn.classList.toggle("is-painting", isFillActive);
      fillToggleBtn.setAttribute("aria-pressed", isFillActive ? "true" : "false");
    }
    if (eyedropperToggleBtn) {
      eyedropperToggleBtn.classList.toggle("is-painting", isEyedropperActive);
      eyedropperToggleBtn.setAttribute("aria-pressed", isEyedropperActive ? "true" : "false");
    }
    if (smoothToggleBtn) {
      smoothToggleBtn.classList.toggle("is-painting", isSmoothActive);
      smoothToggleBtn.setAttribute("aria-pressed", isSmoothActive ? "true" : "false");
    }
    if (paintBtnLabel) {
      if (state.paintMode && !isFillActive && !isEyedropperActive && !isSmoothActive) {
        paintBtnLabel.textContent = "Painting";
      } else if (activeCount > 0) {
        paintBtnLabel.textContent = `Paint (${activeCount})`;
      } else {
        paintBtnLabel.textContent = "Paint";
      }
    }
    if (paintClearBtn) {
      paintClearBtn.hidden = !hasPainted;
      paintClearBtn.textContent = activeCount > 0 ? `Clear (${activeCount})` : "Clear";
    }
    if (paintStatusLabel) {
      const activeFab = state.palette[state.paintFabricIdx];
      const fabLabel = activeFab ? `Fabric ${getFabricCode(state.paintFabricIdx)} (${getFabricDisplayName(activeFab)})` : "";
      if (state.paintBrush === "eyedropper") {
        paintStatusLabel.textContent = "Click any square or HST triangle to pick its fabric · Alt+Click works anytime";
      } else if (state.paintBrush === "smooth") {
        const useHsts = state.hstEnabled && getLayoutConfig().supportsHst;
        paintStatusLabel.textContent = useHsts
          ? "Brush over a boundary to smooth with 45° HSTs & intermediate palette squares · [ / ] for size"
          : "Brush over a boundary to blend with intermediate palette squares · Enable HSTs for 45° diagonals";
      } else if (state.paintBrush === "color") {
        paintStatusLabel.textContent = `Painting ${fabLabel} · Shift for lines · Alt+Click to pick`;
      } else if (state.paintBrush === "hst-slash" || state.paintBrush === "hst-back") {
        paintStatusLabel.textContent = `Painting ${state.paintBrush === "hst-slash" ? "/" : "\\"} HST with ${fabLabel} · Alt+Click to pick`;
      } else if (state.paintBrush === "fill") {
        paintStatusLabel.textContent = `Click region to flood-fill with ${fabLabel} · Shift+Click replaces all`;
      } else if (activeCount > 0) {
        paintStatusLabel.textContent = `${activeCount} custom cell${activeCount === 1 ? "" : "s"} · Shift for straight lines`;
      } else {
        paintStatusLabel.textContent = "Brush over stepped edges · Hold Shift for straight lines";
      }
    }
  }

  function setPaintBrush(mode) {
    const allowed = ["color", "hst-slash", "hst-back", "fill", "eyedropper", "smooth", "hst", "square", "auto"];
    const valid = allowed.includes(mode) ? mode : state.isBlankQuilt ? "color" : "hst";
    if (valid === "color" || valid === "hst-slash" || valid === "hst-back" || valid === "fill" || valid === "smooth") {
      lastPaintDrawBrush = valid;
    }
    state.paintBrush = valid;
    paintBrushBtns.forEach((btn) => {
      const active = btn.dataset.paintBrush === valid;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
    quiltCanvas.classList.toggle("is-eyedropper", state.paintMode && valid === "eyedropper");
    updatePaintToolbarUI();
    if (state.paintMode && state.image) {
      redrawPreviewWithOverlayOnly();
    }
  }

  function setPaintSize(size) {
    const n = Number(size);
    const valid = n === 1 || n === 5 ? n : 3;
    state.paintSize = valid;
    paintSizeBtns.forEach((btn) => {
      const active = Number(btn.dataset.paintSize) === valid;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
    if (state.paintMode && state.image) {
      redrawPreviewWithOverlayOnly();
    }
  }

  function setPaintMode(enabled, initialBrush = null) {
    state.paintMode = Boolean(enabled);
    if (state.paintMode && state.panMode) {
      state.panMode = false;
      if (panToggleBtn) {
        panToggleBtn.classList.remove("is-panning");
        panToggleBtn.setAttribute("aria-pressed", "false");
      }
    }
    if (initialBrush) {
      setPaintBrush(initialBrush);
    } else if (state.paintMode && state.isBlankQuilt && (state.paintBrush === "hst" || state.paintBrush === "auto")) {
      setPaintBrush("color");
    }
    if (paintToolbar) {
      paintToolbar.hidden = !state.paintMode;
    }
    if (state.paintMode) {
      renderPaintFabricStrip();
    }
    quiltCanvas.classList.toggle("is-paintable", state.paintMode);
    quiltCanvas.classList.toggle("is-eyedropper", state.paintMode && state.paintBrush === "eyedropper");
    syncCanvasDragCursor();
    if (!state.paintMode) {
      paintHoverCell = null;
      activePaintStroke = null;
      lastPaintedCell = null;
    }
    if (state.image && state.palette.length > 0) {
      // Re-run assignGridCells when entering paint mode so smoothableDiag is ready for live hover preview
      renderQuilt();
    } else {
      updatePaintToolbarUI();
    }
  }

  // --- Mathematical, Programmatic & Fractal Quilt Pattern Generators + Live Properties ---
  const MATH_PATTERN_SPECS = {
    "lone-star": {
      label: "Lone Star Radiant",
      params: [
        { key: "points", label: "Star points", type: "range", min: 4, max: 12, step: 2, def: 8, fmt: (v) => `${v}-pt` },
        { key: "rings", label: "Color bands", type: "range", min: 1, max: 5, step: 0.5, def: 2.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    gradient: {
      label: "Color Wash & Gradient",
      params: [
        {
          key: "shape",
          label: "Gradient shape",
          type: "select",
          def: "linear",
          options: [
            { value: "linear", label: "Linear Ombré" },
            { value: "radial", label: "Radial Halo Glow" },
            { value: "diamond", label: "Diamond Ombré" },
            { value: "conic", label: "Conic Color Sweep" },
            { value: "reflected", label: "Mirrored Horizon" },
          ],
        },
        {
          key: "blend",
          label: "Transition style",
          type: "select",
          def: "bayer",
          options: [
            { value: "bayer", label: "Color-Wash Checker Dither" },
            { value: "scatter", label: "Watercolor Organic Scatter" },
            { value: "hst", label: "Diagonal HST Fade" },
            { value: "smooth", label: "Clean Stepped Bands" },
          ],
        },
        { key: "dither", label: "Blend softness", type: "range", min: 0, max: 1, step: 0.05, def: 0.65, fmt: (v) => `${Math.round(v * 100)}%` },
        { key: "cycles", label: "Repeat cycles", type: "range", min: 0.5, max: 4.0, step: 0.25, def: 1.0, fmt: (v) => `${v.toFixed(2)}×` },
        { key: "bias", label: "Light / dark balance", type: "range", min: -0.8, max: 0.8, step: 0.1, def: 0.0, fmt: (v) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)) },
      ],
    },
    monogram: {
      label: "Text & Initials Monogram",
      params: [
        { key: "text", label: "Text or initials", type: "text", def: "M", placeholder: "e.g. M, MH, MIRIAM", maxLength: 16 },
        {
          key: "font",
          label: "Lettering style",
          type: "select",
          def: "quilt-pixel",
          options: [
            { value: "quilt-pixel", label: "Quilt Block (5×7)" },
            { value: "arcade-8", label: "8-Bit Arcade Heavy (7×7)" },
            { value: "pixel-serif", label: "Heirloom Pixel Serif (6×7)" },
            { value: "stencil-pixel", label: "Quilt Stencil (6×7)" },
            { value: "tall-poster", label: "Tall Narrow Poster (4×7)" },
            { value: "sampler", label: "Cross-Stitch Mini (3×5)" },
            { value: "varsity", label: "Chunky Varsity Block" },
            { value: "sans", label: "Modern Geometric Sans" },
            { value: "serif", label: "Heirloom Serif (Fine Grid)" },
            { value: "script", label: "Flowing Italic Script" },
          ],
        },
        {
          key: "backdrop",
          label: "Quilt backdrop",
          type: "select",
          def: "frame",
          options: [
            { value: "frame", label: "Heirloom Border Frame" },
            { value: "solid", label: "Clean Solid Ground" },
            { value: "ombre", label: "Radiant Ombré Glow" },
            { value: "stripes", label: "Banded Quilt Stripes" },
          ],
        },
        { key: "size", label: "Letter size", type: "range", min: 0.4, max: 1.4, step: 0.05, def: 0.92, fmt: (v) => `${Math.round(v * 100)}%` },
        { key: "outline", label: "Outline / halo", type: "range", min: 0, max: 3, step: 0.5, def: 1.0, fmt: (v) => (v === 0 ? "Off" : `${v.toFixed(1)}×`) },
      ],
    },
    "tumbling-blocks": {
      label: "Tumbling Blocks (3D)",
      params: [
        { key: "density", label: "Cube density", type: "range", min: 2, max: 10, step: 1, def: 5, fmt: (v) => `${v}×` },
      ],
    },
    chevron: {
      label: "Chevron / Herringbone",
      params: [
        { key: "peaks", label: "Zigzag peaks", type: "range", min: 1, max: 8, step: 1, def: 3, fmt: (v) => `${v}` },
        { key: "bands", label: "Band repeat", type: "range", min: 1, max: 4, step: 0.5, def: 1.5, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    tartan: {
      label: "Woven Tartan Plaid",
      params: [
        { key: "density", label: "Stripe density", type: "range", min: 2, max: 10, step: 1, def: 4, fmt: (v) => `${v}×` },
        { key: "seed", label: "Weave pattern", type: "range", min: 1, max: 16, step: 1, def: 3, fmt: (v) => `#${v}` },
      ],
    },
    "topo-map": {
      label: "Topographic Contour Map",
      params: [
        { key: "terrain", label: "Terrain scale", type: "range", min: 1.5, max: 7.0, step: 0.5, def: 3.5, fmt: (v) => `${v.toFixed(1)}×` },
        { key: "contours", label: "Contour bands", type: "range", min: 1, max: 3, step: 0.25, def: 1.25, fmt: (v) => `${v.toFixed(2)}×` },
        { key: "seed", label: "Island seed", type: "range", min: 1, max: 24, step: 1, def: 7, fmt: (v) => `#${v}` },
      ],
    },
    sunburst: {
      label: "Sunburst / Compass Rays",
      params: [
        { key: "rays", label: "Ray count", type: "range", min: 6, max: 28, step: 2, def: 14, fmt: (v) => `${v}` },
        { key: "rings", label: "Concentric rings", type: "range", min: 0, max: 6, step: 1, def: 2, fmt: (v) => `${v}` },
      ],
    },
    "william-morris": {
      label: "William Morris Trellis & Acanthus",
      params: [
        { key: "repeats", label: "Tile repeats", type: "range", min: 1, max: 4, step: 1, def: 2, fmt: (v) => `${v}×` },
        { key: "scroll", label: "Vine scroll", type: "range", min: 0.5, max: 2.0, step: 0.1, def: 1.1, fmt: (v) => `${v.toFixed(1)}×` },
        { key: "blossom", label: "Rosette fullness", type: "range", min: 0.5, max: 1.6, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    "art-deco": {
      label: "Art Deco Sunburst Fan",
      params: [
        { key: "fans", label: "Fan columns", type: "range", min: 2, max: 6, step: 1, def: 3, fmt: (v) => `${v}` },
        { key: "rays", label: "Sunburst rays", type: "range", min: 5, max: 15, step: 2, def: 9, fmt: (v) => `${v}` },
        { key: "layers", label: "Arch tiers", type: "range", min: 1, max: 4, step: 1, def: 2, fmt: (v) => `${v}` },
      ],
    },
    "art-nouveau": {
      label: "Art Nouveau Whiplash",
      params: [
        { key: "flow", label: "Tendril flow", type: "range", min: 1, max: 5, step: 0.5, def: 2.5, fmt: (v) => `${v.toFixed(1)}` },
        { key: "whip", label: "Curve whip", type: "range", min: 0.5, max: 2.2, step: 0.1, def: 1.2, fmt: (v) => `${v.toFixed(1)}×` },
        { key: "bands", label: "Stained glass", type: "range", min: 1, max: 4, step: 0.5, def: 2.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    seigaiha: {
      label: "Japanese Seigaiha Waves",
      params: [
        { key: "cols", label: "Wave columns", type: "range", min: 2, max: 8, step: 1, def: 4, fmt: (v) => `${v}` },
        { key: "rings", label: "Concentric rings", type: "range", min: 2, max: 6, step: 1, def: 4, fmt: (v) => `${v}` },
        { key: "depth", label: "Scallop depth", type: "range", min: 0.6, max: 1.4, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    "moroccan-zellige": {
      label: "Moroccan Zellige Star Tile",
      params: [
        { key: "repeats", label: "Tile repeats", type: "range", min: 1, max: 5, step: 1, def: 2, fmt: (v) => `${v}×` },
        { key: "sharpness", label: "Star points", type: "range", min: 0.4, max: 1.5, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
        { key: "bands", label: "Border bands", type: "range", min: 1, max: 4, step: 0.5, def: 2.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    "bauhaus-grid": {
      label: "Bauhaus Geometric",
      params: [
        { key: "modules", label: "Module grid", type: "range", min: 2, max: 6, step: 1, def: 4, fmt: (v) => `${v}×${v}` },
        { key: "seed", label: "Composition", type: "range", min: 1, max: 20, step: 1, def: 5, fmt: (v) => `#${v}` },
      ],
    },
    "stained-glass": {
      label: "Cathedral Stained Glass",
      params: [
        {
          key: "style",
          label: "Window style",
          type: "select",
          def: "rose",
          options: [
            { value: "rose", label: "Rose Window" },
            { value: "lancet", label: "Gothic Lancet Arches" },
            { value: "tracery", label: "Quatrefoil & Quarries" },
          ],
        },
        { key: "petals", label: "Petals / bays", type: "range", min: 6, max: 16, step: 2, def: 12, fmt: (v) => `${v}` },
        { key: "rings", label: "Tracery tiers", type: "range", min: 2, max: 5, step: 1, def: 3, fmt: (v) => `${v}` },
        { key: "lead", label: "Lead width", type: "range", min: 0.6, max: 1.8, step: 0.2, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    "orchid-macro": {
      label: "Orchid Macro Close-Up",
      params: [
        { key: "zoom", label: "Bloom zoom", type: "range", min: 0.7, max: 2.0, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
        { key: "veins", label: "Petal veins", type: "range", min: 0, max: 1, step: 0.1, def: 0.5, fmt: (v) => `${Math.round(v * 100)}%` },
        { key: "speckles", label: "Throat speckles", type: "range", min: 0, max: 1, step: 0.1, def: 0.6, fmt: (v) => `${Math.round(v * 100)}%` },
      ],
    },
    "dahlia-macro": {
      label: "Dahlia / Mum Macro",
      params: [
        { key: "petals", label: "Petals per ring", type: "range", min: 8, max: 24, step: 2, def: 14, fmt: (v) => `${v}` },
        { key: "layers", label: "Petal layers", type: "range", min: 3, max: 8, step: 1, def: 5, fmt: (v) => `${v}` },
        { key: "zoom", label: "Bloom zoom", type: "range", min: 0.7, max: 1.8, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    "peony-macro": {
      label: "Peony / Rose Close-Up",
      params: [
        { key: "ruffle", label: "Petal ruffle", type: "range", min: 1, max: 6, step: 1, def: 3, fmt: (v) => `${v}` },
        { key: "unfurl", label: "Spiral layers", type: "range", min: 2, max: 7, step: 1, def: 4, fmt: (v) => `${v}` },
        { key: "zoom", label: "Bloom zoom", type: "range", min: 0.7, max: 1.8, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    "sunflower-macro": {
      label: "Sunflower Phyllotaxis",
      params: [
        { key: "heart", label: "Seed heart size", type: "range", min: 0.25, max: 0.65, step: 0.05, def: 0.42, fmt: (v) => `${Math.round(v * 100)}%` },
        { key: "petals", label: "Outer petals", type: "range", min: 10, max: 28, step: 2, def: 18, fmt: (v) => `${v}` },
        { key: "zoom", label: "Bloom zoom", type: "range", min: 0.7, max: 1.8, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    mondrian: {
      label: "Mondrian / De Stijl Subdivision",
      params: [
        {
          key: "style",
          label: "De Stijl style",
          type: "select",
          def: "classic",
          options: [
            { value: "classic", label: "Classic Black Sashing" },
            { value: "boogie", label: "Broadway Boogie-Woogie" },
            { value: "colorblock", label: "Sashless Color-Field" },
          ],
        },
        { key: "depth", label: "Subdivisions", type: "range", min: 2, max: 6, step: 1, def: 4, fmt: (v) => `${v}` },
        { key: "sash", label: "Sashing width", type: "range", min: 0, max: 2, step: 1, def: 1, fmt: (v) => (v === 0 ? "None" : `${v} sq`) },
        { key: "density", label: "Color weight", type: "range", min: 0.2, max: 0.9, step: 0.1, def: 0.5, fmt: (v) => `${Math.round(v * 100)}%` },
        { key: "seed", label: "Composition", type: "range", min: 1, max: 24, step: 1, def: 5, fmt: (v) => `#${v}` },
      ],
    },
    "gees-bend": {
      label: "Gee's Bend / Improv Piecing",
      params: [
        {
          key: "style",
          label: "Improv tradition",
          type: "select",
          def: "housetop",
          options: [
            { value: "housetop", label: "Wonky Housetop Medallion" },
            { value: "patchwork", label: "Improv Strip Patchwork" },
            { value: "corduroy", label: "Freeform Strip Columns" },
            { value: "slabs", label: "Floating Color Slabs" },
          ],
        },
        { key: "blocks", label: "Block grid", type: "range", min: 1, max: 5, step: 1, def: 2, fmt: (v) => `${v}×${v}` },
        { key: "wonk", label: "Hand-cut wonkiness", type: "range", min: 0.0, max: 1.2, step: 0.1, def: 0.6, fmt: (v) => `${Math.round(v * 100)}%` },
        { key: "strips", label: "Strip density", type: "range", min: 2, max: 8, step: 1, def: 4, fmt: (v) => `${v}` },
        { key: "seed", label: "Improv seed", type: "range", min: 1, max: 24, step: 1, def: 9, fmt: (v) => `#${v}` },
      ],
    },
    "op-art": {
      label: "Op Art Illusions",
      params: [
        {
          key: "style",
          label: "Optical illusion",
          type: "select",
          def: "vega",
          options: [
            { value: "vega", label: "Vasarely 3D Bulging Sphere" },
            { value: "riley", label: "Bridget Riley Folded Squares" },
            { value: "blaze", label: "Spinning Blaze Vortex" },
            { value: "ribbons", label: "Undulating Wave Ribbons" },
          ],
        },
        { key: "freq", label: "Grid / stripe count", type: "range", min: 3, max: 14, step: 1, def: 7, fmt: (v) => `${v}×` },
        { key: "warp", label: "Illusion strength", type: "range", min: 0.2, max: 1.6, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
        {
          key: "tone",
          label: "Color mode",
          type: "select",
          def: "full",
          options: [
            { value: "full", label: "Full Palette 3D Shading" },
            { value: "duotone", label: "Crisp Two-Tone Contrast" },
          ],
        },
      ],
    },
    "hst-blocks": {
      label: "Native HST Classic Blocks",
      params: [
        {
          key: "block",
          label: "Traditional HST block",
          type: "select",
          def: "storm-at-sea",
          options: [
            { value: "storm-at-sea", label: "Storm at Sea" },
            { value: "pinwheel", label: "Pinwheel Galaxy" },
            { value: "flying-geese", label: "Flying Geese Swarms" },
            { value: "compass", label: "Mariner's Compass" },
          ],
        },
        { key: "repeat", label: "Block scale", type: "range", min: 1, max: 6, step: 1, def: 3, fmt: (v) => `${v}×${v}` },
        {
          key: "flow",
          label: "Colorway flow",
          type: "select",
          def: "radial",
          options: [
            { value: "radial", label: "Radiant Medallion Flow" },
            { value: "checker", label: "Alternating Two-Block" },
            { value: "scrappy", label: "Scrappy Stash Mix" },
          ],
        },
        { key: "seed", label: "Colorway seed", type: "range", min: 1, max: 20, step: 1, def: 3, fmt: (v) => `#${v}` },
      ],
    },
    mandelbrot: {
      label: "Mandelbrot Set",
      params: [
        { key: "zoom", label: "Zoom", type: "range", min: 0.6, max: 6, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
        { key: "panX", label: "Center X", type: "range", min: -1.8, max: 0.5, step: 0.05, def: -0.65, fmt: (v) => v.toFixed(2) },
        { key: "panY", label: "Center Y", type: "range", min: -1.0, max: 1.0, step: 0.05, def: 0.0, fmt: (v) => v.toFixed(2) },
        { key: "cycles", label: "Color bands", type: "range", min: 1, max: 4, step: 0.25, def: 1.0, fmt: (v) => `${v.toFixed(2)}×` },
      ],
    },
    "burning-ship": {
      label: "Burning Ship Fractal",
      params: [
        { key: "zoom", label: "Zoom", type: "range", min: 0.6, max: 8, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
        { key: "panX", label: "Center X", type: "range", min: -2.0, max: 0.6, step: 0.05, def: -0.45, fmt: (v) => v.toFixed(2) },
        { key: "panY", label: "Center Y", type: "range", min: -1.2, max: 0.8, step: 0.05, def: -0.45, fmt: (v) => v.toFixed(2) },
      ],
    },
    julia: {
      label: "Julia Set Spiral",
      params: [
        { key: "cr", label: "Real (c.r)", type: "range", min: -1.2, max: 0.5, step: 0.02, def: -0.72, fmt: (v) => v.toFixed(2) },
        { key: "ci", label: "Imag (c.i)", type: "range", min: -0.9, max: 0.9, step: 0.02, def: 0.19, fmt: (v) => v.toFixed(2) },
        { key: "zoom", label: "Zoom", type: "range", min: 0.6, max: 3.5, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    newton: {
      label: "Newton Symmetry Fractal",
      params: [
        { key: "order", label: "Symmetry petals", type: "range", min: 3, max: 8, step: 1, def: 3, fmt: (v) => `${v}-fold` },
        { key: "zoom", label: "Zoom", type: "range", min: 0.5, max: 4.0, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    "sierpinski-carpet": {
      label: "Sierpinski Carpet",
      params: [
        { key: "scale", label: "Recursion scale", type: "range", min: 1, max: 3, step: 1, def: 2, fmt: (v) => `3^${v + 1}` },
      ],
    },
    "sierpinski-triangle": {
      label: "Sierpinski Triangle",
      params: [
        { key: "bandDepth", label: "Color banding", type: "range", min: 1, max: 4, step: 1, def: 1, fmt: (v) => `${v}×` },
      ],
    },
    chladni: {
      label: "Chladni Acoustic Mandala",
      params: [
        { key: "n", label: "Mode N", type: "range", min: 1, max: 9, step: 1, def: 2, fmt: (v) => String(v) },
        { key: "m", label: "Mode M", type: "range", min: 1, max: 9, step: 1, def: 5, fmt: (v) => String(v) },
        { key: "mix", label: "Resonance mix", type: "range", min: -1, max: 1, step: 0.1, def: 1.0, fmt: (v) => v.toFixed(1) },
      ],
    },
    fire: {
      label: "Flame & Ember Fire Sim",
      params: [
        {
          key: "style",
          label: "Fire type",
          type: "select",
          def: "campfire",
          options: [
            { value: "campfire", label: "Campfire Hearth" },
            { value: "wildfire", label: "Roaring Wall of Fire" },
            { value: "phoenix", label: "Rising Ember Plume" },
          ],
        },
        { key: "intensity", label: "Flame height", type: "range", min: 0.35, max: 1.0, step: 0.05, def: 0.78, fmt: (v) => `${Math.round(v * 100)}%` },
        { key: "turbulence", label: "Turbulence", type: "range", min: 0.2, max: 1.5, step: 0.1, def: 0.85, fmt: (v) => `${v.toFixed(1)}×` },
        { key: "wind", label: "Wind drift", type: "range", min: -1.0, max: 1.0, step: 0.1, def: 0.0, fmt: (v) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)) },
        { key: "seed", label: "Ember seed", type: "range", min: 1, max: 24, step: 1, def: 7, fmt: (v) => `#${v}` },
      ],
    },
    "tide-moon": {
      label: "Tide & Moon Rhythm",
      params: [
        {
          key: "location",
          label: "Tide location",
          type: "tide-location",
          def: "Samish Island, WA",
          placeholder: "Coastal city, island, or lat, lon",
        },
        {
          key: "style",
          label: "Coastal layout",
          type: "select",
          def: "horizon",
          options: [
            { value: "horizon", label: "Samish Horizon & Moon Arc" },
            { value: "calendar", label: "29-Day Mixed Tide Chart" },
            { value: "strata", label: "Ebb & Flood Harmonic Strata" },
            { value: "radial", label: "Lunar Compass & Tidal Ring" },
          ],
        },
        { key: "days", label: "Lunar span", type: "range", min: 7, max: 30, step: 1, def: 29, fmt: (v) => `${v}d` },
        { key: "inequality", label: "Tide exaggeration", type: "range", min: 0.4, max: 1.6, step: 0.1, def: 1.0, fmt: (v) => `${v.toFixed(1)}×` },
        { key: "strata", label: "Tidal bands", type: "range", min: 3, max: 10, step: 1, def: 6, fmt: (v) => `${v}` },
        { key: "moonSize", label: "Moon scale", type: "range", min: 0.0, max: 1.5, step: 0.25, def: 1.0, fmt: (v) => (v === 0 ? "Off" : `${v.toFixed(2)}×`) },
        { key: "phaseShift", label: "Start lunar day", type: "range", min: 0, max: 29, step: 1, def: 0, fmt: (v) => `Day ${v}` },
      ],
    },
    soundwave: {
      label: "Soundwave / Voice Quilt",
      params: [
        {
          key: "clip",
          label: "Audio clip (1–2s)",
          type: "soundwave-recorder",
          def: "voice",
        },
        {
          key: "style",
          label: "Wave style",
          type: "select",
          def: "bars",
          options: [
            { value: "bars", label: "Mirrored Voice Bars" },
            { value: "ribbon", label: "Layered Acoustic Ribbon" },
            { value: "radial", label: "Radial Soundburst" },
            { value: "spectrogram", label: "Harmonic Bands" },
          ],
        },
        { key: "gain", label: "Wave height", type: "range", min: 0.5, max: 1.5, step: 0.1, def: 1.0, fmt: (v) => `${Math.round(v * 100)}%` },
        { key: "smooth", label: "Smoothing", type: "range", min: 0, max: 4, step: 1, def: 1, fmt: (v) => (v === 0 ? "Crisp" : `${v}×`) },
        {
          key: "ground",
          label: "Background",
          type: "select",
          def: "light",
          options: [
            { value: "light", label: "Light ground" },
            { value: "dark", label: "Dark studio ground" },
          ],
        },
      ],
    },
    perlin: {
      label: "Perlin Noise & Fluid Swirl",
      params: [
        {
          key: "style",
          label: "Noise style",
          type: "select",
          def: "warped",
          options: [
            { value: "warped", label: "Domain-Warped Fluid" },
            { value: "clouds", label: "fBm Soft Clouds" },
            { value: "marble", label: "Marbled Silk / Agate" },
            { value: "ridged", label: "Ridged Mountain Veins" },
          ],
        },
        { key: "scale", label: "Noise scale", type: "range", min: 1.0, max: 8.0, step: 0.25, def: 3.25, fmt: (v) => `${v.toFixed(2)}×` },
        { key: "octaves", label: "Detail octaves", type: "range", min: 1, max: 6, step: 1, def: 4, fmt: (v) => `${v}` },
        { key: "warp", label: "Swirl / contrast", type: "range", min: 0.4, max: 2.4, step: 0.1, def: 1.2, fmt: (v) => `${v.toFixed(1)}×` },
        { key: "seed", label: "Seed", type: "range", min: 1, max: 32, step: 1, def: 11, fmt: (v) => `#${v}` },
      ],
    },
    turing: {
      label: "Reaction-Diffusion (Turing)",
      params: [
        {
          key: "preset",
          label: "Morphology",
          type: "select",
          def: "coral",
          options: [
            { value: "coral", label: "Coral Labyrinth" },
            { value: "spots", label: "Leopard Spots" },
            { value: "stripes", label: "Zebra Stripes" },
            { value: "mitosis", label: "Dividing Cells" },
          ],
        },
        { key: "steps", label: "Growth steps", type: "range", min: 80, max: 420, step: 20, def: 220, fmt: (v) => `${v}` },
        { key: "seed", label: "Seed", type: "range", min: 1, max: 20, step: 1, def: 3, fmt: (v) => `#${v}` },
      ],
    },
    interference: {
      label: "Moiré Wave Interference",
      params: [
        { key: "freq", label: "Wave frequency", type: "range", min: 6, max: 36, step: 2, def: 18, fmt: (v) => `${v}` },
        { key: "spread", label: "Source spread", type: "range", min: 0.08, max: 0.45, step: 0.02, def: 0.22, fmt: (v) => v.toFixed(2) },
      ],
    },
    voronoi: {
      label: "Voronoi Stained Glass",
      params: [
        { key: "sites", label: "Cell count", type: "range", min: 6, max: 48, step: 2, def: 20, fmt: (v) => `${v}` },
        { key: "seed", label: "Seed", type: "range", min: 1, max: 25, step: 1, def: 1, fmt: (v) => `#${v}` },
      ],
    },
    kaleidoscope: {
      label: "Kaleidoscope Medallion",
      params: [
        { key: "folds", label: "Mirror folds", type: "range", min: 4, max: 12, step: 2, def: 8, fmt: (v) => `${v}-fold` },
        { key: "detail", label: "Facet detail", type: "range", min: 1, max: 6, step: 1, def: 3, fmt: (v) => `${v}` },
        { key: "twist", label: "Mirror twist", type: "range", min: -3, max: 3, step: 0.25, def: 0, fmt: (v) => v.toFixed(2) },
        { key: "seed", label: "Pattern seed", type: "range", min: 1, max: 24, step: 1, def: 4, fmt: (v) => `#${v}` },
      ],
    },
    "kaleidoscope-hst": {
      label: "Kaleidoscope Star (HST)",
      params: [
        { key: "rings", label: "Star complexity", type: "range", min: 1, max: 5, step: 1, def: 3, fmt: (v) => `${v}` },
        { key: "seed", label: "Pattern seed", type: "range", min: 1, max: 24, step: 1, def: 5, fmt: (v) => `#${v}` },
      ],
    },
    "bargello-wave": {
      label: "Bargello Sine Wave",
      params: [
        { key: "freq", label: "Wave frequency", type: "range", min: 0.5, max: 4.0, step: 0.25, def: 1.25, fmt: (v) => `${v.toFixed(2)}×` },
        { key: "amp", label: "Wave height", type: "range", min: 0.05, max: 0.5, step: 0.05, def: 0.25, fmt: (v) => `${Math.round(v * 100)}%` },
        { key: "repeat", label: "Band repeat", type: "range", min: 0.6, max: 3.0, step: 0.2, def: 1.4, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
    "fibonacci-spiral": {
      label: "Fibonacci Golden Spiral",
      params: [
        { key: "arms", label: "Spiral arms", type: "range", min: 2, max: 13, step: 1, def: 5, fmt: (v) => `${v}` },
        { key: "twist", label: "Spiral twist", type: "range", min: 0.5, max: 5.0, step: 0.25, def: 2.25, fmt: (v) => v.toFixed(2) },
      ],
    },
    truchet: {
      label: "Truchet Labyrinth",
      params: [
        { key: "seed", label: "Weave variation", type: "range", min: 1, max: 16, step: 1, def: 3, fmt: (v) => `#${v}` },
        { key: "bands", label: "Color zones", type: "range", min: 1, max: 4, step: 1, def: 1, fmt: (v) => `${v}×` },
      ],
    },
    "log-cabin": {
      label: "Log Cabin Concentric",
      params: [
        { key: "ringWidth", label: "Ring width", type: "range", min: 1, max: 4, step: 1, def: 1, fmt: (v) => `${v} sq` },
      ],
    },
    "xor-mosaic": {
      label: "Bitwise XOR Mosaic",
      params: [
        { key: "mod", label: "Modulo", type: "range", min: 3, max: 23, step: 1, def: 9, fmt: (v) => `mod ${v}` },
        { key: "zoom", label: "Scale", type: "range", min: 1, max: 4, step: 1, def: 1, fmt: (v) => `${v}×` },
        {
          key: "mirror",
          label: "Symmetry",
          type: "select",
          def: "quad",
          options: [
            { value: "quad", label: "4-Way Quilt Medallion" },
            { value: "corner", label: "Corner Cascade" },
          ],
        },
      ],
    },
    "ulam-spiral": {
      label: "Ulam Prime Spiral",
      params: [
        { key: "start", label: "Start integer", type: "range", min: 1, max: 41, step: 1, def: 1, fmt: (v) => `${v}` },
        {
          key: "mode",
          label: "Coloring",
          type: "select",
          def: "primes",
          options: [
            { value: "primes", label: "Prime Diagonals" },
            { value: "divisors", label: "Divisor Richness" },
          ],
        },
      ],
    },
    "cellular-rule90": {
      label: "Wolfram Cellular Automaton",
      params: [
        {
          key: "rule",
          label: "Wolfram Rule",
          type: "select",
          def: "90",
          options: [
            { value: "90", label: "Rule 90 (Sierpinski Lace)" },
            { value: "30", label: "Rule 30 (Chaotic Cone)" },
            { value: "110", label: "Rule 110 (Turing Complete)" },
            { value: "150", label: "Rule 150 (Diamond Weave)" },
            { value: "184", label: "Rule 184 (Diagonal Flow)" },
          ],
        },
      ],
    },
    "game-of-life": {
      label: "Game of Life / Heat-Map",
      params: [
        {
          key: "rule",
          label: "Automaton rule",
          type: "select",
          def: "life",
          options: [
            { value: "life", label: "Conway's Game of Life (B3/S23)" },
            { value: "langton", label: "Langton's Ant Trails" },
            { value: "highlife", label: "HighLife Replicator (B36/S23)" },
            { value: "day-night", label: "Day & Night Batik" },
          ],
        },
        { key: "steps", label: "Generations", type: "range", min: 5, max: 120, step: 5, def: 35, fmt: (v) => `${v}` },
        {
          key: "symmetry",
          label: "Symmetry",
          type: "select",
          def: "quad",
          options: [
            { value: "quad", label: "4-Way Medallion" },
            { value: "octal", label: "8-Way Kaleidoscope" },
            { value: "none", label: "Organic Freeform" },
          ],
        },
        { key: "seed", label: "Seed pattern", type: "range", min: 1, max: 24, step: 1, def: 7, fmt: (v) => `#${v}` },
      ],
    },
    hilbert: {
      label: "Hilbert Space-Filling Curve",
      params: [
        { key: "cycles", label: "Color cycles", type: "range", min: 1, max: 4, step: 0.5, def: 1, fmt: (v) => `${v.toFixed(1)}×` },
      ],
    },
  };

  function getDefaultMathParams(patternId) {
    const spec = MATH_PATTERN_SPECS[patternId];
    const out = {};
    if (spec && Array.isArray(spec.params)) {
      spec.params.forEach((p) => {
        out[p.key] = p.def;
      });
    }
    return out;
  }

  function getMathParam(patternId, key) {
    if (state.mathParams && state.mathParams[key] !== undefined) return state.mathParams[key];
    const spec = MATH_PATTERN_SPECS[patternId];
    const defParam = spec?.params?.find((p) => p.key === key);
    return defParam ? defParam.def : 0;
  }

  function isPrimeNum(n) {
    if (n < 2) return false;
    if (n === 2 || n === 3) return true;
    if (n % 2 === 0 || n % 3 === 0) return false;
    for (let i = 5; i * i <= n; i += 6) {
      if (n % i === 0 || n % (i + 2) === 0) return false;
    }
    return true;
  }

  function countDivisorsNum(n) {
    if (n <= 1) return 1;
    let cnt = 0;
    const lim = Math.floor(Math.sqrt(n));
    for (let i = 1; i <= lim; i++) {
      if (n % i === 0) cnt += i * i === n ? 1 : 2;
    }
    return cnt;
  }

  // Exact integer value at (dx, dy) on an Ulam spiral starting at `start` in the center
  function ulamSpiralValue(dx, dy, start = 1) {
    const k = Math.max(Math.abs(dx), Math.abs(dy));
    if (k === 0) return start;
    const maxVal = (2 * k + 1) * (2 * k + 1);
    let offset = 0;
    if (dy === k) offset = k - dx;
    else if (dx === -k) offset = 2 * k + (k - dy);
    else if (dy === -k) offset = 4 * k + (dx + k);
    else offset = 6 * k + (dy + k);
    return start + (maxVal - 1 - offset);
  }

  // Compact Gray-Scott Reaction-Diffusion solver (returns Float32Array of B-chemical values 0..1)
  function computeTuringGrid(gw, gh, preset, steps, seedNum) {
    const presets = {
      coral: { f: 0.0545, k: 0.062 },
      spots: { f: 0.035, k: 0.065 },
      stripes: { f: 0.042, k: 0.059 },
      mitosis: { f: 0.028, k: 0.062 },
    };
    const { f, k } = presets[preset] || presets.coral;
    const N = gw * gh;
    let a = new Float32Array(N).fill(1);
    let b = new Float32Array(N);
    let nextA = new Float32Array(N);
    let nextB = new Float32Array(N);

    // Deterministic seeds
    let s = (seedNum * 2654435761) | 0;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      return ((s >>> 0) % 10000) / 10000;
    };
    const patchCount = Math.max(6, Math.min(18, Math.round((gw * gh) / 90)));
    for (let p = 0; p < patchCount; p++) {
      const cx = Math.floor(rand() * gw);
      const cy = Math.floor(rand() * gh);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = (cx + dx + gw) % gw;
          const y = (cy + dy + gh) % gh;
          b[y * gw + x] = 1;
        }
      }
    }

    const dA = 1.0;
    const dB = 0.5;
    for (let step = 0; step < steps; step++) {
      for (let y = 0; y < gh; y++) {
        const yUp = ((y - 1 + gh) % gh) * gw;
        const yMid = y * gw;
        const yDn = ((y + 1) % gh) * gw;
        for (let x = 0; x < gw; x++) {
          const xL = (x - 1 + gw) % gw;
          const xR = (x + 1) % gw;
          const i = yMid + x;
          const ca = a[i];
          const cb = b[i];
          const lapA =
            a[yUp + x] * 0.2 +
            a[yDn + x] * 0.2 +
            a[yMid + xL] * 0.2 +
            a[yMid + xR] * 0.2 +
            a[yUp + xL] * 0.05 +
            a[yUp + xR] * 0.05 +
            a[yDn + xL] * 0.05 +
            a[yDn + xR] * 0.05 -
            ca;
          const lapB =
            b[yUp + x] * 0.2 +
            b[yDn + x] * 0.2 +
            b[yMid + xL] * 0.2 +
            b[yMid + xR] * 0.2 +
            b[yUp + xL] * 0.05 +
            b[yUp + xR] * 0.05 +
            b[yDn + xL] * 0.05 +
            b[yDn + xR] * 0.05 -
            cb;
          const abb = ca * cb * cb;
          nextA[i] = Math.max(0, Math.min(1, ca + (dA * lapA - abb + f * (1 - ca))));
          nextB[i] = Math.max(0, Math.min(1, cb + (dB * lapB + abb - (k + f) * cb)));
        }
      }
      const tmpA = a;
      a = nextA;
      nextA = tmpA;
      const tmpB = b;
      b = nextB;
      nextB = tmpB;
    }
    return b;
  }

  // Convert (x, y) in an n x n (power-of-2) grid to 1D Hilbert curve distance d
  function hilbertXy2d(n, x, y) {
    let d = 0;
    let rx;
    let ry;
    let cx = x;
    let cy = y;
    for (let s = n >> 1; s > 0; s >>= 1) {
      rx = (cx & s) > 0 ? 1 : 0;
      ry = (cy & s) > 0 ? 1 : 0;
      d += s * s * ((3 * rx) ^ ry);
      if (ry === 0) {
        if (rx === 1) {
          cx = s - 1 - cx;
          cy = s - 1 - cy;
        }
        const tmp = cx;
        cx = cy;
        cy = tmp;
      }
    }
    return d;
  }

  const MATH_PATTERN_CATEGORIES = [
    {
      label: "Map & Satellite",
      isMapCategory: true,
      items: [
        { id: "map:current", label: "Current Location" },
        { id: "map:satellite", label: "Satellite Imagery…" },
        { id: "map:voyager", label: "Clean Street Map…" },
        { id: "map:topo", label: "Topographic Map…" },
        { id: "map:relief", label: "Shaded Terrain & Coast…" },
      ],
    },
    {
      label: "Classic & Modern Quilt",
      items: ["gradient", "monogram", "lone-star", "tumbling-blocks", "chevron", "tartan", "topo-map", "sunburst"],
    },
    {
      label: "Heritage & Decorative",
      items: ["william-morris", "art-deco", "art-nouveau", "seigaiha", "moroccan-zellige", "bauhaus-grid", "stained-glass"],
    },
    {
      label: "Art Movements & Op Art",
      items: ["mondrian", "gees-bend", "op-art", "hst-blocks"],
    },
    {
      label: "Botanical Close-Ups",
      items: ["orchid-macro", "dahlia-macro", "peony-macro", "sunflower-macro"],
    },
    {
      label: "Fractals",
      items: ["mandelbrot", "burning-ship", "julia", "newton", "sierpinski-carpet", "sierpinski-triangle"],
    },
    {
      label: "Physics & Organic",
      items: ["tide-moon", "soundwave", "perlin", "fire", "chladni", "turing", "interference", "voronoi"],
    },
    {
      label: "Quilt Math & Waves",
      items: ["kaleidoscope", "kaleidoscope-hst", "bargello-wave", "fibonacci-spiral", "truchet", "log-cabin"],
    },
    {
      label: "Algorithmic & Primes",
      items: ["xor-mosaic", "ulam-spiral", "cellular-rule90", "game-of-life", "hilbert"],
    },
  ];

  const GENERATOR_DESCRIPTIONS = {
    "map:current": "Turn live satellite or map imagery of your current location into a quilt — drag the quilt to pan.",
    "map:satellite": "Real overhead satellite photography for any city, island, or landmark on Earth — drag the quilt to pan.",
    "map:voyager": "Clean, label-free street and coastline cartography rendered in your fabric palette.",
    "map:topo": "Topographic elevation lines, waterways, and trail terrain from real map data.",
    "map:relief": "Shaded mountain ridges, valleys, and coastal contours with soft relief lighting.",
    gradient: "Smooth color washes and ombré fades across your palette using linear, radial, diamond, or conic blends.",
    monogram: "Custom letters, initials, or words rendered in crisp quilt-block pixel fonts with optional halo borders.",
    "lone-star": "Traditional radiating star medallion with concentric diamond color bands.",
    "tumbling-blocks": "Classic 3D isometric tumbling cubes shaded across light, medium, and dark fabrics.",
    chevron: "Bold zigzag herringbone bands with adjustable peak count and stripe repeat.",
    tartan: "Crisp woven plaid intersecting vertical and horizontal warp and weft stripes.",
    "topo-map": "Procedural island elevation contours inspired by hand-drawn topographic maps.",
    sunburst: "Radiating compass rays crossed by concentric sunburst rings.",
    "william-morris": "Arts & Crafts botanical trellis with symmetrical acanthus leaves and scrolling stems.",
    "art-deco": "1920s Chrysler-style scalloped fans, stepped sunbursts, and geometric chevron arches.",
    "art-nouveau": "Flowing whiplash curves and organic leaded-glass motifs inspired by Alphonse Mucha.",
    seigaiha: "Traditional Japanese overlapping ocean-wave scales symbolizing calm and good fortune.",
    "moroccan-zellige": "Interlocking Islamic geometric star-and-cross mosaic tilework.",
    "bauhaus-grid": "Modernist geometric composition of quarter-circles, diagonals, and color blocks.",
    "stained-glass": "Cathedral rose windows, Gothic lancet arches, and quatrefoils with your darkest fabric acting as crisp lead framing jewel-toned panes.",
    mondrian: "Recursive asymmetric De Stijl rectangle subdivisions with crisp dark sashing and balanced color weights.",
    "gees-bend": "Hand-improvised wonky housetops, off-kilter strip blocks, and freeform color fields inspired by Gee's Bend quiltmakers.",
    "op-art": "1960s optical illusions — Vasarely 3D bulging spheres, Bridget Riley folded squares, blaze vortices, and wave ribbons.",
    "hst-blocks": "True triangle-first classic blocks — Storm at Sea, Pinwheel Galaxy, Flying Geese Swarms, and Mariner's Compass.",
    "orchid-macro": "Painterly close-up of layered orchid petals radiating from a luminous speckled throat.",
    "dahlia-macro": "Dense spiral tiers of pointed dahlia petals blooming outward from the center.",
    "peony-macro": "Lush ruffled peony petals arranged in soft, overlapping organic whorls.",
    "sunflower-macro": "Golden phyllotaxis seed spiral surrounded by a halo of radiating sunflower petals.",
    mandelbrot: "The iconic infinitely detailed Mandelbrot fractal — zoom and pan to explore hidden spirals.",
    "burning-ship": "A dramatic, jagged fractal silhouette resembling a blazing ship on turbulent waters.",
    julia: "Swirling symmetrical Julia-set lacework controlled by complex seed coordinates.",
    newton: "Root-finding basins of attraction creating stained-glass lobes and braided boundaries.",
    "sierpinski-carpet": "Recursive nested square fractal where each block subdivides into eight smaller frames.",
    "sierpinski-triangle": "Self-similar triangular gasket built from recursively subdivided equilateral triangles.",
    "tide-moon": "A Samish Island special — layered high/low tide curves and lunar phases for Samish Island or any coastal location on Earth.",
    soundwave: "Record 1–2 seconds of voice or music (or upload an audio clip) and weave its live acoustic waveform into an heirloom quilt.",
    perlin: "Smooth 2D Perlin noise producing domain-warped fluid currents, soft clouds, marbled silk, or mountain ridges.",
    fire: "Rising turbulent flames and glowing ember plumes shaped by vertical convection.",
    chladni: "Acoustic resonance patterns formed by vibrating sand on a metal plate at harmonic frequencies.",
    turing: "Biological reaction-diffusion spots, coral labyrinths, and zebra stripes modeled after Alan Turing.",
    interference: "Overlapping concentric ripples creating shimmering moiré wave interference.",
    voronoi: "Cellular stained-glass mosaic partitioning the quilt by nearest seed points.",
    kaleidoscope: "Mirrored radial medallion folding geometric facets around a central axis.",
    "kaleidoscope-hst": "Kaleidoscope star tailored specifically for crisp 45° Half-Square Triangle piecing.",
    "bargello-wave": "Undulating vertical Bargello strips that create a woven, flowing sine-wave illusion.",
    "fibonacci-spiral": "Logarithmic golden-ratio spiral arms echoing nautilus shells and pinecones.",
    truchet: "Seamless weaving labyrinth of randomly rotated quarter-circle Truchet tiles.",
    "log-cabin": "Concentric Log Cabin framing rings stepping outward from a central hearth square.",
    "xor-mosaic": "Retro tapestry weave generated from bitwise XOR coordinates modulo a prime.",
    "ulam-spiral": "Integer spiral highlighting prime numbers, which align along striking diagonal lines.",
    "cellular-rule90": "1D Wolfram cellular automaton evolving row by row into lace, chaos, or diamond weaves.",
    "game-of-life": "Symmetric Conway's Game of Life, HighLife, Day & Night, or Langton's Ant stepped N generations forward, colored by cell age and activity heat.",
    hilbert: "A single continuous space-filling Hilbert curve snaking through every square without crossing.",
  };

  function getGeneratorDescription(id) {
    return GENERATOR_DESCRIPTIONS[id] || "";
  }

  function syncMathMenuLabel() {
    if (!mathMenuLabel) return;
    const spec = state.activeMathPattern ? MATH_PATTERN_SPECS[state.activeMathPattern] : null;
    if (spec) {
      mathMenuLabel.textContent = spec.label;
      if (mathMenuBtn) {
        mathMenuBtn.classList.add("has-pattern");
        const desc = getGeneratorDescription(state.activeMathPattern);
        mathMenuBtn.title = desc
          ? `${spec.label} — ${desc} (Click Properties to adjust or read again)`
          : spec.label;
      }
    } else if (state.activeMap) {
      const styleNames = { satellite: "Satellite", voyager: "Street Map", topo: "Topo Map", relief: "Terrain" };
      const mapLabel = `Map: ${styleNames[state.activeMap.style] || "Satellite"}`;
      mathMenuLabel.textContent = mapLabel;
      if (mathMenuBtn) {
        mathMenuBtn.classList.add("has-pattern");
        const desc = getGeneratorDescription(`map:${state.activeMap.style}`);
        mathMenuBtn.title = desc
          ? `${mapLabel} (${state.activeMap.label}) — ${desc}`
          : `${mapLabel} (${state.activeMap.label})`;
      }
    } else {
      mathMenuLabel.textContent = "Generate";
      if (mathMenuBtn) {
        mathMenuBtn.classList.remove("has-pattern");
        mathMenuBtn.title = "Generate botanical, fractal, heritage, or mathematical quilt patterns from your current palette";
      }
    }
  }

  function closeMathMenuPopover() {
    if (!mathMenuPopover) return;
    mathMenuPopover.hidden = true;
    if (mathMenuBtn) mathMenuBtn.setAttribute("aria-expanded", "false");
  }

  function renderMathMenuPopover() {
    if (!mathMenuPopover) return;
    mathMenuPopover.replaceChildren();
    MATH_PATTERN_CATEGORIES.forEach((cat) => {
      const row = document.createElement("div");
      row.className = "math-cat-row";
      const hasActiveChild = cat.items.includes(state.activeMathPattern);
      if (hasActiveChild) row.classList.add("is-open");

      const catBtn = document.createElement("button");
      catBtn.type = "button";
      catBtn.className = "math-cat-btn";
      catBtn.innerHTML = `<span>${cat.label}</span><span class="math-cat-chevron" aria-hidden="true">▸</span>`;

      const sub = document.createElement("div");
      sub.className = "math-submenu";
      sub.setAttribute("role", "menu");

      const descFooter = document.createElement("div");
      descFooter.className = "math-submenu-desc";
      const defaultEntry =
        cat.items.find((it) => (typeof it === "object" ? it.id : it) === state.activeMathPattern) || cat.items[0];
      const defaultId = typeof defaultEntry === "object" ? defaultEntry?.id : defaultEntry;
      descFooter.textContent = getGeneratorDescription(defaultId);

      cat.items.forEach((entryItem) => {
        const isMapItem = typeof entryItem === "object" && entryItem.id?.startsWith("map:");
        const id = isMapItem ? entryItem.id : entryItem;
        const label = isMapItem ? entryItem.label : MATH_PATTERN_SPECS[id]?.label;
        if (!label) return;
        const desc = getGeneratorDescription(id);
        const itemBtn = document.createElement("button");
        itemBtn.type = "button";
        itemBtn.className = "math-sub-btn";
        itemBtn.dataset.mathPattern = id;
        itemBtn.setAttribute("role", "menuitem");
        if (desc) itemBtn.title = desc;
        if (!isMapItem && state.activeMathPattern === id) itemBtn.classList.add("is-active");
        itemBtn.innerHTML = `<span>${label}</span>${!isMapItem && state.activeMathPattern === id ? '<span aria-hidden="true">✓</span>' : ""}`;
        const showDesc = () => {
          if (desc) descFooter.textContent = desc;
        };
        itemBtn.addEventListener("mouseenter", showDesc);
        itemBtn.addEventListener("focus", showDesc);
        itemBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          closeMathMenuPopover();
          if (isMapItem) {
            const styleId = id.slice(4);
            if (styleId === "current") {
              loadCurrentLocationMap({
                style: state.activeMap?.style || (mapStyleSelect ? mapStyleSelect.value : "satellite") || "satellite",
                zoom: state.activeMap?.zoom || (mapZoomSlider ? Number(mapZoomSlider.value) : 13) || 13,
                extractColors: mapExtractPalette ? mapExtractPalette.checked : true,
                openOnError: true,
              });
            } else {
              openMapPopover(styleId);
            }
            return;
          }
          state.mathParams = getDefaultMathParams(id);
          state.mathTransform = { offsetX: 0, offsetY: 0, scale: 1.0, rotate: 0 };
          applyMathPattern(id, { record: true });
          if ((id === "monogram" || id === "tide-moon") && mathPropsPopover && mathPropsPopover.hidden) {
            openMathPropsPopover();
          } else if (mathPropsPopover && !mathPropsPopover.hidden) {
            renderMathPropsControls();
          }
        });
        sub.appendChild(itemBtn);
      });

      if (descFooter.textContent) {
        sub.appendChild(descFooter);
      }

      const positionSubmenu = () => {
        sub.classList.remove("is-flipped-left");
        sub.style.top = "";
        if (window.innerWidth <= 720) return;
        const menuRect = mathMenuPopover.getBoundingClientRect();
        const subRect = sub.getBoundingClientRect();
        if (
          menuRect.right + subRect.width + 12 > window.innerWidth &&
          menuRect.left - subRect.width - 12 >= 8
        ) {
          sub.classList.add("is-flipped-left");
        }
        const updatedRect = sub.getBoundingClientRect();
        const overflowBottom = updatedRect.bottom - (window.innerHeight - 10);
        if (overflowBottom > 0) {
          const shiftUp = Math.min(overflowBottom, updatedRect.top - 10);
          sub.style.top = `${Math.round(-5.6 - shiftUp)}px`;
        }
      };

      const openRow = () => {
        mathMenuPopover.querySelectorAll(".math-cat-row.is-open").forEach((el) => {
          if (el !== row) el.classList.remove("is-open");
        });
        row.classList.add("is-open");
        positionSubmenu();
      };
      row.addEventListener("mouseenter", openRow);
      catBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (row.classList.contains("is-open")) {
          row.classList.remove("is-open");
        } else {
          openRow();
        }
      });

      row.appendChild(catBtn);
      row.appendChild(sub);
      mathMenuPopover.appendChild(row);
    });
  }

  function openMathMenuPopover() {
    if (!mathMenuPopover || !mathMenuBtn) return;
    if (!mathMenuPopover.hidden) {
      closeMathMenuPopover();
      return;
    }
    closeHistoryPopover();
    closeSwatchPopover();
    closeMathPropsPopover();
    renderMathMenuPopover();
    mathMenuPopover.hidden = false;
    mathMenuBtn.setAttribute("aria-expanded", "true");

    const rect = mathMenuBtn.getBoundingClientRect();
    const popRect = mathMenuPopover.getBoundingClientRect();
    const margin = 10;
    let left = rect.left;
    if (left + popRect.width > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - popRect.width - margin);
    }
    let top = rect.bottom + 6;
    if (top + popRect.height > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - popRect.height - 6);
    }
    mathMenuPopover.style.left = `${Math.round(left)}px`;
    mathMenuPopover.style.top = `${Math.round(top)}px`;
  }

  if (mathMenuBtn) {
    mathMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openMathMenuPopover();
    });
  }
  document.addEventListener("click", (e) => {
    if (!mathMenuPopover || mathMenuPopover.hidden) return;
    if (mathMenuPopover.contains(e.target)) return;
    if (e.target === mathMenuBtn || (e.target.closest && e.target.closest("#math-menu-btn"))) return;
    closeMathMenuPopover();
  });

  function syncCanvasDragCursor() {
    if (!quiltCanvas) return;
    const isZoomed = (state.viewportZoom || 1) > 1.01;
    const canDrag =
      !state.paintMode &&
      !state.showingOriginal &&
      (state.panMode || isZoomed || Boolean(state.activeMathPattern || state.activeMap));
    quiltCanvas.classList.toggle("is-draggable", canDrag);
  }

  let spaceTempPan = false;
  let spaceReturnToPaint = false;
  let activeViewportPan = null;
  const activeTouchPointers = new Map();
  function setPanMode(enabled) {
    const next = Boolean(enabled);
    if (next && state.paintMode) {
      setPaintMode(false);
    }
    state.panMode = next;
    if (panToggleBtn) {
      panToggleBtn.classList.toggle("is-panning", state.panMode);
      panToggleBtn.setAttribute("aria-pressed", state.panMode ? "true" : "false");
    }
    syncCanvasDragCursor();
  }

  if (fillToggleBtn) {
    fillToggleBtn.addEventListener("click", () => {
      if (!state.image) return;
      if (state.paintMode && state.paintBrush === "fill") {
        setPaintMode(false);
      } else {
        setPaintMode(true, "fill");
      }
    });
  }

  if (eyedropperToggleBtn) {
    eyedropperToggleBtn.addEventListener("click", () => {
      if (!state.image) return;
      if (state.paintMode && state.paintBrush === "eyedropper") {
        setPaintMode(false);
      } else {
        setPaintMode(true, "eyedropper");
      }
    });
  }

  if (smoothToggleBtn) {
    smoothToggleBtn.addEventListener("click", () => {
      if (!state.image) return;
      if (state.paintMode && state.paintBrush === "smooth") {
        setPaintMode(false);
      } else {
        setPaintMode(true, "smooth");
      }
    });
  }

  if (panToggleBtn) {
    panToggleBtn.addEventListener("click", () => {
      if (!state.image) return;
      setPanMode(!state.panMode);
    });
  }

  window.addEventListener("keyup", (e) => {
    if (e.code === "Space" && spaceTempPan) {
      spaceTempPan = false;
      const shouldReturnPaint = spaceReturnToPaint;
      spaceReturnToPaint = false;
      if (shouldReturnPaint) {
        setPaintMode(true);
      } else {
        syncCanvasDragCursor();
      }
    }
  });

  function syncMathPropsButton() {
    syncMathMenuLabel();
    syncCanvasDragCursor();
    if (!mathPropsBtn) return;
    const hasActive = Boolean(
      (state.activeMathPattern && MATH_PATTERN_SPECS[state.activeMathPattern]) || state.activeMap
    );
    mathPropsBtn.hidden = !hasActive;
    const isOpen =
      (mathPropsPopover && !mathPropsPopover.hidden) || (mapPopover && !mapPopover.hidden);
    mathPropsBtn.classList.toggle("is-open", hasActive && isOpen);
  }

  // --- Soundwave / Voice Quilt (1.8s Web Audio Recorder + File Decoder + Built-in Envelopes) ---
  const SOUNDWAVE_PRESETS = {
    voice: [
      6, 10, 18, 34, 62, 84, 72, 46, 24, 14, 10, 16, 28, 54, 78, 96,
      100, 88, 70, 52, 38, 22, 14, 12, 20, 42, 68, 86, 92, 80, 64, 48,
      36, 26, 18, 12, 16, 30, 58, 82, 94, 86, 74, 58, 44, 34, 28, 22,
      18, 15, 12, 10, 8, 7, 6, 5, 4, 4, 3, 3, 2, 2, 2, 2,
    ],
    surf: [
      18, 22, 28, 36, 48, 62, 76, 88, 96, 100, 94, 84, 74, 66, 58, 50,
      44, 38, 34, 30, 26, 24, 28, 36, 46, 58, 70, 80, 86, 82, 74, 64,
      54, 46, 40, 34, 30, 26, 24, 26, 32, 42, 54, 68, 82, 92, 96, 88,
      76, 62, 50, 40, 32, 26, 22, 18, 16, 14, 12, 10, 9, 8, 7, 6,
    ],
    chord: [
      12, 48, 92, 100, 94, 86, 79, 73, 68, 64, 60, 57, 54, 51, 49, 46,
      44, 42, 40, 38, 36, 35, 33, 31, 30, 29, 27, 26, 25, 24, 23, 22,
      21, 20, 19, 18, 18, 17, 16, 15, 15, 14, 13, 13, 12, 12, 11, 11,
      10, 10, 9, 9, 8, 8, 8, 7, 7, 7, 6, 6, 6, 5, 5, 5,
    ],
  };

  function encodeSoundwaveBins(rawSamples, tag = "rec") {
    if (!rawSamples || rawSamples.length === 0) return "voice";
    let maxRaw = 1e-6;
    for (let i = 0; i < rawSamples.length; i++) {
      if (rawSamples[i] > maxRaw) maxRaw = rawSamples[i];
    }
    const thresh = maxRaw * 0.08;
    let start = 0;
    let end = rawSamples.length - 1;
    while (start < end - 6 && rawSamples[start] < thresh) start++;
    while (end > start + 6 && rawSamples[end] < thresh) end--;
    const sliceLen = Math.max(1, end - start + 1);

    const BINS = 64;
    const out = new Array(BINS);
    let peak = 1e-6;
    for (let b = 0; b < BINS; b++) {
      const i0 = start + Math.floor((b / BINS) * sliceLen);
      const i1 = Math.max(i0 + 1, start + Math.floor(((b + 1) / BINS) * sliceLen));
      let sum = 0;
      let cnt = 0;
      for (let i = i0; i < i1 && i <= end; i++) {
        sum += rawSamples[i];
        cnt++;
      }
      const v = cnt > 0 ? sum / cnt : 0;
      out[b] = v;
      if (v > peak) peak = v;
    }
    const quant = out.map((v) => Math.max(2, Math.min(99, Math.round(Math.pow(v / peak, 0.78) * 99))));
    return `${tag}:${quant.join(",")}`;
  }

  function describeSoundwaveClip(clipVal) {
    const s = String(clipVal || "voice");
    if (s.startsWith("rec:")) {
      return { badge: "Live Mic", note: "Captured 1.8s voice clip — saved inside your .quilt project." };
    }
    if (s.startsWith("file:")) {
      const bar = s.indexOf("|");
      const fname = bar > 5 ? s.slice(5, bar) : "Audio clip";
      return { badge: "Uploaded", note: `Decoded from ${fname} — saved inside your .quilt project.` };
    }
    if (s === "surf") return { badge: "Sample", note: "Samish Bay rolling surf — click Record 2s Clip to use your own voice." };
    if (s === "chord") return { badge: "Sample", note: "Acoustic guitar chord — click Record 2s Clip to use your own voice." };
    return { badge: "Sample", note: '"I Love You" sample voice — click Record 2s Clip to capture your own.' };
  }

  function parseSoundwaveEnvelope(clipVal, smoothPasses = 1) {
    const s = String(clipVal || "voice");
    let raw = SOUNDWAVE_PRESETS.voice;
    if (s.startsWith("rec:")) {
      const parts = s.slice(4).split(",").map((n) => Number(n) || 0);
      if (parts.length >= 8) raw = parts;
    } else if (s.startsWith("file:")) {
      const bar = s.indexOf("|");
      const dataStr = bar >= 0 ? s.slice(bar + 1) : s.slice(5);
      const parts = dataStr.split(",").map((n) => Number(n) || 0);
      if (parts.length >= 8) raw = parts;
    } else if (SOUNDWAVE_PRESETS[s]) {
      raw = SOUNDWAVE_PRESETS[s];
    }
    const n = raw.length;
    let arr = new Float32Array(n);
    let maxV = 1;
    for (let i = 0; i < n; i++) {
      arr[i] = Math.max(0, raw[i]);
      if (arr[i] > maxV) maxV = arr[i];
    }
    for (let i = 0; i < n; i++) arr[i] /= maxV;
    for (let p = 0; p < smoothPasses; p++) {
      const next = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const l = arr[Math.max(0, i - 1)];
        const c = arr[i];
        const r = arr[Math.min(n - 1, i + 1)];
        next[i] = l * 0.25 + c * 0.5 + r * 0.25;
      }
      arr = next;
    }
    return arr;
  }

  async function recordTwoSecondSoundwave({ durationMs = 1800, onProgress } = {}) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Microphone recording is not supported in this browser — try Upload instead.");
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const timeBuf = new Uint8Array(analyser.fftSize);
      const samples = [];
      const startT = performance.now();

      await new Promise((resolve) => {
        const tick = () => {
          const elapsed = performance.now() - startT;
          analyser.getByteTimeDomainData(timeBuf);
          let sumSq = 0;
          for (let i = 0; i < timeBuf.length; i++) {
            const d = (timeBuf[i] - 128) / 128;
            sumSq += d * d;
          }
          const rms = Math.sqrt(sumSq / timeBuf.length);
          samples.push(rms);
          if (onProgress) onProgress(Math.min(1, elapsed / durationMs), Math.min(1, rms * 3.8));
          if (elapsed >= durationMs) {
            resolve();
          } else {
            requestAnimationFrame(tick);
          }
        };
        requestAnimationFrame(tick);
      });

      return encodeSoundwaveBins(samples, "rec");
    } finally {
      stream.getTracks().forEach((tr) => tr.stop());
      if (ctx && typeof ctx.close === "function") ctx.close().catch(() => {});
    }
  }

  async function decodeAudioFileToSoundwave(file) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const buf = await file.arrayBuffer();
      const audio = await ctx.decodeAudioData(buf);
      const ch = audio.getChannelData(0);
      const sr = audio.sampleRate || 44100;
      const winSamples = Math.min(ch.length, Math.round(sr * 2.2));
      let bestStart = 0;
      if (ch.length > winSamples) {
        const hop = Math.max(1, Math.floor(sr * 0.25));
        let bestEnergy = -1;
        for (let s = 0; s + winSamples <= ch.length; s += hop) {
          let e = 0;
          const stride = Math.max(1, Math.floor(winSamples / 400));
          for (let i = s; i < s + winSamples; i += stride) e += ch[i] * ch[i];
          if (e > bestEnergy) {
            bestEnergy = e;
            bestStart = s;
          }
        }
      }
      const rawBins = [];
      const step = Math.max(1, Math.floor(winSamples / 96));
      for (let i = bestStart; i < bestStart + winSamples; i += step) {
        let sumSq = 0;
        const endI = Math.min(bestStart + winSamples, i + step);
        for (let j = i; j < endI; j++) sumSq += ch[j] * ch[j];
        rawBins.push(Math.sqrt(sumSq / Math.max(1, endI - i)));
      }
      const safeName = (file.name || "audio").replace(/[|:]/g, "").slice(0, 24);
      const encoded = encodeSoundwaveBins(rawBins, `file:${safeName}`);
      return encoded.replace(`file:${safeName}:`, `file:${safeName}|`);
    } finally {
      if (ctx && typeof ctx.close === "function") ctx.close().catch(() => {});
    }
  }

  function closeMathPropsPopover() {
    if (!mathPropsPopover) return;
    mathPropsPopover.hidden = true;
    syncMathPropsButton();
  }

  function renderMathPropsControls() {
    if (!mathPropsBody || !state.activeMathPattern) return;
    const spec = MATH_PATTERN_SPECS[state.activeMathPattern];
    if (!spec) return;
    if (mathPropsTitle) mathPropsTitle.textContent = spec.label;
    if (mathReversePalette) mathReversePalette.checked = Boolean(state.mathReversePalette);

    mathPropsBody.replaceChildren();
    const patternDesc = getGeneratorDescription(state.activeMathPattern);
    if (patternDesc) {
      const descEl = document.createElement("p");
      descEl.className = "math-props-desc";
      descEl.textContent = patternDesc;
      mathPropsBody.appendChild(descEl);
    }
    spec.params.forEach((p) => {
      const wrap = document.createElement("div");
      wrap.className = "math-prop-control";

      const head = document.createElement("div");
      head.className = "math-prop-head";
      const lbl = document.createElement("label");
      lbl.textContent = p.label;
      head.appendChild(lbl);

      const curVal = getMathParam(state.activeMathPattern, p.key);

      if (p.type === "soundwave-recorder") {
        const curClip = String(curVal || "voice");
        const clipMeta = describeSoundwaveClip(curClip);

        const badgeSpan = document.createElement("span");
        badgeSpan.className = "control-value";
        badgeSpan.textContent = clipMeta.badge;
        head.appendChild(badgeSpan);

        const actionsRow = document.createElement("div");
        actionsRow.className = "soundwave-actions";

        const recBtn = document.createElement("button");
        recBtn.type = "button";
        recBtn.className = "btn btn-primary btn-small soundwave-rec-btn";
        recBtn.innerHTML =
          '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="19" x2="12" y2="22"/></svg><span>Record 2s Clip</span>';

        const uploadBtn = document.createElement("button");
        uploadBtn.type = "button";
        uploadBtn.className = "btn btn-subtle btn-small soundwave-upload-btn";
        uploadBtn.textContent = "Upload";
        uploadBtn.title = "Decode an audio file (.mp3, .wav, .m4a) into a 2-second quilt soundwave";

        const fileInp = document.createElement("input");
        fileInp.type = "file";
        fileInp.accept = "audio/*";
        fileInp.hidden = true;

        const meter = document.createElement("div");
        meter.className = "soundwave-meter";
        meter.hidden = true;
        const meterFill = document.createElement("div");
        meterFill.className = "soundwave-meter-fill";
        meter.appendChild(meterFill);

        const note = document.createElement("p");
        note.className = "tide-loc-note";
        note.textContent = clipMeta.note;

        const chips = document.createElement("div");
        chips.className = "map-quick-chips";
        [
          { label: '"I Love You"', key: "voice" },
          { label: "Ocean Surf", key: "surf" },
          { label: "Guitar Chord", key: "chord" },
        ].forEach((preset) => {
          const cBtn = document.createElement("button");
          cBtn.type = "button";
          cBtn.className = "map-chip";
          cBtn.textContent = preset.label;
          cBtn.addEventListener("click", () => {
            state.mathParams.clip = preset.key;
            const m = describeSoundwaveClip(preset.key);
            badgeSpan.textContent = m.badge;
            note.classList.remove("is-error");
            note.textContent = m.note;
            if (state.activeMathPattern === "soundwave") {
              applyMathPattern("soundwave", { record: true, coalesceKey: "math-soundwave-clip" });
            }
          });
          chips.appendChild(cBtn);
        });

        let isRecordingNow = false;
        recBtn.addEventListener("click", async () => {
          if (isRecordingNow) return;
          isRecordingNow = true;
          recBtn.disabled = true;
          uploadBtn.disabled = true;
          recBtn.classList.add("is-recording");
          meter.hidden = false;
          meterFill.style.width = "4%";
          note.classList.remove("is-error");
          note.textContent = "Listening… speak, laugh, or play a note (1.8s)";
          const labelSpan = recBtn.querySelector("span");
          try {
            const encoded = await recordTwoSecondSoundwave({
              durationMs: 1800,
              onProgress: (frac, level) => {
                const rem = Math.max(0.1, (1 - frac) * 1.8);
                if (labelSpan) labelSpan.textContent = `Recording ${rem.toFixed(1)}s…`;
                meterFill.style.width = `${Math.round(Math.max(8, Math.min(100, level * 110)))}%`;
              },
            });
            state.mathParams.clip = encoded;
            const m = describeSoundwaveClip(encoded);
            badgeSpan.textContent = m.badge;
            note.textContent = m.note;
            if (state.activeMathPattern === "soundwave") {
              applyMathPattern("soundwave", { record: true });
            }
          } catch (err) {
            note.classList.add("is-error");
            note.textContent =
              err?.name === "NotAllowedError"
                ? "Microphone access was denied — allow mic access or click Upload."
                : err?.message || "Could not record audio from microphone.";
          } finally {
            isRecordingNow = false;
            recBtn.disabled = false;
            uploadBtn.disabled = false;
            recBtn.classList.remove("is-recording");
            if (labelSpan) labelSpan.textContent = "Record 2s Clip";
            meter.hidden = true;
          }
        });

        uploadBtn.addEventListener("click", () => fileInp.click());
        fileInp.addEventListener("change", async () => {
          const f = fileInp.files && fileInp.files[0];
          fileInp.value = "";
          if (!f) return;
          recBtn.disabled = true;
          uploadBtn.disabled = true;
          note.classList.remove("is-error");
          note.textContent = `Decoding ${f.name}…`;
          try {
            const encoded = await decodeAudioFileToSoundwave(f);
            state.mathParams.clip = encoded;
            const m = describeSoundwaveClip(encoded);
            badgeSpan.textContent = m.badge;
            note.textContent = m.note;
            if (state.activeMathPattern === "soundwave") {
              applyMathPattern("soundwave", { record: true });
            }
          } catch (err) {
            note.classList.add("is-error");
            note.textContent = err?.message || "Could not decode that audio file.";
          } finally {
            recBtn.disabled = false;
            uploadBtn.disabled = false;
          }
        });

        actionsRow.appendChild(recBtn);
        actionsRow.appendChild(uploadBtn);
        actionsRow.appendChild(fileInp);
        wrap.appendChild(head);
        wrap.appendChild(actionsRow);
        wrap.appendChild(meter);
        wrap.appendChild(chips);
        wrap.appendChild(note);
      } else if (p.type === "tide-location") {
        const curLocStr = String(curVal || "Samish Island, WA");
        const activeProf = getSyncTideProfile(curLocStr);

        const badgeSpan = document.createElement("span");
        badgeSpan.className = "control-value";
        badgeSpan.textContent = activeProf.regimeShort || "Mixed Tide";
        head.appendChild(badgeSpan);

        const row = document.createElement("div");
        row.className = "map-search-row";

        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "map-location-input";
        inp.value = curLocStr;
        inp.placeholder = p.placeholder || "Coastal city, island, or lat, lon";
        inp.autocomplete = "off";

        const locBtn = document.createElement("button");
        locBtn.type = "button";
        locBtn.className = "map-locate-btn";
        locBtn.title = "Use tides near my current location";
        locBtn.setAttribute("aria-label", "Use tides near my current location");
        locBtn.innerHTML =
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="8"/></svg>';

        const setBtn = document.createElement("button");
        setBtn.type = "button";
        setBtn.className = "btn btn-subtle btn-small tide-set-btn";
        setBtn.textContent = "Set";

        const note = document.createElement("p");
        note.className = "tide-loc-note";
        note.textContent = activeProf.summary || "Samish Bay, WA · Mixed Semidiurnal";

        const chips = document.createElement("div");
        chips.className = "map-quick-chips";
        [
          { label: "Samish Island", q: "Samish Island, WA" },
          { label: "Seattle", q: "Seattle, WA" },
          { label: "Bay of Fundy", q: "Bay of Fundy, NS" },
          { label: "Honolulu", q: "Honolulu, HI" },
          { label: "Mont-Saint-Michel", q: "Mont-Saint-Michel, France" },
        ].forEach((preset) => {
          const cBtn = document.createElement("button");
          cBtn.type = "button";
          cBtn.className = "map-chip";
          cBtn.textContent = preset.label;
          cBtn.addEventListener("click", () => {
            inp.value = preset.q;
            applyTideQuery(preset.q);
          });
          chips.appendChild(cBtn);
        });

        const applyTideQuery = async (rawQuery, useGeo = false) => {
          setBtn.disabled = true;
          locBtn.disabled = true;
          note.classList.remove("is-error");
          note.textContent = useGeo ? "Finding nearest coast…" : "Loading tide station…";
          try {
            let queryToUse = String(rawQuery || "").trim() || "Samish Island, WA";
            if (useGeo) {
              const geo = await getCurrentLocation({ forceRefresh: false });
              pendingGeoLocation = geo;
              queryToUse = geo.label || `${geo.lat.toFixed(3)}, ${geo.lon.toFixed(3)}`;
              inp.value = queryToUse;
            }
            const prof = await resolveTideLocationAsync(queryToUse);
            state.mathParams.location = prof.label || queryToUse;
            inp.value = state.mathParams.location;
            badgeSpan.textContent = prof.regimeShort || "Mixed Tide";
            note.textContent = prof.summary || prof.label;
            if (state.activeMathPattern === "tide-moon") {
              applyMathPattern("tide-moon", { record: true, coalesceKey: "math-tide-loc" });
            }
          } catch (err) {
            note.classList.add("is-error");
            note.textContent = err?.message || "Could not look up that tide location.";
          } finally {
            setBtn.disabled = false;
            locBtn.disabled = false;
          }
        };

        setBtn.addEventListener("click", () => applyTideQuery(inp.value, false));
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (e.isComposing || e.keyCode === 229) return;
            applyTideQuery(inp.value, false);
          }
        });
        locBtn.addEventListener("click", () => applyTideQuery("", true));

        row.appendChild(inp);
        row.appendChild(locBtn);
        row.appendChild(setBtn);
        wrap.appendChild(head);
        wrap.appendChild(row);
        wrap.appendChild(chips);
        wrap.appendChild(note);
      } else if (p.type === "text") {
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "map-location-input";
        inp.value = String(curVal ?? "");
        if (p.placeholder) inp.placeholder = p.placeholder;
        if (p.maxLength) inp.maxLength = p.maxLength;
        inp.autocomplete = "off";
        inp.addEventListener("input", () => {
          state.mathParams[p.key] = inp.value;
          applyMathPattern(state.activeMathPattern, { record: true, coalesceKey: `math-${p.key}` });
        });
        wrap.appendChild(head);
        wrap.appendChild(inp);
      } else if (p.type === "select") {
        const sel = document.createElement("select");
        sel.className = "math-prop-select";
        p.options.forEach((opt) => {
          const o = document.createElement("option");
          o.value = opt.value;
          o.textContent = opt.label;
          if (String(curVal) === String(opt.value)) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener("change", () => {
          state.mathParams[p.key] = sel.value;
          applyMathPattern(state.activeMathPattern, { record: true, coalesceKey: `math-${p.key}` });
        });
        wrap.appendChild(head);
        wrap.appendChild(sel);
      } else {
        const valSpan = document.createElement("span");
        valSpan.className = "control-value";
        valSpan.textContent = p.fmt ? p.fmt(Number(curVal)) : String(curVal);
        head.appendChild(valSpan);

        const inp = document.createElement("input");
        inp.type = "range";
        inp.min = String(p.min);
        inp.max = String(p.max);
        inp.step = String(p.step);
        inp.value = String(curVal);
        inp.addEventListener("input", () => {
          const num = Number(inp.value);
          state.mathParams[p.key] = num;
          valSpan.textContent = p.fmt ? p.fmt(num) : String(num);
          applyMathPattern(state.activeMathPattern, { record: true, coalesceKey: `math-${p.key}` });
        });
        wrap.appendChild(head);
        wrap.appendChild(inp);
      }
      mathPropsBody.appendChild(wrap);
    });

    // Universal Position, Scale & Rotation controls (apply to EVERY generated pattern!)
    const div = document.createElement("div");
    div.className = "math-props-divider";
    div.textContent = "Position & Transform";
    mathPropsBody.appendChild(div);

    const tGrid = document.createElement("div");
    tGrid.className = "math-transform-grid";
    const tSpecs = [
      { key: "offsetX", label: "Move X", min: -0.75, max: 0.75, step: 0.02, fmt: (v) => `${Math.round(v * 100)}%` },
      { key: "offsetY", label: "Move Y", min: -0.75, max: 0.75, step: 0.02, fmt: (v) => `${Math.round(v * 100)}%` },
      { key: "scale", label: "Scale", min: 0.4, max: 2.5, step: 0.05, fmt: (v) => `${v.toFixed(2)}×` },
      { key: "rotate", label: "Rotate", min: -180, max: 180, step: 5, fmt: (v) => `${Math.round(v)}°` },
    ];
    tSpecs.forEach((tp) => {
      const cell = document.createElement("div");
      cell.className = "math-prop-control";
      const head = document.createElement("div");
      head.className = "math-prop-head";
      const lbl = document.createElement("label");
      lbl.textContent = tp.label;
      const valSpan = document.createElement("span");
      valSpan.className = "control-value";
      const cur = Number(state.mathTransform[tp.key]) || (tp.key === "scale" ? 1 : 0);
      valSpan.textContent = tp.fmt(cur);
      head.appendChild(lbl);
      head.appendChild(valSpan);

      const inp = document.createElement("input");
      inp.type = "range";
      inp.min = String(tp.min);
      inp.max = String(tp.max);
      inp.step = String(tp.step);
      inp.value = String(cur);
      inp.addEventListener("input", () => {
        const num = Number(inp.value);
        state.mathTransform[tp.key] = num;
        valSpan.textContent = tp.fmt(num);
        applyMathPattern(state.activeMathPattern, { record: true, coalesceKey: `math-t-${tp.key}` });
      });
      cell.appendChild(head);
      cell.appendChild(inp);
      tGrid.appendChild(cell);
    });
    mathPropsBody.appendChild(tGrid);
  }

  function openMathPropsPopover() {
    if (!mathPropsPopover || !state.activeMathPattern) return;
    if (!mathPropsPopover.hidden) {
      closeMathPropsPopover();
      return;
    }
    closeHistoryPopover();
    closeSwatchPopover();
    renderMathPropsControls();
    mathPropsPopover.hidden = false;
    syncMathPropsButton();

    const anchor = mathPropsBtn || mathMenuBtn;
    if (anchor) {
      const rect = anchor.getBoundingClientRect();
      const popRect = mathPropsPopover.getBoundingClientRect();
      const margin = 12;
      let left = rect.left;
      if (left + popRect.width > window.innerWidth - margin) {
        left = Math.max(margin, window.innerWidth - popRect.width - margin);
      }
      let top = rect.bottom + 8;
      if (top + popRect.height > window.innerHeight - margin) {
        top = Math.max(margin, rect.top - popRect.height - 8);
      }
      mathPropsPopover.style.left = `${Math.round(left)}px`;
      mathPropsPopover.style.top = `${Math.round(top)}px`;
    }
  }

  if (mathPropsBtn) {
    mathPropsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (state.activeMap && !state.activeMathPattern) {
        if (mapPopover && !mapPopover.hidden) closeMapPopover();
        else openMapPopover(state.activeMap.style);
        syncMathPropsButton();
        return;
      }
      openMathPropsPopover();
    });
  }
  if (mathPropsClose) {
    mathPropsClose.addEventListener("click", closeMathPropsPopover);
  }
  if (mathReversePalette) {
    mathReversePalette.addEventListener("change", () => {
      state.mathReversePalette = mathReversePalette.checked;
      if (state.activeMathPattern) {
        applyMathPattern(state.activeMathPattern, { record: true, coalesceKey: "math-rev" });
      }
    });
  }
  if (mathPropsReset) {
    mathPropsReset.addEventListener("click", () => {
      if (!state.activeMathPattern) return;
      state.mathParams = getDefaultMathParams(state.activeMathPattern);
      state.mathTransform = { offsetX: 0, offsetY: 0, scale: 1.0, rotate: 0 };
      state.mathReversePalette = false;
      renderMathPropsControls();
      applyMathPattern(state.activeMathPattern, { record: true });
    });
  }
  document.addEventListener("click", (e) => {
    if (!mathPropsPopover || mathPropsPopover.hidden) return;
    if (mathPropsPopover.contains(e.target)) return;
    if (e.target === mathPropsBtn || (e.target.closest && e.target.closest("#math-props-btn"))) return;
    closeMathPropsPopover();
  });

  // --- Global & NOAA Coastal Tide Location Engine (defaults to Samish Island, WA) ---
  const NOAA_TIDE_STATIONS = [
    { id: "9449424", name: "Samish Bay / Cherry Point, WA", lat: 48.8633, lon: -122.7583, ineq: 0.72, rangeFt: 11.4 },
    { id: "9449880", name: "Friday Harbor, San Juan Is., WA", lat: 48.5453, lon: -123.0128, ineq: 0.78, rangeFt: 10.6 },
    { id: "9447130", name: "Seattle (Elliott Bay), WA", lat: 47.6019, lon: -122.3392, ineq: 0.74, rangeFt: 11.3 },
    { id: "9444900", name: "Port Townsend, WA", lat: 48.1128, lon: -122.7594, ineq: 0.85, rangeFt: 9.8 },
    { id: "9439040", name: "Astoria (Columbia River), OR", lat: 46.2072, lon: -123.7683, ineq: 0.52, rangeFt: 8.5 },
    { id: "9418767", name: "Humboldt Bay, CA", lat: 40.7667, lon: -124.2167, ineq: 0.56, rangeFt: 6.9 },
    { id: "9414290", name: "San Francisco (Golden Gate), CA", lat: 37.8063, lon: -122.4659, ineq: 0.62, rangeFt: 5.8 },
    { id: "9413450", name: "Monterey Harbor, CA", lat: 36.605, lon: -121.8883, ineq: 0.64, rangeFt: 5.3 },
    { id: "9410660", name: "Los Angeles, CA", lat: 33.72, lon: -118.2717, ineq: 0.66, rangeFt: 5.5 },
    { id: "9410170", name: "San Diego Bay, CA", lat: 32.7142, lon: -117.1736, ineq: 0.64, rangeFt: 5.7 },
    { id: "9455920", name: "Anchorage (Cook Inlet), AK", lat: 61.2375, lon: -149.8906, ineq: 0.34, rangeFt: 29.2 },
    { id: "9452210", name: "Juneau, AK", lat: 58.2986, lon: -134.4119, ineq: 0.42, rangeFt: 16.3 },
    { id: "1612340", name: "Honolulu, Oahu, HI", lat: 21.3067, lon: -157.867, ineq: 0.78, rangeFt: 1.9 },
    { id: "8771450", name: "Galveston Pier 21, TX", lat: 29.31, lon: -94.7933, ineq: 1.15, rangeFt: 1.8 },
    { id: "8729840", name: "Pensacola, FL", lat: 30.4044, lon: -87.2111, ineq: 1.18, rangeFt: 1.6 },
    { id: "8724580", name: "Key West, FL", lat: 24.5508, lon: -81.8081, ineq: 0.58, rangeFt: 1.8 },
    { id: "8720218", name: "Mayport (Jacksonville), FL", lat: 30.3983, lon: -81.4281, ineq: 0.18, rangeFt: 4.9 },
    { id: "8665530", name: "Charleston, SC", lat: 32.7808, lon: -79.9236, ineq: 0.16, rangeFt: 5.8 },
    { id: "8638610", name: "Sewells Point (Norfolk), VA", lat: 36.9467, lon: -76.33, ineq: 0.18, rangeFt: 2.8 },
    { id: "8534720", name: "Atlantic City, NJ", lat: 39.3567, lon: -74.4181, ineq: 0.2, rangeFt: 4.6 },
    { id: "8518750", name: "The Battery, New York, NY", lat: 40.7006, lon: -74.0142, ineq: 0.18, rangeFt: 5.1 },
    { id: "8452660", name: "Newport, RI", lat: 41.5042, lon: -71.3261, ineq: 0.16, rangeFt: 3.9 },
    { id: "8443970", name: "Boston Harbor, MA", lat: 42.3539, lon: -71.0503, ineq: 0.15, rangeFt: 10.3 },
    { id: "8418150", name: "Portland, ME", lat: 43.6581, lon: -70.2442, ineq: 0.15, rangeFt: 9.9 },
    { id: "8413320", name: "Bar Harbor, ME", lat: 44.3917, lon: -68.205, ineq: 0.14, rangeFt: 11.5 },
    { id: "8410140", name: "Eastport (Passamaquoddy / Fundy), ME", lat: 44.9047, lon: -66.9828, ineq: 0.12, rangeFt: 19.4 },
  ];

  const KNOWN_TIDE_PRESETS = {
    "samish island, wa": {
      label: "Samish Island, WA",
      lat: 48.5795,
      lon: -122.5364,
      noaaId: "9449424",
      ineq: 0.72,
      rangeScale: 0.95,
      phaseLag: 0.18,
      regimeShort: "Mixed Tide",
      summary: "Samish Bay / Salish Sea · NOAA 9449424 · Mixed Semidiurnal",
    },
    "samish island": {
      label: "Samish Island, WA",
      lat: 48.5795,
      lon: -122.5364,
      noaaId: "9449424",
      ineq: 0.72,
      rangeScale: 0.95,
      phaseLag: 0.18,
      regimeShort: "Mixed Tide",
      summary: "Samish Bay / Salish Sea · NOAA 9449424 · Mixed Semidiurnal",
    },
    "bay of fundy, ns": {
      label: "Bay of Fundy, NS",
      lat: 45.32,
      lon: -64.52,
      noaaId: "8410140",
      ineq: 0.1,
      rangeScale: 1.38,
      phaseLag: 1.42,
      regimeShort: "Giant Semidiurnal",
      summary: "Bay of Fundy, Nova Scotia · World's highest semidiurnal tides",
    },
    "mont-saint-michel, france": {
      label: "Mont-Saint-Michel, France",
      lat: 48.636,
      lon: -1.5115,
      noaaId: null,
      ineq: 0.12,
      rangeScale: 1.32,
      phaseLag: 2.35,
      regimeShort: "Macro Semidiurnal",
      summary: "Mont-Saint-Michel, Normandy · Dramatic Atlantic spring/neap swells",
    },
    "venice, italy": {
      label: "Venice, Italy",
      lat: 45.4371,
      lon: 12.3326,
      noaaId: null,
      ineq: 0.58,
      rangeScale: 0.48,
      phaseLag: 3.1,
      regimeShort: "Lagoon Mixed",
      summary: "Venetian Lagoon, Adriatic Sea · Gentle mixed Acqua Alta tide",
    },
  };

  const tideProfileCache = new Map();
  const inFlightNoaaFetches = new Set();

  function haversineKm(lat1, lon1, lat2, lon2) {
    const toRad = Math.PI / 180;
    const dLat = (lat2 - lat1) * toRad;
    const dLon = (lon2 - lon1) * toRad;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function findNearestNoaaStation(lat, lon) {
    let best = null;
    let bestKm = Infinity;
    for (let i = 0; i < NOAA_TIDE_STATIONS.length; i++) {
      const st = NOAA_TIDE_STATIONS[i];
      const km = haversineKm(lat, lon, st.lat, st.lon);
      if (km < bestKm) {
        bestKm = km;
        best = st;
      }
    }
    return bestKm <= 280 ? { station: best, km: bestKm } : null;
  }

  function buildHarmonicProfileFromCoords(lat, lon, label) {
    const near = findNearestNoaaStation(lat, lon);
    if (near) {
      const st = near.station;
      const rangeScale = Math.max(0.38, Math.min(1.38, Math.pow(st.rangeFt / 11.0, 0.42)));
      const regimeShort = st.ineq < 0.25 ? "Semidiurnal" : st.ineq > 0.98 ? "Diurnal Tide" : "Mixed Tide";
      return {
        label,
        lat,
        lon,
        noaaId: st.id,
        ineq: st.ineq,
        rangeScale,
        phaseLag: (((lon + 180) / 360) * Math.PI * 4) % (Math.PI * 2),
        regimeShort,
        summary: `NOAA ${st.id} (${st.name}) · ~${st.rangeFt.toFixed(1)} ft range`,
        dailyEnvelopes: null,
      };
    }

    // Global ocean-basin tidal regime approximation from latitude & longitude
    const isAtlanticOrEurope = lon >= -82 && lon <= 18 && lat >= -40 && lat <= 72 && !(lat >= 18 && lat <= 31 && lon <= -80);
    const isGulfOrMed =
      (lat >= 18 && lat <= 31 && lon >= -98 && lon <= -81) ||
      (lat >= 30 && lat <= 46 && lon >= -5 && lon <= 36);
    let ineq = 0.66;
    let rangeScale = 0.85;
    let regimeShort = "Mixed Tide";
    let regimeDesc = "Mixed Semidiurnal";

    if (isGulfOrMed) {
      ineq = 0.96;
      rangeScale = 0.46;
      regimeShort = "Micro / Diurnal";
      regimeDesc = "Gentle Diurnal / Lagoon Tide";
    } else if (isAtlanticOrEurope) {
      ineq = 0.16;
      rangeScale = Math.abs(lat) > 42 ? 1.14 : 0.88;
      regimeShort = "Semidiurnal";
      regimeDesc = "Atlantic Equal Semidiurnal";
    } else if (Math.abs(lat) < 23) {
      ineq = 0.78;
      rangeScale = 0.56;
      regimeShort = "Tropical Mixed";
      regimeDesc = "Tropical Mixed Tide";
    }

    const latStr = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"}`;
    return {
      label,
      lat,
      lon,
      noaaId: null,
      ineq,
      rangeScale,
      phaseLag: (((lon + 180) / 360) * Math.PI * 4 + Math.abs(lat) * 0.04) % (Math.PI * 2),
      regimeShort,
      summary: `${label} (${latStr}) · ${regimeDesc}`,
      dailyEnvelopes: null,
    };
  }

  async function enrichProfileWithNoaaData(prof) {
    if (!prof || !prof.noaaId || prof.dailyEnvelopes || inFlightNoaaFetches.has(prof.noaaId)) return prof;
    inFlightNoaaFetches.add(prof.noaaId);
    try {
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, "0");
      const dd = String(now.getDate()).padStart(2, "0");
      const beginDate = `${yyyy}${mm}${dd}`;
      const url = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?begin_date=${beginDate}&range=720&station=${encodeURIComponent(
        prof.noaaId
      )}&product=predictions&datum=MLLW&time_zone=lst_ldt&interval=hilo&units=english&application=quiltcaster&format=json`;
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 4500) : null;
      const res = await fetch(url, { signal: ctrl ? ctrl.signal : undefined });
      if (timer) clearTimeout(timer);
      if (!res.ok) return prof;
      const data = await res.json();
      const preds = data?.predictions;
      if (!Array.isArray(preds) || preds.length < 20) return prof;

      let minV = Infinity;
      let maxV = -Infinity;
      const byDay = Array.from({ length: 31 }, () => ({ highs: [], lows: [] }));
      const startMs = new Date(`${yyyy}-${mm}-${dd}T00:00:00`).getTime();

      preds.forEach((row) => {
        const v = parseFloat(row.v);
        if (!Number.isFinite(v)) return;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
        const tStr = String(row.t || "").replace(" ", "T");
        const ms = new Date(tStr).getTime();
        const dIdx = Number.isFinite(ms) ? Math.floor((ms - startMs) / 86400000) : -1;
        if (dIdx >= 0 && dIdx < byDay.length) {
          if (row.type === "H") byDay[dIdx].highs.push(v);
          else if (row.type === "L") byDay[dIdx].lows.push(v);
        }
      });

      const spanV = Math.max(0.5, maxV - minV);
      const normH = (v) => (v - minV) / spanV; // 0 = deepest minus low, 1 = highest king high
      const envelopes = [];
      let prev = { hhw: 0.85, lhw: 0.7, hlw: 0.35, llw: 0.15 };
      for (let d = 0; d < 30; d++) {
        const hs = byDay[d].highs.toSorted((a, b) => b - a);
        const ls = byDay[d].lows.toSorted((a, b) => a - b);
        const hhw = hs.length > 0 ? normH(hs[0]) : prev.hhw;
        const lhw = hs.length > 1 ? normH(hs[hs.length - 1]) : hs.length === 1 ? hhw * 0.92 : prev.lhw;
        const llw = ls.length > 0 ? normH(ls[0]) : prev.llw;
        const hlw = ls.length > 1 ? normH(ls[ls.length - 1]) : ls.length === 1 ? Math.min(0.85, llw + 0.08) : prev.hlw;
        prev = { hhw, lhw, hlw, llw };
        envelopes.push(prev);
      }

      prof.dailyEnvelopes = envelopes;
      prof.rangeScale = Math.max(0.38, Math.min(1.38, Math.pow(spanV / 11.0, 0.42)));
      const stInfo = NOAA_TIDE_STATIONS.find((s) => s.id === prof.noaaId);
      prof.summary = `Live NOAA ${prof.noaaId}${stInfo ? ` (${stInfo.name})` : ""} · ${spanV.toFixed(1)} ft 30-day range`;
    } catch {
      // Offline or CORS blocked — harmonic profile remains active seamlessly
    } finally {
      inFlightNoaaFetches.delete(prof.noaaId);
    }
    return prof;
  }

  function getSyncTideProfile(rawQuery) {
    const clean = String(rawQuery || "Samish Island, WA").trim() || "Samish Island, WA";
    const key = clean.toLowerCase();
    if (tideProfileCache.has(key)) {
      return tideProfileCache.get(key);
    }
    if (KNOWN_TIDE_PRESETS[key]) {
      const prof = { ...KNOWN_TIDE_PRESETS[key], dailyEnvelopes: null };
      tideProfileCache.set(key, prof);
      // Kick off non-blocking background NOAA enrichment so default Samish Island gets live 30-day NOAA data!
      if (prof.noaaId) {
        enrichProfileWithNoaaData(prof).then(() => {
          if (state.activeMathPattern === "tide-moon" && !state.userEditedPattern) {
            applyMathPattern("tide-moon", { record: false });
          }
        });
      }
      return prof;
    }
    const coordMatch = clean.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const prof = buildHarmonicProfileFromCoords(Number(coordMatch[1]), Number(coordMatch[2]), clean);
      tideProfileCache.set(key, prof);
      return prof;
    }
    // Fallback to Samish Island until async geocode resolves
    return getSyncTideProfile("Samish Island, WA");
  }

  async function resolveTideLocationAsync(rawQuery) {
    const clean = String(rawQuery || "Samish Island, WA").trim() || "Samish Island, WA";
    const key = clean.toLowerCase();
    if (KNOWN_TIDE_PRESETS[key]) {
      const prof = getSyncTideProfile(clean);
      if (prof.noaaId && !prof.dailyEnvelopes) {
        await enrichProfileWithNoaaData(prof);
      }
      return prof;
    }
    const loc = await geocodeLocation(clean);
    const label = loc.label || clean;
    const prof = buildHarmonicProfileFromCoords(loc.lat, loc.lon, label);
    tideProfileCache.set(key, prof);
    tideProfileCache.set(label.toLowerCase(), prof);
    if (prof.noaaId) {
      await enrichProfileWithNoaaData(prof);
    }
    return prof;
  }

  function applyMathPattern(patternId, { record = true, coalesceKey = null } = {}) {
    const spec = MATH_PATTERN_SPECS[patternId];
    if (!patternId || !spec || !state.image || state.palette.length === 0) return;

    const K = state.palette.length;
    const lumOrder = state.palette
      .map((c, idx) => ({ idx, lum: luminance(c.r, c.g, c.b) }))
      .sort((a, b) => a.lum - b.lum)
      .map((o) => o.idx);
    if (state.mathReversePalette) lumOrder.reverse();

    const pickGrad = (t) => {
      const clamped = Math.max(0, Math.min(0.999999, t));
      return lumOrder[Math.floor(clamped * K)];
    };
    const pickCycle = (n) => lumOrder[((Math.floor(n) % K) + K) % K];

    state.activeMathPattern = patternId;
    state.userEditedPattern = false;
    sliderResizeBase = null;
    state.activeMap = null;
    state.sourcePalette = null;
    state.isBlankQuilt = true;
    state.paintMask.fill(0);
    state.manualCells.clear();
    syncBlankQuiltUI();
    syncGridLayoutUI();
    syncMathPropsButton();

    const cols = state.cols;
    const rows = state.rows;
    const cfg = getLayoutConfig();
    const isSquareGrid = cfg.stagger === "none";
    if (!state.layoutCells || state.layoutCells.length === 0) {
      state.layoutCells = buildLayoutCells(cols, rows, cfg.id);
    }
    const cells = state.layoutCells;

    // Precompute Wolfram elementary cellular automaton rows with 2x overscan for seamless Hand panning
    let caGrid = null;
    let caCols = 0;
    let caRows = 0;
    if (patternId === "cellular-rule90") {
      const ruleNum = Math.max(0, Math.min(255, Number(getMathParam(patternId, "rule")) || 90));
      caCols = Math.max(32, cols * 2);
      caRows = Math.max(32, rows * 2);
      caGrid = Array.from({ length: caRows }, () => new Uint8Array(caCols));
      caGrid[0][Math.floor(caCols / 2)] = 1;
      if (ruleNum === 184) {
        for (let c = 0; c < caCols; c++) caGrid[0][c] = (c * 7 + 3) % 3 === 0 ? 1 : 0;
      }
      for (let r = 1; r < caRows; r++) {
        for (let c = 0; c < caCols; c++) {
          const left = caGrid[r - 1][(c - 1 + caCols) % caCols];
          const mid = caGrid[r - 1][c];
          const right = caGrid[r - 1][(c + 1) % caCols];
          const bits = (left << 2) | (mid << 1) | right;
          caGrid[r][c] = (ruleNum >> bits) & 1;
        }
      }
    }

    // Deterministic 2D hash helper shared by automata, noise, and procedural generators
    const hash2 = (ix, iy, seedVal) => {
      let h = (ix * 374761393 + iy * 668265263 + seedVal * 1442695041) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };

    // Precompute 2D Game of Life / Langton's Ant heat-map cellular automaton
    let lifeHeatGrid = null;
    let lifeW = 0;
    let lifeH = 0;
    if (patternId === "game-of-life") {
      const ruleType = String(getMathParam(patternId, "rule") || "life");
      const genSteps = Math.max(5, Math.min(120, Math.round(Number(getMathParam(patternId, "steps")) || 35)));
      const symMode = String(getMathParam(patternId, "symmetry") || "quad");
      const lSeed = Math.round(Number(getMathParam(patternId, "seed")) || 7);

      lifeW = Math.max(16, Math.min(84, cols));
      lifeH = Math.max(16, Math.min(84, rows));
      const totalCells = lifeW * lifeH;
      lifeHeatGrid = new Float32Array(totalCells);

      if (ruleType === "langton") {
        // Langton's Ant (single ant or 4-ant symmetric medallion) colored by visit activity heat-map
        const board = new Uint8Array(totalCells);
        const visits = new Float32Array(totalCells);
        const dirs = [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ];
        const cx = Math.floor(lifeW / 2);
        const cy = Math.floor(lifeH / 2);
        const offset = 1 + (lSeed % Math.max(2, Math.floor(Math.min(lifeW, lifeH) / 7)));
        const ants =
          symMode === "none"
            ? [{ x: cx, y: cy, d: lSeed % 4 }]
            : [
                { x: (cx - offset + lifeW) % lifeW, y: (cy - offset + lifeH) % lifeH, d: 0 },
                { x: (cx + offset) % lifeW, y: (cy - offset + lifeH) % lifeH, d: 1 },
                { x: (cx + offset) % lifeW, y: (cy + offset) % lifeH, d: 2 },
                { x: (cx - offset + lifeW) % lifeW, y: (cy + offset) % lifeH, d: 3 },
              ];
        const totalTicks = genSteps * (symMode === "none" ? 65 : 32);
        for (let t = 0; t < totalTicks; t++) {
          for (let a = 0; a < ants.length; a++) {
            const ant = ants[a];
            const idx = ant.y * lifeW + ant.x;
            const cur = board[idx];
            ant.d = cur === 0 ? (ant.d + 1) & 3 : (ant.d + 3) & 3;
            board[idx] = cur ^ 1;
            visits[idx] += 1;
            ant.x = (ant.x + dirs[ant.d][0] + lifeW) % lifeW;
            ant.y = (ant.y + dirs[ant.d][1] + lifeH) % lifeH;
          }
        }
        let maxV = 1;
        for (let i = 0; i < totalCells; i++) if (visits[i] > maxV) maxV = visits[i];
        const logMax = Math.log1p(maxV);
        for (let i = 0; i < totalCells; i++) {
          lifeHeatGrid[i] = visits[i] > 0 ? 0.14 + 0.86 * (Math.log1p(visits[i]) / logMax) : 0;
        }
        if (symMode === "octal") {
          const symCopy = new Float32Array(lifeHeatGrid);
          for (let y = 0; y < lifeH; y++) {
            for (let x = 0; x < lifeW; x++) {
              const mx = lifeW - 1 - x;
              const my = lifeH - 1 - y;
              const sx = Math.min(lifeW - 1, Math.round((y / Math.max(1, lifeH - 1)) * (lifeW - 1)));
              const sy = Math.min(lifeH - 1, Math.round((x / Math.max(1, lifeW - 1)) * (lifeH - 1)));
              lifeHeatGrid[y * lifeW + x] = Math.max(
                symCopy[y * lifeW + x],
                symCopy[y * lifeW + mx],
                symCopy[my * lifeW + x],
                symCopy[my * lifeW + mx],
                symCopy[sy * lifeW + sx]
              );
            }
          }
        }
      } else {
        // 2D Life-like Automata (Conway B3/S23, HighLife B36/S23, Day & Night B3678/S34678)
        let cur = new Uint8Array(totalCells);
        let next = new Uint8Array(totalCells);
        const age = new Uint16Array(totalCells);
        const halfW = Math.ceil(lifeW / 2);
        const halfH = Math.ceil(lifeH / 2);
        const density = ruleType === "day-night" ? 0.48 : 0.36;

        const setSym = (x, y, val) => {
          if (x < 0 || x >= lifeW || y < 0 || y >= lifeH) return;
          cur[y * lifeW + x] = val;
          if (symMode === "quad" || symMode === "octal") {
            const mx = lifeW - 1 - x;
            const my = lifeH - 1 - y;
            cur[y * lifeW + mx] = val;
            cur[my * lifeW + x] = val;
            cur[my * lifeW + mx] = val;
            if (symMode === "octal") {
              const sx = Math.min(lifeW - 1, Math.round((y / Math.max(1, lifeH - 1)) * (lifeW - 1)));
              const sy = Math.min(lifeH - 1, Math.round((x / Math.max(1, lifeW - 1)) * (lifeH - 1)));
              cur[sy * lifeW + sx] = val;
              cur[sy * lifeW + (lifeW - 1 - sx)] = val;
              cur[(lifeH - 1 - sy) * lifeW + sx] = val;
              cur[(lifeH - 1 - sy) * lifeW + (lifeW - 1 - sx)] = val;
            }
          }
        };

        const xMax = symMode === "none" ? lifeW : halfW;
        const yMax = symMode === "none" ? lifeH : halfH;
        for (let y = 0; y < yMax; y++) {
          for (let x = 0; x < xMax; x++) {
            const nx0 = (x + 0.5) / lifeW - 0.5;
            const ny0 = (y + 0.5) / lifeH - 0.5;
            const inCore = symMode === "none" ? Math.hypot(nx0, ny0) < 0.44 : Math.max(Math.abs(nx0), Math.abs(ny0)) < 0.36;
            if (inCore && hash2(x * 3 + 7, y * 5 + 11, lSeed * 19 + 3) < density) {
              setSym(x, y, 1);
            }
          }
        }
        for (let i = 0; i < totalCells; i++) {
          if (cur[i]) {
            lifeHeatGrid[i] = 0.4;
            age[i] = 1;
          }
        }

        const bornMask = ruleType === "highlife" ? (1 << 3) | (1 << 6) : ruleType === "day-night" ? (1 << 3) | (1 << 6) | (1 << 7) | (1 << 8) : 1 << 3;
        const survMask = ruleType === "day-night" ? (1 << 3) | (1 << 4) | (1 << 6) | (1 << 7) | (1 << 8) : (1 << 2) | (1 << 3);

        for (let g = 0; g < genSteps; g++) {
          for (let y = 0; y < lifeH; y++) {
            const yUp = ((y - 1 + lifeH) % lifeH) * lifeW;
            const yMid = y * lifeW;
            const yDn = ((y + 1) % lifeH) * lifeW;
            for (let x = 0; x < lifeW; x++) {
              const xL = (x - 1 + lifeW) % lifeW;
              const xR = (x + 1) % lifeW;
              const nb =
                cur[yUp + xL] + cur[yUp + x] + cur[yUp + xR] +
                cur[yMid + xL] + cur[yMid + xR] +
                cur[yDn + xL] + cur[yDn + x] + cur[yDn + xR];
              const idx = yMid + x;
              const alive = cur[idx] ? ((survMask >> nb) & 1) : ((bornMask >> nb) & 1);
              next[idx] = alive;
              if (alive) {
                age[idx] = Math.min(255, age[idx] + 1);
                lifeHeatGrid[idx] = Math.min(1.0, lifeHeatGrid[idx] * 0.85 + 0.34);
              } else {
                age[idx] = 0;
                lifeHeatGrid[idx] *= 0.91;
              }
            }
          }
          const tmp = cur;
          cur = next;
          next = tmp;
        }
        for (let i = 0; i < totalCells; i++) {
          if (cur[i]) {
            lifeHeatGrid[i] = Math.max(lifeHeatGrid[i], 0.72 + Math.min(0.28, age[i] * 0.04));
          }
        }
      }
    }

    // Precompute Soundwave / Voice Quilt 64-bin amplitude envelope
    let soundwaveEnv = null;
    if (patternId === "soundwave") {
      const clipVal = String(getMathParam(patternId, "clip") || "voice");
      const smoothPasses = Math.max(0, Math.min(4, Math.round(Number(getMathParam(patternId, "smooth")) || 0)));
      soundwaveEnv = parseSoundwaveEnvelope(clipVal, smoothPasses);
    }

    // Precompute Turing Reaction-Diffusion grid if needed
    let turingData = null;
    let turingW = 0;
    let turingH = 0;
    if (patternId === "turing") {
      turingW = Math.max(20, Math.min(52, cols));
      turingH = Math.max(20, Math.min(52, rows));
      const preset = String(getMathParam(patternId, "preset") || "coral");
      const steps = Math.round(Number(getMathParam(patternId, "steps")) || 220);
      const seed = Math.round(Number(getMathParam(patternId, "seed")) || 3);
      turingData = computeTuringGrid(turingW, turingH, preset, steps, seed);
    }

    // Precompute Cellular Buoyancy + Heat-Diffusion Fire Simulation on a 2x overscanned buffer
    // covering nx, ny in [-0.5 .. 1.5] so Hand repositioning has generous spare room around all edges!
    let fireData = null;
    let fireW = 0;
    let fireH = 0;
    if (patternId === "fire") {
      fireW = Math.max(48, Math.min(96, cols * 2));
      fireH = Math.max(48, Math.min(96, rows * 2));
      const fireStyle = String(getMathParam(patternId, "style") || "campfire");
      const intensity = clampNumber(Number(getMathParam(patternId, "intensity")), 0.35, 1.0, 0.78);
      const turbulence = clampNumber(Number(getMathParam(patternId, "turbulence")), 0.2, 1.5, 0.85);
      const wind = clampNumber(Number(getMathParam(patternId, "wind")), -1.0, 1.0, 0.0);
      const fireSeed = Math.round(Number(getMathParam(patternId, "seed")) || 7);

      let rng = (fireSeed * 1664525 + 1013904223) >>> 0;
      const nextRand = () => {
        rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
        return rng / 4294967296;
      };

      let grid = new Float32Array(fireW * fireH);
      let next = new Float32Array(fireW * fireH);
      const simSteps = Math.max(56, Math.round(fireH * 1.4));
      const baseCool = (1.16 - intensity) * 0.072;
      const hearthRow = Math.round(fireH * 0.76); // Aligns bottom of quilt (ny=1.0) with the glowing hearth

      for (let step = 0; step < simSteps; step++) {
        // 1. Energize hearth fuel bed + deep glowing coal bed below for downward panning
        for (let x = 0; x < fireW; x++) {
          const u = ((x + 0.5) / fireW) * 2 - 0.5; // -0.5..1.5 (visible quilt is 0..1)
          const dxCenter = (u - 0.5) * 2;
          let fuel = 0;
          if (fireStyle === "wildfire") {
            fuel = 0.8 + nextRand() * 0.22;
          } else if (fireStyle === "phoenix") {
            const core = Math.exp(-dxCenter * dxCenter * 3.8);
            fuel = core * (0.85 + nextRand() * 0.24) + (nextRand() < 0.08 ? 0.42 : 0);
          } else {
            const dome = Math.max(0, 1 - dxCenter * dxCenter * 0.85);
            fuel = Math.pow(dome, 0.65) * (0.82 + nextRand() * 0.24);
          }
          for (let r = hearthRow; r < fireH; r++) {
            const depthFade = 1 - ((r - hearthRow) / Math.max(1, fireH - hearthRow)) * 0.35;
            grid[r * fireW + x] = Math.min(1, fuel * depthFade);
          }
        }

        // 2. Buoyancy advection + turbulent flicker + radiative cooling upward from hearthRow
        for (let y = 0; y < hearthRow; y++) {
          const yNorm = 1 - y / Math.max(1, hearthRow);
          const rowBelow = Math.min(fireH - 1, y + 1);
          const rowBelow2 = Math.min(fireH - 1, y + 2);
          for (let x = 0; x < fireW; x++) {
            const swirl =
              Math.sin((y * 0.28 + step * 0.25 + fireSeed) * 1.12) *
              Math.cos((x * 0.24 - step * 0.17) * 1.05);
            const drift = wind * 0.9 + swirl * turbulence * 0.85 + (nextRand() - 0.5) * turbulence * 0.7;
            const sx = Math.max(0, Math.min(fireW - 1, Math.round(x - drift)));
            const sxL = Math.max(0, sx - 1);
            const sxR = Math.min(fireW - 1, sx + 1);

            const avgHeat =
              grid[rowBelow * fireW + sx] * 0.42 +
              grid[rowBelow * fireW + sxL] * 0.19 +
              grid[rowBelow * fireW + sxR] * 0.19 +
              grid[rowBelow2 * fireW + sx] * 0.2;

            const u = ((x + 0.5) / fireW) * 2 - 0.5;
            const edgeCool =
              fireStyle === "wildfire"
                ? 0
                : Math.pow(Math.abs((u - 0.5) * 2), 2) * (fireStyle === "phoenix" ? 0.055 : 0.03);
            const flickerCool = baseCool * (0.45 + nextRand() * 1.15) * (0.68 + yNorm * 0.6) + edgeCool;
            let val = Math.max(0, avgHeat - flickerCool);
            if (val > 0.05 && val < 0.35 && nextRand() < 0.015 * turbulence) {
              val = Math.min(1, val + 0.28);
            }
            next[y * fireW + x] = val;
          }
        }
        for (let r = hearthRow; r < fireH; r++) {
          for (let x = 0; x < fireW; x++) {
            next[r * fireW + x] = grid[r * fireW + x];
          }
        }
        const tmp = grid;
        grid = next;
        next = tmp;
      }
      fireData = grid;
    }

    // Precompute Golden-Ratio Voronoi seeds if needed
    let voronoiSeeds = null;
    if (patternId === "voronoi") {
      const seedCount = Math.max(6, Math.min(48, Math.round(Number(getMathParam(patternId, "sites")) || 20)));
      const seedShift = (Number(getMathParam(patternId, "seed")) || 1) * 0.137;
      const phi = 0.61803398875;
      voronoiSeeds = [];
      for (let i = 0; i < seedCount; i++) {
        const sx = ((i * phi + seedShift) % 1 + 1) % 1;
        const sy = ((i + 0.5) / seedCount + seedShift * 0.37) % 1;
        voronoiSeeds.push({ x: sx, y: sy, pal: lumOrder[i % K] });
      }
    }

    let hilbertN = 1;
    while (hilbertN < Math.max(cols, rows)) hilbertN <<= 1;

    // Smooth 2D value-noise helper for Topographic Contour Map
    const smoothNoise2D = (px, py, seedVal) => {
      const ix = Math.floor(px);
      const iy = Math.floor(py);
      const fx = px - ix;
      const fy = py - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy, seedVal);
      const b = hash2(ix + 1, iy, seedVal);
      const c = hash2(ix, iy + 1, seedVal);
      const d = hash2(ix + 1, iy + 1, seedVal);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };

    // Hand-crafted low-res quilt-block pixel fonts (5x7 Quilt Block & 3x5 Cross-Stitch Sampler)
    const PIXEL_FONT_5X7 = {
      A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
      B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
      C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
      D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
      E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
      F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
      G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
      H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
      I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
      J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
      K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
      L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
      M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
      N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
      O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
      P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
      Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
      R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
      S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
      T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
      U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
      V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
      W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
      X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
      Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
      Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
      0: ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
      1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
      2: ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
      3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
      4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
      5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
      6: ["01110", "10000", "11110", "10001", "10001", "10001", "01110"],
      7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
      8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
      9: ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
      "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
      "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
      "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
      "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
      ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
      "♥": ["01010", "11111", "11111", "11111", "01110", "00100", "00000"],
      " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
    };

    const PIXEL_FONT_3X5 = {
      A: ["010", "101", "111", "101", "101"],
      B: ["110", "101", "110", "101", "110"],
      C: ["011", "100", "100", "100", "011"],
      D: ["110", "101", "101", "101", "110"],
      E: ["111", "100", "110", "100", "111"],
      F: ["111", "100", "110", "100", "100"],
      G: ["011", "100", "101", "101", "011"],
      H: ["101", "101", "111", "101", "101"],
      I: ["111", "010", "010", "010", "111"],
      J: ["001", "001", "001", "101", "010"],
      K: ["101", "101", "110", "101", "101"],
      L: ["100", "100", "100", "100", "111"],
      M: ["101", "111", "111", "101", "101"],
      N: ["111", "101", "101", "101", "101"],
      O: ["010", "101", "101", "101", "010"],
      P: ["110", "101", "110", "100", "100"],
      Q: ["010", "101", "101", "111", "011"],
      R: ["110", "101", "110", "101", "101"],
      S: ["011", "100", "010", "001", "110"],
      T: ["111", "010", "010", "010", "010"],
      U: ["101", "101", "101", "101", "111"],
      V: ["101", "101", "101", "101", "010"],
      W: ["101", "101", "111", "111", "101"],
      X: ["101", "101", "010", "101", "101"],
      Y: ["101", "101", "010", "010", "010"],
      Z: ["111", "001", "010", "100", "111"],
      0: ["111", "101", "101", "101", "111"],
      1: ["010", "110", "010", "010", "111"],
      2: ["110", "001", "010", "100", "111"],
      3: ["110", "001", "010", "001", "110"],
      4: ["101", "101", "111", "001", "001"],
      5: ["111", "100", "110", "001", "110"],
      6: ["011", "100", "111", "101", "111"],
      7: ["111", "001", "010", "010", "010"],
      8: ["111", "101", "111", "101", "111"],
      9: ["111", "101", "111", "001", "110"],
      "&": ["010", "101", "010", "101", "011"],
      "!": ["010", "010", "010", "000", "010"],
      "-": ["000", "000", "111", "000", "000"],
      ".": ["000", "000", "000", "000", "010"],
      " ": ["000", "000", "000", "000", "000"],
    };

    // 7x7 8-Bit Arcade Heavy (Press Start 2P / retro coin-op double-thick stems)
    const PIXEL_FONT_ARCADE_7X7 = {
      A: ["0011100", "0110110", "1100011", "1111111", "1100011", "1100011", "1100011"],
      B: ["1111110", "1100011", "1100011", "1111110", "1100011", "1100011", "1111110"],
      C: ["0111110", "1100011", "1100000", "1100000", "1100000", "1100011", "0111110"],
      D: ["1111100", "1100110", "1100011", "1100011", "1100011", "1100110", "1111100"],
      E: ["1111111", "1100000", "1100000", "1111110", "1100000", "1100000", "1111111"],
      F: ["1111111", "1100000", "1100000", "1111110", "1100000", "1100000", "1100000"],
      G: ["0111110", "1100011", "1100000", "1101111", "1100011", "1100011", "0111110"],
      H: ["1100011", "1100011", "1100011", "1111111", "1100011", "1100011", "1100011"],
      I: ["0111110", "0011100", "0011100", "0011100", "0011100", "0011100", "0111110"],
      J: ["0011111", "0000110", "0000110", "0000110", "1100110", "1100110", "0111100"],
      K: ["1100011", "1100110", "1101100", "1111000", "1101100", "1100110", "1100011"],
      L: ["1100000", "1100000", "1100000", "1100000", "1100000", "1100000", "1111111"],
      M: ["1100011", "1110111", "1111111", "1101011", "1100011", "1100011", "1100011"],
      N: ["1100011", "1110011", "1111011", "1101111", "1100111", "1100011", "1100011"],
      O: ["0111110", "1100011", "1100011", "1100011", "1100011", "1100011", "0111110"],
      P: ["1111110", "1100011", "1100011", "1111110", "1100000", "1100000", "1100000"],
      Q: ["0111110", "1100011", "1100011", "1100011", "1101011", "1100110", "0111101"],
      R: ["1111110", "1100011", "1100011", "1111110", "1101100", "1100110", "1100011"],
      S: ["0111110", "1100011", "1100000", "0111110", "0000011", "1100011", "0111110"],
      T: ["1111111", "0011100", "0011100", "0011100", "0011100", "0011100", "0011100"],
      U: ["1100011", "1100011", "1100011", "1100011", "1100011", "1100011", "0111110"],
      V: ["1100011", "1100011", "1100011", "1100011", "0110110", "0011100", "0001000"],
      W: ["1100011", "1100011", "1100011", "1101011", "1111111", "1110111", "1100011"],
      X: ["1100011", "0110110", "0011100", "0011100", "0110110", "1100011", "1100011"],
      Y: ["1100011", "0110110", "0011100", "0011100", "0011100", "0011100", "0011100"],
      Z: ["1111111", "0000110", "0001100", "0011000", "0110000", "1100000", "1111111"],
      0: ["0111110", "1100111", "1101011", "1110011", "1100011", "1100011", "0111110"],
      1: ["0011100", "0111100", "0011100", "0011100", "0011100", "0011100", "0111110"],
      2: ["0111110", "1100011", "0000110", "0011100", "0110000", "1100000", "1111111"],
      3: ["0111110", "1100011", "0000011", "0011110", "0000011", "1100011", "0111110"],
      4: ["0001110", "0011110", "0110110", "1100110", "1111111", "0000110", "0000110"],
      5: ["1111111", "1100000", "1111110", "0000011", "0000011", "1100011", "0111110"],
      6: ["0111110", "1100000", "1111110", "1100011", "1100011", "1100011", "0111110"],
      7: ["1111111", "0000011", "0000110", "0001100", "0011000", "0011000", "0011000"],
      8: ["0111110", "1100011", "1100011", "0111110", "1100011", "1100011", "0111110"],
      9: ["0111110", "1100011", "1100011", "0111111", "0000011", "0000110", "0111100"],
      "&": ["0111000", "1101100", "0111000", "1110110", "1100110", "1101100", "0111011"],
      "!": ["0011100", "0011100", "0011100", "0011100", "0000000", "0011100", "0011100"],
      "-": ["0000000", "0000000", "0000000", "1111111", "0000000", "0000000", "0000000"],
      ".": ["0000000", "0000000", "0000000", "0000000", "0000000", "0011000", "0011000"],
      "♥": ["0110110", "1111111", "1111111", "1111111", "0111110", "0011100", "0001000"],
      " ": ["0000000", "0000000", "0000000", "0000000", "0000000", "0000000", "0000000"],
    };

    // 6x7 Heirloom Pixel Serif (needlepoint slab feet & refined terminals)
    const PIXEL_FONT_SERIF_6X7 = {
      A: ["001100", "010010", "010010", "011110", "010010", "010010", "111011"],
      B: ["111110", "010001", "010001", "011110", "010001", "010001", "111110"],
      C: ["011111", "100001", "100000", "100000", "100000", "100001", "011110"],
      D: ["111100", "010010", "010001", "010001", "010001", "010010", "111100"],
      E: ["111111", "010001", "010000", "011110", "010000", "010001", "111111"],
      F: ["111111", "010001", "010000", "011110", "010000", "010000", "111000"],
      G: ["011111", "100001", "100000", "100111", "100010", "100010", "011110"],
      H: ["111011", "010010", "010010", "011110", "010010", "010010", "111011"],
      I: ["011110", "001100", "001100", "001100", "001100", "001100", "011110"],
      J: ["001111", "000100", "000100", "000100", "100100", "100100", "011000"],
      K: ["111011", "010010", "010100", "011000", "010100", "010010", "111011"],
      L: ["111000", "010000", "010000", "010000", "010000", "010001", "111111"],
      M: ["110011", "011110", "010110", "010010", "010010", "010010", "111011"],
      N: ["110011", "011010", "010110", "010010", "010010", "010010", "111010"],
      O: ["011110", "100001", "100001", "100001", "100001", "100001", "011110"],
      P: ["111110", "010001", "010001", "011110", "010000", "010000", "111000"],
      Q: ["011110", "100001", "100001", "100001", "100101", "100010", "011101"],
      R: ["111110", "010001", "010001", "011110", "010100", "010010", "111011"],
      S: ["011111", "100001", "100000", "011110", "000001", "100001", "111110"],
      T: ["111111", "101101", "001100", "001100", "001100", "001100", "011110"],
      U: ["111011", "010010", "010010", "010010", "010010", "010010", "001100"],
      V: ["111011", "010010", "010010", "010010", "010010", "001100", "001100"],
      W: ["111011", "010010", "010010", "010110", "010110", "011110", "010010"],
      X: ["111011", "010010", "001100", "001100", "001100", "010010", "111011"],
      Y: ["111011", "010010", "010010", "001100", "001100", "001100", "011110"],
      Z: ["111111", "100010", "000100", "001000", "010000", "100001", "111111"],
      0: ["011110", "100011", "100101", "101001", "110001", "100001", "011110"],
      1: ["001100", "011100", "001100", "001100", "001100", "001100", "011110"],
      2: ["011110", "100001", "000010", "001100", "010000", "100001", "111111"],
      3: ["011110", "100001", "000001", "001110", "000001", "100001", "011110"],
      4: ["000110", "001010", "010010", "100010", "111111", "000010", "000111"],
      5: ["111111", "100000", "111110", "000001", "000001", "100001", "011110"],
      6: ["011110", "100000", "111110", "100001", "100001", "100001", "011110"],
      7: ["111111", "100001", "000010", "000100", "001000", "001000", "011100"],
      8: ["011110", "100001", "100001", "011110", "100001", "100001", "011110"],
      9: ["011110", "100001", "100001", "011111", "000001", "000010", "011100"],
      "&": ["011100", "100100", "011000", "101010", "100100", "100110", "011001"],
      "!": ["001100", "001100", "001100", "001100", "000000", "001100", "001100"],
      "-": ["000000", "000000", "000000", "111111", "000000", "000000", "000000"],
      ".": ["000000", "000000", "000000", "000000", "000000", "001100", "001100"],
      " ": ["000000", "000000", "000000", "000000", "000000", "000000", "000000"],
    };

    // 6x7 Quilt Stencil (crisp 1-square negative-space stencil bridges!)
    const PIXEL_FONT_STENCIL_6X7 = {
      A: ["011010", "110011", "110011", "110111", "110011", "110011", "110011"],
      B: ["110110", "110011", "110011", "110110", "110011", "110011", "110110"],
      C: ["011111", "110000", "110000", "000000", "110000", "110000", "011111"],
      D: ["110110", "110011", "110011", "110011", "110011", "110011", "110110"],
      E: ["110111", "110000", "110000", "110110", "110000", "110000", "110111"],
      F: ["110111", "110000", "110000", "110110", "110000", "110000", "110000"],
      G: ["011111", "110000", "110000", "110011", "110011", "110011", "011111"],
      H: ["110011", "110011", "110011", "001100", "110011", "110011", "110011"],
      I: ["110011", "001100", "001100", "001100", "001100", "001100", "110011"],
      J: ["000111", "000011", "000011", "000011", "110011", "110011", "011110"],
      K: ["110011", "110110", "110100", "110100", "110110", "110011", "110011"],
      L: ["110000", "110000", "110000", "110000", "110000", "110000", "110111"],
      M: ["110011", "110011", "111111", "110011", "110011", "110011", "110011"],
      N: ["110011", "111011", "111011", "110111", "110111", "110011", "110011"],
      O: ["011010", "110011", "110011", "110011", "110011", "110011", "011010"],
      P: ["110110", "110011", "110011", "110110", "110000", "110000", "110000"],
      Q: ["011010", "110011", "110011", "110011", "110111", "110011", "011001"],
      R: ["110110", "110011", "110011", "110110", "110110", "110011", "110011"],
      S: ["011111", "110000", "110000", "011010", "000011", "000011", "111110"],
      T: ["110011", "001100", "001100", "001100", "001100", "001100", "001100"],
      U: ["110011", "110011", "110011", "110011", "110011", "110011", "011010"],
      V: ["110011", "110011", "110011", "110011", "011010", "001100", "001100"],
      W: ["110011", "110011", "110011", "110011", "111111", "110011", "110011"],
      X: ["110011", "110011", "011010", "001100", "011010", "110011", "110011"],
      Y: ["110011", "110011", "011010", "001100", "001100", "001100", "001100"],
      Z: ["111111", "000011", "000110", "001100", "011000", "110000", "111111"],
      0: ["011010", "110011", "110011", "110011", "110011", "110011", "011010"],
      1: ["001100", "011100", "001100", "001100", "001100", "001100", "110011"],
      2: ["111110", "000011", "000011", "011110", "110000", "110000", "110111"],
      3: ["111110", "000011", "000011", "011110", "000011", "000011", "111110"],
      4: ["110011", "110011", "110011", "110111", "000011", "000011", "000011"],
      5: ["110111", "110000", "110000", "110110", "000011", "000011", "111110"],
      6: ["011111", "110000", "110000", "110110", "110011", "110011", "011010"],
      7: ["110111", "000011", "000011", "000110", "001100", "001100", "001100"],
      8: ["011010", "110011", "110011", "011010", "110011", "110011", "011010"],
      9: ["011010", "110011", "110011", "011111", "000011", "000011", "111110"],
      "&": ["011000", "110110", "011000", "110011", "110011", "110110", "011011"],
      "!": ["001100", "001100", "001100", "001100", "000000", "001100", "001100"],
      "-": ["000000", "000000", "000000", "110111", "000000", "000000", "000000"],
      ".": ["000000", "000000", "000000", "000000", "000000", "001100", "001100"],
      " ": ["000000", "000000", "000000", "000000", "000000", "000000", "000000"],
    };

    // 4x7 Tall Narrow Poster (VCR OSD / condensed barn-quilt poster lettering)
    const PIXEL_FONT_TALL_4X7 = {
      A: ["0110", "1001", "1001", "1111", "1001", "1001", "1001"],
      B: ["1110", "1001", "1001", "1110", "1001", "1001", "1110"],
      C: ["0111", "1000", "1000", "1000", "1000", "1000", "0111"],
      D: ["1110", "1001", "1001", "1001", "1001", "1001", "1110"],
      E: ["1111", "1000", "1000", "1110", "1000", "1000", "1111"],
      F: ["1111", "1000", "1000", "1110", "1000", "1000", "1000"],
      G: ["0111", "1000", "1000", "1011", "1001", "1001", "0111"],
      H: ["1001", "1001", "1001", "1111", "1001", "1001", "1001"],
      I: ["1110", "0100", "0100", "0100", "0100", "0100", "1110"],
      J: ["0011", "0001", "0001", "0001", "1001", "1001", "0110"],
      K: ["1001", "1001", "1010", "1100", "1010", "1001", "1001"],
      L: ["1000", "1000", "1000", "1000", "1000", "1000", "1111"],
      M: ["1001", "1111", "1111", "1001", "1001", "1001", "1001"],
      N: ["1001", "1101", "1101", "1011", "1011", "1001", "1001"],
      O: ["0110", "1001", "1001", "1001", "1001", "1001", "0110"],
      P: ["1110", "1001", "1001", "1110", "1000", "1000", "1000"],
      Q: ["0110", "1001", "1001", "1001", "1011", "1001", "0111"],
      R: ["1110", "1001", "1001", "1110", "1010", "1001", "1001"],
      S: ["0111", "1000", "1000", "0110", "0001", "0001", "1110"],
      T: ["1111", "0110", "0110", "0110", "0110", "0110", "0110"],
      U: ["1001", "1001", "1001", "1001", "1001", "1001", "0110"],
      V: ["1001", "1001", "1001", "1001", "1001", "0110", "0110"],
      W: ["1001", "1001", "1001", "1001", "1111", "1111", "1001"],
      X: ["1001", "1001", "0110", "0110", "0110", "1001", "1001"],
      Y: ["1001", "1001", "1001", "0110", "0110", "0110", "0110"],
      Z: ["1111", "0001", "0010", "0100", "1000", "1000", "1111"],
      0: ["0110", "1001", "1011", "1011", "1101", "1001", "0110"],
      1: ["0100", "1100", "0100", "0100", "0100", "0100", "1110"],
      2: ["1110", "0001", "0001", "0110", "1000", "1000", "1111"],
      3: ["1110", "0001", "0001", "0110", "0001", "0001", "1110"],
      4: ["1001", "1001", "1001", "1111", "0001", "0001", "0001"],
      5: ["1111", "1000", "1000", "1110", "0001", "0001", "1110"],
      6: ["0111", "1000", "1000", "1110", "1001", "1001", "0110"],
      7: ["1111", "0001", "0001", "0010", "0100", "0100", "0100"],
      8: ["0110", "1001", "1001", "0110", "1001", "1001", "0110"],
      9: ["0110", "1001", "1001", "0111", "0001", "0001", "1110"],
      "&": ["0110", "1001", "0110", "1010", "1001", "1010", "0101"],
      "!": ["0100", "0100", "0100", "0100", "0100", "0000", "0100"],
      "-": ["0000", "0000", "0000", "1111", "0000", "0000", "0000"],
      ".": ["0000", "0000", "0000", "0000", "0000", "0100", "0100"],
      " ": ["0000", "0000", "0000", "0000", "0000", "0000", "0000"],
    };

    const BITMAP_FONT_CATALOG = {
      "quilt-pixel": { glyphs: PIXEL_FONT_5X7, w: 5, h: 7 },
      sampler: { glyphs: PIXEL_FONT_3X5, w: 3, h: 5 },
      "arcade-8": { glyphs: PIXEL_FONT_ARCADE_7X7, w: 7, h: 7 },
      "pixel-serif": { glyphs: PIXEL_FONT_SERIF_6X7, w: 6, h: 7 },
      "stencil-pixel": { glyphs: PIXEL_FONT_STENCIL_6X7, w: 6, h: 7 },
      "tall-poster": { glyphs: PIXEL_FONT_TALL_4X7, w: 4, h: 7 },
    };

    // Precompute 2x overscanned offscreen Text & Initials Monogram mask (covering nx, ny in [-0.5 .. 1.5])
    let monogramPixels = null;
    const monogramSize = 512;
    if (patternId === "monogram") {
      const rawText = String(getMathParam(patternId, "text") ?? "M").trim() || "M";
      const fontStyle = String(getMathParam(patternId, "font") || "quilt-pixel");
      const sizeScale = clampNumber(Number(getMathParam(patternId, "size")), 0.4, 1.4, 0.92);
      const outlineMult = clampNumber(Number(getMathParam(patternId, "outline")), 0, 3, 1.0);

      const mc = document.createElement("canvas");
      mc.width = monogramSize;
      mc.height = monogramSize;
      const mctx = mc.getContext("2d", { willReadFrequently: true });
      mctx.clearRect(0, 0, monogramSize, monogramSize);

      const lines = rawText.split("/").map((s) => s.trim()).filter(Boolean);
      const safeLines = lines.length > 0 ? lines.slice(0, 2) : ["M"];

      const bitmapSpec = BITMAP_FONT_CATALOG[fontStyle];
      if (bitmapSpec) {
        // Crisp hand-crafted pixel/quilt-block rendering — razor-sharp even on chunky low-res grids!
        const glyphSet = bitmapSpec.glyphs;
        const gW = bitmapSpec.w;
        const gH = bitmapSpec.h;
        const charGap = 1;
        const lineGapUnits = 2;
        const upperLines = safeLines.map((ln) => ln.toUpperCase());
        const maxChars = Math.max(1, ...upperLines.map((ln) => ln.length));
        const totalUnitsW = maxChars * gW + Math.max(0, maxChars - 1) * charGap;
        const totalUnitsH = upperLines.length * gH + Math.max(0, upperLines.length - 1) * lineGapUnits;

        const targetSpan = 216 * sizeScale;
        const unitPx = Math.min(targetSpan / totalUnitsW, targetSpan / totalUnitsH);
        const totalPxH = totalUnitsH * unitPx;
        const topY = monogramSize * 0.5 - totalPxH * 0.5;
        const padPx = outlineMult > 0 ? Math.max(2, unitPx * 0.65 * outlineMult) : 0;

        const drawGlyphBlocks = (fillColor, expand) => {
          mctx.fillStyle = fillColor;
          upperLines.forEach((ln, li) => {
            const lineUnitsW = ln.length * gW + Math.max(0, ln.length - 1) * charGap;
            const startX = monogramSize * 0.5 - (lineUnitsW * unitPx) * 0.5;
            const y0 = topY + li * (gH + lineGapUnits) * unitPx;
            for (let ci = 0; ci < ln.length; ci++) {
              const ch = ln[ci];
              const glyph = glyphSet[ch] || glyphSet[" "];
              const gx0 = startX + ci * (gW + charGap) * unitPx;
              for (let r = 0; r < gH; r++) {
                const rowStr = glyph[r];
                for (let c = 0; c < gW; c++) {
                  if (rowStr[c] === "1") {
                    mctx.fillRect(
                      gx0 + c * unitPx - expand,
                      y0 + r * unitPx - expand,
                      unitPx + expand * 2,
                      unitPx + expand * 2
                    );
                  }
                }
              }
            }
          });
        };

        if (padPx > 0) drawGlyphBlocks("rgb(255, 0, 0)", padPx);
        drawGlyphBlocks("rgb(0, 255, 0)", 0.5);
      } else {
        const fontMap = {
          varsity: '900 {px}px "Arial Black", Impact, "Plus Jakarta Sans", sans-serif',
          sans: '800 {px}px "Plus Jakarta Sans", -apple-system, sans-serif',
          serif: '400 {px}px "DM Serif Display", Georgia, serif',
          script: 'italic 400 {px}px "DM Serif Display", Georgia, serif',
        };
        const fontTpl = fontMap[fontStyle] || fontMap.varsity;
        const boxSpan = 216 * sizeScale;
        let fontPx = Math.round((safeLines.length > 1 ? 104 : 186) * sizeScale);
        mctx.font = fontTpl.replace("{px}", String(fontPx));
        let maxW = 1;
        safeLines.forEach((ln) => {
          maxW = Math.max(maxW, mctx.measureText(ln).width);
        });
        if (maxW > boxSpan) {
          fontPx = Math.max(24, Math.floor(fontPx * (boxSpan / maxW)));
          mctx.font = fontTpl.replace("{px}", String(fontPx));
        }
        mctx.textAlign = "center";
        mctx.textBaseline = "middle";
        const lineGap = fontPx * 1.04;
        const startY = monogramSize * 0.5 - ((safeLines.length - 1) * lineGap) * 0.5;

        // Red channel = outer halo/outline, Green channel = crisp filled letter body
        if (outlineMult > 0) {
          mctx.lineJoin = "round";
          mctx.lineCap = "round";
          mctx.strokeStyle = "rgb(255, 0, 0)";
          mctx.lineWidth = Math.max(8, fontPx * (fontStyle === "varsity" ? 0.18 : 0.14) * outlineMult);
          safeLines.forEach((ln, idx) => mctx.strokeText(ln, monogramSize * 0.5, startY + idx * lineGap));
        }
        mctx.fillStyle = "rgb(0, 255, 0)";
        safeLines.forEach((ln, idx) => mctx.fillText(ln, monogramSize * 0.5, startY + idx * lineGap));
        if (fontStyle === "varsity") {
          // Slight bold thickening so varsity stems stay crisp on low-res grids
          mctx.strokeStyle = "rgb(0, 255, 0)";
          mctx.lineWidth = Math.max(3, fontPx * 0.045);
          safeLines.forEach((ln, idx) => mctx.strokeText(ln, monogramSize * 0.5, startY + idx * lineGap));
        }
      }
      monogramPixels = mctx.getImageData(0, 0, monogramSize, monogramSize).data;
    }

    // Precompute 2x overscanned Mondrian / De Stijl recursive binary space partition (BSP) grid
    let mondrianGrid = null;
    let mondW = 0;
    let mondH = 0;
    if (patternId === "mondrian") {
      mondW = Math.max(24, cols * 2);
      mondH = Math.max(24, rows * 2);
      mondrianGrid = new Int16Array(mondW * mondH);
      const mStyle = String(getMathParam(patternId, "style") || "classic");
      const maxDepth = Math.max(2, Math.min(6, Math.round(Number(getMathParam(patternId, "depth")) || 4)));
      const rawSash = Math.max(0, Math.min(2, Math.round(Number(getMathParam(patternId, "sash")) ?? 1)));
      const sashW = mStyle === "colorblock" ? 0 : rawSash;
      const colDensity = clampNumber(Number(getMathParam(patternId, "density")), 0.2, 0.9, 0.5);
      const mSeed = Math.round(Number(getMathParam(patternId, "seed")) || 5);

      const groundIdx = lumOrder[K - 1];
      const darkSashIdx = lumOrder[0];
      const boogieSashIdx = K >= 3 ? lumOrder[Math.min(K - 2, Math.max(1, Math.floor(K * 0.68)))] : lumOrder[0];
      const accentPool = K >= 3 ? lumOrder.slice(1, K - 1) : [lumOrder[0]];

      let leafCounter = 0;
      const splitRect = (x0, y0, x1, y1, depthLeft, nodeId) => {
        const w = x1 - x0;
        const h = y1 - y0;
        const minSpan = Math.max(4, sashW + 3);
        const canSplitX = w >= minSpan * 2;
        const canSplitY = h >= minSpan * 2;

        if (depthLeft <= 0 || (!canSplitX && !canSplitY)) {
          const rFill = hash2(nodeId, mSeed, 311);
          const rColor = hash2(nodeId + 47, mSeed, 733);
          const myLeaf = leafCounter++;
          let fillIdx = groundIdx;
          if (mStyle === "colorblock") {
            fillIdx = lumOrder[(myLeaf + Math.floor(rColor * K)) % K];
          } else if (rFill < colDensity || myLeaf % 4 === 1) {
            fillIdx = accentPool[(myLeaf + Math.floor(rColor * accentPool.length)) % accentPool.length];
          }
          for (let yy = y0; yy < y1; yy++) {
            for (let xx = x0; xx < x1; xx++) {
              mondrianGrid[yy * mondW + xx] = fillIdx;
            }
          }
          return;
        }

        let splitVert = canSplitX && (!canSplitY || w / Math.max(1, h) > 1.28 || (h / Math.max(1, w) <= 1.28 && hash2(nodeId, depthLeft, mSeed) < 0.5));
        const frac = 0.3 + hash2(nodeId + 19, depthLeft + 7, mSeed + 101) * 0.4; // Asymmetric 30%..70% De Stijl ratio

        if (splitVert) {
          const sx = Math.max(x0 + minSpan, Math.min(x1 - minSpan, Math.round(x0 + w * frac)));
          splitRect(x0, y0, sx, y1, depthLeft - 1, nodeId * 2 + 1);
          splitRect(Math.min(x1, sx + sashW), y0, x1, y1, depthLeft - 1, nodeId * 2 + 2);
          for (let yy = y0; yy < y1; yy++) {
            for (let sw = 0; sw < sashW && sx + sw < x1; sw++) {
              if (mStyle === "boogie") {
                const stud = hash2(sx + sw, Math.floor(yy / 2), mSeed + 59) < 0.28;
                mondrianGrid[yy * mondW + (sx + sw)] = stud
                  ? accentPool[(yy + sx) % accentPool.length]
                  : boogieSashIdx;
              } else {
                mondrianGrid[yy * mondW + (sx + sw)] = darkSashIdx;
              }
            }
          }
        } else {
          const sy = Math.max(y0 + minSpan, Math.min(y1 - minSpan, Math.round(y0 + h * frac)));
          splitRect(x0, y0, x1, sy, depthLeft - 1, nodeId * 2 + 1);
          splitRect(x0, Math.min(y1, sy + sashW), x1, y1, depthLeft - 1, nodeId * 2 + 2);
          for (let xx = x0; xx < x1; xx++) {
            for (let sw = 0; sw < sashW && sy + sw < y1; sw++) {
              if (mStyle === "boogie") {
                const stud = hash2(Math.floor(xx / 2), sy + sw, mSeed + 83) < 0.28;
                mondrianGrid[(sy + sw) * mondW + xx] = stud
                  ? accentPool[(xx + sy) % accentPool.length]
                  : boogieSashIdx;
              } else {
                mondrianGrid[(sy + sw) * mondW + xx] = darkSashIdx;
              }
            }
          }
        }
      };

      // Subdivide both the visible central viewport [cols*0.5 .. cols*1.5] and full 2x overscan cleanly
      splitRect(0, 0, mondW, mondH, maxDepth + 1, 1);
    }

    let placedNativeHsts = false;

    const tOffX = Number(state.mathTransform?.offsetX) || 0;
    const tOffY = Number(state.mathTransform?.offsetY) || 0;
    const tScale = Math.max(0.25, Number(state.mathTransform?.scale) || 1.0);
    const tRotRad = ((Number(state.mathTransform?.rotate) || 0) * Math.PI) / 180;
    const cosR = Math.cos(-tRotRad);
    const sinR = Math.sin(-tRotRad);

    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const cx = (cell.x0 + cell.x1) * 0.5;
      const cy = (cell.y0 + cell.y1) * 0.5;
      const rawNx = cx / Math.max(1, cols);
      const rawNy = cy / Math.max(1, rows);
      // Apply universal pan, scale & rotation around quilt center
      const dtx = (rawNx - 0.5 - tOffX) / tScale;
      const dty = (rawNy - 0.5 - tOffY) / tScale;
      const nx = 0.5 + dtx * cosR - dty * sinR;
      const ny = 0.5 + dtx * sinR + dty * cosR;
      const key = `${cell.c},${cell.r}`;

      if (patternId === "gradient") {
        // Quilt Color-Wash & Ombré Gradient (Linear, Radial, Diamond, Conic, Mirrored)
        // with Bayer 4x4 checkerboard color-wash, organic scatter, HST diagonal fade, or clean stepped bands
        const shape = String(getMathParam(patternId, "shape") || "linear");
        const blend = String(getMathParam(patternId, "blend") || "bayer");
        const ditherAmt = clampNumber(Number(getMathParam(patternId, "dither")), 0, 1, 0.65);
        const cycles = Math.max(0.25, Number(getMathParam(patternId, "cycles")) || 1.0);
        const bias = clampNumber(Number(getMathParam(patternId, "bias")), -0.8, 0.8, 0.0);

        let tRaw = 0;
        if (shape === "radial") {
          tRaw = Math.hypot(nx - 0.5, ny - 0.5) * 1.42;
        } else if (shape === "diamond") {
          tRaw = (Math.abs(nx - 0.5) + Math.abs(ny - 0.5)) * 1.05;
        } else if (shape === "conic") {
          tRaw = (Math.atan2(ny - 0.5, nx - 0.5) + Math.PI) / (Math.PI * 2);
        } else if (shape === "reflected") {
          tRaw = Math.abs(ny - 0.5) * 2.0;
        } else {
          // Linear vertical ombré (use universal Rotate slider for horizontal or any diagonal angle!)
          tRaw = ny;
        }

        let t = tRaw * cycles;
        if (cycles > 1.001) {
          // Smooth triangle-wave reflection on multi-cycle repeats so bands flow back and forth cleanly
          const m = ((t % 2) + 2) % 2;
          t = m <= 1 ? m : 2 - m;
        }
        t = Math.max(0, Math.min(1, t));
        // Gamma balance bias (-0.8 darkens, +0.8 brightens)
        const gamma = Math.pow(2, -bias);
        t = Math.pow(t, gamma);

        const scaled = t * Math.max(1, K - 1);
        const idxLo = Math.min(K - 1, Math.floor(scaled));
        const idxHi = Math.min(K - 1, idxLo + 1);
        const frac = scaled - idxLo;

        if (blend === "hst" && isSquareGrid && K >= 2 && idxLo !== idxHi && frac > 0.5 - ditherAmt * 0.4 && frac < 0.5 + ditherAmt * 0.4) {
          const diag = (cell.c + cell.r) % 2 === 0 ? 1 : 2;
          state.manualCells.set(key, { t: diag, a: lumOrder[idxLo], b: lumOrder[idxHi] });
        } else {
          let threshold = 0.5;
          if (blend === "bayer") {
            // Classic 4x4 Bayer ordered matrix for authentic color-wash checkerboard fade
            const bayer4 = [
              [0, 8, 2, 10],
              [12, 4, 14, 6],
              [3, 11, 1, 9],
              [15, 7, 13, 5],
            ];
            const bVal = (bayer4[((cell.r % 4) + 4) % 4][((cell.c % 4) + 4) % 4] + 0.5) / 16;
            threshold = 0.5 + (bVal - 0.5) * ditherAmt;
          } else if (blend === "scatter") {
            const rnd = hash2(cell.c, cell.r, 409);
            threshold = 0.5 + (rnd - 0.5) * ditherAmt;
          }
          const chosen = frac >= threshold ? lumOrder[idxHi] : lumOrder[idxLo];
          state.manualCells.set(key, { t: 0, a: chosen, b: -1 });
        }
      } else if (patternId === "monogram") {
        const backdrop = String(getMathParam(patternId, "backdrop") || "frame");
        const mx = Math.floor(((nx + 0.5) / 2) * monogramSize);
        const my = Math.floor(((ny + 0.5) / 2) * monogramSize);
        let isLetter = false;
        let isOutline = false;
        if (monogramPixels && mx >= 0 && mx < monogramSize && my >= 0 && my < monogramSize) {
          // 3x3 supersampled check keeps stems unbroken on chunky low-res grids & diagonal rotations
          const step = Math.max(1, Math.round(monogramSize / (Math.max(cols, rows) * 5)));
          let gSum = 0;
          let rSum = 0;
          let cnt = 0;
          for (let oy = -step; oy <= step; oy += step) {
            const sy = my + oy;
            if (sy < 0 || sy >= monogramSize) continue;
            for (let ox = -step; ox <= step; ox += step) {
              const sx = mx + ox;
              if (sx < 0 || sx >= monogramSize) continue;
              const pIdx = (sy * monogramSize + sx) * 4;
              rSum += monogramPixels[pIdx];
              gSum += monogramPixels[pIdx + 1];
              cnt++;
            }
          }
          if (cnt > 0) {
            isLetter = gSum / cnt > 95;
            isOutline = !isLetter && rSum / cnt > 85;
          }
        }
        if (isLetter) {
          state.manualCells.set(key, { t: 0, a: lumOrder[0], b: -1 });
        } else if (isOutline) {
          const outlineIdx = K >= 3 ? lumOrder[Math.min(K - 2, Math.max(1, Math.floor(K * 0.38)))] : lumOrder[0];
          state.manualCells.set(key, { t: 0, a: outlineIdx, b: -1 });
        } else if (backdrop === "ombre") {
          const d = Math.hypot(rawNx - 0.5, rawNy - 0.5) * 1.45;
          const norm = Math.max(0.28, Math.min(1, 1 - d * 0.65));
          state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
        } else if (backdrop === "stripes") {
          const bandIdx = Math.floor(rawNy * Math.max(6, Math.min(14, K * 2))) % Math.max(1, K - 1);
          state.manualCells.set(key, { t: 0, a: lumOrder[Math.min(K - 1, Math.max(1, K - 1 - (bandIdx % Math.max(1, K - 2))))], b: -1 });
        } else if (backdrop === "frame") {
          const edge = Math.min(rawNx, 1 - rawNx, rawNy, 1 - rawNy);
          if (edge < 0.075) {
            state.manualCells.set(key, { t: 0, a: lumOrder[Math.min(K - 1, Math.max(1, Math.floor(K * 0.28)))], b: -1 });
          } else if (edge < 0.115) {
            state.manualCells.set(key, { t: 0, a: lumOrder[Math.min(K - 1, Math.max(1, Math.floor(K * 0.65)))], b: -1 });
          } else {
            state.manualCells.set(key, { t: 0, a: lumOrder[K - 1], b: -1 });
          }
        } else {
          state.manualCells.set(key, { t: 0, a: lumOrder[K - 1], b: -1 });
        }
      } else if (patternId === "lone-star") {
        const pts = Math.max(4, Math.round(Number(getMathParam(patternId, "points")) || 8));
        const rings = Number(getMathParam(patternId, "rings")) || 2.0;
        const dx = nx - 0.5;
        const dy = ny - 0.5;
        const r = Math.hypot(dx, dy) * 2.0;
        const theta = Math.atan2(dy, dx);
        const sector = (Math.PI * 2) / pts;
        let localA = ((theta % sector) + sector) % sector;
        if (localA > sector * 0.5) localA = sector - localA;
        // Star diamond distance: points extend to r=1, valleys dip inward
        const starDist = r * (Math.cos(localA) + Math.sin(localA) * 1.45);
        if (starDist <= 1.02) {
          const band = (starDist * rings) % 1;
          state.manualCells.set(key, { t: 0, a: pickGrad(band), b: -1 });
        } else {
          state.manualCells.set(key, { t: 0, a: lumOrder[K - 1], b: -1 });
        }
      } else if (patternId === "tumbling-blocks") {
        // 3D isometric cube illusion (top, left-dark, right-mid faces)
        const density = Math.max(2, Number(getMathParam(patternId, "density")) || 5);
        const px = nx * density;
        const py = ny * density * 1.1547; // 2/sqrt(3) isometric ratio
        const u = px + py * 0.5;
        const v = py * 0.5 - px;
        const fu = ((u % 1) + 1) % 1;
        const fv = ((v % 1) + 1) % 1;
        const iu = Math.floor(u);
        const iv = Math.floor(v);
        const cubeBand = ((iu + iv) % Math.max(1, Math.floor(K / 3)) + Math.max(1, Math.floor(K / 3))) % Math.max(1, Math.floor(K / 3));
        let faceTone;
        if (fu + fv < 1) {
          faceTone = 0.88 - cubeBand * 0.1; // Top lit face
        } else if (fu > fv) {
          faceTone = 0.5 - cubeBand * 0.08; // Right midtone face
        } else {
          faceTone = 0.12 + cubeBand * 0.08; // Left shadow face
        }
        state.manualCells.set(key, { t: 0, a: pickGrad(Math.max(0, Math.min(1, faceTone))), b: -1 });
      } else if (patternId === "chevron") {
        const peaks = Math.max(1, Number(getMathParam(patternId, "peaks")) || 3);
        const bands = Number(getMathParam(patternId, "bands")) || 1.5;
        const zig = Math.abs((((nx * peaks * 2) % 2) + 2) % 2 - 1); // 0..1..0 triangle wave
        const val = ((ny * bands + zig * 0.38) % 1 + 1) % 1;
        state.manualCells.set(key, { t: 0, a: pickGrad(val), b: -1 });
      } else if (patternId === "tartan") {
        const density = Math.max(2, Number(getMathParam(patternId, "density")) || 4);
        const seed = Math.max(1, Math.round(Number(getMathParam(patternId, "seed")) || 3));
        const wx = Math.floor((((nx * density * 8) % 16) + 16) % 16);
        const wy = Math.floor((((ny * density * 8) % 16) + 16) % 16);
        const stripeVal = (idx) => {
          const m = (idx + seed) % 16;
          if (m < 5) return 0.1;
          if (m === 5 || m === 15) return 0.92;
          if (m < 10) return 0.48;
          if (m === 10 || m === 11) return 0.72;
          return 0.28;
        };
        const warp = stripeVal(wx);
        const weft = stripeVal(wy);
        // Classic 2x2 twill weave alternation
        const twill = (cell.c + cell.r) % 2 === 0 ? warp * 0.65 + weft * 0.35 : warp * 0.35 + weft * 0.65;
        state.manualCells.set(key, { t: 0, a: pickGrad(twill), b: -1 });
      } else if (patternId === "topo-map") {
        const terrain = Number(getMathParam(patternId, "terrain")) || 3.5;
        const contours = Number(getMathParam(patternId, "contours")) || 1.25;
        const seed = Math.round(Number(getMathParam(patternId, "seed")) || 7);
        const e1 = smoothNoise2D(nx * terrain, ny * terrain, seed);
        const e2 = smoothNoise2D(nx * terrain * 2.1, ny * terrain * 2.1, seed + 19) * 0.45;
        const e3 = smoothNoise2D(nx * terrain * 4.3, ny * terrain * 4.3, seed + 47) * 0.2;
        const elev = (e1 + e2 + e3) / 1.65;
        const band = (elev * contours) % 1;
        state.manualCells.set(key, { t: 0, a: pickGrad(band), b: -1 });
      } else if (patternId === "sunburst") {
        const rays = Math.max(6, Math.round(Number(getMathParam(patternId, "rays")) || 14));
        const rings = Math.max(0, Math.round(Number(getMathParam(patternId, "rings")) || 2));
        const dx = nx - 0.5;
        const dy = ny - 0.5;
        const r = Math.hypot(dx, dy);
        const theta = Math.atan2(dy, dx);
        const rayIdx = Math.floor(((theta / (Math.PI * 2) + 1) * rays)) % rays;
        const ringIdx = rings > 0 ? Math.floor(r * (rings + 1) * 1.4) : 0;
        const idx = rayIdx + ringIdx * 2;
        state.manualCells.set(key, { t: 0, a: pickCycle(idx), b: -1 });
      } else if (patternId === "orchid-macro") {
        // Bilaterally symmetric Phalaenopsis/Cattleya orchid macro close-up
        const zoom = Number(getMathParam(patternId, "zoom")) || 1.0;
        const veinAmt = Number(getMathParam(patternId, "veins"));
        const speckAmt = Number(getMathParam(patternId, "speckles"));
        const x = ((nx - 0.5) * 2.1) / zoom; // -1..1
        const y = ((ny - 0.52) * 2.1) / zoom; // slightly lowered center for dorsal sepal
        const ax = Math.abs(x);

        // Helper for rotated elliptical petal distance (<= 1 inside petal)
        const ellipseDist = (px, py, cx0, cy0, rx, ry, rot) => {
          const dx0 = px - cx0;
          const dy0 = py - cy0;
          const cr = Math.cos(rot);
          const sr = Math.sin(rot);
          const u = (dx0 * cr + dy0 * sr) / rx;
          const v = (-dx0 * sr + dy0 * cr) / ry;
          return Math.hypot(u, v);
        };

        // 1. Dorsal sepal (top center) & 2 lower lateral sepals
        const dDorsal = ellipseDist(ax, y, 0, -0.44, 0.34, 0.52, 0);
        const dLowerSepal = ellipseDist(ax, y, 0.3, 0.46, 0.28, 0.46, -0.48);
        // 2. Two broad sweeping lateral wing petals
        const dWing = ellipseDist(ax, y, 0.48, -0.06, 0.56, 0.42, 0.22);
        // 3. Sculpted central lip (labellum) + golden throat column
        const dLip = ellipseDist(ax, y, 0, 0.22, 0.22, 0.32, 0);
        const dColumn = Math.hypot(ax / 0.14, (y - 0.04) / 0.14);

        const rCenter = Math.hypot(x, y);
        const ang = Math.atan2(y, x);
        const veins = Math.sin(ang * 18) * 0.5 + 0.5;
        const speck = cellHash(cell.r, cell.c, 91);

        let tone = 0.06; // Deep background foliage shadow
        if (dColumn < 1.0) {
          // Bright luminous orchid heart/column
          tone = 0.96 - dColumn * 0.16;
        } else if (dLip < 1.0) {
          // Sculpted contrasting lip with speckled throat
          const throat = 1.0 - dLip;
          tone = 0.22 + throat * 0.36;
          if (speck < (Number.isFinite(speckAmt) ? speckAmt : 0.6) * 0.35 && dLip < 0.78) {
            tone = 0.05;
          }
        } else if (dWing < 1.0) {
          // Broad lateral wing petals with radial gradient + subtle venation
          const base = 0.88 - dWing * 0.36;
          const vDrop = (Number.isFinite(veinAmt) ? veinAmt : 0.5) * 0.18 * veins * (1 - dWing * 0.4);
          tone = Math.max(0.28, Math.min(0.95, base - vDrop));
        } else if (dDorsal < 1.0 || dLowerSepal < 1.0) {
          const dS = Math.min(dDorsal, dLowerSepal);
          const base = 0.76 - dS * 0.34;
          const vDrop = (Number.isFinite(veinAmt) ? veinAmt : 0.5) * 0.14 * veins;
          tone = Math.max(0.2, Math.min(0.88, base - vDrop));
        } else {
          // Soft dark botanical vignette around the macro bloom
          tone = Math.max(0.02, 0.16 - rCenter * 0.08);
        }
        state.manualCells.set(key, { t: 0, a: pickGrad(tone), b: -1 });
      } else if (patternId === "dahlia-macro") {
        // Concentric layered dahlia / chrysanthemum petals radiating from golden heart
        const petals = Math.max(8, Math.round(Number(getMathParam(patternId, "petals")) || 14));
        const layers = Math.max(3, Math.round(Number(getMathParam(patternId, "layers")) || 5));
        const zoom = Number(getMathParam(patternId, "zoom")) || 1.0;
        const dx = ((nx - 0.5) * 2.0) / zoom;
        const dy = ((ny - 0.5) * 2.0) / zoom;
        const r = Math.hypot(dx, dy);
        const theta = Math.atan2(dy, dx);
        if (r < 0.16) {
          // Warm central florets
          const heart = 0.92 - (r / 0.16) * 0.25 + Math.sin(theta * 12) * 0.06;
          state.manualCells.set(key, { t: 0, a: pickGrad(heart), b: -1 });
        } else {
          const ringF = r * layers;
          const ringIdx = Math.floor(ringF);
          const ringFrac = ringF - ringIdx;
          // Stagger alternate petal rings by half a petal width
          const phase = theta * petals + (ringIdx % 2) * Math.PI;
          const petalWave = Math.pow(Math.cos(phase) * 0.5 + 0.5, 0.75);
          // Pointed petal silhouette shading + depth darkening toward outer edge
          const shading = petalWave * 0.52 + (1 - ringFrac) * 0.26 + Math.max(0, 1 - r * 0.65) * 0.22;
          state.manualCells.set(key, { t: 0, a: pickGrad(shading), b: -1 });
        }
      } else if (patternId === "peony-macro") {
        // Soft, ruffled rose/peony macro petals unfurling in a logarithmic spiral
        const ruffle = Math.max(1, Number(getMathParam(patternId, "ruffle")) || 3);
        const unfurl = Math.max(2, Number(getMathParam(patternId, "unfurl")) || 4);
        const zoom = Number(getMathParam(patternId, "zoom")) || 1.0;
        const dx = ((nx - 0.5) * 2.0) / zoom;
        const dy = ((ny - 0.5) * 2.0) / zoom;
        const r = Math.hypot(dx, dy);
        const theta = Math.atan2(dy, dx);
        const spiral = Math.log(r + 0.08) * unfurl + theta / (Math.PI * 2);
        const ruffleWave = Math.sin(theta * (ruffle * 2 + 3) + r * 5.0) * 0.16;
        const petalEdge = ((spiral + ruffleWave + 10) % 1);
        // Deep rose-heart shadow transitioning to luminous ruffled petal tips
        const cupLight = Math.pow(petalEdge, 0.85) * 0.68 + Math.min(1, r * 0.75) * 0.32;
        state.manualCells.set(key, { t: 0, a: pickGrad(cupLight), b: -1 });
      } else if (patternId === "sunflower-macro") {
        // Golden-angle sunflower seed head + dramatic radiating outer petals
        const heartR = Number(getMathParam(patternId, "heart")) || 0.42;
        const petals = Math.max(10, Math.round(Number(getMathParam(patternId, "petals")) || 18));
        const zoom = Number(getMathParam(patternId, "zoom")) || 1.0;
        const dx = ((nx - 0.5) * 2.0) / zoom;
        const dy = ((ny - 0.5) * 2.0) / zoom;
        const r = Math.hypot(dx, dy);
        const theta = Math.atan2(dy, dx);
        if (r <= heartR) {
          // Cross-spiral Fibonacci seed texture inside the dark center disc
          const s1 = Math.sin(r * 34 + theta * 13);
          const s2 = Math.sin(r * 34 - theta * 21);
          const seedTex = (s1 * s2) * 0.14 + 0.16 + (r / heartR) * 0.18;
          state.manualCells.set(key, { t: 0, a: pickGrad(seedTex), b: -1 });
        } else {
          // Radiating double layer of sunflower petals
          const pOuter = Math.pow(Math.abs(Math.cos(theta * petals * 0.5)), 0.65);
          const pInner = Math.pow(Math.abs(Math.sin(theta * petals * 0.5)), 0.65);
          const petalReach = heartR + 0.15 + Math.max(pOuter * 0.58, pInner * 0.46);
          if (r <= petalReach) {
            const distAlong = (r - heartR) / Math.max(0.05, petalReach - heartR);
            const tone = 0.94 - distAlong * 0.32 - (1 - Math.max(pOuter, pInner)) * 0.18;
            state.manualCells.set(key, { t: 0, a: pickGrad(tone), b: -1 });
          } else {
            state.manualCells.set(key, { t: 0, a: lumOrder[0], b: -1 });
          }
        }
      } else if (patternId === "mandelbrot") {
        const zoom = Number(getMathParam(patternId, "zoom")) || 1.0;
        const panX = Number(getMathParam(patternId, "panX"));
        const panY = Number(getMathParam(patternId, "panY"));
        const cycles = Number(getMathParam(patternId, "cycles")) || 1.0;
        const cr = (Number.isFinite(panX) ? panX : -0.65) + ((nx - 0.5) * 2.85) / zoom;
        const ci = (Number.isFinite(panY) ? panY : 0.0) + ((ny - 0.5) * 2.5) / zoom;
        let zr = 0;
        let zi = 0;
        const maxIter = 56;
        let iter = 0;
        while (zr * zr + zi * zi <= 4 && iter < maxIter) {
          const nr = zr * zr - zi * zi + cr;
          zi = 2 * zr * zi + ci;
          zr = nr;
          iter++;
        }
        const palIdx =
          iter === maxIter ? lumOrder[0] : lumOrder[1 + (Math.floor(iter * cycles) % Math.max(1, K - 1))];
        state.manualCells.set(key, { t: 0, a: palIdx, b: -1 });
      } else if (patternId === "burning-ship") {
        const zoom = Number(getMathParam(patternId, "zoom")) || 1.0;
        const panX = Number(getMathParam(patternId, "panX"));
        const panY = Number(getMathParam(patternId, "panY"));
        const cr = (Number.isFinite(panX) ? panX : -0.45) + ((nx - 0.5) * 3.2) / zoom;
        const ci = (Number.isFinite(panY) ? panY : -0.45) + ((ny - 0.5) * 2.8) / zoom;
        let zr = 0;
        let zi = 0;
        const maxIter = 52;
        let iter = 0;
        while (zr * zr + zi * zi <= 4 && iter < maxIter) {
          const ar = Math.abs(zr);
          const ai = Math.abs(zi);
          const nr = ar * ar - ai * ai + cr;
          zi = 2 * ar * ai + ci;
          zr = nr;
          iter++;
        }
        const palIdx = iter === maxIter ? lumOrder[0] : lumOrder[1 + (iter % Math.max(1, K - 1))];
        state.manualCells.set(key, { t: 0, a: palIdx, b: -1 });
      } else if (patternId === "julia") {
        const cr = Number(getMathParam(patternId, "cr"));
        const ci = Number(getMathParam(patternId, "ci"));
        const zoom = Number(getMathParam(patternId, "zoom")) || 1.0;
        let zr = ((nx - 0.5) * 3.1) / zoom;
        let zi = ((ny - 0.5) * 2.5) / zoom;
        const maxIter = 52;
        let iter = 0;
        while (zr * zr + zi * zi <= 4 && iter < maxIter) {
          const nr = zr * zr - zi * zi + (Number.isFinite(cr) ? cr : -0.72);
          zi = 2 * zr * zi + (Number.isFinite(ci) ? ci : 0.19);
          zr = nr;
          iter++;
        }
        const palIdx = iter === maxIter ? lumOrder[0] : pickGrad(Math.sqrt(iter / maxIter));
        state.manualCells.set(key, { t: 0, a: palIdx, b: -1 });
      } else if (patternId === "newton") {
        const order = Math.max(3, Math.min(8, Math.round(Number(getMathParam(patternId, "order")) || 3)));
        const zoom = Number(getMathParam(patternId, "zoom")) || 1.0;
        let zr = ((nx - 0.5) * 3.0) / zoom;
        let zi = ((ny - 0.5) * 3.0) / zoom;
        if (Math.abs(zr) < 1e-4 && Math.abs(zi) < 1e-4) zr = 1e-3;
        for (let it = 0; it < 24; it++) {
          // Compute z^(n-1) and z^n in polar form
          const r = Math.hypot(zr, zi);
          if (r < 1e-6) break;
          const th = Math.atan2(zi, zr);
          const rn1 = Math.pow(r, order - 1);
          const rn = rn1 * r;
          const fR = rn * Math.cos(order * th) - 1;
          const fI = rn * Math.sin(order * th);
          const dfR = order * rn1 * Math.cos((order - 1) * th);
          const dfI = order * rn1 * Math.sin((order - 1) * th);
          const denom = dfR * dfR + dfI * dfI + 1e-9;
          zr -= (fR * dfR + fI * dfI) / denom;
          zi -= (fI * dfR - fR * dfI) / denom;
        }
        const angle = (Math.atan2(zi, zr) + Math.PI) / (Math.PI * 2);
        const rootIdx = Math.floor(angle * order) % order;
        state.manualCells.set(key, { t: 0, a: pickCycle(rootIdx), b: -1 });
      } else if (patternId === "sierpinski-carpet") {
        const sc = Math.max(1, Math.min(3, Math.round(Number(getMathParam(patternId, "scale")) || 2)));
        const dim = Math.pow(3, sc + 1);
        let x = Math.floor(nx * dim);
        let y = Math.floor(ny * dim);
        let holeLevel = 0;
        let level = 1;
        while (x > 0 || y > 0) {
          if (x % 3 === 1 && y % 3 === 1) {
            holeLevel = level;
            break;
          }
          x = Math.floor(x / 3);
          y = Math.floor(y / 3);
          level++;
        }
        const palIdx =
          holeLevel === 0 ? lumOrder[0] : lumOrder[Math.min(K - 1, K - 1 - ((holeLevel - 1) % Math.max(1, K - 1)))];
        state.manualCells.set(key, { t: 0, a: palIdx, b: -1 });
      } else if (patternId === "sierpinski-triangle") {
        const bandDepth = Math.max(1, Math.round(Number(getMathParam(patternId, "bandDepth")) || 1));
        const sc = Math.abs(Math.floor(nx * cols));
        const sr = Math.abs(Math.floor(ny * rows));
        const filled = (sc & sr) === 0;
        if (isSquareGrid && K >= 2) {
          const depth = Math.floor(Math.log2(Math.max(1, sr + 1)) * bandDepth);
          const accent = lumOrder[depth % Math.max(1, K - 1)];
          const bg = lumOrder[K - 1];
          if (filled) {
            const rightFilled = ((sc + 1) & sr) === 0;
            state.manualCells.set(key, !rightFilled ? { t: 2, a: accent, b: bg } : { t: 0, a: accent, b: -1 });
          } else {
            state.manualCells.set(key, { t: 0, a: bg, b: -1 });
          }
        } else {
          const palIdx = filled ? pickCycle(Math.floor(sr / 2) * bandDepth) : lumOrder[K - 1];
          state.manualCells.set(key, { t: 0, a: palIdx, b: -1 });
        }
      } else if (patternId === "chladni") {
        const nMode = Number(getMathParam(patternId, "n")) || 2;
        const mMode = Number(getMathParam(patternId, "m")) || 5;
        const mix = Number(getMathParam(patternId, "mix"));
        const x = nx * 2 - 1;
        const y = ny * 2 - 1;
        const val =
          Math.cos(nMode * Math.PI * x) * Math.cos(mMode * Math.PI * y) +
          (Number.isFinite(mix) ? mix : 1) * Math.cos(mMode * Math.PI * x) * Math.cos(nMode * Math.PI * y);
        const norm = Math.min(1, Math.abs(val) / (1 + Math.abs(Number.isFinite(mix) ? mix : 1) + 1e-4));
        state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
      } else if (patternId === "turing") {
        const twx = ((nx % 1) + 1) % 1;
        const twy = ((ny % 1) + 1) % 1;
        const tx = Math.min(turingW - 1, Math.floor(twx * turingW));
        const ty = Math.min(turingH - 1, Math.floor(twy * turingH));
        const v = turingData[ty * turingW + tx];
        const norm = Math.max(0, Math.min(1, v * 2.4));
        state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
      } else if (patternId === "fire") {
        const fx = Math.max(0, Math.min(fireW - 1, Math.floor(((nx + 0.5) / 2) * fireW)));
        const fy = Math.max(0, Math.min(fireH - 1, Math.floor(((ny + 0.5) / 2) * fireH)));
        const heat = fireData ? fireData[fy * fireW + fx] : 0;
        // Gamma curve emphasizes luminous flame tongues & embers while keeping cool smoke dark
        const norm = Math.max(0, Math.min(1, Math.pow(heat, 0.78)));
        state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
      } else if (patternId === "tide-moon") {
        // Tide & Moon Rhythm (defaults to Samish Island, WA; supports any NOAA or global coastal location!)
        const locQuery = String(getMathParam(patternId, "location") || "Samish Island, WA");
        const tideProf = getSyncTideProfile(locQuery);
        const tmStyle = String(getMathParam(patternId, "style") || "horizon");
        const spanDays = clampNumber(Number(getMathParam(patternId, "days")), 7, 30, 29);
        const exag = clampNumber(Number(getMathParam(patternId, "inequality")), 0.4, 1.6, 1.0);
        const ineq = clampNumber(tideProf.ineq * exag, 0, 1.35, 0.72);
        const rangeScale = clampNumber((tideProf.rangeScale || 0.95) * exag, 0.3, 1.55, 0.95);
        const phaseLag = Number(tideProf.phaseLag) || 0;
        const strataCnt = Math.max(3, Math.min(10, Math.round(Number(getMathParam(patternId, "strata")) || 6)));
        const moonScale = clampNumber(Number(getMathParam(patternId, "moonSize")), 0, 1.5, 1.0);
        const startDay = clampNumber(Number(getMathParam(patternId, "phaseShift")), 0, 29, 0);
        const SYNODIC = 29.5306;

        // 3D spherical lunar terminator: phase01 in [0, 1) -> 0=New, 0.25=First Qtr, 0.5=Full, 0.75=Third Qtr
        const evalMoon = (dx, dy, rad, phase01) => {
          if (rad <= 0.005) return -1;
          const rNorm = Math.hypot(dx, dy) / rad;
          if (rNorm > 1.0) return -1;
          const ux = dx / rad;
          const uy = dy / rad;
          const uz = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy));
          const ang = phase01 * Math.PI * 2;
          const lx = Math.sin(ang);
          const lz = -Math.cos(ang);
          const illum = ux * lx + uz * lz;
          if (illum > 0.02) {
            return 0.86 + 0.14 * Math.min(1, illum);
          }
          return rNorm > 0.8 ? 0.36 : 0.16;
        };

        // Sample interpolated real NOAA daily envelope if fetched for this station
        const sampleNoaaEnvelope = (day) => {
          const envs = tideProf.dailyEnvelopes;
          if (!envs || envs.length < 2) return null;
          const pos = ((day % envs.length) + envs.length) % envs.length;
          const i0 = Math.floor(pos);
          const i1 = (i0 + 1) % envs.length;
          const f = pos - i0;
          const u = f * f * (3 - 2 * f);
          const e0 = envs[i0];
          const e1 = envs[i1];
          return {
            hhw: e0.hhw + (e1.hhw - e0.hhw) * u,
            lhw: e0.lhw + (e1.lhw - e0.lhw) * u,
            hlw: e0.hlw + (e1.hlw - e0.hlw) * u,
            llw: e0.llw + (e1.llw - e0.llw) * u,
          };
        };

        // Coastal tidal constituents at continuous `day` calibrated to the selected location
        const evalTideComponents = (day) => {
          const p = ((day / SYNODIC) % 1 + 1) % 1;
          const noaaEnv = sampleNoaaEnvelope(day);
          let springEnv = 0.5 + 0.5 * Math.cos(p * Math.PI * 4 - phaseLag * 0.25);
          if (noaaEnv) {
            // Blend real NOAA daily tidal range (hhw - llw) directly into spring-neap swell!
            const realSpan = Math.max(0, Math.min(1, (noaaEnv.hhw - noaaEnv.llw - 0.35) / 0.55));
            springEnv = springEnv * 0.35 + realSpan * 0.65;
          }
          const detailBlend = Math.max(0, Math.min(1, (18 - spanDays) / 9));
          const m2 = Math.cos(day * Math.PI * 2 * 1.9322 + phaseLag);
          const s2 = Math.cos(day * Math.PI * 2 * 2.0 + phaseLag * 1.1);
          const k1 = Math.cos(day * Math.PI * 2 * 1.0027 - 0.55 + phaseLag * 0.5);
          const o1 = Math.cos(day * Math.PI * 2 * 0.9295 + 0.3 + phaseLag * 0.5);
          const fineWave = (m2 * 0.52 + s2 * 0.26 + (k1 * 0.6 + o1 * 0.4) * 0.45 * ineq) * detailBlend * rangeScale;
          const swellRipple =
            (Math.sin(day * 0.85 + phaseLag) * 0.07 + Math.cos(day * 1.45 - 0.4 + phaseLag) * 0.045 * ineq) *
            rangeScale;
          return { p, springEnv, fineWave, swellRipple, noaaEnv };
        };

        let norm = 0.5;

        if (tmStyle === "radial") {
          const dx = nx - 0.5;
          const dy = ny - 0.5;
          const r = Math.hypot(dx, dy) * 2.0;
          const centerPhase = (((startDay + spanDays * 0.5) / SYNODIC) % 1 + 1) % 1;
          const mRad = 0.28 * moonScale;
          const mVal = evalMoon(dx * 2.0, dy * 2.0, mRad, centerPhase);
          if (mVal >= 0) {
            norm = mVal;
          } else {
            const theta = (Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2);
            const day = startDay + theta * SYNODIC;
            const tc = evalTideComponents(day);
            const tidalBulge =
              (0.085 * tc.springEnv +
                0.045 * ineq * Math.cos(theta * Math.PI * 6 + phaseLag) +
                0.03 * Math.sin(theta * Math.PI * 12 + phaseLag)) *
              rangeScale;
            const ringPos = Math.max(0, (r - mRad - 0.04 + tidalBulge) / Math.max(0.2, 1.05 - mRad));
            const bandIdx = Math.floor(ringPos * strataCnt);
            norm = Math.max(0.04, Math.min(0.84, 0.82 - (bandIdx / Math.max(1, strataCnt)) * 0.76));
          }
        } else if (tmStyle === "calendar") {
          const day = startDay + nx * spanDays;
          const tc = evalTideComponents(day);
          const skyH = moonScale > 0 ? 0.24 : 0;
          if (ny < skyH && moonScale > 0) {
            const moonSlots = 7;
            const slotW = 1 / moonSlots;
            const sIdx = Math.min(moonSlots - 1, Math.max(0, Math.floor(nx / slotW)));
            const mCx = (sIdx + 0.5) * slotW;
            const mCy = skyH * 0.52;
            const mDay = startDay + mCx * spanDays;
            const mPhase = ((mDay / SYNODIC) % 1 + 1) % 1;
            const mVal = evalMoon(nx - mCx, ny - mCy, Math.min(slotW * 0.36, skyH * 0.36) * moonScale, mPhase);
            norm = mVal >= 0 ? mVal : 0.05 + (ny / skyH) * 0.08;
          } else {
            const wy = (ny - skyH) / Math.max(0.1, 1 - skyH);
            let hhw, lhw, hlw, llw;
            if (tc.noaaEnv) {
              // Real NOAA station daily HHW, LHW, HLW, LLW mapped to quilt depth!
              const mapDepth = (hNorm) => 0.9 - Math.max(0, Math.min(1, 0.5 + (hNorm - 0.5) * rangeScale)) * 0.78;
              hhw = mapDepth(tc.noaaEnv.hhw) - tc.fineWave * 0.06;
              lhw = mapDepth(tc.noaaEnv.lhw) - tc.fineWave * 0.04;
              hlw = mapDepth(tc.noaaEnv.hlw) + tc.fineWave * 0.04;
              llw = mapDepth(tc.noaaEnv.llw) + tc.fineWave * 0.06;
            } else {
              const amp = (0.14 + 0.21 * tc.springEnv) * rangeScale;
              const diurn = 0.11 * ineq * (0.55 + 0.45 * Math.sin(tc.p * Math.PI * 2 + 0.6 + phaseLag));
              hhw = 0.46 - amp - diurn * 0.65 - tc.fineWave * 0.08;
              lhw = 0.48 - amp * 0.52 + diurn * 0.45 - tc.fineWave * 0.05;
              hlw = 0.56 + amp * 0.48 - diurn * 0.5 + tc.fineWave * 0.05;
              llw = 0.58 + amp + diurn * 0.85 + tc.fineWave * 0.08;
            }

            if (wy < hhw) {
              norm = 0.12;
            } else if (wy < lhw) {
              norm = 0.88;
            } else if (wy < (lhw + hlw) * 0.5) {
              norm = 0.66;
            } else if (wy < hlw) {
              norm = 0.46;
            } else if (wy < llw) {
              norm = 0.28;
            } else {
              norm = 0.74;
            }
          }
        } else if (tmStyle === "strata") {
          const day = startDay + nx * spanDays;
          const tc = evalTideComponents(day);
          let mVal = -1;
          if (moonScale > 0) {
            const moonPhase = (((startDay + spanDays * 0.5) / SYNODIC) % 1 + 1) % 1;
            mVal = evalMoon(nx - 0.5, ny - 0.24, 0.12 * moonScale, moonPhase);
          }
          if (mVal >= 0) {
            norm = mVal;
          } else {
            const harmonic =
              (Math.sin(nx * Math.PI * 2 * 1.5 + ny * 3.2 + phaseLag) * (0.06 + 0.05 * tc.springEnv) +
                Math.cos(nx * Math.PI * 2 * 3.0 - ny * 4.5 + phaseLag) * 0.035 * ineq) *
                rangeScale +
              tc.fineWave * 0.06;
            const level = Math.max(0, Math.min(0.999, ny + harmonic - (tc.springEnv - 0.5) * 0.08 * rangeScale));
            const bIdx = Math.floor(level * strataCnt);
            norm = 0.88 - (bIdx / Math.max(1, strataCnt - 1)) * 0.8;
          }
        } else {
          // Default "horizon": Coastal Horizon & Moon Arc above location-calibrated tide bands
          const day = startDay + nx * spanDays;
          const tc = evalTideComponents(day);
          const skyBase = moonScale > 0 ? 0.34 : 0.0;
          const highSwell = tc.noaaEnv ? (tc.noaaEnv.hhw - 0.5) * 0.16 * rangeScale : (tc.springEnv - 0.35) * 0.1 * rangeScale;
          const horizonY =
            skyBase +
            (moonScale > 0 ? 0.02 : 0.12) -
            highSwell -
            tc.swellRipple * 0.55 -
            tc.fineWave * 0.05;

          if (moonScale > 0 && ny < horizonY) {
            const moonCount = 5;
            let hitMoon = -1;
            for (let m = 0; m < moonCount; m++) {
              const mx = 0.1 + (m / (moonCount - 1)) * 0.8;
              const my = 0.165 - 0.05 * Math.sin((m / (moonCount - 1)) * Math.PI);
              const mDay = startDay + mx * spanDays;
              const mPhase = ((mDay / SYNODIC) % 1 + 1) % 1;
              const mv = evalMoon(nx - mx, ny - my, 0.058 * moonScale, mPhase);
              if (mv >= 0) {
                hitMoon = mv;
                break;
              }
            }
            if (hitMoon >= 0) {
              norm = hitMoon;
            } else {
              const skyT = Math.max(0, Math.min(1, ny / Math.max(0.08, horizonY)));
              norm = 0.03 + Math.pow(skyT, 2.2) * 0.18;
            }
          } else {
            const wy = (ny - horizonY) / Math.max(0.15, 1 - horizonY);
            const layerWave =
              (Math.sin(nx * Math.PI * 2 * (1.2 + wy * 1.4) + wy * 4.0 + phaseLag) * 0.045 * (0.6 + 0.6 * tc.springEnv) +
                Math.cos(nx * Math.PI * 2 * 2.4 - wy * 3.0 + phaseLag) * 0.03 * ineq) *
                rangeScale +
              tc.fineWave * 0.04;
            const depth = Math.max(0, Math.min(0.999, wy + layerWave));
            const band = Math.floor(depth * strataCnt);
            let waterTone = 0.84 - (band / Math.max(1, strataCnt - 1)) * 0.72;

            const fullProximity = Math.max(0, Math.cos((tc.p - 0.5) * Math.PI * 2));
            if (fullProximity > 0.55 && depth < 0.55) {
              const shimmer = Math.sin(ny * cols * 1.6 + nx * 19.0 + phaseLag);
              if (shimmer > 0.35) {
                waterTone = Math.min(0.95, waterTone + 0.22 * fullProximity);
              }
            }
            norm = Math.max(0.08, Math.min(0.95, waterTone));
          }
        }
        state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
      } else if (patternId === "soundwave") {
        // Soundwave / Voice Quilt (Mirrored Voice Bars, Layered Acoustic Ribbon, Radial Soundburst, Harmonic Bands)
        const swStyle = String(getMathParam(patternId, "style") || "bars");
        const gain = clampNumber(Number(getMathParam(patternId, "gain")), 0.4, 1.6, 1.0);
        const darkBg = String(getMathParam(patternId, "ground") || "light") === "dark";
        const env = soundwaveEnv || parseSoundwaveEnvelope("voice", 1);
        const envLen = env.length;
        const sampleEnv = (t01) => {
          const pos = Math.max(0, Math.min(0.9999, t01)) * (envLen - 1);
          const i0 = Math.floor(pos);
          const i1 = Math.min(envLen - 1, i0 + 1);
          const f = pos - i0;
          return env[i0] * (1 - f) + env[i1] * f;
        };

        const bgIdx = darkBg ? lumOrder[0] : lumOrder[K - 1];
        const wavePool = K >= 2 ? (darkBg ? lumOrder.slice(1) : lumOrder.slice(0, K - 1)) : [lumOrder[0]];
        const pickWave = (t01) => {
          const clamped = Math.max(0, Math.min(0.9999, t01));
          return wavePool[Math.floor(clamped * wavePool.length)];
        };

        let pIdx = bgIdx;
        if (swStyle === "radial") {
          const dx = (nx - 0.5) * 2;
          const dy = (ny - 0.5) * 2;
          const rad = Math.hypot(dx, dy);
          const theta01 = (Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2);
          const amp = sampleEnv(theta01) * gain;
          const innerR = 0.2;
          const outerR = Math.min(0.96, innerR + 0.12 + amp * 0.64);
          if (rad >= innerR && rad <= outerR) {
            const rel = (rad - innerR) / Math.max(0.05, outerR - innerR);
            pIdx = pickWave(darkBg ? 1 - rel * 0.85 : rel * 0.85);
          } else if (rad < innerR * 0.65) {
            pIdx = pickWave(0.5);
          }
        } else if (swStyle === "spectrogram") {
          const amp = sampleEnv(nx);
          const bandY = Math.abs(ny - 0.5) * 2;
          const ripple = Math.sin(nx * Math.PI * 6 + bandY * 4) * 0.08 * amp;
          const energy = amp * gain * Math.exp(-bandY * bandY * 2.1) + ripple;
          if (energy > 0.12) {
            pIdx = pickWave(Math.min(1, energy));
          }
        } else if (swStyle === "ribbon") {
          const amp = Math.min(0.94, sampleEnv(nx) * 0.84 * gain);
          const dist = Math.abs(ny - 0.5) * 2;
          if (dist <= amp) {
            const rel = dist / Math.max(0.04, amp);
            pIdx = pickWave(darkBg ? 1 - rel * 0.88 : rel * 0.88);
          } else if (dist <= amp + 0.09 && K >= 4) {
            pIdx = pickWave(darkBg ? 0.15 : 0.85);
          }
        } else {
          const barCols = Math.max(12, Math.min(cols, 48));
          const bIdx = Math.floor(Math.max(0, Math.min(0.9999, nx)) * barCols);
          const amp = Math.min(0.92, sampleEnv((bIdx + 0.5) / barCols) * 0.86 * gain);
          const dist = Math.abs(ny - 0.5) * 2;
          const isGap = cols >= 26 && (cell.c % 2 === 1) && dist > Math.max(0.06, amp * 0.22);
          if (dist <= Math.max(0.04, amp) && !isGap) {
            const rel = dist / Math.max(0.06, amp);
            pIdx = pickWave(darkBg ? 1 - rel * 0.85 : rel * 0.85);
          }
        }
        state.manualCells.set(key, { t: 0, a: pIdx, b: -1 });
      } else if (patternId === "perlin") {
        // True 2D Gradient Perlin Noise (Ken Perlin 2002 quintic fade 6t^5 - 15t^4 + 10t^3)
        // with fBm Clouds, Marbled Silk / Agate, Ridged Mountain Veins, and Domain-Warped Fluid Swirl
        const pStyle = String(getMathParam(patternId, "style") || "warped");
        const pScale = Math.max(0.5, Number(getMathParam(patternId, "scale")) || 3.25);
        const octaves = Math.max(1, Math.min(6, Math.round(Number(getMathParam(patternId, "octaves")) || 4)));
        const warpAmt = Math.max(0.2, Number(getMathParam(patternId, "warp")) || 1.2);
        const pSeed = Math.round(Number(getMathParam(patternId, "seed")) || 11);

        const gradDot = (ix, iy, dx, dy, seedVal) => {
          const ang = hash2(ix, iy, seedVal) * Math.PI * 2;
          return Math.cos(ang) * dx + Math.sin(ang) * dy;
        };
        const perlin2 = (x, y, seedVal) => {
          const x0 = Math.floor(x);
          const y0 = Math.floor(y);
          const fx = x - x0;
          const fy = y - y0;
          const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
          const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
          const n00 = gradDot(x0, y0, fx, fy, seedVal);
          const n10 = gradDot(x0 + 1, y0, fx - 1, fy, seedVal);
          const n01 = gradDot(x0, y0 + 1, fx, fy - 1, seedVal);
          const n11 = gradDot(x0 + 1, y0 + 1, fx - 1, fy - 1, seedVal);
          const nx0 = n00 + (n10 - n00) * u;
          const nx1 = n01 + (n11 - n01) * u;
          return nx0 + (nx1 - nx0) * v; // ~[-0.7, 0.7]
        };
        const fbm = (x, y, oct, seedVal, ridged = false) => {
          let sum = 0;
          let amp = 0.55;
          let freq = 1.0;
          let maxAmp = 0;
          for (let o = 0; o < oct; o++) {
            let n = perlin2(x * freq, y * freq, seedVal + o * 31);
            if (ridged) n = 1 - Math.abs(n * 1.45);
            sum += n * amp;
            maxAmp += amp;
            freq *= 2.02;
            amp *= 0.5;
          }
          return maxAmp > 0 ? sum / maxAmp : 0;
        };

        const px = nx * pScale;
        const py = ny * pScale;
        let norm = 0.5;
        if (pStyle === "marble") {
          const turb = fbm(px, py, octaves, pSeed, false);
          norm = 0.5 + 0.5 * Math.sin((px * 2.4 + py * 1.1 + turb * 5.2 * warpAmt) * Math.PI);
        } else if (pStyle === "ridged") {
          const rVal = fbm(px, py, octaves, pSeed, true);
          norm = Math.max(0, Math.min(1, Math.pow(Math.max(0, rVal), warpAmt * 1.25)));
        } else if (pStyle === "warped") {
          const qx = fbm(px, py, Math.max(1, octaves - 1), pSeed, false);
          const qy = fbm(px + 5.2, py + 1.3, Math.max(1, octaves - 1), pSeed + 97, false);
          const wVal = fbm(px + qx * 2.1 * warpAmt, py + qy * 2.1 * warpAmt, octaves, pSeed + 193, false);
          norm = Math.max(0, Math.min(1, 0.5 + wVal * 0.95));
        } else {
          // Classic fBm Soft Clouds
          const cVal = fbm(px, py, octaves, pSeed, false);
          norm = Math.max(0, Math.min(1, 0.5 + cVal * 0.85 * warpAmt));
        }
        state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
      } else if (patternId === "william-morris") {
        // Arts & Crafts mirrored S-curve acanthus vines + diamond trellis + rosette blossoms
        const rep = Math.max(1, Number(getMathParam(patternId, "repeats")) || 2);
        const scroll = Number(getMathParam(patternId, "scroll")) || 1.1;
        const blossom = Number(getMathParam(patternId, "blossom")) || 1.0;
        const u = ((nx * rep) % 1 + 1) % 1;
        const v = ((ny * rep) % 1 + 1) % 1;
        const mu = Math.abs(u - 0.5) * 2; // Bilateral wallpaper mirror 0..1
        const mv = Math.abs(v - 0.5) * 2;
        // Intertwining S-curve stems
        const vine1 = Math.abs(mu - (0.48 + 0.34 * Math.sin(v * Math.PI * 2 * scroll)));
        const vine2 = Math.abs(mu - (0.48 - 0.34 * Math.sin(v * Math.PI * 2 * scroll)));
        const stem = Math.min(vine1, vine2);
        // Acanthus scalloped leaf fronds branching off the vine
        const frond = 0.5 + 0.5 * Math.sin((mu * 5.2 - v * 4.0) * Math.PI) * Math.cos((mv * 3.5 + u * 2.0) * Math.PI);
        // Rosette medallions at tile center (0.5, 0.5) & corners (0, 0)
        const dCenter = Math.hypot(u - 0.5, v - 0.5);
        const aCenter = Math.atan2(v - 0.5, u - 0.5);
        const rosetteCenter = dCenter - (0.16 + 0.045 * Math.cos(aCenter * 8)) * blossom;
        const dCorner = Math.hypot(Math.min(u, 1 - u), Math.min(v, 1 - v));
        const aCorner = Math.atan2(Math.min(v, 1 - v), Math.min(u, 1 - u));
        const rosetteCorner = dCorner - (0.14 + 0.04 * Math.cos(aCorner * 8)) * blossom;
        let norm;
        if (rosetteCenter < 0 || rosetteCorner < 0) {
          const rVal = rosetteCenter < 0 ? dCenter / (0.22 * blossom) : dCorner / (0.2 * blossom);
          norm = 0.72 + (1 - Math.min(1, rVal)) * 0.28; // Luminous blossom highlight
        } else if (stem < 0.095) {
          norm = 0.42 + (1 - stem / 0.095) * 0.22; // Intertwining acanthus vine
        } else {
          norm = 0.06 + frond * 0.34; // Rich foliage & deep Arts & Crafts ground
        }
        state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
      } else if (patternId === "art-deco") {
        // 1920s Chrysler / Gatsby overlapping scalloped sunburst fans in staggered half-drop rows
        const fans = Math.max(2, Number(getMathParam(patternId, "fans")) || 3);
        const rays = Math.max(5, Number(getMathParam(patternId, "rays")) || 9);
        const layers = Math.max(1, Number(getMathParam(patternId, "layers")) || 2);
        const gx = nx * fans;
        const gy = ny * fans * 1.15;
        // Check overlapping fan arches from current & lower half-drop rows (front-to-back)
        let norm = 0.1;
        for (let rowOff = 1; rowOff >= -1; rowOff--) {
          const rIdx = Math.floor(gy) + rowOff;
          const xShift = (rIdx & 1) ? 0.5 : 0;
          const cIdx = Math.floor(gx - xShift);
          for (let colOff = 0; colOff <= 1; colOff++) {
            const cx = cIdx + colOff + xShift;
            const cy = rIdx + 0.85;
            const dx = gx - cx;
            const dy = cy - gy; // Positive upward from fan base
            const dist = Math.hypot(dx, dy);
            if (dy >= -0.05 && dist <= 0.72) {
              const ang = Math.atan2(dx, Math.max(0.001, dy)); // -PI/2..PI/2
              const rayWave = Math.cos(ang * rays * 2);
              const archRing = Math.abs(((dist / 0.72) * layers) % 1 - 0.5) * 2;
              const isRim = dist > 0.64 || archRing > 0.82;
              norm = isRim ? 0.92 : rayWave > 0 ? 0.62 + (1 - dist / 0.72) * 0.25 : 0.16 + (dist / 0.72) * 0.25;
            }
          }
        }
        state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
      } else if (patternId === "art-nouveau") {
        // Flowing asymmetrical whiplash tendrils & stained-glass organic ribbons
        const flow = Number(getMathParam(patternId, "flow")) || 2.5;
        const whip = Number(getMathParam(patternId, "whip")) || 1.2;
        const bands = Number(getMathParam(patternId, "bands")) || 2.0;
        const x = nx * 2 - 1;
        const y = ny * 2 - 1;
        // Sinuous whiplash coordinate warp
        const wx = x + 0.35 * whip * Math.sin(y * Math.PI * flow + 0.4 * Math.cos(x * Math.PI * 1.5));
        const wy = y + 0.35 * whip * Math.cos(x * Math.PI * flow * 0.85 - 0.35 * Math.sin(y * Math.PI * 1.8));
        const stream = Math.sin(wx * Math.PI * bands) * Math.cos(wy * Math.PI * bands * 0.75);
        const leadLine = Math.abs(Math.sin((wx * 1.6 + wy * 1.2) * Math.PI * bands));
        const norm = leadLine < 0.12 ? 0.06 : Math.max(0.14, Math.min(1, stream * 0.45 + 0.55));
        state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
      } else if (patternId === "seigaiha") {
        // Classic Japanese Edo Seigaiha concentric overlapping ocean waves
        const wCols = Math.max(2, Number(getMathParam(patternId, "cols")) || 4);
        const wRings = Math.max(2, Number(getMathParam(patternId, "rings")) || 4);
        const depth = Number(getMathParam(patternId, "depth")) || 1.0;
        const gx = nx * wCols;
        const gy = ny * wCols * 1.55 / depth;
        let norm = 0.2;
        for (let rowOff = 2; rowOff >= -1; rowOff--) {
          const rIdx = Math.floor(gy) + rowOff;
          const xShift = (rIdx & 1) ? 0.5 : 0;
          const cIdx = Math.floor(gx - xShift);
          for (let colOff = 0; colOff <= 1; colOff++) {
            const cx = cIdx + colOff + xShift;
            const cy = rIdx + 0.5;
            const d = Math.hypot(gx - cx, (gy - cy) * 0.65);
            if (d <= 0.62) {
              const band = Math.floor((d / 0.62) * wRings * 2);
              const tRing = (band % (wRings * 2)) / Math.max(1, wRings * 2 - 1);
              norm = (band & 1) ? 0.78 + tRing * 0.2 : 0.12 + tRing * 0.48;
            }
          }
        }
        state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
      } else if (patternId === "moroccan-zellige") {
        // Interlocking 8-point Khatam star & cross Islamic geometric tessellation
        const rep = Math.max(1, Number(getMathParam(patternId, "repeats")) || 2);
        const sharp = Number(getMathParam(patternId, "sharpness")) || 1.0;
        const bands = Number(getMathParam(patternId, "bands")) || 2.0;
        const u = (((nx * rep) % 1 + 1) % 1) * 2 - 1; // -1..1
        const v = (((ny * rep) % 1 + 1) % 1) * 2 - 1;
        // 8-fold dihedral symmetry fold
        const ax = Math.abs(u);
        const ay = Math.abs(v);
        const dMax = Math.max(ax, ay);
        const dRot = (ax + ay) * 0.70710678;
        // Khatam 8-point star = union of axis-aligned square & 45-deg rotated square
        const starDist = Math.min(dMax, dRot) * sharp;
        const outerCross = Math.max(dMax, dRot);
        const strap = Math.abs(((starDist * bands * 2.2) % 1) - 0.5) * 2;
        let norm;
        if (starDist < 0.42) {
          norm = strap > 0.78 ? 0.94 : 0.58 + (1 - starDist / 0.42) * 0.28;
        } else if (outerCross > 0.96) {
          norm = 0.85;
        } else {
          norm = strap > 0.8 ? 0.88 : 0.12 + ((starDist - 0.42) / 0.6) * 0.35;
        }
        state.manualCells.set(key, { t: 0, a: pickGrad(Math.max(0, Math.min(1, norm))), b: -1 });
      } else if (patternId === "bauhaus-grid") {
        // Modernist Bauhaus module grid: quarter-circles, diagonals, split bars & Albers squares
        const mods = Math.max(2, Math.round(Number(getMathParam(patternId, "modules")) || 4));
        const seed = Math.round(Number(getMathParam(patternId, "seed")) || 5);
        const gx = nx * mods;
        const gy = ny * mods;
        const mx = Math.floor(gx);
        const my = Math.floor(gy);
        const lx = gx - mx; // 0..1 inside module
        const ly = gy - my;
        const h1 = hash2(mx, my, seed);
        const h2 = hash2(mx + 19, my + 37, seed);
        const h3 = hash2(mx + 53, my + 11, seed);
        const shapeType = Math.floor(h1 * 5); // 0: quarter-circle, 1: half-circle, 2: nested Albers, 3: diagonal split, 4: full circle
        const cA = lumOrder[Math.floor(h2 * K) % K];
        const cB = lumOrder[(Math.floor(h2 * K) + 1 + Math.floor(h3 * Math.max(1, K - 1))) % K];
        let inShape = false;
        if (shapeType === 0) {
          const corner = Math.floor(h3 * 4);
          const cx = corner === 1 || corner === 2 ? 1 : 0;
          const cy = corner >= 2 ? 1 : 0;
          inShape = Math.hypot(lx - cx, ly - cy) <= 1.0;
        } else if (shapeType === 1) {
          inShape = h3 < 0.5 ? Math.hypot(lx - 0.5, ly) <= 0.5 : Math.hypot(lx, ly - 0.5) <= 0.5;
        } else if (shapeType === 2) {
          inShape = Math.abs(lx - 0.5) < 0.27 && Math.abs(ly - 0.5) < 0.27;
        } else if (shapeType === 3) {
          inShape = h3 < 0.5 ? lx + ly < 1.0 : lx > ly;
        } else {
          inShape = Math.hypot(lx - 0.5, ly - 0.5) <= 0.42;
        }
        state.manualCells.set(key, { t: 0, a: inShape ? cA : cB, b: -1 });
      } else if (patternId === "stained-glass") {
        // Cathedral Stained Glass / Rose Window: darkest swatch = wrought-iron/lead cames framing jewel-toned glass
        const sgStyle = String(getMathParam(patternId, "style") || "rose");
        const petals = Math.max(6, Math.min(16, Math.round(Number(getMathParam(patternId, "petals")) || 12)));
        const tiers = Math.max(2, Math.min(5, Math.round(Number(getMathParam(patternId, "rings")) || 3)));
        const leadMul = clampNumber(Number(getMathParam(patternId, "lead")), 0.5, 2.0, 1.0);

        const leadIdx = lumOrder[0];
        const jewelPool = K >= 2 ? lumOrder.slice(1) : [lumOrder[0]];
        const pickJewel = (idx) => jewelPool[((Math.floor(idx) % jewelPool.length) + jewelPool.length) % jewelPool.length];
        // Scale lead width cleanly so dark cames stay crisp 1-cell lines without swallowing jewel panes
        const minGrid = Math.max(8, Math.min(cols, rows));
        const leadW = Math.max(0.014, (0.76 / minGrid) * leadMul);

        let isLead = false;
        let paneIdx = pickJewel(0);

        if (sgStyle === "lancet") {
          // Gothic Cathedral Lancet Arches with diamond quarry glass & upper trefoil rose crowns
          const bays = Math.max(2, Math.min(5, Math.round(petals / 3.2)));
          const gx = ((nx * bays) % 1 + 1) % 1;
          const bayId = Math.floor(nx * bays);
          const lx = (gx - 0.5) * 2; // -1..1 inside lancet bay
          const archSpringY = 0.36;
          // Pointed Gothic arch curve: two circular arcs centered at (±0.5, archSpringY) with radius 1.5
          const archCenterDist = Math.hypot(Math.abs(lx) + 0.45, (ny - archSpringY) * 1.45);
          const archLimit = 1.42;
          const inArch = ny >= archSpringY ? Math.abs(lx) <= 0.96 : archCenterDist <= archLimit;

          // Outer mullion frame & pointed arch tracery
          const onOuterMullion = Math.abs(Math.abs(lx) - 0.96) < leadW * 1.8 && ny >= archSpringY;
          const onArchRim = ny < archSpringY && Math.abs(archCenterDist - archLimit) < leadW * 2.1;

          if (!inArch && !onArchRim) {
            // Spandrel stone / upper oculus rose tucked above the pointed lancet peaks
            const spX = Math.abs(lx);
            const spD = Math.hypot(spX - 0.95, (ny - 0.14) * 1.4);
            if (spD < 0.24) {
              isLead = Math.abs(spD - 0.21) < leadW * 1.6;
              paneIdx = pickJewel(jewelPool.length - 1);
            } else {
              isLead = true;
            }
          } else if (onOuterMullion || onArchRim) {
            isLead = true;
          } else {
            // Inside the lancet window: glowing rose crown at top, diamond quarries + horizontal medallions below
            const crownD = Math.hypot(lx, (ny - 0.27) * 1.65);
            if (ny < 0.42 && crownD <= 0.46) {
              const cAng = Math.atan2((ny - 0.27) * 1.65, lx);
              const cSector = (Math.PI * 2) / 6;
              const cEdge = Math.min(((cAng % cSector) + cSector) % cSector, cSector - (((cAng % cSector) + cSector) % cSector));
              isLead = Math.abs(crownD - 0.44) < leadW * 1.7 || Math.abs(crownD - 0.18) < leadW * 1.5 || (crownD > 0.18 && cEdge * crownD < leadW * 1.1);
              const spokeId = Math.floor((((cAng + Math.PI) / (Math.PI * 2)) * 6));
              paneIdx = crownD < 0.18 ? pickJewel(jewelPool.length - 1) : pickJewel(spokeId + bayId);
            } else {
              // Diamond quarry lead lattice + horizontal tier bars
              const qScale = tiers * 1.6;
              const u = (lx * 0.5 + ny) * qScale;
              const v = (lx * 0.5 - ny) * qScale;
              const fu = Math.abs(((u % 1) + 1) % 1 - 0.5);
              const fv = Math.abs(((v % 1) + 1) % 1 - 0.5);
              const qEdge = Math.min(0.5 - fu, 0.5 - fv);
              const tierBar = Math.abs((((ny - archSpringY) * tiers) % 1 + 1) % 1 - 0.5) > 0.465;
              isLead = qEdge < leadW * qScale * 0.72 || tierBar;
              const qId = Math.floor(u) + Math.floor(v) * 2 + bayId;
              const isBorderStripe = Math.abs(lx) > 0.72;
              paneIdx = isBorderStripe ? pickJewel(bayId + tiers) : pickJewel(qId);
            }
          }
        } else if (sgStyle === "tracery") {
          // Repeating Gothic Quatrefoil Medallions over Diamond Quarry Stained Glass
          const reps = Math.max(1, Math.min(4, Math.round(petals / 4)));
          const gx = (((nx * reps) % 1) + 1) % 1;
          const gy = (((ny * reps) % 1) + 1) % 1;
          const bx = Math.floor(nx * reps);
          const by = Math.floor(ny * reps);
          const lx = (gx - 0.5) * 2;
          const ly = (gy - 0.5) * 2;
          // 4-lobed quatrefoil signed distance (union of 4 circles at (±0.42, 0) and (0, ±0.42))
          const dLobe = Math.min(
            Math.hypot(lx - 0.38, ly) - 0.42,
            Math.hypot(lx + 0.38, ly) - 0.42,
            Math.hypot(lx, ly - 0.38) - 0.42,
            Math.hypot(lx, ly + 0.38) - 0.42
          );
          const dCenter = Math.hypot(lx, ly);
          const qLead = leadW * reps * 1.45;
          if (Math.abs(dLobe) < qLead || Math.abs(dCenter - 0.24) < qLead * 0.9) {
            isLead = true;
          } else if (dCenter < 0.24) {
            paneIdx = pickJewel(jewelPool.length - 1);
          } else if (dLobe < 0) {
            // Inside the 4 clover petals
            const lobeId = Math.abs(lx) > Math.abs(ly) ? (lx > 0 ? 0 : 2) : (ly > 0 ? 1 : 3);
            if (Math.abs(Math.abs(lx) - Math.abs(ly)) < qLead * 0.9) isLead = true;
            paneIdx = pickJewel(lobeId + bx + by);
          } else {
            // Diamond quarry field framing the quatrefoils
            const u = (lx + ly) * tiers * 0.5;
            const v = (lx - ly) * tiers * 0.5;
            const fu = Math.abs(((u % 1) + 1) % 1 - 0.5);
            const fv = Math.abs(((v % 1) + 1) % 1 - 0.5);
            isLead = Math.min(0.5 - fu, 0.5 - fv) < qLead * tiers * 0.24;
            paneIdx = pickJewel(Math.floor(u) + Math.floor(v) + bx + by + 1);
          }
        } else {
          // Default "rose": Iconic Gothic Cathedral Rose Window (Notre-Dame / Chartres radial tracery)
          const dx = (nx - 0.5) * 2;
          const dy = (ny - 0.5) * 2;
          const rad = Math.hypot(dx, dy);
          const theta = Math.atan2(dy, dx);
          const outerR = 0.92;
          const oculusR = 0.22;

          if (rad > outerR + leadW * 1.5) {
            // Gothic corner spandrels: dark stone lead with glowing corner mini-rosettes
            const cDx = Math.abs(dx) - 0.78;
            const cDy = Math.abs(dy) - 0.78;
            const spR = Math.hypot(cDx, cDy);
            if (spR < 0.16) {
              isLead = Math.abs(spR - 0.13) < leadW * 1.3;
              paneIdx = pickJewel(jewelPool.length - 1);
            } else {
              isLead = true;
            }
          } else if (Math.abs(rad - outerR) <= leadW * 1.5 || Math.abs(rad - oculusR) <= leadW * 1.35) {
            isLead = true;
          } else if (rad < oculusR) {
            // Central luminous oculus rosette
            const innerSpoke = Math.floor(((theta + Math.PI) / (Math.PI * 2)) * 6);
            isLead = rad < 0.065 && K >= 3 ? false : Math.abs(rad - 0.08) < leadW * 0.85;
            paneIdx = rad < 0.08 ? pickJewel(jewelPool.length - 1) : pickJewel(innerSpoke + Math.floor(jewelPool.length / 2));
          } else {
            // Concentric Gothic tracery tiers with pointed trefoil petal arches
            const ringSpan = (outerR - oculusR) / tiers;
            const relR = rad - oculusR;
            const ringIdx = Math.min(tiers - 1, Math.floor(relR / ringSpan));
            const localR = (relR - ringIdx * ringSpan) / ringSpan; // 0..1 inside tier

            // Outer tiers double petal count like Chartres & Notre-Dame rose windows!
            const ringPetals = ringIdx >= 1 && tiers >= 3 ? petals : Math.max(6, Math.round(petals / 2) * 2);
            const sector = (Math.PI * 2) / ringPetals;
            const normA = ((theta + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
            const spokeIdx = Math.floor(normA / sector);
            const localA = (normA - spokeIdx * sector) / sector; // 0..1 inside petal wedge
            const centeredA = Math.abs(localA - 0.5) * 2; // 0 at petal center, 1 at spoke rib

            // Pointed Gothic petal arch near the outer edge of each tier
            const archR = 1.0 - 0.22 * Math.pow(centeredA, 1.7);
            const arcDistToRib = (1 - centeredA) * (sector * 0.5) * rad;
            const onSpokeRib = arcDistToRib < leadW * 0.72;
            const onRingArc = Math.abs(localR - archR) * ringSpan < leadW * 0.85 || (ringIdx > 0 && localR * ringSpan < leadW * 0.65);

            if (onSpokeRib || onRingArc) {
              isLead = true;
            } else {
              // Luminous jewel-toned pane rhythm: alternating ruby/cobalt/amber/emerald across spokes & tiers
              const isArchTip = localR > archR;
              paneIdx = isArchTip
                ? pickJewel(jewelPool.length - 1)
                : pickJewel(spokeIdx + ringIdx * 2 + (centeredA < 0.35 && localR > 0.35 && localR < 0.72 ? 1 : 0));
            }
          }
        }

        state.manualCells.set(key, { t: 0, a: isLead ? leadIdx : paneIdx, b: -1 });
      } else if (patternId === "mondrian") {
        const mx = (((Math.floor((nx + 0.5) * cols) % mondW) + mondW) % mondW);
        const my = (((Math.floor((ny + 0.5) * rows) % mondH) + mondH) % mondH);
        const pIdx = mondrianGrid ? mondrianGrid[my * mondW + mx] : lumOrder[K - 1];
        state.manualCells.set(key, { t: 0, a: pIdx, b: -1 });
      } else if (patternId === "gees-bend") {
        // Gee's Bend / Improv Piecing: hand-cut wonky housetops, strip patchwork, corduroy columns & floating slabs
        const gbStyle = String(getMathParam(patternId, "style") || "housetop");
        const bCount = Math.max(1, Math.min(5, Math.round(Number(getMathParam(patternId, "blocks")) || 2)));
        const wonk = clampNumber(Number(getMathParam(patternId, "wonk")), 0, 1.2, 0.6);
        const stripCnt = Math.max(2, Math.min(8, Math.round(Number(getMathParam(patternId, "strips")) || 4)));
        const gbSeed = Math.round(Number(getMathParam(patternId, "seed")) || 9);

        // Organic hand-sewn seam wave so borders between blocks gently drift instead of mechanical ruler lines
        const warpX = nx + wonk * 0.055 * Math.sin(ny * Math.PI * 2.3 + gbSeed * 1.1);
        const warpY = ny + wonk * 0.055 * Math.cos(nx * Math.PI * 2.1 - gbSeed * 0.7);
        const gx = warpX * bCount;
        const gy = warpY * bCount;
        const bx = Math.floor(gx);
        const by = Math.floor(gy);
        const lx = gx - bx; // 0..1 inside improv block
        const ly = gy - by;
        const bHash = hash2(bx, by, gbSeed);
        const tilt = (hash2(bx + 13, by + 29, gbSeed) - 0.5) * 0.34 * wonk;
        const tx = (lx - 0.5) * Math.cos(tilt) - (ly - 0.5) * Math.sin(tilt) + 0.5;
        const ty = (lx - 0.5) * Math.sin(tilt) + (ly - 0.5) * Math.cos(tilt) + 0.5;

        let pIdx = lumOrder[0];
        if (gbStyle === "housetop") {
          // Off-center drifting Housetop / Bento medallion with asymmetric hand-cut log widths
          const hearthX = 0.5 + (hash2(bx + 3, by + 7, gbSeed) - 0.5) * 0.34 * wonk;
          const hearthY = 0.5 + (hash2(bx + 17, by + 41, gbSeed) - 0.5) * 0.34 * wonk;
          const scaleL = 0.78 + hash2(bx + 5, by, gbSeed) * 0.45 * wonk;
          const scaleR = 0.78 + hash2(bx + 11, by, gbSeed) * 0.45 * wonk;
          const scaleT = 0.78 + hash2(bx, by + 19, gbSeed) * 0.45 * wonk;
          const scaleB = 0.78 + hash2(bx, by + 23, gbSeed) * 0.45 * wonk;
          const dLeft = tx < hearthX ? ((hearthX - tx) / Math.max(0.15, hearthX)) * scaleL : 0;
          const dRight = tx >= hearthX ? ((tx - hearthX) / Math.max(0.15, 1 - hearthX)) * scaleR : 0;
          const dTop = ty < hearthY ? ((hearthY - ty) / Math.max(0.15, hearthY)) * scaleT : 0;
          const dBot = ty >= hearthY ? ((ty - hearthY) / Math.max(0.15, 1 - hearthY)) * scaleB : 0;
          const ringDist = Math.max(dLeft, dRight, dTop, dBot);
          const ringIdx = Math.floor(ringDist * stripCnt);
          const quadTone = tx + ty > hearthX + hearthY ? 0 : Math.max(1, Math.floor(K / 2));
          pIdx = lumOrder[(ringIdx * 2 + quadTone + Math.floor(bHash * K)) % K];
        } else if (gbStyle === "corduroy") {
          // Tall undulating work-clothes strip columns cut by irregular horizontal piecing seams
          const colTarget = bCount * stripCnt;
          const colPos = warpX * colTarget + wonk * 0.32 * Math.sin(ny * Math.PI * 3.1 + gbSeed);
          const colId = Math.floor(colPos);
          const segFreq = 1.5 + hash2(colId, 3, gbSeed) * 3.5;
          const segPos = ny * segFreq + hash2(colId, 11, gbSeed) * 2.0 + (tx - lx) * 0.8;
          const segId = Math.floor(segPos);
          pIdx = lumOrder[Math.floor(hash2(colId * 7 + 3, segId * 13 + 5, gbSeed) * K) % K];
        } else if (gbStyle === "slabs") {
          // Floating asymmetric color slabs set in wide calm linen/indigo sashing grounds
          const ground = lumOrder[K - 1];
          const cx0 = 0.22 + hash2(bx, by, gbSeed + 3) * 0.16;
          const cx1 = 0.68 + hash2(bx, by, gbSeed + 9) * 0.2;
          const cy0 = 0.18 + hash2(bx, by, gbSeed + 15) * 0.18;
          const cy1 = 0.66 + hash2(bx, by, gbSeed + 21) * 0.22;
          if (tx >= cx0 && tx <= cx1 && ty >= cy0 && ty <= cy1) {
            const innerSplit = 0.35 + hash2(bx + 2, by + 4, gbSeed) * 0.35;
            const slabIdx = (bHash > 0.5 ? ty < cy0 + (cy1 - cy0) * innerSplit : tx < cx0 + (cx1 - cx0) * innerSplit) ? 0 : 1;
            pIdx = lumOrder[Math.floor(hash2(bx * 5 + slabIdx, by * 7 + slabIdx, gbSeed + 31) * Math.max(1, K - 1))];
          } else {
            pIdx = ground;
          }
        } else {
          // "patchwork": Alternating horizontal & vertical hand-cut variable-width strip blocks
          const isVertical = ((bx + by + Math.floor(bHash * 3)) & 1) === 0;
          const coord = isVertical ? tx : ty;
          // Non-uniform cumulative strip widths via smooth warp
          const warpedCoord = coord + 0.14 * wonk * Math.sin(coord * Math.PI * 2 + bHash * 6.28);
          const sIdx = Math.floor(Math.max(0, warpedCoord) * stripCnt);
          pIdx = lumOrder[Math.floor(hash2(bx * 11 + sIdx, by * 17 + (isVertical ? 1 : 2), gbSeed) * K) % K];
        }
        state.manualCells.set(key, { t: 0, a: pIdx, b: -1 });
      } else if (patternId === "op-art") {
        // 1960s Op Art Illusions (Vasarely Vega 3D Sphere, Bridget Riley Folded Squares, Blaze Vortex & Wave Ribbons)
        const opStyle = String(getMathParam(patternId, "style") || "vega");
        const freq = Math.max(3, Math.min(14, Number(getMathParam(patternId, "freq")) || 7));
        const warp = clampNumber(Number(getMathParam(patternId, "warp")), 0.2, 1.6, 1.0);
        const duotone = String(getMathParam(patternId, "tone") || "full") === "duotone";

        let pIdx = lumOrder[0];
        if (opStyle === "vega") {
          // Victor Vasarely "Vega" 3D bulging hemisphere lens over a checkerboard lattice
          const dx = (nx - 0.5) * 2;
          const dy = (ny - 0.5) * 2;
          const r = Math.hypot(dx, dy);
          const sphereR = 0.78;
          let ux = dx;
          let uy = dy;
          let shade = 0.5;
          if (r < sphereR) {
            const rn = r / sphereR;
            const z = Math.sqrt(Math.max(0, 1 - rn * rn));
            // Spherical fisheye magnification pulls grid lines outward over the dome!
            const lens = 1 / (1 + z * 0.85 * warp);
            ux = dx * lens;
            uy = dy * lens;
            // Directional top-left 3D sphere lighting
            shade = Math.max(0, Math.min(1, 0.35 + z * 0.5 + (-dx * 0.22 - dy * 0.22)));
          } else {
            shade = 0.28;
          }
          const gx = Math.floor((ux + 2) * freq * 0.5);
          const gy = Math.floor((uy + 2) * freq * 0.5);
          const checker = (gx + gy) & 1;
          if (duotone || K <= 2) {
            pIdx = checker ? lumOrder[K - 1] : lumOrder[0];
          } else if (r < sphereR) {
            pIdx = checker
              ? pickGrad(Math.min(0.99, 0.58 + shade * 0.42))
              : pickGrad(Math.max(0.02, shade * 0.42));
          } else {
            pIdx = checker ? lumOrder[Math.max(1, K - 2)] : lumOrder[0];
          }
        } else if (opStyle === "riley") {
          // Bridget Riley "Movement in Squares" — progressive horizontal compression into a spatial fold!
          const creaseX = 0.62;
          const distFromCrease = nx - creaseX;
          // Nonlinear power curve compresses column widths tightly near creaseX
          const sign = distFromCrease < 0 ? -1 : 1;
          const absD = Math.abs(distFromCrease) / (sign < 0 ? creaseX : 1 - creaseX);
          const compressed = sign * Math.pow(absD, Math.max(0.3, 1 / (1 + warp * 0.95)));
          const colIdx = Math.floor((compressed + 2) * freq);
          const rowIdx = Math.floor(ny * freq * 1.4);
          const checker = (colIdx + rowIdx) & 1;
          if (duotone || K <= 2) {
            pIdx = checker ? lumOrder[K - 1] : lumOrder[0];
          } else {
            // Subtle crease shadow deepens the 3D spatial fold!
            const foldLight = 0.25 + 0.75 * Math.pow(absD, 0.55);
            pIdx = checker ? pickGrad(Math.min(0.99, 0.48 + foldLight * 0.52)) : pickGrad(foldLight * 0.28);
          }
        } else if (opStyle === "blaze") {
          // Bridget Riley "Blaze" eccentric serrated rotational vortex
          const baseDx = (nx - 0.5) * 2;
          const baseDy = (ny - 0.5) * 2;
          const r0 = Math.hypot(baseDx, baseDy);
          // Slight eccentric center drift per ring creates kinetic spinning illusion!
          const ringF = r0 * freq;
          const ringIdx = Math.floor(ringF);
          const eccX = baseDx + 0.08 * warp * Math.cos(ringIdx * 0.9);
          const eccY = baseDy + 0.08 * warp * Math.sin(ringIdx * 0.9);
          const theta = Math.atan2(eccY, eccX);
          const zig = (ringIdx & 1 ? 1 : -1) * (ringF - ringIdx) * 0.45 * warp;
          const spoke = Math.floor(((theta / (Math.PI * 2) + zig + 4) * (freq * 2))) & 1;
          pIdx = duotone || K <= 2
            ? (spoke ? lumOrder[K - 1] : lumOrder[0])
            : spoke
              ? pickGrad(Math.min(0.99, 0.55 + (1 - Math.min(1, r0)) * 0.45))
              : pickGrad(Math.min(0.42, r0 * 0.35));
        } else {
          // "ribbons": Undulating sinusoidal Op-Art ribbons
          const wave = Math.sin(nx * Math.PI * 2 * 1.5) * 0.18 * warp + Math.cos(ny * Math.PI * 2) * 0.1 * warp;
          const stripeF = (ny + wave + 2) * freq * 1.5;
          const sIdx = Math.floor(stripeF) & 1;
          const crest = 0.5 + 0.5 * Math.cos(nx * Math.PI * 3);
          pIdx = duotone || K <= 2
            ? (sIdx ? lumOrder[K - 1] : lumOrder[0])
            : sIdx
              ? pickGrad(0.55 + crest * 0.44)
              : pickGrad(crest * 0.38);
        }
        state.manualCells.set(key, { t: 0, a: pIdx, b: -1 });
      } else if (patternId === "hst-blocks") {
        // Native HST Classic Quilt Blocks (Storm at Sea, Pinwheel Galaxy, Flying Geese Swarms, Mariner's Compass)
        const blkType = String(getMathParam(patternId, "block") || "storm-at-sea");
        const rep = Math.max(1, Math.min(6, Math.round(Number(getMathParam(patternId, "repeat")) || 3)));
        const flow = String(getMathParam(patternId, "flow") || "radial");
        const bSeed = Math.round(Number(getMathParam(patternId, "seed")) || 3);

        const pickBlockPair = (bx, by) => {
          const lightBg = lumOrder[K - 1];
          const midLight = lumOrder[Math.max(0, K - 2)];
          let darkFg = lumOrder[0];
          let accentFg = lumOrder[Math.min(K - 1, Math.max(0, Math.floor(K * 0.38)))];
          if (K >= 3) {
            if (flow === "radial") {
              const dist = Math.hypot((bx + 0.5) / rep - 0.5, (by + 0.5) / rep - 0.5) * 1.42;
              const poolLen = Math.max(1, K - 1);
              const idx1 = Math.min(poolLen - 1, Math.floor(Math.min(0.999, dist) * poolLen));
              const idx2 = (idx1 + 1) % poolLen;
              darkFg = lumOrder[idx1];
              accentFg = lumOrder[idx2];
            } else if (flow === "checker") {
              const odd = (bx + by) & 1;
              darkFg = odd ? lumOrder[Math.min(K - 2, 1)] : lumOrder[0];
              accentFg = odd ? lumOrder[0] : lumOrder[Math.min(K - 2, Math.floor(K * 0.45))];
            } else {
              const h = hash2(bx, by, bSeed);
              const poolLen = Math.max(1, K - 1);
              darkFg = lumOrder[Math.floor(h * poolLen)];
              accentFg = lumOrder[(Math.floor(h * poolLen) + 1) % poolLen];
            }
          }
          return { darkFg, accentFg, lightBg, midLight };
        };

        let outCell = { t: 0, a: lumOrder[0], b: -1 };

        if (blkType === "pinwheel") {
          // Each Pinwheel block is a 2x2 HST module; tile `rep * 2` modules across the grid
          const modSpan = Math.max(2, rep * 2);
          const gx = Math.floor(((nx % 1 + 1) % 1) * modSpan * 2);
          const gy = Math.floor(((ny % 1 + 1) % 1) * modSpan * 2);
          const bx = Math.floor(gx / 2);
          const by = Math.floor(gy / 2);
          const mc = gx & 1;
          const mr = gy & 1;
          const { darkFg, accentFg, lightBg } = pickBlockPair(bx % rep, by % rep);
          const fg = (bx + by) & 1 ? accentFg : darkFg;
          const spinCCW = ((bx + by) & 1) === 1;
          const c1 = spinCCW ? lightBg : fg;
          const c2 = spinCCW ? fg : lightBg;
          // Exact 4-blade pinwheel around (1,1): '\' at (0,0)/(1,1), '/' at (1,0)/(0,1)
          if (mc === 0 && mr === 0) outCell = { t: 2, a: c2, b: c1 };
          else if (mc === 1 && mr === 0) outCell = { t: 1, a: c2, b: c1 };
          else if (mc === 1 && mr === 1) outCell = { t: 2, a: c1, b: c2 };
          else outCell = { t: 1, a: c1, b: c2 };
        } else if (blkType === "flying-geese") {
          // Alternating vertical columns of 2x1 Flying Geese flocks (▲ upward & ▼ downward)
          const flockCols = Math.max(2, rep * 2);
          const gooseRows = Math.max(4, rep * 4);
          const gx = Math.floor(((nx % 1 + 1) % 1) * flockCols * 2);
          const gy = Math.floor(((ny % 1 + 1) % 1) * gooseRows);
          const flockIdx = Math.floor(gx / 2);
          const mc = gx & 1; // 0 = left wing, 1 = right wing
          const { darkFg, accentFg, lightBg } = pickBlockPair(flockIdx % rep, Math.floor((gy / gooseRows) * rep));
          const goose = (gy + flockIdx) % 2 === 0 ? darkFg : accentFg;
          const pointUp = (flockIdx & 1) === 0;
          if (pointUp) {
            // ▲ Goose: mc=0 '/' (TL=sky, BR=goose), mc=1 '\' (BL=goose, TR=sky)
            outCell = mc === 0 ? { t: 1, a: lightBg, b: goose } : { t: 2, a: goose, b: lightBg };
          } else {
            // ▼ Goose: mc=0 '\' (BL=sky, TR=goose), mc=1 '/' (TL=goose, BR=sky)
            outCell = mc === 0 ? { t: 2, a: lightBg, b: goose } : { t: 1, a: goose, b: lightBg };
          }
        } else if (blkType === "compass") {
          // Mariner's Compass 8- & 16-point radiating HST star medallion
          const gx = ((nx * rep) % 1 + 1) % 1;
          const gy = ((ny * rep) % 1 + 1) % 1;
          const bx = Math.floor(nx * rep);
          const by = Math.floor(ny * rep);
          const { darkFg, accentFg, lightBg, midLight } = pickBlockPair(bx, by);
          const dx = (gx - 0.5) * 2;
          const dy = (gy - 0.5) * 2;
          const rad = Math.hypot(dx, dy);
          const theta = Math.atan2(dy, dx);
          const sameSign = (dx >= 0) === (dy >= 0);
          const diag = sameSign ? 2 : 1; // Mirrors cleanly across all 4 quadrants
          if (rad < 0.18) {
            outCell = { t: 0, a: accentFg, b: -1 };
          } else if (rad <= 0.96) {
            const pts = rad < 0.52 ? 8 : 16;
            const sector = (Math.PI * 2) / pts;
            let la = ((theta % sector) + sector) % sector;
            if (la > sector * 0.5) la = sector - la;
            const rayDist = rad * (Math.cos(la) + Math.sin(la) * (pts === 8 ? 1.55 : 2.1));
            if (rayDist < 0.92) {
              const isEdge = rayDist > 0.72;
              const rayCol = pts === 8 ? darkFg : accentFg;
              if (isEdge && isSquareGrid) {
                const swap = dy < 0;
                outCell = { t: diag, a: swap ? lightBg : rayCol, b: swap ? rayCol : lightBg };
              } else {
                outCell = { t: 0, a: rayCol, b: -1 };
              }
            } else {
              outCell = { t: 0, a: rad < 0.56 ? midLight : lightBg, b: -1 };
            }
          } else {
            outCell = { t: 0, a: lightBg, b: -1 };
          }
        } else {
          // Default "storm-at-sea": Authentic traditional 1:2 Storm at Sea (Uneven 9-Patch:
          // Large 2×2 Economy Square-in-a-Square + Small 1×1 Square-in-a-Square + 2×1 & 1×2 Diamond-in-a-Rectangle wave bars)
          const halfDx = 0.5 / (Math.max(1, cols) * tScale);
          const halfDy = 0.5 / (Math.max(1, rows) * tScale);
          const evalStormAtSea = (sx, sy) => {
            // Center the 1:2 uneven 9-patch cleanly so Large & Small squares frame the quilt symmetrically
            const tx = sx * rep + 1 / 6;
            const ty = sy * rep + 1 / 6;
            const bx = Math.floor(tx);
            const by = Math.floor(ty);
            const u = (((tx % 1) + 1) % 1) * 3.0; // [0..3): [0..2) large unit, [2..3) small unit (exact 2:1 ratio)
            const v = (((ty % 1) + 1) % 1) * 3.0;
            // Compute color flow from each individual sub-unit's own center for true 4-way quilt symmetry
            const subCx = bx + (u < 2.0 ? 1 / 3 : 5 / 6) - 1 / 6;
            const subCy = by + (v < 2.0 ? 1 / 3 : 5 / 6) - 1 / 6;
            const { darkFg, accentFg, lightBg, midLight } = pickBlockPair(
              Math.max(0, Math.min(rep - 1, Math.floor(subCx))),
              Math.max(0, Math.min(rep - 1, Math.floor(subCy)))
            );
            if (u < 2.0 && v < 2.0) {
              // 2×2 Large Square-in-a-Square (Economy Block)
              const dDia = Math.abs(u - 1.0) + Math.abs(v - 1.0);
              const dSq = Math.max(Math.abs(u - 1.0), Math.abs(v - 1.0));
              if (dDia > 1.0) return lightBg;
              if (dSq <= 0.5) return dDia <= 0.5 ? accentFg : midLight;
              return darkFg;
            }
            if (u >= 2.0 && v >= 2.0) {
              // 1×1 Small Square-in-a-Square corner junction
              const dDia = Math.abs(u - 2.5) + Math.abs(v - 2.5);
              const dSq = Math.max(Math.abs(u - 2.5), Math.abs(v - 2.5));
              if (dDia > 0.5) return lightBg;
              if (dSq <= 0.25) return accentFg;
              return darkFg;
            }
            if (u < 2.0 && v >= 2.0) {
              // 2×1 Horizontal Diamond-in-a-Rectangle (26.57° wave illusion bar!)
              return Math.abs(u - 1.0) + Math.abs(v - 2.5) * 2.0 <= 1.0 ? darkFg : lightBg;
            }
            // 1×2 Vertical Diamond-in-a-Rectangle (63.43° wave illusion bar!)
            return Math.abs(u - 2.5) * 2.0 + Math.abs(v - 1.0) <= 1.0 ? darkFg : lightBg;
          };

          // 4×4 sub-cell sampling fits exact 45° HSTs along every Economy & 1:2 Diamond-in-a-Rectangle edge
          const countMap = (arr) => {
            let bestVal = arr[0];
            let bestCnt = 0;
            for (let i = 0; i < arr.length; i++) {
              const v = arr[i];
              let cnt = 0;
              for (let j = 0; j < arr.length; j++) if (arr[j] === v) cnt++;
              if (cnt > bestCnt) {
                bestCnt = cnt;
                bestVal = v;
              }
            }
            return [bestVal, bestCnt];
          };

          const allS = [];
          const tlS = [];
          const brS = [];
          const blS = [];
          const trS = [];
          for (let sy = 0; sy < 4; sy++) {
            const fy = (sy + 0.5) / 4;
            const dyLocal = (fy - 0.5) * 2 * halfDy;
            for (let sx = 0; sx < 4; sx++) {
              const fx = (sx + 0.5) / 4;
              const dxLocal = (fx - 0.5) * 2 * halfDx;
              const rx = nx + dxLocal * cosR - dyLocal * sinR;
              const ry = ny + dxLocal * sinR + dyLocal * cosR;
              const col = evalStormAtSea(rx, ry);
              allS.push(col);
              if (fx + fy < 1.0) tlS.push(col);
              else brS.push(col);
              if (fy > fx) blS.push(col);
              else trS.push(col);
            }
          }

          const [solidCol, solidHits] = countMap(allS);
          const [tlCol, tlHits] = countMap(tlS);
          const [brCol, brHits] = countMap(brS);
          const [blCol, blHits] = countMap(blS);
          const [trCol, trHits] = countMap(trS);
          const slashScore = tlCol !== brCol ? tlHits + brHits : 0;
          const backScore = blCol !== trCol ? blHits + trHits : 0;

          if (solidHits >= 15 || (slashScore < solidHits + 2 && backScore < solidHits + 2)) {
            outCell = { t: 0, a: solidCol, b: -1 };
          } else if (slashScore >= backScore) {
            outCell = { t: 1, a: tlCol, b: brCol };
          } else {
            outCell = { t: 2, a: blCol, b: trCol };
          }
        }

        if (!isSquareGrid || K < 2) {
          outCell = { t: 0, a: outCell.a, b: -1 };
        } else if (outCell.t !== 0) {
          placedNativeHsts = true;
        }
        state.manualCells.set(key, outCell);
      } else if (patternId === "kaleidoscope") {
        // N-fold dihedral mirror symmetry (D_n): fold angle into [0, PI/folds] mirrored wedge
        const folds = Math.max(4, Math.round(Number(getMathParam(patternId, "folds")) || 8));
        const detail = Math.max(1, Number(getMathParam(patternId, "detail")) || 3);
        const twist = Number(getMathParam(patternId, "twist")) || 0;
        const seed = Number(getMathParam(patternId, "seed")) || 4;
        const dx = nx - 0.5;
        const dy = ny - 0.5;
        const r = Math.hypot(dx, dy) * 2.0; // 0 at center, ~1.41 at corners
        let theta = Math.atan2(dy, dx) + r * twist;
        const sector = (Math.PI * 2) / folds;
        theta = ((theta % sector) + sector) % sector;
        if (theta > sector * 0.5) theta = sector - theta; // Mirror reflection!
        const wx = r * Math.cos(theta);
        const wy = r * Math.sin(theta);
        // Layered faceted kaleidoscope interference inside the mirrored wedge
        const f1 = Math.sin(wx * Math.PI * detail + seed * 1.13);
        const f2 = Math.cos(wy * Math.PI * (detail + 1.5) - seed * 0.77);
        const f3 = Math.sin((r * detail * 2.2 - theta * folds * 0.5) * Math.PI + seed * 0.51);
        const norm = (f1 * 0.4 + f2 * 0.35 + f3 * 0.25) * 0.5 + 0.5;
        state.manualCells.set(key, { t: 0, a: pickGrad(norm), b: -1 });
      } else if (patternId === "kaleidoscope-hst") {
        // 8-way dihedral symmetry (D_4) heirloom kaleidoscope star with diagonal HSTs
        const rings = Math.max(1, Number(getMathParam(patternId, "rings")) || 3);
        const seed = Math.max(1, Math.round(Number(getMathParam(patternId, "seed")) || 5));
        const dx = (nx - 0.5) * cols;
        const dy = (ny - 0.5) * rows;
        const ax = Math.abs(dx);
        const ay = Math.abs(dy);
        // Fold into fundamental octant (u >= v >= 0) for crisp 8-way mirror symmetry
        const u = Math.max(ax, ay) / Math.max(1, Math.max(cols, rows) * 0.5);
        const v = Math.min(ax, ay) / Math.max(1, Math.max(cols, rows) * 0.5);
        const octVal =
          Math.sin(u * Math.PI * rings + seed * 0.9) * 0.45 +
          Math.cos((u - v) * Math.PI * (rings + 1) + seed * 1.3) * 0.35 +
          Math.sin((u + v) * Math.PI * rings * 0.8 + seed * 0.4) * 0.2;
        const norm = octVal * 0.5 + 0.5;
        const pA = pickGrad(norm);
        const pB = pickGrad((norm + 0.38) % 1);
        if (isSquareGrid && K >= 2) {
          // Mirror HST diagonal across all 4 quadrants so star points radiate symmetrically
          const sameSign = (dx >= 0) === (dy >= 0);
          const diag = sameSign ? 2 : 1; // '\' in TL/BR quadrants, '/' in TR/BL quadrants
          const isHstBand = Math.floor((u + v) * (rings * 2 + 2) + seed) % 2 === 0;
          if (isHstBand && pA !== pB) {
            // Keep inner/outer halves consistently oriented across quadrants
            const swap = dy < 0;
            state.manualCells.set(key, { t: diag, a: swap ? pB : pA, b: swap ? pA : pB });
          } else {
            state.manualCells.set(key, { t: 0, a: pA, b: -1 });
          }
        } else {
          state.manualCells.set(key, { t: 0, a: pA, b: -1 });
        }
      } else if (patternId === "bargello-wave") {
        const freq = Number(getMathParam(patternId, "freq")) || 1.25;
        const amp = Number(getMathParam(patternId, "amp")) || 0.25;
        const repeat = Number(getMathParam(patternId, "repeat")) || 1.4;
        const wave = Math.sin(nx * Math.PI * 2 * freq) * amp + Math.cos(nx * Math.PI * 4 * freq) * (amp * 0.28);
        const band = ((ny + wave) * K * repeat + K * 10) % K;
        state.manualCells.set(key, { t: 0, a: lumOrder[Math.floor(band) % K], b: -1 });
      } else if (patternId === "fibonacci-spiral") {
        const arms = Math.max(2, Math.round(Number(getMathParam(patternId, "arms")) || 5));
        const twist = Number(getMathParam(patternId, "twist")) || 2.25;
        const dx = nx - 0.5;
        const dy = ny - 0.5;
        const rad = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const spiral = (angle / (Math.PI * 2) + 0.5) * arms + Math.log(rad + 0.04) * twist;
        const idx = Math.floor((spiral + 100) * (K / 2.2));
        state.manualCells.set(key, { t: 0, a: pickCycle(idx), b: -1 });
      } else if (patternId === "truchet") {
        const seed = Math.max(1, Math.round(Number(getMathParam(patternId, "seed")) || 3));
        const bands = Math.max(1, Math.round(Number(getMathParam(patternId, "bands")) || 1));
        const tc = Math.floor(nx * cols);
        const tr = Math.floor(ny * rows);
        const diag = (((tc ^ tr) + Math.floor((tc * seed + tr) / (seed + 1))) & 1) === 0 ? 1 : 2;
        const band = Math.abs(Math.floor(((nx + ny) * 0.5) * bands * Math.max(1, K - 1)));
        const pA = lumOrder[band % Math.max(1, K - 1)];
        const pB = lumOrder[K - 1 - (band % Math.max(1, K - 1))];
        if (isSquareGrid && K >= 2) {
          state.manualCells.set(key, { t: diag, a: pA, b: pB });
        } else {
          state.manualCells.set(key, { t: 0, a: diag === 1 ? pA : pB, b: -1 });
        }
      } else if (patternId === "log-cabin") {
        const ringW = Math.max(1, Math.round(Number(getMathParam(patternId, "ringWidth")) || 1));
        const dx = (nx - 0.5) * cols;
        const dy = (ny - 0.5) * rows;
        const ring = Math.floor(Math.max(Math.abs(dx), Math.abs(dy)) / ringW);
        const isLightHalf = dx + dy >= 0;
        const halfK = Math.max(1, Math.floor(K / 2));
        const palIdx = isLightHalf
          ? lumOrder[Math.min(K - 1, halfK + (ring % Math.max(1, K - halfK)))]
          : lumOrder[ring % halfK];
        state.manualCells.set(key, { t: 0, a: palIdx, b: -1 });
      } else if (patternId === "xor-mosaic") {
        const mod = Math.max(3, Math.round(Number(getMathParam(patternId, "mod")) || 9));
        const zoom = Math.max(1, Math.round(Number(getMathParam(patternId, "zoom")) || 1));
        const mirror = String(getMathParam(patternId, "mirror") || "quad");
        const ux = mirror === "quad" ? Math.floor(Math.abs((nx - 0.5) * cols) * zoom) : Math.abs(Math.floor(nx * cols * zoom));
        const uy = mirror === "quad" ? Math.floor(Math.abs((ny - 0.5) * rows) * zoom) : Math.abs(Math.floor(ny * rows * zoom));
        const v = (ux ^ uy) % mod;
        state.manualCells.set(key, { t: 0, a: pickGrad(v / Math.max(1, mod - 1)), b: -1 });
      } else if (patternId === "ulam-spiral") {
        const startInt = Math.max(1, Math.round(Number(getMathParam(patternId, "start")) || 1));
        const mode = String(getMathParam(patternId, "mode") || "primes");
        const dx = Math.round((nx - 0.5) * cols);
        const dy = Math.round((ny - 0.5) * rows);
        const val = ulamSpiralValue(dx, dy, startInt);
        let palIdx;
        if (mode === "divisors") {
          const divs = countDivisorsNum(val);
          palIdx = pickGrad(Math.min(1, (divs - 1) / 10));
        } else {
          palIdx = isPrimeNum(val)
            ? lumOrder[0]
            : lumOrder[Math.min(K - 1, 1 + (Math.max(Math.abs(dx), Math.abs(dy)) % Math.max(1, K - 1)))];
        }
        state.manualCells.set(key, { t: 0, a: palIdx, b: -1 });
      } else if (patternId === "hilbert") {
        const cycles = Number(getMathParam(patternId, "cycles")) || 1;
        const hwx = ((nx % 1) + 1) % 1;
        const hwy = ((ny % 1) + 1) % 1;
        const hx = Math.min(hilbertN - 1, Math.floor(hwx * hilbertN));
        const hy = Math.min(hilbertN - 1, Math.floor(hwy * hilbertN));
        const d = hilbertXy2d(hilbertN, hx, hy);
        const normD = ((d / Math.max(1, hilbertN * hilbertN - 1)) * cycles) % 1;
        state.manualCells.set(key, { t: 0, a: pickGrad(normD), b: -1 });
      } else if (patternId === "cellular-rule90") {
        const rr = Math.max(0, Math.min(caRows - 1, Math.floor(ny * rows)));
        const cc = ((Math.floor((nx + 0.5) * cols) % caCols) + caCols) % caCols;
        const alive = caGrid[rr][cc] === 1;
        const palIdx = alive ? lumOrder[Math.floor((rr / Math.max(1, caRows)) * Math.max(1, K - 1))] : lumOrder[K - 1];
        state.manualCells.set(key, { t: 0, a: palIdx, b: -1 });
      } else if (patternId === "game-of-life") {
        const lx = (((Math.floor(nx * lifeW) % lifeW) + lifeW) % lifeW);
        const ly = (((Math.floor(ny * lifeH) % lifeH) + lifeH) % lifeH);
        const heat = lifeHeatGrid ? lifeHeatGrid[ly * lifeW + lx] : 0;
        state.manualCells.set(key, { t: 0, a: pickGrad(Math.max(0, Math.min(1, heat))), b: -1 });
      } else if (patternId === "interference") {
        const freq = Number(getMathParam(patternId, "freq")) || 18;
        const spread = Number(getMathParam(patternId, "spread")) || 0.22;
        const d1 = Math.hypot(nx - (0.5 - spread), ny - (0.5 - spread * 0.7)) * freq;
        const d2 = Math.hypot(nx - (0.5 + spread), ny - (0.5 + spread * 0.7)) * freq;
        const wave = (Math.sin(d1) + Math.sin(d2)) * 0.25 + 0.5;
        state.manualCells.set(key, { t: 0, a: pickGrad(wave), b: -1 });
      } else if (patternId === "voronoi") {
        const vwx = ((nx % 1) + 1) % 1;
        const vwy = ((ny % 1) + 1) % 1;
        let bestD = Infinity;
        let bestPal = lumOrder[0];
        for (let s = 0; s < voronoiSeeds.length; s++) {
          const sd = voronoiSeeds[s];
          let ddx = Math.abs(vwx - sd.x);
          let ddy = Math.abs(vwy - sd.y);
          if (ddx > 0.5) ddx = 1 - ddx;
          if (ddy > 0.5) ddy = 1 - ddy;
          const d = ddx * ddx + ddy * ddy;
          if (d < bestD) {
            bestD = d;
            bestPal = sd.pal;
          }
        }
        state.manualCells.set(key, { t: 0, a: bestPal, b: -1 });
      }
    }

    if (placedNativeHsts) {
      ensureHstEnabledForTrianglePaint();
    }
    renderQuilt();
    if (record) {
      recordHistory(`Generated ${spec.label}`, coalesceKey);
    }
  }

  // --- Color-Wheel Harmony Math, Swatch Mapper & Shuffle Engine ---
  function hslToRgb(hDeg, sPct, lPct) {
    const h = (((hDeg % 360) + 360) % 360) / 360;
    const s = Math.max(0, Math.min(1, sPct / 100));
    const l = Math.max(0, Math.min(1, lPct / 100));
    if (s === 0) {
      const v = Math.round(l * 255);
      return [v, v, v];
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (t) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    return [Math.round(hue2rgb(h + 1 / 3) * 255), Math.round(hue2rgb(h) * 255), Math.round(hue2rgb(h - 1 / 3) * 255)];
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, Math.round(l * 100)];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    return [Math.round(h * 60) % 360, Math.round(s * 100), Math.round(l * 100)];
  }

  const HARMONY_RULES = [
    {
      id: "analogous",
      label: "Analogous",
      formula: "±16° · ±32°",
      getHueOffset: (i, K) => (K <= 1 ? 0 : ((i / (K - 1)) - 0.5) * 64),
    },
    {
      id: "complementary",
      label: "Complementary",
      formula: "0° · 180°",
      getHueOffset: (i) => [0, 10, 180, 190][i % 4],
    },
    {
      id: "split-comp",
      label: "Split-Complementary",
      formula: "0° · 150° · 210°",
      getHueOffset: (i) => [0, 150, 210][i % 3],
    },
    {
      id: "triadic",
      label: "Triadic",
      formula: "0° · 120° · 240°",
      getHueOffset: (i) => [0, 120, 240][i % 3],
    },
    {
      id: "tetradic",
      label: "Tetradic Square",
      formula: "0° · 90° · 180° · 270°",
      getHueOffset: (i) => [0, 90, 180, 270][i % 4],
    },
    {
      id: "golden",
      label: "Golden Angle φ",
      formula: "i × 137.508°",
      getHueOffset: (i) => (i * 137.507764) % 360,
    },
    {
      id: "double-comp",
      label: "Double-Complementary",
      formula: "0° · 30° · 180° · 210°",
      getHueOffset: (i) => [0, 30, 180, 210][i % 4],
    },
    {
      id: "monochrome",
      label: "Monochrome Value",
      formula: "±6° value ladder",
      getHueOffset: (i, K) => (K <= 1 ? 0 : ((i / (K - 1)) - 0.5) * 12),
    },
  ];

  const HARMONY_RULE_MAP = Object.fromEntries(HARMONY_RULES.map((r) => [r.id, r]));

  const HARMONY_LIBRARY_LABELS = {
    mixed: "Kona + Prints",
    kona: "Kona Solids",
    kaffe: "Kaffe Fassett",
    brandon: "Brandon Mably",
    pj: "Philip Jacobs",
    prints: "Designer Prints",
    pure: "Pure Math RGB",
  };

  function getPrintPoolForLibrary(library) {
    if (library === "kaffe") return KAFFE_FASSETT_FABRICS;
    if (library === "brandon") return BRANDON_MABLY_FABRICS;
    if (library === "pj") return PHILIP_JACOBS_FABRICS;
    return [...KAFFE_FASSETT_FABRICS, ...BRANDON_MABLY_FABRICS, ...PHILIP_JACOBS_FABRICS];
  }

  function pickClosestPrint(tr, tg, tb, pool, usedPrints) {
    let best = null;
    let bestDist = Infinity;
    for (let j = 0; j < pool.length; j++) {
      const f = pool[j];
      if (usedPrints.has(f.id)) continue;
      const d = colorDistanceSq(tr, tg, tb, f.rgb[0], f.rgb[1], f.rgb[2]);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    if (!best && pool.length > 0) {
      // Fallback if K > pool.length
      for (let j = 0; j < pool.length; j++) {
        const f = pool[j];
        const d = colorDistanceSq(tr, tg, tb, f.rgb[0], f.rgb[1], f.rgb[2]);
        if (d < bestDist) {
          bestDist = d;
          best = f;
        }
      }
    }
    return best;
  }

  function pickClosestKona(tr, tg, tb, usedKona) {
    let best = NAMED_FABRIC_COLORS[0];
    let bestDist = Infinity;
    for (let j = 0; j < NAMED_FABRIC_COLORS.length; j++) {
      const row = NAMED_FABRIC_COLORS[j];
      if (usedKona.has(row[5])) continue;
      const d = colorDistanceSq(tr, tg, tb, row[1], row[2], row[3]);
      if (d < bestDist) {
        bestDist = d;
        best = row;
      }
    }
    return best;
  }

  // Builds a K-fabric mathematically derived palette using color-wheel geometry + perceptual value staircase,
  // mapped onto the chosen real fabric swatch catalog (Kona Solids, Kaffe Fassett, Brandon Mably, Philip Jacobs, Mixed, or Pure Math).
  function generateHarmoniousPalette(count = state.palette.length || 8, options = {}) {
    const K = Math.max(2, Math.min(16, count));
    const rule =
      (options.ruleId && HARMONY_RULE_MAP[options.ruleId]) ||
      HARMONY_RULES[Math.floor(Math.random() * HARMONY_RULES.length)];
    const baseHue = Number.isFinite(options.baseHue) ? ((options.baseHue % 360) + 360) % 360 : Math.floor(Math.random() * 360);
    const baseSat = Number.isFinite(options.saturation) ? clampNumber(options.saturation, 18, 92, 62) : 46 + Math.random() * 28;
    const contrast = Number.isFinite(options.contrast) ? clampNumber(options.contrast, 30, 86, 74) : 74;
    const library = options.library || (options.includePrints === true ? "mixed" : "kona");
    const reverseValues = Boolean(options.reverseValues);

    const lowL = Math.max(12, 53 - contrast / 2);
    const highL = Math.min(93, 53 + contrast / 2);

    const printPool = getPrintPoolForLibrary(library);
    const usedKona = new Set();
    const usedPrints = new Set();
    const printSlots = new Set();
    if (library === "mixed" && K >= 4) {
      const printCount = Math.min(3, Math.max(1, Math.floor(K / 3)));
      for (let p = 0; p < printCount; p++) {
        const slot = Math.min(K - 2, Math.max(1, Math.round(((p + 1) / (printCount + 1)) * (K - 1))));
        printSlots.add(slot);
      }
    }

    const entries = [];
    for (let i = 0; i < K; i++) {
      const t = K === 1 ? 0.5 : i / (K - 1);
      const lightness = lowL + t * (highL - lowL);
      // Subtle perceptual hue-temperature shift: darks lean slightly cool, highlights slightly warm
      const tempShift = (t - 0.5) * 12;
      const hueOffset = rule.getHueOffset(i, K);
      const hue = baseHue + hueOffset + tempShift;
      const sat = t < 0.1 || t > 0.9 ? Math.max(16, baseSat * 0.55) : baseSat;
      const [tr, tg, tb] = hslToRgb(hue, sat, lightness);
      const mathTarget = [tr, tg, tb];

      let swatch = null;
      const forcePrint = library === "kaffe" || library === "brandon" || library === "pj" || library === "prints";
      if (forcePrint || (library === "mixed" && printSlots.has(i))) {
        const bestPrint = pickClosestPrint(tr, tg, tb, printPool, usedPrints);
        if (bestPrint) {
          usedPrints.add(bestPrint.id);
          swatch = {
            id: state.nextColorId++,
            r: bestPrint.rgb[0],
            g: bestPrint.rgb[1],
            b: bestPrint.rgb[2],
            patternDataUrl: getPhilipJacobsDataUrl(bestPrint),
            patternName: bestPrint.name,
            patternAvgRgb: [...bestPrint.rgb],
            patternScale: 1.0,
            patternCutMode: "repeat",
            libraryId: bestPrint.id,
          };
        }
      }

      if (!swatch) {
        if (library === "pure") {
          swatch = { id: state.nextColorId++, r: tr, g: tg, b: tb };
        } else {
          const bestKona = pickClosestKona(tr, tg, tb, usedKona);
          usedKona.add(bestKona[5]);
          swatch = {
            id: state.nextColorId++,
            r: bestKona[1],
            g: bestKona[2],
            b: bestKona[3],
          };
        }
      }

      entries.push({ swatch, mathTarget });
    }

    // Order mapped swatches by perceptual luminance so slot 0..K-1 aligns dark->light (or reversed)
    // with the quilt's tonal structure!
    entries.sort((a, b) => {
      const la = luminance(a.swatch.r, a.swatch.g, a.swatch.b);
      const lb = luminance(b.swatch.r, b.swatch.g, b.swatch.b);
      return reverseValues ? lb - la : la - lb;
    });

    return {
      palette: entries.map((e) => e.swatch),
      mathTargets: entries.map((e) => e.mathTarget),
      ruleLabel: rule.label,
      ruleId: rule.id,
      baseHue: Math.round(baseHue),
      saturation: Math.round(baseSat),
      contrast: Math.round(contrast),
      library,
    };
  }

  // Widely acclaimed curated color palettes (Fine Art, Cinema, Design, Cartography & Modern Quilting)
  const CURATED_COLOR_PALETTES = [
    {
      id: "pnw",
      name: "Pacific Northwest",
      tag: "Quilting · Coastal",
      colors: ["#274029", "#4A525A", "#7A7570", "#8FA8B2", "#B5C2C6", "#DCE5E8"],
    },
    {
      id: "desert-autumn",
      name: "Desert Autumn",
      tag: "Quilting · Warm",
      colors: ["#6B2F23", "#C05C46", "#D66E34", "#C99738", "#8D9B83", "#E0A896", "#F7EFE6"],
    },
    {
      id: "nordic-minimal",
      name: "Nordic Minimalist",
      tag: "Quilting · Hygge",
      colors: ["#23302B", "#333739", "#5D707A", "#8FA8B2", "#D7CBC0", "#F4F4F2"],
    },
    {
      id: "sanzo-wada",
      name: "Sanzo Wada · Shōwa",
      tag: "1930s Japan",
      colors: ["#2B2B2B", "#4B6B64", "#C65D3B", "#D9A74A", "#F9C1CE", "#F4EFEA"],
    },
    {
      id: "grand-budapest",
      name: "Grand Budapest",
      tag: "Wes Anderson",
      colors: ["#4A2B5E", "#8B5FBF", "#F4A8B9", "#FFBDD8", "#F9D1BC", "#A4D8FF"],
    },
    {
      id: "darjeeling",
      name: "Darjeeling Limited",
      tag: "Wes Anderson",
      colors: ["#005F54", "#00A08A", "#C82828", "#F98400", "#F2AD00", "#5BBCD6", "#FBF6EC"],
    },
    {
      id: "bauhaus",
      name: "Bauhaus Primary",
      tag: "Modernist Art",
      colors: ["#141414", "#1E3878", "#C8302A", "#E8C018", "#CCC4AE", "#F7F6F2"],
    },
    {
      id: "starry-night",
      name: "Van Gogh · Starry Night",
      tag: "Fine Art",
      colors: ["#101B2D", "#1E3F73", "#3367A8", "#7C9EC3", "#D4AF37", "#FADA5E"],
    },
    {
      id: "water-lilies",
      name: "Monet · Water Lilies",
      tag: "Impressionism",
      colors: ["#382F2E", "#87594F", "#6E8F6B", "#6BA89E", "#A9BFCB", "#E7B7C6"],
    },
    {
      id: "nord-arctic",
      name: "Nord Arctic",
      tag: "Design Classic",
      colors: ["#2E3440", "#434C5E", "#5E81AC", "#88C0D0", "#BF616A", "#A3BE8C", "#EBCB8B", "#ECEFF4"],
    },
    {
      id: "viridis",
      name: "Viridis",
      tag: "Perceptual Math",
      colors: ["#440154", "#3B528B", "#21918C", "#5EC962", "#FDE725"],
    },
    {
      id: "inferno",
      name: "Inferno Flame",
      tag: "Perceptual Fire",
      colors: ["#0B0614", "#420A68", "#932667", "#DD513A", "#FCA50A", "#FCFFA4"],
    },
    {
      id: "plasma",
      name: "Plasma Radiant",
      tag: "Perceptual Math",
      colors: ["#0D0887", "#6A00A8", "#B12A90", "#E16462", "#FCA636", "#F0F921"],
    },
    {
      id: "desert-nordic",
      name: "Desert × Nordic",
      tag: "Modern Quilt",
      colors: ["#51555A", "#A24D39", "#C2D05C", "#E8C8BE", "#FBF8F2"],
    },
  ];

  const CURATED_PALETTE_MAP = Object.fromEntries(CURATED_COLOR_PALETTES.map((p) => [p.id, p]));

  function generateCuratedPalette(curatedId, count = state.palette.length || 8, options = {}) {
    const K = Math.max(2, Math.min(16, count));
    const preset = CURATED_PALETTE_MAP[curatedId] || CURATED_COLOR_PALETTES[0];
    const library = options.library || "kona";
    const reverseValues = Boolean(options.reverseValues);

    // Sort preset stops darkest -> lightest so resampling preserves smooth tonal contrast
    const baseStops = preset.colors
      .map((hex) => hexToRgb(hex))
      .sort((a, b) => luminance(a[0], a[1], a[2]) - luminance(b[0], b[1], b[2]));

    // Resample baseStops smoothly to exact K target RGBs
    const targets = [];
    for (let i = 0; i < K; i++) {
      const pos = K === 1 ? 0 : (i / (K - 1)) * (baseStops.length - 1);
      const lo = Math.floor(pos);
      const hi = Math.min(baseStops.length - 1, Math.ceil(pos));
      const frac = pos - lo;
      const r = Math.round(baseStops[lo][0] + (baseStops[hi][0] - baseStops[lo][0]) * frac);
      const g = Math.round(baseStops[lo][1] + (baseStops[hi][1] - baseStops[lo][1]) * frac);
      const b = Math.round(baseStops[lo][2] + (baseStops[hi][2] - baseStops[lo][2]) * frac);
      targets.push([r, g, b]);
    }

    const printPool = getPrintPoolForLibrary(library);
    const usedKona = new Set();
    const usedPrints = new Set();
    const printSlots = new Set();
    if (library === "mixed" && K >= 4) {
      const printCount = Math.min(3, Math.max(1, Math.floor(K / 3)));
      for (let p = 0; p < printCount; p++) {
        const slot = Math.min(K - 2, Math.max(1, Math.round(((p + 1) / (printCount + 1)) * (K - 1))));
        printSlots.add(slot);
      }
    }

    const entries = targets.map((mathTarget, i) => {
      const [tr, tg, tb] = mathTarget;
      let swatch = null;
      const forcePrint = library === "kaffe" || library === "brandon" || library === "pj" || library === "prints";
      if (forcePrint || (library === "mixed" && printSlots.has(i))) {
        const bestPrint = pickClosestPrint(tr, tg, tb, printPool, usedPrints);
        if (bestPrint) {
          usedPrints.add(bestPrint.id);
          swatch = {
            id: state.nextColorId++,
            r: bestPrint.rgb[0],
            g: bestPrint.rgb[1],
            b: bestPrint.rgb[2],
            patternDataUrl: getPhilipJacobsDataUrl(bestPrint),
            patternName: bestPrint.name,
            patternAvgRgb: [...bestPrint.rgb],
            patternScale: 1.0,
            patternCutMode: "repeat",
            libraryId: bestPrint.id,
          };
        }
      }
      if (!swatch) {
        if (library === "pure") {
          swatch = { id: state.nextColorId++, r: tr, g: tg, b: tb };
        } else {
          const bestKona = pickClosestKona(tr, tg, tb, usedKona);
          usedKona.add(bestKona[5]);
          swatch = { id: state.nextColorId++, r: bestKona[1], g: bestKona[2], b: bestKona[3] };
        }
      }
      return { swatch, mathTarget };
    });

    entries.sort((a, b) => {
      const la = luminance(a.swatch.r, a.swatch.g, a.swatch.b);
      const lb = luminance(b.swatch.r, b.swatch.g, b.swatch.b);
      return reverseValues ? lb - la : la - lb;
    });

    return {
      palette: entries.map((e) => e.swatch),
      mathTargets: entries.map((e) => e.mathTarget),
      ruleLabel: preset.name,
      library,
    };
  }

  function renderCuratedPaletteList() {
    if (!harmonyCuratedList) return;
    harmonyCuratedList.replaceChildren();
    CURATED_COLOR_PALETTES.forEach((preset) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "harmony-curated-card";
      if (state.harmonyConfig.tab === "curated" && state.harmonyConfig.curatedId === preset.id) {
        btn.classList.add("is-active");
      }
      btn.setAttribute("role", "option");

      const meta = document.createElement("div");
      meta.className = "harmony-curated-meta";
      const nameSpan = document.createElement("span");
      nameSpan.className = "harmony-curated-name";
      nameSpan.textContent = preset.name;
      const tagSpan = document.createElement("span");
      tagSpan.className = "harmony-curated-tag";
      tagSpan.textContent = preset.tag;
      meta.appendChild(nameSpan);
      meta.appendChild(tagSpan);

      const bar = document.createElement("div");
      bar.className = "harmony-curated-bar";
      preset.colors.forEach((hex) => {
        const seg = document.createElement("span");
        seg.style.backgroundColor = hex;
        bar.appendChild(seg);
      });

      btn.appendChild(meta);
      btn.appendChild(bar);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.harmonyConfig.tab = "curated";
        state.harmonyConfig.curatedId = preset.id;
        applyHarmonyFromControls({ record: true });
      });
      harmonyCuratedList.appendChild(btn);
    });
  }

  function ensureSourcePaletteForSwap(targetCount) {
    if (state.isBlankQuilt || state.activeMathPattern || !state.samplePixels) {
      return null;
    }
    if (state.sourcePalette && state.sourcePalette.length === targetCount) {
      return state.sourcePalette;
    }
    // Capture the original image's luminance-sorted clusters so swapping fabrics keeps every contour & HST
    const extracted = extractPalette(state.samplePixels, targetCount);
    state.sourcePalette = extracted.map((c) => ({ r: c.r, g: c.g, b: c.b }));
    return state.sourcePalette;
  }

  function renderHarmonyPreviewStrip() {
    if (!harmonyPreviewStrip) return;
    harmonyPreviewStrip.replaceChildren();
    const targets = state.harmonyConfig.lastMathTargets || [];
    state.palette.forEach((color, idx) => {
      const cell = document.createElement("div");
      cell.className = "harmony-preview-cell";
      const target = targets[idx] || [color.r, color.g, color.b];
      const code = getFabricCode(idx);
      const swatchName = getFabricDisplayName(color);
      cell.title = `${code}: Math ${rgbToHex(target[0], target[1], target[2]).toUpperCase()} → ${swatchName}`;

      const mathBar = document.createElement("div");
      mathBar.className = "harmony-preview-math";
      mathBar.style.backgroundColor = `rgb(${target[0]}, ${target[1]}, ${target[2]})`;

      const sw = document.createElement("div");
      sw.className = "harmony-preview-swatch";
      sw.textContent = code;
      const isLight = luminance(color.r, color.g, color.b) > 155;
      sw.style.color = isLight ? "#221f1a" : "#ffffff";
      if (isLight) sw.style.textShadow = "0 1px 2px rgba(255,255,255,0.65)";
      if (color.patternDataUrl) {
        sw.style.backgroundImage = `url("${color.patternDataUrl}")`;
      } else {
        sw.style.backgroundColor = `rgb(${color.r}, ${color.g}, ${color.b})`;
      }

      cell.appendChild(mathBar);
      cell.appendChild(sw);
      harmonyPreviewStrip.appendChild(cell);
    });
  }

  function syncHarmonyPopoverUI() {
    const cfg = state.harmonyConfig;
    const isCurated = cfg.tab === "curated";
    harmonyTabBtns.forEach((btn) => {
      const active = btn.dataset.harmonyTab === (isCurated ? "curated" : "math");
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    if (harmonyMathPanel) harmonyMathPanel.hidden = isCurated;
    if (harmonyCuratedPanel) harmonyCuratedPanel.hidden = !isCurated;
    if (isCurated) renderCuratedPaletteList();

    const rule = HARMONY_RULE_MAP[cfg.rule] || HARMONY_RULES[0];
    if (harmonyFormulaHint) harmonyFormulaHint.textContent = rule.formula;
    harmonyRuleBtns.forEach((btn) => {
      const active = btn.dataset.harmonyRule === cfg.rule;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-checked", active ? "true" : "false");
    });
    if (harmonyHueSlider) harmonyHueSlider.value = String(Math.round(cfg.baseHue));
    if (harmonyHueValue) harmonyHueValue.textContent = `${Math.round(cfg.baseHue)}°`;
    if (harmonyHueDot) {
      const [hr, hg, hb] = hslToRgb(cfg.baseHue, Math.max(55, cfg.saturation), 50);
      harmonyHueDot.style.backgroundColor = `rgb(${hr}, ${hg}, ${hb})`;
    }
    if (harmonySatSlider) harmonySatSlider.value = String(Math.round(cfg.saturation));
    if (harmonySatValue) harmonySatValue.textContent = `${Math.round(cfg.saturation)}%`;
    if (harmonyContrastSlider) harmonyContrastSlider.value = String(Math.round(cfg.contrast));
    if (harmonyContrastValue) harmonyContrastValue.textContent = `${Math.round(cfg.contrast)}%`;
    if (harmonyLibrarySelect) harmonyLibrarySelect.value = cfg.library;
    if (harmonyPreserveSlots) harmonyPreserveSlots.checked = Boolean(cfg.preserveSlots);
    if (harmonyReverseValues) harmonyReverseValues.checked = Boolean(cfg.reverseValues);
    if (harmonyMapNote) harmonyMapNote.textContent = cfg.reverseValues ? "Light → Dark" : "Dark → Light";

    const isPhotoOrMap = !state.isBlankQuilt && !state.activeMathPattern;
    if (harmonyPreserveWrap) harmonyPreserveWrap.hidden = !isPhotoOrMap;
    if (harmonyRestoreBtn) harmonyRestoreBtn.hidden = !(isPhotoOrMap && state.sourcePalette);

    renderHarmonyPreviewStrip();
  }

  function applyHarmonyFromControls({ record = true, coalesceKey = null, count = null } = {}) {
    if (!state.image) return;
    const cfg = state.harmonyConfig;
    const K = count || state.palette.length || 8;
    const isPhotoOrMap = !state.isBlankQuilt && !state.activeMathPattern;

    if (isPhotoOrMap && cfg.preserveSlots) {
      ensureSourcePaletteForSwap(K);
    } else if (isPhotoOrMap && !cfg.preserveSlots) {
      state.sourcePalette = null;
    }

    const res =
      cfg.tab === "curated"
        ? generateCuratedPalette(cfg.curatedId, K, {
            library: cfg.library,
            reverseValues: cfg.reverseValues,
          })
        : generateHarmoniousPalette(K, {
            ruleId: cfg.rule,
            baseHue: cfg.baseHue,
            saturation: cfg.saturation,
            contrast: cfg.contrast,
            library: cfg.library,
            reverseValues: cfg.reverseValues,
          });

    cfg.lastMathTargets = res.mathTargets;
    state.palette = res.palette;
    rehydratePalettePatterns();
    renderPaletteSwatches();

    if (state.activeMathPattern) {
      applyMathPattern(state.activeMathPattern, { record: false });
    } else {
      renderQuilt();
    }

    syncHarmonyPopoverUI();
    if (record) {
      const libLabel = HARMONY_LIBRARY_LABELS[cfg.library] || "Swatches";
      recordHistory(`Harmony: ${res.ruleLabel} (${libLabel})`, coalesceKey);
    }
  }

  function closeHarmonyPopover() {
    if (!harmonyPopover) return;
    harmonyPopover.hidden = true;
    if (harmonyPaletteBtn) {
      harmonyPaletteBtn.classList.remove("is-active");
      harmonyPaletteBtn.setAttribute("aria-expanded", "false");
    }
  }

  function openHarmonyPopover() {
    if (!harmonyPopover || !harmonyPaletteBtn || !state.image) return;
    if (!harmonyPopover.hidden) {
      closeHarmonyPopover();
      return;
    }
    closeHistoryPopover();
    closeSwatchPopover();
    closeMathMenuPopover();
    closeMathPropsPopover();
    closeMapPopover();

    // Seed base hue gently from the current quilt's midtone swatch if we haven't generated targets yet
    if ((!state.harmonyConfig.lastMathTargets || state.harmonyConfig.lastMathTargets.length !== state.palette.length) && state.palette.length > 0) {
      const mid = state.palette[Math.floor(state.palette.length / 2)];
      const [h, s] = rgbToHsl(mid.r, mid.g, mid.b);
      if (s > 10) state.harmonyConfig.baseHue = h;
    }

    harmonyPopover.hidden = false;
    harmonyPaletteBtn.classList.add("is-active");
    harmonyPaletteBtn.setAttribute("aria-expanded", "true");
    syncHarmonyPopoverUI();

    const rect = harmonyPaletteBtn.getBoundingClientRect();
    const popRect = harmonyPopover.getBoundingClientRect();
    const margin = 12;
    let left = rect.right + 10;
    if (left + popRect.width > window.innerWidth - margin) {
      left = Math.max(margin, rect.left - popRect.width - 10);
    }
    if (left + popRect.width > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - popRect.width - margin);
    }
    let top = rect.top - 120;
    if (top + popRect.height > window.innerHeight - margin) {
      top = Math.max(margin, window.innerHeight - popRect.height - margin);
    }
    if (top < margin) top = margin;
    harmonyPopover.style.left = `${Math.round(left)}px`;
    harmonyPopover.style.top = `${Math.round(top)}px`;
  }

  let isShufflingQuilt = false;

  async function shuffleQuiltDesign() {
    if (!state.image || isShufflingQuilt) return;
    isShufflingQuilt = true;
    closeHistoryPopover();
    closeSwatchPopover();
    closeMathMenuPopover();
    closeHarmonyPopover();
    state.sourcePalette = null;

    // Give Map Mode (at the user's current location) a chance to appear in shuffles
    const mapChance = state.activeMap ? 0.1 : 0.16;
    const canTryMap =
      typeof navigator !== "undefined" &&
      Boolean(navigator.geolocation) &&
      !geoPermissionDenied &&
      Math.random() < mapChance;

    if (canTryMap) {
      if (shuffleQuiltBtn) shuffleQuiltBtn.disabled = true;
      try {
        const loc = await getCurrentLocation({ timeout: 5500 });
        const allStyles = ["satellite", "voyager", "topo", "relief"];
        const stylePool = allStyles.filter((s) => s !== state.activeMap?.style);
        const style = stylePool[Math.floor(Math.random() * stylePool.length)] || allStyles[0];
        const zoom = 11 + Math.floor(Math.random() * 5); // 11..15
        await loadMapAtCoords(loc, style, zoom, true, {
          record: false,
          closeDialog: true,
          throwOnError: true,
        });
        const styleNames = { satellite: "Satellite", voyager: "Map", topo: "Topo Map", relief: "Terrain" };
        recordHistory(`Shuffled: Map (${styleNames[style] || "Satellite"}) · ${loc.label}`);
        return;
      } catch {
        // Geolocation denied/unavailable or tiles failed — seamlessly fall through to a generated pattern
      } finally {
        if (shuffleQuiltBtn) shuffleQuiltBtn.disabled = false;
        isShufflingQuilt = false;
      }
    }

    try {
      // 1. Pick a fresh harmonious palette (preserving current palette size, or 6-10 fabrics)
      const targetCount = Math.max(5, Math.min(10, state.palette.length || 8));
      const res = generateHarmoniousPalette(targetCount, { library: state.harmonyConfig.library || "kona" });
      state.harmonyConfig.rule = res.ruleId;
      state.harmonyConfig.baseHue = res.baseHue;
      state.harmonyConfig.saturation = res.saturation;
      state.harmonyConfig.lastMathTargets = res.mathTargets;
      state.palette = res.palette;
      if (paletteSizeSlider) paletteSizeSlider.value = String(res.palette.length);
      rehydratePalettePatterns();

      // 2. Pick a different random pattern from all generators
      const allIds = Object.keys(MATH_PATTERN_SPECS);
      const pool = allIds.filter((id) => id !== state.activeMathPattern);
      const nextId = pool[Math.floor(Math.random() * pool.length)] || allIds[0];

      // 3. Gently randomize that pattern's parameters within tasteful ranges
      const spec = MATH_PATTERN_SPECS[nextId];
      const params = getDefaultMathParams(nextId);
      if (spec && Array.isArray(spec.params)) {
        spec.params.forEach((p) => {
          if (p.type === "select" && Array.isArray(p.options) && p.options.length > 0) {
            params[p.key] = p.options[Math.floor(Math.random() * p.options.length)].value;
          } else if (p.type === "range" && p.key !== "panX" && p.key !== "panY") {
            const steps = Math.max(1, Math.round((p.max - p.min) / p.step));
            if (p.key === "zoom") {
              params[p.key] = Math.round((0.85 + Math.random() * 0.65) * 10) / 10;
            } else {
              const pick = Math.floor(Math.random() * (steps + 1));
              params[p.key] = Number((p.min + pick * p.step).toFixed(3));
            }
          }
        });
      }
      state.mathParams = params;
      state.mathTransform = { offsetX: 0, offsetY: 0, scale: 1.0, rotate: 0 };
      state.mathReversePalette = Math.random() < 0.35;

      if (state.cols < 20) {
        state.cols = syncSliderBoundsForCols(28);
        computeSquareAverages();
      }

      renderPaletteSwatches();
      applyMathPattern(nextId, { record: false });
      if (mathPropsPopover && !mathPropsPopover.hidden) {
        renderMathPropsControls();
      }
      recordHistory(`Shuffled: ${spec.label} (${res.ruleLabel})`);
    } finally {
      isShufflingQuilt = false;
    }
  }

  if (shuffleQuiltBtn) {
    shuffleQuiltBtn.addEventListener("click", shuffleQuiltDesign);
  }

  if (harmonyPaletteBtn) {
    harmonyPaletteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openHarmonyPopover();
    });
  }

  if (harmonyPopoverClose) {
    harmonyPopoverClose.addEventListener("click", closeHarmonyPopover);
  }

  harmonyTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextTab = btn.dataset.harmonyTab === "curated" ? "curated" : "math";
      state.harmonyConfig.tab = nextTab;
      syncHarmonyPopoverUI();
    });
  });

  harmonyRuleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextRule = btn.dataset.harmonyRule;
      if (!HARMONY_RULE_MAP[nextRule]) return;
      state.harmonyConfig.tab = "math";
      state.harmonyConfig.rule = nextRule;
      applyHarmonyFromControls({ record: true, coalesceKey: "harmony-rule" });
    });
  });

  if (harmonyHueSlider) {
    harmonyHueSlider.addEventListener("input", () => {
      state.harmonyConfig.baseHue = Number(harmonyHueSlider.value);
      applyHarmonyFromControls({ record: true, coalesceKey: "harmony-hue" });
    });
  }

  if (harmonySatSlider) {
    harmonySatSlider.addEventListener("input", () => {
      state.harmonyConfig.saturation = Number(harmonySatSlider.value);
      applyHarmonyFromControls({ record: true, coalesceKey: "harmony-sat" });
    });
  }

  if (harmonyContrastSlider) {
    harmonyContrastSlider.addEventListener("input", () => {
      state.harmonyConfig.contrast = Number(harmonyContrastSlider.value);
      applyHarmonyFromControls({ record: true, coalesceKey: "harmony-contrast" });
    });
  }

  if (harmonyLibrarySelect) {
    harmonyLibrarySelect.addEventListener("change", () => {
      state.harmonyConfig.library = harmonyLibrarySelect.value || "kona";
      applyHarmonyFromControls({ record: true });
    });
  }

  function snapCurrentPaletteToLibrary(library = state.harmonyConfig.library || "kona") {
    if (!state.image || !state.palette || state.palette.length === 0) return;
    const K = state.palette.length;
    const isPhotoOrMap = !state.isBlankQuilt && !state.activeMathPattern;
    if (isPhotoOrMap && state.harmonyConfig.preserveSlots) {
      ensureSourcePaletteForSwap(K);
    }

    const targets = state.palette.map((c) => [c.r, c.g, c.b]);
    const printPool = getPrintPoolForLibrary(library);
    const usedKona = new Set();
    const usedPrints = new Set();
    const printSlots = new Set();
    if (library === "mixed" && K >= 4) {
      const printCount = Math.min(3, Math.max(1, Math.floor(K / 3)));
      for (let p = 0; p < printCount; p++) {
        const slot = Math.min(K - 2, Math.max(1, Math.round(((p + 1) / (printCount + 1)) * (K - 1))));
        printSlots.add(slot);
      }
    }

    const nextPalette = targets.map(([tr, tg, tb], i) => {
      const forcePrint = library === "kaffe" || library === "brandon" || library === "pj" || library === "prints";
      if (forcePrint || (library === "mixed" && printSlots.has(i))) {
        const bestPrint = pickClosestPrint(tr, tg, tb, printPool, usedPrints);
        if (bestPrint) {
          usedPrints.add(bestPrint.id);
          return {
            id: state.nextColorId++,
            r: bestPrint.rgb[0],
            g: bestPrint.rgb[1],
            b: bestPrint.rgb[2],
            patternDataUrl: getPhilipJacobsDataUrl(bestPrint),
            patternName: bestPrint.name,
            patternAvgRgb: [...bestPrint.rgb],
            patternScale: 1.0,
            patternCutMode: "repeat",
            libraryId: bestPrint.id,
          };
        }
      }
      if (library === "pure") {
        return { id: state.nextColorId++, r: tr, g: tg, b: tb };
      }
      const bestKona = pickClosestKona(tr, tg, tb, usedKona);
      usedKona.add(bestKona[5]);
      return { id: state.nextColorId++, r: bestKona[1], g: bestKona[2], b: bestKona[3] };
    });

    state.harmonyConfig.lastMathTargets = targets;
    state.palette = nextPalette;
    rehydratePalettePatterns();
    renderPaletteSwatches();
    if (state.activeMathPattern) {
      applyMathPattern(state.activeMathPattern, { record: false });
    } else {
      renderQuilt();
    }
    syncSwatchPopover();
    syncHarmonyPopoverUI();
    const libLabel = library === "pure" ? "Solid Colors" : HARMONY_LIBRARY_LABELS[library] || "Fabric Catalog";
    recordHistory(`Snapped palette to ${libLabel}`);
  }

  if (harmonySnapCurrentBtn) {
    harmonySnapCurrentBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      snapCurrentPaletteToLibrary(harmonyLibrarySelect ? harmonyLibrarySelect.value : state.harmonyConfig.library);
    });
  }

  if (harmonyPreserveSlots) {
    harmonyPreserveSlots.addEventListener("change", () => {
      state.harmonyConfig.preserveSlots = harmonyPreserveSlots.checked;
      applyHarmonyFromControls({ record: true });
    });
  }

  if (harmonyReverseValues) {
    harmonyReverseValues.addEventListener("change", () => {
      state.harmonyConfig.reverseValues = harmonyReverseValues.checked;
      applyHarmonyFromControls({ record: true });
    });
  }

  if (harmonyRollBtn) {
    harmonyRollBtn.addEventListener("click", () => {
      if (state.harmonyConfig.tab === "curated") {
        const others = CURATED_COLOR_PALETTES.filter((p) => p.id !== state.harmonyConfig.curatedId);
        const picked = others[Math.floor(Math.random() * others.length)] || CURATED_COLOR_PALETTES[0];
        state.harmonyConfig.curatedId = picked.id;
        applyHarmonyFromControls({ record: true });
        return;
      }
      const otherRules = HARMONY_RULES.filter((r) => r.id !== state.harmonyConfig.rule);
      const picked = otherRules[Math.floor(Math.random() * otherRules.length)] || HARMONY_RULES[0];
      state.harmonyConfig.rule = picked.id;
      state.harmonyConfig.baseHue = Math.floor(Math.random() * 360);
      state.harmonyConfig.saturation = Math.round(46 + Math.random() * 32);
      applyHarmonyFromControls({ record: true });
    });
  }

  if (harmonyRestoreBtn) {
    harmonyRestoreBtn.addEventListener("click", () => {
      if (!state.samplePixels) return;
      const targetColors = state.palette.length || Number(paletteSizeSlider.value) || 8;
      state.sourcePalette = null;
      state.harmonyConfig.lastMathTargets = [];
      state.palette = extractPalette(state.samplePixels, targetColors);
      renderPaletteSwatches();
      renderQuilt();
      syncHarmonyPopoverUI();
      recordHistory("Restored original photo palette");
    });
  }

  document.addEventListener("click", (e) => {
    if (!harmonyPopover || harmonyPopover.hidden) return;
    if (harmonyPopover.contains(e.target) || (harmonyPaletteBtn && harmonyPaletteBtn.contains(e.target))) return;
    closeHarmonyPopover();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && harmonyPopover && !harmonyPopover.hidden) {
      closeHarmonyPopover();
    }
  });

  // --- Map & Satellite Quilt Generator (Nominatim Geocoding + CORS Tile Stitcher) ---
  const MAP_KNOWN_COORDS = {
    "samish island, wa": { lat: 48.5795, lon: -122.5364, label: "Samish Island, WA" },
    "venice, italy": { lat: 45.4371, lon: 12.3326, label: "Venice, Italy" },
    "grand canyon, az": { lat: 36.1069, lon: -112.1129, label: "Grand Canyon, AZ" },
    "mount rainier, wa": { lat: 46.8523, lon: -121.7603, label: "Mount Rainier, WA" },
  };

  function getMapTileUrl(style, z, x, y) {
    if (style === "voyager") {
      return `https://a.basemaps.cartocdn.com/rastertiles/voyager_nolabels/${z}/${x}/${y}.png`;
    }
    if (style === "topo") {
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`;
    }
    if (style === "relief") {
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/${z}/${y}/${x}`;
    }
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }

  function latLonToFracTile(lat, lon, zoom) {
    const n = Math.pow(2, zoom);
    const latRad = (lat * Math.PI) / 180;
    const fx = ((lon + 180) / 360) * n;
    const fy = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    return { fx, fy, n };
  }

  function fracTileToLatLon(fx, fy, zoom) {
    const n = Math.pow(2, zoom);
    const lon = (fx / n) * 360 - 180;
    const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * fy) / n)));
    const lat = (latRad * 180) / Math.PI;
    return { lat: Math.max(-85, Math.min(85, lat)), lon: ((lon + 180) % 360 + 360) % 360 - 180 };
  }

  function setMapStatus(msg, isError = false) {
    if (!mapStatus) return;
    mapStatus.textContent = msg || "";
    mapStatus.hidden = !msg;
    mapStatus.classList.toggle("is-error", Boolean(isError));
  }

  function closeMapPopover() {
    if (!mapPopover) return;
    mapPopover.hidden = true;
  }

  let cachedUserLocation = null; // { lat, lon, label, ts }
  let geoPermissionDenied = false;
  let pendingGeoLocation = null; // { lat, lon, label } when populated via Current Location

  async function reverseGeocodeLabel(lat, lon) {
    const fallback = `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3000) : null;
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&zoom=12&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`;
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (timer) clearTimeout(timer);
      if (!res.ok) return fallback;
      const data = await res.json();
      const addr = data?.address || {};
      const place =
        addr.city ||
        addr.town ||
        addr.village ||
        addr.hamlet ||
        addr.suburb ||
        addr.county ||
        "";
      const region = addr.state || addr.country || "";
      if (place && region) return `${place}, ${region}`;
      if (place) return place;
      if (data?.display_name) {
        return String(data.display_name).split(",").slice(0, 2).join(",").trim() || fallback;
      }
      return fallback;
    } catch {
      return fallback;
    }
  }

  async function getCurrentLocation({ forceRefresh = false, timeout = 8000 } = {}) {
    if (!forceRefresh && cachedUserLocation && Date.now() - cachedUserLocation.ts < 10 * 60 * 1000) {
      return {
        lat: cachedUserLocation.lat,
        lon: cachedUserLocation.lon,
        label: cachedUserLocation.label,
      };
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      throw new Error("Location services are not available in this browser.");
    }
    const pos = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout,
        maximumAge: 5 * 60 * 1000,
      });
    }).catch((err) => {
      if (err && err.code === 1) {
        geoPermissionDenied = true;
        throw new Error("Location access was denied. Enter a city or lat, lon above.");
      }
      if (err && err.code === 3) {
        throw new Error("Location lookup timed out. Try again or enter a city.");
      }
      throw new Error("Could not determine your current location. Enter a city or lat, lon.");
    });

    geoPermissionDenied = false;
    const lat = Number(pos.coords.latitude);
    const lon = Number(pos.coords.longitude);
    const label = await reverseGeocodeLabel(lat, lon);
    cachedUserLocation = { lat, lon, label, ts: Date.now() };
    return { lat, lon, label };
  }

  function openMapPopover(initialStyle = null) {
    if (!mapPopover) return;
    closeHistoryPopover();
    closeSwatchPopover();
    closeMathPropsPopover();
    closeMathMenuPopover();
    if (initialStyle && mapStyleSelect) {
      mapStyleSelect.value = initialStyle;
    }
    if (mapLayerDesc && mapStyleSelect) {
      mapLayerDesc.textContent = getGeneratorDescription(`map:${mapStyleSelect.value}`) || getGeneratorDescription("map:satellite");
    }
    if (state.activeMap) {
      if (mapLocationInput && state.activeMap.label) {
        mapLocationInput.value = state.activeMap.label;
      }
      if (mapZoomSlider && Number.isFinite(state.activeMap.zoom)) {
        mapZoomSlider.value = String(state.activeMap.zoom);
        if (mapZoomValue) mapZoomValue.textContent = String(state.activeMap.zoom);
      }
    }
    setMapStatus("");
    mapPopover.hidden = false;

    const anchor = mathMenuBtn || previewToolbar;
    if (anchor) {
      const rect = anchor.getBoundingClientRect();
      const popRect = mapPopover.getBoundingClientRect();
      const margin = 12;
      let left = rect.left;
      if (left + popRect.width > window.innerWidth - margin) {
        left = Math.max(margin, window.innerWidth - popRect.width - margin);
      }
      let top = rect.bottom + 8;
      if (top + popRect.height > window.innerHeight - margin) {
        top = Math.max(margin, window.innerHeight - popRect.height - margin);
      }
      mapPopover.style.left = `${Math.round(left)}px`;
      mapPopover.style.top = `${Math.round(top)}px`;
    }
    if (mapLocationInput) {
      mapLocationInput.focus();
      mapLocationInput.select();
    }
  }

  async function geocodeLocation(query) {
    const clean = String(query || "").trim();
    if (!clean) throw new Error("Please enter a location.");

    const lower = clean.toLowerCase();
    if (lower === "current location" || lower === "my location" || lower === "here") {
      return getCurrentLocation();
    }

    if (pendingGeoLocation && pendingGeoLocation.label === clean) {
      return pendingGeoLocation;
    }

    // Direct lat, lon input (e.g., "48.58, -122.54")
    const coordMatch = clean.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lon = Number(coordMatch[2]);
      if (lat >= -85 && lat <= 85 && lon >= -180 && lon <= 180) {
        return { lat, lon, label: `${lat.toFixed(3)}, ${lon.toFixed(3)}` };
      }
    }

    const known = MAP_KNOWN_COORDS[lower];
    if (known) return known;

    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error("Location lookup failed. Try entering lat, lon coordinates.");
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error(`Could not find "${clean}". Try adding a state or country.`);
    }
    const first = rows[0];
    const shortName = String(first.display_name || clean).split(",").slice(0, 2).join(",").trim();
    return { lat: Number(first.lat), lon: Number(first.lon), label: shortName || clean };
  }

  function loadTileImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Map tile failed to load"));
      img.src = url;
    });
  }

  async function loadMapAtCoords(loc, style, zoom, extractColors, { record = true, closeDialog = true, throwOnError = false } = {}) {
    if (mapLoadBtn) mapLoadBtn.disabled = true;
    if (mapUseLocationBtn) mapUseLocationBtn.disabled = true;
    try {
      setMapStatus("Loading map tiles…");
      const z = Math.max(6, Math.min(16, Math.round(Number(zoom) || 13)));
      const { fx, fy, n } = latLonToFracTile(loc.lat, loc.lon, z);
      const centerTileX = Math.floor(fx);
      const centerTileY = Math.floor(fy);

      // Stitch a 3x3 grid of 256px tiles and crop a centered 512x512 square around (lat, lon)
      const stitch = document.createElement("canvas");
      stitch.width = 768;
      stitch.height = 768;
      const sctx = stitch.getContext("2d");

      const jobs = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const tx = ((centerTileX + dx) % n + n) % n;
          const ty = Math.max(0, Math.min(n - 1, centerTileY + dy));
          const url = getMapTileUrl(style, z, tx, ty);
          jobs.push(
            loadTileImage(url).then((tileImg) => {
              sctx.drawImage(tileImg, (dx + 1) * 256, (dy + 1) * 256, 256, 256);
            })
          );
        }
      }
      await Promise.all(jobs);

      const offsetPxX = Math.round((fx - centerTileX) * 256);
      const offsetPxY = Math.round((fy - centerTileY) * 256);
      const cropX = Math.max(0, Math.min(256, 256 + offsetPxX - 256));
      const cropY = Math.max(0, Math.min(256, 256 + offsetPxY - 256));

      const out = document.createElement("canvas");
      out.width = 512;
      out.height = 512;
      out.getContext("2d").drawImage(stitch, cropX, cropY, 512, 512, 0, 0, 512, 512);
      const mapDataUrl = out.toDataURL("image/jpeg", 0.92);

      await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          state.image = img;
          state.fileName = `${loc.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`;
          state.isBlankQuilt = false;
          state.activeMathPattern = "";
          state.activeMap = {
            lat: loc.lat,
            lon: loc.lon,
            zoom: z,
            style,
            label: loc.label,
            extractColors: Boolean(extractColors),
            stitchCanvas: stitch,
            cropX,
            cropY,
          };
          state.crop = { x: 0, y: 0, w: 1, h: 1 };
          state.paintMask.fill(0);
          state.manualCells.clear();
          syncProjectTitle(loc.label);
          closeCropStage();
          rebuildSampleBuffer();
          if (extractColors) {
            const targetColors = Number(paletteSizeSlider.value) || 8;
            state.sourcePalette = null;
            state.palette = extractPalette(state.samplePixels, targetColors);
          }
          if (state.cols < 20) {
            state.cols = syncSliderBoundsForCols(28);
          }
          syncBlankQuiltUI();
          syncGridLayoutUI();
          syncMathPropsButton();
          computeSquareAverages();
          renderPaletteSwatches();
          renderQuilt();
          if (record) {
            const styleNames = { satellite: "Satellite", voyager: "Map", topo: "Topo Map", relief: "Terrain" };
            recordHistory(`Map (${styleNames[style] || "Satellite"}): ${loc.label}`);
          }
          resolve();
        };
        img.onerror = () => reject(new Error("Could not render stitched map image"));
        img.src = mapDataUrl;
      });

      setMapStatus("");
      if (closeDialog) closeMapPopover();
    } catch (err) {
      setMapStatus(err?.message || "Could not load map tiles.", true);
      if (throwOnError) throw err;
    } finally {
      if (mapLoadBtn) mapLoadBtn.disabled = false;
      if (mapUseLocationBtn) mapUseLocationBtn.disabled = false;
    }
  }

  async function loadCurrentLocationMap({
    style = null,
    zoom = null,
    extractColors = null,
    openOnError = true,
    forceRefresh = false,
  } = {}) {
    const targetStyle = style || (mapStyleSelect ? mapStyleSelect.value : "satellite") || "satellite";
    const targetZoom = zoom != null ? Number(zoom) : (mapZoomSlider ? Number(mapZoomSlider.value) : 13);
    const targetExtract = extractColors != null ? Boolean(extractColors) : (mapExtractPalette ? mapExtractPalette.checked : true);

    if (mapLoadBtn) mapLoadBtn.disabled = true;
    if (mapUseLocationBtn) mapUseLocationBtn.disabled = true;
    setMapStatus("Finding your location…");
    try {
      const loc = await getCurrentLocation({ forceRefresh });
      pendingGeoLocation = loc;
      if (mapLocationInput) mapLocationInput.value = loc.label;
      if (mapStyleSelect) mapStyleSelect.value = targetStyle;
      if (mapZoomSlider) {
        mapZoomSlider.value = String(targetZoom);
        if (mapZoomValue) mapZoomValue.textContent = String(targetZoom);
      }
      await loadMapAtCoords(loc, targetStyle, targetZoom, targetExtract, { record: true, closeDialog: true });
    } catch (err) {
      if (openOnError && mapPopover && mapPopover.hidden) {
        openMapPopover(targetStyle);
      }
      setMapStatus(err?.message || "Could not determine your current location.", true);
      if (mapLoadBtn) mapLoadBtn.disabled = false;
      if (mapUseLocationBtn) mapUseLocationBtn.disabled = false;
    }
  }

  async function generateMapQuilt(query, style, zoom, extractColors) {
    if (mapLoadBtn) mapLoadBtn.disabled = true;
    try {
      setMapStatus("Finding location…");
      const loc = await geocodeLocation(query);
      await loadMapAtCoords(loc, style, zoom, extractColors, { record: true, closeDialog: true });
    } catch (err) {
      setMapStatus(err?.message || "Could not load map tiles.", true);
      if (mapLoadBtn) mapLoadBtn.disabled = false;
    }
  }

  // --- Direct Canvas Drag-to-Frame for Both Satellite/Map Quilts & Mathematical/Fractal Patterns ---
  let activeCanvasPan = null;

  function renderMapCropPreview(mapInfo, previewCropX, previewCropY) {
    if (!mapInfo || !mapInfo.stitchCanvas) return;
    const clampedX = Math.max(0, Math.min(256, Math.round(previewCropX)));
    const clampedY = Math.max(0, Math.min(256, Math.round(previewCropY)));
    const maxSample = 400;
    const offscreen = document.createElement("canvas");
    offscreen.width = maxSample;
    offscreen.height = maxSample;
    const offCtx = offscreen.getContext("2d", { willReadFrequently: true });
    offCtx.drawImage(mapInfo.stitchCanvas, clampedX, clampedY, 512, 512, 0, 0, maxSample, maxSample);
    state.sampleWidth = maxSample;
    state.sampleHeight = maxSample;
    state.samplePixels = offCtx.getImageData(0, 0, maxSample, maxSample).data;
    computeSquareAverages();
    renderQuilt();
  }

  quiltCanvas.addEventListener("pointerdown", (e) => {
    if (activeViewportPan || activeTouchPointers.size >= 2) return;
    if ((state.viewportZoom || 1) > 1.01 && (state.panMode || spaceTempPan || e.button === 1)) return;
    if (state.paintMode || !state.image || state.showingOriginal) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    let panMode = null;
    if (state.activeMap) {
      panMode = "map";
    } else if (state.activeMathPattern) {
      panMode = "math";
    } else if (state.panMode && state.isBlankQuilt && state.manualCells.size > 0) {
      panMode = "painted";
    } else if (state.panMode && !state.isBlankQuilt && (state.crop.w < 0.999 || state.crop.h < 0.999)) {
      panMode = "crop";
    }
    if (!panMode) return;

    const rect = quiltCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    e.preventDefault();
    try {
      quiltCanvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    quiltCanvas.classList.add("is-dragging");
    activeCanvasPan = {
      pointerId: e.pointerId,
      mode: panMode,
      startX: e.clientX,
      startY: e.clientY,
      rectW: rect.width,
      rectH: rect.height,
      origOffX: Number(state.mathTransform?.offsetX) || 0,
      origOffY: Number(state.mathTransform?.offsetY) || 0,
      origCropX: state.activeMap ? state.activeMap.cropX : state.crop.x,
      origCropY: state.activeMap ? state.activeMap.cropY : state.crop.y,
      origManualCells:
        panMode === "painted"
          ? Array.from(state.manualCells.entries()).map(([k, v]) => {
              const [c, r] = k.split(",").map(Number);
              return { c, r, v: { ...v } };
            })
          : null,
      lastShiftCol: 0,
      lastShiftRow: 0,
      moved: false,
    };
  });

  quiltCanvas.addEventListener("pointermove", (e) => {
    if (!activeCanvasPan || e.pointerId !== activeCanvasPan.pointerId) return;
    const dx = e.clientX - activeCanvasPan.startX;
    const dy = e.clientY - activeCanvasPan.startY;
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2 && !activeCanvasPan.moved) return;
    activeCanvasPan.moved = true;
    e.preventDefault();

    if (activeCanvasPan.mode === "math" && state.activeMathPattern) {
      const nextX = Math.max(-0.75, Math.min(0.75, activeCanvasPan.origOffX + dx / activeCanvasPan.rectW));
      const nextY = Math.max(-0.75, Math.min(0.75, activeCanvasPan.origOffY + dy / activeCanvasPan.rectH));
      state.mathTransform.offsetX = Number(nextX.toFixed(3));
      state.mathTransform.offsetY = Number(nextY.toFixed(3));
      applyMathPattern(state.activeMathPattern, { record: false });
      if (mathPropsPopover && !mathPropsPopover.hidden) {
        renderMathPropsControls();
      }
    } else if (activeCanvasPan.mode === "map" && state.activeMap) {
      const tileDx = (dx / activeCanvasPan.rectW) * 512;
      const tileDy = (dy / activeCanvasPan.rectH) * 512;
      renderMapCropPreview(state.activeMap, activeCanvasPan.origCropX - tileDx, activeCanvasPan.origCropY - tileDy);
    } else if (activeCanvasPan.mode === "painted" && activeCanvasPan.origManualCells) {
      const dCol = Math.round((dx / activeCanvasPan.rectW) * state.cols);
      const dRow = Math.round((dy / activeCanvasPan.rectH) * state.rows);
      if (dCol === activeCanvasPan.lastShiftCol && dRow === activeCanvasPan.lastShiftRow) return;
      activeCanvasPan.lastShiftCol = dCol;
      activeCanvasPan.lastShiftRow = dRow;
      state.manualCells.clear();
      for (let i = 0; i < activeCanvasPan.origManualCells.length; i++) {
        const entry = activeCanvasPan.origManualCells[i];
        const nc = entry.c + dCol;
        const nr = entry.r + dRow;
        if (nc >= 0 && nc < state.cols && nr >= 0 && nr < state.rows) {
          state.manualCells.set(`${nc},${nr}`, { ...entry.v });
        }
      }
      renderQuilt();
    } else if (activeCanvasPan.mode === "crop") {
      const maxX = Math.max(0, 1 - state.crop.w);
      const maxY = Math.max(0, 1 - state.crop.h);
      const nextX = Math.max(0, Math.min(maxX, activeCanvasPan.origCropX - (dx / activeCanvasPan.rectW) * state.crop.w));
      const nextY = Math.max(0, Math.min(maxY, activeCanvasPan.origCropY - (dy / activeCanvasPan.rectH) * state.crop.h));
      state.crop.x = nextX;
      state.crop.y = nextY;
      rebuildSampleBuffer();
      computeSquareAverages();
      renderQuilt();
    }
  });

  const finishCanvasPan = (e) => {
    if (!activeCanvasPan) return;
    if (e && typeof e.pointerId === "number" && e.pointerId !== activeCanvasPan.pointerId) return;
    const pan = activeCanvasPan;
    activeCanvasPan = null;
    quiltCanvas.classList.remove("is-dragging");
    if (!pan.moved) return;

    const dx = (e ? e.clientX : pan.startX) - pan.startX;
    const dy = (e ? e.clientY : pan.startY) - pan.startY;

    if (pan.mode === "math" && state.activeMathPattern) {
      const spec = MATH_PATTERN_SPECS[state.activeMathPattern];
      recordHistory(`Repositioned ${spec ? spec.label : "pattern"}`, "math-pan");
    } else if (pan.mode === "map" && state.activeMap) {
      const mapInfo = state.activeMap;
      const deltaTilesX = ((dx / pan.rectW) * 512) / 256;
      const deltaTilesY = ((dy / pan.rectH) * 512) / 256;
      const { fx, fy } = latLonToFracTile(mapInfo.lat, mapInfo.lon, mapInfo.zoom);
      const nextCoords = fracTileToLatLon(fx - deltaTilesX, fy - deltaTilesY, mapInfo.zoom);
      loadMapAtCoords(
        { lat: nextCoords.lat, lon: nextCoords.lon, label: mapInfo.label },
        mapInfo.style,
        mapInfo.zoom,
        false, // Keep current palette while reframing!
        { record: true, closeDialog: false }
      );
    } else if (pan.mode === "painted") {
      if (pan.lastShiftCol !== 0 || pan.lastShiftRow !== 0) {
        recordHistory("Repositioned painted design");
      }
    } else if (pan.mode === "crop") {
      updateCropButtonBadge();
      recordHistory("Repositioned photo crop");
    }
  };

  quiltCanvas.addEventListener("pointerup", finishCanvasPan);
  quiltCanvas.addEventListener("pointercancel", finishCanvasPan);

  if (mapPopoverClose) {
    mapPopoverClose.addEventListener("click", closeMapPopover);
  }
  if (mapStyleSelect && mapLayerDesc) {
    mapStyleSelect.addEventListener("change", () => {
      mapLayerDesc.textContent = getGeneratorDescription(`map:${mapStyleSelect.value}`) || getGeneratorDescription("map:satellite");
    });
  }
  if (mapZoomSlider && mapZoomValue) {
    mapZoomSlider.addEventListener("input", () => {
      mapZoomValue.textContent = mapZoomSlider.value;
    });
  }
  if (mapLocationInput) {
    mapLocationInput.addEventListener("input", () => {
      pendingGeoLocation = null;
    });
  }
  if (mapUseLocationBtn) {
    mapUseLocationBtn.addEventListener("click", () => {
      loadCurrentLocationMap({ forceRefresh: true, openOnError: false });
    });
  }
  if (mapCurrentLocChip) {
    mapCurrentLocChip.addEventListener("click", () => {
      loadCurrentLocationMap({ forceRefresh: false, openOnError: false });
    });
  }
  mapQuickChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      pendingGeoLocation = null;
      if (mapLocationInput) mapLocationInput.value = chip.dataset.mapLoc || "";
      if (mapZoomSlider && chip.dataset.mapZoom) {
        mapZoomSlider.value = chip.dataset.mapZoom;
        if (mapZoomValue) mapZoomValue.textContent = chip.dataset.mapZoom;
      }
    });
  });
  if (mapForm) {
    mapForm.addEventListener("submit", (e) => {
      e.preventDefault();
      generateMapQuilt(
        mapLocationInput ? mapLocationInput.value : "",
        mapStyleSelect ? mapStyleSelect.value : "satellite",
        mapZoomSlider ? mapZoomSlider.value : 13,
        mapExtractPalette ? mapExtractPalette.checked : true
      );
    });
  }
  document.addEventListener("click", (e) => {
    if (!mapPopover || mapPopover.hidden) return;
    if (mapPopover.contains(e.target)) return;
    if (e.target === mathMenuBtn || (e.target.closest && e.target.closest("#math-menu-btn"))) return;
    closeMapPopover();
  });

  if (gridLayoutSelect) {
    gridLayoutSelect.addEventListener("change", () => {
      const nextLayout = GRID_LAYOUTS[gridLayoutSelect.value] ? gridLayoutSelect.value : "grid";
      if (nextLayout === state.gridLayout) return;
      state.gridLayout = nextLayout;
      syncGridLayoutUI();
      if (state.image) {
        computeSquareAverages();
        if (state.activeMathPattern && !state.userEditedPattern) {
          applyMathPattern(state.activeMathPattern, { record: false });
        } else {
          renderQuilt();
        }
        recordHistory(`Layout: ${getLayoutConfig(nextLayout).label}`);
      }
    });
  }

  function redrawPreviewWithOverlayOnly() {
    if (!state.image || state.palette.length === 0 || state.showingOriginal) return;
    const cols = state.cols;
    const rows = state.rows;
    const cellW = state.layoutCellW || Math.round(quiltCanvas.width / Math.max(1, cols));
    const cellH = state.layoutCellH || Math.round(quiltCanvas.height / Math.max(1, rows));
    const squarePx = Math.min(cellW, cellH);
    drawFramedQuiltToContext(quiltCtx, cols, rows, cellW, cellH, {
      grayscale: false,
      showSeams: state.showSeamLines,
    });
    drawRulerGridOverlay(quiltCtx, cols, rows, cellW, cellH, { padPx: state.framePadPx || 0 });
    drawRuleOfThirdsOverlay(quiltCtx, quiltCanvas.width, quiltCanvas.height);
    drawPaintCursorOverlay(squarePx);
  }

  function sampleFabricAtCell(cell) {
    if (!cell || !state.palette.length) return -1;
    const cfg = getLayoutConfig();
    if (cfg.stagger !== "none" && state.layoutCells.length > 0) {
      const idx =
        cell.cellIdx != null
          ? cell.cellIdx
          : state.layoutCells.findIndex((item) => item.c === cell.col && item.r === cell.row);
      if (idx >= 0 && idx < state.gridAssignments.length) {
        const pIdx = state.gridAssignments[idx];
        return pIdx >= 0 && pIdx < state.palette.length ? pIdx : -1;
      }
      return -1;
    }
    const cellIdx = cell.row * state.cols + cell.col;
    if (cellIdx < 0 || cellIdx >= state.gridAssignments.length) return -1;
    const diag = state.cellTypes[cellIdx] || 0;
    const idxA = state.gridAssignments[cellIdx];
    const idxB = state.gridAssignmentsB[cellIdx];
    if (diag === 1 && idxB >= 0) {
      const lx = Number.isFinite(cell.localX) ? cell.localX : 0.25;
      const ly = Number.isFinite(cell.localY) ? cell.localY : 0.25;
      const pick = lx + ly < 1 ? idxA : idxB;
      return pick >= 0 && pick < state.palette.length ? pick : -1;
    }
    if (diag === 2 && idxB >= 0) {
      const lx = Number.isFinite(cell.localX) ? cell.localX : 0.25;
      const ly = Number.isFinite(cell.localY) ? cell.localY : 0.25;
      const pick = ly > lx ? idxA : idxB;
      return pick >= 0 && pick < state.palette.length ? pick : -1;
    }
    return idxA >= 0 && idxA < state.palette.length ? idxA : -1;
  }

  function drawEyedropperBadge(anchorX, anchorY, pIdx) {
    if (pIdx < 0 || pIdx >= state.palette.length) return;
    const fab = state.palette[pIdx];
    const code = getFabricCode(pIdx);
    const hex = rgbToHex(fab.r, fab.g, fab.b);
    const pillW = 46;
    const pillH = 22;
    const cw = quiltCanvas.width;
    const px = Math.max(4, Math.min(cw - pillW - 4, Math.round(anchorX - pillW / 2)));
    const py = anchorY - pillH - 6 >= 4 ? Math.round(anchorY - pillH - 6) : Math.round(anchorY + 8);

    quiltCtx.save();
    quiltCtx.fillStyle = "rgba(28, 25, 20, 0.88)";
    quiltCtx.beginPath();
    if (typeof quiltCtx.roundRect === "function") {
      quiltCtx.roundRect(px, py, pillW, pillH, 11);
    } else {
      quiltCtx.rect(px, py, pillW, pillH);
    }
    quiltCtx.fill();
    quiltCtx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    quiltCtx.lineWidth = 1.25;
    quiltCtx.stroke();

    quiltCtx.fillStyle = hex;
    quiltCtx.beginPath();
    quiltCtx.arc(px + 12, py + pillH / 2, 6, 0, Math.PI * 2);
    quiltCtx.fill();
    quiltCtx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    quiltCtx.lineWidth = 1.2;
    quiltCtx.stroke();

    quiltCtx.fillStyle = "#ffffff";
    quiltCtx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    quiltCtx.textAlign = "left";
    quiltCtx.textBaseline = "middle";
    quiltCtx.fillText(code, px + 23, py + pillH / 2 + 0.5);
    quiltCtx.restore();
  }

  function drawPaintCursorOverlay(squarePx) {
    if (!state.paintMode || !paintHoverCell || squarePx <= 0) return;
    const padPx = state.framePadPx || 0;
    const isEyedropper = state.paintBrush === "eyedropper";
    const cfg = getLayoutConfig();
    if (cfg.stagger !== "none" && state.layoutCells.length > 0) {
      const cellW = state.layoutCellW || squarePx;
      const cellH = state.layoutCellH || squarePx;
      const hovered =
        paintHoverCell.cellIdx != null
          ? state.layoutCells[paintHoverCell.cellIdx]
          : state.layoutCells.find((item) => item.c === paintHoverCell.col && item.r === paintHoverCell.row);
      if (!hovered) return;
      const bx = padPx + Math.round(hovered.x0 * cellW);
      const by = padPx + Math.round(hovered.y0 * cellH);
      const bw = Math.max(2, padPx + Math.round(hovered.x1 * cellW) - bx);
      const bh = Math.max(2, padPx + Math.round(hovered.y1 * cellH) - by);
      quiltCtx.save();
      if (!isEyedropper) {
        quiltCtx.fillStyle = "rgba(29, 78, 137, 0.18)";
        quiltCtx.fillRect(bx, by, bw, bh);
      }
      quiltCtx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      quiltCtx.lineWidth = 3;
      quiltCtx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      quiltCtx.strokeStyle = isEyedropper ? "#101b29" : "#1d4e89";
      quiltCtx.lineWidth = 1.6;
      quiltCtx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      quiltCtx.restore();
      if (isEyedropper) {
        drawEyedropperBadge(bx + bw / 2, by, sampleFabricAtCell(paintHoverCell));
      }
      return;
    }
    const cols = state.cols;
    const rows = state.rows;
    const half = isEyedropper || state.paintBrush === "fill" ? 0 : Math.floor(state.paintSize / 2);
    const c0 = Math.max(0, paintHoverCell.col - half);
    const c1 = Math.min(cols - 1, paintHoverCell.col + half);
    const r0 = Math.max(0, paintHoverCell.row - half);
    const r1 = Math.min(rows - 1, paintHoverCell.row + half);

    const bx = padPx + c0 * squarePx;
    const by = padPx + r0 * squarePx;
    const bw = (c1 - c0 + 1) * squarePx;
    const bh = (r1 - r0 + 1) * squarePx;

    quiltCtx.save();
    if (isEyedropper) {
      quiltCtx.strokeStyle = "rgba(255, 255, 255, 0.95)";
      quiltCtx.lineWidth = 3;
      quiltCtx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      quiltCtx.strokeStyle = "#101b29";
      quiltCtx.lineWidth = 1.6;
      quiltCtx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      quiltCtx.restore();
      drawEyedropperBadge(bx + bw / 2, by, sampleFabricAtCell(paintHoverCell));
      return;
    }
    if (state.paintBrush === "hst") {
      // Light footprint wash + highlight ONLY the cells inside the brush where triangles actually smooth an edge!
      quiltCtx.fillStyle = "rgba(29, 78, 137, 0.08)";
      quiltCtx.fillRect(bx, by, bw, bh);

      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const diag = state.smoothableDiag[r * cols + c] || 0;
          if (diag > 0) {
            const cx = padPx + c * squarePx;
            const cy = padPx + r * squarePx;
            quiltCtx.fillStyle = "rgba(29, 78, 137, 0.28)";
            quiltCtx.fillRect(cx, cy, squarePx, squarePx);
            if (squarePx >= 8) {
              quiltCtx.strokeStyle = "rgba(255, 255, 255, 0.9)";
              quiltCtx.lineWidth = 1.5;
              quiltCtx.beginPath();
              if (diag === 1) {
                quiltCtx.moveTo(cx + 1.5, cy + squarePx - 1.5);
                quiltCtx.lineTo(cx + squarePx - 1.5, cy + 1.5);
              } else {
                quiltCtx.moveTo(cx + 1.5, cy + 1.5);
                quiltCtx.lineTo(cx + squarePx - 1.5, cy + squarePx - 1.5);
              }
              quiltCtx.stroke();
            }
          }
        }
      }
    } else if (state.paintBrush === "smooth") {
      quiltCtx.fillStyle = "rgba(47, 125, 111, 0.16)";
      quiltCtx.fillRect(bx, by, bw, bh);
    } else {
      quiltCtx.fillStyle =
        state.paintBrush === "square" ? "rgba(58, 107, 124, 0.18)" : "rgba(34, 31, 26, 0.14)";
      quiltCtx.fillRect(bx, by, bw, bh);
    }

    // Crisp dual-stroke brush outline (white halo + Puget Cobalt / teal / slate inner border)
    quiltCtx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    quiltCtx.lineWidth = 3;
    quiltCtx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    quiltCtx.strokeStyle =
      state.paintBrush === "hst"
        ? "#1d4e89"
        : state.paintBrush === "smooth"
          ? "#2f7d6f"
          : state.paintBrush === "square"
            ? "#3a6b7c"
            : "#475569";
    quiltCtx.lineWidth = 1.6;
    quiltCtx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    // Shift+Click straight-line preview from lastPaintedCell to hovered cell
    if (shiftHeld && lastPaintedCell && !activePaintStroke && state.paintBrush !== "fill") {
      const x0 = padPx + (lastPaintedCell.col + 0.5) * squarePx;
      const y0 = padPx + (lastPaintedCell.row + 0.5) * squarePx;
      const x1 = padPx + (paintHoverCell.col + 0.5) * squarePx;
      const y1 = padPx + (paintHoverCell.row + 0.5) * squarePx;
      quiltCtx.save();
      quiltCtx.setLineDash([6, 4]);
      quiltCtx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      quiltCtx.lineWidth = 3.2;
      quiltCtx.beginPath();
      quiltCtx.moveTo(x0, y0);
      quiltCtx.lineTo(x1, y1);
      quiltCtx.stroke();
      quiltCtx.strokeStyle = "#1d4e89";
      quiltCtx.lineWidth = 1.6;
      quiltCtx.beginPath();
      quiltCtx.moveTo(x0, y0);
      quiltCtx.lineTo(x1, y1);
      quiltCtx.stroke();
      quiltCtx.restore();
    }
    quiltCtx.restore();
  }

  function clientToQuiltCell(clientX, clientY) {
    const rect = quiltCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const rawFx = (clientX - rect.left) / rect.width;
    const rawFy = (clientY - rect.top) / rect.height;
    if (rawFx < 0 || rawFx > 1 || rawFy < 0 || rawFy > 1) return null;

    // Account for optional outer Border + Binding margin around the patchwork center
    const padPx = state.framePadPx || 0;
    const cw = quiltCanvas.width || 1;
    const ch = quiltCanvas.height || 1;
    const innerW = Math.max(1, cw - 2 * padPx);
    const innerH = Math.max(1, ch - 2 * padPx);
    const px = rawFx * cw - padPx;
    const py = rawFy * ch - padPx;
    if (px < 0 || px > innerW || py < 0 || py > innerH) return null;
    const fx = px / innerW;
    const fy = py / innerH;
    const gx = fx * state.cols;
    const gy = fy * state.rows;
    const cfg = getLayoutConfig();
    if (cfg.stagger !== "none" && state.layoutCells.length > 0) {
      const cellIdx = lookupLayoutCellIndex(gx, gy, state.cols, state.rows, cfg.id);
      const cell = state.layoutCells[cellIdx];
      if (!cell) return null;
      return {
        col: cell.c,
        row: cell.r,
        cellIdx,
        localX: (gx - cell.x0) / Math.max(1e-4, cell.x1 - cell.x0),
        localY: (gy - cell.y0) / Math.max(1e-4, cell.y1 - cell.y0),
      };
    }
    const col = Math.max(0, Math.min(state.cols - 1, Math.floor(gx)));
    const row = Math.max(0, Math.min(state.rows - 1, Math.floor(gy)));
    return { col, row, cellIdx: row * state.cols + col, localX: gx - col, localY: gy - row };
  }

  function ensureHstEnabledForTrianglePaint() {
    if (!state.hstEnabled) {
      state.hstEnabled = true;
      setHstPlacementMode("ratio");
      state.hstRatio = 0;
      if (hstToggle) hstToggle.checked = true;
      if (hstControls) hstControls.hidden = false;
      if (hstRatioSlider) hstRatioSlider.value = "0";
      updateQuiltDimensions();
    }
  }

  function applyFloodFill(startCol, startRow) {
    const cols = state.cols;
    const rows = state.rows;
    const cfg = getLayoutConfig();
    const targetIdx = Math.max(0, Math.min(state.palette.length - 1, state.paintFabricIdx));

    if (cfg.stagger !== "none" && state.layoutCells.length > 0) {
      const cells = state.layoutCells;
      const startCell = cells.find((item) => item.c === startCol && item.r === startRow);
      if (!startCell) return false;
      const startA = state.gridAssignments[startCell.idx] ?? 0;
      if (startA === targetIdx) return false;

      const visited = new Uint8Array(cells.length);
      const queue = [startCell];
      visited[startCell.idx] = 1;
      let changed = false;

      while (queue.length > 0) {
        const cur = queue.shift();
        if ((state.gridAssignments[cur.idx] ?? 0) !== startA) continue;
        state.manualCells.set(`${cur.c},${cur.r}`, { t: 0, a: targetIdx, b: -1 });
        changed = true;
        // Find geometrically touching neighbor tiles (shared edge of non-zero length)
        for (let i = 0; i < cells.length; i++) {
          if (visited[i]) continue;
          const nb = cells[i];
          const touchX = Math.abs(nb.x0 - cur.x1) < 1e-4 || Math.abs(cur.x0 - nb.x1) < 1e-4;
          const overlapY = Math.min(cur.y1, nb.y1) - Math.max(cur.y0, nb.y0) > 1e-4;
          const touchY = Math.abs(nb.y0 - cur.y1) < 1e-4 || Math.abs(cur.y0 - nb.y1) < 1e-4;
          const overlapX = Math.min(cur.x1, nb.x1) - Math.max(cur.x0, nb.x0) > 1e-4;
          if ((touchX && overlapY) || (touchY && overlapX)) {
            visited[i] = 1;
            queue.push(nb);
          }
        }
      }
      return changed;
    }

    const startCellIdx = startRow * cols + startCol;
    const startType = state.cellTypes[startCellIdx] || 0;
    const startA = state.gridAssignments[startCellIdx] ?? 0;
    const startB = state.gridAssignmentsB[startCellIdx] ?? -1;
    if (startType === 0 && startA === targetIdx) return false;

    // Shift+Click: global non-contiguous replace of every matching square across the entire quilt
    if (shiftHeld) {
      let changed = false;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          if ((state.cellTypes[idx] || 0) === startType && state.gridAssignments[idx] === startA && state.gridAssignmentsB[idx] === startB) {
            state.manualCells.set(`${c},${r}`, { t: 0, a: targetIdx, b: -1 });
            changed = true;
          }
        }
      }
      return changed;
    }

    // Fast O(N) head-pointer BFS flood fill (no O(N^2) Array.shift on large King quilts)
    const visited = new Uint8Array(cols * rows);
    const queueC = new Int32Array(cols * rows);
    const queueR = new Int32Array(cols * rows);
    let head = 0;
    let tail = 0;
    queueC[tail] = startCol;
    queueR[tail] = startRow;
    tail++;
    visited[startCellIdx] = 1;
    let changed = false;

    while (head < tail) {
      const c = queueC[head];
      const r = queueR[head];
      head++;
      const idx = r * cols + c;
      if ((state.cellTypes[idx] || 0) !== startType || state.gridAssignments[idx] !== startA || state.gridAssignmentsB[idx] !== startB) {
        continue;
      }
      state.manualCells.set(`${c},${r}`, { t: 0, a: targetIdx, b: -1 });
      changed = true;
      if (c + 1 < cols && !visited[idx + 1]) {
        visited[idx + 1] = 1;
        queueC[tail] = c + 1;
        queueR[tail] = r;
        tail++;
      }
      if (c - 1 >= 0 && !visited[idx - 1]) {
        visited[idx - 1] = 1;
        queueC[tail] = c - 1;
        queueR[tail] = r;
        tail++;
      }
      if (r + 1 < rows && !visited[idx + cols]) {
        visited[idx + cols] = 1;
        queueC[tail] = c;
        queueR[tail] = r + 1;
        tail++;
      }
      if (r - 1 >= 0 && !visited[idx - cols]) {
        visited[idx - cols] = 1;
        queueC[tail] = c;
        queueR[tail] = r - 1;
        tail++;
      }
    }
    return changed;
  }

  function applySmoothBrushDab(centerCol, centerRow) {
    const cfg = getLayoutConfig();
    const cols = state.cols;
    const rows = state.rows;
    const K = state.palette.length;
    if (K < 2) return false;

    const findNearestPaletteIndex = (r, g, b) => {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let p = 0; p < K; p++) {
        const pal = state.palette[p];
        const d = colorDistanceSq(r, g, b, pal.r, pal.g, pal.b);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = p;
        }
      }
      return bestIdx;
    };

    // Staggered layouts (Brick / Subway): smooth using intermediate palette squares
    if (cfg.stagger !== "none" && state.layoutCells.length > 0) {
      const cells = state.layoutCells;
      const startIdx = cells.findIndex((item) => item.c === centerCol && item.r === centerRow);
      if (startIdx < 0) return false;
      const target = cells[startIdx];
      const selfIdx = state.gridAssignments[startIdx];
      if (selfIdx < 0 || selfIdx >= K) return false;
      const selfPal = state.palette[selfIdx];
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let diffCount = 0;
      for (let i = 0; i < cells.length; i++) {
        if (i === startIdx) continue;
        const other = cells[i];
        const touchX = other.x0 <= target.x1 + 0.05 && other.x1 >= target.x0 - 0.05;
        const touchY = other.y0 <= target.y1 + 0.05 && other.y1 >= target.y0 - 0.05;
        if (!touchX || !touchY) continue;
        const oIdx = state.gridAssignments[i];
        if (oIdx >= 0 && oIdx < K && oIdx !== selfIdx) {
          const op = state.palette[oIdx];
          sumR += op.r;
          sumG += op.g;
          sumB += op.b;
          diffCount++;
        }
      }
      if (diffCount === 0) return false;
      const blendR = selfPal.r * 0.55 + (sumR / diffCount) * 0.45;
      const blendG = selfPal.g * 0.55 + (sumG / diffCount) * 0.45;
      const blendB = selfPal.b * 0.55 + (sumB / diffCount) * 0.45;
      const nextIdx = findNearestPaletteIndex(blendR, blendG, blendB);
      if (nextIdx !== selfIdx) {
        state.manualCells.set(`${centerCol},${centerRow}`, { t: 0, a: nextIdx, b: -1 });
        return true;
      }
      return false;
    }

    const total = cols * rows;
    if (total === 0 || state.gridAssignments.length < total) return false;

    const useHsts = Boolean(state.hstEnabled && cfg.supportsHst);
    const half = Math.floor(state.paintSize / 2);
    const rMin = Math.max(0, centerRow - half);
    const rMax = Math.min(rows - 1, centerRow + half);
    const cMin = Math.max(0, centerCol - half);
    const cMax = Math.min(cols - 1, centerCol + half);

    // Snapshot current grid so each pass evaluates cleanly without directional sweep bias
    const snapType = new Uint8Array(total);
    const snapA = new Int16Array(total);
    const snapB = new Int16Array(total);
    for (let i = 0; i < total; i++) {
      snapType[i] = state.cellTypes[i] || 0;
      snapA[i] = state.gridAssignments[i] ?? 0;
      snapB[i] = state.gridAssignmentsB[i] ?? -1;
    }

    const getEdgeColor = (typeArr, aArr, bArr, cc, rr, side) => {
      if (cc < 0 || cc >= cols || rr < 0 || rr >= rows) return -1;
      const i = rr * cols + cc;
      const t = typeArr[i];
      if (t === 0) return aArr[i];
      const a = aArr[i];
      const b = bArr[i] >= 0 ? bArr[i] : a;
      if (t === 1) return side === "top" || side === "left" ? a : b;
      return side === "bottom" || side === "left" ? a : b;
    };

    const workType = new Uint8Array(snapType);
    const workA = new Int16Array(snapA);
    const workB = new Int16Array(snapB);

    let changed = false;

    // Pass 1: Clean 1-cell stray nubs, pinholes, and orphaned HSTs surrounded on 3–4 sides by one color
    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        const idx = r * cols + c;
        const nCol = getEdgeColor(snapType, snapA, snapB, c, r - 1, "bottom");
        const sCol = getEdgeColor(snapType, snapA, snapB, c, r + 1, "top");
        const wCol = getEdgeColor(snapType, snapA, snapB, c - 1, r, "right");
        const eCol = getEdgeColor(snapType, snapA, snapB, c + 1, r, "left");
        const neighbors = [nCol, sCol, wCol, eCol].filter((v) => v >= 0);
        if (neighbors.length < 3) continue;

        let majColor = -1;
        let majCount = 0;
        for (let k = 0; k < neighbors.length; k++) {
          const cand = neighbors[k];
          let cnt = 0;
          for (let j = 0; j < neighbors.length; j++) {
            if (neighbors[j] === cand) cnt++;
          }
          if (cnt > majCount) {
            majCount = cnt;
            majColor = cand;
          }
        }

        if (majColor >= 0 && majCount >= 3) {
          const alreadyCleanSquare = snapType[idx] === 0 && snapA[idx] === majColor;
          if (!alreadyCleanSquare) {
            workType[idx] = 0;
            workA[idx] = majColor;
            workB[idx] = -1;
            state.manualCells.set(`${c},${r}`, { t: 0, a: majColor, b: -1 });
            changed = true;
          }
        }
      }
    }

    // Pass 2 (when HST mode is enabled): Bevel 2-color staircase steps & blocky corners into crisp 45° HSTs
    const hstPlacedHere = new Set();
    if (useHsts) {
      const detectLCorner = (cc, rr) => {
        if (cc < 0 || cc >= cols || rr < 0 || rr >= rows) return null;
        const i = rr * cols + cc;
        if (workType[i] !== 0) return null;
        const self = workA[i];
        const n = getEdgeColor(workType, workA, workB, cc, rr - 1, "bottom");
        const s = getEdgeColor(workType, workA, workB, cc, rr + 1, "top");
        const w = getEdgeColor(workType, workA, workB, cc - 1, rr, "right");
        const e = getEdgeColor(workType, workA, workB, cc + 1, rr, "left");
        if (n >= 0 && n === w && n !== self && s === self && e === self) {
          return { t: 1, a: n, b: self, self, other: n, adj1: [cc, rr - 1], adj2: [cc - 1, rr] };
        }
        if (s >= 0 && s === e && s !== self && n === self && w === self) {
          return { t: 1, a: self, b: s, self, other: s, adj1: [cc, rr + 1], adj2: [cc + 1, rr] };
        }
        if (s >= 0 && s === w && s !== self && n === self && e === self) {
          return { t: 2, a: s, b: self, self, other: s, adj1: [cc, rr + 1], adj2: [cc - 1, rr] };
        }
        if (n >= 0 && n === e && n !== self && s === self && w === self) {
          return { t: 2, a: self, b: n, self, other: n, adj1: [cc, rr - 1], adj2: [cc + 1, rr] };
        }
        return null;
      };

      for (let r = rMin; r <= rMax; r++) {
        for (let c = cMin; c <= cMax; c++) {
          const hit = detectLCorner(c, r);
          if (!hit) continue;
          const opp1 = detectLCorner(hit.adj1[0], hit.adj1[1]);
          const opp2 = detectLCorner(hit.adj2[0], hit.adj2[1]);
          const hasMutualStair =
            (opp1 && opp1.self === hit.other && opp1.other === hit.self) ||
            (opp2 && opp2.self === hit.other && opp2.other === hit.self);
          if (hasMutualStair && hit.self > hit.other) continue;

          const key = `${c},${r}`;
          const prev = state.manualCells.get(key);
          if (!prev || prev.t !== hit.t || prev.a !== hit.a || prev.b !== hit.b) {
            state.manualCells.set(key, { t: hit.t, a: hit.a, b: hit.b });
            changed = true;
          }
          hstPlacedHere.add(key);
        }
      }
    }

    // Pass 3: Intermediate palette-color feathering along straight or multi-color boundaries!
    // Uses colors from the active palette that sit between the two (or more) colors being smoothed.
    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        const key = `${c},${r}`;
        if (hstPlacedHere.has(key)) continue;
        const idx = r * cols + c;
        // Preserve already-placed HSTs on the boundary when HST mode is on
        if (workType[idx] !== 0) continue;
        const selfIdx = workA[idx];
        if (selfIdx < 0 || selfIdx >= K) continue;
        const selfPal = state.palette[selfIdx];

        let diffR = 0;
        let diffG = 0;
        let diffB = 0;
        let diffWeight = 0;
        let otherCount = 0;
        let firstOther = -1;

        const ortho = [
          [c, r - 1, "bottom", 1.0],
          [c, r + 1, "top", 1.0],
          [c - 1, r, "right", 1.0],
          [c + 1, r, "left", 1.0],
        ];
        for (let k = 0; k < ortho.length; k++) {
          const [nc, nr, side, w] = ortho[k];
          const oIdx = getEdgeColor(workType, workA, workB, nc, nr, side);
          if (oIdx >= 0 && oIdx < K && oIdx !== selfIdx) {
            const op = state.palette[oIdx];
            diffR += op.r * w;
            diffG += op.g * w;
            diffB += op.b * w;
            diffWeight += w;
            otherCount++;
            if (firstOther < 0) firstOther = oIdx;
          }
        }
        // Only smooth cells that sit directly on a color boundary
        if (diffWeight <= 0) continue;

        const avgOtherR = diffR / diffWeight;
        const avgOtherG = diffG / diffWeight;
        const avgOtherB = diffB / diffWeight;

        // Blend 58% self + 42% opposing boundary color so each side of a sharp seam steps cleanly
        // toward an intermediate palette fabric between the two colors (without flipping all the way over!)
        const blendR = selfPal.r * 0.58 + avgOtherR * 0.42;
        const blendG = selfPal.g * 0.58 + avgOtherG * 0.42;
        const blendB = selfPal.b * 0.58 + avgOtherB * 0.42;

        const candIdx = findNearestPaletteIndex(blendR, blendG, blendB);
        // Only apply if candIdx is genuinely a *different* intermediate palette color (not self, and not just
        // overwriting the entire boundary with the opposing color when no in-between color exists)
        if (candIdx !== selfIdx && (otherCount > 1 || candIdx !== firstOther)) {
          const prev = state.manualCells.get(key);
          if (!prev || prev.t !== 0 || prev.a !== candIdx) {
            state.manualCells.set(key, { t: 0, a: candIdx, b: -1 });
            changed = true;
          }
        }
      }
    }

    return changed;
  }

  function applyBrushDab(centerCol, centerRow, localX = 0.25, localY = 0.25) {
    const cols = state.cols;
    const rows = state.rows;
    const brush = state.paintBrush;

    if (brush === "fill") {
      const filled = applyFloodFill(centerCol, centerRow);
      if (filled) {
        if (state.activeMathPattern) state.userEditedPattern = true;
        sliderResizeBase = null;
      }
      return filled;
    }

    if (brush === "smooth") {
      const smoothed = applySmoothBrushDab(centerCol, centerRow);
      if (smoothed) {
        if (state.activeMathPattern) state.userEditedPattern = true;
        sliderResizeBase = null;
      }
      return smoothed;
    }

    if (brush === "color" || brush === "hst-slash" || brush === "hst-back") {
      const pIdx = Math.max(0, Math.min(state.palette.length - 1, state.paintFabricIdx));
      const cfg = getLayoutConfig();
      if (cfg.stagger !== "none") {
        const key = `${centerCol},${centerRow}`;
        const prev = state.manualCells.get(key);
        if (!prev || prev.t !== 0 || prev.a !== pIdx) {
          state.manualCells.set(key, { t: 0, a: pIdx, b: -1 });
          return true;
        }
        return false;
      }
      const half = brush === "color" ? Math.floor(state.paintSize / 2) : 0;
      let changed = false;
      for (let r = centerRow - half; r <= centerRow + half; r++) {
        for (let c = centerCol - half; c <= centerCol + half; c++) {
          if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
          const key = `${c},${r}`;
          const cellIdx = r * cols + c;
          if (brush === "color") {
            const prev = state.manualCells.get(key);
            if (!prev || prev.t !== 0 || prev.a !== pIdx) {
              state.manualCells.set(key, { t: 0, a: pIdx, b: -1 });
              changed = true;
            }
          } else {
            const diagType = brush === "hst-slash" ? 1 : 2;
            // Determine which half of the square was clicked:
            // '/' (type 1): TL is localX + localY < 1 (Half A), BR is >= 1 (Half B)
            // '\' (type 2): BL is localY > localX (Half A), TR is <= localX (Half B)
            const isHalfA = diagType === 1 ? localX + localY < 1 : localY > localX;
            const curType = state.cellTypes[cellIdx] || 0;
            const curA = state.gridAssignments[cellIdx] ?? 0;
            const curB = curType !== 0 && state.gridAssignmentsB[cellIdx] >= 0 ? state.gridAssignmentsB[cellIdx] : curA;
            const nextA = isHalfA ? pIdx : curA;
            const nextB = isHalfA ? curB : pIdx;
            state.manualCells.set(key, { t: diagType, a: nextA, b: nextB });
            changed = true;
          }
        }
      }
      if (changed) {
        if (state.activeMathPattern) state.userEditedPattern = true;
        sliderResizeBase = null;
      }
      return changed;
    }

    const half = Math.floor(state.paintSize / 2);
    const prefVal = brush === "hst" ? 2 : brush === "square" ? 1 : 0;
    let changed = false;
    for (let r = centerRow - half; r <= centerRow + half; r++) {
      for (let c = centerCol - half; c <= centerCol + half; c++) {
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
        if (brush === "auto") {
          if (state.manualCells.delete(`${c},${r}`)) changed = true;
        }
        // When painting with △ Smooth Edges, only mark cells where an HST actually smooths an edge
        if (prefVal === 2 && state.smoothableDiag.length === cols * rows && state.smoothableDiag[r * cols + c] === 0) {
          continue;
        }
        if (writeCellPaintPref(c, r, cols, rows, prefVal)) {
          changed = true;
        }
      }
    }
    if (changed && prefVal === 2) {
      ensureHstEnabledForTrianglePaint();
    }
    return changed;
  }

  function applyBrushSegment(c0, r0, c1, r1, localX = 0.25, localY = 0.25) {
    let changed = false;
    const steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
    if (steps === 0) {
      return applyBrushDab(c0, r0, localX, localY);
    }
    for (let s = 0; s <= steps; s++) {
      const col = Math.round(c0 + ((c1 - c0) * s) / steps);
      const row = Math.round(r0 + ((r1 - r0) * s) / steps);
      if (applyBrushDab(col, row, localX, localY)) changed = true;
    }
    return changed;
  }

  quiltCanvas.addEventListener("pointerdown", (e) => {
    if (!state.paintMode || !state.image || state.showingOriginal) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const cell = clientToQuiltCell(e.clientX, e.clientY);
    if (!cell) return;
    e.preventDefault();

    // Eyedropper tool (or Alt+Click while using any paint tool) samples the fabric under cursor
    if (state.paintBrush === "eyedropper" || e.altKey) {
      const pickedIdx = sampleFabricAtCell(cell);
      if (pickedIdx >= 0 && pickedIdx < state.palette.length) {
        state.paintFabricIdx = pickedIdx;
        renderPaintFabricStrip();
        if (state.paintBrush === "eyedropper") {
          setPaintBrush(lastPaintDrawBrush || "color");
        } else {
          updatePaintToolbarUI();
          redrawPreviewWithOverlayOnly();
        }
      }
      return;
    }

    try {
      quiltCanvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if synthetic event without active pointer
    }
    shiftHeld = Boolean(e.shiftKey);
    paintHoverCell = cell;
    const cellIdx = cell.row * state.cols + cell.col;
    const initialPref = sampleCellPaintPref(cell.col, cell.row, state.cols, state.rows);
    const initialDiag = state.cellTypes[cellIdx] || 0;
    activePaintStroke = {
      pointerId: e.pointerId,
      startCol: cell.col,
      startRow: cell.row,
      lastCol: cell.col,
      lastRow: cell.row,
      initialPref,
      initialDiag,
      movedCell: false,
      lockAxis: null,
    };
    // Shift+Click draws a straight line from the previous painted cell to this cell
    let changed = false;
    if (e.shiftKey && lastPaintedCell && state.paintBrush !== "fill") {
      changed = applyBrushSegment(
        lastPaintedCell.col,
        lastPaintedCell.row,
        cell.col,
        cell.row,
        cell.localX,
        cell.localY
      );
      activePaintStroke.movedCell = true;
    } else {
      changed = applyBrushDab(cell.col, cell.row, cell.localX, cell.localY);
    }
    lastPaintedCell = { col: cell.col, row: cell.row };
    if (changed) {
      renderQuilt();
    } else {
      redrawPreviewWithOverlayOnly();
    }
  });

  quiltCanvas.addEventListener("pointermove", (e) => {
    if (!state.paintMode || !state.image) return;
    shiftHeld = Boolean(e.shiftKey);
    const cell = clientToQuiltCell(e.clientX, e.clientY);
    if (!activePaintStroke) {
      if (
        (cell &&
          (!paintHoverCell ||
            cell.col !== paintHoverCell.col ||
            cell.row !== paintHoverCell.row ||
            (state.paintBrush === "eyedropper" &&
              (Math.abs((cell.localX || 0) - (paintHoverCell.localX || 0)) > 0.04 ||
                Math.abs((cell.localY || 0) - (paintHoverCell.localY || 0)) > 0.04)))) ||
        (!cell && paintHoverCell)
      ) {
        paintHoverCell = cell;
        redrawPreviewWithOverlayOnly();
      }
      return;
    }
    if (e.pointerId !== activePaintStroke.pointerId || !cell) return;
    if (state.paintBrush === "fill") return;
    e.preventDefault();

    // Hold Shift while dragging to lock to a straight horizontal, vertical, or 45° diagonal line
    let targetCol = cell.col;
    let targetRow = cell.row;
    if (e.shiftKey) {
      const snapped = snapCellToStraightAxis(
        activePaintStroke.startCol,
        activePaintStroke.startRow,
        cell.col,
        cell.row,
        activePaintStroke.lockAxis
      );
      targetCol = snapped.col;
      targetRow = snapped.row;
      if (snapped.axis) activePaintStroke.lockAxis = snapped.axis;
    } else {
      activePaintStroke.lockAxis = null;
    }

    paintHoverCell = { ...cell, col: targetCol, row: targetRow };
    if (targetCol !== activePaintStroke.lastCol || targetRow !== activePaintStroke.lastRow) {
      activePaintStroke.movedCell = true;
      const changed = applyBrushSegment(
        activePaintStroke.lastCol,
        activePaintStroke.lastRow,
        targetCol,
        targetRow,
        cell.localX,
        cell.localY
      );
      activePaintStroke.lastCol = targetCol;
      activePaintStroke.lastRow = targetRow;
      lastPaintedCell = { col: targetCol, row: targetRow };
      if (changed) {
        renderQuilt();
      } else {
        redrawPreviewWithOverlayOnly();
      }
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Shift" && !shiftHeld) {
      shiftHeld = true;
      if (state.paintMode && paintHoverCell) redrawPreviewWithOverlayOnly();
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.key === "Shift" && shiftHeld) {
      shiftHeld = false;
      if (state.paintMode && paintHoverCell) redrawPreviewWithOverlayOnly();
    }
  });

  const finishPaintStroke = (e) => {
    if (!activePaintStroke) return;
    if (e && typeof e.pointerId === "number" && e.pointerId !== activePaintStroke.pointerId) return;
    const stroke = activePaintStroke;
    activePaintStroke = null;

    // Single-cell tap with 1×1 △ brush on an already-HST cell flips its '/' <-> '\' diagonal!
    if (
      !stroke.movedCell &&
      state.paintBrush === "hst" &&
      state.paintSize === 1 &&
      stroke.initialPref >= 2 &&
      stroke.initialDiag >= 1
    ) {
      const flippedPref = stroke.initialDiag === 1 ? 4 : 3;
      writeCellPaintPref(stroke.startCol, stroke.startRow, state.cols, state.rows, flippedPref);
      renderQuilt();
      recordHistory("Flipped △ diagonal");
      return;
    }

    const activeFab = state.palette[state.paintFabricIdx];
    const fabCode = activeFab ? getFabricCode(state.paintFabricIdx) : "";
    const paintLabel =
      state.paintBrush === "color"
        ? `Painted Fabric ${fabCode}`
        : state.paintBrush === "hst-slash"
          ? `Painted / HST (Fabric ${fabCode})`
          : state.paintBrush === "hst-back"
            ? `Painted \\ HST (Fabric ${fabCode})`
            : state.paintBrush === "fill"
              ? `Flood filled Fabric ${fabCode}`
              : state.paintBrush === "smooth"
                ? "Smoothed color boundary"
                : state.paintBrush === "hst"
                ? "Triangle Paint stroke"
                : state.paintBrush === "square"
                  ? "Painted □ Squares"
                  : "Reset painted cells";
    recordHistory(paintLabel);
  };

  quiltCanvas.addEventListener("pointerup", finishPaintStroke);
  quiltCanvas.addEventListener("pointercancel", finishPaintStroke);
  quiltCanvas.addEventListener("pointerleave", () => {
    if (!state.paintMode || activePaintStroke) return;
    if (paintHoverCell) {
      paintHoverCell = null;
      redrawPreviewWithOverlayOnly();
    }
  });

  if (paintToggleBtn) {
    paintToggleBtn.addEventListener("click", () => {
      setPaintMode(!state.paintMode);
    });
  }
  if (paintClearBtn) {
    paintClearBtn.addEventListener("click", () => {
      state.paintMask.fill(0);
      state.manualCells.clear();
      state.activeMathPattern = "";
      state.activeMap = null;
      state.sourcePalette = null;
      syncMathPropsButton();
      closeMathPropsPopover();
      syncMathPropsButton();
      renderQuilt();
      recordHistory("Cleared painted areas");
    });
  }
  paintBrushBtns.forEach((btn) => {
    btn.addEventListener("click", () => setPaintBrush(btn.dataset.paintBrush));
  });
  paintSizeBtns.forEach((btn) => {
    btn.addEventListener("click", () => setPaintSize(btn.dataset.paintSize));
  });

  cropBtn.addEventListener("click", () => {
    if (state.paintMode) setPaintMode(false);
    openCropStage();
  });
  cropCancelBtn.addEventListener("click", closeCropStage);
  cropApplyBtn.addEventListener("click", applyCrop);
  cropResetBtn.addEventListener("click", () => {
    draftCrop = { x: 0, y: 0, w: 1, h: 1 };
    setCropAspectButton("free");
    renderCropCanvas();
  });
  cropAspectBtns.forEach((btn) => {
    btn.addEventListener("click", () => setCropAspectButton(btn.dataset.aspect));
  });

  // Hold to compare original image
  const showOriginal = () => {
    if (!state.image) return;
    state.showingOriginal = true;
    renderQuilt();
  };
  const showQuilt = () => {
    if (!state.showingOriginal) return;
    state.showingOriginal = false;
    renderQuilt();
  };

  compareBtn.addEventListener("pointerdown", showOriginal);
  window.addEventListener("pointerup", showQuilt);
  compareBtn.addEventListener("pointerleave", showQuilt);
  compareBtn.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") showOriginal();
  });
  compareBtn.addEventListener("keyup", showQuilt);

  // --- In-App Changelog Modal (preserves active quilt edits!) ---
  const openChangelogBtn = document.getElementById("open-changelog-btn");
  const changelogModal = document.getElementById("changelog-modal");
  const changelogModalClose = document.getElementById("changelog-modal-close");
  const changelogModalBody = document.getElementById("changelog-modal-body");
  let changelogLoaded = false;

  function closeChangelogModal() {
    if (changelogModal && changelogModal.open) changelogModal.close();
  }

  async function openChangelogModal() {
    if (!changelogModal) return;
    if (!changelogModal.open) changelogModal.showModal();
    if (changelogLoaded || !changelogModalBody) return;
    try {
      const res = await fetch(`changelog.html?v=${Date.now()}`);
      if (!res.ok) throw new Error("Failed to load changelog");
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const list = doc.querySelector(".release-list");
      if (list) {
        changelogModalBody.replaceChildren(list);
        changelogLoaded = true;
      } else {
        changelogModalBody.innerHTML = '<p class="changelog-loading">Could not load release history.</p>';
      }
    } catch {
      changelogModalBody.innerHTML =
        '<p class="changelog-loading">Could not load changelog inline. <a href="changelog.html" target="_blank" rel="noopener" class="footer-link">Open in new tab</a></p>';
    }
  }

  if (openChangelogBtn) {
    openChangelogBtn.addEventListener("click", (e) => {
      e.preventDefault();
      openChangelogModal();
    });
  }
  if (changelogModalClose) changelogModalClose.addEventListener("click", closeChangelogModal);

  // --- Feature 2: Canvas Viewport Zoom, Pan, Pinch & Live Hover Cell Inspector HUD ---
  function updateHoverCellHud(clientX, clientY) {
    if (!hoverCellHud || !state.image || state.showingOriginal || activeTouchPointers.size >= 2) {
      hideHoverCellHud();
      return;
    }
    const cell = clientToQuiltCell(clientX, clientY);
    if (!cell) {
      hideHoverCellHud();
      return;
    }

    const cfg = getLayoutConfig();
    const uDims = getUnitFinishedDims(Math.max(0.1, state.finishedSquareSize), state.gridLayout);
    let cellType = 0;
    let pA = 0;
    let pB = -1;
    let isHalf = false;

    if (cfg.stagger !== "none" && state.layoutCells.length > 0) {
      const idx =
        cell.cellIdx != null
          ? cell.cellIdx
          : state.layoutCells.findIndex((item) => item.c === cell.col && item.r === cell.row);
      const lc = idx >= 0 ? state.layoutCells[idx] : null;
      pA = idx >= 0 ? state.gridAssignments[idx] ?? 0 : 0;
      isHalf = Boolean(lc && lc.isHalf);
    } else {
      const idx = cell.row * state.cols + cell.col;
      if (idx < 0 || idx >= state.gridAssignments.length) {
        hideHoverCellHud();
        return;
      }
      cellType = state.cellTypes[idx] || 0;
      pA = state.gridAssignments[idx] ?? 0;
      pB = cellType !== 0 ? state.gridAssignmentsB[idx] ?? pA : -1;
    }

    const palA = state.palette[pA];
    const palB = cellType !== 0 && pB >= 0 ? state.palette[pB] : null;
    if (!palA) {
      hideHoverCellHud();
      return;
    }

    if (hoverHudCoord) {
      hoverHudCoord.textContent = `R${cell.row + 1} · C${cell.col + 1}`;
    }

    if (hoverHudSwatches) {
      hoverHudSwatches.replaceChildren();
      const chipA = document.createElement("span");
      chipA.className = "hover-hud-chip";
      chipA.style.backgroundColor = rgbToHex(palA.r, palA.g, palA.b);
      hoverHudSwatches.appendChild(chipA);
      if (palB) {
        const chipB = document.createElement("span");
        chipB.className = "hover-hud-chip";
        chipB.style.backgroundColor = rgbToHex(palB.r, palB.g, palB.b);
        hoverHudSwatches.appendChild(chipB);
      }
    }

    if (hoverHudName) {
      const codeA = getFabricCode(pA);
      const nameA = getFabricDisplayName(palA);
      if (palB) {
        const sep = cellType === 1 ? "/" : "\\";
        hoverHudName.textContent = `${sep} HST: ${codeA} + ${getFabricCode(pB)}`;
      } else {
        hoverHudName.textContent = `${codeA}${isHalf ? "½" : ""} · ${nameA}`;
      }
    }

    if (hoverHudPos) {
      const posX = formatMeasure((cell.col + 1) * uDims.w, state.unit);
      const posY = formatMeasure((cell.row + 1) * uDims.h, state.unit);
      hoverHudPos.textContent = `${posX} × ${posY}`;
    }

    hoverCellHud.hidden = false;
  }

  if (zoomOutBtn) {
    zoomOutBtn.addEventListener("click", () => setViewportZoom((state.viewportZoom || 1) / 1.25));
  }
  if (zoomInBtn) {
    zoomInBtn.addEventListener("click", () => setViewportZoom((state.viewportZoom || 1) * 1.25));
  }
  if (zoomFitBtn) {
    zoomFitBtn.addEventListener("click", () => setViewportZoom(1));
  }
  if (zoomPresetSelect) {
    zoomPresetSelect.addEventListener("change", () => {
      const v = parseFloat(zoomPresetSelect.value);
      if (!Number.isNaN(v)) setViewportZoom(v);
    });
  }

  if (canvasFrame) {
    canvasFrame.addEventListener(
      "wheel",
      (e) => {
        if (!state.image || state.showingOriginal || (!e.ctrlKey && !e.metaKey)) return;
        e.preventDefault();
        const factor = Math.exp(-e.deltaY * 0.0045);
        setViewportZoom((state.viewportZoom || 1) * factor, e.clientX, e.clientY);
      },
      { passive: false }
    );
  }

  let activePinchGesture = null;
  if (quiltViewportClip) {
    quiltViewportClip.addEventListener(
      "pointerdown",
      (e) => {
        if (!state.image || state.showingOriginal) return;

        if (e.pointerType === "touch") {
          activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (activeTouchPointers.size === 2) {
            e.preventDefault();
            e.stopPropagation();
            activePaintStroke = null;
            activeCanvasPan = null;
            activeViewportPan = null;
            hideHoverCellHud();
            const pts = Array.from(activeTouchPointers.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const midX = (pts[0].x + pts[1].x) / 2;
            const midY = (pts[0].y + pts[1].y) / 2;
            activePinchGesture = { startDist: Math.max(10, dist), startZoom: state.viewportZoom || 1, lastMidX: midX, lastMidY: midY };
            return;
          }
        }

        const z = state.viewportZoom || 1;
        const wantsViewportPan = e.button === 1 || (z > 1.01 && (state.panMode || spaceTempPan || !state.paintMode && !state.activeMathPattern && !state.activeMap));
        if (wantsViewportPan) {
          e.preventDefault();
          e.stopPropagation();
          try {
            quiltViewportClip.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic events
          }
          quiltCanvas.classList.add("is-dragging");
          activeViewportPan = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            origPanX: state.viewportPanX || 0,
            origPanY: state.viewportPanY || 0,
          };
        }
      },
      { capture: true }
    );

    quiltViewportClip.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch" && activeTouchPointers.has(e.pointerId)) {
        activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePinchGesture && activeTouchPointers.size === 2) {
          e.preventDefault();
          const pts = Array.from(activeTouchPointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          state.viewportPanX += midX - activePinchGesture.lastMidX;
          state.viewportPanY += midY - activePinchGesture.lastMidY;
          activePinchGesture.lastMidX = midX;
          activePinchGesture.lastMidY = midY;
          setViewportZoom(activePinchGesture.startZoom * (dist / activePinchGesture.startDist), midX, midY);
          return;
        }
      }

      if (activeViewportPan && e.pointerId === activeViewportPan.pointerId) {
        e.preventDefault();
        state.viewportPanX = activeViewportPan.origPanX + (e.clientX - activeViewportPan.startX);
        state.viewportPanY = activeViewportPan.origPanY + (e.clientY - activeViewportPan.startY);
        applyViewportTransform({ redrawRulers: true });
        return;
      }

      if (e.pointerType !== "touch") {
        updateHoverCellHud(e.clientX, e.clientY);
      }
    });

    const endClipPointer = (e) => {
      if (e.pointerType === "touch") {
        activeTouchPointers.delete(e.pointerId);
        if (activeTouchPointers.size < 2) activePinchGesture = null;
      }
      if (activeViewportPan && e.pointerId === activeViewportPan.pointerId) {
        activeViewportPan = null;
        quiltCanvas.classList.remove("is-dragging");
      }
    };

    quiltViewportClip.addEventListener("pointerup", endClipPointer);
    quiltViewportClip.addEventListener("pointercancel", endClipPointer);
    quiltViewportClip.addEventListener("pointerleave", () => {
      if (!activeViewportPan) hideHoverCellHud();
    });
  }

  // --- Automatic Local Draft Persistence (IndexedDB) so refreshes never lose edits ---
  const DRAFT_DB_NAME = "quiltcaster_studio_db";
  const DRAFT_STORE = "drafts";
  const DRAFT_KEY = "active_quilt";
  let draftSaveTimer = null;

  function openDraftDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("IndexedDB unavailable"));
        return;
      }
      const req = indexedDB.open(DRAFT_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DRAFT_STORE)) {
          db.createObjectStore(DRAFT_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function buildDraftPayload() {
    if (!state.image) return null;
    const currentTitle = getCurrentProjectTitle();
    return {
      format: PATTERN_FORMAT,
      version: PATTERN_VERSION,
      savedAt: new Date().toISOString(),
      name: state.fileName || "quilt",
      patternTitle: currentTitle,
      settings: {
        cols: state.cols,
        gridLayout: state.gridLayout,
        showSeamLines: state.showSeamLines,
        showRulerOverlay: state.showRulerOverlay,
        rulerPreset: state.rulerPreset,
        rulerSize: state.rulerSize,
        hstEnabled: state.hstEnabled,
        hstMode: state.hstMode,
        hstEdgeSensitivity: state.hstEdgeSensitivity,
        hstRatio: state.hstRatio,
        paintMaskRle: encodePaintMaskRle(),
        isBlankQuilt: state.isBlankQuilt,
        ...(serializeManualCells() ? { manualCells: serializeManualCells() } : {}),
        regionMode: state.unit === "cm" ? "metric" : "us",
        unit: state.unit,
        finishedSquareSize: state.finishedSquareSize,
        seamAllowance: state.seamAllowance,
        borderEnabled: state.borderEnabled,
        borderWidth: state.borderWidth,
        borderSource: state.borderSource,
        borderCustomHex: state.borderCustomHex,
        bindingEnabled: state.bindingEnabled,
        bindingStripIn: state.bindingStripIn,
        bindingSource: state.bindingSource,
        bindingCustomHex: state.bindingCustomHex,
        pageSize: pageSizeSelect.value,
        assemblyMode: assemblyModeSelect.value,
        crop: state.crop,
      },
      palette: state.palette.map((c) => rgbToHex(c.r, c.g, c.b)),
      ...(state.sourcePalette && state.sourcePalette.length === state.palette.length
        ? { sourcePalette: state.sourcePalette.map((c) => rgbToHex(c.r, c.g, c.b)) }
        : {}),
      ...(serializePalettePatterns() ? { palettePatterns: serializePalettePatterns() } : {}),
      activeMathPattern: state.activeMathPattern || "",
      mathParams: state.mathParams ? { ...state.mathParams } : {},
      mathTransform: state.mathTransform ? { ...state.mathTransform } : { offsetX: 0, offsetY: 0, scale: 1.0, rotate: 0 },
      mathReversePalette: Boolean(state.mathReversePalette),
      history: state.history,
      historyIndex: state.historyIndex,
      image: getImageDataUrlForSave(),
    };
  }

  function scheduleDraftSave() {
    if (!state.image) return;
    clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(async () => {
      try {
        const payload = buildDraftPayload();
        if (!payload || !payload.image) return;
        const db = await openDraftDb();
        const tx = db.transaction(DRAFT_STORE, "readwrite");
        tx.objectStore(DRAFT_STORE).put(payload, DRAFT_KEY);
      } catch {
        // Ignore storage quota or private browsing errors
      }
    }, 450);
  }

  function clearActiveDraft() {
    clearTimeout(draftSaveTimer);
    openDraftDb()
      .then((db) => {
        const tx = db.transaction(DRAFT_STORE, "readwrite");
        tx.objectStore(DRAFT_STORE).delete(DRAFT_KEY);
      })
      .catch(() => {});
  }

  async function restoreActiveDraftOnLoad() {
    try {
      const db = await openDraftDb();
      const draft = await new Promise((resolve, reject) => {
        const tx = db.transaction(DRAFT_STORE, "readonly");
        const req = tx.objectStore(DRAFT_STORE).get(DRAFT_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      if (!draft || !draft.image || typeof draft.image !== "string") return;
      if (state.image) return; // User already loaded something
      loadImageFromSrc(draft.image, draft.name || "quilt.png", {
        restore: draft,
        onError: () => clearActiveDraft(),
      });
    } catch {
      // Ignore IndexedDB errors
    }
  }

  // --- Crisp Desktop Hover & Focus Tooltips for All Toolbar & Paint Tools ---
  (function initDesktopTooltips() {
    const tipEl = document.getElementById("ui-tooltip");
    if (!tipEl) return;
    const canHover = typeof window.matchMedia === "function" && window.matchMedia("(hover: hover)").matches;
    const TOOL_SELECTOR =
      ".preview-toolbar button[title], .paint-toolbar button[title], .paint-toolbar label[title], .topbar-actions button[title], .quilt-dimensions-card button[title], .canvas-zoom-pill button[title]";
    let activeTarget = null;
    let savedTitle = "";
    let showTimer = null;
    let hideTimer = null;

    const clearNativeTitle = (el) => {
      if (!el || !el.hasAttribute("title")) return "";
      const txt = el.getAttribute("title") || "";
      el.dataset.uiTip = txt;
      el.removeAttribute("title");
      return txt;
    };

    const restoreNativeTitle = () => {
      if (activeTarget && savedTitle) {
        activeTarget.setAttribute("title", savedTitle);
      }
      savedTitle = "";
    };

    const renderTooltipText = (text) => {
      tipEl.textContent = "";
      const sepIdx = text.indexOf(" — ");
      if (sepIdx > 0) {
        const titleSpan = document.createElement("span");
        titleSpan.className = "ui-tooltip-title";
        titleSpan.textContent = text.slice(0, sepIdx);
        const descSpan = document.createElement("span");
        descSpan.className = "ui-tooltip-desc";
        descSpan.textContent = text.slice(sepIdx + 3);
        tipEl.appendChild(titleSpan);
        tipEl.appendChild(descSpan);
      } else {
        const titleSpan = document.createElement("span");
        titleSpan.className = "ui-tooltip-title";
        titleSpan.textContent = text;
        tipEl.appendChild(titleSpan);
      }
    };

    const positionTooltip = (el) => {
      const rect = el.getBoundingClientRect();
      tipEl.hidden = false;
      tipEl.classList.remove("is-visible");
      const tipRect = tipEl.getBoundingClientRect();
      const margin = 10;
      let left = rect.left + rect.width / 2 - tipRect.width / 2;
      left = Math.max(margin, Math.min(window.innerWidth - tipRect.width - margin, left));
      let top = rect.bottom + 8;
      if (top + tipRect.height > window.innerHeight - margin) {
        top = Math.max(margin, rect.top - tipRect.height - 8);
      }
      tipEl.style.left = `${Math.round(left)}px`;
      tipEl.style.top = `${Math.round(top)}px`;
      requestAnimationFrame(() => {
        if (activeTarget === el) tipEl.classList.add("is-visible");
      });
    };

    const hideTooltip = () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
      restoreNativeTitle();
      activeTarget = null;
      tipEl.classList.remove("is-visible");
      tipEl.hidden = true;
    };

    const scheduleShow = (el, immediate = false) => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
      if (activeTarget && activeTarget !== el) {
        restoreNativeTitle();
      }
      const txt = el.getAttribute("title") || el.dataset.uiTip || "";
      if (!txt) {
        hideTooltip();
        return;
      }
      activeTarget = el;
      savedTitle = clearNativeTitle(el) || txt;
      const delay = immediate || !tipEl.hidden ? 20 : 120;
      showTimer = setTimeout(() => {
        if (activeTarget !== el || !document.contains(el)) return;
        renderTooltipText(savedTitle);
        positionTooltip(el);
      }, delay);
    };

    if (canHover) {
      document.addEventListener("pointerover", (e) => {
        if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
        const target = e.target?.closest?.(TOOL_SELECTOR) || e.target?.closest?.("[data-ui-tip]");
        if (!target || target.disabled) return;
        if (target === activeTarget) return;
        scheduleShow(target);
      });

      document.addEventListener("pointerout", (e) => {
        if (!activeTarget) return;
        const rel = e.relatedTarget;
        if (rel && activeTarget.contains(rel)) return;
        hideTooltip();
      });
    }

    document.addEventListener("focusin", (e) => {
      const target = e.target?.closest?.(TOOL_SELECTOR) || e.target?.closest?.("[data-ui-tip]");
      if (!target || target.disabled) return;
      if (e.target.matches?.(":focus-visible")) {
        scheduleShow(target, true);
      }
    });

    document.addEventListener("focusout", hideTooltip);
    document.addEventListener("pointerdown", hideTooltip);
    window.addEventListener("scroll", hideTooltip, true);
    window.addEventListener("blur", hideTooltip);
  })();

  restoreActiveDraftOnLoad();
})();
