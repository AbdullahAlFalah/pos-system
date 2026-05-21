"use client";

import { useState } from "react";
import { useNavigate } from "react-router";
import { apiClient } from "@/utils/apiClient";

export default function SignUpPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      await apiClient.signUp({
        email,
        password,
        name,
      });

      // This keeps the DOM active just long enough for Chrome/Safari/1Password
      // to prompt "Would you like to save this password?"
      setTimeout(() => {
        navigate("/");
      }, 200); // 200 ms delay to allow password manager prompt to appear
    } catch (err) {
      setError(err.message || "Sign up failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            Create your account
          </h2>
        </div>

        <form
          name="signup-form"
          className="mt-8 space-y-6" 
          onSubmit={handleSubmit}
          autoComplete="on"
        >
          {/* This wrapper manages the full border radius around the input stack safely */}
          <div className="rounded-md shadow-sm border border-gray-300 divide-y divide-gray-300 overflow-hidden">

            {/* Full Name */}
            <div className="relative">

              <div>
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  aria-label="Full Name"
                  className="appearance-none block w-full px-3 py-3 border-none placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:z-10 sm:text-sm"
                  placeholder="Full Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                />
              </div>

              {/* Email Address */}
              <div className="relative">
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  aria-label="Email Address"
                  className="appearance-none block w-full px-3 py-3 border-none placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:z-10 sm:text-sm"
                  placeholder="Email Address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username" 
                />
              </div>

              {/* Password */}
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  aria-label="Password"
                  className="appearance-none block w-full px-3 py-3 border-none placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:z-10 sm:text-sm"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>

            </div>
          </div>

          {error && (
            <div className="text-red-600 text-sm text-center">{error}</div>
          )}

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50"
            >
              {loading ? "Creating account..." : "Sign up"}
            </button>
          </div>

          <div className="text-center">
            <a
              href="/account/signin"
              className="font-medium text-indigo-600 hover:text-indigo-500"
            >
              Already have an account? Sign in
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}