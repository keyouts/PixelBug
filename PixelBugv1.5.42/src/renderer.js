const EditorFeatures = window.PixelBugEditorFeatures;
const ImageOperations = window.PixelBugImageOperations;
const SelectionWorkflow = window.PixelBugSelectionWorkflow;
const VoxelFeatures = window.PixelBugVoxelFeatures;
const VoxelWeighting = window.PixelBugVoxelWeighting;
const WorkflowFeatures = window.PixelBugWorkflowFeatures;
const ProjectPackage = window.PixelBugProjectPackage;
const { addPngDpiMetadata, base64ToBytes, bytesToBase64, encodeGif, hexToRgb, makePngChunk, writeUint32 } = window.PixelBugExportCodecs;
const SessionRecovery = window.PixelBugSessionRecovery;
const HistoryPatches = window.PixelBugHistoryPatches;
const AccessibilityPreferences = window.PixelBugAccessibilityPreferences;
const ShortcutPreferences = window.PixelBugShortcutPreferences;
const ProjectHealth = window.PixelBugProjectHealth;
const ModPermissions = window.PixelBugModPermissions, ModCodePolicy = window.PixelBugModCodePolicy, ModWorkspace = window.PixelBugModWorkspace, DrawingTools = window.PixelBugDrawingTools, SpritesheetTools = window.PixelBugSpritesheetTools;
const PlayAuthoringState = window.PixelBugPlayAuthoringState;
const defaultPlayVisualLayers = PlayAuthoringState.defaultPlayVisualLayers;
const finiteNumber = PlayAuthoringState.finiteNumber;
const clampFiniteNumber = PlayAuthoringState.clampFiniteNumber;
const makeDialogueCharacter = PlayAuthoringState.makeDialogueCharacter;
const defaultDialogueState = PlayAuthoringState.defaultDialogueState;
const playSceneId = PlayAuthoringState.playSceneId;
const defaultPlayUiMod = PlayAuthoringState.defaultPlayUiMod;
const normalizePlayUiMod = PlayAuthoringState.normalizePlayUiMod;
const ExportPreflight = window.PixelBugExportPreflight;
const RenderWorkflow = window.PixelBugRenderWorkflow;
const CanvasFit = window.PixelBugCanvasFit;
const PixelGridCache = window.PixelBugPixelGridCache;
const StrokeRenderCache = window.PixelBugStrokeRenderCache;
const PrintAppearance = window.PixelBugPrintAppearance;
const PrintWorkspace = window.PixelBugPrintWorkspace;

const STORAGE_LAYOUT_KEY = "pixel-bug-layout";

const STORAGE_KEY = "pixel-bug-autosave";

const STORAGE_INTERFACE_COLORS_KEY = "pixel-bug-interface-colors";

const STORAGE_CANVAS_CROSSHAIR_KEY = "pixel-bug-canvas-crosshair";
const STORAGE_CANVAS_HIGH_CONTRAST_KEY = "pixel-bug-canvas-high-contrast";
const STORAGE_STABILIZE_KEY = "pixel-bug-stabilize";

const VOXEL_MODE_VIEW_LABELS = ["Front", "Right", "Back", "Left", "Top", "Bottom"];

const VOXEL_MODE_CAMERA_PRESETS = [
  { yaw: 0, pitch: 0 },
  { yaw: Math.PI / 2, pitch: 0 },
  { yaw: Math.PI, pitch: 0 },
  { yaw: -Math.PI / 2, pitch: 0 },
  { yaw: 0, pitch: -Math.PI / 2 },
  { yaw: 0, pitch: Math.PI / 2 },
  { yaw: Math.PI / 4, pitch: -Math.PI / 6 }
];
const VOXEL_MODE_TOOLS = ["paint", "erase", "pick", "orbit", "surface", "extrude", "replace", "fill", "select", "box", "line", "sphere", "cylinder", "origin", "bone-select"];
const VOXEL_MODE_MATERIALS = ["matte", "metal", "glass", "glow", "unlit"];

const SAFE_RECOVERY_MODE = new URLSearchParams(location.search).get("safeRecovery") === "1";
const MAX_AUTOSAVE_CHARS = 96 * 1024 * 1024;
const MAX_LOCAL_AUTOSAVE_CHARS = 4 * 1024 * 1024;
const MAX_PROJECT_FRAMES = 240;

const MAX_PALETTE_PRESETS = 80;
const MAX_IMPORT_FILE_BYTES = 16 * 1024 * 1024;
const MAX_IMAGE_SOURCE_PIXELS = 4096 * 4096;
const MAX_VOXEL_MODE_CANVAS_DIMENSION = 512;
const MAX_VOXEL_MODE_DEPTH = 64;
const MAX_VOXEL_MODE_CUBES = 3200000;
const VOXEL_MODE_HEAVY_CUBE_LIMIT = 5000;
const VOXEL_MODE_DRAFT_CUBE_LIMIT = 50000;

const VOXEL_MODE_DRAFT_DOT_LIMIT = 16000;

const VOXEL_MODE_IMPORT_CUBE_BUDGET = 48000;

const INTERFACE_COLOR_FIELDS = {
  paper: settingsPaperColor,
  panel: settingsPanelColor,
  soft: settingsSoftColor,
  ink: settingsInkColor,
  activeText: settingsActiveTextColor
};

const editorPreferencesController = window.PixelBugEditorPreferences.create({ storage: localStorage });

let interfaceColorSaveTimer = 0;

renderInterfacePaletteSelect();
applyInterfaceSettings();

// Preview zoom
let printPreviewZoom = 1;
let printPreviewPanX = 0;
let printPreviewPanY = 0;
let largePrintPreviewCache = null;
let largePrintPreviewDocument = null;

let largePrintPreviewView = null;
let printPreviewTool = "move";
let printLayerHistory = null;
let printImportedLayers = [];

let activePrintLayerId = "artwork";
let printLayerOrder = ["background", "template", "artwork", "guides", "cutline"];
const printLayerState = {
  background: PrintAppearance.create({ visible: true }),
  template: PrintAppearance.create({ visible: true }),
  artwork: PrintAppearance.create({ visible: true }),
  guides: PrintAppearance.create({ visible: true }),
  cutline: PrintAppearance.create({ visible: true })
};
let dialogueTypewriterStart = 0;
let dialogueRevealChars = Infinity;
let selectedDialogueCharacter = 0;

let playAnimationTimeline = null;
let playCustomAssetImports = null;

let dialogueDraftText = "";
let dialogueAddClickText = null;

const photoshopWorkflowController = window.PixelBugPhotoshopWorkflow.create({ ImageOperations, EditorFeatures, SelectionWorkflow, controls: { selectionTolerance: selectionToleranceInput, selectionStrokeMode: selectionStrokeModeSelect, layerHue: layerHueInput, layerSaturation: layerSaturationInput, layerLightness: layerLightnessInput, layerBrightness: layerBrightnessInput, layerContrast: layerContrastInput, layerGamma: layerGammaInput, paletteRemapSource: paletteRemapSourceSelect, paletteRemapTarget: paletteRemapTargetSelect, operationSource: pixelOperationSourceInput, operationTarget: pixelOperationTargetInput, operationTolerance: pixelOperationToleranceInput, operationScope: pixelOperationScopeSelect, selectionOnly: pixelOperationSelectionOnlyInput, threshold: pixelThresholdInput, thresholdLow: pixelThresholdLowInput, thresholdHigh: pixelThresholdHighInput, thresholdLowTransparent: pixelThresholdLowTransparentInput, thresholdHighTransparent: pixelThresholdHighTransparentInput, posterizeLevels: pixelPosterizeLevelsInput, gradientDark: pixelGradientDarkInput, gradientLight: pixelGradientLightInput, offsetX: pixelOffsetXInput, offsetY: pixelOffsetYInput, offsetWrap: pixelOffsetWrapInput },
  projectWidth, projectHeight, getState: () => state, getFrame: frame, getLayer: layer, getSelectionBox: () => selectionBox, getSelectionMask: () => selectionMask, setSelection: (mask, box) => { selectionMask = mask; selectionBox = box; }, applySelectionMask, selectionCombineMode, getColor: () => color, setLayerSource, setPixelDirect, paintPixel, copyPixels, pushHistory, cancelPendingHistory, renderAll, drawCanvas, updateSelectionStatus, setStatus, activePreset, getBrushSize: () => brushSize });
