import React, { useState, useEffect } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import { playExpenseAddedSound } from '../../utils/soundEffects';

interface FuelModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FuelModal: React.FC<FuelModalProps> = ({ isOpen, onClose }) => {
  const { vehicles, wallets, addFuelRecord } = useFinance();
  const activeWallets = wallets.filter((w) => !w.isArchived && !w.isDeleted);
  const activeVehicles = vehicles.filter((v) => !v.isDeleted);
  const todayStr = new Date().toISOString().split('T')[0];

  const [vehicleId, setVehicleId] = useState('');
  const [fuelType, setFuelType] = useState('petrol');
  const [quantityLitres, setQuantityLitres] = useState('');
  const [pricePerLitre, setPricePerLitre] = useState('100');
  const [totalAmount, setTotalAmount] = useState('');
  const [odometerReadingKm, setOdometerReadingKm] = useState('');
  const [date, setDate] = useState(todayStr);
  const [walletId, setWalletId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (activeVehicles.length > 0) {
        setVehicleId(activeVehicles[0].id);
        setFuelType(activeVehicles[0].fuelType);
      }
      if (activeWallets.length > 0) setWalletId(activeWallets[0].id);
      setError('');
    }
  }, [isOpen, activeVehicles.length, activeWallets.length]);

  // When quantity or price per litre changes, sync total
  const handleQuantityChange = (val: string) => {
    setQuantityLitres(val);
    const qty = parseFloat(val);
    const rate = parseFloat(pricePerLitre);
    if (!isNaN(qty) && !isNaN(rate)) {
      setTotalAmount((qty * rate).toFixed(2));
    }
  };

  const handlePricePerLitreChange = (val: string) => {
    setPricePerLitre(val);
    const qty = parseFloat(quantityLitres);
    const rate = parseFloat(val);
    if (!isNaN(qty) && !isNaN(rate)) {
      setTotalAmount((qty * rate).toFixed(2));
    }
  };

  const handleTotalAmountChange = (val: string) => {
    setTotalAmount(val);
    const tot = parseFloat(val);
    const rate = parseFloat(pricePerLitre);
    if (!isNaN(tot) && !isNaN(rate) && rate > 0) {
      setQuantityLitres((tot / rate).toFixed(2));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const qty = parseFloat(quantityLitres);
    const totalPaise = rupeesToPaise(totalAmount);
    const ratePaise = rupeesToPaise(pricePerLitre);

    if (qty <= 0 || isNaN(qty)) {
      setError('Please enter a valid quantity of litres.');
      return;
    }
    if (totalPaise <= 0) {
      setError('Total amount must be greater than zero.');
      return;
    }
    if (!vehicleId) {
      setError('Please select a vehicle.');
      return;
    }
    if (!walletId) {
      setError('Please select a payment wallet.');
      return;
    }

    const odo = odometerReadingKm ? parseFloat(odometerReadingKm) : undefined;

    try {
      setIsSubmitting(true);
      await addFuelRecord({
        vehicleId,
        fuelType,
        quantityLitres: qty,
        pricePerLitrePaise: ratePaise,
        totalAmountPaise: totalPaise,
        odometerReadingKm: odo,
        date,
        walletId,
        paymentMethod,
        notes,
      });

      playExpenseAddedSound();

      setQuantityLitres('');
      setTotalAmount('');
      setOdometerReadingKm('');
      setNotes('');
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to record fuel');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Fuel Record"
      subtitle="Track petrol/diesel refills, mileage, and vehicle expenses"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-medium border border-rose-100 dark:border-rose-900/40">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Vehicle *
            </label>
            <select
              value={vehicleId}
              onChange={(e) => {
                setVehicleId(e.target.value);
                const v = activeVehicles.find((vec) => vec.id === e.target.value);
                if (v) setFuelType(v.fuelType);
              }}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {activeVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.fuelType})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Fuel Type *
            </label>
            <select
              value={fuelType}
              onChange={(e) => setFuelType(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="petrol">Petrol</option>
              <option value="diesel">Diesel</option>
              <option value="cng">CNG</option>
              <option value="electric">Electric (EV Charging)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Quantity (Litres) *
            </label>
            <input
              type="number"
              step="any"
              min="0.1"
              required
              placeholder="10.5"
              value={quantityLitres}
              onChange={(e) => handleQuantityChange(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Price / Litre (₹) *
            </label>
            <input
              type="number"
              step="any"
              min="1"
              required
              placeholder="100.00"
              value={pricePerLitre}
              onChange={(e) => handlePricePerLitreChange(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Total Amount (₹) *
            </label>
            <input
              type="number"
              step="any"
              min="1"
              required
              placeholder="1050.00"
              value={totalAmount}
              onChange={(e) => handleTotalAmountChange(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Odometer Reading (Km)
            </label>
            <input
              type="number"
              step="any"
              placeholder="e.g. 24500"
              value={odometerReadingKm}
              onChange={(e) => setOdometerReadingKm(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              A. Source Account / Wallet *
            </label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {activeWallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} (₹{(w.currentBalancePaise / 100).toFixed(0)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              B. Payment Method / App *
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="POP UPI">POP UPI</option>
              <option value="PhonePe">PhonePe</option>
              <option value="Paytm">Paytm</option>
              <option value="Google Pay">Google Pay</option>
              <option value="UPI">Other UPI App</option>
              <option value="Cash">Cash</option>
              <option value="FamPay">FamPay</option>
              <option value="SBI YONO">SBI YONO</option>
              <option value="Debit Card">Debit Card</option>
              <option value="Credit Card">Credit Card</option>
              <option value="Net Banking">Net Banking</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Date *
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Fuel Station / Notes
            </label>
            <input
              type="text"
              placeholder="e.g. Indian Oil Pump, Full tank"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-2xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#141720] transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-5 py-2 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-md shadow-amber-500/20 transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Saving...' : 'Add Fuel Log'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
