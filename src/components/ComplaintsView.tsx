import React, { useState, useMemo } from 'react';
import { Complaint, formatComplaintDate } from '../types';
import { PriorityBadge, StatusBadge, CategoryBadge } from './Badges';
import { CATEGORIES } from '../data/mockData';
import { Search, X, SlidersHorizontal } from 'lucide-react';

interface ComplaintsViewProps {
  complaints: Complaint[];
  onSelectComplaint: (complaint: Complaint) => void;
  isWarden: boolean;
}

const ComplaintTableRow: React.FC<{
  item: Complaint;
  onSelectComplaint: (complaint: Complaint) => void;
  isWarden: boolean;
}> = ({ item, onSelectComplaint, isWarden }) => {
  return (
    <tr
      onClick={() => onSelectComplaint(item)}
      className="hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors group"
    >
      <td className="py-3.5 px-4 font-mono font-bold text-xs text-slate-500">
        #{item.id.replace(/[^0-9]/g, '').slice(-3) || '01'}
      </td>
      <td className="py-3.5 px-4 max-w-xs">
        <div className="font-semibold text-slate-800 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
          {item.title}
        </div>
        <div className="text-xs text-slate-400 dark:text-slate-500 truncate mt-0.5">
          {formatComplaintDate(item)} · {item.desc}
        </div>
      </td>
      <td className="py-3.5 px-4">
        <div className="font-medium text-slate-800 dark:text-slate-200 text-xs">
          {item.student}
        </div>
        <div className="text-[11px] text-slate-400 font-mono">
          Room {item.room}
        </div>
      </td>
      <td className="py-3.5 px-4">
        <CategoryBadge category={item.category} />
      </td>
      <td className="py-3.5 px-4">
        <PriorityBadge priority={item.priority} size="sm" />
      </td>
      <td className="py-3.5 px-4">
        <StatusBadge status={item.status} size="sm" />
      </td>
      <td className="py-3.5 px-4 text-right">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelectComplaint(item);
          }}
          className="neu-btn px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
        >
          {isWarden ? 'Manage' : 'View'}
        </button>
      </td>
    </tr>
  );
};

const ComplaintMobileCard: React.FC<{
  item: Complaint;
  onSelectComplaint: (complaint: Complaint) => void;
  isWarden: boolean;
}> = ({ item, onSelectComplaint, isWarden }) => {
  return (
    <div
      onClick={() => onSelectComplaint(item)}
      className="p-4 space-y-2 neu-btn rounded-2xl mb-3 text-left transition-colors active:scale-[0.99] cursor-pointer"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-bold text-slate-500">
          #{item.id.replace(/[^0-9]/g, '').slice(-3) || '01'}
        </span>
        <div className="flex items-center gap-1.5">
          <PriorityBadge priority={item.priority} size="sm" />
          <StatusBadge status={item.status} size="sm" />
        </div>
      </div>

      <div>
        <h4 className="font-bold text-sm text-slate-800 dark:text-white leading-snug">
          {item.title}
        </h4>
        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
          {item.desc}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between pt-1 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <CategoryBadge category={item.category} />
          <span>Room {item.room}</span>
          <span>·</span>
          <span>{item.student}</span>
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onSelectComplaint(item);
          }}
          className="neu-inset-sm px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 rounded-lg cursor-pointer"
        >
          {isWarden ? 'Manage' : 'Details'}
        </button>
      </div>
    </div>
  );
};

export const ComplaintsView: React.FC<ComplaintsViewProps> = ({
  complaints,
  onSelectComplaint,
  isWarden,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const filtered = useMemo(() => {
    return complaints.filter((item) => {
      const matchesSearch =
        !searchQuery ||
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.desc.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.room.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.student.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.id.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
      const matchesPriority = priorityFilter === 'ALL' || item.priority === priorityFilter;
      const matchesCategory = categoryFilter === 'ALL' || item.category === categoryFilter;

      return matchesSearch && matchesStatus && matchesPriority && matchesCategory;
    });
  }, [complaints, searchQuery, statusFilter, priorityFilter, categoryFilter]);

  const hasActiveFilters =
    searchQuery !== '' ||
    statusFilter !== 'ALL' ||
    priorityFilter !== 'ALL' ||
    categoryFilter !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
    setCategoryFilter('ALL');
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-slate-300/40 dark:border-white/10">
        <div>
          <h2 className="font-syne text-2xl font-bold tracking-tight text-slate-800 dark:text-white">
            Complaints Directory
          </h2>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Filter, search, and audit hostel maintenance logs
          </div>
        </div>
        <div className="neu-inset-sm px-3 py-1 rounded-full text-xs font-mono font-semibold text-slate-600 dark:text-slate-300">
          Showing <strong>{filtered.length}</strong> of {complaints.length} tickets
        </div>
      </div>

      {/* Toolbar */}
      <div className="neu-card p-4 rounded-2xl space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, room (e.g. B-215), resident, ID..."
              className="w-full pl-10 pr-9 py-2 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filters Row */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            {/* Status Select */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="neu-btn px-3 py-2 text-xs font-semibold rounded-xl text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
            >
              <option value="ALL">Status: All</option>
              <option value="New">New</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolved">Resolved</option>
            </select>

            {/* Priority Select */}
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="neu-btn px-3 py-2 text-xs font-semibold rounded-xl text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
            >
              <option value="ALL">Priority: All</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>

            {/* Category Select */}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="neu-btn px-3 py-2 text-xs font-semibold rounded-xl text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
            >
              <option value="ALL">Category: All</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="neu-btn px-3 py-2 text-xs font-bold text-rose-500 rounded-xl hover:text-rose-600 transition-colors whitespace-nowrap cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Complaints List Container */}
      <div className="neu-card p-4 sm:p-6 rounded-3xl overflow-hidden">
        {filtered.length > 0 ? (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-300/40 dark:border-white/10 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Ticket</th>
                    <th className="py-3 px-4">Complaint Title</th>
                    <th className="py-3 px-4">Student & Room</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-white/5 text-sm">
                  {filtered.map((item) => (
                    <ComplaintTableRow
                      key={item.id}
                      item={item}
                      onSelectComplaint={onSelectComplaint}
                      isWarden={isWarden}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-2">
              {filtered.map((item) => (
                <ComplaintMobileCard
                  key={item.id}
                  item={item}
                  onSelectComplaint={onSelectComplaint}
                  isWarden={isWarden}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="py-14 px-4 text-center">
            <div className="w-12 h-12 neu-icon-well text-slate-400 mx-auto flex items-center justify-center mb-3">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <h4 className="font-syne text-base font-bold text-slate-800 dark:text-slate-200">
              No matching complaints
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-1 mb-4">
              Try adjusting your search terms or clearing active filters
            </p>
            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="neu-btn px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 rounded-xl cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
