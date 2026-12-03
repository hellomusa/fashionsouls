import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Shown instead of the children after an error. */
  fallback?: ReactNode;
}

export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      this.props.fallback ?? (
        <div className="container">
          <div className="empty" role="alert">
            <p className="empty-title">The fire went out</p>
            <p className="muted">Something went wrong. Refresh to try again.</p>
          </div>
        </div>
      )
    );
  }
}
