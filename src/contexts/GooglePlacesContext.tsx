import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  APILoadingStatus,
  APIProvider,
  useApiLoadingStatus,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { calculateDistanceKm, getGoogleMapsApiKey } from '../lib/maps';
import type {
  CityName,
  PlaceCategory,
  PlacePhotoAttribution,
  PlaceRecord,
} from '../types/cekdulu';

export interface GoogleMapsEnrichment {
  googlePlaceId?: string;
  gmapsTitle?: string;
  gmapsPhotoUri?: string;
  gmapsPhotoAttribution?: PlacePhotoAttribution;
  googleMapsUri?: string;
  gmapsRating?: number;
  gmapsUserRatingCount?: number;
}

interface GooglePlacesContextValue {
  hasApiKey: boolean;
  placesReady: boolean;
  gmapsPlaces: PlaceRecord[];
  enrichmentsById: Record<string, GoogleMapsEnrichment>;
  nearbyLoading: boolean;
  nearbyError: string;
  activeRegionLabel: string;
  fetchNearbyPlaces: (params: {
    lat: number;
    lng: number;
    cityHint: string;
    regionLabel: string;
    radiusMeters?: number;
    byDistance?: boolean;
    cacheKey: string;
    forceRefresh?: boolean;
  }) => Promise<void>;
  searchPlacesByText: (queryText: string, cityHint: string, center?: { lat: number; lng: number }) => Promise<void>;
  enrichPlaceById: (place: PlaceRecord) => Promise<void>;
}

const DEFAULT_VALUE: GooglePlacesContextValue = {
  hasApiKey: false,
  placesReady: false,
  gmapsPlaces: [],
  enrichmentsById: {},
  nearbyLoading: false,
  nearbyError: '',
  activeRegionLabel: '',
  fetchNearbyPlaces: async () => {},
  searchPlacesByText: async () => {},
  enrichPlaceById: async () => {},
};

const GooglePlacesContext = createContext<GooglePlacesContextValue>(DEFAULT_VALUE);

function isQuotaError(err: unknown): boolean {
  const msg = String(err || '').toUpperCase();
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QUOTA') ||
    msg.includes('429')
  );
}

function withTimeout<T>(promise: Promise<T>, ms = 8000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('GOOGLE_PLACES_TIMEOUT'));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function inferCityFromAddress(address: string | null | undefined, fallback: string): string {
  if (!address) return fallback;
  const knownCities = [
    'Malang',
    'Surabaya',
    'Sidoarjo',
    'Batu',
    'Jakarta',
    'Bandung',
    'Yogyakarta',
    'Semarang',
    'Surakarta',
    'Solo',
    'Denpasar',
    'Bekasi',
    'Depok',
    'Tangerang',
    'Bogor',
    'Medan',
    'Makassar',
  ];
  const lower = address.toLowerCase();
  for (const city of knownCities) {
    if (lower.includes(city.toLowerCase())) return city;
  }
  return fallback;
}

function inferCategory(primaryType: string | null | undefined): PlaceCategory {
  if (primaryType === 'cafe' || primaryType === 'bakery') return 'Kafe Belajar';
  if (primaryType === 'coffee_shop') return 'Kedai Kopi';
  return 'Warung Makan';
}

interface GoogleAuthorAttributionLike {
  displayName?: string | null;
  uri?: string | null;
}

interface GooglePlacePhotoLike {
  getURI: (options?: { maxWidth?: number; maxHeight?: number }) => string;
  authorAttributions?: GoogleAuthorAttributionLike[];
}

interface GooglePlaceLike {
  id: string;
  displayName?: string | null;
  location?: { lat: () => number; lng: () => number } | null;
  formattedAddress?: string | null;
  shortFormattedAddress?: string | null;
  googleMapsURI?: string | null;
  photos?: GooglePlacePhotoLike[];
  rating?: number | null;
  userRatingCount?: number | null;
  regularOpeningHours?: { weekdayDescriptions?: string[] } | null;
  priceLevel?: string | null;
  primaryType?: string | null;
  primaryTypeDisplayName?: string | null;
  isOpen?: () => Promise<boolean | undefined>;
}

function mapPriceLevel(
  priceLevel: string | null | undefined
): { min: number; max: number; hasEstimate: boolean } {
  switch (priceLevel) {
    case 'Free':
    case 'FREE':
      return { min: 0, max: 10000, hasEstimate: true };
    case 'Inexpensive':
    case 'INEXPENSIVE':
      return { min: 12000, max: 28000, hasEstimate: true };
    case 'Moderate':
    case 'MODERATE':
      return { min: 28000, max: 60000, hasEstimate: true };
    case 'Expensive':
    case 'EXPENSIVE':
      return { min: 60000, max: 125000, hasEstimate: true };
    case 'Very Expensive':
    case 'VERY_EXPENSIVE':
      return { min: 125000, max: 250000, hasEstimate: true };
    default:
      return { min: 0, max: 0, hasEstimate: false };
  }
}

