import { Component, type ReactNode } from 'react'
import { saveBackup } from './file'

/** Keeps a mistake in one part of the app from taking down the rest. */
export class Boundary extends Component<{ children: ReactNode; onError?: () => void }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError = () => ({ broken: true })
  componentDidCatch() { this.props.onError?.() }
  render() {
    if (!this.state.broken) return this.props.children
    if (this.props.onError) return null
    return (
      <section className="broken" role="alert">
        <h1>This page could not be shown</h1>
        <p>Something went wrong here. Nothing you entered was deleted. Try again, or save a backup to be sure.</p>
        <div className="row"><button className="primary" onClick={() => location.reload()}>Try again</button><button className="secondary" onClick={() => void saveBackup()}>Save a backup</button></div>
      </section>
    )
  }
}
