import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  aggregateQuickCrowd,
  CAMPUS_OPTIONS,
  computeBadges,
  computeConsecutiveDaysStreak,
  CONTRIBUTION_XP,
  generateCouponCode,
  getLevelInfo,
  getLocalDateKey,
  type AggregatedCrowdStatus,
  type LevelInfo,
} from '../lib/gamification';
import type {
  BadgeStatus,
  CampusName,
  CommunityContribution,
  ContributionType,
  LeaderboardEntry,
  MushollaStatusReport,
  OpenStatusReport,
  OutletStatusReport,
  PriceChangeStatus,
  QuickCrowdOption,
  RewardItem,
  RewardRedemption,
  WifiStatusReport,
} from '../types/cekdulu';
import { useAuth } from './AuthContext';

export interface SubmitContributionInput {
  placeId: string;
  placeName: string;
  type: ContributionType;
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
}

export interface SubmitContributionResult {
  xpEarned: number;
  newlyUnlockedBadges: BadgeStatus[];
}

interface GamificationContextValue {
  contributions: CommunityContribution[];
  leaderboard: LeaderboardEntry[];
  myRedemptions: RewardRedemption[];
  myContributions: CommunityContribution[];
  myCampus: CampusName;
  setMyCampus: (campus: CampusName) => Promise<void>;
  myTotalXp: number;
  mySpentXp: number;
  myAvailableXp: number;
  myLevel: LevelInfo;
  myStreak: number;
  myBadges: BadgeStatus[];
  loading: boolean;
  refreshCommunity: () => Promise<void>;
  getPlaceCrowdAggregation: (placeId: string) => AggregatedCrowdStatus | null;
  getPlaceContributions: (placeId: string) => CommunityContribution[];
  submitContribution: (
    input: SubmitContributionInput
  ) => Promise<SubmitContributionResult>;
  redeemReward: (reward: RewardItem) => Promise<RewardRedemption>;
  markRedemptionUsed: (redemptionId: string) => Promise<void>;
}

const GamificationContext = createContext<GamificationContextValue | null>(null);

const CAMPUS_STORAGE_KEY = 'cekdulu_user_campus';

function parseContributionDoc(id: string, data: Record<string, unknown>): CommunityContribution {
  const ts = data.createdAt as { toMillis?: () => number } | undefined;
  const createdAtMs = ts?.toMillis ? ts.toMillis() : Date.now();
  const rawCampus = String(data.authorCampus || 'Lainnya') as CampusName;
  const authorCampus: CampusName = CAMPUS_OPTIONS.includes(rawCampus)
    ? rawCampus
    : 'Lainnya';

  return {
    id,
    placeId: String(data.placeId || ''),
    placeName: String(data.placeName || 'Tempat'),
    authorId: String(data.authorId || ''),
    authorName: String(data.authorName || 'Mahasiswa'),
    authorCampus,
    type: (data.type as ContributionType) || 'crowd_check',
    xpAwarded: Number(data.xpAwarded || 10),
    quickCrowd: data.quickCrowd as QuickCrowdOption | undefined,
    menuItemName: typeof data.menuItemName === 'string' ? data.menuItemName : undefined,
    priceChange: data.priceChange as PriceChangeStatus | undefined,
    reportedPrice:
      typeof data.reportedPrice === 'number' ? data.reportedPrice : undefined,
    photoDataUrl:
      typeof data.photoDataUrl === 'string' ? data.photoDataUrl : undefined,
    statusUpdate: data.statusUpdate as OpenStatusReport | undefined,
    locationVerified:
      typeof data.locationVerified === 'boolean' ? data.locationVerified : undefined,
    wifiStatus: data.wifiStatus as WifiStatusReport | undefined,
    outletStatus: data.outletStatus as OutletStatusReport | undefined,
    mushollaStatus: data.mushollaStatus as MushollaStatusReport | undefined,
    note: typeof data.note === 'string' ? data.note : undefined,
    createdAtMs,
    createdHour:
      typeof data.createdHour === 'number'
        ? data.createdHour
        : new Date(createdAtMs).getHours(),
    createdDateKey:
      typeof data.createdDateKey === 'string'
        ? data.createdDateKey
        : getLocalDateKey(createdAtMs),
  };
}

function readStoredCampus(): CampusName {
  try {
    const raw = window.localStorage.getItem(CAMPUS_STORAGE_KEY) as CampusName | null;
    if (raw && CAMPUS_OPTIONS.includes(raw)) return raw;
  } catch {
    // Ignore storage read failures
  }
  return 'UB';
}

