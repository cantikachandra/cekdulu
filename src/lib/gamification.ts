import type {
  BadgeId,
  BadgeStatus,
  CampusName,
  CommunityContribution,
  ContributionType,
  CrowdLevel,
  QuickCrowdOption,
  RewardItem,
} from '../types/cekdulu';

export const CAMPUS_OPTIONS: CampusName[] = [
  'UB',
  'UM',
  'UMM',
  'Polinema',
  'Unair',
  'ITS',
  'UPN',
  'Lainnya',
];

export const CONTRIBUTION_XP: Record<ContributionType, number> = {
  crowd_check: 10,
  menu_photo: 25,
  price_verify: 25,
  hours_confirm: 15,
  menu_sold_out: 10,
  facility_report: 15,
};

export const QUICK_CROWD_OPTIONS: Array<{
  id: QuickCrowdOption;
  label: string;
  shortLabel: string;
  crowdLevel: CrowdLevel;
  description: string;
}> = [
  {
    id: 'sangat_sepi',
    label: 'Sangat Sepi',
    shortLabel: 'Sangat Sepi',
    crowdLevel: 'Sepi',
    description: 'Banyak kursi kosong',
  },
  {
    id: 'sedang_nyaman',
    label: 'Sedang/Nyaman',
    shortLabel: 'Sedang/Nyaman',
    crowdLevel: 'Sedang',
    description: 'Masih leluasa duduk',
  },
  {
    id: 'penuh_antre',
    label: 'Penuh/Antre',
    shortLabel: 'Penuh/Antre',
    crowdLevel: 'Ramai',
    description: 'Hampir penuh, antre',
  },
  {
    id: 'sangat_padat',
    label: 'Sangat Padat (Sisa <5 kursi)',
    shortLabel: 'Sangat Padat',
    crowdLevel: 'Ramai',
    description: 'Sisa <5 kursi',
  },
];

export const REWARDS_CATALOG: RewardItem[] = [
  {
    id: 'reward_offpeak_kopi_20',
    title: 'Diskon 20% Kopi & Minuman',
    partnerLabel: 'Mitra Kedai Kopi Sekitar Kampus',
    category: 'Voucher Off-Peak',
    description: 'Berlaku untuk pembelian minuman di jam sepi (08.00–11.00 atau 14.00–16.30 WIB).',
    xpCost: 60,
    validNote: 'Berlaku 7 hari sejak penukaran',
  },
  {
    id: 'reward_dinein_5k',
    title: 'Kupon Potongan Makan Rp5.000',
    partnerLabel: 'Warung & Kantin Mitra CekDulu',
    category: 'Kupon Makan',
    description: 'Potongan langsung untuk transaksi makan di tempat minimal Rp20.000.',
    xpCost: 80,
    validNote: 'Berlaku di seluruh mitra bertanda Terverifikasi',
  },
  {
    id: 'reward_offpeak_nugas_30',
    title: 'Diskon 30% Paket Nugas Pagi',
    partnerLabel: 'Kafe Belajar Mitra',
    category: 'Voucher Off-Peak',
    description: 'Hemat untuk paket kopi + camilan di jam sepi pagi sebelum kelas siang.',
    xpCost: 110,
    validNote: 'Khusus Senin–Jumat pukul 08.00–11.00 WIB',
  },
  {
    id: 'reward_dinein_15k',
    title: 'Kupon Potongan Makan Rp15.000',
    partnerLabel: 'Mitra Kafe & Resto CekDulu',
    category: 'Kupon Makan',
    description: 'Potongan makan di tempat untuk transaksi minimal Rp45.000 bersama teman.',
    xpCost: 180,
    validNote: 'Berlaku 14 hari sejak penukaran',
  },
  {
    id: 'reward_merch_stiker',
    title: 'Stiker Pack & Lanyard CekDulu',
    partnerLabel: 'Merchandise Resmi Kampus',
    category: 'Merchandise Kampus',
    description: 'Set stiker vinyl bertema kampus & lanyard eksklusif untuk kontributor aktif.',
    xpCost: 150,
    validNote: 'Klaim lewat titik kumpul komunitas kampus',
  },
  {
    id: 'reward_merch_tumbler',
    title: 'Tote Bag / Tumbler Edisi Kontributor',
    partnerLabel: 'Merchandise Resmi Kampus',
    category: 'Merchandise Kampus',
    description: 'Apresiasi khusus bagi Top Contributor yang rutin memvalidasi harga & keramaian.',
    xpCost: 300,
    validNote: 'Stok terbatas tiap bulan',
  },
];

