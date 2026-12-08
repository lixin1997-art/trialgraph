#!/usr/bin/env python3
"""Generate fully synthetic mock trial data for TrialGraph.

Every trial, sponsor, intervention, and NCT ID in the output is invented.
No real trials, drug names, or institutions appear. Run from the repo root:

    python3 scripts/generate_mock_data.py

Writes src/data/trials.json (same schema as the previous real-data file).
Deterministic: fixed seed, so re-runs reproduce the same dataset.
"""

import json
import random
from pathlib import Path

RANDOM_SEED = 20261207
rng = random.Random(RANDOM_SEED)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "data" / "trials.json"

SEED_CONDITIONS = [
    "Type 2 Diabetes",
    "Prostate Cancer",
    "Breast Cancer",
    "Asthma",
    "Alzheimer Disease",
    "Chronic Kidney Disease",
    "Rheumatoid Arthritis",
    "Non-Small Cell Lung Cancer",
]

# Extra condition labels per seed condition (disease categories only).
RELATED = {
    "Type 2 Diabetes": [
        "Insulin Resistance",
        "Diabetic Neuropathy",
        "Obesity",
        "Hypertension",
        "Metabolic Syndrome",
    ],
    "Prostate Cancer": [
        "Metastatic Prostate Cancer",
        "Castration-Resistant Prostate Cancer",
        "Benign Prostatic Hyperplasia",
        "Bone Metastases",
    ],
    "Breast Cancer": [
        "Metastatic Breast Cancer",
        "HER2-Positive Breast Cancer",
        "Triple-Negative Breast Cancer",
        "Ductal Carcinoma in Situ",
    ],
    "Asthma": [
        "Allergic Asthma",
        "Severe Asthma",
        "COPD",
        "Allergic Rhinitis",
        "Exercise-Induced Bronchospasm",
    ],
    "Alzheimer Disease": [
        "Mild Cognitive Impairment",
        "Dementia",
        "Cognitive Decline",
        "Vascular Dementia",
    ],
    "Chronic Kidney Disease": [
        "Kidney Failure",
        "Proteinuria",
        "Diabetic Kidney Disease",
        "Anemia of Chronic Disease",
    ],
    "Rheumatoid Arthritis": [
        "Joint Inflammation",
        "Osteoarthritis",
        "Psoriatic Arthritis",
        "Chronic Pain",
    ],
    "Non-Small Cell Lung Cancer": [
        "Lung Adenocarcinoma",
        "Squamous Cell Lung Cancer",
        "Pleural Effusion",
        "Brain Metastases",
    ],
}

# Generic labels shared across several seed conditions (creates cross-links).
SHARED_GENERIC = ["Hypertension", "Obesity", "Chronic Pain", "Fatigue", "Anemia"]

# --- Invented drug names (fictional stems; no real drug names) ---
DRUGS = [
    "Zorvanta", "Calyptin", "Trevantix", "Oslavira", "Pendralin", "Quovantel",
    "Rilzovar", "Sentrival", "Talmorex", "Ulvantia", "Vexalor", "Wendralin",
    "Xalvanta", "Yondrel", "Zentravil", "Alvorin", "Bretaxel", "Corvanta",
    "Dralvudine", "Esparvin", "Felzatin", "Golvamir", "Hestravil", "Ivoratin",
    "Jalventin", "Kelvoran", "Lumivent", "Morzalin", "Nalvorin", "Oprelvir",
    "Polvatin", "Quelvax", "Rovantix", "Selvatin", "Trazolin", "Ulverin",
    "Xentavir", "Zolpivir", "Brivaltan", "Delvorin", "Emzarel", "Forvanta",
    "Glintavir", "Helvoran", "Inzavrel", "Jovantix", "Kavrelin", "Lorvanta",
    "Mevralin", "Norvaxel", "Olvandra", "Pevrantin", "Quilvoran", "Ravintel",
    "Sevralin", "Tavrintol", "Uvrelia", "Vontarel", "Welvanta", "Xanvrel",
    "Yulvantin", "Zevralin", "Ostarvex", "Crenvax",
]

