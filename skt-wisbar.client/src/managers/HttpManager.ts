// HTTP requests to the API. In this front-end-only prototype the "network" is the in-browser mock server
// (src/mock/server.ts), reached through the same method + URL + JSON body a fetch would send. To use the real
// ASP.NET API, replace `send` with a fetch to the same URL.
import { handle, type MockRequest } from '@/mock/server';
import { ApiResponse } from './ApiResponse';
import { AppError } from './AppError';

export type Query = Record<string, string | number | null | undefined | Array<string | number>>;
type Method = MockRequest['method'];

export class HttpManager {
  static readonly instance = new HttpManager();

  /** Simulated network delay, so loading states show as they will with the real API. */
  latencyMs = 12;
  private actorUserId: number | null = null;

  /** The signed-in user (sent with every request, like the auth cookie). */
  setActor(userId: number | null) {
    this.actorUserId = userId;
  }

  url(path: string, query?: Query): string {
    if (!query) return path;
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) for (const x of v) q.append(k, String(x));
      else q.append(k, v === null ? 'null' : String(v));
    }
    const s = q.toString();
    return s ? `${path}?${s}` : path;
  }

  private async send<T>(method: Method, url: string, body?: unknown): Promise<ApiResponse<T>> {
    if (this.latencyMs > 0) await new Promise(r => setTimeout(r, this.latencyMs));
    // the body goes through JSON, exactly as it would over the wire
    const payload = body === undefined ? undefined : JSON.parse(JSON.stringify(body));
    const res = handle({ method, url, body: payload, actorUserId: this.actorUserId });
    const parsed = JSON.parse(JSON.stringify(res.body)) as { status: string; message: string; data: T };
    if (res.httpStatus >= 400 || parsed.status !== 'success') throw new AppError(parsed.message, parsed.data, res.httpStatus);
    return ApiResponse.success(parsed.message, parsed.data);
  }

  get<T>(path: string, query?: Query) {
    return this.send<T>('GET', this.url(path, query));
  }

  post<T>(path: string, body?: unknown) {
    return this.send<T>('POST', path, body ?? {});
  }

  put<T>(path: string, body: unknown) {
    return this.send<T>('PUT', path, body);
  }

  delete<T>(path: string) {
    return this.send<T>('DELETE', path);
  }
}
