export const cnpjPattern = /^[A-Z0-9]{12}[0-9]{2}$/;

export function fiscalCheckDigit(value: string) {
  let sum = 0;
  for (
    let i = value.length - 1, weight = 2;
    i >= 0;
    i--, weight = weight === 9 ? 2 : weight + 1
  )
    sum += (value.charCodeAt(i) - 48) * weight;
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

export function validCnpj(value: string) {
  return (
    cnpjPattern.test(value) &&
    !/^(\d)\1+$/.test(value) &&
    fiscalCheckDigit(value.slice(0, 12)) === Number(value[12]) &&
    fiscalCheckDigit(value.slice(0, 13)) === Number(value[13])
  );
}
