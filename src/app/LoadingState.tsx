import { LoaderCircle } from "lucide-react";

type LoadingStateProps = {
  label?: string;
  variant?: "inline" | "panel" | "page";
  className?: string;
};

export function LoadingState({ label = "Getting things ready", variant = "inline", className = "" }: LoadingStateProps) {
  if (variant === "page") {
    return (
      <div role="status" aria-busy="true" className={`mx-auto min-h-[45vh] w-full max-w-6xl px-4 py-8 sm:px-6 ${className}`}>
        <span className="sr-only">{label}</span>
        <div aria-hidden="true" className="animate-pulse space-y-5">
          <div className="h-8 w-2/5 rounded-lg bg-[#f2ebeb]" />
          <div className="h-4 w-3/5 rounded bg-[#f2ebeb]" />
          <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
            <div className="h-56 rounded-2xl bg-[#f2ebeb]" />
            <div className="space-y-4 rounded-2xl border border-line bg-white p-5">
              <div className="h-5 w-2/3 rounded bg-[#f2ebeb]" />
              <div className="h-24 rounded-xl bg-[#f2ebeb]" />
              <div className="h-10 w-1/2 rounded-xl bg-[#f2ebeb]" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((item) => <div key={item} className="h-36 rounded-2xl border border-line bg-white p-5"><div className="h-4 w-3/5 rounded bg-[#f2ebeb]" /><div className="mt-4 h-16 rounded-lg bg-[#f2ebeb]" /></div>)}
          </div>
        </div>
      </div>
    );
  }

  if (variant === "panel") {
    return (
      <div role="status" aria-busy="true" className={`rounded-2xl border border-line bg-white p-4 shadow-[0_8px_24px_rgba(35,24,20,0.04)] ${className}`}>
        <span className="sr-only">{label}</span>
        <div aria-hidden="true" className="animate-pulse space-y-3">
          <div className="h-4 w-1/3 rounded bg-[#f2ebeb]" />
          <div className="h-3 w-2/3 rounded bg-[#f2ebeb]" />
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1].map((item) => <div key={item} className="h-20 rounded-xl bg-[#f2ebeb]" />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <span role="status" aria-busy="true" className={`inline-flex items-center gap-2 text-sm text-muted ${className}`}>
      <LoaderCircle size={16} className="shrink-0 animate-spin text-primary" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
