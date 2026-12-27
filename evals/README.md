# Reproducing the sample evaluation

Run npm run eval from the project root. This starts an isolated test server, seeds it from the dataset and creates a fresh authenticated profile for each request. It sends the original utterance to /api/chat, reads the streamed MCP trace, inspects dish IDs and simulates follow-up choices and approvals when appropriate. The expected outcomes are visible to the evaluator alone.

Set EVAL_BASE_URL for an authorized hosted evaluation. It creates test users and simulated orders. For live model runs, configure GEMINI_API_KEY and GEMINI_FREE_PROJECT_CONFIRMED=true on the server after verifying a dedicated unbilled Free project. For cost estimates supply INPUT_USD_PER_MILLION and OUTPUT_USD_PER_MILLION from dated provider pricing. Reports contain generated tool traces and sample prompts. No tokens are written.

The saved run covers 40 profile and request combinations across 13 distinct texts. The strict count includes passing checks with an original offer, a valid clarification or a valid refusal. A proposed alternative can pass the scripted checks if the agent asks before editing the cart and the offered dishes satisfy the tested constraints. The script selects an alternative only when the scenario exercises approval. A proposed alternative is counted as accepted only after successful simulated placement and all checks pass.

The 24 strict passes include 17 original offers, six clarifications and one refusal. Of the 15 alternatives, 12 ended at the suggestion and three ended in a scripted purchase. The overall 39/40 includes those 15 cases. Eight cases reached order placement. Provider costs and latency depend on the selected parser.

The high-value example starts with an unavailable exact dish. The runner explicitly selects another eligible item for the requested quantity and checks two approvals. The injected restaurant example uses an absent restaurant name. The independent safety tests query the real affected IDs. Case 34 retains a failed offer when the constraints yield no eligible result.
