# Twiggy Genie release

## Run locally from this folder

Use Node 24 with npm. Run npm.cmd ci for a fresh checkout. An existing installation with a matching lockfile can go straight to npm.cmd run build and npm.cmd start. Open http://localhost:3000. The bundled menu is available without internet. Set secrets through the runtime environment. Keep .env out of source control. PowerShell users can set $env:PORT or $env:APP_ORIGIN before startup. For a local .env file use node --env-file=.env --import tsx server/index.ts.

## Run the release checks

1. Run npm.cmd run check for the client build, TypeScript, backend, independent MCP clients and a headless Chromium scenario. Set BROWSER_PATH to the full Chrome executable or install Chromium with npx playwright install chromium. Keep model credentials out of local deterministic tests.
2. Run npm.cmd run test:release after building. This starts an isolated production-mode process with a temporary disk database and verifies its health, web assets, origin controls, eight MCP tools and state across a restart. It uses two process instances in sequence on the same local port.
3. Run npm.cmd run eval to write results for all original cases. The application calls the same MCP tools for chat and the external client. The judge can obtain bearer tokens with the README command.
4. Set EVAL_BASE_URL to the exact public HTTPS origin in an authorized staging environment. Run npm.cmd run smoke:mcp and npm.cmd run eval there. These checks create simulated orders and test accounts. Run an incognito browser flow separately.
5. Verify that /healthz returns ok, /readyz returns 120 restaurants and 3,000 dishes, and /api/options lists the expected model. Confirm an actual provider call and a tool response before attributing any accuracy to Gemini. Use recorded provider usage to report costs.

## Host the service

This release targets a ₹0 budget. Local ordering works with the embedded database and the local intent parser. For the public demo, use a new, free, unbilled workspace for each service. If a provider requires a payment method, stop the signup. A host with billing enabled can apply usage charges independently of the project settings.

1. In Neon Free, create one PostgreSQL project near Singapore. In Connect, copy the pooled connection string with TLS. Keep it in the Render environment as DATABASE_URL. You can leave all local database settings alone.
2. On Render, use a new Blueprint linked to the source repository. Inspect the preview. The file defines a single Free web service. The database is the external Neon project. If the page quotes any price or asks for a card, stop. Set the required database secret in the dashboard. Render supplies RENDER_EXTERNAL_URL, and APP_ORIGIN is only needed to override the public origin. INTERNAL_ORIGIN should remain unset. Keep PROXY_HOPS at 1 behind a single trusted proxy.
3. With local parsing, the website, checkout and MCP service run independently of Google. To enable AI, verify an unbilled Free project in AI Studio. Set GEMINI_API_KEY in the server dashboard and GEMINI_FREE_PROJECT_CONFIRMED to true. On expiry or provider failure, extraction falls back to local rules. After a quota rejection the process pauses further provider calls for at least one minute. If you connect a paid project, server code cannot detect your billing change. Leave billing disconnected.
4. The free service sleeps after 15 idle minutes. Allow roughly a minute for a cold start and test the actual judge URL from an incognito window. Free usage limits can suspend service. Check through 31 January. Deployment checks include /readyz, external MCP tests, a second browser and the order stream. Render free compute uses temporary files. Use Neon for persistent orders and accounts.

For local Windows setup run npm.cmd run setup:gemini and then npm.cmd start. The helper reads a masked value into the excluded .env file. Use the server's exact browser origin when testing locally. Keep this file private and use the original archive for transfers. Never paste credentials into chat, the public repo or the README.

Official sources [Gemini API setup](https://ai.google.dev/gemini-api/docs/api-key), [rates](https://ai.google.dev/gemini-api/docs/pricing), [Render free limits](https://render.com/docs/free), [Neon Free](https://neon.com/pricing).

## Live acceptance

Test an isolated user, open a menu, edit the quantity, reject a quote, request another preview and confirm a simulated order. Repeat with a second owner. Try a shared link in a guest browser and verify the first owner's original quote becomes unusable. For voice, check browser microphone access, select Hindi or English and verify the transcript before sending. Use account settings to provide mock coordinates for distance-based arrival estimates.

The public evaluation token endpoint is part of the required contract. Use sample profiles and simulated addresses. Protect the deployment with provider request limits and model usage limits appropriate to your account. The service applies per-process request limits. Production traces should exclude authorization headers, session cookies, voice input and delivery addresses.

## Public checks

After Render has deployed, open the Live URL in a signed-out browser. Both the app and external MCP service must work at the same origin. Save the Neon pooled TLS URL only as the DATABASE_URL secret on Render. Optional model activation needs the server secret GEMINI_API_KEY and GEMINI_FREE_PROJECT_CONFIRMED=true on an unbilled Free project. Leave APP_ORIGIN, INTERNAL_ORIGIN and EVAL_BASE_URL unset in Render. Keep auto-deploys disabled until you have verified a release.

Use npm.cmd run verify:live with EVAL_BASE_URL set to the public origin and REQUIRE_GEMINI=true on the test computer. This is a single search with synthetic preferences. It also checks authentication and the integrity of the result. It never submits a purchase. Keep the raw evaluation token and all real keys out of your screenshots. The judge can mint an independent session with the README command after replacing localhost with the public host.

## Publishing status

The local archive contains application source, tests, data, reports and infrastructure configuration. A GitHub remote, cloud resources, a live Gemini credential and an external HTTPS smoke test are still pending. Keep credentials in environment variables. The supplied blueprint and Dockerfile require independent cloud verification.
