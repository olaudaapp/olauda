import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/vue-query';
import { ApiError } from '@/api/errors';
import { currentUserQuery } from './accountQueries';

const { GET, refreshSession } = vi.hoisted(() => ({
  GET: vi.fn(),
  refreshSession: vi.fn(),
}));

vi.mock('@/api/client', () => ({
  default: { GET },
  unwrap: (pending: Promise<unknown>) => pending,
  refreshSession,
}));

const user = { id: 'user-1', name: 'Ada' };

let client: QueryClient;

beforeEach(() => {
  GET.mockReset();
  refreshSession.mockReset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe('the current user', () => {
  it('is loaded without a refresh while the access token is valid', async () => {
    GET.mockResolvedValue(user);

    await expect(client.fetchQuery(currentUserQuery())).resolves.toBe(user);
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it('is asked for again once a lapsed access token was refreshed', async () => {
    GET.mockResolvedValueOnce(null).mockResolvedValueOnce(user);
    refreshSession.mockResolvedValue(undefined);

    await expect(client.fetchQuery(currentUserQuery())).resolves.toBe(user);
    expect(refreshSession).toHaveBeenCalledOnce();
    expect(GET).toHaveBeenCalledTimes(2);
  });

  it('is signed out once the server refuses the refresh', async () => {
    GET.mockResolvedValue(null);
    refreshSession.mockRejectedValue(new ApiError(401, null));

    await expect(client.fetchQuery(currentUserQuery())).resolves.toBeNull();
    expect(GET).toHaveBeenCalledOnce();
  });

  it('stays unknown when the refresh could not reach the server', async () => {
    GET.mockResolvedValue(null);
    refreshSession.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(client.fetchQuery(currentUserQuery())).rejects.toThrow();
  });
});
