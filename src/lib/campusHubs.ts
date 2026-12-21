export interface CampusHub {
  id: string;
  shortLabel: string;
  regionLabel: string;
  city: 'Malang' | 'Surabaya';
  lat: number;
  lng: number;
  radiusMeters: number;
}

export const CAMPUS_HUBS: CampusHub[] = [
  {
    id: 'ub',
    shortLabel: 'UB',
    regionLabel: 'Sekitar UB',
    city: 'Malang',
    lat: -7.9522,
    lng: 112.6139,
    radiusMeters: 1500,
  },
  {
    id: 'um',
    shortLabel: 'UM',
    regionLabel: 'Sekitar UM',
    city: 'Malang',
    lat: -7.9612,
    lng: 112.6174,
    radiusMeters: 1500,
  },
  {
    id: 'umm',
    shortLabel: 'UMM',
    regionLabel: 'Sekitar UMM / Tlogomas',
    city: 'Malang',
    lat: -7.9211,
    lng: 112.5993,
    radiusMeters: 1800,
  },
  {
    id: 'polinema',
    shortLabel: 'Polinema',
    regionLabel: 'Sekitar Polinema',
    city: 'Malang',
    lat: -7.9467,
    lng: 112.6156,
    radiusMeters: 1400,
  },
  {
    id: 'suhat',
    shortLabel: 'Suhat',
    regionLabel: 'Sekitar Suhat',
    city: 'Malang',
    lat: -7.9424,
    lng: 112.6214,
    radiusMeters: 1500,
  },
  {
    id: 'its',
    shortLabel: 'ITS',
    regionLabel: 'Sekitar ITS',
    city: 'Surabaya',
    lat: -7.2823,
    lng: 112.7949,
    radiusMeters: 1800,
  },
  {
    id: 'unair',
    shortLabel: 'Unair',
    regionLabel: 'Sekitar Unair',
    city: 'Surabaya',
    lat: -7.2725,
    lng: 112.7581,
    radiusMeters: 1800,
  },
  {
    id: 'upn',
    shortLabel: 'UPN',
    regionLabel: 'Sekitar UPN',
    city: 'Surabaya',
    lat: -7.3333,
    lng: 112.7885,
    radiusMeters: 1800,
  },
];

// Wider non-overlapping search hubs to reliably populate up to 25 live Malang places
export const DEFAULT_MALANG_HUBS: CampusHub[] = [
  ...CAMPUS_HUBS.filter((h) => ['ub', 'um', 'umm', 'polinema', 'suhat'].includes(h.id)),
  {
    id: 'ijen_klojen',
    shortLabel: 'Ijen',
    regionLabel: 'Sekitar Ijen / Klojen',
    city: 'Malang',
    lat: -7.9771,
    lng: 112.6258,
    radiusMeters: 1800,
  },
  {
    id: 'dinoyo',
    shortLabel: 'Dinoyo',
    regionLabel: 'Sekitar Dinoyo / Lowokwaru',
    city: 'Malang',
    lat: -7.9378,
    lng: 112.6032,
    radiusMeters: 1600,
  },
];

// Wider non-overlapping search hubs to reliably populate up to 15 live Surabaya places
export const DEFAULT_SURABAYA_HUBS: CampusHub[] = [
  ...CAMPUS_HUBS.filter((h) => ['its', 'unair', 'upn'].includes(h.id)),
  {
    id: 'gubeng_sby',
    shortLabel: 'Gubeng',
    regionLabel: 'Sekitar Gubeng / Tunjungan',
    city: 'Surabaya',
    lat: -7.2654,
    lng: 112.7521,
    radiusMeters: 1800,
  },
];

export function findCampusHubByLabel(label: string): CampusHub | undefined {
  const lower = label.trim().toLowerCase();
  return CAMPUS_HUBS.find(
    (h) => h.id === lower || h.shortLabel.toLowerCase() === lower
  );
}
