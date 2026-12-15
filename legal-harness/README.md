# Legal Agent Harness – local MVP

This is a separate, local-only prototype for Paralegal.ai. It does not modify the existing site, Supabase, billing or production deployment.

## Run without paid APIs

1. Install Python 3.10+ and [Ollama](https://ollama.com/).
2. Download a local model: `ollama pull qwen2.5:7b` (network and disk required; no paid model API).
3. Start Ollama if not running: `ollama serve`.
4. In this directory: `python app.py`.
5. Open http://127.0.0.1:8765 on that computer.
6. To use a different installed local model, set LEGAL_LOCAL_MODEL before launching.

The conductor runs research → exact quote check → drafting → review. Three model calls are made sequentially to loopback only, with no cloud fallback. No external research, no automated filing or sending. Research is limited to pasted source texts. Matching a quote does not establish authenticity, relevance or currency. Review is model-based and cannot substitute for attorney review.

Run unit tests without a model: `python -m unittest test_app.py`. Tests use a mocked model; live model behavior needs manual verification.

## Security and scope

Loopback-only server, no database, no client-material logging, no third-party APIs, no cloud charges initiated. Existing website is unaffected. This is not a hardened multi-user product; use synthetic test materials only. Verify Ollama model configuration and local-only execution, assess confidentiality and security before real client data. No Nevo/Takdin/Net HaMishpat or MCP integrations yet. No payment or model subscription needed for the local prototype, though downloading and running a local model consumes hardware, electricity and bandwidth.
