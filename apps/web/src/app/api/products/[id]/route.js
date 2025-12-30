import sql from "@/app/api/utils/sql";
import { requireAuth } from "@/app/api/utils/auth";

// Get single product
export async function GET(request, { params }) {
  try {
    const user = await requireAuth(request);
    if (user instanceof Response) return user;

    const { id } = params;
    const [products] = await sql.execute(
      'SELECT * FROM products WHERE id = ? AND user_id = ?',
      [id, user.id]
    );

    if (products.length === 0) {
      return Response.json({ error: "Product not found" }, { status: 404 });
    }

    return Response.json(products[0]);
  } catch (error) {
    console.error("Error fetching product:", error);
    return Response.json({ error: "Failed to fetch product" }, { status: 500 });
  }
}

// Update product
export async function PUT(request, { params }) {
  try {
    const user = await requireAuth(request);
    if (user instanceof Response) return user;

    const { id } = params;
    const body = await request.json();

    const updates = [];
    const values = [];

    const allowedFields = [
      "barcode",
      "name",
      "description",
      "price",
      "stock_quantity",
      "category",
    ];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(body[field]);
      }
    }

    if (updates.length === 0) {
      return Response.json({ error: "No fields to update" }, { status: 400 });
    }

    updates.push(`updated_at = NOW()`);
    values.push(id);
    values.push(user.id);

    const query = `UPDATE products SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`;
    const [result] = await sql.execute(query, values);

    if (result.affectedRows === 0) {
      return Response.json({ error: "Product not found" }, { status: 404 });
    }

    // Get updated product
    const [products] = await sql.execute(
      'SELECT * FROM products WHERE id = ? AND user_id = ?',
      [id, user.id]
    );

    return Response.json(products[0]);
  } catch (error) {
    console.error("Error updating product:", error);
    return Response.json(
      { error: "Failed to update product" },
      { status: 500 },
    );
  }
}

// Delete product
export async function DELETE(request, { params }) {
  try {
    const user = await requireAuth(request);
    if (user instanceof Response) return user;

    const { id } = params;
    const [result] = await sql.execute(
      'DELETE FROM products WHERE id = ? AND user_id = ?',
      [id, user.id]
    );

    if (result.affectedRows === 0) {
      return Response.json({ error: "Product not found" }, { status: 404 });
    }

    return Response.json({ message: "Product deleted successfully" });
  } catch (error) {
    console.error("Error deleting product:", error);
    return Response.json(
      { error: "Failed to delete product" },
      { status: 500 },
    );
  }
}
