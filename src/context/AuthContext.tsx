import React, { createContext, useContext, useState, useEffect } from 'react';
import type { UserInterest, BackgroundItem } from '../data/curatedBackgrounds';
import type { ClockStylePreset } from '../utils/themeAdapter';
import type { SoundEffectType, MusicTrack } from '../audio/soundEngine';
import {
  type CountdownEvent,
  type CountdownNote,
  type ClockCustomSettings,
  type AppMode,
  type PomodoroSettings,
  type AmbientMixState,
  type StudyStats,
  DEFAULT_COUNTDOWN_EVENTS,
  DEFAULT_CLOCK_CUSTOM_SETTINGS,
  DEFAULT_POMODORO_CLOCK_CUSTOM_SETTINGS,
  DEFAULT_POMODORO_SETTINGS,
  DEFAULT_AMBIENT_MIX,
  DEFAULT_STUDY_STATS,
  getLocalDateKey,
} from '../utils/countdown';
import { auth, db, isFirebaseConfigured } from '../firebase/config';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  sanitizeProfileForFirestore,
  restoreImagesFromStorage,
  deleteImageBlob,
} from '../utils/mediaStorage';

export interface UserCustomImage {
  id: string;
  name: string;
  url: string;
  collectionName: string;
  addedAt: number;
  storageKey?: string;
  thumbnailDataUrl?: string;
  isVideo?: boolean;
  isYouTube?: boolean;
  youTubeId?: string;
}

export interface SavedTheme {
  id: string;
  name: string;
  preset: ClockStylePreset;
  customSettings?: ClockCustomSettings;
  createdAt: number;
}

export interface JournalEntry {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  mood?: string;
  tags?: string[];
}

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  passwordHash?: string;
  avatar: string;
  createdAt: number;
  preferences: {
    interests: UserInterest[];
    activeCountdownId: string;
    includeYears: boolean;
    clockPreset: ClockStylePreset;
    soundType: SoundEffectType;
    isMuted: boolean;
    volume: number;
    ambientDrone: boolean;
    enable3d: boolean;
    customImages: UserCustomImage[];
    customCountdowns: CountdownEvent[];
    activeBackgroundId?: string;
    activeCustomImageUrl?: string;
    activeCustomImageId?: string;
    activeCustomMediaIsVideo?: boolean;
    activeCustomMediaIsYouTube?: boolean;
    activeCustomMediaYouTubeId?: string;
    clockCustomSettings?: ClockCustomSettings;
    autoRotate24h?: boolean;
    lastRotationTimestamp?: number;
    // Music & Audio Persistence
    musicVolume?: number;
    isMusicMuted?: boolean;
    currentMusicTrackId?: string;
    currentMusicYouTubeId?: string;
    isMusicPlaying?: boolean;
    customTickSoundName?: string;
    customMusicTracks?: MusicTrack[];
    // Saved Custom Themes
    savedThemes?: SavedTheme[];
    // Global Visual Journal
    journalEntries?: JournalEntry[];
    // Background Video & Motion Controls
    bgVideoVolume?: number;
    bgVideoMuted?: boolean;
    bgVideoPlaying?: boolean;
    bgVideoSpeed?: number;
    bgMotionEnabled?: boolean;
    // Cozy Pomodoro Mode, Ambient Mixer & Daily Study Stats
    appMode?: AppMode;
    pomodoroSettings?: PomodoroSettings;
    ambientMix?: AmbientMixState;
    studyStats?: StudyStats;
    // Independent Pomodoro Background, Music, Ticks & Clock Styling
    pomodoroBackgroundId?: string;
    pomodoroCustomImageUrl?: string;
    pomodoroCustomImageId?: string;
    pomodoroCustomMediaIsVideo?: boolean;
    pomodoroCustomMediaIsYouTube?: boolean;
    pomodoroCustomMediaYouTubeId?: string;
    pomodoroBgVideoVolume?: number;
    pomodoroBgVideoMuted?: boolean;
    pomodoroBgVideoPlaying?: boolean;
    pomodoroBgVideoSpeed?: number;
    pomodoroBgMotionEnabled?: boolean;
    pomodoroMusicTrackId?: string;
    pomodoroMusicYouTubeId?: string;
    pomodoroMusicVolume?: number;
    pomodoroIsMusicMuted?: boolean;
    pomodoroIsMusicPlaying?: boolean;
    pomodoroAmbientDrone?: boolean;
    pomodoroSoundType?: SoundEffectType;
    pomodoroClockVolume?: number;
    pomodoroClockMuted?: boolean;
    pomodoroClockPreset?: ClockStylePreset;
    pomodoroClockCustomSettings?: ClockCustomSettings;
  };
}

