// The backend's response envelope (Utils/Responses/ApiResponse.cs): { status, message, data }.
export type ApiStatus = 'success' | 'failed';

export class ApiResponse<T = unknown> {
  static readonly SuccessStatus: ApiStatus = 'success';
  static readonly FailedStatus: ApiStatus = 'failed';

  readonly status: ApiStatus;
  readonly message: string;
  readonly data: T;

  private constructor(status: ApiStatus, message: string, data: T) {
    this.status = status;
    this.message = message;
    this.data = data;
  }

  static success<T>(message: string, data: T): ApiResponse<T> {
    return new ApiResponse('success', message, data);
  }

  static failed<T = unknown>(message: string, data: T): ApiResponse<T> {
    return new ApiResponse('failed', message, data);
  }

  get ok(): boolean {
    return this.status === 'success';
  }
}
