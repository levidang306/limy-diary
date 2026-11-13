import { HttpException, HttpStatus } from '@nestjs/common';

/** Throw a typed API error that the global filter renders as { error: { code, message } }. */
export class ApiError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string) {
    super({ code, message }, status);
  }
}

export const Errors = {
  invalidCredentials: () =>
    new ApiError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Email or password is incorrect'),
  unauthenticated: () =>
    new ApiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Please sign in again'),
  invalidRefresh: () =>
    new ApiError(HttpStatus.UNAUTHORIZED, 'INVALID_REFRESH_TOKEN', 'Please sign in again'),
  suspended: () =>
    new ApiError(HttpStatus.FORBIDDEN, 'ACCOUNT_SUSPENDED', 'This account is suspended'),
  emailTaken: () =>
    new ApiError(HttpStatus.CONFLICT, 'EMAIL_TAKEN', 'An account with this email already exists'),
  invalidToken: () =>
    new ApiError(HttpStatus.BAD_REQUEST, 'INVALID_TOKEN', 'This link is invalid or has expired'),
  tooManyAttempts: () =>
    new ApiError(
      HttpStatus.TOO_MANY_REQUESTS,
      'TOO_MANY_ATTEMPTS',
      'Too many attempts. Try again in a few minutes',
    ),
  breachedPassword: () =>
    new ApiError(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'PASSWORD_BREACHED',
      'This password has appeared in a data breach. Please choose another one',
    ),
  googleDisabled: () =>
    new ApiError(HttpStatus.NOT_FOUND, 'GOOGLE_SIGN_IN_DISABLED', 'Google sign-in is not enabled'),
  invalidGoogleToken: () =>
    new ApiError(HttpStatus.UNAUTHORIZED, 'INVALID_GOOGLE_TOKEN', 'Google sign-in failed'),
  notFound: (what = 'Resource') =>
    new ApiError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} not found`),
  keysNotSet: () =>
    new ApiError(HttpStatus.NOT_FOUND, 'KEYS_NOT_SET', 'Diary keys have not been set up'),
  keysExist: () => new ApiError(HttpStatus.CONFLICT, 'KEYS_EXIST', 'Diary keys are already set up'),
  invalidKeyProof: () =>
    new ApiError(
      HttpStatus.FORBIDDEN,
      'INVALID_KEY_PROOF',
      'Unlock your diary on this device first',
    ),
  reauthRequired: () =>
    new ApiError(HttpStatus.FORBIDDEN, 'REAUTH_REQUIRED', 'Please sign in again to do this'),
  entryExists: () =>
    new ApiError(HttpStatus.CONFLICT, 'ENTRY_EXISTS', 'An entry with this id already exists'),
  revisionConflict: () =>
    new ApiError(
      HttpStatus.CONFLICT,
      'REVISION_CONFLICT',
      'This entry was changed on another device. Reload to see the latest version',
    ),
  entryDeleted: () =>
    new ApiError(HttpStatus.CONFLICT, 'ENTRY_DELETED', 'This entry is in Recently deleted'),
  quotaExceeded: () =>
    new ApiError(HttpStatus.PAYLOAD_TOO_LARGE, 'QUOTA_EXCEEDED', 'Your photo storage is full'),
  mediaExists: () =>
    new ApiError(HttpStatus.CONFLICT, 'MEDIA_EXISTS', 'A photo with this id already exists'),
  uploadIncomplete: () =>
    new ApiError(HttpStatus.CONFLICT, 'UPLOAD_INCOMPLETE', 'The photo has not finished uploading'),
  invalidMedia: () =>
    new ApiError(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'INVALID_MEDIA',
      'One or more photos are missing or not uploaded yet',
    ),
  missingClientHeader: () =>
    new ApiError(HttpStatus.FORBIDDEN, 'MISSING_CLIENT_HEADER', 'Missing client header'),
};
