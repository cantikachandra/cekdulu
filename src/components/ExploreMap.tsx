import { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, Navigation, Sparkles, Star } from 'lucide-react';
import { formatRupiah } from '../lib/format';
import {
  buildDirectionsUrl,
  buildEmbedPlaceUrl,
  buildGoogleMapsSearchUrl,
  getGoogleMapsApiKey,
} from '../lib/maps';
import type { CityName, GpsCoordinates, PlaceRecord } from '../types/cekdulu';

interface ExploreMapProps {
  places: PlaceRecord[];
  selectedPlace: PlaceRecord | null;
  cityFilter: 'Semua' | CityName;
  userLocation?: GpsCoordinates | null;
  onSelectPlace: (place: PlaceRecord) => void;
  onOpenDetail: (place: PlaceRecord) => void;
}

const CITY_CENTERS: Record<'Semua' | CityName, { lat: number; lng: number; zoom: number }> = {
  Semua: { lat: -7.61, lng: 112.71, zoom: 9 },
  Malang: { lat: -7.9515, lng: 112.612, zoom: 14 },
  Surabaya: { lat: -7.285, lng: 112.776, zoom: 13 },
};

function MapCameraSync({
  selectedPlace,
  cityFilter,
  userLocation,
}: {
  selectedPlace: PlaceRecord | null;
  cityFilter: 'Semua' | CityName;
  userLocation?: GpsCoordinates | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (selectedPlace) {
      map.panTo({ lat: selectedPlace.lat, lng: selectedPlace.lng });
      map.setZoom(15);
    } else if (userLocation) {
      map.panTo({ lat: userLocation.lat, lng: userLocation.lng });
      map.setZoom(15);
    } else {
      const target = CITY_CENTERS[cityFilter];
      map.panTo({ lat: target.lat, lng: target.lng });
      map.setZoom(target.zoom);
    }
  }, [map, selectedPlace, cityFilter, userLocation]);

  return null;
}

