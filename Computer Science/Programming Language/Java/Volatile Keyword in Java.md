### 1. Cache Coherence in Multi-Processor Architecture
![[Pasted image 20260712215517.png]]
In multi-threaded application, application can have multi-thread that operate on `non-volatile` (shared) variables, each thread may copy the variables from main memory (DRAM) into their caches (L2 Cache, CPU Registers) while working on them for performances reason. If your server contains more than 1 CPU (multi-processor) then each threads can execute on different CPU. So that each thread may copy the shared variables on main memory (DRAM) into their cache (L2/L1 Cache / CPU Registers)
```java
public class ShareVar {
	public int counter = 0;
}
```
Example:
1. Application start and create two thread working on shared object (ShareVar), the thread-1 is modifies the `counter` and thread-2 read `counter` variable. Maybe two threads can working on different CPU, so they may copy the `counter` into their cache (L1/L2 Cache, CPU Registers) and working on that.
2. Thread-1 increment the `counter` variable and both thread-1 and thread-2 may read the `counter` variable time to time. But `counter` variable is not declared with `volatile`, so there no guarantee that value of the `counter` var is written from cache of CPU back to main memory. This means, that the `counter` var value in the CPU register may not be the same as in main memory.
3. That problem called as "Visibility Problem"
### 2. Java Volatile Keyword
The Java `volatile` keyword intended to address **visibility problem** . So every write to the `volatile`variable will be visible for other threads and other threads also visible for read latest change by other threads.
```java
public class ShareVar {
	public volatile int counter = 0;
}
```
- Declaring the `volatile` variable thus *guarantee the visibility* for other threads of write that variables.
- In scenario above, then after thread-1 modifies value of `counter` then thread-2 can read it because both write and read are directly update and read back from main memory alter their cache.
- However, if both thread-1 and thread-2 modifies variables this can lead to **race condition** because the `volatile` keyword only ensure the **visibility** without providing **mutual exclusion** .
### 3. Volatile Visibility Guarantee
Actually, the visibility guarantee of `volatile` is goes beyond the `volatile`keyword itself. The visibility guarantee is as follows:
- If thread-a write to a `volatile` variable and thread-b subsequently reads the same volatile variable then all variable visible to thread-a before writing `volatile` variable, will also be visible for thread-b after it has read the `volatile` variable.
- If thread-a reads a `volatile`variable, then all variables visible for **thread-a** when reading the `volatile`variable will also re-read from main memory.
Written `volatile`variable visibility guarantee examples:
```java
public class WriteVolatileVisibibilityGuarantee {
	private int years;
	private int months;
	private volatile int days;
	
	public void update(int years, int months, int days) {
		this.years = years;
		this.months = months;
		this.days = days;
	}
}
```
- The `update`method write three variables, of which only `days` is volatile.
- The full `volatile`visibility guarantee means, that when a value is written to `days`, then all variables visible to thread are also written to main memory. That means, that when a value is written to `days`, the values of `years` and `months` are also written to main memory.
Read `volatile` variables and other variables we could use visibility guarantee to `non-volatile`variable can be re-read from main memory:
```java
public class ReadVolatileVisibilityGuarantee {
	private int years;
	private int months;
	private volatile int days;
	
	public int totalDays() {
		int total = this.days;
		total += months * 30;
		total += years * 356;
		return total;
	}
}
```
- Notices the method `totalDays()` method execute, it's start by read `volatile` days variables into `total` variable. When reading the value of `days` , the value of `months` and `years` are also read into from main memory. Therefore you are guarantee to see the latest values of `days`,`months`,`years` with above read sequence.
### 4. Instruction Re-ordering Challenges
The **JVM, Compiler, Hardware/CPU Compiler** are allowed to re-order instructions in the program for performances reason, as long as **semantic meaning** of the instructions remain the same. For instance, look the following instructions:
```java
int a = 1;
int b = 1;

a++;
b++;
```
The instructions above could **re-ordered** to be the following sequence without losing the semantic meaning of the program:
```java
int a = 1;
a++;

int b = 1;
b++;
```
However, instructions reordering presents a challenges when one of variable is `volatile`variable. Look at back to earlier examples:
```java
public class ShareVar {
	private int years;
	private int months;
	private volatile int days;
	
	private void update(int years, int months, int days) {
		this.years = years;
		this.months = months;
		this.days = days;
	}
}
```
Once the `update` method write values to to `days`, the newly written to `years`and `months` are also visible for other threads (the visibility to other threads not meaning it's must written to main memory). But, what if the JVM re-ordering the instructions, like this:
```java
public void update(int years, int months, int days) {
	this.days = days;
	this.months = months;
	this.years = years;
}
```
The values of `months` and `years` are modified when the `days` variable is modified, but this may not visible for other threads because it's happen after we modify value of `volatile` variable.
### 5. Java Volatile Happens-Before Guarantee
To address the instruction re-ordering, Java `volatile` keyword gives a **happen-before** guarantee in addition to visibility guarantee with below:
- Read from and write to other variables **cannot be re-ordering** to occur after a write to **volatile** variable, if reads/writes originally occurs before the write to the `volatile`variable. This guarantee that if other thread are visible change of `votatile` variable will also visible for which data has written **happen-before** volatile variable modified.
- Read from and write to other variables **cannot be re-ordering** to occurs before a read to **volatile** variable if the originally reads/writes occurred after the `volatile`variables. This **guarantee** only which read/write action that after `volatile` read can visible to change has been update in other thread modified `volatile` variable.
Volatile keyword are only ensure about visibility and ordering.
### 6. Performance considerations of `volatile`
Using `volatile`variables are prevent the JIT/Compiler/Hardware re-order instruction to optimization performances.

## Reference
1. [Baeldung - Java Volatile Keyword](https://www.baeldung.com/java-volatile)
2. [Jenkov - Java Volatile Keyword](https://jenkov.com/tutorials/java-concurrency/volatile.html)
3. [Volatile piggybacking](https://stackoverflow.com/questions/8769570/volatile-piggyback-is-this-enough-for-visiblity)
4. [Volatile and Memory Barrier](https://jpbempel.github.io/2015/05/26/volatile-and-memory-barriers.html)
5. 