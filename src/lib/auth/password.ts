import bcrypt from "bcryptjs";

const COST = 12;
export const MIN_PASSWORD_LENGTH = 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** A valid hash that matches nothing; compared against when the email is unknown so
 *  response time does not reveal which emails exist. */
export const DUMMY_HASH = "$2a$12$CwTycUXWue0Thq9StjUM0uJ8.zZ7aYb5f0q5m3dTz0d2kqf1xv6nK";