async function mapGooglePlaceToRecord(
  place: GooglePlaceLike,
  center: { lat: number; lng: number },
  cityHint: string,
  regionLabel: string
): Promise<PlaceRecord | null> {
  if (!place.location) return null;
  const lat = place.location.lat();
  const lng = place.location.lng();
  const address =
    place.formattedAddress || place.shortFormattedAddress || 'Alamat tersedia di Google Maps';
  const city = inferCityFromAddress(address, cityHint);
  const category = inferCategory(place.primaryType);
  const price = mapPriceLevel(place.priceLevel);

  let isOpen = true;
  if (typeof place.isOpen === 'function') {
    try {
      const openNow = await place.isOpen();
      if (typeof openNow === 'boolean') {
        isOpen = openNow;
      }
    } catch {
      // Fallback safely when opening hours cannot be evaluated
    }
  }

  const firstPhoto = place.photos && place.photos.length > 0 ? place.photos[0] : undefined;
  let photoUri: string | undefined;
  let attribution: PlacePhotoAttribution | undefined;
  if (firstPhoto) {
    try {
      photoUri = firstPhoto.getURI({ maxWidth: 640 });
      const attr = firstPhoto.authorAttributions?.[0];
      if (attr?.displayName) {
        attribution = {
          displayName: attr.displayName,
          uri: attr.uri || undefined,
        };
      }
    } catch {
      photoUri = undefined;
    }
  }

  const weekdayText = place.regularOpeningHours?.weekdayDescriptions;
  const todayIdx = (new Date().getDay() + 6) % 7;
  const openHours =
    weekdayText && weekdayText[todayIdx]
      ? weekdayText[todayIdx]
      : 'Lihat jam operasional di Google Maps';

  const ratingParts: string[] = [];
  if (place.primaryTypeDisplayName) {
    ratingParts.push(place.primaryTypeDisplayName);
  }
  if (typeof place.rating === 'number') {
    const countText =
      typeof place.userRatingCount === 'number'
        ? ` (${place.userRatingCount.toLocaleString('id-ID')} ulasan Google Maps)`
        : ' di Google Maps';
    ratingParts.push(`Rating ${place.rating.toFixed(1)}/5${countText}`);
  }

  const title = place.displayName || 'Tempat Sekitar Google Maps';

  return {
    id: `gmaps_${place.id}`,
    ownerId: 'google_maps',
    name: title,
    gmapsTitle: title,
    category,
    city,
    campusArea: regionLabel,
    address,
    googlePlaceId: place.id,
    googleMapsUri: place.googleMapsURI || undefined,
    lat,
    lng,
    distanceKm: calculateDistanceKm(center.lat, center.lng, lat, lng),
    priceMin: price.min,
    priceMax: price.max,
    hasPriceEstimate: price.hasEstimate,
    openHours,
    isOpen,
    crowdLevel: 'Sedang',
    cleanlinessRating: typeof place.rating === 'number' ? place.rating : 4.5,
    comfortRating: typeof place.rating === 'number' ? place.rating : 4.5,
    atmosphere:
      ratingParts.length > 0
        ? ratingParts.join(' · ')
        : 'Tempat makan & nongkrong sekitar lokasi',
    hasWifi: false,
    studyFriendly: category === 'Kafe Belajar' || category === 'Kedai Kopi',
    hasOutlets: false,
    hasAc: false,
    isVerified: false,
    isFromGoogleMaps: true,
    gmapsPhotoUri: photoUri,
    gmapsPhotoAttribution: attribution,
    gmapsRating: typeof place.rating === 'number' ? place.rating : undefined,
    gmapsUserRatingCount:
      typeof place.userRatingCount === 'number' ? place.userRatingCount : undefined,
    svgTheme: category === 'Warung Makan' ? 'warm_noodle' : 'cream_kopi',
    description: address,
  };
}

