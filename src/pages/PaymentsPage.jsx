import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, ArrowLeft, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { useShop } from '../context/MyShopContext';
import { useGetPaymentHistoryByUserId } from '../services/payment-service';

export default function PaymentsPage() {
  const { user, isUserLoading } = useShop();
  const navigate = useNavigate();
  const {
    data: paymentHistoryData,
    isLoading: isPaymentHistoryLoading,
    isError: isPaymentHistoryError
  } = useGetPaymentHistoryByUserId(user?.id);
  const paymentHistory = Array.isArray(paymentHistoryData) ? paymentHistoryData : [];
  const isLoading = isUserLoading || isPaymentHistoryLoading;

  // Wait for the profile to load before deciding the visitor isn't logged in
  useEffect(() => {
    if (!isUserLoading && !user) { navigate('/login'); return; }
  }, [user, isUserLoading, navigate]);

  const getStatusBadge = (status) => {
    return (
      <span className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border ${
        status === 'success' ? 'text-green-400 bg-green-400/10 border-green-400/20' : status === 'failed' ? 'text-red-400 bg-red-400/10 border-red-400/20' : 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20'
      }`}>
        {status === 'success' ? <CheckCircle size={14} /> : status === 'failed' ? <XCircle size={14} /> : <AlertCircle size={14} />} {status}
      </span>
    );
  };

  const formatDate= (isoString)=>{
    const date=new Date(isoString).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return date;
  }

  const toTitleCase= (str = '')=>{
    return str.split("_").map((word)=>{
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(); 
    }).join(" ")
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white pt-6 pb-20 px-4 md:px-8">
      <div className="max-w-4xl mx-auto">
        
        <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-gray-400 hover:text-white transition mb-6 group">
          <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" /> Back
        </button>

        <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
          <CreditCard className="text-green-400" /> Payment History
        </h1>
        <p className="text-gray-400 mb-8">View all your financial transactions.</p>

        <div className="bg-[#1a1a1a] rounded-xl border border-white/5 overflow-hidden">
          
          {/* HEADER: Hidden on Mobile, Visible on Desktop */}
          <div className="hidden md:grid grid-cols-5 gap-4 p-4 bg-white/5 text-sm font-bold text-gray-300 border-b border-white/10">
            <div>Payment ID</div>
            <div>Reference ID</div>
            <div>Date</div>
            <div>Method</div>
            <div className="text-right">Amount & Status</div>
          </div>

          <div className="divide-y divide-white/5">
            
            {/* SKELETON */}
            {isLoading ? (
               Array.from({ length: 5 }).map((_, i) => (
                 <div key={i} className="p-4 flex flex-col md:grid md:grid-cols-4 gap-4 items-start md:items-center animate-pulse">
                   <div className="w-full space-y-1">
                      <div className="h-3 w-16 bg-gray-800 rounded md:hidden"></div>
                      <div className="h-4 w-32 bg-gray-800 rounded"></div>
                   </div>
                   <div className="w-full space-y-1">
                      <div className="h-3 w-10 bg-gray-800 rounded md:hidden"></div>
                      <div className="h-4 w-24 bg-gray-800 rounded"></div>
                   </div>
                   <div className="w-full space-y-1">
                      <div className="h-3 w-16 bg-gray-800 rounded md:hidden"></div>
                      <div className="h-4 w-32 bg-gray-800 rounded"></div>
                   </div>
                   <div className="w-full flex flex-row md:flex-col justify-between md:items-end gap-2 mt-2 md:mt-0">
                      <div className="h-6 w-20 bg-gray-800 rounded"></div>
                      <div className="h-6 w-20 bg-gray-800 rounded-full"></div>
                   </div>
                 </div>
               ))
            ) : isPaymentHistoryError ? (
              <div className="p-8 text-center text-red-300">
                Could not load payment history. Please try again later.
              </div>
            ) : (
              // REAL DATA
              paymentHistory.map((payment,index) => (
                <div key={index} className="p-4 flex flex-col md:grid md:grid-cols-5 gap-4 items-start md:items-center hover:bg-white/5 transition">
                  {/* Column 1: Payment Id */}
                  <div className="w-full">
                    {/* LABEL VISIBLE ONLY ON MOBILE */}
                    <span className="md:hidden text-xs text-gray-500 font-bold uppercase tracking-wider block mb-1">Payment ID</span>
                    <p className="font-mono text-sm text-gray-300">{payment.payment_id}</p>
                  </div>

                  {/* Column 1: Reference */}
                  <div className="w-full">
                    {/* LABEL VISIBLE ONLY ON MOBILE */}
                    <span className="md:hidden text-xs text-gray-500 font-bold uppercase tracking-wider block mb-1">Reference ID</span>
                    <p className="font-mono text-sm text-gray-300">{payment.reference}</p>
                  </div>

                  {/* Column 2: Date */}
                  <div className="w-full">
                    <span className="md:hidden text-xs text-gray-500 font-bold uppercase tracking-wider block mb-1">Date</span>
                    <p className="text-sm text-gray-400">{formatDate(payment.created_at)}</p>
                  </div>

                  {/* Column 3: Method */}
                  <div className="w-full">
                    <span className="md:hidden text-xs text-gray-500 font-bold uppercase tracking-wider block mb-1">Payment Method</span>
                    <p className="text-sm text-gray-300">{toTitleCase(payment.payment_method)}</p>
                  </div>

                  {/* Column 4: Amount & Status */}
                  <div className="w-full flex flex-row md:flex-col justify-between md:items-end gap-2 mt-2 md:mt-0 pt-2 md:pt-0 border-t border-white/5 md:border-none">
                    <div>
                        <span className="md:hidden text-xs text-gray-500 font-bold uppercase tracking-wider block mb-1">Amount</span>
                    <p className="font-bold text-white text-lg md:text-base">₵{Number(payment.amount || 0).toFixed(2)}</p>
                    </div>
                    <div>{getStatusBadge(payment.payment_status)}</div>
                  </div>

                </div>
              ))
            )}
          </div>
        </div>

        {!isLoading && !isPaymentHistoryError && paymentHistory.length === 0 && (
          <div className="text-center py-20 bg-[#1a1a1a] rounded-xl border border-white/5 mt-4">
             <CreditCard size={48} className="mx-auto text-gray-600 mb-4 opacity-50" />
             <p className="text-gray-500">No payment history found.</p>
          </div>
        )}

        {!isLoading && paymentHistory.length > 0 && (
          <div className="mt-8 flex items-start gap-3 bg-blue-500/10 p-4 rounded-xl border border-blue-500/20">
            <AlertCircle className="text-blue-400 shrink-0" size={20} />
            <p className="text-sm text-blue-200">
              Transactions are secured. If you notice any discrepancies, contact support immediately.
            </p>
          </div>
        )}

      </div>
    </div>
  );
}
