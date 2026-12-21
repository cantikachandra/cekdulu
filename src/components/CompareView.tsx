import { Navigation, Scale, Trash2 } from 'lucide-react';
import { formatRupiah } from '../lib/format';
import { buildDirectionsUrl } from '../lib/maps';
import { getPlaceConditionSummary } from '../lib/placeConditions';
import type { GpsCoordinates, PlaceRecord } from '../types/cekdulu';
import { PlaceMedia } from './PlaceMedia';

interface CompareViewProps {
  places: PlaceRecord[];
  userLocation?: GpsCoordinates | null;
  onRemove: (placeId: string) => void;
  onOpenDetail: (place: PlaceRecord) => void;
  onGoExplore: () => void;
}

export function CompareView({
  places,
  userLocation,
  onRemove,
  onOpenDetail,
  onGoExplore,
}: CompareViewProps) {
  if (places.length === 0) {
    return (
      <div className="bg-white border border-[#EADFD3] rounded-2xl p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-3">
          <Scale className="w-6 h-6" />
        </div>
        <h3 className="font-display text-lg font-bold text-[#1E1611]">
          Belum Ada Tempat untuk Dibandingkan
        </h3>
        <p className="text-sm text-[#574B43] mt-1 max-w-md mx-auto">
          Pilih hingga 3 tempat makan dari halaman Explore untuk membandingkan estimasi budget, jarak kampus, keramaian, kebersihan, dan fasilitas belajar secara berdampingan.
        </p>
        <button
          type="button"
          onClick={onGoExplore}
          className="mt-4 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition-colors cursor-pointer"
        >
          Cari Tempat di Explore
        </button>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-[#1E1611]">
            Perbandingan Tempat Mahasiswa
          </h2>
          <p className="text-xs sm:text-sm text-[#574B43]">
            Membandingkan {places.length} dari maksimal 3 tempat pilihanmu sebelum berangkat.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {places.map((p) => {
          const title = p.gmapsTitle || p.name;
          const photo = p.gmapsPhotoUri || p.coverImage;
          const distance = p.gpsDistanceKm ?? p.distanceKm;
          const condition = getPlaceConditionSummary(p);
          const outlets = condition.facilities.find((f) => f.key === 'outlets');
          const musholla = condition.facilities.find((f) => f.key === 'musholla');
          const wifi = condition.facilities.find((f) => f.key === 'wifi');
          return (
            <div
              key={p.id}
              className="bg-white border border-[#EADFD3] rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <PlaceMedia
                  src={photo}
                  alt={title}
                  title={title}
                  category={p.category}
                  svgTheme={p.svgTheme}
                  attribution={p.gmapsPhotoUri ? p.gmapsPhotoAttribution : undefined}
                  className="w-full h-40"
                />
                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-orange-700">
                        {p.city} · {p.campusArea}
                      </p>
                      <h3 className="font-display text-base font-bold text-[#1E1611] mt-0.5">
                        {title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(p.id)}
                      aria-label={`Hapus ${title} dari perbandingan`}
                      className="p-2 rounded-lg text-[#8C7A6B] hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <dl className="divide-y divide-[#F3E9DD] text-xs">
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-[#6B5B51]">Estimasi / orang</dt>
                      <dd className="font-mono font-semibold text-[#1E1611] text-right tabular-nums">
                        {p.priceRangeText
                          ? p.priceRangeText
                          : p.priceMax > 0
                          ? `${formatRupiah(p.priceMin)}–${formatRupiah(p.priceMax)}`
                          : 'Lihat detail menu'}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-[#6B5B51]">
                        {userLocation ? 'Jarak GPS' : 'Jarak kampus'}
                      </dt>
                      <dd className="font-mono font-medium text-[#1E1611] tabular-nums">
                        {distance.toFixed(1)} km
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-[#6B5B51]">Status & Jam</dt>
                      <dd className="font-medium text-right">
                        <span
                          className={
                            p.isOpenKnown === false
                              ? 'text-[#6B5B51]'
                              : p.isOpen
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }
                        >
                          {p.isOpenKnown === false
                            ? 'Cek jam'
                            : p.isOpen
                            ? 'Buka'
                            : 'Tutup'}
                        </span>
                        {p.openHoursToday
                          ? ` (${p.openHoursToday})`
                          : p.openHours && !p.openHours.toLowerCase().includes('google maps')
                          ? ` (${p.openHours})`
                          : ''}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-[#6B5B51]">Kondisi & Sisa Kursi</dt>
                      <dd className="font-semibold text-orange-700 text-right tabular-nums">
                        {condition.currentCrowdLabel} · {condition.seatLabel}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-[#6B5B51]">Rating / Sumber</dt>
                      <dd className="font-medium text-[#1E1611] text-right tabular-nums">
                        {p.gmapsRating
                          ? `★ ${p.gmapsRating.toFixed(1)}${p.gmapsUserRatingCount ? ` (${p.gmapsUserRatingCount.toLocaleString('id-ID')})` : ''}`
                          : condition.sourceLabel}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-[#6B5B51]">Stopkontak / WiFi</dt>
                      <dd className="text-right font-medium text-[#1E1611]">
                        {outlets?.status === 'available' ? 'Stopkontak Ada' : outlets?.status === 'unavailable' ? 'Terbatas' : 'Cek lokasi'} ·{' '}
                        {wifi?.status === 'available' ? 'WiFi Ada' : wifi?.status === 'unavailable' ? 'Tanpa WiFi' : 'Cek lokasi'}
                      </dd>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <dt className="text-[#6B5B51]">Musholla</dt>
                      <dd className="text-right font-medium text-[#1E1611]">
                        {musholla?.status === 'available' ? 'Tersedia' : musholla?.status === 'unavailable' ? 'Tidak tersedia' : 'Cek di lokasi'}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="p-4 pt-0 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenDetail(p)}
                  className="flex-1 min-h-[40px] rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 transition-colors cursor-pointer"
                >
                  Detail & Menu
                </button>
                <a
                  href={buildDirectionsUrl(p, userLocation)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-3 rounded-xl border border-[#EADFD3] text-xs font-medium text-[#1E1611] hover:border-orange-300 inline-flex items-center gap-1"
                >
                  <Navigation className="w-3.5 h-3.5 text-orange-600" />
                  Rute
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
