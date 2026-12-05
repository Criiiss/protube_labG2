-- Preserve access rights while moving the former owner-only "Privado" videos to Archivados.
-- Drafts and scheduled videos keep their own states; link-only videos keep UNLISTED internally.
UPDATE videos SET status = 'ARCHIVED', updated_at = now()
WHERE visibility = 'PRIVATE' AND status = 'PUBLISHED';
