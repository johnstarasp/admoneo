import { Component, Fragment, type ReactNode } from 'react';

type Props = {
  children: ReactNode;
  /** Receives the error; must not include user content. */
  onError: (error: unknown) => void;
  /** Renders the fallback; call `retry` to remount the children. */
  fallback: (retry: () => void) => ReactNode;
};

type State = { failed: boolean; attempt: number };

/** Catches render/init errors in its subtree and lets the user retry by remounting it. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, attempt: 0 };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    this.props.onError(error);
  }

  private retry = (): void => {
    this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }));
  };

  render(): ReactNode {
    if (this.state.failed) return this.props.fallback(this.retry);
    return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
  }
}
