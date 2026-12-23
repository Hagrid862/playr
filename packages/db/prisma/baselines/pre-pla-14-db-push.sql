-- Restore the effects of historical migrations that prisma db push omits.
-- Run with psql -v ON_ERROR_STOP=1 against a backed-up pre-PLA-14 database.
BEGIN;
SET LOCAL search_path TO public;

LOCK TABLE genres, albums, library_albums, libraries, playlists IN SHARE ROW EXCLUSIVE MODE;

-- Match 20260515180000 for missing owners. Keep owners already set by Playr.
CREATE TEMP TABLE baseline_album_owners ON COMMIT DROP AS
SELECT a.id AS album_id, min(la."libraryId") AS library_id
FROM albums a
JOIN library_albums la ON la."albumId" = a.id AND la."deletedAt" IS NULL
WHERE a."systemKind" = 'unknown_bucket' AND a."deletedAt" IS NULL AND a."libraryId" IS NULL
GROUP BY a.id;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM genres WHERE "libraryId" IS NULL GROUP BY slug HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Baseline blocked: duplicate global genre slugs';
    END IF;
    IF EXISTS (
        SELECT 1 FROM genres WHERE "libraryId" IS NOT NULL GROUP BY "libraryId", slug HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Baseline blocked: duplicate genre slugs within a library';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM albums a
        LEFT JOIN baseline_album_owners owners ON owners.album_id = a.id
        WHERE a."systemKind" = 'unknown_bucket' AND a."deletedAt" IS NULL
          AND coalesce(a."libraryId", owners.library_id) IS NOT NULL
        GROUP BY coalesce(a."libraryId", owners.library_id)
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Baseline blocked: more than one active unknown_bucket album would belong to the same library';
    END IF;
    IF EXISTS (
        SELECT 1 FROM playlists p JOIN libraries l ON l.id = p."libraryId"
        WHERE l."deletedAt" IS NULL AND p."systemRole" = 'favorites' AND p."deletedAt" IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Baseline blocked: an active library has a deleted favorites playlist';
    END IF;
END $$;

-- 20260414095747 and 20260515180000 add these partial unique indexes.
CREATE UNIQUE INDEX IF NOT EXISTS genres_global_slug_unique
    ON genres (slug) WHERE "libraryId" IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS genres_library_slug_unique
    ON genres ("libraryId", slug) WHERE "libraryId" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS albums_one_active_unknown_bucket_per_library_idx
    ON albums ("libraryId") WHERE "systemKind" = 'unknown_bucket' AND "deletedAt" IS NULL AND "libraryId" IS NOT NULL;

-- 20260514120000_add_fuzzy_search_indexes.
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE INDEX IF NOT EXISTS "artists_name_trgm_idx" ON "artists" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "albums_name_trgm_idx" ON "albums" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "tracks_title_trgm_idx" ON "tracks" USING gin ("title" gin_trgm_ops);

-- Canonical catalog from 20260414095747, also used to verify every seeded slug.
CREATE TEMP TABLE baseline_system_genres (name text NOT NULL, slug text PRIMARY KEY) ON COMMIT DROP;
INSERT INTO baseline_system_genres (name, slug)
VALUES
  ('Alternative', 'alternative'),
  ('Alternative Rock', 'alternativerock'),
  ('Ambient', 'ambient'),
  ('Anime', 'anime'),
  ('Afrobeats', 'afrobeats'),
  ('Bachata', 'bachata'),
  ('Blues', 'blues'),
  ('Bluegrass', 'bluegrass'),
  ('Bossa Nova', 'bossanova'),
  ('Children''s Music', 'childrensmusic'),
  ('Chillout', 'chillout'),
  ('Classical', 'classical'),
  ('Classic Rock', 'classicrock'),
  ('Comedy', 'comedy'),
  ('Country', 'country'),
  ('Cumbia', 'cumbia'),
  ('Dance', 'dance'),
  ('Dancehall', 'dancehall'),
  ('Death Metal', 'deathmetal'),
  ('Disco', 'disco'),
  ('Drum and Bass', 'drumandbass'),
  ('Dubstep', 'dubstep'),
  ('EDM', 'edm'),
  ('Electronic', 'electronic'),
  ('Folk', 'folk'),
  ('Funk', 'funk'),
  ('Gospel', 'gospel'),
  ('Grunge', 'grunge'),
  ('Hard Rock', 'hardrock'),
  ('Heavy Metal', 'heavymetal'),
  ('Hip-Hop', 'hiphop'),
  ('House', 'house'),
  ('Indie', 'indie'),
  ('Indie Pop', 'indiepop'),
  ('Indie Rock', 'indierock'),
  ('Jazz', 'jazz'),
  ('J-Pop', 'jpop'),
  ('K-Pop', 'kpop'),
  ('Latin', 'latin'),
  ('Lo-Fi', 'lofi'),
  ('Metal', 'metal'),
  ('New Age', 'newage'),
  ('Nu Metal', 'numetal'),
  ('Opera', 'opera'),
  ('Pop', 'pop'),
  ('Punk', 'punk'),
  ('R&B', 'rnb'),
  ('Rap', 'rap'),
  ('Reggae', 'reggae'),
  ('Reggaeton', 'reggaeton'),
  ('Rock', 'rock'),
  ('Salsa', 'salsa'),
  ('Singer-Songwriter', 'singersongwriter'),
  ('Ska', 'ska'),
  ('Smooth Jazz', 'smoothjazz'),
  ('Soul', 'soul'),
  ('Soundtrack', 'soundtrack'),
  ('Synth-Pop', 'synthpop'),
  ('Techno', 'techno'),
  ('Trance', 'trance'),
  ('Trap', 'trap'),
  ('World', 'world');

INSERT INTO genres (id, name, slug, kind, "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, name, slug, 'system', now(), now()
FROM baseline_system_genres
ON CONFLICT (slug) WHERE "libraryId" IS NULL DO NOTHING;

UPDATE albums a
SET "libraryId" = owners.library_id
FROM baseline_album_owners owners
WHERE a.id = owners.album_id;

-- Match the favorites backfill from 20260517140000_library_playlists_favorites_pins.
INSERT INTO playlists (id, name, "isPublic", "isCollaborative", "systemRole", "libraryId", "createdAt", "updatedAt")
SELECT replace(gen_random_uuid()::text, '-', ''), 'Favorite songs', false, false, 'favorites', l.id, now(), now()
FROM libraries l
WHERE l."deletedAt" IS NULL
  AND NOT EXISTS (
      SELECT 1 FROM playlists p
      WHERE p."libraryId" = l.id AND p."systemRole" = 'favorites' AND p."deletedAt" IS NULL
  );

CREATE TEMP TABLE baseline_verification ON COMMIT DROP AS
SELECT
    (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND (tablename, indexname) IN (
        ('genres', 'genres_global_slug_unique'),
        ('genres', 'genres_library_slug_unique'),
        ('albums', 'albums_one_active_unknown_bucket_per_library_idx'),
        ('albums', 'albums_name_trgm_idx'),
        ('artists', 'artists_name_trgm_idx'),
        ('tracks', 'tracks_title_trgm_idx')
    )) AS indexes_present,
    (SELECT count(*) FROM baseline_system_genres JOIN genres USING (slug)
        WHERE "libraryId" IS NULL AND kind = 'system') AS system_genres_present,
    (SELECT count(*) FROM baseline_system_genres) AS system_genres_expected,
    (SELECT count(*) FROM baseline_album_owners JOIN albums ON id = album_id
        WHERE "libraryId" = library_id) AS album_owners_restored,
    (SELECT count(*) FROM baseline_album_owners) AS album_owners_expected,
    (SELECT count(*) FROM libraries l WHERE l."deletedAt" IS NULL AND EXISTS (
        SELECT 1 FROM playlists p
        WHERE p."libraryId" = l.id AND p."systemRole" = 'favorites' AND p."deletedAt" IS NULL
    )) AS libraries_with_favorites,
    (SELECT count(*) FROM libraries WHERE "deletedAt" IS NULL) AS active_libraries;

TABLE baseline_verification;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM baseline_verification
        WHERE indexes_present <> 6 OR system_genres_present <> system_genres_expected
           OR album_owners_restored <> album_owners_expected OR libraries_with_favorites <> active_libraries
    ) THEN
        RAISE EXCEPTION 'Baseline verification failed: required indexes or backfilled data are missing';
    END IF;
END $$;

COMMIT;
