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
import { ExternalLink, MapPin, Navigation, Star, UtensilsCrossed } from 'lucide-react';
import { formatRupiah } from '../lib/format';
import { getPlaceConditionSummary } from '../lib/placeConditions';
import {
  buildDirectionsUrl,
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
  onPickLocation?: (coords: { lat: number; lng: number }) => void;
}

const CITY_CENTERS: Record<'Semua' | CityName, { lat: number; lng: number; zoom: number }> = {
  Semua: { lat: -7.61, lng: 112.71, zoom: 9 },
  Malang: { lat: -7.948, lng: 112.614, zoom: 13 },
  Surabaya: { lat: -7.285, lng: 112.776, zoom: 12 },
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
      map.setZoom(14);
    } else {
      const target = CITY_CENTERS[cityFilter];
      map.panTo({ lat: target.lat, lng: target.lng });
      map.setZoom(target.zoom);
    }
  }, [map, selectedPlace, cityFilter, userLocation?.lat, userLocation?.lng]);

  return null;
}

function MapUnavailablePlaceholder({
  focusTarget,
  message,
}: {
  focusTarget: PlaceRecord | null;
  message: string;
}) {
  return (
    <div className="w-full h-[360px] lg:h-[580px] bg-gradient-to-br from-[#FFF7ED] to-[#FFFBF5] flex flex-col items-center justify-center p-6 text-center">
      <div className="w-14 h-14 rounded-2xl bg-white border border-orange-200 shadow-xs flex items-center justify-center text-orange-600 mb-4">
        <MapPin className="w-7 h-7" />
      </div>
      <h3 className="font-display text-base font-bold text-[#1E1611]">
        Google Maps Belum Tersedia
      </h3>
      <p className="text-xs sm:text-sm text-[#574B43] mt-1.5 max-w-sm leading-relaxed">
        {message}
      </p>
      {focusTarget && (
        <a
          href={buildGoogleMapsSearchUrl(focusTarget)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 inline-flex items-center gap-2 transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Buka di Google Maps
        </a>
      )}
    </div>
  );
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
  const condition = getPlaceConditionSummary(place);
  const outlets = condition.facilities.find((f) => f.key === 'outlets');
  const musholla = condition.facilities.find((f) => f.key === 'musholla');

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
            <div className="flex items-start gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#FFF4E6] border border-orange-200 flex items-center justify-center text-orange-600 shrink-0">
                <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-sm leading-snug">{displayTitle}</p>
                <p className="text-xs text-[#6B5B51] mt-0.5">
                  {place.campusArea} · {displayDistance.toFixed(1)} km
                  {userLocation ? ' dari lokasi' : ''}
                </p>
              </div>
            </div>
            {place.gmapsRating ? (
              <p className="text-xs font-medium text-amber-700 mt-2 inline-flex items-center gap-1">
                <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                {place.gmapsRating.toFixed(1)}
                {place.gmapsUserRatingCount
                  ? ` (${place.gmapsUserRatingCount.toLocaleString('id-ID')} Google Maps)`
                  : ' di Google Maps'}
              </p>
            ) : null}
            {place.priceRangeText ? (
              <p className="text-xs font-mono font-medium text-orange-700 mt-1 tabular-nums">
                {place.priceRangeText}
              </p>
            ) : place.priceMax > 0 ? (
              <p className="text-xs font-mono font-medium text-orange-700 mt-1 tabular-nums">
                {formatRupiah(place.priceMin)}–{formatRupiah(place.priceMax)} / org
              </p>
            ) : null}
            <p className="text-[11px] text-[#574B43] mt-1">
              {place.isOpenKnown === false
                ? 'Cek jam'
                : place.isOpen
                ? 'Buka'
                : 'Tutup'}
              {place.openHoursToday ? ` · ${place.openHoursToday}` : ''}
            </p>
            <p className="text-[11px] font-medium text-[#1E1611] mt-1">
              {condition.currentCrowdLabel} · {condition.seatLabel}
            </p>
            <p className="text-[11px] text-[#6B5B51] mt-0.5">
              Stopkontak: {outlets?.status === 'available' ? 'Ada' : outlets?.status === 'unavailable' ? 'Terbatas' : 'Cek'} · Musholla: {musholla?.status === 'available' ? 'Ada' : musholla?.status === 'unavailable' ? 'Tidak ada' : 'Cek'}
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
  onPickLocation,
}: ExploreMapProps) {
  const status = useApiLoadingStatus();
  const focusTarget = selectedPlace || places[0] || null;
  const initial = userLocation
    ? { lat: userLocation.lat, lng: userLocation.lng, zoom: 14 }
    : CITY_CENTERS[cityFilter];

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <MapUnavailablePlaceholder
        focusTarget={focusTarget}
        message="Google Maps gagal dimuat pada domain ini. Pastikan API key dan pembatasan HTTP Referrer sudah benar."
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
        onClick={(ev) => {
          const latLng = ev.detail.latLng;
          if (latLng && onPickLocation) {
            onPickLocation({ lat: latLng.lat, lng: latLng.lng });
          }
        }}
      >
        <MapCameraSync
          selectedPlace={selectedPlace}
          cityFilter={cityFilter}
          userLocation={userLocation}
        />

        {userLocation && (
          <AdvancedMarker
            position={{ lat: userLocation.lat, lng: userLocation.lng }}
            title="Posisi Aktif Kamu Saat Ini"
            zIndex={60}
          >
            <div className="relative flex items-center justify-center">
              <span className="absolute w-7 h-7 rounded-full bg-blue-500/30 animate-ping" />
              <span className="relative w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md" />
            </div>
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

export function ExploreMap({
  places,
  selectedPlace,
  cityFilter,
  userLocation,
  onSelectPlace,
  onOpenDetail,
  onPickLocation,
}: ExploreMapProps) {
  const apiKey = getGoogleMapsApiKey();
  const focusTarget = selectedPlace || places[0] || null;
  const selectedTitle = selectedPlace ? selectedPlace.gmapsTitle || selectedPlace.name : '';

  return (
    <div className="bg-white border border-[#EADFD3] rounded-2xl overflow-hidden shadow-xs">
      <div className="px-4 py-3 border-b border-[#EADFD3] bg-[#FFFBF5] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-sm font-bold text-[#1E1611] truncate">
            {selectedPlace
              ? `Terpilih: ${selectedTitle}`
              : userLocation
              ? `Lokasi Aktif · ${places.length} tempat terdekat`
              : `Google Maps · ${places.length} lokasi tersedia`}
          </p>
          <p className="text-xs text-[#6B5B51] truncate">
            {selectedPlace
              ? `${selectedPlace.campusArea} · ${selectedPlace.address}`
              : 'Klik titik mana pun di peta untuk pindah posisi & muat tempat terdekat baru'}
          </p>
        </div>
      </div>

      {!apiKey ? (
        <MapUnavailablePlaceholder
          focusTarget={focusTarget}
          message="Kunci Google Maps API belum tersedia di environment ini."
        />
      ) : (
        <InteractiveMapCanvas
          places={places}
          selectedPlace={selectedPlace}
          cityFilter={cityFilter}
          userLocation={userLocation}
          onSelectPlace={onSelectPlace}
          onOpenDetail={onOpenDetail}
          onPickLocation={onPickLocation}
        />
      )}

      {focusTarget && (
        <div className="px-4 py-2.5 bg-[#FFFBF5] border-t border-[#EADFD3] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#574B43] truncate max-w-[260px] sm:max-w-sm">
            {focusTarget.isVerified ? 'Terverifikasi Pemilik Kedai' : focusTarget.campusArea}
          </span>
          <div className="flex items-center gap-3 ml-auto">
            <a
              href={buildDirectionsUrl(focusTarget, userLocation)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
            >
              <Navigation className="w-3.5 h-3.5" />
              Get Directions
            </a>
            <button
              type="button"
              onClick={() => onOpenDetail(focusTarget)}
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
