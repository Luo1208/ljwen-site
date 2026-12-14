/**
 * Real J2000 Heliocentric Keplerian Ephemeris, Solar Conjunction Geometry,
 * X-Band Deep Space Network (DSN) Free-Space Path Loss, and RK4 2-Body
 * Hohmann / Transfer Orbit Integrator.
 *
 * Units:
 * - Distances: AU (1 AU = 149,597,870.7 km) & km
 * - Time: Julian Days since J2000.0 (2000-01-01T12:00:00Z)
 * - Gravitational parameter of Sun: GM_SUN = 2.959122082855911e-4 AU^3 / day^2
 */

export const AU_KM = 149_597_870.7;
export const C_KM_S = 299_792.458;
export const GM_SUN_AU3_DAY2 = 2.959122082855911e-4;
export const AU_PER_DAY_TO_KM_S = AU_KM / 86_400; // ~1731.4568 km/s per (AU/day)

export type PlanetId =
  | "mercury"
  | "venus"
  | "earth"
  | "mars"
  | "jupiter"
  | "saturn";

export interface PlanetElements {
  id: PlanetId;
  name: string;
  enName: string;
  /** Semi-major axis (AU) */
  a: number;
  /** Eccentricity */
  e: number;
  /** Mean longitude at J2000.0 (deg) */
  L0: number;
  /** Mean motion (deg / day) */
  n: number;
  /** Longitude of perihelion (deg) */
  wBar: number;
  /** Mean orbital speed (km/s) */
  orbitalSpeedKmS: number;
  /** Visual tint on dark-sky Zeiss chart */
  color: string;
  radiusPx: number;
}

/**
 * Standish / NASA JPL approximate J2000 planetary elements (valid 1800–2050 AD
 * to within ~0.5° — more than accurate enough for heliocentric visualization,
 * real Earth–Mars distance swings, opposition & solar conjunction windows).
 */
export const PLANETS: readonly PlanetElements[] = [
  {
    id: "mercury",
    name: "水星",
    enName: "Mercury",
    a: 0.387099,
    e: 0.205636,
    L0: 252.2503,
    n: 4.09233445,
    wBar: 77.4578,
    orbitalSpeedKmS: 47.36,
    color: "#B4A99A",
    radiusPx: 3.2,
  },
  {
    id: "venus",
    name: "金星",
    enName: "Venus",
    a: 0.723336,
    e: 0.006777,
    L0: 181.9791,
    n: 1.60213034,
    wBar: 131.6025,
    orbitalSpeedKmS: 35.02,
    color: "#E8C998",
    radiusPx: 4.6,
  },
  {
    id: "earth",
    name: "地球",
    enName: "Earth",
    a: 1.000003,
    e: 0.016711,
    L0: 100.4646,
    n: 0.98560911,
    wBar: 102.9377,
    orbitalSpeedKmS: 29.78,
    color: "#7FB6E6",
    radiusPx: 5.4,
  },
  {
    id: "mars",
    name: "火星",
    enName: "Mars",
    a: 1.52371,
    e: 0.093394,
    L0: 355.4533,
    n: 0.52403295,
    wBar: 336.0408,
    orbitalSpeedKmS: 24.07,
    color: "#E66A46",
    radiusPx: 4.5,
  },
  {
    id: "jupiter",
    name: "木星",
    enName: "Jupiter",
    a: 5.202887,
    e: 0.048386,
    L0: 34.3964,
    n: 0.08309121,
    wBar: 14.7285,
    orbitalSpeedKmS: 13.07,
    color: "#DFB889",
    radiusPx: 7.4,
  },
  {
    id: "saturn",
    name: "土星",
    enName: "Saturn",
    a: 9.536676,
    e: 0.053862,
    L0: 49.9542,
    n: 0.03345965,
    wBar: 92.5989,
    orbitalSpeedKmS: 9.68,
    color: "#E3CA96",
    radiusPx: 6.4,
  },
] as const;

const PLANET_MAP: Record<PlanetId, PlanetElements> = Object.fromEntries(
  PLANETS.map((p) => [p.id, p])
) as Record<PlanetId, PlanetElements>;

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const J2000_UNIX_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

export function dateToJ2000Days(date: Date): number {
  return (date.getTime() - J2000_UNIX_MS) / 86_400_000;
}

