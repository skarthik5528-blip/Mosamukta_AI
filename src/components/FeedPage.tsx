import React, { useEffect, useState } from 'react';
import {
  Bell,
  Bookmark,
  ExternalLink,
  Flag,
  Globe,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  PlusSquare,
  RefreshCw,
  Search,
  Send,
  Share2,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  addFeedComment,
  deleteFeedComment,
  deleteFeedPost,
  FEED_CATEGORIES,
  fetchExternalFeed,
  fetchFeedPosts,
  fetchSingleFeedPost,
  getOrCreateFeedUser,
  refreshExternalFeed,
  reportFeedPost,
  toggleLikePost,
  toggleSavePost,
  updateFeedDisplayName,
  type ExternalFeedItem,
  type ExternalSourceStatus,
  type PublicFeedPost,
} from '../services/feedClient';
import { CreatePostModal } from './CreatePostModal';

function renderSafeTextWithNonClickableUrls(text: string): React.ReactNode[] {
  const urlRx = /(https?:\/\/[^\s]+)/gi;
  const parts = text.split(urlRx);
  return parts.map((part, i) =>
    /^https?:\/\//i.test(part) ? (
      <span
        key={i}
        title="Links in community posts are disabled for your safety"
        className="font-mono text-xs bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200 select-all"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

type SourceFilter = 'All' | 'Google / News' | 'Instagram' | 'Community Posts';

function isRecentWithin48Hours(iso: string): boolean {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts <= 48 * 3600 * 1000;
}

export const FeedPage: React.FC = () => {
  const [posts, setPosts] = useState<PublicFeedPost[]>([]);
  const [externalItems, setExternalItems] = useState<ExternalFeedItem[]>([]);
  const [googleStatus, setGoogleStatus] = useState<ExternalSourceStatus | null>(null);
  const [instagramStatus, setInstagramStatus] = useState<ExternalSourceStatus | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All Posts');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'latest' | 'most_liked' | 'most_discussed'>('latest');
  const [savedOnly, setSavedOnly] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [showNotifications, setShowNotifications] = useState<boolean>(false);
  const [showProfileMenu, setShowProfileMenu] = useState<boolean>(false);
  const [displayName, setDisplayName] = useState<string>(() => getOrCreateFeedUser().displayName);

  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [replyTarget, setReplyTarget] = useState<{ postId: string; commentId: string; author: string } | null>(null);
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<string>('Fake or misleading post');
  const [reportDesc, setReportDesc] = useState<string>('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  const loadPosts = async (targetPage = 1, append = false) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      // Check deep link #/feed?post=<id>
      const hash = typeof window !== 'undefined' ? window.location.hash : '';
      const qIdx = hash.indexOf('?');
      const deepPostId =
        qIdx !== -1 ? new URLSearchParams(hash.slice(qIdx + 1)).get('post') : null;

      if (deepPostId && targetPage === 1 && !append && !searchQuery && selectedCategory === 'All Posts' && !savedOnly) {
        const single = await fetchSingleFeedPost(deepPostId);
        if (single.ok && single.post) {
          setPosts([single.post]);
          setHasMore(false);
          return;
        }
      }

      const includeCommunity = sourceFilter === 'All' || sourceFilter === 'Community Posts';
      const includeExternal =
        !savedOnly && (sourceFilter === 'All' || sourceFilter === 'Google / News' || sourceFilter === 'Instagram');

      const [commRes, extRes] = await Promise.all([
        includeCommunity
          ? fetchFeedPosts({
              category: selectedCategory,
              search: searchQuery,
              sort: sortBy,
              savedOnly,
              page: targetPage,
              limit: 6,
            })
          : Promise.resolve({
              ok: true,
              posts: [] as PublicFeedPost[],
              hasMore: false,
              total: 0,
              error: undefined as string | undefined,
            }),
        includeExternal && targetPage === 1 && !append
          ? fetchExternalFeed({
              source: sourceFilter,
              category: selectedCategory,
              search: searchQuery,
            })
          : Promise.resolve(null),
      ]);

      if (!commRes.ok) {
        setErrorMsg(commRes.error || 'Unable to load Feed.');
        return;
      }

      setPosts((prev) => (append ? [...prev, ...commRes.posts] : commRes.posts));
      setHasMore(commRes.hasMore);
      setPage(targetPage);

      if (extRes) {
        if (extRes.ok) {
          setExternalItems(extRes.items);
          setGoogleStatus(extRes.googleStatus || null);
          setInstagramStatus(extRes.instagramStatus || null);
          setLastRefreshedAt(extRes.lastRefreshedAt || null);
        }
      } else if (!includeExternal) {
        setExternalItems([]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadPosts(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceFilter, selectedCategory, sortBy, savedOnly]);

  // Automatic periodic refresh every 15 minutes while Feed is open
  useEffect(() => {
    const id = setInterval(() => {
      void loadPosts(1, false);
    }, 15 * 60 * 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceFilter, selectedCategory, sortBy, savedOnly]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshExternalFeed();
      await loadPosts(1, false);
      showToast('Feed refreshed.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadPosts(1, false);
  };

  const replacePostInList = (updated: PublicFeedPost) => {
    setPosts((prev) => {
      const next = prev.map((p) => (p.id === updated.id ? updated : p));
      return savedOnly ? next.filter((p) => p.saved_by_me) : next;
    });
  };

  const handleLike = async (post: PublicFeedPost) => {
    const res = await toggleLikePost(post.id, post.liked_by_me);
    if (res.ok && res.post) replacePostInList(res.post);
    else if (res.error) showToast(res.error);
  };

  const handleSave = async (post: PublicFeedPost) => {
    const res = await toggleSavePost(post.id, post.saved_by_me);
    if (res.ok && res.post) {
      replacePostInList(res.post);
      showToast(res.post.saved_by_me ? 'Post saved to bookmarks.' : 'Removed from saved posts.');
    } else if (res.error) showToast(res.error);
  };

  const handleShare = async (post: PublicFeedPost) => {
    const shareUrl = `${window.location.origin}/#/feed?post=${encodeURIComponent(post.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: post.title,
          text: `Mosamukta AI Fraud Awareness: ${post.title}`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard?.writeText(shareUrl);
      showToast('Post link copied to clipboard.');
    } catch {
      showToast('Copy link unavailable.');
    }
  };

  const handleAddComment = async (postId: string) => {
    const text = (commentInputs[postId] || '').trim();
    if (!text) return;
    const parentId = replyTarget?.postId === postId ? replyTarget.commentId : undefined;
    const res = await addFeedComment(postId, text, parentId);
    if (res.ok && res.post) {
      replacePostInList(res.post);
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      setReplyTarget(null);
    } else if (res.error) {
      showToast(res.error);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    const res = await deleteFeedComment(commentId);
    if (res.ok && res.post) {
      replacePostInList(res.post);
    } else if (res.error) {
      showToast(res.error);
    }
  };

  const handleDeletePost = async (postId: string) => {
    const res = await deleteFeedPost(postId);
    if (res.ok) {
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      showToast('Post deleted.');
    } else if (res.error) {
      showToast(res.error);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingPostId) return;
    const res = await reportFeedPost(reportingPostId, reportReason, reportDesc);
    setReportingPostId(null);
    setReportDesc('');
    showToast(res.ok ? res.message || 'Report submitted.' : res.error || 'Report failed.');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Top Feed Navigation Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.04)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Community Fraud Awareness Feed</h2>
            <p className="text-xs text-slate-500">
              Real-world scam experiences &amp; safety insights. Community posts are user reports, not official verification.
            </p>
          </div>

          <div className="flex items-center gap-2 relative">
            <button
              type="button"
              aria-label="Refresh feed"
              disabled={isRefreshing}
              onClick={() => void handleManualRefresh()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              aria-label="Saved posts"
              onClick={() => setSavedOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                savedOnly
                  ? 'bg-[#EEF3EE] border-[#4F6F52] text-[#2C4430]'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Saved</span>
            </button>

            <button
              type="button"
              aria-label="Notifications"
              onClick={() => {
                setShowNotifications((v) => !v);
                setShowProfileMenu(false);
              }}
              className="p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
            </button>

            <button
              type="button"
              aria-label="Profile menu"
              onClick={() => {
                setShowProfileMenu((v) => !v);
                setShowNotifications(false);
              }}
              className="p-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <User className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4F6F52] hover:bg-[#3A5A40] text-white text-xs font-bold cursor-pointer transition"
            >
              <PlusSquare className="w-4 h-4" />
              Create Post
            </button>

            {showNotifications && (
              <div className="absolute right-0 top-11 z-30 w-72 rounded-xl bg-white border border-slate-200 shadow-lg p-3 text-xs space-y-2">
                <p className="font-bold text-slate-900">Safety Alerts</p>
                <p className="text-slate-600">
                  Report cyber fraud immediately at <strong>cybercrime.gov.in</strong> or dial{' '}
                  <strong>1930</strong>.
                </p>
              </div>
            )}

            {showProfileMenu && (
              <div className="absolute right-0 top-11 z-30 w-64 rounded-xl bg-white border border-slate-200 shadow-lg p-3 text-xs space-y-2">
                <label className="block font-bold text-slate-800">Display Name</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-[#4F6F52]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const updated = updateFeedDisplayName(displayName);
                      setDisplayName(updated.displayName);
                      setShowProfileMenu(false);
                      showToast('Display name updated.');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#4F6F52] text-white font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Search & Sort Row */}
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search scams, platforms, cities, or keywords..."
              aria-label="Search Feed posts"
              className="w-full rounded-xl border border-slate-200 bg-[#F8FAF9] pl-9 pr-3 py-2 text-xs sm:text-sm outline-none focus:bg-white focus:border-[#4F6F52]"
            />
          </div>
          <select
            aria-label="Sort posts"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'latest' | 'most_liked' | 'most_discussed')}
            className="rounded-xl border border-slate-200 bg-[#F8FAF9] px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#4F6F52]"
          >
            <option value="latest">Latest</option>
            <option value="most_liked">Most Liked</option>
            <option value="most_discussed">Most Discussed</option>
          </select>
        </form>

        {/* Source Platform Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['All', 'Google / News', 'Instagram', 'Community Posts'] as SourceFilter[]).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                  sourceFilter === src
                    ? 'bg-[#EEF3EE] border-[#4F6F52] text-[#2C4430]'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {src}
              </button>
            ))}
          </div>
          {lastRefreshedAt && (
            <span className="text-[11px] text-slate-400">
              Updated: {new Date(lastRefreshedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>

        {/* Horizontally Scrollable Category Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {FEED_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#4F6F52] text-white'
                  : 'bg-[#F4F7F4] text-slate-700 hover:bg-[#E4EDE5]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {toastMsg && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-xl bg-[#2C4430] text-white text-xs font-semibold shadow-sm"
        >
          {toastMsg}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-900">
          {errorMsg}
        </div>
      )}

      {/* Source Configuration Notices (only when filtering to an unconfigured external source) */}
      {(sourceFilter === 'Google / News' && googleStatus && !googleStatus.configured) && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <strong>Google / News Integration:</strong> {googleStatus.error}
        </div>
      )}
      {(sourceFilter === 'Instagram' && instagramStatus && !instagramStatus.configured) && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <strong>Instagram Integration:</strong> {instagramStatus.error}
        </div>
      )}

      {/* Feed Posts Stream */}
      {isLoading && posts.length === 0 && externalItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#4F6F52]" />
          Loading community feed...
        </div>
      ) : posts.length === 0 && externalItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-700">No posts found</p>
          <p className="text-xs text-slate-500">
            Try clearing your search filter or be the first to share an awareness story.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* External Live News & Instagram Items */}
          {externalItems.map((item) => (
            <article
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden"
            >
              <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#EEF3EE] text-[#3A5A40] flex items-center justify-center border border-[#C8DAC9] shrink-0">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{item.source_name}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                        {item.source_platform}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#EEF3EE] text-[#2C4430]">
                        {item.source_type}
                      </span>
                      {isRecentWithin48Hours(item.published_at) && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          Latest
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Published: {new Date(item.published_at).toLocaleDateString()} • Retrieved:{' '}
                      {new Date(item.retrieved_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#EEF3EE] text-[#2C4430] text-[11px] font-semibold shrink-0">
                  {item.category}
                </span>
              </div>

              <div className="px-5 pb-3 space-y-2.5">
                <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-700 leading-relaxed">{item.description}</p>
              </div>

              {item.thumbnail_url && (
                <div className="px-5 pb-3">
                  <img
                    src={item.thumbnail_url}
                    alt={item.title}
                    className="w-full max-h-72 object-cover rounded-xl border border-slate-200"
                  />
                </div>
              )}

              {item.ai_summary && (
                <div className="mx-5 mb-3 p-3 rounded-xl bg-[#F4F7F4] border border-[#C8DAC9] text-xs text-slate-800 space-y-1">
                  <div className="font-bold text-[#2C4430] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#4F6F52]" />
                    AI Safety Insight
                  </div>
                  <p>{item.ai_summary}</p>
                </div>
              )}

              <div className="px-5 py-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-400">External source attribution</span>
                <a
                  href={item.original_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#3A5A40] hover:underline"
                >
                  View Original Source <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </article>
          ))}

          {/* Community User-Submitted & Demo Posts */}
          {posts.map((post) => {
            const commentsOpen = openCommentsPostId === post.id;
            return (
              <article
                key={post.id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden"
              >
                {/* Post Header */}
                <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#EEF3EE] text-[#3A5A40] flex items-center justify-center font-bold text-sm border border-[#C8DAC9] shrink-0">
                      {post.author_name.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{post.author_name}</span>
                        {post.is_demo && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                            DEMO POST
                          </span>
                        )}
                        {post.moderation_status === 'Under Review' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                            Under Review
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 mt-0.5">
                        <span>{new Date(post.created_at).toLocaleDateString()}</span>
                        <span>•</span>
                        <span>via {post.contact_method}</span>
                        {(post.city || post.state) && (
                          <>
                            <span>•</span>
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="w-3 h-3" />
                              {[post.city, post.state].filter(Boolean).join(', ')}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className="px-2.5 py-1 rounded-full bg-[#EEF3EE] text-[#2C4430] text-[11px] font-semibold shrink-0">
                    {post.category}
                  </span>
                </div>

                {/* Post Body */}
                <div className="px-5 pb-3 space-y-2.5">
                  <h3 className="text-base font-bold text-slate-900">{post.title}</h3>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {renderSafeTextWithNonClickableUrls(post.description)}
                  </p>

                  {typeof post.loss_amount === 'number' && post.loss_amount > 0 && (
                    <p className="text-xs font-semibold text-rose-700">
                      Reported Loss: ₹{post.loss_amount.toLocaleString('en-IN')}
                    </p>
                  )}

                  {post.advice && (
                    <p className="text-xs text-slate-700 bg-[#F8FAF9] border border-slate-200 rounded-xl p-2.5">
                      <strong>Advice:</strong> {post.advice}
                    </p>
                  )}
                </div>

                {/* Post Media */}
                {post.media_urls.length > 0 && (
                  <div className="px-5 pb-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {post.media_urls.map((url, idx) => (
                      <img
                        key={idx}
                        src={url}
                        alt={`${post.title} attachment ${idx + 1}`}
                        className="w-full max-h-80 object-contain rounded-xl border border-slate-200 bg-slate-50"
                      />
                    ))}
                  </div>
                )}

                {/* AI Safety Insight */}
                {post.ai_summary && (
                  <div className="mx-5 mb-3 p-3 rounded-xl bg-[#F4F7F4] border border-[#C8DAC9] text-xs text-slate-800 space-y-1">
                    <div className="font-bold text-[#2C4430] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#4F6F52]" />
                      AI Safety Insight
                    </div>
                    <p>{post.ai_summary}</p>
                  </div>
                )}

                {/* Action Bar */}
                <div className="px-5 py-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => void handleLike(post)}
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition ${
                        post.liked_by_me ? 'text-rose-600' : 'text-slate-600 hover:text-rose-600'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${post.liked_by_me ? 'fill-rose-600' : ''}`} />
                      <span>{post.like_count}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOpenCommentsPostId(commentsOpen ? null : post.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#3A5A40] cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>{post.comment_count}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShare(post)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#3A5A40] cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>Share</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    {post.is_owner && (
                      <button
                        type="button"
                        aria-label="Delete own post"
                        onClick={() => void handleDeletePost(post.id)}
                        className="text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label="Report post"
                      onClick={() => setReportingPostId(post.id)}
                      className="text-xs text-slate-500 hover:text-amber-700 cursor-pointer"
                    >
                      <Flag className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      aria-label="Save post"
                      onClick={() => void handleSave(post)}
                      className={`cursor-pointer transition ${
                        post.saved_by_me ? 'text-[#4F6F52]' : 'text-slate-500 hover:text-[#4F6F52]'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${post.saved_by_me ? 'fill-[#4F6F52]' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Comments Section */}
                {commentsOpen && (
                  <div className="px-5 py-3 bg-[#F8FAF9] border-t border-slate-100 space-y-3">
                    {post.comments.length === 0 ? (
                      <p className="text-xs text-slate-500">No comments yet. Share a supportive safety tip.</p>
                    ) : (
                      <div className="space-y-2">
                        {post.comments.map((c) => (
                          <div
                            key={c.id}
                            className={`p-2.5 rounded-xl bg-white border border-slate-200 text-xs ${
                              c.parent_comment_id ? 'ml-6' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-800">{c.author_name}</span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReplyTarget({ postId: post.id, commentId: c.id, author: c.author_name })
                                  }
                                  className="text-[11px] text-[#4F6F52] hover:underline cursor-pointer"
                                >
                                  Reply
                                </button>
                                {c.is_owner && (
                                  <button
                                    type="button"
                                    aria-label="Delete comment"
                                    onClick={() => void handleDeleteComment(c.id)}
                                    className="text-rose-600 hover:underline cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-slate-700 mt-1">{renderSafeTextWithNonClickableUrls(c.content)}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {replyTarget?.postId === post.id && (
                      <div className="flex items-center justify-between text-[11px] text-[#3A5A40] bg-[#EEF3EE] px-2.5 py-1 rounded-lg">
                        <span>Replying to {replyTarget.author}</span>
                        <button type="button" onClick={() => setReplyTarget(null)} className="cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={commentInputs[post.id] || ''}
                        onChange={(e) =>
                          setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddComment(post.id);
                          }
                        }}
                        placeholder="Add a comment or safety tip..."
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-[#4F6F52]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddComment(post.id)}
                        className="px-3 py-2 rounded-xl bg-[#4F6F52] hover:bg-[#3A5A40] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}

          {hasMore && (
            <div className="text-center pt-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => void loadPosts(page + 1, true)}
                className="px-5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {isLoading ? 'Loading...' : 'Load More Posts'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Create Post Modal */}
      {showCreateModal && (
        <CreatePostModal
          onPublished={(created) => {
            setShowCreateModal(false);
            setPosts((prev) => [created, ...prev]);
            showToast('Your fraud awareness post has been published.');
          }}
          onClose={() => setShowCreateModal(false)}
        />
      )}

      {/* Report Post Modal */}
      {reportingPostId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report Post"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => void handleReportSubmit(e)}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900">Report Post for Moderation</h3>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none"
            >
              <option>Fake or misleading post</option>
              <option>Personal information exposure</option>
              <option>Harassment</option>
              <option>Spam</option>
              <option>Impersonation</option>
              <option>Suspicious links</option>
              <option>Abusive comments</option>
            </select>
            <textarea
              rows={2}
              value={reportDesc}
              onChange={(e) => setReportDesc(e.target.value)}
              placeholder="Optional details..."
              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingPostId(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
