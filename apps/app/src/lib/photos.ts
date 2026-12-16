import { createUploadsResponseSchema, type MemberAvatar } from '@limy/contracts';
import type { LimyCrypto } from '@limy/crypto';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { translate } from '@/i18n/runtime';

import { api } from './api';
import { base64ToBytes, bytesToBase64 } from './base64';

/** Longest edge of stored photos, avatars, and thumbnails (ARCHITECTURE.md §6). */
export const FULL_EDGE = 2048;
export const THUMB_EDGE = 480;
export const AVATAR_EDGE = 512;
export const AVATAR_THUMB_EDGE = 160;

export interface PickedPhoto {
  uri: string;
  width: number;
  height: number;
}

export interface ProcessedPhoto {
  full: Uint8Array;
  thumb: Uint8Array;
  w: number;
  h: number;
}

export interface SealedPhoto {
  id: string;
  full: Uint8Array;
  thumb: Uint8Array;
}

export interface SealedAudio {
  id: string;
  bytes: Uint8Array;
  durationMs: number;
}

export async function pickFromLibrary(max: number): Promise<PickedPhoto[]> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new Error(translate('diary.errors.photoAccess'));
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    orderedSelection: true,
    quality: 1,
    exif: false,
  });
  return res.canceled
    ? []
    : res.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

export async function pickAvatarPhoto(): Promise<PickedPhoto | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new Error(translate('diary.errors.photoAccess'));
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.9,
    exif: false,
  });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  return { uri: a.uri, width: a.width, height: a.height };
}

export async function takePhoto(): Promise<PickedPhoto[]> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error(translate('diary.errors.cameraAccess'));
  const res = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 1,
    exif: false,
  });
  return res.canceled
    ? []
    : res.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

async function render(uri: string, edge: number, srcW: number, srcH: number, compress: number) {
  const ctx = ImageManipulator.ImageManipulator.manipulate(uri);
  if (srcW > 0 && srcH > 0 && Math.max(srcW, srcH) > edge) {
    // Pass both sides: "keep aspect ratio" via a null side yields a zero height on web.
    const scale = edge / Math.max(srcW, srcH);
    ctx.resize({ width: Math.round(srcW * scale), height: Math.round(srcH * scale) });
  }
  const image = await ctx.renderAsync();
  // Re-encoding as JPEG drops EXIF (GPS location, camera serials) — nothing identifying leaves the device.
  const saved = await image.saveAsync({
    format: ImageManipulator.SaveFormat.JPEG,
    compress,
    base64: true,
  });
  if (!saved.base64) throw new Error(translate('diary.errors.processPhoto'));
  return { bytes: base64ToBytes(saved.base64), w: saved.width, h: saved.height };
}

/** Resize + re-encode full (≤ 2048 px) and thumbnail (≤ 480 px) in parallel. */
export async function processPhoto(p: PickedPhoto): Promise<ProcessedPhoto> {
  const [full, thumb] = await Promise.all([
    render(p.uri, FULL_EDGE, p.width, p.height, 0.82),
    render(p.uri, THUMB_EDGE, p.width, p.height, 0.72),
  ]);
  return { full: full.bytes, thumb: thumb.bytes, w: full.w, h: full.h };
}

/** Resize + re-encode a square portrait avatar (≤ 512 px) and small thumb (≤ 160 px). */
export async function processAvatar(p: PickedPhoto): Promise<ProcessedPhoto> {
  const [full, thumb] = await Promise.all([
    render(p.uri, AVATAR_EDGE, p.width, p.height, 0.84),
    render(p.uri, AVATAR_THUMB_EDGE, p.width, p.height, 0.76),
  ]);
  return { full: full.bytes, thumb: thumb.bytes, w: full.w, h: full.h };
}

/** Per-photo key = BLAKE2b(entry DEK, "photo:<id>"); full and thumb are bound to their own contexts. */
export function photoKey(c: LimyCrypto, dek: Uint8Array, id: string): Uint8Array {
  return c.deriveSubkey(dek, `photo:${id}`);
}

export function audioKey(c: LimyCrypto, dek: Uint8Array, id: string): Uint8Array {
  return c.deriveSubkey(dek, `audio:${id}`);
}

