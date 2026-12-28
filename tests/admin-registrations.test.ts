import { expect, it } from "vitest";
import { isRegistrationPage, validRegistrationQuery } from "../lib/admin-registrations";

const user = { name: null, email: "user@example.invalid", pro: false, notes: 0, registered_at: "2026-12-28T12:00:00Z" };
it("accepts only paginated registration searches with supported periods", () => {
  const query = { search: "user", days: 0, page: 1 };
  expect(validRegistrationQuery(query)).toBe(true);
  for (const invalid of [{days: 5}, {page: 0}, {page: 1.2}, {page:50001}, {search: null}, {search: "a".repeat(255)}]) {
    expect(validRegistrationQuery({...query, ...invalid})).toBe(false);
  }
});

it("rejects extra fields, invalid account data and oversized responses", () => {
  const page = { total: 1, rows: [user] };
  expect(isRegistrationPage(page)).toBe(true);
  expect(isRegistrationPage({total:0, rows:[]})).toBe(true);
  expect(isRegistrationPage({...page, id:1})).toBe(false);
  expect(isRegistrationPage({total:21,rows:Array(21).fill(user)})).toBe(false);
  for (const invalid of [{id:"private"}, {conteudo:"private"}, {notes:-1}, {pro:1}, {registered_at:"invalid"}]) {
    expect(isRegistrationPage({...page, rows:[{...user, ...invalid}]})).toBe(false);
  }
});
