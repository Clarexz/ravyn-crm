import { Loader2 } from "lucide-react";

// Estado de carga compartido para el area de contenido (loading.tsx de app/(dashboard)/**).
export function PageLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="page-loading"
      className="flex min-h-[50vh] w-full flex-col items-center justify-center gap-3 py-20"
    >
      <Loader2
        aria-hidden="true"
        className="h-9 w-9 animate-spin text-[var(--brand-accent)] motion-reduce:animate-none"
      />
      <p className="text-sm font-medium text-[var(--text-secondary)]">Cargando información</p>
    </div>
  );
}
