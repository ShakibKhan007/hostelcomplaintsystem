import React from 'react';
import { ComplaintPriority, ComplaintStatus, ComplaintCategory } from '../types';

export const PriorityBadge: React.FC<{ priority: ComplaintPriority; size?: 'sm' | 'md' }> = ({
  priority,
  size = 'md',
}) => {
  const padding = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-xs';

  switch (priority) {
    case 'High':
      return (
        <span className={`inline-flex items-center gap-1 font-mono font-bold rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/25 whitespace-nowrap shrink-0 ${padding}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
          High
        </span>
      );
    case 'Medium':
      return (
        <span className={`inline-flex items-center gap-1 font-mono font-bold rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 whitespace-nowrap shrink-0 ${padding}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Medium
        </span>
      );
    case 'Low':
      return (
        <span className={`inline-flex items-center gap-1 font-mono font-bold rounded-full bg-[#A67C52]/15 text-[#5C4033] dark:text-[#D9B382] border border-[#A67C52]/25 whitespace-nowrap shrink-0 ${padding}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-[#A67C52]" />
          Low
        </span>
      );
  }
};

export const StatusBadge: React.FC<{ status: ComplaintStatus; size?: 'sm' | 'md' }> = ({
  status,
  size = 'md',
}) => {
  const padding = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-xs';

  switch (status) {
    case 'New':
      return (
        <span className={`inline-flex items-center gap-1.5 font-mono font-bold rounded-full bg-[#A67C52]/15 text-[#5C4033] dark:text-[#D9B382] border border-[#A67C52]/30 whitespace-nowrap shrink-0 ${padding}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-[#A67C52] dark:bg-[#D9B382]" />
          New
        </span>
      );
    case 'Pending':
      return (
        <span className={`inline-flex items-center gap-1.5 font-mono font-bold rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 whitespace-nowrap shrink-0 ${padding}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Pending
        </span>
      );
    case 'In Progress':
      return (
        <span className={`inline-flex items-center gap-1.5 font-mono font-bold rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 whitespace-nowrap shrink-0 ${padding}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
          In Progress
        </span>
      );
    case 'Resolved':
      return (
        <span className={`inline-flex items-center gap-1.5 font-mono font-bold rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap shrink-0 ${padding}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Resolved
        </span>
      );
  }
};

export const CategoryBadge: React.FC<{ category: ComplaintCategory }> = ({ category }) => {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-lg neu-inset-sm font-mono text-[10px] font-bold text-[#5C4033] dark:text-[#D3C1AE] whitespace-nowrap shrink-0">
      {category}
    </span>
  );
};
