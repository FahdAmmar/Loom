/**
 * A minimal in-memory `BroadcastChannel`. Node's real one keeps the event loop
 * alive and delivers asynchronously; tests want neither, and need a second
 * "tab" they can post from. Like the real thing, a message reaches every other
 * channel with the same name but never the sender.
 */
export class FakeBroadcastChannel {
  private static readonly open = new Set<FakeBroadcastChannel>();

  onmessage: ((event: MessageEvent) => void) | null = null;
  readonly name: string;

  constructor(name: string) {
    this.name = name;
    FakeBroadcastChannel.open.add(this);
  }

  postMessage(data: unknown): void {
    for (const other of FakeBroadcastChannel.open) {
      if (other !== this && other.name === this.name)
        other.onmessage?.({ data } as MessageEvent);
    }
  }

  close(): void {
    FakeBroadcastChannel.open.delete(this);
    this.onmessage = null;
  }

  /** Test-only: drops every channel, e.g. between tests. */
  static closeAll(): void {
    for (const channel of [...FakeBroadcastChannel.open]) channel.close();
  }
}
