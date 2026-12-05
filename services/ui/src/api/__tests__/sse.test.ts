// @vitest-environment node
// jsdom replaces AbortController/AbortSignal with its own classes, but the Node (undici)
// fetch that MSW intercepts rejects foreign signals ("Expected signal to be an instance of
// AbortSignal"), so every SSE connect threw. This stream test needs no DOM, so it runs in
// the node environment with an absolute API base URL instead.
import { HttpResponse, http } from "msw";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { resetMockStore } from "../../mocks/scenarios";
import { server } from "../../mocks/server";
import { subscribeRunEvents, type StreamConnectionMode } from "../sse";

beforeAll(() => {
  vi.stubGlobal("window", { __CONFIG__: { API_BASE_URL: "http://localhost" } });
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => {
  server.resetHandlers();
  resetMockStore();
});
afterAll(() => {
  server.close();
  vi.unstubAllGlobals();
});

function streamFromStrings(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) {
        controller.enqueue(encoder.encode(c));
      }
      controller.close();
    },
  });
}

describe("subscribeRunEvents", () => {
  it("sends Last-Event-ID on reconnect and deduplicates duplicate event ids", async () => {
    let attempt = 0;
    const seenLastEventIds: Array<string | null> = [];

    server.use(
      http.get("*/runs/run_sse_1/events", ({ request }) => {
        attempt += 1;
        seenLastEventIds.push(request.headers.get("Last-Event-ID"));

        if (attempt === 1) {
          return new HttpResponse(
            streamFromStrings([
              `id: evt_1\nevent: tool_call\ndata: ${JSON.stringify({
                id: "evt_1",
                run_id: "run_sse_1",
                ts: "2026-12-04T10:00:01Z",
                type: "tool_call",
                agent: "Evidence",
                tool: "search_kb",
                summary: "Step 1",
                latency_ms: 22,
                cache_hit: false,
              })}\n\n`,
            ]),
            { status: 200, headers: { "Content-Type": "text/event-stream" } },
          );
        }

        return new HttpResponse(
          streamFromStrings([
            // Duplicate evt_1 re-sent by server; must be deduplicated
            `id: evt_1\nevent: tool_call\ndata: ${JSON.stringify({
              id: "evt_1",
              run_id: "run_sse_1",
              ts: "2026-12-04T10:00:01Z",
              type: "tool_call",
              agent: "Evidence",
              tool: "search_kb",
              summary: "Step 1",
              latency_ms: 22,
              cache_hit: false,
            })}\n\n`,
            `id: evt_2\nevent: completed\ndata: ${JSON.stringify({
              id: "evt_2",
              run_id: "run_sse_1",
              ts: "2026-12-04T10:00:02Z",
              type: "completed",
              result_ref: "idea_worked_example",
            })}\n\n`,
          ]),
          { status: 200, headers: { "Content-Type": "text/event-stream" } },
        );
      }),
    );

    const receivedIds: string[] = [];
    const close = subscribeRunEvents(
      "run_sse_1",
      {
        onEvent: (evt) => {
          receivedIds.push(evt.id);
        },
      },
      { maxReconnects: 2, backoffMs: [10, 10] },
    );

    await vi.waitFor(() => {
      expect(receivedIds).toEqual(["evt_1", "evt_2"]);
    });

    expect(seenLastEventIds).toEqual([null, "evt_1"]);
    close();
  });

  it("falls back to polling GET /runs/:id after maxReconnects failures", async () => {
    server.use(
      http.get("*/runs/run_worked_v1/events", () => {
        return new HttpResponse(null, { status: 503 });
      }),
    );

    const modes: StreamConnectionMode[] = [];
    const onPollState = vi.fn();

    const close = subscribeRunEvents(
      "run_worked_v1",
      {
        onEvent: () => {},
        onModeChange: (m) => modes.push(m),
        onPollState,
      },
      { maxReconnects: 1, backoffMs: [10], pollIntervalMs: 10 },
    );

    await vi.waitFor(() => {
      expect(onPollState).toHaveBeenCalledTimes(1);
    });

    expect(modes).toContain("polling");
    close();
  });
});
