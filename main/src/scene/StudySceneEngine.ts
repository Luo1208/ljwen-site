import { beijingDate } from '../lib/beijing';
import { runResilientQueued } from '../lib/resilientFetch';
import { arrange } from '../study/bench.js';
import { engrave, meterCorners } from '../study/lettering.js';
import * as THREE from 'three';
import { racingShoes } from './racingShoes';
import { loadBibs, runningCabinet } from './runningCabinet';
import { keycaps } from './keycaps';
import { fitTurntable } from './turntable';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import alphabetWallManifestJson from '../data/alphabetWallManifest.json';
import score from '../data/radioScore.json';
import { answerAt, travel } from '../data/radioEnding';
import {
  ARTWORK_INSPECT_STATIONS,
  BOOK_VOLUMES,
  DEFAULT_VINYL_TRACKS,
  INITIAL_STICKY_TODOS,
  isTomorrowSignedToday,
  JOURNAL_SPREADS,
  LEFT_GALLERY_TOUR,
  PINBOARD_NOTES,
  RIGHT_GALLERY_TOUR,
  TROPHY_SHELF_TOUR,
  type MonitorDisplayMode,
  type StationId,
  type StickyTodoItem,
  type VinylTrackManifestItem,
} from '../data/studyData';
import { AlphabetFairyWallSystem, type AlphabetWallManifest } from './alphabetFairyWall';
import {
  createGlassesLensMaterial,
  createSoftShadowTexture,
  createSteamMaterial,
  enhanceDynamicPropMaterial,
  injectCyclesDualLightmap,
  loadCyclesHDRItoPMREM,
  blendStudyReflections,
  type BoxEnvUniforms,
  type CyclesLightmapUniforms,
} from './boxEnvAndShaders';
import { FilmGrainEffect } from './glassesEffect';
import { LivingRainWindowSystem } from './livingRainWindow';
import {
  AntiqueClockDialCanvas,
  createCorrespondenceFolioTexture,
  createJournalSpreadTexture,
  createStickyNoteTexture,
  createTomorrowWaybillTexture,
  createVinylLabelTexture,
  HostOledCanvas,
  KeyboardOledCanvas,
  MonitorCanvasRenderer,
  NixieDigitCanvas,
  type DesktopPreviewSnapshot,
  type MonitorPowerState,
} from './monitorCanvas';
import { HygienicTextureLoader } from './texturePipeline';

export interface HoverPayload {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface MonitorRect {
  left: number;
  top: number;
  width: number;
  height: number;
  locked: boolean;
}

export interface EngineTelemetry {
  fps: number;
  paceMode: '60fps' | '30fps-idle';
  drawCalls: number;
  triangles: number;
  exposure: number;
  lampMix: number;
  eyeAdaptation: number;
  zoomDist: number;
  preGateBytes: number;
  postGateBytes: number;
  freedBitmapMB: number;
  texturesLoaded: number;
  screenMode: 'Off' | 'Booting' | 'Shutting Down' | 'CanvasTexture 3D' | 'Pixel-Locked React DOM';
  station: StationId;
  glassesOn: boolean;
  turntablePlaying: boolean;
  monitorPower: MonitorPowerState;
  displayMode: MonitorDisplayMode;
  monitorBrightness: number;
}

export interface InteractionEvent {
  type:
    | 'lamp-toggle'
    | 'book-select'
    | 'book-open-channel'
    | 'monitor-channel'
    | 'page-turn'
    | 'mate-wiggle'
    | 'glasses-toggle'
    | 'turntable-toggle'
    | 'vinyl-track'
    | 'vinyl-entry'
    | 'host-click'
    | 'host-toggle'
    | 'host-knob'
    | 'window-click'
    | 'monitor-boot'
    | 'monitor-shutdown'
    | 'monitor-btn'
    | 'monitor-btn-aux'
    | 'monitor-dial'
    | 'monitor-click'
    | 'tomorrow-flaps'
    | 'tomorrow-box'
    | 'cat-pet'
    | 'walkie-talkie'
    | 'bike-spin'
    | 'ball-roll'
    | 'ball-bounce'
    | 'shoe-tap'
    | 'trophy-spin'
    | 'vinyl-console'
    | 'keyboard-tap'
    | 'sky-candle'
    | 'demogorgon'
    | 'sticky-click'
    | 'sticky-toggle'
    | 'sticky-all-done'
    | 'folio-copy'
    | 'folio-github'
    | 'alphabet-spell'
    | 'fairy-click'
    | 'chime-brush'
    | 'clock-chime'
    | 'starry-whisper'
    | 'pin-note'
    | 'pin-clue-complete';
  payload?: string | number | boolean | Record<string, unknown>;
}

export interface EngineCallbacks {
  onProgress: (ratio: number, loadedBytes: number, stageLabel: string) => void;
  onReady: (totalPreGateBytes: number) => void;
  onStationChange: (station: StationId) => void;
  onMonitorRect: (rect: MonitorRect) => void;
  onMonitorDisplayChange?: (
    mode: MonitorDisplayMode,
    brightness: number,
    power: MonitorPowerState,
    osdBanner?: string | null,
  ) => void;
  onSpatialCamera?: (yawRad: number, station: StationId, deckDirection: number) => void;
  onHover: (hover: HoverPayload | null) => void;
  onTelemetry: (t: EngineTelemetry) => void;
  onInteractionEvent: (ev: InteractionEvent) => void;
  transmissionTime: () => number | null;
  onRadioContact: (pan: number) => void;
  getAudioMeter?: () => { level: number; bins: number[] };
  isSoundEnabled?: () => boolean;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

interface InteractiveHandle {
  id: string;
  label: string;
  object: THREE.Object3D;
  onClick: (hit: THREE.Intersection) => void;
  kind: string;
  bookIndex?: number;
  shoeIndex?: number;
}

interface CameraPreset {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  minZoom: number;
  maxZoom: number;
}

/**
 * V10 Focused Precision Station Presets (ZERO region camera hijacks like `gallery` or `lounge`!):
 * Left wall, right bookcase, and lounge are explored seamlessly via free panoramic look/zoom/pan
 * with direct per-object in-place interactions!
 */
const CAMERA_PRESETS: Record<StationId, CameraPreset> = {
  overview: {
    pos: new THREE.Vector3(-0.06, 0.49, 1.94),
    target: new THREE.Vector3(0.08, 0.25, -0.08),
    fov: 35,
    minZoom: 0.56,
    maxZoom: 1.28,
  },
  monitor: {
    pos: new THREE.Vector3(-0.03, 0.360, 0.585),
    target: new THREE.Vector3(-0.03, 0.355, -0.189),
    fov: 30,
    minZoom: 0.85,
    maxZoom: 1.25,
  },
  books: {
    pos: new THREE.Vector3(0.24, 0.24, 0.46),
    target: new THREE.Vector3(0.40, 0.075, -0.14),
    fov: 31,
    minZoom: 0.72,
    maxZoom: 1.32,
  },
  journal: {
    pos: new THREE.Vector3(-.381, .403, .363),
    target: new THREE.Vector3(-.42, .021, .162),
    fov: 31,
    minZoom: 0.72,
    maxZoom: 1.30,
  },
  folio: {
    // Crisp reading closeup directly over the refined A5 3D cotton Reply Card (`Folio_TopSheet`), 100% clear of spectacles!
    pos: new THREE.Vector3(0.402, 0.292, 0.254),
    target: new THREE.Vector3(0.402, 0.007, 0.074),
    fov: 29,
    minZoom: 0.72,
    maxZoom: 1.30,
  },
  host: {
    // Intimate hardware-deck closeup so all 3 brass toggles, LEDs, rotary knob & 3D OLED are effortless to operate!
    pos: new THREE.Vector3(0.575, 0.134, 0.26),
    target: new THREE.Vector3(0.67, 0.066, -0.18),
    fov: 25,
    minZoom: 0.76,
    maxZoom: 1.35,
  },
  runners: {
    pos: new THREE.Vector3(-1.53, -.256, .572),
    target: new THREE.Vector3(-2.06, -.428, .522),
    fov: 29, minZoom: .76, maxZoom: 1.28,
  },
  bib: {
    pos: new THREE.Vector3(-1.536, -.205, .54),
    target: new THREE.Vector3(-2.136, -.205, .54),
    fov: 24, minZoom: .39, maxZoom: 1,
  },
  turntable: {
    pos: new THREE.Vector3(0.532, 0.31, 0.516),
    target: new THREE.Vector3(0.671, 0.043, 0.156),
    fov: 30,
    minZoom: 0.76,
    maxZoom: 1.35,
  },
  window: {
    // Q6-4 Shifted gently right (+X) so upper-right brass wind chime sits cleanly at ~61% X, well left of the top-right nav links!
    pos: new THREE.Vector3(0.02, 0.84, 0.30),
    target: new THREE.Vector3(0.02, 0.82, -1.04),
    fov: 37,
    minZoom: 0.72,
    maxZoom: 1.24,
  },
  sticky: {
    // Centered warm closeup directly on the curved 3D `Lamp_StickyNote` (tracks V15B 4.8cm left lamp clearance!)
    pos: new THREE.Vector3(-0.348, 0.365, 0.32),
    target: new THREE.Vector3(-0.404, 0.342, -0.015),
    fov: 28,
    minZoom: 0.76,
    maxZoom: 1.25,
  },
  // V13 Q4-A Perpendicular Museum Close-Ups for All Left-Wall Prints, Pinboard, Dual Posters & Right-Wall Treasures!
  'photo-pb': {
    pos: new THREE.Vector3(-0.36, 0.907, 1.80),
    target: new THREE.Vector3(-2.405, 0.907, 1.80),
    fov: 30,
    minZoom: 0.58,
    maxZoom: 1.22,
  },
  'photo-osako': {
    pos: new THREE.Vector3(-1.14, 0.594, 0.971),
    target: new THREE.Vector3(-2.383, 0.592, 0.971),
    fov: 30,
    minZoom: 0.60,
    maxZoom: 1.24,
  },
  'photo-messi': {
    // Slightly low-centered to frame both Messi lifting #10 and the Bernabéu 92' ticket stub at his foot!
    pos: new THREE.Vector3(-0.88, 0.638, 0.54),
    target: new THREE.Vector3(-2.392, 0.635, 0.54),
    fov: 30,
    minZoom: 0.58,
    maxZoom: 1.24,
  },
  'photo-vingegaard': {
    pos: new THREE.Vector3(-1.14, 0.594, 0.11),
    target: new THREE.Vector3(-2.382, 0.592, 0.11),
    fov: 30,
    minZoom: 0.60,
    maxZoom: 1.24,
  },
  pinboard: {
    // Full-height legible view of all 6 high-DPI tactile life notes (`FloorLamp_L` auto-fades cleanly!)
    pos: new THREE.Vector3(-0.84, 0.787, -0.52),
    target: new THREE.Vector3(-2.406, 0.787, -0.52),
    fov: 30,
    minZoom: 0.54,
    maxZoom: 1.22,
  },
  'poster-gta6': {
    // Perpendicular front view of `LEONIDA VI` (`FloorLamp_L` auto-fades cleanly!)
    pos: new THREE.Vector3(-1.619, 0.676, 0.56),
    target: new THREE.Vector3(-1.619, 0.676, -0.874),
    fov: 30,
    minZoom: 0.60,
    maxZoom: 1.24,
  },
  'poster-reverie': {
    pos: new THREE.Vector3(1.395, 0.675, 0.56),
    target: new THREE.Vector3(1.395, 0.675, -0.874),
    fov: 30,
    minZoom: 0.60,
    maxZoom: 1.24,
  },
  'starry-night': {
    pos: new THREE.Vector3(0.48, 1.24, 1.09),
    target: new THREE.Vector3(2.362, 1.24, 1.09),
    fov: 30,
    minZoom: 0.58,
    maxZoom: 1.24,
  },
  'wall-clock': {
    // Intimate clockmaker closeup showing live 1 Hz blued-steel second hand + swinging brass pendulum (`FloorLamp_R` auto-fades!)
    pos: new THREE.Vector3(0.46, 1.20, 1.92),
    target: new THREE.Vector3(2.31, 1.20, 1.92),
    fov: 30,
    minZoom: 0.56,
    maxZoom: 1.24,
  },
  'photo-huashan': {
    // Elevated three-quarter front closeup strictly clear of both the right bookcase (`z <= 0.53`) and side-table books (`z >= 0.76`)!
    pos: new THREE.Vector3(1.36, 0.04, 0.71),
    target: new THREE.Vector3(1.856, -0.068, 0.676),
    fov: 29,
    minZoom: 0.62,
    maxZoom: 1.25,
  },
  // V15A: Refined independent museum closeups — zero neighbor intrusion & glare-free Ballon d'Or engraving!
  'trophy-alhilm': {
    pos: new THREE.Vector3(-1.42, 0.205, 1.00),
    target: new THREE.Vector3(-2.13, 0.150, 0.98),
    fov: 26.5,
    minZoom: 0.65,
    maxZoom: 1.25,
  },
  'trophy-ballon': {
    // Clean isolated museum portrait aimed slightly toward +Z (0% bike intrusion) with specular highlight shifted cleanly above `Lionel Messi / 2023`!
    pos: new THREE.Vector3(-1.49, 0.192, 0.435),
    target: new THREE.Vector3(-2.14, 0.184, 0.545),
    fov: 24.5,
    minZoom: 0.62,
    maxZoom: 1.25,
  },
  'trophy-bike': {
    // V15B: Centered collector framing after +4.2cm right shift (0% Ballon d'Or overlap, crisp drivetrain showcase!)
    pos: new THREE.Vector3(-1.31, 0.194, 0.132),
    target: new THREE.Vector3(-2.11, 0.158, 0.088),
    fov: 25.0,
    minZoom: 0.65,
    maxZoom: 1.25,
  },
  bench: {
    pos: new THREE.Vector3(-.90, .18, 1.92),
    target: new THREE.Vector3(-2.14, -.26, 1.96),
    fov: 37, minZoom: .6, maxZoom: 1.32,
  },
  cipher: {
    pos: new THREE.Vector3(-1.02, 1.42, .60),
    target: new THREE.Vector3(-2.42, 1.495, .54),
    fov: 39, minZoom: .8, maxZoom: 1.32,
  },
  'tomorrow-box': {
    // Shelf-eye-level closeup framing the parcel slightly left-of-center so the archival slip
    // rests cleanly beside it on desktop without covering the thermal waybill or live cinnabar stamp!
    pos: new THREE.Vector3(0.86, -0.32, 0.28),
    target: new THREE.Vector3(1.66, -0.535, 0.22),
    fov: 30,
    minZoom: 0.72,
    maxZoom: 1.25,
  },
};

const THRESHOLD_ENTRY_POS = new THREE.Vector3(-0.06, 0.505, 2.12);
const THRESHOLD_ENTRY_TARGET = new THREE.Vector3(0.08, 0.26, -0.08);
const HOST_SWITCH_X = [.0245, .0375, .0505];
const WINDOW_HIDDEN_STATIONS = new Set<StationId>([
  'starry-night', 'wall-clock', 'runners', 'bib',
  'photo-pb', 'photo-osako', 'photo-messi', 'photo-vingegaard',
  'pinboard', 'photo-huashan', 'tomorrow-box', 'bench', 'cipher',
  'trophy-alhilm', 'trophy-ballon', 'trophy-bike',
]);
const DPR_TIERS = [1.5, 1.25, 1.0] as const;

export class StudySceneEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly roomPass: RenderPass;
  private deckFrameReady = false;
  private deckEyeAdaptation = 0;
  private readonly grainEffect: FilmGrainEffect;
  private readonly texLoader: HygienicTextureLoader;
  private readonly gltfLoader: GLTFLoader;

  // Zero-extra-render FramebufferTexture copy ONLY used while wearing 3D optical spectacles
  private glassesCopyTex!: THREE.FramebufferTexture;
  private readonly glassesLensScene: THREE.Scene;
  private glassesLensMat!: THREE.ShaderMaterial;
  private glassesDeskGroup: THREE.Object3D | null = null;
  private glassesShadowDisc: THREE.Mesh | null = null;
  private glassesWornRig: THREE.Group | null = null;
  private glassesFrameMeshes: THREE.Object3D[] = [];

  // Diegetic interactive paper/OLED materials
  private stickyNoteMat: THREE.MeshStandardMaterial | null = null;
  private stickyTodos: StickyTodoItem[] = INITIAL_STICKY_TODOS.map((item) => ({ ...item }));
  private stickyHoveredRow = -1;

  private folioSheetMat: THREE.MeshStandardMaterial | null = null;
  private folioCopiedTimer = 0;
  private folioHoveredZone: 'email' | 'github' | null = null;

  // Shared Dual-Atlas Cycles Uniforms
  private readonly sharedUniforms: BoxEnvUniforms = {
    uLampMix: { value: 1.0 },
    uSpecOccStrength: { value: 1.0 },
  };
  private roomCyclesUniforms!: CyclesLightmapUniforms;
  private heroCyclesUniforms!: CyclesLightmapUniforms;
  private seating = false;
  private enteredAt = -Infinity;
  private firstLightPending = false;

  private warmEnv: THREE.Texture | null = null;
  private warmEnvUniform: { value: THREE.Texture } | null = null;
  private lmRoomCold: THREE.Texture | null = null;
  private lmHeroCold: THREE.Texture | null = null;
  private lmRoomWarm: THREE.Texture | null = null;
  private lmHeroWarm: THREE.Texture | null = null;
  private warmLightingReady = false;
  private warmLightingPromise: Promise<void> | null = null;
  private desiredLampOn = false;
  private snapWarmOnReady = false;
  private coldEnv!: THREE.Texture;
  private softShadowTex: THREE.CanvasTexture;

  // Dynamic 2D CanvasTexture Controllers
  private monitorCanvas: MonitorCanvasRenderer;
  private antiqueClockCanvas: AntiqueClockDialCanvas;
  private nixieCanvases: NixieDigitCanvas[] = [];
  private kbOledCanvas: KeyboardOledCanvas;
  private hostOledCanvas: HostOledCanvas;
  private lastHostOledRender = 0;
  private tomorrowWaybillMat: THREE.MeshStandardMaterial | null = null;
  private vinylLabelMat: THREE.MeshStandardMaterial | null = null;
  private journalPageMat: THREE.MeshStandardMaterial | null = null;
  private pinCluesFound = new Set<string>();
  private pinCipherTriggered = false;

  // V12/V13 Hero Systems (Alphabet Fairy Wall, Wind Chime, Pendulum Clock, Floor-Lamp Auto-Fade, Monitor Chin Hardware)
  private alphabetWall: AlphabetFairyWallSystem | null = null;
  private wallClockPendulum: THREE.Object3D | null = null;
  private wallClockImpulse = 0;
  private wallClockClickToggle = false;
  private windChimeRoot: THREE.Object3D | null = null;
  private windChimeClapper: THREE.Object3D | null = null;
  private chimeOuterAngleX = 0;
  private chimeOuterAngleZ = 0;
  private chimeOuterVelX = 0;
  private chimeOuterVelZ = 0;
  private chimeInnerAngleX = 0;
  private chimeInnerAngleZ = 0;
  private chimeInnerVelX = 0;
  private chimeInnerVelZ = 0;

  // V13 Q6-3: Unbaked warm emissive materials (PicLight_Diffuser, PBPicLight_Diffuser, Lamp_ShadeInner, Cabinet LEDs) modulated cleanly by uLampMix!
  private lampModulatedEmissives: { mat: THREE.MeshStandardMaterial; baseIntensity: number }[] = [];
  private voileSheerMats: THREE.MeshStandardMaterial[] = [];
  private readonly voileColdColor = new THREE.Color('#6880a4');
  private readonly voileWarmColor = new THREE.Color('#454d5a');

  // V13 Q4-A: Felix-style automatic camera-proximity fade-out for FloorLamp_L & FloorLamp_R (ZERO artwork occlusion!)
  private floorLampLParts: THREE.Mesh[] = [];
  private floorLampRParts: THREE.Mesh[] = [];
  private floorLampLFade = { value: 1.0 };
  private floorLampRFade = { value: 1.0 };
  private floorLampLAlpha = 1.0;
  private floorLampRAlpha = 1.0;

  // V13 Q2-A: Physical Monitor Chin Hardware (Power Button + Power Ring LED + 3 Tactile Buttons + Rotary Dial)
  private monPowerRingMat: THREE.MeshStandardMaterial | null = null;
  private monPowerBtnNode: THREE.Object3D | null = null;
  private monPowerBtnBaseZ = 0;
  private monPowerBtnDip = 0;
  private monTacBtns: { node: THREE.Object3D; baseZ: number; dip: number }[] = [];
  private monRotaryPivot: THREE.Object3D | null = null;
  private monRotaryTargetZ = 0;
  private monRotaryCurZ = 0;
  private monitorDisplayMode: MonitorDisplayMode = 'precision';
  private monitorBrightnessIdx = 2; // [0.72, 0.86, 1.00]
  private monitorOsdBanner: string | null = null;
  private monitorOsdTimer = 0;
  private monitorShutSec = 0;

  // Live lightweight accent lights (strictly specular on baked meshes + dynamic props + 6-point night glows!)
  private hemiLight!: THREE.HemisphereLight;
  private lampKeyLight!: THREE.PointLight;
  private lampOuterRimLight!: THREE.PointLight;
  private leftGalleryLight!: THREE.PointLight;
  private windowCoolLight!: THREE.DirectionalLight;
  private foilMoonSpot!: THREE.SpotLight;
  private skyCandleLight!: THREE.PointLight;
  private demoRiftLight!: THREE.PointLight;
  private tomorrowSlitLight!: THREE.PointLight;
  private nixieGlowLight!: THREE.PointLight;
  private walkieLedLight!: THREE.PointLight;
  private inspectFillLight!: THREE.PointLight;
  private monitorGlowLight!: THREE.PointLight;
  private monitorGlowMix = 0.0;
  private alphaLettersMat: THREE.MeshStandardMaterial | null = null;
  private alphaWireMat: THREE.MeshStandardMaterial | null = null;

  // Dynamic Shaders & Animated Scene Handles
  private livingWindow: LivingRainWindowSystem | null = null;
  private windowZoomMix = 0.0;
  private steamMat!: THREE.ShaderMaterial;
  private dustMat!: THREE.ShaderMaterial;
  private monitorScreenMesh!: THREE.Mesh;
  private monitorGlassMat!: THREE.MeshPhysicalMaterial;

  // Interactive Desk & Room Prop Nodes
  private bookNodes: {
    node: THREE.Object3D;
    baseZ: number;
    currentSlide: number;
    hover: boolean;
    selected: boolean;
  }[] = [];
  private shoeNodes: {
    node: THREE.Object3D;
    baseX: number;
    baseRotY: number;
    currentPull: number;
    hover: boolean;
    pulled: boolean;
  }[] = [];
  private cabinet?: ReturnType<typeof runningCabinet>;
  private cabinetColumn = 1;
  private rearShoe = false;
  private ballonDorRoot: THREE.Object3D | null = null;
  private ballonSpinVel = 0;
  private alHilmRoot: THREE.Object3D | null = null;
  private alHilmSpinVel = 0;

  private turntableSpinPivot: THREE.Object3D | null = null;
  private turntableArmPivot: THREE.Object3D | null = null;
  private turntableKnobNode: THREE.Object3D | null = null;
  private turntableKnobBaseRotY = 0;
  private turntableKnobTargetRot = 0;
  private turntableKnobCurRot = 0;
  private deck: ReturnType<typeof fitTurntable> | undefined;

  // Diegetic Mini Host physical switches, LEDs & rotary knob
  private hostTogglePivots: (THREE.Object3D | null)[] = [null, null, null];
  private hostToggleCurAngle = [-.52, -.52, .52];
  private hostToggleState = [false, false, true]; // monitor starts off
  private hostLedMats: (THREE.MeshStandardMaterial | null)[] = [null, null, null];
  private hostKnobPivot: THREE.Object3D | null = null;
  private hostKnobTargetZ = 0;
  private hostKnobCurZ = 0;
  private hostNodeIdx = 0;
  private hostLegend?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly cabinetFill = { value: 0 };
  private readonly runners = racingShoes(this.sharedUniforms.uLampMix, this.cabinetFill);

  private mateStrawPivot: THREE.Object3D | null = null;
  private mateStrawBaseRotZ = 0;
  private mateWiggleEnergy = 0;
  private mateSteamBoost = 0;
  private keycaps?: ReturnType<typeof keycaps>;
  private kbTapCount = 0;
  private walkieLedMat: THREE.MeshStandardMaterial | null = null;
  private walkieFlashTimer = 0;
  private demoRiftMat: THREE.MeshStandardMaterial | null = null;
  private demoHead: THREE.Object3D | null = null;
  private demoRestPitch = 0;
  private shelfLight = new THREE.Vector2();
  private demoPulseTimer = 0;
  private skyFlameMat: THREE.MeshStandardMaterial | null = null;
  private skyFlameMeshes: { mesh: THREE.Object3D; baseScale: THREE.Vector3 }[] = [];
  private skySwellTimer = 0;

  private walkieShowActive = false;
  private walkieShowNight = false;
  private radioTime = -1;
  private radioFrameAt = 0;
  private radioEnd = score.nightEnd;
  private radioFraming = 0;
  private radioCloseup = 0;
  private radioShelf = 0;
  private radioLift = 0;
  private radioRelease = 0;
  private radioRestart = false;
  private radioArrival = 0;
  private radioPush = 0;
  private radioTakeover = false;
  private handoff: { pos: THREE.Vector3; dir: THREE.Vector3; fov: number; age: number } | null = null;
  private radioSpill = [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)];
  private inspectLightVec = new THREE.Vector4(-1.72, 0.80, -0.52, 0.0);

  // V14 Q1 Cold-to-Warm Optical Entry State (starts pre-warmed in cold midnight threshold pose!)
  private tomorrowFlapF: THREE.Object3D | null = null;
  private tomorrowFlapB: THREE.Object3D | null = null;
  private tomorrowFlapFBaseZ = 0;
  private tomorrowFlapBBaseZ = 0;
  private tomorrowGlowMat: THREE.MeshStandardMaterial | null = null;
  private tomorrowOpen = false;
  private tomorrowOpenMix = 0;
  private tomorrowPhase: 'idle' | 'flying' | 'opening' | 'revealed' = 'idle';
  private tomorrowRevealTimer = 0;
  private catRoot: THREE.Object3D | null = null;
  private catYawNode: THREE.Object3D | null = null;
  private catBaseScale = new THREE.Vector3(1, 1, 1);
  private catBaseYawY = 0;
  private catTargetYawOff = 0;
  private catCurYawOff = 0;
  private catPetStage = 0;
  private catAnimTimer = 0;
  private catAnimKind: 0 | 1 | 2 | 3 = 0;
  private vinylFeaturedLp: THREE.Object3D | null = null;
  private vinylLpBaseX = 0;
  private vinylLpHover = false;
  private vinylLpPullTimer = 0;
  private vinylLpCurPull = 0;
  private bikeRearWheel: THREE.Object3D | null = null;
  private bikeSpinVel = 0;
  private triondaBall: THREE.Object3D | null = null;
  private triondaSphere: THREE.Object3D | null = null;
  private triondaBasePos = new THREE.Vector3();
  private triondaShadowDisc: THREE.Mesh | null = null;
  private triondaY = 0;
  private triondaVy = 0;
  private triondaBouncesLeft = 0;
  private triondaSquash = 0;
  private triondaSpinAxis = new THREE.Vector3(0.4, 0.25, -0.88).normalize();
  private triondaSpinVel = 0;
  private nixieColonMeshes: THREE.Mesh[] = [];

  // Raycasting & Handles
  private interactives: InteractiveHandle[] = [];
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2(-9, -9);
  private pointerClient = { x: 0, y: 0 };
  private hoveredId: string | null = null;

  // Core State
  private station: StationId = 'overview';
  private activeChannel = 0;
  private monitorPower: MonitorPowerState = 'off';
  private monitorBootSec = 0;
  private hasColdBooted = false;
  private monitorIsWarmWake = false;
  private desktopSnapshot: DesktopPreviewSnapshot = {};
  private reading = false;
  private loopStarted = false;
  private contextLost = false;
  private lampTarget = 1.0;
  private lampMix = 1.0;
  private eyeAdaptation = 0.0;
  private glassesOn = false;
  private glassesAnimT = 0.0; // Linear 0..1 over 0.24s with strict mutual exclusion (ZERO double glasses!)
  private glassesMix = 0.0;
  private turntablePlaying = false;
  private turntableArmMix = 0.0;
  private vinylTrackIdx = 0;
  private vinylTracks: readonly VinylTrackManifestItem[] = DEFAULT_VINYL_TRACKS;
  private currentSpread = 0;
  private rightLeaf = false;
  private leafShift = 0;
  private clockDay = '';
  private entryComplete = false;