# Drugs deliberately reused across 2-3 seed conditions (drug-repurposing view).
CROSS_DISEASE_DRUGS = [
    ("Zorvanta", ["Type 2 Diabetes", "Chronic Kidney Disease"]),
    ("Calyptin", ["Breast Cancer", "Non-Small Cell Lung Cancer"]),
    ("Trevantix", ["Rheumatoid Arthritis", "Asthma"]),
    ("Oslavira", ["Alzheimer Disease", "Type 2 Diabetes"]),
    ("Pendralin", ["Prostate Cancer", "Breast Cancer"]),
    ("Quovantel", ["Asthma", "Rheumatoid Arthritis"]),
    ("Rilzovar", ["Non-Small Cell Lung Cancer", "Breast Cancer", "Prostate Cancer"]),
    ("Sentrival", ["Chronic Kidney Disease", "Type 2 Diabetes"]),
    ("Talmorex", ["Alzheimer Disease", "Chronic Kidney Disease"]),
    ("Ulvantia", ["Prostate Cancer", "Non-Small Cell Lung Cancer"]),
    ("Vexalor", ["Breast Cancer", "Rheumatoid Arthritis"]),
    ("Wendralin", ["Asthma", "Non-Small Cell Lung Cancer"]),
]

# Non-drug interventions: (name, type)
NON_DRUG = [
    ("Placebo (simulated)", "OTHER"),
    ("Mock behavioral coaching program", "BEHAVIORAL"),
    ("Simulated device therapy", "DEVICE"),
    ("Mock dietary guidance program", "DIETARY_SUPPLEMENT"),
    ("Simulated physiotherapy protocol", "PROCEDURE"),
    ("Mock imaging assessment", "DIAGNOSTIC_TEST"),
    ("Simulated infusion procedure", "PROCEDURE"),
    ("Mock educational workshop", "BEHAVIORAL"),
    ("Simulated cell therapy", "BIOLOGICAL"),
    ("Mock radiation protocol", "RADIATION"),
    ("Simulated gene panel test", "GENETIC"),
    ("Mock combination care program", "COMBINATION_PRODUCT"),
]

# --- Invented sponsors: (name, class) ---
SPONSORS = [
    ("Auralis Therapeutics", "INDUSTRY"),
    ("Brighthollow Pharma", "INDUSTRY"),
    ("Cinderford Bio", "INDUSTRY"),
    ("Emberline Health", "INDUSTRY"),
    ("Falkirk Biosciences", "INDUSTRY"),
    ("Glaciermere Pharma", "INDUSTRY"),
    ("Ironvale Therapeutics", "INDUSTRY"),
    ("Juniperfield Health", "INDUSTRY"),
    ("Kestrel Point Bio", "INDUSTRY"),
    ("Moonvale Therapeutics", "INDUSTRY"),
    ("Quartzline Pharma", "INDUSTRY"),
    ("Silvermere Therapeutics", "INDUSTRY"),
    ("Umbra Vale Bio", "INDUSTRY"),
    ("Violetfield Pharma", "INDUSTRY"),
    ("Zenith Vale Therapeutics", "INDUSTRY"),
    ("Cobalt Ridge Bio", "INDUSTRY"),
    ("Ravenwood Medical", "INDUSTRY"),
    ("Timberline Health", "INDUSTRY"),
    ("Oakhaven Clinical", "INDUSTRY"),
    ("Pinecrest Bio", "INDUSTRY"),
    ("Solace Pharma", "INDUSTRY"),
    ("Dunemere Medical Institute", "OTHER"),
    ("Holloway Ridge Institute", "OTHER"),
    ("Northfield Vale Research", "OTHER"),
    ("Yellowfield Institute", "OTHER"),
    ("Lumenfield Research Institute", "OTHER"),
    ("Westmere Research Group", "OTHER"),
    ("Lakeside Meridian Institute", "OTHER"),
    ("Beaconmere Clinical Group", "OTHER"),
    ("Starfield Vale Institute", "OTHER"),
    ("Copperfield Medical Research", "OTHER"),
    ("Willowmere Health Institute", "OTHER"),
    ("Foxglove Research Centre", "OTHER"),
    ("Marlowe Institute of Health", "OTHER"),
    ("Ashford Vale Clinical Group", "OTHER"),
    ("Briarwood Medical Institute", "OTHER"),
    ("Cedarvale Research Foundation", "OTHER"),
    ("Elmsworth Clinical Institute", "OTHER"),
    ("Fern Hollow Research", "OTHER"),
    ("Granite Vale Medical", "OTHER"),
    ("Harborlight Institute", "OTHER"),
    ("Ivybridge Health Research", "OTHER"),
    ("Maplewood Vale Institute", "OTHER"),
    ("Stonebridge Clinical Research", "OTHER"),
]