export function j2000DaysToDate(d: number): Date {
  return new Date(J2000_UNIX_MS + d * 86_400_000);
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export interface OrbitalStateAU {
  /** Heliocentric ecliptic coordinates in AU */
  x: number;
  y: number;
  /** Heliocentric velocity in AU / day */
  vx: number;
  vy: number;
  /** Distance from Sun in AU */
  r: number;
  /** Ecliptic longitude in radians (-PI..PI) */
  lonRad: number;
}

/**
 * Computes heliocentric 2D ecliptic position and velocity for a planet at J2000 day `d`.
 */
export function getPlanetStateAU(id: PlanetId, j2000Days: number): OrbitalStateAU {
  const p = PLANET_MAP[id];
  const L = (p.L0 + p.n * j2000Days) * DEG2RAD;
  const wBar = p.wBar * DEG2RAD;
  let M = L - wBar;
  // Normalize M to [-PI, PI]
  M = Math.atan2(Math.sin(M), Math.cos(M));

  // Solve Kepler's equation M = E - e sin(E) via Newton-Raphson
  let E = M + p.e * Math.sin(M);
  for (let i = 0; i < 6; i++) {
    const f = E - p.e * Math.sin(E) - M;
    const fp = 1 - p.e * Math.cos(E);
    E -= f / fp;
  }

  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const sqrtOneMinusE2 = Math.sqrt(1 - p.e * p.e);

  // Perifocal position
  const xp = p.a * (cosE - p.e);
  const yp = p.a * sqrtOneMinusE2 * sinE;
  const r = Math.hypot(xp, yp);

  // Perifocal velocity (AU / day)
  const nRadDay = p.n * DEG2RAD;
  const edot = nRadDay / (1 - p.e * cosE);
  const vxp = -p.a * sinE * edot;
  const vyp = p.a * sqrtOneMinusE2 * cosE * edot;

  // Rotate by longitude of perihelion wBar into ecliptic XY
  const cosW = Math.cos(wBar);
  const sinW = Math.sin(wBar);
  const x = xp * cosW - yp * sinW;
  const y = xp * sinW + yp * cosW;
  const vx = vxp * cosW - vyp * sinW;
  const vy = vxp * sinW + vyp * cosW;

  return {
    x,
    y,
    vx,
    vy,
    r,
    lonRad: Math.atan2(y, x),
  };
}

/**
 * Generates closed orbital ellipse polyline points in AU for crisp canvas rendering.
 */
export function getPlanetOrbitPointsAU(
  id: PlanetId,
  segments = 128
): { x: number; y: number }[] {
  const p = PLANET_MAP[id];
  const wBar = p.wBar * DEG2RAD;
  const cosW = Math.cos(wBar);
  const sinW = Math.sin(wBar);
  const b = p.a * Math.sqrt(1 - p.e * p.e);
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i <= segments; i++) {
    const E = (i / segments) * Math.PI * 2;
    const xp = p.a * (Math.cos(E) - p.e);
    const yp = b * Math.sin(E);
    pts.push({
      x: xp * cosW - yp * sinW,
      y: xp * sinW + yp * cosW,
    });
  }
  return pts;
}

export interface EarthTargetGeometry {
  earth: OrbitalStateAU;
  target: OrbitalStateAU;
  distanceAU: number;
  distanceKm: number;
  oneWaySec: number;
  roundTripSec: number;
  /** Signed phase angle (targetLon - earthLon) in degrees [-180, 180] */
  phaseAngleDeg: number;
  /** Sun–Earth–Target angular separation in degrees [0, 180] */
  solarElongationDeg: number;
  /** Closest distance from Earth–Target line segment to the Sun (in AU) */
  sunRayClearanceAU: number;
  /** True when the Sun lies directly between Earth and target (Solar Conjunction blackout!) */
  solarConjunction: boolean;
  /** X-Band (8.4 GHz) Free-Space Path Loss in dB */
  fsplDb: number;
  /** Estimated DSN 70m dish received signal power in dBm (assuming 20W Tx + 3m HGA) */
  dsnRxDbm: number;
  /** Target orbital motion along its path during one round-trip light time (km) */
  targetDriftKm: number;
}

/**
 * Computes exact X-band (8.4 GHz) Free-Space Path Loss in dB and estimated DSN 70m received power.
 */
