import "./style.css";
import { loadEngine, query, executeScript, type WireResult } from "./db";
import { buildSeedScript } from "./seed";
import { ForceGraph, KIND_COLORS, type GraphLink, type GraphNode, type NodeKind } from "./graph";
import trialsData from "./data/trials.json";

const CONDITIONS = (trialsData as { meta: { conditions: string[] } }).meta.conditions;

const statusEl = document.getElementById("statusline") as HTMLParagraphElement;
const graphTitleEl = document.getElementById("graph-title") as HTMLHeadingElement;
const listTitleEl = document.getElementById("list-title") as HTMLHeadingElement;
const listCountEl = document.getElementById("list-count") as HTMLSpanElement;
const trialRowsEl = document.getElementById("trial-rows") as HTMLTableSectionElement;
const detailEl = document.getElementById("detail") as HTMLElement;
const searchInput = document.getElementById("search") as HTMLInputElement;
const searchResultsEl = document.getElementById("search-results") as HTMLDivElement;
const phaseFilter = document.getElementById("phase-filter") as HTMLSelectElement;
const cypherInput = document.getElementById("cypher-input") as HTMLTextAreaElement;
const cypherHead = document.getElementById("cypher-head") as HTMLTableSectionElement;
const cypherRows = document.getElementById("cypher-rows") as HTMLTableSectionElement;
const cypherMeta = document.getElementById("cypher-meta") as HTMLSpanElement;
const runBtn = document.getElementById("run-cypher") as HTMLButtonElement;

