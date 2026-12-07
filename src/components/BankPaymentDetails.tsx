import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export interface BankAccount {
  bankName: string;
  accountNumber: string;
  beneficiary: string;
  code: 'sterling' | 'moniepoint';
}

export const BANK_ACCOUNTS: BankAccount[] = [
  {
    bankName: 'Sterling Bank',
    accountNumber: '0091499005',
    beneficiary: 'Goodluck Joseph C.',
    code: 'sterling',
  },
  {
    bankName: 'Moniepoint',
    accountNumber: '8132217107',
    beneficiary: 'Goodluck Joseph C.',
    code: 'moniepoint',
  },
];

export const SterlingLogo: React.FC<{ className?: string }> = ({ className = 'h-8 w-8' }) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label="Sterling Bank Logo"
  >
    <rect width="40" height="40" rx="8" fill="#E31837" />
    {/* Sterling modern pinwheel motif */}
    <circle cx="20" cy="20" r="10" stroke="#FFFFFF" strokeWidth="3" fill="none" opacity="0.3" />
    <path
      d="M20 10C22.6522 10 25.1957 11.0536 27.0711 12.9289C28.9464 14.8043 30 17.3478 30 20C30 21.8 29.5 23.5 28.5 25L24 22C24.6 21.4 25 20.7 25 20C25 17.2 22.8 15 20 15V10Z"
      fill="#FFFFFF"
    />
    <path
      d="M20 30C17.3478 30 14.8043 28.9464 12.9289 27.0711C11.0536 25.1957 10 22.6522 10 20C10 18.2 10.5 16.5 11.5 15L16 18C15.4 18.6 15 19.3 15 20C15 22.8 17.2 25 20 25V30Z"
      fill="#FFFFFF"
    />
  </svg>
);

export const MoniepointLogo: React.FC<{ className?: string }> = ({ className = 'h-8 w-8' }) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label="Moniepoint Logo"
  >
    <rect width="40" height="40" rx="8" fill="#003399" />
    {/* Moniepoint signature geometric energetic M mark */}
    <path
      d="M12 28V15L20 23L28 15V28H24V20L20 24L16 20V28H12Z"
      fill="#FFCC00"
    />
  </svg>
);

interface BankPaymentDetailsProps {
  compact?: boolean;
  paperMode?: boolean;
}

export const BankPaymentDetails: React.FC<BankPaymentDetailsProps> = ({
  compact = false,
  paperMode = false,
}) => {
  const [copiedAccount, setCopiedAccount] = useState<string | null>(null);

  const handleCopy = (num: string) => {
    if (navigator?.clipboard?.writeText) {
      void navigator.clipboard.writeText(num);
      setCopiedAccount(num);
      setTimeout(() => setCopiedAccount(null), 2500);
    }
  };

  if (paperMode) {
    return (
      <div className="border border-black p-2.5 my-2 text-xs text-black bg-white">
        <div className="font-bold uppercase tracking-wider text-[11px] mb-1.5 flex items-center justify-between border-b border-black pb-1">
          <span>Official Bank Transfer Accounts</span>
          <span>Beneficiary: Goodluck Joseph C.</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {BANK_ACCOUNTS.map((acc) => (
            <div key={acc.accountNumber} className="border border-black/40 p-2">
              <div className="font-bold text-[11px]">{acc.bankName}</div>
              <div className="font-mono-tabular font-bold text-sm tracking-wider mt-0.5">
                {acc.accountNumber}
              </div>
              <div className="text-[10px] text-neutral-600 mt-0.5">{acc.beneficiary}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={`rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13233a] ${compact ? 'p-3.5' : 'p-5'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#c9541d] dark:text-[#f5a300]">
            Payment via Direct Bank Transfer
          </span>
          <h4 className="font-display text-base sm:text-lg font-bold text-[#12263f] dark:text-white">
            Official Gsglobal Logistics Accounts
          </h4>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Instant reconciliation
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {BANK_ACCOUNTS.map((acc) => {
          const isCopied = copiedAccount === acc.accountNumber;
          return (
            <div
              key={acc.accountNumber}
              className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-[#f8fafc] dark:bg-[#0b1522] p-3.5"
            >
              <div className="flex items-start gap-3">
                <div className="shrink-0 mt-0.5">
                  {acc.code === 'sterling' ? (
                    <SterlingLogo className="h-9 w-9 rounded-lg shadow-sm" />
                  ) : (
                    <MoniepointLogo className="h-9 w-9 rounded-lg shadow-sm" />
                  )}
                </div>
                <div>
                  <div className="font-bold text-sm text-[#12263f] dark:text-white flex items-center gap-1.5">
                    {acc.bankName}
                  </div>
                  <div className="font-mono-tabular text-lg font-bold tracking-wider text-[#12263f] dark:text-[#f5a300] mt-0.5">
                    {acc.accountNumber}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Beneficiary: <strong className="text-slate-700 dark:text-slate-200">{acc.beneficiary}</strong>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleCopy(acc.accountNumber)}
                title="Copy account number"
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                  isCopied
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#13233a] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
