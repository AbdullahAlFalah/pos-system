import sql from "@/app/api/utils/sql";
import { requireAuth } from "@/app/api/utils/auth";

// Get sales history
export async function GET(request) {
  try {
    const user = await requireAuth(request);
    if (user instanceof Response) return user;

    const { searchParams } = new URL(request.url);
    const limit = searchParams.get("limit") || "50";
    const offset = searchParams.get("offset") || "0";

    // Get sales first
    const [sales] = await sql.execute(
      `SELECT * FROM sales WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [user.id, parseInt(limit), parseInt(offset)],
    );

    // Get items for each sale
    const salesWithItems = await Promise.all(
      sales.map(async (sale) => {
        const [items] = await sql.execute(
          `SELECT si.*, p.name as product_name FROM sale_items si
           JOIN products p ON si.product_id = p.id
           WHERE si.sale_id = ?`,
          [sale.id]
        );
        return { ...sale, items };
      })
    );

    return Response.json(salesWithItems);
  } catch (error) {
    console.error("Error fetching sales:", error);
    return Response.json({ error: "Failed to fetch sales" }, { status: 500 });
  }
}

// Create a new sale
export async function POST(request) {
  try {
    const user = await requireAuth(request);
    if (user instanceof Response) return user;

    const body = await request.json();
    const { items, payment_method } = body;

    if (!items || items.length === 0) {
      return Response.json({ error: "Items are required" }, { status: 400 });
    }

    if (!payment_method) {
      return Response.json(
        { error: "Payment method is required" },
        { status: 400 },
      );
    }

    // Calculate total
    let total = 0;
    for (const item of items) {
      total += parseFloat(item.price) * parseInt(item.quantity);
    }

    const connection = await sql.getConnection();
    await connection.beginTransaction();

    try {
      // Create sale
      const [saleResult] = await connection.execute(
        `INSERT INTO sales (total_amount, payment_method, user_id, created_at)
         VALUES (?, ?, ?, NOW())`,
        [total, payment_method, user.id],
      );
      const saleId = saleResult.insertId;

      // Create sale items and update inventory
      for (const item of items) {
        // Check stock
        const [productRows] = await connection.execute(
          `SELECT stock_quantity FROM products WHERE id = ? AND user_id = ?`,
          [item.product_id, user.id],
        );

        if (productRows.length === 0) {
          throw new Error(`Product ${item.product_id} not found`);
        }

        if (productRows[0].stock_quantity < item.quantity) {
          throw new Error(`Insufficient stock for product ${item.product_id}`);
        }

        // Insert sale item
        await connection.execute(
          `INSERT INTO sale_items (sale_id, product_id, quantity, price_at_sale)
           VALUES (?, ?, ?, ?)`,
          [saleId, item.product_id, item.quantity, item.price],
        );

        // Update product stock
        await connection.execute(
          `UPDATE products SET stock_quantity = stock_quantity - ?
           WHERE id = ? AND user_id = ?`,
          [item.quantity, item.product_id, user.id],
        );
      }

      await connection.commit();

      return Response.json(
        { id: saleId, total_amount: total, items },
        { status: 201 },
      );
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Error creating sale:", error);
    return Response.json({ error: "Failed to create sale" }, { status: 500 });
  }
}
