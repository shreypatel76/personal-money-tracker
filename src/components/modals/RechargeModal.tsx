import React, { useState, useEffect } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import { Smartphone, Zap, Wifi, Receipt, AlertCircle } from 'lucide-react';
import { playExpenseAddedSound } from '../../utils/soundEffects';

interface RechargeModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCategory?: 'mobile' | 'electricity' | 'wifi' | 'other_bill';
}

export const RechargeModal: React.FC<RechargeModalProps> = ({
  isOpen,
  onClose,
  defaultCategory = 'mobile',
}) => {
  const { wallets, addRechargeRecord } = useFinance();
  const activeWallets = wallets.filter((w) => !w.isArchived && !w.isDeleted);
  const todayStr = new Date().toISOString().split('T')[0];

  const [category, setCategory] = useState<'mobile' | 'electricity' | 'wifi' | 'other_bill'>(defaultCategory);
  const [mobileSubType, setMobileSubType] = useState<'prepaid' | 'postpaid'>('prepaid');

  // Fields
  const [phoneNumber, setPhoneNumber] = useState('');
  const [operator, setOperator] = useState('Jio');
  const [validityDays, setValidityDays] = useState('28');

  // Electricity
  const [billerName, setBillerName] = useState('Torrent Power');
  const [consumerNumber, setConsumerNumber] = useState('');

  // Wi-Fi
  const [wifiProvider, setWifiProvider] = useState('Airtel Xstream Fiber');
  const [customerId, setCustomerId] = useState('');

  // Other bill
  const [otherBillType, setOtherBillType] = useState('Gas');

  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr);
  const [billDueDate, setBillDueDate] = useState('');
  const [walletId, setWalletId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('POP UPI');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setCategory(defaultCategory);
      if (activeWallets.length > 0) setWalletId(activeWallets[0].id);
      setError('');
    }
  }, [isOpen, defaultCategory, activeWallets.length]);

  // Auto-calculate next due date when validity changes for mobile prepaid
  useEffect(() => {
    if (category === 'mobile' && mobileSubType === 'prepaid' && date && validityDays) {
      const d = new Date(date);
      const days = parseInt(validityDays, 10);
      if (!isNaN(days)) {
        d.setDate(d.getDate() + days);
        setBillDueDate(d.toISOString().split('T')[0]);
      }
    } else if (category === 'wifi' && date) {
      const d = new Date(date);
      d.setMonth(d.getMonth() + 1);
      setBillDueDate(d.toISOString().split('T')[0]);
    }
  }, [category, mobileSubType, date, validityDays]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const paise = rupeesToPaise(amount);
    if (paise <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }
    if (!walletId) {
      setError('Please select the funding Source Account.');
      return;
    }

    if (category === 'mobile' && !phoneNumber.trim()) {
      setError('Please enter a 10-digit mobile number.');
      return;
    }

    if (category === 'electricity' && !consumerNumber.trim()) {
      setError('Please enter your Electricity Consumer Number / Account ID.');
      return;
    }

    try {
      setIsSubmitting(true);
      await addRechargeRecord({
        type: category,
        billCategory: category === 'other_bill' ? (otherBillType.toLowerCase() as any) : category,
        subType: category === 'mobile' ? mobileSubType : undefined,
        phoneNumber: category === 'mobile' ? phoneNumber.trim() : undefined,
        operator: category === 'mobile' ? operator : undefined,
        wifiProvider: category === 'wifi' ? wifiProvider : undefined,
        customerId: category === 'wifi' ? customerId.trim() : undefined,
        consumerNumber: category === 'electricity' ? consumerNumber.trim() : category === 'other_bill' ? customerId.trim() : undefined,
        billerName: category === 'electricity' ? billerName : category === 'other_bill' ? billerName || otherBillType : undefined,
        billDueDate: billDueDate || undefined,
        amountPaise: paise,
        date,
        validityDays: category === 'mobile' && mobileSubType === 'prepaid' ? parseInt(validityDays, 10) || 28 : undefined,
        nextDueDate: billDueDate || undefined,
        walletId,
        paymentMethod,
        notes: notes.trim(),
      });

      playExpenseAddedSound();

      setAmount('');
      setPhoneNumber('');
      setConsumerNumber('');
      setCustomerId('');
      setNotes('');
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to record bill payment');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Record Recharge & Bill Payment"
      subtitle="Track mobile renewals and household utility payments"
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-medium border border-rose-100 dark:border-rose-900/40 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Category Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-[#0D0E14] text-xs font-semibold">
          <button
            type="button"
            onClick={() => setCategory('mobile')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl transition-all ${
              category === 'mobile'
                ? 'bg-white dark:bg-[#050609] text-brand-600 dark:text-brand-300 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Mobile
          </button>
          <button
            type="button"
            onClick={() => setCategory('electricity')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl transition-all ${
              category === 'electricity'
                ? 'bg-white dark:bg-[#050609] text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            Electricity
          </button>
          <button
            type="button"
            onClick={() => setCategory('wifi')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl transition-all ${
              category === 'wifi'
                ? 'bg-white dark:bg-[#050609] text-blue-600 dark:text-blue-400 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            Wi-Fi
          </button>
          <button
            type="button"
            onClick={() => setCategory('other_bill')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-xl transition-all ${
              category === 'other_bill'
                ? 'bg-white dark:bg-[#050609] text-purple-600 dark:text-purple-400 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            Other Bills
          </button>
        </div>

        {/* 1. MOBILE RECHARGE SPECIFIC */}
        {category === 'mobile' && (
          <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A0B10]/85 border border-slate-100 dark:border-white/[0.08]">
            {/* Prepaid vs Postpaid toggle */}
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Plan Type</span>
              <div className="inline-flex rounded-xl bg-slate-200 dark:bg-[#151822] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setMobileSubType('prepaid')}
                  className={`px-3 py-1 rounded-lg transition-all ${
                    mobileSubType === 'prepaid' ? 'bg-white dark:bg-[#050609] text-brand-600 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  Prepaid
                </button>
                <button
                  type="button"
                  onClick={() => setMobileSubType('postpaid')}
                  className={`px-3 py-1 rounded-lg transition-all ${
                    mobileSubType === 'postpaid' ? 'bg-white dark:bg-[#050609] text-brand-600 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  Postpaid
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. 9876543210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#050609] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Operator *
                </label>
                <select
                  value={operator}
                  onChange={(e) => setOperator(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#050609] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="Jio">Jio</option>
                  <option value="Airtel">Airtel</option>
                  <option value="Vi">Vi (Vodafone Idea)</option>
                  <option value="BSNL">BSNL</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            {mobileSubType === 'prepaid' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Plan Validity (Days)
                </label>
                <div className="flex gap-2">
                  {['28', '56', '84', '365'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setValidityDays(d)}
                      className={`flex-1 py-1 rounded-xl text-xs font-semibold transition-all border ${
                        validityDays === d
                          ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-950/60'
                          : 'border-slate-200 dark:border-white/[0.11] text-slate-600 dark:text-slate-400 bg-white dark:bg-[#050609]'
                      }`}
                    >
                      {d} Days
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. ELECTRICITY BILL SPECIFIC */}
        {category === 'electricity' && (
          <div className="space-y-3 p-3.5 rounded-2xl bg-amber-50/50 dark:bg-[#0A0B10]/85 border border-amber-100 dark:border-white/[0.08]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Electricity Board / Provider *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Torrent Power, Adani, BESCOM"
                  value={billerName}
                  onChange={(e) => setBillerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#050609] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Consumer Number / Account ID *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 100234589"
                  value={consumerNumber}
                  onChange={(e) => setConsumerNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#050609] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* 3. WI-FI & BROADBAND SPECIFIC */}
        {category === 'wifi' && (
          <div className="space-y-3 p-3.5 rounded-2xl bg-blue-50/50 dark:bg-[#0A0B10]/85 border border-blue-100 dark:border-white/[0.08]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ISP Provider *
                </label>
                <select
                  value={wifiProvider}
                  onChange={(e) => setWifiProvider(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#050609] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="Airtel Xstream Fiber">Airtel Xstream Fiber</option>
                  <option value="JioFiber">JioFiber</option>
                  <option value="ACT Fibernet">ACT Fibernet</option>
                  <option value="BSNL Bharat Fiber">BSNL Bharat Fiber</option>
                  <option value="Tata Play Fiber">Tata Play Fiber</option>
                  <option value="Hathway Broadband">Hathway Broadband</option>
                  <option value="Other ISP">Other ISP</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Account / Customer ID
                </label>
                <input
                  type="text"
                  placeholder="e.g. 0791234567"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#050609] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* 4. OTHER BILLS SPECIFIC */}
        {category === 'other_bill' && (
          <div className="space-y-3 p-3.5 rounded-2xl bg-purple-50/50 dark:bg-[#0A0B10]/85 border border-purple-100 dark:border-white/[0.08]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Utility Type *
                </label>
                <select
                  value={otherBillType}
                  onChange={(e) => setOtherBillType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#050609] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="Gas">Piped Gas / LPG</option>
                  <option value="Water">Water Bill</option>
                  <option value="DTH">DTH Cable TV</option>
                  <option value="Fastag">FASTag Recharge</option>
                  <option value="Municipal Tax">Municipal Property Tax</option>
                  <option value="Other Utility">Other Utility</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Biller / Board Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Adani Gas, Tata Play"
                  value={billerName}
                  onChange={(e) => setBillerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#050609] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* Amount & Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Bill / Recharge Amount (₹) *
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
                ₹
              </span>
              <input
                type="number"
                step="any"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 299"
                className="w-full pl-8 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Payment Date *
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        {/* 2 Separate Fields: A. Source Account & B. Payment Method (Requirement 3) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              A. Source Account (Where money came from) *
            </label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {activeWallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} (Bal: ₹{(w.currentBalancePaise / 100).toFixed(0)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              B. Payment Method / App (How you paid) *
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="POP UPI">POP UPI</option>
              <option value="PhonePe">PhonePe</option>
              <option value="Paytm">Paytm</option>
              <option value="Google Pay">Google Pay</option>
              <option value="FamPay">FamPay</option>
              <option value="Cash">Cash</option>
              <option value="SBI YONO">SBI YONO</option>
              <option value="UPI">Other UPI App</option>
              <option value="Debit Card">Debit Card</option>
              <option value="Credit Card">Credit Card</option>
              <option value="Net Banking">Net Banking</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        {/* Next Due / Expiry Date */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Next Due / Renewal Date (Optional)
          </label>
          <input
            type="date"
            value={billDueDate}
            onChange={(e) => setBillDueDate(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        {/* Submit */}
        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0D0E14] dark:hover:bg-[#161922] text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-5 py-2 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-md shadow-brand-500/20 transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Recording...' : 'Record Payment'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
