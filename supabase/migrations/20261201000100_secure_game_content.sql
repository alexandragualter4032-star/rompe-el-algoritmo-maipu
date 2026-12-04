-- `game_content` is created by the server runtime and stores editable game data.
-- It is accessed only by the server-side API, never by the browser Data API.

BEGIN;

ALTER TABLE public.game_content ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.game_content FROM anon, authenticated;

COMMIT;
