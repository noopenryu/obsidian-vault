## Overview

- **GCD (Greatest Common Divisor)**: The largest positive integer that divides both `a` and `b` with no remainder.
- **LCM (Least Common Multiple)**: The smallest positive integer that is divisible by both `a` and `b`.

For example, with `12` and `18`:
- Divisors of `12`: `1, 2, 3, 4, 6, 12` | Divisors of `18`: `1, 2, 3, 6, 9, 18` → **`gcd(12, 18) = 6`**
- Multiples of `12`: `12, 24, 36, ...` | Multiples of `18`: `18, 36, ...` → **`lcm(12, 18) = 36`**

---

## History

- **Ancient Greece (~300 BCE)**: Euclid documented the method for finding the GCD in *Elements* (Book VII, Propositions 1–2) using repeated subtraction. Today known as the **Euclidean algorithm**, it is one of the oldest algorithms still in everyday use.
- **Ancient China (~1st century CE)**: *The Nine Chapters on the Mathematical Art* (*Jiuzhang Suanshu*) independently described the same mutual-subtraction technique (*gengxiang jiansun*) to simplify fractions.
- **Modern Computing**: Replacing repeated subtraction with the modulo operator (`%`) makes the algorithm logarithmic. It powers fraction reduction, periodic task scheduling, modular inverses, and public-key cryptography (such as RSA key generation via the Extended Euclidean Algorithm).

---

## The Math

### 1. Prime Factorization Intuition

Write both numbers as products of primes:
- `12 = 2² × 3¹`
- `18 = 2¹ × 3²`

- **GCD** takes the **minimum** power of each shared prime: `2^min(2,1) × 3^min(1,2) = 2¹ × 3¹ = 6`
- **LCM** takes the **maximum** power of every prime: `2^max(2,1) × 3^max(1,2) = 2² × 3² = 36`

### 2. Relationship Between GCD and LCM

Because `min(x, y) + max(x, y) = x + y` for every prime exponent:

```text
gcd(a, b) × lcm(a, b) = |a × b|
```

Rearranging gives a fast way to compute LCM using GCD:

```text
lcm(a, b) = (|a| / gcd(a, b)) × |b|
```

> Dividing by `gcd(a, b)` **before** multiplying by `|b|` avoids unnecessary integer overflow.

### 3. The Euclidean Algorithm

Instead of factoring large numbers (which is slow), Euclid's insight uses remainder division:

```text
gcd(a, b) = gcd(b, a mod b)
gcd(a, 0) = |a|
```

**Why it works**: Write `a = b · q + r`, where `r = a mod b`. Any number `d` that divides both `a` and `b` must also divide `r = a - b · q` (and vice versa). So `(a, b)` and `(b, r)` share the exact same common divisors—and therefore the same greatest common divisor.

**Trace for `gcd(48, 18)`**:
1. `gcd(48, 18)` → `48 mod 18 = 12`
2. `gcd(18, 12)` → `18 mod 12 = 6`
3. `gcd(12, 6)` → `12 mod 6 = 0`
4. `gcd(6, 0)` → **`6`**

### 4. Complexity

- **Time**: `O(log(min(a, b)))` — `b` shrinks by at least half every two steps (worst case: consecutive Fibonacci numbers).
- **Space**: `O(1)` for the iterative loop; `O(log(min(a, b)))` call stack for recursion.

---

## Java Implementation

### Core `gcd` and `lcm`

```java
public class GcdLcm {
    // Iterative Euclidean Algorithm — O(log(min(a, b))) time, O(1) space
    public static long gcd(long a, long b) {
        a = Math.abs(a);
        b = Math.abs(b);
        while (b != 0) {
            long temp = b;
            b = a % b;
            a = temp;
        }
        return a;
    }

    // Recursive version (shorter, uses O(log(min(a, b))) stack space)
    public static long gcdRecursive(long a, long b) {
        a = Math.abs(a);
        b = Math.abs(b);
        return b == 0 ? a : gcdRecursive(b, a % b);
    }

    // Overflow-safe LCM (divides before multiplying)
    public static long lcm(long a, long b) {
        if (a == 0 || b == 0) return 0;
        return Math.abs((a / gcd(a, b)) * b);
    }
}
```

### Extending to Multiple Numbers

Both operations are associative, so you can fold across an array:

```java
public static long gcdAll(long[] nums) {
    long result = 0;
    for (long n : nums) result = gcd(result, n);
    return result;
}

public static long lcmAll(long[] nums) {
    long result = 1;
    for (long n : nums) result = lcm(result, n);
    return result;
}
```

### Edge Cases to Remember
- **Zero**: `gcd(a, 0) = |a|`, `gcd(0, 0) = 0`, and `lcm(a, 0) = 0`.
- **Negative numbers**: Taking `Math.abs(...)` ensures GCD and LCM are always non-negative.
- **Overflow**: Dividing `a / gcd(a, b)` before multiplying by `b` keeps intermediate values as small as possible. (Note: `BigInteger.gcd(...)` is built into Java if you need arbitrary precision.)

---

## References
1. [CP-Algorithms: Euclidean algorithm for computing the greatest common divisor](https://cp-algorithms.com/algebra/euclid-algorithm.html)
2. [Euclid's Elements — Book VII, Proposition 2 (Clark University)](https://mathcs.clarku.edu/~djoyce/java/elements/bookVII/propVII2.html)
