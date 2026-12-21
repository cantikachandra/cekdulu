import cafeMalangStudy from '../assets/images/cafe_malang_study_1796731467096.jpg';
import kantinNasiSurabaya from '../assets/images/kantin_nasi_surabaya_1796731468237.jpg';
import kedaiKopiSuhat from '../assets/images/kedai_kopi_suhat_1796731468012.jpg';
import miePedasKampus from '../assets/images/mie_pedas_kampus_1796731468186.jpg';
import roasterySurabayaIts from '../assets/images/roastery_surabaya_its_1796731468625.jpg';
import warungLalapanMalang from '../assets/images/warung_lalapan_malang_1796731466546.jpg';
import type { PlaceCategory } from '../types/cekdulu';

const CAFE_IMAGES = [cafeMalangStudy, roasterySurabayaIts, kedaiKopiSuhat];
const COFFEE_IMAGES = [kedaiKopiSuhat, roasterySurabayaIts, cafeMalangStudy];
const WARUNG_IMAGES = [warungLalapanMalang, kantinNasiSurabaya, miePedasKampus];
const NOODLE_IMAGES = [miePedasKampus, warungLalapanMalang, kantinNasiSurabaya];

function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getFallbackPlaceImage(
  category: PlaceCategory,
  seedKey = ''
): string {
  const idx = hashSeed(seedKey || category);
  switch (category) {
    case 'Kafe Belajar':
      return CAFE_IMAGES[idx % CAFE_IMAGES.length];
    case 'Kedai Kopi':
      return COFFEE_IMAGES[idx % COFFEE_IMAGES.length];
    case 'Mie & Bakso':
      return NOODLE_IMAGES[idx % NOODLE_IMAGES.length];
    case 'Kantin & Rice Bowl':
    case 'Warung Makan':
    default:
      return WARUNG_IMAGES[idx % WARUNG_IMAGES.length];
  }
}

export function getDefaultCoverImage(category: PlaceCategory): string {
  if (category === 'Kafe Belajar') return cafeMalangStudy;
  if (category === 'Kedai Kopi') return kedaiKopiSuhat;
  if (category === 'Mie & Bakso') return miePedasKampus;
  return warungLalapanMalang;
}
