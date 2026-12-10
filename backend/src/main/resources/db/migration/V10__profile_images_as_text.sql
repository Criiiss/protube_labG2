-- Avatar and banner are saved as base64 data URLs
ALTER TABLE user_profiles ALTER COLUMN avatar_url SET DATA TYPE TEXT;
ALTER TABLE user_profiles ALTER COLUMN banner_url SET DATA TYPE TEXT;