interface AuthContextType {
  currentUser: UserProfile | null;
  usersList: UserProfile[];
  login: (emailOrUsername: string, password?: string) => Promise<{ success: boolean; error?: string }>;
  signup: (email: string, password: string, username: string, avatar?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  updatePreferences: (partial: Partial<UserProfile['preferences']>) => void;
  addCustomImage: (img: Omit<UserCustomImage, 'id' | 'addedAt'> & { id?: string; isVideo?: boolean; isYouTube?: boolean; youTubeId?: string }) => void;
  removeCustomImage: (id: string) => void;
  saveRotationArtwork: (bg: BackgroundItem) => void;
  addCustomMusicTrack: (track: MusicTrack) => void;
  removeCustomMusicTrack: (id: string) => void;
  saveTheme: (theme: SavedTheme) => void;
  deleteSavedTheme: (id: string) => void;
  addJournalEntry: (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => void;
  updateJournalEntry: (entry: JournalEntry) => void;
  deleteJournalEntry: (id: string) => void;
  addCustomCountdown: (event: CountdownEvent) => void;
  updateCountdown: (event: CountdownEvent) => void;
  deleteCountdown: (id: string) => void;
  removeCustomCountdown: (id: string) => void;
  updateCountdownNotes: (countdownId: string, notes: CountdownNote[]) => void;
  updateClockCustomSettings: (settings: ClockCustomSettings) => void;
  recordStudySession: (minutes: number, incrementSessionCount?: boolean) => void;
  isFirebaseConfigured: boolean;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  signInWithGoogle: () => Promise<{ success: boolean; error?: string }>;
}

const STORAGE_KEY_USERS = 'avengers_doomsday_clock_users_v3';
const STORAGE_KEY_CURRENT = 'avengers_doomsday_clock_current_user_v3';

const DEFAULT_AVATARS = ['🛡️', '⚡', '👑', '👁️', '🪐', '🔮', '🤖', '💀', '🌌'];

export async function strongHash(str: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(str);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return 'sha256_' + hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

const DEFAULT_GUEST: UserProfile = {
  id: 'guest',
  username: 'Agent of Doom',
  email: 'guest@latveria.gov',
  avatar: '👑',
  createdAt: Date.now(),
  preferences: {
    interests: ['doom', 'marvel'],
    activeCountdownId: 'doomsday',
    includeYears: true,
    clockPreset: 'liquid_glass',
    soundType: 'doomsday',
    isMuted: false,
    volume: 0.6,
    ambientDrone: false,
    enable3d: true,
    customImages: [
      {
        id: 'sample_doom_1',
        name: 'Doctor Doom: Master of Science & Sorcery',
        url: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=2000&auto=format&fit=crop',
        collectionName: 'Latverian Royalty',
        addedAt: Date.now() - 100000,
      }
    ],
    customCountdowns: DEFAULT_COUNTDOWN_EVENTS,
    clockCustomSettings: DEFAULT_CLOCK_CUSTOM_SETTINGS,
    autoRotate24h: false,
    lastRotationTimestamp: Date.now(),
    // Audio defaults
    musicVolume: 0.5,
    isMusicMuted: false,
    currentMusicTrackId: 'doomsday-theme',
    isMusicPlaying: false,
    customMusicTracks: [],
    savedThemes: [],
    journalEntries: [],
    // Video background defaults
    bgVideoVolume: 0.7,
    bgVideoMuted: true,
    bgVideoPlaying: true,
    bgVideoSpeed: 1.0,
    // Cozy Pomodoro defaults (Independent from Countdown)
    appMode: 'countdown',
    pomodoroSettings: DEFAULT_POMODORO_SETTINGS,
    ambientMix: DEFAULT_AMBIENT_MIX,
    studyStats: DEFAULT_STUDY_STATS,
    pomodoroBackgroundId: 'cozy-seoul-sunrise',
    pomodoroBgVideoVolume: 0.7,
    pomodoroBgVideoMuted: true,
    pomodoroBgVideoPlaying: true,
    pomodoroBgVideoSpeed: 1.0,
    pomodoroMusicTrackId: 'marvel-lofi-chill',
    pomodoroMusicYouTubeId: 'jfKfPfyJRdk',
    pomodoroMusicVolume: 0.5,
    pomodoroIsMusicMuted: false,
    pomodoroIsMusicPlaying: false,
    pomodoroAmbientDrone: false,
    pomodoroSoundType: 'none',
    pomodoroClockVolume: 0.4,
    pomodoroClockMuted: false,
    pomodoroClockPreset: 'seoul_sunrise',
    pomodoroClockCustomSettings: DEFAULT_POMODORO_CLOCK_CUSTOM_SETTINGS,
  }
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    try {
      const savedCurrent = localStorage.getItem(STORAGE_KEY_CURRENT);
      if (savedCurrent) {
        const parsed = JSON.parse(savedCurrent);
        // Default upgrade: upgrade old 'doomsday' default or missing preset to 'liquid_glass'
        if (parsed.preferences && (parsed.preferences.clockPreset === 'doomsday' || !parsed.preferences.clockPreset)) {
          parsed.preferences.clockPreset = 'liquid_glass';
        }
        return { ...DEFAULT_GUEST, ...parsed, preferences: { ...DEFAULT_GUEST.preferences, ...parsed.preferences } };
      }
    } catch {}
    return DEFAULT_GUEST;
  });

  const [usersList, setUsersList] = useState<UserProfile[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_USERS);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {}
    return [DEFAULT_GUEST];
  });

  // Re-hydrate local IndexedDB media on initial load
  useEffect(() => {
    const hydrateMediaOnMount = async () => {
      try {
        if (currentUser?.preferences?.customImages?.length) {
          const restored = await restoreImagesFromStorage(currentUser.preferences.customImages);
          let activeUrl = currentUser.preferences.activeCustomImageUrl;
          const activeId = currentUser.preferences.activeCustomImageId;
          let isVideo = currentUser.preferences.activeCustomMediaIsVideo;
          let isYouTube = currentUser.preferences.activeCustomMediaIsYouTube;
          let youTubeId = currentUser.preferences.activeCustomMediaYouTubeId;
          if (activeId || activeUrl) {
            const matched = restored.find(
              i => (activeId && i.id === activeId) ||
                   (activeUrl && (i.id === activeUrl || i.storageKey === activeUrl || i.url === activeUrl))
            );
            if (matched) {
              activeUrl = matched.url;
              if (matched.isVideo !== undefined) isVideo = matched.isVideo;
              if (matched.isYouTube !== undefined) isYouTube = matched.isYouTube;
              if (matched.youTubeId) youTubeId = matched.youTubeId;
            }
          }
          let pomoUrl = currentUser.preferences.pomodoroCustomImageUrl;
          const pomoId = currentUser.preferences.pomodoroCustomImageId;
          let pomoIsVideo = currentUser.preferences.pomodoroCustomMediaIsVideo;
          let pomoIsYouTube = currentUser.preferences.pomodoroCustomMediaIsYouTube;
          let pomoYouTubeId = currentUser.preferences.pomodoroCustomMediaYouTubeId;
          if (pomoId || pomoUrl) {
            const matchedPomo = restored.find(
              i => (pomoId && i.id === pomoId) ||
                   (pomoUrl && (i.id === pomoUrl || i.storageKey === pomoUrl || i.url === pomoUrl))
            );
            if (matchedPomo) {
              pomoUrl = matchedPomo.url;
              if (matchedPomo.isVideo !== undefined) pomoIsVideo = matchedPomo.isVideo;
              if (matchedPomo.isYouTube !== undefined) pomoIsYouTube = matchedPomo.isYouTube;
              if (matchedPomo.youTubeId) pomoYouTubeId = matchedPomo.youTubeId;
            }
          }
          setCurrentUser(prev => ({
            ...prev,
            preferences: {
              ...prev.preferences,
              customImages: restored,
              activeCustomImageUrl: activeUrl,
              activeCustomMediaIsVideo: isVideo,
              activeCustomMediaIsYouTube: isYouTube,
              activeCustomMediaYouTubeId: youTubeId,
              pomodoroCustomImageUrl: pomoUrl,
              pomodoroCustomMediaIsVideo: pomoIsVideo,
              pomodoroCustomMediaIsYouTube: pomoIsYouTube,
              pomodoroCustomMediaYouTubeId: pomoYouTubeId,
            }
          }));
        }
      } catch (err) {
        console.warn('Failed to hydrate local media on mount:', err);
      }
    };
    hydrateMediaOnMount();
  }, []);

  useEffect(() => {
    const firestore = db;
    const authInstance = auth;
    if (!isFirebaseConfigured || !authInstance || !firestore) return;
    const unsubscribe = onAuthStateChanged(authInstance, async (user) => {
      if (user) {
        try {
          const docRef = doc(firestore, 'users', user.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const profile = docSnap.data() as UserProfile;
            if (profile.preferences?.customImages) {
              profile.preferences.customImages = await restoreImagesFromStorage(profile.preferences.customImages);
              if (profile.preferences.activeCustomImageUrl) {
                const activeImg = profile.preferences.customImages.find(
                  i => i.id === profile.preferences.activeCustomImageUrl || i.storageKey === profile.preferences.activeCustomImageUrl || i.url === profile.preferences.activeCustomImageUrl
                );
                if (activeImg) {
                  profile.preferences.activeCustomImageUrl = activeImg.url;
                }
              }
              if (profile.preferences.pomodoroCustomImageUrl) {
                const pomoImg = profile.preferences.customImages.find(
                  i => i.id === profile.preferences.pomodoroCustomImageUrl || i.storageKey === profile.preferences.pomodoroCustomImageUrl || i.url === profile.preferences.pomodoroCustomImageUrl
                );
                if (pomoImg) {
                  profile.preferences.pomodoroCustomImageUrl = pomoImg.url;
                }
              }
            }
            setCurrentUser(profile);
            setUsersList(prev => {
              const list = [...prev];
              const idx = list.findIndex(u => u.id === profile.id);
              if (idx >= 0) list[idx] = profile;
              else list.push(profile);
              return list;
            });
          }
        } catch (e) {
          console.error('Failed to load user profile from Firestore', e);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const saveToFirebase = async (profile: UserProfile) => {
    const firestore = db;
    if (isFirebaseConfigured && auth?.currentUser && firestore && profile.id !== 'guest') {
      try {
        const sanitized = sanitizeProfileForFirestore(profile);
        await setDoc(doc(firestore, 'users', profile.id), sanitized);
      } catch (e) {
        console.error('Failed to save to Firestore:', e);
      }
    }
  };

  useEffect(() => {
    try {
      const sanitized = sanitizeProfileForFirestore(currentUser);
      localStorage.setItem(STORAGE_KEY_CURRENT, JSON.stringify(sanitized));
      const updatedList = usersList.map(u => u.id === currentUser.id ? sanitized : u);
      if (!updatedList.some(u => u.id === currentUser.id)) {
        updatedList.push(sanitized);
      }
      localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(updatedList));
      setUsersList(updatedList);
      saveToFirebase(currentUser);
    } catch (e) {
      console.warn('Failed to save auth state locally:', e);
    }
  }, [currentUser]);

  const login = async (emailOrUsername: string, password?: string): Promise<{ success: boolean; error?: string }> => {
    const query = emailOrUsername.trim().toLowerCase();
    if (!query) return { success: false, error: 'Please enter your email or username' };

    if (isFirebaseConfigured && auth) {
      if (!password) return { success: false, error: 'Please enter your password' };
      try {
        const cred = await signInWithEmailAndPassword(auth, query, password);
        const firestore = db;
        if (firestore) {
          try {
            const docRef = doc(firestore, 'users', cred.user.uid);
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
              const profile = docSnap.data() as UserProfile;
              if (profile.preferences?.customImages) {
                profile.preferences.customImages = await restoreImagesFromStorage(profile.preferences.customImages);
                if (profile.preferences.activeCustomImageUrl) {
                  const activeImg = profile.preferences.customImages.find(
                    i => i.id === profile.preferences.activeCustomImageUrl || i.storageKey === profile.preferences.activeCustomImageUrl || i.url === profile.preferences.activeCustomImageUrl
                  );
                  if (activeImg) {
                    profile.preferences.activeCustomImageUrl = activeImg.url;
                  }
                }
                if (profile.preferences.pomodoroCustomImageUrl) {
                  const pomoImg = profile.preferences.customImages.find(
                    i => i.id === profile.preferences.pomodoroCustomImageUrl || i.storageKey === profile.preferences.pomodoroCustomImageUrl || i.url === profile.preferences.pomodoroCustomImageUrl
                  );
                  if (pomoImg) {
                    profile.preferences.pomodoroCustomImageUrl = pomoImg.url;
                  }
                }
              }
              setCurrentUser(profile);
            } else {
              const newProfile: UserProfile = {
                id: cred.user.uid,
                username: cred.user.displayName || query.split('@')[0] || 'Operative',
                email: cred.user.email || query,
                avatar: '👑',
                createdAt: Date.now(),
                preferences: { ...DEFAULT_GUEST.preferences },
              };
              setCurrentUser(newProfile);
            }
          } catch (fsErr) {
            console.warn('Firestore profile read permission warning:', fsErr);
            setCurrentUser({
              ...DEFAULT_GUEST,
              id: cred.user.uid,
              email: cred.user.email || query,
              username: cred.user.displayName || query.split('@')[0] || 'Operative',
            });
          }
        }
        return { success: true };
      } catch (e: any) {
        return { success: false, error: e.message || 'Firebase login failed' };
      }
    } else {
      const user = usersList.find(u =>
        (u.email && u.email.toLowerCase() === query) ||
        (u.username && u.username.toLowerCase() === query)
      );
      if (!user) return { success: false, error: 'No operative found with this email or username' };

      if (user.passwordHash && password) {
        const hashed = await strongHash(password);
        if (user.passwordHash !== hashed) {
          return { success: false, error: 'Incorrect password. Access denied.' };
        }
      } else if (user.passwordHash && !password) {
        return { success: false, error: 'Please enter your password' };
      }

      setCurrentUser(user);
      return { success: true };
    }
  };

  const signup = async (email: string, password: string, username: string, avatar?: string): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      return { success: false, error: 'Please provide a valid email address' };
    }
    if (!password || password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long' };
    }
    if (!cleanUsername) {
      return { success: false, error: 'Please choose a username' };
    }

    const randomAvatar = avatar || DEFAULT_AVATARS[Math.floor(Math.random() * DEFAULT_AVATARS.length)];

    const firestore = db;
    const authInstance = auth;
    if (isFirebaseConfigured && authInstance && firestore) {
      try {
        const userCred = await createUserWithEmailAndPassword(authInstance, cleanEmail, password);
        const newUser: UserProfile = {
          id: userCred.user.uid,
          username: cleanUsername,
          email: cleanEmail,
          avatar: randomAvatar,
          createdAt: Date.now(),
          preferences: { ...DEFAULT_GUEST.preferences },
        };
        try {
          await setDoc(doc(firestore, 'users', newUser.id), sanitizeProfileForFirestore(newUser));
        } catch (fsErr) {
          console.warn('Firestore doc write permission warning:', fsErr);
        }
        setCurrentUser(newUser);
        return { success: true };
      } catch (e: any) {
        return { success: false, error: e.message || 'Firebase signup failed' };
      }
    } else {
      const existingEmail = usersList.find(u => u.email?.toLowerCase() === cleanEmail && u.id !== 'guest');
      if (existingEmail) return { success: false, error: 'An account with this email already exists' };

      const hashed = await strongHash(password);
      const newUser: UserProfile = {
        id: `user_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        username: cleanUsername,
        email: cleanEmail,
        passwordHash: hashed,
        avatar: randomAvatar,
        createdAt: Date.now(),
        preferences: { ...DEFAULT_GUEST.preferences },
      };
      setCurrentUser(newUser);
      return { success: true };
    }
  };

  const logout = async () => {
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    }
    setCurrentUser(DEFAULT_GUEST);
  };

  const resetPassword = async (email: string): Promise<{ success: boolean; error?: string }> => {
    if (!isFirebaseConfigured || !auth) return { success: false, error: 'Firebase is not configured' };
    try {
      await sendPasswordResetEmail(auth, email);
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message || 'Failed to send reset email' };
    }
  };

  const signInWithGoogle = async (): Promise<{ success: boolean; error?: string }> => {
    const firestore = db;
    const authInstance = auth;
    if (!isFirebaseConfigured || !authInstance || !firestore) return { success: false, error: 'Firebase is not configured' };
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(authInstance, provider);
      const user = result.user;
      
      try {
        const docRef = doc(firestore, 'users', user.uid);
        const docSnap = await getDoc(docRef);
        
        if (!docSnap.exists()) {
          const newUser: UserProfile = {
            id: user.uid,
            username: user.displayName || 'Google Operative',
            email: user.email || '',
            avatar: DEFAULT_AVATARS[0],
            createdAt: Date.now(),
            preferences: { ...DEFAULT_GUEST.preferences },
          };
          try {
            await setDoc(docRef, sanitizeProfileForFirestore(newUser));
          } catch (writeErr) {
            console.warn('Firestore user doc write warning:', writeErr);
          }
          setCurrentUser(newUser);
        } else {
          const profile = docSnap.data() as UserProfile;
          if (profile.preferences?.customImages) {
            profile.preferences.customImages = await restoreImagesFromStorage(profile.preferences.customImages);
            if (profile.preferences.activeCustomImageUrl) {
              const activeImg = profile.preferences.customImages.find(
                i => i.id === profile.preferences.activeCustomImageUrl || i.storageKey === profile.preferences.activeCustomImageUrl || i.url === profile.preferences.activeCustomImageUrl
              );
              if (activeImg) {
                profile.preferences.activeCustomImageUrl = activeImg.url;
              }
            }
            if (profile.preferences.pomodoroCustomImageUrl) {
              const pomoImg = profile.preferences.customImages.find(
                i => i.id === profile.preferences.pomodoroCustomImageUrl || i.storageKey === profile.preferences.pomodoroCustomImageUrl || i.url === profile.preferences.pomodoroCustomImageUrl
              );
              if (pomoImg) {
                profile.preferences.pomodoroCustomImageUrl = pomoImg.url;
              }
            }
          }
          setCurrentUser(profile);
        }
      } catch (fsErr) {
        console.warn('Firestore profile read/write permission warning:', fsErr);
        setCurrentUser({
          ...DEFAULT_GUEST,
          id: user.uid,
          email: user.email || '',
          username: user.displayName || 'Google Operative',
        });
      }
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message || 'Google sign-in failed' };
    }
  };

  const updatePreferences = (partial: Partial<UserProfile['preferences']>) => {
    setCurrentUser(prev => ({ ...prev, preferences: { ...prev.preferences, ...partial } }));
  };

  const addCustomImage = (img: Omit<UserCustomImage, 'id' | 'addedAt'> & { id?: string; isVideo?: boolean; isYouTube?: boolean; youTubeId?: string }) => {
    const newImage: UserCustomImage = {
      ...img,
      id: img.id || `img_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      addedAt: Date.now(),
      isVideo: img.isVideo,
      isYouTube: img.isYouTube,
      youTubeId: img.youTubeId,
    };
    setCurrentUser(prev => {
      const isPomodoro = prev.preferences.appMode === 'pomodoro';
      const nextCustomImages = [newImage, ...prev.preferences.customImages.filter(i => i.id !== newImage.id)];
      if (isPomodoro) {
        return {
          ...prev,
          preferences: {
            ...prev.preferences,
            customImages: nextCustomImages,
            pomodoroCustomImageUrl: newImage.url,
            pomodoroCustomImageId: newImage.id,
            pomodoroCustomMediaIsVideo: newImage.isVideo,
            pomodoroCustomMediaIsYouTube: newImage.isYouTube,
            pomodoroCustomMediaYouTubeId: newImage.youTubeId,
            pomodoroBackgroundId: undefined,
          },
        };
      }
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          customImages: nextCustomImages,
          activeCustomImageUrl: newImage.url,
          activeCustomImageId: newImage.id,
          activeCustomMediaIsVideo: newImage.isVideo,
          activeCustomMediaIsYouTube: newImage.isYouTube,
          activeCustomMediaYouTubeId: newImage.youTubeId,
          activeBackgroundId: undefined,
        },
      };
    });
  };

  const removeCustomImage = (id: string) => {
    deleteImageBlob(id).catch(console.warn);
    setCurrentUser(prev => {
      const targetUrl = prev.preferences.customImages.find(i => i.id === id)?.url;
      const filtered = prev.preferences.customImages.filter(img => img.id !== id);
      const isCurrentActive = prev.preferences.activeCustomImageUrl === targetUrl;
      const isPomoActive = prev.preferences.pomodoroCustomImageUrl === targetUrl;
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          customImages: filtered,
          activeCustomImageUrl: isCurrentActive ? undefined : prev.preferences.activeCustomImageUrl,
          pomodoroCustomImageUrl: isPomoActive ? undefined : prev.preferences.pomodoroCustomImageUrl,
        }
      };
    });
  };

  const saveRotationArtwork = (bg: BackgroundItem) => {
    const isVid = Boolean(bg.isVideo);
    const isYt = Boolean(bg.isYouTube);
    addCustomImage({
      name: bg.title || 'Saved Rotating Artwork',
      url: bg.videoUrl || bg.imageUrl,
      collectionName: 'Rotation Archive',
      isVideo: isVid,
      isYouTube: isYt,
      youTubeId: bg.youTubeId,
      thumbnailDataUrl: bg.imageUrl,
    });
  };

  const addCustomMusicTrack = (track: MusicTrack) => {
    const newTrack: MusicTrack = {
      ...track,
      id: track.id || `custom_music_${Date.now()}`,
      isCustom: true,
    };
    setCurrentUser(prev => {
      const existing = prev.preferences.customMusicTracks || [];
      const updated = [newTrack, ...existing.filter(t => t.id !== newTrack.id)];
      const isPomodoro = prev.preferences.appMode === 'pomodoro';
      if (isPomodoro) {
        return {
          ...prev,
          preferences: {
            ...prev.preferences,
            customMusicTracks: updated,
            pomodoroMusicTrackId: newTrack.id,
            pomodoroMusicYouTubeId: newTrack.isYouTube ? newTrack.youTubeId : undefined,
          },
        };
      }
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          customMusicTracks: updated,
          currentMusicTrackId: newTrack.id,
          currentMusicYouTubeId: newTrack.isYouTube ? newTrack.youTubeId : undefined,
        }
      };
    });
  };

  const removeCustomMusicTrack = (id: string) => {
    setCurrentUser(prev => {
      const existing = prev.preferences.customMusicTracks || [];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          customMusicTracks: existing.filter(t => t.id !== id),
        }
      };
    });
  };

  const saveTheme = (theme: SavedTheme) => {
    const newTheme: SavedTheme = {
      ...theme,
      id: theme.id || `theme_${Date.now()}`,
      createdAt: theme.createdAt || Date.now(),
    };
    setCurrentUser(prev => {
      const existing = prev.preferences.savedThemes || [];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          savedThemes: [newTheme, ...existing.filter(t => t.id !== newTheme.id)],
          clockPreset: newTheme.preset,
          clockCustomSettings: newTheme.customSettings || prev.preferences.clockCustomSettings,
        }
      };
    });
  };

  const deleteSavedTheme = (id: string) => {
    setCurrentUser(prev => {
      const existing = prev.preferences.savedThemes || [];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          savedThemes: existing.filter(t => t.id !== id),
        }
      };
    });
  };

  const addJournalEntry = (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => {
    const newEntry: JournalEntry = {
      ...entry,
      id: `journal_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: Date.now(),
    };
    setCurrentUser(prev => {
      const existing = prev.preferences.journalEntries || [];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          journalEntries: [newEntry, ...existing],
        }
      };
    });
  };

  const updateJournalEntry = (updated: JournalEntry) => {
    setCurrentUser(prev => {
      const existing = prev.preferences.journalEntries || [];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          journalEntries: existing.map(e => e.id === updated.id ? updated : e),
        }
      };
    });
  };

  const deleteJournalEntry = (id: string) => {
    setCurrentUser(prev => {
      const existing = prev.preferences.journalEntries || [];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          journalEntries: existing.filter(e => e.id !== id),
        }
      };
    });
  };

  const addCustomCountdown = (event: CountdownEvent) => {
    setCurrentUser(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        customCountdowns: [...prev.preferences.customCountdowns, event],
        activeCountdownId: event.id,
      }
    }));
  };

  const updateCountdown = (updatedEvent: CountdownEvent) => {
    setCurrentUser(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        customCountdowns: prev.preferences.customCountdowns.map(e =>
          e.id === updatedEvent.id ? updatedEvent : e
        ),
      }
    }));
  };

  const deleteCountdown = (id: string) => {
    setCurrentUser(prev => {
      const filtered = prev.preferences.customCountdowns.filter(e => e.id !== id);
      const nextActiveId = prev.preferences.activeCountdownId === id
        ? (filtered[0]?.id || 'doomsday')
        : prev.preferences.activeCountdownId;

      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          customCountdowns: filtered.length > 0 ? filtered : [
            {
              id: 'doomsday',
              title: 'AVENGERS: DOOMSDAY',
              subtitle: 'THE DOOMSDAY CLOCK IS TICKING',
              targetDate: '2026-12-18T00:00:00',
              category: 'marvel',
              themePreset: 'doomsday',
              notes: [],
            }
          ],
          activeCountdownId: nextActiveId,
        }
      };
    });
  };

  const updateCountdownNotes = (countdownId: string, notes: CountdownNote[]) => {
    setCurrentUser(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        customCountdowns: prev.preferences.customCountdowns.map(e =>
          e.id === countdownId ? { ...e, notes } : e
        ),
      }
    }));
  };

  const updateClockCustomSettings = (settings: ClockCustomSettings) => {
    setCurrentUser(prev => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        clockCustomSettings: settings,
      }
    }));
  };

  const recordStudySession = (minutes: number, incrementSessionCount: boolean = true) => {
    const safeMinutes = Math.max(0, Math.round(minutes));
    if (safeMinutes <= 0 && !incrementSessionCount) return;

    const todayKey = getLocalDateKey();
    const yd = new Date();
    yd.setDate(yd.getDate() - 1);
    const yesterdayKey = getLocalDateKey(yd);

    setCurrentUser(prev => {
      const existingStats = prev.preferences.studyStats || DEFAULT_STUDY_STATS;
      const records = [...(existingStats.records || [])];
      const idx = records.findIndex(r => r.dateKey === todayKey);

      if (idx >= 0) {
        records[idx] = {
          ...records[idx],
          focusedMinutes: records[idx].focusedMinutes + safeMinutes,
          completedSessions: records[idx].completedSessions + (incrementSessionCount ? 1 : 0),
        };
      } else {
        records.push({
          dateKey: todayKey,
          focusedMinutes: safeMinutes,
          completedSessions: incrementSessionCount ? 1 : 0,
        });
      }

      // Keep rolling 90 days sorted chronologically to keep Firestore doc compact
      const trimmedRecords = records
        .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
        .slice(-90);

      let nextStreak = existingStats.currentStreakDays || 0;
      if (existingStats.lastStudyDate === todayKey) {
        nextStreak = Math.max(1, nextStreak);
      } else if (existingStats.lastStudyDate === yesterdayKey) {
        nextStreak = Math.max(1, nextStreak + 1);
      } else {
        nextStreak = 1;
      }

      const nextLongest = Math.max(existingStats.longestStreakDays || 0, nextStreak);

      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          studyStats: {
            records: trimmedRecords,
            currentStreakDays: nextStreak,
            longestStreakDays: nextLongest,
            lastStudyDate: todayKey,
          },
        },
      };
    });
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        usersList,
        login,
        signup,
        logout,
        updatePreferences,
        addCustomImage,
        removeCustomImage,
        saveRotationArtwork,
        addCustomMusicTrack,
        removeCustomMusicTrack,
        saveTheme,
        deleteSavedTheme,
        addJournalEntry,
        updateJournalEntry,
        deleteJournalEntry,
        addCustomCountdown,
        updateCountdown,
        deleteCountdown,
        removeCustomCountdown: deleteCountdown,
        updateCountdownNotes,
        updateClockCustomSettings,
        recordStudySession,
        isFirebaseConfigured,
        resetPassword,
        signInWithGoogle
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
