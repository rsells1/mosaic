const COLORS = {
  hook: 'bg-[#FF6B4A]',
  talking_head: 'bg-[#2F5BFF]',
  broll: 'bg-[#9A9AA4]',
  text_card: 'bg-[#A9BCFF]',
};

export default function SceneStrip({ scenes = [] }) {
  if (scenes.length === 0) return null;

  return (
    <div className="mt-3 flex h-1.5 gap-[2px] overflow-hidden rounded-full" aria-hidden="true">
      {scenes.map((scene, index) => (
        <div
          key={`${scene.type}-${index}`}
          style={{ flexGrow: Math.max(1, Number(scene.duration_s) || 1) }}
          className={`rounded-full ${index === 0 ? COLORS.hook : COLORS[scene.type] || COLORS.broll}`}
        />
      ))}
    </div>
  );
}