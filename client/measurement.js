/** @param {string} text */
export function measurement(text) {
  const numeric = Number(text);
  const [mantissa, exponent = "0"] = text.toLowerCase().split("e");
  const fraction = mantissa.split(".")[1] || "";
  const digits = mantissa.replace(/[-+.]/g, "").replace(/^0+/, "");
  const significant = digits.replace(/0+$/, "");
  const scale =
    fraction.length - Number(exponent) - digits.length + significant.length;
  if (
    !Number.isFinite(numeric) ||
    Math.abs(numeric) >= 1e15 ||
    significant.length > 15 ||
    (significant.length && scale > 12)
  )
    throw new Error(
      "Use at most 15 significant digits, 15 integer digits and 12 decimal places.",
    );
  return numeric;
}
