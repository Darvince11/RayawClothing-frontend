import { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import {
  loginAPI,
  registerAPI,
  verifyEmailAPI,
  resendCodeAPI,
  fetchProductsAPI,
  fetchUserCartAPI,
  addCartItemAPI,
  updateCartItemAPI,
  removeCartItemAPI
} from '../services/fetch';
import { useCurrentUser, CURRENT_USER_KEY } from '../services/user-service';

const ShopContext = createContext();

// Email of a user who signed up but hasn't verified yet (survives a page refresh)
export const PENDING_EMAIL_KEY = 'pending_verification_email';
export const PENDING_USER_ID_KEY = 'pending_verification_user_id';
const GUEST_CART_KEY = 'rayaw_guest_cart';

// Prefer the server's message; fall back for network errors
const getErrorMessage = (error, fallback) => {
  if (error.response) return error.response.data?.message || error.response.data?.error || fallback;
  if (error.isAxiosError) return fallback;
  return error.message || fallback;
};

// Backend user record -> the shape the UI uses
const toAppUser = (u) => ({
  id: u.id,
  first_name: u.first_name || "",
  last_name: u.last_name || "",
  email: u.email,
  phone: u.phone_number || "",
});

const normalizeCartItem = (item) => ({
  id: item.product_id ?? item.id,
  cart_id: item.cart_id,
  name: item.product_name ?? item.name,
  description: item.product_description ?? item.description ?? '',
  price: Number(item.price) || 0,
  image: item.image_url ?? item.image ?? '',
  selectedSize: item.size ?? item.selectedSize ?? 'One Size',
  color: item.color ?? '',
  quantity: Number(item.quantity) || 1,
  currency: item.currency ?? 'GHS'
});

const sameCartLine = (a, b) =>
  a.id != null && b.id != null && String(a.id) === String(b.id) &&
  (a.selectedSize ?? a.size ?? 'One Size') === (b.selectedSize ?? b.size ?? 'One Size') &&
  (a.color ?? '') === (b.color ?? '');

const getCartItemsFromResponse = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  if (Array.isArray(response?.cart)) return response.cart;
  if (Array.isArray(response?.data?.cart)) return response.data.cart;
  return [];
};