export interface LevelInfo {
  level: number;
  title: string;
  currentMinXp: number;
  nextLevelXp: number | null;
  progressPct: number;
}

export function getLevelInfo(totalXp: number): LevelInfo {
  const tiers: Array<{ level: number; min: number; title: string }> = [
    { level: 1, min: 0, title: 'Pendatang Baru' },
    { level: 2, min: 50, title: 'Penjelajah Kampus' },
    { level: 3, min: 150, title: 'Kontributor Aktif' },
    { level: 4, min: 300, title: 'Andalan Kampus' },
    { level: 5, min: 500, title: 'Legend CekDulu' },
  ];

  let active = tiers[0];
  let next: { level: number; min: number; title: string } | null = null;
  for (let i = 0; i < tiers.length; i += 1) {
    if (totalXp >= tiers[i].min) {
      active = tiers[i];
      next = tiers[i + 1] || null;
    }
  }

  if (!next) {
    return {
      level: active.level,
      title: active.title,
      currentMinXp: active.min,
      nextLevelXp: null,
      progressPct: 100,
    };
  }

  const span = next.min - active.min;
  const pct = Math.max(0, Math.min(100, Math.round(((totalXp - active.min) / span) * 100)));

  return {
    level: active.level,
    title: active.title,
    currentMinXp: active.min,
    nextLevelXp: next.min,
    progressPct: pct,
  };
}

