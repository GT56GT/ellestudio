import { Component, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";

interface Props {
  /** The route: a new one clears the message, so the dock still works. */
  resetKey: string;
  onReload?: () => void;
  children: ReactNode;
}

// UpdateBoundary keeps a failed screen from blanking the whole app. The usual cause is a deploy:
// the open tab asks for a chunk the server no longer has. The way out is a reload.
export class UpdateBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("A screen failed to load", error, info.componentStack);
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const reload = this.props.onReload ?? (() => window.location.reload());
    return (
      <div role="alert" className="mx-auto flex w-full max-w-content flex-col items-start gap-3 p-6">
        <p className="text-base text-fg">Ellie's panel was updated. Reload to continue.</p>
        <button
          type="button"
          onClick={reload}
          className="inline-flex h-11 items-center gap-2 rounded-sm bg-action px-4 text-base font-label text-on-action outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
        >
          <RefreshCw className="size-5" aria-hidden />
          Reload
        </button>
      </div>
    );
  }
}
