import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Edges, Float, Html, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { drawText, ensureFont, loadImage } from '@/lib/layers';
import { Element } from '@/components/editor/Shape3D';
import Lighting from '@/components/editor/Lighting';

const FRAME_W = 3;

function useImageTexture(src) {
  const [texture, setTexture] = useState(null);
  useEffect(() => {
    if (!src) return undefined;
    let live = true;
    loadImage(src)
      .then((img) => {
        if (!live) return;
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        setTexture(tex);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [src]);
  return texture;
}

function useTextTexture(layer, frameWpx, w, h) {
  const [texture, setTexture] = useState(null);
  useEffect(() => {
    if (!layer) return undefined;
    let live = true;
    ensureFont(layer).then(() => {
      if (!live) return;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(2, Math.round(w));
      canvas.height = Math.max(2, Math.round(h));
      drawText(canvas.getContext('2d'), layer, canvas.width, canvas.height, frameWpx);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      setTexture(tex);
    });
    return () => {
      live = false;
    };
  }, [layer, frameWpx, w, h]);
  return texture;
}

function coverRepeat(texture, boxAspect) {
  if (!texture?.image) return;
  const imgAspect = texture.image.width / texture.image.height;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  if (imgAspect > boxAspect) {
    texture.repeat.set(boxAspect / imgAspect, 1);
    texture.offset.set((1 - boxAspect / imgAspect) / 2, 0);
  } else {
    texture.repeat.set(1, imgAspect / boxAspect);
    texture.offset.set(0, (1 - imgAspect / boxAspect) / 2);
  }
  texture.needsUpdate = true;
}

function Plane({ layer, doc, z, selected, onSelect, showLabel }) {
  const frameH = FRAME_W * (doc.height / doc.width);
  const w = layer.w * FRAME_W;
  const h = layer.h * frameH;
  const x = (layer.x + layer.w / 2) * FRAME_W - FRAME_W / 2;
  const y = frameH / 2 - (layer.y + layer.h / 2) * frameH;
  const pxScale = 1080 / FRAME_W;
  const image = useImageTexture(layer.type === 'image' ? layer.src : '');
  const text = useTextTexture(layer.type === 'text' ? layer : null, 1080, w * pxScale, h * pxScale);
  const map = layer.type === 'image' ? image : text;
  useMemo(() => {
    if (layer.type === 'image' && image) coverRepeat(image, layer.w * doc.width / (layer.h * doc.height));
  }, [image, layer, doc]);

  const rotation = [0, 0, (-(layer.rotation || 0) * Math.PI) / 180];

  if (layer.type === 'shape3d' || layer.type === 'text3d') {
    const scale = layer.type === 'text3d'
      ? Math.min((w * 0.9) / (Math.max(1, String(layer.text).length) * 0.4), h / 0.75)
      : Math.min(w, h) / 2.3;
    return (
      <group position={[x, y, z]} onClick={(event) => { event.stopPropagation(); onSelect(layer.id); }}>
        <Float speed={2} rotationIntensity={0.3} floatIntensity={0.4}>
          <Element layer={layer} scale={scale} selected={selected} />
        </Float>
        {showLabel ? <Label layer={layer} y={h / 2} selected={selected} /> : null}
      </group>
    );
  }

  return (
    <group position={[x, y, z]} rotation={rotation}>
      <mesh onClick={(event) => { event.stopPropagation(); onSelect(layer.id); }}>
        <planeGeometry args={[w, h]} />
        {map ? (
          <meshBasicMaterial map={map} transparent opacity={layer.opacity ?? 1} side={THREE.DoubleSide} toneMapped={false} />
        ) : (
          <meshBasicMaterial color="#1b1b26" transparent opacity={0.6} side={THREE.DoubleSide} />
        )}
        <Edges color={selected ? '#7d97ff' : '#ffffff'} transparent opacity={selected ? 1 : 0.18} />
      </mesh>
      {showLabel ? <Label layer={layer} y={h / 2} selected={selected} /> : null}
    </group>
  );
}

function Label({ layer, y, selected }) {
  return (
    <Html position={[0, y + 0.08, 0]} center distanceFactor={5} zIndexRange={[10, 0]}>
      <span
        className={`whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[11px] ${
          selected ? 'bg-[#2f5bff] text-white' : 'bg-black/60 text-white/80'
        }`}
      >
        {layer.name}
      </span>
    </Html>
  );
}

function Rig({ spread }) {
  const group = useRef(null);
  useFrame((state) => {
    if (!group.current) return;
    const t = state.clock.elapsedTime;
    group.current.position.y = Math.sin(t * 0.6) * 0.04;
  });
  return <group ref={group}>{spread}</group>;
}

export default function Exploded({ doc, selected, onSelect, gap = 0.55 }) {
  const visible = doc.layers.filter((layer) => layer.visible);
  const depth = (visible.length - 1) * gap;
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [6.2, 2.2, 7.4], fov: 38 }}
      gl={{ antialias: true, alpha: true }}
      onPointerMissed={() => onSelect('')}
    >
      <color attach="background" args={['#07070b']} />
      <fog attach="fog" args={['#07070b', 9, 20]} />
      <Lighting intensity={1} />
      <Suspense fallback={null}>
        <Rig
          spread={visible.map((layer, index) => (
            <Plane
              key={layer.id}
              layer={layer}
              doc={doc}
              z={index * gap - depth / 2}
              selected={layer.id === selected}
              onSelect={onSelect}
              showLabel
            />
          ))}
        />
      </Suspense>
      <Sparkles count={70} scale={[9, 6, 9]} size={1.6} speed={0.25} opacity={0.35} color="#9fb4ff" />
      <gridHelper args={[20, 40, '#1e2033', '#14151f']} position={[0, -(FRAME_W * (doc.height / doc.width)) / 2 - 0.6, 0]} />
      <OrbitControls enableDamping makeDefault autoRotate autoRotateSpeed={0.35} minDistance={3} maxDistance={18} target={[0, 0, 0]} />
    </Canvas>
  );
}
