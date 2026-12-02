import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = 'Something went wrong while processing your request.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed === 'object' && parsed.operationType) {
          friendlyMessage = `Database access error during ${parsed.operationType} on ${parsed.path || 'Firestore'}: ${parsed.error}`;
        }
      } catch {
        friendlyMessage = this.state.message || friendlyMessage;
      }

      return (
        <div className="min-h-screen bg-[#F3F8FC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#123B65]/15 shadow-sm p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-red-700 font-semibold">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>Hospital Portal Error</span>
            </div>
            <p className="text-sm text-[#172B42]/80 break-words leading-relaxed">
              {friendlyMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] text-white text-sm font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