COUNTRIES = [
    "United States", "Canada", "United Kingdom", "Germany", "France",
    "Japan", "Australia", "Brazil", "India", "China", "Spain", "Italy",
    "Netherlands", "Sweden", "South Korea", "Poland", "Turkey", "Mexico",
    "Argentina", "South Africa", "Belgium", "Denmark", "Norway", "Finland",
    "Switzerland", "Austria", "Portugal", "Greece", "Ireland", "New Zealand",
    "Singapore", "Thailand", "Malaysia", "Chile", "Colombia", "Peru",
    "Egypt", "Israel", "Saudi Arabia", "Czechia", "Hungary",
]

STATUSES = [
    ("Completed", 204), ("Unknown", 57), ("Recruiting", 53),
    ("Terminated", 35), ("Active", 21), ("Not yet recruiting", 16),
    ("Withdrawn", 12), ("By invitation", 2),
]
PHASES = [
    ("Not Applicable", 185), ("Phase 2", 62), ("Phase 3", 45),
    ("Phase 1", 44), ("Phase 4", 37), ("Phase 1 / Phase 2", 18),
    ("Phase 2 / Phase 3", 5), ("Early Phase 1", 4),
]
N_INTERVENTIONS = [(0, 34), (1, 171), (2, 115), (3, 33), (4, 20), (5, 11), (6, 16)]
N_CONDITIONS = [(1, 96), (2, 177), (3, 55), (4, 72)]
N_COUNTRIES = [(0, 42), (1, 305), (2, 12), (3, 5), (4, 8), (5, 28)]

TITLE_TEMPLATES = [
    "Mock Study of {drug} in Adults With {cond} (Simulated Example)",
    "Simulated Trial of {drug} Versus Placebo in {cond} (Simulated Example)",
    "Mock Evaluation of {drug} for {cond} (Simulated Example)",
    "Simulated Study of {drug} and Standard Care in {cond} (Simulated Example)",
    "Mock Trial of {drug} in Patients With {cond} (Simulated Example)",
    "Simulated Trial of {drug} in Older Adults With {cond} (Simulated Example)",
    "Mock Study of {drug} in Adults Living With {cond} (Simulated Example)",
]


def weighted_pick(pairs):
    items, weights = zip(*pairs)
    return rng.choices(items, weights=weights, k=1)[0]


