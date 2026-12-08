import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import {
  Bookmark,
  Compass,
  LogOut,
  Scale,
  Store,
  UserCheck,
} from 'lucide-react';
import { CompareView } from './components/CompareView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreMap } from './components/ExploreMap';
import { FilterBar } from './components/FilterBar';
import { GpsNearbyPanel } from './components/GpsNearbyPanel';
import { OwnerDashboard } from './components/OwnerDashboard';
import { PlaceCard } from './components/PlaceCard';
import { PlaceDetailModal } from './components/PlaceDetailModal';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { GooglePlacesProvider, useGooglePlaces } from './contexts/GooglePlacesContext';
import { DEMO_PLACES, DEMO_REPORTS } from './data/demoPlaces';
import { db } from './lib/firebase';
import { calculateDistanceKm } from './lib/maps';
import type {
  CityName,
  GpsCoordinates,
  PlaceFilters,
  PlaceRecord,
  StudentReport,
} from './types/cekdulu';

type StudentTab = 'explore' | 'compare' | 'favorites';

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
};

const CITY_SEARCH_HUBS: Record<CityName, { lat: number; lng: number; label: string }> = {
  Malang: { lat: -7.9465, lng: 112.6145, label: 'Sekitar UB / Suhat (Google Maps)' },
  Surabaya: { lat: -7.2785, lng: 112.776, label: 'Sekitar Unair / ITS (Google Maps)' },
};

