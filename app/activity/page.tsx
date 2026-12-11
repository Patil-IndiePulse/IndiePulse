'use client';

import Link from 'next/link';
import { useState, useEffect, useCallback, useRef } from 'react';

interface ActivityGameItem {
  id: string;
  title: string;
  genre: string;
  developer: string;
  timestamp: string;
  liked: boolean;
  favorite: boolean;
  playUrl: string;
  orientation?: 'horizontal' | 'vertical' | 'auto';
  embedUrl?: string;
}

interface ActivityReviewItem {
  id: string;
  gameTitle: string;
  rating: number;
  reviewText: string;
  source?: string;
  updatedAt: string;
  isPlaytestSync?: boolean;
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
    orientation: 'horizontal',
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
    orientation: 'vertical',
  },
];

const DEFAULT_ACTIVITY_REVIEWS: ActivityReviewItem[] = [
  {
    id: 'quantum-runner-3d-default',
    gameTitle: 'Quantum Runner 3D',
    rating: 5,
    reviewText: 'Absolute masterpiece of indie arcade design!',
    source: 'Game Review',
    updatedAt: 'Saved Review',
  },
];

const GAME_ACTIVITY_STORAGE_KEYS = [
  'indiePulse_game_likes_favorites_v1',
  'indiePulse_liked_games_v1',
  'indiePulse_favorite_games_v1',
];

const DISCOVER_GAME_STORAGE_KEYS = [
  'indiePulse_discover_games_v1',
  'indiePulse_game_projects_v1',
  'indiePulse_published_games_v1',
  'indiePulse_uploaded_games_v1',
  'indiePulse_games_v1',
];

const PAGE_STATE_STORAGE_KEY = 'indiePulse_activity_page_state_v1';
const GAME_SCORES_STORAGE_KEY = 'indiePulse_game_scores_v1';
const PLAY_HISTORY_STORAGE_KEY = 'indiePulse_play_history_v1';
const GAME_REVIEWS_STORAGE_KEY = 'indiePulse_user_reviews_v1';

