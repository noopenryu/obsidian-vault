## 1. What is Back-pressure
Back-pressure is ability to control, handle or avoid the resisted flow of data through software applications.
Examples:
1. Read/Write speed: write is slower than read, if we read file and write back to disk, some data will retain in app memory because writer speed is slow. The data retain buffer in memory until data write is completed it's can make application exhausted of memory.
2. API call over server can handle
3. 
## 2. Back-pressure strategy
Aside from scaling your available compute resources, we can handle back-pressure with 4 strategies:
- **Control** the producer (slow down) produce data rate, etc..
- **Buffer** (accumulate incoming data spike temporarily)
- **Drop** (sample a percentage of incoming data )
- **Ignore** if the backpressure isn't causing the critical issue.

## 3. Application back-pressure
## 4. Back-pressure in Distributed System


## References
1. [Back-pressure explained — the resisted flow of data through software](https://medium.com/@jayphelps/backpressure-explained-the-flow-of-data-through-software-2350b3e77ce7)
2. [Back-pressure in Distributed System](https://dzone.com/articles/backpressure-in-distributed-systems)
3. 