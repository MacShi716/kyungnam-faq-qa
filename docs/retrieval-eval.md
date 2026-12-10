# Retrieval eval

`node scripts/eval-retrieval.mjs [--data=retrieval-eval.json|retrieval-eval-final.json] [--split=dev|test|all] [--verbose] [--json] [--html=path]`

Loads the retrieval region of `index.html` (same code the page runs) and scores every question in `tests/data/*.json`.
Data contains only made-up student questions (zh / ko / en / mixed), each labeled with the expected FAQ id or `none`. No personal data.

Metrics (per language, in-scope questions unless noted):

- **top1 / top3**: expected FAQ is first / among the first three of `searchFaqs`.
- **direct**: the page would answer instantly with the right FAQ (`acceptedFaq`), no AI call.
- **wrongConf**: the page would answer instantly with a wrong FAQ (bad; should stay low).
- **none**: out-of-scope questions. `noneRecall` = share that is not answered instantly with an FAQ; `falseConfNone` = share that is (must be 0). `nonePrec` = of everything the page does not answer instantly, how much is truly out of scope (low means many real school questions still go to the AI).

## Sets

- `retrieval-eval.json` (435 items): written before any measurement. Split by hash into `dev` (174, failures could be inspected while tuning) and `test` (261, only scored).
- `retrieval-eval-final.json` (257 items): written after tuning, scored only afterwards. This is the honest number.

## Results (main b2be198 -> this change)

Final set (257 items; 226 in scope, 31 out of scope), top1 / top3 / direct / wrongConf:

| lang | before | after |
|---|---|---|
| zh (94) | 72.3 / 87.2 / 38.3 / 2.1 | 79.8 / 90.4 / 47.9 / 2.1 |
| ko (63) | 74.6 / 95.2 / 50.8 / 6.3 | 74.6 / 96.8 / 54.0 / 6.3 |
| en (54) | 87.0 / 90.7 / 85.2 / 3.7 | 96.3 / 100 / 92.6 / 1.9 |
| mixed (15) | 60.0 / 73.3 / 6.7 / 0 | 86.7 / 100 / 73.3 / 0 |
| all | 75.7 / 89.4 / 50.9 / 3.5 | 82.7 / 95.1 / 61.9 / 3.1 |

Out of scope (final set, 31): instant false answers 0 before and after; nonePrec 23.1% -> 28.2%.

First set, `test` split (261 items; scored after tuning on `dev` only): top1 76.1 -> 85.8, top3 88.1 -> 96.0, direct 59.3 -> 72.1, wrongConf 5.8 -> 4.4.

Speed: about 4.8 ms per `searchFaqs` call before and after; one-time index build adds about 12 ms at page load.
