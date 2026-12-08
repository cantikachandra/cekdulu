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

export interface PlaceRecord {
  id: string;
  ownerId: string;
  name: string;
  category: PlaceCategory;
  city: CityName;
  campusArea: string;
  address: string;
  googlePlaceId?: string;
  googleMapsUri?: string;
  lat: number;
  lng: number;
  distanceKm: number;
  gpsDistanceKm?: number;
  priceMin: number;
  priceMax: number;
  hasPriceEstimate?: boolean;
  openHours: string;
  isOpen: boolean;
  crowdLevel: CrowdLevel;
  cleanlinessRating: number;
  comfortRating: number;
  atmosphere: string;
  hasWifi: boolean;
  studyFriendly: boolean;
  hasOutlets: boolean;
  hasAc: boolean;
  isVerified: boolean;
  isDemoData?: boolean;
  isFromGoogleMaps?: boolean;
  gmapsTitle?: string;
  gmapsPhotoUri?: string;
  gmapsPhotoAttribution?: PlacePhotoAttribution;
  gmapsRating?: number;
  gmapsUserRatingCount?: number;
  coverImage?: string;
  svgTheme?: 'warm_noodle' | 'cream_kopi';
  description?: string;
  demoMenus?: Omit<PlaceMenuItem, 'ownerId' | 'createdAt' | 'updatedAt'>[];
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
}
