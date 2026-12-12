import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { drawForm, MARIGOLD, TOTAL } from "@/features/home/formSheet";

/* ------------------------------------------------------------------ */
/* One 3D world behind the whole home page.                           */
/*                                                                    */
/* Twenty sheets of the bank form live in a fixed scene behind the    */
/* page. As the reader scrolls, the section in view chooses how they  */
/* stand, and they fly from one arrangement to the next:              */
/*                                                                    */
/*   hero       a pile on the desk; the top page fills itself in and  */
/*              a marigold ribbon (the voice) flows into it           */
/*   statement  pages drifting loose beside the quote                 */
/*   problem    all twenty fanned out: this is how long the form is   */
/*   story      a slow paper rain, far back, while the story plays    */
/*   desk       an orbit around the helper desk                       */
/*   safety     a curved wall, like a shield                          */
/*   who, about a quiet drift                                         */
/*   forms      a waving grid of pages                                */
/*   faq        a quiet drift                                         */
/*   closing    one neat stack: the form, done                        */
/*                                                                    */
/* Pages behind text stand far back, where fog fades them into the   */
/* page's own colour, so the words stay readable. Decorative only     */
/* (aria-hidden): every section still says everything in words.       */
/* Lazily loaded, and only where useCanRun3D allows.                  */
/* ------------------------------------------------------------------ */

const SHEETS = 20;
const TOP = SHEETS - 1;
const W = 1;
const H = 1.414;
const CAMERA_Z = 10;
const FOV = 30;

const INTRO_S = 2.4;
const STEP_S = 0.12;
const HOLD_S = 2.4;
const CYCLE_S = TOTAL * STEP_S + HOLD_S;

type Mode = "pile" | "drift" | "fan" | "rain" | "orbit" | "wall" | "grid" | "stack";

/** Which arrangement each section of the home page asks for. */
const SECTIONS: [id: string, mode: Mode][] = [
  ["statement", "drift"],
  ["problem", "fan"],
  ["story", "rain"],
  ["desk", "orbit"],
  ["safety", "wall"],
  ["who", "drift"],
  ["forms", "grid"],
  ["about", "drift"],
  ["faq", "drift"],
  ["closing", "stack"],
];

interface Pose {
  p: THREE.Vector3;
  r: THREE.Euler;
  s: number;
}

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - (1 - clamp01(t)) ** 3;
const hash = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * The pose of sheet `i` in arrangement `mode`, at time `t`. `vw`, `vh` are the
 * half-width and half-height of the view at depth 0, so places are given as
 * fractions of the screen and work at any window size.
 */
