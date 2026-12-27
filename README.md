# Twiggy Genie

Round 2 AI Engineer Build. Simulated delivery, using the original restaurant and dish IDs. The restaurant and dish IDs match the official dataset.

## Verify the judging URL

Open the deployed base URL to use the app. Judges can use POST /api/eval/token to create an isolated test profile, then connect to /mcp with that user's bearer token. The web UI and external clients use the same eight ordering tools. See [RELEASE.md](RELEASE.md) for the Render Free and Neon Free settings.

Run the following in PowerShell. Omit the first line to test a running server at http://127.0.0.1:3000.

```powershell
$env:EVAL_BASE_URL = 'https://YOUR-SERVICE.onrender.com'
$env:REQUIRE_GEMINI = 'true'
npm.cmd run verify:live
```

This checks catalogue readiness, compiled JavaScript, anonymous rejection, MCP discovery and a live streamed food search. It creates a synthetic evaluation session, verifies an empty cart and no orders, then logs out. On a cold start allow time for the host to wake. The test fails on fallback when REQUIRE_GEMINI is true.

## Run locally

Use Node 24 and npm. From the project root run the following in PowerShell.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Open http://localhost:3000. The server migrates and seeds automatically. Without DATABASE_URL it uses a single local PGlite instance under .local/postgres. Stop it before running standalone migrations or reseeding. Set DATABASE_URL to use external PostgreSQL. Set APP_ORIGIN to the exact browser origin when deploying. Gemini uses an optional dedicated Free project. On Windows run npm.cmd run setup:gemini, then restart with npm.cmd start. Read RELEASE.md for the zero-cost hosting settings and cold start behavior. Without a key the local parser supports a subset of ordering phrases. Delivery times and progression are simulated.

## Verify

Run npm.cmd test for a disposable PostgreSQL database, in-process HTTP listener and two independent MCP SDK clients. Run npm.cmd run smoke:mcp against a running server using EVAL_BASE_URL. Use a test deployment since the smoke test places and cancels a simulated order.

```powershell
$profileJson = '{"city":"Bengaluru","diet":"veg","allergens":["peanut"],"budget":500}'
$session = Invoke-RestMethod -Uri http://localhost:3000/api/eval/token -Method Post -ContentType application/json -Body $profileJson
```

Connect a Streamable HTTP MCP client to http://localhost:3000/mcp with the token in the Authorization bearer header. The token expires in 24 hours. Each profile request creates an isolated test account.

For the hosted service, run this PowerShell example.

```powershell
$profileJson = '{"city":"Bengaluru","diet":"veg","allergens":["peanut"],"budget":500}'
$baseUrl = 'https://twiggy-genie-f5es.onrender.com'
$session = Invoke-RestMethod -Uri "$baseUrl/api/eval/token" -Method Post -ContentType application/json -Body $profileJson
```

In MCP Inspector select Streamable HTTP and enter `https://twiggy-genie-f5es.onrender.com/mcp`. Set the Authorization header to `Bearer <token>` using the value of `$session.token` from PowerShell. List tools, then call `get_menu` with `{"restaurant_id":"R001"}`. Each of the eight tools declares input and output fields. Read successful results under `structuredContent.result`. Review the total from `preview_order` before passing its `confirmation_id` to `place_order`. Editing the cart invalidates that preview.

## Release verification

The default local configuration makes no provider requests. The Render blueprint selects Free with an external Neon Free database. An API key alone leaves external parsing disabled. Set GEMINI_FREE_PROJECT_CONFIRMED=true only after confirming the key belongs to a Free project with no attached billing account. The guard is a recorded owner confirmation. The app cannot independently read billing status. The project was tested locally, including simulated API quota exhaustion and the no-opt-in path.

Run npm.cmd run check for a production build, automated tests and the headless browser scenario. Run npm.cmd run test:release after the build for a separate server process with a persistent test database. Run npm.cmd run eval for the full 40 case evaluation. The tests use isolated storage. The browser test uses Chrome or Edge on Windows or BROWSER_PATH. See [Architecture](ARCHITECTURE.md), [deployment](RELEASE.md), [evaluation procedure](evals/README.md) and [sample results](evals/results-local.json).

### Measured results

The MCP Inspector CLI connected locally over authenticated Streamable HTTP, discovered all eight tools with structured results and returned a filtered menu for R001. The public HTTPS check on the public build verified catalogue readiness, authenticated tool discovery and streamed Gemini search. Repeat the live check after deployment.

