// Tests for device names. Run with:  npx tsx src/lib/device.test.ts
import { describeDevice, sessionIdFromToken } from "./device";

let failed = 0;
let passed = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  if (got === want) passed++;
  else {
    failed++;
    console.log(`FAIL ${name}: got "${got}", want "${want}"`);
  }
};

eq("iPhone Safari", describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1"), "iPhone · Safari");
eq("iPhone Chrome", describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0 Mobile/15E148 Safari/604.1"), "iPhone · Chrome");
eq("Windows Chrome", describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"), "Windows · Chrome");
eq("Windows Edge", describeDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36 Edg/126.0"), "Windows · Edge");
eq("Mac Safari", describeDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15"), "Mac · Safari");
eq("Mac Firefox", describeDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 14.4; rv:125.0) Gecko/20100101 Firefox/125.0"), "Mac · Firefox");
eq("Android phone Samsung", describeDevice("Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0 Mobile Safari/537.36"), "Android phone · Samsung Internet");
eq("script", describeDevice("node"), "App or script");
eq("empty", describeDevice(""), "Unknown device");
const payload = Buffer.from(JSON.stringify({ session_id: "abc-123" })).toString("base64url");
eq("session id from token", sessionIdFromToken(`x.${payload}.y`), "abc-123");
eq("bad token", sessionIdFromToken("nope"), null);

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
