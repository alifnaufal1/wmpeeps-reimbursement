import React from 'react';
import { Check, Clock, XCircle } from 'lucide-react';
import {
  ApprovalStatus,
  OverallStatus,
  OvertimeOverallStatus,
} from '../types/reimbursement';

export const AdminApprovalCell: React.FC<{
  status: ApprovalStatus;
  adminLabel: string;
}> = ({ status, adminLabel }) => {
  if (status === 'APPROVED') {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#16A34A] whitespace-nowrap">
        <Check className="h-3.5 w-3.5 shrink-0" />
        <span>Disetujui</span>
      </div>
    );
  }
  if (status === 'REJECTED') {
    return (
      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DC2626] whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        <span>Ditolak</span>
      </div>
    );
  }
  return (
    <div
      className="inline-flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap"
      title={`Menunggu persetujuan ${adminLabel}`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0 text-[#ef8423]" />
      <span>Menunggu</span>
    </div>
  );
};

export const OverallStatusText: React.FC<{ status: OverallStatus }> = ({
  status,
}) => {
  if (status === 'Disetujui') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] whitespace-nowrap">
        <Check className="h-3.5 w-3.5 shrink-0" />
        <span>Disetujui</span>
      </span>
    );
  }
  if (status === 'Ditolak') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2626] whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        <span>Ditolak</span>
      </span>
    );
  }
  if (status === 'Menunggu Admin HRGA') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97706] whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>Menunggu Admin HRGA</span>
      </span>
    );
  }
  if (status === 'Menunggu Tim Finance') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#033367] whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 shrink-0 text-[#ef8423]" />
        <span>Menunggu Admin Finance</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#033367] whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span>Menunggu Admin Finance</span>
    </span>
  );
};

export const OvertimeOverallStatusText: React.FC<{
  status: OvertimeOverallStatus;
}> = ({ status }) => {
  if (status === 'Disetujui') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] whitespace-nowrap">
        <Check className="h-3.5 w-3.5 shrink-0" />
        <span>Disetujui</span>
      </span>
    );
  }
  if (status === 'Ditolak Atasan' || status === 'Ditolak HR') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2626] whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  if (status === 'Menunggu Atasan') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#033367] whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 shrink-0 text-[#ef8423]" />
        <span>Menunggu Atasan</span>
      </span>
    );
  }
  if (status === 'Menunggu HR') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#033367] whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 shrink-0 text-[#ef8423]" />
        <span>Tahap HR</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D97706] whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      <span>Baru Diajukan</span>
    </span>
  );
};
