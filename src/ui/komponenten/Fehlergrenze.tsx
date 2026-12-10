import { Component, type ReactNode } from 'react';

// Fängt Fehler einer Seite ab (z. B. ein nachgeladener Teil fehlt), damit Navigation und Rest der App bedienbar bleiben.
export class Fehlergrenze extends Component<{ children: ReactNode; schluessel: string }, { fehler: boolean }> {
  state = { fehler: false };
  static getDerivedStateFromError() { return { fehler: true }; }
  componentDidUpdate(vorher: { schluessel: string }) {
    if (vorher.schluessel !== this.props.schluessel && this.state.fehler) this.setState({ fehler: false });
  }
  render() {
    if (!this.state.fehler) return this.props.children;
    return (
      <section className="stapel" role="alert">
        <h1>Seite konnte nicht geladen werden</h1>
        <p>Deine Daten sind sicher. Meist hilft es, die App neu zu laden.</p>
        <div><button className="knopf primaer" onClick={() => location.reload()}>Neu laden</button></div>
      </section>
    );
  }
}
