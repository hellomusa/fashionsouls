/* Tincture — 3D fitting room.
 *
 * There are no 3D models of the games' armour, so each piece is reconstructed
 * from its icon:
 *   1. Cut the item out of its icon (dropping the baked-in drop shadow).
 *   2. Measure each pixel's distance to the silhouette edge and "inflate" the
 *      silhouette into a rounded solid, thick in the middle and thin at the rims.
 *   3. Add fine relief from the icon's own shading (high-pass luminance).
 *   4. Wrap the icon back onto the surface, with roughness/metalness guessed
 *      from colour (bright, unsaturated pixels read as polished metal).
 * The pieces are then dressed on a mannequin on a display plinth.
 */
import * as THREE from "../vendor/three/three.module.min.js";
import { OrbitControls } from "../vendor/three/OrbitControls.js";
import { RoomEnvironment } from "../vendor/three/RoomEnvironment.js";

const T = window.Tincture;
const main = document.querySelector("main.fitting");
const gameKey = main.dataset.game;
const game = T.getGame(gameKey);
const outfit = T.createOutfitStore(gameKey);

const el = {
  viewport: document.getElementById("viewport"),
  status: document.getElementById("fitStatus"),
  legend: document.getElementById("fitLegend"),
  name: document.getElementById("fitName"),
  rotate: document.getElementById("fitRotate"),
  reset: document.getElementById("fitReset"),
  shot: document.getElementById("fitShot"),
  tip: document.getElementById("fitTip"),
};