function poseOf(mode: Mode, i: number, t: number, vw: number, vh: number, out: Pose): Pose {
  // Converts a screen fraction at depth z into world units (further back = wider).
  const at = (nx: number, ny: number, z: number) => out.p.set(nx * vw * ((CAMERA_Z - z) / CAMERA_Z), ny * vh * ((CAMERA_Z - z) / CAMERA_Z), z);
  const u = i / (SHEETS - 1);
  switch (mode) {
    case "pile": {
      at(0.6, 0.06, 0.2);
      out.p.y += i * 0.022;
      out.p.x += Math.sin(i * 1.7) * 0.02;
      out.r.set(-1.08, 0, 0.55 + (i === TOP ? 0.02 : Math.sin(i * 2.3) * 0.035));
      out.s = 2.1;
      if (i === TOP) out.p.y += 0.04 + Math.sin(t * 1.3) * 0.015;
      return out;
    }
    case "drift": {
      at(0.38 + hash(i, 1) * 0.6, -0.85 + hash(i, 2) * 1.7, -2.5 - hash(i, 3) * 4);
      out.p.y += Math.sin(t * 0.35 + i) * 0.25;
      out.r.set(Math.sin(t * 0.2 + i) * 0.6 + hash(i, 4), t * 0.08 * (hash(i, 5) - 0.5) + hash(i, 6) * 3, hash(i, 7) * 2);
      out.s = 0.9;
      return out;
    }
    case "fan": {
      const a = THREE.MathUtils.lerp(-1.05, 1.05, u);
      at(0.62, -0.95, -3.2);
      out.p.x += Math.sin(a) * 2.7;
      out.p.y += Math.cos(a) * 2.7;
      out.p.z -= Math.abs(a) * 0.4 + i * 0.01;
      out.r.set(0, 0, -a);
      out.s = 1.25;
      return out;
    }
    case "rain": {
      const fall = (t * (0.25 + hash(i, 1) * 0.2) + hash(i, 2) * 3) % 3;
      at(-1 + hash(i, 3) * 2, 1.3 - fall * 0.95, -6 - hash(i, 4) * 3);
      out.r.set(t * (0.3 + hash(i, 5) * 0.4), t * (0.2 + hash(i, 6) * 0.3), hash(i, 7) * 6);
      out.s = 0.85;
      return out;
    }
    case "orbit": {
      const a = u * Math.PI * 2 + t * 0.18;
      at(0, 0, -6);
      out.p.x += Math.cos(a) * 5.4;
      out.p.y += Math.sin(a) * 1.4 + Math.sin(a * 2 + t) * 0.15;
      out.p.z += Math.sin(a) * 2.2;
      out.r.set(0.15, -a + Math.PI / 2, 0.1);
      out.s = 1.05;
      return out;
    }
    case "wall": {
      const col = i % 10;
      const row = Math.floor(i / 10);
      const a = THREE.MathUtils.lerp(-0.75, 0.75, col / 9);
      at(0, 0.1, -7);
      out.p.x += Math.sin(a) * 7.5;
      out.p.z += (1 - Math.cos(a)) * 4;
      out.p.y += (row - 0.5) * 1.75 + Math.sin(t * 0.8 + col * 0.6) * 0.06;
      out.r.set(0, -a, 0);
      out.s = 1.12;
      return out;
    }
    case "grid": {
      const col = i % 5;
      const row = Math.floor(i / 5);
      at(0, 0, -6.5);
      out.p.x += (col - 2) * 2.0;
      out.p.y += (1.5 - row) * 1.85;
      out.p.z += Math.sin(t * 1.1 - col * 0.7 - row * 0.5) * 0.55;
      out.r.set(Math.sin(t * 1.1 - col * 0.7 - row * 0.5) * 0.35 - 0.2, 0.25, 0);
      out.s = 1.05;
      return out;
    }
    case "stack": {
      at(0.02, -0.08, -3.4);
      out.p.z += i * 0.02;
      out.p.x += Math.sin(i * 1.7) * 0.025;
      out.p.y += Math.cos(i * 1.3) * 0.02;
      out.r.set(-0.15, 0.35, i === TOP ? 0.02 : Math.sin(i * 2.3) * 0.04);
      out.s = 1.9;
      return out;
    }
  }
}

/** Where each sheet hangs before the intro: scattered high across the screen. */
function introPose(i: number, vw: number, vh: number, out: Pose): Pose {
  out.p.set((-0.2 + hash(i, 11) * 1.3) * vw, (0.6 + hash(i, 12) * 0.9) * vh, -1 - hash(i, 13) * 4);
  out.r.set(hash(i, 14) * 6, hash(i, 15) * 6, hash(i, 16) * 6);
  out.s = 1.2;
  return out;
}

/** Pointer position over the window, -1..1, read every frame without re-rendering. */
function usePointer() {
  const p = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const move = (e: PointerEvent) => {
      p.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      p.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  return p;
}

/** The section under the middle of the screen, as an arrangement. Read every frame, cheaply. */
function useSectionMode() {
  const els = useRef<[HTMLElement, Mode][]>([]);
  useEffect(() => {
    const find = () => {
      els.current = SECTIONS.map(([id, mode]) => [document.getElementById(id), mode] as const).filter((x): x is [HTMLElement, Mode] => !!x[0]);
    };
    find();
    const timer = window.setInterval(find, 2000); // sections are lazy in places: look again now and then
    return () => window.clearInterval(timer);
  }, []);
  return () => {
    if (window.scrollY < window.innerHeight * 0.55) return "pile" as Mode;
    const mid = window.innerHeight * 0.5;
    let mode: Mode = "drift";
    for (const [el, m] of els.current) {
      const r = el.getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) mode = m;
    }
    return mode;
  };
}