export default function YourActivityPage() {
  const [selectedView, setSelectedView] = useState<string | null>(null);
  const [likesFilter, setLikesFilter] = useState<'all' | 'liked' | 'favorites'>('all');
  const [likesSearchQuery, setLikesSearchQuery] = useState('');
  const [activityGames, setActivityGames] = useState<ActivityGameItem[]>(DEFAULT_ACTIVITY_GAMES);
  const [liveStatusMessage, setLiveStatusMessage] = useState('');

  // Reviews & Ratings states
  const [userReviews, setUserReviews] = useState<ActivityReviewItem[]>(DEFAULT_ACTIVITY_REVIEWS);
  const [reviewGameTitle, setReviewGameTitle] = useState('');
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSearchQuery, setReviewSearchQuery] = useState('');
  const [reviewStarFilter, setReviewStarFilter] = useState<'all' | '5' | '4' | 'low'>('all');
  const [reviewSortBy, setReviewSortBy] = useState<'newest' | 'highest' | 'lowest'>('newest');
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [pendingDeleteReviewId, setPendingDeleteReviewId] = useState<string | null>(null);
  const [lastDeletedReview, setLastDeletedReview] = useState<ActivityReviewItem | null>(null);

  // Full-browser game player, lose screen with score, "No Ad" notice & auto-resume states
  const [activePlayingGame, setActivePlayingGame] = useState<ActivityGameItem | null>(null);
  const [detectedMode, setDetectedMode] = useState<'horizontal' | 'vertical'>('horizontal');
  const [gameScore, setGameScore] = useState<number>(0);
  const [isGameLost, setIsGameLost] = useState<boolean>(false);
  const [showAdModal, setShowAdModal] = useState<boolean>(false);
  const [adSecondsLeft, setAdSecondsLeft] = useState<number>(2);
  const [resumeCountdown, setResumeCountdown] = useState<number | null>(null);
  const [gameRunKey, setGameRunKey] = useState<number>(1);
  const scoreIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const gameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerJumpRef = useRef<(() => void) | null>(null);
  const gameStageRef = useRef<HTMLDivElement | null>(null);

  const detectGameOrientation = useCallback((game: ActivityGameItem): 'horizontal' | 'vertical' => {
    if (game.orientation === 'vertical') return 'vertical';
    if (game.orientation === 'horizontal') return 'horizontal';
    const text = `${game.genre} ${game.title}`.toLowerCase();
    if (text.includes('runner') || text.includes('vertical') || text.includes('stack') || text.includes('jump')) {
      return 'vertical';
    }
    if (typeof window !== 'undefined' && window.innerHeight > window.innerWidth) {
      return 'vertical';
    }
    return 'horizontal';
  }, []);

  const resolveDeveloperGameSource = useCallback((game: ActivityGameItem): string => {
    const candidate =
      (typeof game.embedUrl === 'string' && game.embedUrl.trim()) ||
      (typeof game.playUrl === 'string' && game.playUrl.trim()) ||
      `/games/${encodeURIComponent(game.id)}`;
    return candidate;
  }, []);

  const persistGameScoreAndHistory = useCallback((game: ActivityGameItem, scoreValue: number, status: 'played' | 'lost' | 'continued') => {
    try {
      const scoresRaw = localStorage.getItem(GAME_SCORES_STORAGE_KEY);
      const scoresMap: Record<string, { lastScore: number; bestScore: number; updatedAt: string }> = scoresRaw
        ? JSON.parse(scoresRaw)
        : {};
      const prevEntry = scoresMap[game.id];
      const nextBest = Math.max(prevEntry?.bestScore ?? 0, scoreValue);
      scoresMap[game.id] = {
        lastScore: scoreValue,
        bestScore: nextBest,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(GAME_SCORES_STORAGE_KEY, JSON.stringify(scoresMap));

      const historyRaw = localStorage.getItem(PLAY_HISTORY_STORAGE_KEY);
      const historyList: any[] = historyRaw ? JSON.parse(historyRaw) : [];
      const nextHistory = [
        {
          id: game.id,
          title: game.title,
          developer: game.developer,
          score: scoreValue,
          status,
          playedAt: new Date().toISOString(),
        },
        ...historyList.filter((h) => h?.id !== game.id || h?.status !== status).slice(0, 49),
      ];
      localStorage.setItem(PLAY_HISTORY_STORAGE_KEY, JSON.stringify(nextHistory));
    } catch {
      // Safe score/history storage
    }
  }, []);

  const persistPageData = useCallback(
    async (override?: {
      selectedView?: string | null;
      likesFilter?: 'all' | 'liked' | 'favorites';
      likesSearchQuery?: string;
      activityGames?: ActivityGameItem[];
      reviews?: ActivityReviewItem[];
    }) => {
      const nextView = override?.selectedView !== undefined ? override.selectedView : selectedView;
      const nextFilter = override?.likesFilter !== undefined ? override.likesFilter : likesFilter;
      const nextQuery = override?.likesSearchQuery !== undefined ? override.likesSearchQuery : likesSearchQuery;
      const nextGames = override?.activityGames !== undefined ? override.activityGames : activityGames;
      const nextReviews = override?.reviews !== undefined ? override.reviews : userReviews;

      try {
        localStorage.setItem(
          PAGE_STATE_STORAGE_KEY,
          JSON.stringify({
            selectedView: nextView,
            likesFilter: nextFilter,
            likesSearchQuery: nextQuery,
            updatedAt: new Date().toISOString(),
          })
        );
        localStorage.setItem(GAME_REVIEWS_STORAGE_KEY, JSON.stringify(nextReviews));
        localStorage.setItem('indiePulse_game_likes_favorites_v1', JSON.stringify(nextGames));
        localStorage.setItem(
          'indiePulse_liked_games_v1',
          JSON.stringify(nextGames.filter((g) => g.liked))
        );
        localStorage.setItem(
          'indiePulse_favorite_games_v1',
          JSON.stringify(nextGames.filter((g) => g.favorite))
        );
      } catch {
        // Safe page state storage
      }

      try {
        await fetch('/api/account/activity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            selectedView: nextView,
            likesFilter: nextFilter,
            likesSearchQuery: nextQuery,
            games: nextGames,
            reviews: nextReviews,
            likedGames: nextGames.filter((g) => g.liked),
            favoriteGames: nextGames.filter((g) => g.favorite),
            updatedAt: new Date().toISOString(),
          }),
        });
      } catch {
        // Safe offline fallback
      }
    },
    [selectedView, likesFilter, likesSearchQuery, activityGames, userReviews]
  );

  // Sync saved reviews + playtest feedbacks into Reviews & Ratings
  const syncReviewsAndPlaytestFeedbacks = useCallback(() => {
    try {
      const mapById = new Map<string, ActivityReviewItem>();
      DEFAULT_ACTIVITY_REVIEWS.forEach((r) => mapById.set(r.id, r));

      const savedUserReviewsRaw = localStorage.getItem(GAME_REVIEWS_STORAGE_KEY);
      if (savedUserReviewsRaw) {
        const parsedUser = JSON.parse(savedUserReviewsRaw);
        if (Array.isArray(parsedUser)) {
          parsedUser.forEach((item: any, idx: number) => {
            if (!item) return;
            const id = String(item.id ?? `user_rev_${idx}`);
            mapById.set(id, {
              id,
              gameTitle: String(item.gameTitle ?? item.title ?? 'Indie Game'),
              rating: Math.min(5, Math.max(1, Number(item.rating ?? 5))),
              reviewText: String(item.reviewText ?? item.comment ?? ''),
              source: String(item.source ?? 'Your Review'),
              updatedAt: String(item.updatedAt ?? 'Just now'),
              isPlaytestSync: Boolean(item.isPlaytestSync),
            });
          });
        }
      }

      const playtestRaw = localStorage.getItem('indiePulse_playtest_feedbacks');
      if (playtestRaw) {
        const parsedPlaytest = JSON.parse(playtestRaw);
        if (parsedPlaytest && typeof parsedPlaytest === 'object') {
          let reqList: any[] = [];
          try {
            const reqRaw = localStorage.getItem('indiePulse_playtest_requests');
            if (reqRaw) {
              const parsedReq = JSON.parse(reqRaw);
              if (Array.isArray(parsedReq)) reqList = parsedReq;
            }
          } catch {
            reqList = [];
          }

          Object.entries(parsedPlaytest).forEach(([reqId, list]) => {
            if (!Array.isArray(list)) return;
            const matchedReq = reqList.find((r) => String(r?.id) === String(reqId));
            const rawReqTitle = matchedReq?.title ? String(matchedReq.title).trim() : '';
            const resolvedGameTitle =
              rawReqTitle &&
              !rawReqTitle.toLowerCase().startsWith('bharat') &&
              rawReqTitle.toLowerCase() !== 'good'
                ? rawReqTitle
                : `Playtest Session #${reqId}`;

            list.forEach((fb: any, idx: number) => {
              if (!fb) return;
              const fbId = `playtest_${reqId}_${String(fb.id ?? idx)}`;
              const testerName = String(fb.tester ?? 'Tester').trim() || 'Tester';
              mapById.set(fbId, {
                id: fbId,
                gameTitle: String(fb.gameTitle ?? resolvedGameTitle),
                rating: Math.min(5, Math.max(1, Number(fb.rating ?? 5))),
                reviewText: String(fb.comment ?? fb.reviewText ?? ''),
                source: `Playtest Board • ${testerName}`,
                updatedAt: String(fb.time ?? 'Recently'),
                isPlaytestSync: true,
              });
            });
          });
        }
      }

      setUserReviews(Array.from(mapById.values()));
    } catch {
      // Safe reviews sync
    }
  }, []);

  // Restore saved page UI state (view, filter, search query) on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(PAGE_STATE_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (typeof saved?.selectedView === 'string' || saved?.selectedView === null) {
        setSelectedView(saved.selectedView);
      }
      if (saved?.likesFilter === 'all' || saved?.likesFilter === 'liked' || saved?.likesFilter === 'favorites') {
        setLikesFilter(saved.likesFilter);
      }
      if (typeof saved?.likesSearchQuery === 'string') {
        setLikesSearchQuery(saved.likesSearchQuery);
      }
    } catch {
      // Safe state restore
    }
    syncReviewsAndPlaytestFeedbacks();
  }, [syncReviewsAndPlaytestFeedbacks]);

  // Auto-store page state whenever view, filter, or search changes
  useEffect(() => {
    try {
      localStorage.setItem(
        PAGE_STATE_STORAGE_KEY,
        JSON.stringify({
          selectedView,
          likesFilter,
          likesSearchQuery,
          updatedAt: new Date().toISOString(),
        })
      );
    } catch {
      // Safe state save
    }
  }, [selectedView, likesFilter, likesSearchQuery]);

  const mergeDiscoverUploadedGames = useCallback((baseList: ActivityGameItem[]): ActivityGameItem[] => {
    const mapById = new Map<string, ActivityGameItem>();
    baseList.forEach((g) => mapById.set(g.id, g));

    try {
      for (const key of DISCOVER_GAME_STORAGE_KEYS) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.games)
          ? parsed.games
          : Array.isArray(parsed?.projects)
          ? parsed.projects
          : [];

        list.forEach((item: any, idx: number) => {
          if (!item) return;
          const id = String(item.id ?? item.slug ?? item.title ?? `discover_game_${idx}`);
          const existing = mapById.get(id);
          const rawOrient = String(item.orientation ?? item.layout ?? item.mode ?? '').toLowerCase();
          const orient: 'horizontal' | 'vertical' | 'auto' =
            rawOrient.includes('vert') || rawOrient.includes('portrait')
              ? 'vertical'
              : rawOrient.includes('horiz') || rawOrient.includes('landscape')
              ? 'horizontal'
              : 'auto';

          const resolvedEmbed =
            typeof item.embedUrl === 'string' && item.embedUrl.trim()
              ? item.embedUrl.trim()
              : typeof item.gameUrl === 'string' && item.gameUrl.trim()
              ? item.gameUrl.trim()
              : typeof item.url === 'string' && item.url.trim()
              ? item.url.trim()
              : typeof item.playUrl === 'string' && item.playUrl.trim()
              ? item.playUrl.trim()
              : existing?.embedUrl;

          mapById.set(id, {
            id,
            title: String(item.title ?? item.name ?? item.projectName ?? existing?.title ?? `Game ${idx + 1}`),
            genre: String(item.genre ?? item.category ?? existing?.genre ?? 'Discover Game'),
            developer: String(item.developer ?? item.studio ?? item.creator ?? existing?.developer ?? 'IndiePulse Dev'),
            timestamp: String(item.timestamp ?? existing?.timestamp ?? 'Discover Project • Game'),
            liked: existing ? existing.liked : Boolean(item.liked),
            favorite: existing ? existing.favorite : Boolean(item.favorite),
            playUrl:
              typeof item.playUrl === 'string' && item.playUrl.trim()
                ? item.playUrl
                : `/games/${encodeURIComponent(id)}`,
            orientation: existing?.orientation ?? orient,
            embedUrl: resolvedEmbed,
          });
        });
      }
    } catch {
      // Safe discover storage parse
    }

    return Array.from(mapById.values());
  }, []);

  const normalizeGamesList = useCallback((rawList: any[]): ActivityGameItem[] => {
    return rawList
      .filter((item: any) => item && (item.liked || item.favorite || item.isDiscoverProject))
      .map((item: any, idx: number) => {
        const rawOrient = String(item.orientation ?? item.layout ?? item.mode ?? '').toLowerCase();
        const orient: 'horizontal' | 'vertical' | 'auto' =
          rawOrient.includes('vert') || rawOrient.includes('portrait')
            ? 'vertical'
            : rawOrient.includes('horiz') || rawOrient.includes('landscape')
            ? 'horizontal'
            : 'auto';

        return {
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
          orientation: orient,
          embedUrl:
            typeof item.embedUrl === 'string' && item.embedUrl.trim()
              ? item.embedUrl
              : typeof item.gameUrl === 'string' && item.gameUrl.trim()
              ? item.gameUrl
              : typeof item.url === 'string' && item.url.trim()
              ? item.url
              : undefined,
        };
      });
  }, []);

  const syncLiveGamesFromStorage = useCallback(() => {
    try {
      const savedPrimary = localStorage.getItem('indiePulse_game_likes_favorites_v1');
      if (savedPrimary) {
        const parsed = JSON.parse(savedPrimary);
        if (Array.isArray(parsed)) {
          const normalized = normalizeGamesList(parsed);
          const base = normalized.length > 0 ? normalized : DEFAULT_ACTIVITY_GAMES;
          setActivityGames(mergeDiscoverUploadedGames(base));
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
        const base = merged.length > 0 ? merged : DEFAULT_ACTIVITY_GAMES;
        setActivityGames(mergeDiscoverUploadedGames(base));
      } else {
        setActivityGames(mergeDiscoverUploadedGames(DEFAULT_ACTIVITY_GAMES));
      }
    } catch {
      // Safe fallback to current state
    }
  }, [normalizeGamesList, mergeDiscoverUploadedGames]);

  const syncLiveGamesFromDatabase = useCallback(async () => {
    try {
      const res = await fetch('/api/account/activity', { method: 'GET', cache: 'no-store' });
      if (res.ok) {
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
            setActivityGames(mergeDiscoverUploadedGames(normalized));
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
      }
    } catch {
      // Safe fallback when backend endpoint is offline
    }

    // Also pull uploaded games from Discover / Game Project API if available
    try {
      const discRes = await fetch('/api/games', { method: 'GET', cache: 'no-store' });
      if (!discRes.ok) return;
      const discData = await discRes.json();
      const uploadedList = Array.isArray(discData?.games)
        ? discData.games
        : Array.isArray(discData)
        ? discData
        : [];
      if (uploadedList.length > 0) {
        try {
          localStorage.setItem('indiePulse_discover_games_v1', JSON.stringify(uploadedList));
        } catch {
          // Safe storage write
        }
        setActivityGames((prev) => mergeDiscoverUploadedGames(prev));
      }
    } catch {
      // Safe fallback
    }
  }, [normalizeGamesList, mergeDiscoverUploadedGames]);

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
    syncReviewsAndPlaytestFeedbacks();
    const handleCustomSync = () => {
      syncLiveGamesFromStorage();
      syncReviewsAndPlaytestFeedbacks();
    };
    window.addEventListener('storage', handleCustomSync);
    window.addEventListener('focus', handleCustomSync);
    window.addEventListener('indiepulse:game-likes-updated', handleCustomSync);
    window.addEventListener('indiepulse:game-favorites-updated', handleCustomSync);
    window.addEventListener('indiepulse:discover-games-updated', handleCustomSync);
    window.addEventListener('indiepulse:game-projects-updated', handleCustomSync);
    window.addEventListener('indiepulse:reviews-updated', handleCustomSync);
    return () => {
      window.removeEventListener('storage', handleCustomSync);
      window.removeEventListener('focus', handleCustomSync);
      window.removeEventListener('indiepulse:game-likes-updated', handleCustomSync);
      window.removeEventListener('indiepulse:game-favorites-updated', handleCustomSync);
      window.removeEventListener('indiepulse:discover-games-updated', handleCustomSync);
      window.removeEventListener('indiepulse:game-projects-updated', handleCustomSync);
      window.removeEventListener('indiepulse:reviews-updated', handleCustomSync);
    };
  }, [syncLiveGamesFromStorage, syncLiveGamesFromDatabase, syncReviewsAndPlaytestFeedbacks]);

  // Listen for real developer game score / lose events via postMessage or Escape to exit fullscreen game
  useEffect(() => {
    if (!activePlayingGame) return;
    const onGameMessage = (event: MessageEvent) => {
      const data = event?.data;
      if (!data || typeof data !== 'object') return;
      if (typeof data.score === 'number' && !Number.isNaN(data.score)) {
        setGameScore(data.score);
        persistGameScoreAndHistory(activePlayingGame, data.score, 'played');
      }
      if (data.type === 'GAME_OVER' || data.gameOver === true || data.lost === true || data.out === true) {
        const finalScore =
          typeof data.score === 'number' && !Number.isNaN(data.score) ? data.score : gameScore;
        setGameScore(finalScore);
        persistGameScoreAndHistory(activePlayingGame, finalScore, 'lost');
        setIsGameLost(true);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        persistGameScoreAndHistory(activePlayingGame, gameScore, 'played');
        setActivePlayingGame(null);
        setIsGameLost(false);
        setShowAdModal(false);
        setResumeCountdown(null);
      } else if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        playerJumpRef.current?.();
      }
    };
    const onResizeOrientation = () => {
      if (!activePlayingGame.orientation || activePlayingGame.orientation === 'auto') {
        setDetectedMode(
          window.innerHeight > window.innerWidth ? 'vertical' : 'horizontal'
        );
      }
    };
    window.addEventListener('message', onGameMessage);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResizeOrientation);
    return () => {
      window.removeEventListener('message', onGameMessage);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResizeOrientation);
      if (scoreIntervalRef.current) {
        clearInterval(scoreIntervalRef.current);
        scoreIntervalRef.current = null;
      }
    };
  }, [activePlayingGame, gameScore, persistGameScoreAndHistory]);

  // Brief "No Ad" notice timer after clicking Continue, then auto-resume game with countdown
  useEffect(() => {
    if (!showAdModal) return;
    if (adSecondsLeft <= 0) {
      setShowAdModal(false);
      setIsGameLost(false);
      setResumeCountdown(3);
      return;
    }
    const timer = setTimeout(() => {
      setAdSecondsLeft((s) => s - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [showAdModal, adSecondsLeft]);

  // Auto-resume same developer game after showing seconds countdown on the game screen
  useEffect(() => {
    if (resumeCountdown === null) return;
    if (resumeCountdown <= 0) {
      setResumeCountdown(null);
      setGameRunKey((k) => k + 1);
      return;
    }
    const timer = setTimeout(() => {
      setResumeCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resumeCountdown]);

  const handleLaunchGameInBrowser = (game: ActivityGameItem) => {
    setActivePlayingGame(game);
    setDetectedMode(detectGameOrientation(game));
    setGameScore(0);
    setIsGameLost(false);
    setShowAdModal(false);
    setResumeCountdown(null);
    setGameRunKey((k) => k + 1);
    persistGameScoreAndHistory(game, 0, 'played');
    persistPageData({ activityGames });
  };

  const handleContinueAfterLose = () => {
    if (activePlayingGame) {
      persistGameScoreAndHistory(activePlayingGame, gameScore, 'continued');
    }
    // No company ad configured right now -> show "No Ad" notice then auto-resume game
    setAdSecondsLeft(2);
    setShowAdModal(true);
  };

  const showToast = (msg: string) => {
    setLiveStatusMessage(msg);
    setTimeout(() => {
      setLiveStatusMessage((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const handleAddReview = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = reviewGameTitle.trim();
    const cleanComment = reviewComment.trim();
    if (!cleanTitle || !cleanComment) return;

    let nextReviews: ActivityReviewItem[];
    if (editingReviewId) {
      nextReviews = userReviews.map((item) =>
        item.id === editingReviewId
          ? {
              ...item,
              gameTitle: cleanTitle,
              rating: reviewRating,
              reviewText: cleanComment,
              updatedAt: 'Edited just now',
            }
          : item
      );
      setEditingReviewId(null);
      showToast(`✓ Updated review for "${cleanTitle}" (${reviewRating}★)`);
    } else {
      const newItem: ActivityReviewItem = {
        id: `rev_${Date.now()}`,
        gameTitle: cleanTitle,
        rating: reviewRating,
        reviewText: cleanComment,
        source: 'Direct Review',
        updatedAt: 'Saved just now',
        isPlaytestSync: false,
      };
      nextReviews = [newItem, ...userReviews];
      showToast(`✓ Saved ${reviewRating}★ review for "${cleanTitle}"`);
    }

    setUserReviews(nextReviews);
    setReviewGameTitle('');
    setReviewComment('');
    setReviewRating(5);
    setPendingDeleteReviewId(null);
    persistPageData({ reviews: nextReviews });
  };

  const handleStartEditReview = (item: ActivityReviewItem) => {
    setEditingReviewId(item.id);
    setPendingDeleteReviewId(null);
    setReviewGameTitle(item.gameTitle);
    setReviewRating(item.rating);
    setReviewComment(item.reviewText);
    showToast(`Editing review for "${item.gameTitle}"`);
  };

  const handleDeleteReview = (reviewId: string) => {
    if (pendingDeleteReviewId !== reviewId) {
      setPendingDeleteReviewId(reviewId);
      showToast('Click "Confirm Delete" to remove this review.');
      return;
    }

    const targetReview = userReviews.find((r) => r.id === reviewId) || null;
    const nextReviews = userReviews.filter((r) => r.id !== reviewId);
    if (editingReviewId === reviewId) {
      setEditingReviewId(null);
      setReviewGameTitle('');
      setReviewComment('');
      setReviewRating(5);
    }
    setPendingDeleteReviewId(null);
    setLastDeletedReview(targetReview);
    setUserReviews(nextReviews);
    persistPageData({ reviews: nextReviews });
    if (targetReview) {
      showToast(`Deleted review for "${targetReview.gameTitle}". Undo available below.`);
    }
  };

  const handleUndoDeleteReview = () => {
    if (!lastDeletedReview) return;
    const restored = [lastDeletedReview, ...userReviews];
    setUserReviews(restored);
    setLastDeletedReview(null);
    persistPageData({ reviews: restored });
    showToast(`✓ Restored review for "${lastDeletedReview.gameTitle}"`);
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

  const averageRating =
    userReviews.length > 0
      ? (userReviews.reduce((acc, item) => acc + item.rating, 0) / userReviews.length).toFixed(1)
      : '0.0';

  const starCounts: Record<number, number> = {
    5: userReviews.filter((r) => r.rating === 5).length,
    4: userReviews.filter((r) => r.rating === 4).length,
    3: userReviews.filter((r) => r.rating === 3).length,
    2: userReviews.filter((r) => r.rating === 2).length,
    1: userReviews.filter((r) => r.rating === 1).length,
  };

  const filteredReviews = userReviews
    .filter((item) => {
      if (reviewStarFilter === '5' && item.rating !== 5) return false;
      if (reviewStarFilter === '4' && item.rating !== 4) return false;
      if (reviewStarFilter === 'low' && item.rating > 3) return false;
      if (reviewSearchQuery.trim()) {
        const q = reviewSearchQuery.trim().toLowerCase();
        const matchGame = item.gameTitle.toLowerCase().includes(q);
        const matchText = item.reviewText.toLowerCase().includes(q);
        const matchSource = (item.source ?? '').toLowerCase().includes(q);
        if (!matchGame && !matchText && !matchSource) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      if (reviewSortBy === 'highest') return b.rating - a.rating;
      if (reviewSortBy === 'lowest') return a.rating - b.rating;
      return 0;
    });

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
          <div style={{ textAlign: 'left' }} className="text-left space-y-3.5 w-full">
            <div style={{ textAlign: 'left' }} className="flex flex-col items-start gap-1.5 text-left w-full">
              <div className="flex items-center justify-between gap-2 w-full">
                <h2 style={{ textAlign: 'left' }} className="text-lg sm:text-xl font-bold text-white text-left">
                  Game Likes & Favorites
                </h2>
                <Link
                  href="/discover"
                  className="px-2.5 py-1 rounded-md bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/50 text-purple-200 text-[10px] sm:text-xs font-bold shrink-0 whitespace-nowrap"
                >
                  Discover Games →
                </Link>
              </div>
              <div style={{ textAlign: 'left' }} className="flex items-center gap-4 text-xs text-slate-300 text-left w-full">
                <span className="text-left">
                  Liked: <strong className="text-pink-400">{totalLikedCount}</strong>
                </span>
                <span className="text-left">
                  Favorites: <strong className="text-amber-300">{totalFavoritesCount}</strong>
                </span>
              </div>
            </div>

            {liveStatusMessage && (
              <div style={{ textAlign: 'left' }} className="px-3 py-2 rounded-xl bg-pink-500/15 border border-pink-500/40 text-xs font-semibold text-pink-200 text-left w-full">
                {liveStatusMessage}
              </div>
            )}

            {/* Search Input (Instantly searches liked, favorite & discover uploaded games) */}
            <div style={{ textAlign: 'left' }} className="text-left w-full">
              <input
                type="text"
                value={likesSearchQuery}
                onChange={(e) => setLikesSearchQuery(e.target.value)}
                placeholder="Search game, genre, or studio..."
                style={{ textAlign: 'left' }}
                className="w-full bg-[#070514] border border-slate-700/80 focus:border-pink-500 rounded-xl px-3 py-2 text-xs text-white text-left focus:outline-none"
              />
            </div>

            {/* Compact Single-Row Filter Tabs (Locked in 1 line across mobile & laptop) */}
            <div className="grid grid-cols-3 gap-1 w-full">
              <button
                type="button"
                onClick={() => setLikesFilter('all')}
                style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}
                className={`w-full min-w-0 px-1.5 py-1 rounded-md text-[10px] sm:text-xs font-bold border transition cursor-pointer whitespace-nowrap truncate text-center ${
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
                style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}
                className={`w-full min-w-0 px-1.5 py-1 rounded-md text-[10px] sm:text-xs font-bold border transition cursor-pointer whitespace-nowrap truncate text-center ${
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
                style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}
                className={`w-full min-w-0 px-1.5 py-1 rounded-md text-[10px] sm:text-xs font-bold border transition cursor-pointer whitespace-nowrap truncate text-center ${
                  likesFilter === 'favorites'
                    ? 'bg-pink-600/30 border-pink-500 text-pink-200'
                    : 'bg-slate-800/70 border-slate-700/60 text-slate-300 hover:text-white'
                }`}
              >
                ⭐ Favorites
              </button>
            </div>

            {filteredGames.length === 0 ? (
              <div style={{ textAlign: 'left' }} className="p-4 sm:p-5 bg-slate-800/80 rounded-xl border border-slate-700/50 space-y-2 text-left w-full">
                <div style={{ textAlign: 'left' }} className="text-sm font-bold text-white text-left w-full">
                  No liked or favorited games yet — Explore Games
                </div>
                <p style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left w-full">
                  Like or bookmark games across IndiePulse to manage them live here.
                </p>
                <div style={{ textAlign: 'left' }} className="pt-1 text-left w-full">
                  <Link
                    href="/games"
                    style={{ width: 'fit-content', flex: '0 0 auto' }}
                    className="inline-flex items-center px-3 py-1.5 rounded-lg bg-gradient-to-r from-pink-600 to-purple-600 text-white text-xs font-bold text-left whitespace-nowrap shrink-0"
                  >
                    Explore Games
                  </Link>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'left' }} className="space-y-3 text-left w-full">
                {filteredGames.map((game) => (
                  <div
                    key={game.id}
                    style={{ textAlign: 'left' }}
                    className="p-3 sm:p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 space-y-2.5 text-left w-full overflow-hidden"
                  >
                    <div style={{ textAlign: 'left' }} className="space-y-0.5 text-left w-full">
                      <div style={{ textAlign: 'left' }} className="text-sm font-bold text-white text-left w-full">
                        {game.title}
                      </div>
                      <div style={{ textAlign: 'left' }} className="text-xs text-slate-300 text-left w-full">
                        {game.genre} • {game.developer}
                      </div>
                      <div style={{ textAlign: 'left' }} className="text-xs text-pink-400 text-left w-full">
                        {game.timestamp}
                      </div>
                    </div>

                    {/* Equal 4-column single-line action row: Play (larger text), Like, Favorite, Remove */}
                    <div className="grid grid-cols-4 gap-1 pt-0.5 w-full">
                      <button
                        type="button"
                        onClick={() => handleLaunchGameInBrowser(game)}
                        style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}
                        className="inline-flex items-center justify-center gap-0.5 px-1 py-1 rounded-md bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-300 text-xs sm:text-sm font-extrabold transition cursor-pointer whitespace-nowrap truncate"
                      >
                        <span>▶</span>
                        <span className="truncate">Play</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleLike(game.id)}
                        style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}
                        className={`inline-flex items-center justify-center gap-0.5 px-1 py-1 rounded-md border text-[9.5px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap truncate ${
                          game.liked
                            ? 'bg-pink-600/25 border-pink-500/60 text-pink-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-300'
                        }`}
                      >
                        <span>❤️</span>
                        <span className="truncate">{game.liked ? 'Liked' : 'Like'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(game.id)}
                        style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}
                        className={`inline-flex items-center justify-center gap-0.5 px-1 py-1 rounded-md border text-[9.5px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap truncate ${
                          game.favorite
                            ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                            : 'bg-slate-900/70 border-slate-700 text-slate-300'
                        }`}
                      >
                        <span>⭐</span>
                        <span className="truncate">{game.favorite ? 'Favorited' : 'Favorite'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleRemoveGameActivity(game.id)}
                        style={{ width: '100%', minWidth: 0, maxWidth: '100%' }}
                        className="inline-flex items-center justify-center px-1 py-1 rounded-md bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-[9.5px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap truncate"
                      >
                        <span className="truncate">Remove</span>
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
          <div style={{ textAlign: 'left' }} className="text-left space-y-4 w-full">
            <div className="flex items-center justify-between gap-2 w-full flex-wrap">
              <div className="text-left">
                <h2 style={{ textAlign: 'left' }} className="text-lg sm:text-xl font-bold text-white text-left">
                  Reviews & Ratings
                </h2>
                <p style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">
                  Total Reviews: <strong className="text-amber-300">{userReviews.length}</strong> • Avg:{' '}
                  <strong className="text-emerald-300">{averageRating} ★</strong>
                </p>
              </div>
              <Link
                href="/discover"
                className="px-2.5 py-1 rounded-md bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/50 text-purple-200 text-[10px] sm:text-xs font-bold shrink-0 whitespace-nowrap"
              >
                Discover Games →
              </Link>
            </div>

            {/* 2. Rating Breakdown Bar (5★ to 1★ Distribution) */}
            <div className="p-3 bg-slate-800/70 rounded-xl border border-slate-700/60 space-y-1.5 w-full">
              <div className="text-[11px] font-bold text-slate-200 flex items-center justify-between">
                <span>Rating Breakdown</span>
                <span className="text-amber-300">{averageRating} / 5.0 ★</span>
              </div>
              {[5, 4, 3, 2, 1].map((star) => {
                const count = starCounts[star] ?? 0;
                const pct = userReviews.length > 0 ? Math.round((count / userReviews.length) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2 text-[10px]">
                    <span className="w-7 text-amber-300 font-bold shrink-0">{star}★</span>
                    <div className="flex-1 h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 to-pink-500 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-10 text-right text-slate-400 font-semibold shrink-0">
                      {count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>

            {/* 5. Clear Status Feedback + Undo Deleted Review */}
            {liveStatusMessage && (
              <div
                style={{ textAlign: 'left' }}
                className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-semibold text-amber-200 text-left w-full flex items-center justify-between gap-2"
              >
                <span>{liveStatusMessage}</span>
                {lastDeletedReview && (
                  <button
                    type="button"
                    onClick={handleUndoDeleteReview}
                    className="px-2.5 py-1 rounded-md bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-emerald-200 text-[11px] font-extrabold cursor-pointer shrink-0"
                  >
                    Undo Delete ↩
                  </button>
                )}
              </div>
            )}

            {/* Add / Edit Review & Rating Form */}
            <form onSubmit={handleAddReview} className="p-3.5 bg-slate-800/80 rounded-xl border border-slate-700/60 space-y-2.5 w-full text-left">
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="text-xs font-bold text-white">
                  {editingReviewId ? 'Edit Review & Rating' : 'Write a Review & Rating'}
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className={`text-base leading-none cursor-pointer ${
                        reviewRating >= star ? 'text-amber-400' : 'text-slate-600'
                      }`}
                      aria-label={`Rate ${star} stars`}
                    >
                      ★
                    </button>
                  ))}
                  <span className="text-[11px] font-bold text-amber-300 ml-1">{reviewRating}/5</span>
                </div>
              </div>

              <input
                type="text"
                list="indiepulse-activity-review-games"
                value={reviewGameTitle}
                onChange={(e) => setReviewGameTitle(e.target.value)}
                placeholder="Select or type game name (Discover / Game Project)..."
                style={{ textAlign: 'left' }}
                className="w-full bg-[#070514] border border-slate-700/80 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white text-left focus:outline-none"
                required
              />
              <datalist id="indiepulse-activity-review-games">
                {activityGames.map((g) => (
                  <option key={g.id} value={g.title} />
                ))}
              </datalist>

              <textarea
                rows={2}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Write your game review, gameplay feedback, or rating note..."
                style={{ textAlign: 'left' }}
                className="w-full bg-[#070514] border border-slate-700/80 focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white text-left focus:outline-none resize-none"
                required
              />

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-pink-600 hover:from-amber-400 hover:to-pink-500 text-slate-950 font-extrabold text-xs cursor-pointer transition"
                >
                  {editingReviewId ? 'Update Review ✓' : 'Save Review & Rating ★'}
                </button>
                {editingReviewId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingReviewId(null);
                      setReviewGameTitle('');
                      setReviewComment('');
                      setReviewRating(5);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* Search, Star Filter & 3. Quick Sort */}
            <div className="space-y-2 w-full">
              <div className="flex items-center gap-2 w-full">
                <input
                  type="text"
                  value={reviewSearchQuery}
                  onChange={(e) => setReviewSearchQuery(e.target.value)}
                  placeholder="Search reviews by game, feedback, or playtest..."
                  style={{ textAlign: 'left' }}
                  className="flex-1 bg-[#070514] border border-slate-700/80 focus:border-pink-500 rounded-xl px-3 py-2 text-xs text-white text-left focus:outline-none"
                />
                <select
                  value={reviewSortBy}
                  onChange={(e) => setReviewSortBy(e.target.value as 'newest' | 'highest' | 'lowest')}
                  aria-label="Sort reviews"
                  className="bg-[#070514] border border-slate-700/80 focus:border-amber-400 rounded-xl px-2.5 py-2 text-[11px] font-bold text-amber-200 focus:outline-none cursor-pointer shrink-0"
                >
                  <option value="newest">Latest</option>
                  <option value="highest">5★ → 1★</option>
                  <option value="lowest">1★ → 5★</option>
                </select>
              </div>

              {/* 1. Clear Filter Label (≤ 3★ instead of truncated 3★ & ...) */}
              <div className="grid grid-cols-4 gap-1 w-full">
                {[
                  { key: 'all', label: 'All' },
                  { key: '5', label: '5★' },
                  { key: '4', label: '4★' },
                  { key: 'low', label: '≤ 3★' },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setReviewStarFilter(tab.key as 'all' | '5' | '4' | 'low')}
                    className={`px-1.5 py-1 rounded-md text-[10px] sm:text-xs font-bold border transition cursor-pointer whitespace-nowrap text-center ${
                      reviewStarFilter === tab.key
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-slate-800/70 border-slate-700/60 text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Saved & Live-Synced Reviews List */}
            <div style={{ textAlign: 'left' }} className="space-y-3 text-left w-full">
              {filteredReviews.length === 0 ? (
                <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-xs text-slate-400">
                  No reviews match your filter.
                </div>
              ) : (
                filteredReviews.map((item) => {
                  const isPlaytest = Boolean(item.isPlaytestSync) || String(item.source ?? '').toLowerCase().includes('playtest');
                  const isConfirmingDelete = pendingDeleteReviewId === item.id;

                  return (
                    <div
                      key={item.id}
                      style={{ textAlign: 'left' }}
                      className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left w-full space-y-1.5"
                    >
                      <div className="flex justify-between items-start gap-2 text-left w-full">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span style={{ textAlign: 'left' }} className="text-sm font-bold text-white text-left">
                            {item.gameTitle}
                          </span>
                          {/* 4. Playtest Sync vs Direct Review Badge */}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide border ${
                              isPlaytest
                                ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                                : 'bg-purple-500/15 border-purple-400/40 text-purple-200'
                            }`}
                          >
                            {isPlaytest ? 'Playtest Sync' : 'Direct Review'}
                          </span>
                        </div>
                        <span className="text-xs text-amber-400 font-bold shrink-0">
                          {'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)} ({item.rating}/5)
                        </span>
                      </div>
                      <p style={{ textAlign: 'left' }} className="text-xs text-slate-300 text-left break-words">
                        "{item.reviewText}"
                      </p>
                      <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400 w-full gap-2">
                        <span>
                          {item.source ?? (isPlaytest ? 'Playtest Board' : 'Direct Review')} • {item.updatedAt}
                        </span>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEditReview(item)}
                            className="text-cyan-400 hover:text-cyan-300 font-bold cursor-pointer"
                          >
                            Edit
                          </button>
                          {isConfirmingDelete ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDeleteReview(item.id)}
                                className="px-2 py-0.5 rounded bg-rose-600 text-white font-extrabold cursor-pointer"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDeleteReviewId(null)}
                                className="text-slate-400 hover:text-slate-200 font-bold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDeleteReview(item.id)}
                              className="text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      case 'comments':
        return (
          <div style={{ textAlign: 'left' }} className="text-left w-full">
            <h2 style={{ textAlign: 'left' }} className="text-xl font-bold text-white mb-4 text-left w-full">Comments & DevLogs</h2>
            <div style={{ textAlign: 'left' }} className="space-y-3 text-left w-full">
              <div style={{ textAlign: 'left' }} className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left w-full">
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 mb-1 text-left">On DevLog #4</div>
                <p style={{ textAlign: 'left' }} className="text-xs text-slate-200 text-left">"Amazing lighting effects! Can't wait for the full release."</p>
              </div>
            </div>
          </div>
        );
      case 'published':
        return (
          <div style={{ textAlign: 'left' }} className="text-left w-full">
            <h2 style={{ textAlign: 'left' }} className="text-xl font-bold text-white mb-4 text-left w-full">Published Games</h2>
            <div style={{ textAlign: 'left' }} className="space-y-3 text-left w-full">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 flex justify-between items-center text-left w-full">
                <div style={{ textAlign: 'left' }} className="text-left">
                  <div style={{ textAlign: 'left' }} className="text-sm font-bold text-white text-left">Cyber Nexus // RPG</div>
                  <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 mt-1 text-left">Total Plays: 1.2k</div>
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
          <div style={{ textAlign: 'left' }} className="text-left w-full">
            <h2 style={{ textAlign: 'left' }} className="text-xl font-bold text-white mb-4 text-left w-full">Community Posts</h2>
            <div style={{ textAlign: 'left' }} className="space-y-3 text-left w-full">
              <div style={{ textAlign: 'left' }} className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left w-full">
                <div style={{ textAlign: 'left' }} className="text-sm font-medium text-white mb-2 text-left">"Just integrated dynamic lighting and shadow effects..."</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-pink-400 font-bold text-left">❤️ 42 Likes • 12 Comments</div>
              </div>
            </div>
          </div>
        );
      case 'devlogs':
        return (
          <div style={{ textAlign: 'left' }} className="text-left w-full">
            <h2 style={{ textAlign: 'left' }} className="text-xl font-bold text-white mb-4 text-left w-full">DevLogs (Developer Logs)</h2>
            <div style={{ textAlign: 'left' }} className="space-y-3 text-left w-full">
              <div style={{ textAlign: 'left' }} className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left w-full">
                <div style={{ textAlign: 'left' }} className="text-sm font-bold text-white text-left">DevLog #4: Lighting Setup</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 mt-1 text-left">Published 3 days ago</div>
              </div>
            </div>
          </div>
        );
      case 'history':
        return (
          <div style={{ textAlign: 'left' }} className="text-left w-full">
            <h2 style={{ textAlign: 'left' }} className="text-xl font-bold text-white mb-4 text-left w-full">Play History</h2>
            <div style={{ textAlign: 'left' }} className="space-y-3 text-left w-full">
              <div className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 flex justify-between text-left w-full">
                <span style={{ textAlign: 'left' }} className="text-sm font-bold text-white text-left">Quantum Runner 3D</span>
                <span style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">Today, 4:30 PM</span>
              </div>
            </div>
          </div>
        );
      case 'quests':
        return (
          <div style={{ textAlign: 'left' }} className="text-left w-full">
            <h2 style={{ textAlign: 'left' }} className="text-xl font-bold text-white mb-4 text-left w-full">Earned Badges & Quests</h2>
            <div style={{ textAlign: 'left' }} className="space-y-3 text-left w-full">
              <div style={{ textAlign: 'left' }} className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left w-full">
                <div style={{ textAlign: 'left' }} className="text-sm font-bold text-white text-left">🏆 Core Drive 2 Master</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 mt-1 text-left">Unlocked by publishing 1st game build.</div>
              </div>
            </div>
          </div>
        );
      case 'saved':
        return (
          <div style={{ textAlign: 'left' }} className="text-left w-full">
            <h2 style={{ textAlign: 'left' }} className="text-xl font-bold text-white mb-4 text-left w-full">Saved / Bookmarked Projects</h2>
            <div style={{ textAlign: 'left' }} className="space-y-3 text-left w-full">
              <div style={{ textAlign: 'left' }} className="p-4 bg-slate-800/80 rounded-xl border border-slate-700/50 text-left w-full">
                <div style={{ textAlign: 'left' }} className="text-sm font-bold text-white text-left">Neon Protocol Zero</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 mt-1 text-left">Bookmarked for offline testing</div>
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
      style={{ textAlign: 'left', alignItems: 'flex-start' }}
      className="min-h-screen bg-[#070514] text-white flex flex-col items-start px-3.5 sm:px-4 py-8 max-w-2xl mx-auto w-full relative select-none text-left overflow-x-hidden"
    >
      <div className="absolute top-0 left-1/4 w-80 h-80 bg-pink-600/15 rounded-full blur-[100px] pointer-events-none"></div>

      {/* Pure Full-Screen Developer Game Stage (No dummy game; plays developer-published game across any screen) */}
      {activePlayingGame && (
        <div
          ref={gameStageRef}
          key={gameRunKey}
          className="fixed inset-0 z-40 w-screen h-screen bg-[#050310] flex items-center justify-center overflow-hidden"
        >
          <div
            className={`relative bg-[#050310] overflow-hidden flex items-center justify-center ${
              detectedMode === 'vertical'
                ? 'w-full h-full max-w-md mx-auto'
                : 'w-full h-full'
            }`}
          >
            {resumeCountdown !== null ? (
              <div className="text-center space-y-2 px-4">
                <div className="text-xs sm:text-sm uppercase tracking-widest text-emerald-300 font-extrabold">
                  Resuming Game
                </div>
                <div className="text-5xl sm:text-6xl font-black text-white">{resumeCountdown}s</div>
                <div className="text-xs sm:text-sm text-slate-200">
                  Score: <strong className="text-amber-300">{gameScore}</strong>
                </div>
              </div>
            ) : isGameLost ? (
              <div className="text-center space-y-4 px-5 py-6 rounded-2xl bg-slate-950/95 border border-pink-500/40 max-w-sm w-full mx-4">
                <div className="text-sm sm:text-base font-black uppercase tracking-wider text-rose-400">
                  Oops! Game Over
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white">
                  Score: <span className="text-amber-300">{gameScore}</span>
                </div>
                <button
                  type="button"
                  onClick={handleContinueAfterLose}
                  className="w-full py-2.5 px-5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 text-sm sm:text-base font-black shadow-lg cursor-pointer"
                >
                  Continue
                </button>
              </div>
            ) : (
              <iframe
                src={resolveDeveloperGameSource(activePlayingGame)}
                title={activePlayingGame.title}
                className="w-full h-full border-0 block"
                allow="fullscreen; autoplay; gamepad"
                allowFullScreen
              />
            )}
          </div>
        </div>
      )}

      {/* Large-Screen "No Ad" Overlay after Continue (Since no company ad is attached yet) */}
      {showAdModal && (
        <div
          id="indiepulse-no-ad-screen"
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white space-y-4"
        >
          <div className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300">
            No Ad
          </div>
          <div className="text-2xl sm:text-4xl font-black text-white">
            No Ad Available
          </div>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md">
            Continuing your game with Score: <strong className="text-amber-300">{gameScore}</strong> in{' '}
            <strong className="text-emerald-400">{adSecondsLeft}s</strong>...
          </p>
        </div>
      )}

      {/* Header & Back Button (Left locked across mobile & laptop) */}
      <div style={{ textAlign: 'left', alignItems: 'flex-start' }} className="flex flex-col items-start gap-3 mb-6 text-left w-full">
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

        <h1 style={{ textAlign: 'left' }} className="text-2xl font-black tracking-wide text-white text-left w-full">
          {selectedView ? 'Activity Details' : 'Your Activity'}
        </h1>
        <p style={{ textAlign: 'left' }} className="text-xs text-slate-300 text-left w-full">
          {selectedView ? 'Detailed view of your selected activity log.' : 'Manage your game interactions, published content, and play history across IndiePulse.'}
        </p>
      </div>

      {/* Dynamic View Container */}
      {selectedView ? (
        <div style={{ textAlign: 'left' }} className="bg-slate-900/90 border border-pink-500/40 rounded-2xl p-3.5 sm:p-6 shadow-[0_0_25px_rgba(236,72,153,0.15)] text-left w-full overflow-hidden">
          {renderContent()}
        </div>
      ) : (
        <div style={{ textAlign: 'left' }} className="bg-slate-900/90 border border-pink-500/40 rounded-2xl overflow-hidden divide-y divide-slate-800/80 shadow-[0_0_25px_rgba(236,72,153,0.15)] mb-6 text-left w-full">
          
          {/* Section 1: Interactions */}
          <div style={{ textAlign: 'left' }} className="p-3 bg-pink-500/10 text-pink-300 text-[10px] font-bold uppercase tracking-wider text-left">
            Interactions & Feedback
          </div>

          <div onClick={() => setSelectedView('likes')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div style={{ textAlign: 'left' }} className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">❤️</span>
              <div style={{ textAlign: 'left' }} className="text-left">
                <div style={{ textAlign: 'left' }} className="text-sm font-semibold text-white text-left">Game Likes & Favorites</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">View your bookmarked and liked indie games</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('reviews')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div style={{ textAlign: 'left' }} className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">⭐</span>
              <div style={{ textAlign: 'left' }} className="text-left">
                <div style={{ textAlign: 'left' }} className="text-sm font-semibold text-white text-left">Reviews & Ratings</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">Manage your ratings and game reviews</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('comments')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div style={{ textAlign: 'left' }} className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">💬</span>
              <div style={{ textAlign: 'left' }} className="text-left">
                <div style={{ textAlign: 'left' }} className="text-sm font-semibold text-white text-left">Comments & DevLogs</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">History of comments on community posts and developer logs</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          {/* Section 2: Content Shared */}
          <div style={{ textAlign: 'left' }} className="p-3 bg-purple-500/10 text-purple-300 text-[10px] font-bold uppercase tracking-wider text-left">
            Content You Shared & Published
          </div>

          <div onClick={() => setSelectedView('published')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div style={{ textAlign: 'left' }} className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">🎮</span>
              <div style={{ textAlign: 'left' }} className="text-left">
                <div style={{ textAlign: 'left' }} className="text-sm font-semibold text-white text-left">Published Games</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">Manage your uploaded builds and live indie projects</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('posts')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div style={{ textAlign: 'left' }} className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">📢</span>
              <div style={{ textAlign: 'left' }} className="text-left">
                <div style={{ textAlign: 'left' }} className="text-sm font-semibold text-white text-left">Community Posts</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">Your shared community updates and feeds</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('devlogs')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div style={{ textAlign: 'left' }} className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">🛠️</span>
              <div style={{ textAlign: 'left' }} className="text-left">
                <div style={{ textAlign: 'left' }} className="text-sm font-semibold text-white text-left">DevLogs (Developer Logs)</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">Track your game development progress logs</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          {/* Section 3: Gaming History */}
          <div style={{ textAlign: 'left' }} className="p-3 bg-indigo-500/10 text-indigo-300 text-[10px] font-bold uppercase tracking-wider text-left">
            Gaming History & Utility
          </div>

          <div onClick={() => setSelectedView('history')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div style={{ textAlign: 'left' }} className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">🕒</span>
              <div style={{ textAlign: 'left' }} className="text-left">
                <div style={{ textAlign: 'left' }} className="text-sm font-semibold text-white text-left">Play History</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">History of games you have played recently</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('quests')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div style={{ textAlign: 'left' }} className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">🏆</span>
              <div style={{ textAlign: 'left' }} className="text-left">
                <div style={{ textAlign: 'left' }} className="text-sm font-semibold text-white text-left">Earned Badges & Quests</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">View completed octalysis quests and rewards</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

          <div onClick={() => setSelectedView('saved')} className="flex items-center justify-between p-4 hover:bg-slate-800/60 transition-colors cursor-pointer text-left">
            <div style={{ textAlign: 'left' }} className="flex items-center gap-3 text-left">
              <span className="text-lg shrink-0">⭐</span>
              <div style={{ textAlign: 'left' }} className="text-left">
                <div style={{ textAlign: 'left' }} className="text-sm font-semibold text-white text-left">Saved / Bookmarked Projects</div>
                <div style={{ textAlign: 'left' }} className="text-xs text-slate-400 text-left">Projects saved for future gameplay or inspection</div>
              </div>
            </div>
            <span className="text-pink-400 shrink-0">→</span>
          </div>

        </div>
      )}
    </main>
  );
}