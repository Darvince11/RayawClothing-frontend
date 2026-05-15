import { Routes, Route } from 'react-router-dom';
import { CheckCircle, AlertCircle } from 'lucide-react';
import { useShop } from './context/MyShopContext'; 

import MainLayout from './layouts/MainLayout';
import HomePage from './pages/HomePage';
import ProductDetailsPage from './pages/ProductDetailsPage';
import CartPage from './pages/CartPage'; 
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import OrdersPage from './pages/OrdersPage';    
import PaymentsPage from './pages/PaymentsPage';
import ConfirmOrderPage from './pages/ConfirmOrderPage';

// --- The Global Notification Component ---
const GlobalNotification = () => {
  const { notification } = useShop();

  // If no message, show nothing
  if (!notification) return null;

  return (
    <div className={`fixed top-10 left-1/2 -translate-x-1/2 px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-5 z-[100] border border-white/10
      ${notification.type === 'error' ? 'bg-red-500/90 text-white' : 'bg-green-500/90 text-white'}
    `}>
       {notification.type === 'error' ? <AlertCircle size={24} /> : <CheckCircle size={24} />}
       <span className="font-bold text-sm md:text-base">{notification.message}</span>
    </div>
  );
};

function App() {
  return (
    <>
      {/* This Popup will now float above EVERY page */}
      <GlobalNotification />
      
      <Routes>
        <Route path="/" element={<MainLayout />}>
          <Route index element={<HomePage />} />
          <Route path="product/:id" element={<ProductDetailsPage />} />
          
        
          <Route path="cart" element={<CartPage />} />
          <Route path="/confirm-order" element={<ConfirmOrderPage />} />
        </Route>

        <Route path="orders" element={<OrdersPage />} />
        <Route path="payments" element={<PaymentsPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
      </Routes>
    </>
  );
}

export default App;