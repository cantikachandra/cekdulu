import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, User, X } from 'lucide-react';
import { mapFirebaseAuthError, useAuth } from '../contexts/AuthContext';

export function AuthModal() {
  const {
    authModalOpen,
    closeAuthModal,
    signInWithEmail,
    registerWithEmail,
    signInWithGoogle,
    authBusy,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!authModalOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim() || password.length < 6) {
      setErrorMsg('Masukkan email yang valid dan password minimal 6 karakter.');
      return;
    }

    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(name, email, password);
      }
      setPassword('');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    }
  }

  async function handleGoogleLogin() {
    setErrorMsg('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1E1611]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Masuk atau daftar akun CekDulu"
    >
      <div className="w-full max-w-md bg-white border border-[#EADFD3] rounded-3xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 bg-[#FFFBF5] border-b border-[#EADFD3] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/6138706429175600273_c514d000.jpg"
              alt="Logo CekDulu"
              className="w-9 h-9 rounded-xl object-cover bg-black ring-1 ring-black/10 shrink-0"
            />
            <div>
              <p className="font-display text-lg font-extrabold text-orange-600 leading-tight">
                CekDulu
              </p>
              <p className="text-xs text-[#6B5B51]">
                {mode === 'login'
                  ? 'Masuk dengan Email & Password'
                  : 'Daftar Akun Baru CekDulu'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Tutup jendela login"
            className="w-9 h-9 rounded-xl border border-[#EADFD3] bg-white text-[#574B43] hover:text-[#1E1611] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7EFE5] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#1E1611] shadow-xs'
                  : 'text-[#574B43] hover:text-[#1E1611]'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#1E1611] shadow-xs'
                  : 'text-[#574B43] hover:text-[#1E1611]'
              }`}
            >
              Daftar Akun
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#574B43] mb-1">
                  Nama Lengkap / Nama Kedai
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#8C7A6B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Raka UB atau Kopi Senja"
                    className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm text-[#1E1611] focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Alamat Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8C7A6B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full h-11 pl-10 pr-3 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm text-[#1E1611] focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#574B43] mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8C7A6B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#FFFBF5] border border-[#EADFD3] text-sm text-[#1E1611] focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8C7A6B] hover:text-[#1E1611] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full min-h-[44px] rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {authBusy
                ? 'Memproses...'
                : mode === 'login'
                ? 'Masuk dengan Email'
                : 'Daftar & Masuk'}
            </button>
          </form>

          <div className="flex items-center gap-3 text-[11px] text-[#8C7A6B]">
            <div className="flex-1 h-px bg-[#EADFD3]" />
            <span>atau</span>
            <div className="flex-1 h-px bg-[#EADFD3]" />
          </div>

          <button
            type="button"
            disabled={authBusy}
            onClick={() => void handleGoogleLogin()}
            className="w-full min-h-[42px] rounded-xl border border-[#EADFD3] bg-white text-xs font-semibold text-[#1E1611] hover:bg-[#FFFBF5] hover:border-orange-300 transition-colors disabled:opacity-60 cursor-pointer"
          >
            Lanjutkan dengan Akun Google
          </button>
        </div>
      </div>
    </div>
  );
}
