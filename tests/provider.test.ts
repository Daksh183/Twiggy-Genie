import assert from "node:assert/strict";
import test from "node:test";
import { turn } from "../server/agent/controller.ts";
import { randomUUID } from "node:crypto";
test("Structured intent adapter with a simulated Gemini response", async (t) => {
  const flag = process.env.GEMINI_FREE_PROJECT_CONFIRMED;
  const key = process.env.GEMINI_API_KEY;
  const original = global.fetch;
  const response = (obj: unknown) =>
    Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }],
      usageMetadata: { promptTokenCount: 12, totalTokenCount: 20 },
    });
  const before = process.env.GEMINI_MODEL;
  process.env.GEMINI_API_KEY = "test-only";
  process.env.GEMINI_MODEL = "fixture";
  try {
    await t.test("A key alone cannot turn on network calls", async () => {
      delete process.env.GEMINI_FREE_PROJECT_CONFIRMED;
      let count = 0;
      global.fetch = async () => {
        count++;
        throw Error("unexpected request");
      };
      await turn(randomUUID(), "dosa", async () => ({ restaurants: [] }));
      assert.equal(count, 0);
    });
    process.env.GEMINI_FREE_PROJECT_CONFIRMED = "true";
    await t.test(
      "Model ambiguity preserves broad constrained requests and unresolved references",
      async () => {
        global.fetch = async () =>
          response({
            query: "mystery",
            action: "clarify",
            quantity: 1,
            option: 0,
          });
        const searches: any[] = [];
        const search = async (name: string, args?: Record<string, unknown>) => {
          if (name === "view_cart") return { items: [] };
          assert.equal(name, "search_restaurants");
          searches.push(args);
          return { restaurants: [] };
        };
        await turn(
          randomUUID(),
          "vegetarian meal under 350 within 35 minutes",
          search,
        );
        await turn(randomUUID(), "please find a Jain dinner", search);
        assert.equal(searches.length, 2);
        assert.equal(searches[0].max_total, 349);
        assert.equal(searches[0].max_eta_minutes, 35);
        assert.equal(searches[1].diet, "jain");
        assert.ok(searches.every((x) => !x.query));
        const ambiguous = await turn(
          randomUUID(),
          "that one under 300",
          search,
        );
        assert.ok(ambiguous.message.includes("?"));
        assert.equal(searches.length, 2);
      },
    );
    await t.test(
      "Structured English intent executes a search with validated arguments and zero writes",
      async () => {
        const inputs: string[] = [];
        const traces: string[] = [];
        global.fetch = async (url, init) => {
          assert.match(String(url), /fixture:generateContent$/);
          inputs.push(String(init?.body));
          return response({
            query: "upma",
            action: "find",
            option: 0,
            quantity: 2,
          });
        };
        const result = (await turn(
          randomUUID(),
          "a South Indian breakfast for two under 650",
          async (tool, args) => {
            traces.push(tool);
            if (tool === "view_cart") return { items: [] };
            assert.equal(tool, "search_restaurants");
            return { restaurants: [] };
          },
        )) as any;
        assert.ok(
          inputs.length === 1 && inputs[0].includes("responseJsonSchema"),
        );
        assert.ok(!inputs[0].includes("test-only"));
        assert.ok(traces.length >= 1);
        assert.equal(result.usage.promptTokenCount, 12);
      },
    );
    await t.test(
      "An invalid provider action cannot trigger checkout",
      async () => {
        global.fetch = async () =>
          response({
            action: "place_order",
            query: "dosa",
            quantity: 1,
            option: 1,
          });
        const calls: string[] = [];
        const result = (await turn(randomUUID(), "dosa", async (tool) => {
          calls.push(tool);
          return { restaurants: [] };
        })) as any;
        assert.ok(calls.every((t) => t === "search_restaurants"));
        assert.ok(!result.order);
        assert.equal(result.parser, "local fallback");
      },
    );
    await t.test(
      "Quota exhaustion preserves hard limits and reports the fallback",
      async () => {
        global.fetch = async () => new Response("quota", { status: 429 });
        const result = (await turn(
          randomUUID(),
          "dosa under 100 without peanuts",
          async (tool, args) => {
            if (tool === "view_cart") return { items: [] };
            assert.equal(tool, "search_restaurants");
            assert.ok((args?.allergens as string[]).includes("peanut"));
            if (args?.max_total !== undefined) assert.equal(args.max_total, 99);
            return { restaurants: [] };
          },
        )) as any;
        assert.equal(result.kind, "unavailable");
        assert.equal(result.parser, "local fallback");
      },
    );
    await t.test(
      "Explicit approval control stays local even if the parser is compromised",
      async () => {
        let called = false;
        global.fetch = async () => {
          called = true;
          return response({
            action: "add",
            query: "upma",
            quantity: 99,
            option: 1,
          });
        };
        const result = (await turn(randomUUID(), "yes", async () => {
          throw Error("unapproved action");
        })) as any;
        assert.ok(!result.order && !called);
      },
    );
  } finally {
    if (flag === undefined) delete process.env.GEMINI_FREE_PROJECT_CONFIRMED;
    else process.env.GEMINI_FREE_PROJECT_CONFIRMED = flag;
    global.fetch = original;
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
    if (before === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = before;
  }
});
