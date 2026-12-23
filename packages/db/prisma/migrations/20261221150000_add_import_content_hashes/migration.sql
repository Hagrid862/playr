-- AlterTable
ALTER TABLE "tracks" ADD COLUMN     "sourceSha256" TEXT;

-- AlterTable
ALTER TABLE "audio_files" ADD COLUMN     "contentSha256" TEXT;
