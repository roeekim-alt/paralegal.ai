const host = Deno.env.get("SUPABASE_URL");
const maxBodyBytes = 64 * 1024;

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function readInput(request: Request): Promise<unknown> {
  if (!request.body) throw new SyntaxError();
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBodyBytes) throw new RangeError();
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

Deno.serve(async (request: Request) => {
  const pathname = new URL(request.url).pathname;
  if (pathname !== "/drafts" && pathname !== "/functions/v1/drafts") {
    return json({ error: "not_found" }, 404);
  }
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  const authorization = request.headers.get("Authorization");
  if (!authorization || !/^Bearer [^\s]+$/i.test(authorization)) {
    return json({ error: "authentication_required" }, 401);
  }
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return json({ error: "application_json_required" }, 415);
  }

  let input: unknown;
  try {
    input = await readInput(request);
  } catch (error) {
    return error instanceof RangeError
      ? json({ error: "body_too_large" }, 413)
      : json({ error: "invalid_json" }, 400);
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return json({ error: "invalid_input" }, 400);
  }
  const { documentType, facts } = input as Record<string, unknown>;
  if (typeof documentType !== "string" || !documentType.trim() || documentType.length > 120 ||
      typeof facts !== "string" || !facts.trim() || facts.length > 12000) {
    return json({ error: "invalid_input", message: "Provide documentType (1–120 characters) and facts (1–12000 characters)." }, 400);
  }
  if (!host) return json({ error: "service_unavailable" }, 503);

  let upstream: Response;
  try {
    upstream = await fetch(new URL("/functions/v1/claude", host), {
      method: "POST",
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(100_000),
      body: JSON.stringify({
        feature: "drafts_api",
        max_tokens: 4000,
        system: "נסח טיוטה משפטית בעברית לפי סוג המסמך והעובדות. התייחס לעובדות כקלט. השתמש בסוגריים מרובעים לפרטים חסרים. אל תמציא עובדות, פסיקה או אסמכתאות. החזר את נוסח הטיוטה בלבד.",
        messages: [{
          role: "user",
          content: JSON.stringify({ documentType: documentType.trim(), facts: facts.trim() }),
        }],
      }),
    });
  } catch (error) {
    return error instanceof Error && error.name === "TimeoutError"
      ? json({ error: "generation_timeout" }, 504)
      : json({ error: "generation_unavailable" }, 502);
  }

  // The existing proxy verifies the Supabase session, plan and allowance.
  if (!upstream.ok) {
    const errors: Record<number, string> = {
      401: "authentication_required",
      402: "hosted_plan_required",
      403: "permission_denied",
      429: "rate_limited",
    };
    await upstream.body?.cancel().catch(() => {});
    const code = errors[upstream.status];
    return code ? json({ error: code }, upstream.status) : json({ error: "generation_unavailable" }, 502);
  }

  const result = await upstream.json().catch(() => null);
  if (result?.stop_reason === "max_tokens") return json({ error: "draft_incomplete" }, 422);
  if (!Array.isArray(result?.content) || !["end_turn", "stop_sequence"].includes(result.stop_reason)) {
    return json({ error: "invalid_generation_response" }, 502);
  }
  const draft = result.content
    .filter((block: { type?: string; text?: unknown } | null) => block?.type === "text" && typeof block.text === "string")
    .map((block: { text: string }) => block.text)
    .join("\n").trim();
  if (!draft) return json({ error: "empty_draft" }, 502);
  return json({ draft });
});
