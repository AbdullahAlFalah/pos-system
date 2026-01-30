"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Search,
  Barcode as BarcodeIcon,
  DollarSign,
  Menu,
  Package,
  FileText,
  Receipt,
} from "lucide-react";
import { useNavigate } from "react-router";
import { apiClient } from "@/utils/apiClient";
import useUser from "@/utils/useUser";
import barcodeScanner from "@/utils/barcodeScanner";

export default function BillingPage() {
  const { user, loading: userLoading } = useUser();
  const navigate = useNavigate();

  useEffect(() => {
    if (!userLoading && !user) {
      navigate("/account/signin");
    }
  }, [user, userLoading, navigate]);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [cart, setCart] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [processingPayment, setProcessingPayment] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [scannerStatus, setScannerStatus] = useState({
    keyboard: false,
    camera: false,
  });
  const scannerActive = scannerStatus.keyboard || scannerStatus.camera; // Maybe useful for later!?

  const videoRef = useRef(null);

  useEffect(() => {
    if (user) {
      loadProducts();
      
      // Enable barcode scanner
      barcodeScanner.enableKeyboard();
      if (videoRef.current) {
        barcodeScanner.startCamera(videoRef.current);
      }

      // 🔹 Subscribe to scanner status
      const unsubscribeStatus = barcodeScanner.subscribeStatus(setScannerStatus);
      
      // Add listener for barcode scans
      barcodeScanner.addListener(handleBarcodeScan);

      return () => {
        // Cleanup
        unsubscribeStatus?.();
        barcodeScanner.removeListener(handleBarcodeScan);
        barcodeScanner.disableKeyboard();
        barcodeScanner.stopCamera();
      };
    }
  }, [user]);

  useEffect(() => {
    console.log(
      `Keyboard Scanner Status: ${scannerStatus.keyboard}, ` +
      `Camera Scanner Status: ${scannerStatus.camera}`
    );
  }, [scannerStatus]);

  const loadProducts = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getProducts();
      setProducts(data);
    } catch (err) {
      console.error("Error loading products:", err);
      setError("Failed to load products");
    } finally {
      setLoading(false);
    }
  };

  const addToCart = (product) => {
    setCart(prevCart => {
      const existingItem = prevCart.find(item => item.id === product.id);
      
      if (existingItem) {
        // Check if we have enough stock
        if (existingItem.quantity >= product.stock_quantity) {
          setError(`Not enough stock for ${product.name}`);
          setTimeout(() => setError(null), 3000);
          return prevCart;
        }
        
        return prevCart.map(item =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      } else {
        if (product.stock_quantity < 1) {
          setError(`${product.name} is out of stock`);
          setTimeout(() => setError(null), 3000);
          return prevCart;
        }
        
        return [...prevCart, { ...product, quantity: 1 }];
      }
    });
  };

  const handleBarcodeScan = async (barcode, source) => {
    try {
      // Try to find product by barcode
      const product = await apiClient.getProductByBarcode(barcode);
      if (product) {
        addToCart(product);
        console.log('Scanned:', barcode, 'via', source);
      } else {
        setError(`Product not found for barcode: ${barcode}`);
        setTimeout(() => setError(null), 3000);
      }
    } catch (err) {
      console.error("Error finding product:", err);
      setError(`Product not found for barcode: ${barcode}`);
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleManualBarcodeEntry = (e) => {
    e.preventDefault();
    if (barcodeInput.trim()) {
      barcodeScanner.manualEntry(barcodeInput.trim());
      setBarcodeInput("");
    }
  };

  const removeFromCart = (productId) => {
    setCart(prevCart => prevCart.filter(item => item.id !== productId));
  };

  const updateQuantity = (productId, newQuantity) => {
    if (newQuantity < 1) {
      removeFromCart(productId);
      return;
    }

    setCart(prevCart => {
      return prevCart.map(item => {
        if (item.id === productId) {
          const product = products.find(p => p.id === productId);
          if (newQuantity > product.stock_quantity) {
            setError(`Only ${product.stock_quantity} units available for ${product.name}`);
            setTimeout(() => setError(null), 3000);
            return item;
          }
          return { ...item, quantity: newQuantity };
        }
        return item;
      });
    });
  };

  const calculateTotal = () => {
    return cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      setError("Cart is empty");
      setTimeout(() => setError(null), 3000);
      return;
    }

    try {
      setProcessingPayment(true);
      
      const saleData = {
        items: cart.map(item => ({
          product_id: item.id,
          quantity: item.quantity,
          price: item.price
        })),
        payment_method: paymentMethod
      };

      await apiClient.createSale(saleData);
      
      // Clear cart and show success
      setCart([]);
      setError(null);
      alert("Sale completed successfully!");
      
      // Reload products to update stock
      await loadProducts();
    } catch (err) {
      console.error("Error processing sale:", err);
      setError(err.message || "Failed to process sale");
    } finally {
      setProcessingPayment(false);
    }
  };

  const filteredProducts = products.filter(product =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    product.barcode.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (userLoading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  if (!user) {
    return null;
  }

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
            className="flex items-center gap-3 px-3 py-2 text-[#5D667E] dark:text-[#B0B0B0] hover:bg-[#DFF3EA] dark:hover:bg-[#0C8657]/20 hover:text-[#0C8657] dark:hover:text-[#22C55E] rounded-lg transition-colors"
          >
            <ShoppingCart size={16} />
            {sidebarOpen && <span className="font-semibold">Dashboard</span>}
          </a>

          <a
            href="/billing"
            className="flex items-center gap-3 px-3 py-2 bg-[#DFF3EA] dark:bg-[#0C8657]/20 text-[#0C8657] dark:text-[#22C55E] rounded-lg"
          >
            <Receipt size={16} />
            {sidebarOpen && <span className="font-medium">Billing</span>}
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
              await apiClient.signOut();
              navigate('/account/signin');
            }}
            className="flex items-center gap-3 px-3 py-2 text-[#5D667E] dark:text-[#B0B0B0] hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors w-full text-left"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
          <h2 className="text-lg font-semibold">Billing</h2>
          {scannerStatus.keyboard && scannerStatus.camera && (
            <span className="px-2 py-1 rounded bg-white/20 ml-4">
              Keyboard & Camera Scanners are Active
            </span>
          )}

          {scannerStatus.keyboard && (
            <span className="px-2 py-1 rounded bg-white/20">
              Only Keyboard Scanner is Active
            </span>
          )}

          {scannerStatus.camera && (
            <span className="px-2 py-1 rounded bg-white/20">
              Only Camera Scanner is Active
            </span>
          )}

          {!scannerStatus.keyboard && !scannerStatus.camera && (
            <span className="px-2 py-1 rounded bg-white/10 opacity-70">
              Both Scanners are Inactive
            </span>
          )}
        </header>

        {/* Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {error && (
            <div className="mb-4 p-4 bg-[#FEF2F2] dark:bg-[#EF4444]/20 border border-[#FCA5A5] dark:border-[#EF4444]/30 text-[#E95D5D] dark:text-[#EF4444] rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Product Selection */}
            <div className="lg:col-span-2">
              <div className="bg-white dark:bg-[#1E1E1E] rounded-lg border border-[#E4E8EE] dark:border-[#333333] p-6">
                <h3 className="text-lg font-semibold text-[#1F2739] dark:text-[#FFFFFF] mb-4">
                  Add Products
                </h3>

                {/* Barcode Manual Entry */}
                <form onSubmit={handleManualBarcodeEntry} className="mb-4">
                  <div className="flex gap-2">
                    <div className="flex-1 relative">
                      <BarcodeIcon
                        size={18}
                        className="absolute left-3 top-1/2 transform -translate-y-1/2 text-[#9DA5BC] dark:text-[#888888]"
                      />
                      <input
                        type="text"
                        placeholder="Scan or enter barcode..."
                        value={barcodeInput}
                        onChange={(e) => setBarcodeInput(e.target.value)}
                        data-barcode-input="true"
                        className="w-full pl-10 pr-4 py-2 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0C8657]/20 dark:focus:ring-[#22C55E]/20"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[#0C8657] dark:bg-[#059669] text-white rounded-lg hover:bg-[#0a6b47] dark:hover:bg-[#047857] transition-colors font-medium"
                    >
                      Add
                    </button>
                  </div>
                </form>

                {/* Search Products */}
                <div className="mb-4">
                  <div className="relative">
                    <Search
                      size={18}
                      className="absolute left-3 top-1/2 transform -translate-y-1/2 text-[#9DA5BC] dark:text-[#888888]"
                    />
                    <input
                      type="text"
                      placeholder="Search products..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0C8657]/20 dark:focus:ring-[#22C55E]/20"
                    />
                  </div>
                </div>

                {/* Product List */}
                <div className="max-h-[500px] overflow-y-auto space-y-2">
                  {filteredProducts.map(product => (
                    <div
                      key={product.id}
                      onClick={() => addToCart(product)}
                      className="flex items-center justify-between p-3 border border-[#E4E8EE] dark:border-[#333333] rounded-lg hover:bg-[#F7FAFC] dark:hover:bg-[#262626] cursor-pointer transition-colors"
                    >
                      <div className="flex-1">
                        <h4 className="font-medium text-[#1F2739] dark:text-[#FFFFFF]">
                          {product.name}
                        </h4>
                        <p className="text-sm text-[#5D667E] dark:text-[#B0B0B0]">
                          {product.barcode} • Stock: {product.stock_quantity}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-[#0C8657] dark:text-[#22C55E]">
                          ${parseFloat(product.price).toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Cart & Checkout */}
            <div className="lg:col-span-1">
              <div className="bg-white dark:bg-[#1E1E1E] rounded-lg border border-[#E4E8EE] dark:border-[#333333] p-6 sticky top-20">
                <h3 className="text-lg font-semibold text-[#1F2739] dark:text-[#FFFFFF] mb-4">
                  Current Bill
                </h3>

                {/* Cart Items */}
                <div className="max-h-[300px] overflow-y-auto mb-4 space-y-2">
                  {cart.length === 0 ? (
                    <p className="text-center text-[#5D667E] dark:text-[#B0B0B0] py-8">
                      Cart is empty
                    </p>
                  ) : (
                    cart.map(item => (
                      <div
                        key={item.id}
                        className="p-3 border border-[#E4E8EE] dark:border-[#333333] rounded-lg"
                      >
                        <div className="flex items-start justify-between mb-2">
                          <h4 className="font-medium text-[#1F2739] dark:text-[#FFFFFF] flex-1">
                            {item.name}
                          </h4>
                          <button
                            onClick={() => removeFromCart(item.id)}
                            className="p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                        
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              className="w-6 h-6 flex items-center justify-center bg-[#F7FAFC] dark:bg-[#262626] rounded"
                            >
                              <Minus size={14} />
                            </button>
                            <span className="w-8 text-center font-medium">
                              {item.quantity}
                            </span>
                            <button
                              onClick={() => updateQuantity(item.id, item.quantity + 1)}
                              className="w-6 h-6 flex items-center justify-center bg-[#F7FAFC] dark:bg-[#262626] rounded"
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                          
                          <p className="font-semibold text-[#0C8657] dark:text-[#22C55E]">
                            ${(item.price * item.quantity).toFixed(2)}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Total */}
                <div className="border-t border-[#E4E8EE] dark:border-[#333333] pt-4 mb-4">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-lg font-semibold text-[#1F2739] dark:text-[#FFFFFF]">
                      Total:
                    </span>
                    <span className="text-2xl font-bold text-[#0C8657] dark:text-[#22C55E]">
                      ${calculateTotal().toFixed(2)}
                    </span>
                  </div>

                  {/* Payment Method */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-[#5D667E] dark:text-[#B0B0B0] mb-2">
                      Payment Method
                    </label>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setPaymentMethod("cash")}
                        className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
                          paymentMethod === "cash"
                            ? "bg-[#0C8657] dark:bg-[#059669] text-white"
                            : "bg-[#F7FAFC] dark:bg-[#262626] text-[#5D667E] dark:text-[#B0B0B0]"
                        }`}
                      >
                        Cash
                      </button>
                      <button
                        onClick={() => setPaymentMethod("card")}
                        className={`flex-1 px-4 py-2 rounded-lg font-medium transition-colors ${
                          paymentMethod === "card"
                            ? "bg-[#0C8657] dark:bg-[#059669] text-white"
                            : "bg-[#F7FAFC] dark:bg-[#262626] text-[#5D667E] dark:text-[#B0B0B0]"
                        }`}
                      >
                        Card
                      </button>
                    </div>
                  </div>

                  {/* Checkout Button */}
                  <button
                    onClick={handleCheckout}
                    disabled={cart.length === 0 || processingPayment}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-[#0C8657] dark:bg-[#059669] text-white rounded-lg hover:bg-[#0a6b47] dark:hover:bg-[#047857] disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-semibold"
                  >
                    <DollarSign size={20} />
                    {processingPayment ? "Processing..." : "Complete Sale"}
                  </button>

                  {/* Hidden video element for camera input */}
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="hidden"
                  />

                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
