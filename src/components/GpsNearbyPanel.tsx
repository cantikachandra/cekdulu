import { LocateFixed, LocateOff, MapPin, Navigation, RefreshCw, Star } from 'lucide-react';
import { buildDirectionsUrl } from '../lib/maps';
import type { GpsCoordinates, PlaceRecord } from '../types/cekdulu';
import { PlaceMedia } from './PlaceMedia';

interface GpsNearbyPanelProps {
  userLocation: GpsCoordinates | null;
  gpsLoading: boolean;
  gpsError: string;
  nearbyLoading: boolean;
  nearestSuggestions: PlaceRecord[];
  selectedPlaceId: string;
  onActivateGps: () => void;
  onRefreshGps: () => void;
  onDisableGps: () => void;
  onUseFallbackLocation: (coords: GpsCoordinates, label: string) => void;
  onSelectPlace: (place: PlaceRecord) => void;
  onOpenDetail: (place: PlaceRecord) => void;
}

const FALLBACK_CAMPUS_AREAS: Array<{ label: string; lat: number; lng: number }> = [
  { label: 'Area UB Malang', lat: -7.9522, lng: 112.6139 },
  { label: 'Area UM Malang', lat: -7.9612, lng: 112.6174 },
  { label: 'Area UMM Tlogomas', lat: -7.9211, lng: 112.5993 },
  { label: 'Area Polinema', lat: -7.9467, lng: 112.6156 },
  { label: 'Area ITS Surabaya', lat: -7.2823, lng: 112.7949 },
  { label: 'Area Unair Surabaya', lat: -7.2725, lng: 112.7581 },
];

