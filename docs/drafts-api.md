# Drafts API

`POST /functions/v1/drafts` generates a Hebrew legal draft and returns
`{"draft":"..."}`. Send a Supabase user access token as
`Authorization: Bearer <access_token>` and use JSON with `documentType`
(up to 120 characters) and `facts` (up to 12,000 characters).

Deploy alongside the existing `claude` function on the same Supabase
project after completing the hosted drafting setup in the main README.

```sh
npx supabase functions deploy drafts --project-ref "$PARALEGAL_PROJECT_REF"
```

```sh
curl --fail-with-body "$PARALEGAL_SUPABASE_URL/functions/v1/drafts" \
  -H "Authorization: Bearer $PARALEGAL_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"documentType":"מכתב התראה","facts":"לקוח פיקטיבי חייב 20,000 ש״ח לפי הסכם."}'
```

The existing Claude proxy verifies the user, enforces the hosted-plan
allowance and records model usage. Only the proxy needs the Anthropic
secret. A successful request returns the text without saving the draft
in the application's database. Input facts are sent to Anthropic for
generation.

Common responses are 400 for invalid input, 401 for an invalid or missing
session, 402 for a missing hosted plan, 403 for a suspended account, 422
for a token-limited draft, and 429 for quota or rate limits. A 502 or 504
indicates a generation service error or timeout.
