import React, { useState } from 'react';
import { Complaint, ComplaintStatus, StudentUser, formatComplaintDate } from '../types';
import { PriorityBadge, StatusBadge, CategoryBadge } from './Badges';
import { Search, FilePlus2, Home, Plus, Check, Image as ImageIcon } from 'lucide-react';
import { StudentPendingApprovalView } from './StudentPendingApprovalView';

interface StudentPortalViewProps {
  currentUser: StudentUser;
  complaints: Complaint[];
  onSelectComplaint: (complaint: Complaint) => void;
  onGoToSubmit: () => void;
}

function getStepState(status: ComplaintStatus) {
  switch (status) {
    case 'Resolved':
      return 4;
    case 'In Progress':
      return 3;
    case 'Pending':
      return 2;
    case 'New':
    default:
      return 1;
  }
}

export const StudentPortalView: React.FC<StudentPortalViewProps> = ({
  currentUser,
  complaints,
  onSelectComplaint,
  onGoToSubmit,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'resolved'>('all');

  if (currentUser.approvalStatus !== 'approved') {
    return (
      <StudentPendingApprovalView
        currentUser={currentUser}
        onEditProfile={onGoToSubmit}
      />
    );
  }

  const myComplaints = complaints.filter(
    (c) => c.studentId && c.studentId.toLowerCase() === currentUser.id.toLowerCase()
  );

  const activeCount = myComplaints.filter((c) => c.status !== 'Resolved').length;
  const resolvedCount = myComplaints.filter((c) => c.status === 'Resolved').length;

  const filteredComplaints = myComplaints
    .slice()
    .reverse()
    .filter((c) => {
      if (statusFilter === 'active' && c.status === 'Resolved') return false;
      if (statusFilter === 'resolved' && c.status !== 'Resolved') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          c.title.toLowerCase().includes(q) ||
          c.desc.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
        );
      }
      return true;
    });

  const blockLabel = currentUser.hostelName || currentUser.block || 'Main Hostel';
  const blockWithCode = currentUser.hostelCode
    ? `${blockLabel} (${currentUser.hostelCode})`
    : blockLabel;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Resident Welcome Banner Card */}
      <div className="neu-card p-5 sm:p-7 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#A67C52] dark:text-[#D9B382]">
            RESIDENT PORTAL · ACCOUNT ACTIVE
          </div>
          <h2 className="font-syne text-2xl sm:text-3xl font-extrabold tracking-tight text-[#2B1D14] dark:text-[#F5EFE6]">
            Welcome back, {currentUser.name}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C4033] dark:text-[#D3C1AE] pt-0.5">
            <span className="inline-flex items-center gap-1.5">
              <Home className="w-3.5 h-3.5 text-[#856A55] dark:text-[#9C8470]" />
              <span>
                Room: <strong className="text-[#2B1D14] dark:text-[#F5EFE6]">{currentUser.room}</strong>
              </span>
            </span>
            <span className="neu-inset-sm max-w-full [overflow-wrap:anywhere] px-2.5 py-0.5 rounded-lg font-mono text-[11px] font-bold text-[#A67C52] dark:text-[#D9B382]">
              {blockWithCode}
            </span>
            {currentUser.rollNo && (
              <>
                <span className="text-[#856A55] dark:text-[#9C8470]">·</span>
                <span>
                  Roll: <strong className="font-mono text-[#2B1D14] dark:text-[#F5EFE6]">{currentUser.rollNo}</strong>
                </span>
              </>
            )}
            {currentUser.course && (
              <>
                <span className="text-[#856A55] dark:text-[#9C8470]">·</span>
                <span>
                  Course: <strong className="text-[#2B1D14] dark:text-[#F5EFE6]">{currentUser.course}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        <button
          onClick={onGoToSubmit}
          className="self-start sm:self-center px-5 py-3 neu-btn-primary rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" />
          <span>New Complaint</span>
        </button>
      </div>

      {/* 3 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="neu-card p-5 rounded-2xl text-center">
          <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#856A55] dark:text-[#9C8470]">
            TOTAL FILED
          </div>
          <div className="font-syne text-3xl font-extrabold tabular-nums text-[#2B1D14] dark:text-[#F5EFE6] mt-1">
            {String(myComplaints.length).padStart(2, '0')}
          </div>
        </div>

        <div className="neu-card p-5 rounded-2xl text-center">
          <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A67C52] dark:text-[#D9B382]">
            IN PROGRESS
          </div>
          <div className="font-syne text-3xl font-extrabold tabular-nums text-[#A67C52] dark:text-[#D9B382] mt-1">
            {String(activeCount).padStart(2, '0')}
          </div>
        </div>

        <div className="neu-card p-5 rounded-2xl text-center">
          <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
            RESOLVED
          </div>
          <div className="font-syne text-3xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {String(resolvedCount).padStart(2, '0')}
          </div>
        </div>
      </div>

      {/* Room Maintenance History Card */}
      <div className="neu-card p-5 sm:p-6 rounded-2xl space-y-5">
        {/* Section Header + Search + Report Issue */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-syne text-lg font-extrabold text-[#2B1D14] dark:text-[#F5EFE6]">
              Room Maintenance History
            </h3>
            <p className="text-xs text-[#856A55] dark:text-[#9C8470] mt-0.5">
              Live status tracking and remarks for Room {currentUser.room}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#856A55] dark:text-[#9C8470]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search my issues..."
                className="w-full pl-8 pr-3 py-2 text-xs neu-inset rounded-xl text-[#2B1D14] dark:text-[#F5EFE6] placeholder:text-[#856A55] dark:placeholder:text-[#9C8470] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={onGoToSubmit}
              className="neu-btn px-3.5 py-2 rounded-xl text-xs font-bold text-[#2B1D14] dark:text-[#F5EFE6] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Report Issue</span>
            </button>
          </div>
        </div>

        {/* Segmented Filter Tabs */}
        <div className="flex items-center gap-1.5 p-1 neu-inset rounded-xl w-fit">
          {(
            [
              { id: 'all', label: 'All', count: myComplaints.length },
              { id: 'active', label: 'Active', count: activeCount },
              { id: 'resolved', label: 'Resolved', count: resolvedCount },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-all whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'neu-btn font-bold text-[#A67C52] dark:text-[#D9B382]'
                  : 'text-[#856A55] dark:text-[#9C8470] hover:text-[#2B1D14] dark:hover:text-[#F5EFE6]'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        {/* Ticket Cards List */}
        {filteredComplaints.length > 0 ? (
          <div className="space-y-4">
            {filteredComplaints.map((item) => {
              const currentStep = getStepState(item.status);
              const steps = [
                { id: 1, label: 'Logged' },
                { id: 2, label: 'Reviewed' },
                { id: 3, label: 'Technician Dispatched' },
                { id: 4, label: 'Resolved & Verified' },
              ];

              return (
                <div
                  key={item.id}
                  onClick={() => onSelectComplaint(item)}
                  className="neu-raised p-4 sm:p-5 rounded-2xl hover:border-[#A67C52]/40 dark:hover:border-[#D9B382]/30 transition-all cursor-pointer space-y-3.5"
                >
                  {/* Ticket Meta Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#856A55] dark:text-[#9C8470]">
                      <span className="font-mono font-bold text-[#2B1D14] dark:text-[#F5EFE6]">
                        {item.id}
                      </span>
                      <CategoryBadge category={item.category} />
                      <span>{formatComplaintDate(item)}</span>
                      {item.photoUrl && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#A67C52] dark:text-[#D9B382]">
                          <ImageIcon className="w-3 h-3" />
                          Photo
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <PriorityBadge priority={item.priority} size="sm" />
                      <StatusBadge status={item.status} size="sm" />
                    </div>
                  </div>

                  {/* Ticket Title & Description */}
                  <div>
                    <h4 className="font-syne font-bold text-sm sm:text-base text-[#2B1D14] dark:text-[#F5EFE6]">
                      {item.title}
                    </h4>
                    <p className="text-xs text-[#856A55] dark:text-[#9C8470] line-clamp-2 mt-1">
                      {item.desc}
                    </p>
                  </div>

                  {/* 4-Step Visual Progress Tracker */}
                  <div className="neu-inset p-3.5 sm:px-6 rounded-xl">
                    <div className="grid grid-cols-4 gap-2 relative">
                      {steps.map((step, index) => {
                        const isCompleted = currentStep >= step.id;
                        const isLineActive = currentStep > step.id;
                        return (
                          <div key={step.id} className="relative flex flex-col items-center text-center">
                            {/* Connector line to next step */}
                            {index < steps.length - 1 && (
                              <div
                                className={`hidden sm:block absolute top-3 left-[55%] right-[-45%] h-[2px] ${
                                  isLineActive
                                    ? 'bg-emerald-500'
                                    : 'bg-[#A67C52]/20 dark:bg-[#D9B382]/15'
                                }`}
                              />
                            )}

                            <div
                              className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold transition-colors ${
                                isCompleted
                                  ? 'bg-emerald-500 text-white shadow-xs'
                                  : 'neu-btn text-[#856A55] dark:text-[#9C8470]'
                              }`}
                            >
                              {isCompleted ? <Check className="w-3.5 h-3.5" /> : step.id}
                            </div>

                            <span
                              className={`mt-1.5 text-[10px] sm:text-[11px] font-medium leading-tight ${
                                isCompleted
                                  ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                  : 'text-[#856A55] dark:text-[#9C8470]'
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {(item.assignedTo || item.wardenNotes) && (
                    <div className="pt-2 border-t border-[#A67C52]/15 dark:border-[#D9B382]/10 flex flex-wrap items-center gap-3 text-xs text-[#5C4033] dark:text-[#D3C1AE]">
                      {item.assignedTo && (
                        <span>
                          <strong className="font-semibold text-[#2B1D14] dark:text-[#F5EFE6]">
                            Assigned:
                          </strong>{' '}
                          {item.assignedTo}
                        </span>
                      )}
                      {item.wardenNotes && (
                        <span>
                          <strong className="font-semibold text-[#2B1D14] dark:text-[#F5EFE6]">
                            Warden Remark:
                          </strong>{' '}
                          {item.wardenNotes}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="neu-inset py-12 px-4 rounded-2xl text-center space-y-2">
            <p className="text-sm font-semibold text-[#2B1D14] dark:text-[#F5EFE6]">
              {searchQuery || statusFilter !== 'all'
                ? 'No matching tickets'
                : 'No complaints submitted yet'}
            </p>
            <p className="text-xs text-[#856A55] dark:text-[#9C8470]">
              {searchQuery || statusFilter !== 'all'
                ? 'Try clearing your search or filter.'
                : 'When you report a room maintenance issue, it will appear here.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
