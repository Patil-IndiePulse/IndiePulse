'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';

const ACCOUNT_STORAGE_KEYS = {
  CENTER_DATA: 'indiePulse_account_center_v1',
  SECURITY_META: 'indiePulse_security_meta_v1',
  CONNECTED_EXPERIENCES: 'indiePulse_connected_experiences_v1',
  PERMISSIONS_DATA: 'indiePulse_permissions_v1',
  AD_PREFERENCES: 'indiePulse_ad_preferences_v1',
  LINKED_ACCOUNTS: 'indiePulse_linked_accounts_v1',
  CAMERA_ENABLED: 'indiePulse_camera_enabled',
  LOCATION_ENABLED: 'indiePulse_location_enabled',
  NOTIFICATIONS_ENABLED: 'indiePulse_notifications_enabled',
  NAME: 'indiePulse_name',
  PROFILE_NAME: 'indiePulse_profile_name',
  USER_NAME: 'indiePulse_user_name',
  BIO: 'indiePulse_bio',
};

const AD_PREFERENCES_STORAGE_KEY = 'indiePulse_ad_preferences_v1';

const AVAILABLE_AD_TOPICS = [
  'Indie & Action Games',
  'Tech & Coding',
  'E-Sports & Tournaments',
];

interface LinkedAccountItem {
  id: number;
  name: string;
  email: string;
  type: string;
  active: boolean;
}

