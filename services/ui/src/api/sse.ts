import { apiFetch } from "./client";
import { buildApiUrl } from "./config";
import { RunStateSchema, SseEventSchema } from "./schemas";
import type { RunState, SseEvent } from "./types";

export type StreamConnectionMode =
  | "connecting"
  | "live"
  | "reconnecting"
  | "polling"
  | "closed";

export interface RunStreamCallbacks {
  onEvent: (event: SseEvent) => void;
  onModeChange?: (mode: StreamConnectionMode) => void;
  onPollState?: (state: RunState) => void;
  onError?: (message: string) => void;
}

export interface RunStreamOptions {
  maxReconnects?: number;
  backoffMs?: number[];
  pollIntervalMs?: number;
  initialLastEventId?: string | null;
}

const DEFAULT_BACKOFF_MS = [500, 1000, 2000, 4000];
const DEFAULT_POLL_INTERVAL_MS = 2000;

interface RawSseFrame {
  id?: string;
  event?: string;
  data: string;
}

function parseSseFrames(
  buffer: string,
): { frames: RawSseFrame[]; remainder: string } {
  const frames: RawSseFrame[] = [];
  const normalized = buffer.replace(/\r\n/g, "\n");
  const blocks = normalized.split("\n\n");
  const remainder = blocks.pop() ?? "";

  for (const block of blocks) {
    if (!block.trim()) continue;
    let id: string | undefined;
    let event: string | undefined;
    const dataLines: string[] = [];

    for (const line of block.split("\n")) {
      if (line.startsWith(":")) continue;
      const colonIdx = line.indexOf(":");
      const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
      const rawVal =
        colonIdx === -1 ? "" : line.slice(colonIdx + 1).replace(/^ /, "");

      if (field === "id") id = rawVal;
      else if (field === "event") event = rawVal;
      else if (field === "data") dataLines.push(rawVal);
    }

    if (dataLines.length > 0) {
      frames.push({ id, event, data: dataLines.join("\n") });
    }
  }

  return { frames, remainder };
}

export function subscribeRunEvents(
  runId: string,
  callbacks: RunStreamCallbacks,
  options: RunStreamOptions = {},
): () => void {
  const maxReconnects = options.maxReconnects ?? 3;
  const backoffSchedule = options.backoffMs ?? DEFAULT_BACKOFF_MS;
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;

  let closed = false;
  let reconnectAttempt = 0;
  let lastEventId: string | null = options.initialLastEventId ?? null;
  let activeController: AbortController | null = null;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  const seenIds = new Set<string>();

  const setMode = (mode: StreamConnectionMode) => {
    if (!closed) {
      callbacks.onModeChange?.(mode);
    }
  };

  const cleanup = () => {
    closed = true;
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
    callbacks.onModeChange?.("closed");
  };

  const startPollingFallback = () => {
    if (closed) return;
    setMode("polling");

    const pollOnce = async () => {
      if (closed) return;
      try {
        const state = await apiFetch(
          `/runs/${encodeURIComponent(runId)}`,
          RunStateSchema,
        );
        if (closed) return;
        callbacks.onPollState?.(state);
        if (
          state.status === "completed" ||
          state.status === "failed" ||
          state.status === "blocked"
        ) {
          cleanup();
          return;
        }
      } catch (err) {
        if (!closed && err instanceof Error) {
          callbacks.onError?.(err.message);
        }
      }

      if (!closed) {
        timerId = setTimeout(() => {
          void pollOnce();
        }, pollIntervalMs);
      }
    };

    void pollOnce();
  };

  const scheduleReconnect = () => {
    if (closed) return;
    if (reconnectAttempt >= maxReconnects) {
      startPollingFallback();
      return;
    }
    const delay =
      backoffSchedule[Math.min(reconnectAttempt, backoffSchedule.length - 1)] ??
      1000;
    reconnectAttempt += 1;
    setMode("reconnecting");
    timerId = setTimeout(() => {
      void connect();
    }, delay);
  };

  const handleFrame = (frame: RawSseFrame): boolean => {
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(frame.data);
    } catch {
      return false;
    }

    if (
      rawJson &&
      typeof rawJson === "object" &&
      !("type" in rawJson) &&
      frame.event
    ) {
      (rawJson as Record<string, unknown>).type = frame.event;
    }
    if (
      rawJson &&
      typeof rawJson === "object" &&
      !("id" in rawJson) &&
      frame.id
    ) {
      (rawJson as Record<string, unknown>).id = frame.id;
    }

    const parsed = SseEventSchema.safeParse(rawJson);
    if (!parsed.success) {
      return false;
    }

    const evt = parsed.data;
    if (seenIds.has(evt.id)) {
      return false;
    }
    seenIds.add(evt.id);
    lastEventId = frame.id ?? evt.id;
    callbacks.onEvent(evt);

    if (evt.type === "completed" || evt.type === "failed") {
      cleanup();
      return true;
    }
    return false;
  };

  const connect = async () => {
    if (closed) return;
    setMode(reconnectAttempt === 0 ? "connecting" : "reconnecting");

    const controller = new AbortController();
    activeController = controller;

    const headers: Record<string, string> = {
      Accept: "text/event-stream",
    };
    if (lastEventId !== null) {
      headers["Last-Event-ID"] = lastEventId;
    }

    try {
      const response = await fetch(
        buildApiUrl(`/runs/${encodeURIComponent(runId)}/events`),
        {
          method: "GET",
          credentials: "include",
          headers,
          signal: controller.signal,
        },
      );

      if (!response.ok || !response.body) {
        scheduleReconnect();
        return;
      }

      setMode("live");
      reconnectAttempt = 0;

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (!closed) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const { frames, remainder } = parseSseFrames(buffer);
        buffer = remainder;

        for (const frame of frames) {
          const isTerminal = handleFrame(frame);
          if (isTerminal || closed) {
            return;
          }
        }
      }

      if (!closed) {
        scheduleReconnect();
      }
    } catch (err) {
      if (closed) return;
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      scheduleReconnect();
    }
  };

  void connect();
  return cleanup;
}
