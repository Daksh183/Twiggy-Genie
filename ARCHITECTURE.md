# Twiggy Genie

## One customer turn

```mermaid
flowchart LR
 Browser -->|POST /api/chat + SSE| Agent
 Agent -->|optional intent parsing| Gemini
 Agent -->|SDK client| MCP
 External -->|Bearer /mcp| MCP
 MCP --> Commerce
 Profile --> DB[(PostgreSQL)]
 Commerce --> DB
 Commerce --> Catalogue
 DB -->|order status via SSE| Browser
```

Express serves the Vite bundle, identity endpoints, the remote Streamable HTTP MCP server and browser chat. The agent uses its own SDK client with the authenticated caller’s token. Every tool derives its owner from the session digest. The server publishes input and result schemas from contracts/tools.ts. The agent reads the same structured result envelope as the external MCP client. Secrets stay on the server. A second customer gets a new state even with identical evaluation inputs.

The database stores profiles and versioned cart lines under a user row. Sessions point to owners. Orders store a checkout reference and an immutable pricing snapshot. The menu projection reads the original JSON at boot and discards free-form descriptions before exposing structured data. SQL seeding keeps original foreign keys. Menu searches run over the validated in-memory projection. This is practical for the 3,000 supplied dishes. Menu changes require a restart.

The controller resolves option numbers, quantity edits, restrictions and confirmations in code. A configured Gemini parser supplies additional structured search details. A local parser handles common requests. Tool start events appear in the UI and server-computed facts drive replies. The user can reset search context while retaining profile exclusions. A swap resolves a dish by a unique cart label or position. Ambiguous edits keep a one-turn clarification linked to the cart version. The replacement search reserves the cost of the other lines and preserves the serving count. A changed cart requires a fresh selection. Conversations live in process memory. Use one running instance for continuity. A server restart requires a fresh preview in chat.

## Ordering rules

Persistent diet and listed allergens apply to search, add, swap, preview and placement. Only open local restaurants can fulfill simulated orders. One restaurant per cart. ETA uses longest preparation plus straight-line travel at 20 km/h, defaulting to city restaurant centroid. Delivery fees are zero. The menu records listed allergens only. Unsupported exclusions require clarification.

Every edit increments the version and removes the quote. Preview issues a five-minute confirmation UUID. An explicit yes places an ordinary order. Above ₹2,000 a second yes is required in chat. Above the profile budget the MCP caller must approve the override. Explicit caps stay binding. Placement locks the owner row, validates the quote and stores the receipt atomically. Retries return the same receipt. Cancellation is available in the first two minutes. Tracking is simulated from stored times.

The host creates a 30-minute scoped link after starting a cart. A digest in the owner state validates the secret from the URL fragment. Guests see eligible menu items with allergy labels and a restricted cart summary. Guest additions use the same server-side checks and transactional lock. They invalidate previous quotes. The host can end sharing and controls checkout. A guest should review their own exclusions because automatic filtering uses the host’s profile.

## Checks and limitations

Use npm run check for the production build, regression tests and browser flow. The browser check launches installed Chrome or Edge. Set BROWSER_PATH for another Chromium executable. Tests use temporary in-memory PGlite databases and real HTTP connections. Local UI captures are stored in .local. The test fixture does not touch the normal development database.

Hosted checks covered Gemini search and all eight MCP tools. Physical microphone permissions, audible playback and real device accessibility need a device check. Above ₹2,000 the server exchanges the first approved preview for a second ID with the same expiry. The order requires this second ID and explicit approval. The evaluator uses scripted follow-ups. Inspect alternative selections and clarification quality manually before reporting competition results.