  // Zero-Jump Spherical + Curved-Arc Flight Engine & Anti-Vertigo Room Swivel
  private camPos = CAMERA_PRESETS.overview.pos.clone();
  private camTarget = CAMERA_PRESETS.overview.target.clone();
  private camStartPos = CAMERA_PRESETS.overview.pos.clone();
  private camStartDir = new THREE.Vector3(0, 0, -1);
  private camGoalPos = CAMERA_PRESETS.overview.pos.clone();
  private camGoalDir = new THREE.Vector3(0, 0, -1);
  private camGoalTarget = CAMERA_PRESETS.overview.target.clone();
  private camStartYaw = 0;
  private camStartPitch = 0;
  private camGoalYaw = 0;
  private camGoalPitch = 0;
  private camArcMid = new THREE.Vector3();
  private camHasArc = false;
  private camStartFov = CAMERA_PRESETS.overview.fov;
  private camGoalFov = CAMERA_PRESETS.overview.fov;
  private camFlightT = 1.0;
  private camFlightDur = 0.88;
  private lastSpatialEmit = 0;
  private orbitYaw = 0;
  private orbitPitch = 0;
  private targetOrbitYaw = 0;
  private targetOrbitPitch = 0;
  private panOffset = new THREE.Vector2(0, 0);
  private targetPanOffset = new THREE.Vector2(0, 0);
  private zoomFactor = 1.0;
  private targetZoomFactor = 1.0;
  private windowLookOffset = new THREE.Vector2(0, 0);
  private breathWeight = 1.0;
  private savedOverviewLook = { yaw: 0, pitch: 0, zoom: 1.0, panX: 0, panY: 0 };
  private isDragging = false;
  private isPanning = false;
  private dragMoved = false;
  private activePointerId: number | null = null;
  private hoverDirty = false;
  private lastDrag = { x: 0, y: 0 };

  // Pacing & Telemetry
  private rafId = 0;
  private disposed = false;
  private lastFrameMs = 0;
  private elapsed = 0;
  private lastActivityTime = 0;
  private lastRenderTime = 0;
  private idlePacing = false;
  private frameCounter = 0;
  private fpsSampleTime = 0;
  private measuredFps = 60;
  private lastTelemetryEmit = 0;
  private lastSceneCalls = 0;
  private lastSceneTris = 0;
  private lastClockSecond = -1;
  private monitorDomLocked = false;
  private preGateGlbBytes = 0;
  private postGateBytes = 0;
  private canvasRect: DOMRect | null = null;
  private activeFrameCount = 0;
  private activeFrameEma = 16.7;
  private slowFrameStreak = 0;
  private fastFrameStreak = 0;
  private lastDprChangeMs = 0;
  private maxDpr = 1.5;
  private currentDpr = 1.5;
  private readonly _camFwd = new THREE.Vector3();
  private readonly _camDown = new THREE.Vector3();
  private readonly _tmpVecA = new THREE.Vector3();
  private readonly _tmpVecB = new THREE.Vector3();
  private readonly _tmpVecC = new THREE.Vector3();
  private readonly _tmpVecD = new THREE.Vector3();
  private readonly _tmpSph = new THREE.Spherical();
  private readonly _drawBuf = new THREE.Vector2();
  private reducedMotion = false;
  private readonly motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  private onMotionPreference = () => {
    this.reducedMotion = this.motionPreference.matches;
  };
  private expectedPreGateBytes = import.meta.env.DEV ? 7_600_000 : 4_750_000;
  private loadStage = '加载高写实 Cycles 双光影书房…';

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.onMotionPreference();
    this.motionPreference.addEventListener('change', this.onMotionPreference);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.maxDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.currentDpr = this.maxDpr;
    const dpr = this.currentDpr;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070b12');

    this.camera = new THREE.PerspectiveCamera(this.computeAdaptiveFov(CAMERA_PRESETS.overview.fov), width / height, 0.015, 20);
    // Both entry variants start in the live room, with the lamp off.
    this.camPos.copy(THRESHOLD_ENTRY_POS);
    this.camTarget.copy(THRESHOLD_ENTRY_TARGET);
    this.lampTarget = 0.0;
    this.lampMix = 0.0;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    const drawBuf = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(drawBuf);
    this.glassesCopyTex = new THREE.FramebufferTexture(
      Math.max(1, Math.round(drawBuf.x)),
      Math.max(1, Math.round(drawBuf.y)),
    );
    this.glassesCopyTex.minFilter = THREE.LinearFilter;
    this.glassesCopyTex.magFilter = THREE.LinearFilter;
    this.glassesLensScene = new THREE.Scene();
    this.glassesLensScene.add(new THREE.HemisphereLight('#ffe0b5', '#364a68', 1.35));
    const glassRimLight = new THREE.DirectionalLight('#ffd292', 2.0);
    glassRimLight.position.set(-1.0, 1.2, 1.5);
    this.glassesLensScene.add(glassRimLight);
    const glassFillLight = new THREE.DirectionalLight('#9ab8e8', 0.85);
    glassFillLight.position.set(1.2, 0.4, 1.2);
    this.glassesLensScene.add(glassFillLight);

