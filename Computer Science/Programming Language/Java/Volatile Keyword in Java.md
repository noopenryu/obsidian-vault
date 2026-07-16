### 1. Cache Coherence in Multi-Processor Architecture
![[Pasted image 20260712215517.png]]
In multi-threaded application, application can have multi-thread that operate on `non-volatile` (shared) variables, each thread may copy the variables from main memory (DRAM) into their caches (L2 Cache, CPU Registers) while working on them for performances reason. If your server contains more than 1 CPU (multi-processor) then each threads can execute on different CPU. So that each thread may copy the shared variables on main memory (DRAM) into their cache (L2/L1 Cache / CPU Registers)
```
public class ShareVar {
	public int counter = 0;
}
```
Example:
1. Application start and create two thread working on shared object (ShareVar), the thread-1 is modifies the `counter` and thread-2 read `counter` variable. Maybe two threads can working on different CPU, so they may copy the `counter` into their cache (L1/L2 Cache, CPU Registers) and working on that.
2. Thread-1 increment the `counter` variable and both thread-1 and thread-2 may read the `counter` variable time to time. But `counter` variable is not declared with `volatile`, so there no guarantee that value of the `counter` var is written from cache of CPU back to main memory. This means, that the `counter` var value in the CPU register may not be the same as in main memory.
3. That problem called as "Visibility Problem"
### 2. Java Volatile Keyword
The Java `volatile` keyword intended to address **visibility problem** . So every write to the `volatile` variable will be written back to main memory immediately also for the read will be read directly from main memory.
```
public class ShareVar {
	public volatile int counter = 0;
}
```
- Declaring the `volatile` variable thus *guarantee the visibility* for other threads of write that variables.
- In scenario above, then after thread-1 modifies value of `counter` then thread-2 can read it because both write and read are directly update and read back from main memory alter their cache.
- However, if both thread-1 and thread-2 modifies variables this can lead to **race condition** because the `volatile` keyword only ensure the **visibility** without providing **mutual exclusion** .
### 3. Volatile Visibility Guarantee
- Actually, the visibility guarantee of `volatile` is 
### 4. Instruction Re-ordering Challenges

### 5. Happens-Before Guarantee
### 6. Performance considerations of `volatile`



## Reference
1. [Baeldung - Java Volatile Keyword](https://www.baeldung.com/java-volatile)
2. [Jenkov - Java Volatile Keyword](https://jenkov.com/tutorials/java-concurrency/volatile.html)
3. [Volatile piggybacking](https://stackoverflow.com/questions/8769570/volatile-piggyback-is-this-enough-for-visiblity)
4. 