import { Link } from 'react-router';

export default function Page() {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <h1 className="text-3xl font-bold text-gray-900">POS System 1</h1>
            <nav className="space-x-4">
              <Link to="/inventory" className="text-blue-600 hover:text-blue-800">Inventory</Link>
              <Link to="/sales" className="text-blue-600 hover:text-blue-800">Sales</Link>
              <Link to="/account/signin" className="text-blue-600 hover:text-blue-800">Sign In</Link>
            </nav>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="bg-white overflow-hidden shadow rounded-lg">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <div className="w-8 h-8 bg-blue-500 rounded-md flex items-center justify-center">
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
      </main>
    </div>
  );
}
