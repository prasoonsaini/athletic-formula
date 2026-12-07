import { Component } from 'react'

// Shows a friendly message instead of a blank screen if something unexpected breaks
export default class ErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="min-h-screen grid place-items-center p-6 text-center">
        <div className="space-y-4">
          <h1 className="text-xl font-bold">Something went wrong</h1>
          <p className="text-neutral-400">Please reload the page. Your saved data is safe.</p>
          <button className="btn" onClick={() => window.location.assign('/')}>Reload</button>
        </div>
      </div>
    )
  }
}
