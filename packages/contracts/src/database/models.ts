/**
 * Scalar fields of the database records, as Prisma returns them. The API checks
 * each type against the generated client in `database-contracts.spec.ts`.
 */
import type {
  AccessRole,
  AlbumSystemKind,
  AlbumType,
  AudioFormat,
  AudioQuality,
  CommunityReactionType,
  CreditRole,
  EmailStatus,
  EmailType,
  FileBucket,
  Gender,
  GenreKind,
  ImageUploadStatus,
  ImageVariantType,
  NotificationStatus,
  ProcessingStatus,
  ReportStatus,
  SessionType,
  Visibility,
} from "./enums";

export type AlbumModel = {
  name: string;
  id: string;
  description: string | null;
  type: AlbumType;
  systemKind: AlbumSystemKind;
  totalTracks: number;
  totalDuration: number;
  releaseDate: Date | null;
  visibility: Visibility;
  libraryId: string | null;
  coverId: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
};

export type AlbumAccessModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  albumId: string;
  userId: string;
  role: AccessRole;
};

export type AlbumGenreModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  albumId: string;
  genreId: string;
};

export type ArtistModel = {
  name: string;
  id: string;
  description: string | null;
  visibility: Visibility;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  isCommunity: boolean;
  verified: boolean;
  bannerId: string | null;
  avatarId: string | null;
};

export type ArtistAccessModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
  role: AccessRole;
  artistId: string;
};

export type ArtistFollowModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  artistId: string;
  profileId: string;
};

export type ArtistGenreModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  genreId: string;
  artistId: string;
};

export type ArtistProfileModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  userId: string;
  artistId: string | null;
};

export type AudioFileModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  bucket: FileBucket;
  key: string;
  url: string | null;
  mimeType: string;
  size: number;
  format: AudioFormat;
  duration: number | null;
  bitrate: number | null;
  sampleRate: number | null;
  channels: number | null;
  isOriginal: boolean;
  contentSha256: string | null;
  waveformJson: string | null;
  trackId: string;
  quality: AudioQuality;
  status: ProcessingStatus;
};

export type CommunityCommentModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  albumId: string | null;
  profileId: string;
  trackId: string | null;
  content: string;
  isPinned: boolean;
  parentId: string | null;
  attachedImageId: string | null;
};

export type CommunityCommentReactionModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  profileId: string;
  reaction: CommunityReactionType;
  commentId: string;
};

export type CommunityProfileModel = {
  name: string;
  id: string;
  description: string | null;
  coverId: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  userId: string;
  avatarId: string | null;
  artistId: string | null;
  isVerified: boolean;
};

export type EmailAddressModel = {
  id: string;
  type: EmailType;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  userId: string;
  status: EmailStatus;
  email: string;
  verifiedAt: Date | null;
};

export type GenreModel = {
  name: string;
  id: string;
  description: string | null;
  libraryId: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  slug: string;
  kind: GenreKind;
};

export type ImageModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  bucket: FileBucket;
  key: string;
  url: string | null;
  mimeType: string;
  alt: string | null;
  blurhash: string | null;
  reportId: string | null;
  uploadStatus: ImageUploadStatus;
};

export type ImageVariantModel = {
  id: string;
  type: ImageVariantType;
  createdAt: Date;
  updatedAt: Date;
  bucket: FileBucket;
  key: string;
  url: string | null;
  size: number;
  width: number | null;
  height: number | null;
  imageId: string;
};

export type LibraryModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  userId: string;
};

export type LibraryAlbumModel = {
  id: string;
  libraryId: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  albumId: string;
};

export type LibraryArtistModel = {
  id: string;
  libraryId: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  artistId: string;
};

export type LibraryFavoriteModel = {
  id: string;
  libraryId: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  trackId: string;
  order: number;
};

export type LibraryPinModel = {
  id: string;
  libraryId: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  albumId: string | null;
  artistId: string | null;
  trackId: string | null;
  order: number;
};

export type LibraryTrackModel = {
  id: string;
  libraryId: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  trackId: string;
  listenedCount: number;
  listenCountResetAt: Date | null;
};

export type ListenHistoryModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  userId: string;
  trackId: string;
  listenedAt: Date;
  durationMs: number;
  completed: boolean;
};

export type ModeratorAccountModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  userId: string;
};

export type NotificationModel = {
  id: string;
  description: string;
  createdAt: Date;
  deletedAt: Date | null;
  userId: string;
  status: NotificationStatus;
  title: string;
  dismissedAt: Date | null;
};

export type PlaylistModel = {
  name: string;
  id: string;
  description: string | null;
  libraryId: string | null;
  coverId: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  artistId: string | null;
  isPublic: boolean;
  isCollaborative: boolean;
  systemRole: "favorites" | null;
};

export type PlaylistTrackModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  trackId: string;
  order: number;
  playlistId: string;
  addedAt: Date;
};

export type RefreshTokenModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  token: string;
  sessionId: string;
  revokedAt: Date | null;
};

export type ReportModel = {
  id: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  userId: string;
  status: ReportStatus;
  reason: string;
  targetId: string | null;
  assignedModeratorId: string | null;
};

export type ReportTargetModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  albumId: string | null;
  userId: string | null;
  artistId: string | null;
  trackId: string | null;
  playlistId: string | null;
  communityProfileId: string | null;
  communityCommentId: string | null;
};

export type SearchHistoryModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
  query: string;
  searchedAt: Date;
};

export type SessionModel = {
  id: string;
  type: SessionType;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  userId: string;
  revokedAt: Date | null;
  expiresAt: Date | null;
  refreshedAt: Date | null;
};

export type TrackModel = {
  id: string;
  visibility: Visibility;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  albumId: string;
  duration: number;
  listenedCount: number;
  title: string;
  trackNumber: number;
  diskNumber: number;
  explicit: boolean;
  lyrics: string | null;
  sourceSha256: string | null;
};

export type TrackAccessModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
  role: AccessRole;
  trackId: string;
};

export type TrackCreditModel = {
  name: string;
  id: string;
  createdAt: Date;
  updatedAt: Date;
  role: CreditRole;
  trackId: string;
};

export type TrackGenreModel = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  genreId: string;
  trackId: string;
};

export type UserModel = {
  id: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  avatarId: string | null;
  username: string;
  firstName: string;
  lastName: string | null;
  birthDate: string | null;
  gender: Gender | null;
  password: string;
  storageQuotaBytes: bigint | null;
};
