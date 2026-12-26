'use client';

import type {
  BookmarkToggleResponseDto,
  CommentDto,
  FlagEntityType,
  PostResponseDto,
  VoteToggleResponseDto,
} from '@gradagora/contracts';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FlagModal } from '@/components/flag-modal';
import { MarkdownRenderer } from '@/components/markdown-renderer';
import { ApiClientError, useAuth } from '@/lib/auth-context';

function CommentItem({
  comment,
  onReply,
  onFlag,
}: {
  comment: CommentDto;
  onReply: (parentId: string, body: string, isAnonymous: boolean) => Promise<void>;
  onFlag: (entityType: FlagEntityType, entityId: string) => void;
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [replyAnon, setReplyAnon] = useState(false);

  return (
    <div className="border-l-2 border-slate-200 pl-4">
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <p className="text-xs text-slate-500">
          <span className="font-semibold text-slate-800">{comment.author.displayName}</span>
          {comment.isAnonymous && ' (anonymous)'}
        </p>
        <div className="mt-1">
          <MarkdownRenderer content={comment.body} />
        </div>
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setReplyOpen((o) => !o)}
            className="text-xs font-medium text-indigo-600 hover:underline"
          >
            Reply
          </button>
          <button
            type="button"
            onClick={() => onFlag('COMMENT', comment.id)}
            className="text-xs font-medium text-slate-500 hover:text-red-700 hover:underline"
          >
            Flag
          </button>
        </div>
        {replyOpen && (
          <div className="mt-2 space-y-2">
            <textarea
              rows={2}
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              className="w-full rounded border border-slate-300 p-2 text-xs"
              placeholder="Write a reply…"
            />
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={replyAnon}
                  onChange={(e) => setReplyAnon(e.target.checked)}
                />
                Anonymous
              </label>
              <button
                type="button"
                onClick={() => {
                  if (!replyBody.trim()) return;
                  void onReply(comment.id, replyBody, replyAnon).then(() => {
                    setReplyBody('');
                    setReplyOpen(false);
                  });
                }}
                className="rounded bg-slate-950 px-3 py-1 text-xs font-medium text-white"
              >
                Post Reply
              </button>
            </div>
          </div>
        )}
      </div>
      {comment.replies.length > 0 && (
        <div className="mt-3 space-y-3">
          {comment.replies.map((reply) => (
            <CommentItem key={reply.id} comment={reply} onReply={onReply} onFlag={onFlag} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function InterviewDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading, apiFetch } = useAuth();
  const [post, setPost] = useState<PostResponseDto | null>(null);
  const [comments, setComments] = useState<CommentDto[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [commentAnon, setCommentAnon] = useState(false);
  const [flagTarget, setFlagTarget] = useState<{
    entityType: FlagEntityType;
    entityId: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  const loadData = useCallback(async () => {
    if (!user || !params.id) return;
    try {
      const [postRes, commentsRes] = await Promise.all([
        apiFetch<{ data: PostResponseDto }>(`/posts/${params.id}`),
        apiFetch<{ data: CommentDto[] }>(`/posts/${params.id}/comments`),
      ]);
      setPost(postRes.data);
      setComments(commentsRes.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.apiError.message : 'Failed to load post');
    }
  }, [user, params.id, apiFetch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleVote = async () => {
    if (!post) return;
    const res = await apiFetch<{ data: VoteToggleResponseDto }>(`/posts/${post.id}/vote`, {
      method: 'POST',
    });
    setPost((prev) =>
      prev ? { ...prev, hasVoted: res.data.hasVoted, upvoteCount: res.data.upvoteCount } : prev,
    );
  };

  const handleBookmark = async () => {
    if (!post) return;
    const res = await apiFetch<{ data: BookmarkToggleResponseDto }>(
      `/posts/${post.id}/bookmark`,
      { method: 'POST' },
    );
    setPost((prev) => (prev ? { ...prev, hasBookmarked: res.data.hasBookmarked } : prev));
  };

  const handleVerify = async () => {
    if (!post) return;
    const res = await apiFetch<{ data: PostResponseDto }>(`/posts/${post.id}/verify`, {
      method: 'POST',
    });
    setPost(res.data);
  };

  const submitComment = async (parentId: string | null, body: string, isAnonymous: boolean) => {
    if (!post) return;
    await apiFetch<{ data: CommentDto }>(`/posts/${post.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ parentId, body, isAnonymous }),
    });
    await loadData();
  };

  if (isLoading || !user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-4xl items-center justify-center px-6">
        <p className="text-sm text-slate-500">Loading…</p>
      </main>
    );
  }

  if (error || !post) {
    return (
      <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center gap-4 px-6">
        <p className="text-sm text-red-600">{error ?? 'Loading post…'}</p>
        <Link href="/interviews" className="text-sm text-indigo-600 hover:underline">
          ← Back to Interview Hub
        </Link>
      </main>
    );
  }

  const canVerify = user.role === 'FACULTY' || user.role === 'SUPER_ADMIN';

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col gap-6 px-6 py-12">
      <Link href="/interviews" className="text-sm text-indigo-600 hover:underline">
        ← Back to Interview Hub
      </Link>

      <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
              {post.company.name} · {post.driveType} · Batch {post.batchYear}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-950">{post.roleTitle}</h1>
            <p className="mt-1 text-xs text-slate-500">
              Posted by <strong className="text-slate-800">{post.author.displayName}</strong>
              {post.author.isAnonymous && ' · Anonymous'} · Difficulty {post.difficulty}/5
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {post.verifiedAt && post.verifiedBy && (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                Faculty Verified · {post.verifiedBy.displayName}
              </span>
            )}
            <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs text-slate-700">
              {post.verdict}
            </span>
          </div>
        </header>

        <div className="mt-4">
          <MarkdownRenderer content={post.summary} />
        </div>

        <div className="mt-6 space-y-4">
          {post.rounds.map((round) => (
            <section
              key={round.roundNumber}
              className="rounded-lg border border-slate-200 bg-slate-50 p-4"
            >
              <h2 className="mb-2 text-sm font-semibold text-slate-900">
                Round {round.roundNumber}: {round.type} ({round.durationMinutes} min)
              </h2>
              <MarkdownRenderer content={round.contentMarkdown} />
              {round.mediaObjectKeys.length > 0 && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {round.mediaObjectKeys.map((key) => {
                    const url = round.mediaUrls[key];
                    return url ? (
                      <img
                        key={key}
                        src={url}
                        alt={`Round ${round.roundNumber} attachment`}
                        className="rounded-lg border border-slate-200 object-contain max-h-80 bg-white"
                      />
                    ) : null;
                  })}
                </div>
              )}
            </section>
          ))}
        </div>

        <footer className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => void handleVote()}
            className={`rounded-lg border px-4 py-1.5 text-sm font-medium ${
              post.hasVoted
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            ▲ Upvote ({post.upvoteCount})
          </button>
          <button
            type="button"
            onClick={() => void handleBookmark()}
            className={`rounded-lg border px-4 py-1.5 text-sm font-medium ${
              post.hasBookmarked
                ? 'border-amber-500 bg-amber-50 text-amber-800'
                : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            {post.hasBookmarked ? '★ Bookmarked' : '☆ Bookmark'}
          </button>
          <button
            type="button"
            onClick={() => setFlagTarget({ entityType: 'POST', entityId: post.id })}
            className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 hover:border-red-300 hover:text-red-700"
          >
            Flag / Report
          </button>
          {canVerify && !post.verifiedAt && (
            <button
              type="button"
              onClick={() => void handleVerify()}
              className="ml-auto rounded-lg bg-emerald-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Verify Post
            </button>
          )}
        </footer>
      </article>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-950">Discussion</h2>
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
          <textarea
            rows={3}
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder="Ask a follow-up question or share an alternative approach…"
            className="w-full rounded-md border border-slate-300 p-2 text-sm"
          />
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={commentAnon}
                onChange={(e) => setCommentAnon(e.target.checked)}
              />
              Post Anonymously
            </label>
            <button
              type="button"
              onClick={() => {
                if (!commentBody.trim()) return;
                void submitComment(null, commentBody, commentAnon).then(() => setCommentBody(''));
              }}
              className="rounded-lg bg-slate-950 px-4 py-1.5 text-xs font-semibold text-white"
            >
              Post Comment
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {comments.map((c) => (
            <CommentItem
              key={c.id}
              comment={c}
              onReply={submitComment}
              onFlag={(entityType, entityId) => setFlagTarget({ entityType, entityId })}
            />
          ))}
        </div>
      </section>

      {flagTarget && (
        <FlagModal
          entityType={flagTarget.entityType}
          entityId={flagTarget.entityId}
          onClose={() => setFlagTarget(null)}
        />
      )}
    </main>
  );
}
