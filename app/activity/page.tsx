'use client';

import Link from 'next/link';
import { useState, useEffect, useCallback } from 'react';

interface ActivityGameItem {
  id: string;
  title: string;
  genre: string;
  developer: string;
  timestamp: string;
  liked: boolean;
  favorite: boolean;
  playUrl: string;
}

const DEFAULT_ACTIVITY_GAMES: ActivityGameItem[] = [
  {
    id: 'cyber-nexus-rpg',
    title: 'Cyber Nexus // RPG',
    genre: 'Action RPG',
    developer: 'IndieStudio',
    timestamp: 'Liked 2 hours ago • Game',
    liked: true,
    favorite: true,
    playUrl: '/games/cyber-nexus-rpg',
  },
  {
    id: 'neon-protocol-zero',
    title: 'Neon Protocol Zero',
    genre: 'Cyber Action',
    developer: 'PulseWorks',
    timestamp: 'Liked yesterday • Game',
    liked: true,
    favorite: true,
    playUrl: '/games/neon-protocol-zero',
  },
];

const GAME_ACTIVITY_STORAGE_KEYS = [
  'indiePulse_game_likes_favorites_v1',
  'indiePulse_liked_games_v1',
  'indiePulse_favorite_games_v1',
];

export default function YourActivityPage() {
  const [selectedView, setSelectedView] = useState<string | null>(null);
  const [likesFilter, setLikesFilter] = useState<'all' | 'liked' | 'favorites'>('all');
  const [likesSearchQuery, setLikesSearchQuery] = useState('');
  const [activityGames, setActivityGames] = useState<ActivityGameItem[]>(DEFAULT_ACTIVITY_GAMES);
  const [liveStatusMessage, setLiveStatusMessage] = useState('');

  const normalizeGamesList = useCallback((rawList: any[]): ActivityGameItem[] => {
    return rawList
      .filter((item: any) => item && (item.liked || item.favorite))
      .map((item: any, idx: number) => ({
        id: String(item.id ?? item.slug ?? `game_${idx}`),
        title: String(item.title ?? item.name ?? `Game ${idx + 1}`),
        genre: String(item.genre ?? 'Indie Game'),
        developer: String(item.developer ?? item.studio ?? 'IndiePulse Creator'),
        timestamp: String(item.timestamp ?? 'Updated just now • Game'),
        liked: Boolean(item.liked),
        favorite: Boolean(item.favorite),
        playUrl:
          typeof item.playUrl === 'string' && item.playUrl.trim()
            ? item.playUrl
            : `/games/${encodeURIComponent(String(item.id ?? item.slug ?? `game_${idx}`))}`,
      }));
  }, []);

  const syncLiveGamesFromStorage = useCallback(() => {
    try {
      const savedPrimary = localStorage.getItem('indiePulse_game_likes_favorites_v1');
      if (savedPrimary) {
        const parsed = JSON.parse(savedPrimary);
        if (Array.isArray(parsed)) {
          const normalized = normalizeGamesList(parsed);
          setActivityGames(normalized.length > 0 ? normalized : DEFAULT_ACTIVITY_GAMES);
          return;
        }
      }

      // Check secondary liked/favorite keys if primary isn't initialized yet
      const likedRaw = localStorage.getItem('indiePulse_liked_games_v1');
      const favRaw = localStorage.getItem('indiePulse_favorite_games_v1');
      if (likedRaw || favRaw) {
        const likedArr: any[] = likedRaw ? JSON.parse(likedRaw) : [];
        const favArr: any[] = favRaw ? JSON.parse(favRaw) : [];
        const mapById = new Map<string, ActivityGameItem>();

        [...likedArr, ...favArr].forEach((raw, idx) => {
          const id = String(raw?.id ?? raw?.slug ?? raw?.title ?? `item_${idx}`);
          const existing = mapById.get(id);
          const isLiked =
            Boolean(raw?.liked) ||
            likedArr.some((l) => String(l?.id ?? l?.slug ?? l?.title) === id);
          const isFav =
            Boolean(raw?.favorite) ||
            favArr.some((f) => String(f?.id ?? f?.slug ?? f?.title) === id);

          if (!isLiked && !isFav) return;

          mapById.set(id, {
            id,
            title: String(raw?.title ?? raw?.name ?? existing?.title ?? `Game ${idx + 1}`),
            genre: String(raw?.genre ?? existing?.genre ?? 'Indie Game'),
            developer: String(raw?.developer ?? raw?.studio ?? existing?.developer ?? 'IndiePulse Creator'),
            timestamp: String(raw?.timestamp ?? existing?.timestamp ?? 'Synced live • Game'),
            liked: isLiked,
            favorite: isFav,
            playUrl:
              typeof raw?.playUrl === 'string' && raw.playUrl.trim()
                ? raw.playUrl
                : `/games/${encodeURIComponent(id)}`,
          });
        });

        const merged = Array.from(mapById.values());
        setActivityGames(merged.length > 0 ? merged : DEFAULT_ACTIVITY_GAMES);
      }
    } catch {
      // Safe fallback to current state
    }
  }, [normalizeGamesList]);

  const syncLiveGamesFromDatabase = useCallback(async () => {
    try {
      const res = await fetch('/api/account/activity', { method: 'GET', cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const dbGames = Array.isArray(data?.games)
        ? data.games
        : Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data)
        ? data
        : null;
      if (dbGames) {
        const normalized = normalizeGamesList(dbGames);
        if (normalized.length > 0) {
          setActivityGames(normalized);
          try {
            localStorage.setItem('indiePulse_game_likes_favorites_v1', JSON.stringify(normalized));
            localStorage.setItem(
              'indiePulse_liked_games_v1',
              JSON.stringify(normalized.filter((g) => g.liked))
            );
            localStorage.setItem(
              'indiePulse_favorite_games_v1',
              JSON.stringify(normalized.filter((g) => g.favorite))
            );
          } catch {
            // Safe storage sync
          }
        }
      }
    } catch {
      // Safe fallback when backend endpoint is offline
    }
  }, [normalizeGamesList]);

  const persistLiveGamesToStorage = useCallback(async (nextGames: ActivityGameItem[]) => {
    try {
      localStorage.setItem('indiePulse_game_likes_favorites_v1', JSON.stringify(nextGames));
      localStorage.setItem(
        'indiePulse_liked_games_v1',
        JSON.stringify(nextGames.filter((g) => g.liked))
      );
      localStorage.setItem(
        'indiePulse_favorite_games_v1',
        JSON.stringify(nextGames.filter((g) => g.favorite))
      );
      window.dispatchEvent(
        new CustomEvent('indiepulse:game-likes-updated', { detail: nextGames })
      );
      window.dispatchEvent(new Event('storage'));
    } catch {
      // Safe storage write
    }

    const dbPayload = {
      games: nextGames,
      likedGames: nextGames.filter((g) => g.liked),
      favoriteGames: nextGames.filter((g) => g.favorite),
      updatedAt: new Date().toISOString(),
    };

    try {
      const primaryRes = await fetch('/api/account/activity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dbPayload),
      });
      if (!primaryRes.ok) {
        await fetch('/api/activity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dbPayload),
        });
      }
    } catch {
      // Safe fallback when backend endpoint is offline
    }
  }, []);

  useEffect(() => {
    syncLiveGamesFromStorage();
    syncLiveGamesFromDatabase();
    const handleCustomSync = () => syncLiveGamesFromStorage();
    window.addEventListener('storage', handleCustomSync);
    window.addEventListener('focus', handleCustomSync);
    window.addEventListener('indiepulse:game-likes-updated', handleCustomSync);
    window.addEventListener('indiepulse:game-favorites-updated', handleCustomSync);
    return () => {
      window.removeEventListener('storage', handleCustomSync);
      window.removeEventListener('focus', handleCustomSync);
      window.removeEventListener('indiepulse:game-likes-updated', handleCustomSync);
      window.removeEventListener('indiepulse:game-favorites-updated', handleCustomSync);
    };
  }, [syncLiveGamesFromStorage, syncLiveGamesFromDatabase]);

  const showToast = (msg: string) => {
    setLiveStatusMessage(msg);
    setTimeout(() => {
      setLiveStatusMessage((prev) => (prev === msg ? '' : prev));
    }, 2400);
  };

  const handleToggleLike = (gameId: string) => {
    const nextGames = activityGames
      .map((game) => {
        if (game.id !== gameId) return game;
        const nextLiked = !game.liked;
        showToast(
          nextLiked
            ? `Liked ${game.title}`
            : `Removed like from ${game.title}`
        );
        return {
          ...game,
          liked: nextLiked,
          timestamp: nextLiked ? 'Liked just now • Game' : 'Updated just now • Game',
        };
      })
      .filter((game) => game.liked || game.favorite);

    setActivityGames(nextGames);
    persistLiveGamesToStorage(nextGames);
  };

  const handleToggleFavorite = (gameId: string) => {
    const nextGames = activityGames
      .map((game) => {
        if (game.id !== gameId) return game;
        const nextFavorite = !game.favorite;
        showToast(
          nextFavorite
            ? `Saved ${game.title} to Favorites`
            : `Removed ${game.title} from Favorites`
        );
        return {
          ...game,
          favorite: nextFavorite,
          timestamp: nextFavorite ? 'Favorited just now • Game' : 'Updated just now • Game',
        };
      })
      .filter((game) => game.liked || game.favorite);

    setActivityGames(nextGames);
    persistLiveGamesToStorage(nextGames);
  };

  const handleRemoveGameActivity = (gameId: string) => {
    const target = activityGames.find((g) => g.id === gameId);
    const nextGames = activityGames.filter((g) => g.id !== gameId);
    setActivityGames(nextGames);
    persistLiveGamesToStorage(nextGames);
    if (target) {
      showToast(`Removed ${target.title}`);
    }
  };

  const totalLikedCount = activityGames.filter((g) => g.liked).length;
  const totalFavoritesCount = activityGames.filter((g) => g.favorite).length;

  const filteredGames = activityGames.filter((game) => {
    if (likesFilter === 'liked' && !game.liked) return false;
    if (likesFilter === 'favorites' && !game.favorite) return false;
    if (likesSearchQuery.trim()) {
      const q = likesSearchQuery.trim().toLowerCase();
      const matchTitle = game.title.toLowerCase().includes(q);
      const matchGenre = game.genre.toLowerCase().includes(q);
      const matchDev = game.developer.toLowerCase().includes(q);
      if (!matchTitle && !matchGenre && !matchDev) return false;
    }
    return true;
  });

  const renderContent = () => {
    switch (selectedView) {
      case 'likes':
        return (
          <div className="text-left space-y-4">
            <div className="flex flex-col gap-2 text-left">
              <h2 className="text-xl font-bold text-white text-left">Game Likes & Favorites</h2>
              <div className="flex items-center gap-4 text-xs text-slate-300 text-left">
                <span className="text-left">
                  Liked: <strong className="text-pink-400">{totalLikedCount}</strong>
                </span>
                <span className="text-left">
                  Favorites: <strong className="text-amber-300">{totalFavoritesCount}</strong>
                </span>
              </div>
            </div>

            {liveStatusMessage && (
              <div className="px-3 py-2 rounded-xl bg-pink-500/15 border border-pink-500/40 text-xs font-semibold text-pink-200 text-left">
                {liveStatusMessage}
              </div>
            )}

            {/* Search Input */}
            <div className="text-left">
              <input
                type="text"
                value={likesSearchQuery}
                onChange={(e) => setLikesSearchQuery(e.target.value)}
                placeholder="Search game, genre, or studio..."
                className="w-full bg-[#070514] border border-slate-700/80 focus:border-pink-500 rounded-xl px-3.5 py-2 text-xs text-white text-left focus:outline-none"
              />
            </div>

            {/* Filter Tabs (Single clean row on both mobile & laptop) */}
            <div className="flex items-center gap-2 overflow-x-auto text-left">
              <button
                type="button"
                onClick={() => setLikesFilter('all')}
                style={{ width: 'fit-content', flex: '0 0 auto' }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 whitespace-nowrap text-left ${
                  likesFilter === 'all'
                    ? 'bg-pink-600/30 border-pink-500 text-pink-200'
                    : 'bg-slate-800/70 border-slate-700/60 text-slate-300 hover:text-white'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setLikesFilter('liked')}
                style={{ width: 'fit-content', flex: '0 0 auto' }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 whitespace-nowrap text-left ${
                  likesFilter === 'liked'
                    ? 'bg-pink-600/30 border-pink-500 text-pink-200'
                    : 'bg-slate-800/70 border-slate-700/60 text-slate-300 hover:text-white'
                }`}
              >
                ❤️ Liked
              </button>
              <button
                type="button"
                onClick={() => setLikesFilter('favorites')}
                style={{ width: 'fit-content', flex: '0 0 auto' }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 whitespace-nowrap text-left ${
                  likesFilter === 'favorites'
                    ? 'bg-pink-600/30 border-pink-500 text-pink-200'
                    : 'bg-slate-800/70 border-slate-700/60 text-slate-300 hover:text-white'
                }`}
              >
                ⭐ Favorites
              </button>
            </div>

            {filteredGames.length === 0 ? (
              <div className="p-5 bg-slate-800/80 rounded-xl border border-slate-700/50 space-y-2 text-left">
                <div className="text-sm font-bold text-white text-left">
                  No liked or favorited games yet — Explore Games
                </div>
                <p className="text-xs text-slate-400 text-left">
                  Like or bookmark games across IndiePulse to manage them live here.
                </p>
                <div className="pt-1 text-left">
                  <Link
                    href="/games"
                    style={{ width: 'fit-content', flex: '0 0 auto' }}
                    className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-pink-600 to-purple-600 text-white text-xs font-bold text-left"
                  >
                    Explore Games
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-left">
                {filteredGames.map((game) => (
                  <div
                    key={game.id}
                    className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 space-y-3 text-left"
                  >
                    <div className="space-y-1 text-left">
                      <div className="text-sm font-bold text-white text-left">{game.title}</div>
                      <div className="text-xs text-slate-300 text-left">
                        {game.genre} • {game.developer}
                      </div>
                      <div className="text-xs text-pink-400 text-left">{game.timestamp}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-left">
                      <Link
                        href={game.playUrl}
                        style={{ width: 'fit-content', flex: '0 0 auto' }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-300 text-xs font-bold transition shrink-0 whitespace-nowrap text-left"
                      >
                        <span>▶</span>
                        <span>Play Now</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => handleToggleLike(game.id)}
                        style={{ width: 'fit-content', flex: '0 0 auto' }}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap text-left ${
                          game.liked
                            ? 'bg-pink-600/25 border-pink-500/60 text-pink-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-300'
                        }`}
                      >
                        <span>❤️</span>
                        <span>{game.liked ? 'Liked' : 'Like'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(game.id)}
                        style={{ width: 'fit-content', flex: '0 0 auto' }}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap text-left ${
                          game.favorite
                            ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-300'
                        }`}
                      >
                        <span>⭐</span>
                        <span>{game.favorite ? 'Favorited' : 'Favorite'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveGameActivity(game.id)}
                        style={{ width: 'fit-content', flex: '0 0 auto' }}
                        className="inline-flex items-center px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-xs font-semibold transition cursor-pointer shrink-0 whitespace-nowrap text-left"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      case 'reviews':
        return (
          <div className="text-left">
            <h2 className="text-xl font-bold text-white mb-4 text-left">Reviews & Ratings</h2>
            <div className="space-y-3 text-left">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left">
                <div className="flex justify-between items-center mb-1 text-left">
                  <span className="text-sm font-bold text-white text-left">Quantum Runner 3D</span>
                  <span className="text-xs">⭐️⭐️⭐️⭐️⭐️</span>
                </div>
                <p className="text-xs text-slate-300 text-left">"Absolute masterpiece of indie arcade design!"</p>
              </div>
            </div>
          </div>
        );
      case 'comments':
        return (
          <div className="text-left">
            <h2 className="text-xl font-bold text-white mb-4 text-left">Comments & DevLogs</h2>
            <div className="space-y-3 text-left">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left">
                <div className="text-xs text-slate-400 mb-1 text-left">On DevLog #4</div>
                <p className="text-xs text-slate-200 text-left">"Amazing lighting effects! Can't wait for the full release."</p>
              </div>
            </div>
          </div>
        );
      case 'published':
        return (
          <div className="text-left">
            <h2 className="text-xl font-bold text-white mb-4 text-left">Published Games</h2>
            <div className="space-y-3 text-left">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 flex justify-between items-center text-left">
                <div className="text-left">
                  <div className="text-sm font-bold text-white text-left">Cyber Nexus // RPG</div>
                  <div className="text-xs text-slate-400 mt-1 text-left">Total Plays: 1.2k</div>
                </div>
                <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-lg text-xs font-bold shrink-0">
                  Live
                </span>
              </div>
            </div>
          </div>
        );
      case 'posts':
        return (
          <div className="text-left">
            <h2 className="text-xl font-bold text-white mb-4 text-left">Community Posts</h2>
            <div className="space-y-3 text-left">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left">
                <div className="text-sm font-medium text-white mb-2 text-left">"Just integrated dynamic lighting and shadow effects..."</div>
                <div className="text-xs text-pink-400 font-bold text-left">❤️ 42 Likes • 12 Comments</div>
              </div>
            </div>
          </div>
        );
      case 'devlogs':
        return (
          <div className="text-left">
            <h2 className="text-xl font-bold text-white mb-4 text-left">DevLogs (Developer Logs)</h2>
            <div className="space-y-3 text-left">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left">
                <div className="text-sm font-bold text-white text-left">DevLog #4: Lighting Setup</div>
                <div className="text-xs text-slate-400 mt-1 text-left">Published 3 days ago</div>
              </div>
            </div>
          </div>
        );
      case 'history':
        return (
          <div className="text-left">
            <h2 className="text-xl font-bold text-white mb-4 text-left">Play History</h2>
            <div className="space-y-3 text-left">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 flex justify-between text-left">
                <span className="text-sm font-bold text-white text-left">Quantum Runner 3D</span>
                <span className="text-xs text-slate-400 text-left">Today, 4:30 PM</span>
              </div>
            </div>
          </div>
        );
      case 'quests':
        return (
          <div className="text-left">
            <h2 className="text-xl font-bold text-white mb-4 text-left">Earned Badges & Quests</h2>
            <div className="space-y-3 text-left">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left">
                <div className="text-sm font-bold text-white text-left">🏆 Core Drive 2 Master</div>
                <div className="text-xs text-slate-400 mt-1 text-left">Unlocked by publishing 1st game build.</div>
              </div>
            </div>
          </div>
        );
      case 'saved':
        return (
          <div className="text-left">
            <h2 className="text-xl font-bold text-white mb-4 text-left">Saved / Bookmarked Projects</h2>
            <div className="space-y-3 text-left">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left">
                <div className="text-sm font-bold text-white text-left">Neon Protocol Zero</div>
                <div className="text-xs text-slate-400 mt-1 text-left">Bookmarked for offline testing</div>
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <main
      style={{ textAlign: 'left' }}
      className="min-h-screen bg-[#070514] text-white flex flex-col px-4 py-8 max-w-2xl mx-auto w-full relative select-none text-left"
    >
      <div className="absolute top-0 left-1/4 w-80 h-80 bg-pink-600/15 rounded-full blur-[100px] pointer-events-none"></div>

      {/* Header & Back Button (Tap-size locked on left side for both mobile & laptop) */}
      <div className="flex flex-col items-start gap-4 mb-6 text-left w-full">
        {selectedView ? (
          <button
            type="button"
            onClick={() => setSelectedView(null)}
            style={{ width: 'fit-content', maxWidth: 'max-content', flex: '0 0 auto' }}
            className="self-start w-fit inline-flex items-center justify-center shrink-0 px-4 py-1.5 rounded-full bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white text-xs font-bold shadow-[0_0_15px_rgba(236,72,153,0.4)] border border-pink-400/40 transition-all cursor-pointer text-left"
          >
            Back
          </button>
        ) : (
          <Link
            href="/menu"
            style={{ width: 'fit-content', maxWidth: 'max-content', flex: '0 0 auto' }}
            className="self-start w-fit inline-flex items-center justify-center shrink-0 px-4 py-1.5 rounded-full bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white text-xs font-bold shadow-[0_0_15px_rgba(236,72,153,0.4)] border border-pink-400/40 transition-all cursor-pointer text-left"
          >
            Back
          </Link>
        )}

        <h1 className="text-2xl font-black tracking-wide text-white text-left w-full">
          {selectedView ? 'Activity Details' : 'Your Activity'}
        </h1>
        <p className="text-xs text-slate-300 text-left w-full">
          {selectedView ? 'Detailed view of your selected activity log.' : 'Manage your game interactions, published content, and play history across IndiePulse.'}
        </p>
      </div>

      {/* Dynamic View Container */}
      {selectedView ? (
        <div className="bg-slate-900/90 border border-pink-500/40 rounded-2xl p-6 shadow-[0_0_25px_rgba(236,72,153,0.15)] text-left w-full">
          {renderContent()}
        </div>
      ) : (
        <div className="bg-slate-900/90 border border-pink-500/40 rounded-2xl overflow-hidden divide-y divide-slate-800/80 shadow-[0_0_25px_rgba(236,72,153,0.15)] mb-6 text-left w-full">
          
          {/* Section 1: Interactions */}
          <div className="p-3 bg-pink-500/10 text-pink-300 text-[10px] font-bold uppercase tracking-wider text-left">
            Interactions & Feedback
          </div>

          <div onClick={() => setSelectedView('likes')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">❤️</span>
              <div className="text-left">
                <div className="text-sm font-semibold text-white text-left">Game Likes & Favorites</div>
                <div className="text-xs text-slate-400 text-left">View your bookmarked and liked indie games</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('reviews')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">⭐</span>
              <div className="text-left">
                <div className="text-sm font-semibold text-white text-left">Reviews & Ratings</div>
                <div className="text-xs text-slate-400 text-left">Manage your ratings and game reviews</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('comments')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">💬</span>
              <div className="text-left">
                <div className="text-sm font-semibold text-white text-left">Comments & DevLogs</div>
                <div className="text-xs text-slate-400 text-left">History of comments on community posts and developer logs</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          {/* Section 2: Content Shared */}
          <div className="p-3 bg-purple-500/10 text-purple-300 text-[10px] font-bold uppercase tracking-wider text-left">
            Content You Shared & Published
          </div>

          <div onClick={() => setSelectedView('published')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">🎮</span>
              <div className="text-left">
                <div className="text-sm font-semibold text-white text-left">Published Games</div>
                <div className="text-xs text-slate-400 text-left">Manage your uploaded builds and live indie projects</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('posts')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">📢</span>
              <div className="text-left">
                <div className="text-sm font-semibold text-white text-left">Community Posts</div>
                <div className="text-xs text-slate-400 text-left">Your shared community updates and feeds</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('devlogs')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">🛠️</span>
              <div className="text-left">
                <div className="text-sm font-semibold text-white text-left">DevLogs (Developer Logs)</div>
                <div className="text-xs text-slate-400 text-left">Track your game development progress logs</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          {/* Section 3: Gaming History */}
          <div className="p-3 bg-indigo-500/10 text-indigo-300 text-[10px] font-bold uppercase tracking-wider text-left">
            Gaming History & Utility
          </div>

          <div onClick={() => setSelectedView('history')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">🕒</span>
              <div className="text-left">
                <div className="text-sm font-semibold text-white text-left">Play History</div>
                <div className="text-xs text-slate-400 text-left">History of games you have played recently</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('quests')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">🏆</span>
              <div className="text-left">
                <div className="text-sm font-semibold text-white text-left">Earned Badges & Quests</div>
                <div className="text-xs text-slate-400 text-left">View completed octalysis quests and rewards</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('saved')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">⭐</span>
              <div className="text-left">
                <div className="text-sm font-semibold text-white text-left">Saved / Bookmarked Projects</div>
                <div className="text-xs text-slate-400 text-left">Projects saved for future gameplay or inspection</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

        </div>
      )}
    </main>
  );
}