"use client";

import {
  ShoppingCart,
  Receipt,
  Package,
  FileText,
} from "lucide-react";
import { useNavigate, useLocation } from "react-router";
import { apiClient } from "@/utils/apiClient";

export default function Sidebar({ sidebarOpen, setSidebarOpen, logoText = "Dynamic Bar Logo" }) {
  const navigate = useNavigate();
  const location = useLocation();

  const linkClass = (path) =>
    `flex items-center gap-3 px-3 py-2 rounded-lg transition-colors
     ${
       location.pathname === path
         ? "bg-[#DFF3EA] dark:bg-[#0C8657]/20 text-[#0C8657] dark:text-[#22C55E]"
         : "text-[#5D667E] dark:text-[#B0B0B0] hover:bg-[#DFF3EA] dark:hover:bg-[#0C8657]/20 hover:text-[#0C8657] dark:hover:text-[#22C55E]"
     }`;

  return (
    <>
      {/* Backdrop (mobile only) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`
          fixed inset-y-0 left-0 z-50 w-64
          bg-white dark:bg-[#1E1E1E]
          border-r border-[#E4E8EE] dark:border-[#333333]
          transform transition-transform duration-300
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
          lg:static lg:translate-x-0
        `}
      >
        {/* Logo */}
        <div className="h-14 flex items-center px-4 bg-[#0C8657] text-white font-semibold text-xl">
          {logoText}
        </div>

        {/* Nav */}
        <nav className="p-4 space-y-2">
          <a href="/" className={linkClass("/")} onClick={() => setSidebarOpen(false)}>
            <ShoppingCart size={16} />
            <span className="font-medium">Dashboard</span>
          </a>

          <a href="/billing" className={linkClass("/billing")} onClick={() => setSidebarOpen(false)}>
            <Receipt size={16} />
            <span className="font-medium">Billing</span>
          </a>

          <a href="/inventory" className={linkClass("/inventory")} onClick={() => setSidebarOpen(false)}>
            <Package size={16} />
            <span className="font-medium">Inventory</span>
          </a>

          <a href="/sales" className={linkClass("/sales")} onClick={() => setSidebarOpen(false)}>
            <FileText size={16} />
            <span className="font-medium">Sales History</span>
          </a>
        </nav>

        {/* Logout */}
        <div className="p-4">
          <button
            onClick={async () => {
              await apiClient.signOut();
              navigate("/account/signin");
            }}
            className="w-full flex items-center gap-3 px-3 py-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg"
          >
            <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
            >
                <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
            </svg>
            <span className="font-medium">Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