function Sheets({ fogColor }: { fogColor: THREE.Color }) {
  const pointer = usePointer();
  const sectionMode = useSectionMode();
  const groups = useRef<(THREE.Group | null)[]>([]);
  const { scene, invalidate } = useThree((s) => ({ scene: s.scene, invalidate: s.invalidate }));
  const ribbonWeight = useRef(1);
  const lastScroll = useRef(0);
  const flutter = useRef(0);

  useEffect(() => {
    scene.fog = new THREE.Fog(fogColor, CAMERA_Z + 4, CAMERA_Z + 22); // light haze: far pages stay crisp
  }, [scene, fogColor]);

  const { ctx, texture } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 1448;
    const ctx = canvas.getContext("2d")!;
    drawForm(ctx, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return { ctx, texture };
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  const drawn = useRef(-1);
  useEffect(() => {
    document.fonts?.ready.then(() => {
      drawn.current = -1;
      invalidate();
    });
  }, [invalidate]);

  // Each sheet's live pose, and scratch objects reused every frame.
  const live = useMemo(() => Array.from({ length: SHEETS }, () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, ready: false })), []);
  const target: Pose = useMemo(() => ({ p: new THREE.Vector3(), r: new THREE.Euler(), s: 1 }), []);
  const tq = useMemo(() => new THREE.Quaternion(), []);
  const cam = useMemo(() => new THREE.Vector3(), []);
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.PlaneGeometry(W, H)), []);
  // A soft shadow under the pile and the finished stack, so the paper sits on the page instead of floating on it.
  const shadow = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(64, 64, 6, 64, 64, 64);
    grad.addColorStop(0, "rgba(0,0,0,0.55)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.22)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: "#0B1B4D" });
    return { tex, mat };
  }, []);
  useEffect(() => () => {
    shadow.tex.dispose();
    shadow.mat.dispose();
  }, [shadow]);
  const shadowMesh = useRef<THREE.Mesh>(null);
  const local = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => () => edges.dispose(), [edges]);
  // Two paper tones, shared by the sheets, so one change of opacity reaches them all.
  const papers = useMemo(
    () =>
      ["#FFFFFF", "#F7F2E8"].map(
        (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.95, transparent: true, opacity: 1 }),
      ),
    [],
  );
  useEffect(() => () => papers.forEach((p) => p.dispose()), [papers]);
  const topMat = useRef<THREE.MeshStandardMaterial>(null);
  const opacity = useRef(1);
  // On the dark theme white paper glares, so it is dimmer there.
  const dark = (fogColor.r + fogColor.g + fogColor.b) / 3 < 0.35;
  // One shared ink edge for every sheet: indigo on the light page, a faint ivory line on the dark one.
  const edgeMat = useMemo(() => new THREE.LineBasicMaterial({ color: dark ? "#F0F3FA" : "#0B1B4D", transparent: true, opacity: 0.38 }), [dark]);
  useEffect(() => () => edgeMat.dispose(), [edgeMat]);

  useFrame(({ clock, camera, viewport }, dt) => {
    const t = clock.getElapsedTime();
    const step = Math.min(dt, 0.25); // a slow frame still moves the paper its full way
    const vh = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAMERA_Z;
    const vw = vh * (viewport.width / viewport.height);
    const mode = sectionMode();

    // The top page writes itself only in the hero, after the pages have landed.
    const n = mode === "pile" && t > INTRO_S ? Math.min(TOTAL, Math.floor(((t - INTRO_S) % CYCLE_S) / STEP_S)) : TOTAL;
    if (n !== drawn.current) {
      drawn.current = n;
      drawForm(ctx, n);
      texture.needsUpdate = true;
    }

    // Scrolling fast makes the paper flutter a little.
    const sy = window.scrollY;
    flutter.current += ((sy - lastScroll.current) * 0.004 - flutter.current) * 0.15;
    lastScroll.current = sy;

    live.forEach((s, i) => {
      const g = groups.current[i];
      if (!g) return;
      if (!s.ready) {
        introPose(i, vw, vh, target);
        s.p.copy(target.p);
        s.q.setFromEuler(target.r);
        s.s = target.s;
        s.ready = true;
      }
      // The intro: the pages wait in the air, then land one after another.
      const landed = t > 0.3 + i * 0.07;
      if (landed) poseOf(mode, i, t, vw, vh, target);
      else introPose(i, vw, vh, target);
      const speed = mode === "pile" ? 2.6 + (i % 5) * 0.3 : 1.5 + (i % 7) * 0.18;
      const k = 1 - Math.exp(-step * speed);
      s.p.lerp(target.p, k);
      tq.setFromEuler(target.r);
      s.q.slerp(tq, k);
      s.s += (target.s - s.s) * k;
      g.position.copy(s.p);
      g.quaternion.copy(s.q);
      g.rotateZ(flutter.current * (hash(i, 9) - 0.5));
      g.scale.setScalar(s.s);
      // The shadow follows the bottom sheet, a little below it and wider.
      if (i === 0 && shadowMesh.current) {
        const sh = shadowMesh.current;
        sh.quaternion.copy(s.q);
        local.set(0.08, -0.1, -0.03).applyQuaternion(s.q).multiplyScalar(s.s);
        sh.position.copy(s.p).add(local);
        sh.scale.set(s.s * 1.7, s.s * 2.1, 1);
      }
    });

    ribbonWeight.current += ((mode === "pile" ? 1 : 0) - ribbonWeight.current) * 0.06;

    // Paper is solid only where it is the subject (the pile, the fan, the finished stack);
    // behind headings it turns see-through, so the words always win.
    const solid = mode === "pile" || mode === "fan" || mode === "stack";
    // White paper behind dark ink keeps text readable, so on the light page it can be strong;
    // on the dark page white behind light text would glare, so it stays softer there.
    const want = solid ? 1 : dark ? 0.45 : 0.85;
    opacity.current += (want - opacity.current) * Math.min(1, step * 3);
    for (const p of papers) {
      p.opacity = opacity.current;
      p.emissiveIntensity = dark ? 0.35 : 0.55;
      p.depthWrite = opacity.current > 0.95;
    }
    if (topMat.current) {
      topMat.current.opacity = opacity.current;
      topMat.current.depthWrite = opacity.current > 0.95;
    }
    edgeMat.opacity = (dark ? 0.18 : 0.38) * opacity.current;
    shadow.mat.opacity = (mode === "pile" || mode === "stack" ? (dark ? 0.55 : 0.4) : 0) * Math.min(1, t / 2.5);

    // The camera leans with the pointer: the depth is felt everywhere on the page.
    cam.set(pointer.current.x * 0.6, -pointer.current.y * 0.35, CAMERA_Z);
    camera.position.lerp(cam, 0.05);
    camera.lookAt(0, 0, 0);
  });

  return (
    <>
      <mesh ref={shadowMesh} material={shadow.mat} renderOrder={-1}>
        <planeGeometry args={[W, H]} />
      </mesh>
      {live.map((_, i) => (
        <group key={i} ref={(el) => (groups.current[i] = el)}>
          {i === TOP ? (
            <mesh>
              <planeGeometry args={[W, H]} />
              <meshStandardMaterial ref={topMat} map={texture} emissiveMap={texture} emissive="#ffffff" emissiveIntensity={0.7} roughness={0.9} side={THREE.DoubleSide} transparent />
            </mesh>
          ) : (
            <mesh material={papers[i % 3 === 0 ? 1 : 0]}>
              <boxGeometry args={[W, H, 0.004]} />
            </mesh>
          )}
          {/* A thin ink edge, so white paper still reads against the ivory page. */}
          <lineSegments geometry={edges} material={edgeMat} />
        </group>
      ))}
      <VoiceRibbon weight={ribbonWeight} background={fogColor} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* The voice: a voice-note waveform travelling into the top page.     */
/*                                                                    */
/* Speech is not a smooth sine: it comes in syllables (about 4-5 a    */
/* second), grouped into words with short pauses, each syllable a     */
/* burst of fast vibration. The wave is drawn like an oscilloscope    */
/* trace: one bright core line, a few fainter echo lines around it    */
/* that read as glow, and sparks where the sound reaches the paper    */
/* and turns into ink. It flows while the page is being written and   */
/* settles to a quiet hum in between. Fades out past the hero.        */
/* ------------------------------------------------------------------ */

/** Bars in the voice-note waveform, from the left edge to the paper. */
const BARS = 120;
const SPARKS = 90;

/** How loud speech is at time `x` seconds: syllable bursts inside words, quiet gaps between words. */
function speechEnvelope(x: number): number {
  const word = Math.floor(x / 0.9);
  const inWord = x - word * 0.9;
  const wordLen = 0.45 + hash(word, 21) * 0.3; // each word a different length, then a pause
  if (inWord > wordLen) return 0.05;
  const syl = Math.sin((inWord / wordLen) * Math.PI * (2 + Math.floor(hash(word, 22) * 3)));
  const stress = 0.55 + hash(word, 23) * 0.45;
  return 0.08 + Math.abs(syl) ** 1.2 * stress;
}

/**
 * The voice, drawn the way people know a voice: a voice-note waveform. Rounded
 * bars, mirrored above and below a centre line, tall on syllables and low in
 * the pauses between words, travelling from the left edge into the paper.
 * Each bar flickers a little, as real sound does. Loud while the page is
 * being written, a low murmur in between; sparks of ink where it meets the
 * paper. Fades out past the hero.
 */
function VoiceRibbon({ weight, background }: { weight: { current: number }; background: THREE.Color }) {
  const group = useRef<THREE.Group>(null);
  const bars = useMemo(() => {
    // A capsule: a bar with round ends, like the bars in a voice note.
    const shape = new THREE.Shape();
    const r = 0.5;
    shape.absarc(0, 0.5, r, 0, Math.PI, false);
    shape.absarc(0, -0.5, r, Math.PI, Math.PI * 2, false);
    const geo = new THREE.ShapeGeometry(shape, 6);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
    const mesh = new THREE.InstancedMesh(geo, mat, BARS);
    // The palette's own accent (--c-coral), deepening towards the paper.
    const mari = cssColor("--c-coral", MARIGOLD);
    const deep = mari.clone().offsetHSL(-0.04, 0.05, -0.12);
    const c = new THREE.Color();
    for (let i = 0; i < BARS; i++) {
      const u = i / (BARS - 1);
      c.copy(mari).lerp(deep, u ** 2 * 0.65);
      // Behind the headline the wave stays a soft tint, so the words always read (light and dark);
      // it takes its full colour only past the text, where it reaches the paper.
      const strength = u < 0.6 ? 0.22 : u < 0.78 ? THREE.MathUtils.lerp(0.22, 1, (u - 0.6) / 0.18) : 1;
      c.lerp(background, 1 - strength * Math.min(1, u * 3.2));
      mesh.setColorAt(i, c);
    }
    mesh.frustumCulled = false;
    return mesh;
  }, [background]);
  const sparks = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    const m = new THREE.PointsMaterial({ color: MARIGOLD, size: 0.045, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false });
    return new THREE.Points(g, m);
  }, []);
  useEffect(
    () => () => {
      bars.geometry.dispose();
      (bars.material as THREE.Material).dispose();
      sparks.geometry.dispose();
      (sparks.material as THREE.Material).dispose();
    },
    [bars, sparks],
  );
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  const level = useRef(0);

  useFrame(({ clock, viewport }, dt) => {
    const t = clock.getElapsedTime();
    const vh = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * CAMERA_Z;
    const vw = vh * (viewport.width / viewport.height);
    const sx = -1.12 * vw;
    const sy = 0.3 * vh;
    const ex = 0.3 * vw;
    const ey = 0.1 * vh;
    const writing = t > INTRO_S && (t - INTRO_S) % CYCLE_S < TOTAL * STEP_S;
    const appear = easeOut((t - 1.2) / 1.6) * weight.current;
    // Swells up when speaking starts and dies down after, never snapping.
    level.current += ((writing ? 1 : 0.16) - level.current) * Math.min(1, dt * 4);
    const flow = t * 1.1; // the sound travels left to right, into the paper
    const step = (ex - sx) / (BARS - 1);
    const barW = Math.max(0.018, step * 0.5);
    const frame = Math.floor(t * 18); // the flicker changes about 18 times a second, like a level meter

    for (let i = 0; i < BARS; i++) {
      const u = i / (BARS - 1);
      const ends = Math.sin(Math.PI * Math.min(1, u * 1.06)) ** 0.7 * (1 - u * 0.45);
      const along = u * 3.4 - flow;
      const env = speechEnvelope(along);
      const flicker = 0.62 + hash(i, frame) * 0.38;
      const half = Math.max(barW * 0.5, 0.4 * env * flicker * ends * level.current * appear);
      const x = sx + i * step;
      const y = THREE.MathUtils.lerp(sy, ey, u ** 1.2) + Math.sin(u * 3.2 + t * 0.5) * 0.05;
      v.set(x, y, 0.5);
      sc.set(barW, Math.max(0.001, half * 2 - barW), 1);
      bars.setMatrixAt(i, m4.compose(v, q, sc));
    }
    bars.instanceMatrix.needsUpdate = true;
    (bars.material as THREE.MeshBasicMaterial).opacity = 0.95 * appear;

    // Sparks where the voice meets the paper: tiny flecks spraying into the page while it is written.
    const sp = sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < SPARKS; i++) {
      const life = (t * 1.6 + hash(i, 31)) % 1;
      const a = hash(i, 32) * Math.PI * 2;
      const r = life * (0.25 + hash(i, 33) * 0.35);
      sp.setXYZ(i, ex + 0.1 + Math.cos(a) * r * 0.6 + life * 0.25, ey + Math.sin(a) * r * 0.5, 0.5 + hash(i, 34) * 0.2);
    }
    sp.needsUpdate = true;
    (sparks.material as THREE.PointsMaterial).opacity = (writing ? 0.85 : 0) * appear;
    if (group.current) group.current.visible = appear > 0.01;
  });

  return (
    <group ref={group}>
      <primitive object={bars} />
      <primitive object={sparks} />
    </group>
  );
}

