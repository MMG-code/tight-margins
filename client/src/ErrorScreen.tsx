// Catches a screen that failed to download or crashed, so the player sees a
// way back instead of a blank page. Retry reloads the page, because browsers
// remember a failed module download until then, and reopens the same screen.
import { Component, type ReactNode } from "react";

const RETRY = "tm-retry-view";

/** The screen a retry should reopen, once. Read during the first render. */
export function takeRetryView<T extends string>(allowed: T[]): T | undefined {
  try {
    const v = sessionStorage.getItem(RETRY);
    // Cleared after a beat, so StrictMode's second render reads the same thing.
    if (v) window.setTimeout(() => sessionStorage.removeItem(RETRY), 0);
    return allowed.find((a) => a === v);
  } catch { return undefined; }
}

interface Props { view: string; onHub: () => void; children: ReactNode }

export class ErrorScreen extends Component<Props, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(err: unknown) { console.error("Screen failed", err); }

  private retry = () => {
    try { sessionStorage.setItem(RETRY, this.props.view); } catch { /* private mode: retry lands on the hub */ }
    location.reload();
  };

  override render() {
    if (!this.state.failed) return this.props.children;
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    return (
      <section role="alert" className="ticket" style={{ margin: "18vh auto 0", maxWidth: 420, padding: "22px 20px", textAlign: "center" }}>
        <h1 className="headline" style={{ fontSize: 26 }}>{offline ? "You're offline" : "That didn't load"}</h1>
        <p style={{ margin: "8px 0 18px", fontSize: 15, color: "var(--dim)" }}>
          {offline
            ? "This part of the game isn't saved on your phone yet. Connect once and it will be. Your saved games are safe."
            : "Something went wrong opening this screen. Your last autosave is still on this device."}
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button type="button" className="btn-hard btn-sign" style={{ minHeight: 44, padding: "10px 20px" }} onClick={this.retry}>Try again</button>
          {this.props.view !== "hub" && (
            <button type="button" className="btn-hard btn-ghost" style={{ minHeight: 44, padding: "10px 20px" }} onClick={this.props.onHub}>Back to the hub</button>
          )}
        </div>
      </section>
    );
  }
}
