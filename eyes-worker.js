// eyes-worker.js: finds faces, their outlines, eyes and irises, away from the screen thread.
// Models: BlazeFace (find faces), FaceMesh (468 face points), Iris (eye outline + iris).
// They are Google MediaPipe models converted for TensorFlow.js (see models/LICENSE).
// This worker only measures positions. It does not recognize anyone.

importScripts('https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js');
const tf = faceapi.tf;
const WASM = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-wasm@4.22.0/dist/';

const MAX_FACES = 5;
const LOOK_FOR_NEW_MS = 400;  // how often to search the whole picture for new faces
const FORGET_MS = 1200;       // a face missing this long gets a new ID next time

// Face-outline points, in order around the face
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
  400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

let detector, mesh, iris;
const frame = new OffscreenCanvas(1, 1);
const frameCtx = frame.getContext('2d', { willReadFrequently: true });
const meshCrop = new OffscreenCanvas(192, 192).getContext('2d', { willReadFrequently: true });
const eyeCrop = new OffscreenCanvas(64, 64).getContext('2d', { willReadFrequently: true });
const findCrop = new OffscreenCanvas(256, 256).getContext('2d', { willReadFrequently: true });
const meter = new OffscreenCanvas(32, 32).getContext('2d', { willReadFrequently: true });

let tracks = [], nextId = 1, lastSearch = 0;

// BlazeFace predicts offsets from fixed "anchor" points on a grid
const anchors = [];
for (const [stride, perCell] of [[16, 2], [32, 6]]) {
  const cells = 256 / stride;
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++)
    for (let i = 0; i < perCell; i++) anchors.push([stride * (x + 0.5), stride * (y + 0.5)]);
}

// Copy a rotated square of the picture into a small canvas, ready for a model
function crop(ctx, cx, cy, side, angle, flip) {
  const size = ctx.canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  if (flip) ctx.scale(-1, 1);
  ctx.scale(size / side, size / side);
  ctx.rotate(-angle);
  ctx.translate(-cx, -cy);
  ctx.drawImage(frame, 0, 0);
  return ctx.getImageData(0, 0, size, size);
}

// Turn a point inside a crop back into a point in the full picture
function uncrop(u, v, size, cx, cy, side, angle, flip) {
  const dx = (u - size / 2) * side / size * (flip ? -1 : 1), dy = (v - size / 2) * side / size;
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
}

async function findFaces() {
  const side = Math.max(frame.width, frame.height);
  const pixels = crop(findCrop, side / 2, side / 2, side, 0, false); // whole picture, padded to a square
  const outputs = tf.tidy(() => {
    const input = tf.browser.fromPixels(pixels).toFloat().div(127.5).sub(1).expandDims(0);
    const [s384, s512, r384, r512] = detector.execute(input).sort((a, b) => a.size - b.size);
    return tf.concat([tf.concat([s512, r512], 2), tf.concat([s384, r384], 2)], 1).squeeze([0]);
  });
  const rows = await outputs.array();
  outputs.dispose();
  const scale = side / 256;
  const found = rows.map((r, i) => {
    const score = 1 / (1 + Math.exp(-r[0]));
    if (score < 0.6) return null;
    const [ax, ay] = anchors[i];
    const point = k => ({ x: (r[5 + 2 * k] + ax) * scale, y: (r[6 + 2 * k] + ay) * scale });
    return { score, cx: (r[1] + ax) * scale, cy: (r[2] + ay) * scale,
             size: Math.max(r[3], r[4]) * scale, eyeA: point(0), eyeB: point(1) };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  // Keep the best box for each face
  const kept = [];
  for (const f of found) {
    if (kept.every(k => Math.hypot(k.cx - f.cx, k.cy - f.cy) > Math.max(k.size, f.size) * 0.6)) kept.push(f);
  }
  return kept;
}

// 468 points for one face; null if there is no face in the crop
async function readMesh(roi) {
  const pixels = crop(meshCrop, roi.cx, roi.cy, roi.side, roi.angle, false);
  const outputs = tf.tidy(() => mesh.execute(tf.browser.fromPixels(pixels).toFloat().div(255).expandDims(0)));
  const pointsT = outputs.find(t => t.size === 1404), flagT = outputs.find(t => t.size === 1);
  const raw = await pointsT.data();
  let flag = (await flagT.data())[0];
  tf.dispose(outputs);
  if (flag < 0 || flag > 1) flag = 1 / (1 + Math.exp(-flag));
  if (flag < 0.5) return null;
  return Array.from({ length: 468 }, (_, i) =>
    uncrop(raw[3 * i], raw[3 * i + 1], 192, roi.cx, roi.cy, roi.side, roi.angle, false));
}

// Square (and tilt) to use for this face on the next frame
function roiFromPoints(p) {
  const angle = Math.atan2(p[263].y - p[33].y, p[263].x - p[33].x);
  const c = Math.cos(angle), s = Math.sin(angle);
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const { x, y } of p) {
    const u = x * c + y * s, v = -x * s + y * c;
    minX = Math.min(minX, u); maxX = Math.max(maxX, u); minY = Math.min(minY, v); maxY = Math.max(maxY, v);
  }
  const u = (minX + maxX) / 2, v = (minY + maxY) / 2;
  return { cx: u * c - v * s, cy: u * s + v * c, side: Math.max(maxX - minX, maxY - minY) * 1.5, angle };
}

// Both eyes of one face: outline, iris centre and size, how open, where the iris sits
async function readEyes(points, angle) {
  // [corner, corner, mirror?]. The iris model expects one eye mirrored.
  const eyes = [[33, 133, false], [362, 263, true]].map(([a, b, flip]) => {
    const cx = (points[a].x + points[b].x) / 2, cy = (points[a].y + points[b].y) / 2;
    const side = Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y) * 2.3;
    return { cx, cy, side, flip, pixels: crop(eyeCrop, cx, cy, side, angle, flip) };
  });
  if (eyes.some(e => e.side < 24)) return []; // too far away to see the iris
  const output = tf.tidy(() => iris.execute(tf.stack(eyes.map(e => tf.browser.fromPixels(e.pixels).toFloat().div(255)))));
  const data = await output.data();
  output.dispose();
  const c = Math.cos(angle), s = Math.sin(angle);
  return eyes.map((e, n) => {
    const at = i => uncrop(data[n * 228 + 3 * i], data[n * 228 + 3 * i + 1], 64, e.cx, e.cy, e.side, angle, e.flip);
    const lower = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(at), upper = [9, 10, 11, 12, 13, 14, 15].map(at);
    const centre = at(71);
    const radius = [72, 73, 74, 75].map(at).reduce((sum, p) => sum + Math.hypot(p.x - centre.x, p.y - centre.y), 0) / 4;
    const a = lower[0], b = lower[8];
    const width = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const along = p => p.x * c + p.y * s, down = p => -p.x * s + p.y * c;
    return {
      outline: [...lower, ...upper.reverse()],
      iris: centre, radius,
      h: (along(centre) - Math.min(along(a), along(b))) / width,            // 0 = left side of the picture, 1 = right
      v: (down(centre) - (down(a) + down(b)) / 2) / width,                  // negative = up
      open: Math.hypot(upper[3].x - lower[4].x, upper[3].y - lower[4].y) / width,
    };
  });
}

