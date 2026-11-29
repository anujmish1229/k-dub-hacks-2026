# Security

Please report a vulnerability privately through GitHub's "Report a vulnerability" (Security tab), not in a public
issue.

What's in place:
- AI keys stay on the server (`web/server/ai.ts`); the browser only sends validated numbers and a question.
- Requests to the AI route are validated field by field, size-limited and rate-limited.
- `pipeline/serve.py` (measuring a drawn area) listens on 127.0.0.1 only; don't expose it to a network.
- Residents' places and notes are kept only on their own phone.
