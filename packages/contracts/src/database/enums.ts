/**
 * Enums of the database schema that clients share with the API. They live here so
 * that the web apps build without a generated Prisma client. The API checks them
 * against `schema.prisma` in `database-contracts.spec.ts`.
 */
export const EmailStatus = {
  created: "created",
  pending: "pending",
  verified: "verified",
} as const;
export type EmailStatus = (typeof EmailStatus)[keyof typeof EmailStatus];

export const EmailType = {
  primary: "primary",
  recovery: "recovery",
} as const;
export type EmailType = (typeof EmailType)[keyof typeof EmailType];

export const AlbumType = {
  album: "album",
  single: "single",
  ep: "ep",
  compilation: "compilation",
} as const;
export type AlbumType = (typeof AlbumType)[keyof typeof AlbumType];

export const AlbumSystemKind = {
  none: "none",
  unknown_bucket: "unknown_bucket",
} as const;
export type AlbumSystemKind =
  (typeof AlbumSystemKind)[keyof typeof AlbumSystemKind];

export const SessionType = {
  user: "user",
  guest: "guest",
  admin: "admin",
  artist: "artist",
} as const;
export type SessionType = (typeof SessionType)[keyof typeof SessionType];

export const ReportStatus = {
  created: "created",
  inReview: "inReview",
  accepted: "accepted",
  rejected: "rejected",
} as const;
export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus];

export const CommunityReactionType = {
  like: "like",
  dislike: "dislike",
} as const;
export type CommunityReactionType =
  (typeof CommunityReactionType)[keyof typeof CommunityReactionType];

export const Gender = {
  male: "male",
  female: "female",
  other: "other",
} as const;
export type Gender = (typeof Gender)[keyof typeof Gender];

export const CreditRole = {
  producer: "producer",
  songwriter: "songwriter",
  composer: "composer",
  arranger: "arranger",
  engineer: "engineer",
  mixer: "mixer",
  masterer: "masterer",
  featuring: "featuring",
  remixer: "remixer",
} as const;
export type CreditRole = (typeof CreditRole)[keyof typeof CreditRole];

export const NotificationStatus = {
  error: "error",
  default: "default",
  success: "success",
  info: "info",
  warn: "warn",
} as const;
export type NotificationStatus =
  (typeof NotificationStatus)[keyof typeof NotificationStatus];

export const FileBucket = {
  private: "private",
  public: "public",
} as const;
export type FileBucket = (typeof FileBucket)[keyof typeof FileBucket];

export const ImageUploadStatus = {
  pending: "pending",
  processing: "processing",
  uploaded: "uploaded",
  failed: "failed",
} as const;
export type ImageUploadStatus =
  (typeof ImageUploadStatus)[keyof typeof ImageUploadStatus];

export const ImageVariantType = {
  original: "original",
  thumbnail: "thumbnail",
  small: "small",
  medium: "medium",
  large: "large",
} as const;
export type ImageVariantType =
  (typeof ImageVariantType)[keyof typeof ImageVariantType];

export const AudioFormat = {
  mp3: "mp3",
  opus: "opus",
  flac: "flac",
  aac: "aac",
  wav: "wav",
} as const;
export type AudioFormat = (typeof AudioFormat)[keyof typeof AudioFormat];

export const AudioQuality = {
  original: "original",
  high: "high",
  standard: "standard",
  low: "low",
} as const;
export type AudioQuality = (typeof AudioQuality)[keyof typeof AudioQuality];

export const ProcessingStatus = {
  pending: "pending",
  processing: "processing",
  complete: "complete",
  failed: "failed",
} as const;
export type ProcessingStatus =
  (typeof ProcessingStatus)[keyof typeof ProcessingStatus];

export const GenreKind = {
  system: "system",
  custom: "custom",
} as const;
export type GenreKind = (typeof GenreKind)[keyof typeof GenreKind];

export const AccessRole = {
  owner: "owner",
  editor: "editor",
  viewer: "viewer",
} as const;
export type AccessRole = (typeof AccessRole)[keyof typeof AccessRole];

export const Visibility = {
  public: "public",
  private: "private",
  community: "community",
} as const;
export type Visibility = (typeof Visibility)[keyof typeof Visibility];

export const PlaylistSystemRole = {
  favorites: "favorites",
} as const;
export type PlaylistSystemRole =
  (typeof PlaylistSystemRole)[keyof typeof PlaylistSystemRole];
