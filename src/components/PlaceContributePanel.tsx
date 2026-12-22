import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  Tag,
  Trash2,
  Users,
  Wifi,
  Zap,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useGamification } from '../contexts/GamificationContext';
import { formatRupiah } from '../lib/format';
import {
  compressImageToDataUrl,
  formatMinutesAgo,
  QUICK_CROWD_OPTIONS,
} from '../lib/gamification';
import { calculateDistanceKm } from '../lib/maps';
import type {
  GpsCoordinates,
  MushollaStatusReport,
  OpenStatusReport,
  OutletStatusReport,
  PlaceRecord,
  PriceChangeStatus,
  QuickCrowdOption,
  WifiStatusReport,
} from '../types/cekdulu';

interface PlaceContributePanelProps {
  place: PlaceRecord;
  userLocation?: GpsCoordinates | null;
}

type ContributeSubTab = 'crowd' | 'menu' | 'facility';

export function PlaceContributePanel({
  place,
  userLocation,
}: PlaceContributePanelProps) {
  const { user, openAuthModal } = useAuth();
  const {
    myCampus,
    submitContribution,
    getPlaceCrowdAggregation,
    getPlaceContributions,
  } = useGamification();

  const [subTab, setSubTab] = useState<ContributeSubTab>('crowd');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState<{
    xp: number;
    message: string;
    badges: string[];
  } | null>(null);

  // Menu & price verification state
  const [menuMode, setMenuMode] = useState<'photo' | 'sold_out'>('photo');
  const [menuItemName, setMenuItemName] = useState('');
  const [priceChange, setPriceChange] = useState<PriceChangeStatus>('sesuai');
  const [reportedPrice, setReportedPrice] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [menuNote, setMenuNote] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Hours & facility state
  const [statusUpdate, setStatusUpdate] = useState<OpenStatusReport>('buka');
  const [hoursNote, setHoursNote] = useState('');
  const [wifiStatus, setWifiStatus] = useState<WifiStatusReport>('lancar');
  const [outletStatus, setOutletStatus] = useState<OutletStatusReport>('berfungsi');
  const [mushollaStatus, setMushollaStatus] = useState<MushollaStatusReport>('bersih');
  const [facilityNote, setFacilityNote] = useState('');

  const placeName = place.gmapsTitle || place.name;
  const crowdAgg = useMemo(
    () => getPlaceCrowdAggregation(place.id),
    [getPlaceCrowdAggregation, place.id]
  );
  const placeContribs = useMemo(
    () => getPlaceContributions(place.id),
    [getPlaceContributions, place.id]
  );

  const menuPhotos = useMemo(
    () => placeContribs.filter((c) => c.photoDataUrl).slice(0, 4),
    [placeContribs]
  );
  const recentCommunityUpdates = useMemo(
    () => placeContribs.slice(0, 6),
    [placeContribs]
  );

  const distanceToPlaceKm = userLocation
    ? calculateDistanceKm(userLocation.lat, userLocation.lng, place.lat, place.lng)
    : null;
  const isNearPlace = distanceToPlaceKm !== null && distanceToPlaceKm <= 1.5;

  function showResult(xp: number, message: string, badges: string[]) {
    setFeedback({ xp, message, badges });
    setErrorMsg('');
    window.setTimeout(() => setFeedback(null), 5000);
  }

  async function handleQuickCrowdTap(option: QuickCrowdOption, label: string) {
    if (!user) {
      openAuthModal();
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await submitContribution({
        placeId: place.id,
        placeName,
        type: 'crowd_check',
        quickCrowd: option,
      });
      showResult(
        res.xpEarned,
        `Status "${label}" berhasil dicatat!`,
        res.newlyUnlockedBadges.map((b) => b.title)
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim laporan keramaian.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses foto.');
    }
  }

  async function handleSubmitMenu(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      if (menuMode === 'sold_out') {
        if (menuItemName.trim().length < 2) {
          setErrorMsg('Tuliskan nama menu yang sedang habis.');
          setBusy(false);
          return;
        }
        const res = await submitContribution({
          placeId: place.id,
          placeName,
          type: 'menu_sold_out',
          menuItemName: menuItemName.trim(),
          note: menuNote.trim() || undefined,
        });
        setMenuItemName('');
        setMenuNote('');
        showResult(
          res.xpEarned,
          'Info menu habis berhasil dibagikan!',
          res.newlyUnlockedBadges.map((b) => b.title)
        );
      } else {
        const type = photoDataUrl ? 'menu_photo' : 'price_verify';
        const parsedPrice =
          reportedPrice.trim() !== '' ? Number(reportedPrice) : undefined;
        const res = await submitContribution({
          placeId: place.id,
          placeName,
          type,
          menuItemName: menuItemName.trim() || undefined,
          priceChange,
          reportedPrice:
            parsedPrice && Number.isFinite(parsedPrice) ? parsedPrice : undefined,
          photoDataUrl: photoDataUrl || undefined,
          note: menuNote.trim() || undefined,
        });
        setMenuItemName('');
        setReportedPrice('');
        setPhotoDataUrl('');
        setMenuNote('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        showResult(
          res.xpEarned,
          photoDataUrl
            ? 'Foto menu & verifikasi harga berhasil diunggah!'
            : 'Verifikasi harga menu berhasil dikirim!',
          res.newlyUnlockedBadges.map((b) => b.title)
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim verifikasi menu.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitHours(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await submitContribution({
        placeId: place.id,
        placeName,
        type: 'hours_confirm',
        statusUpdate,
        locationVerified: isNearPlace,
        note: hoursNote.trim() || undefined,
      });
      setHoursNote('');
      showResult(
        res.xpEarned,
        isNearPlace
          ? 'Konfirmasi jam buka (lokasi terverifikasi GPS) tercatat!'
          : 'Laporan status buka/tutup berhasil dikirim!',
        res.newlyUnlockedBadges.map((b) => b.title)
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim konfirmasi jam buka.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitFacility(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      openAuthModal();
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await submitContribution({
        placeId: place.id,
        placeName,
        type: 'facility_report',
        wifiStatus,
        outletStatus,
        mushollaStatus,
        note: facilityNote.trim() || undefined,
      });
      setFacilityNote('');
      showResult(
        res.xpEarned,
        'Kondisi fasilitas berhasil diperbarui!',
        res.newlyUnlockedBadges.map((b) => b.title)
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim laporan fasilitas.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-white border border-[#EADFD3] rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F3E9DD]">
        <div>
          <h3 className="font-display text-base font-bold text-[#1E1611] flex items-center gap-2">
            <Users className="w-4 h-4 text-orange-600" />
            Kontribusi Komunitas &amp; Cek Kondisi Instan
          </h3>
          <p className="text-xs text-[#6B5B51] mt-0.5">
            Bantu mahasiswa lain dengan info nyata di lapangan dan kumpulkan XP untuk leaderboard kampus ({myCampus}).
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F7EFE5] rounded-xl self-start sm:self-center">
          <button
            type="button"
            onClick={() => setSubTab('crowd')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              subTab === 'crowd'
                ? 'bg-white text-[#1E1611] shadow-xs'
                : 'text-[#574B43]'
            }`}
          >
            Keramaian
          </button>
          <button
            type="button"
            onClick={() => setSubTab('menu')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              subTab === 'menu'
                ? 'bg-white text-[#1E1611] shadow-xs'
                : 'text-[#574B43]'
            }`}
          >
            Menu &amp; Harga
          </button>
          <button
            type="button"
            onClick={() => setSubTab('facility')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              subTab === 'facility'
                ? 'bg-white text-[#1E1611] shadow-xs'
                : 'text-[#574B43]'
            }`}
          >
            Buka &amp; Fasilitas
          </button>
        </div>
      </div>

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {feedback.message}
          </span>
          <span className="inline-flex items-center gap-2 font-mono font-bold text-emerald-800">
            +{feedback.xp} XP
            {feedback.badges.length > 0 && (
              <span className="inline-flex items-center gap-1 font-sans text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-lg">
                <Award className="w-3.5 h-3.5" />
                Badge: {feedback.badges.join(', ')}
              </span>
            )}
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5 text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      {!user && (
        <div className="bg-[#FFF7ED] border border-orange-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#574B43]">
            Masuk untuk berkontribusi, mengumpulkan <strong>XP</strong>, membuka <strong>Badge</strong>, dan tampil di leaderboard kampus.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="min-h-[38px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Masuk untuk Berkontribusi
          </button>
        </div>
      )}

      {/* Sub-tab 1: Quick Crowd Check */}
      {subTab === 'crowd' && (
        <div className="space-y-4">
          {crowdAgg ? (
            <div className="bg-[#FFFBF5] border border-orange-200/80 rounded-xl p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#1E1611]">
                  Status Komunitas: <span className="text-orange-700">{crowdAgg.label}</span>
                </span>
                <span className="text-[#6B5B51]">{crowdAgg.summaryText}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                {QUICK_CROWD_OPTIONS.map((opt) => {
                  const count = crowdAgg.counts[opt.id] || 0;
                  const pct =
                    crowdAgg.reportCount > 0
                      ? Math.round((count / crowdAgg.reportCount) * 100)
                      : 0;
                  return (
                    <div key={opt.id} className="space-y-1">
                      <div className="flex justify-between gap-1 text-[#574B43]">
                        <span className="truncate">{opt.shortLabel}</span>
                        <span className="font-mono font-semibold tabular-nums">{count}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#EFE3D5] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-orange-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#6B5B51]">
              Belum ada cek keramaian terbaru dari pengguna. Jadilah yang pertama memberi tahu kondisi di sini!
            </p>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-[#1E1611]">
                Ketuk kondisi keramaian sekarang
              </p>
              <span className="text-[11px] font-mono font-bold text-orange-700">
                +10 XP
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {QUICK_CROWD_OPTIONS.map((opt) => {
                const style =
                  opt.id === 'sangat_sepi'
                    ? 'border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-950'
                    : opt.id === 'sedang_nyaman'
                    ? 'border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-950'
                    : opt.id === 'penuh_antre'
                    ? 'border-orange-200 bg-orange-50/80 hover:bg-orange-100 text-orange-950'
                    : 'border-rose-200 bg-rose-50/80 hover:bg-rose-100 text-rose-950';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleQuickCrowdTap(opt.id, opt.label)}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:opacity-60 ${style}`}
                  >
                    <p className="text-xs font-bold leading-snug">{opt.label}</p>
                    <p className="text-[11px] opacity-80 mt-0.5">{opt.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Menu Photo, Price Verification & Sold Out */}
      {subTab === 'menu' && (
        <form onSubmit={handleSubmitMenu} className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMenuMode('photo')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                menuMode === 'photo'
                  ? 'bg-orange-600 border-orange-600 text-white'
                  : 'bg-[#FFFBF5] border-[#EADFD3] text-[#574B43]'
              }`}
            >
              Foto Menu / Cek Harga (+25 XP)
            </button>
            <button
              type="button"
              onClick={() => setMenuMode('sold_out')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                menuMode === 'sold_out'
                  ? 'bg-orange-600 border-orange-600 text-white'
                  : 'bg-[#FFFBF5] border-[#EADFD3] text-[#574B43]'
              }`}
            >
              Laporkan Menu Habis (+10 XP)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#6B5B51] mb-1">
                {menuMode === 'sold_out' ? 'Nama Menu yang Habis *' : 'Nama Menu (Opsional)'}
              </label>
              <input
                type="text"
                maxLength={100}
                required={menuMode === 'sold_out'}
                value={menuItemName}
                onChange={(e) => setMenuItemName(e.target.value)}
                placeholder="Mis. Es Kopi Susu Aren / Nasi Ayam"
                className="w-full h-9 px-3 rounded-lg bg-[#FFFBF5] border border-[#EADFD3] text-xs"
              />
            </div>

            {menuMode === 'photo' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[#6B5B51] mb-1">
                    Status Harga
                  </label>
                  <select
                    value={priceChange}
                    onChange={(e) => setPriceChange(e.target.value as PriceChangeStatus)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#FFFBF5] border border-[#EADFD3] text-xs"
                  >
                    <option value="sesuai">Harga Sesuai</option>
                    <option value="naik">Harga Naik</option>
                    <option value="turun">Harga Turun</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#6B5B51] mb-1">
                    Harga Terbaru (Rp)
                  </label>
                  <input
                    type="number"
                    min={500}
                    max={2000000}
                    step={500}
                    value={reportedPrice}
                    onChange={(e) => setReportedPrice(e.target.value)}
                    placeholder="Opsional"
                    className="w-full h-9 px-2.5 rounded-lg bg-[#FFFBF5] border border-[#EADFD3] text-xs font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          {menuMode === 'photo' && (
            <div className="bg-[#FFFBF5] border border-dashed border-orange-300 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Camera className="w-5 h-5 text-orange-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1E1611]">
                    Unggah Foto Lembar Menu / Papan Harga
                  </p>
                  <p className="text-[11px] text-[#6B5B51]">
                    Otomatis dikompresi agar cepat dimuat.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handlePickPhoto(e)}
                  className="hidden"
                  id={`menu-photo-${place.id}`}
                />
                <label
                  htmlFor={`menu-photo-${place.id}`}
                  className="px-3 py-1.5 rounded-lg border border-orange-300 bg-white text-xs font-semibold text-orange-800 hover:bg-orange-50 cursor-pointer"
                >
                  {photoDataUrl ? 'Ganti Foto' : 'Pilih Foto'}
                </label>
                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-50 cursor-pointer"
                    aria-label="Hapus foto menu"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {photoDataUrl && (
            <img
              src={photoDataUrl}
              alt="Pratinjau foto menu"
              className="w-full max-w-xs h-40 object-cover rounded-xl border border-[#EADFD3]"
            />
          )}

          <input
            type="text"
            maxLength={300}
            value={menuNote}
            onChange={(e) => setMenuNote(e.target.value)}
            placeholder={
              menuMode === 'sold_out'
                ? 'Catatan tambahan (mis. habis sejak jam 13.00)...'
                : 'Catatan harga/menu (mis. porsi nasi goreng naik Rp2.000)...'
            }
            className="w-full h-9 px-3 rounded-lg bg-[#FFFBF5] border border-[#EADFD3] text-xs"
          />

          <button
            type="submit"
            disabled={busy}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
          >
            {busy
              ? 'Mengirim...'
              : menuMode === 'sold_out'
              ? 'Kirim Info Menu Habis (+10 XP)'
              : 'Kirim Verifikasi Menu & Harga (+25 XP)'}
          </button>

          {menuPhotos.length > 0 && (
            <div className="pt-3 border-t border-[#F3E9DD] space-y-2">
              <p className="text-xs font-semibold text-[#1E1611] flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-orange-600" />
                Foto Menu Terbaru dari Komunitas
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {menuPhotos.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl overflow-hidden border border-[#EADFD3] bg-[#FFFBF5]"
                  >
                    <img
                      src={item.photoDataUrl}
                      alt={`Foto menu ${placeName} oleh ${item.authorName}`}
                      className="w-full h-24 object-cover"
                    />
                    <div className="p-1.5 text-[10px] text-[#574B43]">
                      <p className="font-semibold text-[#1E1611] truncate">{item.authorName}</p>
                      <p>{formatMinutesAgo(item.createdAtMs)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      )}

      {/* Sub-tab 3: Open/Closed & Facilities Status */}
      {subTab === 'facility' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <form
            onSubmit={handleSubmitHours}
            className="bg-[#FFFBF5] border border-[#EADFD3] rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#1E1611] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-orange-600" />
                Status Buka / Tutup Mendadak
              </p>
              <span className="text-[11px] font-mono font-bold text-orange-700">+15 XP</span>
            </div>

            {distanceToPlaceKm !== null && (
              <p
                className={`text-[11px] inline-flex items-center gap-1 font-medium ${
                  isNearPlace ? 'text-emerald-700' : 'text-[#6B5B51]'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                {isNearPlace
                  ? `Lokasi terverifikasi dekat kedai (${distanceToPlaceKm.toFixed(1)} km)`
                  : `Jarak dari posisimu: ${distanceToPlaceKm.toFixed(1)} km`}
              </p>
            )}

            <select
              value={statusUpdate}
              onChange={(e) => setStatusUpdate(e.target.value as OpenStatusReport)}
              className="w-full h-9 px-2.5 rounded-lg bg-white border border-[#EADFD3] text-xs"
            >
              <option value="buka">Buka Normal</option>
              <option value="tutup_awal">Tutup Lebih Awal</option>
              <option value="libur">Libur Mendadak / Hajatan</option>
              <option value="renovasi">Sedang Renovasi</option>
            </select>

            <input
              type="text"
              maxLength={300}
              value={hoursNote}
              onChange={(e) => setHoursNote(e.target.value)}
              placeholder="Contoh: Tutup jam 18.00 karena stok habis..."
              className="w-full h-9 px-3 rounded-lg bg-white border border-[#EADFD3] text-xs"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[38px] rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
            >
              Konfirmasi Status (+15 XP)
            </button>
          </form>

          <form
            onSubmit={handleSubmitFacility}
            className="bg-[#FFFBF5] border border-[#EADFD3] rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#1E1611] flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-orange-600" />
                Kondisi Fasilitas Nyata
              </p>
              <span className="text-[11px] font-mono font-bold text-orange-700">+15 XP</span>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#574B43]">
                  <Wifi className="w-3.5 h-3.5 text-orange-600" />
                  WiFi
                </span>
                <select
                  value={wifiStatus}
                  onChange={(e) => setWifiStatus(e.target.value as WifiStatusReport)}
                  className="h-8 px-2.5 rounded-lg bg-white border border-[#EADFD3] text-xs"
                >
                  <option value="lancar">Lancar</option>
                  <option value="cukup">Cukup</option>
                  <option value="lelet">Lelet</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#574B43]">
                  <Zap className="w-3.5 h-3.5 text-orange-600" />
                  Stopkontak
                </span>
                <select
                  value={outletStatus}
                  onChange={(e) => setOutletStatus(e.target.value as OutletStatusReport)}
                  className="h-8 px-2.5 rounded-lg bg-white border border-[#EADFD3] text-xs"
                >
                  <option value="berfungsi">Berfungsi Baik</option>
                  <option value="terbatas">Terbatas</option>
                  <option value="rusak">Ada yang Rusak</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#574B43]">Musala</span>
                <select
                  value={mushollaStatus}
                  onChange={(e) => setMushollaStatus(e.target.value as MushollaStatusReport)}
                  className="h-8 px-2.5 rounded-lg bg-white border border-[#EADFD3] text-xs"
                >
                  <option value="bersih">Bersih &amp; Nyaman</option>
                  <option value="cukup">Cukup Layak</option>
                  <option value="tidak_ada">Tidak Ada</option>
                </select>
              </div>
            </div>

            <input
              type="text"
              maxLength={300}
              value={facilityNote}
              onChange={(e) => setFacilityNote(e.target.value)}
              placeholder="Catatan tambahan (opsional)..."
              className="w-full h-9 px-3 rounded-lg bg-white border border-[#EADFD3] text-xs"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[38px] rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
            >
              Kirim Laporan Fasilitas (+15 XP)
            </button>
          </form>
        </div>
      )}

      {/* Recent community log for this venue */}
      {recentCommunityUpdates.length > 0 && (
        <div className="pt-3 border-t border-[#F3E9DD] space-y-2">
          <p className="text-xs font-semibold text-[#1E1611]">
            Aktivitas Kontributor Terbaru
          </p>
          <div className="divide-y divide-[#F3E9DD] max-h-56 overflow-y-auto pr-1">
            {recentCommunityUpdates.map((item) => {
              const crowdLabel = QUICK_CROWD_OPTIONS.find((o) => o.id === item.quickCrowd)?.label;
              const isAlert =
                item.type === 'menu_sold_out' ||
                item.statusUpdate === 'tutup_awal' ||
                item.statusUpdate === 'libur' ||
                item.statusUpdate === 'renovasi';
              return (
                <div key={item.id} className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[#1E1611] flex flex-wrap items-center gap-1.5">
                      {isAlert && (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span>{item.authorName}</span>
                      <span className="text-[11px] font-normal text-[#8C7A6B]">
                        ({item.authorCampus})
                      </span>
                      <span className="text-[11px] font-mono text-orange-700">
                        +{item.xpAwarded} XP
                      </span>
                    </p>
                    <p className="text-[11px] text-[#574B43] mt-0.5">
                      {item.type === 'crowd_check' && `Cek keramaian: ${crowdLabel || item.quickCrowd}`}
                      {item.type === 'menu_photo' &&
                        `Unggah foto menu${item.menuItemName ? ` (${item.menuItemName})` : ''}${
                          item.priceChange ? ` · Harga ${item.priceChange}` : ''
                        }${item.reportedPrice ? ` (${formatRupiah(item.reportedPrice)})` : ''}`}
                      {item.type === 'price_verify' &&
                        `Verifikasi harga${item.menuItemName ? ` ${item.menuItemName}` : ''}: ${item.priceChange || 'sesuai'}${
                          item.reportedPrice ? ` (${formatRupiah(item.reportedPrice)})` : ''
                        }`}
                      {item.type === 'menu_sold_out' &&
                        `Menu habis: ${item.menuItemName || 'item tertentu'}`}
                      {item.type === 'hours_confirm' &&
                        `Status tempat: ${
                          item.statusUpdate === 'tutup_awal'
                            ? 'Tutup lebih awal'
                            : item.statusUpdate === 'libur'
                            ? 'Libur mendadak'
                            : item.statusUpdate === 'renovasi'
                            ? 'Renovasi'
                            : 'Buka normal'
                        }${item.locationVerified ? ' · GPS terverifikasi' : ''}`}
                      {item.type === 'facility_report' &&
                        `Fasilitas: WiFi ${item.wifiStatus || '-'}, Stopkontak ${item.outletStatus || '-'}, Musala ${item.mushollaStatus || '-'}`}
                      {item.note ? ` — "${item.note}"` : ''}
                    </p>
                  </div>
                  <span className="text-[10px] text-[#8C7A6B] whitespace-nowrap shrink-0">
                    {formatMinutesAgo(item.createdAtMs)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
