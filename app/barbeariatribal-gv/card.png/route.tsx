import { cartaoPrevia } from "@/lib/previa-meta";

export const dynamic = "force-static";

export async function GET() {
  return cartaoPrevia("Barbearia Tribal", "#c9a24d");
}
