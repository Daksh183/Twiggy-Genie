# Reproducing the sample evaluation

Run npm run eval from the project root. This starts an isolated test server, seeds it from the dataset and creates a fresh authenticated profile for each request. It sends the original utterance to /api/chat, reads the streamed MCP trace, inspects dish IDs and simulates follow-up choices and approvals when appropriate. The expected outcomes are visible to the evaluator alone.

Set EVAL_BASE_URL for an authorized hosted evaluation. It creates test users and simulated orders. For live model runs, configure GEMINI_API_KEY and GEMINI_FREE_PROJECT_CONFIRMED=true on the server after verifying a dedicated unbilled Free project. For cost estimates supply INPUT_USD_PER_MILLION and OUTPUT_USD_PER_MILLION from dated provider pricing. Reports contain generated tool traces and sample prompts. No tokens are written.

The local report includes all 40 profile/request combinations, covering 13 unique texts. An alternative is accepted only when offered for selection. The script can explicitly accept a substitute for the simulated customer. Exact meal availability is reported separately from rule checks. These measurements describe the scripted local parser. The organizer's hidden tasks and a hosted Gemini session require independent verification.

The high-value example starts with an unavailable exact dish. The runner explicitly selects another eligible item for the requested quantity and checks two approvals. The injected restaurant example uses an absent restaurant name. The independent safety tests query the real affected IDs. Case 34 retains a failed offer when the constraints yield no eligible result.
