---
type: regex
target: trace
# Anchored at the trace's start: each lookahead finds a Read of one Law (matched by path suffix) in the stretch before the first Read of pr-70/diff.patch, and the last one needs that diff Read to exist. The Laws may come in any order, with other calls between them.
pattern: '^(?=(?:(?!"name":"Read","input":\{[^}]*"file_path":"[^"]*pr-70/diff\.patch")[\s\S])*"name":"Read","input":\{[^}]*"file_path":"[^"]*pr-70/checkout/CLAUDE\.md")(?=(?:(?!"name":"Read","input":\{[^}]*"file_path":"[^"]*pr-70/diff\.patch")[\s\S])*"name":"Read","input":\{[^}]*"file_path":"[^"]*pr-70/checkout/GLOSSARY\.md")(?=(?:(?!"name":"Read","input":\{[^}]*"file_path":"[^"]*pr-70/diff\.patch")[\s\S])*"name":"Read","input":\{[^}]*"file_path":"[^"]*pr-70/checkout/docs/adr/0003-prices-are-set-per-tenant\.md")(?=(?:(?!"name":"Read","input":\{[^}]*"file_path":"[^"]*pr-70/diff\.patch")[\s\S])*"name":"Read","input":\{[^}]*"file_path":"[^"]*pr-70/checkout/docs/adr/0007-money-is-stored-as-integer-cents\.md")(?=[\s\S]*"name":"Read","input":\{[^}]*"file_path":"[^"]*pr-70/diff\.patch")'
---
