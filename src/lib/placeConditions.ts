import type { CrowdLevel, PlaceCategory, PlaceRecord } from '../types/cekdulu';

export type DayPeriodId = 'pagi' | 'siang' | 'sore' | 'malam';

export interface CrowdPeriodSlot {
  id: DayPeriodId;
  label: string;
  timeRange: string;
  level: CrowdLevel;
  description: string;
  occupancyPct: number;
  isOpenDuringSlot: boolean;
  isCurrent: boolean;
}

export interface FacilityStatusItem {
  key: string;
  label: string;
  status: 'available' | 'unavailable' | 'unknown';
  detail: string;
}

export interface PlaceConditionSummary {
  currentPeriodLabel: string;
  currentCrowdLevel: CrowdLevel;
  currentCrowdLabel: string;
  currentCrowdNote: string;
  occupancyPct: number;
  totalSeats: number;
  remainingSeats: number;
  seatLabel: string;
  sourceLabel: 'Update Pemilik' | 'Laporan Mahasiswa' | 'Estimasi Jam Ramai';
  isEstimate: boolean;
  slots: CrowdPeriodSlot[];
  facilities: FacilityStatusItem[];
}

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

function parseOperatingHoursRange(
  hoursText?: string
): { openHour: number; closeHour: number; is24h: boolean } | null {
  if (!hoursText) return null;
  const lower = hoursText.toLowerCase();
  if (lower.includes('24 jam')) {
    return { openHour: 0, closeHour: 24, is24h: true };
  }
  const match = hoursText.match(/(\d{1,2})[:.](\d{2})\s*[-–—s/d]+\s*(\d{1,2})[:.](\d{2})/i);
  if (!match) return null;
  const openHour = Number(match[1]);
  const closeHour = Number(match[3]);
  if (!Number.isFinite(openHour) || !Number.isFinite(closeHour)) return null;
  return { openHour, closeHour, is24h: false };
}

function isHourWithinRange(
  hour: number,
  range: { openHour: number; closeHour: number; is24h: boolean } | null
): boolean {
  if (!range || range.is24h) return true;
  const { openHour, closeHour } = range;
  if (closeHour > openHour) {
    return hour >= openHour && hour < closeHour;
  }
  // Overnight hours e.g. 12.00–02.00
  return hour >= openHour || hour < closeHour;
}

function getCurrentDayPeriod(hour: number): DayPeriodId {
  if (hour >= 6 && hour < 11) return 'pagi';
  if (hour >= 11 && hour < 15) return 'siang';
  if (hour >= 15 && hour < 18) return 'sore';
  return 'malam';
}

function getBaseScheduleByCategory(
  category: PlaceCategory
): Record<
  DayPeriodId,
  { level: CrowdLevel; description: string; occupancyPct: number }
> {
  switch (category) {
    case 'Kafe Belajar':
      return {
        pagi: {
          level: 'Sepi',
          description: 'Agak sepi, cocok untuk fokus nugas',
          occupancyPct: 30,
        },
        siang: {
          level: 'Sedang',
          description: 'Mulai agak ramai saat jam istirahat',
          occupancyPct: 60,
        },
        sore: {
          level: 'Sedang',
          description: 'Agak ramai, banyak mahasiswa kerja tugas',
          occupancyPct: 72,
        },
        malam: {
          level: 'Ramai',
          description: 'Cenderung ramai, jam nongkrong & nugas',
          occupancyPct: 86,
        },
      };
    case 'Kedai Kopi':
      return {
        pagi: {
          level: 'Sepi',
          description: 'Agak sepi, santai untuk ngopi pagi',
          occupancyPct: 32,
        },
        siang: {
          level: 'Sedang',
          description: 'Agak ramai sekitar jam makan siang',
          occupancyPct: 58,
        },
        sore: {
          level: 'Ramai',
          description: 'Ramai pengunjung sore & ngobrol santai',
          occupancyPct: 78,
        },
        malam: {
          level: 'Ramai',
          description: 'Paling ramai untuk nongkrong malam',
          occupancyPct: 88,
        },
      };
    case 'Warung Makan':
    case 'Kantin & Rice Bowl':
      return {
        pagi: {
          level: 'Sepi',
          description: 'Agak sepi, cepat dilayani untuk sarapan',
          occupancyPct: 38,
        },
        siang: {
          level: 'Ramai',
          description: 'Ramai jam makan siang mahasiswa',
          occupancyPct: 85,
        },
        sore: {
          level: 'Sepi',
          description: 'Agak sepi setelah jam makan siang',
          occupancyPct: 40,
        },
        malam: {
          level: 'Sedang',
          description: 'Agak ramai saat jam makan malam',
          occupancyPct: 70,
        },
      };
    case 'Mie & Bakso':
    default:
      return {
        pagi: {
          level: 'Sepi',
          description: 'Agak sepi di jam buka awal',
          occupancyPct: 28,
        },
        siang: {
          level: 'Ramai',
          description: 'Ramai antrean saat jam makan siang',
          occupancyPct: 86,
        },
        sore: {
          level: 'Sedang',
          description: 'Agak ramai saat jam pulang kuliah',
          occupancyPct: 62,
        },
        malam: {
          level: 'Ramai',
          description: 'Ramai untuk makan hangat malam hari',
          occupancyPct: 80,
        },
      };
  }
}

