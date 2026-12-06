import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '60vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div className="glass-card" style={{ maxWidth: 500, textAlign: 'center', padding: 36 }}>
            <h2 style={{ color: '#f87171', marginBottom: 12 }}>เกิดข้อผิดพลาดในการแสดงผล</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: 20, fontSize: 14 }}>
              {this.state.error?.message || 'Something went wrong rendering this view.'}
            </p>
            <button className="btn btn-primary" onClick={this.handleReset}>
              โหลดหน้าใหม่ (Reload)
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
