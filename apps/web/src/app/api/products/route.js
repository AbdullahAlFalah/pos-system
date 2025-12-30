import sql from "@/app/api/utils/sql";
import { requireAuth } from "@/app/api/utils/auth";

// Get all products
export async function GET(request) {
  try {
    const user = await requireAuth(request);
    if (user instanceof Response) return user;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search");
    const category = searchParams.get("category");

    let query = "SELECT * FROM products WHERE user_id = ?";
    const values = [user.id];

    if (search) {
      query += " AND (LOWER(name) LIKE LOWER(?) OR LOWER(barcode) LIKE LOWER(?))";
      values.push(`%${search}%`, `%${search}%`);
    }

    if (category) {
      query += " AND category = ?";
      values.push(category);
    }

    query += " ORDER BY name ASC";

    const [products] = await sql.execute(query, values);
    return Response.json(products);
  } catch (error) {
    console.error("Error fetching products:", error);
    return Response.json(
      { error: "Failed to fetch products" },
      { status: 500 },
    );
  }
}

// Create a new product
export async function POST(request) {
  try {
    const user = await requireAuth(request);
    if (user instanceof Response) return user;

    const body = await request.json();
    const { barcode, name, description, price, stock_quantity, category } =
      body;

    if (!barcode || !name || !price) {
      return Response.json(
        { error: "Barcode, name, and price are required" },
        { status: 400 },
      );
    }

    const [result] = await sql.execute(
      `INSERT INTO products (barcode, name, description, price, stock_quantity, category, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        barcode,
        name,
        description || null,
        price,
        stock_quantity || 0,
        category || null,
        user.id,
      ],
    );

    // Get the inserted product
    const [products] = await sql.execute(
      'SELECT * FROM products WHERE id = ?',
      [result.insertId]
    );

    return Response.json(products[0], { status: 201 });
  } catch (error) {
    console.error("Error creating product:", error);
    if (error.code === 'ER_DUP_ENTRY') {
      return Response.json(
        { error: "Product with this barcode already exists" },
        { status: 409 },
      );
    }
    return Response.json(
      { error: "Failed to create product" },
      { status: 500 },
    );
  }
}
