import type { Mesh, Vector2 } from 'three';

// Match hero_desk_props.py's six-row, 16-unit texture atlas. Each key's
// skirt and top share one UV cell, even in the quantized, merged GLB mesh.
const starts = [
  [0,1.25,2.25,3.25,4.25,5.5,6.5,7.5,8.5,9.75,10.75,11.75],
  [0,1,2,3,4,5,6,7,8,9,10,11,12,13,15],
  [0,1.5,2.5,3.5,4.5,5.5,6.5,7.5,8.5,9.5,10.5,11.5,12.5,13.5,15],
  [0,1.75,2.75,3.75,4.75,5.75,6.75,7.75,8.75,9.75,10.75,11.75,12.75,15],
  [0,2.25,3.25,4.25,5.25,6.25,7.25,8.25,9.25,10.25,11.25,12.25,14,15],
  [0,1.25,2.5,3.75,10,11,12,13,14,15],
];
const keyCodes = [
  [],
  ['Backquote', ...Array.from('1234567890', n => `Digit${n}`), 'Minus', 'Equal'],
  ['Tab', ...Array.from('QWERTYUIOP', l => `Key${l}`), 'BracketLeft', 'BracketRight', 'Backslash'],
  ['CapsLock', ...Array.from('ASDFGHJKL', l => `Key${l}`), 'Semicolon', 'Quote'],
  ['ShiftLeft', ...Array.from('ZXCVBNM', l => `Key${l}`), 'Comma', 'Period', 'Slash'],
  ['ControlLeft', 'MetaLeft', 'AltLeft', 'Space'],
];
function cell(u: number, v: number) {
  const row = Math.min(5, Math.floor(v * 6));
  return row * 16 + starts[row].filter(x => x <= u * 16).length - 1;
}

export function keycaps(mesh: Mesh) {
  const { uv, position } = mesh.geometry.attributes;
  const keys = new Map<number, { i: number; y: number }[]>();
  for (let i = 0; i < position.count; i++) {
    const k = cell(uv.getX(i), uv.getY(i));
    if (!keys.has(k)) keys.set(k, []);
    keys.get(k)!.push({ i, y: position.getY(i) });
  }
  const travel = .0034 / mesh.scale.y;
  const moving = new Map<number, number>();
  return {
    tap(input: string | Vector2) {
      if (typeof input !== 'string') moving.set(cell(input.x, input.y), 0);
      else {
        const row = keyCodes.findIndex(r => r.includes(input));
        if (row >= 0) moving.set(row * 16 + keyCodes[row].indexOf(input), 0);
      }
    },
    update(dt: number) {
      if (!moving.size) return;
      for (const [key, elapsed] of moving) {
        const t = Math.min(1, elapsed / .14);
        const dip = travel * (1 - t) ** 2;
        for (const { i, y } of keys.get(key) ?? []) position.setY(i, y - dip);
        if (t === 1) moving.delete(key);
        else moving.set(key, elapsed + dt);
      }
      position.needsUpdate = true;
    },
  };
}
