import * as THREE from 'three';
import type { PBRTextureSet } from './MaterialLibrary';

/**
 * Real photo-scanned surfaces (Poly Haven, CC0; list in public/assets/scans/CREDITS.md).
 * The drawn textures show first, so the game starts at once and still works offline.
 * Each scan then takes the place of its drawn texture. File "x" is color, "x_n" normal,
 * "x_a" holds occlusion in red and roughness in green, the channels three.js reads.
 */
const BASE = `${import.meta.env.BASE_URL}assets/scans/`;

async function load(file: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = `${BASE}${file}.webp`;
  await img.decode();
  return img;
}

/** Draws at the size the graphics tier allows, so phones keep their memory. */
function paint(canvas: HTMLCanvasElement, img: HTMLImageElement, size: number) {
  canvas.width = canvas.height = size;
  canvas.getContext('2d')!.drawImage(img, 0, 0, size, size);
}

const trio = (name: string) => Promise.all([load(name), load(`${name}_n`), load(`${name}_a`)]);

/** Repaints a drawn set in place, so every material that already uses it changes too. */
export async function dressSet(set: PBRTextureSet, name: string, size: number): Promise<void> {
  try {
    const [color, normal, arm] = await trio(name);
    for (const [tex, img] of [[set.map, color], [set.normalMap, normal], [set.roughnessMap, arm], [set.aoMap, arm]] as const) {
      tex.dispose(); // the size can change
      paint(tex.image as HTMLCanvasElement, img, size);
      tex.needsUpdate = true;
    }
  } catch {
    /* no network: the drawn set stays */
  }
}

function texture(img: HTMLImageElement, size: number, color: boolean, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  paint(canvas, img, size);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

/** One color scan for a shader slot. The slot keeps its first texture until the scan is in. */
export async function fillSlot(slot: { value: THREE.Texture }, name: string, size: number, anisotropy: number): Promise<void> {
  try {
    slot.value = texture(await load(name), size, true, anisotropy);
  } catch {
    /* no network */
  }
}

/** Gives one material its own scan: color, relief and roughness. */
export async function dressMaterial(
  mat: THREE.MeshStandardMaterial,
  name: string,
  size: number,
  anisotropy: number,
  opts: { normal?: number; repeat?: [number, number] } = {}
): Promise<void> {
  try {
    const [color, normal, arm] = await trio(name);
    const made = [texture(color, size, true, anisotropy), texture(normal, size, false, anisotropy), texture(arm, size, false, anisotropy)];
    if (opts.repeat) for (const t of made) t.repeat.set(...opts.repeat);
    [mat.map, mat.normalMap, mat.roughnessMap] = made;
    mat.normalScale.setScalar(opts.normal ?? 1);
    mat.bumpMap = null;
    mat.roughness = 1;
    mat.needsUpdate = true;
  } catch {
    /* no network */
  }
}

/** A plain data scan at its own size, or null when there is no network. */
export async function loadScan(name: string): Promise<THREE.Texture | null> {
  try {
    const t = new THREE.Texture(await load(name));
    t.needsUpdate = true;
    return t;
  } catch {
    return null;
  }
}
