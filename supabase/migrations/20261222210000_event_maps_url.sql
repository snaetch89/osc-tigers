alter table public.events add column maps_url text
  check (maps_url ~ '^https://' and char_length(maps_url) <= 1000);
