// The list of builds for the update check, updates.json: GitHub's releases go in, one JSON object after another.
//   gh api … --jq '.[]' | node builds.mjs > updates.json
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * The beta at its fixed link and the finished versions. Not each beta's own release (steamos-v1.2.3-beta): versions up to
 * 1.1.10 would take it for a finished one and offer it to players who don't follow betas.
 */
export const builds = (releases) => releases
  .filter((r) => !r.draft && /^steamos-(beta|v\d+\.\d+\.\d+)$/.test(r.tag_name))
  .map(({ tag_name, name, assets }) => ({ tag_name, name, assets: assets.filter((a) => a.name === 'GameAtlas-SteamOS.zip')
    .map((a) => ({ name: a.name, browser_download_url: a.browser_download_url, digest: a.digest })) }));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lines = readFileSync(0, 'utf8').split('\n').filter((l) => l.trim());
  process.stdout.write(JSON.stringify(builds(lines.map((l) => JSON.parse(l)))));
}