// Tool list
const TOOLS = [
  ["pencil", "Pencil", "B"], ["eraser", "Eraser", "E"], ["magicEraser", "Magic Eraser", "K"], ["fill", "Fill", "G"],
  ["eyedropper", "Pick Color", "I"], ["clone", "Clone Stamp", "C"], ["line", "Line", "L"], ["rect", "Rec", "R"], ["ellipse", "Ellipse", "O"], ["select", "Select", "M"], ["move", "Move", "V"], ["text", "Text", "T"]
];
const DEFAULT_PALETTE = ["#000000", "#ffffff", "#ff0000", "#00aa00", "#0055ff", "#ffff00", "#ff66cc", "#ff9900", "#8b5cf6", "#00c2c7", "#7a4a26", "#777777"];
// Shortcut map
const DEFAULT_SHORTCUTS = {
  toolPencil: "B", toolEraser: "E", toolMagicEraser: "K", toolFill: "G", toolEyedropper: "I", toolClone: "C", toolLine: "L", toolRect: "R", toolEllipse: "O", toolSelect: "M", toolMove: "V", toolText: "T",
  save: "Ctrl+S", saveAs: "Ctrl+Shift+S", open: "Ctrl+O", undo: "Ctrl+Z", redo: "Ctrl+Y", copy: "Ctrl+C", cut: "Ctrl+X", paste: "Ctrl+V", clearSelection: "Escape", deleteSelection: "Delete",
  settings: "Ctrl+,", commandPalette: "Ctrl+K"
};
const SHORTCUT_LABELS = {
  toolPencil: "Pencil", toolEraser: "Eraser", toolMagicEraser: "Magic Eraser", toolFill: "Fill", toolEyedropper: "Pick Color", toolClone: "Clone Stamp", toolLine: "Line", toolRect: "Rec", toolEllipse: "Ellipse", toolSelect: "Select", toolMove: "Move", toolText: "Text",
  save: "Save", saveAs: "Save As", open: "Open", undo: "Undo", redo: "Redo", copy: "Copy Selection", cut: "Cut Selection", paste: "Paste Selection", clearSelection: "Unselect", deleteSelection: "Delete Selection",
  settings: "Settings", commandPalette: "Commands"
};
const TOOL_SHORTCUT_ACTIONS = { toolPencil: "pencil", toolEraser: "eraser", toolMagicEraser: "magicEraser", toolFill: "fill", toolEyedropper: "eyedropper", toolClone: "clone", toolLine: "line", toolRect: "rect", toolEllipse: "ellipse", toolSelect: "select", toolMove: "move", toolText: "text" };
let shortcuts = loadShortcuts();
let listeningShortcut = null;
// Voxel schema
const {
  voxelSliceMaxForDimensions,
  defaultVoxelOrigin,
  normalizeVoxelOrigin,
  defaultVoxelViewCanvas,
  defaultVoxelViewCanvases,
  normalizeVoxelViewCanvas,
  voxelModeCleanPartId,
  voxelModeCleanPartName,
  voxelModeVector,
  defaultVoxelParts,
  normalizeVoxelParts,
  voxelModeCleanArmatureId,
  voxelModeSourceId,
  voxelModeRootTail,
  normalizeVoxelArmature,
  normalizeVoxelModeClip,
  normalizeVoxelModeStamp,
  normalizeVoxelModePoseSnapshot,
  normalizeVoxelModeAnimationFrame,
  normalizeVoxelModePoseLibrary,
  normalizeVoxelModeCameraViews,
  defaultVoxelModel,
  voxelClampDimension,
  voxelClampDepth,
  normalizeVoxelModel
} = window.PixelBugVoxelModelSchema.create({
  VOXEL_MODE_VIEW_LABELS, VOXEL_MODE_CAMERA_PRESETS, VOXEL_MODE_TOOLS,
  VOXEL_MODE_MATERIALS, MAX_PROJECT_FRAMES, MAX_VOXEL_MODE_CANVAS_DIMENSION,
  MAX_VOXEL_MODE_DEPTH, MAX_VOXEL_MODE_CUBES, VoxelWeighting, VoxelFeatures, isHexColor
});

// App state
let state = freshProject(32);
let startupRecoverySession = null;

let accessibilityPreferences = AccessibilityPreferences.apply(AccessibilityPreferences.load());
let exportPreflightController = ExportPreflight?.create?.() || null;
let tool = "pencil";
let editorPreferences = editorPreferencesController.load();
let color = editorPreferences.color;
let keyboardCursor = { x: 0, y: 0 };
let keyboardCursorVisible = false;
let keyboardSelectionAnchor = null;
let keyboardShapeStart = null;
let canvasCrosshairEnabled = loadCanvasGuideSetting(STORAGE_CANVAS_CROSSHAIR_KEY, false);
let canvasHighContrastEnabled = loadCanvasGuideSetting(STORAGE_CANVAS_HIGH_CONTRAST_KEY, true);
let stabilizeEnabled = localStorage.getItem(STORAGE_STABILIZE_KEY) === "1";

let voxelStabilizePointerState = null;

let brushSize = 1;
let showGrid = editorPreferences.showGrid;
let showOnion = editorPreferences.showOnion;
let selectedAnimationFrames = new Set([0]);
let frameSelectionAnchor = 0;
let drawing = false;
let startPixel = null;
let previewLayer = null;
let previewLayerOwner = "";
let previewLayerPoints = new Set();
let undoStack = [];
let redoStack = [];

let layerOpacityHistoryActive = false;
let importedImage = null;

let symmetryMode = "off";
let storyboardMode = false;
let selectionBox = null;
let selectionMask = null;
let selectionPath = [];
let selectionDrag = null;

let lastSelectionMask = null;
let selectionPolygonHover = null;

let shapePreviewFrame = 0;
let shapePreviewEnd = null;
let tileStampMode = false;
let activeTileId = "";
let tileRepeatController = null, terrainPaintController = null;
let frameDragIndex = -1;

let referenceImage = null;
let pixelBufferCache = new WeakMap();
const pixelPaintTracker = PixelGridCache.create();
const canvasStrokeTracker = StrokeRenderCache.create();

let voxelSimplifiedStatusShown = false;
let voxelPixelCache = null;
let voxelNeighborCache = null;
let voxelModeScreen = false;
let voxelModeCubeMap = null;
let voxelModeSurfaceFacesCache = null;
let voxelModeChunkIndex = null;
let voxelModeChunkFacesCache = new Map();
let voxelModeDirtyChunks = new Set();
let voxelModeDraftSurfaceCache = null;
let voxelModeDraftSampleCache = null;
let voxelModeDraftDirtyKeys = new Set();
let voxelModeSliceDirtyCells = new Set();
let voxelModeSliceRenderState = null;
let voxelModeGlState = null;

