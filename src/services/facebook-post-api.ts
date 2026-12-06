/**
 * Facebook Post Management API — Client-side Graph API v25.0 wrappers
 * Used by PostDetail page for post editing, deletion, and comment management.
 *
 * Required permissions:
 *   - pages_manage_posts          (edit/delete posts)
 *   - pages_manage_engagement     (reply/hide/delete/like comments)
 *   - pages_read_user_content     (read commenter identity — from.name, from.id, from.picture)
 *   - pages_read_engagement       (read comment metrics — like_count, etc.)
 */

const FB_API_VERSION = 'v25.0';
const FB_BASE_URL = `https://graph.facebook.com/${FB_API_VERSION}`;

// ─── Types ───────────────────────────────────────────────────────

export interface GraphComment {
  id: string;
  message: string;
  from?: { id: string; name: string; picture?: { data?: { url?: string } } };
  created_time: string;
  like_count: number;
  comment_count: number;
  is_hidden: boolean;
  can_hide: boolean;
  can_remove: boolean;
}

export interface CommentsResponse {
  data: GraphComment[];
  paging?: { cursors?: { after?: string }; next?: string };
}

export interface PostApiResult {
  success: boolean;
  error?: string;
}

export interface GraphSharedPost {
  id: string;
  message?: string;
  created_time: string;
  permalink_url?: string;
  from?: { id: string; name: string; picture?: { data?: { url?: string } } };
}

export interface SharesResponse {
  data: GraphSharedPost[];
  paging?: { cursors?: { after?: string }; next?: string };
}

export interface PermissionCheckResult {
  granted: string[];
  declined: string[];
  missing: string[];
}

// ─── Helpers ─────────────────────────────────────────────────────

/**
 * Append access_token as a query parameter (Facebook's standard auth pattern).
 * Bearer header auth silently omits `from` fields on comments in Graph API v19+.
 */
