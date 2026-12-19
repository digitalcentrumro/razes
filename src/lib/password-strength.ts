/** 0–4 strength score for the sign-up meter: length first, then character variety. No dictionary, no external lib. */
export function passwordScore(password: string): 0 | 1 | 2 | 3 | 4 {
  if (password.length < 10) return 0;
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  let score = 1;
  if (password.length >= 12) score++;
  if (password.length >= 16) score++;
  if (variety >= 3) score++;
  if (/^(.)\1+$/.test(password) || /^(?:0123|1234|abcd|qwer|parola|password)/i.test(password)) score = 1;
  return Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
}
