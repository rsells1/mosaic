import VideoTile from '@/components/VideoTile';
import { WALL_TILES } from '@/lib/media';

export default function BentoWall() {
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-2">
        <VideoTile
          src={WALL_TILES[0].src}
          caption={WALL_TILES[0].caption}
          alt="AI creator talking to camera in a product ad"
          className="aspect-[3/4]"
          showPlay
        />
        <VideoTile
          src={WALL_TILES[1].src}
          caption={WALL_TILES[1].caption}
          alt="Product ad frame of a serum bottle"
          className="aspect-square"
          showPlay
        />
      </div>
      <div className="flex flex-col gap-2 pt-10">
        <VideoTile
          src={WALL_TILES[2].src}
          caption={WALL_TILES[2].caption}
          alt="Unboxing ad frame with sneakers"
          className="aspect-square"
          showPlay
        />
        <VideoTile
          src={WALL_TILES[3].src}
          caption={WALL_TILES[3].caption}
          alt="Product ad frame of a coffee bag"
          className="aspect-[3/4]"
          showPlay
        />
      </div>
    </div>
  );
}