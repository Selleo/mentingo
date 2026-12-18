import * as bcrypt from "bcryptjs";

const PRODUCTION_SALT_ROUNDS = 10;
const TEST_SALT_ROUNDS = 4;

export default function hashPassword(password: string): Promise<string> {
  const saltRounds = process.env.JEST_WORKER_ID ? TEST_SALT_ROUNDS : PRODUCTION_SALT_ROUNDS;
  return bcrypt.hash(password, saltRounds);
}
