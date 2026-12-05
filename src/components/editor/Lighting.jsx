import { Environment, Lightformer } from '@react-three/drei';

// A studio light rig built from local light panels, so chrome and glass have
// something to reflect without downloading an HDR.
export default function Lighting({ intensity = 1 }) {
  return (
    <>
      <ambientLight intensity={0.35 * intensity} />
      <directionalLight position={[3, 4, 5]} intensity={1.6 * intensity} />
      <directionalLight position={[-4, -2, 2]} intensity={0.5 * intensity} color="#7d97ff" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} position={[0, 4, -6]} scale={[12, 2, 1]} />
        <Lightformer form="rect" intensity={2} position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} color="#9fb4ff" />
        <Lightformer form="rect" intensity={2} position={[5, 1, -1]} rotation-y={-Math.PI / 2} scale={[8, 3, 1]} color="#ffb39f" />
        <Lightformer form="ring" intensity={4} position={[0, 0, 6]} scale={3} />
        <Lightformer form="rect" intensity={1} position={[0, -5, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} color="#202030" />
      </Environment>
    </>
  );
}
