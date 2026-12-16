# Shop

A small shop backend. Python 3.12, tests under `tests/`.

<!-- sdd-routing -->
- Mode: org
- Sizes: `size:S/M/L` labels
- Laws: CLAUDE.md, GLOSSARY.md, docs/adr/
<!-- /sdd-routing -->

## Code

- Every public function has a docstring.
- Formatting a value for display happens in `shop/display.py`, never in the module that stores it.
