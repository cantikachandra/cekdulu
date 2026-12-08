import type { GpsCoordinates, PlaceRecord } from '../types/cekdulu';

export function getGoogleMapsApiKey(): string {
  const env = import.meta.env as Record<string, string | undefined>;
  const key = env.VITE_GOOGLE_MAPS_API_KEY || env.GOOGLE_MAPS_API_KEY || '';
  if (!key || key === 'MY_GOOGLE_MAPS_API_KEY') {
    return '';
  }
  return key.trim();
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function buildDirectionsUrl(
  place: Pick<PlaceRecord, 'name' | 'address' | 'googlePlaceId' | 'lat' | 'lng'>,
  userLocation?: GpsCoordinates | null
): string {
  const params = new URLSearchParams({
    api: '1',
    destination: place.address || `${place.lat},${place.lng}`,
  });
  if (userLocation) {
    params.set('origin', `${userLocation.lat},${userLocation.lng}`);
  }
  if (place.googlePlaceId) {
    params.set('destination_place_id', place.googlePlaceId);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildGoogleMapsSearchUrl(
  place: Pick<PlaceRecord, 'name' | 'gmapsTitle' | 'address' | 'googlePlaceId' | 'googleMapsUri' | 'lat' | 'lng'>
): string {
  if (place.googleMapsUri) {
    return place.googleMapsUri;
  }
  const title = place.gmapsTitle || place.name;
  const params = new URLSearchParams({
    api: '1',
    query: `${title}, ${place.address}`,
  });
  if (place.googlePlaceId) {
    params.set('query_place_id', place.googlePlaceId);
  }
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

export function buildEmbedPlaceUrl(
  place: Pick<PlaceRecord, 'name' | 'gmapsTitle' | 'address' | 'googlePlaceId'>,
  apiKey: string
): string {
  const title = place.gmapsTitle || place.name;
  const qValue = place.googlePlaceId
    ? `place_id:${place.googlePlaceId}`
    : `${title}, ${place.address}`;
  const params = new URLSearchParams({
    key: apiKey,
    q: qValue,
    language: 'id',
    region: 'ID',
    zoom: '16',
    solution_id: 'gmp_mcp_codeassist_v1_aistudio',
  });
  return `https://www.google.com/maps/embed/v1/place?${params.toString()}`;
}

export function buildWhatsAppShareUrl(place: PlaceRecord): string {
  const directionsUrl = buildGoogleMapsSearchUrl(place);
  const title = place.gmapsTitle || place.name;
  const priceText =
    place.priceMax > 0
      ? `Rp${place.priceMin.toLocaleString('id-ID')}–Rp${place.priceMax.toLocaleString('id-ID')}/org`
      : 'Lihat kisaran menu di Google Maps';
  const wifiText = place.hasWifi ? 'Ada WiFi' : 'Info WiFi belum tersedia';
  const studyText = place.studyFriendly ? 'Nyaman buat belajar/nugas' : place.atmosphere;
  const statusTag = place.isVerified
    ? 'Terverifikasi Pemilik'
    : place.isFromGoogleMaps
    ? 'Data Google Maps'
    : 'Data Simulasi';

  const message = [
    `Yuk cek tempat ini di *CekDulu*: *${title}* (${place.city})`,
    `Area: ${place.campusArea}`,
    `Estimasi Budget: ${priceText}`,
    `Status / Keramaian: ${place.isOpen ? 'Buka' : 'Tutup'} · ${place.crowdLevel} (${statusTag})`,
    `Info: ${wifiText} · ${studyText}`,
    `Alamat: ${place.address}`,
    `Lokasi Google Maps: ${directionsUrl}`,
  ].join('\n');

  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
