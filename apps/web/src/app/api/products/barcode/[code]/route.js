import sql from "@/app/api/utils/sql";
import { requireAuth } from "@/app/api/utils/auth";

// Get product by barcode
export async function GET(request, { params }) {
  try {
    const user = await requireAuth(request);
    if (user instanceof Response) return user;

    const { code } = params;

    const [products] = await sql.execute(
      'SELECT * FROM products WHERE barcode = ? AND user_id = ?',
      [code, user.id]
    );

    if (products.length === 0) {
      return Response.json({ error: "Product not found" }, { status: 404 });
    }

    return Response.json(products[0]);
  } catch (error) {
    console.error("Error fetching product by barcode:", error);
    return Response.json({ error: "Failed to fetch product" }, { status: 500 });
  }
}
