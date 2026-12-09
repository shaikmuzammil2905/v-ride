import React, { useState, useEffect } from 'react';
import { Wallet, Plus, ArrowUpRight, ArrowDownLeft, ArrowLeft, ShieldCheck, CheckCircle2, CreditCard, ChevronRight, MapPin, Navigation, Bike, Package, UtensilsCrossed, User, Phone, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { openRazorpayCheckout, apiRequest } from '../../services/api';

export const WalletScreen = ({ onBack }) => {
  const { currentUser, setCurrentUser, addMoneyToWallet } = useApp();
  const [showAddModal, setShowAddModal] = useState(false);
  const [topupAmount, setTopupAmount] = useState('500');
  const [amountError, setAmountError] = useState('');
  const [autoPayEnabled, setAutoPayEnabled] = useState(() => localStorage.getItem('vride_autopay') === '1');
  const [isPaying, setIsPaying] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState('');

  const [transactions, setTransactions] = useState([]);
  const [selectedTx, setSelectedTx] = useState(null);

  useEffect(() => {
    const uid = currentUser?.id || 'usr_srilatha';
    const fetchWallet = () => {
      apiRequest(`/wallet?userId=${encodeURIComponent(uid)}`).then((res) => {
        if (res?.success) {
          if (res.balance !== undefined && res.balance !== null) {
            setCurrentUser((prev) => ({ ...prev, walletBalance: Number(res.balance) }));
          }
          if (Array.isArray(res.transactions)) {
            setTransactions(res.transactions);
          }
        }
      });
    };
    fetchWallet();
    const onFocus = () => fetchWallet();
    window.addEventListener('focus', onFocus);
    const interval = setInterval(fetchWallet, 4000);
    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(interval);
    };
  }, [currentUser?.id]);

  const handleRazorpayTopup = () => {
    const amt = Number(topupAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setAmountError('Please enter a valid amount greater than ₹0.');
      return;
    }
    setAmountError('');
    setIsPaying(true);
    setPaymentStatus('');

    openRazorpayCheckout({
      amount: amt,
      name: 'V RIDE Wallet',
      description: `Add ₹${amt} to V RIDE Wallet`,
      purpose: 'wallet_topup',
      user: currentUser,
      onSuccess: async (res) => {
        setIsPaying(false);
        const uid = currentUser?.id || 'usr_srilatha';
        if (res.walletBalance !== undefined && res.walletBalance !== null) {
          setCurrentUser((prev) => ({ ...prev, walletBalance: Number(res.walletBalance) }));
        }
        const refreshed = await apiRequest(`/wallet?userId=${encodeURIComponent(uid)}`);
        if (refreshed?.success) {
          if (refreshed.balance !== undefined) {
            setCurrentUser((prev) => ({ ...prev, walletBalance: Number(refreshed.balance) }));
          }
          if (Array.isArray(refreshed.transactions)) {
            setTransactions(refreshed.transactions);
          }
        }
        setShowAddModal(false);
        setPaymentStatus(`₹${amt} added via Razorpay (${res.paymentId})!`);
      },
      onFailure: (errMsg) => {
        setIsPaying(false);
        setPaymentStatus(errMsg || 'Payment cancelled');
      }
    });
  };

  return (
    <div className="flex flex-col bg-[#f8f9fa] pb-2 select-none">
      <div className="bg-[#0b0e14] text-white px-5 py-4 border-b-4 border-[#FFD600] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 rounded-full glass-btn-dark text-white active:scale-95"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h1 className="text-base font-black text-white">V RIDE Wallet & Payments</h1>
            <p className="text-[10px] text-gray-300">Powered by Razorpay Secure Checkout</p>
          </div>
        </div>
        <span className="text-[10px] font-black bg-[#FFD600] text-black px-2.5 py-0.5 rounded-full">
          SECURE PAY
        </span>
      </div>

      <div className="p-4 space-y-4">
        {paymentStatus && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{paymentStatus}</span>
          </div>
        )}

        {/* Balance Card */}
        <div className="rounded-3xl bg-black text-white p-5 shadow-xl relative overflow-hidden">
          <div className="flex justify-between items-start relative z-10">
            <div>
              <span className="text-xs text-gray-400 font-semibold block">Available Balance</span>
              <p className="text-3xl font-black mt-1 text-[#FFD600]">
                ₹{Number(currentUser?.walletBalance ?? 0)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-[#FFD600] text-black flex items-center justify-center font-black">
              V
            </div>
          </div>

          <div className="mt-5 flex gap-2 relative z-10">
            <button
              onClick={() => setShowAddModal(true)}
              className="glass-btn-yellow flex-1 py-2.5 rounded-xl text-black font-extrabold text-xs flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Add Money (Razorpay)</span>
            </button>
            <button
              onClick={() => {
                const next = !autoPayEnabled;
                setAutoPayEnabled(next);
                localStorage.setItem('vride_autopay', next ? '1' : '0');
                setPaymentStatus(
                  next
                    ? 'Wallet Auto-Pay enabled — rides, parcels & food orders will default to Wallet.'
                    : 'Wallet Auto-Pay disabled.'
                );
              }}
              className={`px-4 py-2.5 rounded-xl font-bold text-xs transition ${autoPayEnabled ? 'bg-emerald-600 text-white' : 'bg-neutral-800 text-gray-200 hover:bg-neutral-700'
                }`}
            >
              {autoPayEnabled ? 'Auto-Pay ON' : 'Auto-Pay'}
            </button>
          </div>

          <div className="absolute -right-6 -bottom-6 w-32 h-32 bg-yellow-400/10 rounded-full blur-xl pointer-events-none"></div>
        </div>

        {/* Transactions Section */}
        <div className="space-y-2.5">
          <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Recent Transactions</h2>
          <div className="space-y-2">
            {transactions.map(tx => (
              <button
                key={tx.id}
                type="button"
                onClick={() => setSelectedTx(tx)}
                className="w-full text-left p-3.5 rounded-2xl bg-white border border-gray-100 shadow-xs flex items-center justify-between hover:border-[#FFD600] hover:bg-amber-50/20 transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 pr-2">
                  <div className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center ${tx.type === 'credit' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                    }`}>
                    {tx.type === 'credit' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-xs text-gray-900 truncate">{tx.title}</h4>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="text-[10px] text-gray-400">{tx.date}</span>
                      {tx.razorpay_order_id && tx.type === 'debit' && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-600">
                          Via Razorpay
                        </span>
                      )}
                      {tx.status === 'refunded' && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                          Credited to Wallet
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`text-xs font-black ${tx.type === 'credit' ? 'text-green-600' : 'text-gray-900'}`}>
                    {tx.type === 'credit' ? `+₹${tx.amount}` : `-₹${tx.amount}`}
                  </span>
                  <ChevronRight className="w-4 h-4 text-gray-300" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Add Money Razorpay Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-2xl p-5 pb-6 shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-extrabold text-sm text-gray-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#FFD600]" />
                <span>Add Money via Razorpay</span>
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-gray-400 font-bold">✕</button>
            </div>

            <div className="space-y-2">
              <label className="text-xs text-gray-500 font-medium">Enter Amount (₹)</label>
              <input
                type="number"
                min="1"
                value={topupAmount}
                onChange={(e) => { setTopupAmount(e.target.value); setAmountError(''); }}
                className="w-full text-2xl font-black text-gray-900 px-3 py-2 border border-gray-200 rounded-xl focus:outline-none"
              />
              {amountError && <p className="text-[11px] font-bold text-red-600">{amountError}</p>}
              <div className="flex gap-2">
                {['100', '250', '500', '1000'].map(amt => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setAmountError('');
                      setTopupAmount(String((Number(topupAmount) || 0) + Number(amt)));
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-700"
                  >
                    +₹{amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-yellow-50 border border-yellow-200 text-[10px] text-gray-700 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>UPI, Cards, NetBanking & Wallets supported via Razorpay.</span>
            </div>

            <button
              onClick={handleRazorpayTopup}
              disabled={isPaying}
              className="glass-btn-yellow w-full py-3 rounded-2xl text-black font-black text-xs disabled:opacity-60"
            >
              {isPaying ? 'Opening Razorpay...' : `Pay Now ₹${topupAmount} with Razorpay`}
            </button>
          </div>
        </div>
      )}
      {/* Transaction & Related Ride Details Modal */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-[1100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedTx(null)}
        >
          <div
            className="bg-white w-full max-w-sm rounded-t-3xl sm:rounded-2xl p-5 pb-6 shadow-2xl space-y-4 max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-2.5 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${selectedTx.type === 'credit' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                  {selectedTx.type === 'credit' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-gray-900 leading-tight">{selectedTx.title}</h3>
                  <p className="text-[11px] text-gray-400">{selectedTx.date}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-100 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Amount</p>
                <p className={`text-2xl font-black ${selectedTx.type === 'credit' ? 'text-green-600' : 'text-gray-900'}`}>
                  {selectedTx.type === 'credit' ? `+₹${selectedTx.amount}` : `-₹${selectedTx.amount}`}
                </p>
              </div>
              <div className="text-right space-y-1">
                <span className="inline-block text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                  {selectedTx.status || 'paid'}
                </span>
                <p className="text-[10px] font-semibold text-gray-500">
                  {selectedTx.razorpay_order_id && selectedTx.type === 'debit'
                    ? 'Paid via Razorpay (Not deducted from Wallet)'
                    : selectedTx.type === 'credit'
                      ? 'Added to V RIDE Wallet'
                      : 'Deducted from V RIDE Wallet'}
                </p>
              </div>
            </div>

            {selectedTx.relatedDetails && (
              <div className="space-y-3 p-3.5 rounded-2xl border border-yellow-200 bg-yellow-50/40">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-gray-900 flex items-center gap-1.5">
                    {selectedTx.relatedDetails.kind === 'ride' && <Bike className="w-4 h-4 text-amber-600" />}
                    {selectedTx.relatedDetails.kind === 'parcel' && <Package className="w-4 h-4 text-amber-600" />}
                    {selectedTx.relatedDetails.kind === 'food' && <UtensilsCrossed className="w-4 h-4 text-amber-600" />}
                    <span className="capitalize">{selectedTx.relatedDetails.kind} Details</span>
                  </span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${selectedTx.relatedDetails.status === 'cancelled'
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : selectedTx.relatedDetails.status === 'refunded'
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-white border-gray-200 text-gray-700'
                    }`}>
                    {selectedTx.relatedDetails.status === 'refunded' ? 'Cancelled · Refunded' : selectedTx.relatedDetails.status}
                  </span>
                </div>

                <div className="text-[11px] text-gray-500 font-mono">
                  ID: #{selectedTx.relatedDetails.id}
                </div>

                {(selectedTx.relatedDetails.pickup || selectedTx.relatedDetails.drop) && (
                  <div className="space-y-2 text-xs">
                    {selectedTx.relatedDetails.pickup && (
                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[10px] font-bold text-gray-400 uppercase block">Pickup</span>
                          <span className="text-gray-800 font-medium leading-snug">{selectedTx.relatedDetails.pickup}</span>
                        </div>
                      </div>
                    )}
                    {selectedTx.relatedDetails.drop && (
                      <div className="flex items-start gap-2">
                        <Navigation className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[10px] font-bold text-gray-400 uppercase block">Drop</span>
                          <span className="text-gray-800 font-medium leading-snug">{selectedTx.relatedDetails.drop}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {selectedTx.relatedDetails.kind === 'food' && (
                  <div className="space-y-1.5 text-xs">
                    <p className="font-bold text-gray-900">{selectedTx.relatedDetails.restaurantName}</p>
                    {selectedTx.relatedDetails.deliveryAddress && (
                      <p className="text-gray-600 text-[11px]">{selectedTx.relatedDetails.deliveryAddress}</p>
                    )}
                    {Array.isArray(selectedTx.relatedDetails.items) && selectedTx.relatedDetails.items.length > 0 && (
                      <div className="pt-1 border-t border-yellow-200/70 space-y-0.5">
                        {selectedTx.relatedDetails.items.map((it, idx) => (
                          <div key={idx} className="flex justify-between text-[11px] text-gray-700">
                            <span>{it.qty || it.quantity || 1}x {it.name}</span>
                            <span className="font-semibold">₹{Number(it.price || 0) * Number(it.qty || it.quantity || 1)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-yellow-200/70 text-[11px]">
                  {selectedTx.relatedDetails.vehicleType && (
                    <div>
                      <span className="text-gray-400 block text-[10px]">Vehicle</span>
                      <span className="font-bold text-gray-800 capitalize">{selectedTx.relatedDetails.vehicleType}</span>
                    </div>
                  )}
                  {(selectedTx.relatedDetails.distanceKm || selectedTx.relatedDetails.durationMins) && (
                    <div>
                      <span className="text-gray-400 block text-[10px]">Trip</span>
                      <span className="font-bold text-gray-800">
                        {selectedTx.relatedDetails.distanceKm ? `${selectedTx.relatedDetails.distanceKm} km` : ''}
                        {selectedTx.relatedDetails.durationMins ? ` · ${selectedTx.relatedDetails.durationMins} mins` : ''}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-gray-400 block text-[10px]">Order Fare</span>
                    <span className="font-bold text-gray-800">
                      ₹{selectedTx.relatedDetails.fare ?? selectedTx.relatedDetails.total ?? selectedTx.amount}
                    </span>
                  </div>
                  {selectedTx.relatedDetails.paymentMethod && (
                    <div>
                      <span className="text-gray-400 block text-[10px]">Payment Mode</span>
                      <span className="font-bold text-gray-800">{selectedTx.relatedDetails.paymentMethod}</span>
                    </div>
                  )}
                </div>

                {selectedTx.relatedDetails.riderName && (
                  <div className="pt-2 border-t border-yellow-200/70 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-gray-500" />
                      <div>
                        <span className="font-bold text-gray-900 block">{selectedTx.relatedDetails.riderName}</span>
                        {selectedTx.relatedDetails.riderVehicle && (
                          <span className="text-[10px] text-gray-500">{selectedTx.relatedDetails.riderVehicle}</span>
                        )}
                      </div>
                    </div>
                    {selectedTx.relatedDetails.riderPhone && (
                      <span className="text-[11px] font-semibold text-gray-600 flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        {selectedTx.relatedDetails.riderPhone}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5 text-[11px] text-gray-500 bg-gray-50 p-3 rounded-xl">
              <div className="flex justify-between">
                <span>Transaction ID</span>
                <span className="font-mono font-semibold text-gray-800">{selectedTx.id}</span>
              </div>
              {selectedTx.razorpay_order_id && (
                <div className="flex justify-between">
                  <span>Razorpay Order</span>
                  <span className="font-mono text-gray-700">{selectedTx.razorpay_order_id}</span>
                </div>
              )}
              {selectedTx.razorpay_payment_id && (
                <div className="flex justify-between">
                  <span>Razorpay Payment</span>
                  <span className="font-mono text-gray-700">{selectedTx.razorpay_payment_id}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WalletScreen;
