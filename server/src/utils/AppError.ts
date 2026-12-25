export interface ErrorDetail {
  field?: string;
  message: string;
}

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ErrorDetail[];

  constructor(status: number, code: string, message: string, details?: ErrorDetail[]) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
    // Ensures `err instanceof AppError` stays reliable across JS compilation targets.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

