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
import type { CampusHub } from '../lib/campusHubs';
import { formatRupiah } from '../lib/format';
import { calculateDistanceKm, getGoogleMapsApiKey } from '../lib/maps';
import type {
  PlaceCategory,
  PlacePhotoAttribution,
  PlacePhotoItem,
  PlaceRecord,
} from '../types/cekdulu';

export interface GoogleMapsEnrichment {
  googlePlaceId?: string;
  gmapsTitle?: string;
  gmapsPhotoUri?: string;
  gmapsPhotoAttribution?: PlacePhotoAttribution;
  gmapsPhotos?: PlacePhotoItem[];
  googleMapsUri?: string;
  websiteUri?: string;
  gmapsRating?: number;
  gmapsUserRatingCount?: number;
  openHoursSchedule?: string[];
  openHoursToday?: string;
  priceRangeText?: string;
  servesOptions?: string[];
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
  fetchMultiCampusPlaces: (params: {
    hubs: CampusHub[];
    regionLabel: string;
    cacheKey: string;
    maxPerHub?: number;
    maxTotal?: number;
    forceRefresh?: boolean;
  }) => Promise<void>;
  fetchDefaultCitiesPlaces: (params: {
    malangHubs: CampusHub[];
    surabayaHubs: CampusHub[];
    malangTarget?: number;
    surabayaTarget?: number;
  }) => Promise<void>;
  searchPlacesByText: (
    queryText: string,
    cityHint: string,
    center?: { lat: number; lng: number }
  ) => Promise<void>;
  enrichPlaceById: (place: PlaceRecord) => Promise<void>;
  retryActiveSearch: () => Promise<void>;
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
  fetchMultiCampusPlaces: async () => {},
  fetchDefaultCitiesPlaces: async () => {},
  searchPlacesByText: async () => {},
  enrichPlaceById: async () => {},
  retryActiveSearch: async () => {},
};

const GooglePlacesContext = createContext<GooglePlacesContextValue>(DEFAULT_VALUE);

const CORE_PLACE_FIELDS = [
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
];

const EXTENDED_PLACE_FIELDS = [
  ...CORE_PLACE_FIELDS,
  'priceRange',
  'websiteURI',
  'servesCoffee',
  'servesBreakfast',
  'servesLunch',
  'servesDinner',
  'servesDessert',
  'hasDineIn',
  'hasTakeout',
  'hasOutdoorSeating',
  'isGoodForGroups',
];

function isInvalidFieldError(err: unknown): boolean {
  const msg = String(err || '').toLowerCase();
  if (msg.includes('api key') || msg.includes('key') || msg.includes('auth') || msg.includes('referer')) {
    return false;
  }
  return (
    msg.includes('unknown field') ||
    msg.includes('unsupported field') ||
    msg.includes('invalid field') ||
    msg.includes('invalid property') ||
    (msg.includes('field') && msg.includes('invalid'))
  );
}

function isQuotaError(err: unknown): boolean {
  const msg = String(err || '').toUpperCase();
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QUOTA') ||
    msg.includes('429')
  );
}

