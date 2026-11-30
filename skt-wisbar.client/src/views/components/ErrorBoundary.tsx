import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Alert, Button } from 'enterract';
import { AppError } from '@/managers/AppError';
import { MessageManager } from '@/managers/MessageManager';

/**
 * A page that throws while rendering shows an Indonesian message with the error code (and the technical text),
 * instead of leaving the screen blank. `resetKey` (the route) clears it when the user goes elsewhere.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null; key?: string }> {
  state: { error: Error | null; key?: string } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  static getDerivedStateFromProps(props: { resetKey?: string }, state: { error: Error | null; key?: string }) {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null;
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Halaman gagal ditampilkan', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const app = AppError.of(error);
    return (
      <div style={{ maxWidth: 720 }}>
        <Alert tone="error" title="Halaman ini gagal ditampilkan"
          actions={<Button size="sm" onClick={() => this.setState({ error: null })}>Coba lagi</Button>}>
          <div>{app.code === 'Server.UnhandledError' ? 'Terjadi kesalahan pada tampilan.' : MessageManager.text(app.code)}</div>
          <div className="code meta" style={{ marginTop: 4 }}>{app.code}{error.message && error.message !== app.code ? ` · ${error.message}` : ''}</div>
        </Alert>
      </div>
    );
  }
}
