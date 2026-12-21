import { useEffect, useState } from 'react';
import { ImageOff, RefreshCw } from 'lucide-react';
import type { PlaceCategory, PlacePhotoAttribution } from '../types/cekdulu';

interface PlaceMediaProps {
  src?: string;
  alt: string;
  title?: string;
  category?: PlaceCategory;
  svgTheme?: 'warm_noodle' | 'cream_kopi';
  attribution?: PlacePhotoAttribution;
  className?: string;
}

export function PlaceMedia({
  src,
  alt,
  attribution,
  className = 'w-full h-48',
}: PlaceMediaProps) {
  const [imgError, setImgError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setImgError(false);
    setRetryCount(0);
  }, [src]);

  const showLivePhoto = Boolean(src && !imgError);

  return (
    <div className={`relative overflow-hidden bg-[#F7EFE5] ${className}`}>
      {showLivePhoto ? (
        <>
          <img
            key={`${src}_${retryCount}`}
            src={src}
            alt={alt}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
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
        </>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 px-3 text-center text-[#8B786B] bg-[#F5EDE3]">
          <ImageOff className="w-5 h-5 text-[#B49F90]" />
          <span className="text-[11px] font-medium leading-tight">
            {src ? 'Foto Google Maps gagal dimuat' : 'Foto belum tersedia di Google Maps'}
          </span>
          {src && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setImgError(false);
                setRetryCount((c) => c + 1);
              }}
              className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-orange-700 hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Coba lagi
            </button>
          )}
        </div>
      )}
    </div>
  );
}

