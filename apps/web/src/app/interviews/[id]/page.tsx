'use client';

import type {
  BookmarkToggleResponseDto,
  CommentDto,
  FlagEntityType,
  PostResponseDto,
  VoteToggleResponseDto,
} from '@gradagora/contracts';
import {
  ArrowLeft,
  ArrowUp,
  BadgeCheck,
  Bookmark,
  Clock,
  Flag,
  MessageSquare,
  Reply,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { FlagModal } from '@/components/flag-modal';
import { MarkdownRenderer } from '@/components/markdown-renderer';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/input';
import { ApiClientError, useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/cn';
import { getAvatarTint, getInitials } from '@/lib/initials';

const VERDICT_VARIANT: Record<string, BadgeVariant> = {
  SELECTED: 'emerald',
  REJECTED: 'rose',
  WAITLISTED: 'amber',
  PENDING: 'slate',
};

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
  const [submitting, setSubmitting] = useState(false);

  const handleReplySubmit = async () => {
    if (!replyBody.trim()) return;
    setSubmitting(true);
    try {
      await onReply(comment.id, replyBody, replyAnon);
      setReplyBody('');
      setReplyOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="border-l-2 border-slate-200/80 pl-4 dark:border-slate-800">
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[10px] font-semibold',
                getAvatarTint(comment.author.displayName),
              )}
            >
              {getInitials(comment.author.displayName)}
            </div>
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {comment.author.displayName}
            </span>
            {comment.isAnonymous && (
              <Badge variant="slate" className="px-1.5 py-0 text-[10px]">
                Anonymous
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => setReplyOpen((o) => !o)}
            >
              <Reply className="h-3 w-3" />
              Reply
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
              onClick={() => onFlag('COMMENT', comment.id)}
            >
              <Flag className="h-3 w-3" />
              Flag
            </Button>
          </div>
        </div>
        <div className="mt-2.5 text-sm">
          <MarkdownRenderer content={comment.body} />
        </div>
        {replyOpen && (
          <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Textarea
              rows={2}
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              placeholder="Write a helpful follow-up reply…"
              className="text-xs"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={replyAnon}
                  onChange={(e) => setReplyAnon(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Post anonymously
              </label>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setReplyOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  loading={submitting}
                  onClick={() => void handleReplySubmit()}
                >
                  Post Reply
                </Button>
              </div>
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
  const [postingComment, setPostingComment] = useState(false);
  const [verifying, setVerifying] = useState(false);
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
    try {
      const res = await apiFetch<{ data: VoteToggleResponseDto }>(`/posts/${post.id}/vote`, {
        method: 'POST',
      });
      setPost((prev) =>
        prev ? { ...prev, hasVoted: res.data.hasVoted, upvoteCount: res.data.upvoteCount } : prev,
      );
    } catch {
      toast.error('Could not update upvote');
    }
  };

  const handleBookmark = async () => {
    if (!post) return;
    try {
      const res = await apiFetch<{ data: BookmarkToggleResponseDto }>(
        `/posts/${post.id}/bookmark`,
        { method: 'POST' },
      );
      setPost((prev) => (prev ? { ...prev, hasBookmarked: res.data.hasBookmarked } : prev));
      toast.success(res.data.hasBookmarked ? 'Saved to bookmarks' : 'Removed from bookmarks');
    } catch {
      toast.error('Could not update bookmark');
    }
  };

  const handleVerify = async () => {
    if (!post) return;
    setVerifying(true);
    try {
      const res = await apiFetch<{ data: PostResponseDto }>(`/posts/${post.id}/verify`, {
        method: 'POST',
      });
      setPost(res.data);
      toast.success('Post verified by faculty and logged in audit trail');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.apiError.message : 'Verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const submitComment = async (parentId: string | null, body: string, isAnonymous: boolean) => {
    if (!post) return;
    try {
      await apiFetch<{ data: CommentDto }>(`/posts/${post.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ parentId, body, isAnonymous }),
      });
      toast.success(parentId ? 'Reply posted' : 'Comment posted');
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.apiError.message : 'Failed to post comment');
    }
  };

  const handleRootComment = async () => {
    if (!commentBody.trim()) return;
    setPostingComment(true);
    try {
      await submitComment(null, commentBody, commentAnon);
      setCommentBody('');
    } finally {
      setPostingComment(false);
    }
  };

  if (isLoading || !user) {
    return (
      <AppShell breadcrumb="Interviews" title="Experience">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
          <div className="lg:col-span-4">
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (error || !post) {
    return (
      <AppShell breadcrumb="Interviews" title="Experience">
        <div className="flex flex-col items-start gap-4">
          <Link
            href="/interviews"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Interview Hub
          </Link>
          <Card className="w-full">
            <CardContent className="py-12 text-center">
              <p className="text-sm text-rose-600 dark:text-rose-400">
                {error ?? 'Loading interview experience…'}
              </p>
            </CardContent>
          </Card>
        </div>
      </AppShell>
    );
  }

  const canVerify = user.role === 'FACULTY' || user.role === 'SUPER_ADMIN';

  return (
    <AppShell breadcrumb="Interviews" title={post.roleTitle}>
      <div className="mb-5">
        <Link
          href="/interviews"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Interview Hub
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Reader Column */}
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardContent className="space-y-5 p-6">
              <div className="flex items-start gap-3.5 border-b border-slate-100 pb-5 dark:border-slate-800">
                <div
                  className={cn(
                    'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border text-sm font-bold',
                    getAvatarTint(post.company.name),
                  )}
                >
                  {getInitials(post.company.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {post.company.name}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {post.driveType.replace(/_/g, ' ')}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Batch {post.batchYear}
                    </span>
                  </div>
                  <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-950 sm:text-2xl dark:text-white">
                    {post.roleTitle}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant={VERDICT_VARIANT[post.verdict] ?? 'slate'} className="font-mono">
                      {post.verdict}
                    </Badge>
                    {post.verifiedAt && post.verifiedBy && (
                      <Badge variant="emerald">
                        <BadgeCheck className="h-3 w-3" />
                        Verified by {post.verifiedBy.displayName}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Overview
                </h2>
                <MarkdownRenderer content={post.summary} />
              </div>
            </CardContent>
          </Card>

          {/* Rounds */}
          <div className="space-y-4">
            {post.rounds.map((round) => (
              <Card key={round.roundNumber}>
                <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
                  <CardTitle className="flex items-center gap-2">
                    <Badge variant="indigo" className="font-mono">
                      Round {round.roundNumber}
                    </Badge>
                    <span>{round.type.replace(/_/g, ' ')}</span>
                  </CardTitle>
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    {round.durationMinutes} min
                  </span>
                </CardHeader>
                <CardContent className="space-y-4">
                  <MarkdownRenderer content={round.contentMarkdown} />
                  {round.mediaObjectKeys.length > 0 && (
                    <div className="grid gap-3 pt-1 sm:grid-cols-2">
                      {round.mediaObjectKeys.map((key) => {
                        const url = round.mediaUrls[key];
                        return url ? (
                          <img
                            key={key}
                            src={url}
                            alt={`Round ${round.roundNumber} attachment`}
                            className="max-h-80 w-full rounded-lg border border-slate-200 bg-slate-50 object-contain dark:border-slate-700 dark:bg-slate-950"
                          />
                        ) : null;
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Discussion Section */}
          <section className="space-y-4 pt-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-slate-400" />
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                Discussion ({comments.length})
              </h2>
            </div>

            <Card>
              <CardContent className="space-y-3 p-4">
                <Textarea
                  rows={3}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder="Ask a follow-up question or share an alternative approach…"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={commentAnon}
                      onChange={(e) => setCommentAnon(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Post Anonymously
                  </label>
                  <Button
                    size="sm"
                    loading={postingComment}
                    disabled={!commentBody.trim()}
                    onClick={() => void handleRootComment()}
                  >
                    Post Comment
                  </Button>
                </div>
              </CardContent>
            </Card>

            {comments.length === 0 ? (
              <EmptyState
                icon={<MessageSquare className="h-5 w-5" />}
                title="No comments yet"
                description="Be the first to ask a follow-up question about this interview experience."
              />
            ) : (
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
            )}
          </section>
        </div>

        {/* Sticky Sidebar Metadata & Actions */}
        <aside className="lg:col-span-4">
          <div className="sticky top-20 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Experience Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <dl className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Author</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {post.author.displayName}
                      {post.author.isAnonymous && (
                        <span className="ml-1 text-slate-400">(Anon)</span>
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Company</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {post.company.name}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Drive Type</dt>
                    <dd className="font-mono text-slate-700 dark:text-slate-300">
                      {post.driveType}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Batch</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {post.batchYear}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Difficulty</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {post.difficulty} / 5
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Rounds</dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {post.rounds.length}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <Button
                    variant={post.hasVoted ? 'primary' : 'outline'}
                    className="w-full justify-center"
                    onClick={() => void handleVote()}
                  >
                    <ArrowUp className="h-4 w-4" />
                    {post.hasVoted ? 'Upvoted' : 'Upvote'} ({post.upvoteCount})
                  </Button>
                  <Button
                    variant="outline"
                    className={cn(
                      'w-full justify-center',
                      post.hasBookmarked &&
                        'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200',
                    )}
                    onClick={() => void handleBookmark()}
                  >
                    <Bookmark
                      className={cn('h-4 w-4', post.hasBookmarked && 'fill-current')}
                    />
                    {post.hasBookmarked ? 'Bookmarked' : 'Bookmark'}
                  </Button>
                  {canVerify && !post.verifiedAt && (
                    <Button
                      variant="secondary"
                      loading={verifying}
                      className="w-full justify-center bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-emerald-600 dark:text-white dark:hover:bg-emerald-500"
                      onClick={() => void handleVerify()}
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Verify Post
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    className="w-full justify-center text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                    onClick={() => setFlagTarget({ entityType: 'POST', entityId: post.id })}
                  >
                    <Flag className="h-4 w-4" />
                    Flag / Report
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </aside>
      </div>

      {flagTarget && (
        <FlagModal
          entityType={flagTarget.entityType}
          entityId={flagTarget.entityId}
          onClose={() => setFlagTarget(null)}
        />
      )}
    </AppShell>
  );
}