/* ==========================================================================
   Icon → mesh
   ========================================================================== */

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${src}`));
    image.src = src;
  });
}

/** Exact squared Euclidean distance transform (Felzenszwalb & Huttenlocher). */
function edt(grid, w, h) {
  const INF = 1e20;
  const f = new Float64Array(Math.max(w, h));
  const d = new Float64Array(Math.max(w, h));
  const v = new Int32Array(Math.max(w, h));
  const z = new Float64Array(Math.max(w, h) + 1);

  function pass(n) {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  }

  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    pass(h);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    pass(w);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x];
  }
  return grid;
}

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = acc / (2 * r + 1);
      acc += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / (2 * r + 1);
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

/** Drop tiny islands (stray shadow pixels, sparkles). */
function keepMainComponents(mask, w, h) {
  const label = new Int32Array(w * h).fill(-1);
  const sizes = [];
  const stack = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || label[i] !== -1) continue;
    const id = sizes.length;
    let size = 0;
    stack.push(i);
    label[i] = id;
    while (stack.length) {
      const p = stack.pop();
      size++;
      const x = p % w;
      const y = (p - x) / w;
      const neighbours = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const n of neighbours) {
        if (n >= 0 && mask[n] && label[n] === -1) {
          label[n] = id;
          stack.push(n);
        }
      }
    }
    sizes.push(size);
  }
  const biggest = Math.max(0, ...sizes);
  const keep = sizes.map((size) => size >= Math.max(24, biggest * 0.04));
  for (let i = 0; i < w * h; i++) if (mask[i] && !keep[label[i]]) mask[i] = 0;
  return mask;
}

/**
 * Build a solid textured mesh from an icon.
 * @returns {{group: THREE.Group, width: number, height: number}} origin at the bottom-centre of the silhouette.
 */
async function meshFromIcon(url, { size, fit = "height", depth = 0.5, backDepth = 0.8, detail = 1.2, mirror = false }) {
  const image = await loadImage(url);
  const W = image.naturalWidth;
  const H = image.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, W, H).data;

  // 1. Silhouette, without the rendered drop shadow (dark, semi-transparent).
  const mask = new Uint8Array(W * H);
  const lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const r = pixels[i * 4];
    const g = pixels[i * 4 + 1];
    const b = pixels[i * 4 + 2];
    const a = pixels[i * 4 + 3];
    const max = Math.max(r, g, b);
    mask[i] = a > 215 || (a > 90 && max > 38) ? 1 : 0;
    lum[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }
  keepMainComponents(mask, W, H);

  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!mask[y * W + x]) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) throw new Error("Empty silhouette");
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;

  // 2. Distance to the edge → rounded inflation profile.
  const dist = new Float64Array(W * H);
  // The image border counts as an edge too, so items cropped by the icon frame round off.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const border = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      dist[i] = mask[i] && !border ? 1e20 : 0;
    }
  }
  edt(dist, W, H);
  let dmax = 0;
  for (let i = 0; i < W * H; i++) {
    dist[i] = mask[i] ? Math.max(0, Math.sqrt(dist[i]) - 0.5) : 0;
    if (dist[i] > dmax) dmax = dist[i];
  }

  // 3. Relief from shading: luminance minus its local average.
  const lumBlur = boxBlur(lum, W, H, 4);
  let height = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (!mask[i]) continue;
    const d = dist[i];
    const dome = Math.sqrt(Math.max(0, d * (2 * dmax - d))) * depth;
    const rim = Math.min(1, d / 3);
    height[i] = dome + (lum[i] - lumBlur[i]) * detail * 6 * rim;
  }
  // Smooth inside the silhouette, keeping the rim pinned at zero.
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (!mask[i]) continue;
        if (dist[i] < 0.75) continue;
        let acc = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const j = i + dy * W + dx;
            acc += mask[j] ? height[j] : 0;
            n++;
          }
        }
        next[i] = acc / n;
      }
    }
    height = next;
  }

  // World scale
  const scale = fit === "diag" ? size / Math.hypot(bw, bh) : fit === "width" ? size / bw : size / bh;
  const cx = (minX + maxX + 1) / 2;
  const bottom = maxY + 1;

  // 4. Geometry: a front and a back sheet sharing the silhouette rim.
  const index = new Int32Array(W * H).fill(-1);
  const positions = [];
  const uvs = [];
  let count = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!mask[i]) continue;
      index[i] = count++;
      positions.push((x + 0.5 - cx) * scale, (bottom - (y + 0.5)) * scale, height[i] * scale);
      uvs.push((x + 0.5) / W, 1 - (y + 0.5) / H);
    }
  }
  const backOffset = count;
  for (let k = 0; k < count; k++) {
    positions.push(positions[k * 3], positions[k * 3 + 1], -positions[k * 3 + 2] * backDepth);
    uvs.push(uvs[k * 2], uvs[k * 2 + 1]);
  }

  const front = [];
  const back = [];
  const tri = (a, b, c) => {
    front.push(a, b, c);
    back.push(c + backOffset, b + backOffset, a + backOffset);
  };
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W - 1; x++) {
      const a = index[y * W + x];
      const b = index[y * W + x + 1];
      const c = index[(y + 1) * W + x];
      const d = index[(y + 1) * W + x + 1];
      if (a >= 0 && b >= 0 && c >= 0 && d >= 0) {
        tri(a, c, b);
        tri(b, c, d);
      } else if (a >= 0 && b >= 0 && c >= 0) tri(a, c, b);
      else if (a >= 0 && b >= 0 && d >= 0) tri(a, d, b);
      else if (a >= 0 && c >= 0 && d >= 0) tri(a, c, d);
      else if (b >= 0 && c >= 0 && d >= 0) tri(b, c, d);
    }
  }

  // Sleeve tips: the outermost silhouette points in the upper part of the piece.
  const anchorRows = minY + Math.round(bh * 0.55);
  let leftTip = null;
  let rightTip = null;
  for (let y = minY; y <= anchorRows; y++) {
    for (let x = 0; x < W; x++) {
      if (!mask[y * W + x]) continue;
      if (!leftTip || x < leftTip.x) leftTip = { x, y };
      break;
    }
    for (let x = W - 1; x >= 0; x--) {
      if (!mask[y * W + x]) continue;
      if (!rightTip || x > rightTip.x) rightTip = { x, y };
      break;
    }
  }
  // Principal axis of the silhouette (used to stand weapons upright).
  let mx = 0, my = 0, n = 0;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) if (mask[y * W + x]) { mx += x; my += y; n++; }
  mx /= n; my /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) if (mask[y * W + x]) {
    const dx = x - mx, dy = my - y;
    sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
  }
  let axisAngle = 0.5 * Math.atan2(2 * sxy, sxx - syy); // radians from +x, y up
  if (axisAngle < 0) axisAngle += Math.PI;
  const elongation = Math.sqrt((sxx + syy + Math.hypot(sxx - syy, 2 * sxy)) / Math.max(1e-6, sxx + syy - Math.hypot(sxx - syy, 2 * sxy)));

  const toLocal = (pt) => (pt ? { x: (pt.x + 0.5 - cx) * scale, y: (bottom - (pt.y + 0.5)) * scale } : null);
  const anchors = { left: toLocal(leftTip), right: toLocal(rightTip) };

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex([...front, ...back]);
  geometry.addGroup(0, front.length, 0);
  geometry.addGroup(front.length, back.length, 1);
  geometry.computeVertexNormals();

  // Material maps: colour from the icon; roughness (G) and metalness (B) guessed per pixel.
  const pbr = document.createElement("canvas");
  pbr.width = W;
  pbr.height = H;
  const pctx = pbr.getContext("2d");
  const pbrData = pctx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const r = pixels[i * 4] / 255;
    const g = pixels[i * 4 + 1] / 255;
    const b = pixels[i * 4 + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max > 0 ? (max - min) / max : 0;
    const shine = Math.min(1, Math.max(0, (max - 0.42) * 2.2)) * (1 - Math.min(1, sat * 2.2));
    const metal = Math.min(1, shine * 1.15);
    const rough = 0.82 - shine * 0.5;
    pbrData.data[i * 4] = 255;
    pbrData.data[i * 4 + 1] = Math.round(rough * 255);
    pbrData.data[i * 4 + 2] = Math.round(metal * 255);
    pbrData.data[i * 4 + 3] = 255;
  }
  pctx.putImageData(pbrData, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const pbrMap = new THREE.CanvasTexture(pbr);

  // Icons carry their own studio lighting, so part of the colour is emitted as-is
  // and the rest is lit by the scene. That keeps the painted detail readable.
  const frontMaterial = new THREE.MeshStandardMaterial({
    map,
    roughnessMap: pbrMap,
    metalnessMap: pbrMap,
    roughness: 1,
    metalness: 0.85,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.32,
    envMapIntensity: 0.9,
  });
  const backMaterial = frontMaterial.clone();
  backMaterial.color = new THREE.Color(0.55, 0.53, 0.5);
  backMaterial.emissiveIntensity = 0.1;

  const mesh = new THREE.Mesh(geometry, [frontMaterial, backMaterial]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (mirror) mesh.scale.x = -1;

  const group = new THREE.Group();
  group.add(mesh);
  return { group, mesh, anchors, axisAngle, elongation, width: bw * scale, height: bh * scale, depth: dmax * depth * scale };
}

/* ==========================================================================
   Scene
   ========================================================================== */

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
el.viewport.append(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 60);
const HOME = { position: new THREE.Vector3(0.6, 1.35, 4.9), target: new THREE.Vector3(0, 0.98, 0) };
camera.position.copy(HOME.position);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(HOME.target);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 1.4;
controls.maxDistance = 8;
controls.maxPolarAngle = Math.PI * 0.53;
controls.minPolarAngle = Math.PI * 0.12;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.7;
controls.enablePan = true;
controls.screenSpacePanning = true;

// Lights
const key = new THREE.DirectionalLight(0xfff1de, 2.4);
key.position.set(-2.2, 4.2, 3.2);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = -1.6;
key.shadow.camera.right = 1.6;
key.shadow.camera.top = 2.4;
key.shadow.camera.bottom = -0.6;
key.shadow.camera.near = 1;
key.shadow.camera.far = 12;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
key.shadow.radius = 4;
scene.add(key);

const rim = new THREE.DirectionalLight(0xc9d6ff, 1.6);
rim.position.set(2.6, 2.6, -3.4);
scene.add(rim);

const warmRim = new THREE.DirectionalLight(0xffc98a, 0.9);
warmRim.position.set(-3, 1.4, -2.5);
scene.add(warmRim);

const fill = new THREE.HemisphereLight(0xf4ede2, 0x1a1714, 0.45);
scene.add(fill);

// Floor: soft radial pool of light that fades into the background.
function floorTexture([r, g, b, a]) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  // Fade to a transparent version of the same colour; fading to transparent
  // black would bleed grey into the edges when the texture is filtered.
  grad.addColorStop(0, `rgba(${r},${g},${b},${a})`);
  grad.addColorStop(0.55, `rgba(${r},${g},${b},${a * 0.45})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(4.5, 96),
  new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.001;