export function getLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeConsecutiveDaysStreak(dateKeys: string[]): number {
  const uniqueSorted = Array.from(new Set(dateKeys)).sort();
  if (uniqueSorted.length === 0) return 0;

  let maxStreak = 1;
  let current = 1;

  for (let i = 1; i < uniqueSorted.length; i += 1) {
    const prev = new Date(`${uniqueSorted[i - 1]}T00:00:00`).getTime();
    const curr = new Date(`${uniqueSorted[i]}T00:00:00`).getTime();
    const diffDays = Math.round((curr - prev) / 86400000);
    if (diffDays === 1) {
      current += 1;
      if (current > maxStreak) maxStreak = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }

  return maxStreak;
}

export function computeBadges(contributions: CommunityContribution[]): BadgeStatus[] {
  const distinctPlaces = new Set(contributions.map((c) => c.placeId)).size;
  const crowdDateKeys = contributions
    .filter((c) => c.type === 'crowd_check')
    .map((c) => c.createdDateKey || getLocalDateKey(c.createdAtMs));
  const crowdStreak = computeConsecutiveDaysStreak(crowdDateKeys);
  const priceVerifications = contributions.filter(
    (c) => c.type === 'menu_photo' || c.type === 'price_verify'
  ).length;
  const nightReports = contributions.filter((c) => {
    const hour = typeof c.createdHour === 'number' ? c.createdHour : new Date(c.createdAtMs).getHours();
    return hour >= 21 || hour < 5;
  }).length;

  return [
    {
      id: 'food_explorer',
      title: 'Food Explorer',
      description: 'Laporkan info di 5+ tempat makan berbeda.',
      unlocked: distinctPlaces >= 5,
      progress: Math.min(distinctPlaces, 5),
      target: 5,
    },
    {
      id: 'active_reporter',
      title: 'Active Reporter',
      description: 'Kirim data keramaian 3 hari berturut-turut.',
      unlocked: crowdStreak >= 3,
      progress: Math.min(crowdStreak, 3),
      target: 3,
    },
    {
      id: 'price_guardian',
      title: 'Price Guardian',
      description: 'Verifikasi harga atau unggah foto menu minimal 2 kali.',
      unlocked: priceVerifications >= 2,
      progress: Math.min(priceVerifications, 2),
      target: 2,
    },
    {
      id: 'night_owl',
      title: 'Night Owl',
      description: 'Kirim status tempat makan di atas jam 9 malam.',
      unlocked: nightReports >= 1,
      progress: Math.min(nightReports, 1),
      target: 1,
    },
  ];
}

export interface AggregatedCrowdStatus {
  dominantOption: QuickCrowdOption;
  label: string;
  mappedCrowdLevel: CrowdLevel;
  userCount: number;
  reportCount: number;
  lastUpdatedMs: number;
  summaryText: string;
  counts: Record<QuickCrowdOption, number>;
}

export function formatMinutesAgo(ms: number, nowMs = Date.now()): string {
  const diffMin = Math.max(0, Math.floor((nowMs - ms) / 60000));
  if (diffMin < 1) return 'baru saja';
  if (diffMin < 60) return `${diffMin} menit yang lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam yang lalu`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} hari yang lalu`;
}

export function aggregateQuickCrowd(
  contributions: CommunityContribution[],
  placeId: string,
  nowMs = Date.now()
): AggregatedCrowdStatus | null {
  const twoHoursMs = 2 * 60 * 60 * 1000;
  const oneDayMs = 24 * 60 * 60 * 1000;

  const placeChecks = contributions
    .filter((c) => c.placeId === placeId && c.type === 'crowd_check' && c.quickCrowd)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  if (placeChecks.length === 0) return null;

  const recent2h = placeChecks.filter((c) => nowMs - c.createdAtMs <= twoHoursMs);
  const windowChecks =
    recent2h.length > 0
      ? recent2h
      : placeChecks.filter((c) => nowMs - c.createdAtMs <= oneDayMs);

  if (windowChecks.length === 0) return null;

  const counts: Record<QuickCrowdOption, number> = {
    sangat_sepi: 0,
    sedang_nyaman: 0,
    penuh_antre: 0,
    sangat_padat: 0,
  };
  const uniqueAuthors = new Set<string>();

  for (const item of windowChecks) {
    if (item.quickCrowd) {
      counts[item.quickCrowd] += 1;
    }
    uniqueAuthors.add(item.authorId);
  }

  let dominantOption: QuickCrowdOption = windowChecks[0].quickCrowd!;
  let highestScore = -1;
  // Tie-break by most recent vote
  for (const item of windowChecks) {
    const opt = item.quickCrowd!;
    if (counts[opt] > highestScore) {
      highestScore = counts[opt];
      dominantOption = opt;
    }
  }

  const meta =
    QUICK_CROWD_OPTIONS.find((o) => o.id === dominantOption) || QUICK_CROWD_OPTIONS[1];
  const lastUpdatedMs = windowChecks[0].createdAtMs;
  const userCount = uniqueAuthors.size;
  const timeText = formatMinutesAgo(lastUpdatedMs, nowMs);

  return {
    dominantOption,
    label: meta.label,
    mappedCrowdLevel: meta.crowdLevel,
    userCount,
    reportCount: windowChecks.length,
    lastUpdatedMs,
    summaryText: `Diperbarui oleh ${userCount} pengguna ${timeText}`,
    counts,
  };
}

export function generateCouponCode(rewardId: string): string {
  const prefix = rewardId.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-4) || 'CDLU';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `CEK-${prefix}-${suffix}`;
}

export function getBadgeLabel(id: BadgeId): string {
  switch (id) {
    case 'food_explorer':
      return 'Food Explorer';
    case 'active_reporter':
      return 'Active Reporter';
    case 'price_guardian':
      return 'Price Guardian';
    case 'night_owl':
      return 'Night Owl';
  }
}

export async function compressImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File harus berupa gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Ukuran gambar terlalu besar (maksimal 10 MB).');
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak valid.'));
      img.onload = () => {
        const maxDim = 900;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let quality = 0.72;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 400000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 440000) {
          reject(new Error('Gambar masih terlalu besar setelah dikompresi. Gunakan foto yang lebih ringan.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
