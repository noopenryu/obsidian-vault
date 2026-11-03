## What is Dual-write problem
- **Dual write** problem occurs when service needs to write to two external system (eg: database and message broker) in **atomic fashion** . The separate external system prevent you from using a transaction and the result it's can leave the other in an **inconsistent state** . This is an easy trap to fall into.
## Sample scenario

## 

## References:
1. [Confluent - Dual-write problem](https://www.confluent.io/blog/dual-write-problem/)
2. 