function PlaceMarkerItem({
  place,
  isSelected,
  userLocation,
  onSelect,
  onOpenDetail,
}: {
  place: PlaceRecord;
  isSelected: boolean;
  userLocation?: GpsCoordinates | null;
  onSelect: (place: PlaceRecord) => void;
  onOpenDetail: (place: PlaceRecord) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    setInfoOpen(isSelected);
  }, [isSelected]);

  const displayTitle = place.gmapsTitle || place.name;
  const displayDistance = place.gpsDistanceKm ?? place.distanceKm;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: place.lat, lng: place.lng }}
        title={displayTitle}
        zIndex={isSelected ? 50 : place.isFromGoogleMaps ? 20 : 10}
        onClick={() => {
          onSelect(place);
          setInfoOpen(true);
        }}
      >
        <Pin
          background={
            isSelected
              ? '#EA580C'
              : place.isFromGoogleMaps
              ? '#FFEDD5'
              : '#FFF7ED'
          }
          borderColor={isSelected ? '#9A3412' : '#EA580C'}
          glyphColor={isSelected ? '#FFFFFF' : '#C2410C'}
          scale={isSelected ? 1.25 : 1.0}
        />
      </AdvancedMarker>

      {isSelected && infoOpen && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={270}
          onCloseClick={() => setInfoOpen(false)}
        >
          <div className="p-1 text-[#1E1611] font-sans">
            <p className="font-display font-bold text-sm leading-snug">{displayTitle}</p>
            <p className="text-xs text-[#6B5B51] mt-0.5">
              {place.campusArea} · {displayDistance.toFixed(1)} km
              {userLocation ? ' dari GPS' : ''}
            </p>
            {place.gmapsRating ? (
              <p className="text-xs font-medium text-amber-700 mt-1 inline-flex items-center gap-1">
                <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                {place.gmapsRating.toFixed(1)}
                {place.gmapsUserRatingCount
                  ? ` (${place.gmapsUserRatingCount.toLocaleString('id-ID')} Google Maps)`
                  : ' di Google Maps'}
              </p>
            ) : null}
            {place.priceMax > 0 ? (
              <p className="text-xs font-mono font-medium text-orange-700 mt-1 tabular-nums">
                {formatRupiah(place.priceMin)}–{formatRupiah(place.priceMax)} / org
              </p>
            ) : null}
            <p className="text-[11px] text-[#574B43] mt-1">
              {place.isOpen ? 'Buka' : 'Tutup'} ·{' '}
              {place.isFromGoogleMaps
                ? 'Info Google Maps'
                : `Keramaian: ${place.crowdLevel} (${place.isVerified ? 'Terverifikasi' : 'Simulasi'})`}
            </p>
            <div className="flex items-center gap-2 mt-2.5">
              <button
                type="button"
                onClick={() => onOpenDetail(place)}
                className="px-2.5 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-medium hover:bg-orange-700 transition-colors cursor-pointer"
              >
                Detail
              </button>
              <a
                href={buildDirectionsUrl(place, userLocation)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-orange-200 text-orange-700 text-xs font-medium hover:bg-orange-50 transition-colors"
              >
                <Navigation className="w-3 h-3" />
                Rute
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function InteractiveMapCanvas({
  places,
  selectedPlace,
  cityFilter,
  userLocation,
  onSelectPlace,
  onOpenDetail,
}: ExploreMapProps) {
  const status = useApiLoadingStatus();
  const initial = userLocation
    ? { lat: userLocation.lat, lng: userLocation.lng, zoom: 15 }
    : CITY_CENTERS[cityFilter];

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <MapUnavailablePlaceholder
        selectedPlace={selectedPlace}
        places={places}
        userLocation={userLocation}
        reason="Peta interaktif sedang tidak dapat dimuat (periksa koneksi atau konfigurasi Google Maps API key)."
      />
    );
  }

  return (
    <div className="w-full h-[360px] lg:h-[580px] relative">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: initial.lat, lng: initial.lng }}
        defaultZoom={initial.zoom}
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <MapCameraSync
          selectedPlace={selectedPlace}
          cityFilter={cityFilter}
          userLocation={userLocation}
        />

        {userLocation && (
          <AdvancedMarker
            position={{ lat: userLocation.lat, lng: userLocation.lng }}
            title="Posisi GPS Kamu Saat Ini"
            zIndex={60}
          >
            <div className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md" />
          </AdvancedMarker>
        )}

        {places.map((place) => (
          <PlaceMarkerItem
            key={place.id}
            place={place}
            isSelected={selectedPlace?.id === place.id}
            userLocation={userLocation}
            onSelect={onSelectPlace}
            onOpenDetail={onOpenDetail}
          />
        ))}
      </GoogleMap>
    </div>
  );
}

