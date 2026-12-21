import React, { useCallback, useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  MapPin,
  Plus,
  Store,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatRupiah, sanitizeSlugId } from '../lib/format';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  CityName,
  CrowdLevel,
  MenuCategory,
  PlaceCategory,
  PlaceMenuItem,
  PlaceRecord,
} from '../types/cekdulu';

interface OwnerDashboardProps {
  onPlacesChanged: () => void;
  onPreviewPlace: (place: PlaceRecord) => void;
}

const CAMPUS_PRESETS: Array<{
  label: string;
  city: CityName;
  campusArea: string;
  lat: number;
  lng: number;
}> = [
  { label: 'Malang — UB / Suhat', city: 'Malang', campusArea: 'UB / Soekarno Hatta', lat: -7.9442, lng: 112.6152 },
  { label: 'Malang — UM / Sumbersari', city: 'Malang', campusArea: 'UM / Sumbersari', lat: -7.9612, lng: 112.6174 },
  { label: 'Malang — UMM / Tlogomas', city: 'Malang', campusArea: 'UMM / Tlogomas', lat: -7.9211, lng: 112.5993 },
  { label: 'Malang — Polinema', city: 'Malang', campusArea: 'Polinema / Suhat', lat: -7.9467, lng: 112.6156 },
  { label: 'Surabaya — ITS / Keputih', city: 'Surabaya', campusArea: 'ITS / Sukolilo - Keputih', lat: -7.2823, lng: 112.7949 },
  { label: 'Surabaya — Unair / Dharmawangsa', city: 'Surabaya', campusArea: 'Unair Kampus B / Dharmawangsa', lat: -7.2725, lng: 112.7581 },
  { label: 'Surabaya — UPN / Rungkut', city: 'Surabaya', campusArea: 'UPN Veteran / Rungkut', lat: -7.3333, lng: 112.7885 },
];

