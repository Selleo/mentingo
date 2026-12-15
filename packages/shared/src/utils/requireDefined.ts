export function requireDefined<Value>(value: Value, message: string): NonNullable<Value> {
  if (value === null || value === undefined) {
    throw new Error(message);
  }

  return value;
}
