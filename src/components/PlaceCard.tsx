import { Bookmark, Check, Clock, MapPin, Scale, Star, Users, Wifi, Zap } from 'lucide-react';
import { formatRupiah } from '../lib/format';
import { getPlaceConditionSummary } from '../lib/placeConditions';
import type { PlaceRecord } from '../types/cekdulu';
import { PlaceMedia } from './PlaceMedia';

interface PlaceCardProps {
  place: PlaceRecord;
  isSelected: boolean;
  isFavorite: boolean;
  isCompared: boolean;
  hasGps?: boolean;
  communityCrowdLabel?: string;
  communityCrowdText?: string;
  onSelectOnMap: (place: PlaceRecord) => void;
  onOpenDetail: (place: PlaceRecord) => void;
  onToggleFavorite: (placeId: string) => void;
  onToggleCompare: (placeId: string) => void;
}

export function PlaceCard({
  place,
  isSelected,
  isFavorite,
  isCompared,
  hasGps = false,
  communityCrowdLabel,
  communityCrowdText,
  onSelectOnMap,
  onOpenDetail,
  onToggleFavorite,
  onToggleCompare,
}: PlaceCardProps) {
  const displayTitle = place.gmapsTitle || place.name;
  const displayPhoto = place.gmapsPhotoUri || place.coverImage;
  const displayDistance = place.gpsDistanceKm ?? place.distanceKm;
  const condition = getPlaceConditionSummary(place);
  const crowdTone =
    condition.currentCrowdLevel === 'Sepi'
      ? 'text-emerald-700'
      : condition.currentCrowdLevel === 'Ramai'
      ? 'text-rose-700'
      : 'text-amber-700';
  const mushollaFacility = condition.facilities.find((f) => f.key === 'musholla');
  const outletsFacility = condition.facilities.find((f) => f.key === 'outlets');
  const wifiFacility = condition.facilities.find((f) => f.key === 'wifi');

  return (
    <article
      className={`group bg-white rounded-2xl border transition-colors overflow-hidden ${
        isSelected
          ? 'border-orange-500 ring-2 ring-orange-500/20'
          : 'border-[#EADFD3] hover:border-orange-300'
      }`}
    >
      <div className="flex flex-col sm:flex-row">
        <button
          type="button"
          onClick={() => onSelectOnMap(place)}
          className="sm:w-44 shrink-0 text-left cursor-pointer focus:outline-none"
          aria-label={`Tampilkan ${displayTitle} di peta`}
        >
          <PlaceMedia
            src={displayPhoto}
            alt={`${displayTitle} di ${place.campusArea}`}
            title={displayTitle}
            category={place.category}
            svgTheme={place.svgTheme}
            attribution={place.gmapsPhotoUri ? place.gmapsPhotoAttribution : undefined}
            className="w-full h-44 sm:h-full sm:min-h-[172px]"
          />
        </button>

        <div className="flex-1 p-4 flex flex-col justify-between gap-3 min-w-0">
          <div>
            {/* Unboxed metadata line — zero-pill discipline */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6B5B51]">
              <span className="font-medium text-orange-700">{place.city}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{place.campusArea}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-medium text-[#1E1611]">
                {displayDistance.toFixed(1)} km{hasGps ? ' dari GPS' : ''}
              </span>
            </div>

            <div className="flex items-start justify-between gap-2 mt-1">
              <button
                type="button"
                onClick={() => onOpenDetail(place)}
                className="text-left font-display text-base font-bold text-[#1E1611] hover:text-orange-700 transition-colors cursor-pointer"
              >
                {displayTitle}
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(place.id)}
                aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                className={`min-w-[40px] min-h-[40px] -mt-1 -mr-1 rounded-xl flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                  isFavorite
                    ? 'text-orange-600 bg-orange-50'
                    : 'text-[#8C7A6B] hover:text-orange-600 hover:bg-[#FFF7ED]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              </button>
            </div>

            <p className="text-xs text-[#574B43] mt-1 line-clamp-2 leading-relaxed">
              {place.atmosphere}
            </p>

            {/* Key stats row */}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {place.priceRangeText ? (
                <span className="font-mono font-semibold text-[#1E1611] tabular-nums">
                  {place.priceRangeText}
                </span>
              ) : place.priceMax > 0 ? (
                <span className="font-mono font-semibold text-[#1E1611] tabular-nums">
                  {formatRupiah(place.priceMin)}–{formatRupiah(place.priceMax)}/org
                </span>
              ) : (
                <span className="font-medium text-[#574B43]">
                  Cek harga menu
                </span>
              )}
              <span aria-hidden="true" className="text-[#D6C7B8]">|</span>
              <span
                className={
                  place.isOpenKnown === false
                    ? 'font-medium text-[#6B5B51]'
                    : place.isOpen
                    ? 'font-medium text-emerald-700'
                    : 'font-medium text-rose-700'
                }
              >
                {place.isOpenKnown === false
                  ? 'Cek jam'
                  : place.isOpen
                  ? 'Buka'
                  : 'Tutup'}
                {place.openHoursToday
                  ? ` · ${place.openHoursToday}`
                  : place.openHours && !place.openHours.toLowerCase().includes('google maps')
                  ? ` · ${place.openHours}`
                  : ''}
              </span>
              <span aria-hidden="true" className="text-[#D6C7B8]">|</span>
              {place.gmapsRating ? (
                <span className="inline-flex items-center gap-1 font-medium text-[#1E1611] tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  {place.gmapsRating.toFixed(1)}
                  {place.gmapsUserRatingCount
                    ? ` (${place.gmapsUserRatingCount.toLocaleString('id-ID')})`
                    : ''}
                </span>
              ) : (
                <span className="text-[#574B43]">
                  Keramaian: <strong className="text-[#1E1611]">{place.crowdLevel}</strong>
                </span>
              )}
            </div>

            {/* Condition by live community check or operating hours & remaining seats */}
            <div className="mt-2.5 rounded-xl bg-[#FFFBF5] border border-[#F0E5D8] px-3 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Clock className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                {communityCrowdLabel ? (
                  <>
                    <span className="font-semibold text-orange-700 truncate">
                      {communityCrowdLabel}
                    </span>
                    {communityCrowdText && (
                      <span className="text-[#6B5B51] hidden sm:inline truncate">
                        · {communityCrowdText}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span className={`font-semibold ${crowdTone}`}>
                      {condition.currentCrowdLabel}
                    </span>
                    <span className="text-[#6B5B51] hidden sm:inline truncate">
                      · {condition.currentCrowdNote}
                    </span>
                  </>
                )}
              </span>
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#1E1611] tabular-nums shrink-0">
                <Users className="w-3.5 h-3.5 text-orange-600" />
                {condition.seatLabel}
              </span>
            </div>

            {/* Clean inline facilities & menu/service tags */}
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#6B5B51]">
              <span className="inline-flex items-center gap-1">
                <Zap
                  className={`w-3.5 h-3.5 ${
                    outletsFacility?.status === 'available' ? 'text-orange-600' : 'text-[#A6978A]'
                  }`}
                />
                <span className={outletsFacility?.status === 'available' ? 'text-[#1E1611] font-medium' : ''}>
                  Stopkontak: {outletsFacility?.status === 'available' ? 'Ada' : outletsFacility?.status === 'unavailable' ? 'Terbatas' : 'Cek'}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span className={mushollaFacility?.status === 'available' ? 'text-emerald-700 font-medium' : ''}>
                Musholla: {mushollaFacility?.status === 'available' ? 'Ada' : mushollaFacility?.status === 'unavailable' ? 'Tidak ada' : 'Cek'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Wifi
                  className={`w-3.5 h-3.5 ${
                    wifiFacility?.status === 'available' ? 'text-orange-600' : 'text-[#A6978A]'
                  }`}
                />
                <span>
                  WiFi: {wifiFacility?.status === 'available' ? 'Ada' : wifiFacility?.status === 'unavailable' ? 'Tidak' : 'Cek'}
                </span>
              </span>
              {place.isVerified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 font-medium">Terverifikasi Pemilik</span>
                </>
              )}
              {!place.isVerified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#8C7A6B]">{condition.sourceLabel}</span>
                </>
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F3E9DD]">
            <button
              type="button"
              onClick={() => onOpenDetail(place)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Detail & Menu
            </button>
            <button
              type="button"
              onClick={() => onSelectOnMap(place)}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-[#EADFD3] bg-[#FFFBF5] text-xs font-medium text-[#1E1611] hover:border-orange-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-orange-600" />
              {isSelected ? 'Aktif di Peta' : 'Lihat di Peta'}
            </button>
            <button
              type="button"
              onClick={() => onToggleCompare(place.id)}
              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isCompared
                  ? 'bg-orange-50 border-orange-400 text-orange-800'
                  : 'bg-white border-[#EADFD3] text-[#574B43] hover:border-orange-300'
              }`}
            >
              {isCompared ? <Check className="w-3.5 h-3.5" /> : <Scale className="w-3.5 h-3.5" />}
              {isCompared ? 'Dibandingkan' : 'Bandingkan'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
