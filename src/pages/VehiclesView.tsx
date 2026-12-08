import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../services/currency';
import { FuelModal } from '../components/modals/FuelModal';
import { IsoIcon } from '../ui';
import {
  Car,
  Fuel,
  Plus,
  Gauge,
  Calendar,
  Trash2,
  TrendingDown,
} from 'lucide-react';

export const VehiclesView: React.FC = () => {
  const { vehicles, fuelRecords, wallets, softDeleteRecord } = useFinance();

  const [isFuelModalOpen, setIsFuelModalOpen] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('ALL');

  const activeVehicles = vehicles.filter((v) => !v.isDeleted);
  const activeFuelRecords = fuelRecords.filter((f) => {
    if (f.isDeleted) return false;
    if (selectedVehicleId !== 'ALL' && f.vehicleId !== selectedVehicleId) return false;
    return true;
  });

  const totalFuelSpendPaise = activeFuelRecords.reduce((sum, f) => sum + f.totalAmountPaise, 0);
  const totalLitres = activeFuelRecords.reduce((sum, f) => sum + f.quantityLitres, 0);
  const averagePricePerLitrePaise =
    totalLitres > 0 ? Math.round(totalFuelSpendPaise / totalLitres) : 0;

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            FLEET & FUEL EXPENDITURE
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
            Vehicle & Fuel Manager
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Track refills, mileage calculations, and vehicle-wise maintenance
          </p>
        </div>

        <button
          onClick={() => setIsFuelModalOpen(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-[14px] bg-gradient-to-b from-[#FF8C00] to-[#EA580C] hover:opacity-95 text-white text-xs font-semibold shadow-md shadow-[#EA580C]/20 transition-all"
        >
          <Fuel className="w-4 h-4 stroke-[2.4]" />
          Add Fuel Log
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-[20px] bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5">
          <span className="text-xs font-semibold text-slate-400">Total Fuel Spend</span>
          <h3 className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
            {formatCurrency(totalFuelSpendPaise, { showPaise: false })}
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">Across all logged refills</p>
        </div>

        <div className="rounded-[20px] bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5">
          <span className="text-xs font-semibold text-slate-400">Total Fuel Consumed</span>
          <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {totalLitres.toFixed(1)} L
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">Total volume refueled</p>
        </div>

        <div className="rounded-[20px] bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5">
          <span className="text-xs font-semibold text-slate-400">Average Rate</span>
          <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {formatCurrency(averagePricePerLitrePaise)} / L
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">Average price paid per litre</p>
        </div>
      </div>

      {/* Vehicles Cards & Filter */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
          REGISTERED VEHICLES
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {activeVehicles.map((v) => {
            const isSelected = selectedVehicleId === v.id;
            const vehicleSpend = fuelRecords
              .filter((f) => !f.isDeleted && f.vehicleId === v.id)
              .reduce((acc, f) => acc + f.totalAmountPaise, 0);

            return (
              <div
                key={v.id}
                onClick={() => setSelectedVehicleId(isSelected ? 'ALL' : v.id)}
                className={`p-5 rounded-[20px] border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-amber-50/40 dark:bg-[#0D0E14] border-amber-500 shadow-md ring-2 ring-amber-500/20'
                    : 'bg-white dark:bg-[#050609] border-slate-100/80 dark:border-white/[0.09] shadow-soft-card hover:shadow-soft-card-hover'
                }`}
              >
                <div className="flex items-center gap-3 mb-3">
                  <IsoIcon icon={Car} theme="iso-orange" size="md" variant="filled" />
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">{v.name}</h4>
                    <span className="text-[10px] text-slate-400 font-semibold uppercase">
                      {v.type} • {v.fuelType}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between text-xs">
                  <span className="text-slate-400">Total Spent:</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatCurrency(vehicleSpend, { showPaise: false })}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Fuel Log Table */}
      <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Fuel Refill Logs
          </h3>
          {selectedVehicleId !== 'ALL' && (
            <button
              onClick={() => setSelectedVehicleId('ALL')}
              className="text-xs text-amber-600 font-semibold hover:underline"
            >
              Show All Vehicles
            </button>
          )}
        </div>

        {activeFuelRecords.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No fuel logs found for this vehicle.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                  <th className="pb-3 font-semibold">Date</th>
                  <th className="pb-3 font-semibold">Vehicle</th>
                  <th className="pb-3 font-semibold text-right">Quantity</th>
                  <th className="pb-3 font-semibold text-right">Rate / Litre</th>
                  <th className="pb-3 font-semibold text-right">Odometer</th>
                  <th className="pb-3 font-semibold">Wallet</th>
                  <th className="pb-3 font-semibold text-right">Total Amount</th>
                  <th className="pb-3 font-semibold text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {activeFuelRecords.map((f) => {
                  const vehicle = vehicles.find((v) => v.id === f.vehicleId);
                  const wallet = wallets.find((w) => w.id === f.walletId);

                  return (
                    <tr key={f.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                      <td className="py-3.5 text-slate-500 whitespace-nowrap">{f.date}</td>
                      <td className="py-3.5 font-bold text-slate-900 dark:text-white">
                        {vehicle?.name || 'Vehicle'}
                      </td>
                      <td className="py-3.5 text-right font-semibold text-slate-700 dark:text-slate-300">
                        {f.quantityLitres} L
                      </td>
                      <td className="py-3.5 text-right text-slate-500">
                        {formatCurrency(f.pricePerLitrePaise)}
                      </td>
                      <td className="py-3.5 text-right text-slate-600 dark:text-slate-300">
                        {f.odometerReadingKm ? `${f.odometerReadingKm} km` : '—'}
                      </td>
                      <td className="py-3.5 text-slate-500">{wallet?.name || 'Wallet'}</td>
                      <td className="py-3.5 text-right font-bold text-rose-600 text-sm">
                        -{formatCurrency(f.totalAmountPaise)}
                      </td>
                      <td className="py-3.5 text-center">
                        <button
                          onClick={() => softDeleteRecord('fuel', f.id)}
                          title="Move to Recycle Bin"
                          className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <FuelModal isOpen={isFuelModalOpen} onClose={() => setIsFuelModalOpen(false)} />
    </div>
  );
};
