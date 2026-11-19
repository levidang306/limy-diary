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
  noCouple: () =>
    new ApiError(HttpStatus.NOT_FOUND, 'NO_COUPLE', 'You are not in a couple space yet'),
  alreadyInCouple: () =>
    new ApiError(HttpStatus.CONFLICT, 'ALREADY_IN_COUPLE', 'You are already in a couple space'),
  coupleFull: () =>
    new ApiError(HttpStatus.CONFLICT, 'COUPLE_FULL', 'This couple space already has two people'),
  emailNotVerified: () =>
    new ApiError(
      HttpStatus.FORBIDDEN,
      'EMAIL_NOT_VERIFIED',
      'Please confirm your email address first',
    ),
  inviteNotFound: () =>
    new ApiError(
      HttpStatus.NOT_FOUND,
      'INVITE_NOT_FOUND',
      'This invite code doesn’t exist or is no longer valid',
    ),
  inviteExpired: () =>
    new ApiError(HttpStatus.GONE, 'INVITE_EXPIRED', 'This invite has expired. Ask for a new one'),
  invalidInviteProof: () =>
    new ApiError(HttpStatus.FORBIDDEN, 'INVALID_INVITE_CODE', 'That invite code isn’t right'),
  ownInvite: () =>
    new ApiError(
      HttpStatus.CONFLICT,
      'OWN_INVITE',
      'This is your own invite — send it to your partner',
    ),
  inviteCodeTaken: () => new ApiError(HttpStatus.CONFLICT, 'INVITE_CODE_TAKEN', 'Please try again'),
  keyRotationRequired: () =>
    new ApiError(
      HttpStatus.CONFLICT,
      'KEY_ROTATION_REQUIRED',
      'Your couple key must be renewed first',
    ),
  staleKeyVersion: () =>
    new ApiError(
      HttpStatus.CONFLICT,
      'STALE_KEY_VERSION',
      'Your couple key changed. Reload and try again',
    ),
  partnerPresent: () =>
    new ApiError(
      HttpStatus.CONFLICT,
      'PARTNER_PRESENT',
      'The key can only be renewed while you are alone in the space',
    ),
  reshareNotNeeded: () =>
    new ApiError(
      HttpStatus.CONFLICT,
      'RESHARE_NOT_NEEDED',
      'Your partner already has the couple key',
    ),
  rewrapIncomplete: () =>
    new ApiError(
      HttpStatus.CONFLICT,
      'REWRAP_INCOMPLETE',
      'Shared memories changed while renewing the key. Please try again',
    ),
  signupsClosed: () =>
    new ApiError(
      HttpStatus.FORBIDDEN,
      'SIGNUPS_CLOSED',
      'Limy isn’t taking new sign-ups right now. Please try again later',
    ),
  invalidAdminLogin: () =>
    new ApiError(
      HttpStatus.UNAUTHORIZED,
      'INVALID_CREDENTIALS',
      'Email, password or code is incorrect',
    ),
  invalidTotp: () =>
    new ApiError(
      HttpStatus.UNPROCESSABLE_ENTITY,
      'INVALID_CODE',
      'That code isn’t right. Try the next one',
    ),
  adminForbidden: () =>
    new ApiError(HttpStatus.FORBIDDEN, 'ADMIN_FORBIDDEN', 'Your role can’t do this'),
  invalidState: (message: string) => new ApiError(HttpStatus.CONFLICT, 'INVALID_STATE', message),
  invalidConfig: (message: string) =>
    new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, 'INVALID_CONFIG', message),
  adminExists: () =>
    new ApiError(HttpStatus.CONFLICT, 'ADMIN_EXISTS', 'An admin with this email already exists'),
  missingClientHeader: () =>
    new ApiError(HttpStatus.FORBIDDEN, 'MISSING_CLIENT_HEADER', 'Missing client header'),
};
