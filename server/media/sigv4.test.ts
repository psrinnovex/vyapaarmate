import assert from "node:assert/strict";
import { test } from "node:test";
import { presign } from "./sigv4";

test("matches AWS's published presigned URL example", () => {
  // https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html (example)
  const url = presign(
    { endpoint: "https://s3.amazonaws.com", region: "us-east-1", accessKey: "AKIAIOSFODNN7EXAMPLE", secretKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", virtualHost: true },
    { method: "GET", bucket: "examplebucket", key: "test.txt", expires: 86400, now: new Date("2013-05-24T00:00:00Z") }
  );
  assert.equal(new URL(url).searchParams.get("X-Amz-Signature"), "aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
  assert.equal(new URL(url).host, "examplebucket.s3.amazonaws.com");
});

test("signs size and type for uploads, path style", () => {
  const url = new URL(
    presign(
      { endpoint: "https://abc.supabase.co/storage/v1/s3", region: "ap-south-1", accessKey: "k", secretKey: "s" },
      { method: "PUT", bucket: "vm-media", key: "o/m_1/original", expires: 600, headers: { "Content-Type": "image/webp", "Content-Length": "1234" } }
    )
  );
  assert.equal(url.pathname, "/storage/v1/s3/vm-media/o/m_1/original");
  assert.equal(url.searchParams.get("X-Amz-SignedHeaders"), "content-length;content-type;host");
});
