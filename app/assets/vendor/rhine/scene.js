import * as THREE from './three.module.min.js';

// The pinned Android assets are untextured GLB files with tightly packed
// positions, normals and 16-bit triangle indices. Keep their mesh geometry.
async function readArchiveModel(name) {
 const url = new URL(name, import.meta.url);
 const response = await fetch(url);
 if (!response.ok) throw new Error('Rhine model ' + response.status);
 const buffer = await response.arrayBuffer();
 const header = new DataView(buffer);
 if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) {
  throw new Error('Invalid Rhine GLB');
 }
 const length = header.getUint32(12, true);
 const model = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
 const binary = 28 + length;
 function attribute(index) {
  const item = model.accessors[index], view = model.bufferViews[item.bufferView];
  const width = {SCALAR: 1, VEC2: 2, VEC3: 3}[item.type];
  const TypedArray = item.componentType === 5123 ? Uint16Array : Float32Array;
  const start = binary + (view.byteOffset || 0) + (item.byteOffset || 0);
  return new THREE.BufferAttribute(new TypedArray(buffer, start, item.count * width), width);
 }
 return model.nodes.map(node => {
  const primitive = model.meshes[node.mesh].primitives[0], geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', attribute(primitive.attributes.POSITION));
  geometry.setAttribute('normal', attribute(primitive.attributes.NORMAL));
  geometry.setIndex(attribute(primitive.indices));
  return { name: node.name, geometry, material: model.materials[primitive.material] };
 });
}

const modelPromises = new Map();
function modelFor(name) {
 if (!modelPromises.has(name)) {
  modelPromises.set(name, readArchiveModel(name).catch(error => {
   modelPromises.delete(name);
   throw error;
  }));
 }
 return modelPromises.get(name);
}

let stage;
let revision = 0;

function buildStage() {
 const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
 renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
 renderer.setClearColor(0, 0);
 const scene = new THREE.Scene();
 const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, .1, 260);
 const fill = new THREE.HemisphereLight(0xd7f4ff, 0x493832, 1.5);
 const key = new THREE.DirectionalLight(0xffe7c0, 1.4);
 key.position.set(-6, 9, 6);
 const lift = new THREE.PointLight(0xffdc82, 54, 18, 2);
 scene.add(fill, key, lift);
 const objects = new THREE.Group();
 scene.add(objects);
 const resize = new ResizeObserver(() => draw());
 const textures = new THREE.TextureLoader();

 function draw() {
  const box = stage?.target;
  if (!box?.isConnected || !box.clientWidth || !box.clientHeight) return;
  const w = box.clientWidth, h = box.clientHeight;
  const {detail, yaw, pitch, scroll, accent, dark} = stage;
  const aspect = w / h;
  const span = detail ? Math.max(4.7, 5.85 / aspect) : 9.6;
  camera.left = -span * aspect / 2;
  camera.right = span * aspect / 2;
  camera.top = span / 2;
  camera.bottom = -span / 2;
  camera.updateProjectionMatrix();
  fill.color.set(accent).lerp(new THREE.Color(0xffffff), .65);
  fill.intensity = detail ? 1.6 : dark ? .44 : 1.05;
  key.intensity = detail ? 1.65 : dark ? .28 : .8;
  if (detail) {
   camera.position.set(-3, 3.3, 21);
   camera.lookAt(0, 1.83, 0);
   objects.rotation.set(pitch, yaw, 0);
   objects.position.set(0, 0, 0);
   lift.position.set(-2, 4, 4);
  } else {
   // NativeSceneCamera: lane pitch 5.2, row pitch .62, settled yaw 59° / elevation 19°.
   camera.position.set(-25.55, 10.7, 15.35);
   camera.lookAt(.4, .95, .2);
   objects.position.z = (scroll % 7) * .0886;
   objects.rotation.set(0, 0, 0);
   lift.position.set(-1.5, 1.65, 1.6);
  }
  renderer.setSize(w, h, false);
  renderer.render(scene, camera);
 }
 return {renderer, objects, resize, textures, draw, target:null, detail:false};
}

function shellMaterial(part) {
 const info = part.material.pbrMetallicRoughness || {};
 const color = new THREE.Color().fromArray(info.baseColorFactor || [1, 1, 1]);
 const frosted = part.name.includes('Frosted_Polymer');
 return new THREE.MeshStandardMaterial({
  color, metalness: Math.min(.47, info.metallicFactor ?? .4),
  roughness: Math.max(.31, info.roughnessFactor ?? .68),
  transparent: frosted, opacity: frosted ? .24 : 1,
  depthWrite: !frosted, side: THREE.DoubleSide
 });
}

function populate(parts, detail, cover, token) {
 const {objects, textures} = stage;
 for (const child of [...objects.children]) {
  objects.remove(child);
  child.material.map?.dispose();
  child.material.dispose();
  if (child.userData.cover) child.geometry.dispose();
  if (child.isInstancedMesh) child.dispose();
 }
 if (detail) {
  for (const part of parts) {
   if (part.name.includes('Moulded_Lettering')) continue;
   objects.add(new THREE.Mesh(part.geometry, shellMaterial(part)));
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.23, 80),
   new THREE.MeshStandardMaterial({color: 0x32484b, roughness: .47}));
  disc.position.set(.17, 1.75, .255);
  disc.userData.cover = true;
  objects.add(disc);
  if (cover) textures.load(cover, texture => {
   if (token !== revision) { texture.dispose(); return; }
   texture.colorSpace = THREE.SRGBColorSpace;
   disc.material.map = texture;
   disc.material.color.set(0xffffff);
   disc.material.needsUpdate = true;
   stage.draw();
  }, undefined, () => {});
 } else {
  const visibleParts = parts.filter(part => /Ivory_Edges|Optical_Diffuser|Optical_Film_Edge|Titanium_Fasteners/.test(part.name));
  const matrix = new THREE.Matrix4();
  const lanes = 7, rows = 36;
  for (const part of visibleParts) {
   const mesh = new THREE.InstancedMesh(part.geometry, shellMaterial(part), lanes * rows);
   for (let i = 0; i < mesh.count; i++) {
    const lane = Math.floor(i / rows) - 3, row = i % rows - 18;
    const lift = Math.max(0, 1 - Math.hypot(lane * .8, row * .145)) ** 2;
    matrix.makeTranslation(lane * 5.2, -2.55 + 2.8 * lift, row * .62);
    mesh.setMatrixAt(i, matrix);
   }
   objects.add(mesh);
  }
 }
}

export async function showRhineScene(target, detail, cover, accent, dark) {
 const token = ++revision;
 const parts = await modelFor(detail ? 'archive-assembly.glb' : 'archive-cassette.glb');
 if (token !== revision || !target.isConnected || !target.clientWidth) return;
 stage ??= buildStage();
 stage.resize.disconnect();
 stage.target?.classList.remove('scene-ready');
 Object.assign(stage, {target, detail, accent, dark, scroll: 0, yaw: 0, pitch: 0});
 target.replaceChildren(stage.renderer.domElement);
 populate(parts, detail, cover, token);
 stage.resize.observe(target);
 stage.draw();
 target.classList.add('scene-ready');
}

export function updateRhineScene(target, changes) {
 if (stage?.target !== target) return;
 Object.assign(stage, changes);
 stage.draw();
}
