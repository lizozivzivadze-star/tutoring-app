import crypto from "node:crypto";

// Web Push (RFC 8030) — VAPID (RFC 8292) + aes128gcm დაშიფვრა (RFC 8291),
// გარე ბიბლიოთეკის გარეშე, მხოლოდ Node-ის crypto-თი.
// გასაღებები Vercel-ის env-შია: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (base64url),
// VAPID_SUBJECT (არასავალდებულო, mailto:...).

export type PushSubscriptionKeys = { endpoint: string; p256dh: string; auth: string };

const b64u = (b: Buffer) => b.toString("base64url");
const fromB64u = (s: string) => Buffer.from(s, "base64url");
const hmac = (key: Buffer, data: Buffer) =>
  crypto.createHmac("sha256", key).update(data).digest();

export function vapidConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function vapidAuthorization(endpoint: string) {
  const publicKey = fromB64u(process.env.VAPID_PUBLIC_KEY!);
  const privateKey = crypto.createPrivateKey({
    key: {
      kty: "EC",
      crv: "P-256",
      d: process.env.VAPID_PRIVATE_KEY!,
      x: b64u(publicKey.subarray(1, 33)),
      y: b64u(publicKey.subarray(33, 65)),
    },
    format: "jwk",
  });
  const header = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u(
    Buffer.from(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
        sub: process.env.VAPID_SUBJECT || "mailto:support@tvinion.ge",
      })
    )
  );
  const signature = crypto.sign("sha256", Buffer.from(`${header}.${claims}`), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  });
  return `vapid t=${header}.${claims}.${b64u(signature)}, k=${process.env.VAPID_PUBLIC_KEY}`;
}

// შეტყობინების შიგთავსის დაშიფვრა მოსწავლის ტელეფონის გასაღებით
export function encryptPayload(payload: Buffer, p256dh: string, auth: string) {
  const uaPublic = fromB64u(p256dh);
  const authSecret = fromB64u(auth);

  const ecdh = crypto.createECDH("prime256v1");
  const asPublic = ecdh.generateKeys();
  const ecdhSecret = ecdh.computeSecret(uaPublic);

  const prkKey = hmac(authSecret, ecdhSecret);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo);

  const salt = crypto.randomBytes(16);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01")).subarray(0, 12);

  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const ciphertext = Buffer.concat([
    cipher.update(Buffer.concat([payload, Buffer.from([2])])),
    cipher.final(),
    cipher.getAuthTag(),
  ]);

  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, ciphertext]);
}

// აბრუნებს gone=true-ს, თუ ეს გამოწერა აღარ არსებობს (წასაშლელია)
export async function sendPush(sub: PushSubscriptionKeys, data: unknown) {
  const body = encryptPayload(Buffer.from(JSON.stringify(data)), sub.p256dh, sub.auth);
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: vapidAuthorization(sub.endpoint),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(24 * 60 * 60),
      Urgency: "high",
    },
    body: new Uint8Array(body),
  });
  return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410 };
}
