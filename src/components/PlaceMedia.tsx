import { UtensilsCrossed } from 'lucide-react';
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
  alt,
  className = 'w-full h-48',
}: PlaceMediaProps) {
  return (
    <div
      role="img"
      aria-label={alt}
      className={`relative overflow-hidden bg-gradient-to-br from-[#FFF7ED] via-[#FFF4E6] to-[#FFEDD5] flex items-center justify-center ${className}`}
    >
      <div className="w-16 h-16 rounded-2xl bg-white/95 border border-orange-200/80 shadow-xs flex items-center justify-center text-orange-600 transition-transform duration-300 group-hover:scale-105">
        <UtensilsCrossed className="w-8 h-8 stroke-[1.9]" aria-hidden="true" />
      </div>
    </div>
  );
}
