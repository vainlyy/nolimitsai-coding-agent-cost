# Coding Agent Cost Lab

A standalone static satellite for the NoLimitsAI SEO distribution project.
Interactive, offline-first token-cost estimator focused on **coding-agent,
cache-heavy and long-context** workloads. No dependencies, no build step, no
external assets — it runs directly from `file://`.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell, semantic/accessible markup, disclosures, links |
| `styles.css` | Dark "lab bench" visual theme; responsive; no external assets |
| `app.js` | All logic: presets, token inputs, tier selection, comparison (max 4 models), formatting |
| `data.js` | Embedded catalog data — generated, do not edit by hand |
| `_gen_data.py` | One-off regenerator for `data.js` from `../../data/*.json` |

## Data provenance

- Rates and context windows: `../../data/graph.json` (normalized from
  `https://nolimitsai.net/models.json`, SHA-256 `ce7e7c24e98435c81dc1893b51f333f695b14adb3b6b95f84e24fada59df6944`, snapshot dated 2026-12-23, 49 models).
- Scenario presets and disclaimer wording: `../../data/workload-costs.json`
  (source graph SHA-256 `914aee2b24593c01cca4bd71db1dff3f25d55184d1411709118ce6f33eb197e0`).
- After refreshing either input, run `python3 _gen_data.py` to rebuild `data.js`.

## Methodology

1. **Total prompt tokens** = fresh input + cached input.
2. **Tier selection:** the catalog's tiers use `minimum_prompt_tokens`
   thresholds with `whole_request` scope. The estimator picks the highest
   tier whose threshold ≤ total prompt tokens and applies that tier's rates
   to the entire request (fresh, cached and output alike).
3. **Per-request cost:**
   `(fresh × inputRate + cached × cachedRate + output × outputRate) / 1,000,000`
   with rates from the selected tier (USD per million tokens).
4. **Per-1,000 cost:** per-request cost × 1,000 (linear volume planning).

Each model row shows its own rate-check date and a link to its catalog page.
If total prompt tokens exceed a selected model's catalog context window, the
tool flags it (soft warning, estimate still computes).

## Claims discipline

- Operated by / commercial-interest disclosure is visible in the header,
  footer and embedded `data.js` metadata.
- All figures are **illustrative arithmetic estimates, not observed bills**.
- No quality, productivity, uptime or "cheapest" claims are made; the page
  only computes and displays numbers for the user's own inputs.

## Main-site links

`/academy`, `/guides/codex`, `/guides/claude-code` and `/docs` on
`https://nolimitsai.net` are linked from the footer.

## Self-check (required before publish)

1. Open `index.html` over `file://` in a browser with the network disabled —
   the page must render and compute fully offline.
2. Click the preset **“Illustrative cache-heavy coding-agent request”**
   (8,000 fresh / 32,000 cached / 800 output).
3. Select **GPT-6 Astra**. Total prompt = 40,000 → base tier (threshold 0;
   rates $0.75 input / $0.075 cached / $0.75 output per million).
   Expected: $6.00 + $2.40 + $0.60 per million-token unit → **$0.0090 per
   request**, **$9.00 per 1,000 requests**.
4. Tier switch: set fresh input to 300,000. GPT-6 Astra must switch to its
   272,001-threshold tier ($1.95 / $0.195 / $1.4625) and the row must show
   “272,001+ tokens”.
5. Context warning: select **Claude Opus 5.5 Max** (128,000 catalog context)
   with a total prompt above 128,000 and confirm the row-level warning and
   the top warning appear.
6. Selection cap: try to check a 5th model — the remaining unchecked boxes
   must be disabled with an announced message.
7. Accessibility pass: keyboard-only operation (skip link, labeled inputs,
   checkbox labels, focus outlines), and confirm results updates are in a
   polite live region.
8. Cross-check one row against the live catalog at
   `https://nolimitsai.net/models.json` and the rate-check date shown on the
   model chip.
9. Check the header disclosure and footer links; confirm the four
   nolimitsai.net links resolve.
10. Verify the SHA-256 in the footer metadata matches `_gen_data.py` inputs
    (`shasum -a 256 ../../data/graph.json`).
