import { Link } from 'react-router';
import { useEffect, useState } from 'react';
import { apiClient } from '@/utils/apiClient';
import { Package, DollarSign, TrendingUp, ShoppingCart } from 'lucide-react';

export default function Page() {
  const [stats, setStats] = useState({
    totalProducts: 0,
    lowStockCount: 0,
    todaySales: 0,
    totalRevenue: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardStats();
  }, []);

  const loadDashboardStats = async () => {
    try {
      setLoading(true);
      
      // Fetch products
      const products = await apiClient.getProducts();
      const totalProducts = products.length;
      const lowStockCount = products.filter(p => p.stock_quantity < 10).length;

      // Fetch sales
      const sales = await apiClient.getSales({ limit: 100 });
      
      // Calculate today's sales
      const today = new Date().toDateString();
      const todaySales = sales.filter(sale => {
        const saleDate = new Date(sale.created_at).toDateString();
        return saleDate === today;
      }).length;

      // Calculate total revenue from recent sales
      const totalRevenue = sales.reduce((sum, sale) => {
        return sum + parseFloat(sale.total_amount || 0);
      }, 0);

      setStats({
        totalProducts,
        lowStockCount,
        todaySales,
        totalRevenue
      });
    } catch (err) {
      console.error('Error loading dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <h1 className="lg:text-3xl sm:text-xl text-lg font-bold text-gray-900">POS System</h1>
            <nav className="space-x-4">
              <Link to="/inventory" className="lg:text-xl sm:text-lg text-sm text-blue-600 hover:text-blue-800">Inventory</Link>
              <Link to="/sales" className="lg:text-xl sm:text-lg text-sm text-blue-600 hover:text-blue-800">Sales</Link>
              <Link to="/account/signin" className="lg:text-xl sm:text-lg text-sm text-blue-600 hover:text-blue-800">Sign In</Link>
            </nav>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        {/* Stats Overview */}
        <div className="px-4 py-6 sm:px-0">
          <h2 className="text-2xl font-semibold text-gray-900 mb-6">Dashboard Overview</h2>
          
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-gray-500">Loading statistics...</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              {/* Total Products */}
              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <Package className="h-8 w-8 text-blue-600" />
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Total Products</dt>
                        <dd className="text-2xl font-bold text-gray-900">{stats.totalProducts}</dd>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>

              {/* Low Stock Alert */}
              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <TrendingUp className="h-8 w-8 text-orange-600" />
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Low Stock Items</dt>
                        <dd className="text-2xl font-bold text-gray-900">{stats.lowStockCount}</dd>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>

              {/* Today's Sales */}
              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <ShoppingCart className="h-8 w-8 text-green-600" />
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Today's Sales</dt>
                        <dd className="text-2xl font-bold text-gray-900">{stats.todaySales}</dd>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>

              {/* Total Revenue */}
              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <DollarSign className="h-8 w-8 text-purple-600" />
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Total Revenue</dt>
                        <dd className="text-2xl font-bold text-gray-900">${stats.totalRevenue.toFixed(2)}</dd>
                      </dl>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Quick Actions */}
          <div className="px-4 py-6 sm:px-0">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-blue-500 rounded-md flex items-center justify-center">
                        <span className="text-white text-sm font-medium">B</span>
                      </div>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Bills</dt>
                        <dd className="text-lg font-medium text-gray-900">Manage Bills</dd>
                      </dl>
                    </div>
                  </div>
                  <div className="mt-4">
                    <Link to="/billing" className="text-blue-600 hover:text-blue-800 text-sm font-medium">
                      Make a Bill →
                    </Link>
                  </div>
                </div>
              </div>

              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-yellow-500 rounded-md flex items-center justify-center">
                        <span className="text-white text-sm font-medium">I</span>
                      </div>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Inventory</dt>
                        <dd className="text-lg font-medium text-gray-900">Manage Products</dd>
                      </dl>
                    </div>
                  </div>
                  <div className="mt-4">
                    <Link to="/inventory" className="text-blue-600 hover:text-blue-800 text-sm font-medium">
                      View Inventory →
                    </Link>
                  </div>
                </div>
              </div>

              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-green-500 rounded-md flex items-center justify-center">
                        <span className="text-white text-sm font-medium">S</span>
                      </div>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Sales</dt>
                        <dd className="text-lg font-medium text-gray-900">Track Transactions</dd>
                      </dl>
                    </div>
                  </div>
                  <div className="mt-4">
                    <Link to="/sales" className="text-blue-600 hover:text-blue-800 text-sm font-medium">
                      View Sales →
                    </Link>
                  </div>
                </div>
              </div>

              <div className="bg-white overflow-hidden shadow rounded-lg">
                <div className="p-5">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 bg-purple-500 rounded-md flex items-center justify-center">
                        <span className="text-white text-sm font-medium">A</span>
                      </div>
                    </div>
                    <div className="ml-5 w-0 flex-1">
                      <dl>
                        <dt className="text-sm font-medium text-gray-500 truncate">Account</dt>
                        <dd className="text-lg font-medium text-gray-900">Sign In / Sign Up</dd>
                      </dl>
                    </div>
                  </div>
                  <div className="mt-4">
                    <Link to="/account/signin" className="text-blue-600 hover:text-blue-800 text-sm font-medium">
                      Go to Account →
                    </Link>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
