# How close is it to the real calculator?

The behaviour was written from the official fx-570VN PLUS (2nd edition) user's guide. **It has not been
compared with a physical calculator.** If you own one and find a difference, that is the most useful
report you can make: say which keys you pressed and what each screen showed.

## Checked

- The guide's worked examples in every mode run as key-by-key tests
  (`packages/engine/test/manual.test.ts`).
- The constants match NIST's CODATA 2014 list, which is the edition the guide names. The one that is not
  in that list, 0 °C = 273.15 K, is a definition.
- 5,320 random calculations were compared with mpmath and SciPy: expressions, integrals, derivatives,
  distributions, polynomial roots, inverse matrices and regressions. All agree to at least 9
  digits except 5 that take the sine or cosine of numbers around a million, or the sine of exactly π,
  where 15-digit arithmetic runs out.
- 6,000 sessions of random key presses, in every mode, without a crash.

## Inferred, because the guide does not say

| Behaviour | What this calculator does |
|---|---|
| The − key at the start of a number | Accepted as a minus sign, like (−) |
| Norm 2 with small numbers | From 10⁻⁹ up, shows at most 12 decimals; smaller numbers use a power of ten |
| Last digits | The real calculator's internal rounding is not published, so the last of 15 digits may differ |
| No or infinite solutions in EQN | `No-Solution` and `Infinite Sol` |
| Inverse Normal result label | `xInv=` |
| Confirmations in the CLR menu | Wording is a guess |
| AC while a value is being asked for | First clears what was typed, then leaves |
| Leaving CMPLX with a complex Ans or variable | The imaginary part is dropped |
| Values that do not exist in a TABLE | The cell shows `ERROR` |
| Order of sizes in the matrix menu | 3×3, 3×2, 3×1, 2×3, 2×2, 2×1, then 1×3, 1×2, 1×1 |
| Hexadecimal digits in other bases | Can be typed after the `h` prefix |

## Different on purpose

- **Long calculations stop.** Σ, Π and ∫ give `Time Out` after 20,000 evaluations of the expression. The
  real calculator's limit is not in the guide. The slowest one measured took about 2 seconds to stop.
- **Distributions are more accurate.** The guide gives up to 5 significant digits; this gave at least 9
  in the comparison above.
- **Lettering and look** are original. The key positions and legends follow the real calculator.
- **Extras**: computer keyboard, typed maths, copy and paste, and memory kept in the browser.
