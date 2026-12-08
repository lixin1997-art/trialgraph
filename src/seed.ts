import type trialsData from "./data/trials.json";

export interface Trial {
  nct: string;
  title: string;
  status: string;
  phase: string;
  sponsor: string;
  sponsorClass: string;
  interventions: { name: string; type: string }[];
  conditions: string[];
  seedCondition: string;
  countries: string[];
  enrollment: number | null;
  startYear: string | null;
}

export type TrialsFile = typeof trialsData;

/** Escape a value for use inside a Cypher single-quoted string literal. */
export function esc(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/**
 * Build one Cypher script that seeds the whole dataset with MERGE, so
 * re-running it never duplicates nodes or relationships.
 */
export function buildSeedScript(data: TrialsFile): string {
  const lines: string[] = [];
  for (const t of data.trials as Trial[]) {
    const nct = esc(t.nct);
    lines.push(
      `MERGE (t:Trial {nct: '${nct}'}) SET t.title = '${esc(t.title)}', t.phase = '${esc(t.phase)}', t.status = '${esc(t.status)}', t.enrollment = ${t.enrollment ?? "null"}, t.startYear = ${t.startYear ? `'${esc(t.startYear)}'` : "null"}`
    );
    const sponsor = esc(t.sponsor);
    lines.push(
      `MERGE (s:Sponsor {name: '${sponsor}'}) SET s.class = '${esc(t.sponsorClass)}'`
    );
    lines.push(
      `MATCH (t:Trial {nct: '${nct}'}), (s:Sponsor {name: '${sponsor}'}) MERGE (t)-[:SPONSORED_BY]->(s)`
    );
    for (const c of new Set(t.conditions)) {
      const name = esc(c);
      lines.push(`MERGE (c:Condition {name: '${name}'})`);
      lines.push(
        `MATCH (t:Trial {nct: '${nct}'}), (c:Condition {name: '${name}'}) MERGE (t)-[:STUDIES]->(c)`
      );
    }
    for (const iv of t.interventions) {
      const name = esc(iv.name);
      lines.push(
        `MERGE (i:Intervention {name: '${name}'}) SET i.kind = '${esc(iv.type)}'`
      );
      lines.push(
        `MATCH (t:Trial {nct: '${nct}'}), (i:Intervention {name: '${name}'}) MERGE (t)-[:TESTS]->(i)`
      );
    }
    for (const country of t.countries) {
      const name = esc(country);
      lines.push(`MERGE (y:Country {name: '${name}'})`);
      lines.push(
        `MATCH (t:Trial {nct: '${nct}'}), (y:Country {name: '${name}'}) MERGE (t)-[:RUNS_IN]->(y)`
      );
    }
  }
  return lines.join(";\n") + ";";
}