function withTimeout<T>(promise: Promise<T>, ms = 9000): Promise<T> {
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

interface GoogleMoneyLike {
  currencyCode?: string | null;
  units?: number | string | null;
  nanos?: number | null;
}

interface GooglePriceRangeLike {
  startPrice?: GoogleMoneyLike | null;
  endPrice?: GoogleMoneyLike | null;
}

interface GooglePlaceLike {
  id: string;
  displayName?: string | null;
  location?: { lat: () => number; lng: () => number } | null;
  formattedAddress?: string | null;
  shortFormattedAddress?: string | null;
  googleMapsURI?: string | null;
  websiteURI?: string | null;
  photos?: GooglePlacePhotoLike[];
  rating?: number | null;
  userRatingCount?: number | null;
  regularOpeningHours?: { weekdayDescriptions?: string[] } | null;
  priceLevel?: string | null;
  priceRange?: GooglePriceRangeLike | null;
  primaryType?: string | null;
  primaryTypeDisplayName?: string | null;
  servesCoffee?: boolean | null;
  servesBreakfast?: boolean | null;
  servesLunch?: boolean | null;
  servesDinner?: boolean | null;
  servesDessert?: boolean | null;
  hasDineIn?: boolean | null;
  hasTakeout?: boolean | null;
  hasOutdoorSeating?: boolean | null;
  isGoodForGroups?: boolean | null;
  isOpen?: () => Promise<boolean | undefined>;
}

function parseMoneyUnits(money?: GoogleMoneyLike | null): number | null {
  if (!money) return null;
  if (money.currencyCode && money.currencyCode.toUpperCase() !== 'IDR') return null;
  if (money.units === null || money.units === undefined) return null;
  const num = Number(money.units);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

function mapPriceInfo(
  priceRange: GooglePriceRangeLike | null | undefined,
  priceLevel: string | null | undefined
): { min: number; max: number; hasEstimate: boolean; text?: string } {
  const start = parseMoneyUnits(priceRange?.startPrice);
  const end = parseMoneyUnits(priceRange?.endPrice);
  if (start !== null && end !== null && end > 0) {
    return {
      min: start,
      max: end,
      hasEstimate: true,
      text: `${formatRupiah(start)}–${formatRupiah(end)}/org`,
    };
  }
  if (start !== null && start > 0) {
    return {
      min: start,
      max: start,
      hasEstimate: true,
      text: `Mulai ${formatRupiah(start)}/org`,
    };
  }
  if (end !== null && end > 0) {
    return {
      min: 0,
      max: end,
      hasEstimate: true,
      text: `Hingga ${formatRupiah(end)}/org`,
    };
  }

  switch (priceLevel) {
    case 'Free':
    case 'FREE':
      return { min: 0, max: 10000, hasEstimate: true, text: 'Gratis–Rp10.000/org' };
    case 'Inexpensive':
    case 'INEXPENSIVE':
      return {
        min: 12000,
        max: 28000,
        hasEstimate: true,
        text: 'Rp12.000–Rp28.000/org (Terjangkau)',
      };
    case 'Moderate':
    case 'MODERATE':
      return {
        min: 28000,
        max: 60000,
        hasEstimate: true,
        text: 'Rp28.000–Rp60.000/org (Menengah)',
      };
    case 'Expensive':
    case 'EXPENSIVE':
      return {
        min: 60000,
        max: 125000,
        hasEstimate: true,
        text: 'Rp60.000–Rp125.000/org',
      };
    case 'Very Expensive':
    case 'VERY_EXPENSIVE':
      return {
        min: 125000,
        max: 250000,
        hasEstimate: true,
        text: 'Rp125.000–Rp250.000/org',
      };
    default:
      return { min: 0, max: 0, hasEstimate: false };
  }
}

function extractPhotos(photos?: GooglePlacePhotoLike[], maxCount = 6): PlacePhotoItem[] {
  if (!photos || photos.length === 0) return [];
  const list: PlacePhotoItem[] = [];
  for (const photo of photos.slice(0, maxCount)) {
    try {
      const uri = photo.getURI({ maxWidth: 640 });
      if (!uri) continue;
      const attr = photo.authorAttributions?.[0];
      const attribution: PlacePhotoAttribution | undefined = attr?.displayName
        ? {
            displayName: attr.displayName,
            uri: attr.uri || undefined,
          }
        : undefined;
      list.push({ uri, attribution });
    } catch {
      // Skip individual photo URI errors safely
    }
  }
  return list;
}

function extractServesOptions(place: GooglePlaceLike): string[] {
  const options: string[] = [];
  if (place.servesCoffee) options.push('Kopi');
  if (place.servesBreakfast) options.push('Sarapan');
  if (place.servesLunch) options.push('Makan Siang');
  if (place.servesDinner) options.push('Makan Malam');
  if (place.servesDessert) options.push('Dessert');
  if (place.hasDineIn) options.push('Dine-in');
  if (place.hasTakeout) options.push('Takeaway');
  if (place.hasOutdoorSeating) options.push('Outdoor');
  if (place.isGoodForGroups) options.push('Cocok Grup');
  return options;
}

function extractHours(weekdayDescriptions?: string[] | null): {
  openHours: string;
  openHoursToday?: string;
  openHoursSchedule?: string[];
} {
  if (!weekdayDescriptions || weekdayDescriptions.length === 0) {
    return { openHours: 'Jam buka tersedia di Google Maps' };
  }
  const todayIdx = (new Date().getDay() + 6) % 7;
  const fullToday = weekdayDescriptions[todayIdx] || weekdayDescriptions[0];
  const colonIdx = fullToday.indexOf(':');
  const todayTimeOnly = colonIdx >= 0 ? fullToday.slice(colonIdx + 1).trim() : fullToday;
  return {
    openHours: fullToday,
    openHoursToday: todayTimeOnly,
    openHoursSchedule: weekdayDescriptions,
  };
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
  const price = mapPriceInfo(place.priceRange, place.priceLevel);

  let isOpen = true;
  let isOpenKnown = false;
  if (typeof place.isOpen === 'function') {
    try {
      const openNow = await place.isOpen();
      if (typeof openNow === 'boolean') {
        isOpen = openNow;
        isOpenKnown = true;
      }
    } catch {
      // Fallback safely when opening hours cannot be evaluated
    }
  }

  const gmapsPhotos = extractPhotos(place.photos, 6);
  const firstPhoto = gmapsPhotos[0];
  const hours = extractHours(place.regularOpeningHours?.weekdayDescriptions);
  const servesOptions = extractServesOptions(place);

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

  const title = place.displayName || 'Tempat Sekitar Lokasi';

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
    websiteUri: place.websiteURI || undefined,
    lat,
    lng,
    distanceKm: calculateDistanceKm(center.lat, center.lng, lat, lng),
    priceMin: price.min,
    priceMax: price.max,
    priceRangeText: price.text,
    hasPriceEstimate: price.hasEstimate,
    openHours: hours.openHours,
    openHoursToday: hours.openHoursToday,
    openHoursSchedule: hours.openHoursSchedule,
    isOpen,
    isOpenKnown,
    crowdLevel: 'Sedang',
    cleanlinessRating: typeof place.rating === 'number' ? place.rating : 4.5,
    comfortRating: typeof place.rating === 'number' ? place.rating : 4.5,
    atmosphere:
      ratingParts.length > 0
        ? ratingParts.join(' · ')
        : 'Tempat makan & nongkrong sekitar lokasi',
    hasWifi: false,
    studyFriendly:
      category === 'Kafe Belajar' ||
      category === 'Kedai Kopi' ||
      Boolean(place.isGoodForGroups),
    hasOutlets: false,
    hasAc: false,
    servesOptions: servesOptions.length > 0 ? servesOptions : undefined,
    isVerified: false,
    isFromGoogleMaps: true,
    gmapsPhotoUri: firstPhoto?.uri,
    gmapsPhotoAttribution: firstPhoto?.attribution,
    gmapsPhotos: gmapsPhotos.length > 0 ? gmapsPhotos : undefined,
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

  // Cache whether extended fields are supported by the loaded Maps JS SDK version
  const extendedFieldsSupportedRef = useRef<boolean>(true);

  useEffect(() => {
    if (apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE) {
      setNearbyLoading(false);
      setNearbyError(
        'Google Maps gagal dimuat pada domain ini. Periksa pembatasan HTTP Referrer API key di Google Cloud Console.'
      );
    }
  }, [apiStatus]);

  // Deduplication guards so StrictMode / re-renders never repeat in-flight or succeeded calls
  const attemptedRegionKeysRef = useRef<Set<string>>(new Set());
  const attemptedEnrichIdsRef = useRef<Set<string>>(new Set());
  const lastFetchRef = useRef<(() => Promise<void>) | null>(null);

  const runSearchNearbyWithFallback = useCallback(
    async (
      lat: number,
      lng: number,
      radiusMeters: number,
      maxResultCount: number,
      byDistance: boolean
    ): Promise<GooglePlaceLike[]> => {
      if (!placesLib) return [];
      const { Place, SearchNearbyRankPreference } = placesLib;
      const clampedRadius = Math.min(Math.max(radiusMeters, 300), 50000);
      const execute = async (fields: string[]) => {
        const res = (await withTimeout(
          Place.searchNearby({
            fields,
            locationRestriction: {
              center: { lat, lng },
              radius: clampedRadius,
            },
            includedPrimaryTypes: ['cafe', 'coffee_shop', 'restaurant', 'bakery'],
            maxResultCount,
            rankPreference: byDistance
              ? SearchNearbyRankPreference.DISTANCE
              : SearchNearbyRankPreference.POPULARITY,
            language: 'id',
            region: 'ID',
            internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
          }),
          9500
        )) as { places?: GooglePlaceLike[] };
        return res.places || [];
      };

      if (extendedFieldsSupportedRef.current) {
        try {
          return await execute(EXTENDED_PLACE_FIELDS);
        } catch (err) {
          if (isInvalidFieldError(err) && !isQuotaError(err)) {
            extendedFieldsSupportedRef.current = false;
            return await execute(CORE_PLACE_FIELDS);
          }
          throw err;
        }
      }
      return await execute(CORE_PLACE_FIELDS);
    },
    [placesLib]
  );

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
      lastFetchRef.current = async () => {
        attemptedRegionKeysRef.current.delete(cacheKey);
        await fetchNearbyPlaces({
          lat,
          lng,
          cityHint,
          regionLabel,
          radiusMeters,
          byDistance,
          cacheKey,
          forceRefresh: true,
        });
      };

      if (!placesLib) return;
      if (!forceRefresh && attemptedRegionKeysRef.current.has(cacheKey)) {
        return;
      }
      attemptedRegionKeysRef.current.add(cacheKey);

      setNearbyLoading(true);
      setNearbyError('');

      try {
        const rawPlaces = await runSearchNearbyWithFallback(
          lat,
          lng,
          radiusMeters,
          12,
          byDistance
        );

        const mapped = await Promise.all(
          rawPlaces.map((p) =>
            mapGooglePlaceToRecord(p, { lat, lng }, cityHint, regionLabel)
          )
        );
        const valid = mapped.filter((item): item is PlaceRecord => item !== null);
        setPlacesByRegion((prev) => ({ ...prev, [cacheKey]: valid }));
      } catch (err) {
        attemptedRegionKeysRef.current.delete(cacheKey);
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
    [placesLib, runSearchNearbyWithFallback]
  );

  const fetchMultiCampusPlaces = useCallback(
    async ({
      hubs,
      regionLabel,
      cacheKey,
      maxPerHub = 10,
      maxTotal,
      forceRefresh = false,
    }: {
      hubs: CampusHub[];
      regionLabel: string;
      cacheKey: string;
      maxPerHub?: number;
      maxTotal?: number;
      forceRefresh?: boolean;
    }) => {
      setActiveKey(cacheKey);
      setActiveRegionLabel(regionLabel);
      lastFetchRef.current = async () => {
        attemptedRegionKeysRef.current.delete(cacheKey);
        await fetchMultiCampusPlaces({
          hubs,
          regionLabel,
          cacheKey,
          maxPerHub,
          maxTotal,
          forceRefresh: true,
        });
      };

      if (!placesLib || hubs.length === 0) return;
      if (!forceRefresh && attemptedRegionKeysRef.current.has(cacheKey)) {
        return;
      }
      attemptedRegionKeysRef.current.add(cacheKey);

      setNearbyLoading(true);
      setNearbyError('');

      try {
        const settled = await Promise.allSettled(
          hubs.map(async (hub) => {
            const rawPlaces = await runSearchNearbyWithFallback(
              hub.lat,
              hub.lng,
              hub.radiusMeters,
              maxPerHub,
              false
            );
            const mapped = await Promise.all(
              rawPlaces.map((p) =>
                mapGooglePlaceToRecord(
                  p,
                  { lat: hub.lat, lng: hub.lng },
                  hub.city,
                  hub.regionLabel
                )
              )
            );
            return mapped.filter((item): item is PlaceRecord => item !== null);
          })
        );

        const merged: PlaceRecord[] = [];
        const seen = new Set<string>();
        let anySuccess = false;
        let sawQuota = false;

        for (const result of settled) {
          if (result.status === 'fulfilled') {
            anySuccess = true;
            for (const item of result.value) {
              const dedupeKey = item.googlePlaceId || item.id;
              if (!seen.has(dedupeKey)) {
                seen.add(dedupeKey);
                merged.push(item);
              }
            }
          } else if (isQuotaError(result.reason)) {
            sawQuota = true;
          }
        }

        if (sawQuota) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        if (anySuccess) {
          const finalList =
            typeof maxTotal === 'number' && maxTotal > 0
              ? merged.slice(0, maxTotal)
              : merged;
          setPlacesByRegion((prev) => ({ ...prev, [cacheKey]: finalList }));
        } else {
          attemptedRegionKeysRef.current.delete(cacheKey);
          setNearbyError(
            'Tidak dapat memuat daftar tempat terbaru dari Google Maps saat ini.'
          );
        }
      } catch (err) {
        attemptedRegionKeysRef.current.delete(cacheKey);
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
    [placesLib, runSearchNearbyWithFallback]
  );

  const fetchDefaultCitiesPlaces = useCallback(
    async ({
      malangHubs,
      surabayaHubs,
      malangTarget = 25,
      surabayaTarget = 15,
    }: {
      malangHubs: CampusHub[];
      surabayaHubs: CampusHub[];
      malangTarget?: number;
      surabayaTarget?: number;
    }) => {
      const combinedKey = 'city:Semua:multi';
      setActiveKey(combinedKey);
      setActiveRegionLabel('Malang & Surabaya (Area Kampus)');
      lastFetchRef.current = async () => {
        attemptedRegionKeysRef.current.delete(combinedKey);
        attemptedRegionKeysRef.current.delete('city:Malang:multi');
        attemptedRegionKeysRef.current.delete('city:Surabaya:multi');
        await fetchDefaultCitiesPlaces({
          malangHubs,
          surabayaHubs,
          malangTarget,
          surabayaTarget,
        });
      };

      if (!placesLib) return;
      if (attemptedRegionKeysRef.current.has(combinedKey)) {
        return;
      }
      attemptedRegionKeysRef.current.add(combinedKey);
      attemptedRegionKeysRef.current.add('city:Malang:multi');
      attemptedRegionKeysRef.current.add('city:Surabaya:multi');

      setNearbyLoading(true);
      setNearbyError('');

      const fetchGroup = async (hubs: CampusHub[], targetCity: string, limitCount: number) => {
        const settled = await Promise.allSettled(
          hubs.map(async (hub) => {
            const rawPlaces = await runSearchNearbyWithFallback(
              hub.lat,
              hub.lng,
              hub.radiusMeters,
              10,
              false
            );
            const mapped = await Promise.all(
              rawPlaces.map((p) =>
                mapGooglePlaceToRecord(
                  p,
                  { lat: hub.lat, lng: hub.lng },
                  hub.city,
                  hub.regionLabel
                )
              )
            );
            return mapped.filter((item): item is PlaceRecord => item !== null);
          })
        );

        const list: PlaceRecord[] = [];
        const seen = new Set<string>();
        let ok = false;
        let quota = false;
        for (const r of settled) {
          if (r.status === 'fulfilled') {
            ok = true;
            for (const item of r.value) {
              const key = item.googlePlaceId || item.id;
              if (!seen.has(key)) {
                seen.add(key);
                list.push({
                  ...item,
                  city: targetCity,
                });
              }
            }
          } else if (isQuotaError(r.reason)) {
            quota = true;
          }
        }
        // Prefer places that already have Google Maps photos & ratings
        const sorted = list.sort((a, b) => {
          const photoDiff = (b.gmapsPhotoUri ? 1 : 0) - (a.gmapsPhotoUri ? 1 : 0);
          if (photoDiff !== 0) return photoDiff;
          return (b.gmapsRating || 0) - (a.gmapsRating || 0);
        });
        return {
          items: sorted.slice(0, limitCount),
          ok,
          quota,
        };
      };

      try {
        const [malangRes, surabayaRes] = await Promise.all([
          fetchGroup(malangHubs, 'Malang', malangTarget),
          fetchGroup(surabayaHubs, 'Surabaya', surabayaTarget),
        ]);

        if (malangRes.quota || surabayaRes.quota) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        if (malangRes.ok || surabayaRes.ok) {
          const merged = [...malangRes.items, ...surabayaRes.items];
          setPlacesByRegion((prev) => ({
            ...prev,
            'city:Malang:multi': malangRes.items,
            'city:Surabaya:multi': surabayaRes.items,
            [combinedKey]: merged,
          }));
        } else {
          attemptedRegionKeysRef.current.delete(combinedKey);
          attemptedRegionKeysRef.current.delete('city:Malang:multi');
          attemptedRegionKeysRef.current.delete('city:Surabaya:multi');
          setNearbyError(
            'Tidak dapat memuat daftar tempat terbaru dari Google Maps saat ini.'
          );
        }
      } catch (err) {
        attemptedRegionKeysRef.current.delete(combinedKey);
        attemptedRegionKeysRef.current.delete('city:Malang:multi');
        attemptedRegionKeysRef.current.delete('city:Surabaya:multi');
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
    [placesLib, runSearchNearbyWithFallback]
  );

  // Sync a directory/owner place OR a Google Maps place with missing photos using Place.fetchFields
  const enrichPlaceById = useCallback(
    async (place: PlaceRecord) => {
      if (!placesLib || !place.googlePlaceId) return;
      const needsGooglePhotoRefresh =
        place.isFromGoogleMaps && (!place.gmapsPhotos || place.gmapsPhotos.length === 0);
      if (place.isFromGoogleMaps && !needsGooglePhotoRefresh) return;
      if (attemptedEnrichIdsRef.current.has(place.id)) return;
      attemptedEnrichIdsRef.current.add(place.id);

      try {
        const { Place } = placesLib;
        const gPlace = new Place({ id: place.googlePlaceId });
        const runFetch = async (fields: string[]) => {
          await gPlace.fetchFields({ fields });
        };

        if (extendedFieldsSupportedRef.current) {
          try {
            await runFetch([
              'displayName',
              'photos',
              'googleMapsURI',
              'websiteURI',
              'rating',
              'userRatingCount',
              'regularOpeningHours',
              'priceLevel',
              'priceRange',
              'servesCoffee',
              'servesBreakfast',
              'servesLunch',
              'servesDinner',
              'servesDessert',
              'hasDineIn',
              'hasTakeout',
              'hasOutdoorSeating',
              'isGoodForGroups',
            ]);
          } catch (err) {
            if (isInvalidFieldError(err) && !isQuotaError(err)) {
              extendedFieldsSupportedRef.current = false;
              await runFetch([
                'displayName',
                'photos',
                'googleMapsURI',
                'rating',
                'userRatingCount',
                'regularOpeningHours',
                'priceLevel',
              ]);
            } else {
              throw err;
            }
          }
        } else {
          await runFetch([
            'displayName',
            'photos',
            'googleMapsURI',
            'rating',
            'userRatingCount',
            'regularOpeningHours',
            'priceLevel',
          ]);
        }

        const typed = gPlace as unknown as GooglePlaceLike;
        const gmapsPhotos = extractPhotos(typed.photos, 6);
        const firstPhoto = gmapsPhotos[0];
        const hours = extractHours(typed.regularOpeningHours?.weekdayDescriptions);
        const price = mapPriceInfo(typed.priceRange, typed.priceLevel);
        const servesOptions = extractServesOptions(typed);

        const nextEnrichment: GoogleMapsEnrichment = {
          googlePlaceId: place.googlePlaceId,
        };
        if (typed.displayName) nextEnrichment.gmapsTitle = typed.displayName;
        if (firstPhoto?.uri) nextEnrichment.gmapsPhotoUri = firstPhoto.uri;
        if (firstPhoto?.attribution) {
          nextEnrichment.gmapsPhotoAttribution = firstPhoto.attribution;
        }
        if (gmapsPhotos.length > 0) nextEnrichment.gmapsPhotos = gmapsPhotos;
        if (typed.googleMapsURI) nextEnrichment.googleMapsUri = typed.googleMapsURI;
        if (typed.websiteURI) nextEnrichment.websiteUri = typed.websiteURI;
        if (typeof typed.rating === 'number') nextEnrichment.gmapsRating = typed.rating;
        if (typeof typed.userRatingCount === 'number') {
          nextEnrichment.gmapsUserRatingCount = typed.userRatingCount;
        }
        if (hours.openHoursSchedule) {
          nextEnrichment.openHoursSchedule = hours.openHoursSchedule;
        }
        if (hours.openHoursToday) nextEnrichment.openHoursToday = hours.openHoursToday;
        if (price.text) nextEnrichment.priceRangeText = price.text;
        if (servesOptions.length > 0) nextEnrichment.servesOptions = servesOptions;

        setEnrichmentsById((prev) => ({
          ...prev,
          [place.id]: nextEnrichment,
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
      setActiveRegionLabel(`Hasil Pencarian: "${trimmed}"`);
      lastFetchRef.current = async () => {
        attemptedRegionKeysRef.current.delete(cacheKey);
        await searchPlacesByText(trimmed, cityHint, center);
      };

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

        const execute = async (fields: string[]) => {
          const res = (await withTimeout(
            Place.searchByText({
              textQuery,
              fields,
              locationBias: refCenter,
              maxResultCount: 12,
              language: 'id',
              region: 'ID',
              internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
            }),
            9000
          )) as { places?: GooglePlaceLike[] };
          return res.places || [];
        };

        let rawPlaces: GooglePlaceLike[];
        if (extendedFieldsSupportedRef.current) {
          try {
            rawPlaces = await execute(EXTENDED_PLACE_FIELDS);
          } catch (err) {
            if (isInvalidFieldError(err) && !isQuotaError(err)) {
              extendedFieldsSupportedRef.current = false;
              rawPlaces = await execute(CORE_PLACE_FIELDS);
            } else {
              throw err;
            }
          }
        } else {
          rawPlaces = await execute(CORE_PLACE_FIELDS);
        }

        const mapped = await Promise.all(
          rawPlaces.map((p) =>
            mapGooglePlaceToRecord(p, refCenter, cityHint, `Area ${trimmed}`)
          )
        );
        const valid = mapped.filter((item): item is PlaceRecord => item !== null);
        setPlacesByRegion((prev) => ({ ...prev, [cacheKey]: valid }));
      } catch (err) {
        attemptedRegionKeysRef.current.delete(cacheKey);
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

  const retryActiveSearch = useCallback(async () => {
    setNearbyError('');
    if (lastFetchRef.current) {
      await lastFetchRef.current();
    }
  }, []);

  const gmapsPlaces = useMemo(() => {
    if (activeKey && placesByRegion[activeKey]) {
      return placesByRegion[activeKey];
    }
    const merged: PlaceRecord[] = [];
    const seen = new Set<string>();
    for (const list of Object.values(placesByRegion)) {
      for (const item of list) {
        const dedupeKey = item.googlePlaceId || item.id;
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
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
      fetchMultiCampusPlaces,
      fetchDefaultCitiesPlaces,
      searchPlacesByText,
      enrichPlaceById,
      retryActiveSearch,
    }),
    [
      placesLib,
      gmapsPlaces,
      enrichmentsById,
      nearbyLoading,
      nearbyError,
      activeRegionLabel,
      fetchNearbyPlaces,
      fetchMultiCampusPlaces,
      fetchDefaultCitiesPlaces,
      searchPlacesByText,
      enrichPlaceById,
      retryActiveSearch,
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