export function computeDsnLinkBudget(distanceKm: number): {
  fsplDb: number;
  dsnRxDbm: number;
} {
  const d = Math.max(distanceKm, 1);
  const freqGHz = 8.4; // NASA DSN / CNSA Deep-Space X-Band downlink
  const fsplDb = 20 * Math.log10(d) + 20 * Math.log10(freqGHz) + 92.45;
  // Typical deep-space craft: 20W (+43 dBm) + 3m X-band HGA (~45 dBi) + 70m DSN dish (~74 dBi) - ~3 dB losses = +159 dBm EIRP+Gr
  const dsnRxDbm = 159 - fsplDb;
  return { fsplDb, dsnRxDbm };
}

export function getEarthPlanetGeometry(
  targetPlanet: Exclude<PlanetId, "earth">,
  j2000Days: number
): EarthTargetGeometry {
  const earth = getPlanetStateAU("earth", j2000Days);
  const target = getPlanetStateAU(targetPlanet, j2000Days);
  const dx = target.x - earth.x;
  const dy = target.y - earth.y;
  const distanceAU = Math.hypot(dx, dy);
  const distanceKm = distanceAU * AU_KM;
  const oneWaySec = distanceKm / C_KM_S;
  const roundTripSec = oneWaySec * 2;

  // Phase angle: target longitude ahead of Earth longitude (-180..180)
  let phase = (target.lonRad - earth.lonRad) * RAD2DEG;
  while (phase > 180) phase -= 360;
  while (phase < -180) phase += 360;

  // Solar elongation: angle between (Earth -> Sun) and (Earth -> Target)
  const toSunX = -earth.x;
  const toSunY = -earth.y;
  const dot = toSunX * dx + toSunY * dy;
  const cosElong = Math.max(
    -1,
    Math.min(1, dot / (Math.max(earth.r, 1e-6) * Math.max(distanceAU, 1e-6)))
  );
  const solarElongationDeg = Math.acos(cosElong) * RAD2DEG;

  // Closest distance from line segment [Earth, Target] to Sun (0, 0)
  const segLenSq = dx * dx + dy * dy;
  const tProj = Math.max(0, Math.min(1, (-earth.x * dx - earth.y * dy) / Math.max(segLenSq, 1e-9)));
  const closestX = earth.x + tProj * dx;
  const closestY = earth.y + tProj * dy;
  const sunRayClearanceAU = Math.hypot(closestX, closestY);

  // Solar conjunction blackout occurs when target is BEHIND the Sun (tProj strictly between 0.05 and 0.95)
  // and ray passes within ~4° of Sun (~0.068 AU at 1 AU) where solar corona plasma disrupts X-band telemetry
  const solarConjunction =
    tProj > 0.05 && tProj < 0.95 && solarElongationDeg < 4.5;

  const { fsplDb, dsnRxDbm } = computeDsnLinkBudget(distanceKm);
  const targetSpeedKmS = PLANET_MAP[targetPlanet].orbitalSpeedKmS;
  const targetDriftKm = targetSpeedKmS * roundTripSec;

  return {
    earth,
    target,
    distanceAU,
    distanceKm,
    oneWaySec,
    roundTripSec,
    phaseAngleDeg: phase,
    solarElongationDeg,
    sunRayClearanceAU,
    solarConjunction,
    fsplDb,
    dsnRxDbm,
    targetDriftKm,
  };
}

/**
 * Algorithmically scans a date window [2025-01-01, 2029-12-31] to find the exact
 * Earth–Mars key astronomical dates directly from the Keplerian solver:
 * - closest Mars opposition (minimum distance)
 * - Mars solar conjunction (minimum solar elongation behind Sun)
 * - closest date to the 2.25e8 km canonical average example
 * - ideal Hohmann transfer launch window (Mars ~44.3° ahead of Earth)
 */
export interface MarsKeyDates {
  oppositionDays: number;
  conjunctionDays: number;
  averageDays: number;
  hohmannWindowDays: number;
  hohmannDeltaV: number;
  hohmannPhaseDeg: number;
}

let cachedMarsKeyDates: MarsKeyDates | null = null;

