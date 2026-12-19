import { beijingDate, beijingTime } from '../lib/beijing';
import { journal, letter } from '../study/lettering.js';
import * as THREE from 'three';
import {
  formatTomorrowDate,
  JOURNAL_SPREADS,
  SITE_INFO,
  type StickyTodoItem,
  type VinylTrackManifestItem,
} from '../data/studyData';

export { MonitorCanvasRenderer, type DesktopAppId, type DesktopPreviewSnapshot, type MonitorPowerState } from './display';

/**
 * Single glowing 2200K IN-14 Nixie tube cathode digit (`0-9`) on transparent background!
 */
export class NixieDigitCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private lastDigit = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 128;
    this.canvas.height = 224;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  public setDigit(d: string): void {
    if (d === this.lastDigit) return;
    this.lastDigit = d;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, 128, 224);

    // Subtle dark anode honeycomb wire silhouette behind filament
    ctx.strokeStyle = 'rgba(42, 24, 14, 0.34)';
    ctx.lineWidth = 1.6;
    for (let y = 26; y < 198; y += 18) {
      ctx.beginPath();
      ctx.moveTo(22, y);
      ctx.lineTo(106, y);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '400 156px "JetBrains Mono", Pen, monospace';

    // Outer 2200K neon orange gas-discharge aura
    ctx.shadowColor = '#ff5408';
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#ff7e1c';
    ctx.fillText(d, 64, 114);

    // Inner incandescent white-amber cathode wire
    ctx.shadowColor = '#ffbe55';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fff3d0';
    ctx.fillText(d, 64, 114);
    ctx.shadowBlur = 0;

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

/**
 * V13 Q5-A Live 19th-Century Enamel Regulator Pendulum Wall Clock Dial (512x512 CanvasTexture):
 * - Caches static aged porcelain dial, railway minute track, serif numerals 1-12 & brass arbors onto offscreen canvas
 *   so 1 Hz live redraws take < 0.05ms!
 * - Renders continuous Hour & Minute spade hands + crisp 1 Hz stepping blued-steel Second Hand phase-locked 1:1
 *   to the swinging brass pendulum and mechanical tick-tock escapement!
 */
export class AntiqueClockDialCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly baseCanvas: HTMLCanvasElement;
  private facePainted = false;
  private lastKey = '';

  constructor(maxAnisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d')!;
    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = 512;
    this.baseCanvas.height = 512;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = Math.min(8, maxAnisotropy);
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
  }

  public repaintFace(): void {
    this.paintStaticFace();
    this.facePainted = true;
    this.lastKey = '';
  }

  private paintStaticFace(): void {
    const ctx = this.baseCanvas.getContext('2d')!;
    const S = 512;
    const cx = S * 0.5;
    const cy = S * 0.5;
    const R = 248;

    // 1) Aged warm ivory porcelain enamel base with delicate museum radial patina
    const bg = ctx.createRadialGradient(cx - 22, cy - 26, 20, cx, cy, R);
    bg.addColorStop(0.0, '#f3ecdc');
    bg.addColorStop(0.72, '#e6dcc4');
    bg.addColorStop(0.94, '#d3c4a5');
    bg.addColorStop(1.0, '#baa786');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    // 2) Crisp vintage railway minute track rings
    ctx.strokeStyle = '#2a241e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 210, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 60; i++) {
      const ang = (i / 60) * Math.PI * 2 - Math.PI * 0.5;
      const isMajor = i % 5 === 0;
      const r0 = isMajor ? 206 : 211;
      const r1 = 223;
      ctx.strokeStyle = isMajor ? '#1f1a15' : '#4a4035';
      ctx.lineWidth = isMajor ? 3.2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }

    // 3) Classic Serif Arabic Numerals 1..12
    ctx.fillStyle = '#201b16';
    ctx.font = '600 48px "Georgia", "Cormorant Garamond", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const numR = 166;
    for (let n = 1; n <= 12; n++) {
      const ang = (n / 12) * Math.PI * 2 - Math.PI * 0.5;
      const nx = cx + Math.cos(ang) * numR;
      const ny = cy + Math.sin(ang) * numR + 2;
      ctx.fillText(String(n), nx, ny);
    }

    // 4) Fine clockmaker crest & twin brass winding arbors (at 4 & 8 o'clock)
    ctx.fillStyle = '#4e4336';
    ctx.font = '600 17px "Georgia", serif';
    ctx.fillText('LJWEN', cx, cy - 72);
    ctx.font = '500 12px "Georgia", serif';
    ctx.fillStyle = '#6b5c49';
    ctx.fillText('REVERIE · 1889', cx, cy - 52);

    ctx.fillStyle = '#6c5c49';
    ctx.font = '500 11px "JetBrains Mono", Pen, monospace';
    ctx.fillText('PARIS · REGULATOR', cx, cy + 88);

    for (const wx of [cx - 66, cx + 66]) {
      const wy = cy + 36;
      ctx.beginPath();
      ctx.arc(wx, wy, 12.5, 0, Math.PI * 2);
      ctx.fillStyle = '#b49254';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(wx, wy, 8.2, 0, Math.PI * 2);
      ctx.fillStyle = '#1b1612';
      ctx.fill();
    }
  }

  public render(now: Date): void {
    const h = now.getUTCHours() % 12;
    const m = now.getUTCMinutes();
    const s = now.getUTCSeconds();
    // Exact 1 Hz live redraw every second so second hand ticks visibly in lockstep with pendulum & audio!
    const key = `${h}:${m}:${s}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    if (!this.facePainted) {
      this.paintStaticFace();
      this.facePainted = true;
    }

    const ctx = this.ctx;
    const S = 512;
    const cx = S * 0.5;
    const cy = S * 0.5;

    ctx.drawImage(this.baseCanvas, 0, 0);

    // 5) Real-Time Synced Antique Blued-Ebony Spade Hour & Lance Minute Hands
    const hourAng = ((h + m / 60 + s / 3600) / 12) * Math.PI * 2 - Math.PI * 0.5;
    const minAng = ((m + s / 60) / 60) * Math.PI * 2 - Math.PI * 0.5;
    const secAng = (s / 60) * Math.PI * 2 - Math.PI * 0.5;

    const drawHand = (ang: number, length: number, tail: number, baseW: number, spadePos: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.shadowColor = 'rgba(20, 14, 8, 0.35)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#1c1816';
      ctx.beginPath();
      ctx.moveTo(-tail, -baseW * 0.6);
      ctx.lineTo(length * spadePos - 14, -baseW * 0.45);
      ctx.lineTo(length * spadePos, -baseW * 1.45);
      ctx.lineTo(length * spadePos + 18, -baseW * 0.42);
      ctx.lineTo(length, 0);
      ctx.lineTo(length * spadePos + 18, baseW * 0.42);
      ctx.lineTo(length * spadePos, baseW * 1.45);
      ctx.lineTo(length * spadePos - 14, baseW * 0.45);
      ctx.lineTo(-tail, baseW * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    drawHand(hourAng, 122, 28, 7.5, 0.62);
    drawHand(minAng, 182, 34, 5.4, 0.72);

    // 6) Classic Slim Blued-Steel 1 Hz Stepping Second Hand with Open Tear Counterweight Tail!
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(secAng);
    ctx.shadowColor = 'rgba(18, 24, 34, 0.30)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 3;
    ctx.strokeStyle = '#1d3654';
    ctx.fillStyle = '#1d3654';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-46, 0);
    ctx.lineTo(196, 0);
    ctx.stroke();
    // Delicate open counterweight ring on tail
    ctx.beginPath();
    ctx.arc(-34, 0, 7.2, 0, Math.PI * 2);
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();

    // Center brass collet boss
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#241e19';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = '#c8a258';
    ctx.fill();

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

/**
 * Dynamic `明日快递 · TOMORROW EXPRESS` thermal shipping waybill
 * rendering tomorrow's date in Beijing time (`T+1D`) + Multiply cinnabar `跨日件` postmark
 * + live `已签收 · SIGNED` ink stamp once visitor signs today's slip!
 */
export function createTomorrowWaybillTexture(signed = false): THREE.CanvasTexture {
  const tmw = formatTomorrowDate();
  const cv = document.createElement('canvas');
  cv.width = 768;
  cv.height = 540;
  const ctx = cv.getContext('2d')!;

  // Warm off-white thermal paper base
  ctx.fillStyle = '#ede6d6';
  ctx.fillRect(0, 0, 768, 540);

  ctx.strokeStyle = '#1b1917';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, 732, 504);

  // Header black band
  ctx.fillStyle = '#181614';
  ctx.fillRect(18, 18, 732, 92);
  ctx.fillStyle = '#f2eadc';
  ctx.font = '700 40px Pen, "Noto Serif SC", serif';
  ctx.fillText('明日快递', 42, 78);
  ctx.font = '600 22px "JetBrains Mono", Pen, monospace';
  ctx.fillStyle = '#e0ab60';
  ctx.fillText('TOMORROW EXPRESS · 北京时间 · T+1', 246, 74);

  // Route & LIVE Visitor Tomorrow Date!
  ctx.fillStyle = '#1a1816';
  ctx.font = '700 44px "JetBrains Mono", Pen, monospace';
  ctx.fillText(`ETA ${tmw.display} ${tmw.weekday}`, 42, 178);

  ctx.strokeStyle = '#2d2824';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, 206);
  ctx.lineTo(732, 206);
  ctx.stroke();

  ctx.font = '600 24px "Cormorant Garamond", Pen, "Noto Serif SC", serif';
  ctx.fillStyle = '#2b2622';
  ctx.fillText('收件人：空想阁 · 此刻的你', 42, 256);
  ctx.font = '400 21px "Cormorant Garamond", Pen, "Noto Serif SC", serif';
  ctx.fillStyle = '#4f4840';
  ctx.fillText('寄件地：明天的书房', 42, 298);
  ctx.fillText(signed ? '签收状态：今日份已签收 · 明日零点续递' : '投递规则：每日仅派送一封 · 轻点拆阅', 42, 336);

  // Crisp thermal barcode along bottom
  ctx.fillStyle = '#171513';
  let bx = 44;
  for (let i = 0; i < 62; i++) {
    const bw = i % 5 === 0 ? 7 : i % 2 === 0 ? 4 : 2;
    ctx.fillRect(bx, 380, bw, 88);
    bx += bw + (i % 3 === 0 ? 5 : 3);
    if (bx > 495) break;
  }
  ctx.font = '600 18px "JetBrains Mono", Pen, monospace';
  ctx.fillText(`TMW-${tmw.iso.replaceAll('-', '')}-LJWEN`, 44, 496);

  // Multiply cinnabar red `跨日件` postal stamp
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.translate(612, 412);
  ctx.rotate(-0.16);
  ctx.strokeStyle = '#a62c1c';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#a62c1c';
  ctx.textAlign = 'center';
  ctx.font = '700 32px Pen, "Noto Serif SC", serif';
  ctx.fillText('跨日件', 0, 6);
  ctx.font = '600 15px "JetBrains Mono", Pen, monospace';
  ctx.fillText('T+1D VERIFIED', 0, 34);
  ctx.restore();

  if (signed) {
    // Live physical cinnabar "已签收" stamp synced cleanly in open white zone below divider & above round postmark!
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.translate(604, 266);
    ctx.rotate(-0.10);
    ctx.strokeStyle = '#9c2214';
    ctx.lineWidth = 5.5;
    ctx.strokeRect(-96, -38, 192, 76);
    ctx.lineWidth = 2;
    ctx.strokeRect(-88, -30, 176, 60);
    ctx.fillStyle = '#9c2214';
    ctx.textAlign = 'center';
    ctx.font = '700 32px Pen, "Noto Serif SC", serif';
    ctx.fillText('已签收', 0, 2);
    ctx.font = '700 14px "JetBrains Mono", Pen, monospace';
    ctx.fillText('SIGNED TODAY', 0, 23);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export interface HostOledLiveSnapshot {
  pageIdx: number;
  toggles: readonly boolean[];
  elapsed: number;
  lampOn: boolean;
  soundOn: boolean;
  vinylLabel: string;
  fps: number;
  meterLevel: number;
  meterBins: readonly number[];
}

// A 78 × 30 mm instrument. At the normal seat the texture is roughly halved.
export class HostOledCanvas {
  static readonly pages = ['LINK', 'AUDIO', 'STUDY', 'SWITCHES'] as const;
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 240;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  public render(snap: HostOledLiveSnapshot): void {
    const ctx = this.ctx;
    const W = 640;
    const H = 240;
    const count = HostOledCanvas.pages.length;
    const page = ((snap.pageIdx % count) + count) % count;
    const amber = '#ffca7c', ivory = '#fff2d5', active = '#98e8c1', dim = '#bfab90';
    const print = (str: string, x: number, y: number, size: number, color = ivory, align: CanvasTextAlign = 'left') => {
      ctx.fillStyle = color;
      ctx.font = `600 ${size}px "JetBrains Mono", "Noto Serif SC", monospace`;
      ctx.textAlign = align;
      ctx.fillText(str, x, y);
    };
    ctx.fillStyle = '#05080c';
    ctx.fillRect(0, 0, W, H);
    print(`LJWEN-MINI   /   0${page + 1}  ${HostOledCanvas.pages[page]}`, 18, 38, 26, amber);
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = i === page ? amber : '#594531';
      ctx.fillRect(514 + i * 29, 22, 20, 10);
    }
    ctx.fillStyle = '#705538';
    ctx.fillRect(18, 54, 604, 2);

    if (page === 0) {
      // Illustrate the reading path, never imply that a network probe ran.
      const tracing = snap.toggles[2];
      const phase = (snap.elapsed * .38) % 1;
      ctx.fillStyle = '#85663f';
      ctx.fillRect(96, 139, 448, 4);
      if (tracing) {
        ctx.fillStyle = active;
        ctx.fillRect(90 + phase * 448, 134, 16, 14);
      }
      ['域名解析', '香港主机', '浏览器'].forEach((label, i) => {
        const x = 96 + 224 * i;
        print(label, x, 108, 34, ivory, 'center');
        ctx.fillStyle = tracing && Math.abs(phase * 2 - i) < .24 ? active : amber;
        ctx.beginPath();
        ctx.arc(x, 141, 10, 0, Math.PI * 2);
        ctx.fill();
      });
      print('ljwen.com', 20, 213, 34, amber);
      print(tracing ? '链路演示中' : '演示已暂停', 620, 213, 30, tracing ? active : dim, 'right');
    } else if (page === 1) {
      for (let i = 0; i < 8; i++) {
        const lit = snap.soundOn ? Math.round((snap.meterBins[i] ?? 0) * 12) : 0;
        for (let s = 0; s < 12; s++) {
          ctx.fillStyle = s >= lit ? '#30261f' : s >= 10 ? '#ff8256' : s >= 7 ? ivory : amber;
          ctx.fillRect(20 + i * 48, 179 - s * 10, 36, 7);
        }
      }
      print('LOW', 20, 219, 24, dim);
      print('HIGH', 392, 219, 24, dim, 'right');
      const db = snap.meterLevel > 0 ? Math.round(20 * Math.log10(snap.meterLevel)) : null;
      print(snap.soundOn ? db === null ? '静音' : String(db) : '静音', 515, 140, 56, snap.soundOn ? active : dim, 'center');
      print('RMS dBFS', 515, 191, 27, ivory, 'center');
    } else if (page === 2) {
      print(beijingDate().toISOString().slice(11, 19), 16, 144, 78);
      print('北京时间', 620, 101, 30, amber, 'right');
      print(`${Math.round(snap.fps)} FPS`, 620, 147, 31, active, 'right');
      print(snap.lampOn ? '台灯开' : '台灯关', 20, 212, 32, amber);
      print(snap.soundOn ? '有声' : '静音', 245, 212, 32, dim, 'center');
      print(snap.vinylLabel, 620, 212, 32, ivory, 'right');
    } else {
      ['显示器', '展柜补光', '链路演示'].forEach((label, i) => {
        const x = 110 + i * 210;
        const on = snap.toggles[i];
        print(['MON', 'CAB', 'LINK'][i], x, 96, 26, amber, 'center');
        print(label, x, 146, 36, ivory, 'center');
        print(on ? 'ON' : 'OFF', x, 209, 43, on ? active : dim, 'center');
      });
    }

    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

export class KeyboardOledCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 320;
    this.canvas.height = 128;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  public render(keyCount: number, clockOrTag = beijingTime(), vinylSpinning = false): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#06080d';
    ctx.fillRect(0, 0, 320, 128);
    ctx.strokeStyle = 'rgba(232, 168, 178, 0.42)';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, 308, 116);

    // Top row: Beijing time + subtle connection pip
    ctx.fillStyle = '#f2b8c6';
    ctx.font = '22px Pen, serif';
    ctx.fillText('北京时间', 22, 50);
    ctx.font = '600 32px "JetBrains Mono", Pen, monospace';
    ctx.fillText(clockOrTag, 123, 52);

    ctx.fillStyle = vinylSpinning ? '#f0c478' : '#7bd39a';
    ctx.font = '600 18px "JetBrains Mono", Pen, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(vinylSpinning ? '♪ LP' : '75%', 296, 46);
    ctx.textAlign = 'left';

    // Bottom row: tactile keystroke activity bar + counter
    ctx.fillStyle = '#e8c488';
    ctx.font = '500 22px "JetBrains Mono", Pen, monospace';
    ctx.fillText(keyCount > 0 ? `TAP ${String(keyCount).padStart(3, '0')}` : 'REVERIE', 22, 98);

    const bars = 6;
    for (let i = 0; i < bars; i++) {
      const h = keyCount > 0 ? 10 + ((keyCount * 7 + i * 11) % 24) : 6 + (i % 3) * 4;
      ctx.fillStyle = keyCount > 0 ? '#f2b8c6' : 'rgba(232, 196, 136, 0.35)';
      ctx.fillRect(198 + i * 16, 102 - h, 10, h);
    }
    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}

// Small one-ink engravings above the spindle. Keep the silhouettes legible
// after the desk camera foreshortens the label to about half its height.
function engraveRecord(ctx: CanvasRenderingContext2D, id: string): void {
  ctx.save();
  ctx.translate(256, 111);
  ctx.lineWidth = 5;
  ctx.beginPath();
  if (id === 'things-you-said') {
    // Two voices, in opposite directions.
    for (const direction of [-1, 1]) {
      for (let x = -132; x <= 132; x += 2) {
        const y = direction * 32 * Math.cos(x / 84) * Math.sin(x / 20 + .7);
        if (x === -132) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
  } else if (id === 'daylight') {
    ctx.arc(0, 18, 39, Math.PI, 2 * Math.PI);
    ctx.fill();
    for (let i = 0; i <= 12; i++) {
      const a = i * Math.PI / 12;
      const length = i % 2 ? 65 : 78;
      ctx.moveTo(50 * Math.cos(a), 18 - 50 * Math.sin(a));
      ctx.lineTo(length * Math.cos(a), 18 - length * Math.sin(a));
    }
    ctx.moveTo(-117, 19); ctx.lineTo(117, 19);
    ctx.moveTo(-81, 32); ctx.lineTo(81, 32);
  } else if (id === 'call-of-silence') {
    ctx.moveTo(-132, 24); ctx.lineTo(-59, -14); ctx.lineTo(-26, 4);
    ctx.lineTo(26, -34); ctx.lineTo(104, 24); ctx.lineTo(132, 24);
    ctx.moveTo(-89, 34); ctx.lineTo(78, 34);
    ctx.moveTo(-55, 24); ctx.lineTo(-26, 4);
    ctx.moveTo(26, -34); ctx.lineTo(6, 8); ctx.lineTo(40, -3);
    ctx.moveTo(-42, -36); ctx.arc(-56, -36, 14, 0, Math.PI * 2);
  } else if (id === 'hawkins-1984') {
    for (const sign of [-1, 1]) {
      ctx.moveTo(-131, 0);
      for (const [x, y] of [[-78, 12], [-59, 33], [-26, 22], [0, 49], [32, 13], [61, 25], [86, 7], [131, 0]]) {
        ctx.lineTo(x, y * sign);
      }
    }
    ctx.moveTo(-131, 0); ctx.lineTo(131, 0);
  } else {
    ctx.moveTo(-110, 0); ctx.lineTo(110, 0);
  }
  ctx.stroke();
  ctx.restore();
}

export function createVinylLabelTexture(track: VinylTrackManifestItem): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext('2d')!;

  ctx.fillStyle = track.labelColor;
  ctx.fillRect(0, 0, 512, 512);

  // Centre label: an oversized side letter is also a revolution marker.
  ctx.strokeStyle = track.labelAccent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(256, 256, 239, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(256, 256, 230, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = track.labelAccent;
  ctx.textAlign = 'center';
  engraveRecord(ctx, track.id);

  // The spindle projects across the far half of the label at the listening angle.
  // Put the name on the near edge, where there is more room for the letterforms.
  ctx.fillStyle = '#f6efe2';
  ctx.font = '600 61px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(track.title, 256, 377, 350);
  ctx.font = '700 103px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(track.side.slice(-1), 111, 286);
  ctx.font = '600 40px Pen, serif';
  ctx.fillText('33⅓', 391, 262);
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('RPM', 391, 291);

  ctx.fillStyle = track.labelAccent;
  ctx.font = '500 24px "JetBrains Mono", Pen, monospace';
  ctx.fillText(track.duration ? `${track.channels === 1 ? 'MONO' : 'STEREO'}  /  ${track.duration}` : 'L J W E N', 256, 431);

  // Center spindle hole
  ctx.fillStyle = '#12100e';
  ctx.beginPath();
  ctx.arc(256, 256, 24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Combined double-page spread texture for the V8 Felix-tier curved open journal!
 */
export function createJournalSpreadTexture(spreadIndex: number): THREE.CanvasTexture {
  return journal(THREE, JOURNAL_SPREADS[spreadIndex % JOURNAL_SPREADS.length]);
}

/**
 * Live 512x512 kraft sticky note texture painted directly onto the 3D `Lamp_StickyNote` mesh!
 * Hovering / clicking directly on any line of the 3D sticky note updates the red pen checkmark & strikethrough!
 */
export function createStickyNoteTexture(
  todos: readonly StickyTodoItem[],
  hoveredIdx = -1,
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext('2d')!;

  ctx.fillStyle = '#e2cc8c';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#d4ba74';
  ctx.fillRect(0, 0, 512, 42);

  for (let i = 0; i < 420; i++) {
    const x = (i * 97) % 512;
    const y = (i * 151) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(120, 92, 44, 0.08)' : 'rgba(255, 248, 224, 0.10)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = '#7e2214';
  ctx.font = '600 46px "Cormorant Garamond", serif';
  ctx.fillText('TODAY', 42, 102);

  ctx.strokeStyle = '#9a7e4a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, 124);
  ctx.lineTo(470, 124);
  ctx.stroke();

  let y = 192;
  todos.forEach((item, idx) => {
    if (idx === hoveredIdx) {
      ctx.fillStyle = 'rgba(142, 34, 20, 0.09)';
      ctx.fillRect(32, y - 40, 448, 56);
    }

    ctx.fillStyle = item.done ? '#4d4131' : '#181410';
    ctx.font = '600 36px "Cormorant Garamond", Pen, serif';
    ctx.fillText(`· ${item.text}`, 44, y);

    if (item.done) {
      const tw = ctx.measureText(`· ${item.text}`).width;
      ctx.strokeStyle = 'rgba(138, 36, 20, 0.68)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(70, y - 10);
      ctx.lineTo(44 + tw + 6, y - 12);
      ctx.stroke();

      ctx.strokeStyle = '#8e2214';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(392, y - 12);
      ctx.lineTo(408, y + 6);
      ctx.lineTo(442, y - 34);
      ctx.stroke();
    } else if (idx === hoveredIdx) {
      ctx.strokeStyle = 'rgba(142, 34, 20, 0.36)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(398, y - 28, 30, 30);
    }
    y += 74;
  });

  const doneCount = todos.filter((t) => t.done).length;
  ctx.fillStyle = '#6c5a3f';
  ctx.font = '500 25px "JetBrains Mono", Pen, monospace';
  ctx.fillText(doneCount === todos.length ? 'ALL SET · 4F' : `${doneCount} / ${todos.length} DONE`, 42, 466);

  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Diegetic 1024x1320 Classical Cotton-Paper Correspondence Reply Card painted DIRECTLY onto
 * the 3D `Folio_TopSheet` mesh on the right side of the desk (ZERO 2D floating modal card!).
 * UV hit-zones allow clicking directly on `me@ljwen.com` to copy or `github.com/Luo1208` to open!
 */
export function createCorrespondenceFolioTexture(
  copied = false,
  hoveredZone: 'email' | 'github' | null = null,
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 1320;
  const ctx = cv.getContext('2d')!;

  letter(ctx, SITE_INFO.email, copied, hoveredZone);
          // Cinnabar red round stamp in bottom right (V14 fix: text strictly fits inside inner red circle!)
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.translate(812, 1110);
  ctx.rotate(-0.12);
  ctx.strokeStyle = '#9e2b1b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#9e2b1b';
  ctx.textAlign = 'center';
  ctx.font = '700 32px Pen, "Noto Serif SC", serif';
  ctx.fillText('空想阁', 0, 4);
  ctx.font = '600 11.5px "JetBrains Mono", Pen, monospace';
  ctx.fillText('LJWEN · REVERIE', 0, 30);
  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
