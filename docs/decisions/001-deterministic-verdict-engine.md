# DDR-001: Deterministic Verdict Engine Separate from LLM Scorers

- **Title:** Keep verdict computation in deterministic Python (M11) instead of an LLM
- **Status:** Accepted
- **Context:** Idea-validation frameworks define dimensions without a fixed formula, and LLM judges exhibit score drift and non-repeatability when asked to output final go/no-go decisions directly.
- **Options:** (1) Single LLM outputs scores and verdict, (2) LLM outputs scores and deterministic code computes verdict + sensitivity, (3) Rule-based scoring without LLMs.
- **Decision:** Option 2 — LLMs (M9/M10) produce evidence-backed dimension scores under versioned rubrics, and deterministic code (M11) applies hard gates, weighted sums, thresholds, and sensitivity analysis.
- **Why:** Guarantees repeatability (`same input -> same output`), enables 100% unit-test coverage of gates/thresholds/what-if, and prevents an LLM from overriding feasibility or evidence gates.
- **Cost:** Requires maintaining versioned rubrics, ConfigMap thresholds, and a separate M11 microservice.
- **AI use:** Drafted from project specification; parameters and edge cases verified against Section 5 of `Project.pdf`.
