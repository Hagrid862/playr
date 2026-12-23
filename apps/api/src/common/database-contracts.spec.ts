import * as contracts from '@repo/contracts';
import * as db from '@repo/db';
import { readFileSync } from 'node:fs';

/** Database enums that no client reads, so contracts does not repeat them. */
const API_ONLY_ENUMS = ['OtpCodeType'];

const schema = readFileSync(
  new URL('../../../../packages/db/prisma/schema.prisma', import.meta.url),
  'utf8',
);
const sharedEnums = [...schema.matchAll(/^enum (\w+) \{/gm)]
  .map((match) => match[1]!)
  .filter((name) => !API_ONLY_ENUMS.includes(name));

describe('contracts copies of the database schema', () => {
  it.each(sharedEnums)('repeats the %s enum', (name) => {
    expect(contracts[name as keyof typeof contracts]).toEqual(db[name as keyof typeof db]);
  });

  // Type assertions: `pnpm check-types` fails on a difference, the test run does not.
  it('repeats the record fields', () => {
    expectTypeOf<contracts.AlbumModel>().toEqualTypeOf<db.Album>();
    expectTypeOf<contracts.AlbumAccessModel>().toEqualTypeOf<db.AlbumAccess>();
    expectTypeOf<contracts.AlbumGenreModel>().toEqualTypeOf<db.AlbumGenre>();
    expectTypeOf<contracts.ArtistModel>().toEqualTypeOf<db.Artist>();
    expectTypeOf<contracts.ArtistAccessModel>().toEqualTypeOf<db.ArtistAccess>();
    expectTypeOf<contracts.ArtistFollowModel>().toEqualTypeOf<db.ArtistFollow>();
    expectTypeOf<contracts.ArtistGenreModel>().toEqualTypeOf<db.ArtistGenre>();
    expectTypeOf<contracts.ArtistProfileModel>().toEqualTypeOf<db.ArtistProfile>();
    expectTypeOf<contracts.AudioFileModel>().toEqualTypeOf<db.AudioFile>();
    expectTypeOf<contracts.CommunityCommentModel>().toEqualTypeOf<db.CommunityComment>();
    expectTypeOf<contracts.CommunityCommentReactionModel>().toEqualTypeOf<db.CommunityCommentReaction>();
    expectTypeOf<contracts.CommunityProfileModel>().toEqualTypeOf<db.CommunityProfile>();
    expectTypeOf<contracts.EmailAddressModel>().toEqualTypeOf<db.EmailAddress>();
    expectTypeOf<contracts.GenreModel>().toEqualTypeOf<db.Genre>();
    expectTypeOf<contracts.ImageModel>().toEqualTypeOf<db.Image>();
    expectTypeOf<contracts.ImageVariantModel>().toEqualTypeOf<db.ImageVariant>();
    expectTypeOf<contracts.LibraryModel>().toEqualTypeOf<db.Library>();
    expectTypeOf<contracts.LibraryAlbumModel>().toEqualTypeOf<db.LibraryAlbum>();
    expectTypeOf<contracts.LibraryArtistModel>().toEqualTypeOf<db.LibraryArtist>();
    expectTypeOf<contracts.LibraryFavoriteModel>().toEqualTypeOf<db.LibraryFavorite>();
    expectTypeOf<contracts.LibraryPinModel>().toEqualTypeOf<db.LibraryPin>();
    expectTypeOf<contracts.LibraryTrackModel>().toEqualTypeOf<db.LibraryTrack>();
    expectTypeOf<contracts.ListenHistoryModel>().toEqualTypeOf<db.ListenHistory>();
    expectTypeOf<contracts.ModeratorAccountModel>().toEqualTypeOf<db.ModeratorAccount>();
    expectTypeOf<contracts.NotificationModel>().toEqualTypeOf<db.Notification>();
    expectTypeOf<contracts.PlaylistModel>().toEqualTypeOf<db.Playlist>();
    expectTypeOf<contracts.PlaylistTrackModel>().toEqualTypeOf<db.PlaylistTrack>();
    expectTypeOf<contracts.RefreshTokenModel>().toEqualTypeOf<db.RefreshToken>();
    expectTypeOf<contracts.ReportModel>().toEqualTypeOf<db.Report>();
    expectTypeOf<contracts.ReportTargetModel>().toEqualTypeOf<db.ReportTarget>();
    expectTypeOf<contracts.SearchHistoryModel>().toEqualTypeOf<db.SearchHistory>();
    expectTypeOf<contracts.SessionModel>().toEqualTypeOf<db.Session>();
    expectTypeOf<contracts.TrackModel>().toEqualTypeOf<db.Track>();
    expectTypeOf<contracts.TrackAccessModel>().toEqualTypeOf<db.TrackAccess>();
    expectTypeOf<contracts.TrackCreditModel>().toEqualTypeOf<db.TrackCredit>();
    expectTypeOf<contracts.TrackGenreModel>().toEqualTypeOf<db.TrackGenre>();
    expectTypeOf<contracts.UserModel>().toEqualTypeOf<db.User>();
  });
});
