import { LoaderCircle } from "lucide-react";

type LoadingStateProps = {
  label?: string;
  variant?: "inline" | "panel" | "page" | "feed" | "profile" | "rows" | "grid" | "comments";
  className?: string;
};

export function LoadingState({ label = "Getting things ready", variant = "inline", className = "" }: LoadingStateProps) {
  if (variant === "page") {
    return (
      <div role="status" aria-busy="true" className={`mx-auto min-h-[45vh] w-full max-w-6xl px-4 py-8 sm:px-6 ${className}`}>
        <span className="sr-only">{label}</span>
        <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none space-y-5">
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
        <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none space-y-3">
          <div className="h-4 w-1/3 rounded bg-[#f2ebeb]" />
          <div className="h-3 w-2/3 rounded bg-[#f2ebeb]" />
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1].map((item) => <div key={item} className="h-20 rounded-xl bg-[#f2ebeb]" />)}
          </div>
        </div>
      </div>
    );
  }

  if (variant === "feed") {
    return (
      <div role="status" aria-busy="true" className={`space-y-4 ${className}`}>
        <span className="sr-only">{label}</span>
        <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none space-y-4">
          {[0, 1, 2].map((item) => (
            <div key={item} className="rounded-2xl border border-line bg-white p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 shrink-0 rounded-full bg-[#f2ebeb]" />
                <div className="flex-1 space-y-2"><div className="h-3 w-2/5 rounded bg-[#f2ebeb]" /><div className="h-3 w-1/4 rounded bg-[#f2ebeb]" /></div>
              </div>
              <div className="mt-4 h-3 w-full rounded bg-[#f2ebeb]" />
              <div className="mt-2 h-3 w-4/5 rounded bg-[#f2ebeb]" />
              {item === 0 && <div className="mt-4 h-40 rounded-xl bg-[#f2ebeb]" />}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "profile") {
    return (
      <div role="status" aria-busy="true" className={`space-y-4 ${className}`}>
        <span className="sr-only">{label}</span>
        <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none space-y-4">
          <div className="h-36 rounded-2xl bg-[#f2ebeb] sm:h-48" />
          <div className="-mt-10 flex items-end gap-3 px-4">
            <div className="h-20 w-20 shrink-0 rounded-full border-4 border-white bg-[#eadede]" />
            <div className="mb-2 flex-1 space-y-2"><div className="h-4 w-2/5 rounded bg-[#f2ebeb]" /><div className="h-3 w-1/4 rounded bg-[#f2ebeb]" /></div>
          </div>
          <div className="h-28 rounded-2xl border border-line bg-white" />
          <div className="h-36 rounded-2xl border border-line bg-white" />
        </div>
      </div>
    );
  }

  if (variant === "rows" || variant === "comments") {
    return (
      <div role="status" aria-busy="true" className={`space-y-3 ${className}`}>
        <span className="sr-only">{label}</span>
        <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none space-y-3">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className={`flex gap-3 rounded-2xl border border-line bg-white p-4 ${variant === "comments" ? "sm:ml-6" : ""}`}>
              <div className="h-10 w-10 shrink-0 rounded-full bg-[#f2ebeb]" />
              <div className="flex-1 space-y-2 pt-1"><div className="h-3 w-2/5 rounded bg-[#f2ebeb]" /><div className="h-3 w-4/5 rounded bg-[#f2ebeb]" /></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "grid") {
    return (
      <div role="status" aria-busy="true" className={`space-y-4 ${className}`}>
        <span className="sr-only">{label}</span>
        <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
          <div className="mb-4 h-7 w-2/5 rounded bg-[#f2ebeb]" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((item) => <div key={item} className="h-40 rounded-2xl border border-line bg-white p-4"><div className="h-4 w-3/5 rounded bg-[#f2ebeb]" /><div className="mt-4 h-3 w-4/5 rounded bg-[#f2ebeb]" /><div className="mt-2 h-3 w-2/3 rounded bg-[#f2ebeb]" /></div>)}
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
