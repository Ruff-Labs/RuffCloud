-- Race results uploaded by the board firmware (RuffFirmware: firmware/src/database/SupabaseSync.cpp).
-- One row per lane per race. A copy of this lives in RuffFirmware/docs/supabase-schema.md:
-- if you change one, change the other.

create table race_results (
  id           bigint generated always as identity primary key,
  board_id     text not null,
  heat         int  not null,
  race         int  not null,
  lane         text not null,                -- "Left" / "Right"
  start_time   timestamptz,
  splits_ms    double precision[],           -- FirstPass, Dog1..Dog9
  race_time    text,                         -- ms with 3 decimals, or "DNF"
  modified_at  timestamptz,
  operator     text,
  start_ms     double precision,             -- reaction time vs green (negative = left early), null = none seen
  early_pass   boolean[],                    -- one per split: incoming dog hit #1 before the returning dog hit #2
  winner       boolean not null default false,
  false_starts int     not null default 0,
  unique (board_id, race, lane)
);

-- the dashboard asks for the newest rows first
create index race_results_modified_at_idx on race_results (modified_at desc);

alter table race_results enable row level security;
create policy "board insert" on race_results for insert to anon with check (true);
create policy "public read"  on race_results for select to anon using (true);
