import React from 'react';
import { formatFriendlyAppError } from '../services/supabaseAuth';

interface ErrorBoundaryState {
    hasError: boolean;
    errorMessage: string | null;
}

export class ErrorBoundary extends React.Component<
    { children: React.ReactNode },
    ErrorBoundaryState
> {
    constructor(props: { children: React.ReactNode }) {
        super(props);
        this.state = { hasError: false, errorMessage: null };
    }

    static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
        return {
            hasError: true,
            errorMessage: formatFriendlyAppError(
                error,
                'Terjadi kesalahan tak terduga pada aplikasi.'
            ),
        };
    }

    componentDidCatch(error: unknown): void {
        console.error('Application ErrorBoundary caught:', error);
    }

    render(): React.ReactNode {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
                    <div className="max-w-md w-full rounded-lg border border-red-200 bg-white p-6 space-y-4">
                        <h1 className="font-display text-lg font-bold text-[#0a172e]">
                            Terjadi Gangguan Aplikasi
                        </h1>
                        <p className="text-xs text-slate-600 leading-relaxed">
                            {this.state.errorMessage}
                        </p>
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className="rounded-md bg-[#ef8423] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d97318]"
                        >
                            Muat Ulang Halaman
                        </button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}
