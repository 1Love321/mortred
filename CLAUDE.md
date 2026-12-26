# Working on Game Atlas

Game Atlas is a Decky Loader plugin for SteamOS. Write about SteamOS only.

## Versions and releases
- Every build has a higher version than the one before. CI stamps it (the "Stamp the build version" step in
  `.github/workflows/plugin.yml`); never remove that step.
- Every change players can see adds a line under `## Next` in `WHATS-NEW.md`, in plain words for players: `- New: …`,
  `- Better: …` or `- Fixed: …`; `- Inside: …` for code changes nobody can see. It feeds the panel and the release pages,
  and the build fails without one. After a build is out, first run `node notes.mjs next <its version>`.
- `ABOUT.md` is the text about the app and installing it.
- The test link never changes:
  https://github.com/bertology1/mortred/releases/download/steamos-beta/GameAtlas-SteamOS.zip

## Privacy
- When what's sent, or to whom, changes, `PRIVACY.md` and the Privacy window (`src/Notes.tsx`) change in the same build.

## Test builds
- Every test link comes with "What's in this build": the version number and, for each change, steps a tester can follow
  with the controller.

## Bug reports
- When the user reports a bug, note it in `docs/reported-bugs.md` and reply that it's noted. Don't investigate or fix it
  then. Bugs are logged as issues later, when the user asks, and worked on in bulk.
