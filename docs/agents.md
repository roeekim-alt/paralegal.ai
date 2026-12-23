# Bilingual workspace agents

Open **AI Workflows**, choose an agent and Hebrew or English, attach sources, enter the task and confirm processing consent. Built-in roles: case/evidence mapping, research from supplied sources, drafting, risk assessment template, language review template, financial forecasting, workbook auditing and data/scenario analysis. Existing custom agents are preserved and use the same tool runtime with their saved instructions.

## Runtime

`assets/agents-runtime.js` uses the existing `Api.send` connection and model. The model chooses one validated action at a time: invoke an allowlisted tool, ask the user for clarification, or finish. Tools do not execute generated code. This is a bounded JSON action protocol, not the provider's native tool-call API. Every invocation has a visible 8/12/16 model-call cap. Clarification continues within that same cap. Cancellation takes effect after the current network call. Account changes stop the run and prevent cross-account saving.

Runs currently execute in the open browser tab. No new paid service, worker or external agent platform is provisioned. Personal-key and existing hosted-proxy routing are unchanged. Public shared billing and unattended work require configuring the existing backend; do not embed an operator API key in public files.

## Tools and scope

Only explicitly attached documents/workbooks are available. No automatic access to all matters, Gmail, filesystem folders or legal databases is granted. PDF/image sources are passed to the existing model; Word/text extraction uses existing helpers. Supplied-source research is not live legal database research.

The numeric tools inspect XLSX cells, evaluate supported arithmetic, audit formulas, build a separate results workbook, and calculate a five-year financial forecast. The optional checkbox grants access to the current platform financial-input snapshot. A forecast produces a bilingual XLSX with editable formulas. A separate button displays assumptions for confirmation before replacing the platform's current forecast inputs. Opening a report in the document editor and downloading outputs are explicit user actions. Original workbooks are never overwritten.

Limits: three attachments, 8 MB per file, 12 MB total; XLSX expanded size 25 MB; 20 sheets; 10,000 populated cells; address bounds 100 columns/5,000 rows; read range 500 cells; generated result sheet 1,000 cells. Audits report if the 1,000 formula/error-cell inspection cap truncates coverage.

The formula subset is numeric same-sheet references, arithmetic, percentages, SUM, AVERAGE, MIN, MAX, ROUND and ABS. Blank cells evaluate as zero. Text references, cross-sheet references, named ranges, dates-as-numbers, external links, macros and other functions are not evaluated. Errors and unsupported formulas are surfaced; cached source values are labeled separately. It is not a full Excel calculation engine. Results use bounded JavaScript floating-point arithmetic; explicit ROUND is available. Do not infer accounting correctness from successful arithmetic.

Forecasts use user-supplied planning assumptions, ILS amounts, annual fixed expenses, compounded revenue growth and proportional cost of sales. Tax is a planning assumption. Simplified cash excludes working capital, principal repayments and subsequent capital expenditure. All nine assumptions are validated; no statutory rates are supplied automatically.

History is local per account, retaining up to eight runs including generated reports, financial proposals and result workbooks. Source files and conversation/tool context stay in memory, so clarification after reload requires reattaching sources in a new run. No lawyer approval is inferred from completion.

## Verification

- `node tests/agents.cjs`: numeric results/errors, circular references, unsupported formulas, XLSX import/export and RTL, stale-cache audit, tool permission checks, forecast formulas, bilingual action loop, clarification, cancellation and caps.
- `node tests/office.cjs` and `node tests/pleadings.cjs`: existing financial and document export regressions.
- Install `jsdom@26.1.0` in a QA environment; run `node tests/agents-ui.cjs`, or set `JSDOM_PATH` to its installation directory. Loads the full application with a mocked model and no network calls: preserved custom definitions, source reading, language/editor direction, question/resume, XLSX download, forecast application and account isolation.

The automated tests do not establish live-model output quality. Evaluate real legal tasks against lawyer-reviewed fixtures before relying on their output.
