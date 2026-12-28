import { request } from "node:http";

// Let Kestrel inspect Content-Length first. Writing while the server is closing
// the socket can hide an early 413 behind a client connection reset on Windows.
export function oversizedRequest(url, headers, body) {
  return new Promise((resolve, reject) => {
    const req = request(url, {
      method: "POST",
      agent: false,
      headers: {
        ...headers,
        "content-type": "application/json",
        expect: "100-continue",
        "content-length": Buffer.byteLength(body),
      },
    }, response => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", chunk => text += chunk);
      response.on("error", reject);
      response.on("end", () => resolve({status: response.statusCode, text}));
    });
    req.on("error", reject);
    req.on("continue", () => req.end(body));
    req.flushHeaders();
  });
}