export function OwnerDashboard({ onPlacesChanged, onPreviewPlace }: OwnerDashboardProps) {
  const { user, openAuthModal } = useAuth();
  const [myPlaces, setMyPlaces] = useState<PlaceRecord[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>('');
  const [menus, setMenus] = useState<PlaceMenuItem[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [loadingMenus, setLoadingMenus] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Create Place Form State
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PlaceCategory>('Kafe Belajar');
  const [city, setCity] = useState<CityName>('Malang');
  const [campusArea, setCampusArea] = useState('UB / Soekarno Hatta');
  const [address, setAddress] = useState('');
  const [googlePlaceId, setGooglePlaceId] = useState('');
  const [lat, setLat] = useState(-7.9442);
  const [lng, setLng] = useState(112.6152);
  const [distanceKm, setDistanceKm] = useState(0.5);
  const [priceMin, setPriceMin] = useState(12000);
  const [priceMax, setPriceMax] = useState(28000);
  const [openHours, setOpenHours] = useState('08.00 - 22.00 WIB');
  const [crowdLevel, setCrowdLevel] = useState<CrowdLevel>('Sepi');
  const [atmosphere, setAtmosphere] = useState('Tenang, meja luas, ramah mahasiswa nugas');
  const [description, setDescription] = useState('');
  const [hasWifi, setHasWifi] = useState(true);
  const [studyFriendly, setStudyFriendly] = useState(true);
  const [hasOutlets, setHasOutlets] = useState(true);
  const [hasAc, setHasAc] = useState(true);
  const [hasMusholla, setHasMusholla] = useState(false);
  const [hasToilet, setHasToilet] = useState(true);
  const [hasParking, setHasParking] = useState(true);
  const [totalSeats, setTotalSeats] = useState(35);
  const [remainingSeats, setRemainingSeats] = useState(18);
  const [savingPlace, setSavingPlace] = useState(false);

  // Add Menu Item Form State
  const [menuName, setMenuName] = useState('');
  const [menuCategory, setMenuCategory] = useState<MenuCategory>('Makanan Berat');
  const [menuPrice, setMenuPrice] = useState(15000);
  const [menuDesc, setMenuDesc] = useState('');
  const [menuRecommended, setMenuRecommended] = useState(true);
  const [savingMenu, setSavingMenu] = useState(false);

  // Inline Edit Selected Place Info
  const [editHours, setEditHours] = useState('');
  const [editGooglePlaceId, setEditGooglePlaceId] = useState('');
  const [editTotalSeats, setEditTotalSeats] = useState(35);
  const [editRemainingSeats, setEditRemainingSeats] = useState(18);

  const fetchOwnerPlaces = useCallback(async () => {
    if (!user) return;
    setLoadingPlaces(true);
    try {
      const q = query(
        collection(db, 'places'),
        where('ownerId', '==', user.uid),
        limit(20)
      );
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => d.data() as PlaceRecord);
      setMyPlaces(list);
      if (list.length > 0) {
        setSelectedPlaceId((prev) =>
          list.some((p) => p.id === prev) ? prev : list[0].id
        );
      } else {
        setSelectedPlaceId('');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'places');
    } finally {
      setLoadingPlaces(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchOwnerPlaces();
  }, [fetchOwnerPlaces]);

  const fetchMenus = useCallback(async (placeId: string) => {
    if (!placeId) {
      setMenus([]);
      return;
    }
    setLoadingMenus(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'places', placeId, 'menus'), limit(50))
      );
      setMenus(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PlaceMenuItem, 'id'>),
        }))
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `places/${placeId}/menus`);
    } finally {
      setLoadingMenus(false);
    }
  }, []);

  useEffect(() => {
    if (selectedPlaceId) {
      void fetchMenus(selectedPlaceId);
    } else {
      setMenus([]);
    }
  }, [selectedPlaceId, fetchMenus]);

  const activePlace = myPlaces.find((p) => p.id === selectedPlaceId) || null;

  useEffect(() => {
    if (activePlace) {
      setEditHours(activePlace.openHours);
      setEditGooglePlaceId(activePlace.googlePlaceId || '');
      setEditTotalSeats(activePlace.totalSeats ?? 35);
      setEditRemainingSeats(activePlace.remainingSeats ?? 18);
    }
  }, [activePlace]);

  function showNotification(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  }

  function applyPreset(presetLabel: string) {
    const found = CAMPUS_PRESETS.find((p) => p.label === presetLabel);
    if (!found) return;
    setCity(found.city);
    setCampusArea(found.campusArea);
    setLat(found.lat);
    setLng(found.lng);
  }

  async function handleCreatePlace(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const cleanName = name.trim().slice(0, 100);
    const cleanAddress = address.trim().slice(0, 200);
    if (cleanName.length < 2 || cleanAddress.length < 5) {
      showNotification('Nama tempat minimal 2 karakter dan alamat minimal 5 karakter.');
      return;
    }

    setSavingPlace(true);
    const placeId = sanitizeSlugId(cleanName);
    const safeMin = Math.max(1000, Math.min(500000, Number(priceMin) || 10000));
    const safeMax = Math.max(safeMin, Math.min(1000000, Number(priceMax) || safeMin + 10000));

    const payload: Record<string, unknown> = {
      id: placeId,
      ownerId: user.uid,
      name: cleanName,
      category,
      city,
      campusArea: campusArea.trim().slice(0, 80) || city,
      address: cleanAddress,
      lat: Number(lat) || -7.95,
      lng: Number(lng) || 112.61,
      distanceKm: Math.max(0, Math.min(50, Number(distanceKm) || 0.5)),
      priceMin: safeMin,
      priceMax: safeMax,
      openHours: openHours.trim().slice(0, 60) || '08.00 - 22.00 WIB',
      isOpen: true,
      crowdLevel,
      totalSeats: Math.max(1, Math.min(500, Math.round(Number(totalSeats) || 35))),
      remainingSeats: Math.max(0, Math.min(500, Math.round(Number(remainingSeats) || 0))),
      cleanlinessRating: 4.8,
      comfortRating: 4.8,
      atmosphere: atmosphere.trim().slice(0, 80) || 'Nyaman untuk mahasiswa',
      hasWifi,
      studyFriendly,
      hasOutlets,
      hasAc,
      hasMusholla,
      hasToilet,
      hasParking,
      isVerified: true,
      description: description.trim().slice(0, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (googlePlaceId.trim()) {
      payload.googlePlaceId = googlePlaceId.trim().slice(0, 120);
    }

    try {
      await setDoc(doc(db, 'places', placeId), payload);
      setShowCreateForm(false);
      setName('');
      setAddress('');
      setGooglePlaceId('');
      setDescription('');
      await fetchOwnerPlaces();
      setSelectedPlaceId(placeId);
      onPlacesChanged();
      showNotification('Tempat makan berhasil disimpan ke database CekDulu!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `places/${placeId}`);
    } finally {
      setSavingPlace(false);
    }
  }


  async function handleUpdatePlaceStatus(
    place: PlaceRecord,
    updates: Partial<
      Pick<
        PlaceRecord,
        | 'isOpen'
        | 'crowdLevel'
        | 'totalSeats'
        | 'remainingSeats'
        | 'openHours'
        | 'googlePlaceId'
        | 'hasWifi'
        | 'studyFriendly'
        | 'hasOutlets'
        | 'hasAc'
        | 'hasMusholla'
        | 'hasToilet'
        | 'hasParking'
      >
    >
  ) {
    try {
      await updateDoc(doc(db, 'places', place.id), {
        ...updates,
        isVerified: true,
        updatedAt: serverTimestamp(),
      });
      setMyPlaces((prev) =>
        prev.map((p) => (p.id === place.id ? { ...p, ...updates, isVerified: true } : p))
      );
      onPlacesChanged();
      showNotification('Informasi kedai diperbarui & terverifikasi.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `places/${place.id}`);
    }
  }

  async function handleDeletePlace(placeId: string) {
    try {
      await deleteDoc(doc(db, 'places', placeId));
      await fetchOwnerPlaces();
      onPlacesChanged();
      showNotification('Tempat makan dihapus dari daftar.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `places/${placeId}`);
    }
  }

  async function handleAddMenu(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !activePlace) return;
    const cleanMenuName = menuName.trim().slice(0, 80);
    if (cleanMenuName.length < 2) return;

    setSavingMenu(true);
    const safePrice = Math.max(1000, Math.min(500000, Number(menuPrice) || 10000));
    try {
      await addDoc(collection(db, 'places', activePlace.id, 'menus'), {
        placeId: activePlace.id,
        ownerId: user.uid,
        name: cleanMenuName,
        category: menuCategory,
        price: safePrice,
        description: menuDesc.trim().slice(0, 200),
        isRecommended: menuRecommended,
        isAvailable: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setMenuName('');
      setMenuDesc('');
      await fetchMenus(activePlace.id);
      showNotification('Menu baru ditambahkan ke database.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `places/${activePlace.id}/menus`);
    } finally {
      setSavingMenu(false);
    }
  }

  async function handleToggleMenuAvailability(item: PlaceMenuItem) {
    if (!activePlace) return;
    try {
      await updateDoc(doc(db, 'places', activePlace.id, 'menus', item.id), {
        isAvailable: !item.isAvailable,
        updatedAt: serverTimestamp(),
      });
      setMenus((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, isAvailable: !m.isAvailable } : m))
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `places/${activePlace.id}/menus/${item.id}`
      );
    }
  }

  async function handleDeleteMenu(menuId: string) {
    if (!activePlace) return;
    try {
      await deleteDoc(doc(db, 'places', activePlace.id, 'menus', menuId));
      setMenus((prev) => prev.filter((m) => m.id !== menuId));
      showNotification('Menu dihapus.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `places/${activePlace.id}/menus/${menuId}`
      );
    }
  }

  if (!user) {
    return (
      <section className="bg-white border border-[#EADFD3] rounded-2xl p-6 md:p-10 text-center max-w-2xl mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-4">
          <Store className="w-7 h-7" />
        </div>
        <h2 className="font-display text-2xl font-bold text-[#1E1611]">
          Dashboard Pelaku Usaha (Kafe, Warung & Kedai)
        </h2>
        <p className="text-sm text-[#574B43] mt-2 leading-relaxed max-w-lg mx-auto">
          Masuk dengan email & password atau akun Google melalui satu pintu yang sama untuk mendaftarkan lokasi tempat makanmu, memperbarui status keramaian & jam buka, serta mengelola daftar menu dan harga.
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="mt-6 min-h-[44px] px-6 py-3 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition-colors cursor-pointer"
        >
          Masuk / Daftar untuk Kelola Tempat
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-white border border-[#EADFD3] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#1E1611]">
            Dashboard Pelaku Usaha
          </h2>
          <p className="text-xs sm:text-sm text-[#574B43] mt-0.5">
            Kelola informasi lokasi, status keramaian terverifikasi, dan database menu mahasiswa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-orange-700 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {showCreateForm ? 'Tutup Form' : 'Tambah Tempat Baru'}
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          {toastMsg}
        </div>
      )}

      {/* Create Place Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreatePlace}
          className="bg-white border border-[#EADFD3] rounded-2xl p-5 md:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F3E9DD]">
            <h3 className="font-display text-base font-bold text-[#1E1611]">
              Daftarkan Tempat Makan / Kafe Baru
            </h3>
            <select
              onChange={(e) => applyPreset(e.target.value)}
              defaultValue=""
              className="h-9 px-3 rounded-lg bg-[#FFFBF5] border border-[#EADFD3] text-xs text-[#1E1611]"
            >
              <option value="" disabled>
                Isi cepat koordinat kampus...
              </option>
              {CAMPUS_PRESETS.map((preset) => (
                <option key={preset.label} value={preset.label}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Nama Kafe / Warung *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mis. Kedai Nugas Suhat"
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PlaceCategory)}
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm"
              >
                <option value="Kafe Belajar">Kafe Belajar</option>
                <option value="Warung Makan">Warung Makan</option>
                <option value="Kedai Kopi">Kedai Kopi</option>
                <option value="Kantin & Rice Bowl">Kantin & Rice Bowl</option>
                <option value="Mie & Bakso">Mie & Bakso</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Kota
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value as CityName)}
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm"
              >
                <option value="Malang">Malang</option>
                <option value="Surabaya">Surabaya</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Area Kampus Terdekat *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={campusArea}
                onChange={(e) => setCampusArea(e.target.value)}
                placeholder="Mis. UB / Soekarno Hatta"
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Alamat Lengkap (untuk Google Maps) *
              </label>
              <input
                type="text"
                required
                minLength={5}
                maxLength={200}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jl. Soekarno Hatta No. 12, Lowokwaru, Kota Malang"
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Google Place ID (Opsional)
              </label>
              <input
                type="text"
                maxLength={120}
                value={googlePlaceId}
                onChange={(e) => setGooglePlaceId(e.target.value)}
                placeholder="ChIJ..."
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Latitude / Longitude
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.0001"
                  value={lat}
                  onChange={(e) => setLat(Number(e.target.value))}
                  className="w-full h-10 px-2.5 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-xs font-mono"
                />
                <input
                  type="number"
                  step="0.0001"
                  value={lng}
                  onChange={(e) => setLng(Number(e.target.value))}
                  className="w-full h-10 px-2.5 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Jarak ke Kampus (km)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={50}
                value={distanceKm}
                onChange={(e) => setDistanceKm(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Harga Minimum (Rp)
              </label>
              <input
                type="number"
                min={1000}
                max={500000}
                step={1000}
                value={priceMin}
                onChange={(e) => setPriceMin(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Harga Maksimum (Rp)
              </label>
              <input
                type="number"
                min={1000}
                max={1000000}
                step={1000}
                value={priceMax}
                onChange={(e) => setPriceMax(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Jam Operasional
              </label>
              <input
                type="text"
                maxLength={60}
                value={openHours}
                onChange={(e) => setOpenHours(e.target.value)}
                placeholder="08.00 - 22.00 WIB"
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Suasana Singkat
              </label>
              <input
                type="text"
                maxLength={80}
                value={atmosphere}
                onChange={(e) => setAtmosphere(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Keramaian Awal
              </label>
              <select
                value={crowdLevel}
                onChange={(e) => setCrowdLevel(e.target.value as CrowdLevel)}
                className="w-full h-10 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm"
              >
                <option value="Sepi">Sepi</option>
                <option value="Sedang">Sedang</option>
                <option value="Ramai">Ramai</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Total Kursi / Sisa Kursi
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={totalSeats}
                  onChange={(e) => setTotalSeats(Number(e.target.value))}
                  placeholder="Total"
                  className="w-full h-10 px-2.5 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-xs font-mono"
                />
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={remainingSeats}
                  onChange={(e) => setRemainingSeats(Number(e.target.value))}
                  placeholder="Sisa"
                  className="w-full h-10 px-2.5 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#574B43] mb-1">
              Deskripsi Tempat
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan fasilitas untuk mahasiswa, meja belajar, atau menu andalan..."
              className="w-full p-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-4 text-xs font-medium text-[#1E1611]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hasWifi}
                onChange={(e) => setHasWifi(e.target.checked)}
                className="accent-orange-600 w-4 h-4"
              />
              Ada WiFi
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={studyFriendly}
                onChange={(e) => setStudyFriendly(e.target.checked)}
                className="accent-orange-600 w-4 h-4"
              />
              Nyaman untuk Belajar
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hasOutlets}
                onChange={(e) => setHasOutlets(e.target.checked)}
                className="accent-orange-600 w-4 h-4"
              />
              Banyak Stopkontak
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hasAc}
                onChange={(e) => setHasAc(e.target.checked)}
                className="accent-orange-600 w-4 h-4"
              />
              Ruangan Ber-AC
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hasMusholla}
                onChange={(e) => setHasMusholla(e.target.checked)}
                className="accent-orange-600 w-4 h-4"
              />
              Ada Musholla
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hasToilet}
                onChange={(e) => setHasToilet(e.target.checked)}
                className="accent-orange-600 w-4 h-4"
              />
              Ada Toilet
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hasParking}
                onChange={(e) => setHasParking(e.target.checked)}
                className="accent-orange-600 w-4 h-4"
              />
              Area Parkir
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[#EADFD3] text-xs font-medium text-[#574B43] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingPlace}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
            >
              {savingPlace ? 'Menyimpan...' : 'Simpan Tempat ke Database'}
            </button>
          </div>
        </form>
      )}

      {/* Owner Places & Menu Manager */}
      {loadingPlaces ? (
        <div className="bg-white border border-[#EADFD3] rounded-2xl p-6 text-sm text-[#6B5B51]">
          Memuat daftar tempat usahamu...
        </div>
      ) : myPlaces.length === 0 ? (
        <div className="bg-white border border-[#EADFD3] rounded-2xl p-8 text-center">
          <p className="font-display text-base font-bold text-[#1E1611]">
            Belum Ada Tempat Usaha Terdaftar
          </p>
          <p className="text-xs sm:text-sm text-[#574B43] mt-1 max-w-md mx-auto">
            Tambahkan kafe atau warungmu agar mahasiswa sekitar Malang & Surabaya bisa menemukan lokasi, jam buka, dan daftar menumu di peta CekDulu.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Owned Places List */}
          <div className="lg:col-span-5 space-y-3">
            {myPlaces.map((p) => {
              const active = p.id === selectedPlaceId;
              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedPlaceId(p.id)}
                  className={`bg-white rounded-2xl border p-4 cursor-pointer transition-colors ${
                    active
                      ? 'border-orange-500 ring-2 ring-orange-500/15'
                      : 'border-[#EADFD3] hover:border-orange-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-orange-700">
                        {p.city} · {p.campusArea}
                      </p>
                      <h3 className="font-display text-base font-bold text-[#1E1611] mt-0.5">
                        {p.name}
                      </h3>
                      <p className="text-xs text-[#6B5B51] mt-0.5 line-clamp-1">
                        {p.address}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeletePlace(p.id);
                      }}
                      aria-label={`Hapus ${p.name}`}
                      className="p-2 rounded-lg text-[#8C7A6B] hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Quick Operational Controls */}
                  <div
                    className="mt-3 pt-3 border-t border-[#F3E9DD] flex flex-wrap items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdatePlaceStatus(p, { isOpen: !p.isOpen })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        p.isOpen
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}
                    >
                      {p.isOpen ? 'Status: Buka' : 'Status: Tutup'}
                    </button>

                    <select
                      aria-label={`Ubah keramaian ${p.name}`}
                      value={p.crowdLevel}
                      onChange={(e) =>
                        void handleUpdatePlaceStatus(p, {
                          crowdLevel: e.target.value as CrowdLevel,
                        })
                      }
                      className="h-8 px-2.5 rounded-lg bg-[#FFFBF5] border border-[#EADFD3] text-xs font-medium text-[#1E1611]"
                    >
                      <option value="Sepi">Keramaian: Sepi</option>
                      <option value="Sedang">Keramaian: Sedang</option>
                      <option value="Ramai">Keramaian: Ramai</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onPreviewPlace(p)}
                      className="ml-auto text-xs font-semibold text-orange-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Pratinjau
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Menu Database Manager for Selected Place */}
          {activePlace && (
            <div className="lg:col-span-7 bg-white border border-[#EADFD3] rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F3E9DD]">
                <div>
                  <h3 className="font-display text-base font-bold text-[#1E1611] flex items-center gap-2">
                    <Utensils className="w-4 h-4 text-orange-600" />
                    Kelola Tempat & Menu — {activePlace.name}
                  </h3>
                  <p className="text-xs text-[#6B5B51]">
                    Perbarui jam operasional, Google Place ID, fasilitas, serta daftar menu mahasiswa.
                  </p>
                </div>
                <span className="text-xs font-mono text-[#574B43] tabular-nums">
                  {menus.length} menu
                </span>
              </div>

              {/* Operational Hours & Google Place ID Quick Editor */}
              <div className="bg-[#FFFBF5] border border-[#EADFD3] rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-[#1E1611]">
                  Jam Operasional, Peta & Fasilitas
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#6B5B51] mb-1">
                      Jam Operasional
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={editHours}
                      onChange={(e) => setEditHours(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg bg-white border border-[#EADFD3] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6B5B51] mb-1">
                      Google Maps Place ID (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={editGooglePlaceId}
                      onChange={(e) => setEditGooglePlaceId(e.target.value)}
                      placeholder="ChIJ..."
                      className="w-full h-9 px-3 rounded-lg bg-white border border-[#EADFD3] text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6B5B51] mb-1">
                      Total Kapasitas Kursi
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={editTotalSeats}
                      onChange={(e) => setEditTotalSeats(Number(e.target.value))}
                      className="w-full h-9 px-3 rounded-lg bg-white border border-[#EADFD3] text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#6B5B51] mb-1">
                      Sisa Kursi Tersedia Saat Ini
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={editRemainingSeats}
                      onChange={(e) => setEditRemainingSeats(Number(e.target.value))}
                      className="w-full h-9 px-3 rounded-lg bg-white border border-[#EADFD3] text-xs font-mono"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#1E1611]">
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdatePlaceStatus(activePlace, {
                          hasWifi: !activePlace.hasWifi,
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                        activePlace.hasWifi
                          ? 'bg-orange-50 border-orange-300 text-orange-800 font-medium'
                          : 'bg-white border-[#EADFD3] text-[#6B5B51]'
                      }`}
                    >
                      WiFi: {activePlace.hasWifi ? 'Ya' : 'Tidak'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdatePlaceStatus(activePlace, {
                          studyFriendly: !activePlace.studyFriendly,
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                        activePlace.studyFriendly
                          ? 'bg-orange-50 border-orange-300 text-orange-800 font-medium'
                          : 'bg-white border-[#EADFD3] text-[#6B5B51]'
                      }`}
                    >
                      Belajar: {activePlace.studyFriendly ? 'Nyaman' : 'Biasa'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdatePlaceStatus(activePlace, {
                          hasOutlets: !activePlace.hasOutlets,
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                        activePlace.hasOutlets
                          ? 'bg-orange-50 border-orange-300 text-orange-800 font-medium'
                          : 'bg-white border-[#EADFD3] text-[#6B5B51]'
                      }`}
                    >
                      Stopkontak: {activePlace.hasOutlets ? 'Ada' : 'Terbatas'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdatePlaceStatus(activePlace, {
                          hasMusholla: !(activePlace.hasMusholla === true),
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                        activePlace.hasMusholla
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-medium'
                          : 'bg-white border-[#EADFD3] text-[#6B5B51]'
                      }`}
                    >
                      Musholla: {activePlace.hasMusholla ? 'Ada' : 'Tidak'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdatePlaceStatus(activePlace, {
                          hasToilet: !(activePlace.hasToilet === true),
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                        activePlace.hasToilet
                          ? 'bg-orange-50 border-orange-300 text-orange-800 font-medium'
                          : 'bg-white border-[#EADFD3] text-[#6B5B51]'
                      }`}
                    >
                      Toilet: {activePlace.hasToilet ? 'Ada' : 'Tidak'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleUpdatePlaceStatus(activePlace, {
                          hasParking: !(activePlace.hasParking === true),
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                        activePlace.hasParking
                          ? 'bg-orange-50 border-orange-300 text-orange-800 font-medium'
                          : 'bg-white border-[#EADFD3] text-[#6B5B51]'
                      }`}
                    >
                      Parkir: {activePlace.hasParking ? 'Ada' : 'Terbatas'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdatePlaceStatus(activePlace, {
                        openHours: editHours.trim().slice(0, 60) || activePlace.openHours,
                        googlePlaceId: editGooglePlaceId.trim().slice(0, 120),
                        totalSeats: Math.max(1, Math.min(500, Math.round(Number(editTotalSeats) || 35))),
                        remainingSeats: Math.max(0, Math.min(500, Math.round(Number(editRemainingSeats) || 0))),
                      })
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 cursor-pointer"
                  >
                    Simpan Info Tempat
                  </button>
                </div>
              </div>

              <form
                onSubmit={handleAddMenu}
                className="bg-[#FFFBF5] border border-[#EADFD3] rounded-xl p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-[#1E1611]">Tambah Menu Baru</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={menuName}
                    onChange={(e) => setMenuName(e.target.value)}
                    placeholder="Nama menu (mis. Es Kopi Aren)"
                    className="h-10 px-3 rounded-xl bg-white border border-[#EADFD3] text-xs sm:text-sm"
                  />
                  <select
                    value={menuCategory}
                    onChange={(e) => setMenuCategory(e.target.value as MenuCategory)}
                    className="h-10 px-3 rounded-xl bg-white border border-[#EADFD3] text-xs sm:text-sm"
                  >
                    <option value="Makanan Berat">Makanan Berat</option>
                    <option value="Minuman & Kopi">Minuman & Kopi</option>
                    <option value="Camilan">Camilan</option>
                    <option value="Paket Hemat">Paket Hemat</option>
                  </select>
                  <input
                    type="number"
                    required
                    min={1000}
                    max={500000}
                    step={500}
                    value={menuPrice}
                    onChange={(e) => setMenuPrice(Number(e.target.value))}
                    placeholder="Harga (Rp)"
                    className="h-10 px-3 rounded-xl bg-white border border-[#EADFD3] text-xs sm:text-sm font-mono"
                  />
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="text"
                    maxLength={200}
                    value={menuDesc}
                    onChange={(e) => setMenuDesc(e.target.value)}
                    placeholder="Deskripsi singkat menu (opsional)..."
                    className="flex-1 h-10 px-3 rounded-xl bg-white border border-[#EADFD3] text-xs sm:text-sm"
                  />
                  <label className="inline-flex items-center gap-2 text-xs text-[#1E1611] shrink-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={menuRecommended}
                      onChange={(e) => setMenuRecommended(e.target.checked)}
                      className="accent-orange-600 w-4 h-4"
                    />
                    Rekomendasi
                  </label>
                  <button
                    type="submit"
                    disabled={savingMenu}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {savingMenu ? 'Menyimpan...' : 'Simpan Menu'}
                  </button>
                </div>
              </form>

              {loadingMenus ? (
                <p className="text-xs text-[#6B5B51]">Memuat daftar menu...</p>
              ) : menus.length === 0 ? (
                <p className="text-xs text-[#6B5B51] py-2">
                  Belum ada menu untuk tempat ini. Tambahkan menu pertamamu di atas.
                </p>
              ) : (
                <div className="divide-y divide-[#F3E9DD]">
                  {menus.map((item) => (
                    <div
                      key={item.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#1E1611]">
                          {item.name}
                          {item.isRecommended && (
                            <span className="ml-2 text-[11px] font-medium text-orange-700">
                              · Rekomendasi
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#6B5B51]">
                          {item.category}
                          {item.description ? ` · ${item.description}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-sm font-bold text-[#1E1611] tabular-nums mr-1">
                          {formatRupiah(item.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleToggleMenuAvailability(item)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                            item.isAvailable
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-neutral-100 border-neutral-200 text-neutral-600'
                          }`}
                        >
                          {item.isAvailable ? 'Tersedia' : 'Habis'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMenu(item.id)}
                          aria-label={`Hapus menu ${item.name}`}
                          className="p-2 rounded-lg text-[#8C7A6B] hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
