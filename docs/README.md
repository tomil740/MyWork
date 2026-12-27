# MyWork docs

Thin source of truth for the product and the code. Keep these short and current; update them in the same change that alters behavior.

| File | Covers |
| --- | --- |
| [product.md](./product.md) | What the app is for, the core concepts, screens, and how the numbers are defined |
| [technical.md](./technical.md) | Stack, architecture, Firestore data model, data-safety rules, Firebase free-plan limits, known issues |

**Before any change that touches Firestore, read "Data safety rules" in [technical.md](./technical.md#data-safety-rules).** The production Firestore holds the full personal history and there is no automatic backup.
