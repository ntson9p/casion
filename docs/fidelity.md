# How close is it to the real calculators?

The behaviour was written from the official user's guides of the three models: fx-570VN PLUS
(2nd edition), fx-580VN X and fx-880BTG. **It has not been compared with physical calculators.** If you
own one and find a difference, that is the most useful report you can make: say which model it is, which
keys you pressed and what each screen showed.

## Checked

- The guides' worked examples run as key-by-key tests, for every mode or app of each model
  (`manual.test.ts`, `m580.test.ts` and `m880.test.ts` in `packages/engine/test`).
- For the newer models, the wording of menus and the places of things on the screen follow the pictures
  in the guides.
- The constants match NIST's CODATA lists: 2014 for the fx-570VN PLUS and fx-580VN X, 2018 for the
  fx-880BTG, as their guides say.
- Random problems were compared with mpmath, SciPy and NumPy: 5,320 on the fx-570VN PLUS and 8,880 on
  each of the newer models. They cover expressions, integrals, derivatives, distributions, polynomial
  roots, inverse matrices and regressions, and on the newer models also equations of degree 4, 4×4
  matrices, linear systems, inequalities and quartiles. All agree to at least 9 digits, except four on the
  two 15-digit models that take the sine or cosine of large numbers, where 15 digits run out. (Results that
  depend on the sine of exactly π were judged by hand: the calculator's 0 is right, the comparison
  programs round π.)
- 9,000 or more sessions of random key presses on each model, without a crash.

## Inferred, because the guides do not say

### All models

| Behaviour | What this calculator does |
|---|---|
| Norm 2 with small numbers | From 10⁻⁹ up, shows at most 12 decimals; smaller numbers use a power of ten |
| Last digits | The real internal rounding is not published, so the last of 15 (fx-880BTG: 23) digits may differ |
| Values that do not exist in a table | The cell shows `ERROR` |
| Leaving complex calculations with a complex Ans or variable | The imaginary part is dropped |

### fx-570VN PLUS

| Behaviour | What this calculator does |
|---|---|
| The − key at the start of a number | Accepted as a minus sign, like (−) |
| No or infinite solutions in EQN | `No-Solution` and `Infinite Sol` |
| Inverse Normal result label | `xInv=` |
| Confirmations in the CLR menu | Wording is a guess |
| AC while a value is being asked for | First clears what was typed, then leaves |
| Order of sizes in the matrix menu | 3×3, 3×2, 3×1, 2×3, 2×2, 2×1, then 1×3, 1×2, 1×1 |
| Hexadecimal digits in other bases | Can be typed after the `h` prefix |

### fx-580VN X and fx-880BTG

| Behaviour | What this calculator does |
|---|---|
| Longest fraction shown | The rule is stated by an example for the fx-880BTG only, and used for both |
| P(, Q( and R( in Statistics | Five decimals, from a common approximation formula that agrees with every example in both guides, also where the exact value would round the other way |
| Pol and Rec | Results are shown as decimals, as in the guides' pictures |
| Menus in Vietnamese | The guides picture only a few of them, so most of the Vietnamese texts are our own |

### fx-880BTG only

| Behaviour | What this calculator does |
|---|---|
| Empty cells used in a spreadsheet formula | Count as 0 |
| Bottom line while cutting or copying cells | `Paste:[OK]` |
| Dice and coins with "Same Result" #1 to #3 | Always the same, on every copy of casion, but not the same numbers as on a real fx-880BTG |
| Titles of the forms for Attempts and Enter Solution | Wording is a guess |
| Checking a solution when complex roots are off | Has an extra choice, `No Real Roots` |
| Atomic weights | IUPAC 2019. For elements without a stable isotope, the mass number of a well-known one |

## Different on purpose

- **The QR code holds plain text**: the calculation, table or data on the screen, for any phone to read.
  On a real fx-880BTG it leads to a CASIO website; this project does not imitate that link. The code on the
  Get Started screen leads to this project instead, and there is no calculator ID.
- **Long calculations stop.** Σ, Π and ∫ give `Time Out` after 20,000 evaluations of the expression, or
  fewer when it contains many functions. The real limits are not in the guides. The slowest one measured
  took about 5 seconds to stop.
- **Distributions are more accurate.** The fx-570VN PLUS guide gives up to 5 significant digits; this gave
  at least 9 in the comparison above.
- **Lettering and look** are original. The key positions and legends follow the real calculators, and the
  places of text on the screen follow the guides. Where the letters come from is in
  [packages/engine/FONTS.md](../packages/engine/FONTS.md).
- **Not included**: solar cell and battery, sleep mode, and the contrast of a real display beyond the
  setting itself.
- **Extras**: computer keyboard, typed maths, copy and paste, and memory kept in the browser, separately
  for each model.
