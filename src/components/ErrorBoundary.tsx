import React from 'react';
import { RotateCcw } from 'lucide-react';
import { BRAND } from '../config/brand';
import { BrandMark } from './BrandMark';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5] p-6 text-[#141413]">
          <div className="w-full max-w-md border border-[#E4E4DF] bg-white p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-8 w-8" />
              <div>
                <h1 className="text-sm font-semibold text-[#141413]">
                  {BRAND.nameEn} Recovery
                </h1>
                <p className="text-xs text-[#6E6E68]">
                  Your local case register remains safely preserved.
                </p>
              </div>
            </div>
            <p className="border border-[#E6B8B5] bg-[#FDF3F2] px-3 py-2 text-xs text-[#8C1D18]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-9 items-center gap-1.5 rounded-[2px] bg-[#141413] px-4 text-xs font-medium text-white hover:bg-[#2A2A28]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reload Workspace</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
