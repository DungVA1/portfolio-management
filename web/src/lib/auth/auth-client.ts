import { ApiError } from '@/lib/api/errors';
import { requestJson, type RequestOptions } from '@/lib/api/http';
import type { AuthResponse, User } from '@/lib/api/types';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';
export type AuthSnapshot = { status: AuthStatus; user: User | null };

type Listener = () => void;

/**
 * Holds the access token IN MEMORY ONLY (PLAN.md section 9): never localStorage or sessionStorage.
 * The refresh token is an httpOnly cookie managed by the API; it is sent only to /auth/* endpoints
 * with `credentials: 'include'`. The browser uses the web origin for cookie-based auth;
 * Bearer-only requests can still use a separately hosted API.
 */
export class AuthClient {
  private accessToken: string | null = null;
  private snapshot: AuthSnapshot = { status: 'loading', user: null };
  private listeners = new Set<Listener>();
  private refreshInFlight: Promise<boolean> | null = null;
  private initialised = false;

  constructor(
    private readonly baseUrl: string,
    private readonly authBaseUrl = baseUrl,
  ) {}

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): AuthSnapshot => this.snapshot;

  /** Called once when the app loads: try to get an access token from the refresh cookie. */
  init(): Promise<boolean> {
    if (this.initialised)
      return this.refreshInFlight ?? Promise.resolve(this.snapshot.status === 'authenticated');
    this.initialised = true;
    return this.refresh();
  }

  /** Single-flight refresh: concurrent callers share one request (the API rotates the token). */
  refresh(): Promise<boolean> {
    if (!this.refreshInFlight) {
      this.refreshInFlight = requestJson<AuthResponse>(this.authBaseUrl, '/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      })
        .then((res) => {
          this.setSession(res);
          return true;
        })
        .catch(() => {
          this.setSession(null);
          return false;
        })
        .finally(() => {
          this.refreshInFlight = null;
        });
    }
    return this.refreshInFlight;
  }

  async login(email: string, password: string): Promise<User> {
    const res = await requestJson<AuthResponse>(this.authBaseUrl, '/auth/login', {
      method: 'POST',
      body: { email, password },
      credentials: 'include',
    });
    this.setSession(res);
    return res.user;
  }

  async register(email: string, password: string): Promise<User> {
    const res = await requestJson<AuthResponse>(this.authBaseUrl, '/auth/register', {
      method: 'POST',
      body: { email, password },
      credentials: 'include',
    });
    this.setSession(res);
    return res.user;
  }

  async logout(): Promise<void> {
    try {
      await requestJson<void>(this.authBaseUrl, '/auth/logout', { method: 'POST', credentials: 'include' });
    } catch {
      // the local session is cleared anyway
    } finally {
      this.setSession(null);
    }
  }

  /** Keep header/profile state aligned after an explicit /me refresh. Ignore an old session's response. */
  syncUser(user: User): void {
    if (this.snapshot.status === 'authenticated' && this.snapshot.user?.email === user.email) {
      this.setSnapshot({ status: 'authenticated', user });
    }
  }

  /** Only the display name is editable (the email is the login identity). */
  async updateProfile(name: string | null): Promise<User> {
    const user = await this.request<User>('/auth/me', { method: 'PATCH', body: { name } });
    if (this.snapshot.status === 'authenticated') this.setSnapshot({ status: 'authenticated', user });
    return user;
  }

  /**
   * Needs the Bearer token AND the refresh cookie: the API revokes every refresh token of the user
   * and returns a new session for this device (so `credentials: 'include'` to accept the new cookie).
   */
  async changePassword(currentPassword: string, newPassword: string): Promise<User> {
    const send = () =>
      requestJson<AuthResponse>(this.authBaseUrl, '/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
        token: this.accessToken,
        credentials: 'include',
      });
    if (this.snapshot.status === 'loading') await this.init();
    if (!this.accessToken) throw new ApiError(401, { code: 'UNAUTHORIZED', message: 'Not signed in' });
    let res: AuthResponse;
    try {
      res = await send();
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      if (!(await this.refresh()) || !this.accessToken) throw error;
      res = await send();
    }
    this.setSession(res);
    return res.user;
  }

  /** Authenticated request: adds the Bearer token and retries once after a refresh on 401. */
  async request<T>(path: string, options: Omit<RequestOptions, 'token' | 'credentials'> = {}): Promise<T> {
    const target = path.startsWith('/auth/') ? this.authBaseUrl : this.baseUrl;
    if (this.snapshot.status === 'loading') await this.init();
    if (!this.accessToken) throw new ApiError(401, { code: 'UNAUTHORIZED', message: 'Not signed in' });

    try {
      return await requestJson<T>(target, path, { ...options, token: this.accessToken });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      const refreshed = await this.refresh();
      if (!refreshed || !this.accessToken) throw error;
      return requestJson<T>(target, path, { ...options, token: this.accessToken });
    }
  }

  private setSession(res: AuthResponse | null): void {
    this.accessToken = res?.accessToken ?? null;
    this.setSnapshot(res ? { status: 'authenticated', user: res.user } : { status: 'anonymous', user: null });
  }

  private setSnapshot(snapshot: AuthSnapshot): void {
    this.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }
}
