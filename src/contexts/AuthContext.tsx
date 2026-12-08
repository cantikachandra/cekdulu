import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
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
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  authBusy: boolean;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau password tidak sesuai. Silakan periksa kembali atau daftar akun baru.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk dengan email & password Anda.';
    case 'auth/weak-password':
      return 'Password terlalu lemah. Gunakan minimal 6 karakter.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/operation-not-allowed':
      return 'Login Email/Password belum diaktifkan di Firebase Console (Authentication → Sign-in method → Email/Password).';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan login. Silakan tunggu beberapa saat lalu coba lagi.';
    case 'auth/popup-closed-by-user':
      return 'Jendela login Google ditutup sebelum selesai.';
    default:
      return err instanceof Error ? err.message : 'Gagal melakukan autentikasi.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workspaceMode, setWorkspaceModeState] = useState<WorkspaceMode>('mahasiswa');
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [authBusy, setAuthBusy] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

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
        const fallbackName =
          currentUser.displayName ||
          currentUser.email?.split('@')[0] ||
          'Pengguna CekDulu';
        const displayName = fallbackName.slice(0, 80);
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
        setAuthModalOpen(false);
        void loadUserContext(currentUser);
      } else {
        setProfile(null);
        setFavoriteIds([]);
      }
    });
    return unsubscribe;
  }, [loadUserContext]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setAuthModalOpen(false);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const registerWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      setAuthBusy(true);
      try {
        const cleanName = name.trim().slice(0, 80) || email.split('@')[0] || 'Pengguna CekDulu';
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: cleanName });
        const userRef = doc(db, 'users', cred.user.uid);
        await setDoc(userRef, {
          uid: cred.user.uid,
          displayName: cleanName,
          preferredMode: 'mahasiswa',
          campusPreference: 'Malang & Surabaya',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfile({
          uid: cred.user.uid,
          displayName: cleanName,
          preferredMode: 'mahasiswa',
          campusPreference: 'Malang & Surabaya',
        });
        setAuthModalOpen(false);
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setAuthModalOpen(false);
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
        signInWithEmail,
        registerWithEmail,
        signInWithGoogle,
        logout,
        authBusy,
        authModalOpen,
        openAuthModal: () => setAuthModalOpen(true),
        closeAuthModal: () => setAuthModalOpen(false),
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
