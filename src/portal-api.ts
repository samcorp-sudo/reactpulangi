export type MemberRole = 'Admin' | 'ChapterAdmin' | 'Responder';
export type Member = { id: string; callsign: string; role: MemberRole };
export type ChapterOption = {
  id: string;
  code: string;
  name: string;
  regionCode: string;
  regionName: string;
};
export type PendingAccount = {
  callsign: string;
  createdAt: string;
  chapterId: string | null;
  chapterName: string | null;
  regionCode: string | null;
  regionName: string | null;
};
export type AnnouncementPriority = 'Urgent' | 'General';
export type Announcement = {
  id: string;
  title: string;
  body: string;
  priority: AnnouncementPriority;
  timestamp: string;
  author: string;
  role: MemberRole;
  unread: boolean;
  pinned: boolean;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const apiBaseUrl = import.meta.env.VITE_PULANGI_API_URL?.replace(/\/+$/, '') ?? '';

async function request<T>(
  path: string,
  token: string | null,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${apiBaseUrl}/api${path}`, {
    ...init,
    headers,
  });
  let payload: { error?: unknown } | null = null;
  try {
    payload = (await response.json()) as { error?: unknown };
  } catch {
    if (response.ok) {
      throw new ApiError(502, 'The service returned an invalid response.');
    }
  }

  if (!response.ok) {
    const message =
      typeof payload?.error === 'string'
        ? payload.error
        : 'The request could not be completed.';
    throw new ApiError(response.status, message);
  }
  if (!payload) {
    throw new ApiError(502, 'The service returned an invalid response.');
  }
  return payload as T;
}

export const portalApi = {
  async getChapters() {
    const result = await request<{ chapters: ChapterOption[] }>(
      '/chapters',
      null,
    );
    return result.chapters;
  },

  async createAccount(callsign: string, password: string, chapterId: string) {
    await request<{ message: string }>('/auth/signup', null, {
      method: 'POST',
      body: JSON.stringify({ callsign, password, chapterId }),
    });
  },

  async login(callsign: string, password: string) {
    return request<{ token: string; expiresAt: string }>(
      '/auth/login',
      null,
      {
        method: 'POST',
        body: JSON.stringify({ callsign, password }),
      },
    );
  },

  async logout(token: string) {
    await request<{ signedOut: boolean }>('/auth/logout', token, {
      method: 'POST',
    });
  },

  async getMember(token: string) {
    const result = await request<{ member: Member }>('/me', token);
    return result.member;
  },

  async getPendingAccounts(token: string) {
    const result = await request<{ accounts: PendingAccount[] }>(
      '/admin/pending-accounts',
      token,
    );
    return result.accounts;
  },

  async approvePendingAccount(
    token: string,
    callsign: string,
    memberId: string,
  ) {
    const result = await request<{ member: Member }>(
      '/admin/pending-accounts/approve',
      token,
      {
        method: 'POST',
        body: JSON.stringify({ callsign, memberId }),
      },
    );
    return result.member;
  },

  async getAnnouncements(token: string) {
    const result = await request<{ announcements: Announcement[] }>(
      '/announcements',
      token,
    );
    return result.announcements;
  },

  async markAllRead(token: string) {
    await request<{ updated: number }>('/announcements/read-all', token, {
      method: 'POST',
    });
  },

  async setPinned(token: string, id: string, pinned: boolean) {
    await request<{ id: string; pinned: boolean }>(
      `/announcements/${encodeURIComponent(id)}/pin`,
      token,
      {
        method: 'PATCH',
        body: JSON.stringify({ pinned }),
      },
    );
  },

  async createAnnouncement(
    token: string,
    announcement: Pick<Announcement, 'title' | 'body' | 'priority'>,
  ) {
    const result = await request<{ announcement: Announcement }>(
      '/announcements',
      token,
      {
        method: 'POST',
        body: JSON.stringify(announcement),
      },
    );
    return result.announcement;
  },

  async deleteAnnouncement(token: string, id: string) {
    await request<{ deleted: boolean }>(
      `/announcements/${encodeURIComponent(id)}`,
      token,
      { method: 'DELETE' },
    );
  },
};