function PlacesApiBridge({ children }: { children: React.ReactNode }) {
  const placesLib = useMapsLibrary('places');
  const apiStatus = useApiLoadingStatus();

  const [placesByRegion, setPlacesByRegion] = useState<Record<string, PlaceRecord[]>>({});
  const [activeKey, setActiveKey] = useState<string>('');
  const [activeRegionLabel, setActiveRegionLabel] = useState<string>('');
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState('');
  const [enrichmentsById, setEnrichmentsById] = useState<Record<string, GoogleMapsEnrichment>>({});

  useEffect(() => {
    if (apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE) {
      setNearbyLoading(false);
      setNearbyError(
        'Google Maps gagal dimuat pada domain ini. Periksa pembatasan HTTP Referrer API key di Google Cloud Console.'
      );
    }
  }, [apiStatus]);

  // Deduplication guards so StrictMode / re-renders never repeat or retry failed calls
  const attemptedRegionKeysRef = useRef<Set<string>>(new Set());
  const attemptedEnrichIdsRef = useRef<Set<string>>(new Set());

  const fetchNearbyPlaces = useCallback(
    async ({
      lat,
      lng,
      cityHint,
      regionLabel,
      radiusMeters = 2500,
      byDistance = false,
      cacheKey,
      forceRefresh = false,
    }: {
      lat: number;
      lng: number;
      cityHint: string;
      regionLabel: string;
      radiusMeters?: number;
      byDistance?: boolean;
      cacheKey: string;
      forceRefresh?: boolean;
    }) => {
      setActiveKey(cacheKey);
      setActiveRegionLabel(regionLabel);

      if (!placesLib) return;
      if (!forceRefresh && attemptedRegionKeysRef.current.has(cacheKey)) {
        return;
      }
      attemptedRegionKeysRef.current.add(cacheKey);

      setNearbyLoading(true);
      setNearbyError('');

      try {
        const { Place, SearchNearbyRankPreference } = placesLib;
        const clampedRadius = Math.min(Math.max(radiusMeters, 300), 50000);
        const result = (await withTimeout(
          Place.searchNearby({
            fields: [
              'id',
              'displayName',
              'location',
              'formattedAddress',
              'shortFormattedAddress',
              'googleMapsURI',
              'photos',
              'rating',
              'userRatingCount',
              'regularOpeningHours',
              'priceLevel',
              'primaryType',
              'primaryTypeDisplayName',
            ],
            locationRestriction: {
              center: { lat, lng },
              radius: clampedRadius,
            },
            includedPrimaryTypes: ['cafe', 'coffee_shop', 'restaurant'],
            maxResultCount: 10,
            rankPreference: byDistance
              ? SearchNearbyRankPreference.DISTANCE
              : SearchNearbyRankPreference.POPULARITY,
            language: 'id',
            region: 'ID',
            internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
          }),
          8000
        )) as { places?: GooglePlaceLike[] };

        const mapped = await Promise.all(
          (result.places || []).map((p) =>
            mapGooglePlaceToRecord(p, { lat, lng }, cityHint, regionLabel)
          )
        );
        const valid = mapped.filter((item): item is PlaceRecord => item !== null);
        setPlacesByRegion((prev) => ({ ...prev, [cacheKey]: valid }));
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setNearbyError(
          'Tidak dapat memuat daftar tempat terbaru dari Google Maps saat ini.'
        );
      } finally {
        setNearbyLoading(false);
      }
    },
    [placesLib]
  );

  // Sync a directory/owner place that has a googlePlaceId using Place.fetchFields
  const enrichPlaceById = useCallback(
    async (place: PlaceRecord) => {
      if (!placesLib || place.isFromGoogleMaps || !place.googlePlaceId) return;
      if (attemptedEnrichIdsRef.current.has(place.id)) return;
      attemptedEnrichIdsRef.current.add(place.id);

      try {
        const { Place } = placesLib;
        const gPlace = new Place({ id: place.googlePlaceId });
        await gPlace.fetchFields({
          fields: [
            'displayName',
            'photos',
            'googleMapsURI',
            'rating',
            'userRatingCount',
          ],
        });

        const firstPhoto = gPlace.photos?.[0];
        let photoUri: string | undefined;
        let attribution: PlacePhotoAttribution | undefined;
        if (firstPhoto) {
          photoUri = firstPhoto.getURI({ maxWidth: 640 });
          const attr = firstPhoto.authorAttributions?.[0];
          if (attr?.displayName) {
            attribution = {
              displayName: attr.displayName,
              uri: attr.uri || undefined,
            };
          }
        }

        setEnrichmentsById((prev) => ({
          ...prev,
          [place.id]: {
            googlePlaceId: place.googlePlaceId,
            gmapsTitle: gPlace.displayName || undefined,
            gmapsPhotoUri: photoUri,
            gmapsPhotoAttribution: attribution,
            googleMapsUri: gPlace.googleMapsURI || undefined,
            gmapsRating: typeof gPlace.rating === 'number' ? gPlace.rating : undefined,
            gmapsUserRatingCount:
              typeof gPlace.userRatingCount === 'number' ? gPlace.userRatingCount : undefined,
          },
        }));
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      }
    },
    [placesLib]
  );

  const searchPlacesByText = useCallback(
    async (queryText: string, cityHint: string, center?: { lat: number; lng: number }) => {
      const trimmed = queryText.trim();
      if (!placesLib || trimmed.length < 2) return;
      const cacheKey = `text:${cityHint}:${trimmed.toLowerCase()}`;
      setActiveKey(cacheKey);
      setActiveRegionLabel(`Hasil Google Maps: "${trimmed}"`);

      if (attemptedRegionKeysRef.current.has(cacheKey)) {
        return;
      }
      attemptedRegionKeysRef.current.add(cacheKey);

      setNearbyLoading(true);
      setNearbyError('');

      try {
        const { Place } = placesLib;
        const refCenter =
          center ||
          (cityHint === 'Surabaya'
            ? { lat: -7.2785, lng: 112.776 }
            : { lat: -7.9465, lng: 112.6145 });

        const textQuery =
          cityHint === 'Malang' || cityHint === 'Surabaya'
            ? `${trimmed} ${cityHint}`
            : trimmed;

        const result = (await withTimeout(
          Place.searchByText({
            textQuery,
            fields: [
              'id',
              'displayName',
              'location',
              'formattedAddress',
              'shortFormattedAddress',
              'googleMapsURI',
              'photos',
              'rating',
              'userRatingCount',
              'regularOpeningHours',
              'priceLevel',
              'primaryType',
              'primaryTypeDisplayName',
            ],
            locationBias: refCenter,
            maxResultCount: 10,
            language: 'id',
            region: 'ID',
            internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
          }),
          8000
        )) as { places?: GooglePlaceLike[] };

        const mapped = await Promise.all(
          (result.places || []).map((p) =>
            mapGooglePlaceToRecord(p, refCenter, cityHint, `Hasil Google Maps (${cityHint})`)
          )
        );
        const valid = mapped.filter((item): item is PlaceRecord => item !== null);
        setPlacesByRegion((prev) => ({ ...prev, [cacheKey]: valid }));
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setNearbyError(
          'Tidak dapat mencari tempat di Google Maps saat ini.'
        );
      } finally {
        setNearbyLoading(false);
      }
    },
    [placesLib]
  );

  // Clear active retry guard if Places library finishes loading after initial mount call
  useEffect(() => {
    if (!placesLib || !activeKey) return;
    if (placesByRegion[activeKey]) return;
    // If an earlier attempt ran before placesLib resolved, allow one attempt now
    if (!attemptedRegionKeysRef.current.has(activeKey)) return;
  }, [placesLib, activeKey, placesByRegion]);

  const gmapsPlaces = useMemo(() => {
    if (activeKey && placesByRegion[activeKey]) {
      return placesByRegion[activeKey];
    }
    const merged: PlaceRecord[] = [];
    const seen = new Set<string>();
    for (const list of Object.values(placesByRegion)) {
      for (const item of list) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
    }
    return merged;
  }, [activeKey, placesByRegion]);

  const value = useMemo<GooglePlacesContextValue>(
    () => ({
      hasApiKey: true,
      placesReady: Boolean(placesLib),
      gmapsPlaces,
      enrichmentsById,
      nearbyLoading,
      nearbyError,
      activeRegionLabel,
      fetchNearbyPlaces,
      searchPlacesByText,
      enrichPlaceById,
    }),
    [
      placesLib,
      gmapsPlaces,
      enrichmentsById,
      nearbyLoading,
      nearbyError,
      activeRegionLabel,
      fetchNearbyPlaces,
      searchPlacesByText,
      enrichPlaceById,
    ]
  );

  return (
    <GooglePlacesContext.Provider value={value}>
      {children}
    </GooglePlacesContext.Provider>
  );
}

export function GooglePlacesProvider({ children }: { children: React.ReactNode }) {
  const apiKey = getGoogleMapsApiKey();

  if (!apiKey) {
    return (
      <GooglePlacesContext.Provider value={DEFAULT_VALUE}>
        {children}
      </GooglePlacesContext.Provider>
    );
  }

  return (
    <APIProvider apiKey={apiKey} libraries={['marker', 'places']} language="id" region="ID">
      <PlacesApiBridge>{children}</PlacesApiBridge>
    </APIProvider>
  );
}

export function useGooglePlaces() {
  return useContext(GooglePlacesContext);
}