export function avatarKeyCtx(mediaId: string, scope: 'PERSONAL' | 'SHARED', version: number) {
  return {
    type: scope === 'SHARED' ? 'avatar-dek-shared' : 'avatar-dek',
    id: mediaId,
    keyVersion: version,
  };
}

export function sealPhoto(
  c: LimyCrypto,
  dek: Uint8Array,
  id: string,
  p: ProcessedPhoto,
): SealedPhoto {
  const key = photoKey(c, dek, id);
  return {
    id,
    full: c.sealFile(key, p.full, { type: 'photo', id, keyVersion: 1 }),
    thumb: c.sealFile(key, p.thumb, { type: 'thumb', id, keyVersion: 1 }),
  };
}

export function sealAvatar(
  c: LimyCrypto,
  avatarDek: Uint8Array,
  id: string,
  p: ProcessedPhoto,
): SealedPhoto {
  return {
    id,
    full: c.sealFile(avatarDek, p.full, { type: 'avatar', id, keyVersion: 1 }),
    thumb: c.sealFile(avatarDek, p.thumb, { type: 'avatar-thumb', id, keyVersion: 1 }),
  };
}

export function sealAudio(
  c: LimyCrypto,
  dek: Uint8Array,
  id: string,
  rawBytes: Uint8Array,
  durationMs: number,
): SealedAudio {
  const key = audioKey(c, dek, id);
  return {
    id,
    bytes: c.sealFile(key, rawBytes, { type: 'audio', id, keyVersion: 1 }),
    durationMs,
  };
}

function put(
  url: string,
  body: Uint8Array,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(translate('diary.errors.uploadFailedStatus', { status: xhr.status })));
    xhr.onerror = () => reject(new Error(translate('diary.errors.uploadOffline')));
    xhr.send(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer);
  });
}

