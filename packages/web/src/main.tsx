import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import './styles-tabletop.css';

class GameErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state: { error: string | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }

  render() {
    if (this.state.error === null) return this.props.children;
    return (
      <main style={{ maxWidth: '30em', margin: '3em auto', padding: '1em' }}>
        <h1>The game stopped displaying</h1>
        <p><strong>Game error</strong> {this.state.error}</p>
        <p>Reload, then join the same room to return to your match.</p>
        <button onClick={() => window.location.reload()}>Reload game</button>
      </main>
    );
  }
}

if (import.meta.env.VITE_LEGACY_CLIENT === 'true') {
  document.documentElement.classList.add('legacy-client');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameErrorBoundary><App /></GameErrorBoundary>
  </StrictMode>,
);
