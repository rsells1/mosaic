import { useEffect } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { snapshots } from '@/lib/layers';
import { Element } from '@/components/editor/Shape3D';
import Lighting from '@/components/editor/Lighting';

// Sizes the element to fill its box: shapes by height, type by its length.
function Fitted({ layer }) {
  const { viewport } = useThree();
  let scale;
  if (layer.type === 'text3d') {
    const chars = Math.max(1, String(layer.text || ' ').length);
    scale = Math.min((viewport.width * 0.88) / (chars * 0.4), (viewport.height * 0.8) / 0.72);
  } else {
    scale = (Math.min(viewport.width, viewport.height) / 2.4) * 0.92;
  }
  return <Element layer={layer} scale={scale} />;
}

// A 3D layer on the stage: its own transparent WebGL canvas inside the layer's
// box. The canvas is registered so export can paint it into the PNG.
export default function Layer3D({ layer }) {
  useEffect(() => {
    const id = layer.id;
    return () => snapshots.delete(id);
  }, [layer.id]);

  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
      camera={{ position: [0, 0, 4], fov: 35 }}
      onCreated={({ gl }) => snapshots.set(layer.id, gl.domElement)}
      style={{ pointerEvents: 'none', width: '100%', height: '100%' }}
    >
      <Lighting />
      <Fitted layer={layer} />
    </Canvas>
  );
}
