import init, { RelateDb } from "@relate/relate-wasm";
import wasmUrl from "@relate/relate-wasm/relate_bg.wasm?url";

export interface WireResult {
  columns: string[];
  rows: Record<string, unknown>[];
  stats?: Record<string, unknown>;
  error: string | null;
  elapsed_ms?: number;
}

let db: RelateDb | null = null;
let wasmReady: Promise<void> | null = null;

/** Load the WASM engine once (dynamic so the 7 MB blob stays out of the first paint). */
export function loadEngine(): Promise<void> {
  wasmReady ??= init(wasmUrl).then(() => {
    db = new RelateDb();
  });
  return wasmReady;
}

/**
 * Relate's generated glue guards mutable exports with a RefCell, so calls
 * must run one at a time. Chain everything onto a tail promise (see the
 * Neo4j GraphAcademy WASM guide); a failure must not block later calls.
 */
let tail: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task, task);
  tail = run.catch(() => undefined);
  return run;
}

function parseEnvelope(wireJson: string): WireResult {
  const parsed = JSON.parse(wireJson) as WireResult;
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

/** Run one Cypher statement. Params are sent as a JSON string. */
export function query(
  cypher: string,
  params: Record<string, unknown> | null = null
): Promise<WireResult> {
  return enqueue(async () => {
    if (!db) throw new Error("Database not initialised");
    return parseEnvelope(
      db.execute(cypher, params ? JSON.stringify(params) : null)
    );
  });
}

/** Run a multi-statement script; returns one envelope per statement. */
export function executeScript(script: string): Promise<WireResult[]> {
  return enqueue(async () => {
    if (!db) throw new Error("Database not initialised");
    return db.executeScript(script).map((wireJson) => {
      const parsed = JSON.parse(wireJson) as WireResult;
      if (parsed.error) throw new Error(parsed.error);
      return parsed;
    });
  });
}