let voxelModeBoneDraw = { active: false, currentPartId: "", startPoint: null, startJointId: "", hoverPoint: null };
let voxelModeBoneEdit = { active: false };
let voxelModeBindPaint = { active: false };
let voxelModeWeightPaint = { active: false };

let voxelModePointerDown = false;
let voxelModeStrokeChanged = false;

let voxelModeTurntableAngle = 0;

let voxelModePreviewDirty = false, voxelModePoseFastPreview = false;
let voxelModeStrokeBefore = null;
let voxelModeSnapshotBefore = null;
let voxelModePoseInputBefore = null;

let voxelModeCountCache = null;
let voxelModeUndoStack = [];
let voxelModeRedoStack = [];
let voxelModeSelectionBox = null;
let voxelModeSelectionDrag = null;
let voxelModeSelectionClipboard = null;
let voxelModeSelectionKeys = null;
let voxelModeNoisePreviewSeed = 1, voxelModeModifierPreviewPlan = null;

let voxelModeShapeDrag = null;
let voxelModeAnimationPlaying = false;
let voxelModeAnimationFrame = 0;

let voxelModeAnimationEditingFrame = -1;

let voxelModePreviewHover = null;

let printMode = false;
let playModeScreen = false;
let modMode = false;
let touchMode = false;
let leftHandTouchMode = false;
let touchToolsCollapsed = false;
let touchPointers = new Map();
let touchPan = null;

let printTemplateImage = null;
let printTemplateFileName = "";
let printTemplateLoadId = 0;
const DEFAULT_BRUSH_LAB_SETTINGS = Object.freeze({ density: 50, patternScale: 1, sourceColor: "#000000" });
let customBrushes = [];

let activeBrushId = "square";
let brushLabSettings = { ...DEFAULT_BRUSH_LAB_SETTINGS };
let effectPreview = null;
// Mod state
let modPreviewPixels = null;

let modPreviewTimer = null;

let modPointerDown = false;
let modBrushQueue = Promise.resolve();
let modLivePreview = false;
let modIdTouched = false;
const modHistory = ModWorkspace.createHistory(48);
let playRunning = false;
let playPaused = false;
let playGameFinished = false;
let playLastFrameTime = 0;
const playSimulationClock = window.PixelBugPlayRuntimeCore.createSimulationClock();
let playJumpHeld = false;
const playJumpAssist = window.PixelBugPlayRuntimeCore.createJumpAssist();
let playTransitionCooldownUntil = 0;
let playSceneTransitionTimes = [];

const playAuthoringBoundary = window.PixelBugPlayAuthoringBoundary.create(clone);
let playDialogueActive = false;
let activeDialogueSourceId = "";
let playDialogueCompleteCallback = null;
let playNodeMessageText = "";
let playNodeMessageUntil = 0;

let playFrameRequest = null;
let playKeys = {};
const playInputPreferences = window.PixelBugPlayInputController;
let playPreferences=playInputPreferences.loadPreferences(window,"editor",accessibilityPreferences.reduceMotion);
let playPreferencesPanel=null;

let playActor = { x: 24, y: 96, vx: 0, vy: 0, grounded: true, facing: 1 };
let voxelWorldActor = null;
let voxelWorldLastCell = "";
let voxelWorldSelectedCell = null;
let voxelWorldHoverCell = null;

let voxelWorldTriggerEntered = new Set();

let playCameraX = 0;
let playTick = 0;
let playAudioElement = null;
let playGamepadInteractPressed = false;
let selectedPlayProp = -1;
let selectedPlayLayer = 2;

const MAX_MODEL_FILE_BYTES = 12 * 1024 * 1024;
const MAX_MODEL_EXTRA_BYTES = 8 * 1024 * 1024;
const MAX_MODEL_TEXTURE_PIXELS = 4096 * 4096;
const MAX_MODEL_TRIANGLES = 24000;

let gridPathCache = null;
let editorCanvasMetricsCache = null;
applyInterfaceScale();

const playFrameCanvasCache = new Map();
const compositedFrameCanvasCache = new Map();
const playSpriteCanvasCache = new Map();

let artworkCacheStamp = 0;
let printCanvasCache = null;

const projectSerializationController = window.PixelBugProjectSerialization.create({ workerUrl: "./workers/project-serializer-worker.js" });

const recoveryWorkflowController = window.PixelBugRecoveryWorkflow.create({
  storage: localStorage,
  storageKey: STORAGE_KEY,
  maxAutosaveChars: MAX_AUTOSAVE_CHARS,
  maxLocalAutosaveChars: MAX_LOCAL_AUTOSAVE_CHARS,
  safeMode: SAFE_RECOVERY_MODE,
  runWhenIdle,
  serialize: () => window.PixelBugDocuments?.serializeRecovery?.() || serializeProject(),
  serializeAsync: () => window.PixelBugDocuments?.serializeRecoveryAsync?.() || serializeProjectAsync(),
  recoverySummary: () => window.PixelBugDocuments?.recoverySummary?.(),
  saveRecovery: value => window.pixelBug.saveRecovery(value),
  clearRecovery: () => window.pixelBug.clearRecovery(),
  isInputPending: () => navigator.scheduling?.isInputPending?.(),
  isRuntimeActive: () => Boolean(playAuthoringBoundary.original),
  refreshGallery: () => window.PixelBugProjectGallery?.refresh?.(),
  syncActiveDocument: () => window.PixelBugDocuments?.syncActive?.(),
  stopRuntime: () => { if (playRunning) setPlayRunning(false); },
  setStatus,
  dirtyNames: () => window.PixelBugDocuments?.dirtyNames?.() || [],
  requestWindowClose: value => window.pixelBug.requestWindowClose(value),
  cancelWindowClose: () => window.pixelBug.cancelWindowClose(),
  saveAllDirty: () => window.PixelBugDocuments?.saveAllDirty?.(),
  completeWindowClose: () => window.pixelBug.completeWindowClose(),
  onPaused: paused => {
    if (recoveryStatusBox) recoveryStatusBox.textContent = paused ? "Automatic recovery paused for this large project. Manual project saving remains available." : "Automatic recovery resumed.";
  }
});
const modeWorkflowController = window.PixelBugModeWorkflow.create({
  deactivate: {
    mod: () => { if (modMode) setModMode(false); },
    play: () => { if (playModeScreen) setPlayModeScreen(false); },
    voxel: () => { if (voxelModeScreen) setVoxelModeScreen(false); },
    print: () => { if (printMode) setPrintMode(false); }
  }
});

const recoveryPanelController = window.PixelBugRecoveryPanel.create({
  documentRef: document,
  listElement: recoverySnapshotList,
  statusElement: recoverySnapshotStatus,
  formatBytes: value => ProjectHealth.formatBytes(value),
  listSnapshots: () => window.pixelBug.listRecoverySnapshots(),
  loadSnapshot: id => window.pixelBug.loadRecoverySnapshot(id),
  deleteSnapshot: id => window.pixelBug.deleteRecoverySnapshot(id),
  saveRecovery: value => window.pixelBug.saveRecovery(value),
  confirmAction: message => window.confirm(message),
  restoreRecovery: payload => documentWorkflowController?.restoreRecoveryText?.(payload),
  saveLocalNow,
  canSerialize: () => Boolean(window.PixelBugDocuments?.serializeRecovery),
  serializeRecovery: () => window.PixelBugDocuments.serializeRecovery(),
  recoverySummary: () => window.PixelBugDocuments.recoverySummary?.(),
  setStatus
});

// Touch layout
const quickActionsHome = document.createComment("quick actions home");
if (quickActionsDock?.parentNode) quickActionsDock.parentNode.insertBefore(quickActionsHome, quickActionsDock);