def main():
    # Assign each drug to the seed conditions it may appear in.
    drug_conditions: dict[str, list[str]] = {}
    for drug, conds in CROSS_DISEASE_DRUGS:
        drug_conditions[drug] = conds
    remaining = [d for d in DRUGS if d not in drug_conditions]
    rng.shuffle(remaining)
    # Spread remaining drugs across conditions (each drug: 1 condition, a
    # few get a second one so the cross-disease view stays interesting).
    per_condition: dict[str, list[str]] = {c: [] for c in SEED_CONDITIONS}
    for drug, conds in drug_conditions.items():
        for c in conds:
            per_condition[c].append(drug)
    idx = 0
    for drug in remaining:
        c = SEED_CONDITIONS[idx % len(SEED_CONDITIONS)]
        per_condition[c].append(drug)
        drug_conditions[drug] = [c]
        idx += 1
    # A few single-condition drugs also appear in a second condition.
    extra = rng.sample(remaining, 8)
    for drug in extra:
        others = [c for c in SEED_CONDITIONS if c not in drug_conditions[drug]]
        c2 = rng.choice(others)
        drug_conditions[drug].append(c2)
        per_condition[c2].append(drug)

    trials = []
    n = 0
    for seed in SEED_CONDITIONS:
        for _ in range(50):
            n += 1
            nct = f"NCTMOCK{n:04d}"
            n_iv = weighted_pick(N_INTERVENTIONS)
            # Interventions: mostly drugs available for this condition,
            # with ~20% of slots filled by non-drug items for variety.
            ivs = []
            pool = per_condition[seed]
            n_drug_slots = sum(1 for _ in range(n_iv) if rng.random() < 0.8)
            chosen_drugs = rng.sample(pool, k=min(len(pool), n_drug_slots)) if n_drug_slots else []
            for drug in chosen_drugs:
                ivs.append({"name": drug, "type": "DRUG"})
            for _ in range(n_iv - len(ivs)):
                name, typ = rng.choice(NON_DRUG)
                if all(i["name"] != name for i in ivs):
                    ivs.append({"name": name, "type": typ})
            rng.shuffle(ivs)
            sponsor, sponsor_class = rng.choice(SPONSORS)
            drug_for_title = next(
                (i["name"] for i in ivs if i["type"] == "DRUG"),
                (ivs[0]["name"] if ivs else None),
            )
            if not ivs:
                # No intervention at all: observational-style title.
                title = (
                    f"Mock Observational Study by {sponsor} in {seed} "
                    "(Simulated Example)"
                )
            elif drug_for_title in [i["name"] for i in ivs if i["type"] == "DRUG"]:
                title = rng.choice(TITLE_TEMPLATES).format(
                    drug=drug_for_title, cond=seed
                )
            else:
                # Non-drug-led trial: plain template, no "versus placebo".
                title = (
                    f"Mock Study of {drug_for_title} in {seed} "
                    "(Simulated Example)"
                )
            n_cond = weighted_pick(N_CONDITIONS)
            extra_conds = list(RELATED[seed])
            rng.shuffle(extra_conds)
            conds = [seed]
            for c in extra_conds:
                if len(conds) >= n_cond:
                    break
                conds.append(c)
            while len(conds) < n_cond:
                g = rng.choice(SHARED_GENERIC)
                if g not in conds:
                    conds.append(g)
            n_ctry = weighted_pick(N_COUNTRIES)
            countries = rng.sample(COUNTRIES, k=min(n_ctry, len(COUNTRIES)))
            enrollment = None if n in (137, 258, 391) else rng.choice(
                [rng.randint(5, 120), rng.randint(120, 600), rng.randint(600, 3000),
                 rng.randint(3000, 5200)]
            )
            start_year = None if n in (88, 301) else str(rng.randint(2015, 2026))
            trials.append({
                "nct": nct,
                "title": title,
                "status": weighted_pick(STATUSES),
                "phase": weighted_pick(PHASES),
                "sponsor": sponsor,
                "sponsorClass": sponsor_class,
                "interventions": ivs,
                "conditions": conds,
                "seedCondition": seed,
                "countries": countries,
                "enrollment": enrollment,
                "startYear": start_year,
            })

    data = {
        "meta": {
            "source": "Synthetic mock data (generated locally; no real trials)",
            "generated": "2026-12-07",
            "conditions": SEED_CONDITIONS,
            "count": len(trials),
            "note": (
                "All trials, sponsors, interventions and NCT IDs are fictional "
                "and were generated for demonstration purposes. NCT IDs use the "
                "NCTMOCK prefix and do not correspond to any registry record."
            ),
        },
        "trials": trials,
    }
    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Summary for the operator.
    sponsors = {t["sponsor"] for t in trials}
    iv_names = {i["name"] for t in trials for i in t["interventions"]}
    cond_names = {c for t in trials for c in t["conditions"]}
    cross = {}
    for t in trials:
        for i in t["interventions"]:
            if i["type"] == "DRUG":
                cross.setdefault(i["name"], set()).add(t["seedCondition"])
    multi = {d: s for d, s in cross.items() if len(s) > 1}
    print(f"trials: {len(trials)}")
    print(f"per condition: {{ {', '.join(f'{c}: {sum(1 for t in trials if t['seedCondition']==c)}' for c in SEED_CONDITIONS)} }}")
    print(f"unique sponsors: {len(sponsors)}")
    print(f"unique interventions: {len(iv_names)}")
    print(f"unique conditions: {len(cond_names)}")
    print(f"drugs in >1 condition: {len(multi)} -> {sorted(multi)[:8]}...")
    print(f"total MERGE-ish seed lines: {sum(2 + 2*len(set(t['conditions'])) + 2*len(t['interventions']) + 2*len(t['countries']) for t in trials)}")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
