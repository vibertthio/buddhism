import * as THREE from 'three';

// Both registers derive from Sōtatsu's Dragons and Clouds, Freer F1905.229–230.
// Load once so an on-demand render also has the picture on its first frame.
const image = new Image();
image.src = new URL('./assets/dragons.webp', import.meta.url).href;
await image.decode();

export function dragonCeilingTexture() {
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
