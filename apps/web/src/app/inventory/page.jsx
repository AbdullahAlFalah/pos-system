import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Package,
  Plus,
  Search,
  Pencil,
  Trash2,
  Menu,
  X,
  Loader2,
  Upload,
  Image as ImageIcon,
  Camera,
  ScanLine,
} from "lucide-react";
import { useNavigate } from "react-router";
import { apiClient } from "@/utils/apiClient";
import useUser from "@/utils/useUser";
import barcodeScanner from "@/utils/barcodeScanner";
import Sidebar from "@/components/Sidebar";
import CameraPreview from "@/components/CameraPreview";

export default function InventoryPage() {
  const { user, loading: userLoading } = useUser();
  const navigate = useNavigate();

  useEffect(() => {
    if (!userLoading && !user) {
      console.log(`User, ${user} and userLoading, ${userLoading}`);
      navigate("/account/signin");
    }
  }, [user, userLoading, navigate]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Search state
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [scanMode, setScanMode] = useState("idle"); // "idle" | "add" | "search"
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  const [formData, setFormData] = useState({
    barcode: "",
    name: "",
    description: "",
    price: "",
    stock_quantity: "",
    category: "",
    image: "",
  });
  const [scannerStatus, setScannerStatus] = useState({
    keyboard: false,
    camera: false,
  });

  const videoRef = useRef(null);

  // Search Debounce Logic
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 500); // 500ms delay
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Load products whenever debounced search term changes
  const loadProducts = useCallback( async () => {
      try {
        setLoading(true);
        const params = debouncedSearch ? { search: debouncedSearch } : {};
        const data = await apiClient.getProducts(params);
        setProducts(data);
        setError(null);
      } catch (err) {
        console.error("Error loading products:", err);
        setError("Failed to load products");
      } finally {
        setLoading(false);
      }
  }, [debouncedSearch]);

  useEffect(() => {
    if (user) {
      loadProducts();
    }
  }, [user, loadProducts]);

  const handleBarcodeScan = useCallback((barcode, source) => {
    console.log(`Inventory scan (${scanMode}) via ${source}:`, barcode);

    // OPTION A: Scan to Add
    if (scanMode === "add") {
      setFormData(prev => ({ ...prev, barcode })); // Pre-fill barcode in form
      setShowAddModal(true);
    } else if (scanMode === "search") {
      // OPTION B: Scan to Search
      setSearchTerm(barcode);
      setDebouncedSearch(barcode); // Immediate search without debounce for better UX
      // Automatically stop camera and go idle after a successful search scan
      barcodeScanner.stopCamera();
      setScanMode("idle"); // Reset to idle after search
    }

    // idle → do nothing
  }, [scanMode]);

  // Mode-dependent behavior only
  useEffect(() => {
    if (!user) return;

    // Subscribe
    barcodeScanner.enableKeyboard();
    barcodeScanner.addListener(handleBarcodeScan);
    const unsubscribeStatus = barcodeScanner.subscribeStatus(setScannerStatus);

    return () => {
      barcodeScanner.disableKeyboard();
      barcodeScanner.removeListener(handleBarcodeScan);
      unsubscribeStatus?.();
      barcodeScanner.stopCamera(); // Safety cleanup
    };
  }, [user, handleBarcodeScan]);

  // --- Handlers ---
  const handleStartCamera = () => {
    // 1. Toggle status to true so the <CameraPreview /> is rendered to the DOM
    setScannerStatus(prev => ({ ...prev, camera: true }));

    // 2. Use a tiny delay to give React time to mount the video element
    setTimeout(() => {
      if (videoRef.current) {
        barcodeScanner.startCamera(videoRef.current);
        
      }
    }, 100);
  };

  const handleStopCamera = () => {
    barcodeScanner.stopCamera();
    setScannerStatus(prev => ({ ...prev, camera: false }));
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      // Check file size (max 2MB)
      if (file.size > 2 * 1024 * 1024) {
        // 1. Set the error so it's visible on the main page
        setError("Image size must be less than 2MB");
        // IMPORTANT: Reset the input value!
        // 2. Reset the input so the event fires again if they pick the same file
        e.target.value = "";
        // 3. Close the modal using your existing function so on smaller screens the user can see the error message
        closeModal();
        return;
      }

      // If valid, clear any previous errors should be done first before processing the image
      setError(null);
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result;
        setImagePreview(base64String);
        setFormData({ ...formData, image: base64String });
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setImagePreview(null);
    setFormData({ ...formData, image: "" });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      if (editingProduct) {
        await apiClient.updateProduct(editingProduct.id, formData);
      } else {
        await apiClient.createProduct(formData);
      }

      await loadProducts();
      closeModal();
    } catch (err) {
      console.error("Error saving product:", err);
      setError(err.message);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("Are you sure you want to delete this product?")) return;

    try {
      await apiClient.deleteProduct(id);
      await loadProducts();
    } catch (err) {
      console.error("Error deleting product:", err);
      setError("Failed to delete product");
    }
  };

  const openAddModal = () => {
    setScanMode("add");
    setShowAddModal(true);
    // Camera is NOT started automatically; user clicks a button in modal if they want visual scan
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setFormData({
      barcode: product.barcode,
      name: product.name,
      description: product.description || "",
      price: product.price,
      stock_quantity: product.stock_quantity,
      category: product.category || "",
      image: product.image || "",
    });
    setImagePreview(product.image || null);
    setShowAddModal(true);
  };

  const closeModal = () => {
    barcodeScanner.stopCamera(); // safety cleanup 
    setScannerStatus(prev => ({ ...prev, camera: false }));
    
    setShowAddModal(false);
    setEditingProduct(null);
    setScanMode("idle");
    setImagePreview(null);
    setFormData({
      barcode: "",
      name: "",
      description: "",
      price: "",
      stock_quantity: "",
      category: "",
      image: "",
    });
  };

  return (
    <div className="min-h-screen bg-[#F6F8FA] dark:bg-[#121212] flex">
      {/* Sidebar */}
      <Sidebar 
        sidebarOpen={sidebarOpen} 
        setSidebarOpen={setSidebarOpen} 
        logoText="Inventory Manager"
      />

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
          <h2 className="text-lg font-semibold">Inventory Management</h2>
          {scanMode !== "idle" && (
            <span className="ml-auto text-sm bg-white/20 px-2 py-1 rounded">
              Scan Mode: {scanMode === "add" ? "Add Product" : "Search"}
            </span>
          )}
        </header>

        {/* Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">

          {userLoading ? (
            /* 1. Show this while checking the database: LOADING STATE */
            <div className="flex items-center justify-center h-64 text-[#5D667E] dark:text-[#B0B0B0]">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#0C8657] mr-3"></div>
              Loading Data...
            </div>
          ) : !user ? (
            /* 2. Show this if loading finished but no user was found */
            <div className="flex items-center justify-center h-64 text-[#5D667E] dark:text-[#B0B0B0]">
              Redirecting to login...
            </div>
          ) : (
            /* ACTUAL CONTENT */
            <>
              {error && (
                <div className="mb-4 p-4 bg-[#FEF2F2] dark:bg-[#EF4444]/20 border border-[#FCA5A5] dark:border-[#EF4444]/30 text-[#E95D5D] dark:text-[#EF4444] rounded-lg">
                  {error}
                </div>
              )}

              <div className="bg-white dark:bg-[#1E1E1E] rounded-lg border border-[#E4E8EE] dark:border-[#333333] p-6">
                {/* Header Actions */}
                <div className="flex flex-col sm:flex-row gap-4 mb-6">
                  <div className="flex-1 flex flex-col xs:flex-row gap-2 sm:gap-3 relative">

                    <div className="relative flex-1">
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

                    <button
                      onClick={() =>
                        setScanMode((prev) => (prev === "search" ? "idle" : "search"))
                      }
                      className={`px-4 py-2 rounded-lg border font-medium transition-colors flex-shrink-0 whitespace-nowrap text-sm sm:text-base ${
                        scanMode === "search"
                          ? "bg-[#0C8657] text-white border-[#0C8657]"
                          : "bg-transparent dark:bg-transparent border-[#E4E8EE] dark:border-[#333333] text-[#9DA5BC] dark:text-[#888888]"
                      }`}
                    >
                      {/* Shorten text on tiny screens if needed, or keep it consistent */}
                      <span className="xs:hidden">Scan</span>
                      <span className="hidden xs:inline">Scan to Search</span>
                    </button>

                  </div>

                  <button
                    onClick={() => {
                      openAddModal();
                    }}
                    className="flex items-center justify-center gap-2 px-4 py-2 bg-[#0C8657] dark:bg-[#059669] text-white rounded-lg hover:bg-[#0a6b47] dark:hover:bg-[#047857] active:bg-[#085339] dark:active:bg-[#065f46] transition-colors font-medium"
                  >
                    <Plus size={18} />
                    <span>Add Product</span>
                  </button>
                </div>

                {/* Products Table */}
                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2
                      size={48}
                      className="text-[#0C8657] dark:text-[#22C55E] animate-spin"
                    />
                  </div>
                ) : products.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Package
                      size={48}
                      className="text-[#9DA5BC] dark:text-[#888888] mb-4"
                    />
                    <h3 className="text-lg font-medium text-[#1F2739] dark:text-[#FFFFFF] mb-2">
                      No products found
                    </h3>
                    <p className="text-[#5D667E] dark:text-[#B0B0B0] text-sm mb-4">
                      {searchTerm
                        ? "Try a different search term"
                        : "Add your first product to get started"}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto -mx-6 sm:mx-0">
                    <div className="min-w-[800px] px-6 sm:px-0">
                      <table className="w-full">
                        <thead>
                          <tr className="bg-[#DFF3EA] dark:bg-[#0C8657]/20">
                            <th className="text-left px-4 py-3 text-xs font-semibold text-[#5D667E] dark:text-[#B0B0B0] uppercase tracking-wider">
                              Image
                            </th>
                            <th className="text-left px-4 py-3 text-xs font-semibold text-[#5D667E] dark:text-[#B0B0B0] uppercase tracking-wider">
                              Barcode
                            </th>
                            <th className="text-left px-4 py-3 text-xs font-semibold text-[#5D667E] dark:text-[#B0B0B0] uppercase tracking-wider">
                              Name
                            </th>
                            <th className="text-left px-4 py-3 text-xs font-semibold text-[#5D667E] dark:text-[#B0B0B0] uppercase tracking-wider">
                              Category
                            </th>
                            <th className="text-right px-4 py-3 text-xs font-semibold text-[#5D667E] dark:text-[#B0B0B0] uppercase tracking-wider">
                              Price
                            </th>
                            <th className="text-right px-4 py-3 text-xs font-semibold text-[#5D667E] dark:text-[#B0B0B0] uppercase tracking-wider">
                              Stock
                            </th>
                            <th className="w-24"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {products.map((product, index) => (
                            <tr
                              key={product.id}
                              className={
                                index % 2 === 1
                                  ? "bg-[#F7FAFC] dark:bg-[#262626]"
                                  : "bg-white dark:bg-[#1E1E1E]"
                              }
                            >
                              <td className="px-4 py-4">
                                {product.image ? (
                                  <img
                                    src={product.image}
                                    alt={product.name}
                                    className="w-12 h-12 object-cover rounded"
                                  />
                                ) : (
                                  <div className="w-12 h-12 bg-[#F7FAFC] dark:bg-[#262626] rounded flex items-center justify-center">
                                    <ImageIcon size={20} className="text-[#9DA5BC] dark:text-[#888888]" />
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-4 text-sm text-[#5D667E] dark:text-[#B0B0B0]">
                                {product.barcode}
                              </td>
                              <td className="px-4 py-4">
                                <div className="text-sm font-medium text-[#1F2739] dark:text-[#FFFFFF]">
                                  {product.name}
                                </div>
                                {product.description && (
                                  <div className="text-xs text-[#9DA5BC] dark:text-[#888888] mt-1">
                                    {product.description}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-4 text-sm text-[#5D667E] dark:text-[#B0B0B0]">
                                {product.category || "-"}
                              </td>
                              <td className="px-4 py-4 text-sm font-medium text-[#1F2739] dark:text-[#FFFFFF] text-right">
                                ${parseFloat(product.price).toFixed(2)}
                              </td>
                              <td className="px-4 py-4 text-sm text-[#1F2739] dark:text-[#FFFFFF] text-right">
                                {product.stock_quantity}
                              </td>
                              <td className="px-4 py-4">
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => openEditModal(product)}
                                    className="p-2 bg-[#E9F6F1] dark:bg-[#0C8657]/20 border border-[#84D3A8] dark:border-[#22C55E]/30 text-[#0C8657] dark:text-[#22C55E] rounded-lg hover:bg-[#84D3A8] dark:hover:bg-[#22C55E] hover:text-white transition-colors"
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  <button
                                    onClick={() => handleDelete(product.id)}
                                    className="p-2 bg-[#FEF2F2] dark:bg-[#EF4444]/20 border border-[#FCA5A5] dark:border-[#EF4444]/30 text-[#E95D5D] dark:text-[#EF4444] rounded-lg hover:bg-[#FCA5A5] dark:hover:bg-[#EF4444] hover:text-white transition-colors"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* Custom Video Element for Camera Scanner */}
              {/* Camera controls */}
              {scanMode === "search" && (
                <div className="my-6 p-6 bg-[#0C8657]/5 border-2 border-dashed border-[#0C8657]/30 rounded-2xl animate-in fade-in zoom-in duration-300">
                  <div className="flex flex-col md:flex-row gap-6 items-center">

                    <div className="relative w-full md:w-80 bg-black rounded-xl overflow-hidden shadow-2xl ring-4 ring-white dark:ring-[#1E1E1E]">
                      <CameraPreview ref={videoRef} />

                      <div className="absolute inset-0 border-2 border-[#0C8657] m-8 rounded opacity-50 animate-pulse" />
                      {!scannerStatus.camera && (
                        <div className="absolute inset-0 flex items-center justify-center bg-gray-900/90 text-white text-xs">
                          Camera Offline
                        </div>
                      )}
                    </div>

                    <div className="flex-1 space-y-3 text-center md:text-left">
                      <h3 className="text-[#0C8657] font-bold flex items-center gap-2 justify-center md:justify-start">
                        <ScanLine size={20} /> Point Camera at Barcode
                      </h3>
                      <p className="text-sm text-gray-500 max-w-xs">Scan an item to instantly filter your inventory list.</p>
                      <div className="flex gap-2 justify-center md:justify-start">
                        {!scannerStatus.camera ? (
                          <button onClick={handleStartCamera} className="px-4 py-2 bg-[#0C8657] text-white rounded-lg text-sm font-bold">Start Camera</button>
                        ) : (
                          <button onClick={handleStopCamera} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-bold">Stop Camera</button>
                        )}
                        <button onClick={() => setScanMode("idle")} className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm">Cancel</button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              
            </>
          )}
        </main>
      </div>

      {/* Add/Edit Modal with internal camera */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 dark:bg-opacity-70 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1E1E1E] rounded-lg border border-[#E4E8EE] dark:border-[#333333] p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-semibold text-[#1F2739] dark:text-[#FFFFFF]">
                {editingProduct ? "Edit Product" : "Add New Product"}
              </h3>
              <button
                onClick={closeModal}
                className="p-1 text-[#9DA5BC] dark:text-[#888888] hover:text-[#1F2739] dark:hover:text-[#FFFFFF] transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Image Upload */}
              <div>
                <label className="block text-sm font-medium text-[#5D667E] dark:text-[#B0B0B0] mb-2">
                  Product Image (Optional)
                </label>
                {imagePreview ? (
                  <div className="relative">
                    <img
                      src={imagePreview}
                      alt="Preview"
                      className="w-full h-48 object-cover rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={removeImage}
                      className="absolute top-2 right-2 p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <label className="w-full h-48 flex flex-col items-center justify-center border-2 border-dashed border-[#E4E8EE] dark:border-[#333333] rounded-lg cursor-pointer hover:bg-[#F7FAFC] dark:hover:bg-[#262626] transition-colors">
                    <Upload size={32} className="text-[#9DA5BC] dark:text-[#888888] mb-2" />
                    <span className="text-sm text-[#5D667E] dark:text-[#B0B0B0]">
                      Click to upload image
                    </span>
                    <span className="text-xs text-[#9DA5BC] dark:text-[#888888] mt-1">
                      Max 2MB
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-[#5D667E] dark:text-[#B0B0B0] mb-2">
                  Barcode *
                </label>
                <input
                  type="text"
                  maxLength={50}
                  required
                  value={formData.barcode}
                  onChange={(e) =>
                    setFormData({ ...formData, barcode: e.target.value })
                  }
                  className="w-full px-4 py-2 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0C8657]/20 dark:focus:ring-[#22C55E]/20"
                />
              </div>

              {/* CAMERA SECTION INSIDE MODAL */}
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-bold text-gray-600 flex items-center gap-2"><Camera size={16}/> Barcode Scanner</label>
                  {!scannerStatus.camera ? (
                    <button type="button" onClick={handleStartCamera} className="text-xs bg-[#0C8657] text-white px-3 py-1 rounded-full font-bold">Open Camera</button>
                  ) : (
                    <button type="button" onClick={handleStopCamera} className="text-xs bg-red-600 text-white px-3 py-1 rounded-full font-bold">Close Camera</button>
                  )}
              </div>
                
              {scannerStatus.camera && (
                <div className="bg-black rounded-lg overflow-hidden relative mb-3">
                  <CameraPreview ref={videoRef} />
                  <div className="absolute inset-0 border-2 border-[#0C8657] m-6 opacity-30 animate-pulse pointer-events-none" />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-[#5D667E] dark:text-[#B0B0B0] mb-2">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  className="w-full px-4 py-2 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0C8657]/20 dark:focus:ring-[#22C55E]/20"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#5D667E] dark:text-[#B0B0B0] mb-2">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  rows={3}
                  className="w-full px-4 py-2 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0C8657]/20 dark:focus:ring-[#22C55E]/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#5D667E] dark:text-[#B0B0B0] mb-2">
                    Price *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.price}
                    onChange={(e) =>
                      setFormData({ ...formData, price: e.target.value })
                    }
                    className="w-full px-4 py-2 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0C8657]/20 dark:focus:ring-[#22C55E]/20"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#5D667E] dark:text-[#B0B0B0] mb-2">
                    Stock Quantity *
                  </label>
                  <input
                    type="number"
                    required
                    value={formData.stock_quantity}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        stock_quantity: e.target.value,
                      })
                    }
                    className="w-full px-4 py-2 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0C8657]/20 dark:focus:ring-[#22C55E]/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#5D667E] dark:text-[#B0B0B0] mb-2">
                  Category
                </label>
                <input
                  type="text"
                  value={formData.category}
                  onChange={(e) =>
                    setFormData({ ...formData, category: e.target.value })
                  }
                  className="w-full px-4 py-2 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0C8657]/20 dark:focus:ring-[#22C55E]/20"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="flex-1 px-4 py-2 border border-[#E4E8EE] dark:border-[#333333] text-[#5D667E] dark:text-[#B0B0B0] rounded-lg hover:bg-[#F7FAFC] dark:hover:bg-[#262626] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-[#0C8657] dark:bg-[#059669] text-white rounded-lg hover:bg-[#0a6b47] dark:hover:bg-[#047857] active:bg-[#085339] dark:active:bg-[#065f46] transition-colors font-medium"
                >
                  {editingProduct ? "Update" : "Add"} Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
