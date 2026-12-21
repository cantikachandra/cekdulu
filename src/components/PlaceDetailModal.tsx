import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  AdvancedMarker,
  APILoadingStatus,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  Bookmark,
  Car,
  CheckCircle2,
  Clock,
  Droplets,
  ExternalLink,
  Globe,
  HelpCircle,
  MapPin,
  MessageSquarePlus,
  Navigation,
  Scale,
  Share2,
  ShieldCheck,
  Sparkles,
  Users,
  Utensils,
  Wifi,
  Wind,
  XCircle,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatRelativeTime, formatRupiah } from '../lib/format';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getPlaceConditionSummary } from '../lib/placeConditions';
import {
  buildDirectionsUrl,
  buildGoogleMapsSearchUrl,
  buildWhatsAppShareUrl,
  getGoogleMapsApiKey,
} from '../lib/maps';
import type {
  CrowdLevel,
  GpsCoordinates,
  PlaceMenuItem,
  PlaceRecord,
  StudentReport,
  WifiQuality,
} from '../types/cekdulu';
import { PlaceContributePanel } from './PlaceContributePanel';
import { PlaceMedia } from './PlaceMedia';

interface PlaceDetailModalProps {
  place: PlaceRecord;
  userLocation?: GpsCoordinates | null;
  isFavorite: boolean;
  isCompared: boolean;
  onClose: () => void;
  onToggleFavorite: (placeId: string) => void;
  onToggleCompare: (placeId: string) => void;
}