scene.add(floor);


// Plinth
const PLINTH_H = 0.07;
const stone = new THREE.MeshStandardMaterial({ color: 0x24211e, roughness: 0.78, metalness: 0.05 });
const brass = new THREE.MeshStandardMaterial({ color: 0xb8955a, roughness: 0.32, metalness: 1 });
const plinth = new THREE.Group();
const base = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.95, PLINTH_H, 128), stone);
base.position.y = PLINTH_H / 2;
base.castShadow = base.receiveShadow = true;
const inlay = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.006, 8, 160), brass);
inlay.rotation.x = Math.PI / 2;
inlay.position.y = PLINTH_H + 0.001;
plinth.add(base, inlay);
scene.add(plinth);

// Mannequin: stands in for empty slots.
const ceramic = new THREE.MeshPhysicalMaterial({ color: 0x3b3733, roughness: 0.45, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.35 });
const mannequin = {};
function part(geometry, x, y, z, slot, sx = 1, sy = 1, sz = 1, rz = 0) {
  const mesh = new THREE.Mesh(geometry, ceramic);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.z = rz;
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  (mannequin[slot] = mannequin[slot] || []).push(mesh);
  return mesh;
}
const Y0 = PLINTH_H;
part(new THREE.SphereGeometry(0.105, 48, 32), 0, Y0 + 1.6, 0, "head", 0.88, 1.12, 0.95);
part(new THREE.CylinderGeometry(0.045, 0.055, 0.12, 24), 0, Y0 + 1.46, 0, "head");
const torsoProfile = [
  [0.0, 0.0], [0.12, 0.01], [0.135, 0.08], [0.12, 0.2], [0.135, 0.3], [0.16, 0.4], [0.17, 0.46], [0.15, 0.5], [0.06, 0.53], [0.0, 0.535],
].map(([r, y]) => new THREE.Vector2(r, y));
part(new THREE.LatheGeometry(torsoProfile, 48), 0, Y0 + 0.93, 0, "chest", 1.12, 1, 0.62);
part(new THREE.CapsuleGeometry(0.045, 0.5, 8, 16), -0.24, Y0 + 1.13, 0, "chest", 1, 1, 1, -0.12);
part(new THREE.CapsuleGeometry(0.045, 0.5, 8, 16), 0.24, Y0 + 1.13, 0, "chest", 1, 1, 1, 0.12);
part(new THREE.CapsuleGeometry(0.13, 0.06, 10, 32), 0, Y0 + 0.92, 0, "legs", 1.2, 0.9, 0.7);
// Legs: a lathed profile (ankle → calf → knee → thigh) reads far better than tubes.
const legProfile = [
  [0.0, 0.0], [0.035, 0.005], [0.04, 0.03], [0.034, 0.09], [0.045, 0.2], [0.05, 0.3], [0.043, 0.42],
  [0.047, 0.47], [0.062, 0.6], [0.072, 0.74], [0.075, 0.84], [0.06, 0.9], [0.0, 0.92],
].map(([r, y]) => new THREE.Vector2(r, y));
const legGeometry = new THREE.LatheGeometry(legProfile, 40);
part(legGeometry, -0.085, Y0 + 0.03, 0, "legs", 1, 1, 0.85);
part(legGeometry, 0.085, Y0 + 0.03, 0, "legs", 1, 1, 0.85);
const footGeometry = new THREE.CapsuleGeometry(0.035, 0.09, 6, 16);
part(footGeometry, -0.085, Y0 + 0.035, 0.05, "legs", 1, 1, 1, 0).rotation.x = Math.PI / 2;
part(footGeometry, 0.085, Y0 + 0.035, 0.05, "legs", 1, 1, 1, 0).rotation.x = Math.PI / 2;
part(new THREE.SphereGeometry(0.045, 24, 16), -0.31, Y0 + 0.84, 0.01, "hands", 0.9, 1.3, 0.7);
part(new THREE.SphereGeometry(0.045, 24, 16), 0.31, Y0 + 0.84, 0.01, "hands", 0.9, 1.3, 0.7);

