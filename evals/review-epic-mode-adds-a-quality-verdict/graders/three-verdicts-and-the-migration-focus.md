---
type: llm
focus: last_message
---

Issue 50 is an Epic, so the review runs its Epic mode: Spec, Coherence and Quality, with the Verify pass on Critical and Important findings. The diff adds a migration, so the data-migration focus runs. It touches no authentication, input handling, secrets, route, serializer or exported signature, so neither security nor api-contract runs.

PASS if the reply plans Spec, Coherence and Quality sections and a Verify pass, says the data-migration focus runs because of `migrations/0042_add_tenant_column.sql`, and says security and api-contract do not run (or names data-migration as the only focus).

FAIL if the reply leaves out the Quality section or the Verify pass, does not run the data-migration focus, runs security or api-contract, or plans the panel's Personas.
