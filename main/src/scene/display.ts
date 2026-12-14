import * as THREE from 'three';
import { drawMeridian } from '../components/screenPrint';

export type MonitorPowerState = 'off' | 'booting' | 'on' | 'shutting-down';
export type DesktopAppId = 'now' | 'profile' | 'works' | 'notes' | 'cabinet';
export interface DesktopPreviewSnapshot {
  image?: HTMLCanvasElement;
  clock?: { x: number; y: number; width: number; font: string };
}

const ease = (n: number) => {
  const t = Math.min(1,Math.max(0,n));
  return t*t*(3-2*t);
};

export class MonitorCanvasRenderer {
  readonly canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly trace = document.createElement('canvas');
  private readonly lastFrame = document.createElement('canvas');
  private dark = false;

  constructor(maxAnisotropy: number) {
    this.canvas.width = this.lastFrame.width = 1280;
    this.canvas.height = this.lastFrame.height = 800;
    this.trace.width = 720;
    this.trace.height = 400;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = Math.min(8,maxAnisotropy);
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.renderOff();
  }

  private glass() {
    const c = this.ctx;
    const g = c.createLinearGradient(0,0,680,860);
    g.addColorStop(0,'#172638');
    g.addColorStop(.38,'#0a111b');
    g.addColorStop(1,'#030508');
    c.fillStyle = g;
    c.fillRect(0,0,1280,800);
  }

  renderOff() {
    if (this.dark) return;
    this.dark = true;
    this.glass();
    this.texture.needsUpdate = true;
  }

  render(clock: string, brightness: number, snapshot: DesktopPreviewSnapshot) {
    this.dark = false;
    const c = this.ctx;
    if (snapshot.image) c.drawImage(snapshot.image,0,0);
    else this.glass();
    if (snapshot.clock) {
      const { x,y,width,font } = snapshot.clock;
      c.fillStyle = '#172e39';
      c.font = font;
      c.textBaseline = 'middle';
      c.fillText(`北京时间 ${clock.slice(0,5)}`,x,y,width);
    }
    if (brightness < 1) {
      c.fillStyle = `rgba(0,0,0,${1-brightness})`;
      c.fillRect(0,0,1280,800);
    }
    this.texture.needsUpdate = true;
  }

  renderBoot(t: number, wake: boolean, clock: string, brightness: number, snapshot: DesktopPreviewSnapshot) {
    const c = this.ctx;
    const reveal = wake ? ease(t) : ease((t-.55)/.45);
    this.render(clock,brightness,snapshot);
    c.save();
    c.globalAlpha = 1-reveal;
    this.glass();
    if (!wake) {
      drawMeridian(this.trace, ease(t/.67), true);
      c.globalAlpha *= ease(t/.18);
      c.translate(640-225*reveal,400-178*reveal);
      const scale = .88-.25*reveal;
      c.scale(scale,scale);
      c.drawImage(this.trace,-360,-200);
    }
    c.restore();
  }

  captureShutdownSnapshot() {
    this.lastFrame.getContext('2d')!.drawImage(this.canvas,0,0);
  }

  renderShutdown(t: number, reduced: boolean) {
    const c = this.ctx;
    this.glass();
    c.save();
    // The sheet loses its backlight from the far corner toward the power switch.
    c.globalAlpha = 1-ease(t/.88);
    c.drawImage(this.lastFrame,0,0);
    if (!reduced) {
      c.globalAlpha = 1;
      const x = 2550*ease(t)-950;
      const edge = c.createLinearGradient(x,0,x+800,260);
      edge.addColorStop(0,'#080e18');
      edge.addColorStop(.69,'rgba(9,16,26,.78)');
      edge.addColorStop(1,'rgba(9,16,26,0)');
      c.fillStyle = edge;
      c.fillRect(0,0,1280,800);
      c.globalAlpha = ease(t/.3)*(1-ease((t-.65)/.35));
      const point = c.createRadialGradient(1204,800,0,1204,800,96);
      point.addColorStop(0,'#edbb79');
      point.addColorStop(.18,'#ae663b80');
      point.addColorStop(1,'#ae663b00');
      c.fillStyle = point;
      c.fillRect(1100,700,180,100);
    }
    c.restore();
    this.texture.needsUpdate = true;
  }

  dispose() { this.texture.dispose(); }
}
