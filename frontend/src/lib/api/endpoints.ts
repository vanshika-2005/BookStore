/**
 * Centralized backend Route Handler paths. Components and pages must not
 * hardcode these strings; use the API service modules instead.
 */

export const API_ENDPOINTS = {
  auth: {
    register: '/api/auth/register',
    verifyOtp: '/api/auth/verify-otp',
    resendOtp: '/api/auth/resend-otp',
    login: '/api/auth/login',
    logout: '/api/auth/logout',
    me: '/api/auth/me',
    google: '/api/auth/google',
    forgotPassword: '/api/auth/forgot-password',
    verifyResetOtp: '/api/auth/verify-reset-otp',
    resetPassword: '/api/auth/reset-password',
    resendResetPassword: '/api/auth/reset-password/resend',
  },
  books: {
    list: '/api/books',
    byId: (id: string | number) => `/api/books/${encodeURIComponent(String(id))}`,
    byIsbn: (isbn: string) => `/api/books/isbn/${encodeURIComponent(isbn)}`,
    related: '/api/books/related',
  },
  adminBooks: {
    list: '/api/admin/books',
    byId: (id: string | number) => `/api/admin/books/${encodeURIComponent(String(id))}`,
    uploadCover: '/api/admin/books/upload',
  },
  cart: {
    root: '/api/cart',
    item: (itemId: string | number) => `/api/cart/${encodeURIComponent(String(itemId))}`,
  },
  wishlist: {
    root: '/api/wishlist',
    item: (bookId: string | number) => `/api/wishlist/${encodeURIComponent(String(bookId))}`,
  },
  orders: {
    root: '/api/orders',
    byId: (id: string) => `/api/orders/${encodeURIComponent(id)}`,
  },
  addresses: {
    root: '/api/addresses',
    byId: (id: string) => `/api/addresses/${encodeURIComponent(id)}`,
  },
  account: {
    root: '/api/account',
    recent: '/api/account/recent',
  },
  library: {
    gutendex: '/api/gutendex',
    ebookDownload: '/api/ebooks/download',
  },
  system: {
    health: '/api/health',
    openapi: '/openapi.json',
  },
} as const;