/** A colour token from the stylesheet ("R G B" channels), or the fallback. */
function cssColor(name: string, fallback: string): THREE.Color {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/).map(Number);
  return raw.length === 3 && raw.every(Number.isFinite) ? new THREE.Color().setRGB(raw[0]! / 255, raw[1]! / 255, raw[2]! / 255, THREE.SRGBColorSpace) /* page colours are sRGB */ : new THREE.Color(fallback);
}

/** The page's background colour (light or dark theme), kept up to date when the theme changes. */
function usePageBackground(): THREE.Color {
  const read = () => {
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--c-bg").trim().split(/\s+/).map(Number);
    return raw.length === 3 && raw.every(Number.isFinite) ? new THREE.Color().setRGB(raw[0]! / 255, raw[1]! / 255, raw[2]! / 255, THREE.SRGBColorSpace) /* page colours are sRGB */ : new THREE.Color("#FBF6EC");
  };
  const [c, setC] = useState(read);
  useEffect(() => {
    const mo = new MutationObserver(() => setC(read()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onScheme = () => setC(read());
    mq?.addEventListener("change", onScheme);
    return () => {
      mo.disconnect();
      mq?.removeEventListener("change", onScheme);
    };
  }, []);
  return c;
}

/** The fixed canvas behind the home page. Stops drawing while the tab is hidden. */
export default function HomeWorld3D() {
  const background = usePageBackground();
  const [visible, setVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const on = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return (
    <div aria-hidden="true" className="world-3d pointer-events-none fixed inset-0 -z-10">
      <Canvas
        flat
        dpr={[1, 1.75]}
        frameloop={visible ? "always" : "never"}
        camera={{ position: [0, 0, CAMERA_Z], fov: FOV }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <ambientLight intensity={0.9} />
        <directionalLight position={[2, 4, 8]} intensity={0.8} />
        <Sheets fogColor={background} />
      </Canvas>
    </div>
  );
}
