import { memo, useEffect, useState } from 'react';
import { buildTransformUrl, parseWixMediaUrl } from '@/components/ui/image-helpers';

const STORED_FILE = /^https:\/\/base44\.app\/api\/apps\/([^/]+)\/files\/mp\/public\/[^/]+\/([^/?#]+)$/;

/**
 * Creator portraits are stored at 2304x4096, about 1.5 MB each. The field shows 62 of them,
 * so this asks the image service for a crop at the size on screen, about 13 KB for a field tile.
 */
function sizedUrl(src, width, height, focalPoint) {
  const stored = String(src || '').match(STORED_FILE);
  const canonical = stored ? `https://media.base44.com/images/public/${stored[1]}/${stored[2]}` : src;
  const parsed = parseWixMediaUrl(canonical);
  if (!parsed) return src;
  return buildTransformUrl(parsed, { width, height, crop: true, focalPoint, quality: 80 });
}

/** Sizes are the pixels to request. Falls back to the full file if the resized one fails. */
export default memo(function CreatorImage({ src, width, height, focalPoint, alt = '', className, ...props }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <img
      src={failed ? src : sizedUrl(src, width, height, focalPoint)}
      alt={alt}
      draggable={false}
      onError={() => setFailed(true)}
      className={className}
      {...props}
    />
  );
});