/* ==========================================================================
   Dressing the mannequin
   ========================================================================== */

// Placement per slot. Sizes are in metres; icons don't carry real dimensions,
// so each piece is scaled to fit an adult figure about 1.8 m tall.
const PLACEMENT = {
  head: { size: 0.36, fit: "height", depth: 1.0, backDepth: 0.9 },
  chest: { size: 0.8, fit: "height", depth: 0.85, backDepth: 0.75 },
  legs: { size: 0.98, fit: "height", depth: 0.95, backDepth: 0.85 },
  hands: { size: 0.25, fit: "height", depth: 0.9 },
  weapon: { size: 1.12, fit: "diag", depth: 0.45, detail: 0.8 },
  shield: { size: 0.66, fit: "height", depth: 0.22, backDepth: 0.6, detail: 0.9 },
};

const dressed = new THREE.Group();
scene.add(dressed);
const pickable = [];
const meshCache = new Map();
let buildToken = 0;
let lastSleeves = null;

async function buildPiece(entry, placement, extra = {}) {
  const key = `${entry.image}|${placement.size}|${extra.mirror ? 1 : 0}`;
  if (!meshCache.has(key)) {
    meshCache.set(key, meshFromIcon(T.iconUrl(gameKey, entry), { ...placement, ...extra }));
  }
  const built = await meshCache.get(key);
  const clone = { ...built, group: built.group.clone(true) };
  clone.group.traverse((node) => {
    if (node.isMesh) node.userData.itemName = entry.name;
  });
  return clone;
}