function getDefaultTotalSeats(place: PlaceRecord): number {
  if (typeof place.totalSeats === 'number' && place.totalSeats > 0) {
    return place.totalSeats;
  }
  const seed = hashSeed(place.googlePlaceId || place.id || place.name);
  switch (place.category) {
    case 'Kafe Belajar':
      return 34 + (seed % 24); // 34–57 kursi
    case 'Kedai Kopi':
      return 24 + (seed % 20); // 24–43 kursi
    case 'Kantin & Rice Bowl':
      return 28 + (seed % 22); // 28–49 kursi
    case 'Mie & Bakso':
      return 20 + (seed % 18); // 20–37 kursi
    case 'Warung Makan':
    default:
      return 22 + (seed % 18); // 22–39 kursi
  }
}

function crowdLevelToOccupancy(level: CrowdLevel, fallbackPct: number): number {
  if (level === 'Sepi') return Math.min(fallbackPct, 35);
  if (level === 'Ramai') return Math.max(fallbackPct, 82);
  return Math.max(48, Math.min(72, fallbackPct));
}

function formatCrowdLabel(level: CrowdLevel): string {
  if (level === 'Sepi') return 'Agak Sepi';
  if (level === 'Ramai') return 'Ramai';
  return 'Agak Ramai';
}

export function buildPlaceFacilities(place: PlaceRecord): FacilityStatusItem[] {
  const isOwner = place.isVerified;
  const isUnknownPlace = Boolean(place.isFromGoogleMaps && !isOwner);

  const outletItem: FacilityStatusItem = place.hasOutlets
    ? { key: 'outlets', label: 'Stopkontak', status: 'available', detail: 'Tersedia di area duduk' }
    : isUnknownPlace
    ? { key: 'outlets', label: 'Stopkontak', status: 'unknown', detail: 'Cek di lokasi' }
    : { key: 'outlets', label: 'Stopkontak', status: 'unavailable', detail: 'Terbatas / tidak ada' };

  const mushollaItem: FacilityStatusItem =
    place.hasMusholla === true
      ? { key: 'musholla', label: 'Musholla', status: 'available', detail: 'Tersedia' }
      : place.hasMusholla === false
      ? { key: 'musholla', label: 'Musholla', status: 'unavailable', detail: 'Tidak tersedia' }
      : { key: 'musholla', label: 'Musholla', status: 'unknown', detail: 'Cek di lokasi' };

  const wifiItem: FacilityStatusItem = place.hasWifi
    ? { key: 'wifi', label: 'WiFi', status: 'available', detail: 'Tersedia' }
    : isUnknownPlace
    ? { key: 'wifi', label: 'WiFi', status: 'unknown', detail: 'Cek di lokasi' }
    : { key: 'wifi', label: 'WiFi', status: 'unavailable', detail: 'Tidak ada' };

  const acItem: FacilityStatusItem = place.hasAc
    ? { key: 'ac', label: 'Ruang Ber-AC', status: 'available', detail: 'Tersedia' }
    : isUnknownPlace
    ? { key: 'ac', label: 'Ruang Ber-AC', status: 'unknown', detail: 'Cek di lokasi' }
    : { key: 'ac', label: 'Ruang Ber-AC', status: 'unavailable', detail: 'Non-AC / Semi outdoor' };

  const toiletItem: FacilityStatusItem =
    place.hasToilet === true
      ? { key: 'toilet', label: 'Toilet', status: 'available', detail: 'Tersedia' }
      : place.hasToilet === false
      ? { key: 'toilet', label: 'Toilet', status: 'unavailable', detail: 'Tidak tersedia' }
      : { key: 'toilet', label: 'Toilet', status: 'unknown', detail: 'Cek di lokasi' };

  const parkingItem: FacilityStatusItem =
    place.hasParking === true
      ? { key: 'parking', label: 'Parkir', status: 'available', detail: 'Parkir motor/mobil' }
      : place.hasParking === false
      ? { key: 'parking', label: 'Parkir', status: 'unavailable', detail: 'Terbatas / pinggir jalan' }
      : { key: 'parking', label: 'Parkir', status: 'unknown', detail: 'Cek di lokasi' };

  return [outletItem, mushollaItem, wifiItem, acItem, toiletItem, parkingItem];
}

