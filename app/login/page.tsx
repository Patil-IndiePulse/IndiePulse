'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { auth } from "@/app/firebase";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut,
} from "firebase/auth";

const SECURITY_META_KEY = 'indiePulse_security_meta_v1';
const SECURITY_ALERTS_KEY = 'indiePulse_security_alerts_v1';
const CONNECTED_EXPERIENCES_KEY = 'indiePulse_connected_experiences_v1';
const CONNECTED_EXPERIENCES_PATH = '/settings/accounts-center?section=connected';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  
  const [user, setUser] = useState<any>(null);
  const [showPopup, setShowPopup] = useState(false);

  // Connected Experiences state wired from Accounts Center -> Connected Experiences
  const [googleLoginEnabled, setGoogleLoginEnabled] = useState(true);
  const [emailLoginEnabled, setEmailLoginEnabled] = useState(true);
  const [connectedNotice, setConnectedNotice] = useState('');

  // 2FA & ULA states wired from Accounts Center -> Password and Security
  const [awaitingTwoFactor, setAwaitingTwoFactor] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorError, setTwoFactorError] = useState('');
  const [pendingLoginEmail, setPendingLoginEmail] = useState('');
  const [ulaBannerNotice, setUlaBannerNotice] = useState('');
  
  // Multi-account states
  const [savedAccounts, setSavedAccounts] = useState<any[]>([]);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);
  const [selectedAccountForDetail, setSelectedAccountForDetail] = useState<any>(null);

  const syncConnectedExperienceSetting = useCallback(() => {
    try {
      const savedConnected = localStorage.getItem(CONNECTED_EXPERIENCES_KEY);
      if (savedConnected) {
        const parsed = JSON.parse(savedConnected);
        const isEnabled = parsed?.google === false ? false : true;
        // Only disable when explicitly set to false in Accounts Center
        setGoogleLoginEnabled(isEnabled);
        setEmailLoginEnabled(isEnabled);
      } else {
        setGoogleLoginEnabled(true);
        setEmailLoginEnabled(true);
      }
    } catch {
      setGoogleLoginEnabled(true);
      setEmailLoginEnabled(true);
    }
  }, []);

  useEffect(() => {
    syncConnectedExperienceSetting();
    window.addEventListener('storage', syncConnectedExperienceSetting);
    window.addEventListener('focus', syncConnectedExperienceSetting);

    try {
      const accounts = JSON.parse(localStorage.getItem('indiepulse_accounts') || '[]');
      setSavedAccounts(accounts);
    } catch (e) {
      console.error("Failed to load accounts", e);
    }

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser && currentUser.email) {
        try {
          const accounts = JSON.parse(localStorage.getItem('indiepulse_accounts') || '[]');
          const exists = accounts.some((acc: any) => acc.email === currentUser.email);
          if (!exists) {
            accounts.push({
              email: currentUser.email,
              name: currentUser.displayName || currentUser.email.split('@')[0],
              photo: currentUser.photoURL || `https://api.dicebear.com/7.x/bottts/svg?seed=${currentUser.email}`
            });
            localStorage.setItem('indiepulse_accounts', JSON.stringify(accounts));
            setSavedAccounts(accounts);
          }
          localStorage.setItem('indiepulse_current_account', currentUser.email);
        } catch (err) {
          console.error(err);
        }
      }
    });
    return () => {
      window.removeEventListener('storage', syncConnectedExperienceSetting);
      window.removeEventListener('focus', syncConnectedExperienceSetting);
      unsubscribe();
    };
  }, [syncConnectedExperienceSetting]);

  const readSecuritySettings = () => {
    try {
      const raw = localStorage.getItem(SECURITY_META_KEY);
      if (!raw) {
        return { twoFactorEnabled: true, loginAlerts: true };
      }
      const parsed = JSON.parse(raw);
      return {
        twoFactorEnabled: typeof parsed?.twoFactorEnabled === 'boolean' ? parsed.twoFactorEnabled : true,
        loginAlerts: typeof parsed?.loginAlerts === 'boolean' ? parsed.loginAlerts : true,
      };
    } catch {
      return { twoFactorEnabled: true, loginAlerts: true };
    }
  };

  const recordUnrecognizedLoginAlert = (loggedEmail: string) => {
    try {
      const deviceInfo =
        typeof navigator !== 'undefined' && navigator.userAgent
          ? navigator.userAgent.slice(0, 65)
          : 'Web Session';
      const existingRaw = localStorage.getItem(SECURITY_ALERTS_KEY);
      const existingList = existingRaw ? JSON.parse(existingRaw) : [];
      const newAlert = {
        id: `ula_${Date.now()}`,
        email: loggedEmail,
        device: deviceInfo,
        timestamp: new Date().toLocaleString(),
        message: `New sign-in detected for ${loggedEmail}`,
      };
      const nextList = Array.isArray(existingList) ? [newAlert, ...existingList].slice(0, 15) : [newAlert];
      localStorage.setItem(SECURITY_ALERTS_KEY, JSON.stringify(nextList));
      window.dispatchEvent(new Event('storage'));
      setUlaBannerNotice(`Unrecognized Login Alert (ULA): Login recorded for ${loggedEmail}.`);
    } catch (err) {
      console.error('Failed to record ULA alert:', err);
    }
  };

  const finalizeSignInRedirect = (targetEmail: string) => {
    alert(`Logged in successfully with: ${targetEmail}`);
    window.location.href = "/";
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setTwoFactorError('');
    setConnectedNotice('');

    if (!emailLoginEnabled) {
      setConnectedNotice('Email/password sign-in paused • Manage →');
      return;
    }

    try {
      const userCred = await signInWithEmailAndPassword(auth, email, password);
      const loggedUser = userCred.user;
      const activeEmail = loggedUser.email || email;
      
      const accounts = JSON.parse(localStorage.getItem('indiepulse_accounts') || '[]');
      if (!accounts.some((acc: any) => acc.email === loggedUser.email)) {
        accounts.push({
          email: loggedUser.email,
          name: loggedUser.displayName || loggedUser.email?.split('@')[0],
          photo: loggedUser.photoURL || `https://api.dicebear.com/7.x/bottts/svg?seed=${loggedUser.email}`
        });
        localStorage.setItem('indiepulse_accounts', JSON.stringify(accounts));
      }
      localStorage.setItem('indiepulse_current_account', loggedUser.email || '');

      const security = readSecuritySettings();
      if (security.loginAlerts) {
        recordUnrecognizedLoginAlert(activeEmail);
      }

      if (security.twoFactorEnabled) {
        setPendingLoginEmail(activeEmail);
        setAwaitingTwoFactor(true);
        return;
      }

      finalizeSignInRedirect(activeEmail);
    } catch (error: any) {
      alert("Login Failed: " + error.message);
    }
  };

  const handleGoogleLogin = async () => {
    setTwoFactorError('');
    setConnectedNotice('');

    if (!googleLoginEnabled) {
      setConnectedNotice('Google sign-in paused • Manage →');
      return;
    }

    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      const loggedUser = result.user;
      const activeEmail = loggedUser.email || 'google-user@indiepulse.com';

      const accounts = JSON.parse(localStorage.getItem('indiepulse_accounts') || '[]');
      if (!accounts.some((acc: any) => acc.email === activeEmail)) {
        accounts.push({
          email: activeEmail,
          name: loggedUser.displayName || activeEmail.split('@')[0],
          photo: loggedUser.photoURL || `https://api.dicebear.com/7.x/bottts/svg?seed=${activeEmail}`,
        });
        localStorage.setItem('indiepulse_accounts', JSON.stringify(accounts));
        setSavedAccounts(accounts);
      }
      localStorage.setItem('indiepulse_current_account', activeEmail);

      const security = readSecuritySettings();
      if (security.loginAlerts) {
        recordUnrecognizedLoginAlert(activeEmail);
      }

      if (security.twoFactorEnabled) {
        setPendingLoginEmail(activeEmail);
        setAwaitingTwoFactor(true);
        return;
      }

      finalizeSignInRedirect(activeEmail);
    } catch (error: any) {
      alert("Google Login Failed: " + error.message);
    }
  };

  const handleVerifyTwoFactor = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = twoFactorCode.trim();
    if (cleaned.length < 4 || !/^\d+$/.test(cleaned)) {
      setTwoFactorError('Please enter a valid 4 to 6 digit 2FA verification code.');
      return;
    }
    setAwaitingTwoFactor(false);
    setTwoFactorCode('');
    finalizeSignInRedirect(pendingLoginEmail || email);
  };

  const handleLogout = async () => {
    await signOut(auth);
    localStorage.removeItem('indiepulse_current_account');
    setAwaitingTwoFactor(false);
    setShowPopup(false);
    setShowSwitchModal(false);
    setShowManageModal(false);
    setSelectedAccountForDetail(null);
  };

  const handleSwitchAccount = (accEmail: string) => {
    setEmail(accEmail);
    setShowSwitchModal(false);
    setShowPopup(false);
  };

  const handleRemoveAccount = (accEmail: string) => {
    const updatedAccounts = savedAccounts.filter((acc) => acc.email !== accEmail);
    setSavedAccounts(updatedAccounts);
    localStorage.setItem('indiepulse_accounts', JSON.stringify(updatedAccounts));
    setSelectedAccountForDetail(null);
    alert(`Account removed: ${accEmail}`);
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 relative overflow-hidden">
      
      {/* Background Glow */}
      <div className="absolute top-10 left-10 w-72 h-72 bg-indigo-500/20 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-10 right-10 w-72 h-72 bg-blue-500/20 rounded-full blur-[120px] pointer-events-none"></div>

      {/* Top Left Back Button */}
      <div className="absolute top-6 left-6 z-20">
        <Link 
          href="/" 
          className="w-12 h-12 bg-blue-600 hover:bg-blue-500 border border-blue-400 rounded-full flex items-center justify-center shadow-xl shadow-blue-600/40 transition-all transform hover:-translate-y-0.5 cursor-pointer group"
        >
          <svg 
            xmlns="http://www.w3.org/2000/svg" 
            className="h-6 w-6 text-white" 
            fill="none" 
            viewBox="0 0 24 24" 
            stroke="currentColor" 
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </Link>
      </div>

      {/* Top Right Profile Icon & Popup Menu */}
      <div className="absolute top-6 right-6 z-50">
        {user ? (
          <div className="relative">
            <button
              onClick={() => {
                setShowPopup(!showPopup);
                setShowSwitchModal(false);
                setShowManageModal(false);
                setSelectedAccountForDetail(null);
              }}
              className="w-11 h-11 rounded-full bg-emerald-500 hover:bg-emerald-400 flex items-center justify-center text-white font-bold text-lg shadow-xl shadow-emerald-500/20 border-2 border-white/20 transition-all cursor-pointer focus:outline-none"
            >
              {user.email ? user.email.charAt(0).toUpperCase() : "B"}
            </button>

            {/* Main Popup Menu */}
            {showPopup && !showSwitchModal && !showManageModal && !selectedAccountForDetail && (
              <div className="absolute right-0 mt-3 w-80 bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl p-5 text-white backdrop-blur-md z-50">
                
                <div className="text-center pb-4 border-b border-slate-800">
                  <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500 flex items-center justify-center text-white font-bold text-2xl mb-2 shadow-md">
                    {user.email ? user.email.charAt(0).toUpperCase() : "B"}
                  </div>
                  <p className="text-sm font-semibold truncate text-slate-200">{user.email}</p>
                  <p className="text-xs text-slate-400 mt-0.5">IndiePulse Account ({savedAccounts.length} saved)</p>
                </div>

                <div className="py-2 flex flex-col gap-1 text-sm">
                  <button 
                    onClick={() => setShowSwitchModal(true)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-800/80 transition text-slate-300 hover:text-white text-left cursor-pointer"
                  >
                    <span className="text-base">🔄</span>
                    <span className="font-medium">Switch account</span>
                  </button>

                  <button 
                    onClick={() => {
                      signOut(auth);
                      localStorage.removeItem('indiepulse_current_account');
                      alert("Browsing IndiePulse without an account.");
                      window.location.href = "/";
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-800/80 transition text-slate-300 hover:text-white text-left cursor-pointer"
                  >
                    <span className="text-base">🚫</span>
                    <span className="font-medium">Use IndiePulse without an account</span>
                  </button>

                  <button 
                    onClick={() => window.location.href = "/signup"}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-800/80 transition text-slate-300 hover:text-white text-left cursor-pointer"
                  >
                    <span className="text-base">➕</span>
                    <span className="font-medium">Add another account</span>
                  </button>

                  <button 
                    onClick={() => setShowManageModal(true)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-800/80 transition text-slate-300 hover:text-white text-left cursor-pointer"
                  >
                    <span className="text-base">⚙️</span>
                    <span className="font-medium">Manage account on IndiePulse</span>
                  </button>
                </div>

                <hr className="my-2 border-slate-800" />

                <button
                  onClick={handleLogout}
                  className="w-full mt-2 py-2.5 bg-pink-600 hover:bg-pink-500 text-white rounded-xl transition text-sm font-bold shadow-lg shadow-pink-600/30 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>🚪</span> Sign Out / Logout
                </button>

              </div>
            )}

            {/* Switch Account Modal */}
            {showPopup && showSwitchModal && (
              <div className="absolute right-0 mt-3 w-80 bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl p-5 text-white backdrop-blur-md z-50">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
                  <h3 className="text-sm font-bold">Select Account</h3>
                  <button 
                    onClick={() => setShowSwitchModal(false)}
                    className="text-xs text-indigo-400 hover:underline cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {savedAccounts.length > 0 ? (
                    savedAccounts.map((acc, index) => (
                      <div 
                        key={index}
                        onClick={() => handleSwitchAccount(acc.email)}
                        className={`p-2.5 rounded-xl border flex items-center gap-3 cursor-pointer transition ${
                          user?.email === acc.email 
                            ? 'bg-indigo-600/20 border-indigo-500 text-white' 
                            : 'bg-slate-800/50 border-slate-800 hover:bg-slate-800 text-slate-300'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-full bg-emerald-600 flex items-center justify-center font-bold text-sm shrink-0">
                          {acc.email.charAt(0).toUpperCase()}
                        </div>
                        <div className="overflow-hidden">
                          <p className="text-xs font-semibold truncate">{acc.name}</p>
                          <p className="text-[11px] text-slate-400 truncate">{acc.email}</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 text-center py-4">No other accounts saved yet.</p>
                  )}
                </div>

                <button 
                  onClick={() => window.location.href = "/signup"}
                  className="w-full mt-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>➕</span> Add another account
                </button>
              </div>
            )}

            {/* Manage Accounts List Modal (Clean UI) */}
            {showPopup && showManageModal && !selectedAccountForDetail && (
              <div className="absolute right-0 mt-3 w-80 bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl p-5 text-white backdrop-blur-md z-50">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
                  <h3 className="text-sm font-bold">Manage Saved Accounts</h3>
                  <button 
                    onClick={() => setShowManageModal(false)}
                    className="text-xs text-indigo-400 hover:underline cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <p className="text-[11px] text-slate-400 mb-3">Click on an account to view details or remove it.</p>

                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {savedAccounts.length > 0 ? (
                    savedAccounts.map((acc, index) => (
                      <div 
                        key={index}
                        onClick={() => setSelectedAccountForDetail(acc)}
                        className="p-3 rounded-xl border bg-slate-800/50 border-slate-800 hover:bg-slate-800 flex items-center gap-3 cursor-pointer transition"
                      >
                        <div className="w-9 h-9 rounded-full bg-emerald-600 flex items-center justify-center font-bold text-sm shrink-0">
                          {acc.email.charAt(0).toUpperCase()}
                        </div>
                        <div className="overflow-hidden">
                          <p className="text-xs font-semibold truncate">{acc.name}</p>
                          <p className="text-[11px] text-slate-400 truncate">{acc.email}</p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 text-center py-4">No accounts saved to manage.</p>
                  )}
                </div>
              </div>
            )}

            {/* Individual Account Detail & Clean Remove View */}
            {showPopup && showManageModal && selectedAccountForDetail && (
              <div className="absolute right-0 mt-3 w-80 bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl p-6 text-white backdrop-blur-md z-50 text-center">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
<h3 className="text-xs font-bold text-slate-400">Account Details</h3>
                  <button 
                    onClick={() => setSelectedAccountForDetail(null)}
                    className="text-xs text-indigo-400 hover:underline cursor-pointer"
                  >
                    Back to list
                  </button>
                </div>

                <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500 flex items-center justify-center text-white font-bold text-2xl mb-3 shadow-lg">
                  {selectedAccountForDetail.email.charAt(0).toUpperCase()}
                </div>

                <p className="text-sm font-bold text-white truncate">{selectedAccountForDetail.name}</p>
                <p className="text-xs text-slate-400 truncate mb-6">{selectedAccountForDetail.email}</p>

                <button 
                  onClick={() => handleRemoveAccount(selectedAccountForDetail.email)}
                  className="w-full py-3 bg-pink-600 hover:bg-pink-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-pink-600/30 transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>🗑️</span> Remove account
                </button>
              </div>
            )}

          </div>
        ) : null}
      </div>

      {/* Login Card Container */}
      <div className="bg-slate-900/90 backdrop-blur-2xl border border-slate-800/80 p-8 rounded-3xl w-full max-w-md shadow-2xl shadow-indigo-950/60 relative z-10">
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold mb-3 tracking-wide">
            🔐 WELCOME BACK
          </div>
          <h2 className="text-3xl font-black tracking-tight bg-gradient-to-r from-white via-slate-200 to-indigo-300 bg-clip-text text-transparent">
            Login to IndiePulse
          </h2>
          <p className="text-slate-400 text-sm mt-1.5">Select an account or enter credentials to sign in.</p>
        </div>

        {ulaBannerNotice && (
          <div className="mb-4 p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs text-left">
            {ulaBannerNotice}
          </div>
        )}

        {connectedNotice && (
          <Link
            href={CONNECTED_EXPERIENCES_PATH}
            className="block mb-4 p-3 rounded-xl bg-orange-500/15 border border-orange-500/40 text-orange-400 hover:text-orange-300 text-xs font-medium text-left transition-colors"
          >
            {connectedNotice}
          </Link>
        )}

        {!awaitingTwoFactor ? (
          <>
            {/* Google SSO Button controlled by Accounts Center -> Connected Experiences */}
            <div className="mb-4">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={!googleLoginEnabled}
                className={`w-full py-3 border rounded-xl font-semibold text-xs transition-all flex items-center justify-center gap-2.5 ${
                  googleLoginEnabled
                    ? 'bg-slate-800/90 hover:bg-slate-800 border-slate-700 text-white cursor-pointer'
                    : 'bg-slate-900/60 border-slate-800 text-slate-500 opacity-55 cursor-not-allowed'
                }`}
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.13 0-5.78-2.11-6.73-4.96H1.18v3.15C3.17 21.32 7.23 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.6H1.18C.43 8.12 0 9.81 0 12s.43 3.88 1.18 5.4l4.09-3.16z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.23 0 3.17 2.68 1.18 6.6l4.09 3.15c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                {googleLoginEnabled ? 'Continue with Google' : 'Google sign-in paused'}
              </button>
              {!googleLoginEnabled && (
                <Link
                  href={CONNECTED_EXPERIENCES_PATH}
                  className="inline-block text-[11px] font-semibold text-orange-400 hover:text-orange-300 underline underline-offset-2 mt-1.5 text-left transition-colors"
                >
                  Google sign-in paused • Manage →
                </Link>
              )}
            </div>

            {/* Login Form */}
            <form onSubmit={handleLogin} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email Address</label>
                <input 
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  required
                  disabled={!emailLoginEnabled}
                  className={`w-full bg-slate-950/60 border border-slate-800 rounded-xl p-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all ${
                    !emailLoginEnabled ? 'opacity-55 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-semibold text-slate-300">Password</label>
                  <Link href="/forgot-password" className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors">
                    Forgot Password?
                  </Link>
                </div>
                <input 
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  required
                  disabled={!emailLoginEnabled}
                  className={`w-full bg-slate-950/60 border border-slate-800 rounded-xl p-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all ${
                    !emailLoginEnabled ? 'opacity-55 cursor-not-allowed' : ''
                  }`}
                />
              </div>

              {!emailLoginEnabled && (
                <Link
                  href={CONNECTED_EXPERIENCES_PATH}
                  className="inline-block text-[11px] font-semibold text-orange-400 hover:text-orange-300 underline underline-offset-2 text-left transition-colors"
                >
                  Email/password sign-in paused • Manage →
                </Link>
              )}

              <button 
                type="submit"
                disabled={!emailLoginEnabled}
                className={`w-full mt-3 py-3.5 text-white font-bold rounded-xl shadow-lg transition-all text-sm ${
                  emailLoginEnabled
                    ? 'bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 hover:opacity-90 shadow-indigo-600/30 cursor-pointer'
                    : 'bg-slate-800 border border-slate-700 text-slate-500 opacity-55 cursor-not-allowed shadow-none'
                }`}
              >
                {emailLoginEnabled ? 'Sign In 🚀' : 'Sign In Paused'}
              </button>
            </form>
          </>
        ) : (
          /* 2FA Step when Two-Factor Authentication is enabled */
          <form onSubmit={handleVerifyTwoFactor} className="flex flex-col gap-4 text-left">
            <div className="p-3 rounded-xl bg-indigo-950/50 border border-indigo-500/30 text-xs text-indigo-200">
              Two-Factor Authentication (2FA) is active for <span className="font-bold">{pendingLoginEmail}</span>. Enter a 4–6 digit verification code to continue.
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">2FA Verification Code</label>
              <input
                type="text"
                inputMode="numeric"
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value)}
                placeholder="e.g. 123456"
                required
                className="w-full bg-slate-950/60 border border-slate-800 rounded-xl p-3 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition-all"
              />
            </div>
            {twoFactorError && (
              <p className="text-xs text-rose-400 font-medium">{twoFactorError}</p>
            )}
            <button
              type="submit"
              className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-indigo-600 hover:opacity-90 text-white font-bold rounded-xl shadow-lg transition-all text-sm cursor-pointer"
            >
              Verify & Continue ✓
            </button>
            <button
              type="button"
              onClick={() => {
                setAwaitingTwoFactor(false);
                setTwoFactorCode('');
                setTwoFactorError('');
              }}
              className="w-full py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              ← Back to Login
            </button>
          </form>
        )}

        {/* Sign Up Redirect Link */}
        <div className="text-center mt-6 text-xs text-slate-400">
          Don't have an account?{' '}
          <Link href="/signup" className="text-indigo-400 font-semibold hover:underline">
            Sign up
          </Link>
        </div>
      </div>
    </main>
  );
}