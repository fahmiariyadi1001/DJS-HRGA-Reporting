import React from 'react';
import { Search, RotateCcw } from 'lucide-react';
import type { AnalyticsSnapshot, GlobalFilterState } from '../types/hrga';

interface GlobalFilterBarProps {
  filters: GlobalFilterState;
  options: AnalyticsSnapshot['filterOptions'];
  onChange: (next: GlobalFilterState) => void;
}

export const GlobalFilterBar: React.FC<GlobalFilterBarProps> = ({ filters, options, onChange }) => {
  const isDirty =
    filters.periodKey !== 'ALL' ||
    filters.department !== 'ALL' ||
    filters.classification !== 'ALL' ||
    filters.employmentStatus !== 'ALL' ||
    filters.searchQuery.trim() !== '';

  return (
    <div className="bg-white border-b border-slate-200 px-4 lg:px-6 py-2.5 sm:py-3 no-print">
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-end sm:items-center gap-2 sm:gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0 sm:min-w-[160px]">
          <label htmlFor="filter-period" className="text-[11px] sm:text-xs font-medium text-slate-500 whitespace-nowrap">
            Periode
          </label>
          <select
            id="filter-period"
            value={filters.periodKey}
            onChange={(e) => onChange({ ...filters, periodKey: e.target.value })}
            className="w-full sm:w-auto text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 sm:px-2.5 focus:outline-none focus:border-blue-600"
          >
            <option value="ALL">Semua Periode ({options.periods.length} Bln)</option>
            {options.periods.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0 sm:min-w-[160px]">
          <label htmlFor="filter-dept" className="text-[11px] sm:text-xs font-medium text-slate-500 whitespace-nowrap">
            Departemen
          </label>
          <select
            id="filter-dept"
            value={filters.department}
            onChange={(e) => onChange({ ...filters, department: e.target.value })}
            className="w-full sm:w-auto text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 sm:px-2.5 focus:outline-none focus:border-blue-600"
          >
            <option value="ALL">Semua Departemen</option>
            {options.departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
          <label htmlFor="filter-class" className="text-[11px] sm:text-xs font-medium text-slate-500 whitespace-nowrap">
            Klasifikasi
          </label>
          <select
            id="filter-class"
            value={filters.classification}
            onChange={(e) => onChange({ ...filters, classification: e.target.value })}
            className="w-full sm:w-auto text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 sm:px-2.5 focus:outline-none focus:border-blue-600"
          >
            <option value="ALL">Semua Klasifikasi</option>
            {options.classifications.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
          <label htmlFor="filter-status" className="text-[11px] sm:text-xs font-medium text-slate-500 whitespace-nowrap">
            Status Kerja
          </label>
          <select
            id="filter-status"
            value={filters.employmentStatus}
            onChange={(e) => onChange({ ...filters, employmentStatus: e.target.value })}
            className="w-full sm:w-auto text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2 py-1.5 sm:px-2.5 focus:outline-none focus:border-blue-600"
          >
            <option value="ALL">Semua Status</option>
            {options.statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-2 sm:flex-1 sm:min-w-[200px] sm:max-w-xs sm:ml-auto">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={filters.searchQuery}
              onChange={(e) => onChange({ ...filters, searchQuery: e.target.value })}
              placeholder="Cari NIK atau nama karyawan..."
              aria-label="Cari NIK atau nama karyawan"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
          </div>

          {isDirty && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  periodKey: 'ALL',
                  department: 'ALL',
                  classification: 'ALL',
                  employmentStatus: 'ALL',
                  searchQuery: '',
                })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filter
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