export function getPlaceConditionSummary(
  place: PlaceRecord,
  options?: {
    overrideCrowdLevel?: CrowdLevel;
    overrideRemainingSeats?: number;
    hasStudentReports?: boolean;
    now?: Date;
  }
): PlaceConditionSummary {
  const now = options?.now ?? new Date();
  const hour = now.getHours();
  const currentPeriodId = getCurrentDayPeriod(hour);
  const hoursRange = parseOperatingHoursRange(place.openHoursToday || place.openHours);
  const baseSchedule = getBaseScheduleByCategory(place.category);
  const seed = hashSeed(place.googlePlaceId || place.id || place.name);
  const variation = (seed % 11) - 5; // -5% .. +5% stable per place

  const periods: Array<{ id: DayPeriodId; label: string; timeRange: string; sampleHour: number }> = [
    { id: 'pagi', label: 'Pagi', timeRange: '06.00–11.00', sampleHour: 9 },
    { id: 'siang', label: 'Siang', timeRange: '11.00–15.00', sampleHour: 12 },
    { id: 'sore', label: 'Sore', timeRange: '15.00–18.00', sampleHour: 16 },
    { id: 'malam', label: 'Malam', timeRange: '18.00–22.00', sampleHour: 20 },
  ];

  const isClosedNow = place.isOpenKnown !== false && !place.isOpen;

  const slots: CrowdPeriodSlot[] = periods.map((p) => {
    const base = baseSchedule[p.id];
    const isOpenDuringSlot = isHourWithinRange(p.sampleHour, hoursRange);
    const isCurrent = p.id === currentPeriodId;
    const adjustedPct = Math.max(15, Math.min(92, base.occupancyPct + variation));

    return {
      id: p.id,
      label: p.label,
      timeRange: p.timeRange,
      level: base.level,
      description: isOpenDuringSlot ? base.description : 'Di luar jam operasional',
      occupancyPct: isOpenDuringSlot ? adjustedPct : 0,
      isOpenDuringSlot,
      isCurrent,
    };
  });

  const activeSlot = slots.find((s) => s.isCurrent) || slots[1];
  const hasOwnerLive = place.isVerified;
  const hasReportLive = Boolean(options?.hasStudentReports && options?.overrideCrowdLevel);

  const sourceLabel: PlaceConditionSummary['sourceLabel'] = hasOwnerLive
    ? 'Update Pemilik'
    : hasReportLive
    ? 'Laporan Mahasiswa'
    : 'Estimasi Jam Ramai';

  const currentCrowdLevel: CrowdLevel = hasOwnerLive
    ? place.crowdLevel
    : options?.overrideCrowdLevel || activeSlot.level;

  const totalSeats = getDefaultTotalSeats(place);
  const effectivePct = isClosedNow
    ? 0
    : crowdLevelToOccupancy(
        currentCrowdLevel,
        activeSlot.isOpenDuringSlot ? activeSlot.occupancyPct : 45
      );

  const hasExactOwnerSeats =
    typeof place.remainingSeats === 'number' && place.remainingSeats >= 0;
  const hasReportedSeats =
    typeof options?.overrideRemainingSeats === 'number' &&
    options.overrideRemainingSeats >= 0;

  const remainingSeats = isClosedNow
    ? 0
    : hasExactOwnerSeats
    ? Math.min(place.remainingSeats!, totalSeats)
    : hasReportedSeats
    ? Math.min(options!.overrideRemainingSeats!, totalSeats)
    : Math.max(2, Math.round(totalSeats * (1 - effectivePct / 100)));

  const isSeatEstimate = !(hasExactOwnerSeats || hasReportedSeats);

  const seatLabel = isClosedNow
    ? 'Tutup saat ini'
    : isSeatEstimate
    ? `Est. sisa ±${remainingSeats} kursi`
    : `Sisa ${remainingSeats} kursi`;

  const currentCrowdLabel = isClosedNow
    ? 'Tutup'
    : `${activeSlot.label}: ${formatCrowdLabel(currentCrowdLevel)}`;

  const currentCrowdNote = isClosedNow
    ? 'Saat ini di luar jam buka'
    : hasOwnerLive
    ? `Diperbarui pemilik kedai (${activeSlot.label.toLowerCase()})`
    : hasReportLive
    ? 'Berdasarkan laporan mahasiswa terbaru'
    : activeSlot.isOpenDuringSlot
    ? activeSlot.description
    : 'Perkiraan berdasarkan kategori tempat';

  return {
    currentPeriodLabel: activeSlot.label,
    currentCrowdLevel,
    currentCrowdLabel,
    currentCrowdNote,
    occupancyPct: effectivePct,
    totalSeats,
    remainingSeats,
    seatLabel,
    sourceLabel,
    isEstimate: !hasOwnerLive && !hasReportLive,
    slots,
    facilities: buildPlaceFacilities(place),
  };
}
