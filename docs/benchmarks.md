# Comparing agent changes offline

Run `node benchmarks.cjs` to print the fixed task set. Use a synthetic project in a separate profile, record the model, prompt revision, inputs and available tools, and repeat the same conditions for both candidates. Include a dated reminder on both sides of a daylight-saving boundary for the coding task. For research, use two short synthetic proposals with identical scope, one fixed price and one missing price. Never log credentials or actual user content.

Record one JSON object per case in an array. For example, this is a format illustration only.

```json
{"id":"code","passed":[true,false,true],"human":3,"regressions":0,"revisions":1,"seconds":90}
```

The passed array follows the printed criteria in order. Count only observed passes. Score human usefulness from 1 (unusable) to 5 (usable unchanged). Add tokens and cost only when the provider reported them. Include failed runs and score unresolved requirements false.

Run `node benchmarks.cjs baseline.json candidate.json` to compare the complete sets. Inspect per-workflow regressions, first-pass quality and human scores before trading more usage for small gains. The tool does not call providers. No benchmark outcomes are supplied with the release.
## Repeatable inputs

Run `node benchmarks.cjs --prepare path/to/new-directory` with a new directory outside the repository. Orbit creates five small synthetic projects, `cases.json` and an unscored `ratings.json`. Existing directories are refused. Use only the relevant project subdirectory as the assignment root. Keep the criteria and score sheet outside that root. Restore fresh inputs between trials.

Complete each rating after inspecting the result. Use `verificationFailures` for the observed number of failed checks. Leave measured usage and API cost null if unavailable. No scores are inferred from the generated project inputs.

Comparing two files reports the fraction of satisfied criteria, first-pass rate, average human score, verification failures, revisions, regressions, elapsed seconds and measured usage. The regression rate is the share of previously passing criteria that now fail. Per-criterion losses and gains are listed separately even when the total score is unchanged. A missing usage report leaves the corresponding aggregate unknown.