function MapUnavailablePlaceholder({
  selectedPlace,
  places,
  userLocation,
  reason,
}: {
  selectedPlace: PlaceRecord | null;
  places: PlaceRecord[];
  userLocation?: GpsCoordinates | null;
  reason: string;
}) {
  const focusPlace = selectedPlace || places[0] || null;
  const focusTitle = focusPlace ? focusPlace.gmapsTitle || focusPlace.name : '';
  return (
    <div className="w-full h-[360px] lg:h-[580px] bg-gradient-to-br from-[#FFF7ED] to-[#FFEDD5] flex flex-col items-center justify-center p-6 text-center">
      <div className="w-12 h-12 rounded-2xl bg-white border border-orange-200 flex items-center justify-center text-orange-600 mb-3 shadow-xs">
        <MapPin className="w-6 h-6" />
      </div>
      <h3 className="font-display text-base font-bold text-[#1E1611] max-w-md">
        Pratinjau Lokasi Google Maps
      </h3>
      <p className="text-sm text-[#574B43] mt-1.5 max-w-md leading-relaxed">{reason}</p>
      {focusPlace && (
        <div className="mt-4 bg-white border border-[#EADFD3] rounded-xl p-4 max-w-sm w-full text-left">
          <p className="text-xs font-medium text-orange-700">Lokasi Terpilih</p>
          <p className="font-display font-bold text-sm text-[#1E1611] mt-0.5">{focusTitle}</p>
          <p className="text-xs text-[#6B5B51] mt-1">{focusPlace.address}</p>
          <p className="text-xs font-mono text-[#6B5B51] mt-1 tabular-nums">
            {focusPlace.lat.toFixed(4)}, {focusPlace.lng.toFixed(4)}
          </p>
          <div className="flex items-center gap-2 mt-3">
            <a
              href={buildGoogleMapsSearchUrl(focusPlace)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-orange-600 text-white text-xs font-medium hover:bg-orange-700 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Buka di Google Maps
            </a>
            <a
              href={buildDirectionsUrl(focusPlace, userLocation)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-orange-200 text-orange-700 text-xs font-medium hover:bg-orange-50 transition-colors"
            >
              <Navigation className="w-3.5 h-3.5" />
              Get Directions
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

export function ExploreMap({
  places,
  selectedPlace,
  cityFilter,
  userLocation,
  onSelectPlace,
  onOpenDetail,
}: ExploreMapProps) {
  const [mapMode, setMapMode] = useState<'interactive' | 'embed'>('interactive');
  const apiKey = getGoogleMapsApiKey();
  const embedTarget = selectedPlace || places[0] || null;
  const selectedTitle = selectedPlace ? selectedPlace.gmapsTitle || selectedPlace.name : '';

  return (
    <div className="bg-white border border-[#EADFD3] rounded-2xl overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-[#EADFD3] bg-[#FFFBF5] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-sm font-bold text-[#1E1611] truncate">
            {selectedPlace
              ? `Terpilih: ${selectedTitle}`
              : `Peta Sekitar Kampus (${places.length} lokasi)`}
          </p>
          <p className="text-xs text-[#6B5B51] truncate">
            {selectedPlace
              ? `${selectedPlace.campusArea} · ${selectedPlace.address}`
              : 'Klik marker pada peta atau pilih kartu tempat makan di samping'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F7EFE5] rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setMapMode('interactive')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mapMode === 'interactive'
                ? 'bg-white text-[#1E1611] shadow-xs'
                : 'text-[#574B43] hover:text-[#1E1611]'
            }`}
          >
            Peta Marker
          </button>
          <button
            type="button"
            onClick={() => setMapMode('embed')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mapMode === 'embed'
                ? 'bg-white text-[#1E1611] shadow-xs'
                : 'text-[#574B43] hover:text-[#1E1611]'
            }`}
          >
            Google Maps Embed
          </button>
        </div>
      </div>

      {!apiKey ? (
        <MapUnavailablePlaceholder
          selectedPlace={selectedPlace}
          places={places}
          userLocation={userLocation}
          reason="Environment variable GOOGLE_MAPS_API_KEY / VITE_GOOGLE_MAPS_API_KEY belum dikonfigurasi. Gunakan tautan langsung Google Maps di bawah ini."
        />
      ) : mapMode === 'embed' && embedTarget ? (
        <div className="w-full h-[360px] lg:h-[580px] relative bg-[#FFF7ED]">
          <iframe
            title={`Peta ${embedTarget.gmapsTitle || embedTarget.name}`}
            width="100%"
            height="100%"
            style={{ border: 0 }}
            loading="lazy"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            src={buildEmbedPlaceUrl(embedTarget, apiKey)}
          />
        </div>
      ) : (
        <InteractiveMapCanvas
          places={places}
          selectedPlace={selectedPlace}
          cityFilter={cityFilter}
          userLocation={userLocation}
          onSelectPlace={onSelectPlace}
          onOpenDetail={onOpenDetail}
        />
      )}

      {embedTarget && (
        <div className="px-4 py-2.5 bg-[#FFFBF5] border-t border-[#EADFD3] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#574B43]">
            <Sparkles className="w-3.5 h-3.5 text-orange-600" />
            {embedTarget.isVerified
              ? 'Data terverifikasi pemilik kedai'
              : embedTarget.isFromGoogleMaps
              ? 'Judul & foto langsung dari Google Maps'
              : 'Data simulasi demo (bukan status real-time)'}
          </span>
          <div className="flex items-center gap-3">
            <a
              href={buildDirectionsUrl(embedTarget, userLocation)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
            >
              <Navigation className="w-3.5 h-3.5" />
              Get Directions
            </a>
            <button
              type="button"
              onClick={() => onOpenDetail(embedTarget)}
              className="font-semibold text-[#1E1611] hover:text-orange-700 underline underline-offset-2 whitespace-nowrap cursor-pointer"
            >
              Buka Detail Lengkap
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