function withToken(url: string, token: string): string {
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}access_token=${encodeURIComponent(token)}`;
}

async function graphFetch<T = unknown>(
  url: string,
  token: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; data?: T; error?: string }> {
  try {
    const authenticatedUrl = withToken(url, token);

    const res = await fetch(authenticatedUrl, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg = errBody?.error?.message || res.statusText || 'Unknown error';
      const code = errBody?.error?.code;
      const subcode = errBody?.error?.error_subcode;
      console.error(`[PostAPI] ${res.status} (code=${code}, subcode=${subcode}): ${msg}`);
      return { ok: false, error: msg };
    }

    // DELETE returns empty body on success
    if (res.status === 204 || options.method === 'DELETE') {
      return { ok: true };
    }

    const data = (await res.json()) as T;
    return { ok: true, data };
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Network error';
    console.error('[PostAPI] Network error:', msg);
    return { ok: false, error: msg };
  }
}

// ─── Post Operations ─────────────────────────────────────────────

/**
 * Edit a post's message text
 * Requires: pages_manage_posts
 */
export async function editPost(
  postId: string,
  message: string,
  token: string
): Promise<PostApiResult> {
  const result = await graphFetch(
    `${FB_BASE_URL}/${postId}`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ message }),
    }
  );
  return { success: result.ok, error: result.error };
}

/**
 * Delete a post
 * Requires: pages_manage_posts
 */
export async function deletePost(
  postId: string,
  token: string
): Promise<PostApiResult> {
  const result = await graphFetch(
    `${FB_BASE_URL}/${postId}`,
    token,
    { method: 'DELETE' }
  );
  return { success: result.ok, error: result.error };
}

// ─── Comment Operations ──────────────────────────────────────────

/** Required permissions for commenter identity (from.name, from.id, from.picture) */
const REQUIRED_COMMENT_PERMISSIONS = [
  'pages_read_engagement',
  'pages_read_user_content',
];

/**
 * Check which permissions the current page token has been granted.
 * Uses the /me/permissions endpoint on the Graph API.
 */
export async function checkTokenPermissions(
  token: string
): Promise<PermissionCheckResult> {
  const url = `${FB_BASE_URL}/me/permissions`;
  const result = await graphFetch<{ data: Array<{ permission: string; status: string }> }>(url, token);

  if (!result.ok || !result.data?.data) {
    return { granted: [], declined: [], missing: REQUIRED_COMMENT_PERMISSIONS };
  }

  const granted: string[] = [];
  const declined: string[] = [];

  for (const perm of result.data.data) {
    if (perm.status === 'granted') granted.push(perm.permission);
    else declined.push(perm.permission);
  }

  const missing = REQUIRED_COMMENT_PERMISSIONS.filter(p => !granted.includes(p));

  if (missing.length > 0) {
    console.warn(`[PostAPI] Token missing permissions for commenter identity: ${missing.join(', ')}`);
  }

  return { granted, declined, missing };
}

/**
 * Fetch top-level comments on a post with commenter info.
 * Returns `missingIdentity: true` when Facebook omits the `from` field,
 * which means the token lacks `pages_read_user_content`.
 * Requires: pages_read_engagement + pages_read_user_content
 */
export async function fetchPostComments(
  postId: string,
  token: string,
  after?: string
): Promise<{ comments: GraphComment[]; nextCursor?: string; error?: string; missingIdentity?: boolean }> {
  const fields = 'id,message,from{id,name,picture},created_time,like_count,comment_count,is_hidden,can_hide,can_remove';
  let url = `${FB_BASE_URL}/${postId}/comments?fields=${fields}&filter=toplevel&order=reverse_chronological&limit=25`;
  if (after) url += `&after=${after}`;

  const result = await graphFetch<CommentsResponse>(url, token);
  if (!result.ok) return { comments: [], error: result.error };

  const comments = result.data?.data || [];

  // Detect if Facebook is silently omitting the `from` field (permission issue)
  const hasAnyComments = comments.length > 0;
  const allMissingFrom = hasAnyComments && comments.every(c => !c.from);

  if (allMissingFrom) {
    console.warn(
      `[PostAPI] All ${comments.length} comments missing 'from' field. ` +
      `App likely in Development Mode — pages_read_user_content only works for ` +
      `app role users (admin/tester) until App Review is completed.`
    );
  }

  return {
    comments,
    nextCursor: result.data?.paging?.cursors?.after,
    missingIdentity: allMissingFrom,
  };
}

/**
 * Reply to a comment
 * Requires: pages_manage_engagement
 */
export async function replyToComment(
  commentId: string,
  message: string,
  token: string
): Promise<PostApiResult> {
  const result = await graphFetch(
    `${FB_BASE_URL}/${commentId}/comments`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ message }),
    }
  );
  return { success: result.ok, error: result.error };
}

/**
 * Hide or unhide a comment
 * Requires: pages_manage_engagement
 */
export async function hideComment(
  commentId: string,
  isHidden: boolean,
  token: string
): Promise<PostApiResult> {
  const result = await graphFetch(
    `${FB_BASE_URL}/${commentId}`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ is_hidden: isHidden }),
    }
  );
  return { success: result.ok, error: result.error };
}

/**
 * Delete a comment
 * Requires: pages_manage_engagement
 */
export async function deleteComment(
  commentId: string,
  token: string
): Promise<PostApiResult> {
  const result = await graphFetch(
    `${FB_BASE_URL}/${commentId}`,
    token,
    { method: 'DELETE' }
  );
  return { success: result.ok, error: result.error };
}

/**
 * Like a comment as the page
 * Requires: pages_manage_engagement
 */
export async function likeComment(
  commentId: string,
  token: string
): Promise<PostApiResult> {
  const result = await graphFetch(
    `${FB_BASE_URL}/${commentId}/likes`,
    token,
    { method: 'POST' }
  );
  return { success: result.ok, error: result.error };
}

/**
 * Unlike a comment as the page
 * Requires: pages_manage_engagement
 */
export async function unlikeComment(
  commentId: string,
  token: string
): Promise<PostApiResult> {
  const result = await graphFetch(
    `${FB_BASE_URL}/${commentId}/likes`,
    token,
    { method: 'DELETE' }
  );
  return { success: result.ok, error: result.error };
}

// ─── Post Shares Operations ──────────────────────────────────────

/**
 * Fetch public shares of a post (who shared this post).
 * Uses the /sharedposts edge of the Post node.
 * Requires: pages_read_engagement + pages_read_user_content
 *
 * Note: Only public shares are visible. Private shares exist but
 * are not accessible via the Graph API.
 */
export async function fetchPostShares(
  postId: string,
  token: string,
  after?: string
): Promise<{ shares: GraphSharedPost[]; nextCursor?: string; error?: string }> {
  const fields = 'id,message,from{id,name,picture},created_time,permalink_url';
  let url = `${FB_BASE_URL}/${postId}/sharedposts?fields=${fields}&limit=25`;
  if (after) url += `&after=${after}`;

  const result = await graphFetch<SharesResponse>(url, token);
  if (!result.ok) return { shares: [], error: result.error };

  return {
    shares: result.data?.data || [],
    nextCursor: result.data?.paging?.cursors?.after,
  };
}
