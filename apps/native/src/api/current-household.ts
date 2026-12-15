/**
 * The signed-in tenant's own rent reviews.
 *
 * The property's review list also holds the previous household. A notice stays
 * only when it names this login. Message threads are not filtered here: the
 * messages API already returns this login's conversations, and comparing the
 * login's name with the name on the message hid the inbox when the two differed.
 */

export type SignedInTenant = {
  name: string;
  email: string;
};

type ReviewEmail = {
  to?: string | null;
  toEmail?: string | null;
};

type ReviewLike = {
  emails?: ReviewEmail[] | null;
};

function compact(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9@.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function namesViewer(text: string | null | undefined, viewer: SignedInTenant): boolean {
  const raw = text?.trim();
  if (!raw) return false;
  const email = viewer.email.trim().toLowerCase();
  if (email.includes('@') && raw.toLowerCase().includes(email)) return true;
  const name = compact(viewer.name);
  const haystack = compact(raw);
  if (name.length < 3 || haystack.length < 3) return false;
  return haystack === name || haystack.includes(name);
}

export function reviewIsForSignedInTenant(review: ReviewLike, viewer: SignedInTenant): boolean {
  if (!viewer.email.trim() && !viewer.name.trim()) return true;
  const notices = (review.emails ?? []).filter((email) => email.to?.trim() || email.toEmail?.trim());
  if (notices.length === 0) return true;
  return notices.some((email) => namesViewer(email.to, viewer) || namesViewer(email.toEmail, viewer));
}
