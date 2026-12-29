# Electricity lab · design and validation

The public, bilingual syllabus lives in physics-plan.js. Each module starts with a prediction, changes one parameter, and checks a physical invariant. The course follows concepts. Implementation order follows missing capabilities.

1. Preserve the existing DC and AC nodal solver and the 11 exercises. Keep the original ideal-lead comparison available.
2. Add an isolated DC experiment with two identical copper leads and a constant resistive load. Report current, voltage drop, lead resistance, heat, temperature and energy balance. Compare equal durations with different cross-sections. Switching must preserve temperature. Replacing leads starts a new experiment.
3. Add RL transients only with defined current paths. Compare time constants and stored energy against closed-form solutions. Verify RC and RL step responses before combining them.
4. Extend to AC heating by averaging over a cycle only where electrical and thermal time scales separate. Use individual temperatures for phase and neutral leads. Test balanced and open-neutral cases.
5. Replace ideal cutoff only in a separate device-specific model with sourced trip bands, thermal memory and out-of-range reporting.
6. Develop magnetics, transformer and motor models separately. Validate against measured data before presenting device predictions.

## First implementation

SI internally. For one copper lead R20 = ρL/A. R(T) = R20[1 + α(T − 20 °C)]. A single temperature represents a symmetric pair with C = 2ρmass L A cp. Use rounded educational constants at room temperature. No contact losses, insulation, gradients, radiation, or load temperature changes. A prescribed total conductance G (W/K) represents heat exchange with the room. This is a controlled variable, not an estimate for a real installation.

Solve I = U/(Rload + 2R(T)) while closed. Integrate C dT/dt = 2I²R(T) − G(T − Tair). Track energy from source, load, air and stored energy separately. Stop at the model boundary of 100 °C. This is a numerical scope limit, not a safety rating. No breaker or allowable-current predictions.

Acceptance tests cover the existing nodal solver at multiple temperatures, analytic open-switch cooling, convergence with a smaller step, zero temperature jump on switching, source and thermal energy balance, and the temperature boundary. Validate both languages on narrow and wide screens.

## References

- OpenStax University Physics II, chapter 9, https://openstax.org/books/university-physics-volume-2/pages/9-key-equations
- BYU, Lumped Capacitance Method, https://www.et.byu.edu/~vps/ME340/TABLES/5.1.pdf

## Module 3 · magnetic energy and RL switching

Learning question: what changes immediately when the supply is removed from an energized coil? Predict, step through a changeover, then compare current, inductor voltage and energy on both sides of that instant.

The switch selects either the positive terminal of a DC source or its return node. The series resistor and ideal inductor always have a defined path. The second position removes the source while retaining a closed RL loop. It never opens the coil. No claim is made about the voltage of an interrupted circuit, insulation, parasitic capacitance, arcs, saturation or mechanical switch timing.

With positive current from switch to resistor to inductor, use passive voltage signs. For fixed R and L, τ = L/R. During each interval I(t) = U/R + (I₀ − U/R) exp(−t/τ), with U equal to the source voltage or zero. The voltage across L is U − IR. Energy stored is LI²/2. Integrate UI and RI² separately. Source work must equal accumulated heat plus the change of magnetic energy. Switching at fixed time preserves current and energy. Replacing hardware resets the experiment.

Show relative field strength for a fixed linear coil, not a spatial field solution or tesla measurement. Show the current history as time advances. Provide a numerical before/after comparison and a prediction check. Compare the analytic solution to ngspice transient runs with explicit initial current for both topologies. Test repeated changeovers, energy conservation, and 1τ and 5τ values. Compare with the RC experiment above.

Reference: OpenStax University Physics II, chapter 14, https://openstax.org/books/university-physics-volume-2/pages/14-summary
