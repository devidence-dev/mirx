## ADDED Requirements

### Requirement: All capture aids use consistent monitor membership

Monitor membership SHALL use half-open logical boundaries, including the left and top edges and excluding the right and bottom edges. Selection, guides and magnifier SHALL agree on which monitor contains the pointer.

#### Scenario: Pointer at a shared monitor edge

- **GIVEN** two adjacent monitors with different scales
- **WHEN** the pointer is exactly on their shared vertical edge
- **THEN** the monitor starting at that edge is used for capture selection, guides and magnifier
