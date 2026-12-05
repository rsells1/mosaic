import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, RoundedBox, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { loadImage } from '@/lib/layers';
import Lighting from '@/components/editor/Lighting';
import { Element } from '@/components/editor/Shape3D';

const SAMPLE = [
  { top: '#2f5bff', bottom: '#120a3a', kicker: 'NEW DROP', line: 'Glow that\nlasts all day', cta: 'Shop now' },
  { top: '#ff6b4a', bottom: '#3a0d12', kicker: '48 HRS ONLY', line: '40% off\neverything', cta: 'Claim offer' },
  { top: '#16c79a', bottom: '#062a24', kicker: 'REAL REVIEW', line: '"I stopped\nhitting snooze"', cta: 'Try it free' },
  { top: '#a855f7', bottom: '#1e0b33', kicker: 'BEFORE / AFTER', line: 'Day 1 vs\nDay 30', cta: 'See results' },
  { top: '#f5c451', bottom: '#33240a', kicker: 'BESTSELLER', line: 'The one\neveryone asks for', cta: 'Get yours' },
];

// A stand-in ad drawn on a canvas, for accounts that have not rendered yet.
function sampleTexture(ad) {
  const canvas = document.createElement('canvas');
  canvas.width = 540;
  canvas.height = 960;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 540, 960);
  g.addColorStop(0, ad.top);
  g.addColorStop(1, ad.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 540, 960);
  const r = ctx.createRadialGradient(380, 380, 20, 380, 380, 380);
  r.addColorStop(0, 'rgba(255,255,255,0.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = r;
  ctx.fillRect(0, 0, 540, 960);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '700 26px "Inter Tight", system-ui, sans-serif';
  ctx.fillText(ad.kicker, 44, 90);
  ctx.fillStyle = '#fff';
  ctx.font = '900 68px "Archivo Black", "Inter Tight", system-ui, sans-serif';
  ad.line.split('\n').forEach((line, i) => ctx.fillText(line, 44, 620 + i * 76));
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.roundRect(44, 820, 220, 70, 35);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = '700 26px "Inter Tight", system-ui, sans-serif';
  ctx.fillText(ad.cta, 74, 865);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function useCardTextures(urls) {
  const samples = useMemo(() => SAMPLE.map(sampleTexture), []);
  const [textures, setTextures] = useState(samples);
  useEffect(() => {
    let live = true;
    Promise.all(
      urls.slice(0, 5).map((url) =>
        loadImage(url)
          .then((img) => {
            const tex = new THREE.Texture(img);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.needsUpdate = true;
            return tex;
          })
          .catch(() => null)
      )
    ).then((loaded) => {
      if (!live) return;
      setTextures(samples.map((sample, i) => loaded[i] || sample));
    });
    return () => {
      live = false;
    };
  }, [urls, samples]);
  return textures;
}

const CARDS = [
  { pos: [-1.9, 0.2, -0.6], rot: [0, 0.45, -0.06], scale: 0.95 },
  { pos: [0, 0.35, 0.4], rot: [0, 0.05, 0.02], scale: 1.12 },
  { pos: [1.95, 0.05, -0.4], rot: [0, -0.42, 0.05], scale: 0.98 },
  { pos: [-0.95, -0.25, -1.9], rot: [0, 0.25, 0.04], scale: 0.85 },
  { pos: [1.05, 0.6, -2.1], rot: [0, -0.2, -0.04], scale: 0.85 },
];

function AdCard({ texture, pos, rot, scale, index }) {
  const w = 1.2 * scale;
  const h = w * (16 / 9);
  if (texture?.image && texture.image.width) {
    const imgAspect = texture.image.width / texture.image.height;
    const boxAspect = w / h;
    if (imgAspect > boxAspect) {
      texture.repeat.set(boxAspect / imgAspect, 1);
      texture.offset.set((1 - boxAspect / imgAspect) / 2, 0);
    }
  }
  return (
    <Float speed={1.4 + index * 0.15} rotationIntensity={0.25} floatIntensity={0.6}>
      <group position={pos} rotation={rot}>
        <RoundedBox args={[w + 0.04, h + 0.04, 0.03]} radius={0.06} smoothness={4} position={[0, 0, -0.025]}>
          <meshPhysicalMaterial color="#ffffff" metalness={0.2} roughness={0.15} transmission={0.6} thickness={0.4} transparent opacity={0.35} />
        </RoundedBox>
        <mesh>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
      </group>
    </Float>
  );
}

function Parallax({ children }) {
  const group = useRef(null);
  useFrame((state) => {
    if (!group.current) return;
    const { x, y } = state.pointer;
    group.current.rotation.y = THREE.MathUtils.lerp(group.current.rotation.y, x * 0.25, 0.05);
    group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, -y * 0.12, 0.05);
  });
  return <group ref={group}>{children}</group>;
}

const ORBS = [
  { layer: { type: 'shape3d', shape: 'knot', material: 'chrome', color: '#e8ecf4', rx: 0.3, ry: 0.4, rz: 0, spin: true }, pos: [-2.6, 1.55, 0.4], scale: 0.42 },
  { layer: { type: 'shape3d', shape: 'sphere', material: 'glass', color: '#cfe3ff', rx: 0, ry: 0, rz: 0, spin: false }, pos: [2.6, 1.45, 0.6], scale: 0.38 },
  { layer: { type: 'shape3d', shape: 'coin', material: 'gold', color: '#f5c451', rx: 1.2, ry: 0.4, rz: 0.3, spin: true }, pos: [0.95, -1.75, 1.2], scale: 0.32 },
  { layer: { type: 'shape3d', shape: 'badge', material: 'neon', color: '#ff2fd0', rx: 0.2, ry: -0.3, rz: 0.2, spin: true }, pos: [-1.6, -1.6, 1], scale: 0.3 },
  { layer: { type: 'shape3d', shape: 'blob', material: 'pearl', color: '#fff4fb', rx: 0, ry: 0, rz: 0, spin: true }, pos: [2.9, -1.0, -1.2], scale: 0.36 },
];

export default function Hero3D({ covers = [] }) {
  const textures = useCardTextures(covers);
  return (
    <Canvas dpr={[1, 2]} camera={{ position: [0.4, 0, 8.6], fov: 42 }} gl={{ antialias: true, alpha: true }}>
      <Lighting intensity={1.1} />
      <Suspense fallback={null}>
        <Parallax>
          {CARDS.map((card, i) => (
            <AdCard key={i} index={i} texture={textures[i]} {...card} />
          ))}
          {ORBS.map((orb, i) => (
            <Float key={i} speed={2 + i * 0.3} rotationIntensity={0.8} floatIntensity={1.2}>
              <group position={orb.pos}>
                <Element layer={orb.layer} scale={orb.scale} />
              </group>
            </Float>
          ))}
        </Parallax>
      </Suspense>
      <Sparkles count={80} scale={[10, 6, 6]} size={2} speed={0.3} opacity={0.5} color="#b9c7ff" />
    </Canvas>
  );
}
