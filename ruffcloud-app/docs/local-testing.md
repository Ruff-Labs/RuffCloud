# Local setup and test checklist

Everything runs on your Mac: the database (Supabase in Docker), the website, and races coming
from either a laptop script or the real board on the same Wi-Fi.

```
board firmware ──Wi-Fi──┐
                        ├─POST──> Supabase on the Mac (:54321) <──read── website (localhost:3000)
pnpm fake-race ─────────┘
Demo mode button: made-up races in the browser only, never saved
```

Run commands from `ruffcloud-app/` unless it says otherwise.

---

## Part 1: Install (one time)

Run each line yourself, one at a time.

```bash
brew install --cask docker              # Docker Desktop (may ask for your Mac password)
open -a Docker                          # start it once; wait until the whale icon in the menu bar stops animating
brew install supabase/tap/supabase      # Supabase CLI
```

- [ ] `docker info` prints a server version (no "Cannot connect" error)
- [ ] `supabase --version` prints a version

The website has no new packages to install. It reads Supabase with plain `fetch`.

## Part 2: Start the database

```bash
supabase init        # once: makes supabase/config.toml (say No to the VS Code / Deno questions)
supabase start       # first time downloads images (a few minutes); later starts take seconds
```

`supabase start` prints `API URL` (http://127.0.0.1:54321), `Studio URL`
(http://127.0.0.1:54323) and the `anon key` (in newer CLIs it's called the `Publishable` key).
Run `supabase status` to see them again.

```bash
cp .env.example .env.local
# open .env.local and paste the anon key into SUPABASE_ANON_KEY
```

- [ ] Studio (http://127.0.0.1:54323) → Table Editor shows an empty `race_results` table
- [ ] Table has the columns `board_id … start_ms, early_pass, winner, false_starts`

`supabase db reset` wipes the table back to empty any time. `supabase stop` shuts the database down; your data stays.

## Part 3: Website, laptop only

```bash
pnpm dev             # then open http://localhost:3000/dashboard
```

- [ ] Dashboard says **"No races yet. Waiting for the board…"**. No sample or fake rows anywhere.

**Send a race from the laptop** (same URL, headers and fields the board sends):

```bash
pnpm fake-race                 # race 1, 2, 3… for board "laptop"
pnpm fake-race --race 1        # resend race 1
pnpm fake-race --board ring-2  # pretend to be a second board
```

- [ ] After `pnpm fake-race`, the race shows up (click Refresh, or turn Auto-refresh on and it appears within ~3 s)
- [ ] Times look right; the lane with the lower time has a green **Winner** badge
- [ ] Run it ~10 times: some races show **DNF**, **False start**, **D1 early start** or **D2 early pass** in red
- [ ] `pnpm fake-race --race 1` again → no duplicate race 1 (Studio still has exactly 2 rows for race 1)
- [ ] `--board ring-2` race shows **ring-2** in the Board column; the Board filter can hide it
- [ ] "Updated" says "just now" (not hours off; that would mean a time zone problem)
- [ ] **Big display** view: latest race is huge, previous races along the bottom, Full screen works

## Part 4: Demo mode

- [ ] Click **Demo mode** → yellow **"DEMO: not real results"** banner, 8 races appear
- [ ] A new demo race appears every ~10 s (watch Big display); Auto-refresh and Refresh are greyed out
- [ ] In Big display → Full screen, the DEMO banner is still on screen
- [ ] Studio: `race_results` has **no** `demo` rows (demo never writes to the database)
- [ ] Reload the page → still in demo mode
- [ ] Click **Demo mode on** to turn it off → your real races are back

**Database down:**

```bash
supabase stop
```

- [ ] Reload the dashboard (demo off) → "Can't load races from the database … Is `supabase start` running?" with a **Switch to demo mode** button. Nothing crashes.
- [ ] `supabase start`, reload → races are back

## Part 5: The real board (end to end)

The board and the Mac must be on the same Wi-Fi.

**On the Mac:**

```bash
ipconfig getifaddr en0        # your Mac's IP, e.g. 192.168.1.42
supabase status               # anon key
```

If macOS asks whether Docker may accept incoming connections, click **Allow**.

**On the board** (`ssh debian@<board-ip>`):

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://<mac-ip>:54321/rest/v1/
```

- [ ] Prints a number (200 or 401). A long hang then `000` means the board can't reach the Mac: check same Wi-Fi, the macOS firewall (System Settings → Network → Firewall), and that `supabase start` is running.

```bash
cd ~/RuffFirmware
./scripts/update.sh                       # pulls the time zone fix and restarts (push the firmware change first)
sudo nano /etc/ruff/firmware.env
#   SUPABASE_URL=http://<mac-ip>:54321
#   SUPABASE_KEY=<anon key from supabase status>
#   BOARD_ID=ring-1
sudo systemctl restart firmware
journalctl -u firmware -f                 # leave this open
```

- [ ] Log does **not** say `sync disabled`
- [ ] Run a race (or a mock start with the remote) → the log shows an upload with no HTTP error
- [ ] The race appears on the dashboard under board **ring-1** with the right local time
- [ ] Races already in the board's CSV that were never uploaded show up too (the board resends them on start)

**Offline test** (no race is ever lost):

- [ ] `supabase stop` on the Mac → run a race on the board → the log shows retries
- [ ] `supabase start` → within about a minute the race appears on the dashboard

**If something fails:**

| You see | Likely cause |
|---|---|
| Board log: HTTP 401 | wrong `SUPABASE_KEY` (use the anon/publishable key from `supabase status`) |
| Board log: HTTP 400 mentioning a column | table is out of date: `supabase db reset` |
| Board log: couldn't connect / timeout | wrong Mac IP (it changes between networks), firewall, or Supabase not running |
| Times on the dashboard off by hours | firmware not updated (`./scripts/update.sh`), or the board's time zone is wrong (`timedatectl`) |
| Dashboard empty but Studio has rows | `.env.local` points somewhere else; restart `pnpm dev` after editing it |

Your Mac's IP can change between networks. When it does, update `SUPABASE_URL` on the board and
restart the firmware. Races run while it was wrong stay in the board's CSV and upload once it's fixed.

## Part 6: Checks before pushing

```bash
pnpm build                                     # must pass
cd ../../RuffFirmware && cmake --build build --target unit_tests && ctest --test-dir build --output-on-failure
```

- [ ] Both pass. (`pnpm lint` reports 2 errors that were already there before this change, in
      `src/hooks/use-mobile.ts` and the saved-view code in `race-results.tsx`. Not new.)
