import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import type { UserProfile, WorkspaceMode } from '../types/cekdulu';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  profile: UserProfile | null;
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => Promise<void>;
  favoriteIds: string[];
  toggleFavorite: (placeId: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  authBusy: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workspaceMode, setWorkspaceModeState] = useState<WorkspaceMode>('mahasiswa');
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [authBusy, setAuthBusy] = useState(false);

  const loadUserContext = useCallback(async (currentUser: User) => {
    const userPath = `users/${currentUser.uid}`;
    try {
      const userRef = doc(db, 'users', currentUser.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data() as UserProfile;
        setProfile(data);
        if (data.preferredMode === 'mahasiswa' || data.preferredMode === 'pemilik') {
          setWorkspaceModeState(data.preferredMode);
        }
      } else {
        const displayName = (currentUser.displayName || 'Pengguna CekDulu').slice(0, 80);
        const newProfile: UserProfile = {
          uid: currentUser.uid,
          displayName,
          preferredMode: 'mahasiswa',
          campusPreference: 'Malang & Surabaya',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, newProfile);
        setProfile(newProfile);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, userPath);
    }

    const favPath = `users/${currentUser.uid}/favorites`;
    try {
      const favSnap = await getDocs(collection(db, 'users', currentUser.uid, 'favorites'));
      setFavoriteIds(favSnap.docs.map((d) => d.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, favPath);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        void loadUserContext(currentUser);
      } else {
        setProfile(null);
        setFavoriteIds([]);
      }
    });
    return unsubscribe;
  }, [loadUserContext]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setWorkspaceModeState('mahasiswa');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const setWorkspaceMode = useCallback(
    async (mode: WorkspaceMode) => {
      setWorkspaceModeState(mode);
      if (!user) return;
      const userRef = doc(db, 'users', user.uid);
      try {
        await updateDoc(userRef, {
          preferredMode: mode,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user]
  );

  const toggleFavorite = useCallback(
    async (placeId: string) => {
      if (!user) return;
      const isFav = favoriteIds.includes(placeId);
      const favDocRef = doc(db, 'users', user.uid, 'favorites', placeId);
      const path = `users/${user.uid}/favorites/${placeId}`;
      try {
        if (isFav) {
          await deleteDoc(favDocRef);
          setFavoriteIds((prev) => prev.filter((id) => id !== placeId));
        } else {
          await setDoc(favDocRef, {
            placeId,
            createdAt: serverTimestamp(),
          });
          setFavoriteIds((prev) => [...prev, placeId]);
        }
      } catch (err) {
        handleFirestoreError(err, isFav ? OperationType.DELETE : OperationType.CREATE, path);
      }
    },
    [user, favoriteIds]
  );

  // Keep reference to limit so bundle doesn't drop bounded query support
  void limit;

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        profile,
        workspaceMode,
        setWorkspaceMode,
        favoriteIds,
        toggleFavorite,
        signInWithGoogle,
        logout,
        authBusy,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