function CekDuluApp() {
  const {
    user,
    workspaceMode,
    setWorkspaceMode,
    favoriteIds,
    toggleFavorite,
    signInWithGoogle,
    logout,
    authBusy,
  } = useAuth();

  const {
    hasApiKey,
    placesReady,
    gmapsPlaces,
    enrichmentsById,
    nearbyLoading,
    fetchNearbyPlaces,
    searchPlacesByText,
    enrichPlaceById,
  } = useGooglePlaces();

  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [studentTab, setStudentTab] = useState<StudentTab>('explore');
  const [filters, setFilters] = useState<PlaceFilters>(INITIAL_FILTERS);

  const [dbPlaces, setDbPlaces] = useState<PlaceRecord[]>([]);
  const [dbReports, setDbReports] = useState<StudentReport[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(DEMO_PLACES[0].id);
  const [detailPlaceId, setDetailPlaceId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Explicit opt-in GPS state
  const [userLocation, setUserLocation] = useState<GpsCoordinates | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const requestGpsPosition = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('Browser atau perangkat ini tidak mendukung layanan GPS.');
      return;
    }

    setGpsLoading(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: GpsCoordinates = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        };
        setUserLocation(coords);
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('Izin akses lokasi ditolak. Aktifkan izin lokasi di browser untuk melihat saran terdekat.');
        } else {
          setGpsError('Gagal mendapatkan posisi GPS saat ini. Silakan coba lagi.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  // Only read GPS automatically on load if browser permission was already granted previously
  useEffect(() => {
    if (!('permissions' in navigator) || !navigator.permissions?.query) return;
    let mounted = true;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((perm) => {
        if (mounted && perm.state === 'granted') {
          requestGpsPosition();
        }
      })
      .catch(() => {
        // Ignore browsers that do not support Permissions API for geolocation
      });
    return () => {
      mounted = false;
    };
  }, [requestGpsPosition]);

  // Trigger Google Maps Nearby Search when Places library is ready (either centered on active GPS or active campus city)
  useEffect(() => {
    if (!placesReady) return;
    if (userLocation) {
      const nearestCity: CityName =
        userLocation.lat > -7.6 ? 'Surabaya' : 'Malang';
      void fetchNearbyPlaces({
        lat: userLocation.lat,
        lng: userLocation.lng,
        cityHint: nearestCity,
        regionLabel: 'Dekat Lokasimu (GPS)',
        radiusMeters: 3000,
        byDistance: true,
        cacheKey: `gps:${userLocation.lat.toFixed(3)},${userLocation.lng.toFixed(3)}`,
      });
      return;
    }

    const targetCity: CityName =
      filters.city === 'Surabaya' ? 'Surabaya' : 'Malang';
    const hub = CITY_SEARCH_HUBS[targetCity];
    void fetchNearbyPlaces({
      lat: hub.lat,
      lng: hub.lng,
      cityHint: targetCity,
      regionLabel: hub.label,
      radiusMeters: 2200,
      byDistance: false,
      cacheKey: `city:${targetCity}`,
    });
  }, [placesReady, userLocation, filters.city, fetchNearbyPlaces]);

  const loadDirectoryData = useCallback(async () => {
    try {
      const placeSnap = await getDocs(query(collection(db, 'places'), limit(50)));
      const loadedPlaces = placeSnap.docs.map((d) => ({
        ...(d.data() as PlaceRecord),
        id: d.id,
        isDemoData: false,
      }));
      setDbPlaces(loadedPlaces);
    } catch (err) {
      console.warn('Could not load Firestore places (showing Malang & Surabaya demo dataset):', err);
    }

    try {
      const repSnap = await getDocs(
        query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(25))
      );
      const loadedReports: StudentReport[] = repSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const ts = data.createdAt as { toMillis?: () => number } | undefined;
        return {
          id: d.id,
          placeId: String(data.placeId || ''),
          authorId: String(data.authorId || ''),
          authorName: String(data.authorName || 'Mahasiswa'),
          crowdLevel: (data.crowdLevel as StudentReport['crowdLevel']) || 'Sedang',
          cleanlinessRating: Number(data.cleanlinessRating || 4),
          comfortRating: Number(data.comfortRating || 4),
          wifiQuality: (data.wifiQuality as StudentReport['wifiQuality']) || 'Cukup',
          note: String(data.note || ''),
          createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
        };
      });
      setDbReports(loadedReports);
    } catch (err) {
      console.warn('Could not load Firestore reports:', err);
    }
  }, []);

  useEffect(() => {
    void loadDirectoryData();
  }, [loadDirectoryData]);

  // Merge Google Maps live places + Firestore owner-verified + Malang/Surabaya demo places + GPS distance
  const allPlaces = useMemo(() => {
    const mapById: Record<string, PlaceRecord> = {};
    const seenPlaceIds = new Set<string>();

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
    }

    for (const gm of gmapsPlaces) {
      if (gm.googlePlaceId && seenPlaceIds.has(gm.googlePlaceId)) continue;
      mapById[gm.id] = applyGpsAndEnrichment(gm);
    }

    for (const demo of DEMO_PLACES) {
      if (!mapById[demo.id]) {
        mapById[demo.id] = applyGpsAndEnrichment(demo);
      }
    }

    return Object.values(mapById);
  }, [dbPlaces, gmapsPlaces, enrichmentsById, userLocation]);

  const allReports = useMemo(() => {
    return [...dbReports, ...DEMO_REPORTS];
  }, [dbReports]);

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
      if (filters.city !== 'Semua' && p.city !== filters.city) return false;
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
      if (filters.onlyOpen && !p.isOpen) return false;
      if (filters.crowd !== 'Semua' && p.crowdLevel !== filters.crowd) return false;
      if (filters.onlyWifi && !p.hasWifi) return false;
      if (filters.onlyStudyFriendly && !p.studyFriendly) return false;
      if (filters.onlyOutlets && !p.hasOutlets) return false;
      return true;
    });

    if (userLocation) {
      return [...list].sort(
        (a, b) =>
          (a.gpsDistanceKm ?? a.distanceKm) - (b.gpsDistanceKm ?? b.distanceKm)
      );
    }

    // Prioritize Google Maps real cafes & owner-verified places cleanly before simulation demo items
    return [...list].sort((a, b) => {
      const rank = (p: PlaceRecord) =>
        p.isVerified ? 0 : p.isFromGoogleMaps ? 1 : 2;
      return rank(a) - rank(b);
    });
  }, [allPlaces, filters, userLocation]);

  const selectedPlace = useMemo(() => {
    return (
      filteredPlaces.find((p) => p.id === selectedPlaceId) ||
      filteredPlaces[0] ||
      null
    );
  }, [filteredPlaces, selectedPlaceId]);

  const detailPlace = useMemo(() => {
    if (!detailPlaceId) return null;
    return allPlaces.find((p) => p.id === detailPlaceId) || null;
  }, [allPlaces, detailPlaceId]);

  // Enrich selected or detail place if it has a googlePlaceId
  useEffect(() => {
    if (selectedPlace && selectedPlace.googlePlaceId && !selectedPlace.isFromGoogleMaps) {
      void enrichPlaceById(selectedPlace);
    }
  }, [selectedPlace, enrichPlaceById]);

  useEffect(() => {
    if (detailPlace && detailPlace.googlePlaceId && !detailPlace.isFromGoogleMaps) {
      void enrichPlaceById(detailPlace);
    }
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
      await signInWithGoogle();
      return;
    }
    await toggleFavorite(placeId);
  }

  function navigateStudent(tab: StudentTab) {
    void setWorkspaceMode('mahasiswa');
    setStudentTab(tab);
  }

  function handleSearchGoogleMaps(queryText: string) {
    const cityHint: CityName =
      filters.city === 'Surabaya'
        ? 'Surabaya'
        : filters.city === 'Malang'
        ? 'Malang'
        : userLocation && userLocation.lat > -7.6
        ? 'Surabaya'
        : 'Malang';
    void searchPlacesByText(queryText, cityHint, userLocation || undefined);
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
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => navigateStudent('explore')}
            className="font-display text-xl font-extrabold tracking-tight text-orange-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            CekDulu
          </button>

          {/* Zone 2: 4 concise single-line text nav links */}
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

          {/* Zone 3: 1 primary action */}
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
                  {user.displayName?.split(' ')[0] || 'Akun'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-[#6B5B51]" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signInWithGoogle()}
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
              Satu pintu untuk mahasiswa membandingkan kafe dan warung sekitar kampus beserta judul dan foto asli Google Maps, serta bagi pelaku usaha memperbarui menu dan kondisi tempat secara langsung.
            </p>
          </div>

          {/* Unified Single-Door Dashboard Switcher */}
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
          <OwnerDashboard
            onPlacesChanged={() => void loadDirectoryData()}
            onPreviewPlace={(place) => setDetailPlaceId(place.id)}
          />
        ) : (
          <div className="space-y-5">
            {/* Student sub-navigation strip */}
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
              </div>

              <p className="text-xs text-[#6B5B51]">
                Label <strong>Data Google Maps</strong> menampilkan judul & foto asli Google Maps; <strong>Data Simulasi</strong> untuk data demo.
              </p>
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
                  onActivateGps={requestGpsPosition}
                  onDisableGps={() => {
                    setUserLocation(null);
                    setGpsError('');
                  }}
                  onSelectPlace={(p) => setSelectedPlaceId(p.id)}
                  onOpenDetail={(p) => setDetailPlaceId(p.id)}
                />

                <FilterBar
                  filters={filters}
                  onChange={setFilters}
                  onReset={() => setFilters(INITIAL_FILTERS)}
                  totalResults={filteredPlaces.length}
                  canSearchGoogleMaps={hasApiKey && placesReady}
                  gmapsSearchLoading={nearbyLoading}
                  onSearchGoogleMaps={handleSearchGoogleMaps}
                />

                {/* Map + List Split View */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Interactive Google Map */}
                  <div className="lg:col-span-6 lg:sticky lg:top-20">
                    <ExploreMap
                      places={filteredPlaces}
                      selectedPlace={selectedPlace}
                      cityFilter={filters.city}
                      userLocation={userLocation}
                      onSelectPlace={(p) => setSelectedPlaceId(p.id)}
                      onOpenDetail={(p) => setDetailPlaceId(p.id)}
                    />
                  </div>

                  {/* Synchronized Place List */}
                  <div className="lg:col-span-6 space-y-3.5">
                    {filteredPlaces.length === 0 ? (
                      <div className="bg-white border border-[#EADFD3] rounded-2xl p-8 text-center">
                        <p className="font-display text-base font-bold text-[#1E1611]">
                          Tidak ada tempat yang cocok dengan filtermu
                        </p>
                        <p className="text-xs sm:text-sm text-[#574B43] mt-1">
                          Coba longgarkan batas budget, jarak, atau cari langsung di Google Maps.
                        </p>
                        <button
                          type="button"
                          onClick={() => setFilters(INITIAL_FILTERS)}
                          className="mt-4 min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 cursor-pointer"
                        >
                          Tampilkan Semua Tempat
                        </button>
                      </div>
                    ) : (
                      filteredPlaces.map((place) => (
                        <PlaceCard
                          key={place.id}
                          place={place}
                          isSelected={selectedPlace?.id === place.id}
                          isFavorite={favoriteIds.includes(place.id)}
                          isCompared={compareIds.includes(place.id)}
                          hasGps={Boolean(userLocation)}
                          onSelectOnMap={(p) => setSelectedPlaceId(p.id)}
                          onOpenDetail={(p) => setDetailPlaceId(p.id)}
                          onToggleFavorite={(id) => void handleToggleFavorite(id)}
                          onToggleCompare={handleToggleCompare}
                        />
                      ))
                    )}
                  </div>
                </div>
              </>
            )}

            {studentTab === 'compare' && (
              <CompareView
                places={comparedPlaces}
                userLocation={userLocation}
                onRemove={(id) =>
                  setCompareIds((prev) => prev.filter((item) => item !== id))
                }
                onOpenDetail={(p) => setDetailPlaceId(p.id)}
                onGoExplore={() => setStudentTab('explore')}
              />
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
                      Masuk dengan Google agar daftar warung dan kafe favoritmu tersimpan aman di akun CekDulu.
                    </p>
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      className="mt-4 min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 cursor-pointer"
                    >
                      Masuk dengan Google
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
                    {favoritePlaces.map((place) => (
                      <PlaceCard
                        key={place.id}
                        place={place}
                        isSelected={selectedPlace?.id === place.id}
                        isFavorite={true}
                        isCompared={compareIds.includes(place.id)}
                        hasGps={Boolean(userLocation)}
                        onSelectOnMap={(p) => {
                          setSelectedPlaceId(p.id);
                          setStudentTab('explore');
                        }}
                        onOpenDetail={(p) => setDetailPlaceId(p.id)}
                        onToggleFavorite={(id) => void handleToggleFavorite(id)}
                        onToggleCompare={handleToggleCompare}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* Clear Simulation Notice Footer */}
        <footer className="pt-6 pb-4 border-t border-[#EADFD3] text-xs text-[#6B5B51] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p>
            <strong>CekDulu</strong> · Portal Kuliner & Spot Belajar Mahasiswa Malang – Surabaya.
          </p>
          <p>
            Catatan: Data keramaian & jam operasional yang belum bertanda Terverifikasi merupakan data simulasi demo, bukan informasi real-time.
          </p>
        </footer>
      </main>

      {/* Mobile Bottom Tab Bar (under 15% mobile viewport height) */}
      <nav
        aria-label="Navigasi mobile CekDulu"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#EADFD3] grid grid-cols-4 h-16"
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
          Banding ({compareIds.length})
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

      {/* Detail Modal */}
      {detailPlace && (
        <PlaceDetailModal
          place={detailPlace}
          demoReports={allReports}
          userLocation={userLocation}
          isFavorite={favoriteIds.includes(detailPlace.id)}
          isCompared={compareIds.includes(detailPlace.id)}
          onClose={() => setDetailPlaceId(null)}
          onToggleFavorite={(id) => void handleToggleFavorite(id)}
          onToggleCompare={handleToggleCompare}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <GooglePlacesProvider>
          <CekDuluApp />
        </GooglePlacesProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
