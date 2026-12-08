# TrialGraph — Clinical Trials, Connected

**Built for the [Relate by Neo4j Hackathon](https://relate.devpost.com/)** (theme: "Context, Connected").

TrialGraph explores **400 simulated clinical trials (synthetic demo data)** as a
knowledge graph. Every trial is a bundle of relationships — a trial
*studies* conditions, *tests* interventions, and is *sponsored by* an
organisation — and those relationships are the product: find trials that
share a drug, see which interventions are tried across different diseases,
and run your own Cypher queries against the live graph.

**Live demo:** https://lixin1997-art.github.io/trialgraph/
(no account, no server — the whole app runs in your browser)

![TrialGraph home view](docs/screenshots/home.png)

## What it does

- **Condition neighbourhoods** — pick one of 8 conditions (Type 2 Diabetes,
  Prostate Cancer, Breast Cancer, Asthma, Alzheimer Disease, Chronic Kidney
  Disease, Rheumatoid Arthritis, Non-Small Cell Lung Cancer) and see its
  trials, interventions and sponsors as an interactive force-directed graph.
- **Trial detail + connected trials** — click any trial to see its phase,
  status, sponsor, interventions and countries, plus the trials connected to
  it through a shared drug or sponsor, found by a single graph traversal.
- **Intervention explorer** — click any drug to see every trial testing it
  and every disease it is tried for: a drug-repurposing lead in one view.
- **Search** — by trial title, NCT ID, drug or sponsor.
- **Cypher console** — run your own Cypher against the live embedded
  database, with five example queries (most-tested interventions, top
  sponsors, drugs tried across diseases, trials by phase, trial pairs
  sharing drugs).

## How it uses Relate

The dataset is seeded into [Relate](https://github.com/relatedb/relate),
Neo4j's open-source embedded graph database, compiled to WebAssembly
(`@relate/relate-wasm`). There is no database server: the page loads the
engine, seeds ~5,500 `MERGE` statements (400 trials, 42 conditions, 76
interventions, 44 sponsors, plus countries) into an in-memory graph, and
then **every number and list on the page is a live Cypher query** executed in
the browser — stats, graph neighbourhoods, trial tables, search, and the
console. See [`src/db.ts`](src/db.ts) (serialised query queue, following the
Neo4j GraphAcademy WASM guide) and [`src/seed.ts`](src/seed.ts).

Graph schema:

```
(:Trial {nct, title, phase, status, enrollment, startYear})
  -[:STUDIES]-> (:Condition {name})
  -[:TESTS]-> (:Intervention {name, kind})
  -[:SPONSORED_BY]-> (:Sponsor {name, class})
  -[:RUNS_IN]-> (:Country {name})
```

## Data

- Source: synthetic mock data generated locally on 2026-12-07
  (`scripts/generate_mock_data.py`; 50 simulated trials per condition,
  fictional sponsors, drugs and `NCTMOCK` IDs). Nothing in the dataset
  corresponds to a real trial, drug or organisation.
- The seed dataset is committed as [`src/data/trials.json`](src/data/trials.json),
  so the app works fully offline after the page loads.
- The mock dataset is generated for demonstration only.
  TrialGraph is an exploration tool, not medical advice.

## Run it locally

```sh
npm install
npm run dev      # dev server
npm run build    # production build into dist/
```

## Deploy

GitHub Pages deploys `dist/` automatically via
[`.github/workflows/pages.yml`](.github/workflows/pages.yml) on every push
to `main`.

## AI use disclosure

Significant AI assistance was used to build this project (code, data
pipeline and copy were produced with an AI coding assistant under the
author's direction, then verified: the Relate WASM engine, all Cypher
queries and the full user flow were tested in a real browser). No AI-generated
content is presented as human-authored research; the trial data is fully
synthetic mock data, clearly labelled as simulated.

## License

MIT — see [LICENSE](LICENSE). Relate itself is Apache-2.0.
