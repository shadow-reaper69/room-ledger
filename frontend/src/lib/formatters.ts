/**
 * Formats integer paise into Indian Rupee format (e.g. 12345600 -> "₹1,23,456.00")
 * Uses standard Indian numbering system: thousands, then groups of 2 digits (lakhs, crores).
 */
export function formatPaiseToINR(paise: number, showSign: boolean = false): string {
  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const rupees = Math.floor(absPaise / 100);
  const remainderPaise = absPaise % 100;

  const paiseStr = remainderPaise.toString().padStart(2, '0');

  // Format integer part using Indian grouping
  const rupeeStr = rupees.toString();
  let formattedRupees = '';

  if (rupeeStr.length <= 3) {
    formattedRupees = rupeeStr;
  } else {
    const lastThree = rupeeStr.substring(rupeeStr.length - 3);
    const otherNumbers = rupeeStr.substring(0, rupeeStr.length - 3);
    const withCommas = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formattedRupees = `${withCommas},${lastThree}`;
  }

  const sign = isNegative ? '−' : showSign ? '+' : '';
  return `${sign}₹${formattedRupees}.${paiseStr}`;
}

export function formatDateLabel(dateString: string): string {
  const [year, month, day] = dateString.split('-').map(Number);
  const entryDate = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const targetDate = new Date(entryDate);
  targetDate.setHours(0, 0, 0, 0);

  if (targetDate.getTime() === today.getTime()) {
    return 'Today';
  }
  if (targetDate.getTime() === yesterday.getTime()) {
    return 'Yesterday';
  }

  return targetDate.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: targetDate.getFullYear() !== today.getFullYear() ? 'numeric' : undefined
  });
}
