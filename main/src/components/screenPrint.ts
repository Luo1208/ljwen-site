// A copperplate globe. The red path doubles as the trace on first power-up.
export function drawMeridian(canvas: HTMLCanvasElement, phase = 1, night = false) {
  const c = canvas.getContext('2d')!;
  c.save();
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.translate(360, 200);
  const ink = night ? '#f9d797' : '#173747';
  c.strokeStyle = c.fillStyle = ink;
  function oval(rx: number, ry: number, angle = 0, width = 1.4, amount = 1) {
    c.lineWidth = width;
    c.beginPath();
    c.ellipse(0, 0, rx, ry, angle, -Math.PI, Math.PI * (amount * 2 - 1));
    c.stroke();
  }
  c.globalAlpha = phase;
  oval(163, 163);
  oval(170, 170, 0, 2);
  c.save();
  c.rotate(.37);
  for (let a = 0; a < 180; a++) {
    c.rotate(Math.PI / 90);
    c.fillRect(-.7, -170, 1.4, a % 5 === 0 ? -10 : -4);
  }
  c.fillRect(-1, -196, 2, 392);
  oval(137, 137, 0, 3);
  for (let i = 1; i <= 6; i++) {
    oval(137 * Math.sin(i * Math.PI / 14), 137, 0, 1.2);
    for (const sign of [-1, 1]) {
      c.save();
      c.translate(0, sign * 137 * Math.sin(i * Math.PI / 14));
      oval(Math.max(.1, 137 * Math.cos(i * Math.PI / 14)), .55, 0, 1);
      c.restore();
    }
  }
  c.clip(new Path2D('M-137 0a137 137 0 1 0 274 0a137 137 0 1 0 -274 0'));
  for (let y = -137; y < 137; y += 3.4) {
    const w = Math.sqrt(137 ** 2 - y * y);
    c.fillRect(-w, y, w * .49 + Math.max(0, y) * .5, 1.55);
  }
  c.restore();
  for (const [x, y, r] of [[-283, -49, 7], [274, 60, 5], [-206, 84, 4], [202, -100, 9], [249, -72, 3], [-218, -76, 3]]) {
    c.beginPath();
    c.moveTo(x - r, y); c.lineTo(x, y - r * 1.6); c.lineTo(x + r, y); c.lineTo(x, y + r * 1.6); c.fill();
  }
  c.rotate(-.245);
  c.strokeStyle = c.fillStyle = night ? '#ffebb5' : '#a23c22';
  c.globalAlpha = 1;
  oval(344, 60, 0, 3, phase);
  const angle = Math.PI * (2 * phase - 1);
  c.beginPath();
  c.arc(344 * Math.cos(angle), 60 * Math.sin(angle), night ? 8 : 6, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

// Bespoke copperplate schematics for Works & Essays on the 3D desk monitor.
// Drawn on <canvas> so photographScreen() prints them cleanly onto the 3D glass too.
export function drawWorkPlate(canvas: HTMLCanvasElement, slug: string) {
  const c = canvas.getContext('2d')!;
  const W = canvas.width, H = canvas.height;
  const ink = '#173747';
  const red = '#a23c22';
  const rule = '#a89a82';
  c.save();
  c.clearRect(0, 0, W, H);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  if (slug === 'rain-glass-sandbox') {
    // French window frame + diagonal rain + refractive droplets
    c.strokeStyle = ink;
    c.lineWidth = 2;
    c.strokeRect(180, 34, 360, 212);
    c.beginPath();
    c.moveTo(360, 34); c.lineTo(360, 246);
    c.moveTo(180, 140); c.lineTo(540, 140);
    c.stroke();
    // Slanted rain streaks
    c.strokeStyle = rule;
    c.lineWidth = 1.1;
    for (let i = 0; i < 18; i++) {
      const x = 198 + (i * 19) % 330;
      const y = 46 + ((i * 47) % 150);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 12, y + 36); c.stroke();
    }
    // Refractive water beads with vermilion glints
    const drops: [number, number, number][] = [[258, 92, 18], [322, 168, 12], [430, 108, 22], [472, 188, 14], [286, 206, 9]];
    for (const [x, y, r] of drops) {
      c.strokeStyle = ink;
      c.lineWidth = 1.8;
      c.beginPath(); c.ellipse(x, y, r * 0.88, r * 1.12, 0, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = red;
      c.lineWidth = 2.2;
      c.beginPath(); c.arc(x - r * 0.18, y - r * 0.18, r * 0.48, Math.PI * 1.05, Math.PI * 1.65); c.stroke();
    }
  } else if (slug === 'oklch-clreq-microscope') {
    // Left: OKLCH chromatic wheel; Right: CLREQ measure ruler & stepped chips
    c.save();
    c.translate(225, 140);
    c.strokeStyle = ink;
    c.lineWidth = 1.5;
    for (const r of [84, 62, 38]) { c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke(); }
    for (let a = 0; a < 12; a++) {
      const rad = (a * Math.PI) / 6;
      c.strokeStyle = rule;
      c.beginPath(); c.moveTo(Math.cos(rad) * 38, Math.sin(rad) * 38); c.lineTo(Math.cos(rad) * 84, Math.sin(rad) * 84); c.stroke();
    }
    c.strokeStyle = red; c.fillStyle = red; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(54, -46); c.stroke();
    c.beginPath(); c.arc(54, -46, 6.5, 0, Math.PI * 2); c.fill();
    c.restore();

    // Right: stepped perceptual lightness ladder + typography lines
    for (let i = 0; i < 6; i++) {
      const x = 368 + i * 44;
      c.fillStyle = i === 1 ? red : ink;
      c.globalAlpha = 0.2 + i * 0.14;
      c.fillRect(x, 66, 34, 48);
      c.globalAlpha = 1;
      c.strokeStyle = ink;
      c.lineWidth = 1.2;
      c.strokeRect(x, 66, 34, 48);
    }
    c.strokeStyle = ink; c.lineWidth = 1.6;
    for (let row = 0; row < 4; row++) {
      const y = 146 + row * 22;
      c.beginPath(); c.moveTo(368, y); c.lineTo(row === 3 ? 542 : 624, y); c.stroke();
    }
    c.strokeStyle = red; c.lineWidth = 2;
    c.beginPath(); c.moveTo(474, 138); c.lineTo(474, 224); c.stroke();
  } else if (slug === 'zero-entry-topology') {
    // 3 stations + failover arc + DMARC drop-shield
    const nodes: [number, number, string][] = [[155, 118, 'CLIENT'], [360, 118, 'EDGE / MX'], [565, 118, 'HK · H2']];
    c.strokeStyle = ink; c.lineWidth = 2;
    c.beginPath(); c.moveTo(195, 118); c.lineTo(318, 118); c.moveTo(402, 118); c.lineTo(525, 118); c.stroke();
    // Red TCP packet pulse + dashed standby arc
    c.strokeStyle = red; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(212, 108); c.lineTo(302, 108); c.stroke();
    c.fillStyle = red;
    c.beginPath(); c.arc(302, 108, 5.5, 0, Math.PI * 2); c.fill();
    c.setLineDash([6, 6]);
    c.strokeStyle = rule; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(360, 152); c.quadraticCurveTo(462, 228, 565, 198); c.stroke();
    c.setLineDash([]);
    for (const [x, y, label] of nodes) {
      c.fillStyle = '#f1ebdc';
      c.strokeStyle = ink; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, 34, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = ink; c.font = '600 13px "JetBrains Mono", monospace'; c.textAlign = 'center';
      c.fillText(label, x, y + 5);
    }
    // Shield at bottom center
    c.strokeStyle = red; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(360, 154); c.lineTo(360, 186); c.stroke();
    c.beginPath(); c.arc(360, 206, 16, 0, Math.PI * 2); c.stroke();
  } else if (slug === 'rainy-soundscape-mixer') {
    // Biquad LPF curve + log grid + spectrum bars
    c.strokeStyle = rule; c.lineWidth = 1.1;
    for (let i = 0; i < 6; i++) {
      const x = 92 + i * 108;
      c.beginPath(); c.moveTo(x, 42); c.lineTo(x, 226); c.stroke();
    }
    // Spectrum ticks
    c.fillStyle = ink;
    c.globalAlpha = 0.25;
    for (let i = 0; i < 28; i++) {
      const h = 24 + Math.sin(i * 0.45 + 1.2) * 32 + (i < 16 ? 48 : 8);
      c.fillRect(98 + i * 19, 224 - h, 11, h);
    }
    c.globalAlpha = 1;
    // Transfer roll-off curve
    c.strokeStyle = red; c.lineWidth = 3;
    c.beginPath();
    c.moveTo(92, 86);
    c.bezierCurveTo(280, 86, 368, 88, 434, 134);
    c.lineTo(628, 224);
    c.stroke();
    // Cutoff cursor
    c.strokeStyle = ink; c.lineWidth = 1.8; c.setLineDash([5, 4]);
    c.beginPath(); c.moveTo(412, 42); c.lineTo(412, 226); c.stroke();
    c.setLineDash([]);
    c.fillStyle = red;
    c.beginPath(); c.arc(412, 122, 6.5, 0, Math.PI * 2); c.fill();
  } else {
    // Half-marathon: stadium oval + pace curves + 346m caliper
    c.strokeStyle = ink; c.lineWidth = 1.8;
    c.beginPath(); c.roundRect(110, 56, 500, 152, 76); c.stroke();
    c.strokeStyle = rule; c.lineWidth = 1.2;
    c.beginPath(); c.roundRect(128, 74, 464, 116, 58); c.stroke();
    // Ghost line vs strategy curve inside track
    c.strokeStyle = rule; c.setLineDash([6, 5]); c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(176, 132); c.lineTo(546, 132); c.stroke();
    c.setLineDash([]);
    c.strokeStyle = ink; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(176, 146); c.bezierCurveTo(290, 144, 410, 124, 546, 112); c.stroke();
    // Two runner dots + vermilion 346m arc
    c.fillStyle = ink;
    c.beginPath(); c.arc(482, 56, 7, 0, Math.PI * 2); c.fill();
    c.fillStyle = red;
    c.beginPath(); c.arc(544, 62, 7.5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = red; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(490, 56); c.lineTo(536, 61); c.stroke();
  }
  c.restore();
}

export function drawNotePlate(canvas: HTMLCanvasElement, slug: string) {
  const c = canvas.getContext('2d')!;
  const W = canvas.width, H = canvas.height;
  const ink = '#173747';
  const red = '#a23c22';
  const rule = '#a89a82';
  c.save();
  c.clearRect(0, 0, W, H);
  c.lineCap = 'round';
  c.lineJoin = 'round';

  if (slug === 'building-3d-rainy-study-with-ai') {
    // Lamp cone + architectural camera frustum (35 deg constant)
    c.strokeStyle = ink; c.lineWidth = 2;
    c.beginPath(); c.moveTo(180, 224); c.lineTo(540, 224); c.stroke();
    // Shade & cone hatching
    c.beginPath(); c.moveTo(222, 68); c.lineTo(278, 68); c.lineTo(304, 122); c.lineTo(196, 122); c.closePath(); c.stroke();
    c.strokeStyle = rule; c.lineWidth = 1.1;
    for (let i = 0; i < 8; i++) {
      c.beginPath(); c.moveTo(206 + i * 12, 124); c.lineTo(164 + i * 24, 222); c.stroke();
    }
    // Constant 35 deg camera frustum arc on right
    c.strokeStyle = red; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(516, 184); c.lineTo(372, 108); c.moveTo(516, 184); c.lineTo(372, 206); c.stroke();
    c.beginPath(); c.arc(516, 184, 72, Math.PI * 0.94, Math.PI * 1.16); c.stroke();
    c.fillStyle = red; c.beginPath(); c.arc(516, 184, 6, 0, Math.PI * 2); c.fill();
  } else if (slug === 'knowledge-base-hard-foundation') {
    // Immutable raw foundation slab + linked wiki constellation
    c.strokeStyle = ink; c.lineWidth = 2;
    c.strokeRect(184, 192, 352, 34);
    for (let x = 200; x < 528; x += 18) {
      c.strokeStyle = rule; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x, 192); c.lineTo(x - 10, 226); c.stroke();
    }
    const pts: [number, number][] = [[230, 124], [360, 74], [492, 122], [312, 148], [424, 146]];
    c.strokeStyle = ink; c.lineWidth = 1.5;
    for (const [a, b] of [[0, 1], [1, 2], [0, 3], [3, 1], [1, 4], [4, 2], [3, 4]]) {
      c.beginPath(); c.moveTo(pts[a][0], pts[a][1]); c.lineTo(pts[b][0], pts[b][1]); c.stroke();
    }
    c.strokeStyle = red; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(312, 148); c.lineTo(312, 192); c.moveTo(424, 146); c.lineTo(424, 192); c.stroke();
    pts.forEach(([x, y], i) => {
      c.fillStyle = i === 1 ? red : '#f1ebdc';
      c.strokeStyle = i === 1 ? red : ink;
      c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, i === 1 ? 11 : 8, 0, Math.PI * 2); c.fill(); c.stroke();
    });
  } else if (slug === 'domain-and-caddy-self-hosting') {
    // Cartographic island contours + beacon + straight H2 sea lane
    c.strokeStyle = ink; c.lineWidth = 1.8;
    for (const [rx, ry] of [[116, 48], [82, 33], [46, 18]]) {
      c.beginPath(); c.ellipse(478, 162, rx, ry, -0.08, 0, Math.PI * 2); c.stroke();
    }
    // Lighthouse beacon on island
    c.strokeStyle = ink; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(478, 152); c.lineTo(478, 86); c.stroke();
    c.strokeStyle = red; c.lineWidth = 2;
    c.beginPath(); c.arc(478, 82, 16, -0.4, Math.PI + 0.4, true); c.stroke();
    c.beginPath(); c.arc(478, 82, 28, -0.3, Math.PI + 0.3, true); c.stroke();
    // Clean H2 route arriving from left
    c.strokeStyle = red; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(112, 146); c.quadraticCurveTo(250, 98, 362, 156); c.stroke();
    c.fillStyle = red; c.beginPath(); c.arc(112, 146, 6, 0, Math.PI * 2); c.fill();
  } else if (slug === 'invisible-details-of-feel') {
    // Smooth continuous spring impulse vs jagged interrupted easing
    c.strokeStyle = rule; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(88, 144); c.lineTo(632, 144); c.stroke();
    // Broken easing curve (dashed)
    c.strokeStyle = ink; c.lineWidth = 1.6; c.setLineDash([5, 5]);
    c.beginPath(); c.moveTo(100, 206); c.lineTo(270, 86); c.lineTo(274, 182); c.lineTo(490, 96); c.stroke();
    c.setLineDash([]);
    // Smooth critically damped spring curve in vermilion
    c.strokeStyle = red; c.lineWidth = 3;
    c.beginPath();
    c.moveTo(100, 206);
    c.bezierCurveTo(210, 62, 286, 72, 342, 158);
    c.bezierCurveTo(400, 224, 476, 128, 616, 144);
    c.stroke();
    c.fillStyle = red; c.beginPath(); c.arc(342, 158, 6.5, 0, Math.PI * 2); c.fill();
  } else {
    // Statistical bell curve (slop mean) vs off-axis compass rose (authored visual world)
    c.strokeStyle = rule; c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(86, 212);
    c.bezierCurveTo(186, 212, 218, 68, 286, 68);
    c.bezierCurveTo(354, 68, 386, 212, 486, 212);
    c.stroke();
    // Cross hatch the statistical average hump
    c.strokeStyle = ink; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(286, 68); c.lineTo(286, 212); c.stroke();
    // Vermilion compass needle escaping far right
    c.save();
    c.translate(546, 124);
    c.strokeStyle = ink; c.lineWidth = 1.8;
    c.beginPath(); c.arc(0, 0, 56, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = red; c.fillStyle = red; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(-26, 26); c.lineTo(36, -36); c.stroke();
    c.beginPath(); c.moveTo(36, -36); c.lineTo(14, -30); c.lineTo(30, -14); c.closePath(); c.fill();
    c.restore();
  }
  c.restore();
}

// Reuse the browser's actual line breaks and positions, never a second set of copy.
// Captured on content/layout changes only, not in the room's animation loop.
export function photographScreen(root: HTMLElement) {
  const image = document.createElement('canvas');
  image.width = 1280;
  image.height = 800;
  const ctx = image.getContext('2d')!;
  const box = root.getBoundingClientRect();
  ctx.scale(image.width / box.width, image.height / box.height);
  ctx.translate(-box.x, -box.y);
  ctx.fillStyle = getComputedStyle(root).backgroundColor;
  ctx.fillRect(box.x, box.y, box.width, box.height);
  const range = document.createRange();
  let clock: { x: number; y: number; width: number; font: string } | undefined;
  function paint(node: Element) {
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      // A contents wrapper has no box, but its children still occupy the glass.
      if (getComputedStyle(node).display === 'contents') {
        for (const child of node.children) paint(child);
      }
      return;
    }
    if (rect.bottom < box.top || rect.top > box.bottom) return;
    if (node instanceof HTMLCanvasElement) {
      const scale = Math.min(rect.width / node.width, rect.height / node.height);
      const w = node.width * scale, h = node.height * scale;
      ctx.drawImage(node, rect.x + (rect.width - w) / 2, rect.y + (rect.height - h) / 2, w, h);
      return;
    }
    if (node instanceof HTMLImageElement && node.naturalWidth) {
      ctx.drawImage(node, rect.x, rect.y, rect.width, rect.height);
      return;
    }
    const style = getComputedStyle(node);
    if (node instanceof SVGSVGElement) {
      ctx.save();
      ctx.translate(rect.x, rect.y);
      ctx.scale(rect.width / node.viewBox.baseVal.width, rect.height / node.viewBox.baseVal.height);
      ctx.strokeStyle = style.color;
      ctx.lineWidth = 2;
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const part of node.children) {
        if (part instanceof SVGPathElement) ctx.stroke(new Path2D(part.getAttribute('d')!));
        else if (part instanceof SVGCircleElement) {
          ctx.beginPath();
          ctx.arc(part.cx.baseVal.value, part.cy.baseVal.value, part.r.baseVal.value, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      return;
    }
    ctx.save();
    if (style.overflowY === 'auto' || style.overflowY === 'hidden') {
      ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.width, rect.height); ctx.clip();
    }
    if (style.borderBottomWidth !== '0px') {
      ctx.fillStyle = style.borderBottomColor;
      ctx.fillRect(rect.x, rect.bottom - 1, rect.width, 1);
    }
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.fillStyle = style.color;
    ctx.textBaseline = 'middle';
    if (node instanceof HTMLTimeElement) {
      clock = {
        x: (rect.x - box.x) * image.width / box.width,
        y: (rect.y + rect.height / 2 - box.y) * image.height / box.height,
        width: rect.width * image.width / box.width,
        font: `${parseFloat(style.fontSize) * image.height / box.height}px ${style.fontFamily}`,
      };
    }
    for (const child of node.childNodes) {
      if (child instanceof Element) paint(child);
      else if (child instanceof Text && child.data.trim() && node.tagName !== 'TIME') {
        range.selectNodeContents(child);
        const lines = range.getClientRects();
        if (lines.length === 1) {
          ctx.fillText(child.data, lines[0].x, lines[0].y + lines[0].height / 2);
        } else {
          let i = 0;
          for (const ch of child.data) {
            range.setStart(child, i); i += ch.length; range.setEnd(child, i);
            const r = range.getBoundingClientRect();
            ctx.fillText(ch, r.x, r.y + r.height / 2);
          }
        }
      }
    }
    ctx.restore();
  }
  paint(root);
  return { image, clock };
}
