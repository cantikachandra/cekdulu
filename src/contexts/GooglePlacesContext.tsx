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
    maxTotal?: number;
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
  nearbyError:
    'Kunci Google Maps API belum tersedia di environment ini.',
  activeRegionLabel: '',
  fetchNearbyPlaces: async () => {},
  fetchMultiCampusPlaces: async () => {},
  fetchDefaultCitiesPlaces: async () => {},
  searchPlacesByText: async () => {},
  enrichPlaceById: async () => {},
  retryActiveSearch: async () => {},
};

const GooglePlacesContext = createContext<GooglePlacesContextValue>(DEFAULT_VALUE);

const MINIMAL_PLACE_FIELDS = [
  'id',
  'displayName',
  'location',
  'formattedAddress',
  'googleMapsURI',
  'rating',
  'userRatingCount',
];

const CORE_PLACE_FIELDS = [
  ...MINIMAL_PLACE_FIELDS,
  'shortFormattedAddress',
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

function isAuthError(err: unknown): boolean {
  const msg = String(err || '').toLowerCase();
  return (
    msg.includes('api key') ||
    msg.includes('request_denied') ||
    msg.includes('referer') ||
    msg.includes('permission_denied') ||
    msg.includes('unauthenticated') ||
    msg.includes('403')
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

function describePlacesError(err: unknown, fallback: string): string {
  if (isQuotaError(err)) {
    return 'Kuota Google Maps sementara penuh. Tunggu sebentar lalu klik Muat Ulang.';
  }
  if (isAuthError(err)) {
    return 'Akses Google Maps API ditolak pada domain ini. Pastikan Maps JavaScript API & Places API (New) aktif dan domain sudah diizinkan di HTTP Referrer API key.';
  }
  return fallback;
}

async function mapInBatches<T, R>(
  items: T[],
  batchSize: number,
  worker: (item: T) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    const settled = await Promise.allSettled(slice.map(worker));
    results.push(...settled);
  }
  return results;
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
      const openNow = await withTimeout(place.isOpen(), 1500);
      if (typeof openNow === 'boolean') {
        isOpen = openNow;
        isOpenKnown = true;
      }
    } catch {
      // Fallback safely when opening hours cannot be evaluated quickly
    }
  }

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

  // Cache field tier supported by the loaded Maps JS SDK & API key: 2 = extended, 1 = core, 0 = minimal
  const fieldTierRef = useRef<0 | 1 | 2>(2);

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
      byDistance: boolean,
      includedPrimaryTypes: string[] = ['cafe', 'coffee_shop', 'restaurant', 'bakery']
    ): Promise<GooglePlaceLike[]> => {
      if (!placesLib) return [];
      const { Place, SearchNearbyRankPreference } = placesLib;
      const clampedRadius = Math.min(Math.max(radiusMeters, 300), 50000);
      const clampedMax = Math.min(Math.max(maxResultCount, 1), 20);
      const execute = async (fields: string[]) => {
        const res = (await withTimeout(
          Place.searchNearby({
            fields,
            locationRestriction: {
              center: { lat, lng },
              radius: clampedRadius,
            },
            includedPrimaryTypes,
            maxResultCount: clampedMax,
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

      if (fieldTierRef.current >= 2) {
        try {
          return await execute(EXTENDED_PLACE_FIELDS);
        } catch (err) {
          if (isQuotaError(err) || isAuthError(err)) throw err;
          fieldTierRef.current = 1;
        }
      }
      if (fieldTierRef.current >= 1) {
        try {
          return await execute(CORE_PLACE_FIELDS);
        } catch (err) {
          if (isQuotaError(err) || isAuthError(err)) throw err;
          fieldTierRef.current = 0;
        }
      }
      return await execute(MINIMAL_PLACE_FIELDS);
    },
    [placesLib]
  );

  const fetchNearbyPlaces = useCallback(
    async ({
      lat,
      lng,
      cityHint,
      regionLabel,
      radiusMeters = 5000,
      byDistance = true,
      maxTotal = 25,
      cacheKey,
      forceRefresh = false,
    }: {
      lat: number;
      lng: number;
      cityHint: string;
      regionLabel: string;
      radiusMeters?: number;
      byDistance?: boolean;
      maxTotal?: number;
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
          maxTotal,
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
        // Google Places searchNearby caps maxResultCount at 20 per call.
        // Run 2 complementary queries (cafes/coffee/bakery + restaurants) to gather up to 25 nearest real places.
        const effectiveRadius = Math.max(radiusMeters, 5000);
        const queryConfigs: Array<{ types: string[]; limit: number }> =
          maxTotal > 20 || byDistance
            ? [
                { types: ['cafe', 'coffee_shop', 'bakery'], limit: 15 },
                { types: ['restaurant'], limit: 15 },
              ]
            : [{ types: ['cafe', 'coffee_shop', 'restaurant', 'bakery'], limit: Math.min(maxTotal, 20) }];

        const settled = await Promise.allSettled(
          queryConfigs.map((cfg) =>
            runSearchNearbyWithFallback(
              lat,
              lng,
              effectiveRadius,
              cfg.limit,
              byDistance,
              cfg.types
            )
          )
        );

        const rawMerged: GooglePlaceLike[] = [];
        const seenRaw = new Set<string>();
        let anySuccess = false;
        let sawQuota = false;
        let firstError: unknown = null;

        for (const result of settled) {
          if (result.status === 'fulfilled') {
            anySuccess = true;
            for (const p of result.value) {
              if (!seenRaw.has(p.id)) {
                seenRaw.add(p.id);
                rawMerged.push(p);
              }
            }
          } else {
            if (!firstError) firstError = result.reason;
            if (isQuotaError(result.reason)) {
              sawQuota = true;
            }
          }
        }

        if (sawQuota) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }

        if (!anySuccess) {
          throw firstError || new Error('GOOGLE_PLACES_EMPTY_ERROR');
        }

        const mapped = await Promise.all(
          rawMerged.map((p) =>
            mapGooglePlaceToRecord(p, { lat, lng }, cityHint, regionLabel)
          )
        );
        const valid = mapped
          .filter((item): item is PlaceRecord => item !== null)
          .sort((a, b) =>
            byDistance
              ? a.distanceKm - b.distanceKm
              : (b.gmapsRating || 0) - (a.gmapsRating || 0)
          )
          .slice(0, maxTotal);

        setPlacesByRegion((prev) => ({ ...prev, [cacheKey]: valid }));
      } catch (err) {
        attemptedRegionKeysRef.current.delete(cacheKey);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setNearbyError(
          describePlacesError(
            err,
            'Tidak dapat memuat daftar tempat terbaru dari Google Maps saat ini.'
          )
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
        const settled = await mapInBatches(hubs, 3, async (hub) => {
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
        });

        const merged: PlaceRecord[] = [];
        const seen = new Set<string>();
        let anySuccess = false;
        let sawQuota = false;
        let firstError: unknown = null;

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
          } else {
            if (!firstError) firstError = result.reason;
            if (isQuotaError(result.reason)) {
              sawQuota = true;
            }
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
            describePlacesError(
              firstError,
              'Tidak dapat memuat daftar tempat terbaru dari Google Maps saat ini.'
            )
          );
        }
      } catch (err) {
        attemptedRegionKeysRef.current.delete(cacheKey);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setNearbyError(
          describePlacesError(
            err,
            'Tidak dapat memuat daftar tempat terbaru dari Google Maps saat ini.'
          )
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
        // Use just 1 wide central query per city to stay comfortably within free/demo key quotas
        const primary = hubs[0];
        if (!primary) return { items: [], ok: false, quota: false, firstError: null };
        const wideRadius = targetCity === 'Surabaya' ? 6000 : 5000;
        const settled = await mapInBatches([primary], 1, async (hub) => {
          const rawPlaces = await runSearchNearbyWithFallback(
            hub.lat,
            hub.lng,
            wideRadius,
            Math.min(Math.max(limitCount, 12), 20),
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
        });

        const list: PlaceRecord[] = [];
        const seen = new Set<string>();
        let ok = false;
        let quota = false;
        let firstError: unknown = null;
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
          } else {
            if (!firstError) firstError = r.reason;
            if (isQuotaError(r.reason)) {
              quota = true;
            }
          }
        }
        // Rank by Google Maps rating
        const sorted = list.sort((a, b) => (b.gmapsRating || 0) - (a.gmapsRating || 0));
        return {
          items: sorted.slice(0, limitCount),
          ok,
          quota,
          firstError,
        };
      };

      try {
        // Fetch Malang then Surabaya sequentially in small batches to avoid bursting rate limits
        const malangRes = await fetchGroup(malangHubs, 'Malang', malangTarget);
        const surabayaRes = await fetchGroup(surabayaHubs, 'Surabaya', surabayaTarget);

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
            describePlacesError(
              malangRes.firstError || surabayaRes.firstError,
              'Tidak dapat memuat daftar tempat terbaru dari Google Maps saat ini.'
            )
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
          describePlacesError(
            err,
            'Tidak dapat memuat daftar tempat terbaru dari Google Maps saat ini.'
          )
        );
      } finally {
        setNearbyLoading(false);
      }
    },
    [placesLib, runSearchNearbyWithFallback]
  );

  // Sync a directory/owner place with Google Maps metadata (no photo requests)
  const enrichPlaceById = useCallback(
    async (place: PlaceRecord) => {
      if (!placesLib || !place.googlePlaceId || place.isFromGoogleMaps) return;
      if (attemptedEnrichIdsRef.current.has(place.id)) return;
      attemptedEnrichIdsRef.current.add(place.id);

      try {
        const { Place } = placesLib;
        const gPlace = new Place({ id: place.googlePlaceId });
        const runFetch = async (fields: string[]) => {
          await gPlace.fetchFields({ fields });
        };

        if (fieldTierRef.current >= 2) {
          try {
            await runFetch([
              'displayName',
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
            if (isQuotaError(err) || isAuthError(err)) throw err;
            fieldTierRef.current = 1;
            await runFetch([
              'displayName',
              'googleMapsURI',
              'rating',
              'userRatingCount',
              'regularOpeningHours',
              'priceLevel',
            ]);
          }
        } else if (fieldTierRef.current >= 1) {
          try {
            await runFetch([
              'displayName',
              'googleMapsURI',
              'rating',
              'userRatingCount',
              'regularOpeningHours',
              'priceLevel',
            ]);
          } catch (err) {
            if (isQuotaError(err) || isAuthError(err)) throw err;
            fieldTierRef.current = 0;
            await runFetch(['displayName', 'googleMapsURI', 'rating', 'userRatingCount']);
          }
        } else {
          await runFetch(['displayName', 'googleMapsURI', 'rating', 'userRatingCount']);
        }

        const typed = gPlace as unknown as GooglePlaceLike;
        const hours = extractHours(typed.regularOpeningHours?.weekdayDescriptions);
        const price = mapPriceInfo(typed.priceRange, typed.priceLevel);
        const servesOptions = extractServesOptions(typed);

        const nextEnrichment: GoogleMapsEnrichment = {
          googlePlaceId: place.googlePlaceId,
        };
        if (typed.displayName) nextEnrichment.gmapsTitle = typed.displayName;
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

        let rawPlaces: GooglePlaceLike[] = [];
        if (fieldTierRef.current >= 2) {
          try {
            rawPlaces = await execute(EXTENDED_PLACE_FIELDS);
          } catch (err) {
            if (isQuotaError(err) || isAuthError(err)) throw err;
            fieldTierRef.current = 1;
          }
        }
        if (rawPlaces.length === 0 && fieldTierRef.current === 1) {
          try {
            rawPlaces = await execute(CORE_PLACE_FIELDS);
          } catch (err) {
            if (isQuotaError(err) || isAuthError(err)) throw err;
            fieldTierRef.current = 0;
          }
        }
        if (rawPlaces.length === 0 && fieldTierRef.current === 0) {
          rawPlaces = await execute(MINIMAL_PLACE_FIELDS);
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
          describePlacesError(
            err,
            'Tidak dapat mencari tempat di Google Maps saat ini.'
          )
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
