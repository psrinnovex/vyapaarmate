/**
 * How node-postgres connects to the database. Supabase gives addresses with `sslmode=require`;
 * node-postgres 8 checks the server's certificate against the public CAs for that, and Supabase's
 * own certificate is signed by Supabase's CA, so the check fails ("self-signed certificate in
 * certificate chain") and the v2 server and `scripts/db/migrate.ts` can't connect.
 *
 * With VM_DATABASE_CA set to Supabase's CA certificate (Database settings, SSL configuration,
 * Download certificate; the PEM text, or with \n for line breaks), the certificate is checked
 * against that CA instead: still encrypted and still verified. Without it nothing changes.
 */
export function pgConfig(url: string): { connectionString: string; ssl?: { ca: string } } {
  const ca = process.env.VM_DATABASE_CA?.trim();
  if (!url || !ca) return { connectionString: url };
  try {
    const u = new URL(url);
    // The address's sslmode would override the CA below, so the CA decides
    u.searchParams.delete("sslmode");
    return { connectionString: u.toString(), ssl: { ca: ca.replace(/\\n/g, "\n") } };
  } catch {
    return { connectionString: url };
  }
}
