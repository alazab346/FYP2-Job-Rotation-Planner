# Architecture

**Purpose:** architecture documentation. **Status:** not started.

Confirmed from FYP1 §3.3: layered web architecture; one shared web interface with role-specific views (not three apps); role-based access layer; application layer with six modules following the methodology; database layer; dashboard/reporting layer. Method: weighted priority scoring → hard-constraint filtering → iterative greedy selection → supervisor review.

Repository layout follows `fyp1-files/TECH_STACK.md` §7. The planning engine is a pure TypeScript package with no DB/web imports.

TODO: component diagram, request flow, engine/API boundary.
