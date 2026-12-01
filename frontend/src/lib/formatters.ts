export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '₹0';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCompactINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '₹0';
  }
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`;
  }
  return formatINR(amount);
}

export function formatStatInt(value: number | null | undefined, hasStats = true): string {
  if (!hasStats || value === null || value === undefined || Number.isNaN(value)) {
    return '000';
  }
  return String(Math.trunc(value));
}

export function formatStatDec(value: number | null | undefined, hasStats = true): string {
  if (!hasStats || value === null || value === undefined || Number.isNaN(value)) {
    return '0.00';
  }
  return value.toFixed(2);
}

export function formatCountdown(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSec = Math.ceil(safeMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins > 0) {
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(secs).padStart(2, '0')}s`;
}
