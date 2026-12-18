"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function MarkReadButton({ id, all = false }: { id?: string; all?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      className="btn-secondary"
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await fetch(all ? "/api/avisos/leidos" : `/api/avisos/${id}/leido`, { method: "POST" });
        setPending(false);
        router.refresh();
      }}
    >
      {pending ? "Guardando…" : all ? "Marcar todos como leídos" : "Marcar leído"}
    </button>
  );
}
