import { useEffect, useState } from 'react';
import { Coffee, UtensilsCrossed } from 'lucide-react';
import type { PlaceCategory, PlacePhotoAttribution } from '../types/cekdulu';

interface PlaceMediaProps {
  src?: string;
  alt: string;
  title: string;
  category: PlaceCategory;
  svgTheme?: 'warm_noodle' | 'cream_kopi';
  attribution?: PlacePhotoAttribution;
  className?: string;
}

export function PlaceMedia({
  src,
  alt,
  title,
  category,
  svgTheme,
  attribution,
  className = 'w-full h-48',
}: PlaceMediaProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (src && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-[#F7EFE5] ${className}`}>
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {attribution && (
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
        )}
      </div>
    );
  }

  const isCoffee = svgTheme === 'cream_kopi' || category === 'Kafe Belajar' || category === 'Kedai Kopi';

  return (
    <div
      className={`relative overflow-hidden flex flex-col items-center justify-center p-5 text-center ${
        isCoffee
          ? 'bg-gradient-to-br from-[#FFF3E0] via-[#FDE6C4] to-[#F5D0A9]'
          : 'bg-gradient-to-br from-[#FFF7ED] via-[#FFEDD5] to-[#FED7AA]'
      } ${className}`}
    >
      <div className="w-12 h-12 rounded-2xl bg-white/85 border border-orange-200/70 flex items-center justify-center text-orange-600 mb-2.5 shadow-xs">
        {isCoffee ? <Coffee className="w-6 h-6" /> : <UtensilsCrossed className="w-6 h-6" />}
      </div>
      <p className="font-display text-sm font-semibold text-[#1E1611] line-clamp-1 max-w-[220px]">
        {title}
      </p>
      <p className="text-xs text-[#6B5B51] mt-0.5">{category}</p>
    </div>
  );
}
