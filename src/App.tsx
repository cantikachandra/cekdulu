import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import {
  Bookmark,
  Compass,
  LogOut,
  Scale,
  Store,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreMap } from './components/ExploreMap';
import { FilterBar } from './components/FilterBar';
import { GpsNearbyPanel } from './components/GpsNearbyPanel';
import { PlaceCard } from './components/PlaceCard';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { GamificationProvider, useGamification } from './contexts/GamificationContext';
import { GooglePlacesProvider, useGooglePlaces } from './contexts/GooglePlacesContext';

const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const CommunityHub = lazy(() =>
  import('./components/CommunityHub').then((m) => ({ default: m.CommunityHub }))
);
const CompareView = lazy(() =>
  import('./components/CompareView').then((m) => ({ default: m.CompareView }))
);
const OwnerDashboard = lazy(() =>
  import('./components/OwnerDashboard').then((m) => ({ default: m.OwnerDashboard }))
);
const PlaceDetailModal = lazy(() =>
  import('./components/PlaceDetailModal').then((m) => ({ default: m.PlaceDetailModal }))
);
import { db } from './lib/firebase';
import {
  DEFAULT_MALANG_HUBS,
  DEFAULT_SURABAYA_HUBS,
  findCampusHubByLabel,
  type CampusHub,
} from './lib/campusHubs';
import { FALLBACK_CAMPUS_PLACES } from './data/campusPlaces';
import { calculateDistanceKm } from './lib/maps';
import { getPlaceConditionSummary } from './lib/placeConditions';
import type {
  GpsCoordinates,
  PlaceFilters,
  PlaceRecord,
} from './types/cekdulu';

type StudentTab = 'explore' | 'compare' | 'favorites' | 'community';

const INITIAL_FILTERS: PlaceFilters = {
  search: '',
  city: 'Semua',
  maxBudget: null,
  maxDistance: null,
  onlyOpen: false,
  crowd: 'Semua',
  onlyWifi: false,
  onlyStudyFriendly: false,
  onlyOutlets: false,
  onlyMusholla: false,
};