export const ShopProvider = ({ children }) => {
  const queryClient = useQueryClient();

  // --- 1. USER STATE ---
  // The profile comes from the database (GET /auth/user) whenever we hold an access token.
  const [isLoggedIn, setIsLoggedIn] = useState(() => !!localStorage.getItem('access_token'));
  const [authUserId, setAuthUserId] = useState(() => {
    const storedId = localStorage.getItem('user_id');
    if (storedId) return storedId;

    try {
      const cachedUser = JSON.parse(localStorage.getItem('user') || 'null');
      return cachedUser?.id != null ? String(cachedUser.id) : null;
    } catch {
      return null;
    }
  });
  const { data: currentUser, isLoading: isUserQueryLoading } = useCurrentUser(
    isLoggedIn && !!authUserId,
    authUserId
  );
  const user = useMemo(
    () => (isLoggedIn && currentUser ? toAppUser(currentUser) : null),
    [isLoggedIn, currentUser]
  );
  const isUserLoading = isLoggedIn && isUserQueryLoading;

  // The profile used to be cached in localStorage; remove that stale copy
  useEffect(() => {
    if (authUserId) localStorage.setItem('user_id', String(authUserId));
    localStorage.removeItem('user');
  }, [authUserId]);

  // --- 2. CART STATE (With Persistence) ---
  const [cart, setCart] = useState(() => {
    try {
      const sessionCart = sessionStorage.getItem(GUEST_CART_KEY);
      if (sessionCart && sessionCart !== 'undefined') {
        localStorage.removeItem('rayaw_cart');
        return JSON.parse(sessionCart);
      }

      // Migrate carts saved by the previous localStorage implementation.
      const legacyCart = localStorage.getItem('rayaw_cart');
      if (legacyCart && legacyCart !== 'undefined') {
        sessionStorage.setItem(GUEST_CART_KEY, legacyCart);
        localStorage.removeItem('rayaw_cart');
        return JSON.parse(legacyCart);
      }

      return [];
    } catch (error) {
      console.error("Cart load error:", error);
      return [];
    }
  });
  const cartRef = useRef(cart);
  cartRef.current = cart;
  const cartSyncUserRef = useRef(null);
  const pendingQuantityUpdatesRef = useRef(new Map());

  useEffect(() => () => {
    for (const timer of pendingQuantityUpdatesRef.current.values()) {
      clearTimeout(timer);
    }
    pendingQuantityUpdatesRef.current.clear();
  }, []);

  useEffect(() => {
    const isAuthenticated = isLoggedIn && !!authUserId;
    if (isAuthenticated) return;

    if (cart.length > 0) {
      sessionStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
    } else {
      sessionStorage.removeItem(GUEST_CART_KEY);
    }
  }, [cart, isLoggedIn, authUserId]);

  const [notification, setNotification] = useState(null); 

  // --- INFINITE SCROLL PRODUCTS ---
  const { 
    data, 
    fetchNextPage, 
    hasNextPage, 
    isFetchingNextPage,
    isLoading 
  } = useInfiniteQuery({
    queryKey: ['products'],
    queryFn: fetchProductsAPI,
    getNextPageParam: (lastPage) => lastPage?.meta?.next_cursor || undefined,
    staleTime: 1000 * 60 * 5, 
  });

  const products = data?.pages?.flatMap(page => {
    const rawProducts = page?.data || [];
    return rawProducts.map(item => ({
      id: item.id,
      name: item.product_name,           
      description: item.product_description,
      price: item.price,
      image: item.image_url,             
      category: item.category,
      status: item.product_status
    }));
  }) || [];

  // --- EXPOSED NOTIFICATION FUNCTION ---
  const showNotification = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000); 
  };

  // Merge the guest cart into the account cart once after login or app reload.
  useEffect(() => {
    if (!isLoggedIn || !authUserId || cartSyncUserRef.current === authUserId) return;

    cartSyncUserRef.current = authUserId;

    const syncCart = async () => {
      try {
        const response = await fetchUserCartAPI(authUserId);
        const serverCart = getCartItemsFromResponse(response).map(normalizeCartItem);
        const mergedCart = [...serverCart];

        for (const guestItem of cartRef.current) {
          const existingIndex = mergedCart.findIndex((item) => sameCartLine(item, guestItem));
          if (existingIndex >= 0 && mergedCart[existingIndex].cart_id != null) {
            const updatedQuantity = mergedCart[existingIndex].quantity + guestItem.quantity;
            await updateCartItemAPI(mergedCart[existingIndex].cart_id, updatedQuantity);
            mergedCart[existingIndex] = { ...mergedCart[existingIndex], quantity: updatedQuantity };
            continue;
          }

          const addedResponse = await addCartItemAPI({
            user_id: authUserId,
            product_id: guestItem.id,
            quantity: guestItem.quantity,
            size: guestItem.selectedSize,
            color: guestItem.color
          });
          const addedData = addedResponse?.data ?? addedResponse;
          mergedCart.push({ ...guestItem, cart_id: addedData?.cart_id });
        }

        setCart(mergedCart);
        sessionStorage.removeItem(GUEST_CART_KEY);
      } catch (error) {
        cartSyncUserRef.current = null;
        console.error('Cart synchronization failed:', error);
        showNotification('Could not sync your cart. Your guest cart is still saved.', 'error');
      }
    };

    syncCart();
  }, [isLoggedIn, authUserId]);

  // --- HELPER: HANDLE AUTH SUCCESS ---
  const handleAuthSuccess = (responseData, method) => {
    const authData = responseData?.data ?? {};
    const { user_info, access_token, refresh_token } = authData;
    const userId = user_info?.id ?? authData.user_id ?? responseData?.user_id;

    if (!access_token || userId == null) {
      throw new Error("Invalid server response: Missing access token or user ID.");
    }

    localStorage.setItem('access_token', access_token);
    if (refresh_token) localStorage.setItem('refresh_token', refresh_token);
    localStorage.setItem('user_id', String(userId));
    setAuthUserId(String(userId));

    // Show the login response's details straight away, then replace them
    // with the database copy from GET /auth/user
    if (user_info) queryClient.setQueryData([...CURRENT_USER_KEY, String(userId)], user_info);
    queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
    setIsLoggedIn(true);

    const displayName =
      user_info?.first_name ||
      user_info?.last_name ||
      user_info?.email?.split('@')[0] ||
      "Customer";

    showNotification(
      method === 'login' ? `Welcome back, ${displayName}!` : `Email verified. Welcome, ${displayName}!`,
      "success"
    );
    return true;
  };

  const login = async (email, password) => {
    try {
      const response = await loginAPI(email, password);
      if (!response.success) {
         throw new Error(response.message || "Login failed");
      }
      return handleAuthSuccess(response, 'login');
    } catch (error) {
      if (error.response && error.response.status === 401) {
        showNotification("Invalid email or password", "error");
        return false;
      }
      const msg = error.response?.data?.message || "Login failed. Please check your connection.";
      showNotification(msg, "error");
      return false;
    }
  };

  const register = async (userData) => {
    try {
      const response = await registerAPI(userData);

      const userId = response?.user_id ?? response?.data?.user_id;
      if (userId == null) {
        throw new Error('Signup response did not include a user ID.');
      }

      // Don't log in yet: the user must verify their email first.
      sessionStorage.setItem(PENDING_EMAIL_KEY, userData.email);
      sessionStorage.setItem(PENDING_USER_ID_KEY, String(userId));
      showNotification("We sent a verification code to your email.", "success");
      return { ...response, user_id: userId };

    } catch (error) {
      console.error("Register Error:", error);
      showNotification(getErrorMessage(error, "Signup failed."), "error");
      return false;
    }
  };

  // --- VERIFY EMAIL ---
  // Returns 'loggedIn' (server sent tokens), 'verified' (user must log in), or false.
  const verifyEmail = async (userId, code) => {
    try {
      const response = await verifyEmailAPI(userId, code);

      if (!response.success) {
        throw new Error(response.message || "Verification failed.");
      }

      sessionStorage.removeItem(PENDING_EMAIL_KEY);
      sessionStorage.removeItem(PENDING_USER_ID_KEY);

      if (response.data?.access_token && response.data?.user_info) {
        handleAuthSuccess(response, 'verify');
        return 'loggedIn';
      }

      showNotification("Email verified! Please log in.", "success");
      return 'verified';

    } catch (error) {
      console.error("Verify Error:", error);
      showNotification(getErrorMessage(error, "Invalid or expired code."), "error");
      return false;
    }
  };

  const resendCode = async (email) => {
    try {
      const response = await resendCodeAPI(email);

      if (!response.success) {
        throw new Error(response.message || "Could not resend the code.");
      }

      showNotification("A new code has been sent to your email.", "success");
      return true;

    } catch (error) {
      console.error("Resend Error:", error);
      showNotification(getErrorMessage(error, "Could not resend the code."), "error");
      return false;
    }
  };

  const logout = () => {
    for (const timer of pendingQuantityUpdatesRef.current.values()) clearTimeout(timer);
    pendingQuantityUpdatesRef.current.clear();
    setIsLoggedIn(false);
    queryClient.removeQueries({ queryKey: CURRENT_USER_KEY });
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user_id');
    setAuthUserId(null);
    cartSyncUserRef.current = null;
    setCart([]);
    sessionStorage.removeItem(GUEST_CART_KEY);
    showNotification("Logged out.", "success");
  };

  const addToCart = async (product, size, color = '') => {
    if (!product?.id) return;

    const newItem = { ...product, selectedSize: size, color: color || '', quantity: 1 };
    const existing = cartRef.current.find((item) => sameCartLine(item, newItem));
    const quantity = (existing?.quantity ?? 0) + 1;
    const isAuthenticated = isLoggedIn && !!authUserId;

    if (isAuthenticated) {
      try {
        let cartId = existing?.cart_id;
        if (cartId != null) {
          await updateCartItemAPI(cartId, quantity);
        } else {
          const response = await addCartItemAPI({
            user_id: authUserId,
            product_id: product.id,
            quantity,
            size,
            color: color || ''
          });
          const addedData = response?.data ?? response;
          cartId = addedData?.cart_id;
        }

        setCart((prev) => existing
          ? prev.map((item) => sameCartLine(item, newItem)
            ? { ...item, quantity, cart_id: cartId ?? item.cart_id }
            : item)
          : [...prev, { ...newItem, cart_id: cartId }]
        );
        showNotification('Added to cart', 'success');
      } catch (error) {
        console.error('Add to account cart failed:', error);
        showNotification('Could not save this item to your account cart.', 'error');
      }
      return;
    }

    setCart((prev) => existing
      ? prev.map((item) => sameCartLine(item, newItem)
        ? { ...item, quantity: item.quantity + 1 }
        : item)
      : [...prev, newItem]
    );
    showNotification('Added to cart', 'success');
  };

  const removeFromCart = async (id, size, color = '') => {
    const item = cartRef.current.find((entry) =>
      String(entry.id) === String(id) && entry.selectedSize === size && (entry.color ?? '') === (color ?? '')
    );
    if (!item) return;

    if (isLoggedIn && authUserId) {
      if (item.cart_id == null) {
        showNotification('This cart item is missing its server ID. Refresh your cart and try again.', 'error');
        return;
      }
      const pendingTimer = pendingQuantityUpdatesRef.current.get(item.cart_id);
      if (pendingTimer) clearTimeout(pendingTimer);
      pendingQuantityUpdatesRef.current.delete(item.cart_id);
      try {
        await removeCartItemAPI(item.cart_id);
      } catch (error) {
        console.error('Remove account cart item failed:', error);
        showNotification('Could not remove this item from your account cart.', 'error');
        return;
      }
    }

    setCart((prev) => prev.filter((entry) => !sameCartLine(entry, item)));
  };

  const updateQuantity = (id, size, delta, color = '') => {
    const item = cartRef.current.find((entry) =>
      String(entry.id) === String(id) && entry.selectedSize === size && (entry.color ?? '') === (color ?? '')
    );
    if (!item) return;

    const quantity = Math.max(1, item.quantity + delta);
    if (isLoggedIn && authUserId) {
      if (item.cart_id == null) {
        showNotification('This cart item is missing its server ID. Refresh your cart and try again.', 'error');
        return;
      }

      const previousTimer = pendingQuantityUpdatesRef.current.get(item.cart_id);
      if (previousTimer) clearTimeout(previousTimer);

      const timer = setTimeout(async () => {
        pendingQuantityUpdatesRef.current.delete(item.cart_id);
        try {
          await updateCartItemAPI(item.cart_id, quantity);
        } catch (error) {
          console.error('Update account cart quantity failed:', error);
          showNotification('Could not save the latest cart quantity.', 'error');
        }
      }, 450);

      pendingQuantityUpdatesRef.current.set(item.cart_id, timer);
    }

    setCart((prev) => prev.map((entry) => sameCartLine(entry, item)
      ? { ...entry, quantity }
      : entry));
  };

  const getCartCount = () => cart.reduce((total, item) => total + item.quantity, 0);
  const getTotalPrice = () => cart.reduce((total, item) => total + (item.price * item.quantity), 0);
  const clearCart = async () => {
    for (const timer of pendingQuantityUpdatesRef.current.values()) clearTimeout(timer);
    pendingQuantityUpdatesRef.current.clear();
    if (isLoggedIn && authUserId) {
      try {
        if (cart.some((item) => item.cart_id == null)) {
          throw new Error('One or more server cart IDs are missing.');
        }
        await Promise.all(cart.map((item) => removeCartItemAPI(item.cart_id)));
      } catch (error) {
        console.error('Clear account cart failed:', error);
        showNotification('Could not clear your account cart.', 'error');
        return false;
      }
    }
    setCart([]);
    sessionStorage.removeItem(GUEST_CART_KEY);
    return true;
  };

  return (
    <ShopContext.Provider value={{ 
      user, isUserLoading, register, verifyEmail, resendCode, login, logout,
      products, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading,
      cart, addToCart, removeFromCart, updateQuantity, 
      getCartCount, getTotalPrice, clearCart, 
      notification, showNotification // <--- ADDED THIS SO YOU CAN USE IT!
    }}>
      {children}
    </ShopContext.Provider>
  );
};

export const useShop = () => useContext(ShopContext);
