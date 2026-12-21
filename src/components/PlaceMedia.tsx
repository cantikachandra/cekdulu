import { useEffect, useState } from 'react';
import { getFallbackPlaceImage } from '../lib/placeImages';
import type { PlaceCategory, PlacePhotoAttribution } from '../types/cekdulu';

interface PlaceMediaProps {
  src?: string;
  alt: string;
  title: string;
  category: PlaceCategory;
  fallbackSeed?: string;
  svgTheme?: 'warm_noodle' | 'cream_kopi';
  attribution?: PlacePhotoAttribution;
  className?: string;
}

export function PlaceMedia({
  src,
  alt,
  title,
  category,
  fallbackSeed,
  attribution,
  className = 'w-full h-48',
}: PlaceMediaProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const useLivePhoto = Boolean(src && !imgError);
  const displaySrc = useLivePhoto
    ? src!
    : getFallbackPlaceImage(category, fallbackSeed || title);

  return (
    <div className={`relative overflow-hidden bg-[#F7EFE5] ${className}`}>
      <img
        src={displaySrc}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          if (useLivePhoto) {
            setImgError(true);
          }
        }}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
      {useLivePhoto && attribution ? (
        <div className="absolute bottom-1.5 right-1.5 max-w-[85%] rounded-md bg-black/65 px-2 py-0.5 text-[10px] text-white backdrop-blur-xs truncate">
          {attribution.uri ? (
            <a
              href={attribution.uri}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="hover:underline"
            >
              Foto: {attribution.displayName}
            </a>
          ) : (
            <span>Foto: {attribution.displayName}</span>
          )}
        </div>
      ) : !useLivePhoto ? (
        <div className="absolute bottom-1.5 right-1.5 rounded-md bg-black/50 px-2 py-0.5 text-[10px] text-white/95 backdrop-blur-xs">
          Ilustrasi
        </div>
      ) : null}
    </div>
  );
}