The contract audit passed all 46 Node test entries including parent suites. The separate production simulation verified delivery of the built site, API origin restrictions, all eight tools via two MCP clients, and persistence of cart and authentication after restarting. Browser automation verified menu comparison, budget changes, bill splitting, signup, a guest addition from a second browser context, edits and approval, explicit refusal, placement, a 375-pixel viewport, cancellation and login after reload.

The deterministic agent passed 39/40 scripted sample checks across 13 distinct utterances. There were 17 original offers, 15 alternative offers, six clarifications and two unavailable cases. Excluding all substituted offers gives 24 passing cases, including the successful clarification and refusal checks. The local test recorded zero flagged violations. The latest run averaged 2.02 tool calls and 37 ms per case, with a 70 ms p95. These local timings include scripted follow-ups. The local parser made zero model calls, so model charges were USD 0. Delivery and payments are simulated.

One reproducible failure is case 34. An open vegetarian dish under ₹150 excluding tree nuts was unavailable for that profile. Genie kept the restriction, checked menu availability without the cap and asked for permission to change the search. The harness recorded a failed offer. A previous issue lost the serving count between a ten-person request and an explicit alternative selection. Carrying quantity through the dialogue fixed the checkout test and exercised two approvals above ₹2,000.

### Features and limitations

Genie includes optional speech input and output on supported browsers, Hindi and Hinglish ordering, expiring group invitations, tracking updates and meal suggestions based on time. The browser test simulates speech recognition and synthesis, including transcript review before sending. Real microphone and audio performance depend on the device. The competition score and hidden evaluator remain unknown. Order placement, delivery tracking and charges are simulated.

### Live model sample

A five-case check with Gemini 3.1 Flash-Lite initially passed 3/5 because the parser asked for a specific dish on two broad requests with enough search constraints. We changed the controller to run filtered search when the constraints are actionable and to keep asking when a reference is unclear. A simulated parser test guards both behaviors.

Replaying the same first five cases with a fresh local database and Gemini gave 5/5 on the scripted rubric. The run made four provider requests. Two cases received exact options, two received alternatives, and one needed clarification. Errors in an individual provider run can affect the result. The sample shares data with development and is too small to predict performance on undisclosed tasks. [Read the five-case trace](evals/partial-gemini-3.1-flash-lite.json).

### AI usage log

The entrant used Codex for specification review, schema and transaction design, implementation of ordering tools, the agent and UI, test generation, debugging, evaluation and release preparation. The live runtime uses rules for commerce and Gemini for optional intent extraction. Review each generated change, adjust this log to your own contribution and check that you understand the code before declaring ownership.

## Recording demo · compare, recover and split

1. In a fresh Bengaluru vegetarian chat, type **Veg under ₹500**. Click **Compare offers** (the count depends on your profile). Drag the budget to zero, restore the results and switch between Price and Speed. Pick an offer and check its allergens. The comparison uses eligible dishes from open restaurants, the original serving count and the menu’s simulated delivery estimates. It ranks offers inside your search. Moving a slider does not change your saved profile or remove a hard restriction.
2. Add a dish, expand **Split the bill** and choose three people. Whole rupees are distributed so the shares sum exactly to the preview. One host still approves the full simulated order. Go back to decline.
3. With an empty cart, set Hyderabad, vegetarian and a tree nut exclusion. Ask **a dessert under ₹150**. The lowest eligible local total is ₹184 for another dish. Under ₹150 means ₹149 at most in this integer-priced menu. Show the ₹35 gap, then choose to search other dishes up to ₹184. The order still needs selection and checkout approval.

The comparison reference belongs to a single user and expires on the next chat turn. The server resolves the selected dish against its own results and calls the existing cart and preview tools. Replaying a selection cannot place an order. The price and time controls filter this view only.

## Live feature checks

- Try “veg dosa 400 ke andar, moongfali mat dalna”, select the first result and ask “do kar do”. Check that the combined cap survives, then review the total. A swap always needs selection.
- Ask for breakfast or choose the meal suggestion based on India time. After several completed orders, compare “my usual” with “order again”. Both recheck the current menu and profile.
- Expand a reply’s tool list and replay it. Speech input requires a supported browser and microphone permission. Review the transcript before sending. Voice controls depend on the browser and installed voices.
- Share a cart from its restaurant, filter the guest menu for allergens, add servings and revoke the link. Guest choices filter their additions. Check the entire shared cart for cross-contact risk.
- Watch a simulated order change status in the conversation and the delivery progress bar. Order updates reconnect using EventSource.

The regression suite covers affordability edits, exact named dish searches, Hindi and English requests, combined quantity limits and meal ranking. The sample run used local intent extraction. Live model results may vary.
