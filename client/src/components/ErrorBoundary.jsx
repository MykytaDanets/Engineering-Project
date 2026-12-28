import { Component } from 'react';
import AuthCard from './AuthCard';

export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('Page crashed:', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <AuthCard title="Something went wrong" subtitle="The page crashed. Your saved data is safe.">
        <button
          onClick={() => window.location.assign('/pantry')}
          className="w-full rounded-lg bg-green-800 py-2.5 text-sm font-semibold text-green-100 transition hover:bg-green-700"
        >
          Reload the app
        </button>
      </AuthCard>
    );
  }
}