export function GamificationProvider({ children }: { children: React.ReactNode }) {
  const { user, profile } = useAuth();
  const [contributions, setContributions] = useState<CommunityContribution[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myRedemptions, setMyRedemptions] = useState<RewardRedemption[]>([]);
  const [myCampus, setMyCampusState] = useState<CampusName>(() => readStoredCampus());
  const [loading, setLoading] = useState(false);

  const refreshCommunity = useCallback(async () => {
    setLoading(true);
    try {
      const [contribSnap, lbSnap] = await Promise.allSettled([
        getDocs(query(collection(db, 'contributions'), limit(250))),
        getDocs(query(collection(db, 'leaderboard'), limit(100))),
      ]);

      if (contribSnap.status === 'fulfilled') {
        const list = contribSnap.value.docs
          .map((d) => parseContributionDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setContributions(list);
      }

      if (lbSnap.status === 'fulfilled') {
        const list = lbSnap.value.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const rawCampus = String(data.campus || 'Lainnya') as CampusName;
          return {
            uid: String(data.uid || d.id),
            displayName: String(data.displayName || 'Mahasiswa'),
            campus: CAMPUS_OPTIONS.includes(rawCampus) ? rawCampus : 'Lainnya',
            totalXp: Number(data.totalXp || 0),
            spentXp: Number(data.spentXp || 0),
            contributionCount: Number(data.contributionCount || 0),
            distinctPlaceCount: Number(data.distinctPlaceCount || 0),
          } satisfies LeaderboardEntry;
        });
        setLeaderboard(list);
      }
    } catch (err) {
      console.warn('Tidak dapat memuat data komunitas:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshMyRedemptions = useCallback(async () => {
    if (!user) {
      setMyRedemptions([]);
      return;
    }
    try {
      const snap = await getDocs(
        query(
          collection(db, 'redemptions'),
          where('userId', '==', user.uid),
          limit(50)
        )
      );
      const list = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const ts = data.createdAt as { toMillis?: () => number } | undefined;
          return {
            id: d.id,
            userId: String(data.userId || user.uid),
            rewardId: String(data.rewardId || ''),
            rewardTitle: String(data.rewardTitle || ''),
            partnerLabel: String(data.partnerLabel || ''),
            xpCost: Number(data.xpCost || 0),
            couponCode: String(data.couponCode || ''),
            status: (data.status as 'aktif' | 'terpakai') || 'aktif',
            createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
          } satisfies RewardRedemption;
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      setMyRedemptions(list);
    } catch (err) {
      console.warn('Tidak dapat memuat daftar voucer:', err);
    }
  }, [user]);

  useEffect(() => {
    void refreshCommunity();
  }, [refreshCommunity]);

  useEffect(() => {
    void refreshMyRedemptions();
  }, [refreshMyRedemptions]);

  // Sync preferred campus from user's leaderboard profile when available
  useEffect(() => {
    if (!user) return;
    const found = leaderboard.find((l) => l.uid === user.uid);
    if (found && CAMPUS_OPTIONS.includes(found.campus)) {
      setMyCampusState(found.campus);
      try {
        window.localStorage.setItem(CAMPUS_STORAGE_KEY, found.campus);
      } catch {
        // Ignore storage failures
      }
    }
  }, [user, leaderboard]);

  const myContributions = useMemo(() => {
    if (!user) return [];
    return contributions.filter((c) => c.authorId === user.uid);
  }, [contributions, user]);

  const myLeaderboardEntry = useMemo(() => {
    if (!user) return null;
    return leaderboard.find((l) => l.uid === user.uid) || null;
  }, [leaderboard, user]);

  const myTotalXp = useMemo(() => {
    const fromContribs = myContributions.reduce((sum, c) => sum + c.xpAwarded, 0);
    return Math.max(fromContribs, myLeaderboardEntry?.totalXp || 0);
  }, [myContributions, myLeaderboardEntry]);

  const mySpentXp = useMemo(() => {
    const fromRedemptions = myRedemptions.reduce((sum, r) => sum + r.xpCost, 0);
    return Math.min(myTotalXp, Math.max(fromRedemptions, myLeaderboardEntry?.spentXp || 0));
  }, [myRedemptions, myLeaderboardEntry, myTotalXp]);

  const myAvailableXp = Math.max(0, myTotalXp - mySpentXp);
  const myLevel = useMemo(() => getLevelInfo(myTotalXp), [myTotalXp]);
  const myBadges = useMemo(() => computeBadges(myContributions), [myContributions]);
  const myStreak = useMemo(
    () =>
      computeConsecutiveDaysStreak(
        myContributions
          .filter((c) => c.type === 'crowd_check')
          .map((c) => c.createdDateKey || getLocalDateKey(c.createdAtMs))
      ),
    [myContributions]
  );

  const syncLeaderboardDoc = useCallback(
    async (
      nextCampus: CampusName,
      nextContribs: CommunityContribution[],
      nextSpentXp: number
    ) => {
      if (!user) return;
      const displayName = (
        profile?.displayName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Mahasiswa'
      ).slice(0, 80);
      const totalXp = nextContribs.reduce((sum, c) => sum + c.xpAwarded, 0);
      const safeSpent = Math.max(0, Math.min(totalXp, nextSpentXp));
      const distinctPlaceCount = new Set(nextContribs.map((c) => c.placeId)).size;

      const entryData = {
        uid: user.uid,
        displayName,
        campus: nextCampus,
        totalXp,
        spentXp: safeSpent,
        contributionCount: nextContribs.length,
        distinctPlaceCount,
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'leaderboard', user.uid), entryData);
      setLeaderboard((prev) => {
        const nextEntry: LeaderboardEntry = {
          uid: user.uid,
          displayName,
          campus: nextCampus,
          totalXp,
          spentXp: safeSpent,
          contributionCount: nextContribs.length,
          distinctPlaceCount,
        };
        const exists = prev.some((p) => p.uid === user.uid);
        return exists
          ? prev.map((p) => (p.uid === user.uid ? nextEntry : p))
          : [...prev, nextEntry];
      });
    },
    [user, profile]
  );

  const setMyCampus = useCallback(
    async (campus: CampusName) => {
      setMyCampusState(campus);
      try {
        window.localStorage.setItem(CAMPUS_STORAGE_KEY, campus);
      } catch {
        // Ignore storage errors
      }
      if (!user) return;
      try {
        await syncLeaderboardDoc(campus, myContributions, mySpentXp);
      } catch (err) {
        console.warn('Tidak dapat memperbarui kampus pada leaderboard:', err);
      }
    },
    [user, myContributions, mySpentXp, syncLeaderboardDoc]
  );

  const submitContribution = useCallback(
    async (input: SubmitContributionInput): Promise<SubmitContributionResult> => {
      if (!user) {
        throw new Error('Silakan masuk terlebih dahulu untuk berkontribusi.');
      }

      const nowMs = Date.now();
      const createdHour = new Date(nowMs).getHours();
      const createdDateKey = getLocalDateKey(nowMs);
      const xpAwarded = CONTRIBUTION_XP[input.type];
      const authorName = (
        profile?.displayName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Mahasiswa'
      ).slice(0, 80);

      // Clean placeId so Firestore isValidId matches ^[a-zA-Z0-9_\-]+$
      const safePlaceId =
        input.placeId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'place';

      const payload: Record<string, unknown> = {
        placeId: safePlaceId,
        placeName: input.placeName.trim().slice(0, 120) || 'Tempat',
        authorId: user.uid,
        authorName,
        authorCampus: myCampus,
        type: input.type,
        xpAwarded,
        createdHour,
        createdDateKey,
        createdAt: serverTimestamp(),
      };

      if (input.quickCrowd) payload.quickCrowd = input.quickCrowd;
      if (input.menuItemName?.trim()) {
        payload.menuItemName = input.menuItemName.trim().slice(0, 100);
      }
      if (input.priceChange) payload.priceChange = input.priceChange;
      if (
        typeof input.reportedPrice === 'number' &&
        Number.isFinite(input.reportedPrice) &&
        input.reportedPrice >= 500
      ) {
        payload.reportedPrice = Math.min(2000000, Math.round(input.reportedPrice));
      }
      if (input.photoDataUrl) payload.photoDataUrl = input.photoDataUrl;
      if (input.statusUpdate) payload.statusUpdate = input.statusUpdate;
      if (typeof input.locationVerified === 'boolean') {
        payload.locationVerified = input.locationVerified;
      }
      if (input.wifiStatus) payload.wifiStatus = input.wifiStatus;
      if (input.outletStatus) payload.outletStatus = input.outletStatus;
      if (input.mushollaStatus) payload.mushollaStatus = input.mushollaStatus;
      if (input.note?.trim()) payload.note = input.note.trim().slice(0, 300);

      const previousBadges = computeBadges(myContributions);
      const docRef = await addDoc(collection(db, 'contributions'), payload);

      const optimistic = parseContributionDoc(docRef.id, {
        ...payload,
        createdAt: { toMillis: () => nowMs },
      });

      const nextAll = [optimistic, ...contributions];
      const nextMine = [optimistic, ...myContributions];
      setContributions(nextAll);

      const nextBadges = computeBadges(nextMine);
      const newlyUnlockedBadges = nextBadges.filter(
        (b, i) => b.unlocked && !previousBadges[i]?.unlocked
      );

      try {
        await syncLeaderboardDoc(myCampus, nextMine, mySpentXp);
      } catch (err) {
        console.warn('Sinkronisasi poin leaderboard ditunda:', err);
      }

      return { xpEarned: xpAwarded, newlyUnlockedBadges };
    },
    [user, profile, myCampus, contributions, myContributions, mySpentXp, syncLeaderboardDoc]
  );

  const redeemReward = useCallback(
    async (reward: RewardItem): Promise<RewardRedemption> => {
      if (!user) {
        throw new Error('Silakan masuk terlebih dahulu untuk menukar poin.');
      }
      if (myAvailableXp < reward.xpCost) {
        throw new Error('XP tersedia belum mencukupi untuk menukar voucer ini.');
      }

      const couponCode = generateCouponCode(reward.id);
      const docRef = await addDoc(collection(db, 'redemptions'), {
        userId: user.uid,
        rewardId: reward.id,
        rewardTitle: reward.title.slice(0, 100),
        partnerLabel: reward.partnerLabel.slice(0, 100),
        xpCost: reward.xpCost,
        couponCode,
        status: 'aktif',
        createdAt: serverTimestamp(),
      });

      const created: RewardRedemption = {
        id: docRef.id,
        userId: user.uid,
        rewardId: reward.id,
        rewardTitle: reward.title,
        partnerLabel: reward.partnerLabel,
        xpCost: reward.xpCost,
        couponCode,
        status: 'aktif',
        createdAtMs: Date.now(),
      };
      setMyRedemptions((prev) => [created, ...prev]);

      try {
        await syncLeaderboardDoc(myCampus, myContributions, mySpentXp + reward.xpCost);
      } catch (err) {
        console.warn('Sinkronisasi XP terpakai ditunda:', err);
      }

      return created;
    },
    [user, myAvailableXp, myCampus, myContributions, mySpentXp, syncLeaderboardDoc]
  );

  const markRedemptionUsed = useCallback(
    async (redemptionId: string) => {
      if (!user) return;
      await updateDoc(doc(db, 'redemptions', redemptionId), { status: 'terpakai' });
      setMyRedemptions((prev) =>
        prev.map((r) => (r.id === redemptionId ? { ...r, status: 'terpakai' } : r))
      );
    },
    [user]
  );

  const getPlaceCrowdAggregation = useCallback(
    (placeId: string): AggregatedCrowdStatus | null => {
      const safePlaceId = placeId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'place';
      return aggregateQuickCrowd(contributions, safePlaceId);
    },
    [contributions]
  );

  const getPlaceContributions = useCallback(
    (placeId: string): CommunityContribution[] => {
      const safePlaceId = placeId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'place';
      return contributions.filter((c) => c.placeId === safePlaceId);
    },
    [contributions]
  );

  const value = useMemo<GamificationContextValue>(
    () => ({
      contributions,
      leaderboard,
      myRedemptions,
      myContributions,
      myCampus,
      setMyCampus,
      myTotalXp,
      mySpentXp,
      myAvailableXp,
      myLevel,
      myStreak,
      myBadges,
      loading,
      refreshCommunity,
      getPlaceCrowdAggregation,
      getPlaceContributions,
      submitContribution,
      redeemReward,
      markRedemptionUsed,
    }),
    [
      contributions,
      leaderboard,
      myRedemptions,
      myContributions,
      myCampus,
      setMyCampus,
      myTotalXp,
      mySpentXp,
      myAvailableXp,
      myLevel,
      myStreak,
      myBadges,
      loading,
      refreshCommunity,
      getPlaceCrowdAggregation,
      getPlaceContributions,
      submitContribution,
      redeemReward,
      markRedemptionUsed,
    ]
  );

  return (
    <GamificationContext.Provider value={value}>
      {children}
    </GamificationContext.Provider>
  );
}

export function useGamification(): GamificationContextValue {
  const ctx = useContext(GamificationContext);
  if (!ctx) {
    throw new Error('useGamification must be used within GamificationProvider');
  }
  return ctx;
}