export function GpsNearbyPanel({
  userLocation,
  gpsLoading,
  gpsError,
  nearbyLoading,
  nearestSuggestions,
  selectedPlaceId,
  onActivateGps,
  onRefreshGps,
  onDisableGps,
  onUseFallbackLocation,
  onSelectPlace,
  onOpenDetail,
}: GpsNearbyPanelProps) {
  return (
    <section
      aria-label="Saran kafe dan tempat makan terdekat berdasarkan GPS"
      className="bg-white border border-[#EADFD3] rounded-2xl p-4 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              userLocation
                ? 'bg-orange-600 text-white'
                : 'bg-[#FFF4E6] text-orange-600 border border-orange-200'
            }`}
          >
            <LocateFixed className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-sm sm:text-base font-bold text-[#1E1611]">
              {userLocation
                ? 'GPS Aktif · Saran Terdekat dari Posismu'
                : 'Cari Saran Kafe & Tempat Makan Terdekat'}
            </h2>
            <p className="text-xs text-[#574B43] mt-0.5">
              {userLocation ? (
                <span className="font-mono tabular-nums">
                  Koordinat: {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
                  {typeof userLocation.accuracy === 'number'
                    ? ` (±${Math.round(userLocation.accuracy)} m)`
                    : ''}{' '}
                  · Diurutkan paling dekat
                </span>
              ) : (
                'Aktifkan GPS untuk mendeteksi posisimu otomatis dan menampilkan kafe serta tempat makan terdekat dari Google Maps.'
              )}
            </p>
            {gpsError && (
              <div className="mt-2 space-y-2">
                <p className="text-xs font-medium text-rose-700">{gpsError}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#6B5B51]">Atau pilih pusat area:</span>
                  {FALLBACK_CAMPUS_AREAS.map((area) => (
                    <button
                      key={area.label}
                      type="button"
                      onClick={() =>
                        onUseFallbackLocation({ lat: area.lat, lng: area.lng }, area.label)
                      }
                      className="px-2.5 py-1 rounded-lg border border-orange-200 bg-[#FFF7ED] text-[11px] font-medium text-orange-800 hover:bg-orange-100 cursor-pointer"
                    >
                      {area.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {userLocation ? (
            <>
              <button
                type="button"
                disabled={gpsLoading}
                onClick={onRefreshGps}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-[#EADFD3] bg-[#FFFBF5] text-xs font-medium text-[#1E1611] hover:border-orange-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-orange-600 ${gpsLoading ? 'animate-spin' : ''}`} />
                {gpsLoading ? 'Memperbarui...' : 'Perbarui GPS'}
              </button>
              <button
                type="button"
                onClick={onDisableGps}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-medium text-rose-800 hover:bg-rose-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LocateOff className="w-3.5 h-3.5" />
                Matikan GPS
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={gpsLoading}
              onClick={onActivateGps}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <LocateFixed className={`w-4 h-4 ${gpsLoading ? 'animate-pulse' : ''}`} />
              {gpsLoading ? 'Mendeteksi GPS...' : 'Aktifkan GPS & Saran Terdekat'}
            </button>
          )}
        </div>
      </div>

      {userLocation && (
        <div className="pt-3 border-t border-[#F3E9DD]">
          {nearbyLoading && nearestSuggestions.length === 0 ? (
            <p className="text-xs text-[#6B5B51]">
              Mengambil daftar kafe dan tempat tujuan terdekat dari Google Maps...
            </p>
          ) : nearestSuggestions.length === 0 ? (
            <p className="text-xs text-[#6B5B51]">
              Belum ada rekomendasi tempat yang ditemukan di radius sekitar lokasimu. Coba perbesar jarak atau gunakan kolom pencarian.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {nearestSuggestions.map((place) => {
                const title = place.gmapsTitle || place.name;
                const photo = place.gmapsPhotoUri || place.coverImage;
                const distance = place.gpsDistanceKm ?? place.distanceKm;
                const isSelected = selectedPlaceId === place.id;

                return (
                  <div
                    key={place.id}
                    className={`rounded-xl border overflow-hidden flex flex-col justify-between bg-[#FFFBF5] transition-colors ${
                      isSelected
                        ? 'border-orange-500 ring-2 ring-orange-500/15'
                        : 'border-[#EADFD3] hover:border-orange-300'
                    }`}
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => onSelectPlace(place)}
                        className="w-full text-left cursor-pointer focus:outline-none"
                      >
                        <PlaceMedia
                          src={photo}
                          alt={title}
                          title={title}
                          category={place.category}
                          fallbackSeed={place.id}
                          svgTheme={place.svgTheme}
                          attribution={place.gmapsPhotoUri ? place.gmapsPhotoAttribution : undefined}
                          className="w-full h-28"
                        />
                      </button>

                      <div className="p-3">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono font-bold text-orange-700 tabular-nums">
                            {distance.toFixed(2)} km
                          </span>
                          <span
                            className={
                              place.isOpenKnown === false
                                ? 'text-[#6B5B51] font-medium'
                                : place.isOpen
                                ? 'text-emerald-700 font-medium'
                                : 'text-rose-700 font-medium'
                            }
                          >
                            {place.isOpenKnown === false
                              ? 'Cek jam'
                              : place.isOpen
                              ? 'Buka'
                              : 'Tutup'}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenDetail(place)}
                          className="mt-1 text-left font-display text-sm font-bold text-[#1E1611] hover:text-orange-700 line-clamp-1 cursor-pointer"
                        >
                          {title}
                        </button>

                        <p className="text-[11px] text-[#6B5B51] line-clamp-1 mt-0.5">
                          {place.openHoursToday
                            ? `Jam: ${place.openHoursToday}`
                            : place.address}
                        </p>

                        {place.gmapsRating ? (
                          <p className="text-[11px] text-[#574B43] mt-1 inline-flex items-center gap-1 tabular-nums">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {place.gmapsRating.toFixed(1)}
                            {place.gmapsUserRatingCount
                              ? ` (${place.gmapsUserRatingCount.toLocaleString('id-ID')})`
                              : ''}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="px-3 pb-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectPlace(place)}
                        className="flex-1 min-h-[34px] px-2.5 rounded-lg bg-white border border-[#EADFD3] text-[11px] font-semibold text-[#1E1611] hover:border-orange-300 inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <MapPin className="w-3 h-3 text-orange-600" />
                        Peta
                      </button>
                      <a
                        href={buildDirectionsUrl(place, userLocation)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-2.5 rounded-lg bg-orange-600 text-white text-[11px] font-semibold hover:bg-orange-700 inline-flex items-center justify-center gap-1"
                      >
                        <Navigation className="w-3 h-3" />
                        Rute
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
