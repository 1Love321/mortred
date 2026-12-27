#!/usr/bin/env bash
# Puts the built plugin in out/GameAtlas-SteamOS.zip, laid out the way Decky Loader installs it: one folder with plugin.json.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf out
mkdir -p out/GameAtlas/dist out/GameAtlas/licenses
cp main.py plugin.json package.json LICENSE README.md THIRD-PARTY.md WHATS-NEW.md ABOUT.md out/GameAtlas/
cp dist/index.js out/GameAtlas/dist/
cp node_modules/@decky/api/LICENSE out/GameAtlas/licenses/decky-api.txt
fonts=assets/fonts
cp "$fonts/BitcountPropSingle-OFL.txt" "$fonts/Inter-OFL.txt" out/GameAtlas/licenses/
# DeckyHub checks an installed copy against the repository named here.
grep -q '"url": "https://github.com/bertology1/mortred"' out/GameAtlas/package.json
(cd out && zip -qr GameAtlas-SteamOS.zip GameAtlas)
unzip -l out/GameAtlas-SteamOS.zip
