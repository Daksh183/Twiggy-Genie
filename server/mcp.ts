import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Request, Response } from "express";
import { schemas, descriptions, type Tool } from "../contracts/tools.ts";
import { commerce } from "./commerce.ts";
import type { DB } from "../db/store.ts";
import { z } from "zod";
export async function serveMcp(
  req: Request,
  res: Response,
  db: DB,
  owner: string,
) {
  const server = new McpServer({ name: "twiggy-genie", version: "1.0.0" });
  const run = commerce(db, owner);
  for (const name of Object.keys(schemas) as Tool[]) {
    const inputSchema = schemas[name] as z.ZodObject;
    server.registerTool(
      name,
      {
        description: descriptions[name],
        inputSchema,
        outputSchema: z.object({ result: z.record(z.string(), z.unknown()) }),
      },
      async (args) => {
        try {
          const result = await run(name, args);
          return {
            content: [{ type: "text" as const, text: JSON.stringify(result) }],
            structuredContent: { result },
          };
        } catch (e) {
          return {
            isError: true,
            content: [
              {
                type: "text" as const,
                text: e instanceof Error ? e.message : "Request failed",
              },
            ],
          };
        }
      },
    );
  }
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => void server.close());
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
export async function connect(origin: string, token: string) {
  const client = new Client({ name: "genie", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("/mcp", origin), {
    requestInit: { headers: { Authorization: "Bearer " + token } },
  });
  await client.connect(transport);
  async function call(name: Tool, args: Record<string, unknown> = {}) {
    const response = await client.callTool({ name, arguments: args });
    if (response.isError || !response.structuredContent)
      throw Error((response.content as any)?.[0]?.text ?? "Tool failed");
    return (response.structuredContent as { result: unknown }).result as any;
  }
  return { call, client, close: () => client.close() };
}
