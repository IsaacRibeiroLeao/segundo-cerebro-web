import { expect, it } from "vitest";
import { isLoginVisitRequest } from "../lib/login-visit";
const base = "https://second-brain.example/api/login-visit";
const headers = {origin:"https://second-brain.example","sec-fetch-site":"same-origin","x-sc-login-visit":"1"};
it("allows an empty same-origin event only", () => {
  expect(isLoginVisitRequest(new Request(base,{method:"POST",headers}))).toBe(true);
  expect(isLoginVisitRequest(new Request(base,{method:"POST",headers:{"sec-fetch-site":"same-origin","x-sc-login-visit":"1"}}))).toBe(true);
  expect(isLoginVisitRequest(new Request(base,{method:"POST",headers:{"sec-fetch-site":"cross-site","x-sc-login-visit":"1"}}))).toBe(false);
  expect(isLoginVisitRequest(new Request(base,{method:"POST",headers:{...headers,origin:"https://other.example"}}))).toBe(false);
  expect(isLoginVisitRequest(new Request(base,{method:"POST",headers:{...headers,"sec-fetch-site":"cross-site"}}))).toBe(false);
  expect(isLoginVisitRequest(new Request(base,{method:"POST"}))).toBe(false);
  expect(isLoginVisitRequest(new Request(base+"?email=x",{method:"POST",headers}))).toBe(false);
  expect(isLoginVisitRequest(new Request(base,{method:"POST",headers,body:"{}"}))).toBe(false);
  expect(isLoginVisitRequest(new Request(base,{headers}))).toBe(false);
});