function setStatus(text: string, kind: "info" | "ok" | "err" = "info"): void {
  statusEl.textContent = text;
  statusEl.className = `statusline${kind === "ok" ? " ok" : kind === "err" ? " err" : ""}`;
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function fmt(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (Array.isArray(v)) return v.map((x) => String(x)).join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

let graph: ForceGraph | null = null;
let currentCondition = CONDITIONS[0];
let currentPhase = "";

function trialLink(nct: string): string {
  return `<button type="button" class="linklike" data-nct="${escHtml(nct)}">${escHtml(nct)}</button>`;
}

function nodeLabel(kind: NodeKind, id: string, sub?: string): string {
  return `${kind}: ${id}${sub ? ` — ${sub}` : ""}`;
}

/* ---------------------------------- views --------------------------------- */

interface TrialRow {
  nct: string;
  title: string;
  phase: string;
  status: string;
  sponsor: string;
  interventions: string[];
}

function renderTrialTable(rows: TrialRow[], title: string): void {
  listTitleEl.textContent = title;
  listCountEl.textContent = `${rows.length} shown`;
  trialRowsEl.innerHTML = rows
    .map(
      (r) => `<tr>
        <td>${trialLink(r.nct)}</td>
        <td>${escHtml(r.title)}</td>
        <td>${escHtml(r.phase)}</td>
        <td>${escHtml(r.status)}</td>
        <td>${escHtml(r.sponsor || "—")}</td>
        <td>${escHtml(r.interventions.join("; "))}</td>
      </tr>`
    )
    .join("");
  trialRowsEl.querySelectorAll("[data-nct]").forEach((el) => {
    el.addEventListener("click", () => showTrial((el as HTMLElement).dataset.nct!));
  });
}

function renderGraph(nodes: GraphNode[], links: GraphLink[], title: string): void {
  graphTitleEl.textContent = title;
  const svg = document.getElementById("graph") as unknown as SVGSVGElement;
  graph ??= new ForceGraph(svg, { onSelect: (n) => selectNode(n) });
  graph.render(nodes, links);
}

async function showCondition(name: string): Promise<void> {
  currentCondition = name;
  document.querySelectorAll(".chip").forEach((chip) => {
    chip.classList.toggle("active", (chip as HTMLButtonElement).dataset.condition === name);
  });
  const phase = currentPhase;
  const params = { name, phase };
  const [nb, list] = await Promise.all([
    query(
      `MATCH (c:Condition {name: $name})<-[:STUDIES]-(t:Trial)
       WHERE ($phase = '' OR t.phase = $phase)
       WITH t ORDER BY t.startYear DESC LIMIT 20
       OPTIONAL MATCH (t)-[r:TESTS|SPONSORED_BY]->(x)
       RETURN t.nct AS trial, t.title AS title, t.phase AS phase, t.status AS status,
              type(r) AS rel, labels(x)[0] AS kind, x.name AS name`,
      params
    ),
    query(
      `MATCH (c:Condition {name: $name})<-[:STUDIES]-(t:Trial)
       WHERE ($phase = '' OR t.phase = $phase)
       OPTIONAL MATCH (t)-[:SPONSORED_BY]->(s:Sponsor)
       OPTIONAL MATCH (t)-[:TESTS]->(i:Intervention)
       WITH t, s, collect(DISTINCT i.name) AS ivs
       RETURN t.nct AS nct, t.title AS title, t.phase AS phase, t.status AS status,
              s.name AS sponsor, ivs AS interventions
       ORDER BY t.startYear DESC LIMIT 50`,
      params
    ),
  ]);

  const nodes = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  const addNode = (id: string, kind: NodeKind, label: string, sub?: string) => {
    if (!nodes.has(id)) nodes.set(id, { id, kind, label, sub });
  };
  addNode(`Condition:${name}`, "Condition", name);
  const trialIds = new Set<string>();
  for (const row of nb.rows) {
    const nct = String(row.trial);
    trialIds.add(nct);
    addNode(`Trial:${nct}`, "Trial", String(row.title ?? nct), nct);
    links.push({
      source: `Trial:${nct}`,
      target: `Condition:${name}`,
      type: "STUDIES",
    });
    if (row.rel && row.name) {
      const kind = String(row.kind) as NodeKind;
      const target = `${kind}:${String(row.name)}`;
      addNode(target, kind, String(row.name));
      links.push({ source: `Trial:${nct}`, target, type: String(row.rel) });
    }
  }
  // Deduplicate links (same trial–intervention pair can repeat across rows).
  const seen = new Set<string>();
  const uniqueLinks = links.filter((l) => {
    const key = `${l.source as string}|${l.type}|${l.target as string}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  renderGraph([...nodes.values()], uniqueLinks, `${name} — neighbourhood (${trialIds.size} trials)`);
  renderTrialTable(
    list.rows.map((r) => ({
      nct: String(r.nct),
      title: String(r.title ?? ""),
      phase: String(r.phase ?? ""),
      status: String(r.status ?? ""),
      sponsor: String(r.sponsor ?? ""),
      interventions: (r.interventions as string[]) ?? [],
    })),
    `Trials — ${name}${phase ? ` · ${phase}` : ""}`
  );
  showConditionDetail(name);
}

async function showConditionDetail(name: string): Promise<void> {
  const r = await query(
    `MATCH (c:Condition {name: $name})<-[:STUDIES]-(t:Trial)
     OPTIONAL MATCH (t)-[:TESTS]->(i:Intervention)
     WITH count(DISTINCT t) AS trials, collect(DISTINCT i.name) AS ivs
     RETURN trials, ivs`,
    { name }
  );
  const row = r.rows[0] ?? {};
  const ivs = ((row.ivs as string[]) ?? []).slice(0, 12);
  detailEl.innerHTML = `<h2>${escHtml(name)}</h2>
    <dl>
      <dt>Type</dt><dd>Condition</dd>
      <dt>Trials in this dataset</dt><dd>${fmt(row.trials)}</dd>
      <dt>Interventions tested</dt><dd>${ivs.length ? escHtml(ivs.join(", ")) + (ivs.length === 12 ? ", …" : "") : "—"}</dd>
    </dl>
    <p class="muted">Pick a trial in the graph or the table to see what it connects to — shared drugs and sponsors are how related trials are found.</p>`;
}

async function showTrial(nct: string): Promise<void> {
  const [detail, connected] = await Promise.all([
    query(
      `MATCH (t:Trial {nct: $nct})
       OPTIONAL MATCH (t)-[:STUDIES]->(c:Condition)
       OPTIONAL MATCH (t)-[:TESTS]->(i:Intervention)
       OPTIONAL MATCH (t)-[:SPONSORED_BY]->(s:Sponsor)
       OPTIONAL MATCH (t)-[:RUNS_IN]->(y:Country)
       RETURN t.nct AS nct, t.title AS title, t.phase AS phase, t.status AS status,
              t.enrollment AS enrollment, t.startYear AS startYear,
              collect(DISTINCT c.name) AS conditions,
              collect(DISTINCT i.name) AS interventions,
              s.name AS sponsor,
              collect(DISTINCT y.name) AS countries`,
      { nct }
    ),
    query(
      `MATCH (t:Trial {nct: $nct})-[:TESTS|SPONSORED_BY]->(x)<-[:TESTS|SPONSORED_BY]-(o:Trial)
       WHERE o.nct <> $nct
       WITH o, collect(DISTINCT x.name) AS shared
       RETURN o.nct AS nct, o.title AS title, shared, size(shared) AS n
       ORDER BY n DESC LIMIT 8`,
      { nct }
    ),
  ]);
  const d = detail.rows[0];
  if (!d) return;
  const interventions = ((d.interventions as string[]) ?? []).filter(Boolean);
  const conditions = ((d.conditions as string[]) ?? []).filter(Boolean);
  const countries = ((d.countries as string[]) ?? []).filter(Boolean);
  detailEl.innerHTML = `<h2>${escHtml(String(d.title ?? nct))}</h2>
    <dl>
      <dt>NCT ID</dt><dd>${escHtml(nct)} <span class="muted">(simulated ID — no registry record)</span></dd>
      <dt>Phase</dt><dd>${escHtml(String(d.phase ?? "—"))}</dd>
      <dt>Status</dt><dd>${escHtml(String(d.status ?? "—"))}</dd>
      <dt>Enrollment</dt><dd>${fmt(d.enrollment)}</dd>
      <dt>Started</dt><dd>${fmt(d.startYear)}</dd>
      <dt>Sponsor</dt><dd>${d.sponsor ? `<button type="button" class="linklike" data-sponsor="${escHtml(String(d.sponsor))}">${escHtml(String(d.sponsor))}</button>` : "—"}</dd>
      <dt>Conditions</dt><dd>${conditions.map((c) => `<button type="button" class="linklike" data-condition="${escHtml(c)}">${escHtml(c)}</button>`).join(", ") || "—"}</dd>
      <dt>Interventions</dt><dd>${interventions.map((i) => `<button type="button" class="linklike" data-intervention="${escHtml(i)}">${escHtml(i)}</button>`).join(", ") || "—"}</dd>
      <dt>Countries</dt><dd>${escHtml(countries.join(", ")) || "—"}</dd>
    </dl>
    <h3 style="margin:16px 0 4px;font-size:15px">Connected trials</h3>
    <p class="muted" style="margin:0 0 6px">Trials sharing a drug or a sponsor — found by one graph traversal.</p>
    ${
      connected.rows.length
        ? `<ul>${connected.rows
            .map(
              (r) => `<li>${trialLink(String(r.nct))} — ${escHtml(String(r.title ?? ""))}<br><span class="muted">shares: ${escHtml(((r.shared as string[]) ?? []).join(", "))}</span></li>`
            )
            .join("")}</ul>`
        : `<p class="muted">No other trial in this dataset shares a drug or sponsor with this one.</p>`
    }`;
  bindDetailLinks();
  await focusTrialGraph(nct, String(d.title ?? nct));
}

async function focusTrialGraph(nct: string, title: string): Promise<void> {
  const r = await query(
    `MATCH (t:Trial {nct: $nct})-[rel]-(x)
     RETURN type(rel) AS rel, labels(x)[0] AS kind, x.name AS name, x.title AS xtitle`,
    { nct }
  );
  const nodes = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  nodes.set(`Trial:${nct}`, { id: `Trial:${nct}`, kind: "Trial", label: title, sub: nct });
  for (const row of r.rows) {
    const kind = String(row.kind) as NodeKind;
    const name = String(row.name ?? row.xtitle ?? "");
    if (!name) continue;
    const id = kind === "Trial" ? `Trial:${name}` : `${kind}:${name}`;
    nodes.set(id, { id, kind, label: name });
    links.push({ source: `Trial:${nct}`, target: id, type: String(row.rel) });
  }
  renderGraph([...nodes.values()], links, `${nct} — 1-hop neighbourhood`);
}

async function showIntervention(name: string): Promise<void> {
  const r = await query(
    `MATCH (i:Intervention {name: $name})<-[:TESTS]-(t:Trial)-[:STUDIES]->(c:Condition)
     WITH t, collect(DISTINCT c.name) AS conds
     RETURN t.nct AS nct, t.title AS title, t.phase AS phase, t.status AS status, conds AS conditions
     ORDER BY t.startYear DESC LIMIT 30`,
    { name }
  );
  const rows = r.rows;
  const nodes = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  nodes.set(`Intervention:${name}`, { id: `Intervention:${name}`, kind: "Intervention", label: name });
  const tableRows: TrialRow[] = [];
  for (const row of rows) {
    const nct = String(row.nct);
    nodes.set(`Trial:${nct}`, { id: `Trial:${nct}`, kind: "Trial", label: String(row.title ?? nct), sub: nct });
    links.push({ source: `Trial:${nct}`, target: `Intervention:${name}`, type: "TESTS" });
    for (const c of (row.conditions as string[]) ?? []) {
      nodes.set(`Condition:${c}`, { id: `Condition:${c}`, kind: "Condition", label: c });
      links.push({ source: `Trial:${nct}`, target: `Condition:${c}`, type: "STUDIES" });
    }
    tableRows.push({ nct, title: String(row.title ?? ""), phase: String(row.phase ?? ""), status: String(row.status ?? ""), sponsor: "", interventions: [name] });
  }
  renderGraph([...nodes.values()], links, `${name} — tested in ${rows.length} trials`);
  renderTrialTable(tableRows, `Trials testing ${name}`);
  const diseaseCount = new Set(rows.flatMap((row) => (row.conditions as string[]) ?? [])).size;
  detailEl.innerHTML = `<h2>${escHtml(name)}</h2>
    <dl>
      <dt>Type</dt><dd>Intervention</dd>
      <dt>Trials testing it</dt><dd>${rows.length}</dd>
      <dt>Conditions it is tried for</dt><dd>${diseaseCount}</dd>
    </dl>
    <p class="muted">A drug tried for several diseases is a repurposing lead. Click a trial to see its full neighbourhood, or a condition chip to explore that disease.</p>`;
}

async function showSponsor(name: string): Promise<void> {
  const r = await query(
    `MATCH (s:Sponsor {name: $name})<-[:SPONSORED_BY]-(t:Trial)
     OPTIONAL MATCH (t)-[:TESTS]->(i:Intervention)
     WITH t, collect(DISTINCT i.name) AS ivs
     RETURN t.nct AS nct, t.title AS title, t.phase AS phase, t.status AS status, ivs AS interventions
     ORDER BY t.startYear DESC LIMIT 30`,
    { name }
  );
  const tableRows: TrialRow[] = r.rows.map((row) => ({
    nct: String(row.nct),
    title: String(row.title ?? ""),
    phase: String(row.phase ?? ""),
    status: String(row.status ?? ""),
    sponsor: name,
    interventions: (row.interventions as string[]) ?? [],
  }));
  renderTrialTable(tableRows, `Trials sponsored by ${name}`);
  const nodes = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  nodes.set(`Sponsor:${name}`, { id: `Sponsor:${name}`, kind: "Sponsor", label: name });
  for (const row of r.rows) {
    const nct = String(row.nct);
    nodes.set(`Trial:${nct}`, { id: `Trial:${nct}`, kind: "Trial", label: String(row.title ?? nct), sub: nct });
    links.push({ source: `Trial:${nct}`, target: `Sponsor:${name}`, type: "SPONSORED_BY" });
  }
  renderGraph([...nodes.values()], links, `${name} — sponsored trials`);
  detailEl.innerHTML = `<h2>${escHtml(name)}</h2>
    <dl>
      <dt>Type</dt><dd>Sponsor</dd>
      <dt>Trials in this dataset</dt><dd>${r.rows.length}</dd>
    </dl>
    <p class="muted">Click a trial to inspect it.</p>`;
}

function selectNode(n: GraphNode): void {
  if (n.kind === "Trial") void showTrial(n.sub ?? n.id.replace(/^Trial:/, ""));
  else if (n.kind === "Condition") void showCondition(n.label);
  else if (n.kind === "Intervention") void showIntervention(n.label);
  else if (n.kind === "Sponsor") void showSponsor(n.label);
}

function bindDetailLinks(): void {
  detailEl.querySelectorAll("[data-nct]").forEach((el) => {
    el.addEventListener("click", () => showTrial((el as HTMLElement).dataset.nct!));
  });
  detailEl.querySelectorAll("[data-condition]").forEach((el) => {
    el.addEventListener("click", () => showCondition((el as HTMLElement).dataset.condition!));
  });
  detailEl.querySelectorAll("[data-intervention]").forEach((el) => {
    el.addEventListener("click", () => showIntervention((el as HTMLElement).dataset.intervention!));
  });
  detailEl.querySelectorAll("[data-sponsor]").forEach((el) => {
    el.addEventListener("click", () => showSponsor((el as HTMLElement).dataset.sponsor!));
  });
}

/* ---------------------------------- search -------------------------------- */

let searchTimer: ReturnType<typeof setTimeout> | null = null;
searchInput.addEventListener("input", () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => void runSearch(searchInput.value.trim()), 250);
});
searchInput.addEventListener("blur", () => {
  setTimeout(() => {
    searchResultsEl.hidden = true;
  }, 200);
});

async function runSearch(q: string): Promise<void> {
  if (q.length < 2) {
    searchResultsEl.hidden = true;
    return;
  }
  const [trials, ivs, sponsors] = await Promise.all([
    query(
      `MATCH (t:Trial) WHERE toLower(t.title) CONTAINS toLower($q) OR t.nct = $q
       RETURN t.nct AS id, t.title AS label LIMIT 6`,
      { q }
    ),
    query(
      `MATCH (i:Intervention) WHERE toLower(i.name) CONTAINS toLower($q)
       RETURN i.name AS id, i.name AS label LIMIT 4`,
      { q }
    ),
    query(
      `MATCH (s:Sponsor) WHERE toLower(s.name) CONTAINS toLower($q)
       RETURN s.name AS id, s.name AS label LIMIT 4`,
      { q }
    ),
  ]);
  const items: { kind: string; id: string; label: string }[] = [
    ...trials.rows.map((r) => ({ kind: "Trial", id: String(r.id), label: String(r.label ?? "") })),
    ...ivs.rows.map((r) => ({ kind: "Drug", id: String(r.id), label: String(r.label ?? "") })),
    ...sponsors.rows.map((r) => ({ kind: "Sponsor", id: String(r.id), label: String(r.label ?? "") })),
  ];
  if (!items.length) {
    searchResultsEl.innerHTML = `<button type="button" disabled>No matches in this dataset.</button>`;
  } else {
    searchResultsEl.innerHTML = items
      .map(
        (it) => `<button type="button" data-kind="${it.kind}" data-id="${escHtml(it.id)}"><span class="kind">${it.kind}</span>${escHtml(it.label)}</button>`
      )
      .join("");
    searchResultsEl.querySelectorAll("button[data-kind]").forEach((el) => {
      el.addEventListener("click", () => {
        const kind = (el as HTMLElement).dataset.kind!;
        const id = (el as HTMLElement).dataset.id!;
        searchResultsEl.hidden = true;
        searchInput.value = "";
        if (kind === "Trial") void showTrial(id);
        else if (kind === "Drug") void showIntervention(id);
        else void showSponsor(id);
      });
    });
  }
  searchResultsEl.hidden = false;
}

/* ------------------------------- cypher console ---------------------------- */

const EXAMPLES: { label: string; cypher: string }[] = [
  {
    label: "Most-tested interventions",
    cypher: "MATCH (t:Trial)-[:TESTS]->(i:Intervention) RETURN i.name AS intervention, count(t) AS trials ORDER BY trials DESC LIMIT 10",
  },
  {
    label: "Top sponsors",
    cypher: "MATCH (s:Sponsor)<-[:SPONSORED_BY]-(t:Trial) RETURN s.name AS sponsor, s.class AS class, count(t) AS trials ORDER BY trials DESC LIMIT 10",
  },
  {
    label: "Drugs tried across diseases",
    cypher: "MATCH (i:Intervention)<-[:TESTS]-(t:Trial)-[:STUDIES]->(c:Condition) RETURN i.name AS intervention, count(DISTINCT c) AS diseases, collect(DISTINCT c.name) AS disease_list ORDER BY diseases DESC LIMIT 10",
  },
  {
    label: "Trials by phase",
    cypher: "MATCH (t:Trial) RETURN t.phase AS phase, count(t) AS trials ORDER BY trials DESC",
  },
  {
    label: "Trial pairs sharing drugs",
    cypher: "MATCH (a:Trial)-[:TESTS]->(i:Intervention)<-[:TESTS]-(b:Trial) WHERE a.nct < b.nct RETURN a.nct AS trial_a, b.nct AS trial_b, collect(i.name) AS shared_interventions ORDER BY size(shared_interventions) DESC LIMIT 10",
  },
];

const examplesEl = document.getElementById("examples") as HTMLDivElement;
for (const ex of EXAMPLES) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = ex.label;
  btn.addEventListener("click", () => {
    cypherInput.value = ex.cypher;
    void runCypher();
  });
  examplesEl.appendChild(btn);
}

async function runCypher(): Promise<void> {
  const statement = cypherInput.value.trim();
  if (!statement) return;
  runBtn.disabled = true;
  cypherMeta.textContent = "Running…";
  try {
    const result: WireResult = await query(statement);
    cypherHead.innerHTML = `<tr>${result.columns.map((c) => `<th>${escHtml(c)}</th>`).join("")}</tr>`;
    cypherRows.innerHTML = result.rows
      .map(
        (row) =>
          `<tr>${result.columns.map((c) => `<td>${escHtml(fmt(row[c]))}</td>`).join("")}</tr>`
      )
      .join("");
    cypherMeta.textContent = `${result.rows.length} row(s)${result.elapsed_ms !== undefined ? ` · ${result.elapsed_ms} ms` : ""}`;
  } catch (err) {
    cypherHead.innerHTML = "";
    cypherRows.innerHTML = `<tr><td style="color:#b91c1c">${escHtml(err instanceof Error ? err.message : String(err))}</td></tr>`;
    cypherMeta.textContent = "Error";
  } finally {
    runBtn.disabled = false;
  }
}
runBtn.addEventListener("click", () => void runCypher());

phaseFilter.addEventListener("change", () => {
  currentPhase = phaseFilter.value;
  void showCondition(currentCondition);
});

/* ----------------------------------- init --------------------------------- */

function renderChips(): void {
  const wrap = document.getElementById("condition-chips") as HTMLDivElement;
  for (const name of CONDITIONS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.dataset.condition = name;
    btn.textContent = name;
    btn.addEventListener("click", () => void showCondition(name));
    wrap.appendChild(btn);
  }
}

function renderLegend(): void {
  const legend = document.getElementById("legend") as HTMLDivElement;
  legend.innerHTML = (Object.keys(KIND_COLORS) as NodeKind[])
    .map((k) => `<span style="--c:${KIND_COLORS[k]}">${k}</span>`)
    .join("");
}

async function init(): Promise<void> {
  renderChips();
  renderLegend();
  try {
    setStatus("Loading graph engine (WebAssembly)…");
    const t0 = performance.now();
    await loadEngine();
    setStatus("Seeding the graph with 400 simulated trials…");
    const script = buildSeedScript(trialsData as never);
    const t1 = performance.now();
    await executeScript(script);
    const t2 = performance.now();
    const [trials, conditions, interventions, sponsors] = await Promise.all([
      query("MATCH (t:Trial) RETURN count(t) AS n"),
      query("MATCH (c:Condition) RETURN count(c) AS n"),
      query("MATCH (i:Intervention) RETURN count(i) AS n"),
      query("MATCH (s:Sponsor) RETURN count(s) AS n"),
    ]);
    const counts = {
      trials: Number(trials.rows[0]?.n ?? 0),
      conditions: Number(conditions.rows[0]?.n ?? 0),
      interventions: Number(interventions.rows[0]?.n ?? 0),
      sponsors: Number(sponsors.rows[0]?.n ?? 0),
    };
    if (counts.trials !== 400) throw new Error(`Seed check failed: ${counts.trials} trials loaded, expected 400`);
    (document.getElementById("stat-trials") as HTMLElement).textContent = String(counts.trials);
    (document.getElementById("stat-conditions") as HTMLElement).textContent = String(counts.conditions);
    (document.getElementById("stat-interventions") as HTMLElement).textContent = String(counts.interventions);
    (document.getElementById("stat-sponsors") as HTMLElement).textContent = String(counts.sponsors);
    setStatus(
      `Graph ready — ${counts.trials} trials, ${counts.conditions} conditions, ${counts.interventions} interventions, ${counts.sponsors} sponsors loaded in ${((t2 - t1) / 1000).toFixed(1)}s. Every number on this page is a live Cypher query against the embedded Relate database.`,
      "ok"
    );
    console.info(`Relate engine load: ${((t1 - t0) / 1000).toFixed(1)}s; seed: ${((t2 - t1) / 1000).toFixed(1)}s`);
    await showCondition(currentCondition);
    await runCypher();
  } catch (err) {
    setStatus(`Failed to start the graph: ${err instanceof Error ? err.message : String(err)}`, "err");
    console.error(err);
  }
}

void init();