export default function AccountsCenter() {
  const [activeSection, setActiveSection] = useState<string | null>(null);

  const [profileData, setProfileData] = useState({
    name: 'Indie Creator',
    email: 'creator@indiepulse.com',
    bio: 'Passionate developer',
  });
  const [passData, setPassData] = useState({ currentPass: '', newPass: '', confirmPass: '' });
  const [securityMeta, setSecurityMeta] = useState({
    lastChangedAt: 'Not updated yet',
    twoFactorEnabled: true,
    loginAlerts: true,
    passDigest: '',
  });
  const [connectedApps, setConnectedApps] = useState({ google: true, discord: false, github: true });
  const [permissions, setPermissions] = useState({ camera: true, location: false, notifications: true });
  const [adPrefs, setAdPrefs] = useState({ personalizedAds: true, sensitiveContent: false });
  const [activityBasedAds, setActivityBasedAds] = useState<boolean>(true);
  const [adTopics, setAdTopics] = useState<string[]>([
    'Indie & Action Games',
    'Tech & Coding',
  ]);
  const [allTopics, setAllTopics] = useState<string[]>(AVAILABLE_AD_TOPICS);
  const [customTopicInput, setCustomTopicInput] = useState('');
  const [longPressedTopic, setLongPressedTopic] = useState<string | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);
  const [adSyncStatus, setAdSyncStatus] = useState<'idle' | 'saving' | 'synced'>('synced');
  const [accountsList, setAccountsList] = useState<LinkedAccountItem[]>([
    {
      id: 1,
      name: 'IndiePulse Main Account',
      email: 'creator@indiepulse.com',
      type: 'Primary',
      active: true,
    },
  ]);
  const [newAccountForm, setNewAccountForm] = useState({ name: '', email: '', type: 'Secondary' });
  const [showAddAccountForm, setShowAddAccountForm] = useState(false);

  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('section') === 'connected') {
        setActiveSection('connected');
      } else if (params.get('section') === 'permissions') {
        setActiveSection('permissions');
      } else if (params.get('section') === 'ads') {
        setActiveSection('ads');
      } else if (params.get('section') === 'accounts') {
        setActiveSection('accounts');
      }
    } catch {
      // Ignore URL query parse issues safely
    }
  }, []);

  const syncAccountDataFromStorage = useCallback(() => {
    try {
      const savedCenter = localStorage.getItem(ACCOUNT_STORAGE_KEYS.CENTER_DATA);
      const fallbackName =
        localStorage.getItem(ACCOUNT_STORAGE_KEYS.NAME) ||
        localStorage.getItem(ACCOUNT_STORAGE_KEYS.PROFILE_NAME) ||
        localStorage.getItem(ACCOUNT_STORAGE_KEYS.USER_NAME);
      const fallbackBio = localStorage.getItem(ACCOUNT_STORAGE_KEYS.BIO);

      let resolvedName = fallbackName || 'Indie Creator';
      let resolvedEmail = 'creator@indiepulse.com';

      if (savedCenter) {
        const parsed = JSON.parse(savedCenter);
        resolvedName = (typeof parsed?.name === 'string' && parsed.name.trim()) || fallbackName || 'Indie Creator';
        resolvedEmail = (typeof parsed?.email === 'string' && parsed.email.trim()) || 'creator@indiepulse.com';
        setProfileData({
          name: resolvedName,
          email: resolvedEmail,
          bio: (typeof parsed?.bio === 'string' && parsed.bio.trim()) || fallbackBio || 'Passionate developer',
        });
      } else if (fallbackName || fallbackBio) {
        setProfileData((prev) => ({
          ...prev,
          name: fallbackName && fallbackName.trim() ? fallbackName.trim() : prev.name,
          bio: fallbackBio && fallbackBio.trim() ? fallbackBio.trim() : prev.bio,
        }));
      }

      const savedLinkedAccounts = localStorage.getItem(ACCOUNT_STORAGE_KEYS.LINKED_ACCOUNTS);
      if (savedLinkedAccounts) {
        const parsedAccounts = JSON.parse(savedLinkedAccounts);
        if (Array.isArray(parsedAccounts) && parsedAccounts.length > 0) {
          const normalizedAccounts: LinkedAccountItem[] = parsedAccounts.map((acc: any, idx: number) => ({
            id: typeof acc?.id === 'number' ? acc.id : idx + 1,
            name: typeof acc?.name === 'string' && acc.name.trim() ? acc.name : `Account ${idx + 1}`,
            email: typeof acc?.email === 'string' && acc.email.trim() ? acc.email : resolvedEmail,
            type: typeof acc?.type === 'string' && acc.type.trim() ? acc.type : idx === 0 ? 'Primary' : 'Secondary',
            active: typeof acc?.active === 'boolean' ? acc.active : idx === 0,
          }));
          setAccountsList(normalizedAccounts);
        }
      } else {
        setAccountsList([
          {
            id: 1,
            name: resolvedName,
            email: resolvedEmail,
            type: 'Primary',
            active: true,
          },
        ]);
      }

      const savedSecurity = localStorage.getItem(ACCOUNT_STORAGE_KEYS.SECURITY_META);
      if (savedSecurity) {
        const parsedSec = JSON.parse(savedSecurity);
        setSecurityMeta((prev) => ({
          lastChangedAt:
            typeof parsedSec?.lastChangedAt === 'string' && parsedSec.lastChangedAt.trim()
              ? parsedSec.lastChangedAt
              : prev.lastChangedAt,
          twoFactorEnabled:
            typeof parsedSec?.twoFactorEnabled === 'boolean' ? parsedSec.twoFactorEnabled : prev.twoFactorEnabled,
          loginAlerts: typeof parsedSec?.loginAlerts === 'boolean' ? parsedSec.loginAlerts : prev.loginAlerts,
          passDigest: typeof parsedSec?.passDigest === 'string' ? parsedSec.passDigest : prev.passDigest,
        }));
      }

      const savedConnected = localStorage.getItem(ACCOUNT_STORAGE_KEYS.CONNECTED_EXPERIENCES);
      if (savedConnected) {
        const parsedConn = JSON.parse(savedConnected);
        setConnectedApps({
          google: typeof parsedConn?.google === 'boolean' ? parsedConn.google : true,
          discord: typeof parsedConn?.discord === 'boolean' ? parsedConn.discord : false,
          github: typeof parsedConn?.github === 'boolean' ? parsedConn.github : true,
        });
      }

      const savedPermissions = localStorage.getItem(ACCOUNT_STORAGE_KEYS.PERMISSIONS_DATA);
      const camFlag = localStorage.getItem(ACCOUNT_STORAGE_KEYS.CAMERA_ENABLED);
      const locFlag = localStorage.getItem(ACCOUNT_STORAGE_KEYS.LOCATION_ENABLED);
      const notifFlag = localStorage.getItem(ACCOUNT_STORAGE_KEYS.NOTIFICATIONS_ENABLED);

      if (savedPermissions) {
        const parsedPerm = JSON.parse(savedPermissions);
        const rawPerm = parsedPerm?.permissions ?? parsedPerm;
        setPermissions({
          camera:
            camFlag !== null
              ? camFlag === 'true'
              : typeof rawPerm?.camera === 'boolean'
              ? rawPerm.camera
              : true,
          location:
            locFlag !== null
              ? locFlag === 'true'
              : typeof rawPerm?.location === 'boolean'
              ? rawPerm.location
              : false,
          notifications:
            notifFlag !== null
              ? notifFlag === 'true'
              : typeof rawPerm?.notifications === 'boolean'
              ? rawPerm.notifications
              : true,
        });
      } else if (camFlag !== null || locFlag !== null || notifFlag !== null) {
        setPermissions((prev) => ({
          camera: camFlag !== null ? camFlag === 'true' : prev.camera,
          location: locFlag !== null ? locFlag === 'true' : prev.location,
          notifications: notifFlag !== null ? notifFlag === 'true' : prev.notifications,
        }));
      }

      const savedAdPrefs =
        localStorage.getItem(AD_PREFERENCES_STORAGE_KEY) ||
        localStorage.getItem(ACCOUNT_STORAGE_KEYS.AD_PREFERENCES);
      if (savedAdPrefs) {
        const parsedAds = JSON.parse(savedAdPrefs);
        setAdPrefs({
          personalizedAds:
            typeof parsedAds?.personalizedAds === 'boolean' ? parsedAds.personalizedAds : true,
          sensitiveContent:
            typeof parsedAds?.sensitiveContent === 'boolean' ? parsedAds.sensitiveContent : false,
        });
        if (typeof parsedAds?.activityBasedAds === 'boolean') {
          setActivityBasedAds(parsedAds.activityBasedAds);
        }
        if (Array.isArray(parsedAds?.topics)) {
          const cleanTopics = parsedAds.topics.filter((t: unknown) => typeof t === 'string');
          setAdTopics(cleanTopics);
          setAllTopics((prev) => Array.from(new Set([...prev, ...cleanTopics])));
        }
      }
    } catch (err) {
      console.error('Safe account sync notice:', err);
    }
  }, []);

  useEffect(() => {
    syncAccountDataFromStorage();
    window.addEventListener('storage', syncAccountDataFromStorage);
    window.addEventListener('focus', syncAccountDataFromStorage);
    return () => {
      window.removeEventListener('storage', syncAccountDataFromStorage);
      window.removeEventListener('focus', syncAccountDataFromStorage);
    };
  }, [syncAccountDataFromStorage]);

  const persistProfileAndBackend = async (nextProfile: { name: string; email: string; bio: string }) => {
    const cleanName = nextProfile.name.trim() || 'Indie Creator';
    const cleanEmail = nextProfile.email.trim() || 'creator@indiepulse.com';
    const cleanBio = nextProfile.bio.trim() || 'Passionate developer';

    const payload = {
      name: cleanName,
      email: cleanEmail,
      bio: cleanBio,
      updatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.CENTER_DATA, JSON.stringify(payload));
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.NAME, cleanName);
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.PROFILE_NAME, cleanName);
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.USER_NAME, cleanName);
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.BIO, cleanBio);

      setAccountsList((prev) => {
        const updated = prev.map((acc) =>
          acc.active ? { ...acc, name: cleanName, email: cleanEmail } : acc
        );
        localStorage.setItem(ACCOUNT_STORAGE_KEYS.LINKED_ACCOUNTS, JSON.stringify(updated));
        return updated;
      });

      window.dispatchEvent(new Event('storage'));
    } catch (err) {
      console.error('Failed to persist profile details:', err);
    }

    try {
      await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // Safe fallback when backend endpoint is offline
    }
  };

  const persistAccountsAndBackend = async (nextAccounts: LinkedAccountItem[]) => {
    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.LINKED_ACCOUNTS, JSON.stringify(nextAccounts));
      const activeAcc = nextAccounts.find((a) => a.active) || nextAccounts[0];
      if (activeAcc) {
        const nextProfile = {
          ...profileData,
          name: activeAcc.name,
          email: activeAcc.email,
        };
        setProfileData(nextProfile);
        localStorage.setItem(
          ACCOUNT_STORAGE_KEYS.CENTER_DATA,
          JSON.stringify({ ...nextProfile, updatedAt: new Date().toISOString() })
        );
        localStorage.setItem(ACCOUNT_STORAGE_KEYS.NAME, activeAcc.name);
        localStorage.setItem(ACCOUNT_STORAGE_KEYS.PROFILE_NAME, activeAcc.name);
        localStorage.setItem(ACCOUNT_STORAGE_KEYS.USER_NAME, activeAcc.name);
      }
      window.dispatchEvent(new Event('storage'));
    } catch (err) {
      console.error('Failed to persist linked accounts:', err);
    }

    try {
      await fetch('/api/account/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accounts: nextAccounts,
          updatedAt: new Date().toISOString(),
        }),
      });
    } catch {
      // Safe fallback when backend endpoint is offline
    }
  };

  const handleAddLinkedAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanName = newAccountForm.name.trim();
    const cleanEmail = newAccountForm.email.trim();
    if (!cleanName || !cleanEmail) {
      setErrorMsg('Please enter both account name and email address.');
      return;
    }
    const alreadyExists = accountsList.some(
      (acc) => acc.email.toLowerCase() === cleanEmail.toLowerCase()
    );
    if (alreadyExists) {
      setErrorMsg('This email address is already linked.');
      return;
    }

    const nextAccounts: LinkedAccountItem[] = [
      ...accountsList,
      {
        id: Date.now(),
        name: cleanName,
        email: cleanEmail,
        type: newAccountForm.type || 'Secondary',
        active: false,
      },
    ];
    setAccountsList(nextAccounts);
    setNewAccountForm({ name: '', email: '', type: 'Secondary' });
    setShowAddAccountForm(false);
    persistAccountsAndBackend(nextAccounts);
    setMessage(`${cleanName} linked to your IndiePulse Account!`);
    setTimeout(() => setMessage(''), 3000);
  };

  const handleSwitchAccount = (accountId: number) => {
    setErrorMsg('');
    const nextAccounts = accountsList.map((acc) => ({
      ...acc,
      active: acc.id === accountId,
    }));
    setAccountsList(nextAccounts);
    persistAccountsAndBackend(nextAccounts);
    const switched = nextAccounts.find((a) => a.id === accountId);
    if (switched) {
      setMessage(`Switched active account to ${switched.name}!`);
      setTimeout(() => setMessage(''), 3000);
    }
  };

  const handleRemoveAccount = (accountId: number) => {
    setErrorMsg('');
    const target = accountsList.find((acc) => acc.id === accountId);
    if (!target || target.type === 'Primary') {
      setErrorMsg('Primary account cannot be removed.');
      return;
    }
    let nextAccounts = accountsList.filter((acc) => acc.id !== accountId);
    if (target.active && nextAccounts.length > 0) {
      nextAccounts = nextAccounts.map((acc, idx) => ({ ...acc, active: idx === 0 }));
    }
    setAccountsList(nextAccounts);
    persistAccountsAndBackend(nextAccounts);
    setMessage(`${target.name} removed from linked accounts.`);
    setTimeout(() => setMessage(''), 3000);
  };

  const persistSecurityAndBackend = async (
    nextMeta: {
      lastChangedAt: string;
      twoFactorEnabled: boolean;
      loginAlerts: boolean;
      passDigest: string;
    },
    passwordWasUpdated?: boolean
  ) => {
    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.SECURITY_META, JSON.stringify(nextMeta));
      window.dispatchEvent(new Event('storage'));
    } catch (err) {
      console.error('Failed to persist security metadata:', err);
    }

    try {
      await fetch('/api/account/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: profileData.email,
          twoFactorEnabled: nextMeta.twoFactorEnabled,
          loginAlerts: nextMeta.loginAlerts,
          lastChangedAt: nextMeta.lastChangedAt,
          passDigest: nextMeta.passDigest,
          passwordUpdated: Boolean(passwordWasUpdated),
        }),
      });
    } catch {
      // Safe fallback when backend endpoint is offline
    }
  };

  const persistConnectedExperiencesAndBackend = async (nextConnected: {
    google: boolean;
    discord: boolean;
    github: boolean;
  }) => {
    const payload = {
      google: nextConnected.google,
      discord: nextConnected.discord,
      github: nextConnected.github,
      updatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.CONNECTED_EXPERIENCES, JSON.stringify(payload));
      window.dispatchEvent(new Event('storage'));
    } catch (err) {
      console.error('Failed to persist connected experiences:', err);
    }

    try {
      await fetch('/api/account/connected-experiences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: profileData.email,
          ...payload,
        }),
      });
    } catch {
      // Safe fallback when backend endpoint is offline
    }
  };

  const applyPlatformPermissionLogic = (nextPermissions: {
    camera: boolean;
    location: boolean;
    notifications: boolean;
  }) => {
    try {
      if (!nextPermissions.camera && typeof document !== 'undefined') {
        const videos = document.querySelectorAll('video');
        videos.forEach((videoEl) => {
          const mediaStream = videoEl.srcObject as MediaStream | null;
          if (mediaStream && typeof mediaStream.getTracks === 'function') {
            mediaStream.getTracks().forEach((track) => track.stop());
            videoEl.srcObject = null;
          }
        });
      }

      if (typeof window !== 'undefined') {
        (window as any).__INDIEPULSE_PERMISSIONS__ = {
          cameraEnabled: nextPermissions.camera,
          locationEnabled: nextPermissions.location,
          notificationsEnabled: nextPermissions.notifications,
        };
        window.dispatchEvent(
          new CustomEvent('indiepulse:permissions-changed', {
            detail: nextPermissions,
          })
        );
      }
    } catch {
      // Ignore platform runtime check errors safely
    }
  };

  const persistPermissionsAndBackend = async (nextPermissions: {
    camera: boolean;
    location: boolean;
    notifications: boolean;
  }) => {
    const payload = {
      camera: nextPermissions.camera,
      location: nextPermissions.location,
      notifications: nextPermissions.notifications,
      updatedAt: new Date().toISOString(),
    };

    applyPlatformPermissionLogic(nextPermissions);

    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.PERMISSIONS_DATA, JSON.stringify(payload));
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.CAMERA_ENABLED, String(nextPermissions.camera));
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.LOCATION_ENABLED, String(nextPermissions.location));
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.NOTIFICATIONS_ENABLED, String(nextPermissions.notifications));
      window.dispatchEvent(new Event('storage'));
    } catch (err) {
      console.error('Failed to persist permissions:', err);
    }

    try {
      await fetch('/api/account/permissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: profileData.email,
          ...payload,
        }),
      });
    } catch {
      // Safe fallback when backend endpoint is offline
    }
  };

  const persistAdPreferencesAndBackend = async (
    nextAdPrefs: { personalizedAds: boolean; sensitiveContent: boolean },
    nextTopics: string[],
    nextActivityAds: boolean = activityBasedAds,
    nextAllTopics?: string[]
  ) => {
    setAdSyncStatus('saving');
    const activeTopics = nextAdPrefs.personalizedAds ? nextTopics : [];
    const payload = {
      personalizedAds: nextAdPrefs.personalizedAds,
      sensitiveContent: nextAdPrefs.sensitiveContent,
      activityBasedAds: nextActivityAds,
      topics: nextTopics,
      availableTopics: nextAllTopics ?? allTopics,
      effectiveAdTopics: activeTopics,
      adMode: nextAdPrefs.personalizedAds ? 'personalized' : 'general',
      contentSafety: nextAdPrefs.sensitiveContent ? 'strict-filtered' : 'standard',
      updatedAt: new Date().toISOString(),
    };

    try {
      localStorage.setItem(AD_PREFERENCES_STORAGE_KEY, JSON.stringify(payload));
      localStorage.setItem(ACCOUNT_STORAGE_KEYS.AD_PREFERENCES, JSON.stringify(payload));
      if (typeof window !== 'undefined') {
        (window as any).__INDIEPULSE_AD_PREFS__ = payload;
        window.dispatchEvent(new CustomEvent('indiepulse:ad-preferences-changed', { detail: payload }));
        window.dispatchEvent(new Event('storage'));
      }
    } catch {
      // Silent client cache sync
    }

    try {
      await fetch('/api/account/ad-preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: profileData.email,
          ...payload,
        }),
      });
    } catch {
      // Backend sync gracefully handled
    } finally {
      setTimeout(() => setAdSyncStatus('synced'), 250);
    }
  };

  const toggleAdTopic = (topic: string) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    const updatedTopics = adTopics.includes(topic)
      ? adTopics.filter((item) => item !== topic)
      : [...adTopics, topic];
    setAdTopics(updatedTopics);
    persistAdPreferencesAndBackend(adPrefs, updatedTopics, activityBasedAds, allTopics);
  };

  const handleDeleteTopic = (topicToDelete: string) => {
    const updatedAll = allTopics.filter((t) => t !== topicToDelete);
    const updatedSelected = adTopics.filter((t) => t !== topicToDelete);
    setAllTopics(updatedAll);
    setAdTopics(updatedSelected);
    if (longPressedTopic === topicToDelete) {
      setLongPressedTopic(null);
    }
    persistAdPreferencesAndBackend(adPrefs, updatedSelected, activityBasedAds, updatedAll);
  };

  const startTopicLongPress = (topic: string) => {
    longPressTriggeredRef.current = false;
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setLongPressedTopic(topic);
    }, 450);
  };

  const cancelTopicLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleAddCustomTopic = () => {
    const clean = customTopicInput.trim();
    if (!clean) return;
    const exists = allTopics.find((t) => t.toLowerCase() === clean.toLowerCase());
    const targetTopic = exists || clean;
    const nextAllTopics = exists ? allTopics : [...allTopics, targetTopic];
    if (!exists) {
      setAllTopics(nextAllTopics);
    }
    const updatedTopics = adTopics.includes(targetTopic) ? adTopics : [...adTopics, targetTopic];
    setAdTopics(updatedTopics);
    setCustomTopicInput('');
    persistAdPreferencesAndBackend(adPrefs, updatedTopics, activityBasedAds, nextAllTopics);
  };

  const handlePermissionToggle = async (
    key: 'camera' | 'location' | 'notifications',
    checked: boolean
  ) => {
    setErrorMsg('');
    const nextPermissions = { ...permissions, [key]: checked };
    setPermissions(nextPermissions);

    if (checked && key === 'notifications' && typeof Notification !== 'undefined') {
      try {
        if (Notification.permission === 'default') {
          await Notification.requestPermission();
        }
      } catch {
        // Ignore browser notification prompt errors safely
      }
    }

    await persistPermissionsAndBackend(nextPermissions);
  };

  const getPasswordStrength = (pwd: string) => {
    if (!pwd) return { label: 'Enter New Password', color: 'text-slate-400', width: '0%' };
    let score = 0;
    if (pwd.length >= 6) score += 1;
    if (pwd.length >= 10) score += 1;
    if (/[A-Z]/.test(pwd) && /[0-9]/.test(pwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(pwd)) score += 1;

    if (score <= 1) return { label: 'Weak Password', color: 'text-rose-400', width: '30%' };
    if (score <= 2) return { label: 'Medium Strength', color: 'text-amber-300', width: '65%' };
    return { label: 'Strong Security', color: 'text-emerald-400', width: '100%' };
  };

  const handlePasswordUpdate = () => {
    setErrorMsg('');
    setMessage('');

    if (!passData.currentPass.trim()) {
      setErrorMsg('Please enter your current password.');
      return;
    }
    if (passData.newPass.length < 6) {
      setErrorMsg('New password must be at least 6 characters long.');
      return;
    }
    if (passData.newPass !== passData.confirmPass) {
      setErrorMsg('New password and Confirm new password do not match.');
      return;
    }

    const updatedAtText = new Date().toLocaleString();
    const nonPlainFingerprint = `pwd_v1_${passData.newPass.length}_${Date.now().toString(36)}`;

    const nextMeta = {
      ...securityMeta,
      lastChangedAt: updatedAtText,
      passDigest: nonPlainFingerprint,
    };

    setSecurityMeta(nextMeta);
    setPassData({ currentPass: '', newPass: '', confirmPass: '' });
    persistSecurityAndBackend(nextMeta, true);
    setMessage(`Password updated & saved (${updatedAtText})!`);
    setTimeout(() => setMessage(''), 3500);
  };

  const handleSave = (sectionName: string) => {
    setErrorMsg('');
    if (sectionName === 'Profile details') {
      persistProfileAndBackend(profileData);
    } else if (sectionName === 'Connected experiences') {
      persistConnectedExperiencesAndBackend(connectedApps);
    } else if (sectionName === 'Permissions') {
      persistPermissionsAndBackend(permissions);
    } else if (sectionName === 'Ad preferences') {
      persistAdPreferencesAndBackend(adPrefs, adTopics, activityBasedAds, allTopics);
    }
    setMessage(`${sectionName} synced with your IndiePulse Account!`);
    setTimeout(() => setMessage(''), 3000);
  };

  const strength = getPasswordStrength(passData.newPass);
  const connectedSummaryLine = [
    connectedApps.google ? 'Google On' : 'Google Off',
    connectedApps.discord ? 'Discord On' : 'Discord Off',
    connectedApps.github ? 'GitHub On' : 'GitHub Off',
  ].join(' • ');

  return (
    <main
      style={{ textAlign: 'left' }}
      className="min-h-screen bg-[#070514] text-white flex flex-col px-4 py-8 max-w-2xl mx-auto w-full relative select-none text-left"
    >
      <style jsx global>{`
        .ip-ad-row-lock {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          box-sizing: border-box;
        }
        .ip-ad-clear-btn {
          margin-left: auto;
          flex-shrink: 0;
          white-space: nowrap;
          font-size: 12px;
          font-weight: 600;
          color: #cbd5e1;
          cursor: pointer;
        }
        .ip-ad-topic-bar {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          box-sizing: border-box;
        }
        .ip-ad-topic-input {
          flex: 1 1 0%;
          min-width: 0;
          width: 100%;
          background-color: #120e26;
          border: 1px solid rgba(168, 85, 247, 0.35);
          border-radius: 12px;
          padding: 9px 12px;
          font-size: 12px;
          color: #ffffff;
          text-align: left;
          box-sizing: border-box;
        }
        .ip-ad-pink-tap-btn {
          margin-left: auto;
          flex: 0 0 auto;
          width: auto;
          max-width: fit-content;
          flex-shrink: 0;
          white-space: nowrap;
          padding: 8px 11px;
          border-radius: 10px;
          background-color: #ec4899;
          border: 1px solid #f472b6;
          color: #ffffff;
          font-size: 11px;
          font-weight: 700;
          line-height: 1.1;
          cursor: pointer;
          box-sizing: border-box;
        }
      `}</style>

      {/* Background glow matching Notifications & Account Privacy pages */}
      <div className="absolute top-0 left-1/4 w-80 h-80 bg-pink-600/10 rounded-full blur-[100px] pointer-events-none"></div>

      {/* Back Button and Header */}
      <div style={{ textAlign: 'left' }} className="flex flex-col items-start gap-4 mb-6 relative z-10 w-full text-left">
        <Link
          href="/menu"
          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white text-xs font-bold shadow-[0_0_20px_rgba(236,72,153,0.4)] border border-pink-400/40 transition-all cursor-pointer"
        >
          Back
        </Link>
        <div style={{ textAlign: 'left' }} className="w-full text-left">
          <h1 style={{ textAlign: 'left' }} className="text-2xl font-black tracking-wide text-white text-left">
            Accounts Center
          </h1>
          <p style={{ textAlign: 'left' }} className="text-xs text-slate-300 mt-1 text-left">
            Manage your connected experiences and account settings across IndiePulse technologies.
          </p>
        </div>
      </div>

      <div style={{ textAlign: 'left' }} className="w-full relative z-10 text-left">
        {/* Success save message */}
        {message && (
          <div
            style={{ textAlign: 'left' }}
            className="mb-4 p-3 bg-emerald-600/20 border border-emerald-500 text-emerald-300 rounded-xl text-sm animate-pulse text-left"
          >
            {message}
          </div>
        )}

        {/* Validation / Error message */}
        {errorMsg && (
          <div
            style={{ textAlign: 'left' }}
            className="mb-4 p-3 bg-rose-600/20 border border-rose-500 text-rose-300 rounded-xl text-sm text-left"
          >
            {errorMsg}
          </div>
        )}

        {!activeSection ? (
          <div
            style={{ textAlign: 'left' }}
            className="bg-[#120e26]/90 border border-purple-500/30 rounded-2xl overflow-hidden shadow-[0_0_25px_rgba(147,51,234,0.15)] w-full text-left"
          >
            <div
              style={{ textAlign: 'left' }}
              className="p-3.5 bg-gradient-to-r from-pink-900/40 to-purple-900/40 text-pink-400 text-[11px] font-bold uppercase tracking-wider text-left"
            >
              ACCOUNT SETTINGS & PREFERENCES
            </div>

            <div className="divide-y divide-purple-900/40 w-full text-left">
              {/* 1. Profiles and personal details */}
              <button
                type="button"
                onClick={() => setActiveSection('profile')}
                className="w-full flex items-center justify-between p-4 hover:bg-purple-950/30 transition cursor-pointer group text-left"
              >
                <div className="flex items-center gap-3.5 text-left">
                  <span className="text-xl shrink-0">👤</span>
                  <div className="text-left">
                    <p className="font-semibold text-sm text-white group-hover:text-pink-400 transition-colors text-left">
                      Profiles and personal details
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 text-left">
                      {profileData.name} • {profileData.email}
                    </p>
                  </div>
                </div>
                <span className="text-slate-400 group-hover:text-white transition-colors text-sm shrink-0 pl-2">›</span>
              </button>

              {/* 2. Password and security */}
              <button
                type="button"
                onClick={() => setActiveSection('password')}
                className="w-full flex items-center justify-between p-4 hover:bg-purple-950/30 transition cursor-pointer group text-left"
              >
                <div className="flex items-center gap-3.5 text-left">
                  <span className="text-xl shrink-0">🔒</span>
                  <div className="text-left">
                    <p className="font-semibold text-sm text-white group-hover:text-pink-400 transition-colors text-left">
                      Password and security
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 text-left">
                      2FA {securityMeta.twoFactorEnabled ? 'On' : 'Off'} • Last updated: {securityMeta.lastChangedAt}
                    </p>
                  </div>
                </div>
                <span className="text-slate-400 group-hover:text-white transition-colors text-sm shrink-0 pl-2">›</span>
              </button>

              {/* 3. Connected experiences */}
              <button
                type="button"
                onClick={() => setActiveSection('connected')}
                className="w-full flex items-center justify-between p-4 hover:bg-purple-950/30 transition cursor-pointer group text-left"
              >
                <div className="flex items-center gap-3.5 text-left">
                  <span className="text-xl shrink-0">🔗</span>
                  <div className="text-left">
                    <p className="font-semibold text-sm text-white group-hover:text-pink-400 transition-colors text-left">
                      Connected experiences
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 text-left">
                      {connectedSummaryLine}
                    </p>
                  </div>
                </div>
                <span className="text-slate-400 group-hover:text-white transition-colors text-sm shrink-0 pl-2">›</span>
              </button>

              {/* 4. Your information and permissions */}
              <button
                type="button"
                onClick={() => setActiveSection('permissions')}
                className="w-full flex items-center justify-between p-4 hover:bg-purple-950/30 transition cursor-pointer group text-left"
              >
                <div className="flex items-center gap-3.5 text-left">
                  <span className="text-xl shrink-0">📋</span>
                  <div className="text-left">
                    <p className="font-semibold text-sm text-white group-hover:text-pink-400 transition-colors text-left">
                      Your information and permissions
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 text-left">App access, camera, and location</p>
                  </div>
                </div>
                <span className="text-slate-400 group-hover:text-white transition-colors text-sm shrink-0 pl-2">›</span>
              </button>

              {/* 5. Ad preferences */}
              <button
                type="button"
                onClick={() => setActiveSection('ads')}
                className="w-full flex items-center justify-between p-4 hover:bg-purple-950/30 transition cursor-pointer group text-left"
              >
                <div className="flex items-center gap-3.5 text-left">
                  <span className="text-xl shrink-0">📢</span>
                  <div className="text-left">
                    <p className="font-semibold text-sm text-white group-hover:text-pink-400 transition-colors text-left">
                      Ad preferences
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 text-left">Manage personalized ads and topics</p>
                  </div>
                </div>
                <span className="text-slate-400 group-hover:text-white transition-colors text-sm shrink-0 pl-2">›</span>
              </button>

              {/* 6. Manage accounts */}
              <button
                type="button"
                onClick={() => setActiveSection('accounts')}
                className="w-full flex items-center justify-between p-4 hover:bg-purple-950/30 transition cursor-pointer group text-left"
              >
                <div className="flex items-center gap-3.5 text-left">
                  <span className="text-xl shrink-0">⚙</span>
                  <div className="text-left">
                    <p className="font-semibold text-sm text-white group-hover:text-pink-400 transition-colors text-left">
                      Manage accounts
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5 text-left">
                      {accountsList.length} {accountsList.length === 1 ? 'account' : 'accounts'} linked • Switch or add
                    </p>
                  </div>
                </div>
                <span className="text-slate-400 group-hover:text-white transition-colors text-sm shrink-0 pl-2">›</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            style={{ textAlign: 'left' }}
            className="bg-[#120e26]/90 border border-purple-500/30 rounded-2xl p-6 shadow-[0_0_25px_rgba(147,51,234,0.15)] text-left"
          >
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setActiveSection(null);
              }}
              className="text-pink-400 text-xs font-semibold mb-4 hover:underline flex items-center gap-1 cursor-pointer text-left"
            >
              ← Back to Accounts Center
            </button>

            {activeSection === 'profile' && (
              <div style={{ textAlign: 'left' }} className="text-left">
                <h2 style={{ textAlign: 'left' }} className="text-lg font-bold mb-4 text-white text-left">
                  Profiles and Personal Details
                </h2>
                <div className="space-y-3 text-left">
                  <div className="text-left">
                    <label style={{ textAlign: 'left' }} className="text-[11px] text-slate-300 block mb-1 font-semibold text-left">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={profileData.name}
                      onChange={(e) => setProfileData({ ...profileData, name: e.target.value })}
                      className="w-full bg-[#070514] border border-purple-500/40 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500 text-left"
                    />
                  </div>
                  <div className="text-left">
                    <label style={{ textAlign: 'left' }} className="text-[11px] text-slate-300 block mb-1 font-semibold text-left">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={profileData.email}
                      onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                      className="w-full bg-[#070514] border border-purple-500/40 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500 text-left"
                    />
                  </div>
                  <div className="text-left">
                    <label style={{ textAlign: 'left' }} className="text-[11px] text-slate-300 block mb-1 font-semibold text-left">
                      Bio / Geo-location details
                    </label>
                    <textarea
                      value={profileData.bio}
                      onChange={(e) => setProfileData({ ...profileData, bio: e.target.value })}
                      className="w-full bg-[#070514] border border-purple-500/40 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500 text-left"
                      rows={3}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSave('Profile details')}
                    className="w-full py-2.5 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 rounded-xl font-bold text-xs transition mt-2 cursor-pointer shadow-md text-center"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'password' && (
              <div style={{ textAlign: 'left' }} className="text-left">
                <h2 style={{ textAlign: 'left' }} className="text-lg font-bold mb-1 text-white text-left">
                  Password and Security
                </h2>
                <p style={{ textAlign: 'left' }} className="text-xs text-slate-400 mb-4 text-left">
                  Last password update: <span className="text-emerald-400 font-semibold">{securityMeta.lastChangedAt}</span>
                </p>

                <div className="space-y-3 text-left">
                  <div className="text-left">
                    <label style={{ textAlign: 'left' }} className="text-[11px] text-slate-300 block mb-1 font-semibold text-left">
                      Current Password
                    </label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={passData.currentPass}
                      onChange={(e) => setPassData({ ...passData, currentPass: e.target.value })}
                      className="w-full bg-[#070514] border border-purple-500/40 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500 text-left"
                    />
                  </div>
                  <div className="text-left">
                    <label style={{ textAlign: 'left' }} className="text-[11px] text-slate-300 block mb-1 font-semibold text-left">
                      New Password
                    </label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={passData.newPass}
                      onChange={(e) => setPassData({ ...passData, newPass: e.target.value })}
                      className="w-full bg-[#070514] border border-purple-500/40 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500 text-left"
                    />
                    <div className="mt-1.5 text-left">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className={`${strength.color} font-semibold text-left`}>{strength.label}</span>
                        <span className="text-slate-400">Min 6 chars</span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-pink-500 via-purple-500 to-emerald-400 transition-all duration-300"
                          style={{ width: strength.width }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="text-left">
                    <label style={{ textAlign: 'left' }} className="text-[11px] text-slate-300 block mb-1 font-semibold text-left">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      placeholder="••••••••"
                      value={passData.confirmPass}
                      onChange={(e) => setPassData({ ...passData, confirmPass: e.target.value })}
                      className="w-full bg-[#070514] border border-purple-500/40 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-pink-500 text-left"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handlePasswordUpdate}
                    className="w-full py-2.5 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 rounded-xl font-bold text-xs transition mt-2 cursor-pointer shadow-md text-center"
                  >
                    Update Password
                  </button>

                  {/* 2FA & Login Alerts */}
                  <div className="pt-4 mt-4 border-t border-purple-900/40 space-y-2.5 text-left">
                    <p style={{ textAlign: 'left' }} className="text-[11px] font-bold uppercase tracking-wider text-pink-400 text-left">
                      SECURITY ALERTS & 2-STEP VERIFICATION
                    </p>

                    <div className="flex items-center justify-between p-3 bg-[#070514] border border-purple-500/30 rounded-xl text-xs">
                      <div className="text-left pr-2">
                        <p className="font-semibold text-white text-left">Two-Factor Authentication (2FA)</p>
                        <p className="text-[11px] text-slate-400 text-left">Extra verification step on new logins</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={securityMeta.twoFactorEnabled}
                        onChange={(e) => {
                          const updated = { ...securityMeta, twoFactorEnabled: e.target.checked };
                          setSecurityMeta(updated);
                          persistSecurityAndBackend(updated);
                        }}
                        className="w-4 h-4 accent-pink-600 cursor-pointer shrink-0"
                      />
                    </div>

                    <div className="flex items-center justify-between p-3 bg-[#070514] border border-purple-500/30 rounded-xl text-xs">
                      <div className="text-left pr-2">
                        <p className="font-semibold text-white text-left">Unrecognized Login Alerts</p>
                        <p className="text-[11px] text-slate-400 text-left">Alert on new device or session activity</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={securityMeta.loginAlerts}
                        onChange={(e) => {
                          const updated = { ...securityMeta, loginAlerts: e.target.checked };
                          setSecurityMeta(updated);
                          persistSecurityAndBackend(updated);
                        }}
                        className="w-4 h-4 accent-pink-600 cursor-pointer shrink-0"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'connected' && (
              <div style={{ textAlign: 'left' }} className="text-left">
                <h2 style={{ textAlign: 'left' }} className="text-lg font-bold mb-2 text-white text-left">
                  Connected Experiences
                </h2>
                <p style={{ textAlign: 'left' }} className="text-slate-400 text-xs mb-4 text-left">
                  Manage apps and accounts linked for cross-platform sharing. Checked turns the feature Active; unchecked turns it Disabled.
                </p>
                <div className="space-y-3 text-left">
                  <div className="flex items-center justify-between p-3 bg-[#070514] border border-purple-500/30 rounded-xl text-sm">
                    <div className="text-left pr-2">
                      <span className="text-left font-semibold block">Google Login</span>
                      <span
                        className={`text-[11px] block text-left ${
                          connectedApps.google ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {connectedApps.google
                          ? 'Active • Google SSO sign-in enabled'
                          : 'Disabled • Google SSO sign-in disabled'}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={connectedApps.google}
                      onChange={(e) => {
                        const updated = { ...connectedApps, google: e.target.checked };
                        setConnectedApps(updated);
                        persistConnectedExperiencesAndBackend(updated);
                      }}
                      className="w-4 h-4 accent-pink-600 cursor-pointer shrink-0"
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-[#070514] border border-purple-500/30 rounded-xl text-sm">
                    <div className="text-left pr-2">
                      <span className="text-left font-semibold block">Discord Integration</span>
                      <span
                        className={`text-[11px] block text-left ${
                          connectedApps.discord ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {connectedApps.discord
                          ? 'Active • Community & playtest sync enabled'
                          : 'Disabled • Community & playtest sync disabled'}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={connectedApps.discord}
                      onChange={(e) => {
                        const updated = { ...connectedApps, discord: e.target.checked };
                        setConnectedApps(updated);
                        persistConnectedExperiencesAndBackend(updated);
                      }}
                      className="w-4 h-4 accent-pink-600 cursor-pointer shrink-0"
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-[#070514] border border-purple-500/30 rounded-xl text-sm">
                    <div className="text-left pr-2">
                      <span className="text-left font-semibold block">GitHub Account</span>
                      <span
                        className={`text-[11px] block text-left ${
                          connectedApps.github ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {connectedApps.github
                          ? 'Active • Build repo & dev-log linking enabled'
                          : 'Disabled • Build repo & dev-log linking disabled'}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={connectedApps.github}
                      onChange={(e) => {
                        const updated = { ...connectedApps, github: e.target.checked };
                        setConnectedApps(updated);
                        persistConnectedExperiencesAndBackend(updated);
                      }}
                      className="w-4 h-4 accent-pink-600 cursor-pointer shrink-0"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSave('Connected experiences')}
                    className="w-full py-2.5 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 rounded-xl font-bold text-xs transition mt-4 cursor-pointer shadow-md text-center"
                  >
                    Save Preferences
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'permissions' && (
              <div style={{ textAlign: 'left' }} className="text-left">
                <h2 style={{ textAlign: 'left' }} className="text-lg font-bold mb-2 text-white text-left">
                  Information and Permissions
                </h2>
                <p style={{ textAlign: 'left' }} className="text-slate-400 text-xs mb-4 text-left">
                  Control what platform features can access.
                </p>
                <div className="space-y-3 text-left">
                  <div className="flex items-center justify-between p-3 bg-[#070514] border border-purple-500/30 rounded-xl text-sm">
                    <span className="text-left">Camera Access</span>
                    <input
                      type="checkbox"
                      checked={permissions.camera}
                      onChange={(e) => handlePermissionToggle('camera', e.target.checked)}
                      className="w-4 h-4 accent-pink-600 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-[#070514] border border-purple-500/30 rounded-xl text-sm">
                    <span className="text-left">Location Services (Geo-location)</span>
                    <input
                      type="checkbox"
                      checked={permissions.location}
                      onChange={(e) => handlePermissionToggle('location', e.target.checked)}
                      className="w-4 h-4 accent-pink-600 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-[#070514] border border-purple-500/30 rounded-xl text-sm">
                    <span className="text-left">Push Notifications</span>
                    <input
                      type="checkbox"
                      checked={permissions.notifications}
                      onChange={(e) => handlePermissionToggle('notifications', e.target.checked)}
                      className="w-4 h-4 accent-pink-600 cursor-pointer"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSave('Permissions')}
                    className="w-full py-2.5 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 rounded-xl font-bold text-xs transition mt-4 cursor-pointer shadow-md text-center"
                  >
                    Save Permissions
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'ads' && (
              <div style={{ textAlign: 'left' }} className="text-left w-full">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: '4px' }}>
                  <h2 style={{ textAlign: 'left', whiteSpace: 'nowrap' }} className="text-lg font-bold text-white text-left">
                    Ad Preferences
                  </h2>
                  <span style={{ fontSize: '11px', fontWeight: 500, color: '#34d399', whiteSpace: 'nowrap' }}>
                    {adSyncStatus === 'saving' ? 'Syncing...' : '● Account Synced'}
                  </span>
                </div>
                <p style={{ textAlign: 'left' }} className="text-slate-400 text-xs mb-4 text-left">
                  Manage how ads are tailored to your interests and topics.
                </p>

                <div style={{ textAlign: 'left' }} className="space-y-3 text-left w-full">
                  {/* 1. Personalized Ads */}
                  <div style={{ textAlign: 'left' }} className="p-3.5 bg-[#070514] border border-purple-500/30 rounded-xl text-left">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
                      <span style={{ textAlign: 'left' }} className="font-semibold text-sm text-white text-left">
                        Personalized Ads ({adPrefs.personalizedAds ? 'Active' : 'Off'})
                      </span>
                      <input
                        type="checkbox"
                        checked={adPrefs.personalizedAds}
                        onChange={(e) => {
                          const updated = { ...adPrefs, personalizedAds: e.target.checked };
                          setAdPrefs(updated);
                          persistAdPreferencesAndBackend(updated, adTopics, activityBasedAds, allTopics);
                        }}
                        className="w-4 h-4 accent-pink-600 cursor-pointer shrink-0"
                      />
                    </div>
                    <p style={{ textAlign: 'left' }} className="text-[11px] text-slate-400 mt-1 text-left">
                      {adPrefs.personalizedAds
                        ? 'Showing ads tailored to your selected topics.'
                        : 'Showing general non-personalized ads.'}
                    </p>
                  </div>

                  {/* 2. Sensitive Content Filter */}
                  <div style={{ textAlign: 'left' }} className="p-3.5 bg-[#070514] border border-purple-500/30 rounded-xl text-left">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: '12px' }}>
                      <span style={{ textAlign: 'left' }} className="font-semibold text-sm text-white text-left">
                        Sensitive Content Filter ({adPrefs.sensitiveContent ? 'Filtered' : 'Standard'})
                      </span>
                      <input
                        type="checkbox"
                        checked={adPrefs.sensitiveContent}
                        onChange={(e) => {
                          const updated = { ...adPrefs, sensitiveContent: e.target.checked };
                          setAdPrefs(updated);
                          persistAdPreferencesAndBackend(updated, adTopics, activityBasedAds, allTopics);
                        }}
                        className="w-4 h-4 accent-pink-600 cursor-pointer shrink-0"
                      />
                    </div>
                    <p style={{ textAlign: 'left' }} className="text-[11px] text-slate-400 mt-1 text-left">
                      Filter intense, mature, or sensitive ad themes.
                    </p>
                  </div>

                  {/* 3. Ad Topics */}
                  <div style={{ textAlign: 'left' }} className="p-3.5 bg-[#070514] border border-purple-500/30 rounded-xl text-left space-y-3">
                    <div className="ip-ad-row-lock">
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: '#f472b6',
                          whiteSpace: 'nowrap',
                          textAlign: 'left',
                        }}
                      >
                        AD TOPICS
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAdTopics([]);
                          persistAdPreferencesAndBackend(adPrefs, [], activityBasedAds, allTopics);
                        }}
                        className="ip-ad-clear-btn"
                      >
                        Clear
                      </button>
                    </div>

                    <div className="ip-ad-topic-bar">
                      <input
                        type="text"
                        value={customTopicInput}
                        onChange={(e) => setCustomTopicInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomTopic();
                          }
                        }}
                        placeholder="Add new topic..."
                        className="ip-ad-topic-input"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomTopic}
                        className="ip-ad-pink-tap-btn"
                      >
                        + Add Topic
                      </button>
                    </div>

                    <p style={{ textAlign: 'left' }} className="text-[10px] text-slate-400 text-left">
                      Tip: Press & hold any topic to delete it.
                    </p>

                    <div className="flex flex-wrap justify-start gap-2">
                      {allTopics.map((topic) => {
                        const selected = adTopics.includes(topic);
                        const isDeleting = longPressedTopic === topic;
                        return (
                          <div key={topic} className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleAdTopic(topic)}
                              onMouseDown={() => startTopicLongPress(topic)}
                              onMouseUp={cancelTopicLongPress}
                              onMouseLeave={cancelTopicLongPress}
                              onTouchStart={() => startTopicLongPress(topic)}
                              onTouchEnd={cancelTopicLongPress}
                              onTouchCancel={cancelTopicLongPress}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setLongPressedTopic(topic);
                              }}
                              style={{ textAlign: 'left' }}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer text-left ${
                                selected
                                  ? 'bg-pink-600/25 border-pink-500 text-pink-200'
                                  : 'bg-[#120e26] border-purple-500/25 text-slate-400 hover:text-white'
                              }`}
                            >
                              {selected ? '✓ ' : '+ '}
                              {topic}
                            </button>
                            {isDeleting && (
                              <button
                                type="button"
                                onClick={() => handleDeleteTopic(topic)}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div style={{ textAlign: 'left' }} className="pt-2 border-t border-purple-900/40 text-left">
                      <p style={{ textAlign: 'left' }} className="text-[11px] text-slate-300 text-left">
                        Active Engine:{' '}
                        <span className="text-emerald-400 font-semibold">
                          {adPrefs.personalizedAds ? 'Personalized' : 'General'}
                        </span>{' '}
                        • Topics:{' '}
                        <span className="text-pink-300 font-semibold">
                          {adPrefs.personalizedAds && adTopics.length > 0 ? adTopics.join(', ') : 'None'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSave('Ad preferences')}
                    style={{ textAlign: 'left' }}
                    className="w-full py-2.5 px-4 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 rounded-xl font-bold text-xs transition mt-2 cursor-pointer shadow-md text-left"
                  >
                    Save Ad Preferences
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'accounts' && (
              <div style={{ textAlign: 'left' }} className="text-left">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h2 style={{ textAlign: 'left' }} className="text-lg font-bold text-white text-left">
                    Manage Accounts
                  </h2>
                  <span className="text-[11px] font-semibold text-pink-300">
                    {accountsList.length} Linked
                  </span>
                </div>
                <p style={{ textAlign: 'left' }} className="text-slate-400 text-xs mb-4 text-left">
                  Switch active accounts, link a new account with name &amp; email, or remove secondary accounts.
                </p>

                <div className="space-y-3 text-left">
                  {accountsList.map((acc) => (
                    <div
                      key={acc.id}
                      className="flex items-center justify-between gap-2 p-3 bg-[#070514] border border-purple-500/30 rounded-xl text-sm"
                    >
                      <div className="text-left min-w-0">
                        <p className="font-medium text-white text-left truncate">{acc.name}</p>
                        <p className="text-[11px] text-slate-400 text-left truncate">{acc.email}</p>
                        <span className="text-xs text-pink-400 text-left">{acc.type}</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {acc.active ? (
                          <span className="text-xs bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-lg font-semibold">
                            Active
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSwitchAccount(acc.id)}
                            className="text-xs bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 border border-purple-400/40 px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition"
                          >
                            Switch
                          </button>
                        )}

                        {acc.type !== 'Primary' && (
                          <button
                            type="button"
                            onClick={() => handleRemoveAccount(acc.id)}
                            className="text-xs bg-rose-600/25 hover:bg-rose-600/45 text-rose-300 border border-rose-500/40 px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  {showAddAccountForm ? (
                    <form
                      onSubmit={handleAddLinkedAccount}
                      className="p-3.5 bg-[#070514] border border-pink-500/40 rounded-xl space-y-2.5 text-left"
                    >
                      <div>
                        <label className="text-[11px] text-slate-300 block mb-1 font-semibold">
                          Account Name
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Bharat Creator Account"
                          value={newAccountForm.name}
                          onChange={(e) => setNewAccountForm({ ...newAccountForm, name: e.target.value })}
                          className="w-full bg-[#120e26] border border-purple-500/35 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-300 block mb-1 font-semibold">
                          Email Address
                        </label>
                        <input
                          type="email"
                          placeholder="e.g. creator2@indiepulse.com"
                          value={newAccountForm.email}
                          onChange={(e) => setNewAccountForm({ ...newAccountForm, email: e.target.value })}
                          className="w-full bg-[#120e26] border border-purple-500/35 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-300 block mb-1 font-semibold">
                          Account Type
                        </label>
                        <select
                          value={newAccountForm.type}
                          onChange={(e) => setNewAccountForm({ ...newAccountForm, type: e.target.value })}
                          className="w-full bg-[#120e26] border border-purple-500/35 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-pink-500"
                        >
                          <option value="Secondary">Secondary</option>
                          <option value="Creator">Creator</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="submit"
                          className="flex-1 py-2 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 rounded-xl font-bold text-xs text-white cursor-pointer transition"
                        >
                          Link Account
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddAccountForm(false);
                            setNewAccountForm({ name: '', email: '', type: 'Secondary' });
                          }}
                          className="px-3 py-2 bg-[#120e26] hover:bg-purple-950/50 border border-purple-500/30 rounded-xl font-semibold text-xs text-slate-300 cursor-pointer transition"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAddAccountForm(true)}
                      className="w-full py-2.5 bg-[#070514] hover:bg-purple-950/40 border border-purple-500/30 rounded-xl font-semibold transition mt-2 cursor-pointer text-xs text-pink-400 text-center"
                    >
                      + Add Another Account
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}