# 0010. Runtime schemas typed against hand-written public types
Status: Accepted   Date: 2026-12-02

Context: Responses are validated at runtime, and public types must equal the runtime schemas
(constitution II). Public types are hand-written (ADR 0001). The API is inconsistent about null and
extra fields.

Decision: Zod schemas are declared as `z.ZodType<PublicType>`. Type tests assert that
`z.infer` of each schema equals its public type. Schemas are lenient: loose objects, nullish where
the API is inconsistent. A shape mismatch is kind `schema` with field paths only.

Consequences: Readable public types and a clean API report; schema drift fails type tests.

Alternatives: `z.infer` as the public type: types live in schema code and the API report becomes
zod-shaped.

Amendment (phase 11, T124): response schemas are derived from the real response shapes and need
no `as unknown as` casts to satisfy `z.ZodType<PublicType>`. The tracking history schema is
shape-checked as well. Commit e651aed.

Links: research R8; constitution II; contracts/errors.md (`schema`).
