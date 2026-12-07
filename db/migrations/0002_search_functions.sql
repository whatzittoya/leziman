-- Normalise text for search: strip accents, lowercase, punctuation → spaces.
-- Declared IMMUTABLE so it can back generated columns and indexes.
CREATE OR REPLACE FUNCTION lez_norm(t text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS
$$ SELECT lower(regexp_replace(public.unaccent('public.unaccent'::regdictionary, coalesce(t, '')), '[^[:alnum:]]+', ' ', 'g')) $$;
