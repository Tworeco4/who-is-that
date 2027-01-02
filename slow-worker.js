// slow-worker.js: the heavier, less urgent work, away from the screen thread.
// Face number-codes (for names), mood, age, body joints and objects.
// It returns measurements only. Names are decided on the main page, from people who agreed.

importScripts('https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js');
const tf = faceapi.tf;

// face-api was written for web pages, so tell it what to use inside a worker
faceapi.env.setEnv({
  fetch: (...a) => fetch(...a),
  Canvas: OffscreenCanvas,
  CanvasRenderingContext2D: OffscreenCanvasRenderingContext2D,
  ImageData,
  Image: class {},
  Video: class {},
  createCanvasElement: () => new OffscreenCanvas(1, 1),
  createImageElement: () => ({}),
  createVideoElement: () => ({}),
  readFile: () => { throw new Error('No files here'); },
});

const FACE_MODELS = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model/';
const WASM = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-wasm@4.22.0/dist/';

const liveOptions = () => new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.4 });
// Saved photos stay stricter so faint background faces don't get a photo rejected
const photoOptions = () => new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 });

const frame = new OffscreenCanvas(1, 1);
const frameCtx = frame.getContext('2d', { willReadFrequently: true });
const meter = new OffscreenCanvas(32, 32).getContext('2d', { willReadFrequently: true });
let poseModel = null, objectModel = null, lastObjects = 0, lastFaces = 0;

function draw(bitmap, longest) {
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  frame.width = Math.round(bitmap.width * scale);
  frame.height = Math.round(bitmap.height * scale);
  frameCtx.drawImage(bitmap, 0, 0, frame.width, frame.height);
  bitmap.close();
}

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

// Run one model on a square copy of the frame
async function runModel(model, size, whole, output) {
  const w = frame.width, h = frame.height, side = Math.max(w, h);
  const pixels = frameCtx.getImageData(0, 0, w, h);
  const out = tf.tidy(() => {
    const square = tf.browser.fromPixels(pixels).pad([[0, side - h], [0, side - w], [0, 0]]).toFloat();
    const small = tf.image.resizeBilinear(square, [size, size]);
    return model.execute((whole ? small.toInt() : small).expandDims(0), output);
  });
  const data = await out.array();
  out.dispose();
  return { data: data[0], side };
}

// Every person's 17 joints and outline box, in frame pixels
async function scanBodies() {
  const { data, side } = await runModel(poseModel, 256, true);
  return data.filter(p => p[55] > 0.2).map(p => ({
    joints: Array.from({ length: 17 }, (_, i) =>
      p[3 * i + 2] > 0.25 ? { x: p[3 * i + 1] * side, y: p[3 * i] * side } : null),
    box: { x: p[52] * side, y: p[51] * side, width: (p[54] - p[52]) * side, height: (p[53] - p[51]) * side },
  }));
}

async function scanObjects() {
  const { data, side } = await runModel(objectModel, 512, false, 'tower_0/detections');
  return data.filter(o => o[4] > 0.3).map(o => ({ type: o[5],
    x1: o[0] / 512 * side, y1: o[1] / 512 * side, x2: o[2] / 512 * side, y2: o[3] / 512 * side }));
}

// Only read age from faces that are close enough and looking roughly at the camera
function ageProblem(face) {
  if (face.detection.box.width < 90) return 'Age: move closer';
  const p = face.landmarks.positions;
  const middle = (from, to) => p.slice(from, to).reduce((sum, q) =>
    ({ x: sum.x + q.x / (to - from), y: sum.y + q.y / (to - from) }), { x: 0, y: 0 });
  const left = middle(36, 42), right = middle(42, 48), nose = p[30];
  const dx = right.x - left.x, dy = right.y - left.y;
  const turn = ((nose.x - left.x) * dx + (nose.y - left.y) * dy) / (dx * dx + dy * dy);
  return turn < 0.3 || turn > 0.7 ? 'Age: face the camera' : null;
}

// Second look at a mirrored copy of the face, averaged with the first
async function ageReading(face) {
  const [part] = await faceapi.extractFaces(frame, [face.alignedRect]);
  const mirror = new OffscreenCanvas(part.width, part.height);
  const ctx = mirror.getContext('2d');
  ctx.translate(part.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(part, 0, 0);
  const second = await faceapi.nets.ageGenderNet.predictAgeAndGender(mirror);
  return (face.age + second.age) / 2;
}

// needCodes: only make face number-codes when there are saved people to compare with
async function scanFaces(needCodes) {
  const task = faceapi.detectAllFaces(frame, liveOptions())
    .withFaceLandmarks().withFaceExpressions().withAgeAndGender();
  const faces = needCodes ? await task.withFaceDescriptors() : await task;
  const result = [];
  for (const face of faces) {
    const box = face.detection.box, p = face.landmarks.positions, problem = ageProblem(face);
    result.push({
      box: { x: box.x, y: box.y, width: box.width, height: box.height },
      code: face.descriptor ? Array.from(face.descriptor) : null,
      expressions: Object.assign({}, face.expressions),
      age: problem ? null : await ageReading(face),
      ageProblem: problem,
      mouth: Math.hypot(p[66].x - p[62].x, p[66].y - p[62].y) / box.height,
    });
  }
  return result;
}

const ready = (async () => {
  tf.setWasmPaths(WASM);
  if (!await tf.setBackend('wasm').catch(() => false)) await tf.setBackend('cpu');
  await tf.ready();
  const n = faceapi.nets;
  await Promise.all([n.tinyFaceDetector, n.faceLandmark68Net, n.faceRecognitionNet, n.faceExpressionNet, n.ageGenderNet]
    .map(net => net.loadFromUri(FACE_MODELS)));
})();

// Body and object models are optional: names still work if they fail to load
ready.then(async () => {
  postMessage({ type: 'ready' });
  try {
    poseModel = await tf.loadGraphModel('models/movenet-multipose.json');
    objectModel = await tf.loadGraphModel('models/centernet.json');
  } catch (e) { postMessage({ type: 'error', message: `Body models: ${e.message}` }); }
}, e => postMessage({ type: 'failed', message: e.message }));

onmessage = async ({ data }) => {
  try {
    await ready;
    if (data.type === 'enroll') {
      let code = null;
      try {
        draw(data.bitmap, 1600);
        const faces = await faceapi.detectAllFaces(frame, photoOptions()).withFaceLandmarks().withFaceDescriptors();
        if (faces.length === 1) code = Array.from(faces[0].descriptor);
      } catch (e) { postMessage({ type: 'error', message: e.message }); }
      return postMessage({ type: 'enrolled', job: data.job, code });
    }
    const started = performance.now();
    draw(data.bitmap, 960);
    brighten();
    const reply = { type: 'slow', session: data.session, time: data.time, width: frame.width, height: frame.height };
    if (data.bodies && poseModel) reply.bodies = await scanBodies();
    if (data.objects && objectModel && started - lastObjects > 2500) {
      lastObjects = started;
      reply.things = await scanObjects();
    }
    if (started - lastFaces > 700) {
      lastFaces = started;
      reply.faces = await scanFaces(data.needCodes);
    }
    reply.ms = performance.now() - started;
    postMessage(reply);
  } catch (e) {
    postMessage({ type: 'error', message: e.message });
    postMessage({ type: 'slow', session: data.session, time: data.time });
  }
};