    // At 1.5× the desk is already supersampled. Avoid a second multisample
    // resolve on the full-resolution HDR buffer; retain an A/B switch.
    const msaa = dpr >= 1.5 && !new URLSearchParams(location.search).has('msaa') ? 0 : dpr > 1.25 ? 2 : 4;
    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: Math.min(msaa, this.renderer.capabilities.maxSamples || 0),
    });
    this.roomPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.roomPass);

    const bloomEffect = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 1.05,
      luminanceSmoothing: 0.25,
      intensity: 0.26,
    });
    const toneMappingEffect = new ToneMappingEffect({
      mode: ToneMappingMode.AGX,
    });
    const vignetteEffect = new VignetteEffect({
      offset: 0.34,
      darkness: 0.32,
    });
    this.grainEffect = new FilmGrainEffect();

    this.composer.addPass(
      new EffectPass(this.camera, bloomEffect, toneMappingEffect, vignetteEffect, this.grainEffect),
    );

    this.softShadowTex = createSoftShadowTexture();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.monitorCanvas = new MonitorCanvasRenderer(maxAniso);
    this.antiqueClockCanvas = new AntiqueClockDialCanvas(maxAniso);
    this.kbOledCanvas = new KeyboardOledCanvas();
    this.hostOledCanvas = new HostOledCanvas();
    for (let i = 0; i < 4; i++) {
      this.nixieCanvases.push(new NixieDigitCanvas());
    }

    this.texLoader = new HygienicTextureLoader(this.renderer, () => this.emitLoadProgress());
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    this.bindEvents();
    this.refreshCanvasRect();
  }

  private computeAdaptiveFov(baseFov: number): number {
    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    const spans: Partial<Record<StationId, number>> = {
      journal: aspect < 1.04 ? .154 : .316, folio: .16, bench: 1.09, turntable: .36, host: .268,
      cipher: 1.42, pinboard: .51, 'poster-reverie': .54,
      runners: .395, bib: .35,
    };
    const span = spans[this.station];
    const p = CAMERA_PRESETS[this.station];
    if (span && baseFov === p.fov) {
      if (this.station === 'runners' && this.rearShoe) {
        return Math.max(28, 2 * Math.atan(.42 / (2 * .67 * aspect)) * 180 / Math.PI);
      }
      return Math.max(baseFov, 2 * Math.atan(span / (2 * p.pos.distanceTo(p.target) * aspect)) * 180 / Math.PI);
    }
    const refAspect = 16 / 9;
    const adaptive = aspect < refAspect ? baseFov + (refAspect - aspect) * 12.0 : baseFov;
    if (window.demo.page === 'shoes' && this.station === 'overview') {
      // Keep the entire rail in the dedicated preview, including portrait phones.
      return Math.max(adaptive, 2 * Math.atan(.4 / aspect) * 180 / Math.PI);
    }
    if (this.station === 'monitor' && baseFov === p.fov) {
      // Fit the 52 cm glass and both sides of its bezel even in portrait.
      return Math.max(adaptive, 2 * Math.atan(.566 / (2 * p.pos.distanceTo(p.target) * aspect)) * 180 / Math.PI);
    }
    return adaptive;
  }

  private emitLoadProgress(forceRatio?: number): void {
    const total = this.texLoader.metrics.totalTransferBytes + this.preGateGlbBytes;
    const ratio = forceRatio ?? Math.min(0.95, total / this.expectedPreGateBytes);
    this.callbacks.onProgress(ratio, total, this.loadStage);
  }

  public setVinylTracks(tracks: readonly VinylTrackManifestItem[]): void {
    if (tracks.length > 0) {
      this.vinylTracks = tracks;
      this.updateVinylLabelVisual();
    }
  }

  public async init(): Promise<void> {
    this.loadStage = '准备雨夜书房…';
    this.callbacks.onProgress(0.01, 0, this.loadStage);
    // Load only the initial cold lighting state pre-gate; warm lightmaps/HDRI &
    // offscreen running bibs load post-gate after onReady so entry opens much faster.
    const eagerBibs = import.meta.env.DEV && window.demo.page === 'shoes';
    const [cold, roomRoot, heroRoot, dynRoot, lmRoomCold, lmHeroCold, vistaTex, depthTex, lightsTex, bibs] = await Promise.all([
      loadCyclesHDRItoPMREM(this.renderer, '/textures/env_study_cold_v8.webp'),
      this.fetchAndLoadGlb('/models/study_room_v8.glb'),
      this.fetchAndLoadGlb('/models/study_hero_v8.glb'),
      this.fetchAndLoadGlb('/models/study_dynamic_v8.glb'),
      this.texLoader.load('/textures/lm_room_cold_v8.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping }),
      this.texLoader.load('/textures/lm_hero_cold_v8.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping }),
      this.texLoader.load('/textures/classical_rain_4f_vista.webp', { srgb: true, wrap: THREE.ClampToEdgeWrapping }),
      this.texLoader.load('/textures/classical_rain_4f_depth.webp', { srgb: false, wrap: THREE.ClampToEdgeWrapping }),
      this.texLoader.load('/textures/classical_rain_4f_lights.webp', { srgb: false, wrap: THREE.ClampToEdgeWrapping }),
      eagerBibs ? loadBibs(this.texLoader) : Promise.resolve<THREE.Texture[]>([]),
    ]);
    if (this.disposed) return;
    this.coldEnv = cold.envTex;
    this.lmRoomCold = lmRoomCold;
    this.lmHeroCold = lmHeroCold;
    this.warmEnvUniform = { value: this.coldEnv };
    this.preGateGlbBytes += cold.transferBytes;
    this.scene.environment = this.glassesLensScene.environment = this.coldEnv;
    this.roomCyclesUniforms = {
      uCabinetFill: this.cabinetFill,
      uShelfLight: { value: this.shelfLight },
      uRadioSpill: { value: this.radioSpill },
      uInspectLight: { value: this.inspectLightVec },
      uLmWarm: { value: lmRoomCold },
      uLmCold: { value: lmRoomCold },
      uLampMix: this.sharedUniforms.uLampMix,
      uBakeGain: { value: 1.0 },
      uSpecOccStrength: this.sharedUniforms.uSpecOccStrength,
    };
    this.heroCyclesUniforms = {
      uCabinetFill: this.cabinetFill,
      uShelfLight: { value: this.shelfLight },
      uRadioSpill: { value: this.radioSpill },
      uInspectLight: { value: this.inspectLightVec },
      uLmWarm: { value: lmHeroCold },
      uLmCold: { value: lmHeroCold },
      uLampMix: this.sharedUniforms.uLampMix,
      uBakeGain: { value: 1.0 },
      uSpecOccStrength: this.sharedUniforms.uSpecOccStrength,
    };

    this.setupLightsRig();

    this.wireRoomLayer(roomRoot);
    this.wireHeroLayer(heroRoot);
    this.wireDynamicLayer(dynRoot);
    this.cabinet = runningCabinet(this.scene, bibs, this.softShadowTex);
    this.cabinet.cards.forEach((object, i) => {
      this.interactives.push({
        object, id: `bib-${i}`, label: '号码布', kind: 'bib',
        onClick: () => this.inspectCabinet('bib', i),
      });
    });
    this.buildLivingRainWindow(vistaTex, depthTex, lightsTex);
    this.buildAtmosphericParticles();
    window.demo.prepare(this, THREE, { arrange, engrave, meterCorners });
    window.demo.syncView?.(this.station, false);
    // Layer 1 shares the room lighting, but only draws the live parts of a
    // locked-off deck shot. Layer 0 remains the complete scene and pick tree.
    this.deck?.centre.traverse(o => o.layers.enable(1));
    this.scene.traverse(o => {
      if (o instanceof THREE.Light || o.name === 'Host_OledScreen') o.layers.enable(1);
    });
    blendStudyReflections(this.scene, this.warmEnvUniform, this.sharedUniforms.uLampMix);
    blendStudyReflections(this.glassesLensScene, this.warmEnvUniform, this.sharedUniforms.uLampMix);
    this.updateClockVisuals(true);
    this.updateLightingRig(0);

    this.loadStage = '预编译 Cycles 双态着色器…';
    this.emitLoadProgress(0.98);
    // The main pass renders into the linear HDR buffer. Compiling for the
    // sRGB canvas instead creates a second set of programs on the first draw.
    const previousTarget = this.renderer.getRenderTarget();
    const start = performance.now();
    this.renderer.setRenderTarget(this.composer.inputBuffer);
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
      if (!this.disposed) this.primeOffscreenMeshes();
    } finally {
      this.renderer.setRenderTarget(previousTarget);
    }
    performance.measure('study:compile', { start });
    if (this.disposed) return;

    const totalPreGate = this.texLoader.metrics.totalTransferBytes + this.preGateGlbBytes;
    this.lastActivityTime = performance.now();
    this.lastFrameMs = performance.now();
    this.fpsSampleTime = performance.now();
    const firstDraw = performance.now();
    this.loopStarted = true;
    this.animate();
    performance.measure('study:draw', { start: firstDraw });
    requestAnimationFrame(() => {
      if (this.disposed) return;
      this.callbacks.onProgress(1.0, totalPreGate, '书房就绪');
      this.callbacks.onReady(totalPreGate);
      void this.ensureWarmLighting();
      void window.demo.fonts
        ?.then(() => {
          if (!this.disposed) this.refreshCanvasesForFonts();
        })
        .catch(() => {
          // Keep fallback lettering if background font load fails
        });
      if (!eagerBibs) {
        void loadBibs(this.texLoader)
          .then((loaded) => {
            if (this.disposed) {
              loaded.forEach((t) => t.dispose());
              return;
            }
            this.cabinet?.setPhotos(loaded);
            this.wakeActivity();
          })
          .catch(() => {
            // Keep linen backing if background bib fetch fails on offline tab
          });
      }
    });
  }

  private ensureWarmLighting(): Promise<void> {
    if (this.warmLightingReady) return Promise.resolve();
    if (this.warmLightingPromise) return this.warmLightingPromise;
    const bytesBefore = this.texLoader.metrics.totalTransferBytes;
    this.warmLightingPromise = Promise.all([
      loadCyclesHDRItoPMREM(this.renderer, '/textures/env_study_warm_v8.webp'),
      this.texLoader.load('/textures/lm_room_warm_v8.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping }),
      this.texLoader.load('/textures/lm_hero_warm_v8.webp', { srgb: false, flipY: false, wrap: THREE.ClampToEdgeWrapping }),
    ])
      .then(([warm, lmRoomWarm, lmHeroWarm]) => {
        if (this.disposed) {
          warm.envTex.dispose();
          lmRoomWarm.dispose();
          lmHeroWarm.dispose();
          return;
        }
        this.warmEnv = warm.envTex;
        this.lmRoomWarm = lmRoomWarm;
        this.lmHeroWarm = lmHeroWarm;
        if (this.warmEnvUniform) this.warmEnvUniform.value = warm.envTex;
        this.roomCyclesUniforms.uLmWarm.value = lmRoomWarm;
        this.heroCyclesUniforms.uLmWarm.value = lmHeroWarm;
        this.postGateBytes += warm.transferBytes + Math.max(0, this.texLoader.metrics.totalTransferBytes - bytesBefore);
        this.warmLightingReady = true;
        if (this.desiredLampOn) {
          this.lampTarget = 1.0;
          if (this.snapWarmOnReady) {
            this.lampMix = 1.0;
            this.eyeAdaptation = 0.0;
            this.snapWarmOnReady = false;
            this.updateLightingRig(0);
          }
        }
        this.deckFrameReady = false;
        this.wakeActivity();
      })
      .catch(() => {
        this.warmLightingPromise = null;
      });
    return this.warmLightingPromise;
  }

  private refreshCanvasesForFonts(): void {
    this.redrawStickyNote();
    this.redrawFolioSheet();
    if (this.journalPageMat) {
      this.journalPageMat.map?.dispose();
      this.journalPageMat.map = createJournalSpreadTexture(this.currentSpread);
      this.journalPageMat.needsUpdate = true;
    }
    if (this.tomorrowWaybillMat) {
      this.tomorrowWaybillMat.map?.dispose();
      this.tomorrowWaybillMat.map = createTomorrowWaybillTexture(isTomorrowSignedToday());
      this.tomorrowWaybillMat.needsUpdate = true;
    }
    this.updateVinylLabelVisual();
    this.antiqueClockCanvas.repaintFace();
    this.updateClockVisuals(true);
    this.wakeActivity();
  }

  // Compiling alone leaves the first buffer uploads and draw setup for the
  // shelf and left wall in the middle of the pan. Use the same HDR target
  // and a tiny viewport, without revealing intentionally hidden objects.
  private primeOffscreenMeshes(): void {
    const buffer = this.composer.inputBuffer;
    const viewport = buffer.viewport.clone();
    const culled: THREE.Mesh[] = [];
    try {
      this.scene.traverseVisible(object => {
        if (object instanceof THREE.Mesh && object.frustumCulled) {
          culled.push(object);
          object.frustumCulled = false;
        }
      });
      buffer.viewport.set(0, 0, 4, 4);
      this.renderer.setRenderTarget(buffer);
      this.renderer.render(this.scene, this.camera);
    } finally {
      buffer.viewport.copy(viewport);
      for (const mesh of culled) mesh.frustumCulled = true;
    }
  }

  private async fetchAndLoadGlb(url: string): Promise<THREE.Group> {
    let buf: ArrayBuffer | null = null;
    if (!import.meta.env.DEV && typeof DecompressionStream !== 'undefined') {
      try {
        buf = await runResilientQueued(
          async () => {
            let attemptBytes = 0;
            try {
              const gzRes = await fetch(`${url}.gz`);
              if (!gzRes.ok || !gzRes.body) {
                throw new Error(`Failed to fetch compressed GLB ${url}.gz (${gzRes.status})`);
              }
              const reader = gzRes.body.getReader();
              const onChunk = (n: number) => {
                attemptBytes += n;
                this.preGateGlbBytes += n;
                this.emitLoadProgress();
              };
              const metered = new ReadableStream<BufferSource>({
                async pull(controller) {
                  const { done, value } = await reader.read();
                  if (done) {
                    controller.close();
                    return;
                  }
                  onChunk(value.byteLength);
                  controller.enqueue(value);
                },
                cancel() {
                  void reader.cancel();
                },
              });
              const decompressed = metered.pipeThrough(new DecompressionStream('gzip'));
              return await new Response(decompressed).arrayBuffer();
            } catch (err) {
              this.preGateGlbBytes = Math.max(0, this.preGateGlbBytes - attemptBytes);
              this.emitLoadProgress();
              throw err;
            }
          },
          { attempts: 3 },
        );
      } catch {
        buf = null;
      }
    }
    if (!buf) {
      buf = await runResilientQueued(
        async () => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`Failed to fetch GLB ${url} (${res.status})`);
          const data = await res.arrayBuffer();
          this.preGateGlbBytes += data.byteLength;
          this.emitLoadProgress();
          return data;
        },
        { attempts: 3 },
      );
    }
    const gltf = await this.gltfLoader.parseAsync(buf, '');
    return gltf.scene;
  }

  private setupLightsRig(): void {
    this.hemiLight = new THREE.HemisphereLight('#ffd59e', '#261a10', 0.34);
    this.scene.add(this.hemiLight);

    // Desk brass lamp specular & dynamic prop key light (aligned with V15B -4.8cm lamp shift)
    this.lampKeyLight = new THREE.PointLight('#ffbd6b', 2.4, 3.4, 1.5);
    this.lampKeyLight.position.set(-0.418, 0.34, -0.07);
    this.scene.add(this.lampKeyLight);

    // Pure-specular outer warm graze light (static baked meshes zero directDiffuse -> restores glossy Cycles copper lamp & walnut highlights!)
    this.lampOuterRimLight = new THREE.PointLight('#ffd292', 2.4, 2.8, 1.6);
    this.lampOuterRimLight.position.set(-0.62, 0.72, 0.42);
    this.scene.add(this.lampOuterRimLight);

    // Left glory corner warm accent for Ballon d'Or, dynamic Trionda ball & Cervélo rear wheel
    this.leftGalleryLight = new THREE.PointLight('#ffbe74', 2.0, 4.0, 1.45);
    this.leftGalleryLight.position.set(-1.35, 0.85, 0.45);
    this.scene.add(this.leftGalleryLight);

    // 4F Rain window cool moonlight directional rim
    this.windowCoolLight = new THREE.DirectionalLight('#6b98dc', 0.48);
    this.windowCoolLight.position.set(-0.10, 1.25, -2.2);
    this.scene.add(this.windowCoolLight);

    // Cold lunar specular graze aimed ONLY at back-right `REVERIE` gold-foil poster (0 emission!)
    this.foilMoonSpot = new THREE.SpotLight('#a8ccff', 0.0, 3.5, Math.PI / 5, 0.85, 1.5);
    this.foilMoonSpot.position.set(1.56, 0.90, 0.44);
    this.foilMoonSpot.target.position.set(1.395, 0.675, -0.874);
    this.scene.add(this.foilMoonSpot);
    this.scene.add(this.foilMoonSpot.target);

    // 6-point Lamps-OFF micro-glow accents
    this.skyCandleLight = new THREE.PointLight('#ff9836', 0.46, 1.15, 2.0);
    this.skyCandleLight.position.set(1.73, 0.59, 0.25);
    this.scene.add(this.skyCandleLight);

    this.demoRiftLight = new THREE.PointLight('#ff2014', 0.0, 0.42, 2.0);
    this.demoRiftLight.position.set(1.80, 0.96, -0.58);
    this.scene.add(this.demoRiftLight);

    this.tomorrowSlitLight = new THREE.PointLight('#ffe0a8', 0.0, 0.90, 2.0);
    this.tomorrowSlitLight.position.set(1.60, -0.50, 0.22);
    this.scene.add(this.tomorrowSlitLight);

    this.nixieGlowLight = new THREE.PointLight('#ff7e28', 0.18, 0.36, 2.0);
    this.nixieGlowLight.position.set(0.16, 0.095, -0.095);
    this.scene.add(this.nixieGlowLight);

    // Subtle, tightly confined crimson bounce right in front of the walkie-talkie TX LED for the `回电` climax!
    this.walkieLedLight = new THREE.PointLight('#ff2214', 0.0, 0.28, 2.4);
    this.walkieLedLight.position.set(-0.692, 0.068, 0.282);
    this.scene.add(this.walkieLedLight);

    // Zero-in-overview local museum inspection fill when reading Pinboard or Starry Night in dark mode!
    this.inspectFillLight = new THREE.PointLight('#ffe0b4', 0.0, 1.55, 1.85);
    this.inspectFillLight.position.set(-1.85, 0.85, -0.52);
    this.scene.add(this.inspectFillLight);

    // Subtle real-time monitor screen bounce illuminating the mechanical keyboard, felt mat & Nixie clock!
    this.monitorGlowLight = new THREE.PointLight('#e6d2ae', 0.0, 1.55, 1.80);
    this.monitorGlowLight.position.set(0.0, 0.14, 0.24);
    this.scene.add(this.monitorGlowLight);
  }

  private applyAtlasMaterial(
    mesh: THREE.Mesh,
    uniforms: CyclesLightmapUniforms,
    atlasTag: 'room' | 'hero',
    fadeAlpha?: { value: number },
  ): void {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const hasUv1 = Boolean(mesh.geometry.attributes.uv1);

    for (const rawMat of mats) {
      if (!(rawMat instanceof THREE.MeshStandardMaterial || rawMat instanceof THREE.MeshPhysicalMaterial)) {
        continue;
      }
      const mName = rawMat.name || '';
      if (mName === 'mid_century_lounge_chair') {
        // Soften the cold window reflection without flattening the wood frame.
        rawMat.normalScale.set(.62, .62);
        rawMat.roughness = 1.24;
      }
      if (rawMat.map) {
        rawMat.map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      }

      if (
        mName.includes('UltraClearDisplayGlass') ||
        mName.includes('CrystalClearLens') ||
        mName.includes('IvoryVoileSheer')
      ) {
        rawMat.transparent = true;
        rawMat.depthWrite = false;
        rawMat.side = THREE.DoubleSide;
        if (mName.includes('IvoryVoileSheer')) {
          rawMat.opacity = 0.20;
          if (!this.voileSheerMats.includes(rawMat)) {
            this.voileSheerMats.push(rawMat);
          }
        } else {
          const isNixieGlass = mesh.name.startsWith('Nixie_Glass_');
          rawMat.color.set('#05080d');
          rawMat.opacity = isNixieGlass ? 0.032 : 0.050;
          rawMat.roughness = 0.035;
          rawMat.metalness = 0.14;
          rawMat.envMapIntensity = isNixieGlass ? 0.42 : 0.56;
          if (rawMat instanceof THREE.MeshPhysicalMaterial) {
            rawMat.clearcoat = 1.0;
            rawMat.clearcoatRoughness = 0.03;
          }
          if (isNixieGlass) {
            mesh.renderOrder = 6;
          }
        }
        continue;
      }

      if (mName.includes('OatmealTaupeLinenDrape')) {
        rawMat.side = THREE.DoubleSide;
      }
      if (mName.includes('AlphabetCharcoalLetters')) {
        rawMat.transparent = true;
        rawMat.opacity = 0.42;
        rawMat.color.set('#5a4b3f');
        rawMat.depthWrite = false;
        rawMat.alphaTest = 0.015;
        mesh.renderOrder = 3;
        this.alphaLettersMat = rawMat;
      }
      if (mName.includes('FairyDarkCopperWire')) {
        rawMat.color.set('#4c3d31');
        rawMat.roughness = 0.64;
        rawMat.metalness = 0.36;
        this.alphaWireMat = rawMat;
      }
      if (mName.includes('Hero4Books')) {
        rawMat.roughness = 0.90;
        rawMat.envMapIntensity = 0.20;
        rawMat.color.set('#eae2d3');
      }
      if (mName.includes('WoolFeltPad')) {
        rawMat.roughness = 0.96;
        rawMat.envMapIntensity = 0.14;
      }

      // Ground dark anodized steel tray & legs under the walnut monitor riser so it NEVER reflects pale sky-blue!
      // Keep the monitor panel/chassis itself sleek anodized charcoal bronze rather than flat khaki!
      if (
        mesh.name.includes('Monitor_Shelf_Tray') ||
        mesh.name.includes('Monitor_Shelf_SteelLeg') ||
        mesh.name === 'HeroBatch___ROOT___Mat_CharcoalStudioChassis'
      ) {
        rawMat.roughness = 0.78;
        rawMat.metalness = 0.14;
        rawMat.envMapIntensity = 0.14;
      } else if (
        mName.includes('CharcoalStudioChassis') &&
        (mesh.name.includes('Monitor') || mesh.name === 'HeroBatch___ROOT___Mat_MonChassis')
      ) {
        rawMat.color.set('#1f1d1b');
        rawMat.roughness = 0.42;
        rawMat.metalness = 0.48;
        rawMat.envMapIntensity = 0.36;
      }

      if (!hasUv1) {
        // V13 Q6-3: Modulate unbaked emissives (`PicLight_Diffuser`, `PBPicLight_Diffuser`, `Lamp_ShadeInner`, `CabinetLed3400K`)
        // directly by `uLampMix` so left-wall gallery picture lights turn 100% OFF in dark mode!
        if (mName.includes('ShadeInnerGlow') || mName.includes('CabinetLed3400K')) {
          const baseI = Math.max(0.8, rawMat.emissiveIntensity || 2.2);
          rawMat.emissiveIntensity = baseI * this.lampMix;
          if (!this.lampModulatedEmissives.some((item) => item.mat === rawMat)) {
            this.lampModulatedEmissives.push({ mat: rawMat, baseIntensity: baseI });
          }
        }
        continue;
      }

      const isDeskShade = mName.includes('ShadeInnerGlow');
      const isCopperShade = mName.includes('EspressoCopperShade');
      const isFloorShade = mName.includes('FloorLampShade');
      const isCabLed = mName.includes('CabinetLed3400K');
      const isFoilPoster = mName.includes('TapedPosterV2Foil');
      const isCatFur = mesh.name.includes('SleepingTabbyCat');
      const isGoldTrophy = mName.includes('BallonDor24K') || mName.includes('Pyrite');
      const isEngravedGoldDecal = mName.includes('BallonDor24K_Engraved');
      const isMateVirola = mName.includes('MateSilverVirola') || mesh.name === 'Mate_Virola';
      const isPaper =
        mName.includes('JournalSpread') ||
        mName.includes('WarmCottonPaper') ||
        mName.includes('CorrespondenceFolio');
      const isFeltPad = mName.includes('WoolFeltPad');

      if (isEngravedGoldDecal) {
        rawMat.transparent = true;
        rawMat.depthWrite = false;
        rawMat.polygonOffset = true;
        rawMat.polygonOffsetFactor = -1;
        rawMat.polygonOffsetUnits = -1;
        mesh.renderOrder = 2;
      }

      injectCyclesDualLightmap(rawMat, uniforms, {
        atlasTag,
        bakeGainMul: mName.includes('KeyboardBlackberryPink') ? 1.12 : 1.0,
        fadeAlpha,
        isDeskShade,
        isCopperShade,
        isFloorShade,
        isCabLed,
        isFoilPoster,
        isCatFur,
        isGoldTrophy,
        isEngravedGoldDecal,
        isMateVirola,
        isPaper,
        isFeltPad,
      });
    }
  }

  private wireRoomLayer(root: THREE.Group): void {
    let reveriePosterObj: THREE.Object3D | null = null;
    let gta6PosterObj: THREE.Object3D | null = null;
    let bikeFrameObj: THREE.Object3D | null = null;

    root.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        // Clone materials on FloorLamp_L_* & FloorLamp_R_* BEFORE atlas injection so Felix-style proximity fade
        // NEVER affects shared brass/plaster materials elsewhere in the room!
        let lampFade: { value: number } | undefined;
        if (child.name.startsWith('FloorLamp_L_') || child.name.startsWith('FloorLamp_R_')) {
          child.material = Array.isArray(child.material)
            ? child.material.map((m) => m.clone())
            : child.material.clone();
          if (child.name.startsWith('FloorLamp_L_')) {
            this.floorLampLParts.push(child);
            lampFade = this.floorLampLFade;
          } else {
            this.floorLampRParts.push(child);
            lampFade = this.floorLampRFade;
          }
        }

        this.applyAtlasMaterial(child, this.roomCyclesUniforms, 'room', lampFade);
        if (child.name === 'Taped_Reverie_Paper') {
          reveriePosterObj = child;
        }
        if (child.name === 'Taped_GTA6_Paper') {
          gta6PosterObj = child;
        }
        if (child.name.startsWith('Bike_') && !bikeFrameObj) {
          bikeFrameObj = child.parent ?? child;
        }
        if (child.name === 'WallClock_DialFace') {
          const dialMat = new THREE.MeshStandardMaterial({
            map: this.antiqueClockCanvas.texture,
            roughness: 0.44,
            metalness: 0.0,
          });
          if (child.geometry.attributes.uv1) {
            injectCyclesDualLightmap(dialMat, this.roomCyclesUniforms, { atlasTag: 'room' });
          }
          child.material = dialMat;
        }
      }
    });
    this.scene.add(root);

    // 5. Q1-A Day-Subtle / Night-Magical Stranger Things Alphabet Fairy-Light Wall (2 draw calls!)
    this.alphabetWall = new AlphabetFairyWallSystem(
      alphabetWallManifestJson as unknown as AlphabetWallManifest,
      ((root.getObjectByName('AlphaWall_LettersPlane') as THREE.Mesh).material as THREE.MeshStandardMaterial).map!,
      this.radioSpill,
      () => {
        this.callbacks.onInteractionEvent({ type: 'fairy-click' });
      },
    );
    this.scene.add(this.alphabetWall.group);
    this.interactives.push({
      id: 'alphabet-fairy-wall',
      label: '字母彩灯墙 · 暗夜拼字',
      object: this.alphabetWall.hitPlane,
      kind: 'alphabet-wall',
      onClick: () => {
        if (this.walkieShowActive) return;
        const word = this.alphabetWall?.triggerSpell(this.station==='cipher'?'DREAMER':undefined, true) ?? 'REVERIE';
        this.wakeActivity();
        this.callbacks.onInteractionEvent({ type: 'alphabet-spell', payload: word });
      },
    });

    // 6. V13 Q4-A High-Mounted Museum Van Gogh *The Starry Night* (1889) — Smooth museum closeup!
    const starryRoot = root.getObjectByName('Hero_StarryNight_Root');
    if (starryRoot) {
      this.interactives.push({
        id: 'starry-night-painting',
        label: '梵高 · 星月夜 (1889)',
        object: starryRoot,
        kind: 'artwork-right',
        onClick: () => {
          this.wakeActivity();
          if (this.station !== 'starry-night') {
            this.focusStation('starry-night');
            this.callbacks.onInteractionEvent({ type: 'starry-whisper' });
          } else {
            this.returnToOverview(false);
          }
        },
      });
    }

    // 7. V13 Q4-A 19th-Century Carved Dark-Walnut Regulator Pendulum Wall Clock — Closeup + chime/gong!
    const clockRoot = root.getObjectByName('Hero_WallClock_Root');
    if (clockRoot) {
      this.interactives.push({
        id: 'antique-wall-clock',
        label: '古典胡桃木机械摆钟',
        object: clockRoot,
        kind: 'artwork-right',
        onClick: () => {
          this.wallClockImpulse = 1.0;
          this.wallClockClickToggle = !this.wallClockClickToggle;
          this.wakeActivity();
          if (this.station !== 'wall-clock') {
            this.focusStation('wall-clock');
          }
          this.callbacks.onInteractionEvent({
            type: 'clock-chime',
            payload: this.wallClockClickToggle ? 'chime' : 'gong',
          });
        },
      });
    }

    // 8. V13 Q4-A Right Side-Table Huashan Sunrise Standing Photo Frame — Smooth closeup!
    const huashanRoot = root.getObjectByName('Hero_HuashanFrame_Root');
    if (huashanRoot) {
      this.interactives.push({
        id: 'photo-huashan',
        label: '华山日出相框',
        object: huashanRoot,
        kind: 'artwork-right',
        onClick: () => {
          this.wakeActivity();
          if (this.station !== 'photo-huashan') this.focusStation('photo-huashan');
          else this.returnToOverview(false);
        },
      });
    }

    // 9. V13 Q4-A Left-Wall Gallery Tour: PB Photo, 3 Leaning Idol Prints (Osako, Messi + Bernabéu Ticket, Vingegaard) & 6-Note Pinboard!
    const leftArtworkTargets: { name: string; station: StationId; label: string }[] = [
      { name: 'Hero_PersonalPB_LeftWall', station: 'photo-pb', label: '半马 PB 01:21:19' },
      { name: 'HeroPrint_Osako', station: 'photo-osako', label: '大迫杰 · 跑步' },
      { name: 'HeroPrint_Messi', station: 'photo-messi', label: '梅西 · 伯纳乌 92′' },
      { name: 'HeroLedge_Ticket', station: 'photo-messi', label: '伯纳乌 92′ 纪念球票' },
      { name: 'HeroPrint_Vingegaard', station: 'photo-vingegaard', label: '环法 · 波加查 × 温格高' },
      { name: 'Hero_LeftPinboard_Root', station: 'pinboard', label: '生活灵感贴纸板' },
    ];
    for (const item of leftArtworkTargets) {
      const obj = root.getObjectByName(item.name);
      if (!obj) continue;
      this.interactives.push({
        id: `art-${item.name}`,
        label: item.label,
        object: obj,
        kind: `artwork-left:${item.station}`,
        onClick: () => {
          this.wakeActivity();
          if (this.station !== item.station) {
            this.focusStation(item.station);
          } else {
            this.returnToOverview(false);
          }
        },
      });
    }

    // 9B. Individual clickable tactile pinboard notes + 3-clue hidden `DREAMER` alphabet-wall easter egg!
    for (const note of PINBOARD_NOTES) {
      const noteObj = root.getObjectByName(note.meshName) ?? root.getObjectByName(`${note.meshName}_Mesh`);
      if (!noteObj) continue;
      this.interactives.push({
        id: note.id,
        label: note.kicker,
        object: noteObj,
        kind: 'pin-note',
        onClick: () => {
          this.wakeActivity();
          if (this.station !== 'pinboard') {
            this.focusStation('pinboard');
            return;
          }
          window.demo.touchPaper(note.id);
          if (note.isClue) {
            this.pinCluesFound.add(note.id);
            const totalClues = PINBOARD_NOTES.filter((n) => n.isClue).length;
            if (this.pinCluesFound.size >= totalClues && !this.pinCipherTriggered) {
              this.pinCipherTriggered = true;
              window.demo.reveal(this);
              this.callbacks.onInteractionEvent({
                type: 'pin-clue-complete',
              });
              return;
            }
          }
          this.callbacks.onInteractionEvent({
            type: 'pin-note',
          });
        },
      });
    }

    // 10. V13 Q4-A Curtain Flanking Posters: Left `LEONIDA VI` & Right `REVERIE 空想阁` Close-Ups!
    const gta6Root = root.getObjectByName('Taped_GTA6_Root') ?? gta6PosterObj;
    if (gta6Root) {
      this.interactives.push({
        id: 'poster-gta6',
        label: 'LEONIDA · VICE CITY VI',
        object: gta6Root,
        kind: 'poster-gta6',
        onClick: () => {
          this.wakeActivity();
          if (this.station !== 'poster-gta6') this.focusStation('poster-gta6');
          else this.returnToOverview(false);
        },
      });
    }

    const reverieRoot = root.getObjectByName('Taped_Reverie_Root') ?? reveriePosterObj;
    if (reverieRoot) {
      this.interactives.push({
        id: 'reverie-poster',
        label: '空想阁 · 月亮海报',
        object: reverieRoot,
        kind: 'poster-reverie',
        onClick: () => {
          this.wakeActivity();
          if (this.station !== 'poster-reverie') {
            this.focusStation('poster-reverie');

          } else {
            this.returnToOverview(false);
          }
        },
      });
    }

    if (bikeFrameObj) {
      this.interactives.push({
        id: 'cervelo-bike-frame',
        label: '环法黄衫 Cervélo 公路车',
        object: bikeFrameObj,
        kind: 'trophy-shelf:trophy-bike',
        onClick: () => {
          if (this.station !== 'trophy-bike') {
            this.focusStation('trophy-bike');
          } else {
            this.triggerBikeSpin();
          }
        },
      });
    }

    // V14 #8: Left Trophy Shelf Museum Close-Ups (click -> focus close-up; click inside close-up -> spin / freehub!)
    const bdo = root.getObjectByName('Hero_BallonDor_Root');
    if (bdo) {
      this.ballonDorRoot = bdo;
      this.interactives.push({
        id: 'ballon-dor',
        label: "金球奖 · Lionel Messi 2023",
        object: bdo,
        kind: 'trophy-shelf:trophy-ballon',
        onClick: () => {
          if (this.station !== 'trophy-ballon') {
            this.focusStation('trophy-ballon');
          } else {
            this.ballonSpinVel = 7.4;
            this.wakeActivity();
            this.callbacks.onInteractionEvent({ type: 'trophy-spin' });
          }
        },
      });
    }

    const alHilm = root.getObjectByName('Ball_AlHilm2022_Root');
    if (alHilm) {
      this.alHilmRoot = alHilm;
      this.interactives.push({
        id: 'al-hilm-ball',
        label: '2022 Al Hilm 决赛用球',
        object: alHilm,
        kind: 'trophy-shelf:trophy-alhilm',
        onClick: () => {
          if (this.station !== 'trophy-alhilm') {
            this.focusStation('trophy-alhilm');
          } else {
            this.alHilmSpinVel = 9.2;
            this.wakeActivity();
            this.callbacks.onInteractionEvent({ type: 'ball-roll' });
          }
        },
      });
    }

    // 3. All 6 Sculpted Adidas Adizero Super-Shoes — individual physical pull-out & angle inspect!
    const shoeNames = [
      'Adios9_Outer',
      'Adios9_Inner',
      'Pro4Hakone_Outer',
      'Pro4Hakone_Inner',
      'Sen11Mint_Outer',
      'Sen11Mint_Inner',
    ];
    for (const sName of shoeNames) {
      const sObj = root.getObjectByName(sName);
      if (!sObj) continue;
      this.runners.fit(sObj, this.softShadowTex);
      const shoeIdx = this.shoeNodes.length;
      this.shoeNodes.push({
        node: sObj,
        baseX: sObj.position.x,
        baseRotY: sObj.rotation.y,
        currentPull: 0,
        hover: false,
        pulled: false,
      });
      this.interactives.push({
        id: `shoe-${sName}`,
        label: sName,
        object: sObj,
        kind: 'shoe',
        shoeIndex: shoeIdx,
        onClick: () => {
          this.inspectCabinet('runners', Math.floor(shoeIdx / 2), shoeIdx % 2 === 1);
        },
      });
    }

    // 4. Q1-A Runner x Vinyl Heritage Side Console under 01:21:19 PB frame — pulls featured LP & changes desk record!
    const vcRoot = root.getObjectByName('Hero_VinylConsole_Root');
    if (vcRoot) {
      const featLp = vcRoot.getObjectByName('VinylConsole_FeaturedLP') ?? null;
      if (featLp) {
        this.vinylFeaturedLp = featLp;
        this.vinylLpBaseX = featLp.position.x;
      }
      this.interactives.push({
        id: 'vinyl-console',
        label: '黑胶唱片架 · 抽选唱片',
        object: vcRoot,
        kind: 'vinyl-console',
        onClick: () => {
          this.vinylLpPullTimer = 1.65;
          this.selectAndPlayVinyl(this.vinylTrackIdx + 1, 'vinyl-console');
        },
      });
    }
  }

  private wireHeroLayer(root: THREE.Group): void {
    this.scene.add(root);
    this.demoHead = root.getObjectByName('Demo_Head') ?? null;
    this.demoRestPitch = this.demoHead?.rotation.x ?? 0;
    root.updateMatrixWorld(true);

    const dynamicSkipLmNames = new Set([
      'Mon_GlassScreen',
      'Mon_PowerRing',
      'Nixie_Digit_0',
      'Nixie_Digit_1',
      'Nixie_Digit_2',
      'Nixie_Digit_3',
      'Host_OledScreen',
      'Host_PwrRing',
      'Host_TogLed_0',
      'Host_TogLed_1',
      'Host_TogLed_2',
      'KB_OledScreen',
      'TMW_WaybillMesh',
      'TT_LabelArt',
      'WT_TxLED',
      'Demo_ThroatRiftSlit',
      'Sky_CandleFlame',
      'Sky_FlameStarV',
      'Sky_FlameStarH',
      'TMW_InteriorGlowBed',
      'Folio_TopSheet',
    ]);

    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;

      if (!dynamicSkipLmNames.has(child.name)) {
        this.applyAtlasMaterial(child, this.heroCyclesUniforms, 'hero');
      }

      if (child.name === 'Mon_PowerRing') {
        this.monPowerRingMat = new THREE.MeshStandardMaterial({
          color: '#ffd280',
          emissive: '#ffaa38',
          emissiveIntensity: 0.75,
          roughness: 0.22,
          metalness: 0.12,
        });
        child.material = this.monPowerRingMat;
      } else if (child.name === 'Host_OledScreen') {
        child.material = new THREE.MeshBasicMaterial({
          map: this.hostOledCanvas.texture,
          toneMapped: false,
        });
      } else if (child.name === 'Host_PwrRing') {
        // Refined subtle 2200K warm-amber Hi-Fi backlight ring (prevents blown-out pure-white bloom halo!)
        child.material = new THREE.MeshStandardMaterial({
          color: '#a87434',
          emissive: '#dc9434',
          emissiveIntensity: 1.02,
          roughness: 0.30,
          metalness: 0.14,
        });
      } else if (child.name.startsWith('Host_TogLed_')) {
        const idx = Number(child.name.replace('Host_TogLed_', ''));
        if (idx >= 0 && idx < 3) {
          const on = this.hostToggleState[idx];
          const lMat = new THREE.MeshStandardMaterial({
            color: on ? '#ffd280' : '#3a2d1f',
            emissive: '#ffaa38',
            emissiveIntensity: on ? 1.85 : 0.08,
            roughness: 0.24,
          });
          this.hostLedMats[idx] = lMat;
          child.material = lMat;
        }
      } else if (child.name === 'KB_OledScreen') {
        child.material = new THREE.MeshBasicMaterial({
          map: this.kbOledCanvas.texture,
          toneMapped: false,
        });
      } else if (child.name === 'TMW_WaybillMesh') {
        const wbMat = new THREE.MeshStandardMaterial({
          map: createTomorrowWaybillTexture(isTomorrowSignedToday()),
          roughness: 0.86,
          metalness: 0.0,
        });
        if (child.geometry.attributes.uv1) {
          injectCyclesDualLightmap(wbMat, this.heroCyclesUniforms, { atlasTag: 'hero' });
        }
        this.tomorrowWaybillMat = wbMat;
        child.material = wbMat;
      } else if (child.name === 'TT_LabelArt') {
        this.vinylLabelMat = new THREE.MeshStandardMaterial({
          map: createVinylLabelTexture(this.vinylTracks[0]),
          roughness: 0.62,
          metalness: 0.04,
        });
        if (child.geometry.attributes.uv1) {
          injectCyclesDualLightmap(this.vinylLabelMat, this.heroCyclesUniforms, { atlasTag: 'hero' });
        }
        child.material = this.vinylLabelMat;
      } else if (child.name === 'Folio_TopSheet') {
        // Diegetic 1024x1320 Classical Cotton Reply Card painted directly onto the 3D desk paper!
        const fMat = new THREE.MeshStandardMaterial({
          map: createCorrespondenceFolioTexture(false, null),
          roughness: 0.88,
          metalness: 0.0,
        });
        if (child.geometry.attributes.uv1) {
          injectCyclesDualLightmap(fMat, this.heroCyclesUniforms, { atlasTag: 'hero' });
        }
        this.folioSheetMat = fMat;
        child.material = fMat;
      } else if (child.name.startsWith('Journal_SolidPageBlock')) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial && m.name.includes('JournalSpread')) {
            this.journalPageMat = m;
            // Render the first journal spread immediately.
            m.map?.dispose();
            m.map = createJournalSpreadTexture(this.currentSpread);
            m.needsUpdate = true;
          }
        }
      } else if (child.name === 'Lamp_StickyNote') {
        const snMat = new THREE.MeshStandardMaterial({
          map: createStickyNoteTexture(this.stickyTodos, -1),
          roughness: 0.88,
          metalness: 0.0,
        });
        if (child.geometry.attributes.uv1) {
          injectCyclesDualLightmap(snMat, this.heroCyclesUniforms, { atlasTag: 'hero' });
        }
        this.stickyNoteMat = snMat;
        child.material = snMat;
      } else if (child.name === 'WT_TxLED') {
        this.walkieLedMat = new THREE.MeshStandardMaterial({
          color: '#e5241a',
          emissive: '#ff1e14',
          emissiveIntensity: 1.6,
          roughness: 0.2,
        });
        child.material = this.walkieLedMat;
      } else if (child.name === 'Demo_ThroatRiftSlit') {
        this.demoRiftMat = new THREE.MeshStandardMaterial({
          color: '#1a0404',
          emissive: '#ff1808',
          emissiveIntensity: 0.0,
          roughness: 0.25,
        });
        child.material = this.demoRiftMat;
      } else if (child.name === 'Sky_CandleFlame' || child.name === 'Sky_FlameStarV' || child.name === 'Sky_FlameStarH') {
        if (!this.skyFlameMat) {
          this.skyFlameMat = new THREE.MeshStandardMaterial({
            color: '#ffd078',
            emissive: '#ff962a',
            emissiveIntensity: 4.2,
            roughness: 0.2,
          });
        }
        child.material = this.skyFlameMat;
        this.skyFlameMeshes.push({ mesh: child, baseScale: child.scale.clone() });
      } else if (child.name === 'TMW_InteriorGlowBed') {
        this.tomorrowGlowMat = new THREE.MeshStandardMaterial({
          color: '#181410',
          emissive: '#ffe4ae',
          emissiveIntensity: 0.0,
          roughness: 0.5,
        });
        child.material = this.tomorrowGlowMat;
      } else if (child.name.startsWith('Nixie_Digit_')) {
        const idx = Number(child.name.replace('Nixie_Digit_', ''));
        if (idx >= 0 && idx < 4) {
          child.renderOrder = 5;
          child.material = new THREE.MeshBasicMaterial({
            map: this.nixieCanvases[idx].texture,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
          });
        }
      } else if (child.name.startsWith('Nixie_ColonDot_')) {
        child.renderOrder = 5;
        child.material = new THREE.MeshBasicMaterial({ color: '#ffae44', toneMapped: false });
        this.nixieColonMeshes.push(child);
      }
    });

    // 1. Precision Monitor Dual-State Screen Overlay right atop `Mon_GlassScreen`
    const monGlass = root.getObjectByName('Mon_GlassScreen');
    if (monGlass) {
      const box = new THREE.Box3().setFromObject(monGlass);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const screenMat = new THREE.MeshBasicMaterial({
        map: this.monitorCanvas.texture,
        toneMapped: false,
      });
      this.monitorScreenMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x * 0.992, size.y * 0.990),
        screenMat,
      );
      this.monitorScreenMesh.position.set(center.x, center.y, box.max.z + 0.0014);
      this.scene.add(this.monitorScreenMesh);

      this.monitorGlassMat = new THREE.MeshPhysicalMaterial({
        color: '#060a10',
        transparent: true,
        opacity: 0.068,
        roughness: 0.34,
        metalness: 0.06,
        clearcoat: 0.22,
        clearcoatRoughness: 0.42,
        envMapIntensity: 0.56,
        depthWrite: false,
      });
      const glassOverlay = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x * 0.996, size.y * 0.996),
        this.monitorGlassMat,
      );
      glassOverlay.position.set(center.x, center.y, box.max.z + 0.0022);
      this.scene.add(glassOverlay);

      this.interactives.push({
        id: 'monitor-main',
        label: '精密主屏',
        object: this.monitorScreenMesh,
        kind: 'monitor',
        onClick: () => this.handleMonitorClick(),
      });
    }

    // 1B. V13 Q2-A Physical Lower-Chin Hardware Controls on Precision Monitor (PowerBtn/Ring, RotaryDial, 3 Tactile Buttons!)
    const monPowerBtn = root.getObjectByName('Mon_PowerBtn');
    const monPowerRing = root.getObjectByName('Mon_PowerRing');
    if (monPowerBtn) {
      this.monPowerBtnNode = monPowerBtn;
      this.monPowerBtnBaseZ = monPowerBtn.position.z;
      this.interactives.push({
        id: 'monitor-power-btn',
        label: '显示器物理电源键',
        object: monPowerBtn,
        kind: 'monitor-hw',
        onClick: () => this.toggleMonitorPower(),
      });
    }
    if (monPowerRing) {
      this.interactives.push({
        id: 'monitor-power-ring',
        label: '显示器物理电源键',
        object: monPowerRing,
        kind: 'monitor-hw',
        onClick: () => this.toggleMonitorPower(),
      });
    }

    const monRotaryPivot = root.getObjectByName('Mon_RotaryPivot') ?? root.getObjectByName('Mon_RotaryDial');
    if (monRotaryPivot) {
      this.monRotaryPivot = monRotaryPivot;
      this.interactives.push({
        id: 'monitor-rotary-dial',
        label: '显示器亮度旋钮',
        object: monRotaryPivot,
        kind: 'monitor-hw',
        onClick: () => this.stepMonitorBrightness(),
      });
    }

    for (let bi = 0; bi < 3; bi++) {
      const tbtn = root.getObjectByName(`Mon_TacBtn_${bi}`);
      if (!tbtn) continue;
      const btnIdx = this.monTacBtns.length;
      this.monTacBtns.push({ node: tbtn, baseZ: tbtn.position.z, dip: 0 });
      this.interactives.push({
        id: `monitor-tac-btn-${bi}`,
        label: bi === 0 ? '上一频道' : bi === 1 ? '下一频道' : '护眼/标准显色切换',
        object: tbtn,
        kind: 'monitor-hw',
        onClick: () => this.pressMonitorTacBtn(bi, btnIdx),
      });
    }

    // 2A. Diegetic 3D Lamp Sticky Note — zoom on first click, then DIRECTLY click any row on the 3D note!
    const stickyObj = root.getObjectByName('Lamp_StickyNote');
    if (stickyObj) {
      this.interactives.push({
        id: 'lamp-sticky-note',
        label: '台灯便利贴',
        object: stickyObj,
        kind: 'sticky',
        onClick: (hit) => {
          if (this.station !== 'sticky') {
            this.focusStation('sticky');
            this.callbacks.onInteractionEvent({ type: 'sticky-click' });
            return;
          }
          const rowIdx = this.resolveStickyRowFromUV(hit.uv);
          if (rowIdx >= 0 && rowIdx < this.stickyTodos.length) {
            const wasAllDone = this.stickyTodos.every((t) => t.done);
            this.stickyTodos[rowIdx].done = !this.stickyTodos[rowIdx].done;
            this.redrawStickyNote();
            this.callbacks.onInteractionEvent({ type: 'sticky-toggle', payload: rowIdx });
            if (!wasAllDone && this.stickyTodos.every((t) => t.done)) {
              this.callbacks.onInteractionEvent({ type: 'sticky-all-done' });
            }
          }
        },
      });
    }

    // 2B. Desk Brass Lamp toggle hit targets (excludes `Lamp_StickyNote`)
    for (const lname of ['Lamp_ShadeOuter', 'Lamp_Base', 'Lamp_Stem', 'Lamp_Switch', 'Lamp_ShadeRolledLip']) {
      const lo = root.getObjectByName(lname);
      if (lo) {
        this.interactives.push({
          id: `lamp-${lname}`,
          label: '黄铜台灯',
          object: lo,
          kind: 'lamp',
          onClick: () => this.toggleLamp(),
        });
      }
    }

    // 3. Four Stacked Knowledge-Base Books (Pure 3D diegetic: hover slide, click pull-out, 2nd click opens on monitor!)
    BOOK_VOLUMES.forEach((vol, idx) => {
      const bNode = root.getObjectByName(vol.meshName);
      if (!bNode) return;
      this.bookNodes.push({
        node: bNode,
        baseZ: bNode.position.z,
        currentSlide: 0,
        hover: false,
        selected: false,
      });
      this.interactives.push({
        id: vol.id,
        label: `${vol.code} ${vol.title}`,
        object: bNode,
        kind: 'book',
        bookIndex: idx,
        onClick: () => {
          const alreadySelected = this.station === 'books' && this.bookNodes[idx]?.selected;
          if (alreadySelected) {
            this.setActiveChannel(vol.ch);
            this.focusStation('monitor');
            this.callbacks.onInteractionEvent({ type: 'book-open-channel', payload: vol.ch });
          } else {
            this.selectBook(idx);
            if (this.station !== 'books') this.focusStation('books');
            this.callbacks.onInteractionEvent({ type: 'book-select', payload: idx });
          }
        },
      });
    });

    // 4. Open Stitched Journal (Pure 3D diegetic: click zooms in; inside zoom, left page = prev, right page = next!)
    const journalRoot = root.getObjectByName('Hero_Journal_Root');
    if (journalRoot) {
      this.interactives.push({
        id: 'open-journal',
        label: '手账与钢笔',
        object: journalRoot,
        kind: 'journal',
        onClick: (hit) => {
          if (this.station !== 'journal') {
            this.focusStation('journal');
            return;
          }
          const dir=this.camera.aspect<1.04 ? (this.pointerNDC.x<0?-1:1) : (hit.uv && hit.uv.x<.5?-1:1);
          this.turnJournalPage(dir);
        },
      });
    }

    // 5. Correspondence Folio (Pure 3D cotton Reply Card: zoom in, click email box to copy, click GitHub box to open!)
    const folioRoot = root.getObjectByName('Hero_Folio_Root');
    if (folioRoot) {
      this.interactives.push({
        id: 'correspondence-folio',
        label: '桌上的明信片',
        object: folioRoot,
        kind: 'folio',
        onClick: (hit) => {
          if (this.station !== 'folio') {
            this.focusStation('folio');
            return;
          }
          const zone = this.resolveFolioZoneFromUV(hit.uv);
          if (zone === 'email') {
            this.folioCopiedTimer = 0;
            this.redrawFolioSheet();
            this.callbacks.onInteractionEvent({ type: 'folio-copy' });
          } else if (zone === 'github') {
            this.callbacks.onInteractionEvent({ type: 'folio-github' });
          }
        },
      });
    }

    // 6. `LJWEN-MINI` Host — PURE 3D HARDWARE CONTROLS (3 independent brass toggles + rotary knob + OLED, ZERO 2D HUD!)
    const hostRoot = root.getObjectByName('Hero_MiniHost_Root');
    if (hostRoot) {
      const labels = document.createElement('canvas');
      labels.width = 640;
      labels.height = 80;
      const ink = labels.getContext('2d')!;
      ink.fillStyle = '#f4ce96';
      ink.font = '600 34px "JetBrains Mono", monospace';
      ink.textAlign = 'center';
      const positions = [...HOST_SWITCH_X, .068];
      ['MON', 'CAB', 'LINK', 'PAGE'].forEach((label, i) =>
        ink.fillText(label, 640 * (.5 + (positions[i] - .046) / .060), 53));
      const map = new THREE.CanvasTexture(labels);
      map.colorSpace = THREE.SRGBColorSpace;
      this.hostLegend = new THREE.Mesh(new THREE.PlaneGeometry(.060, .0075),
        new THREE.MeshBasicMaterial({map, transparent: true, depthWrite: false, toneMapped: false}));
      this.hostLegend.position.set(.046, .030, .0865);
      hostRoot.add(this.hostLegend);
      this.redrawHostOled();
      // Independent brass toggle pivots (`Host_TogPivot_0/1/2` + fallback `Host_TogBat_0/1/2`)
      for (let ti = 0; ti < 3; ti++) {
        const led = hostRoot.getObjectByName(`Host_TogLed_${ti}`);
        if (led) led.position.x = HOST_SWITCH_X[ti];
        const piv = hostRoot.getObjectByName(`Host_TogPivot_${ti}`) ?? hostRoot.getObjectByName(`Host_TogBat_${ti}`);
        this.hostTogglePivots[ti] = piv ?? null;
        if (piv) {
          piv.position.x = HOST_SWITCH_X[ti];
          // The export baked opposite offsets into the bats. Centre each
          // shaft on the hinge before applying its up/down rotation.
          const bat = piv.getObjectByName(`Host_TogBat_${ti}`);
          if (bat && bat !== piv) {
            bat.position.set(0, 0, .0054);
            bat.rotation.x = Math.PI / 2;
          }
          const hitTarget = piv;
          this.interactives.push({
            id: `host-toggle-${ti}`,
            label: `主机拨杆 ${ti + 1}`,
            object: hitTarget,
            kind: 'host-part',
            onClick: () => this.station === 'host' ? this.flipHostToggle(ti) : this.focusStation('host'),
          });
        }
        const nut = hostRoot.getObjectByName(`Host_TogNut_${ti}`);
        if (nut) {
          nut.position.x = HOST_SWITCH_X[ti];
          this.interactives.push({
            id: `host-nut-${ti}`,
            label: `主机拨杆 ${ti + 1}`,
            object: nut,
            kind: 'host-part',
            onClick: () => this.station === 'host' ? this.flipHostToggle(ti) : this.focusStation('host'),
          });
        }
      }

      // Independent knurled brass rotary knob (`Host_KnobPivot`) -> cycles 4 telemetry nodes on the 3D OLED!
      const knobPiv = hostRoot.getObjectByName('Host_KnobPivot') ?? hostRoot.getObjectByName('Host_PwrKnobBase');
      if (knobPiv) {
        this.hostKnobPivot = knobPiv;
        this.interactives.push({
          id: 'host-rotary-knob',
          label: '主机旋钮 · 切换仪表',
          object: knobPiv,
          kind: 'host-part',
          onClick: () => this.station === 'host' ? this.stepHostKnob() : this.focusStation('host'),
        });
      }

      // Clicking the OLED screen directly while focused also steps node cleanly
      const hostOledObj = hostRoot.getObjectByName('Host_OledScreen');
      if (hostOledObj) {
        this.interactives.push({
          id: 'host-oled',
          label: '主机 OLED',
          object: hostOledObj,
          kind: 'host-part',
          onClick: () => {
            if (this.station !== 'host') this.focusStation('host');
            else this.stepHostKnob();
          },
        });
      }

      // Chassis fallback: clicking body zooms cleanly into `'host'` closeup (zero popup!)
      this.interactives.push({
        id: 'mini-host',
        label: 'LJWEN-MINI 主机',
        object: hostRoot,
        kind: 'host',
        onClick: () => {
          if (this.station !== 'host') {
            this.focusStation('host');
            this.callbacks.onInteractionEvent({ type: 'host-click' });
          } else {
            this.stepHostKnob();
          }
        },
      });
    }

    // 7. Walnut turntable: tonearm, brass knob and paper label.
    const ttRoot = root.getObjectByName('Hero_Turntable_Root');
    if (ttRoot) {
      this.turntableSpinPivot = ttRoot.getObjectByName('TT_SpinPivot') ?? null;
      this.turntableArmPivot = ttRoot.getObjectByName('TT_ArmPivot') ?? null;
      this.turntableKnobNode = ttRoot.getObjectByName('TT_Knob') ?? null;
      this.deck = fitTurntable(ttRoot, this.softShadowTex);
      if (this.turntableKnobNode) {
        this.turntableKnobBaseRotY = this.turntableKnobNode.rotation.y;
        this.interactives.push({
          id: 'turntable-knob',
          label: '唱机旋钮 · 落针/抬针',
          object: this.turntableKnobNode,
          kind: 'turntable-part',
          onClick: () => this.toggleTurntable(),
        });
      }
      if (this.turntableArmPivot) {
        this.interactives.push({
          id: 'turntable-arm',
          label: '唱臂 · 落针/抬针',
          object: this.turntableArmPivot,
          kind: 'turntable-part',
          onClick: () => this.toggleTurntable(),
        });
      }
      this.interactives.push({
        id: 'turntable-label',
        label: '黑胶圆标 · 切换唱片',
        object: this.deck.centre,
        kind: 'turntable-label',
        onClick: () => this.cycleVinylTrack(),
      });
      this.interactives.push({
        id: 'vinyl-turntable',
        label: '黑胶唱机',
        object: ttRoot,
        kind: 'turntable',
        onClick: () => {
          if (this.station !== 'turntable') {
            this.focusStation('turntable');
          } else {
            this.toggleTurntable();
          }
        },
      });
    }

    // 8. Argentina Chibi Messi Mate Cup + Wiggling Stainless Bombilla + Warm Steam!
    const mateRoot = root.getObjectByName('Hero_MessiMate_Root');
    if (mateRoot) {
      this.mateStrawPivot = mateRoot.getObjectByName('Mate_StrawPivot') ?? null;
      if (this.mateStrawPivot) {
        this.mateStrawBaseRotZ = this.mateStrawPivot.rotation.z;
      }
      this.steamMat = createSteamMaterial();
      // The bounding box of the entire cup includes the tall, angled straw.
      const rim = mateRoot.getObjectByName('Mate_Virola') ?? mateRoot.getObjectByName('Mate_YerbaLeaves');
      const mateCenter = rim ? rim.getWorldPosition(new THREE.Vector3()) :
        mateRoot.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, .084, 0));
      for (let i = 0; i < 3; i++) {
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.065, 0.12), this.steamMat);
        plane.position.copy(mateCenter);
        plane.position.y += .056;
        plane.rotation.y = (i * Math.PI) / 3;
        this.scene.add(plane);
      }
      this.interactives.push({
        id: 'messi-mate',
        label: '马黛茶',
        object: mateRoot,
        kind: 'mate',
        onClick: () => {
          this.mateWiggleEnergy = 1.0;
          this.mateSteamBoost = 1.0;
          this.wakeActivity();
          this.callbacks.onInteractionEvent({ type: 'mate-wiggle' });
        },
      });
    }

    // 9. Blackberry-Pink 75% Mechanical Keyboard
    const kbRoot = root.getObjectByName('Hero_BlackberryKB_Root');
    if (kbRoot) {
      const caps = kbRoot.getObjectByName('KB_BlackberryKeycaps');
      if (caps instanceof THREE.Mesh) this.keycaps = keycaps(caps);
      this.interactives.push({
        id: 'blackberry-kb',
        label: '黑莓粉 75% 机械键盘',
        object: kbRoot,
        kind: 'keyboard',
        onClick: hit => this.triggerKeyboardTap(hit.object === caps ? hit.uv : undefined),
      });
    }

    // 10. Station Four
    const wtRoot = root.getObjectByName('Hero_WalkieTalkie_Root');
    if (wtRoot) {
      this.interactives.push({
        id: 'walkie-talkie',
        label: '80s 对讲机',
        object: wtRoot,
        kind: 'walkie',
        onClick: () => this.triggerWalkieTalkieShow(),
      });
    }

    // 11. V14 #9: Tomorrow Express (`明日快递 · TOMORROW EXPRESS`) — Dedicated close-up + 8 poetic fortunes!
    const tmwRoot = root.getObjectByName('Hero_TomorrowExpress_Root');
    if (tmwRoot) {
      this.tomorrowFlapF = tmwRoot.getObjectByName('TMW_TopFlap_Front') ?? null;
      this.tomorrowFlapB = tmwRoot.getObjectByName('TMW_TopFlap_Back') ?? null;
      if (this.tomorrowFlapF) this.tomorrowFlapFBaseZ = this.tomorrowFlapF.rotation.z;
      if (this.tomorrowFlapB) this.tomorrowFlapBBaseZ = this.tomorrowFlapB.rotation.z;
      this.interactives.push({
        id: 'tomorrow-express',
        label: '明日快递',
        object: tmwRoot,
        kind: 'tomorrow-box',
        onClick: () => {
          this.openTomorrowExpress();
        },
      });
    }

    // 12. Curled Sleeping Orange-White Tabby Cat (`Hero_SleepingCat_Root`) — Q2-A 3-Stage Cozy Interaction!
    const catNode = root.getObjectByName('Hero_SleepingCat_Root');
    if (catNode) {
      this.catRoot = catNode;
      this.catBaseScale.copy(catNode.scale);
      const yawChild = catNode.getObjectByName('Hero_SleepingCat_Yaw');
      if (yawChild) {
        this.catYawNode = yawChild;
        this.catBaseYawY = yawChild.rotation.y;
      }
      this.interactives.push({
        id: 'sleeping-cat',
        label: '橘白睡猫',
        object: catNode,
        kind: 'cat',
        onClick: () => this.triggerCatPet(),
      });
    }

    // 13. Sky Candle Kid & Demogorgon Statues (V14 #7: Demogorgon click is silent — visual crimson breath only!)
    const skyNode = root.getObjectByName('Hero_SkyKid_Root');
    if (skyNode) {
      this.interactives.push({
        id: 'sky-candle-kid',
        label: '光之子',
        object: skyNode,
        kind: 'sky',
        onClick: () => {
          this.skySwellTimer = 2.4;
          this.wakeActivity();
          this.callbacks.onInteractionEvent({ type: 'sky-candle' });
        },
      });
    }

    const demoNode = root.getObjectByName('Hero_Demogorgon_Root');
    if (demoNode) {
      this.interactives.push({
        id: 'demogorgon',
        label: '魔神雕像',
        object: demoNode,
        kind: 'demogorgon',
        onClick: () => {
          // V14 #7: Silent visual crimson pulse ONLY — zero audio interruption!
          this.demoPulseTimer = 3.2;
          this.wakeActivity();
          this.callbacks.onInteractionEvent({ type: 'demogorgon' });
        },
      });
    }
  }

  private wireDynamicLayer(root: THREE.Group): void {
    this.scene.add(root);
    root.updateMatrixWorld(true);

    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
          if (m.map) m.map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
          if (m.name.includes('SpectaclesNosePad')) {
            m.transparent = true;
            m.opacity = 0.28;
            m.roughness = 0.36;
            m.depthWrite = false;
          } else if (m.name.includes('CrystalClearLens') || m.name.toLowerCase().includes('glass')) {
            m.transparent = true;
            m.opacity = 0.18;
            m.roughness = 0.04;
            m.depthWrite = false;
          } else {
            enhanceDynamicPropMaterial(m, this.sharedUniforms, { specOcc: 0.76, warmBounce: 0.24 });
          }
        }
      }
    });

    // 1. Dynamic Floor Football (`Ball_Trionda2026_Root` -> centered child `Trionda2026_Sphere`, ZERO floor clipping!)
    const ballNode = root.getObjectByName('Ball_Trionda2026_Root');
    if (ballNode) {
      this.triondaBall = ballNode;
      this.triondaSphere = ballNode.getObjectByName('Trionda2026_Sphere') ?? ballNode.children[0] ?? null;
      this.triondaBasePos.copy(ballNode.position);
      const sMat = new THREE.MeshBasicMaterial({
        map: this.softShadowTex,
        transparent: true,
        opacity: 0.64,
        depthWrite: false,
      });
      this.triondaShadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.28), sMat);
      this.triondaShadowDisc.rotation.x = -Math.PI / 2;
      this.triondaShadowDisc.position.set(ballNode.position.x, -0.758, ballNode.position.z);
      this.scene.add(this.triondaShadowDisc);

      this.interactives.push({
        id: 'trionda-2026',
        label: '2026 Trionda 足球',
        object: ballNode,
        kind: 'ball',
        onClick: () => this.triggerBallBounce(),
      });
    }

    // 2. Spinning Cervélo Rear Aero Wheel (`Bike_RearWheel`)
    const rwNode = root.getObjectByName('Bike_RearWheel');
    if (rwNode) {
      this.bikeRearWheel = rwNode;
      this.interactives.push({
        id: 'cervelo-rear-wheel',
        label: 'Cervélo 后轮',
        object: rwNode,
        kind: 'bike-wheel',
        onClick: () => {
          if (this.station !== 'trophy-bike') {
            this.focusStation('trophy-bike');
          } else {
            this.triggerBikeSpin();
          }
        },
      });
    }

    // 3. Round Optical Spectacles (`CC0_round_spectacles`)
    const specNode = root.getObjectByName('CC0_round_spectacles');
    if (specNode) {
      this.glassesDeskGroup = specNode;
      const specBox = new THREE.Box3().setFromObject(specNode);
      const specC = specBox.getCenter(new THREE.Vector3());
      const shMat = new THREE.MeshBasicMaterial({
        map: this.softShadowTex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      this.glassesShadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.13), shMat);
      this.glassesShadowDisc.rotation.x = -Math.PI / 2;
      this.glassesShadowDisc.position.set(specC.x, specBox.min.y + 0.001, specC.z);
      this.scene.add(this.glassesShadowDisc);

      this.interactives.push({
        id: 'desk-spectacles',
        label: '细框光学眼镜',
        object: specNode,
        kind: 'glasses',
        onClick: () => this.toggleGlasses(),
      });

      this.buildWornOpticalSpectaclesRig(specNode);
    }

    // 4. Q3-A Dynamic Swinging Solid-Brass Regulator Pendulum (`Hero_WallClock_Pendulum`)
    const pendNode = root.getObjectByName('Hero_WallClock_Pendulum');
    if (pendNode) {
      this.wallClockPendulum = pendNode;
    }

    // 5. Q2-A Upper-Right Window Pane Classical Astronomical Brushed-Brass Wind Chime (`Hero_WindChime_Root`)
    const chimeNode = root.getObjectByName('Hero_WindChime_Root');
    if (chimeNode) {
      // V15A: Lower wind chime ~18cm & shift slightly right so gleaming brass rods + catcher are clearly visible from seated view
      // while staying clean of both center window latch and top-right nav pills; add matching top cord up to window casing!
      chimeNode.position.x += 0.045;
      chimeNode.position.y -= 0.185;
      const topCordMat = new THREE.MeshStandardMaterial({
        color: '#6e5638',
        roughness: 0.42,
        metalness: 0.72,
      });
      const topCord = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.22, 8), topCordMat);
      topCord.position.set(0, 0.105, 0);
      topCord.name = 'Chime_TopExtensionCord';
      chimeNode.add(topCord);

      this.windChimeRoot = chimeNode;
      this.windChimeClapper = chimeNode.getObjectByName('Chime_ClapperPivot') ?? null;
      this.interactives.push({
        id: 'astronomical-wind-chime',
        label: '古典黄铜星月风铃',
        object: chimeNode,
        kind: 'wind-chime',
        onClick: () => this.triggerWindChimeBrush(),
      });
    }
  }

  private buildWornOpticalSpectaclesRig(deskSpecNode: THREE.Object3D): void {
    const wornClone = deskSpecNode.clone(true);
    wornClone.position.set(0, 0, 0);
    wornClone.rotation.set(0, 0, 0);
    wornClone.scale.setScalar(1);
    wornClone.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(wornClone);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const normScale = 0.145 / Math.max(rawSize.x, rawSize.z, 0.001);
    wornClone.scale.setScalar(normScale);
    wornClone.updateMatrixWorld(true);

    const wBox = new THREE.Box3().setFromObject(wornClone);
    const wCenter = wBox.getCenter(new THREE.Vector3());
    const lensFrontZ = wBox.max.z - 0.003;

    const centeredHolder = new THREE.Group();
    wornClone.position.set(-wCenter.x, -wCenter.y, -lensFrontZ);
    centeredHolder.add(wornClone);
    centeredHolder.rotation.y = Math.PI;
    // Ultra-clean slim circular antique wire-frame framing (zero inner nose-pad arms, zero rim clipping!)
    centeredHolder.scale.set(1.16, 1.14, 0.40);

    this.glassesLensMat = createGlassesLensMaterial(this.glassesCopyTex);
    const wornFrameMat = new THREE.MeshStandardMaterial({
      color: '#4c3622',
      roughness: 0.24,
      metalness: 0.88,
      envMapIntensity: 1.25,
    });
    // Completely invisible on camera-worn rig: hide BOTH silicone pads AND inner metal nose-pad wire arms!
    const invisiblePadMat = new THREE.MeshBasicMaterial({ visible: false });

    wornClone.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      const newMats = mats.map((m) => {
        const mn = (m?.name || '').toLowerCase();
        if (mn.includes('nosepad') || mn.includes('nosearm')) {
          return invisiblePadMat;
        }
        if (mn.includes('lens') || mn.includes('glass')) {
          child.renderOrder = 10;
          return this.glassesLensMat;
        }
        child.renderOrder = 1;
        this.glassesFrameMeshes.push(child);
        return wornFrameMat;
      });
      child.material = Array.isArray(child.material) ? newMats : newMats[0];
    });

    const wornRig = new THREE.Group();
    wornRig.add(centeredHolder);
    wornRig.visible = false;
    this.glassesLensScene.add(wornRig);
    this.glassesWornRig = wornRig;
  }

  private buildLivingRainWindow(
    vistaTex: THREE.Texture,
    depthTex: THREE.Texture,
    lightsTex: THREE.Texture,
  ): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.livingWindow = new LivingRainWindowSystem(vistaTex, depthTex, lightsTex, w, h);
    this.scene.add(this.livingWindow.glassMesh);

    this.interactives.push({
      id: 'window-rain',
      label: '雨窗',
      object: this.livingWindow.glassMesh,
      kind: 'window',
      onClick: () => {
        if (this.station !== 'window') {
          this.focusStation('window');
          this.callbacks.onInteractionEvent({ type: 'window-click' });
        }
      },
    });
  }

  private buildAtmosphericParticles(): void {
    const count = 84;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -0.78 + Math.random() * 0.44;
      positions[i * 3 + 1] = 0.05 + Math.random() * 0.28;
      positions[i * 3 + 2] = -0.24 + Math.random() * 0.56;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.dustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uLampMix: { value: 1.0 } },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.30 + aPhase) * 0.020;
          p.y += sin(uTime * 0.24 + aPhase * 1.7) * 0.016;
          p.z += cos(uTime * 0.28 + aPhase * 0.9) * 0.016;
          float dist = length(p - vec3(-0.418, 0.28, -0.05));
          vAlpha = exp(-dist * dist * 2.8) * (0.45 + 0.55 * sin(uTime * 0.85 + aPhase * 3.0));
          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(9.0 / max(-mvPos.z, 0.25), 1.4, 3.4);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uLampMix;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float circle = smoothstep(0.5, 0.1, d);
          gl_FragColor = vec4(1.0, 0.84, 0.58, circle * vAlpha * 0.22 * uLampMix);
        }
      `,
    });
    this.scene.add(new THREE.Points(geo, this.dustMat));
  }

  // ==================== DIEGETIC 3D HELPER METHODS ====================

  private resolveStickyRowFromUV(uv?: THREE.Vector2): number {
    if (!uv) return -1;
    // Canvas y = uv.y * 512 (glTF flipY=false: v=0 is top 'TODAY', v=1 is bottom counter)
    if (uv.y >= 0.27 && uv.y < 0.43) return 0;
    if (uv.y >= 0.43 && uv.y < 0.58) return 1;
    if (uv.y >= 0.58 && uv.y < 0.75) return 2;
    return -1;
  }

  private redrawStickyNote(): void {
    if (!this.stickyNoteMat) return;
    this.stickyNoteMat.map?.dispose();
    this.stickyNoteMat.map = createStickyNoteTexture(this.stickyTodos, this.stickyHoveredRow);
    this.stickyNoteMat.needsUpdate = true;
    this.wakeActivity();
  }

  private resolveFolioZoneFromUV(uv?: THREE.Vector2): 'email' | 'github' | null {
    if (!uv) return null;
    if (uv.x < 0.08 || uv.x > 0.92) return null;
    if (uv.y >= 0.40 && uv.y <= 0.56) return 'email';
    if (uv.y >= 0.58 && uv.y <= 0.74) return 'github';
    return null;
  }

  public finishFolioCopy(copied: boolean): boolean {
    if (this.station !== 'folio') return false;
    this.folioCopiedTimer = copied ? 2.4 : 0;
    this.redrawFolioSheet();
    return true;
  }

  private redrawFolioSheet(): void {
    if (!this.folioSheetMat) return;
    this.folioSheetMat.map?.dispose();
    this.folioSheetMat.map = createCorrespondenceFolioTexture(
      this.folioCopiedTimer > 0,
      this.folioHoveredZone,
    );
    this.folioSheetMat.needsUpdate = true;
    this.wakeActivity();
  }

  private redrawHostOled(): void {
    const meter = this.hostNodeIdx === 1 ? this.callbacks.getAudioMeter?.() : null;
    const track = this.vinylTracks[this.vinylTrackIdx % this.vinylTracks.length];
    const vinylLabel = this.turntablePlaying ? `落针  ${track?.side ?? 'LP'}` : '已抬针';
    this.hostOledCanvas.render({
      pageIdx: this.hostNodeIdx,
      toggles: this.hostToggleState,
      elapsed: this.reducedMotion ? 0 : this.elapsed,
      lampOn: this.lampTarget > 0.5,
      soundOn: this.callbacks.isSoundEnabled?.() ?? false,
      vinylLabel,
      fps: this.measuredFps,
      meterLevel: meter?.level ?? 0,
      meterBins: meter?.bins ?? [],
    });
  }

  private setHostSwitch(idx: number, on: boolean): void {
    this.hostToggleState[idx] = on;
    const led = this.hostLedMats[idx];
    if (led) {
      led.color.set(on ? '#ffd280' : '#3a2d1f');
      led.emissiveIntensity = on ? 1.85 : 0.08;
    }
  }

  public flipHostToggle(idx: number): void {
    if (idx < 0 || idx > 2) return;
    if (idx === 0) {
      this.toggleMonitorPower();
    } else {
      this.setHostSwitch(idx, !this.hostToggleState[idx]);
      this.redrawHostOled();
    }
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'host-toggle', payload: idx });
  }

  public stepHostKnob(direction: -1 | 1 = 1): void {
    const count = HostOledCanvas.pages.length;
    this.hostNodeIdx = (this.hostNodeIdx + direction + count) % count;
    this.hostKnobTargetZ -= direction * Math.PI * 0.5;
    this.wakeActivity();
    this.redrawHostOled();
    this.callbacks.onInteractionEvent({ type: 'host-knob', payload: this.hostNodeIdx });
  }

  // ==================== PUBLIC CONTROLS & INTERACTIONS ====================


  // Entry uses the current overview pose as a live goal so dragging never snaps back.
  public beginThresholdTear(): void {
    this.enteredAt = performance.now();
    this.entryComplete = true;
    this.firstLightPending = true;
    this.lampTarget = 1.0;
    this.seating = !this.reducedMotion;
    this.panOffset.set(0, 0);
    this.targetPanOffset.set(0, 0);
    this.station = 'overview';
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.targetOrbitYaw = 0;
    this.targetOrbitPitch = 0;
    this.zoomFactor = 1.0;
    this.targetZoomFactor = 1.0;

    this.savedOverviewLook = { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0 };
    this.camStartDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this.camFlightT = this.seating ? 0 : 1;
    this.camFlightDur = 1.22;

    this.wakeActivity();
  }

  public setColdThresholdStillPose(): void {
    this.handoff = null;
    this.cancelWalkieTalkieShow();
    this.tomorrowPhase = 'idle';
    this.tomorrowRevealTimer = 0;
    this.tomorrowOpen = false;
    this.radioCloseup = this.radioFraming = this.radioShelf = 0;
    this.unlockMonitor();
    this.entryComplete = false;
    this.station = 'overview';
    this.lampTarget = 0.0;
    this.lampMix = 0.0;
    this.seating = false;
    this.camPos.copy(THRESHOLD_ENTRY_POS);
    this.camTarget.copy(THRESHOLD_ENTRY_TARGET);
    this.camGoalPos.copy(this.camPos);
    this.camGoalTarget.copy(this.camTarget);
    this.camFlightT = 1.0;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    this.updateLightingRig(0);
    this.wakeActivity();
  }

  public skipGateImmediate(): void {
    this.entryComplete = true;
    this.lampMix = this.lampTarget;
    this.camPos.copy(CAMERA_PRESETS.overview.pos);
    this.camTarget.copy(CAMERA_PRESETS.overview.target);
    this.camGoalPos.copy(this.camPos);
    this.camGoalTarget.copy(this.camTarget);
    this.camFlightT = 1.0;
    this.wakeActivity();
  }

  private inspectCabinet(next: 'runners' | 'bib', column: number, rear = false): void {
    if (this.station === next && this.cabinetColumn === column && this.rearShoe === rear) {
      this.returnToOverview();
      return;
    }
    this.cabinetColumn = column;
    this.rearShoe = rear;
    this.focusStation(next);
    if (next === 'runners') this.callbacks.onInteractionEvent({ type: 'shoe-tap' });
  }

  public stepCabinet(dir: -1 | 1): void {
    if (this.station === 'runners' || this.station === 'bib') {
      this.inspectCabinet(this.station, (this.cabinetColumn + dir + 3) % 3, this.rearShoe);
    }
  }

  public focusStation(next: StationId): void {
    this.handoff = null;
    this.cancelWalkieTalkieShow();
    this.radioCloseup = this.radioFraming = this.radioShelf = 0;
    this.seating = false;
    const prevStation = this.station;
    if (next !== 'tomorrow-box') {
      this.tomorrowPhase = 'idle';
      this.tomorrowRevealTimer = 0;
    }
    if (next === 'overview') {
      this.returnToOverview(false);
      return;
    }
    // Save current free panoramic view ONLY when leaving overview (keep original pre-focus pose across chained gallery tour!)
    if (this.station === 'overview') {
      this.savedOverviewLook = {
        yaw: this.targetOrbitYaw,
        pitch: this.targetOrbitPitch,
        zoom: this.targetZoomFactor,
        panX: this.targetPanOffset.x,
        panY: this.targetPanOffset.y,
      };
    } else if (
      this.station === 'monitor' &&
      (next === 'journal' || next === 'folio' || next === 'books' || next === 'host' || next === 'turntable')
    ) {
      // Leaving monitor directly to another desk prop settles back at the centered desk seat on Esc.
      this.savedOverviewLook = { yaw: 0, pitch: 0, zoom: 1.0, panX: 0, panY: 0 };
    }
    this.station = next;
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.targetOrbitYaw = 0;
    this.targetOrbitPitch = 0;
    this.panOffset.set(0, 0);
    this.targetPanOffset.set(0, 0);
    this.zoomFactor = 1.0;
    this.targetZoomFactor = 1.0;
    this.windowLookOffset.set(0, 0);
    const cabinetSlide = (next === 'runners' || next === 'bib') && (prevStation === 'runners' || prevStation === 'bib');
    const dur = cabinetSlide ? .54 : ARTWORK_INSPECT_STATIONS.has(next) ? .78 : .86;
    this.flyToStation(next, this.reducedMotion ? 0.01 : dur, prevStation);
    this.callbacks.onStationChange(next);
    this.wakeActivity();
  }

  /**
   * V13 Q4-A Horizontal Gallery Patrol (`ArrowLeft` / `ArrowRight`):
   * Smoothly glides along Left Wall (`PB ↔ Osako ↔ Messi ↔ Vingegaard ↔ Pinboard`) or Right Wall (`Huashan ↔ Starry Night ↔ Wall Clock`)!
   */
  public stepGalleryTour(dir: -1 | 1): boolean {
    const leftIdx = LEFT_GALLERY_TOUR.indexOf(this.station);
    if (leftIdx >= 0) {
      const next = LEFT_GALLERY_TOUR[(leftIdx + dir + LEFT_GALLERY_TOUR.length) % LEFT_GALLERY_TOUR.length];
      this.focusStation(next);
      return true;
    }
    const trophyIdx = TROPHY_SHELF_TOUR.indexOf(this.station);
    if (trophyIdx >= 0) {
      const next = TROPHY_SHELF_TOUR[(trophyIdx + dir + TROPHY_SHELF_TOUR.length) % TROPHY_SHELF_TOUR.length];
      this.focusStation(next);
      return true;
    }
    const rightIdx = RIGHT_GALLERY_TOUR.indexOf(this.station);
    if (rightIdx >= 0) {
      const next = RIGHT_GALLERY_TOUR[(rightIdx + dir + RIGHT_GALLERY_TOUR.length) % RIGHT_GALLERY_TOUR.length];
      this.focusStation(next);
      return true;
    }
    return false;
  }

  /**
   * V13 Q6-1 Zero-Jump Pure Pose + Unit-Look-Ray Return to Overview:
   * Captures exact current camera world position & unit forward ray and interpolates seamlessly to the exact
   * pre-focus `computeOverviewCameraPose(...)` pose with ZERO `zoomFactor` double-multiply snap!
   */
  public returnToOverview(resetCenter = false): void {
    const prevStation = this.station;
    this.seating = false;
    this.tomorrowPhase = 'idle';
    this.tomorrowRevealTimer = 0;
    this.station = 'overview';
    this.windowLookOffset.set(0, 0);
    if (resetCenter) {
      this.savedOverviewLook = { yaw: 0, pitch: 0, zoom: 1.0, panX: 0, panY: 0 };
    }
    this.targetOrbitYaw = this.savedOverviewLook.yaw;
    this.targetOrbitPitch = this.savedOverviewLook.pitch;
    this.targetZoomFactor = this.savedOverviewLook.zoom;
    this.targetPanOffset.set(this.savedOverviewLook.panX, this.savedOverviewLook.panY);
    this.orbitYaw = this.targetOrbitYaw;
    this.orbitPitch = this.targetOrbitPitch;
    this.zoomFactor = this.targetZoomFactor;
    this.panOffset.copy(this.targetPanOffset);

    if (this.stickyHoveredRow !== -1) {
      this.stickyHoveredRow = -1;
      this.redrawStickyNote();
    }
    if (this.folioHoveredZone !== null) {
      this.folioHoveredZone = null;
      this.redrawFolioSheet();
    }

    const goal = this.computeOverviewCameraPose(
      this.targetOrbitYaw,
      this.targetOrbitPitch,
      this.targetZoomFactor,
      this.targetPanOffset,
    );
    this.camStartPos.copy(this.camera.position);
    this.camStartDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this.camStartFov = this.camera.fov;

    this.camGoalPos.copy(goal.pos);
    this.camGoalTarget.copy(goal.target);
    this.camGoalDir.copy(goal.target).sub(goal.pos).normalize();
    this.camGoalFov = goal.fov;
    this.configureFlightTrajectory(this.camStartPos, this.camGoalPos, this.camStartDir, this.camGoalDir, prevStation, 'overview');
    this.camFlightT = 0.0;
    this.camFlightDur = this.reducedMotion ? 0.01 : this.computeFlightDuration(false);

    this.unlockMonitor();
    this.callbacks.onStationChange('overview');
    this.wakeActivity();
  }

  public setOverviewLook(yaw: number, pitch = 0, zoom = 1.0): void {
    this.station = 'overview';
    this.camFlightT = 1.0;
    this.camPos.copy(CAMERA_PRESETS.overview.pos);
    this.camTarget.copy(CAMERA_PRESETS.overview.target);
    this.orbitYaw = THREE.MathUtils.clamp(yaw, -1.34, 1.42);
    this.targetOrbitYaw = this.orbitYaw;
    this.orbitPitch = THREE.MathUtils.clamp(pitch, -0.34, 0.34);
    this.targetOrbitPitch = this.orbitPitch;
    this.zoomFactor = THREE.MathUtils.clamp(zoom, 0.48, 1.32);
    this.targetZoomFactor = this.zoomFactor;
    this.wakeActivity();
  }

  private computeOverviewCameraPose(
    yaw: number,
    pitch: number,
    zoom: number,
    pan: THREE.Vector2,
  ): { pos: THREE.Vector3; target: THREE.Vector3; fov: number } {
    const basePos = CAMERA_PRESETS.overview.pos;
    const baseTarget = CAMERA_PRESETS.overview.target;
    const baseDir = baseTarget.clone().sub(basePos).normalize();
    const baseYaw = Math.atan2(-baseDir.x, -baseDir.z);
    const basePitch = Math.asin(THREE.MathUtils.clamp(baseDir.y, -0.95, 0.95));

    // Grounded seated head-turn: calm natural swivel with minimal near-field parallax shear.
    const sideLift = 1.0 - Math.cos(yaw);
    const anchorPos = this._tmpVecA.set(
      basePos.x + Math.sin(yaw) * 0.12 + pan.x,
      basePos.y + sideLift * 0.018 + pan.y,
      basePos.z - sideLift * 0.10,
    );

    const lookYaw = baseYaw + yaw;
    const lookPitch = THREE.MathUtils.clamp(basePitch + pitch + sideLift * 0.020, -0.46, 0.38);
    const cosP = Math.cos(lookPitch);
    const lookDir = this._tmpVecB.set(-Math.sin(lookYaw) * cosP, Math.sin(lookPitch), -Math.cos(lookYaw) * cosP);

    const dollyShift = (1.0 - zoom) * 1.05;
    const finalPos = anchorPos.addScaledVector(lookDir, dollyShift);
    const centerWeight = Math.max(0, Math.cos(yaw));
    const deskLean = THREE.MathUtils.smoothstep(-pitch, 0.06, 0.34) * centerWeight;
    finalPos.z -= deskLean * 0.02;
    finalPos.x = THREE.MathUtils.clamp(finalPos.x, -1.86, 1.84);
    finalPos.y = THREE.MathUtils.clamp(finalPos.y, 0.08, 1.72);
    finalPos.z = THREE.MathUtils.clamp(finalPos.z, -0.52, 2.24);
    const lookTarget = this._tmpVecC.copy(finalPos).addScaledVector(lookDir, 2.1);
    // Strictly constant FOV across horizontal/vertical mouse look (eliminates Hitchcock vertigo!)
    const fov = this.computeAdaptiveFov(CAMERA_PRESETS.overview.fov);
    return { pos: finalPos, target: lookTarget, fov };
  }

  private configureFlightTrajectory(
    startPos: THREE.Vector3,
    goalPos: THREE.Vector3,
    startDir: THREE.Vector3,
    goalDir: THREE.Vector3,
    fromStation: StationId,
    toStation: StationId,
  ): void {
    // Yaw=0 faces front window (-Z); +PI/2 faces right wall (+X); -PI/2 faces left wall (-X).
    // Interpolating yaw/pitch avoids chord-lerp midpoint whips and never spins through the rear wall!
    this.camStartYaw = Math.atan2(startDir.x, -startDir.z);
    this.camStartPitch = Math.asin(THREE.MathUtils.clamp(startDir.y, -0.98, 0.98));
    let goalYaw = Math.atan2(goalDir.x, -goalDir.z);
    let dYaw = goalYaw - this.camStartYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    // Keep cross-room turns turning smoothly through the front window hemisphere instead of rear wall.
    if (Math.abs(dYaw) > 2.65) {
      goalYaw = this.camStartYaw + (this.camStartYaw > 0 ? -Math.abs(dYaw) : Math.abs(dYaw));
    } else {
      goalYaw = this.camStartYaw + dYaw;
    }
    this.camGoalYaw = goalYaw;
    this.camGoalPitch = Math.asin(THREE.MathUtils.clamp(goalDir.y, -0.98, 0.98));

    const horizDist = Math.hypot(goalPos.x - startPos.x, goalPos.z - startPos.z);
    const involvesShelf = toStation === 'tomorrow-box' || fromStation === 'tomorrow-box';
    const toCabinet = toStation === 'runners' || toStation === 'bib';
    const fromCabinet = fromStation === 'runners' || fromStation === 'bib';
    if (toCabinet !== fromCabinet) {
      // Round the left corner of the desk before dropping to the plinth.
      this.camArcMid.addVectors(startPos, goalPos).multiplyScalar(.5);
      this.camArcMid.x = Math.min(-1.17, this.camArcMid.x);
      this.camArcMid.y = Math.max(.22, this.camArcMid.y);
      this.camHasArc = true;
    } else if (involvesShelf || (horizDist > 0.95 && Math.abs(this.camGoalYaw - this.camStartYaw) > 0.7)) {
      this.camArcMid.addVectors(startPos, goalPos).multiplyScalar(0.5);
      if (involvesShelf) {
        // Swing gently clear of the right desk corner & chair while descending smoothly to the bottom shelf.
        this.camArcMid.x = Math.min(this.camArcMid.x, 0.56);
        this.camArcMid.z = Math.max(this.camArcMid.z, 1.08);
        this.camArcMid.y = Math.max(this.camArcMid.y + 0.08, 0.08);
      } else {
        this.camArcMid.z = Math.min(2.15, this.camArcMid.z + 0.08);
        this.camArcMid.y += 0.02;
      }
      this.camHasArc = true;
    } else {
      this.camHasArc = false;
    }
  }

  private computeFlightDuration(cabinetSlide: boolean): number {
    if (cabinetSlide) return 0.54;
    const yawSpan = Math.abs(this.camGoalYaw - this.camStartYaw);
    const dist = this.camStartPos.distanceTo(this.camGoalPos);
    return THREE.MathUtils.clamp(0.56 + yawSpan * 0.24 + dist * 0.12, 0.62, 1.05);
  }

  private flyToStation(next: StationId, duration: number, prevStation: StationId = this.station): void {
    const preset = CAMERA_PRESETS[next];
    this.camStartPos.copy(this.camera.position);
    this.camStartDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this.camStartFov = this.camera.fov;

    this.camGoalPos.copy(preset.pos);
    this.camGoalTarget.copy(preset.target);
    if (next === 'bib' || next === 'runners') {
      const i = this.cabinetColumn;
      const item = next === 'bib' ? this.cabinet!.cards[i] : this.shoeNodes[i * 2 + Number(this.rearShoe)].node;
      const z = item.getWorldPosition(this._tmpVecA).z;
      this.camGoalPos.z += z - preset.target.z;
      this.camGoalTarget.z = z;
      if (next === 'runners' && this.rearShoe) {
        // Look down through the gap between the rail and the front shoe.
        this.camGoalPos.set(-1.63, -.062, z + .09);
        this.camGoalTarget.set(-2.16, -.458, z + .016);
      }
    }
    this.camGoalDir.copy(this.camGoalTarget).sub(this.camGoalPos).normalize();
    this.camGoalFov = this.computeAdaptiveFov(preset.fov);
    this.configureFlightTrajectory(this.camStartPos, this.camGoalPos, this.camStartDir, this.camGoalDir, prevStation, next);
    this.camFlightT = 0.0;
    const cabinetSlide = (next === 'runners' || next === 'bib') && (prevStation === 'runners' || prevStation === 'bib');
    this.camFlightDur = this.reducedMotion ? 0.01 : Math.max(0.01, duration > 0 ? this.computeFlightDuration(cabinetSlide) : 0.01);
    if (next !== 'monitor') this.unlockMonitor();
  }

  private unlockMonitor(): void {
    if (!this.monitorDomLocked) return;
    this.monitorDomLocked = false;
    this.callbacks.onMonitorRect({ left: 0, top: 0, width: 0, height: 0, locked: false });
  }

  private getMonitorBrightness(): number {
    return [0.72, 0.86, 1.0][this.monitorBrightnessIdx] ?? 1.0;
  }

  private showMonitorOsd(text: string): void {
    this.monitorOsdBanner = text;
    this.monitorOsdTimer = 1.65;
    if (this.monitorPower === 'on') {
      this.updateClockVisuals(true);
    }
    this.emitMonitorDisplayState();
  }

  private emitMonitorDisplayState(): void {
    this.callbacks.onMonitorDisplayChange?.(
      this.monitorDisplayMode,
      this.getMonitorBrightness(),
      this.monitorPower,
      this.monitorOsdBanner,
    );
  }

  public setDesktopSnapshot(snap: DesktopPreviewSnapshot): void {
    this.desktopSnapshot = snap;
    if (this.monitorPower === 'on') {
      this.updateClockVisuals(true);
    }
  }

  public getMonitorPower(): MonitorPowerState {
    return this.monitorPower;
  }

  public skipMonitorBoot(): void {
    if (this.monitorPower === 'booting') {
      this.completeMonitorBoot();
    }
  }

  public restartMonitor(): void {
    this.hasColdBooted = false;
    this.monitorIsWarmWake = false;
    this.monitorPower = 'off';
    this.unlockMonitor();
    this.startMonitorBoot(true);
  }

  private handleMonitorClick(): void {
    if (this.monitorPower === 'off' || this.monitorPower === 'shutting-down') {
      this.startMonitorBoot();
      this.focusStation('monitor');
      return;
    }
    if (this.monitorPower === 'booting') {
      this.completeMonitorBoot();
      if (this.station !== 'monitor') this.focusStation('monitor');
      return;
    }
    this.focusStation('monitor');
    this.callbacks.onInteractionEvent({ type: 'monitor-click' });
  }

  public toggleMonitorPower(): void {
    this.monPowerBtnDip = 1.0;
    if (this.monitorPower === 'off' || this.monitorPower === 'shutting-down') {
      this.startMonitorBoot();
    } else if (this.monitorPower === 'booting') {
      // Mid-boot power press cancels cleanly to off
      this.monitorPower = 'off';
      this.monitorBootSec = 0;
      this.unlockMonitor();
      this.monitorCanvas.renderOff();
      this.setHostSwitch(0, false);
      this.redrawHostOled();
      this.emitMonitorDisplayState();
      this.callbacks.onInteractionEvent({ type: 'monitor-shutdown' });
    } else {
      this.shutdownMonitor();
    }
  }

  public startMonitorBoot(forceCold = false): void {
    if (this.monitorPower === 'booting' || this.monitorPower === 'on') return;
    this.monPowerBtnDip = 1.0;
    this.monitorIsWarmWake = !forceCold && this.hasColdBooted && !this.reducedMotion;
    this.monitorPower = 'booting';
    this.monitorBootSec = 0;
    this.monitorShutSec = 0;
    this.unlockMonitor();
    this.setHostSwitch(0, true);
    this.redrawHostOled();
    this.emitMonitorDisplayState();
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'monitor-boot' });
  }

  public shutdownMonitor(): void {
    if (this.monitorPower === 'off' || this.monitorPower === 'shutting-down') return;
    this.monPowerBtnDip = 1.0;
    this.monitorCanvas.captureShutdownSnapshot();
    this.monitorPower = 'shutting-down';
    this.monitorShutSec = 0;
    this.monitorOsdBanner = null;
    this.monitorOsdTimer = 0;
    this.unlockMonitor();
    this.setHostSwitch(0, false);
    this.redrawHostOled();
    this.emitMonitorDisplayState();
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'monitor-shutdown' });
  }

  public pressMonitorTacBtn(btnKind: number, animIdx: number): void {
    if (this.monTacBtns[animIdx]) {
      this.monTacBtns[animIdx].dip = 1.0;
    }
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'monitor-btn', payload: btnKind });
    if (this.monitorPower !== 'on') return;

    if (btnKind === 0) {
      const nextCh = (this.activeChannel + 4) % 5;
      this.activeChannel = nextCh;
      this.showMonitorOsd(`切换应用 · ${['此刻', '档案', '造物', '手记', '藏录'][nextCh]}`);
      this.callbacks.onInteractionEvent({ type: 'monitor-channel', payload: nextCh });
    } else if (btnKind === 1) {
      const nextCh = (this.activeChannel + 1) % 5;
      this.activeChannel = nextCh;
      this.showMonitorOsd(`切换应用 · ${['此刻', '档案', '造物', '手记', '藏录'][nextCh]}`);
      this.callbacks.onInteractionEvent({ type: 'monitor-channel', payload: nextCh });
    } else {
      this.showMonitorOsd('文件栏');
      this.callbacks.onInteractionEvent({ type: 'monitor-btn-aux' });
    }
  }

  public toggleMonitorDisplayMode(): void {
    this.showMonitorOsd('文件栏');
    this.callbacks.onInteractionEvent({ type: 'monitor-btn-aux' });
    this.wakeActivity();
  }

  public stepMonitorBrightness(): void {
    this.monRotaryTargetZ -= Math.PI * 0.5;
    this.monitorBrightnessIdx = (this.monitorBrightnessIdx + 1) % 3;
    const pct = Math.round(this.getMonitorBrightness() * 100);
    this.showMonitorOsd(`亮度 · ${pct}%`);
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'monitor-dial', payload: pct });
  }

  public powerOnMonitorImmediate(): void {
    this.completeMonitorBoot();
  }

  private completeMonitorBoot(): void {
    this.hasColdBooted = true;
    this.monitorPower = 'on';
    this.monitorBootSec = this.bootDuration;
    this.setHostSwitch(0, true);
    this.redrawHostOled();
    this.updateClockVisuals(true);
    this.emitMonitorDisplayState();
    if (this.station === 'monitor' && this.camFlightT >= 1.0) {
      this.monitorDomLocked = true;
      this.callbacks.onMonitorRect(this.computeMonitorScreenRect(true));
    }
    this.wakeActivity();
  }

  public toggleLamp(): boolean {
    this.cancelWalkieTalkieShow();
    const next = !this.desiredLampOn;
    this.desiredLampOn = next;
    if (next) {
      if (this.warmLightingReady) {
        this.lampTarget = 1.0;
      } else {
        this.snapWarmOnReady = false;
        void this.ensureWarmLighting();
      }
    } else {
      this.snapWarmOnReady = false;
      this.lampTarget = 0.0;
    }
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'lamp-toggle', payload: next });
    return next;
  }

  public async setLamp(on: boolean): Promise<void> {
    this.deckFrameReady = false;
    this.desiredLampOn = on;
    if (on && !this.warmLightingReady) {
      this.snapWarmOnReady = true;
      await this.ensureWarmLighting();
      return;
    }
    this.snapWarmOnReady = false;
    this.lampTarget = on ? 1.0 : 0.0;
    this.lampMix = this.lampTarget;
    this.eyeAdaptation = on ? 0.0 : 0.85;
    this.updateLightingRig(0);
    this.wakeActivity();
  }

  public toggleGlasses(): boolean {
    this.glassesOn = !this.glassesOn;
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'glasses-toggle', payload: this.glassesOn });
    this.emitTelemetryNow();
    return this.glassesOn;
  }

  public setGlasses(on: boolean): void {
    this.deckFrameReady = false;
    this.glassesOn = on;
    this.glassesAnimT = on ? 1.0 : 0.0;
    this.glassesMix = on ? 1.0 : 0.0;
    this.wakeActivity();
    this.emitTelemetryNow();
  }

  public toggleTurntable(): boolean {
    this.turntablePlaying = !this.turntablePlaying;
    this.turntableKnobTargetRot = this.turntablePlaying ? 0.65 : 0.0;
    const now = beijingDate();
    const clk = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
    this.kbOledCanvas.render(this.kbTapCount, clk, this.turntablePlaying);
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'turntable-toggle', payload: this.turntablePlaying });
    this.emitTelemetryNow();
    return this.turntablePlaying;
  }

  public selectVinylTrack(idx: number): void {
    this.vinylTrackIdx = ((idx % this.vinylTracks.length) + this.vinylTracks.length) % this.vinylTracks.length;
    this.updateVinylLabelVisual();
    this.wakeActivity();
  }

  public selectAndPlayVinyl(idx: number, source: 'vinyl-track' | 'vinyl-entry' | 'vinyl-console' = 'vinyl-track'): void {
    this.selectVinylTrack(idx);
    if (!this.turntablePlaying) {
      this.turntablePlaying = true;
      this.turntableKnobTargetRot = 0.65;
    }
    const now = beijingDate();
    const clk = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
    this.kbOledCanvas.render(this.kbTapCount, clk, this.turntablePlaying);
    this.callbacks.onInteractionEvent({ type: source, payload: this.vinylTrackIdx });
    this.wakeActivity();
  }

  public getTurntableState(): { playing: boolean; trackIdx: number } {
    return { playing: this.turntablePlaying, trackIdx: this.vinylTrackIdx };
  }

  private get hawkinsPlaying(): boolean {
    return this.turntablePlaying && this.vinylTracks[this.vinylTrackIdx]?.id === 'hawkins-1984';
  }

  private cycleVinylTrack(): void {
    this.selectAndPlayVinyl(this.vinylTrackIdx + 1);
  }

  private updateVinylLabelVisual(): void {
    if (!this.vinylLabelMat) return;
    const track = this.vinylTracks[this.vinylTrackIdx % this.vinylTracks.length];
    this.vinylLabelMat.map?.dispose();
    this.vinylLabelMat.map = createVinylLabelTexture(track);
    this.vinylLabelMat.needsUpdate = true;
  }

  public setActiveChannel(ch: number): void {
    this.activeChannel = ch;
    if (this.monitorPower === 'off' || this.monitorPower === 'shutting-down') {
      this.startMonitorBoot();
    } else if (this.monitorPower === 'on') {
      this.updateClockVisuals(true);
    }
    this.wakeActivity();
  }

  public selectBook(idx: number): void {
    this.bookNodes.forEach((b, i) => {
      b.selected = i === idx;
    });
    this.wakeActivity();
  }

  public turnJournalPage(dir: -1 | 1): number {
    if (this.camera.aspect < 1.04) {
      this.rightLeaf = !this.rightLeaf;
      if (this.rightLeaf === (dir === 1)) {
        this.wakeActivity();
        return this.currentSpread;
      }
    } else this.rightLeaf = false;
    const next = (this.currentSpread + dir + JOURNAL_SPREADS.length) % JOURNAL_SPREADS.length;
    this.currentSpread = next;
    if (this.journalPageMat) {
      this.journalPageMat.map?.dispose();
      this.journalPageMat.map = createJournalSpreadTexture(next);
      this.journalPageMat.needsUpdate = true;
    }
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'page-turn', payload: next });
    return next;
  }

  public triggerKeyboardTap(input?: string | THREE.Vector2): void {
    if (input && !this.reducedMotion) this.keycaps?.tap(input);
    this.kbTapCount += 1;
    const now = beijingDate();
    const clk = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
    this.kbOledCanvas.render(this.kbTapCount, clk, this.turntablePlaying);
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'keyboard-tap' });
  }

  public setTomorrowFlapsOpen(open: boolean): void {
    this.tomorrowOpen = open;
    if (!open) {
      this.tomorrowPhase = 'idle';
      this.tomorrowRevealTimer = 0;
    }
    this.wakeActivity();
  }

  public setTomorrowSigned(signed: boolean): void {
    if (this.tomorrowWaybillMat) {
      this.tomorrowWaybillMat.map?.dispose();
      this.tomorrowWaybillMat.map = createTomorrowWaybillTexture(signed);
      this.tomorrowWaybillMat.needsUpdate = true;
    }
    this.wakeActivity();
  }

  public openTomorrowExpress(): void {
    const alreadySettled = this.station === 'tomorrow-box' && this.camFlightT >= 0.99;
    if (alreadySettled) {
      if (this.tomorrowPhase === 'opening') return;
      this.tomorrowOpen = true;
      this.tomorrowPhase = 'opening';
      this.tomorrowRevealTimer = this.reducedMotion ? 0 : 0.16;
      this.callbacks.onInteractionEvent({ type: 'tomorrow-flaps' });
      this.wakeActivity();
      return;
    }
    this.tomorrowOpen = false;
    this.focusStation('tomorrow-box');
    this.tomorrowPhase = 'flying';
    this.tomorrowRevealTimer = 0;
    this.wakeActivity();
  }

  public triggerTomorrowBox(): void {
    this.tomorrowOpen = true;
    this.tomorrowPhase = 'revealed';
    this.tomorrowRevealTimer = 0;
    this.wakeActivity();
    this.callbacks.onInteractionEvent({
      type: 'tomorrow-box',
    });
  }

  public triggerWalkieTalkieShow(): void {
    if (this.cancelWalkieTalkieShow()) return;
    if (this.isDragging || this.isPanning) return;
    if (this.station !== 'overview') this.returnToOverview(false);
    this.walkieShowActive = true;
    this.hoveredId = null;
    this.callbacks.onHover(null);
    this.renderer.domElement.style.cursor = 'default';
    this.walkieShowNight = this.lampTarget < .5;
    this.radioEnd = this.walkieShowNight ? score.nightEnd : score.dayEnd;
    if (this.walkieShowNight) {
      const turn = Math.abs(.32 - this.targetOrbitYaw);
      this.radioEnd = 22.69 + Math.max(1.90, turn * 2.15);
    }
    this.radioRestart = !!this.handoff || this.radioFraming + this.radioShelf + this.radioCloseup > .001;
    this.radioArrival = 0;
    this.radioTime = -1;
    this.radioTakeover = this.isDragging || this.isPanning;
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'walkie-talkie', payload: this.walkieShowNight ? 'night' : 'day' });
  }

  public cancelWalkieTalkieShow(): boolean {
    if (!this.walkieShowActive) return false;
    this.walkieShowActive = false;
    this.radioTime = -1;
    this.walkieFlashTimer = 0;
    this.releaseTraceTouch();
    this.alphabetWall?.stopRadio();
    this.callbacks.onInteractionEvent({ type: 'walkie-talkie', payload: 'stop' });
    this.wakeActivity();
    return true;
  }

  private releaseTraceTouch(): void {
    if (this.trackingTouch !== null) {
      // Let a finger already on the glass continue to pan, never click through.
      this.trackingTouch = null;
      this.lastDrag.x = this.pointerClient.x;
      this.lastDrag.y = this.pointerClient.y;
      this.dragStart.set(this.pointerClient.x, this.pointerClient.y);
      this.isDragging = this.dragMoved = true;
    }
  }

  private advanceRadioClock(): void {
    const sample = this.callbacks.transmissionTime();
    if (sample === null || sample >= this.radioEnd) {
      this.cancelWalkieTalkieShow();
      return;
    }
    // The audio playhead advances in blocks. Interpolate on the render clock
    // and correct phase gently; re-lock after suspension or a deliberate seek.
    const predicted = this.radioTime + (this.lastRenderTime - this.radioFrameAt) / 1000;
    const drift = sample - predicted;
    this.radioTime = sample < 0 || this.radioTime < 0 || Math.abs(drift) > .075
      ? sample : Math.max(this.radioTime, predicted + THREE.MathUtils.clamp(drift * .075, -.001, .001));
    this.radioFrameAt = this.lastRenderTime;
    if (this.radioTime >= score.wallOffset + score.contacts.at(-1)! + score.lag) {
      this.releaseTraceTouch();
    }
    this.walkieFlashTimer = sample < score.cut || (!this.walkieShowNight && sample > 5.35 && sample < 7.65) ? 1 : 0;
  }

  private composeRadioShot(pos: THREE.Vector3, target: THREE.Vector3, fov: number, dt: number): number {
    const t = this.radioTime;
    const smooth = THREE.MathUtils.smoothstep;
    if (this.handoff) {
      const from = this.handoff;
      from.age += dt;
      const mix = smooth(from.age, 0, .84);
      // Re-evaluating the old mixed shot with a new home direction would
      // cause a jump if the gesture began halfway through a turn.
      const dir = target.sub(pos).normalize().lerp(from.dir, 1 - mix).normalize();
      pos.lerp(from.pos, 1 - mix);
      target.copy(dir).add(pos);
      if (mix === 1) this.handoff = null;
      return THREE.MathUtils.lerp(from.fov, fov, mix);
    }
    // Rapid stop/play must finish the outgoing turn before the new dolly.
    if (this.radioRestart && this.radioFraming + this.radioShelf + this.radioCloseup < .001) {
      this.radioRestart = false;
      this.radioArrival = Math.max(0, t);
    }
    if (this.walkieShowActive && !this.radioTakeover && t >= 0 && !this.radioRestart) {
      this.radioRelease = 0;
      const night = this.walkieShowNight;
      const local = t - score.wallOffset;
      const curve = travel;
      const shelf = night ? curve(t, 1.92, 4.22) : 0;
      const wall = night ? curve(t, score.roar - .37, score.wallOffset + 5.91) : 0;
      this.radioCloseup = this.reducedMotion ? 0 : smooth(t, this.radioArrival, 1.58) *
        (1 - (night ? shelf : travel(t, 6.75, score.dayEnd)));
      this.radioShelf = this.reducedMotion ? Number(night && t >= score.cut && local < 5.6) : shelf * (1 - wall);
      this.radioLift = this.reducedMotion ? Number(t >= 5.53) : smooth(t, 4.99, 6.83);
      this.radioFraming = this.reducedMotion ? Number(night && local >= 5.6 && local < 14.25) :
        wall * (1 - smooth(t, score.wallOffset + 14.1, score.nightEnd));
      this.radioPush = this.reducedMotion ? 0 : smooth(local, 6.2, 12.36);
      if (night && t >= 19.35 && !this.reducedMotion) {
        const toReceiver = travel(t, 19.52, answerAt + .1);
        this.radioFraming = 1 - toReceiver;
        this.radioCloseup = toReceiver * (1 - travel(t, 22.69, this.radioEnd));
      }
    } else {
      // Fade from the exact mixed pose, not from the nearest framing preset.
      const prev = this.radioRelease;
      this.radioRelease = this.reducedMotion ? 1 : Math.min(1, prev + dt / .65);
      const release = this.radioRelease === 1 ? 0 : (1 - smooth(this.radioRelease, 0, 1)) / (1 - smooth(prev, 0, 1));
      this.radioFraming *= release;
      this.radioCloseup *= release;
      this.radioShelf *= release;
    }
    const wall = this.radioFraming, radio = this.radioCloseup, shelf = this.radioShelf;
    if (wall + radio + shelf < .0001) return fov;
    const home = Math.max(0, 1 - wall - radio - shelf);
    const portrait = 1 - smooth(this.camera.aspect, .48, 1.26);
    const eye = new THREE.Vector3(-.92 - .21 * this.radioPush + .82 * portrait, 1.30 + .17 * this.radioPush,
      .96 - .29 * this.radioPush - .21 * portrait);
    // V15A: For the `回电` climax (t >= 19.52), frame a crisp 3/4 walkie silhouette (separating red side PTT & TX LED
    // from the terracotta pot behind) with a slow living 2.2cm push-in through the silent half-beat instead of a dead freeze!
    const codaPhase = this.walkieShowNight ? smooth(t, 19.52, 21.85) : 0;
    const codaCreep = this.walkieShowNight ? smooth(t, 21.65, 22.69) : 0;
    const unit = new THREE.Vector3(
      -.545 + .075 * codaPhase - .014 * codaCreep,
      .204 + .008 * codaPhase - .005 * codaCreep,
      .814 + .06 * portrait - .036 * codaPhase - .022 * codaCreep,
    );
    const unitTarget = new THREE.Vector3(-.688 - .004 * codaPhase, .13 - .002 * codaPhase, .25);
    const lift = this.radioLift;
    // Widen halfway up the shelf so the fading candle and waking slit share a frame.
    const bridge = Math.sin(Math.PI * lift);
    const shelfEye = new THREE.Vector3(1.05 - .21 * portrait - (.46 + .19 * portrait) * bridge,
      .625 + .38 * lift, .56 - .69 * lift - .15 * bridge);
    const shelfTarget = new THREE.Vector3(1.748, .565 + .375 * lift, .27 - .92 * lift);
    // The shelf and wall face almost opposite directions. Interpolating
    // normalised vectors here caused a whip at the midpoint. Turn via the window.
    let yaw = 0, pitch = 0;
    const aim = (dir: THREE.Vector3, weight: number) => {
      yaw += weight * Math.atan2(dir.x, -dir.z);
      pitch += weight * Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
    };
    aim(target.sub(pos), home);
    aim(unitTarget.sub(unit), radio);
    aim(shelfTarget.sub(shelfEye), shelf);
    aim(new THREE.Vector3(-2.42, 1.495, .54).sub(eye), wall);
    const across = 4 * shelf * wall;
    const rise = 4 * shelf * radio;
    const retreat = 4 * wall * radio;
    pos.multiplyScalar(home).addScaledVector(unit, radio).addScaledVector(shelfEye, shelf).addScaledVector(eye, wall);
    pos.z += .82 * across + .52 * rise + .52 * retreat;
    pos.y += .11 * rise;
    target.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).add(pos);
    const fit = 2 * Math.atan(.685 / ((eye.x + 2.42) * this.camera.aspect)) * 180 / Math.PI;
    return home * fov + radio * (33.5 - 1.2 * codaPhase + portrait * 8) + shelf * (31 + portrait * 14) +
      wall * Math.max(41, fit) + 10.5 * across + 8.5 * rise + 4.5 * retreat + shelf * bridge * (11 + 21 * portrait);
  }

  public triggerCatPet(): void {
    // Q2-A 3-Stage Cozy Sleepy Cat Reaction:
    // Stage 1: Soft real CC0 chirp ("mrr-ow?") + gentle sleepy stretch-arch
    // Stage 2: Cozy curl-shift deeper into caramel leather chair + soft leather creak
    // Stage 3: Contented slow-breathing exhale settling back into deep sleep
    this.catPetStage = (this.catPetStage % 3) + 1;
    this.catAnimKind = this.catPetStage as 1 | 2 | 3;
    if (this.catAnimKind === 1) {
      this.catAnimTimer = 1.65;
    } else if (this.catAnimKind === 2) {
      this.catAnimTimer = 1.35;
      this.catTargetYawOff = this.catTargetYawOff > 0.04 ? -0.15 : 0.16;
    } else {
      this.catAnimTimer = 2.8;
      this.catTargetYawOff = 0.0;
    }
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'cat-pet', payload: this.catAnimKind });
  }

  public triggerBikeSpin(): void {
    // V13 Q3-A: Crisp non-aliasing initial spin speed (~13.8 rad/s) so Tour-yellow/white RESERVE rim decals & valve clearly spin!
    this.bikeSpinVel = 13.8;
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'bike-spin' });
  }

  public triggerWallClockImpulse(): void {
    this.wallClockImpulse = 0.85;
    this.wakeActivity();
  }

  /**
   * Issue #3 Natural 3-Bounce Gravity + Restitution Physics (ZERO floor clipping!):
   * - Launches vertically from exact floor plane (y=0) with 3 diminishing parabolic arcs:
   *   h1 ≈ 0.42m -> h2 ≈ 0.19m -> h3 ≈ 0.08m, spinning strictly around `Trionda2026_Sphere` center!
   */
  public triggerBallBounce(): void {
    this.triondaVy = 2.86; // v0^2 / (2 * 9.81) ≈ 0.417 m peak!
    this.triondaBouncesLeft = 3;
    this.triondaSquash = 0.85;
    const rx = (Math.random() - 0.5) * 0.8 + 0.35;
    const rz = (Math.random() - 0.5) * 0.8 - 0.72;
    this.triondaSpinAxis.set(rx, 0.22, rz).normalize();
    this.triondaSpinVel = 8.4;
    this.wakeActivity();
    this.callbacks.onInteractionEvent({ type: 'ball-bounce', payload: 0.90 });
  }

  public triggerWindChimeGust(strength = 0.55): void {
    const k = Math.max(0.25, Math.min(1.4, strength));
    this.chimeOuterVelZ += (0.55 + Math.random() * 0.35) * k;
    this.chimeOuterVelX += (Math.random() - 0.5) * 0.42 * k;
    this.chimeInnerVelZ -= (0.95 + Math.random() * 0.45) * k;
    this.chimeInnerVelX += (Math.random() - 0.5) * 0.65 * k;
    this.wakeActivity();
  }

  public triggerWindChimeBrush(): void {
    this.triggerWindChimeGust(1.15);
    this.callbacks.onInteractionEvent({ type: 'chime-brush' });
  }

  public triggerAlphabetSpell(word?: string): void {
    this.alphabetWall?.triggerSpell(word, true);
    this.wakeActivity();
  }

  // ==================== INPUT, FREE PANORAMIC ORBIT, ZOOM & RAYCASTING ====================

  private wakeActivity(): void {
    this.lastActivityTime = performance.now();
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('contextmenu', this.onContextMenu);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('scroll', this.refreshCanvasRect, { passive: true });
    el.addEventListener('webglcontextlost', this.onContextLost);
    el.addEventListener('webglcontextrestored', this.onContextRestored);
    document.addEventListener('visibilitychange', this.resetFrameClock);
  }

  private refreshCanvasRect = (): void => {
    this.canvasRect = this.renderer.domElement.getBoundingClientRect();
  };

  private applyPixelRatio(nextDpr: number): void {
    const clamped = Math.min(this.maxDpr, Math.max(1.0, nextDpr));
    if (Math.abs(clamped - this.currentDpr) < 0.01) return;
    this.currentDpr = clamped;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(clamped);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.refreshCanvasRect();
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.deckFrameReady = false;
    this.callbacks.onContextLost?.();
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.resetFrameClock();
    this.callbacks.onContextRestored?.();
    if (!this.disposed && !this.reading && this.loopStarted) {
      cancelAnimationFrame(this.rafId);
      this.rafId = requestAnimationFrame(this.animate);
    }
  };

  private resetFrameClock = (): void => {
    // A hidden tab can miss minutes of animation. Don't jump the platter on return.
    this.lastFrameMs = performance.now();
    this.deckFrameReady = false;
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private takeOverRadio(): void {
    if (this.walkieShowActive && !this.radioTakeover) {
      // The close-up is higher than the orbit's range. Keep its viewing
      // direction and move back to a reachable pose, not the old desk heading.
      const direction = this.camera.getWorldDirection(new THREE.Vector3());
      const base = CAMERA_PRESETS.overview.target.clone().sub(CAMERA_PRESETS.overview.pos).normalize();
      if (!this.reducedMotion) {
        this.handoff = { pos: this.camera.position.clone(), dir: direction, fov: this.camera.fov, age: 0 };
      }
      this.radioFraming = this.radioCloseup = this.radioShelf = 0;
      this.setOverviewLook(Math.atan2(-direction.x, -direction.z) - Math.atan2(-base.x, -base.z),
        Math.asin(direction.y) - Math.asin(base.y), this.zoomFactor);
      this.cancelWalkieTalkieShow();
    }
    this.radioTakeover = true;
  }

  private onWheel = (e: WheelEvent): void => {
    if (!this.entryComplete || this.monitorDomLocked) return;
    this.takeOverRadio();
    e.preventDefault();
    const preset = CAMERA_PRESETS[this.station];
    if(window.demo.paperWheel?.(e))return;
    const delta = THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.00085;
    this.targetZoomFactor = THREE.MathUtils.clamp(
      this.targetZoomFactor + delta,
      preset.minZoom,
      preset.maxZoom,
    );
    this.wakeActivity();
  };

  private updatePointer(e: PointerEvent): void {
    let rect = this.canvasRect;
    if (!rect || rect.width === 0 || rect.height === 0) {
      rect = this.renderer.domElement.getBoundingClientRect();
      this.canvasRect = rect;
    }
    this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerClient.x = e.clientX;
    this.pointerClient.y = e.clientY;
  }

  private dragStart = new THREE.Vector2();

  private onPointerMove = (e: PointerEvent): void => {
    if (!e.isPrimary) return;
    this.updatePointer(e);
    this.wakeActivity();
    if (this.trackingTouch === e.pointerId) return;

    if (this.isPanning || this.isDragging) {
      // Count accumulated displacement, including slow high-frequency drags.
      if (Math.abs(e.clientX - this.dragStart.x) + Math.abs(e.clientY - this.dragStart.y) > 3) {
        this.dragMoved = true;
        this.takeOverRadio();
        this.renderer.domElement.style.cursor = 'grabbing';
      }
    }

    if (this.isPanning && this.station === 'overview') {
      const dx = e.clientX - this.lastDrag.x;
      const dy = e.clientY - this.lastDrag.y;
      this.lastDrag.x = e.clientX;
      this.lastDrag.y = e.clientY;
      this.targetPanOffset.x = THREE.MathUtils.clamp(this.targetPanOffset.x - dx * 0.0010, -0.45, 0.45);
      this.targetPanOffset.y = THREE.MathUtils.clamp(this.targetPanOffset.y + dy * 0.0009, -0.20, 0.24);
      return;
    }

    if (this.isDragging && !this.monitorDomLocked) {
      const dx = e.clientX - this.lastDrag.x;
      const dy = e.clientY - this.lastDrag.y;
      this.lastDrag.x = e.clientX;
      this.lastDrag.y = e.clientY;
      const vw = Math.max(640, this.container.clientWidth || window.innerWidth);
      const vh = Math.max(480, this.container.clientHeight || window.innerHeight);
      if (this.station === 'bib') return;
      const yawLimit = this.station === 'runners' ? .68 : this.station === 'window' ? .42 : .30;
      const minYaw = this.station === 'overview' ? -1.34 : -yawLimit;
      const maxYaw = this.station === 'overview' ? 1.42 : yawLimit;
      const maxPitch = this.station === 'overview' ? 0.32 : 0.22;
      const yawScale = this.station === 'overview' ? 1.85 / vw : 1.25 / vw;
      const pitchScale = this.station === 'overview' ? 0.82 / vh : 0.78 / vh;
      this.targetOrbitYaw = THREE.MathUtils.clamp(this.targetOrbitYaw + dx * yawScale, minYaw, maxYaw);
      this.targetOrbitPitch = THREE.MathUtils.clamp(this.targetOrbitPitch + dy * pitchScale, -maxPitch, maxPitch);
      return;
    }

    this.hoverDirty = true;
  };

  private trackingTouch: number | null = null;

  private releaseCapture(): void {
    if (this.activePointerId === null) return;
    try {
      if (this.renderer.domElement.hasPointerCapture?.(this.activePointerId)) {
        this.renderer.domElement.releasePointerCapture(this.activePointerId);
      }
    } catch {
      // ignore synthetic events
    }
    this.activePointerId = null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.entryComplete || !e.isPrimary) return;
    this.updatePointer(e);
    // During the chase a moving finger belongs to the wall, not the orbit.
    if (e.pointerType === 'touch' && this.walkieShowActive && this.radioFraming > .98 &&
        this.radioTime < score.wallOffset + score.contacts.at(-1)! &&
        !this.reducedMotion) {
      this.trackingTouch = e.pointerId;
      return;
    }
    this.dragStart.set(e.clientX, e.clientY);
    if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
      this.isPanning = true;
      this.dragMoved = false;
      this.lastDrag.x = e.clientX;
      this.lastDrag.y = e.clientY;
      this.activePointerId = e.pointerId;
      try { this.renderer.domElement.setPointerCapture?.(e.pointerId); } catch {}
      this.wakeActivity();
      return;
    }
    if (e.button !== 0) return;
    this.isDragging = true;
    this.dragMoved = false;
    this.lastDrag.x = e.clientX;
    this.lastDrag.y = e.clientY;
    this.activePointerId = e.pointerId;
    try { this.renderer.domElement.setPointerCapture?.(e.pointerId); } catch {}
    this.wakeActivity();
  };

  private onPointerCancel = (e: PointerEvent): void => {
    if (!e.isPrimary) return;
    this.trackingTouch = null;
    this.isDragging = this.isPanning = false;
    this.releaseCapture();
    this.hoverDirty = true;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!e.isPrimary) return;
    if (this.trackingTouch === e.pointerId) {
      this.trackingTouch = null;
      return;
    }
    if (this.isPanning) {
      this.isPanning = false;
      this.releaseCapture();
      this.hoverDirty = true;
      return;
    }
    if (!this.isDragging) return;
    this.isDragging = false;
    this.releaseCapture();
    this.hoverDirty = true;
    if (this.dragMoved || !this.entryComplete || e.target !== this.renderer.domElement) return;
    if (performance.now() - this.enteredAt < 280) return;

    if (this.glassesOn && this.glassesFrameMeshes.length > 0) {
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      if (this.raycaster.intersectObjects(this.glassesFrameMeshes, true).length > 0) {
        this.toggleGlasses();
        return;
      }
    }

    const res = this.raycastInteractive();
    if (res) {
      if (this.walkieShowActive && res.handle.kind !== 'walkie') {
        this.takeOverRadio();
        if (res.handle.kind === 'alphabet-wall') return;
      }
      // V13 Q1-A Polite Focus Click-Outside Guard (Felix Rule!):
      // When zoomed into an intimate reading/artwork closeup, clicking outside onto background desk props
      // smoothly returns to overview instead of firing jarring click-throughs — while still allowing
      // interaction with the active prop itself OR smooth lateral switching along the gallery wall!
      const isFocusedRead =
        this.station === 'cipher' || this.station === 'bench' || this.station === 'folio' ||
        this.station === 'journal' || this.station === 'host' ||
        this.station === 'sticky' ||
        ARTWORK_INSPECT_STATIONS.has(this.station);
      if (isFocusedRead) {
        const k = res.handle.kind;
        const allowInFocus =
          (this.station==='cipher' && k==='alphabet-wall') || (this.station==='bench' && k==='water') || (this.station === 'folio' && k === 'folio') ||
          (this.station === 'journal' && k === 'journal') ||
          ((this.station === 'runners' || this.station === 'bib') && (k === 'shoe' || k === 'bib')) ||
          (this.station === 'host' && (k === 'host' || k === 'host-part')) ||
          (this.station === 'sticky' && k === 'sticky') ||
          (this.station === 'tomorrow-box' && k === 'tomorrow-box') ||
          (this.station === 'poster-gta6' && k === 'poster-gta6') ||
          (this.station === 'poster-reverie' && k === 'poster-reverie') ||
          (LEFT_GALLERY_TOUR.includes(this.station) && (k.startsWith('artwork-left:') || k === 'pin-note')) ||
          (TROPHY_SHELF_TOUR.includes(this.station) && (k.startsWith('trophy-shelf:') || k === 'bike-wheel')) ||
          (RIGHT_GALLERY_TOUR.includes(this.station) && k === 'artwork-right');
        if (!allowInFocus) {
          this.returnToOverview(false);
          return;
        }
      }
      res.handle.onClick(res.hit);
    } else if (this.station !== 'overview') {
      // Polite spatial return: go back to pre-focus panoramic angle, NOT jarring center reset!
      this.returnToOverview(false);
    }
  };

  private onResize = (): void => {
    this.deckFrameReady = false;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.fov = this.computeAdaptiveFov(CAMERA_PRESETS[this.station].fov);
    if (this.camFlightT < 1 && this.station !== 'overview') this.camGoalFov = this.camera.fov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.livingWindow?.resize(w, h);
    this.refreshCanvasRect();

    const drawBuf = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(drawBuf);
    this.glassesCopyTex?.dispose();
    this.glassesCopyTex = new THREE.FramebufferTexture(
      Math.max(1, Math.round(drawBuf.x)),
      Math.max(1, Math.round(drawBuf.y)),
    );
    this.glassesCopyTex.minFilter = THREE.LinearFilter;
    this.glassesCopyTex.magFilter = THREE.LinearFilter;
    if (this.glassesLensMat) {
      this.glassesLensMat.uniforms.uScreenCopy.value = this.glassesCopyTex;
    }

    if (this.monitorDomLocked) {
      this.callbacks.onMonitorRect(this.computeMonitorScreenRect(true));
    }
    this.wakeActivity();
  };

  private raycastInteractive(): { handle: InteractiveHandle; hit: THREE.Intersection } | null {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const activeHandles = this.interactives.filter(
      (i) => !((this.glassesOn || this.station === 'folio') && i.kind === 'glasses'),
    );
    const hits = this.raycaster.intersectObjects(
      activeHandles.map((i) => i.object),
      true,
    );
    if (!hits.length) return null;

    // Walk up from exact hit sub-mesh to find the MOST SPECIFIC registered interactive handle first!
    // (e.g. Host_TogPivot_0 or Host_KnobPivot matches BEFORE outer Hero_MiniHost_Root!)
    for (const h of hits) {
      let obj: THREE.Object3D | null = h.object;
      while (obj) {
        const found = activeHandles.find((item) => item.object === obj);
        if (found?.kind === 'host' && this.station === 'host') {
          // Include the LED, legend and plate around each tiny brass bat.
          const local = found.object.worldToLocal(h.point.clone());
          const idx = HOST_SWITCH_X.findIndex(x => Math.abs(local.x - x) <= .0065);
          if (idx >= 0 && local.y > .026 && local.y < .071 && local.z > .084) {
            const toggle = activeHandles.find(item => item.id === `host-toggle-${idx}`);
            if (toggle) return { handle: toggle, hit: h };
          }
        }
        if (found) return { handle: found, hit: h };
        obj = obj.parent;
      }
    }
    return null;
  }

  private performHoverRaycast(): void {
    if (!this.entryComplete || (this.walkieShowActive && !this.radioTakeover)) {
      if (this.hoveredId !== null) {
        this.hoveredId = null;
        this.callbacks.onHover(null);
      }
      return;
    }

    if (this.glassesOn && this.glassesFrameMeshes.length > 0) {
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      if (this.raycaster.intersectObjects(this.glassesFrameMeshes, true).length > 0) {
        this.hoveredId = 'worn-glasses-frame';
        this.renderer.domElement.style.cursor = 'pointer';
        return;
      }
    }

    const res = this.raycastInteractive();
    const hitHandle = res?.handle ?? null;

    this.bookNodes.forEach((b, idx) => {
      b.hover = hitHandle?.kind === 'book' && hitHandle.bookIndex === idx;
    });
    this.shoeNodes.forEach((s, idx) => {
      s.hover = this.station === 'overview' && hitHandle?.kind === 'shoe' && hitHandle.shoeIndex === idx;
    });
    this.vinylLpHover = hitHandle?.kind === 'vinyl-console';

    // Live 3D UV hover highlight directly on Lamp Sticky Note when focused!
    if (this.station === 'sticky') {
      const nextRow = hitHandle?.kind === 'sticky' ? this.resolveStickyRowFromUV(res?.hit.uv) : -1;
      if (nextRow !== this.stickyHoveredRow) {
        this.stickyHoveredRow = nextRow;
        this.redrawStickyNote();
      }
    }

    // Live 3D UV hover highlight directly on Cotton Correspondence Reply Card when focused!
    if (this.station === 'folio') {
      const nextZone = hitHandle?.kind === 'folio' ? this.resolveFolioZoneFromUV(res?.hit.uv) : null;
      if (nextZone !== this.folioHoveredZone) {
        this.folioHoveredZone = nextZone;
        this.redrawFolioSheet();
      }
    }

    if (hitHandle) {
      this.hoveredId = hitHandle.id;
      this.renderer.domElement.style.cursor = 'pointer';
      this.callbacks.onHover({
        id: hitHandle.id,
        label: hitHandle.label,
        x: this.pointerClient.x,
        y: this.pointerClient.y,
      });
    } else {
      if (this.hoveredId !== null) {
        this.hoveredId = null;
        this.callbacks.onHover(null);
      }
      this.renderer.domElement.style.cursor = this.station === 'overview' ? 'grab' : 'default';
    }
  }

  private computeMonitorScreenRect(locked: boolean): MonitorRect {
    if (!this.monitorScreenMesh) {
      return { left: 0, top: 0, width: 0, height: 0, locked: false };
    }
    this.monitorScreenMesh.updateWorldMatrix(true, false);
    const geom = this.monitorScreenMesh.geometry as THREE.PlaneGeometry;
    const halfW = (geom.parameters.width || 0.516) / 2;
    const halfH = (geom.parameters.height || 0.308) / 2;
    const corners = [
      new THREE.Vector3(-halfW, halfH, 0),
      new THREE.Vector3(halfW, halfH, 0),
      new THREE.Vector3(halfW, -halfH, 0),
      new THREE.Vector3(-halfW, -halfH, 0),
    ];
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const c of corners) {
      c.applyMatrix4(this.monitorScreenMesh.matrixWorld).project(this.camera);
      const sx = (c.x * 0.5 + 0.5) * w;
      const sy = (-c.y * 0.5 + 0.5) * h;
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    }
    return {
      left: Math.round(minX),
      top: Math.round(minY),
      width: Math.round(maxX - minX),
      height: Math.round(maxY - minY),
      locked,
    };
  }

  // ==================== LIGHTING, 6-POINT MICRO-GLOWS & RENDER LOOP ====================

  private updateClockVisuals(force = false): void {
    const now = beijingDate();
    const second = Math.floor(now.getTime() / 1000);
    const secChanged = second !== this.lastClockSecond;
    if (!force && !secChanged && this.monitorPower !== 'booting' && this.monitorPower !== 'shutting-down') return;
    this.lastClockSecond = second;
    const day = now.toISOString().slice(0, 10);
    if (this.clockDay && day !== this.clockDay) {
      this.setTomorrowSigned(isTomorrowSignedToday(day));
      if (this.tomorrowOpen) this.triggerTomorrowBox();
      force = true;
    }
    this.clockDay = day;
    const sec = now.getUTCSeconds();

    const hh = String(now.getUTCHours()).padStart(2, '0');
    const mm = String(now.getUTCMinutes()).padStart(2, '0');
    const ss = String(sec).padStart(2, '0');

    const digits = `${hh}${mm}`;
    window.demo.updateReceipt?.(`${hh}:${mm}`);
    for (let i = 0; i < 4; i++) {
      this.nixieCanvases[i]?.setDigit(digits[i]);
    }
    const colonOn = sec % 2 === 0;
    for (const cm of this.nixieColonMeshes) {
      cm.visible = colonOn;
    }
    this.antiqueClockCanvas.render(now);
    this.kbOledCanvas.render(this.kbTapCount, `${hh}:${mm}`, this.turntablePlaying);

    if (this.monitorPower === 'off') {
      this.monitorCanvas.renderOff();
    } else if (this.monitorPower === 'on') {
      this.monitorCanvas.render(`${hh}:${mm}:${ss}`, this.getMonitorBrightness(), this.desktopSnapshot);
    }
  }

  private updateLightingRig(dt: number): void {
    if (this.walkieShowActive) this.advanceRadioClock();
    const lampRate = this.lampTarget > this.lampMix ? 4.4 : 4.0;
    this.lampMix = THREE.MathUtils.damp(this.lampMix, this.lampTarget, lampRate, dt);
    this.sharedUniforms.uLampMix.value = this.lampMix;

    // Human Eye Pupil Dark Adaptation (~2.3s gentle lift in deep midnight cold rain!)
    const eyeTarget = 1.0 - this.lampTarget;
    const eyeRate = eyeTarget > this.eyeAdaptation ? 0.65 : 2.8;
    this.eyeAdaptation = THREE.MathUtils.damp(this.eyeAdaptation, eyeTarget, eyeRate, dt);

    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.50 + 0.18 * this.eyeAdaptation, 0.78, this.lampMix);

    // V10 Cycles-Matched Chiaroscuro Calibration:
    // Warm ON = 0.90 (lush golden contrast); Cold OFF = 0.42 -> 0.56 (deep Prussian midnight matching Cycles 06_lamps_off_rain.png!)
    const warmGain = 0.90;
    const coldGain = 0.42 * (1.0 + 0.33 * this.eyeAdaptation);
    const smooth = THREE.MathUtils.smoothstep;
    const restore = smooth(this.radioTime, 19.91, 23.17);
    const blackout = this.walkieShowNight ? smooth(this.radioTime, score.cut, score.cut + .43) * (1 - restore) : 0;
    // Daytime walkie-talkie: subtle analog desk-lamp voltage dip when Upside-Down frequency leaks through narrowband speaker (~5.45s..6.15s)!
    const dtDay = this.walkieShowActive && !this.walkieShowNight && !this.reducedMotion ? this.radioTime : -1;
    const dayEnv = smooth(dtDay, 5.38, 5.56) * (1 - smooth(dtDay, 5.98, 6.24));
    const dayFlicker = 1.0 - dayEnv * (0.20 + 0.10 * Math.sin((dtDay - 5.38) * 34.0));
    const bakeGain = THREE.MathUtils.lerp(coldGain, warmGain, this.lampMix) * (1 - .62 * blackout) * dayFlicker;
    if (this.roomCyclesUniforms) this.roomCyclesUniforms.uBakeGain.value = bakeGain;
    if (this.heroCyclesUniforms) this.heroCyclesUniforms.uBakeGain.value = bakeGain;

    this.lampKeyLight.intensity = 2.2 * this.lampMix * dayFlicker;
    this.lampOuterRimLight.intensity = 1.42 * this.lampMix * dayFlicker;
    const readingCabinet = this.station === 'bib' || this.station === 'runners';
    const taskLight = readingCabinet ? .82 * (1 - this.lampMix) : 0;
    const fill = this.cabinetFill.value = THREE.MathUtils.damp(this.cabinetFill.value, this.hostToggleState[1] ? 1 : taskLight, 12, dt);
    this.cabinet?.light(this.lampMix * dayFlicker * (1 - .62 * blackout), fill);
    this.leftGalleryLight.intensity = (1.9 + 1.3 * fill) * this.lampMix + .45 * fill;
    this.windowCoolLight.intensity = 0.28 + 0.44 * this.eyeAdaptation;
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.11 * (1.0 + 0.30 * this.eyeAdaptation), 0.28, this.lampMix);

    this.foilMoonSpot.intensity = (1.0 - this.lampMix) * 5.2;

    const nightWeight = 1.0 - this.lampMix;

    this.skySwellTimer = Math.max(0, this.skySwellTimer - dt);
    const skyFlicker = 0.90 + 0.10 * Math.sin(this.elapsed * 7.3) + 0.06 * Math.cos(this.elapsed * 13.1);
    const skyBoost = 1.0 + Math.min(1.35, this.skySwellTimer * 0.85) * 0.95;
    const t = this.walkieShowNight ? this.radioTime : -1;
    const gust = smooth(t, 4.32, 4.76) * (1 - smooth(t, 4.76, score.candleOut));
    const rekindle = answerAt + score.lag;
    const extinguished = smooth(t, 4.76, score.candleOut) * (1 - smooth(t, rekindle, rekindle + .60));
    const skyFinal = Math.max(.08, skyFlicker * skyBoost) * (1 + .58 * gust) * (1 - extinguished);
    this.skyCandleLight.intensity = 0.48 * skyFinal;
    if (this.skyFlameMat) {
      this.skyFlameMat.emissiveIntensity = 4.4 * skyFinal;
    }
    for (const f of this.skyFlameMeshes) {
      const s = (.45 + .55 * skyFinal) * (1 - extinguished);
      f.mesh.visible = s > .003;
      f.mesh.scale.copy(f.baseScale).multiplyScalar(s);
      if (!this.reducedMotion) f.mesh.scale.y *= 1 + .57 * gust;
    }

    // Independent silent glow.
    this.demoPulseTimer = Math.max(0, this.demoPulseTimer - dt);
    const demoSynthWave = this.hawkinsPlaying ? (this.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(this.elapsed * 8.8)) : 0.0;
    const demoPulse = Math.min(1, this.demoPulseTimer) * (0.6 + 0.4 * Math.sin(this.elapsed * 9.5));
    const awaken = smooth(t, 5.52, 6.6) * (1 - smooth(t, 8.06, 8.65));
    const hold = smooth(t, score.cut, 4.19) * (1 - smooth(t, 9.86, 10.62));
    const roar = smooth(t, 7.78, 8.07) * (1 - smooth(t, 8.07, 8.56));
    // In a quiet room the red slit is a hint, not a second reading lamp.
    const idleDim = .68 * nightWeight * (1 - hold) * (1 - Math.min(1, this.demoPulseTimer));
    const demoIntensity = nightWeight * (1 - .96 * hold - idleDim + demoPulse * .9 + demoSynthWave * .45 * (1 - hold))
      + demoPulse * .25 + awaken * (1.18 + .32 * smooth(t, 6.89, 7.48)) + roar * 1.23;
    if (this.demoHead && !this.reducedMotion) {
      this.demoHead.rotation.x = this.demoRestPitch + .14 * hold - .42 * awaken - .13 * roar;
    }
    this.shelfLight.set(extinguished, Math.max(idleDim, hold * (1 - awaken)));
    if (this.demoRiftMat) {
      this.demoRiftMat.emissiveIntensity = demoIntensity * 8.4;
    }
    this.demoRiftLight.intensity = demoIntensity * 0.72;

    // Tomorrow Express box slit starlight glow (softened ceiling spill + legible waybill when inspecting!)
    this.tomorrowOpenMix = THREE.MathUtils.damp(this.tomorrowOpenMix, this.tomorrowOpen ? 1.0 : 0.0, 6.8, dt);
    const tmwInspectBoost = this.station === 'tomorrow-box' ? 0.35 : 0.0;
    const tmwGlow = Math.max(nightWeight * 0.72, this.tomorrowOpenMix * 1.05, tmwInspectBoost);
    if (this.tomorrowGlowMat) {
      this.tomorrowGlowMat.emissiveIntensity = tmwGlow * 4.4;
    }
    this.tomorrowSlitLight.intensity = tmwGlow * 0.36;

    // Walkie-Talkie TX LED flash + physical crimson spill onto desk wood, grille & pencil cup during `回电` climax!
    this.walkieFlashTimer = Math.max(0, this.walkieFlashTimer - dt);
    if (this.walkieLedMat) {
      const flash =
        this.walkieFlashTimer > 0
          ? this.reducedMotion || this.radioTime < 0 ? 3 : 3.8 + 1.6 * Math.sin(this.radioTime * 13)
          : this.walkieShowActive ? 0 : this.hawkinsPlaying && nightWeight > 0.5
            ? 1.4 + 2.8 * demoSynthWave
            : 1.1;
      const response = !this.reducedMotion
        ? smooth(t, answerAt + score.lag, answerAt + .58) * (1 - smooth(t, answerAt + .65, answerAt + 1.23)) : 0;
      const standby = smooth(t, this.radioEnd - .78, this.radioEnd);
      this.walkieLedMat.emissiveIntensity = flash + response * 13 + standby * 1.1;
      if (this.walkieLedLight) {
        this.walkieLedLight.intensity = response * 0.16 + (flash > 1.5 ? 0.025 : 0.0);
      }
    }

    // V15A: Quietly blend left-wall charcoal letters into warm French plaster when lamp ON, crisp when dark/invading!
    if (this.alphaLettersMat) {
      const invading = this.alphabetWall?.isInvading ? 1.0 : 0.0;
      const targetOpacity = THREE.MathUtils.lerp(0.88, 0.38, this.lampMix * (1.0 - invading));
      this.alphaLettersMat.opacity = targetOpacity;
    }
    if (this.alphaWireMat) {
      this.alphaWireMat.color.setHex(this.lampMix > 0.5 ? 0x564638 : 0x261d17);
    }

    // V15A: Precision obsidian glass reflection when monitor OFF -> glare-free crystal clarity when ON!
    if (this.monitorGlassMat) {
      const isOff = this.monitorPower === 'off';
      this.monitorGlassMat.opacity = THREE.MathUtils.damp(this.monitorGlassMat.opacity, isOff ? 0.088 : 0.020, 6.0, dt);
      this.monitorGlassMat.clearcoat = THREE.MathUtils.damp(this.monitorGlassMat.clearcoat, isOff ? 0.84 : 0.28, 6.0, dt);
      this.monitorGlassMat.envMapIntensity = THREE.MathUtils.damp(this.monitorGlassMat.envMapIntensity, isOff ? 0.72 : 0.24, 6.0, dt);
    }

    if (this.dustMat) this.dustMat.uniforms.uLampMix.value = this.lampMix;
    if (this.steamMat) this.steamMat.uniforms.uLampMix.value = this.lampMix;

    // V13 Q6-3: Modulate unbaked emissives (`PicLight_Diffuser`, `PBPicLight_Diffuser`, `Lamp_ShadeInner`, `CabinetLed3400K`) cleanly to 0 in Lamps-OFF!
    for (const entry of this.lampModulatedEmissives) {
      const boost = entry.mat.name.includes('CabinetLed3400K') ? .65 * fill : 0;
      entry.mat.emissiveIntensity = entry.baseIntensity * (this.lampMix + boost) * dayFlicker;
    }

    // Soft local museum inspection fill when inspecting Pinboard or Starry Night (strictly 0 in overview!)
    const inspectPin = this.station === 'pinboard';
    const inspectStarry = this.station === 'starry-night';
          const poster = this.station === 'poster-reverie';
          if(poster){
            this.inspectFillLight.position.set(1.35,.49,-.27);
            this.inspectLightVec.set(1.35,.49,-.27,this.inspectLightVec.w);
          }
    if (inspectPin) {
      this.inspectFillLight.position.set(-1.72, 0.80, -0.52);
      this.inspectLightVec.set(-1.72, 0.80, -0.52, this.inspectLightVec.w);
    } else if (inspectStarry) {
      this.inspectFillLight.position.set(1.62, 1.24, 1.09);
      this.inspectLightVec.set(1.62, 1.24, 1.09, this.inspectLightVec.w);
    }
    // Pinboard sits in the dimmer front corner beside FloorLamp_L, so give gentle diffuse lift in BOTH warm (0.58) & dark (0.76) closeups!
    const targetInspectShader = poster ? THREE.MathUtils.lerp(.96,.57,this.lampMix) : inspectPin
      ? THREE.MathUtils.lerp(1.02, .81, this.lampMix)
      : inspectStarry
        ? (1.0 - this.lampMix) * 0.62
        : 0.0;
    this.inspectLightVec.w = THREE.MathUtils.damp(this.inspectLightVec.w, targetInspectShader, 5.5, dt);
    this.inspectFillLight.intensity = this.inspectLightVec.w * 0.65;
    for (const vMat of this.voileSheerMats) {
      vMat.color.lerpColors(this.voileColdColor, this.voileWarmColor, this.lampMix);
      vMat.opacity = THREE.MathUtils.lerp(0.14, 0.17, this.lampMix);
    }

    // Real-time monitor screen glow softly illuminating mechanical keyboard, felt mat & Nixie clock!
    if (this.monitorGlowLight) {
      const boot = this.monitorBootSec / this.bootDuration;
      const targetGlow =
        this.monitorPower === 'on'
          ? 1.0
          : this.monitorPower === 'booting'
            ? this.monitorIsWarmWake || this.reducedMotion ? boot : THREE.MathUtils.clamp((boot - .48) / .42, .08, 1)
            : this.monitorPower === 'shutting-down'
              ? Math.max(0, 1 - this.monitorShutSec / this.shutdownDuration)
              : 0.0;
      this.monitorGlowMix = THREE.MathUtils.damp(this.monitorGlowMix, targetGlow, 7.5, dt);
      const baseSpill = THREE.MathUtils.lerp(0.68, 0.34, this.lampMix);
      this.monitorGlowLight.intensity = baseSpill * this.monitorGlowMix * this.getMonitorBrightness();
      this.monitorGlowLight.color.setHex(this.lampMix > 0.5 ? 0xebd7b2 : 0xcad9ef);
    }

    // V13 Q2-A: Monitor physical amber power ring LED breathes softly in standby, glows bright steady gold when active!
    if (this.monPowerRingMat) {
      if (this.monitorPower === 'on') {
        this.monPowerRingMat.color.set('#ffe2a0');
        this.monPowerRingMat.emissiveIntensity = 3.2;
      } else if (this.monitorPower === 'booting') {
        this.monPowerRingMat.color.set('#ffd280');
        this.monPowerRingMat.emissiveIntensity = 1.6 + 2.2 * Math.abs(Math.sin(this.elapsed * 9.0));
      } else if (this.monitorPower === 'shutting-down') {
        const fade = Math.max(0.18, 1.0 - this.monitorShutSec / this.shutdownDuration);
        this.monPowerRingMat.color.set('#ffb858');
        this.monPowerRingMat.emissiveIntensity = 2.8 * fade;
      } else {
        // Gentle slow standby breathing warm amber
        const breathe = 0.38 + 0.34 * (0.5 + 0.5 * Math.sin(this.elapsed * 1.65));
        this.monPowerRingMat.color.set('#a87236');
        this.monPowerRingMat.emissiveIntensity = breathe;
      }
    }

    this.windowZoomMix = THREE.MathUtils.damp(
      this.windowZoomMix,
      this.station === 'window' ? 1.0 : 0.0,
      4.0,
      dt,
    );
  }

  private emitTelemetryNow(): void {
    const screenMode =
      this.monitorPower === 'off'
        ? 'Off'
        : this.monitorPower === 'booting'
          ? 'Booting'
          : this.monitorPower === 'shutting-down'
            ? 'Shutting Down'
            : this.monitorDomLocked
              ? 'Pixel-Locked React DOM'
              : 'CanvasTexture 3D';

    this.callbacks.onTelemetry({
      fps: Math.round(this.measuredFps),
      paceMode: this.idlePacing ? '30fps-idle' : '60fps',
      drawCalls: this.lastSceneCalls,
      triangles: this.lastSceneTris,
      exposure: +(this.heroCyclesUniforms?.uBakeGain.value ?? 0.90).toFixed(2),
      lampMix: +this.lampMix.toFixed(2),
      eyeAdaptation: +this.eyeAdaptation.toFixed(2),
      zoomDist: +this.zoomFactor.toFixed(2),
      preGateBytes: this.texLoader.metrics.totalTransferBytes - this.postGateBytes + this.preGateGlbBytes,
      postGateBytes: this.postGateBytes,
      freedBitmapMB: +(this.texLoader.metrics.freedCpuBytes / (1024 * 1024)).toFixed(1),
      texturesLoaded: this.texLoader.metrics.loadedCount,
      screenMode,
      station: this.station,
      glassesOn: this.glassesOn,
      turntablePlaying: this.turntablePlaying,
      monitorPower: this.monitorPower,
      displayMode: this.monitorDisplayMode,
      monitorBrightness: this.getMonitorBrightness(),
    });
  }

  public setReading(active: boolean) {
    if (this.reading === active || this.disposed) return;
    this.reading = active;
    this.deckFrameReady = false;
    if (active) cancelAnimationFrame(this.rafId);
    else if (this.loopStarted) {
      this.lastFrameMs = performance.now();
      this.wakeActivity();
      this.rafId = requestAnimationFrame(this.animate);
    }
  }

  private get bootDuration() {
    return this.reducedMotion ? .12 : this.monitorIsWarmWake ? .34 : 1.48;
  }

  private get shutdownDuration() {
    return this.reducedMotion ? .12 : .58;
  }

  private animate = (now = performance.now()): void => {
    if (this.disposed || this.reading || this.contextLost) return;
    this.rafId = requestAnimationFrame(this.animate);

    const idleSec = (now - this.lastActivityTime) / 1000;
    const glassesTarget = this.glassesOn ? 1.0 : 0.0;
    this.idlePacing =
      idleSec > 2.5 &&
      this.camFlightT >= 1.0 &&
      this.tomorrowPhase !== 'flying' &&
      this.tomorrowPhase !== 'opening' &&
      Math.abs(this.tomorrowOpenMix - (this.tomorrowOpen ? 1.0 : 0.0)) < 0.01 &&
      Math.abs(this.lampMix - this.lampTarget) < 0.01 &&
      Math.abs(this.orbitYaw - this.targetOrbitYaw) + Math.abs(this.orbitPitch - this.targetOrbitPitch) < 0.001 &&
      Math.abs(this.zoomFactor - this.targetZoomFactor) < 0.004 &&
      Math.abs(this.glassesAnimT - glassesTarget) < 0.001 &&
      this.monitorPower !== 'booting' &&
      this.monitorPower !== 'shutting-down' &&
      this.monPowerBtnDip < 0.01 &&
      Math.abs(this.monRotaryCurZ - this.monRotaryTargetZ) < 0.01 &&
      // A background record shouldn't pin the entire room at full frame rate.
      // The platter uses elapsed time, so its RPM survives the idle cadence.
      !(this.turntablePlaying && this.station === 'turntable' && !this.reducedMotion) &&
      this.bikeSpinVel < 0.05 &&
      this.ballonSpinVel < 0.05 &&
      this.alHilmSpinVel < 0.05 &&
      this.mateWiggleEnergy < 0.02 &&
      this.catAnimTimer <= 0 &&
      this.vinylLpPullTimer <= 0 &&
      this.triondaBouncesLeft === 0 &&
      this.triondaY <= 0.0005 &&
      this.triondaSquash < 0.01 &&
      this.wallClockImpulse < 0.01 &&
      !this.walkieShowActive &&
      this.radioFraming < .001 &&
      this.radioShelf < .001 &&
      this.radioCloseup < .001 &&
      !this.alphabetWall?.isSpelling &&
      Math.abs(this.chimeOuterVelZ) + Math.abs(this.chimeInnerVelZ) < 0.04;

    if (this.idlePacing && now - this.lastRenderTime < 32.0) return;
    this.lastRenderTime = now;

    const frameSeconds = Math.max(0, (now - this.lastFrameMs) / 1000);
    const dt = Math.min(0.05, frameSeconds);
    this.lastFrameMs = now;
    this.elapsed += dt;

    // Monitor OSD & Folio copied stamp
    if (this.folioCopiedTimer > 0) {
      this.folioCopiedTimer = Math.max(0, this.folioCopiedTimer - dt);
      if (this.folioCopiedTimer === 0) this.redrawFolioSheet();
    }
    if (this.monitorOsdTimer > 0) {
      this.monitorOsdTimer = Math.max(0, this.monitorOsdTimer - dt);
      if (this.monitorOsdTimer === 0) {
        this.monitorOsdBanner = null;
        if (this.monitorPower === 'on') this.updateClockVisuals(true);
        this.emitMonitorDisplayState();
      }
    }

    if (this.monitorPower === 'booting') {
      this.monitorBootSec += dt;
      const bootDur = this.bootDuration;
      const d = beijingDate();
      const clk = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}`;
      if (this.monitorBootSec >= bootDur) {
        this.completeMonitorBoot();
      } else {
        this.monitorCanvas.renderBoot(
          this.monitorBootSec / bootDur,
          this.monitorIsWarmWake || this.reducedMotion,
          clk,
          this.getMonitorBrightness(),
          this.desktopSnapshot,
        );
      }
    } else if (this.monitorPower === 'shutting-down') {
      this.monitorShutSec += dt;
      const shutDur = this.shutdownDuration;
      if (this.monitorShutSec >= shutDur) {
        this.monitorPower = 'off';
        this.monitorShutSec = 0;
        this.unlockMonitor();
        this.monitorCanvas.renderOff();
        this.emitMonitorDisplayState();
      } else {
        this.monitorCanvas.renderShutdown(this.monitorShutSec / shutDur, this.reducedMotion);
      }
    }

    // Physical monitor lower-chin button depression & brass rotary dial rotation animations!
    if (this.monPowerBtnNode && this.monPowerBtnDip > 0.001) {
      this.monPowerBtnDip = THREE.MathUtils.damp(this.monPowerBtnDip, 0.0, 20.0, dt);
      this.monPowerBtnNode.position.z = this.monPowerBtnBaseZ - this.monPowerBtnDip * 0.0018;
    }
    for (const tb of this.monTacBtns) {
      if (tb.dip > 0.001) {
        tb.dip = THREE.MathUtils.damp(tb.dip, 0.0, 20.0, dt);
        tb.node.position.z = tb.baseZ - tb.dip * 0.0018;
      }
    }
    if (this.monRotaryPivot) {
      this.monRotaryCurZ = THREE.MathUtils.damp(this.monRotaryCurZ, this.monRotaryTargetZ, 16.0, dt);
      this.monRotaryPivot.rotation.z = this.monRotaryCurZ;
    }

    this.updateClockVisuals(false);
    this.updateLightingRig(dt);

    // 1. Zero-Jump Spherical + Curved-Arc Flight Engine & Anti-Vertigo Room Swivel
    let finalPos: THREE.Vector3;
    let lookTarget: THREE.Vector3;

    if (this.camFlightT < 1.0 && !this.seating) {
      this.camFlightT = Math.min(1.0, this.camFlightT + dt / this.camFlightDur);
      const t = this.camFlightT;
      // C2-continuous smootherstep: zero acceleration jerk on departure and velvet deceleration on landing!
      const ease = t * t * t * (t * (t * 6 - 15) + 10);
      if (this.camHasArc) {
        const inv = 1 - ease;
        finalPos = this._tmpVecA.set(
          inv * inv * this.camStartPos.x + 2 * inv * ease * this.camArcMid.x + ease * ease * this.camGoalPos.x,
          inv * inv * this.camStartPos.y + 2 * inv * ease * this.camArcMid.y + ease * ease * this.camGoalPos.y,
          inv * inv * this.camStartPos.z + 2 * inv * ease * this.camArcMid.z + ease * ease * this.camGoalPos.z,
        );
      } else {
        finalPos = this._tmpVecA.lerpVectors(this.camStartPos, this.camGoalPos, ease);
      }
      const curYaw = THREE.MathUtils.lerp(this.camStartYaw, this.camGoalYaw, ease);
      const curPitch = THREE.MathUtils.lerp(this.camStartPitch, this.camGoalPitch, ease);
      const cosP = Math.cos(curPitch);
      const lookDir = this._tmpVecB.set(Math.sin(curYaw) * cosP, Math.sin(curPitch), -Math.cos(curYaw) * cosP);
      lookTarget = this._tmpVecC.copy(finalPos).addScaledVector(lookDir, 2.0);
      this.camPos.copy(finalPos);
      this.camTarget.copy(this.camGoalTarget);
      this.camera.fov = THREE.MathUtils.lerp(this.camStartFov, this.camGoalFov, ease);
      this.camera.updateProjectionMatrix();

      if (this.camFlightT >= 1.0) {
        if (this.station !== 'overview') {
          this.camPos.copy(this.camGoalPos);
          this.camTarget.copy(this.camGoalTarget);
          this.zoomFactor = 1.0;
          this.targetZoomFactor = 1.0;
          this.orbitYaw = 0;
          this.orbitPitch = 0;
          this.targetOrbitYaw = 0;
          this.targetOrbitPitch = 0;
        }
      }
    } else {
      const lookLambda = this.isDragging || this.isPanning ? 22.0 : 16.0;
      this.orbitYaw = THREE.MathUtils.damp(this.orbitYaw, this.targetOrbitYaw, lookLambda, dt);
      this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, this.targetOrbitPitch, lookLambda, dt);
      this.panOffset.x = THREE.MathUtils.damp(this.panOffset.x, this.targetPanOffset.x, lookLambda, dt);
      this.panOffset.y = THREE.MathUtils.damp(this.panOffset.y, this.targetPanOffset.y, lookLambda, dt);
      this.zoomFactor = THREE.MathUtils.damp(this.zoomFactor, this.targetZoomFactor, 16.0, dt);

      // Zero passive breathing / idle wobble so the camera stays rock-steady when the hand stops.
      this.breathWeight = 0.0;

      if (!this.entryComplete) {
        const still = this.reducedMotion;
        finalPos = this._tmpVecA.copy(still ? CAMERA_PRESETS.overview.pos : THRESHOLD_ENTRY_POS);
        lookTarget = this._tmpVecC.copy(still ? CAMERA_PRESETS.overview.target : THRESHOLD_ENTRY_TARGET);
        const thFov = this.computeAdaptiveFov(CAMERA_PRESETS.overview.fov);
        if (Math.abs(this.camera.fov - thFov) > 0.05) {
          this.camera.fov = thFov;
          this.camera.updateProjectionMatrix();
        }
      } else if (this.station === 'overview') {
        const pose = this.computeOverviewCameraPose(this.orbitYaw, this.orbitPitch, this.zoomFactor, this.panOffset);
        finalPos = pose.pos;
        lookTarget = pose.target;
        if (this.seating) {
          this.camFlightT = Math.min(1, this.camFlightT + dt / this.camFlightDur);
          const t = this.camFlightT;
          const ease = t * t * (3 - 2 * t);
          const gaze = this._tmpVecB.copy(lookTarget).sub(pose.pos).normalize();
          const entryDelta = this._tmpVecD.copy(THRESHOLD_ENTRY_POS).sub(CAMERA_PRESETS.overview.pos);
          // Calm straight dolly-in from threshold without lateral S-curve sway.
          finalPos.addScaledVector(entryDelta, 1 - ease);
          const base = this._tmpVecD.copy(CAMERA_PRESETS.overview.target).sub(CAMERA_PRESETS.overview.pos).normalize();
          gaze.addScaledVector(this._tmpVecD.copy(this.camStartDir).sub(base), 1 - ease);
          lookTarget = this._tmpVecC.copy(finalPos).addScaledVector(gaze, 2.1);
          this.seating = t < 1;
        }
        const fov = this.composeRadioShot(finalPos, lookTarget, pose.fov, dt);
        if (Math.abs(this.camera.fov - fov) > (this.walkieShowActive || this.handoff ? .001 : .05)) {
          this.camera.fov = fov;
          this.camera.updateProjectionMatrix();
        }
      } else {
        const preset = CAMERA_PRESETS[this.station];
        const offset = this._tmpVecB.copy(this.camPos).sub(this.camTarget).multiplyScalar(this.zoomFactor);
        if (Math.abs(this.orbitYaw) + Math.abs(this.orbitPitch) > 0.0001) {
          const sph = this._tmpSph.setFromVector3(offset);
          const basePhi = sph.phi;
          const minPhi = Math.max(0.14, basePhi - 0.34);
          const maxPhi = Math.min(1.86, basePhi + 0.34);
          sph.theta -= this.orbitYaw;
          sph.phi = THREE.MathUtils.clamp(sph.phi - this.orbitPitch, minPhi, maxPhi);
          offset.setFromSpherical(sph);
        }
        finalPos = this._tmpVecA.copy(this.camTarget).add(offset);
        const minY = Math.max(-0.70, Math.min(0.04, preset.pos.y - 0.14));
        finalPos.x = THREE.MathUtils.clamp(finalPos.x, -1.94, 1.90);
        finalPos.y = THREE.MathUtils.clamp(finalPos.y, minY, 1.78);
        finalPos.z = THREE.MathUtils.clamp(finalPos.z, -0.58, 2.28);

        lookTarget = this._tmpVecC.copy(this.camTarget);
        this.windowLookOffset.set(0, 0);
      }
    }

    // Coalesced per-frame hover raycast (prevents 1000Hz pointermove raycast spam!)
    if (this.hoverDirty && !this.isDragging && !this.isPanning && this.camFlightT >= 1.0) {
      this.hoverDirty = false;
      this.performHoverRaycast();
    }

    // Choreographed Tomorrow Express reveal: arrive -> flaps lift & starlight glows -> archival slip rises!
    if (this.tomorrowPhase === 'flying') {
      if (this.station !== 'tomorrow-box') {
        this.tomorrowPhase = 'idle';
      } else if (this.camFlightT >= 0.78) {
        this.tomorrowPhase = 'opening';
        this.tomorrowOpen = true;
        this.tomorrowRevealTimer = this.reducedMotion ? 0 : 0.26;
        this.callbacks.onInteractionEvent({ type: 'tomorrow-flaps' });
        this.wakeActivity();
      }
    } else if (this.tomorrowPhase === 'opening') {
      if (this.station !== 'tomorrow-box') {
        this.tomorrowPhase = 'idle';
        this.tomorrowRevealTimer = 0;
      } else {
        this.tomorrowRevealTimer = Math.max(0, this.tomorrowRevealTimer - dt);
        if (this.tomorrowRevealTimer === 0 && this.camFlightT >= 1.0) {
          this.tomorrowPhase = 'revealed';
          this.callbacks.onInteractionEvent({ type: 'tomorrow-box' });
          this.wakeActivity();
        }
      }
    }

    window.demo.paperView?.(finalPos, lookTarget, dt);
    if (this.station === 'journal' && this.camera.aspect < 1.04) {
      const across = (this.rightLeaf ? 1 : -1) * .0705 * THREE.MathUtils.smoothstep(this.camFlightT, .3, 1);
      this.leafShift = this.reducedMotion ? across : THREE.MathUtils.damp(this.leafShift, across, 15, dt);
      for (const v of [finalPos, lookTarget]) {
        v.x += this.leafShift * .982;
        v.z -= this.leafShift * .189;
      }
    } else this.leafShift = 0;
    this.camera.position.copy(finalPos);
    this.camera.lookAt(lookTarget);
    this.camera.updateMatrixWorld();
    // A reduced-motion flight can finish in one frame. Project the screen
    // only after applying the destination pose, never from the previous prop.
    if (!this.monitorDomLocked && this.station === 'monitor' && this.camFlightT === 1 && this.monitorPower === 'on') {
      this.monitorDomLocked = true;
      this.callbacks.onMonitorRect(this.computeMonitorScreenRect(true));
    }

    // Project the spindle into listener space so the record stays on the desk as we turn.
    this._camFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    if (now - this.lastSpatialEmit >= 65) {
      this.lastSpatialEmit = now;
      const camYaw = Math.atan2(-this._camFwd.x, -this._camFwd.z);
      const deck = this._tmpVecD.copy(CAMERA_PRESETS.turntable.target).applyMatrix4(this.camera.matrixWorldInverse).normalize();
      this.callbacks.onSpatialCamera?.(camYaw, this.station, deck.x);
    }

    // Zero-recompile smooth Bayer dither fade for obstructing floor lamps!
    const targetLampL = this.station === 'poster-gta6' || this.station === 'pinboard' ? 0.0 : 1.0;
    const targetLampR = this.station === 'wall-clock' ? 0.0 : 1.0;
    this.floorLampLAlpha = THREE.MathUtils.damp(this.floorLampLAlpha, targetLampL, 9.0, dt);
    this.floorLampRAlpha = THREE.MathUtils.damp(this.floorLampRAlpha, targetLampR, 9.0, dt);
    this.floorLampLFade.value = this.floorLampLAlpha;
    this.floorLampRFade.value = this.floorLampRAlpha;
    if (this.floorLampLParts.length > 0) {
      const visL = this.floorLampLAlpha > 0.03;
      for (const mesh of this.floorLampLParts) mesh.visible = visL;
    }
    if (this.floorLampRParts.length > 0) {
      const visR = this.floorLampRAlpha > 0.03;
      for (const mesh of this.floorLampRParts) mesh.visible = visR;
    }

    // Reuse the composer's HDR colour attachment for a stationary close-up.
    // Draw the complete room once after any move or lighting change.
    const lockedDeck = this.station === 'turntable' && this.camFlightT === 1 &&
      this.turntablePlaying && this.turntableArmMix === 1 && !this.reducedMotion &&
      // The lenses draw after the room pass; only the handoff moves the prop.
      this.glassesAnimT === glassesTarget && !this.walkieShowActive &&
      !this.isDragging && !this.isPanning &&
      Math.abs(this.orbitYaw - this.targetOrbitYaw) + Math.abs(this.orbitPitch - this.targetOrbitPitch) < .00001 &&
      Math.abs(this.zoomFactor - this.targetZoomFactor) < .00001 &&
      Math.abs(this.lampMix - this.lampTarget) < .005;
    // In the dark, refresh the surround as the listener's eyes adjust.
    const redrawCentre = lockedDeck && this.deckFrameReady &&
      Math.abs(this.eyeAdaptation - this.deckEyeAdaptation) < .025;
    if (!redrawCentre) this.deckEyeAdaptation = this.eyeAdaptation;
    this.deckFrameReady = lockedDeck;

    if (this.livingWindow && !redrawCentre) {
      const pX = THREE.MathUtils.clamp(finalPos.x * 0.55, -1.0, 1.0);
      const pY = THREE.MathUtils.clamp((finalPos.y - 0.55) * 0.55, -1.0, 1.0);
      const windowVisible =
        !this.monitorDomLocked &&
        this._camFwd.z <= 0.45 &&
        !WINDOW_HIDDEN_STATIONS.has(this.station);
      this.livingWindow.update(
        this.renderer,
        this.camera,
        this.elapsed,
        dt,
        this.lampMix,
        this.windowZoomMix,
        pX,
        pY,
        this.reducedMotion,
        windowVisible,
        this.station === 'window',
      );
    }

    // Switches and the paused diagram redraw on input only.
    const livePanel = this.hostNodeIdx === 0 ? this.hostToggleState[2] && !this.reducedMotion : this.hostNodeIdx !== 3;
    const hostRefreshMs = this.station !== 'host' ? 950 : this.hostNodeIdx === 2 ? 500 : 85;
    if (livePanel && this.entryComplete && !this.walkieShowActive && now - this.lastHostOledRender >= hostRefreshMs) {
      this.lastHostOledRender = now;
      this.redrawHostOled();
    }

    // 4. Four Stacked Books physical slide-out
    this.bookNodes.forEach((b) => {
      const targetSlide = b.selected && this.station === 'books' ? 0.042 : b.hover ? 0.022 : 0.0;
      b.currentSlide = THREE.MathUtils.damp(b.currentSlide, targetSlide, 10.0, dt);
      b.node.position.z = b.baseZ + b.currentSlide;
    });

    // 4B. Sculpted Adidas Adizero Shoes physical pull-out & angled inspection!
    this.shoeNodes.forEach((s, i) => {
      s.pulled = this.station === 'runners' && i === this.cabinetColumn * 2 + Number(this.rearShoe);
      const targetPull = s.pulled ? 1.0 : this.station === 'overview' && this.camFlightT === 1 && s.hover ? 0.35 : 0.0;
      s.currentPull = this.reducedMotion ? targetPull : THREE.MathUtils.damp(s.currentPull, targetPull, 10.0, dt);
      // Rear shoes turn towards the viewer without sliding off their stands
      // or passing through the front row.
      const rear = i % 2 === 1;
      s.node.position.x = s.baseX + s.currentPull * (rear ? .014 : .044);
      s.node.rotation.y = s.baseRotY + s.currentPull * (rear ? -.15 : .16);
    });

    // 4C. Ballon d'Or & 2022 Al Hilm Ball ceremonial spins!
    if (this.ballonDorRoot && this.ballonSpinVel > 0.01) {
      this.ballonDorRoot.rotation.y += this.ballonSpinVel * dt;
      this.ballonSpinVel = Math.max(0, this.ballonSpinVel * Math.pow(0.18, dt));
    }
    if (this.alHilmRoot && this.alHilmSpinVel > 0.01) {
      this.alHilmRoot.rotation.y += this.alHilmSpinVel * dt;
      this.alHilmSpinVel = Math.max(0, this.alHilmSpinVel * Math.pow(0.16, dt));
    }

    // 4D. Q1-A Runner x Vinyl Heritage Console featured LP pull-out!
    if (this.vinylFeaturedLp) {
      this.vinylLpPullTimer = Math.max(0, this.vinylLpPullTimer - dt);
      const targetPull = this.vinylLpPullTimer > 0 ? 1.0 : this.vinylLpHover ? 0.34 : 0.0;
      this.vinylLpCurPull = THREE.MathUtils.damp(this.vinylLpCurPull, targetPull, 9.0, dt);
      this.vinylFeaturedLp.position.x = this.vinylLpBaseX + this.vinylLpCurPull * 0.064;
    }

    // 5. Mini Host Physical Brass Toggles & Knurled Rotary Knob spring animations!
    for (let ti = 0; ti < 3; ti++) {
      const piv = this.hostTogglePivots[ti];
      if (!piv) continue;
      const targetAng = this.hostToggleState[ti] ? 0.52 : -0.52;
      this.hostToggleCurAngle[ti] = THREE.MathUtils.damp(this.hostToggleCurAngle[ti], targetAng, 16.0, dt);
      piv.rotation.x = -this.hostToggleCurAngle[ti];
    }
    if (this.hostKnobPivot) {
      this.hostKnobCurZ = THREE.MathUtils.damp(this.hostKnobCurZ, this.hostKnobTargetZ, 14.0, dt);
      this.hostKnobPivot.rotation.z = this.hostKnobCurZ;
    }

    // One reversible cue: lift clear of the rest before swinging over the rim.
    this.turntableArmMix = this.reducedMotion ? Number(this.turntablePlaying)
      : THREE.MathUtils.clamp(this.turntableArmMix + (this.turntablePlaying ? dt : -dt) / .72, 0, 1);
    const cue = this.turntableArmMix;
    if (this.turntableArmPivot) {
      this.turntableArmPivot.rotation.y = -.313 * THREE.MathUtils.smoothstep(cue,.15,.76);
      this.turntableArmPivot.rotation.x = -.064 * THREE.MathUtils.smoothstep(cue,0,.19)
        * (1 - THREE.MathUtils.smoothstep(cue,.76,1));
    }
    this.deck?.update(this.lampMix, this.turntablePlaying);
    if (this.turntableKnobNode) {
      this.turntableKnobCurRot = this.reducedMotion ? this.turntableKnobTargetRot
        : THREE.MathUtils.damp(this.turntableKnobCurRot, this.turntableKnobTargetRot, 14.0, dt);
      this.turntableKnobNode.rotation.y = this.turntableKnobBaseRotY + this.turntableKnobCurRot;
    }
    if (this.turntableSpinPivot && cue > 0 && !this.reducedMotion) {
      this.turntableSpinPivot.rotation.y -= Math.min(frameSeconds, .25) * (2 * Math.PI / 1.8)
        * THREE.MathUtils.smoothstep(cue,0,.46);
    }

    // 6. Argentina Messi Mate Straw Wiggle + Rising Steam!
    if (this.mateStrawPivot && this.mateWiggleEnergy > 0.002) {
      this.mateWiggleEnergy = THREE.MathUtils.damp(this.mateWiggleEnergy, 0.0, 3.2, dt);
      this.mateStrawPivot.rotation.z =
        this.mateStrawBaseRotZ + Math.sin(this.elapsed * 26.0) * 0.14 * this.mateWiggleEnergy;
    }
    this.mateSteamBoost = THREE.MathUtils.damp(this.mateSteamBoost, 0.0, 1.2, dt);
    if (this.steamMat) {
      this.steamMat.uniforms.uTime.value = this.elapsed;
      this.steamMat.uniforms.uBoost.value = this.mateSteamBoost;
    }
    if (this.dustMat) this.dustMat.uniforms.uTime.value = this.elapsed;
    this.grainEffect.setTime(this.elapsed);

    // 7. Mechanical Keyboard micro-tactile dip
    this.keycaps?.update(dt);

    // 8. Tomorrow Express cardboard flaps
    if (this.tomorrowFlapF) {
      this.tomorrowFlapF.rotation.z = this.tomorrowFlapFBaseZ - this.tomorrowOpenMix * 0.34;
    }
    if (this.tomorrowFlapB) {
      this.tomorrowFlapB.rotation.z = this.tomorrowFlapBBaseZ + this.tomorrowOpenMix * 0.32;
    }

    // 9. Sleeping Orange-White Tabby Cat rhythmic breathing + Q2-A 3-stage cozy reaction
    if (this.catRoot && !this.reducedMotion) {
      this.catAnimTimer = Math.max(0, this.catAnimTimer - dt);
      let vy = 1.0 + Math.sin(this.elapsed * 1.45) * 0.020;
      let vx = 1.0 - Math.sin(this.elapsed * 1.45) * 0.006;
      if (this.catAnimTimer > 0) {
        if (this.catAnimKind === 1) {
          // Stage 1: Cozy sleepy stretch-arch + gentle ear/body tremor
          const env = Math.sin(Math.min(1, this.catAnimTimer / 1.65) * Math.PI);
          vy += env * 0.068;
          vx -= env * 0.022;
        } else if (this.catAnimKind === 2) {
          // Stage 2: Snuggling tighter curl on leather cushion
          const env = Math.sin(Math.min(1, this.catAnimTimer / 1.35) * Math.PI);
          vy -= env * 0.024;
          vx += env * 0.028;
        } else if (this.catAnimKind === 3) {
          // Stage 3: Deep contented slow sigh breathing
          const slowBreath = Math.sin(this.elapsed * 0.85);
          vy = 1.0 + slowBreath * 0.036;
          vx = 1.0 - slowBreath * 0.011;
        }
      }
      this.catRoot.scale.set(this.catBaseScale.x * vx, this.catBaseScale.y * vy, this.catBaseScale.z * vx);
      if (this.catYawNode) {
        this.catCurYawOff = THREE.MathUtils.damp(this.catCurYawOff, this.catTargetYawOff, 3.8, dt);
        this.catYawNode.rotation.y = this.catBaseYawY + this.catCurYawOff;
      }
    }

    // 10. V13 Q3-A Cervélo Rear Aero Wheel Spin (~3.8s realistic freehub coast-down, high-contrast RESERVE decals unmistakably clear!)
    if (this.bikeRearWheel && this.bikeSpinVel > 0.02) {
      this.bikeRearWheel.rotation.z -= this.bikeSpinVel * dt;
      this.bikeSpinVel = Math.max(0, this.bikeSpinVel * Math.pow(0.36, dt));
    }

    // 11. 2026 Floor Trionda Final Football — Natural Gravity + 3 Diminishing Bounces (ZERO floor clipping!)
    if (this.triondaBall) {
      const G = 9.81;
      if (this.triondaBouncesLeft > 0 || this.triondaY > 0) {
        this.triondaVy -= G * dt;
        this.triondaY += this.triondaVy * dt;

        // Spin strictly around the sphere's OWN center (`Trionda2026_Sphere`), never floor root!
        if (this.triondaSphere && this.triondaSpinVel > 0.01) {
          this.triondaSphere.rotateOnWorldAxis(this.triondaSpinAxis, this.triondaSpinVel * dt);
        }

        if (this.triondaY <= 0) {
          this.triondaY = 0;
          this.triondaBouncesLeft = Math.max(0, this.triondaBouncesLeft - 1);
          if (this.triondaBouncesLeft === 2) {
            // Bounce 2 peak ≈ 0.188m (natural restitution e ≈ 0.67)
            this.triondaVy = 1.92;
            this.triondaSquash = 0.72;
            this.triondaSpinVel *= 0.68;
            this.callbacks.onInteractionEvent({ type: 'ball-bounce', payload: 0.92 });
          } else if (this.triondaBouncesLeft === 1) {
            // Bounce 3 peak ≈ 0.080m (natural restitution e ≈ 0.65)
            this.triondaVy = 1.25;
            this.triondaSquash = 0.44;
            this.triondaSpinVel *= 0.58;
            this.callbacks.onInteractionEvent({ type: 'ball-bounce', payload: 0.56 });
          } else {
            // Final soft settle directly onto oak floor (y = 0)
            this.triondaVy = 0;
            this.triondaSquash = 0.22;
            this.triondaSpinVel = 0;
            this.callbacks.onInteractionEvent({ type: 'ball-bounce', payload: 0.30 });
          }
        }
      }

      this.triondaSquash = THREE.MathUtils.damp(this.triondaSquash, 0.0, 20.0, dt);
      this.triondaBall.position.set(
        this.triondaBasePos.x,
        this.triondaBasePos.y + this.triondaY,
        this.triondaBasePos.z,
      );
      const sy = 1.0 - this.triondaSquash * 0.13;
      const sxz = 1.0 + this.triondaSquash * 0.075;
      this.triondaBall.scale.set(sxz, sy, sxz);

      if (this.triondaShadowDisc) {
        this.triondaShadowDisc.position.x = this.triondaBasePos.x;
        this.triondaShadowDisc.position.z = this.triondaBasePos.z;
        const shScale = 1.0 + this.triondaY * 1.15;
        this.triondaShadowDisc.scale.set(shScale, shScale, 1.0);
        (this.triondaShadowDisc.material as THREE.MeshBasicMaterial).opacity =
          0.64 / (1.0 + this.triondaY * 3.8);
      }
    }

    // 11B. Q1-A Day-Subtle / Night-Magical Stranger Things Alphabet Fairy-Light Wall
    if (this.alphabetWall) {
      const local = this.radioTime - score.wallOffset;
      const wallEnd = this.radioEnd - .24;
      if (this.walkieShowActive && this.walkieShowNight && this.radioTime >= 0 && this.radioTime <= wallEnd) {
        this.alphabetWall.receive(local, this.camera, this.pointerNDC, this.reducedMotion,
          this.callbacks.onRadioContact);
      } else if (this.alphabetWall.isInvading) {
        this.alphabetWall.stopRadio();
      }
      this.alphabetWall.update(dt, this.elapsed, this.lampMix, this.hawkinsPlaying, this.reducedMotion);
    }

    // 11C. V13 Q5-A 19th-Century Regulator Brass Pendulum locked 1:1 to real wall-clock seconds (`1 Hz` beat, parallel to right wall!)
    if (this.wallClockPendulum && !this.reducedMotion) {
      this.wallClockImpulse = THREE.MathUtils.damp(this.wallClockImpulse, 0.0, 2.0, dt);
      const dClock = beijingDate();
      const clockPhaseSec = dClock.getUTCSeconds() + dClock.getUTCMilliseconds() / 1000;
      const amp = 0.148 + this.wallClockImpulse * 0.068;
      // Peaks strictly at integer seconds (0, 1, 2...) matching the 1 Hz stepping second hand & tick-tock escapement!
      this.wallClockPendulum.rotation.x = Math.cos(clockPhaseSec * Math.PI) * amp;
    }

    // 11D. Q2-A Astronomical Brass Wind Chime compound-pendulum thermal drift & damped breeze/brush sway!
    if (this.windChimeRoot && !this.reducedMotion) {
      const kOuter = 11.5;
      const dOuter = 0.85;
      this.chimeOuterVelZ += (-kOuter * this.chimeOuterAngleZ - dOuter * this.chimeOuterVelZ) * dt;
      this.chimeOuterVelX += (-kOuter * this.chimeOuterAngleX - dOuter * this.chimeOuterVelX) * dt;
      this.chimeOuterAngleZ = THREE.MathUtils.clamp(this.chimeOuterAngleZ + this.chimeOuterVelZ * dt, -0.22, 0.22);
      this.chimeOuterAngleX = THREE.MathUtils.clamp(this.chimeOuterAngleX + this.chimeOuterVelX * dt, -0.18, 0.18);

      const thermalZ = Math.sin(this.elapsed * 0.72) * 0.016 + Math.sin(this.elapsed * 1.31) * 0.007;
      const thermalX = Math.cos(this.elapsed * 0.58) * 0.011;
      this.windChimeRoot.rotation.z = thermalZ + this.chimeOuterAngleZ;
      this.windChimeRoot.rotation.x = thermalX + this.chimeOuterAngleX;

      if (this.windChimeClapper) {
        const kInner = 16.5;
        const dInner = 0.72;
        this.chimeInnerVelZ += (-kInner * this.chimeInnerAngleZ - dInner * this.chimeInnerVelZ) * dt;
        this.chimeInnerVelX += (-kInner * this.chimeInnerAngleX - dInner * this.chimeInnerVelX) * dt;
        this.chimeInnerAngleZ = THREE.MathUtils.clamp(this.chimeInnerAngleZ + this.chimeInnerVelZ * dt, -0.34, 0.34);
        this.chimeInnerAngleX = THREE.MathUtils.clamp(this.chimeInnerAngleX + this.chimeInnerVelX * dt, -0.26, 0.26);
        this.windChimeClapper.rotation.z =
          Math.sin(this.elapsed * 0.94 + 0.9) * 0.022 + this.chimeInnerAngleZ;
        this.windChimeClapper.rotation.x =
          Math.cos(this.elapsed * 0.81 + 0.4) * 0.015 + this.chimeInnerAngleX;
        this.windChimeClapper.rotation.y =
          Math.sin(this.elapsed * 0.44) * 0.18 + this.chimeInnerAngleZ * 1.4;
      }
    }

    // 12. V13 Q1-A Brisk 0.24s Mutually-Exclusive Optical Spectacles Handoff (ZERO sluggish lag, ZERO double glasses!)
    const gStep = this.reducedMotion ? 1.0 : dt / 0.24;
    if (this.glassesOn) {
      this.glassesAnimT = Math.min(1.0, this.glassesAnimT + gStep);
    } else {
      this.glassesAnimT = Math.max(0.0, this.glassesAnimT - gStep);
    }
    const gEase =
      this.glassesAnimT < 0.5
        ? 4 * this.glassesAnimT * this.glassesAnimT * this.glassesAnimT
        : 1 - Math.pow(-2 * this.glassesAnimT + 2, 3) / 2;
    this.glassesMix = gEase;

    // STRICT MUTUAL EXCLUSION AT HANDOFF THRESHOLD `0.14`:
    // Desk glasses & worn glasses are NEVER visible in the same frame!
    const showWorn = this.glassesAnimT >= 0.14;
    if (this.glassesDeskGroup) {
      this.glassesDeskGroup.visible = !showWorn;
    }
    if (this.glassesShadowDisc) {
      this.glassesShadowDisc.visible = !showWorn;
      (this.glassesShadowDisc.material as THREE.MeshBasicMaterial).opacity = showWorn ? 0.0 : 0.34;
    }

    // Main scene render
    this.renderer.info.reset();
    this.renderer.clear();
    window.demo.frame?.(dt);
    if (redrawCentre) {
      const mask = this.camera.layers.mask;
      this.camera.layers.set(1);
      this.roomPass.ignoreBackground = true;
      this.roomPass.clearPass.color = false;
      try {
        this.composer.render(dt);
      } finally {
        this.roomPass.clearPass.color = true;
        this.roomPass.ignoreBackground = false;
        this.camera.layers.mask = mask;
      }
    } else {
      this.composer.render(dt);
    }
    window.demo.syncView?.(
      this.station,
      this.walkieShowActive || (this.station === 'cipher' && Boolean(this.alphabetWall?.isSpelling)),
    );
    window.demo.readLight?.();
    if (this.firstLightPending) {
      this.firstLightPending = false;
      performance.mark('study:first-light');
    }
    this.lastSceneCalls = this.renderer.info.render.calls;
    this.lastSceneTris = this.renderer.info.render.triangles;

    if (showWorn && this.glassesWornRig && this.glassesLensMat) {
      const wornT = THREE.MathUtils.clamp((this.glassesAnimT - 0.14) / 0.86, 0.0, 1.0);
      const wornEase = 1 - Math.pow(1 - wornT, 3);
      const forward = this._camFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const down = this._camDown.set(0, -1, 0).applyQuaternion(this.camera.quaternion);
      // Brisk vertical lift from cleanly below bottom viewport edge into exact optical eye-relief!
      const dist = THREE.MathUtils.lerp(0.168, 0.132, wornEase);
      const dropY = THREE.MathUtils.lerp(0.118, -0.002, wornEase);
      this.glassesWornRig.position
        .copy(this.camera.position)
        .addScaledVector(forward, dist)
        .addScaledVector(down, dropY);
      this.glassesWornRig.quaternion.copy(this.camera.quaternion);
      this.glassesWornRig.visible = true;

      this.renderer.getDrawingBufferSize(this._drawBuf);
      if (
        this.glassesCopyTex.image.width !== Math.round(this._drawBuf.x) ||
        this.glassesCopyTex.image.height !== Math.round(this._drawBuf.y)
      ) {
        this.glassesCopyTex.dispose();
        this.glassesCopyTex = new THREE.FramebufferTexture(
          Math.max(1, Math.round(this._drawBuf.x)),
          Math.max(1, Math.round(this._drawBuf.y)),
        );
        this.glassesCopyTex.minFilter = THREE.LinearFilter;
        this.glassesCopyTex.magFilter = THREE.LinearFilter;
        this.glassesLensMat.uniforms.uScreenCopy.value = this.glassesCopyTex;
      }
      this.renderer.copyFramebufferToTexture(this.glassesCopyTex);

      this.glassesLensMat.uniforms.uResolution.value.copy(this._drawBuf);
      this.glassesLensMat.uniforms.uMix.value = Math.min(1.0, wornEase * 1.08);

      this.renderer.clearDepth();
      this.renderer.render(this.glassesLensScene, this.camera);
    } else if (this.glassesWornRig) {
      this.glassesWornRig.visible = false;
    }

    // Smooth adaptive DPR scaler: prioritize steady 60 FPS during active motion.
    if (this.entryComplete && !this.idlePacing && !document.hidden) {
      this.activeFrameCount += 1;
      const frameMs = frameSeconds * 1000;
      if (frameMs > 0 && frameMs < 200) {
        this.activeFrameEma = this.activeFrameEma * 0.88 + frameMs * 0.12;
      }
      if (this.activeFrameCount > 20) {
        const tiers = DPR_TIERS.filter((t) => t <= this.maxDpr + 0.001);
        const curIdx = tiers.findIndex((t) => Math.abs(t - this.currentDpr) < 0.05);
        if (this.activeFrameEma > 19.5) {
          this.slowFrameStreak += 1;
          this.fastFrameStreak = 0;
          if (this.slowFrameStreak >= 24 && curIdx >= 0 && curIdx < tiers.length - 1 && now - this.lastDprChangeMs > 2500) {
            this.lastDprChangeMs = now;
            this.slowFrameStreak = 0;
            this.applyPixelRatio(tiers[curIdx + 1]);
          }
        } else if (this.activeFrameEma < 11.5) {
          this.fastFrameStreak += 1;
          this.slowFrameStreak = 0;
          if (this.fastFrameStreak >= 90 && curIdx > 0 && now - this.lastDprChangeMs > 6000) {
            this.lastDprChangeMs = now;
            this.fastFrameStreak = 0;
            this.applyPixelRatio(tiers[curIdx - 1]);
          }
        } else {
          this.slowFrameStreak = 0;
          this.fastFrameStreak = 0;
        }
      }
    }

    this.frameCounter += 1;
    if (now - this.fpsSampleTime >= 500) {
      this.measuredFps = (this.frameCounter * 1000) / (now - this.fpsSampleTime);
      this.frameCounter = 0;
      this.fpsSampleTime = now;
    }
    if (import.meta.env.DEV && now - this.lastTelemetryEmit >= 400) {
      this.lastTelemetryEmit = now;
      this.emitTelemetryNow();
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('contextmenu', this.onContextMenu);
    el.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('scroll', this.refreshCanvasRect);
    el.removeEventListener('webglcontextlost', this.onContextLost);
    el.removeEventListener('webglcontextrestored', this.onContextRestored);
    document.removeEventListener('visibilitychange', this.resetFrameClock);
    this.motionPreference.removeEventListener('change', this.onMotionPreference);
    this.livingWindow?.dispose();
    this.deck?.dispose();
    this.alphabetWall?.dispose();
    this.monitorCanvas.dispose();
    this.antiqueClockCanvas.dispose();
    this.kbOledCanvas.dispose();
    this.hostOledCanvas.dispose();
    this.hostLegend?.geometry.dispose();
    this.hostLegend?.material.map?.dispose();
    this.hostLegend?.material.dispose();
    this.nixieCanvases.forEach((n) => n.dispose());
    this.softShadowTex.dispose();
    this.runners.dispose();
    this.cabinet?.dispose();
    this.glassesCopyTex?.dispose();
    if (this.warmEnv && this.warmEnv !== this.coldEnv) this.warmEnv.dispose();
    this.coldEnv?.dispose();
    this.lmRoomCold?.dispose();
    this.lmHeroCold?.dispose();
    this.lmRoomWarm?.dispose();
    this.lmHeroWarm?.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}
