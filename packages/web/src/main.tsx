import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import './styles-tabletop.css';

class GameErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main style={{ maxWidth: '30em', margin: '3em auto', padding: '1em' }}>
        <h1>The game stopped displaying</h1>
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
