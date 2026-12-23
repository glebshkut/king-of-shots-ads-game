import * as T from './vendor/three.module.min.js';

export const palette = {
  roof: 0x28537a,
  slate: 0x1e3453,
  ridge: 0x467799,
  wall: 0xffecbd,
  trim: 0xc29a78,
  timber: 0x754632,
  plank: 0xb77a44,
  oak: 0x4a2d2a,
  iron: 0x333449,
  stone: 0xbeb4a0,
  flag: 0xe54126,
  gold: 0xffbc38,
  cream: 0xfff3cf,
  teal: 0x158683,
};

export function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const cube = new T.BoxGeometry().toNonIndexed();
const rock = new T.DodecahedronGeometry(1);
const gem = new T.IcosahedronGeometry(1);
const roundShapes = new Map();
const colors = new Map();
const point = new T.Vector3();
const matrix = new T.Matrix4();
const rotation = new T.Euler();
const tint = new T.Color();
const normalMaterial = new T.MeshLambertMaterial({ vertexColors: true });
const lightMaterial = new T.MeshBasicMaterial({ vertexColors: true });

// Bake the small pieces of each model into one flat-shaded mesh.
export class Model {
  vertices = [];
  colors = [];

  color(value, factor = 1) {
    if (!colors.has(value)) colors.set(value, new T.Color(value));
    tint.copy(colors.get(value)).multiplyScalar(factor);
  }

  add(shape, color, x, y, z, w, h, d, yaw = 0, roll = 0, pitch = 0, shade = 1) {
    this.color(color, shade);
    matrix.makeRotationFromEuler(rotation.set(pitch, yaw, roll, 'YXZ'));
    matrix.scale(point.set(w, h, d));
    matrix.setPosition(x, y, z);
    const position = shape.attributes.position;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix);
      this.vertices.push(point.x, point.y, point.z);
      this.colors.push(tint.r, tint.g, tint.b);
    }
  }

  box(...args) {
    this.add(cube, ...args);
  }
  lump(...args) {
    this.add(rock, ...args);
  }
  facet(...args) {
    this.add(gem, ...args);
  }

  round(color, x, y, z, radius, height, top = 1, sides = 8, yaw = 0, roll = 0, pitch = 0) {
    const key = top + '/' + sides;
    if (!roundShapes.has(key)) {
      roundShapes.set(key, new T.CylinderGeometry(top, 1, 1, sides).toNonIndexed());
    }
    this.add(roundShapes.get(key), color, x, y, z, radius, height, radius, yaw, roll, pitch);
  }

  face(color, a, b, c, shade = 1) {
    this.color(color, shade);
    this.vertices.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(tint.r, tint.g, tint.b);
  }

  quad(color, a, b, c, d, shade = 1) {
    this.face(color, a, b, c, shade);
    this.face(color, c, d, a, shade);
  }

  mesh(parent, { lit = true, shadow = true, material } = {}) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, material || (lit ? normalMaterial : lightMaterial));
    mesh.castShadow = lit && shadow;
    mesh.receiveShadow = lit;
    parent.add(mesh);
    return mesh;
  }
}

export function group(parent, x = 0, y = 0, z = 0, yaw = 0) {
  const item = new T.Group();
  item.position.set(x, y, z);
  item.rotation.y = yaw;
  parent.add(item);
  return item;
}

function radialTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(0.38, '#ffffffaa');
  gradient.addColorStop(1, '#fff0');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(canvas);
}

export const softTexture = radialTexture();
const plane = new T.PlaneGeometry(1, 1);
const shade = new T.MeshBasicMaterial({
  map: softTexture,
  color: 0x361827,
  transparent: true,
  opacity: 0.46,
  depthWrite: false,
});
export const lantern = new T.MeshBasicMaterial({
  map: softTexture,
  color: 0xff881a,
  transparent: true,
  opacity: 0,
  blending: T.AdditiveBlending,
  depthWrite: false,
});

export function spot(parent, x, z, width, depth, material = shade, y = 0.048) {
  const mesh = new T.Mesh(plane, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.scale.set(width, depth, 1);
  parent.add(mesh);
  return mesh;
}

export function ring(parent, radius, color, opacity = 0.85, thickness = 0.035) {
  const mesh = new T.Mesh(
    new T.RingGeometry(radius - thickness, radius, 64),
    new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.085;
  parent.add(mesh);
  return mesh;
}

export function release(root) {
  root.removeFromParent();
  root.traverse((item) => {
    if (item.geometry && item.geometry !== plane) item.geometry.dispose();
    if (item.material?.userData.private) item.material.dispose();
  });
}
