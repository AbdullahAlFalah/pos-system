import React, { useState, useEffect } from "react";
import {
  Menu,
  Package,
  Loader2,
  Calendar,
  ShoppingBag,
  Search,
  Filter,
} from "lucide-react";
import { useNavigate } from "react-router";
import { apiClient } from "@/utils/apiClient";
import useUser from "@/utils/useUser";
import Sidebar from "../../components/Sidebar";

export default function SalesPage() {
  const { user, loading: userLoading } = useUser();
  const navigate = useNavigate();

  useEffect(() => {
    if (!userLoading && !user) {
      console.log(`User, ${user} and userLoading, ${userLoading}`);
      navigate("/account/signin");
    }
  }, [user, userLoading, navigate]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sales, setSales] = useState([]);
  const [filteredSales, setFilteredSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedSale, setExpandedSale] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterPayment, setFilterPayment] = useState("all");
  const [filterDate, setFilterDate] = useState("all");

  const loadSales = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getSales();
      setSales(data);
      setError(null);
    } catch (err) {
      console.error("Error loading sales:", err);
      setError("Failed to load sales history");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadSales();
    }
  }, [user]);

  useEffect(() => {
    applyFilters();
  }, [searchTerm, filterPayment, filterDate, sales]);

  const applyFilters = () => {
    let filtered = [...sales];

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(sale => {
        const idMatch = sale.id.toString().includes(searchTerm);
        const amountMatch = sale.total_amount.toString().includes(searchTerm);
        const itemsMatch = sale.items?.some(item =>
          item.product_name?.toLowerCase().includes(searchTerm.toLowerCase())
        );
        return idMatch || amountMatch || itemsMatch;
      });
    }

    // Payment method filter
    if (filterPayment !== "all") {
      filtered = filtered.filter(sale => sale.payment_method === filterPayment);
    }

    // Date filter
    if (filterDate !== "all") {
      const now = new Date();
      filtered = filtered.filter(sale => {
        const saleDate = new Date(sale.created_at);
        
        switch (filterDate) {
          case "today":
            return saleDate.toDateString() === now.toDateString();
          case "week":
            const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            return saleDate >= weekAgo;
          case "month":
            const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            return saleDate >= monthAgo;
          default:
            return true;
        }
      });
    }

    setFilteredSales(filtered);
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  const toggleSaleDetails = (saleId) => {
    setExpandedSale(expandedSale === saleId ? null : saleId);
  };

  const calculateTotalItems = (items) => {
    if (!items || items.length === 0) return 0;
    return items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  };

  return (
    <div className="min-h-screen bg-[#F6F8FA] dark:bg-[#121212] flex">
      {/* Sidebar */}
      <Sidebar 
        sidebarOpen={sidebarOpen} 
        setSidebarOpen={setSidebarOpen}
        logoText="Sales History"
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
          <h2 className="text-lg font-semibold">Sales History</h2>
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
                <h3 className="text-lg font-semibold text-[#1F2739] dark:text-[#FFFFFF] mb-6">
                  Recent Transactions
                </h3>

                {/* Search and Filters */}
                <div className="mb-6 space-y-4">
                  {/* Search Bar */}
                  <div className="relative">
                    <Search
                      size={18}
                      className="absolute left-3 top-1/2 transform -translate-y-1/2 text-[#9DA5BC] dark:text-[#888888]"
                    />
                    <input
                      type="text"
                      placeholder="Search by ID, amount, or product..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E] focus:ring-2 focus:ring-[#0C8657]/20 dark:focus:ring-[#22C55E]/20"
                    />
                  </div>

                  {/* Filters */}
                  <div className="flex flex-wrap gap-4">
                    <div className="flex items-center gap-2">
                      <Filter size={16} className="text-[#5D667E] dark:text-[#B0B0B0]" />
                      <select
                        value={filterPayment}
                        onChange={(e) => setFilterPayment(e.target.value)}
                        className="px-3 py-1.5 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg text-sm focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E]"
                      >
                        <option value="all">All Payments</option>
                        <option value="cash">Cash Only</option>
                        <option value="card">Card Only</option>
                      </select>
                    </div>

                    <div>
                      <select
                        value={filterDate}
                        onChange={(e) => setFilterDate(e.target.value)}
                        className="px-3 py-1.5 border border-[#E4E8EE] dark:border-[#333333] bg-white dark:bg-[#262626] text-[#1F2739] dark:text-[#FFFFFF] rounded-lg text-sm focus:outline-none focus:border-[#0C8657] dark:focus:border-[#22C55E]"
                      >
                        <option value="all">All Time</option>
                        <option value="today">Today</option>
                        <option value="week">Last 7 Days</option>
                        <option value="month">Last 30 Days</option>
                      </select>
                    </div>

                    {(searchTerm || filterPayment !== "all" || filterDate !== "all") && (
                      <button
                        onClick={() => {
                          setSearchTerm("");
                          setFilterPayment("all");
                          setFilterDate("all");
                        }}
                        className="text-sm text-[#0C8657] dark:text-[#22C55E] hover:underline"
                      >
                        Clear Filters
                      </button>
                    )}
                  </div>

                  {/* Results Count */}
                  <div className="text-sm text-[#5D667E] dark:text-[#B0B0B0]">
                    Showing {filteredSales.length} of {sales.length} transactions
                  </div>
                </div>

                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2
                      size={48}
                      className="text-[#0C8657] dark:text-[#22C55E] animate-spin"
                    />
                  </div>
                ) : sales.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <ShoppingBag
                      size={48}
                      className="text-[#9DA5BC] dark:text-[#888888] mb-4"
                    />
                    <h4 className="text-lg font-medium text-[#1F2739] dark:text-[#FFFFFF] mb-2">
                      No sales yet
                    </h4>
                    <p className="text-[#5D667E] dark:text-[#B0B0B0] text-sm">
                      Complete your first transaction to see it here
                    </p>
                  </div>
                ) : filteredSales.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <p className="text-sm text-[#5D667E] dark:text-[#B0B0B0]">
                      No transactions match your current filters or search.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredSales.map((sale, index) => (
                      <div
                        key={sale.id}
                        className="border border-[#E4E8EE] dark:border-[#333333] rounded-lg overflow-hidden"
                      >
                        {/* Sale Summary */}
                        <div
                          onClick={() => toggleSaleDetails(sale.id)}
                          className="p-4 bg-white dark:bg-[#1E1E1E] hover:bg-[#F7FAFC] dark:hover:bg-[#262626] cursor-pointer transition-colors"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <span className="text-sm font-semibold text-[#1F2739] dark:text-[#FFFFFF]">
                                  Sale #{sale.id}
                                </span>
                                <span
                                  className={`px-2 py-1 text-xs font-medium rounded ${
                                    sale.payment_method === "cash"
                                      ? "bg-[#E9F6F1] dark:bg-[#0C8657]/20 text-[#0C8657] dark:text-[#22C55E]"
                                      : "bg-[#EFF6FF] dark:bg-[#3B82F6]/20 text-[#3B82F6] dark:text-[#60A5FA]"
                                  }`}
                                >
                                  {sale.payment_method === "cash" ? "Cash" : "Card"}
                                </span>
                              </div>
                              <div className="flex items-center gap-4 text-xs text-[#5D667E] dark:text-[#B0B0B0]">
                                <span className="flex items-center gap-1">
                                  <Calendar size={12} />
                                  {formatDate(sale.created_at)}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Package size={12} />
                                  {calculateTotalItems(sale.items)} items
                                </span>
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="text-2xl font-bold text-[#0C8657] dark:text-[#22C55E]">
                                ${parseFloat(sale.total_amount).toFixed(2)}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Sale Details (Expandable) */}
                        {expandedSale === sale.id &&
                          sale.items &&
                          sale.items.length > 0 && (
                            <div className="border-t border-[#E4E8EE] dark:border-[#333333] bg-[#F7FAFC] dark:bg-[#262626] p-4">
                              <h5 className="text-sm font-semibold text-[#1F2739] dark:text-[#FFFFFF] mb-3">
                                Items Purchased
                              </h5>
                              <div className="space-y-2">
                                {sale.items.map(
                                  (item, itemIndex) =>
                                    item && (
                                      <div
                                        key={itemIndex}
                                        className="flex justify-between items-center text-sm"
                                      >
                                        <div className="flex-1">
                                          <span className="text-[#1F2739] dark:text-[#FFFFFF] font-medium">
                                            {item.product_name || "Unknown Product"}
                                          </span>
                                          <span className="text-[#5D667E] dark:text-[#B0B0B0] ml-2">
                                            x {item.quantity}
                                          </span>
                                        </div>
                                        <div className="text-[#1F2739] dark:text-[#FFFFFF] font-medium">
                                          ${( parseFloat(item.price_at_sale) * parseInt(item.quantity) ).toFixed(2)}
                                        </div>
                                      </div>
                                    ),
                                )}
                              </div>
                            </div>
                          )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </>
          )}
        </main>
      </div>
    </div>
  );
}