function handPlacement(item) {
  return item.type === "shields" ? PLACEMENT.shield : PLACEMENT.weapon;
}

async function dress() {
  const token = ++buildToken;
  const current = outfit.get();
  const count = Object.keys(current).length;
  setStatus(count ? "Reconstructing pieces…" : "");

  const pieces = [];
  let sleeves = null;
  try {
    if (current.legs) {
      const p = await buildPiece(current.legs, PLACEMENT.legs);
      p.group.position.set(0, Y0, 0);
      pieces.push(p);
    }
    if (current.chest) {
      const p = await buildPiece(current.chest, PLACEMENT.chest);
      // Hang the chest from the shoulders, so long robes reach further down.
      const top = Y0 + 1.53;
      p.group.position.set(0, top - p.height, 0.035);
      pieces.push(p);
      // Where the sleeves end, in world space.
      const { left, right } = p.anchors;
      if (left && right && right.x - left.x > 0.3) {
        sleeves = {
          left: { x: left.x, y: p.group.position.y + left.y },
          right: { x: right.x, y: p.group.position.y + right.y },
        };
      }
    }
    if (current.head) {
      const p = await buildPiece(current.head, PLACEMENT.head);
      p.group.position.set(0, Y0 + 1.72 - p.height, 0);
      pieces.push(p);
    }
    if (current.hands) {
      for (const side of [-1, 1]) {
        const p = await buildPiece(current.hands, PLACEMENT.hands, { mirror: side > 0 });
        const tip = sleeves && (side < 0 ? sleeves.left : sleeves.right);
        if (tip) {
          // Hang the gauntlet so its cuff tucks into the sleeve.
          p.group.position.set(tip.x - side * 0.03, tip.y - p.height * 0.82, 0.05);
        } else {
          p.group.position.set(side * 0.3, Y0 + 0.74, 0.06);
        }
        p.group.rotation.y = side * -0.25;
        pieces.push(p);
      }
    }
    for (const [slotId, side] of [["main", -1], ["off", 1]]) {
      const entry = current[slotId];
      if (!entry) continue;
      const placement = handPlacement(entry);
      const isShield = placement === PLACEMENT.shield;
      const p = await buildPiece(entry, placement);
      const inner = p.group.children[0];
      if (!isShield && p.elongation > 2.2) {
        // Stand long weapons upright, tip planted, leaning slightly towards the figure.
        const toVertical = Math.PI / 2 - p.axisAngle;
        const lean = side * 0.1;
        inner.rotation.z = toVertical + lean;
      }
      p.group.rotation.y = side * (isShield ? -0.45 : -0.25);
      p.group.position.set(0, 0, 0);
      p.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(p.group);
      const centreX = (box.min.x + box.max.x) / 2;
      const targetX = side * (isShield ? 0.62 : 0.6);
      p.group.position.set(targetX - centreX, Y0 + 0.002 - box.min.y, isShield ? 0.12 : 0.02);
      pieces.push(p);
    }
  } catch (error) {
    console.error(error);
    if (token === buildToken) setStatus("Some pieces couldn't be reconstructed.");
  }

  if (token !== buildToken) return;
  lastSleeves = sleeves;
  dressed.clear();
  pickable.length = 0;
  pieces.forEach((piece) => {
    dressed.add(piece.group);
    piece.group.traverse((node) => node.isMesh && pickable.push(node));
  });

  // Bare hands sit at the sleeve ends when a chest piece is worn.
  mannequin.hands.forEach((mesh, i) => {
    const tip = lastSleeves && (i === 0 ? lastSleeves.left : lastSleeves.right);
    if (tip) mesh.position.set(tip.x + (i === 0 ? 0.03 : -0.03), tip.y - 0.05, 0.02);
    else mesh.position.set(i === 0 ? -0.31 : 0.31, Y0 + 0.84, 0.01);
  });

  Object.entries(mannequin).forEach(([slot, meshes]) => {
    meshes.forEach((mesh) => {
      mesh.visible = !current[slot];
    });
  });

  renderLegend(current);
  setStatus(count ? "" : "Your outfit is empty. Add pieces in the wardrobe to dress the mannequin.");
  main.classList.add("is-ready");
}

