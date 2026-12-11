# ShipCheck

A pre-submission inspection for GenLayer projects. A builder gives a repository, a commit,
a deployed contract address, a website and up to three feature claims. GenLayer validators
read the public sources themselves and record a report on chain.

Contract (GenLayer Studio network): 0x7b7cDE352270e31ECB285B99b67dDb5f97eb5cAd

## What is checked
| Check | How it is decided |
|---|---|
| Repo opens publicly | HTTP status of the repo page |
| Commit is on the main branch | Commit appears in the default branch feed (blocks fork-only commits) |
| README, contract file, tests | Read at that exact commit |
| Runner pinned, uses consensus | Code inspection, no model |
| Address listed in README | Text match, no model |
| Website shows content | Validators render the page |
| Each feature claim | Model judges the code; a quoted line must exist in the code |

## Why GenLayer
Whether code really implements a claimed feature cannot be decided by a deterministic
contract. Validators each fetch and judge the sources and must agree on every check result.

## Trust rules
- A claim counts only with a quote that the contract finds in the code. Comments and docstrings are removed first.
- Unreachable or rate limited pages are `RETRY`, never a failure. The report says `INCOMPLETE`.
- "Owner verified" needs `shipcheck.txt` with the requester wallet on the default branch.
- Everything fetched is treated as untrusted data.

## Limits
- Only public GitHub repositories. Only the first 40,000 characters of the contract are judged.
- Only the 20 newest commits of the default branch can be inspected.
- A model can still misjudge a feature. A cleared report is not a promise of acceptance.
- Anyone can inspect any public repo; the report shows which wallet asked.

## Verifiable usage
`get_stats()` returns inspections, distinct projects and distinct wallets. `get_recent()` lists
reports with the requesting wallet. The website reads both without a login.

## Run the tests
    pip install -r requirements.txt
    pytest tests

## Layout
- `contract/ship_check.py` Intelligent Contract
- `tests/` direct mode tests with mocked web and model
- `shipcheck-site/` static website (genlayer-js bundled in `vendor/`)
