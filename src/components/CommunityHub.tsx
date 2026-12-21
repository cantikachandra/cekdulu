import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Flame,
  Gift,
  Moon,
  ShieldCheck,
  Ticket,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useGamification } from '../contexts/GamificationContext';
import { CAMPUS_OPTIONS, REWARDS_CATALOG } from '../lib/gamification';
import type { BadgeId, CampusName, RewardItem } from '../types/cekdulu';

interface CommunityHubProps {
  onGoExplore: () => void;
}

function renderBadgeIcon(id: BadgeId) {
  switch (id) {
    case 'food_explorer':
      return <Compass className="w-5 h-5" />;
    case 'active_reporter':
      return <Flame className="w-5 h-5" />;
    case 'price_guardian':
      return <ShieldCheck className="w-5 h-5" />;
    case 'night_owl':
      return <Moon className="w-5 h-5" />;
  }
}

export function CommunityHub({ onGoExplore }: CommunityHubProps) {
  const { user, openAuthModal } = useAuth();
  const {
    contributions,
    leaderboard,
    myRedemptions,
    myContributions,
    myCampus,
    setMyCampus,
    myTotalXp,
    myAvailableXp,
    myLevel,
    myStreak,
    myBadges,
    redeemReward,
    markRedemptionUsed,
  } = useGamification();

  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [campusFilter, setCampusFilter] = useState<'Semua' | CampusName>('Semua');
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const rankedContributors = useMemo(() => {
    const now = Date.now();
    const windowMs =
      period === 'weekly' ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;

    const buckets = new Map<
      string,
      {
        uid: string;
        displayName: string;
        campus: CampusName;
        xp: number;
        count: number;
        places: Set<string>;
      }
    >();

    for (const c of contributions) {
      if (now - c.createdAtMs > windowMs) continue;
      if (campusFilter !== 'Semua' && c.authorCampus !== campusFilter) continue;

      const existing = buckets.get(c.authorId);
      if (existing) {
        existing.xp += c.xpAwarded;
        existing.count += 1;
        existing.places.add(c.placeId);
      } else {
        buckets.set(c.authorId, {
          uid: c.authorId,
          displayName: c.authorName,
          campus: c.authorCampus,
          xp: c.xpAwarded,
          count: 1,
          places: new Set([c.placeId]),
        });
      }
    }

    // If no period activity matches yet, show campus leaderboard docs as reference when available
    if (buckets.size === 0 && leaderboard.length > 0 && period === 'monthly') {
      for (const entry of leaderboard) {
        if (entry.totalXp <= 0) continue;
        if (campusFilter !== 'Semua' && entry.campus !== campusFilter) continue;
        buckets.set(entry.uid, {
          uid: entry.uid,
          displayName: entry.displayName,
          campus: entry.campus,
          xp: entry.totalXp,
          count: entry.contributionCount,
          places: new Set(Array.from({ length: entry.distinctPlaceCount }, (_, i) => String(i))),
        });
      }
    }

    return Array.from(buckets.values())
      .map((item) => ({
        uid: item.uid,
        displayName: item.displayName,
        campus: item.campus,
        xp: item.xp,
        count: item.count,
        placeCount: item.places.size,
      }))
      .sort((a, b) => b.xp - a.xp || b.count - a.count)
      .slice(0, 15);
  }, [contributions, leaderboard, period, campusFilter]);

  async function handleRedeem(reward: RewardItem) {
    if (!user) {
      openAuthModal();
      return;
    }
    setErrorMsg('');
    setToast('');
    setRedeemingId(reward.id);
    try {
      const created = await redeemReward(reward);
      setToast(`Voucer berhasil ditukar! Kode: ${created.couponCode}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menukar voucer saat ini.'
      );
    } finally {
      setRedeemingId(null);
    }
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  return (
    <section className="space-y-6">
      {toast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          {toast}
        </div>
      )}
      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {/* Contributor Profile & XP Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#EADFD3] rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-orange-700">
                Profil Kontributor Komunitas
              </p>
              <h2 className="font-display text-xl font-bold text-[#1E1611] mt-0.5">
                {user
                  ? `${user.displayName || user.email?.split('@')[0] || 'Mahasiswa'} · Level ${myLevel.level}`
                  : 'Gabung Sebagai Kontributor CekDulu'}
              </h2>
              <p className="text-xs text-[#574B43] mt-0.5">
                {user
                  ? `${myLevel.title} · ${myContributions.length} kontribusi tercatat · Streak ${myStreak} hari`
                  : 'Laporkan keramaian, foto menu terbaru, dan status fasilitas untuk naik level & tukar voucer.'}
              </p>
            </div>

            {user ? (
              <div className="shrink-0">
                <label className="block text-[10px] font-medium text-[#6B5B51] mb-1">
                  Kampus Asal (Leaderboard)
                </label>
                <select
                  value={myCampus}
                  onChange={(e) => void setMyCampus(e.target.value as CampusName)}
                  className="h-9 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-xs font-semibold text-[#1E1611]"
                >
                  {CAMPUS_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Masuk / Daftar
              </button>
            )}
          </div>

          {/* XP Stats */}
          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#F3E9DD]">
            <div className="rounded-xl bg-[#FFFBF5] border border-[#EADFD3] p-3">
              <p className="text-[11px] text-[#6B5B51]">Total XP</p>
              <p className="font-mono text-lg font-extrabold text-[#1E1611] tabular-nums">
                {myTotalXp}
              </p>
            </div>
            <div className="rounded-xl bg-[#FFF4E6] border border-orange-200 p-3">
              <p className="text-[11px] text-orange-800">Poin Siap Tukar</p>
              <p className="font-mono text-lg font-extrabold text-orange-700 tabular-nums">
                {myAvailableXp}
              </p>
            </div>
            <div className="rounded-xl bg-[#FFFBF5] border border-[#EADFD3] p-3">
              <p className="text-[11px] text-[#6B5B51]">Streak Aktif</p>
              <p className="font-mono text-lg font-extrabold text-[#1E1611] tabular-nums">
                {myStreak} hr
              </p>
            </div>
          </div>

          {/* Level Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#1E1611]">
                Progress ke Level berikutnya
              </span>
              <span className="font-mono text-[#6B5B51] tabular-nums">
                {myLevel.nextLevelXp
                  ? `${myTotalXp} / ${myLevel.nextLevelXp} XP`
                  : 'Level Maksimal'}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#F3E9DD] overflow-hidden">
              <div
                className="h-full rounded-full bg-orange-600 transition-all"
                style={{ width: `${Math.max(myTotalXp > 0 ? 4 : 0, myLevel.progressPct)}%` }}
              />
            </div>
          </div>
        </div>

        {/* XP Rules Summary */}
        <div className="lg:col-span-5 bg-white border border-[#EADFD3] rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-[#1E1611] flex items-center gap-2">
            <Award className="w-4 h-4 text-orange-600" />
            Cara Mendapatkan XP
          </h3>
          <ul className="divide-y divide-[#F3E9DD] text-xs">
            <li className="py-2 flex items-center justify-between gap-2">
              <span className="text-[#574B43]">Laporkan keramaian instan (Quick Crowd Check)</span>
              <span className="font-mono font-bold text-orange-700 shrink-0">+10 XP</span>
            </li>
            <li className="py-2 flex items-center justify-between gap-2">
              <span className="text-[#574B43]">Laporkan menu habis (sold out)</span>
              <span className="font-mono font-bold text-orange-700 shrink-0">+10 XP</span>
            </li>
            <li className="py-2 flex items-center justify-between gap-2">
              <span className="text-[#574B43]">Konfirmasi jam buka / fasilitas nyata</span>
              <span className="font-mono font-bold text-orange-700 shrink-0">+15 XP</span>
            </li>
            <li className="py-2 flex items-center justify-between gap-2">
              <span className="text-[#574B43]">Unggah foto menu baru / konfirmasi harga</span>
              <span className="font-mono font-bold text-orange-700 shrink-0">+25 XP</span>
            </li>
          </ul>
          <button
            type="button"
            onClick={onGoExplore}
            className="w-full min-h-[40px] rounded-xl border border-orange-300 bg-[#FFF7ED] text-orange-800 text-xs font-semibold hover:bg-orange-100 cursor-pointer"
          >
            Mulai Lapor dari Halaman Explore
          </button>
        </div>
      </div>

      {/* Achievement Badges */}
      <div className="bg-white border border-[#EADFD3] rounded-2xl p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-[#1E1611] flex items-center gap-2">
          <Award className="w-4 h-4 text-orange-600" />
          Badges &amp; Gelar Kehormatan
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {myBadges.map((badge) => {
            const pct = Math.round((badge.progress / badge.target) * 100);
            return (
              <div
                key={badge.id}
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  badge.unlocked
                    ? 'bg-gradient-to-br from-[#FFF4E6] to-white border-orange-400'
                    : 'bg-[#FFFBF5] border-[#EADFD3]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      badge.unlocked
                        ? 'bg-orange-600 text-white'
                        : 'bg-[#EFE3D5] text-[#8C7A6B]'
                    }`}
                  >
                    {renderBadgeIcon(badge.id)}
                  </div>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                      badge.unlocked
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-[#EFE3D5] text-[#6B5B51]'
                    }`}
                  >
                    {badge.unlocked ? 'Terbuka' : `${badge.progress}/${badge.target}`}
                  </span>
                </div>
                <div>
                  <p className="font-display text-sm font-bold text-[#1E1611]">
                    {badge.title}
                  </p>
                  <p className="text-[11px] text-[#574B43] mt-0.5 leading-snug">
                    {badge.description}
                  </p>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#EFE3D5] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      badge.unlocked ? 'bg-emerald-500' : 'bg-orange-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Campus Leaderboard */}
      <div className="bg-white border border-[#EADFD3] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#1E1611] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-orange-600" />
              Leaderboard Kampus
            </h3>
            <p className="text-xs text-[#6B5B51] mt-0.5">
              Peringkat Top Contributor nyata berdasarkan aktivitas kontribusi komunitas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F7EFE5] rounded-xl">
              <button
                type="button"
                onClick={() => setPeriod('weekly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  period === 'weekly'
                    ? 'bg-white text-[#1E1611] shadow-xs'
                    : 'text-[#574B43]'
                }`}
              >
                Mingguan
              </button>
              <button
                type="button"
                onClick={() => setPeriod('monthly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  period === 'monthly'
                    ? 'bg-white text-[#1E1611] shadow-xs'
                    : 'text-[#574B43]'
                }`}
              >
                Bulanan
              </button>
            </div>
            <select
              aria-label="Filter kampus leaderboard"
              value={campusFilter}
              onChange={(e) => setCampusFilter(e.target.value as 'Semua' | CampusName)}
              className="h-9 px-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-xs font-medium text-[#1E1611]"
            >
              <option value="Semua">Semua Kampus</option>
              {CAMPUS_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {rankedContributors.length === 0 ? (
          <div className="rounded-xl bg-[#FFFBF5] border border-[#EADFD3] p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-[#1E1611]">
              Belum ada kontributor pada periode ini
            </p>
            <p className="text-xs text-[#6B5B51]">
              Kirim cek keramaian atau foto menu pertamamu di halaman Explore untuk langsung memuncaki leaderboard kampus!
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F3E9DD]">
            {rankedContributors.map((row, idx) => {
              const isMe = user?.uid === row.uid;
              return (
                <div
                  key={row.uid}
                  className={`py-3 px-3 rounded-xl flex items-center justify-between gap-3 ${
                    isMe ? 'bg-[#FFF7ED]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-amber-400 text-amber-950'
                          : idx === 1
                          ? 'bg-stone-300 text-stone-900'
                          : idx === 2
                          ? 'bg-orange-200 text-orange-950'
                          : 'bg-[#F3E9DD] text-[#574B43]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1E1611] truncate">
                        {row.displayName}
                        {isMe ? ' (Kamu)' : ''}
                      </p>
                      <p className="text-[11px] text-[#6B5B51]">
                        {row.campus} · {row.count} kontribusi · {row.placeCount} tempat
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-extrabold text-orange-700 tabular-nums shrink-0">
                    {row.xp} XP
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Rewards & Voucher Redemption */}
      <div className="bg-white border border-[#EADFD3] rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-[#1E1611] flex items-center gap-2">
              <Gift className="w-4 h-4 text-orange-600" />
              Insentif &amp; Tukar Poin
            </h3>
            <p className="text-xs text-[#6B5B51] mt-0.5">
              Tukarkan poin dari kontribusimu dengan voucer off-peak, kupon makan, atau merchandise kampus.
            </p>
          </div>
          <span className="font-mono text-xs font-bold text-orange-800 bg-[#FFF4E6] border border-orange-200 px-3 py-1.5 rounded-xl tabular-nums">
            Saldo: {myAvailableXp} XP
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {REWARDS_CATALOG.map((reward) => {
            const canAfford = user && myAvailableXp >= reward.xpCost;
            return (
              <div
                key={reward.id}
                className="rounded-2xl border border-[#EADFD3] bg-[#FFFBF5] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-orange-700">
                      {reward.category}
                    </span>
                    <span className="font-mono font-bold text-[#1E1611] tabular-nums">
                      {reward.xpCost} XP
                    </span>
                  </div>
                  <h4 className="font-display text-sm font-bold text-[#1E1611]">
                    {reward.title}
                  </h4>
                  <p className="text-[11px] font-medium text-[#574B43]">
                    {reward.partnerLabel}
                  </p>
                  <p className="text-xs text-[#6B5B51] leading-relaxed">
                    {reward.description}
                  </p>
                  <p className="text-[10px] text-[#8C7A6B]">{reward.validNote}</p>
                </div>

                <button
                  type="button"
                  disabled={redeemingId === reward.id || Boolean(user && !canAfford)}
                  onClick={() => void handleRedeem(reward)}
                  className={`w-full min-h-[38px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    !user
                      ? 'bg-orange-600 text-white hover:bg-orange-700'
                      : canAfford
                      ? 'bg-orange-600 text-white hover:bg-orange-700'
                      : 'bg-[#EFE3D5] text-[#8C7A6B] cursor-not-allowed'
                  }`}
                >
                  {redeemingId === reward.id
                    ? 'Menukar...'
                    : !user
                    ? 'Masuk untuk Tukar'
                    : canAfford
                    ? `Tukar ${reward.xpCost} XP`
                    : `Butuh ${reward.xpCost - myAvailableXp} XP lagi`}
                </button>
              </div>
            );
          })}
        </div>

        {/* My Active Vouchers */}
        {user && myRedemptions.length > 0 && (
          <div className="pt-4 border-t border-[#F3E9DD] space-y-3">
            <h4 className="font-display text-sm font-bold text-[#1E1611] flex items-center gap-1.5">
              <Ticket className="w-4 h-4 text-orange-600" />
              Voucer Saya ({myRedemptions.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {myRedemptions.map((v) => (
                <div
                  key={v.id}
                  className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                    v.status === 'aktif'
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-neutral-50 border-neutral-200 opacity-75'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1E1611] truncate">
                      {v.rewardTitle}
                    </p>
                    <p className="text-[11px] text-[#6B5B51] truncate">{v.partnerLabel}</p>
                    <p className="font-mono text-xs font-extrabold text-orange-800 mt-1">
                      {v.couponCode}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(v.couponCode)}
                      className="px-2.5 py-1 rounded-lg border border-[#EADFD3] bg-white text-[11px] font-medium text-[#1E1611] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {copiedCode === v.couponCode ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          Disalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Salin
                        </>
                      )}
                    </button>
                    {v.status === 'aktif' ? (
                      <button
                        type="button"
                        onClick={() => void markRedemptionUsed(v.id)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer hover:bg-emerald-700"
                      >
                        Pakai
                      </button>
                    ) : (
                      <span className="text-[10px] text-center font-medium text-[#6B5B51]">
                        Terpakai
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