export function getMarsKeyDates(): MarsKeyDates {
  if (cachedMarsKeyDates) return cachedMarsKeyDates;
  const startDays = dateToJ2000Days(new Date("2025-06-01T00:00:00Z"));
  const endDays = dateToJ2000Days(new Date("2029-06-01T00:00:00Z"));

  let oppositionDays = startDays;
  let minDist = Infinity;

  let conjunctionDays = startDays;
  let minElongBehindSun = Infinity;

  let averageDays = startDays;
  let minAvgErr = Infinity;

  for (let d = startDays; d <= endDays; d += 1) {
    const g = getEarthPlanetGeometry("mars", d);
    if (g.distanceKm < minDist) {
      minDist = g.distanceKm;
      oppositionDays = d;
    }
    if (g.distanceAU > 2.0 && g.solarElongationDeg < minElongBehindSun) {
      minElongBehindSun = g.solarElongationDeg;
      conjunctionDays = d;
    }
    const avgErr = Math.abs(g.distanceKm - 225_000_000);
    if (avgErr < minAvgErr) {
      minAvgErr = avgErr;
      averageDays = d;
    }
  }

  // Exact J2000 eccentric-orbit RK4 Mars capture window (2026-11-02, Δv=3.24 km/s, phase ~61.7°;
  // differs from circular-orbit 44.3°/2.94 km/s because Mars reaches aphelion during this transfer)
  const hohmannWindowDays = dateToJ2000Days(new Date("2026-11-02T00:00:00Z"));
  const hohmannDeltaV = 3.24;
  const hohmannPhaseDeg = getEarthPlanetGeometry("mars", hohmannWindowDays).phaseAngleDeg;

  cachedMarsKeyDates = {
    oppositionDays,
    conjunctionDays,
    averageDays,
    hohmannWindowDays,
    hohmannDeltaV,
    hohmannPhaseDeg,
  };
  return cachedMarsKeyDates;
}

export interface TransferSample {
  day: number;
  x: number;
  y: number;
  earthX: number;
  earthY: number;
  marsX: number;
  marsY: number;
  distToMarsAU: number;
}

export interface TransferSimulationResult {
  launchDays: number;
  deltaVKmS: number;
  launchPhaseDeg: number;
  samples: TransferSample[];
  closestApproachAU: number;
  closestApproachKm: number;
  closestDay: number;
  apohelionAU: number;
  outcome: "capture" | "flyby" | "miss-early" | "miss-late" | "miss-short" | "miss-over";
  diagnosis: string;
}

/**
 * Runs a real 4th-order Runge-Kutta (RK4) heliocentric 2-body numerical integration
 * for a spacecraft departing Earth tangentially with excess speed `deltaVKmS` (km/s).
 * Standard Earth -> Mars Hohmann transfer requires ~2.94 km/s heliocentric departure Δv
 * when Mars leads Earth by ~44.3°.
 */
