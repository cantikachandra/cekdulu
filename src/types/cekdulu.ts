export type CityName = 'Malang' | 'Surabaya';

export type PlaceCategory =
  | 'Kafe Belajar'
  | 'Warung Makan'
  | 'Kedai Kopi'
  | 'Kantin & Rice Bowl'
  | 'Mie & Bakso';

export type CrowdLevel = 'Sepi' | 'Sedang' | 'Ramai';

export type WifiQuality = 'Cepat' | 'Cukup' | 'Lambat' | 'Tidak Ada';

export type MenuCategory =
  | 'Makanan Berat'
  | 'Minuman & Kopi'
  | 'Camilan'
  | 'Paket Hemat';

export type WorkspaceMode = 'mahasiswa' | 'pemilik';

export interface PlaceMenuItem {
  id: string;
  placeId: string;
  ownerId: string;
  name: string;
  category: MenuCategory;
  price: number;
  description?: string;
  isRecommended: boolean;
  isAvailable: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentReport {
  id: string;
  placeId: string;
  authorId: string;
  authorName: string;
  crowdLevel: CrowdLevel;
  cleanlinessRating: number;
  comfortRating: number;
  wifiQuality: WifiQuality;
  remainingSeats?: number;
  note: string;
  createdAtMs: number;
  createdAt?: unknown;
}

export interface GpsCoordinates {
  lat: number;
  lng: number;
  accuracy?: number;
}

export interface PlacePhotoAttribution {
  displayName: string;
  uri?: string;
}

export interface PlacePhotoItem {
  uri: string;
  attribution?: PlacePhotoAttribution;
}

export interface PlaceRecord {
  id: string;
  ownerId: string;
  name: string;
  category: PlaceCategory;
  city: string;
  campusArea: string;
  address: string;
  googlePlaceId?: string;
  googleMapsUri?: string;
  websiteUri?: string;
  lat: number;
  lng: number;
  distanceKm: number;
  gpsDistanceKm?: number;
  priceMin: number;
  priceMax: number;
  priceRangeText?: string;
  hasPriceEstimate?: boolean;
  openHours: string;
  openHoursToday?: string;
  openHoursSchedule?: string[];
  isOpen: boolean;
  isOpenKnown?: boolean;
  crowdLevel: CrowdLevel;
  totalSeats?: number;
  remainingSeats?: number;
  cleanlinessRating: number;
  comfortRating: number;
  atmosphere: string;
  hasWifi: boolean;
  studyFriendly: boolean;
  hasOutlets: boolean;
  hasAc: boolean;
  hasMusholla?: boolean;
  hasParking?: boolean;
  hasToilet?: boolean;
  servesOptions?: string[];
  isVerified: boolean;
  isFromGoogleMaps?: boolean;
  gmapsTitle?: string;
  gmapsPhotoUri?: string;
  gmapsPhotoAttribution?: PlacePhotoAttribution;
  gmapsPhotos?: PlacePhotoItem[];
  gmapsRating?: number;
  gmapsUserRatingCount?: number;
  coverImage?: string;
  svgTheme?: 'warm_noodle' | 'cream_kopi';
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  preferredMode: WorkspaceMode;
  campusPreference?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlaceFilters {
  search: string;
  city: 'Semua' | CityName;
  maxBudget: number | null;
  maxDistance: number | null;
  onlyOpen: boolean;
  crowd: 'Semua' | CrowdLevel;
  onlyWifi: boolean;
  onlyStudyFriendly: boolean;
  onlyOutlets: boolean;
  onlyMusholla?: boolean;
}

export type CampusName =
  | 'UB'
  | 'UM'
  | 'UMM'
  | 'Polinema'
  | 'Unair'
  | 'ITS'
  | 'UPN'
  | 'Lainnya';

export type QuickCrowdOption =
  | 'sangat_sepi'
  | 'sedang_nyaman'
  | 'penuh_antre'
  | 'sangat_padat';

export type ContributionType =
  | 'crowd_check'
  | 'menu_photo'
  | 'price_verify'
  | 'menu_sold_out'
  | 'hours_confirm'
  | 'facility_report';

export type PriceChangeStatus = 'sesuai' | 'naik' | 'turun';

export type OpenStatusReport = 'buka' | 'tutup_awal' | 'libur' | 'renovasi';

export type WifiStatusReport = 'lancar' | 'cukup' | 'lelet';
export type OutletStatusReport = 'berfungsi' | 'terbatas' | 'rusak';
export type MushollaStatusReport = 'bersih' | 'cukup' | 'tidak_ada';

export interface CommunityContribution {
  id: string;
  placeId: string;
  placeName: string;
  authorId: string;
  authorName: string;
  authorCampus: CampusName;
  type: ContributionType;
  xpAwarded: number;
  quickCrowd?: QuickCrowdOption;
  menuItemName?: string;
  priceChange?: PriceChangeStatus;
  reportedPrice?: number;
  photoDataUrl?: string;
  statusUpdate?: OpenStatusReport;
  locationVerified?: boolean;
  wifiStatus?: WifiStatusReport;
  outletStatus?: OutletStatusReport;
  mushollaStatus?: MushollaStatusReport;
  note?: string;
  createdAtMs: number;
  createdHour: number;
  createdDateKey: string;
  createdAt?: unknown;
}

export type BadgeId =
  | 'food_explorer'
  | 'active_reporter'
  | 'price_guardian'
  | 'night_owl';

export interface BadgeStatus {
  id: BadgeId;
  title: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  campus: CampusName;
  totalXp: number;
  spentXp: number;
  contributionCount: number;
  distinctPlaceCount: number;
  updatedAt?: unknown;
}

export interface RewardItem {
  id: string;
  title: string;
  partnerLabel: string;
  category: 'Voucher Off-Peak' | 'Kupon Makan' | 'Merchandise Kampus';
  description: string;
  xpCost: number;
  validNote: string;
}

export interface RewardRedemption {
  id: string;
  userId: string;
  rewardId: string;
  rewardTitle: string;
  partnerLabel: string;
  xpCost: number;
  couponCode: string;
  status: 'aktif' | 'terpakai';
  createdAtMs: number;
  createdAt?: unknown;
}

