// Backend API base URL - change this to your deployed backend URL
const API_BASE_URL = import.meta.env.VITE_API_URL;
// console.log('API Base URL:', API_BASE_URL); // Debug log

class ApiClient {
  constructor() {
    if (!API_BASE_URL) {
      throw new Error('VITE_API_URL is not defined');
    }
    this.baseURL = API_BASE_URL;
  }

  async getAuthHeaders() {
    const token = this.getStoredToken();
    if (token) {
      return {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      };
    }
    return {
      'Content-Type': 'application/json',
    };
  }

  getStoredToken() {
    if (typeof window === 'undefined') return null;
    // Try to get token from localStorage first, then sessionStorage
    return localStorage.getItem('auth_token') || sessionStorage.getItem('auth_token');
  }

  storeToken(token) {
    if (typeof window === 'undefined') return;
    // Store token in localStorage for persistence
    localStorage.setItem('auth_token', token);
  }

  clearToken() {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('auth_token');
    sessionStorage.removeItem('auth_token');
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`;
    const headers = await this.getAuthHeaders();

    const config = {
      headers: {
        ...headers,
        ...options.headers,
      },
      ...options,
    };

    try {
      const response = await fetch(url, config);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Network error' }));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`API request failed: ${endpoint}`, error);
      throw error;
    }
  }

  // Products API
  async getProducts(params = {}) {
    const queryString = new URLSearchParams(params).toString();
    const endpoint = `/api/products${queryString ? `?${queryString}` : ''}`;
    return this.request(endpoint);
  }

  async getProduct(id) {
    return this.request(`/api/products/${id}`);
  }

  async createProduct(productData) {
    return this.request('/api/products', {
      method: 'POST',
      body: JSON.stringify(productData),
    });
  }

  async updateProduct(id, productData) {
    return this.request(`/api/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(productData),
    });
  }

  async deleteProduct(id) {
    return this.request(`/api/products/${id}`, {
      method: 'DELETE',
    });
  }

  async getProductByBarcode(barcode) {
    return this.request(`/api/products/barcode/${barcode}`);
  }

  // Sales API
  async getSales(params = {}) {
    const queryString = new URLSearchParams(params).toString();
    const endpoint = `/api/sales${queryString ? `?${queryString}` : ''}`;
    return this.request(endpoint);
  }

  async createSale(saleData) {
    return this.request('/api/sales', {
      method: 'POST',
      body: JSON.stringify(saleData),
    });
  }

  // Auth API
  async getAuthToken() {
    return this.request('/api/auth/token');
  }

  async signIn(credentials) {
    const response = await this.request('/api/auth/callback/credentials-signin', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    if (response.sessionToken) {
      this.storeToken(response.sessionToken);
    }
    return response;
  }

  async signUp(userData) {
    const response = await this.request('/api/auth/callback/credentials-signup', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
    if (response.sessionToken) {
      this.storeToken(response.sessionToken);
    }
    return response;
  }

  async signOut() {
    try {
      await this.request('/api/auth/signout', {
        method: 'POST',
      });
    } catch (err) {
      console.error('Server-side signout failed but local token will be cleared anyway!', err);
    } finally {
      // This runs no matter what happens (success or error)
      this.clearToken();
    }
  }

  // Health check
  async healthCheck() {
    return this.request('/api/health');
  }
}

export const apiClient = new ApiClient();
export default apiClient;