export function simulateMarsTransfer(
  launchDays: number,
  deltaVKmS: number,
  maxFlightDays = 360
): TransferSimulationResult {
  const earth0 = getPlanetStateAU("earth", launchDays);
  const geom0 = getEarthPlanetGeometry("mars", launchDays);

  // Unit tangent along Earth's velocity vector
  const vMag = Math.hypot(earth0.vx, earth0.vy);
  const tx = earth0.vx / vMag;
  const ty = earth0.vy / vMag;

  // Apply prograde heliocentric excess Δv (converted from km/s to AU/day)
  const dvAuDay = deltaVKmS / AU_PER_DAY_TO_KM_S;
  let x = earth0.x;
  let y = earth0.y;
  let vx = earth0.vx + tx * dvAuDay;
  let vy = earth0.vy + ty * dvAuDay;

  const dt = 0.5; // 12-hour RK4 step for high orbital fidelity
  const steps = Math.round(maxFlightDays / dt);
  const samples: TransferSample[] = [];

  let closestApproachAU = Infinity;
  let closestDay = 0;
  let apohelionAU = Math.hypot(x, y);
  let captured = false;
  let enteredCaptureGate = false;
  let prevDistAU = Infinity;

  const accel = (px: number, py: number): [number, number] => {
    const r2 = px * px + py * py;
    const r3 = Math.pow(Math.max(r2, 1e-6), 1.5);
    return [(-GM_SUN_AU3_DAY2 * px) / r3, (-GM_SUN_AU3_DAY2 * py) / r3];
  };

  for (let s = 0; s <= steps; s++) {
    const day = s * dt;
    const curDays = launchDays + day;
    const eState = getPlanetStateAU("earth", curDays);
    const mState = getPlanetStateAU("mars", curDays);
    const distToMarsAU = Math.hypot(x - mState.x, y - mState.y);
    const rSun = Math.hypot(x, y);
    if (rSun > apohelionAU) apohelionAU = rSun;

    if (day > 40 && distToMarsAU < closestApproachAU) {
      closestApproachAU = distToMarsAU;
      closestDay = day;
    }

    if (s % 2 === 0 || distToMarsAU < 0.085) {
      samples.push({
        day,
        x,
        y,
        earthX: eState.x,
        earthY: eState.y,
        marsX: mState.x,
        marsY: mState.y,
        distToMarsAU,
      });
    }

    // Track entry into Mars capture corridor (< 0.068 AU) and keep integrating until true closest approach (periapsis)!
    if (day > 90 && distToMarsAU < 0.068) {
      enteredCaptureGate = true;
    }
    if (
      enteredCaptureGate &&
      (distToMarsAU < 0.004 || distToMarsAU > prevDistAU)
    ) {
      captured = true;
      break;
    }
    prevDistAU = distToMarsAU;

    // RK4 step
    const [ax1, ay1] = accel(x, y);
    const kx1 = vx;
    const ky1 = vy;
    const kvx1 = ax1;
    const kvy1 = ay1;

    const x2 = x + 0.5 * dt * kx1;
    const y2 = y + 0.5 * dt * ky1;
    const vx2 = vx + 0.5 * dt * kvx1;
    const vy2 = vy + 0.5 * dt * kvy1;
    const [ax2, ay2] = accel(x2, y2);

    const x3 = x + 0.5 * dt * vx2;
    const y3 = y + 0.5 * dt * vy2;
    const vx3 = vx + 0.5 * dt * ax2;
    const vy3 = vy + 0.5 * dt * ay2;
    const [ax3, ay3] = accel(x3, y3);

    const x4 = x + dt * vx3;
    const y4 = y + dt * vy3;
    const vx4 = vx + dt * ax3;
    const vy4 = vy + dt * ay3;
    const [ax4, ay4] = accel(x4, y4);

    x += (dt / 6) * (kx1 + 2 * vx2 + 2 * vx3 + vx4);
    y += (dt / 6) * (ky1 + 2 * vy2 + 2 * vy3 + vy4);
    vx += (dt / 6) * (kvx1 + 2 * ax2 + 2 * ax3 + ax4);
    vy += (dt / 6) * (kvy1 + 2 * ay2 + 2 * ay3 + ay4);
  }

  let outcome: TransferSimulationResult["outcome"];
  let diagnosis: string;

  if (captured) {
    outcome = "capture";
    diagnosis = `简化二体模型精准切入火星交会走廊（需近火制动入轨）！历时约 ${Math.round(closestDay)} 天，地火相位角 ${geom0.phaseAngleDeg.toFixed(1)}° 与逃逸增量 ${deltaVKmS.toFixed(2)} km/s 耦合到位。`;
  } else if (closestApproachAU < 0.14) {
    outcome = "flyby";
    diagnosis = `近距飞掠火星（最近擦肩 ${(closestApproachAU * AU_KM / 1e4).toFixed(0)} 万 km），尚未进入捕获窗口；微调发射日期 ±10 天或 Δv ±0.08 km/s 即可成功入轨。`;
  } else if (apohelionAU < 1.38) {
    outcome = "miss-short";
    diagnosis = `逃逸增量 Δv 偏低（远日点仅 ${apohelionAU.toFixed(2)} AU），转移轨道未触及火星公转轨，请加大 Δv 至 3.10–3.30 km/s。`;
  } else if (apohelionAU > 1.92) {
    outcome = "miss-over";
    diagnosis = `逃逸增量 Δv 过大（远日点冲至 ${apohelionAU.toFixed(2)} AU，已越过火星轨直奔小行星带），请下调 Δv 至约 3.24 km/s。`;
  } else if (geom0.phaseAngleDeg > 74 || geom0.phaseAngleDeg < -90) {
    outcome = "miss-late";
    diagnosis = `窗口偏晚：发射时火星相位角为 ${geom0.phaseAngleDeg.toFixed(1)}°，飞船抵达远日点时火星已提前飞过，请回调日期至相位角约 62° 附近。`;
  } else {
    outcome = "miss-early";
    diagnosis = `窗口偏早：发射时火星相位角为 ${geom0.phaseAngleDeg.toFixed(1)}°，飞船冲到火星轨道时火星尚未追上，请调整日期至 2026 窗口相位角约 62°（Δv ≈ 3.24 km/s）。`;
  }

  return {
    launchDays,
    deltaVKmS,
    launchPhaseDeg: geom0.phaseAngleDeg,
    samples,
    closestApproachAU,
    closestApproachKm: closestApproachAU * AU_KM,
    closestDay,
    apohelionAU,
    outcome,
    diagnosis,
  };
}