// Toolbar collapse
touchToolbarCollapseBtn.id = "touch-toolbar-collapse-btn";
touchToolbarCollapseBtn.className = "touch-toolbar-collapse-btn";
touchToolbarCollapseBtn.type = "button";
touchToolbarCollapseBtn.setAttribute("aria-controls", "touch-tools-panel");
touchToolbarCollapseBtn.addEventListener("click", () => setTouchToolbarCollapsed(!touchToolsCollapsed, true));
if (toolsPanel) {
  toolsPanel.id = toolsPanel.id || "touch-tools-panel";
  toolsPanel.insertAdjacentElement("beforebegin", touchToolbarCollapseBtn);
}

touchToggleBtn?.addEventListener("click", () => setTouchMode(!touchMode, true, leftHandTouchMode ? "left" : "right"));
touchExitBtn?.addEventListener("click", () => setTouchMode(false, true));
leftHandedToggleBtn?.addEventListener("click", () => {
  if (!touchMode) return;
  setTouchMode(true, true, leftHandTouchMode ? "right" : "left");
});
window.addEventListener("blur", resetTouchPointers);

window.addEventListener("keydown", blockBrowserZoom, { capture: true });
window.addEventListener("wheel", event => {
  if (!(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  event.stopPropagation();
}, { capture: true, passive: false });
["gesturestart", "gesturechange", "gestureend"].forEach(type => {
  window.addEventListener(type, event => event.preventDefault(), { capture: true, passive: false });
});
window.pixelBug?.onBrowserZoomBlocked?.(applyInterfaceScaleAction);

// Extension core
const PixelBug = (() => {
  const pluginApi = {
    version: "1.3.0",
    tools: new Map(),
    effects: new Map(),
    exporters: new Map(),
    panels: new Map(),
    registerTool(id, config) {
      if (!id || !config) return false;
      this.tools.set(id, { id, ...config });
      renderPluginAssets();
      return true;
    },
    registerEffect(id, config) {
      if (!id || !config?.apply) return false;
      this.effects.set(id, { id, ...config });
      syncEffectSelect();
      renderPluginAssets();
      return true;
    },
    registerExporter(id, config) {
      if (!id || !config?.run) return false;
      this.exporters.set(id, { id, ...config });
      renderPluginAssets();
      return true;
    },
    registerPanel(id, config) {
      if (!id || !config?.mount) return false;
      this.panels.set(id, { id, ...config });
      renderPluginAssets();
      return true;
    },
    activeFrame() { return frame(); },
    activeLayer() { return pixelLayerFacade(layer()); },
    project() { return state; },
    redraw() { invalidateArtworkCaches(); drawCanvas(); renderFrames(); renderLayers(); saveLocal(); },
    setStatus(message) { setStatus(String(message || "")); },
    colors() { return [...state.palette]; }
  };
  window.PixelBug = pluginApi;
  return pluginApi;
})();
// Effects stack
const CORE_EFFECTS = {
  outline: { name: "Outline", apply: pixels => outlinePixels(pixels, color || "#000000") },
  shadow: { name: "Shadow", apply: pixels => offsetPixels(pixels, 1, 1, "rgba(0,0,0,0.45)", true) },
  dither: { name: "Dither", apply: pixels => ditherPixels(pixels) },
  limitPalette: { name: "Limit Palette", apply: pixels => limitPixelsToPalette(pixels, state.palette) }
};
Object.entries(CORE_EFFECTS).forEach(([id, config]) => PixelBug.registerEffect(id, config));

// Mod helpers
let playAccessAnnouncer=null;

// Editor sessions
const playEditorSession = window.PixelBugPlayEditorSession.create({
  document,window, running:()=>playRunning, title:()=>state.name,
  projectId:()=>ensureProjectId(state), playMode:()=>state.playMode, rules:()=>window.PixelBugNodeEditor,
  tick:()=>playTick,setTick:value=>{playTick=value;},finished:()=>playGameFinished,
  setFinished:value=>{playGameFinished=value;},
  actor:()=>state.playMode.worldType==="voxel3d"?voxelWorldActor:playActor,
  camera:()=>({x:playCameraX,yaw:state.playMode.voxelWorld?.cameraAngle,
    pitch:state.playMode.voxelWorld?.cameraTilt,cellSize:state.playMode.voxelWorld?.cellSize,
    turntable:state.playMode.voxelWorld?.turntable}),
  entered:()=>[...voxelWorldTriggerEntered],checkpoint:playNodeCheckpoint,
  dialogue:()=>({active:playDialogueActive,line:state.playMode.dialogue?.currentLine,
    characterId:activeDialogueSourceId,revealChars:Number.isFinite(dialogueRevealChars)?dialogueRevealChars:10000}),
  message:()=>playNodeMessageText, pause:setPlayPaused,
  changeScene:sceneId=>{
    const target=state.playMode.scenes.find(scene=>scene.id===sceneId);
    if(!target)throw new Error("Saved scene cannot be found.");
    captureActivePlayScene();applyPlayScene(target);normalizeProject();selectedPlayProp=-1;renderPlayPanel();
  },
  applyActor:(actor,mode)=>{
    if(mode==="voxel3d")voxelWorldActor={...window.PixelBugPlayVoxelWorld.initialActor(state.playMode.voxelWorld),...actor};
    else playActor={...playActor,...actor};
  },
  applyCamera:(camera,mode)=>{
    if(mode==="voxel3d"){
      const world=state.playMode.voxelWorld;
      world.cameraAngle=camera.yaw;world.cameraTilt=camera.pitch;
      if(camera.cellSize>0)world.cellSize=camera.cellSize;
      world.turntable=camera.turntable;
    }else playCameraX=camera.x;
  },
  applyDialogue:(dialogue,replay)=>{
    playDialogueActive=dialogue.active;
    activeDialogueSourceId=dialogue.active?dialogue.characterId:"";
    dialogueRevealChars=dialogue.revealChars;
    dialogueTypewriterStart=performance.now()-dialogueRevealChars*(playPreferences.dialogueSpeed||22);
    playDialogueCompleteCallback=!replay&&dialogue.active&&dialogue.continuationId
      ?()=>window.PixelBugNodeEditor?.resumeDialogue?.():null;
  },
  applyMessage:message=>{
    playNodeMessageText=message;
    playNodeMessageUntil=performance.now()+(message?1800:0);
  },
  finishRestore:(saved,replay)=>{
    voxelWorldTriggerEntered=new Set(saved.mode==="voxel3d"?saved.entered:[]);
    playKeys={};playJumpHeld=false;window.PixelBugPlayRuntimeCore.resetJumpAssist(playJumpAssist);playGamepadInteractPressed=false;
    playTransitionCooldownUntil=performance.now()+400;
    window.PixelBugPlayRuntimeCore.resetSimulationClock(playSimulationClock);
    syncPlayNodeMessageBox();syncPlayAudio(!replay);
    if(!replay)setPlayPaused(false);
    updatePlayRuntimeInspector(true);drawPlayScene();
  },
  container:()=>document.querySelector("#play-editor-session"),
  savePortable:async(data,name)=>{
    const extension=name.endsWith(".pbreplay")?"pbreplay":"pbsave";
    const result=await window.pixelBug.saveFile({title:extension==="pbsave"?"Export Saved Game":"Export Game Replay",
      defaultPath:name,filters:[{name:"Pixel Bug session",extensions:[extension]}],data});
    return result?.ok===true;
  }
});

// Model parsing
const modelParserController = window.PixelBugModelParser.create({
  rgbToHex,
  documentRef: document,
  createImageBitmapFn: typeof createImageBitmap === "function" ? createImageBitmap : null,
  TextDecoderCtor: TextDecoder,
  maxModelFileBytes: MAX_MODEL_FILE_BYTES,
  maxModelExtraBytes: MAX_MODEL_EXTRA_BYTES,
  maxModelTexturePixels: MAX_MODEL_TEXTURE_PIXELS,
  maxModelTriangles: MAX_MODEL_TRIANGLES
});
const parseModelFile = fileOrFiles => modelParserController.parseModelFile(fileOrFiles);

// Side panels
const HEX_BYTES = Array.from({ length: 256 }, (_value, index) => index.toString(16).padStart(2, "0"));

// Smooth weights
const voxelModePointDistance = VoxelWeighting.pointDistance;
const voxelModeBoneBlendRadius = VoxelWeighting.blendRadius;

const voxelModeBoneHierarchyDepth = bone => VoxelWeighting.hierarchyDepth(bone, voxelModeBoneById);

const voxelModeCubeCenter = VoxelWeighting.cubeCenter;

// Layout controller
const dockLayout = window.PixelBugDockLayout.create({ document, window, storage: localStorage, storageKey: STORAGE_LAYOUT_KEY, rearrangeBtn, setStatus, rearrangeAllowed: () => !printMode && !playModeScreen && !voxelModeScreen && !modMode });
const { loadDockLayout, syncRearrangeAvailability, setupDockRearrange } = dockLayout;

// Print tools
const PrintSettings = window.PixelBugPrintSettings;
const { printUsesSheet, printWarnings } = PrintSettings;

const printComposition = window.PixelBugPrintComposition.create({ document, stamps: window.PixelBugPrintStampGeometry, stationery: window.PixelBugPrintStationery, contours: window.PixelBugPrintContours, products: window.PixelBugPrintProductLayouts });
const { makeCalibrationCanvas } = printComposition;

const printDocument = window.PixelBugPrintDocument.create({ composition: printComposition, stationery: window.PixelBugPrintStationery });

const printLayerCompositor = window.PixelBugPrintLayerCompositor.create({ document, PrintAppearance, stationery: window.PixelBugPrintStationery });

printLayerHistory = PrintWorkspace.createHistory({
  capture: printLayerWorkspaceSnapshot, restore: restorePrintLayerWorkspace,
  signature: snapshot => JSON.stringify({ order: snapshot.order, active: snapshot.active, imported: snapshot.imported.map(item => [item.id, item.name, item.frameIndex, item.sourceIndex]), states: snapshot.states }),
  onChange: ({ canUndo, canRedo }) => { if (printLayerUndoBtn) printLayerUndoBtn.disabled = !canUndo; if (printLayerRedoBtn) printLayerRedoBtn.disabled = !canRedo; }
});

// Event wiring
bindEditorEvents();
bindVoxelEvents();
bindPreferencesEvents();
const printPreviewInteraction = bindPrintEvents();
bindDialogueEvents();
bindPlayEvents();
bindKeyboardEvents();
bindExtensionsEvents();

// Workflow bridge
const commandPaletteOverlay = $("#command-palette-overlay");
const selectionTransformOverlay = $("#selection-transform-overlay");
const tilemapEditorOverlay = $("#tilemap-editor-overlay");
const recentProjectsOverlay = $("#recent-projects-overlay");
let animationWorkflowController = null;
let commandWorkflowController = null;
let documentWorkflowController = null;
let exportWorkflowController = null;
let paletteWorkflowController = null;
let tilemapWorkflowController = null;
let transformWorkflowController = null;

function drawOnionFrames() { animationWorkflowController?.drawOnionFrames(); }
function selectAllAnimationFrames() { animationWorkflowController?.selectAllFrames(); }
function duplicateSelectedAnimationFrames() { animationWorkflowController?.duplicateSelectedFrames(); }
function deleteSelectedAnimationFrames() { animationWorkflowController?.deleteSelectedFrames(); }
function reverseSelectedAnimationFrames() { animationWorkflowController?.reverseSelectedFrames(); }
function exportSheet() { return exportWorkflowController?.exportSheet(); }
function exportAPNG() { return exportWorkflowController?.exportAPNG(); }
function exportWebP() { return exportWorkflowController?.exportWebP(); }
function exportBatchProfile() { return exportWorkflowController?.exportBatch(); }
function openSelectionTransform() { transformWorkflowController?.open(); }
function closeSelectionTransform() { transformWorkflowController?.close(); }
function openTileMapEditor() { tilemapWorkflowController?.open(); }
function closeTileMapEditor() { tilemapWorkflowController?.close(); }
function createProjectDocument(...args) { return documentWorkflowController?.createProjectDocument(...args); }
function saveProject() { return documentWorkflowController?.saveProject(); }
function saveProjectAs() { return documentWorkflowController?.saveProjectAs(); }
function openProject() { return documentWorkflowController?.openProject(); }
function openRecentProjectsModal() { return documentWorkflowController?.openRecentProjectsModal(); }
function closeRecentProjectsModal() { documentWorkflowController?.closeRecentProjectsModal(); }
function openCommandPalette() { commandWorkflowController?.open(); }
function closeCommandPalette() { commandWorkflowController?.close(); }

function workflowCommandActions() {
  const actions = [
    { id: "file.new", label: "New Project Tab", group: "File", keywords: "new document canvas", run: () => createProjectDocument(freshProject(projectWidth(), projectHeight()), "Untitled Project") },
    { id: "file.open", label: "Open Project", group: "File", keywords: "load pxbuild", shortcut: shortcuts.open, run: openProject },
    { id: "file.save", label: "Save Project", group: "File", keywords: "write pxbuild", shortcut: shortcuts.save, run: saveProject },
    { id: "file.recent", label: "Recent Projects", group: "File", keywords: "history files", run: openRecentProjectsModal },
    { id: "export.open", label: "Open Export", group: "Export", keywords: "png gif apng webp spritesheet batch", run: openExportModal },
    { id: "export.batch", label: "Export Current Profile", group: "Export", keywords: "batch profile", run: exportBatchProfile },
    { id: "selection.color", label: "Select Current Color", group: "Selection", keywords: "matching color delete pixels tolerance", run: selectCurrentLayerColor }, { id: "selection.invert", label: "Invert Selection", group: "Selection", keywords: "inverse mask", run: () => selectionAction("invert"), enabled: () => Boolean(selectionBox) }, { id: "selection.fill", label: "Fill Selection", group: "Selection", keywords: "paint mask current color", run: () => selectionAction("fill"), enabled: () => Boolean(selectionBox) }, { id: "selection.stroke", label: "Stroke Selection", group: "Selection", keywords: "outline border current color", run: () => selectionAction("stroke"), enabled: () => Boolean(selectionBox) },
    { id: "selection.transform", label: "Transform Selection", group: "Selection", keywords: "resize scale rotate position", run: openSelectionTransform, enabled: () => Boolean(selectionBox) }, { id: "pixels.transparent", label: "Color to Transparent", group: "Pixels", keywords: "remove exact color transparency", run: () => applyPixelMatchingOperation(false) }, { id: "pixels.replace", label: "Replace Color", group: "Pixels", keywords: "source target recolor", run: () => applyPixelMatchingOperation(true) },
    { id: "pixels.threshold", label: "Threshold Layer", group: "Pixels", keywords: "black white transparency", run: applyThresholdOperation }, { id: "pixels.posterize", label: "Posterize Layer", group: "Pixels", keywords: "reduce levels", run: applyPosterizeOperation }, { id: "pixels.gradient", label: "Gradient Map", group: "Pixels", keywords: "dark light tonal recolor", run: applyGradientMapOperation }, { id: "pixels.palette", label: "Palette Map", group: "Pixels", keywords: "indexed recolor ramp", run: applyPaletteMapOperation },
    { id: "tilemap.editor", label: "Open Tile Map Editor", group: "Tilemap", keywords: "map tiled collision layers", run: openTileMapEditor },
    { id: "frame.add", label: "Add Frame", group: "Animation", keywords: "new frame", run: () => addFrame(false) },
    { id: "frame.copy", label: "Duplicate Selected Frames", group: "Animation", keywords: "copy frames", run: duplicateSelectedAnimationFrames },
    { id: "frame.delete", label: "Delete Selected Frames", group: "Animation", keywords: "remove frames", run: deleteSelectedAnimationFrames },
    { id: "frame.reverse", label: "Reverse Selected Frames", group: "Animation", keywords: "animation order", run: reverseSelectedAnimationFrames },
    { id: "mode.print", label: "Toggle Print Mode", group: "Mode", keywords: "print production", run: () => printModeBtn?.click() },
    { id: "mode.play", label: "Toggle Play Mode", group: "Mode", keywords: "game scene", run: () => playModeBtn?.click() },
    { id: "mode.voxel", label: "Toggle Voxel Mode", group: "Mode", keywords: "3d cube model", run: () => voxelModeBtn?.click() },
    { id: "mode.mod", label: "Toggle Mod Mode", group: "Mode", keywords: "extensions", run: () => modModeBtn?.click() },
    { id: "project.saveAs", label: "Save Project As", group: "Project", keywords: "file save copy path", shortcut: shortcuts.saveAs, run: saveProjectAs },
    { id: "settings.open", label: "Open Settings", group: "Settings", keywords: "theme shortcuts interface", shortcut: shortcuts.settings, run: openSettingsModal }
  ];
  TOOLS.forEach(([id, label]) => actions.push({ id: `tool.${id}`, label: `Select ${label} Tool`, group: "Tools", keywords: `${id} draw`, shortcut: shortcutForTool(id), run: () => setTool(id) }));
  return actions;
}

function setupWorkflowFeatures() {
  documentWorkflowController = window.PixelBugDocumentWorkflow.create({
    WorkflowFeatures,
    ProjectPackage,
    SessionRecovery,
    ProjectGuard: window.PixelBugProjectGuard,
    escapeHtml,
    freshProject,
    projectWidth,
    projectHeight,
    getState: authoringState,
    getStartupRecoverySession: () => startupRecoverySession,
    applyRecoveredProject,
    resetEditorHistory: resetBaseHistory,
    resetFrameSelection: () => { selectedAnimationFrames = new Set([state.activeFrame]); frameSelectionAnchor = state.activeFrame; },
    syncControls,
    renderAll,
    saveLocal,
    saveLocalNow,
    setStatus,
    parseProjectAsync,
    takeProjectParseInfo,
    makeProjectThumbnail,
    removeImportedPrintLayers,
    serializeProject,
    serializeProjectAsync,
    serializationSnapshot: projectSerializationState,
    serializeSessionAsync
  });
  animationWorkflowController = window.PixelBugAnimationWorkflow.create({
    WorkflowFeatures,
    clone,
    pushHistory,
    clampActive,
    renderAll,
    renderFrames,
    setStatus,
    drawCanvas,
    flattenedPixels,
    compositedFrameCanvas,
    getArtworkCacheStamp: () => artworkCacheStamp,
    projectWidth,
    projectHeight,
    renderScratchCtx,
    isHexColor,
    maxProjectFrames: MAX_PROJECT_FRAMES,
    getState: () => state,
    getShowOnion: () => showOnion,
    getSelectedFrames: () => selectedAnimationFrames,
    setSelectedFrames: next => { selectedAnimationFrames = next; },
    getFrameAnchor: () => frameSelectionAnchor,
    setFrameAnchor: next => { frameSelectionAnchor = next; }
  });
  exportWorkflowController = window.PixelBugExportWorkflow.create({
    WorkflowFeatures,
    EditorFeatures,
    activeAnimationClip,
    animationFrameEntriesForExport,
    animationFramesForExport,
    flattenedPixels,
    frame,
    projectWidth,
    projectHeight,
    pixelsToCanvas,
    dataUrlBase64,
    encodeGif,
    bytesToBase64,
    base64ToBytes,
    writeUint32,
    makePngChunk,
    saveBase64,
    serializeProject,
    setStatus,
    closeExportModal,
    runExportAction,
    spritesheetFrameName
  });
  transformWorkflowController = window.PixelBugTransformWorkflow.create({
    WorkflowFeatures,
    EditorFeatures,
    clone,
    extractPixels,
    currentSelectionMask,
    getSelectionBox: () => selectionBox,
    setSelectionBox: next => { selectionBox = next; },
    setSelectionMask: next => { selectionMask = next; },
    getSelectedFrames: () => selectedAnimationFrames,
    getState: () => state,
    pushHistory,
    setLayerSource,
    projectWidth,
    projectHeight,
    clampSelectionBox,
    invalidatePixelBufferCache: () => { pixelBufferCache = new WeakMap(); },
    renderAll,
    setStatus,
    flattenedPixels,
    frame,
    canvasBackgroundColor,
    canvasInkColor
  });
  tilemapWorkflowController = window.PixelBugTilemapWorkflow.create({
    WorkflowFeatures,
    getState: () => state,
    normalizeTilemapState,
    getActiveTile: activeTile,
    setActiveTileId: id => { state.tilemap.activeTileId = id; activeTileId = id; },
    renderTilemapPanel,
    saveLocal,
    saveLocalTileLibrary,
    pushHistory,
    setStatus,
    pixelsToPreviewElement,
    pixelsToCanvas,
    canvasBackgroundColor,
    canvasGridColor,
    canvasInkColor,
    dataUrlBase64
  });
  paletteWorkflowController = window.PixelBugPaletteWorkflow.create({
    WorkflowFeatures,
    SpritesheetTools,
    pushHistory,
    getState: () => state,
    maxPalettePresets: MAX_PALETTE_PRESETS,
    maxProjectFrames: MAX_PROJECT_FRAMES,
    maxImportFileBytes: MAX_IMPORT_FILE_BYTES,
    maxImageSourcePixels: MAX_IMAGE_SOURCE_PIXELS,
    activePreset,
    projectWidth,
    projectHeight,
    renderAll,
    setStatus,
    freshProject,
    blankPixels,
    rgbToHex,
    newLayer,
    setLayerSource,
    createProjectDocument,
    closeExportModal
  });
  commandWorkflowController = window.PixelBugCommandWorkflow.create({ escapeHtml, getActions: workflowCommandActions });
  documentWorkflowController.setup();
  animationWorkflowController.setup();
  exportWorkflowController.setup(); transformWorkflowController.setup();
  tilemapWorkflowController.setup(); terrainPaintController = window.PixelBugTerrainPaintWorkflow.create({ getState: () => state, getTile: () => state.tilemap?.tiles?.find(item => item.id === state.tilemap.activeTileId) || null, getProjectDimensions: () => ({width:projectWidth(),height:projectHeight()}), getVoxelDimensions: () => ({ width: voxelModel().width, height: voxelModel().depth, depth: Math.min(64,voxelModel().height) }), getVoxelCount: () => voxelModeMap().size, importTerrain: importTerrainStudioToVoxelMode, importPlayWorld: (columns, dimensions, terrainSettings) => {
    if (playRunning) return setStatus("Stop the running game before importing terrain.");
    const generated = window.PixelBugTerrainPlayWorld.convert(columns, dimensions, terrainSettings);
    if (!generated) return setStatus("No playable terrain columns were generated.");
    const existing = state.playMode.voxelWorld?.blocks?.length || 0;
    if (existing && !window.confirm(`Replace ${existing.toLocaleString()} blocks in the active Play Mode landscape with ${generated.blocks.toLocaleString()} terrain blocks? The existing scene can be restored with Undo.`)) return;
    pushHistory();
    state.playMode.worldType = "voxel3d";
    state.playMode.voxelWorld = generated.world;
    voxelWorldSelectedCell = null;
    voxelWorldHoverCell = null;
    voxelWorldActor = null;
    captureActivePlayScene();
    document.getElementById("tile-repeat-close")?.click();
    setPlayModeScreen(true);
    saveLocal();
    setStatus(`Created playable terrain: ${generated.columns} columns, ${generated.blocks} voxels${generated.limited ? " (block budget applied)" : generated.surfaceOnly ? " (surface only)" : ""}. Spawn placed on the terrain.`);
  }, applyTerrain: cubes => window.PixelBugTerrainBridge.apply(cubes, { getModel: voxelModel, getMap: voxelModeMap, setCube: voxelModeSetCube, begin: beginVoxelModeEditHistory, commit: pushVoxelModeDiffHistory, sync: syncVoxelModelFromMap, enter: () => setVoxelModeScreen(true), render: renderVoxelMode, abort: () => { voxelModeStrokeBefore = voxelModeSnapshotBefore = null; } }), saveLocal, setStatus }); terrainPaintController.setup();
  tileRepeatController = window.PixelBugTileRepeatWorkflow.create({ getState: () => state, onRefresh: () => terrainPaintController?.refresh(),
    getTile: () => state.tilemap?.tiles?.find(item => item.id === state.tilemap.activeTileId) || null,
    getCanvas: () => canvas, projectWidth, projectHeight, pushHistory, renderAll, saveLocal, setStatus,
    clearLayerSource: () => clearLayerSource(layer()), setPixel: (x, y, color) => paintPixel(x, y, color, layer().pixels),
    getActiveLayer: () => layer(), selectTile: id => { state.tilemap.activeTileId = id; activeTileId = id; renderTilemapPanel(); saveLocal(); } });
  tileRepeatController.setup(); paletteWorkflowController.setup(); commandWorkflowController.setup();
  window.PixelBugWorkflowControllers = Object.freeze({
    animation: animationWorkflowController,
    commands: commandWorkflowController,
    documents: documentWorkflowController,
    exports: exportWorkflowController,
    modes: modeWorkflowController,
    palette: paletteWorkflowController,
    preferences: editorPreferencesController,
    recoveryPanel: recoveryPanelController,
    recovery: recoveryWorkflowController,
    tilemap: tilemapWorkflowController,
    tileRepeat: tileRepeatController,
    transform: transformWorkflowController
  });
}

window.PixelBugAppApi = {
  getState: () => state,
  clone,
  cloneProject: () => { normalizeProject(); ensureProjectId(state); window.PixelBugProjectGuard.stamp(state); return clone(state); },
  getProjectId: () => ensureProjectId(state),
  projectMeta: projectMetaLabel,
  makeThumbnail: makeProjectThumbnail,
  restoreProject: restoreStoredProject,
  saveLocal,
  beginHistory: pushHistory,
  commitHistory: finalizePendingHistory,
  rollbackHistory: rollbackPendingHistory,
  undoPlay: () => $("#undo-btn")?.click(),
  redoPlay: () => $("#redo-btn")?.click(),
  setStatus,
  renderAll,
  renderPlayPanel,
  drawPlayScene,
  getPlayRuntime: playRuntimeSnapshot,
  getNodeTriggerOptions: (sceneId = state.playMode.activeSceneId) => (window.PixelBugPlayWorkspace?.triggerOptions?.(state.playMode, sceneId) || []).map(option => ({ ...option, label: option.marker ? `Voxel Touch · ${option.id}${option.sceneName?` · ${option.sceneName}`:""}` : `Object ${option.index + 1} · Frame ${option.frame + 1} · ${option.id}${sceneId === "" ? ` · ${option.sceneName}` : ""}${nodeTriggerCount(option.id) && sceneId === state.playMode.activeSceneId ? " · bound" : ""}` })),
  getSelectedNodeTriggerOption: selectedPlayPropTriggerOption,
  selectNodeTriggerObject: selectPlayPropForNodeTrigger,
  getInteractionCharacterOptions: interactionCharacterOptions,
  getTextEventOptions: textEventOptions,
  getTextEventMessage: textEventMessage,
  getSceneOptions: () => (state.playMode?.scenes || []).map(scene => ({ id: scene.id, name: scene.name })),
  getAudioOptions: () => (state.playMode?.audioLibrary || []).map(asset => ({ id: asset.id, name: asset.name, kind: asset.kind })),
  capturePlayScene: captureActivePlayScene,
  getPlayFrameCanvas: frameIndex => Number.isInteger(frameIndex) && frameIndex >= 0 && frameIndex < state.frames.length ? frameCanvas(frameIndex) : null,
  syncSceneAudio: () => syncPlayAudio(playRunning),
  stopSceneAudio: stopPlayAudio,
  playGameAudio: (assetId, options) => window.PixelBugAudioStudio?.playAsset?.(assetId, options) || false,
  stopGameAudio: scope => window.PixelBugAudioStudio?.stopGameAudio?.(scope) || false,
  switchPlayScene: sceneId => switchPlayScene(sceneId, true),
  selectPlayScene: sceneId => !playRunning && switchPlayScene(sceneId, false),
  showPlayMessage: showPlayNodeMessage,
  startPlayDialogue: startPlayDialogueAtLine,
  setPlayCheckpoint: setPlayNodeCheckpoint,
  movePlayActor: movePlayActorBy,
  finishPlayMode: finishPlayNodeGraph
};

window.PixelBugAudioStudio?.mount?.(window.PixelBugAppApi);
loadDockLayout();
loadTouchMode();
syncStabilizeControl();
const restoredLocalProject = loadLocal();
if (restoredLocalProject) setStatus("Restored local autosave.");
else if (SAFE_RECOVERY_MODE) {
  recoveryWorkflowController.setPaused(true, false);
  if (recoveryStatusBox) recoveryStatusBox.textContent = "Automatic recovery is paused for this recovery session. Existing recovery data is preserved.";
  setStatus("Started without automatic recovery after repeated renderer crashes. Autosave is paused for this recovery session.");
}
setupWorkflowFeatures();
setupVoxelModeTabs();
setupTools();
syncControls();
requestAnimationFrame(() => renderAll({ persist: false }));
if (!restoredLocalProject && !SAFE_RECOVERY_MODE) runWhenIdle(() => loadRecoveryFile(), 1500);
runStartupTasks([
  loadExtensionPrefs,
  loadLocalTileLibrary,
  renderBrushLab,
  renderTilemapPanel,
  renderVoxelModePalette,
  
  syncEffectSelect,
  restoreModDraft,
  renderPluginAssets,
  setupDockRearrange,
  updatePixelizerLabels,
  updateVoxelLabels,
  clearPixelizerPreview
]);
const themeObserver = new MutationObserver(() => {
  gridPathCache = null;
  drawCanvas();
  drawPlayPreview();
  clearPixelizerPreview();
  drawVoxelPreview?.();
  drawVoxelModeSlice?.();
  drawVoxelModePreview?.();
  drawPrintPreview?.();
  invalidateArtworkCaches();
  if (printPreviewOverlay && !printPreviewOverlay.hidden) scheduleLargePrintPreviewDraw?.();
});
themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

selectionCopyBtn?.addEventListener("click", () => selectionAction("copy"));
selectionCutBtn?.addEventListener("click", () => selectionAction("cut"));
selectionPasteBtn?.addEventListener("click", () => selectionAction("paste"));
selectionDeleteBtn?.addEventListener("click", () => selectionAction("delete"));
selectionAllBtn?.addEventListener("click", selectAllPixels);
selectionOpaqueBtn?.addEventListener("click", selectOpaquePixels);
selectionReselectBtn?.addEventListener("click", reselectPixels);
selectionColorBtn?.addEventListener("click", selectCurrentLayerColor);
[[selectionInvertBtn, "invert"], [selectionFillBtn, "fill"], [selectionStrokeBtn, "stroke"], [selectionBorderBtn, "border"]].forEach(([button, action]) => button?.addEventListener("click", () => selectionAction(action)));
selectionFlipHBtn?.addEventListener("click", () => selectionAction("flipH"));
selectionFlipVBtn?.addEventListener("click", () => selectionAction("flipV"));
selectionRotateBtn?.addEventListener("click", () => selectionAction("rotate"));
selectionClearBtn?.addEventListener("click", () => selectionAction("clear"));
selectionGrowBtn?.addEventListener("click", () => morphSelection(1));
selectionShrinkBtn?.addEventListener("click", () => morphSelection(-1));
frameTagInput?.addEventListener("input", () => { frame().tag = String(frameTagInput.value || "").slice(0, 32); renderFrames(); saveLocal(); });
animationClipSelect?.addEventListener("change", () => { state.animation.activeClipId = animationClipSelect.value; renderAnimationControls(); saveLocal(); });
animationClipNewBtn?.addEventListener("click", createAnimationClip);
animationClipSaveBtn?.addEventListener("click", saveAnimationClip);
animationClipDeleteBtn?.addEventListener("click", deleteAnimationClip);
animationDurationApplyBtn?.addEventListener("click", applyAnimationRangeDuration);
animationLinkCelBtn?.addEventListener("click", linkActiveCelToPrevious);
animationUnlinkCelBtn?.addEventListener("click", unlinkActiveCel);
layerAlphaLockInput?.addEventListener("change", () => { pushHistory(); activeLayerRecord().alphaLock = layerAlphaLockInput.checked; renderAll(); setStatus(layerAlphaLockInput.checked ? "Alpha lock enabled." : "Alpha lock disabled."); });
layerClippingInput?.addEventListener("change", () => { pushHistory(); activeLayerRecord().clipping = layerClippingInput.checked; renderAll(); setStatus(layerClippingInput.checked ? "Clipping enabled." : "Clipping disabled."); });
layerMergeDownBtn?.addEventListener("click", mergeLayerDown);
layerFlattenBtn?.addEventListener("click", flattenFrameLayers);
layerFlipHBtn?.addEventListener("click", () => transformActiveLayer("flipH"));
layerFlipVBtn?.addEventListener("click", () => transformActiveLayer("flipV"));
layerRotateBtn?.addEventListener("click", () => transformActiveLayer("rotate"));
layerAdjustBtn?.addEventListener("click", adjustActiveLayerColor);
layerDesaturateBtn?.addEventListener("click", desaturateActiveLayer); layerInvertColorBtn?.addEventListener("click", invertActiveLayerColors);
canvasCropSelectionBtn?.addEventListener("click", () => cropProjectCanvas(EditorFeatures.maskBounds(currentSelectionMask(), projectWidth(), projectHeight())));
canvasTrimBtn?.addEventListener("click", trimProjectCanvas);
canvasResizeSpaceBtn?.addEventListener("click", resizeProjectSpace);
canvasResampleBtn?.addEventListener("click", resampleProjectNearest);
canvasScalePercentSelect?.addEventListener("change", applyCanvasScalePercent);
canvasScaleMultiplierInput?.addEventListener("change", applyCanvasScaleMultiplier);
canvasFlipHBtn?.addEventListener("click", () => transformProjectCanvas("flipH"));
canvasFlipVBtn?.addEventListener("click", () => transformProjectCanvas("flipV"));
canvasRotateBtn?.addEventListener("click", () => transformProjectCanvas("rotate"));
paletteExtractBtn?.addEventListener("click", extractProjectPalette);
paletteRampBtn?.addEventListener("click", addPaletteRamp);
paletteSortHueBtn?.addEventListener("click", () => sortActivePalette("hue"));
paletteSortValueBtn?.addEventListener("click", () => sortActivePalette("value"));
paletteRemapBtn?.addEventListener("click", remapPaletteFrames);
paletteSwapBtn?.addEventListener("click", swapPaletteFrames); pixelRemoveColorBtn?.addEventListener("click", () => applyPixelMatchingOperation(false)); pixelReplaceColorBtn?.addEventListener("click", () => applyPixelMatchingOperation(true));
[[pixelThresholdBtn, applyThresholdOperation], [pixelPosterizeBtn, applyPosterizeOperation], [pixelGradientBtn, applyGradientMapOperation], [pixelPaletteMapBtn, applyPaletteMapOperation], [pixelOffsetBtn, offsetActiveLayer]].forEach(([button, action]) => button?.addEventListener("click", action));

refBtn?.addEventListener("click", () => {
  if (!referenceImage) {
    refInput.click();
    return;
  }
  referenceImage = null;
  refBtn.setAttribute("aria-pressed", "false");
  drawCanvas();
});

refInput?.addEventListener("change", e => {
  const file = e.target.files?.[0];
  if (!file) return;
  const img = new Image();
  const objectUrl = URL.createObjectURL(file);
  img.onload = () => {
    referenceImage = img;
    URL.revokeObjectURL(objectUrl);
    refBtn.setAttribute("aria-pressed", "true");
    drawCanvas();
  };
  img.onerror = () => URL.revokeObjectURL(objectUrl);
  img.src = objectUrl;
});

storyBtn?.addEventListener("click", () => {
  storyboardMode = !storyboardMode;
  storyBtn.setAttribute("aria-pressed", String(storyboardMode));
  renderStoryboard();
});

symmetryModeSelect?.addEventListener("change", e => {
  symmetryMode = ["off", "vertical", "horizontal", "both", "quad"].includes(e.target.value) ? e.target.value : "off";
  setStatus(symmetryMode === "off" ? "Symmetry off." : `${e.target.options[e.target.selectedIndex].textContent} symmetry on.`);
});
tilemapSelect?.addEventListener("change", e => { state.tilemap.activeTileId = e.target.value; activeTileId = e.target.value; renderTilemapPanel(); saveLocal(); });
tilemapSaveBtn?.addEventListener("click", saveSelectionAsTile);
tilemapDeleteBtn?.addEventListener("click", deleteActiveTile);
tilemapStampBtn?.addEventListener("click", () => { tileStampMode = !tileStampMode; renderTilemapPanel(); setStatus(tileStampMode ? "Tile stamping on." : "Tile stamping off."); });

const setupCollapsibleCards = (...args) => dockLayout.setupCollapsibleCards(...args);

// Section toggles
window.addEventListener("DOMContentLoaded", () => {
  setupCollapsibleCards(".play-section-grid > .play-card", "h3", "pixelbug-play-collapse");
});

window.addEventListener("beforeunload", () => {
  recoveryWorkflowController.beforeUnload(() => {
    if (voxelModeScreen) syncVoxelModeAnimationFrameFromModel();
  });
});
window.pixelBug?.onWindowCloseRequested?.(handleWindowCloseRequest);
window.addEventListener("load", () => window.pixelBug?.signalWindowCloseReady?.(), { once: true });
