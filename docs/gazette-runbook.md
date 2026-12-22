# Funding Scheme Gazette runbook

The Gazette turns published FPL Draft scores into editions. When an unfinished current gameweek has published scores, it can also show a clearly marked provisional edition. Its website, downloadable image and PDF use the same editorial. The local Codex automation writes new articles and publishes them; no GitHub-hosted LLM or API key is required.

## Schedule and data flow

- GitHub Actions runs `Weekly Data Refresh` on Tuesdays at 00:00 UTC. Scheduled starts can be delayed. A successful refresh commits score exports to `main`, triggering the Vercel deployment.
- The local Codex automation checks on Wednesday and Thursday at 09:00 in the device's local timezone. It writes missing or stale completed editions, publishes them and saves the image and PDF. The Mac and Codex must be available for a local run.
- `public/data/config.json` identifies the league, dataset season and last finished gameweek. `public/data/journey.json` contains reconciled scoring XIs. Weekly transfer comparisons come from `public/data/blunders_<edition GW>.csv`.
- The missed-opportunity award highlights the highest individual player score left on an available bench after automatic substitutions. When a positive score is available, include the player, manager and bench points in the affected manager's AI-written report; cover ties. Bench scores do not equal points lost: the gain depends on who could legally have been selected instead. Do not invent a story when the evidence is missing. Newly published editions record bench evidence, so changed bench scores make their copy stale.
- The Gazette reconstructs each edition’s bracket table from cumulative points, showing that gameweek’s contribution and change in bracket rank. Ties share the same rank; the first bracket week has no prior bracket rank.
- `public/editorials.json` stores the articles and journey headlines. Each edition includes a fingerprint of its source data. If relevant scores change, the website falls back to its data-derived text until an updated editorial is published.

## Prepare

From the repository root, check for unrelated work and sync the published data safely.

```sh
git status --short
git fetch origin
git log --oneline HEAD..origin/main
```

Fast-forward only when appropriate, preserving any local work. Check the [refresh workflow](https://github.com/Dazaman/drafty/actions/workflows/weekly_refresh.yaml) and the live `/data/config.json` if the expected gameweek has not appeared. Use a recent Node version capable of running TypeScript directly, as used by the repository's test commands.

## Write an edition

```sh
node scripts/gazette-editorial.mjs list
node scripts/gazette-editorial.mjs context 15 > /tmp/gazette-gw15-context.json
```

Replace `15` with the desired gameweek. Check `provisional` in the context. For an unfinished week, include `"provisional": true` in the editorial and describe only the published snapshot; mark every export as provisional. When the API marks it finished, obtain new context and write a final edition without the flag. The context includes the season, league ID, source key, standings, weekly points, reconciled player scores and goals/assists, transfers, bracket result and computed awards. Use these facts to write a newspaper lead that connects the bracket race with the overall standings, a group-chat verdict and one headline and report for each manager. Explicitly identify whether every lead, position, movement, gap or points total refers to the bracket standings, overall season standings, a gameweek team score, or an individual player's score. Check every claim against the context. A transfer comparison uses the incoming and outgoing players' scores in the gameweek the move took effect, which may differ from points counted in a manager's scoring XI. Preserve ties and avoid invented events or quotes.

Create a temporary UTF-8 JSON file with this shape. Copy the exact `season`, `leagueCode`, `gw` and `sourceKey` from the context. Include every manager under their exact `name`.

```json
{
  "season": "2026/2027",
  "leagueCode": 25129,
  "gw": 15,
  "sourceKey": "COPY_FROM_CONTEXT",
  "provisional": false,
  "lead": {"headline": "Headline", "description": "Front-page story"},
  "verdict": "Group-chat verdict",
  "reports": {
    "MANAGER_NAME": {"headline": "Headline", "description": "Manager report"}
  },
  "journeyLead": {"manager": "MANAGER_NAME", "headline": "MANAGER_NAME in a concise, fact-checked journey headline"}
}
```

When `publish` saves an edition, it automatically creates `journeyLead` from the data-derived journey story if one was not supplied. You may supply a custom, fact-checked headline instead: it must name the featured manager chosen by the journey. The journey uses the report and its evidence fingerprint only while the published source data matches.

Headlines must be 1–160 characters, descriptions 1–700 characters and the verdict 1–440 characters. The transfer-scoring correction invalidates older Gazette editorials until their transfer claims have been reviewed against the corrected effective-gameweek data. Previously reviewed journey headlines remain available only while their independent scoring-lineup and standings evidence matches; their supporting copy uses the corrected data. The validator requires exactly the managers in the edition. Publishing records the bracket snapshot; changes to its totals or ranks invalidate that editorial until it is reviewed. It checks structure and fingerprint; it does **not** fact-check the prose.

```sh
node scripts/gazette-editorial.mjs publish 15 /tmp/gazette-gw15-editorial.json
node scripts/gazette-editorial.mjs list
```

Publishing here updates the local archive file. If the source key changes before deployment, obtain fresh context and rewrite or revalidate the article against the changed facts.

## Publish and download

Review `git diff -- public/editorials.json`, then commit and push only the intended editorial changes. Confirm the specific commit's Vercel deployment has succeeded. Open the relevant `/news/#gw-15` edition, verify its headline and **AI-WRITTEN EDITORIAL** label, then use **Front page image** and **Full edition PDF**. Check the downloaded files, including all manager reports in the PDF.

The local automation archives pairs in `/Users/dazam/GitHub/drafty-gazettes/<startYear>-<endYear>/`, with an accompanying `.editorial.json` manifest matching the published article. Preserve existing files in a `versions` folder before replacing an older edition. The automation does not post to WhatsApp; the files can be shared manually.

## Troubleshooting

- **No new edition:** check the live dataset season, `lastFinishedGw`, GitHub Actions and Vercel status. A completed fixture is not necessarily present in the published data yet.
- **Website shows the standard story:** confirm `list` says `published` and compare the live `/editorials.json` with the deployed score data. A changed source key, different league or season, incomplete reports, or a failed archive load causes fallback text.
- **Validation fails:** use the current `context` output, include all manager names exactly and check the length limits. The command does not overwrite the archive on validation failure.
- **A push is rejected:** fetch and integrate the latest changes safely, rerun validation against the new data and retry. Never force-push.
- **Download fails or is incomplete:** check that the edition shows the intended AI headline and label, wait for its data to load, then retry each download. Keep previous files until both replacements have been checked.
