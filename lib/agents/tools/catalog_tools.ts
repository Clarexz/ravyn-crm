import { z } from "zod";
import type { ToolDefinition } from "@/lib/agents/types";
import { check, escapeLike, type Row } from "./shared";

const searchInput = z
  .object({
    // Sin query lista el catalogo activo (servicios, mesas, propiedades, productos...).
    query: z.string().trim().min(2, "La busqueda necesita al menos 2 caracteres").max(100).optional(),
    limit: z.number().int().min(1).max(20).default(8),
  })
  .strict();

export const searchCatalog: ToolDefinition<z.infer<typeof searchInput>> = {
  name: "search_catalog",
  description:
    "Consulta el catalogo de la organizacion (servicios, mesas, propiedades o productos activos) con su id, nombre, descripcion y precio. Sin query devuelve los primeros; con query filtra por nombre. Solo lectura.",
  input: searchInput,
  risk: "low",
  critical: false,
  async run(ctx, input) {
    const base = ctx.db
      .from("items")
      .select("id, name, type, description, price")
      .eq("organization_id", ctx.organizationId)
      .eq("active", true);
    const filtered = input.query ? base.ilike("name", `%${escapeLike(input.query)}%`) : base;
    const res = await filtered.order("name", { ascending: true }).limit(input.limit);
    const items = (check(res) ?? []) as Row[];
    return { count: items.length, items };
  },
};
