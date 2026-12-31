import { SubMemberType } from '../interfaces/sub-member.interface';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/** Convert Persian and Arabic numerals to standard Latin digits and trim */
export function normalizeDigits(input?: string | null): string {
  if (!input) return '';
  let result = String(input);
  for (let i = 0; i < 10; i++) {
    result = result.replace(new RegExp(PERSIAN_DIGITS[i], 'g'), String(i));
    result = result.replace(new RegExp(ARABIC_DIGITS[i], 'g'), String(i));
  }
  return result.trim();
}

/**
 * Normalize and validate a 10-digit Iranian national code.
 * Returns normalized 10-digit string or null if invalid.
 */
export function normalizeSubMemberNationalCode(input?: string | null): string | null {
  const digits = normalizeDigits(input).replace(/[^0-9]/g, '');
  if (!/^[0-9]{10}$/.test(digits)) {
    return null;
  }
  return digits;
}

/**
 * Generate a deterministic, reversible sub-member membership code
 * combining the parent member's membership code and the sub-member's 10-digit national code.
 * Format: <parentMemberCode>-<subMemberNationalCode>
 */
export function generateSubMemberCode(
  parentMemberCode: string,
  subMemberNationalCode: string
): string {
  const cleanParent = normalizeDigits(parentMemberCode).replace(/\s+/g, '');
  const cleanNational = normalizeDigits(subMemberNationalCode).replace(/[^0-9]/g, '');
  return `${cleanParent}-${cleanNational}`;
}

/**
 * Parse a sub-member membership code back into its parent member code
 * and sub-member 10-digit national code.
 * Because the trailing national code is always 10 digits, parent codes
 * containing hyphens (e.g. NSR-1403-101-0012345678) are parsed unambiguously.
 */
export function parseSubMemberCode(
  rawCode?: string | null
): { parentMemberCode: string; nationalCode: string } | null {
  const normalized = normalizeDigits(rawCode).replace(/\s+/g, '');
  const match = normalized.match(/^(.+)-([0-9]{10})$/);
  if (!match) {
    return null;
  }
  return {
    parentMemberCode: match[1],
    nationalCode: match[2],
  };
}

/**
 * Determine whether a member is allowed to register EMPLOYEE sub-members.
 * Only COMPANY (شرکت) and STORE (فروشگاه) membership types may register employees.
 * All members may register FAMILY sub-members.
 */
export function canMemberRegisterEmployees(membershipType?: any): boolean {
  if (!membershipType || typeof membershipType !== 'object') {
    return false;
  }
  const code = String(membershipType.code || '').trim().toUpperCase();
  const title = String(membershipType.title || '').trim();
  return (
    code === 'COMPANY' ||
    code === 'STORE' ||
    title === 'شرکت' ||
    title === 'فروشگاه'
  );
}

/** Return allowed sub-member types for a given membership type */
export function getAllowedSubMemberTypes(membershipType?: any): SubMemberType[] {
  return canMemberRegisterEmployees(membershipType)
    ? ['FAMILY', 'EMPLOYEE']
    : ['FAMILY'];
}
