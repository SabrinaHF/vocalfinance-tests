export type FakeXhrOutcome =
  | { kind: "response"; status: number; responseText: string }
  | { kind: "networkError" }
  | { kind: "timeout" };

export class FakeXmlHttpRequest {
  static instances: FakeXmlHttpRequest[] = [];
  static outcome: FakeXhrOutcome = { kind: "response", status: 200, responseText: "{}" };

  method = "";
  url = "";
  body: unknown = null;
  headers: Record<string, string> = {};
  status = 0;
  responseText = "";
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;

  constructor() {
    FakeXmlHttpRequest.instances.push(this);
  }

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  send(body: unknown) {
    this.body = body;

    queueMicrotask(() => {
      const outcome = FakeXmlHttpRequest.outcome;

      if (outcome.kind === "networkError") {
        this.onerror?.();
        return;
      }

      if (outcome.kind === "timeout") {
        this.ontimeout?.();
        return;
      }

      this.status = outcome.status;
      this.responseText = outcome.responseText;
      this.onload?.();
    });
  }
}

export function installFakeXmlHttpRequest(outcome: FakeXhrOutcome): () => void {
  const original = globalThis.XMLHttpRequest;

  FakeXmlHttpRequest.instances = [];
  FakeXmlHttpRequest.outcome = outcome;
  globalThis.XMLHttpRequest = FakeXmlHttpRequest as unknown as typeof XMLHttpRequest;

  return () => {
    globalThis.XMLHttpRequest = original;
  };
}
