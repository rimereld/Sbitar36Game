// Webcam hand tracking with MediaPipe Hand Landmarker (runs locally, in the browser).
// Produces a cursor (midpoint of thumb & index tip) and a pinch state with hysteresis,
// plus the raw wrist height used by the CPR minigame.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export class HandTracker {
  constructor() { this.hl = null; this.video = null; this.lastT = -1; this.seenAt = 0; this.wristY = null; this.status = 'off'; }

  async start(onStatus = () => {}) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser blocks the camera here. Open the game in Chrome or Edge.');
    onStatus('Asking for camera access…');
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
    const box = document.createElement('div'); box.id = 'camPreview';
    const v = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = stream;
    const s = document.createElement('span'); s.textContent = 'Camera';
    box.append(v, s); document.body.append(box); this.video = v; this.label = s;
    await v.play();
    onStatus('Loading the hand tracker (about 8 MB)…');
    const mp = await import(/* @vite-ignore */ MP + '/vision_bundle.mjs');
    const fs = await mp.FilesetResolver.forVisionTasks(MP + '/wasm');
    const opt = d => ({ baseOptions: { modelAssetPath: MODEL, delegate: d }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
    try { this.hl = await mp.HandLandmarker.createFromOptions(fs, opt('GPU')); } catch { this.hl = await mp.HandLandmarker.createFromOptions(fs, opt('CPU')); }
    this.status = 'on';
  }

  /** Update `pointer` ({x,y,down,has} in viewport px) from the newest video frame. */
  poll(now, pointer) {
    const v = this.video;
    if (!this.hl || !v || v.readyState < 2 || v.currentTime === this.lastT) return;
    this.lastT = v.currentTime;
    let r; try { r = this.hl.detectForVideo(v, now); } catch { return; }
    const L = r?.landmarks?.[0];
    if (!L) {
      if (now - this.seenAt > 350) { pointer.has = false; pointer.down = false; this.wristY = null; }
      this.label.textContent = 'No hand. Show one hand';
      return;
    }
    this.seenAt = now;
    const map = v2 => Math.min(1, Math.max(0, (v2 - 0.12) / 0.76));
    const tx = map(1 - (L[4].x + L[8].x) / 2) * innerWidth, ty = map((L[4].y + L[8].y) / 2) * innerHeight;
    if (!pointer.has) { pointer.x = tx; pointer.y = ty; } else { pointer.x += (tx - pointer.x) * 0.5; pointer.y += (ty - pointer.y) * 0.5; }
    pointer.has = true;
    const d = (a, b) => Math.hypot(L[a].x - L[b].x, L[a].y - L[b].y);
    const ratio = d(4, 8) / (d(0, 9) || 1);
    if (pointer.down) { if (ratio > 0.42) pointer.down = false; } else if (ratio < 0.27) pointer.down = true;
    this.wristY = (L[0].y + L[9].y) / 2; // palm centre height, 0 top .. 1 bottom
    this.label.textContent = pointer.down ? 'Pinch: gripping' : 'Hand found';
  }
}