function DetailMapUnavailable({ place }: { place: PlaceRecord }) {
  return (
    <div className="w-full h-72 sm:h-80 bg-gradient-to-br from-[#FFF7ED] to-[#FFFBF5] flex flex-col items-center justify-center p-6 text-center">
      <div className="w-12 h-12 rounded-2xl bg-white border border-orange-200 flex items-center justify-center text-orange-600 mb-3">
        <MapPin className="w-6 h-6" />
      </div>
      <p className="font-display text-sm font-bold text-[#1E1611]">
        Google Maps Belum Dapat Dimuat
      </p>
      <p className="text-xs text-[#574B43] mt-1 max-w-xs">
        Buka lokasi langsung melalui aplikasi atau situs Google Maps.
      </p>
      <a
        href={buildGoogleMapsSearchUrl(place)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 min-h-[38px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 inline-flex items-center gap-1.5"
      >
        <ExternalLink className="w-3.5 h-3.5" />
        Buka di Google Maps
      </a>
    </div>
  );
}

function DetailInteractiveMap({
  place,
  userLocation,
}: {
  place: PlaceRecord;
  userLocation?: GpsCoordinates | null;
}) {
  const status = useApiLoadingStatus();
  const title = place.gmapsTitle || place.name;

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return <DetailMapUnavailable place={place} />;
  }

  return (
    <div className="w-full h-72 sm:h-80 bg-[#FFF7ED]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        center={{ lat: place.lat, lng: place.lng }}
        zoom={16}
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <AdvancedMarker position={{ lat: place.lat, lng: place.lng }} title={title}>
          <Pin
            background="#EA580C"
            borderColor="#9A3412"
            glyphColor="#FFFFFF"
            scale={1.15}
          />
        </AdvancedMarker>
        {userLocation && (
          <AdvancedMarker
            position={{ lat: userLocation.lat, lng: userLocation.lng }}
            title="Posisi GPS Kamu"
          >
            <div className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md" />
          </AdvancedMarker>
        )}
      </GoogleMap>
    </div>
  );
}

export function PlaceDetailModal({
  place,
  userLocation,
  isFavorite,
  isCompared,
  onClose,
  onToggleFavorite,
  onToggleCompare,
}: PlaceDetailModalProps) {
  const { user, openAuthModal } = useAuth();
  const apiKey = getGoogleMapsApiKey();

  const [menus, setMenus] = useState<PlaceMenuItem[]>([]);
  const [menusLoading, setMenusLoading] = useState(true);
  const [reports, setReports] = useState<StudentReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const todayScheduleIndex = (new Date().getDay() + 6) % 7;

  // Report form state
  const [crowdLevel, setCrowdLevel] = useState<CrowdLevel>(place.crowdLevel);
  const [cleanlinessRating, setCleanlinessRating] = useState<number>(5);
  const [comfortRating, setComfortRating] = useState<number>(5);
  const [wifiQuality, setWifiQuality] = useState<WifiQuality>(
    place.hasWifi ? 'Cepat' : 'Tidak Ada'
  );
  const [reportSeats, setReportSeats] = useState<string>('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    let active = true;

    async function fetchDetails() {
      setMenusLoading(true);
      setReportsLoading(true);

      const menuPath = `places/${place.id}/menus`;
      try {
        const menuSnap = await getDocs(query(collection(db, 'places', place.id, 'menus'), limit(40)));
        if (!active) return;
        const dbMenus = menuSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PlaceMenuItem, 'id'>),
        }));
        setMenus(dbMenus);
      } catch (err) {
        if (active) handleFirestoreError(err, OperationType.LIST, menuPath);
      } finally {
        if (active) setMenusLoading(false);
      }

      const reportsPath = 'reports';
      try {
        const repSnap = await getDocs(
          query(
            collection(db, 'reports'),
            where('placeId', '==', place.id),
            limit(30)
          )
        );
        if (!active) return;
        const dbReports: StudentReport[] = repSnap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            const ts = data.createdAt as { toMillis?: () => number } | undefined;
            return {
              id: d.id,
              placeId: String(data.placeId || place.id),
              authorId: String(data.authorId || ''),
              authorName: String(data.authorName || 'Mahasiswa'),
              crowdLevel: (data.crowdLevel as CrowdLevel) || 'Sedang',
              cleanlinessRating: Number(data.cleanlinessRating || 4),
              comfortRating: Number(data.comfortRating || 4),
              wifiQuality: (data.wifiQuality as WifiQuality) || 'Cukup',
              remainingSeats:
                typeof data.remainingSeats === 'number' ? data.remainingSeats : undefined,
              note: String(data.note || ''),
              createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setReports(dbReports);
      } catch (err) {
        if (active) handleFirestoreError(err, OperationType.LIST, reportsPath);
      } finally {
        if (active) setReportsLoading(false);
      }
    }

    void fetchDetails();
    return () => {
      active = false;
    };
  }, [place]);

  const computedStats = useMemo(() => {
    if (reports.length === 0) {
      return {
        cleanliness: place.cleanlinessRating,
        comfort: place.comfortRating,
        latestCrowd: undefined as CrowdLevel | undefined,
        latestSeats: undefined as number | undefined,
      };
    }
    const avgClean =
      reports.reduce((sum, r) => sum + r.cleanlinessRating, 0) / reports.length;
    const avgComfort =
      reports.reduce((sum, r) => sum + r.comfortRating, 0) / reports.length;
    const seatReport = reports.find((r) => typeof r.remainingSeats === 'number');
    return {
      cleanliness: Number(((place.cleanlinessRating + avgClean) / 2).toFixed(1)),
      comfort: Number(((place.comfortRating + avgComfort) / 2).toFixed(1)),
      latestCrowd: reports[0]?.crowdLevel,
      latestSeats: seatReport?.remainingSeats,
    };
  }, [reports, place]);

  const condition = useMemo(
    () =>
      getPlaceConditionSummary(place, {
        overrideCrowdLevel: computedStats.latestCrowd,
        overrideRemainingSeats: computedStats.latestSeats,
        hasStudentReports: reports.length > 0,
      }),
    [place, computedStats.latestCrowd, computedStats.latestSeats, reports.length]
  );

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const trimmed = note.trim();
    if (trimmed.length < 3 || trimmed.length > 300) {
      setSubmitError('Catatan singkat harus 3–300 karakter.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    setSubmitSuccess(false);

    const parsedSeats = reportSeats.trim() === '' ? undefined : Math.max(0, Math.min(500, Math.round(Number(reportSeats))));
    const payload: Record<string, unknown> = {
      placeId: place.id,
      authorId: user.uid,
      authorName: (user.displayName || 'Mahasiswa CekDulu').slice(0, 60),
      crowdLevel,
      cleanlinessRating,
      comfortRating,
      wifiQuality,
      note: trimmed,
      createdAt: serverTimestamp(),
    };
    if (typeof parsedSeats === 'number' && Number.isFinite(parsedSeats)) {
      payload.remainingSeats = parsedSeats;
    }

    try {
      const docRef = await addDoc(collection(db, 'reports'), payload);
      const optimistic: StudentReport = {
        id: docRef.id,
        placeId: place.id,
        authorId: user.uid,
        authorName: String(payload.authorName),
        crowdLevel,
        cleanlinessRating,
        comfortRating,
        wifiQuality,
        remainingSeats:
          typeof parsedSeats === 'number' && Number.isFinite(parsedSeats) ? parsedSeats : undefined,
        note: trimmed,
        createdAtMs: Date.now(),
      };
      setReports((prev) => [optimistic, ...prev]);
      setReportSeats('');
      setNote('');
      setSubmitSuccess(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reports');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1E1611]/55 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail ${place.name}`}
    >
      <div className="min-h-screen px-0 sm:px-4 py-0 sm:py-6 flex justify-center">
        <div className="w-full max-w-4xl bg-[#FFFBF5] sm:rounded-3xl border border-[#EADFD3] shadow-xl overflow-hidden flex flex-col">
          {/* Sticky Top Bar inside Detail */}
          <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#EADFD3] px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] inline-flex items-center gap-2 text-sm font-semibold text-[#1E1611] hover:text-orange-700 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Explore
            </button>

            <div className="flex items-center gap-2">
              <a
                href={buildWhatsAppShareUrl(place)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-100 transition-colors whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5" />
                Bagikan WhatsApp
              </a>
              <button
                type="button"
                onClick={() => onToggleFavorite(place.id)}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  isFavorite
                    ? 'bg-orange-50 border-orange-400 text-orange-800'
                    : 'bg-white border-[#EADFD3] text-[#574B43]'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                <span className="hidden sm:inline">{isFavorite ? 'Tersimpan' : 'Simpan'}</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleCompare(place.id)}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  isCompared
                    ? 'bg-orange-600 border-orange-600 text-white'
                    : 'bg-white border-[#EADFD3] text-[#574B43]'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isCompared ? 'Dibandingkan' : 'Bandingkan'}</span>
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-6 space-y-6">
            {/* Hero Summary Split with Uniform Place Icon */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-5 items-stretch">
              <div className="md:col-span-2 flex flex-col">
                <div className="rounded-2xl overflow-hidden border border-[#EADFD3] flex-1 min-h-[220px]">
                  <PlaceMedia
                    alt={`${place.gmapsTitle || place.name}`}
                    className="w-full h-56 md:h-full min-h-[220px]"
                  />
                </div>
              </div>

              <div className="md:col-span-3 bg-white border border-[#EADFD3] rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B5B51]">
                    <span className="font-semibold text-orange-700">{place.city}</span>
                    <span aria-hidden="true">·</span>
                    <span>{place.campusArea}</span>
                    <span aria-hidden="true">·</span>
                    <span>{place.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {(place.gpsDistanceKm ?? place.distanceKm).toFixed(1)} km
                      {userLocation ? ' dari GPS' : ''}
                    </span>
                  </div>

                  <h2 className="font-display text-2xl font-bold text-[#1E1611] mt-1.5">
                    {place.gmapsTitle || place.name}
                  </h2>

                  <p className="text-sm text-[#574B43] mt-2 leading-relaxed">
                    {place.description || place.atmosphere}
                  </p>
                </div>

                {/* Key student metrics grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#F3E9DD]">
                  <div>
                    <p className="text-[11px] text-[#6B5B51]">Estimasi / Orang</p>
                    <p className="font-mono text-xs sm:text-sm font-bold text-[#1E1611] tabular-nums mt-0.5">
                      {place.priceRangeText
                        ? place.priceRangeText
                        : place.priceMax > 0
                        ? `${formatRupiah(place.priceMin)}–${formatRupiah(place.priceMax)}`
                        : 'Cek di menu'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6B5B51]">Kondisi ({condition.currentPeriodLabel})</p>
                    <p className="text-sm font-bold text-orange-700 mt-0.5">
                      {condition.currentCrowdLabel.replace(`${condition.currentPeriodLabel}: `, '')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6B5B51]">
                      {place.isFromGoogleMaps && reports.length === 0 ? 'Rating Google' : 'Kebersihan'}
                    </p>
                    <p className="font-mono text-sm font-bold text-[#1E1611] tabular-nums mt-0.5">
                      {place.isFromGoogleMaps && reports.length === 0 && place.gmapsRating
                        ? `${place.gmapsRating.toFixed(1)} / 5.0`
                        : `${computedStats.cleanliness.toFixed(1)} / 5.0`}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6B5B51]">
                      {place.isFromGoogleMaps && reports.length === 0 ? 'Ulasan Google' : 'Kenyamanan'}
                    </p>
                    <p className="font-mono text-sm font-bold text-[#1E1611] tabular-nums mt-0.5">
                      {place.isFromGoogleMaps && reports.length === 0
                        ? place.gmapsUserRatingCount
                          ? place.gmapsUserRatingCount.toLocaleString('id-ID')
                          : '-'
                        : `${computedStats.comfort.toFixed(1)} / 5.0`}
                    </p>
                  </div>
                </div>

                {/* Hours & Facilities */}
                <div className="space-y-3 pt-3 border-t border-[#F3E9DD] text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[#1E1611] font-medium">
                      <Clock className="w-3.5 h-3.5 text-orange-600" />
                      <span
                        className={
                          place.isOpenKnown === false
                            ? 'text-[#6B5B51] font-semibold'
                            : place.isOpen
                            ? 'text-emerald-700 font-semibold'
                            : 'text-rose-700 font-semibold'
                        }
                      >
                        {place.isOpenKnown === false
                          ? 'Cek Jam Buka'
                          : place.isOpen
                          ? 'Buka Sekarang'
                          : 'Tutup Sekarang'}
                      </span>
                      <span>
                        · {place.openHoursToday || place.openHours}
                      </span>
                    </span>

                    <div className="flex flex-wrap items-center gap-3 text-[#574B43]">
                      <span className="inline-flex items-center gap-1">
                        <Wifi className="w-3.5 h-3.5 text-orange-600" />
                        {place.hasWifi ? 'WiFi Tersedia' : 'Cek di lokasi'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5 text-orange-600" />
                        {place.hasOutlets ? 'Stopkontak' : 'Terbatas'}
                      </span>
                      {place.hasAc && (
                        <span className="inline-flex items-center gap-1">
                          <Wind className="w-3.5 h-3.5 text-orange-600" />
                          Ber-AC
                        </span>
                      )}
                    </div>
                  </div>

                  {place.openHoursSchedule && place.openHoursSchedule.length > 0 && (
                    <div className="bg-[#FFFBF5] border border-[#EADFD3] rounded-xl p-3">
                      <p className="text-[11px] font-semibold text-[#1E1611] mb-1.5">
                        Jadwal Buka & Tutup Mingguan
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] tabular-nums">
                        {place.openHoursSchedule.map((line, idx) => (
                          <p
                            key={`${place.id}_sched_${idx}`}
                            className={
                              idx === todayScheduleIndex
                                ? 'font-bold text-orange-800'
                                : 'text-[#574B43]'
                            }
                          >
                            {line}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Crowd Schedule, Remaining Seats & Complete Facilities */}
            <section className="bg-white border border-[#EADFD3] rounded-2xl p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F3E9DD]">
                <div>
                  <h3 className="font-display text-base font-bold text-[#1E1611] flex items-center gap-2">
                    <Users className="w-4 h-4 text-orange-600" />
                    Kondisi Keramaian, Sisa Tempat & Fasilitas
                  </h3>
                  <p className="text-xs text-[#6B5B51] mt-0.5">
                    {condition.currentCrowdNote} · Sumber: <strong className="text-[#1E1611]">{condition.sourceLabel}</strong>
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-orange-800 bg-[#FFF4E6] border border-orange-200 px-3 py-1.5 rounded-xl tabular-nums self-start sm:self-center">
                  {condition.remainingSeats > 0
                    ? `${condition.isEstimate ? 'Est. sisa ±' : 'Sisa '}${condition.remainingSeats} dari ${condition.totalSeats} kursi`
                    : 'Tutup saat ini'}
                </span>
              </div>

              {/* Occupancy Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1E1611]">
                    {condition.currentCrowdLabel}
                  </span>
                  <span className="font-mono text-[#6B5B51] tabular-nums">
                    Terisi ±{condition.occupancyPct}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#F3E9DD] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      condition.occupancyPct >= 80
                        ? 'bg-rose-500'
                        : condition.occupancyPct >= 55
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(4, condition.occupancyPct))}%` }}
                  />
                </div>
              </div>

              {/* Time-of-day crowd schedule */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#1E1611]">
                  Pola Keramaian Berdasarkan Jam Operasional
                </p>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {condition.slots.map((slot) => {
                    const barColor = !slot.isOpenDuringSlot
                      ? 'bg-neutral-300'
                      : slot.level === 'Ramai'
                      ? 'bg-rose-500'
                      : slot.level === 'Sedang'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';
                    const textColor = !slot.isOpenDuringSlot
                      ? 'text-[#8C7A6B]'
                      : slot.level === 'Ramai'
                      ? 'text-rose-700'
                      : slot.level === 'Sedang'
                      ? 'text-amber-700'
                      : 'text-emerald-700';

                    return (
                      <div
                        key={slot.id}
                        className={`rounded-xl border p-3 space-y-1.5 ${
                          slot.isCurrent
                            ? 'bg-[#FFF7ED] border-orange-400 ring-1 ring-orange-400/20'
                            : 'bg-[#FFFBF5] border-[#EADFD3]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-[#1E1611]">
                            {slot.label}
                            {slot.isCurrent ? ' · Kini' : ''}
                          </span>
                          <span className="text-[10px] font-mono text-[#6B5B51] tabular-nums">
                            {slot.timeRange}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#EFE3D5] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${slot.isOpenDuringSlot ? slot.occupancyPct : 0}%` }}
                          />
                        </div>
                        <p className={`text-xs font-semibold ${textColor}`}>
                          {!slot.isOpenDuringSlot
                            ? 'Tutup'
                            : slot.level === 'Sepi'
                            ? 'Agak Sepi'
                            : slot.level === 'Ramai'
                            ? 'Ramai'
                            : 'Agak Ramai'}
                        </p>
                        <p className="text-[11px] text-[#574B43] leading-snug">
                          {slot.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Facilities checklist: Stopkontak, Musholla, WiFi, AC, Toilet, Parkir */}
              <div className="space-y-2.5 pt-2 border-t border-[#F3E9DD]">
                <p className="text-xs font-semibold text-[#1E1611]">
                  Ketersediaan Fasilitas (Stopkontak, Musholla &amp; Lainnya)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {condition.facilities.map((fac) => {
                    const renderIcon = () => {
                      switch (fac.key) {
                        case 'outlets':
                          return <Zap className="w-4 h-4 shrink-0" />;
                        case 'wifi':
                          return <Wifi className="w-4 h-4 shrink-0" />;
                        case 'ac':
                          return <Wind className="w-4 h-4 shrink-0" />;
                        case 'parking':
                          return <Car className="w-4 h-4 shrink-0" />;
                        case 'toilet':
                          return <Droplets className="w-4 h-4 shrink-0" />;
                        default:
                          return <CheckCircle2 className="w-4 h-4 shrink-0" />;
                      }
                    };
                    const badgeIcon =
                      fac.status === 'available' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : fac.status === 'unavailable' ? (
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      ) : (
                        <HelpCircle className="w-3.5 h-3.5 text-[#8C7A6B] shrink-0" />
                      );
                    const boxStyle =
                      fac.status === 'available'
                        ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                        : fac.status === 'unavailable'
                        ? 'bg-rose-50/50 border-rose-200/80 text-[#574B43]'
                        : 'bg-[#FFFBF5] border-[#EADFD3] text-[#574B43]';

                    return (
                      <div
                        key={fac.key}
                        className={`rounded-xl border p-3 flex items-start gap-2.5 ${boxStyle}`}
                      >
                        <div className="mt-0.5 text-orange-600">{renderIcon()}</div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-[#1E1611] truncate">
                              {fac.label}
                            </span>
                            {badgeIcon}
                          </div>
                          <p className="text-[11px] mt-0.5 leading-snug">
                            {fac.detail}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {condition.isEstimate && (
                  <p className="text-[11px] text-[#8C7A6B]">
                    Catatan: Untuk tempat yang belum terverifikasi pemilik, pola jam ramai dan sisa kursi dihitung sebagai estimasi otomatis. Status fasilitas bertanda &ldquo;Cek di lokasi&rdquo; bisa dikonfirmasi langsung atau melalui laporan mahasiswa.
                  </p>
                )}
              </div>
            </section>

            {/* Community Crowdsourcing & Gamification Panel */}
            <PlaceContributePanel place={place} userLocation={userLocation} />

            {/* Verified Owner Notice */}
            {place.isVerified && (
              <div className="rounded-2xl p-3.5 border bg-emerald-50/70 border-emerald-200 text-emerald-900 flex items-start gap-3 text-xs leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p>
                  <strong>Terverifikasi Pemilik Kedai:</strong> Jam operasional, kapasitas kursi, fasilitas, dan daftar menu dikelola langsung oleh pemilik tempat di portal CekDulu.
                </p>
              </div>
            )}

            {/* Interactive Google Maps Section */}
            <section className="bg-white border border-[#EADFD3] rounded-2xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-[#EADFD3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#1E1611] flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-orange-600" />
                    Lokasi & Alamat Lengkap
                  </h3>
                  <p className="text-xs sm:text-sm text-[#574B43] mt-1">{place.address}</p>
                  {place.googlePlaceId && (
                    <p className="text-[11px] font-mono text-[#8C7A6B] mt-0.5">
                      Place ID: {place.googlePlaceId}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={buildDirectionsUrl(place, userLocation)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-orange-700 transition-colors whitespace-nowrap"
                  >
                    <Navigation className="w-4 h-4" />
                    Get Directions
                  </a>
                </div>
              </div>

              {apiKey ? (
                <DetailInteractiveMap place={place} userLocation={userLocation} />
              ) : (
                <DetailMapUnavailable place={place} />
              )}
            </section>

            {/* Menu & Student Reports Two-Column Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Menu List */}
              <section className="bg-white border border-[#EADFD3] rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-[#1E1611] flex items-center gap-2">
                    <Utensils className="w-4 h-4 text-orange-600" />
                    Daftar Menu, Layanan & Harga
                  </h3>
                  <span className="text-xs text-[#6B5B51] tabular-nums">
                    {menus.length} item
                  </span>
                </div>

                {/* Price estimate & available dining/menu services */}
                <div className="bg-[#FFFBF5] border border-[#EADFD3] rounded-xl p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#6B5B51]">Estimasi harga per orang</span>
                    <span className="font-mono font-bold text-[#1E1611] tabular-nums">
                      {place.priceRangeText
                        ? place.priceRangeText
                        : place.priceMax > 0
                        ? `${formatRupiah(place.priceMin)}–${formatRupiah(place.priceMax)}/org`
                        : 'Lihat langsung di menu'}
                    </span>
                  </div>
                  {place.servesOptions && place.servesOptions.length > 0 && (
                    <div className="pt-2 border-t border-[#F3E9DD] text-xs">
                      <span className="text-[#6B5B51]">Tersedia: </span>
                      <span className="font-medium text-[#1E1611]">
                        {place.servesOptions.join(' · ')}
                      </span>
                    </div>
                  )}
                </div>

                {menusLoading ? (
                  <p className="text-xs text-[#6B5B51]">Memuat daftar menu...</p>
                ) : menus.length === 0 ? (
                  <div className="bg-[#FFF7ED] border border-orange-200 rounded-xl p-4 space-y-3">
                    <p className="text-xs text-[#574B43] leading-relaxed">
                      Daftar menu detail per item belum ditambahkan oleh pemilik kedai di CekDulu. Kamu tetap bisa melihat menu dan kisaran harga asli pengunjung melalui Google Maps.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={buildGoogleMapsSearchUrl(place)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Lihat Menu & Harga di Google Maps
                      </a>
                      {place.websiteUri && (
                        <a
                          href={place.websiteUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[38px] px-3.5 py-2 rounded-xl border border-orange-300 bg-white text-orange-800 text-xs font-semibold hover:bg-orange-50 inline-flex items-center gap-1.5"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          Website / Menu Kedai
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-[#F3E9DD]">
                    {menus.map((item) => (
                      <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-[#1E1611] truncate">
                              {item.name}
                            </p>
                            {item.isRecommended && (
                              <span className="text-[11px] font-medium text-orange-700 inline-flex items-center gap-0.5 shrink-0">
                                <Sparkles className="w-3 h-3" />
                                Favorit
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#6B5B51] mt-0.5">
                            {item.category}
                            {!item.isAvailable ? ' · Habis' : ''}
                          </p>
                          {item.description && (
                            <p className="text-xs text-[#574B43] mt-1">{item.description}</p>
                          )}
                        </div>
                        <span className="font-mono text-sm font-bold text-[#1E1611] tabular-nums shrink-0">
                          {formatRupiah(item.price)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Student Contributions */}
              <section className="bg-white border border-[#EADFD3] rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-[#1E1611] flex items-center gap-2">
                    <MessageSquarePlus className="w-4 h-4 text-orange-600" />
                    Laporan Kondisi Mahasiswa
                  </h3>
                  <span className="text-xs text-[#6B5B51] tabular-nums">
                    {reports.length} laporan
                  </span>
                </div>

                {/* Contribute Form */}
                {user ? (
                  <form
                    onSubmit={handleSubmitReport}
                    className="bg-[#FFFBF5] border border-[#EADFD3] rounded-xl p-4 space-y-3"
                  >
                    <p className="text-xs font-semibold text-[#1E1611]">
                      Kirim Laporan Kondisi Terkini
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-[#6B5B51] mb-1">
                          Keramaian
                        </label>
                        <select
                          value={crowdLevel}
                          onChange={(e) => setCrowdLevel(e.target.value as CrowdLevel)}
                          className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#EADFD3] text-xs text-[#1E1611]"
                        >
                          <option value="Sepi">Sepi</option>
                          <option value="Sedang">Sedang</option>
                          <option value="Ramai">Ramai</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#6B5B51] mb-1">
                          Kualitas WiFi
                        </label>
                        <select
                          value={wifiQuality}
                          onChange={(e) => setWifiQuality(e.target.value as WifiQuality)}
                          className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#EADFD3] text-xs text-[#1E1611]"
                        >
                          <option value="Cepat">Cepat</option>
                          <option value="Cukup">Cukup</option>
                          <option value="Lambat">Lambat</option>
                          <option value="Tidak Ada">Tidak Ada</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#6B5B51] mb-1">
                          Kebersihan (1–5)
                        </label>
                        <select
                          value={cleanlinessRating}
                          onChange={(e) => setCleanlinessRating(Number(e.target.value))}
                          className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#EADFD3] text-xs text-[#1E1611]"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} / 5
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#6B5B51] mb-1">
                          Kenyamanan (1–5)
                        </label>
                        <select
                          value={comfortRating}
                          onChange={(e) => setComfortRating(Number(e.target.value))}
                          className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#EADFD3] text-xs text-[#1E1611]"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} / 5
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#6B5B51] mb-1">
                        Perkiraan Sisa Kursi (Opsional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={reportSeats}
                        onChange={(e) => setReportSeats(e.target.value)}
                        placeholder="Contoh: 10"
                        className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#EADFD3] text-xs text-[#1E1611] font-mono placeholder:text-[#8C7A6B]"
                      />
                    </div>

                    <textarea
                      rows={2}
                      maxLength={300}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Contoh: Colokan di lantai 2 aman, ada musholla bersih, kursi masih lumayan kosong..."
                      className="w-full p-2.5 rounded-lg bg-white border border-[#EADFD3] text-xs text-[#1E1611] placeholder:text-[#8C7A6B] focus:outline-none focus:border-orange-500"
                    />

                    {submitError && (
                      <p className="text-xs text-rose-700 font-medium">{submitError}</p>
                    )}
                    {submitSuccess && (
                      <p className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Terima kasih! Laporan kondisimu sudah tersimpan.
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[40px] rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {submitting ? 'Mengirim laporan...' : 'Kirim Laporan Kondisi'}
                    </button>
                  </form>
                ) : (
                  <div className="bg-[#FFF7ED] border border-orange-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-[#574B43]">
                      Masuk dengan email & password atau akun Google untuk melaporkan kondisi keramaian, kebersihan, dan kenyamanan bagi mahasiswa lain.
                    </p>
                    <button
                      type="button"
                      onClick={openAuthModal}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Masuk untuk Lapor
                    </button>
                  </div>
                )}

                {/* Report Feed */}
                {reportsLoading ? (
                  <p className="text-xs text-[#6B5B51]">Memuat laporan mahasiswa...</p>
                ) : reports.length === 0 ? (
                  <p className="text-xs text-[#6B5B51] py-2">
                    Belum ada laporan mahasiswa untuk tempat ini. Jadilah yang pertama berbagi!
                  </p>
                ) : (
                  <div className="divide-y divide-[#F3E9DD] max-h-72 overflow-y-auto pr-1">
                    {reports.map((rep) => (
                      <div key={rep.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#1E1611]">{rep.authorName}</span>
                          <span className="text-[11px] text-[#8C7A6B]">
                            {formatRelativeTime(rep.createdAtMs)}
                          </span>
                        </div>
                        <p className="text-[11px] text-orange-800 mt-0.5 tabular-nums">
                          {rep.crowdLevel}
                          {typeof rep.remainingSeats === 'number'
                            ? ` · Sisa ${rep.remainingSeats} kursi`
                            : ''}{' '}
                          · Kebersihan {rep.cleanlinessRating}/5 · Nyaman{' '}
                          {rep.comfortRating}/5 · WiFi {rep.wifiQuality}
                        </p>
                        <p className="text-xs text-[#574B43] mt-1 leading-relaxed">{rep.note}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