// In dim light, brighten the copy being checked (the screen is unchanged)
function brighten() {
  meter.drawImage(frame, 0, 0, 32, 32);
  const d = meter.getImageData(0, 0, 32, 32).data;
  let light = 0;
  for (let i = 0; i < d.length; i += 4) light += (d[i] + d[i + 1] + d[i + 2]) / 3;
  light /= d.length / 4;
  frameCtx.globalCompositeOperation = 'screen';
  for (let k = 0; k < 3 && light < 70; k++) {
    frameCtx.drawImage(frame, 0, 0);
    light = 255 - (255 - light) ** 2 / 255;
  }
  frameCtx.globalCompositeOperation = 'source-over';
}

async function processFrame(bitmap) {
  const started = performance.now();
  const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale);
  if (frame.width !== w || frame.height !== h) { frame.width = w; frame.height = h; tracks = []; }
  frameCtx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  brighten();

  tracks = tracks.filter(t => started - t.seen < FORGET_MS);
  if (started - lastSearch > (tracks.length ? LOOK_FOR_NEW_MS : 100)) {
    lastSearch = started;
    for (const f of await findFaces()) {
      const angle = Math.atan2(f.eyeB.y - f.eyeA.y, f.eyeB.x - f.eyeA.x);
      const roi = { cx: f.cx, cy: f.cy, side: f.size * 1.5, angle };
      const near = tracks.find(t => Math.hypot(t.roi.cx - f.cx, t.roi.cy - f.cy) < f.size * 0.7);
      if (!near) { if (tracks.length < MAX_FACES) tracks.push({ id: nextId++, roi, seen: started, lost: false }); }
      else if (near.lost) near.roi = roi; // found again
    }
  }

  const faces = [], done = [];
  for (const t of [...tracks]) {
    const points = await readMesh(t.roi);
    if (!points) { t.lost = true; continue; }
    const roi = roiFromPoints(points);
    // Two tracks on the same face: drop the newer one
    if (done.some(d => Math.hypot(d.cx - roi.cx, d.cy - roi.cy) < d.side * 0.3)) {
      tracks = tracks.filter(x => x !== t);
      continue;
    }
    done.push(roi);
    const regained = t.lost;
    Object.assign(t, { roi, seen: started, lost: false });
    const eyes = await readEyes(points, roi.angle);
    const c = Math.cos(roi.angle), s = Math.sin(roi.angle);
    const along = p => p.x * c + p.y * s;
    const norm = p => [p.x / w, p.y / h];
    faces.push({
      id: t.id, regained,
      oval: OVAL.map(i => norm(points[i])),
      // 0.5 = facing the camera
      turn: (along(points[1]) - along(points[234])) / ((along(points[454]) - along(points[234])) || 1),
      eyes: eyes.map(e => ({ outline: e.outline.map(norm), iris: norm(e.iris), radius: e.radius / w, h: e.h, v: e.v, open: e.open })),
    });
  }
  return { faces, ms: performance.now() - started };
}

const ready = (async () => {
  tf.setWasmPaths(WASM);
  if (!await tf.setBackend('wasm').catch(() => false)) await tf.setBackend('cpu');
  await tf.ready();
  [detector, mesh, iris] = await Promise.all(
    ['blazeface', 'facemesh', 'iris'].map(n => tf.loadGraphModel(`models/${n}.json`)));
})();
ready.then(() => postMessage({ type: 'ready' }), e => postMessage({ type: 'failed', message: e.message }));

onmessage = async ({ data }) => {
  if (data.type !== 'frame') return;
  try {
    await ready;
    postMessage({ type: 'eyes', session: data.session, time: data.time, ...await processFrame(data.bitmap) });
  } catch (e) {
    postMessage({ type: 'error', message: e.message });
  }
};
