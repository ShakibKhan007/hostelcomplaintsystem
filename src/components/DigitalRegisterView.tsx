import React, { useState } from 'react';
import { Complaint, formatComplaintDate } from '../types';
import { PriorityBadge, StatusBadge, CategoryBadge } from './Badges';
import {
  Download,
  Trash2,
} from 'lucide-react';
import { EmptyRegisterModal } from './EmptyRegisterModal';

interface DigitalRegisterViewProps {
  complaints: Complaint[];
  onSelectComplaint: (complaint: Complaint) => void;
  onClearAllComplaints?: () => Promise<void> | void;
}

export const DigitalRegisterView: React.FC<DigitalRegisterViewProps> = ({
  complaints,
  onSelectComplaint,
  onClearAllComplaints,
}) => {
  const [showEmptyModal, setShowEmptyModal] = useState(false);

  const handleExportCSV = () => {
    if (complaints.length === 0) {
      alert('No complaints available in the digital register to export.');
      return;
    }

    const headers = [
      'Complaint ID',
      'Date',
      'Student Name',
      'Room Number',
      'Complaint Title',
      'Description',
      'Category',
      'Priority',
      'Status',
      'Assigned Staff',
      'Warden Notes',
    ];

    const escapeCSV = (val: string | undefined | null) => {
      let stringVal = String(val ?? '').replace(/"/g, '""').replace(/\n/g, ' ');
      // Neutralize CSV / formula injection (V-15)
      // Characters =, +, -, @, \t, \r can trigger dynamic execution in spreadsheet viewers
      if (/^[=+\-@\t\r]/.test(stringVal)) {
        stringVal = `'${stringVal}`;
      }
      return `"${stringVal}"`;
    };

    const rows = complaints.map((c) =>
      [
        c.id,
        formatComplaintDate(c),
        c.student,
        c.room,
        c.title,
        c.desc,
        c.category,
        c.priority,
        c.status,
        c.assignedTo || '',
        c.wardenNotes || '',
      ]
        .map(escapeCSV)
        .join(',')
    );

    const csvContent = '\ufeff' + [headers.map(escapeCSV).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Hostel_Complaint_Register_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & CSV Export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-300/40 dark:border-white/10">
        <div>
          <h2 className="font-syne text-2xl font-bold tracking-tight text-slate-800 dark:text-white">
            Digital Maintenance Register
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time hostel maintenance ledger & CSV export
          </p>
        </div>

        <div className="flex items-center gap-3">
          {onClearAllComplaints && (
            <button
              onClick={() => setShowEmptyModal(true)}
              className="neu-btn px-3.5 py-2 text-xs font-semibold text-rose-500 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Empty Register</span>
            </button>
          )}

          <button
            onClick={handleExportCSV}
            className="neu-btn-primary px-4 py-2 text-xs font-bold rounded-xl flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Full Digital Register Table */}
      <div className="neu-card p-6 rounded-3xl overflow-hidden space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-slate-300/40 dark:border-white/10">
          <span className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
            Total Recorded Entries: {complaints.length}
          </span>
          <span className="text-xs text-slate-400">
            Chronological Audit Log
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-300/40 dark:border-white/10 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Ticket</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4">Room</th>
                <th className="py-3 px-4">Complaint Title</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Priority</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Notes / Staff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-white/5 text-xs">
              {complaints.length > 0 ? (
                complaints
                  .slice()
                  .reverse()
                  .map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => onSelectComplaint(item)}
                      className="hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-800 dark:text-white">
                        #{item.id.replace(/[^0-9]/g, '').slice(-3) || '01'}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {formatComplaintDate(item)}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-800 dark:text-white whitespace-nowrap">
                        {item.student}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {item.room}
                      </td>
                      <td className="py-3.5 px-4 max-w-xs font-semibold text-slate-800 dark:text-white truncate">
                        {item.title}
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
                      <td className="py-3.5 px-4 text-slate-500 max-w-xs truncate">
                        {item.assignedTo || item.wardenNotes || '—'}
                      </td>
                    </tr>
                  ))
              ) : (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-xs text-slate-400">
                    No complaints recorded in the register yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {onClearAllComplaints && (
        <EmptyRegisterModal
          isOpen={showEmptyModal}
          onClose={() => setShowEmptyModal(false)}
          onConfirmClear={onClearAllComplaints}
          totalComplaints={complaints.length}
        />
      )}
    </div>
  );
};
