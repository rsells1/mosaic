import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Center, Text3D } from '@react-three/drei';
import * as THREE from 'three';
import fontUrl from 'three/examples/fonts/helvetiker_bold.typeface.json?url';
import { MATERIALS } from '@/lib/layers';

function starGeometry(points = 14, outer = 1, inner = 0.78, depth = 0.28) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= points * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 4,
  });
  geometry.center();
  return geometry;
}

function blobGeometry() {
  const geometry = new THREE.IcosahedronGeometry(1, 24);
  const pos = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 2.4) * Math.cos(v.y * 2.1) * Math.sin(v.z * 2.7);
    v.multiplyScalar(1 + n * 0.22);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function Geometry({ shape }) {
  const custom = useMemo(() => {
    if (shape === 'badge') return starGeometry();
    if (shape === 'blob') return blobGeometry();
    return null;
  }, [shape]);
  if (custom) return <primitive object={custom} attach="geometry" />;
  switch (shape) {
    case 'sphere':
      return <sphereGeometry args={[1, 96, 96]} />;
    case 'knot':
      return <torusKnotGeometry args={[0.72, 0.26, 260, 40]} />;
    case 'coin':
      return <cylinderGeometry args={[1, 1, 0.22, 96]} />;
    case 'cube':
      return <boxGeometry args={[1.4, 1.4, 1.4, 8, 8, 8]} />;
    case 'capsule':
      return <capsuleGeometry args={[0.55, 1, 16, 48]} />;
    case 'ring':
      return <torusGeometry args={[0.9, 0.12, 48, 160]} />;
    case 'cone':
      return <coneGeometry args={[0.9, 1.6, 96]} />;
    default:
      return <torusGeometry args={[0.78, 0.34, 64, 160]} />;
  }
}

export function Material({ material, color, selected }) {
  const preset = MATERIALS[material] || MATERIALS.chrome;
  return (
    <meshPhysicalMaterial
      color={color || preset.color}
      metalness={preset.metalness}
      roughness={preset.roughness}
      transmission={preset.transmission || 0}
      thickness={preset.thickness || 0}
      ior={1.45}
      iridescence={preset.iridescence || 0}
      clearcoat={1}
      clearcoatRoughness={0.1}
      emissive={preset.emissive ? color || preset.color : selected ? '#2f5bff' : '#000000'}
      emissiveIntensity={preset.emissive ? 1.6 : selected ? 0.15 : 0}
      transparent={Boolean(preset.transmission)}
    />
  );
}

// One 3D element: a shape or extruded type, lit for an ad, turning if asked.
export function Element({ layer, scale = 1, selected = false }) {
  const group = useRef(null);
  useFrame((_, delta) => {
    if (!group.current) return;
    group.current.rotation.x = layer.rx || 0;
    group.current.rotation.z = layer.rz || 0;
    if (layer.spin) group.current.rotation.y += delta * 0.6;
    else group.current.rotation.y = layer.ry || 0;
  });

  if (layer.type === 'text3d') {
    return (
      <group ref={group} scale={scale}>
        <Center>
          <Text3D
            font={fontUrl}
            size={0.62}
            height={Math.max(0.05, layer.depth ?? 0.3)}
            curveSegments={10}
            bevelEnabled
            bevelThickness={0.035}
            bevelSize={0.02}
            bevelSegments={5}
          >
            {String(layer.text || ' ').slice(0, 24)}
            <Material material={layer.material} color={layer.color} selected={selected} />
          </Text3D>
        </Center>
      </group>
    );
  }

  return (
    <group ref={group} scale={scale}>
      <mesh castShadow>
        <Geometry shape={layer.shape} />
        <Material material={layer.material} color={layer.color} selected={selected} />
      </mesh>
    </group>
  );
}