/** Reserve → PUT ciphertext straight to storage (with retries) → confirm. */
export async function uploadSealed(
  photo: SealedPhoto,
  onProgress?: (fraction: number) => void,
  kind: 'PHOTO' | 'AVATAR' = 'PHOTO',
): Promise<void> {
  const { items } = await api.request('POST', '/v1/media/uploads', {
    body: {
      items: [{ id: photo.id, kind, byteSize: photo.full.length, thumbSize: photo.thumb.length }],
    },
    schema: createUploadsResponseSchema,
  });
  const target = items[0]!;
  const total = photo.full.length + photo.thumb.length;
  for (let attempt = 1; ; attempt++) {
    try {
      await put(target.thumbPutUrl, photo.thumb);
      await put(target.putUrl, photo.full, (f) =>
        onProgress?.((photo.thumb.length + f * photo.full.length) / total),
      );
      break;
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  await api.request('POST', `/v1/media/${photo.id}/complete`);
  onProgress?.(1);
}

/** Reserve → PUT encrypted voice note straight to storage → confirm. */
export async function uploadSealedAudio(
  audio: SealedAudio,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const { items } = await api.request('POST', '/v1/media/uploads', {
    body: {
      items: [
        {
          id: audio.id,
          kind: 'AUDIO',
          byteSize: audio.bytes.length,
          thumbSize: 0,
          durationMs: Math.max(100, Math.round(audio.durationMs)),
        },
      ],
    },
    schema: createUploadsResponseSchema,
  });
  const target = items[0]!;
  for (let attempt = 1; ; attempt++) {
    try {
      await put(target.putUrl, audio.bytes, onProgress);
      break;
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  await api.request('POST', `/v1/media/${audio.id}/complete`);
  onProgress?.(1);
}

/** Retry-safe re-upload when the reservation already exists (MEDIA_EXISTS): just confirm. */
export async function confirmUploaded(id: string): Promise<boolean> {
  try {
    await api.request('POST', `/v1/media/${id}/complete`);
    return true;
  } catch {
    return false;
  }
}

// ---- display & deduplicated cache ------------------------------------------------

const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
const MAX_CACHED = 180;

function remember(key: string, uri: string): string {
  cache.set(key, uri);
  if (cache.size > MAX_CACHED) {
    const [oldestKey, oldestUri] = cache.entries().next().value as [string, string];
    cache.delete(oldestKey);
    if (oldestUri.startsWith('blob:')) URL.revokeObjectURL(oldestUri);
  }
  return uri;
}

function deduplicated(key: string, loader: () => Promise<string>): Promise<string> {
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(key);
  if (running) return running;
  const promise = loader()
    .then((uri) => remember(key, uri))
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, promise);
  return promise;
}

/** Download ciphertext from a signed URL, decrypt on device, return something <Image> can show. */
export function loadPhotoUri(
  c: LimyCrypto,
  dek: Uint8Array,
  id: string,
  url: string,
  variant: 'photo' | 'thumb',
): Promise<string> {
  return deduplicated(`${id}:${variant}`, async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(translate('diary.errors.downloadFailed', { status: res.status }));
    const blob = new Uint8Array(await res.arrayBuffer());
    const plain = c.openFile(photoKey(c, dek, id), blob, { type: variant, id, keyVersion: 1 });
    return Platform.OS === 'web'
      ? URL.createObjectURL(new Blob([plain as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }))
      : `data:image/jpeg;base64,${bytesToBase64(plain)}`;
  });
}

/** Download and decrypt an encrypted voice note into a playable URI (deduplicated + cached). */
export function loadAudioUri(
  c: LimyCrypto,
  dek: Uint8Array,
  id: string,
  url: string,
  mimeType = 'audio/mp4',
): Promise<string> {
  return deduplicated(`audio:${id}`, async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(translate('diary.errors.downloadFailed', { status: res.status }));
    const blob = new Uint8Array(await res.arrayBuffer());
    const plain = c.openFile(audioKey(c, dek, id), blob, { type: 'audio', id, keyVersion: 1 });
    return Platform.OS === 'web'
      ? URL.createObjectURL(new Blob([plain as Uint8Array<ArrayBuffer>], { type: mimeType }))
      : `data:${mimeType};base64,${bytesToBase64(plain)}`;
  });
}

/** Download and decrypt an encrypted member avatar portrait (deduplicated + cached). */
export function loadAvatarUri(
  c: LimyCrypto,
  wrappingKey: Uint8Array,
  avatar: MemberAvatar,
  variant: 'avatar' | 'avatar-thumb' = 'avatar-thumb',
): Promise<string> {
  return deduplicated(`avatar:${avatar.mediaId}:${variant}`, async () => {
    const avatarDek = c.unwrapKey(
      wrappingKey,
      c.fromB64(avatar.wrappedKey),
      avatarKeyCtx(avatar.mediaId, avatar.keyScope, avatar.wrapKeyVersion),
    );
    const url = variant === 'avatar-thumb' ? avatar.thumbUrl : avatar.url;
    const res = await fetch(url);
    if (!res.ok) throw new Error(translate('diary.errors.downloadFailed', { status: res.status }));
    const blob = new Uint8Array(await res.arrayBuffer());
    const plain = c.openFile(avatarDek, blob, {
      type: variant,
      id: avatar.mediaId,
      keyVersion: 1,
    });
    return Platform.OS === 'web'
      ? URL.createObjectURL(new Blob([plain as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }))
      : `data:image/jpeg;base64,${bytesToBase64(plain)}`;
  });
}

/** Show a just-processed photo before it has been uploaded. */
export function previewUri(p: ProcessedPhoto): string {
  return Platform.OS === 'web'
    ? URL.createObjectURL(new Blob([p.thumb as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }))
    : `data:image/jpeg;base64,${bytesToBase64(p.thumb)}`;
}

/** Download and decrypt a photo's bytes (for the PDF book); nothing is cached. */
export async function loadPhotoBytes(
  c: LimyCrypto,
  dek: Uint8Array,
  id: string,
  url: string,
  variant: 'photo' | 'thumb',
): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(translate('diary.errors.downloadFailed', { status: res.status }));
  const blob = new Uint8Array(await res.arrayBuffer());
  return c.openFile(photoKey(c, dek, id), blob, { type: variant, id, keyVersion: 1 });
}
