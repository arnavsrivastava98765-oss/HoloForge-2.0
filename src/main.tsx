import { Component, StrictMode, type ErrorInfo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

interface ErrorBoundaryState {
  error: Error | null;
}

class StarkErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { error: null };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("HoloForge runtime error:", error, info);
  }

  public render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-black p-6 text-[#ede4e6]">
          <div className="max-w-lg rounded-xl border border-[#b93b52]/55 bg-[#0e090b]/95 p-5 font-mono text-xs shadow-2xl">
            <div className="text-[#e2a396] font-semibold tracking-wider uppercase">
              HoloForge Runtime Fault
            </div>
            <p className="mt-2 text-[#b8a5a8]">{this.state.error.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg border border-[#e2a396]/45 bg-[#b93b52]/20 px-3 py-1.5 text-[#f4d7d1] hover:bg-[#b93b52]/30"
            >
              REINITIALIZE WORKSHOP
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element #root was not found.");
}

createRoot(rootElement).render(
  <StrictMode>
    <StarkErrorBoundary>
      <App />
    </StarkErrorBoundary>
  </StrictMode>,
);
