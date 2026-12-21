import { MapPin, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { CAMPUS_HUBS, type CampusHub } from '../lib/campusHubs';
import type { CrowdLevel, PlaceFilters } from '../types/cekdulu';

interface FilterBarProps {
  filters: PlaceFilters;
  onChange: (next: PlaceFilters) => void;
  onReset: () => void;
  totalResults: number;
  malangCount?: number;
  surabayaCount?: number;
  activeCampusId?: string | null;
  onSelectCampusHub?: (hub: CampusHub | null) => void;
  canSearchGoogleMaps?: boolean;
  gmapsSearchLoading?: boolean;
  onSearchGoogleMaps?: (query: string) => void;
}

export function FilterBar({
  filters,
  onChange,
  onReset,
  totalResults,
  malangCount = 0,
  surabayaCount = 0,
  activeCampusId = null,
  onSelectCampusHub,
  canSearchGoogleMaps = false,
  gmapsSearchLoading = false,
  onSearchGoogleMaps,
}: FilterBarProps) {
  const hasActiveFilter =
    filters.search !== '' ||
    filters.city !== 'Semua' ||
    filters.maxBudget !== null ||
    filters.maxDistance !== null ||
    filters.onlyOpen ||
    filters.crowd !== 'Semua' ||
    filters.onlyWifi ||
    filters.onlyStudyFriendly ||
    filters.onlyOutlets ||
    Boolean(filters.onlyMusholla);

  const trimmedQuery = filters.search.trim();

  return (
    <section
      aria-label="Pencarian dan filter tempat makan"
      className="bg-white border border-[#EADFD3] rounded-2xl p-4 md:p-5 space-y-4"
    >
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8C7A6B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => onChange({ ...filters, search: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canSearchGoogleMaps && onSearchGoogleMaps && trimmedQuery.length >= 2) {
                  e.preventDefault();
                  onSearchGoogleMaps(trimmedQuery);
                }
              }}
              placeholder="Cari nama kafe, warung, atau area kampus (mis. UB, UM, UMM, Polinema, Suhat)..."
              aria-label="Cari nama tempat atau area kampus"
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm text-[#1E1611] placeholder:text-[#8C7A6B] focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
            />
          </div>

          {canSearchGoogleMaps && onSearchGoogleMaps && trimmedQuery.length >= 2 && (
            <button
              type="button"
              disabled={gmapsSearchLoading}
              onClick={() => onSearchGoogleMaps(trimmedQuery)}
              className="h-11 px-3.5 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <MapPin className="w-3.5 h-3.5" />
              {gmapsSearchLoading ? 'Mencari...' : 'Cari di Google Maps'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F7EFE5] rounded-xl shrink-0">
          {(['Semua', 'Malang', 'Surabaya'] as const).map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => onChange({ ...filters, city })}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filters.city === city
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-[#574B43] hover:text-[#1E1611]'
              }`}
            >
              {city}
            </button>
          ))}
        </div>
      </div>

      {/* Campus quick buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-[#6B5B51] inline-flex items-center gap-1.5 mr-1">
          <SlidersHorizontal className="w-3.5 h-3.5 text-orange-600" />
          Area kampus:
        </span>
        {CAMPUS_HUBS.map((hub) => {
          const active =
            activeCampusId === hub.id ||
            filters.search.toLowerCase() === hub.shortLabel.toLowerCase();
          return (
            <button
              key={hub.id}
              type="button"
              onClick={() => {
                if (onSelectCampusHub) {
                  onSelectCampusHub(active ? null : hub);
                } else {
                  onChange({ ...filters, search: active ? '' : hub.shortLabel });
                }
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-orange-50 border-orange-400 text-orange-800 font-semibold'
                  : 'bg-[#FFFBF5] border-[#EADFD3] text-[#574B43] hover:border-orange-300'
              }`}
            >
              {hub.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Dropdowns & toggles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 pt-1 border-t border-[#F3E9DD]">
        <select
          aria-label="Filter budget per orang"
          value={filters.maxBudget ?? ''}
          onChange={(e) =>
            onChange({
              ...filters,
              maxBudget: e.target.value ? Number(e.target.value) : null,
            })
          }
          className="h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-xs font-medium text-[#1E1611] focus:outline-none focus:border-orange-500"
        >
          <option value="">Budget: Semua</option>
          <option value="15000">Budget ≤ Rp15.000</option>
          <option value="25000">Budget ≤ Rp25.000</option>
          <option value="40000">Budget ≤ Rp40.000</option>
        </select>

        <select
          aria-label="Filter jarak dari kampus"
          value={filters.maxDistance ?? ''}
          onChange={(e) =>
            onChange({
              ...filters,
              maxDistance: e.target.value ? Number(e.target.value) : null,
            })
          }
          className="h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-xs font-medium text-[#1E1611] focus:outline-none focus:border-orange-500"
        >
          <option value="">Jarak: Semua</option>
          <option value="0.5">Jarak ≤ 0,5 km</option>
          <option value="1.0">Jarak ≤ 1,0 km</option>
          <option value="2.0">Jarak ≤ 2,0 km</option>
        </select>

        <select
          aria-label="Filter tingkat keramaian"
          value={filters.crowd}
          onChange={(e) =>
            onChange({
              ...filters,
              crowd: e.target.value as 'Semua' | CrowdLevel,
            })
          }
          className="h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-xs font-medium text-[#1E1611] focus:outline-none focus:border-orange-500"
        >
          <option value="Semua">Keramaian: Semua</option>
          <option value="Sepi">Keramaian: Sepi</option>
          <option value="Sedang">Keramaian: Sedang</option>
          <option value="Ramai">Keramaian: Ramai</option>
        </select>

        <button
          type="button"
          onClick={() => onChange({ ...filters, onlyOpen: !filters.onlyOpen })}
          className={`h-10 px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            filters.onlyOpen
              ? 'bg-orange-600 border-orange-600 text-white'
              : 'bg-[#FFFBF5] border-[#EADFD3] text-[#574B43] hover:border-orange-300'
          }`}
        >
          Buka Sekarang
        </button>

        <button
          type="button"
          onClick={() => onChange({ ...filters, onlyWifi: !filters.onlyWifi })}
          className={`h-10 px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            filters.onlyWifi
              ? 'bg-orange-600 border-orange-600 text-white'
              : 'bg-[#FFFBF5] border-[#EADFD3] text-[#574B43] hover:border-orange-300'
          }`}
        >
          Ada WiFi
        </button>

        <button
          type="button"
          onClick={() =>
            onChange({ ...filters, onlyStudyFriendly: !filters.onlyStudyFriendly })
          }
          className={`h-10 px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            filters.onlyStudyFriendly
              ? 'bg-orange-600 border-orange-600 text-white'
              : 'bg-[#FFFBF5] border-[#EADFD3] text-[#574B43] hover:border-orange-300'
          }`}
        >
          Nyaman Belajar
        </button>

        <button
          type="button"
          onClick={() => onChange({ ...filters, onlyOutlets: !filters.onlyOutlets })}
          className={`h-10 px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            filters.onlyOutlets
              ? 'bg-orange-600 border-orange-600 text-white'
              : 'bg-[#FFFBF5] border-[#EADFD3] text-[#574B43] hover:border-orange-300'
          }`}
        >
          Stopkontak
        </button>

        <button
          type="button"
          onClick={() => onChange({ ...filters, onlyMusholla: !filters.onlyMusholla })}
          className={`h-10 px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            filters.onlyMusholla
              ? 'bg-orange-600 border-orange-600 text-white'
              : 'bg-[#FFFBF5] border-[#EADFD3] text-[#574B43] hover:border-orange-300'
          }`}
        >
          Musholla
        </button>
      </div>

      <div className="flex items-center justify-between text-xs text-[#6B5B51]">
        <span className="tabular-nums">
          Menampilkan <strong className="text-[#1E1611]">{totalResults}</strong> tempat makan sekitar kampus
          {(malangCount > 0 || surabayaCount > 0) && filters.city === 'Semua'
            ? ` (${malangCount} Malang · ${surabayaCount} Surabaya)`
            : ''}
        </span>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 font-medium text-orange-700 hover:text-orange-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset filter
          </button>
        )}
      </div>
    </section>
  );
}
