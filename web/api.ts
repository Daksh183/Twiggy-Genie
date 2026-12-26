import { parseEvents } from "../contracts/events.ts";
export async function api(
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
) {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error ?? "Could not complete this request.");
  return data;
}
export async function chat(
  text: string,
  trace: (s: string) => void,
  progress: (text: string) => void = () => {},
) {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw Error((await res.json()).error);
  let result;
  let responseText = "";
  const labels: Record<string, string> = {
    search_restaurants: "Finding matching dishes",
    get_menu: "Checking the menu",
    view_cart: "Checking your cart",
    add_to_cart: "Updating your cart",
    preview_order: "Checking the total",
    place_order: "Placing the order",
    track_order: "Checking order status",
    cancel_order: "Cancelling your order",
  };
  const tools: string[] = [];
  for await (const event of parseEvents(res)) {
    if (event.error) throw Error(event.error);
    if (typeof event.delta === "string") {
      responseText += event.delta;
      progress(responseText);
    }
    if (event.tool) {
      tools.push(event.tool);
      trace(labels[event.tool] ?? event.tool.replaceAll("_", " "));
    }
    if (event.result) result = event.result;
  }
  if (!result)
    throw Error(
      "The response was interrupted. Check your cart before retrying.",
    );
  return { ...result, tools };
}
