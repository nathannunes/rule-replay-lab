# Rule Replay Lab

**Same history. Different answer.** A synthetic experiment about transporting rule logic across clinic data feeds. An animated explainer leads into ten interactive scenarios, each with three fixture variants, raw versus guarded verdicts, input inspection, and check-by-check evidence.

## Run it

Open the committed `demo.html` in a browser. No account, server, network service, user uploads, API key, or dependencies are needed to run the page.

```sh
node --test tests/engine.test.cjs
node -e 'const {rows,...summary}=require("./src/engine.js").benchmark(); console.log(summary)'
python3 build.py --check
```

After editing the source, run `python3 build.py` to rebuild the page and pin its inline assets. To run the browser tests:

```sh
python3 -m pip install playwright==1.57.0
python3 -m playwright install chromium
python3 tests/browser.py
```

## Published work and this contribution

[Xia Jing and colleagues](https://doi.org/10.3390/vaccines13050437) used the 2022 immunization schedule to publish machine-readable decision-support rules and tested their CQL using hypothetical FHIR records. We use their [historical MMR Rule 2, version 1.0.0, at commit 71c7ecb](https://github.com/CDSS4PCP/CDSS_Rules_Repository/blob/71c7ecb23c268acdf039e2a15dbe897fe238f13e/MMR/cql/MMR_Rule2.cql) as a reproducible anchor. The unmodified source is under `upstream/` with its original MPL 2.0 license.

This project implements a **narrow JavaScript model of the population predicate**: age in the historical 12-to-under-47-month band, and no matching prior event in the fixture vocabulary. The engine does not execute CQL, use the upstream terminology service, reproduce every calendar/terminology behavior, calculate recommendations, or claim FDA/clinical validation. Its explicit unknown state and completeness marker are lab policy, not upstream clinical logic. Fixture records are FHIR-inspired, not asserted to be valid full FHIR resources. All local mappings are invented.

## Research design

A brittle reader assumes ISO dates and an exact code match. A guarded reader uses declared format and an explicit crosswalk, distinguishes no evidence from no matching event, and exposes each check result. A **deterministic triage agent** uses cheap field differences to order the same three checks as a fixed baseline. Each stops at the first evidence-bearing discrepancy or checklist exhaustion. Neither changes the verdict. No LLM is used; this task does not require free-text inference.

| On 30 labeled paired fixtures | Fixed triage | Adaptive triage |
|---|---:|---:|
| Flagged planted differences | 21/21 | 21/21 |
| False flags on unchanged controls | 0/9 | 0/9 |
| Diagnostic checks to first evidence or exhaustion | 75 | 48 |

Guarded output matched the independent fixture labels on 30/30 cases; the brittle output matched on 12/30. The benchmark uses ten hand-designed families with three small variations each; these aren't thirty independent clinical cases. This does **not** establish generalization or runtime savings. The inexpensive field-difference ordering pass and the subsequent complete audit aren't included in the triage check count.

**Next study:** Separate development and held-out fault families, then test legitimate differences, changes that are semantically relevant only in combination, and unmapped terminology. Use a blinded reviewer to confirm the correct verdict and compare total review time, missed discrepancies, and inappropriate abstentions.

## Portfolio deployment

The built page is self-contained. The companion portfolio serves this exact file at `/projects/rule-replay-lab` through a single Tailscale Funnel file mapping. No backend is exposed. DNS and production Funnel are configured on the portfolio host, not by this repository.

Independent AI-assisted engineering project. No real patient data, university affiliation for the project, endorsement, or patient-care use is implied.
