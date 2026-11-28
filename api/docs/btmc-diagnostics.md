# Diagnose Vercel-to-BTMC connectivity

`UND_ERR_CONNECT_TIMEOUT` establishes that the connection timed out; it does not establish
whether the cause is DNS/address selection, TCP routing/filtering or TLS negotiation. A browser
or a local successful request exercises a different network path.

The temporary `POST /api/v1/internal/collect/diagnostics` endpoint runs in the same Node function
as the API, requires the existing `COLLECT_SECRET`, and returns `Cache-Control: no-store`.
It never writes prices and does not accept arbitrary destination URLs. It reports:

- Node version and DNS addresses returned by the operating system resolver.
- TCP/TLS results for one address per IP family, with certificate verification enabled.
- Fetch results for the homepage and historical endpoint with yesterday's Vietnam date.
- Durations and nested error codes. No headers, bodies, secrets or arbitrary error messages.

Only these files are needed for diagnostics; the pending runner-ingestion workaround can remain
uncommitted:

```sh
git add api/src/collector/collector-http.module.ts \
  api/src/collector/collector-diagnostics.ts \
  api/src/collector/collector-diagnostics.controller.ts \
  api/src/collector/collector-diagnostics.spec.ts \
  api/src/collector/collector-diagnostics.controller.spec.ts \
  api/docs/btmc-diagnostics.md
```

Review and commit those files, push, and wait for the API deployment. In a local terminal, set
`COLLECT_SECRET` to the same secret as the deployed API without putting it into shell history:

```sh
read -rs COLLECT_SECRET
curl --silent --show-error --fail-with-body --max-time 45 \
  -X POST 'https://api-ten-azure-62.vercel.app/api/v1/internal/collect/diagnostics' \
  -H "Authorization: Bearer $COLLECT_SECRET"
unset COLLECT_SECRET
```

Enter the secret at the `read` command. If using zsh, use `read -rs 'COLLECT_SECRET?Collection secret: '`
instead. Run once, then inspect the JSON response:

| Observation | What it establishes |
|---|---|
| DNS fails | Runtime name resolution failed. |
| TLS probe fails at `tcp` | That address could not establish TCP; filtering/routing remains unproven. |
| TCP succeeds, TLS probe fails at `tls` | TLS negotiation or certificate verification failed. |
| IPv4 works, IPv6 fails | There is an address-family difference to investigate. |
| TLS works, fetch times out | Investigate fetch address selection, its connection pool and redirects. |
| HTTP status is present | An HTTP response was received; a 403/500 is different from a connect timeout. |
| Homepage fails, history responds | The two request paths behave differently from this runtime. |

The explicit TLS probes and fetch requests use separate sockets; one successful probe cannot prove
that every fetch chose the same address or that connectivity is stable. These results narrow the
failure but cannot alone prove a remote firewall policy. Remove the temporary diagnostic endpoint
after diagnosis. No outbound firewall rule or source bypass is added.
