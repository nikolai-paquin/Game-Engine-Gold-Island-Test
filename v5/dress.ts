// The walker's clothes: Natural Textures' own materials (its createMaterial on its presets), the one place on the
// island where that engine's live materials fit as they are: they are made for one object seen close, in the
// object's own space. (The ground cannot wear them: see MISSING.md.)
import type * as THREE from 'three/webgpu';
import { createMaterial } from '@natural-textures/core';
import '@natural-textures/core/all';
import felt from '@natural-textures/materials/fabric/felt/preset.json';
import suede from '@natural-textures/materials/leather/suede/preset.json';

type Preset = Parameters<typeof createMaterial>[0];
const tinted = (preset: unknown, color: string, more: Record<string, unknown> = {}) => { const p = structuredClone(preset) as { surface: Record<string, unknown>; structure?: Record<string, unknown> }; p.surface.color = color; Object.assign(p.structure ?? {}, more); return p as unknown as Preset; };

export function dressFigure(figure: THREE.Group) {
  const cloak = createMaterial(tinted(felt, '#4a3a2c')), boots = createMaterial(tinted(suede, '#2a221c'));
  let worn = 0;
  figure.traverse((o) => {
    const mesh = o as THREE.Mesh, was = mesh.material as THREE.MeshStandardMaterial | undefined;
    if (!mesh.isMesh || !was?.color) return;
    const hex = was.color.getHex();
    if (hex === 0x4a3a2c) { mesh.material = cloak; worn++; } else if (hex === 0x24201c) { mesh.material = boots; worn++; }
  });
  return worn;
}
