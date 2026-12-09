# Note: what this borrows from frty2, and where it could go

The "What needs you" section works like Assure's review queue. The system makes the call
("needs a look"), shows the evidence that led to it (the two ratios and a sparkline, instead of
a frozen video frame), and leaves the decision to a person. Everything that passed collapses
into a single "Looks fine" line, so attention goes where it's needed.

## Three ways to take it further

**1. Turn each flag into a case someone can close.** Today a flag disappears only when the
numbers recover. In an Assure-style queue it would have an owner, a state and a short audit
trail:

```
┌ search · ap-southeast-1 ───────────────────────────── Needs a look ┐
│ ✗ Error rate     0.84% → 2.70%   (3.2×)      [chart frame]          │
│ ✗ p95 latency    331 → 1,059 ms  (3.2×)      [chart frame]          │
│ ✓ Traffic        within 3% of last week                             │
│ ✓ Cost           within 5% of last week                             │
│                                                                     │
│ Started ~Oct 21 · Owner: — · [Acknowledge] [Assign] [Not an issue]  │
└─────────────────────────────────────────────────────────────────────┘
```

"Not an issue" (planned load test, known incident) should mute the flag until the numbers
change again, much like a reviewer overriding an inspection result.

**2. Send the morning check where the team already talks.** A WAWM-style shared inbox could post
the one-line verdict and the cases to the ops group each morning: *"search needs a look: error
rate 3.2×, p95 3.2× since Oct 21."* Replies there ("on it", "known, deploy rolling back") go
back onto the case, so the dashboard and the conversation stay in step.

**3. Answer plain-language questions.** Assure answers questions in plain language with a
table or chart. The API already has the pieces: `/api/summary` with a service, a date range
and a search covers "which services got slower this week?" or "what did search cost in
October, refunds included?" A small question box that turns a sentence into those filters
would be the next step.