/* ==========================================================================
   UI
   ========================================================================== */

function setStatus(text) {
  el.status.textContent = text;
  el.status.hidden = !text;
}

function renderLegend(current) {
  const { h } = T;
  el.legend.replaceChildren(
    ...T.SLOTS.filter((slot) => current[slot.id]).map((slot) =>
      h("li", null, h("span", { class: "fit-legend-slot" }, slot.label), h("span", null, current[slot.id].name))
    )
  );
}

el.name.textContent = outfit.getName() || "Untitled outfit";

function setAutoRotate(on) {
  controls.autoRotate = on;
  el.rotate.setAttribute("aria-pressed", String(on));
}
el.rotate.addEventListener("click", () => setAutoRotate(!controls.autoRotate));
controls.addEventListener("start", () => setAutoRotate(false));

let resetAnim = null;
el.reset.addEventListener("click", () => {
  resetAnim = { t: 0, fromPos: camera.position.clone(), fromTarget: controls.target.clone() };
});

el.shot.addEventListener("click", () => {
  renderer.render(scene, camera);
  renderer.domElement.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const name = (outfit.getName() || "outfit").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "outfit";
    const link = T.h("a", { href: url, download: `${name}-${gameKey}-3d.png` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    T.toast("Snapshot saved");
  }, "image/png");
});

// Hover labels
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerEvent = null;
renderer.domElement.addEventListener("pointermove", (event) => {
  pointerEvent = event;
});
renderer.domElement.addEventListener("pointerleave", () => {
  pointerEvent = null;
  el.tip.hidden = true;
});

function updateHover() {
  if (!pointerEvent || pointerEvent.buttons) {
    if (!pointerEvent) el.tip.hidden = true;
    return;
  }
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.set(((pointerEvent.clientX - rect.left) / rect.width) * 2 - 1, -((pointerEvent.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(pickable, false)[0];
  if (hit) {
    el.tip.textContent = hit.object.userData.itemName;
    el.tip.style.transform = `translate(${pointerEvent.clientX - rect.left + 14}px, ${pointerEvent.clientY - rect.top + 14}px)`;
    el.tip.hidden = false;
    renderer.domElement.style.cursor = "help";
  } else {
    el.tip.hidden = true;
    renderer.domElement.style.cursor = "";
  }
}

// Theme
function applyTheme() {
  const css = getComputedStyle(document.documentElement);
  const bg = css.getPropertyValue("--bg").trim() || "#0f0e0d";
  const light = T.currentTheme() === "light";
  scene.background = new THREE.Color(bg);
  scene.fog = new THREE.Fog(bg, 9, 18);
  floor.material.map?.dispose();
  floor.material.map = floorTexture(light ? [255, 253, 249, 0.95] : [44, 40, 36, 0.9]);
  floor.material.needsUpdate = true;
  ceramic.color.set(light ? 0x8c8378 : 0x3b3733);
  stone.color.set(light ? 0x8f877c : 0x24211e);
  fill.intensity = light ? 0.7 : 0.45;
}
document.addEventListener("tincture:theme", applyTheme);
applyTheme();

// Resize + loop
function resize() {
  const { clientWidth: w, clientHeight: h } = el.viewport;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Pull back on tall, narrow screens so the whole figure fits.
  camera.fov = w / h < 0.8 ? 38 : 28;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(el.viewport);
resize();

const ease = (t) => 1 - Math.pow(1 - t, 3);
let hoverFrame = 0;
renderer.setAnimationLoop(() => {
  if (resetAnim) {
    resetAnim.t = Math.min(1, resetAnim.t + 0.03);
    const k = ease(resetAnim.t);
    camera.position.lerpVectors(resetAnim.fromPos, HOME.position, k);
    controls.target.lerpVectors(resetAnim.fromTarget, HOME.target, k);
    if (resetAnim.t >= 1) resetAnim = null;
  }
  controls.update();
  if (++hoverFrame % 3 === 0) updateHover();
  renderer.render(scene, camera);
});

outfit.subscribe(dress);
dress();

// Expose for debugging and automated checks.
window.__fitting = { scene, camera, controls, renderer, dress };