function CekDuluApp() {
  const {
    user,
    workspaceMode,
    setWorkspaceMode,
    favoriteIds,
    toggleFavorite,
    openAuthModal,
    logout,
    authBusy,
  } = useAuth();

  const {
    hasApiKey,
    placesReady,
    gmapsPlaces,
    enrichmentsById,
    nearbyLoading,
    nearbyError,
    fetchNearbyPlaces,
    fetchMultiCampusPlaces,
    fetchDefaultCitiesPlaces,
    searchPlacesByText,
    enrichPlaceById,
    retryActiveSearch,
  } = useGooglePlaces();

  const { getPlaceCrowdAggregation, myAvailableXp } = useGamification();

  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [studentTab, setStudentTab] = useState<StudentTab>('explore');
  const [filters, setFilters] = useState<PlaceFilters>(INITIAL_FILTERS);
  const [activeCampusHub, setActiveCampusHub] = useState<CampusHub | null>(null);

  const [dbPlaces, setDbPlaces] = useState<PlaceRecord[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>('');
  const [detailPlaceId, setDetailPlaceId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Explicit opt-in GPS state with anti-hang watchdog
  const [userLocation, setUserLocation] = useState<GpsCoordinates | null>(null);
  const [gpsRegionLabel, setGpsRegionLabel] = useState<string>('Dekat Lokasimu (GPS)');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [gpsFetchNonce, setGpsFetchNonce] = useState(0);

  const gpsRequestIdRef = useRef(0);
  const gpsWatchdogRef = useRef<number | null>(null);
  const userLocationRef = useRef<GpsCoordinates | null>(null);
  const gpsLoadingRef = useRef(false);
  const didAutoRequestGpsRef = useRef(false);

  userLocationRef.current = userLocation;
  gpsLoadingRef.current = gpsLoading;

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    return () => {
      if (gpsWatchdogRef.current !== null) {
        window.clearTimeout(gpsWatchdogRef.current);
      }
    };
  }, []);

  const applyGpsCoordinates = useCallback((coords: GpsCoordinates, label = 'Dekat Lokasimu (GPS)') => {
    setUserLocation(coords);
    setGpsRegionLabel(label);
    setGpsError('');
    setGpsLoading(false);
    // Reset city filter & clear selection so map pans directly to real GPS coordinates and shows all nearby places
    setActiveCampusHub(null);
    setFilters((prev) => (prev.city !== 'Semua' ? { ...prev, city: 'Semua' } : prev));
    setSelectedPlaceId('');
    setGpsFetchNonce((n) => n + 1);
  }, []);

  const requestGpsPosition = useCallback(
    (forceHighAccuracyFallback = true) => {
      if (!('geolocation' in navigator)) {
        setGpsError('Browser atau perangkat ini tidak mendukung layanan GPS.');
        return;
      }

      if (gpsWatchdogRef.current !== null) {
        window.clearTimeout(gpsWatchdogRef.current);
      }

      const requestId = ++gpsRequestIdRef.current;
      let settled = false;

      const finishError = (message: string) => {
        if (settled || requestId !== gpsRequestIdRef.current) return;
        settled = true;
        if (gpsWatchdogRef.current !== null) {
          window.clearTimeout(gpsWatchdogRef.current);
          gpsWatchdogRef.current = null;
        }
        setGpsLoading(false);
        setGpsError(message);
      };

      const finishSuccess = (position: GeolocationPosition) => {
        if (settled || requestId !== gpsRequestIdRef.current) return;
        settled = true;
        if (gpsWatchdogRef.current !== null) {
          window.clearTimeout(gpsWatchdogRef.current);
          gpsWatchdogRef.current = null;
        }
        const coords: GpsCoordinates = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        };
        applyGpsCoordinates(coords, 'Dekat Lokasimu (GPS)');

        // Silent background accuracy upgrade if initial network fix is coarse (> 150 m)
        if (coords.accuracy && coords.accuracy > 150) {
          navigator.geolocation.getCurrentPosition(
            (precisePos) => {
              if (requestId !== gpsRequestIdRef.current) return;
              if (precisePos.coords.accuracy < (coords.accuracy ?? Infinity)) {
                setUserLocation({
                  lat: precisePos.coords.latitude,
                  lng: precisePos.coords.longitude,
                  accuracy: precisePos.coords.accuracy,
                });
              }
            },
            () => {
              // Ignore silent refinement failure
            },
            { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
          );
        }
      };

      setGpsLoading(true);
      setGpsError('');

      // Hard JS watchdog: guarantees loading spinner can NEVER get stuck even if browser geolocation stalls
      gpsWatchdogRef.current = window.setTimeout(() => {
        finishError(
          'Deteksi GPS melebihi batas waktu di browser ini. Coba ulangi atau pilih pusat area di bawah.'
        );
      }, 7000);

      // Stage 1: Fast network/WiFi geolocation so granted permissions resolve in milliseconds instead of hanging
      navigator.geolocation.getCurrentPosition(
        finishSuccess,
        (err) => {
          if (settled || requestId !== gpsRequestIdRef.current) return;
          if (err.code === err.PERMISSION_DENIED) {
            finishError(
              'Izin akses lokasi ditolak oleh browser/iframe. Izinkan lokasi di pengaturan situs atau pilih area di bawah.'
            );
            return;
          }

          if (forceHighAccuracyFallback) {
            // Stage 2: One quick retry with cached/high-accuracy fallback before failing cleanly
            navigator.geolocation.getCurrentPosition(
              finishSuccess,
              (retryErr) => {
                if (retryErr.code === retryErr.PERMISSION_DENIED) {
                  finishError(
                    'Izin akses lokasi ditolak. Aktifkan izin lokasi di browser atau pilih area di bawah.'
                  );
                } else {
                  finishError(
                    'Lokasi perangkat belum merespons. Pastikan Location Services aktif atau pilih area di bawah.'
                  );
                }
              },
              { enableHighAccuracy: true, timeout: 4000, maximumAge: 300000 }
            );
          } else {
            finishError('Gagal membaca posisi GPS saat ini. Silakan coba lagi.');
          }
        },
        { enableHighAccuracy: false, timeout: 4000, maximumAge: 120000 }
      );
    },
    [applyGpsCoordinates]
  );

  // Silently sync GPS only when permission is already granted so Malang/Surabaya lists always render cleanly on first load
  useEffect(() => {
    if (didAutoRequestGpsRef.current) return;
    didAutoRequestGpsRef.current = true;

    if (!('geolocation' in navigator) || !('permissions' in navigator) || !navigator.permissions?.query) {
      return;
    }

    let mounted = true;
    let permStatus: PermissionStatus | null = null;

    navigator.permissions
      .query({ name: 'geolocation' })
      .then((perm) => {
        if (!mounted) return;
        permStatus = perm;
        if (perm.state === 'granted') {
          requestGpsPosition(true);
        }
        perm.onchange = () => {
          if (mounted && perm.state === 'granted' && !userLocationRef.current && !gpsLoadingRef.current) {
            requestGpsPosition(true);
          }
        };
      })
      .catch(() => {
        // Stay on default Malang + Surabaya campus guide silently
      });

    return () => {
      mounted = false;
      if (permStatus) {
        permStatus.onchange = null;
      }
    };
  }, [requestGpsPosition]);

  // Trigger Google Maps Nearby Search when Places library is ready:
  // - If user selected a campus shortcut (UB, UM, UMM, Polinema, Suhat, ITS, Unair, UPN), fetch around that hub.
  // - Else if GPS is active, fetch nearest places to GPS coordinates.
  // - Else fetch multi-campus Malang (UB, UM, UMM, Polinema) or Surabaya (ITS, Unair) hubs so all campuses show real live places.
  useEffect(() => {
    if (!placesReady) return;
    if (activeCampusHub) {
      void fetchNearbyPlaces({
        lat: activeCampusHub.lat,
        lng: activeCampusHub.lng,
        cityHint: activeCampusHub.city,
        regionLabel: activeCampusHub.regionLabel,
        radiusMeters: 5000,
        byDistance: true,
        maxTotal: 25,
        cacheKey: `campus:${activeCampusHub.id}`,
      });
      return;
    }

    if (userLocation) {
      void fetchNearbyPlaces({
        lat: userLocation.lat,
        lng: userLocation.lng,
        cityHint: 'Sekitar Lokasi',
        regionLabel: gpsRegionLabel,
        radiusMeters: 5000,
        byDistance: true,
        maxTotal: 25,
        cacheKey: `gps:${userLocation.lat.toFixed(3)},${userLocation.lng.toFixed(3)}`,
        forceRefresh: gpsFetchNonce > 0,
      });
      return;
    }

    if (filters.city === 'Surabaya') {
      void fetchMultiCampusPlaces({
        hubs: DEFAULT_SURABAYA_HUBS,
        regionLabel: 'Sekitar ITS, Unair, UPN & Gubeng',
        cacheKey: 'city:Surabaya:multi',
        maxPerHub: 10,
        maxTotal: 15,
      });
      return;
    }

    if (filters.city === 'Malang') {
      void fetchMultiCampusPlaces({
        hubs: DEFAULT_MALANG_HUBS,
        regionLabel: 'Sekitar UB, UM, UMM, Polinema & Suhat',
        cacheKey: 'city:Malang:multi',
        maxPerHub: 10,
        maxTotal: 25,
      });
      return;
    }

    void fetchDefaultCitiesPlaces({
      malangHubs: DEFAULT_MALANG_HUBS,
      surabayaHubs: DEFAULT_SURABAYA_HUBS,
      malangTarget: 25,
      surabayaTarget: 15,
    });
  }, [
    placesReady,
    activeCampusHub,
    userLocation,
    gpsRegionLabel,
    gpsFetchNonce,
    filters.city,
    fetchNearbyPlaces,
    fetchMultiCampusPlaces,
    fetchDefaultCitiesPlaces,
  ]);

  const loadDirectoryData = useCallback(async () => {
    try {
      const placeSnap = await getDocs(query(collection(db, 'places'), limit(50)));
      const loadedPlaces = placeSnap.docs.map((d) => ({
        ...(d.data() as PlaceRecord),
        id: d.id,
      }));
      setDbPlaces(loadedPlaces);
    } catch (err) {
      console.warn('Tidak dapat memuat data mitra Firestore:', err);
    }
  }, []);

  useEffect(() => {
    void loadDirectoryData();
  }, [loadDirectoryData]);

  // Merge Firestore owner-verified places + Google Maps live places + live GPS distance
  const allPlaces = useMemo(() => {
    const mapById: Record<string, PlaceRecord> = {};
    const seenPlaceIds = new Set<string>();
    const seenNames = new Set<string>();

    const applyGpsAndEnrichment = (p: PlaceRecord): PlaceRecord => {
      const enrichment = enrichmentsById[p.id];
      const gpsDistanceKm = userLocation
        ? calculateDistanceKm(userLocation.lat, userLocation.lng, p.lat, p.lng)
        : undefined;
      return {
        ...p,
        ...(enrichment || {}),
        gpsDistanceKm,
      };
    };

    for (const live of dbPlaces) {
      const item = applyGpsAndEnrichment(live);
      mapById[item.id] = item;
      if (item.googlePlaceId) seenPlaceIds.add(item.googlePlaceId);
      seenNames.add(item.name.trim().toLowerCase());
    }

    for (const gm of gmapsPlaces) {
      if (gm.googlePlaceId && seenPlaceIds.has(gm.googlePlaceId)) continue;
      mapById[gm.id] = applyGpsAndEnrichment(gm);
      seenNames.add((gm.gmapsTitle || gm.name).trim().toLowerCase());
    }

    const hasActivePositionSearch = Boolean(
      userLocation || activeCampusHub || filters.search.trim().length >= 2
    );
    const shouldIncludeFallback = !(hasActivePositionSearch && gmapsPlaces.length > 0);

    // Include baseline Malang (25) & Surabaya (15) places only when no live location/search result is active
    if (shouldIncludeFallback) {
      for (const fallbackPlace of FALLBACK_CAMPUS_PLACES) {
        if (seenNames.has(fallbackPlace.name.trim().toLowerCase())) continue;
        mapById[fallbackPlace.id] = applyGpsAndEnrichment(fallbackPlace);
      }
    }

    return Object.values(mapById);
  }, [dbPlaces, gmapsPlaces, enrichmentsById, userLocation, activeCampusHub, filters.search]);

  // Nearest suggestions computed dynamically when GPS is active
  const nearestSuggestions = useMemo(() => {
    if (!userLocation) return [];
    return [...allPlaces]
      .sort(
        (a, b) =>
          (a.gpsDistanceKm ?? a.distanceKm) - (b.gpsDistanceKm ?? b.distanceKm)
      )
      .slice(0, 4);
  }, [allPlaces, userLocation]);

  const filteredPlaces = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const list = allPlaces.filter((p) => {
      if (filters.city !== 'Semua' && p.city.toLowerCase() !== filters.city.toLowerCase()) {
        return false;
      }
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.gmapsTitle || '').toLowerCase().includes(q) &&
        !p.campusArea.toLowerCase().includes(q) &&
        !p.address.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (filters.maxBudget !== null) {
        if (p.isFromGoogleMaps && !p.hasPriceEstimate) return false;
        if (p.priceMin > filters.maxBudget) return false;
      }
      const activeDistance = p.gpsDistanceKm ?? p.distanceKm;
      if (filters.maxDistance !== null && activeDistance > filters.maxDistance) {
        return false;
      }
      if (filters.onlyOpen && (p.isOpenKnown === false || !p.isOpen)) return false;
      if (filters.crowd !== 'Semua') {
        const cond = getPlaceConditionSummary(p);
        if (cond.currentCrowdLevel !== filters.crowd) return false;
      }
      if (filters.onlyWifi && !p.hasWifi) return false;
      if (filters.onlyStudyFriendly && !p.studyFriendly) return false;
      if (filters.onlyOutlets && !p.hasOutlets) return false;
      if (filters.onlyMusholla && p.hasMusholla !== true) return false;
      return true;
    });

    if (userLocation) {
      return [...list].sort(
        (a, b) =>
          (a.gpsDistanceKm ?? a.distanceKm) - (b.gpsDistanceKm ?? b.distanceKm)
      );
    }

    return [...list].sort((a, b) => {
      const verifiedDiff = (b.isVerified ? 1 : 0) - (a.isVerified ? 1 : 0);
      if (verifiedDiff !== 0) return verifiedDiff;
      return (b.gmapsRating || 0) - (a.gmapsRating || 0);
    });
  }, [allPlaces, filters, userLocation]);

  const cityCounts = useMemo(() => {
    let malang = 0;
    let surabaya = 0;
    for (const p of filteredPlaces) {
      const c = p.city.toLowerCase();
      if (c === 'malang') malang += 1;
      else if (c === 'surabaya') surabaya += 1;
    }
    return { malang, surabaya };
  }, [filteredPlaces]);

  const selectedPlace = useMemo(() => {
    if (selectedPlaceId) {
      return filteredPlaces.find((p) => p.id === selectedPlaceId) || null;
    }
    return userLocation ? null : filteredPlaces[0] || null;
  }, [filteredPlaces, selectedPlaceId, userLocation]);

  const detailPlace = useMemo(() => {
    if (!detailPlaceId) return null;
    return allPlaces.find((p) => p.id === detailPlaceId) || null;
  }, [allPlaces, detailPlaceId]);

  useEffect(() => {
    if (selectedPlace && selectedPlace.googlePlaceId && !selectedPlace.isFromGoogleMaps) {
      void enrichPlaceById(selectedPlace);
    }
  }, [selectedPlace, enrichPlaceById]);

  useEffect(() => {
    if (!detailPlace || !detailPlace.googlePlaceId || detailPlace.isFromGoogleMaps) return;
    void enrichPlaceById(detailPlace);
  }, [detailPlace, enrichPlaceById]);

  const comparedPlaces = useMemo(() => {
    return allPlaces.filter((p) => compareIds.includes(p.id));
  }, [allPlaces, compareIds]);

  const favoritePlaces = useMemo(() => {
    return allPlaces.filter((p) => favoriteIds.includes(p.id));
  }, [allPlaces, favoriteIds]);

  function handleToggleCompare(placeId: string) {
    setCompareIds((prev) => {
      if (prev.includes(placeId)) {
        return prev.filter((id) => id !== placeId);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), placeId];
      }
      return [...prev, placeId];
    });
  }

  async function handleToggleFavorite(placeId: string) {
    if (!user) {
      openAuthModal();
      return;
    }
    await toggleFavorite(placeId);
  }

  function navigateStudent(tab: StudentTab) {
    void setWorkspaceMode('mahasiswa');
    setStudentTab(tab);
  }

  function handleSearchGoogleMaps(queryText: string) {
    const matchedHub = findCampusHubByLabel(queryText);
    if (matchedHub) {
      handleSelectCampusHub(matchedHub);
      return;
    }
    setActiveCampusHub(null);
    const cityHint =
      filters.city === 'Surabaya'
        ? 'Surabaya'
        : filters.city === 'Malang'
        ? 'Malang'
        : userLocation
        ? 'Sekitar Anda'
        : 'Malang';
    void searchPlacesByText(queryText, cityHint, userLocation || undefined);
  }

  function handleSelectCampusHub(hub: CampusHub | null) {
    setSelectedPlaceId('');
    if (!hub) {
      setActiveCampusHub(null);
      setFilters((prev) => ({ ...prev, search: '' }));
      return;
    }
    setActiveCampusHub(hub);
    setUserLocation({ lat: hub.lat, lng: hub.lng });
    setGpsRegionLabel(hub.regionLabel);
    setGpsError('');
    setGpsLoading(false);
    setFilters((prev) => ({
      ...prev,
      city: 'Semua',
      search: '',
    }));
    setGpsFetchNonce((n) => n + 1);
  }

  return (
    <div className="min-h-screen bg-[#FFFBF5] text-[#1E1611] pb-20 md:pb-8">
      {/* Mandatory Google Maps Demo Key Quota Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#EADFD3]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigateStudent('explore')}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer group"
          >
            <img
              src="/assets/aistudio/6138706429175600273_c514d000.jpg"
              alt="Logo CekDulu"
              className="w-9 h-9 rounded-xl object-cover bg-black ring-1 ring-black/10 shrink-0 transition-transform group-hover:scale-105"
            />
            <span className="font-display text-xl font-extrabold tracking-tight text-orange-600">
              CekDulu
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#574B43]">
            <button
              type="button"
              onClick={() => navigateStudent('explore')}
              className={`hover:text-[#1E1611] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceMode === 'mahasiswa' && studentTab === 'explore'
                  ? 'text-orange-700 font-semibold underline'
                  : ''
              }`}
            >
              Explore
            </button>
            <button
              type="button"
              onClick={() => navigateStudent('compare')}
              className={`hover:text-[#1E1611] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceMode === 'mahasiswa' && studentTab === 'compare'
                  ? 'text-orange-700 font-semibold underline'
                  : ''
              }`}
            >
              Bandingkan
            </button>
            <button
              type="button"
              onClick={() => navigateStudent('favorites')}
              className={`hover:text-[#1E1611] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceMode === 'mahasiswa' && studentTab === 'favorites'
                  ? 'text-orange-700 font-semibold underline'
                  : ''
              }`}
            >
              Favorit
            </button>
            <button
              type="button"
              onClick={() => navigateStudent('community')}
              className={`hover:text-[#1E1611] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceMode === 'mahasiswa' && studentTab === 'community'
                  ? 'text-orange-700 font-semibold underline'
                  : ''
              }`}
            >
              Komunitas
            </button>
            <button
              type="button"
              onClick={() => void setWorkspaceMode('pemilik')}
              className={`hover:text-[#1E1611] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceMode === 'pemilik'
                  ? 'text-orange-700 font-semibold underline'
                  : ''
              }`}
            >
              Portal Mitra
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void logout()}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-[#1E1611] bg-[#FFF4E6] border border-[#EADFD3] rounded-xl hover:bg-orange-100 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-orange-600" />
                <span className="max-w-[110px] truncate">
                  {user.displayName?.split(' ')[0] || user.email?.split('@')[0] || 'Akun'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-[#6B5B51]" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={openAuthModal}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-xl hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Masuk
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Hero & Satu Pintu Role Switcher */}
        <section className="bg-gradient-to-br from-[#FFF4E6] via-[#FFFBF5] to-white border border-[#EADFD3] rounded-3xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-orange-700 tracking-wide">
              Malang & Surabaya · Kampus Area Guide
            </p>
            <h1
              className="font-display text-2xl sm:text-3xl font-extrabold text-[#1E1611] mt-1.5 leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Cek budget, keramaian, dan spot nugas sebelum berangkat.
            </h1>
            <p className="text-sm text-[#574B43] mt-2 leading-relaxed">
              Satu pintu untuk mahasiswa mencari kafe dan tempat makan terdekat langsung dari Google Maps, serta bagi pelaku usaha mengelola daftar menu dan status kedai.
            </p>
          </div>

          <div className="bg-white border border-[#EADFD3] rounded-2xl p-2 flex flex-col sm:flex-row gap-1.5 shrink-0 self-start lg:self-center">
            <button
              type="button"
              onClick={() => void setWorkspaceMode('mahasiswa')}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceMode === 'mahasiswa'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-[#574B43] hover:bg-[#FFF7ED]'
              }`}
            >
              <Compass className="w-4 h-4" />
              Dashboard Mahasiswa
            </button>
            <button
              type="button"
              onClick={() => void setWorkspaceMode('pemilik')}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceMode === 'pemilik'
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-[#574B43] hover:bg-[#FFF7ED]'
              }`}
            >
              <Store className="w-4 h-4" />
              Dashboard Pelaku Usaha
            </button>
          </div>
        </section>

        {workspaceMode === 'pemilik' ? (
          <Suspense
            fallback={
              <div className="bg-white border border-[#EADFD3] rounded-2xl p-6 text-sm text-[#6B5B51]">
                Memuat Portal Pelaku Usaha...
              </div>
            }
          >
            <OwnerDashboard
              onPlacesChanged={() => void loadDirectoryData()}
              onPreviewPlace={(place) => setDetailPlaceId(place.id)}
            />
          </Suspense>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#F7EFE5] rounded-xl">
                <button
                  type="button"
                  onClick={() => setStudentTab('explore')}
                  className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    studentTab === 'explore'
                      ? 'bg-white text-[#1E1611] shadow-xs'
                      : 'text-[#574B43] hover:text-[#1E1611]'
                  }`}
                >
                  Explore & Peta
                </button>
                <button
                  type="button"
                  onClick={() => setStudentTab('compare')}
                  className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                    studentTab === 'compare'
                      ? 'bg-white text-[#1E1611] shadow-xs'
                      : 'text-[#574B43] hover:text-[#1E1611]'
                  }`}
                >
                  Bandingkan ({compareIds.length}/3)
                </button>
                <button
                  type="button"
                  onClick={() => setStudentTab('favorites')}
                  className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                    studentTab === 'favorites'
                      ? 'bg-white text-[#1E1611] shadow-xs'
                      : 'text-[#574B43] hover:text-[#1E1611]'
                  }`}
                >
                  Tersimpan ({favoriteIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStudentTab('community')}
                  className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 tabular-nums ${
                    studentTab === 'community'
                      ? 'bg-white text-[#1E1611] shadow-xs'
                      : 'text-[#574B43] hover:text-[#1E1611]'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5 text-orange-600" />
                  <span>
                    Komunitas &amp; Reward
                    {user && myAvailableXp > 0 ? ` · ${myAvailableXp} XP` : ''}
                  </span>
                </button>
              </div>
            </div>

            {studentTab === 'explore' && (
              <>
                <GpsNearbyPanel
                  userLocation={userLocation}
                  gpsLoading={gpsLoading}
                  gpsError={gpsError}
                  nearbyLoading={nearbyLoading}
                  nearestSuggestions={nearestSuggestions}
                  selectedPlaceId={selectedPlace?.id || ''}
                  onActivateGps={() => requestGpsPosition(true)}
                  onRefreshGps={() => requestGpsPosition(true)}
                  onDisableGps={() => {
                    gpsRequestIdRef.current += 1;
                    if (gpsWatchdogRef.current !== null) {
                      window.clearTimeout(gpsWatchdogRef.current);
                      gpsWatchdogRef.current = null;
                    }
                    setUserLocation(null);
                    setGpsLoading(false);
                    setGpsError('');
                    setSelectedPlaceId('');
                  }}
                  onUseFallbackLocation={(coords, label) => applyGpsCoordinates(coords, label)}
                  onSelectPlace={(p) => setSelectedPlaceId(p.id)}
                  onOpenDetail={(p) => setDetailPlaceId(p.id)}
                />

                <FilterBar
                  filters={filters}
                  onChange={(next) => {
                    if (next.city !== filters.city && activeCampusHub && activeCampusHub.city !== next.city) {
                      setActiveCampusHub(null);
                    }
                    setFilters(next);
                  }}
                  onReset={() => {
                    setActiveCampusHub(null);
                    setSelectedPlaceId('');
                    setFilters(INITIAL_FILTERS);
                  }}
                  totalResults={filteredPlaces.length}
                  malangCount={cityCounts.malang}
                  surabayaCount={cityCounts.surabaya}
                  activeCampusId={activeCampusHub?.id || null}
                  onSelectCampusHub={handleSelectCampusHub}
                  canSearchGoogleMaps={hasApiKey && placesReady}
                  gmapsSearchLoading={nearbyLoading}
                  onSearchGoogleMaps={handleSearchGoogleMaps}
                />

                {/* Map + List Split View */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-6 lg:sticky lg:top-20">
                    <ExploreMap
                      places={filteredPlaces}
                      selectedPlace={selectedPlace}
                      cityFilter={filters.city}
                      userLocation={userLocation}
                      onSelectPlace={(p) => setSelectedPlaceId(p.id)}
                      onOpenDetail={(p) => setDetailPlaceId(p.id)}
                      onPickLocation={(coords) =>
                        applyGpsCoordinates(coords, 'Titik Pilihan di Peta')
                      }
                    />
                  </div>

                  <div className="lg:col-span-6 space-y-3.5">
                    {nearbyLoading && filteredPlaces.length === 0 ? (
                      <div className="bg-white border border-[#EADFD3] rounded-2xl p-8 text-center">
                        <p className="font-display text-base font-bold text-[#1E1611]">
                          Memuat Daftar Tempat Makan...
                        </p>
                        <p className="text-xs sm:text-sm text-[#574B43] mt-1">
                          Sedang mencari kafe dan warung di sekitar area pilihanmu.
                        </p>
                      </div>
                    ) : filteredPlaces.length === 0 ? (
                      <div className="bg-white border border-[#EADFD3] rounded-2xl p-8 text-center">
                        <p className="font-display text-base font-bold text-[#1E1611]">
                          {allPlaces.length === 0
                            ? nearbyError
                              ? 'Peta / Daftar Tempat Belum Dapat Dimuat'
                              : 'Belum Ada Tempat Makan Ditemukan'
                            : 'Tidak ada tempat yang cocok dengan filtermu'}
                        </p>
                        <p className="text-xs sm:text-sm text-[#574B43] mt-1">
                          {allPlaces.length === 0
                            ? nearbyError ||
                              'Pastikan Google Maps API aktif atau gunakan kolom pencarian di atas untuk mencari kafe/warung.'
                            : 'Coba longgarkan batas budget, jarak, atau cari langsung di Google Maps.'}
                        </p>
                        {allPlaces.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setFilters(INITIAL_FILTERS)}
                            className="mt-4 min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 cursor-pointer"
                          >
                            Tampilkan Semua Tempat
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              void loadDirectoryData();
                              void retryActiveSearch();
                            }}
                            className="mt-4 min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 cursor-pointer"
                          >
                            Muat Ulang Peta &amp; Daftar Tempat
                          </button>
                        )}
                      </div>
                    ) : (
                      filteredPlaces.map((place) => {
                        const agg = getPlaceCrowdAggregation(place.id);
                        return (
                          <PlaceCard
                            key={place.id}
                            place={place}
                            isSelected={selectedPlace?.id === place.id}
                            isFavorite={favoriteIds.includes(place.id)}
                            isCompared={compareIds.includes(place.id)}
                            hasGps={Boolean(userLocation)}
                            communityCrowdLabel={agg?.label}
                            communityCrowdText={agg?.summaryText}
                            onSelectOnMap={(p) => setSelectedPlaceId(p.id)}
                            onOpenDetail={(p) => setDetailPlaceId(p.id)}
                            onToggleFavorite={(id) => void handleToggleFavorite(id)}
                            onToggleCompare={handleToggleCompare}
                          />
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}

            {studentTab === 'compare' && (
              <Suspense
                fallback={
                  <div className="bg-white border border-[#EADFD3] rounded-2xl p-6 text-sm text-[#6B5B51]">
                    Memuat perbandingan...
                  </div>
                }
              >
                <CompareView
                  places={comparedPlaces}
                  userLocation={userLocation}
                  onRemove={(id) =>
                    setCompareIds((prev) => prev.filter((item) => item !== id))
                  }
                  onOpenDetail={(p) => setDetailPlaceId(p.id)}
                  onGoExplore={() => setStudentTab('explore')}
                />
              </Suspense>
            )}

            {studentTab === 'favorites' && (
              <section className="space-y-4">
                {!user ? (
                  <div className="bg-white border border-[#EADFD3] rounded-2xl p-8 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-3">
                      <Bookmark className="w-6 h-6" />
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#1E1611]">
                      Simpan Tempat Favorit Kampusmu
                    </h3>
                    <p className="text-sm text-[#574B43] mt-1 max-w-md mx-auto">
                      Masuk dengan email & password atau akun Google agar daftar warung dan kafe favoritmu tersimpan aman di akun CekDulu.
                    </p>
                    <button
                      type="button"
                      onClick={openAuthModal}
                      className="mt-4 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 cursor-pointer"
                    >
                      Masuk / Daftar Akun
                    </button>
                  </div>
                ) : favoritePlaces.length === 0 ? (
                  <div className="bg-white border border-[#EADFD3] rounded-2xl p-8 text-center">
                    <p className="font-display text-base font-bold text-[#1E1611]">
                      Belum Ada Tempat Tersimpan
                    </p>
                    <p className="text-sm text-[#574B43] mt-1">
                      Klik ikon simpan pada kartu tempat makan di halaman Explore untuk menyimpannya di sini.
                    </p>
                    <button
                      type="button"
                      onClick={() => setStudentTab('explore')}
                      className="mt-4 min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 cursor-pointer"
                    >
                      Jelajahi Tempat
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {favoritePlaces.map((place) => {
                      const agg = getPlaceCrowdAggregation(place.id);
                      return (
                        <PlaceCard
                          key={place.id}
                          place={place}
                          isSelected={selectedPlace?.id === place.id}
                          isFavorite={true}
                          isCompared={compareIds.includes(place.id)}
                          hasGps={Boolean(userLocation)}
                          communityCrowdLabel={agg?.label}
                          communityCrowdText={agg?.summaryText}
                          onSelectOnMap={(p) => {
                            setSelectedPlaceId(p.id);
                            setStudentTab('explore');
                          }}
                          onOpenDetail={(p) => setDetailPlaceId(p.id)}
                          onToggleFavorite={(id) => void handleToggleFavorite(id)}
                          onToggleCompare={handleToggleCompare}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {studentTab === 'community' && (
              <Suspense
                fallback={
                  <div className="bg-white border border-[#EADFD3] rounded-2xl p-6 text-sm text-[#6B5B51]">
                    Memuat Komunitas &amp; Reward...
                  </div>
                }
              >
                <CommunityHub onGoExplore={() => setStudentTab('explore')} />
              </Suspense>
            )}
          </div>
        )}

        <footer className="pt-6 pb-4 border-t border-[#EADFD3] text-xs text-[#6B5B51] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="inline-flex items-center gap-2">
            <img
              src="/assets/aistudio/6138706429175600273_c514d000.jpg"
              alt="Logo CekDulu"
              className="w-6 h-6 rounded-lg object-cover bg-black ring-1 ring-black/10 shrink-0"
            />
            <span>
              <strong>CekDulu</strong> · Portal Kuliner & Spot Belajar Mahasiswa.
            </span>
          </p>
          <p>
            Temukan kafe, warung, dan tempat belajar sesuai budget sebelum berangkat.
          </p>
        </footer>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Navigasi mobile CekDulu"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#EADFD3] grid grid-cols-5 h-16"
      >
        <button
          type="button"
          onClick={() => navigateStudent('explore')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            workspaceMode === 'mahasiswa' && studentTab === 'explore'
              ? 'text-orange-600 font-semibold'
              : 'text-[#6B5B51]'
          }`}
        >
          <Compass className="w-5 h-5" />
          Explore
        </button>
        <button
          type="button"
          onClick={() => navigateStudent('compare')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            workspaceMode === 'mahasiswa' && studentTab === 'compare'
              ? 'text-orange-600 font-semibold'
              : 'text-[#6B5B51]'
          }`}
        >
          <Scale className="w-5 h-5" />
          Banding
        </button>
        <button
          type="button"
          onClick={() => navigateStudent('favorites')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            workspaceMode === 'mahasiswa' && studentTab === 'favorites'
              ? 'text-orange-600 font-semibold'
              : 'text-[#6B5B51]'
          }`}
        >
          <Bookmark className="w-5 h-5" />
          Favorit
        </button>
        <button
          type="button"
          onClick={() => navigateStudent('community')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            workspaceMode === 'mahasiswa' && studentTab === 'community'
              ? 'text-orange-600 font-semibold'
              : 'text-[#6B5B51]'
          }`}
        >
          <Trophy className="w-5 h-5" />
          Komunitas
        </button>
        <button
          type="button"
          onClick={() => void setWorkspaceMode('pemilik')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            workspaceMode === 'pemilik'
              ? 'text-orange-600 font-semibold'
              : 'text-[#6B5B51]'
          }`}
        >
          <Store className="w-5 h-5" />
          Mitra
        </button>
      </nav>

      {/* Email/Password & Google Auth Modal */}
      <Suspense fallback={null}>
        <AuthModal />
      </Suspense>

      {/* Detail Modal */}
      {detailPlace && (
        <Suspense fallback={null}>
          <PlaceDetailModal
            place={detailPlace}
            userLocation={userLocation}
            isFavorite={favoriteIds.includes(detailPlace.id)}
            isCompared={compareIds.includes(detailPlace.id)}
            onClose={() => setDetailPlaceId(null)}
            onToggleFavorite={(id) => void handleToggleFavorite(id)}
            onToggleCompare={handleToggleCompare}
          />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <GamificationProvider>
          <GooglePlacesProvider>
            <CekDuluApp />
          </GooglePlacesProvider>
        </GamificationProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
