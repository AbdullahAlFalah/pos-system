"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  CreditCard,
  DollarSign,
  Package,
  Menu,
  Barcode,
  Home,
  ShoppingBag,
  FileText,
} from "lucide-react";
import { apiClient } from "@/utils/apiClient";

export default function CheckoutPage() {
  const { data: user, loading } = useUser();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate("/account/signin");
    }
  }, [user, loading, navigate]);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [cart, setCart] = useState([]);
  const [loadingProducts, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const barcodeInputRef = useRef(null);

  useEffect(() => {
    // Focus on barcode input on mount
    if (barcodeInputRef.current) {
      barcodeInputRef.current.focus();
    }
  }, []);

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  if (!user) {
    return null; // Will redirect
  }

  const handleBarcodeSubmit = async (e) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const product = await apiClient.getProductByBarcode(barcodeInput);

      // Check if product already in cart
      const existingIndex = cart.findIndex((item) => item.id === product.id);

      if (existingIndex >= 0) {
        // Increment quantity
        const newCart = [...cart];
        newCart[existingIndex].quantity += 1;
        setCart(newCart);
      } else {
        // Add new item to cart
        setCart([...cart, { ...product, quantity: 1 }]);
      }

      setBarcodeInput("");
      setSuccessMessage(`${product.name} added to cart`);
      setTimeout(() => setSuccessMessage(""), 2000);
    } catch (err) {
      console.error("Error fetching product:", err);
      if (err.message.includes('404') || err.message.includes('not found')) {
        setError("Product not found. Please check the barcode.");
      } else {
        setError("Failed to scan barcode. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const updateQuantity = (index, delta) => {
    const newCart = [...cart];
    newCart[index].quantity += delta;

    if (newCart[index].quantity <= 0) {
      newCart.splice(index, 1);
    }

    setCart(newCart);
  };

  const removeItem = (index) => {
    const newCart = [...cart];
    newCart.splice(index, 1);
    setCart(newCart);
  };

  const calculateTotal = () => {
    return cart.reduce(
      (sum, item) => sum + parseFloat(item.price) * item.quantity,
      0,
    );
  };

  const handleCheckout = async (paymentMethod) => {
    if (cart.length === 0) {
      setError("Cart is empty");
      return;
    }

    setCheckoutLoading(true);
    setError(null);

    try {
      const items = cart.map((item) => ({
        product_id: item.id,
        quantity: item.quantity,
        price: item.price,
      }));

      const sale = await apiClient.createSale({ items, payment_method: paymentMethod });

      setSuccessMessage(`Sale completed! Total: $${sale.total_amount}`);
      setCart([]);

      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (err) {
      console.error("Error completing checkout:", err);
      setError("Failed to complete checkout. Please try again.");
    } finally {
      setCheckoutLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FA] dark:bg-[#121212] flex">
      {/* Sidebar */}
      <div
        className={`fixed lg:relative inset-y-0 left-0 z-50 bg-white dark:bg-[#1E1E1E] transition-all duration-300 ${sidebarOpen ? "w-64" : "w-16"} flex-shrink-0 border-r border-[#E4E8EE] dark:border-[#333333] ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="sticky top-0 left-0 right-0 bg-[#0C8657] dark:bg-[#0C8657] h-14 flex items-center justify-between px-4">
          <h1 className="text-xl font-semibold text-white mb-0">BillPoint</h1>
        </div>

        <nav className="p-4 space-y-2">
          <a
            href="/"
            className="flex items-center gap-3 px-3 py-2 bg-[#DFF3EA] dark:bg-[#0C8657]/20 text-[#0C8657] dark:text-[#22C55E] rounded-lg"
          >
            <ShoppingCart size={16} />
            {sidebarOpen && <span className="font-semibold">Checkout</span>}
          </a>

          <a
            href="/inventory"
            className="flex items-center gap-3 px-3 py-2 text-[#5D667E] dark:text-[#B0B0B0] hover:bg-[#DFF3EA] dark:hover:bg-[#0C8657]/20 hover:text-[#0C8657] dark:hover:text-[#22C55E] rounded-lg transition-colors"
          >
            <Package size={16} />
            {sidebarOpen && <span className="font-medium">Inventory</span>}
          </a>

          <a
            href="/sales"
            className="flex items-center gap-3 px-3 py-2 text-[#5D667E] dark:text-[#B0B0B0] hover:bg-[#DFF3EA] dark:hover:bg-[#0C8657]/20 hover:text-[#0C8657] dark:hover:text-[#22C55E] rounded-lg transition-colors"
          >
            <FileText size={16} />
            {sidebarOpen && <span className="font-medium">Sales History</span>}
          </a>
        </nav>

        <div className="p-4">
          <button
            onClick={async () => {
              await fetch('/api/auth/signout', { method: 'POST' });
              navigate('/account/signin');
            }}
            className="flex items-center gap-3 px-3 py-2 text-[#5D667E] dark:text-[#B0B0B0] hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors w-full text-left"
          >
            <svg size={16} className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            {sidebarOpen && <span className="font-medium">Logout</span>}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="bg-[#0C8657] dark:bg-[#0C8657] h-14 flex items-center px-4 sm:px-6 text-white sticky top-0 z-30">
          <button
            className="lg:hidden hover:bg-white/10 p-1 rounded transition-colors mr-4"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={20} />
          </button>
          <h2 className="text-lg font-semibold">Point of Sale</h2>
        </header>

        {/* Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {/* Messages */}
          {error && (
            <div className="mb-4 p-4 bg-[#FEF2F2] dark:bg-[#EF4444]/20 border border-[#FCA5A5] dark:border-[#EF4444]/30 text-[#E95D5D] dark:text-[#EF4444] rounded-lg">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="mb-4 p-4 bg-[#E9F6F1] dark:bg-[#0C8657]/20 border border-[#84D3A8] dark:border-[#22C55E]/30 text-[#0C8657] dark:text-[#22C55E] rounded-lg">
              {successMessage}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Barcode Scanner */}
            <div className="bg-white dark:bg-[#1E1E1E] rounded-lg border border-[#E4E8EE] dark:border-[#333333] p-6">
              <h3 className="text-lg font-semibold text-[#1F2739] dark:text-[#FFFFFF] mb-4 flex items-center gap-2">
                <Barcode
                  size={20}
                  className="text-[#0C8657] dark:text-[#22C55E]"
                />
                Scan Product
              </h3>

              <form onSubmit={handleBarcodeSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[#5D667E] dark:text-[#B0B0B0] mb-2">
                    Barcode
                  </label>
                  <input
                    ref={barcodeInputRef}
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Scan or enter barcode..."
                    className="w-full px-4 py-3 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0C8657]/20 dark:focus:ring-[#22C55E]/20"
                    disabled={loading}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || !barcodeInput.trim()}
                  className="w-full px-6 py-3 bg-[#0C8657] dark:bg-[#059669] text-white rounded-lg hover:bg-[#0a6b47] dark:hover:bg-[#047857] active:bg-[#085339] dark:active:bg-[#065f46] disabled:bg-[#9DA5BC] dark:disabled:bg-[#888888] disabled:cursor-not-allowed transition-colors font-medium"
                >
                  {loading ? "Scanning..." : "Add to Cart"}
                </button>
              </form>

              <div className="mt-8 p-4 bg-[#F7FAFC] dark:bg-[#262626] rounded-lg">
                <h4 className="text-sm font-semibold text-[#1F2739] dark:text-[#FFFFFF] mb-2">
                  Quick Tips
                </h4>
                <ul className="text-sm text-[#5D667E] dark:text-[#B0B0B0] space-y-1">
                  <li>• Scan barcode or type manually</li>
                  <li>• Press Enter to add to cart</li>
                  <li>• Adjust quantities in cart</li>
                </ul>
              </div>
            </div>

            {/* Right: Shopping Cart */}
            <div className="bg-white dark:bg-[#1E1E1E] rounded-lg border border-[#E4E8EE] dark:border-[#333333] p-6">
              <h3 className="text-lg font-semibold text-[#1F2739] dark:text-[#FFFFFF] mb-4 flex items-center gap-2">
                <ShoppingCart
                  size={20}
                  className="text-[#0C8657] dark:text-[#22C55E]"
                />
                Current Cart ({cart.length} items)
              </h3>

              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <ShoppingBag
                    size={48}
                    className="text-[#9DA5BC] dark:text-[#888888] mb-4"
                  />
                  <h4 className="text-lg font-medium text-[#1F2739] dark:text-[#FFFFFF] mb-2">
                    Cart is empty
                  </h4>
                  <p className="text-[#5D667E] dark:text-[#B0B0B0] text-sm">
                    Scan a product to get started
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-3 max-h-96 overflow-y-auto mb-4">
                    {cart.map((item, index) => (
                      <div
                        key={index}
                        className="flex items-center gap-3 p-3 bg-[#F7FAFC] dark:bg-[#262626] rounded-lg"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-[#1F2739] dark:text-[#FFFFFF] truncate">
                            {item.name}
                          </div>
                          <div className="text-xs text-[#5D667E] dark:text-[#B0B0B0] mt-1">
                            ${parseFloat(item.price).toFixed(2)} each
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => updateQuantity(index, -1)}
                            className="p-1.5 bg-white dark:bg-[#1E1E1E] border border-[#E4E8EE] dark:border-[#333333] text-[#5D667E] dark:text-[#B0B0B0] rounded hover:bg-[#F7FAFC] dark:hover:bg-[#333333] transition-colors"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="text-sm font-medium text-[#1F2739] dark:text-[#FFFFFF] w-8 text-center">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => updateQuantity(index, 1)}
                            className="p-1.5 bg-white dark:bg-[#1E1E1E] border border-[#E4E8EE] dark:border-[#333333] text-[#5D667E] dark:text-[#B0B0B0] rounded hover:bg-[#F7FAFC] dark:hover:bg-[#333333] transition-colors"
                          >
                            <Plus size={14} />
                          </button>
                        </div>

                        <div className="text-sm font-semibold text-[#1F2739] dark:text-[#FFFFFF] w-20 text-right">
                          ${(parseFloat(item.price) * item.quantity).toFixed(2)}
                        </div>

                        <button
                          onClick={() => removeItem(index)}
                          className="p-1.5 bg-[#FEF2F2] dark:bg-[#EF4444]/20 border border-[#FCA5A5] dark:border-[#EF4444]/30 text-[#E95D5D] dark:text-[#EF4444] rounded hover:bg-[#FCA5A5] dark:hover:bg-[#EF4444] hover:text-white transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Total */}
                  <div className="border-t border-[#E4E8EE] dark:border-[#333333] pt-4 mb-4">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-sm text-[#5D667E] dark:text-[#B0B0B0]">
                        Subtotal:
                      </span>
                      <span className="text-sm font-medium text-[#1F2739] dark:text-[#FFFFFF]">
                        ${calculateTotal().toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-lg font-semibold text-[#1F2739] dark:text-[#FFFFFF]">
                        Total:
                      </span>
                      <span className="text-2xl font-bold text-[#0C8657] dark:text-[#22C55E]">
                        ${calculateTotal().toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Payment Buttons */}
                  <div className="space-y-2">
                    <button
                      onClick={() => handleCheckout("cash")}
                      disabled={checkoutLoading}
                      className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-[#0C8657] dark:bg-[#059669] text-white rounded-lg hover:bg-[#0a6b47] dark:hover:bg-[#047857] active:bg-[#085339] dark:active:bg-[#065f46] disabled:bg-[#9DA5BC] dark:disabled:bg-[#888888] transition-colors font-medium"
                    >
                      <DollarSign size={18} />
                      <span>
                        {checkoutLoading ? "Processing..." : "Pay with Cash"}
                      </span>
                    </button>

                    <button
                      onClick={() => handleCheckout("card")}
                      disabled={checkoutLoading}
                      className="w-full flex items-center justify-center gap-2 px-6 py-3 border border-[#DFF3EA] dark:border-[#0C8657]/30 bg-white dark:bg-[#262626] text-[#0C8657] dark:text-[#22C55E] rounded-lg hover:bg-[#DFF3EA] dark:hover:bg-[#0C8657]/20 active:bg-[#D1F0DD] dark:active:bg-[#0C8657]/30 disabled:bg-[#F7FAFC] dark:disabled:bg-[#262626] disabled:text-[#9DA5BC] dark:disabled:text-[#888888] transition-colors font-medium"
                    >
                      <CreditCard size={18} />
                      <span>
                        {checkoutLoading ? "Processing..." : "Pay with Card"}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
